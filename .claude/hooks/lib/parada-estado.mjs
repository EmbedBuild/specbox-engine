/**
 * lib/parada-estado.mjs — lo que la sesión sabe de su encargo (US-177 · UC-17701).
 *
 * Una sesión con trabajo que lanzó la persona solo termina su turno con un motivo. Aquí se apunta qué lanzó, si pidió
 * parar y qué UC lleva la sesión; lo decide stop-reason-guard. Va en `.quality/parada/<sesión>.json`, en la carpeta
 * con la que se abrió la sesión (la misma que usa el latido):
 *   alcance    { ids, desde }: las US, EP o UC que lanzó la persona, como las escribe el tablero, y la hora (ISO).
 *              Sin ids, todavía no se sabe cuáles. Sin alcance, no ha lanzado nada.
 *   nombrados  los ids de su último mensaje que nombró alguno.
 *   pausa      pidió parar, u otra cosa con un comando.
 *   terminado  el tablero ya dijo que no queda nada.
 *   ucs        [{ id, us, ep, raiz }]: las que esta sesión arrancó y no ha cerrado; `raiz`, el repositorio de cada una.
 *
 * Los avisos van aparte, en `<sesión>.avisos.json` ({ uc, seguidos, total }): en PostToolUse corren a la vez los dos
 * hooks que escriben aquí, session-heartbeat (los avisos) y uc-state-marker (las UC).
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getProjectConfig } from './config.mjs';
import { writeAtomic } from './freeform-fragment.mjs';
import { SESION } from './heartbeat.mjs';
import { readJsonFile } from './utils.mjs';

export const PARADA = '.quality/parada';

const ahoraMismo = () => new Date().toISOString();

// ── Los ids ────────────────────────────────────────────────────────────

/** Las UC, US y EP de un texto, también en una ruta, como las escribe el tablero: «uc-4701B» es UC-4701b. */
export function idsDe(texto) {
  const hallados = String(texto || '').matchAll(/(?<![a-z0-9])(uc|us|ep)-(\d+)([a-z]?)(?![a-z0-9])/gi);
  return [...new Set([...hallados].map(([, tipo, numero, letra]) => `${tipo.toUpperCase()}-${numero}${letra.toLowerCase()}`))];
}

/** Si dos ids son el mismo, aunque uno lleve ceros delante: EP-5 es EP-05. */
const esEl = (a, b) => {
  const [x, y] = [a, b].map((id) => String(id).toLowerCase().replace(/-0+(?=\d)/, '-'));
  return x === y;
};

/** Si lo que lanzó la persona incluye esa UC: por su id, su historia o su épica. */
export const cubre = (alcance, { id, us, ep }) =>
  Boolean(alcance?.ids.some((a) => [id, us, ep].some((d) => d && esEl(a, d))));

// ── Un mensaje de la persona ───────────────────────────────────────────

/** Avisos que llegan por el mismo evento y no los escribe ella. */
const AJENO = /^\s*(?:<task-notification|\[SYSTEM NOTIFICATION|<cross-session-message)/;

/** Lo que va en su mensaje sin ser palabras suyas: lo pegado, el contexto del editor, los recordatorios y el código. */
const BLOQUES = [
  /<pasted_content\b([^>]*)>[\s\S]*?<\/pasted_content\1>/g,
  /<(ide_\w+)[^>]*>[\s\S]*?<\/\1>/g,
  /<system-reminder>[\s\S]*?<\/system-reminder>/g,
  /```[\s\S]*?(?:```|$)/g,
];

/** Una línea que empieza por «/nombre» o «/plugin:nombre». «/Users/x» es una ruta. */
const COMANDO = /^[ \t]*\/(?:[a-z][\w-]*:)*([a-z][\w-]*)(?=\s|$)(.*)$/gm;

/** Los comandos que no cambian de trabajo. */
const DE_PASO = new Set([
  'compact', 'context', 'model', 'effort', 'fast', 'cost', 'usage', 'status', 'config', 'permissions', 'mcp', 'hooks',
]);

