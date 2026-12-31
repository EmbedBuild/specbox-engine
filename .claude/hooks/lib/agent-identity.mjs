/**
 * lib/agent-identity.mjs — el contexto de Claude Code que llama a una tool (US-124 · UC-12402).
 *
 * Claude Code da a cada hook `session_id` y, dentro de un subagente, `agent_id` y `agent_type`. Esos
 * valores los pone Claude Code, no el modelo: con ellos el tablero sabe quién implementó una UC
 * (`start_uc`), si quien la revisa es otro contexto (`record_review_verdict`) y si quien aprueba los
 * criterios es la sesión principal y no un subagente (`approve_criteria`, UC-12502; y la aprobación de
 * un cambio de contrato o de migración, `skip_enforcement` de `impact_radius`, UC-12606), y qué sesión
 * reservó la revisión por riesgo de una historia (`record_story_risk`, UC-14902). Los ponen en la
 * llamada el hook agent-identity o, en FreeForm con el MCP remoto, freeform-fragment (un solo hook
 * cambia cada llamada). Lo que mande el modelo en esos campos se sustituye.
 *
 * UC-17801: el sí de un bloque (`approve_criteria` con `block`) solo vale desde un chat, y esa llamada dice
 * además desde dónde se abrió la sesión (`client_entrypoint`). La variable de entorno no basta: se hereda, y
 * un `claude -p` lanzado con Bash desde un chat dice lo mismo que el chat. Por eso se mira qué hay por encima.
 */

import { spawnSync } from 'node:child_process';

/** Las tools que reciben la identidad del contexto. */
export const IDENTITY_TOOLS = new Set(['start_uc', 'record_review_verdict', 'approve_criteria', 'skip_enforcement', 'record_story_risk']);

const ID_RE = /^[A-Za-z0-9_.:@/-]{1,128}$/;
/** El ejecutable de una sesión. Con mayúscula (`Claude`) es la aplicación de escritorio, que no es una sesión. */
const SESSION_RE = /(^|\/)claude(\.exe)?$/;
/** El primer proceso del sistema, que recoge a los que pierden a su padre. Un chat cuelga de su aplicación o de su terminal. */
const INIT_RE = /(^|\/)(launchd|systemd|init|tini|docker-init|dumb-init)$/;
/** Lo que queda en medio al lanzar una orden: una terminal o un programa que solo lanza otro. Ninguno es la aplicación de un chat. */
const BETWEEN_RE = /(^|\/)-?((ba|z|da|k|tc|c|a|fi)?sh|nohup|env|nice|time|timeout|setsid|caffeinate)$/;

/** `{ client_session_id, client_agent_id?, client_agent_type? }` de la entrada del hook ({} si no hay). */
export function identityFields(payload) {
  const out = {};
  const pairs = [
    ['client_session_id', payload?.session_id],
    ['client_agent_id', payload?.agent_id],
    ['client_agent_type', payload?.agent_type],
  ];
  for (const [key, value] of pairs) {
    if (typeof value === 'string' && ID_RE.test(value.trim())) out[key] = value.trim();
  }
  return out;
}

const ps = (...args) => spawnSync('ps', args, { encoding: 'utf8', timeout: 2000 }).stdout ?? '';

/**
 * Si a esta sesión la lanzó un programa. Hacia arriba, el primer `claude` es ella. No es un chat si por encima hay otro, si
 * cuelga del primer proceso (`nohup claude -p … &`), si se abrió con -p, o si le falta lo que tiene el chat que dice ser
 * (`from`): la terminal, en uno de terminal; en los demás, la aplicación, y no solo terminales. De los demás procesos mira cómo
 * se llaman; de la orden de la sesión, solo si lleva -p. Sin `ps` (Windows), o si no contesta a tiempo, dice que no.
 */
function launchedByAProgram(from) {
  // Una opción por columna: así lo entiende también el `ps` de Alpine.
  const processes = new Map();
  for (const line of ps('-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'tty=', '-o', 'comm=').split('\n')) {
    const [, pid, parent, tty, name] = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*\S)/.exec(line) ?? [];
    if (pid) processes.set(pid, { pid, parent, tty, name });
  }
  const chain = [];
  let pid = String(process.pid);
  while (processes.has(pid)) {
    const found = processes.get(pid);
    processes.delete(pid); // cada uno, una vez: una lista con un círculo no lo deja dando vueltas
    chain.push(found);
    pid = found.parent;
  }
  const at = chain.findIndex(({ name }) => SESSION_RE.test(name));
  if (at < 0) return false;
  const session = chain[at];
  const above = chain.slice(at + 1).map(({ name }) => name);
  if (INIT_RE.test(above[0] ?? '') || above.some((name) => SESSION_RE.test(name))) return true;
  const onlyShells = above.length > 0 && above.every((name) => INIT_RE.test(name) || BETWEEN_RE.test(name));
  if (from === 'cli' ? /^[?-]+$/.test(session.tty) : onlyShells) return true;
  return /(^|\s)(-p|--print)(\s|$)/.test(ps('-p', session.pid, '-o', 'args='));
}

/** `{ client_entrypoint }`: desde dónde se abrió la sesión, `child:<eso>` si la lanzó un programa, o {} si no se sabe. */
function entrypointField() {
  const from = process.env.CLAUDE_CODE_ENTRYPOINT ?? '';
  if (!ID_RE.test(from)) return {};
  return { client_entrypoint: launchedByAProgram(from) ? `child:${from}` : from };
}

/**
 * La entrada de la tool con la identidad del contexto encima (sin los campos que mandó el modelo). Solo el sí de un
 * bloque lleva `client_entrypoint`: las demás tools no tienen ese parámetro y el servidor rechazaría la llamada.
 */
export function withIdentity(toolInput, payload, tool) {
  const {
    client_session_id: _s, client_agent_id: _a, client_agent_type: _t, client_entrypoint: _e, ...rest
  } = toolInput || {};
  const isBlock = tool === 'approve_criteria' && rest.block != null;
  return { ...rest, ...identityFields(payload), ...(isBlock && entrypointField()) };
}
