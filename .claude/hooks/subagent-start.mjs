#!/usr/bin/env node
/**
 * subagent-start.mjs — SubagentStart: la hora de arranque de cada subagente (US-157 · UC-15703).
 * NO BLOQUEA y hoy es silencioso: nunca escribe nada para el agente ni sale con error.
 *
 * Claude Code lo lanza al arrancar un subagente, con `agent_id` y `agent_type` en la entrada. Apunta la
 * hora en `.quality/subagentes/<agent_id>.inicio` de la raíz del proyecto (`projectRoot`, no la carpeta de
 * la sesión), una sola vez: al reanudar el subagente no se pisa, y las pausas largas las descuenta
 * subagent-guard. Con esa hora, los minutos del tope de vida cuentan desde el arranque, no desde la primera
 * herramienta. De paso deja la carpeta fuera de git y borra las cuentas de hace más de 7 días.
 *
 * SubagentStart admite `additionalContext` (sin bloqueo): `contextoParaElSubagente` devuelve las líneas
 * que se añaden al contexto del subagente. Hoy ninguna; la regla «probar es del CI local» llega con
 * UC-15702.
 */

import { readFileSync } from 'node:fs';

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, 'utf8') || '{}') || {};
} catch {
  payload = {};
}

try {
  const { apuntarInicio, asegurarIgnorados, idValido, podar } = await import('./lib/subagent-budget.mjs');
  if (idValido(payload.agent_id)) {
    const { projectRoot } = await import('./lib/project-root.mjs');
    const root = projectRoot({ cwd: payload.cwd });
    apuntarInicio(root, payload.agent_id, payload.agent_type);
    asegurarIgnorados(root);
    podar(root);
  }
} catch {
  // la hora de arranque nunca frena a un subagente: sin ella, el tope cuenta desde su primera llamada
}

const lineas = contextoParaElSubagente(payload);
if (lineas.length) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: lineas.join('\n') } }));
}
process.exit(0);

/** Lo que se añade al contexto de cada subagente al arrancar (UC-15702 añadirá la regla del CI local). */
function contextoParaElSubagente() {
  return [];
}
