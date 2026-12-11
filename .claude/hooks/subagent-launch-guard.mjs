#!/usr/bin/env node
/**
 * subagent-launch-guard.mjs — PreToolUse de Agent|Task: con una UC activa, el trabajo de una fase se lanza con el agente
 * de fase y su encargo no pide lanzar las pruebas del CI local (US-157 · UC-15701, medida `subagent_launch`).
 *
 * Sin UC activa (`.quality/active_uc.json` de menos de 24 h, `getActiveUC`) sale al momento, sin leer la política.
 * Con ella:
 *
 * - Tipo: `subagent_type` vacío o, normalizado (minúsculas, sin espacios, «-» ni «_»), `general-purpose`, `claude`
 *   (el comodín con todas las herramientas) o `fork` no se lanza; el mensaje dice que una fase va con
 *   `subagent_type: "specbox-fase"` y lo de solo leer con Explore o Plan. Si el proyecto no tiene la definición (`.claude/agents/specbox-fase.md` en la raíz del proyecto o en
 *   `CLAUDE_PROJECT_DIR`), se lanza con un aviso para instalarla: `specbox hooks update`.
 * - Encargo: si `tool_input.prompt` pide lanzar la mutación, el CI local, las e2e o las pruebas de aceptación, o
 *   incluye una variable del CI o de la mutación (`lib/encargo-pruebas.mjs`), no se lanza, sea del tipo que sea; el
 *   mensaje dice que esas pruebas las pasa el CI local de la sesión principal.
 *
 * La medida (lib/enforcement-policy.mjs) se lee solo cuando hay algo que aplicar: «block» (por defecto, también en
 * tableros que ya existían) impide el lanzamiento con exit 2 y el motivo por stderr; «warn» lo deja en una nota
 * (additionalContext); «off» no hace nada. Cada bloqueo (o aviso de «warn») va al tablero con la medida, la UC y el
 * tipo de subagente (`details.agent_type`, normalizado; `general-purpose` si no trae tipo), nunca el encargo:
 * FreeForm en línea; native en un proceso aparte que no se espera. SPECBOX_SUBAGENT_EVENTS=off no manda eventos.
 * Un error interno nunca bloquea.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MEDIDA = 'subagent_launch';
const POR = 'subagent-launch-guard';
const HERRAMIENTAS = new Set(['Agent', 'Task']);
// Sin espacios, «-» ni «_»: «General-Purpose », «general purpose» y «GENERAL_PURPOSE» son el genérico. `claude` es el
// comodín de Claude Code con todas las herramientas: cuenta igual.
const GENERICOS = new Set(['', 'generalpurpose', 'claude', 'fork']);
const AGENTE_DE_FASE = join('.claude', 'agents', 'specbox-fase.md');
const TIPO = /^[A-Za-z0-9_.:-]{1,64}$/;
const CLASES = {
  mutacion: 'la mutación',
  ci: 'el CI local',
  e2e: 'las pruebas e2e',
  aceptacion: 'las pruebas de aceptación',
};

// Proceso aparte para el tablero native: `node subagent-launch-guard.mjs --evento <raíz> '<argumentos JSON>'`.
if (process.argv[2] === '--evento') {
  try {
    const root = process.argv[3];
    const datos = JSON.parse(process.argv[4] || 'null');
    process.chdir(root);
    const { getProjectConfig } = await import('./lib/config.mjs');
    const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
    await recordEnforcementEvent({ ...datos, root, config: getProjectConfig(root), by: POR });
  } catch {
    // sin tablero: el bloqueo ya se hizo
  }
  process.exit(0);
}

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, 'utf8') || '{}') || {};
} catch {
  payload = {};
}
if (!HERRAMIENTAS.has(payload.tool_name || payload.toolName || '')) process.exit(0);

let salida = null;
try {
  salida = await comprobar(payload);
} catch {
  salida = null; // un error interno nunca bloquea
}
if (salida?.bloqueo) {
  process.stderr.write(`\n${salida.bloqueo}\n`);
  process.exit(2);
}
if (salida?.nota) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: salida.nota } }));
}
process.exit(0);

// ── La comprobación ────────────────────────────────────────────────

async function comprobar(entrada) {
  const { enterProjectRoot } = await import('./lib/project-root.mjs');
  const root = enterProjectRoot(entrada.cwd);
  const { getActiveUC, getProjectConfig } = await import('./lib/config.mjs');
  const ucId = getActiveUC()?.ucId || '';
  if (!ucId) return null;

  const input = entrada.tool_input && typeof entrada.tool_input === 'object' ? entrada.tool_input : {};
  const tipo = String(input.subagent_type ?? '').toLowerCase().replace(/\s+/g, '');
  const generico = GENERICOS.has(tipo.replace(/[-_]/g, ''));
  const { pideProbar } = await import('./lib/encargo-pruebas.mjs');
  const encargo = pideProbar(typeof input.prompt === 'string' ? input.prompt : '');
  if (!generico && !encargo) return null;

  // La medida, solo ahora: en native puede preguntar al tablero (caché de 10 min).
  const { leerPolitica, modoDe, textoDeMedida } = await import('./lib/enforcement-policy.mjs');
  const config = getProjectConfig(root);
  const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot, topeMs: 1500 });
  const modo = modoDe(politica, MEDIDA);
  if (modo === 'off') return null;

  const queTipo = tipo === '' ? 'sin tipo' : tipo.replace(/[-_]/g, '') === 'fork' ? 'que bifurca la sesión (fork)' : `genérico (${tipo.slice(0, 64)})`;
  const instalado = generico && agenteDeFaseInstalado(root);
  const sigue = modo === 'block' ? 'El subagente no se ha lanzado.' : 'La medida está en «warn»: el subagente se lanza.';
  const motivos = [];
  if (generico && instalado) {
    motivos.push(textoDeMedida({
      medida: MEDIDA,
      modo,
      motivo: `con la UC ${ucId} activa, el trabajo de una fase no se lanza con un subagente ${queTipo}.`,
      comoSeguir: `lánzalo con el agente de fase, subagent_type: "specbox-fase" (lee, edita y prueba solo lo que toca, sin el CLAUDE.md del proyecto); para leer o buscar, un subagente de solo lectura (Explore, Plan). ${sigue}`,
    }));
  }
  if (encargo) {
    motivos.push(textoDeMedida({
      medida: MEDIDA,
      modo,
      motivo: `con la UC ${ucId} activa, el encargo ${encargo.motivo}: esas pruebas (${CLASES[encargo.clase] ?? 'las del CI'}) las pasa el CI local de la sesión principal, no un subagente.`,
      comoSeguir: `quita esa parte del encargo: el subagente lanza el lint, la compilación y las pruebas de lo que toca, y la sesión principal pasa el CI local cuando termina la fase. ${sigue}`,
    }));
  }
  const instalar = generico && !instalado
    ? `[${POR}] Este proyecto no tiene el agente de fase (${AGENTE_DE_FASE}): el subagente ${queTipo} se lanza. Con una UC activa, el trabajo de una fase va con subagent_type: "specbox-fase"; instálalo con: specbox hooks update`
    : '';

  // Sin el agente de fase y con un encargo limpio: solo el aviso de instalación (no es un bloqueo).
  if (!motivos.length) return instalar ? { nota: instalar } : null;

  const agentType = tipo === '' ? 'general-purpose' : tipo;
  await registrarEvento({
    root,
    config,
    ucId,
    outcome: modo === 'block' ? 'blocked' : 'warned',
    details: TIPO.test(agentType) ? { agent_type: agentType } : {},
  });
  const texto = [...motivos, instalar].filter(Boolean).join('\n\n');
  return modo === 'block' ? { bloqueo: texto } : { nota: texto };
}

/** ¿Tiene el proyecto la definición del agente de fase? En la raíz del hook o en la carpeta del proyecto de la sesión. */
function agenteDeFaseInstalado(root) {
  const carpetas = [root, process.env.CLAUDE_PROJECT_DIR].filter(Boolean);
  return carpetas.some((dir) => existsSync(join(dir, AGENTE_DE_FASE)));
}

/** El evento del tablero, sin el encargo: FreeForm en línea; native en un proceso aparte que no se espera. */
async function registrarEvento({ root, config, ucId, outcome, details }) {
  if (process.env.SPECBOX_SUBAGENT_EVENTS === 'off') return;
  const args = { measure: MEDIDA, ucId, outcome, details };
  if (config.backendType === 'freeform') {
    try {
      const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
      await recordEnforcementEvent({ ...args, root, config, by: POR });
    } catch {
      // sin tablero: el bloqueo ya se hizo
    }
    return;
  }
  if (config.backendType !== 'native' || !config.boardId || process.env.SPECBOX_ENFORCEMENT_POLICY === 'off') return;
  try {
    const { spawn } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url), '--evento', root, JSON.stringify(args)], { detached: true, stdio: 'ignore' });
    hijo.unref();
  } catch {
    // sin proceso aparte: el bloqueo ya se hizo
  }
}
