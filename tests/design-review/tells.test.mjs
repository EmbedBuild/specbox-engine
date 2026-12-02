/**
 * UC-14102 (US-141): las marcas de «Lo que se rehúsa» se cuentan por pantalla.
 *
 * - AC-01: la verificación cuenta las marcas presentes en la pantalla y el informe muestra el número y
 *   cuáles son.
 * - AC-02: con 3 marcas o más, aviso de pantalla de plantilla; con menos, las marcas listadas sin aviso.
 * - AC-03: una marca que pide el brief o el sistema de diseño no cuenta y aparece como «pedida por el
 *   brief».
 *
 * Ejecutar: node --test tests/design-review/tells.test.mjs
 * La prueba con navegador necesita Playwright (SPECBOX_PLAYWRIGHT o el del proyecto).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NO_DETECTOR, REQUESTED, TEMPLATE_THRESHOLD, countMarks, detectMarks, marksFromFindings, readEntries,
  readSystem, requestedMarks,
} from '../../.claude/skills/design-review/scripts/tells.mjs';
import { loadPlaywright, verify } from '../../.claude/skills/design-review/scripts/verify.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const script = join(repoRoot, '.claude/skills/design-review/scripts/verify.mjs');
const fixtures = join(repoRoot, 'tests/design-review/fixtures');
const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT o el del proyecto)' };

/** Señales de una pantalla sin ninguna marca. */
const NEUTRAL = {
  fondo: [255, 255, 255], acentos: [[30, 35, 41]], degradados: [], fuentes: { titulos: ['georgia'], familias: ['georgia'] },
  mono: { titulos: 0, otros: 0 }, acentoTitular: [], rotulador: 0, tarjetas: 0, numeracion: 0,
  sombras: { elementos: 0, valores: 0, radios: 0, gris: false }, sombraDura: 0, vidrio: 0, inventado: [], flechas: 0,
  puntos: 0, puntosEjemplo: [], rayas: 0, vagos: [], mismaEntrada: 0, escala0: false,
};
const ids = (marks) => marks.map((m) => m.id);

test('UC-14102: las entradas se leen de la lista «Lo que se rehúsa», con su identificador', () => {
  const entries = readEntries();
  assert.equal(Object.keys(entries).length, 32);
  assert.match(entries['R-07'], /Inter, Roboto, Arial o Space Grotesk/);
  // Las que no tienen detector existen en la lista: el revisor las mira en la captura.
  for (const id of NO_DETECTOR) assert.ok(entries[id], id);
});

test('UC-14102 AC-01: las señales de la página se convierten en las marcas de su entrada', () => {
  assert.deepEqual(detectMarks(NEUTRAL), []);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, fondo: [244, 241, 234], acentos: [[217, 119, 87]] })), ['R-01']);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, fondo: [12, 12, 14], acentos: [[163, 230, 53], [163, 230, 53]] })), ['R-02']);
  // Un solo botón rojo de borrar en modo oscuro, o el ácido junto a otro color con tono, no son R-02.
  assert.deepEqual(detectMarks({ ...NEUTRAL, fondo: [12, 12, 14], acentos: [[220, 38, 38]] }), []);
  assert.deepEqual(detectMarks({ ...NEUTRAL, fondo: [12, 12, 14], acentos: [[163, 230, 53], [163, 230, 53], [37, 99, 235]] }), []);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, fondo: [245, 241, 234], acentos: [[176, 137, 71]] })), ['R-03']);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, degradados: [[[79, 70, 229], [139, 92, 246]]] })), ['R-04']);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, fuentes: { titulos: ['inter'], familias: ['inter'] } })), ['R-07']);
  assert.deepEqual(ids(detectMarks({ ...NEUTRAL, fuentes: { titulos: ['fraunces'], familias: ['fraunces', 'georgia'] } })), ['R-08']);
  const many = detectMarks({ ...NEUTRAL, tarjetas: 3, numeracion: 3, sombraDura: 1, vidrio: 1, flechas: 2, puntos: 1, rayas: 1,
    vagos: ['Enviar'], inventado: ['acme'], mismaEntrada: 3, escala0: true });
  assert.deepEqual(ids(many), ['R-12', 'R-14', 'R-18', 'R-20', 'R-23', 'R-24', 'R-25', 'R-26', 'R-27', 'R-28', 'R-30']);
  // Dos familias, o una que no es de las de siempre, no son R-07; dos tarjetas no son una rejilla.
  assert.deepEqual(detectMarks({ ...NEUTRAL, fuentes: { titulos: ['inter'], familias: ['inter', 'georgia'] }, tarjetas: 2 }), []);
});

