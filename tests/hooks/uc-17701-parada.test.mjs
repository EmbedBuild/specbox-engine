/**
 * UC-17701 (US-177) — una sesión con trabajo lanzado solo se para con un motivo.
 *
 * Los hooks de verdad, los que `.claude/settings.json` registra para cada evento, sobre un repositorio de git y contra un
 * tablero falso (un servidor MCP por HTTP): qué cuenta como trabajo lanzado, cuándo la sesión sigue y qué aviso recibe,
 * cuándo se para y qué queda en el tablero. Donde la regla no actúa, la prueba comprueba también que sin eso sí actúa.
 * Lo que hace el servidor, en tests/test_uc_17701_parada.py. El contrato está en
 * .quality/evidence/UC-17701/acceptance/contract.json.
 * Ejecutar: node --test tests/hooks/uc-17701-parada.test.mjs
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluateDecision } from '../../.claude/hooks/lib/autopilot.mjs';
import { leerMotivo } from '../../.claude/hooks/lib/parada.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOKS = join(repoRoot, '.claude/hooks');
const AJUSTES = JSON.parse(readFileSync(join(repoRoot, '.claude/settings.json'), 'utf8')).hooks;
const LOS_NUESTROS = ['uc-state-marker', 'session-heartbeat', 'stop-reason-guard'];
const SESION = '3f2c9a1e-7b44-4d2a-9c11-0a5b6e7d8f90';
const OTRA = '9a8b7c6d-0000-4000-8000-123456789abc';
const CI = { id: 'b1', type: 'shell', status: 'running', description: 'CI local', command: 'bash scripts/ci-local.sh' };
const SEIS = {
  criteria_approval: 'criterios por aprobar',
  uc_acceptance: 'UC por aceptar',
  product_decision: 'decisión de producto',
  irreversible: 'algo irreversible',
  person_only: 'solo lo puede hacer la persona',
  blocked: 'bloqueo',
};

// ── Un tablero falso ───────────────────────────────────────────────────

const APROBADA = { state: 'approved', by: 'Ana Ruiz', at: '2026-12-28T10:05:00+00:00' };
const ACEPTADA = { human_acceptance: { by: 'Ana Ruiz', by_id: 'ana', at: '2026-12-28T16:20:00+00:00' } };
const criterio = (id, verification) => ({ id, text: `Criterio ${id}`, done: true, verification, evidence: [] });

/** Una UC como la da get_uc. */
const uc = (id, { us = 'US-47', ep = 'EP-05', status = 'backlog', ...mas } = {}) => ({
  uc_id: id, name: `Caso ${id}`, us_id: us, us_name: `Historia ${us}`, epic_id: ep, status, satellite: null,
  acceptance_criteria: [criterio('AC-01', 'automated_test')], human_acceptance: null, criteria_approval: APROBADA,
  exam_seals: [{ repo: 'tienda', commit: 'a'.repeat(40), marks: [], number: 1 }],
  machine_receipt: { signed: 1, total: 1, missing: [], declared: [], authorized_machines: 1, receipts: [] },
  ...mas,
});

/**
 * El servidor MCP de un tablero con dos historias de la épica EP-05 (US-47 y US-48) y una suelta (US-99), que es la que daría
 * una búsqueda sin historia. `modo` es el de la medida stop_reason (null: nadie lo ha elegido).
 */
