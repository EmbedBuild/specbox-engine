#!/usr/bin/env node
/**
 * subagent-guard.mjs — PreToolUse de cualquier herramienta: el tope de vida de cada subagente (US-157 · UC-15703)
 * y las órdenes que un subagente no lanza (UC-15702).
 *
 * Corre en CADA llamada, también de la sesión principal: sin `agent_id` en la entrada sale al momento, sin
 * cargar nada más que `node:fs`. Dentro de un subagente:
 *
 * 0. Órdenes vetadas (UC-15702, medida `subagent_commands`, «block» por defecto): en Bash, antes del tope,
 *    `lib/subagent-commands.mjs` reconoce el CI local, la mutación, las e2e, instalar un mutador y las esperas
 *    (`sleep` en un bucle while/until o de 10 s o más), también dentro de envoltorios (`bash -c`, `docker
 *    compose exec`, `cd … &&`, `npx`…). «block»: `deny` con el motivo y qué hacer (dejarlo para el CI local de
 *    la sesión principal y responder); «warn»: una nota; «off»: nada. `specbox.subagentes.ordenes` (`anadir`,
 *    `quitar`) de los settings cambia la lista. La llamada cuenta igual en el tope.
 *
 * 1. Protección (AC-08): un Write o Edit sobre `.quality/subagentes/`, o una orden de Bash que la borra, la
 *    mueve, la trunca o la reescribe, queda denegada (`lib/subagent-budget.mjs`, `tocaLaCuenta`).
 * 2. Cuenta: una línea por llamada en `.quality/subagentes/<agent_id>.jsonl` de la raíz del proyecto, con un
 *    solo `appendFileSync` (dos llamadas en paralelo nunca se pisan), también si la llamada se deniega.
 * 3. Escalón, con lo primero de llamadas, minutos (desde el arranque, sin pausas de más de 10 min) o contexto
 *    (la última respuesta de la transcripción del propio subagente, leída por la cola):
 *    - aviso (80 llamadas, 30 min o 120.000 tokens): nota para cerrar y resumir; la herramienta se ejecuta.
 *      Se repite cada 10 llamadas.
 *    - resumen (120, 45 min o 180.000): `permissionDecision: "deny"` con «responde ya con tu resumen», que le
 *      deja contestar con texto.
 *    - corte (130 llamadas, o 10 después de pedir el resumen): `deny` + `continue: false`, que detiene al
 *      subagente y deja seguir a la sesión principal.
 *    Umbrales en `specbox.subagentes.tope` de .claude/settings.local.json o .claude/settings.json.
 *
 * Las dos medidas (lib/enforcement-policy.mjs) se leen solo cuando hay algo que aplicar, y cada una va por su
 * lado. `subagent_budget`, «block» por defecto: «off» no hace nada; «warn» convierte el resumen, el corte y la
 * protección en avisos. Cada cambio de escalón va al tablero una vez, y cada orden vetada cada vez
 * (`record_enforcement_event`, outcome warned o blocked, y `details` sin texto: tipo de subagente y escalón,
 * llamadas, minutos y contexto, o la clase de orden): FreeForm en línea; native en un proceso aparte que no se
 * espera. Sin UC activa, solo una línea en .quality/logs/subagentes.jsonl (que lleva cada evento, con UC o sin
 * ella; las de órdenes con `measure`). Un error interno nunca deniega.
 *
 * SPECBOX_SUBAGENT_EVENTS=off no manda eventos al tablero.
 */

import { readFileSync } from 'node:fs';

const MEDIDA = 'subagent_budget';
const MEDIDA_ORDENES = 'subagent_commands';
const POR = 'subagent-guard';

// Proceso aparte para el tablero native: `node subagent-guard.mjs --evento <raíz> '<argumentos JSON>'`.
if (process.argv[2] === '--evento') {
  try {
    const root = process.argv[3];
    const datos = JSON.parse(process.argv[4] || 'null');
    process.chdir(root);
    const { getProjectConfig } = await import('./lib/config.mjs');
    const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
    await recordEnforcementEvent({ ...datos, root, config: getProjectConfig(root), by: POR });
  } catch {
    // sin tablero: queda la línea de .quality/logs/subagentes.jsonl
  }
  process.exit(0);
}

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, 'utf8') || '{}') || {};
} catch {
  payload = {};
}
// La sesión principal no trae agent_id: nada que contar.
if (typeof payload.agent_id !== 'string' || !payload.agent_id) process.exit(0);

