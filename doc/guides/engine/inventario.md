# Inventario del engine

> Hasta la 6.58.2 esto estaba en el CLAUDE.md del engine. UC-15804 (US-158) lo pasó aquí, tal cual, para que el CLAUDE.md cargue en menos de 200 líneas: ver [CLAUDE.md](../../../CLAUDE.md).

Qué hay en el repositorio y cómo encaja: estructura, skills, hooks, agentes, scripts de calidad y continuidad de sesión. Las pruebas comparan sus tablas con lo que existe (`tests/docs/claude-md-inventory.test.mjs`): al añadir o retirar una skill, un hook o un agente, cambia aquí su fila.

## Índice

- [Que es este repositorio](#que-es-este-repositorio)
- [Stack soportado](#stack-soportado)
- [Instalacion](#instalacion)
- [Flujo de desarrollo](#flujo-de-desarrollo)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Para contribuir](#para-contribuir)
- [Skill Frontmatter Model](#skill-frontmatter-model)
- [Available Skills](#available-skills)
- [Hooks](#hooks)
- [Context Engineering (v5.24.0)](#context-engineering-v5240)
- [Session Continuity (v5.30.0)](#session-continuity-v5300)
- [Quality Scripts](#quality-scripts)
- [Agents](#agents)

## Que es este repositorio

Este repositorio es un **monorepo unificado** con el sistema completo de programacion agentica para Claude Code. Incluye:

- **Commands** (`/prd`, `/visual-setup`, `/plan`, `/implement`, `/adapt-ui`, `/optimize-agents`, `/feedback`) — flujo completo de desarrollo
- **Agent Teams** — configuracion para orquestacion multi-agente nativa de Claude Code
- **Architecture** — patrones por stack (Flutter, React, Python, Google Apps Script, Laravel)
- **Infrastructure** — patrones por servicio (Supabase, Neon, Stripe, Firebase, n8n)
- **Design** — integracion con Google Stitch MCP para diseño UI + VEG (Visual Experience Generation)
- **Templates** — CLAUDE.md, settings.json, team-config para nuevos proyectos
- **Agents** — templates genericos de roles especializados
- **Server** — MCP server unificado (FastMCP, JSON-RPC + minimal `/health`)
- **Quality Audit** — ISO/IEC 25010 (SQuaRE) on-demand via `/audit` + AG-11 auditor externo
- **Spec-Driven** — Backend-agnostic tools para US/UC/AC (21 tools + 12 migration, Trello y Plane)
- **Gherkin BDD** — Acceptance testing en español con frameworks por stack

## Stack soportado

| Stack | Version | Estado |
|-------|---------|--------|
| Flutter | 3.38+ | Completo |
| React | 19.x | Completo |
| Go | 1.23+ | Completo |
| Python (FastAPI) | 3.12+ | Completo |
| Google Apps Script | V8 | Completo |
| Laravel (PHP) | 12.x (PHP 8.4) | Completo |
| Supabase | 2.x | Completo |
| Neon (Postgres serverless) | - | Completo |
| Stripe | latest | Completo |
| Firebase | latest | Completo |
| n8n | latest | Completo |
| Google Stitch MCP | - | Completo |
| VEG (Visual Experience Generation) | v3.9 | Completo |

## Instalacion

```bash
git clone <repo-url> specbox-engine
cd specbox-engine
./install.sh
```

Esto instala Skills en `~/.claude/skills/` y hooks en `~/.claude/hooks/`.

## Flujo de desarrollo

```
Spec-Driven (Trello o Plane):
  US-XX (User Story) → UC-XXX (Use Cases) → AC-XX (Acceptance Criteria)
  ↓
/prd → Enriquece spec firmado + PRD + evidencia PDF → Trello/Plane
  ↓
/visual-setup → Brand Kit + Stitch DS + VEG base + Multi-Form-Factor
  ↓
/plan → Plan tecnico por UC + VEG + Diseños Stitch (MCP) + evidencia PDF → Trello/Plane
  ↓
/implement → find_next_uc → start_uc → rama + fases + QA + PR
  ├── contrato y pruebas de cada criterio (la misma sesión) → recibos
  ├── CI local (lint, pruebas, cobertura) — sin AG-08/AG-09a/AG-09b desde 6.53.0 (UC-14903)
  └── fuera de «agresivo», una persona acepta la UC en el panel (human_acceptance);
      si el examen sellado cambió (sealed_exam) o un criterio no lo comprueba una máquina (machine_receipt), en cualquier nivel
  ↓
/feedback → Developer testing → FB-NNN + GitHub issue → puede INVALIDAR verdict
  ↓
complete_uc → Merge secuencial → pull main → find_next_uc (siguiente UC)
  ↓
/optimize-agents → Audita y optimiza sistema agentico del proyecto

Backend selection: set_auth_token(backend_type="trello"|"plane")
Migration: migrate_preview → migrate_project (bidirectional Trello ↔ Plane)
```

## Estructura del repositorio

```
specbox-engine/
├── CLAUDE.md              ← Lo que carga cada sesión: menos de 200 líneas, enlaza estas guías (UC-15804)
├── ENGINE_VERSION.yaml    ← Version del engine
├── install.sh             ← Instala skills, hooks, GGA
├── .gga                   ← Config de Gentleman Guardian Angel (cached lint)
├── .vscode/mcp.json       ← Servidor MCP de Engram (memoria persistente)
├── .claude/
│   ├── skills/            ← Agent Skills (v5.18)
│   │   ├── acceptance-check/SKILL.md
│   │   ├── actualizar/SKILL.md
│   │   ├── adapt-ui/SKILL.md
│   │   ├── app-init/SKILL.md
│   │   ├── app-sync/SKILL.md
│   │   ├── audit/SKILL.md
│   │   ├── bloque/SKILL.md
│   │   ├── check-designs/SKILL.md
│   │   ├── compliance/SKILL.md
│   │   ├── design-review/SKILL.md
│   │   ├── discovery/SKILL.md
│   │   ├── explore/SKILL.md
│   │   ├── feedback/SKILL.md
│   │   ├── fix/SKILL.md
│   │   ├── handoff/SKILL.md
│   │   ├── implement/SKILL.md
│   │   ├── manual-test/SKILL.md
│   │   ├── optimize-agents/SKILL.md
│   │   ├── plan/SKILL.md
│   │   ├── prd/SKILL.md
│   │   ├── quality-gate/SKILL.md
│   │   ├── queue-review/SKILL.md
│   │   ├── quickstart/SKILL.md
│   │   ├── release/SKILL.md
│   │   ├── stitch-loop/SKILL.md
│   │   ├── stripe-connect/SKILL.md
│   │   ├── stripe-standard/SKILL.md
│   │   ├── stripe-switch-account/SKILL.md
│   │   ├── switch-backend/SKILL.md
│   │   └── visual-setup/SKILL.md
│   ├── hooks/             ← Hooks (los registra .claude/settings.json; ver «Hooks»)
│   │   ├── lib/           ← Módulos compartidos de los hooks
│   │   ├── legacy-bash/   ← Versiones .sh anteriores a la 5.17
│   │   ├── app-docs-sync-guard.mjs
│   │   ├── branch-guard.mjs
│   │   ├── checkpoint-freshness-guard.mjs
│   │   ├── ci-local-pr-guard.mjs
│   │   ├── ci-rounds-guard.mjs
│   │   ├── commit-spec-guard.mjs
│   │   ├── context-budget-guard.mjs
│   │   ├── contract-first-guard.mjs
│   │   ├── design-gate.mjs
│   │   ├── design-review-gate.mjs
│   │   ├── design-system-gate.mjs
│   │   ├── e2e-gate.mjs
│   │   ├── file-ownership-guard.mjs
│   │   ├── freeform-fragment.mjs
│   │   ├── freeform-path-guard.mjs
│   │   ├── uc-state-marker.mjs
│   │   ├── app-docs-fragment.mjs
│   │   ├── prd-sync-guard.mjs
│   │   ├── merge-guard.mjs
│   │   ├── agent-identity.mjs
│   │   ├── uc-usage.mjs
│   │   ├── healing-budget-guard.mjs
│   │   ├── impact-radius-guard.mjs
│   │   ├── implement-checkpoint.mjs
│   │   ├── implement-healing.mjs
│   │   ├── migration-guard.mjs
│   │   ├── no-bypass-guard.mjs
│   │   ├── on-session-end.mjs
│   │   ├── pipeline-phase-guard.mjs
│   │   ├── post-implement-validate.mjs
│   │   ├── pre-commit-lint.mjs
│   │   ├── pre-prd-discovery-check.mjs
│   │   ├── pre-read-budget-guard.mjs
│   │   ├── quality-first-guard.mjs
│   │   ├── read-tracker.mjs
│   │   ├── session-heartbeat.mjs
│   │   ├── session-start.mjs
│   │   ├── spec-guard.mjs
│   │   ├── stop-reason-guard.mjs
│   │   ├── stop-wait.mjs
│   │   ├── stripe-safety-guard.mjs
│   │   ├── subagent-guard.mjs
│   │   ├── subagent-launch-guard.mjs
│   │   ├── subagent-start.mjs
│   │   ├── test-hooks.mjs
│   │   └── uc-lifecycle-guard.mjs
│   ├── agents/            ← Agentes de Claude Code que lanza /implement (los instala `specbox hooks update`)
│   │   ├── specbox-fase.md    ← agente de fase (US-157)
│   │   └── specbox-riesgo.md  ← revisión por riesgo de la historia (Paso 8.5.1d)
│   ├── rules/             ← Reglas por tema con `paths:`: cargan con los ficheros de su tema (UC-15804)
│   └── settings.json      ← Hooks config
├── agents/                ← Templates de agentes por rol
│   ├── acceptance-tester.md
│   ├── acceptance-validator.md
│   ├── ag-10-quality-auditor.md
│   ├── appscript-specialist.md
│   ├── db-specialist.md
│   ├── design-specialist.md
│   ├── developer-tester.md
│   ├── feature-generator.md
│   ├── n8n-specialist.md
│   ├── orchestrator.md
│   ├── qa-validation.md
│   ├── quality-auditor.md
│   └── uiux-designer.md
├── agent-teams/           ← Agent Teams nativo (Claude Code)
│   ├── README.md
│   ├── templates/
│   ├── prompts/
│   └── hooks/
├── architecture/          ← Patrones por stack
│   ├── flutter/
│   ├── react/
│   ├── python/
│   ├── google-apps-script/
│   └── laravel/
├── design/                ← Integracion Stitch MCP + VEG
│   └── stitch/
├── doc/
│   ├── guides/            ← Guías; engine/ tiene el inventario, la topología y las versiones (UC-15804)
│   ├── templates/         ← VEG templates y arquetipos
│   │   ├── veg-template.md
│   │   └── veg-archetypes.md
│   └── research/          ← Investigacion de tooling VEG
├── infra/                 ← Patrones por servicio
│   ├── supabase/
│   ├── neon/
│   ├── stripe/
│   ├── firebase/
│   └── n8n/
├── templates/             ← Templates para nuevos proyectos
│   ├── CLAUDE.md.template ← ≤200 líneas; zonas @specbox:claude-md que upgrade_project actualiza (UC-12209, doc/guides/claude-md.md)
│   ├── settings.json.template
│   ├── team-config.json.template
│   └── quality-baseline.json.template
├── .quality/              ← Telemetria y evidencia (v3.1)
├── rules/                 ← Reglas globales
│   └── GLOBAL_RULES.md
├── server/                ← MCP server unificado
│   ├── server.py          ← FastMCP (JSON-RPC + minimal /health)
│   ├── spec_backend.py    ← SpecBackend ABC + DTOs (backend-agnostic)
│   ├── backends/          ← Backend implementations
│   │   ├── trello_backend.py   ← TrelloBackend (wraps TrelloClient)
│   │   ├── plane_backend.py    ← PlaneBackend (Plane CE self-hosted)
│   │   ├── plane_client.py     ← Async httpx client for Plane API v1
│   │   ├── freeform_backend.py ← FreeformBackend (local JSON + Markdown)
│   │   ├── native_backend.py   ← NativeBackend (Postgres gestionado, tenant por project_id)
│   │   └── dual_backend.py     ← DualBackendWrapper (espejo Native best-effort sobre otro primario)
│   ├── audit/             ← Quality Audit ISO/IEC 25010 (v5.22)
│   │   ├── schema.py           ← QualityReport + Finding + schema v1.0
│   │   ├── scoring.py          ← 0-100 normalization, semáforos, 60/40 mix
│   │   ├── tool_runner.py      ← Subprocess wrapper (timeout + graceful)
│   │   ├── tool_check.py       ← Lazy audit-tool availability check
│   │   ├── signals.py          ← SpecBox MCP signals (AC, evidence, healing, board)
│   │   ├── orchestrator.py     ← Fan-out 8 analyzers → QualityReport
│   │   ├── persistence.py      ← Evidence under evidence/audits/ + project_meta
│   │   ├── analyzers/          ← 8 SQuaRE analyzers (one per characteristic)
│   │   └── reporters/          ← JSON + ReportLab PDF (NumberedCanvas + embed.build brand)
│   ├── tools/             ← tool modules
│   │   ├── engine.py      ← version, status, stacks
│   │   ├── plans.py
│   │   ├── quality.py
│   │   ├── skills.py
│   │   ├── features.py
│   │   ├── telemetry.py
│   │   ├── hooks.py
│   │   ├── onboarding.py
│   │   ├── state.py
│   │   ├── spec_driven.py ← backend-agnostic via SpecBackend
│   │   ├── spec_mutations.py
│   │   ├── milestone_management.py
│   │   ├── board_operations.py
│   │   ├── acceptance_automation.py
│   │   ├── _mutation_helpers.py
│   │   ├── migration.py   ← Trello ↔ Plane migration
│   │   ├── stitch.py      ← Stitch MCP proxy
│   │   ├── acceptance.py
│   │   ├── benchmark.py
│   │   ├── hints.py
│   │   ├── skill_registry.py
│   │   ├── sync.py        ← Spec-Code Sync (get/write implementation status)
│   │   ├── coordination.py ← Native: whoami, reserve_uc, release_uc, register_native_branch
│   │   └── audit.py       ← submit_quality_audit + helpers
│   ├── stitch_client.py
│   ├── trello_client.py
│   ├── board_helpers.py
│   ├── models.py
│   ├── pdf_generator.py
│   ├── auth_gateway.py    ← Per-session credentials (multi-backend)
│   └── resources/         ← MCP Resources
├── tests/                 ← Tests unificados
├── Dockerfile             ← Single-stage Python (v6.1.0)
├── docker-compose.yml
├── pyproject.toml         ← name = "specbox-engine"
└── docs/                  ← Documentacion del sistema
    ├── getting-started.md
    ├── commands.md
    ├── agent-teams.md
    └── architecture.md
```

## Para contribuir

1. Las Skills en `.claude/skills/` son los archivos activos del sistema (invocados via slash commands `/prd`, `/plan`, etc.)
2. Los `.claude/skills/*` globales (`~/.claude/skills/*`) son **symlinks** al repo tras `./install.sh` — los cambios en el repo se reflejan en global automáticamente, NO hace falta reinstalar tras editar un SKILL.md
3. Al crear o modificar un skill, respetar el modelo de frontmatter (ver sección "Skill Frontmatter Model" abajo)
4. Versionar cambios en ENGINE_VERSION.yaml

## Skill Frontmatter Model

El campo `context:` del frontmatter de un SKILL.md determina cómo el harness de Claude Code ejecuta el skill. Elegir mal la combinación rompe el skill de formas sutiles.

| Combinación | Ejecución | Cuándo usarla |
|-------------|-----------|---------------|
| `context: direct` | Sesión principal, herramientas completas (Read, Write, Edit, Bash, MCPs). Contamina el contexto de la sesión. | Skills **operativos** que escriben artefactos al filesystem, llaman MCPs de escritura, crean PRs, adjuntan evidencia. Ejemplos: `prd`, `plan`, `visual-setup`, `implement`, `feedback`, `release`, `compliance`. |
| `context: fork` + `agent: Explore` | Delega al sub-agente nativo Explore, read-only por diseño. Aísla el contexto de la sesión principal. | Skills **read-only** que analizan código y devuelven un informe. Ejemplos: `explore`, `adapt-ui`, `check-designs`, `optimize-agents` (modo audit). |
| `context: fork` **sin** `agent:` | **ROTO.** El harness no sabe a quién delegar — el sub-agente recibe el SKILL.md como contexto descriptivo, no como instrucción, y responde "no se me ha pedido nada". | Nunca. |
| `context: fork` + `agent: Plan` | Funciona pero fuerza modo read-only (el sub-agente nativo Plan es un arquitecto read-only). El skill puede llamar MCPs externos pero **no puede escribir al filesystem local**. | Nunca para skills de SpecBox — causa bugs silenciosos tipo "el plan se adjunta a Trello pero no se escribe `doc/plans/*.md`". |

**Regla simple**: si el skill escribe archivos o crea artefactos locales → `direct`. Si el skill solo lee y reporta → `fork` + `agent: Explore`.

**Test rápido** para confirmar que un skill funciona: ejecutar su slash command en una sesión nueva (los cambios en SKILL.md no afectan sesiones ya abiertas). Si el skill responde "espero tu solicitud" o falla con error de escritura, el frontmatter está mal.

## Available Skills

Skills are auto-discoverable. Claude will use them when relevant. You can also invoke them explicitly.

| Skill | Trigger phrases | Mode | Tools | Notes |
|-------|----------------|------|-------|-------|
| /prd | "create PRD", "new feature", "write requirements" | direct | Full | Definition Quality Gate (Paso 2.5) valida AC-XX |
| /visual-setup | "visual setup", "configure brand", "design system", "brand kit" | direct | Full | v5.14 — Brand Kit + Stitch DS + VEG + Multi-FF |
| /plan | "plan feature", "technical plan", "analyze for implementation" | direct | Full | VEG generation (Paso 2.5b); edge-case pass per UC in the same session, seven classes from `reference/casos-limite.md`, the person accepts or rejects each one (Paso 4.8, UC-14901) |
| /bloque | "bloque", "prepara el bloque", "aprobar la épica entera", "un solo sí", "estado del bloque", "approve a whole epic" | direct | Full | US-178 — prepara en una sola página (`doc/bloques/<bloque>/pagina.md`) los casos de una épica o de una lista, con el PRD y los planes que falten hechos antes; con un solo sí de la persona en el chat, `approve_criteria(block=…)` aprueba los criterios de todos y el bloque, o nada. `specbox bloque pagina`, `aprobado` y `estado` hacen la página, pasan el sí a los planes y dicen cómo va cada caso. Sin subagentes; necesita un tablero native. Guía: `doc/guides/bloques.md` |
| /implement | "implement plan", "execute plan", "autopilot" | direct | Full | A core under 500 lines with the step order and the `reference/` file read at each step (UC-15802; `reference/correspondencia.md` maps every 6.58.2 step); the contract and tests of each criterion before the code, sealed on the server and compared again when the UC goes to review (`.claude/hooks/lib/examen.mjs`, US-173); phase briefs with files, functions and lines (`scripts/encargo-fase.mjs`); self-healing, Spec-Code Sync and sequential merge |
| /adapt-ui | "scan UI", "map components", "detect widgets" | fork:Explore | Read-only | |
| /optimize-agents | "audit agents", "optimize system", "agent score" | fork:Explore | Read-only | |
| /quality-gate | "check quality", "run gates", "coverage check" | direct | Lint+Read | |
| /explore | "analyze codebase", "explore code", "understand architecture" | fork:Explore | Read-only | |
| /feedback | "report feedback", "found a bug", "this doesn't work" | direct | Full | AG-10 + GitHub issue + invalida acceptance |
| /fix | "fix", "arregla este bug", "quick fix", or /manual-test with a board | direct | Full | US-127 — a small bug without PRD or plan: a test that reproduces it and fails first, a UC with one approved criterion (in the given story or «Arreglos sin PRD»), branch `fix/UC-XXXX-<slug>`, receipt, a person's acceptance in the panel outside «agresivo» (no evaluator since 6.53.0, UC-14903) and `complete_uc`; untracked files that were not added do not count; stops and proposes /prd over 5 files (tests aside), an API contract or a data migration (`scripts/scope.mjs`, the impact-radius rule), and /feedback when no test can reproduce the bug; without a board it says it needs one |
| /check-designs | "check designs", "design compliance", "verify designs" | fork:Explore | Read-only | Retroactive Stitch compliance scan |
| /design-review | "design review", "brief de pantalla", "dirección visual", "verifica la pantalla", "anti AI slop" | direct | Full | US-90/US-91 — brief y dirección por pantalla (sin brief no hay diseño); `verify`: reglas deterministas a 1440, 1024, 768, 390 y 320 px y con zoom al 200 % (web, UC-13401) o a 390 y 820 con pruebas de widgets (Flutter), y, desde 6.53.0 (UC-14903), veredicto solo con lo medido (`verdict.mjs --solo-medidas`), sin revisor aislado. En la web (US-134 y US-141, 6.52.0): datos de peor caso (textos al doble, listas por tres), accesibilidad con el axe-core del proyecto (punto fijo F-21), la pantalla tras cada interacción del brief (puntos I-NN) y las marcas de «Lo que se rehúsa» contadas por pantalla (`scripts/tells.mjs`, aviso de plantilla con 3 o más; lo que pide el brief o el sistema no cuenta); la lista `reference/defaults.md` lleva versión, fecha y fuente por entrada. US-130/US-133 (historia): el revisor aislado se midió con el conjunto dorado (`scripts/design-golden/`) y su tercera medición (falsas alarmas 9/12) no cumplió la regla de `reference/verify.md` §5; se retiró en 6.53.0. El veredicto sigue en aviso por defecto; en «block», `design-review-gate` solo para con un «Block» medido |
| /acceptance-check | "check acceptance", "validate AC", "acceptance gate" | direct | Full | v5.0 — Standalone BDD acceptance without /implement |
| /quickstart | "quickstart", "tutorial", "getting started" | direct | Full | v5.0 — Interactive onboarding tutorial (< 5 min) |
| /release | "release", "bump version", "sube version", "prepara release" | direct | Full | v5.8 — Audit residuals + update version/changelog/docs + push |
| /compliance | "check compliance", "audit specbox", "specbox audit", "is specbox up to date" | direct | Bash+Read | v5.18 — Compliance audit + version alignment + auto-fix |
| /audit | "audit project", "quality audit", "ISO 25010", "SQuaRE audit" | direct | Full | v5.22 — Quality Audit ISO/IEC 25010 on-demand (AG-11, 8 analyzers, PDF+JSON) |
| /stripe-connect | "stripe connect", "marketplace billing", "integrar pagos marketplace" | direct | Full | v5.25 — Marketplace Connect (Express + Direct charges + subscriptions embedded) + Supabase + React/Flutter |
| /stripe-standard | "stripe standard", "stripe sin connect", "subscriptions saas", "billing saas", "monta pagos saas" | direct | Full | v5.27 — Stripe Standard (no Connect) + 4 modalidades (single/tiered/metered/one_shot) + Supabase + React/Flutter |
| /stripe-switch-account | "switch stripe account", "rotar cuenta stripe", "cambiar cuenta stripe" | direct | Full | v5.27 — Stripe credentials rotation (alias store + switch_stripe_account tool, both Standard and Connect modes, dry-run + automatic rollback) |
| /actualizar | "actualizar", "actualiza SpecBox", "pon SpecBox al día", "update SpecBox" | direct | Bash (npx)+AskUserQuestion | US-160 — runs `npx -y specbox@latest actualizar --comprobar` (text to show, `--json` to decide), asks only when there are retouched hooks, agents or sensors (keep mine, overwrite all, choose) or files no longer published, then runs `specbox actualizar` with `--satelites`, `--todos`, `--rama` and `--overwrite` and shows its summary as it comes; without npx it says what is missing, with its link |
| /stitch-loop | "conectar Loop", "conecta el repo a Loop", "Loop de Stitch", "trae las mejoras de Loop", "descarta esta mejora", "connect Stitch Loop" | direct | Bash (node)+Write+AskUserQuestion+MCP (tablero) | US-169 — `conectar`: asks first, then `scripts/loop.mjs` leaves the repo of `origin` in its own Stitch workspace (`stitch.loop.workspaces["owner/repo"]`) and creates the first loop from the template the person picks, always with `CREATE_SUGGESTIONS` (Loop only proposes); without access to Loop it says so (exit 4) and changes nothing. `traer`: `loop.mjs mejoras` compares the active insights of every connected repo with the «Mejoras de Loop» stories (`stitch_insight` in `get_us`), and after asking creates the new ones as UCs in backlog with one `import_spec`, each with its satellite. `descartar UC-XXXX`: dismisses the insight in Stitch and only then archives the UC |
| /handoff | "handoff", "save state", "guarda contexto", "voy a hacer compactación" | direct | Read+Bash+Write | v5.30 — Persiste estado fino a `.quality/handoff.md` + Engram structured. **Llamar ANTES de proponer compactación**. |
| /switch-backend | "switch backend", "cambiar backend", "migrar de FreeForm a Trello/Plane/Native", "mover el tracking a" | direct | Full | v5.35 — Cambio guiado de backend N×N entre los 4 (FreeForm/Trello/Plane/Native). Preview obligatorio + confirmación literal + switch transaccional (3 lugares con rollback) + regenerate_evidence opt-in. Migración aditiva, no destruye origen. |
| /discovery | "discovery", "framing", "antes de PRD", "definir ICP", "definir JTBD" | direct | Full | v6.0 — Product Discovery ligero antes de /prd: ICP + JTBD + gate → `doc/discovery/<feature>/icp_jtbd.md` |
| /manual-test | "manual test", "pruebas manuales", "test plan", "testear la app" | direct | Full | Pruebas manuales sistemáticas con resolución de bugs en vivo y evidencia para stakeholders |
| /queue-review | "queue review", "revisar cola", "resolver pendientes" | direct | Full | v5.29 — Revisa y resuelve `doc/app/decisions_queue.md` (decisiones aplazadas por el autopilot) |
| /app-init | "app init", inicializar documentos canónicos | direct | Full | v5.29 — Crea o refresca `doc/app/app_prd.md` y `app_spec.md`, la fuente que consultan /prd, /plan y /visual-setup |
| /app-sync | "app sync", "sync app docs" | direct | Full | v5.29 — `--check`, `--repair`, `--review` y `--rebuild-from-tracking` de los documentos canónicos |

**Cada skill cabe en su contexto (UC-15803).** Las que pasaban de 500 líneas (feedback, optimize-agents, plan, prd,
release, stripe-connect, stripe-standard y visual-setup) son ahora un núcleo con el orden de los pasos y la referencia
que se lee en cada uno, con el resto movido tal cual a `reference/`. `tests/skills/tamano-skills.test.mjs` comprueba
cada skill de `.claude/skills`: menos de 500 líneas, su `description:` y, con `when_to_use`, no más de los 1.536
caracteres que deja el listado del modelo. `scripts/listado-skills.mjs` lee el listado de una sesión (adjunto
`skill_listing` de su registro) y cuenta las skills de SpecBox que llegan con su descripción. /implement no está en
ese listado a propósito (`disable-model-invocation`).

## Hooks

Automatic enforcement — no need to remember running these manually:

> **How to register, condition and test a hook:** [doc/guides/hooks.md](../../../doc/guides/hooks.md). An `if`
> is a permission rule (`Bash(*git commit*)`, `Write(src/**)`), never a regex. Every registered hook
> blocks with exit 2 + stderr or leaves a note through `additionalContext` (US-93 · UC-9301/9302;
> `tests/hooks/hook-channels.test.mjs`): before that, the conditioned hooks never ran and the BLOCKING
> ones exited 1, which does not block. History: [doc/research/hooks-que-no-saltaban/](../../../doc/research/hooks-que-no-saltaban/README.md).
> Since 6.53.0 (UC-14805) every command is `node "$CLAUDE_PROJECT_DIR/.claude/hooks/<hook>.mjs"`, so a
> hook is found whatever folder the session is in, and the hooks keep their state in the project folder
> (`lib/project-root.mjs`; a nested satellite keeps its own). `specbox hooks update` rewrites old relative
> paths in place and drops the `implement-*` scripts registered as hooks; `--global` removes SpecBox
> registrations from `~/.claude/settings.json`, which `install.sh` and the extension no longer write.

| Hook | Event | Behavior |
|------|-------|----------|
| **quality-first-guard** | PreToolUse (Write/Edit) | **BLOCKING** (exit 2): editing an existing file the agent has not read in the session (whole path compared; a file the agent creates counts as known). US-93 · UC-9302: it never acted before (wrong input, exit 1). It reads the session's record and the old shared one (UC-15806). |
| **read-tracker** | PostToolUse (Read) | Silent: records which files the agent reads, one file per session, `.quality/read_tracker/<session>.jsonl` (`lib/lecturas.mjs`; in a satellite, in the orchestrator's folder, so a file read from one folder and written from the other counts; kept out of git by `.quality/.gitignore`; files over 24 h old are pruned). Without a session it writes the old shared `.quality/read_tracker.jsonl`. Used by quality-first-guard. UC-15806 (K-08). |
| **spec-guard** | PostToolUse (Write/Edit on src/ or lib/) | Runs after the write, so it cannot undo it. Code written on main or master → exit 2, the agent must move it to a UC branch; code with no active UC → note to the agent (additionalContext); a native reservation that is no longer yours (released, or held by someone else, who is named) → exit 2. The reservation is checked with the read-only tool `get_uc_reservation` and the device identity (3 s, confirmed answers cached 60 s); offline it trusts the reservation in the marker and says so in a note at most every 10 minutes (UC-12217). The marker is written with the remote MCP too, by uc-state-marker (UC-12216). In a satellite the no-UC note says there is none in this folder (UC-15806). |
| branch-guard | Not wired | Superseded: `spec-guard` already blocks writing code on main/master. The file stays for projects that wired it by hand. |
| **commit-spec-guard** | PreToolUse (git commit) | **BLOCKING** (exit 2, before the commit): commits on main/master of a spec-driven project, by the EP-20 measure `commit_on_main` (UC-12215): a project recognized by its usual configuration (first-level keys or `.claude/project-config.json`) keeps the block; one recognized only by the `specbox` block of settings.local.json takes the board's mode, «warn» (note, the commit goes ahead) unless a person changed it; a mode set with `set_enforcement_mode` wins in both. spec-guard applies the same rule to code written on main. No active UC, no checkpoint or more than 15 files → note. Checks the repo the command acts on. In a satellite the no-UC note says there is none *in this folder* and to call `start_uc` from there if the UC is the satellite's; the checkpoint is also looked for in the orchestrator, and its note goes out once per UC and session, shared with checkpoint-freshness-guard (UC-15806). |
| **impact-radius-guard** | PreToolUse (git commit) | The EP-20 measure `impact_radius` (UC-12606), «warn» by default: classifies the commit by its files (`lib/impact-radius.mjs`): API contract (openapi, swagger, `.proto`, `schema*.graphql`, `.graphqls`, `specbox.impact.api_globs`, and in the files of `specbox.impact.signature_globs` a change in the parameters of a public function — module level, class methods and the tools nested in `register_*()`, keyed by their container, not by order; not a helper nested in another function, its body, its docstring or a trailing comma; `register_*` and `*_impl` do not count, `signature_ignore` adds names; the engine declares `server/tools/*.py`), data migration (`migrations/`, `alembic/versions/`, `db/migrate/`, `.sql`, `schema.prisma`, `migration_globs`; never documentation, nor seeds or test fixtures outside a migrations folder), dependencies or internal. The files come from the index, the `git add`/`git rm` of the same command, `-a`, `-i` and `git commit <path>` (paths that resolve nothing fall back to the index), with deletions, without renames and with their real names; a command that only mentions the commit (`echo 'git commit'`, `git commit-tree`) is not one; the command is split respecting quotes, `$(…)` and heredocs, and short option groups (`-am`, `-qm`) are read letter by letter; git runs without a shell; the globs come from the settings of the remote's default branch (`origin/HEAD`, else main or master), so a branch cannot loosen its own measure. Every class that needs approval goes in its message with its files, and in `.quality/logs/impact-radius.jsonl`. In «block», a contract or migration commit stops (exit 2) until a person approves it, at any autopilot level: the approval is `skip_enforcement(measure="impact_radius", uc_id, reason)` from the main session (a subagent gets `SUBAGENT_CANNOT_APPROVE`, a call without the Claude Code context `PERSON_REQUIRED`), also in advance in the /implement triage. The hook spends it on that attempt with the commit and the sha256 of the deciding content (native: `use_enforcement_skip`; FreeForm: `doc/tracking/policy.json`): the board keeps it, so a retry of the same commit reuses it and other content or another commit needs another; in native nothing local can invent one (in FreeForm `policy.json` is local, like the rest of that board). The first commit of a repository counts as the null commit. The block goes to the board. Internal or dependencies never ask, and since UC-15806 they leave no note either. |
| **pre-commit-lint** | PreToolUse (git commit) | **BLOCKING** (exit 2, before the commit): the project's linter (ruff, eslint, dart analyze, and Pint for PHP since UC-15304, with `php` or `SPECBOX_PHP` and without the files `pint.json` excludes, because Pint does not apply its own exclusions to a path it is given) fails on the files of the commit, including a `git add` in the same command and `commit -a`. No linter → silent. GGA (AI review) is no longer run here. |
| **e2e-gate** | PreToolUse (git commit) | **BLOCKING** (exit 2, before the commit): acceptance evidence in the commit without a valid results.json, HTML Evidence Report or referenced files; the UC's contract with its tests, committed before the code, is not evidence and passes (UC-12929). Uses `validate-results-json.js`. It also applies the EP-20 measure `contract_first` (UC-12801, «warn» by default) to the active UC: acceptance tests or evidence without the UC's complete contract, or tests that do not cite a pre and a post of their criterion, are noted in «warn» and stopped in «block» (recorded on the board); /fix UCs and, in «block», UCs older than the rule only get the note. |
| **contract-first-guard** | PreToolUse (Write/Edit) | The EP-20 measure `contract_first` (UC-12801, «warn» by default): before writing in an acceptance folder (`tests/acceptance/`, `test/acceptance/`, `e2e/acceptance/`, `.maestro/`) with an active UC, it checks the UC's contract (`.quality/evidence/<feature>/acceptance/contract.json`: pre, post and undefined for each criterion of the marker, the rules of `check_acceptance_contract`, `lib/contract-first.mjs`). Missing or incomplete: a note in «warn»; in «block» the write stops (exit 2) with what is missing and how to go on, and the block and its correction go to the board. /fix UCs (marked without PRD) are not measured; in «block» a UC older than the rule only gets the note; off, without a board or an active UC it says nothing. A project with its acceptance tests elsewhere is covered only by e2e-gate. Since UC-14901, before writing code (not tests, documentation or state) it also checks the edge cases the person accepted in the plan (`edge_cases.accepted` of the feature's `plan_contract.json`, Paso 0.4d of /implement): each one's scenario file has to exist and contain its name; same measure and modes. Since US-173 (UC-17301) it checks the criteria there too: each one checked with an automated test (`ac_verification` in the marker, written by `uc-state-marker`; undeclared counts as automated) needs a test of the UC — a test file with the UC id in its name or folder — that cites one of its postconditions (`AC-01.post1`); the manual, review and measurement ones never stop the write and are listed as «sin prueba automática». Test and CI configuration (`lib/examen-patrones.mjs`) is not code. A UC started with older hooks (no `ac_verification`) is checked as before. If git does not answer, it neither stops nor warns about the criteria. With nothing missing it exits before reading the policy (read once per session when there are criteria without an automated test, to list them). In «warn» each note goes out once per UC, session and list, in five lines at most (UC-15806, `lib/aviso-una-vez.mjs`). |
| **no-bypass-guard** | PreToolUse (`--no-verify`, push `--force`/`-f`/`+ref`, `reset --hard`) | **BLOCKING** (exit 2): the command does not run and the agent gets the reason. `--force-with-lease` and `--force-if-includes` pass. |
| **design-gate** | PostToolUse (any Write/Edit; the hook filters UI pages) | Warns the agent in the same session (exit 2, stderr) when a UI page is written and its feature has no design HTML in doc/design/{feature}/; the write already happened, the warning says what to do (`/design-review`, `/plan` chain). With a design, a missing traceability comment gets a note (additionalContext). US-91 · UC-9103 |
| on-session-end | Stop | Logs session telemetry to .quality/logs/ + persists summary to Engram |
| implement-checkpoint | Manual (called by /implement) | Saves phase progress for resume |
| implement-healing | Manual (called by /implement) | Logs self-healing events to evidence |
| post-implement-validate | Manual | Checks baseline regression after implementation (run by hand; no skill calls it today) |
| **healing-budget-guard** | PreToolUse (Write/Edit) | **BLOCKING** (exit 2): counts healing.jsonl entries per feature and blocks at 8 attempts (HARD limit). |
| **pipeline-phase-guard** | PreToolUse (Write/Edit) | **BLOCKING** (exit 2): reads pipeline_state.json and blocks code of a phase whose prerequisites are not done (e.g., feature code before design-to-code). Tests wait for no phase: a test path is checked first and always allowed, so the tests of the criteria can be written before the code (UC-15806). The phase comes from the path inside the project: a project folder named `shop_api/`, or below `data/`, changes nothing, and `.quality/` belongs to no phase (UC-12931). |
| **stripe-safety-guard** | PreToolUse (Write/Edit on billing paths) | **BLOCKING**: scans `src/billing/`, `lib/billing/`, `supabase/functions/stripe-*`. Blocks 5 anti-patterns: sk_live_* hardcoded, webhook sin firma, webhook sin idempotencia (`stripe_processed_events`), `redirectToCheckout`/`ui_mode:hosted`, Payment Links. Escape hatches: `// stripe-safety-guard:ignore` / `:disable-file`. v5.25 — scaffoldeado por `/stripe-connect`. |
| checkpoint-freshness-guard | PostToolUse (git commit) | Note to the agent: checkpoint stale (>30min) or missing during active UC implementation. Only after a `git commit`, looking in the commit's folder and the orchestrator's, once per UC and session (shared with commit-spec-guard, `lib/aviso-una-vez.mjs`). UC-15806. |
| uc-lifecycle-guard | PostToolUse (gh pr create) | Note to the agent: opening the PR of the active UC's branch (`feature/`, or `fix/` from /fix) with criteria not marked as passed (it names them) or with the UC out of review. Reads `.quality/evidence/<feature>/ac_marked.json` and `uc_moved_to_review.json`, written by uc-state-marker (UC-12206); before, nobody wrote them and the note came on every push. Until 6.58 it warned on every `git push`, and the first push of a branch comes before the receipts; it now warns when the PR opens, in the folder of the last `cd` (UC-15806, K-14). |
| **session-start** | SessionStart | Non-blocking: injects `.quality/handoff.md` (if fresh; a stale one is a single line pointing to it, UC-15806), active UC + checkpoint, and auto zones from `app_spec.md` as `additionalContext` for the new session. Capped at 14k chars. v5.30. On native boards it first asks the board, in 2.5 s at most, for two things, one line each and marked as data: the deferred decisions a person resolved from the panel, the app or another session (`take_resolved_decisions`, with its `session_id`: those of an open UC that another live session has are left to it) and the UCs a person accepted or returned and are not closed yet (`list_panel_answers`, five at most, of the last 14 days; in a satellite, only its own; not the ones an open session of the same folder is waiting for). `SPECBOX_DECISIONS=off` turns both off. US-99 · UC-9902, UC-17702. |
| **session-heartbeat** | SessionStart, PostToolUse (Bash/Write/Edit/mcp), Notification, UserPromptSubmit, SessionEnd | Non-blocking, silent: sends the session heartbeat (project, UC, pipeline phase, waiting for a permission or a decision and, since UC-17703, why: the reason, its UC and the sentence for the person) to the board with `report_session_heartbeat`, in a background process with a 3 s cap, at start, on any change and at most every 2 minutes; `SessionEnd` closes it. A heartbeat that starts or ends a wait with a reason is repeated for up to 4 minutes if the board does not answer, and one that a newer heartbeat replaced is not sent. The state is one file per session, `.quality/heartbeat/<session>.json` (the folder ignores itself in git), always in the folder the session was opened in (`CLAUDE_PROJECT_DIR`): a wait that starts in a satellite ends when the person answers from the orchestrator. Failures go to `.quality/logs/heartbeat.log` at most once a minute. Native boards only; `SPECBOX_HEARTBEAT=off` turns it off. US-99 · UC-9901. |
| **stop-reason-guard** | Stop, PreToolUse and PostToolUse (AskUserQuestion) | Two jobs. **Why the session stopped** (UC-17703): with the same heartbeat, state and switches as session-heartbeat (`lib/heartbeat-send.mjs`), on Stop it reads `Te espero: <motivo> · UC-XXXX · <lo que necesito>` from the last five lines of the final message (six reasons, `lib/parada.mjs`; accents, capitals and bold do not matter): the wait carries the reason, the UC of the line (else the active one) and the sentence, 200 characters at most. Without that line, a wait with a reason that nothing has ended stays as it was; otherwise the session that has the active UC (`session_id` in `.quality/active_uc.json`), with nothing left running in the background, is reported as stopped without a reason, and any other session reports nothing. A question with options waits until it is answered; neither a question nor a permission outlives the turn. A Claude Code that does not send the final message reports nothing on Stop. **Stopping only with a reason** (UC-17701, measure `stop_reason`, «warn» by default): on Stop, a session with work the person launched (`lib/parada-estado.mjs`, one file per session in `.quality/parada/`), not asked to stop, with nothing in the background but dev servers, on a native board and in autopilot «equilibrado» or «agresivo», needs one of the six reasons. In «block» it goes on (exit 2): the notice names the UC in progress, the next approved one of what was launched, or who already accepted or approved what it was waiting for, and how to stop properly; at most two notices in a row with nothing done in between, and twenty per UC. In «warn» the turn ends and the event is recorded; in «off», nothing. Three seconds for everything, and a board that does not answer never holds the turn. A return the session had not seen and the changed decisions of its UCs also reach it here, once, in «warn» too (UC-17702). The rule is in `lib/parada-regla.mjs`. US-177. |
| **stop-wait** | Stop (background: `asyncRewake`, 24 h) | What the person answers in the panel reaches the session that waits (UC-17702). Claude Code starts it together with stop-reason-guard and does not wait for it. If the session stays waiting with one of the six reasons, it asks the board (`list_panel_answers`; every 20 s for the first five minutes, then every 45 s) without any model call, and exits 2 with the first answer the session did not know: its UC accepted (who and when), returned (with the comment), its criteria approved or a deferred decision changed (taken with `take_resolved_decisions`, so it is told once). It ends in silence when the person writes, when the session stops again, when the chat closes or dies, and after 24 hours; the board keeps the wait. It leaves at once without an open chat (`CLAUDE_CODE_ENTRYPOINT`: `cli`, `claude-vscode`, `orca` or `claude-desktop`), with Claude Code before 2.1.333 or unknown (it would hold the turn), without launched work, paused, or when the rule does not act. `SPECBOX_PANEL_WAIT_MS` and `SPECBOX_PANEL_WAIT_MAX_MS` are for the tests. The logic is in `lib/espera-panel.mjs`. |
| **pre-read-budget-guard** | PreToolUse (Read) | Note to the agent: estimates tokens for the file being read; notes when ≥ `specbox.context_budget.warn_pct` of the window (default 5% of 1M). v5.30. |
| **design-system-gate** | PreToolUse (mcp__SpecBox-MCP__move_uc → review/done, mcp__SpecBox-MCP__complete_uc, `gh pr create`) | **BLOCKING in autopilot** (exit 2): scans the UI files changed on the branch against the project's `design-system.tokens.json` — colours written directly, fonts outside the system, weights above the system maximum, gradients — and lists each with `file:line` and what to do. Warns outside autopilot; `specbox.design_gate.mode` overrides. US-49 · UC-4902. |
| **design-review-gate** | PreToolUse (mcp__SpecBox-MCP__move_uc → review/done, mcp__SpecBox-MCP__complete_uc, `gh pr create`) | Reads the verdict of each `doc/design/{feature}/{screen}.verify.md` changed on the branch. With `specbox.design_review.mode = "block"`, a «Block», or a review left «sin veredicto» (an essential point of the checklist not reviewed, UC-13302), stops the transition (exit 2) with the screens and their three priority problems; with `warn` (default) or `off` it passes and the verdict goes to the PR and the evidence. US-91 · UC-9102. |
| **ci-local-pr-guard** | PreToolUse (`gh pr create`) | **BLOCKING** (exit 2): reads what the standard local CI left for the working copy where the PR is opened (`lib/ci-local-state.mjs`: `CI_LOCAL_LOGS` or `${CI_LOCAL_BASE:-$TMPDIR/ci-local}/<repo folder>`) and stops the PR when the last run failed on the current commit (it names the blocks), is from another commit (it gives both and `bash scripts/ci-local.sh`), is still running, was interrupted, does not exist or ran only some blocks (`"completo": false`, library 1.3.0). Green and complete on the current commit passes silently in under 1 s (one git call, no network); a block in «aviso» does not stop it. A repo without the standard local CI passes; every verdict goes to `.quality/logs/ci-local-pr-guard.jsonl`. With a library older than 1.3.0 a green run passes with a note. It reads the repo of the command (`cd <satellite> && gh pr create`) and ignores a quoted mention (`lib/shell-segments.mjs`). Where it would stop the PR, a green receipt of the current commit in `.quality/recibos/` (`specbox recibo UC-XXX`, the whole CI in a clean copy) lets it pass and is logged as `recibo`: its signature must match the key that `~/.specbox/verificadores.json` keeps for that board, never the one in the receipt's own file (UC-17403). UC-14803. |
| **ci-rounds-guard** | PreToolUse (Bash, `if: Bash(*ci-local*)`, `Bash(*ci:local*)` and `Bash(*specbox* recibo *)`) | The EP-20 measure `ci_rounds` (UC-15704), «block» by default, also on existing boards. Without a command that launches the local CI (`bash scripts/ci-local.sh`, `./scripts/ci-local.sh`, `pnpm`/`npm run`/`yarn`/`bun run ci:local`; also behind `cd <satellite> &&`, `bash -c`, `time`, `nohup`, `env` or `timeout`; the repo is the script's or the package's, `lib/ci-rounds.mjs`) or without an active UC it exits at once. With both, before the launch it records in `.quality/ci_rondas/<uc>.jsonl` of the project root (kept out of git) the previous run of that repo, read from the standard local CI state (`lib/ci-local-state.mjs`): id (`inicio` of inicio.json), commit, green or red and the failed blocks. Only a complete run launched by the session with that UC active counts (one run per launch: not one from before the UC or run by hand); running or interrupted does not count, one cut by its time limit is red, a block in «aviso» is not red. A command without block names is a complete CI; with them it is partial, always starts and is not counted (`inicio.completo`; with a library older than 1.3.0, the command decides). After 3 complete reds of a repo since its last green, the next complete CI does not start (exit 2): the message shows the three (commit and failed blocks) and how to ask a person, `skip_enforcement(measure="ci_rounds", uc_id, reason)` from the main session (a subagent gets `SUBAGENT_CANNOT_APPROVE`); the hook spends it on that attempt with `use_enforcement_skip(measure, uc_id, head, fingerprint)` (HEAD of the repo, sha256 of the three ids; FreeForm: `doc/tracking/policy.json`), so repeating the same attempt reuses it and another red asks for another. Each repo keeps its own count inside the UC. `specbox recibo UC-XXX` is a complete CI too and adds to the same count, read from its own state folder (`<repo folder>-recibo`, with the project in `origen`); `recibo alta` and `recibo enviar` launch nothing (UC-17403). The policy is read only at 3 reds: «warn» is a note, «off» nothing. The block, each permission spent and the «warn» note go to the board (`record_enforcement_event`: blocked, passed, warned). uc-state-marker removes the count on `complete_uc`. |
| **migration-guard** | PreToolUse (Bash, `if: Bash(*psql*)`, `Bash(*supabase db push*)` and `Bash(*supabase migration up*)`; `mcp__.*[Ss]upabase.*__apply_migration`) | **BLOCKING** (exit 2), only in a project that declares its local environment in `.claude/entorno-local.json` (`ensayar` and `aplicar`, the commands, and `destinos`, the ssh aliases, hosts or refs of production; looked up in the session's project root and then in `CLAUDE_PROJECT_DIR`, so a session inside a nested satellite uses the orchestrator's). Blocks a command that takes a migration to production another way than the project's `aplicar` command, which demands the rehearsal receipt (US-165, UC-16503): in a part of the command (split by `;`, `&&`, `||`, `&` and new lines; a pipeline is one part; the quoted command of `ssh`, `bash -c`, `docker exec` and similar is judged too, with the outer destination, and so is what runs inside `$(…)` or backticks; `if`, `!`, `{`, `do` and the like before a command do not hide it) that names a declared destination and is not read-only (`default_transaction_read_only=on` in a `PGOPTIONS=` right before `psql` or in the `-e` of its `docker exec`; a mark before `ssh`, which does not forward it, or in a comment does not count), a `.sql` file sent to `psql` (`-f`, `--file`, `<`, `\i` inside `-c`, or an earlier pipeline stage such as `cat x.sql |`; a variable or a glob in those places counts too, as in `-f "$f"`, `< "$MIG"` or `cat 2099* |`), or a structure change by `-c` (CREATE, ALTER or DROP of an object, GRANT, REVOKE; string literals and comments do not count, a `DO $$ … $$` does); also `supabase db push` unless it targets the local database (`--local` or a local `--db-url`/`--remote`), `supabase migration up` with `--remote`, `--linked` or a remote URL, and `apply_migration` of a Supabase MCP. Data changes by `-c` and the text of a commit message, a PR body or an `echo` pass; a heredoc body is not read. The part that is the declared `aplicar` command passes (with variables, `bash` or `env` before it, from any folder; not with a `$(…)` inside); the other parts of the same command are still judged. The message says why, and how to rehearse and apply it with the project's two commands and the migration path; it never repeats the command (it could carry a password). Without the declaration it exits 0 with no text; with a broken one it notes it once per session (`lib/aviso-una-vez.mjs`) and does not block; on its own failure it does not block. Logic in `lib/migraciones-a-produccion.mjs`. |
| **freeform-path-guard** | PreToolUse (mcp__SpecBox-MCP__set_auth_token, mcp__SpecBox-MCP__onboard_project) | Auto-rewrites relative FreeForm `root_path` / `freeform_root_absolute` to an absolute path resolved against `git rev-parse --show-toplevel` via `hookSpecificOutput.updatedInput`. Covers the implicit-default case (`onboard_project` with no `backend_type` AND no `trello_board_name`). **BLOCKING** (exit 2) only when CWD is not a git repo and resolution is ambiguous. Logs every rewrite to `.quality/logs/freeform-path-rewrites.jsonl`. Defense in depth on top of the v5.29 server-side guard. v5.33. |
| **freeform-fragment** | PreToolUse + PostToolUse (mcp__SpecBox-MCP__*) | FreeForm with the remote MCP (`specbox.backend_type = "freeform"`): before a tool that takes `items_content`, sends only the part of `doc/tracking/items.json` it needs plus the highest US/UC/EP number of the board (`specbox-freeform-fragment/1`); afterwards merges what changed into `items.json` (field by field, under a lock) and hides `items_content` from the model. Never changes permissions; a failed merge exits 2 and keeps what was sent in `.quality/freeform-fragments/`. Runbook: `doc/runbooks/freeform-only-mode.md`. UC-11103 / UC-11102. |
| **uc-state-marker** | PostToolUse (mcp__SpecBox-MCP__*) | The active UC marker reaches the project with the remote MCP too: `start_uc` returns `active_uc_marker` (UC, story, board and, in native, the reservation) and the hook writes `.quality/active_uc.json`, which spec-guard, commit-spec-guard and uc-lifecycle-guard read; `complete_uc` and `release_uc` remove it when it is that UC's. It also keeps the UC's criteria ids in the marker and writes what uc-lifecycle-guard reads: `ac_marked.json` after `mark_ac_batch` (passed and failed, added up across batches) and `uc_moved_to_review.json` after `move_uc` to review (removed when the UC goes back to another state or starts again). `complete_uc` also removes that UC's count of complete local CI runs (`.quality/ci_rondas/<uc>.jsonl`, ci-rounds-guard), so a reopened UC starts from zero (UC-15704). The marker also keeps the session that has the UC (`session_id`, UC-17703), the only one stop-reason-guard reports as stopped without a reason: the one that started it, or the last one that changed it (`mark_ac`, `mark_ac_batch`, `move_uc`, `attach_evidence`, `register_native_branch`, `seal_exam`); reading the UC does not take it, and the file keeps its date. Silent, never blocks; an error answer writes nothing. UC-12216, UC-12206. |
| **app-docs-fragment** | PreToolUse + PostToolUse (mcp__SpecBox-MCP__*) | The «roadmap» zone of `doc/app/app_prd.md` follows the board (UC-12203): on `complete_uc`, `move_uc`, `add_uc`, `delete_uc` and `mark_ac_batch`, PreToolUse asks for the zone (`with_roadmap: true`) only when the repo that keeps the canon (the orchestrator in multirepo; the satellite keeps no copy) has `app_prd.md` and is on main/master; without that flag the server answers exactly as before, so clients without this hook pay no context (UC-12218). The server returns `app_docs_sync.roadmap_body` (one row per story with its state and UCs done/total, `server/app_docs/roadmap.py`) and PostToolUse writes it, so two branches never conflict on it. FreeForm: the hook does not ask; it waits for freeform-fragment to merge `items.json` and computes the same body (`lib/roadmap.mjs`, parity test). It hides the body from the model; a failed sync comes as `app_docs_sync.ok=false` with the reason and the UC keeps its change. Silent, never blocks. On `complete_uc`, `move_uc` and `add_uc` (server 6.47.0 or later) it also writes the behavior document `doc/spec/<feature>.md` with a section per story of the PRD, marks the PRD as superseded when all its stories have nothing pending and their sections are fresh, and takes its own mark off, on any branch, when a story has work again (`start_uc`, `import_spec` with new UCs or criteria, `add_uc`, `move_uc` out of done); only inside the canon repo and never through a symlink (UC-12605). |
| **prd-sync-guard** | PreToolUse (`gh pr merge`) | The EP-20 measure `spec_in_pr` (UC-12211), «warn» by default: before merging the active UC's PR it checks that the PR changes the PRD of its story (found with `lib/prd-locate.mjs`, the same order as the server; in a satellite, the orchestrator's PRD), that its description links an orchestrator PR that changes it, or that the UC is marked without PRD with a reason (`update_uc(no_prd_reason=...)`, carried in the marker). Otherwise it notes it; in «block» the merge stops and the message names the expected PRD and how to go on, and the block (and the next pass of that UC) is recorded on the board (`lib/enforcement-events.mjs`). A UC open and unchanged since the measure became «block» passes (`predates_rule` in the marker). Without `gh` or an answer it does not stop anything. |
| **merge-guard** | PreToolUse (`gh pr merge`) | Four measures, «warn» by default, on the active UC with the board's data (`doc/tracking/items.json` in FreeForm, `get_uc` with the device identity in native). `closing_evidence` (UC-12401): every criterion done with at least one receipt that passes (the rule of `complete_uc`, `lib/closing-evidence.mjs`). `human_acceptance` (UC-14903, replaces `independent_review` of UC-12402 since 6.53.0): outside «agresivo» (`specbox.autopilot.level`; a satellite that declares none works with its orchestrator's, `getAutopilotSettings` of `lib/config.mjs`, which design-system-gate and `lib/autopilot.mjs` also use, UC-12912), in native, a person accepted the UC in the panel (`lib/human-acceptance.mjs`, the rule of `server/review.py`); in «agresivo» and FreeForm nothing else is needed; an agent's verdict does not count; a person's later «returned» stops it. A stored `independent_review` mode is read as `human_acceptance`. Otherwise it notes what is missing; in «block» the merge stops and the block is recorded on the board. A UC open before a measure became «block» only gets a note. Without data or an answer it does not stop anything, except `sealed_exam` and `machine_receipt`. `machine_receipt` (UC-17404): in «block» the merge stops when a criterion a test checks is not signed by an authorized computer, when the last receipt of the PR's repository is red or missing, when after it something changed that is not documentation or evidence (`sin_recibo` in `lib/examen-patrones.mjs`; a file of the exam always counts), or when it cannot be checked; a criterion no machine checks waits for a person who accepts the UC, also in «agresivo». `sealed_exam` (UC-17303): the exam of the PR's head commit (`gh pr view`, not the folder's) against the seal of before the code (`lib/examen.mjs`, `check_exam`); if it changed, or the seal is late, repeated, expired or missing, in «block» the merge waits for a person who accepts the UC having seen the changes, also in «agresivo», and it also stops when the exam cannot be checked. What came from the base branch does not count; the PR of another repository where the UC has no seal is measured only if its branch names the UC and it carries more than documentation (the same for `machine_receipt`); a merge inside `$(…)`, backticks, `bash -c` or `eval` counts, and with several merges in one command it asks for one at a time (`lib/pr-de-la-fusion.mjs`); FreeForm, Trello and Plane only get a note. In native it opens the board in its MCP session before `get_uc` (`llamarTool({ tablero })`, `lib/mcp-client.mjs`): until 6.54.0 it did not, so it never had the UC's data on a native board (UC-14902, #444). After the measures, with its own 8 s cap and never blocking (UC-14902): when the merge closes the UC's story it applies the risk rule (`lib/riesgo-historia.mjs`) to the whole change of the story and notes a risk without its single review, a review reserved and not finished, a risky file that came in after the review, a change it could not check, or a «sin riesgo» not yet recorded. |
| **agent-identity** | PreToolUse (`start_uc`, `record_review_verdict`, `approve_criteria`, `skip_enforcement`, `record_story_risk`) | UC-12402, UC-12502 (and UC-14902 for `record_story_risk`, so that only the session that reserved a story's risk review can resume it): puts the Claude Code context of the hook input (`session_id`, and in a subagent `agent_id` and `agent_type`) in the call as `client_session_id`, `client_agent_id` and `client_agent_type`, replacing whatever the model sent. The yes to a whole block (`approve_criteria` with `block`, UC-17801) also says where the session was opened (`client_entrypoint`: `CLAUDE_CODE_ENTRYPOINT`, or `child:<value>` when a program launched this session: another `claude` is above it, or nobody is; such a session inherits that variable), because it only counts from a chat (`PERSON_REQUIRED`). The board keeps who implemented the UC and rejects a review verdict from that same context (`SAME_AGENT_VERDICT`), and an `impact_radius` approval from a subagent (`SUBAGENT_CANNOT_APPROVE`, UC-12606). In FreeForm with the remote MCP it steps aside: `freeform-fragment` owns those calls and adds the identity itself (one hook changes each call). |
| **uc-usage** | Stop, SubagentStop, PreToolUse (`complete_uc`) | Silent, never blocks (UC-12403): reads the session's transcript (and each subagent's, `<session>/subagents/agent-<id>.jsonl`) from its cursor in `.quality/uc_usage/`, adds up `message.usage` counting each response once and only since the active UC started, and sends the four token figures to that UC with `report_uc_usage` in a background process (table `uc_usage`, migration 0038). Only numbers and ids, never conversation text; the cursor moves only when the board accepts. An unknown transcript format sends nothing (the UC stays «estimado» in `get_project_kpis`). Native boards only; `SPECBOX_UC_USAGE=off` turns it off. |
| context-budget-guard | PreToolUse (Agent\|Task) | The EP-20 measure `context_budget` (UC-12210), «warn» by default: estimates the tokens of a subagent's prompt (budget 16000) and, over budget, notes it; in «block» the subagent is not launched and the message gives size, budget and how to reduce the context. The mode comes from `task_budget_mode` in `settings.local.json` (wins), then in `settings.json` unless it is the template's «warn», then from the board's policy; to make it block on a project: `set_enforcement_mode(measure="context_budget", mode="block")`. Every launch goes to `.quality/logs/context-budget.jsonl` (tokens, budget, mode, outcome); a block and the next launch of that UC within budget are recorded on the board (`record_enforcement_event`; FreeForm: `doc/tracking/enforcement_events.jsonl`). Claude Code launches subagents with «Agent» (older versions: «Task»); until UC-12208 the hook only listened to «Task» and never ran. v5.32 · UC-12208 · UC-12210. |
| file-ownership-guard | PreToolUse (Write/Edit) | Note to the agent by default when an /implement subagent writes outside the files its role owns (`.claude/skills/implement/file-ownership.md`, or the copy that travels with the hooks, `specbox hooks update`; the note of an agent without a map goes out once per agent and session, UC-15806); `ownership_mode: strict` blocks. v5.32. Also the EP-20 measure `orchestrator_code` (UC-15704), «warn» by default and never blocking («block» is read as «warn»): when the main session (no `agent_id`) writes code (by extension — `.py`, `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.php`, `.dart`, `.go`, `.rb`, `.java`, `.kt`, `.swift`, `.vue`, `.svelte`, `.rs` — in any folder, so Laravel's `app/`, `routes/` and `database/`, `server/` and the hooks count; not tests: folders `tests/`, `test/`, `spec/`, `e2e/`, `__tests__/` and files `*.test.*`, `*.spec.*`, `*_test.*`, `*Test.php`, `test_*.py`; not `doc/`, `docs/`, `.quality/` or `.claude/skills/`; `.md`, `.json`, `.yaml`, `.yml` and `.toml` are not code) with an active UC whose `.quality/evidence/<feature>/pipeline_state.json` is under 24 h old and has a phase in progress (`current_phase` not empty, «done» or «complete»), a note says the code of a phase is written by the phase agent (`subagent_type: "specbox-fase"`) and the write goes ahead; outside /implement, nothing. It goes to the board as `warned` at most once per UC (mark in `.quality/logs/orchestrator-code/`), without path or content. |
| **subagent-guard** | PreToolUse (any tool, matcher `.*`) | The EP-20 measure `subagent_budget` (UC-15703), «block» by default, also on existing boards: the life cap of each subagent. Without `agent_id` (the main session) it exits at once. Inside a subagent it counts one line per call in `.quality/subagentes/<agent_id>.jsonl` of the project root (one `appendFileSync`: parallel calls never overwrite each other) and, with the first of calls, minutes since it started (pauses over 10 min between two calls left out) or context (the last response of the subagent's own transcript, read from its last 256 KB): at 80 calls, 30 min or 120,000 tokens a note to wrap up; at 120, 45 min or 180,000 every tool is denied with «responde ya con tu resumen» (`permissionDecision: "deny"`, so it can answer in text); 10 calls after the summary request (or 130) `deny` + `continue: false` stops it and the main session goes on. Thresholds in `specbox.subagentes.tope`. A Write/Edit on `.quality/subagentes/` or a Bash command that deletes or rewrites it is denied, and the call still counts. «warn» turns the summary, the stop and that protection into notes; «off» does nothing. Each step change goes once to the board (`record_enforcement_event`, `warned` or `blocked`, details without text) and to `.quality/logs/subagentes.jsonl`. Also the EP-20 measure `subagent_commands` (UC-15702), «block» by default, on its own mode: before the cap, a Bash command of a subagent that launches the local CI (`ci-local.sh`, `ci:local`), mutation (`infection`, `stryker`, `mutmut`, `specbox mutar`), e2e (`playwright test`, `maestro test`, `patrol test`, `specbox e2e`), installs a mutator (`@stryker-mutator/*`, `infection/infection`, `mutmut` with npm, pnpm, yarn, bun, composer, pip, uv, poetry or pipx) or waits (`sleep` inside `while`/`until`, or of 10 s or more, units included) is denied with the reason and what to do (leave it to the main session's local CI and answer); «warn» is a note. `lib/subagent-commands.mjs` looks only at the program (by name, so paths with spaces or accents match) and its subcommand, after unwrapping `bash -c`, `docker compose exec`, `cd … &&`, `npx`, `php`, `composer exec`, `pnpm`/`npm run` and similar: `grep infection` or a commit message naming a tool does not count. `specbox.subagentes.ordenes` (`anadir`, `quitar`) changes the list. Each denied command goes to the board (details `agent_type`, `command_class`, never the command) and to `.quality/logs/subagentes.jsonl`. |
| **subagent-launch-guard** | PreToolUse (Agent\|Task) | The EP-20 measure `subagent_launch` (UC-15701), «block» by default, also on existing boards. Without an active UC (`.quality/active_uc.json` under 24 h old) it exits before reading the policy. With one: a subagent with no `subagent_type`, or one that normalized (lowercase, without spaces, «-» or «_») is `general-purpose`, `claude` (the catch-all with every tool) or `fork`, is not launched (exit 2): the message says phase work goes with `subagent_type: "specbox-fase"` and reading with a read-only one (Explore, Plan); if the project lacks `.claude/agents/specbox-fase.md` (project root or `CLAUDE_PROJECT_DIR`) it launches with a note to install it (`specbox hooks update`). A brief that asks to launch, run, pass or repeat the mutation, the local CI, the e2e or the acceptance tests, or that includes a `SPECBOX_INFECTION_…`, `SPECBOX_MUTAR_…` or `CI_LIMITE_…` variable, is not launched whatever the type (`lib/encargo-pruebas.mjs`, pure: without accents or case, code blocks and backticks count, Spanish or English, conjugated or with enclitics; a verb followed by its object in the same sentence; a negation before it in its clause, a describing verb («el CI local lo pasa la sesión principal»), a path or file name, or a «»-quote do not count). «warn» turns both into notes; «off» does nothing. Each block goes to the board (`record_enforcement_event`, details `agent_type`, never the brief). |
| subagent-start | SubagentStart | Never blocks (UC-15703, UC-15702): records when each subagent starts in `.quality/subagentes/<agent_id>.inicio` (once: resuming does not overwrite it), keeps the folder out of git and removes accounts older than 7 days; and gives every subagent, through `additionalContext`, the rule «probar es del CI local» (≤ 120 words): lint, build and tests of what it touches yes; local CI, mutation, e2e, acceptance, installing mutators and waiting in loops no, even if the brief says otherwise. |
| pre-prd-discovery-check | PreToolUse (Skill) | Off unless `specbox.discovery.gate_mode` in `.claude/settings.local.json` is `warn` or `block`: then `/prd` without a discovery for the feature gets a note or is blocked (exit 2); spec-driven invocations (`US-XX`, `UC-XXX`) pass. v6.0. |
| app-docs-sync-guard | PreToolUse (git commit) | Note to the agent when the canonical docs in `doc/app/` drift from their signatures in `.quality/app_docs_sync.lock`; with `specbox.app_docs_sync.block_on_drift` it blocks the commit (exit 2). v5.29/v6.0 · UC-9302. The note goes out once per session and drift (UC-15806). |
| test-hooks | — | Not a hook: smoke tests for the hooks (`node .claude/hooks/test-hooks.mjs`, run by CI `hooks.yml`). |

### Compliance Audit (v5.20.1)

The `/compliance` skill and `specbox-audit.mjs` script provide exhaustive SpecBox compliance auditing:

- **Local execution**: `node .quality/scripts/specbox-audit.mjs [path] [--json] [--fix] [--verbose]`
- **Skill invocation**: `/compliance` from Claude Code
- **Auto-fix**: `--fix` flag copies missing hooks, creates directories
- **6 audit categories**: Version Alignment, Hooks Installation, Settings Configuration, Quality Infrastructure, Skills Installation, Spec-Driven Compliance
- **Scoring**: Weighted score 0-100% with grades A+ through F
- **Evidence**: Saves `compliance-audit.json` in `.quality/evidence/`

### Quality First Enforcement (v5.15.0)

The `quality-first-guard.mjs` hook makes it **impossible** to modify an existing file without
reading it first. The `read-tracker.mjs` hook records every Read tool call in a record per session,
`.quality/read_tracker/<session>.jsonl` (in a satellite, in the orchestrator's folder); records over 24 hours old are
pruned. The old shared `.quality/read_tracker.jsonl` still counts (UC-15806).

This enforces the principle: **the LLM provides speed; SpecBox provides control and quality.**
Every time the agent writes without reading, it risks breaking existing code, duplicating
functionality, or introducing inconsistencies. The hook eliminates this antipattern mechanically.

Skipped files: generated (`.g.dart`, `.freezed.dart`), lock files, `.quality/` internals,
build artifacts. New files (that don't exist yet) are always allowed.

See `rules/GLOBAL_RULES.md` section "Quality First" for the complete quality contract.

### Pipeline Integrity (v5.7.0)

The `spec-guard.mjs` hook runs **after** every write to source code in a spec-driven project
(PostToolUse), so it warns and cannot undo the write. Without an active UC it leaves a note to the
agent; on main or master it returns a block (exit 2) and the agent moves the change to the UC
branch. With a native reservation that was released or taken by someone else it also returns a
block, after asking the board with `get_uc_reservation` (UC-12217). Code without a UC is caught for
good by the drift gate of the local CI (UC-12602). The marker file `.quality/active_uc.json` comes
from `start_uc()` (written by the server with a local MCP and by the uc-state-marker hook with the
remote one, UC-12216) and is cleared by `complete_uc()` or `release_uc()`. It expires after 24 hours
to prevent stale sessions.

The `e2e-gate.mjs` hook makes it **impossible** to commit acceptance evidence without valid
`results.json` (schema-validated via `validate-results-json.js`) + `e2e-evidence-report.html`
(integrity-checked: size, structure, UC reference, embedded evidence).

The `no-bypass-guard.mjs` hook prevents agents from taking shortcuts under pressure
(failing tests, healing loops, timeouts). Blocks `--no-verify`, `push --force`, and
`reset --hard` — the agent must fix the root cause, not bypass the quality check.

**Remote enforcement**: `templates/github-actions/e2e-evidence-check.yml` validates evidence
on GitHub, and branch protection (no force push, no deletions, linear history) blocks bypasses
outside Claude Code. See `templates/github-actions/branch-protection-setup.md`.

**CI de GitHub en los proyectos: solo a mano.** Las plantillas de `templates/github-actions/`
(`acceptance-gate.yml`, `e2e-evidence-check.yml`, `maestro-e2e.yml`) traen solo
`workflow_dispatch`: las pruebas se pasan en local antes de la PR; la CI de GitHub se lanza a mano
al cerrar un bloque grande. En un repo privado cada ejecución gasta minutos del plan de GitHub, así
que ninguna plantilla vuelve a traer `pull_request` ni `push`, ninguna es status check obligatorio
de la protección de rama, y una tarea programada (`schedule`) corre como mucho una vez al día.
Ninguna tool ni skill las instala: se copian a mano.

**CI del engine: en local, con el estándar ci-local (US-121).** `bash scripts/ci-local.sh` es la
prueba de verdad antes de cada PR. Corre once bloques, los independientes en paralelo, en ~2 min en
un M4 Pro: secretos, dependencias, python, native, migraciones, inventario, extension, cli, hooks,
contenedor y desviacion (la puerta de desviación, `specbox drift`, UC-12602: queda en «aviso» con
desvíos y la medida en «warn»). `bash scripts/ci-local.sh native hooks` corre solo esos bloques, y
`bash scripts/ci-local/lib.sh estado` dice por dónde va. Necesita uv, node ≥ 22, gitleaks y Docker
(native, migraciones y contenedor levantan sus propios contenedores y los borran al acabar). Los
falsos positivos del historial, ya revisados, están en `scripts/ci-local.gitleaksignore`, por
huella. Los workflows del engine se lanzan solo a mano
(`gh workflow run <fichero> -R EmbedBuild/specbox-engine --ref <rama>`) y main no exige ningún
check. Windows (`extension-windows.yml`) es lo único que el CI local no reproduce: se lanza cuando
una PR toca la instalación de la extensión. Siguen con su disparador las publicaciones por
etiqueta (`publish-vscode-extension.yml`, `publish-specbox-cli.yml` y el
`smoke-test-marketplace.yml` que cuelga de ellas) y la comprobación semanal de los dos nombres del
MCP (`mcp-hosts.yml`). La foto diaria del Marketplace, npm y GitHub ya no es un workflow: la hace
un temporizador del VPS y queda en la base (US-119; `get_marketplace_stats` la lee de ahí, runbook
`doc/runbooks/marketplace-stats.md`).

**If the /implement skill is unavailable**, run the pipeline by hand, step by step.
See `rules/GLOBAL_RULES.md` section "Pipeline Integrity" for the full contract.

## Context Engineering (v5.24.0)

- Skills with `context: fork` run in isolated subagents — they don't pollute your main session
- /implement delegates each phase to the phase agent (`specbox-fase`); its brief stays under the cap of `context-budget-guard` (16,000 tokens by default, `task_isolation.task_budget_tokens`)
- Each phase is launched with the phase agent, `subagent_type: "specbox-fase"` (`.claude/agents/specbox-fase.md`: Read, Edit, Write, Bash, Grep, Glob; `omitClaudeMd: true`, `maxTurns: 150`, inherits the model), and the story's risk review (Paso 8.5.1d) with `specbox-riesgo` (Read, Grep, Glob, Bash; `maxTurns: 80`). A phase tests what it touches (lint, build and the tests of its files); the local CI, mutation, e2e and acceptance belong to the main session (US-157, enforced by subagent-launch-guard, subagent-guard and subagent-start; rule in `rules/GLOBAL_RULES.md`, «Quién prueba qué»). `specbox hooks update` installs both agents in a project's `.claude/agents/`
- Read-only Skills (explore, optimize-agents, adapt-ui) cannot modify files
- File ownership per agent is documented in .claude/skills/implement/file-ownership.md
- Context budget estimator: `.quality/scripts/context-budget.sh <path> [--detail]`
- Session context metrics logged automatically via on-session-end hook
- Full context engineering rules in `rules/GLOBAL_RULES.md` section "Context Engineering"

## Session Continuity (v5.30.0)

SpecBox provee persistencia de sesión más rica que la compactación nativa de Claude Code. Antes de proponer al usuario "compactar", "iniciar nueva sesión" o `/clear`:

1. **Ejecutá `/handoff`** — persiste el estado fino de la sesión a `.quality/handoff.md` y a Engram como observación estructurada con topic `session:<project>:<branch>`.
2. Confirmá al usuario que el handoff fue exitoso (validador: `node ~/.claude/skills/handoff/scripts/validate-handoff.mjs .quality/handoff.md`).
3. Solo entonces, sugerí compactar/cerrar.

La nueva sesión arranca con el handoff cargado vía hook `session-start.mjs`, que inyecta:
- El contenido completo de `.quality/handoff.md` si existe y es < 24h ([FRESH]) o con marca [STALE] si es más viejo.
- Si no hay handoff: UC activo + último checkpoint + zonas auto de `app_spec.md` (tracking_backend, autopilot, stack).
- Output capeado a 14 000 caracteres (~3.5k tokens).

**Cuándo es obligatorio el handoff**:
- Antes de proponer compactación al usuario.
- Antes de `/clear`.
- Cuando hay UC activo (`.quality/active_uc.json` existe).
- Cuando hay checkpoint < 30 min.

**Cuándo es opcional**:
- Cierre voluntario sin trabajo en progreso.
- Sesiones puramente exploratorias.

**Anti-pattern**: ejecutar `/handoff` en cada turno. Una vez por sesión (o antes de compactar) basta. El handoff es idempotente pero pesa contra el contexto.

Componentes:
- Skill: `.claude/skills/handoff/SKILL.md`
- Builder: `.claude/hooks/lib/handoff-builder.mjs` (puro, testeable)
- SessionStart hook: `.claude/hooks/session-start.mjs`
- Validador: `.claude/skills/handoff/scripts/validate-handoff.mjs` (viaja con la skill, UC-11007)
- Spec: `doc/specs/handoff-spec.md`
- Pre-read budget guard: `.claude/hooks/pre-read-budget-guard.mjs` (warning no bloqueante para Read >5% de la ventana)

## Quality Scripts

| Script | Usage | Purpose |
|--------|-------|---------|
| `create-baseline.sh` | `.quality/scripts/create-baseline.sh [path]` | Generate initial quality baseline |
| `update-baseline.sh` | `.quality/scripts/update-baseline.sh [path]` | Ratchet-safe baseline update (only improves) |
| `analyze-sessions.sh` | `.quality/scripts/analyze-sessions.sh [--last N]` | Telemetry: sessions, context tokens, healing, checkpoints |
| `context-budget.sh` | `.quality/scripts/context-budget.sh <path> [--detail]` | Estimate token cost of files/directories |
| `design-baseline.sh` | `.quality/scripts/design-baseline.sh [path] [--update\|--init]` | Measure design compliance, enforce ratchet (L0/L1/L2) |
| `maestro-evidence-generator.js` | `.quality/scripts/maestro-evidence-generator.js --junit <xml> --screenshots <dir> ...` | Generate HTML Evidence Report from Maestro results (v5.28+, recommended for Flutter Mobile) |
| `patrol-evidence-generator.js` | `.quality/scripts/patrol-evidence-generator.js --junit <xml> --screenshots <dir> ...` | Generate HTML Evidence Report from Patrol v4 results (legacy Flutter Mobile) |
| `api-evidence-generator.js` | `.quality/scripts/api-evidence-generator.js --cucumber <json> --responses <dir> ...` | Generate HTML Evidence Report from Python API test results |
| `validate-results-json.js` | `.quality/scripts/validate-results-json.js <path> [--check-evidence] [--check-contract <contract.json>]` | Validate results.json against contract (used by e2e-gate.mjs hook); `--check-contract` checks the UC's acceptance contract and that each test cites its pre and post (UC-12801) |
| `specbox-audit.mjs` | `.quality/scripts/specbox-audit.mjs [path] [--json] [--fix] [--verbose]` | Compliance audit: version, hooks, settings, quality infra, skills, spec-driven |

## Agents

| ID | Rol | Archivo | Modelo |
|----|-----|---------|--------|
| AG-00 | Orchestrator | `agents/orchestrator.md` | opus |
| AG-01 | Feature Generator | `agents/feature-generator.md` | opus |
| AG-02 | UI/UX Designer | `agents/uiux-designer.md` | opus |
| AG-03 | DB Specialist | `agents/db-specialist.md` | sonnet |
| AG-04 | QA Validation | `agents/qa-validation.md` | sonnet |
| AG-05 | n8n Specialist | `agents/n8n-specialist.md` | sonnet |
| AG-06 | Design Specialist | `agents/design-specialist.md` | sonnet |
| AG-07 | Apps Script Specialist | `agents/appscript-specialist.md` | sonnet |
| AG-08 | Quality Auditor (interno, /implement) | `agents/quality-auditor.md` | sonnet |
| AG-09a | Acceptance Tester | `agents/acceptance-tester.md` | sonnet |
| AG-09b | Acceptance Validator | `agents/acceptance-validator.md` | **opus** (v5.24.0) |
| AG-10 | Developer Tester | `agents/developer-tester.md` | sonnet |
| AG-11 | Quality Auditor (externo, /audit) | `agents/ag-10-quality-auditor.md` (nombre histórico) | **opus** (v5.24.0) |

Los de `agents/` son roles: van en el encargo. Los subagentes que lanza /implement son estos agentes de
Claude Code (US-157), que el paquete `specbox` instala en `.claude/agents/` de cada proyecto con
`specbox hooks update`:

| Agente | Archivo | Herramientas | Para qué |
|--------|---------|--------------|----------|
| `specbox-fase` | `.claude/agents/specbox-fase.md` | Read, Edit, Write, Bash, Grep, Glob | Cada fase de /implement (el rol AG-XX va en el encargo): implementa y prueba lo que toca; sin el CLAUDE.md del proyecto, 150 turnos, hereda el modelo |
| `specbox-riesgo` | `.claude/agents/specbox-riesgo.md` | Read, Grep, Glob, Bash | La revisión por riesgo de la historia (Paso 8.5.1d): solo lee y devuelve los hallazgos; sin el CLAUDE.md del proyecto, 80 turnos, hereda el modelo |
