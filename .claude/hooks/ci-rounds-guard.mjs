#!/usr/bin/env node
/**
 * ci-rounds-guard.mjs — PreToolUse de Bash (`if: Bash(*ci-local*)`, `Bash(*ci:local*)` y `Bash(*specbox* recibo *)`):
 * la sesión principal cuenta sus CI completos por UC y repositorio (US-157 · UC-15704, medida `ci_rounds`).
 *
 * Sin una orden que lance el CI local (`bash scripts/ci-local.sh`, `./scripts/ci-local.sh`, `pnpm ci:local`…, con
 * `cd <satélite> &&` o la ruta del script delante, o `specbox recibo UC-…`, que lo pasa en una copia limpia y cuenta
 * igual, UC-17403; lib/ci-rounds.mjs) o sin UC activa, sale enseguida. Con las dos:
 *
 * 1. Apunta en `.quality/ci_rondas/<uc>.jsonl` (raíz del proyecto, fuera de git) el resultado de la ejecución anterior
 *    de ese repositorio si aún no está, leyendo el estado del CI local estándar (lib/ci-local-state.mjs): id (el
 *    `inicio` de inicio.json), commit, verde o rojo y los bloques que fallaron. Solo cuenta una ejecución completa
 *    que lanzó esta sesión con la UC activa; en marcha o interrumpida no cuenta, cortada por su límite es roja y un
 *    bloque en «aviso» no la pone en rojo. Esto se hace en cada lanzamiento, también en uno parcial: el CI borra su
 *    carpeta de estado al arrancar.
 * 2. Con tres rojas completas seguidas (desde la última verde) de ese repositorio, un CI completo no arranca (exit 2)
 *    y el mensaje enseña las tres (commit y bloques) y cómo pedir permiso a una persona:
 *    `skip_enforcement(measure="ci_rounds", uc_id, reason)` desde la sesión principal (un subagente recibe
 *    SUBAGENT_CANNOT_APPROVE). El hook lo gasta en ese intento con `use_enforcement_skip(measure, uc_id, head,
 *    fingerprint)`: head = HEAD del repositorio, fingerprint = sha256 de los tres ids. Repetir el mismo intento lo
 *    reutiliza; un CI más en rojo pide otro. Un CI parcial (con nombres de bloques) siempre arranca y no cuenta.
 * 3. Apunta el lanzamiento (repositorio, completo o no, hora) y deja seguir.
 *
 * La política solo se lee con tres rojas: «block» (por defecto, también en tableros que ya existían), «warn» (nota)
 * u «off» (nada). El bloqueo, cada permiso gastado y el aviso de «warn» van al tablero con la medida y la UC
 * (`record_enforcement_event`: blocked, passed, warned; FreeForm: doc/tracking/enforcement_events.jsonl). Un error
 * interno nunca bloquea.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { readHookInput } from './lib/utils.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { enterProjectRoot } from './lib/project-root.mjs';
import { getActiveUC, getProjectConfig } from './lib/config.mjs';
import { ciStateDir, hasStandardCi, readCiState, reciboStateDir } from './lib/ci-local-state.mjs';
import {
  MEDIDA, TOPE, apuntar, huellaDe, lanzamientos, leerCuenta, mensaje, real, resultadoDe, rojasSeguidas, rondaDe,
} from './lib/ci-rounds.mjs';

const POR = 'ci-rounds-guard';
const MAX_USED_SKIPS = 20;
const UC_ID = /^UC-\d{1,6}[a-z]?$/;

const { toolInput, cwd } = readHookInput();
const lanz = lanzamientos(String(toolInput.command || ''), cwd);
if (!lanz.length) process.exit(0);

let salida = null;
try {
  salida = await comprobar();
} catch {
  salida = null; // un error interno nunca bloquea
}
if (salida?.bloqueo) blockWith(salida.bloqueo.titulo, salida.bloqueo.lineas);
if (salida?.nota) noteWith('PreToolUse', salida.nota.titulo, salida.nota.lineas);
process.exit(0);

// ── La comprobación ────────────────────────────────────────────────

async function comprobar() {
  const root = enterProjectRoot(cwd);
  const ucId = getActiveUC()?.ucId || '';
  if (!UC_ID.test(ucId)) return null;

  // 1. Apunta lo que dejó la ejecución anterior de cada repositorio y mira sus rojas.
  const juicios = [];
  for (const l of lanz) {
    const repo = repositorio(l.dir);
    if (!repo || !hasStandardCi(repo.top)) continue;
    let lineas = leerCuenta(root, ucId);
    for (const recibo of [false, true]) {
      const estado = readCiState((recibo ? reciboStateDir : ciStateDir)(repo.top, l.env));
      const ronda = rondaDe({ lineas, ucId, repo: repo.clave, res: resultadoDe(estado, repo.top, recibo) });
      if (ronda && apuntar(root, ucId, ronda)) lineas = [...lineas, ronda];
    }
    const rojas = l.completo ? rojasSeguidas(lineas, repo.clave) : [];
    juicios.push({ l, repo, rojas: rojas.length >= TOPE ? rojas.slice(-TOPE) : null });
  }

  // 2. Tres rojas seguidas: la medida decide.
  const notas = [];
  const pendientes = juicios.filter((j) => j.rojas);
  if (pendientes.length) {
    const { leerPolitica, modoDe } = await import('./lib/enforcement-policy.mjs');
    const board = tablero(root);
    const politica = await leerPolitica({ root, backendType: board.backendType, boardId: board.boardId, trackingDir: board.trackingDir });
    const modo = modoDe(politica, MEDIDA);
    if (modo !== 'off') {
      const bloqueos = [];
      for (const j of pendientes) {
        const nombre = basename(j.repo.top);
        if (modo === 'warn') {
          const m = mensaje({ ucId, nombre, rojas: j.rojas, modo });
          notas.push(m.titulo, ...m.lineas);
          await evento({ root, board, ucId, outcome: 'warned' });
          continue;
        }
        const permiso = await gastarPermiso({ board, ucId, head: j.repo.head, fingerprint: huellaDe(j.rojas) });
        if (permiso) {
          const { skip, reused } = permiso;
          notas.push(`[${POR}] Tres CI completos seguidos en rojo de ${nombre} en la ${ucId}: este arranca con el permiso de ${skip.by || 'una persona'} (${skip.at || 'sin fecha'}): «${skip.reason || ''}». Vale para este CI completo.`);
          if (!reused) await evento({ root, board, ucId, outcome: 'passed' });
          continue;
        }
        bloqueos.push(mensaje({ ucId, nombre, rojas: j.rojas, modo }));
      }
      if (bloqueos.length) {
        await evento({ root, board, ucId, outcome: 'blocked' });
        return { bloqueo: { titulo: bloqueos[0].titulo, lineas: bloqueos.flatMap((b, i) => (i ? [b.titulo, ...b.lineas] : b.lineas)) } };
      }
    }
  }

  // 3. Apunta los lanzamientos que arrancan.
  for (const j of juicios) {
    apuntar(root, ucId, { tipo: 'lanzamiento', uc_id: ucId, repo: j.repo.clave, completo: j.l.completo, bloques: j.l.bloques, at: Date.now(), ...(j.l.recibo && { recibo: true }) });
  }
  return notas.length ? { nota: { titulo: notas[0], lineas: notas.slice(1) } } : null;
}

/** El repositorio de una carpeta: su raíz, su clave (la ruta real) y su HEAD completo; null fuera de git. */
function repositorio(dir) {
  let top = '';
  let head = '';
  try {
    [top, head] = execFileSync('git', ['rev-parse', '--show-toplevel', 'HEAD'], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
    }).trim().split('\n');
  } catch {
    // sin commits, rev-parse HEAD falla: se prueba solo la raíz
    try {
      top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
      }).trim();
    } catch {
      return null;
    }
  }
  if (!top) return null;
  return { top, clave: real(top), head: /^[0-9a-f]{40}$/.test(head || '') ? head : '0'.repeat(40) };
}

