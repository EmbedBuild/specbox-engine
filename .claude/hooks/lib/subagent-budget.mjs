/**
 * lib/subagent-budget.mjs — el tope de vida de cada subagente (US-157 · UC-15703).
 *
 * Lo usan los hooks `subagent-start` (apunta la hora de arranque) y `subagent-guard` (cuenta cada llamada
 * del subagente y decide el escalón). Todo vive en `.quality/subagentes/` de la raíz del proyecto:
 *
 * - `<agent_id>.jsonl`: una línea por llamada (`{"t": <ms>, "tool": "<herramienta>"}`), escrita con un solo
 *   `appendFileSync`, que en POSIX no se pisa con otra escritura. La cuenta son las líneas.
 * - `<agent_id>.inicio`: la hora de arranque (`{"t": <ms>, "agent_type": "…"}`), creada una vez (`wx`).
 * - `<agent_id>.<escalón>`: una marca por escalón alcanzado (aviso, resumen, corte), creada una vez (`wx`)
 *   con la llamada en que se alcanzó. Así el evento sale una sola vez aunque haya llamadas en paralelo, y
 *   el corte llega `tras_resumen` llamadas después de pedir el resumen.
 *
 * Las medidas:
 * - Minutos: desde el arranque, sin las pausas de más de 10 minutos entre dos llamadas (lo que pasa entre
 *   el arranque y la primera llamada cuenta entero: un subagente que piensa mucho también gasta).
 * - Contexto: el de la última respuesta del subagente con `usage` (entrada + caché leída + caché escrita),
 *   cada `message.id` una vez, leyendo solo la cola de su transcripción (256 KB; si ahí no hay una respuesta
 *   entera, 4 MB). La transcripción es la del propio subagente (`transcriptDe`), nunca la de la sesión. Si
 *   la respuesta llamó al advisor, el de su última inferencia (`usage.iterations`, UC-15706).
 *
 * Puro salvo las funciones que leen o escriben ficheros (`registrarLlamada`, `estadoDe`, `marcar`,
 * `contextoDeTranscripcion`, `asegurarIgnorados`). Nunca lanza hacia el hook.
 */

import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { relativeToRoot } from './project-root.mjs';
import { segments } from './shell-segments.mjs';
import { transcriptDe } from './uc-usage.mjs';

export const CARPETA = join('.quality', 'subagentes');
export const REGISTRO = join('.quality', 'logs', 'subagentes.jsonl');
/** Lo que se añade a `.quality/.gitignore` del proyecto: las cuentas y su registro no van a git. */
export const IGNORADOS = ['subagentes/', 'logs/subagentes.jsonl'];
export const PAUSA_MS = 10 * 60 * 1000;
export const COLA = 256 * 1024;
export const COLA_AMPLIA = 4 * 1024 * 1024;
export const ESCALONES = ['aviso', 'resumen', 'corte'];

/** Los umbrales por defecto; `specbox.subagentes.tope` de los settings los cambia. */
export const POR_DEFECTO = Object.freeze({
  aviso: Object.freeze({ llamadas: 80, minutos: 30, contexto: 120_000 }),
  resumen: Object.freeze({ llamadas: 120, minutos: 45, contexto: 180_000 }),
  corte: Object.freeze({ llamadas: 130, tras_resumen: 10 }),
});

const ID = /^[A-Za-z0-9_.:-]{1,128}$/;
const TIPO = /^[A-Za-z0-9_.:-]{1,64}$/;

/** Un `agent_id` que puede dar nombre a un fichero (el mismo patrón que `transcriptDe`). */
export function idValido(id) {
  return typeof id === 'string' && ID.test(id) && id !== '.' && id !== '..';
}

export function rutaCuenta(root, id) {
  return join(root, CARPETA, `${id}.jsonl`);
}

export function rutaInicio(root, id) {
  return join(root, CARPETA, `${id}.inicio`);
}

export function rutaMarca(root, id, nombre) {
  return join(root, CARPETA, `${id}.${nombre}`);
}

// ── Configuración ──────────────────────────────────────────────────

