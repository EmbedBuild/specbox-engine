#!/usr/bin/env node
/**
 * lib/heartbeat-send.mjs — calcula el latido de la sesión y lo envía al board (US-99 · UC-9901).
 *
 * `mandarLatido` es lo que hacen los dos hooks de la señal (session-heartbeat y stop-reason-guard):
 * lee el estado de la sesión, calcula el latido y, si toca, lo apunta y lanza este mismo fichero en un
 * proceso aparte que no se espera: la sesión nunca espera al board. El estado es de cada sesión
 * (.quality/heartbeat/<sesión>.json): con uno por carpeta, dos sesiones se pisaban la espera (UC-17703).
 * Y está siempre en la carpeta con la que se abrió la sesión (CLAUDE_PROJECT_DIR), aunque ella pase a un
 * satélite: con uno en cada sitio, contestar desde el otro no quitaba la espera.
 *
 * El envío usa la misma credencial que Claude Code para el MCP de SpecBox (~/.specbox/bin/mcp-headers.mjs)
 * y un tope de 3 s por llamada. Un latido que otro más nuevo ya superó no se manda, y el que empieza o
 * quita una espera con motivo se repite unos minutos si el board no responde (UC-17703). Un fallo se anota
 * en .quality/logs/heartbeat.log, como mucho una vez por minuto (AC-03): nunca la credencial ni el latido.
 *
 * Uso: node heartbeat-send.mjs <carpeta del estado> <sesión> <sent_at del latido> [insistir]
 * El latido se lee del estado, no de los argumentos: la frase no queda a la vista en la lista de procesos.
 */

import { spawn } from 'node:child_process';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getProjectConfig } from './config.mjs';
import { SESION, latido as calcular, tocaEnviar } from './heartbeat.mjs';
import { llamarTool } from './mcp-client.mjs';
import { PARADA } from './parada-estado.mjs';
import { enterProjectRoot } from './project-root.mjs';
import { fileAge, git, mkdir, readHookInput, readJsonFile } from './utils.mjs';

export const URL_POR_DEFECTO = 'https://mcp.specbox.build/mcp';
export const REGISTRO = '.quality/logs/heartbeat.log';
const MARCA = '.quality/heartbeat_error.json';
const ESTADOS = '.quality/heartbeat';
/** Una espera dura hasta 7 días: su estado, uno más. */
const VIDA_ESTADO_S = 8 * 86400;
/** Cuándo se repite un latido de espera que no entró, en segundos desde el primer intento. */
export const REINTENTOS_S = [2, 5, 15, 30, 60, 120, 240];
/** Rechazos que no cambian por repetir. */
const DEFINITIVOS = ['UNAUTHENTICATED', 'PROJECT_NOT_VISIBLE'];
/** Lo que el latido deja en el repo y nunca va a git (como read-tracker). La de los estados se ignora sola. */
const IGNORADOS = ['heartbeat_state.json', 'heartbeat_error.json', 'logs/heartbeat.log'];

/** Anota un fallo si no se anotó otro en el último minuto. Devuelve si lo anotó. */
export function anotarFallo(raiz, motivo, ahora = Date.now()) {
  const marca = join(raiz, MARCA);
  let ultimo = 0;
  try {
    ultimo = JSON.parse(readFileSync(marca, 'utf8')).at || 0;
  } catch {
    ultimo = 0;
  }
  if (ahora - ultimo < 60_000) return false;
  try {
    mkdirSync(join(raiz, '.quality/logs'), { recursive: true });
    appendFileSync(join(raiz, REGISTRO), `${new Date(ahora).toISOString()} latido no enviado: ${motivo}\n`);
    writeFileSync(marca, JSON.stringify({ at: ahora }));
  } catch {
    return false;
  }
  return true;
}

/** La cabecera Authorization del dispositivo, o {} si este equipo no tiene credencial. */
export async function cabecerasDelDispositivo(env = process.env) {
  const ayudante = join(env.SPECBOX_HOME || join(homedir(), '.specbox'), 'bin', 'mcp-headers.mjs');
  try {
    const modulo = await import(pathToFileURL(ayudante).href);
    return (await modulo.headersFor({ env })) || {};
  } catch {
    return {};
  }
}

