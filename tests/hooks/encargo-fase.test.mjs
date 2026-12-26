/**
 * UC-15802 (US-158) AC-03: el encargo de una fase lleva sus ficheros y las funciones que toca, con su línea.
 *
 * .claude/skills/implement/scripts/encargo-fase.mjs <plan> <fase> lee la línea **Ficheros:** de la fase
 * (comas, comillas invertidas o lista debajo) y, en cada fichero que existe, busca dónde se definen las
 * funciones que la fase nombra entre comillas invertidas. Así el subagente lee la función y no el
 * fichero entero.
 *
 * Ejecutar: node --test tests/hooks/encargo-fase.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { skillText } from './lib/skill-text.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const SCRIPT = join(repoRoot, '.claude/skills/implement/scripts/encargo-fase.mjs');

/** Un proyecto de prueba con sus ficheros y su plan; devuelve la salida del script. */
function encargo(plan, fase, ficheros = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'encargo-fase-'));
  try {
    for (const [ruta, texto] of Object.entries(ficheros)) {
      mkdirSync(join(raiz, ruta, '..'), { recursive: true });
      writeFileSync(join(raiz, ruta), texto);
    }
    writeFileSync(join(raiz, 'plan.md'), plan);
    return execFileSync('node', [SCRIPT, 'plan.md', String(fase)], { cwd: raiz, encoding: 'utf8' });
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

const CODIGO = {
  'src/contexto.mjs': ['// contexto', 'import x from "y";', '', 'export function contextoDe(uc) {', '  return uc;', '}', '', 'export const pideProbar = (t) => t;', ''].join('\n'),
  'server/tools/a.py': ['"""Tools."""', '', 'async def start_algo(board_id):', '    return board_id', '', 'class Lector:', '    pass', ''].join('\n'),
  'cmd/main.go': ['package main', '', 'func (s *Srv) Arranca() error {', '\treturn nil', '}', ''].join('\n'),
  'app/Http/Precio.php': ['<?php', 'class Precio {', '    public function calculaTotal($l) {', '        return 0;', '    }', '}', ''].join('\n'),
};

const planCon = (ficheros, tareas = '') =>
  [
    '# Plan: prueba',
    '',
    '## Fases',
    '',
    '### Fase 1: Otra',
    '**Criterios:** UC-1 AC-01',
    '**Ficheros:** src/otra.mjs',
    '',
    '- [ ] Toca `otraCosa`.',
    '',
    '### Fase 2: La que se pide',
    '**Criterios:** UC-1 AC-02',
    ficheros,
    '',
    tareas,
    '',
    '### Fase 3: Después',
    '**Criterios:** UC-1 AC-03',
    '**Ficheros:** src/despues.mjs',
    '',
    '- [ ] Toca `despuesDe`.',
    '',
  ].join('\n');

const TAREAS = [
  '- [ ] `contextoDe` y `pideProbar()` pasan a devolver el fichero y la línea.',
  '- [ ] `start_algo` lee también el `Lector`; Go: `Arranca`; PHP: `calculaTotal()`.',
  '- [ ] Se usa con `def`, `function` y `true`, que no son funciones del plan.',
].join('\n');

const ESPERADA = [
  'src/contexto.mjs — contextoDe (línea 4)',
  'src/contexto.mjs — pideProbar (línea 8)',
  'server/tools/a.py — start_algo (línea 3)',
  'server/tools/a.py — Lector (línea 6)',
  'cmd/main.go — Arranca (línea 3)',
  'app/Http/Precio.php — calculaTotal (línea 3)',
  'src/nuevo.mjs (nuevo)',
  '',
].join('\n');

test('las tres formas de **Ficheros:** dan los mismos ficheros, un fichero nuevo va sin funciones y cada función sale con su línea', () => {
  const lista = ['src/contexto.mjs', 'server/tools/a.py', 'cmd/main.go', 'app/Http/Precio.php', 'src/nuevo.mjs (nuevo)'];
  const comas = `**Ficheros:** ${lista.join(', ')}`;
  const comillas = `**Ficheros:** ${lista.map((f) => `\`${f.replace(' (nuevo)', '')}\``).join(', ')}`;
  const enLista = ['**Ficheros:**', '', ...lista.map((f) => `- ${f}`)].join('\n');
  for (const forma of [comas, comillas, enLista]) {
    assert.equal(encargo(planCon(forma, TAREAS), 2, CODIGO), ESPERADA, forma);
  }
});

test('una función que no existe sale como no encontrada', () => {
  const salida = encargo(planCon('**Ficheros:** src/contexto.mjs', '- [ ] Cambia `contextoDe` y `noExisteAqui()`.'), 2, CODIGO);
  assert.equal(salida, ['src/contexto.mjs — contextoDe (línea 4)', 'noExisteAqui — no encontrada', ''].join('\n'));
});

test('un plan sin funciones da solo los ficheros', () => {
  const salida = encargo(planCon('**Ficheros:** src/contexto.mjs, src/nuevo.mjs', '- [ ] Ajusta los textos.'), 'Fase 2', CODIGO);
  assert.equal(salida, ['src/contexto.mjs', 'src/nuevo.mjs (nuevo)', ''].join('\n'));
});

test('una ruta con tildes y espacios se lista', () => {
  const ficheros = { 'doc/guías de uso/cómo empezar.md': '# Cómo empezar\n', 'src/señal.mjs': 'export function señalDe() {}\nexport function avisaYa() {}\n' };
  const salida = encargo(planCon('**Ficheros:** doc/guías de uso/cómo empezar.md, `src/señal.mjs`', '- [ ] Toca `avisaYa`.'), 2, ficheros);
  assert.equal(salida, ['doc/guías de uso/cómo empezar.md', 'src/señal.mjs — avisaYa (línea 2)', ''].join('\n'));
});

test('una fase que no existe o sin **Ficheros:** sale con 1 y lo dice', () => {
  for (const [plan, fase] of [[planCon('**Ficheros:** src/x.mjs'), 9], [planCon('**Criterios:** UC-1 AC-09'), 2]]) {
    const raiz = mkdtempSync(join(tmpdir(), 'encargo-fase-'));
    try {
      writeFileSync(join(raiz, 'plan.md'), plan);
      assert.throws(
        () => execFileSync('node', [SCRIPT, 'plan.md', String(fase)], { cwd: raiz, encoding: 'utf8', stdio: 'pipe' }),
        (e) => e.status === 1 && /Fase \d+/.test(String(e.stderr)),
      );
    } finally {
      rmSync(raiz, { recursive: true, force: true });
    }
  }
});

test('lanzado a través de un enlace a la carpeta de las skills escribe lo mismo', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'encargo-fase-'));
  try {
    writeFileSync(join(raiz, 'plan.md'), planCon('**Ficheros:** src/nuevo.mjs'));
    symlinkSync(join(repoRoot, '.claude/skills'), join(raiz, 'skills'), 'junction');
    const enlace = join(raiz, 'skills/implement/scripts/encargo-fase.mjs');
    assert.equal(execFileSync('node', [enlace, 'plan.md', '2'], { cwd: raiz, encoding: 'utf8' }), 'src/nuevo.mjs (nuevo)\n');
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('la plantilla del encargo de fase usa su salida y /plan pide nombrar las funciones entre comillas invertidas', () => {
  const implement = skillText('implement');
  assert.match(implement, /- Files to modify: \{salida de .*scripts\/encargo-fase\.mjs/);
  assert.equal((implement.match(/- Files to modify: \{list paths\}/g) ?? []).length, 0, 'ninguna plantilla se queda con la lista de rutas sola');
  const plan = skillText('plan').replace(/\s*\n[>\s]*/g, ' ');
  assert.match(plan, /nombra las funciones que toca entre comillas invertidas/);
});
