/**
 * UC-16901 (US-169): el repo del proyecto se conecta a Loop, de Stitch.
 *
 * - AC-01: sin acceso a Loop, la orden lo dice y no cambia nada en el proyecto ni en Stitch.
 * - AC-02: con acceso, el repo queda en un espacio de trabajo y su id, en la configuración.
 * - AC-03: el primer loop se crea con el objetivo de la plantilla que elige la persona.
 *
 * Nunca se lanza la herramienta de verdad: SPECBOX_STITCH_BIN apunta siempre a la simulada
 * (`../design-review/fixtures/stitch-falso.mjs`) o a una ruta que no existe. Datos inventados.
 *
 * Ejecutar: node --test tests/stitch-loop/loop.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { repoDe } from '../../.claude/skills/stitch-loop/scripts/loop.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const FALSO = join(aqui, '..', 'design-review', 'fixtures', 'stitch-falso.mjs');
const SKILL = join(aqui, '..', '..', '.claude', 'skills', 'stitch-loop');
const SCRIPT = join(SKILL, 'scripts', 'loop.mjs');

const REPO = 'panaderia/tienda';
const NOMBRE = `SpecBox · ${REPO}`;
const SIN_ACCESO = 'la cuenta espera el acceso de Google a Loop';
const APP = 'https://github.com/apps/google-labs-stitch/installations/new';
const SUYO = { w1: { displayName: 'Tienda', repositories: [REPO], loops: [] } };
const CONECTADO = { stitch: { loop: { workspaces: { [REPO]: 'w1' } } } };

// Un proyecto con su git, su «Stitch» y, si se da, su configuración.
function preparar(t, { estado = {}, config, remoto = `https://github.com/${REPO}.git` } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'stitch-loop-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const dir = join(raiz, 'stitch');
  const settings = join(raiz, '.claude', 'settings.local.json');
  const ficheroEstado = join(dir, 'estado.json');
  mkdirSync(dir);
  writeFileSync(ficheroEstado, JSON.stringify(estado));
  if (config !== undefined) {
    mkdirSync(dirname(settings));
    writeFileSync(settings, JSON.stringify(config));
  }
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: raiz }).status, 0, `git ${args.join(' ')}`);
  git('init', '-q');
  if (remoto) git('remote', 'add', 'origin', remoto);
  const llamadas = () => (existsSync(join(dir, 'llamadas.jsonl'))
    ? readFileSync(join(dir, 'llamadas.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    : []);
  const leerEstado = () => JSON.parse(readFileSync(ficheroEstado, 'utf8'));
  return {
    settings,
    llamadas,
    veces: (orden) => llamadas().filter((a) => a.slice(0, 2).join(' ') === orden).length,
    leerEstado,
    cambiarEstado: (cambios) => writeFileSync(ficheroEstado, JSON.stringify({ ...leerEstado(), ...cambios })),
    leerConfig: () => JSON.parse(readFileSync(settings, 'utf8')),
    lanzar: (args, { script = SCRIPT, env = {} } = {}) => {
      const r = spawnSync(process.execPath, [script, ...args], {
        cwd: raiz, encoding: 'utf8', timeout: 60_000, env: { ...process.env, SPECBOX_STITCH_BIN: FALSO, STITCH_FALSO_DIR: dir, ...env },
      });
      return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
    },
  };
}

// ── El repo ──────────────────────────────────────────────────────────────

test('el remoto ssh y el https dan el mismo repo', (t) => {
  for (const url of [
    `git@github.com:${REPO}.git`,
    `git@github.com:${REPO}`,
    `ssh://git@github.com/${REPO}`,
    `ssh://git@ssh.github.com:443/${REPO}.git`,
    `https://github.com/${REPO}`,
    `https://github.com/${REPO}.git`,
    `https://github.com/${REPO}/`,
    `https://persona@github.com/${REPO}.git`,
    `https://persona:clave@github.com/${REPO}.git`,
  ]) assert.equal(repoDe(url), REPO, url);
  assert.equal(repoDe('https://github.com/panaderia/tienda.web.git'), 'panaderia/tienda.web');

  // Y la orden da lo mismo con los dos.
  for (const remoto of [`git@github.com:${REPO}.git`, `https://persona@github.com/${REPO}.git`]) {
    const e = preparar(t, { remoto, estado: { espacios: SUYO } });
    const r = e.lanzar(['conectar']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(e.leerConfig(), CONECTADO);
  }
});

test('lo que no es de GitHub no es un repo, aunque lo parezca', () => {
  for (const url of [
    '', null, undefined,
    `https://gitlab.com/${REPO}.git`,
    `https://example.com/github.com/${REPO}`,
    `https://github.com.example.com/${REPO}`,
    `https://github.com@example.com/${REPO}`,
    `git@example.com:${REPO}.git`,
    'https://github.com/panaderia',
    `https://github.com/${REPO}/pulls`,
    '/srv/git/tienda.git',
  ]) assert.equal(repoDe(url), null, String(url));
});

test('sin remoto de GitHub lo dice y no llama a Stitch', (t) => {
  for (const remoto of [null, 'https://persona:clave-inventada@gitlab.com/panaderia/tienda.git']) {
    const e = preparar(t, { remoto });
    for (const orden of [['conectar'], ['plantillas'], ['crear', '--plantilla', 'accesible']]) {
      const r = e.lanzar(orden);
      assert.equal(r.code, 1);
      assert.match(r.err, /remoto `origin` de GitHub/);
      assert.ok(!r.err.includes('clave-inventada'), 'el remoto puede llevar una clave');
    }
    assert.deepEqual(e.llamadas(), []);
    assert.equal(existsSync(e.settings), false);
  }
});

// ── AC-01 ────────────────────────────────────────────────────────────────

test('AC-01 sin acceso a Loop lo dice y no cambia nada en el proyecto ni en Stitch', (t) => {
  for (const config of [undefined, { stitch: { projectId: '88' } }]) {
    const e = preparar(t, { config, estado: { loopAcceso: false } });
    const antes = config && readFileSync(e.settings, 'utf8');
    const r = e.lanzar(['conectar']);
    assert.equal(r.code, 4);
    assert.equal(r.err, `${SIN_ACCESO}\n`);
    assert.equal(r.out, '');
    assert.deepEqual(e.leerEstado().espacios, {});
    assert.equal(e.veces('edit workspace'), 0);
    if (config) assert.equal(readFileSync(e.settings, 'utf8'), antes);
    else assert.equal(existsSync(e.settings), false);
  }
});

test('otro fallo al crear el espacio se enseña tal cual, sin confundirlo con la falta de acceso', (t) => {
  const e = preparar(t, { estado: { fallos: { 'create workspace': [{ code: 'RATE_LIMITED', message: 'Demasiadas peticiones.', remediation: 'Espera un minuto.' }] } } });
  const r = e.lanzar(['conectar']);
  assert.equal(r.code, 1);
  assert.match(r.err, /Demasiadas peticiones\./);
  assert.match(r.err, /Espera un minuto\./);
  assert.ok(!r.err.includes(SIN_ACCESO));
  assert.equal(existsSync(e.settings), false);
});

test('sin la herramienta o sin sesión sale con 2 y la orden que falta', (t) => {
  const sin = preparar(t);
  const r = sin.lanzar(['conectar'], { env: { SPECBOX_STITCH_BIN: join(aqui, 'no-existe.mjs') } });
  assert.equal(r.code, 2);
  assert.equal(r.json().orden, 'npm install -g @google/stitch@latest');

  // `status` la da por buena y la rechaza la primera llamada de verdad.
  const caducada = preparar(t, { estado: { fallos: { 'find workspaces': [{ code: 'AUTH_FAILED' }] } } });
  const c = caducada.lanzar(['conectar']);
  assert.equal(c.code, 2);
  assert.equal(c.json().orden, 'stitch login');
  assert.equal(existsSync(caducada.settings), false);
});

// ── AC-02 ────────────────────────────────────────────────────────────────

test('AC-02 crea el espacio con el repo y guarda su id sin tocar el resto de la configuración', (t) => {
  const config = {
    permissions: { allow: ['Read'] },
    stitch: { projectId: '88', projectType: 'canvas', loop: { otra: 1, workspaces: { 'panaderia/almacen': 'w7' } } },
  };
  const e = preparar(t, { config });
  const r = e.lanzar(['conectar']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.json(), {
    repo: REPO,
    espacio: { id: 'w1001', nombre: NOMBRE },
    creado: true,
    configuracion: { fichero: '.claude/settings.local.json', apuntado: true },
    avisos: [],
  });
  const { w1001 } = e.leerEstado().espacios;
  assert.equal(w1001.displayName, NOMBRE);
  assert.deepEqual(w1001.repositories, [REPO]);
  config.stitch.loop.workspaces[REPO] = 'w1001';
  assert.deepEqual(e.leerConfig(), config);
});

test('un repo que ya tiene espacio no crea otro', (t) => {
  // Dos veces seguidas.
  const e = preparar(t);
  assert.equal(e.lanzar(['conectar']).code, 0);
  const apuntada = readFileSync(e.settings, 'utf8');
  const otra = e.lanzar(['conectar']);
  assert.equal(otra.code, 0, otra.err);
  assert.equal(otra.json().creado, false);
  assert.equal(otra.json().configuracion.apuntado, false);
  assert.equal(readFileSync(e.settings, 'utf8'), apuntada);

  // Sin nada apuntado, o con uno que ya no existe: se aprovecha el suyo, con otras mayúsculas y todo.
  for (const config of [undefined, { stitch: { loop: { workspaces: { [REPO]: 'borrado' } } } }]) {
    const f = preparar(t, { config, estado: { espacios: { w1: { displayName: 'Tienda', repositories: ['Panaderia/Tienda'] } } } });
    const r = f.lanzar(['conectar']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json().espacio, { id: 'w1', nombre: 'Tienda' });
    assert.deepEqual(f.leerConfig(), CONECTADO);
    assert.equal(f.veces('create workspace'), 0);
  }
  assert.equal(e.veces('create workspace'), 1);
});

test('no aprovecha un espacio con más repos, el espacio por defecto ni el de un repo que se llama igual', (t) => {
  const e = preparar(t, {
    estado: {
      espacios: {
        varios: { displayName: 'Todo', repositories: [REPO, 'panaderia/almacen'] },
        defecto: { displayName: 'Persona', repositories: [REPO], isDefault: true },
        homonimo: { displayName: 'Otra tienda', repositories: ['floristeria/tienda'] },
        vacio: { displayName: 'Vacío', repositories: [] },
      },
    },
  });
  const r = e.lanzar(['conectar']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.json().espacio, { id: 'w1001', nombre: NOMBRE });
});

test('el espacio apuntado vale aunque tenga más repos, y lo avisa; si ya no tiene el repo, no vale', (t) => {
  const varios = preparar(t, { config: CONECTADO, estado: { espacios: { w1: { displayName: 'Todo', repositories: [REPO, 'panaderia/almacen'] } } } });
  const r = varios.lanzar(['conectar']);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.json().espacio.id, 'w1');
  assert.match(r.json().avisos.join(), /tiene más repos/);

  const ajeno = preparar(t, { config: CONECTADO, estado: { espacios: { w1: { displayName: 'Almacén', repositories: ['panaderia/almacen'] } } } });
  const a = ajeno.lanzar(['conectar']);
  assert.equal(a.code, 0, a.err);
  assert.equal(ajeno.leerConfig().stitch.loop.workspaces[REPO], 'w1001');
});

test('con la lista de espacios cortada no crea a ciegas', (t) => {
  const e = preparar(t, { estado: { espaciosCortados: true, espacios: { otro: { displayName: 'Otro', repositories: ['panaderia/almacen'] } } } });
  const r = e.lanzar(['conectar']);
  assert.equal(r.code, 1);
  assert.match(r.err, /más espacios de los que/);
  assert.equal(e.veces('create workspace'), 0);
  assert.equal(existsSync(e.settings), false);

  const esta = preparar(t, { estado: { espaciosCortados: true, espacios: SUYO } });
  assert.equal(esta.lanzar(['conectar']).code, 0, 'si el suyo está en lo que se ve, vale');
});

test('si el espacio se queda sin el repo, da el enlace de la app, no lo apunta y al repetir aprovecha ese espacio', (t) => {
  // El permiso del repo da el mismo código que la falta de acceso a Loop: no se confunden.
  for (const estado of [{ reposSinApp: [REPO] }, { altaCallada: true }]) {
    const e = preparar(t, { estado });
    const r = e.lanzar(['conectar']);
    assert.equal(r.code, 1);
    assert.ok(r.err.includes(APP), r.err);
    assert.ok(!r.err.includes(SIN_ACCESO));
    assert.equal(existsSync(e.settings), false);

    e.cambiarEstado({ reposSinApp: [], altaCallada: false });
    const otra = e.lanzar(['conectar']);
    assert.equal(otra.code, 0, otra.err);
    assert.deepEqual(Object.keys(e.leerEstado().espacios), ['w1001']);
    assert.deepEqual(e.leerConfig(), { stitch: { loop: { workspaces: { [REPO]: 'w1001' } } } });
  }
});

test('lo que decide si se crea algo se lee de Stitch, no de la caché de la herramienta', (t) => {
  const e = preparar(t);
  assert.equal(e.lanzar(['conectar']).code, 0);
  assert.equal(e.lanzar(['crear', '--plantilla', 'accesible']).code, 0);
  const lecturas = e.llamadas().filter(([orden]) => ['find', 'get'].includes(orden));
  assert.deepEqual(lecturas.map((a) => a.slice(0, 2).join(' ')), ['find workspaces', 'get workspace', 'find loops']);
  for (const a of lecturas) assert.ok(a.includes('--no-cache'), a.join(' '));
});

// ── AC-03 ────────────────────────────────────────────────────────────────

test('las plantillas salen con su id, su título y su objetivo, y hace falta estar conectado', (t) => {
  const e = preparar(t, { config: CONECTADO, estado: { espacios: SUYO } });
  const r = e.lanzar(['plantillas']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.json(), {
    repo: REPO,
    espacio: 'w1',
    plantillas: [
      { id: 'menos-friccion', titulo: 'Menos fricción', objetivo: 'Quitar pasos al hacer un pedido' },
      { id: 'accesible', titulo: 'Para todo el mundo', objetivo: 'Que se pueda usar con teclado' },
    ],
  });
  assert.deepEqual(e.leerEstado().espacios.w1.loops, []);

  const sin = preparar(t);
  for (const orden of [['plantillas'], ['crear', '--plantilla', 'accesible']]) {
    const s = sin.lanzar(orden);
    assert.equal(s.code, 1);
    assert.match(s.err, /no está conectado a Loop/);
  }
  assert.deepEqual(sin.llamadas(), []);
});

test('AC-03 crea el loop con el objetivo de la plantilla elegida, y con el mismo objetivo no crea otro', (t) => {
  const e = preparar(t, { config: CONECTADO, estado: { espacios: SUYO } });
  const r = e.lanzar(['crear', '--plantilla', 'accesible']);
  assert.equal(r.code, 0, r.err);
  const loop = { id: 'g1001', objetivo: 'Que se pueda usar con teclado', autonomia: 'CREATE_SUGGESTIONS' };
  assert.deepEqual(r.json(), { repo: REPO, espacio: 'w1', loop, creado: true, avisos: [] });

  const otra = e.lanzar(['crear', '--plantilla', 'accesible']);
  assert.equal(otra.code, 0, otra.err);
  assert.deepEqual(otra.json(), { repo: REPO, espacio: 'w1', loop, creado: false, avisos: [] });
  assert.equal(e.leerEstado().espacios.w1.loops.length, 1);
});

test('el loop se crea siempre solo para proponer', (t) => {
  // Las dos plantillas piden más: abrir ramas o entregar PR.
  for (const plantilla of ['menos-friccion', 'accesible']) {
    const e = preparar(t, { config: CONECTADO, estado: { espacios: SUYO } });
    assert.equal(e.lanzar(['crear', '--plantilla', plantilla]).code, 0);
    const [alta] = e.llamadas().filter((a) => a.includes('--template'));
    assert.equal(alta[alta.indexOf('--autonomy-level') + 1], 'CREATE_SUGGESTIONS');
    assert.deepEqual(e.leerEstado().espacios.w1.loops.map((l) => l.autonomyLevel), ['CREATE_SUGGESTIONS']);
  }

  // No hay opción para pedir otra cosa.
  const opcion = preparar(t, { config: CONECTADO, estado: { espacios: SUYO } });
  assert.equal(opcion.lanzar(['crear', '--plantilla', 'accesible', '--autonomy-level', 'SUBMIT_ASSETS']).code, 1);
  assert.deepEqual(opcion.llamadas(), []);

  // Si Stitch lo deja con más permiso, no se da por bueno.
  const terco = preparar(t, { config: CONECTADO, estado: { espacios: SUYO, autonomiaDelServidor: 'SUBMIT_ASSETS' } });
  const r = terco.lanzar(['crear', '--plantilla', 'accesible']);
  assert.equal(r.code, 1);
  assert.match(r.err, /puede hacer más que proponer/);

  // Y uno que ya estaba con más permiso se avisa.
  const habia = terco.lanzar(['crear', '--plantilla', 'accesible']);
  assert.equal(habia.code, 0, habia.err);
  assert.equal(habia.json().creado, false);
  assert.match(habia.json().avisos.join(), /puede hacer más que proponer/);
});

test('una plantilla que no está, o una lista de loops cortada, no crea nada', (t) => {
  const e = preparar(t, { config: CONECTADO, estado: { espacios: SUYO } });
  const r = e.lanzar(['crear', '--plantilla', 'inventada']);
  assert.equal(r.code, 1);
  assert.match(r.err, /menos-friccion, accesible/);
  e.cambiarEstado({ loopsCortados: true });
  const c = e.lanzar(['crear', '--plantilla', 'accesible']);
  assert.equal(c.code, 1);
  assert.match(c.err, /más loops de los que/);
  assert.deepEqual(e.leerEstado().espacios.w1.loops, []);
});

// ── La orden ─────────────────────────────────────────────────────────────

test('funciona por el enlace de la skill en otra carpeta, y sin --plantilla dice cómo se usa', (t) => {
  const e = preparar(t, { estado: { espacios: SUYO } });
  const casa = mkdtempSync(join(tmpdir(), 'stitch-loop-casa-'));
  t.after(() => rmSync(casa, { recursive: true, force: true }));
  symlinkSync(SKILL, join(casa, 'stitch-loop'), 'junction');
  const r = e.lanzar(['conectar'], { script: join(casa, 'stitch-loop', 'scripts', 'loop.mjs') });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.json().espacio.id, 'w1');

  const uso = e.lanzar(['crear']);
  assert.equal(uso.code, 1);
  assert.match(uso.err, /Uso: node loop\.mjs/);
});
