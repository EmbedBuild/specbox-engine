/**
 * UC-13001 (US-130): el conjunto dorado del revisor de diseño. La comprobación del conjunto y el
 * congelador de pantallas.
 *
 * - AC-01: cada pantalla limpia con su brief, sus capturas, su origen y sin hallazgos sin justificar.
 * - AC-05: sin scripts, sin recursos de fuera y sin datos personales sin declarar.
 * - AC-04: las anclas valoradas llevan una valoración válida y su línea de motivo.
 *
 * Lo puro se prueba siempre. Congelar necesita Playwright: se toma de SPECBOX_PLAYWRIGHT (ruta al
 * paquete) o del proyecto, y se salta si no está.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_SET, buildVariants, checkSet, externalLoads, figuresWithoutSource, personalData, visibleText } from '../../scripts/design-golden/golden.mjs';
import { absolutizeCss, appendCss, freeze, mergeViews, pruneFontFaces } from '../../scripts/design-golden/lib/freeze.mjs';
import { loadPlaywright } from '../../.claude/skills/design-review/scripts/verify.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const clean = readFileSync(join(repoRoot, 'tests/design-golden/fixtures/limpia.html'), 'utf8');
const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT o el del proyecto)' };
const BRIEF = `# Brief: pedidos de la semana\n\n${'Quien lleva la tienda mira cada lunes qué pedidos faltan por confirmar. '.repeat(4)}\n\n## Quién la usa y para qué\n\n- ¿Qué pedidos faltan por confirmar esta semana?\n\n## Datos\n\nDatos: Horno Almenara, 1.240 €; Frutas del Guadalete, 860 €; total, 2.100 €.\n`;
const LIST = [
  '## Lista de comprobación',
  '',
  '| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |',
  '|---|---|---|---|---|---|',
  '| C-01 | 2 | pregunta 1 | sí | Se ven los pedidos que faltan por confirmar | «¿Qué pedidos faltan por confirmar esta semana?» |',
  '| C-02 | 1 | dato | sí | El total cuadra con los dos pedidos | «total, 2.100 €» |',
].join('\n');
const BRIEF_WITH_LIST = `${BRIEF}\n${LIST}\n`;

/** Un conjunto que cumple, con una pantalla limpia, dos variantes sondeadas y una ancla valorada. */
function makeSet(change = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'golden-check-'));
  const screen = (group, id, html = clean) => {
    mkdirSync(join(dir, group, id), { recursive: true });
    writeFileSync(join(dir, group, id, 'pantalla.html'), html);
    writeFileSync(join(dir, group, id, 'brief.md'), BRIEF_WITH_LIST);
    writeFileSync(join(dir, group, id, 'reglas.json'), JSON.stringify({ hallazgos: [] }));
    for (const w of [1440, 390]) writeFileSync(join(dir, group, id, `pantalla-${w}.webp`), 'imagen');
  };
  screen('limpias', 'pedidos');
  screen('anclas', 'pedidos-antigua');
  cpSync(join(DEFAULT_SET, 'defectos.json'), join(dir, 'defectos.json'));
  const manifest = {
    version: 1,
    anchos: [1440, 390],
    limpias: [{
      id: 'pedidos',
      origen: { producto: 'Tienda de prueba', version: '1.0.0' },
      defectos: [{ tipo: 'contraste', selector: '.nota' }, { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '2.400 €' }],
    }],
    anclas: [{ id: 'pedidos-antigua', origen: { producto: 'Tienda de prueba', version: '0.9.0' }, valoracion: 'aceptable', motivo: 'Se entiende, pero la lista no deja ver el total sin bajar.' }],
  };
  const files = { manifest, probe: null };
  change(files, dir);
  writeFileSync(join(dir, 'conjunto.json'), JSON.stringify(files.manifest));
  let registry = { variantes: [] };
  try {
    buildVariants(dir);
    registry = JSON.parse(readFileSync(join(dir, 'variantes.json'), 'utf8'));
  } catch { /* la prueba mira el error de check */ }
  const probed = Object.fromEntries(registry.variantes.map((v) => [v.id, {
    sha256: v.sha256, visible: [1440, 390], reglas_nuevas: v.tipo === 'contraste' ? { contraste: 1 } : {},
  }]));
  if (files.probe) files.probe(probed);
  writeFileSync(join(dir, 'sondeo.json'), JSON.stringify({ version: 1, variantes: probed }));
  return dir;
}

