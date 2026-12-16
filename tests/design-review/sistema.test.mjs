/**
 * UC-16802 AC-04: verify mide los colores y las fuentes ya pintados que no son del sistema de diseño.
 *
 * Los casos comparten un navegador y cargan su HTML con setContent: cada verify() entero abre una
 * docena de páginas. Lo del informe y la salida de texto está en verify.test.mjs.
 *
 * Ejecutar: SPECBOX_PLAYWRIGHT=<ruta>/node_modules/playwright node --test tests/design-review/sistema.test.mjs
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { leerSistema, medirSistema, recogerPintado } from '../../.claude/skills/design-review/scripts/lib/sistema.mjs';
import { readSystem } from '../../.claude/skills/design-review/scripts/tells.mjs';
import { launch, loadPlaywright } from '../../.claude/skills/design-review/scripts/verify.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT o el del proyecto)' };
const tmp = mkdtempSync(join(tmpdir(), 'sistema-'));
let browser = null;
after(async () => {
  await browser?.close();
  rmSync(tmp, { recursive: true, force: true });
});

const TOKENS = {
  color: {
    tokens: [
      { name: 'texto', value: { light: '#1A1B1E' } },
      { name: 'fondo', value: { light: '#F7F6F4' } },
      { name: 'velo', value: { light: 'rgba(0, 0, 0, 0.6)' } },
    ],
  },
  type: { families: { sans: '"Fuente Inventada", serif' } },
};

function sistemaDe(tokens = TOKENS) {
  const path = join(tmp, 'design-system.tokens.json');
  writeFileSync(path, JSON.stringify(tokens));
  return leerSistema(readSystem(tmp, path));
}

/** Mide un cuerpo HTML sobre una base que está entera dentro del sistema. */
async function medir(body, { tokens, css = '', widths = [1440] } = {}) {
  browser = browser || await launch(pw);
  const sistema = sistemaDe(tokens);
  const medidas = [];
  for (const w of widths) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.setContent(`<!doctype html><style>
      body { color: #1a1b1e; background: #f7f6f4; font: 16px "Fuente Inventada", serif; }
      ${css}</style><body>${body}</body>`);
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    medidas.push({ ancho: w, ...await page.evaluate(recogerPintado, { funciones: sistema.funciones }) });
    await page.close();
  }
  return medirSistema(medidas, sistema);
}
const valores = (lista) => lista.map((x) => x.valor).sort();

test('una pantalla con todo dentro del sistema da 0 colores y 0 fuentes fuera', needsPlaywright, async () => {
  const r = await medir('<h1>Resumen</h1><p style="border:1px solid #1a1b1e">Texto</p>');
  assert.deepEqual(r.colores_fuera, []);
  assert.deepEqual(r.fuentes_fuera, []);
  assert.deepEqual(r.colores_sin_leer, []);
  assert.equal(r.medido, true);
});

test('un color y una fuente de fuera salen con su propiedad, su selector, su ancho y las veces', needsPlaywright, async () => {
  const r = await medir(`<p class="rojo">Uno</p><p class="rojo">Dos</p><div class="caja">Tres</div>`,
    { css: '.rojo { color: #FF0000 } .caja { border-left: 3px solid #f00; font-family: Otra, serif }' });
  assert.deepEqual(r.colores_fuera, [{
    valor: '#ff0000', propiedades: ['color', 'border-color'], selector: 'p.rojo:nth-of-type(1)', anchos: [1440], veces: 3,
  }]);
  assert.deepEqual(r.fuentes_fuera, [{
    valor: 'Otra', propiedades: ['font-family'], selector: 'div.caja', anchos: [1440], veces: 1,
  }]);
});

test('no cuenta lo que no se pinta: transparente, sin texto propio, sin borde, oculto o solo para lectores', needsPlaywright, async () => {
  const r = await medir(`
    <div style="color:#f00;font-family:Otra"><p style="color:#1a1b1e;font-family:'Fuente Inventada'">Hereda nada</p></div>
    <p style="background:rgba(255,0,0,0)">Fondo transparente</p>
    <p style="border:0 solid #f00">Borde de 0</p><p style="border:3px none #f00">Borde sin estilo</p>
    <div style="opacity:0"><p style="color:#f00">Menú cerrado</p></div>
    <p style="position:absolute;width:1px;height:1px;overflow:hidden;color:#f00">Solo lectores</p>`);
  assert.deepEqual(r.colores_fuera, []);
  assert.deepEqual(r.fuentes_fuera, []);
});

