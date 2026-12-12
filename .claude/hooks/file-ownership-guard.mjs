#!/usr/bin/env node
/**
 * file-ownership-guard.mjs — PreToolUse hook for Write/Edit (v5.32.0).
 *
 * Validates that the active sub-agent (declared in
 * .quality/active_agent.json) only writes inside its declared
 * ownership in .claude/skills/implement/file-ownership.md.
 *
 * Behaviour:
 *   - No active_agent.json    → no-op (the orchestrator itself is
 *                              acting; not subject to this guard).
 *   - mode=warn (default)     → stderr WARNING, exit 0.
 *   - mode=strict             → stderr BLOCKED, exit 2 with actionable
 *                              message (which agent should own the path).
 *   - mode=off                → no-op.
 *
 * Settings:
 *   specbox.implement.task_isolation.ownership_mode (default "warn")
 *
 * UC-15704 (US-157), medida `orchestrator_code` («warn» por defecto): durante /implement, el código de una fase lo
 * escribe el agente de fase. Cuando se dan las cuatro condiciones, el hook deja un aviso (additionalContext) y la
 * escritura sigue; nunca bloquea («block» se lee como «warn»; «off» no hace nada):
 *   - la llamada es de la sesión principal (sin `agent_id` en la entrada);
 *   - hay una UC activa (`.quality/active_uc.json` de menos de 24 h);
 *   - su `.quality/evidence/<feature>/pipeline_state.json` tiene menos de 24 h y una fase en curso
 *     (`current_phase` no vacía y distinta de «done», «complete» o «completed»);
 *   - el fichero, relativo al proyecto, es código por su extensión (.py, .ts, .tsx, .js, .jsx, .mjs, .cjs, .php,
 *     .dart, .go, .rb, .java, .kt, .swift, .vue, .svelte, .rs) en cualquier carpeta (también app/, routes/ y
 *     database/ de Laravel, server/ y los hooks), salvo pruebas, documentación, estado y configuración
 *     (`esCodigoDeFase`).
 * La medida se lee solo entonces. Al tablero va un `warned` como mucho una vez por UC (marca en
 * `.quality/logs/orchestrator-code/<UC>`), sin la ruta ni el contenido: FreeForm en línea; native en un proceso
 * aparte que no se espera. El aviso se suma a la nota de propiedad cuando las dos aplican; las rutas que bloquean
 * (exit 2) no cambian ni registran nada. Un error interno deja el hook como antes.
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseOwnershipMap, pathAllowedForAgent, isSuspiciousPath } from './lib/ownership-map.mjs';
import { readActiveAgent } from './lib/execution-context.mjs';
import { noteWith } from './lib/output.mjs';
import { enterProjectRoot, relativeToRoot } from './lib/project-root.mjs';
import { primeraVez } from './lib/aviso-una-vez.mjs';

const SETTINGS_PATH = '.claude/settings.local.json';
const TASK_ISOLATION_CACHE = '.quality/task_isolation.json';
const DEFAULT_MODE = 'warn';

const MEDIDA = 'orchestrator_code';
const POR = 'file-ownership-guard';
const DIA_MS = 24 * 3600 * 1000;
const FASES_TERMINADAS = new Set(['done', 'complete', 'completed']);
// Código, para orchestrator_code: por su extensión y en cualquier carpeta (Laravel app/, routes/, database/; server/;
// los hooks), salvo pruebas, documentación y estado. La configuración (.json, .yaml, .yml, .toml) no tiene extensión
// de código.
const EXTENSIONES_DE_CODIGO = /\.(?:py|ts|tsx|js|jsx|mjs|cjs|php|dart|go|rb|java|kt|swift|vue|svelte|rs)$/;
const CARPETAS_DE_PRUEBAS = new Set(['tests', 'test', 'spec', 'e2e', '__tests__']);
const CARPETAS_DE_DOCUMENTACION = new Set(['doc', 'docs', '.quality']);
const FICHERO_DE_PRUEBAS = /\.test\.|\.spec\.|_test\.|Test\.php$|^test_.*\.py$/;
const AVISADOS = join('.quality', 'logs', 'orchestrator-code');

// Proceso aparte para el tablero native (UC-15704): `node file-ownership-guard.mjs --evento <raíz> '<argumentos JSON>'`.
if (process.argv[2] === '--evento') {
  try {
    const root = process.argv[3];
    const datos = JSON.parse(process.argv[4] || 'null');
    process.chdir(root);
    const { getProjectConfig } = await import('./lib/config.mjs');
    const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
    await recordEnforcementEvent({ ...datos, root, config: getProjectConfig(root), by: POR });
  } catch {
    // sin tablero: el aviso ya se dio
  }
  process.exit(0);
}

const raw = readStdinSync();
let payload = {};
try { payload = JSON.parse(raw); } catch { /* ignore */ }
// UC-14805: un fichero relativo, contra la carpeta de la sesión; lo demás, desde la del proyecto.
const sessionCwd = payload?.cwd || process.cwd();
const projectRootDir = enterProjectRoot(sessionCwd);

