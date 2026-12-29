#!/usr/bin/env node
/**
 * stop-reason-guard.mjs — una sesión con trabajo lanzado solo termina con un motivo (US-177 · UC-17701, UC-17703).
 *
 * En Stop, si queda trabajo de lo que lanzó la persona y la sesión no dice por qué se para («Te espero: <motivo> ·
 * UC-XXXX · <lo que necesito>»), sigue: exit 2 con lo que toca y cómo pararse bien. La regla, y cuándo no actúa, está
 * en lib/parada-regla.mjs. Un fallo propio, o un tablero que no responde, termina el turno como siempre.
 *
 * Además manda siempre la señal al board, sin esperarla: en Stop, por qué se para; en PreToolUse de AskUserQuestion, que
 * espera la respuesta a una pregunta; en PostToolUse, que ya la tiene. Los motivos están en lib/parada.mjs; el estado y
 * el envío, en lib/heartbeat-send.mjs, los mismos de session-heartbeat. Va aparte porque la CLI identifica un registro por
 * evento y fichero: uno nuevo de session-heartbeat en PostToolUse no llegaría a los proyectos.
 *
 * SPECBOX_HEARTBEAT y SPECBOX_HEARTBEAT_DRY_RUN valen igual que en session-heartbeat.
 */

let leida = null;
let decision = null;
try {
  const [{ readHookInput }, { enterProjectRoot }] = await Promise.all([import('./lib/utils.mjs'), import('./lib/project-root.mjs')]);
  leida = readHookInput();
  enterProjectRoot(leida.cwd);
  if (leida.event === 'Stop') {
    const { alTerminar } = await import('./lib/parada-regla.mjs');
    decision = await alTerminar(leida.payload);
  }
} catch {
  // Un fallo propio no detiene a nadie.
}
try {
  const { mandarLatido } = await import('./lib/heartbeat-send.mjs');
  if (leida) mandarLatido(leida, decision?.senal);
} catch {
  // La señal nunca molesta a la sesión.
}
if (decision?.sigue) {
  const { blockWith } = await import('./lib/output.mjs');
  blockWith(decision.aviso.titulo, decision.aviso.lineas);
}
process.exit(0);
