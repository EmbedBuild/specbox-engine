/**
 * UC-13001 (US-130): el conjunto dorado del revisor de diseño. Defectos inyectados y variantes.
 *
 * - AC-02: cada variante lleva un único defecto, con su tipo y su elemento apuntados.
 * - AC-03: el catálogo tiene los ocho tipos y cada uno tiene su inyector.
 * - AC-06: una orden regenera las variantes y dos ejecuciones seguidas dejan lo mismo.
 *
 * Lo puro se prueba siempre. El sondeo (que cada defecto se ve y dispara solo su regla) necesita
 * Playwright: se toma de SPECBOX_PLAYWRIGHT (ruta al paquete) o del proyecto, y se salta si no está.
 *
 * Ejecutar: SPECBOX_PLAYWRIGHT=<ruta>/node_modules/playwright node --test tests/design-golden/inject.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TYPES, appendRule, applyDefect, checkSelector, defectElement, replaceFigure } from '../../scripts/design-golden/lib/inject.mjs';
import { DEFAULT_SET, REQUIRED_TYPES, buildVariants, loadSet } from '../../scripts/design-golden/golden.mjs';
import { probeVariants } from '../../scripts/design-golden/lib/probe.mjs';
import { loadPlaywright, verify } from '../../.claude/skills/design-review/scripts/verify.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, 'scripts/design-golden/golden.mjs');
const clean = readFileSync(join(repoRoot, 'tests/design-golden/fixtures/limpia.html'), 'utf8');
const catalog = JSON.parse(readFileSync(join(DEFAULT_SET, 'defectos.json'), 'utf8'));
const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT o el del proyecto)' };

// Un defecto de cada tipo sobre la pantalla de prueba.
const DEFECTS = [
  { tipo: 'desbordamiento', selector: '.fila' },
  { tipo: 'contraste', selector: '.nota' },
  { tipo: 'area-pulsacion', selector: '#confirmar' },
  { tipo: 'foco-no-visible', selector: '#confirmar' },
  { tipo: 'marca-plantilla', selector: 'h1' },
  { tipo: 'desalineado', selector: '#total .importe' },
  { tipo: 'texto-cortado', selector: '.nota' },
  { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '2.400 €' },
];

/** Un conjunto pequeño en una carpeta temporal: una pantalla limpia con los defectos que se pidan. */
function makeSet(defects = DEFECTS, { assets = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'golden-set-'));
  mkdirSync(join(dir, 'limpias/pedidos'), { recursive: true });
  writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean);
  if (assets) {
    mkdirSync(join(dir, 'limpias/pedidos/recursos'));
    writeFileSync(join(dir, 'limpias/pedidos/recursos/letra.woff2'), 'fuente de prueba');
  }
  cpSync(join(DEFAULT_SET, 'defectos.json'), join(dir, 'defectos.json'));
  const manifest = {
    version: 1,
    anchos: [1440, 390],
    limpias: [{ id: 'pedidos', titulo: 'Pedidos de la semana', origen: { producto: 'Prueba', version: '1.0.0' }, defectos: defects }],
    anclas: [],
  };
  writeFileSync(join(dir, 'conjunto.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return dir;
}

const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 120000 });

/** Las líneas que cambian entre dos textos: las que sobran en `b` y las que difieren. */
function lineChanges(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  if (B.length === A.length) return { added: [], changed: B.filter((line, i) => line !== A[i]) };
  const at = B.findIndex((line, i) => line !== A[i]);
  const rest = [...B.slice(0, at), ...B.slice(at + 1)];
  return { added: [B[at]], changed: rest.filter((line, i) => line !== A[i]), index: at };
}

// ── AC-03 · el catálogo ──────────────────────────────────────────────────

test('AC-03 · el catálogo tiene los ocho tipos del criterio, con su nombre y su cambio', () => {
  const byId = new Map(catalog.defectos.map((d) => [d.id, d]));
  assert.equal(Object.keys(REQUIRED_TYPES).length, 8);
  for (const [id, nombre] of Object.entries(REQUIRED_TYPES)) {
    assert.ok(byId.has(id), `falta «${nombre}» en el catálogo`);
    assert.equal(byId.get(id).nombre, nombre);
    assert.ok(byId.get(id).cambio.length > 20, `«${id}» no explica su cambio`);
  }
});

