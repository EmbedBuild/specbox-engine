/**
 * UC-14902 (US-149) — una pasada por riesgo al fusionar la historia: la regla determinista.
 *
 * - AC-01: con una rama que solo cambia pantallas responde «sin riesgo»; con una migración, una
 *   política de acceso, un cambio de permisos, una llamada de pagos o un borrado de datos responde
 *   «riesgo» y dice qué ficheros lo activan. Las pruebas y la documentación no cuentan.
 * - El cambio de la historia es la rama más los commits de sus otras UC en la rama principal; una UC
 *   que no se encuentra cuenta por sus rutas, y sin nada queda «sin comprobar».
 * - merge-guard avisa al fusionar la última UC de una historia con riesgo y sin la revisión única.
 *
 * UC-15303 (US-153) — la regla ve los borrados y los permisos de Laravel: Route::delete, los borrados
 * de Eloquent, Schema::drop, $table->drop…, ->truncate(), Storage…->delete(), app/Policies, Gate::…,
 * ->can(, ->cannot( y ->authorize(; los sembradores, las factorías y los *Test.php no cuentan.
 * Ejecutar: node --test tests/hooks/riesgo-historia.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PATRONES,
  cambiosDeLaHistoria,
  evaluarCambios,
  historiaFreeform,
  leerDiff,
  noCuenta,
} from '../../.claude/hooks/lib/riesgo-historia.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const CLI = join(repoRoot, '.claude/hooks/lib/riesgo-historia.mjs');
const MERGE_GUARD = join(repoRoot, '.claude/hooks/merge-guard.mjs');

const reglas = (r) => r.triggers.map((t) => `${t.path} ${t.rule}`);

test('AC-01: una rama que solo cambia pantallas es «sin riesgo», aunque hablen de miembros o borren', () => {
  const r = evaluarCambios([
    { path: 'web/src/pages/project/TabMembers.tsx', added: ['const isAdmin = project_members.some((m) => m.role === "admin");', 'await supabase.from("x").delete().eq("id", id);'] },
    { path: 'web/src/components/Badge.css', added: ['.badge { color: red; }'] },
    { path: 'app/lib/presentation/home/widgets/members_list.dart', added: ['final isAdmin = user.isAdmin;'] },
  ]);
  assert.equal(r.verdict, 'sin_riesgo');
  assert.deepEqual(r.triggers, []);
  assert.equal(r.files.length, 3);
  assert.equal(r.rule_version, PATRONES.version);
});

test('AC-01: una migración es «riesgo» y dice el fichero', () => {
  const r = evaluarCambios([
    { path: 'server/db/migrations/0041_story_risk.sql', added: ['CREATE TABLE IF NOT EXISTS story_risk_checks ();'] },
    { path: 'web/src/pages/Home.tsx', added: ['<h1>Hola</h1>'] },
  ]);
  assert.equal(r.verdict, 'riesgo');
  assert.deepEqual(reglas(r), ['server/db/migrations/0041_story_risk.sql migracion']);
});

test('AC-01: una política de acceso, un permiso, un pago y un borrado son «riesgo», cada uno con su fichero', () => {
  const r = evaluarCambios([
    { path: 'server/db/setup.py', added: ['conn.execute("GRANT SELECT ON items TO authenticated")'] },
    { path: 'server/auth.py', added: ['def require_role(user, role):'] },
    { path: 'src/lib/pay.ts', added: ['await stripe.paymentIntents.create({ amount })'] },
    { path: 'api/routes.py', added: ['@router.delete("/items/{item_id}")'] },
    { path: 'web/src/checkout/Pay.tsx', added: ['await stripe.confirmPayment({ elements })'] },
  ]);
  assert.equal(r.verdict, 'riesgo');
  assert.deepEqual(reglas(r).sort(), [
    'api/routes.py borrado',
    'server/auth.py permisos',
    'server/db/setup.py politica_de_acceso',
    'src/lib/pay.ts pagos',
    'web/src/checkout/Pay.tsx pagos', // ruta de pagos; una pantalla que paga también cuenta
  ]);
  const grant = r.triggers.find((t) => t.rule === 'politica_de_acceso');
  assert.match(grant.why, /línea «conn\.execute\("GRANT SELECT ON items TO authenticated"\)»/);
});

test('AC-01: también por contenido en una pantalla una llamada de pagos, y por ruta una carpeta de políticas', () => {
  const r = evaluarCambios([
    { path: 'web/src/pages/Plan.tsx', added: ["import { loadStripe } from '@stripe/stripe-js';"] },
    { path: 'supabase/policies/items.sql', added: ['-- vacío'] },
    { path: 'firestore.rules', added: ['allow read: if true;'] },
  ]);
  assert.deepEqual(reglas(r).sort(), [
    'firestore.rules politica_de_acceso',
    'supabase/policies/items.sql migracion',
    'supabase/policies/items.sql politica_de_acceso',
    'web/src/pages/Plan.tsx pagos',
  ]);
});

test('las pruebas y la documentación no cuentan aunque digan DELETE FROM o GRANT', () => {
  const r = evaluarCambios([
    { path: 'tests/test_borrado.py', added: ['conn.execute("DELETE FROM items")'] },
    { path: 'web/src/lib/pay.test.ts', added: ['stripe.paymentIntents.create()'] },
    { path: 'doc/runbooks/acceso.md', added: ['GRANT SELECT ON items TO authenticated;'] },
    { path: 'tests/fixtures/semilla.sql', added: ['DROP TABLE items;'] },
  ]);
  assert.equal(r.verdict, 'sin_riesgo');
  assert.equal(r.excluded.length, 4);
  assert.deepEqual(r.files, []);
  // dentro de una carpeta de migraciones, sí cuenta
  assert.equal(noCuenta('apps/test/migrations/0001_init.sql'), false);
});

test('un truncado de texto no es un borrado; un TRUNCATE de SQL sí', () => {
  const texto = evaluarCambios([{ path: 'server/drift.py', added: ['closed_files_truncated = True', 'def truncate(s): return s[:10]'] }]);
  assert.equal(texto.verdict, 'sin_riesgo');
  const sql = evaluarCambios([{ path: 'server/purge.py', added: ['    TRUNCATE items;'] }]);
  assert.deepEqual(reglas(sql), ['server/purge.py borrado']);
});

test('una UC que solo se conoce por sus rutas cuenta por rutas; una UC sin nada deja la historia «sin comprobar»', () => {
  const rutas = evaluarCambios([{ path: 'server/db/migrations/0009.sql', added: null }, { path: 'server/auth.py', added: null }]);
  assert.deepEqual(reglas(rutas), ['server/db/migrations/0009.sql migracion']); // el contenido no se conoce
  const nada = evaluarCambios([{ path: 'web/src/pages/Home.tsx', added: ['x'] }], { sinComprobar: ['UC-702'] });
  assert.equal(nada.verdict, 'sin_comprobar');
  assert.deepEqual(nada.unchecked, ['UC-702']);
});

test('leerDiff saca las líneas añadidas con la ruta nueva, y la vieja de un fichero borrado', () => {
  const diff = [
    'diff --git a/server/x.py b/server/x.py',
    'index 1..2 100644',
    '--- a/server/x.py',
    '+++ b/server/x.py',
    '@@ -1,0 +2,2 @@',
    '+def require_role():',
    '+    pass',
    'diff --git a/old.sql b/old.sql',
    'deleted file mode 100644',
    '--- a/old.sql',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-DROP TABLE x;',
  ].join('\n');
  assert.deepEqual(leerDiff(diff), [
    { path: 'server/x.py', added: ['def require_role():', '    pass'], removed: [] },
    { path: 'old.sql', added: [], removed: ['DROP TABLE x;'] },
  ]);
});

function git(dir, ...args) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

function escribir(dir, ficheros) {
  for (const [rel, contenido] of Object.entries(ficheros)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), contenido);
  }
}

/** Un repositorio con main (UC-701 ya fusionada con una migración) y la rama de UC-702 con pantallas. */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'riesgo-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@t');
  git(dir, 'config', 'user.name', 't');
  escribir(dir, { 'README.md': 'x\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'inicio');
  escribir(dir, { 'db/migrations/0001_cobros.sql': 'CREATE TABLE cobros (id int);\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'feat(UC-701): cobros (#1)');
  escribir(dir, { 'server/pagos.py': 'stripe.Refund.create()\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'release 1.0', '-m', 'Incluye UC-702 y UC-7010.'); // el cuerpo no cuenta
  git(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(dir, 'checkout', '-qb', 'feature/UC-702-pantalla');
  escribir(dir, { 'web/src/pages/Cobros.tsx': 'export const Cobros = () => <p>Cobros</p>;\n' });
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'feat(UC-702): pantalla');
  return dir;
}

test('el cambio de la historia suma la rama y los commits de las otras UC (por su asunto)', () => {
  const dir = repo();
  try {
    const { cambios, sinComprobar, fuentes } = cambiosDeLaHistoria({
      root: dir,
      otras: [{ uc_id: 'UC-701' }, { uc_id: 'UC-703', closed_files: ['server/auth.py'] }, { uc_id: 'UC-704' }],
    });
    const rutas = cambios.map((c) => c.path).sort();
    assert.deepEqual(rutas, ['db/migrations/0001_cobros.sql', 'server/auth.py', 'web/src/pages/Cobros.tsx']);
    assert.deepEqual(sinComprobar, ['UC-704']);
    assert.equal(fuentes.find((f) => f.uc_id === 'UC-701').commits.length, 1);
    const r = evaluarCambios(cambios, { sinComprobar });
    assert.equal(r.verdict, 'riesgo');
    assert.deepEqual(reglas(r), ['db/migrations/0001_cobros.sql migracion']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('la orden dice «sin riesgo» de la rama sola y «riesgo» con la UC anterior de la historia', () => {
  const dir = repo();
  try {
    const sola = spawnSync(process.execPath, [CLI, '--uc', 'UC-702', '--otras', 'UC-799', '--json'], { cwd: dir, encoding: 'utf8' });
    assert.equal(sola.status, 0, sola.stderr);
    const a = JSON.parse(sola.stdout);
    assert.equal(a.verdict, 'sin_comprobar'); // UC-799 no está en git ni tiene rutas
    const con = spawnSync(process.execPath, [CLI, '--uc', 'UC-702', '--otras', 'UC-701'], { cwd: dir, encoding: 'utf8' });
    assert.equal(con.status, 0, con.stderr);
    assert.match(con.stdout, /riesgo \(regla /);
    assert.match(con.stdout, /db\/migrations\/0001_cobros\.sql: migración de datos \(migración\)/);
    assert.match(con.stdout, /Esta fusión cierra la historia/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const US = { id: 'us7', name: 'US-07: Cobros', state: 'in_progress', labels: ['US'], meta: { us_id: 'US-07' } };
const uc = (n, state, extra = {}) => ({
  id: `uc70${n}`, name: `UC-70${n}: Caso ${n}`, state, labels: ['UC'], parent_id: 'us7', meta: { uc_id: `UC-70${n}`, ...extra },
});

test('en FreeForm la historia sale de items.json: se cierra cuando las demás están hechas o en revisión', () => {
  const abierta = historiaFreeform([US, uc(1, 'done'), uc(2, 'in_progress'), uc(3, 'backlog')], 'UC-702');
  assert.equal(abierta.closes_story, false);
  const cierra = historiaFreeform([US, uc(1, 'done', { closed_files: ['a.sql'] }), uc(2, 'review'), uc(3, 'archived')], 'UC-702');
  assert.equal(cierra.closes_story, true);
  assert.equal(cierra.us_id, 'US-07');
  assert.deepEqual(cierra.others.map((o) => o.uc_id), ['UC-701']);
  assert.deepEqual(cierra.others[0].closed_files, ['a.sql']);
  assert.equal(historiaFreeform([uc(2, 'review')], 'UC-702'), null); // sin historia
});

function proyectoMerge({ usMeta = {} } = {}) {
  const dir = repo();
  escribir(dir, {
    '.claude/settings.local.json': JSON.stringify({ specbox: { backend_type: 'freeform' } }),
    'doc/tracking/policy.json': JSON.stringify({ schema: 1, origin: 'existing', skips: [], measures: { closing_evidence: { mode: 'off' }, human_acceptance: { mode: 'off' }, sealed_exam: { mode: 'off' } } }),
    'doc/tracking/items.json': JSON.stringify([{ ...US, meta: { ...US.meta, ...usMeta } }, uc(1, 'done'), uc(2, 'review')]),
    '.quality/active_uc.json': JSON.stringify({ uc_id: 'UC-702', started_at: '2026-12-06T00:00:00+00:00' }),
  });
  return dir;
}

function fusionar(dir) {
  const r = spawnSync(process.execPath, [MERGE_GUARD], {
    cwd: dir,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'gh pr merge 2 --squash' }, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  let note = '';
  try { note = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { code: r.status, note };
}

test('merge-guard: la última UC de una historia con riesgo y sin revisión deja una nota, aunque las medidas estén apagadas', () => {
  const dir = proyectoMerge();
  try {
    const r = fusionar(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /US-07 se cierra con esta fusión y toca riesgo/);
    assert.match(r.note, /db\/migrations\/0001_cobros\.sql: migración de datos/);
    assert.match(r.note, /encargo-riesgo\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('merge-guard: con la revisión única terminada y que leyó esos ficheros, calla', () => {
  const dir = proyectoMerge({ usMeta: { story_risk_review: {
    verdict: 'riesgo', by: 'ana', at: '2026-12-06T00:00:00+00:00', reviewed_at: '2026-12-06T01:00:00+00:00', findings: [],
    files: ['db/migrations/0001_cobros.sql', 'web/src/pages/Cobros.tsx'],
  } } });
  try {
    const r = fusionar(dir);
    assert.equal(r.code, 0);
    assert.equal(r.note, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── Hallazgos de la revisión única por riesgo de US-149 (UC-14902 AC-03) ─────
// Cada uno es una prueba que falla antes de su arreglo y pasa después.

test('hallazgo 1 (AC-01): quitar una comprobación de pertenencia es riesgo, no solo añadirla', () => {
  const diff = [
    'diff --git a/server/backends/native_backend.py b/server/backends/native_backend.py',
    '--- a/server/backends/native_backend.py',
    '+++ b/server/backends/native_backend.py',
    '@@ -1458 +1457,0 @@',
    '-        await self._require_membership_cached(board_id)',
  ].join('\n');
  const r = evaluarCambios(leerDiff(diff));
  assert.equal(r.verdict, 'riesgo');
  assert.deepEqual(reglas(r), ['server/backends/native_backend.py permisos']);
  assert.match(r.triggers[0].why, /línea quitada «await self\._require_membership_cached\(board_id\)»/);
});

test('hallazgo 1: dentro de un hunk, «--- » y «+++ » son líneas del fichero, no cabeceras', () => {
  const diff = [
    'diff --git a/db/x.sql b/db/x.sql',
    '--- a/db/x.sql',
    '+++ b/db/x.sql',
    '@@ -1,2 +1,2 @@',
    '--- comentario quitado',
    '+++ suma añadida',
  ].join('\n');
  assert.deepEqual(leerDiff(diff), [{ path: 'db/x.sql', added: ['++ suma añadida'], removed: ['-- comentario quitado'] }]);
});

test('hallazgo 2 (AC-01): mover un .sql a la carpeta de migraciones con git mv es riesgo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'riesgo-mv-'));
  try {
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.email', 't@t');
    git(dir, 'config', 'user.name', 't');
    escribir(dir, { 'drafts/0042_x.sql': 'DROP TABLE cobros;\n' });
    git(dir, 'add', '.');
    git(dir, 'commit', '-qm', 'borrador');
    git(dir, 'checkout', '-qb', 'feature/UC-702-mover');
    mkdirSync(join(dir, 'db', 'migrations'), { recursive: true });
    git(dir, 'mv', 'drafts/0042_x.sql', 'db/migrations/0042_x.sql');
    git(dir, 'commit', '-qm', 'feat(UC-702): mover');
    const { cambios, sinComprobar } = cambiosDeLaHistoria({ root: dir, base: 'main' });
    const r = evaluarCambios(cambios, { sinComprobar });
    assert.equal(r.verdict, 'riesgo');
    assert.ok(reglas(r).includes('db/migrations/0042_x.sql migracion'), JSON.stringify(r.triggers));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('hallazgo 3 (AC-01): la clave de servicio en una pantalla es riesgo; la pantalla de miembros sigue sin riesgo', () => {
  const r = evaluarCambios([{ path: 'web/src/lib/admin.tsx', added: ['const db = createClient(url, import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY)'] }]);
  assert.equal(r.verdict, 'riesgo');
  assert.deepEqual(reglas(r), ['web/src/lib/admin.tsx clave_de_servicio']);
  const pantalla = evaluarCambios([{ path: 'web/src/pages/project/TabMembers.tsx', added: ['const isAdmin = project_members.length > 0;', 'await supabase.from("x").delete();'] }]);
  assert.equal(pantalla.verdict, 'sin_riesgo');
});

test('hallazgo 4 (AC-02): una revisión reservada que no terminó no calla a merge-guard', () => {
  const dir = proyectoMerge({ usMeta: { story_risk_review: {
    verdict: 'riesgo', by: 'ana', at: '2026-12-06T00:00:00+00:00', files: ['db/migrations/0001_cobros.sql', 'web/src/pages/Cobros.tsx'],
  } } });
  try {
    const r = fusionar(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /revisión única de US-07 está reservada desde 2026-12-06T00:00:00\+00:00 por ana y no tiene sus hallazgos/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('hallazgo 5 (AC-02): un riesgo que la revisión única no leyó se nombra al fusionar', () => {
  const dir = proyectoMerge({ usMeta: { story_risk_review: {
    verdict: 'riesgo', by: 'ana', at: '2026-12-06T00:00:00+00:00', reviewed_at: '2026-12-06T01:00:00+00:00', findings: [],
    files: ['db/migrations/0001_cobros.sql', 'web/src/pages/Cobros.tsx'],
  } } });
  try {
    escribir(dir, { 'db/migrations/0002_permisos.sql': 'GRANT SELECT ON cobros TO anon;\n' });
    git(dir, 'add', 'db');
    git(dir, 'commit', '-qm', 'feat(UC-702): permisos');
    const r = fusionar(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /la revisión única de US-07 no leyó/);
    assert.match(r.note, /db\/migrations\/0002_permisos\.sql/);
    assert.doesNotMatch(r.note, /0001_cobros\.sql: /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── UC-15303: los borrados y los permisos de Laravel ────────────────────────────────────────────────

test('UC-15303 AC-01: las formas de borrar de Laravel, añadidas o quitadas, son «borrado de datos»', () => {
  const casos = [
    ["Route::delete('/facturas/{factura}', [FacturaController::class, 'destroy']);"],
    ['        $factura->delete();'],
    ['        $factura->forceDelete();'],
    ["        Schema::drop('facturas');"],
    ["        Schema::dropIfExists('facturas');"],
    ["            $table->dropColumn('importe');"],
    ["        Factura::query()->where('anulada', true)->truncate();"],
    ["        DB::table('facturas')->where('id', $id)->delete();"],
  ];
  for (const added of casos) {
    const r = evaluarCambios([{ path: 'app/Services/Facturas.php', added }]);
    assert.deepEqual(reglas(r), ['app/Services/Facturas.php borrado'], added[0]);
    assert.equal(r.triggers[0].label, 'borrado de datos');
  }
  // Quitar la línea también cuenta.
  const quitada = evaluarCambios([{ path: 'app/Services/Facturas.php', added: [], removed: ['        $factura->delete();'] }]);
  assert.deepEqual(reglas(quitada), ['app/Services/Facturas.php borrado']);
});

test('borrados de Eloquent: delete con argumentos, quietly y destroy', () => {
  for (const linea of ['$facturas->delete($id);', '$factura->deleteQuietly();', '$factura->forceDeleteQuietly();', 'Factura::destroy($ids);', 'Factura::destroy(1, 2, 3);']) {
    const r = evaluarCambios([{ path: 'app/Models/Factura.php', added: [`        ${linea}`] }]);
    assert.deepEqual(reglas(r), ['app/Models/Factura.php borrado'], linea);
  }
});

test('Storage delete es borrado', () => {
  const r = evaluarCambios([{ path: 'app/Jobs/LimpiarAdjuntos.php', added: ["        Storage::disk('s3')->delete($adjunto->ruta);"] }]);
  assert.deepEqual(reglas(r), ['app/Jobs/LimpiarAdjuntos.php borrado']);
});

test('UC-15303 AC-02: un fichero bajo Policies y Gate, can, cannot o authorize son «cambio de permisos»', () => {
  const porRuta = evaluarCambios([{ path: 'app/Policies/FacturaPolicy.php', added: ['    public function view(User $user, Factura $factura): bool'] }]);
  assert.deepEqual(reglas(porRuta), ['app/Policies/FacturaPolicy.php permisos']);
  assert.equal(porRuta.triggers[0].label, 'cambio de permisos');
  const lineas = [
    "        Gate::define('emitir-factura', fn (User $user) => $user->esAdministrador());",
    "        if (Gate::allows('emitir-factura')) {",
    "        if (Gate::denies('emitir-factura')) {",
    "        return $request->user()->can('update', $factura);",
    "        if ($user->cannot('delete', $factura)) {",
    "        $this->authorize('update', $factura);",
  ];
  for (const linea of lineas) {
    const r = evaluarCambios([{ path: 'app/Http/Controllers/FacturaController.php', added: [linea] }]);
    assert.deepEqual(reglas(r), ['app/Http/Controllers/FacturaController.php permisos'], linea);
  }
});

test('Policies y policies', () => {
  for (const path of ['app/Policies/FacturaPolicy.php', 'src/policies/factura.ts', 'modulos/facturas/Policies/LineaPolicy.php']) {
    const r = evaluarCambios([{ path, added: null }]);
    assert.ok(r.triggers.some((t) => t.path === path && (t.rule === 'permisos' || t.rule === 'politica_de_acceso')), path);
  }
});

test('UC-15303 AC-03: leer, un map.delete de TypeScript y los sembradores y factorías no son riesgo; una migración de Laravel sí', () => {
  const r = evaluarCambios([
    { path: 'app/Http/Controllers/FacturaController.php', added: ['        $facturas = Factura::where(\'cliente_id\', $id)->get();'] },
    { path: 'routes/web.php', added: ["Route::get('/facturas', [FacturaController::class, 'index']);"] },
    { path: 'src/cache.ts', added: ['  cache.delete(clave);', '  pendientes.delete(id);'] },
    { path: 'database/seeders/FacturaSeeder.php', added: ["        DB::table('facturas')->truncate();", '        Factura::query()->delete();'] },
    { path: 'database/factories/FacturaFactory.php', added: ['            $factura->delete();'] },
    { path: 'tests/Feature/FacturaTest.php', added: ['        $factura->delete();'] },
    { path: 'modules/Facturas/FacturaTest.php', added: ['        $factura->forceDelete();'] },
    { path: 'resources/views/facturas/borrar.blade.php', added: ["<form method=\"POST\" action=\"{{ route('facturas.destroy', $factura) }}\">@method('DELETE')"] },
  ]);
  assert.equal(r.verdict, 'sin_riesgo', JSON.stringify(r.triggers));
  assert.deepEqual(r.excluded.sort(), [
    'database/factories/FacturaFactory.php', 'database/seeders/FacturaSeeder.php',
    'modules/Facturas/FacturaTest.php', 'tests/Feature/FacturaTest.php',
  ]);

  const migracion = evaluarCambios([{
    path: 'database/migrations/2026_12_07_000000_create_facturas_table.php',
    added: ["        Schema::create('facturas', function (Blueprint $table) {", "        Schema::dropIfExists('facturas');"],
  }]);
  assert.equal(migracion.verdict, 'riesgo');
  assert.deepEqual(reglas(migracion).sort(), [
    'database/migrations/2026_12_07_000000_create_facturas_table.php borrado',
    'database/migrations/2026_12_07_000000_create_facturas_table.php migracion',
  ]);
});

test('UC-15303 AC-04: la regla sube de versión (2026-12-07.2 tras la revisión por riesgo) y el veredicto la lleva', () => {
  assert.equal(PATRONES.version, '2026-12-07.2');
  const r = evaluarCambios([{ path: 'app/Models/Factura.php', added: ['        $this->delete();'] }]);
  assert.equal(r.rule_version, '2026-12-07.2');
});

// ── Hallazgos de la revisión por riesgo de US-153 ───────────────────────────────────────────────────

test('Hallazgo 1 de la revisión por riesgo de US-153: solo los sembradores y las factorías de database/ no cuentan', () => {
  const r = evaluarCambios([
    { path: 'src/factories/adminClient.ts', added: ['const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY)'] },
    { path: 'src/billing/factories/cobro.ts', added: ['const s = new Stripe(key)'] },
    { path: 'app/Seeders/Purga.php', added: ['        $factura->forceDelete();'] },
  ]);
  assert.equal(r.verdict, 'riesgo');
  assert.deepEqual(r.excluded, []);
  assert.deepEqual(reglas(r).sort(), [
    'app/Seeders/Purga.php borrado',
    'src/billing/factories/cobro.ts pagos',
    'src/factories/adminClient.ts clave_de_servicio',
  ]);
  // Los de Laravel siguen fuera.
  const laravel = evaluarCambios([
    { path: 'database/seeders/FacturaSeeder.php', added: ["        DB::table('facturas')->truncate();"] },
    { path: 'database/factories/FacturaFactory.php', added: ['            $factura->delete();'] },
  ]);
  assert.equal(laravel.verdict, 'sin_riesgo');
});

test('Hallazgo 2 de la revisión por riesgo de US-153: los borrados estáticos y sus variantes son «borrado de datos»', () => {
  for (const linea of ['User::truncate();', 'Storage::delete($ruta);', 'DB::delete($sql, [$id]);', 'User::forceDestroy($ids);', '$modelo->deleteOrFail();', "Storage::disk('s3')->deleteDirectory($carpeta);"]) {
    const r = evaluarCambios([{ path: 'app/Console/Commands/Purgar.php', added: [`        ${linea}`] }]);
    assert.deepEqual(reglas(r), ['app/Console/Commands/Purgar.php borrado'], linea);
  }
  const ts = evaluarCambios([{ path: 'src/cache.ts', added: ['  cache.delete(clave);', '  map.delete(clave);'] }]);
  assert.equal(ts.verdict, 'sin_riesgo');
});

test('Hallazgo 3 de la revisión por riesgo de US-153: los permisos de una plantilla Blade cuentan', () => {
  const quitarRol = evaluarCambios([{ path: 'resources/views/empleados/show.blade.php', added: [], removed: ["@if (auth()->user()->hasRole('admin'))"] }]);
  assert.deepEqual(reglas(quitarRol), ['resources/views/empleados/show.blade.php permisos']);
  for (const linea of ["@can('ver-salarios')", "@cannot('ver-salarios')", "@canany(['ver', 'editar'], $empleado)", "@can ('ver-salarios')"]) {
    const r = evaluarCambios([{ path: 'resources/views/empleados/show.blade.php', added: [], removed: [linea] }]);
    assert.deepEqual(reglas(r), ['resources/views/empleados/show.blade.php permisos'], linea);
  }
  // Un formulario de borrado sigue sin ser riesgo: borra el controlador, no la vista.
  const formulario = evaluarCambios([{ path: 'resources/views/facturas/borrar.blade.php', added: ["<form method=\"POST\" action=\"{{ route('facturas.destroy', $factura) }}\">@method('DELETE')"] }]);
  assert.equal(formulario.verdict, 'sin_riesgo');
});
