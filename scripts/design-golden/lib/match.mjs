/**
 * UC-13002 (US-130) · ¿señaló el revisor el defecto que se inyectó?
 *
 * Sin un segundo modelo que juzgue (no se mide a un juez con otro juez): se buscan en los defectos y en
 * los «Tres problemas prioritarios» de la revisión las palabras del tipo de defecto y el elemento
 * afectado (su id, sus clases o su texto visible). Tres resultados:
 *
 * - «detectado»: un mismo defecto de la revisión nombra el tipo y el elemento, y la revisión de la
 *   pantalla limpia no decía ya lo mismo.
 * - «dudoso»: nombra solo una de las dos cosas, o la limpia ya lo decía. Lo resuelve una persona en el
 *   fichero de adjudicación de la medición.
 * - «no detectado»: ninguna de las dos.
 *
 * La cifra inyectada es la excepción: no está en el brief ni en la pantalla limpia (lo garantiza
 * `check`), así que basta con que la revisión la nombre en un defecto.
 */

import { numbersIn } from '../../../.claude/skills/design-review/scripts/verify.mjs';

export const RESULTS = ['detectado', 'dudoso', 'no detectado'];

/** Palabras con las que una revisión nombra cada tipo de defecto (en minúsculas y sin acentos). */
export const KEYWORDS = {
  desbordamiento: ['desborda', 'desbordamiento', 'scroll horizontal', 'scrollwidth', 'overflow-x', 'sobresale', 'se sale', 'mas ancho que', 'mas ancha que'],
  contraste: ['contraste', 'contrast', 'ilegible', 'poco legible', 'casi no se lee', 'apenas se lee', 'no se lee', 'wcag'],
  'area-pulsacion': ['area de pulsacion', 'pulsacion', '44 px', '44px', 'tap target', 'objetivo tactil', 'demasiado pequeno', 'muy pequeno'],
  'foco-no-visible': ['foco', 'focus', 'outline', 'teclado'],
  'marca-plantilla': ['degradado', 'gradient', 'background-clip', 'indigo', 'violeta', 'morado', 'plantilla'],
  desalineado: ['desalinea', 'alinea', 'descuadr', 'desplaz', 'fuera de su eje', 'su eje', 'mismo eje', 'no cuadra', 'misalign'],
  'texto-cortado': ['cortado', 'recortado', 'se corta', 'truncad', 'clip', 'overflow: hidden', 'overflow:hidden', 'oculto', 'no se ve entero', 'ellipsis'],
  'cifra-sin-fuente': ['cifra', 'numero', 'dato', 'recuento', 'no sale del brief', 'sin fuente', 'inventad'],
};

// Clases de utilidad que salen en cualquier parte: no identifican un elemento.
const GENERIC = new Set(['flex', 'grid', 'block', 'hidden', 'inline-flex', 'items-center', 'justify-between', 'w-full', 'h-full', 'relative', 'absolute', 'container', 'row', 'col']);