test('de un <line> cuenta el trazo, no su relleno negro por defecto', needsPlaywright, async () => {
  const eje = (attrs) => `<svg width="100" height="20"><line x1="0" y1="10" x2="100" y2="10" ${attrs}/></svg>`;
  assert.deepEqual((await medir(eje('stroke="#1a1b1e"'))).colores_fuera, []);
  assert.deepEqual((await medir(eje('stroke="#00ff00"'))).colores_fuera.map((c) => [c.valor, c.propiedades]), [['#00ff00', ['stroke']]]);
});

test('de una forma SVG no cuenta el trazo none o de ancho 0, y sí el relleno y los pasos de su degradado', needsPlaywright, async () => {
  const forma = (attrs) => `<svg width="50" height="50"><defs><linearGradient id="g"><stop stop-color="#0000ff"/></linearGradient></defs><rect width="40" height="40" ${attrs}/></svg>`;
  assert.deepEqual((await medir(forma('fill="#1a1b1e" stroke="none"'))).colores_fuera, []);
  assert.deepEqual((await medir(forma('fill="#1a1b1e" stroke="#f00" stroke-width="0"'))).colores_fuera, []);
  assert.deepEqual(valores((await medir(forma('fill="#f00"'))).colores_fuera), ['#ff0000']);
  assert.deepEqual(valores((await medir(forma('fill="url(#g)"'))).colores_fuera), ['#0000ff']);
});

test('un color del sistema con transparencia no cuenta, aunque sea muy tenue o llegue por color-mix', needsPlaywright, async () => {
  const r = await medir(`<p style="background:rgba(26,27,30,.06)">A</p>
    <p style="background:color-mix(in oklab, #1a1b1e 5%, transparent)">B</p>`);
  assert.deepEqual(r.colores_fuera, []);
  const fuera = await medir('<p style="background:rgba(255,0,0,.06)">A</p>');
  assert.deepEqual(valores(fuera.colores_fuera), ['#ff0000']);
});

test('un token translúcido vale para un velo, no para un texto negro opaco', needsPlaywright, async () => {
  assert.deepEqual((await medir('<div style="background:rgba(0,0,0,.6);height:40px"></div>')).colores_fuera, []);
  const r = await medir('<p style="color:#000">Sin estilo</p>');
  assert.deepEqual(r.colores_fuera.map((c) => [c.valor, c.propiedades]), [['#000000', ['color']]]);
});

test('un color que llega por oklch, lab o color-mix se compara en sRGB', needsPlaywright, async () => {
  const r = await medir(`<p style="color:oklch(0.628 0.2577 29.23)">Rojo</p>
    <p style="background:color-mix(in srgb, #00ff00 50%, #0000ff)">Mezcla</p>
    <p style="color:oklab(0.22232 0.00012967 -0.00600693)">Del sistema</p>`);
  assert.deepEqual(valores(r.colores_fuera), ['#008080', '#ff0000']);
});

test('cuentan el fondo de la página, un filete de 1 px y los colores de un degradado', needsPlaywright, async () => {
  const r = await medir('<div class="filete"></div><div class="banda"></div>', {
    css: 'body { background: #fff } .filete { height: 1px; background: #abcdef } .banda { height: 20px; background: linear-gradient(90deg, #1a1b1e, #123456, transparent) }',
  });
  const por = Object.fromEntries(r.colores_fuera.map((c) => [c.valor, [c.propiedades[0], c.selector]]));
  assert.deepEqual(por, {
    '#ffffff': ['background-color', 'body'], '#abcdef': ['background-color', 'div.filete:nth-of-type(1)'],
    '#123456': ['background-image', 'div.banda:nth-of-type(2)'],
  });
});

test('cuenta el texto que pintan los campos: el valor y el texto de ayuda', needsPlaywright, async () => {
  const r = await medir('<input class="a" value="Hola"><input class="b" placeholder="Buscar">', {
    css: 'input { border: 0; background: none; font-family: inherit; color: #1a1b1e } .a { font-family: Otra } .b::placeholder { color: #abcdef }',
  });
  assert.deepEqual(r.fuentes_fuera.map((f) => [f.valor, f.selector]), [['Otra', 'input.a:nth-of-type(1)']]);
  assert.deepEqual(r.colores_fuera.map((c) => [c.valor, c.selector]), [['#abcdef', 'input.b:nth-of-type(2)']]);
});

