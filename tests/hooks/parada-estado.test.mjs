/**
 * UC-17701 — lo que la sesión sabe de su encargo: qué lanzó la persona, si pidió parar y qué UC lleva.
 * Ejecutar: node --test tests/hooks/parada-estado.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  avisosACero, guardarAvisos, guardarEstado, idsDe, leerAvisos, leerEstado, ordenDe, trasArrancar, trasCerrar, trasMensaje,
} from '../../.claude/hooks/lib/parada-estado.mjs';

const HOOKS = resolve(fileURLToPath(import.meta.url), '../../../.claude/hooks');
const SESION = '3f2c9a1e-7b44-4d2a-9c11-0a5b6e7d8f90';
const ANTES = '2026-12-01T09:00:00.000Z';
const AHORA = '2026-12-01T10:00:00.000Z';
const VACIO = { alcance: null, nombrados: [], pausa: false, terminado: false, ucs: [] };
const con = (cambios) => ({ ...VACIO, ...cambios });
const lanzada = (...ids) => ({ ids, desde: ANTES });
const UC = { id: 'UC-4701', us: 'US-47', ep: 'EP-05', raiz: '/tienda' };

test('los ids salen como los escribe el tablero, también de una ruta', () => {
  for (const [texto, ids] of [
    ['us-47 y la uc-4701B', ['US-47', 'UC-4701b']],
    ['doc/plans/US-47-avisos_plan.md, US-48_plan.md y EP-05', ['US-47', 'US-48', 'EP-05']],
    ['UC-4701, UC-4701', ['UC-4701']],
    ['BUS-47, UC-47xx, US-47avisos y UC-', []],
  ]) assert.deepEqual(idsDe(texto), ids, texto);
});

test('pide parar la frase entera, y seguir su principio; manda la última orden', () => {
  const casos = {
    parar: [
      'para', '¡Para!', 'PARA', 'párate', 'Vale, para ya.', 'vale para', 'para un momento, que miro una cosa', 'detente', 'stop', 'pausa',
      'espera', 'no sigas', 'no sigas con eso', 'déjalo', 'dejalo aquí', 'para por hoy', 'para eso', 'para la UC-4701', 'por favor, para',
      'para la UC-4701, que miro una cosa', '¿puedes parar un momento?', 'lo dejamos por hoy', 'para por hoy, seguimos mañana',
      'sigue. No, para', '- para', 'espera…',
    ],
    seguir: [
      'sigue', 'SIGUE', 'Vale, continúa', 'vale continua', 'adelante con la siguiente', 'dale', 'dale con la US-47', 'retoma la UC-4701',
      'reanuda', 'prosigue', 'espera. Sigue', 'arregla eso y, después, lo otro; y sigue', 'no pares hasta acabar', 'ya puedes seguir',
    ],
    ninguna: [
      'para la UC-4702 usa la otra rama', 'Para la UC-4702, usa la otra rama', 'para la UC-4702:\n- usa la otra rama', '¿para la UC-4701?',
      'espera a que acabe el CI', 'espera a que acabe el CI y fusiona', '¿para cuándo?', 'para mañana', 'déjalo como estaba y sigue',
      '¿sigue fallando?', '¿qué tal, sigue en marcha?', 'sigue fallando el login', 'sigue mañana', 'siguen dos', 'dale una vuelta al botón',
      'sí, los tres', '¿qué te queda?', '', 'stop.mjs falla', 'mira stop.mjs',
    ],
  };
  for (const [orden, frases] of Object.entries(casos)) {
    for (const frase of frases) assert.equal(ordenDe(frase), orden === 'ninguna' ? null : orden, `«${frase}»`);
  }
});

test('un mensaje de la persona cambia el alcance, la pausa y los nombrados', () => {
  const lanzado = con({ alcance: lanzada('US-47') });
  const parado = con({ alcance: lanzada('US-47'), pausa: true });
  const nuevo = (...ids) => ({ ids, desde: AHORA });
  for (const [antes, mensaje, cambios] of [
    // /implement lanza lo que dice su línea, y nada de lo que va debajo.
    [VACIO, '/implement us-47', { alcance: nuevo('US-47'), nombrados: ['US-47'] }],
    [VACIO, '/implement', { alcance: nuevo() }],
    [VACIO, '/implement doc/plans/avisos_plan.md', { alcance: nuevo() }],
    [VACIO, '/implement doc/plans/US-47-avisos_plan.md', { alcance: nuevo('US-47'), nombrados: ['US-47'] }],
    [VACIO, '/specbox:implement UC-4701b', { alcance: nuevo('UC-4701b'), nombrados: ['UC-4701b'] }],
    [VACIO, '/implement US-47\nMira la UC-4801 de la US-48', { alcance: nuevo('US-47'), nombrados: ['US-47'] }],
    [parado, '/implement US-48', { alcance: nuevo('US-48'), nombrados: ['US-48'], pausa: false }],
    // Otro comando es otro trabajo, salvo los de paso; ni una ruta ni un comando a media frase lo son.
    [lanzado, '/handoff', { pausa: true }],
    [lanzado, '/otro:revisar US-48', { pausa: true, nombrados: ['US-48'] }],
    [lanzado, '/compact y para', {}],
    [parado, '/model opus', {}],
    [lanzado, '/Users/x/tienda falla', {}],
    [lanzado, 'lanza /release al acabar', {}],
    // Sin comando.
    [lanzado, 'para la UC-4701', { pausa: true, nombrados: ['UC-4701'] }],
    [parado, 'sigue', { pausa: false }],
    [parado, '¿qué te queda?', {}],
    [VACIO, 'prepara el plan de US-47', { nombrados: ['US-47'] }],
    [con({ nombrados: ['US-47'] }), 'hazlo', {}],
    // Lo que no son palabras suyas se quita.
    [VACIO, '<ide_opened_file>doc/prd/US-99.md</ide_opened_file>\n/implement US-47', { alcance: nuevo('US-47'), nombrados: ['US-47'] }],
    [lanzado, '<ide_selection>US-48\npara</ide_selection>\n¿qué hace esto?', {}],
    [lanzado, 'mira\n<pasted_content id="7c1">\npara\n</pasted_content>\n/handoff\n</pasted_content id="7c1">', {}],
    [lanzado, 'mira\n```\npara\n/handoff\n```', {}],
    [lanzado, '<system-reminder>para la UC-4701</system-reminder>\nbien', {}],
  ]) {
    assert.deepEqual(trasMensaje({ ...antes, terminado: true }, mensaje, AHORA), { ...antes, ...cambios }, `«${mensaje}»`);
  }
  for (const aviso of ['<task-notification><summary>US-47</summary></task-notification>', '[SYSTEM NOTIFICATION] para', '<cross-session-message from="otra">sigue</cross-session-message>']) {
    assert.equal(trasMensaje(parado, aviso, AHORA), parado, aviso); // el mismo objeto: no es suyo
  }
});

test('start_uc dice qué se lanzó: lo nombrado de su nivel más concreto o, sin ids, su historia', () => {
  const suyo = { ...UC };
  for (const [antes, cambios] of [
    [con({ nombrados: ['UC-4701', 'US-47'] }), { alcance: { ids: ['UC-4701'], desde: AHORA } }],
    [con({ nombrados: ['UC-4701', 'UC-4702'] }), { alcance: { ids: ['UC-4701', 'UC-4702'], desde: AHORA } }],
    [con({ nombrados: ['US-47'] }), { alcance: { ids: ['US-47'], desde: AHORA } }],
    [con({ nombrados: ['EP-5'] }), { alcance: { ids: ['EP-05'], desde: AHORA } }], // con los ceros del tablero
    [con({ nombrados: ['US-48'] }), { nombrados: ['US-48'] }], // es de otra historia: nadie la lanzó
    [con({ alcance: lanzada('US-47'), nombrados: ['US-48'], pausa: true, terminado: true }), { alcance: lanzada('US-47'), nombrados: ['US-48'] }],
    [con({ alcance: lanzada() }), { alcance: lanzada('US-47') }],
    [con({ alcance: lanzada('US-47'), nombrados: ['US-47'] }), { alcance: lanzada('US-47') }], // ya estaba lanzada: su hora no cambia
    [con({ alcance: lanzada('US-47'), nombrados: ['US-4', 'UC-4701'] }), { alcance: lanzada('US-47') }], // preguntar por una UC no deja el encargo en ella
    [con({ alcance: lanzada('EP-5'), nombrados: ['UC-4701'] }), { alcance: lanzada('EP-05') }],
    [con({ alcance: lanzada('UC-4702'), nombrados: ['US-47'] }), { alcance: { ids: ['US-47'], desde: AHORA } }], // más de lo que había
    [con({ ucs: [{ ...UC, raiz: '/otra' }] }), {}], // arrancada otra vez, una sola entrada
  ]) assert.deepEqual(trasArrancar(antes, UC, AHORA), con({ ucs: [suyo], ...cambios }), JSON.stringify(antes));
  assert.deepEqual(trasArrancar(con({ alcance: lanzada() }), { id: 'UC-4701', raiz: '/tienda' }).alcance, lanzada()); // sin historia, no se sabe
  assert.deepEqual(trasCerrar(con({ ucs: [UC, { ...UC, id: 'UC-4702' }] }), 'uc-4701').ucs.map((u) => u.id), ['UC-4702']);
});

function conCarpeta(fn) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'parada-estado-')));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const ruta = (dir, nombre = `${SESION}.json`) => join(dir, '.quality/parada', nombre);

test('se guarda solo si cambia, y un fichero roto vale como vacío', () => conCarpeta((dir) => {
  assert.equal(guardarEstado(dir, SESION, VACIO), false);
  assert.equal(existsSync(ruta(dir)), false);
  const estado = con({ alcance: lanzada('US-47'), ucs: [UC] });
  assert.equal(guardarEstado(dir, SESION, estado), true);
  assert.equal(guardarEstado(dir, SESION, estado), false);
  assert.deepEqual(leerEstado(dir, SESION), estado);
  assert.deepEqual(readdirSync(join(dir, '.quality/parada')).sort(), ['.gitignore', `${SESION}.json`]); // ni un .tmp
  for (const roto of ['{"alcance":', '[]', '"x"', 'null', '{"alcance":[],"nombrados":"US-47","pausa":"sí","ucs":[null,{"us":"US-47"}]}']) {
    writeFileSync(ruta(dir), roto);
    assert.deepEqual(leerEstado(dir, SESION), VACIO, roto);
  }
}));

test('la cuenta de avisos: con otra UC empieza de cero, y a cero no se vuelve a escribir', () => conCarpeta((dir) => {
  const avisos = ruta(dir, `${SESION}.avisos.json`);
  avisosACero(dir, SESION, { todos: true });
  assert.equal(existsSync(avisos), false);
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 0, total: 0 });
  guardarAvisos(dir, SESION, { uc: 'UC-4701', seguidos: 2, total: 5 });
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 2, total: 5 });
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4702'), { uc: 'UC-4702', seguidos: 0, total: 0 });
  avisosACero(dir, SESION);
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 0, total: 5 });
  utimesSync(avisos, 1000, 1000);
  avisosACero(dir, SESION);
  assert.equal(statSync(avisos).mtimeMs, 1_000_000);
  avisosACero(dir, SESION, { todos: true });
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 0, total: 0 });
  writeFileSync(avisos, '{"uc":');
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 0, total: 0 });
}));

/** Un proyecto con git y su tablero; `pasa` lanza el hook del evento y comprueba que calla. */
function proyecto(dir, config = { boardId: 'EmbedBuild/demo', backend_type: 'native' }) {
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  mkdirSync(join(dir, '.claude'), { recursive: true });
  writeFileSync(join(dir, '.claude/project-config.json'), JSON.stringify(config));
  return (hook, entrada, { cwd = dir, env = {} } = {}) => {
    const r = spawnSync(process.execPath, [join(HOOKS, hook)], {
      cwd, encoding: 'utf8', input: JSON.stringify({ session_id: SESION, cwd, ...entrada }),
      env: { ...process.env, SPECBOX_HOME: join(dir, 'casa'), SPECBOX_HEARTBEAT: '', SPECBOX_HEARTBEAT_DRY_RUN: join(dir, 'latidos'), CLAUDE_PROJECT_DIR: dir, ...env },
    });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  };
}
const mensaje = (prompt) => ['session-heartbeat.mjs', { hook_event_name: 'UserPromptSubmit', prompt }];