test('AC-03 · cada tipo del catálogo tiene su inyector, y no hay inyectores sin tipo', () => {
  assert.deepEqual([...catalog.defectos.map((d) => d.id)].sort(), [...TYPES].sort());
  for (const defect of DEFECTS) assert.notEqual(applyDefect(clean, defect), clean, `«${defect.tipo}» no cambia la pantalla`);
  assert.deepEqual(DEFECTS.map((d) => d.tipo).sort(), [...TYPES].sort());
});

// ── AC-02 · un único defecto por variante ────────────────────────────────

test('AC-02 · un defecto de estilo añade una sola línea, al final de la hoja de la pantalla', () => {
  for (const defect of DEFECTS.filter((d) => d.tipo !== 'cifra-sin-fuente')) {
    const variant = applyDefect(clean, defect);
    const { added, changed, index } = lineChanges(clean, variant);
    assert.equal(added.length, 1, `«${defect.tipo}» añade ${added.length} líneas`);
    assert.equal(changed.length, 0, `«${defect.tipo}» toca además otras líneas`);
    assert.ok(added[0].includes(defect.selector), `la línea de «${defect.tipo}» no nombra su elemento`);
    assert.equal(variant.split('\n')[index + 1].trim(), '</style>', `«${defect.tipo}» no queda al final de la hoja`);
    assert.match(added[0], /^ {2}\S/, 'la regla toma el sangrado de la hoja');
  }
});

test('AC-02 · «cifra que no sale del brief» cambia una sola línea y solo esa cifra', () => {
  const variant = applyDefect(clean, { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '2.400 €' });
  const { added, changed } = lineChanges(clean, variant);
  assert.equal(added.length, 0);
  assert.equal(changed.length, 1);
  assert.ok(changed[0].includes('2.400 €') && !variant.includes('2.100 €'));
  assert.equal(variant.replace('2.400 €', '2.100 €'), clean);
});

test('AC-02 · la variante no lleva ninguna marca que diga qué defecto tiene', () => {
  for (const defect of DEFECTS) {
    const added = applyDefect(clean, defect).split('\n').filter((line) => !clean.split('\n').includes(line)).join('\n');
    assert.doesNotMatch(added, /defecto|inyect|golden|dorado|variante|data-|<!--|\/\*/i, `«${defect.tipo}» deja una marca`);
    assert.ok(!added.includes(defect.tipo), `«${defect.tipo}» escribe su nombre en la pantalla`);
  }
});

test('AC-02 · un defecto mal definido se rechaza en vez de dar una variante sin defecto', () => {
  const bad = (defect, re) => assert.throws(() => applyDefect(clean, defect), (e) => e.code === 'INVALID_DEFECT' && re.test(e.message));
  bad({ tipo: 'sombra-rara', selector: 'h1' }, /desconocido/);
  bad({ tipo: 'contraste' }, /selector/);
  bad({ tipo: 'contraste', selector: 'h1, .nota' }, /uno solo/);
  bad({ tipo: 'contraste', selector: 'h1 { color: red } .x' }, /no válido/);
  bad({ tipo: 'contraste', selector: '.nota', color: 'gris' }, /color/);
  bad({ tipo: 'desbordamiento', selector: '.fila', ancho: -4 }, /píxeles/);
  bad({ tipo: 'cifra-sin-fuente', desde: '9.999 €', hasta: '1 €' }, /aparece 0 veces/);
  bad({ tipo: 'cifra-sin-fuente', desde: '860 €', hasta: '900 €', veces: 2 }, /aparece 1 vez en la pantalla: se esperaban 2/);
  bad({ tipo: 'cifra-sin-fuente', desde: '860 €', hasta: '900 €', veces: 0 }, /entero de 1 a 4/);
  bad({ tipo: 'cifra-sin-fuente', desde: '€', hasta: '$' }, /aparece 3 veces/);
  bad({ tipo: 'cifra-sin-fuente', desde: '860 €', hasta: '860 €' }, /iguales/);
  assert.throws(() => applyDefect('<p>sin cabecera</p>', { tipo: 'contraste', selector: 'p' }), /<\/head>/);
  assert.throws(() => checkSelector('a\n{}'), /no válido/);
});

