/**
 * UC-12906 (US-129) — desde un satélite, los hooks usan el tablero del orquestador.
 *
 * El engine conservaba su configuración de antes de ser satélite (un tablero FreeForm congelado) y
 * los hooks la leían antes que la del orquestador. Desde la carpeta del engine:
 * - AC-01: la regla de riesgo, sin marcador de UC, preguntaba a ese tablero y daba «sin comprobar».
 * - AC-02: al cerrar una UC no se pedía la spec viva del orquestador.
 * - AC-04: la hoja de ruta del orquestador se reescribía con las historias del tablero del satélite.
 * - AC-03: un proyecto de un solo repositorio sigue con su propio tablero, en FreeForm y en native.
 * Ejecutar: node --test tests/hooks/satelite-tablero.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CACHE_FILE, healthUrl } from '../../.claude/hooks/lib/server-version.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const hooks = join(repoRoot, '.claude/hooks');
const HOOK = join(hooks, 'app-docs-fragment.mjs');
const CLI = join(hooks, 'lib/riesgo-historia.mjs');
/** Un MCP que no responde (puerto cerrado): las pruebas nunca salen a la red. */
const MCP_URL = 'http://127.0.0.1:9/mcp';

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

function conBase(fn) {
  const base = mkdtempSync(join(tmpdir(), 'satelite-tablero-'));
  try {
    return fn(base);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

/** El tablero congelado que el satélite conserva de antes (lo que tenía el engine). */
const TRACKING_VIEJO = [
  { id: 'v1', name: 'US-CONN-01: Transporte', labels: ['US'], state: 'done', meta: { us_id: 'US-CONN-01' } },
  { id: 'v2', name: 'UC-601: Algo viejo', labels: ['UC'], state: 'done', parent_id: 'v1', meta: { uc_id: 'UC-601' } },
];

/** Un satélite anidado en `orq` con su configuración propia de antes de ser satélite. */
function satelite(orq, branch = 'feature/UC-001-x') {
  return repo(join(orq, 'repositorios', 'engine'), branch, {
    '.claude/settings.local.json': { multirepo: { enabled: true, role: 'satellite', orchestrator: '../..' } },
    '.claude/project-config.json': {
      backend_type: 'freeform',
      board_id: 'ff-viejo',
      freeform_root_absolute: '/no/existe/doc/tracking',
    },
    'doc/tracking/items.json': TRACKING_VIEJO,
  });
}

function config(dir) {
  const code = `import('${join(hooks, 'lib/config.mjs')}').then((m) => process.stdout.write(JSON.stringify(m.getProjectConfig())))`;
  const r = spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

// ── AC-01: la regla de riesgo lee la historia en el tablero del orquestador ─────────────────────

const US = { id: 'us7', name: 'US-07: Cobros', state: 'in_progress', labels: ['US'], meta: { us_id: 'US-07' } };
const uc = (n, state) => ({ id: `uc70${n}`, name: `UC-70${n}: Caso ${n}`, state, labels: ['UC'], parent_id: 'us7', meta: { uc_id: `UC-70${n}` } });

test('AC-01: desde un satélite, la regla de riesgo con solo el id lee la historia del tablero del orquestador', () => conBase((base) => {
  const orq = repo(join(base, 'manager'), 'main', {
    '.claude/settings.local.json': { specbox: { backend_type: 'freeform' } },
    'doc/tracking/items.json': [US, uc(1, 'done'), uc(2, 'review')],
  });
  const sat = satelite(orq, 'main');
  escribir(sat, { 'README.md': 'x\n' });
  git(sat, 'add', '.');
  git(sat, 'commit', '-qm', 'inicio');
  escribir(sat, { 'web/src/pages/Cobros.tsx': 'export const Cobros = () => <p>Cobros</p>;\n' });
  git(sat, 'add', '.');
  git(sat, 'commit', '-qm', 'feat(UC-701): pantalla de cobros (#1)');
  git(sat, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(sat, 'checkout', '-qb', 'feature/UC-702-lista');
  escribir(sat, { 'web/src/pages/Lista.tsx': 'export const Lista = () => <ul />;\n' });
  git(sat, 'add', '.');
  git(sat, 'commit', '-qm', 'feat(UC-702): lista');

  const r = spawnSync(process.execPath, [CLI, '--uc', 'UC-702', '--json'], { cwd: sat, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.notEqual(out.verdict, 'sin_comprobar', out.reason);
  assert.equal(out.us_id, 'US-07');
  assert.equal(out.closes_story, true);
  assert.equal(out.verdict, 'sin_riesgo');
}));

test('AC-01: la configuración de un satélite toma el tablero y el tipo del orquestador (native)', () => conBase((base) => {
  const orq = repo(join(base, 'manager'), 'main', {
    '.claude/project-config.json': { boardId: 'Acme/tablero', backend_type: 'native' },
  });
  const c = config(satelite(orq));
  assert.equal(c.boardId, 'Acme/tablero');
  assert.equal(c.backendType, 'native');
  assert.equal(c.isSpecDriven, true);
}));

// ── AC-02 y AC-04: la spec viva y la hoja de ruta del orquestador ───────────────────────────────

const DOC = `# PRD

<!-- @specbox:zone start kind="auto" id="roadmap" auto_sync_on="complete_uc,move_uc,add_uc,delete_uc,mark_ac_batch" -->
## 5. Roadmap de US

| US | Título | Estado | UCs |
|----|--------|--------|-----|
| US-01 | Cobrar | in_progress | 0/1 |
<!-- @specbox:zone end -->

Fin
`;
const PRD = '# PRD: Cobros\n\n<!-- @specbox:prd format="2" -->\n\n## US-01 — Cobrar\n\n### UC-001: Cobrar con tarjeta\n- [ ] **AC-01**: El cobro queda registrado\n';
const SECTION = [
  '<!-- @specbox:spec us="US-01" start -->',
  '## US-01 — Cobrar',
  '',
  '### UC-001: Cobrar con tarjeta',
  '',
  '- [x] **AC-01**: El cobro queda registrado',
  '',
  '<!-- @specbox:spec us="US-01" end -->',
].join('\n');
const BODY = '## 5. Roadmap de US\n\n| US | Título | Estado | UCs |\n|----|--------|--------|-----|\n| US-01 | Cobrar | done | 1/1 |';

/** Orquestador native en main, con su hoja de ruta y el PRD de US-01; satélite con su tablero viejo. */
function ecosistema(base) {
  const orq = repo(join(base, 'manager'), 'main', {
    '.claude/project-config.json': { boardId: 'Acme/tablero', backend_type: 'native' },
    'doc/app/app_prd.md': DOC,
    'doc/prd/cobros/prd.md': PRD,
  });
  const sat = satelite(orq);
  // la versión del servidor en caché: 6.47.0 o posterior admite la spec viva
  mkdirSync(join(sat, '.quality', 'logs'), { recursive: true });
  writeFileSync(join(sat, CACHE_FILE), JSON.stringify({ url: healthUrl(MCP_URL), version: '6.55.0', at: Date.now() }));
  return { orq, sat };
}

function run(dir, event, tool, toolInput, response) {
  const payload = { hook_event_name: event, tool_name: `mcp__SpecBox-MCP__${tool}`, tool_input: toolInput, tool_response: response, cwd: dir };
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: dir, input: JSON.stringify(payload), encoding: 'utf8', env: { ...process.env, SPECBOX_MCP_URL: MCP_URL },
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout) : null;
}

const remote = (body) => [{ type: 'text', text: JSON.stringify(body) }];

test('AC-02: al cerrar desde un satélite se piden la spec viva y la hoja de ruta, y la sección queda en el orquestador', () => conBase((base) => {
  const { orq, sat } = ecosistema(base);
  const pre = run(sat, 'PreToolUse', 'complete_uc', { board_id: 'Acme/tablero', uc_id: 'UC-001' });
  assert.ok(pre, 'el hook no pidió nada al servidor');
  assert.equal(pre.hookSpecificOutput.updatedInput.with_behavior_doc, true);
  assert.equal(pre.hookSpecificOutput.updatedInput.with_roadmap, true);
  const block = { ok: true, us_id: 'US-01', section: SECTION, sections: { 'US-01': SECTION }, complete_stories: [], date: '2026-12-06', spec_dir: 'doc/spec' };
  run(sat, 'PostToolUse', 'complete_uc', { uc_id: 'UC-001' }, remote({ uc_id: 'UC-001', behavior_doc: block }));
  assert.ok(existsSync(join(orq, 'doc/spec/cobros.md')), 'la spec viva no quedó en el orquestador');
  assert.match(readFileSync(join(orq, 'doc/spec/cobros.md'), 'utf-8'), /UC-001: Cobrar con tarjeta/);
  assert.equal(existsSync(join(sat, 'doc/spec')), false);
}));

test('AC-04: al cerrar desde un satélite, la hoja de ruta del orquestador queda con las historias de su tablero', () => conBase((base) => {
  const { orq, sat } = ecosistema(base);
  const sync = { ok: true, document: 'doc/app/app_prd.md', zone: 'roadmap', roadmap_body: BODY };
  run(sat, 'PostToolUse', 'complete_uc', { uc_id: 'UC-001' }, remote({ uc_id: 'UC-001', app_docs_sync: sync }));
  let doc = readFileSync(join(orq, 'doc/app/app_prd.md'), 'utf-8');
  assert.match(doc, /\| US-01 \| Cobrar \| done \| 1\/1 \|/);
  // una respuesta sin la zona (el servidor no la manda si no se pide) no la rehace con el tablero del satélite
  run(sat, 'PostToolUse', 'mark_ac_batch', { uc_id: 'UC-001' }, remote({ uc_id: 'UC-001' }));
  doc = readFileSync(join(orq, 'doc/app/app_prd.md'), 'utf-8');
  assert.doesNotMatch(doc, /US-CONN/);
  assert.match(doc, /\| US-01 \| Cobrar \| done \| 1\/1 \|/);
}));

// ── AC-03: un proyecto de un solo repositorio sigue con su tablero ──────────────────────────────

test('AC-03: sin multirepo, FreeForm y native siguen con el tablero de su configuración', () => conBase((base) => {
  const ff = repo(join(base, 'ff'), 'main', {
    '.claude/project-config.json': { backend_type: 'freeform', board_id: 'ff-propio' },
  });
  assert.deepEqual(
    (({ boardId, backendType, isSpecDriven, recognizedBy }) => ({ boardId, backendType, isSpecDriven, recognizedBy }))(config(ff)),
    { boardId: 'ff-propio', backendType: 'freeform', isSpecDriven: true, recognizedBy: 'legacy' },
  );
  const nat = repo(join(base, 'nat'), 'main', {
    '.claude/settings.local.json': { specbox: { backend_type: 'native', board_id: 'Acme/web', freeform_root_absolute: '/x' } },
  });
  const c = config(nat);
  assert.deepEqual([c.boardId, c.backendType, c.recognizedBy, c.freeformRoot, c.orchestratorRoot], ['Acme/web', 'native', 'specbox', '/x', '.']);
}));

test('AC-03: un satélite cuyo orquestador no declara tablero conserva el suyo', () => conBase((base) => {
  const orq = repo(join(base, 'manager'), 'main');
  const c = config(satelite(orq));
  assert.equal(c.boardId, 'ff-viejo');
  assert.equal(c.backendType, 'freeform');
  assert.equal(c.orchestratorRoot, '../..');
}));
