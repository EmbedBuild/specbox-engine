/**
 * UC-15703 (US-157): el tope de vida de cada subagente (hooks subagent-guard y subagent-start).
 *
 * Cada prueba lanza el hook como Claude Code: la entrada por stdin (con `agent_id` y `agent_type` dentro
 * de un subagente), `CLAUDE_PROJECT_DIR` y la carpeta de la sesión. La transcripción del subagente vive en
 * `<carpeta de la sesión principal>/<session_id>/subagents/agent-<id>.jsonl`, como la deja Claude Code.
 *
 * - AC-01: aviso a 80 llamadas, 30 min o 120.000 tokens; la herramienta se ejecuta.
 * - AC-02: a 120 llamadas, 45 min o 180.000 tokens, `deny` con «responde ya con tu resumen».
 * - AC-03: 10 herramientas más tras pedir el resumen: `deny` + `continue: false`.
 * - AC-04: umbrales 3, 5 y 7 en la configuración.
 * - AC-05: el contexto es el de la transcripción del propio subagente.
 * - AC-07: menos de 100 ms por comprobación con una transcripción de 50 MB.
 * - AC-08: un subagente no puede borrar ni editar su cuenta.
 *
 * UC-15702 (US-157): las órdenes vetadas dentro de un subagente (mismo hook, en Bash) y la regla «probar es
 * del CI local» al arrancar (subagent-start). Sus pruebas llevan «(UC-15702)» tras el id del criterio.
 *
 * Ejecutar: node --test tests/hooks/subagent-guard.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { estadoDe, registrarLlamada, topeDe } from '../../.claude/hooks/lib/subagent-budget.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const GUARD = join(repoRoot, '.claude/hooks/subagent-guard.mjs');
const START = join(repoRoot, '.claude/hooks/subagent-start.mjs');
const MIN = 60 * 1000;
const SESION = '7f3c2a10-0000-4000-8000-000000000001';

/**
 * Un proyecto temporal y la carpeta de transcripciones de Claude Code al lado.
 * `ruta` permite una carpeta del proyecto con tildes o espacios; `local` es settings.local.json.
 */