let salida = null;
try {
  salida = await comprobar(payload);
} catch {
  salida = null; // un error interno nunca deniega
}
if (salida) process.stdout.write(JSON.stringify(salida));
process.exit(0);

// ── La comprobación de un subagente ────────────────────────────────

async function comprobar(entrada) {
  const lib = await import('./lib/subagent-budget.mjs');
  const id = entrada.agent_id;
  if (!lib.idValido(id)) return null;
  const { join } = await import('node:path');
  const { enterProjectRoot } = await import('./lib/project-root.mjs');
  const root = enterProjectRoot(entrada.cwd);
  const toolName = entrada.tool_name || '';
  const toolInput = entrada.tool_input && typeof entrada.tool_input === 'object' ? entrada.tool_input : {};

  // 1 y 2: ¿toca la cuenta? Se apunta la llamada igual, también la que se va a denegar.
  const toca = lib.tocaLaCuenta({ toolName, toolInput, root, cwd: entrada.cwd || root });
  if (lib.registrarLlamada(root, id, toolName)) lib.asegurarIgnorados(root);
  const ajustes = [leerJson(join(root, '.claude', 'settings.json')), leerJson(join(root, '.claude', 'settings.local.json'))];

  // 0: la orden vetada (UC-15702), antes del tope; la llamada ya cuenta.
  let veto = null;
  let ordenes = null;
  if (toolName === 'Bash' && typeof toolInput.command === 'string') {
    ordenes = await import('./lib/subagent-commands.mjs');
    veto = ordenes.clasificar(toolInput.command, ordenes.ordenesDe(...ajustes));
  }

  // 3: el escalón.
  const tope = lib.topeDe(...ajustes);
  const estado = lib.estadoDe({ root, agentId: id, payload: entrada, tope });
  const { existsSync } = await import('node:fs');
  const sinTranscripcionPorAvisar = estado.sinTranscripcion && !existsSync(lib.rutaMarca(root, id, 'sin-transcripcion'));
  if (!veto && !toca && !estado.escalon && !sinTranscripcionPorAvisar) return null;

  // Las medidas, solo ahora: en native puede preguntar al tablero (caché de 10 min). Cada una por su lado.
  const { getProjectConfig } = await import('./lib/config.mjs');
  const { leerPolitica, modoDe, textoDeMedida } = await import('./lib/enforcement-policy.mjs');
  const config = getProjectConfig(root);
  const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot, topeMs: 1500 });
  const modo = modoDe(politica, MEDIDA);
  const modoOrdenes = veto ? modoDe(politica, MEDIDA_ORDENES) : 'off';
  if (modo === 'off' && modoOrdenes === 'off') return null;

  const notas = [];
  let deniega = [];
  let detener = false;
  let parada = '';

  if (modoOrdenes !== 'off') {
    const texto = textoDeOrden({ veto, modo: modoOrdenes, textoDeMedida });
    if (modoOrdenes === 'block') deniega.push(texto);
    else notas.push(texto);
    await registrarEvento({
      root,
      config,
      id,
      medida: MEDIDA_ORDENES,
      details: ordenes.detallesDe({ agentType: entrada.agent_type, clase: veto.clase }),
      outcome: modoOrdenes === 'block' ? 'blocked' : 'warned',
      modo: modoOrdenes,
      registro: lib.REGISTRO,
    });
  }

  if (modo !== 'off') {
    const textos = textosDe({ estado, tope, modo, tipo: entrada.agent_type, textoDeMedida });
    parada = textos.parada;
    if (toca) {
      if (modo === 'block') deniega.push(textos.proteccion);
      else notas.push(textos.proteccion);
    }

    const e = estado.escalon;
    if (e) {
      const nuevo = lib.marcar(root, id, e, estado.llamadas);
      const desde = nuevo ? estado.llamadas : Number.isFinite(estado.marcas[e]) ? estado.marcas[e] : estado.llamadas;
      const toca10 = nuevo || (estado.llamadas > desde && (estado.llamadas - desde) % 10 === 0);
      if (e === 'aviso') {
        if (toca10) notas.push(textos.aviso);
      } else if (modo === 'block') {
        deniega = [e === 'corte' ? textos.corte : textos.resumen, ...deniega];
        detener = e === 'corte';
      } else if (toca10) {
        notas.push(e === 'corte' ? textos.corte : textos.resumen);
      }
      if (nuevo) {
        await registrarEvento({
          root,
          config,
          id,
          medida: MEDIDA,
          details: lib.detallesDe({ agentType: entrada.agent_type, step: e, llamadas: estado.llamadas, minutos: estado.minutos, contexto: estado.contexto }),
          outcome: e === 'aviso' || modo !== 'block' ? 'warned' : 'blocked',
          modo,
          registro: lib.REGISTRO,
        });
      }
    }

    if (estado.sinTranscripcion && lib.marcar(root, id, 'sin-transcripcion', estado.llamadas)) notas.push(textos.sinTranscripcion);
  }

  if (deniega.length) {
    return {
      ...(detener ? { continue: false, stopReason: parada } : {}),
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: [...deniega, ...notas].join('\n\n'),
      },
    };
  }
  if (notas.length) return { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: notas.join('\n\n') } };
  return null;
}

