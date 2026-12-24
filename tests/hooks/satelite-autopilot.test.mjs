/**
 * Desde un satélite, los hooks trabajan con el nivel de autopilot del orquestador.
 *
 * El nivel vive en `specbox.autopilot.level` del `.claude/settings.local.json` del orquestador (el
 * proyecto del tablero). Los hooks lo leían solo del repositorio donde corren, así que desde un
 * satélite sin nivel propio trabajaban en «low»:
 * - merge-guard pedía la aceptación de una persona aunque el orquestador estuviera en «agresivo»;
 * - design-system-gate solo avisaba donde el autopilot bloquea;
 * - las decisiones de las skills (lib/autopilot.mjs) preguntaban todo.
 * Un satélite que declara su propio nivel conserva el suyo, y un proyecto de un solo repositorio
 * sigue con el de su configuración.
 * Ejecutar: node --test tests/hooks/satelite-autopilot.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const hooks = join(repoRoot, '.claude/hooks');
const BOARD = 'EmbedBuild/demo';

function git(dir, ...args) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

function escribir(dir, ficheros) {
  for (const [rel, contenido] of Object.entries(ficheros)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof contenido === 'string' ? contenido : JSON.stringify(contenido));
  }
}

function repo(dir, branch, ficheros = {}) {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', branch);
  git(dir, 'config', 'user.email', 't@t');
  git(dir, 'config', 'user.name', 't');
  escribir(dir, ficheros);
  return dir;
}

async function conBase(fn) {
  const base = mkdtempSync(join(tmpdir(), 'satelite-autopilot-'));
  try {
    return await fn(base);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

const nivel = (level) => (level ? { autopilot: { level } } : {});

/**
 * Orquestador native con su nivel y un satélite anidado en repositorios/engine con el suyo (o sin él).
 * El satélite tiene la UC-701 activa.
 */
function ecosistema(base, { orquestador = 'agresivo', propio = '' } = {}) {
  const orq = repo(join(base, 'manager'), 'main', {
    '.claude/settings.local.json': { boardId: BOARD, backend_type: 'native', specbox: nivel(orquestador) },
  });
  const sat = repo(join(orq, 'repositorios', 'engine'), 'feature/UC-701-x', {
    '.claude/settings.local.json': {
      multirepo: { enabled: true, role: 'satellite', orchestrator: '../..' },
      ...(propio ? { specbox: nivel(propio) } : {}),
    },
    '.quality/active_uc.json': { uc_id: 'UC-701', board_id: BOARD, started_at: '2026-12-01T10:00:00+00:00', reservation: { backend: 'native' } },
  });
  return { orq, sat };
}

// ── merge-guard: la aceptación de una persona, según el nivel ───────────────────────────────────

/** Criterios hechos con su recibo: lo único que falta es (o no) la persona. */
const UC_CON_RECIBOS = {
  uc_id: 'UC-701',
  us_id: 'US-70',
  status: 'review',
  acceptance_criteria: [{ id: 'AC-01', text: 'Cobra', done: true, evidence: [{ type: 'test', label: 'cobra', passed: true }] }],
  human_acceptance: null,
  review_verdicts: [],
};
const HISTORIA_ABIERTA = { success: true, uc_id: 'UC-701', us_id: 'US-70', closes_story: false, ucs: [], latest: null, review: null, rule_version: 'x', supported: true };
const POLITICA = {
  origin: 'new',
  measures: {
    closing_evidence: { mode: 'block', source: 'person', block_since: '2026-11-18T10:00:00+00:00' },
    human_acceptance: { mode: 'block', source: 'person', block_since: '2026-11-18T10:00:00+00:00' },
    sealed_exam: { mode: 'off', source: 'person' },
  },
};

/** Un MCP falso, como el de tablero-native.test.mjs: las tools del tablero con la sesión abierta. */
async function mcpFalso() {
  const abiertas = new Map();
  let n = 0;
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      const m = JSON.parse(cuerpo);
      let sesion = req.headers['mcp-session-id'];
      if (m.method === 'initialize') sesion = `s${++n}`;
      if (m.id === undefined) {
        res.writeHead(202, { 'mcp-session-id': sesion });
        return res.end();
      }
      const responder = (result) => {
        res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': sesion });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
      };
      if (m.method === 'initialize') return responder({ protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } });
      const { name, arguments: args } = m.params;
      const texto = (obj) => responder({ content: [{ type: 'text', text: JSON.stringify(obj) }] });
      if (name === 'set_auth_token') {
        abiertas.set(sesion, args.project_id);
        return texto({ success: true, backend: 'native', board_id: args.project_id });
      }
      if (name === 'get_enforcement_policy') return texto({ success: true, backend_type: 'native', policy: POLITICA });
      if (name === 'record_enforcement_event') return texto({ success: true });
      const abierta = abiertas.get(sesion) === args.board_id;
      if (name === 'get_uc' && abierta) return texto(UC_CON_RECIBOS);
      if (name === 'story_risk_status' && abierta) return texto(HISTORIA_ABIERTA);
      return texto({ success: false, error: `tool ${name} sin tablero o desconocida` });
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, cerrar: () => new Promise((ok) => server.close(ok)) };
}