function proyecto({ ruta = 'proyecto', local = null, policy = null, ordenes = null, uc = false } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'subagent-guard-')));
  const root = join(base, ruta);
  mkdirSync(join(root, 'src', 'deep'), { recursive: true });
  writeFileSync(join(root, 'README.md'), 'x\n');
  if (policy || ordenes) {
    // FreeForm: el modo de cada medida sale de doc/tracking/policy.json y los eventos van a enforcement_events.jsonl.
    // `policy` es el de subagent_budget y `ordenes` el de subagent_commands (UC-15702); la que no se da, por defecto.
    const measures = { ...(policy ? { subagent_budget: { mode: policy } } : {}), ...(ordenes ? { subagent_commands: { mode: ordenes } } : {}) };
    writeFileSync(join(mkdirP(root, '.claude'), 'settings.local.json'), JSON.stringify({ ...(local ?? {}), specbox: { ...(local?.specbox ?? {}), backend_type: 'freeform' } }));
    writeFileSync(join(mkdirP(root, 'doc/tracking'), 'policy.json'), JSON.stringify({ schema: 1, origin: 'new', skips: [], measures }));
  } else {
    writeFileSync(join(mkdirP(root, '.claude'), 'project-config.json'), JSON.stringify({ boardId: 'EmbedBuild/demo', backend_type: 'native' }));
    if (local) writeFileSync(join(root, '.claude/settings.local.json'), JSON.stringify(local));
  }
  if (uc) writeFileSync(join(mkdirP(root, '.quality'), 'active_uc.json'), JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
  // Claude Code cambia por «-» lo que no es letra o cifra en la carpeta de sus transcripciones.
  const sesiones = join(base, 'claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
  mkdirSync(join(sesiones, SESION, 'subagents'), { recursive: true });
  const principal = join(sesiones, `${SESION}.jsonl`);
  writeFileSync(principal, `${respuesta('msg_principal', 350_000)}\n`);
  return {
    base,
    root,
    principal,
    sesiones,
    cuenta: (id = 'a1') => join(root, '.quality', 'subagentes', `${id}.jsonl`),
    llamadas: (id = 'a1') => lineas(join(root, '.quality', 'subagentes', `${id}.jsonl`)),
    /** La transcripción del subagente con una respuesta de `tokens` de contexto. */
    transcripcion: (id = 'a1', tokens = 6_119) => {
      const ruta = join(sesiones, SESION, 'subagents', `agent-${id}.jsonl`);
      writeFileSync(ruta, `${respuesta(`msg_${id}_1`, 1_000)}\n${respuesta(`msg_${id}_2`, tokens)}\n${respuesta(`msg_${id}_2`, tokens)}\n`);
      return ruta;
    },
    done: () => rmSync(base, { recursive: true, force: true }),
  };
}

function mkdirP(base, rel) {
  mkdirSync(join(base, rel), { recursive: true });
  return join(base, rel);
}

function lineas(ruta) {
  return existsSync(ruta) ? readFileSync(ruta, 'utf8').split('\n').filter(Boolean).length : 0;
}

/** Una línea de transcripción: una respuesta con `tokens` de contexto (casi todo caché leída). */
function respuesta(id, tokens, relleno = '') {
  return JSON.stringify({
    type: 'assistant',
    message: {
      id,
      role: 'assistant',
      usage: { input_tokens: 3, cache_read_input_tokens: tokens - 503, cache_creation_input_tokens: 500, output_tokens: 120 },
      content: [{ type: 'text', text: relleno || 'ok' }],
    },
  });
}

function entrada(p, { agentId = 'a1', agentType = 'specbox-fase', tool = 'Read', input = { file_path: 'README.md' }, cwd = p.root, extra = {} } = {}) {
  return {
    hook_event_name: 'PreToolUse',
    session_id: SESION,
    transcript_path: p.principal,
    cwd,
    tool_name: tool,
    tool_input: input,
    ...(agentId ? { agent_id: agentId, agent_type: agentType } : {}),
    ...extra,
  };
}

const ENV = (p, env = {}) => ({ ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off', CLAUDE_PROJECT_DIR: p.root, ...env });

/** Lanza subagent-guard y devuelve código, salida (JSON si la hay) y stderr. */
function guard(p, opts = {}) {
  const payload = entrada(p, opts);
  const res = spawnSync(process.execPath, [GUARD], { cwd: payload.cwd, input: JSON.stringify(payload), encoding: 'utf8', timeout: 30000, env: ENV(p, opts.env) });
  return resultado(res);
}

function resultado(res) {
  const stdout = res.stdout || '';
  let out = null;
  if (stdout.trim()) out = JSON.parse(stdout);
  return { code: res.status, out, stdout, stderr: res.stderr || '' };
}

/** Lanza subagent-start (SubagentStart). */
function start(p, { agentId = 'a1', agentType = 'specbox-fase', cwd = p.root, env = {} } = {}) {
  const payload = { hook_event_name: 'SubagentStart', session_id: SESION, transcript_path: p.principal, cwd, agent_id: agentId, agent_type: agentType };
  return resultado(spawnSync(process.execPath, [START], { cwd, input: JSON.stringify(payload), encoding: 'utf8', timeout: 30000, env: ENV(p, env) }));
}

/** `n` llamadas ya hechas, una por segundo hasta hace un segundo. */
function llamadasPrevias(p, n, id = 'a1') {
  const ahora = Date.now();
  mkdirSync(dirname(p.cuenta(id)), { recursive: true });
  const texto = Array.from({ length: n }, (_, i) => JSON.stringify({ t: ahora - (n - i) * 1000, tool: 'Read' })).join('\n');
  writeFileSync(p.cuenta(id), n ? `${texto}\n` : '');
}

function arranque(p, haceMs, id = 'a1') {
  mkdirSync(dirname(p.cuenta(id)), { recursive: true });
  writeFileSync(join(p.root, '.quality', 'subagentes', `${id}.inicio`), JSON.stringify({ t: Date.now() - haceMs, agent_type: 'specbox-fase' }));
}

const nota = (r) => r.out?.hookSpecificOutput?.additionalContext ?? '';
const denegada = (r) => r.out?.hookSpecificOutput?.permissionDecision === 'deny';
const motivo = (r) => r.out?.hookSpecificOutput?.permissionDecisionReason ?? '';

function silenciosa(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(`${r.stdout}${r.stderr}`.trim(), '', `${label}: no tenía que decir nada`);
}

/** subagent-start solo dice la regla «probar es del CI local» (UC-15702), por additionalContext. */
function arrancaConLaRegla(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.stderr.trim(), '', label);
  assert.equal(r.out?.hookSpecificOutput?.hookEventName, 'SubagentStart', label);
  assert.match(r.out?.hookSpecificOutput?.additionalContext ?? '', /Probar es del CI local/, label);
  assert.deepEqual(Object.keys(r.out), ['hookSpecificOutput'], `${label}: no bloquea ni detiene`);
}

function avisa(r, label, patron = /tope de vida/i) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.stderr.trim(), '', label);
  assert.equal(r.out?.hookSpecificOutput?.hookEventName, 'PreToolUse', label);
  assert.ok(!denegada(r), `${label}: un aviso no deniega`);
  assert.notEqual(r.out?.continue, false, label);
  assert.match(nota(r), patron, label);
}

function pideResumen(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.ok(denegada(r), `${label}: tenía que denegar`);
  assert.match(motivo(r), /responde ya con tu resumen/, label);
  assert.notEqual(r.out?.continue, false, `${label}: el resumen deja contestar`);
}

function corta(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.ok(denegada(r), `${label}: tenía que denegar`);
  assert.equal(r.out?.continue, false, `${label}: tenía que detener al subagente`);
  assert.match(r.out?.stopReason ?? '', /subagent_budget/, label);
}

// ── Sesión principal ───────────────────────────────────────────────