// ── Textos ─────────────────────────────────────────────────────────

/** 120000 → «120.000» (los números de cuatro cifras, sin punto). */
function miles(n) {
  return n >= 10_000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : String(n);
}

function textosDe({ estado, tope, modo, tipo, textoDeMedida }) {
  const umbral = (u) => `${u.llamadas} llamadas, ${u.minutos} min o ${miles(u.contexto)} tokens de contexto`;
  const medidas = `${estado.llamadas} llamadas, ${Math.floor(estado.minutos)} min${
    Number.isFinite(estado.contexto) ? ` y ~${miles(estado.contexto)} tokens de contexto` : ''
  }`;
  const resumen = 'qué hiciste, qué falta y qué ficheros tocaste';
  const sigue = 'La medida está en «warn»: la herramienta se ejecuta.';
  return {
    aviso: [
      '[subagent-guard] Tope de vida del subagente: ve cerrando.',
      `Llevas ${medidas} (el aviso llega a ${umbral(tope.aviso)}).`,
      `Termina lo que tienes entre manos y prepara tu resumen: ${resumen}. A ${umbral(tope.resumen)} cada herramienta quedará denegada.`,
      'Medida subagent_budget; esta herramienta se ejecuta.',
    ].join('\n'),
    resumen: textoDeMedida({
      medida: MEDIDA,
      modo,
      motivo: `el subagente llegó al tope de vida: ${medidas} (el resumen se pide a ${umbral(tope.resumen)}).`,
      comoSeguir: `no uses más herramientas: responde ya con tu resumen (${resumen}). Si pides ${tope.corte.tras_resumen} herramientas más, el subagente queda detenido.${modo === 'block' ? '' : ` ${sigue}`}`,
    }),
    corte: textoDeMedida({
      medida: MEDIDA,
      modo,
      motivo: `el subagente llegó al final de su tope de vida: ${medidas} (el corte llega a ${tope.corte.llamadas} llamadas o ${tope.corte.tras_resumen} después de pedirle el resumen).`,
      comoSeguir:
        modo === 'block'
          ? 'el subagente queda detenido; la sesión principal sigue y puede lanzar otro con un encargo más corto.'
          : `responde ya con tu resumen (${resumen}). ${sigue}`,
    }),
    proteccion: textoDeMedida({
      medida: MEDIDA,
      modo,
      motivo: 'la cuenta de llamadas de los subagentes (.quality/subagentes/) solo la escribe SpecBox: un subagente no puede borrarla, moverla ni reescribirla.',
      comoSeguir: modo === 'block' ? 'sigue con tu encargo sin tocar esa carpeta (leerla sí puedes).' : `no la toques. ${sigue}`,
    }),
    sinTranscripcion: '[subagent-guard] No encuentro la transcripción de este subagente: el tope de vida cuenta solo sus llamadas y sus minutos, sin el contexto.',
    parada: `SpecBox detuvo el subagente${typeof tipo === 'string' && tipo ? ` ${tipo.slice(0, 64)}` : ''}: llegó a su tope de vida (medida ${MEDIDA}).`,
  };
}

