/**
 * lib/enforcement-policy.mjs — el modo de cada medida de EP-20 visto desde los hooks (US-122 · UC-12212).
 *
 * Los hooks y el servidor leen el mismo modo del tablero:
 *
 * - FreeForm: doc/tracking/policy.json, el mismo fichero que el servidor recibe en `policy_content`
 *   (MCP remoto) o lee del disco (MCP local).
 * - native: la tool `get_enforcement_policy` con la identidad del dispositivo; la respuesta se guarda
 *   en .quality/enforcement_policy.json durante 10 minutos. Sin red se usa la última copia y, sin
 *   copia, «warn».
 * - Trello y Plane: «warn» como máximo, como en el servidor.
 *
 * Un tablero sin política es uno que ya existía: cada medida en su modo de proyecto existente
 * («warn», salvo las cuatro de US-157, que nacen en «block» también ahí). El catálogo es el de
 * server/coordination/enforcement.py; tests/test_enforcement.py y tests/hooks/enforcement-policy.test.mjs
 * comprueban que coinciden. Nunca lanza: una política que no se puede leer se trata como un tablero que
 * ya existía.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cabecerasDelDispositivo, URL_POR_DEFECTO } from './heartbeat-send.mjs';
import { llamarTool } from './mcp-client.mjs';

export const MODES = ['off', 'warn', 'block'];
export const CAPPED_BACKENDS = new Set(['trello', 'plane']);
export const CACHE_MS = 10 * 60 * 1000;
export const CACHE_FILE = join('.quality', 'enforcement_policy.json');

/**
 * Clave → etiqueta, modo de un proyecto nuevo (`nuevo`, new_default) y de uno que ya existía (`existente`,
 * existing_default). Mismo orden, etiquetas y valores que MEASURES en el servidor; una entrada por línea.
 */
export const CATALOG = {
  context_budget: { label: 'presupuesto de contexto por subagente', nuevo: 'warn', existente: 'warn' },
  spec_in_pr: { label: 'el PRD cambia en la misma PR que el código', nuevo: 'warn', existente: 'warn' },
  spec_quality: { label: 'calidad de la spec al empezar una UC', nuevo: 'warn', existente: 'warn' },
  pending_decisions: { label: 'marcas «por decidir» al empezar una UC', nuevo: 'warn', existente: 'warn' },
  closing_evidence: { label: 'evidencia que pasa al cerrar una UC', nuevo: 'warn', existente: 'warn' },
  human_acceptance: { label: 'aceptación de una persona antes de fusionar', nuevo: 'warn', existente: 'warn' },
  ac_approval: { label: 'criterios aprobados al empezar una UC', nuevo: 'warn', existente: 'warn' },
  drift_gate: { label: 'puerta de desviación en el CI local', nuevo: 'warn', existente: 'warn' },
  impact_radius: { label: 'radio de impacto del cambio', nuevo: 'warn', existente: 'warn' },
  contract_first: { label: 'contrato antes de las pruebas', nuevo: 'warn', existente: 'warn' },
  commit_on_main: { label: 'commit en main o master', nuevo: 'warn', existente: 'warn' },
  subagent_budget: { label: 'tope de vida de cada subagente', nuevo: 'block', existente: 'block' },
  subagent_commands: { label: 'órdenes del CI local en subagentes', nuevo: 'block', existente: 'block' },
  subagent_launch: { label: 'subagente y encargo con una UC activa', nuevo: 'block', existente: 'block' },
  ci_rounds: { label: 'CI completos por UC', nuevo: 'block', existente: 'block' },
  orchestrator_code: { label: 'código de la sesión principal en /implement', nuevo: 'warn', existente: 'warn' },
  sealed_exam: { label: 'cambios del examen sellado, vistos por una persona', nuevo: 'warn', existente: 'warn' },
  machine_receipt: { label: 'criterios firmados por una máquina', nuevo: 'warn', existente: 'warn' },
  stop_reason: { label: 'motivo para pararse con trabajo a medias', nuevo: 'warn', existente: 'warn' },
};

/** Clave → modo de un proyecto nuevo (la forma de siempre de este catálogo). */
export const MEASURES = Object.fromEntries(Object.entries(CATALOG).map(([clave, m]) => [clave, m.nuevo]));
/** Clave → modo de un proyecto que ya existía (US-157). */
export const EXISTING_DEFAULTS = Object.fromEntries(Object.entries(CATALOG).map(([clave, m]) => [clave, m.existente]));

/** El modo de partida de una medida conocida según el origen del tablero, con el tope de Trello y Plane. */
function porDefecto(clave, origin, backendType) {
  const modo = origin === 'new' ? MEASURES[clave] : EXISTING_DEFAULTS[clave];
  return CAPPED_BACKENDS.has(backendType) && modo === 'block' ? 'warn' : modo;
}

/**
 * Medidas retiradas → la que las sustituye (UC-14903). Lo guardado con la clave antigua se lee como la
 * nueva mientras la nueva no tenga modo propio, igual que en el servidor.
 */
export const RETIRED_MEASURES = { independent_review: 'human_acceptance' };

