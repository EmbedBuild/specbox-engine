/**
 * UC-15704 (US-157) — la sesión principal cuenta sus CI completos por UC (medida ci_rounds).
 *
 * El hook ci-rounds-guard corre antes de cada `bash scripts/ci-local.sh` o `pnpm ci:local`. Antes de dejar
 * arrancar, apunta en .quality/ci_rondas/<uc>.jsonl el resultado de la ejecución anterior de ese repositorio
 * (lo que dejó el CI local estándar en su carpeta de estado: inicio.json, fin y <bloque>.estado) y, con tres
 * CI completos en rojo desde el último verde, detiene el cuarto salvo con el permiso de una persona.
 *
 * Cada prueba monta repos git temporales con un tablero FreeForm (doc/tracking/policy.json, sin red) y una
 * carpeta de estado falsa en CI_LOCAL_BASE: nunca arranca el CI de verdad.
 *
 * AC-01 cada CI completo lanzado con una UC activa queda registrado con su UC, su commit y su resultado.
 * AC-02 tras 3 rojos completos seguidos, el cuarto se detiene y enseña los 3 (commit y bloques) y el permiso.
 * AC-03 con el permiso de una persona el cuarto arranca (use_enforcement_skip con la huella de los tres ids).
 *       Que un subagente no puede dar ese permiso (SUBAGENT_CANNOT_APPROVE) lo cubre
 *       tests/test_enforcement.py::test_a_subagent_cannot_skip_ci_rounds.
 * AC-04 un verde pone la cuenta a cero y un CI parcial no se registra.
 * AC-06 el bloqueo y cada permiso gastado quedan en el tablero con la medida y la UC.
 *
 * Ejecutar: node --test tests/hooks/ci-rounds-guard.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/ci-rounds-guard.mjs');
const UC = 'UC-1';
const CI = 'bash scripts/ci-local.sh';
const ROJO = { fin: 'fallo 40', estados: { dos: 'fallo' } };
const SKIP = { measure: 'ci_rounds', uc_id: UC, reason: 'Tres rojos por un servicio caído ajeno a la UC.', by: 'Ana', at: '2026-12-11T10:00:00+00:00' };

function write(dir, rel, content) {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
}

function git(dir, ...args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** Un repo git con el CI local estándar; con `marker`, la UC activa; con `board`, un tablero FreeForm. */
function repo({ parent = null, name = 'proyecto', marker = true, board = true, policy = null } = {}) {
  const top = parent || mkdtempSync(join(tmpdir(), 'ci-rondas-'));
  const dir = join(top, name);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'feature/UC-1-x');
  git(dir, 'config', 'user.email', 't@t');
  git(dir, 'config', 'user.name', 't');
  write(dir, '.gitignore', '.quality/\ndoc/tracking/\n');
  write(dir, 'README.md', 'x\n');
  write(dir, 'scripts/ci-local.sh', '#!/usr/bin/env bash\n. "$(dirname "$0")/ci-local/lib.sh"\n');
  write(dir, 'scripts/ci-local/lib.sh', 'CI_LIB_VERSION="1.3.0"\nCI_ESTANDAR=1\n');
  if (board) write(dir, '.claude/settings.local.json', { specbox: { backend_type: 'freeform' } });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'base');
  if (policy) write(dir, 'doc/tracking/policy.json', policy);
  if (marker) write(dir, '.quality/active_uc.json', { uc_id: UC, feature: 'demo' });
  return { dir, top, real: realpathSync(dir), done: () => rmSync(top, { recursive: true, force: true }) };
}

/** Un commit nuevo en `p`; devuelve su sha corto (el que apunta lib.sh en inicio.json). */
let cambios = 0;
function commit(p) {
  cambios += 1;
  write(p.dir, 'README.md', `cambio ${cambios}\n`);
  git(p.dir, 'commit', '-qam', `cambio ${cambios}`);
  return git(p.dir, 'rev-parse', '--short', 'HEAD');
}

/** El segundo de arranque de la siguiente ejecución: distinto cada vez y nunca antes de su lanzamiento. */
let reloj = 0;
function siguienteInicio() {
  reloj = Math.max(reloj + 1, Math.ceil(Date.now() / 1000) + 1);
  return reloj;
}