test('session-heartbeat apunta el mensaje aunque el latido esté apagado, y cada tool pone a cero los seguidos', () => conCarpeta((dir) => {
  const pasa = proyecto(dir);
  pasa(...mensaje('hola'));
  assert.equal(existsSync(ruta(dir)), false); // nada que saber, nada que escribir
  pasa(...mensaje('/implement US-47'), { env: { SPECBOX_HEARTBEAT: 'off' } });
  assert.deepEqual(leerEstado(dir, SESION).alcance.ids, ['US-47']);
  guardarAvisos(dir, SESION, { uc: 'UC-4701', seguidos: 2, total: 5 });
  pasa('session-heartbeat.mjs', { hook_event_name: 'PostToolUse', tool_name: 'Read' });
  assert.deepEqual(leerAvisos(dir, SESION, 'UC-4701'), { uc: 'UC-4701', seguidos: 0, total: 5 });
  pasa(...mensaje('<task-notification>para</task-notification>'));
  assert.equal(leerAvisos(dir, SESION, 'UC-4701').total, 5);
  pasa(...mensaje('para'));
  assert.equal(leerEstado(dir, SESION).pausa, true);
  assert.equal(leerAvisos(dir, SESION, 'UC-4701').total, 0);
  const git = spawnSync('git', ['status', '--porcelain', '-uall', '.quality/parada'], { cwd: dir, encoding: 'utf8' });
  assert.equal(git.stdout, '');
}));

