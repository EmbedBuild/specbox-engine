/**
 * Smoke tests for file-ownership-guard.mjs and lib/ownership-map.mjs (v5.32.0).
 *
 * UC-15704 (US-157), medida `orchestrator_code`: durante /implement, el código que escribe la sesión principal deja
 * un aviso de que el código de una fase lo escribe el agente de fase, y la escritura sigue (AC-05). Cada prueba lanza
 * el hook como Claude Code, con `CLAUDE_PROJECT_DIR` en un proyecto temporal y sin preguntar al tablero.
 *
 * Ejecutar: node --test tests/hooks/file-ownership-guard.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseOwnershipCell,
  parseOwnershipMap,
  globToRegExp,
  isSuspiciousPath,
  pathAllowedForAgent,
} from '../../.claude/hooks/lib/ownership-map.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const hookPath = join(repoRoot, '.claude/hooks/file-ownership-guard.mjs');
const realOwnershipMd = join(repoRoot, '.claude/skills/implement/file-ownership.md');

// ── parseOwnershipCell ────────────────────────────────────────────────

function testParseOwnershipCellSplitsCommas() {
  assert.deepEqual(
    parseOwnershipCell('lib/features/**, src/features/**, app/**'),
    ['lib/features/**', 'src/features/**', 'app/**']
  );
}

function testParseOwnershipCellEmpty() {
  assert.deepEqual(parseOwnershipCell(''), []);
  assert.deepEqual(parseOwnershipCell(undefined), []);
}

// ── parseOwnershipMap ─────────────────────────────────────────────────

function testParseRealOwnershipMap() {
  const map = parseOwnershipMap(realOwnershipMd);
  assert.ok(Object.keys(map).length >= 8, 'expected >=8 agents in map');
  assert.ok(map['AG-01'].length > 0);
  assert.ok(map['AG-04'].length > 0);
}

function testParseMissingFileReturnsEmpty() {
  const map = parseOwnershipMap('/path/that/does/not/exist.md');
  assert.deepEqual(map, {});
}

// ── globToRegExp ──────────────────────────────────────────────────────

function testGlobMatchesDoubleStar() {
  const r = globToRegExp('lib/features/**');
  assert.equal(r.test('lib/features/staff/x.dart'), true);
  assert.equal(r.test('lib/features/x.dart'), true);
  assert.equal(r.test('lib/widgets/x.dart'), false);
}

function testGlobMatchesMiddleDoubleStar() {
  const r = globToRegExp('lib/**/widgets/**');
  assert.equal(r.test('lib/foo/widgets/x.dart'), true);
  assert.equal(r.test('lib/widgets/x.dart'), true);
  assert.equal(r.test('lib/foo/screens/x.dart'), false);
}

function testGlobMatchesSingleStar() {
  const r = globToRegExp('lib/*.dart');
  assert.equal(r.test('lib/main.dart'), true);
  assert.equal(r.test('lib/sub/main.dart'), false);
}

function testGlobMatchesQuestion() {
  const r = globToRegExp('lib/file?.dart');
  assert.equal(r.test('lib/file1.dart'), true);
  assert.equal(r.test('lib/files.dart'), true);
  assert.equal(r.test('lib/file12.dart'), false);
}

// ── isSuspiciousPath ──────────────────────────────────────────────────

function testSuspiciousDoubleDot() {
  assert.equal(isSuspiciousPath('../etc/passwd'), true);
}

function testSuspiciousAbsolute() {
  assert.equal(isSuspiciousPath('/etc/passwd'), true);
}

function testSuspiciousEmpty() {
  assert.equal(isSuspiciousPath(''), true);
  assert.equal(isSuspiciousPath(null), true);
}

function testNotSuspiciousNormal() {
  assert.equal(isSuspiciousPath('lib/main.dart'), false);
}

// ── pathAllowedForAgent ───────────────────────────────────────────────

function testPathAllowedHappy() {
  const map = parseOwnershipMap(realOwnershipMd);
  assert.equal(pathAllowedForAgent('lib/features/staff/x.dart', 'AG-01', map), true);
  assert.equal(pathAllowedForAgent('test/foo.dart', 'AG-04', map), true);
  assert.equal(pathAllowedForAgent('supabase/migrations/01.sql', 'AG-03', map), true);
}

function testPathAllowedMismatch() {
  const map = parseOwnershipMap(realOwnershipMd);
  assert.equal(pathAllowedForAgent('test/foo.dart', 'AG-01', map), false);
  assert.equal(pathAllowedForAgent('supabase/migrations/01.sql', 'AG-01', map), false);
}

function testPathAllowedUnknownAgent() {
  const map = parseOwnershipMap(realOwnershipMd);
  assert.equal(pathAllowedForAgent('foo.dart', 'AG-99', map), null);
}

// ── hook end-to-end ───────────────────────────────────────────────────

function makeTempDir() {
  const dir = join('/tmp', `v532-own-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  // Provide the ownership map at the conventional location.
  mkdirSync(join(dir, '.claude/skills/implement'), { recursive: true });
  copyFileSync(realOwnershipMd, join(dir, '.claude/skills/implement/file-ownership.md'));
  // .quality dir for active_agent.json
  mkdirSync(join(dir, '.quality'), { recursive: true });
  return dir;
}

function setActiveAgent(cwd, agent) {
  writeFileSync(
    join(cwd, '.quality/active_agent.json'),
    JSON.stringify({ agent, feature_slug: 'uc-x', phase: 'feature', started_at: 'now' })
  );
}

function setSettings(cwd, mode) {
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  writeFileSync(
    join(cwd, '.claude/settings.local.json'),
    JSON.stringify({ specbox: { implement: { task_isolation: { ownership_mode: mode } } } })
  );
}

function runHook(payload, cwd) {
  const result = spawnSync('node', [hookPath], {
    input: JSON.stringify({ cwd, ...payload }),
    cwd,
    encoding: 'utf-8',
    // El proyecto es la carpeta temporal y nada sale al tablero, aunque la sesión que lanza las pruebas tenga una UC.
    env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  // A warning reaches the agent as additionalContext (US-93/UC-9302), not on stderr.
  let note = '';
  try { note = JSON.parse(result.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* not a note */ }
  return { code: result.status, stderr: result.stderr, note };
}

