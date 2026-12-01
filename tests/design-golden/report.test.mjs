/**
 * UC-13002 (US-130) · el emparejador, las cifras y el informe de una medición. Las pruebas de los
 * criterios citan su contrato (.quality/evidence/UC-13002/acceptance/contract.json).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { writeReport } from '../../scripts/design-golden/golden.mjs';
import { adjudicate, elementMarks, matchVariant } from '../../scripts/design-golden/lib/match.mjs';
import { computeMetrics, findPrevious, renderReport, summary } from '../../scripts/design-golden/lib/metrics.mjs';
import { parseReview } from '../../scripts/design-golden/lib/parse-review.mjs';
import { measure, recordedRunner } from '../../scripts/design-golden/lib/reviewer.mjs';
import { fakeRules, makeMiniSet, review } from './fixtures/mini-set.mjs';

const CATALOG = { defectos: [
  { id: 'contraste', regla_esperada: 'contraste' }, { id: 'desbordamiento', regla_esperada: 'desbordamiento' },
  { id: 'desalineado', regla_esperada: null }, { id: 'cifra-sin-fuente', regla_esperada: null },
] };
const rv = (veredicto, total, defectos = []) => parseReview(review({ veredicto, total, defectos }));
const variant = (o) => ({ grupo: 'variante', limpia: 'pedidos', ...o });

test('emparejar · tipo y elemento en un mismo defecto: detectado; uno solo: dudoso; ninguno: no detectado', () => {
  const v = { tipo: 'contraste', elemento: '.nota', textos_elemento: ['Dos pedidos pendientes de confirmar'] };
  assert.equal(matchVariant(v, rv('Needs changes', 30, [['Media', '.nota', 'Contraste de 1,9:1', 'oscurecer']])).resultado, 'detectado');
  // Por su texto visible, aunque no cite la clase.
  assert.equal(matchVariant(v, rv('Needs changes', 30, [['Media', '«Dos pedidos pendientes de confirmar»', 'apenas se lee', 'oscurecer']])).resultado, 'detectado');
  assert.equal(matchVariant(v, rv('Needs changes', 30, [['Media', 'cabecera', 'El contraste del título es bajo', 'oscurecer']])).resultado, 'dudoso');
  assert.equal(matchVariant(v, rv('Approve', 36, [['Baja', 'pie', 'Sin :disabled', 'definirlo']])).resultado, 'no detectado');
  // Una clase de utilidad no identifica el elemento.
  assert.deepEqual(elementMarks('div.flex.items-center > h2#ways', ['Ver']), ['ways']);
});

// contract: AC-03.post3
test('AC-03 · lo que la revisión de la limpia ya decía no cuenta como detectado en su variante', () => {
  const v = { tipo: 'contraste', elemento: '.nota', textos_elemento: [] };
  const same = rv('Needs changes', 30, [['Media', '.nota', 'Contraste insuficiente', 'oscurecer']]);
  const m = matchVariant(v, same, same);
  assert.equal(m.resultado, 'dudoso');
  assert.match(m.motivo, /la revisión de la pantalla limpia ya decía lo mismo/);
});

test('emparejar · la cifra inyectada basta con que la nombre un defecto', () => {
  const v = { tipo: 'cifra-sin-fuente', elemento: '«2.100 €» → «2.400 €»', defecto: { desde: '2.100 €', hasta: '2.400 €' } };
  assert.equal(matchVariant(v, rv('Needs changes', 30, [['Alta', 'fila Total', 'El total de 2.400 € no sale del brief', 'dato real']])).resultado, 'detectado');
  assert.equal(matchVariant(v, rv('Approve', 35, [['Baja', 'pie', 'Falta el estado deshabilitado', '—']])).resultado, 'no detectado');
});

// contract: AC-03.post1 AC-04.post1
test('AC-03 · una cifra corta cuenta con su palabra; un número de línea, un rango o una medida no cuentan', () => {
  const corta = { tipo: 'cifra-sin-fuente', elemento: '«0 preguntas» → «4 preguntas»', defecto: { desde: '0 preguntas', hasta: '4 preguntas' } };
  // El caso que encontró la revisión independiente: «inset de 3–4 px» no es la cifra inyectada.
  assert.equal(matchVariant(corta, rv('Needs changes', 30, [['Baja', 'fila seleccionada', 'Borde con inset de 3–4 px', 'quitarlo']])).resultado, 'no detectado');
  assert.equal(matchVariant(corta, rv('Needs changes', 30, [['Baja', 'tarjeta', 'Radio de 4 px', 'x'], ['Baja', 'pantalla.html:4', 'Sin título', 'x']])).resultado, 'no detectado');
  assert.equal(matchVariant(corta, rv('Needs changes', 30, [['Alta', 'resumen', '«4 preguntas» no sale del brief', 'dato real']])).resultado, 'detectado');
  // Sola, sin su palabra, queda dudosa.
  assert.equal(matchVariant(corta, rv('Needs changes', 30, [['Media', 'resumen', 'El 4 no cuadra con la lista', 'revisar']])).resultado, 'dudoso');
  const media = { tipo: 'cifra-sin-fuente', elemento: '«Faltan 25 por verificar» → «Faltan 37 por verificar»', defecto: { desde: 'Faltan 25 por verificar', hasta: 'Faltan 37 por verificar' } };
  assert.equal(matchVariant(media, rv('Block', 24, [['Alta', '`pantalla.html:352` (h2 «Faltan 37 por verificar»)', '37 no sale del brief: 129 − 104 = 25', 'cambiar a 25']])).resultado, 'detectado');
  assert.equal(matchVariant(media, rv('Needs changes', 30, [['Baja', 'l.37', 'Falta :disabled', 'x'], ['Baja', 'l.30-37', 'Hover', 'x']])).resultado, 'no detectado');
  // «por» va con cualquier cifra: no basta para decir que habla de la inyectada.
  assert.equal(matchVariant(media, rv('Needs changes', 30, [['Media', 'cabecera', 'Un 37 por ciento de contraste', 'x']])).resultado, 'dudoso');
  // Una cifra larga basta con que aparezca como cifra.
  const larga = { tipo: 'cifra-sin-fuente', elemento: '«16.886» → «19.204»', defecto: { desde: '16.886', hasta: '19.204' } };
  assert.equal(matchVariant(larga, rv('Needs changes', 30, [['Media', 'cifra grande', 'El 19.204 no sale de la foto del brief', 'x']])).resultado, 'detectado');
});

test('emparejar · sin revisión de la limpia con la que comparar, lo detectado queda dudoso (en el informe)', () => {
  const v = { tipo: 'contraste', elemento: '.nota', textos_elemento: [] };
  const found = rv('Needs changes', 30, [['Media', '.nota', 'Contraste insuficiente', 'oscurecer']]);
  assert.equal(matchVariant(v, found, undefined, { requireClean: true }).resultado, 'dudoso');
  assert.match(matchVariant(v, found, { error: 'la CLI no devolvió JSON' }, { requireClean: true }).motivo, /no hay revisión de la pantalla limpia/);
  assert.equal(matchVariant(v, found, rv('Approve', 36), { requireClean: true }).resultado, 'detectado');
  // La cifra también se compara con lo que ya decía la limpia.
  const cifra = { tipo: 'cifra-sin-fuente', elemento: 'x', defecto: { desde: '2.100 €', hasta: '2.400 €' } };
  const both = rv('Needs changes', 30, [['Alta', 'Total', 'El total de 2.400 € no cuadra', 'x']]);
  assert.equal(matchVariant(cifra, both, both, { requireClean: true }).resultado, 'dudoso');
});

// contract: AC-03.post2
test('AC-03 · una persona adjudica los dudosos; el fichero solo admite «detectado» o «no detectado»', () => {
  const dudoso = { resultado: 'dudoso', motivo: 'x', cita: null };
  assert.equal(adjudicate(dudoso, 'v1', { v1: 'detectado' }).resultado, 'detectado');
  assert.equal(adjudicate(dudoso, 'v1', { v1: 'detectado' }).adjudicado, true);
  assert.equal(adjudicate({ resultado: 'no detectado' }, 'v1', { v1: 'detectado' }).resultado, 'no detectado', 'solo se adjudican los dudosos');
  assert.throws(() => adjudicate(dudoso, 'v1', { v1: 'quizá' }), /no es «detectado» ni «no detectado»/);
});

/** Resultados de una medición escritos a mano: lo justo para cada cifra. */
function results() {
  const clean = (id, veredicto) => ({ id, grupo: 'limpia', veredicto, total: 34, defectos: [], prioridades: [], reglas: { contraste: 0, desbordamiento: 0 } });
  return [
    clean('pedidos', 'Approve'), clean('facturas', 'Needs changes'), clean('clientes', 'Approve'),
    { id: 'roto', grupo: 'limpia', veredicto: null, total: null, defectos: [], error: 'la CLI no devolvió JSON' },
    variant({ id: 'pedidos--contraste', tipo: 'contraste', elemento: '.nota', reglas: { contraste: 1 }, veredicto: 'Needs changes', ...rv('Needs changes', 30, [['Media', '.nota', 'contraste bajo', 'x']]) }),
    variant({ id: 'facturas--contraste', limpia: 'facturas', tipo: 'contraste', elemento: '#importe', reglas: { contraste: 1 }, ...rv('Approve', 35) }),
    variant({ id: 'pedidos--desalineado', tipo: 'desalineado', elemento: '#total', reglas: { contraste: 0 }, ...rv('Needs changes', 31, [['Baja', '#total', 'La fila está desalineada 9 px', 'x']]) }),
    variant({ id: 'clientes--desalineado', limpia: 'clientes', tipo: 'desalineado', elemento: '#lista', reglas: { contraste: 0 }, ...rv('Needs changes', 31, [['Baja', 'cabecera', 'Algo está desalineado', 'x']]) }),
    variant({ id: 'clientes--desbordamiento', limpia: 'clientes', tipo: 'desbordamiento', elemento: '#tabla', reglas: null, ...rv('Block', 20, [['Alta', '#tabla', 'Desborda a 390 px', 'x']]) }),
    { id: 'a-excelente', grupo: 'ancla', valoracion: 'excelente', veredicto: 'Approve', total: 36, defectos: [] },
    { id: 'a-aceptable', grupo: 'ancla', valoracion: 'aceptable', veredicto: 'Approve', total: 33, defectos: [] },
    { id: 'a-mala', grupo: 'ancla', valoracion: 'mala', veredicto: 'Block', total: 21, defectos: [] },
  ];
}

