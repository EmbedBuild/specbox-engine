/**
 * UC-15701 (US-157): el agente de fase de /implement.
 *
 * AC-02 · .claude/agents/specbox-fase.md solo tiene las herramientas de leer, editar, escribir y
 *         terminal (Read, Edit, Write, Bash, Grep, Glob), no carga el CLAUDE.md (`omitClaudeMd: true`),
 *         fija un máximo de 150 turnos (`maxTurns: 150`), hereda el modelo (sin `model`) y su cuerpo,
 *         corto, dice la regla «probar es del CI local».
 *
 * AC-07 · /implement (Pasos 2.3, «Phase Task Template», 5.0 y 5.1) lanza cada fase con
 *         `subagent_type: "specbox-fase"` y un solo encargo, el del 5.0 (UC-15805, I-01), que pide solo
 *         lint, compilación y las pruebas de
 *         lo que toca (su encargo no dispara el control de lanzamiento), y las reglas globales dicen
 *         que mutación, e2e, aceptación y CI local son de la sesión principal, con el hook de cada parte.
 *
 * Paso 8.5.1d · .claude/agents/specbox-riesgo.md, el agente de la revisión por riesgo: solo lee
 *         (Read, Grep, Glob, Bash), sin el CLAUDE.md, 80 turnos y hereda el modelo.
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
import { pideProbar } from '../../.claude/hooks/lib/encargo-pruebas.mjs';
import { skillText } from './lib/skill-text.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const AGENT = join(repoRoot, '.claude', 'agents', 'specbox-fase.md');
const RIESGO = join(repoRoot, '.claude', 'agents', 'specbox-riesgo.md');
const SKILL = join(repoRoot, '.claude', 'skills', 'implement', 'SKILL.md');
const REGLAS = join(repoRoot, 'rules', 'GLOBAL_RULES.md');

/**
 * La sección que abre la línea que empieza por `titulo`, hasta el siguiente encabezado de su nivel o
 * superior (los «#» dentro de un bloque de código no cuentan).
 */