const positivo = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * Los umbrales: los de por defecto con `specbox.subagentes.tope` de cada settings encima (el último gana:
 * se pasa settings.json y después settings.local.json). Un valor que no es un número positivo se ignora.
 */
export function topeDe(...settings) {
  const tope = { aviso: { ...POR_DEFECTO.aviso }, resumen: { ...POR_DEFECTO.resumen }, corte: { ...POR_DEFECTO.corte } };
  for (const s of settings) {
    const dado = s && typeof s === 'object' ? s.specbox?.subagentes?.tope : null;
    if (!dado || typeof dado !== 'object') continue;
    for (const escalon of Object.keys(tope)) {
      const valores = dado[escalon];
      if (!valores || typeof valores !== 'object') continue;
      for (const clave of Object.keys(tope[escalon])) if (positivo(valores[clave])) tope[escalon][clave] = valores[clave];
    }
  }
  return tope;
}

// ── Cuenta y minutos ───────────────────────────────────────────────

/** La línea de una llamada. */
export function lineaDeLlamada(ahora, tool) {
  return `${JSON.stringify({ t: ahora, ...(tool ? { tool: String(tool).slice(0, 80) } : {}) })}\n`;
}

/** Las llamadas (cada línea con algo, se pueda leer o no) y la hora de las que se pueden leer. */
export function leerCuenta(texto) {
  let llamadas = 0;
  const tiempos = [];
  for (const linea of String(texto || '').split('\n')) {
    if (!linea.trim()) continue;
    llamadas += 1;
    try {
      const t = JSON.parse(linea)?.t;
      if (Number.isFinite(t)) tiempos.push(t);
    } catch {
      // cuenta igual: la cuenta son las líneas
    }
  }
  return { llamadas, tiempos };
}

/**
 * Los minutos de vida: del arranque a la primera llamada, entero, y entre dos llamadas seguidas solo si
 * no pasan de `pausaMs` (una pausa más larga, como reanudarlo al día siguiente, no cuenta).
 */
export function minutosActivos({ inicio = null, tiempos = [], pausaMs = PAUSA_MS } = {}) {
  const orden = [...tiempos].filter(Number.isFinite).sort((a, b) => a - b);
  if (!orden.length) return 0;
  let ms = Number.isFinite(inicio) && inicio < orden[0] ? orden[0] - inicio : 0;
  for (let i = 1; i < orden.length; i += 1) {
    const hueco = orden[i] - orden[i - 1];
    if (hueco <= pausaMs) ms += hueco;
  }
  return ms / 60_000;
}

// ── Contexto ───────────────────────────────────────────────────────

const entero = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);

/**
 * La parte del `usage` que es el contexto de la última inferencia del subagente (UC-15706). Una respuesta
 * que llama al advisor suma en su total dos inferencias del subagente (antes y después del advisor) y trae
 * el desglose en `usage.iterations`: las del subagente con `type: "message"`, la del advisor aparte. Se toma
 * la última «message»; sin desglose, o sin ninguna «message», el total de siempre.
 */
function usoDeLaUltimaInferencia(uso) {
  const its = Array.isArray(uso.iterations) ? uso.iterations : [];
  for (let i = its.length - 1; i >= 0; i -= 1) {
    const it = its[i];
    if (it && typeof it === 'object' && it.type === 'message') return it;
  }
  return uso;
}

/**
 * El contexto de la última respuesta de `lineas` (de una transcripción): entrada + caché leída + caché
 * escrita de su último `usage` (de su última inferencia si trae desglose); `respuestas` = cuántas distintas
 * hay. null si no hay ninguna con consumo.
 */
export function contextoDe(lineas) {
  const ultimos = new Map();
  for (const linea of lineas) {
    if (!linea || !linea.includes('"usage"')) continue;
    let d;
    try {
      d = JSON.parse(linea);
    } catch {
      continue;
    }
    const m = d?.message;
    const uso = m?.usage;
    if (!uso || typeof uso !== 'object' || typeof m.id !== 'string' || !m.id) continue;
    // Reinsertar deja la respuesta en su última posición: la última del Map es la última respuesta.
    ultimos.delete(m.id);
    ultimos.set(m.id, uso);
  }
  if (!ultimos.size) return null;
  const uso = usoDeLaUltimaInferencia([...ultimos.values()].pop());
  return {
    tokens: entero(uso.input_tokens) + entero(uso.cache_read_input_tokens) + entero(uso.cache_creation_input_tokens),
    respuestas: ultimos.size,
  };
}

