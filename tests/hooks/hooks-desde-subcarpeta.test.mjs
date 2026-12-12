/**
 * UC-14805 — los hooks se ejecutan desde cualquier carpeta.
 *
 * Claude Code lanza cada hook con la carpeta actual de la sesión. Con `node .claude/hooks/x.mjs`
 * (hasta la 6.52.0) un `cd` a una subcarpeta dejaba cada hook en «Cannot find module» y la orden
 * seguía sin comprobar: un push forzado pasaba. Aquí cada comando registrado se ejecuta como lo hace
 * Claude Code (`sh -c <comando>`, carpeta de la sesión, `CLAUDE_PROJECT_DIR`, la entrada por stdin).
 *
 * - AC-01: desde una subcarpeta y desde otra carpeta, el push forzado queda detenido con su motivo.
 * - AC-02: una sesión de 50 órdenes con cambios de carpeta queda registrada (en el formato de los
 *   registros de Claude Code) con 0 hooks no encontrados y 0 sin argumentos, contados con el lector
 *   de `specbox ritmo`. Con los registros de la 6.52.0 el mismo recorrido da errores: la medida los ve.
 * - El estado (`.quality/`) va a la carpeta del proyecto, no a la de la sesión.
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { projectRoot } from '../../.claude/hooks/lib/project-root.mjs';
import { measureRitmo } from '../../packages/specbox-cli/lib/ritmo.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, '..', '..');
const SETTINGS = JSON.parse(readFileSync(join(ENGINE, '.claude', 'settings.json'), 'utf-8'));

/** Los registros tal como eran en la 6.52.0: rutas relativas y los scripts de /implement como hook. */
function oldSettings() {
  const text = JSON.stringify(SETTINGS).replaceAll('node \\"$CLAUDE_PROJECT_DIR/.claude/hooks/', 'node .claude/hooks/').replace(/(\.claude\/hooks\/[a-z0-9-]+\.mjs)\\"/g, '$1');
  const old = JSON.parse(text);
  old.hooks.PostToolUse.push({
    matcher: 'Bash',
    hooks: [
      { type: 'command', if: 'Bash(*git commit*)', command: 'node .claude/hooks/implement-checkpoint.mjs', timeout: 10 },
      { type: 'command', if: 'Bash(*npm test*)', command: 'node .claude/hooks/implement-healing.mjs', timeout: 10 },
    ],
  });
  return old;
}

/** Un proyecto git con los hooks del engine, sus registros y una subcarpeta. */
function makeProject(settings) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'hooks-cwd-')));
  execFileSync('git', ['-C', root, 'init', '-q', '-b', 'main'], { stdio: 'ignore' });
  cpSync(join(ENGINE, '.claude', 'hooks'), join(root, '.claude', 'hooks'), {
    recursive: true,
    filter: (src) => !src.endsWith('.test.mjs') && !src.includes(`${'/'}legacy-bash`),
  });
  writeFileSync(join(root, '.claude', 'settings.json'), `${JSON.stringify(settings, null, 2)}\n`);
  mkdirSync(join(root, 'src', 'deep', 'dir'), { recursive: true });
  return root;
}

/** Una regla de permiso (`Bash(*git commit*)`) contra la orden: `*` es cualquier texto. */
function ruleMatches(rule, tool, input) {
  if (!rule) return true;
  const m = /^([A-Za-z]+)\((.*)\)$/s.exec(rule);
  if (!m || m[1] !== tool) return false;
  const re = new RegExp(`^${m[2].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*')}$`, 's');
  return re.test(String(input.command ?? input.file_path ?? ''));
}

/** Los comandos que Claude Code lanzaría para una herramienta en un evento. */
function hooksFor(settings, event, tool, input) {
  const out = [];
  for (const group of settings.hooks?.[event] ?? []) {
    if (group.matcher && !new RegExp(`^(?:${group.matcher})$`).test(tool)) continue;
    for (const h of group.hooks ?? []) if (ruleMatches(h.if, tool, input)) out.push(h.command);
  }
  return out;
}

const ENV = {
  SPECBOX_HEARTBEAT: 'off',
  SPECBOX_ENFORCEMENT_POLICY: 'off',
  SPECBOX_UC_USAGE: 'off',
  SPECBOX_DECISIONS: 'off',
};

/** Ejecuta un comando de hook como Claude Code: shell, carpeta de la sesión y la entrada por stdin. */
function runHook(command, { root, cwd, event, tool, input }) {
  const res = spawnSync('/bin/sh', ['-c', command], {
    cwd,
    env: { ...process.env, ...ENV, CLAUDE_PROJECT_DIR: root },
    input: JSON.stringify({ hook_event_name: event, tool_name: tool, tool_input: input, cwd, session_id: 'prueba' }),
    encoding: 'utf-8',
    timeout: 30000,
  });
  return { status: res.status, stderr: res.stderr || '', stdout: res.stdout || '' };
}

function cleanup(...dirs) {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
}

// ── AC-01 ──────────────────────────────────────────────────────────

