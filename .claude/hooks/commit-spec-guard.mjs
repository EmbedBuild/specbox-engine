#!/usr/bin/env node
/**
 * commit-spec-guard.mjs — PreToolUse hook for `git commit`
 *
 * BLOCKING (exit 2, before the commit exists):
 *   1. Commit on main/master in a spec-driven project, with the EP-20 measure `commit_on_main`
 *      in «block» (UC-12215): a project recognized by its usual configuration (first-level keys)
 *      keeps the block it always had; one recognized for the first time by the `specbox` block of
 *      settings.local.json takes the board's mode, «warn» unless a person changed it. A mode a
 *      person set with set_enforcement_mode wins in both cases. In «warn» it is a note; in «off»,
 *      nothing.
 * NOTE to the agent (additionalContext, the commit goes ahead):
 *   2. No active UC.
 *   3. No checkpoint saved for the active feature.
 *   4. Large commit (more than 15 staged files).
 *
 * Checks the repo the command acts on (`cd <dir> && git commit`, `git -C <dir> commit`), not the
 * session's directory.
 *
 * v5.10.0 — Branch discipline · US-93/UC-9302: runs before the commit (it ran after it, so its
 * «blocked» commit already existed) and its warnings reach the agent.
 */

import { join } from 'node:path';
import { readHookInput, gitDirForCommand, git, fileExists, readJsonFile } from './lib/utils.mjs';
import { getProjectConfig } from './lib/config.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { leerPolitica, modoDe } from './lib/enforcement-policy.mjs';
import { primeraVez } from './lib/aviso-una-vez.mjs';

const { toolInput, cwd, payload } = readHookInput();
const command = String(toolInput.command || '');
if (command && !/\bgit\b[^;&|]*\bcommit\b/.test(command)) process.exit(0);
try {
  process.chdir(gitDirForCommand(command, cwd));
} catch {
  process.exit(0);
}

const { boardId, backendType, isSpecDriven, recognizedBy, freeformRoot, orchestratorRoot } = getProjectConfig();
const satelite = Boolean(orchestratorRoot && orchestratorRoot !== '.');
if (!isSpecDriven) process.exit(0);

const notes = [];
const branch = git('branch --show-current');
if (branch === 'main' || branch === 'master') {
  // UC-12215: el modo de commit_on_main. Lo que puso una persona manda; si no, los proyectos de
  // siempre conservan el bloqueo y los reconocidos por primera vez toman el modo del tablero.
  const politica = await leerPolitica({ root: process.cwd(), backendType, boardId, trackingDir: freeformRoot });
  const puesto = politica.explicitas?.includes('commit_on_main');
  const modo = puesto || recognizedBy !== 'legacy' ? modoDe(politica, 'commit_on_main') : 'block';
  if (modo === 'block') {
    blockWith(`COMMIT BLOQUEADO: no se hace commit en ${branch}`, [
      'Es un proyecto spec-driven: el trabajo va en una rama de la UC, nunca en main ni en master.',
      'Para seguir: git checkout -b feature/{uc}-{nombre} (los cambios se van contigo) y haz el commit ahí.',
    ]);
  }
  if (modo === 'warn') {
    notes.push(
      `- Commit en ${branch}: en un proyecto spec-driven el trabajo va en una rama de la UC. La medida commit_on_main ` +
        'está en «warn», así que el commit se hace. Para que bloquee: set_enforcement_mode(measure="commit_on_main", mode="block").',
    );
  }
}

const activeUC =fileExists('.quality/active_uc.json') ? readJsonFile('.quality/active_uc.json') : null;
/** The UC's checkpoint, here or in the orchestrator's folder (a satellite's UC may keep it there, UC-15806). */
const checkpointDe = (feature) => {
  const rel = `.quality/evidence/${feature}/checkpoint.json`;
  return fileExists(rel) || (satelite && fileExists(join(orchestratorRoot, rel)));
};
const fixUc = (uc) => typeof uc.no_prd_reason === 'string' && !!uc.no_prd_reason.trim() && branch.startsWith('fix/');
if (!activeUC) {
  // UC-15806 (K-05): en un satélite, la UC suele estar activa en otra carpeta (la del orquestador); el aviso
  // dice dónde falta y dónde arrancarla, sin dar por hecho que no hay ninguna.
  notes.push(satelite
    ? `- No hay UC activa en esta carpeta (board ${boardId}). Si la UC es de este satélite, llama a start_uc desde aquí.`
    : `- No hay UC activa (board ${boardId}): llama a start_uc antes de implementar y a mark_ac_batch al terminar.`);
} else if (activeUC.feature && !fixUc(activeUC) && !checkpointDe(activeUC.feature)
  && primeraVez(payload.session_id, `checkpoint-${activeUC.feature}`)) {
  // Una UC de /fix (sin PRD y en su rama fix/) no tiene fases de /implement que retomar (UC-12701).
  // UC-15806 (K-03): una vez por UC y sesión, la misma marca que checkpoint-freshness-guard.
  notes.push(`- La feature «${activeUC.feature}» no tiene checkpoint: llama a report_checkpoint para poder retomarla.`);
}
const staged = git('diff --cached --name-only').split('\n').filter(Boolean).length;
if (staged > 15) {
  notes.push(`- Commit grande (${staged} ficheros): mejor un commit por UC, para poder seguirlo y deshacerlo.`);
}

if (notes.length) {
  noteWith('PreToolUse', 'SPEC GUARD: el commit sigue, pero conviene arreglar esto', [
    ...notes,
    'Recorrido: find_next_uc → start_uc → implementar → mark_ac_batch → complete_uc.',
  ]);
}
process.exit(0);
