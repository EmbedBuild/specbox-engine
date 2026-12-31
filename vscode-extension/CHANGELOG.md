# Changelog

All notable changes to the **SpecBox Engine** VSCode extension are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this extension adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html)
in lockstep with the SpecBox Engine itself (`extension.version === engine.version`).

## [Unreleased]

## [6.65.0] — "Pliego"

- The skill list knows `/bloque`: approve a whole block of use cases with a single yes, on one page. It needs a SpecBox Cloud board
  and your project's hooks up to date.

## [6.64.1] — "Linde"

- Updating your project's hooks fixes `/implement` in a folder whose name ends in `_api`: the phase guard took every file for code
  and let none be written until the database phase was done. It now looks only at the path inside your project.
- Nothing else changes in what the extension does.

## [6.64.0] — "Timbre"

- Updating your project's hooks and skills brings sessions that only stop with a reason and go on by themselves when you answer
  in the panel: accept a UC, return it with a comment or change a decision, and there is nothing to type in the chat.
- Nothing else changes in what the extension does.

## [6.63.0] — "Lacre"

- Updating your project's hooks and skills brings signed receipts: an authorized computer repeats the CI in a clean copy of the
  commit and signs which criteria pass, and SpecBox tells you which ones only the agent says are done.
- Nothing else changes in what the extension does.

## [6.62.0] — "Precinto"

- Updating your project's hooks and skills brings tests-first: `/implement` writes the tests of every criterion before the
  code, and SpecBox tells you if those tests, the CI or the guards change afterwards.
- Nothing else changes in what the extension does.

## [6.61.2] — "Tamiz"

- Updating your project's hooks brings a sharper migration guard: it stops a schema change against production even when
  it comes after a query, and leaves other hosts and a plain `echo` alone.
- Nothing else changes in what the extension does.

## [6.61.1] — "Vitrina"

- **This page shows its images again.** The banner, the icon and the screenshot were broken, and some links led nowhere.
- The version, installs and rating badges are gone: the service that drew them retired them, and the Marketplace
  already shows that information at the top of the page.
- Nothing changes in what the extension does.

## [6.61.0] — "Caballete"

- **New setting «SpecBox: MCP URL» (`specbox.mcpUrl`), per folder.** By default it is the SpecBox MCP in production.
  Set it to an address on this computer, such as the local MCP of `specbox-local up --servicios`
  (`http://127.0.0.1:54707/mcp`), and new Claude Code sessions in that folder use it: only that project, never the
  others. Back to the default, the project uses production again.
  - Only production or an address on this computer is accepted, and the setting is ignored in Restricted Mode: a
    repository cannot point Claude Code at another server through its `.vscode/settings.json`.
  - While a folder uses another MCP, the status bar says «SpecBox local» and its tooltip gives the folder and the URL.
    Without a credential for that URL, it is one more pending item.
- **The Skills view lists `/stitch-loop`.** It connects the repository to Loop, from Google Stitch, and brings the
  improvements it proposes to the board.

## [6.60.0] — "Albarán"

- **The extension tells you when a project is behind.**
  - When you open a trusted folder whose SpecBox project is behind the latest version, a notice says «This project
    has SpecBox X and the latest is Y», with «Update» and «Later».
  - «Later» keeps that version quiet for the session; a newer one warns again.
  - No notice without network, in Restricted Mode or with the project up to date.
- **New command «SpecBox: Update to the Latest Version».** It and the «Update» button run the same update as
  `specbox update`: the engine copy, the skills, the CLI and the project's hooks, agents and sensors. They ask about
  hooks you changed and open the report (from which version to which, and what was done).
- **The usual engine update now links the skills.** After moving the managed copy, it links new skills and removes
  retired ones, under the same lock as the CLI, so the two never move the copy at once.

## [6.59.2] — "Rótulo"

- The `specbox` CLI says how many hook conditions from an earlier version it switches to the current one, as this
  extension already did. Nothing changes in the extension itself.

## [6.59.1] — "Condición"

- **Updating the project hooks also updates their conditions.**
  - When a hook registration in `.claude/settings.json` still has the condition an earlier SpecBox version published,
    it switches to the current one. In 6.59.0, the UC notice moved from `git push` to opening the PR.
  - A condition you changed yourself stays.
  - The project hooks view says how many conditions will change.