test('UC-14102 AC-01: las reglas que verify ya mide cuentan como su marca, sin las de las interacciones', () => {
  const marks = marksFromFindings([
    { regla: 'eyebrow' }, { regla: 'eyebrow' }, { regla: 'borde-lateral', interaccion: 'I-01' },
    { regla: 'movimiento-reducido', detalle: 'transition opacity de 200 ms sigue activa' },
    { regla: 'movimiento-reducido', detalle: 'animation brillo de 1500 ms en bucle sigue activa' },
    { regla: 'contraste' },
  ]);
  assert.deepEqual(marks.map((m) => [m.id, m.detalle]), [
    ['R-09', '2 hallazgos de la regla eyebrow'],
    ['R-32', '1 hallazgo de la regla movimiento-reducido'],
  ]);
});

test('UC-14102 AC-02: con 3 marcas o más hay aviso de plantilla; con menos, se listan sin aviso', () => {
  const entries = readEntries();
  const dos = countMarks({ marks: [{ id: 'R-24', detalle: 'a' }, { id: 'R-07', detalle: 'b' }], entries });
  assert.equal(dos.total, 2);
  assert.equal(dos.aviso, null);
  // AC-01: el número y cuáles son, en orden, con el texto de su entrada.
  assert.deepEqual(dos.lista.map((m) => m.id), ['R-07', 'R-24']);
  assert.equal(dos.lista[0].entrada, entries['R-07']);
  const tres = countMarks({ marks: [{ id: 'R-24', detalle: 'a' }, { id: 'R-07', detalle: 'b' }, { id: 'R-09', detalle: 'c' }], entries });
  assert.equal(TEMPLATE_THRESHOLD, 3);
  assert.equal(tres.total, 3);
  assert.match(tres.aviso, /pantalla de plantilla: 3 marcas/);
  // La misma entrada dos veces (señal y regla) es una marca.
  assert.equal(countMarks({ marks: [{ id: 'R-09', detalle: 'a' }, { id: 'R-09', detalle: 'b' }], entries }).total, 1);
});

