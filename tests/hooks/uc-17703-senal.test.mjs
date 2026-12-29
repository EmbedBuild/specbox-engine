/**
 * UC-17703 (US-177) — la señal de espera sale de los hooks.
 *
 * Los hooks de verdad, los que `.claude/settings.json` registra para cada evento, sobre un repositorio de git: qué motivo
 * leen del último mensaje, qué mandan al tablero y qué no borra una espera. El envío, contra un MCP falso que se cae o es
 * de una versión anterior. Lo que hacen el servidor y la base, y el camino entero, en tests/test_uc_17703_espera.py.
 * El contrato está en .quality/evidence/UC-17703/acceptance/contract.json.
 * Ejecutar: node --test tests/hooks/uc-17703-senal.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOKS = join(repoRoot, '.claude/hooks');
const AJUSTES = JSON.parse(readFileSync(join(repoRoot, '.claude/settings.json'), 'utf8')).hooks;
const SENAL = ['session-heartbeat', 'stop-reason-guard'];
const SESION = '3f2c9a1e-7b44-4d2a-9c11-0a5b6e7d8f90';
const OTRA = '9a8b7c6d-0000-4000-8000-123456789abc';
const UC = 'UC-4701';
const PREGUNTA = { questions: [{ question: '¿Qué nombre lleva la versión?', header: 'Versión', options: [] }] };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Los hooks de la señal que Claude Code lanzaría para ese evento y esa herramienta. */
function registrados(evento, herramienta) {
  const nombres = (AJUSTES[evento] || [])
    .filter((g) => !g.matcher || new RegExp(`^(?:${g.matcher})$`).test(herramienta))
    .flatMap((g) => g.hooks.map((h) => /hooks\/([a-z-]+)\.mjs/.exec(h.command)?.[1]));
  return SENAL.filter((n) => nombres.includes(n));
}

