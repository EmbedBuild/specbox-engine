"""Tools for onboarding and upgrading projects in the SpecBox Engine ecosystem.

v2.2: upgrade_project, upgrade_all_projects, get_version_matrix.
      Engine/MCP version tracking in meta.json and registry.json.

v2.0: onboard_project no longer requires a project path — it generates
file contents in the response for the user to copy. Project registration
goes to the central state registry (/data/state/registry.json).

detect_project_stack and get_onboarding_status remain for local (stdio) use.
"""

import json
import logging
from datetime import UTC, datetime
from pathlib import Path

import yaml
from fastmcp import Context, FastMCP

from .. import __version__ as MCP_VERSION
from ..coordination.i18n_messages import extract_locale_from_ctx
from ..coordination.identity import UnauthenticatedError
from ..coordination.project_id import InvalidProjectIdError, validate_project_id
from ..coordination.project_state_scope import InvalidProjectNameError, project_state_dir
from ..coordination.scope import (
    NATIVE_PROJECT_ID_FIELD,
    REGISTERED_BY_FIELD,
    CallerScope,
    name_taken_envelope,
    not_visible_envelope,
    public_entry,
    resolve_caller_scope,
    stamp_owner,
    unauthenticated_envelope,
)
from ..design_system import SystemTokensError, parse_system_tokens, system_tokens_notice
from ..design_system.code_gaps import DesignSystemRules, design_gap_report

logger = logging.getLogger(__name__)


# Stack detection rules: filename → stack name. Laravel goes before them (UC-15304): its composer.json
# says so only by its content, and a Laravel project usually has a package.json too (Vite).
_STACK_MARKERS: dict[str, str] = {
    "pubspec.yaml": "flutter",
    "package.json": "react",
    "go.mod": "go",
    "pyproject.toml": "python",
    "requirements.txt": "python",
    ".clasp.json": "google-apps-script",
}

# Infra detection: keyword in dependency files → infra name
_INFRA_KEYWORDS: dict[str, str] = {
    "supabase": "supabase",
    "neon": "neon",
    "stripe": "stripe",
    "firebase": "firebase",
    "n8n": "n8n",
    "stitch": "stitch",
}

# Dependency files to scan for infra keywords
_DEP_FILES: list[str] = [
    "pubspec.yaml",
    "package.json",
    "composer.json",
    "go.mod",
    "pyproject.toml",
    "requirements.txt",
    ".clasp.json",
    ".env",
    ".env.example",
    "docker-compose.yml",
    "docker-compose.yaml",
]

# Default roles per stack
_STACK_ROLES: dict[str, list[str]] = {
    "flutter": ["lead-agent", "flutter-specialist", "qa-reviewer"],
    "react": ["lead-agent", "react-specialist", "qa-reviewer"],
    "go": ["lead-agent", "go-specialist", "qa-reviewer"],
    "python": ["lead-agent", "python-specialist", "qa-reviewer"],
    "google-apps-script": ["lead-agent", "gas-specialist", "qa-reviewer"],
    "laravel": ["lead-agent", "laravel-specialist", "qa-reviewer"],
}

# Laravel (UC-15304): a Composer manifest that requires laravel/framework (require or require-dev, any
# version) and the artisan file at the root.
_LARAVEL_MARKERS: tuple[str, ...] = ("composer.json", "artisan")


def _is_laravel(composer_text: str | None, has_artisan: bool) -> bool:
    """True when the composer.json text requires laravel/framework and there is an artisan file.

    A broken or unexpected composer.json is simply not Laravel: detection never raises.
    """
    if not has_artisan or not composer_text:
        return False
    try:
        data = json.loads(composer_text)
    except (ValueError, TypeError):
        return False
    if not isinstance(data, dict):
        return False
    for section in ("require", "require-dev"):
        deps = data.get(section)
        if isinstance(deps, dict) and "laravel/framework" in deps:
            return True
    return False


# What the CLAUDE.md says about each stack's hooks and the commands of its quality baseline
# (UC-15304). Commands go into JSON strings: no double quotes or backslashes.
_STACK_TOOLING: dict[str, dict[str, str]] = {
    "flutter": {
        "hooks": "dart analyze (pre-commit-lint, sobre los ficheros del commit)",
        "lint": "dart analyze",
        "test": "flutter test",
        "coverage": "flutter test --coverage",
    },
    "react": {
        "hooks": "ESLint del proyecto con --max-warnings=0 (pre-commit-lint, sobre los ficheros del commit)",
        "lint": "npx eslint . --max-warnings=0",
        "test": "npm test",
        "coverage": "npm test -- --coverage",
    },
    "go": {
        "hooks": "ninguno propio: pre-commit-lint no tiene linter de Go; la línea base usa go vet",
        "lint": "go vet ./...",
        "test": "go test ./...",
        "coverage": "go test -coverprofile=coverage.out ./...",
    },
    "python": {
        "hooks": "ruff check (pre-commit-lint, sobre los ficheros del commit; .venv/bin/ruff o ruff)",
        "lint": "ruff check .",
        "test": "pytest",
        "coverage": "pytest --cov",
    },
    "google-apps-script": {
        "hooks": "ESLint del proyecto si está en node_modules (pre-commit-lint)",
        "lint": "npx eslint . --max-warnings=0",
        "test": "npm test",
        "coverage": "npm test -- --coverage",
    },
    "laravel": {
        "hooks": (
            "Pint (pre-commit-lint: vendor/bin/pint --test sobre los PHP del commit, con php o con "
            "SPECBOX_PHP si PHP va en Docker) y PHPStan con Larastan (post-implement-validate, si hay "
            "phpstan.neon)"
        ),
        "lint": "vendor/bin/pint --test && vendor/bin/phpstan analyse",
        "test": "php artisan test",
        "coverage": "php artisan test --coverage",
    },
}
_NO_STACK_TOOLING: dict[str, str] = {
    "hooks": "ninguno propio del stack (sin stack detectado: los comunes de SpecBox)",
    "lint": "",
    "test": "",
    "coverage": "",
}

# Quality directory structure
_QUALITY_DIRS: list[str] = [
    "baselines",
    "evidence",
    "logs",
    "scripts",
]


def _read_engine_version(engine_path: Path) -> str:
    """Read the engine version string from ENGINE_VERSION.yaml."""
    version_file = engine_path / "ENGINE_VERSION.yaml"
    if not version_file.exists():
        return "unknown"
    try:
        with open(version_file, encoding="utf-8") as f:
            data = yaml.safe_load(f)
        return str(data.get("version", "unknown"))
    except (yaml.YAMLError, OSError):
        return "unknown"


def _collect_canonical_doc_templates(
    engine_path: Path,
    engine_version_at_onboard: str | None,
    project: str,
    now_iso: str,
) -> tuple[list[dict[str, str]], list[str]]:
    """Build the list of canonical doc plantillas to offer for creation.

    v6.0 (UC-D005 AC-10): for each CanonicalDoc with
    `introduced_in > engine_version_at_onboard`, the caller offers a
    plantilla pristine that the project may copy. Returns:

        (canonical_docs, warnings)

    where each `canonical_docs` entry is:
        {
          "id": "app_market",
          "path": "doc/app/app_market.md",
          "content": "<rendered template>",
          "reason": "introduced_in_6.0.0",
          "template_path": "templates/app_market.md.template",
        }

    The caller is responsible for NOT overwriting existing files in the
    project repo. The invariant "upgrade_project never overwrites existing
    content" is preserved — this function only OFFERS content to create.

    When `engine_version_at_onboard` is None ("unknown"), no docs are
    offered: the conservative policy assumes the project was onboarded
    pre-v6.0 and the user must explicitly bump the field to receive new
    canonical docs.
    """
    from server.app_docs.registry import CANONICAL_DOCS, _semver_tuple

    if engine_version_at_onboard is None or engine_version_at_onboard == "unknown":
        # Conservative: don't push new docs on a project whose onboard
        # version we can't determine. The user can bump the field via
        # /app-init --refresh to opt in later.
        return ([], [])

    project_v = _semver_tuple(engine_version_at_onboard)
    out: list[dict[str, str]] = []
    warnings: list[str] = []

    for doc in CANONICAL_DOCS:
        if _semver_tuple(doc.introduced_in) <= project_v:
            continue  # doc already existed at onboard time — skip
        template_file = engine_path / doc.template_path
        if not template_file.exists():
            warnings.append(
                f"canonical doc {doc.id!r} template missing: {doc.template_path} — "
                "skipping. Add the template to the engine repo."
            )
            continue
        try:
            content = template_file.read_text(encoding="utf-8")
        except OSError as e:
            warnings.append(f"canonical doc {doc.id!r} template unreadable: {e}")
            continue
        # Render minimal placeholders (project_name + date_iso). Other
        # zones stay as template-pristine until /discovery fills them.
        rendered = content.replace("{project_name}", project).replace(
            "{date_iso}", now_iso
        )
        out.append(
            {
                "id": doc.id,
                "path": doc.path,
                "content": rendered,
                "reason": f"introduced_in_{doc.introduced_in}",
                "template_path": doc.template_path,
            }
        )

    return (out, warnings)


