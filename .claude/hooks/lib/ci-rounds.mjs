/**
 * lib/ci-rounds.mjs — los CI completos de cada UC, por repositorio (US-157 · UC-15704, medida `ci_rounds`).
 *
 * La cuenta vive en `.quality/ci_rondas/<uc>.jsonl` de la raíz del proyecto (la del marcador de UC activa), fuera
 * de git, con dos clases de línea:
 *
 * - `lanzamiento`: la sesión lanzó el CI local de un repositorio con la UC activa (`repo`, `completo`, `at` en ms).
 * - `ronda`: el resultado de la ejecución de ese lanzamiento, que se apunta al lanzar el siguiente (el CI local
 *   borra su carpeta de estado al arrancar): `id` (el `inicio` de inicio.json), `commit`, `resultado` (verde o
 *   rojo), los bloques que fallaron, el motivo de `fin` y el lanzamiento que la arrancó.
 *
 * Una ejecución cuenta si un lanzamiento de esta UC la precede (el último antes de su arranque, y que no haya
 * contado ya otra): así no cuenta la de antes de la UC, la de una UC anterior ni una lanzada a mano. Sin `fin` (en
 * marcha o interrumpida) no cuenta; `fin ok` es verde (un bloque en «aviso» no lo cambia); cualquier otro `fin` es
 * rojo, también el de un bloque cortado por su límite de tiempo («fallo … límite superado»). Solo cuentan las
 * completas: `inicio.completo` (librería 1.3.0) y, sin él, la orden que se lanzó (sin nombres de bloques).
 *
 * `specbox recibo UC-…` pasa el CI entero en una copia limpia y cuenta igual (UC-17403), con sus líneas marcadas con
 * `recibo`: tiene su propia carpeta de estado y puede arrancar mucho después de lanzarse (espera su turno de Docker),
 * así que cada ejecución se empareja solo con un lanzamiento de su clase.
 *
 * Todo es puro salvo leer y escribir la cuenta.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { segments, sinRedirecciones } from './shell-segments.mjs';
import { argumentosDe } from './subagent-commands.mjs';

export const MEDIDA = 'ci_rounds';
export const CARPETA = join('.quality', 'ci_rondas');
/** Lo que se añade a `.quality/.gitignore` del proyecto. */
export const IGNORADO = 'ci_rondas/';
/** CI completos en rojo seguidos que detienen el siguiente. */
export const TOPE = 3;
/** El CI arranca después de su lanzamiento; `inicio` va en segundos enteros. */
export const HOLGURA_MS = 5000;

const UC_ID = /^UC-\d{1,6}[a-z]?$/;
const ASIGNACION = /^[A-Za-z_][A-Za-z0-9_]*=/;
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const GESTORES = new Set(['pnpm', 'npm', 'yarn', 'bun']);
/** Opción de cada gestor que cambia la carpeta del proyecto. */
const CARPETA_GESTOR = { pnpm: ['-C', '--dir'], npm: ['--prefix', '-C'], yarn: ['--cwd'], bun: ['--cwd'] };
const VALOR_GESTOR = new Set(['--filter', '-F', '--workspace', '-w', '--loglevel', '--reporter']);
const SIN_LANZAR = new Set(['-h', '--help', '--lista']);
const PROFUNDIDAD = 3;

// ── La cuenta ────────────────────────────────────────────────────────

/** El fichero de la cuenta de `ucId`, o null si no es el id de una UC. */
export function ficheroDeCuenta(root, ucId) {
  return UC_ID.test(String(ucId || '')) ? join(root, CARPETA, `${ucId}.jsonl`) : null;
}

/** Las líneas de la cuenta de `ucId` (las que no se entienden se saltan). */
export function leerCuenta(root, ucId) {
  const f = ficheroDeCuenta(root, ucId);
  if (!f || !existsSync(f)) return [];
  const out = [];
  for (const linea of readFileSync(f, 'utf8').split('\n')) {
    if (!linea.trim()) continue;
    try {
      const x = JSON.parse(linea);
      if (x && typeof x === 'object') out.push(x);
    } catch {
      // una línea rota no tumba la cuenta
    }
  }
  return out;
}

/** Añade una línea a la cuenta (una sola escritura: dos hooks a la vez no se pisan) y la deja fuera de git. */
export function apuntar(root, ucId, entrada) {
  const f = ficheroDeCuenta(root, ucId);
  if (!f) return false;
  try {
    mkdirSync(dirname(f), { recursive: true });
    appendFileSync(f, `${JSON.stringify(entrada)}\n`);
    asegurarIgnorado(root);
    return true;
  } catch {
    return false;
  }
}

