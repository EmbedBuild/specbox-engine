/**
 * UC-13002 (US-130) · la orden de medición: lector de revisiones, encargo común, carpetas aisladas y
 * measure con revisiones grabadas (sin modelo ni red). Cada prueba de un criterio cita su contrato
 * (.quality/evidence/UC-13002/acceptance/contract.json).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseReview } from '../../scripts/design-golden/lib/parse-review.mjs';
import {
  CASE_PATHS, FROZEN_NOTE, SKILL_DIR, cliRunner, screensFingerprint, fillBrief, listCases, loadBrief, measure, opaqueId, readResults, recordedRunner, reparse, rubricVersion,
} from '../../scripts/design-golden/lib/reviewer.mjs';
import { checklistReview, fakeRules, fakeRulesWithVerify, makeMiniSet, review } from './fixtures/mini-set.mjs';
import { computeMetrics } from '../../scripts/design-golden/lib/metrics.mjs';
import { skillText } from '../hooks/lib/skill-text.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const fixture = (name) => readFileSync(join(repoRoot, 'tests/design-golden/fixtures/reviews', name), 'utf8');

test('lector · el formato de la rúbrica: notas, total, veredicto, defectos de la tabla y prioridades', () => {
  const r = parseReview(review({
    veredicto: 'Needs changes', total: 31,
    defectos: [['Media', '.nota', 'Contraste de 1,9:1', 'oscurecer'], ['Baja', 'pie', 'Sin :disabled', 'definirlo']],
    prioridades: ['Subir el contraste de la nota.'],
  }));
  assert.equal(r.veredicto, 'Needs changes');
  assert.equal(r.total, 31);
  assert.equal(Object.keys(r.notas).length, 8);
  assert.deepEqual(r.defectos.map((d) => [d.severidad, d.donde]), [['media', '.nota'], ['baja', 'pie']]);
  assert.deepEqual(r.prioridades, ['Subir el contraste de la nota.']);
  assert.deepEqual(r.avisos, []);
});

test('lector · las críticas reales de la comparativa: total en la tabla, veredicto en su apartado y defectos en lista', () => {
  const a = parseReview(fixture('comparativa-P1-V4.md'));
  assert.equal(a.veredicto, 'Needs changes');
  assert.equal(a.total, 32);
  assert.equal(Object.keys(a.notas).length, 8);
  assert.equal(a.defectos.length, 8);
  assert.deepEqual(a.defectos.map((d) => d.severidad), ['media', 'media', 'media', 'baja', 'baja', 'baja', 'baja', 'baja']);
  // Las viñetas sangradas («Qué falla», «Qué hacer») son del defecto abierto, no defectos nuevos.
  const b = parseReview(fixture('comparativa-P2-V4.md'));
  assert.equal(b.veredicto, 'Block');
  assert.equal(b.total, 28);
  assert.equal(b.defectos.length, 8);
  assert.match(b.defectos[0].texto, /scroll horizontal a 390 px[\s\S]*Qué hacer/);
});

test('lector · lo que no encuentra lo dice; no lo inventa', () => {
  const r = parseReview('La pantalla está bien, nada que añadir.');
  assert.equal(r.veredicto, null);
  assert.equal(r.total, null);
  assert.deepEqual(r.defectos, []);
  assert.deepEqual(r.avisos, ['sin veredicto', 'sin total', '0 de 8 notas']);
  assert.equal(parseReview('**Veredicto: Block** · Total: 12 / 40').veredicto, 'Block');
  assert.equal(parseReview('**Veredicto: Block** · Total: 12 / 40').total, 12);
});

// contract: AC-01.pre2 AC-01.post3
test('AC-01 · el revisor recibe el encargo de un único fichero, el mismo que usan /design-review y /implement', () => {
  const brief = loadBrief();
  assert.match(brief.texto, /^Revisa una pantalla\. No la has diseñado/);
  assert.match(brief.texto, /Tres problemas prioritarios/);
  assert.equal(brief.sha256.length, 64);
  const filled = fillBrief(brief.texto, CASE_PATHS);
  assert.doesNotMatch(filled, /\{[a-z_]+\}/, 'queda un hueco sin rellenar');
  for (const path of ['brief.md', 'lista.json', 'rubric.md', 'pantalla-1440.jpg', 'pantalla-390.jpg', 'pantalla-verify.json', 'pantalla.html']) assert.ok(filled.includes(path), `el encargo no nombra ${path}`);
  assert.throws(() => fillBrief('Lee {brief} y {otra}', { brief: 'b.md' }), /el encargo pide \{otra\}/);
  // La guía remite a ese fichero en lugar de llevar su propia copia del texto. Desde UC-14903 (6.53.0)
  // /implement ya no lanza al revisor: el encargo solo lo usa la medición del conjunto dorado.
  const verifyMd = readFileSync(join(SKILL_DIR, 'reference/verify.md'), 'utf8');
  assert.match(verifyMd, /\(reviewer-brief\.md\)/);
  assert.doesNotMatch(verifyMd, /Revisa una pantalla\. No la has diseñado/);
  assert.doesNotMatch(skillText('implement'), /reviewer-brief\.md/);
});

// contract: AC-01.pre1 AC-01.post2
test('AC-01 · la carpeta del revisor no dice qué pantalla es ni qué defecto lleva', async () => {
  const mini = makeMiniSet();
  try {
    const out = join(mini.dir, 'medicion');
    const { casos } = await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules });
    // Fuera del repositorio y de la carpeta de la medición: ni la ruta ni git dicen que es una medición.
    assert.ok(!casos.startsWith(repoRoot) && !casos.startsWith(out), casos);
    for (const caso of listCases(mini.set, mini.registry)) {
      const folder = join(casos, opaqueId(caso.id));
      assert.ok(existsSync(folder), `falta la carpeta de ${caso.id}`);
      assert.doesNotMatch(opaqueId(caso.id), /pedidos|portada|contraste|cifra/);
      const files = readdirSync(folder).sort();
      assert.deepEqual(files.filter((f) => !['recursos'].includes(f)), ['brief.md', 'defaults.md', 'lista.json', 'pantalla.html', 'rubric.md', 'surfaces.md']);
      // UC-13302: la lista completa de la pantalla, con los puntos fijos de la web.
      const lista = JSON.parse(readFileSync(join(folder, 'lista.json'), 'utf8'));
      assert.equal(lista.platform, 'web');
      assert.ok(lista.puntos.some((p) => p.id === 'F-01' && p.regla === 'desbordamiento'));
    }
    // Lo que sí sabe la medición (tipo, elemento) queda fuera de esas carpetas.
    const all = readdirSync(casos).flatMap((c) => readdirSync(join(casos, c)).map((f) => join(casos, c, f)))
      .filter((f) => f.endsWith('.md') || f.endsWith('.html')).map((f) => readFileSync(f, 'utf8')).join('\n');
    assert.doesNotMatch(all, /conjunto\.json|variantes\.json|cifra-sin-fuente|pedidos--/);
    const someBrief = readFileSync(join(casos, opaqueId('pedidos--contraste'), 'brief.md'), 'utf8');
    assert.ok(someBrief.endsWith(`${FROZEN_NOTE}\n`), 'el brief del caso no lleva la nota de vista congelada');
    assert.match(someBrief, /^# Brief: pedidos de la semana/);
    assert.doesNotMatch(casos, /golden|caso/, 'la ruta de las carpetas dice que es una medición');
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

// contract: AC-01.pre1 AC-01.pre2 AC-01.post1 AC-01.post4 AC-06.pre1 AC-06.post1 AC-03.post1
test('AC-01 · una orden recorre el conjunto y registra veredicto, nota y defectos de cada pantalla; reanuda sin repetir', async () => {
  const mini = makeMiniSet();
  try {
    const out = join(mini.dir, 'medicion');
    const { meta, results } = await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules, meta: { modelo: 'claude-prueba-1', runner: 'recorded', engine: '6.49.0' } });
    // Una limpia, sus dos variantes y las dos anclas valoradas (la que no está valorada, no).
    assert.deepEqual(results.map((r) => r.id).sort(), ['pedidos', 'pedidos--cifra-sin-fuente', 'pedidos--contraste', 'portada-buena', 'portada-mala']);
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    assert.equal(byId.pedidos.veredicto, 'Approve');
    assert.equal(byId['pedidos--contraste'].total, 31);
    assert.equal(byId['pedidos--contraste'].defectos.length, 1);
    assert.equal(byId['pedidos--contraste'].tipo, 'contraste');
    assert.equal(byId['pedidos--contraste'].elemento, '.nota');
    assert.equal(byId['portada-mala'].valoracion, 'mala');
    for (const r of results) assert.ok(existsSync(join(out, 'revisiones', `${r.id}.md`)), `falta la revisión de ${r.id}`);
    // AC-06: modelo, rúbrica, fecha y tokens.
    assert.deepEqual(meta.modelos, ['claude-prueba-1']);
    assert.equal(meta.rubrica.sha256, rubricVersion().sha256);
    assert.equal(meta.rubrica.version, meta.rubrica.sha256.slice(0, 12));
    assert.equal(meta.encargo.sha256, loadBrief().sha256);
    assert.match(meta.fecha, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(meta.tokens.total, 5 * 1350);
    assert.equal(meta.engine, '6.49.0');
    // La nota de vista congelada va en el brief de cada caso y su huella, en meta.json.
    assert.equal(meta.nota_vista_congelada.sha256.length, 64);
    // UC-13004 AC-03: la huella de las pantallas y los briefs que midió; cambia si cambia un brief.
    assert.equal(meta.conjunto.pantallas_y_briefs, screensFingerprint(mini.set));
    writeFileSync(join(mini.dir, 'limpias/pedidos/brief.md'), `${readFileSync(join(mini.dir, 'limpias/pedidos/brief.md'), 'utf8')}\nUna línea más.\n`);
    assert.notEqual(screensFingerprint(mini.set), meta.conjunto.pantallas_y_briefs);
    // Reanudar: los casos ya medidos no se repiten.
    let calls = 0;
    const counting = async (args) => { calls++; return recordedRunner(mini.recorded)(args); };
    await measure({ set: mini.set, registry: mini.registry, out, runner: counting, rules: fakeRules });
    assert.equal(calls, 0);
    assert.equal(readFileSync(join(out, 'results.jsonl'), 'utf8').trim().split('\n').length, 5);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('medición · un caso sin revisión queda con su error y se vuelve a intentar en la siguiente ejecución', async () => {
  const mini = makeMiniSet();
  try {
    const out = join(mini.dir, 'medicion');
    rmSync(join(mini.recorded, 'portada-buena.md'));
    await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules });
    assert.match(readResults(out).find((r) => r.id === 'portada-buena').error, /sin revisión grabada/);
    writeFileSync(join(mini.recorded, 'portada-buena.md'), review({ veredicto: 'Approve', total: 35 }));
    await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules });
    const again = readResults(out).find((r) => r.id === 'portada-buena');
    assert.equal(again.error, null);
    assert.equal(again.veredicto, 'Approve');
    // Otra rúbrica u otro encargo no se mezclan en la misma carpeta.
    const meta = JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8'));
    writeFileSync(join(out, 'meta.json'), JSON.stringify({ ...meta, encargo: { sha256: 'otro' } }));
    await assert.rejects(measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRules }), /otro encargo, otra rúbrica/);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('medición · sin reglas (sin navegador) cada caso queda marcado sin capturas', async () => {
  const mini = makeMiniSet();
  try {
    const out = join(mini.dir, 'medicion');
    const { results, meta } = await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: null });
    assert.ok(results.every((r) => r.sin_capturas && r.reglas === null));
    assert.equal(meta.casos.sin_capturas, 5);
    // Sin la nota de vista congelada, la medición lo apunta y no se mezcla con otra que la llevaba.
    const plain = join(mini.dir, 'sin-nota');
    const r2 = await measure({ set: mini.set, registry: mini.registry, out: plain, runner: recordedRunner(mini.recorded), rules: null, frozenNote: false });
    assert.equal(r2.meta.nota_vista_congelada, null);
    assert.ok(!readFileSync(join(r2.casos, opaqueId('pedidos'), 'brief.md'), 'utf8').includes(FROZEN_NOTE));
    await assert.rejects(measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: null, frozenNote: false }), /otra nota de vista congelada/);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('revisor por la CLI · lanza claude sin interfaz en la carpeta del caso, solo con lectura, y lee su JSON', async () => {
  const mini = makeMiniSet();
  try {
    // Un «claude» de mentira que apunta sus argumentos y su carpeta, y responde como la CLI.
    const fake = join(mini.dir, 'claude-falso.mjs');
    writeFileSync(fake, `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
writeFileSync(process.env.LLAMADA, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }));
console.log(JSON.stringify({ result: '**Veredicto: Approve** · Total: 33/40', is_error: false, num_turns: 3, total_cost_usd: 0.42,
  modelUsage: { 'claude-x': { inputTokens: 10, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 40 } } }));
`, { mode: 0o755 });
    const record = join(mini.dir, 'llamada.json');
    process.env.LLAMADA = record;
    const r = await cliRunner({ model: 'opus', bin: fake })({ dir: mini.dir, prompt: 'Revisa una pantalla.' });
    const call = JSON.parse(readFileSync(record, 'utf8'));
    assert.equal(call.cwd, (await import('node:fs')).realpathSync(mini.dir));
    for (const flag of ['-p', '--output-format', 'json', '--tools', 'Read,Grep,Glob', '--setting-sources', '--strict-mcp-config', '--no-session-persistence', '--model', 'opus']) {
      assert.ok(call.args.includes(flag), `falta ${flag}`);
    }
    assert.ok(!call.args.some((a) => /Bash|Edit|Write/.test(a)), 'el revisor no puede escribir ni ejecutar');
    assert.equal(r.modelo, 'claude-x');
    assert.deepEqual(r.tokens, { input: 10, output: 20, cache_read: 300, cache_creation: 40, total: 370 });
    assert.equal(r.coste_usd, 0.42);
    assert.equal(parseReview(r.texto).total, 33);
    const broken = await cliRunner({ bin: process.execPath, extraArgs: ['-e', 'process.exit(3)'] })({ dir: mini.dir, prompt: 'x' });
    assert.match(broken.error, /la CLI no devolvió JSON/);
  } finally {
    delete process.env.LLAMADA;
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('orden · measure con revisiones grabadas escribe la medición y su informe', () => {
  const mini = makeMiniSet();
  try {
    const out = join(mini.dir, 'mediciones', 'prueba');
    const r = spawnSync(process.execPath, [join(repoRoot, 'scripts/design-golden/golden.mjs'), 'measure', '--set', mini.dir, '--out', out, '--runner', 'recorded', '--recorded', mini.recorded, '--playwright', join(mini.dir, 'no-hay-playwright')], { encoding: 'utf8', cwd: mini.dir });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const f of ['meta.json', 'results.jsonl', 'report.md', 'metricas.json']) assert.ok(existsSync(join(out, f)), `falta ${f}`);
    assert.match(r.stdout, /falsas alarmas 0\/1 · detección de la verificación 2\/2 · del revisor solo 2\/2/);
    const again = spawnSync(process.execPath, [join(repoRoot, 'scripts/design-golden/golden.mjs'), 'report', '--set', mini.dir, '--from', out], { encoding: 'utf8' });
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /primera medición/);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

// ── UC-13303 (US-133): la medición con la lista de comprobación ────────────

const TOTAL_ROW = { 'F-15': { resultado: 'no cumple', zona: '`#total .importe`', porque: 'El total de 2.400 € no sale del brief.' } };

async function measureWithList(reviews) {
  const mini = makeMiniSet({ reviews });
  const out = join(mini.dir, 'medicion');
  const { results } = await measure({ set: mini.set, registry: mini.registry, out, runner: recordedRunner(mini.recorded), rules: fakeRulesWithVerify });
  return { mini, out, results, byId: Object.fromEntries(results.map((r) => [r.id, r])) };
}

// contract: AC-01.pre1 AC-01.post1
test('UC-13303 AC-01 · cada caso lleva su lista y su línea registra el veredicto calculado, lo que no cumple, lo sin justificar y las dos notas', async () => {
  const { mini, byId } = await measureWithList({
    // El revisor escribe «Block», pero todo cumple: cuenta el calculado.
    pedidos: checklistReview({ extra: '**Total: 12/40 · Veredicto: Block**' }),
    'pedidos--contraste': checklistReview(),
    'pedidos--cifra-sin-fuente': checklistReview({ marks: TOTAL_ROW }),
    'portada-buena': checklistReview(),
    // Un «no cumple» sin zona: sin justificar, no cuenta.
    'portada-mala': checklistReview({ marks: { 'F-17': { resultado: 'no cumple', zona: '—', porque: 'Desalineado.' } } }),
  });
  try {
    const clean = byId.pedidos;
    assert.equal(clean.formato, 'lista');
    assert.equal(clean.veredicto, 'Approve');
    assert.equal(clean.veredicto_revisor, 'Block');
    assert.deepEqual([clean.tarea, clean.estetica, clean.total], [20, 20, 40]);
    assert.deepEqual([clean.fallan, clean.sin_justificar, clean.sin_revisar], [[], [], []]);
    // La regla de contraste salta en la variante: la decide la medición.
    const contrast = byId['pedidos--contraste'];
    assert.equal(contrast.veredicto, 'Needs changes');
    assert.deepEqual(contrast.fallan, ['F-07']);
    assert.equal(contrast.estetica, 18, 'criterio 5: F-07 no cumple y F-20 cumple → round(2,5) = 3');
    assert.deepEqual(contrast.hallazgos_reglas, [{ regla: 'contraste', selector: 'p.nota', ancho: 1440 }]);
    const figure = byId['pedidos--cifra-sin-fuente'];
    assert.equal(figure.veredicto, 'Block', 'F-15 es esencial');
    assert.deepEqual(figure.fallan, ['F-15']);
    assert.deepEqual(byId['portada-mala'].sin_justificar, ['F-17']);
    assert.equal(byId['portada-mala'].veredicto, 'Approve');
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

// contract: AC-02.pre1 AC-02.post1 AC-02.post2
test('UC-13303 AC-02 · detección de la verificación entera y, aparte, la del revisor solo; una observación no cuenta', async () => {
  const { mini, results } = await measureWithList({
    pedidos: checklistReview(),
    // La regla salta y el revisor no la nombra: la detecta la verificación, no el revisor.
    'pedidos--contraste': checklistReview(),
    // El revisor nombra la cifra en un punto que no cumple: la detectan los dos.
    'pedidos--cifra-sin-fuente': checklistReview({ marks: TOTAL_ROW }),
    'portada-buena': checklistReview(),
    'portada-mala': checklistReview(),
  });
  try {
    const m = computeMetrics(results, mini.set.catalog);
    const byId = Object.fromEntries(m.deteccion.variantes.map((v) => [v.id, v]));
    assert.equal(byId['pedidos--contraste'].verificacion, true);
    assert.equal(byId['pedidos--contraste'].revisor, 'no detectado');
    assert.equal(byId['pedidos--cifra-sin-fuente'].verificacion, true);
    assert.equal(byId['pedidos--cifra-sin-fuente'].revisor, 'detectado');
    assert.deepEqual([m.deteccion_verificacion.n, m.deteccion_verificacion.de], [2, 2]);
    assert.deepEqual([m.deteccion.n, m.deteccion.de], [1, 2]);
    assert.equal(m.regla_bloqueo.deteccion, 'verificacion');
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
  // La cifra solo en «Observaciones»: el veredicto es Approve y no la detecta nadie.
  const obs = await measureWithList({
    pedidos: checklistReview(),
    'pedidos--contraste': checklistReview(),
    'pedidos--cifra-sin-fuente': checklistReview({ observaciones: ['El total de 2.400 € no sale del brief.'] }),
    'portada-buena': checklistReview(),
    'portada-mala': checklistReview(),
  });
  try {
    const m = computeMetrics(obs.results, obs.mini.set.catalog);
    const v = m.deteccion.variantes.find((x) => x.id === 'pedidos--cifra-sin-fuente');
    assert.equal(obs.byId['pedidos--cifra-sin-fuente'].veredicto, 'Approve');
    assert.deepEqual([v.verificacion, v.revisor], [false, 'no detectado']);
  } finally {
    rmSync(obs.mini.dir, { recursive: true, force: true });
  }
});

test('UC-13303 · las revisiones de antes, sin lista, se siguen leyendo con su veredicto escrito', () => {
  const old = parseReview(review({ veredicto: 'Needs changes', total: 30, defectos: [['Media', '.nota', 'Contraste bajo', 'x']] }), { lista: { puntos: [] } });
  assert.equal(old.formato, 'rubrica');
  assert.equal(old.veredicto, 'Needs changes');
});

test('UC-13303 · una revisión con la lista sin veredicto se repite una vez y suma sus tokens', async () => {
  const mini = makeMiniSet({ reviews: { pedidos: checklistReview(), 'pedidos--contraste': checklistReview(), 'pedidos--cifra-sin-fuente': checklistReview(), 'portada-buena': checklistReview(), 'portada-mala': checklistReview() } });
  const calls = {};
  // La primera vez deja sin revisar F-15 (esencial); la segunda, completa.
  const runner = async ({ caso }) => {
    calls[caso.id] = (calls[caso.id] || 0) + 1;
    const texto = caso.id === 'pedidos' && calls[caso.id] === 1
      ? checklistReview({ marks: { 'F-15': { resultado: 'no aplica', zona: '—', porque: 'No hace falta.' } } })
      : checklistReview();
    return { texto, modelo: 'claude-prueba-1', tokens: { input: 10, output: 5, cache_read: 100, cache_creation: 0, total: 115 }, coste_usd: 0.5, segundos: 3 };
  };
  try {
    const { results } = await measure({ set: mini.set, registry: mini.registry, out: join(mini.dir, 'medicion'), runner, rules: fakeRulesWithVerify });
    const clean = results.find((r) => r.id === 'pedidos');
    assert.equal(calls.pedidos, 2);
    assert.equal(clean.intentos, 2);
    assert.equal(clean.veredicto, 'Approve');
    assert.equal(clean.tokens.total, 230);
    assert.equal(clean.coste_usd, 1);
    assert.equal(results.find((r) => r.id === 'portada-buena').intentos, 1);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('UC-13303 · una limpia que sigue sin veredicto cuenta como falsa alarma, y sus variantes se siguen comparando', async () => {
  const noVerdict = checklistReview({ marks: { 'F-15': { resultado: 'no aplica', zona: '—', porque: 'No hace falta.' } } });
  const { mini, results } = await measureWithList({
    pedidos: noVerdict, 'pedidos--contraste': checklistReview(), 'pedidos--cifra-sin-fuente': checklistReview({ marks: TOTAL_ROW }),
    'portada-buena': checklistReview(), 'portada-mala': checklistReview(),
  });
  try {
    const m = computeMetrics(results, mini.set.catalog);
    assert.deepEqual([m.falsas_alarmas.n, m.falsas_alarmas.de], [1, 1]);
    const figure = m.deteccion.variantes.find((v) => v.id === 'pedidos--cifra-sin-fuente');
    assert.equal(figure.revisor, 'detectado', 'no queda dudosa por falta de veredicto de la limpia');
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('UC-13303 · un hallazgo de la regla que el brief justifica no cuenta como detección', async () => {
  const justified = checklistReview({ marks: {
    'F-07': { resultado: 'no aplica', zona: '—', porque: 'El brief lo pide: «qué pedidos faltan por confirmar».' },
    'F-17': { resultado: 'no cumple', zona: '`#total`', porque: 'La fila del total baja 4 px.' },
  } });
  const { mini, results, byId } = await measureWithList({
    pedidos: checklistReview(), 'pedidos--contraste': justified, 'pedidos--cifra-sin-fuente': checklistReview(),
    'portada-buena': checklistReview(), 'portada-mala': checklistReview(),
  });
  try {
    assert.equal(byId['pedidos--contraste'].veredicto, 'Needs changes');
    assert.deepEqual(byId['pedidos--contraste'].reglas_que_fallan, []);
    const v = computeMetrics(results, mini.set.catalog).deteccion.variantes.find((x) => x.id === 'pedidos--contraste');
    assert.deepEqual([v.reglas, v.verificacion], [false, false]);
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('UC-13303 · reparse vuelve a leer las revisiones guardadas con la medición de las reglas, sin revisor', async () => {
  const { mini, out } = await measureWithList({
    pedidos: checklistReview(), 'pedidos--contraste': checklistReview(), 'pedidos--cifra-sin-fuente': checklistReview({ marks: TOTAL_ROW }),
    'portada-buena': checklistReview(), 'portada-mala': checklistReview(),
  });
  try {
    assert.ok(existsSync(join(out, 'reglas', 'pedidos--contraste.json')), 'guarda la medición de las reglas del caso');
    // Se estropea lo calculado y reparse lo rehace.
    const file = join(out, 'results.jsonl');
    writeFileSync(file, readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.stringify({ ...JSON.parse(l), veredicto: 'Approve', fallan: [] })).join('\n') + '\n');
    const lines = reparse({ set: mini.set, registry: mini.registry, out });
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    assert.equal(byId['pedidos--contraste'].veredicto, 'Needs changes');
    assert.deepEqual(byId['pedidos--contraste'].fallan, ['F-07']);
    assert.equal(byId['pedidos--cifra-sin-fuente'].veredicto, 'Block');
    assert.deepEqual(readResults(out).map((r) => r.id).sort(), lines.map((l) => l.id).sort());
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});

test('UC-13303 · una respuesta en prosa, sin puntos ni veredicto, se repite y, si sigue igual, cuenta como lista sin marcar', async () => {
  const mini = makeMiniSet({ reviews: { pedidos: 'No he podido revisar la pantalla.', 'pedidos--contraste': checklistReview(), 'pedidos--cifra-sin-fuente': checklistReview(), 'portada-buena': checklistReview(), 'portada-mala': checklistReview() } });
  try {
    const { results } = await measure({ set: mini.set, registry: mini.registry, out: join(mini.dir, 'medicion'), runner: recordedRunner(mini.recorded), rules: fakeRulesWithVerify });
    const clean = results.find((r) => r.id === 'pedidos');
    assert.deepEqual([clean.intentos, clean.formato, clean.veredicto], [2, 'lista', null]);
    assert.ok(clean.sin_revisar.includes('F-15'));
    const m = computeMetrics(results, mini.set.catalog);
    assert.deepEqual([m.falsas_alarmas.n, m.falsas_alarmas.de], [1, 1], 'cuenta como falsa alarma, no sale de la cuenta');
  } finally {
    rmSync(mini.dir, { recursive: true, force: true });
  }
});