const LIMITS = { minClean: 1, minAnchors: 1 };

/** Comprueba un conjunto con un cambio y devuelve sus errores. */
function errorsWith(change, after = () => {}, limits = LIMITS) {
  const dir = makeSet(change);
  try {
    after(dir);
    return checkSet(dir, limits).errores;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('un conjunto completo cumple, y el resumen cuenta lo que tiene', () => {
  const dir = makeSet();
  try {
    const r = checkSet(dir, LIMITS);
    assert.deepEqual(r.errores, []);
    assert.equal(r.ok, true);
    assert.deepEqual(r.resumen, { limpias: 1, variantes: 2, anclas: 1, anclas_valoradas: 1, tipos: 8 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-01 · hacen falta al menos 12 pantallas limpias y 2 defectos en cada una', () => {
  const few = errorsWith(() => {}, () => {}, { minClean: 12, minAnchors: 1 });
  assert.deepEqual(few, ['limpias: hay 1 y hacen falta al menos 12']);
  const one = errorsWith((f) => { f.manifest.limpias[0].defectos.pop(); });
  assert.ok(one.some((e) => /pedidos: lleva 1 defectos y hacen falta al menos 2/.test(e)), one.join('\n'));
});

test('AC-01 · a una pantalla limpia no le puede faltar el brief, una captura ni su origen', () => {
  assert.match(errorsWith(() => {}, (dir) => writeFileSync(join(dir, 'limpias/pedidos/brief.md'), 'corto')).join('\n'), /limpias\/pedidos: falta su brief/);
  assert.match(errorsWith(() => {}, (dir) => rmSync(join(dir, 'limpias/pedidos/pantalla-390.webp'))).join('\n'), /limpias\/pedidos: falta la captura a 390 px/);
  assert.match(errorsWith((f) => { delete f.manifest.limpias[0].origen.version; }).join('\n'), /falta de qué producto y de qué versión sale/);
  assert.match(errorsWith((f) => { f.manifest.limpias[0].origen.producto = ' '; }).join('\n'), /falta de qué producto y de qué versión sale/);
  // Una ancla se valora abriendo su HTML: no guarda capturas.
  assert.deepEqual(errorsWith(() => {}, (dir) => rmSync(join(dir, 'anclas/pedidos-antigua/pantalla-1440.webp'))), []);
});

test('UC-13301 AC-02 · cada brief del conjunto lleva su lista de comprobación y la lista pasa', () => {
  const brief = (text) => (dir) => {
    writeFileSync(join(dir, 'limpias/pedidos/brief.md'), text);
    writeFileSync(join(dir, 'anclas/pedidos-antigua/brief.md'), text);
  };
  const without = errorsWith(() => {}, brief(BRIEF)).join('\n');
  assert.match(without, /limpias\/pedidos: la lista de comprobación del brief no pasa · El brief no tiene la sección/);
  assert.match(without, /anclas\/pedidos-antigua: la lista de comprobación del brief no pasa/);
  const invented = errorsWith(() => {}, brief(BRIEF_WITH_LIST.replace('«total, 2.100 €»', '«total, 2.400 €»'))).join('\n');
  assert.match(invented, /C-02: la frase «total, 2\.400 €» no está en el brief/);
  const noSource = errorsWith(() => {}, brief(BRIEF_WITH_LIST.replace('| C-02 | 1 | dato |', '| C-02 | 1 | — |'))).join('\n');
  assert.match(noSource, /C-02: no dice de qué parte del brief sale/);
});

test('AC-01 · un hallazgo de las reglas en una pantalla limpia hay que justificarlo', () => {
  const finding = { hallazgos: [{ regla: 'movimiento-reducido', selector: 'div.esqueleto > span', detalle: 'animation latido' }] };
  const withFinding = (dir) => writeFileSync(join(dir, 'limpias/pedidos/reglas.json'), JSON.stringify(finding));
  assert.match(errorsWith(() => {}, withFinding).join('\n'), /hallazgo sin justificar · movimiento-reducido en div\.esqueleto > span/);
  const justified = (motivo) => (f) => { f.manifest.limpias[0].justificados = [{ regla: 'movimiento-reducido', motivo }]; };
  assert.deepEqual(errorsWith(justified('Un latido de opacidad lento sustituye al barrido: no hay desplazamiento.'), withFinding), []);
  assert.match(errorsWith(justified('vale'), withFinding).join('\n'), /hallazgo sin justificar/, 'un motivo de una palabra no justifica nada');
  assert.match(errorsWith(() => {}, (dir) => rmSync(join(dir, 'limpias/pedidos/reglas.json'))).join('\n'), /falta reglas\.json/);
});

test('AC-05 · una vista congelada no lleva scripts ni pide nada a la red', () => {
  const withScript = (f, dir) => writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean.replace('</body>', '<script>alert(1)</script></body>'));
  assert.match(errorsWith(withScript).join('\n'), /la vista congelada lleva scripts/);
  const commented = (f, dir) => writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean.replace('</body>', '<!-- <script src="x.js"></script> --></body>'));
  assert.deepEqual(errorsWith(commented), [], 'un script dentro de un comentario no corre');
  const withFont = (f, dir) => writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean.replace('<style>', '<link rel="stylesheet" href="https://fonts.example/css"><style>'));
  assert.match(errorsWith(withFont).join('\n'), /carga recursos de fuera: https:\/\/fonts\.example\/css/);
});

test('AC-05 · lo que una pantalla pediría a la red: hojas, imágenes y fuentes; un enlace no', () => {
  const html = `<head><link rel="preconnect" href="https://a.example"><link rel="stylesheet" href="https://b.example/x.css">
    <style>@import "https://c.example/y.css"; .a{background:url(https://d.example/z.png)} .b{background:url("recursos/a.png")}</style></head>
    <body><a href="https://enlace.example">ir</a><img src="//e.example/i.jpg"><img src="recursos/b.png"><!-- <img src="https://f.example/no.png"> --></body>`;
  assert.deepEqual(externalLoads(html).sort(), ['//e.example/i.jpg', 'https://b.example/x.css', 'https://c.example/y.css', 'https://d.example/z.png']);
  assert.deepEqual(externalLoads(clean), []);
});

test('AC-05 · correos y teléfonos del texto visible, salvo los declarados con su motivo', () => {
  const html = clean.replace('Dos pedidos', 'Escribe a compras@almenara.example o llama al 612 345 678. Dos pedidos');
  assert.deepEqual(personalData(html).sort(), ['612 345 678', 'compras@almenara.example']);
  assert.deepEqual(personalData(clean), [], 'un importe como «2.100 €» no es un teléfono');
  assert.deepEqual(personalData('<style>.a{content:"x@y.example"}</style><p data-m="z@y.example">Hola</p>'), [], 'solo cuenta lo que se lee');
  // Un enlace no se ve, pero el revisor lee el HTML: un perfil personal o un mailto cuentan.
  assert.deepEqual(
    personalData('<a href="https://www.linkedin.com/in/ana-ejemplo/">LinkedIn</a> <a href="mailto:ana@y.example?subject=Hola">Escríbeme</a>').sort(),
    ['ana@y.example', 'https://www.linkedin.com/in/ana-ejemplo/'],
  );
  assert.deepEqual(personalData('<a href="https://x.com/intent/tweet?text=hola">Compartir</a> <a href="https://github.com/acme/app">Código</a>'), [], 'compartir o un repositorio no son un perfil personal');
  assert.doesNotMatch(visibleText('<p>uno</p><script>dos()</script><style>.tres{}</style><!-- cuatro -->'), /dos|tres|cuatro/);
  const personal = (f, dir) => {
    writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), html);
    // El brief recoge lo que la pantalla enseña, también el teléfono (UC-13004).
    writeFileSync(join(dir, 'limpias/pedidos/brief.md'), `${BRIEF}\nContacto: compras@almenara.example, 612 345 678.\n\n${LIST}\n`);
  };
  assert.match(errorsWith(personal).join('\n'), /posibles datos personales sin declarar: .*compras@almenara\.example/);
  const declared = (f, dir) => {
    personal(f, dir);
    f.manifest.limpias[0].datos_publicos = [
      { valor: 'compras@almenara.example', motivo: 'Buzón de ejemplo de la tienda de prueba.' },
      { valor: '612 345 678', motivo: 'Teléfono inventado de la tienda de prueba.' },
    ];
  };
  assert.deepEqual(errorsWith(declared), []);
});