// Las órdenes, sin tildes ni mayúsculas (así llegan de `frases`).
const MULETILLAS = '(?:(?:vale|bueno|bien|ok|okey|okay|venga|oye|anda|pues|entonces|perfecto|genial|gracias|claude|y|pero'
  + '|ahora|mejor|por favor|porfa) )*';
const PARAR = '(?:para|parate|paralo|paremos|paramos|detente|stop|pausa|haz una pausa|espera|esperate|frena|basta|ya basta'
  + '|alto|cancela|no sigas|no continues|deja|dejalo|lo dejamos|puedes parar|puedes esperar|seguimos manana|manana seguimos)';
const CUANDO = '(?:ya|mas|aqui|ahi|ahora|ahora mismo|un momento|un momentito|un segundo|un minuto|un rato|un poco|por hoy'
  + '|por ahora|por el momento|de momento|de una vez|por favor|porfa|gracias|hasta manana|para manana|para luego)';
const UN_ID = '(?:(?:la|el) )?(?:uc|us|ep)-\\d+[a-z]?';
const ALGO = `(?:con )?(?:eso|esto|todo|la sesion|el trabajo|lo que estas haciendo|${UN_ID}(?: y ${UN_ID})*)`;
const SEGUIR = '(?:sigue|sigamos|seguimos|continua|continue|continuemos|continuamos|dale(?! (?:un|una|mas|menos) )|adelante'
  + '|retoma|retomalo|reanuda|reanudalo|prosigue|no pares|no te pares|(?:ya )?puedes (?:seguir|continuar))';
/** «Sigue mañana» no es seguir ahora, y «sigue fallando» cuenta lo que pasa. */
const NO_ES_SEGUIR = '(?:manana|luego|despues|mas tarde|otro dia|fallando|dando|saliendo|igual|en rojo|sin funcionar)';

/** Pide parar la frase entera: «espera a que acabe el CI» no lo es. */
const PIDE_PARAR = new RegExp(`^${MULETILLAS}${PARAR}(?: ${PARAR})*(?: ${CUANDO})*(?: ${ALGO}(?: ${CUANDO})*)?$`);
/** Pide seguir el principio de la frase: «sigue con la UC-4702». */
const PIDE_SEGUIR = new RegExp(`^${MULETILLAS}${SEGUIR}(?= |$)(?! ${NO_ES_SEGUIR}(?: |$))`);
const PARA_ALGO = new RegExp(`^${MULETILLAS}para ${ALGO}$`);
/** Lo que sigue a una orden de parar sin convertirla en otra cosa: «para la UC-4701, que miro una cosa». */
const COLETILLA = /^(?:que|por favor|porfa|gracias|ya|luego)(?: |$)/;

/**
 * Las frases del texto, llanas (minúsculas, sin tildes ni signos), con el signo que las corta y si preguntan. Un punto
 * solo corta con un espacio o el final detrás: el de «stop.mjs» es del nombre.
 */
function frases(texto) {
  const lista = [];
  let pregunta = false; // dentro de «¿…?», también tras una coma
  for (const [, trozo, corte] of texto.matchAll(/((?:[^.,;:!?…\n]|\.(?!\s|$))*)([.,;:!?…\n]|$)/g)) {
    pregunta ||= trozo.includes('¿');
    const dicho = trozo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ').replace(/^[\s-]+|\s+$/g, '');
    if (dicho) lista.push({ dicho, corte, pregunta: pregunta || corte === '?' });
    if (!',;:'.includes(corte)) pregunta = false;
  }
  return lista;
}

/** «Para» también es una preposición: «¿para la UC-4701?» o «para la UC-4702, usa la otra rama» no piden parar. */
const esPreposicion = ({ dicho, corte, pregunta }, siguiente) =>
  PARA_ALGO.test(dicho) && (pregunta || (/[,:]/.test(corte) && Boolean(siguiente) && !COLETILLA.test(siguiente.dicho)));

/** Lo que pide el texto, 'parar' o 'seguir': manda la última frase que sea una orden. null si no hay ninguna. */
export function ordenDe(texto) {
  let orden = null;
  const lista = frases(texto);
  for (const [i, frase] of lista.entries()) {
    if (PIDE_PARAR.test(frase.dicho) && !esPreposicion(frase, lista[i + 1])) orden = 'parar';
    else if (PIDE_SEGUIR.test(frase.dicho) && !frase.pregunta) orden = 'seguir';
  }
  return orden;
}

