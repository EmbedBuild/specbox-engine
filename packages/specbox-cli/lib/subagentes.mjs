/**
 * UC-15001 — qué es un «subagente de revisión». Una sola definición: la usa `specbox ritmo` y con ella
 * se miden los «0 subagentes de revisión» de EP-23 (UC-14903, UC-14806, UC-14901, UC-15002).
 *
 * Un subagente es de revisión por su encargo, no por su tipo (casi todos son `general-purpose`):
 * - su descripción habla de evaluar, revisar, verificar o auditar (la regla de la medida del
 *   2026-12-05, `doc/research/revision-proporcional/historia.py` del orquestador);
 * - o su encargo lleva una marca de revisión: `record_review_verdict`, el encargo del revisor de
 *   diseño (`reviewer-brief`), el de la pasada por riesgo (`encargo-riesgo`), o AG-08, AG-09a y AG-09b.
 *
 * La pasada por riesgo de una historia (UC-14902) es de revisión: se cuenta, y se mide aparte por
 * historia.
 */

const REVIEW_DESCRIPTION = /evaluador|revisor|revisi[oó]n|verific|review|auditor/i;
const REVIEW_MARKERS = /record_review_verdict|reviewer-brief|encargo-riesgo|\bAG-0(8|9a|9b)\b/i;
/** Lo que se mira del encargo: el principio basta para las marcas y acota el coste. */
const PROMPT_HEAD = 8000;

export function isReviewSubagent(input = {}) {
  const description = typeof input?.description === "string" ? input.description : "";
  if (REVIEW_DESCRIPTION.test(description) || REVIEW_MARKERS.test(description)) return true;
  const prompt = typeof input?.prompt === "string" ? input.prompt.slice(0, PROMPT_HEAD) : "";
  return REVIEW_MARKERS.test(prompt);
}

/** Las herramientas con las que Claude Code lanza un subagente (las versiones antiguas, «Task»). */
export const SUBAGENT_TOOLS = new Set(["Agent", "Task"]);
