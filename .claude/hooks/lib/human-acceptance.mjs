/**
 * lib/human-acceptance.mjs — si la aceptación de una persona deja fusionar una UC (UC-14903).
 *
 * La misma regla que `human_acceptance_result` de server/review.py (una prueba compara las dos):
 * - solo cuenta lo que hace una persona; los veredictos de un agente (evaluadores de antes de la 6.53.0)
 *   se ignoran;
 * - una UC que una persona devolvió después de aceptarla no se fusiona;
 * - la aceptación de una persona (el panel) basta en cualquier nivel de autopilot;
 * - en «agresivo», y en FreeForm (sin panel), no se pide nada más;
 * - fuera de «agresivo», en native, hace falta la persona;
 * - solo cuentan los veredictos vigentes: caducan (`voided_at`) cuando la UC vuelve a trabajo, y el
 *   «aceptada» de una persona solo cuenta mientras su aceptación sigue en pie (UC-12404).
 */

export const AGGRESSIVE = 'agresivo';
const VERDICTS = new Set(['accepted', 'returned']);

function counts(v, human) {
  if (!v || v.by_kind !== 'person' || !VERDICTS.has(v.verdict) || v.voided_at) return false;
  return human || v.verdict !== 'accepted';
}

function latest(verdicts, human = false) {
  const valid = (Array.isArray(verdicts) ? verdicts : []).filter((v) => counts(v, human));
  if (!valid.length) return null;
  return valid.reduce((a, b) => (String(b.at ?? '') >= String(a.at ?? '') ? b : a));
}

/** `{ ok, reason_code?, reason? }` con los mismos códigos y textos que el servidor. */
export function humanAcceptance({ humanAcceptance: accepted = null, verdicts = [], level = '', backendType = '' } = {}) {
  const last = latest(verdicts, Boolean(accepted));
  if (last && last.verdict === 'returned') {
    return { ok: false, reason_code: 'returned', reason: `Una persona devolvió la UC: ${last.reason || 'sin motivo'}.` };
  }
  if (accepted || level === AGGRESSIVE || backendType === 'freeform') return { ok: true };
  return {
    ok: false,
    reason_code: 'no_person_acceptance',
    reason: 'Falta que una persona acepte la UC en el panel (fuera del autopilot «agresivo»).',
  };
}

/**
 * La aceptación que pide la fusión. «Agresivo» la ahorra, salvo con criterios que solo declara el agente (`declared`,
 * UC-17404) o con el examen sin comprobar: ahí hace falta la persona en cualquier nivel.
 */
export const aceptacionParaFusionar = ({ declared = [], examenSinComprobar = false, level = '', ...uc }) =>
  humanAcceptance({ ...uc, level: declared.length || examenSinComprobar ? '' : level });

/**
 * Si una UC en revisión necesita a la persona para fusionarse (UC-17701): su examen cambió y no lo ha visto, o falta su
 * aceptación. `examen`: lo que responde check_exam; null si no se ha podido comprobar.
 */
export const necesitaPersona = ({ examen = null, ...uc }) =>
  examen?.needs_person === true || !aceptacionParaFusionar({ ...uc, examenSinComprobar: !examen }).ok;

export const HUMAN_HOW_TO =
  'Una persona revisa la UC en revisión y la acepta desde el panel («Aceptar UC»). En autopilot ' +
  '«agresivo» no hace falta.';
