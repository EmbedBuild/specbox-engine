/**
 * lib/heartbeat.mjs — el latido de la sesión (US-99 · UC-9901), sin efectos.
 *
 * Calcula qué decir al board (UC, fase, si espera) a partir del evento del hook y de lo que hay
 * en el repo, y decide si toca enviarlo: al empezar y al cerrar siempre; si cambió la UC, la fase
 * o la espera, en el acto; si no, como mucho cada dos minutos (AC-01). Solo campos enumerados o de
 * forma fija, y nunca texto de la conversación ni de las specs, con una excepción (UC-17703): cuando
 * espera con motivo lleva la frase que la sesión escribe para la persona, o la pregunta que le hace.
 */

import { MOTIVOS, frase, leerMotivo } from './parada.mjs';

/** Cada cuánto, como mucho, se repite un latido sin cambios. */
export const INTERVALO_MS = 2 * 60 * 1000;

/** Las fases que acepta el board (CHECK de la migración 0031). */
export const FASES = ['idle', 'discovery', 'prd', 'plan', 'design', 'implement', 'tests', 'review', 'release'];

const UC = /^UC-[0-9]{1,6}[a-z]?$/;
/** El id de sesión que acepta el board; también es el nombre de su fichero de estado. */
export const SESION = /^[A-Za-z0-9-]{8,64}$/;

/** La UC activa: la del marcador si es reciente, si no la de la rama `feature/UC-1234-…`. */
export function ucActiva({ marcador, rama } = {}) {
  const delMarcador = (marcador?.uc_id || '').trim();
  if (UC.test(delMarcador)) return delMarcador;
  const m = /(?:^|\/)uc-([0-9]{1,6}[a-z]?)(?:[-_/]|$)/i.exec(rama || '');
  return m ? `UC-${m[1].replace(/[a-z]$/i, (letra) => letra.toLowerCase())}` : null;
}

/** Ids de fase de pipeline_state.json (/implement) → fase del board. */
const DE_PIPELINE = {
  init: 'plan',
  db_infra: 'implement',
  stitch_designs: 'design',
  design_to_code: 'design',
  feature_code: 'implement',
  appscript: 'implement',
  n8n: 'implement',
  integration: 'implement',
  tests: 'tests',
  qa: 'tests',
  acceptance: 'tests',
  pr: 'review',
  merge: 'review',
};

/** Palabras del nombre de un checkpoint → fase (el primero que encaje). */
const PALABRAS = [
  [/discovery/i, 'discovery'],
  [/\bprd\b/i, 'prd'],
  [/\bplan\b/i, 'plan'],
  [/dise[ñn]o|design|lienzo|canvas/i, 'design'],
  [/\bpruebas?\b|\btests?\b|\bqa\b|acceptance|aceptaci/i, 'tests'],
  [/revisi[oó]n|review|\bpr\b|merge|fusi/i, 'review'],
  [/release|publica/i, 'release'],
];

/**
 * La fase: la de pipeline_state.json si la hay; si no, la del último checkpoint reciente (menos de
 * dos horas); si no, `implement` con UC activa e `idle` sin ella.
 */
export function faseActual({ pipeline, checkpoint, checkpointEdadS, uc } = {}) {
  const deP = DE_PIPELINE[pipeline?.current_phase];
  if (deP) return deP;
  if (checkpoint && (checkpointEdadS ?? Infinity) < 2 * 3600) {
    const nombre = String(checkpoint.phase_name || '');
    for (const [re, fase] of PALABRAS) if (re.test(nombre)) return fase;
    return 'implement';
  }
  return uc ? 'implement' : 'idle';
}

/**
 * Qué espera la sesión según el evento: una notificación de permiso → `permission`; la persona escribe
 * o una tool termina → `none`; el resto conserva lo que había. La de inactividad («esperando tu
 * respuesta») tampoco cuenta: que nadie escriba no es un motivo para estar parada (UC-17701).
 */
export function esperaTras(evento, entrada = {}, anterior = 'none') {
  if (evento === 'Notification') {
    const tipo = String(entrada.notification_type || '');
    const texto = String(entrada.message || '');
    return tipo === 'permission_prompt' || /permission|permiso/i.test(texto) ? 'permission' : anterior;
  }
  if (evento === 'UserPromptSubmit' || evento === 'PostToolUse') return 'none';
  if (evento === 'SessionStart' || evento === 'SessionEnd') return 'none';
  return anterior;
}

const hay = (lista) => Array.isArray(lista) && lista.length > 0;

/** Lo que se espera a mitad de un turno: cuando el turno acaba, ya no se espera. */
const DEL_TURNO = ['question', 'permission'];

