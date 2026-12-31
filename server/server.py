"""
SpecBox Engine MCP Server.

Unified MCP endpoint exposing the full tool surface (engine + spec-driven +
mutations + multirepo + board-ops + acceptance + migration + telemetry +
stitch + quality-audit + app-docs sync layer + product discovery).
Soporta stdio (Claude Code local) y streamable-http (remoto).

The engine version is read at module load time from ``ENGINE_VERSION.yaml``
at the repo root — never hardcoded here. See ``_load_engine_version`` below.

Architecture:
  - Engine (repo root): Read-only. Skills, plans, architecture, templates.
  - State  (/data/state): Read-write. Project registry, sessions, checkpoints, healing.
"""

import os
from pathlib import Path

import structlog
from fastmcp import FastMCP

from .app_docs.autopilot import register_autopilot_tools
from .app_docs.canonical import register_canonical_tools
from .app_docs.discovery import register_discovery_tools
from .app_docs.drift_detector import register_drift_tools
from .app_docs.migrate_freeform import register_freeform_migration_tools
from .app_docs.migration_v529 import register_v529_migration_tools
from .app_docs.queue import register_queue_tools
from .app_docs.sync import register_sync_tools as register_app_sync_tools
from .coordination.abuse_guard import AbuseGuardMiddleware  # UC-3903
from .coordination.access_log import ToolAccessLogMiddleware, build_default_store, configure_store
from .coordination.client_paths import ClientPathGuardMiddleware  # UC-8604
from .coordination.project_state_scope import ProjectStateScopeMiddleware  # UC-8603
from .coordination.rate_limit import RateLimitMiddleware  # UC-11401
from .coordination.transport_auth import MODE_ENV as TRANSPORT_AUTH_ENV  # UC-10806
from .coordination.transport_auth import (  # UC-3901
    TransportAuthMiddleware,
    TransportNoticeMiddleware,
    undeclared_remote_policy,
)
from .resources.engine_resources import register_resources
from .tools.acceptance import register_acceptance_tools
from .tools.acceptance_automation import register_acceptance_automation_tools
from .tools.acceptance_contract import register_acceptance_contract_tools  # US-128 UC-12801
from .tools.access_log import register_access_log_tools  # UC-3803
from .tools.app_docs import register_app_docs_tools
from .tools.approval import register_approval_tools  # US-125 UC-12502
from .tools.audit import register_audit_tools
from .tools.autopilot_decisions import register_autopilot_decision_tools  # US-99 UC-9902
from .tools.benchmark import register_benchmark_tools
from .tools.block import register_block_tools  # US-178 UC-17801
from .tools.board_operations import register_board_operations_tools
from .tools.coordination import register_coordination_tools
from .tools.discovery import register_product_discovery_tools  # v6.0 (UC-D001/D002)
from .tools.drift import register_spec_drift_tools  # US-126 UC-12603
from .tools.enforcement import register_enforcement_tools  # US-122 UC-12212
from .tools.engine import register_engine_tools
from .tools.epics import register_epic_tools  # US-78 UC-7802
from .tools.evidence_regen import register_evidence_regen_tools
from .tools.examen import register_examen_tools  # US-173 UC-17302
from .tools.recibo import register_recibo_tools  # US-174 UC-17401
from .tools.features import register_feature_tools
from .tools.hints import register_hint_tools
from .tools.hooks import register_hook_tools
from .tools.implement_context_tools import register_implement_context_tools
from .tools.marketplace import register_marketplace_tools  # v6.2.0 UC-643
from .tools.migration import register_migration_tools
from .tools.milestone_management import register_milestone_management_tools
from .tools.onboarding import register_onboarding_tools
from .tools.panel_answers import register_panel_answers_tools  # US-177 UC-17702
from .tools.plan_contract import register_plan_contract_tools  # US-126 UC-12604
from .tools.plans import register_plan_tools
from .tools.prd_format import register_prd_format_tools  # US-123 UC-12304
from .tools.preflight import register_preflight_tools
from .tools.quality import register_quality_tools
from .tools.review import register_review_tools  # US-124 UC-12402
from .tools.riesgo_historia import register_riesgo_historia_tools  # US-149 UC-14902
from .tools.session_heartbeat import register_session_heartbeat_tools  # US-99 UC-9901
from .tools.skill_registry import register_skill_registry_tools
from .tools.skills import register_skill_tools
from .tools.spec_driven import register_spec_driven_tools
from .tools.spec_mutations import register_spec_mutations_tools
from .tools.state import register_state_tools
from .tools.stitch import register_stitch_tools
from .tools.stitch_migration import register_stitch_migration_tools
from .tools.stitch_v2 import register_stitch_v2_tools
from .tools.sync import register_sync_tools
from .tools.telemetry import register_telemetry_tools
from .tools.uc_usage import register_uc_usage_tools  # US-124 UC-12403