/** Un intento: «enviado», «superado» (hay otro más nuevo), «definitivo» (no cambia por repetir) o «fallo». */
async function intentar({ raiz, latido, env = process.env, fetchImpl = fetch, cabeceras, ahora = Date.now, seguir }) {
  const url = env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
  const h = cabeceras ?? (await cabecerasDelDispositivo({ ...env, CLAUDE_CODE_MCP_SERVER_URL: url }));
  if (!h.Authorization) {
    anotarFallo(raiz, 'este equipo no tiene credencial de SpecBox (specbox login)', ahora());
    return 'definitivo';
  }
  const llamar = (args) => llamarTool({ url, cabeceras: h, nombre: 'report_session_heartbeat', args, fetchImpl, seguir });
  try {
    let r = await llamar(latido);
    // Un servidor anterior no conoce los campos del motivo: contesta un texto de validación, sin `success`.
    if (r && latido.waiting_reason && (typeof r.success !== 'boolean' || r.code === 'INVALID_HEARTBEAT')) {
      const { waiting_reason: _motivo, waiting_detail: _frase, ...sinMotivo } = latido;
      r = await llamar(sinMotivo);
    }
    if (r === null) return 'superado';
    if (r?.success === true) return 'enviado';
    const codigo = /^[A-Z_]{1,40}$/.test(r?.code) ? r.code : 'sin código';
    anotarFallo(raiz, `el board lo rechazó (${codigo})`, ahora());
    return DEFINITIVOS.includes(codigo) ? 'definitivo' : 'fallo';
  } catch (err) {
    anotarFallo(raiz, err?.message || 'fallo', ahora());
    return 'fallo';
  }
}

/** Manda el latido, una vez. Nunca lanza: devuelve true si el board lo aceptó. */
export async function enviarLatido({ raiz, latido, env = process.env, fetchImpl = fetch, cabeceras, ahora = Date.now }) {
  return (await intentar({ raiz, latido, env, fetchImpl, cabeceras, ahora })) === 'enviado';
}

const rutaEstado = (raiz, sesion) => join(raiz, ESTADOS, `${sesion}.json`);

/**
 * Manda el latido que la sesión apuntó con la marca `sent_at`, mientras siga siendo el último. Con
 * `insistir`, si falla lo repite a los `REINTENTOS_S` segundos. Devuelve cómo acabó.
 */
export async function enviarApuntado({ raiz, sesion, marca, insistir = false, esperas = REINTENTOS_S, ...opciones }) {
  const ruta = rutaEstado(raiz, sesion);
  const seguir = () => readJsonFile(ruta)?.sent_at === marca;
  const { sent_at: _marca, ...latido } = readJsonFile(ruta) ?? {};
  const inicio = Date.now();
  let fin = 'superado';
  for (const s of [0, ...(insistir ? esperas : [])]) {
    const falta = inicio + s * 1000 - Date.now();
    if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
    if (!seguir()) return 'superado';
    fin = await intentar({ raiz, latido, seguir, ...opciones });
    if (fin !== 'fallo') return fin;
  }
  return fin;
}

// ── Lo que hacen los hooks ─────────────────────────────────────────────

/** La carpeta de los estados en `raiz`, con su propio .gitignore: el del proyecto no gana ni una línea. */
function prepararEstados(raiz) {
  mkdir(join(raiz, ESTADOS));
  const propio = join(raiz, ESTADOS, '.gitignore');
  if (!existsSync(propio)) writeFileSync(propio, '*\n');
}

function asegurarIgnorados(raiz) {
  const ruta = join(raiz, '.quality/.gitignore');
  let actual = '';
  try {
    actual = readFileSync(ruta, 'utf8');
  } catch {
    actual = '';
  }
  const faltan = IGNORADOS.filter((l) => !actual.split('\n').includes(l));
  if (faltan.length === 0) return;
  try {
    appendFileSync(ruta, `${actual && !actual.endsWith('\n') ? '\n' : ''}${faltan.join('\n')}\n`);
  } catch {
    // solo lectura: no pasa nada
  }
}

/** El fichero más reciente con ese nombre en .quality/evidence/<feature>/, y su edad en segundos. */
function masReciente(nombre) {
  const base = '.quality/evidence';
  if (!existsSync(base)) return { datos: null, edad: Infinity };
  let mejor = null;
  for (const feature of readdirSync(base)) {
    const ruta = join(base, feature, nombre);
    try {
      const t = statSync(ruta).mtimeMs;
      if (!mejor || t > mejor.t) mejor = { ruta, t };
    } catch {
      // no existe en esta feature
    }
  }
  if (!mejor) return { datos: null, edad: Infinity };
  return { datos: readJsonFile(mejor.ruta), edad: (Date.now() - mejor.t) / 1000 };
}

