/**
 * UC-15803 AC-02: scripts/listado-skills.mjs lee el anexo `skill_listing` del registro de una sesión y
 * cuenta las skills de SpecBox que llegan al modelo con su descripción. Registro y skills sintéticos.
 *
 * Ejecutar: node --test tests/scripts/listado-skills.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contar, entradas, skillsDe } from '../../scripts/listado-skills.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, 'scripts/listado-skills.mjs');

/** Una carpeta de skills con su frontmatter: [[carpeta, frontmatter]]. */
function carpetaDeSkills(skills) {
  const dir = mkdtempSync(join(tmpdir(), 'listado-skills-'));
  for (const [carpeta, fm] of skills) {
    mkdirSync(join(dir, carpeta));
    writeFileSync(join(dir, carpeta, 'SKILL.md'), `---\n${fm}\n---\n\n# /${carpeta}\n`);
  }
  return dir;
}

const listado = (content, extra = {}) =>
  JSON.stringify({ type: 'attachment', attachment: { type: 'skill_listing', content, skillCount: content.split('\n').length, isInitial: true, ...extra } });

const SKILLS = [
  ['audit', 'name: quality-audit\ndescription: Auditoría ISO 25010.'],
  ['fix', 'name: fix\ndescription: Arregla un bug pequeño.'],
  ['implement', 'name: autopilot-implement\ndescription: Autopilot.\ndisable-model-invocation: true'],
];

function conSkills(prueba) {
  const dir = carpetaDeSkills(SKILLS);
  try {
    return prueba(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('lee cada entrada del listado: carpeta, nombre y descripción', () => {
  assert.deepEqual(entradas('- audit (quality-audit): Auditoría\n  en dos líneas\n- fix\n- brag: Vídeos de lanzamiento'), [
    { clave: 'audit', nombre: 'quality-audit', descripcion: 'Auditoría en dos líneas' },
    { clave: 'fix', nombre: 'fix', descripcion: '' },
    { clave: 'brag', nombre: 'brag', descripcion: 'Vídeos de lanzamiento' },
  ]);
});

test('audit cuenta como quality-audit', () => {
  conSkills((dir) => {
    const r = contar(listado('- audit (quality-audit): Auditoría ISO 25010.\n- fix: Arregla un bug pequeño.'), skillsDe(dir));
    assert.equal(r.con_descripcion, 2);
    assert.equal(r.invocables, 2);
    assert.deepEqual(r.skills.find((s) => s.carpeta === 'audit'), { carpeta: 'audit', nombre: 'quality-audit', estado: 'con descripción', caracteres: 20 });
  });
});

test('una de terceros con el mismo nombre de carpeta no cuenta', () => {
  conSkills((dir) => {
    const r = contar(listado('- audit: Auditoría de otro paquete.\n- fix: Arregla un bug pequeño.'), skillsDe(dir));
    assert.equal(r.con_descripcion, 1);
    assert.equal(r.skills.find((s) => s.carpeta === 'audit').estado, 'no está');
  });
});

test('una descripción con tildes se mide en caracteres', () => {
  const descripcion = 'Revisión «rápida» del diseño';
  conSkills((dir) => {
    const r = contar(listado(`- audit (quality-audit): ${descripcion}\n- fix: Arregla.`), skillsDe(dir));
    const audit = r.skills.find((s) => s.carpeta === 'audit');
    assert.equal(audit.caracteres, 28);
    assert.ok(Buffer.byteLength(descripcion) > audit.caracteres, 'en bytes ocupa más');
    assert.equal(r.caracteres_specbox, 28 + 'Arregla.'.length);
  });
});

test('una skill sin descripción en el listado se dice con su nombre, y la oculta a propósito no cuenta', () => {
  conSkills((dir) => {
    const r = contar(listado('- audit (quality-audit): Auditoría.\n- fix'), skillsDe(dir));
    assert.equal(r.con_descripcion, 1);
    assert.equal(r.skills.find((s) => s.carpeta === 'fix').estado, 'sin descripción');
    assert.deepEqual(r.ocultas, ['implement']);
    assert.equal(r.invocables, 2);
  });
});

test('usa el último listado completo de la sesión', () => {
  conSkills((dir) => {
    const registro = [
      listado('- audit (quality-audit): Auditoría.\n- fix'),
      JSON.stringify({ type: 'user', message: { content: 'hola' } }),
      listado('- audit (quality-audit): Auditoría.\n- fix: Arregla.'),
      listado('- brag: nueva', { isInitial: false }),
    ].join('\n');
    assert.equal(contar(registro, skillsDe(dir)).con_descripcion, 2);
  });
});

test('la orden sale con 0 si todas llegan con descripción, 1 si falta alguna y 2 sin listado', () => {
  conSkills((dir) => {
    const lanzar = (texto) => {
      const f = join(dir, 'sesion.jsonl');
      writeFileSync(f, `${texto}\n`);
      return spawnSync(process.execPath, [script, '--transcript', f, '--skills', dir], { encoding: 'utf8' });
    };
    const bien = lanzar(listado('- audit (quality-audit): Auditoría.\n- fix: Arregla.'));
    assert.equal(bien.status, 0, bien.stderr);
    assert.match(bien.stdout, /2 de 2 skills de SpecBox llegan con su descripción/);
    assert.match(bien.stdout, /implement: oculta a propósito/);
    const mal = lanzar(listado('- audit (quality-audit): Auditoría.\n- fix'));
    assert.equal(mal.status, 1);
    assert.match(mal.stdout, /fix \(fix\): sin descripción/);
    assert.equal(lanzar(JSON.stringify({ type: 'user', message: { content: 'hola' } })).status, 2);
  });
});