const toolName = payload?.tool_name || payload?.toolName || '';
if (toolName !== 'Write' && toolName !== 'Edit') {
  process.exit(0);
}

// UC-15704: el aviso de código de la sesión principal se calcula antes de la regla de propiedad y sale (y va al
// tablero) solo en las salidas sin bloqueo, con una sola nota por llamada.
const avisoSesion = await avisoCodigoSesionPrincipal(payload);

const active = readActiveAgent();
if (!active?.agent) {
  // No active sub-agent = the orchestrator is doing the write itself.
  // Out of the ownership rule (UC-15704 may still leave its note).
  await salir();
}

const mode = readMode();
if (mode === 'off') {
  await salir();
}

const filePath = extractFilePath(payload);
if (!filePath) {
  // Can't extract the target path — fail open.
  await salir();
}

if (isSuspiciousPath(filePath)) {
  // Always block path traversal, regardless of mode.
  console.error(
    `[file-ownership-guard] BLOCKED — suspicious path '${filePath}' ` +
      `(.. or absolute path). Use a repo-relative path inside the project root.`
  );
  bumpCounter('tasks_failed_ownership');
  process.exit(2);
}

const map = parseOwnershipMap();
const allowed = pathAllowedForAgent(filePath, active.agent, map);

if (allowed === true) {
  await salir();
}

if (allowed === null) {
  // Unknown agent or empty ownership → fail-open with a hint, once per agent and session (UC-15806, K-04).
  if (!primeraVez(payload?.session_id, `propiedad-sin-mapa-${active.agent}`)) await salir();
  await nota('[file-ownership-guard] Agente sin mapa de propiedad', [
    `${active.agent} no está en el mapa de propiedad (o el mapa está vacío): ${filePath} se permite.`,
    'Si no es lo esperado, ejecuta specbox hooks update (instala el mapa) o añade el agente a .claude/skills/implement/file-ownership.md.',
  ]);
}

// allowed === false → mismatch
const ownerHint = suggestOwner(filePath, map);
const message = ownerHint
  ? `Path ${filePath} is owned by ${ownerHint}, not ${active.agent}. ` +
    `Either delegate the write to ${ownerHint}, or report it as a pending dependency.`
  : `Path ${filePath} does not match the ownership of ${active.agent}. ` +
    `Either delegate the write to the correct agent, or report it as a pending dependency.`;

bumpCounter('tasks_failed_ownership');

if (mode === 'strict') {
  console.error(`[file-ownership-guard] BLOCKED — ${message}`);
  process.exit(2);
}

// warn: a note to the agent (US-93/UC-9302: stderr with exit 0 reaches nobody).
await nota('[file-ownership-guard] Escritura fuera de lo que le toca a este agente', [message, 'La escritura sigue (modo aviso).']);

// ── Helpers ───────────────────────────────────────────────────────────

/** Salida sin bloqueo: el aviso de UC-15704 si lo hay (y su evento); si no, en silencio. Termina el proceso. */
async function salir() {
  if (avisoSesion) {
    await registrarAviso(avisoSesion);
    noteWith('PreToolUse', '[file-ownership-guard] Código de la sesión principal durante /implement', [avisoSesion.texto]);
  }
  process.exit(0);
}