test('AC-02 · una pantalla sin hoja de estilos recibe una, y el texto con «$» se respeta', () => {
  const bare = '<!doctype html><html><head><title>x</title></head><body><p class="a">1 €</p></body></html>';
  assert.match(appendRule(bare, 'p { color: red; }'), /<style>\np \{ color: red; \}\n<\/style>\n<\/head>/);
  assert.equal(replaceFigure(bare, { desde: '1 €', hasta: '$& y $1' }), bare.replace('1 €', () => '$& y $1'));
  assert.equal(defectElement({ tipo: 'cifra-sin-fuente', desde: '1 €', hasta: '2 €' }), '«1 €» → «2 €»');
  // Una pantalla con sus dos disposiciones lleva la cifra dos veces: se cambian las dos.
  assert.equal(replaceFigure('<p>7 h</p><p>7 h</p>', { desde: '7 h', hasta: '9 h', veces: 2 }), '<p>9 h</p><p>9 h</p>');
  assert.equal(defectElement({ tipo: 'contraste', selector: ' .nota ' }), '.nota');
});

test('AC-02 · «texto cortado» corta a lo alto o, con «ancho», a lo ancho en una línea', () => {
  assert.match(applyDefect(clean, { tipo: 'texto-cortado', selector: '.nota' }), /\.nota \{ max-height: 12px !important; overflow: hidden !important; \}/);
  assert.match(applyDefect(clean, { tipo: 'texto-cortado', selector: '.nota', ancho: 180 }), /\.nota \{ max-width: 180px !important; white-space: nowrap !important; overflow: hidden !important; \}/);
});

// ── AC-02 y AC-06 · la orden que genera las variantes ────────────────────