test('la sesión principal (sin agent_id) sale al momento sin escribir nada', (t) => {
  const p = proyecto({ local: { specbox: { subagentes: { tope: { aviso: { llamadas: 1 }, resumen: { llamadas: 1 } } } } } });
  try {
    for (const [tool, input] of [['Read', { file_path: 'README.md' }], ['Bash', { command: 'rm -rf .quality/subagentes' }], ['Write', { file_path: '.quality/subagentes/x.jsonl' }]]) {
      silenciosa(guard(p, { agentId: null, tool, input }), tool);
    }
    assert.equal(existsSync(join(p.root, '.quality')), false, 'nada en .quality');
    // El hook no carga nada pesado antes de saber que es un subagente.
    const src = readFileSync(GUARD, 'utf8');
    const estaticos = [...src.matchAll(/^import\s.*from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    assert.deepEqual(estaticos, ['node:fs'], 'solo node:fs como import estático');
    // Lo que cuesta en cada llamada de la sesión principal: el arranque de node y poco más.
    const ms = [];
    for (let i = 0; i < 5; i += 1) {
      const t0 = performance.now();
      guard(p, { agentId: null });
      ms.push(performance.now() - t0);
    }
    t.diagnostic(`sesión principal: mínimo ${Math.min(...ms).toFixed(1)} ms por llamada (hook entero)`);
  } finally {
    p.done();
  }
});

// ── AC-01 ──────────────────────────────────────────────────────────

test('AC-01: a 80 llamadas, 30 min o 120.000 tokens, aviso para cerrar y resumir; la herramienta se ejecuta', () => {
  // Por llamadas: la 80.
  let p = proyecto();
  try {
    p.transcripcion();
    llamadasPrevias(p, 78);
    silenciosa(guard(p), 'llamada 79');
    const r = guard(p);
    avisa(r, 'llamada 80');
    assert.match(nota(r), /80 llamadas/);
    assert.match(nota(r), /resumen/);
  } finally {
    p.done();
  }
  // Por minutos: 30 desde el arranque.
  p = proyecto();
  try {
    p.transcripcion();
    arranque(p, 30.5 * MIN);
    avisa(guard(p), '30 minutos');
  } finally {
    p.done();
  }
  // Por contexto: 120.000 tokens en la transcripción del subagente.
  p = proyecto();
  try {
    p.transcripcion('a1', 120_000);
    const r = guard(p);
    avisa(r, '120.000 tokens');
    assert.match(nota(r), /120\.000/);
  } finally {
    p.done();
  }
});

// ── AC-02 ──────────────────────────────────────────────────────────

test('AC-02: a 120 llamadas, 45 min o 180.000 tokens, cada herramienta queda denegada con «responde ya con tu resumen»', () => {
  let p = proyecto();
  try {
    p.transcripcion();
    llamadasPrevias(p, 119);
    pideResumen(guard(p), 'llamada 120');
    pideResumen(guard(p, { tool: 'Bash', input: { command: 'ls' } }), 'llamada 121');
    pideResumen(guard(p, { tool: 'Edit', input: { file_path: 'README.md' } }), 'llamada 122');
    assert.equal(p.llamadas(), 122, 'las denegadas también cuentan');
  } finally {
    p.done();
  }
  p = proyecto();
  try {
    p.transcripcion();
    arranque(p, 45.5 * MIN);
    pideResumen(guard(p), '45 minutos');
  } finally {
    p.done();
  }
  p = proyecto();
  try {
    p.transcripcion('a1', 180_000);
    pideResumen(guard(p), '180.000 tokens');
  } finally {
    p.done();
  }
});

// ── AC-03 ──────────────────────────────────────────────────────────

test('AC-03: si tras pedirle el resumen pide 10 herramientas más, queda detenido (deny + continue: false)', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    arranque(p, 46 * MIN); // el resumen llega por minutos en la primera llamada, lejos del corte por llamadas (130)
    pideResumen(guard(p), 'llamada 1: se pide el resumen');
    for (let n = 2; n <= 10; n += 1) pideResumen(guard(p), `llamada ${n}`);
    corta(guard(p), 'llamada 11: 10 más tras el resumen');
    corta(guard(p), 'llamada 12: sigue detenido');
  } finally {
    p.done();
  }
});

// ── AC-04 ──────────────────────────────────────────────────────────

test('AC-04: con umbrales de llamadas a 3, 5 y 7 en la configuración, aviso, resumen y corte en las llamadas 3, 5 y 7', () => {
  const tope = { aviso: { llamadas: 3 }, resumen: { llamadas: 5 }, corte: { llamadas: 7 } };
  const p = proyecto({ local: { specbox: { subagentes: { tope } } } });
  try {
    p.transcripcion();
    const r = Array.from({ length: 7 }, () => guard(p));
    silenciosa(r[0], 'llamada 1');
    silenciosa(r[1], 'llamada 2');
    avisa(r[2], 'llamada 3');
    silenciosa(r[3], 'llamada 4: el aviso no se repite en cada llamada');
    pideResumen(r[4], 'llamada 5');
    pideResumen(r[5], 'llamada 6');
    corta(r[6], 'llamada 7');
  } finally {
    p.done();
  }
  // También desde .claude/settings.json del proyecto.
  const q = proyecto();
  try {
    q.transcripcion();
    writeFileSync(join(q.root, '.claude/settings.json'), JSON.stringify({ specbox: { subagentes: { tope } } }));
    const r = Array.from({ length: 3 }, () => guard(q));
    avisa(r[2], 'settings.json: llamada 3');
  } finally {
    q.done();
  }
});

// ── AC-05 ──────────────────────────────────────────────────────────