function testHookNoOpWithoutActiveAgent() {
  const cwd = makeTempDir();
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'test/foo.dart' } },
      cwd
    );
    assert.equal(r.code, 0);
    assert.equal(r.stderr, '');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookAllowsAgentInOwnership() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'lib/features/staff/x.dart' } },
      cwd
    );
    assert.equal(r.code, 0);
    assert.equal(r.stderr, '');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookWarnsOnMismatch() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'test/foo.dart' } },
      cwd
    );
    assert.equal(r.code, 0);
    assert.match(r.note, /fuera de lo que le toca/);
    assert.match(r.note, /AG-04/); // suggestion
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookBlocksInStrictMode() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  setSettings(cwd, 'strict');
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'supabase/migrations/01.sql' } },
      cwd
    );
    assert.equal(r.code, 2);
    assert.match(r.stderr, /BLOCKED/);
    assert.match(r.stderr, /AG-03/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookBlocksSuspiciousPathAlways() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  // Even in default warn mode, ../ is blocked.
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: '../etc/passwd' } },
      cwd
    );
    assert.equal(r.code, 2);
    assert.match(r.stderr, /BLOCKED/);
    assert.match(r.stderr, /suspicious/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookFailsOpenForUnknownAgent() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-99');
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'foo.dart' } },
      cwd
    );
    assert.equal(r.code, 0);
    assert.match(r.note, /sin mapa de propiedad/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookOffMode() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  setSettings(cwd, 'off');
  try {
    const r = runHook(
      { tool_name: 'Write', tool_input: { file_path: 'test/foo.dart' } },
      cwd
    );
    assert.equal(r.code, 0);
    assert.equal(r.stderr, '');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function testHookNoOpForReadTool() {
  const cwd = makeTempDir();
  setActiveAgent(cwd, 'AG-01');
  try {
    const r = runHook({ tool_name: 'Read', tool_input: { file_path: 'lib/main.dart' } }, cwd);
    assert.equal(r.code, 0);
    assert.equal(r.stderr, '');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

// ── runner ────────────────────────────────────────────────────────────

const tests = [
  testParseOwnershipCellSplitsCommas,
  testParseOwnershipCellEmpty,
  testParseRealOwnershipMap,
  testParseMissingFileReturnsEmpty,
  testGlobMatchesDoubleStar,
  testGlobMatchesMiddleDoubleStar,
  testGlobMatchesSingleStar,
  testGlobMatchesQuestion,
  testSuspiciousDoubleDot,
  testSuspiciousAbsolute,
  testSuspiciousEmpty,
  testNotSuspiciousNormal,
  testPathAllowedHappy,
  testPathAllowedMismatch,
  testPathAllowedUnknownAgent,
  testHookNoOpWithoutActiveAgent,
  testHookAllowsAgentInOwnership,
  testHookWarnsOnMismatch,
  testHookBlocksInStrictMode,
  testHookBlocksSuspiciousPathAlways,
  testHookFailsOpenForUnknownAgent,
  testHookOffMode,
  testHookNoOpForReadTool,
];

for (const t of tests) test(t.name, t);

// ── UC-15704: código de la sesión principal durante /implement (medida orchestrator_code) ──

/**
 * Un proyecto FreeForm temporal con una UC activa y /implement en marcha. `modo` = el de orchestrator_code (sin él,
 * el de partida); `uc: 'vieja'` = marcador de hace 25 h; `pipeline` = contenido de pipeline_state.json (null = sin
 * fichero); `pipelineViejo` = de hace 25 h.
 */
function proyecto({ uc = true, modo = null, pipeline = { current_phase: 'feature_code' }, pipelineViejo = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'ownership-sesion-')));
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), contenido);
  };
  const hace25h = (Date.now() - 25 * 3600 * 1000) / 1000;
  escribir('.claude/settings.local.json', JSON.stringify({ specbox: { backend_type: 'freeform' } }));
  escribir('.claude/skills/implement/file-ownership.md', readFileSync(realOwnershipMd, 'utf-8'));
  escribir('doc/tracking/policy.json', JSON.stringify({ schema: 1, origin: 'existing', skips: [], measures: modo ? { orchestrator_code: { mode: modo } } : {} }));
  if (uc) {
    escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    if (uc === 'vieja') utimesSync(join(root, '.quality/active_uc.json'), hace25h, hace25h);
  }
  if (pipeline) {
    escribir('.quality/evidence/demo/pipeline_state.json', JSON.stringify({ feature: 'demo', completed_phases: [], ...pipeline }));
    if (pipelineViejo) utimesSync(join(root, '.quality/evidence/demo/pipeline_state.json'), hace25h, hace25h);
  }
  const rutaEventos = join(root, 'doc/tracking/enforcement_events.jsonl');
  return {
    root,
    escribir,
    textoEventos: () => (existsSync(rutaEventos) ? readFileSync(rutaEventos, 'utf-8') : ''),
    eventos: () => (existsSync(rutaEventos) ? readFileSync(rutaEventos, 'utf-8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []),
    done: () => rmSync(root, { recursive: true, force: true }),
  };
}

/** Lanza el hook con una escritura; `extra` va en la entrada (p. ej. `agent_id` de un subagente). */
function escribe(p, toolInput, { tool = 'Write', extra = {} } = {}) {
  const r = spawnSync(process.execPath, [hookPath], {
    cwd: p.root,
    encoding: 'utf-8',
    timeout: 30000,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: toolInput, cwd: p.root, session_id: 's1', ...extra }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.root, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  const out = r.stdout && r.stdout.trim() ? JSON.parse(r.stdout) : null;
  return { code: r.status, out, stderr: r.stderr || '', nota: out?.hookSpecificOutput?.additionalContext ?? '' };
}

function avisaSesion(r, label) {
  assert.equal(r.code, 0, `${label}: la escritura sigue (${r.stderr})`);
  assert.equal(r.stderr.trim(), '', label);
  assert.equal(r.out?.hookSpecificOutput?.hookEventName, 'PreToolUse', label);
  assert.match(r.nota, /orchestrator_code/, `${label}: el aviso nombra la medida (${r.nota})`);
  assert.match(r.nota, /subagent_type: "specbox-fase"/, `${label}: el aviso dice quién escribe el código de una fase`);
  assert.match(r.nota, /UC-1/, label);
  assert.doesNotMatch(r.nota, /detuvo/, `${label}: es un aviso, no un bloqueo`);
}

function sinAviso(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.out, null, `${label}: no tenía que decir nada (${r.nota})`);
  assert.equal(r.stderr.trim(), '', label);
}

test('AC-05: durante /implement, el código que escribe la sesión principal deja un aviso que pide el agente de fase y la escritura sigue', () => {
  const p = proyecto();
  try {
    for (const [label, tool, input] of [
      ['Write en lib/', 'Write', { file_path: 'lib/modulo.mjs', content: 'CONTENIDO_SECRETO' }],
      ['Edit en src/', 'Edit', { file_path: 'src/app/servicio.ts', old_string: 'a', new_string: 'CONTENIDO_SECRETO' }],
      ['ruta absoluta, como la manda Claude Code', 'Write', { file_path: join(p.root, 'src/otro.py'), content: 'x' }],
      // Por la extensión, en cualquier carpeta: Laravel, server/ y los hooks también.
      ['controlador de Laravel', 'Write', { file_path: 'app/Http/Controllers/X.php', content: 'x' }],
      ['rutas de Laravel', 'Edit', { file_path: 'routes/web.php', old_string: 'a', new_string: 'b' }],
      ['migración de Laravel', 'Write', { file_path: 'database/migrations/2026_12_11_000000_crear_x.php', content: 'x' }],
      ['servidor en Python', 'Write', { file_path: 'server/x.py', content: 'x' }],
      ['un hook', 'Write', { file_path: '.claude/hooks/x-guard.mjs', content: 'x' }],
      ['componente en la raíz', 'Write', { file_path: 'Componente.vue', content: 'x' }],
    ]) {
      avisaSesion(escribe(p, input, { tool }), label);
    }
    // Al tablero, un «warned» como mucho una vez por UC, sin la ruta ni el contenido.
    const eventos = p.eventos();
    assert.equal(eventos.length, 1, JSON.stringify(eventos));
    assert.equal(eventos[0].measure, 'orchestrator_code');
    assert.equal(eventos[0].outcome, 'warned');
    assert.equal(eventos[0].uc_id, 'UC-1');
    assert.doesNotMatch(p.textoEventos(), /CONTENIDO_SECRETO|modulo|servicio|otro\.py/);
  } finally {
    p.done();
  }
});

test('pruebas o documentación de la sesión principal no avisan', () => {
  const p = proyecto();
  try {
    // Control: en el mismo proyecto, el código de la sesión principal sí avisa.
    avisaSesion(escribe(p, { file_path: 'lib/control.mjs', content: 'x' }), 'control');
    for (const file of [
      'tests/hooks/x.test.mjs',
      'lib/x.test.mjs',
      'src/componente.spec.ts',
      'lib/widget_test.dart',
      'src/tests/ayuda.py',
      'lib/test/ayuda.dart',
      'test/unit/foo.py',
      'lib/README.md',
      'src/guia.md',
      'doc/guia.md',
      'README.md',
      'src/config.json',
      'lib/ajustes.yaml',
      join(p.root, 'doc/otra-guia.md'),
      // Pruebas de Laravel y Python, en carpetas y por nombre.
      'tests/Feature/XTest.php',
      'app/Models/UserTest.php',
      'server/test_tools.py',
      'spec/models/user_spec.rb',
      'web/e2e/flujo.ts',
      'src/__tests__/a.tsx',
      'pkg/x_test.go',
      // Documentación y estado.
      'docs/ejemplo.ts',
      'doc/plans/script.py',
      '.quality/scripts/specbox-audit.mjs',
      '.claude/skills/implement/scripts/x.mjs',
      // Configuración.
      '.claude/settings.json',
      '.claude/settings.local.json',
      'config/app.yml',
      'pyproject.toml',
      'composer.json',
    ]) {
      sinAviso(escribe(p, { file_path: file, content: 'x' }), file);
    }
  } finally {
    p.done();
  }
});

test('AC-05: dentro de un subagente no avisa', () => {
  const p = proyecto();
  try {
    sinAviso(escribe(p, { file_path: 'lib/modulo.mjs', content: 'x' }, { extra: { agent_id: 'a1b2', agent_type: 'specbox-fase' } }), 'subagente');
    assert.equal(p.eventos().length, 0);
  } finally {
    p.done();
  }
});

test('AC-05: sin UC activa, o con su marcador de hace más de 24 h, no avisa', () => {
  for (const [label, uc] of [['sin marcador', false], ['marcador de hace 25 h', 'vieja']]) {
    const p = proyecto({ uc });
    try {
      sinAviso(escribe(p, { file_path: 'lib/modulo.mjs', content: 'x' }), label);
      assert.equal(p.eventos().length, 0, label);
    } finally {
      p.done();
    }
  }
});

test('AC-05: sin pipeline_state, con uno de hace más de 24 h o sin fase en curso no avisa', () => {
  for (const [label, opciones] of [
    ['sin pipeline_state.json', { pipeline: null }],
    ['pipeline_state de hace 25 h', { pipelineViejo: true }],
    ['sin current_phase', { pipeline: { completed_phases: ['feature_code'] } }],
    ['current_phase vacía', { pipeline: { current_phase: '' } }],
    ['current_phase «done»', { pipeline: { current_phase: 'done' } }],
    ['current_phase «complete»', { pipeline: { current_phase: 'complete' } }],
  ]) {
    const p = proyecto(opciones);
    try {
      sinAviso(escribe(p, { file_path: 'lib/modulo.mjs', content: 'x' }), label);
    } finally {
      p.done();
    }
  }
});

test('AC-05: con la medida en «off» no avisa; en «block» avisa sin bloquear', () => {
  const off = proyecto({ modo: 'off' });
  try {
    sinAviso(escribe(off, { file_path: 'lib/modulo.mjs', content: 'x' }), 'off');
    assert.equal(off.eventos().length, 0);
  } finally {
    off.done();
  }
  const block = proyecto({ modo: 'block' });
  try {
    avisaSesion(escribe(block, { file_path: 'lib/modulo.mjs', content: 'x' }), 'block');
    assert.deepEqual(block.eventos().map((e) => e.outcome), ['warned']);
  } finally {
    block.done();
  }
});

test('AC-05: con un agente en active_agent.json, la regla de propiedad sigue igual y lleva el aviso en la misma nota', () => {
  const p = proyecto();
  try {
    p.escribir('.quality/active_agent.json', JSON.stringify({ agent: 'AG-04', feature_slug: 'demo', phase: 'tests', started_at: 'now' }));
    const r = escribe(p, { file_path: 'lib/features/x.dart', content: 'x' });
    avisaSesion(r, 'propiedad + sesión principal');
    assert.match(r.nota, /fuera de lo que le toca/, 'la nota de propiedad sigue');
    // ownership_mode «off» apaga la regla de propiedad, no esta medida.
    p.escribir('.claude/settings.local.json', JSON.stringify({ specbox: { backend_type: 'freeform', implement: { task_isolation: { ownership_mode: 'off' } } } }));
    const off = escribe(p, { file_path: 'lib/features/x.dart', content: 'x' });
    avisaSesion(off, 'ownership_mode off');
    assert.doesNotMatch(off.nota, /fuera de lo que le toca/);
    // strict sigue bloqueando como siempre, sin nota.
    p.escribir('.claude/settings.local.json', JSON.stringify({ specbox: { backend_type: 'freeform', implement: { task_isolation: { ownership_mode: 'strict' } } } }));
    const strict = escribe(p, { file_path: 'lib/features/x.dart', content: 'x' });
    assert.equal(strict.code, 2);
    assert.match(strict.stderr, /BLOCKED/);
  } finally {
    p.done();
  }
  // Una escritura bloqueada no se hace: no deja un «warned» en el tablero ni la marca de avisado.
  const b = proyecto();
  try {
    b.escribir('.quality/active_agent.json', JSON.stringify({ agent: 'AG-04', feature_slug: 'demo', phase: 'tests', started_at: 'now' }));
    b.escribir('.claude/settings.local.json', JSON.stringify({ specbox: { backend_type: 'freeform', implement: { task_isolation: { ownership_mode: 'strict' } } } }));
    const r = escribe(b, { file_path: 'lib/features/x.dart', content: 'x' });
    assert.equal(r.code, 2);
    assert.equal(b.eventos().length, 0);
    assert.equal(existsSync(join(b.root, '.quality/logs/orchestrator-code')), false);
  } finally {
    b.done();
  }
});

test('AC-05: en un tablero native avisa igual; sin poder hablar con el tablero no deja marca ni eventos', () => {
  const p = proyecto();
  try {
    p.escribir('.claude/settings.local.json', JSON.stringify({}));
    p.escribir('.claude/project-config.json', JSON.stringify({ boardId: 'EmbedBuild/demo', backend_type: 'native' }));
    // SPECBOX_ENFORCEMENT_POLICY=off (el arnés): la medida sale de su valor de partida y nada sale de la máquina.
    avisaSesion(escribe(p, { file_path: 'lib/modulo.mjs', content: 'x' }), 'native');
    assert.equal(existsSync(join(p.root, '.quality/logs/orchestrator-code')), false, 'sin envío no se marca la UC como avisada');
    assert.equal(p.eventos().length, 0);
  } finally {
    p.done();
  }
});

test('AC-05: el proceso aparte del tablero (--evento) registra el «warned» con la medida, la UC y el hook', () => {
  const p = proyecto();
  try {
    const r = spawnSync(process.execPath, [hookPath, '--evento', p.root, JSON.stringify({ measure: 'orchestrator_code', ucId: 'UC-1', outcome: 'warned' })], {
      cwd: p.root,
      encoding: 'utf-8',
      timeout: 30000,
      input: '',
      env: { ...process.env, CLAUDE_PROJECT_DIR: p.root, SPECBOX_ENFORCEMENT_POLICY: 'off' },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal((r.stdout || '').trim(), '');
    const eventos = p.eventos();
    assert.equal(eventos.length, 1, JSON.stringify(eventos));
    assert.equal(eventos[0].measure, 'orchestrator_code');
    assert.equal(eventos[0].outcome, 'warned');
    assert.equal(eventos[0].uc_id, 'UC-1');
    assert.equal(eventos[0].by, 'file-ownership-guard');
  } finally {
    p.done();
  }
});
