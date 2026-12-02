#!/usr/bin/env node
// /design-review: la lista de comprobación de cada pantalla (US-133 · UC-13301).
//
// El brief lleva una sección «## Lista de comprobación» con una tabla:
//
//   | Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
//   | C-01  | 2        | pregunta 1 | sí    | …                | «¿Quién falta…?» |
//
// - «Sale de» admite cinco partes: `pregunta N`, `pieza N` (o `pieza` si el brief cuenta sus piezas en
//   prosa), `dato`, `estado` y `restricción`.
// - «Frase del brief» es una cita literal del brief, fuera de la propia lista; se busca con los
//   espacios, las comillas y las negritas normalizados.
// - Las preguntas del brief son las líneas con «?» de su sección «Quién la usa…» (o «Quién la
//   visita…»), numeradas o con viñetas.
//
// Los puntos fijos de cada plataforma no se escriben en el brief: viven en la tabla «Puntos fijos» de
// reference/rubric.md y se añaden solos a la lista completa. Los que llevan una regla de verify.mjs
// (RULES) o de flutter-rules.mjs (FLUTTER_RULES) los decide la medición, no el revisor.
//
// Interacciones (UC-13404): el brief puede nombrar hasta 3 en su sección «## Interacciones», con la
// tabla | Interacción | Acción | Elemento | (acción: clic, foco o encima; elemento: un selector CSS).
// verify.mjs captura la pantalla después de cada una y la lista completa lleva un punto por cada una
// (I-01…), que juzga el revisor sobre esa captura.
//
// Uso:
//   node checklist.mjs check <brief.md> [--platform web|flutter]   → sale con 1 si la lista no pasa
//   node checklist.mjs list  <brief.md> [--platform web|flutter]   → JSON de la lista completa
//
// Sin dependencias. Salida: 0 la lista pasa · 1 no pasa, o error de uso (como los demás guiones).

import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MAX_POINTS = 20;
export const MAX_INTERACTIONS = 3;
export const INTERACTION_ACTIONS = ['clic', 'foco', 'encima'];
export const PLATFORMS = ['web', 'flutter'];
export const SOURCE_KINDS = ['pregunta', 'pieza', 'dato', 'estado', 'restricción'];
/** Criterios de tarea: los que mueven el veredicto (1 especificidad, 2 jerarquía, 6 estados, 7 responsive). */
export const TASK_CRITERIA = [1, 2, 6, 7];
/** Criterios de estética: solo dan nota (3 tells, 4 tipografía, 5 color, 8 movimiento). */
export const AESTHETIC_CRITERIA = [3, 4, 5, 8];

const RUBRIC_PATH = join(dirname(fileURLToPath(import.meta.url)), '../reference/rubric.md');

// ── Texto ────────────────────────────────────────────────────────────────

