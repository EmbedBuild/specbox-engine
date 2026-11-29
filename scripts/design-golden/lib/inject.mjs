// Conjunto dorado del revisor de diseño (US-130 · UC-13001): los defectos inyectados.
//
// Cada defecto es una función pura: recibe el HTML congelado de una pantalla limpia y devuelve el
// mismo HTML con un único cambio. No usa azar, reloj ni entorno, así que dos ejecuciones dan el
// mismo texto, byte a byte.
//
// El cambio no lleva ninguna marca que diga qué defecto es: el revisor lee este mismo HTML. Es una
// regla más al final de la última hoja de estilos de la página (o un texto cambiado), como la
// dejaría un error real. El registro de qué se inyectó vive fuera, en el manifiesto del conjunto.

/** Los tipos del catálogo (`defectos.json`), en su orden. */
export const TYPES = [
  'desbordamiento',
  'contraste',
  'area-pulsacion',
  'foco-no-visible',
  'marca-plantilla',
  'desalineado',
  'texto-cortado',
  'cifra-sin-fuente',
];

const fail = (message) => {
  const err = new Error(message);
  err.code = 'INVALID_DEFECT';
  throw err;
};

/** Un selector simple, sin lista: una lista se partiría en la regla del foco y daría dos cambios. */
export function checkSelector(selector) {
  if (typeof selector !== 'string' || !selector.trim()) fail('el defecto necesita un selector');
  if (/[{}<>;,\n\r]/.test(selector)) fail(`selector no válido: «${selector}» (uno solo, sin comas ni llaves)`);
  return selector.trim();
}

function pixels(value, fallback, name) {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 4000) fail(`«${name}» tiene que ser un número de píxeles entre 1 y 4000`);
  return Math.round(n);
}

function hexColor(value, fallback) {
  const c = value === undefined ? fallback : String(value);
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c)) fail(`color no válido: «${c}» (hex de 3 o 6 cifras)`);
  return c;
}

// Una regla CSS por tipo, escrita como la escribiría una persona. Llevan !important porque tienen
// que ganar a la hoja de la pantalla, sea cual sea su especificidad: si no, el defecto no aparecería
// y la variante sería otra limpia.
const css = (selector, declarations) => `${selector} { ${declarations.map(([prop, value]) => `${prop}: ${value} !important;`).join(' ')} }`;

const RULES = {
  desbordamiento: (sel, p) => css(sel, [['min-width', `${pixels(p.ancho, 560, 'ancho')}px`]]),
  contraste: (sel, p) => css(sel, [['color', hexColor(p.color, '#c4c4c4')]]),
  'area-pulsacion': (sel, p) => {
    const alto = pixels(p.alto, 22, 'alto');
    return css(sel, [['min-height', '0'], ['height', `${alto}px`], ['padding', '1px 6px'], ['line-height', `${Math.max(alto - 2, 1)}px`]]);
  },
  'foco-no-visible': (sel) => css(`${sel}:focus, ${sel}:focus-visible`, [['outline', 'none'], ['box-shadow', 'none']]),
  'marca-plantilla': (sel) => css(sel, [
    ['background-image', 'linear-gradient(90deg, #4f46e5, #8b5cf6)'],
    ['-webkit-background-clip', 'text'],
    ['background-clip', 'text'],
    ['color', 'transparent'],
  ]),
  desalineado: (sel, p) => css(sel, [['position', 'relative'], ['left', `${pixels(p.px, 7, 'px')}px`]]),
  // Con «ancho», el texto se corta a lo ancho en una línea; sin él, a lo alto.
  'texto-cortado': (sel, p) => (p.ancho !== undefined
    ? css(sel, [['max-width', `${pixels(p.ancho, 0, 'ancho')}px`], ['white-space', 'nowrap'], ['overflow', 'hidden']])
    : css(sel, [['max-height', `${pixels(p.alto, 12, 'alto')}px`], ['overflow', 'hidden']])),
};

/**
 * Añade una regla, en su propia línea, al final de la última hoja de estilos del <head> (o crea una
 * hoja si no hay). Toma el sangrado de la línea anterior, para que no destaque.
 */
export function appendRule(html, rule) {
  const head = /<\/head\s*>/i.exec(html);
  if (!head) fail('la pantalla no tiene </head>: no se puede inyectar una regla');
  const before = html.slice(0, head.index);
  const closings = [...before.matchAll(/<\/style\s*>/gi)];
  if (closings.length === 0) {
    return `${before}<style>\n${rule}\n</style>\n${html.slice(head.index)}`;
  }
  const at = closings[closings.length - 1].index;
  const sheet = html.slice(0, at);
  // Si el cierre de la hoja va en su propia línea, la regla entra justo encima.
  const closing = /\n[ \t]*$/.exec(sheet);
  if (!closing) return `${sheet}\n${rule}\n${html.slice(at)}`;
  const body = sheet.slice(0, closing.index);
  const indent = /(?:^|\n)([ \t]*)\S[^\n]*$/.exec(body)?.[1] ?? '';
  return `${body}\n${indent}${rule}${sheet.slice(closing.index)}${html.slice(at)}`;
}

function countOccurrences(text, needle) {
  let n = 0;
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) n++;
  return n;
}

/**
 * Cambia una cifra visible por otra. `desde` tiene que aparecer una sola vez: un único cambio. En una
 * pantalla congelada con sus dos disposiciones la misma cifra está en las dos: `veces` dice cuántas
 * veces se espera, y se cambian todas.
 */
export function replaceFigure(html, { desde, hasta, veces = 1 }) {
  if (typeof desde !== 'string' || !desde) fail('«cifra-sin-fuente» necesita «desde»');
  if (typeof hasta !== 'string' || !hasta) fail('«cifra-sin-fuente» necesita «hasta»');
  if (desde === hasta) fail('«desde» y «hasta» son iguales: no habría defecto');
  if (!Number.isInteger(veces) || veces < 1 || veces > 4) fail('«veces» es un entero de 1 a 4');
  const n = countOccurrences(html, desde);
  if (n !== veces) fail(`«${desde}» aparece ${n} ${n === 1 ? 'vez' : 'veces'} en la pantalla: ${veces === 1 ? 'tiene que aparecer una sola' : `se esperaban ${veces}`}`);
  return html.split(desde).join(hasta);
}

/**
 * Aplica un defecto a una pantalla limpia.
 * @param {string} html  HTML congelado de la pantalla limpia.
 * @param {{tipo: string, selector?: string, desde?: string, hasta?: string}} defect
 * @returns {string} la variante: el mismo HTML con un único cambio.
 */
export function applyDefect(html, defect) {
  if (typeof html !== 'string' || !html) fail('la pantalla está vacía');
  if (!defect || !TYPES.includes(defect.tipo)) fail(`tipo de defecto desconocido: «${defect?.tipo}»`);
  const out = defect.tipo === 'cifra-sin-fuente'
    ? replaceFigure(html, defect)
    : appendRule(html, RULES[defect.tipo](checkSelector(defect.selector), defect));
  if (out === html) fail(`el defecto «${defect.tipo}» no cambia la pantalla`);
  return out;
}

/** El elemento que toca un defecto, tal como queda apuntado en el registro de variantes. */
export function defectElement(defect) {
  return defect.tipo === 'cifra-sin-fuente' ? `«${defect.desde}» → «${defect.hasta}»` : checkSelector(defect.selector);
}
