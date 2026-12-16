/**
 * UC-9101 (US-91): /design-review verify mide la pantalla y aplica reglas deterministas.
 *
 * - AC-01: capturas a 1440 y 390 y desbordamiento con los elementos que sobresalen.
 * - AC-02: cada regla (degradado, borde lateral, eyebrow, transition all, emoji, contraste y área de
 *   pulsación) con su ubicación.
 * - AC-04: sin dependencias nuevas: usa el Playwright del proyecto y, si no lo hay, lo dice y sale.
 *
 * Las funciones puras se prueban siempre. La integración necesita Playwright: se toma de
 * SPECBOX_PLAYWRIGHT (ruta al paquete) o del proyecto, y se salta si no está.
 *
 * Ejecutar: SPECBOX_PLAYWRIGHT=<ruta>/node_modules/playwright node --test tests/design-review/verify.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AXE_UNMEASURED,
  axeWidths,
  contrastRatio,
  DEFAULT_WIDTHS,
  loadAxe,
  mergeAxe,
  findSourceLine,
  findingsByWidth,
  hasEmoji,
  loadPlaywright,
  numbersIn,
  numbersWithoutSource,
  hasNew,
  verify,
  worstCaseWidths,
  zoomOnly,
} from '../../.claude/skills/design-review/scripts/verify.mjs';
import { fullChecklist } from '../../.claude/skills/design-review/scripts/checklist.mjs';
import { computeMeasuredVerdict } from '../../.claude/skills/design-review/scripts/verdict.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, '.claude/skills/design-review/scripts/verify.mjs');
const fixtures = join(repoRoot, 'tests/design-review/fixtures');
const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT o el del proyecto)' };
// UC-13403: axe-core de SPECBOX_AXE (ruta a axe.min.js o a la carpeta del paquete) o del proyecto.
const axeTool = loadAxe(process.env.SPECBOX_AXE);
const needsAxe = { skip: pw && axeTool ? false : 'sin Playwright o sin axe-core (SPECBOX_AXE)' };

// ── Funciones puras ──────────────────────────────────────────────────────

test('contraste WCAG: negro sobre blanco 21:1, gris claro por debajo de 4,5', () => {
  assert.equal(Math.round(contrastRatio([0, 0, 0], [255, 255, 255])), 21);
  assert.ok(contrastRatio([187, 187, 187], [255, 255, 255]) < 4.5);
  assert.ok(contrastRatio([89, 97, 106], [255, 255, 255]) >= 4.5);
});

test('emoji: pictogramas sí, signos de marca y texto no', () => {
  assert.ok(hasEmoji('🚀'));
  assert.ok(hasEmoji('Lanzar ✨'));
  assert.ok(!hasEmoji('© SpecBox ™'));
  assert.ok(!hasEmoji('Reforma cocina → 4.800 €'));
});

test('ubicación: un hallazgo se lleva a su línea por id, clase o texto', () => {
  const lines = ['<main>', '  <div id="resumen">', '  <p class="tenue nota">Hola</p>', '  <span>Texto largo único</span>'];
  assert.equal(findSourceLine(lines, { tag: 'div', id: 'resumen' }), 2);
  assert.equal(findSourceLine(lines, { tag: 'p', className: 'tenue nota' }), 3);
  assert.equal(findSourceLine(lines, { tag: 'span', className: '', text: 'Texto largo único' }), 4);
  assert.equal(findSourceLine(lines, { tag: 'b', className: 'otra' }), null);
  // El <title> repite el texto del enlace: la línea es la del cuerpo.
  const page = ['<title>ESBK 2026</title>', '<style>.crumb a{}</style>', '<body>', '<nav>', '  <li><a href="#">ESBK 2026</a></li>'];
  assert.equal(findSourceLine(page, { tag: 'a', className: '', text: 'ESBK 2026' }), 5);
});

test('cifras: se normalizan los separadores y se detectan las nuevas sin fuente', () => {
  assert.deepEqual(numbersIn('4.800 € · 81 % · 9 min'), ['4800€', '81%', '9']);
  const antes = numbersIn('Tres propuestas: 4.800 €');
  const despues = numbersIn('Tres propuestas: 4.800 € · 12 participantes · 81 %');
  assert.deepEqual(numbersWithoutSource(antes, despues, 'El brief dice que la tasa es del 81 %'), ['12']);
});

test('UC-16802 AC-05: una fecha ISO de las fuentes vale para el día sin cero de la pantalla', () => {
  const pantalla = numbersIn('Semana del 9 nov · 7 criterios · 0,5 puntos');
  assert.deepEqual(numbersWithoutSource([], pantalla, '2026-11-09: 0 · media 0,5'), ['7']);
});

// UC-13401 · funciones puras de los anchos y el zoom.
test('UC-13401 AC-01: los hallazgos se cuentan por regla en cada ancho, también los vistos en varios', () => {
  const por = findingsByWidth([
    { regla: 'contraste', ancho: 1440, anchos: [1440, 390] },
    { regla: 'desbordamiento', ancho: 320 },
  ], DEFAULT_WIDTHS);
  assert.deepEqual(Object.keys(por).map(Number).sort((a, b) => a - b), [320, 390, 768, 1024, 1440]);
  assert.equal(por[1440].contraste, 1);
  assert.equal(por[390].contraste, 1);
  assert.equal(por[768].contraste, 0);
  assert.equal(por[320].desbordamiento, 1);
});

test('UC-13401 AC-03: del zoom solo cuenta lo que sin zoom no estaba', () => {
  const base = { desborda: false, cortados: [{ selector: 'p.ya' }] };
  const z = zoomOnly(base, { desborda: true, scrollWidth: 932, viewport: 720, cortados: [{ selector: 'p.ya' }, { selector: 'p.nuevo' }] });
  assert.equal(z.desbordamiento, true);
  assert.deepEqual(z.texto_cortado.map((c) => c.selector), ['p.nuevo']);
  assert.equal(zoomOnly({ desborda: true }, { desborda: true }).desbordamiento, false);
});

// ── Integración ──────────────────────────────────────────────────────────

test('UC-13401 AC-01 y AC-02: cinco anchos por defecto y un desbordamiento que solo aparece a 320 px', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'desborde-320.html'), out, name: 'd320', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(r.anchos_usados, [1440, 1024, 768, 390, 320]);
    for (const w of [1440, 1024, 768, 390, 320]) assert.ok(existsSync(join(out, `d320-${w}.png`)), `captura a ${w}`);
    assert.deepEqual(Object.fromEntries(Object.entries(r.anchos).map(([w, m]) => [w, m.desborda])),
      { 320: true, 390: false, 768: false, 1024: false, 1440: false });
    const desb = r.hallazgos.filter((f) => f.regla === 'desbordamiento');
    assert.deepEqual(desb.map((f) => f.ancho), [320]);
    assert.equal(r.resumen.por_ancho[320].desbordamiento, 1);
    assert.equal(r.resumen.por_ancho[390].desbordamiento, 0);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13401 AC-03: con zoom al 200 % a 1440 px, lo que solo entonces desborda o se corta va aparte', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'zoom.html'), out, name: 'zoom', widths: [1440], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(r.anchos[1440].desborda, false, 'sin zoom cabe');
    assert.deepEqual(r.anchos[1440].cortados, [], 'sin zoom no se corta');
    assert.equal(r.zoom.porcentaje, 200);
    assert.equal(r.zoom.ancho, 1440);
    assert.equal(r.zoom.viewport, 720);
    assert.equal(r.zoom.desbordamiento, true);
    assert.ok(r.zoom.texto_cortado.some((c) => c.selector.includes('p.titular')));
    assert.ok(existsSync(join(out, r.zoom.captura)));
    assert.ok(!r.hallazgos.some((f) => f.regla === 'desbordamiento'), 'el zoom no entra en los hallazgos');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13402: el peor caso se mide al ancho mayor y al más estrecho', () => {
  assert.deepEqual(worstCaseWidths([1440, 1024, 768, 390, 320]), [1440, 320]);
  assert.deepEqual(worstCaseWidths([390, 1440]), [1440, 390], 'el mayor aunque no vaya primero (aviso del evaluador)');
  assert.deepEqual(worstCaseWidths([390]), [390]);
  assert.equal(hasNew({ desbordamiento: false, sobresalen: [], texto_cortado: [] }), false);
  assert.equal(hasNew({ desbordamiento: false, sobresalen: [], texto_cortado: [{ selector: 'p' }] }), true);
});

test('UC-13402 AC-01 y AC-02: textos al doble y listas por tres, con lo que solo entonces falla aparte', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'peor-caso.html'), out, name: 'peor', playwright: process.env.SPECBOX_PLAYWRIGHT });
    // Tal cual, la pantalla está bien.
    assert.deepEqual(r.hallazgos.filter((f) => f.regla === 'desbordamiento'), []);
    assert.deepEqual(r.anchos[320].cortados, []);
    assert.deepEqual(r.peor_caso.anchos, [1440, 320]);
    // AC-01: con los textos al doble la etiqueta se corta, en los dos anchos.
    for (const w of [1440, 320]) {
      assert.ok(r.peor_caso.textos[w].tocados >= 4, `textos tocados a ${w}`);
      assert.ok(r.peor_caso.textos[w].texto_cortado.some((c) => c.selector.includes('span.etiqueta')), `etiqueta cortada a ${w}`);
    }
    // AC-02: con las listas por tres, la fila de nueve pastillas desborda a 320 y no a 1440.
    assert.equal(r.peor_caso.listas[320].tocados, 1);
    assert.equal(r.peor_caso.listas[320].desbordamiento, true);
    assert.ok(r.peor_caso.listas[320].sobresalen.some((s) => s.selector.includes('li')));
    assert.equal(r.peor_caso.listas[1440].desbordamiento, false);
    assert.deepEqual(r.resumen.peor_caso, { textos: [320, 1440], listas: [320] });
    // AC-03: es un aviso aparte; los hallazgos de las reglas no cambian.
    assert.ok(!r.hallazgos.some((f) => f.regla === 'desbordamiento'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// UC-13403 · accesibilidad con la herramienta del proyecto.
test('UC-13403: la herramienta se mide a 1440 y 390, y sus fallos se unen por regla con sus anchos', () => {
  assert.deepEqual(axeWidths([1440, 1024, 768, 390, 320]), [1440, 390]);
  assert.deepEqual(axeWidths([1280, 360]), [1280, 360]);
  const m = mergeAxe({
    1440: [{ regla: 'image-alt', impacto: 'critical', ayuda: 'Images must have alternative text', elementos: ['img.foto'] }],
    390: [{ regla: 'image-alt', impacto: 'critical', ayuda: 'Images must have alternative text', elementos: ['img.foto', 'img.otra'] }],
  });
  assert.equal(m.length, 1);
  assert.deepEqual(m[0].anchos.sort((a, b) => a - b), [390, 1440]);
  assert.deepEqual(m[0].elementos, ['img.foto', 'img.otra']);
});

test('UC-13403 AC-01: axe-core se encuentra en el proyecto, con npm (en la raíz) y con pnpm (dentro de @axe-core/playwright)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'axe-'));
  const pkg = (dir, json, files = {}) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify(json));
    for (const [f, c] of Object.entries(files)) writeFileSync(join(dir, f), c);
  };
  try {
    // npm: axe-core en la raíz de node_modules.
    const npm = join(tmp, 'npm');
    pkg(npm, { name: 'app' });
    pkg(join(npm, 'node_modules/axe-core'), { name: 'axe-core', version: '9.1.0' }, { 'axe.min.js': '/* axe */' });
    // En macOS /var es un enlace a /private/var: se compara el final de la ruta.
    const enRaiz = loadAxe(undefined, npm);
    assert.ok(enRaiz.path.endsWith('/npm/node_modules/axe-core/axe.min.js'), enRaiz.path);
    assert.equal(enRaiz.version, '9.1.0');
    // pnpm: solo @axe-core/playwright en la raíz, con un exports que solo publica «.», y axe-core dentro.
    const pnpm = join(tmp, 'pnpm');
    pkg(pnpm, { name: 'app' });
    const play = join(pnpm, 'node_modules/@axe-core/playwright');
    pkg(play, { name: '@axe-core/playwright', version: '4.13.0', exports: { '.': './index.js' } }, { 'index.js': 'module.exports = {};' });
    pkg(join(play, 'node_modules/axe-core'), { name: 'axe-core', version: '4.13.0' }, { 'axe.min.js': '/* axe */' });
    const found = loadAxe(undefined, pnpm);
    assert.ok(found, 'con pnpm también se encuentra');
    assert.equal(found.version, '4.13.0');
    // Sin nada en el proyecto, null; una ruta dada que no existe no busca en otro sitio.
    const vacio = join(tmp, 'vacio');
    pkg(vacio, { name: 'app' });
    assert.equal(loadAxe(undefined, vacio), null);
    assert.equal(loadAxe(join(tmp, 'no-existe'), npm), null);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('UC-13403 AC-01: una página con CSP que bloquea los scripts se mide igual, sin abrirla con bypassCSP', needsAxe, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const csp = readFileSync(join(fixtures, 'accesibilidad.html'), 'utf8')
      .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`);
    const target = join(out, 'csp.html');
    writeFileSync(target, csp);
    const r = await verify({ target, out, name: 'csp', axe: axeTool.path, widths: [1440, 390], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(r.accesibilidad.medida, true, r.accesibilidad.motivo);
    assert.ok(r.accesibilidad.fallos.some((f) => f.regla === 'image-alt'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13403 AC-03: una ruta de --axe que no existe deja «accesibilidad sin medir» con el motivo', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'limpia.html'), out, name: 'ruta', axe: join(out, 'no-existe'), widths: [1440], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(r.accesibilidad.medida, false);
    assert.match(r.accesibilidad.motivo, /^accesibilidad sin medir: no está axe-core en /);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13403 AC-01: con axe-core, cada fallo a 1440 y 390 con su regla, su impacto y sus elementos', needsAxe, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'accesibilidad.html'), out, name: 'a11y', axe: axeTool.path, playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(r.accesibilidad.medida, true);
    assert.match(r.accesibilidad.herramienta, /^axe-core \d/);
    assert.deepEqual(r.accesibilidad.anchos, [1440, 390]);
    const of = (id) => r.accesibilidad.fallos.find((f) => f.regla === id);
    for (const [id, sel] of [['image-alt', 'img'], ['button-name', 'button'], ['label', 'input']]) {
      assert.ok(of(id), `falta ${id}`);
      assert.equal(of(id).impacto, 'critical');
      assert.ok(of(id).elementos.some((e) => e.includes(sel)), `${id} sin su elemento`);
      assert.deepEqual([...of(id).anchos].sort((a, b) => a - b), [390, 1440]);
    }
    assert.ok(of('region'), 'el fallo moderado va al informe');
    assert.equal(r.resumen.accesibilidad.critical >= 3, true);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13403 AC-02: los fallos graves y críticos entran en los hallazgos medidos; los moderados no', needsAxe, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'accesibilidad.html'), out, name: 'a11y', axe: axeTool.path, playwright: process.env.SPECBOX_PLAYWRIGHT });
    const a11y = r.hallazgos.filter((f) => f.regla === 'accesibilidad');
    for (const id of ['image-alt', 'button-name', 'label']) assert.ok(a11y.some((f) => f.detalle.startsWith(`${id} (critical)`)), `${id} en los hallazgos`);
    assert.ok(!a11y.some((f) => f.detalle.startsWith('region')), 'un fallo moderado no es un hallazgo');
    assert.equal(r.resumen.por_regla.accesibilidad, a11y.length);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13403 AC-03: sin axe-core, «accesibilidad sin medir» y la verificación termina igual', needsPlaywright, () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    // Ausencia real: se lanza desde una carpeta sin node_modules y sin --axe ni --no-axe.
    const res = spawnSync(process.execPath, [script, join(fixtures, 'limpia.html'), '--out', out, '--name', 'sin',
      '--playwright', process.env.SPECBOX_PLAYWRIGHT || ''], { encoding: 'utf8', cwd: out });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /accesibilidad sin medir/);
    const r = JSON.parse(readFileSync(join(out, 'sin-verify.json'), 'utf8'));
    assert.deepEqual(r.accesibilidad, { medida: false, motivo: AXE_UNMEASURED });
    assert.equal(r.resumen.accesibilidad, 'sin medir');
    assert.deepEqual(r.hallazgos, []);
    assert.equal(Object.keys(r.anchos).length, 5);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// UC-13404 · capturas tras interactuar.
test('UC-13404 AC-01 y AC-03: una captura tras cada interacción con sus reglas, y la que no encuentra su elemento, sin captura', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const brief = join(out, 'brief.md');
    writeFileSync(brief, [
      '# Brief: menú', '', '## Interacciones', '',
      '| Interacción | Acción | Elemento |', '|---|---|---|',
      '| Abrir el menú | clic | `button.abrir` |',
      '| Foco en el buscador | foco | `input.buscar` |',
      '| Abrir la ayuda | clic | `button.ayuda` |', '',
    ].join('\n'));
    const res = spawnSync(process.execPath, [script, join(fixtures, 'interacciones.html'), '--out', out, '--name', 'menu',
      '--widths', '1440,390', '--brief', brief, '--no-axe', '--playwright', process.env.SPECBOX_PLAYWRIGHT || ''], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const r = JSON.parse(readFileSync(join(out, 'menu-verify.json'), 'utf8'));
    // En reposo no desborda.
    assert.equal(r.anchos[390].desborda, false);
    const [menu, foco, ayuda] = r.interacciones;
    // AC-01: captura a 1440 y 390 tras abrir el menú, y su desbordamiento a 390 es un hallazgo de esa interacción.
    assert.equal(menu.encontrada, true);
    assert.deepEqual(menu.capturas, { 1440: 'menu-1440-i01.png', 390: 'menu-390-i01.png' });
    for (const f of Object.values(menu.capturas)) assert.ok(existsSync(join(out, f)), f);
    const desb = r.hallazgos.filter((f) => f.regla === 'desbordamiento');
    assert.deepEqual(desb.map((f) => [f.interaccion, f.ancho]), [['I-01', 390]]);
    assert.equal(menu.hallazgos_nuevos, 1);
    assert.equal(foco.encontrada, true);
    assert.equal(Object.keys(foco.capturas).length, 2);
    // AC-03: el elemento no está: «interacción no encontrada», sin captura.
    assert.equal(ayuda.encontrada, false);
    assert.equal(ayuda.motivo, 'interacción no encontrada');
    assert.deepEqual(ayuda.capturas, {});
    assert.ok(!existsSync(join(out, 'menu-1440-i03.png')));
    assert.match(res.stdout, /interacción I-03 «Abrir la ayuda» \(clic en button\.ayuda\): interacción no encontrada/);
    // Con --no-axe el motivo lo dice (aviso del evaluador de UC-13403).
    assert.equal(r.accesibilidad.motivo, 'accesibilidad sin medir: se pidió --no-axe');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// Evaluador de UC-13404: un elemento que solo se ve en un ancho se mide donde se ve.
test('UC-13404 AC-01 y AC-03: el elemento que solo se ve en un ancho se mide ahí, y el que lleva a otra página no se mide', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({
      target: join(fixtures, 'interacciones-anchos.html'), out, name: 'r', widths: [1440, 390], axe: false,
      playwright: process.env.SPECBOX_PLAYWRIGHT,
      interactions: [
        { id: 'I-01', nombre: 'Abrir el menú', accion: 'clic', selector: 'button.hamburguesa' },
        { id: 'I-02', nombre: 'Ver el detalle', accion: 'clic', selector: 'button.escritorio' },
        { id: 'I-03', nombre: 'Ir a otra página', accion: 'clic', selector: 'a.otra' },
      ],
    });
    const [menu, detalle, enlace] = r.interacciones;
    // El menú de móvil: captura a 390, y a 1440 no está.
    assert.equal(menu.encontrada, true);
    assert.deepEqual(menu.capturas, { 390: 'r-390-i01.png' });
    assert.deepEqual(menu.sin_medir, { 1440: 'interacción no encontrada' });
    assert.ok(!existsSync(join(out, 'r-1440-i01.png')));
    // El botón de escritorio: captura a 1440 y su hallazgo, marcado con la interacción; a 390 no está.
    assert.equal(detalle.encontrada, true);
    assert.deepEqual(detalle.capturas, { 1440: 'r-1440-i02.png' });
    assert.deepEqual(detalle.sin_medir, { 390: 'interacción no encontrada' });
    const delDetalle = r.hallazgos.filter((f) => f.interaccion === 'I-02');
    assert.equal(delDetalle.length, detalle.hallazgos_nuevos);
    assert.ok(delDetalle.some((f) => f.regla === 'contraste' && f.ancho === 1440), JSON.stringify(delDetalle));
    // El enlace lleva a otra página: no se mide ni se captura la de destino.
    assert.equal(enlace.encontrada, false);
    assert.equal(enlace.motivo, 'la interacción lleva a otra página');
    assert.deepEqual(enlace.capturas, {});
    assert.equal(r.hallazgos.filter((f) => f.interaccion === 'I-03').length, 0);
    assert.ok(!existsSync(join(out, 'r-1440-i03.png')) && !existsSync(join(out, 'r-390-i03.png')));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13404 AC-02: el encargo del revisor le pasa las capturas de cada interacción', () => {
  const brief = readFileSync(join(repoRoot, '.claude/skills/design-review/reference/reviewer-brief.md'), 'utf8');
  const encargo = /<!-- encargo:inicio -->([\s\S]*?)<!-- encargo:fin -->/.exec(brief)[1];
  assert.match(encargo, /\{capturas_interaccion\}/);
  assert.match(encargo, /I-xx/);
});

test('UC-13401 (aviso del evaluador): con un primer ancho estrecho el zoom va al ancho mayor, y sin ninguno de 768 se dice', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'zoom.html'), out, name: 'z', widths: [390, 1440], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(r.zoom.ancho, 1440);
    assert.equal(r.zoom.desbordamiento, true);
    const solo = await verify({ target: join(fixtures, 'limpia.html'), out, name: 's', widths: [390], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.match(solo.zoom.omitido, /768/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('UC-13401 AC-04: --widths sustituye los cinco anchos y el informe registra los usados', needsPlaywright, () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const res = spawnSync(process.execPath, [script, join(fixtures, 'limpia.html'), '--out', out, '--name', 'dos',
      '--widths', '1440,390', '--playwright', process.env.SPECBOX_PLAYWRIGHT || ''], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const r = JSON.parse(readFileSync(join(out, 'dos-verify.json'), 'utf8'));
    assert.deepEqual(r.anchos_usados, [1440, 390]);
    assert.deepEqual(Object.keys(r.anchos).map(Number).sort((a, b) => a - b), [390, 1440]);
    assert.deepEqual(Object.keys(r.resumen.por_ancho).map(Number).sort((a, b) => a - b), [390, 1440]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('pantalla con tells: cada regla aparece con su ubicación y el desbordamiento con quién sobresale', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const source = join(fixtures, 'tells.html');
    const r = await verify({ target: source, out, name: 'tells', playwright: process.env.SPECBOX_PLAYWRIGHT });
    const lines = readFileSync(source, 'utf8').split('\n');
    const lineOf = (needle) => lines.findIndex((l) => l.includes(needle)) + 1;

    // AC-01
    assert.ok(existsSync(join(out, 'tells-1440.png')) && existsSync(join(out, 'tells-390.png')));
    assert.ok(existsSync(join(out, 'tells-verify.json')));
    assert.equal(r.anchos[1440].desborda, false);
    assert.equal(r.anchos[390].desborda, true);
    assert.ok(r.anchos[390].sobresalen.some((s) => s.selector.includes('div.ancha')));

    // AC-02
    const of = (regla) => r.hallazgos.filter((f) => f.regla === regla);
    assert.equal(of('texto-degradado')[0].linea, lineOf('class="degradado"'));
    assert.equal(of('borde-lateral')[0].linea, lineOf('class="aviso"'));
    assert.equal(of('eyebrow')[0].linea, lineOf('class="antetitulo"'));
    assert.equal(of('transition-all')[0].linea, lineOf('class="boton"'));
    assert.equal(of('emoji-icono')[0].linea, lineOf('class="icono"'));
    assert.ok(of('contraste').some((f) => f.linea === lineOf('class="tenue"') && /:1/.test(f.detalle)));
    const tap = of('area-pulsacion');
    assert.ok(tap.some((f) => f.linea === lineOf('class="peque"') && f.ancho === 390));
    assert.ok(!tap.some((f) => f.selector.includes('boton')), 'un botón de 44 px no es un hallazgo');

    // UC-9102 AC-01: el pulido medible va en las mismas reglas, con su ubicación.
    assert.ok(of('cifras-tabulares').some((f) => f.linea === lineOf('1.250 €')), 'importes de una tabla sin tabular-nums');
    assert.ok(of('movimiento-reducido').some((f) => f.linea === lineOf('class="cargando"') && /en bucle/.test(f.detalle)));
    const estados = of('estados-controles').map((f) => f.detalle).join(' | ');
    for (const estado of [':active', ':focus-visible', ':disabled']) assert.match(estados, new RegExp(estado));
    for (const f of r.hallazgos) assert.ok(f.selector, `${f.regla} sin selector`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('pantalla limpia: sin hallazgos ni desbordamiento', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const r = await verify({ target: join(fixtures, 'limpia.html'), out, name: 'limpia', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(r.hallazgos, []);
    assert.equal(Object.values(r.resumen.desborda).length, 5);
    assert.ok(Object.values(r.resumen.desborda).every((d) => d === false));
    assert.ok(r.duracion_ms < 180000, 'menos de 3 minutos por pantalla');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('táctil: un botón que crece con pointer: coarse se mide como en el móvil, no después de la captura', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    // El botón mide 36 px con ratón y 44 px en táctil. Tras una captura de página completa el
    // navegador deja de emular el táctil: si la regla midiera después, lo daría por pequeño.
    const html = readFileSync(join(fixtures, 'limpia.html'), 'utf8')
      .replace('.boton { min-height: 44px;', '.boton { min-height: 36px;')
      .replace('</style>', '  @media (pointer: coarse) { .boton { min-height: 44px; } }\n</style>');
    assert.match(html, /min-height: 36px[\s\S]*pointer: coarse/);
    const target = join(out, 'tactil.html');
    writeFileSync(target, html);
    const r = await verify({ target, out, name: 'tactil', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(r.hallazgos.filter((f) => f.regla === 'area-pulsacion'), []);
    // Y sin esa regla de táctil, el mismo botón sí se da por pequeño.
    writeFileSync(target, html.replace(/ {2}@media \(pointer: coarse\)[^\n]*\n/, ''));
    const small = await verify({ target, out, name: 'tactil', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.equal(small.hallazgos.filter((f) => f.regla === 'area-pulsacion').length, 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('pantalla quieta: espera a que acabe la animación de entrada antes de medir', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    // .nota empieza invisible y aparece a los 1,4 s: medida antes, no existiría.
    const r = await verify({ target: join(fixtures, 'animada.html'), out, name: 'animada', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.ok(r.hallazgos.some((f) => f.regla === 'borde-lateral' && f.selector.includes('nota')));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('por URL, como lo llama /implement con la app servida: mide y captura en JPEG', needsPlaywright, async () => {
  const html = readFileSync(join(fixtures, 'tells.html'));
  const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const url = `http://127.0.0.1:${server.address().port}/propuestas`;
    const r = await verify({ target: url, out, name: 'propuestas', format: 'jpeg', playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(r.capturas, Object.fromEntries([1440, 1024, 768, 390, 320].map((w) => [w, `propuestas-${w}.jpg`])));
    assert.equal(r.zoom.captura, 'propuestas-1440-zoom200.jpg');
    assert.ok(existsSync(join(out, 'propuestas-390.jpg')));
    assert.equal(r.anchos[390].desborda, true);
    assert.ok(r.hallazgos.some((f) => f.regla === 'contraste'));
    assert.ok(r.hallazgos.every((f) => f.linea === undefined), 'sin fichero no hay línea');
  } finally {
    server.close();
    rmSync(out, { recursive: true, force: true });
  }
});