async function tablero(cambios = {}) {
  const t = {
    modo: 'block', aprobacion: 'warn', vivo: 'si', examen: 'igual', eventos: [], preguntas: [],
    ucs: [uc('UC-9901', { us: 'US-99', ep: null }), uc('UC-9902', { us: 'US-99', ep: null }), uc('UC-4701'), uc('UC-4702'), uc('UC-4801', { us: 'US-48' })],
    ...cambios,
  };
  t.uc = (id) => t.ucs.find((u) => u.uc_id === id);
  const cambio = () => ({ repo: 'tienda', changed: true, marks: [], files: [{ path: 'tests/a.test.mjs', change: 'modified' }], files_total: 1 });
  const detalle = (u) => ({ ...u, exam_checks: t.examen === 'cambiado' ? [cambio()] : [] });
  const tools = {
    set_auth_token: () => ({ success: true }),
    get_enforcement_policy: () => ({
      success: true,
      policy: {
        origin: 'existing',
        measures: {
          ac_approval: { mode: t.aprobacion, source: 'set' },
          stop_reason: t.modo ? { mode: t.modo, source: 'set' } : { mode: 'warn', source: 'default' },
        },
      },
    }),
    get_uc: ({ uc_id: id }) => (t.uc(id) ? detalle(t.uc(id)) : { error: `Use Case ${id} not found`, code: 'UC_NOT_FOUND' }),
    get_us: ({ us_id: us }) => ({ us_id: us, use_cases: t.ucs.filter((u) => u.us_id === us).map((u) => ({ uc_id: u.uc_id, status: u.status })) }),
    find_next_uc: ({ us, epic, satellite, uc_scope: alcance }) => {
      const suyas = t.ucs.filter((u) => u.status === 'backlog' && (!us || u.us_id === us) && (!epic || u.epic_id === epic)
        && (!satellite || u.satellite === satellite) && (!alcance?.length || alcance.includes(u.uc_id)));
      const aprobada = suyas.find((u) => t.aprobacion === 'off' || u.criteria_approval?.state === 'approved');
      if (aprobada || !suyas.length) return { result: aprobada ? detalle(aprobada) : null };
      if (t.aprobacion === 'block') return { result: { error: 'Ninguna UC pendiente tiene sus criterios aprobados', code: 'NO_APPROVED_UC', unapproved_ucs: suyas.map((u) => u.uc_id) } };
      return { result: { ...detalle(suyas[0]), enforcement_warnings: [{ measure: 'ac_approval', outcome: 'warned' }] } };
    },
    check_exam: () => {
      if (t.examen === 'sin respuesta') return { success: false, code: 'EXAM_CHECKS_NOT_READY', error: 'sin tabla' };
      const cambiado = t.examen === 'cambiado';
      return { success: true, status: cambiado ? 'changed' : 'unchanged', needs_person: cambiado, acceptance: 'unseen', ...(cambiado ? cambio() : { changed: false, files: [], marks: [] }) };
    },
    record_enforcement_event: (args) => {
      t.eventos.push(args);
      return { success: true, recorded: true };
    },
  };
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      if (t.vivo === 'mudo') return; // acepta la conexión y no contesta nunca
      if (t.vivo === 'caido') return res.writeHead(503).end();
      const m = JSON.parse(cuerpo);
      const cabeceras = { 'content-type': 'application/json', 'mcp-session-id': 's1' };
      if (m.id === undefined) return res.writeHead(202, cabeceras).end();
      const responder = (result) => res.writeHead(200, cabeceras).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
      if (m.method === 'initialize') return responder({ protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } });
      const { name, arguments: args } = m.params;
      t.preguntas.push(name);
      const r = tools[name]?.(args) ?? { success: true };
      return responder({ content: [{ type: 'text', text: JSON.stringify(r) }], structuredContent: r });
    });
  });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  t.url = `http://127.0.0.1:${server.address().port}/mcp`;
  t.cerrar = () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); });
  return t;
}

// ── Un proyecto y sus sesiones ─────────────────────────────────────────

/** Los hooks nuestros que Claude Code lanzaría para ese evento y esa herramienta. */
function registrados(evento, herramienta = '') {
  const nombres = (AJUSTES[evento] || [])
    .filter((g) => !g.matcher || new RegExp(`^(?:${g.matcher})$`).test(herramienta))
    .flatMap((g) => g.hooks.map((h) => /hooks\/([a-z-]+)\.mjs/.exec(h.command)?.[1]));
  return LOS_NUESTROS.filter((n) => nombres.includes(n));
}

