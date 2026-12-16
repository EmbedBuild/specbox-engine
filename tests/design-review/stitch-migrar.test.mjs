/**
 * UC-16804 (US-168): antes de migrar una feature de Claude Design a Stitch, se ve qué pasaría.
 *
 * - AC-01: `--comprobar` muestra por feature sus artboards, briefs, direcciones y verificaciones y lo que
 *   pasaría con cada uno, sin cambiar ningún fichero ni llamar a Stitch.
 * - AC-02: avisa de cada artboard al que le falta un fichero y deja fuera de la subida solo esos.
 *
 * UC-16805: migrar la feature. UC-16806: volver a Claude Design. Sus pruebas llevan la UC delante del criterio.
 *
 * Nunca se lanza la herramienta de verdad: SPECBOX_STITCH_BIN apunta a la simulada.
 *
 * Ejecutar: node --test tests/design-review/stitch-migrar.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { planImport } from '../../.claude/skills/design-review/scripts/canvas.mjs';
import { copiaParaStitch, dependencias, inventario } from '../../.claude/skills/design-review/scripts/lib/migracion.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const FALSO = join(aqui, 'fixtures', 'stitch-falso.mjs');
const SCRIPT = join(aqui, '..', '..', '.claude', 'skills', 'design-review', 'scripts', 'stitch-migrar.mjs');

const AVISO = '<!-- specbox:design-role=candidate · <link rel="stylesheet" href="comentada.css"> -->\n';
// Como las deja el import: la hoja de fuentes entra con un @import sin espacio.
const vista = (cuerpo = '', css = '') => `${AVISO}<!doctype html><html><head><meta charset="utf-8"><style data-specbox-from="ds/base.css">
@import"fonts/abc123.css";
${css}</style></head><body><a href="pedidos-a.dc.html">Pedidos</a><script>const t = '<img src="del-guion.png">';</script>${cuerpo}</body></html>`;

const FUENTES = '/* https://fonts.googleapis.com/css2?family=Tinta — url(comentada.woff2) */\n'
  + "@font-face{font-family:Tinta;src:url(data:font/woff2;base64,AAAA) format('woff2')}\n.papel{background:url('../assets/papel.png')}\n";

const BRIEFS = 'doc/design/ventas';
const artboard = (nombre, ancho, mas = {}) => ({
  fuente: `canvas/${nombre}.dc.html`, titulo: `${nombre} · ${ancho} px`, ancho, huella: 'h', vista: `${nombre}.html`, alto: 1217, ...mas,
});

// Dos pantallas con sus dos anchos. El 390 de «resumen» no está en `pantallas`; el de «pedidos», sí.
const VENTAS = {
  registro: {
    version: 1,
    proveedor: 'claude_design',
    url: 'https://claude.ai/artifact/inventado',
    titulo: 'Ventas',
    pantallas: {
      'resumen-b.dc.html': { pantalla: 'resumen-b', titulo: 'Resumen · B', ancho: 1440, ucs: ['UC-1'], brief: `${BRIEFS}/resumen.brief.md` },
      'pedidos-a.dc.html': { pantalla: 'pedidos-a', titulo: 'Pedidos · A', ancho: 1440, ucs: ['UC-2'], brief: `${BRIEFS}/pedidos.brief.md` },
      'pedidos-a-390.dc.html': { pantalla: 'pedidos-a-390', titulo: 'Pedidos · A', ancho: 390, ucs: ['UC-2', 'UC-3'], brief: `${BRIEFS}/pedidos.brief.md` },
      'Main.dc.html': { pantalla: 'Main', titulo: 'Descartada', ancho: 1440, ucs: ['UC-1'], brief: `${BRIEFS}/otra.brief.md` },
    },
    artboards: {
      'resumen-b.dc.html': artboard('resumen-b', 1440, { estados: { vacio: 'resumen-b@vacio.html', error: 'resumen-b@error.html' } }),
      'resumen-b-390.dc.html': artboard('resumen-b-390', 390, { alto: 2267 }),
      'pedidos-a.dc.html': artboard('pedidos-a', 1440, { alto: 700 }),
      'pedidos-a-390.dc.html': artboard('pedidos-a-390', 390, { alto: undefined }),
    },
  },
  ficheros: {
    'resumen.brief.md': '# Resumen', 'resumen.direction.md': '# Dirección', 'resumen.verify.md': '# 1', 'resumen-movil.verify.md': '# 2',
    'pedidos.brief.md': '# Pedidos', 'otra.brief.md': '# Otra', 'resumenes.verify.md': '# De otra pantalla',
    'fonts/abc123.css': FUENTES, 'assets/papel.png': 'PNG', 'assets/logo.png': 'PNG',
    'resumen-b.html': vista('<img src="assets/logo.png">'), 'resumen-b-390.html': vista(),
    'resumen-b@vacio.html': vista(), 'resumen-b@error.html': vista(),
    'pedidos-a.html': vista(), 'pedidos-a-390.html': vista(),
  },
};

// Una copia de `VENTAS` con cambios en su registro y en sus ficheros; un fichero null no existe.
function ventas(cambiar = () => {}, ficheros = {}) {
  const registro = structuredClone(VENTAS.registro);
  cambiar(registro);
  return { registro, ficheros: { ...VENTAS.ficheros, ...ficheros } };
}

