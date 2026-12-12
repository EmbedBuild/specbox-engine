#!/usr/bin/env node
/**
 * session-start.mjs — SessionStart hook: injects continuity context into the new session.
 *
 * Reads, in order of priority:
 *   1. .quality/handoff.md — full content if fresh (capped at MAX_CHARS); if stale, one line
 *   2. .quality/active_uc.json — UC en progreso
 *   3. doc/app/app_spec.md — auto-zones (stack, tracking_backend, autopilot), with the
 *      marker attributes in any order (lib/app-spec-zones.mjs, UC-12205)
 *   4. .quality/evidence/<feature>/checkpoint.json — last phase
 *   5. Board native: decisions a person resolved from the panel, the app or another session
 *      (take_resolved_decisions, US-99 · UC-9902), first in the context; 2.5 s cap, never fails.
 *
 * Output: JSON to stdout with hookSpecificOutput.additionalContext
 * If nothing relevant exists, exits silently (no context injection).
 */

import { readFileSync, statSync, existsSync } from 'fs';
import { findFiles, readJsonFile, fileExists } from './lib/utils.mjs';
import { getProjectConfig } from './lib/config.mjs';
import { recogerDecisiones, textoDeDecisiones } from './lib/decisiones.mjs';
import { parseAutoZones } from './lib/app-spec-zones.mjs';
import { enterProjectRoot } from './lib/project-root.mjs';

enterProjectRoot(process.cwd()); // UC-14805: el traspaso y la UC activa, los del proyecto

const HANDOFF_PATH = '.quality/handoff.md';
const APP_SPEC_PATH = 'doc/app/app_spec.md';
const ACTIVE_UC_PATH = '.quality/active_uc.json';
const MAX_CHARS = 14000;
const STALE_TTL_MIN = 1440;

function fileAgeMinutes(path) {
  if (!existsSync(path)) return Infinity;
  try {
    return (Date.now() - statSync(path).mtimeMs) / 60000;
  } catch {
    return Infinity;
  }
}

function readHandoff() {
  if (!fileExists(HANDOFF_PATH)) return null;
  try {
    const content = readFileSync(HANDOFF_PATH, 'utf-8');
    const ageMin = fileAgeMinutes(HANDOFF_PATH);
    const stale = ageMin > STALE_TTL_MIN;
    return { content, ageMin: Math.round(ageMin), stale };
  } catch {
    return null;
  }
}

function readActiveUC() {
  const data = readJsonFile(ACTIVE_UC_PATH);
  if (!data) return null;
  return {
    uc_id: data.uc_id || data.feature || 'unknown',
    started_at: data.started_at || null,
  };
}

function readLatestCheckpoint() {
  const files = findFiles('.quality/evidence', /^checkpoint\.json$/);
  if (files.length === 0) return null;
  let latest = null;
  let latestMtime = 0;
  for (const f of files) {
    try {
      const m = statSync(f).mtimeMs;
      if (m > latestMtime) { latestMtime = m; latest = f; }
    } catch { /* ignore */ }
  }
  return latest ? readJsonFile(latest) : null;
}

function extractAutoZones(specPath) {
  if (!fileExists(specPath)) return null;
  let content;
  try {
    content = readFileSync(specPath, 'utf-8');
  } catch {
    return null;
  }
  const zones = parseAutoZones(content);
  return Object.keys(zones).length > 0 ? zones : null;
}

function buildContext(decisiones = []) {
  const parts = [];

  const resueltas = textoDeDecisiones(decisiones);
  if (resueltas) parts.push(resueltas);

  const handoff = readHandoff();
  if (handoff && !handoff.stale) {
    parts.push(`## SpecBox Handoff [FRESH] (age: ${handoff.ageMin}min)\n\nFrom previous session — this is the recovered state.\n\n${handoff.content}`);
  } else if (handoff) {
    // UC-15806 (K-02): an old handoff is one line, not its content (about 4 KB a session in S50).
    parts.push(`## SpecBox Handoff [STALE] (age: ${handoff.ageMin}min)\n\nOlder than 24h: read ${HANDOFF_PATH} only if you are resuming that task.`);
  }

  if (!handoff || handoff.stale) {
    const activeUC = readActiveUC();
    const checkpoint = readLatestCheckpoint();
    if (activeUC || checkpoint) {
      const lines = ['## SpecBox Live State (no fresh handoff)'];
      if (activeUC) {
        lines.push(`- Active UC: **${activeUC.uc_id}**${activeUC.started_at ? ` (started ${activeUC.started_at})` : ''}`);
      }
      if (checkpoint) {
        lines.push(`- Last checkpoint: feature=${checkpoint.feature}, phase=${checkpoint.phase} (${checkpoint.phase_name}), branch=${checkpoint.branch}, status=${checkpoint.status}`);
      }
      lines.push('');
      lines.push('Consider running `/handoff` to restore richer context, or check `git log` and `.quality/evidence/` for state.');
      parts.push(lines.join('\n'));
    }
  }

  const zones = extractAutoZones(APP_SPEC_PATH);
  if (zones) {
    const lines = ['## SpecBox Canonical (from doc/app/app_spec.md)'];
    if (zones.stack) lines.push(`### Stack\n${zones.stack}`);
    if (zones.tracking_backend) lines.push(`### Tracking backend\n${zones.tracking_backend}`);
    if (zones.autopilot) lines.push(`### Autopilot\n${zones.autopilot}`);
    parts.push(lines.join('\n\n'));
  }

  if (parts.length === 0) return null;

  let combined = parts.join('\n\n---\n\n');
  if (combined.length > MAX_CHARS) {
    combined = combined.slice(0, MAX_CHARS - 100) + '\n\n_(truncated by session-start hook to fit budget)_\n';
  }
  return combined;
}

async function main() {
  const { boardId, backendType } = getProjectConfig();
  const decisiones = backendType === 'native' && boardId ? await recogerDecisiones({ proyecto: boardId }) : [];
  const ctx = buildContext(decisiones);
  if (!ctx) {
    process.exit(0);
  }
  const out = {
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: ctx,
    },
  };
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
}

main().catch((e) => {
  console.error(`[session-start] error: ${e.message}`);
  process.exit(0);
});
