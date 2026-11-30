/**
 * UC-13003 (US-130) · la primera medición del revisor, guardada en la investigación del engine, y sus
 * tres cifras en el README del conjunto. Cita su contrato (.quality/evidence/UC-13003/acceptance/contract.json).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_SET, loadSet } from '../../scripts/design-golden/golden.mjs';
import { listCases } from '../../scripts/design-golden/lib/reviewer.mjs';

const MEASUREMENTS = join(DEFAULT_SET, 'mediciones');
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));

/** Las mediciones guardadas, de la más antigua a la más reciente. */
function measurements() {
  if (!existsSync(MEASUREMENTS)) return [];
  return readdirSync(MEASUREMENTS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(MEASUREMENTS, d.name, 'meta.json')))
    .map((d) => ({ name: d.name, dir: join(MEASUREMENTS, d.name), meta: readJson(MEASUREMENTS, d.name, 'meta.json') }))
    .sort((a, b) => a.meta.fecha.localeCompare(b.meta.fecha));
}

// contract: AC-01.pre1 AC-01.post1
test('AC-01 · la investigación guarda la primera medición con su modelo, su rúbrica, su encargo, su fecha y sus tokens', () => {
  const [first] = measurements();
  assert.ok(first, 'no hay ninguna medición en golden/mediciones');
  const { meta, dir } = first;
  assert.ok(meta.modelos.length >= 1 && meta.modelos.every((m) => /^claude-/.test(m)), `modelos: ${meta.modelos}`);
  assert.equal(meta.rubrica.sha256.length, 64);
  assert.equal(meta.encargo.sha256.length, 64);
  assert.equal(meta.nota_vista_congelada?.sha256?.length, 64, 'la primera medición se hizo con la nota de vista congelada');
  assert.match(meta.fecha, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(meta.tokens.total > 0);
  // Todos los casos del conjunto: limpias, variantes y anclas valoradas.
  const set = loadSet(DEFAULT_SET);
  const expected = listCases(set, readJson(DEFAULT_SET, 'variantes.json')).length;
  assert.equal(meta.casos.total, expected);
  const results = readFileSync(join(dir, 'results.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(new Set(results.map((r) => r.id)).size, expected);
  assert.equal(readdirSync(join(dir, 'revisiones')).length, expected);
  for (const f of ['report.md', 'metricas.json']) assert.ok(existsSync(join(dir, f)), `falta ${f}`);
  // Nada de la máquina que midió: ni rutas locales ni las carpetas temporales del revisor.
  const versioned = [readFileSync(join(dir, 'results.jsonl'), 'utf8'), readFileSync(join(dir, 'report.md'), 'utf8'), JSON.stringify(meta),
    ...readdirSync(join(dir, 'revisiones')).map((f) => readFileSync(join(dir, 'revisiones', f), 'utf8'))].join('\n');
  assert.doesNotMatch(versioned, /\/Users\/|\/private\/|\/var\/folders\/|\/tmp\//);
});

// contract: AC-01.post2 AC-01.post3
test('AC-01 · el README del conjunto da las tres cifras de la primera medición, iguales a las guardadas', () => {
  const [first] = measurements();
  assert.ok(first, 'no hay ninguna medición en golden/mediciones');
  const cifras = readJson(first.dir, 'metricas.json');
  const readme = readFileSync(join(DEFAULT_SET, 'README.md'), 'utf8');
  const start = readme.indexOf('## Primera medición');
  assert.ok(start >= 0, 'el README no tiene la sección de la primera medición');
  const part = readme.slice(start, readme.indexOf('\n## ', start + 5) > 0 ? readme.indexOf('\n## ', start + 5) : undefined);
  assert.ok(part.includes(first.name), 'la sección no dice qué medición es');
  const { falsas_alarmas: fa, deteccion: de, anclas: an } = cifras.cifras;
  assert.ok(part.includes(`${fa.n} de ${fa.de}`), `falsas alarmas: falta «${fa.n} de ${fa.de}»`);
  assert.ok(part.includes(`${de.n} de ${de.de}`), `detección: falta «${de.n} de ${de.de}»`);
  assert.ok(part.includes(`${an.n} de ${an.de}`), `anclas: falta «${an.n} de ${an.de}»`);
  // La detección, desglosada por tipo de defecto, con los ocho tipos.
  assert.equal(cifras.por_tipo.length, 8);
  for (const t of cifras.por_tipo) assert.ok(part.includes(`| ${t.tipo} |`), `falta la fila de ${t.tipo}`);
});
