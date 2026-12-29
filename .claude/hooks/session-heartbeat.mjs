#!/usr/bin/env node
/**
 * session-heartbeat.mjs — el latido de la sesión al board (US-99 · UC-9901).
 * NO BLOQUEA y es silencioso: nunca escribe nada para el agente ni sale con error.
 *
 * Eventos: SessionStart, PostToolUse, Notification, UserPromptSubmit y SessionEnd. Calcula el
 * latido (UC activa, fase del pipeline, si espera y por qué) y, si toca (al empezar, al cerrar, al
 * cambiar algo o cada dos minutos), lo manda en un proceso aparte que no se espera. Todo está en
 * lib/heartbeat-send.mjs, que comparte con stop-reason-guard. Solo en proyectos con board native.
 *
 * SPECBOX_HEARTBEAT=off lo apaga. SPECBOX_HEARTBEAT_DRY_RUN=<fichero> escribe el latido en ese
 * fichero en vez de enviarlo (pruebas).
 */

try {
  const { mandarLatido } = await import('./lib/heartbeat-send.mjs');
  mandarLatido();
} catch {
  // La señal nunca molesta a la sesión.
}
process.exit(0);