/** Un proyecto con tablero native. `url`: el MCP al que se manda; sin él, los latidos quedan apuntados en un fichero. */
function proyecto({ url } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'uc-17703-'));
  const dir = join(base, 'tienda');
  const apuntados = join(base, 'latidos.jsonl');
  const escribir = (rel, texto) => {
    mkdirSync(dirname(join(base, rel)), { recursive: true });
    writeFileSync(join(base, rel), texto);
  };
  escribir('tienda/.claude/project-config.json', JSON.stringify({ boardId: 'Acme/tienda', backend_type: 'native' }));
  escribir('casa/bin/mcp-headers.mjs', "export async function headersFor() { return { Authorization: 'Bearer prueba' }; }\n");
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const env = { ...process.env, SPECBOX_HOME: join(base, 'casa') };
  for (const v of ['CLAUDE_PROJECT_DIR', 'SPECBOX_HEARTBEAT', 'SPECBOX_HEARTBEAT_DRY_RUN']) delete env[v];
  Object.assign(env, url ? { SPECBOX_MCP_URL: url } : { SPECBOX_HEARTBEAT_DRY_RUN: apuntados });

  const lanza = (nombre, entrada) => {
    const r = spawnSync(process.execPath, [join(HOOKS, `${nombre}.mjs`)], { cwd: dir, env, encoding: 'utf8', input: JSON.stringify(entrada) });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', ''], `${nombre} calla y no detiene nada`);
  };
  const p = {
    /** Un evento de Claude Code en la sesión, con los hooks de la señal que le tocan. */
    pasa(evento, entrada = {}, sesion = SESION) {
      const nombres = registrados(evento, entrada.tool_name || '');
      for (const n of nombres) lanza(n, { hook_event_name: evento, session_id: sesion, cwd: dir, ...entrada });
      return nombres.length;
    },
    /** La sesión se para, y su último mensaje acaba así. */
    para(texto, entrada = {}, sesion = SESION) {
      assert.ok(p.pasa('Stop', { last_assistant_message: texto, ...entrada }, sesion), 'ningún hook de la señal mira el final del turno');
    },
    /** La sesión usa una tool de SpecBox con esa UC, y el marcador de la UC activa se entera. */
    usa(tool, uc, sesion = SESION, respuesta = { uc_id: uc, details: [] }) {
      lanza('uc-state-marker', {
        hook_event_name: 'PostToolUse', session_id: sesion, cwd: dir, tool_name: `mcp__SpecBox-MCP__${tool}`,
        tool_input: { board_id: 'Acme/tienda', uc_id: uc }, tool_response: [{ type: 'text', text: JSON.stringify(respuesta) }],
      });
    },
    empieza: (uc, sesion = SESION) => p.usa('start_uc', uc, sesion, { uc_id: uc, active_uc_marker: { uc_id: uc, feature: uc, board_id: 'Acme/tienda' } }),
    latidos: (sesion = SESION) => (existsSync(apuntados) ? readFileSync(apuntados, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
      .filter((l) => l.session_id === sesion),
    ultimo: (sesion = SESION) => p.latidos(sesion).at(-1),
    fin: () => rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
  };
  return p;
}

function con(opciones, prueba) {
  const p = proyecto(opciones);
  try {
    return prueba(p);
  } finally {
    p.fin();
  }
}

// ── AC-01: el motivo, la pregunta y lo que no los borra ────────────────

test('AC-01: al pararse con un motivo manda el motivo, la UC de la línea y la frase', () => con({}, (p) => {
  // contract: AC-01.pre1, AC-01.post1
  p.empieza('UC-4700');
  p.para(`Está en revisión, con el CI en verde.\n\nTe espero: UC por aceptar · ${UC} · aceptarla en el panel\n`);
  const l = p.ultimo();
  assert.deepEqual([l.waiting, l.waiting_reason, l.uc_id, l.waiting_detail, l.ended], ['decision', 'uc_acceptance', UC, 'aceptarla en el panel', false]);
  p.para('Te espero: bloqueo');
  assert.deepEqual([p.ultimo().waiting_reason, p.ultimo().uc_id], ['blocked', 'UC-4700'], 'sin UC en la línea, la activa');
}));

const LINEAS = {
  criteria_approval: [`Te espero: criterios por aprobar · ${UC} · los cinco de la UC`, `**Te espero: Criterios por aprobar** · ${UC} · los cinco`],
  uc_acceptance: [`TE ESPERO: UC POR ACEPTAR · ${UC} · ACEPTARLA`, `> Te espero: UC por aceptar · ${UC} · aceptarla`],
  product_decision: [`Te espero: decisión de producto · ${UC} · el nombre`, `- te espero: decision de producto · ${UC} · el nombre`],
  irreversible: [`Te espero: algo irreversible · ${UC} · borrar la base antigua`, `*Te espero:* **algo irreversible** · ${UC} · borrar la base antigua`],
  person_only: [`Te espero: solo lo puede hacer la persona · ${UC} · probarla en su teléfono`, `Te espero: sólo lo puedes hacer tú · ${UC} · probarla en tu teléfono`],
  blocked: [`Te espero: bloqueo · ${UC} · dos arreglos sin resultado`, `_Te espero: Bloqueo_ · ${UC} · dos arreglos sin resultado`],
};

test('AC-01: los seis motivos se leen con o sin tildes, en mayúsculas, en negrita, en cita o en una viñeta', () => con({}, (p) => {
  // contract: AC-01.pre1, AC-01.post3
  for (const [motivo, lineas] of Object.entries(LINEAS)) {
    for (const linea of lineas) {
      p.pasa('UserPromptSubmit');
      p.para(`Un resumen de lo hecho.\n\n${linea}`);
      const l = p.ultimo();
      assert.deepEqual([l.waiting, l.waiting_reason, l.uc_id], ['decision', motivo, UC], linea);
      assert.ok(l.waiting_detail && !/[*_>·]/.test(l.waiting_detail), `${linea}: la frase va limpia («${l.waiting_detail}»)`);
    }
  }
}));

test('AC-01: otra cosa no es un motivo, y la frase no pasa de 200 caracteres', () => con({}, (p) => {
  // contract: AC-01.pre1, AC-01.post3
  const lejos = `Te espero: bloqueo · ${UC} · esto es una cita del plan\n\n${'Otra línea del resumen.\n\n'.repeat(8)}`;
  for (const texto of ['Te espero: que me digas algo', 'Cuando quieras, sigo.', '¿Te espero: bloqueo?', lejos, '']) {
    p.para(texto);
    assert.equal(p.latidos().some((l) => l.waiting_reason), false, texto.slice(0, 40));
  }
  p.para(`Te espero: bloqueo · ${UC} · ${'á🟢'.repeat(300)}`);
  assert.equal([...p.ultimo().waiting_detail].length, 200);
}));

test('AC-01: una pregunta con opciones espera respuesta con la UC activa, y al contestarla deja de esperar', () => con({}, (p) => {
  // contract: AC-01.pre1, AC-01.post2
  p.empieza('UC-4700');
  assert.ok(p.pasa('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: PREGUNTA }), 'ningún hook de la señal mira la pregunta');
  assert.deepEqual([p.ultimo().waiting, p.ultimo().waiting_reason, p.ultimo().uc_id], ['decision', 'question', 'UC-4700']);
  assert.ok(p.pasa('PostToolUse', { tool_name: 'AskUserQuestion', tool_input: PREGUNTA }), 'ningún hook de la señal mira la respuesta');
  assert.equal(p.ultimo().waiting, 'none');
  assert.equal(p.ultimo().waiting_reason ?? null, null);
}));

test('AC-01: otra sesión, un subagente o la inactividad del terminal no borran el motivo; que la persona escriba, sí', () => con({}, (p) => {
  // contract: AC-01.pre1, AC-01.post5
  p.para(`Te espero: UC por aceptar · ${UC} · aceptarla en el panel`);
  p.pasa('SessionStart', {}, OTRA);
  p.pasa('PostToolUse', { tool_name: 'Bash' }, OTRA);
  p.pasa('PostToolUse', { tool_name: 'Bash', agent_id: 'a1b2c3', agent_type: 'specbox-fase' });
  p.pasa('Notification', { notification_type: 'idle_prompt', message: 'Claude is waiting for your input' });
  for (const l of p.latidos()) assert.deepEqual([l.waiting, l.waiting_reason, l.uc_id], ['decision', 'uc_acceptance', UC]);
  assert.equal(p.ultimo(OTRA).waiting, 'none');
  p.pasa('UserPromptSubmit', { prompt: 'sigue' });
  assert.equal(p.ultimo().waiting, 'none');
  assert.equal(p.ultimo().waiting_reason ?? null, null);
}));

// ── El envío: un tablero que no responde o de una versión anterior ─────

/** Un MCP falso con el latido. `caido()` y `anterior()` dicen cómo está en cada momento; `guardados`, lo que aceptó. */
async function mcpFalso({ caido = () => false, anterior = () => false }) {
  const guardados = [];
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      if (caido()) return res.writeHead(503).end();
      const m = JSON.parse(cuerpo);
      const cabeceras = { 'content-type': 'application/json', 'mcp-session-id': 's1' };
      if (m.id === undefined) return res.writeHead(202, cabeceras).end();
      const responder = (result) => res.writeHead(200, cabeceras).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
      if (m.method === 'initialize') return responder({ protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } });
      const { name, arguments: args } = m.params;
      const nuevos = Object.keys(args).filter((k) => k.startsWith('waiting_'));
      if (name === 'report_session_heartbeat' && anterior() && nuevos.length) {
        // Lo que contesta de verdad el servidor de la 6.63.0 a un campo que no conoce.
        const texto = `${nuevos.length} validation errors for call[report_session_heartbeat]\n${nuevos.map((k) => `${k}\n  Unexpected keyword argument [type=unexpected_keyword_argument]`).join('\n')}`;
        return responder({ content: [{ type: 'text', text: texto }], isError: true });
      }
      if (name === 'report_session_heartbeat') guardados.push(args);
      return responder({ content: [{ type: 'text', text: JSON.stringify({ success: true, state: 'live' }) }] });
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, guardados, cerrar: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}

async function conMcp(estado, prueba) {
  const mcp = await mcpFalso(estado);
  const p = proyecto({ url: mcp.url });
  try {
    await prueba(p, mcp);
  } finally {
    p.fin();
    await mcp.cerrar();
  }
}

async function hasta(condicion, ms, queja) {
  const limite = Date.now() + ms;
  while (!condicion()) {
    assert.ok(Date.now() < limite, queja());
    await espera(50);
  }
}

test('AC-01: si el tablero no responde, la señal se repite sola, y una espera que ya acabó no vuelve', async () => {
  // contract: AC-01.pre1, AC-01.post1
  let caido = true;
  await conMcp({ caido: () => caido }, async (p, { guardados }) => {
    p.para(`Te espero: UC por aceptar · ${UC} · aceptarla en el panel`);
    await espera(1000);
    assert.equal(guardados.length, 0);
    caido = false;
    await hasta(() => guardados.length > 0, 9000, () => 'la señal no ha llegado en 10 segundos');
    assert.deepEqual([guardados[0].waiting_reason, guardados[0].uc_id], ['uc_acceptance', UC]);

    caido = true;
    p.para(`Te espero: bloqueo · ${UC} · dos arreglos sin resultado`);
    await espera(500);
    caido = false;
    p.pasa('UserPromptSubmit', { prompt: 'sigue' });
    await hasta(() => guardados.at(-1).waiting === 'none', 5000, () => JSON.stringify(guardados));
    await espera(3000);
    assert.equal(guardados.at(-1).waiting, 'none', 'la espera que ya acabó no se manda después');
  });
});

test('AC-04: con un servidor anterior, el latido entra sin los campos nuevos', async () => {
  // contract: AC-04.pre1, AC-04.post3
  await conMcp({ anterior: () => true }, async (p, { guardados }) => {
    p.para(`Te espero: UC por aceptar · ${UC} · aceptarla en el panel`);
    await hasta(() => guardados.length > 0, 9000, () => 'el servidor anterior no ha guardado el latido');
    const [l] = guardados;
    assert.deepEqual(Object.keys(l).sort(), ['ended', 'phase', 'project_id', 'session_id', 'uc_id', 'waiting']);
    assert.deepEqual([l.waiting, l.uc_id], ['decision', UC]);
  });
});

// ── AC-05: los permisos y las paradas sin motivo ───────────────────────

test('AC-05: un permiso sin contestar lleva su motivo, sin el texto del aviso', () => con({}, (p) => {
  // contract: AC-05.pre1, AC-05.post1
  p.empieza('UC-4700');
  p.pasa('Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission to run: psql clientes' });
  const l = p.ultimo();
  assert.deepEqual([l.waiting, l.waiting_reason, l.uc_id], ['permission', 'permission', 'UC-4700']);
  assert.ok(!JSON.stringify(l).includes('psql'));
  p.pasa('PostToolUse', { tool_name: 'Bash' });
  assert.equal(p.ultimo().waiting, 'none');
}));

test('AC-05: pararse sin motivo lo dice la sesión que lleva la UC en curso, y ninguna otra', () => con({}, (p) => {
  // contract: AC-05.pre1, AC-05.post2, AC-05.post3
  const paradas = (sesion) => p.latidos(sesion).filter((l) => l.waiting_reason === 'no_reason').map((l) => l.uc_id);
  p.para('Hecho. ¿Sigo?');
  assert.deepEqual(paradas(SESION), [], 'sin UC en curso no dice nada');

  p.empieza('UC-4700');
  p.para('Los tests están en marcha.', { background_tasks: [{ id: 'b1', type: 'shell', status: 'running', command: 'bash scripts/ci-local.sh' }] });
  assert.deepEqual(paradas(SESION), [], 'con una tarea en segundo plano no está parada');
  p.para('Hecho. ¿Sigo?');
  assert.deepEqual([p.ultimo().waiting, ...paradas(SESION)], ['decision', 'UC-4700']);

  p.para('La respuesta a tu duda.', {}, OTRA);
  assert.deepEqual(paradas(OTRA), [], 'la UC en curso es de la primera');
  p.usa('get_uc', 'UC-4700', OTRA);
  p.para('La UC tiene cinco criterios.', {}, OTRA);
  assert.deepEqual(paradas(OTRA), [], 'mirarla no la hace suya');
  p.usa('mark_ac_batch', 'UC-4700', OTRA);
  p.para('Criterios marcados.', {}, OTRA);
  assert.deepEqual(paradas(OTRA), ['UC-4700'], 'trabajar en ella, sí');
}));

test('AC-04: si Claude Code no dice cuál fue el último mensaje, pararse no registra nada, como hasta ahora', () => con({}, (p) => {
  // contract: AC-04.pre1, AC-04.post1
  p.empieza('UC-4700');
  p.para(undefined);
  assert.equal(p.latidos().some((l) => l.waiting !== 'none'), false);
}));
