/**
 * UC-17801 (US-178) — el sí de un bloque lo da alguien que está en el chat.
 *
 * El hook agent-identity dice en la llamada desde dónde se abrió la sesión (`client_entrypoint`) y el servidor solo acepta un
 * chat (tests/test_uc_17801_bloque.py). `CLAUDE_CODE_ENTRYPOINT` no basta: un `claude -p` lanzado con Bash desde un chat lo
 * hereda y dice lo mismo que el chat. Por eso el hook mira también si por encima de la sesión hay otra.
 *
 * Cada caso corre en una cadena de procesos propia, sin nada por encima: quien pasa las pruebas puede ser otra sesión.
 * Ejecutar: node --test tests/hooks/uc-17801-identidad.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as pausa } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const HOOK = join(resolve(fileURLToPath(import.meta.url), '../../..'), '.claude/hooks/agent-identity.mjs');
const BLOQUE = { id: 'EP-03', cases: [{ uc_id: 'UC-1401', fingerprint: '0'.repeat(32), depends_on: [] }], covers: ['push_branches'], week_limit: 90 };

const ESLABON = `
import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
const [salida, hook, entrada, ...dentro] = process.argv.slice(2);
if (dentro.length) {
  spawnSync(dentro[0], [process.argv[1], salida, hook, entrada, ...dentro.slice(1)], { stdio: 'ignore' });
} else {
  const r = spawnSync(process.execPath, [hook], { input: readFileSync(entrada, 'utf8'), encoding: 'utf8' });
  writeFileSync(salida + '.tmp', JSON.stringify({ code: r.status, stdout: r.stdout, stderr: r.stderr }));
  renameSync(salida + '.tmp', salida);
}
`;

/**
 * Pasa la llamada por el hook dentro de esos procesos, el de fuera primero, y devuelve lo que llega a la tool. Cada nombre es
 * un ejecutable con ese nombre: `claude` es una sesión de Claude Code, y `Claude`, la aplicación de escritorio.
 */
async function llega(procesos, { tool = 'approve_criteria', input, env = {}, agente } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'uc-17801-hook-'));
  try {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude/settings.local.json'), JSON.stringify({ specbox: { backend_type: 'native' } }));
    const ejecutables = procesos.map((nombre, i) => {
      mkdirSync(join(dir, `p${i}`));
      symlinkSync(process.execPath, join(dir, `p${i}`, nombre));
      return join(dir, `p${i}`, nombre);
    });
    const [salida, entrada, eslabon] = ['salida.json', 'entrada.json', 'eslabon.mjs'].map((f) => join(dir, f));
    writeFileSync(eslabon, ESLABON);
    writeFileSync(entrada, JSON.stringify({
      hook_event_name: 'PreToolUse', tool_name: `mcp__SpecBox-MCP__${tool}`, tool_input: input, cwd: dir, session_id: 'sesion-1',
      ...(agente && { agent_id: agente, agent_type: 'general-purpose' }),
    }));
    // En segundo plano y con el que la lanza ya acabado: por encima no queda ningún proceso de quien pasa las pruebas.
    const [primero, ...dentro] = ejecutables.length ? ejecutables : [process.execPath];
    const { CLAUDE_CODE_ENTRYPOINT: _, ...limpio } = process.env;
    const r = spawnSync('/bin/sh', ['-c', '("$@" </dev/null >/dev/null 2>&1 &)', 'sh', primero, eslabon, salida, HOOK, entrada, ...dentro],
      { cwd: dir, env: { ...limpio, ...env }, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    for (let i = 0; i < 200 && !existsSync(salida); i += 1) await pausa(50);
    const { code, stdout, stderr } = JSON.parse(readFileSync(salida, 'utf8'));
    assert.equal(code, 0, stderr);
    return JSON.parse(stdout).hookSpecificOutput.updatedInput;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const conBloque = { board_id: 'b', block: BLOQUE };

test('AC-04: con un bloque, la llamada dice desde dónde se abrió la sesión, y no lo que mande el modelo', async () => {
  // contract: AC-04.pre1, AC-04.post3
  for (const donde of ['cli', 'claude-vscode', 'orca', 'claude-desktop', 'sdk-cli']) {
    const out = await llega(['claude'], { input: { ...conBloque, client_entrypoint: 'inventado' }, env: { CLAUDE_CODE_ENTRYPOINT: donde } });
    assert.deepEqual(out, { ...conBloque, client_session_id: 'sesion-1', client_entrypoint: donde });
  }
});

test('AC-04: una sesión lanzada desde otra lo dice, aunque herede el nombre del chat', async () => {
  // contract: AC-04.pre1, AC-04.post3
  const env = { CLAUDE_CODE_ENTRYPOINT: 'orca' };
  for (const procesos of [['claude', 'claude'], ['claude', 'caffeinate', 'claude'], ['claude', 'guion', 'otro', 'claude']]) {
    assert.equal((await llega(procesos, { input: conBloque, env })).client_entrypoint, 'child:orca', procesos.join(' → '));
  }
});

test('AC-04: la aplicación de escritorio por encima de la sesión no es otra sesión', async () => {
  // contract: AC-04.pre1, AC-04.post3
  const env = { CLAUDE_CODE_ENTRYPOINT: 'claude-desktop' };
  assert.equal((await llega(['Claude', 'claude'], { input: conBloque, env })).client_entrypoint, 'claude-desktop');
  assert.equal((await llega(['Orca Agents', 'orca-provider-exec', 'claude'], { input: conBloque, env })).client_entrypoint, 'claude-desktop');
});

test('AC-04: sin saber desde dónde se abrió no se inventa nada, y un subagente sigue diciendo que lo es', async () => {
  // contract: AC-04.pre1, AC-04.post3
  assert.deepEqual(await llega(['claude'], { input: { ...conBloque, client_entrypoint: 'orca' } }), { ...conBloque, client_session_id: 'sesion-1' });
  const raro = await llega(['claude'], { input: conBloque, env: { CLAUDE_CODE_ENTRYPOINT: 'con espacios\ny saltos' } });
  assert.equal('client_entrypoint' in raro, false);
  const sub = await llega(['claude'], { input: conBloque, env: { CLAUDE_CODE_ENTRYPOINT: 'orca' }, agente: 'agente-9' });
  assert.deepEqual([sub.client_agent_id, sub.client_entrypoint], ['agente-9', 'orca']);
  // Sin `ps` (Windows) vale lo que dice el entorno.
  const sinPs = await llega(['claude', 'claude'], { input: conBloque, env: { CLAUDE_CODE_ENTRYPOINT: 'orca', PATH: '/no-hay-nada' } });
  assert.equal(sinPs.client_entrypoint, 'orca');
});

test('Sin bloque, y en las demás tools, la llamada queda como antes: el servidor no conoce ahí ese campo', async () => {
  // contract: AC-04.pre1, AC-04.post3
  const env = { CLAUDE_CODE_ENTRYPOINT: 'orca' };
  const suelta = { board_id: 'b', us_id: 'US-14' };
  assert.deepEqual(await llega(['claude'], { input: { ...suelta, client_entrypoint: 'orca' }, env }), { ...suelta, client_session_id: 'sesion-1' });
  for (const tool of ['start_uc', 'record_review_verdict', 'skip_enforcement', 'record_story_risk']) {
    const out = await llega(['claude'], { tool, input: { board_id: 'b', block: 1, client_entrypoint: 'orca' }, env });
    assert.deepEqual(out, { board_id: 'b', block: 1, client_session_id: 'sesion-1' }, tool);
  }
});
