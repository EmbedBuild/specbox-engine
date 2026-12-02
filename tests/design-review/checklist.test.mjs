/**
 * UC-13301 (US-133): la lista de comprobación de cada pantalla sale de su brief.
 *
 * - AC-02: la comprobación da error si una pregunta del brief queda sin punto, si un punto no dice de
 *   qué parte del brief sale o si la lista pasa de 20 puntos (y si la frase no está en el brief).
 * - AC-03: la lista completa lleva los puntos fijos de su plataforma sin escribirlos en el brief, y
 *   cada una de las reglas de verify.mjs (web) y de flutter-rules.mjs (Flutter) tiene su punto, que
 *   decide la medición y no el revisor.
 *
 * Ejecutar: node --test tests/design-review/checklist.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MAX_POINTS,
  briefInteractions,
  briefPieces,
  briefQuestions,
  checkChecklist,
  fixedPoints,
  fullChecklist,
  normalizeText,
  parseChecklist,
  parseSource,
} from '../../.claude/skills/design-review/scripts/checklist.mjs';
import { RULES } from '../../.claude/skills/design-review/scripts/verify.mjs';
import { FLUTTER_RULES } from '../../.claude/skills/design-review/scripts/flutter-rules.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, '.claude/skills/design-review/scripts/checklist.mjs');

// Brief con preguntas numeradas y en negrita, y piezas numeradas (como el de participantes).
const NUMBERED = `# Brief: Participantes (Operate)

## Producto y contexto

PaddockManager gestiona el campeonato. Las inscripciones y los pagos son de la federación.

## Quién la usa y para qué

El director técnico, varias veces al día. Tiene que responder en segundos a:

1. **¿Quién falta por verificar moto o equipo, y en qué box está?**
2. **¿Quién tiene algo que resolver en oficina antes de salir a pista?** Por ejemplo: licencia
   provisional.
3. **¿Cómo va cada categoría?** Verificados frente a pendientes.

## Pantalla a construir

1. **Cabecera** con la prueba y el buscador por piloto, dorsal o equipo.
2. **Lista de participantes**: hay 129, con búsqueda y filtro por categoría.
3. **Estados**: lista vacía, carga (skeleton) y un error inline.

## Datos reales de ejemplo

129 participantes, de los que 104 están verificados (81 %).

## Restricciones técnicas

- Tiene que funcionar a 1440 px y a 390 px sin scroll horizontal.
`;

const NUMBERED_LIST = `
## Lista de comprobación

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Se ve quién falta por verificar moto o equipo, con su box | «¿Quién falta por verificar moto o equipo, y en qué box está?» |
| C-02 | 2 | pregunta 2 | sí | Se ve quién tiene algo que resolver en oficina | «¿Quién tiene algo que resolver en oficina antes de salir a pista?» |
| C-03 | 2 | pregunta 3 | no | Cada categoría con verificados y pendientes | «Verificados frente a pendientes.» |
| C-04 | 1 | dato | sí | El total de 129 y los 104 verificados | «129 participantes, de los que 104 están verificados (81 %).» |
| C-05 | 6 | estado | no | Lista vacía, carga y error en su sitio | «lista vacía, carga (skeleton) y un error inline» |
| C-06 | 1 | pieza 1 | no | La cabecera con la prueba y el buscador | «Cabecera con la prueba y el buscador por piloto, dorsal o equipo» |
| C-07 | 7 | restricción | sí | Sin scroll horizontal a los dos anchos | «a 1440 px y a 390 px sin scroll horizontal» |
`;

// Brief con preguntas en viñetas y piezas en prosa (como los del panel y el portal).
const BULLETS = `# Brief: Actividad del equipo (SpecBox Cloud, modo Operate)

## Producto y contexto real

SpecBox Cloud es el panel web de SpecBox.

## Quién la usa y para qué

Quien coordina el equipo.

Preguntas que la pantalla tiene que contestar:

- ¿Qué ha pasado hoy y esta semana?
- ¿Quién hizo qué, y en qué caso de uso?

## Qué enseña la pantalla

Los recuentos del periodo y la lista de eventos agrupada por día.

## Lista de comprobación

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Lo de hoy y lo de la semana se ven sin buscar | «¿Qué ha pasado hoy y esta semana?» |
| C-02 | 2 | pregunta 2 | sí | Cada evento dice quién, qué y en qué caso de uso | «¿Quién hizo qué, y en qué caso de uso?» |
| C-03 | 1 | pieza | no | La lista va agrupada por día | «la lista de eventos agrupada por día» |
`;

const codes = (errors) => errors.map((e) => e.code).sort();

// UC-13404 · una sección «Interacciones» con su tabla.
const INTERACCIONES = (rows) => `
## Interacciones

| Interacción | Acción | Elemento |
|---|---|---|
${rows.join('\n')}
`;

test('UC-13404 AC-02: las interacciones del brief se leen y la lista lleva un punto por cada una', () => {
  const md = NUMBERED + INTERACCIONES(['| Abrir el filtro | clic | `button.filtro` |', '| Foco en el buscador | foco | `input[type="search"]` |']) + NUMBERED_LIST;
  assert.deepEqual(briefInteractions(md), [
    { id: 'I-01', nombre: 'Abrir el filtro', accion: 'clic', selector: 'button.filtro' },
    { id: 'I-02', nombre: 'Foco en el buscador', accion: 'foco', selector: 'input[type="search"]' },
  ]);
  assert.deepEqual(checkChecklist(md), [], 'la sección no estropea la lista');
  const lista = fullChecklist(md);
  const ids = lista.puntos.map((p) => p.id);
  assert.deepEqual(ids.filter((id) => id.startsWith('I-')), ['I-01', 'I-02']);
  const i01 = lista.puntos.find((p) => p.id === 'I-01');
  assert.equal(i01.decide, 'revisor');
  assert.equal(i01.criterio, 6);
  assert.deepEqual(i01.interaccion, { nombre: 'Abrir el filtro', accion: 'clic', selector: 'button.filtro' });
  assert.match(i01.texto, /Tras «Abrir el filtro»/);
  // Sin sección, ningún punto de interacción.
  assert.equal(fullChecklist(NUMBERED + NUMBERED_LIST).puntos.some((p) => p.id.startsWith('I-')), false);
});

test('UC-13404: la comprobación avisa de más de 3 interacciones, de una acción desconocida y de una sin elemento', () => {
  const md = NUMBERED + INTERACCIONES([
    '| Uno | clic | `a` |', '| Dos | doble clic | `b` |', '| Tres | foco | |', '| Cuatro | encima | `d` |',
  ]) + NUMBERED_LIST;
  assert.deepEqual(codes(checkChecklist(md)), ['bad_interaction_action', 'interaction_without_element', 'too_many_interactions']);
  assert.equal(fullChecklist(md).puntos.filter((p) => p.id.startsWith('I-')).length, 3, 'la lista se queda en 3');
});

// ── Lectura del brief ────────────────────────────────────────────────────

test('las preguntas del brief salen de «Quién la usa…», numeradas o con viñetas', () => {
  const numbered = briefQuestions(NUMBERED);
  assert.equal(numbered.length, 3);
  assert.equal(numbered[0].text, '¿Quién falta por verificar moto o equipo, y en qué box está?');
  assert.match(numbered[1].text, /^¿Quién tiene algo que resolver en oficina antes de salir a pista\?/);
  const bullets = briefQuestions(BULLETS);
  assert.deepEqual(bullets.map((q) => q.n), [1, 2]);
  assert.equal(bullets[1].text, '¿Quién hizo qué, y en qué caso de uso?');
});

test('las piezas numeradas cuentan; en prosa no hay número que comprobar', () => {
  assert.deepEqual(briefPieces(NUMBERED).map((p) => p.n), [1, 2, 3]);
  assert.deepEqual(briefPieces(BULLETS), []);
});

test('«Sale de» admite pregunta N, pieza N, pieza, dato, estado y restricción', () => {
  assert.deepEqual(parseSource('pregunta 2'), { kind: 'pregunta', n: 2 });
  assert.deepEqual(parseSource('Pieza 3'), { kind: 'pieza', n: 3 });
  assert.deepEqual(parseSource('restriccion'), { kind: 'restricción', n: null });
  for (const v of ['dato', 'estado', 'pieza']) assert.equal(parseSource(v).kind, v);
  for (const v of ['', '—', 'pregunta', 'diseño', 'la cabecera']) assert.equal(parseSource(v), null, v);
});

test('cada punto registra su criterio, de dónde sale, si es esencial y la frase sin comillas', () => {
  const { present, points } = parseChecklist(NUMBERED + NUMBERED_LIST);
  assert.equal(present, true);
  assert.equal(points.length, 7);
  assert.deepEqual(
    { id: points[0].id, criterio: points[0].criterio, source: points[0].source, esencial: points[0].esencial },
    { id: 'C-01', criterio: 2, source: { kind: 'pregunta', n: 1 }, esencial: true },
  );
  assert.equal(points[2].esencial, false);
  assert.equal(points[0].frase, '¿Quién falta por verificar moto o equipo, y en qué box está?');
  assert.equal(normalizeText('«a  **b**»\n c'), '"a b" c');
});

// ── AC-02: la comprobación ───────────────────────────────────────────────

test('AC-02: un brief con preguntas numeradas y otro con viñetas pasan', () => {
  assert.deepEqual(checkChecklist(NUMBERED + NUMBERED_LIST), []);
  assert.deepEqual(checkChecklist(BULLETS), []);
});

test('AC-02: sin la sección, la lista falta', () => {
  assert.deepEqual(codes(checkChecklist(NUMBERED)), ['missing_checklist']);
});

test('AC-02: un brief sin preguntas en «Quién la usa…» da error: no hay contra qué comprobar la lista', () => {
  const md = BULLETS.replace('## Quién la usa y para qué', '## Para quién es')
    .replace(/\| C-0[12] \| 2 \| pregunta \d \|/g, (m) => m.replace(/pregunta \d/, 'dato'));
  assert.deepEqual(codes(checkChecklist(md)), ['no_questions']);
});

test('AC-02: una pregunta del brief sin ningún punto da error', () => {
  const md = NUMBERED + NUMBERED_LIST.replace(/\| C-03 \|[^\n]*\n/, '')
    .replace(/C-04/g, 'C-03').replace(/C-05/g, 'C-04').replace(/C-06/g, 'C-05').replace(/C-07/g, 'C-06');
  const errors = checkChecklist(md);
  assert.deepEqual(codes(errors), ['question_without_point']);
  assert.match(errors[0].message, /pregunta 3/);
});

test('AC-02: un punto que no dice de qué parte del brief sale da error', () => {
  for (const bad of ['', '—', 'la cabecera']) {
    const md = NUMBERED + NUMBERED_LIST.replace('| C-06 | 1 | pieza 1 |', `| C-06 | 1 | ${bad} |`);
    const errors = checkChecklist(md);
    assert.deepEqual(codes(errors), ['point_without_source'], `«${bad}»`);
    assert.equal(errors[0].point, 'C-06');
  }
});

test('AC-02: más de 20 puntos da error', () => {
  const rows = Array.from({ length: MAX_POINTS + 1 }, (_, i) =>
    `| C-${String(i + 1).padStart(2, '0')} | 2 | pregunta ${(i % 2) + 1} | no | Punto ${i + 1} | «¿Qué ha pasado hoy y esta semana?» |`);
  const md = BULLETS.replace(/\| C-01[\s\S]*$/, `${rows.join('\n')}\n`);
  assert.deepEqual(codes(checkChecklist(md)), ['too_many_points']);
  const twenty = BULLETS.replace(/\| C-01[\s\S]*$/, `${rows.slice(0, MAX_POINTS).join('\n')}\n`);
  assert.deepEqual(checkChecklist(twenty), []);
});

test('AC-02: una frase que no está en el brief (inventada) da error', () => {
  const md = BULLETS.replace('«la lista de eventos agrupada por día»', '«la lista de eventos agrupada por semana»');
  assert.deepEqual(codes(checkChecklist(md)), ['phrase_not_in_brief']);
  // La frase no vale si solo está en la propia lista.
  const self = BULLETS.replace('Los recuentos del periodo y la lista de eventos agrupada por día.', 'Los recuentos del periodo.');
  assert.deepEqual(codes(checkChecklist(self)), ['phrase_not_in_brief']);
});

test('AC-02: numeración, criterio, esencial y pregunta que no existe', () => {
  const md = BULLETS
    .replace('| C-02 | 2 | pregunta 2 | sí |', '| C-04 | 9 | pregunta 5 | quizá |');
  assert.deepEqual(codes(checkChecklist(md)), ['bad_criterion', 'bad_essential', 'bad_numbering', 'question_without_point', 'unknown_question']);
  const piece = NUMBERED + NUMBERED_LIST.replace('| C-06 | 1 | pieza 1 |', '| C-06 | 1 | pieza 7 |');
  assert.deepEqual(codes(checkChecklist(piece)), ['unknown_piece']);
});

// ── AC-03: los puntos fijos ──────────────────────────────────────────────

test('AC-03: cada regla de verify.mjs tiene un punto fijo web, y ninguno nombra una regla que no existe', () => {
  const web = fixedPoints('web');
  const ruled = web.filter((p) => p.regla);
  assert.deepEqual(ruled.map((p) => p.regla).sort(), [...RULES].sort());
  assert.equal(ruled.length, 12);
  for (const p of ruled) assert.equal(p.decide, 'medicion', p.id);
  for (const p of web.filter((x) => !x.regla)) assert.equal(p.decide, 'revisor', p.id);
});

test('UC-13403 AC-02: la lista de una pantalla web incluye la accesibilidad como punto medido (F-21)', () => {
  const f21 = fixedPoints('web').find((p) => p.regla === 'accesibilidad');
  assert.ok(f21, 'falta el punto de accesibilidad');
  assert.equal(f21.id, 'F-21');
  assert.equal(f21.decide, 'medicion');
  assert.equal(f21.criterio, 6, 'criterio de tarea: un fallo grave mueve el veredicto');
  assert.equal(fixedPoints('flutter').some((p) => p.regla === 'accesibilidad'), false);
});

test('AC-03: cada regla de flutter-rules.mjs tiene un punto fijo Flutter', () => {
  const flutter = fixedPoints('flutter');
  assert.deepEqual(flutter.filter((p) => p.regla).map((p) => p.regla).sort(), [...FLUTTER_RULES].sort());
  // El foco con teclado es de la web.
  assert.equal(flutter.some((p) => /foco/i.test(p.texto)), false);
});

test('AC-03: desbordamiento, contraste, área de pulsación y texto degradado los decide la medición', () => {
  const byRule = Object.fromEntries(fixedPoints('web').filter((p) => p.regla).map((p) => [p.regla, p]));
  for (const r of ['desbordamiento', 'contraste', 'area-pulsacion', 'texto-degradado']) {
    assert.equal(byRule[r].decide, 'medicion', r);
  }
});

test('AC-03: los puntos fijos se añaden a la lista completa sin escribirlos en el brief', () => {
  const md = NUMBERED + NUMBERED_LIST;
  assert.equal(parseChecklist(md).points.some((p) => p.id.startsWith('F-')), false);
  const web = fullChecklist(md, 'web');
  const ids = web.puntos.map((p) => p.id);
  assert.deepEqual(ids.slice(0, 7), ['C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-07']);
  assert.equal(ids.length, 7 + fixedPoints('web').length);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  const flutter = fullChecklist(md, 'flutter');
  assert.equal(flutter.puntos.length, 7 + fixedPoints('flutter').length);
  // Los ids de los fijos son estables y del rango F-NN.
  for (const p of web.puntos.filter((x) => x.fijo)) assert.match(p.id, /^F-\d{2}$/);
});

test('AC-03: el punto fijo de que todo sale del brief es esencial', () => {
  const p = fixedPoints('web').find((x) => x.criterio === 1 && !x.regla);
  assert.ok(p);
  assert.equal(p.esencial, true);
});

test('una rúbrica sin la tabla de puntos fijos o una plataforma desconocida dan error', () => {
  assert.throws(() => fixedPoints('web', '# Rúbrica\n'), /Puntos fijos/);
  assert.throws(() => fixedPoints('ios'), /Plataforma desconocida/);
});

// ── Orden ────────────────────────────────────────────────────────────────

test('check sale con 0 si la lista pasa y con 1 si no; list da la lista completa', () => {
  const dir = mkdtempSync(join(tmpdir(), 'checklist-'));
  try {
    const ok = join(dir, 'ok.md');
    const bad = join(dir, 'bad.md');
    writeFileSync(ok, BULLETS);
    writeFileSync(bad, NUMBERED);
    let r = spawnSync(process.execPath, [script, 'check', ok], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /La lista pasa: 3 puntos del brief/);
    r = spawnSync(process.execPath, [script, 'check', bad, '--platform', 'flutter'], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Lista de comprobación/);
    r = spawnSync(process.execPath, [script, 'list', ok, '--platform', 'web'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const json = JSON.parse(r.stdout);
    assert.equal(json.platform, 'web');
    assert.equal(json.puntos.length, 3 + fixedPoints('web').length);
    assert.deepEqual(json.errores, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el ejemplo de la plantilla del brief pasa la comprobación', () => {
  const template = readFileSync(join(repoRoot, '.claude/skills/design-review/reference/brief.md'), 'utf8');
  const m = /## Ejemplo completo[^\n]*\n([\s\S]*?)(?:\n## |$)/.exec(template);
  assert.ok(m, 'brief.md tiene un ejemplo completo');
  const example = m[1].split('\n').filter((l) => l.startsWith('>')).map((l) => l.replace(/^> ?/, '')).join('\n');
  assert.equal(parseChecklist(example).points.length, 7);
  assert.deepEqual(checkChecklist(example), []);
  // La plantilla nombra la sección y sus seis columnas.
  assert.match(template, /## Lista de comprobación\n\| Punto \| Criterio \| Sale de \| Esencial \| Qué se comprueba \| Frase del brief \|/);
});