/**
 * El motivo y qué hacer con una orden vetada (UC-15702), sin repetir la orden. Las constantes van dentro: el
 * nivel superior del módulo llama a `comprobar` antes de llegar a cualquier `const` de aquí abajo.
 */
function textoDeOrden({ veto, modo, textoDeMedida }) {
  const ORDEN = {
    ci: 'el CI local',
    mutacion: 'la mutación',
    e2e: 'las pruebas e2e',
    instalacion: 'instalar un mutador (Stryker, Infection o mutmut)',
    espera: 'una espera: un sleep dentro de un bucle while o until, o de 10 s o más',
  };
  const sigue = modo === 'block' ? '' : ' La medida está en «warn»: la orden se ejecuta.';
  const resumen = 'responde con tu resumen (qué hiciste, qué ficheros tocaste y qué queda por probar)';
  if (veto.clase === 'espera') {
    return textoDeMedida({
      medida: MEDIDA_ORDENES,
      modo,
      motivo: `un subagente no espera; esta orden es ${ORDEN.espera}.`,
      comoSeguir: `no esperes: la sesión principal recibe un aviso cuando termina un proceso en segundo plano. Sigue con tu encargo o ${resumen}.${sigue}`,
    });
  }
  return textoDeMedida({
    medida: MEDIDA_ORDENES,
    modo,
    motivo: `probar es del CI local de la sesión principal: dentro de un subagente no se lanza ${ORDEN[veto.clase] || 'esta orden'} («${veto.programa}»).`,
    comoSeguir: `no la lances: déjala para el CI local de la sesión principal y ${resumen}. Sí puedes lanzar el lint, la compilación y las pruebas de lo que tocas.${sigue}`,
  });
}

// ── Eventos ────────────────────────────────────────────────────────

/**
 * Un evento de una medida: una línea en .quality/logs/subagentes.jsonl y, con UC activa, el evento del tablero
 * con sus `details` (sin texto). Las líneas de órdenes vetadas llevan `measure`; las del tope, no.
 */
async function registrarEvento({ root, config, id, medida, details, outcome, modo, registro }) {
  let ucId = '';
  try {
    const { getActiveUC } = await import('./lib/config.mjs');
    ucId = getActiveUC()?.ucId || '';
  } catch {
    ucId = '';
  }
  try {
    const { appendFileSync, mkdirSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const log = join(root, registro);
    mkdirSync(dirname(log), { recursive: true });
    const linea = { at: new Date().toISOString(), agent_id: id, ...(medida === MEDIDA ? {} : { measure: medida }), ...details, outcome, mode: modo, ...(ucId ? { uc_id: ucId } : {}) };
    appendFileSync(log, `${JSON.stringify(linea)}\n`);
  } catch {
    // sin registro local: no frena al subagente
  }
  if (!ucId || process.env.SPECBOX_SUBAGENT_EVENTS === 'off') return;
  const args = { measure: medida, ucId, outcome, details };
  if (config.backendType === 'freeform') {
    // Una línea en doc/tracking/enforcement_events.jsonl: local y al momento.
    try {
      const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
      await recordEnforcementEvent({ ...args, root, config, by: POR });
    } catch {
      // sin tablero: queda la línea local
    }
    return;
  }
  if (config.backendType !== 'native' || !config.boardId || process.env.SPECBOX_ENFORCEMENT_POLICY === 'off') return;
  try {
    // native: la red va en un proceso aparte que no se espera.
    const { spawn } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url), '--evento', root, JSON.stringify(args)], { detached: true, stdio: 'ignore' });
    hijo.unref();
  } catch {
    // sin proceso aparte: queda la línea local
  }
}

function leerJson(ruta) {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    return null;
  }
}
