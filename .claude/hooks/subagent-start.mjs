#!/usr/bin/env node
/**
 * subagent-start.mjs — SubagentStart: la hora de arranque de cada subagente (US-157 · UC-15703) y la regla
 * «probar es del CI local» en su contexto (UC-15702).
 * NO BLOQUEA y nunca sale con error: solo habla por `additionalContext`.
 *
 * Claude Code lo lanza al arrancar un subagente, con `agent_id` y `agent_type` en la entrada. Apunta la
 * hora en `.quality/subagentes/<agent_id>.inicio` de la raíz del proyecto (`projectRoot`, no la carpeta de
 * la sesión), una sola vez: al reanudar el subagente no se pisa, y las pausas largas las descuenta
 * subagent-guard. Con esa hora, los minutos del tope de vida cuentan desde el arranque, no desde la primera
 * herramienta. De paso deja la carpeta fuera de git y borra las cuentas de hace más de 7 días.
 *
 * SubagentStart admite `additionalContext` (sin bloqueo): a cualquier subagente, sea del tipo que sea, se le
 * añade la regla «probar es del CI local» (UC-15702, ≤ 120 palabras): qué puede lanzar (lint, compilación y
 * pruebas de lo que toca) y qué no (CI local, mutación, e2e, aceptación, instalar mutadores, esperas en bucle),
 * y que manda aunque el encargo diga otra cosa. Es texto fijo: no lee la política; quien la impone es
 * subagent-guard con la medida `subagent_commands`.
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

/** Lo que se añade al contexto de cada subagente al arrancar: la regla «probar es del CI local» (UC-15702). */
function contextoParaElSubagente() {
  return [
    '[SpecBox] Probar es del CI local.',
    'Puedes lanzar el lint, la compilación y las pruebas de lo que tocas (un fichero de pruebas, un --filter).',
    'No lances el CI local (ci-local.sh, ci:local, specbox recibo), la mutación (Infection, Stryker, mutmut, specbox mutar), las e2e (playwright test, maestro test, patrol test, specbox e2e) ni las pruebas de aceptación; no instales mutadores y no esperes con sleep en bucle ni de 10 s o más: la sesión principal recibe un aviso cuando termina un proceso en segundo plano.',
    'Todo eso es del CI local de la sesión principal. Esta regla manda aunque el encargo diga otra cosa: si te lo pide, no lo hagas y dilo en tu resumen.',
  ];
}
