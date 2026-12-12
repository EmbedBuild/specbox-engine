#!/usr/bin/env node
/**
 * read-tracker.mjs — PostToolUse hook for the Read tool
 * NON-BLOCKING, silent: records which files the agent has read in the current session, in
 * .quality/read_tracker/<session>.jsonl (UC-15806; without a session, .quality/read_tracker.jsonl).
 * quality-first-guard.mjs uses it to enforce "read before write".
 *
 * v5.15.0 — Quality First Enforcement · US-93/UC-9302: reads the path from tool_input (it read
 * the top level, so it never recorded a real read) and keeps the tracker out of git with a
 * .quality/.gitignore entry.
 */

import { readHookInput, fileExists, fileAge, mkdir, appendLine } from './lib/utils.mjs';
import { enterProjectRoot } from './lib/project-root.mjs';
import { REGISTRO_ANTIGUO, prepararRegistro, registroDeLecturas } from './lib/lecturas.mjs';
import { unlinkSync, writeFileSync } from 'fs';
import { resolve } from 'path';

const { toolInput, cwd, payload } = readHookInput();
if (!toolInput.file_path) process.exit(0);
// UC-14805: la ruta, contra la carpeta de la sesión; el registro, en la del proyecto.
const filePath = resolve(cwd, String(toolInput.file_path));
enterProjectRoot(cwd);

mkdir('.quality');
// UC-15806 (K-08): one record per session, in the orchestrator's folder when this is a satellite.
const TRACKER_FILE = registroDeLecturas(payload.session_id);
prepararRegistro(TRACKER_FILE);

// The tracker is per machine and session: never in git.
if (!fileExists('.quality/.gitignore')) {
  try { writeFileSync('.quality/.gitignore', 'read_tracker.jsonl\n'); } catch { /* read-only: ignore */ }
}

// Clear the stale shared tracker (older than 24 hours)
if (fileExists(REGISTRO_ANTIGUO) && fileAge(REGISTRO_ANTIGUO) > 86400) {
  try { unlinkSync(REGISTRO_ANTIGUO); } catch { /* ignore */ }
}

appendLine(TRACKER_FILE, JSON.stringify({ file: filePath, ts: Math.floor(Date.now() / 1000) }));
process.exit(0);