/** Borra la cuenta de `ucId` (al cerrar la UC). Devuelve true si había una. */
export function borrarCuenta(root, ucId) {
  const f = ficheroDeCuenta(root, ucId);
  if (!f || !existsSync(f)) return false;
  rmSync(f, { force: true });
  return true;
}

/** `ci_rondas/` en `.quality/.gitignore` del proyecto, como hace subagent-start con `subagentes/`. */
export function asegurarIgnorado(root) {
  const ruta = join(root, '.quality', '.gitignore');
  let actual = '';
  try {
    actual = readFileSync(ruta, 'utf8');
  } catch {
    actual = '';
  }
  if (actual.split('\n').includes(IGNORADO)) return;
  try {
    appendFileSync(ruta, `${actual && !actual.endsWith('\n') ? '\n' : ''}${IGNORADO}\n`);
  } catch {
    // solo lectura: no pasa nada
  }
}

// ── Las órdenes que lanzan el CI local ──────────────────────────────

/** La ruta real (enlaces resueltos; en macOS /var es /private/var), aunque el final no exista. */
export function real(path) {
  const abs = resolve(path);
  try {
    return realpathSync(abs);
  } catch {
    const parent = dirname(abs);
    return parent === abs ? abs : join(real(parent), basename(abs));
  }
}

function asignar(env, palabra) {
  const k = palabra.indexOf('=');
  env[palabra.slice(0, k)] = palabra.slice(k + 1);
}

/** Salta los envoltorios (`time`, `nohup`, `env X=y`, `timeout 900`, `nice -n 5`…) y devuelve el índice del programa. */
function saltarEnvoltorios(w, i, env) {
  for (let vueltas = 0; vueltas < 6; vueltas += 1) {
    const p = basename(w[i] || '');
    if (p === 'env') {
      i += 1;
      while (i < w.length && (w[i].startsWith('-') || ASIGNACION.test(w[i]))) {
        if (ASIGNACION.test(w[i])) asignar(env, w[i]);
        else if (['-u', '--unset', '-C', '--chdir'].includes(w[i])) i += 1;
        i += 1;
      }
    } else if (p === 'timeout' || p === 'gtimeout') {
      i += 1;
      while (i < w.length && w[i].startsWith('-')) i += ['-s', '--signal', '-k', '--kill-after'].includes(w[i]) ? 2 : 1;
      i += 1; // la duración
    } else if (p === 'nice') {
      i += 1;
      while (i < w.length && w[i].startsWith('-')) i += w[i] === '-n' ? 2 : 1;
    } else if (['time', 'nohup', 'exec', 'command', 'caffeinate'].includes(p)) {
      i += 1;
      while (i < w.length && w[i].startsWith('-')) i += 1;
    } else {
      return i;
    }
  }
  return i;
}

/** Un lanzamiento con los argumentos del CI (sin la orden): null si solo pide ayuda o la lista de bloques. */
function lanzamiento(args, dir, env) {
  const limpios = args.filter((a) => a !== '--');
  if (limpios.some((a) => SIN_LANZAR.has(a))) return null;
  const bloques = limpios.filter((a) => !a.startsWith('-'));
  return { dir, completo: bloques.length === 0, bloques, env };
}

/** `pnpm|npm|yarn|bun [opciones] [run] ci:local [--] [bloques…]`. */
function deGestor(w, i, dir, env) {
  const gestor = basename(w[i]);
  const carpetas = CARPETA_GESTOR[gestor] || [];
  let d = dir;
  let j = i + 1;
  while (j < w.length && w[j].startsWith('-')) {
    const [k, v] = w[j].includes('=') ? [w[j].slice(0, w[j].indexOf('=')), w[j].slice(w[j].indexOf('=') + 1)] : [w[j], undefined];
    if (carpetas.includes(k)) {
      const valor = v ?? w[j + 1];
      if (valor) d = resolve(d, valor);
      j += v === undefined ? 2 : 1;
    } else {
      j += VALOR_GESTOR.has(k) && v === undefined ? 2 : 1;
    }
  }
  if (w[j] === 'run' || w[j] === 'run-script') {
    j += 1;
    while (j < w.length && w[j].startsWith('-')) j += 1;
  }
  if (w[j] !== 'ci:local') return deRecibo(w.slice(i), d, env);
  return lanzamiento(w.slice(j + 1), d, env);
}

/** `specbox recibo UC-…` pasa el CI entero en una copia limpia (UC-17403); `recibo alta` y `recibo enviar`, no. */
function deRecibo(w, dir, env) {
  const args = argumentosDe('specbox', w);
  if (args?.[0] !== 'recibo' || args.some((a) => SIN_LANZAR.has(a))) return null;
  const accion = args.slice(1).find((a, n, resto) => !a.startsWith('-') && resto[n - 1] !== '--base');
  return /^UC-\d+[a-z]?$/i.test(accion || '') ? { dir, completo: true, bloques: [], env, recibo: true } : null;
}

