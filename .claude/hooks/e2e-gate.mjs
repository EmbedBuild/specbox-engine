#!/usr/bin/env node
/**
 * e2e-gate.mjs — PreToolUse hook for `git commit`
 * BLOCKING (exit 2, before the commit exists): acceptance tests or evidence go into the commit and
 * the evidence does not meet the contract:
 *   1. results.json exists and passes schema validation
 *   2. e2e-evidence-report.html exists and has real content
 *   3. Evidence files referenced in results.json actually exist
 * Acceptance tests and their contract, committed before running them (no evidence yet), pass (UC-12929).
 *
 * UC-12801 (measure `contract_first`, «warn» by default): the same commit, for the active UC (not a
 * /fix UC), needs its complete contract (.quality/evidence/<feature>/acceptance/contract.json) and,
 * once there is evidence, every test citing its pre and post. «block» stops it (exit 2) and goes to
 * the board; «warn» leaves a note; a UC that predates the rule only gets the note.
 *
 * v5.12.0 — E2E Evidence Quality Gate · US-93/UC-9302: runs before the commit (after it, the
 * staging area was empty and the gate never acted) and its reason reaches the agent.
 */

import { readHookInput, gitDirForCommand, git, commitFiles, fileExists, findFiles, readJsonFile } from './lib/utils.mjs';
import { getProjectConfig } from './lib/config.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { leerPolitica, modoDe } from './lib/enforcement-policy.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from './lib/enforcement-events.mjs';
import { MEASURE as CONTRACT_MEASURE, contractProblem, howToFollow, measuredUc } from './lib/contract-first.mjs';
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';

const { toolInput, cwd } = readHookInput();
const command = String(toolInput.command || '');
if (command && !/\bgit\b[^;&|]*\bcommit\b/.test(command)) process.exit(0);
try {
  process.chdir(gitDirForCommand(command, cwd));
} catch {
  process.exit(0);
}
if (!git('rev-parse --show-toplevel')) process.exit(0);

const files = commitFiles(command);
const hasAcceptanceFiles = files.some((f) => /(test\/acceptance\/|tests\/acceptance\/|e2e\/acceptance\/|e2e\/.*\.spec\.|(^|\/)\.maestro\/)/.test(f));
const inEvidence = files.filter((f) => /\.quality\/evidence\/.*\/acceptance\//.test(f));
// The contract is written before the code: it is not evidence of a run (UC-12929).
const hasEvidenceFiles = inEvidence.some((f) => !f.endsWith('/acceptance/contract.json'));
if (!hasAcceptanceFiles && !inEvidence.length) process.exit(0);

const marker = readJsonFile('.quality/active_uc.json');
const activeUC = marker?.uc_id || '';
const resultsFiles = findFiles('.quality/evidence', /^results\.json$/, 'acceptance');

/** UC-12801: the contract_first measure, as a net at commit time. */
async function checkContractFirst(relevantResults) {
  if (!measuredUc(marker)) return;
  const config = getProjectConfig();
  if (!config.isSpecDriven) return;
  const root = git('rev-parse --show-toplevel');
  const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot });
  const mode = modoDe(politica, CONTRACT_MEASURE);
  if (mode === 'off') return;
  const { reason, contractPath } = contractProblem({ root, marker, resultsPaths: relevantResults });
  if (!reason) {
    await recordCorrectionIfBlocked({ root, config, measure: CONTRACT_MEASURE, ucId: marker.uc_id, by: 'e2e-gate' });
    return;
  }
  const how = howToFollow(marker, contractPath);
  const predates = Array.isArray(marker.predates_rule) && marker.predates_rule.includes(CONTRACT_MEASURE);
  if (mode === 'block' && !predates) {
    await recordEnforcementEvent({ root, config, measure: CONTRACT_MEASURE, ucId: marker.uc_id, outcome: 'blocked', by: 'e2e-gate' });
    blockWith('E2E GATE: pruebas de aceptación sin su contrato', [
      `SpecBox detuvo el commit por la medida ${CONTRACT_MEASURE}. Motivo: ${reason}`,
      ...how.map((h) => `Cómo seguir: ${h}`),
    ]);
  }
  noteWith('PreToolUse', 'E2E GATE: pruebas de aceptación sin su contrato (aviso)', [
    predates
      ? `Medida ${CONTRACT_MEASURE} en «block», pero ${marker.uc_id} es anterior a la regla: el commit sigue. Motivo: ${reason}`
      : `Medida ${CONTRACT_MEASURE} en «warn»: el commit sigue. Motivo: ${reason}`,
    ...how,
  ]);
}

if (resultsFiles.length === 0) {
  // Only acceptance tests or their contract, no evidence yet (they are written before running them):
  // allowed, after their contract (UC-12801).
  if (!hasEvidenceFiles) {
    await checkContractFirst([]);
    process.exit(0);
  }
  blockWith('E2E GATE: evidencia sin results.json', [
    'El commit lleva ficheros de evidencia pero no hay ningún results.json.',
    'Se espera: .quality/evidence/{feature}/acceptance/results.json',
    'Para arreglarlo: ejecuta las pruebas de aceptación (Playwright lo genera solo; Patrol y Python,',
    'con patrol-evidence-generator.js o api-evidence-generator.js).',
  ]);
}

// Multi-repo: the validator may live in the orchestrator repo.
const { orchestratorRoot } = getProjectConfig();
const VALIDATOR = ['.quality/scripts/validate-results-json.js', join(orchestratorRoot, '.quality/scripts/validate-results-json.js')]
  .find((p) => fileExists(p));
if (!VALIDATOR) {
  blockWith('E2E GATE: no está el validador', [
    'Falta .quality/scripts/validate-results-json.js: ejecuta install.sh o cópialo del engine.',
  ]);
}

const errors = [];
const relevantResults = [];
for (const resultsFile of resultsFiles) {
  const evidenceDir = dirname(resultsFile);
  let relevant = files.some((f) => f.includes(evidenceDir));
  if (!relevant && activeUC) {
    try {
      relevant = readFileSync(resultsFile, 'utf-8').includes(activeUC);
    } catch { /* unreadable: not relevant */ }
  }
  if (!relevant) continue;
  relevantResults.push(resultsFile);
  const res = spawnSync(process.execPath, [VALIDATOR, resultsFile, '--check-evidence'], { encoding: 'utf-8' });
  if (res.status !== 0) errors.push(`${resultsFile}:`, ...`${res.stdout || ''}${res.stderr || ''}`.trim().split('\n').slice(-15).map((l) => `  ${l}`));
  const htmlReport = join(evidenceDir, 'e2e-evidence-report.html');
  if (!fileExists(htmlReport)) errors.push(`Falta el HTML Evidence Report: ${htmlReport}`);
}

if (errors.length) {
  blockWith('E2E GATE: la evidencia de aceptación no es válida', [
    ...errors,
    '',
    'Para arreglarlo: results.json según doc/specs/results-json-spec.md, e2e-evidence-report.html presente',
    'y los ficheros de evidencia que cita results.json existentes. Comprueba con:',
    'node .quality/scripts/validate-results-json.js <results.json> --check-evidence',
  ]);
}
await checkContractFirst(relevantResults);
process.exit(0);