/** El modo de cada medida a partir de lo guardado (o null), como effective_policy del servidor. */
export function modosDe(raw, backendType) {
  const origin = raw && (raw.origin === 'new' || raw.origin === 'existing') ? raw.origin : 'existing';
  const leidas = raw && typeof raw.measures === 'object' && raw.measures ? raw.measures : {};
  const guardadas = { ...leidas };
  for (const [vieja, nueva] of Object.entries(RETIRED_MEASURES)) {
    if (!MODES.includes(guardadas[nueva]?.mode) && MODES.includes(leidas[vieja]?.mode)) guardadas[nueva] = leidas[vieja];
  }
  const modos = {};
  const explicitas = [];
  const bloqueaDesde = {};
  for (const clave of Object.keys(MEASURES)) {
    const entrada = guardadas[clave];
    const guardada = !!entrada && MODES.includes(entrada.mode);
    // Sin modo guardado (o de un servidor que aún no conoce la medida): el de partida según el origen.
    let modo = guardada ? entrada.mode : porDefecto(clave, origin, backendType);
    if (CAPPED_BACKENDS.has(backendType) && modo === 'block') modo = 'warn';
    modos[clave] = modo;
    // UC-12215: la puso una persona (no es el valor por defecto del tablero).
    if (guardada && entrada.source !== 'default') explicitas.push(clave);
    // UC-12401: desde cuándo bloquea, para saber si una UC empezó antes de la regla.
    if (modo === 'block' && typeof entrada?.block_since === 'string') bloqueaDesde[clave] = entrada.block_since;
  }
  return { origin, backendType, modos, explicitas, bloqueaDesde };
}

/**
 * El modo de una medida en una política leída con leerPolitica. Sin política o sin esa clave, el de partida
 * de la medida según el origen (sin política, un tablero que ya existía); «warn» si no la conoce.
 */
export function modoDe(politica, medida) {
  const modo = politica?.modos?.[medida];
  if (MODES.includes(modo)) return modo;
  if (!Object.hasOwn(MEASURES, medida)) return 'warn';
  return porDefecto(medida, politica?.origin === 'new' ? 'new' : 'existing', politica?.backendType);
}

function leerJson(ruta) {
  try {
    return JSON.parse(readFileSync(ruta, 'utf-8'));
  } catch {
    return null;
  }
}

/** La política native de la caché si es de este proyecto (y su edad), o null. */
function deLaCache(root, proyecto) {
  const copia = leerJson(join(root, CACHE_FILE));
  if (!copia || copia.project_id !== proyecto || typeof copia.fetched_at !== 'number') return null;
  return copia;
}

/**
 * La política del proyecto: { origin, backendType, modos, fuente }.
 * `fuente` dice de dónde salió: policy.json, tablero, caché, caché antigua o por defecto.
 * `conexion`: una ya abierta con el tablero, la de abrirSesion (lib/mcp-client.mjs), para no abrir otra.
 */
export async function leerPolitica({
  root = process.cwd(),
  backendType = '',
  boardId = '',
  trackingDir = '',
  env = process.env,
  fetchImpl = fetch,
  cabeceras,
  ahora = Date.now(),
  topeMs = 2500,
  conexion,
} = {}) {
  if (CAPPED_BACKENDS.has(backendType)) return { ...modosDe(null, backendType), fuente: 'por defecto' };

  if (backendType === 'freeform') {
    const ruta = join(trackingDir || join(root, 'doc', 'tracking'), 'policy.json');
    const raw = existsSync(ruta) ? leerJson(ruta) : null;
    return { ...modosDe(raw, backendType), fuente: raw ? 'policy.json' : 'por defecto' };
  }

  if (backendType !== 'native' || !boardId) return { ...modosDe(null, backendType), fuente: 'por defecto' };

  const copia = deLaCache(root, boardId);
  if (copia && ahora - copia.fetched_at < CACHE_MS) return { ...modosDe(copia.policy, 'native'), fuente: 'caché' };

  if (env.SPECBOX_ENFORCEMENT_POLICY !== 'off') {
    try {
      const url = env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
      const h = cabeceras ?? (conexion ? {} : await cabecerasDelDispositivo({ ...env, CLAUDE_CODE_MCP_SERVER_URL: url }));
      if (conexion || h.Authorization) {
        const r = conexion ? await conexion.llamar('get_enforcement_policy', { board_id: boardId }) : await llamarTool({
          url,
          cabeceras: h,
          nombre: 'get_enforcement_policy',
          args: { board_id: boardId },
          topeMs,
          fetchImpl,
        });
        if (r?.success && r.policy) {
          // Se guarda lo que el servidor considera guardado: origen y modo de cada medida.
          const policy = {
            origin: r.policy.origin,
            measures: Object.fromEntries(
              Object.entries(r.policy.measures || {}).map(([k, v]) => [
                k,
                { mode: v?.mode, source: v?.source, ...(v?.block_since ? { block_since: v.block_since } : {}) },
              ]),
            ),
          };
          try {
            const destino = join(root, CACHE_FILE);
            mkdirSync(dirname(destino), { recursive: true });
            writeFileSync(destino, `${JSON.stringify({ project_id: boardId, fetched_at: ahora, policy }, null, 2)}\n`);
          } catch {
            // sin caché la próxima vez se vuelve a preguntar
          }
          return { ...modosDe(policy, 'native'), fuente: 'tablero' };
        }
      }
    } catch {
      // sin red o con el tablero caído: la última copia o «warn»
    }
  }
  if (copia) return { ...modosDe(copia.policy, 'native'), fuente: 'caché antigua' };
  return { ...modosDe(null, 'native'), fuente: 'por defecto' };
}

/** El texto de un aviso o de un bloqueo de una medida: medida, motivo y cómo seguir (AC-06). */
export function textoDeMedida({ medida, modo, motivo, comoSeguir }) {
  const que = modo === 'block' ? 'SpecBox detuvo la operación' : 'Aviso de SpecBox';
  return `${que} por la medida ${medida}. Motivo: ${motivo} Cómo seguir: ${comoSeguir}`;
}