/** El tablero de la UC activa (en un satélite, el del orquestador), como en impact-radius-guard. */
function tablero(root) {
  const config = getProjectConfig(root);
  let marker = null;
  try {
    marker = JSON.parse(readFileSync(join(root, '.quality', 'active_uc.json'), 'utf8'));
  } catch {
    marker = null;
  }
  const boardId = marker?.board_id || config.boardId;
  const backendType = marker?.board_id && marker.board_id !== config.boardId
    ? (marker.reservation?.backend === 'native' || /^[\w.-]+\/[\w.-]+$/.test(marker.board_id) ? 'native' : config.backendType)
    : config.backendType;
  const trackingDir = config.freeformRoot && isAbsolute(config.freeformRoot) ? config.freeformRoot : join(root, 'doc', 'tracking');
  return { ...config, boardId, backendType, trackingDir };
}

/** El permiso de una persona, gastado en este intento: FreeForm en policy.json; native con use_enforcement_skip. */
async function gastarPermiso({ board, ucId, head, fingerprint }) {
  if (board.backendType === 'freeform') return gastarEnFreeform({ trackingDir: board.trackingDir, ucId, head, fingerprint });
  if (board.backendType !== 'native' || !board.boardId || process.env.SPECBOX_ENFORCEMENT_POLICY === 'off') return null;
  try {
    const { cabecerasDelDispositivo, URL_POR_DEFECTO } = await import('./lib/heartbeat-send.mjs');
    const { llamarTool } = await import('./lib/mcp-client.mjs');
    const url = process.env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
    const cabeceras = await cabecerasDelDispositivo({ ...process.env, CLAUDE_CODE_MCP_SERVER_URL: url });
    if (!cabeceras.Authorization) return null;
    const r = await llamarTool({
      url, cabeceras, nombre: 'use_enforcement_skip',
      args: { board_id: board.boardId, measure: MEDIDA, uc_id: ucId, head, fingerprint }, topeMs: 4000,
    });
    return r?.success && r.skip ? { skip: r.skip, reused: !!r.reused } : null;
  } catch {
    return null;
  }
}