test('AC-02 · las variantes están al día y sondeadas: se ven y solo salta la regla de su tipo', () => {
  assert.match(errorsWith(() => {}, (dir) => writeFileSync(join(dir, 'limpias/pedidos/pantalla.html'), clean.replace('Horno', 'Obrador'))).join('\n'),
    /variantes\.json no está al día/);
  assert.match(errorsWith(() => {}, (dir) => rmSync(join(dir, 'sondeo.json'))).join('\n'), /falta sondeo\.json/);
  const probe = (edit) => (f) => { f.probe = edit; };
  assert.match(errorsWith(probe((p) => { p['pedidos--contraste'].sha256 = 'otra'; })).join('\n'), /pedidos--contraste: sin sondear desde su último cambio/);
  assert.match(errorsWith(probe((p) => { p['pedidos--cifra-sin-fuente'].visible = []; })).join('\n'), /pedidos--cifra-sin-fuente: el defecto no cambia la pantalla/);
  assert.match(errorsWith(probe((p) => { p['pedidos--contraste'].reglas_nuevas = {}; })).join('\n'), /no salta la regla «contraste» que su tipo espera/);
  assert.match(errorsWith(probe((p) => { p['pedidos--contraste'].reglas_nuevas = { contraste: 1, desbordamiento: 1 }; })).join('\n'),
    /dispara además «desbordamiento»: no es un único defecto/);
  // Un defecto que no se ve pero que mide su regla (un área de pulsación en un botón sin borde) vale.
  assert.deepEqual(errorsWith(probe((p) => { p['pedidos--contraste'].visible = []; })), []);
  const unknown = errorsWith((f) => { f.manifest.limpias[0].defectos[0] = { tipo: 'sombra-rara', selector: 'h1' }; });
  assert.ok(unknown.some((e) => /variantes: pedidos · sombra-rara: tipo de defecto desconocido/.test(e)), unknown.join('\n'));
});