## [6.58.1] — "Desglose"

- The bundled `subagent-guard` measures a subagent's context from its last inference: after asking the advisor, a
  subagent is no longer stopped for a context counted twice.

## [6.58.0] — "Reparto"

- **Installs SpecBox's two Claude Code agents** in the project's `.claude/agents/` together with the hooks:
  `specbox-fase`, which /implement uses for each phase, and `specbox-riesgo`, for the story risk review. The project
  hooks view warns when one is missing (`specbox hooks update`).
- The new hooks (`subagent-guard`, `subagent-start`, `subagent-launch-guard`, `ci-rounds-guard`) come with the same
  update.

## [6.57.1] — "Mediana"

- `specbox ritmo`, the CLI's weekly pace from this computer's logs, shows the median of calls per UC across
  projects, next to the previous week's (`--by-project` breaks each project down; `--project-name a,b` limits
  it to those).

  Nothing changes in the extension itself.

## [6.57.0] — "Constancia"

- `specbox mutar`, the CLI the engine uses for mutation, makes PHP mutation faster and steadier:
  - each mutant runs only the tests that go through its line;
  - a mutant that reaches the timeout is rerun with three times the time before it counts as killed;
  - each run is saved in `.quality/mutacion/pasadas/` and compared with the previous one.

  Nothing changes in the extension itself.

## [6.56.3] — "Herencia"

- The bundled hooks read the autopilot level of the orchestrator in a satellite that declares none: in a
  satellite of an orchestrator in «agresivo», merge-guard no longer asks for a person's acceptance in the
  panel, and design-system-gate blocks as it does in autopilot. A satellite with its own level keeps it, and
  a single-repo project is unchanged.

## [6.56.2] — "Compás"

- The engine the extension keeps up to date aligns the VEG's motion with «Lo que se rehúsa»: no archetype
  asks for animations over 300 ms any more (rule R-29), and the VEG template and `/visual-setup` state the
  cap. Nothing changes in the extension itself.

## [6.56.1] — "Criba"

- The bundled `specbox` CLI adds `specbox phpunit afectadas --uc UC-XXXXX`: in a PHP project it runs only
  the PHPUnit tests that cover what the branch changes, from the last run's per-test coverage, plus the
  UC's group tests. Without coverage it runs the whole suite and says why; a documentation-only change
  runs nothing.

## [6.56.0] — "Artesano"

- The bundled `specbox` CLI mutates PHP with the project's Infection (`specbox mutar`), only the lines the
  branch changes, with PHP on the machine or in Docker (`SPECBOX_PHP`). Code in a language without a
  mutator now leaves the mutation «unchecked», never green.
- "SpecBox: Update Project Hooks" brings Pint in `pre-commit-lint` and the risk rule that sees Laravel.

## [6.55.0] — "Relevo"

- No changes in the extension itself. The version follows the engine, which stops talking to
  claude.ai/design before it closes on December 14, 2026 and works with Claude Design as a canvas
  inside Claude.

## [6.54.0] — "Sensor"

- The bundled `specbox` CLI now carries the screen sensors and e2e modules (`specbox e2e
  estado|instalar|actualizar`, `specbox e2e afectadas`) and `specbox mutar` (which uses the project's
  own Stryker or mutmut).
- "SpecBox: Update Project Hooks" brings the new risk note of `merge-guard` and the edge-case check of
  `contract-first-guard`. On native boards `merge-guard` now reads the board, so `closing_evidence`
  and `human_acceptance` in «block» really stop a merge.

## [6.53.0] — "Tijera"

- "SpecBox: Update Project Hooks" also moves the old relative hook paths to the project path, in place
  and keeping your changes, so a hook is found whatever folder the session is in. It also removes the
  /implement scripts that were registered as hooks.
- Installing no longer writes SpecBox hooks to `~/.claude/settings.json`, where they ran in every
  project. Each project gets them with "Update Project Hooks".

## [6.52.0] — "Lupa"