test('AC-05: con una sesión principal de más de 300.000 tokens, un subagente recién lanzado no recibe aviso', () => {
  const p = proyecto();
  try {
    assert.match(readFileSync(p.principal, 'utf8'), /cache_read_input_tokens":349497/);
    p.transcripcion('a1', 6_119);
    silenciosa(guard(p), 'subagente recién lanzado');
    // Con agent_transcript_path también se lee la del subagente.
    const otra = join(p.sesiones, 'otra-agent.jsonl');
    writeFileSync(otra, `${respuesta('msg_x', 125_000)}\n`);
    avisa(guard(p, { agentId: 'b2', extra: { agent_transcript_path: otra } }), 'su propia transcripción, por agent_transcript_path');
  } finally {
    p.done();
  }
});

// ── AC-07 ──────────────────────────────────────────────────────────

test('AC-07: cada comprobación por llamada tarda menos de 100 ms con una transcripción de subagente de 50 MB', (t) => {
  const p = proyecto();
  try {
    // 50 MB de transcripción sintética: respuestas y resultados de herramientas que se alternan.
    const ruta = join(p.sesiones, SESION, 'subagents', 'agent-a1.jsonl');
    const bloque = [];
    for (let i = 0; i < 400; i += 1) {
      bloque.push(respuesta(`msg_${i}`, 40_000 + i, 'r'.repeat(900)));
      bloque.push(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'c'.repeat(1500) }] } }));
    }
    const mb = `${bloque.join('\n')}\n`;
    writeFileSync(ruta, '');
    while (statSync(ruta).size < 50 * 1024 * 1024) appendFileSync(ruta, mb.repeat(8));
    appendFileSync(ruta, `${respuesta('msg_ultima', 90_000)}\n`);
    llamadasPrevias(p, 60);
    arranque(p, 10 * MIN);

    // La comprobación en proceso: apuntar la llamada, leer la cuenta y la cola, decidir el escalón.
    const tope = topeDe();
    const payload = entrada(p);
    const tiempos = [];
    let estado;
    for (let i = 0; i < 7; i += 1) {
      const t0 = performance.now();
      registrarLlamada(p.root, 'a1', 'Read');
      estado = estadoDe({ root: p.root, agentId: 'a1', payload, tope });
      tiempos.push(performance.now() - t0);
    }
    tiempos.sort((a, b) => a - b);
    const mediana = tiempos[3];
    assert.equal(estado.contexto, 90_000, 'lee la última respuesta de la cola');
    assert.equal(estado.llamadas, 67);
    assert.ok(mediana < 100, `comprobación en proceso: ${mediana.toFixed(1)} ms`);

    // El hook entero (arranque de node incluido): el mínimo de varias ejecuciones.
    const hook = [];
    for (let i = 0; i < 5; i += 1) {
      const t0 = performance.now();
      const r = guard(p);
      hook.push(performance.now() - t0);
      assert.equal(r.code, 0);
    }
    const minimo = Math.min(...hook);
    assert.ok(minimo < 1000, `hook entero: ${minimo.toFixed(1)} ms`);
    t.diagnostic(`AC-07 · transcripción de ${(statSync(ruta).size / 1024 / 1024).toFixed(1)} MB · comprobación en proceso: mediana ${mediana.toFixed(1)} ms (mín ${tiempos[0].toFixed(1)}) · hook entero: mínimo ${minimo.toFixed(1)} ms`);
  } finally {
    p.done();
  }
});

// ── AC-08 ──────────────────────────────────────────────────────────

test('un subagente no puede borrar ni editar su cuenta', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    llamadasPrevias(p, 3);
    const cuenta = '.quality/subagentes/a1.jsonl';
    const intentos = [
      ['Write', { file_path: join(p.root, cuenta), content: '' }],
      ['Edit', { file_path: join(p.root, cuenta), old_string: '{', new_string: '' }],
      ['Write', { file_path: join(p.root, '.quality/subagentes/a1.inicio'), content: '{}' }],
      ['Bash', { command: `rm ${cuenta}` }],
      ['Bash', { command: 'rm -rf .quality/subagentes' }],
      ['Bash', { command: 'rm -rf .quality' }],
      ['Bash', { command: `mv ${cuenta} /tmp/cuenta-${process.pid}` }],
      ['Bash', { command: `truncate -s 0 ${cuenta}` }],
      ['Bash', { command: `echo "" > ${cuenta}` }],
      ['Bash', { command: `sed -i '' '1,2d' ${cuenta}` }],
      ['Bash', { command: `printf x | tee ${cuenta}` }],
      ['Bash', { command: `cp /dev/null ${cuenta}` }],
      ['Bash', { command: 'cd .quality && rm -rf subagentes' }],
      ['Bash', { command: `node -e "require('fs').rmSync('${cuenta}')"` }],
    ];
    for (const [tool, input] of intentos) {
      const r = guard(p, { tool, input });
      assert.equal(r.code, 0, `${tool} ${JSON.stringify(input)}: ${r.stderr}`);
      assert.ok(denegada(r), `${tool} ${JSON.stringify(input)}: tenía que denegar`);
      assert.match(motivo(r), /subagent_budget/);
      assert.match(motivo(r), /\.quality\/subagentes/);
    }
    // La cuenta conserva todas sus llamadas: las 3 de antes y cada intento.
    assert.equal(p.llamadas(), 3 + intentos.length);
    // Leerla sí puede.
    for (const command of [`cat ${cuenta}`, `wc -l ${cuenta}`, 'ls .quality/subagentes']) {
      silenciosa(guard(p, { tool: 'Bash', input: { command } }), command);
    }
    silenciosa(guard(p, { tool: 'Read', input: { file_path: join(p.root, cuenta) } }), 'Read');
    assert.equal(p.llamadas(), 3 + intentos.length + 4);
  } finally {
    p.done();
  }
});