function preparar(t, features = { ventas: VENTAS }) {
  const raiz = mkdtempSync(join(tmpdir(), 'stitch-migrar-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const falso = join(raiz, 'stitch');
  const escribir = (ruta, contenido) => {
    mkdirSync(dirname(join(raiz, ruta)), { recursive: true });
    writeFileSync(join(raiz, ruta), contenido);
  };
  escribir('stitch/estado.json', '{}');
  for (const [nombre, { registro, ficheros = {} }] of Object.entries(features)) {
    if (registro !== undefined) escribir(`doc/design/${nombre}/claude-design.json`, typeof registro === 'string' ? registro : JSON.stringify(registro));
    for (const [ruta, contenido] of Object.entries(ficheros)) if (contenido !== null) escribir(`doc/design/${nombre}/${ruta}`, contenido);
  }
  const lanzar = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: raiz, encoding: 'utf8', timeout: 30_000, env: { ...process.env, SPECBOX_STITCH_BIN: FALSO, STITCH_FALSO_DIR: falso },
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  return {
    raiz,
    escribir,
    lanzar,
    llamadas: () => existsSync(join(falso, 'llamadas.jsonl')),
    comprobar: (...args) => {
      const r = lanzar('--comprobar', ...args);
      assert.equal(r.code, 0, r.err);
      return JSON.parse(r.out).features;
    },
    arbol: () => readdirSync(raiz, { recursive: true }).sort().map((ruta) => {
      const s = statSync(join(raiz, ruta));
      return [ruta, s.mtimeMs, s.isFile() ? readFileSync(join(raiz, ruta), 'base64') : 'carpeta'];
    }),
  };
}

const artboards = (feature) => Object.fromEntries(feature.pantallas.flatMap((p) => p.artboards).map((a) => [a.id, a]));
const accion = (feature, ruta) => feature.acciones.find((a) => a.ruta === ruta)?.accion;

// ── AC-01 ────────────────────────────────────────────────────────────────

test('AC-01: muestra cada pantalla con su brief, su dirección, sus verificaciones y sus artboards', (t) => {
  const [f] = preparar(t).comprobar('--feature', 'ventas');

  assert.deepEqual(f.pantallas.map((p) => [p.pantalla, p.titulo, p.ucs, p.artboards.map((a) => a.id)]), [
    ['resumen', 'Resumen · B', ['UC-1'], ['resumen-b.dc.html', 'resumen-b-390.dc.html']],
    ['pedidos', 'Pedidos · A', ['UC-2', 'UC-3'], ['pedidos-a.dc.html', 'pedidos-a-390.dc.html']],
  ]);
  const [resumen, pedidos] = f.pantallas;
  assert.equal(resumen.brief, `${BRIEFS}/resumen.brief.md`);
  assert.equal(resumen.direccion, `${BRIEFS}/resumen.direction.md`);
  assert.deepEqual(resumen.verificacion, [`${BRIEFS}/resumen-movil.verify.md`, `${BRIEFS}/resumen.verify.md`]);
  assert.equal(pedidos.direccion, null);
  assert.deepEqual(pedidos.verificacion, []);
  assert.deepEqual(f.totales, {
    pantallas: 2, briefs: 2, direcciones: 1, verificaciones: 2, artboards: 4, suben: 4, estados: 2, no_suben: [],
  });
  assert.deepEqual(f.avisos, []);
});

test('AC-01: dice qué pasaría con cada cosa', (t) => {
  const [f] = preparar(t).comprobar('--feature', 'ventas');

  assert.equal(accion(f, `${BRIEFS}/resumen-b.html`), 'se sube a screens/ventas/resumen-b.html con un marco de 1440x1217');
  assert.equal(accion(f, `${BRIEFS}/resumen-b-390.html`), 'se sube a screens/ventas/resumen-b-390.html con un marco de 390x2267');
  assert.equal(accion(f, `${BRIEFS}/pedidos-a.html`), 'se sube a screens/ventas/pedidos-a.html con un marco de 1440x884');
  assert.equal(accion(f, `${BRIEFS}/resumen-b@vacio.html`), 'se sube a screens/ventas/resumen-b@vacio.html');
  for (const md of ['resumen.brief.md', 'resumen.direction.md', 'resumen.verify.md', 'resumen-movil.verify.md', 'pedidos.brief.md', 'otra.brief.md', 'resumenes.verify.md']) {
    assert.equal(accion(f, `${BRIEFS}/${md}`), 'no cambia', md);
  }
  assert.equal(accion(f, 'https://claude.ai/artifact/inventado'), 'se queda como está');
  assert.deepEqual(f.proveedor, { actual: 'claude_design', despues: 'stitch', accion: 'cambia de claude_design a stitch' });
  assert.ok(!JSON.stringify(f).includes('Main'), 'una opción descartada no es una pantalla');
});

test('AC-01: sin alto apuntado, el marco es de 1024 a 1440 y de 884 a 390', (t) => {
  const e = preparar(t, { ventas: ventas((r) => { r.artboards['pedidos-a.dc.html'].alto = null; }) });
  const a = artboards(e.comprobar()[0]);
  assert.match(a['pedidos-a.dc.html'].accion, / 1440x1024$/);
  assert.match(a['pedidos-a-390.dc.html'].accion, / 390x884$/);
});

test('AC-01: no cambia ningún fichero ni llama a Stitch', (t) => {
  const e = preparar(t, {
    ventas: ventas(undefined, { 'assets/logo.png': null }),
    vacia: { registro: { version: 1, proveedor: 'claude_design', pantallas: {} } },
  });
  const antes = e.arbol();
  for (const args of [[], ['--texto'], ['--feature', 'ventas'], ['--feature', 'ventas', '--texto'], ['--feature', 'vacia'], ['--feature', 'nada']]) {
    e.lanzar('--comprobar', ...args);
    assert.deepEqual(e.arbol(), antes, args.join(' '));
  }
  assert.equal(e.llamadas(), false);
});

test('AC-01: sin brief, los dos anchos van juntos por su nombre y lo que falta sale vacío', (t) => {
  const e = preparar(t, {
    ventas: ventas((r) => { delete r.pantallas; }, { 'resumen.brief.md': null }),
    cobros: ventas((r) => { r.pantallas['resumen-b.dc.html'].brief = 'doc/design/cobros/resumen.brief.md'; }, { 'resumen.brief.md': null }),
  });
  const sinNada = inventario('ventas', e.raiz);
  assert.deepEqual(sinNada.map((p) => [p.pantalla, p.brief, p.direccion, p.artboards.length]), [['resumen-b', null, null, 2], ['pedidos-a', null, null, 2]]);
  const [resumen] = inventario('cobros', e.raiz);
  assert.deepEqual([resumen.pantalla, resumen.brief, resumen.artboards.length], ['resumen', null, 2], 'un brief apuntado que ya no está');
});

test('AC-01: con --texto, una línea por pantalla', (t) => {
  const r = preparar(t, { ventas: ventas(undefined, { 'assets/logo.png': null }) }).lanzar('--comprobar', '--texto');
  assert.equal(r.code, 0, r.err);
  const lineas = r.out.split('\n');
  assert.equal(lineas.filter((l) => /^ {2}resumen · /.test(l)).length, 1);
  assert.equal(lineas.filter((l) => /^ {2}pedidos · /.test(l)).length, 1);
  assert.match(r.out, /resumen · .*suben 1 de 2 artboards/);
  assert.match(r.out, /Aviso: resumen-b\.dc\.html no sube: falta assets\/logo\.png/);
});

// ── AC-02 ────────────────────────────────────────────────────────────────

test('AC-02: avisa del artboard al que le falta un fichero y deja fuera solo ese', (t) => {
  const [f] = preparar(t, { ventas: ventas(undefined, { 'assets/logo.png': null }) }).comprobar();
  const { 'resumen-b.dc.html': roto, ...demas } = artboards(f);

  assert.equal(roto.sube, false);
  assert.match(roto.motivo, /falta assets\/logo\.png/);
  assert.match(roto.accion, /^no se sube: /);
  assert.ok(Object.values(demas).every((a) => a.sube && a.motivo === null));
  assert.ok(roto.estados.every((s) => !s.sube), 'un estado no sube sin su artboard');
  assert.equal(f.avisos.length, 1);
  assert.match(f.avisos[0], /^resumen-b\.dc\.html no sube: falta assets\/logo\.png/);
  assert.equal(f.totales.suben, 3);
  assert.deepEqual(f.totales.no_suben.map((n) => [n.id, n.estado]), [['resumen-b.dc.html', undefined], ['resumen-b.dc.html', 'vacio'], ['resumen-b.dc.html', 'error']]);
  assert.equal(f.proveedor.despues, 'claude_design', 'el proveedor solo cambia si suben todos');
});

test('AC-02: un estado al que le falta un fichero no deja fuera a su artboard', (t) => {
  const [f] = preparar(t, { ventas: ventas(undefined, { 'resumen-b@error.html': vista('<img src="assets/grieta.png">'), 'resumen-b@vacio.html': null }) }).comprobar();
  const a = artboards(f)['resumen-b.dc.html'];
  assert.equal(a.sube, true);
  assert.deepEqual(a.estados.map((s) => [s.estado, s.sube]), [['vacio', false], ['error', false]]);
  assert.match(a.estados[0].motivo, /falta su vista, resumen-b@vacio\.html/);
  assert.match(a.estados[1].motivo, /falta assets\/grieta\.png/);
  assert.equal(f.avisos.length, 2);
  assert.equal(f.proveedor.despues, 'stitch');
});

test('AC-02: si fallan un artboard y su estado, se dice lo que le falta a cada uno', (t) => {
  const [f] = preparar(t, { ventas: ventas(undefined, { 'assets/logo.png': null, 'resumen-b@error.html': vista('<img src="assets/grieta.png">') }) }).comprobar();
  const { estados } = artboards(f)['resumen-b.dc.html'];
  assert.equal(estados[0].motivo, 'su artboard no sube');
  assert.match(estados[1].motivo, /^su artboard no sube; falta assets\/grieta\.png/);
  assert.equal(f.avisos.length, 2, 'un aviso por fichero que falta, no por estado');
});

test('AC-02: lo que falta se ve también dentro de las hojas, fuera de la carpeta y tras un enlace', (t) => {
  const e = preparar(t, {
    ventas: ventas((r) => { r.artboards['pedidos-a-390.dc.html'].vista = null; }, {
      'resumen-b.html': vista('<img src="../otra/logo.png">'),
      'resumen-b-390.html': vista('<link rel="stylesheet" href="hoja.css">'),
      'hoja.css': '.a{background:url(assets/no-esta.png)}',
      'pedidos-a.html': vista('<img src="assets/enlace.png">'),
    }),
    otra: { ficheros: { 'logo.png': 'PNG' } },
  });
  symlinkSync(join(e.raiz, 'doc/design/otra/logo.png'), join(e.raiz, BRIEFS, 'assets/enlace.png'));
  const a = artboards(e.comprobar('--feature', 'ventas')[0]);
  assert.match(a['resumen-b.dc.html'].motivo, /falta \.\.\/otra\/logo\.png/);
  assert.match(a['resumen-b-390.dc.html'].motivo, /falta assets\/no-esta\.png/);
  assert.match(a['pedidos-a.dc.html'].motivo, /falta assets\/enlace\.png/);
  assert.match(a['pedidos-a-390.dc.html'].motivo, /no tiene vista/);
});

test('AC-02: un @import con layer(), con supports() o dentro de otra hoja no se puede pasar a <link>, y no sube', (t) => {
  const e = preparar(t, {
    ventas: ventas(undefined, {
      'capa.css': '.a{}',
      'resumen-b.html': vista().replace('"fonts/abc123.css"', '"capa.css" layer(base)'),
      'resumen-b-390.html': vista().replace('"fonts/abc123.css"', ' url(capa.css) supports(display: grid)'),
      'pedidos-a.html': vista().replace('"fonts/abc123.css"', " 'capa.css' screen"),
      'pedidos-a-390.html': vista('<link rel="stylesheet" href="hoja.css">'),
      'hoja.css': '@import"capa.css";',
    }),
  });
  const a = artboards(e.comprobar()[0]);
  assert.deepEqual(Object.values(a).map((x) => x.sube), [false, false, true, false]);
  assert.match(a['pedidos-a-390.dc.html'].motivo, /capa\.css/);
  assert.match(a['resumen-b.dc.html'].motivo, /capa\.css/);
  assert.match(a['resumen-b-390.dc.html'].motivo, /capa\.css/);
});

test('AC-02: dependencias mira solo lo que la página carga de verdad', () => {
  const ficheros = {
    'fonts/a.css': '@import url("b.css");@import"a.css";.x{background:url(../assets/fondo.png?v=2#x)}',
    'fonts/b.css': '/* url(comentada.png) */ .y{content:"/*";background:url("b.png")} .z{content:"*/"}',
    'fonts/b.png': '1', 'assets/fondo.png': '1', 'guion.js': '1', 'foto.png': '1', 'foto@2x.png': '1', 'raya.svg': '1',
  };
  const traer = (ruta) => (Object.hasOwn(ficheros, ruta) ? Buffer.from(ficheros[ruta]) : null);
  const html = `<!-- <img src="no1.png"> --><style>@import"fonts/a.css";.a{fill:url(#sombra);background:url(data:image/png;base64,AA)}</style>
    <link rel="canonical" href="no2.html"><link rel=stylesheet href="https://cdn.invalid/x.css"><script src="guion.js"></script>
    <script>document.write('<img src="no3.png">')</script><a href="otra.dc.html">x</a>
    <img src="foto.png" srcset="foto.png 1x, foto@2x.png 2x"><img src="data:image/png;base64,AA">
    <div style="background:url(&quot;raya.svg&quot;)"></div><div style='background:url("falta.png")'></div>`;
  const d = dependencias(html, 'pagina.html', traer);
  assert.deepEqual([...d.locales].sort(), ['assets/fondo.png', 'fonts/a.css', 'fonts/b.css', 'fonts/b.png', 'foto.png', 'foto@2x.png', 'guion.js', 'raya.svg']);
  assert.deepEqual(d.faltan, ['falta.png']);
  assert.deepEqual(d.externas, ['https://cdn.invalid/x.css']);
  assert.deepEqual(d.sinEnlace, ['fonts/b.css', 'fonts/a.css'], 'las dos se importan desde a.css, no solo desde la página');
});

// ── Casos límite ─────────────────────────────────────────────────────────

test('sin artboards importados dice que antes hay que importarlos', (t) => {
  const e = preparar(t, { vacia: { registro: { version: 1, proveedor: 'claude_design', pantallas: VENTAS.registro.pantallas } } });
  const [f] = e.comprobar('--feature', 'vacia');
  assert.equal(f.mensaje, 'Esta feature tiene lienzo pero ningún artboard importado: antes, /design-review import vacia');
  assert.deepEqual(f.pantallas, []);
  assert.equal(f.proveedor.despues, 'claude_design');
  assert.match(e.lanzar('--comprobar', '--texto').out, /ningún artboard importado: antes, \/design-review import vacia/);
});

test('un artboard retirado no entra en la subida', (t) => {
  const e = preparar(t, {
    ventas: ventas((r) => {
      r.artboards['resumen-b.dc.html'].retirado = true;
      // Sin entrada en `pantallas`, sería una pantalla más.
      r.artboards['vieja.dc.html'] = artboard('vieja', 1440, { retirado: true });
    }),
  });
  const [f] = e.comprobar();
  const a = artboards(f)['resumen-b.dc.html'];
  assert.equal(a.sube, false);
  assert.match(a.motivo, /retirado/);
  assert.ok(a.estados.every((s) => !s.sube));
  assert.deepEqual([f.totales.pantallas, f.totales.briefs, f.totales.artboards, f.totales.suben, f.totales.estados], [2, 2, 3, 3, 0]);
  assert.deepEqual(f.pantallas.map((p) => p.pantalla), ['resumen', 'pedidos']);
  assert.equal(accion(f, `${BRIEFS}/vieja.html`), 'no se sube: está retirado del lienzo');
  assert.match(e.lanzar('--comprobar', '--texto').out, /resumen · .*suben 1 de 1 artboards/);
  assert.deepEqual(f.avisos, [], 'no le falta nada: no es un aviso');
  assert.equal(f.proveedor.despues, 'stitch', 'un retirado no impide el cambio');
});

test('una feature que ya está en Stitch lo dice', (t) => {
  const e = preparar(t);
  e.escribir(`${BRIEFS}/stitch.json`, JSON.stringify({ version: 1, proveedor: 'stitch' }));
  const [f] = e.comprobar('--feature', 'ventas');
  assert.match(f.mensaje, /ya está en Stitch/);
  assert.deepEqual([f.pantallas, f.proveedor.actual, f.proveedor.despues], [[], 'stitch', 'stitch']);
});

test('sin diseño o con un registro roto sale con 1 y lo explica, y las demás features se ven igual', (t) => {
  const e = preparar(t, { ventas: VENTAS, rota: { registro: '{"artboards":' }, lista: { registro: { artboards: [] } } });
  const nada = e.lanzar('--comprobar', '--feature', 'nada');
  assert.equal(nada.code, 1);
  assert.match(nada.err, /doc\/design\/nada no tiene ningún diseño/);

  const todas = e.lanzar('--comprobar');
  assert.equal(todas.code, 1);
  const r = JSON.parse(todas.out);
  assert.deepEqual(r.features.map((f) => f.feature), ['ventas']);
  assert.deepEqual(r.errores.map((x) => x.feature), ['lista', 'rota']);
  assert.match(todas.err, /doc\/design\/rota\/claude-design\.json/);
  assert.equal(e.lanzar('--comprobar', '--feature', '../fuera').code, 1);
});

test('sin ninguna feature con lienzo lo dice y sale con 0', (t) => {
  const r = preparar(t, {}).lanzar('--comprobar', '--texto');
  assert.equal(r.code, 0);
  assert.match(r.out, /Ninguna feature de doc\/design tiene claude-design\.json/);
});

test('sin --comprobar ni --feature sale el uso, y --volver no se junta con --comprobar', (t) => {
  const e = preparar(t);
  const antes = e.arbol();
  for (const args of [[], ['--volver'], ['--comprobar', '--volver', '--feature', 'ventas']]) {
    const r = e.lanzar(...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /Uso: node stitch-migrar\.mjs --comprobar/);
    assert.equal(r.out, '');
  }
  assert.deepEqual(e.arbol(), antes);
});

// ── UC-16805 · Migrar ────────────────────────────────────────────────────

const ENLACE = '<link rel="stylesheet" href="fonts/abc123.css">';
const deshacer = (html) => html.replace(ENLACE, '').replace('<style data-specbox-from="ds/base.css">\n', '$&@import"fonts/abc123.css";');

test('UC-16805 AC-01: la copia para Stitch cambia el @import local por su <link> y ni un byte más', () => {
  const original = vista('<p>Ñandú €</p>\r\n', '.a{content:"@import"}\n');
  const copia = copiaParaStitch(original);
  assert.ok(copia.includes(`${ENLACE}<style data-specbox-from="ds/base.css">\n\n.a{`), copia);
  assert.ok(copia.startsWith(AVISO), 'el <link> comentado no se toca');
  assert.equal(deshacer(copia), original);
});

test('UC-16805 AC-01: cada forma de @import da su <link>, en orden y con su media', () => {
  const casos = [
    ['<style>/* a; */ @import url(a.css);\n@import \'b.css\' screen and (min-width: 1px);@import url( "c.css?x=1&y" ) ;.x{}</style >',
      '<link rel="stylesheet" href="a.css"><link rel="stylesheet" href="b.css" media="screen and (min-width: 1px)"><link rel="stylesheet" href="c.css?x=1&amp;y"><style>/* a; */ \n.x{}</style >'],
    ['<style media="print">@import"a.css"</style>', '<link rel="stylesheet" href="a.css" media="print"><style media="print"></style>'],
    ['<style>@import"https://x.invalid/a.css";@layer base;@import"b.css";</style>', '<link rel="stylesheet" href="b.css"><style>@import"https://x.invalid/a.css";@layer base;</style>'],
    ['<STYLE>@charset "utf-8";@IMPORT"a.css";</STYLE>', '<link rel="stylesheet" href="a.css"><STYLE>@charset "utf-8";</STYLE>'],
  ];
  for (const [html, copia] of casos) assert.equal(copiaParaStitch(html), copia);
});

test('UC-16805 AC-01: lo que no es un @import del principio de un <style> se queda igual', () => {
  for (const html of [
    '<style>.a{}@import"a.css";</style>', '<style>/* @import"a.css"; */.a{}</style>', '<!-- <style>@import"a.css";</style> -->',
    '<script>const c = \'<style>@import"a.css";\';</script>', '<style>@import"a.css" layer(x);@import"b.css" supports(display: grid);</style>',
    '<style>@import"a.css"\n.a{color:red}</style>', '<style>@import"data:text/css,";</style>', '<link rel="stylesheet" href="a.css"><p>@import"a.css";</p>',
  ]) assert.equal(copiaParaStitch(html), html);
});

const STITCH = join(dirname(SCRIPT), 'stitch.mjs');
const FUENTE = { 'canvas/resumen-b.dc.html': '<x-dc>fuente</x-dc>', 'canvas.html': '<p>lienzo</p>' };
const copiaDe = (f) => ({ registro: f.registro, ficheros: { ...f.ficheros, ...FUENTE } });

// Un proyecto Canvas simulado, con lo que ya haya en él.
function conProyecto(t, { features = { ventas: VENTAS }, estado = {} } = {}) {
  const e = preparar(t, Object.fromEntries(Object.entries(features).map(([n, f]) => [n, copiaDe(f)])));
  const poner = (cambios) => e.escribir('stitch/estado.json', JSON.stringify({ ...JSON.parse(readFileSync(join(e.raiz, 'stitch/estado.json'), 'utf8')), ...cambios }));
  poner({ proyectos: { 88: { title: 'P', projectType: 'DESIGN_V2' } }, ...estado });
  e.escribir('.claude/settings.local.json', JSON.stringify({ stitch: { projectId: '88', projectType: 'canvas' }, veg: { providers: ['claude_design'] } }));
  const enStitch = (ruta) => join(e.raiz, 'stitch/ficheros/88/screens/ventas', ruta);
  const orden = (...fijos) => (code, ...args) => {
    const r = e.lanzar(...fijos, '--feature', 'ventas', ...args);
    assert.equal(r.code, code, r.err + r.out);
    return args.includes('--texto') ? r.out : JSON.parse(r.out);
  };
  return {
    ...e,
    poner,
    enStitch,
    migrar: orden(),
    volver: orden('--volver'),
    stitch: (...args) => {
      const r = spawnSync(process.execPath, [STITCH, ...args], {
        cwd: e.raiz, encoding: 'utf8', env: { ...process.env, SPECBOX_STITCH_BIN: FALSO, STITCH_FALSO_DIR: join(e.raiz, 'stitch'), SPECBOX_STITCH_ESPERA: '1,50' },
      });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      return JSON.parse(r.stdout);
    },
    registro: () => JSON.parse(readFileSync(join(e.raiz, BRIEFS, 'stitch.json'), 'utf8')),
    leer: (f) => readFileSync(join(e.raiz, BRIEFS, f), 'utf8'),
    mensajes: () => readFileSync(join(e.raiz, 'stitch/llamadas.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((a) => a[0] === 'create' && a[1] === 'message').map((a) => a[2]),
    nodos: () => JSON.parse(readFileSync(join(e.raiz, 'stitch/estado.json'), 'utf8')).nodos?.[88] ?? [],
    // Las escrituras en Stitch desde la última vez que se miró.
    escrituras: () => {
      const log = join(e.raiz, 'stitch/llamadas.jsonl');
      const lineas = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
      rmSync(log, { force: true });
      return lineas.filter(([verbo]) => !['get', 'find', 'status', '--version'].includes(verbo)).map(([verbo, , ruta]) => `${verbo} ${ruta.replace('screens/ventas/', '')}`);
    },
    disco: () => e.arbol().filter(([ruta, , c]) => ruta.startsWith('doc/') && c !== 'carpeta' && !ruta.endsWith('stitch.json')),
  };
}

// Una corrección en la que el agente guarda estos ficheros.
function corregir(e, pantalla, ficheros, cambios = 'Más aire.') {
  e.poner({ turnos: [{ ficheros }] });
  e.escribir('DESIGN.md', '# Sistema');
  e.escribir('cambios.md', cambios);
  return e.stitch('corregir', '--feature', 'ventas', '--pantalla', pantalla, '--cambios', 'cambios.md', '--design-md', 'DESIGN.md');
}

const ids = (lista) => lista.map((x) => (x.estado ? `${x.id}@${x.estado}` : x.id));
const TODOS = ['resumen-b.dc.html', 'resumen-b-390.dc.html', 'resumen-b.dc.html@vacio', 'resumen-b.dc.html@error', 'pedidos-a.dc.html', 'pedidos-a-390.dc.html'];

test('UC-16805 AC-01: guarda cada artboard con su título, su ancho, sus fuentes y sus imágenes', (t) => {
  const e = conProyecto(t, { estado: { nodos: { 88: [{ id: 'node_1', sourceUri: 'otra.html', type: 'screen', width: 10, height: 500, x: 0, y: 100 }] } } });
  const r = e.migrar(0);
  assert.deepEqual([r.estado, ids(r.subidos), r.no_subidos, r.avisos], ['migrada', TODOS, [], []]);
  assert.equal(r.proyecto.url, 'https://stitch.google.com/projects/88');
  for (const f of ['fonts/abc123.css', 'assets/papel.png', 'assets/logo.png']) assert.deepEqual(readFileSync(e.enStitch(f)), readFileSync(join(e.raiz, BRIEFS, f)), f);
  for (const f of ['resumen-b', 'resumen-b-390', 'resumen-b@vacio', 'resumen-b@error', 'pedidos-a', 'pedidos-a-390']) {
    const subido = readFileSync(e.enStitch(`${f}.html`), 'utf8');
    assert.ok(subido.includes(ENLACE), f);
    assert.equal(deshacer(subido), readFileSync(join(e.raiz, BRIEFS, `${f}.html`), 'utf8'), f);
  }
  assert.deepEqual(e.nodos().slice(1).map((n) => [n.title, n.width, n.height, n.x, n.y]), [
    ['resumen-b · 1440 px', 1440, 1217, 0, 1000], ['resumen-b-390 · 390 px', 390, 2267, 1540, 1000],
    ['resumen-b · 1440 px · vacio', 1440, 1217, 2030, 1000], ['resumen-b · 1440 px · error', 1440, 1217, 3570, 1000],
    ['pedidos-a · 1440 px', 1440, 884, 0, 3367], ['pedidos-a-390 · 390 px', 390, 884, 1540, 3367],
  ]);
  assert.ok(!JSON.stringify(r).includes('<'), 'el informe no lleva HTML');
});

test('los estados suben junto a su pantalla', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  const { estados, ...a } = e.registro().artboards['resumen-b.dc.html'];
  const nodo = e.nodos().find((n) => n.sourceUri === 'screens/ventas/resumen-b@vacio.html');
  assert.deepEqual([nodo.title, nodo.width, nodo.height, nodo.y], ['resumen-b · 1440 px · vacio', a.ancho, a.alto, a.y]);
  assert.deepEqual([estados.vacio.marco, estados.vacio.fichero], [nodo.id, nodo.sourceUri]);
  assert.ok(estados.error.subido && estados.error.huella && estados.error.huella_disco);
});

test('UC-16805 AC-02: las pantallas nuevas van a Stitch y las demás features siguen en el lienzo de Claude', (t) => {
  const e = conProyecto(t, { features: { ventas: VENTAS, cobros: VENTAS } });
  e.migrar(0);
  assert.equal(e.stitch('proveedor', '--feature', 'ventas').proveedor, 'stitch');
  assert.equal(e.stitch('proveedor', '--feature', 'cobros').proveedor, 'claude_design');
  const { pantallas, historial } = e.registro();
  const { huella, vista: huellas, bytes, actualizado, ...p } = pantallas['resumen-b'];
  assert.deepEqual(p, {
    titulo: 'Resumen · B', ucs: ['UC-1'], brief: `${BRIEFS}/resumen.brief.md`, direccion: `${BRIEFS}/resumen.direction.md`, estado: 'hecha', motivo: null,
    origen: 'claude_design', fichero: 'screens/ventas/resumen-b.html', movil: 'screens/ventas/resumen-b-390.html', marcos: { 1440: e.nodos()[0].id, 390: e.nodos()[1].id },
  });
  assert.equal(bytes, statSync(e.enStitch('resumen-b.html')).size);
  assert.ok(huella && huellas[1440] && huellas[390] && actualizado);
  assert.deepEqual(historial.map(({ fecha, ...h }) => h), [{ accion: 'migrada', detalle: '4 artboards y 2 estados', de: 'claude_design', a: 'stitch', proveedor: 'stitch' }]);

  e.escribir('pantallas.json', JSON.stringify([{ titulo: 'Cobros', brief: `${BRIEFS}/resumen.brief.md`, direccion: `${BRIEFS}/resumen.direction.md` }]));
  e.escribir('DESIGN.md', '# Sistema');
  e.escribir('cambios.md', 'Más aire.');
  assert.deepEqual(e.stitch('encargo', '--feature', 'ventas', '--screens', 'pantallas.json', '--design-md', 'DESIGN.md').hechas.map((h) => h.slug), ['cobros']);
  assert.deepEqual(e.stitch('corregir', '--feature', 'ventas', '--pantalla', 'pedidos-a', '--cambios', 'cambios.md', '--design-md', 'DESIGN.md').hechas.map((h) => h.slug), ['pedidos-a']);
});

test('UC-16805 AC-03 y AC-04: los documentos, las vistas, el lienzo y su registro quedan idénticos', (t) => {
  const e = conProyecto(t);
  e.escribir('DESIGN.md', '# Sistema');
  const antes = e.disco();
  assert.ok(['resumen.brief.md', 'resumen.direction.md', 'resumen.verify.md', 'claude-design.json', 'canvas/resumen-b.dc.html'].every((f) => antes.some(([ruta]) => ruta === `${BRIEFS}/${f}`)));
  e.migrar(0, '--design-md', 'DESIGN.md');
  assert.deepEqual(e.disco(), antes);
  assert.equal(readFileSync(join(e.raiz, 'stitch/ficheros/88/DESIGN.md'), 'utf8'), '# Sistema');
});

test('UC-16805 AC-05: si la subida falla a medias sigue con Claude Design y nombra lo que no subió', (t) => {
  const e = conProyecto(t, { estado: { fallos: { 'add node': [null, { code: 'NETWORK_ERROR' }] } } });
  const r = e.migrar(1);
  assert.deepEqual([r.estado, r.proveedor, ids(r.no_subidos)], ['sin terminar', 'claude_design', ['resumen-b-390.dc.html']]);
  assert.equal(r.no_subidos[0].titulo, 'resumen-b-390 · 390 px');
  assert.match(r.no_subidos[0].motivo, /NETWORK_ERROR/);
  assert.equal(e.registro().proveedor, undefined);
  assert.equal(e.stitch('proveedor', '--feature', 'ventas').proveedor, 'claude_design');
});

test('UC-16805 AC-05: con la sesión caducada o sin cupo para, y nombra también lo que no ha intentado', (t) => {
  for (const [code, orden] of [['AUTH_FAILED', 'stitch login'], ['RATE_LIMITED', undefined]]) {
    const e = conProyecto(t, { estado: { fallos: { 'add node': [null, { code }] } } });
    const r = e.migrar(1);
    assert.deepEqual([ids(r.subidos), ids(r.no_subidos), r.orden], [TODOS.slice(0, 1), TODOS.slice(1), orden]);
    assert.match(r.no_subidos.at(-1).motivo, /^no se ha intentado: /);
  }
});

test('el reintento sube solo lo que falta', (t) => {
  const e = conProyecto(t, { estado: { fallos: { 'add node': [null, { code: 'NETWORK_ERROR' }] } } });
  e.migrar(1);
  const sitios = e.registro().artboards;
  e.escrituras();
  // Mientras tanto cambia uno en el disco y alguien borra otro en Stitch.
  e.escribir(`${BRIEFS}/pedidos-a.html`, vista('<p>Otro</p>'));
  rmSync(e.enStitch('resumen-b@error.html'));
  const r = e.migrar(0);
  assert.deepEqual(e.escrituras(), ['add resumen-b-390.html', 'save resumen-b@error.html', 'add resumen-b@error.html', 'save pedidos-a.html']);
  assert.deepEqual([r.estado, r.ya_estaban.length, r.avisos], ['migrada', 3, []]);
  assert.match(readFileSync(e.enStitch('pedidos-a.html'), 'utf8'), /<p>Otro<\/p>/);
  const nodo = e.nodos().find((n) => n.sourceUri.endsWith('resumen-b-390.html'));
  assert.deepEqual([nodo.x, nodo.y], [sitios['resumen-b-390.dc.html'].x, sitios['resumen-b-390.dc.html'].y], 'en el sitio que tenía reservado');
});

test('una pantalla editada en Stitch no se pisa', (t) => {
  const e = conProyecto(t, { estado: { fallos: { 'add node': [null, { code: 'NETWORK_ERROR' }] } } });
  e.migrar(1);
  writeFileSync(e.enStitch('pedidos-a.html'), '<p>A mano</p>');
  writeFileSync(e.enStitch('fonts/abc123.css'), '.a{}');
  e.escribir(`${BRIEFS}/pedidos-a.html`, vista('<p>Otro</p>'));
  const r = e.migrar(0);
  assert.equal(readFileSync(e.enStitch('pedidos-a.html'), 'utf8'), '<p>A mano</p>');
  assert.equal(readFileSync(e.enStitch('fonts/abc123.css'), 'utf8'), '.a{}');
  assert.equal(r.estado, 'migrada');
  assert.deepEqual(r.avisos.map((a) => a.split(' ')[0]), ['screens/ventas/fonts/abc123.css', 'screens/ventas/pedidos-a.html']);
  assert.equal(e.registro().pantallas['pedidos-a'].bytes, '<p>A mano</p>'.length);
});

test('un fichero de Stitch que no puso la migración no se pisa, y su artboard sale sin subir', (t) => {
  const e = conProyecto(t);
  e.escribir('stitch/ficheros/88/screens/ventas/pedidos-a.html', '<p>De otro</p>');
  const r = e.migrar(1);
  assert.deepEqual(ids(r.no_subidos), ['pedidos-a.dc.html']);
  assert.match(r.no_subidos[0].motivo, /ya hay otro screens\/ventas\/pedidos-a\.html/);
  assert.equal(readFileSync(e.enStitch('pedidos-a.html'), 'utf8'), '<p>De otro</p>');
});

test('UC-16805 AC-07: migrar otra vez no sube nada y dice «ya migrada»', (t) => {
  const e = conProyecto(t);
  e.escribir('DESIGN.md', '# Sistema');
  e.migrar(0);
  e.escrituras();
  const antes = e.arbol().filter(([ruta]) => ruta !== 'stitch');
  const r = e.migrar(0, '--design-md', 'DESIGN.md');
  assert.deepEqual([r.estado, r.proveedor, r.subidos], ['ya migrada', 'stitch', []]);
  assert.match(e.migrar(0, '--texto'), /^ventas · ya migrada · /);
  assert.deepEqual(e.arbol().filter(([ruta]) => ruta !== 'stitch'), antes, 'ni una llamada ni un fichero');
});

test('con un artboard al que le falta un fichero no se da por migrada, salvo con --sin-los-que-faltan', (t) => {
  const e = conProyecto(t, { features: { ventas: ventas(undefined, { 'assets/logo.png': null }) } });
  const r = e.migrar(1);
  assert.deepEqual([r.proveedor, ids(r.no_subidos)], ['claude_design', [TODOS[0], TODOS[2], TODOS[3]]]);
  assert.match(e.migrar(1, '--texto'), /Sin subir: resumen-b\.dc\.html \(resumen-b · 1440 px\): falta assets\/logo\.png/);
  const sin = e.migrar(0, '--sin-los-que-faltan');
  assert.equal(sin.estado, 'migrada');
  assert.match(sin.avisos[0], /resumen-b-390\.html no tiene su artboard de 1440/);
  assert.deepEqual([ids(e.registro().sin_subir), Object.keys(e.registro().pantallas)], [[TODOS[0], TODOS[2], TODOS[3]], ['pedidos-a']]);
  assert.equal(e.migrar(0).estado, 'ya migrada');
  // Arreglado, la misma orden sube lo que se dejó fuera.
  e.escribir(`${BRIEFS}/assets/logo.png`, 'PNG');
  assert.deepEqual(ids(e.migrar(0).subidos), [TODOS[0], TODOS[2], TODOS[3]]);
  assert.deepEqual([e.registro().sin_subir, Object.keys(e.registro().pantallas)], [[], ['pedidos-a', 'resumen-b']]);
});

test('un estado al que le falta un fichero se nombra, pero no impide migrar', (t) => {
  const r = conProyecto(t, { features: { ventas: ventas(undefined, { 'resumen-b@vacio.html': null }) } }).migrar(0);
  assert.deepEqual([r.estado, ids(r.no_subidos)], ['migrada', ['resumen-b.dc.html@vacio']]);
});

test('la primera pantalla de un lienzo, Main, se migra con su 390 y se puede corregir', (t) => {
  const main = ventas((r) => {
    r.pantallas['Main.dc.html'].brief = `${BRIEFS}/resumen.brief.md`;
    r.artboards = { 'Main.dc.html': artboard('Main', 1440), 'resumen-b-390.dc.html': r.artboards['resumen-b-390.dc.html'] };
  }, { 'Main.html': vista() });
  const e = conProyecto(t, { features: { ventas: main } });
  assert.deepEqual(e.migrar(0).avisos, []);
  assert.deepEqual(Object.keys(e.registro().pantallas.Main.marcos), ['390', '1440']);
  const r = corregir(e, 'Main', { 'screens/ventas/Main.html': '<html><body>Escritorio nuevo</body></html>', 'screens/ventas/resumen-b-390.html': '<html><body>Móvil nuevo</body></html>' });
  assert.deepEqual(r.hechas[0].vistas, [`${BRIEFS}/Main.html`, `${BRIEFS}/resumen-b-390.html`]);
  assert.match(e.leer('Main.html'), /Escritorio nuevo/);
  assert.match(e.leer('resumen-b-390.html'), /Móvil nuevo/);
});

test('al corregir una pantalla migrada, la de móvil conserva su propio diseño', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  const [escritorio, movil] = ['resumen-b.html', 'resumen-b-390.html'].map((f) => `screens/ventas/${f}`);
  const movilDeStitch = () => readFileSync(e.enStitch('resumen-b-390.html'), 'utf8');
  const antes = { movil: movilDeStitch(), vista: e.leer('resumen-b-390.html') };

  // Solo cambia la de escritorio: la de móvil se queda igual en Stitch, y no es una copia.
  corregir(e, 'resumen-b', { [escritorio]: '<html><body>Escritorio nuevo</body></html>' });
  assert.equal(movilDeStitch(), antes.movil);
  assert.match(e.leer('resumen-b.html'), /Escritorio nuevo/);
  assert.doesNotMatch(e.leer('resumen-b-390.html'), /Escritorio nuevo/);
  const texto = e.mensajes().at(-1);
  assert.ok(texto.includes(escritorio) && texto.includes(movil), 'el encargo nombra las dos páginas');
  assert.doesNotMatch(texto, /Una sola página HTML/);

  // Solo cambia la de móvil: también cuenta como corregida.
  const r = corregir(e, 'resumen-b', { [movil]: '<html><body>Móvil nuevo</body></html>' }, 'Solo en móvil.');
  assert.deepEqual(r.hechas.map((h) => h.slug), ['resumen-b']);
  assert.match(e.leer('resumen-b-390.html'), /Móvil nuevo/);
  assert.match(e.leer('resumen-b.html'), /Escritorio nuevo/);
  assert.equal(e.nodos().length, 6, 'no pone marcos nuevos');
});

test('antes de subir nada: herramienta, proyecto, DESIGN.md y algo que subir', (t) => {
  const sinSesion = conProyecto(t, { estado: { authenticated: false } });
  assert.equal(sinSesion.migrar(2).orden, 'stitch login');
  const rechazada = conProyecto(t, { estado: { fallos: { 'get project': [{ code: 'AUTH_FAILED' }] } } });
  assert.equal(rechazada.migrar(2).orden, 'stitch login');

  const casos = [
    [conProyecto(t, { estado: { proyectos: {} } }), [], /El proyecto 88 .* no existe/],
    [conProyecto(t, { estado: { proyectos: { 88: { title: 'P' } } } }), [], /no es de tipo Canvas/],
    [conProyecto(t), ['--design-md', 'no-esta.md'], /no-esta\.md no existe/],
    [conProyecto(t, { features: { ventas: { registro: { version: 1 } } } }), [], /ningún artboard importado: antes, \/design-review import ventas/],
    [conProyecto(t, { features: { ventas: ventas(undefined, { 'fonts/abc123.css': null }) } }), [], /No sube ningún artboard de «ventas»: resumen-b\.dc\.html, falta fonts\/abc123\.css/],
    [conProyecto(t, { features: {} }), [], /no tiene ningún diseño que migrar/],
    [conProyecto(t, { features: { ventas: { ...VENTAS, ficheros: { ...VENTAS.ficheros, 'stitch.json': '{"version":1,"proyecto":{"id":"77"}}' } } } }), [], /está en el proyecto 77/],
  ];
  for (const [e, args, motivo] of casos) {
    const r = e.lanzar('--feature', 'ventas', ...args);
    assert.equal(r.code, 1, String(motivo));
    assert.match(r.err, motivo);
    assert.deepEqual(e.escrituras(), [], String(motivo));
  }
});

// ── UC-16806 · Volver a Claude Design ────────────────────────────────────

// El registro del lienzo con la huella de cada vista, como la deja el import.
const conHuellas = () => ventas((r) => {
  for (const a of Object.values(r.artboards)) a.huella_vista = createHash('sha256').update(VENTAS.ficheros[a.vista]).digest('hex');
});
const pasos = (e) => e.registro().historial.filter((h) => ['migrada', 'vuelta'].includes(h.accion));
const ESCRITORIO = 'screens/ventas/resumen-b.html';
const soloEscritorio = (e) => corregir(e, 'resumen-b', { [ESCRITORIO]: '<html><body>Escritorio nuevo</body></html>' });

test('UC-16806 AC-01: al volver, /plan usa el lienzo de Claude y en Stitch no cambia nada', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  e.escrituras();
  const { proveedor, historial, ...antes } = e.registro();
  const [disco, stitch] = [e.disco(), e.arbol().filter(([ruta]) => ruta.startsWith('stitch/'))];
  const r = e.volver(0);
  assert.equal(e.llamadas(), false, 'ni una llamada a Stitch');
  assert.deepEqual([r.estado, r.proveedor, r.lienzo, r.solo_en_stitch, r.cambiadas_en_stitch], ['devuelta', 'claude_design', 'https://claude.ai/artifact/inventado', [], []]);
  assert.deepEqual(e.disco(), disco);
  assert.deepEqual(e.arbol().filter(([ruta]) => ruta.startsWith('stitch/')), stitch);
  const { proveedor: ahora, historial: h, ...despues } = e.registro();
  assert.deepEqual([proveedor, ahora, h.length], ['stitch', 'claude_design', historial.length + 1]);
  assert.deepEqual(despues, antes, 'del registro solo cambian el proveedor y el historial');
  assert.equal(e.stitch('proveedor', '--feature', 'ventas').proveedor, 'claude_design');
});

test('UC-16806 AC-02: migrar, volver y migrar quedan apuntados, y la segunda vez no sube nada', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  e.volver(0);
  e.escrituras();
  const r = e.migrar(0);
  assert.deepEqual([r.estado, r.subidos, r.ya_estaban.length, r.avisos], ['migrada', [], 6, []]);
  assert.deepEqual(e.escrituras(), []);
  assert.deepEqual(pasos(e).map((h) => [h.accion, h.de, h.a, h.proveedor]), [
    ['migrada', 'claude_design', 'stitch', 'stitch'], ['vuelta', 'stitch', 'claude_design', 'claude_design'], ['migrada', 'claude_design', 'stitch', 'stitch'],
  ]);
  assert.ok(pasos(e).every((h) => !Number.isNaN(Date.parse(h.fecha)) && h.detalle));
  assert.equal(e.stitch('proveedor', '--feature', 'ventas').proveedor, 'stitch');
});

