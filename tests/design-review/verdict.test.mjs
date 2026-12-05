/**
 * UC-13302 (US-133): el revisor comprueba cada punto con su zona y el veredicto sale de la lista.
 *
 * - AC-01: cada punto queda «cumple», «no cumple» o «no aplica», con su ancho y su zona (o el motivo).
 * - AC-02: un «no cumple» sin zona, con zona fuera de la captura o con un elemento que no está en el
 *   código queda «sin justificar» y no cambia el veredicto.
 * - AC-03: Block si no cumple un punto esencial, Needs changes si no cumple otro de tarea o hay un
 *   hallazgo de las reglas sin justificar por el brief, Approve si no; el veredicto del revisor no cuenta.
 * - AC-04: nota de 0 a 5 por criterio, tarea y estética sobre 20; la estética no mueve el veredicto.
 * - AC-05: las observaciones no cambian ni el veredicto ni las notas.
 *
 * Ejecutar: node --test tests/design-review/verdict.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fullChecklist } from '../../.claude/skills/design-review/scripts/checklist.mjs';
import {
  computeMeasuredVerdict,
  computeVerdict,
  normResult,
  parseChecklistReview,
  parseZone,
} from '../../.claude/skills/design-review/scripts/verdict.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, '.claude/skills/design-review/scripts/verdict.mjs');
const dir = join(repoRoot, 'tests/design-review/fixtures/verdict');
const BRIEF = readFileSync(join(dir, 'brief.md'), 'utf8');
const VERIFY = JSON.parse(readFileSync(join(dir, 'verify.json'), 'utf8'));
const CODE = readFileSync(join(dir, 'pantalla.html'), 'utf8');
const LISTA = fullChecklist(BRIEF, 'web');

/** Una revisión con todos los puntos de la lista en «cumple» y una zona válida, salvo los que se cambian. */
function review(over = {}, { observaciones = [], extra = '' } = {}) {
  const rows = LISTA.puntos.map((p) => {
    const row = { resultado: 'cumple', ancho: '1440', zona: '40,120,600,300', porque: 'Se ve en la captura.', ...(over[p.id] || {}) };
    return over[p.id] === null ? null : `| ${p.id} | ${row.resultado} | ${row.ancho} | ${row.zona} | ${row.porque} |`;
  }).filter(Boolean);
  return [
    '# Revisión',
    extra,
    '## Lista de comprobación',
    '| Punto | Resultado | Ancho | Zona | Por qué |',
    '|---|---|---|---|---|',
    ...rows,
    '## Observaciones',
    ...observaciones.map((o) => `- ${o}`),
    '## Tres problemas prioritarios',
    '1. Ninguno grave.',
  ].join('\n');
}

const verdictOf = (md, verify = VERIFY) => computeVerdict({ lista: LISTA, revision: md, verify, codigo: CODE, brief: BRIEF });
const point = (r, id) => r.puntos.find((p) => p.id === id);

// UC-13403 AC-02 · los fallos graves de accesibilidad son un punto medido; sin medir, no aplica.
test('UC-13403 AC-02: F-21 falla con un hallazgo de accesibilidad y no aplica si no se midió', () => {
  const medido = {
    ...VERIFY,
    accesibilidad: { medida: true, herramienta: 'axe-core 4.13.0', anchos: [1440, 390], fallos: [] },
    hallazgos: [...VERIFY.hallazgos, { regla: 'accesibilidad', selector: 'img.foto', detalle: 'image-alt (critical): Images must have alternative text', ancho: 1440 }],
  };
  const r = verdictOf(review(), medido);
  assert.equal(point(r, 'F-21').estado, 'no cumple');
  assert.equal(point(r, 'F-21').zona.valor, 'img.foto');
  assert.notEqual(r.veredicto, 'Approve');
  const limpio = verdictOf(review(), { ...VERIFY, accesibilidad: { medida: true, herramienta: 'axe-core 4.13.0', anchos: [1440, 390], fallos: [] } });
  assert.equal(point(limpio, 'F-21').estado, 'cumple');
  for (const sinMedir of [VERIFY, { ...VERIFY, accesibilidad: { medida: false, motivo: 'accesibilidad sin medir' } }]) {
    const s = verdictOf(review(), sinMedir);
    assert.equal(point(s, 'F-21').estado, 'no aplica');
    assert.equal(point(s, 'F-21').motivo, 'accesibilidad sin medir');
  }
});