/**
 * La espera tras el evento, con su motivo (UC-17703): `{ waiting, motivo, detalle, uc }`. Mientras se
 * conserva una espera con motivo se conserva también SU UC: con otra, el servidor contaría una nueva.
 * `decision`: lo que decide stop-reason-guard al acabar el turno (UC-17701), 'libre' o `{ motivo, uc }`; sin ella, lo
 * que diga el mensaje.
 */
export function esperaConMotivo({ evento, entrada = {}, anterior, uc = null, marcador, decision }) {
  const antes = {
    waiting: anterior?.waiting ?? 'none',
    motivo: anterior?.waiting_reason ?? null,
    detalle: anterior?.waiting_detail ?? null,
  };
  const igual = { ...antes, uc: antes.motivo ? anterior.uc_id ?? null : uc };
  const libre = { waiting: 'none', motivo: null, detalle: null, uc };
  const por = (motivo, detalle = null, suUc = uc) => ({ waiting: MOTIVOS[motivo].waiting, motivo, detalle, uc: suUc });

  if (evento === 'Stop' && decision) {
    if (decision === 'libre') return libre;
    const suUc = decision.uc ?? uc;
    return antes.motivo === decision.motivo && igual.uc === suUc ? igual : por(decision.motivo, null, suUc); // la misma espera sigue con su frase
  }
  if (evento === 'Stop') {
    // Un permiso negado no lanza PostToolUse: es el final del turno el que quita la espera.
    const base = DEL_TURNO.includes(antes.motivo) ? libre : igual;
    if (typeof entrada.last_assistant_message !== 'string') return base; // un Claude Code que aún no lo dice
    const dicho = leerMotivo(entrada.last_assistant_message);
    if (dicho) return por(dicho.motivo, dicho.detalle, dicho.uc ?? uc);
    if (base.motivo) return base; // sigue en pie: una herramienta o un mensaje de la persona lo habrían quitado
    if (hay(entrada.background_tasks) || hay(entrada.session_crons)) return base; // sigue sola: no está parada
    const suya = UC.test(marcador?.uc_id || '') && marcador.session_id === entrada.session_id;
    return suya ? por('no_reason', null, marcador.uc_id) : base;
  }
  if (evento === 'PreToolUse') {
    if (entrada.tool_name !== 'AskUserQuestion') return igual;
    return por('question', frase(entrada.tool_input?.questions?.[0]?.question));
  }
  // Un subagente trabaja mientras la sesión espera: lo suyo solo contesta a un permiso.
  if (evento === 'PostToolUse' && entrada.agent_id && antes.waiting !== 'permission') return igual;
  if (evento === 'Notification') {
    if (antes.motivo) return igual; // una pregunta con opciones también lanza el aviso de permiso
    const waiting = esperaTras(evento, entrada, antes.waiting);
    return waiting === 'permission' ? por('permission') : { ...libre, waiting };
  }
  return esperaTras(evento, entrada, antes.waiting) === 'none' ? libre : igual;
}

/** El latido que se enviaría, o null si no hay sesión o proyecto native que decir. */
export function latido({ evento, entrada = {}, proyecto, marcador, rama, pipeline, checkpoint, checkpointEdadS, anterior, decision }) {
  const sesion = String(entrada.session_id || '');
  if (!SESION.test(sesion) || !proyecto) return null;
  const espera = esperaConMotivo({
    evento, entrada, marcador, decision, uc: ucActiva({ marcador, rama }), anterior: anterior?.session_id === sesion ? anterior : null,
  });
  const nuevo = {
    project_id: proyecto,
    session_id: sesion,
    uc_id: espera.uc,
    phase: faseActual({ pipeline, checkpoint, checkpointEdadS, uc: espera.uc }),
    waiting: espera.waiting,
    ended: evento === 'SessionEnd',
  };
  if (espera.motivo) nuevo.waiting_reason = espera.motivo;
  if (espera.motivo && espera.detalle) nuevo.waiting_detail = espera.detalle;
  return nuevo;
}

/** ¿Toca enviarlo? Al empezar y al cerrar, siempre; si cambió algo, ya; si no, cada dos minutos. */
export function tocaEnviar(nuevo, anterior, ahora) {
  if (!nuevo) return false;
  if (nuevo.ended) return true;
  if (!anterior || anterior.session_id !== nuevo.session_id) return true;
  for (const k of ['uc_id', 'phase', 'waiting', 'waiting_reason', 'waiting_detail']) {
    if ((anterior[k] ?? null) !== (nuevo[k] ?? null)) return true;
  }
  return ahora - (anterior.sent_at || 0) >= INTERVALO_MS;
}
