/**
 * UC-13003 (US-130) · la regla para dejar bloquear al veredicto de diseño, y el aviso por defecto.
 * Cada prueba cita su contrato (.quality/evidence/UC-13003/acceptance/contract.json).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const guide = readFileSync(join(repoRoot, '.claude/skills/design-review/reference/verify.md'), 'utf8');
const section = guide.slice(guide.indexOf('## 5. Cuándo puede bloquear el veredicto'));

// contract: AC-02.pre1 AC-02.post1 AC-02.post2
test('AC-02 · la guía incluye la regla para pasar a bloqueo, medida con el conjunto dorado', () => {
  assert.ok(section.startsWith('## 5.'), 'la guía no tiene la sección de la regla');
  assert.match(section, /Falsas alarmas: pantallas limpias con un veredicto distinto de «Approve» \| \*\*10 % o menos\*\*/);
  // UC-13303: cuenta la detección de la verificación entera (decisión de Jesús, 2026-11-30).
  assert.match(section, /Detección: defectos inyectados que la verificación entera señala \| \*\*80 % o más\*\*/);
  assert.match(section, /su veredicto, el que calcula `verdict\.mjs`, no es «Approve»/);
  assert.match(section, /conjunto dorado del engine \(`doc\/research\/design-review-benchmark\/golden\/`/);
  assert.match(section, /golden\.mjs measure/);
});

/** Un repositorio con una verificación «Block» en la rama, y los ajustes que se le den. */
function repo(settings) {
  const dir = mkdtempSync(join(tmpdir(), 'regla-bloqueo-'));
  const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  const write = (rel, content) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), content);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  write('README.md', 'x\n');
  git('add', '-A');
  git('commit', '-qm', 'base');
  git('checkout', '-qb', 'feature/UC-1');
  write('doc/design/pedidos/listado.verify.md', '# Verificación: listado\n\n**Veredicto: Block · Total: 18/40**\n\n## Tres problemas prioritarios\n1. Desborda a 390 px.\n');
  git('add', '-A');
  git('commit', '-qm', 'verify');
  if (settings) write('.claude/settings.local.json', JSON.stringify(settings));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

const gate = (r) => spawnSync(process.execPath, [join(repoRoot, '.claude/hooks/design-review-gate.mjs')], {
  cwd: r.dir, input: JSON.stringify({ tool_name: 'mcp__SpecBox-MCP__move_uc', tool_input: { uc_id: 'UC-1', target: 'review' }, cwd: r.dir }), encoding: 'utf8',
});

// contract: AC-03.pre1 AC-03.post1 AC-03.post2 AC-03.post3
test('AC-03 · sin ajuste del proyecto, un «Block» no detiene nada; la plantilla no lo pone en bloqueo y la guía lo explica', () => {
  const plain = repo(null);
  try {
    assert.equal(gate(plain).status, 0, 'sin ajuste, el veredicto no debería bloquear');
  } finally {
    plain.done();
  }
  // Solo un ajuste explícito del proyecto lo convierte en bloqueo.
  const blocking = repo({ specbox: { design_review: { mode: 'block' } } });
  try {
    assert.equal(gate(blocking).status, 2);
  } finally {
    blocking.done();
  }
  const template = readFileSync(join(repoRoot, 'templates/settings.json.template'), 'utf8');
  assert.doesNotMatch(template, /"design_review"\s*:\s*\{[^}]*"mode"\s*:\s*"block"/, 'la plantilla de los proyectos pone el veredicto en bloqueo');
  assert.match(section, /con `specbox\.design_review\.mode` en `warn`, el valor por\s+defecto/);
  assert.match(section, /\*\*no se pasa a bloqueo sin una medición del revisor que cumpla esta regla\*\*/);
  const skill = readFileSync(join(repoRoot, '.claude/skills/design-review/SKILL.md'), 'utf8');
  // UC-14903: sin revisor, lo que para en «block» es un «Block» medido; la regla del revisor queda como historia.
  assert.match(skill, /si\s+un «Block» medido solo avisa \(`warn`, por defecto\) o para el paso a revisión \(`block`\)/);
  assert.match(section, /Desde la 6\.53\.0 \(UC-14903\)\*\* el veredicto sale solo de lo medido/);
});

// contract: AC-04.pre1 AC-04.post1
test('AC-04 · la guía dice que la medición se repite al cambiar el modelo del revisor, la rúbrica o el encargo', () => {
  const repeat = section.slice(section.indexOf('**Cuándo se repite la medición.**'));
  assert.ok(repeat.length > 0, 'falta el apartado de cuándo se repite');
  for (const what of ['**el modelo del revisor**', '**la rúbrica**', '**el encargo que recibe**']) assert.ok(repeat.includes(what), `no nombra ${what}`);
  assert.match(repeat, /\(reviewer-brief\.md\)/);
});