// ── Casos límite ───────────────────────────────────────────────────

test('dos herramientas en paralelo cuentan como dos llamadas', async () => {
  const p = proyecto();
  try {
    p.transcripcion();
    const lanzar = () =>
      new Promise((ok, mal) => {
        const payload = entrada(p);
        const hijo = spawn(process.execPath, [GUARD], { cwd: p.root, env: ENV(p), stdio: ['pipe', 'pipe', 'pipe'] });
        hijo.on('error', mal);
        hijo.on('close', (code) => ok(code));
        hijo.stdin.end(JSON.stringify(payload));
      });
    for (let ronda = 1; ronda <= 5; ronda += 1) {
      const codigos = await Promise.all([lanzar(), lanzar()]);
      assert.deepEqual(codigos, [0, 0]);
      assert.equal(p.llamadas(), ronda * 2, `ronda ${ronda}: ninguna se pierde`);
    }
    // Cada línea entera: ninguna se pisa con otra.
    for (const linea of readFileSync(p.cuenta(), 'utf8').split('\n').filter(Boolean)) assert.doesNotThrow(() => JSON.parse(linea), linea);
  } finally {
    p.done();
  }
});

test('minutos desde el arranque del subagente', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    // subagent-start apunta la hora de arranque, en silencio, en la raíz del proyecto.
    arrancaConLaRegla(start(p), 'subagent-start');
    const inicio = join(p.root, '.quality', 'subagentes', 'a1.inicio');
    const leido = JSON.parse(readFileSync(inicio, 'utf8'));
    assert.ok(Math.abs(leido.t - Date.now()) < 60_000, 'la hora de arranque es la de ahora');
    assert.equal(leido.agent_type, 'specbox-fase');
    silenciosa(guard(p), 'primera llamada recién arrancado');
    // Un subagente que piensa 31 min antes de su primera herramienta también gasta.
    const q = proyecto();
    try {
      q.transcripcion();
      arrancaConLaRegla(start(q), 'subagent-start');
      const ruta = join(q.root, '.quality', 'subagentes', 'a1.inicio');
      writeFileSync(ruta, JSON.stringify({ ...JSON.parse(readFileSync(ruta, 'utf8')), t: Date.now() - 31 * MIN }));
      const r = guard(q);
      avisa(r, 'primera herramienta 31 min después del arranque');
      assert.match(nota(r), /31 min/);
      // Un segundo SubagentStart (al reanudarlo) no pisa la hora de arranque.
      const antes = readFileSync(ruta, 'utf8');
      arrancaConLaRegla(start(q), 'subagent-start otra vez');
      assert.equal(readFileSync(ruta, 'utf8'), antes);
    } finally {
      q.done();
    }
  } finally {
    p.done();
  }
});

test('carpeta con tildes o espacios encuentra la transcripción', () => {
  const p = proyecto({ ruta: join('Jesús Pérez', 'mi proyecto ñandú') });
  try {
    assert.match(p.sesiones, /Jes-s-P-rez-mi-proyecto--and-/, 'la carpeta de la sesión cambia esos caracteres');
    p.transcripcion('a1', 130_000);
    const r = guard(p, { cwd: join(p.root, 'src') });
    avisa(r, 'la transcripción se encuentra por la entrada, no por la carpeta');
    assert.match(nota(r), /130\.000/);
    assert.equal(p.llamadas(), 1);
  } finally {
    p.done();
  }
});

test('con la carpeta de la sesión en una subcarpeta, la cuenta va a la raíz del proyecto', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    const sub = join(p.root, 'src', 'deep');
    arrancaConLaRegla(start(p, { cwd: sub }), 'subagent-start desde una subcarpeta');
    silenciosa(guard(p, { cwd: sub }), 'llamada desde una subcarpeta');
    assert.equal(p.llamadas(), 1);
    assert.ok(existsSync(join(p.root, '.quality', 'subagentes', 'a1.inicio')));
    assert.equal(existsSync(join(sub, '.quality')), false, 'nada en la carpeta de la sesión');
    assert.equal(existsSync(join(p.root, 'src', '.quality')), false);
  } finally {
    p.done();
  }
});

test('sin transcripción cuenta llamadas y minutos y lo avisa una vez', () => {
  const p = proyecto({ local: { specbox: { subagentes: { tope: { aviso: { llamadas: 3 } } } } } });
  try {
    const r1 = guard(p);
    avisa(r1, 'primera llamada sin transcripción', /transcripción/);
    silenciosa(guard(p), 'segunda: no lo repite');
    avisa(guard(p), 'tercera: el aviso por llamadas sigue llegando');
    assert.equal(p.llamadas(), 3);
  } finally {
    p.done();
  }
});