/** Escribe el estado de una ejecución como lo deja lib.sh en `${base}/<carpeta del repo>`. */
function estado(p, base, { commit: sha, bloques = ['uno', 'dos', 'tres'], completo = true, pid = 1, fin = 'ok 30', estados = {}, inicio = siguienteInicio() } = {}) {
  const ciDir = join(base, basename(p.dir));
  rmSync(ciDir, { recursive: true, force: true }); // ci_abrir borra la carpeta en cada arranque
  mkdirSync(ciDir, { recursive: true });
  const datos = { estandar: 1, lib: completo === 'sin' ? '1.2.1' : '1.3.0', nombre: basename(p.dir), ruta: p.dir, rama: 'feature/UC-1-x', commit: sha || git(p.dir, 'rev-parse', '--short', 'HEAD'), pid, inicio, bloques };
  if (completo !== 'sin') datos.completo = completo; // 'sin': librería anterior a 1.3.0
  datos.docker = [];
  writeFileSync(join(ciDir, 'inicio.json'), `${JSON.stringify(datos, null, 2)}\n`);
  for (const b of bloques) {
    const est = estados[b] === undefined ? 'ok' : estados[b];
    if (est !== null) writeFileSync(join(ciDir, `${b}.estado`), est.includes(' ') ? `${est}\n` : `${est} 3\n`);
  }
  if (fin !== null) writeFileSync(join(ciDir, 'fin'), `${fin}\n`);
  return String(inicio);
}

function run(p, command, { cwd = p.dir, base, projectDir = p.dir, env = {} } = {}) {
  const payload = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd };
  const childEnv = { ...process.env, CI_LOCAL_BASE: base, CLAUDE_PROJECT_DIR: projectDir, SPECBOX_ENFORCEMENT_POLICY: 'off', ...env };
  if (!('CI_LOCAL_LOGS' in env)) delete childEnv.CI_LOCAL_LOGS;
  const r = spawnSync(process.execPath, [HOOK], { cwd, input: JSON.stringify(payload), encoding: 'utf8', timeout: 30000, env: childEnv });
  let note = '';
  try { note = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '', note };
}

/** Lanza `command` (tiene que pasar) y deja el estado de esa ejecución. Devuelve su id. */
function ciclo(p, base, opciones = {}, { command = CI, ...runOpts } = {}) {
  const r = run(p, command, { base, ...runOpts });
  assert.equal(r.code, 0, r.stderr);
  return estado(opciones.repo || p, base, opciones);
}

function cuenta(p) {
  const f = join(p.dir, '.quality/ci_rondas', `${UC}.jsonl`);
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}
const rondas = (p) => cuenta(p).filter((l) => l.tipo === 'ronda');
const policy = (p) => JSON.parse(readFileSync(join(p.dir, 'doc/tracking/policy.json'), 'utf8'));
function eventos(p) {
  const f = join(p.dir, 'doc/tracking/enforcement_events.jsonl');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
}
const sha256 = (ids) => createHash('sha256').update(ids.join('\n')).digest('hex');
const baseTemporal = () => mkdtempSync(join(tmpdir(), 'ci-rondas-base-'));

// ── AC-01 ────────────────────────────────────────────────────────────

