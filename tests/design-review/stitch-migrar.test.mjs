/**
 * UC-16804 (US-168): antes de migrar una feature de Claude Design a Stitch, se ve qué pasaría.
 *
 * - AC-01: `--comprobar` muestra por feature sus artboards, briefs, direcciones y verificaciones y lo que
 *   pasaría con cada uno, sin cambiar ningún fichero ni llamar a Stitch.
 * - AC-02: avisa de cada artboard al que le falta un fichero y deja fuera de la subida solo esos.
 *
 * Nunca se lanza la herramienta de verdad: SPECBOX_STITCH_BIN apunta a la simulada.
 *
 * Ejecutar: node --test tests/design-review/stitch-migrar.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dependencias, inventario } from '../../.claude/skills/design-review/scripts/lib/migracion.mjs';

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

test('migrar y volver todavía no están: sin --comprobar sale el uso', (t) => {
  const e = preparar(t);
  for (const args of [['--feature', 'ventas'], ['--volver', '--feature', 'ventas'], []]) {
    const r = e.lanzar(...args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /Uso: node stitch-migrar\.mjs --comprobar/);
    assert.equal(r.out, '');
  }
});