# Configure structlog
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer() if os.getenv("LOG_FORMAT") == "json" else structlog.dev.ConsoleRenderer(),
    ],
    wrapper_class=structlog.stdlib.BoundLogger,
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)

# ENGINE_PATH: In monorepo, engine content is at the repo root (parent of server/)
ENGINE_PATH = Path(os.getenv("ENGINE_PATH", Path(__file__).parent.parent)).resolve()
STATE_PATH = Path(os.getenv("STATE_PATH", "/data/state"))
try:
    STATE_PATH.mkdir(parents=True, exist_ok=True)
except OSError:
    # Filesystem may be read-only (e.g. test environment importing this module).
    # Tools that actually need STATE_PATH will fail loudly when they try to
    # write; the import itself must not. logger isn't bound yet at this point
    # in the module, so we emit a stderr warning instead.
    import sys

    print(f"[specbox] STATE_PATH not writable: {STATE_PATH}", file=sys.stderr)

def _load_engine_version() -> str:
    """Read the engine version from ENGINE_VERSION.yaml at module load.

    Single source of truth. Previously this was hardcoded as ``v5.29.0`` in
    the FastMCP ``instructions`` string and drifted across releases, so
    clients saw a stale version even after deploys.
    """
    import yaml

    version_file = ENGINE_PATH / "ENGINE_VERSION.yaml"
    if not version_file.exists():
        return "unknown"
    try:
        data = yaml.safe_load(version_file.read_text(encoding="utf-8")) or {}
    except (OSError, UnicodeDecodeError, yaml.YAMLError):
        return "unknown"
    return data.get("version", "unknown") if isinstance(data, dict) else "unknown"


_ENGINE_VERSION = _load_engine_version()

