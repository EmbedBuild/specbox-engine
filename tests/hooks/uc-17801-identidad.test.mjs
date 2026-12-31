/**
 * UC-17801 (US-178) — el sí de un bloque lo da alguien que está en el chat.
 *
 * El hook agent-identity dice en la llamada desde dónde se abrió la sesión (`client_entrypoint`) y el servidor solo acepta un
 * chat (tests/test_uc_17801_bloque.py). `CLAUDE_CODE_ENTRYPOINT` no basta: un `claude -p` lanzado con Bash desde un chat lo
 * hereda y dice lo mismo que el chat. Por eso el hook mira también qué procesos hay por encima de la sesión.
 *
 * El árbol de procesos es de mentira (un `ps` que contesta lo que dice la prueba), menos en la última, que usa el de verdad.
 * Ejecutar: node --test tests/hooks/uc-17801-identidad.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(resolve(fileURLToPath(import.meta.url), '../../..'), '.claude/hooks/agent-identity.mjs');
const BLOQUE = { id: 'EP-03', cases: [{ uc_id: 'UC-1401', fingerprint: '0'.repeat(32), depends_on: [] }], covers: ['push_branches'], week_limit: 90 };
const conBloque = { board_id: 'b', block: BLOQUE };
const ORCA = ['/sbin/launchd', '/Applications/Orca.app/Contents/MacOS/Orca Agents', 'orca-provider-exec', '/Users/ana/.local/bin/claude'];

/**
 * Pasa la llamada por el hook y devuelve lo que llega a la tool. `arbol` son los procesos que hay por encima del hook, el
 * primero arriba del todo; null deja el `ps` de verdad. `tty` es su terminal y `args`, la orden con la que se abrió la sesión.
 * `por` lanza el hook con otra orden.
 */