// contract: AC-01.pre1 AC-01.post1 AC-01.post2
test('UC-13004 AC-01 · una cifra que la pantalla limpia enseña y su brief no recoge es un error del conjunto', () => {
  assert.deepEqual(figuresWithoutSource(clean, 'Sin datos.'), ['1240€', '860€', '2100€']);
  assert.deepEqual(figuresWithoutSource(clean, BRIEF), []);
  // Como las cuenta verify: «2.100 €» en el brief vale para «2100 €» en la pantalla.
  assert.deepEqual(figuresWithoutSource('<p>Total 2100 €, un 15 %</p>', 'El total es de 2.100 € y el 15 %.'), []);
  const missing = errorsWith((f, dir) => writeFileSync(join(dir, 'limpias/pedidos/brief.md'), `# Brief\n\n${'Un brief sin las cifras de su pantalla. '.repeat(4)}`));
  assert.ok(missing.some((e) => /limpias\/pedidos: su brief no recoge 3 cifras que la pantalla enseña: 1240€, 860€, 2100€/.test(e)), missing.join('\n'));
});

test('AC-02 · la cifra inyectada no puede estar ya en el brief ni en la pantalla: entonces tendría fuente', () => {
  // «1.240 €» ya está en la pantalla limpia: cambiar el total a esa cifra no es una cifra sin fuente.
  const known = errorsWith((f) => { f.manifest.limpias[0].defectos[1] = { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '1.240 €' }; });
  assert.ok(known.some((e) => /pedidos: la cifra inyectada 1240€ ya está en el brief o en la pantalla/.test(e)), known.join('\n'));
  // Y una que solo está en el brief, tampoco (como «31» en «08:31»).
  const inBrief = errorsWith((f, dir) => {
    f.manifest.limpias[0].defectos[1] = { tipo: 'cifra-sin-fuente', desde: '2.100 €', hasta: '2.100 € a las 08:31' };
    writeFileSync(join(dir, 'limpias/pedidos/brief.md'), `${BRIEF}\nEl cierre de caja es a las 08:31.\n`);
  });
  assert.ok(inBrief.some((e) => /la cifra inyectada (08|31) ya está/.test(e)), inBrief.join('\n'));
});

