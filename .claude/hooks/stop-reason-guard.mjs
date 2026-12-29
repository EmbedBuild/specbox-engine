#!/usr/bin/env node
/**
 * stop-reason-guard.mjs — por qué se para la sesión, al board (US-177 · UC-17703).
 * En esta versión NO BLOQUEA ni habla: solo manda la señal, y sale con 0 pase lo que pase. La regla
 * que obliga a decir el motivo llega en UC-17701.
 *
 * Eventos: Stop (lee del último mensaje la línea «Te espero: <motivo> · UC-XXXX · <lo que necesito>»;
 * sin ella, y con una UC en curso de esta sesión, dice que se ha parado sin motivo), PreToolUse de
 * AskUserQuestion (espera la respuesta a una pregunta) y PostToolUse de AskUserQuestion (ya la tiene).
 * Los motivos están en lib/parada.mjs; el estado y el envío, en lib/heartbeat-send.mjs, los mismos de
 * session-heartbeat. Va aparte porque la CLI identifica un registro por evento y fichero: uno nuevo de
 * session-heartbeat en PostToolUse no llegaría a los proyectos.
 *
 * SPECBOX_HEARTBEAT y SPECBOX_HEARTBEAT_DRY_RUN valen igual que en session-heartbeat.
 */

try {
  const { mandarLatido } = await import('./lib/heartbeat-send.mjs');
  mandarLatido();
} catch {
  // La señal nunca molesta a la sesión.
}
process.exit(0);
