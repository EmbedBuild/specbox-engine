/**
 * UC-14101 (US-141): «Lo que se rehúsa» versionado y el vocabulario de la rúbrica.
 *
 * - AC-01: la lista de «Lo que se rehúsa» lleva su versión, y cada entrada su fecha y su fuente.
 * - AC-02: cada cambio de la lista queda en su historial con la versión, la fecha y el motivo; la versión
 *   de la cabecera es la última del historial.
 * - AC-03: la rúbrica, la guía de dirección, el encargo del revisor y las superficies no incluyen
 *   ninguna frase aspiracional de gusto de la lista vigilada; la guía registra las frases quitadas, y
 *   cada una está en la lista, así que no puede volver.
 *
 * Ejecutar: node --test tests/design-review/vocabulario.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const REF = resolve(ROOT, '.claude/skills/design-review/reference');
const read = (name) => readFileSync(resolve(REF, name), 'utf8');

// Frases de gusto aspiracional: describen la calidad que se espera en vez de una decisión que se
// comprueba, y repetidas en cada encargo empujan todos los diseños hacia el mismo aspecto.
const WATCHED = [
  'memorables?', 'ambicios[oa]s?', 'premium', 'elegantes?', 'sofisticad[oa]s?', 'audaz', 'audaces',
  'atrevid[oa]s?', 'impactantes?', 'espectacular(?:es)?', 'impresionantes?', 'deslumbrantes?',
  'inolvidables?', 'exquisit[oa]s?', 'bonit[oa]s?', 'bell[oa]s?', 'icónic[oa]s?', 'calidad de museo',
  'de primer nivel', 'con personalidad', 'que enamore', 'wow', 'museum quality', 'stunning',
  'beautiful', 'delightful', 'world-class',
  // El bloque «Visual Direction» de la guía va en inglés.
  'bold', 'elegant', 'sophisticated', 'ambitious', 'iconic', 'polished', 'striking', 'sleek', 'gorgeous',
];

const WATCHED_FILES = ['rubric.md', 'direction.md', 'reviewer-brief.md', 'surfaces.md'];
const REGISTRY = '## Frases de gusto que se quitaron';

const watchedRegex = (source) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${source.replace(/ /g, '\\s+')})(?![\\p{L}\\p{N}])`, 'iu');

function findWatched(text) {
  const hits = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const source of WATCHED) {
      const m = line.match(watchedRegex(source));
      if (m) { hits.push({ line: i + 1, phrase: m[0] }); continue; }
      // Una frase de varias palabras puede quedar partida entre esta línea y la siguiente.
      if (source.includes(' ') && i + 1 < lines.length) {
        const next = lines[i + 1].replace(/^\s*>?\s*/, '');
        const j = `${line} ${next}`.match(watchedRegex(source));
        if (j && !watchedRegex(source).test(next)) hits.push({ line: i + 1, phrase: j[0].replace(/\s+/g, ' ') });
      }
    }
  });
  return hits;
}

/**
 * En la sección del registro las frases solo se pueden nombrar citadas entre «»: se quitan las citas
 * y el resto de la sección se vigila como cualquier otro texto.
 */
function withoutRegistry(md) {
  const start = md.indexOf(REGISTRY);
  if (start === -1) return md;
  const next = md.indexOf('\n## ', start + REGISTRY.length);
  const end = next === -1 ? md.length : next;
  return md.slice(0, start) + md.slice(start, end).replace(/«[^»\n]*»/g, '«»') + md.slice(end);
}