/** «tienda», con su satélite «api» en repositorios/api. `abierta`: la carpeta en la que se abre la sesión. */
function proyecto(t, nivel, abierta) {
  const base = mkdtempSync(join(tmpdir(), 'uc-17701-'));
  const raiz = join(base, 'tienda');
  const apuntados = join(base, 'latidos.jsonl');
  const escribir = (rel, texto) => {
    mkdirSync(dirname(join(base, rel)), { recursive: true });
    writeFileSync(join(base, rel), texto);
  };
  const ajustes = (level) => escribir('tienda/.claude/settings.local.json', JSON.stringify({
    multirepo: { enabled: true, role: 'orchestrator', satellites: { api: { repo: 'Acme/api', path: 'repositorios/api' } } },
    specbox: { autopilot: { level } },
  }));
  ajustes(nivel);
  escribir('tienda/.claude/project-config.json', JSON.stringify({ boardId: 'Acme/tienda', backend_type: 'native' }));
  escribir('tienda/repositorios/api/.claude/settings.local.json', JSON.stringify({ multirepo: { enabled: true, role: 'satellite', orchestrator: '../..' } }));
  escribir('casa/bin/mcp-headers.mjs', "export async function headersFor() { return { Authorization: 'Bearer prueba' }; }\n");
  for (const cwd of [raiz, join(raiz, 'repositorios/api')]) {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=p', '-c', 'user.email=p@example.com', ...args], { cwd, stdio: 'ignore' });
    git('init', '-q', '-b', 'main');
    git('commit', '-q', '--allow-empty', '-m', 'base');
    git('checkout', '-q', '-b', 'feature/UC-4701-avisos');
    git('commit', '-q', '--allow-empty', '-m', 'entrega');
  }
  const env = {
    ...process.env, TZ: 'Europe/Madrid', SPECBOX_HOME: join(base, 'casa'), SPECBOX_MCP_URL: t.url, SPECBOX_HEARTBEAT_DRY_RUN: apuntados,
    CLAUDE_PROJECT_DIR: join(raiz, abierta),
  };
  for (const v of ['SPECBOX_HEARTBEAT', 'SPECBOX_ENFORCEMENT_POLICY']) delete env[v];

  const lanza = (nombre, entrada) => new Promise((ok, no) => {
    const hijo = spawn(process.execPath, [join(HOOKS, `${nombre}.mjs`)], { cwd: p.dir, env });
    const r = { nombre, stdout: '', stderr: '' };
    hijo.stdout.on('data', (c) => (r.stdout += c));
    hijo.stderr.on('data', (c) => (r.stderr += c));
    hijo.on('error', no);
    hijo.on('close', (codigo) => ok({ ...r, codigo }));
    hijo.stdin.end(JSON.stringify(entrada));
  });
  const p = {
    dir: join(raiz, abierta),
    /** La sesión cambia de carpeta, como con `cd`. */
    en: (rel) => { p.dir = join(raiz, rel); },
    nivel: ajustes,
    /** La copia de los modos del tablero vale diez minutos: sin ella se vuelven a preguntar. */
    olvidaLosModos: () => rmSync(join(p.dir, '.quality/enforcement_policy.json'), { force: true }),
    /** Un evento de Claude Code, con los hooks nuestros que le tocan, todos a la vez como los lanza él. */
    pasa: (evento, entrada = {}, sesion = SESION) => Promise.all(
      registrados(evento, entrada.tool_name).map((n) => lanza(n, { hook_event_name: evento, session_id: sesion, cwd: p.dir, ...entrada })),
    ),
    escribe: (prompt, sesion = SESION) => p.pasa('UserPromptSubmit', { prompt }, sesion),
    /** La sesión usa una herramienta: por defecto, una orden. */
    hace: (tool = 'Bash', sesion = SESION) => p.pasa('PostToolUse', { tool_name: tool, tool_input: {}, tool_response: {} }, sesion),
    usa: (tool, id, respuesta = {}, sesion = SESION, entrada = {}) => p.pasa('PostToolUse', {
      tool_name: `mcp__SpecBox-MCP__${tool}`, tool_input: { board_id: 'Acme/tienda', uc_id: id, ...entrada },
      tool_response: [{ type: 'text', text: JSON.stringify({ uc_id: id, ...respuesta }) }],
    }, sesion),
    async empieza(id, sesion = SESION) {
      t.uc(id).status = 'in_progress';
      const marcador = { uc_id: id, us_id: t.uc(id).us_id, feature: id, board_id: 'Acme/tienda', started_at: '2026-12-29T09:00:00+00:00' };
      await p.usa('start_uc', id, { ...t.uc(id), active_uc_marker: marcador }, sesion);
    },
    /** La UC queda en revisión: criterios marcados y movida. */
    async revisa(id, cambios = {}) {
      Object.assign(t.uc(id), { status: 'review', ...cambios });
      await p.usa('move_uc', id, { success: true }, SESION, { target: 'review' });
    },
    async cierra(id, sesion = SESION) {
      t.uc(id).status = 'done';
      await p.usa('complete_uc', id, { success: true }, sesion);
    },
    /** La sesión va a terminar el turno con ese mensaje. `sigue`: la regla no la deja, y le dice `aviso`. */
    async para(texto = 'Hecho. ¿Sigo?', entrada = {}, sesion = SESION) {
      const inicio = Date.now();
      const rs = await p.pasa('Stop', { stop_hook_active: false, last_assistant_message: texto, background_tasks: [], session_crons: [], ...entrada }, sesion);
      assert.ok(rs.length, 'ningún hook de la señal mira el final del turno');
      const dicho = rs.map((r) => {
        const json = r.stdout.trim() ? JSON.parse(r.stdout) : {};
        assert.ok([0, 2].includes(r.codigo), `${r.nombre} sale con ${r.codigo}: ${r.stderr}`);
        return r.codigo === 2 ? r.stderr : (json.decision === 'block' && json.reason) || json.hookSpecificOutput?.additionalContext || '';
      }).filter(Boolean).join('\n');
      return { sigue: dicho !== '', aviso: dicho, ms: Date.now() - inicio };
    },
    latidos: (sesion = SESION) => (existsSync(apuntados) ? readFileSync(apuntados, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [])
      .filter((l) => l.session_id === sesion),
    /** Cómo la deja el tablero: `{ waiting, motivo, uc }` del último latido. */
    queda(sesion = SESION) {
      const l = p.latidos(sesion).at(-1) ?? {};
      return { waiting: l.waiting ?? 'none', motivo: l.waiting_reason ?? null, uc: l.uc_id ?? null };
    },
    sinMotivo: (sesion = SESION) => p.latidos(sesion).some((l) => l.waiting_reason === 'no_reason'),
    fin: () => rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
  };
  return p;
}

/** Un proyecto con su tablero. `nivel`: el del autopilot; `abierta`: la carpeta de la sesión; el resto, del tablero. */
async function con({ nivel = 'equilibrado', abierta = '', ...cambios }, prueba) {
  const t = await tablero(cambios);
  const p = proyecto(t, nivel, abierta);
  try {
    await prueba(p, t);
  } finally {
    p.fin();
    await t.cerrar();
  }
}

/** La persona lanza `encargo` y la sesión arranca UC-4701. */
async function lanzada(p, encargo = '/implement US-47') {
  await p.escribe(encargo);
  await p.empieza('UC-4701');
}

const sePara = (r, porque) => assert.deepEqual([r.sigue, r.aviso], [false, ''], porque);
const dice = (r, ...partes) => {
  assert.ok(r.sigue, 'la sesión tenía que seguir');
  for (const parte of partes) assert.match(r.aviso, parte instanceof RegExp ? parte : new RegExp(parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
};

describe('UC-17701', { concurrency: 6 }, () => {
  // ── AC-01: sin motivo, sigue ─────────────────────────────────────────

  for (const nivel of ['equilibrado', 'agresivo']) {
    test(`AC-01: en «${nivel}», con una UC a medias y sin motivo, la sesión sigue y el aviso dice cómo`, () => con({ nivel }, async (p) => {
      // contract: AC-01.pre1, AC-01.post1, AC-01.post2
      await lanzada(p);
      const r = await p.para('He terminado la primera parte. ¿Sigo con la segunda?');
      dice(r, 'UC-4701', 'Te espero:', /opción recomendada/i, /cola de decisiones/i, 'publish_decision', ...Object.values(SEIS));
      assert.equal(p.queda().waiting, 'none', 'no queda en espera');
    }));
  }

  test('AC-01: /implement y las reglas de todo proyecto enseñan la línea y los seis motivos, como los lee la regla', () => {
    // contract: AC-01.post2, AC-03.post1
    for (const guia of ['.claude/skills/implement/SKILL.md', 'rules/GLOBAL_RULES.md']) {
      const texto = readFileSync(join(repoRoot, guia), 'utf8').replace(/\s+/g, ' ');
      assert.match(texto, /Te espero: <motivo> · UC-XXXX · <lo que necesitas>/, guia);
      for (const [clave, motivo] of Object.entries(SEIS)) {
        assert.ok(texto.includes(motivo), `${guia} no dice «${motivo}»`);
        assert.deepEqual(leerMotivo(`Te espero: ${motivo} · UC-4701 · algo`), { motivo: clave, uc: 'UC-4701', detalle: 'algo' });
      }
    }
  });

  test('AC-01: el encargo en una frase vale lo mismo que /implement, y preparar su plan no lanza nada', () => con({}, async (p) => {
    // contract: AC-01.pre1, AC-01.post1
    await p.escribe('prepara el plan de US-47');
    sePara(await p.para('El plan está listo. ¿Lo apruebas?'), 'preparar el plan no es lanzarla');
    await p.escribe('dale con la US-47');
    await p.empieza('UC-4701');
    dice(await p.para(), 'UC-4701');
    await p.cierra('UC-4701');
    dice(await p.para('UC-4701 cerrada.'), 'UC-4702');
  }));

  test('AC-01: valen el id en minúsculas, la ruta del plan y el contexto del editor delante; lo pegado, lo seleccionado y el aviso de otra tarea, no', async () => {
    // contract: AC-01.pre1, AC-01.post1
    const lanzan = [
      '/implement us-47',
      '/implement', // sin id: la historia de la UC que arranca
      '/implement doc/plans/US-47-avisos_plan.md',
      '<ide_opened_file>The user opened doc/prd/US-99.md in the IDE.</ide_opened_file>\n/implement US-47',
    ];
    const noLanzan = [
      'dale con la US-48', // la UC que arranca es de otra historia
      'mira este registro\n<pasted_content id="7c1">\nUC-4701 falla en US-47\n</pasted_content id="7c1">',
      '<ide_selection>US-47: avisos</ide_selection>\n¿qué hace esto?',
      '<task-notification><summary>Agent "Fase de US-47" finished</summary></task-notification>',
      '<cross-session-message from="otra">dale con la US-47</cross-session-message>',
    ];
    await Promise.all([...lanzan, ...noLanzan].map((encargo) => con({}, async (p) => {
      await lanzada(p, encargo);
      assert.equal((await p.para()).sigue, lanzan.includes(encargo), encargo);
    })));
  });

  test('AC-01: la UC de un satélite cuenta igual, esté la sesión en su carpeta o en la del orquestador', () => con({}, async (p) => {
    // contract: AC-01.pre1, AC-01.post1
    await p.escribe('/implement US-47');
    p.en('repositorios/api');
    await p.empieza('UC-4701');
    dice(await p.para(), 'UC-4701');
    p.en('');
    dice(await p.para(), 'UC-4701');
    p.en('repositorios/api');
    await p.cierra('UC-4701');
    p.en('');
    dice(await p.para('UC-4701 cerrada.'), 'UC-4702');
  }));

  test('AC-01: con la regla en «block», la cola de decisiones cuenta como encendida', () => con({}, async (p, t) => {
    // contract: AC-01.pre1, AC-01.post3
    const decide = () => evaluateDecision('stitch_config_decision', { projectPath: p.dir, defaultOption: 'a' }).action;
    assert.equal(decide(), 'ask', 'sin saber el modo, como siempre');
    await lanzada(p);
    await p.para();
    assert.equal(decide(), 'queue');
    assert.equal(evaluateDecision('destructive_action', { projectPath: p.dir, defaultOption: 'a' }).action, 'ask', 'lo irreversible se pregunta');
    t.modo = 'warn';
    p.olvidaLosModos();
    await p.para();
    assert.equal(decide(), 'ask');
  }));

  test('AC-01: una sesión que trabaja en la misma UC sin decir un motivo no recibe avisos sin fin', () => con({}, async (p) => {
    // contract: AC-01.pre1, AC-01.post1
    await lanzada(p);
    let avisos = 0;
    while (avisos < 30 && (await p.para()).sigue) {
      avisos += 1;
      await p.hace('mcp__SpecBox-MCP__get_uc');
    }
    assert.equal(avisos, 20);
    assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'no_reason', uc: 'UC-4701' });
    await p.cierra('UC-4701');
    dice(await p.para('UC-4701 cerrada.'), 'UC-4702'); // otra UC, otra cuenta
  }));

  // ── AC-02: de una UC a la siguiente ──────────────────────────────────

  test('AC-02: al cerrar una UC sigue con la siguiente aprobada de su historia, y al acabar la última se para', () => con({}, async (p, t) => {
    // contract: AC-02.pre1, AC-02.post1, AC-02.post2
    await lanzada(p);
    await p.cierra('UC-4701');
    const r = await p.para('UC-4701 cerrada.');
    dice(r, 'UC-4702', 'Caso UC-4702');
    assert.doesNotMatch(r.aviso, /UC-9901/, 'la de otra historia, no');
    await p.empieza('UC-4702');
    await p.cierra('UC-4702');
    sePara(await p.para('Resumen de la historia: dos UC cerradas.'), 'no queda ninguna de la historia');
    assert.equal(p.queda().waiting, 'none');
    const preguntas = t.preguntas.length;
    sePara(await p.para('De nada.'));
    assert.equal(t.preguntas.length, preguntas, 'una historia acabada no vuelve a preguntar al tablero');
  }));

  test('AC-02: con una épica, la siguiente puede ser de otra de sus historias', () => con({}, async (p, t) => {
    // contract: AC-02.pre1, AC-02.post1
    t.uc('UC-4702').status = 'done';
    await lanzada(p, '/implement EP-05');
    await p.cierra('UC-4701');
    dice(await p.para('UC-4701 cerrada.'), 'UC-4801');
  }));

  test('AC-02: una sola UC lanzada se para al cerrarla, aunque queden otras aprobadas en la historia', () => con({}, async (p) => {
    // contract: AC-02.pre1, AC-02.post2
    await lanzada(p, '/implement UC-4701');
    dice(await p.para(), 'UC-4701');
    await p.cierra('UC-4701');
    sePara(await p.para('UC-4701 cerrada.'), 'una sola UC: es lo que lanzó');
    assert.equal(p.queda().waiting, 'none');
  }));

  test('AC-02: abierta en un satélite, la siguiente es de ese satélite', () => con({ abierta: 'repositorios/api' }, async (p, t) => {
    // contract: AC-02.pre1, AC-02.post1, AC-02.post2
    t.ucs.push(uc('UC-4703', { satellite: 'api' }));
    await lanzada(p);
    await p.cierra('UC-4701');
    const r = await p.para('UC-4701 cerrada.');
    dice(r, 'UC-4703');
    assert.doesNotMatch(r.aviso, /UC-4702/, 'la de otro repositorio, no');
    await p.empieza('UC-4703');
    await p.cierra('UC-4703');
    sePara(await p.para('UC-4703 cerrada.'), 'lo que queda es de otro repositorio');
  }));

  test('AC-02: si la siguiente no tiene sus criterios aprobados, se para esperando que se aprueben', async () => {
    // contract: AC-02.pre1, AC-02.post1
    for (const aprobacion of ['warn', 'block']) {
      await con({ aprobacion }, async (p, t) => {
        t.uc('UC-4702').criteria_approval = { state: 'none' };
        await lanzada(p);
        await p.cierra('UC-4701');
        sePara(await p.para('UC-4701 cerrada.'), aprobacion);
        assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'criteria_approval', uc: 'UC-4702' }, aprobacion);
      });
    }
    await con({ aprobacion: 'off' }, async (p, t) => {
      t.uc('UC-4702').criteria_approval = { state: 'none' };
      await lanzada(p);
      await p.cierra('UC-4701');
      dice(await p.para('UC-4701 cerrada.'), 'UC-4702'); // un tablero que no pide aprobarlos
    });
  });

  // ── AC-03: con un motivo, se para ────────────────────────────────────

  for (const modo of ['warn', 'block']) {
    test(`AC-03: en «${modo}», con cualquiera de los seis motivos se para y queda el motivo, la UC y la frase`, () => con({ modo }, async (p, t) => {
      // contract: AC-03.pre1, AC-03.post1, AC-03.post2
      t.uc('UC-4702').criteria_approval = { state: 'none' };
      await lanzada(p);
      assert.equal((await p.para()).sigue, modo === 'block');
      assert.deepEqual(t.eventos.map((e) => e.outcome), [modo === 'block' ? 'blocked' : 'warned'], 'sin motivo, la regla actúa');
      await p.revisa('UC-4701');
      for (const [clave, texto] of Object.entries(SEIS)) {
        const id = clave === 'criteria_approval' ? 'UC-4702' : 'UC-4701';
        await p.escribe('¿cómo vas?');
        sePara(await p.para(`Esto es lo que hay.\n\nTe espero: ${texto} · ${id} · lo que necesito de ti`), texto);
        assert.deepEqual(p.queda(), { waiting: 'decision', motivo: clave, uc: id });
        assert.equal(p.latidos().at(-1).waiting_detail, 'lo que necesito de ti');
      }
      assert.deepEqual(t.eventos.slice(1).filter((e) => e.outcome !== 'passed'), [], 'pararse con motivo no se apunta como falta');
    }));
  }

  test('AC-03: con la UC en revisión a falta de la aceptación, no hace falta la línea', () => con({}, async (p) => {
    // contract: AC-03.pre1, AC-03.post2
    await lanzada(p);
    await p.revisa('UC-4701');
    sePara(await p.para('La PR está abierta. Cuando la aceptes en el panel, la fusiono.'));
    assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'uc_acceptance', uc: 'UC-4701' });
  }));

  // ── AC-04: el motivo ya está resuelto ────────────────────────────────

  const ACEPTAR = 'Te espero: UC por aceptar · UC-4701 · aceptarla en el panel';

  test('AC-04: si la UC ya está aceptada, sigue y el aviso dice quién y cuándo', () => con({}, async (p) => {
    // contract: AC-04.pre1, AC-04.post1
    await lanzada(p);
    await p.revisa('UC-4701', ACEPTADA);
    dice(await p.para(ACEPTAR), 'UC-4701', 'Ana Ruiz', /28[/ ](12|de diciembre)/, '17:20');
    dice(await p.para('La PR está abierta.'), 'UC-4701', 'Ana Ruiz'); // y sin la línea, igual
    assert.equal(p.queda().waiting, 'none');
  }));

  test('AC-04: si los criterios ya están aprobados, sigue y el aviso dice quién y cuándo', () => con({}, async (p) => {
    // contract: AC-04.pre1, AC-04.post2
    await lanzada(p);
    await p.cierra('UC-4701');
    dice(await p.para('Te espero: criterios por aprobar · UC-4702 · los tres de la UC'), 'UC-4702', 'Ana Ruiz', /28[/ ](12|de diciembre)/, '11:05');
  }));

  test('AC-04: si el examen cambió después de aceptarla, sigue haciendo falta la persona', () => con({ examen: 'cambiado' }, async (p, t) => {
    // contract: AC-04.pre1, AC-04.post1
    await lanzada(p);
    await p.revisa('UC-4701', ACEPTADA);
    sePara(await p.para(ACEPTAR));
    assert.equal(p.queda().motivo, 'uc_acceptance');
    t.examen = 'igual';
    dice(await p.para(ACEPTAR), 'UC-4701', 'Ana Ruiz');
  }));

  test('AC-04: en «warn», un motivo ya resuelto queda como parada sin motivo', () => con({ modo: 'warn' }, async (p) => {
    // contract: AC-04.pre1, AC-04.post1
    await lanzada(p);
    await p.revisa('UC-4701', ACEPTADA);
    sePara(await p.para(ACEPTAR));
    assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'no_reason', uc: 'UC-4701' });
  }));

  // ── AC-05: dos avisos como mucho ─────────────────────────────────────

  test('AC-05: tras dos avisos sin hacer nada se para y queda sin motivo; una acción entre ellos pone la cuenta a cero', () => con({}, async (p) => {
    // contract: AC-05.pre1, AC-05.post1, AC-05.post2
    await lanzada(p);
    for (const tool of ['Bash', 'Write', 'Edit', 'mcp__SpecBox-MCP__get_uc']) {
      dice(await p.para(), 'UC-4701');
      await p.hace(tool);
    }
    dice(await p.para('Sigo.'), 'UC-4701');
    dice(await p.para('Sigo.'), 'UC-4701');
    assert.equal(p.sinMotivo(), false);
    sePara(await p.para('Sigo.'));
    assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'no_reason', uc: 'UC-4701' });
    await p.escribe('¿qué pasa?');
    dice(await p.para('Nada, sigo.'), 'UC-4701');
  }));

  // ── AC-06: cuándo no actúa ───────────────────────────────────────────

  const CALLA = {
    'sin trabajo lanzado': async (p) => {
      await p.escribe('arregla el botón de guardar');
      await p.empieza('UC-4701');
      return p.para();
    },
    'en otra sesión de la misma carpeta': async (p) => {
      await lanzada(p);
      await p.escribe('¿qué hace este fichero?', OTRA);
      return p.para('Lee los avisos.', {}, OTRA);
    },
    'con el CI en segundo plano': async (p) => {
      await lanzada(p);
      return p.para('El CI está en marcha.', { background_tasks: [CI] });
    },
    'con un subagente en segundo plano': async (p) => {
      await lanzada(p);
      return p.para('La fase 1 está en marcha.', { background_tasks: [{ id: 'a1', type: 'subagent', status: 'running', description: 'Fase 1', agent_type: 'specbox-fase' }] });
    },
    'con una tarea programada': async (p) => {
      await lanzada(p);
      return p.para('Lo miro en diez minutos.', { session_crons: [{ id: 'c1', schedule: '*/10 * * * *', recurring: false, prompt: 'mira el despliegue' }] });
    },
    'con el tablero caído': async (p, t) => {
      await lanzada(p);
      t.vivo = 'caido';
      return p.para();
    },
  };
  for (const [caso, prueba] of Object.entries(CALLA)) {
    test(`AC-06: ${caso}, el turno termina sin aviso`, () => con({}, async (p, t) => {
      // contract: AC-06.pre1, AC-06.post1, AC-06.post3, AC-06.post5
      sePara(await prueba(p, t));
      assert.deepEqual(t.eventos, []);
      if (/segundo plano|programada/.test(caso)) assert.equal(p.sinMotivo(), false, 'sigue sola: no está parada');
      t.vivo = 'si';
      await p.escribe('/implement UC-4701');
      dice(await p.para(), 'UC-4701'); // sin eso, actúa
    }));
  }

  for (const nivel of ['low', 'conservador']) {
    test(`AC-06: en autopilot «${nivel}» el turno termina sin aviso`, () => con({ nivel }, async (p, t) => {
      // contract: AC-06.pre1, AC-06.post2
      await lanzada(p);
      sePara(await p.para());
      assert.deepEqual(t.eventos, []);
      p.nivel('equilibrado');
      dice(await p.para(), 'UC-4701');
    }));
  }

  test('AC-06: si el tablero no contesta, el turno termina en tres segundos como mucho', () => con({}, async (p, t) => {
    // contract: AC-06.pre1, AC-06.post5
    await lanzada(p);
    t.vivo = 'mudo';
    const r = await p.para();
    sePara(r);
    assert.ok(r.ms < 3500, `ha tardado ${r.ms} ms, con el arranque del hook`);
    t.vivo = 'si';
    dice(await p.para(), 'UC-4701');
  }));

  test('AC-06: un servidor de desarrollo abierto no es trabajo en marcha', () => con({}, async (p) => {
    // contract: AC-06.pre1, AC-06.post3
    await lanzada(p);
    for (const command of ['pnpm dev', 'cd apps/web && npm run dev -- --port 4000', 'npx vite', 'flutter run -d chrome', 'php artisan serve', 'uv run uvicorn api:app --reload', 'docker compose up']) {
      dice(await p.para('Listo.', { background_tasks: [{ ...CI, description: 'servidor', command }] }), 'UC-4701');
      await p.hace();
    }
    sePara(await p.para('Listo.', { background_tasks: [{ ...CI, command: 'pnpm dev' }, CI] }), 'con el CI además, sí');
    sePara(await p.para('Listo.', { background_tasks: [{ ...CI, command: 'pnpm build && pnpm test:e2e' }] }), 'una compilación sí es trabajo');
  }));

  test('AC-06: si la persona pidió parar, no actúa hasta que relanza el trabajo', () => con({}, async (p) => {
    // contract: AC-06.pre1, AC-06.post4
    await lanzada(p);
    const ordenes = ['para', '¡Para!', 'para un momento, que miro una cosa', 'Vale, para ya.', 'detente', 'stop', 'espera', 'no sigas', 'déjalo aquí', 'para la UC-4701'];
    const relanzan = ['sigue', 'Vale, continúa', 'adelante con la siguiente', '/implement US-47', 'dale'];
    for (const [i, orden] of ordenes.entries()) {
      await p.escribe(orden);
      sePara(await p.para('Paro aquí.'), orden);
      await p.escribe('¿qué te queda?');
      sePara(await p.para('Me queda la segunda parte.'), `${orden}: también en los turnos siguientes`);
      await p.escribe(relanzan[i % relanzan.length]);
      dice(await p.para(), 'UC-4701');
    }
    assert.equal(p.sinMotivo(), false, 'la persona ya sabe por qué se para');
    for (const normal of ['para la UC-4702 usa la otra rama', 'espera a que acabe el CI y fusiona', '¿para cuándo?', 'déjalo como estaba y sigue']) {
      await p.escribe(normal);
      assert.ok((await p.para()).sigue, `«${normal}» no es pedir que pare`);
    }
  }));

  test('AC-06: pedir otra cosa con un comando deja la regla en pausa hasta que se relanza', () => con({}, async (p) => {
    // contract: AC-06.pre1, AC-06.post4
    await lanzada(p);
    dice(await p.para(), 'UC-4701');
    await p.escribe('/handoff');
    sePara(await p.para('El estado queda guardado.'));
    await p.escribe('/plan US-48');
    sePara(await p.para('El plan está listo. ¿Aceptas los casos límite?'));
    await p.escribe('sí, los tres');
    sePara(await p.para('Hecho. ¿Algo más?'));
    await p.escribe('sigue');
    dice(await p.para(), 'UC-4701');
  }));

  // ── AC-07: los tres modos ────────────────────────────────────────────

  test('AC-07: en «off» no actúa ni apunta nada', () => con({ modo: 'off' }, async (p, t) => {
    // contract: AC-07.pre1, AC-07.post1
    await lanzada(p);
    sePara(await p.para());
    assert.deepEqual(t.eventos, []);
    t.modo = 'block';
    p.olvidaLosModos();
    dice(await p.para(), 'UC-4701');
  }));

  for (const modo of ['warn', null]) {
    test(`AC-07: ${modo ? 'en «warn»' : 'sin modo elegido'} apunta la parada y no la impide`, () => con({ modo }, async (p, t) => {
      // contract: AC-07.pre1, AC-07.post2, AC-07.post4
      await lanzada(p);
      sePara(await p.para('Falta la contraseña de Marta. ¿Sigo?'));
      assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'no_reason', uc: 'UC-4701' });
      assert.deepEqual(t.eventos, [{ measure: 'stop_reason', uc_id: 'UC-4701', outcome: 'warned', board_id: 'Acme/tienda', details: { reason: 'no_reason' } }]);
    }));
  }

  test('AC-07: en «block» apunta el bloqueo y, cuando se para con un motivo, que se corrigió', () => con({}, async (p, t) => {
    // contract: AC-07.pre1, AC-07.post3
    await lanzada(p);
    dice(await p.para(), 'UC-4701');
    assert.deepEqual(t.eventos, [{ measure: 'stop_reason', uc_id: 'UC-4701', outcome: 'blocked', board_id: 'Acme/tienda', details: { reason: 'no_reason' } }]);
    sePara(await p.para('Te espero: bloqueo · UC-4701 · dos arreglos sin resultado'));
    assert.deepEqual(t.eventos.map((e) => [e.outcome, e.uc_id]), [['blocked', 'UC-4701'], ['passed', 'UC-4701']]);
    assert.ok(!JSON.stringify(t.eventos).includes('arreglos'), 'la frase no se apunta');
  }));

  // ── AC-08: «UC por aceptar» en «agresivo» ────────────────────────────

  test('AC-08: por aceptar en agresivo, se para si el examen cambió o si un criterio lo declara el agente', async () => {
    // contract: AC-08.pre1, AC-08.post1
    const declarado = { machine_receipt: { signed: 1, total: 2, missing: [], declared: ['AC-02'], authorized_machines: 1, receipts: [] } };
    for (const [tableroCon, cambios] of [[{ examen: 'cambiado' }, {}], [{}, declarado], [{ examen: 'sin respuesta' }, {}]]) {
      for (const texto of [ACEPTAR, 'La PR está abierta.']) {
        await con({ nivel: 'agresivo', ...tableroCon }, async (p) => {
          await lanzada(p);
          await p.revisa('UC-4701', cambios);
          sePara(await p.para(texto), JSON.stringify(tableroCon));
          assert.deepEqual(p.queda(), { waiting: 'decision', motivo: 'uc_acceptance', uc: 'UC-4701' });
        });
      }
    }
  });

  test('AC-08: por aceptar en agresivo, si la fusión no necesita a la persona, sigue y el aviso dice que puede fusionar', () => con({ nivel: 'agresivo' }, async (p) => {
    // contract: AC-08.pre1, AC-08.post2
    await lanzada(p);
    await p.revisa('UC-4701');
    dice(await p.para(ACEPTAR), 'UC-4701', /puedes fusionar/i);
    dice(await p.para('La PR está abierta.'), 'UC-4701', /puedes fusionar/i);
  }));
});