test('UC-14102 AC-03: lo que pide el brief o el sistema de diseño no cuenta y sale como «pedida por el brief»', () => {
  const brief = [
    '# Brief', '', '## Marcas pedidas', '',
    '| Entrada | Frase que lo pide |', '|---|---|',
    '| R-25 | «Cada fila dice evento · fecha · circuito, como en el cartel» |',
    '| R-24 | sin frase: no vale |', '',
    '## Restricciones técnicas', '- R-09 «esto ya no es la sección»',
  ].join('\n');
  const requested = requestedMarks(brief);
  assert.deepEqual([...requested.keys()], ['R-25']);
  const dir = mkdtempSync(join(tmpdir(), 'tells-'));
  try {
    const tokens = join(dir, 'design-system.tokens.json');
    writeFileSync(tokens, JSON.stringify({ type: { families: { sans: '"Inter", system-ui, sans-serif' } }, color: { tokens: [{ value: { light: '#FFFFFF' } }] } }));
    const system = readSystem(dir);
    assert.ok(system.fonts.has('inter'));
    const r = countMarks({
      marks: [{ id: 'R-25', detalle: 'puntos' }, { id: 'R-07', detalle: 'inter', familia: 'inter' }, { id: 'R-24', detalle: 'flecha' }],
      requested, system,
    });
    assert.equal(r.total, 1);
    assert.deepEqual(r.lista.map((m) => m.id), ['R-24']);
    assert.deepEqual(r.pedidas.map((p) => [p.id, p.motivo, p.fuente]), [
      ['R-07', REQUESTED, 'sistema de diseño'],
      ['R-25', REQUESTED, 'brief'],
    ]);
    assert.equal(r.pedidas[1].frase, 'Cada fila dice evento · fecha · circuito, como en el cartel');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('UC-14102 AC-01, AC-02 y AC-03: verify cuenta las marcas de la pantalla, avisa y deja aparte las pedidas', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  try {
    // La pantalla de plantilla: cinco marcas y el aviso, en el informe y en la consola.
    const res = spawnSync(process.execPath, [script, join(fixtures, 'plantilla.html'), '--out', out, '--name', 'p',
      '--widths', '1440,390', '--no-axe', '--playwright', process.env.SPECBOX_PLAYWRIGHT || ''], { encoding: 'utf8', cwd: out });
    assert.equal(res.status, 0, res.stderr);
    const r = JSON.parse(readFileSync(join(out, 'p-verify.json'), 'utf8'));
    assert.deepEqual(r.marcas.lista.map((m) => m.id), ['R-07', 'R-09', 'R-20', 'R-24', 'R-25']);
    assert.equal(r.marcas.total, 5);
    assert.equal(r.resumen.marcas, 5);
    assert.match(r.marcas.aviso, /pantalla de plantilla/);
    assert.match(res.stdout, /marcas de «Lo que se rehúsa»: 5 \(R-07: toda la pantalla en inter;/);
    assert.match(res.stdout, /aviso: pantalla de plantilla: 5 marcas/);

    // Con el brief que pide tres y el sistema que trae Inter: quedan una, sin aviso.
    const brief = join(out, 'brief.md');
    writeFileSync(brief, ['# Brief', '', '## Marcas pedidas', '',
      '| Entrada | Frase que lo pide |', '|---|---|',
      '| R-20 | «La caja lleva la sombra dura de la marca» |',
      '| R-24 | «El enlace acaba en flecha, como en el resto del sitio» |',
      '| R-25 | «Equipo, tareas y fecha en una línea» |', ''].join('\n'));
    const tokens = join(out, 'tokens.json');
    writeFileSync(tokens, JSON.stringify({ type: { families: { sans: 'Inter, sans-serif' } } }));
    const p = await verify({ target: join(fixtures, 'plantilla.html'), out, name: 'q', widths: [1440], axe: false, brief, tokens,
      playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual(p.marcas.lista.map((m) => m.id), ['R-09']);
    assert.equal(p.marcas.aviso, null);
    assert.deepEqual(p.marcas.pedidas.map((x) => [x.id, x.motivo, x.fuente]), [
      ['R-07', REQUESTED, 'sistema de diseño'],
      ['R-20', REQUESTED, 'brief'],
      ['R-24', REQUESTED, 'brief'],
      ['R-25', REQUESTED, 'brief'],
    ]);

    // Una pantalla sin marcas: cero y sin aviso.
    const limpia = await verify({ target: join(fixtures, 'limpia.html'), out, name: 'l', widths: [1440], axe: false,
      playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.deepEqual([limpia.marcas.total, limpia.marcas.aviso, limpia.marcas.lista], [0, null, []]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// Evaluador de UC-14102: una pantalla normal no cuenta marcas que no tiene.
test('UC-14102 AC-01 (evaluador): ni bandas de página, ni cursivas, ni líneas de 1 px, ni sombras suaves cuentan', needsPlaywright, async () => {
  const out = mkdtempSync(join(tmpdir(), 'verify-'));
  const run = (target, name) => verify({ target, out, name, widths: [1440], axe: false, playwright: process.env.SPECBOX_PLAYWRIGHT });
  try {
    // Bandas con imagen, la línea de la cabecera, una sombra suave en capas, cursivas y un contador gris.
    const normal = await run(join(fixtures, 'normal.html'), 'n');
    assert.deepEqual(normal.marcas.lista, [], JSON.stringify(normal.marcas.lista));
    // La rejilla de tarjetas iguales sí, y sola no da aviso.
    const tarjetas = await run(join(fixtures, 'tarjetas.html'), 't');
    assert.deepEqual(tarjetas.marcas.lista.map((m) => m.id), ['R-12']);
    assert.equal(tarjetas.marcas.aviso, null);
    // Una pantalla real de la prueba UC-9001 en la que los revisores no vieron ninguna marca.
    const v4 = await run(join(repoRoot, 'doc/research/design-review-benchmark/variantes/P2-V4.html'), 'v4');
    assert.deepEqual(v4.marcas.lista, [], JSON.stringify(v4.marcas.lista));
    // Si el fichero de --tokens no existe, lo dice.
    const sinTokens = await verify({ target: join(fixtures, 'limpia.html'), out, name: 's', widths: [1440], axe: false,
      tokens: join(out, 'no-existe.json'), playwright: process.env.SPECBOX_PLAYWRIGHT });
    assert.match(sinTokens.marcas.tokens_no_encontrados, /no existe .*no-existe\.json/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