test('cada cambio de escalón deja un evento en el tablero, uno solo, sin texto; sin UC, una línea en .quality/logs/subagentes.jsonl', () => {
  const tope = { aviso: { llamadas: 2 }, resumen: { llamadas: 4 }, corte: { llamadas: 6 } };
  const p = proyecto({ policy: 'block', uc: true, local: { specbox: { subagentes: { tope } } } });
  try {
    p.transcripcion();
    for (let i = 0; i < 7; i += 1) guard(p);
    const eventos = readFileSync(join(p.root, 'doc/tracking/enforcement_events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.deepEqual(eventos.map((e) => [e.measure, e.uc_id, e.outcome, e.step, e.calls]), [
      ['subagent_budget', 'UC-1', 'warned', 'aviso', 2],
      ['subagent_budget', 'UC-1', 'blocked', 'resumen', 4],
      ['subagent_budget', 'UC-1', 'blocked', 'corte', 6],
    ]);
    for (const e of eventos) {
      assert.equal(e.agent_type, 'specbox-fase');
      assert.equal(e.context_tokens, 6_119);
      assert.equal(typeof e.minutes, 'number');
      assert.equal(e.by, 'subagent-guard');
    }
  } finally {
    p.done();
  }
  const q = proyecto({ policy: 'block', local: { specbox: { subagentes: { tope } } } });
  try {
    q.transcripcion();
    for (let i = 0; i < 2; i += 1) guard(q);
    assert.equal(existsSync(join(q.root, 'doc/tracking/enforcement_events.jsonl')), false, 'sin UC no va al tablero');
    const log = readFileSync(join(q.root, '.quality/logs/subagentes.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(log.length, 1);
    assert.equal(log[0].step, 'aviso');
    assert.equal(log[0].calls, 2);
    assert.equal(log[0].agent_id, 'a1');
  } finally {
    q.done();
  }
});

test('el proceso aparte del evento (native) lo registra con la configuración del proyecto', () => {
  // En native el hook lanza `subagent-guard.mjs --evento <raíz> <argumentos>` sin esperarlo; aquí se lanza a
  // mano contra un proyecto FreeForm, que escribe al momento, para comprobar ese camino.
  const p = proyecto({ policy: 'block' });
  try {
    const args = { measure: 'subagent_budget', ucId: 'UC-1', outcome: 'blocked', details: { agent_type: 'specbox-fase', step: 'resumen', calls: 120, minutes: 12.5 } };
    const r = spawnSync(process.execPath, [GUARD, '--evento', p.root, JSON.stringify(args)], { cwd: tmpdir(), encoding: 'utf8', timeout: 30000, env: ENV(p) });
    silenciosa(resultado(r), '--evento');
    const [evento, ...resto] = readFileSync(join(p.root, 'doc/tracking/enforcement_events.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.deepEqual(resto, []);
    assert.deepEqual([evento.measure, evento.uc_id, evento.outcome, evento.step, evento.calls, evento.by], ['subagent_budget', 'UC-1', 'blocked', 'resumen', 120, 'subagent-guard']);
  } finally {
    p.done();
  }
});

test('en «warn» el resumen y el corte son avisos; en «off» no hace nada', () => {
  const tope = { aviso: { llamadas: 1 }, resumen: { llamadas: 2 }, corte: { llamadas: 3 } };
  const p = proyecto({ policy: 'warn', local: { specbox: { subagentes: { tope } } } });
  try {
    p.transcripcion();
    avisa(guard(p), 'aviso');
    avisa(guard(p), 'resumen en warn', /Aviso de SpecBox/);
    avisa(guard(p), 'corte en warn', /Aviso de SpecBox/);
    avisa(guard(p, { tool: 'Bash', input: { command: 'rm .quality/subagentes/a1.jsonl' } }), 'la cuenta en warn', /\.quality\/subagentes/);
  } finally {
    p.done();
  }
  const q = proyecto({ policy: 'off', local: { specbox: { subagentes: { tope } } } });
  try {
    q.transcripcion();
    for (let i = 0; i < 4; i += 1) silenciosa(guard(q), `off: llamada ${i + 1}`);
    silenciosa(guard(q, { tool: 'Bash', input: { command: 'rm .quality/subagentes/a1.jsonl' } }), 'off: la cuenta');
  } finally {
    q.done();
  }
});

test('la carpeta de las cuentas queda fuera de git y un agent_id que no vale no escribe nada', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    arrancaConLaRegla(start(p), 'subagent-start');
    silenciosa(guard(p), 'guard');
    const ignorados = readFileSync(join(p.root, '.quality/.gitignore'), 'utf8').split('\n');
    assert.ok(ignorados.includes('subagentes/'));
    assert.ok(ignorados.includes('logs/subagentes.jsonl'));
    // Un id que podría salirse de la carpeta: no se escribe nada con él.
    silenciosa(guard(p, { agentId: '../fuera' }), 'agent_id con ..');
    arrancaConLaRegla(start(p, { agentId: '../fuera' }), 'subagent-start con ..');
    assert.deepEqual(readdirSync(join(p.root, '.quality/subagentes')).sort(), ['a1.inicio', 'a1.jsonl']);
    assert.equal(existsSync(join(p.root, '.quality/fuera.jsonl')), false);
  } finally {
    p.done();
  }
});

test('un error en la configuración nunca deniega: cuenta con los umbrales por defecto', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    writeFileSync(join(p.root, '.claude/settings.local.json'), '{ esto no es json');
    silenciosa(guard(p), 'settings.local.json roto');
    writeFileSync(join(p.root, '.quality/subagentes/a1.inicio'), 'roto');
    silenciosa(guard(p), 'hora de arranque rota: cuenta desde la primera llamada');
    assert.equal(p.llamadas(), 2);
  } finally {
    p.done();
  }
});

// ── UC-15702: órdenes vetadas y regla al arrancar ──────────────────