// UC-13402 AC-03 · el peor caso y el zoom son avisos: con ellos el veredicto calculado es el mismo.
test('UC-13402 AC-03: el veredicto calculado queda igual con el peor caso y el zoom en el informe', () => {
  const desborda = { desbordamiento: true, scrollWidth: 700, viewport: 320, sobresalen: [{ selector: 'ul.fila > li', right: 700 }], texto_cortado: [{ selector: 'span.etiqueta', texto: 'Reforma' }] };
  const conAvisos = {
    ...VERIFY,
    peor_caso: { anchos: [1440, 320], textos: { 1440: { tocados: 9, ...desborda }, 320: { tocados: 9, ...desborda } }, listas: { 320: { tocados: 1, ...desborda } } },
    zoom: { porcentaje: 200, ancho: 1440, ...desborda },
  };
  for (const md of [review(), review({ 'C-02': { resultado: 'no cumple', zona: '`.evento-fila`' } })]) {
    assert.deepEqual(verdictOf(md, conAvisos), verdictOf(md, VERIFY));
  }
});

// ── AC-01 ────────────────────────────────────────────────────────────────

test('AC-01: cada punto se lee con su resultado, su ancho, su zona y su motivo', () => {
  const md = review({
    'C-02': { resultado: 'no cumple', ancho: '390', zona: '`.evento-fila`', porque: 'No dice el caso de uso.' },
    'F-16': { resultado: 'no aplica', ancho: '—', zona: '—', porque: 'La pantalla no tiene controles de teclado.' },
  });
  const r = parseChecklistReview(md);
  assert.equal(Object.keys(r.puntos).length, LISTA.puntos.length);
  assert.deepEqual(r.puntos['C-01'], { resultado: 'cumple', resultado_escrito: 'cumple', ancho: 1440, zona: { tipo: 'rect', x: 40, y: 120, w: 600, h: 300 }, porque: 'Se ve en la captura.' });
  assert.deepEqual(r.puntos['C-02'].zona, { tipo: 'selector', valor: '.evento-fila' });
  assert.equal(r.puntos['C-02'].ancho, 390);
  assert.equal(r.puntos['F-16'].resultado, 'no aplica');
  assert.equal(r.puntos['F-16'].porque, 'La pantalla no tiene controles de teclado.');
});

test('AC-01: los tres resultados y las dos formas de zona', () => {
  assert.equal(normResult('Cumple'), 'cumple');
  assert.equal(normResult('**No cumple**'), 'no cumple');
  assert.equal(normResult('No aplica'), 'no aplica');
  assert.equal(normResult('quizá'), null);
  assert.deepEqual(parseZone('10, 20, 300, 40'), { tipo: 'rect', x: 10, y: 20, w: 300, h: 40 });
  assert.deepEqual(parseZone('`#actividad .eventos-dia`'), { tipo: 'selector', valor: '#actividad .eventos-dia' });
  assert.equal(parseZone('la lista'), null);
  assert.equal(parseZone('—'), null);
});

test('AC-01: «no aplica» sin motivo queda sin justificar; un «cumple» sin zona cuenta pero el informe lo dice', () => {
  const r = verdictOf(review({ 'F-16': { resultado: 'no aplica', ancho: '—', zona: '—', porque: '' }, 'C-03': { zona: '—' } }));
  assert.equal(point(r, 'F-16').estado, 'sin justificar');
  assert.deepEqual(r.sin_justificar, ['F-16']);
  assert.equal(point(r, 'C-03').estado, 'cumple');
  assert.deepEqual(r.cumple_sin_zona, ['C-03']);
  assert.equal(r.veredicto, 'Approve');
});