- No changes in the extension itself. The version follows the engine, whose design verification now
  measures each screen at five widths and with zoom, with worst-case data, with the project's
  accessibility tool and after each interaction in its brief, and counts the template marks it shows.

## [6.51.0] — "Casilla"

- No changes in the extension itself. The version follows the engine, whose design reviewer now
  checks each screen point by point against a checklist from its brief, and the verdict is computed
  from those points; it stays in warn until a measurement meets the rule.

## [6.50.0] — "Vara"

- No changes in the extension itself. The version follows the engine, which now measures its design
  reviewer with a golden set of screens; the design verdict stays in warn until a measurement meets
  the rule.

## [6.49.0] — "Cláusula"

- No changes in the extension itself. The version follows the engine, where AG-09a writes the contract
  of each criterion (preconditions, postconditions and what is left undefined) before the acceptance
  tests, and a new hook checks it (the measure starts in «warn»).

## [6.48.0] — "Remiendo"

- The skills sidebar knows **/fix** (Pipeline category), with its help card: a small bug fixed with
  its UC, an approved criterion and a test that fails first, without a PRD or a plan.

## [6.47.0] — "Spec viva"

- No changes in the extension itself. The version follows the engine, where a hook classifies each commit
  by what it touches (API contract, data migration, dependencies or internal; the measure starts in
  «warn»), and each feature gets a behavior document that says what the system does today.

## [6.46.0] — "La puerta"

- No changes in the extension itself. The version follows the engine, where the local CI compares the
  files a branch changes with what its UCs claim (`specbox drift`, the measure starts in «warn»), and the
  board keeps the files each closed UC changed.

## [6.45.0] — "Hilo conductor"

- No changes in the extension itself. The version follows the engine, where each plan phase names its
  criteria and files, a criterion's receipt names the files and the test behind it, and the close
  compares the work with the plan and judges each criterion by its test.

## [6.44.0] — "Visto previo"

- No changes in the extension itself. The version follows the engine, where a person approves a UC's
  criteria before implementing and any change to them needs a new approval (the measure starts in «warn»).

## [6.43.0] — "Para siempre"

- No changes in the extension itself. The version follows the engine, where a criterion keeps its id
  forever, a retired one stays visible with its reason, and re-seeding no longer rewrites a UC.

## [6.42.0] — "Otra mirada"

- No changes in the extension itself. The version follows the engine, where a UC needs the go-ahead
  of someone who did not implement it before merging (the measure starts in «warn»), and the board
  records the real tokens of each UC and its review time.

## [6.41.0] — "Con recibo"

- No changes in the extension itself. The version follows the engine, where closing a UC (and merging
  its PR, with the new `merge-guard` hook) needs every criterion with a passing receipt; the measure
  starts in «warn».

## [6.40.0] — "Por escrito"

- No changes in the extension itself. The version follows the engine, where each criterion says how it is
  checked, each story says what it leaves out, and PRD format 2 separates what from how (new
  `check_prd_format` tool); everything warns and nothing stops the work.

## [6.39.0] — "Umbral"

- No changes in the extension itself. The version follows the engine, where `start_uc` now checks the spec
  (criteria against the project threshold and `[POR DECIDIR: …]` marks) before reserving a UC; both measures start
  in «warn».

## [6.38.1] — "Sin atascos"

- **The managed engine copy updates again.** Since 6.34.0 it stayed on that version: the rebuild ran `npm install`
  inside `~/.specbox/specbox-engine`, which rewrote `vscode-extension/package-lock.json`, and the next update to a
  release tag could not overwrite it. The rebuild now uses `npm ci`, and before updating the extension restores that
  file, so a copy already stuck moves to the new version. Any other local change in the copy blocks the update and
  the warning names the files and how to go on.

## [6.38.0] — "Lo justo"

- No changes in the extension itself. The version follows the engine, whose template CLAUDE.md is now 160 lines
  with zones that `upgrade_project` updates without touching the project's own sections.

## [6.37.0] — "A la vista"

- No changes in the extension itself. The version follows the engine, whose hooks now recognize the projects the
  extension sets up (the `specbox` block of `settings.local.json`); for them a commit on main warns instead of
  blocking.

## [6.36.0] — "Convivencia"