function registryRows(md) {
  const start = md.indexOf(REGISTRY);
  if (start === -1) return [];
  const next = md.indexOf('\n## ', start + REGISTRY.length);
  const section = md.slice(start, next === -1 ? md.length : next);
  return section.split('\n')
    .filter((l) => l.startsWith('| «'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
}

function tableRows(section) {
  return section.split('\n').filter((l) => /^\|\s*[^-\s|]/.test(l)).slice(1)
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
}

function sections(md) {
  const out = {};
  const parts = md.split(/\n(?=## )/);
  for (const part of parts) {
    const title = part.match(/^## (.+)/)?.[1];
    if (title) out[title.trim()] = part;
  }
  return out;
}

const GROUPS = ['Paletas', 'Tipografía', 'Estructura', 'Superficies', 'Texto', 'Movimiento'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

test('UC-14101 AC-01: la lista lleva su versión, y cada entrada su identificador, su fecha y su fuente', () => {
  const md = read('defaults.md');
  const header = md.match(/\*\*Versión (\d+)\*\*, del (\d{4}-\d{2}-\d{2})/);
  assert.ok(header, 'la cabecera no dice la versión y su fecha');
  const all = sections(md);
  const ids = [];
  for (const group of GROUPS) {
    const section = all[group];
    assert.ok(section, `falta el grupo ${group}`);
    // Una entrada suelta en lista no tendría fecha ni fuente.
    assert.equal(section.split('\n').filter((l) => /^\s*- /.test(l)).length, 0, `${group}: entrada sin fecha ni fuente`);
    const rows = tableRows(section);
    assert.ok(rows.length > 0, `${group} no tiene entradas`);
    for (const [id, entrada, desde, fuente] of rows) {
      assert.match(id, /^R-\d{2}$/, `${group}: identificador «${id}»`);
      assert.ok(entrada?.length > 5, `${id}: sin texto`);
      assert.match(desde ?? '', DATE, `${id}: sin fecha de entrada`);
      assert.ok(fuente?.length > 0, `${id}: sin fuente`);
      ids.push(id);
    }
  }
  // Sin mínimo de entradas: «Cómo se cambia» permite retirar una que deje de ser un default.
  assert.equal(new Set(ids).size, ids.length, 'hay identificadores repetidos');
});

test('UC-14101 AC-02: cada cambio está en el historial con versión, fecha y motivo, y la cabecera es la última', () => {
  const md = read('defaults.md');
  const historial = sections(md)['Historial'];
  assert.ok(historial, 'falta el historial');
  const rows = tableRows(historial);
  assert.ok(rows.length >= 2, 'el historial no tiene las dos versiones');
  rows.forEach(([version, fecha, cambio, motivo], i) => {
    assert.equal(Number(version), i + 1, `versión ${version} fuera de orden`);
    assert.match(fecha ?? '', DATE, `versión ${version}: sin fecha`);
    assert.ok(cambio?.length > 10, `versión ${version}: sin cambio`);
    assert.ok(motivo?.length > 10, `versión ${version}: sin motivo`);
  });
  const [, version, fecha] = md.match(/\*\*Versión (\d+)\*\*, del (\d{4}-\d{2}-\d{2})/);
  const last = rows.at(-1);
  assert.equal(version, last[0], 'la versión de la cabecera no es la última del historial');
  assert.equal(fecha, last[1], 'la fecha de la cabecera no es la de la última versión');
});

test('UC-14101 AC-03: la rúbrica y la guía de dirección no incluyen ninguna frase aspiracional vigilada', () => {
  for (const name of WATCHED_FILES) {
    const hits = findWatched(withoutRegistry(read(name)));
    assert.deepEqual(hits, [], `${name}: ${hits.map((h) => `«${h.phrase}» (línea ${h.line})`).join(', ')}`);
  }
});

test('UC-14101 AC-03: la guía registra las frases quitadas, con fecha, y cada una sigue vigilada', () => {
  const rows = registryRows(read('direction.md'));
  assert.ok(rows.length >= 2, 'la guía no registra las frases quitadas');
  for (const [frase, donde, ahora, fecha] of rows) {
    const phrase = frase.replace(/^«|»$/g, '');
    assert.ok(WATCHED.some((s) => watchedRegex(s).test(phrase)), `«${phrase}» no está en la lista vigilada`);
    assert.ok(donde?.length > 0 && ahora?.length > 0, `«${phrase}»: falta dónde estaba o qué dice ahora`);
    assert.deepEqual(findWatched(ahora), [], `«${phrase}»: el texto nuevo trae otra frase vigilada`);
    assert.match(fecha ?? '', DATE, `«${phrase}»: sin fecha`);
  }
});

test('UC-14101 AC-03: la vigilancia detecta la frase en cualquier forma y no confunde palabras que la contienen', () => {
  assert.deepEqual(findWatched('Un solo elemento Memorable con sentido').map((h) => h.phrase), ['Memorable']);
  assert.deepEqual(findWatched('una dirección ambiciosa').map((h) => h.phrase), ['ambiciosa']);
  assert.deepEqual(findWatched('the best designs are museum quality').map((h) => h.phrase), ['museum quality']);
  // «bello» dentro de «cabellos» o «embellecido» no es la frase.
  assert.deepEqual(findWatched('los cabellos y el embellecido'), []);
  assert.deepEqual(findWatched('Un color, un significado.'), []);
  // Partida entre dos líneas (también en una cita «>») sigue siendo la frase (evaluador de UC-14101).
  assert.deepEqual(findWatched('los mejores tienen calidad de\nmuseo, como pide').map((h) => h.phrase), ['calidad de museo']);
  assert.deepEqual(findWatched('> are museum\n> quality').map((h) => [h.line, h.phrase]), [[1, 'museum quality']]);
});

test('UC-14101 AC-03: en el registro solo se pueden nombrar citadas; fuera de las comillas se vigilan', () => {
  const md = read('direction.md');
  assert.deepEqual(findWatched(withoutRegistry(md)), []);
  const conAñadido = `${md.trimEnd()}\n\nUna pieza memorable y audaz.\n`;
  assert.deepEqual(findWatched(withoutRegistry(conAñadido)).map((h) => h.phrase), ['memorable', 'audaz']);
});
