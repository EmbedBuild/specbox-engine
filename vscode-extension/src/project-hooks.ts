/**
 * UC-11201 — what "SpecBox: Update project hooks" shows, without vscode (tests).
 *
 * The bundled CLI compares the project's .claude/hooks with the hooks this
 * extension carries (`_hooks_status`) and updates them without overwriting the
 * ones changed locally (`_hooks_update`): those keep their content and the new
 * version is written next to them as `<hook>.mjs.new`. Since 6.53.0 (UC-14805) the update also
 * moves the old relative hook paths to the project path in place, so a hook is found whatever
 * folder the session is in, and drops the /implement scripts registered as hooks.
 * Since UC-15701 the same update installs the Claude Code agents /implement launches (the phase
 * agent, .claude/agents/specbox-fase.md) with the same rules, and the list warns when one is missing.
 */

export type HookStateName = 'current' | 'updatable' | 'modified' | 'missing' | 'retired';

/** UC-15701: where the CLI installs the agents, relative to the project. */
const AGENTS_DIR = '.claude/agents/';

export interface HooksStatus {
	ok: boolean;
	reason?: string;
	version: string;
	installed_version: string | null;
	hooks: Array<{ path: string; state: HookStateName }>;
	/** UC-15701: the agents of the package (file names in .claude/agents/); absent with an older CLI. */
	agents?: Array<{ path: string; state: HookStateName }>;
	agents_missing?: string[];
	settings_missing: Array<{ event: string; matcher: string | null; command: string }>;
	/** UC-14805: registrations with the old relative path, rewritten in place to the project path. */
	settings_rewrite?: Array<{ event: string; matcher: string | null; command: string; to: string }>;
	/** UC-14805: /implement scripts registered as hooks; they fail without arguments. */
	settings_remove?: Array<{ event: string; matcher: string | null; command: string }>;
	/** UC-12917: SpecBox registrations whose condition is an older version's: they switch to the template's. */
	settings_realign?: Array<{ event: string; matcher: string | null; command: string; from: string | null; to: string | null }>;
	differs: boolean;
}

export interface HooksUpdate {
	ok: boolean;
	reason?: string;
	version: string;
	written: string[];
	kept: Array<{ path: string; new: string }>;
	retired: string[];
	agents_written?: string[];
	agents_kept?: Array<{ path: string; new: string }>;
	settings_added: number;
	settings_rewritten?: number;
	settings_removed?: number;
	settings_realigned?: number;
	settings_backup: string | null;
}

export type Translate = (message: string, ...args: Array<string | number>) => string;

/** One line per hook that differs from the published one, and the settings to add (AC-01). */
export function describeStatus(status: HooksStatus, t: Translate): string[] {
	const label: Record<HookStateName, string> = {
		current: t('up to date'),
		updatable: t('will be updated'),
		modified: t('changed locally: left as is'),
		missing: t('missing: will be installed'),
		retired: t('no longer published: not deleted'),
	};
	const lines = status.hooks.filter((h) => h.state !== 'current').map((h) => `${h.path} — ${label[h.state]}`);
	// UC-15701: a missing agent gets a warning of its own instead of a list line.
	for (const a of status.agents ?? []) {
		if (a.state === 'missing') {
			lines.push(t('Warning: the agent {0} is missing; /implement runs its phases with it. This update installs it, like specbox hooks update.', AGENTS_DIR + a.path));
		} else if (a.state !== 'current') {
			lines.push(`${AGENTS_DIR}${a.path} — ${label[a.state]}`);
		}
	}
	if (status.settings_missing.length) {
		lines.push(t('.claude/settings.json: {0} hook registrations will be added', status.settings_missing.length));
	}
	if (status.settings_rewrite?.length) {
		lines.push(t('.claude/settings.json: {0} hook paths will switch to the project path (your changes stay)', status.settings_rewrite.length));
	}
	if (status.settings_remove?.length) {
		lines.push(t('.claude/settings.json: {0} registrations of /implement scripts will be removed (they are not hooks)', status.settings_remove.length));
	}
	if (status.settings_realign?.length) {
		lines.push(t('.claude/settings.json: {0} hook conditions from an older version will switch to the current one (yours stay)', status.settings_realign.length));
	}
	return lines;
}

/**
 * The hooks changed locally: the user picks which ones to replace (AC-02). Agents changed locally
 * are offered too, with their project path, which the CLI's --overwrite accepts (UC-15701).
 */
export function modifiedHooks(status: HooksStatus): string[] {
	return [
		...status.hooks.filter((h) => h.state === 'modified').map((h) => h.path),
		...(status.agents ?? []).filter((a) => a.state === 'modified').map((a) => AGENTS_DIR + a.path),
	];
}

export function summarizeUpdate(result: HooksUpdate, t: Translate): string {
	const parts = [t('Project hooks updated to SpecBox {0}: {1} written.', result.version, result.written.length)];
	const kept = [...result.kept.map((k) => k.path), ...(result.agents_kept ?? []).map((k) => AGENTS_DIR + k.path)];
	if (kept.length) {
		parts.push(t('Kept your version of {0}; the new one is next to it as .new.', kept.join(', ')));
	}
	if (result.agents_written?.length) {
		parts.push(t('{0} SpecBox agents written to .claude/agents.', result.agents_written.length));
	}
	if (result.settings_added) {
		parts.push(t('{0} hook registrations added to .claude/settings.json.', result.settings_added));
	}
	if (result.settings_rewritten) {
		parts.push(t('{0} paths updated to the project path; your changes stay.', result.settings_rewritten));
	}
	if (result.settings_removed) {
		parts.push(t('{0} registrations of /implement scripts removed.', result.settings_removed));
	}
	if (result.settings_realigned) {
		parts.push(t('{0} hook conditions updated to the current version; yours stay.', result.settings_realigned));
	}
	return parts.join(' ');
}