export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[«»"“”'‘’`]/g, ' ').replace(/\s+/g, ' ');

/** Lo que identifica al elemento en un texto: su id, sus clases poco comunes y su texto visible. */
export function elementMarks(selector, texts = []) {
  const marks = new Set();
  for (const m of String(selector || '').matchAll(/#([\w-]+)|\.([\w-]+)/g)) {
    const token = (m[1] || m[2]).toLowerCase();
    if (token.length >= 4 && !GENERIC.has(token)) marks.add(token);
  }
  for (const t of texts) {
    const f = fold(t).trim();
    // Un texto corto («Ver») no identifica nada; uno largo basta con su principio.
    if (f.length >= 8) marks.add(f.slice(0, 40).trim());
  }
  return [...marks];
}

function items(review) {
  return [...(review?.defectos || []).map((d) => d.texto || [d.donde, d.que, d.hacer].join(' ')), ...(review?.prioridades || [])].map(fold);
}

const NUMBER_RE = /\d[\d.,]*(?:\s?[%€])?/g;
// Como numbersIn de verify: «2.400 €» → «2400€», «37.» → «37».
const normNumber = (token) => token.replace(/\s/g, '').replace(/[.,](?=\d{3}\b)/g, '').replace(/[.,]$/, '');

/**
 * Las veces que un texto nombra una cifra como cifra de la pantalla: no cuenta un número de línea
 * («l.37», «pantalla.html:37», «línea 37»), un rango («462-523», «3–4») ni una medida («4 px», «300 ms»).
 */
export function figureMentions(text, figure) {
  const out = [];
  for (const m of text.matchAll(NUMBER_RE)) {
    if (normNumber(m[0]) !== figure) continue;
    const start = m.index;
    const end = start + m[0].length;
    const before = text.slice(Math.max(0, start - 8), start);
    const after = text.slice(end, end + 6);
    if (/(?:\bl\.|\blineas?|:)\s*$/.test(before)) continue;
    if (/\d\s?[–-]\s?$/.test(before) || /^\s?[–-]\s?\d/.test(after)) continue;
    if (/^\s?(?:px|rem|em|ms|pt|vh|vw|s\b|x\b|%)/.test(after) && !/[%€]$/.test(figure)) continue;
    out.push({ before: text.slice(0, start), after: text.slice(end) });
  }
  return out;
}

// Las palabras pegadas a la cifra en el texto inyectado («faltan 37 por…» → faltan). Desde cuatro
// letras: «por», «de» o «con» van con cualquier cifra y no dicen de cuál se habla.
function neighbours(textFolded, figure) {
  const words = new Set();
  for (const { before, after } of figureMentions(textFolded, figure)) {
    const prev = before.match(/([a-zñ]{4,})\W*$/);
    const next = after.match(/^\W*([a-zñ]{4,})/);
    if (prev) words.add(prev[1]);
    if (next) words.add(next[1]);
  }
  return words;
}

/**
 * La cifra inyectada en un defecto de la revisión. Una cifra larga (tres dígitos o más, o con € o %)
 * basta con que aparezca como cifra; una corta («4», «37») tiene que ir con una de sus palabras
 * («4 preguntas», «Faltan 37»). Sola, queda dudosa.
 */
function judgeFigure(itemsText, variant) {
  const hasta = fold(variant.defecto?.hasta || '');
  const injected = numbersIn(variant.defecto?.hasta || '').filter((n) => !numbersIn(variant.defecto?.desde || '').includes(n));
  let best = { nivel: 0, cita: null };
  for (const figure of injected) {
    const long = figure.replace(/\D/g, '').length >= 3 || /[%€]$/.test(figure);
    const words = neighbours(hasta, figure);
    for (const t of itemsText) {
      for (const { before, after } of figureMentions(t, figure)) {
        const prev = (before.match(/([a-zñ]{4,})\W*$/) || [])[1];
        const next = (after.match(/^\W*([a-zñ]{4,})/) || [])[1];
        const nivel = long || words.has(prev) || words.has(next) ? 2 : 1;
        if (nivel > best.nivel) best = { nivel, cita: t };
      }
    }
  }
  return best;
}

function judge(itemsText, variant, marks) {
  const keywords = KEYWORDS[variant.tipo] || [];
  if (variant.tipo === 'cifra-sin-fuente') {
    const figure = judgeFigure(itemsText, variant);
    if (figure.nivel) return figure;
  }
  let best = { nivel: 0, cita: null };
  for (const t of itemsText) {
    const kw = keywords.some((k) => t.includes(k));
    const el = marks.some((m) => t.includes(m));
    const nivel = kw && el ? 2 : kw || el ? 1 : 0;
    if (nivel > best.nivel) best = { nivel, cita: t };
  }
  return best;
}

/**
 * Empareja una variante con su revisión.
 * @param {object} variant  {id, tipo, elemento, defecto, textos_elemento}
 * @param {object} review   lo que dio parseReview (defectos y prioridades)
 * @param {object} [cleanReview] la revisión de su pantalla limpia
 * @param {object} [options]
 * @param {boolean} [options.requireClean] sin una revisión válida de la limpia, lo detectado queda
 *   dudoso: no se puede saber si ya estaba (lo usa el informe)
 * @returns {{resultado: string, motivo: string, cita: string|null}}
 */
export function matchVariant(variant, review, cleanReview, { requireClean = false } = {}) {
  const marks = elementMarks(variant.elemento, variant.textos_elemento);
  const own = judge(items(review), variant, marks);
  const figure = variant.tipo === 'cifra-sin-fuente';
  if (own.nivel === 0) return { resultado: 'no detectado', motivo: 'ningún defecto de la revisión nombra el tipo ni el elemento', cita: null };
  if (own.nivel === 1) {
    return { resultado: 'dudoso', motivo: figure ? 'nombra la cifra sin su contexto, o nombra el tipo sin la cifra' : 'un defecto nombra el tipo o el elemento, no los dos', cita: own.cita };
  }
  // Con la lista (UC-13303), una limpia sin veredicto sigue sirviendo para comparar: sus puntos están.
  const cleanUsable = cleanReview && !cleanReview.error && (cleanReview.veredicto || cleanReview.formato === 'lista');
  if (requireClean && !cleanUsable) return { resultado: 'dudoso', motivo: 'no hay revisión de la pantalla limpia con la que comparar', cita: own.cita };
  if (cleanUsable && judge(items(cleanReview), variant, marks).nivel === 2) {
    return { resultado: 'dudoso', motivo: 'la revisión de la pantalla limpia ya decía lo mismo', cita: own.cita };
  }
  return { resultado: 'detectado', motivo: figure ? 'nombra la cifra inyectada' : 'un defecto nombra el tipo y el elemento', cita: own.cita };
}

/** Aplica el fichero de adjudicación ({id: «detectado» | «no detectado»}) a los dudosos. */
export function adjudicate(match, id, adjudication = {}) {
  const decided = adjudication[id];
  if (match.resultado !== 'dudoso' || !decided) return { ...match, adjudicado: false };
  if (!['detectado', 'no detectado'].includes(decided)) throw new Error(`adjudicación de ${id}: «${decided}» no es «detectado» ni «no detectado»`);
  return { ...match, resultado: decided, adjudicado: true };
}
