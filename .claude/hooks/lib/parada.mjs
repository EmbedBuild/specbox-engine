/**
 * lib/parada.mjs — por qué se para una sesión (US-177 · UC-17703), sin efectos.
 *
 * Una sesión que se para esperando a la persona acaba su mensaje con una línea:
 *
 *   Te espero: <motivo> · UC-XXXX · <lo que necesito>
 *
 * `leerMotivo` la lee del último mensaje del turno. El servidor tiene su copia de las claves en
 * server/coordination/waiting.py; tests/test_uc_17703_espera.py compara las dos.
 */

/** Clave del motivo → qué espera. Los seis primeros se escriben en el chat; los tres últimos los pone el hook. */
export const MOTIVOS = {
  criteria_approval: { waiting: 'decision' },
  uc_acceptance: { waiting: 'decision' },
  product_decision: { waiting: 'decision' },
  irreversible: { waiting: 'decision' },
  person_only: { waiting: 'decision' },
  blocked: { waiting: 'decision' },
  question: { waiting: 'decision' },
  permission: { waiting: 'permission' },
  no_reason: { waiting: 'decision' },
};

/** Cómo se escribe cada motivo en el chat, ya sin tildes ni mayúsculas. */
const ESCRITOS = [
  [
    'criteria_approval',
    /^(?:(?:los )?criterios (?:por|para|sin) aprobar|aprobar (?:los )?criterios|aprobacion de (?:los )?criterios)\b/,
  ],
  [
    'uc_acceptance',
    /^(?:(?:la )?uc(?:-\d{1,6}[a-z]?)? (?:por|para|sin) aceptar|aceptar (?:la )?uc|aceptacion de (?:la )?uc)\b/,
  ],
  ['product_decision', /^(?:una |tu )?decision de producto\b/],
  ['irreversible', /^(?:algo |un paso |un cambio |una accion )?irreversible\b/],
  ['person_only', /^solo (?:lo )?puedes? hacer(?:lo)? (?:la persona|tu)\b/],
  ['blocked', /^(?:un |estoy |uc |la uc )?bloque(?:o|ad[oa])\b/],
];

const LINEAS = 5;
const TOPE = 200;
const SEPARADOR = /\s*[·•|]\s*|\s+[-–—]\s+/;
const UC_SOLA = /^(?:la )?(UC-\d{1,6}[a-z]?)$/i;
const UC_DENTRO = /\bUC-\d{1,6}[a-z]?\b/i;
/** Lo que no es texto: controles, marcas invisibles de dirección y medias letras (romperían el JSON en el servidor). */
const INVISIBLES = /[\p{Cc}\p{Cs}\u2028\u2029\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;

/** El texto en una línea, sin enlaces, negrita, cursiva, acento grave, cita ni viñeta. */
function sinAdornos(texto) {
  return String(texto ?? '')
    .normalize('NFC')
    .replace(INVISIBLES, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*`]|~~/g, '')
    .replace(/(?<![\p{L}\p{N}_])_+|_+(?![\p{L}\p{N}_])/gu, '') // las de dentro de un nombre (mi_fichero) se quedan
    .replace(/^(?:\s|>|[-+•]\s|\d{1,3}[.)]\s)+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Una frase para el tablero: limpia y de `tope` caracteres como mucho, o null si no dice nada. */
export function frase(texto, tope = TOPE) {
  return [...sinAdornos(texto)].slice(0, tope).join('').trim() || null;
}

// ── Lo que escribió una persona, dentro de un aviso ────────────────────

/** Lo que viene del tablero es un dato: en una línea, entre comillas y recortado. '' si no hay. */
export function citado(texto, tope = 80) {
  const letras = [...(frase(texto, Infinity) ?? '').replace(/[«»]/g, '')];
  if (!letras.length) return '';
  return `«${letras.length > tope ? `${letras.slice(0, tope - 1).join('')}…` : letras.join('')}»`;
}

/** «Ana Ruiz», o «una persona» si no se sabe quién. */
export const quien = (by) => citado(by) || 'una persona';

/** « el 28/12 a las 09:05», con la hora del equipo; '' si no se sabe cuándo. */
export function cuando(at) {
  const d = new Date(typeof at === 'string' ? at : NaN);
  if (Number.isNaN(d.getTime())) return '';
  const [dia, mes, hora, minuto] = [d.getDate(), d.getMonth() + 1, d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0'));
  return ` el ${dia}/${mes} a las ${hora}:${minuto}`;
}

export const quienYCuando = ({ by, at } = {}) => `${quien(by)}${cuando(at)}`;

// ── El motivo ──────────────────────────────────────────────────────────

function claveDe(texto = '') {
  const llano = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return ESCRITOS.find(([, re]) => re.test(llano))?.[0] ?? null;
}

/** «uc-4701B» → «UC-4701b», como la escribe el tablero. */
const idDeUc = (texto) => `UC-${texto.slice(3).toLowerCase()}`;

function leerLinea(linea) {
  const resto = /^te espero\s*:\s*(.+)$/i.exec(sinAdornos(linea))?.[1];
  if (!resto) return null;
  const [primera, ...partes] = resto.split(SEPARADOR).filter(Boolean);
  const motivo = claveDe(primera);
  if (!motivo) return null;
  const sola = UC_SOLA.exec(partes[0] ?? '');
  if (sola) partes.shift();
  const uc = sola?.[1] ?? UC_DENTRO.exec(resto)?.[0];
  return { motivo, uc: uc ? idDeUc(uc) : null, detalle: frase(partes.join(' - ')) };
}

/**
 * El motivo con el que acaba un mensaje: `{ motivo, uc, detalle }`, o null si no dice ninguno de la
 * lista. Solo cuentan las cinco últimas líneas con texto: más arriba, la línea es una cita.
 */
export function leerMotivo(texto) {
  const lineas = String(texto ?? '').split(/\r?\n/).filter((l) => l.trim()).slice(-LINEAS);
  for (const linea of lineas.reverse()) {
    const leido = leerLinea(linea);
    if (leido) return leido;
  }
  return null;
}