# UC-3901 AC-04: the version announced in the MCP handshake (serverInfo.version)
# is exactly the published engine version; tests/test_engine_version_contract.py
# compares it with ENGINE_VERSION.yaml and the top entry of CHANGELOG.md.
mcp = FastMCP(
    "specbox-engine",
    version=_ENGINE_VERSION,
    instructions=f"""
    MCP server for the SpecBox Engine v{_ENGINE_VERSION} — an agentic programming system for Claude Code.

    Use these tools to:
    - Query implementation plans and their status
    - Check quality baselines and evidence
    - List available Agent Skills with auto-discovery metadata
    - Track features in progress (checkpoints and healing events)
    - Get engine version and configuration
    - Monitor session telemetry and development patterns
    - Inspect self-healing events and resolution rates
    - View hooks configuration and enforcement status
    - Get comprehensive activity dashboards
    - Read agent prompts and global coding rules
    - Onboard new projects with auto-detected stack, infra, and quality gates
    - Upgrade onboarded projects to the latest engine templates (single or batch)
    - Check version matrix to see which projects need upgrading
    - Report and query development state (sessions, checkpoints, healing)
    - Report acceptance test results and validation verdicts (AG-09a/AG-09b)
    - Report developer feedback from manual testing and track resolutions
    - Report merge pipeline status (sequential merge tracking, feedback blocking)
    - Report E2E test results (Playwright) and track pass rates across projects
    - Manage Trello boards for spec-driven development (US/UC/AC hierarchy)
    - Manage Plane projects for spec-driven development (US/UC/AC hierarchy)
    - Import project specifications, track progress, attach evidence
    - Find next UC to implement, mark acceptance criteria, generate delivery reports
    - Migrate projects bidirectionally between Trello and Plane
    - Query Spec-Code Sync status (files touched per phase, compared with the plan when it declares them)
    - Run standalone acceptance checks against PRDs without full /implement
    - Generate public benchmark snapshots with anonymized project metrics
    - Manage contextual hints for new developers
    - Discover and validate external skill manifests
    - Query live project state (heartbeat snapshots, session activity)
    - Sync project state from GitHub repos when local machine is off
    - Get conversational project summaries optimized for mobile queries
    - Proxy Google Stitch design tools (generate, edit, variants, design DNA, build site)

    The engine manages Flutter, React, Go, Python, Laravel (PHP), and Google Apps Script projects
    with automated PRD → Plan → Implement → PR pipelines, self-healing protocol,
    acceptance validation (AG-09a/AG-09b), feedback loop, E2E testing telemetry,
    and quality gates with ratchet enforcement.

    Architecture:
    1. Engine (read-only): Skills, plans, architecture docs, templates.
    2. State (read-write): Project registry, sessions, checkpoints, healing,
       acceptance tests, acceptance validations, merge events, E2E results.
       Populated by hooks (fire-and-forget HTTP) and queried by dashboard tools.
    """,
)

# Register engine tools
register_plan_tools(mcp, ENGINE_PATH)
register_quality_tools(mcp, ENGINE_PATH)
register_skill_tools(mcp, ENGINE_PATH)
register_feature_tools(mcp, ENGINE_PATH)
register_engine_tools(mcp, ENGINE_PATH)
register_telemetry_tools(mcp, ENGINE_PATH)
register_hook_tools(mcp, ENGINE_PATH)
register_onboarding_tools(mcp, ENGINE_PATH, STATE_PATH)
register_state_tools(mcp, ENGINE_PATH, STATE_PATH)
register_resources(mcp, ENGINE_PATH)

# Register spec-driven tools (21 tools)
register_spec_driven_tools(mcp)

# Register native coordination tools — H2 identity + H3 reservations (4 tools:
# whoami, reserve_uc, release_uc, register_native_branch). UC-504 removed the
# legacy admin developer-registration tool from the MCP surface. UC-603
# renamed the H3 tool from claim_uc to reserve_uc; UC-604 reintroduces
# claim_uc as a deprecated alias for v5.35-v5.36.
register_coordination_tools(mcp)

# UC-3803 — every tool call leaves a trail (who, what, when, outcome) in an
# append-only store: tool_access_log in the native DB when SPECBOX_NATIVE_DSN
# is set (with a local spool if the DB blinks), a local JSONL file otherwise.
# The query tool is reserved to the ecosystem operator.
configure_store(build_default_store(STATE_PATH))
mcp.add_middleware(ToolAccessLogMiddleware())
# UC-11401 — on a remote transport, no identity makes more calls than a person
# working (default 120/min, 1,200/h, 5,000/day; SPECBOX_RATE_LIMITS). Inside the
# access log, so every refused call is recorded with RATE_LIMITED.
mcp.add_middleware(RateLimitMiddleware())
register_access_log_tools(mcp)
# US-99 UC-9901: el latido de cada sesión de Claude Code en el board.
register_session_heartbeat_tools(mcp)
# US-124 UC-12403: el coste real de cada UC en tokens.
register_uc_usage_tools(mcp)
# US-99 UC-9902: las decisiones aplazadas del autopilot en el board.
register_autopilot_decision_tools(mcp)
# US-177 UC-17702: lo que la persona respondió en el panel, para la sesión que lo espera.
register_panel_answers_tools(mcp)
# US-122 UC-12212: el modo de cada medida de EP-20 por tablero.
register_enforcement_tools(mcp)