// ── AC-02 ────────────────────────────────────────────────────────────────

test('AC-02: un «no cumple» sin zona, fuera de la captura o con un elemento que no está en el código no cuenta', () => {
  const cases = {
    'sin zona': { resultado: 'no cumple', zona: '—' },
    'fuera de lo ancho': { resultado: 'no cumple', ancho: '390', zona: '200,100,300,40' },
    'fuera de lo alto': { resultado: 'no cumple', ancho: '1440', zona: '40,1990,300,40' },
    'ancho que no se midió': { resultado: 'no cumple', ancho: '820', zona: '40,100,300,40' },
    'selector que no está': { resultado: 'no cumple', zona: '`.tarjeta-resumen`' },
  };
  for (const [name, row] of Object.entries(cases)) {
    const r = verdictOf(review({ 'C-03': row }));
    assert.equal(point(r, 'C-03').estado, 'sin justificar', name);
    assert.deepEqual(r.sin_justificar, ['C-03'], name);
    assert.deepEqual(r.fallan, [], name);
    assert.equal(r.veredicto, 'Approve', `${name}: no cambia el veredicto`);
  }
});

test('AC-02: con una zona válida (rectángulo dentro o selector del código) el «no cumple» cuenta', () => {
  for (const row of [{ ancho: '390', zona: '0,4900,390,300' }, { zona: '`#actividad .eventos-dia`' }, { zona: '`ol li`' }]) {
    const r = verdictOf(review({ 'C-03': { resultado: 'no cumple', ...row } }));
    assert.equal(point(r, 'C-03').estado, 'no cumple', JSON.stringify(row));
    assert.equal(r.veredicto, 'Needs changes');
  }
});

// ── AC-03 ────────────────────────────────────────────────────────────────

test('AC-03: todo cumple → Approve', () => {
  const r = verdictOf(review());
  assert.equal(r.veredicto, 'Approve');
  assert.deepEqual([r.fallan, r.sin_justificar, r.sin_revisar], [[], [], []]);
});

test('AC-03: un punto esencial que no cumple → Block', () => {
  const r = verdictOf(review({ 'C-01': { resultado: 'no cumple', zona: '`.recuentos-periodo`' } }));
  assert.equal(r.veredicto, 'Block');
  assert.deepEqual(r.fallan, ['C-01']);
  // El punto fijo esencial (todo sale del brief) también bloquea.
  const f15 = verdictOf(review({ 'F-15': { resultado: 'no cumple', zona: '`.evento-fila`' } }));
  assert.equal(f15.veredicto, 'Block');
});

test('AC-03: un punto de tarea que no es esencial y no cumple → Needs changes', () => {
  assert.equal(verdictOf(review({ 'C-03': { resultado: 'no cumple', zona: '`.eventos-dia`' } })).veredicto, 'Needs changes');
  // F-17 (alineación, criterio 2) es de tarea; F-18 (texto cortado, criterio 7) también.
  assert.equal(verdictOf(review({ 'F-17': { resultado: 'no cumple', zona: '`.eventos-dia`' } })).veredicto, 'Needs changes');
});

