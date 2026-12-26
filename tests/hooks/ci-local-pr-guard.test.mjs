/**
 * UC-14803 — Ninguna PR sale con el CI local en rojo.
 *
 * El hook ci-local-pr-guard corre antes de `gh pr create` y lee el estado que deja el CI local
 * estándar (scripts/ci-local/lib.sh): `inicio.json`, `fin` y `<bloque>.estado`, en
 * `${CI_LOCAL_BASE:-$TMPDIR/ci-local}/<carpeta del repo>` o en `CI_LOCAL_LOGS`. Cada prueba monta un
 * repo git temporal y una carpeta de estado falsa, y manda al hook la entrada de Claude Code.
 *
 * AC-01 rojo en el commit actual → se detiene y dice qué bloque falló.
 * AC-02 el último verde es de otro commit → se detiene con los dos commits y la orden para repetirlo.
 * AC-03 verde y completo en el commit actual → pasa sin aviso, en menos de 1 s.
 * AC-04 sin CI local estándar → pasa y deja el aviso registrado.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/ci-local-pr-guard.mjs');

/** Un repo git temporal con dos commits; con `standard`, lleva la librería del CI local estándar. */
function repo({ standard = true, parent = null, name = 'proyecto' } = {}) {
  const top = parent || mkdtempSync(join(tmpdir(), 'ci-pr-guard-'));
  const dir = join(top, name);
  mkdirSync(dir, { recursive: true });
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' }).stdout.trim();
  git('init', '-q', '-b', 'feature/UC-1');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  const write = (rel, content) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  };
  write('README.md', 'x\n');
  if (standard) {
    write('scripts/ci-local.sh', '#!/usr/bin/env bash\n. "$(dirname "$0")/ci-local/lib.sh"\n');
    write('scripts/ci-local/lib.sh', 'CI_LIB_VERSION="1.3.0"\nCI_ESTANDAR=1\n');
  }
  git('add', '-A');
  git('commit', '-qm', 'uno');
  const first = git('rev-parse', '--short', 'HEAD');
  write('README.md', 'y\n');
  git('commit', '-qam', 'dos');
  const head = git('rev-parse', 'HEAD');
  const base = mkdtempSync(join(tmpdir(), 'ci-pr-guard-base-'));
  return {
    dir, top, base, first, head, short: head.slice(0, 7),
    ciDir: join(base, basename(dir)),
    done: () => { rmSync(top, { recursive: true, force: true }); rmSync(base, { recursive: true, force: true }); },
  };
}

/** Escribe el estado de una ejecución como lo deja lib.sh. */
function state(p, { commit = p.short, ruta = p.dir, bloques = ['uno', 'dos', 'tres'], completo = true, pid = 1, fin = 'ok 30', estados = {}, ciDir = p.ciDir } = {}) {
  mkdirSync(ciDir, { recursive: true });
  const inicio = { estandar: 1, lib: completo === 'sin' ? '1.2.1' : '1.3.0', nombre: 'demo', ruta, rama: 'feature/UC-1', commit, pid, inicio: 1, bloques };
  if (completo !== 'sin') inicio.completo = completo; // 'sin': librería anterior a 1.3.0
  inicio.docker = [];
  writeFileSync(join(ciDir, 'inicio.json'), `${JSON.stringify(inicio, null, 2)}\n`);
  for (const b of bloques) {
    const est = estados[b] === undefined ? 'ok' : estados[b];
    if (est !== null) writeFileSync(join(ciDir, `${b}.estado`), `${est} 3\n`);
  }
  if (fin !== null) writeFileSync(join(ciDir, 'fin'), `${fin}\n`);
}

function run(p, command, { cwd = p.dir, env = {} } = {}) {
  const payload = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd };
  const childEnv = { ...process.env, CI_LOCAL_BASE: p.base, ...env };
  if (!('CI_LOCAL_LOGS' in env)) delete childEnv.CI_LOCAL_LOGS;
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [HOOK], { cwd, input: JSON.stringify(payload), encoding: 'utf8', timeout: 30000, env: childEnv });
  return { code: res.status, stdout: res.stdout || '', stderr: res.stderr || '', ms: Date.now() - t0 };
}

function logLines(p) {
  const f = join(p.dir, '.quality/logs/ci-local-pr-guard.jsonl');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
}

const PR = 'gh pr create --title "UC-1" --body "x"';