# UC-12304 — check_prd_format: el PRD dice qué; el plan, cómo (pura, sin disco).
register_prd_format_tools(mcp)

# UC-12402 — record_review_verdict: quien implementa no da el visto bueno a su propio trabajo.
register_review_tools(mcp)

# UC-12502 — approve_criteria: una persona aprueba los criterios antes de implementar.
register_approval_tools(mcp)
# UC-17801 — get_block: qué está aprobado de un bloque de casos y qué ha cambiado desde su sí.
register_block_tools(mcp)
register_riesgo_historia_tools(mcp)

# UC-17302 — seal_exam: las huellas del examen de una UC, guardadas antes de programar.
# UC-17303 — check_exam: si el examen cambió después, lo ve una persona.
register_examen_tools(mcp)

# UC-17401 — register_verifier y submit_receipt: la clave de un equipo y los recibos que firma.
register_recibo_tools(mcp)

# UC-12604 — check_plan_contract: cada criterio con su fase del plan y sus ficheros.
register_plan_contract_tools(mcp)

# UC-12603 — get_closed_uc_files: qué UC cerradas cambiaron unos ficheros (la puerta de desviación).
register_spec_drift_tools(mcp)

# UC-12801 — check_acceptance_contract: el contrato de cada criterio antes de las pruebas.
register_acceptance_contract_tools(mcp)

# UC-3901 — the transport authenticates every HTTP request (see main()); while
# connections without a token are tolerated (grace period), every tool response
# carries the notice with the deadline and the two ways to connect.
mcp.add_middleware(TransportNoticeMiddleware())

# UC-8603 — a tool that turns ``project`` into STATE_PATH/projects/<project>
# gets a valid name or INVALID_PROJECT_NAME, and on a remote transport the
# telemetry, activity and audit tools only touch a project the caller sees.
mcp.add_middleware(ProjectStateScopeMiddleware(STATE_PATH))

# UC-8604 — on a remote transport no tool resolves a path that lives on the
# client's machine (project_path, project_root, target_path…): it answers
# APP_DOCS_CONTENT_REQUIRED / REMOTE_PATH_REJECTED before touching the disk.
mcp.add_middleware(ClientPathGuardMiddleware())

# Register Tier 1 mutation tools (v5.23.0 Full Mutations — 8 tools:
# update_uc, update_uc_batch, update_us, update_ac, update_ac_batch,
# add_ac, delete_ac, add_uc)
register_spec_mutations_tools(mcp)

# Register Tier 2 multirepo tools (set_uc_satellite, get_satellite_queue,
# sync_multirepo_state, declare_satellites, get_cross_repo_dependencies).
# The milestone tools were removed in v6.23.0 (US-78/UC-7807): epics.
register_milestone_management_tools(mcp)

# Register the epic tools (US-78 / UC-7802, D20 — 6 tools: add_epic,
# update_epic, delete_epic, set_us_epic, list_epics, get_epic)
register_epic_tools(mcp)

# Register Tier 3 board operation tools (v5.23.0 — 5 tools:
# validate_ac_quality, set_ac_metadata, link_uc_parent, delete_uc,
# get_board_diff)
register_board_operations_tools(mcp)

# Register Tier 4 acceptance automation tools (bulk_update_hours_from_description,
# estimate_from_ac; milestone_acceptance_check was removed in v6.23.0)
register_acceptance_automation_tools(mcp)

# Register migration tools (5 tools: migrate_preview, migrate_project, migrate_status, set_migration_target, switch_backend)
register_migration_tools(mcp)

# Register sync tools (2 tools: get_implementation_status, write_implementation_status)
register_sync_tools(mcp, ENGINE_PATH)

# Register acceptance tools (3 tools: run_acceptance_check, get_acceptance_report, get_e2e_gap_report)
register_acceptance_tools(mcp, ENGINE_PATH, STATE_PATH)