test('al empezar una sesión se quitan los estados de más de 8 días', () => conCarpeta((dir) => {
  const pasa = proyecto(dir);
  guardarEstado(dir, SESION, con({ pausa: true }));
  guardarEstado(dir, 'sesion-vieja', con({ pausa: true }));
  guardarAvisos(dir, 'sesion-vieja', { uc: 'UC-4701', seguidos: 1, total: 1 });
  const hace9dias = Date.now() / 1000 - 9 * 86400;
  for (const nombre of ['.gitignore', 'sesion-vieja.json', 'sesion-vieja.avisos.json']) utimesSync(ruta(dir, nombre), hace9dias, hace9dias);
  pasa('session-heartbeat.mjs', { hook_event_name: 'SessionStart' });
  assert.deepEqual(readdirSync(join(dir, '.quality/parada')).sort(), ['.gitignore', `${SESION}.json`]);
}));

test('sin tablero native no se apunta nada', () => conCarpeta((dir) => {
  const pasa = proyecto(dir, { boardId: 'tienda', backend_type: 'freeform' });
  pasa(...mensaje('/implement US-47'));
  assert.equal(existsSync(join(dir, '.quality/parada')), false);
}));

test('desde un satélite se guarda donde se abrió la sesión, con el repositorio en el que se arrancó', () => conCarpeta((dir) => {
  const pasa = proyecto(dir);
  const satelite = join(dir, 'repositorios/api');
  mkdirSync(satelite, { recursive: true });
  proyecto(satelite, { multirepo: { enabled: true, role: 'satellite', orchestrator: '../..' } });
  pasa(...mensaje('/implement'));
  pasa('uc-state-marker.mjs', {
    hook_event_name: 'PostToolUse', tool_name: 'mcp__SpecBox-MCP__start_uc', tool_input: { uc_id: 'UC-4701' },
    tool_response: [{ type: 'text', text: JSON.stringify({ uc_id: 'UC-4701', us_id: 'US-47', epic_id: 'EP-05' }) }],
  }, { cwd: satelite });
  const estado = leerEstado(dir, SESION);
  assert.deepEqual(estado.alcance.ids, ['US-47']);
  assert.deepEqual(estado.ucs, [{ ...UC, raiz: satelite }]);
  assert.equal(existsSync(join(satelite, '.quality/parada')), false);
  assert.ok(readFileSync(ruta(dir, '.gitignore'), 'utf8').includes('*'));
}));