- No changes in the extension itself. The version follows the engine, which now keeps a mode per board for
  each measure that can stop work; projects that already existed stay in «warn».

## [6.35.0] — "Palabra"

- **A new FreeForm project starts with the discovery gate in «warn».** When the extension creates
  `.claude/settings.local.json` while configuring FreeForm, it writes `specbox.discovery.gate_mode: "warn"`, so
  `/prd` without a discovery leaves a note and goes on. A project that already had the file keeps its settings.

## [6.34.0] — "Foto fija"

- No changes for extension users. The version follows the engine, whose `get_marketplace_stats` tool now reads
  the daily snapshot of Marketplace, npm and GitHub figures stored in the database.

## [6.33.1] — "A la primera"

- **New installs are counted on their first start.** In 6.33.0 the activation waited until the «SpecBox Engine
  detected but not installed. Run the setup wizard?» notification was answered, so a clean install from the
  Marketplace was not counted. It now starts first, before any notification. What is sent does not change.

## [6.33.0] — "Latido"

- **The activation is recorded.** Every install now gets its own random id (or the website visit id if it came
  through specbox.build) and says where it came from. Before, an install from the Marketplace sent an empty id
  and no activation was ever stored.
- **Anonymous daily heartbeat.** At most once a day the extension reports that it is still in use: extension
  version, platform, VS Code version and the board type of the open folder. Nothing with VS Code telemetry off.
  See «Usage telemetry» in the README.

## [6.32.0] — "Sello"

- **No changes in the extension itself.** Its version follows the engine, and the engine it installs and updates
  brings a `/implement` whose receipts carry the commit they were checked against and link to it, plus a test
  receipt for every acceptance test.

## [6.31.0] — "Mudanza"

- **Activation event.** The one-time, anonymous activation event (no personal data) now goes to SpecBox's own
  database at `supabase.specbox.build` instead of the old Supabase Cloud project, which is frozen.

## [6.30.0] — "Juego limpio"

- **License.** The extension is now **fair source** under the FSL-1.1-ALv2: free for any use, also in
  production and with clients, except offering a product or service that competes with SpecBox; each version
  becomes Apache 2.0 two years after its release. Versions before 6.30.0 stay under the MIT License.

## [6.29.2] — "Tesela"

- **"SpecBox: Update Project Hooks".** Lists the hooks of the open project that differ from the ones this
  version carries, then installs the missing ones and replaces the ones you did not change. A hook you changed
  is left as it is (its new version is saved next to it as `.mjs.new`) unless you tick it.
- **The Stitch key stops going through the conversation.** The headers helper this extension installs sends it
  with every request to the SpecBox MCP; an older helper is reinstalled on startup.
- **FreeForm with the hosted MCP holds big boards.** Projects updated with the command above get the hook that
  sends each tool only the part of the board it needs.

## [6.29.1] — "Bisagra"

- **FreeForm asks for your GitHub account too.** From 30 October 2026 the hosted SpecBox MCP only accepts
  connections with an account. Choosing local mode (FreeForm) now offers "Sign in with GitHub" right away:
  it is free, and the board stays in your repository.
- **The Status view says when it matters.** With the MCP configured and no account, a row shows the date
  (a warning before 30 October, an error from then on) and signs you in when clicked; a startup reminder
  appears at most once a day.

## [6.29.0] — "Candado"

- **Nothing from the opened folder runs.** `install-ext.mjs` only runs from the managed engine clone and in a
  trusted workspace; otherwise you get a notice to update from the Marketplace. A workspace folder only
  counts as the engine when it is trusted, and Install, Onboard, Configure MCP and Sign In need a trusted
  workspace, as the Restricted Mode description already said.
- **The managed engine follows the published releases.** The clone starts on the newest `vX.Y.Z` tag and
  only moves when you accept a release ("Update now" checks out the tag). There is no automatic pull any
  more, so "Later" really waits, and your own clone of the engine is never touched.

## [6.28.0] — "Plural"

No changes to the extension itself: its version moves with the engine. Publishing it now checks that the
tag is the extension version before packaging; the engine release lists every live session of a project
(see the engine CHANGELOG).