# Register evidence regeneration tool (UC-405: regenerate_evidence)
register_evidence_regen_tools(mcp, ENGINE_PATH, STATE_PATH)
register_preflight_tools(mcp, ENGINE_PATH)

# /implement context without the engine's Python (UC-11202: build_execution_context,
# aggregate_phase_outputs)
register_implement_context_tools(mcp, ENGINE_PATH)

# Register benchmark tools (1 tool: generate_benchmark_snapshot)
register_benchmark_tools(mcp, ENGINE_PATH, STATE_PATH)

# Register hint tools (3 tools: get_skill_hint, record_skill_hint, list_skill_hints)
register_hint_tools(mcp)

# Register marketplace stats tool (1 tool: get_marketplace_stats) — v6.2.0 UC-643;
# since v6.34.0 (UC-11903) it reads the daily snapshot from the database.
register_marketplace_tools(mcp)

# Register skill registry tools (3 tools: list_skills_v2, discover_skills, validate_skill_manifest)
register_skill_registry_tools(mcp, ENGINE_PATH)

# Register Stitch proxy tools (13 tools: stitch_set_api_key, stitch_create_project,
# stitch_list_projects, stitch_get_project, stitch_list_screens, stitch_get_screen,
# stitch_fetch_screen_code, stitch_fetch_screen_image, stitch_generate_screen,
# stitch_edit_screen, stitch_generate_variants, stitch_extract_design_context,
# stitch_build_site)
register_stitch_tools(mcp, STATE_PATH)

# Register Stitch Autopilot v2 tools (v5.31.0 — incremental, sits on top
# of v1). Phase 1+2: generate_design_md_tool, upload_design_md_to_stitch.
# Phases 3-5 will add prompt validator, batched build, fallback chain,
# quota tracking in this same module.
register_stitch_v2_tools(mcp, STATE_PATH)

# Register Stitch migration planning tools (v6.5.0 — F7):
# detect_stitch_migration_case + migrate_project_to_native_v2. Both
# follow the v6.0.1 MCP Path Contract (content-passing only). Drive
# the v7.0 cutover from inline_prefix_v1 to native_v2.
register_stitch_migration_tools(mcp)

# Register Quality Audit tools (3 tools: run_quality_audit, attach_audit_evidence, get_last_audit)
# ISO/IEC 25010 (SQuaRE) v1 — on-demand audit with 8 characteristic analyzers,
# ReportLab PDF (embed.build brand) + JSON schema v1.0, persisted under evidence/audits/.
register_audit_tools(mcp, ENGINE_PATH, STATE_PATH)

# Register App Docs tools (v5.29.0 — read canonical project docs)
# Skills consult these in their Paso 0 to inherit project-level decisions
# instead of asking the user repeatedly. See doc/plans/v5.29.0_*.md sección 2.
register_app_docs_tools(mcp, ENGINE_PATH)

# Register Autopilot evaluation tools (v5.29.0 PR-5 — policy engine for skills)
# Skills consult evaluate_autopilot_decision before each gate to know whether
# to ask, auto-confirm, or block. Mirrors the JS catalog in
# .claude/hooks/lib/autopilot.mjs.
register_autopilot_tools(mcp, ENGINE_PATH)

# Register Decisions Queue tools (v5.29.0 PR-6 — deferred decisions, off by default)
# When autopilot.queue_enabled=true, deferrable gates accumulate here instead of
# blocking the pipeline. The /queue review skill resolves them in batch.
register_queue_tools(mcp, ENGINE_PATH)

# Register Canonical Decisions store (v5.29.0 PR-7 — Capa 4)
# After 3 consecutive identical confirmations, decisions get promoted to
# canonicals and reused without asking. Local-first; mirrored in app_spec.md.
register_canonical_tools(mcp, ENGINE_PATH)

