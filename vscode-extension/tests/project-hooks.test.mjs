// UC-11201 — what "SpecBox: Update project hooks" shows before and after updating.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeStatus, modifiedHooks, summarizeUpdate } from '../out/project-hooks.js';

const t = (message, ...args) => message.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)]));

const STATUS = {
	ok: true,
	version: '6.29.2',
	installed_version: '6.28.0',
	hooks: [
		{ path: 'pre-commit-lint.mjs', state: 'modified' },
		{ path: 'spec-guard.mjs', state: 'updatable' },
		{ path: 'freeform-fragment.mjs', state: 'missing' },
		{ path: 'quality-first-guard.mjs', state: 'current' },
	],
	settings_missing: [{ event: 'PreToolUse', matcher: 'mcp__SpecBox-MCP__.*', command: 'node .claude/hooks/freeform-fragment.mjs' }],
	differs: true,
};

test('AC-01: the list before updating names every hook that differs, and the settings to add', () => {
	assert.deepEqual(describeStatus(STATUS, t), [
		'pre-commit-lint.mjs — changed locally: left as is',
		'spec-guard.mjs — will be updated',
		'freeform-fragment.mjs — missing: will be installed',
		'.claude/settings.json: 1 hook registrations will be added',
	]);
});

test('AC-02: only the hooks changed locally are offered for replacement', () => {
	assert.deepEqual(modifiedHooks(STATUS), ['pre-commit-lint.mjs']);
});

test('the summary says what was written and where the new version of a kept hook is', () => {
	const text = summarizeUpdate(
		{ ok: true, version: '6.29.2', written: ['spec-guard.mjs', 'freeform-fragment.mjs'], kept: [{ path: 'pre-commit-lint.mjs', new: '.claude/hooks/pre-commit-lint.mjs.new' }], retired: [], settings_added: 1, settings_backup: '.claude/settings.json.bak' },
		t,
	);
	assert.equal(
		text,
		'Project hooks updated to SpecBox 6.29.2: 2 written. Kept your version of pre-commit-lint.mjs; the new one is next to it as .new. 1 hook registrations added to .claude/settings.json.',
	);
});

// UC-14805 — the hooks run from any folder: the update moves the old relative paths to the
// project path in place and drops the /implement scripts registered as hooks.
test('UC-14805 AC-03: the list says how many paths move to the project path and which scripts go', () => {
	const status = {
		...STATUS,
		hooks: [{ path: 'spec-guard.mjs', state: 'current' }],
		settings_missing: [],
		settings_rewrite: [
			{ event: 'PreToolUse', matcher: 'Bash', command: 'node .claude/hooks/no-bypass-guard.mjs', to: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/no-bypass-guard.mjs"' },
			{ event: 'PreToolUse', matcher: 'Write', command: 'node .claude/hooks/spec-guard.mjs --x', to: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/spec-guard.mjs" --x' },
		],
		settings_remove: [{ event: 'PostToolUse', matcher: 'Bash', command: 'node .claude/hooks/implement-healing.mjs' }],
	};
	assert.deepEqual(describeStatus(status, t), [
		'.claude/settings.json: 2 hook paths will switch to the project path (your changes stay)',
		'.claude/settings.json: 1 registrations of /implement scripts will be removed (they are not hooks)',
	]);
});

test('UC-14805 AC-03: the summary says «N paths updated» and the scripts removed', () => {
	const text = summarizeUpdate(
		{ ok: true, version: '6.53.0', written: [], kept: [], retired: [], settings_added: 0, settings_rewritten: 2, settings_removed: 1, settings_backup: '.claude/settings.json.bak' },
		t,
	);
	assert.equal(
		text,
		'Project hooks updated to SpecBox 6.53.0: 0 written. 2 paths updated to the project path; your changes stay. 1 registrations of /implement scripts removed.',
	);
});

// UC-15701 — the /implement phase agent travels with the hooks: the update installs it in
// .claude/agents/ and the list warns when it is missing.
test('AC-06: the list warns when the phase agent is missing and names the agents that differ', () => {
	const status = {
		...STATUS,
		hooks: [{ path: 'spec-guard.mjs', state: 'current' }],
		settings_missing: [],
		agents: [{ path: 'specbox-fase.md', state: 'missing' }, { path: 'otro.md', state: 'modified' }],
		agents_missing: ['specbox-fase.md'],
	};
	assert.deepEqual(describeStatus(status, t), [
		'Warning: the agent .claude/agents/specbox-fase.md is missing; /implement runs its phases with it. This update installs it, like specbox hooks update.',
		'.claude/agents/otro.md — changed locally: left as is',
	]);
	assert.deepEqual(modifiedHooks({ ...STATUS, agents: status.agents }), ['pre-commit-lint.mjs', '.claude/agents/otro.md']);
});

test('AC-06: the summary counts the agents written and where the new version of a kept one is', () => {
	const text = summarizeUpdate(
		{ ok: true, version: '6.58.0', written: ['spec-guard.mjs'], kept: [], retired: [], settings_added: 0, settings_backup: null, agents_written: ['specbox-fase.md'], agents_kept: [{ path: 'otro.md', new: '.claude/agents/otro.md.new' }] },
		t,
	);
	assert.equal(
		text,
		'Project hooks updated to SpecBox 6.58.0: 1 written. Kept your version of .claude/agents/otro.md; the new one is next to it as .new. 1 SpecBox agents written to .claude/agents.',
	);
});