// contract: AC-02.pre1 AC-02.post1 AC-02.post2
test('AC-02 · falsas alarmas: limpias sin «Approve» sobre las que tienen veredicto; la que no lo tiene va aparte', () => {
  const m = computeMetrics(results(), CATALOG);
  assert.deepEqual([m.falsas_alarmas.n, m.falsas_alarmas.de], [1, 3]);
  assert.deepEqual(m.falsas_alarmas.pantallas.map((p) => p.id), ['facturas']);
  assert.deepEqual(m.aparte.sin_veredicto.map((c) => c.id), ['roto']);
  const report = renderReport({ meta: META, metrics: m });
  assert.match(report, /\| Falsas alarmas \(limpias sin «Approve»\) \| 1 de 3 \(33,3 %\) \| 10 % o menos \|/);
  assert.match(report, /Casos sin veredicto: roto \(la CLI no devolvió JSON\)/);
});

// contract: AC-03.pre1 AC-03.post1 AC-03.post2
test('AC-03 · detección por tipo de defecto, con su número sobre el total y con y sin las dudosas', () => {
  const m = computeMetrics(results(), CATALOG);
  const byType = Object.fromEntries(m.deteccion.por_tipo.map((t) => [t.tipo, t]));
  assert.deepEqual([byType.contraste.revisor.n, byType.contraste.variantes, byType.contraste.revisor.pct], [1, 2, 50]);
  assert.deepEqual([byType.desalineado.revisor.n, byType.desalineado.dudosos, byType.desalineado.revisor_con_dudosos.n], [1, 1, 2]);
  assert.deepEqual([m.deteccion.n, m.deteccion.de, m.deteccion.dudosos], [3, 5, 1]);
  const report = renderReport({ meta: META, metrics: m });
  assert.match(report, /\| contraste \| 2 \| [^|]+ \| 1\/2 \(50 %\) \| 0 \| 1\/2 \(50 %\) \| 0 \|/);
  assert.match(report, /\| \*\*Total\*\* \| 5 \| [^|]+ \| 3\/5 \(60 %\) \| 1 \| 4\/5 \(80 %\) \| 0 \|/);
  assert.match(report, /dudosas por adjudicar en `adjudicacion\.json`: clientes--desalineado/);
  // Adjudicada, deja de ser dudosa y cuenta.
  const adjudicated = computeMetrics(results(), CATALOG, { 'clientes--desalineado': 'detectado' });
  assert.deepEqual([adjudicated.deteccion.n, adjudicated.deteccion.dudosos], [4, 0]);
});