/** Normaliza para comparar frases: comillas tipográficas, negritas, código y espacios. */
export function normalizeText(s) {
  return String(s ?? '')
    .replace(/[«»“”„]/g, '"')
    .replace(/[‘’‚]/g, "'")
    .replace(/\*\*|__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Quita las comillas que envuelven una cita («…» o "…"), si las hay. */
function unquote(s) {
  const t = normalizeText(s);
  const m = /^"(.*)"$/.exec(t);
  return m ? m[1].trim() : t;
}

/** Secciones de segundo nivel: [{title, start, end, body}] con las líneas de cada una. */
function sections(md) {
  const lines = String(md ?? '').split('\n');
  const out = [];
  let fence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && /^## /.test(line)) {
      if (out.length) out[out.length - 1].end = i;
      out.push({ title: line.replace(/^##\s+/, '').trim(), start: i, end: lines.length });
    }
  });
  return out.map((s) => ({ ...s, lines: lines.slice(s.start + 1, s.end) }));
}

function findSection(md, re) {
  return sections(md).find((s) => re.test(s.title)) ?? null;
}

const CHECKLIST_TITLE = /^lista de comprobaci[oó]n\b/i;
const INTERACTIONS_TITLE = /^interacciones\b/i;
const QUESTIONS_TITLE = /^qui[eé]n la (usa|visita)\b/i;
const PIECES_TITLE = /^((pantalla|p[aá]gina) a construir|qu[eé] ense[nñ]a la pantalla)\b/i;

/** El brief sin su sección «Lista de comprobación»: lo que una frase tiene que citar. */
export function briefWithoutChecklist(md) {
  const lines = String(md ?? '').split('\n');
  const s = findSection(md, CHECKLIST_TITLE);
  if (!s) return lines.join('\n');
  return [...lines.slice(0, s.start), ...lines.slice(s.end)].join('\n');
}

// ── Preguntas y piezas ───────────────────────────────────────────────────

/** Las preguntas del brief: líneas con «?» de «Quién la usa…», numeradas o con viñetas. */
export function briefQuestions(md) {
  const s = findSection(md, QUESTIONS_TITLE);
  if (!s) return [];
  const out = [];
  for (const line of s.lines) {
    const m = /^\s{0,3}(?:\d+[.)]|[-*+])\s+(.*)$/.exec(line);
    if (!m || !m[1].includes('?')) continue;
    out.push(normalizeText(m[1]));
  }
  return out.map((text, i) => ({ n: i + 1, text }));
}

/** Las piezas numeradas de «Pantalla a construir» / «Qué enseña la pantalla» (0 si van en prosa). */
export function briefPieces(md) {
  const s = findSection(md, PIECES_TITLE);
  if (!s) return [];
  return s.lines
    .map((l) => /^(\d+)\.\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => ({ n: Number(m[1]), text: normalizeText(m[2]) }));
}

// ── Tablas Markdown ──────────────────────────────────────────────────────

function splitRow(line) {
  const t = line.trim();
  if (!t.startsWith('|')) return null;
  return t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/** Filas de la primera tabla de unas líneas: [{cells, line}] sin cabecera ni separador. */
function tableRows(lines, offset = 0) {
  const rows = [];
  let header = null;
  lines.forEach((line, i) => {
    const cells = splitRow(line);
    if (!cells) return;
    if (!header) { header = cells; return; }
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) return;
    rows.push({ cells, line: offset + i + 1, header });
  });
  return { header, rows };
}

// ── Interacciones (UC-13404) ─────────────────────────────────────────────

/**
 * Las interacciones del brief, de la tabla de su sección «Interacciones»: [{id, nombre, accion,
 * selector}], con id I-01… en el orden de la tabla. Sin la sección, [].
 */
export function briefInteractions(md) {
  const s = findSection(md, INTERACTIONS_TITLE);
  if (!s) return [];
  return tableRows(s.lines, s.start + 1).rows.map(({ cells }, i) => {
    const [nombre = '', accion = '', elemento = ''] = cells.map(normalizeText);
    return { id: `I-${String(i + 1).padStart(2, '0')}`, nombre, accion: accion.toLowerCase(), selector: elemento };
  });
}

/** Los puntos de la lista que salen de las interacciones: uno por cada una, que juzga el revisor. */
export function interactionPoints(md) {
  return briefInteractions(md).slice(0, MAX_INTERACTIONS).map((x) => ({
    id: x.id,
    criterio: 6,
    esencial: false,
    regla: null,
    decide: 'revisor',
    texto: `Tras «${x.nombre}» (${x.accion} en ${x.selector}), la pantalla responde como dice el brief y nada se sale ni se corta`,
    interaccion: { nombre: x.nombre, accion: x.accion, selector: x.selector },
    fijo: false,
  }));
}

function parseEssential(v) {
  const t = normalizeText(v).toLowerCase();
  if (/^(s[ií]|yes)$/.test(t)) return true;
  if (/^no$/.test(t)) return false;
  return null;
}

/** «pregunta 2» → {kind: 'pregunta', n: 2}; «dato» → {kind: 'dato', n: null}; otra cosa → null. */
export function parseSource(v) {
  const t = normalizeText(v).toLowerCase().replace(/^restriccion$/, 'restricción');
  const m = /^(pregunta|pieza)\s+(\d+)$/.exec(t);
  if (m) return { kind: m[1], n: Number(m[2]) };
  if (['pieza', 'dato', 'estado', 'restricción'].includes(t)) return { kind: t, n: null };
  return null;
}

// ── La lista del brief ───────────────────────────────────────────────────

/**
 * Los puntos de la sección «Lista de comprobación».
 * Devuelve {present, points: [{id, criterio, sale_de, source, esencial, texto, frase, line}]}.
 */
export function parseChecklist(md) {
  const s = findSection(md, CHECKLIST_TITLE);
  if (!s) return { present: false, points: [] };
  const { rows } = tableRows(s.lines, s.start + 1);
  const points = rows.map(({ cells, line }) => {
    const [id = '', criterio = '', saleDe = '', esencial = '', texto = '', frase = ''] = cells;
    return {
      id: normalizeText(id),
      criterio: /^\d+$/.test(normalizeText(criterio)) ? Number(normalizeText(criterio)) : null,
      sale_de: normalizeText(saleDe),
      source: parseSource(saleDe),
      esencial: parseEssential(esencial),
      texto: normalizeText(texto),
      frase: unquote(frase),
      line,
    };
  });
  return { present: true, points };
}

/**
 * Los errores de la lista de un brief. Cada error: {code, message, point?}.
 *
 * - missing_checklist: el brief no tiene la sección o no tiene ningún punto.
 * - no_questions: el brief no tiene preguntas en «Quién la usa…» contra las que comprobar la lista.
 * - question_without_point: una pregunta del brief no tiene ningún punto.
 * - point_without_source: un punto no dice de qué parte del brief sale (o no es una de las cinco).
 * - too_many_points: la lista pasa de 20 puntos.
 * - bad_id / duplicate_id / bad_numbering: los puntos van de C-01 en adelante, sin huecos.
 * - bad_criterion: el criterio no es de 1 a 8.
 * - bad_essential: «Esencial» no es «sí» ni «no».
 * - unknown_question / unknown_piece: la pregunta o la pieza no existe en el brief.
 * - missing_text: el punto no dice qué se comprueba.
 * - missing_phrase / phrase_not_in_brief: la frase falta o no está, literal, en el brief.
 */
export function checkChecklist(md) {
  const errors = [];
  const err = (code, message, point) => errors.push(point ? { code, message, point } : { code, message });
  const { present, points } = parseChecklist(md);
  if (!present || points.length === 0) {
    err('missing_checklist', 'El brief no tiene la sección «Lista de comprobación» con al menos un punto.');
    return errors;
  }
  const questions = briefQuestions(md);
  const pieces = briefPieces(md);
  const haystack = normalizeText(briefWithoutChecklist(md));
  if (!questions.length) {
    err('no_questions', 'El brief no tiene sus preguntas en «Quién la usa…» (o «Quién la visita…»): sin ellas no se puede comprobar que cada una tiene punto.');
  }

  if (points.length > MAX_POINTS) {
    err('too_many_points', `La lista tiene ${points.length} puntos y el máximo es ${MAX_POINTS}.`);
  }
  const seen = new Set();
  points.forEach((p, i) => {
    const expected = `C-${String(i + 1).padStart(2, '0')}`;
    if (!/^C-\d{2}$/.test(p.id)) err('bad_id', `El punto «${p.id || '(vacío)'}» no tiene la forma C-01.`, p.id);
    else if (seen.has(p.id)) err('duplicate_id', `El punto ${p.id} está repetido.`, p.id);
    else if (p.id !== expected) err('bad_numbering', `Se esperaba ${expected} y aparece ${p.id}: los puntos van de C-01 en adelante, sin huecos.`, p.id);
    seen.add(p.id);
    if (!(p.criterio >= 1 && p.criterio <= 8)) err('bad_criterion', `${p.id}: el criterio tiene que ser un número de 1 a 8.`, p.id);
    if (p.esencial === null) err('bad_essential', `${p.id}: «Esencial» tiene que ser «sí» o «no».`, p.id);
    if (!p.texto) err('missing_text', `${p.id}: falta qué se comprueba.`, p.id);
    if (!p.source) {
      err('point_without_source', `${p.id}: no dice de qué parte del brief sale (pregunta N, pieza N, dato, estado o restricción).`, p.id);
    } else if (p.source.kind === 'pregunta' && !(p.source.n >= 1 && p.source.n <= questions.length)) {
      err('unknown_question', `${p.id}: el brief no tiene la pregunta ${p.source.n} (tiene ${questions.length}).`, p.id);
    } else if (p.source.kind === 'pieza' && pieces.length && p.source.n !== null && !pieces.some((x) => x.n === p.source.n)) {
      err('unknown_piece', `${p.id}: el brief no tiene la pieza ${p.source.n}.`, p.id);
    }
    if (!p.frase) err('missing_phrase', `${p.id}: falta la frase del brief de la que sale.`, p.id);
    else if (!haystack.includes(p.frase)) err('phrase_not_in_brief', `${p.id}: la frase «${p.frase}» no está en el brief.`, p.id);
  });
  for (const q of questions) {
    if (!points.some((p) => p.source?.kind === 'pregunta' && p.source.n === q.n)) {
      err('question_without_point', `La pregunta ${q.n} del brief («${q.text}») no tiene ningún punto.`);
    }
  }
  const inters = briefInteractions(md);
  if (inters.length > MAX_INTERACTIONS) {
    err('too_many_interactions', `El brief nombra ${inters.length} interacciones y el máximo es ${MAX_INTERACTIONS}.`);
  }
  for (const x of inters) {
    if (!INTERACTION_ACTIONS.includes(x.accion)) err('bad_interaction_action', `${x.id}: la acción «${x.accion}» no es clic, foco ni encima.`, x.id);
    if (!x.selector) err('interaction_without_element', `${x.id}: falta el elemento (un selector CSS) de «${x.nombre}».`, x.id);
  }
  return errors;
}

// ── Puntos fijos (rubric.md) ─────────────────────────────────────────────

/**
 * Los puntos fijos de una plataforma, de la tabla «Puntos fijos» de la rúbrica:
 *   | Punto | Plataforma | Criterio | Esencial | Regla | Qué se comprueba |
 * Un punto con regla lo decide su medición (decide: 'medicion'); sin regla, el revisor.
 */
export function fixedPoints(platform = 'web', rubricMd = readFileSync(RUBRIC_PATH, 'utf8')) {
  if (!PLATFORMS.includes(platform)) throw new Error(`Plataforma desconocida: ${platform} (web o flutter).`);
  const s = findSection(rubricMd, /^puntos fijos\b/i);
  if (!s) throw new Error('La rúbrica no tiene la sección «Puntos fijos».');
  return tableRows(s.lines).rows
    .map(({ cells }) => {
      const [id, plataformas, criterio, esencial, regla, texto] = cells.map(normalizeText);
      const regla_ = regla && regla !== '—' && regla !== '-' ? regla : null;
      return {
        id,
        plataformas: plataformas.split(/[,\s]+/).filter(Boolean),
        criterio: Number(criterio),
        esencial: parseEssential(esencial) === true,
        regla: regla_,
        decide: regla_ ? 'medicion' : 'revisor',
        texto,
        fijo: true,
      };
    })
    .filter((p) => p.plataformas.includes(platform))
    .map(({ plataformas, ...p }) => p);
}

/** La lista completa de una pantalla: la del brief más los puntos fijos de su plataforma. */
export function fullChecklist(md, platform = 'web', rubricMd) {
  const { points } = parseChecklist(md);
  const own = points.map((p) => ({
    id: p.id,
    criterio: p.criterio,
    esencial: p.esencial === true,
    regla: null,
    decide: 'revisor',
    texto: p.texto,
    sale_de: p.sale_de,
    frase: p.frase,
    fijo: false,
  }));
  return { platform, puntos: [...own, ...interactionPoints(md), ...fixedPoints(platform, rubricMd)] };
}

// ── CLI ──────────────────────────────────────────────────────────────────

function main(argv) {
  const [cmd, file, ...rest] = argv;
  const pi = rest.indexOf('--platform');
  const platform = pi >= 0 ? rest[pi + 1] : 'web';
  if (!['check', 'list'].includes(cmd) || !file || !PLATFORMS.includes(platform)) {
    process.stderr.write('Uso: node checklist.mjs check|list <brief.md> [--platform web|flutter]\n');
    return 1;
  }
  let md;
  try {
    md = readFileSync(resolve(file), 'utf8');
  } catch (e) {
    process.stderr.write(`No se puede leer ${file}: ${e.message}\n`);
    return 1;
  }
  const errors = checkChecklist(md);
  if (cmd === 'list') {
    process.stdout.write(`${JSON.stringify({ ...fullChecklist(md, platform), errores: errors }, null, 2)}\n`);
    return errors.length ? 1 : 0;
  }
  if (!errors.length) {
    const n = parseChecklist(md).points.length;
    process.stdout.write(`La lista pasa: ${n} puntos del brief y ${fixedPoints(platform).length} fijos (${platform}).\n`);
    return 0;
  }
  process.stdout.write(`La lista no pasa (${errors.length}):\n${errors.map((e) => `- ${e.message}`).join('\n')}\n`);
  return 1;
}

const invokedDirectly = (() => {
  try {
    return process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
})();
if (invokedDirectly) process.exitCode = main(process.argv.slice(2));
