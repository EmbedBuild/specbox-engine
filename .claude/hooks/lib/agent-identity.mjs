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

/**
 * Si a esta sesión la lanzó un programa: hacia arriba, el primer `claude` es ella, y por encima hay otro, o no queda nadie
 * (`nohup claude -p … &`). Solo mira cómo se llama cada ejecutable, nunca sus argumentos. Sin `ps` (Windows), o si no
 * contesta a tiempo, dice que no.
 */
function launchedByAProgram() {
  // Una opción por columna: así lo entiende también el `ps` de Alpine.
  const { stdout } = spawnSync('ps', ['-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'comm='], { encoding: 'utf8', timeout: 2000 });
  const processes = new Map();
  for (const line of (stdout ?? '').split('\n')) {
    const [, pid, parent, name] = /^\s*(\d+)\s+(\d+)\s+(.*\S)/.exec(line) ?? [];
    if (pid) processes.set(pid, { parent, name });
  }
  const names = [];
  let pid = String(process.pid);
  while (processes.has(pid)) {
    const { parent, name } = processes.get(pid);
    processes.delete(pid); // cada uno, una vez: una lista con un círculo no lo deja dando vueltas
    names.push(name);
    pid = parent;
  }
  const session = names.findIndex((name) => SESSION_RE.test(name));
  const above = session < 0 ? [] : names.slice(session + 1);
  return INIT_RE.test(above[0] ?? '') || above.some((name) => SESSION_RE.test(name));
}

/** `{ client_entrypoint }`: desde dónde se abrió la sesión, `child:<eso>` si la lanzó un programa, o {} si no se sabe. */
function entrypointField() {
  const from = process.env.CLAUDE_CODE_ENTRYPOINT ?? '';
  if (!ID_RE.test(from)) return {};
  return { client_entrypoint: launchedByAProgram() ? `child:${from}` : from };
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
