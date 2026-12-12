/**
 * UC-12606 — el gobierno depende del radio de impacto del cambio real (medida impact_radius).
 *
 * El hook impact-radius-guard real sobre un repositorio con un tablero FreeForm:
 * - AC-01: clasifica el commit (contrato de API, migración de datos, dependencias o interno) y la
 *   clase va en su mensaje; las firmas de funciones públicas cuentan, su cuerpo no.
 * - AC-02: en «block», un contrato o una migración se detiene hasta que una persona lo aprueba
 *   (skip_enforcement en doc/tracking/policy.json); la aprobación se gasta en ese commit y vale
 *   para repetirlo si falló, pero no para el siguiente.
 * - AC-03: un cambio interno no pide aprobación y la clasificación queda en
 *   .quality/logs/impact-radius.jsonl con los ficheros que la decidieron.
 * - AC-04: en «warn» muestra la clase y deja seguir.
 * Ejecutar: node --test tests/hooks/impact-radius-guard.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedSignatures, classifyCommit, describe, globMatcher } from '../../.claude/hooks/lib/impact-radius.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/impact-radius-guard.mjs');
const SKIP = { measure: 'impact_radius', uc_id: 'UC-701', reason: 'La persona revisó la migración y la aprueba.', by: 'Ana', at: '2026-11-19T10:00:00+00:00' };

function write(dir, rel, content) {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}

function git(dir, ...args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

function project({ mode = 'block', skips = [], marker = true, settings = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'impact-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@t.t');
  git(dir, 'config', 'user.name', 't');
  write(dir, '.claude/settings.local.json', { specbox: { backend_type: 'freeform' } });
  write(dir, '.claude/settings.json', settings);
  write(dir, 'server/tools/x.py', 'async def get_uc(board_id: str, uc_id: str):\n    return 1\n');
  write(dir, 'server/a.py', 'x = 1\n');
  write(dir, '.gitignore', '.quality/\ndoc/tracking/\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  git(dir, 'checkout', '-q', '-b', 'feat/UC-701-x');
  write(dir, 'doc/tracking/policy.json', {
    schema: 1, origin: 'existing', skips,
    measures: { impact_radius: { mode, ...(mode === 'block' ? { block_since: '2026-11-19T00:00:00+00:00' } : {}) } },
  });
  if (marker) write(dir, '.quality/active_uc.json', { uc_id: 'UC-701', board_id: 'ff-1', started_at: '2026-11-19T09:00:00+00:00' });
  return dir;
}

function commit(dir, command = 'git commit -m "UC-701: cambio"') {
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: dir,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  let note = '';
  try { note = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { code: r.status, stderr: r.stderr, note };
}

function logLines(dir) {
  const path = join(dir, '.quality/logs/impact-radius.jsonl');
  return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
}

const policy = (dir) => JSON.parse(readFileSync(join(dir, 'doc/tracking/policy.json'), 'utf8'));

// ── El clasificador ──────────────────────────────────────────────────

test('AC-01: cada clase por sus ficheros, la mayor manda y dice qué ficheros la decidieron', () => {
  const cases = [
    [['server/a.py'], 'internal'],
    [['package.json', 'server/a.py'], 'dependencies'],
    [['requirements-dev.txt'], 'dependencies'],
    [['server/db/migrations/0041_x.sql'], 'data_migration'],
    [['db/0003_add.sql', 'package.json'], 'data_migration'],
    [['api/openapi.yaml', 'server/db/migrations/1.sql'], 'api_contract'],
    [['proto/cobros.proto'], 'api_contract'],
    [['web/schema.graphql'], 'api_contract'],
  ];
  for (const [files, cls] of cases) assert.equal(classifyCommit(files).class, cls, files.join(','));
  const r = classifyCommit(['src/rutas/cobros.ts'], { api_globs: ['src/rutas/**'] });
  assert.equal(r.class, 'api_contract');
  assert.equal(r.needs_approval, true);
  assert.match(describe(r), /^Radio de impacto: contrato de API — src\/rutas\/cobros\.ts \(fichero de contrato\)\.$/);
  assert.equal(classifyCommit(['infra/cambios/001.up'], { migration_globs: ['infra/cambios/*.up'] }).class, 'data_migration');
});

test('AC-01: en los ficheros de firmas cuenta un cambio en los parámetros de una función pública, no su cuerpo', () => {
  const cfg = { signature_globs: ['server/tools/*.py'] };
  const body = () => ({ before: 'def f(a):\n    return 1\n', after: 'def f(a):\n    return 2\n' });
  assert.equal(classifyCommit(['server/tools/x.py'], cfg, body).class, 'internal');
  const params = () => ({ before: 'async def get_uc(board_id: str):\n    pass\n', after: 'async def get_uc(board_id: str, plan: str = ""):\n    pass\n' });
  const r = classifyCommit(['server/tools/x.py'], cfg, params);
  assert.equal(r.class, 'api_contract');
  assert.match(describe(r), /firma de get_uc/);
  assert.deepEqual(changedSignatures('def _privada(a):\n  pass', 'def _privada(a, b):\n  pass'), []);
  assert.deepEqual(changedSignatures('', 'def nueva(a):\n  pass'), ['nueva']);
});

test('los globs del proyecto se comparan en tiempo lineal', () => {
  const start = Date.now();
  assert.equal(globMatcher(`${'*'.repeat(40)}z`)('a'.repeat(400)), false);
  assert.equal(globMatcher(`${'**/'.repeat(20)}x`)(`${'a/'.repeat(200)}y`), false);
  assert.ok(Date.now() - start < 500);
  assert.equal(globMatcher('docs')('docs/a/b.md'), true); // un nombre cubre la carpeta, como en .gitignore
  assert.equal(globMatcher('docs/*.md')('docs/a/b.md'), false);
  assert.equal(globMatcher('docs/')('docs/a/b.md'), true);
  assert.equal(globMatcher('/CHANGELOG.md')('a/CHANGELOG.md'), false);
});