// Evaluador de UC-13404: el punto de una interacción (I-NN) se lee de la revisión y cuenta.
test('UC-13404 AC-02: el punto de una interacción se lee y su «no cumple» cuenta en el veredicto', () => {
  const brief = `${BRIEF}\n## Interacciones\n\n| Interacción | Acción | Elemento |\n|---|---|---|\n| Abrir el menú | clic | \`button.abrir\` |\n`;
  const lista = fullChecklist(brief, 'web');
  assert.ok(lista.puntos.some((p) => p.id === 'I-01'));
  const md = (res) => [
    '## Lista de comprobación', '| Punto | Resultado | Ancho | Zona | Por qué |', '|---|---|---|---|---|',
    ...lista.puntos.map((p) => `| ${p.id} | ${p.id === 'I-01' ? res : 'cumple'} | 1440 | 40,120,600,300 | Se ve en la captura tras el clic. |`),
  ].join('\n');
  const mal = computeVerdict({ lista, revision: md('no cumple'), verify: VERIFY, codigo: CODE, brief });
  assert.deepEqual(mal.fallan, ['I-01']);
  assert.equal(mal.veredicto, 'Needs changes');
  const bien = computeVerdict({ lista, revision: md('cumple'), verify: VERIFY, codigo: CODE, brief });
  assert.deepEqual([bien.veredicto, bien.sin_revisar], ['Approve', []]);
});

test('AC-03: un punto esencial sin revisar → sin veredicto', () => {
  const r = verdictOf(review({ 'C-02': null }));
  assert.equal(r.veredicto, 'sin veredicto');
  assert.deepEqual(r.sin_revisar, ['C-02']);
  assert.doesNotMatch(r.linea, /Veredicto:\s*(Block|Needs changes|Approve)\b/);
  // Uno que no es esencial sin revisar no impide el veredicto.
  assert.equal(verdictOf(review({ 'C-03': null })).veredicto, 'Approve');
});

test('AC-03: un hallazgo de una regla decide su punto aunque el revisor diga que cumple', () => {
  const verify = { ...VERIFY, hallazgos: [{ regla: 'contraste', selector: 'p.secundario', ancho: 1440, detalle: '3,9:1' }] };
  const r = verdictOf(review(), verify);
  assert.equal(point(r, 'F-07').estado, 'no cumple');
  assert.equal(point(r, 'F-07').decide, 'medicion');
  assert.equal(r.veredicto, 'Needs changes');
  // Desbordamiento es esencial: bloquea.
  const over = { ...VERIFY, hallazgos: [{ regla: 'desbordamiento', selector: 'html', ancho: 390, detalle: '412 px' }] };
  assert.equal(verdictOf(review(), over).veredicto, 'Block');
});

test('AC-03: un hallazgo que el brief justifica (no aplica con su frase) no cuenta; con una frase inventada, sí', () => {
  const verify = { ...VERIFY, hallazgos: [{ regla: 'borde-lateral', selector: 'li.evento-fila', ancho: 1440, detalle: 'border-left: 4px' }] };
  const justified = verdictOf(review({ 'F-03': { resultado: 'no aplica', zona: '`.evento-fila`', porque: 'El brief lo pide: «La franja de color de cada evento marca su tipo de acción».' } }), verify);
  assert.equal(point(justified, 'F-03').estado, 'cumple');
  assert.equal(point(justified, 'F-03').justificado, 'La franja de color de cada evento marca su tipo de acción');
  assert.equal(justified.veredicto, 'Approve');
  const invented = verdictOf(review({ 'F-03': { resultado: 'no aplica', zona: '`.evento-fila`', porque: 'El brief lo pide: «Cada evento lleva una franja de color».' } }), verify);
  assert.equal(point(invented, 'F-03').estado, 'no cumple');
  assert.equal(invented.veredicto, 'Needs changes');
});

test('AC-03: el veredicto y el total que escribe el revisor no cuentan', () => {
  const md = review({}, { extra: 'Total: 12/40 · Veredicto: Block' });
  const r = verdictOf(md);
  assert.equal(r.veredicto, 'Approve');
  assert.deepEqual(r.ignorado, { veredicto: 'Block', total: 12 });
  const other = verdictOf(review({ 'C-01': { resultado: 'no cumple', zona: '`.recuentos-periodo`' } }, { extra: '**Veredicto: Approve**' }));
  assert.equal(other.veredicto, 'Block');
});