test('AC-01 · rojo en el commit actual: se detiene y dice qué bloques fallaron', () => {
  const p = repo();
  try {
    state(p, { fin: 'fallo 40', estados: { uno: 'ok', dos: 'fallo', tres: 'aviso' } });
    const r = run(p, PR);
    assert.equal(r.code, 2, r.stderr);
    assert.match(r.stderr, /dos/);
    assert.doesNotMatch(r.stderr, /Bloques que fallaron:[^\n]*(uno|tres)/);
    assert.match(r.stderr, new RegExp(p.short));
    assert.match(r.stderr, /bash scripts\/ci-local\.sh/);
  } finally { p.done(); }
});

test('AC-01 · un bloque elegido sin estado cuenta como fallo y se nombra', () => {
  const p = repo();
  try {
    state(p, { fin: 'fallo 40', estados: { tres: null } });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /tres \(sin estado\)/);
  } finally { p.done(); }
});

test('AC-01 · el CI parado por requisitos (ci_abortar) dice el motivo', () => {
  const p = repo();
  try {
    state(p, { fin: 'fallo 0 faltan requisitos: docker no responde', estados: { uno: null, dos: null, tres: null } });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /faltan requisitos: docker no responde/);
  } finally { p.done(); }
});

test('AC-02 · el último verde es de otro commit: se detiene con los dos commits y la orden', () => {
  const p = repo();
  try {
    state(p, { commit: p.first });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, new RegExp(p.first));
    assert.match(r.stderr, new RegExp(p.short));
    assert.match(r.stderr, /bash scripts\/ci-local\.sh/);
  } finally { p.done(); }
});

test('AC-03 · verde y completo en el commit actual: pasa sin aviso y en menos de 1 s', () => {
  const p = repo();
  try {
    state(p, { estados: { dos: 'aviso' } });
    const r = run(p, PR);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stdout, '');
    assert.equal(r.stderr, '');
    assert.ok(r.ms < 1000, `tardó ${r.ms} ms`);
  } finally { p.done(); }
});

test('AC-03 · la ruta de inicio.json vale con cualquier grafía de la misma carpeta (/var y /private/var)', () => {
  const p = repo();
  try {
    // lib.sh apunta la ruta lógica (`pwd`); git da la real. En macOS el temporal está en /var → /private/var.
    const real = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: p.dir, encoding: 'utf8' }).stdout.trim();
    for (const ruta of [p.dir, real]) {
      state(p, { ruta });
      assert.equal(run(p, PR).code, 0, ruta);
    }
  } finally { p.done(); }
});

test('AC-04 · sin CI local estándar: la PR se abre y el aviso queda registrado', () => {
  const p = repo({ standard: false });
  try {
    const r = run(p, PR);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, '');
    const log = logLines(p);
    assert.equal(log.length, 1);
    assert.equal(log[0].resultado, 'sin_ci_estandar');
    assert.equal(log[0].commit, p.head);
  } finally { p.done(); }
});

test('con CI estándar y sin ninguna ejecución: se detiene', () => {
  const p = repo();
  try {
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /bash scripts\/ci-local\.sh/);
  } finally { p.done(); }
});

test('una ejecución en marcha en el commit actual: se detiene hasta que acabe', () => {
  const p = repo();
  try {
    state(p, { pid: process.pid, fin: null });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /en marcha/);
  } finally { p.done(); }
});

test('una ejecución interrumpida (sin fin y sin proceso): se detiene', () => {
  const p = repo();
  try {
    const dead = spawnSync(process.execPath, ['-e', '']).pid;
    state(p, { pid: dead, fin: null });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /interrump/);
  } finally { p.done(); }
});

test('una ejecución parcial en verde no cuenta: se detiene y dice qué bloques corrieron', () => {
  const p = repo();
  try {
    state(p, { bloques: ['desviacion'], completo: false });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /desviacion/);
    assert.match(r.stderr, /bash scripts\/ci-local\.sh/);
  } finally { p.done(); }
});

test('una librería anterior a 1.3.0 (sin «completo") deja pasar, con una nota y el aviso registrado', () => {
  const p = repo();
  try {
    state(p, { completo: 'sin' });
    const r = run(p, PR);
    assert.equal(r.code, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /ci_local\.py actualizar/);
    assert.equal(logLines(p)[0].resultado, 'libreria_sin_completo');
  } finally { p.done(); }
});

