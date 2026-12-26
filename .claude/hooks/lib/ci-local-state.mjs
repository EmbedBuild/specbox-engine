/**
 * lib/ci-local-state.mjs — lo que dice el CI local estándar de una copia de trabajo (UC-14803).
 *
 * El CI local estándar (`scripts/ci-local/lib.sh`, skill ci-local) deja en su carpeta de ejecución
 * `inicio.json` (commit, pid, bloques elegidos y, desde la librería 1.3.0, si la ejecución es
 * completa), un `<bloque>.estado` por bloque («ok|aviso|fallo|saltado <s> [motivo]») y `fin` al
 * terminar («ok|fallo <s> [motivo]»). La carpeta es `CI_LOCAL_LOGS` o
 * `${CI_LOCAL_BASE:-$TMPDIR/ci-local}/<carpeta del repo>`, como en lib.sh.
 *
 * `judge` decide si con ese estado se puede abrir una PR del commit actual. Todo es puro salvo leer
 * la carpeta: el hook hace una sola llamada a git y ninguna a la red.
 */

import { createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { segments } from './shell-segments.mjs';

/** La orden que vuelve a pasar el CI entero. */
export const RERUN = 'bash scripts/ci-local.sh';

/** Si el repo usa el CI local estándar: lleva la librería común. */
export function hasStandardCi(root) {
  return existsSync(join(root, 'scripts', 'ci-local', 'lib.sh'));
}

/** La carpeta de ejecución del CI local de la copia `root`, como la calcula lib.sh. */
export function ciStateDir(root, env = process.env) {
  if (env.CI_LOCAL_LOGS) return env.CI_LOCAL_LOGS;
  const tmp = (env.TMPDIR || tmpdir()).replace(/\/+$/, '');
  return join(env.CI_LOCAL_BASE || join(tmp, 'ci-local'), basename(root));
}

/** La del CI que `specbox recibo` pasa en una copia limpia de `root` (UC-17403). La orden no hereda CI_LOCAL_LOGS. */
export function reciboStateDir(root, env = process.env) {
  return `${ciStateDir(root, { ...env, CI_LOCAL_LOGS: '' })}-recibo`;
}

/** «palabra segundos resto…» de `fin` o de un `.estado`. */
function parseLine(text) {
  const [first = '', seconds = '', ...rest] = String(text || '').trim().split(/\s+/);
  return { estado: first, segundos: Number(seconds) || 0, motivo: rest.join(' ') };
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Si este equipo firmó un recibo en verde de `head` (UC-17403). La clave sale de `verificadores.json`, nunca del
 * propio recibo: quien pueda escribir el fichero se daría el visto bueno. Uno que no se entiende no vale.
 */
export function reciboEnVerde({ root, head, env = process.env }) {
  try {
    const claves = JSON.parse(readText(join(env.SPECBOX_HOME || join(homedir(), '.specbox'), 'verificadores.json')));
    const dir = join(root, '.quality', 'recibos');
    return readdirSync(dir).filter((f) => f.endsWith(`-${head.slice(0, 12)}.json`)).some((f) => {
      try {
        const { receipt, signature } = JSON.parse(readText(join(dir, f)));
        const { board_id: tablero, commit, result } = JSON.parse(receipt);
        if (result !== 'green' || commit !== head || !Object.hasOwn(claves, tablero)) return false;
        const clave = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: claves[tablero] }, format: 'jwk' });
        return verify(null, Buffer.from(receipt, 'utf8'), clave, Buffer.from(signature, 'base64url'));
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

/** El estado de la última ejecución en `dir`: inicio (o null), fin (o null) y el estado de cada bloque elegido. */
export function readCiState(dir) {
  let inicio = null;
  try {
    inicio = JSON.parse(readText(join(dir, 'inicio.json')) || 'null');
  } catch {
    inicio = null;
  }
  const finText = readText(join(dir, 'fin'));
  const estados = {};
  for (const b of Array.isArray(inicio?.bloques) ? inicio.bloques : []) {
    const t = readText(join(dir, `${b}.estado`));
    estados[b] = t === null ? null : parseLine(t);
  }
  // `origen`: el proyecto del que salió la copia de un recibo; la `ruta` de inicio.json es la de la copia, ya borrada.
  return { dir, inicio, fin: finText === null ? null : parseLine(finText), estados, origen: (readText(join(dir, 'origen')) || '').trim() };
}

/** La ruta real (enlaces resueltos; en macOS /var es /private/var), aunque el final ya no exista. */
function real(path) {
  const abs = resolve(path);
  try {
    return realpathSync(abs);
  } catch {
    const parent = dirname(abs);
    return parent === abs ? abs : join(real(parent), basename(abs));
  }
}

/** Si el proceso `pid` sigue vivo (sin mandarle nada). */
export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/**
 * El veredicto para abrir una PR de `head` (sha completo) en la copia `root`:
 * `{ verdict: 'pass' | 'note' | 'block', resultado, title?, lines }`. `resultado` es la clave que va al
 * registro. Las reglas, en orden: sin ejecución de esta copia, de otro commit (AC-02), en marcha o
 * interrumpida, en rojo (AC-01), parcial, y en verde (AC-03; sin el campo «completo», de una librería
 * anterior a 1.3.0, pasa con una nota).
 */
export function judge({ root, head, state, alive = pidAlive }) {
  const { inicio, fin, estados, dir } = state;
  const short = head.slice(0, 7);
  if (!inicio || typeof inicio !== 'object') {
    return {
      verdict: 'block', resultado: 'sin_ejecucion', title: 'CI LOCAL SIN PASAR: la PR no se abre',
      lines: [`No hay ninguna ejecución del CI local de esta copia (${dir}).`, `Pásalo en el commit actual: ${RERUN}`],
    };
  }
  if (inicio.ruta && real(inicio.ruta) !== real(root)) {
    return {
      verdict: 'block', resultado: 'otra_copia', title: 'CI LOCAL SIN PASAR: la PR no se abre',
      lines: [
        `La última ejecución en ${dir} es de otra copia (${inicio.ruta}), no de ${root}.`,
        `Pásalo en esta copia: ${RERUN}`,
      ],
    };
  }
  const ciCommit = String(inicio.commit || '');
  if (ciCommit.length < 7 || !head.startsWith(ciCommit)) {
    return {
      verdict: 'block', resultado: 'otro_commit', title: 'CI LOCAL DE OTRO COMMIT: la PR no se abre',
      lines: [
        `El último CI local es del commit ${ciCommit || '(desconocido)'}; el actual es ${short}.`,
        `Pásalo en el commit actual: ${RERUN}`,
      ],
    };
  }
  if (!fin) {
    if (alive(inicio.pid)) {
      return {
        verdict: 'block', resultado: 'en_marcha', title: 'CI LOCAL EN MARCHA: la PR no se abre todavía',
        lines: [
          `El CI local del commit ${short} está en marcha (proceso ${inicio.pid}).`,
          'Espera a que termine y vuelve a abrir la PR (bash scripts/ci-local/lib.sh estado dice por dónde va).',
        ],
      };
    }
    return {
      verdict: 'block', resultado: 'interrumpida', title: 'CI LOCAL INTERRUMPIDO: la PR no se abre',
      lines: [`La última ejecución del CI local (commit ${short}) se interrumpió sin terminar.`, `Vuelve a pasarlo: ${RERUN}`],
    };
  }
  if (fin.estado !== 'ok') {
    const failed = Object.entries(estados)
      .filter(([, e]) => !e || !['ok', 'aviso', 'saltado'].includes(e.estado))
      .map(([b, e]) => `${b} (${e ? e.estado || 'sin estado' : 'sin estado'})`);
    const lines = [`El CI local del commit ${short} (el actual) terminó en fallo.`];
    if (fin.motivo) lines.push(`Motivo: ${fin.motivo}`);
    if (failed.length) lines.push(`Bloques que fallaron: ${failed.join(', ')}`, `Registros: ${dir}/<bloque>.log`);
    lines.push(`Arregla lo que falla y vuelve a pasarlo: ${RERUN}`);
    return { verdict: 'block', resultado: 'rojo', title: 'CI LOCAL EN ROJO: la PR no se abre', lines };
  }
  if (inicio.completo === false) {
    const ran = Array.isArray(inicio.bloques) ? inicio.bloques.join(', ') : '';
    return {
      verdict: 'block', resultado: 'parcial', title: 'CI LOCAL PARCIAL: la PR no se abre',
      lines: [
        `La última ejecución en verde del commit ${short} solo corrió algunos bloques (${ran}).`,
        `Una PR necesita el CI entero: ${RERUN}`,
      ],
    };
  }
  if (inicio.completo !== true) {
    return {
      verdict: 'note', resultado: 'libreria_sin_completo', title: 'CI local en verde, sin saber si fue completo',
      lines: [
        `La librería del CI local (${inicio.lib || 'anterior a 1.3.0'}) no dice si la ejecución corrió todos los bloques.`,
        'Ponla al día con «ci_local.py actualizar <repo>» (skill ci-local) para que una ejecución parcial no cuente.',
      ],
    };
  }
  return { verdict: 'pass', resultado: 'verde', lines: [] };
}

/**
 * Las carpetas donde la orden abre una PR (`gh pr create`, con variables de entorno delante), en
 * orden. Cada `cd <dir>` anterior cambia la carpeta, resuelta contra la de la sesión. Una mención
 * dentro de comillas, de un heredoc o de `$(…)` no cuenta.
 */
export function prCreateDirs(command, cwd) {
  const dirs = [];
  let dir = resolve(cwd);
  for (const w of segments(String(command || ''))) {
    let i = 0;
    while (i < w.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[i])) i += 1;
    if (w[i] === 'cd') {
      if (w[i + 1] && w[i + 1] !== '-') dir = resolve(dir, w[i + 1].replace(/^~(?=\/|$)/, process.env.HOME || '~'));
      continue;
    }
    const g = w[i];
    if ((g === 'gh' || (g && g.endsWith('/gh'))) && w[i + 1] === 'pr' && w[i + 2] === 'create') dirs.push(dir);
  }
  return dirs;
}