## [6.27.0] — "Bolsillo"

No changes to the extension itself: its version moves with the engine. The engine release adds a
heartbeat for each Claude Code session, deferred autopilot decisions and notification events in the
board (see the engine CHANGELOG).

## [6.26.1] — "Extensión"

### Fixed

- **The extension reaches the Marketplace.** 6.26.0 was refused because its icon was 1200×1200 and the
  Marketplace now accepts up to 1024×1024. Same icon, rescaled; everything listed under 6.26.0 ships
  with this version.

## [6.26.0] — "Extensión"

### Fixed

- **Installing on Windows no longer deletes the skills.** Running «SpecBox: Install Engine» or
  «SpecBox: Onboard Project» a second time deleted, through the junction in `~/.claude/skills`, every
  skill file in the managed engine copy (`~/.specbox/specbox-engine`). A link that already points at
  its engine folder is now left as it is, a link pointing elsewhere is removed on its own (that folder
  keeps its files), and only a real folder from an earlier copy is deleted (UC-9601).
- **The skills an earlier install deleted come back on their own.** On activation, and before
  «SpecBox: Install Engine» links the skills, the extension writes back from git the versioned files
  missing from the managed engine copy and says how many skills it recovered. Only files git lists as
  deleted are written: a modified file stays as it is, and an engine copy in a folder you chose is
  never touched (UC-9602).
- **«SpecBox: Install Engine» only says it finished when the skills work.** The final notice counts the
  skills whose `SKILL.md` Claude Code can read, not the links it created. If any of the 26 SpecBox
  skills is missing, it names them and offers to open the Health Check instead of reporting success.
  A skill that cannot be linked no longer stops the others (UC-9603).
- **The diagnosis says what is missing.** With the engine found, the Engine row shows its version and
  only the Skills row is pending (no more «Engine: Not installed», also in the status bar). The Skills
  count is only the 26 SpecBox skills (0/26 … 26/26), not every folder in `~/.claude/skills` (one
  person saw 28/54 with 0 of 26). The report and the sidebar name the missing skills and the action that
  puts them back («SpecBox: Install Engine»), and «SpecBox: Health Check» refreshes the sidebar with the
  same figures as the report (UC-9604).
- **The notice after an update no longer contradicts the panel.** It uses the same check as the
  «MCP SpecBox» row, so with the SpecBox MCP configured in Claude Code (`~/.claude.json`) it no longer
  says onboarding is unfinished. When the MCP is missing it says it checked the global configuration
  of this computer (not «this project»), names the real command — «SpecBox: Onboard Project», or
  «SpecBox: Inicializar Proyecto» in Spanish — and offers a button that runs it (UC-9605).

## [6.25.0] — "Lienzo"

### Changed

- **The `/design-review` skill card** now explains `import` (approved Claude Design artboards brought
  to `doc/design/` without the canvas engine) and `comments` (canvas threads turned into fixes or
  feedback on the affected criterion). The skill itself ships with the engine.

## [6.24.0] — "Criterio"

### Changed

- **The `/design-review` skill card** now explains all three steps — brief, direction and `verify`
  (screenshots at 1440 and 390, deterministic rules and an isolated reviewer) — and suggests running
  `verify` before closing a use case with screens. The skill itself ships with the engine.

## [6.23.0] — "Poda"

### Changed

- **No change in the extension itself.** The hosted SpecBox MCP it connects to drops the milestone
  tools announced as deprecated in 6.21.0 (group the work with epics instead), and
  `get_board_diff` compares the two board snapshots you send.

## [6.22.2] — "Mesura"

### Changed

- **This changelog lists what changes again.** It had stopped at 6.6.0; see the 6.22.1 entry
  below for the identity check every 30 minutes. No change in how the extension behaves.

## [6.22.1] — "Llave"

### Changed

- **Identity check every 30 minutes, not every minute (US-89 / UC-8903).** The extension asks
  `/api/whoami` who you are on activation, sign-in, sign-out and token renewal, when the window
  regains focus (if 5 minutes went by) and every 30 minutes in the background. It used to ask
  every 60 seconds per window, day and night. A revoked or expired token shows in the status bar
  at most 30 minutes later, or as soon as the window regains focus.