test('dato-sin-fuente: tras una corrección, las cifras nuevas que no están en las fuentes', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    const previous = join(out, 'antes-verify.json');
    writeFileSync(previous, JSON.stringify({ numeros: numbersIn('Propuestas pendientes 4.800 € 2.150 €') }));
    const brief = join(out, 'pantalla.brief.md');
    writeFileSync(brief, '# Brief\n\n- Ingresos del mes: 12.400 €\n');
    const r = await verify({ target: join(fixtures, 'tells.html'), out, name: 'despues', previous, sources: [brief], playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.ok(r.dato_sin_fuente.includes('81%'));
    assert.ok(!r.dato_sin_fuente.includes('12400€'), 'una cifra del brief tiene fuente');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// UC-16802 · dato-sin-fuente en la primera pasada y el sistema de diseño.
const enCarpeta = async (fn) => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try { await fn(out); } finally { rmSync(out, { recursive: true, force: true }); }
};
// Lanzado desde la carpeta vacía: sin node_modules ni tokens que encontrar.
const orden = (out, name, ...args) => {
  const res = spawnSync(process.execPath, [script, join(fixtures, 'limpia.html'), '--out', out, '--name', name, '--widths', '1440,390',
    '--no-axe', '--playwright', process.env.SPECBOX_PLAYWRIGHT || '', ...args], { encoding: 'utf8', cwd: out });
  assert.equal(res.status, 0, res.stderr);
  return { stdout: res.stdout, r: JSON.parse(readFileSync(join(out, `${name}-verify.json`), 'utf8')) };
};

test('UC-16802 AC-05: con --sources y sin --previous, lista solo las cifras que no están en las fuentes', needsPlaywright, () => enCarpeta((out) => {
  writeFileSync(join(out, 'brief.md'), '# Brief\n\n- Reforma cocina: 4.800 €\n');
  const { r, stdout } = orden(out, 'primera', '--sources', join(out, 'brief.md'));
  assert.deepEqual(r.dato_sin_fuente, ['2150€']);
  assert.equal(r.resumen.dato_sin_fuente, 1);
  assert.match(stdout, /dato-sin-fuente: 1 \(2150€\)/);
  // Con todo en las fuentes da 0, y la salida lo dice: no es lo mismo que no medirlo.
  writeFileSync(join(out, 'brief.md'), '4.800 € y 2.150 €');
  const cero = orden(out, 'cero', '--sources', join(out, 'brief.md'));
  assert.deepEqual(cero.r.dato_sin_fuente, []);
  assert.match(cero.stdout, /dato-sin-fuente: 0$/m);
}));

test('UC-16802 AC-05: sin ninguna fuente que leer no se calcula, y el informe dice por qué', needsPlaywright, () => enCarpeta((out) => {
  const { r, stdout } = orden(out, 'rota', '--sources', join(out, 'no-existe.md'));
  assert.equal(r.dato_sin_fuente, undefined);
  assert.match(r.dato_sin_fuente_motivo, /^dato-sin-fuente sin medir: no existe ninguna de las fuentes/);
  assert.match(stdout, /dato-sin-fuente sin medir/);
  // Sin --sources ni --previous, como siempre: no se calcula ni se menciona.
  const nada = orden(out, 'nada');
  assert.equal('dato_sin_fuente' in nada.r || 'dato_sin_fuente_motivo' in nada.r, false);
  assert.doesNotMatch(nada.stdout, /dato-sin-fuente/);
}));

test('UC-16802 AC-05: con --previous sigue contando solo las cifras nuevas, con fuentes o sin ellas', needsPlaywright, () => enCarpeta((out) => {
  writeFileSync(join(out, 'antes.json'), JSON.stringify({ numeros: ['4800€'] }));
  assert.deepEqual(orden(out, 'a', '--previous', join(out, 'antes.json')).r.dato_sin_fuente, ['2150€']);
  const { r } = orden(out, 'b', '--previous', join(out, 'antes.json'), '--sources', join(out, 'no-existe.md'));
  assert.deepEqual(r.dato_sin_fuente, ['2150€']);
  assert.equal(r.dato_sin_fuente_motivo, undefined);
}));

test('UC-16802 AC-04: el informe lleva los colores y las fuentes de fuera, y el veredicto no cambia', needsPlaywright, () => enCarpeta((out) => {
  const tokens = join(out, 'mis.tokens.json');
  writeFileSync(tokens, JSON.stringify({
    color: { tokens: ['#1e2329', '#ffffff', '#d5d9dd'].map((value) => ({ value })) }, type: { families: { sans: 'Inventada, serif' } },
  }));
  const con = orden(out, 'con', '--tokens', tokens);
  assert.equal(con.r.sistema.medido, true);
  assert.deepEqual(con.r.sistema.colores_fuera, [
    { valor: '#59616a', propiedades: ['color'], selector: 'main > p.secundario', anchos: [1440, 390], veces: 1 },
  ]);
  assert.deepEqual(con.r.sistema.fuentes_fuera.map((f) => f.valor), ['Georgia']);
  assert.deepEqual(con.r.resumen.sistema, { colores_fuera: 1, fuentes_fuera: 1 });
  assert.match(con.stdout, /sistema de diseño: 1 color fuera \(#59616a en main > p\.secundario\) · 1 fuente fuera \(Georgia en /);

  // Sin tokens: «sin medir», nunca un 0.
  const sin = orden(out, 'sin');
  assert.equal(sin.r.sistema.medido, false);
  assert.match(sin.r.sistema.motivo, /^sistema sin medir: el proyecto no tiene tokens/);
  assert.equal(sin.r.resumen.sistema, 'sin medir');
  assert.match(sin.stdout, /sistema sin medir/);
  assert.match(orden(out, 'ruta', '--tokens', join(out, 'otra.json')).r.sistema.motivo, /^sistema sin medir: no existe /);

  // Lo de fuera es una medida aparte: mismos hallazgos y mismo veredicto que sin medirlo.
  const lista = fullChecklist(readFileSync(join(fixtures, 'verdict/brief.md'), 'utf8'), 'web');
  assert.deepEqual(con.r.hallazgos, sin.r.hallazgos);
  assert.deepEqual(computeMeasuredVerdict({ lista, verify: con.r }), computeMeasuredVerdict({ lista, verify: sin.r }));
}));

test('sin Playwright: lo dice y sale con código 2, sin instalar nada', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'sin-pw-'));
  try {
    writeFileSync(join(cwd, 'package.json'), '{"name":"sin-playwright"}');
    const res = spawnSync(process.execPath, [script, join(fixtures, 'limpia.html'), '--out', join(cwd, 'out')], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, NODE_PATH: '' },
    });
    assert.equal(res.status, 2, res.stderr);
    assert.match(res.stderr, /no tiene Playwright/);
    assert.ok(!existsSync(join(cwd, 'node_modules')), 'no instala nada');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