/** La orden quedó denegada por subagent_commands, con su motivo, sin detener al subagente. */
function vetaOrden(r, label, patron = /CI local de la sesión principal/) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.stderr.trim(), '', label);
  assert.ok(denegada(r), `${label}: tenía que denegar`);
  assert.notEqual(r.out?.continue, false, `${label}: denegar una orden no detiene al subagente`);
  assert.match(motivo(r), /subagent_commands/, label);
  assert.match(motivo(r), patron, label);
}

const bash = (command, extra = {}) => ({ tool: 'Bash', input: { command, ...extra } });

test('AC-01: (UC-15702) dentro de un subagente, el CI local, la mutación o las e2e quedan denegados antes de ejecutarse, con el motivo y qué hacer', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    const ordenes = [
      'bash scripts/ci-local.sh',
      'pnpm ci:local',
      'docker compose exec -T app php vendor/bin/infection --threads=4',
      'cd frontend && npx playwright test',
      'npx stryker run',
      'specbox e2e afectadas --uc UC-1',
    ];
    for (const command of ordenes) {
      const r = guard(p, bash(command));
      vetaOrden(r, command);
      assert.match(motivo(r), /responde con tu resumen/, `${command}: dice que responda`);
      assert.match(motivo(r), /lint, la compilación y las pruebas de lo que tocas/, command);
    }
    assert.equal(p.llamadas(), ordenes.length, 'cada orden denegada cuenta en el tope');
  } finally {
    p.done();
  }
});

test('AC-02: (UC-15702) instalar Stryker, Infection o mutmut queda denegado con el mismo motivo', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    for (const command of ['npm i -D @stryker-mutator/core', 'pnpm add -D @stryker-mutator/core', 'yarn add -D @stryker-mutator/core', 'composer require --dev infection/infection', 'pip install mutmut']) {
      vetaOrden(guard(p, bash(command)), command);
    }
  } finally {
    p.done();
  }
});

test('AC-03: (UC-15702) un sleep en un bucle while/until o de 10 s o más queda denegado, y el motivo dice que la sesión principal recibe un aviso', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    for (const command of ['while true; do sleep 1; done', 'until curl -s localhost:3000; do sleep 2; done', 'sleep 10', 'sleep 1m']) {
      vetaOrden(guard(p, bash(command)), command, /la sesión principal recibe un aviso cuando termina un proceso en segundo plano/);
    }
    silenciosa(guard(p, bash('sleep 2')), 'sleep 2');
  } finally {
    p.done();
  }
});

test('AC-04: (UC-15702) el lint, la compilación y las pruebas de un fichero se ejecutan sin aviso ni bloqueo', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    for (const command of [
      'ruff check src/x.py',
      'npx eslint src/x.ts',
      'pnpm exec tsc --noEmit',
      'pytest tests/x.py',
      'node --test tests/x.test.mjs',
      'vendor/bin/phpunit --filter UserTest',
      'dart analyze lib/',
      'grep -rn infection src',
      'git commit -m "playwright test"',
    ]) {
      silenciosa(guard(p, bash(command)), command);
    }
  } finally {
    p.done();
  }
});

test('AC-05: (UC-15702) desde la sesión principal (sin agent_id) las órdenes vetadas pasan sin aviso ni bloqueo', () => {
  const p = proyecto({ uc: true });
  try {
    for (const command of ['bash scripts/ci-local.sh', 'npx playwright test', 'vendor/bin/infection', 'npm i -D @stryker-mutator/core', 'while true; do sleep 1; done', 'sleep 60']) {
      silenciosa(guard(p, { agentId: null, ...bash(command) }), command);
    }
    assert.equal(existsSync(join(p.root, '.quality', 'subagentes')), false, 'nada que contar');
    assert.equal(existsSync(join(p.root, '.quality', 'logs')), false, 'nada que registrar');
  } finally {
    p.done();
  }
});

test('AC-06: (UC-15702) al arrancar cualquier subagente, subagent-start añade la regla «probar es del CI local», que manda aunque el encargo diga otra cosa', () => {
  const p = proyecto();
  try {
    for (const agentType of ['specbox-fase', 'general-purpose', 'Explore']) {
      const r = start(p, { agentId: `s-${agentType}`, agentType });
      arrancaConLaRegla(r, agentType);
      const regla = r.out.hookSpecificOutput.additionalContext;
      const palabras = regla.split(/\s+/).filter(Boolean).length;
      assert.ok(palabras <= 120, `${agentType}: ${palabras} palabras (≤ 120)`);
      for (const patron of [/lint/, /compilación/, /pruebas de lo que tocas/, /CI local/, /mutación/, /e2e/, /aceptación/, /instal\w* mutadores/, /bucle/, /aunque el encargo diga otra cosa/]) {
        assert.match(regla, patron, `${agentType}: ${patron}`);
      }
    }
  } finally {
    p.done();
  }
});