test('la ejecución de otra copia con el mismo nombre de carpeta no cuenta', () => {
  const p = repo();
  try {
    state(p, { ruta: join(tmpdir(), 'otra', basename(p.dir)) });
    const r = run(p, PR);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /otra copia/);
  } finally { p.done(); }
});

test('CI_LOCAL_LOGS manda sobre la carpeta común', () => {
  const p = repo();
  try {
    const logs = join(p.base, 'a-medida');
    state(p, { ciDir: logs });
    assert.equal(run(p, PR, { env: { CI_LOCAL_LOGS: logs } }).code, 0);
    assert.equal(run(p, PR).code, 2);
  } finally { p.done(); }
});

/** Un recibo guardado como lo deja `specbox recibo`, firmado por `equipo` (UC-17403). */
function recibo(p, equipo, cambios = {}, retocar = (t) => t) {
  const texto = JSON.stringify({ format: 1, board_id: 'Acme/tienda', uc_id: 'UC-1', repo: 'Acme/tienda', commit: p.head, result: 'green', ...cambios });
  const signature = sign(null, Buffer.from(texto, 'utf8'), equipo.privateKey).toString('base64url');
  const dir = join(p.dir, '.quality/recibos');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `UC-1-${p.head.slice(0, 12)}.json`), JSON.stringify({ receipt: retocar(texto), signature, public_key: publica(equipo), sent_at: null }));
}
const publica = (equipo) => equipo.publicKey.export({ format: 'jwk' }).x;

test('UC-17403 · un recibo en verde del commit actual, firmado por este equipo, abre la PR; cualquier otro no cambia nada', () => {
  const p = repo();
  try {
    const [este, otro] = [generateKeyPairSync('ed25519'), generateKeyPairSync('ed25519')];
    const env = { SPECBOX_HOME: join(p.base, 'casa') };
    const abrir = () => run(p, PR, { env }).code;
    const ultimo = () => logLines(p).at(-1).resultado;
    state(p, { fin: 'fallo 40', estados: { dos: 'fallo' } });
    recibo(p, este);
    assert.equal(abrir(), 2, 'sin la clave de este equipo no se puede comprobar');
    mkdirSync(env.SPECBOX_HOME);
    writeFileSync(join(env.SPECBOX_HOME, 'verificadores.json'), JSON.stringify({ 'Acme/tienda': publica(este) }));
    assert.equal(abrir(), 0);
    assert.equal(ultimo(), 'recibo');
    assert.equal(logLines(p).length, 2, 'un veredicto por PR');

    for (const [caso, poner] of [
      ['en rojo', () => recibo(p, este, { result: 'red' })],
      ['de otro commit', () => recibo(p, este, { commit: 'a'.repeat(40) })],
      ['de otro tablero', () => recibo(p, este, { board_id: 'Acme/otra' })],
      ['firmado con otra clave, que viene en el fichero', () => recibo(p, otro)],
      ['cambiado después de firmarlo', () => recibo(p, este, { result: 'red' }, (t) => t.replace('red', 'green'))],
    ]) {
      poner();
      assert.equal(abrir(), 2, caso);
      assert.equal(ultimo(), 'rojo', caso);
    }
  } finally { p.done(); }
});

test('una mención de «gh pr create» dentro de comillas no es una PR', () => {
  const p = repo();
  try {
    state(p, { fin: 'fallo 40', estados: { dos: 'fallo' } });
    const r = run(p, 'git commit -m "el hook mira gh pr create"');
    assert.equal(r.code, 0);
    assert.equal(r.stdout + r.stderr, '');
  } finally { p.done(); }
});

test('mira el repo donde se abre la PR (cd a un satélite anidado), no la carpeta de la sesión', () => {
  const outer = repo({ name: 'manager' });
  const inner = repo({ parent: join(outer.dir, 'repositorios'), name: 'engine' });
  try {
    state(outer, {});
    state(inner, { fin: 'fallo 40', estados: { dos: 'fallo' } });
    const env = { CI_LOCAL_BASE: inner.base };
    const r = run(inner, `cd repositorios/engine && ${PR}`, { cwd: outer.dir, env });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /dos/);
    state(inner, {});
    assert.equal(run(inner, `cd repositorios/engine && ${PR}`, { cwd: outer.dir, env }).code, 0);
  } finally { inner.done(); outer.done(); }
});