### Note

Versions 6.7.0 to 6.22.0 changed the extension too; their notes are in the
[engine changelog](https://github.com/EmbedBuild/specbox-engine/blob/main/CHANGELOG.md).
From 6.22.1 on, every release that touches `vscode-extension/` adds its entry here as well.

## [6.6.0] — "Discoverability"

Closes the post-install funnel gap that v6.2.0 (Marketplace) and v6.3.0
(Native Default OAuth) opened: users who install the extension now have
a way to discover the engine's agentic skills without reading the README.

### Added

- **Auto-detected skill list in the sidebar.** `SkillsTreeProvider` now
  reads `~/.claude/skills/*/SKILL.md` (global) and
  `${workspace}/.claude/skills/*/SKILL.md` (local) at runtime instead of
  using a hardcoded array. Local takes precedence over global; the tree
  reflects what's actually installed on disk, not a curated list. Empty
  filesystem surfaces a clear "No skills detected" item; read errors are
  logged to the `SpecBox` OutputChannel.
- **Skills grouped by 7 categories.** The TreeView now shows root items
  for **Pipeline** (`/prd`, `/plan`, `/implement`, `/feedback`),
  **Quality** (`/audit`, `/compliance`, `/quality-gate`,
  `/acceptance-check`), **Visual** (`/visual-setup`, `/adapt-ui`,
  `/check-designs`), **Tracking** (`/switch-backend`, `/app-init`,
  `/app-sync`, `/queue-review`), **Stripe** (`/stripe-connect`,
  `/stripe-standard`, `/stripe-switch-account`), **Lifecycle**
  (`/release`, `/handoff`, `/discovery`, `/quickstart`, `/manual-test`,
  `/optimize-agents`, `/explore`), and **Other** (catch-all for skills
  outside the canonical mapping — including third-party installs).
  Each category shows a `(N)` count, and the order is fixed.
- **Skill card on click.** Clicking a skill in the sidebar opens a
  QuickPick with four blocks: **What it does** / **When to use it** /
  **Command** (with a "Copy to clipboard" button) / **Example**, plus a
  footer that labels the content source (`SKILL.md` frontmatter,
  extension defaults, or placeholder). The card never executes the
  slash command — the user pastes it into the Claude Code chat
  manually. This is by design (the Claude Code CLI exposes no public
  API for an extension to invoke a slash command).
- **`specbox.showSkillCard` command** registered in `package.json` with
  EN + ES l10n strings.
- **New walkthrough step "Explore your skills"** with a command link to
  open the sidebar (`workbench.view.extension.specbox`) and a markdown
  body explaining the 7 categories and the click-to-card flow.
- **Rich tooltip on each skill item.** Hovering over a skill in the
  sidebar shows a MarkdownString tooltip with the first sentence of the
  skill's "What it does" content (≤120 chars), sourced from the same
  defaults as the card.
- **Three new test files.** `tests/skill-loader.test.mjs` (8 cases),
  `tests/skill-categories.test.mjs` (5 cases), `tests/skill-card.test.mjs`
  (7 cases). Total extension test count: 34 (14 OAuth + 20 new). All
  green via `npm test`.

### Changed

- `CORE_SKILLS` → `KNOWN_SKILLS` in `src/constants.ts`. The new constant
  is the **canonical categorization list** (drift detector source of
  truth), not the runtime source. The runtime always reads from disk.
  Removed the ghost `'remote'` skill (killed in engine v6.1.0); added
  the 11 skills missing from the old list.
- `InstallManager.getInstalledSkills()` now reads the filesystem
  directly via `readdirSync` instead of filtering against
  `CORE_SKILLS`. Reflects reality, not the curated list.
- `HealthChecker.checkSkills()` reports `installed` as everything on
  disk (so the sidebar count is honest), and `missing` as
  `KNOWN_SKILLS` minus disk (so the post-install onboarding wizard
  still has a checklist).
- `step-install.md` and its `package.json` description drop the
  hardcoded "Install 15 skills" claim. The copy is now agnostic to the
  exact count: "Install all SpecBox skills and hooks."
- `SkillItem` in the TreeView now sets a `command` pointing at
  `specbox.showSkillCard` with the `SkillInfo` as argument. Items also
  use the new `extensions` ThemeIcon (less noisy than the previous
  `check`/`circle-slash` toggle).

### Removed

- The hardcoded `CORE_SKILLS` array as a runtime source of truth. The
  array survives as `KNOWN_SKILLS` (categorization map), but the
  TreeView never reads it.

### Internal

- New files: `src/views/skill-loader.ts`,
  `src/views/skill-categories.ts`, `src/views/skill-card.ts`,
  `src/views/skill-defaults.ts`,
  `media/walkthrough/step-discover-skills.md`. Tests in `tests/`.

## [6.3.0] — "Native Default OAuth"

### Added
- **GitHub OAuth onboarding via cloud-mediated loopback flow.** New command
  `SpecBox: Sign in with GitHub` (`specbox.signIn`) opens a one-shot HTTP
  server on `127.0.0.1` (random port), redirects the browser to
  `https://cloud.specbox.build/vscode/issue-token`, validates the callback
  (CSRF state + token regex + origin allow-list), and persists the resulting
  `mcp_token` to VSCode SecretStorage (Keychain on macOS, Credential Manager
  on Windows, libsecret on Linux). 5-minute callback timeout.
- **Onboarding notification on first activate.** Once per workspace, users
  see a notification with exactly two choices: "Sign in with GitHub" or
  "Continue in local mode (FreeForm)". The decision is persisted to
  `workspaceState`; closing the notification without choosing is logged to
  `.quality/logs/onboarding.jsonl` and the notification reappears on the
  next activate. **No proactive auth notifications after the decision.**
- **Sidebar identity row.** The SpecBox status tree now leads with an
  identity item: `Signed in as @<handle>` with the GitHub icon when a token
  is in SecretStorage, or `Not signed in (FreeForm mode)` otherwise. Click
  opens a quick pick (`Sign out` / `Open profile` or `Sign in with GitHub`).
- **`specbox.signOut` and `specbox.identityQuickPick` commands.** Delete
  the SecretStorage token + restore underlying MCP config + respawn, and
  surface the identity quick pick from the Command Palette respectively.
- **`specbox.signInBaseUrl` setting.** Advanced override of the cloud
  sign-in URL — used by E2E tests against the mock cloud server.
- **MCP-launcher wrapper (`bin/mcp-launcher.mjs`).** Shim that the Claude
  Code MCP config invokes; forwards stdio to the underlying server process
  and lets the parent inject `SPECBOX_NATIVE_MCP_TOKEN` at spawn time so
  the plaintext token does not appear in the inner server command.
- **Server-side i18n.** Identity errors from the engine (`UNAUTHENTICATED`,
  revoked tokens) respect the client's `Accept-Language` header — EN
  default, ES fallback (engine UC-648, shipped in commit `a7410f8`).
- **OAuth test suite.** `tests/oauth.test.mjs` (11 cases) covers the
  loopback HTTP contract: loopback-only binding, single-use, state mismatch,
  invalid method, origin allow-list, token regex (accepts the
  cloud's `spbx_<base64url>` shape, rejects legacy 64-hex), success page
  rendering.
  `tests/oauth-integration.test.mjs` (3 cases) exercises the full mock-cloud
  ↔ loopback round trip, CSRF reject, and error propagation. Zero-deps
  via `node:test`. Wired in `package.json` as `npm test`.
- **CI workflow `oauth-e2e.yml`.** Runs compile + i18n linter + the OAuth
  suite on every PR touching `oauth.ts` / `secret-storage.ts` / `mcp.ts` /
  `auth.ts` / `extension.ts` / engine identity code.
- **Runbooks.** `doc/runbooks/freeform-only-mode.md` and
  `doc/runbooks/github-oauth-troubleshooting.md`.
- **ADR.** `doc/decisions/native_default_oauth.md` documents the partial
  break of the v5.29 FreeForm-first canonical decision, the auditable
  guarantees, and the rollback plan.

### Changed
- Identity polling: the extension polls `whoami()` every 60 seconds and
  refreshes the sidebar when the identity state changes. Combined with the
  engine's 30s auth cache TTL, revocation becomes visible in ≤90s.
- **Default backend for new projects is now `native`.** `onboard_project()`
  without an explicit `backend_type` now returns `backend_type=native`
  (was `freeform` in v5.29.0..v6.2.x). Materialized in
  `server/tools/onboarding.py::DEFAULT_BACKEND_TYPE`. Existing projects
  are unaffected: the runtime `detect_backend()` still falls back to
  `freeform` when no signal is present, and `onboard_project()` with
  `backend_type="freeform"` works exactly as before. See the ADR.

### Security
- `mcp_token` is persisted exclusively to VSCode SecretStorage. The
  launcher wrapper handles env-var injection at spawn time so the inner
  Claude Code settings file does not record the plaintext token — see the
  ADR for the residual trade-off around `${secretStorage:specbox.mcpToken}`
  placeholder resolution.
- Loopback HTTP server binds **only** to `127.0.0.1`, accepts **exactly
  one** GET to `/callback`, validates origin against an allow-list, and
  auto-closes after 5 minutes.

## [6.2.0] — "VSCode Marketplace"

### Added
- **First Marketplace release.** The extension is now published at
  [marketplace.visualstudio.com](https://marketplace.visualstudio.com/items?itemName=EmbedBuild.specbox-engine)
  and installable in one click.
- **Lockstep versioning with SpecBox Engine.** Every tag on the engine repo
  publishes the corresponding extension version. The `scripts/sync-extension-version.sh`
  script enforces this, and the `/release` skill blocks tagging when drift is detected.
- **Internationalization (EN + ES).** The Marketplace listing, command titles,
  view names, walkthrough steps, settings descriptions, and runtime notifications
  are available in English (canonical) and Spanish (Spain neutral, tuteo standard).
  VSCode auto-resolves the language based on `vscode.env.language`.
- **Marketplace stats telemetry.** A daily GitHub Actions cron snapshots
  installs/downloads/rating from the public Marketplace REST API and persists
  the timeseries to `.quality/marketplace-stats.jsonl`. The new MCP tool
  `get_marketplace_stats` exposes the aggregated data. Zero PII, no active
  telemetry from the extension itself.
- New CI workflows under `.github/workflows/`:
  - `publish-vscode-extension.yml` — publishes on tag `v*.*.*` (stable) or `v*.*.*-rc*` (pre-release).
  - `smoke-test-marketplace.yml` — installs the published extension on a clean VSCode and validates activation + locale matrix (`en`, `es`).
  - `marketplace-stats.yml` — daily stats snapshot.

### Changed
- `engines.vscode` bumped from `^1.85.0` to `^1.86.0` to enable `vscode.l10n` runtime localization.
- `@types/vscode` bumped from `^1.85.0` to `^1.86.0`.
- `repository.url`, `bugs.url`, `homepage` now point to the correct GitHub repo
  (`EmbedBuild/specbox-engine`). The Marketplace publisher is `EmbedBuild`.
- `package.json` metadata extended with `galleryBanner`, `pricing: Free`, `qna: false`,
  and explicit `bugs` / `homepage` URLs.
- Runtime user-facing strings in `extension.ts` and `health.ts` now route through
  `vscode.l10n.t(...)`. The remaining four files (`install.ts`, `mcp.ts`, `onboard.ts`,
  `updater.ts`) are tracked as follow-up in `scripts/lint-extension-strings.mjs`
  allowlist.

### Fixed
- `viewsWelcome` link no longer points to a non-existent `jpsdeveloper/specbox-engine`
  GitHub URL — corrected to `EmbedBuild/specbox-engine`.
- Removed reference to the deleted "SpecBox: Open Sala de Maquinas" command
  (eliminated in engine v6.1.0 Cloud Cutover).

## Earlier versions

This is the first version published to the VSCode Marketplace. Internal VSIX
versions before 6.2.0 (the most recent being 5.21.1) were distributed manually
via the `install-ext.mjs` script bundled with the SpecBox Engine repository.
The engine itself has its own [CHANGELOG.md](https://github.com/EmbedBuild/specbox-engine/blob/main/CHANGELOG.md)
covering the full version history.