test('AC-03: el mismo fichero da siempre el mismo veredicto', () => {
  const md = review({ 'C-03': { resultado: 'no cumple', zona: '`.eventos-dia`' } });
  assert.deepEqual(verdictOf(md), verdictOf(md));
});

// ── AC-04 ────────────────────────────────────────────────────────────────

test('AC-04: la nota de cada criterio sale de sus puntos y la línea da tarea y estética sobre 20', () => {
  const r = verdictOf(review());
  assert.deepEqual(r.notas, { 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 5, 7: 5, 8: 5 });
  assert.equal(r.linea, 'Total: 40/40 · Tarea: 20/20 · Estética: 20/20 · Veredicto: Approve');
  // Criterio 2 tiene C-01, C-02, C-03 y F-17: si falla C-03, 3 de 4 → round(3,75) = 4.
  const one = verdictOf(review({ 'C-03': { resultado: 'no cumple', zona: '`.eventos-dia`' } }));
  assert.equal(one.notas[2], 4);
  assert.equal(one.tarea, 19);
  assert.equal(one.total, 39);
  assert.match(one.linea, /^Total: 39\/40 · Tarea: 19\/20 · Estética: 20\/20 · Veredicto: Needs changes$/);
});

test('AC-04: la estética baja su nota pero no mueve el veredicto', () => {
  // F-19 (escala tipográfica, criterio 4) y F-20 (un color por significado, criterio 5) son del revisor.
  const r = verdictOf(review({
    'F-19': { resultado: 'no cumple', zona: '`.recuentos-periodo`' },
    'F-20': { resultado: 'no cumple', zona: '`.evento-fila`' },
  }));
  assert.equal(r.veredicto, 'Approve');
  assert.ok(r.estetica < 20);
  assert.equal(r.tarea, 20);
  assert.deepEqual(r.fallan.sort(), ['F-19', 'F-20']);
});

test('AC-04: un criterio sin puntos evaluados tiene un 5', () => {
  const r = verdictOf(review({ 'F-16': { resultado: 'no aplica', zona: '—', porque: 'Sin controles.' } }));
  assert.equal(r.notas[6], 5);
});

// ── AC-05 ────────────────────────────────────────────────────────────────

test('AC-05: lo que se señala fuera de la lista va a «Observaciones» y no cambia nada', () => {
  const base = verdictOf(review());
  const md = review({}, { observaciones: ['El contraste del pie es bajo y la cifra 37 no sale del brief.', 'Sobra un borde.'] });
  const r = verdictOf(md);
  assert.deepEqual(r.observaciones, ['El contraste del pie es bajo y la cifra 37 no sale del brief.', 'Sobra un borde.']);
  assert.equal(r.veredicto, base.veredicto);
  assert.deepEqual(r.notas, base.notas);
  assert.equal(r.linea, base.linea);
});

// ── La orden ─────────────────────────────────────────────────────────────