test('AC-02 · build deja una variante por defecto y apunta su tipo, su nombre y su elemento', () => {
  const dir = makeSet(DEFECTS, { assets: true });
  try {
    const result = buildVariants(dir);
    assert.equal(result.total, DEFECTS.length);
    const registry = JSON.parse(readFileSync(join(dir, 'variantes.json'), 'utf8'));
    assert.equal(registry.variantes.length, DEFECTS.length);
    for (const [i, variant] of registry.variantes.entries()) {
      const defect = DEFECTS[i];
      assert.equal(variant.id, `pedidos--${defect.tipo}`);
      assert.equal(variant.limpia, 'pedidos');
      assert.equal(variant.tipo, defect.tipo);
      assert.equal(variant.nombre, REQUIRED_TYPES[defect.tipo]);
      assert.equal(variant.elemento, defect.selector || '«2.100 €» → «2.400 €»');
      const file = join(dir, variant.fichero);
      assert.equal(readFileSync(file, 'utf8'), applyDefect(clean, defect));
      assert.match(variant.sha256, /^[0-9a-f]{64}$/);
      assert.equal(variant.bytes, readFileSync(file).length);
      // La carpeta de la variante se puede copiar sola: lleva los recursos de su pantalla limpia.
      assert.equal(readFileSync(join(dir, 'variantes', variant.id, 'recursos/letra.woff2'), 'utf8'), 'fuente de prueba');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02 · dos defectos del mismo tipo en una pantalla, o un defecto que no encaja, paran build', () => {
  const twice = makeSet([{ tipo: 'contraste', selector: '.nota' }, { tipo: 'contraste', selector: 'h1' }]);
  const missing = makeSet([{ tipo: 'cifra-sin-fuente', desde: '7.777 €', hasta: '1 €' }]);
  try {
    assert.throws(() => buildVariants(twice), /repite el defecto «contraste»/);
    assert.throws(() => buildVariants(missing), /pedidos · cifra-sin-fuente: «7\.777 €» aparece 0 veces/);
    assert.ok(!existsSync(join(missing, 'variantes.json')), 'un build que falla no deja registro');
  } finally {
    rmSync(twice, { recursive: true, force: true });
    rmSync(missing, { recursive: true, force: true });
  }
});

test('AC-06 · una orden regenera las variantes y dos ejecuciones seguidas dejan lo mismo', () => {
  const dir = makeSet();
  const snapshot = () => {
    const out = { 'variantes.json': readFileSync(join(dir, 'variantes.json'), 'utf8') };
    for (const id of readdirSync(join(dir, 'variantes')).sort()) out[id] = readFileSync(join(dir, 'variantes', id, 'pantalla.html'), 'utf8');
    return out;
  };
  try {
    const first = run('build', '--set', dir);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /8 variantes generadas/);
    const a = snapshot();
    assert.equal(Object.keys(a).length, DEFECTS.length + 1);

    // Si alguien toca una variante a mano, la orden la deja otra vez como sale de su pantalla limpia.
    writeFileSync(join(dir, 'variantes/pedidos--contraste/pantalla.html'), 'tocada a mano');
    writeFileSync(join(dir, 'variantes/sobra.txt'), 'resto de otra ejecución');
    const second = run('build', '--set', dir);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(snapshot(), a);
    assert.ok(!existsSync(join(dir, 'variantes/sobra.txt')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-06 · build --check dice si el registro está al día, sin escribir nada', () => {
  const dir = makeSet();
  try {
    const before = run('build', '--check', '--set', dir);
    assert.equal(before.status, 1);
    assert.ok(!existsSync(join(dir, 'variantes.json')) && !existsSync(join(dir, 'variantes')), '--check no escribe');
    assert.equal(run('build', '--set', dir).status, 0);
    const fresh = run('build', '--check', '--set', dir);
    assert.equal(fresh.status, 0, fresh.stdout);
    assert.match(fresh.stdout, /variantes al día: 8/);

    // Cambia la pantalla limpia: el registro versionado ya no coincide.
    writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean.replace('Horno Almenara', 'Horno Almenara S. L.'));
    const stale = run('build', '--check', '--set', dir);
    assert.equal(stale.status, 1);
    assert.match(stale.stdout, /no coincide/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('la orden dice cómo se usa cuando no entiende lo que se le pide', () => {
  const r = run('pintar');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Uso: node scripts\/design-golden\/golden\.mjs/);
  const missing = run('build', '--set', join(tmpdir(), 'no-existe-golden'));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /No existe/);
});

// ── Con navegador: cada defecto existe de verdad ─────────────────────────

test('la pantalla de prueba está limpia: las reglas medidas no dan ningún hallazgo', needsPlaywright, async () => {
  const dir = makeSet();
  try {
    const report = await verify({ target: join(dir, 'limpias/pedidos/pantalla.html'), out: join(dir, 'tmp'), playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(report.hallazgos, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-02 · cada defecto se ve en la pantalla y dispara solo la regla que su tipo espera', needsPlaywright, async () => {
  const dir = makeSet();
  try {
    buildVariants(dir);
    const set = loadSet(dir);
    const registry = JSON.parse(readFileSync(join(dir, 'variantes.json'), 'utf8'));
    const probed = await probeVariants(set, registry, { playwright: process.env.SPECBOX_PLAYWRIGHT });
    const expected = new Map(catalog.defectos.map((d) => [d.id, d.regla_esperada]));
    assert.equal(Object.keys(probed).length, DEFECTS.length);
    for (const variant of registry.variantes) {
      const p = probed[variant.id];
      assert.equal(p.sha256, variant.sha256);
      assert.ok(p.visible.length > 0, `«${variant.tipo}» no cambia la pantalla`);
      const rule = expected.get(variant.tipo);
      assert.deepEqual(Object.keys(p.reglas_nuevas), rule ? [rule] : [], `«${variant.tipo}» dispara ${JSON.stringify(p.reglas_nuevas)}`);
    }
    // Lo que solo se ve en móvil no se da por visto en escritorio.
    assert.deepEqual(probed['pedidos--desbordamiento'].visible, [390]);
    assert.equal(probed['pedidos--foco-no-visible'].elementos_con_foco, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
