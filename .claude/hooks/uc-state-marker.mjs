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
 * Nunca bloquea ni escribe al agente: si no puede, se calla.
 */

import { parseToolName } from './lib/freeform-fragment.mjs';
import { acIdsFrom, acVerificationFrom, clearMarker, isError, markerFrom, recordMarkedAcs, recordMove, writeMarker } from './lib/uc-state.mjs';
import { borrarCuenta } from './lib/ci-rounds.mjs';
import { readHookInput } from './lib/utils.mjs';
import { projectRoot } from './lib/project-root.mjs';

const { event, toolName, toolInput, cwd, payload } = readHookInput();
const parsed = parseToolName(toolName);
if (event !== 'PostToolUse' || !parsed) process.exit(0);

const root = projectRoot({ cwd }); // UC-14805: la del proyecto, también desde otra carpeta

const response = payload.tool_response;
try {
  if (parsed.tool === 'start_uc') {
    const marker = markerFrom(response);
    if (marker) {
      const acIds = acIdsFrom(response);
      writeMarker(root, acIds.length ? { ...marker, ac_ids: acIds, ac_verification: acVerificationFrom(response) } : marker);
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
} catch {
  // el marcador es una ayuda para los hooks: nunca la razón de que falle una tool
}
process.exit(0);