test('AC-01: desde una subcarpeta y desde otra carpeta, el push forzado queda detenido con su motivo', () => {
  const root = makeProject(SETTINGS);
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'otra-carpeta-')));
  try {
    const input = { command: 'git push --force origin main' };
    for (const cwd of [join(root, 'src', 'deep', 'dir'), other]) {
      const commands = hooksFor(SETTINGS, 'PreToolUse', 'Bash', input);
      assert.ok(commands.some((c) => c.includes('no-bypass-guard.mjs')), 'no-bypass-guard está registrado para el push forzado');
      const results = commands.map((c) => runHook(c, { root, cwd, event: 'PreToolUse', tool: 'Bash', input }));
      for (const r of results) assert.doesNotMatch(r.stderr, /Cannot find module|MODULE_NOT_FOUND/, cwd);
      const blocked = results.find((r) => r.status === 2);
      assert.ok(blocked, `el push forzado queda detenido desde ${cwd}`);
      assert.match(blocked.stderr, /push forzado sobrescribe la rama remota/);
      assert.match(blocked.stderr, /--force-with-lease/);
    }
  } finally {
    cleanup(root, other);
  }
});

test('AC-01 (control): con los registros de la 6.52.0, desde una subcarpeta el hook no se encuentra y el push pasa', () => {
  const settings = oldSettings();
  const root = makeProject(settings);
  try {
    const input = { command: 'git push --force origin main' };
    const cwd = join(root, 'src', 'deep', 'dir');
    const results = hooksFor(settings, 'PreToolUse', 'Bash', input).map((c) => runHook(c, { root, cwd, event: 'PreToolUse', tool: 'Bash', input }));
    assert.ok(results.length > 0);
    assert.ok(results.every((r) => r.status !== 2), 'nada lo detiene');
    assert.ok(results.some((r) => /Cannot find module/.test(r.stderr)));
  } finally {
    cleanup(root);
  }
});

// ── AC-02 ──────────────────────────────────────────────────────────

/** 50 órdenes de terminal con cambios de carpeta: dentro, en subcarpetas y fuera del proyecto. */
function fiftyOrders(other) {
  const orders = [];
  const cycle = [
    'cd src', 'ls', 'git status', 'git commit -m "cambio"', 'cd deep/dir', 'git push origin HEAD', 'npm test',
    `cd ${other}`, 'ls -la', 'git commit -am "otro"', 'gh pr create --fill', 'cd "$CLAUDE_PROJECT_DIR"', 'git commit -m "en la raíz"', 'npm test', 'git push --force-with-lease',
    'cd src/deep', 'gh pr merge 1 --squash', 'cat README.md', 'cd ../..',
  ];
  while (orders.length < 50) orders.push(cycle[orders.length % cycle.length]);
  return orders;
}

/** Recorre la sesión y escribe sus errores de hook como los registra Claude Code. */
function simulateSession(settings, { root, other, logFile }) {
  let cwd = root;
  let runs = 0;
  const lines = [];
  const orders = fiftyOrders(other);
  const t0 = Date.parse('2026-12-05T20:00:00Z');
  orders.forEach((command, i) => {
    const input = { command };
    for (const [event, list] of [['PreToolUse', hooksFor(settings, 'PreToolUse', 'Bash', input)], ['PostToolUse', hooksFor(settings, 'PostToolUse', 'Bash', input)]]) {
      for (const hook of list) {
        runs += 1;
        const r = runHook(hook, { root, cwd, event, tool: 'Bash', input });
        if (r.status !== 0 && r.status !== 2) {
          lines.push(JSON.stringify({
            type: 'attachment',
            timestamp: new Date(t0 + i * 1000).toISOString(),
            cwd,
            attachment: { type: 'hook_non_blocking_error', hookName: `${event}:Bash`, hookEvent: event, command: hook, exitCode: r.status, stderr: `Failed with non-blocking status code: ${r.stderr.trim() || 'No stderr output'}` },
          }));
        }
      }
    }
    const cd = /^cd\s+(.+)$/.exec(command);
    if (cd) {
      const target = cd[1].replace(/^"|"$/g, '').replace('$CLAUDE_PROJECT_DIR', root);
      cwd = isAbsolute(target) ? target : resolve(cwd, target);
    }
  });
  mkdirSync(dirname(logFile), { recursive: true });
  writeFileSync(logFile, lines.length ? `${lines.join('\n')}\n` : '');
  return { orders: orders.length, runs, cds: orders.filter((o) => o.startsWith('cd ')).length };
}

async function countHookErrors(logsDir) {
  const res = await measureRitmo({ dir: logsDir, workers: 0 });
  return res.weeks.reduce((acc, w) => ({ notFound: acc.notFound + w.hook_not_found, missingArgs: acc.missingArgs + w.hook_missing_args }), { notFound: 0, missingArgs: 0 });
}