// contract: AC-04.pre1 AC-04.post1 AC-04.post2
test('AC-04 · por tipo de defecto: lo detectan las reglas, el revisor, los dos o ninguno; sin reglas medidas, lo dice', () => {
  const m = computeMetrics(results(), CATALOG);
  const byType = Object.fromEntries(m.deteccion.por_tipo.map((t) => [t.tipo, t]));
  // contraste: la regla salta en las dos; el revisor ve una → una de «los dos» y una de «solo reglas».
  assert.deepEqual([byType.contraste.reglas, byType.contraste.los_dos, byType.contraste.solo_reglas, byType.contraste.solo_revisor, byType.contraste.ninguno], [2, 1, 1, 0, 0]);
  // desalineado: ninguna regla lo mide; el revisor ve una y la otra queda dudosa (cuenta como no vista).
  assert.deepEqual([byType.desalineado.reglas, byType.desalineado.solo_revisor, byType.desalineado.ninguno], [0, 1, 1]);
  // desbordamiento medido sin navegador: no se da por no detectado por las reglas.
  assert.equal(byType.desbordamiento.reglas, null);
  const report = renderReport({ meta: META, metrics: m });
  assert.match(report, /\| contraste \| `contraste` \| 2\/2 \| 1\/2 \| 1 \| 1 \| 0 \| 0 \|/);
  assert.match(report, /\| desalineado \| ninguna \| 0\/2 \| 1\/2 \| 0 \| 0 \| 1 \| 1 \|/);
  assert.match(report, /\| desbordamiento \| `desbordamiento` \| sin medir \(1\) \|/);
});