/** Las líneas completas de los últimos `bytes` de `ruta` (sin la primera, que puede ir cortada). */
export function leerCola(ruta, bytes = COLA) {
  const tam = statSync(ruta).size;
  const inicio = Math.max(0, tam - bytes);
  const buf = Buffer.alloc(tam - inicio);
  const fd = openSync(ruta, 'r');
  try {
    readSync(fd, buf, 0, buf.length, inicio);
  } finally {
    closeSync(fd);
  }
  const desde = inicio > 0 ? buf.indexOf(0x0a) + 1 : 0;
  if (inicio > 0 && desde === 0) return { lineas: [], entero: false, tam };
  return { lineas: buf.subarray(desde).toString('utf8').split('\n'), entero: inicio === 0, tam };
}

/** El contexto de la transcripción `ruta` (null si no existe o no tiene respuestas con consumo). */
export function contextoDeTranscripcion(ruta) {
  try {
    if (!ruta || !existsSync(ruta)) return null;
    const cola = leerCola(ruta, COLA);
    const ctx = contextoDe(cola.lineas);
    if (ctx || cola.entero) return ctx;
    // La última respuesta puede ser más larga que la cola (un Write con un fichero grande).
    return contextoDe(leerCola(ruta, COLA_AMPLIA).lineas);
  } catch {
    return null;
  }
}

// ── Escalón ────────────────────────────────────────────────────────

const rango = (e) => (e ? ESCALONES.indexOf(e) : -1);

/**
 * El escalón de esta llamada: corte (llamadas ≥ corte.llamadas, o `tras_resumen` llamadas después de pedir
 * el resumen), resumen o aviso (lo primero de llamadas, minutos o contexto), o null. Un escalón alcanzado no
 * baja (`previo`, la marca más alta que ya hay).
 */
export function escalonDe({ llamadas = 0, minutos = 0, contexto = null, resumenEn = null, previo = null } = {}, tope = POR_DEFECTO) {
  const pasa = (u) => llamadas >= u.llamadas || minutos >= u.minutos || (Number.isFinite(contexto) && contexto >= u.contexto);
  let e = null;
  if (llamadas >= tope.corte.llamadas || (Number.isFinite(resumenEn) && llamadas - resumenEn >= tope.corte.tras_resumen)) e = 'corte';
  else if (pasa(tope.resumen)) e = 'resumen';
  else if (pasa(tope.aviso)) e = 'aviso';
  return rango(previo) > rango(e) ? previo : e;
}

// ── Ficheros de estado ─────────────────────────────────────────────

/** Apunta una llamada en la cuenta del subagente. Devuelve si la cuenta es nueva. Nunca lanza. */
export function registrarLlamada(root, id, tool, ahora = Date.now()) {
  try {
    const ruta = rutaCuenta(root, id);
    const nueva = !existsSync(ruta);
    if (nueva) mkdirSync(join(root, CARPETA), { recursive: true });
    appendFileSync(ruta, lineaDeLlamada(ahora, tool));
    return nueva;
  } catch {
    return false;
  }
}

/** Crea la marca `nombre` con `valor` si no existe. true si la creó esta llamada. */
export function marcar(root, id, nombre, valor = '') {
  try {
    mkdirSync(join(root, CARPETA), { recursive: true });
    writeFileSync(rutaMarca(root, id, nombre), String(valor), { flag: 'wx' });
    return true;
  } catch {
    return false;
  }
}

function leer(ruta) {
  try {
    return readFileSync(ruta, 'utf8');
  } catch {
    return null;
  }
}

