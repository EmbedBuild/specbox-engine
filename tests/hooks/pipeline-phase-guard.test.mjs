/**
 * pipeline-phase-guard (UC-15806, K-01): las pruebas van primero (regla 4 de /implement), así que una
 * prueba no espera a que termine ninguna fase, tampoco una que vive bajo `tests/api/` o `test/data/`.
 * El código de la feature sigue esperando a sus fases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = resolve(fileURLToPath(import.meta.url), '../../../.claude/hooks/pipeline-phase-guard.mjs');

function proyecto(estado) {
  const dir = mkdtempSync(join(tmpdir(), 'pipeline-phase-'));
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), contenido);
  };
  spawnSync('git', ['init', '-q', '-b', 'feature/UC-1'], { cwd: dir });
  escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
  escribir('.quality/evidence/demo/pipeline_state.json', JSON.stringify(estado));
  return { dir, fin: () => rmSync(dir, { recursive: true, force: true }) };
}

function escribe(dir, ruta) {
  const entrada = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: ruta }, cwd: dir });
  const r = spawnSync(process.execPath, [HOOK], { cwd: dir, input: entrada, encoding: 'utf8', timeout: 30000 });
  return { code: r.status, stderr: r.stderr || '' };
}

const SIN_FASES = { has_ui: true, has_db: false, completed_phases: [] };

for (const ruta of ['test/domain/propuesta_test.dart', 'tests/api/pedidos.test.mjs', 'e2e/acceptance/UC-1.spec.ts', 'src/services/pedidos.spec.ts', 'tests/test_data_models.py']) {
  test(`la prueba ${ruta} se escribe antes que el código`, () => {
    const p = proyecto(SIN_FASES);
    try {
      const r = escribe(p.dir, ruta);
      assert.equal(r.code, 0, r.stderr);
    } finally {
      p.fin();
    }
  });
}

test('el código de la feature sigue esperando a design-to-code', () => {
  const p = proyecto(SIN_FASES);
  try {
    const r = escribe(p.dir, 'lib/domain/propuesta.dart');
    assert.equal(r.code, 2);
    assert.match(r.stderr, /feature_code/);
  } finally {
    p.fin();
  }
});
