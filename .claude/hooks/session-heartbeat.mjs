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
 * UC-17701: también apunta lo que la sesión sabe de su encargo (lib/parada-estado.mjs): qué lanzó la persona y si pidió
 * parar, con cada mensaje suyo, y que la sesión avanza, con cada tool. Eso no lo apaga SPECBOX_HEARTBEAT.
 *
 * SPECBOX_HEARTBEAT=off lo apaga. SPECBOX_HEARTBEAT_DRY_RUN=<fichero> escribe el latido en ese
 * fichero en vez de enviarlo (pruebas).
 */

try {
  const { readHookInput } = await import('./lib/utils.mjs');
  const { enterProjectRoot } = await import('./lib/project-root.mjs');
  const entrada = readHookInput();
  // Un solo git para los dos. Con el latido apagado, solo hace falta con un mensaje de la persona.
  if (process.env.SPECBOX_HEARTBEAT !== 'off' || entrada.event === 'UserPromptSubmit') enterProjectRoot(entrada.cwd);
  try {
    const { apuntarEvento } = await import('./lib/parada-estado.mjs');
    apuntarEvento(entrada);
  } catch {
    // Sin su encargo apuntado, la sesión sigue igual y el latido sale.
  }
  const { mandarLatido } = await import('./lib/heartbeat-send.mjs');
  mandarLatido(entrada);
} catch {
  // La señal nunca molesta a la sesión.
}
process.exit(0);