test('AC-02: 50 órdenes con cambios de carpeta, 0 hooks no encontrados y 0 sin argumentos', async () => {
  const root = makeProject(SETTINGS);
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'otra-carpeta-')));
  const logs = realpathSync(mkdtempSync(join(tmpdir(), 'registros-')));
  try {
    const run = simulateSession(SETTINGS, { root, other, logFile: join(logs, 'proyecto', 'sesion.jsonl') });
    assert.equal(run.orders, 50);
    assert.ok(run.cds >= 10, 'la sesión cambia de carpeta');
    assert.ok(run.runs >= 100, `se ejecutaron ${run.runs} hooks`);
    assert.deepEqual(await countHookErrors(logs), { notFound: 0, missingArgs: 0 });
    // El estado no se escribe en la carpeta de la sesión.
    for (const dir of [join(root, 'src'), join(root, 'src', 'deep'), join(root, 'src', 'deep', 'dir'), other]) {
      assert.equal(existsSync(join(dir, '.quality')), false, `sin .quality en ${dir}`);
    }
  } finally {
    cleanup(root, other, logs);
  }
});

test('AC-02 (control): con los registros de la 6.52.0 el mismo recorrido da hooks no encontrados y sin argumentos', async () => {
  const settings = oldSettings();
  const root = makeProject(settings);
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'otra-carpeta-')));
  const logs = realpathSync(mkdtempSync(join(tmpdir(), 'registros-')));
  try {
    simulateSession(settings, { root, other, logFile: join(logs, 'proyecto', 'sesion.jsonl') });
    const errors = await countHookErrors(logs);
    assert.ok(errors.notFound > 0, 'la medida ve los hooks no encontrados');
    assert.ok(errors.missingArgs > 0, 'la medida ve los scripts sin argumentos');
  } finally {
    cleanup(root, other, logs);
  }
});

// ── La carpeta del proyecto ────────────────────────────────────────

test('projectRoot: subcarpeta, otra carpeta, repositorio anidado y sin CLAUDE_PROJECT_DIR', () => {
  const root = makeProject(SETTINGS);
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'otra-carpeta-')));
  try {
    const nested = join(root, 'repositorios', 'satelite');
    mkdirSync(join(nested, 'lib'), { recursive: true });
    execFileSync('git', ['-C', nested, 'init', '-q'], { stdio: 'ignore' });
    const env = { CLAUDE_PROJECT_DIR: root };
    assert.equal(projectRoot({ cwd: join(root, 'src', 'deep'), env }), root);
    assert.equal(projectRoot({ cwd: other, env }), root);
    assert.equal(projectRoot({ cwd: join(nested, 'lib'), env }), nested, 'un satélite anidado conserva su raíz, como hasta ahora');
    assert.equal(projectRoot({ cwd: join(root, 'src'), env: {} }), root);
    assert.equal(projectRoot({ cwd: other, env: {} }), other);
    // El proyecto en una subcarpeta de un repositorio: manda el proyecto, no la raíz del repositorio.
    const sub = join(root, 'src');
    assert.equal(projectRoot({ cwd: join(sub, 'deep'), env: { CLAUDE_PROJECT_DIR: sub } }), sub);
  } finally {
    cleanup(root, other);
  }
});

test('lo que lee read-tracker en una carpeta lo ve quality-first-guard en otra', () => {
  const root = makeProject(SETTINGS);
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'otra-carpeta-')));
  try {
    const file = join(root, 'src', 'deep', 'dir', 'a.txt');
    writeFileSync(file, 'hola\n');
    const read = hooksFor(SETTINGS, 'PostToolUse', 'Read', { file_path: file });
    assert.ok(read.length > 0);
    for (const c of read) runHook(c, { root, cwd: join(root, 'src', 'deep'), event: 'PostToolUse', tool: 'Read', input: { file_path: file } });
    const write = hooksFor(SETTINGS, 'PreToolUse', 'Edit', { file_path: file });
    const results = write.map((c) => runHook(c, { root, cwd: other, event: 'PreToolUse', tool: 'Edit', input: { file_path: file, old_string: 'hola', new_string: 'adiós' } }));
    for (const r of results) assert.notEqual(r.status, 2, r.stderr);
    // UC-15806 (K-08): un registro por sesión, en la raíz del proyecto.
    assert.ok(existsSync(join(root, '.quality', 'read_tracker', 'prueba.jsonl')));
    assert.equal(existsSync(join(root, 'src', 'deep', '.quality')), false);
    assert.equal(existsSync(join(other, '.quality')), false);
    // Un fichero sin leer sigue detenido, también desde otra carpeta.
    const unread = join(root, 'src', 'b.txt');
    writeFileSync(unread, 'x\n');
    const blocked = hooksFor(SETTINGS, 'PreToolUse', 'Edit', { file_path: unread }).map((c) => runHook(c, { root, cwd: other, event: 'PreToolUse', tool: 'Edit', input: { file_path: unread } }));
    assert.ok(blocked.some((r) => r.status === 2 && /Read before you write/.test(r.stderr)));
  } finally {
    cleanup(root, other);
  }
});