test('al volver nombra las pantallas que solo estan en Stitch', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  e.escribir('pantallas.json', JSON.stringify([{ titulo: 'Cobros', brief: `${BRIEFS}/resumen.brief.md`, direccion: `${BRIEFS}/resumen.direction.md` }]));
  e.escribir('DESIGN.md', '# Sistema');
  e.stitch('encargo', '--feature', 'ventas', '--screens', 'pantallas.json', '--design-md', 'DESIGN.md');
  // Una que el agente no llegó a hacer no está en Stitch.
  const registro = e.registro();
  registro.pantallas.pagos = { titulo: 'Pagos', estado: 'pendiente', fichero: 'screens/ventas/pagos.html' };
  e.escribir(`${BRIEFS}/stitch.json`, JSON.stringify(registro));
  const r = e.volver(0);
  assert.deepEqual(r.solo_en_stitch, [{ pantalla: 'cobros', titulo: 'Cobros', fichero: 'screens/ventas/cobros.html', vistas: [`${BRIEFS}/cobros.html`, `${BRIEFS}/cobros-390.html`] }]);
  assert.ok(existsSync(e.enStitch('cobros.html')) && r.solo_en_stitch[0].vistas.every((v) => existsSync(join(e.raiz, v))), 'siguen en los dos sitios');
  assert.match(e.volver(0, '--texto'), /Solo en Stitch: Cobros · screens\/ventas\/cobros\.html · doc\/design\/ventas\/cobros\.html/);
});