function deTexto(texto, dir0, env0, nivel, out) {
  let dir = dir0;
  const entorno = { ...env0 };
  for (const segmento of segments(String(texto || ''))) {
    const w = sinRedirecciones(segmento);
    const local = {};
    let i = 0;
    while (i < w.length && ASIGNACION.test(w[i])) asignar(local, w[i++]);
    if (i >= w.length) {
      Object.assign(entorno, local);
      continue;
    }
    if (w[i] === 'export') {
      for (const a of w.slice(i + 1)) if (ASIGNACION.test(a)) asignar(entorno, a);
      continue;
    }
    if (w[i] === 'cd' || w[i] === 'pushd') {
      const destino = w[i + 1];
      if (destino && destino !== '-') dir = resolve(dir, destino.replace(/^~(?=\/|$)/, entorno.HOME || '~'));
      continue;
    }
    i = saltarEnvoltorios(w, i, local);
    const prog = w[i];
    if (!prog) continue;
    const env = { ...entorno, ...local };
    const nombre = basename(prog);
    if (nombre === 'ci-local.sh') {
      // lib.sh saca el repositorio de la carpeta del script, no de la de la sesión.
      const l = lanzamiento(w.slice(i + 1), dirname(resolve(dir, prog)), env);
      if (l) out.push(l);
      continue;
    }
    if (SHELLS.has(nombre)) {
      let j = i + 1;
      let interior = null;
      while (j < w.length && w[j].startsWith('-')) {
        if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(w[j])) {
          interior = w[j + 1] ?? '';
          break;
        }
        j += w[j] === '-o' ? 2 : 1;
      }
      if (interior !== null) {
        if (nivel < PROFUNDIDAD) deTexto(interior, dir, env, nivel + 1, out);
        continue;
      }
      if (w[j] && basename(w[j]) === 'ci-local.sh') {
        const l = lanzamiento(w.slice(j + 1), dirname(resolve(dir, w[j])), env);
        if (l) out.push(l);
      }
      continue;
    }
    const l = GESTORES.has(nombre) ? deGestor(w, i, dir, env) : deRecibo(w.slice(i), dir, env);
    if (l) out.push(l);
  }
}

/**
 * Los lanzamientos del CI local de la orden, en orden: `{ dir, completo, bloques, env }`. `dir` es la carpeta
 * desde la que se saca el repositorio (la del script, o la del proyecto del gestor); `env`, el entorno con las
 * asignaciones de la orden (CI_LOCAL_LOGS o CI_LOCAL_BASE delante cambian la carpeta de estado). Sin nombres de
 * bloques es un CI completo. Una mención dentro de comillas, de un heredoc o de `$(…)` no cuenta; `bash -c '…'`
 * se mira por dentro.
 */
export function lanzamientos(command, cwd, env = process.env) {
  const out = [];
  try {
    deTexto(command, resolve(cwd || '.'), { ...env }, 0, out);
  } catch {
    // una orden que no se entiende no es un lanzamiento
  }
  return out;
}

// ── El resultado de una ejecución ───────────────────────────────────

/**
 * Lo que dejó la última ejecución de la carpeta de estado (`readCiState` de lib/ci-local-state.mjs) para el
 * repositorio `top`, o null si no cuenta (sin inicio, de otra copia, sin `fin`). `completo` es null con una
 * librería anterior a la 1.3.0. El CI de un recibo corre en una copia: el repositorio lo dice su `origen`.
 */
export function resultadoDe(state, top, recibo = false) {
  const { inicio, fin, estados = {}, origen } = state || {};
  if (!inicio || typeof inicio !== 'object' || !fin || (recibo && !origen)) return null;
  const ruta = recibo ? origen : inicio.ruta;
  if (ruta && real(ruta) !== real(top)) return null;
  const segundos = Number(inicio.inicio);
  if (!Number.isFinite(segundos) || segundos <= 0) return null;
  const verde = fin.estado === 'ok';
  const fallidos = verde
    ? []
    : Object.entries(estados)
      .filter(([, e]) => !e || !['ok', 'aviso', 'saltado'].includes(e.estado))
      .map(([bloque, e]) => ({ bloque, estado: e ? e.estado || 'sin estado' : 'sin estado', motivo: e?.motivo || '' }));
  return {
    id: String(inicio.inicio),
    inicioMs: segundos * 1000,
    commit: String(inicio.commit || ''),
    completo: typeof inicio.completo === 'boolean' ? inicio.completo : null,
    resultado: verde ? 'verde' : 'rojo',
    fallidos,
    motivo: fin.motivo || '',
    recibo,
  };
}

