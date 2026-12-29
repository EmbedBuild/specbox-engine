#!/usr/bin/env node
/**
 * stop-wait.mjs — la sesión parada sigue sola cuando la persona responde en el panel (US-177 · UC-17702).
 *
 * Va en Stop con `asyncRewake`: Claude Code lo lanza a la vez que stop-reason-guard y no lo espera. Si sale con 2, despierta
 * a la sesión con lo que escribe en stderr; en todo lo demás sale con 0 y en silencio, también si falla. Cuándo espera, cada
 * cuánto pregunta y cuándo acaba, en lib/espera-panel.mjs. Su `timeout` son 24 horas y él acaba un minuto antes.
 *
 * SPECBOX_PANEL_WAIT_MS cambia cada cuánto pregunta y SPECBOX_PANEL_WAIT_MAX_MS, cuánto espera, los dos en milisegundos.
 */

const padre = process.ppid; // lo primero: si cambia, quien lo lanzó ya no está
for (const senal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(senal, () => process.exit(0));
process.on('uncaughtException', () => process.exit(0));

let aviso = null;
let blockWith;
try {
  // Todo se carga antes de esperar: en 24 horas, los hooks del proyecto pueden haberse puesto al día.
  const [{ readHookInput }, { enterProjectRoot }, { esperar }, salida] = await Promise.all([
    import('./lib/utils.mjs'), import('./lib/project-root.mjs'), import('./lib/espera-panel.mjs'), import('./lib/output.mjs'),
  ]);
  blockWith = salida.blockWith;
  const { event, cwd, payload } = readHookInput();
  enterProjectRoot(cwd);
  if (event === 'Stop') aviso = await esperar(payload, { padre });
} catch {
  // Un fallo propio no despierta ni retiene a nadie.
}
if (aviso) blockWith(aviso.titulo, aviso.lineas);
process.exit(0);
