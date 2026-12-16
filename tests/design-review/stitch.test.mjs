/**
 * UC-16801 (US-168): con el proveedor Stitch, /visual-setup deja un proyecto Canvas con el DESIGN.md del
 * sistema.
 *
 * - AC-01: el proyecto es de tipo Canvas y su DESIGN.md es idéntico al del proyecto.
 * - AC-02: sin la herramienta o sin sesión no se crea nada y sale la orden exacta que falta.
 * - AC-03: con un proyecto antiguo configurado se crea uno Canvas, el id antiguo se conserva en otra clave
 *   y sale su enlace para actualizarlo en la web.
 *
 * Nunca se lanza la herramienta de verdad: SPECBOX_STITCH_BIN apunta siempre a la simulada
 * (`fixtures/stitch-falso.mjs`) o a una ruta que no existe.
 *
 * Ejecutar: node --test tests/design-review/stitch.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { proveedorDe } from '../../.claude/skills/design-review/scripts/lib/proveedor.mjs';
import { comentarios, resolver } from '../../.claude/skills/design-review/scripts/lib/stitch-comentarios.mjs';
import { corregir, encargo, textoEncargo } from '../../.claude/skills/design-review/scripts/lib/stitch-pantallas.mjs';
import { autocontener, rutaLocal, vista } from '../../.claude/skills/design-review/scripts/lib/stitch-vista.mjs';
import { binario, comprobar, esAnterior, llamar, sha256 } from '../../.claude/skills/design-review/scripts/lib/stitch-cli.mjs';
import { escribirConfiguracion, guardarFichero, leerConfiguracion, leerFichero, proyecto } from '../../.claude/skills/design-review/scripts/stitch.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const FALSO = join(aqui, 'fixtures', 'stitch-falso.mjs');
const SCRIPT = join(aqui, '..', '..', '.claude', 'skills', 'design-review', 'scripts', 'stitch.mjs');
const NO_EXISTE = join(aqui, 'fixtures', 'no-existe', 'stitch.mjs');

const INSTALAR = 'npm install -g @google/stitch@latest';
const TITULO = 'Panadería Ñandú';
// Con tildes, un CRLF y sin salto final: si algo lo recodifica, la huella cambia.
const DESIGN_MD = Buffer.from('---\nname: Panadería Ñandú\r\n---\n\n## Overview\n\nUn solo acento: «tinta» #1A1B1E', 'utf8');

process.env.SPECBOX_STITCH_BIN = FALSO;

// Una carpeta con su «Stitch», su DESIGN.md y, si se da, su configuración.
function preparar(t, { estado = {}, config, designMd = DESIGN_MD } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'stitch-canvas-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const dir = join(raiz, 'stitch');
  const settings = join(raiz, '.claude', 'settings.local.json');
  const ruta = join(raiz, 'DESIGN.md');
  mkdirSync(dir);
  writeFileSync(join(dir, 'estado.json'), JSON.stringify(estado));
  if (designMd !== null) writeFileSync(ruta, designMd);
  if (config !== undefined) {
    mkdirSync(dirname(settings));
    writeFileSync(settings, typeof config === 'string' ? config : JSON.stringify(config));
  }
  process.env.STITCH_FALSO_DIR = dir;
  process.env.SPECBOX_STITCH_BIN = FALSO;
  const llamadas = () => (existsSync(join(dir, 'llamadas.jsonl'))
    ? readFileSync(join(dir, 'llamadas.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    : []);
  return {
    raiz,
    dir,
    settings,
    ruta,
    llamadas,
    veces: (orden) => llamadas().filter((a) => a.slice(0, 2).join(' ') === orden).length,
    leerEstado: () => JSON.parse(readFileSync(join(dir, 'estado.json'), 'utf8')),
    cambiarEstado: (cambios) => writeFileSync(join(dir, 'estado.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(dir, 'estado.json'), 'utf8')), ...cambios })),
    enStitch: (id, fichero = 'DESIGN.md') => readFileSync(join(dir, 'ficheros', id, fichero)),
    ponerEnStitch: (id, contenido, fichero = 'DESIGN.md') => {
      mkdirSync(join(dir, 'ficheros', id), { recursive: true });
      writeFileSync(join(dir, 'ficheros', id, fichero), contenido);
    },
    leerConfig: () => JSON.parse(readFileSync(settings, 'utf8')),
    proyecto: (mas = {}) => proyecto({ designMd: ruta, title: TITULO, settings, ...mas }),
    lanzar: (args, env = {}) => {
      const r = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: raiz, encoding: 'utf8', timeout: 30_000, env: { ...process.env, SPECBOX_STITCH_BIN: FALSO, STITCH_FALSO_DIR: dir, ...env },
      });
      return { code: r.status, out: r.stdout, err: r.stderr };
    },
  };
}

const ARGS = ['proyecto', '--design-md', 'DESIGN.md', '--title', TITULO];
const CANVAS = { title: 'Panadería', projectType: 'DESIGN_V2' };
const ANTIGUO = { title: 'Panadería de antes', projectType: 'PROJECT_DESIGN' };

// ── AC-01 ────────────────────────────────────────────────────────────────

test('AC-01 crea un proyecto Canvas con el DESIGN.md idéntico al del proyecto', (t) => {
  const e = preparar(t);
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 0, r.err);
  const res = JSON.parse(r.out);
  assert.deepEqual(res, {
    proyecto: { id: '1001', titulo: TITULO, tipo: 'canvas', url: 'https://stitch.google.com/projects/1001' },
    creado: true,
    design_md: { ruta: 'DESIGN.md', huella: sha256(DESIGN_MD), guardado: true, identico: true },
    configuracion: { fichero: '.claude/settings.local.json', cambios: { projectId: '1001', projectType: 'canvas' } },
    antiguo: null,
    avisos: [],
  });
  assert.equal(e.leerEstado().proyectos['1001'].projectType, 'DESIGN_V2');
  assert.ok(e.enStitch('1001').equals(DESIGN_MD), 'los bytes guardados son los del DESIGN.md');
  assert.equal(readFileSync(e.settings, 'utf8'), '{\n  "stitch": {\n    "projectId": "1001",\n    "projectType": "canvas"\n  }\n}\n');
});

test('AC-01 un proyecto creado que no es Canvas es un error con su enlace y no toca la configuración', (t) => {
  const config = '{"stitch":{"deviceType":"DESKTOP"}}';
  const e = preparar(t, { estado: { tipoAlCrear: 'PROJECT_DESIGN' }, config });
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 1);
  assert.match(r.err, /https:\/\/stitch\.google\.com\/projects\/1001/);
  assert.equal(readFileSync(e.settings, 'utf8'), config);
  assert.equal(e.veces('save file'), 0);
});

test('AC-01 si Stitch devuelve otro DESIGN.md del que se guardó, es un error', (t) => {
  const e = preparar(t, { estado: { alterarAlGuardar: true } });
  assert.throws(() => e.proyecto(), /DESIGN\.md.*no es idéntico/);
});

// ── AC-02 ────────────────────────────────────────────────────────────────

for (const [caso, estado, env, orden] of [
  ['sin la herramienta', {}, { SPECBOX_STITCH_BIN: NO_EXISTE }, INSTALAR],
  ['sin sesión de Google', { authenticated: false }, {}, 'stitch login'],
  ['sin la credencial de Canvas', { canvasPresent: false }, {}, 'stitch login'],
  ['con Canvas apagado', { experiments: { loop: true, canvas: false } }, {}, 'stitch enable canvas'],
]) {
  test(`AC-02 ${caso} no crea nada y da la orden exacta`, (t) => {
    const config = '{ "stitch": {"projectId": "77"},\t"otro": 1 }';
    const e = preparar(t, { estado: { ...estado, proyectos: { 77: ANTIGUO } }, config });
    const r = e.lanzar(ARGS, env);
    assert.equal(r.code, 2, r.err);
    const res = JSON.parse(r.out);
    assert.equal(res.ok, false);
    assert.equal(res.orden, orden);
    assert.ok(res.motivo.length > 10);
    assert.equal(e.veces('create project'), 0);
    assert.equal(readFileSync(e.settings, 'utf8'), config, 'la configuración queda byte a byte igual');
  });
}

test('AC-02 sin herramienta y sin configuración previa tampoco crea el fichero de configuración', (t) => {
  const e = preparar(t);
  assert.equal(e.lanzar(ARGS, { SPECBOX_STITCH_BIN: NO_EXISTE }).code, 2);
  assert.equal(existsSync(e.settings), false);
});

test('AC-02 una sesión que status da por buena y Stitch rechaza al crear también pide entrar', (t) => {
  const e = preparar(t, { estado: { fallos: { 'create project': [{ code: 'CANVAS_AUTH_REJECTED' }] } } });
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 2, r.err);
  assert.equal(JSON.parse(r.out).orden, 'stitch login');
  assert.deepEqual(e.leerEstado().proyectos, {});
  assert.equal(existsSync(e.settings), false);
});

// ── AC-03 ────────────────────────────────────────────────────────────────

test('AC-03 con un proyecto antiguo crea uno Canvas, conserva el id antiguo y da su enlace', (t) => {
  const config = { permissions: { allow: ['Bash(ls:*)'] }, stitch: { projectId: '77', deviceType: 'DESKTOP', apiKey: 'clave-inventada' }, veg: { providers: ['stitch'] } };
  const e = preparar(t, { estado: { proyectos: { 77: ANTIGUO } }, config });
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 0, r.err);
  const res = JSON.parse(r.out);
  assert.equal(res.creado, true);
  assert.equal(res.proyecto.id, '1001');
  assert.deepEqual(res.antiguo, { id: '77', url: 'https://stitch.google.com/projects/77' });
  assert.deepEqual(res.configuracion.cambios, { projectId: '1001', projectType: 'canvas', legacyProjectId: '77' });
  assert.deepEqual(e.leerConfig(), { ...config, stitch: { ...config.stitch, projectId: '1001', projectType: 'canvas', legacyProjectId: '77' } });
  assert.ok(!`${r.out}${r.err}`.includes('clave-inventada'), 'no enseña el resto de la configuración');
  assert.deepEqual(e.leerEstado().proyectos['77'], ANTIGUO, 'el antiguo queda como estaba');
});

test('AC-03 un proyecto antiguo sin projectType en su respuesta también es antiguo', (t) => {
  const e = preparar(t, { estado: { proyectos: { 77: { title: 'Viejo' } } }, config: { stitch: { projectId: '77' } } });
  assert.equal(e.proyecto().antiguo.id, '77');
});

test('AC-03 si el antiguo ya se actualizó en la web, lo adopta sin crear otro', (t) => {
  const e = preparar(t, { estado: { proyectos: { 77: CANVAS } }, config: { stitch: { projectId: '77' } } });
  const res = e.proyecto();
  assert.equal(res.creado, false);
  assert.deepEqual(res.configuracion.cambios, { projectType: 'canvas' });
  assert.deepEqual(e.leerConfig(), { stitch: { projectId: '77', projectType: 'canvas' } });
  assert.equal(res.antiguo, null);
  assert.equal(e.veces('create project'), 0);
});

test('AC-03 si el antiguo ya no existe, crea el nuevo, conserva el id y lo avisa', (t) => {
  const e = preparar(t, { config: { stitch: { projectId: '77' } } });
  const res = e.proyecto();
  assert.equal(res.creado, true);
  assert.equal(e.leerConfig().stitch.legacyProjectId, '77');
  assert.match(res.avisos.join('\n'), /77.*ya no existe/);
});

test('AC-03 no pisa otro id antiguo que ya estuviera guardado y lo dice', (t) => {
  const e = preparar(t, { estado: { proyectos: { 77: ANTIGUO } }, config: { stitch: { projectId: '77', legacyProjectId: '55' } } });
  const res = e.proyecto();
  assert.equal(e.leerConfig().stitch.legacyProjectId, '55');
  assert.equal('legacyProjectId' in res.configuracion.cambios, false);
  assert.equal(res.antiguo.id, '77');
  assert.match(res.avisos.join('\n'), /55/);
  assert.match(res.avisos.join('\n'), /77/);
});

test('AC-03 un fallo de red al leer el antiguo para sin crear nada', (t) => {
  const config = '{"stitch":{"projectId":"77"}}';
  const e = preparar(t, { estado: { proyectos: { 77: ANTIGUO }, fallos: { 'get project': [{ code: 'NETWORK_ERROR', message: 'socket hang up' }] } }, config });
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 1);
  assert.match(r.err, /77/);
  assert.match(r.err, /socket hang up/);
  assert.equal(e.veces('create project'), 0);
  assert.equal(readFileSync(e.settings, 'utf8'), config);
});

// ── El proyecto Canvas ya configurado y los reintentos ───────────────────

test('con un proyecto Canvas configurado no crea otro', (t) => {
  const e = preparar(t);
  e.proyecto();
  const config = readFileSync(e.settings, 'utf8');
  const res = e.proyecto();
  assert.equal(res.creado, false);
  assert.equal(res.proyecto.id, '1001');
  assert.deepEqual(res.design_md, { ruta: e.ruta, huella: sha256(DESIGN_MD), guardado: false, identico: true });
  assert.deepEqual(res.configuracion.cambios, {});
  assert.equal(readFileSync(e.settings, 'utf8'), config);
  assert.equal(e.veces('create project'), 1);
  assert.equal(e.veces('save file'), 1, 'un DESIGN.md idéntico no se vuelve a guardar');
});

test('con el Canvas configurado y nada que cambiar, la configuración no se reescribe', (t) => {
  const config = '{"stitch":{"projectId":"88","projectType":"canvas"}}';
  const e = preparar(t, { estado: { proyectos: { 88: CANVAS } }, config });
  assert.equal(e.proyecto().design_md.guardado, true);
  assert.equal(readFileSync(e.settings, 'utf8'), config, 'ni siquiera cambia su sangría');
});

for (const [caso, estado] of [
  ['ya no existe', {}],
  ['no es accesible', { proyectos: { 88: CANVAS }, fallos: { 'get project': [{ code: 'PERMISSION_DENIED' }] } }],
  ['no es de tipo Canvas', { proyectos: { 88: ANTIGUO } }],
]) {
  test(`si el Canvas configurado ${caso}, error con su id y sin crear otro`, (t) => {
    const config = '{"stitch":{"projectId":"88","projectType":"canvas"}}';
    const e = preparar(t, { estado, config });
    const r = e.lanzar(ARGS);
    assert.equal(r.code, 1);
    assert.match(r.err, /88/);
    assert.equal(e.veces('create project'), 0);
    assert.equal(readFileSync(e.settings, 'utf8'), config);
  });
}

test('si falla al guardar el DESIGN.md, la configuración ya tiene el proyecto y el reintento lo reutiliza', (t) => {
  const e = preparar(t, {
    estado: { proyectos: { 77: ANTIGUO }, fallos: { 'save file': [{ code: 'NETWORK_ERROR' }] } },
    config: { stitch: { projectId: '77' } },
  });
  assert.throws(() => e.proyecto(), (err) => err.code === 'NETWORK_ERROR');
  assert.deepEqual(e.leerConfig().stitch, { projectId: '1001', projectType: 'canvas', legacyProjectId: '77' });
  const res = e.proyecto();
  assert.equal(res.creado, false);
  assert.equal(e.veces('create project'), 1);
  assert.ok(e.enStitch('1001').equals(DESIGN_MD));
  assert.deepEqual(res.antiguo, { id: '77', url: 'https://stitch.google.com/projects/77' }, 'el reintento también da el enlace del antiguo');
});

test('si el proyecto se crea y no se puede releer, el error da su id y cómo seguir', (t) => {
  const e = preparar(t, { estado: { fallos: { 'get project': [{ code: 'AUTH_FAILED' }] } } });
  const r = e.lanzar(ARGS);
  assert.equal(r.code, 1, 'no es un 2: el proyecto ya está creado');
  assert.match(r.err, /https:\/\/stitch\.google\.com\/projects\/1001/);
  assert.match(r.err, /stitch\.projectId/);
  assert.equal(existsSync(e.settings), false);
});

test('si al crear se corta la conexión, avisa de que puede haberse creado', (t) => {
  const e = preparar(t, { estado: { fallos: { 'create project': [{ code: 'NETWORK_ERROR' }] } } });
  assert.throws(() => e.proyecto(), /puede haberse creado/i);
});

test('si la respuesta al crear no trae un id, error sin tocar la configuración', (t) => {
  const e = preparar(t, { estado: { fallos: { 'create project': [{ crudo: '{"success":true,"data":{"name":"projects/../x"}}' }] } } });
  assert.throws(() => e.proyecto(), /id del proyecto/);
  assert.equal(existsSync(e.settings), false);
});

// ── DESIGN.md: etag y conflicto ──────────────────────────────────────────

test('un DESIGN.md distinto se guarda con su etag; uno nuevo, sin él', (t) => {
  const e = preparar(t, { estado: { proyectos: { 88: CANVAS } }, config: { stitch: { projectId: '88', projectType: 'canvas' } } });
  const guardados = () => e.llamadas().filter((a) => a[0] === 'save');
  e.proyecto();
  assert.equal(guardados()[0].includes('--etag'), false);
  e.ponerEnStitch('88', '# Otro sistema');
  e.proyecto();
  const [, segundo] = guardados();
  assert.equal(segundo[segundo.indexOf('--etag') + 1], `"${sha256('# Otro sistema')}"`);
  assert.ok(e.enStitch('88').equals(DESIGN_MD));
});

test('ante un ETAG_CONFLICT relee y reintenta una sola vez', (t) => {
  const e = preparar(t, {
    estado: { proyectos: { 88: CANVAS }, antes: { 'save file': [{ ruta: 'DESIGN.md', contenido: '# Cambio de otra persona' }] } },
    config: { stitch: { projectId: '88', projectType: 'canvas' } },
  });
  e.ponerEnStitch('88', '# Otro sistema');
  assert.equal(e.proyecto().design_md.guardado, true);
  assert.equal(e.veces('save file'), 2);
  assert.ok(e.enStitch('88').equals(DESIGN_MD));

  e.ponerEnStitch('88', '# Otro sistema');
  e.cambiarEstado({ fallos: { 'save file': [{ code: 'ETAG_CONFLICT' }, { code: 'ETAG_CONFLICT' }] } });
  assert.throws(() => e.proyecto(), (err) => err.code === 'ETAG_CONFLICT');
  assert.equal(e.veces('save file'), 4);
});

test('leerFichero y guardarFichero valen para cualquier ruta y no dejan temporales', (t) => {
  const e = preparar(t, { estado: { proyectos: { 88: CANVAS } } });
  // Con su propia carpeta temporal: en la común puede haber otra prueba lanzando el mismo script.
  const { TMPDIR } = process.env;
  t.after(() => { if (TMPDIR === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = TMPDIR; });
  process.env.TMPDIR = join(e.raiz, 'tmp');
  mkdirSync(process.env.TMPDIR);
  assert.equal(leerFichero('88', 'screens/inicio.html'), null);
  assert.deepEqual(guardarFichero({ id: '88', ruta: 'screens/inicio.html', local: e.ruta }), { huella: sha256(DESIGN_MD), guardado: true });
  const leido = leerFichero('88', 'screens/inicio.html');
  assert.ok(leido.bytes.equals(DESIGN_MD));
  assert.equal(leido.etag, `"${leido.huella}"`);
  assert.deepEqual(readdirSync(process.env.TMPDIR), []);
});

// ── Entradas: DESIGN.md, título, configuración ───────────────────────────

for (const [caso, designMd] of [['no existe', null], ['está vacío', ''], ['solo tiene blancos', ' \n\n']]) {
  test(`si el DESIGN.md ${caso}, error antes de llamar a Stitch`, (t) => {
    const e = preparar(t, { designMd });
    const r = e.lanzar(ARGS);
    assert.equal(r.code, 1);
    assert.match(r.err, /DESIGN\.md/);
    assert.deepEqual(e.llamadas(), []);
  });
}

for (const [caso, config] of [
  ['no es JSON', '{"stitch": {"apiKey": "clave-inventada", }'],
  ['no es un objeto', '["clave-inventada"]'],
  ['tiene un bloque stitch que no es un objeto', '{"stitch": "clave-inventada"}'],
]) {
  test(`si la configuración ${caso}, error sin crear nada, sin reescribirla y sin enseñarla`, (t) => {
    const e = preparar(t, { config });
    const r = e.lanzar(ARGS);
    assert.equal(r.code, 1);
    assert.match(r.err, /settings\.local\.json/);
    assert.ok(!`${r.out}${r.err}`.includes('clave-inventada'));
    assert.equal(e.veces('create project'), 0);
    assert.equal(readFileSync(e.settings, 'utf8'), config);
  });
}

for (const id of ['../../x', 'a b', '--yes', 'x'.repeat(65), 1234]) {
  test(`un projectId no válido en la configuración no llega a la herramienta: ${String(id).slice(0, 12)}`, (t) => {
    const e = preparar(t, { config: { stitch: { projectId: id } } });
    assert.throws(() => e.proyecto(), /stitch\.projectId/);
    assert.equal(e.veces('get project') + e.veces('create project'), 0);
  });
}

for (const id of ['TBD', '{STITCH_PROJECT_ID}', '', null]) {
  test(`un projectId sin rellenar (${JSON.stringify(id)}) cuenta como que no hay proyecto`, (t) => {
    const e = preparar(t, { config: { stitch: { projectId: id, legacyProjectId: id } } });
    const res = e.proyecto();
    assert.equal(res.creado, true);
    assert.equal(res.antiguo, null);
    assert.equal(e.veces('get project'), 1, 'solo la relectura del que se crea');
    assert.equal(e.leerConfig().stitch.projectId, '1001');
  });
}

test('escribirConfiguracion mezcla con lo que haya en el disco en ese momento', (t) => {
  const e = preparar(t, { config: { a: 1, stitch: { modelId: 'X', projectId: '1' } } });
  escribirConfiguracion(e.settings, { projectId: '2', projectType: 'canvas' });
  assert.equal(readFileSync(e.settings, 'utf8'), `${JSON.stringify({ a: 1, stitch: { modelId: 'X', projectId: '2', projectType: 'canvas' } }, null, 2)}\n`);
  assert.deepEqual(leerConfiguracion(join(e.raiz, 'no-existe.json')), {});
});

test('la línea de órdenes: opciones que faltan, sobran o no tienen valor', (t) => {
  const e = preparar(t);
  for (const args of [['proyecto'], ['proyecto', '--design-md', 'DESIGN.md'], ['proyecto', '--design-md', 'DESIGN.md', '--title', ' '],
    ['proyecto', '--design-md', 'DESIGN.md', '--title'], [...ARGS, '--setings', 'x.json'], ['otra']]) {
    const r = e.lanzar(args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.err, /Uso: node stitch\.mjs/, args.join(' '));
  }
  assert.deepEqual(e.llamadas(), []);
  const otra = e.lanzar([...ARGS, '--settings', 'otra.json']);
  assert.equal(otra.code, 0, otra.err);
  assert.equal(JSON.parse(readFileSync(join(e.raiz, 'otra.json'), 'utf8')).stitch.projectId, '1001');
  assert.equal(existsSync(e.settings), false);
});

// ── comprobar ────────────────────────────────────────────────────────────

test('comprobar dice que todo está y devuelve solo sus cuatro campos', (t) => {
  const e = preparar(t);
  assert.deepEqual(comprobar(), { ok: true, motivo: null, orden: null, version: '0.14.1' });
  const r = e.lanzar(['comprobar']);
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.out), { ok: true, motivo: null, orden: null, version: '0.14.1' });
});

test('una version anterior cuenta como no instalada', (t) => {
  for (const version of ['0.14.0', '0.9.0', '0.14.1-beta.1']) {
    const e = preparar(t, { estado: { version } });
    const r = e.lanzar(ARGS);
    assert.equal(r.code, 2, version);
    const res = JSON.parse(r.out);
    assert.equal(res.orden, INSTALAR);
    assert.equal(res.version, version);
    assert.ok(res.motivo.includes(version));
    assert.equal(e.veces('create project'), 0);
  }
});

test('las versiones se comparan por números', () => {
  for (const v of ['0.9.0', '0.14.0', '0.2.99', '0.14.1-beta.1']) assert.equal(esAnterior(v), true, v);
  for (const v of ['0.14.1', '0.14.2', '0.14.2-beta.1', '0.100.0', '1.0.0', '1.0.0-rc.1']) assert.equal(esAnterior(v), false, v);
});

test('otro programa llamado stitch, que no dice su versión, cuenta como no instalada', (t) => {
  preparar(t, { estado: { version: 'usage: stitch <image>' } });
  const c = comprobar();
  assert.equal(c.orden, INSTALAR);
  assert.equal(c.version, null);
});

test('con Canvas apagado la orden es encenderlo, aunque status no traiga su credencial', (t) => {
  preparar(t, { estado: { canvasPresent: false, experiments: { canvas: false } } });
  assert.equal(comprobar().orden, 'stitch enable canvas');
});

test('si status falla por otra causa, comprobar sale con 1 y la cuenta', (t) => {
  const e = preparar(t, { estado: { fallos: { status: [{ code: 'NETWORK_ERROR', message: 'sin red' }] } } });
  const r = e.lanzar(['comprobar']);
  assert.equal(r.code, 1);
  assert.match(r.err, /sin red/);
});

// ── llamar y binario ─────────────────────────────────────────────────────

test('llamar devuelve data, o el objeto entero si no hay envoltorio', (t) => {
  const e = preparar(t, { estado: { proyectos: { 88: CANVAS } } });
  assert.equal(llamar(['get', 'project', '88']).name, 'projects/88');
  assert.equal(llamar(['status']).authenticated, true);
  assert.equal(llamar(['url', 'project', '88']).url, 'https://stitch.google.com/projects/88');
  assert.equal(e.llamadas().every((a) => a.at(-1) === '--json'), true);
  guardarFichero({ id: '88', ruta: 'DESIGN.md', local: e.ruta });
  const { items } = llamar(['find', 'files', '--project', '88']);
  assert.deepEqual(items.map((i) => [i.path, i.sizeBytes, i.etag]), [['DESIGN.md', DESIGN_MD.length, `"${sha256(DESIGN_MD)}"`]]);
});

test('llamar traduce el error de la herramienta con su código y su remedio', (t) => {
  preparar(t, { estado: { fallos: { 'get project': [{ code: 'RATE_LIMITED', message: 'Too many requests\n  at foo', remediation: 'Wait a minute.' }] } } });
  assert.throws(() => llamar(['get', 'project', '88']), (err) => {
    assert.equal(err.code, 'RATE_LIMITED');
    assert.equal(err.remediation, 'Wait a minute.');
    assert.match(err.message, /Too many requests/);
    assert.equal(err.message.includes('\n'), false, 'el mensaje es de una línea');
    return true;
  });
});

test('llamar no deja pasar credenciales en el mensaje', (t) => {
  const secreto = `ya29.${'inventado'.repeat(4)}`;
  preparar(t, { estado: { fallos: { 'get project': [{ code: 'AUTH_FAILED', message: `Bad token ${secreto}`, remediation: `Authorization: Bearer ${secreto}` }], status: [{ crudo: `token=${secreto}`, salida: 1 }] } } });
  for (const args of [['get', 'project', '88'], ['status']]) {
    assert.throws(() => llamar(args), (err) => !`${err.message} ${err.remediation ?? ''}`.includes('inventado'));
  }
});

test('llamar: sin herramienta, sin respuesta a tiempo y con una respuesta que no es JSON', (t) => {
  preparar(t, { estado: { fallos: { status: [{ cuelga: 5000 }, { crudo: 'Segmentation fault', salida: 1 }, { crudo: 'null' }, { crudo: '{"error":"x"}', salida: 1 }] } } });
  assert.throws(() => llamar(['status'], { tiempo: 400 }), (err) => err.code === 'TIMEOUT');
  for (let i = 0; i < 3; i++) assert.throws(() => llamar(['status']), (err) => err.code === 'RESPUESTA_ILEGIBLE');
  for (const bin of [NO_EXISTE, join(aqui, 'fixtures', 'no-existe', 'stitch')]) {
    process.env.SPECBOX_STITCH_BIN = bin;
    assert.throws(() => llamar(['status']), (err) => err.code === 'SIN_HERRAMIENTA', bin);
  }
});

test('una orden que la herramienta simulada no contempla es un error', (t) => {
  preparar(t);
  assert.throws(() => llamar(['delete', 'project']), /no contemplada/);
  assert.throws(() => llamar(['get', 'project', '88', '--inventada', 'x']), (err) => err.code === 'INVALID_ARGUMENTS');
});

test('binario: stitch del PATH, la variable y un guion con node', () => {
  const si = () => true;
  assert.deepEqual(binario({ valor: '', plataforma: 'linux', exists: si }), { comando: 'stitch', previos: [] });
  assert.deepEqual(binario({ valor: '/opt/otra/stitch', plataforma: 'linux', exists: si }), { comando: '/opt/otra/stitch', previos: [] });
  for (const guion of ['/x/stitch.js', '/x/stitch.mjs']) {
    assert.deepEqual(binario({ valor: guion, plataforma: 'linux', exists: si }), { comando: process.execPath, previos: [guion] });
    assert.equal(binario({ valor: guion, plataforma: 'linux', exists: () => false }), null);
  }
});

test('binario en Windows lanza con node el guion que hay junto a stitch.cmd', () => {
  const carpeta = 'C:\\Users\\persona\\AppData\\Roaming\\npm';
  const guion = `${carpeta}\\node_modules\\@google\\stitch\\dist\\stitch.js`;
  const hay = new Set([`${carpeta}\\stitch.cmd`, guion, 'C:\\otra\\stitch.cmd']);
  const exists = (p) => hay.has(p);
  const win = (path) => binario({ valor: '', plataforma: 'win32', path, exists });
  // C:\otra tiene un stitch.cmd que no es el de npm: se sigue buscando.
  assert.deepEqual(win(`C:\\Windows;;C:\\otra;"${carpeta}"`), { comando: process.execPath, previos: [guion] });
  assert.deepEqual(win('C:\\Windows'), { comando: 'stitch', previos: [] });
  assert.deepEqual(win(undefined), { comando: 'stitch', previos: [] });
});

// ── UC-16802: las pantallas con el agente ────────────────────────────────
//
// - AC-01: cada pantalla con su brief y su dirección, en una conversación por feature; su HTML queda en la
//   carpeta de diseño a 1440 y a 390, sin pasar por la conversación de Claude.
// - AC-02: la petición no lleva modelo.
// - AC-03: con el tiempo agotado no se reenvía: se consulta y se recoge.

const F = 'ventas';
const pagina = (cuerpo, cabeza = '') => `<!doctype html><html><head><meta charset="utf-8">${cabeza}</head><body>${cuerpo}</body></html>`;

function conPantallas(t, pantallas = ['Resumen', 'Pedidos'], { estado = {}, config = {} } = {}) {
  const e = preparar(t, {
    estado: { proyectos: { 88: CANVAS }, ...estado },
    config: { stitch: { projectId: '88', projectType: 'canvas', modelId: 'MODELO_INVENTADO_9' }, veg: { providers: ['stitch'] }, ...config },
  });
  const carpeta = join(e.raiz, 'doc', 'design', F);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, 'x.brief.md'), 'BRIEF-MARCA: pedidos del día, 12.');
  writeFileSync(join(carpeta, 'x.direction.md'), 'DIRECCION-MARCA: mesa de trabajo.');
  const lista = pantallas.map((p) => ({ ucs: ['UC-1'], brief: `doc/design/${F}/x.brief.md`, direccion: `doc/design/${F}/x.direction.md`, ...(typeof p === 'string' ? { titulo: p } : p) }));
  writeFileSync(join(e.raiz, 'pantallas.json'), JSON.stringify(lista));
  const esperas = [];
  const comun = { feature: F, designMd: 'DESIGN.md', raiz: e.raiz };
  const espera = { cada: 15_000, tope: 1_200_000, dormir: async (ms) => { esperas.push(ms); } };
  return {
    ...e,
    esperas,
    vista: (f) => readFileSync(join(carpeta, f), 'utf8'),
    hay: (f) => existsSync(join(carpeta, f)),
    poner: (f, c) => writeFileSync(join(carpeta, f), c),
    registro: () => JSON.parse(readFileSync(join(carpeta, 'stitch.json'), 'utf8')),
    // Los bytes de todo lo que hay en la carpeta de la feature, por ruta.
    disco: () => Object.fromEntries(readdirSync(carpeta, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
      .map((d) => join(d.parentPath, d.name)).sort().map((f) => [relative(carpeta, f).split(sep).join('/'), readFileSync(f, 'latin1')])),
    encargo: (mas = {}) => encargo({ ...comun, screens: 'pantallas.json', espera, ...mas }),
    corregir: (mas = {}) => corregir({ ...comun, pantalla: 'resumen', cambios: `doc/design/${F}/x.brief.md`, espera, ...mas }),
    comentarios: (mas = {}) => comentarios({ feature: F, raiz: e.raiz, ...mas }),
    resolver: (mas = {}) => resolver({ feature: F, raiz: e.raiz, hilo: 'T1', tipo: 'diseño', respuesta: 'Título más corto.', ...mas }),
    mensajes: () => e.llamadas().filter((a) => a[0] === 'create' && a[1] === 'message'),
  };
}
const ENCARGO = ['encargo', '--feature', F, '--screens', 'pantallas.json', '--design-md', 'DESIGN.md'];

test('AC-01 encarga cada pantalla con su brief en una conversacion y deja las dos vistas sin ensenar el HTML', (t) => {
  const e = conPantallas(t, undefined, { estado: { turnos: [{ ficheros: { [`screens/${F}/resumen.html`]: pagina('HTML-MARCA') } }] } });
  const r = e.lanzar(ENCARGO);
  assert.equal(r.code, 0, r.err);
  for (const marca of ['HTML-MARCA', 'BRIEF-MARCA', 'DIRECCION-MARCA']) assert.ok(!`${r.out}${r.err}`.includes(marca), marca);
  const res = JSON.parse(r.out);
  assert.deepEqual(res.hechas.map((h) => h.slug), ['resumen', 'pedidos']);
  assert.deepEqual(res.hechas[0].vistas, [`doc/design/${F}/resumen.html`, `doc/design/${F}/resumen-390.html`]);
  assert.equal(e.veces('create conversation'), 1);
  const textos = e.mensajes().map((a) => a[2]);
  assert.equal(textos.length, 2);
  for (const x of textos) assert.ok(x.includes('# Brief\n\nBRIEF-MARCA') && x.includes('# Dirección\n\nDIRECCION-MARCA'));
  assert.equal(new Set(e.mensajes().map((a) => a[a.indexOf('--conversation') + 1])).size, 1);
  for (const [f, ancho] of [['resumen.html', 1440], ['resumen-390.html', 390]]) {
    assert.match(e.vista(f).split('\n')[0], new RegExp(`^<!-- specbox:design-role=candidate .*proveedor=stitch .*pantalla=resumen .*ancho=${ancho} `));
    assert.ok(e.vista(f).includes('HTML-MARCA'));
    assert.equal(e.vista(`stitch/${f}`), pagina('HTML-MARCA'), 'la copia es la de Stitch');
  }
  const nodos = e.leerEstado().nodos['88'].slice(0, 2);
  assert.deepEqual(nodos.map((n) => [n.sourceUri, n.width, n.height]), [[`screens/${F}/resumen.html`, 1440, 1024], [`screens/${F}/resumen-390.html`, 390, 884]]);
  assert.deepEqual(e.registro().pantallas.resumen.marcos, { 1440: nodos[0].id, 390: nodos[1].id });
  assert.equal(nodos[1].after, nodos[0].id);

  const antes = e.llamadas().length;
  const otra = e.lanzar(ENCARGO);
  assert.equal(otra.code, 0, otra.err);
  assert.equal(JSON.parse(otra.out).hechas.length, 2);
  assert.equal(e.llamadas().length, antes, 'con todo hecho no se llama a Stitch');
});

test('AC-02 ninguna peticion lleva el modelo, aunque este en la configuracion', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  await e.encargo();
  await e.corregir();
  assert.equal(e.mensajes().length, 2);
  const todo = JSON.stringify(e.llamadas());
  assert.ok(!/MODELO_INVENTADO|--model/i.test(todo));
  assert.ok(!/modelo/i.test(textoEncargo({ feature: F, slug: 'a', titulo: 'A', brief: 'b', direccion: 'd' })));
});

for (const falla of ['TIMEOUT', 'NETWORK_ERROR']) {
  test(`AC-03 tras ${falla} no reenvia: consulta la conversacion y registra lo guardado`, async (t) => {
    const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ falla, consultas: 3 }], fallos: { 'get conversation': [{ code: 'RATE_LIMITED' }, { code: 'RATE_LIMITED' }, { code: 'RATE_LIMITED' }, { code: 'NETWORK_ERROR' }] } } });
    const res = await e.encargo();
    assert.deepEqual(res.hechas.map((h) => h.slug), ['resumen']);
    assert.equal(e.mensajes().length, 1);
    assert.deepEqual(e.esperas.slice(0, 5), [15_000, 30_000, 60_000, 60_000, 60_000]);
    assert.equal(e.registro().turno, null);
  });
}

test('AC-03 pasado el tope el turno queda apuntado y repetir la orden recoge sin enviar', async (t) => {
  const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ falla: 'TIMEOUT', consultas: 1 }] } });
  await assert.rejects(e.encargo({ espera: { cada: 1, tope: 1, dormir: async () => {} } }), (err) => err.code === 'SIGUE_EN_STITCH' && /sigue en Stitch/.test(err.message));
  assert.equal(e.registro().turno.pantalla, 'resumen');
  assert.equal((await e.encargo()).hechas.length, 1);
  assert.equal(e.mensajes().length, 1);
});

test('AC-03 un encargo que no llego se envia al repetir la orden', async (t) => {
  const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ falla: 'NETWORK_ERROR', llega: false }] } });
  await assert.rejects(e.encargo(), (err) => err.code === 'NO_LLEGO');
  assert.equal(e.mensajes().length, 1);
  assert.equal((await e.encargo()).hechas.length, 1);
  assert.equal(e.mensajes().length, 2);
});

test('con un turno en marcha espera y no envia otro', async (t) => {
  const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ falla: 'TIMEOUT', consultas: 4 }] } });
  await assert.rejects(e.encargo({ espera: { cada: 1, tope: 1, dormir: async () => {} } }));
  const res = await e.encargo();
  assert.ok(e.esperas.length >= 1, 'ha esperado');
  assert.deepEqual(res.hechas.map((h) => h.slug), ['resumen']);
  assert.equal(e.mensajes().length, 1);
});

test('un turno sin pantalla la deja pendiente', async (t) => {
  const e = conPantallas(t, undefined, { estado: { turnos: [{ ficheros: {}, respuesta: `No puedo. ${'x'.repeat(400)}` }] } });
  const r = e.lanzar(ENCARGO);
  assert.equal(r.code, 1, r.err);
  const res = JSON.parse(r.out);
  assert.deepEqual(res.hechas.map((h) => h.slug), ['pedidos'], 'sigue con las demás');
  assert.match(res.pendientes[0].motivo, /No puedo/);
  assert.ok(res.pendientes[0].motivo.length <= 300);
  assert.equal(e.registro().pantallas.resumen.estado, 'pendiente');
  assert.equal(e.hay('resumen.html'), false);
  // El mismo texto ya está en la conversación: aun así, uno nuevo que no llega se distingue de aquel.
  e.cambiarEstado({ turnos: [{ falla: 'NETWORK_ERROR', llega: false }] });
  await assert.rejects(e.encargo(), (err) => err.code === 'NO_LLEGO');
});

test('sin cupo para y nombra las pantallas que faltan', (t) => {
  const lleno = { code: 'RATE_LIMITED' };
  const e = conPantallas(t, ['Resumen', 'Pedidos', 'Clientes'], { estado: { fallos: { 'create message': [null, lleno, lleno, lleno] } } });
  const r = e.lanzar(ENCARGO, { SPECBOX_STITCH_ESPERA: '1,5000' });
  assert.equal(r.code, 3, r.err);
  const res = JSON.parse(r.out);
  assert.deepEqual([res.hechas, res.pendientes].map((l) => l.map((p) => p.slug)), [['resumen'], ['pedidos', 'clientes']]);
  assert.match(r.err, /Faltan: Pedidos, Clientes/);
  assert.match(r.err, /misma orden/);
  assert.equal(e.mensajes().length, 4, 'dos reintentos como mucho');
  assert.equal(e.lanzar(ENCARGO).code, 0);
});

test('restaura el DESIGN.md que cambio el agente', async (t) => {
  const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ ficheros: { [`screens/${F}/resumen.html`]: pagina('a'), 'DESIGN.md': '# Otro' } }] } });
  const res = await e.encargo();
  assert.ok(e.enStitch('88').equals(DESIGN_MD));
  assert.match(res.avisos.join(), /DESIGN\.md/);
});

test('el nombre con tildes se guarda sin ellas y conserva su titulo', async (t) => {
  const e = conPantallas(t, ['Facturación y Año']);
  const [h] = (await e.encargo()).hechas;
  assert.deepEqual([h.slug, h.titulo], ['facturacion-y-ano', 'Facturación y Año']);
  assert.ok(e.hay('facturacion-y-ano-390.html'));
  assert.ok(e.mensajes()[0][2].startsWith(`Diseña la pantalla «Facturación y Año» y guárdala en el fichero \`screens/${F}/facturacion-y-ano.html\`.`));
});

test('recoge otra pantalla pendiente que guardo el agente, sin encargarla', async (t) => {
  const e = conPantallas(t, undefined, { estado: { turnos: [{ ficheros: { [`screens/${F}/resumen.html`]: pagina('a'), [`screens/${F}/pedidos.html`]: pagina('b') } }] } });
  assert.equal((await e.encargo()).hechas.length, 2);
  assert.equal(e.mensajes().length, 1);
});

test('la vista lleva dentro sus ficheros y nada se lee ni se escribe fuera de su carpeta', async (t) => {
  const base = `screens/${F}`;
  const html = pagina('<img src="assets/logo.png"><p style="background:url(assets/logo.png)">a</p>', '<link rel="stylesheet" href="css/a.css?v=1"><link rel="stylesheet" href="../../../../fuera.css"><link rel="stylesheet" href="../comun.css"><link href="https://example.com/x.css" rel="stylesheet"><script src="js/a.js"></script><script src="falta.js"></script>');
  const e = conPantallas(t, ['Resumen'], { estado: { turnos: [{ ficheros: {
    [`${base}/resumen.html`]: html, 'screens/comun.css': 'b{}', [`${base}/assets/logo.png`]: 'PNG', [`${base}/js/a.js`]: "const a = '$& </script>';",
    [`${base}/css/a.css`]: '@import"b.css" print;\n@font-face{src:url(../fonts/f.woff2)}', [`${base}/css/b.css`]: 'i{color:red}', [`${base}/fonts/f.woff2`]: 'WOFF',
  } }] } });
  const res = await e.encargo();
  const v = e.vista('resumen.html');
  const b64 = (x) => Buffer.from(x).toString('base64');
  assert.ok(v.includes(`<img src="data:image/png;base64,${b64('PNG')}">`));
  assert.ok(v.includes(`background:url(data:image/png;base64,${b64('PNG')})`));
  assert.ok(v.includes(`@font-face{src:url(data:font/woff2;base64,${b64('WOFF')})}`));
  assert.ok(v.includes(`base64,${b64('i{color:red}')}) print;`));
  assert.ok(v.includes("<script>const a = '$& <\\/script>';</script>"));
  assert.ok(v.includes('href="https://example.com/x.css"'));
  assert.equal(e.vista('stitch/css/b.css'), 'i{color:red}');
  assert.equal(e.vista('stitch/resumen.html'), html);
  for (const x of ['fuera.css', 'comun.css', 'falta.js']) assert.ok(res.avisos.some((a) => a.includes(x)), x);
  const pedidas = e.llamadas().filter((a) => a[1] === 'file' && a[0] === 'get').map((a) => a[2]);
  assert.ok(pedidas.every((r) => r === 'DESIGN.md' || r.startsWith(`${base}/`)), pedidas.join());
  assert.equal(e.hay('comun.css'), false);
});

test('corregir usa la misma conversacion y dice si la pagina no cambio', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  await e.encargo();
  const antes = e.vista('resumen.html');
  assert.equal((await e.corregir()).pendientes.length, 0);
  assert.notEqual(e.vista('resumen.html'), antes);
  assert.ok(e.mensajes()[1][2].includes(`\`screens/${F}/resumen.html\``));
  e.cambiarEstado({ turnos: [{ ficheros: {}, respuesta: 'Ya estaba.' }] });
  assert.match((await e.corregir()).pendientes[0].motivo, /no ha cambiado.*Ya estaba/);
  assert.equal(e.registro().pantallas.resumen.estado, 'hecha');
  assert.equal(e.veces('create conversation'), 1);
});

test('antes de gastar cupo: nombres que chocan, textos que faltan, ficheros ajenos, proveedor y sesion', async (t) => {
  const casos = [
    [['Resumen', 'Resumén'], /resumen/, () => {}],
    [['Resumen', 'Resumen 390'], /resumen-390/, () => {}],
    [['¿?'], /slug/, () => {}],
    [[{ titulo: 'Resumen', brief: 'no-hay.md' }], /no-hay\.md/, () => {}],
    [['Resumen'], /resumen\.html/, (e) => e.poner('resumen.html', '<html>de otra persona</html>')],
    [['Resumen'], /Claude Design/, (e) => e.poner('claude-design.json', '{}')],
  ];
  for (const [pantallas, error, antes] of casos) {
    const e = conPantallas(t, pantallas);
    antes(e);
    await assert.rejects(e.encargo(), error);
    assert.deepEqual(e.llamadas(), []);
  }
  const e = conPantallas(t, ['Resumen'], { estado: { authenticated: false } });
  const r = e.lanzar(ENCARGO);
  assert.equal(r.code, 2, r.err);
  assert.equal(JSON.parse(r.out).orden, 'stitch login');
  await assert.rejects(e.encargo({ feature: '../x' }), /feature/);
});

test('proveedorDe: el registro, el lienzo de Claude, la configuracion y por defecto', (t) => {
  const e = conPantallas(t, ['Resumen'], { config: { veg: { providers: ['claude_design', 'stitch'] } } });
  const de = () => proveedorDe({ feature: F, raiz: e.raiz });
  assert.deepEqual([de().proveedor, de().canvas], ['claude_design', true]);
  writeFileSync(e.settings, '{}');
  assert.deepEqual([de().proveedor, de().canvas], ['stitch', false]);
  e.poner('claude-design.json', '{}');
  assert.equal(de().proveedor, 'claude_design');
  e.poner('stitch.json', '{"proveedor":"stitch"}');
  assert.equal(de().proveedor, 'stitch');
  assert.equal(JSON.parse(e.lanzar(['proveedor', '--feature', F]).out).proveedor, 'stitch');
  assert.deepEqual(e.llamadas(), []);
  writeFileSync(e.settings, '{"veg":{"providers":["figma"]}}');
  assert.throws(() => proveedorDe({ feature: 'otra', raiz: e.raiz }), /figma/);
});

// ── UC-16807: Stitch, proveedor de primera ───────────────────────────────

test('con dos proveedores una feature nueva usa el primero', (t) => {
  for (const providers of [['stitch', 'claude_design'], ['claude_design', 'stitch']]) {
    const otro = providers[1];
    const e = conPantallas(t, ['Resumen'], { config: { veg: { providers } } });
    const r = e.lanzar(['proveedor', '--feature', F]);
    assert.equal(r.code, 0, r.err);
    const { proveedor, motivo, canvas } = JSON.parse(r.out);
    assert.deepEqual([proveedor, canvas], [providers[0], true], providers.join());
    assert.match(motivo, /el primero de veg\.providers/);
    // La que ya tiene registro sigue con el suyo, diga lo que diga el orden.
    e.poner('stitch.json', JSON.stringify({ proveedor: otro }));
    assert.equal(proveedorDe({ feature: F, raiz: e.raiz }).proveedor, otro, providers.join());
    assert.deepEqual(e.llamadas(), []);
  }
});

test('UC-16807 AC-02 un proyecto antiguo sigue por la API antigua hasta que se migra', (t) => {
  const e = preparar(t, { estado: { proyectos: { 77: ANTIGUO } }, config: { stitch: { projectId: '77' }, veg: { providers: ['stitch'] } } });
  const de = () => { const { proveedor, canvas } = proveedorDe({ feature: F, raiz: e.raiz }); return [proveedor, canvas]; };
  assert.deepEqual(de(), ['stitch', false]);
  assert.deepEqual(e.leerConfig().stitch, { projectId: '77' }, 'elegir proveedor no cambia la configuración');
  e.proyecto();
  assert.deepEqual(de(), ['stitch', true]);
  assert.equal(e.leerConfig().stitch.legacyProjectId, '77');
});

test('--solo hace una y --rehacer repite una hecha; sin cupo la nombra y conserva sus vistas', async (t) => {
  const e = conPantallas(t);
  const uno = await e.encargo({ solo: 'Pedidos' });
  assert.deepEqual([uno.hechas.map((h) => h.slug), uno.pendientes], [['pedidos'], []]);
  assert.equal(e.registro().pantallas.resumen.estado, 'pendiente');
  await assert.rejects(e.encargo({ solo: 'otra' }), /--solo: «otra»/);
  const antes = e.vista('pedidos.html');
  const lleno = { code: 'RATE_LIMITED' };
  e.cambiarEstado({ fallos: { 'create message': [lleno, lleno, lleno] } });
  await assert.rejects(e.encargo({ solo: 'pedidos', rehacer: 'pedidos' }), (err) => err.code === 'SIN_CUPO' && /Faltan: Pedidos\./.test(err.message));
  assert.deepEqual([e.vista('pedidos.html'), e.registro().pantallas.pedidos.estado, e.registro().turno], [antes, 'hecha', null]);
  assert.equal((await e.encargo({ solo: 'pedidos', rehacer: 'pedidos' })).hechas.length, 1);
  assert.notEqual(e.vista('pedidos.html'), antes);
  rmSync(join(e.dir, 'ficheros', '88', 'screens', F, 'pedidos.html'));
  e.cambiarEstado({ turnos: [{ ficheros: {}, respuesta: 'No puedo.' }] });
  assert.match((await e.encargo({ solo: 'pedidos', rehacer: 'pedidos' })).pendientes[0].motivo, /no ha guardado la página.*No puedo/);
});

test('un --rehacer o una correccion que se cortan se recogen al repetirlos, sin enviar otro', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  await e.encargo();
  const corta = { cada: 1, tope: 1, dormir: async () => {} };
  for (const [orden, mas] of [[e.encargo, { rehacer: 'resumen' }], [e.corregir, {}]]) {
    const [antes, enviados] = [e.vista('resumen.html'), e.mensajes().length];
    e.cambiarEstado({ turnos: [{ falla: 'TIMEOUT', consultas: 1 }] });
    await assert.rejects(orden({ ...mas, espera: corta }), (err) => err.code === 'SIGUE_EN_STITCH');
    assert.equal((await orden(mas)).hechas.length, 1);
    assert.equal(e.mensajes().length, enviados + 1);
    assert.notEqual(e.vista('resumen.html'), antes);
  }
});

test('con las vistas borradas las rehace desde Stitch, sin otro turno', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  await e.encargo();
  rmSync(join(e.raiz, 'doc', 'design', F, 'resumen-390.html'));
  assert.equal((await e.encargo()).hechas.length, 1);
  assert.ok(e.hay('resumen-390.html'));
  assert.equal(e.mensajes().length, 1);
});

test('una conversacion archivada o borrada se cambia por otra', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  await e.encargo();
  const { id } = e.registro().conversacion;
  const { conversaciones } = e.leerEstado();
  e.cambiarEstado({ conversaciones: { [id]: { ...conversaciones[id], state: 'ARCHIVED' } } });
  await e.corregir();
  const otra = e.registro().conversacion.id;
  assert.notEqual(otra, id);
  e.cambiarEstado({ conversaciones: {}, turnos: [{ ficheros: { [`screens/${F}/resumen.html`]: pagina('otra') } }] });
  assert.equal((await e.corregir()).hechas.length, 1);
  assert.equal(e.veces('create conversation'), 3);
});

test('un corte al recoger y una sesion que caduca dejan el turno apuntado', async (t) => {
  const e = conPantallas(t, ['Resumen'], { estado: { fallos: { 'add node': [{ code: 'NETWORK_ERROR' }, { code: 'AUTH_FAILED' }] } } });
  await assert.rejects(e.encargo(), /Repite la misma orden/);
  const r = e.lanzar(ENCARGO);
  assert.equal(r.code, 2, r.err);
  assert.equal(JSON.parse(r.out).orden, 'stitch login');
  assert.equal(e.registro().turno.pantalla, 'resumen');
  assert.equal((await e.encargo()).hechas.length, 1);
  assert.equal(e.mensajes().length, 1);
});

test('sin proyecto Canvas, con otro proyecto o con un registro roto no se envia nada y se conserva lo ajeno', async (t) => {
  const e = conPantallas(t, ['Resumen']);
  e.poner('stitch.json', '{"comentarios":[1]}');
  await e.encargo();
  assert.deepEqual(e.registro().comentarios, [1]);
  const antes = e.llamadas().length;
  writeFileSync(e.settings, '{"stitch":{"projectId":"99","projectType":"canvas"}}');
  await assert.rejects(e.encargo(), /proyecto 88 .* apunta a 99/);
  writeFileSync(e.settings, '{"stitch":{"projectId":"88"}}');
  await assert.rejects(e.encargo(), /proyecto Canvas/);
  e.poner('stitch.json', '[]');
  await assert.rejects(e.encargo(), /stitch\.json no es un registro válido/);
  assert.equal(e.llamadas().length, antes);
  await assert.rejects(e.corregir({ pantalla: 'otra' }));
});

test('la vista: rutas, guiones con defer, charset y lo que no son etiquetas', () => {
  const casos = [['a.css?v=1#x', 's/f/a.css', '#x'], ['/a.css', 'a.css', ''], ['../a%20b.png', 's/a b.png', ''], ['%', 's/f/%', '']];
  for (const [ref, ruta, ancla] of casos) assert.deepEqual(rutaLocal(ref, 's/f/p.html'), { ruta, ancla });
  for (const ref of ['', null, '#a', '?a', '//example.com/a', 'HTTPS://example.com', 'data:,a']) assert.equal(rutaLocal(ref, 's/f/p.html'), null);

  const ficheros = { 'a.js': 'A', 'a.css': '\uFEFFa{}</style>', 'b.css': '@import "b.css";', 'i.svg': 'S' };
  const pedidos = [];
  const traer = (ruta) => {
    pedidos.push(ruta);
    return ruta in ficheros ? Buffer.from(ficheros[ruta]) : null;
  };
  const b64 = (x) => Buffer.from(x).toString('base64');
  const casosHtml = [
    ['<script defer src="a.js"></script>', `<script defer src="data:text/javascript;base64,${b64('A')}"></script>`],
    ['<script type="module" src=a.js></script>', '<script type="module">A</script>'],
    ["<link rel=stylesheet media='print' href='a.css'>", '<style media="print">a{}<\\/style></style>'],
    ['<link rel="stylesheet" href="b.css">', '<style>@import "b.css";</style>'],
    ['<link rel="icon" href="i.svg">', `<link rel="icon" href="data:image/svg+xml;base64,${b64('S')}">`],
    ['<style>a{background:url("i.svg#n")}</style>', `<style>a{background:url("data:image/svg+xml;base64,${b64('S')}#n")}</style>`],
    ['<i style="background:url(&quot;i.svg&quot;)">', `<i style="background:url(&quot;data:image/svg+xml;base64,${b64('S')}&quot;)">`],
  ];
  for (const [html, esperado] of casosHtml) assert.equal(autocontener(html, 'p.html', traer), esperado);
  pedidos.length = 0;
  for (const html of ['<!-- <img src="i.svg"> -->', '<script>"<img src=\'i.svg\'>"</script>', '<a href="i.svg" data-src="i.svg">']) assert.equal(autocontener(html, 'p.html', traer), html);
  assert.deepEqual(pedidos, []);

  const de = (html) => vista(html, { proyecto: 'u', pantalla: 'p', ancho: 390, importado: 'h' }).split('\n').slice(1).join('\n');
  assert.equal(de('<head><meta charset="utf-8"></head>'), '<head><meta charset="utf-8"></head>');
  assert.equal(de('\uFEFF<!doctype html><head lang="es"></head>'), '<!doctype html><head lang="es"><meta charset="utf-8"></head>');
  assert.equal(de('<!doctype html><p>'), '<!doctype html><meta charset="utf-8"><p>');
});

// ── UC-16803: correcciones y comentarios ─────────────────────────────────
//
// - AC-01: una corrección va a la conversación de su feature y señala solo su pantalla; en el disco, las
//   demás no cambian.
// - AC-02: los hilos abiertos del lienzo salen con su pantalla, su autor y su texto.
// - AC-03: un hilo atendido queda resuelto con una respuesta que dice qué se cambió.

const enS = (nombre) => `screens/${F}/${nombre}.html`;
const sinLoDe = (disco, slug) => Object.fromEntries(Object.entries(disco).filter(([f]) => f !== 'stitch.json' && !new RegExp(`^(stitch/)?${slug}(-390)?\\.html$`).test(f)));

test('AC-01 una correccion va a la conversacion de su feature, senala solo su pantalla y no toca los ficheros de las demas', async (t) => {
  const e = conPantallas(t, ['Resumen', 'Pedidos', 'Clientes']);
  await e.encargo();
  const antes = e.disco();
  const r = e.lanzar(['corregir', '--feature', F, '--pantalla', 'resumen', '--cambios', `doc/design/${F}/x.brief.md`, '--design-md', 'DESIGN.md']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(JSON.parse(r.out).avisos, []);
  const orden = e.mensajes().at(-1);
  assert.equal(orden[orden.indexOf('--conversation') + 1], e.registro().conversacion.id);
  assert.equal(e.veces('create conversation'), 1);
  assert.deepEqual(orden[2].match(/screens\/[^`]+/g), [enS('resumen')]);
  assert.ok(!/pedidos\.html|clientes\.html|«Pedidos»|«Clientes»/.test(orden[2]));
  const despues = e.disco();
  for (const f of ['resumen.html', 'resumen-390.html', 'stitch/resumen.html']) assert.notEqual(despues[f], antes[f], f);
  assert.deepEqual(sinLoDe(despues, 'resumen'), sinLoDe(antes, 'resumen'));
  assert.equal(Object.keys(sinLoDe(antes, 'resumen')).length, 10, 'las vistas y las copias de las otras dos, y los dos textos');
});

test('restaura las pantallas que la correccion no pedia tocar', async (t) => {
  const e = conPantallas(t, ['Resumen', 'Pedidos', 'Clientes']);
  await e.encargo();
  // Alguien ha editado Pedidos en Stitch: se vuelve a esa versión, no a la del registro.
  e.ponerEnStitch('88', pagina('EDITADA-A-MANO'), enS('pedidos'));
  const de390 = e.enStitch('88', enS('pedidos-390'));
  const clientes = e.enStitch('88', enS('clientes'));
  const antes = e.disco();
  e.cambiarEstado({ turnos: [{ ficheros: { [enS('resumen')]: pagina('CORREGIDA'), [enS('pedidos')]: pagina('DEL-AGENTE'), [enS('pedidos-390')]: pagina('OTRA-390'), [enS('clientes')]: null } }] });
  const res = await e.corregir();
  assert.equal(res.hechas.length, 1);
  assert.equal(String(e.enStitch('88', enS('resumen'))), pagina('CORREGIDA'));
  assert.equal(String(e.enStitch('88', enS('pedidos'))), pagina('EDITADA-A-MANO'));
  assert.ok(e.enStitch('88', enS('pedidos-390')).equals(de390));
  assert.ok(e.enStitch('88', enS('clientes')).equals(clientes), 'la que borró el agente vuelve');
  const nodo = e.leerEstado().nodos['88'].find((n) => n.sourceUri === enS('clientes'));
  assert.equal(e.registro().pantallas.clientes.marcos[1440], nodo.id, 'con su marco');

  const despues = sinLoDe(e.disco(), 'resumen');
  const descartadas = Object.keys(despues).filter((f) => f.startsWith('stitch/.descartado/'));
  assert.equal(descartadas.length, 2);
  assert.ok(descartadas.every((f) => !f.includes(':')), 'el nombre vale en Windows');
  assert.equal(despues[descartadas.find((f) => /\/pedidos-\d{4}-/.test(f))], pagina('DEL-AGENTE'));
  for (const f of descartadas) {
    assert.ok(res.avisos.some((a) => a.includes(`doc/design/${F}/${f}`)), f);
    delete despues[f];
  }
  assert.equal(res.avisos.length, 3);
  assert.ok(res.avisos.some((a) => /«Clientes».*borrado/.test(a)));
  assert.deepEqual(despues, sinLoDe(antes, 'resumen'), 'en el disco no cambia nada de las demás, ni queda .antes');
});

test('restaura tambien si la ejecucion se corta y se retoma', async (t) => {
  const e = conPantallas(t);
  await e.encargo();
  const pedidos = e.enStitch('88', enS('pedidos'));
  const guion = { ficheros: { [enS('resumen')]: pagina('CORREGIDA'), [enS('pedidos')]: pagina('DEL-AGENTE') } };
  e.cambiarEstado({ turnos: [{ ...guion, falla: 'TIMEOUT', consultas: 1 }] });
  await assert.rejects(e.corregir({ espera: { cada: 1, tope: 1, dormir: async () => {} } }), (err) => err.code === 'SIGUE_EN_STITCH');
  assert.ok(e.hay('stitch/.antes/pedidos.html'));
  // El segundo corte llega con Pedidos ya restaurada: el aviso no se pierde.
  e.cambiarEstado({ fallos: { 'add node': [{ code: 'NETWORK_ERROR' }] } });
  await assert.rejects(e.corregir(), /Repite la misma orden/);
  assert.ok(e.enStitch('88', enS('pedidos')).equals(pedidos));
  e.ponerEnStitch('88', pagina('EDITADA-LUEGO'), enS('pedidos'));
  const res = await e.corregir();
  assert.equal(e.mensajes().length, 3, 'dos encargos y una sola corrección');
  assert.match(res.avisos.join(), /«Pedidos».*\.descartado\/pedidos-/);
  assert.equal(String(e.enStitch('88', enS('pedidos'))), pagina('EDITADA-LUEGO'), 'lo que se edita después del turno no se toca');
  assert.equal(e.hay('stitch/.antes'), false);
  assert.equal(e.registro().turno, null);
});

test('sin la copia de antes no restaura a ciegas, y un turno apuntado sin copias se recoge igual', async (t) => {
  const e = conPantallas(t);
  await e.encargo();
  const corta = { cada: 1, tope: 1, dormir: async () => {} };
  const cortado = { falla: 'TIMEOUT', consultas: 1, ficheros: { [enS('resumen')]: pagina('UNA'), [enS('pedidos')]: pagina('DEL-AGENTE') } };
  e.cambiarEstado({ turnos: [cortado] });
  await assert.rejects(e.corregir({ espera: corta }));
  rmSync(join(e.raiz, 'doc', 'design', F, 'stitch', '.antes'), { recursive: true });
  const res = await e.corregir();
  assert.match(res.avisos.join(), /«Pedidos».*no se puede restaurar/);
  assert.equal(String(e.enStitch('88', enS('pedidos'))), pagina('DEL-AGENTE'));

  e.cambiarEstado({ turnos: [{ ...cortado, ficheros: { [enS('resumen')]: pagina('DOS') } }] });
  await assert.rejects(e.corregir({ espera: corta }));
  const registro = e.registro();
  delete registro.turno.antes;
  e.poner('stitch.json', JSON.stringify(registro));
  assert.equal((await e.corregir()).hechas.length, 1);
});

test('un encargo que no llega o se queda sin cupo no deja copias', async (t) => {
  const e = conPantallas(t);
  await e.encargo();
  const lleno = { code: 'RATE_LIMITED' };
  e.cambiarEstado({ fallos: { 'create message': [lleno, lleno, lleno] } });
  await assert.rejects(e.corregir(), (err) => err.code === 'SIN_CUPO');
  assert.equal(e.hay('stitch/.antes'), false);
  e.cambiarEstado({ turnos: [{ falla: 'NETWORK_ERROR', llega: false }] });
  await assert.rejects(e.corregir(), (err) => err.code === 'NO_LLEGO');
  assert.equal((await e.corregir()).hechas.length, 1);
  assert.equal(e.hay('stitch/.antes'), false);
});

const PERSONA = { authorId: '1001' };
const DE_STITCH = { authorId: '1001', agentId: 'stitch-agente' };

// Las pantallas ya hechas y unos hilos en su lienzo. `hilos` recibe los marcos de cada pantalla.
async function conHilos(t, hilos, estado = {}) {
  const e = conPantallas(t);
  await e.encargo();
  const { resumen, pedidos } = e.registro().pantallas;
  const lista = hilos({ resumen: resumen.marcos, pedidos: pedidos.marcos });
  e.cambiarEstado({ comentarios: { 88: lista.map((h, i) => ({ id: `T${i + 1}`, ...PERSONA, content: `Texto ${i + 1}`, ...h })) }, ...estado });
  const base = e.llamadas().length;
  return {
    ...e,
    desde: () => e.llamadas().slice(base),
    hilo: (id) => e.leerEstado().comentarios[88].find((h) => h.id === id),
    contestar: (id, reply) => {
      const todos = e.leerEstado().comentarios;
      todos[88].find((h) => h.id === id).replies.push(reply);
      e.cambiarEstado({ comentarios: todos });
    },
    reabrir: (id) => {
      const todos = e.leerEstado().comentarios;
      todos[88].find((h) => h.id === id).resolved = false;
      e.cambiarEstado({ comentarios: todos });
    },
  };
}

test('AC-02 cada hilo abierto sale con su pantalla, su autor y su texto, y leerlos no cambia nada', async (t) => {
  const e = await conHilos(t, ({ resumen, pedidos }) => [
    { anchorId: resumen[1440], content: 'El total no se ve.', replies: [{ authorId: '1002', content: 'De acuerdo.' }] },
    { anchorId: pedidos[390], ...DE_STITCH, content: 'La tabla se corta.' },
    { anchorId: resumen[1440], content: 'Ya resuelto.', resolved: true },
  ]);
  const antes = e.disco();
  const r = e.lanzar(['comentarios', '--feature', F]);
  assert.equal(r.code, 0, r.err);
  const res = JSON.parse(r.out);
  assert.deepEqual([res.feature, res.proyecto, res.otras_features, res.avisos], [F, { id: '88', url: 'https://stitch.google.com/projects/88' }, 0, []]);
  assert.deepEqual(res.hilos.map(({ fecha, respuestas, ...h }) => h), [
    { id: 'T1', pantalla: 'resumen', titulo: 'Resumen', ancho: 1440, fichero: enS('resumen'), autor: { tipo: 'persona', id: '1001' }, texto: 'El total no se ve.', reabierto: false },
    { id: 'T2', pantalla: 'pedidos', titulo: 'Pedidos', ancho: 390, fichero: enS('pedidos-390'), autor: { tipo: 'agente', id: 'stitch-agente' }, texto: 'La tabla se corta.', reabierto: false },
  ]);
  assert.ok(res.hilos.every((h) => Date.parse(h.fecha)));
  assert.deepEqual(res.hilos[0].respuestas.map((x) => [x.autor, x.texto]), [[{ tipo: 'persona', id: '1002' }, 'De acuerdo.']]);
  assert.deepEqual(e.disco(), antes);
  assert.deepEqual(e.desde().map((a) => a.slice(0, 2).join(' ')).filter((o) => !/^(--version|status)/.test(o)), ['find comments']);
});

test('un comentario suelto sale como general', async (t) => {
  const e = await conHilos(t, () => [{ content: 'Me gusta el tono.' }]);
  const { hilos: [h] } = e.comentarios();
  assert.deepEqual([h.pantalla, h.titulo, h.ancho, h.fichero, h.texto], ['general', null, null, null, 'Me gusta el tono.']);
  assert.equal(e.veces('find nodes'), 0);
  assert.equal(e.resolver({ pantalla: 'pedidos' }).pantalla, 'pedidos', 'la persona puede decir de qué pantalla es');
});

test('un hilo con seis respuestas las trae todas y en orden; con cinco no hace falta otra llamada', async (t) => {
  const replies = (n) => Array.from({ length: n }, (_, i) => ({ ...PERSONA, content: `R${i + 1}` }));
  const e = await conHilos(t, ({ resumen }) => [{ anchorId: resumen[1440], replies: replies(6) }, { anchorId: resumen[1440], replies: replies(5) }]);
  const { hilos, avisos } = e.comentarios();
  assert.deepEqual(hilos.map((h) => h.respuestas.map((x) => x.texto).join()), ['R1,R2,R3,R4,R5,R6', 'R1,R2,R3,R4,R5']);
  assert.deepEqual(avisos, []);
  assert.equal(e.veces('get comment'), 1);
});

test('si Stitch no da todos los hilos o todas las respuestas, lo avisa con el enlace', async (t) => {
  const replies = Array.from({ length: 6 }, (_, i) => ({ ...PERSONA, content: `R${i}` }));
  const e = await conHilos(t, ({ resumen }) => [{ anchorId: resumen[1440], replies, repliesTruncated: true }], { comentariosCortados: true });
  const { hilos, avisos } = e.comentarios();
  assert.equal(hilos.length, 1);
  assert.equal(avisos.length, 2);
  assert.ok(avisos.every((a) => a.includes('https://stitch.google.com/projects/88')));
  assert.ok(avisos.some((a) => a.includes('T1')));
});

test('un hilo de otra feature no sale y se cuenta; uno de la carpeta sin registrar o sin marco, si', async (t) => {
  const e = await conHilos(t, () => ['otra', 'prima', 'suelta', 'copia', 'borrado'].map((anchorId) => ({ anchorId })));
  const { nodos } = e.leerEstado();
  const nodo = (id, sourceUri) => ({ id, sourceUri, type: 'screen', title: `Título ${id}`, width: 1440, height: 1024 });
  nodos[88].push(nodo('otra', 'screens/compras/resumen.html'), nodo('prima', `screens/${F}-2/resumen.html`), nodo('suelta', enS('suelta')), nodo('copia', enS('resumen-390')));
  e.cambiarEstado({ nodos });
  const { hilos, otras_features: otras, avisos } = e.comentarios();
  assert.equal(otras, 2);
  assert.deepEqual(hilos.map((h) => [h.id, h.pantalla, h.ancho, h.fichero]), [
    ['T3', null, 1440, enS('suelta')],
    ['T4', 'resumen', 390, enS('resumen-390')],
    ['T5', null, null, null],
  ]);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /T5/);
  assert.equal(e.veces('find nodes'), 1);
  for (const [hilo, error] of [['T1', /otra feature/], ['T99', /no existe/]]) assert.throws(() => e.resolver({ hilo }), error);
  assert.equal(e.veces('reply comment') + e.veces('resolve comment'), 0);
  assert.equal(e.registro().comentarios, undefined);
});

test('AC-03 un hilo atendido queda resuelto con una respuesta que dice que se cambio', async (t) => {
  const e = await conHilos(t, ({ resumen, pedidos }) => [{ anchorId: resumen[390] }, { anchorId: pedidos[1440] }]);
  const texto = '- El total va arriba.\n- El título es más corto.';
  const r = e.lanzar(['resolver', '--feature', F, '--hilo', 'T1', '--tipo', 'diseño', `--respuesta=${texto}`]);
  assert.equal(r.code, 0, r.err);
  const { resolved, replies } = e.hilo('T1');
  assert.deepEqual([resolved, replies.map((x) => x.content)], [true, [texto]]);
  assert.deepEqual(e.desde().find((a) => a[0] === 'reply').slice(0, 4), ['reply', 'comment', 'T1', `--content=${texto}`], 'en una sola opción');
  const { tratado, ...apuntado } = e.registro().comentarios.T1;
  assert.ok(Date.parse(tratado));
  assert.deepEqual(apuntado, { tipo: 'diseño', pantalla: 'resumen', ucs: ['UC-1'], accion: texto, respuesta: replies[0].id, resuelto: true });
  assert.deepEqual(JSON.parse(r.out), { hilo: 'T1', ...apuntado, tratado });

  e.resolver({ hilo: 'T2', tipo: 'alcance', feedback: 'FB-001', respuesta: 'Registrado como FB-001.' });
  assert.deepEqual([e.registro().comentarios.T2.feedback, e.hilo('T2').resolved], ['FB-001', true]);
  assert.deepEqual(e.comentarios().hilos, []);
});

test('un hilo tratado no vuelve a salir hasta que alguien contesta', async (t) => {
  const e = await conHilos(t, ({ resumen }) => [{ anchorId: resumen[1440] }]);
  e.resolver();
  e.reabrir('T1');
  const callado = e.comentarios();
  assert.deepEqual(callado.hilos, []);
  assert.match(callado.avisos.join(), /T1.*reabierto sin contestar/);
  e.resolver();
  assert.deepEqual([e.hilo('T1').resolved, e.hilo('T1').replies.length], [true, 1], 'repetirla lo cierra sin contestar otra vez');
  e.reabrir('T1');
  e.contestar('T1', { id: 'r-9', authorId: '1002', content: 'Sigue largo.', createTime: '2099-01-01T00:00:00.000Z' });
  const { hilos: [h], avisos } = e.comentarios();
  assert.deepEqual([h.reabierto, h.respuestas.at(-1).texto, avisos], [true, 'Sigue largo.', []]);
  e.resolver({ respuesta: 'Ahora cabe en una línea.' });
  assert.equal(e.hilo('T1').replies.length, 3);
  assert.equal(e.registro().comentarios.T1.accion, 'Ahora cabe en una línea.');
});

test('resolver cortado tras contestar no contesta dos veces', async (t) => {
  const red = { code: 'NETWORK_ERROR' };
  const casos = [
    ['se corta al resolver', { 'resolve comment': [red] }, true, 1],
    ['la respuesta llego y se corto', { 'reply comment': [{ code: 'TIMEOUT', hecho: true }] }, false, 1],
    ['la respuesta no llego', { 'reply comment': [{ code: 'TIMEOUT' }] }, false, 2],
    ['llego, pero tampoco se pudo mirar', { 'reply comment': [{ ...red, hecho: true }], 'get comment': [null, red] }, true, 1],
    ['no llega a la segunda', { 'reply comment': [red, red] }, true, 3],
  ];
  for (const [caso, fallos, corta, envios] of casos) {
    const e = await conHilos(t, ({ resumen }) => [{ anchorId: resumen[1440] }], { fallos });
    if (corta) assert.throws(() => e.resolver(), /Repite la misma orden/, caso);
    if (fallos['resolve comment']) assert.match(e.comentarios().avisos.join(), /T1.*sigue abierto.*«resolver»/);
    e.resolver();
    const { resolved, replies } = e.hilo('T1');
    assert.deepEqual([resolved, replies.length], [true, 1], caso);
    assert.equal(e.veces('reply comment'), envios, caso);
    assert.deepEqual([e.registro().comentarios.T1.respuesta, e.registro().comentarios.T1.resuelto], [replies[0].id, true], caso);
  }
});

test('resolver comprueba todo antes de llamar a Stitch', async (t) => {
  const e = await conHilos(t, ({ resumen }) => [{ anchorId: resumen[1440] }]);
  for (const [mas, error] of [
    [{ tipo: 'alcance' }, /--feedback/],
    [{ tipo: 'alcance', feedback: ' ' }, /--feedback/],
    [{ tipo: 'duda' }, /«duda»/],
    [{ respuesta: ' \n' }, /--respuesta/],
    [{ respuesta: undefined }, /--respuesta/],
    [{ hilo: undefined }, /--hilo/],
    [{ hilo: '--all' }, /--hilo/],
    [{ pantalla: 'no-hay' }, /no-hay/],
  ]) assert.throws(() => e.resolver(mas), error);
  assert.equal(e.lanzar(['resolver', '--feature', F, '--hilo', 'T1', '--tipo', 'alcance', '--respuesta', 'Vale.']).code, 1);
  assert.deepEqual(e.desde(), []);
});

test('los comentarios piden pantallas en Stitch y sesion', async (t) => {
  const vacia = conPantallas(t);
  for (const orden of [vacia.comentarios, vacia.resolver]) assert.throws(() => orden(), /no tiene pantallas en Stitch/);
  vacia.poner('claude-design.json', '{}');
  assert.throws(() => vacia.comentarios(), /Claude Design/);
  assert.deepEqual(vacia.llamadas(), []);
  const e = await conHilos(t, () => [{}], { authenticated: false });
  for (const orden of [['comentarios'], ['resolver', '--hilo', 'T1', '--tipo', 'diseño', '--respuesta', 'Vale.']]) {
    const r = e.lanzar([...orden, '--feature', F]);
    assert.equal(r.code, 2, r.err);
    assert.equal(JSON.parse(r.out).orden, 'stitch login');
  }
});