def _generate_onboarding_files(
    engine_path: Path,
    project: str,
    stack: str,
    infra_list: list[str],
    developer_name: str,
) -> tuple[dict[str, str], list[str], list[str]]:
    """Generate all onboarding file contents from engine templates.

    Returns (files_dict, quality_dirs, warnings).
    """
    roles = _STACK_ROLES.get(stack, _STACK_ROLES.get("python", []))
    tooling = _STACK_TOOLING.get(stack, _NO_STACK_TOOLING)
    engine_version = _read_engine_version(engine_path)
    now_iso = datetime.now(UTC).isoformat()
    infra_joined = ", ".join(infra_list) if infra_list else "none"
    primary_service = infra_list[0] if infra_list else "none"

    # Placeholder map for _render_template. Keys are matched case-sensitively
    # against {KEY} tokens in the template files under templates/.
    # All placeholders that appear in any template MUST have an entry here —
    # otherwise the raw {TOKEN} leaks into the generated file.
    template_vars: dict[str, str] = {
        # Identity / metadata
        "PROJECT_NAME": project,
        "STACK": stack,
        "INFRA": infra_joined,
        "DEVELOPER_NAME": developer_name,
        "ENGINE_VERSION": engine_version,
        "DATE": now_iso,
        "ISO_TIMESTAMP": now_iso,

        # CLAUDE.md descriptive placeholders (neutral defaults — user edits later)
        "VERSION": "",
        "BACKEND": primary_service,
        "DATABASE": "",
        "ARCHITECTURE_DESCRIPTION": (
            f"Patrones estandar para stack {stack}. "
            "Editar esta seccion con la arquitectura especifica del proyecto."
        ),
        "PROJECT_SPECIFIC_RULE_1": "TODO: regla especifica del proyecto",
        "PROJECT_SPECIFIC_RULE_2": "TODO: regla especifica del proyecto",
        "UI_STYLE": "TBD",
        "UI_STYLE_ID": "TBD",
        "SERVICE_1": primary_service,
        "PROJECT_ID": "TBD",
        "STITCH_PROJECT_ID": "TBD",
        "PLANE_PROJECT": "TBD",
        "PLANE_PROJECT_ID": "TBD",
        "USER_ID": "TBD",
        "STACK_HOOKS": tooling["hooks"],

        # quality-baseline.json numeric/string defaults.
        # The template was updated so numeric placeholders have NO surrounding
        # quotes — substituting with "0" keeps the JSON syntactically valid.
        "LINT_COMMAND": tooling["lint"],
        "COVERAGE_PERCENT": "0",
        "COVERAGE_COMMAND": tooling["coverage"],
        "TOTAL_TESTS": "0",
        "PASSING_TESTS": "0",
        "TEST_COMMAND": tooling["test"],
        "VIOLATIONS_COUNT": "0",
        "DEAD_CODE_COUNT": "0",
        "OUTDATED_COUNT": "0",
        "E2E_COMMAND": "",
    }

    files: dict[str, str] = {}
    warnings: list[str] = []
    templates_dir = engine_path / "templates"

    def _render_and_track(rel_label: str, path: Path) -> str:
        """Render a template and append a warning for any unresolved placeholder."""
        rendered, unresolved = _render_template(path, template_vars)
        if unresolved:
            warnings.append(
                f"{rel_label}: unresolved placeholders {unresolved} — "
                "add defaults in _generate_onboarding_files.template_vars"
            )
        return rendered

    # CLAUDE.md
    template_file = templates_dir / "CLAUDE.md.template"
    if template_file.exists():
        files["CLAUDE.md"] = _render_and_track("CLAUDE.md", template_file)
    else:
        warnings.append("CLAUDE.md template not found — generate manually")

    # .claude/settings.json
    template_file = templates_dir / "settings.json.template"
    if template_file.exists():
        files[".claude/settings.json"] = _render_and_track(
            ".claude/settings.json", template_file,
        )
    else:
        warnings.append("settings.json template not found — generate manually")

    # team-config.json
    template_file = templates_dir / "team-config.json.template"
    if template_file.exists():
        files["team-config.json"] = _render_and_track(
            "team-config.json", template_file,
        )
    else:
        team_config = {
            "project": project,
            "stack": stack,
            "roles": roles,
            "created": now_iso,
        }
        files["team-config.json"] = json.dumps(team_config, indent=2, ensure_ascii=False)
        warnings.append("team-config.json generated from defaults (no template found)")

    # quality-baseline.json
    baseline_template = templates_dir / "quality-baseline.json.template"
    if baseline_template.exists():
        content = _render_and_track(
            f".quality/baselines/{project}.json", baseline_template,
        )
        try:
            baseline = json.loads(content)
        except json.JSONDecodeError as exc:
            warnings.append(
                f".quality/baselines/{project}.json: template JSON invalid after "
                f"render ({exc}) — falling back to _create_initial_baseline"
            )
            baseline = _create_initial_baseline(project, stack)
    else:
        baseline = _create_initial_baseline(project, stack)
    files[f".quality/baselines/{project}.json"] = json.dumps(
        baseline, indent=2, ensure_ascii=False
    )

    quality_dirs = [f".quality/{d}/" for d in _QUALITY_DIRS]

    return files, quality_dirs, warnings


def _detect_stack(project_path: Path) -> dict:
    """Detect project stack by looking for marker files.

    Returns dict with stack, files_found, and architecture_pattern.
    """
    files_found: list[str] = []
    detected_stack = ""

    composer = project_path / "composer.json"
    try:
        composer_text = composer.read_text(encoding="utf-8") if composer.is_file() else None
    except (OSError, UnicodeDecodeError):
        composer_text = None
    if _is_laravel(composer_text, (project_path / "artisan").is_file()):
        detected_stack = "laravel"
        files_found.extend(_LARAVEL_MARKERS)

    for marker, stack in _STACK_MARKERS.items():
        if (project_path / marker).exists():
            files_found.append(marker)
            if not detected_stack:
                detected_stack = stack

    # Determine architecture pattern
    pattern = "unknown"
    if detected_stack == "laravel":
        pattern = "laravel-app"
    elif detected_stack == "flutter":
        if (project_path / "lib" / "features").exists():
            pattern = "feature-first"
        elif (project_path / "lib" / "screens").exists():
            pattern = "screen-based"
        else:
            pattern = "default-flutter"
    elif detected_stack == "react":
        if (project_path / "src" / "app").exists():
            pattern = "next-app-router"
        elif (project_path / "src" / "pages").exists():
            pattern = "pages-router"
        elif (project_path / "src" / "components").exists():
            pattern = "component-based"
        else:
            pattern = "default-react"
    elif detected_stack == "python":
        if (project_path / "src").exists():
            pattern = "src-layout"
        elif (project_path / "app").exists():
            pattern = "app-layout"
        else:
            pattern = "flat-layout"
    elif detected_stack == "go":
        if (project_path / "cmd").exists() and (project_path / "internal").exists():
            pattern = "clean-architecture"
        elif (project_path / "cmd").exists():
            pattern = "cmd-structure"
        elif (project_path / "internal").exists():
            pattern = "internal-structure"
        else:
            pattern = "flat-layout"
    elif detected_stack == "google-apps-script":
        pattern = "clasp-project"

    return {
        "stack": detected_stack or "unknown",
        "files_found": files_found,
        "architecture_pattern": pattern,
    }


def _detect_infra(project_path: Path) -> list[str]:
    """Detect infrastructure services by scanning dependency files."""
    infra: set[str] = set()

    for dep_file in _DEP_FILES:
        dep_path = project_path / dep_file
        if dep_path.exists():
            try:
                content = dep_path.read_text(encoding="utf-8").lower()
                for keyword, service in _INFRA_KEYWORDS.items():
                    if keyword in content:
                        infra.add(service)
            except (OSError, UnicodeDecodeError):
                continue

    return sorted(infra)


import re as _re

# Matches UPPERCASE placeholder tokens like {PROJECT_NAME}, {ENGINE_VERSION}.
# Requires a non-$ preceding char (or start-of-string) to skip shell-style
# ${VAR} substitutions that also contain {VAR}. Tokens must start with an
# uppercase letter and contain only uppercase letters, digits, and underscores.
_PLACEHOLDER_RE = _re.compile(r"(?<!\$)\{([A-Z][A-Z0-9_]*)\}")


def _render_template(
    template_path: Path,
    variables: dict[str, str],
) -> tuple[str, list[str]]:
    """Render a template by substituting {KEY} placeholders.

    Returns (rendered_content, unresolved_placeholders).

    Matching is case-sensitive and only UPPERCASE tokens are considered.
    Lowercase braces like {feature} or {stack} inside example paths are
    left untouched (they are documentation, not placeholders). Shell-style
    ${VAR} substitutions are also preserved.

    If any UPPERCASE placeholder remains unresolved after substitution, it
    is reported in the second return value so callers can surface a warning
    instead of silently leaking raw tokens into generated files.
    """
    if not template_path.exists():
        return "", []

    content = template_path.read_text(encoding="utf-8")
    for key, value in variables.items():
        content = content.replace(f"{{{key}}}", value)

    unresolved = sorted({m.group(1) for m in _PLACEHOLDER_RE.finditer(content)})
    return content, unresolved


def _create_initial_baseline(project_name: str, stack: str) -> dict:
    """Create an initial quality-baseline.json with zeroed metrics."""
    return {
        "project": project_name,
        "stack": stack,
        "created": datetime.now(UTC).isoformat(),
        "updated": datetime.now(UTC).isoformat(),
        "metrics": {
            "lint_errors": 0,
            "lint_warnings": 0,
            "coverage_percent": 0.0,
            "tests_total": 0,
            "tests_passed": 0,
            "tests_failed": 0,
        },
        "policies": {
            "lint": "zero-tolerance",
            "coverage": "ratchet",
            "tests": "no-regression",
        },
    }