/** La hora de arranque apuntada por subagent-start, o null. */
export function leerInicio(root, id) {
  const texto = leer(rutaInicio(root, id));
  if (texto === null) return null;
  try {
    const d = JSON.parse(texto);
    if (Number.isFinite(d?.t)) return d.t;
    const t = Date.parse(d?.at);
    return Number.isNaN(t) ? null : t;
  } catch {
    return null;
  }
}

/** Apunta la hora de arranque (una vez: al reanudar un subagente no se pisa). true si la apuntó. */
export function apuntarInicio(root, id, agentType = '', ahora = Date.now()) {
  try {
    mkdirSync(join(root, CARPETA), { recursive: true });
    const tipo = typeof agentType === 'string' && TIPO.test(agentType) ? agentType : '';
    writeFileSync(rutaInicio(root, id), JSON.stringify({ t: ahora, at: new Date(ahora).toISOString(), ...(tipo ? { agent_type: tipo } : {}) }), { flag: 'wx' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Lo que decide el escalón de un subagente, leído de sus ficheros y de su transcripción: llamadas, minutos,
 * contexto (null si no se sabe), si no hay transcripción, la llamada en que se pidió el resumen, la marca
 * más alta y el escalón de esta llamada.
 */
export function estadoDe({ root, agentId, payload = {}, tope = POR_DEFECTO }) {
  const { llamadas, tiempos } = leerCuenta(leer(rutaCuenta(root, agentId)) || '');
  const minutos = minutosActivos({ inicio: leerInicio(root, agentId), tiempos });
  const t = transcriptDe({ ...payload, agent_id: agentId });
  const hayTranscripcion = !!t?.ruta && existsSync(t.ruta);
  const ctx = hayTranscripcion ? contextoDeTranscripcion(t.ruta) : null;
  const marcas = {};
  for (const e of ESCALONES) {
    const v = leer(rutaMarca(root, agentId, e));
    if (v !== null) marcas[e] = Number.parseInt(v, 10);
  }
  const previo = [...ESCALONES].reverse().find((e) => e in marcas) || null;
  const resumenEn = 'resumen' in marcas ? (Number.isFinite(marcas.resumen) ? marcas.resumen : llamadas) : null;
  const contexto = ctx ? ctx.tokens : null;
  return {
    llamadas,
    minutos,
    contexto,
    sinTranscripcion: !hayTranscripcion,
    resumenEn,
    marcas,
    previo,
    escalon: escalonDe({ llamadas, minutos, contexto, resumenEn, previo }, tope),
  };
}

/** Los `details` del evento del tablero: claves cerradas y solo cifras, el escalón y el tipo de subagente. */
export function detallesDe({ agentType, step, llamadas, minutos, contexto }) {
  const d = {};
  if (typeof agentType === 'string' && TIPO.test(agentType)) d.agent_type = agentType;
  d.step = step;
  d.calls = entero(llamadas);
  d.minutes = Number.isFinite(minutos) && minutos >= 0 ? Math.round(minutos * 10) / 10 : 0;
  if (Number.isSafeInteger(contexto) && contexto >= 0) d.context_tokens = contexto;
  return d;
}

/** Borra los ficheros de subagentes que no se tocan desde hace `dias` (por defecto, 7). Nunca lanza. */
export function podar(root, { dias = 7, ahora = Date.now() } = {}) {
  try {
    const dir = join(root, CARPETA);
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      try {
        if (ahora - statSync(ruta).mtimeMs > dias * 86_400_000) rmSync(ruta, { force: true });
      } catch {
        // otro proceso lo borró
      }
    }
  } catch {
    // sin carpeta: nada que podar
  }
}

/** Añade las cuentas y su registro a `.quality/.gitignore` del proyecto, si faltan. Nunca lanza. */
export function asegurarIgnorados(root) {
  const ruta = join(root, '.quality', '.gitignore');
  const actual = leer(ruta) || '';
  const faltan = IGNORADOS.filter((l) => !actual.split('\n').includes(l));
  if (!faltan.length) return;
  try {
    mkdirSync(join(root, '.quality'), { recursive: true });
    appendFileSync(ruta, `${actual && !actual.endsWith('\n') ? '\n' : ''}${faltan.join('\n')}\n`);
  } catch {
    // solo lectura: no pasa nada
  }
}

// ── AC-08: la cuenta solo la escribe SpecBox ───────────────────────

const ESCRITURA = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
/** Programas que leen sin escribir; `cd` y `pushd` cambian de carpeta. */
const SOLO_LECTURA = new Set([
  'cat', 'head', 'tail', 'wc', 'ls', 'stat', 'file', 'grep', 'egrep', 'fgrep', 'rg', 'less', 'more', 'jq', 'du',
  'diff', 'cmp', 'md5', 'md5sum', 'shasum', 'sha1sum', 'sha256sum', 'sort', 'uniq', 'cut', 'nl', 'od', 'xxd',
  'hexdump', 'column', 'echo', 'printf', 'test', '[', 'true', 'pwd', 'basename', 'dirname', 'realpath', 'readlink',
  'find', 'cd', 'pushd', 'popd',
]);
const FIND_ESCRIBE = /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/;
const INTERPRETES = new Set(['node', 'python', 'python3', 'perl', 'ruby', 'bash', 'sh', 'zsh', 'dash', 'deno', 'bun', 'php']);
const CODIGO_EN_LINEA = new Set(['-c', '-e', '-E', '-p', '-r', '--eval', '--print', 'eval']);
/** Palabras del shell que abren un bloque: la orden de verdad va detrás (`do rm …`, `then mv …`). */
const PALABRAS_DEL_SHELL = new Set(['sudo', 'env', 'command', 'nice', 'time', 'nohup', 'exec', 'do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{']);

/** Una palabra que nombra la carpeta de las cuentas: `…quality/subagentes…` o un componente `subagentes`. */
const mencionaRuta = (w) => /quality\/+subagentes/i.test(w) || /(^|\/)subagentes(\/|$|\*|\?)/i.test(w);
const programa = (palabra) => String(palabra || '').split('/').pop();
/** `.quality` entera (o un comodín en su primer nivel), como argumento de una orden que no solo lee. */
function esLaCarpetaQuality(arg) {
  const a = String(arg).replace(/^(\.\/)+/, '').replace(/\/+$/, '');
  if (a === '.quality' || a.endsWith('/.quality')) return true;
  const m = /(?:^|\/)\.quality\/([^/]*)$/.exec(a);
  return !!m && /[*?[]/.test(m[1]);
}

/** Los destinos de las redirecciones de salida de una llamada (`> f`, `>>f`, `x>f`, `2>f`, `>| f`, `&> f`). */
function redirecciones(palabras) {
  const destinos = [];
  for (let i = 0; i < palabras.length; i += 1) {
    const w = palabras[i];
    const sola = /^(?:\d*|&)>{1,2}\|?$/.test(w);
    if (sola) {
      if (i + 1 < palabras.length) destinos.push(palabras[i + 1]);
      continue;
    }
    const k = w.indexOf('>');
    if (k < 0) continue;
    const destino = w.slice(k).replace(/^>{1,2}\|?/, '');
    if (destino && !destino.startsWith('&')) destinos.push(destino);
  }
  return destinos;
}

/** La llamada sin asignaciones `X=y` ni `sudo`, `env`, `time`… o palabras de bloque (`do`, `then`) delante. */
function sinPrefijos(palabras) {
  let i = 0;
  while (i < palabras.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(palabras[i]) || PALABRAS_DEL_SHELL.has(palabras[i]))) i += 1;
  return palabras.slice(i);
}

/** Un programa que solo lee, sin `$(…)`, comillas invertidas ni `<(…)` que ejecuten otra cosa dentro. */
function soloLee(palabras) {
  const prog = programa(palabras[0]);
  if (!SOLO_LECTURA.has(prog)) return false;
  if (palabras.some((w) => /\$\(|`|<\(|>\(/.test(w))) return false;
  if (prog === 'find' && palabras.some((w) => FIND_ESCRIBE.test(w))) return false;
  return true;
}

/** Entrar (cd) ahí deja la orden dentro de la carpeta de las cuentas, o de `.quality`. */
function entraEnLaCuenta(palabras) {
  const destino = palabras.slice(1).find((a) => !a.startsWith('-')) || '';
  return mencionaRuta(destino) || esLaCarpetaQuality(destino);
}

/**
 * Por qué una orden de Bash toca la cuenta, o null. Si la orden nombra la carpeta de las cuentas o entra
 * en ella (o en `.quality`) con `cd`, cada llamada tiene que ser de solo lectura y sin redirigir la salida
 * hacia ella: así no se escapan `xargs rm`, un bucle `while … do rm` ni un `node -e` que la borra.
 */
function ordenTocaLaCuenta(command) {
  if (typeof command !== 'string' || !command.trim()) return null;
  const crudas = segments(command);
  const llamadas = crudas.map(sinPrefijos).filter((p) => p.length);
  const esCd = (p) => ['cd', 'pushd'].includes(programa(p[0]));
  // Se mira también el texto entero (el cuerpo de un heredoc no parte la orden: `bash <<EOF … EOF`) y las
  // asignaciones (`d=.quality/subagentes; rm -rf "$d"`, `q=.quality; rm -rf $q`).
  const valores = crudas.flat().filter((w) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(w)).map((w) => w.slice(w.indexOf('=') + 1));
  const estricta =
    /quality\/+subagentes/i.test(command) ||
    crudas.some((p) => p.some(mencionaRuta)) ||
    valores.some(esLaCarpetaQuality) ||
    llamadas.some((p) => esCd(p) && entraEnLaCuenta(p));
  let dentro = false; // tras un `cd` a la carpeta de las cuentas o a `.quality`
  for (const palabras of llamadas) {
    const prog = programa(palabras[0]);
    const args = palabras.slice(1);
    if (esCd(palabras)) {
      dentro = entraEnLaCuenta(palabras);
      continue;
    }
    if (estricta) {
      if (!soloLee(palabras)) return 'orden';
      if (redirecciones(palabras).some((d) => !/^\/dev\//.test(d) && (dentro || mencionaRuta(d)))) return 'orden';
    }
    // Borrar, mover o cambiar `.quality` entera se lleva la cuenta (git solo toca lo que versiona, salvo abajo).
    if (prog !== 'git' && !soloLee(palabras) && args.some(esLaCarpetaQuality)) return 'orden';
    // git clean -x/-X borra lo ignorado (las cuentas lo están); git stash -a/--all se lo lleva.
    if (prog === 'git') {
      const sub = args.find((a) => !a.startsWith('-'));
      if (sub === 'clean' && args.some((a) => /^-[a-zA-Z]*[xX]/.test(a))) return 'orden';
      if (sub === 'stash' && args.some((a) => a === '--all' || /^-[a-zA-Z]*a/.test(a))) return 'orden';
    }
    // Código en línea que nombra .quality (node -e, python -c, bash -c…): no se puede saber qué hace.
    if (INTERPRETES.has(prog) && args.some((a) => CODIGO_EN_LINEA.has(a)) && args.some((a) => a.includes('.quality'))) return 'orden';
  }
  return null;
}

/**
 * Si la llamada del subagente toca la carpeta de las cuentas: 'escritura' (Write, Edit, MultiEdit o
 * NotebookEdit dentro de `.quality/subagentes/`), 'orden' (una orden de Bash que la borra, la mueve, la
 * trunca o la reescribe, también borrando `.quality` entera o entrando con `cd`) o null. Leerla no cuenta.
 */
export function tocaLaCuenta({ toolName, toolInput = {}, root, cwd = root }) {
  if (ESCRITURA.has(toolName)) {
    const ruta = toolInput.file_path || toolInput.notebook_path || toolInput.path || '';
    const rel = relativeToRoot(root, ruta, cwd);
    if (rel === '.quality/subagentes' || rel?.startsWith('.quality/subagentes/')) return 'escritura';
    return null;
  }
  if (toolName === 'Bash') return ordenTocaLaCuenta(toolInput.command);
  return null;
}
