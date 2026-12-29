/**
 * lib/enforcement-events.mjs — los bloqueos de las medidas que aplican los hooks quedan en el tablero (UC-12213).
 *
 * native: `record_enforcement_event` con la identidad del dispositivo (2,5 s); FreeForm: una línea en
 * doc/tracking/enforcement_events.jsonl. Un `passed` tras un `blocked` de la misma medida y UC cuenta
 * como corregido; un `warned` (US-157) no corrige ni deshace el bloqueo pendiente. `details` (claves
 * cerradas: agent_type, step, calls, minutes, context_tokens, command_class, reason) va tal cual a la tool, que
 * lo valida, y en FreeForm a la misma línea. Nunca lanza.
 */

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { cabecerasDelDispositivo, URL_POR_DEFECTO } from './heartbeat-send.mjs';
import { llamarTool } from './mcp-client.mjs';

const STATE = join('.quality', 'enforcement_blocked.json');

function readState(root) {
  try {
    return JSON.parse(readFileSync(join(root, STATE), 'utf-8')) || {};
  } catch {
    return {};
  }
}

function writeState(root, state) {
  try {
    mkdirSync(dirname(join(root, STATE)), { recursive: true });
    writeFileSync(join(root, STATE), JSON.stringify(state));
  } catch { /* sin estado, la corrección no se registra */ }
}

/** Las claves de la línea de un evento: unos `details` no las pisan. */
const BASE_KEYS = new Set(['measure', 'uc_id', 'outcome', 'at', 'by', 'reason']);

function conDetalles(evento, details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return evento;
  return { ...evento, ...Object.fromEntries(Object.entries(details).filter(([k]) => !BASE_KEYS.has(k))) };
}

/**
 * Registra `blocked`, `passed` o `warned` de `measure` en `ucId`. `config` = getProjectConfig().
 * `details` (opcional) va tal cual a la tool; sin él, la llamada es la de siempre. `conexion`: como en leerPolitica.
 */
export async function recordEnforcementEvent({
  root = process.cwd(),
  config,
  measure,
  ucId,
  outcome,
  by,
  details,
  env = process.env,
  fetchImpl = fetch,
  cabeceras: cabecerasDadas,
  conexion,
}) {
  if (!ucId || !config) return false;
  // Solo un bloqueo o un paso cambian el bloqueo pendiente: un aviso no lo corrige ni lo deshace.
  if (outcome === 'blocked' || outcome === 'passed') {
    const state = readState(root);
    if (outcome === 'blocked') state[measure] = ucId;
    else delete state[measure];
    writeState(root, state);
  }
  const at = new Date().toISOString();
  if (config.backendType === 'freeform') {
    try {
      const dir = config.freeformRoot && isAbsolute(config.freeformRoot) ? config.freeformRoot : join(root, 'doc', 'tracking');
      mkdirSync(dir, { recursive: true });
      const evento = conDetalles({ measure, uc_id: ucId, outcome, at, by }, details);
      appendFileSync(join(dir, 'enforcement_events.jsonl'), `${JSON.stringify(evento)}\n`);
      return true;
    } catch {
      return false;
    }
  }
  if (config.backendType !== 'native' || !config.boardId || env.SPECBOX_ENFORCEMENT_POLICY === 'off') return false;
  const args = { measure, uc_id: ucId, outcome, board_id: config.boardId, ...(details !== undefined ? { details } : {}) };
  try {
    if (conexion) return !!(await conexion.llamar('record_enforcement_event', args))?.success;
    const url = env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
    const cabeceras = cabecerasDadas ?? (await cabecerasDelDispositivo({ ...env, CLAUDE_CODE_MCP_SERVER_URL: url }));
    if (!cabeceras.Authorization) return false;
    const r = await llamarTool({
      url,
      cabeceras,
      nombre: 'record_enforcement_event',
      args,
      topeMs: 2500,
      fetchImpl,
    });
    return !!r?.success;
  } catch {
    return false;
  }
}

/** Si la última vez `measure` bloqueó `ucId`, ahora pasa: se registra la corrección. */
export async function recordCorrectionIfBlocked(args) {
  const state = readState(args.root || process.cwd());
  if (state[args.measure] && state[args.measure] === args.ucId) {
    return recordEnforcementEvent({ ...args, outcome: 'passed' });
  }
  return false;
}