// ── El hook ──────────────────────────────────────────────────────────

test('AC-03/AC-04: un cambio interno no pide aprobación ni en «block» y queda registrado con sus ficheros', () => {
  const dir = project({ mode: 'block' });
  try {
    write(dir, 'server/a.py', 'x = 2\n');
    git(dir, 'add', 'server/a.py');
    const r = commit(dir);
    assert.equal(r.code, 0);
    // UC-15806 (K-07, decidido por Jesús el 2026-12-12): sin nada que aprobar no hay aviso; la clase y los
    // ficheros quedan en el registro.
    assert.equal(r.note, '');
    const [line] = logLines(dir);
    assert.equal(line.class, 'internal');
    assert.equal(line.needs_approval, false);
    assert.equal(line.outcome, 'passed');
    assert.equal(line.uc_id, 'UC-701');
    assert.deepEqual(line.files.internal, [{ path: 'server/a.py', why: 'código interno' }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-04: en «warn» una migración muestra su clase y deja seguir', () => {
  const dir = project({ mode: 'warn' });
  try {
    write(dir, 'server/db/migrations/0041_x.sql', 'ALTER TABLE a ADD b int;\n');
    const r = commit(dir, 'git add -A && git commit -m "UC-701: columna"');
    assert.equal(r.code, 0);
    assert.match(r.note, /migración de datos — server\/db\/migrations\/0041_x\.sql \(migración\)/);
    assert.match(r.note, /«warn»: el commit sigue/);
    assert.equal(logLines(dir)[0].outcome, 'noted');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02: en «block» una migración se detiene sin la aprobación de una persona, y el bloqueo queda en el tablero', () => {
  const dir = project({ mode: 'block' });
  try {
    write(dir, 'server/db/migrations/0041_x.sql', 'ALTER TABLE a ADD b int;\n');
    git(dir, 'add', '-A');
    const r = commit(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /COMMIT DETENIDO por la medida impact_radius/);
    assert.match(r.stderr, /migración de datos/);
    assert.match(r.stderr, /skip_enforcement\(measure="impact_radius", uc_id="UC-701"/);
    assert.match(r.stderr, /también en autopilot|cualquier nivel de autopilot/);
    assert.equal(logLines(dir)[0].outcome, 'blocked');
    const events = readFileSync(join(dir, 'doc/tracking/enforcement_events.jsonl'), 'utf8');
    assert.match(events, /"measure":"impact_radius","uc_id":"UC-701","outcome":"blocked"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02: la firma de una tool cambiada es contrato de API y se detiene en «block»', () => {
  const dir = project({ mode: 'block', settings: { impact: { signature_globs: ['server/tools/*.py'] } } });
  try {
    write(dir, 'server/tools/x.py', 'async def get_uc(board_id: str, uc_id: str):\n    return 2\n');
    git(dir, 'add', '-A');
    assert.equal(commit(dir).code, 0); // solo el cuerpo: interno
    write(dir, 'server/tools/x.py', 'async def get_uc(board_id: str, uc_id: str, plan: str = ""):\n    return 2\n');
    git(dir, 'add', '-A');
    const r = commit(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /contrato de API — server\/tools\/x\.py \(firma de get_uc\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02: con la aprobación el commit sigue; vale para repetirlo si falló, no para el siguiente', () => {
  const dir = project({ mode: 'block', skips: [SKIP] });
  try {
    write(dir, 'server/db/migrations/0041_x.sql', 'ALTER TABLE a ADD b int;\n');
    git(dir, 'add', '-A');
    const first = commit(dir);
    assert.equal(first.code, 0);
    assert.match(first.note, /Aprobado por Ana .*La persona revisó la migración/);
    assert.deepEqual(policy(dir).skips, []); // gastada
    const [line] = logLines(dir);
    assert.equal(line.outcome, 'approved');
    assert.deepEqual({ ...line.approval, fingerprint: undefined }, { by: 'Ana', at: SKIP.at, reason: SKIP.reason, reused: false, fingerprint: undefined });
    assert.match(line.approval.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(policy(dir).used_skips.length, 1); // el tablero guarda en qué intento se gastó
    // El commit falló (lint, por ejemplo) y se repite sin que HEAD cambie: la misma aprobación vale.
    const retry = commit(dir);
    assert.equal(retry.code, 0);
    assert.equal(logLines(dir)[1].approval.reused, true);
    // Hecho el commit, otra migración necesita otra aprobación.
    git(dir, 'commit', '-q', '-m', 'UC-701: columna');
    write(dir, 'server/db/migrations/0042_y.sql', 'ALTER TABLE a ADD c int;\n');
    git(dir, 'add', '-A');
    assert.equal(commit(dir).code, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02: sin UC activa no hay a quién aprobar y el commit se detiene; en «off» no clasifica', () => {
  const dir = project({ mode: 'block', marker: false });
  try {
    write(dir, 'api/openapi.yaml', 'openapi: 3.1.0\n');
    git(dir, 'add', '-A');
    const r = commit(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /No hay UC activa/);
    write(dir, 'doc/tracking/policy.json', { schema: 1, origin: 'existing', skips: [], measures: { impact_radius: { mode: 'off' } } });
    const off = commit(dir);
    assert.equal(off.code, 0);
    assert.equal(off.note, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('una orden que no es un commit no hace nada', () => {
  const dir = project({ mode: 'block' });
  try {
    const r = commit(dir, 'git status');
    assert.equal(r.code, 0);
    assert.equal(r.note, '');
    assert.deepEqual(logLines(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── Revisión de la PR #402 ───────────────────────────────────────────

test('revisión: la aprobación no se inventa con un fichero local y no vale para otro contenido', () => {
  const dir = project({ mode: 'block', skips: [SKIP] });
  try {
    write(dir, 'server/db/migrations/0041_x.sql', 'ALTER TABLE a ADD b int;\n');
    git(dir, 'add', '-A');
    const head = git(dir, 'rev-parse', 'HEAD');
    assert.equal(commit(dir).code, 0);
    // Mismo HEAD, otro contenido: la aprobación era para lo de antes.
    write(dir, 'server/db/migrations/0041_x.sql', 'DROP TABLE a;\n');
    git(dir, 'add', '-A');
    assert.equal(commit(dir).code, 2);
    // Un fichero local que imita una aprobación no cuenta.
    write(dir, '.quality/impact-radius-approved.json', { head, uc_id: 'UC-701', files: ['server/db/migrations/0041_x.sql'], skip: SKIP });
    assert.equal(commit(dir).code, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión: add en la misma orden, borrados, rutas del commit y nombres con tildes se ven', () => {
  const dir = project({ mode: 'block', settings: { impact: { signature_globs: ['server/tools/*.py'] } } });
  try {
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int);\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'UC-701: base');
    // git add + commit en la misma orden: la firma nueva está en el disco, no aún en el índice.
    write(dir, 'server/tools/x.py', 'async def get_uc(board_id: str, uc_id: str, plan: str = ""):\n    return 1\n');
    assert.equal(commit(dir, 'git add server/tools/x.py && git commit -m "UC-701: firma"').code, 2);
    git(dir, 'checkout', '-q', '--', 'server/tools/x.py');
    // Un borrado de migración.
    assert.equal(commit(dir, 'git rm -q db/migrations/0001_a.sql && git commit -m "UC-701: fuera"').code, 2);
    // Un commit por ruta.
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int, b int);\n');
    assert.equal(commit(dir, 'git commit -m "UC-701: x" db/migrations/0001_a.sql').code, 2);
    git(dir, 'checkout', '-q', '--', 'db/migrations/0001_a.sql');
    // Un nombre con tilde.
    write(dir, 'db/esquema_señal.sql', 'ALTER TABLE a ADD c int;\n');
    git(dir, 'add', '-A');
    const r = commit(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /db\/esquema_señal\.sql/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión: un nombre de fichero no ejecuta órdenes y un commit con las dos clases enseña las dos', () => {
  const dir = project({ mode: 'block', settings: { impact: { signature_globs: ['server/tools/*.py'] } } });
  try {
    write(dir, 'server/tools/$(touch PWNED).py', 'def f(a):\n    pass\n');
    write(dir, 'api/openapi.yaml', 'openapi: 3.1.0\n');
    write(dir, 'db/migrations/0002_b.sql', 'DROP TABLE a;\n');
    git(dir, 'add', '-A');
    const r = commit(dir);
    assert.equal(existsSync(join(dir, 'PWNED')), false);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /contrato de API — .*api\/openapi\.yaml.*; migración de datos — .*db\/migrations\/0002_b\.sql/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión: la configuración sale de la rama base y la documentación no es una migración', () => {
  const dir = project({ mode: 'block', settings: { impact: { signature_globs: ['server/tools/*.py'] } } });
  try {
    // La rama se quita los ficheros de firmas en su settings.json: no cuenta.
    write(dir, '.claude/settings.json', {});
    write(dir, 'server/tools/x.py', 'async def get_uc(board_id: str, uc_id: str, plan: str = ""):\n    return 1\n');
    git(dir, 'add', '-A');
    assert.equal(commit(dir).code, 2);
    git(dir, 'reset', '-q');
    git(dir, 'checkout', '-q', '--', '.');
    write(dir, 'docs/migrations/README.md', '# Cómo migrar\n');
    git(dir, 'add', '-A');
    assert.equal(commit(dir).code, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión: firmas de tools anidadas, métodos y valores por defecto con «):»; reformatear no cuenta', () => {
  const tools = (sig) => `def register_x(mcp):\n    @mcp.tool()\n    def read_plan(${sig}):\n        """Doc con def falso(a):"""\n        return 1\n`;
  assert.deepEqual(changedSignatures(tools('plan_name'), tools('plan_name, version=0')), ['register_x.read_plan']);
  assert.deepEqual(changedSignatures(tools('plan_name'), tools('\n        plan_name,  # el plan\n    ')), []);
  assert.deepEqual(changedSignatures('def f(a=")", b=1):\n  pass', 'def f(a=")", b=2):\n  pass'), ['f']);
  assert.deepEqual(changedSignatures('', 'def nuevo_impl(a):\n  pass\ndef register_y(m):\n  pass'), []);
  assert.equal(classifyCommit(['app/alembic/versions/0001_x.py']).class, 'data_migration');
  assert.equal(classifyCommit(['apps/api/prisma/schema.prisma']).class, 'data_migration');
  assert.equal(classifyCommit(['api/swagger.yaml']).class, 'api_contract');
});

// ── Revisión 2 de la PR #402 ─────────────────────────────────────────

test('revisión 2: -am, mensajes con «;» o «|», grupos -qm y heredocs no dejan pasar una migración', () => {
  const dir = project({ mode: 'block' });
  try {
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int);\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'UC-701: base');
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int, b int);\n');
    assert.equal(commit(dir, 'git commit -am "UC-701: x"').code, 2); // -a con la migración versionada
    git(dir, 'add', '-A');
    for (const cmd of [
      "git commit -m 'UC-701: a; b'",
      'git commit --message="UC-701: a; b"',
      'git commit -m "a" -m "cuerpo: x | y"',
      'git commit -qm "UC-701: x"',
      'git commit -vm "UC-701: x"',
      "git commit -F - <<'EOF'\nUC-701: algo && otra cosa; y | más\nEOF",
      'git commit -m "$(printf \'%s\' \'a; b\')"',
    ]) {
      const r = commit(dir, cmd);
      assert.equal(r.code, 2, cmd);
      assert.match(r.stderr, /db\/migrations\/0001_a\.sql/, cmd);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión 3: una orden que solo menciona el commit no se detiene', () => {
  const dir = project({ mode: 'block' });
  try {
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int);\n');
    git(dir, 'add', '-A');
    for (const cmd of ["echo 'listo para git commit' && git status", 'git commit-tree HEAD^{tree} -m x']) {
      assert.equal(commit(dir, cmd).code, 0, cmd);
    }
    assert.equal(existsSync(join(dir, '.quality', 'logs', 'impact-radius.jsonl')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión 2: -i suma el índice a las rutas y unas rutas que no resuelven nada miran el índice', () => {
  const dir = project({ mode: 'block' });
  try {
    write(dir, 'db/migrations/0002_b.sql', 'DROP TABLE a;\n');
    git(dir, 'add', 'db/migrations/0002_b.sql');
    write(dir, 'server/a.py', 'x = 3\n');
    assert.equal(commit(dir, 'git commit -i -m x server/a.py').code, 2);
    assert.equal(commit(dir, 'git commit -m x server/no-existe.py').code, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión 2: el primer commit de un repositorio puede gastar su aprobación', () => {
  const dir = mkdtempSync(join(tmpdir(), 'impact-first-'));
  try {
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.email', 't@t.t');
    git(dir, 'config', 'user.name', 't');
    write(dir, '.claude/settings.local.json', { specbox: { backend_type: 'freeform' } });
    write(dir, 'doc/tracking/policy.json', {
      schema: 1, origin: 'existing', skips: [SKIP], measures: { impact_radius: { mode: 'block', block_since: '2026-11-19T00:00:00+00:00' } },
    });
    write(dir, '.quality/active_uc.json', { uc_id: 'UC-701', board_id: 'ff-1' });
    write(dir, 'db/migrations/0001_a.sql', 'CREATE TABLE a (id int);\n');
    git(dir, 'add', 'db/migrations/0001_a.sql');
    const r = commit(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /Aprobado por Ana/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('revisión 2: las firmas son las del módulo, las clases y las tools de register_*; nada por orden', () => {
  const before = 'class A:\n    def m(self, x): pass\ndef register_t(mcp):\n    def tool(a):\n        def mutate(r): pass\n';
  // Un auxiliar anidado que cambia no es contrato; un homónimo nuevo no desplaza a los demás.
  const after = 'class A:\n    def m(self, x): pass\ndef register_t(mcp):\n    def tool(a):\n        def mutate(r, s): pass\ndef mutate(z): pass\n';
  assert.deepEqual(changedSignatures(before, after), ['mutate']);
  assert.deepEqual(changedSignatures(before, before.replace('def m(self, x)', 'def m(self, x, y)')), ['A.m']);
  assert.equal(classifyCommit(['src/graphql/queries/getUser.graphql']).class, 'internal');
  assert.equal(classifyCommit(['supabase/seed.sql']).class, 'internal');
  assert.equal(classifyCommit(['tests/fixtures/data.sql']).class, 'internal');
  // Dentro de una carpeta de migraciones, una semilla o un paquete llamado «test» siguen contando.
  assert.equal(classifyCommit(['db/migrations/seed_roles.sql']).class, 'data_migration');
  assert.equal(classifyCommit(['apps/test/migrations/001.sql']).class, 'data_migration');
  assert.equal(classifyCommit(['web/schema.graphql']).class, 'api_contract');
});