test('AC-01: un CI completo lanzado con la UC activa queda registrado con su UC, su commit y su resultado', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    const sha = commit(p);
    const id = ciclo(p, base, { commit: sha, ...ROJO });
    assert.deepEqual(rondas(p), [], 'el resultado se apunta al lanzar el siguiente');
    const r = run(p, CI, { base });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout + r.stderr, '', 'por debajo del tope no dice nada');
    const [ronda] = rondas(p);
    assert.equal(rondas(p).length, 1);
    assert.equal(ronda.uc_id, UC);
    assert.equal(ronda.id, id);
    assert.equal(ronda.commit, sha);
    assert.equal(ronda.resultado, 'rojo');
    assert.equal(ronda.completo, true);
    assert.equal(ronda.repo, p.real);
    assert.deepEqual(ronda.fallidos.map((f) => f.bloque), ['dos']);
    assert.ok(readFileSync(join(p.dir, '.quality/.gitignore'), 'utf8').split('\n').includes('ci_rondas/'), 'la cuenta no va a git');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('AC-01: sin UC activa el hook sale enseguida y no apunta nada', () => {
  const p = repo({ marker: false });
  const base = baseTemporal();
  try {
    estado(p, base, ROJO);
    const r = run(p, CI, { base });
    assert.equal(r.code, 0);
    assert.equal(r.stdout + r.stderr, '');
    assert.equal(existsSync(join(p.dir, '.quality/ci_rondas')), false);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('AC-01: una ejecución que no se lanzó con esta UC activa (anterior a ella, o a mano) no cuenta', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    estado(p, base, ROJO); // de antes de la UC, o de la UC anterior: no hay lanzamiento suyo en la cuenta
    assert.equal(run(p, CI, { base }).code, 0);
    assert.deepEqual(rondas(p), []);
    estado(p, base, ROJO); // la ejecución del lanzamiento de arriba
    assert.equal(run(p, CI, { base }).code, 0);
    assert.equal(rondas(p).length, 1);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('AC-01: las órdenes que solo nombran el CI local no son un lanzamiento', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    for (const command of [
      'bash scripts/ci-local/lib.sh estado',
      'cat scripts/ci-local.sh',
      'bash scripts/ci-local.sh --lista',
      'bash scripts/ci-local.sh -h',
      'git commit -m "arregla el bloque hooks del ci-local y de pnpm ci:local"',
      'grep -n ci:local package.json',
    ]) {
      const r = run(p, command, { base });
      assert.equal(r.code, 0, command);
      assert.equal(r.stdout + r.stderr, '', command);
    }
    assert.deepEqual(cuenta(p), []);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

// ── AC-02 ────────────────────────────────────────────────────────────

test('AC-02: tras 3 rojos completos seguidos el cuarto se detiene, con los 3 resultados y cómo pedir permiso', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    const shas = [];
    for (let i = 0; i < 3; i += 1) {
      const sha = commit(p);
      shas.push(sha);
      ciclo(p, base, { commit: sha, fin: 'fallo 40', estados: { dos: 'fallo', tres: i === 2 ? null : 'ok' } });
    }
    const r = run(p, `${CI} > /tmp/ci.log 2>&1`, { base });
    assert.equal(r.code, 2, 'el cuarto CI completo no arranca');
    for (const sha of shas) assert.match(r.stderr, new RegExp(sha), `falta el commit ${sha}`);
    assert.match(r.stderr, /dos \(fallo\)/);
    assert.match(r.stderr, /tres \(sin estado\)/);
    assert.match(r.stderr, /ci_rounds/);
    assert.match(r.stderr, /skip_enforcement\(measure="ci_rounds", uc_id="UC-1", reason=/);
    assert.match(r.stderr, /sesión principal/);
    assert.equal(rondas(p).length, 3, 'el tercero quedó apuntado antes de detener el cuarto');
    estado(p, base, ROJO); // un CI a mano tras el bloqueo: ningún lanzamiento de la sesión queda sin su ejecución
    assert.equal(run(p, `bash -c 'cd ${p.dir} && ${CI}'`, { base }).code, 2, 'un envoltorio no lo esquiva');
    assert.equal(rondas(p).length, 3, 'una ejecución que la sesión no lanzó no cuenta');
    assert.equal(run(p, `${CI} hooks`, { base }).code, 0, 'un CI parcial no es un CI completo: arranca');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

// ── AC-03 ────────────────────────────────────────────────────────────

test('AC-03: con el permiso de una persona el cuarto arranca y el permiso se gasta en ese intento', () => {
  const p = repo({ policy: { schema: 1, origin: 'existing', skips: [SKIP], measures: {} } });
  const base = baseTemporal();
  try {
    const ids = [];
    for (let i = 0; i < 3; i += 1) ids.push(ciclo(p, base, { commit: commit(p), ...ROJO }));
    const head = git(p.dir, 'rev-parse', 'HEAD');
    const r = run(p, CI, { base });
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.note, /Ana/);
    const pol = policy(p);
    assert.deepEqual(pol.skips, [], 'el permiso se gasta');
    assert.equal(pol.used_skips.length, 1);
    assert.equal(pol.used_skips[0].measure, 'ci_rounds');
    assert.equal(pol.used_skips[0].uc_id, UC);
    assert.equal(pol.used_skips[0].head, head);
    assert.equal(pol.used_skips[0].fingerprint, sha256(ids));
    // Repetir el mismo intento (nada nuevo que apuntar) reutiliza el permiso.
    assert.equal(run(p, CI, { base }).code, 0);
    assert.equal(policy(p).used_skips.length, 1);
    // El cuarto también sale en rojo: el quinto necesita otro permiso.
    estado(p, base, { commit: commit(p), ...ROJO });
    const otro = run(p, CI, { base });
    assert.equal(otro.code, 2, 'un permiso vale para un CI completo');
    assert.match(otro.stderr, /skip_enforcement/);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

// ── AC-04 ────────────────────────────────────────────────────────────

test('AC-04: un verde pone la cuenta a cero y un CI parcial no se registra', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    ciclo(p, base, ROJO);
    const parcial = ciclo(p, base, { bloques: ['hooks'], completo: false, fin: 'fallo 9', estados: { hooks: 'fallo' } }, { command: `${CI} hooks` });
    ciclo(p, base, ROJO); // apunta el parcial (no) y lanza el segundo completo
    assert.ok(!rondas(p).some((r) => r.id === parcial), 'el parcial no queda en la cuenta');
    assert.equal(rondas(p).length, 1);
    ciclo(p, base, {}); // apunta el segundo rojo y lanza uno que sale verde
    ciclo(p, base, ROJO); // apunta el verde: la cuenta, a cero
    ciclo(p, base, ROJO);
    ciclo(p, base, ROJO); // sin el verde serían cuatro rojos y este no arrancaría
    assert.deepEqual(rondas(p).map((r) => r.resultado), ['rojo', 'rojo', 'verde', 'rojo', 'rojo']);
    assert.equal(run(p, CI, { base }).code, 2, 'tres rojos desde el último verde vuelven a detenerlo');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('AC-04: con una librería anterior a 1.3.0 (sin «completo») decide la orden que se lanzó', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    ciclo(p, base, { completo: 'sin', ...ROJO });
    ciclo(p, base, { completo: 'sin', bloques: ['hooks'], fin: 'fallo 9', estados: { hooks: 'fallo' } }, { command: `${CI} hooks` });
    assert.equal(run(p, CI, { base }).code, 0);
    assert.equal(rondas(p).length, 1, 'el completo cuenta; el parcial, no');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

// ── AC-06 ────────────────────────────────────────────────────────────

test('AC-06: el bloqueo del cuarto CI y el permiso gastado quedan en el tablero con su medida y su UC', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    for (let i = 0; i < 3; i += 1) ciclo(p, base, ROJO);
    assert.equal(run(p, CI, { base }).code, 2);
    assert.deepEqual(eventos(p).map(({ measure, uc_id, outcome }) => ({ measure, uc_id, outcome })), [{ measure: 'ci_rounds', uc_id: UC, outcome: 'blocked' }]);
    write(p.dir, 'doc/tracking/policy.json', { schema: 1, origin: 'existing', skips: [SKIP], measures: {} });
    assert.equal(run(p, CI, { base }).code, 0);
    assert.deepEqual(eventos(p).map((e) => e.outcome), ['blocked', 'passed']);
    assert.equal(eventos(p)[1].measure, 'ci_rounds');
    assert.equal(eventos(p)[1].uc_id, UC);
    assert.equal(run(p, CI, { base }).code, 0, 'el mismo intento reutiliza el permiso');
    assert.equal(eventos(p).length, 2, 'un permiso reutilizado no es otro permiso gastado');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('con la medida en «warn», el cuarto arranca con una nota; en «off», sin decir nada', () => {
  for (const [mode, nota] of [['warn', true], ['off', false]]) {
    const p = repo({ policy: { schema: 1, origin: 'existing', skips: [], measures: { ci_rounds: { mode } } } });
    const base = baseTemporal();
    try {
      for (let i = 0; i < 3; i += 1) ciclo(p, base, ROJO);
      const r = run(p, CI, { base });
      assert.equal(r.code, 0, mode);
      if (nota) assert.match(r.note, /ci_rounds/);
      else assert.equal(r.stdout + r.stderr, '');
    } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
  }
});

// ── Casos límite aceptados en el plan ────────────────────────────────

test('en marcha o interrumpido no cuenta, cortado por tiempo sí', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    ciclo(p, base, { pid: process.pid, fin: null, estados: { tres: null } }); // en marcha
    const muerto = spawnSync(process.execPath, ['-e', '']).pid;
    ciclo(p, base, { pid: muerto, fin: null, estados: { tres: null } }); // interrumpido
    ciclo(p, base, { fin: 'fallo 3700', estados: { dos: 'fallo 3600 límite superado (3600 s)' } }); // cortado por su límite
    assert.deepEqual(rondas(p), [], 'ni el que sigue en marcha ni el interrumpido cuentan');
    assert.equal(run(p, CI, { base }).code, 0);
    const [ronda] = rondas(p);
    assert.equal(rondas(p).length, 1);
    assert.equal(ronda.resultado, 'rojo');
    assert.deepEqual(ronda.fallidos, [{ bloque: 'dos', estado: 'fallo', motivo: 'límite superado (3600 s)' }]);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('bloque en aviso con el resto en verde cuenta como verde', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    ciclo(p, base, ROJO);
    ciclo(p, base, ROJO);
    ciclo(p, base, { estados: { dos: 'aviso' } }); // fin «ok»: lib.sh no cuenta el aviso como fallo
    ciclo(p, base, ROJO);
    ciclo(p, base, ROJO);
    const r = run(p, CI, { base });
    assert.equal(r.code, 0, 'dos rojos desde el verde: arranca');
    assert.deepEqual(rondas(p).map((x) => x.resultado), ['rojo', 'rojo', 'verde', 'rojo', 'rojo']);
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

/** El estado del CI de un recibo: su carpeta, la ruta de una copia ya borrada y el proyecto en `origen`. */
function estadoRecibo(p, base, opciones = {}, origen = p.dir) {
  const copia = { dir: join(p.top, 'copia', `${basename(p.dir)}-recibo`) };
  const id = estado(copia, base, { commit: git(p.dir, 'rev-parse', '--short', 'HEAD'), ...opciones });
  if (origen) writeFileSync(join(base, `${basename(p.dir)}-recibo`, 'origen'), `${origen}\n`);
  return id;
}

test('UC-17403: `specbox recibo UC-…` cuenta como un CI completo; `alta`, `enviar` y la ayuda no lanzan nada', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    for (const command of ['specbox recibo alta', 'specbox recibo alta --nombre UC-1', 'npx specbox recibo enviar', 'specbox recibo UC-1 --help', 'echo "specbox recibo UC-1"']) run(p, command, { base });
    assert.deepEqual(cuenta(p), []);
    const formas = ['npx -y specbox@6.63.0 recibo UC-1', 'pnpm dlx specbox recibo UC-1', 'specbox recibo --base main UC-1'];
    for (const command of formas) {
      // Un CI_LOCAL_LOGS heredado no cambia la carpeta del recibo: la orden no lo usa.
      assert.equal(run(p, command, { base, env: { CI_LOCAL_LOGS: join(base, 'otra') } }).code, 0, command);
      estadoRecibo(p, base, ROJO);
    }
    const r = run(p, 'npx specbox recibo UC-1', { base });
    assert.equal(r.code, 2, 'el cuarto se detiene');
    assert.match(r.stderr, /ci_rounds/);
    assert.equal(rondas(p).length, 3);
    assert.ok(rondas(p).every((x) => x.recibo === true && x.repo === p.real));
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('UC-17403: el CI del proyecto y el del recibo se apuntan los dos, cada uno con su lanzamiento', () => {
  const p = repo();
  const base = baseTemporal();
  try {
    // El recibo se lanza antes y arranca después que el CI normal: espera su turno.
    assert.equal(run(p, 'specbox recibo UC-1', { base }).code, 0);
    assert.equal(run(p, CI, { base }).code, 0);
    const inicio = siguienteInicio();
    estado(p, base, { ...ROJO, inicio });
    estadoRecibo(p, base, { ...ROJO, inicio }); // en el mismo segundo
    assert.equal(run(p, CI, { base }).code, 0);
    assert.deepEqual(rondas(p).map((x) => !!x.recibo), [false, true]);
    estado(p, base, ROJO);
    assert.equal(run(p, 'specbox recibo UC-1', { base }).code, 2, 'dos rojos normales y uno del recibo: tres seguidos');

    estadoRecibo(p, base, {}, join(p.top, 'otro'));
    run(p, `${CI} hooks`, { base });
    assert.equal(rondas(p).length, 3, 'el recibo de otro proyecto no cuenta');
  } finally { p.done(); rmSync(base, { recursive: true, force: true }); }
});

test('CI de un satélite cuenta en la UC activa por repositorio', () => {
  const outer = repo({ name: 'manager' });
  const inner = repo({ parent: join(outer.dir, 'repositorios'), name: 'engine', marker: false, board: false });
  const base = baseTemporal();
  try {
    const desde = { cwd: outer.dir, base, projectDir: outer.dir };
    const satelite = `cd repositorios/engine && ${CI}`;
    for (let i = 0; i < 3; i += 1) ciclo(outer, base, { repo: inner, ...ROJO }, { command: satelite, ...desde });
    const pnpm = run(outer, 'cd repositorios/engine && pnpm ci:local', desde);
    assert.equal(pnpm.code, 2, 'el cuarto CI completo del satélite se detiene');
    assert.match(pnpm.stderr, /engine/);
    assert.equal(run(outer, `bash repositorios/engine/scripts/ci-local.sh`, desde).code, 2, 'el repositorio sale de la ruta del script');
    assert.equal(run(outer, './scripts/ci-local.sh', desde).code, 0, 'el orquestador lleva su propia cuenta');
    assert.equal(rondas(outer).length, 3);
    assert.ok(rondas(outer).every((r) => r.repo === inner.real && r.uc_id === UC));
    assert.equal(existsSync(join(inner.dir, '.quality/ci_rondas')), false, 'la cuenta vive en el proyecto de la UC activa');
  } finally { outer.done(); rmSync(base, { recursive: true, force: true }); }
});