/** La rama actual sin lanzar git cuando el repo es normal (.git/HEAD). */
function ramaActual() {
  try {
    const head = readFileSync('.git/HEAD', 'utf8').trim();
    if (head.startsWith('ref: refs/heads/')) return head.slice('ref: refs/heads/'.length);
  } catch {
    // worktree o sin repo: se pregunta a git
  }
  return git('branch --show-current');
}

/** Quita el estado de las sesiones que ya no pueden estar esperando: el del latido y el de su encargo (UC-17701). */
function limpiarEstados(raiz) {
  for (const carpeta of [join(raiz, ESTADOS), join(raiz, PARADA)].filter((c) => existsSync(c))) {
    for (const nombre of readdirSync(carpeta)) {
      const ruta = join(carpeta, nombre);
      if (nombre !== '.gitignore' && fileAge(ruta) > VIDA_ESTADO_S) rmSync(ruta, { force: true });
    }
  }
}

/** El marcador de la UC activa si es reciente o de esta sesión, que puede llevar días esperando. */
function marcadorVigente(sesion) {
  const ruta = '.quality/active_uc.json';
  const marcador = readJsonFile(ruta);
  return fileAge(ruta) < 86400 || marcador?.session_id === sesion ? marcador : null;
}

/**
 * El latido del evento que recibe el hook: si toca, lo apunta y lanza su envío sin esperarlo. Lee la entrada de stdin y
 * entra en la carpeta del proyecto, salvo que se le pase `leida`: quien ya la leyó llama desde esa carpeta. `decision`:
 * lo que decide la guarda al acabar el turno, como en `esperaConMotivo`.
 */
export function mandarLatido(leida = null, decision = undefined) {
  if (process.env.SPECBOX_HEARTBEAT === 'off') return;
  const { event, payload, cwd } = leida ?? readHookInput();
  const sesion = String(payload.session_id || '');
  if (!SESION.test(sesion)) return;
  if (!leida) enterProjectRoot(cwd); // UC-14805: el tablero, la UC, la rama y el pipeline, los de donde está la sesión
  const { boardId, backendType } = getProjectConfig();
  if (backendType !== 'native' || !boardId) return;

  // Lo de la sesión, en la carpeta con la que se abrió, que no cambia al pasar a un satélite.
  const raiz = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  if (event === 'SessionStart') limpiarEstados(raiz);
  const ruta = rutaEstado(raiz, sesion);
  const apuntado = readJsonFile(ruta);
  const anterior = apuntado?.project_id === boardId ? apuntado : null; // lo dicho a otro tablero no vale en este
  const pipeline = masReciente('pipeline_state.json');
  const checkpoint = masReciente('checkpoint.json');
  const nuevo = calcular({
    evento: event,
    entrada: payload,
    proyecto: boardId,
    marcador: marcadorVigente(sesion),
    rama: ramaActual(),
    pipeline: pipeline.edad < 2 * 3600 ? pipeline.datos : null,
    checkpoint: checkpoint.datos,
    checkpointEdadS: checkpoint.edad,
    anterior,
    decision,
  });
  const ahora = Date.now();
  if (!tocaEnviar(nuevo, anterior, ahora)) return;
  prepararEstados(raiz);
  asegurarIgnorados(raiz);
  // La marca siempre crece: dos latidos del mismo milisegundo no se confunden. Y se escribe de una vez:
  // el proceso que envía la lee mientras tanto.
  const marca = Math.max(ahora, (apuntado?.sent_at || 0) + 1);
  const tmp = `${ruta}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ ...nuevo, sent_at: marca }));
  renameSync(tmp, ruta);
  if (process.env.SPECBOX_HEARTBEAT_DRY_RUN) {
    appendFileSync(process.env.SPECBOX_HEARTBEAT_DRY_RUN, `${JSON.stringify(nuevo)}\n`);
    return;
  }
  const insistir = nuevo.waiting_reason || anterior?.waiting_reason ? ['insistir'] : [];
  spawn(process.execPath, [fileURLToPath(import.meta.url), raiz, sesion, String(marca), ...insistir], {
    detached: true,
    stdio: 'ignore',
  }).unref();
}

const directo = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (directo) {
  const [raiz, sesion, marca, insistir] = process.argv.slice(2);
  const listo = raiz && SESION.test(sesion || '') && Number(marca) > 0;
  (listo ? enviarApuntado({ raiz, sesion, marca: Number(marca), insistir: insistir === 'insistir' }) : Promise.resolve())
    .catch(() => {})
    .finally(() => process.exit(0));
}