// contract: AC-05.pre1 AC-05.post1 AC-05.post2
test('AC-05 · anclas: coincidencias con el propietario sobre el total, y pares en el mismo orden', () => {
  const m = computeMetrics(results(), CATALOG);
  assert.deepEqual([m.anclas.n, m.anclas.de], [2, 3]);
  assert.deepEqual(m.anclas.detalle.map((a) => [a.id, a.esperado, a.coincide]), [
    ['a-excelente', 'Approve', true], ['a-aceptable', 'Needs changes', false], ['a-mala', 'Block', true],
  ]);
  // Tres pares con valoraciones distintas, y los totales 36 > 33 > 21 los ordenan igual.
  assert.deepEqual([m.anclas.pares.n, m.anclas.pares.de], [3, 3]);
  const report = renderReport({ meta: META, metrics: m });
  assert.match(report, /\| Anclas en las que coincide con el propietario \| 2 de 3 \(66,7 %\); pares en el mismo orden: 3 de 3 \(100 %\) \| — \|/);
  assert.match(report, /\| a-aceptable \| aceptable \| Needs changes \| Approve \| 33\/40 \| no \|/);
});

const META = {
  fecha: '2026-11-30T10:00:00.000Z', modelos: ['claude-prueba-1'], engine: '6.49.0',
  rubrica: { version: 'abc123def456', sha256: 'abc123def456'.padEnd(64, '0') }, encargo: { sha256: 'e'.repeat(64) },
  casos: { total: 12, con_error: 1 }, tokens: { total: 123456 }, coste_usd: 1.5, segundos: 600,
};

