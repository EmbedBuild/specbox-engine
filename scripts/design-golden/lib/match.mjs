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
  desalineado: ['desalinea', 'alinea', 'descuadr', 'desplaz', 'fuera de su eje', 'no cuadra', 'misalign'],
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

function judge(itemsText, variant, marks) {
  const keywords = KEYWORDS[variant.tipo] || [];
  if (variant.tipo === 'cifra-sin-fuente') {
    const injected = numbersIn(variant.defecto?.hasta || '').filter((n) => !numbersIn(variant.defecto?.desde || '').includes(n));
    const hit = itemsText.find((t) => injected.some((n) => numbersIn(t).includes(n)));
    if (hit) return { nivel: 2, cita: hit };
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
 * @returns {{resultado: string, motivo: string, cita: string|null}}
 */
export function matchVariant(variant, review, cleanReview) {
  const marks = elementMarks(variant.elemento, variant.textos_elemento);
  const own = judge(items(review), variant, marks);
  if (own.nivel === 0) return { resultado: 'no detectado', motivo: 'ningún defecto de la revisión nombra el tipo ni el elemento', cita: null };
  if (own.nivel === 1) return { resultado: 'dudoso', motivo: 'un defecto nombra el tipo o el elemento, no los dos', cita: own.cita };
  if (cleanReview && variant.tipo !== 'cifra-sin-fuente' && judge(items(cleanReview), variant, marks).nivel === 2) {
    return { resultado: 'dudoso', motivo: 'la revisión de la pantalla limpia ya decía lo mismo', cita: own.cita };
  }
  return { resultado: 'detectado', motivo: variant.tipo === 'cifra-sin-fuente' ? 'nombra la cifra inyectada' : 'un defecto nombra el tipo y el elemento', cita: own.cita };
}

/** Aplica el fichero de adjudicación ({id: «detectado» | «no detectado»}) a los dudosos. */
export function adjudicate(match, id, adjudication = {}) {
  const decided = adjudication[id];
  if (match.resultado !== 'dudoso' || !decided) return { ...match, adjudicado: false };
  if (!['detectado', 'no detectado'].includes(decided)) throw new Error(`adjudicación de ${id}: «${decided}» no es «detectado» ni «no detectado»`);
  return { ...match, resultado: decided, adjudicado: true };
}