/** FreeForm: el mismo `use_skip` del servidor sobre doc/tracking/policy.json. */
function gastarEnFreeform({ trackingDir, ucId, head, fingerprint }) {
  const ruta = join(trackingDir, 'policy.json');
  let raw = null;
  try {
    raw = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const usados = Array.isArray(raw.used_skips) ? raw.used_skips.filter((u) => u && typeof u === 'object') : [];
  const otraVez = usados.find((u) => u.measure === MEDIDA && u.uc_id === ucId && u.head === head && u.fingerprint === fingerprint);
  if (otraVez?.skip) return { skip: otraVez.skip, reused: true };
  const skips = Array.isArray(raw.skips) ? raw.skips : [];
  const i = skips.findIndex((s) => s?.measure === MEDIDA && s?.uc_id === ucId);
  if (i < 0) return null;
  const skip = skips[i];
  const entrada = { measure: MEDIDA, uc_id: ucId, head, fingerprint, skip, at: new Date().toISOString() };
  try {
    writeFileSync(ruta, `${JSON.stringify({
      ...raw, skips: [...skips.slice(0, i), ...skips.slice(i + 1)], used_skips: [...usados, entrada].slice(-MAX_USED_SKIPS),
    }, null, 2)}\n`);
  } catch {
    return null;
  }
  return { skip, reused: false };
}

/** El evento del tablero: la medida y la UC (sin la orden). */
async function evento({ root, board, ucId, outcome }) {
  try {
    const { recordEnforcementEvent } = await import('./lib/enforcement-events.mjs');
    await recordEnforcementEvent({ root, config: board, measure: MEDIDA, ucId, outcome, by: POR, details: { command_class: 'ci' } });
  } catch {
    // sin tablero: la decisión ya está tomada
  }
}