test('al volver dice qué vistas ya no son las del lienzo y cómo traerlas', (t) => {
  const e = conProyecto(t, { features: { ventas: conHuellas() } });
  e.migrar(0);
  soloEscritorio(e);
  const r = e.volver(0);
  // `corregir` reescribe las dos vistas de la pantalla.
  assert.deepEqual(r.cambiadas_en_stitch.map((c) => [c.id, c.antes, c.orden]), [
    ['resumen-b.dc.html', `borra ${BRIEFS}/resumen-b.html`, '/design-review import ventas resumen-b.dc.html'],
    ['resumen-b-390.dc.html', `borra ${BRIEFS}/resumen-b-390.html`, '/design-review import ventas resumen-b-390.dc.html'],
  ]);
  assert.match(e.volver(0, '--texto'), /resumen-b\.dc\.html.*: borra doc\/design\/ventas\/resumen-b\.html y lanza \/design-review import ventas resumen-b\.dc\.html/);

  // El import no mira el contenido de la vista: si no se borra antes, la da por igual.
  const id = 'resumen-b.dc.html';
  const estado = () => planImport({
    boards: { [id]: {} }, approved: [id], prints: { [id]: 'h' }, previous: JSON.parse(e.leer('claude-design.json')), exists: (f) => existsSync(join(e.raiz, BRIEFS, f)),
  }).estados[id];
  assert.equal(estado(), 'igual');
  rmSync(join(e.raiz, BRIEFS, 'resumen-b.html'));
  assert.equal(estado(), 'cambiado');
});