/** Una nota de propiedad, con el aviso de UC-15704 al final si lo hay. Termina el proceso (noteWith). */
async function nota(title, lines) {
  if (avisoSesion) await registrarAviso(avisoSesion);
  noteWith('PreToolUse', title, avisoSesion ? [...lines, '', avisoSesion.texto] : lines);
}

/**
 * UC-15704: el aviso cuando la sesión principal escribe código durante /implement ({ texto, ucId, config }), o
 * null. Las comprobaciones baratas van primero; la medida (que en native puede preguntar al tablero) solo al final.
 * No registra nada: el evento sale con la nota, solo si la escritura sigue. Nunca lanza.
 */
async function avisoCodigoSesionPrincipal(entrada) {
  try {
    // 1. Solo la sesión principal: la llamada de un subagente trae agent_id.
    if (typeof entrada?.agent_id === 'string' && entrada.agent_id) return null;
    // 2. Una UC activa.
    const { getActiveUC, getProjectConfig } = await import('./lib/config.mjs');
    const uc = getActiveUC();
    if (!uc?.ucId) return null;
    // 3. Código, con la ruta relativa al proyecto (fuera del proyecto, nada).
    const ti = entrada?.tool_input ?? {};
    const pedido = typeof ti.file_path === 'string' ? ti.file_path : typeof ti.path === 'string' ? ti.path : '';
    const ruta = relativeToRoot(process.cwd(), pedido, sessionCwd);
    if (!ruta || !esCodigoDeFase(ruta)) return null;
    // 4. /implement en marcha: pipeline_state.json de menos de 24 h con una fase en curso.
    const fase = faseEnCurso(uc.feature || uc.ucId);
    if (!fase) return null;
    // 5. La medida: «off» no hace nada; «block» se lee como «warn» (esta medida nunca bloquea).
    const { leerPolitica, modoDe, textoDeMedida } = await import('./lib/enforcement-policy.mjs');
    const config = getProjectConfig(projectRootDir);
    const politica = await leerPolitica({
      root: projectRootDir,
      backendType: config.backendType,
      boardId: config.boardId,
      trackingDir: config.freeformRoot,
      topeMs: 1500,
    });
    if (modoDe(politica, MEDIDA) === 'off') return null;
    const texto = textoDeMedida({
      medida: MEDIDA,
      modo: 'warn',
      motivo: `con la UC ${uc.ucId} en /implement (fase «${fase.slice(0, 40)}» en curso), la sesión principal escribe código (${ruta.slice(0, 200)}).`,
      comoSeguir: 'el código de una fase lo escribe el agente de fase: lánzalo con subagent_type: "specbox-fase" y deja a la sesión principal el estado, el tablero, el CI local y la PR. La escritura sigue (esta medida solo avisa).',
    });
    return { texto, ucId: uc.ucId, config };
  } catch {
    return null;
  }
}

/**
 * ¿Es código de una fase? `ruta` relativa al proyecto, con «/». Por la extensión, en cualquier carpeta, salvo
 * pruebas (carpetas tests/, test/, spec/, e2e/, __tests__/; ficheros *.test.*, *.spec.*, *_test.*, *Test.php,
 * test_*.py) y documentación o estado (doc/, docs/, .quality/, .claude/skills/; los .md y la configuración no tienen
 * extensión de código).
 */
function esCodigoDeFase(ruta) {
  const partes = String(ruta).split('/').filter(Boolean);
  const nombre = partes.pop() || '';
  if (!EXTENSIONES_DE_CODIGO.test(nombre) || FICHERO_DE_PRUEBAS.test(nombre)) return false;
  if (partes.some((p) => CARPETAS_DE_PRUEBAS.has(p) || CARPETAS_DE_DOCUMENTACION.has(p))) return false;
  return !partes.some((p, i) => p === '.claude' && partes[i + 1] === 'skills');
}

