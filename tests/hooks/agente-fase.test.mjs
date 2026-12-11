/**
 * UC-15701 (US-157): el agente de fase de /implement.
 *
 * AC-02 · .claude/agents/specbox-fase.md solo tiene las herramientas de leer, editar, escribir y
 *         terminal (Read, Edit, Write, Bash, Grep, Glob), no carga el CLAUDE.md (`omitClaudeMd: true`),
 *         fija un máximo de 150 turnos (`maxTurns: 150`), hereda el modelo (sin `model`) y su cuerpo,
 *         corto, dice la regla «probar es del CI local».
 *
 * Los campos son los del frontmatter de un subagente de Claude Code (2.1.322: `omitClaudeMd` y
 * `maxTurns` están en su esquema). Un valor sin comillas con «: » rompe el YAML: Claude Code no
 * cargaría el agente, así que también se comprueba.
 *
 * Ejecutar: node --test tests/hooks/agente-fase.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const AGENT = join(repoRoot, '.claude', 'agents', 'specbox-fase.md');

/** {fields, body} del fichero: frontmatter de una línea por clave entre dos «---». */
function parse(text) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  assert.ok(m, 'el fichero empieza con un frontmatter entre dos líneas «---»');
  const fields = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    assert.ok(kv, `línea del frontmatter sin «clave: valor»: ${line}`);
    const raw = kv[2];
    const quoted = /^"(?:[^"\\]|\\.)*"$/.test(raw);
    assert.ok(quoted || !/: |#|^[\s>|&*!%@`'"[{]/.test(raw), `${kv[1]}: un valor sin comillas con «: », «#» o un signo de YAML al principio rompe el frontmatter`);
    fields[kv[1]] = quoted ? JSON.parse(raw) : raw;
  }
  return { fields, body: m[2] };
}

test('AC-02: el agente de fase solo tiene leer, editar, escribir y terminal, no carga el CLAUDE.md y para a los 150 turnos', () => {
  const { fields } = parse(readFileSync(AGENT, 'utf8'));
  assert.equal(fields.name, 'specbox-fase');
  assert.deepEqual(fields.tools.split(',').map((s) => s.trim()), ['Read', 'Edit', 'Write', 'Bash', 'Grep', 'Glob']);
  assert.equal(fields.omitClaudeMd, 'true');
  assert.equal(fields.maxTurns, '150');
  assert.ok(!('model' in fields), 'sin model: hereda el de la sesión');
  for (const key of ['disallowedTools', 'mcpServers', 'skills', 'permissionMode']) {
    assert.ok(!(key in fields), `${key}: la definición no amplía lo que puede hacer`);
  }
  assert.match(fields.description, /\/implement/);
  assert.match(fields.description, /lint/i);
});

test('AC-02: el cuerpo es corto y dice la regla «probar es del CI local» con lo que no se lanza', () => {
  const { body } = parse(readFileSync(AGENT, 'utf8'));
  const lines = body.split('\n').filter((l) => l.trim());
  assert.ok(lines.length <= 25, `cuerpo de ${lines.length} líneas (máximo 25)`);
  assert.match(body, /probar es del CI local/i);
  assert.match(body, /execution_context\.json/);
  assert.match(body, /phase_outputs\.jsonl/);
  for (const forbidden of [/CI local/, /mutaci[oó]n/i, /e2e/i, /aceptaci[oó]n/i, /mutadores/i, /sleep/]) {
    assert.match(body, forbidden, `el cuerpo nombra ${forbidden}`);
  }
  assert.match(body, /lint/i);
  assert.match(body, /compilaci[oó]n/i);
});