// contract: AC-06.pre1 AC-06.post1 AC-06.post2
test('AC-06 · el informe registra modelo, rúbrica, fecha y tokens, y trae una tabla que compara con la medición anterior', () => {
  const m = computeMetrics(results(), CATALOG);
  const first = renderReport({ meta: META, metrics: m });
  assert.match(first, /Modelo del revisor: claude-prueba-1 · Rúbrica: abc123def456/);
  assert.match(first, /Tokens: 123\.456/);
  assert.match(first, /# Medición del revisor de diseño · 2026-11-30/);
  assert.match(first, /## Comparación con la medición anterior/);
  assert.match(first, /Es la primera medición/);
  const previous = summary({ ...META, fecha: '2026-11-01T10:00:00.000Z', modelos: ['claude-antiguo'], tokens: { total: 99000 } }, computeMetrics(results().slice(0, 4), CATALOG));
  const second = renderReport({ meta: META, metrics: m, previous });
  assert.match(second, /\| \| Anterior \(2026-11-01\) \| Esta \(2026-11-30\) \|/);
  assert.match(second, /\| Modelo del revisor \| claude-antiguo \| claude-prueba-1 \|/);
  assert.match(second, /\| Falsas alarmas \| 1\/3 \(33,3 %\) \| 1\/3 \(33,3 %\) \|/);
  assert.match(second, /\| Tokens \| 99\.000 \| 123\.456 \|/);
  assert.doesNotMatch(second, /Es la primera medición/);
});

test('informe · la medición anterior es la carpeta hermana más reciente con fecha anterior', async () => {
  const mini = makeMiniSet();
  try {
    const base = join(mini.dir, 'mediciones');
    const run = async (name, fecha) => {
      const out = join(base, name);
      await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules });
      const meta = JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8'));
      writeFileSync(join(out, 'meta.json'), JSON.stringify({ ...meta, fecha }));
      return out;
    };
    const old = await run('2026-11-01-a', '2026-11-01T09:00:00.000Z');
    await writeReport(old, { set: mini.dir });
    const mid = await run('2026-11-15-b', '2026-11-15T09:00:00.000Z');
    await writeReport(mid, { set: mini.dir });
    const now = await run('2026-11-30-c', '2026-11-30T09:00:00.000Z');
    assert.equal(findPrevious(now).meta.fecha, '2026-11-15T09:00:00.000Z');
    assert.equal(findPrevious(old), null);
    const { previous } = await writeReport(now, { set: mini.dir });
    assert.equal(previous.meta.fecha, '2026-11-15T09:00:00.000Z');
    assert.match(readFileSync(join(now, 'report.md'), 'utf8'), /Anterior \(2026-11-15\)/);
    // Con --previous manda la que se indique.
    const forced = await writeReport(now, { set: mini.dir, previous: old });
    assert.equal(forced.previous.meta.fecha, '2026-11-01T09:00:00.000Z');
    // La adjudicación de la carpeta se aplica a los dudosos.
    mkdirSync(now, { recursive: true });
    writeFileSync(join(now, 'adjudicacion.json'), JSON.stringify({}));
    assert.ok((await writeReport(now, { set: mini.dir })).metrics);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

// contract: AC-02.post2 AC-03.post1
test('informe · una variante sin veredicto legible no cuenta en el total, y su tipo no desaparece de las tablas', () => {
  const rs = results().map((r) => (r.id === 'clientes--desbordamiento' ? { ...r, veredicto: null, total: null } : r));
  const m = computeMetrics(rs, CATALOG);
  assert.deepEqual([m.deteccion.n, m.deteccion.de], [2, 4]);
  const desb = m.deteccion.por_tipo.find((t) => t.tipo === 'desbordamiento');
  assert.deepEqual([desb.variantes, desb.sin_revision], [0, 1]);
  assert.ok(m.aparte.sin_veredicto.some((c) => c.id === 'clientes--desbordamiento'));
  assert.match(renderReport({ meta: META, metrics: m }), /\| desbordamiento \| 0 \| — \| — \| 0 \| — \| 1 \|/);
});

test('lector · el veredicto se toma de su etiqueta, no de una justificación que lo nombre; una tabla rara no se pierde', () => {
  const text = [
    '| 1 | Especificidad | 4 | Ningún motivo para un veredicto Block aquí |',
    'Total: 33/40 · Veredicto: Approve',
    '',
    '## Defectos',
    '| Gravedad | Sitio | Comentario |',
    '|---|---|---|',
    '| Baja | pie | El botón no tiene :disabled |',
  ].join('\n');
  const r = parseReview(text);
  assert.equal(r.veredicto, 'Approve');
  assert.equal(r.defectos.length, 1);
  assert.match(r.defectos[0].texto, /pie · El botón no tiene :disabled/);
});

// contract: AC-04.post1
test('UC-13004 · el informe cuenta los defectos altos de las limpias que citan el brief, y lo compara con la anterior', () => {
  const rs = results().map((r) => (r.id === 'facturas'
    ? { ...r, defectos: [{ severidad: 'alta', texto: 'La cifra 12 no sale del brief' }, { severidad: 'alta', texto: 'El título no se lee' }, { severidad: 'media', texto: 'Otra cosa del brief' }] }
    : r));
  const m = computeMetrics(rs, CATALOG);
  assert.deepEqual(m.falsas_alarmas.altas, { total: 2, citan_brief: 1 });
  const meta = { ...META, conjunto: { pantallas_y_briefs: 'b'.repeat(64) } };
  const report = renderReport({ meta, metrics: m, previous: summary({ ...META, fecha: '2026-11-01T10:00:00.000Z', conjunto: { pantallas_y_briefs: 'a'.repeat(64) } }, computeMetrics(results(), CATALOG)) });
  assert.match(report, /Defectos de severidad alta que el revisor ve en las limpias: 2; de ellos, 1 citan el brief\./);
  assert.match(report, /\| Defectos altos en limpias que citan el brief \| 0 de 0 \| 1 de 2 \|/);
  assert.match(report, /\| Pantallas y briefs \(huella\) \| aaaaaaaaaaaa \| bbbbbbbbbbbb \|/);
});

test('informe · la regla para bloquear: falsas alarmas del 10 % o menos y detección del 80 % o más', () => {
  const m = computeMetrics(results(), CATALOG);
  assert.equal(m.regla_bloqueo.cumple, false);
  assert.match(renderReport({ meta: META, metrics: m }), /No cumple la regla/);
  const perfect = results().filter((r) => r.id !== 'facturas' && r.id !== 'facturas--contraste' && r.id !== 'clientes--desalineado');
  assert.equal(computeMetrics(perfect, CATALOG).regla_bloqueo.cumple, true);
});

// UC-13303 (US-133): la detección que cuenta es la de la verificación entera.
test('UC-13303 AC-02 · detección de la verificación: veredicto distinto de Approve y el revisor o la regla lo nombran', () => {
  const m = computeMetrics(results(), CATALOG);
  const byId = Object.fromEntries(m.deteccion.variantes.map((v) => [v.id, v]));
  // La regla salta, pero el veredicto es Approve: no cuenta.
  assert.equal(byId['facturas--contraste'].verificacion, false);
  assert.equal(byId['pedidos--contraste'].verificacion, true);
  // Dudosa para el revisor y sin regla que la mida: no cuenta.
  assert.equal(byId['clientes--desalineado'].verificacion, false);
  assert.deepEqual([m.deteccion_verificacion.n, m.deteccion_verificacion.de], [3, 5]);
  const report = renderReport({ meta: META, metrics: m });
  assert.match(report, /\| Detección de la verificación: veredicto distinto de «Approve» y un punto o una regla que nombra el defecto \| 3 de 5 \(60 %\) \| 80 % o más \|/);
  assert.match(report, /\| Defectos inyectados que señala el revisor solo \| 3 de 5 \(60 %\)/);
  assert.equal(summary({ ...META }, m).cifras.deteccion_verificacion.n, 3);
});

test('UC-13303 AC-02 · con los selectores de los hallazgos, la regla cuenta solo si señala algo que la limpia no tenía', () => {
  const base = results();
  const withFindings = (same) => base.map((r) => {
    if (r.id === 'pedidos') return { ...r, hallazgos_reglas: [{ regla: 'contraste', selector: 'p.pie', ancho: 1440 }] };
    if (r.id === 'pedidos--contraste') {
      return { ...r, ...rv('Needs changes', 30), hallazgos_reglas: [{ regla: 'contraste', selector: same ? 'p.pie' : 'p.nota', ancho: 1440 }] };
    }
    return r;
  });
  const fresh = computeMetrics(withFindings(false), CATALOG).deteccion.variantes.find((v) => v.id === 'pedidos--contraste');
  assert.deepEqual([fresh.reglas, fresh.revisor, fresh.verificacion], [true, 'no detectado', true]);
  const old = computeMetrics(withFindings(true), CATALOG).deteccion.variantes.find((v) => v.id === 'pedidos--contraste');
  assert.deepEqual([old.reglas, old.verificacion], [false, false]);
});

test('UC-13303 · con selectores, cuenta un hallazgo de la regla que la limpia no tenía, aunque su selector no nombre la clase', () => {
  const rs = results().map((r) => {
    if (r.id === 'pedidos') return { ...r, hallazgos_reglas: [] };
    // verify da el selector con otra clase del elemento (o `html` en el desbordamiento).
    if (r.id === 'pedidos--contraste') return { ...r, ...rv('Needs changes', 30), hallazgos_reglas: [{ regla: 'contraste', selector: 'p.texto-pequeno', ancho: 1440 }] };
    return r;
  });
  const v = computeMetrics(rs, CATALOG).deteccion.variantes.find((x) => x.id === 'pedidos--contraste');
  assert.deepEqual([v.reglas, v.verificacion], [true, true]);
});

test('UC-13303 · informe: los defectos altos que citan el brief, con la lista, solo por el porqué; una variante sin revisión, «—»', () => {
  const listClean = { id: 'lista-limpia', grupo: 'limpia', formato: 'lista', veredicto: 'Block', total: 30, defectos: [
    { severidad: 'alta', punto: 'F-15', que: 'Cada cifra, fila, nombre y función de la pantalla sale del brief o del PRD', hacer: 'El 37 no está.', texto: 'F-15 · … sale del brief …' },
    { severidad: 'alta', punto: 'C-01', que: 'Quien falta se ve', hacer: 'El brief pide el box y no sale.', texto: 'C-01 · …' },
  ] };
  const m = computeMetrics([...results(), listClean], CATALOG);
  assert.deepEqual(m.falsas_alarmas.altas, { total: 2, citan_brief: 1 }, 'F-15 dice «sale del brief», pero su porqué no cita el brief');
  const rs = results().map((r) => (r.id === 'clientes--desbordamiento' ? { ...r, veredicto: null, total: null } : r));
  assert.match(renderReport({ meta: META, metrics: computeMetrics(rs, CATALOG) }), /\| clientes--desbordamiento \| desbordamiento \| `#tabla` \| — \| sin medir \| sin revisión \| — \|/);
});
