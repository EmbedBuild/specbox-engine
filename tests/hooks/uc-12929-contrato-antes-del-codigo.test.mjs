/**
 * UC-12929 — el contrato y las pruebas de una UC se confirman antes del código (/implement, paso 3.6.1), cuando
 * todavía no hay ningún resultado. e2e-gate no los puede parar por eso; una evidencia de verdad sin results.json, sí.
 * Ejecutar: node --test tests/hooks/uc-12929-contrato-antes-del-codigo.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(resolve(fileURLToPath(import.meta.url), '../../..'), '.claude/hooks/e2e-gate.mjs');
const ACEPTACION = '.quality/evidence/UC-701/acceptance';

/** La puerta en un repositorio nuevo, con esos ficheros en el commit. `contenido`: el de los que no valen con «x», y otros sin añadir. */
function alConfirmar(ficheros, contenido = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'uc-12929-'));
  try {
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    for (const f of new Set([...ficheros, ...Object.keys(contenido)])) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), contenido[f] ?? 'x\n');
    }
    spawnSync('git', ['add', '--', ...ficheros], { cwd: dir });
    return spawnSync(process.execPath, [GATE], {
      cwd: dir,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
      encoding: 'utf8',
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git commit -m "antes del código"' }, cwd: dir }),
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('el contrato con sus pruebas se confirma aunque no haya ningún results.json', () => {
  for (const prueba of ['tests/acceptance/uc-701.spec.ts', 'test/uc/uc_701_test.dart']) {
    const r = alConfirmar([`${ACEPTACION}/contract.json`, prueba]);
    assert.equal(r.status, 0, r.stderr);
  }
});

test('la medida contract_first sigue mirando el contrato, aunque el commit no lleve pruebas de aceptación', () => {
  const incompleto = JSON.stringify({ schema: 1, uc_id: 'UC-701', criteria: {} });
  const r = alConfirmar([`${ACEPTACION}/contract.json`, 'test/uc/uc_701_test.dart'], {
    [`${ACEPTACION}/contract.json`]: incompleto,
    '.quality/active_uc.json': JSON.stringify({ uc_id: 'UC-701', feature: 'UC-701', ac_ids: ['AC-01'] }),
    '.claude/settings.local.json': JSON.stringify({ specbox: { backend_type: 'freeform', root_path: 'doc/tracking' } }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /contract_first/);
});

test('una captura o un informe sin results.json siguen detenidos, también con el contrato al lado', () => {
  for (const evidencia of ['AC-01.png', 'e2e-evidence-report.html']) {
    const r = alConfirmar([`${ACEPTACION}/contract.json`, `${ACEPTACION}/${evidencia}`]);
    assert.equal(r.status, 2, `${evidencia}: ${r.stdout}`);
    assert.match(r.stderr, /evidencia sin results\.json/);
  }
});
