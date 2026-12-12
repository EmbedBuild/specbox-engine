/**
 * UC-15804 (US-158): el CLAUDE.md del engine cabe en su contexto.
 *
 * Claude Code carga el CLAUDE.md entero al empezar, y también cuando otra sesión lee un fichero del
 * clon (el manager lee repositorios/specbox-engine). Por eso el CLAUDE.md tiene menos de 200 líneas,
 * enlaza las guías de doc/guides/engine/ a las que pasa el resto, y cada regla de .claude/rules lleva
 * `paths:` para cargar solo con los ficheros de su tema. Los límites y su fuente están en
 * .quality/claude-code-limits.json.
 *
 * Ejecutar: node --test tests/docs/claude-md-tamano.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateTokens } from '../../.claude/hooks/lib/token-counter.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const limites = JSON.parse(readFileSync(join(repoRoot, '.quality/claude-code-limits.json'), 'utf8'));
const MAX_LINEAS = limites.claude_md.max_lineas;
const leer = (rel) => readFileSync(join(repoRoot, rel), 'utf8');

/** Líneas de un texto, sin contar el salto final. */
export function lineas(texto) {
  if (!texto) return 0;
  return texto.replace(/\n$/, '').split('\n').length;
}

/** Cabe si tiene menos líneas que el máximo: con el máximo justo, ya no. */
export function cabe(texto, max = MAX_LINEAS) {
  return lineas(texto) < max;
}

const texto = (n) => Array.from({ length: n }, (_, i) => `línea ${i + 1}`).join('\n') + '\n';

test('200 líneas fallan y 199 pasan', () => {
  assert.equal(MAX_LINEAS, 200);
  assert.equal(lineas(texto(199)), 199);
  assert.equal(cabe(texto(199)), true);
  assert.equal(cabe(texto(200)), false);
  assert.equal(cabe(texto(201)), false);
  // Sin salto final cuenta lo mismo.
  assert.equal(cabe(texto(200).trimEnd()), false);
});

test('el CLAUDE.md del engine tiene menos de 200 líneas', () => {
  const n = lineas(leer('CLAUDE.md'));
  assert.ok(n < MAX_LINEAS, `CLAUDE.md tiene ${n} líneas; el máximo es ${MAX_LINEAS - 1}. Lleva el detalle a doc/guides/engine/ o a una regla de .claude/rules con paths.`);
});

const guias = existsSync(join(repoRoot, 'doc/guides/engine'))
  ? readdirSync(join(repoRoot, 'doc/guides/engine')).filter((f) => f.endsWith('.md')).sort()
  : [];

test('el CLAUDE.md enlaza las guías a las que pasa el resto', () => {
  for (const g of ['inventario.md', 'topologia.md', 'versiones.md']) assert.ok(guias.includes(g), `falta doc/guides/engine/${g}`);
  const claude = leer('CLAUDE.md');
  for (const g of guias) assert.ok(claude.includes(`](doc/guides/engine/${g})`), `CLAUDE.md no enlaza doc/guides/engine/${g}`);
});

const reglas = existsSync(join(repoRoot, '.claude/rules'))
  ? readdirSync(join(repoRoot, '.claude/rules')).filter((f) => f.endsWith('.md')).sort()
  : [];

test('cada regla de .claude/rules carga solo con los ficheros de su tema', () => {
  assert.ok(reglas.length > 0, 'no hay reglas en .claude/rules');
  for (const r of reglas) {
    const cabecera = leer(`.claude/rules/${r}`).match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(cabecera, `${r}: sin cabecera YAML`);
    assert.match(cabecera[1], /^paths:\s*\n(\s+- "[^"]+"\n?)+/m, `${r}: sin «paths:» (sin él carga siempre, al empezar)`);
  }
});

test('el CLAUDE.md y todas las reglas juntas caben en el presupuesto de la memoria anidada', () => {
  const partes = [['CLAUDE.md', estimateTokens(leer('CLAUDE.md'))]].concat(
    reglas.map((r) => [`.claude/rules/${r}`, estimateTokens(leer(`.claude/rules/${r}`))]),
  );
  const total = partes.reduce((s, [, t]) => s + t, 0);
  const presupuesto = limites.memoria_anidada.presupuesto_estimado;
  assert.ok(total < presupuesto, `${total} tokens estimados (${partes.map(([p, t]) => `${p} ${t}`).join(', ')}); el presupuesto es ${presupuesto}`);
});
