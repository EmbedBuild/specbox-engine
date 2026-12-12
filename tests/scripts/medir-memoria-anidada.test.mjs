/**
 * UC-15804 AC-02: scripts/medir-memoria-anidada.mjs suma lo que añade al contexto la memoria
 * anidada de un clon, a partir del registro de una sesión. Registro sintético, sin rutas reales.
 *
 * Ejecutar: node --test tests/scripts/medir-memoria-anidada.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPROBACION_HONDA, COMPROBACION_LECTURA, medir } from '../../scripts/medir-memoria-anidada.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, 'scripts/medir-memoria-anidada.mjs');
const MANAGER = '/proyectos/manager';
const CLON = `${MANAGER}/repositorios/specbox-engine`;

const memoria = (path, chars, type = 'Project') =>
  JSON.stringify({ type: 'attachment', attachment: { type: 'nested_memory', path, displayPath: path.slice(MANAGER.length + 1), content: { path, type, content: 'x'.repeat(chars) } } });
const lectura = (...paths) =>
  JSON.stringify({ type: 'assistant', message: { content: paths.map((p, i) => ({ type: 'tool_use', id: `t${i}`, name: 'Read', input: { file_path: p } })) } });

const registro = (...lineas) => lineas.join('\n') + '\n';

function lanzar(texto, ...extra) {
  const dir = mkdtempSync(join(tmpdir(), 'memoria-anidada-'));
  try {
    writeFileSync(join(dir, 's.jsonl'), texto);
    return spawnSync('node', [script, '--transcript', join(dir, 's.jsonl'), '--clon', CLON, ...extra], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('suma el CLAUDE.md y las reglas del clon, y deja fuera el CLAUDE.md del manager', () => {
  const m = medir(registro(
    memoria(`${MANAGER}/CLAUDE.md`, 40000),
    lectura(`${CLON}/README.md`, `${CLON}/packages/specbox-cli/lib/ritmo.mjs`),
    memoria(`${CLON}/CLAUDE.md`, 12000),
    memoria(`${CLON}/.claude/rules/cli.md`, 4000, 'Rule'),
  ), CLON);
  assert.equal(m.total_tokens, 4000);
  assert.deepEqual(m.cargas.map((c) => c.fichero), ['CLAUDE.md', '.claude/rules/cli.md']);
  assert.deepEqual(m.lecturas, ['README.md', 'packages/specbox-cli/lib/ritmo.mjs']);
  assert.deepEqual(m.comprobaciones.map((c) => c.ok), [true, true]);
});

test('un CLAUDE.md que vuelve tras una compactación cuenta una vez, con su carga mayor', () => {
  const m = medir(registro(lectura(`${CLON}/README.md`), memoria(`${CLON}/CLAUDE.md`, 8000), memoria(`${CLON}/CLAUDE.md`, 12000)), CLON);
  assert.equal(m.total_tokens, 3000);
  assert.equal(m.cargas[0].veces, 2);
});

test('el CLAUDE.md largo de antes no cabe: sale con 1', () => {
  const r = lanzar(registro(lectura(`${CLON}/packages/specbox-cli/lib/ritmo.mjs`), memoria(`${CLON}/CLAUDE.md`, 150000)));
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, new RegExp(`✖ ${COMPROBACION_HONDA}`));
  assert.match(r.stdout, new RegExp(`✖ ${COMPROBACION_LECTURA}`));
});

test('sin una lectura honda no se puede juzgar el caso hondo: sale con 2', () => {
  const r = lanzar(registro(lectura(`${CLON}/README.md`), memoria(`${CLON}/CLAUDE.md`, 4000)), '--json');
  assert.equal(r.status, 2, r.stderr);
  const m = JSON.parse(r.stdout);
  assert.deepEqual(m.comprobaciones.map((c) => c.ok), [true, null]);
});

test('la salida no lleva la ruta entera del clon', () => {
  const r = lanzar(registro(lectura(`${CLON}/packages/specbox-cli/lib/ritmo.mjs`), memoria(`${CLON}/CLAUDE.md`, 4000)), '--json');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!r.stdout.includes(MANAGER), r.stdout);
  assert.equal(JSON.parse(r.stdout).clon, 'specbox-engine');
});

test('sin --transcript sale con 2 y explica el uso', () => {
  const r = spawnSync('node', [script, '--clon', CLON], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Uso:/);
});