test('sin la huella de la vista en el lienzo, se compara con la que se subió', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  e.escribir(`${BRIEFS}/pedidos-a.html`, vista('<p>Otro</p>'));
  assert.deepEqual(ids(e.volver(0).cambiadas_en_stitch), ['pedidos-a.dc.html']);
});

test('tras corregir y volver, migrar no sube a Stitch las vistas que salieron de allí', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  soloEscritorio(e);
  const movil = readFileSync(e.enStitch('resumen-b-390.html'), 'utf8');
  e.volver(0);
  e.escrituras();
  const r = e.migrar(0);
  assert.deepEqual([r.estado, r.subidos, e.escrituras()], ['migrada', [], []]);
  assert.deepEqual(r.avisos, [`${ESCRITORIO} ha cambiado en Stitch desde que se subió: se queda el de Stitch.`]);
  assert.equal(readFileSync(e.enStitch('resumen-b-390.html'), 'utf8'), movil);
});

test('si la página cambió en Stitch y también en el disco, el aviso dice cuál se queda y cómo poner la otra', (t) => {
  const e = conProyecto(t);
  e.migrar(0);
  soloEscritorio(e);
  e.volver(0);
  e.escribir(`${BRIEFS}/resumen-b.html`, vista('<p>Del lienzo</p>'));
  const { avisos } = e.migrar(0);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /^screens\/ventas\/resumen-b\.html ha cambiado en Stitch .*: se queda el de Stitch\. El del disco también ha cambiado: .*bórralo en Stitch, .*--volver.* migra otra vez/);
  assert.match(readFileSync(e.enStitch('resumen-b.html'), 'utf8'), /Escritorio nuevo/);

  // Lo que dice el aviso funciona.
  rmSync(e.enStitch('resumen-b.html'));
  e.volver(0);
  assert.deepEqual(ids(e.migrar(0).subidos), ['resumen-b.dc.html']);
  assert.match(readFileSync(e.enStitch('resumen-b.html'), 'utf8'), /Del lienzo/);
});