test('un color que solo aparece a 390 px sale con ese ancho; en varios anchos es uno solo', needsPlaywright, async () => {
  const r = await medir('<p class="movil">Hola</p><p class="siempre">Adiós</p><p class="siempre">Fin</p>', {
    widths: [1440, 390], css: '.siempre { color: #00f } @media (max-width: 480px) { .movil { color: #f00 } }',
  });
  assert.deepEqual(r.colores_fuera.map((c) => [c.valor, c.anchos, c.veces]), [['#0000ff', [1440, 390], 2], ['#ff0000', [390], 1]]);
});

test('los tokens valen en hex de 3, 4 y 8 cifras, rgb() y oklch(); uno que no se entiende se lista', needsPlaywright, async () => {
  const tokens = {
    color: { tokens: ['#1a1b1e', '#f7f6f4', '#f00', '#00f8', '#12345680', 'rgb(1 2 3)', 'oklch(0.628 0.2577 142)', 'oklch(rota)'].map((value) => ({ value })) },
    type: TOKENS.type,
  };
  const p = (estilo) => `<p style="${estilo}">Hola</p>`;
  const r = await medir(p('color:#f00') + p('background:#00f8') + p('background:#12345640') + p('color:rgb(1,2,3)') + p('color:oklch(0.628 0.2577 142)'), { tokens });
  assert.deepEqual(r.colores_fuera, []);
  assert.deepEqual(r.colores_sin_leer.map((c) => [c.valor, c.propiedades]), [['oklch(rota)', ['token']]]);
});

test('una familia genérica es de fuera si no está en los tokens, y del sistema si está', needsPlaywright, async () => {
  const r = await medir('<p style="font-family:sans-serif">A</p><p style="font-family:serif">B</p>');
  assert.deepEqual(valores(r.fuentes_fuera), ['sans-serif']);
});

test('una fuente del sistema que no se ha cargado es un aviso, no una fuente de fuera', needsPlaywright, async () => {
  const sin = await medir('<p>Hola</p>');
  assert.deepEqual(sin.fuentes_sin_cargar.map((f) => [f.valor, f.selector]), [['Fuente Inventada', 'p']]);
  assert.deepEqual(sin.fuentes_fuera, []);
  const ttf = readFileSync(join(repoRoot, 'server/fonts/DejaVuSans-Bold.ttf')).toString('base64');
  // Solo existe en negrita: se comprueba con el peso que usa la pantalla.
  const con = await medir('<p style="font-weight:700">Hola</p>', {
    css: `@font-face { font-family: "Fuente Inventada"; font-weight: 700; src: url(data:font/ttf;base64,${ttf}) }`,
  });
  assert.deepEqual(con.fuentes_sin_cargar, []);
});

test('un color es del sistema si coincide con 2 de margen por canal; con 3 ya no', () => {
  const pintado = (valor) => ({ ancho: 1440, colores: [{ valor, opaco: true, propiedades: ['color'], selector: 'p', veces: 1 }], fuentes: [], sin_leer: [], tokens: [] });
  const sistema = sistemaDe();
  assert.deepEqual(medirSistema([pintado('#1c1d20')], sistema).colores_fuera, []);
  assert.deepEqual(valores(medirSistema([pintado('#1d1b1e')], sistema).colores_fuera), ['#1d1b1e']);
});

test('un color pintado que no se puede leer va aparte: ni de fuera ni dado por bueno', () => {
  const raro = { valor: 'color(raro 1 2 3)', propiedades: ['color'], selector: 'p', veces: 1 };
  const r = medirSistema([{ ancho: 390, colores: [], fuentes: [], sin_leer: [raro], tokens: [] }], sistemaDe());
  assert.deepEqual(r.colores_fuera, []);
  assert.deepEqual(r.colores_sin_leer, [{ ...raro, anchos: [390] }]);
});

test('unos tokens sin colores dejan los colores sin medir, no toda la pantalla fuera', needsPlaywright, async () => {
  const r = await medir('<p style="font-family:Otra">Hola</p>', { tokens: { type: TOKENS.type } });
  assert.equal(r.medido, true);
  assert.equal(r.colores_fuera, null);
  assert.match(r.motivo, /los tokens no traen colores/);
  assert.deepEqual(valores(r.fuentes_fuera), ['Otra']);
  const nada = medirSistema([], sistemaDe({ version: 1 }));
  assert.equal(nada.medido, false);
  assert.match(nada.motivo, /^sistema sin medir: los tokens no traen colores ni fuentes/);
});
