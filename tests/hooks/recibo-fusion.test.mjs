/**
 * UC-17404 (US-174): qué cambios entre el commit del recibo y el de la PR piden otro recibo (`cambiosSinRecibo`, de
 * lib/examen.mjs). Lo que hace la guarda con ellos está en uc-17404-recibo.test.mjs.
 *
 * Ejecutar: node --test tests/hooks/recibo-fusion.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cambiosSinRecibo } from '../../.claude/hooks/lib/examen.mjs';

function git(dir, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=Ana', '-c', 'user.email=ana@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** Confirma `cambios` ({ruta: texto, o null para borrarla}) y devuelve el commit. */
function commit(dir, cambios) {
  for (const [rel, texto] of Object.entries(cambios)) {
    if (texto === null) rmSync(join(dir, rel));
    else {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), texto);
    }
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'cambio');
  return git(dir, 'rev-parse', 'HEAD');
}

/** Lo que pide otro recibo si en la rama de UC-701, después de firmar, se confirma `cambios`. */
function cambia(cambios, { base = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'recibo-fusion-'));
  try {
    git(dir, 'init', '-q', '-b', 'main');
    const commitBase = commit(dir, { 'README.md': 'v1\n', 'src/total.ts': 'v1\n', 'doc/guia.md': 'guía larga\n', ...base });
    git(dir, 'switch', '-qc', 'feature/UC-701-total');
    const desde = commit(dir, { 'src/total.ts': 'v2\n', 'tests/total.test.ts': 'total\n' });
    const hasta = commit(dir, cambios);
    return cambiosSinRecibo({ root: dir, ucId: 'UC-701', marcador: { uc_id: 'UC-701', feature: 'facturas' }, desde, hasta, commitBase });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('documentación y evidencias no piden otro recibo; el resto sale con su ruta tal cual', () => {
  assert.deepEqual(cambia({ 'CLAUDE.md': 'x\n', 'doc/diseño/señal.png': 'x\n', 'packages/web/CHANGELOG.md': 'x\n', '.quality/evidence/facturas/a b.json': '{}\n' }), []);
  const otros = ['.claude/skills/fix/SKILL.md', 'package-lock.json', 'packages/doc/señal y precio.ts', 'src/doc.md'];
  assert.deepEqual(cambia(Object.fromEntries(['doc/x.md', ...otros].map((ruta) => [ruta, 'x\n']))), otros);
});

test('borrar código cuenta, y mover un documento al código también', () => {
  assert.deepEqual(cambia({ 'src/total.ts': null }), ['src/total.ts']);
  assert.deepEqual(cambia({ 'doc/guia.md': null, 'src/guia.md': 'guía larga\n' }), ['src/guia.md']);
});

test('lo que está en la carpeta de los pasos es del examen, también un README y también si se borra', () => {
  const pasos = 'tests/acceptance/steps/README.md';
  assert.deepEqual(cambia({ [pasos]: 'cómo se escriben\n' }), [pasos]);
  assert.deepEqual(cambia({ [pasos]: null }, { base: { [pasos]: 'cómo se escriben\n' } }), [pasos]);
});

test('lo que el proyecto añade a su examen cuenta aunque sea un documento', () => {
  const base = { '.claude/settings.json': JSON.stringify({ exam: { globs: ['doc/api/*.yaml'] } }) };
  assert.deepEqual(cambia({ 'doc/api/v1.yaml': 'x\n', 'doc/api/guia.md': 'x\n' }, { base }), ['doc/api/v1.yaml']);
});
