/**
 * UC-17301 (US-173) — las pruebas de los criterios se escriben antes que el código.
 *
 * contract-first-guard, sobre un repositorio con un tablero FreeForm: antes de escribir código, cada
 * criterio de prueba automática de la UC tiene una prueba que cita una de sus postcondiciones, en un
 * fichero de pruebas con el id de la UC en su ruta. uc-state-marker deja en el marcador cómo se
 * comprueba cada criterio. Y la skill /implement lleva el contrato y las pruebas antes de las fases.
 * Los casos límite aceptados del plan de US-173 llevan su nombre tal cual.
 * Ejecutar: node --test tests/hooks/uc-17301-pruebas-primero.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const GUARD = join(repoRoot, '.claude/hooks/contract-first-guard.mjs');
const MARKER = join(repoRoot, '.claude/hooks/uc-state-marker.mjs');
const FEATURE = 'tests/acceptance/features/UC-701.feature';
const AUTO = { 'AC-01': 'automated_test', 'AC-02': 'automated_test' };

function write(dir, rel, content) {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}

function git(dir, ...args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** Un repositorio con la UC activa y la medida en `mode`; `prueba` lo recibe y luego se borra. */
function conProyecto({ mode = 'block', verification = AUTO, marker = {} }, prueba) {
  const dir = mkdtempSync(join(tmpdir(), 'uc-17301-'));
  try {
    git(dir, 'init', '-q', '-b', 'feature/UC-701-total');
    write(dir, '.claude/settings.local.json', { specbox: { backend_type: 'freeform' } });
    write(dir, 'doc/tracking/policy.json', { schema: 1, origin: 'existing', skips: [], measures: { contract_first: { mode } } });
    write(dir, '.quality/active_uc.json', {
      uc_id: 'UC-701',
      feature: 'facturas',
      ac_ids: Object.keys(verification ?? AUTO),
      ...(verification ? { ac_verification: verification } : {}),
      ...marker,
    });
    prueba(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function hook(script, dir, payload) {
  const r = spawnSync(process.execPath, [script], {
    cwd: dir,
    input: JSON.stringify({ cwd: dir, ...payload }),
    encoding: 'utf8',
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  let note = '';
  try { note = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { code: r.status, stderr: r.stderr, note, out: `${r.stdout}${r.stderr}`.trim() };
}

const escribe = (dir, rel = 'src/total.ts', sesion = undefined) =>
  hook(GUARD, dir, {
    hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: sesion,
    tool_input: { file_path: join(dir, rel), content: 'export const total = 0;\n' },
  });
const events = (dir) => {
  const path = join(dir, 'doc/tracking/enforcement_events.jsonl');
  return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
};
const cita = (...acs) => acs.map((ac) => `  @${ac} @pre:${ac}.pre1 @post:${ac}.post1\n  Escenario: ${ac}\n`).join('');

// ── AC-02: sin la prueba de un criterio no hay código ─────────────────────────────────────────

// contract: AC-02.pre1, AC-02.post1, AC-02.post2
test('AC-02: en «block», el código no se escribe y el mensaje dice qué criterios no tienen prueba', () => {
  conProyecto({}, (dir) => {
    const r = escribe(dir);
    assert.equal(r.code, 2, r.out);
    assert.match(r.stderr, /PRUEBAS PRIMERO/);
    assert.match(r.stderr, /Faltan las pruebas de 2 criterios de UC-701: AC-01, AC-02/);
    assert.match(r.stderr, /Paso 3\.6 de \/implement/);
    assert.deepEqual(events(dir).map((e) => [e.measure, e.uc_id, e.outcome]), [['contract_first', 'UC-701', 'blocked']]);
  });
});

// contract: AC-02.pre1, AC-02.post2, AC-02.post3
test('AC-02: solo se nombra el que falta, y con todos citados la escritura pasa callada y cuenta como corregida', () => {
  conProyecto({}, (dir) => {
    write(dir, FEATURE, `# language: es\n@UC-701\nCaracterística: Total\n${cita('AC-01')}`);
    const r = escribe(dir, 'server/total.py');
    assert.equal(r.code, 2, r.out);
    assert.match(r.stderr, /Falta la prueba de 1 criterio de UC-701: AC-02/);
    assert.doesNotMatch(r.stderr, /AC-01/);
    write(dir, FEATURE, `# language: es\n@UC-701\nCaracterística: Total\n${cita('AC-01', 'AC-02')}`);
    const ok = escribe(dir, 'server/total.py');
    assert.equal(ok.code, 0, ok.out);
    assert.equal(ok.out, '');
    assert.deepEqual(events(dir).map((e) => e.outcome), ['blocked', 'passed']);
  });
});

// contract: AC-02.pre1, AC-02.post1
test('AC-02: no vale una prueba que no cita la postcondición, ni una cita fuera de las pruebas de la UC', () => {
  for (const [rel, texto] of [
    [FEATURE, '@AC-01 @AC-02\n  Escenario: sin citar\n'],
    [FEATURE, '@pre:AC-01.pre1 @pre:AC-02.pre1\n  Escenario: solo la pre\n'],
    ['src/uc-701-notas.ts', '// contract: AC-01.post1, AC-02.post1\n'],
    ['tests/acceptance/features/total.feature', cita('AC-01', 'AC-02')],
  ]) {
    conProyecto({}, (dir) => {
      write(dir, rel, texto);
      const r = escribe(dir);
      assert.equal(r.code, 2, `${rel}: ${texto}`);
      assert.match(r.stderr, /de 2 criterios de UC-701: AC-01, AC-02/);
    });
  }
});

// contract: AC-02.pre1, AC-02.post3
test('AC-02: valen los nombres y las formas de citar de cada stack, también con el id en la carpeta', () => {
  const nota = '// contract: AC-01.pre1, AC-01.post1, AC-02.post2\n';
  for (const [rel, texto] of [
    ['tests/hooks/uc-701-total.test.mjs', nota],
    ['tests/test_uc_701_total.py', nota.replace('//', '#')],
    ['apps/api/src/total.uc701.test.ts', nota],
    ['apps/web/e2e/UC-701_steps.ts', nota],
    ['.maestro/flows/UC-701_total/AC-01_total.yaml', nota.replace('//', '#')],
    ['tests/Feature/UC701Test.php', nota],
    ['tests/Feature/UC701AvisosTest.php', nota],
    ['tests/Feature/UC701/AC01TotalTest.php', nota],
    ['tests/acceptance/features/UC-701.feature', cita('AC-1', 'AC-2')],
  ]) {
    conProyecto({}, (dir) => {
      write(dir, rel, texto);
      const r = escribe(dir);
      assert.equal(r.code, 0, `${rel}: ${r.out}`);
      assert.equal(r.out, '', rel);
    });
  }
});

// contract: AC-02.pre1, AC-02.post1
test('AC-02: las pruebas ya confirmadas en git también cuentan, y una borrada deja de contar', () => {
  conProyecto({}, (dir) => {
    git(dir, 'config', 'user.email', 't@t.t');
    git(dir, 'config', 'user.name', 't');
    write(dir, FEATURE, cita('AC-01', 'AC-02'));
    git(dir, 'add', FEATURE);
    git(dir, 'commit', '-q', '-m', 'test(UC-701): el examen');
    assert.equal(escribe(dir).code, 0);
    rmSync(join(dir, FEATURE));
    assert.equal(escribe(dir).code, 2);
  });
});

// contract: AC-02.pre1, AC-02.post2
test('AC-02: con casos límite sin escenario y criterios sin prueba, un solo bloqueo con las dos listas', () => {
  conProyecto({}, (dir) => {
    write(dir, '.quality/evidence/facturas/plan_contract.json', { edge_cases: { accepted: [
      { uc_id: 'UC-701', case: 'Una factura sin líneas', class: 'Vacíos y límites', file: FEATURE, name: 'una factura sin líneas da 0,00 €' },
    ] } });
    const r = escribe(dir);
    assert.equal(r.code, 2, r.out);
    assert.match(r.stderr, /Faltan las pruebas de 2 criterios de UC-701: AC-01, AC-02/);
    assert.match(r.stderr, /«Una factura sin líneas» \(Vacíos y límites\)/);
    assert.equal(events(dir).length, 1);
  });
});

test('AC-02: en «warn» avisa una vez por sesión y deja escribir; en «off» calla', () => {
  conProyecto({ mode: 'warn' }, (dir) => {
    const r = escribe(dir, 'src/total.ts', 's1');
    assert.equal(r.code, 0);
    assert.match(r.note, /Medida contract_first en «warn»: la escritura sigue\. Faltan las pruebas de 2 criterios de UC-701: AC-01, AC-02/);
    assert.ok(r.note.split('\n').length <= 5, r.note);
    assert.equal(escribe(dir, 'src/otro.ts', 's1').out, '', 'misma sesión y misma lista: calla');
    assert.match(escribe(dir, 'src/total.ts', 's2').note, /PRUEBAS PRIMERO/);
    assert.deepEqual(events(dir), []);
  });
  conProyecto({ mode: 'off', verification: { 'AC-01': 'automated_test', 'AC-02': 'review' } }, (dir) => assert.equal(escribe(dir).out, ''));
});

test('AC-02: una UC anterior a la regla recibe la nota, y una empezada con los hooks de antes sigue como hasta ahora', () => {
  conProyecto({ marker: { predates_rule: ['contract_first'] } }, (dir) => {
    const r = escribe(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /UC-701 es anterior a la regla: la escritura sigue/);
  });
  conProyecto({ verification: null }, (dir) => {
    const r = escribe(dir);
    assert.equal(r.code, 0);
    assert.equal(r.out, '');
  });
});

// ── Casos límite aceptados en el plan ─────────────────────────────────────────────────────────

test('criterio sin declarar cuenta como automático', () => {
  conProyecto({ verification: { 'AC-01': null, 'AC-02': 'otra cosa', 'AC-03': 'review' } }, (dir) => {
    const r = escribe(dir);
    assert.equal(r.code, 2, r.out);
    assert.match(r.stderr, /Faltan las pruebas de 2 criterios de UC-701: AC-01, AC-02/);
  });
});

test('la configuración de pruebas no es código', () => {
  conProyecto({}, (dir) => {
    for (const rel of [
      'playwright.config.ts', 'apps/web/playwright.local.config.ts', 'vitest.config.mts', 'jest.config.js', 'cucumber.mjs',
      'conftest.py', 'vitest.setup.ts', 'scripts/ci-local.mjs', 'scripts/ci-local/afectadas.mjs',
    ]) {
      const r = escribe(dir, rel);
      assert.equal(r.code, 0, `${rel}: ${r.out}`);
      assert.equal(r.out, '', rel);
    }
    for (const rel of ['vite.config.ts', 'src/config.ts', 'scripts/importar.mjs', 'src/playwright.ts']) {
      assert.equal(escribe(dir, rel).code, 2, `${rel} sí es código`);
    }
  });
});

test('un id que contiene a otro no vale: la prueba de UC-7011 o de UC-701a no es la de UC-701', () => {
  for (const rel of [
    'tests/acceptance/features/UC-7011.feature', 'tests/acceptance/features/UC-701a.feature',
    'tests/test_uc_17010.py', 'tests/hooks/muc-701.test.mjs',
    'tests/Feature/UC7011Test.php', 'tests/Feature/UC701aTest.php', 'tests/Feature/UC701ATest.php',
  ]) {
    conProyecto({}, (dir) => {
      write(dir, rel, cita('AC-01', 'AC-02'));
      assert.equal(escribe(dir).code, 2, rel);
    });
  }
  conProyecto({ marker: { uc_id: 'UC-701a' } }, (dir) => {
    write(dir, 'tests/acceptance/features/UC-701.feature', cita('AC-01', 'AC-02'));
    assert.equal(escribe(dir).code, 2, 'la de UC-701 tampoco vale para UC-701a');
    write(dir, 'tests/acceptance/features/UC-701a.feature', cita('AC-01', 'AC-02'));
    assert.equal(escribe(dir).code, 0);
  });
});

// ── AC-03: lo que se comprueba a mano no para el código ───────────────────────────────────────

// contract: AC-03.pre1, AC-03.post1, AC-03.post2
test('AC-03: los criterios a mano, leyendo o midiendo no paran y salen como «sin prueba automática», una vez', () => {
  const verification = { 'AC-01': 'automated_test', 'AC-02': 'review', 'AC-03': 'manual_test', 'AC-04': 'measurement' };
  conProyecto({ verification }, (dir) => {
    write(dir, FEATURE, cita('AC-01'));
    const r = escribe(dir, 'src/total.ts', 's1');
    assert.equal(r.code, 0, r.out);
    assert.match(r.note, /[Ss]in prueba automática: AC-02 \(leyendo\), AC-03 \(a mano\), AC-04 \(midiendo\)/);
    assert.doesNotMatch(r.note, /AC-01/);
    assert.equal(escribe(dir, 'src/otro.ts', 's1').out, '');
    assert.deepEqual(events(dir), []);
  });
});

// contract: AC-03.pre1, AC-03.post2
test('AC-03: cuando otro criterio sí para, el mensaje separa los que faltan de los que no llevan prueba automática', () => {
  conProyecto({ verification: { 'AC-01': 'automated_test', 'AC-02': 'review' } }, (dir) => {
    const r = escribe(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Falta la prueba de 1 criterio de UC-701: AC-01/);
    assert.match(r.stderr, /[Ss]in prueba automática: AC-02 \(leyendo\)/);
  });
});

// ── AC-04: /fix sigue como estaba ─────────────────────────────────────────────────────────────

// contract: AC-04.pre1, AC-04.post1
test('AC-04: con una UC de /fix, el código y su prueba se escriben callados y con 0 bloqueos', () => {
  conProyecto({ marker: { no_prd_reason: 'Arreglo con /fix: el total sale a cero' } }, (dir) => {
    for (const rel of ['src/total.ts', 'tests/test_total.py', 'server/total.py']) {
      const r = escribe(dir, rel);
      assert.equal(r.code, 0, rel);
      assert.equal(r.out, '', rel);
    }
    assert.deepEqual(events(dir), []);
  });
});

// contract: AC-04.pre1, AC-04.post2
test('AC-04: /fix conserva su orden y su carpeta de pruebas', () => {
  const fix = readFileSync(join(repoRoot, '.claude/skills/fix/SKILL.md'), 'utf8');
  const orden = ['Reproducir el bug con una prueba', '## Paso 5 — Arrancar la UC y la rama', 'Commit de **la prueba sola**, que falla', '## Paso 6 — El arreglo'];
  const lugares = orden.map((t) => fix.indexOf(t));
  assert.ok(lugares.every((p) => p >= 0), JSON.stringify(lugares));
  assert.deepEqual([...lugares].sort((a, b) => a - b), lugares);
  assert.match(fix, /en la carpeta de pruebas normal del proyecto/);
  assert.match(fix, /\*\*nunca\*\* en las de aceptación/);
});

// ── El marcador dice cómo se comprueba cada criterio ──────────────────────────────────────────

test('start_uc deja en el marcador cómo se comprueba cada criterio, y uno sin declarar queda vacío', () => {
  conProyecto({}, (dir) => {
    rmSync(join(dir, '.quality/active_uc.json'));
    const respuesta = {
      uc_id: 'UC-702', status: 'in_progress',
      acceptance_criteria: [{ id: 'AC-01', verification: 'automated_test' }, { id: 'AC-02', verification: 'review' }, { id: 'AC-03', verification: null }, { id: 'AC-04' }],
      active_uc_marker: { uc_id: 'UC-702', feature: 'UC-702' },
    };
    const r = hook(MARKER, dir, {
      hook_event_name: 'PostToolUse', tool_name: 'mcp__SpecBox-MCP__start_uc', tool_input: { uc_id: 'UC-702' },
      tool_response: [{ type: 'text', text: JSON.stringify(respuesta) }],
    });
    assert.equal(r.code, 0);
    const marcador = JSON.parse(readFileSync(join(dir, '.quality/active_uc.json'), 'utf8'));
    assert.deepEqual(marcador.ac_ids, ['AC-01', 'AC-02', 'AC-03', 'AC-04']);
    assert.deepEqual(marcador.ac_verification, { 'AC-01': 'automated_test', 'AC-02': 'review', 'AC-03': null, 'AC-04': null });
  });
});

// ── AC-01: el orden de /implement ─────────────────────────────────────────────────────────────

const SKILL = join(repoRoot, '.claude/skills/implement');
const leer = (rel) => (existsSync(join(SKILL, rel)) ? readFileSync(join(SKILL, rel), 'utf8') : '');

// contract: AC-01.pre1, AC-01.post1
test('AC-01: el paso del contrato y las pruebas va antes de los que escriben código', () => {
  const tabla = leer('SKILL.md').split('<!-- orden-de-pasos -->')[1].split('<!-- /orden-de-pasos -->')[0];
  const filas = tabla.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split(' | ').map((c) => c.replace(/^\| /, '')));
  const lugar = (paso) => filas.findIndex((f) => f[0] === paso);
  const examen = filas[lugar('Paso 3.6')];
  assert.ok(examen, 'falta la fila del Paso 3.6');
  assert.match(examen[1], /[Cc]ontrato y (las )?pruebas/);
  assert.match(examen.at(-1), /reference\/examen\.md/);
  assert.ok(lugar('Paso 3.6') < lugar('Paso 4') && lugar('Paso 3.6') < lugar('Paso 5'), 'va antes del Paso 4 y del Paso 5');
  assert.match(filas[lugar('Paso 7.5')][1], /^Ejecutar/);
});

// contract: AC-01.pre1, AC-01.post2
test('AC-01: escribir el contrato y las pruebas está en la referencia del examen, y el 7.5 solo ejecuta', () => {
  const examen = leer('reference/examen.md');
  const aceptacion = leer('reference/aceptacion-y-ci.md');
  for (const n of ['7.5.0', '7.5.1', '7.5.2', '7.5.3', '7.5.4']) {
    assert.match(examen, new RegExp(`^### ${n.replaceAll('.', '\\.')} `, 'm'), `${n} en examen.md`);
    assert.doesNotMatch(aceptacion, new RegExp(`^### ${n.replaceAll('.', '\\.')} `, 'm'), `${n} fuera de aceptacion-y-ci.md`);
  }
  assert.match(aceptacion, /^### 7\.5\.5 Ejecutar tests/m);
});

// contract: AC-01.pre1, AC-01.post3
test('AC-01: el encargo de cada fase no deja cambiar las pruebas de la UC ni su contrato', () => {
  const encargo = leer('reference/fases.md').split('### 5.0 Protocolo de delegacion')[1].split('### 5.1 ')[0];
  assert.match(encargo.replace(/\s+/g, ' '), /pruebas de la UC y su contrato ya están escritos.{0,60}no los cambies/);
});
