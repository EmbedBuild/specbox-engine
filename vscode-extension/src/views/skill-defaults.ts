export interface SkillDefaults {
	whatItDoes: string;
	whenToUse: string[];
	command: string;
	example: string;
}

// Static fallback content used when a SKILL.md frontmatter doesn't expose
// a structured description matching our 4-block layout. Hand-curated for
// the 26 canonical SpecBox engine skills.
//
// IMPORTANT: when adding a new skill to the engine, add an entry here too.
// Missing entries surface as "(no description available)" placeholders.
export const SKILL_DEFAULTS: Record<string, SkillDefaults> = {
	prd: {
		whatItDoes: 'Generates a Product Requirements Document (PRD) from a feature description and persists US/UC/AC into the tracking backend.',
		whenToUse: [
			'Starting a new feature with no spec yet.',
			'Right after /discovery returns READY_FOR_PRD.',
			'When you need to enrich an existing US-XX with technical context, NFRs, and risks.',
		],
		command: '/prd <feature_name>',
		example: '/prd vscode_discoverability_sidebar',
	},
	plan: {
		whatItDoes: 'Produces a technical implementation plan from a PRD, including UI component analysis, phases mapped to UCs, and Stitch design generation when applicable.',
		whenToUse: [
			'Right after /prd creates the US/UC/AC structure.',
			'Before /implement — the plan is the source of truth for phase execution.',
		],
		command: '/plan <US-XX | feature_name>',
		example: '/plan US-VSCODE-DISCOVERABILITY',
	},
	bloque: {
		whatItDoes: 'Prepares a group of use cases as a single page (scope, decisions, order, screens, criteria and edge cases), writing the missing PRDs and plans first, so that one yes from you in the chat approves them all. Needs a native board.',
		whenToUse: [
			'When you want to approve a whole epic, or several use cases, once instead of one by one.',
			'Before /implement, to see in one place what gets built, in which order and what your yes covers.',
			'After your yes, to see which use cases are ready, waiting or need a new one.',
		],
		command: '/bloque <EP-XX | UC-XXX UC-XXX …>',
		example: '/bloque EP-03',
	},
	implement: {
		whatItDoes: 'Autopilot end-to-end implementation: creates a feature branch, executes all phases of a plan, runs QA + acceptance gates, and opens a PR.',
		whenToUse: [
			'When a plan exists in doc/plans/ and the US/UCs are in the tracking backend.',
			'For aggressive autopilot runs after /prd + /plan have produced trustworthy artifacts.',
		],
		command: '/implement <US-XX | UC-XXX | plan_name>',
		example: '/implement US-VSCODE-DISCOVERABILITY',
	},
	feedback: {
		whatItDoes: 'Captures developer testing feedback as structured evidence + a GitHub issue, and can invalidate an AG-09b acceptance verdict.',
		whenToUse: [
			'Found a bug during manual testing of a freshly merged UC.',
			'An acceptance criterion looks wrong after seeing the implementation in action.',
		],
		command: '/feedback <UC-XXX> "<short description>"',
		example: '/feedback UC-701 "Sidebar still shows /remote skill"',
	},
	fix: {
		whatItDoes: 'Fixes a small bug without a PRD or a plan but with its UC and criterion on the board: a test that reproduces the bug and fails, the UC branch, the fix that turns it green, the receipt, an independent review and the close.',
		whenToUse: [
			'A bug that touches a few files and can be reproduced with a test.',
			'Every code fix found during /manual-test on a project with a board.',
		],
		command: '/fix [US-XX] "<what fails and how it shows>"',
		example: '/fix "The invoice total is 0 when an order has two lines"',
	},
	audit: {
		whatItDoes: 'On-demand ISO/IEC 25010 (SQuaRE) quality audit. Generates a PDF + JSON report with scores across 8 quality characteristics.',
		whenToUse: [
			'Quarterly or per-release quality snapshot.',
			'Before pitching the project to a stakeholder who cares about quality posture.',
		],
		command: '/audit',
		example: '/audit',
	},
	compliance: {
		whatItDoes: 'SpecBox compliance audit — checks engine version alignment, hooks, settings, quality infrastructure, and spec-driven posture. Auto-fixes safe gaps.',
		whenToUse: [
			'Verifying a project is on the current engine version after an upgrade.',
			'Diagnosing why hooks or skills aren\'t firing as expected.',
		],
		command: '/compliance [--fix]',
		example: '/compliance --fix',
	},
	'quality-gate': {
		whatItDoes: 'Runs adaptive quality gates with auto-discovered baseline and ratchet-safe coverage check.',
		whenToUse: [
			'Before opening a PR, to validate that lint + tests + coverage meet baseline.',
			'After resolving a chunk of self-healing, to confirm no regression.',
		],
		command: '/quality-gate',
		example: '/quality-gate',
	},
	'acceptance-check': {
		whatItDoes: 'Standalone acceptance check — validates AC from a PRD against code without the full /implement pipeline.',
		whenToUse: [
			'Verifying acceptance for an external PR you didn\'t implement yourself.',
			'Spot-checking that a UC meets its acceptance criteria mid-flight.',
		],
		command: '/acceptance-check <UC-XXX>',
		example: '/acceptance-check UC-701',
	},
	'visual-setup': {
		whatItDoes: 'Configures the complete visual identity of a project: Brand Kit, Stitch Design System, VEG base, and multi-form-factor settings.',
		whenToUse: [
			'First time setting up the visual identity for a new project.',
			'Refreshing brand tokens after a rebrand or partner change.',
		],
		command: '/visual-setup',
		example: '/visual-setup',
	},
	'adapt-ui': {
		whatItDoes: 'Scans the project\'s widget/component structure and generates a UI inventory mapping file.',
		whenToUse: [
			'Onboarding a legacy codebase before planning a feature.',
			'When /plan needs an up-to-date inventory of reusable components.',
		],
		command: '/adapt-ui',
		example: '/adapt-ui',
	},
	'check-designs': {
		whatItDoes: 'Retroactive compliance check for Stitch designs. Scans all UCs with screens and reports which have HTML designs and which don\'t.',
		whenToUse: [
			'Auditing design-to-code traceability across a backlog.',
			'Before promoting a project from L0 to L1 in the design compliance ratchet.',
		],
		command: '/check-designs',
		example: '/check-designs',
	},
	'design-review': {
		whatItDoes: 'Prepares the design criteria for each screen (a brief grounded in the real users, questions and data, and a visual direction checked against the generic defaults of AI-made UI), verifies the result with screenshots at 1440 and 390 px, deterministic rules and an isolated reviewer, and brings Claude Design canvases into the project: approved artboards frozen without the canvas engine, and canvas comments turned into design fixes or acceptance-criteria feedback.',
		whenToUse: [
			'Before generating a screen with Stitch, Claude Design or code.',
			'When a design looks generic and needs a brief and a direction it can be checked against.',
			'Before closing a UC with screens: verify measures overflow, contrast and tap targets and gets a verdict.',
			'After approving artboards in a Claude Design canvas: import brings them to doc/design with their origin.',
			'When a canvas has comments: comments turns each thread into a fix on its artboard or a feedback ticket.',
		],
		command: '/design-review brief|direction|verify <screen> · import|comments <feature>',
		example: '/design-review brief participants',
	},
	'stitch-loop': {
		whatItDoes: 'Connects the project repository to Loop, from Google Stitch: its own Stitch workspace and a first loop with the objective you choose. Loop only proposes improvements; traer brings them to the board as pending UCs and descartar removes one from the board and from Stitch.',
		whenToUse: [
			'You want Stitch to look at the repository and propose improvements.',
			'Loop has found improvements and you want them on the board, or one of them is not worth doing.',
		],
		command: '/stitch-loop conectar|traer|descartar UC-XXXX',
		example: '/stitch-loop conectar',
	},
	'switch-backend': {
		whatItDoes: 'Migrates a project between tracking backends (FreeForm, Trello, Plane, Native) preserving US/UC/AC/comments/state.',
		whenToUse: [
			'Outgrowing FreeForm and adopting Plane/Trello for client reporting.',
			'Consolidating multi-developer work into the Native Postgres backend.',
		],
		command: '/switch-backend',
		example: '/switch-backend',
	},
	'app-init': {
		whatItDoes: 'Initializes or refreshes the canonical project documents doc/app/app_prd.md, app_spec.md, app_market.md.',
		whenToUse: [
			'Fresh clone of a SpecBox-enabled project.',
			'After major engine upgrade that introduced new canonical zones.',
		],
		command: '/app-init',
		example: '/app-init',
	},
	'app-sync': {
		whatItDoes: 'Verifies and reconciles drift between canonical docs (doc/app/*.md) and reality (code, tracking, lockfiles).',
		whenToUse: [
			'After a stack change (new lockfile) to refresh the auto zone.',
			'When app-docs-sync-guard warns about drift.',
		],
		command: '/app-sync [--check|--repair|--review|--rebuild-from-tracking]',
		example: '/app-sync --check',
	},
	'queue-review': {
		whatItDoes: 'Reviews and resolves entries in doc/app/decisions_queue.md — the deferred decisions queue populated by aggressive autopilot.',
		whenToUse: [
			'Periodic batch review of deferred decisions accumulated by autopilot.',
			'Before a release, to clean the queue.',
		],
		command: '/queue-review',
		example: '/queue-review',
	},
	'stripe-connect': {
		whatItDoes: 'Scaffolds a Stripe Connect marketplace integration (Express + Direct charges + embedded subscriptions) in a Supabase + React/Flutter project.',
		whenToUse: [
			'Building a marketplace product with multiple sellers and platform fees.',
			'Migrating an existing marketplace from a custom Stripe wiring to the SpecBox canonical setup.',
		],
		command: '/stripe-connect',
		example: '/stripe-connect',
	},
	'stripe-standard': {
		whatItDoes: 'Scaffolds a Stripe Standard account integration (no Connect) with up to 4 billing modalities: single subscription, tiered subscriptions, metered billing, one-shot checkout.',
		whenToUse: [
			'Adding payments to a SaaS or e-commerce product without marketplace topology.',
			'Choosing between subscription tiers, metered usage, or one-time payments.',
		],
		command: '/stripe-standard',
		example: '/stripe-standard',
	},
	'stripe-switch-account': {
		whatItDoes: 'Rotates the active Stripe account of a SpecBox project safely (dry-run plan + literal confirmation + rollback runbook).',
		whenToUse: [
			'Switching from test mode to live mode after launch.',
			'Migrating between Stripe accounts during an acquisition or restructure.',
		],
		command: '/stripe-switch-account',
		example: '/stripe-switch-account',
	},
	actualizar: {
		whatItDoes: 'Brings SpecBox up to the latest published version (engine copy, skills, VSCode extension, CLI and the project hooks) and shows the report: from which version to which and what it did.',
		whenToUse: [
			'After a new SpecBox version is published.',
			'From an orchestrator, to update it and its satellites at once (--satelites).',
		],
		command: '/actualizar [--satelites | --todos] [--rama]',
		example: '/actualizar --satelites',
	},
	release: {
		whatItDoes: 'Audits the codebase for residuals, bumps ENGINE_VERSION.yaml + CHANGELOG + CLAUDE.md, and pushes the release to the remote.',
		whenToUse: [
			'Cutting a new engine version (major, minor, or patch).',
			'After a hotfix that touches multiple modules and needs a coordinated release.',
		],
		command: '/release',
		example: '/release',
	},
	handoff: {
		whatItDoes: 'Persists the fine-grained session state to .quality/handoff.md and Engram so the next session resumes with full context.',
		whenToUse: [
			'Before /clear or proposing context compaction to the user.',
			'When an active UC is still open and you need to switch machines.',
		],
		command: '/handoff',
		example: '/handoff',
	},
	discovery: {
		whatItDoes: 'Lightweight Product Discovery (15-30 min) that produces doc/discovery/<feature>/icp_jtbd.md with ICPs and rational/emotional JTBDs.',
		whenToUse: [
			'Before /prd, to ground the feature in real user jobs.',
			'When the value or audience of a feature is unclear.',
		],
		command: '/discovery <feature_name>',
		example: '/discovery vscode_discoverability_sidebar',
	},
	quickstart: {
		whatItDoes: 'Interactive tutorial that walks a new developer through the full SpecBox pipeline using a demo project.',
		whenToUse: [
			'First time using the SpecBox Engine.',
			'Onboarding a teammate to the spec-driven workflow.',
		],
		command: '/quickstart',
		example: '/quickstart',
	},
	'manual-test': {
		whatItDoes: 'Systematic manual testing skill with live bug resolution and stakeholder-grade evidence capture.',
		whenToUse: [
			'Validating a feature before a demo or release where no E2E exists.',
			'Capturing reproducible bug reports during stakeholder review.',
		],
		command: '/manual-test',
		example: '/manual-test',
	},
	'optimize-agents': {
		whatItDoes: 'Audits, scores, and optimizes the multi-agent setup of the project (model assignment, validation strategy, team coordination).',
		whenToUse: [
			'Quarterly tune-up of the agent system.',
			'After adding new agents or restructuring teams.',
		],
		command: '/optimize-agents',
		example: '/optimize-agents',
	},
	explore: {
		whatItDoes: 'Read-only codebase exploration and analysis — finds files, understands architecture, surfaces patterns. Cannot modify files.',
		whenToUse: [
			'Researching an unfamiliar codebase before /plan.',
			'Answering "where is X defined?" or "what touches Y?" without risk of accidental edits.',
		],
		command: '/explore "<question>"',
		example: '/explore "where is the OAuth loopback handler implemented?"',
	},
};