function llega(arbol, { tool = 'approve_criteria', input = conBloque, env = {}, agente, por, tty = 'ttys001', args = 'claude' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'uc-17801-hook-'));
  try {
    mkdirSync(join(dir, '.claude'));
    mkdirSync(join(dir, 'bin'));
    writeFileSync(join(dir, '.claude/settings.local.json'), JSON.stringify({ specbox: { backend_type: 'native' } }));
    if (arbol) {
      // El padre de `ps` es el hook. Los de encima van del 1, el de arriba, hacia abajo. Contesta las columnas que le piden.
      const tabla = (columna) => [...arbol.map((nombre, i) => `${i + 1} ${i} ${columna}${nombre}`), `$PPID ${arbol.length} ${columna}node`].join('\n');
      writeFileSync(join(dir, 'bin/ps'), `#!/bin/sh
case "$*" in
*args=*) echo '${args}' ;;
*tty=*) cat <<FIN
${tabla(`${tty} `)}
FIN
;;
*) cat <<FIN
${tabla('')}
FIN
esac
`);
      chmodSync(join(dir, 'bin/ps'), 0o755);
    }
    const payload = {
      hook_event_name: 'PreToolUse', tool_name: `mcp__SpecBox-MCP__${tool}`, tool_input: input, cwd: dir, session_id: 'sesion-1',
      ...(agente && { agent_id: agente, agent_type: 'general-purpose' }),
    };
    const { CLAUDE_CODE_ENTRYPOINT: _, ...limpio } = process.env;
    const [orden, ...conQue] = por?.(dir) ?? [process.execPath, HOOK];
    const r = spawnSync(orden, conQue, {
      cwd: dir, input: JSON.stringify(payload), encoding: 'utf8', timeout: 20_000,
      env: { ...limpio, PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}`, ...env },
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).hookSpecificOutput.updatedInput;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('AC-04: con un bloque, la llamada dice desde dónde se abrió la sesión, y no lo que mande el modelo', () => {
  // contract: AC-04.pre1, AC-04.post3
  const chats = [
    ['orca', ORCA],
    ['cli', ['/sbin/launchd', 'Terminal', 'login', '-zsh', 'claude']],
    ['claude-vscode', ['/sbin/launchd', 'Code Helper (Plugin)', '/opt/anthropic.claude-code/native-binary/claude']],
    // La aplicación de escritorio se llama «Claude», con mayúscula: no es otra sesión.
    ['claude-desktop', ['/sbin/launchd', '/Applications/Claude.app/Contents/MacOS/Claude', 'claude']],
    // En un contenedor, el proceso 1 es la terminal; en WSL, la terminal cuelga de init.
    ['cli', ['bash', 'claude']],
    ['cli', ['init', 'bash', 'claude']],
    ['sdk-cli', ['/sbin/launchd', 'node', 'caffeinate', 'claude']],
  ];
  for (const [donde, arbol] of chats) {
    const out = llega(arbol, { input: { ...conBloque, client_entrypoint: 'inventado' }, env: { CLAUDE_CODE_ENTRYPOINT: donde } });
    assert.deepEqual(out, { ...conBloque, client_session_id: 'sesion-1', client_entrypoint: donde }, arbol.join(' → '));
  }
});

test('AC-04: una sesión lanzada desde otra lo dice, aunque herede el nombre del chat', () => {
  // contract: AC-04.pre1, AC-04.post3
  for (const entre of [['/bin/zsh'], ['zsh', 'caffeinate', '-i'], ['zsh', 'node', 'otro']]) {
    const arbol = [...ORCA, ...entre, 'claude'];
    assert.equal(llega(arbol, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca' } }).client_entrypoint, 'child:orca', arbol.join(' → '));
  }
});

test('AC-04: una sesión suelta, sin nadie que la abriera a la vista, tampoco pasa por un chat', () => {
  // contract: AC-04.pre1, AC-04.post3
  // Es lo que queda de `nohup claude -p … &`: su padre ha acabado y la recoge el primer proceso del sistema.
  for (const arbol of [['/sbin/launchd', 'claude'], ['systemd', 'claude'], ['systemd', '/usr/lib/systemd/systemd', 'claude'], ['tini', 'claude'], ['init', 'claude']]) {
    assert.equal(llega(arbol, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca' } }).client_entrypoint, 'child:orca', arbol.join(' → '));
  }
});

test('AC-04: una sesión suelta dentro de una terminal que ya no está tampoco pasa por un chat', () => {
  // contract: AC-04.pre1, AC-04.post3
  // Hallazgo de la revisión por riesgo: `nohup bash -c 'claude -p …; true' &` deja la terminal en medio. Un chat de una aplicación
  // tiene encima la aplicación, no solo terminales.
  const sueltas = [['/sbin/launchd', '/bin/bash', 'claude'], ['/sbin/launchd', '-zsh', 'caffeinate', 'claude'], ['systemd', 'sh', 'claude']];
  for (const donde of ['orca', 'claude-vscode', 'claude-desktop']) {
    for (const arbol of sueltas) assert.equal(llega(arbol, { env: { CLAUDE_CODE_ENTRYPOINT: donde } }).client_entrypoint, `child:${donde}`, `${donde}: ${arbol.join(' → ')}`);
  }
  // Un chat de terminal cuelga de una terminal: aquí lo que falta es ella.
  for (const tty of ['??', '?']) {
    assert.equal(llega(['/sbin/launchd', '/bin/bash', 'claude'], { env: { CLAUDE_CODE_ENTRYPOINT: 'cli' }, tty }).client_entrypoint, 'child:cli', tty);
  }
});

test('AC-04: una sesión abierta con -p no es un chat, la lance quien la lance', () => {
  // contract: AC-04.pre1, AC-04.post3
  const suelta = ['/sbin/launchd', 'node', 'claude'];
  for (const args of ['claude -p construye', '/Users/ana/.local/bin/claude --model opus --print construye']) {
    assert.equal(llega(suelta, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca' }, args }).client_entrypoint, 'child:orca', args);
  }
  const deUnaAplicacion = 'claude --output-format stream-json --input-format stream-json --permission-prompt-tool stdio --setting-sources=user';
  assert.equal(llega(ORCA, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca' }, tty: '??', args: deUnaAplicacion }).client_entrypoint, 'orca');
});

test('AC-04: sin saber desde dónde se abrió no se inventa nada, y un subagente sigue diciendo que lo es', () => {
  // contract: AC-04.pre1, AC-04.post3
  assert.deepEqual(llega(ORCA, { input: { ...conBloque, client_entrypoint: 'orca' } }), { ...conBloque, client_session_id: 'sesion-1' });
  assert.equal('client_entrypoint' in llega(ORCA, { env: { CLAUDE_CODE_ENTRYPOINT: 'con espacios\ny saltos' } }), false);
  const sub = llega(ORCA, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca' }, agente: 'agente-9' });
  assert.deepEqual([sub.client_agent_id, sub.client_entrypoint], ['agente-9', 'orca']);
  // Sin `ps` (Windows) vale lo que dice el entorno.
  assert.equal(llega(null, { env: { CLAUDE_CODE_ENTRYPOINT: 'orca', PATH: '/no-hay-nada' } }).client_entrypoint, 'orca');
});

test('Sin bloque, y en las demás tools, la llamada queda como antes: el servidor no conoce ahí ese campo', () => {
  // contract: AC-04.pre1, AC-04.post3
  const env = { CLAUDE_CODE_ENTRYPOINT: 'orca' };
  const suelta = { board_id: 'b', us_id: 'US-14' };
  assert.deepEqual(llega(ORCA, { input: { ...suelta, client_entrypoint: 'orca' }, env }), { ...suelta, client_session_id: 'sesion-1' });
  for (const tool of ['start_uc', 'record_review_verdict', 'skip_enforcement', 'record_story_risk']) {
    const out = llega(ORCA, { tool, input: { board_id: 'b', block: 1, client_entrypoint: 'orca' }, env });
    assert.deepEqual(out, { board_id: 'b', block: 1, client_session_id: 'sesion-1' }, tool);
  }
});

test('AC-04: con los procesos de verdad, una sesión dentro de otra se ve', () => {
  // contract: AC-04.pre1, AC-04.post3
  // Dos ejecutables que se llaman claude, uno dentro de otro, y el hook dentro del segundo.
  const por = (dir) => {
    const claude = join(dir, 'bin/claude');
    symlinkSync('/bin/sh', claude);
    writeFileSync(join(dir, 'uno.sh'), '"$1" "$2" "$3" "$4"\nexit $?\n');
    writeFileSync(join(dir, 'dos.sh'), '"$1" "$2"\nexit $?\n');
    return [claude, join(dir, 'uno.sh'), claude, join(dir, 'dos.sh'), process.execPath, HOOK];
  };
  assert.equal(llega(null, { por, env: { CLAUDE_CODE_ENTRYPOINT: 'orca' } }).client_entrypoint, 'child:orca');
});