/** El estado tras un mensaje de la persona. Con un aviso que no es suyo, devuelve el mismo objeto. */
export function trasMensaje(estado, prompt, ahora = ahoraMismo()) {
  const texto = BLOQUES.reduce((t, bloque) => t.replace(bloque, '\n'), String(prompt || ''));
  if (AJENO.test(texto)) return estado;
  const nuevo = { ...estado, terminado: false };
  const comandos = [...texto.matchAll(COMANDO)].map(([, nombre, resto]) => ({ nombre, resto }));
  const lanza = comandos.filter((c) => c.nombre === 'implement');
  const lanzados = idsDe(lanza.map((c) => c.resto).join(' '));
  if (lanza.length) {
    nuevo.alcance = { ids: lanzados, desde: ahora };
    nuevo.pausa = false;
  } else if (comandos.length) {
    nuevo.pausa ||= comandos.some((c) => !DE_PASO.has(c.nombre));
  } else {
    const orden = ordenDe(texto);
    if (orden) nuevo.pausa = orden === 'parar';
  }
  // Con /implement, los de su línea: lo que se nombra debajo («mira la UC-4801») no se lanza.
  const nombrados = lanzados.length ? lanzados : idsDe(texto);
  if (nombrados.length) nuevo.nombrados = nombrados;
  return nuevo;
}

// ── Una UC que se arranca o se cierra ──────────────────────────────────

/**
 * El estado tras `start_uc`. Si lo lanzado ya cubre la UC, no cambia: preguntar por una de sus UC no deja el encargo en
 * ella. Si no, y la persona había nombrado la UC, su historia o su épica, eso es lo que lanzó: los nombrados de ese
 * nivel, el más concreto, desde este arranque. Si lanzó sin decir qué, es la historia de la UC.
 */
export function trasArrancar(estado, { id, us = '', ep = '', raiz }, ahora = ahoraMismo()) {
  const delTablero = [id, us, ep].filter(Boolean);
  const comoElTablero = (ids) => [...new Set(ids.map((n) => delTablero.find((d) => esEl(d, n)) ?? n))];
  const nombrados = comoElTablero(estado.nombrados);
  const suyo = delTablero.find((d) => nombrados.includes(d));
  let { alcance } = estado;
  if (cubre(alcance, { id, us, ep })) {
    alcance = { ...alcance, ids: comoElTablero(alcance.ids) };
  } else if (suyo) {
    alcance = { ids: nombrados.filter((n) => n.startsWith(suyo.slice(0, 3))), desde: ahora };
  } else if (alcance && !alcance.ids.length && us) {
    alcance = { ...alcance, ids: [us] };
  }
  return {
    alcance,
    nombrados: suyo ? [] : estado.nombrados,
    pausa: false,
    terminado: false,
    ucs: [...estado.ucs.filter((u) => !esEl(u.id, id)), { id, us, ep, raiz }],
  };
}

/** El estado tras `complete_uc` o `release_uc`: la sesión ya no lleva esa UC. */
export const trasCerrar = (estado, id) => ({ ...estado, ucs: estado.ucs.filter((u) => !esEl(u.id, id)) });

// ── Leer y guardar ─────────────────────────────────────────────────────

const rutaDe = (raiz, sesion, sufijo = '') => join(raiz, PARADA, `${sesion}${sufijo}.json`);
const textos = (lista) => (Array.isArray(lista) ? lista.filter((t) => typeof t === 'string') : []);

/** Un estado con su forma, venga lo que venga: lo que no se entiende cuenta como si no estuviera. */
function conForma(leido) {
  const { alcance, nombrados, pausa, terminado, ucs } = leido ?? {};
  return {
    alcance: Array.isArray(alcance?.ids) ? { ids: textos(alcance.ids), desde: String(alcance.desde ?? '') } : null,
    nombrados: textos(nombrados),
    pausa: pausa === true,
    terminado: terminado === true,
    ucs: Array.isArray(ucs) ? ucs.filter((u) => typeof u?.id === 'string') : [],
  };
}