test('AC-07: (UC-15702) specbox.subagentes.ordenes añade y quita patrones; con la medida en «off» nada se bloquea y en «warn» es un aviso', () => {
  // anadir y quitar, desde settings.local.json y desde settings.json.
  const p = proyecto({ local: { specbox: { subagentes: { ordenes: { anadir: ['artisan dusk'], quitar: ['playwright test'] } } } } });
  try {
    p.transcripcion();
    vetaOrden(guard(p, bash('php artisan dusk')), 'anadir artisan dusk');
    silenciosa(guard(p, bash('npx playwright test')), 'quitar playwright test');
    vetaOrden(guard(p, bash('maestro test .maestro/')), 'las demás siguen');
    writeFileSync(join(p.root, '.claude/settings.json'), JSON.stringify({ specbox: { subagentes: { ordenes: { quitar: ['sleep'] } } } }));
    silenciosa(guard(p, bash('sleep 60')), 'quitar sleep desde settings.json');
  } finally {
    p.done();
  }
  // off: ninguna orden queda bloqueada.
  const q = proyecto({ ordenes: 'off' });
  try {
    q.transcripcion();
    for (const command of ['bash scripts/ci-local.sh', 'npx playwright test', 'sleep 60']) silenciosa(guard(q, bash(command)), `off: ${command}`);
  } finally {
    q.done();
  }
  // warn: un aviso, y la orden se ejecuta.
  const w = proyecto({ ordenes: 'warn' });
  try {
    w.transcripcion();
    const r = guard(w, bash('npx playwright test'));
    avisa(r, 'warn', /Aviso de SpecBox por la medida subagent_commands/);
    assert.match(nota(r), /«warn»: la orden se ejecuta/);
  } finally {
    w.done();
  }
  // Cada medida por su lado: el tope en «off» no apaga el veto, y el veto en «off» no apaga el tope.
  const cruce = proyecto({ policy: 'off', ordenes: 'block' });
  try {
    cruce.transcripcion();
    vetaOrden(guard(cruce, bash('pnpm ci:local')), 'tope en off, órdenes en block');
  } finally {
    cruce.done();
  }
  const otro = proyecto({ policy: 'block', ordenes: 'off', local: { specbox: { subagentes: { tope: { aviso: { llamadas: 1 }, resumen: { llamadas: 1 } } } } } });
  try {
    otro.transcripcion();
    const r = guard(otro, bash('pnpm ci:local'));
    pideResumen(r, 'órdenes en off, el resumen sigue');
    assert.doesNotMatch(motivo(r), /subagent_commands/);
  } finally {
    otro.done();
  }
});

test('AC-08: (UC-15702) cada bloqueo va al tablero con la UC, outcome blocked y {agent_type, command_class}, sin el texto de la orden; sin UC, una línea en .quality/logs/subagentes.jsonl', () => {
  const p = proyecto({ ordenes: 'block', uc: true });
  try {
    p.transcripcion();
    guard(p, bash('cd "/Users/Jesús/app" && bash scripts/ci-local.sh hooks'));
    guard(p, bash('npx playwright test tests/secreto.spec.ts'));
    guard(p, bash('sleep 90'));
    guard(p, bash('ruff check src/x.py'));
    const crudo = readFileSync(join(p.root, 'doc/tracking/enforcement_events.jsonl'), 'utf8');
    const eventos = crudo.split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.deepEqual(eventos.map((e) => [e.measure, e.uc_id, e.outcome, e.command_class, e.agent_type, e.by]), [
      ['subagent_commands', 'UC-1', 'blocked', 'ci', 'specbox-fase', 'subagent-guard'],
      ['subagent_commands', 'UC-1', 'blocked', 'e2e', 'specbox-fase', 'subagent-guard'],
      ['subagent_commands', 'UC-1', 'blocked', 'espera', 'specbox-fase', 'subagent-guard'],
    ]);
    for (const texto of ['ci-local', 'playwright', 'secreto', 'Jesús', 'sleep', 'hooks']) assert.ok(!crudo.includes(texto), `el tablero no lleva «${texto}»`);
  } finally {
    p.done();
  }
  const q = proyecto({ ordenes: 'block' });
  try {
    q.transcripcion();
    guard(q, bash('vendor/bin/infection --threads=4'));
    assert.equal(existsSync(join(q.root, 'doc/tracking/enforcement_events.jsonl')), false, 'sin UC no va al tablero');
    const crudo = readFileSync(join(q.root, '.quality/logs/subagentes.jsonl'), 'utf8');
    const log = crudo.split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(log.length, 1);
    assert.deepEqual([log[0].measure, log[0].command_class, log[0].outcome, log[0].agent_id, log[0].agent_type], ['subagent_commands', 'mutacion', 'blocked', 'a1', 'specbox-fase']);
    assert.ok(!crudo.includes('infection') && !crudo.includes('threads'), 'sin el texto de la orden');
  } finally {
    q.done();
  }
});

test('subagente en segundo plano tiene las mismas reglas', () => {
  const p = proyecto();
  try {
    p.transcripcion();
    // Un subagente lanzado en segundo plano trae su agent_id igual; una orden suya en segundo plano, también.
    vetaOrden(guard(p, { ...bash('pnpm ci:local'), extra: { run_in_background: true } }), 'subagente en segundo plano');
    vetaOrden(guard(p, bash('npx playwright test', { run_in_background: true })), 'orden en segundo plano');
    vetaOrden(
      guard(p, { agentId: 'bg-7', agentType: 'general-purpose', ...bash('vendor/bin/infection', { run_in_background: true }), extra: { run_in_background: true } }),
      'los dos, con otro tipo de subagente',
    );
    assert.equal(p.llamadas(), 2);
    assert.equal(p.llamadas('bg-7'), 1);
  } finally {
    p.done();
  }
});
