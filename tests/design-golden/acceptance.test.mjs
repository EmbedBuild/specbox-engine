/**
 * UC-13001 (US-130) · pruebas de aceptación sobre el conjunto dorado que se versiona en
 * doc/research/design-review-benchmark/golden. Cada prueba cita la precondición y la postcondición
 * de su criterio (contrato en .quality/evidence/UC-13001/acceptance/contract.json).
 *
 * Solo usan Node: leen lo que dejaron `capture` (reglas.json), `build` (variantes.json) y `probe`
 * (sondeo.json), y regeneran las variantes en una carpeta temporal.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_SET, RATINGS, REQUIRED_TYPES, checkSet, externalLoads, loadSet, personalData } from '../../scripts/design-golden/golden.mjs';
import { TYPES, applyDefect } from '../../scripts/design-golden/lib/inject.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, 'scripts/design-golden/golden.mjs');
const set = loadSet(DEFAULT_SET);
const registry = JSON.parse(readFileSync(join(DEFAULT_SET, 'variantes.json'), 'utf8'));
const read = (...parts) => readFileSync(join(DEFAULT_SET, ...parts), 'utf8');

// contract: AC-01.pre1 AC-01.post1 AC-01.post2 AC-01.post3 AC-01.post4
test('AC-01 · al menos 12 pantallas limpias, con su brief, sus dos capturas, su origen y sin hallazgos sin justificar', () => {
  assert.ok(set.clean.length >= 12, `hay ${set.clean.length} pantallas limpias`);
  assert.deepEqual(set.widths, [1440, 390]);
  for (const screen of set.clean) {
    const folder = join(DEFAULT_SET, 'limpias', screen.id);
    assert.ok(existsSync(join(folder, 'pantalla.html')), `${screen.id}: falta la pantalla`);
    assert.ok(read('limpias', screen.id, 'brief.md').length >= 1000, `${screen.id}: su brief no llega a 1000 caracteres`);
    for (const width of set.widths) {
      assert.ok(statSync(join(folder, `pantalla-${width}.webp`)).size > 5000, `${screen.id}: falta la captura a ${width} px`);
    }
    assert.ok(screen.origen.producto.length > 5 && screen.origen.version.length > 2, `${screen.id}: sin producto o versión`);
    const rules = JSON.parse(read('limpias', screen.id, 'reglas.json'));
    assert.deepEqual(Object.keys(rules.anchos).map(Number).sort((a, b) => a - b), [390, 1440], `${screen.id}: reglas medidas a otros anchos`);
    const unjustified = rules.hallazgos.filter((f) => !(screen.justificados || []).some((j) => j.regla === f.regla && j.motivo?.length >= 10));
    assert.deepEqual(unjustified, [], `${screen.id}: hallazgos sin justificar`);
  }
  // Las correcciones con las que una pantalla quedó limpia están apuntadas, y las del site, el
  // panel y el portal, además, en el fichero que se añadió a su hoja.
  for (const screen of set.clean) assert.ok(screen.origen.correcciones.length > 0, `${screen.id}: no dice qué se corrigió`);
  for (const screen of set.clean.filter((s) => existsSync(join(DEFAULT_SET, 'limpias', s.id, 'correcciones.css')))) {
    assert.ok(read('limpias', screen.id, 'pantalla.html').includes(read('limpias', screen.id, 'correcciones.css').trim()), `${screen.id}: su hoja no lleva sus correcciones`);
  }
  assert.ok(new Set(set.clean.map((s) => s.origen.producto)).size >= 4, 'las pantallas salen de al menos cuatro productos');
});

// contract: AC-02.pre1 AC-02.post1 AC-02.post2 AC-02.post3
test('AC-02 · cada pantalla limpia tiene al menos 2 variantes con un único defecto, su tipo y su elemento', () => {
  const probed = JSON.parse(read('sondeo.json')).variantes;
  for (const screen of set.clean) {
    assert.ok((screen.defectos || []).length >= 2, `${screen.id}: declara ${screen.defectos?.length || 0} defectos`);
    const variants = registry.variantes.filter((v) => v.limpia === screen.id);
    assert.ok(variants.length >= 2, `${screen.id}: ${variants.length} variantes`);
    assert.equal(new Set(variants.map((v) => v.tipo)).size, variants.length, `${screen.id}: repite un tipo de defecto`);
    const html = read('limpias', screen.id, 'pantalla.html');
    for (const variant of variants) {
      const defect = screen.defectos.find((d) => d.tipo === variant.tipo);
      assert.ok(TYPES.includes(variant.tipo) && variant.nombre === REQUIRED_TYPES[variant.tipo], `${variant.id}: tipo sin nombre`);
      assert.ok(variant.elemento.length > 1, `${variant.id}: sin elemento afectado`);
      // Un único cambio: la variante es lo que da su inyector sobre la pantalla limpia.
      const regenerated = applyDefect(html, defect);
      assert.equal(Buffer.byteLength(regenerated, 'utf8'), variant.bytes, `${variant.id}: no coincide con su pantalla limpia`);
      const added = regenerated.split('\n').length - html.split('\n').length;
      assert.ok(variant.tipo === 'cifra-sin-fuente' ? added === 0 : added === 1, `${variant.id}: cambia más de una línea`);
      // Y el defecto existe: se ve en la pantalla o lo mide su regla (sondeo con navegador).
      const p = probed[variant.id];
      assert.equal(p?.sha256, variant.sha256, `${variant.id}: sin sondear desde su último cambio`);
      assert.ok(p.visible.length > 0 || Object.keys(p.reglas_nuevas).length > 0, `${variant.id}: el defecto ni se ve ni se mide`);
    }
  }
  const perType = Object.fromEntries(TYPES.map((t) => [t, registry.variantes.filter((v) => v.tipo === t).length]));
  for (const [type, n] of Object.entries(perType)) assert.ok(n >= 2, `solo hay ${n} variantes de «${type}»`);
});

// contract: AC-03.pre1 AC-03.post1
test('AC-03 · el catálogo incluye los 8 tipos de defecto del criterio', () => {
  const names = set.catalog.defectos.map((d) => d.nombre);
  for (const wanted of [
    'Desbordamiento horizontal', 'Contraste insuficiente', 'Área de pulsación pequeña', 'Elementos desalineados',
    'Texto cortado', 'Foco no visible', 'Cifra que no sale del brief', 'Marca de plantilla',
  ]) assert.ok(names.includes(wanted), `falta «${wanted}»`);
  assert.deepEqual(set.catalog.defectos.map((d) => d.id).sort(), [...TYPES].sort(), 'cada tipo del catálogo tiene su inyector');
  for (const d of set.catalog.defectos) assert.ok(d.cambio.length > 20 && 'regla_esperada' in d, `«${d.id}» no dice su cambio o su regla`);
});

// contract: AC-04.pre1 AC-04.post1 AC-04.post2
test('AC-04 · al menos 6 anclas valoradas por el propietario del producto, cada una con su motivo', () => {
  const rated = set.anchors.filter((a) => a.valoracion !== null && a.valoracion !== undefined);
  assert.ok(rated.length >= 6, `hay ${rated.length} anclas valoradas y hacen falta 6: el propietario las valora en conjunto.json`);
  for (const anchor of rated) {
    assert.ok(RATINGS.includes(anchor.valoracion), `${anchor.id}: «${anchor.valoracion}» no es una valoración`);
    assert.ok((anchor.motivo || '').trim().length >= 10, `${anchor.id}: sin su línea de motivo`);
    assert.ok(existsSync(join(DEFAULT_SET, 'anclas', anchor.id, 'pantalla.html')) && existsSync(join(DEFAULT_SET, 'anclas', anchor.id, 'brief.md')), `${anchor.id}: falta su pantalla o su brief`);
  }
});

// contract: AC-05.pre1 AC-05.post1 AC-05.post2
test('AC-05 · ninguna pantalla muestra datos personales sin declarar, y todas dicen de qué fuente salen', () => {
  for (const [group, screens] of [['limpias', set.clean], ['anclas', set.anchors]]) {
    for (const screen of screens) {
      const html = read(group, screen.id, 'pantalla.html');
      const declared = new Map((screen.datos_publicos || []).map((d) => [d.valor, d.motivo]));
      for (const value of personalData(html)) assert.ok((declared.get(value) || '').length >= 10, `${group}/${screen.id}: «${value}» sin declarar`);
      assert.ok(screen.origen.fuente.length > 10, `${group}/${screen.id}: no dice de qué fuente sale`);
      assert.doesNotMatch(html, /<script\b/i, `${group}/${screen.id}: lleva scripts`);
      assert.deepEqual(externalLoads(html), [], `${group}/${screen.id}: pide recursos a la red`);
      // Nada de la máquina que congeló la pantalla.
      assert.doesNotMatch(html, /\/Users\/|file:\/\/|localhost:\d+/, `${group}/${screen.id}: lleva rutas o direcciones locales`);
    }
  }
});

// contract: AC-06.pre1 AC-06.post1 AC-06.post2
test('AC-06 · una orden regenera las variantes y dos ejecuciones seguidas dejan el mismo resultado', () => {
  // El registro versionado es el que sale hoy de las pantallas limpias.
  const check = spawnSync(process.execPath, [script, 'build', '--check'], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);

  // En una copia del conjunto: una orden, dos veces, y los mismos bytes.
  const dir = mkdtempSync(join(tmpdir(), 'golden-aceptacion-'));
  try {
    for (const file of ['conjunto.json', 'defectos.json']) cpSync(join(DEFAULT_SET, file), join(dir, file));
    for (const screen of set.clean) {
      mkdirSync(join(dir, 'limpias', screen.id), { recursive: true });
      cpSync(join(DEFAULT_SET, 'limpias', screen.id, 'pantalla.html'), join(dir, 'limpias', screen.id, 'pantalla.html'));
    }
    const snapshot = () => {
      const out = { registro: readFileSync(join(dir, 'variantes.json'), 'utf8') };
      for (const id of readdirSync(join(dir, 'variantes')).sort()) out[id] = readFileSync(join(dir, 'variantes', id, 'pantalla.html'), 'utf8');
      return out;
    };
    const run = () => spawnSync(process.execPath, [script, 'build', '--set', dir], { encoding: 'utf8' });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    const a = snapshot();
    assert.equal(run().status, 0);
    assert.deepEqual(snapshot(), a);
    assert.equal(Object.keys(a).length - 1, registry.variantes.length);
    assert.equal(a.registro, read('variantes.json'), 'y es el registro que se versiona');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el conjunto entero cumple su propia comprobación (sin contar las anclas, que valora una persona)', () => {
  const r = checkSet(DEFAULT_SET, { minAnchors: 0 });
  assert.deepEqual(r.errores, []);
  assert.ok(r.resumen.limpias >= 12 && r.resumen.variantes >= 24 && r.resumen.tipos === 8);
});
