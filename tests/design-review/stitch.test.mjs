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
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