# v6.3.0 — canonical defaults exposed as module-level constants so tests
# and other modules can reference them without entering the closure of
# register_onboarding_tools.
DEFAULT_BACKEND_TYPE = "native"
VALID_BACKEND_TYPES = frozenset({"freeform", "trello", "plane", "native"})


def resolve_default_backend_type(
    backend_type: str | None,
    trello_board_name: str | None,
) -> str:
    """Pick the backend_type for onboard_project when the caller is implicit.

    Order:
      1. If the caller passed an explicit backend_type, return it verbatim.
      2. Else, if trello_board_name is set, infer "trello" (back-compat with
         pre-v5.29 onboards that only knew the Trello path).
      3. Else, return DEFAULT_BACKEND_TYPE ("native" since v6.3.0,
         "freeform" before v6.3.0).

    The caller is responsible for validating the result against
    VALID_BACKEND_TYPES before relying on it.
    """
    if backend_type:
        return backend_type
    if trello_board_name:
        return "trello"
    return DEFAULT_BACKEND_TYPE


# UC-12207: a project onboarded with onboard_project starts with the discovery gate in «warn», as
# discovery/SKILL.md promises for fresh projects. A project that already existed never comes
# through here — upgrade_project does not write settings.local.json — so it keeps «off».
NEW_PROJECT_DISCOVERY_GATE_MODE = "warn"


def build_onboard_local_settings(
    existing_local: str | None,
    *,
    backend_type: str,
    freeform_root: str = "",
    board_id: str = "",
    engine_version: str = "",
) -> str:
    """The `.claude/settings.local.json` content onboard_project hands to the client.

    Merges the canonical `specbox.*` block into `existing_local` (the multirepo satellite case)
    without overwriting anything the project already has: every key is only added when missing,
    including `specbox.discovery.gate_mode`.
    """
    try:
        local_data = json.loads(existing_local) if existing_local else {}
    except json.JSONDecodeError:
        local_data = {}
    if not isinstance(local_data, dict):
        local_data = {}

    specbox_block: dict[str, object] = {
        "backend_type": backend_type,
        "autopilot": {
            "level": "equilibrado",
            "image_budget_eur_per_feature": 5,
        },
    }
    if backend_type == "freeform" and freeform_root:
        specbox_block["freeform_root_absolute"] = freeform_root
    if backend_type == "trello" and board_id:
        specbox_block["trello_board_id"] = board_id
    if engine_version:
        specbox_block["engine_version_at_onboard"] = engine_version

    specbox = local_data.setdefault("specbox", {})
    for key, value in specbox_block.items():
        specbox.setdefault(key, value)
    discovery = specbox.setdefault("discovery", {})
    if isinstance(discovery, dict):
        discovery.setdefault("gate_mode", NEW_PROJECT_DISCOVERY_GATE_MODE)
    return json.dumps(local_data, indent=2, ensure_ascii=False)