/** El lanzamiento de esta UC que arrancó la ejecución: el último de `repo` antes de su arranque, si no contó otra. */
export function lanzamientoDe(lineas, repo, inicioMs, recibo = false) {
  let elegido = null;
  for (const l of lineas) {
    if (l.tipo !== 'lanzamiento' || l.repo !== repo || !!l.recibo !== recibo || typeof l.at !== 'number') continue;
    if (l.at <= inicioMs + HOLGURA_MS && (!elegido || l.at >= elegido.at)) elegido = l;
  }
  if (!elegido) return null;
  const usado = lineas.some((l) => l.tipo === 'ronda' && l.repo === repo && !!l.recibo === recibo && l.lanzamiento === elegido.at);
  return usado ? null : elegido;
}

/**
 * La ronda que hay que apuntar para el resultado `res` de `repo`, o null: ya apuntada, sin lanzamiento de esta UC o
 * parcial (no cuenta).
 */
export function rondaDe({ lineas, ucId, repo, res, ahora = new Date().toISOString() }) {
  if (!res) return null;
  const recibo = !!res.recibo;
  if (lineas.some((l) => l.tipo === 'ronda' && l.repo === repo && !!l.recibo === recibo && l.id === res.id)) return null;
  const lanz = lanzamientoDe(lineas, repo, res.inicioMs, recibo);
  if (!lanz) return null;
  const completo = res.completo ?? lanz.completo === true;
  if (!completo) return null;
  return {
    tipo: 'ronda',
    uc_id: ucId,
    repo,
    id: res.id,
    commit: res.commit,
    completo: true,
    resultado: res.resultado,
    fallidos: res.fallidos,
    motivo: res.motivo,
    lanzamiento: lanz.at,
    at: ahora,
    ...(recibo && { recibo }),
  };
}

/** Las rondas completas en rojo de `repo` desde la última en verde, por orden de arranque (sin repetir id). */
export function rojasSeguidas(lineas, repo) {
  const vistas = new Set();
  const rondas = [];
  for (const l of lineas) {
    const clave = `${l.id}${l.recibo ? ' recibo' : ''}`;
    if (l.tipo !== 'ronda' || l.repo !== repo || l.completo !== true || vistas.has(clave)) continue;
    vistas.add(clave);
    rondas.push(l);
  }
  rondas.sort((a, b) => Number(a.id) - Number(b.id));
  let rojas = [];
  for (const r of rondas) {
    if (r.resultado === 'verde') rojas = [];
    else rojas.push(r);
  }
  return rojas;
}

/** La huella del intento: sha256 de los ids de las tres rojas, uno por línea. */
export function huellaDe(rojas) {
  return createHash('sha256').update(rojas.map((r) => r.id).join('\n')).digest('hex');
}

/** Una ronda en una línea: commit, bloques que fallaron y motivo. */
export function describirRonda(r, n) {
  const bloques = (r.fallidos || []).map((f) => `${f.bloque} (${f.estado}${f.motivo ? `: ${f.motivo}` : ''})`);
  const partes = [`commit ${r.commit || '(desconocido)'}`];
  partes.push(bloques.length ? `fallaron: ${bloques.join(', ')}` : 'sin bloques en fallo');
  if (r.motivo) partes.push(`motivo: ${r.motivo}`);
  return `${n}. ${partes.join(' · ')}`;
}

/** El texto del bloqueo (o del aviso en «warn») con las tres rojas y cómo pedir permiso a una persona. */
export function mensaje({ ucId, nombre, rojas, modo }) {
  const titulo = modo === 'block'
    ? `CI LOCAL DETENIDO por la medida ci_rounds: tres CI completos seguidos en rojo de ${nombre} en la ${ucId}`
    : `Aviso de SpecBox por la medida ci_rounds: tres CI completos seguidos en rojo de ${nombre} en la ${ucId}`;
  const lineas = [
    `Los tres últimos CI completos de ${nombre} con la ${ucId} activa, sin uno en verde entre medias:`,
    ...rojas.map((r, i) => `  ${describirRonda(r, i + 1)}`),
    'Arregla lo que falla y pruébalo por partes: la orden con el nombre del bloque (bash scripts/ci-local.sh <bloque>, o pnpm ci:local <bloque>) arranca y no cuenta.',
  ];
  if (modo === 'block') {
    lineas.push(
      `Para otro CI completo hace falta el permiso de una persona: enséñale estos tres resultados y, si lo aprueba, llama a skip_enforcement(measure="ci_rounds", uc_id="${ucId}", reason="<por qué hace falta otro CI completo>") desde la sesión principal (un subagente no puede). El permiso vale para un CI completo; luego repite la orden.`,
    );
  } else {
    lineas.push('La medida ci_rounds está en «warn»: el CI arranca. En «block» haría falta el permiso de una persona.');
  }
  return { titulo, lineas };
}
