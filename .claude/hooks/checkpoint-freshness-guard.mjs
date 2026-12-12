#!/usr/bin/env node
/**
 * checkpoint-freshness-guard.mjs — PostToolUse hook for git commit
 * NOTE to the agent (additionalContext, US-93/UC-9302): active UC with a stale (>30min) or
 * missing checkpoint. Reminds the agent to save checkpoints for recovery.
 *
 * UC-15806 (K-03): only after a commit (also where the registration has no `if`), once per UC and
 * session, and the checkpoint counts if it is in the commit's folder or in the orchestrator's.
 *
 * v5.19.0 — Compliance Enforcement
 */

import { join } from 'node:path';
import { fileExists, fileAge, readJsonFile } from './lib/utils.mjs';
import { getActiveUC, getProjectConfig } from './lib/config.mjs';
import { noteWith } from './lib/output.mjs';
import { readHookInput, gitDirForCommand, git } from './lib/utils.mjs';
import { primeraVez } from './lib/aviso-una-vez.mjs';

// The repo the commit went to (`cd <dir> && git commit`, `git -C <dir> commit`).
const { toolInput, cwd, payload } = readHookInput();
{
  const command = String(toolInput.command || '');
  if (!/\bgit\b[^;&|]*\bcommit\b/.test(command)) process.exit(0);
  try {
    process.chdir(gitDirForCommand(command, cwd));
  } catch {
    process.exit(0);
  }
}

// Only check if there's an active UC (implementation in progress)
const activeUC = getActiveUC();
if (!activeUC || !activeUC.feature) {
  process.exit(0);
}
// A /fix UC (marked without PRD, on its fix/ branch) has no /implement phases to resume: no
// checkpoint (UC-12701). A UC without PRD run with /implement keeps the warning.
if (activeUC.no_prd_reason.trim() && git('branch --show-current').startsWith('fix/')) {
  process.exit(0);
}

const feature = activeUC.feature;
// The checkpoint of a satellite's UC may be in the satellite or in the orchestrator.
const { orchestratorRoot } = getProjectConfig();
const candidates = [`.quality/evidence/${feature}/checkpoint.json`];
if (orchestratorRoot && orchestratorRoot !== '.') candidates.push(join(orchestratorRoot, candidates[0]));
const checkpointFile = candidates.find((f) => fileExists(f)) || candidates[0];

// Once per UC and session: the same notice on every commit added nothing (UC-15806, K-03).
const unaVez = () => primeraVez(payload.session_id, `checkpoint-${feature}`);

if (!fileExists(checkpointFile)) {
  if (!unaVez()) process.exit(0);
  noteWith('PostToolUse', `[CHECKPOINT] La feature «${feature}» no tiene checkpoint`, [
    'Si la sesión se corta, el avance se pierde.',
    `Guárdalo: node .claude/hooks/implement-checkpoint.mjs ${feature} {N} {phase_name}`,
  ]);
}

// Check freshness — warn if older than 30 minutes
const age = fileAge(checkpointFile);
const MAX_FRESHNESS_SECONDS = 30 * 60; // 30 minutes

if (age > MAX_FRESHNESS_SECONDS) {
  if (!unaVez()) process.exit(0);
  const minutesAgo = Math.round(age / 60);
  const checkpoint = readJsonFile(checkpointFile);
  const phase = checkpoint ? `Phase ${checkpoint.phase} (${checkpoint.phase_name || 'unknown'})` : 'unknown phase';

  noteWith('PostToolUse', `[CHECKPOINT] El último checkpoint de «${feature}» tiene ${minutesAgo} min (${phase})`, [
    'Guarda uno nuevo para no perder lo hecho desde entonces:',
    `node .claude/hooks/implement-checkpoint.mjs ${feature} {N} {phase_name}`,
  ]);
}

process.exit(0);