# Register backend auto-discovery (v5.29.0 PR-8)
# Skills call detect_project_backend(project_path) in Paso 0 to know which
# backend the project uses without asking the user.
register_discovery_tools(mcp, ENGINE_PATH)

# Register Product Discovery tools (v6.0 — UC-D001, UC-D002, UC-D005 §4.8).
# Distinct from backend auto-discovery above. Exposes:
#   - start_discovery(feature_name, project_path, mode)
#   - validate_discovery_completeness(feature_name, project_path)
#   - detect_v60_migration_case(project_path)
register_product_discovery_tools(mcp, ENGINE_PATH)

# Register Trello/Plane → FreeForm migration tool (v5.29.0 PR-8)
# Inverse of migrate_project; downloads remote items+comments+attachments
# to the local FreeForm directory. Validates absolute target_path (PR-1).
register_freeform_migration_tools(mcp, ENGINE_PATH)

# Register v5.28→v5.29 migration helpers (PR-9)
# detect_v529_migration_case classifies a project into one of 10 hypothetical
# states; run_v529_migration applies the narrow safe subset (settings only).
register_v529_migration_tools(mcp, ENGINE_PATH)

# Register app-docs sync orchestrator (v5.29.0 PR-11)
# Provides verify_app_docs, apply_app_docs_sync, record_app_docs_signature
# — the building blocks for the drift detector (PR-15) and the
# transactional decorators on spec-mutation tools (PR-12).
register_app_sync_tools(mcp, ENGINE_PATH)

# Register multi-source drift detector (v5.29.0 PR-15)
# detect_app_docs_drift inspects lockfiles / brand-kit refs / canonical
# decisions / roadmap-vs-tracking; emits signals to app_docs_drift.jsonl.
register_drift_tools(mcp, ENGINE_PATH)


# Liveness probe used by the Docker HEALTHCHECK and external uptime monitors.
# Kept minimal after the v6.1.0 Cloud Cutover: no telemetry, no project state.
@mcp.custom_route("/health", methods=["GET"])
async def _health(_request):
    from starlette.responses import JSONResponse

    return JSONResponse({"status": "ok", "version": _ENGINE_VERSION})


def main():
    # UC-3801: the transport name is the single source of truth for "is this
    # server remote?" (see server.transport). Reading it here and in the
    # FreeForm guard from the same helper keeps the two from ever disagreeing.
    from .transport import transport_name

    transport = transport_name()
    port = int(os.getenv("MCP_PORT", "8000"))
    host = os.getenv("MCP_HOST", "0.0.0.0")

    logger = structlog.get_logger(__name__)
    if undeclared_remote_policy(transport):
        # UC-10806: fail closed instead of serving every tool without a token.
        logger.error("transport_auth_undeclared", transport=transport, required_env=TRANSPORT_AUTH_ENV)
        raise SystemExit(
            f"{TRANSPORT_AUTH_ENV} must be set for the {transport} transport (off, grace or enforce): "
            "see doc/runbooks/transport-auth.md"
        )
    logger.info("server_starting", transport=transport, host=host, port=port, version=_ENGINE_VERSION)

    uvicorn_opts = {"timeout_graceful_shutdown": 5}
    # UC-3901: every HTTP request is authenticated before the MCP app sees it
    # (policy from SPECBOX_TRANSPORT_AUTH; /health stays public). UC-3903: then
    # size (2 MB) and per-identity rate (60 tool calls/min) limits. The first
    # middleware in the list is the outermost, so the guard knows the caller.
    from starlette.middleware import Middleware as ASGIMiddleware

    http_middleware = [ASGIMiddleware(TransportAuthMiddleware), ASGIMiddleware(AbuseGuardMiddleware)]

    if transport in ("http", "streamable-http"):
        mcp.run(
            transport="streamable-http", host=host, port=port, uvicorn_config=uvicorn_opts, middleware=http_middleware
        )
    elif transport == "sse":
        mcp.run(transport="sse", host=host, port=port, uvicorn_config=uvicorn_opts, middleware=http_middleware)
    else:
        mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