test('volver sin lienzo, o con un encargo del agente sin recoger, da error y no toca nada', (t) => {
  const sinLienzo = conProyecto(t, { features: { ventas: { ficheros: { 'stitch.json': '{"version":1,"proveedor":"stitch"}' } } } });
  const conTurno = conProyecto(t, { features: { ventas: { ...VENTAS, ficheros: { ...VENTAS.ficheros, 'stitch.json': JSON.stringify({
    version: 1, proveedor: 'stitch', turno: { tipo: 'correccion', pantalla: 'cobros' }, pantallas: { cobros: { titulo: 'Cobros' } }, historial: [],
  }) } } } });
  for (const [e, motivo] of [[sinLienzo, /no tiene adónde volver: no está doc\/design\/ventas\/claude-design\.json/], [conTurno, /sin recoger, el de «Cobros»\. Repite antes la misma orden, «stitch\.mjs corregir»/]]) {
    const antes = e.arbol();
    const r = e.lanzar('--volver', '--feature', 'ventas');
    assert.equal(r.code, 1, String(motivo));
    assert.match(r.err, motivo);
    assert.deepEqual(e.arbol(), antes, String(motivo));
  }
});

test('volver una feature que ya está en Claude Design lo dice y no apunta otra vuelta', (t) => {
  const e = conProyecto(t);
  const nunca = e.arbol();
  assert.equal(e.volver(0).estado, 'ya estaba');
  assert.deepEqual(e.arbol(), nunca, 'sin migrar no se crea el registro');
  e.migrar(0);
  e.volver(0);
  const antes = e.arbol();
  const r = e.volver(0);
  assert.deepEqual([r.estado, r.proveedor], ['ya estaba', 'claude_design']);
  assert.match(r.mensaje, /ya está en Claude Design/);
  assert.deepEqual(e.arbol(), antes);
});