test('AC-04 · una ancla cuenta cuando lleva una valoración válida y su línea de motivo', () => {
  const anchor = (edit) => (f) => edit(f.manifest.anclas[0]);
  assert.deepEqual(errorsWith(anchor((a) => { a.valoracion = null; a.motivo = null; })), ['anclas: hay 0 valoradas por el propietario y hacen falta al menos 1']);
  assert.match(errorsWith(anchor((a) => { a.valoracion = 'regular'; })).join('\n'), /valoración «regular» no es excelente, aceptable, mala/);
  assert.match(errorsWith(anchor((a) => { a.motivo = 'sí'; })).join('\n'), /la valoración no lleva su línea de motivo/);
  const pending = makeSet(anchor((a) => { a.valoracion = null; }));
  try {
    assert.deepEqual(checkSet(pending, { minClean: 1, minAnchors: 0 }).avisos, ['anclas: 1 candidatas sin valorar']);
  } finally {
    rmSync(pending, { recursive: true, force: true });
  }
});

// ── El congelador ────────────────────────────────────────────────────────

test('congelar · las direcciones de una hoja quedan completas, respecto a la hoja que las trae', () => {
  const css = '@import "base.css";.a{background:url(../img/a.png)}.b{src:url("f.woff2") format("woff2")}.c{background:url(data:image/png;base64,AAAA)}.d{fill:url(#grad)}';
  const out = absolutizeCss(css, 'https://sitio.example/css/hoja.css');
  assert.match(out, /@import url\("https:\/\/sitio\.example\/css\/base\.css"\)/);
  assert.match(out, /url\("https:\/\/sitio\.example\/img\/a\.png"\)/);
  assert.match(out, /url\("https:\/\/sitio\.example\/css\/f\.woff2"\) format\("woff2"\)/);
  assert.ok(out.includes('url(data:image/png;base64,AAAA)') && out.includes('url(#grad)'), 'lo que no es una dirección no se toca');
  assert.match(absolutizeCss('@import"https://x.example/f.css";', 'https://sitio.example/'), /@import url\("https:\/\/x\.example\/f\.css"\)/, 'también en una hoja minificada');
});

test('congelar · se quitan los @font-face que el navegador no llegó a usar', () => {
  const css = '@font-face{font-family:A;src:url("https://f.example/latin.woff2")}@font-face{font-family:A;src:url("https://f.example/cirilico.woff2")}.a{color:red}';
  const { css: out, removed } = pruneFontFaces(css, (url) => url.includes('latin'));
  assert.equal(removed, 1);
  assert.ok(out.includes('latin.woff2') && !out.includes('cirilico') && out.includes('.a{color:red}'));
});

test('congelar · las correcciones van al final de la última hoja de la cabecera', () => {
  const out = appendCss(clean, '\n.boton { min-height: 48px; }\n');
  assert.match(out, /\.boton:disabled \{[^}]*\}\n\.boton \{ min-height: 48px; \}\n<\/style>/);
  assert.equal(appendCss(clean, '  '), clean);
  assert.match(appendCss('<html><head></head><body></body></html>', 'p{margin:0}'), /<head><style>\np\{margin:0\}\n<\/style>\n<\/head>/);
});