test('la orden escribe la línea que lee la puerta de diseño y el JSON', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'verdict-'));
  try {
    const rev = join(tmp, 'revision.md');
    const out = join(tmp, 'veredicto.json');
    writeFileSync(rev, review({ 'C-03': { resultado: 'no cumple', zona: '`.eventos-dia`' } }));
    const r = spawnSync(process.execPath, [script, '--review', rev, '--brief', join(dir, 'brief.md'), '--verify', join(dir, 'verify.json'), '--code', join(dir, 'pantalla.html'), '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), 'Total: 39/40 · Tarea: 19/20 · Estética: 20/20 · Veredicto: Needs changes');
    assert.match(r.stdout, /Veredicto:\s*(Block|Needs changes|Approve)\b/, 'la expresión de design-review-gate la lee');
    const json = JSON.parse(readFileSync(out, 'utf8'));
    assert.deepEqual(json.fallan, ['C-03']);
    // Con la lista ya armada (lista.json) da lo mismo.
    const lista = join(tmp, 'lista.json');
    writeFileSync(lista, JSON.stringify(LISTA));
    const r2 = spawnSync(process.execPath, [script, '--review', rev, '--checklist', lista, '--brief', join(dir, 'brief.md'), '--verify', join(dir, 'verify.json'), '--code', join(dir, 'pantalla.html')], { encoding: 'utf8' });
    assert.equal(r2.stdout.split('\n')[0], 'Total: 39/40 · Tarea: 19/20 · Estética: 20/20 · Veredicto: Needs changes');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// ── Lo que señaló la revisión independiente de UC-13302 ──────────────────

test('AC-02: un «no cumple» sin zona válida tampoco cuenta en un punto esencial', () => {
  const r = verdictOf(review({ 'C-01': { resultado: 'no cumple', zona: '—' } }));
  assert.equal(point(r, 'C-01').estado, 'sin justificar');
  assert.equal(r.veredicto, 'Approve');
});

test('AC-02: un «no cumple» sin ancho, o con un trozo de clase, queda sin justificar', () => {
  const noWidth = verdictOf(review({ 'C-03': { resultado: 'no cumple', ancho: '—', zona: '`.eventos-dia`' } }));
  assert.equal(point(noWidth, 'C-03').estado, 'sin justificar');
  assert.equal(point(noWidth, 'C-03').motivo, 'sin ancho medido');
  // «.evento» no es una clase del código: es un trozo de «evento-fila».
  const partial = verdictOf(review({ 'C-03': { resultado: 'no cumple', zona: '`.evento`' } }));
  assert.equal(point(partial, 'C-03').estado, 'sin justificar');
});

test('AC-02: en Flutter, el selector puede ser un nombre de widget que esté en el código', () => {
  const dart = 'return ListTile(title: Text(evento.persona));';
  const r = computeVerdict({ lista: LISTA, revision: review({ 'C-03': { resultado: 'no cumple', zona: '`ListTile`' } }), verify: VERIFY, codigo: dart, brief: BRIEF });
  assert.equal(point(r, 'C-03').estado, 'no cumple');
  const missing = computeVerdict({ lista: LISTA, revision: review({ 'C-03': { resultado: 'no cumple', zona: '`DataTable`' } }), verify: VERIFY, codigo: dart, brief: BRIEF });
  assert.equal(point(missing, 'C-03').estado, 'sin justificar');
});

test('AC-03: un punto esencial marcado «no aplica» es un punto sin revisar → sin veredicto', () => {
  for (const id of ['C-01', 'F-15']) {
    const r = verdictOf(review({ [id]: { resultado: 'no aplica', zona: '—', porque: 'No hace falta.' } }));
    assert.equal(point(r, id).estado, 'sin revisar', id);
    assert.equal(r.veredicto, 'sin veredicto', id);
  }
});

test('AC-03: el desbordamiento no se justifica con una frase del brief', () => {
  const over = { ...VERIFY, hallazgos: [{ regla: 'desbordamiento', selector: 'html', ancho: 390, detalle: '412 px' }] };
  const r = verdictOf(review({ 'F-01': { resultado: 'no aplica', zona: '—', porque: 'El brief lo pide: «Los datos son de demostración».' } }), over);
  assert.equal(point(r, 'F-01').estado, 'no cumple');
  assert.equal(r.veredicto, 'Block');
});

test('AC-04: sin medición, un punto con regla cuenta por su criterio (la estética no mueve el veredicto)', () => {
  const md = review({ 'F-07': { resultado: 'no cumple', zona: '`.recuentos-periodo`' } });
  const aesthetic = computeVerdict({ lista: LISTA, revision: md, verify: null, codigo: CODE, brief: BRIEF });
  assert.equal(point(aesthetic, 'F-07').decide, 'revisor');
  assert.equal(point(aesthetic, 'F-07').estado, 'no cumple');
  assert.equal(aesthetic.veredicto, 'Approve', 'contraste es del criterio 5, de estética');
  const task = computeVerdict({ lista: LISTA, revision: review({ 'F-08': { resultado: 'no cumple', zona: '`.filtro-persona`' } }), verify: null, codigo: CODE, brief: BRIEF });
  assert.equal(task.veredicto, 'Needs changes', 'el área de pulsación es del criterio 6, de tarea');
});

// ── Lo que señaló la revisión del código de la medición (UC-13303) ────────

test('los resultados se leen aunque el revisor los adorne: comillas, código, negritas, emojis o un matiz', () => {
  for (const v of ['«cumple»', '`cumple`', '*cumple*', '✅ Cumple', '**Cumple.**']) assert.equal(normResult(v), 'cumple', v);
  for (const v of ['«no cumple»', '❌ No cumple', 'No cumple (parcial)', '`no cumple`']) assert.equal(normResult(v), 'no cumple', v);
  assert.equal(normResult('«no aplica»'), 'no aplica');
});

test('la tabla se lee con otra cabecera, en negrita, sin barra inicial o bajo un título numerado', () => {
  const base = review({ 'C-03': { resultado: 'no cumple', zona: '`.eventos-dia`' } });
  const variants = {
    'título numerado': base.replace('## Lista de comprobación', '## 1. Lista de comprobación'),
    'cabecera en negrita': base.replace('| Punto | Resultado | Ancho | Zona | Por qué |', '| **Punto** | **Resultado** | **Ancho** | **Zona** | **Por qué** |'),
    'otra cabecera': base.replace('| Punto | Resultado | Ancho | Zona | Por qué |', '| Punto | Estado | Ancho | Zona | Motivo |'),
    'sin barra inicial': base.split('\n').map((l) => (l.startsWith('| ') ? l.replace(/^\| /, '').replace(/ \|$/, '') : l)).join('\n'),
    'otro título': base.replace('## Lista de comprobación', '## Revisión punto a punto'),
  };
  for (const [name, md] of Object.entries(variants)) {
    const r = verdictOf(md);
    assert.equal(Object.keys(parseChecklistReview(md).puntos).length, LISTA.puntos.length, name);
    assert.equal(r.veredicto, 'Needs changes', name);
    assert.deepEqual(r.fallan, ['C-03'], name);
  }
});

test('una clase corta que está en el código vale como zona; una de utilidad sola, solo con su etiqueta', () => {
  const code = '<div class="kpi flex"><button class="btn">Ver</button></div>';
  const mark = (zona) => computeVerdict({ lista: LISTA, revision: review({ 'C-03': { resultado: 'no cumple', zona } }), verify: VERIFY, codigo: code, brief: BRIEF });
  assert.equal(point(mark('`.btn`'), 'C-03').estado, 'no cumple');
  assert.equal(point(mark('`.kpi`'), 'C-03').estado, 'no cumple');
  assert.equal(point(mark('`.flex`'), 'C-03').estado, 'sin justificar');
  assert.equal(point(mark('`div.flex`'), 'C-03').estado, 'no cumple');
});

test('en un punto con regla, la zona que se guarda como del revisor es la suya, no la del hallazgo', () => {
  const verify = { ...VERIFY, hallazgos: [{ regla: 'contraste', selector: 'p.secundario', ancho: 1440, detalle: '3,9:1' }] };
  const r = verdictOf(review({ 'F-07': { resultado: 'no cumple', zona: '`.recuentos-periodo`', porque: 'El gris del pie no se lee.' } }), verify);
  const p = point(r, 'F-07');
  assert.deepEqual(p.zona, { tipo: 'selector', valor: 'p.secundario' });
  assert.deepEqual(p.zona_revisor, { tipo: 'selector', valor: '.recuentos-periodo' });
  assert.equal(p.porque_revisor, 'El gris del pie no se lee.');
});

test('«cumple parcialmente» no cumple, y «C-1» es C-01', () => {
  assert.equal(normResult('Cumple parcialmente'), 'no cumple');
  assert.equal(normResult('cumple en parte'), 'no cumple');
  const md = review().replace('| C-01 | cumple |', '| C-1 | cumple |');
  assert.equal(parseChecklistReview(md).puntos['C-01'].resultado, 'cumple');
});

// ── UC-14903: el veredicto solo con lo medido, sin revisor ─────────────────

const measured = (hallazgos = [], extra = {}) => computeMeasuredVerdict({ lista: LISTA, verify: { ...VERIFY, hallazgos, ...extra }, codigo: CODE, brief: BRIEF });

test('UC-14903 AC-04: sin hallazgos, «Approve», y solo cuentan los puntos con regla', () => {
  const r = measured();
  assert.equal(r.veredicto, 'Approve');
  assert.equal(r.modo, 'solo-medidas');
  assert.ok(r.puntos.length > 0 && r.puntos.every((p) => p.regla), 'solo puntos medidos');
  assert.equal(r.sin_medir, LISTA.puntos.filter((p) => !p.regla).length);
  assert.deepEqual(r.sin_revisar, []);
});

test('UC-14903 AC-04: un hallazgo alto (punto esencial medido) da «Block»; otro, «Needs changes»', () => {
  const desborda = { regla: 'desbordamiento', selector: 'html', ancho: 390, detalle: 'el documento mide 520 px en una ventana de 390' };
  const contraste = { regla: 'contraste', selector: '.etiqueta', ancho: 1440, detalle: 'contraste 2,9:1' };
  const block = measured([desborda, contraste]);
  assert.equal(block.veredicto, 'Block');
  assert.deepEqual(block.fallan.sort(), ['F-01', 'F-07']);
  assert.match(block.prioridades[0], /^\*\*F-01 \(390, `html`\):\*\* el documento mide 520 px/, 'el esencial va primero');
  assert.equal(measured([contraste]).veredicto, 'Needs changes');
});

test('UC-14903 AC-04: nunca sale «sin veredicto», aunque ningún punto esté revisado', () => {
  for (const hallazgos of [[], [{ regla: 'contraste', selector: '.x', ancho: 390 }]]) {
    const r = measured(hallazgos);
    assert.notEqual(r.veredicto, 'sin veredicto');
    assert.ok(['Approve', 'Needs changes', 'Block'].includes(r.veredicto));
  }
  // La accesibilidad sin medir no aplica: no deja el veredicto colgando.
  assert.equal(measured([], { accesibilidad: { medida: false } }).puntos.find((p) => p.id === 'F-21').estado, 'no aplica');
});

test('UC-14903 AC-04: sin la medición de verify no hay veredicto medido', () => {
  assert.throws(() => computeMeasuredVerdict({ lista: LISTA, verify: null }), /necesita la medición de verify/);
});

test('UC-14903 AC-04: la orden --solo-medidas no pide revisión y escribe la línea que lee la puerta', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'verdict-solo-'));
  try {
    const verify = join(tmp, 'verify.json');
    writeFileSync(verify, JSON.stringify({ ...VERIFY, hallazgos: [{ regla: 'desbordamiento', selector: 'html', ancho: 390, detalle: 'desborda' }] }));
    const out = join(tmp, 'veredicto.json');
    const r = spawnSync(process.execPath, [script, '--solo-medidas', '--verify', verify, '--brief', join(dir, 'brief.md'), '--code', join(dir, 'pantalla.html'), '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Veredicto: Block\b/);
    assert.equal(JSON.parse(readFileSync(out, 'utf8')).modo, 'solo-medidas');
    // Sin --verify, la orden no puede calcularlo.
    const sin = spawnSync(process.execPath, [script, '--solo-medidas', '--brief', join(dir, 'brief.md')], { encoding: 'utf8' });
    assert.equal(sin.status, 1);
    assert.match(sin.stderr, /--solo-medidas --verify/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