/** Escribe de una vez, en una carpeta con su propio .gitignore: el del proyecto no gana ni una línea. */
function escribir(raiz, ruta, valor) {
  const ignora = join(raiz, PARADA, '.gitignore');
  if (!existsSync(ignora)) writeAtomic(ignora, '*\n');
  writeAtomic(ruta, JSON.stringify(valor));
}

/** Lo que la sesión sabe de su encargo; sin fichero, o roto, un estado vacío. */
export const leerEstado = (raiz, sesion) => conForma(readJsonFile(rutaDe(raiz, sesion)));

/** Guarda el estado si cambia algo; dice si ha escrito. */
export function guardarEstado(raiz, sesion, estado) {
  const nuevo = conForma(estado);
  if (JSON.stringify(nuevo) === JSON.stringify(leerEstado(raiz, sesion))) return false;
  escribir(raiz, rutaDe(raiz, sesion), nuevo);
  return true;
}

/** Los avisos que lleva la sesión con `uc` (por defecto, la del último): { uc, seguidos, total }. Con otra UC, de cero. */
export function leerAvisos(raiz, sesion, uc = null) {
  const leidos = readJsonFile(rutaDe(raiz, sesion, '.avisos'));
  uc ??= leidos?.uc ?? null;
  const cuenta = (n) => (leidos?.uc === uc && Number.isInteger(n) && n > 0 ? n : 0);
  return { uc, seguidos: cuenta(leidos?.seguidos), total: cuenta(leidos?.total) };
}

export function guardarAvisos(raiz, sesion, { uc, seguidos, total }) {
  escribir(raiz, rutaDe(raiz, sesion, '.avisos'), { uc, seguidos, total });
}

/** Pone a cero los avisos seguidos y, con `todos`, también el total. Si no hay, o ya están a cero, no escribe. */
export function avisosACero(raiz, sesion, { todos = false } = {}) {
  const leidos = readJsonFile(rutaDe(raiz, sesion, '.avisos'));
  if (!leidos?.seguidos && !(todos && leidos?.total)) return;
  guardarAvisos(raiz, sesion, { uc: leidos.uc, seguidos: 0, total: todos ? 0 : leidos.total });
}

// ── Lo que hacen los hooks ─────────────────────────────────────────────

/** La carpeta con la que se abrió la sesión, que no cambia al pasar a un satélite. `root`: el proyecto en el que está. */
export const raizDeLaSesion = (root = process.cwd()) => process.env.CLAUDE_PROJECT_DIR || root;

function esNative(root) {
  const { backendType, boardId } = getProjectConfig(root);
  return backendType === 'native' && Boolean(boardId);
}

/** session-heartbeat, ya en la carpeta del proyecto: el mensaje de la persona y, con cada tool, que la sesión avanza. */
export function apuntarEvento({ event, payload }) {
  const sesion = String(payload.session_id || '');
  if (!SESION.test(sesion)) return;
  const raiz = raizDeLaSesion();
  if (event === 'PostToolUse') avisosACero(raiz, sesion);
  if (event !== 'UserPromptSubmit' || !esNative()) return;
  const estado = leerEstado(raiz, sesion);
  const nuevo = trasMensaje(estado, payload.prompt);
  if (nuevo === estado) return;
  guardarEstado(raiz, sesion, nuevo);
  avisosACero(raiz, sesion, { todos: true });
}

/** uc-state-marker, tras una tool que va bien: `uc`, { id, us, ep }; `root`, el repositorio en el que está la sesión. */
export function apuntarUc(tool, uc, { sesion, root }) {
  const [id] = idsDe(uc.id);
  if (!SESION.test(sesion) || !id?.startsWith('UC-') || !esNative(root)) return;
  const raiz = raizDeLaSesion(root);
  const estado = leerEstado(raiz, sesion);
  guardarEstado(raiz, sesion, tool === 'start_uc' ? trasArrancar(estado, { ...uc, id, raiz: root }) : trasCerrar(estado, id));
}