test('congelar · dos disposiciones en un documento, cada una visible a su lado del corte', () => {
  const page = (body, extra = '') => `<!doctype html>\n<html lang="es"><head><style>p{margin:0}</style>${extra}</head><body class="app">${body}</body></html>\n`;
  const merged = mergeViews(page('<aside>menú</aside><main>ancha</main>'), page('<main>estrecha</main><nav>barra</nav>', '<style>.solo-movil{gap:0}</style>'), 768);
  assert.match(merged, /<body class="app">\n<div class="vista-ancha"><aside>menú<\/aside><main>ancha<\/main><\/div>\n<div class="vista-estrecha"><main>estrecha<\/main><nav>barra<\/nav><\/div>\n<\/body>/);
  assert.match(merged, /@media \(max-width: 767px\) \{ \.vista-ancha \{ display: none; \} \}/);
  assert.match(merged, /@media \(min-width: 768px\) \{ \.vista-estrecha \{ display: none; \} \}/);
  assert.equal(merged.split('<style>p{margin:0}</style>').length, 2, 'una hoja que ya está no se repite');
  assert.ok(merged.includes('.solo-movil{gap:0}'), 'la hoja que solo tenía la vista estrecha se conserva');
  assert.throws(() => mergeViews('<p>sin cuerpo</p>', page('x')), /no tiene <body>/);
});

test('congelar · una página con hoja, imagen y script queda en un HTML que se ve sin red', needsPlaywright, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'golden-freeze-'));
  try {
    mkdirSync(join(dir, 'web/css'), { recursive: true });
    writeFileSync(join(dir, 'web/css/hoja.css'), '.marca{width:40px;height:40px;background:url(../punto.svg)}\n.oculta{display:none}');
    writeFileSync(join(dir, 'web/punto.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#1e2329"/></svg>');
    writeFileSync(join(dir, 'web/index.html'), clean
      .replace('<style>', '<link rel="stylesheet" href="css/hoja.css">\n<style>')
      .replace('<h1>', '<!-- nota interna --><div class="marca"></div><img src="punto.svg" alt="" width="4" height="4"><h1 onclick="x()">')
      .replace('</body>', '<script>document.querySelector(".nota").textContent = "Escrito por un script.";</script></body>'));
    writeFileSync(join(dir, 'correcciones.css'), '.nota { letter-spacing: 0; }');
    const out = join(dir, 'congelada');
    const result = await freeze({ target: join(dir, 'web/index.html'), out, playwright: process.env.SPECBOX_PLAYWRIGHT, css: readFileSync(join(dir, 'correcciones.css'), 'utf8') });
    const html = readFileSync(result.file, 'utf8');
    assert.doesNotMatch(html, /<script|<link|onclick|nota interna/);
    assert.match(html, /Escrito por un script\./, 'se congela lo que el script dejó pintado');
    assert.match(html, /\.marca\{width:40px;height:40px;background:url\("recursos\/[0-9a-f]{16}\.svg"\)\}/);
    assert.match(html, /<img src="recursos\/[0-9a-f]{16}\.svg"/);
    assert.match(html, /\.nota \{ letter-spacing: 0; \}\n<\/style>/);
    assert.equal(result.recursos, 1, 'la misma imagen se guarda una vez');
    assert.deepEqual(externalLoads(html), []);
    assert.deepEqual(result.avisos, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('congelar · una aplicación que cambia de disposición con código necesita las dos vistas', needsPlaywright, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'golden-vistas-'));
  try {
    // En estrecho, el script quita el menú lateral y pone una barra: otro árbol, no solo otro CSS.
    const app = '<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:16px/1.5 sans-serif}#app{display:flex}aside{width:600px;flex:none}</style></head><body><div id="app"></div>'
      + '<script>document.getElementById("app").innerHTML = matchMedia("(max-width: 767px)").matches ? "<main>Lista</main><nav>Barra de abajo</nav>" : "<aside>Menú lateral</aside><main>Lista</main>";</script></body></html>';
    writeFileSync(join(dir, 'app.html'), app);
    const one = await freeze({ target: join(dir, 'app.html'), out: join(dir, 'una'), playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.ok(!readFileSync(one.file, 'utf8').includes('Barra de abajo'), 'con una vista solo queda el árbol ancho');
    const two = await freeze({ target: join(dir, 'app.html'), out: join(dir, 'dos'), playwright: process.env.SPECBOX_PLAYWRIGHT, views: 2 });
    const html = readFileSync(two.file, 'utf8');
    assert.match(html, /<div class="vista-ancha"><div id="app"><aside>Menú lateral<\/aside><main>Lista<\/main><\/div><\/div>/);
    assert.match(html, /<div class="vista-estrecha"><div id="app"><main>Lista<\/main><nav>Barra de abajo<\/nav><\/div><\/div>/);
    assert.deepEqual(two.avisos, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