/** merge-guard de verdad desde `dir`; asíncrono para que el MCP falso responda. */
function mergeGuard(dir, url, casa) {
  const env = { ...process.env, SPECBOX_HOME: casa, SPECBOX_MCP_URL: url, CLAUDE_PROJECT_DIR: dir };
  delete env.SPECBOX_ENFORCEMENT_POLICY;
  return new Promise((ok) => {
    const hijo = spawn(process.execPath, [join(hooks, 'merge-guard.mjs')], { cwd: dir, env });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (c) => (stdout += c));
    hijo.stderr.on('data', (c) => (stderr += c));
    hijo.on('close', (code) => ok({ code, salida: stdout + stderr }));
    hijo.stdin.end(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'gh pr merge 12 --squash' }, cwd: dir }));
  });
}

async function fusionar(opciones) {
  const mcp = await mcpFalso();
  const casa = mkdtempSync(join(tmpdir(), 'specbox-casa-'));
  escribir(casa, { 'bin/mcp-headers.mjs': "export async function headersFor() { return { Authorization: 'Bearer prueba' }; }\n" });
  try {
    return await conBase((base) => mergeGuard(ecosistema(base, opciones).sat, mcp.url, casa));
  } finally {
    await mcp.cerrar();
    rmSync(casa, { recursive: true, force: true });
  }
}

test('desde un satélite sin nivel propio, con el orquestador en «agresivo», merge-guard deja fusionar sin la aceptación de una persona', async () => {
  const r = await fusionar({ orquestador: 'agresivo' });
  assert.equal(r.code, 0, `la fusión tiene que seguir: ${r.salida}`);
  assert.doesNotMatch(r.salida, /human_acceptance/);
}, { timeout: 30_000 });

test('con el orquestador en «equilibrado», desde el satélite sigue haciendo falta la persona', async () => {
  const r = await fusionar({ orquestador: 'equilibrado' });
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /human_acceptance/);
  assert.match(r.salida, /Falta que una persona acepte la UC en el panel/);
}, { timeout: 30_000 });

test('un satélite que declara su propio nivel conserva el suyo', async () => {
  const r = await fusionar({ orquestador: 'agresivo', propio: 'equilibrado' });
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /human_acceptance/);
}, { timeout: 30_000 });

// ── design-system-gate: bloquea en autopilot ────────────────────────────────────────────────────

test('desde un satélite sin nivel propio, con el orquestador en «agresivo», design-system-gate bloquea una brecha de diseño', () => conBase((base) => {
  const { sat } = ecosistema(base, { orquestador: 'agresivo' });
  mkdirSync(join(sat, 'src/styles/tokens'), { recursive: true });
  copyFileSync(join(repoRoot, 'tests/fixtures/design_system/tinta.design-system.tokens.json'), join(sat, 'src/styles/tokens/design-system.tokens.json'));
  git(sat, 'add', '-A');
  git(sat, 'commit', '-qm', 'tokens');
  escribir(sat, { 'src/Promo.tsx': "export const P = () => <div style={{ color: '#FF0000' }}>x</div>;\n" });
  const r = spawnSync(process.execPath, [join(hooks, 'design-system-gate.mjs')], {
    cwd: sat,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'gh pr create --title x --body y' }, cwd: sat }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: sat },
  });
  assert.equal(r.status, 2, `en autopilot la brecha detiene la PR: ${r.stdout}${r.stderr}`);
  assert.match(r.stderr, /#FF0000/i);
}));

// ── lib/autopilot.mjs: las decisiones de las skills ─────────────────────────────────────────────

function nivelDe(dir) {
  const code = `import('${join(hooks, 'lib/autopilot.mjs')}').then((m) => process.stdout.write(m.loadAutopilotConfig('.').level))`;
  const r = spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

test('las decisiones de las skills, desde un satélite sin nivel propio, van con el nivel del orquestador', () => conBase((base) => {
  assert.equal(nivelDe(ecosistema(base, { orquestador: 'agresivo' }).sat), 'agresivo');
}));

test('un satélite con nivel propio y un proyecto de un solo repositorio siguen con el suyo', () => conBase((base) => {
  assert.equal(nivelDe(ecosistema(join(base, 'a'), { orquestador: 'agresivo', propio: 'conservador' }).sat), 'conservador');
  const solo = repo(join(base, 'solo'), 'main', { '.claude/settings.local.json': { specbox: nivel('equilibrado') } });
  assert.equal(nivelDe(solo), 'equilibrado');
  const sinNivel = repo(join(base, 'sin'), 'main', { '.claude/settings.local.json': { specbox: {} } });
  assert.equal(nivelDe(sinNivel), 'low');
}));