function seccion(texto, titulo) {
  const lineas = texto.split('\n');
  const inicio = lineas.findIndex((l) => l.startsWith(titulo));
  assert.ok(inicio >= 0, `no está la sección «${titulo}»`);
  const nivel = /^#+/.exec(lineas[inicio])[0].length;
  let enBloque = false;
  let fin = lineas.length;
  for (let i = inicio + 1; i < lineas.length; i += 1) {
    if (/^\s*```/.test(lineas[i])) enBloque = !enBloque;
    const h = !enBloque && /^(#+)\s/.exec(lineas[i]);
    if (h && h[1].length <= nivel) {
      fin = i;
      break;
    }
  }
  return lineas.slice(inicio, fin).join('\n');
}

/** El contenido de cada bloque de código («```») de un texto. */
const bloques = (texto) => [...texto.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]);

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

test('Paso 8.5.1d: el agente de la revisión por riesgo solo lee, no carga el CLAUDE.md y para a los 80 turnos', () => {
  const { fields, body } = parse(readFileSync(RIESGO, 'utf8'));
  assert.equal(fields.name, 'specbox-riesgo');
  assert.deepEqual(fields.tools.split(',').map((s) => s.trim()), ['Read', 'Grep', 'Glob', 'Bash']);
  assert.equal(fields.omitClaudeMd, 'true');
  assert.equal(fields.maxTurns, '80');
  assert.ok(!('model' in fields), 'sin model: hereda el de la sesión');
  for (const key of ['disallowedTools', 'mcpServers', 'skills', 'permissionMode']) {
    assert.ok(!(key in fields), `${key}: la definición no amplía lo que puede hacer`);
  }
  assert.match(fields.description, /8\.5\.1d/);
  const lines = body.split('\n').filter((l) => l.trim());
  assert.ok(lines.length <= 15, `cuerpo de ${lines.length} líneas (máximo 15)`);
  assert.match(body, /\.claude\/skills\/implement\/reference\/encargo-riesgo\.md/);
  assert.match(body, /solo lees/i);
  assert.match(body, /probar es del CI local/i);
  assert.match(body, /hallazgos/);
});

test('AC-07: la plantilla de fase de /implement lanza con el agente de fase y pide solo lint, compilación y las pruebas de lo que toca', () => {
  const skill = skillText('implement');
  assert.doesNotMatch(skill, /tests pass \(BLOQUEANTE\)|tests pass BLOCKING/, 'la regla vieja ya no está');
  for (const titulo of ['### 2.3 ', '### Phase Task Template', '### 5.0 ', '### 5.1 Para cada fase']) {
    assert.match(seccion(skill, titulo), /subagent_type: "specbox-fase"/, `${titulo}: lanza con el agente de fase`);
  }
  // Un solo encargo, el del 5.0 (UC-15805, I-01): «Phase Task Template» y 5.1 remiten a él.
  for (const titulo of ['### Phase Task Template', '### 5.1 Para cada fase']) {
    assert.equal(bloques(seccion(skill, titulo)).filter((b) => /RULES:/.test(b)).length, 0, `${titulo}: sin encargo propio`);
    assert.match(seccion(skill, titulo), /5\.0/, `${titulo}: remite al encargo del 5.0`);
  }
  for (const titulo of ['### 5.0 ']) {
    const plantillas = bloques(seccion(skill, titulo)).filter((b) => /RULES:/.test(b));
    assert.equal(plantillas.length, 1, `${titulo}: un encargo de fase`);
    const [plantilla] = plantillas;
    assert.match(plantilla, /lint(?: 0\/0\/0)?, compilación y las pruebas de lo que toca/, titulo);
    assert.match(plantilla, /El CI local, la mutación, las e2e y la aceptación son de la sesión principal \(Paso 7\.x\)/, titulo);
    assert.equal(pideProbar(plantilla), null, `${titulo}: el encargo no dispara subagent-launch-guard`);
  }
  // 2.3 lo dice en el protocolo, y la revisión por riesgo va con su agente.
  assert.match(seccion(skill, '### 2.3 '), /El CI local, la mutación, las e2e y la aceptación son de la sesión principal/);
  assert.match(seccion(skill, '### 8.5.1d '), /subagent_type: "specbox-riesgo"/);
});

test('AC-07: las reglas globales dicen que mutación, e2e, aceptación y CI local son de la sesión principal, y qué hook impone cada parte', () => {
  const reglas = readFileSync(REGLAS, 'utf8');
  const aislamiento = seccion(reglas, '## Aislamiento Estricto del Orquestador');
  const quien = seccion(aislamiento, '### Quién prueba qué');
  assert.match(quien, /lint, la compilación y las pruebas/);
  assert.match(quien, /El CI local, la mutación, las e2e y la aceptación son de la sesión principal/);
  assert.match(quien, /subagent_type: "specbox-fase"/);
  for (const [hook, medida] of [['subagent-launch-guard', 'subagent_launch'], ['subagent-guard', 'subagent_commands'], ['subagent-guard', 'subagent_budget'], ['subagent-start', null]]) {
    const fila = quien.split('\n').find((l) => l.startsWith('|') && l.includes(`\`${hook}\``) && (!medida || l.includes(`\`${medida}\``)));
    assert.ok(fila, `la tabla dice qué impone ${hook}${medida ? ` (${medida})` : ''}`);
  }
  assert.match(seccion(aislamiento, '### Prohibiciones del Orquestador'), /Lanzar el CI local, la mutación, las e2e y la aceptación \| SI \| Orquestador/);
  const recibos = seccion(reglas, '### El recibo de cada criterio es su prueba');
  assert.match(recibos, /la sesión principal, nunca un\s+subagente/);
  const gates = seccion(reglas, '### Gates entre fases de /implement');
  assert.doesNotMatch(gates, /Tests existentes pasan/);
  assert.match(gates, /Las pruebas de lo que toca la fase pasan/);
});
