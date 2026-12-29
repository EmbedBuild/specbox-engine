/**
 * lib/config.mjs — Project configuration reader for SpecBox Engine hooks
 * Zero external dependencies.
 */

import { realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { readJsonFile, fileAge } from './utils.mjs';

/** The board a folder's own configuration declares, and its orchestrator if it is a satellite. */
function boardOf(dir) {
  let boardId = '';
  let backendType = '';
  let orchestrator = '';
  let recognizedBy = '';
  let freeformRoot = '';

  for (const configFile of ['.claude/project-config.json', '.claude/settings.local.json']) {
    const config = readJsonFile(join(dir, configFile));
    if (!config) continue;

    if (!boardId) {
      boardId = config.boardId || config.board_id || '';
    }
    if (!backendType) {
      backendType = config.backend_type || '';
    }

    // Multi-repo: resolve orchestrator path for satellite repos
    const mr = config.multirepo;
    if (mr?.enabled && mr?.role === 'satellite' && mr?.orchestrator) {
      orchestrator = mr.orchestrator;
    }
  }
  if (boardId || backendType) recognizedBy = 'legacy';

  // UC-12215: the `specbox` block of settings.local.json (what onboard_project writes).
  const specbox = readJsonFile(join(dir, '.claude/settings.local.json'))?.specbox;
  if (specbox && typeof specbox === 'object') {
    if (!backendType && typeof specbox.backend_type === 'string') backendType = specbox.backend_type;
    if (!boardId) {
      boardId = specbox.board_id || specbox.trello_board_id || specbox.project_id || specbox.native_project_id || '';
    }
    if (typeof specbox.freeform_root_absolute === 'string') freeformRoot = specbox.freeform_root_absolute;
    if (!recognizedBy && (boardId || backendType)) recognizedBy = 'specbox';
  }
  return { boardId, backendType, orchestrator, recognizedBy, freeformRoot };
}

/**
 * Read project configuration from .claude/project-config.json and .claude/settings.local.json of
 * `root` (default: the current folder).
 * Returns { boardId, backendType, orchestratorRoot, isSpecDriven, recognizedBy, freeformRoot }.
 *
 * Multi-repo support (v5.20):
 *   If the project declares multirepo.role = "satellite" with an orchestrator path,
 *   orchestratorRoot resolves to that path. Otherwise defaults to '.' (current repo).
 *   Hooks that need cross-repo paths (design-gate, e2e-gate) use orchestratorRoot.
 *
 * UC-12906: a satellite works on the orchestrator's board. When the orchestrator declares a board,
 * its board, backend, `recognizedBy` and FreeForm folder (its `doc/tracking` if it names none) win
 * over the satellite's own: the engine kept the FreeForm board it had before becoming a satellite,
 * and the hooks asked that board from its folder. A satellite whose orchestrator declares no board
 * keeps its own.
 *
 * UC-12215: `onboard_project` and the VS Code extension write the backend inside the `specbox`
 * block of settings.local.json (`specbox.backend_type`), which the hooks did not read: those
 * projects were not spec-driven for spec-guard, commit-spec-guard and uc-lifecycle-guard.
 * `recognizedBy` says how the project was recognized: 'legacy' (first-level keys, as always) or
 * 'specbox' (only the `specbox` block). A hook that blocks uses it so that a project recognized for
 * the first time starts in «warn» (the EP-20 coexistence rule, UC-12212), not blocked.
 */
export function getProjectConfig(root = '.') {
  const own = boardOf(root);
  let board = own;
  if (own.orchestrator) {
    const orchestratorDir = isAbsolute(own.orchestrator) ? own.orchestrator : join(root, own.orchestrator);
    const orchestrator = boardOf(orchestratorDir);
    if (orchestrator.boardId || orchestrator.backendType) {
      const tracking = orchestrator.freeformRoot
        || (orchestrator.backendType === 'freeform' ? resolve(orchestratorDir, 'doc', 'tracking') : '');
      board = { ...orchestrator, freeformRoot: tracking };
    }
  }

  return {
    boardId: board.boardId,
    backendType: board.backendType,
    orchestratorRoot: own.orchestrator || '.',
    isSpecDriven: !!(board.boardId || board.backendType),
    recognizedBy: board.recognizedBy,
    freeformRoot: board.freeformRoot,
  };
}

/** The real path of a folder, or its absolute path if it does not exist. */
function realDir(dir) {
  try {
    return realpathSync(dir);
  } catch {
    return resolve(dir);
  }
}

/** UC-17701: the key of satellite `root` in its orchestrator's `multirepo.satellites`; '' if it is not one of them. */
export function getSatelliteKey(root = '.') {
  const { orchestrator } = boardOf(root);
  if (!orchestrator) return '';
  const orchestratorDir = isAbsolute(orchestrator) ? orchestrator : join(root, orchestrator);
  for (const configFile of ['.claude/project-config.json', '.claude/settings.local.json']) {
    const satellites = readJsonFile(join(orchestratorDir, configFile))?.multirepo?.satellites;
    const own = Object.entries(satellites || {}).find(([, s]) => s?.path && realDir(resolve(orchestratorDir, s.path)) === realDir(root));
    if (own) return own[0];
  }
  return '';
}

/** The `specbox.autopilot` block a folder declares in its settings.local.json, with its level, or null. */
function autopilotOf(dir) {
  const cfg = readJsonFile(join(dir, '.claude/settings.local.json'))?.specbox?.autopilot;
  return cfg && typeof cfg === 'object' && typeof cfg.level === 'string' && cfg.level ? cfg : null;
}

/**
 * UC-12912: the `specbox.autopilot` block `root` works with (level, budget, overrides…).
 *
 * The level belongs to the project of the board, so a satellite without a level of its own takes its
 * orchestrator's whole block (the hooks read only the satellite's settings and worked in «low»: merge-guard
 * asked for a person's acceptance with the orchestrator in «agresivo»). A satellite that declares its own
 * level keeps its block, and a single-repo project keeps the one of its settings. `{}` when nobody
 * declares a level (the readers default to «low»).
 */
export function getAutopilotSettings(root = '.') {
  const own = autopilotOf(root);
  if (own) return own;
  const { orchestrator } = boardOf(root);
  if (orchestrator) {
    const inherited = autopilotOf(isAbsolute(orchestrator) ? orchestrator : join(root, orchestrator));
    if (inherited) return inherited;
  }
  return readJsonFile(join(root, '.claude/settings.local.json'))?.specbox?.autopilot || {};
}

/**
 * Read the active UC marker from .quality/active_uc.json.
 * Returns { ucId, feature, timestamp } or null if not found or stale (>24h).
 */
export function getActiveUC() {
  const filePath = '.quality/active_uc.json';
  const data = readJsonFile(filePath);
  if (!data) return null;

  // Check freshness (must be < 24 hours old)
  const age = fileAge(filePath);
  if (age > 86400) return null;

  return {
    ucId: data.uc_id || '',
    feature: data.feature || '',
    timestamp: data.timestamp || '',
    // UC-12701: una UC de /fix va marcada sin PRD, con su motivo.
    no_prd_reason: typeof data.no_prd_reason === 'string' ? data.no_prd_reason : '',
    fresh: true,
  };
}

/**
 * Read the native reservation cache from the active UC marker, if present.
 * The marker written by start_uc on a native session carries a `reservation`
 * block (uc_id, developer_id, reserved_at, backend) so this hook can treat
 * the file as a cache and revalidate it against the MCP when online [AC-21].
 *
 * Wire-protocol compat (v5.35-v5.36): if the marker still carries the legacy
 * `claim` key (written by a Python side that has not yet upgraded), it is
 * honoured as a fallback. UC-612 removes the legacy fallback in v5.37.0.
 *
 * Returns { ucId, developerId, reservedAt } or null when there is no native
 * reservation cached (FreeForm/Trello/Plane markers have no reservation
 * block).
 */
export function getActiveUCReservation() {
  const filePath = '.quality/active_uc.json';
  const data = readJsonFile(filePath);
  if (!data) return null;
  // Prefer the new `reservation` field; fall back to legacy `claim` for
  // compat with a Python side that has not yet upgraded. UC-612 removes
  // the fallback in v5.37.0.
  const block = data.reservation !== undefined ? data.reservation : data.claim;
  if (!block || block.backend !== 'native') return null;
  return {
    ucId: block.uc_id || data.uc_id || '',
    developerId: block.developer_id || '',
    // Accept the new key first, fall back to the legacy one.
    reservedAt: block.reserved_at || block.claimed_at || '',
  };
}

/**
 * Check if the active UC marker exists but is stale (>24h).
 * Returns { stale: true, ucId, feature } or null.
 */
export function getStaleUC() {
  const filePath = '.quality/active_uc.json';
  const data = readJsonFile(filePath);
  if (!data) return null;

  const age = fileAge(filePath);
  if (age <= 86400) return null;

  return {
    stale: true,
    ucId: data.uc_id || '',
    feature: data.feature || '',
  };
}