def register_onboarding_tools(
    mcp: FastMCP,
    engine_path: Path,
    state_path: Path | None = None,
):

    @mcp.tool
    def detect_local_root_path() -> dict:
        """Declare the FreeForm path-resolution contract for the calling client.

        Returns the rules a Claude Code client must follow when configuring a
        FreeForm tracking backend. Because the MCP server may run remotely
        (on a VPS), it cannot observe the client's working directory: any
        relative path the client sends would be resolved against the server's
        own CWD and the tracking folder would land on the wrong filesystem.

        The contract surfaced here is the single source of truth used by:
          - the /app-init skill (Paso 1.5),
          - the freeform-path-guard PreToolUse hook (auto-rewrites relative
            paths to absolute via `git rev-parse --show-toplevel`),
          - the server-side FreeformBackend guard
            (rejects relative paths when SPECBOX_ENGINE_MCP_URL is set).

        Use this as a read-only handshake before calling set_auth_token or
        onboard_project with backend_type='freeform'. The tool does not
        write anywhere; it only reports the rules the caller must obey.

        Returns:
            dict with:
              is_remote_mcp: bool — whether SPECBOX_ENGINE_MCP_URL is set
                on the SERVER process. Note: the client must check the same
                env var on its own side; the two values can differ.
                Since UC-11101 it is True whenever the server runs on a remote
                transport (http/sse), which is what the hosted MCP does.
              mode: "content_only" (remote: no root_path, the board travels as
                items_content; see client_steps) or "disk" (local server).
              requires_absolute_path: bool — True for a local server, which
                needs the absolute path of the client's doc/tracking.
              default_relative_path: str — the conventional relative path
                ("doc/tracking") that should be resolved against the
                client's git toplevel.
              client_resolution_recipe: str — exact shell command the
                client should run to compute the absolute path.
              hook_helper: str — path to the JS helper that already
                implements this logic for Claude Code clients.
        """
        import os

        from ..transport import is_remote_transport

        # UC-11101: the server knows how it was started; SPECBOX_ENGINE_MCP_URL is a client
        # setting nobody sets on the VPS, so it answered "not remote" from the hosted server.
        if is_remote_transport() or os.environ.get("SPECBOX_ENGINE_MCP_URL", "").strip():
            return {
                "is_remote_mcp": True,
                "mode": "content_only",
                "requires_absolute_path": False,
                "default_relative_path": "doc/tracking",
                "client_steps": [
                    (
                        "set_auth_token(api_key='freeform', token='', backend_type='freeform') "
                        "without root_path"
                    ),
                    (
                        "setup_board(board_name) and save the returned items_content as "
                        "doc/tracking/items.json"
                    ),
                    (
                        "send the current doc/tracking/items.json as items_content in every "
                        "FreeForm tool call and save the items_content each mutation returns"
                    ),
                ],
                "summary": (
                    "This MCP server is remote: it cannot read or write the client's files. "
                    "Open the FreeForm session without root_path; the board lives in "
                    "doc/tracking/items.json of the client repo and travels as items_content."
                ),
            }

        return {
            "is_remote_mcp": False,
            "mode": "disk",
            "requires_absolute_path": True,
            "default_relative_path": "doc/tracking",
            "client_resolution_recipe": (
                'ABS_TRACKING="$(git rev-parse --show-toplevel)/doc/tracking"'
            ),
            "hook_helper": ".claude/hooks/lib/freeform-path.mjs",
            "summary": (
                "FreeForm tracking paths must be absolute on the client "
                "filesystem. Resolve 'doc/tracking' against `git rev-parse "
                "--show-toplevel` before calling set_auth_token or "
                "onboard_project. The freeform-path-guard hook does this "
                "automatically when invoked from Claude Code."
            ),
        }

    @mcp.tool
    def detect_project_stack(
        project_name: str = "",
        marker_files_present: list[str] | None = None,
        dep_files: dict[str, str] | None = None,
        feature_dirs_present: list[str] | None = None,
    ) -> dict:
        """Detect the technology stack and infrastructure of a project.

        **v6.0.1 — content-passing API**

        Does no filesystem I/O. The caller (skill or hook) is expected to
        scan the local repo and pass:

        * ``marker_files_present`` — sorted list of marker files that exist
          at the repo root (subset of ``["pubspec.yaml", "package.json",
          "go.mod", "pyproject.toml", "requirements.txt", ".clasp.json",
          "composer.json", "artisan"]``).
        * ``dep_files`` — mapping of dependency-file name (e.g. ``"package.json"``,
          ``"pubspec.yaml"``, ``"composer.json"``) to the file's UTF-8 content.
          Used to detect infra services and Laravel. Pass ``{}`` if none exist.

        Laravel (UC-15304) is detected before the other markers: ``composer.json``
        and ``artisan`` in ``marker_files_present`` and the ``composer.json``
        content in ``dep_files`` requiring ``laravel/framework`` (``require`` or
        ``require-dev``). Without that content it is not ``laravel``.
        * ``feature_dirs_present`` — sorted list of architectural marker
          directories that exist (subset of ``["lib/features", "lib/screens",
          "src/app", "src/pages", "src/components", "src", "app", "cmd",
          "internal"]``). Used to determine architecture pattern.
        * ``project_name`` — optional; if omitted, returned ``project_name``
          is empty.

        Returns stack name, infra services found, marker files detected, and
        architecture pattern.
        """
        markers = list(marker_files_present or [])
        deps = dict(dep_files or {})
        feature_dirs = set(feature_dirs_present or [])

        files_found: list[str] = []
        detected_stack = ""
        composer_text = deps.get("composer.json") if "composer.json" in markers else None
        if _is_laravel(composer_text if isinstance(composer_text, str) else None, "artisan" in markers):
            detected_stack = "laravel"
            files_found.extend(_LARAVEL_MARKERS)
        for marker, stack in _STACK_MARKERS.items():
            if marker in markers:
                files_found.append(marker)
                if not detected_stack:
                    detected_stack = stack

        pattern = "unknown"
        if detected_stack == "laravel":
            pattern = "laravel-app"
        elif detected_stack == "flutter":
            if "lib/features" in feature_dirs:
                pattern = "feature-first"
            elif "lib/screens" in feature_dirs:
                pattern = "screen-based"
            else:
                pattern = "default-flutter"
        elif detected_stack == "react":
            if "src/app" in feature_dirs:
                pattern = "next-app-router"
            elif "src/pages" in feature_dirs:
                pattern = "pages-router"
            elif "src/components" in feature_dirs:
                pattern = "component-based"
            else:
                pattern = "default-react"
        elif detected_stack == "python":
            if "src" in feature_dirs:
                pattern = "src-layout"
            elif "app" in feature_dirs:
                pattern = "app-layout"
            else:
                pattern = "flat-layout"
        elif detected_stack == "go":
            if "cmd" in feature_dirs and "internal" in feature_dirs:
                pattern = "clean-architecture"
            elif "cmd" in feature_dirs:
                pattern = "cmd-structure"
            elif "internal" in feature_dirs:
                pattern = "internal-structure"
            else:
                pattern = "flat-layout"
        elif detected_stack == "google-apps-script":
            pattern = "clasp-project"

        infra: set[str] = set()
        for content in deps.values():
            if not isinstance(content, str):
                continue
            haystack = content.lower()
            for keyword, service in _INFRA_KEYWORDS.items():
                if keyword in haystack:
                    infra.add(service)

        return {
            "project_name": project_name,
            "stack": detected_stack or "unknown",
            "infra": sorted(infra),
            "files_found": files_found,
            "architecture_pattern": pattern,
        }

    @mcp.tool
    async def get_onboarding_status(
        project_name: str,
        artifact_presence: dict[str, bool] | None = None,
        ctx: Context | None = None,
        dev_token: str = "",
    ) -> dict:
        """Check whether a project is already onboarded into the SpecBox Engine.

        **v6.0.1 — content-passing API**

        Does no client filesystem I/O. The caller is expected to scan the
        local repo and pass:

        * ``project_name`` — the repo directory name (used to look up
          registry membership).
        * ``artifact_presence`` — mapping of each artifact to a bool. Keys
          checked: ``"CLAUDE.md"``, ``".claude/settings.json"``,
          ``"team-config.json"``, ``".quality/"``, ``".quality/baselines/"``,
          ``".quality/evidence/"``, ``".quality/logs/"``, ``".quality/scripts/"``.
          Missing keys default to ``False``.

        Returns which onboarding artifacts exist and which are missing,
        plus whether the project is registered in the engine's internal
        state registry (which is on the MCP host, not the client).

        **Identity (UC-3802)**: the registry is shared by every session of
        this server, so the lookup needs to know who is asking — the native
        session's token or ``dev_token``. Without it the tool answers
        UNAUTHENTICATED and nothing else; with it, ``registered_in_engine``
        is true only for a project registered by you or bound to a native
        project you belong to.
        """
        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)

        checks_keys = (
            "CLAUDE.md",
            ".claude/settings.json",
            "team-config.json",
            ".quality/",
            ".quality/baselines/",
            ".quality/evidence/",
            ".quality/logs/",
            ".quality/scripts/",
        )
        presence = dict(artifact_presence or {})
        present = [k for k in checks_keys if presence.get(k, False)]
        missing = [k for k in checks_keys if not presence.get(k, False)]

        # The registry lookup runs on the MCP host and is scoped to the caller:
        # an entry the caller cannot see counts as "not registered" (UC-3802
        # AC-02/AC-03). The engine's own legacy `.quality/registry.json` is no
        # longer consulted — it describes the operator's machine, not a shared
        # index, and must never answer for another developer's project.
        registered = False
        if state_path:
            from .state import _read_registry

            entry = _read_registry(state_path).get("projects", {}).get(project_name)
            registered = entry is not None and scope.can_see(project_name, entry)

        fully_onboarded = len(missing) == 0 and registered

        return {
            "project_name": project_name,
            "fully_onboarded": fully_onboarded,
            "registered_in_engine": registered,
            "present": present,
            "missing": missing,
            "developer_id": scope.developer_id,
        }

    @mcp.tool
    async def list_onboarded_projects(ctx: Context | None = None, dev_token: str = "") -> dict:
        """List the projects registered in the SpecBox Engine ecosystem that are yours.

        The registry is shared by every session of this server, so the tool
        first resolves who is asking (UC-3802): the native session's token, or
        ``dev_token`` when the session is not native. Without an identity it
        answers UNAUTHENTICATED and returns no project at all (AC-01). With
        one, it returns only the projects you registered or that are bound to
        a native project you belong to, and only their public fields — never
        a description, a local path or another developer's repository (AC-02).

        Returns ``{developer_id, total, projects: [{name, stack, infra,
        registered_at, engine_version, ...}]}``.
        """
        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)

        visible: dict[str, dict] = {}
        if state_path:
            from .state import _read_registry

            visible = scope.visible(_read_registry(state_path).get("projects"))

        projects = [public_entry(name, entry) for name, entry in sorted(visible.items())]
        return {
            "developer_id": scope.developer_id,
            "total": len(projects),
            "projects": projects,
            "scope": (
                "Only projects registered by you or bound to a native project you are a "
                "member of are listed. Others are not visible from this identity."
            ),
        }

    @mcp.tool
    async def onboard_project(
        project: str,
        stack: str = "",
        infra: str = "",
        repo_url: str = "",
        developer_name: str = "Jesús Pérez",
        trello_board_name: str = "",
        backend_type: str = "",
        freeform_root_absolute: str = "",
        multirepo_role: str = "",
        orchestrator_project: str = "",
        native_project_id: str = "",
        dev_token: str = "",
        ctx: Context | None = None,
    ) -> dict:
        """Generate onboarding files for a new project and register it in the central index.

        **Identity (UC-3802)**: registering writes to the registry shared by every
        session of this server, so the call must be identified — through the
        native session's token or ``dev_token``. The entry is attributed to you
        (``registered_by``) and only you, or the members of its native project,
        will see it. A name already registered under another identity is refused.
        No free-text description or local path is stored.

        Args:
            project: Project name (e.g. 'escandallo-app').
            native_project_id: Optional canonical ``owner/repo`` of the native tenant this
                project tracks in. Members of that tenant then see the entry too.
            dev_token: Developer token when the current session is not native.
            stack: Technology stack (flutter, react, go, python, google-apps-script, laravel). Leave empty if unknown.
            infra: Comma-separated infra services (supabase, neon, stripe, etc.).
            repo_url: Git repository URL for reference.
            developer_name: Developer name for templates. Defaults to 'Jesús Pérez'.
            trello_board_name: Optional Trello board name. If provided, creates a SpecBox Engine board with workflow lists, custom fields, and labels via the Trello API.
            backend_type: Tracking backend selection. One of "freeform", "trello", "plane", "native". Defaults to "native" since v6.3.0 ("Native Default OAuth") — multi-developer shared tracking via Supabase + GitHub OAuth, recommended for any project that ships through the VSCode extension's sign-in flow. If "trello" and trello_board_name is set, creates the board. If empty AND trello_board_name is provided, "trello" is inferred for backward compatibility. Use "freeform" explicitly for solo / air-gapped projects (still first-class — see doc/runbooks/freeform-only-mode.md).
            freeform_root_absolute: Absolute path to the FreeForm tracking directory when backend_type="freeform". When omitted, defaults to "<repo_root>/doc/tracking" — but the caller is responsible for resolving <repo_root> client-side because the MCP server may run remotely (see PR-1). The /app-init skill handles this automatically.
            multirepo_role: Optional multi-repo role: 'orchestrator' or 'satellite'. Leave empty for standard single-repo projects (default). When 'satellite', the project inherits the board from the orchestrator and generates a settings.local.json with the orchestrator reference.
            orchestrator_project: Required when multirepo_role='satellite'. Name of the orchestrator project in the registry. Used to inherit the board_id and set the orchestrator path.
            ctx: MCP context (injected automatically). Required when trello_board_name is provided.

        Returns the CONTENT of each file that should be created in the project repo
        (CLAUDE.md, settings.json, team-config.json, quality-baseline.json).
        The user copies these files to their local project.
        Also registers the project in the central state registry.
        If trello_board_name is given, includes the board_id in the generated settings.

        Use to onboard a new project into the SpecBox Engine ecosystem with quality gates and agent teams."""
        # v6.3.0: backend_type selection. Default = native (Native Default OAuth)
        # unless legacy trello_board_name is provided (back-compat).
        # Pre-v6.3.0 (v5.29.0..v6.2.x) the default was "freeform"; existing
        # projects are unaffected because detect_backend() still falls back to
        # "freeform" when no explicit signal is present — only NEW onboards via
        # onboard_project() without an explicit backend_type get "native" now.
        backend_type = resolve_default_backend_type(backend_type, trello_board_name)
        if backend_type not in VALID_BACKEND_TYPES:
            return {
                "error": f"Invalid backend_type {backend_type!r}. "
                         f"Must be one of: {', '.join(sorted(VALID_BACKEND_TYPES))}.",
                "code": "INVALID_BACKEND_TYPE",
            }

        # UC-3802 AC-03: who is registering? No identity → no registration, no files.
        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)
        native_pid = (native_project_id or "").strip()
        if native_pid:
            try:
                native_pid = validate_project_id(native_pid)
            except InvalidProjectIdError as e:
                return {"error": str(e), "code": "INVALID_PROJECT_ID"}
        existing_entry: dict | None = None
        if state_path:
            from .state import _read_registry as _read_state_registry

            existing_entry = _read_state_registry(state_path).get("projects", {}).get(project)
            if existing_entry is not None and not scope.can_see(project, existing_entry):
                return name_taken_envelope(project)

        detected_stack = stack or "unknown"
        infra_list = [s.strip() for s in infra.split(",") if s.strip()] if infra else []
        roles = _STACK_ROLES.get(detected_stack, _STACK_ROLES.get("python", []))

        # Generate files from templates
        files, quality_dirs, warnings = _generate_onboarding_files(
            engine_path, project, detected_stack, infra_list, developer_name,
        )

        # Trello board setup (optional)
        board_id = ""
        board_url = ""
        if trello_board_name:
            if ctx is None:
                warnings.append(
                    "trello_board_name provided but no MCP context available — "
                    "board not created. Call setup_board separately."
                )
            else:
                try:
                    from .spec_driven import setup_board

                    board_result = await setup_board(trello_board_name, ctx)
                    if "error" in board_result:
                        warnings.append(f"Trello board creation failed: {board_result['error']}")
                    else:
                        board_id = board_result.get("board_id", "")
                        board_url = board_result.get("board_url", "")
                        logger.info(
                            "trello_board_created_during_onboarding",
                            project=project,
                            board_id=board_id,
                        )
                except Exception as e:  # noqa: BLE001 — el onboarding sigue sin tablero y lo avisa
                    warnings.append(f"Trello board creation failed: {e}")

        # Multi-repo: inherit board_id from orchestrator and generate settings.local.json
        multirepo_board_id = ""
        if multirepo_role == "satellite" and orchestrator_project:
            if state_path:
                try:
                    from .state import _read_registry

                    registry = _read_registry(state_path)
                    orch_entry = registry.get("projects", {}).get(orchestrator_project, {})
                    multirepo_board_id = orch_entry.get("trello_board_id", "")
                    if not board_id and multirepo_board_id:
                        board_id = multirepo_board_id
                except Exception as e:  # noqa: BLE001 — sin registro del orquestador, se avisa y sigue
                    warnings.append(f"Could not read orchestrator registry: {e}")

            # Generate settings.local.json with multi-repo config
            settings_local = {
                "multirepo": {
                    "enabled": True,
                    "role": "satellite",
                    "orchestrator": f"../{orchestrator_project}",
                },
            }
            if board_id:
                settings_local["boardId"] = board_id
            files[".claude/settings.local.json"] = json.dumps(
                settings_local, indent=2, ensure_ascii=False
            )

        elif multirepo_role == "orchestrator":
            # For orchestrator, just note the role — satellites config is manual
            pass

        # Inject board_id into settings if we got one
        if board_id and ".claude/settings.json" in files:
            try:
                settings = json.loads(files[".claude/settings.json"])
                settings.setdefault("trello", {})["board_id"] = board_id
                if board_url:
                    settings["trello"]["board_url"] = board_url
                files[".claude/settings.json"] = json.dumps(
                    settings, indent=2, ensure_ascii=False
                )
            except json.JSONDecodeError:
                warnings.append(
                    "Could not inject board_id into settings.json — "
                    f"add trello.board_id = {board_id!r} manually"
                )

        # v5.29.0: write the canonical specbox.* block into settings.local.json
        # so /prd, /plan, /implement etc. detect the backend without asking.
        # FreeForm requires an absolute path (BLOCKER fix from PR-1) — when the
        # caller did not provide one, leave it empty and surface a warning so
        # the /app-init skill can resolve it client-side.
        from pathlib import Path as _Path

        freeform_root = freeform_root_absolute.strip() if freeform_root_absolute else ""
        if backend_type == "freeform" and freeform_root and not _Path(freeform_root).is_absolute():
            warnings.append(
                f"freeform_root_absolute={freeform_root!r} is not absolute — "
                "ignored. Pass an absolute path or rely on /app-init to resolve it."
            )
            freeform_root = ""

        # Merge into settings.local.json if it already exists (multirepo case),
        # otherwise create a fresh one (UC-12207: with the discovery gate in «warn»).
        files[".claude/settings.local.json"] = build_onboard_local_settings(
            files.get(".claude/settings.local.json"),
            backend_type=backend_type,
            freeform_root=freeform_root,
            board_id=board_id,
            engine_version=_read_engine_version(engine_path),
        )
        # UC-12212: a FreeForm project onboarded from this version keeps the EP-20 policy with
        # origin «new» next to its board. Native writes it when the board is created.
        if backend_type == "freeform":
            from ..coordination.enforcement import POLICY_FILE, new_policy

            files[f"doc/tracking/{POLICY_FILE}"] = json.dumps(new_policy(), indent=2) + "\n"

        # Register in state registry
        registered = False
        current_engine_version = _read_engine_version(engine_path)
        if state_path:
            try:
                from .state import (
                    _ensure_project_dir,
                    _invalidate_cache,
                    _read_registry,
                    _write_meta,
                    _write_registry,
                )

                _ensure_project_dir(state_path, project)
                registry = _read_registry(state_path)
                registry_entry: dict = {
                    "stack": detected_stack,
                    "infra": infra_list,
                    "repo_url": repo_url,
                    "registered_at": datetime.now(UTC).isoformat(),
                    "engine_version": current_engine_version,
                }
                if board_id:
                    registry_entry["trello_board_id"] = board_id
                if multirepo_role:
                    registry_entry["multirepo_role"] = multirepo_role
                if orchestrator_project:
                    registry_entry["multirepo_group"] = orchestrator_project
                # UC-3802: re-onboarding your own project keeps its original
                # attribution and tenant binding; a fresh entry is yours.
                if existing_entry:
                    if existing_entry.get(REGISTERED_BY_FIELD):
                        registry_entry[REGISTERED_BY_FIELD] = existing_entry[REGISTERED_BY_FIELD]
                    if existing_entry.get(NATIVE_PROJECT_ID_FIELD) and not native_pid:
                        registry_entry[NATIVE_PROJECT_ID_FIELD] = existing_entry[NATIVE_PROJECT_ID_FIELD]
                stamp_owner(registry_entry, scope, native_pid)
                registry.setdefault("projects", {})[project] = registry_entry
                _write_registry(state_path, registry)

                project_dir = project_state_dir(state_path, project)
                meta: dict = {
                    "stack": detected_stack,
                    "infra": infra_list,
                    "repo_url": repo_url,
                    "registered_at": registry["projects"][project]["registered_at"],
                    "onboarded_by": developer_name,
                    "engine_version": current_engine_version,
                    # v6.0 (UC-D005 AC-05): capture the onboarding version for
                    # future upgrade_project calls to know which canonical docs
                    # are eligible for plantilla creation.
                    "engine_version_at_onboard": current_engine_version,
                    "mcp_version": MCP_VERSION,
                }
                if board_id:
                    meta["trello_board_id"] = board_id
                if multirepo_role:
                    meta["multirepo_role"] = multirepo_role
                if orchestrator_project:
                    meta["multirepo_group"] = orchestrator_project
                _write_meta(project_dir, meta)
                _invalidate_cache(state_path)
                registered = True
            except Exception as e:  # noqa: BLE001 — los ficheros se devuelven aunque el registro falle
                warnings.append(f"State registration failed: {e}")

        # v6.0 (UC-D005 AC-10): on a fresh onboard, every canonical doc with
        # introduced_in == current_engine_version (or earlier) becomes part
        # of the project. For onboard the relevant set is "all of them",
        # since engine_version_at_onboard == current. We still pass through
        # the helper for consistency with upgrade_project.
        now_iso = datetime.now(UTC).isoformat()
        canonical_docs_to_create, canonical_warnings = _collect_canonical_doc_templates(
            engine_path,
            engine_version_at_onboard=None,  # at onboard nothing is "new" — caller decides
            project=project,
            now_iso=now_iso,
        )
        if canonical_warnings:
            warnings.extend(canonical_warnings)

        result = {
            "project": project,
            "stack": detected_stack,
            "infra": infra_list,
            "roles": roles,
            "files": files,
            "quality_dirs_to_create": quality_dirs,
            "engine_version": current_engine_version,
            "engine_version_at_onboard": current_engine_version,
            "mcp_version": MCP_VERSION,
            "registered_in_state": registered,
            "canonical_docs_to_create": canonical_docs_to_create,  # v6.0
            "warnings": warnings if warnings else None,
            "instructions": (
                "Copy the files above to your project repo. "
                "Create the .quality/ directories listed in quality_dirs_to_create. "
                "The project has been registered in the central state index. "
                "(v6.0: canonical_docs_to_create is empty on fresh onboard — "
                "/app-init creates app_prd.md and app_spec.md plantillas, and "
                "/discovery creates app_market.md when invoked in bootstrap mode.)"
            ),
        }
        if board_id:
            result["trello_board_id"] = board_id
            result["trello_board_url"] = board_url
        # UC-816 (AC-17): onboarding to native registers the project but does
        # NOT populate the Postgres DB. Make that explicit so the user does not
        # expect the Cloud panel to show data that does not exist yet.
        if backend_type == "native":
            result["native_db_state"] = "empty"
            result["next_action"] = (
                "project registered, native DB empty — run switch_project_backend "
                "or import_spec to populate"
            )
        return result

    def _upgrade_project_impl(
        project: str,
        scope: CallerScope,
        claude_md_content: str | None = None,
        confirm_claude_md: bool = False,
    ) -> dict:
        """Body of ``upgrade_project`` once the caller is identified (UC-3802).

        Shared with ``upgrade_all_projects`` so a sweep resolves the identity
        once. A project the caller cannot see is answered exactly like a
        project that is not registered, listing only the caller's own names.

        The CLAUDE.md only changes in its template zones (UC-12209): it goes in
        ``files`` when the client sent its current content and there is
        something to write (``server/claude_md.py``).
        """
        if not state_path:
            return {"error": "State path not configured — cannot upgrade."}

        from .state import (
            _invalidate_cache,
            _read_meta,
            _read_registry,
            _write_meta,
            _write_registry,
        )

        registry = _read_registry(state_path)
        entry = registry.get("projects", {}).get(project)
        if entry is None or not scope.can_see(project, entry):
            return not_visible_envelope(project, scope, registry.get("projects"))

        # Read existing meta to preserve project config
        project_dir = project_state_dir(state_path, project)
        meta = _read_meta(project_dir)
        proj_info = registry["projects"][project]
        detected_stack = meta.get("stack", proj_info.get("stack", "unknown"))
        infra_list = meta.get("infra", proj_info.get("infra", []))
        developer_name = meta.get("onboarded_by", "Jesús Pérez")
        roles = _STACK_ROLES.get(detected_stack, _STACK_ROLES.get("python", []))

        # Regenerate files from current templates
        files, quality_dirs, warnings = _generate_onboarding_files(
            engine_path, project, detected_stack, infra_list, developer_name,
        )

        # UC-12209: the CLAUDE.md keeps the project's sections; only the template zones change.
        claude_md_report: dict | None = None
        if "CLAUDE.md" in files:
            from ..claude_md import claude_md_for_upgrade

            new_claude_md, claude_md_report = claude_md_for_upgrade(
                claude_md_content, files.pop("CLAUDE.md"), confirm=confirm_claude_md,
            )
            if new_claude_md is not None:
                files["CLAUDE.md"] = new_claude_md

        # Record version info (do NOT re-register)
        current_engine_version = _read_engine_version(engine_path)
        now = datetime.now(UTC).isoformat()

        # v6.0 (UC-D005 AC-05): preserve engine_version_at_onboard if it was
        # captured at onboard time. Pre-v6.0 projects won't have this field —
        # mark them as "unknown" (D-11 conservative policy). The user can
        # manually bump the field via .specbox-meta.json or settings.local.json
        # if they want to opt in to receiving newer canonical docs.
        engine_version_at_onboard = meta.get("engine_version_at_onboard")
        if engine_version_at_onboard is None:
            engine_version_at_onboard = "unknown"
            meta["engine_version_at_onboard"] = engine_version_at_onboard

        meta["engine_version"] = current_engine_version
        meta["mcp_version"] = MCP_VERSION
        meta["last_upgraded_at"] = now
        _write_meta(project_dir, meta)

        # v6.0 (UC-D005 AC-10/11): offer plantillas for canonical docs
        # introduced after engine_version_at_onboard. Caller is responsible
        # for NOT overwriting existing files. The "upgrade_project never
        # overwrites existing content" invariant is preserved — this only
        # offers new files to create.
        canonical_docs_to_create, canonical_warnings = _collect_canonical_doc_templates(
            engine_path,
            engine_version_at_onboard=engine_version_at_onboard,
            project=project,
            now_iso=now,
        )

        # Update engine_version in registry
        registry["projects"][project]["engine_version"] = current_engine_version
        _write_registry(state_path, registry)
        _invalidate_cache(state_path)

        # E2E gap detection hint
        e2e_alignment = {
            "action": "run get_e2e_gap_report with the project path to detect E2E gaps",
            "reason": (
                "v5.12.0+ requires HTML Evidence Reports for all stacks. "
                "UCs in Review/Done without E2E evidence need backfill."
            ),
            "tool": "get_e2e_gap_report",
            "args": {"project_path": "<project repo path>", "project": project},
        }

        # Visual identity alignment hint
        visual_alignment = {
            "action": "run get_visual_gap_report with the project path to detect visual identity gaps",
            "reason": (
                "v5.14.0+ supports /visual-setup for brand kit + Stitch Design System + VEG base. "
                "Projects using Stitch without a brand kit get inconsistent designs."
            ),
            "tool": "get_visual_gap_report",
            "args": {"project_path": "<project repo path>"},
        }

        # Settings matcher migration hint (v5.19+)
        settings_migration = {
            "action": "CRITICAL: replace .claude/settings.json — matcher format has changed",
            "reason": (
                "Pre-v5.19 settings used {tool_name: ...} objects for matcher. "
                "Claude Code expects matcher as a string. Old format causes: "
                "'Settings file failed to parse' — ALL hooks and permissions disabled."
            ),
            "fix": "The new settings.json in files above uses the correct string matcher format.",
        }

        # v6.0 (UC-D005 AC-10): hint for the caller about new canonical docs
        # that may need to be created in the project repo. The hint is
        # advisory — the caller (Claude Code agent invoking upgrade_project)
        # must verify the file doesn't already exist before writing the
        # plantilla content. This preserves the "never overwrite" invariant.
        discovery_alignment = {
            "action": (
                "v6.0 introduces canonical doc(s) not present at this project's "
                "onboard version. Copy each entry from canonical_docs_to_create "
                "ONLY IF the target path does not already exist in the project repo."
            ),
            "reason": (
                f"engine_version_at_onboard={engine_version_at_onboard!r}; "
                "any canonical doc introduced after this version is offered."
            ),
            "invariant": (
                "upgrade_project NEVER overwrites existing files. Plantillas "
                "are 'template-pristine' — the hook and /app-sync respect this "
                "marker until /discovery or /app-init fill in the first zone."
            ),
            "next_steps": (
                "After copying app_market.md plantilla (if offered), the user "
                "can run /discovery <feature> to enter bootstrap mode and fill "
                "in ICPs + JTBDs + NSM."
            ),
        }

        # v6.5.0 — Stitch native chain migration hint. Loud advisory for
        # projects still on inline_prefix_v1 because v7.0 cuts it over.
        meta_stitch = meta.get("stitch") if isinstance(meta.get("stitch"), dict) else {}
        stitch_contract = meta_stitch.get("contract") if meta_stitch else None
        stitch_migration_alignment = {
            "action": (
                "Run /visual-setup --migrate-stitch in the project repo to "
                "plan the Stitch native-chain migration. The skill calls "
                "detect_stitch_migration_case + migrate_project_to_native_v2 "
                "and walks you through the recipe (cases A-F)."
            ),
            "reason": (
                f"stitch.contract recorded in meta.json is {stitch_contract!r}. "
                "v6.4.0+ ships the native Material 3 chain; v7.0 will remove "
                "inline_prefix_v1 entirely. Earlier migration = smoother cutover."
            ),
            "current_contract": stitch_contract,
            "target_contract": "native_v2",
            "cutover_release": "v7.0",
            "tools": [
                "detect_stitch_migration_case",
                "migrate_project_to_native_v2",
            ],
            "doc": "doc/migrations/v7_stitch_native_chain.md",
            "skippable_if": (
                "stitch.contract is already 'native_v2' (case A) or the "
                "project does not use Stitch."
            ),
        }

        all_warnings = (warnings if warnings else []) + (canonical_warnings or [])

        return {
            "project": project,
            "stack": detected_stack,
            "infra": infra_list,
            "roles": roles,
            "files": files,
            "claude_md": claude_md_report,  # UC-12209
            "quality_dirs_to_create": quality_dirs,
            "engine_version": current_engine_version,
            "engine_version_at_onboard": engine_version_at_onboard,
            "mcp_version": MCP_VERSION,
            "upgraded_at": now,
            "canonical_docs_to_create": canonical_docs_to_create,  # v6.0
            "warnings": all_warnings if all_warnings else None,
            "e2e_alignment": e2e_alignment,
            "visual_alignment": visual_alignment,
            "settings_migration": settings_migration,
            "discovery_alignment": discovery_alignment,  # v6.0
            "stitch_migration_alignment": stitch_migration_alignment,  # v6.5
            "stitch_contract": stitch_contract,  # surfaced for version_matrix
            "instructions": (
                "IMPORTANT: Replace .claude/settings.json FIRST — the old matcher format "
                "was broken (object instead of string) and caused Claude Code to ignore all "
                "hooks and permissions. Copy all files above to your project repo. "
                "CLAUDE.md (UC-12209): it is in files only when claude_md says merged, applied or "
                "created; with proposal, show sections_leaving to the person and repeat with "
                "confirm_claude_md=true if they agree. "
                "Then run get_e2e_gap_report and get_visual_gap_report on the project to detect "
                "E2E evidence gaps and visual identity gaps respectively. "
                "v6.0: review canonical_docs_to_create — for each entry, write the content "
                "to its path ONLY IF the file doesn't already exist (preserves the invariant). "
                "engine_version_at_onboard is now tracked in meta.json (UC-D005). "
                "v6.5: review stitch_migration_alignment — if your project uses Stitch and "
                "is still on inline_prefix_v1, run /visual-setup --migrate-stitch to plan "
                "the move to native_v2 before v7.0 cuts the legacy contract over."
            ),
        }

    @mcp.tool
    async def upgrade_project(
        project: str,
        ctx: Context | None = None,
        dev_token: str = "",
        claude_md_content: str | None = None,
        confirm_claude_md: bool = False,
    ) -> dict:
        """Regenerate onboarding files for an existing project using current engine templates.

        Args:
            project: Project name (must be already registered — by you, or bound
                to a native project you belong to; UC-3802).
            dev_token: Developer token when the current session is not native.
            claude_md_content: The project's current CLAUDE.md ("" if it has none).
                Only the template zones change (UC-12209); without it the CLAUDE.md
                is left out of ``files``.
            confirm_claude_md: Apply the proposal for a CLAUDE.md without zone
                markers, after showing the person ``claude_md.sections_leaving``.

        Reads existing meta (stack, infra, repo_url, developer_name) from
        the state registry, then regenerates the onboarding files (settings.json,
        team-config.json, quality-baseline.json) with the current engine templates;
        of CLAUDE.md, only the template zones (``claude_md`` says what changed).
        Records the engine and MCP version used.
        Does NOT re-register the project. Without an identity the tool answers
        UNAUTHENTICATED; a project that is not yours is reported as not registered.

        Use when the engine has been updated with new templates and you need
        to refresh a project's configuration files."""
        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)
        return _upgrade_project_impl(project, scope, claude_md_content, confirm_claude_md)

    @mcp.tool
    async def upgrade_all_projects(ctx: Context | None = None, dev_token: str = "") -> dict:
        """Upgrade all YOUR registered projects to the current engine templates in one call.

        Regenerates onboarding files for every project in the central registry
        that is visible to your identity (UC-3802) using current engine
        templates. Records engine and MCP version for each. Returns per-project
        results so the user can copy files for each project. CLAUDE.md is left
        out (``claude_md.status = content_required``): upgrade it per project with
        upgrade_project and its claude_md_content (UC-12209).

        Use when the engine has been updated and you want to refresh ALL projects at once."""
        if not state_path:
            return {"error": "State path not configured — cannot upgrade."}

        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)

        from .state import _read_registry

        registry = _read_registry(state_path)
        project_names = scope.visible_names(registry.get("projects"))

        if not project_names:
            return {"error": "No projects registered for your identity.", "projects": []}

        results: list[dict] = []
        succeeded = 0
        failed = 0

        for proj in project_names:
            result = _upgrade_project_impl(proj, scope)
            if "error" in result:
                failed += 1
            else:
                succeeded += 1
            results.append(result)

        return {
            "total": len(project_names),
            "succeeded": succeeded,
            "failed": failed,
            "engine_version": _read_engine_version(engine_path),
            "mcp_version": MCP_VERSION,
            "results": results,
        }

    @mcp.tool
    async def get_version_matrix(ctx: Context | None = None, dev_token: str = "") -> dict:
        """Show YOUR projects vs current engine version to identify which need upgrading.

        Returns a matrix of project name, current engine_version, current mcp_version,
        last_upgraded_at, and whether the project needs an upgrade (its recorded version
        differs from the running engine version). Only projects visible to your
        identity are listed (UC-3802); without an identity the tool answers
        UNAUTHENTICATED.

        Use to quickly see which projects are outdated and need upgrade_project."""
        if not state_path:
            return {"error": "State path not configured."}

        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)

        from .state import _read_meta, _read_registry

        registry = _read_registry(state_path)
        current_engine = _read_engine_version(engine_path)
        current_mcp = MCP_VERSION

        projects: list[dict] = []
        needs_upgrade_count = 0

        stitch_contract_counts: dict[str, int] = {}
        for proj_name in scope.visible_names(registry.get("projects")):
            try:
                project_dir = project_state_dir(state_path, proj_name)
            except InvalidProjectNameError:
                continue
            meta = _read_meta(project_dir)

            proj_engine = meta.get("engine_version", "unknown")
            proj_mcp = meta.get("mcp_version", "unknown")
            needs_upgrade = proj_engine != current_engine or proj_mcp != current_mcp

            if needs_upgrade:
                needs_upgrade_count += 1

            # v6.5 — Stitch contract column.
            stitch_meta = meta.get("stitch") if isinstance(meta.get("stitch"), dict) else {}
            stitch_contract = stitch_meta.get("contract") if stitch_meta else None
            if stitch_contract is None:
                # Pre-v6.4 projects with Stitch wired but no contract field are
                # implicitly on the legacy contract. Without any stitch
                # configuration we treat them as not_applicable.
                if stitch_meta and ("projectId" in stitch_meta or "design_md" in (meta or {})):
                    stitch_contract_value = "inline_prefix_v1"
                else:
                    stitch_contract_value = "not_applicable"
            elif stitch_contract in {"native_v2", "inline_prefix_v1"}:
                stitch_contract_value = stitch_contract
            else:
                stitch_contract_value = "unknown"
            stitch_contract_counts[stitch_contract_value] = (
                stitch_contract_counts.get(stitch_contract_value, 0) + 1
            )

            projects.append({
                "project": proj_name,
                "engine_version": proj_engine,
                "mcp_version": proj_mcp,
                "last_upgraded_at": meta.get("last_upgraded_at", "never"),
                "stack": meta.get("stack", "unknown"),
                "stitch_contract": stitch_contract_value,
                "needs_upgrade": needs_upgrade,
            })

        legacy_contract_count = stitch_contract_counts.get("inline_prefix_v1", 0)
        return {
            "current_engine_version": current_engine,
            "current_mcp_version": current_mcp,
            "total_projects": len(projects),
            "needs_upgrade": needs_upgrade_count,
            "up_to_date": len(projects) - needs_upgrade_count,
            "stitch_contract_summary": stitch_contract_counts,
            "projects": projects,
            "e2e_gap_hint": (
                "After upgrading, run get_e2e_gap_report on each project to detect "
                "UCs without E2E evidence and generate a backfill testing plan. "
                "v5.12.0+ requires HTML Evidence Reports for all active stacks."
            ),
            "visual_gap_hint": (
                "After upgrading, run get_visual_gap_report on each project to detect "
                "missing brand kit, Stitch Design System, or VEG base configuration. "
                "v5.14.0+ supports /visual-setup for consistent design identity."
            ),
            "stitch_migration_hint": (
                f"{legacy_contract_count} project(s) still on stitch.contract=inline_prefix_v1. "
                "Run /visual-setup --migrate-stitch on each to plan the move to native_v2 "
                "before v7.0 cuts the legacy contract over. See doc/migrations/v7_stitch_native_chain.md."
            ) if legacy_contract_count > 0 else (
                "No projects on the legacy Stitch contract — safe for the v7.0 cutover."
            ),
        }

    @mcp.tool
    def get_onboarding_wizard() -> dict:
        """Get the interactive onboarding wizard questions when onboard_project is called without params.

        Returns a structured list of questions, each with an explanation, field name,
        type, and default value. The client/skill uses these to guide the user through
        onboarding step by step.

        When the user provides all params directly to onboard_project, this wizard
        is skipped (retrocompatibility). If the user answers "no" to all optional
        questions, a minimal config is generated.

        Use when starting onboard_project without knowing the project details upfront."""
        return {
            "wizard": True,
            "title": "Wizard de Onboarding — SpecBox Engine",
            "description": (
                "Vamos a configurar tu proyecto paso a paso. "
                "Cada pregunta incluye una explicacion de para que sirve."
            ),
            "questions": [
                {
                    "field": "project",
                    "question": "Nombre del proyecto (ej: 'mi-app', 'escandallo-app')",
                    "explanation": "Identificador unico del proyecto en el Engine. Se usa para registry, baselines y evidencia.",
                    "type": "string",
                    "required": True,
                    "default": "",
                },
                {
                    "field": "stack",
                    "question": "Stack tecnologico (flutter, react, go, python, google-apps-script, laravel)",
                    "explanation": "Define que patrones de arquitectura, agentes especializados y quality gates se aplican.",
                    "type": "choice",
                    "required": False,
                    "options": ["flutter", "react", "go", "python", "google-apps-script", "laravel"],
                    "default": "unknown",
                },
                {
                    "field": "infra",
                    "question": "Servicios de infraestructura (supabase, neon, stripe, firebase, n8n) separados por coma",
                    "explanation": "Habilita patrones especificos de infra y configura integraciones en el CLAUDE.md generado.",
                    "type": "string",
                    "required": False,
                    "default": "",
                },
                {
                    "field": "repo_url",
                    "question": "URL del repositorio Git (ej: https://github.com/user/repo)",
                    "explanation": "Se registra como referencia. Usado por /implement para crear PRs y por el dashboard.",
                    "type": "string",
                    "required": False,
                    "default": "",
                },
                {
                    "field": "developer_name",
                    "question": "Nombre del desarrollador principal",
                    "explanation": "Se incluye en templates y evidencia generada. Identifica quien onboardeo el proyecto.",
                    "type": "string",
                    "required": False,
                    "default": "Jesus Perez",
                },
                {
                    "field": "trello_board_name",
                    "question": "Nombre del board Trello/Plane (dejar vacio si no usas spec-driven)",
                    "explanation": "Si se proporciona, crea un board con listas de workflow (Backlog, In Progress, Done, etc.) y custom fields.",
                    "type": "string",
                    "required": False,
                    "default": "",
                },
            ],
            "minimal_config_note": (
                "Si no sabes las respuestas, puedes dejar todo en blanco excepto el nombre. "
                "Se generara una config minima que puedes enriquecer despues con upgrade_project."
            ),
        }

    @mcp.tool
    def get_visual_gap_report(
        settings_local_json_content: str | None = None,
        artifact_presence: dict[str, bool] | None = None,
        has_design_htmls: bool = False,
        has_veg_base_files: bool = False,
        code_files: dict[str, str] | None = None,
        system_tokens_content: str | None = None,
        system_tokens_path: str | None = None,
        ctx: Context | None = None,
    ) -> dict:
        """Scan a project for missing visual identity artifacts and report gaps.

        **v6.0.1 — content-passing API**

        Does no filesystem I/O. The caller (skill or hook) is expected to:

        * Read ``.claude/settings.local.json`` and pass its raw content via
          ``settings_local_json_content`` (or ``None`` if missing).
        * Build ``artifact_presence`` from ``Path.is_file()`` checks for:
          ``"doc/brand/brand_kit/SKILL.md"``,
          ``"doc/brand/brand_kit/variables.css"``,
          ``"doc/brand/brand_kit/tailwind.config.js"``,
          ``"doc/brand/brand_kit/light.md"``,
          ``"doc/brand/brand_kit/dark.md"``,
          ``"doc/design/stitch-prompt-template.md"``.
        * Pass ``has_design_htmls=True`` if ``doc/design/**/*.html`` matches
          anything, ``has_veg_base_files=True`` if ``doc/veg/base/**/*.md``
          matches anything.

        **US-49 · UC-4902 — design gaps in code.** Pass the UI files of an
        implementation as ``code_files`` ({relpath: content}) and the
        project's ``design-system.tokens.json`` as ``system_tokens_content``
        (+ ``system_tokens_path``). The report gains ``design_gaps``: every
        colour written directly, font outside the system, weight above the
        system maximum and gradient, with ``file:line`` and what to do, plus
        ``design_gate`` = ``pass`` (0 findings, no warnings) or ``block``.
        With system tokens, the brand-kit artifacts count as present: the
        system replaces a separate brand kit (UC-4901).

        Returns a structured report with coverage percentage, missing
        artifacts, and recommended actions. Projects not using Stitch at all
        get a clean ``status="not_applicable"``.
        """
        tokens = None
        tokens_error: str | None = None
        if system_tokens_content is not None:
            try:
                tokens = parse_system_tokens(system_tokens_content, source=system_tokens_path)
            except SystemTokensError as exc:
                tokens_error = str(exc)

        settings: dict = {}
        if settings_local_json_content and settings_local_json_content.strip():
            try:
                settings = json.loads(settings_local_json_content)
            except json.JSONDecodeError:
                settings = {}

        stitch_cfg = settings.get("stitch") or {}
        has_any_stitch = bool(stitch_cfg.get("projectId"))
        uses_stitch = has_any_stitch or bool(has_design_htmls)

        presence = dict(artifact_presence or {})

        def _is(path_key: str) -> bool:
            # With system tokens, the separate brand kit is not needed (UC-4901).
            if tokens is not None and path_key.startswith("doc/brand/brand_kit/"):
                return True
            return bool(presence.get(path_key, False))

        artifacts = {
            "brand_kit_skill": {
                "path": "doc/brand/brand_kit/SKILL.md",
                "exists": _is("doc/brand/brand_kit/SKILL.md"),
                "category": "brand_kit",
                "description": "Brand summary for sub-agents (~600 tokens)",
            },
            "brand_kit_variables": {
                "path": "doc/brand/brand_kit/variables.css",
                "exists": _is("doc/brand/brand_kit/variables.css"),
                "category": "brand_kit",
                "description": "CSS custom properties (light + dark tokens)",
            },
            "brand_kit_tailwind": {
                "path": "doc/brand/brand_kit/tailwind.config.js",
                "exists": _is("doc/brand/brand_kit/tailwind.config.js"),
                "category": "brand_kit",
                "description": "Tailwind config using CSS variables",
            },
            "brand_kit_light": {
                "path": "doc/brand/brand_kit/light.md",
                "exists": _is("doc/brand/brand_kit/light.md"),
                "category": "brand_kit",
                "description": "Light theme specifications",
            },
            "brand_kit_dark": {
                "path": "doc/brand/brand_kit/dark.md",
                "exists": _is("doc/brand/brand_kit/dark.md"),
                "category": "brand_kit",
                "description": "Dark theme specifications",
            },
            "stitch_project_id": {
                "path": ".claude/settings.local.json → stitch.projectId",
                "exists": bool(stitch_cfg.get("projectId")),
                "category": "stitch",
                "description": "Stitch project created and configured",
            },
            "stitch_design_system": {
                "path": ".claude/settings.local.json → stitch.designSystemAssetId",
                "exists": bool(stitch_cfg.get("designSystemAssetId")),
                "category": "stitch",
                "description": "Stitch Design System with brand tokens applied",
            },
            "veg_base": {
                "path": "doc/veg/base/*.md",
                "exists": bool(has_veg_base_files),
                "category": "veg",
                "description": "VEG base with visual directives for all features",
            },
            "prompt_template": {
                "path": "doc/design/stitch-prompt-template.md",
                "exists": _is("doc/design/stitch-prompt-template.md"),
                "category": "prompt",
                "description": "Reusable prompt structure for Stitch generation",
            },
            "multi_form_factor": {
                "path": ".claude/settings.local.json → stitch.multiFormFactor",
                "exists": bool(stitch_cfg.get("multiFormFactor")),
                "category": "config",
                "description": "Multi-form-factor enabled (DESKTOP + TABLET + MOBILE)",
            },
        }

        total = len(artifacts)
        present = sum(1 for a in artifacts.values() if a["exists"])
        missing = [
            {"artifact": k, "path": v["path"], "description": v["description"]}
            for k, v in artifacts.items()
            if not v["exists"]
        ]

        coverage_pct = round((present / total) * 100) if total > 0 else 0

        # --- Category summaries ---
        categories = {}
        for a in artifacts.values():
            cat = a["category"]
            if cat not in categories:
                categories[cat] = {"total": 0, "present": 0}
            categories[cat]["total"] += 1
            if a["exists"]:
                categories[cat]["present"] += 1

        # --- Determine status ---
        if coverage_pct == 100:
            status = "complete"
            action = "No action needed — visual identity is fully configured."
        elif coverage_pct == 0 and not uses_stitch:
            status = "not_applicable"
            action = (
                "Project does not use Stitch. Run /visual-setup if you want to "
                "add design system capabilities."
            )
        elif coverage_pct == 0 and uses_stitch:
            status = "missing"
            action = (
                "Project uses Stitch but has NO visual identity configured. "
                "Run /visual-setup to create brand kit, Design System, VEG base, "
                "and prompt template from scratch."
            )
        else:
            status = "partial"
            missing_cats = [
                cat for cat, info in categories.items()
                if info["present"] < info["total"]
            ]
            action = (
                f"Visual identity partially configured ({coverage_pct}%). "
                f"Missing in: {', '.join(missing_cats)}. "
                "Run /visual-setup — it will detect existing artifacts and complete "
                "only what's missing."
            )

        # --- Human-friendly summary ---
        summary_lines = [
            f"Visual Identity: {coverage_pct}% ({present}/{total} artifacts)",
            f"Status: {status.upper()}",
        ]
        if uses_stitch:
            summary_lines.append(f"Stitch: {'configured' if has_any_stitch else 'HTML designs found but no project config'}")
        if missing:
            summary_lines.append(f"Missing: {', '.join(m['artifact'] for m in missing[:5])}")
            if len(missing) > 5:
                summary_lines.append(f"  ...and {len(missing) - 5} more")
        summary_lines.append(f"Action: {action}")

        design: dict | None = None
        if code_files is not None:
            if tokens is not None:
                design = design_gap_report(
                    code_files, DesignSystemRules.from_tokens(tokens), system_path=system_tokens_path
                )
            else:
                locale = extract_locale_from_ctx(ctx) if ctx is not None else "en"
                design = {
                    "status": "not_applicable",
                    "gate": "pass",
                    "total": 0,
                    "findings": [],
                    "warnings": [
                        f"SYSTEM_TOKENS_INVALID: {tokens_error}"
                        if tokens_error
                        else system_tokens_notice(locale)["message"]
                    ],
                }
            summary_lines.append(
                f"Design gate: {design['gate'].upper()} ({design['total']} gap(s) in code)"
            )

        report: dict = {
            "uses_stitch": uses_stitch,
            "status": status,
            "coverage": {
                "total": total,
                "present": present,
                "missing_count": len(missing),
                "coverage_pct": coverage_pct,
            },
            "categories": {
                cat: f"{info['present']}/{info['total']}"
                for cat, info in categories.items()
            },
            "artifacts": {
                k: {"exists": v["exists"], "path": v["path"]}
                for k, v in artifacts.items()
            },
            "missing": missing if missing else None,
            "action": action,
            "summary": "\n".join(summary_lines),
        }
        if tokens is not None:
            report["system_tokens"] = {"found": True, **tokens.describe()}
        if design is not None:
            report["design_gaps"] = design
            report["design_gate"] = design["gate"]
        return report

    @mcp.tool
    async def archive_project(project: str, ctx: Context | None = None, dev_token: str = "") -> dict:
        """Archive a project by setting its status to 'archived' in the state registry.

        Args:
            project: Project name (must be already registered — by you, or bound
                to a native project you belong to; UC-3802).
            dev_token: Developer token when the current session is not native.

        Reads the project meta, sets status to 'archived' and records
        the archived_at timestamp. The project remains in the registry
        but is marked as inactive. Without an identity the tool answers
        UNAUTHENTICATED; a project that is not yours is reported as not registered.

        Use when a project is no longer actively developed and should
        be excluded from upgrade sweeps and dashboards."""
        if not state_path:
            return {"error": "State path not configured — cannot archive."}

        try:
            scope = await resolve_caller_scope(ctx, token=dev_token)
        except UnauthenticatedError:
            return unauthenticated_envelope(ctx)

        from .state import (
            _invalidate_cache,
            _read_meta,
            _read_registry,
            _write_meta,
            _write_registry,
        )

        registry = _read_registry(state_path)
        entry = registry.get("projects", {}).get(project)
        if entry is None or not scope.can_see(project, entry):
            return not_visible_envelope(project, scope, registry.get("projects"))

        now = datetime.now(UTC).isoformat()

        # Update project meta
        project_dir = project_state_dir(state_path, project)
        meta = _read_meta(project_dir)
        meta["status"] = "archived"
        meta["archived_at"] = now
        _write_meta(project_dir, meta)

        # Update registry entry
        registry["projects"][project]["status"] = "archived"
        registry["projects"][project]["archived_at"] = now
        _write_registry(state_path, registry)
        _invalidate_cache(state_path)

        logger.info("project_archived", project=project, archived_at=now)

        return {
            "project": project,
            "status": "archived",
        }
