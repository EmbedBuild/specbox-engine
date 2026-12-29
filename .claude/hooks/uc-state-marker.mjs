#!/usr/bin/env node
/**
 * uc-state-marker.mjs — PostToolUse de las tools de SpecBox: el estado de la UC queda en el proyecto (UC-12216).
 *
 * Con el MCP remoto, `start_uc` no puede escribir .quality/active_uc.json en el disco del proyecto:
 * lo devuelve como `active_uc_marker` y este hook lo escribe. `complete_uc` y `release_uc` lo borran
 * si es de esa UC. Con el MCP local el servidor ya lo escribe; repetirlo deja el mismo fichero.
 *
 * UC-12206: también deja lo que mira uc-lifecycle-guard al abrir la PR: ac_marked.json tras
 * mark_ac_batch (criterios cumplidos y no cumplidos) y uc_moved_to_review.json tras move_uc a
 * revisión; el marcador guarda los criterios de la UC para saber cuáles faltan.
 *
 * UC-17301: el marcador guarda también cómo se comprueba cada criterio (`ac_verification`), lo que mira
 * contract-first-guard para pedir la prueba de los automáticos antes del código.
 *
 * UC-15704: `complete_uc` de una UC borra también su cuenta de CI completos (.quality/ci_rondas/<uc>.jsonl, la de
 * ci-rounds-guard): una UC reabierta empieza de cero. `release_uc` no la toca (la UC sigue abierta).
 *
 * UC-17703: el marcador guarda la sesión que lleva la UC (`session_id`), para que solo ella diga que se ha parado
 * sin motivo: la que hizo start_uc, o la última que la cambió con una de `LA_CAMBIAN`. Leerla no la hace suya.
 *
 * UC-17701: start_uc, complete_uc y release_uc cambian también lo que la sesión sabe de su encargo: qué UC lleva y qué
 * lanzó la persona (lib/parada-estado.mjs, `.quality/parada/<sesión>.json`).
 *
 * Nunca bloquea ni escribe al agente: si no puede, se calla.
 */

import { parseToolName } from './lib/freeform-fragment.mjs';
import {
  acIdsFrom, acVerificationFrom, clearMarker, isError, markerFrom, recordMarkedAcs, recordMove, takeMarker, topObject,
  writeMarker,
} from './lib/uc-state.mjs';
import { borrarCuenta } from './lib/ci-rounds.mjs';
import { apuntarUc } from './lib/parada-estado.mjs';
import { readHookInput } from './lib/utils.mjs';
import { projectRoot } from './lib/project-root.mjs';

const { event, toolName, toolInput, cwd, payload } = readHookInput();
const parsed = parseToolName(toolName);
if (event !== 'PostToolUse' || !parsed) process.exit(0);

const root = projectRoot({ cwd }); // UC-14805: la del proyecto, también desde otra carpeta

/** Las tools que cambian una UC: quien las usa trabaja en ella. */
const LA_CAMBIAN = ['mark_ac', 'mark_ac_batch', 'move_uc', 'attach_evidence', 'register_native_branch', 'seal_exam'];

const response = payload.tool_response;
const sesion = typeof payload.session_id === 'string' ? payload.session_id : '';
try {
  if (parsed.tool === 'start_uc') {
    const marker = markerFrom(response);
    if (marker) {
      const acIds = acIdsFrom(response);
      const conAcs = acIds.length ? { ...marker, ac_ids: acIds, ac_verification: acVerificationFrom(response) } : marker;
      writeMarker(root, sesion ? { ...conAcs, session_id: sesion } : conAcs);
      recordMove(root, marker.uc_id, 'in_progress'); // la UC vuelve a estar en curso
    }
  } else if (parsed.tool === 'mark_ac_batch') {
    if (!isError(response) && toolInput.uc_id) recordMarkedAcs(root, toolInput.uc_id, response);
  } else if (parsed.tool === 'move_uc') {
    if (!isError(response) && toolInput.uc_id) recordMove(root, toolInput.uc_id, toolInput.target);
  } else if (parsed.tool === 'complete_uc' || parsed.tool === 'release_uc') {
    if (!isError(response)) {
      clearMarker(root, toolInput.uc_id);
      if (parsed.tool === 'complete_uc') borrarCuenta(root, toolInput.uc_id);
    }
  }
  // attach_evidence nombra la UC (o la historia) en target_id.
  if (LA_CAMBIAN.includes(parsed.tool) && !isError(response)) takeMarker(root, toolInput.uc_id || toolInput.target_id, sesion);
} catch {
  // el marcador es una ayuda para los hooks: nunca la razón de que falle una tool
}

try {
  if (['start_uc', 'complete_uc', 'release_uc'].includes(parsed.tool) && !isError(response)) {
    const dada = topObject(response);
    const marcador = dada.active_uc_marker ?? {};
    const uc = {
      id: toolInput.uc_id || marcador.uc_id, us: dada.us_id || marcador.us_id || '', ep: dada.epic_id || marcador.epic_id || '',
    };
    apuntarUc(parsed.tool, uc, { sesion, root });
  }
} catch {
  // sin apuntarlo, la sesión sigue igual
}
process.exit(0);