/** La fase en curso de `.quality/evidence/<feature>/pipeline_state.json` si tiene menos de 24 h, o ''. */
function faseEnCurso(feature) {
  const ruta = join('.quality', 'evidence', String(feature), 'pipeline_state.json');
  try {
    if (Date.now() - statSync(ruta).mtimeMs >= DIA_MS) return '';
    const estado = JSON.parse(readFileSync(ruta, 'utf-8'));
    const fase = typeof estado?.current_phase === 'string' ? estado.current_phase.trim() : '';
    return fase && !FASES_TERMINADAS.has(fase.toLowerCase()) ? fase : '';
  } catch {
    return '';
  }
}

/**
 * Un `warned` al tablero como mucho una vez por UC, sin la ruta ni el contenido: la marca se crea en exclusiva
 * (`wx`), así que dos escrituras seguidas no mandan dos. FreeForm en línea; native en un proceso aparte. Nunca lanza.
 */
async function registrarAviso({ config, ucId }) {
  const root = projectRootDir;
  const freeform = config?.backendType === 'freeform';
  const native = config?.backendType === 'native' && !!config.boardId && process.env.SPECBOX_ENFORCEMENT_POLICY !== 'off';
  if (!freeform && !native) return;
  try {
    const dir = join(root, AVISADOS);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ucId.replace(/[^A-Za-z0-9_.-]/g, '_')), `${new Date().toISOString()}\n`, { flag: 'wx' });
  } catch {
    return; // ya avisado en esta UC (o sin poder marcarlo: mejor no inundar el tablero)
  }
  const args = { measure: MEDIDA, ucId, outcome: 'warned' };
  if (freeform) {
    try {
      const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
      await recordEnforcementEvent({ ...args, root, config, by: POR });
    } catch {
      // sin tablero: el aviso ya se dio
    }
    return;
  }
  try {
    const { spawn } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url), '--evento', root, JSON.stringify(args)], { detached: true, stdio: 'ignore' });
    hijo.unref();
  } catch {
    // sin proceso aparte: el aviso ya se dio
  }
}

function readStdinSync() {
  try { return readFileSync(0, 'utf-8'); } catch { return ''; }
}

function readMode() {
  if (!existsSync(SETTINGS_PATH)) return DEFAULT_MODE;
  try {
    const settings = JSON.parse(readFileSync(SETTINGS_PATH, 'utf-8'));
    const m = settings?.specbox?.implement?.task_isolation?.ownership_mode;
    return typeof m === 'string' ? m : DEFAULT_MODE;
  } catch { return DEFAULT_MODE; }
}

function extractFilePath(payload) {
  const ti = payload?.tool_input ?? {};
  if (typeof ti.file_path === 'string') return normalisePath(ti.file_path);
  if (typeof ti.path === 'string') return normalisePath(ti.path);
  return null;
}

function normalisePath(p) {
  if (!p) return p;
  // Matching is done relative to the project root (UC-14805: a relative path comes from the
  // session's folder, which may be a subfolder).
  const rel = relativeToRoot(process.cwd(), p, sessionCwd);
  if (rel !== null) return rel;
  // Outside the project: an absolute path stays absolute and a «../» stays, so isSuspiciousPath
  // catches them.
  return p.startsWith('/') ? p : p.replace(/^\.\//, '');
}

function suggestOwner(path, map) {
  for (const [agent, globs] of Object.entries(map)) {
    if (pathAllowedForAgent(path, agent, { [agent]: globs }) === true) {
      return agent;
    }
  }
  return null;
}

function bumpCounter(key) {
  try {
    let cache = {};
    if (existsSync(TASK_ISOLATION_CACHE)) {
      try {
        cache = JSON.parse(readFileSync(TASK_ISOLATION_CACHE, 'utf-8'));
      } catch { cache = {}; }
    }
    cache[key] = (cache[key] || 0) + 1;
    cache.last_event_at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    mkdirSync(dirname(TASK_ISOLATION_CACHE), { recursive: true });
    writeFileSync(
      TASK_ISOLATION_CACHE,
      JSON.stringify(cache, null, 2),
      'utf-8'
    );
  } catch { /* best-effort */ }
}
