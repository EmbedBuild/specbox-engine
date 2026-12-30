/**
 * pipeline-phase-guard en una carpeta con nombre de código (incidencia 463): la fase de un fichero sale de su ruta dentro
 * del proyecto. Que el proyecto viva en `demo_api/`, o debajo de `data/`, no convierte su README en código.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = resolve(fileURLToPath(import.meta.url), '../../../.claude/hooks/pipeline-phase-guard.mjs');
/** Con la base por hacer: todo el código espera a `db_infra`. */
const FALTA_LA_BASE = { has_ui: false, has_db: true, completed_phases: [] };

/** Un proyecto en `carpeta`, por debajo de una carpeta temporal, con su UC en marcha. */
function proyecto(carpeta) {
  const base = mkdtempSync(join(tmpdir(), 'pipeline-carpeta-'));
  const dir = join(base, carpeta);
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), contenido);
  };
  escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
  escribir('.quality/evidence/demo/pipeline_state.json', JSON.stringify(FALTA_LA_BASE));
  spawnSync('git', ['init', '-q', '-b', 'feature/UC-1'], { cwd: dir });
  return { dir, fin: () => rmSync(base, { recursive: true, force: true }) };
}

/** Claude Code manda la ruta absoluta. */
function escribe(dir, ruta) {
  const entrada = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(dir, ruta) }, cwd: dir });
  const { CLAUDE_PROJECT_DIR: _, ...env } = process.env;
  const r = spawnSync(process.execPath, [HOOK], { cwd: dir, env, input: entrada, encoding: 'utf8', timeout: 30000 });
  return { code: r.status, stderr: r.stderr || '' };
}

function conProyecto(carpeta, prueba) {
  const p = proyecto(carpeta);
  try {
    prueba(p.dir);
  } finally {
    p.fin();
  }
}

const NO_SON_CODIGO = ['README.md', '.quality/evidence/demo/pipeline_state.json', '.quality/evidence/demo/execution_context.json'];

for (const carpeta of ['demo_api', 'demo_web', 'data/demo', 'schema/demo']) {
  for (const ruta of NO_SON_CODIGO) {
    test(`AC-01 · en ${carpeta}/ se escribe ${ruta} con la base por hacer`, () => {
      conProyecto(carpeta, (dir) => {
        const r = escribe(dir, ruta);
        assert.equal(r.code, 0, r.stderr);
      });
    });
  }

  test(`AC-01 · en ${carpeta}/ el código de src/api sigue esperando a la base`, () => {
    conProyecto(carpeta, (dir) => {
      const r = escribe(dir, 'src/api/pedidos.ts');
      assert.equal(r.code, 2);
      assert.match(r.stderr, /Missing prerequisites: db_infra/);
    });
  });
}

test('AC-01 · desde el orquestador, el README de un satélite demo_api tampoco es código', () => {
  conProyecto('demo', (dir) => {
    const r = escribe(dir, 'repositorios/demo_api/README.md');
    assert.equal(r.code, 0, r.stderr);
  });
});

test('AC-01 · un fichero de fuera del proyecto no es de ninguna fase', () => {
  conProyecto('demo', (dir) => {
    const r = escribe(dir, '../otro/src/api/pedidos.ts');
    assert.equal(r.code, 0, r.stderr);
  });
});
