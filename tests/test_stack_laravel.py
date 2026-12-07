"""UC-15304: Laravel es un stack oficial del engine.

- AC-01: `get_supported_stacks` devuelve `laravel` con sus documentos.
- AC-02: un proyecto con el manifiesto de Composer que requiere `laravel/framework` y con `artisan` se
  detecta como `laravel`, también si trae `package.json`; sin `laravel/framework`, no. Igual con disco y
  con contenido. Casos límite: `laravel/framework` `^11` y un `composer.json` roto (no lanza).
- AC-03: el onboarding de `laravel` nombra el stack y sus hooks (Pint, PHPStan con Larastan) y la línea
  base lleva sus órdenes. Caso límite: Pest usa `php artisan test`, como PHPUnit.
- AC-06: `laravel` en la matriz de la versión, en el asistente de onboarding y en el texto del MCP.

    uv run pytest tests/test_stack_laravel.py
"""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest
import yaml
from fastmcp import FastMCP

from server.benchmark_generator import _categorize_stack
from server.tools.onboarding import (
    _STACK_ROLES,
    _detect_stack,
    _generate_onboarding_files,
    register_onboarding_tools,
)

ENGINE = Path(__file__).resolve().parent.parent
STACKS = ("flutter", "react", "go", "python", "google-apps-script", "laravel")
LARAVEL_DOCS = {"overview.md", "folder-structure.md", "patterns.md", "testing-strategy.md", "ci-local.md"}


def _composer(require: dict | None = None, require_dev: dict | None = None) -> str:
    data: dict[str, Any] = {"name": "demo/api", "require": {"php": "^8.2", **(require or {})}}
    if require_dev is not None:
        data["require-dev"] = require_dev
    return json.dumps(data, indent=4)


def _project(tmp_path: Path, files: dict[str, str]) -> Path:
    for name, content in files.items():
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    return tmp_path


@pytest.fixture
def tools(tmp_path):
    from server.tools.engine import register_engine_tools

    mcp = FastMCP(name="test-stack-laravel")
    register_onboarding_tools(mcp, engine_path=ENGINE, state_path=tmp_path / "state")
    register_engine_tools(mcp, engine_path=ENGINE)

    async def gather() -> dict[str, Any]:
        names = ("detect_project_stack", "get_onboarding_wizard", "get_supported_stacks")
        return {n: (await mcp.get_tool(n)).fn for n in names}

    return asyncio.run(gather())


def _by_content(tools, files: dict[str, str]) -> dict:
    """La detección que recibe el contenido: marcadores presentes y el texto de los manifiestos."""
    return tools["detect_project_stack"](
        project_name="demo",
        marker_files_present=sorted(files),
        dep_files={n: c for n, c in files.items() if n in ("composer.json", "package.json")},
        feature_dirs_present=[],
    )


LARAVEL_12 = {"composer.json": _composer({"laravel/framework": "^12.0"}), "artisan": "#!/usr/bin/env php\n"}


# ── AC-02: detección con disco y con contenido ──────────────────────────


@pytest.mark.parametrize("extra", [{}, {"package.json": '{"name": "demo", "devDependencies": {"vite": "^7"}}'}])
def test_ac02_composer_with_laravel_and_artisan_is_laravel_also_with_package_json(tmp_path, tools, extra):
    files = {**LARAVEL_12, **extra}
    disk = _detect_stack(_project(tmp_path, files))
    content = _by_content(tools, files)
    for result in (disk, content):
        assert result["stack"] == "laravel"
        assert result["architecture_pattern"] == "laravel-app"
        assert {"composer.json", "artisan"} <= set(result["files_found"])


def test_ac02_laravel_in_require_dev_counts(tmp_path, tools):
    files = {"composer.json": _composer(require_dev={"laravel/framework": "^12.0"}), "artisan": ""}
    assert _detect_stack(_project(tmp_path, files))["stack"] == "laravel"
    assert _by_content(tools, files)["stack"] == "laravel"


def test_ac02_composer_without_laravel_is_not_laravel(tmp_path, tools):
    files = {
        "composer.json": _composer({"symfony/console": "^7.0"}),
        "artisan": "",
        "package.json": '{"name": "demo"}',
    }
    disk = _detect_stack(_project(tmp_path, files))
    content = _by_content(tools, files)
    for result in (disk, content):
        assert result["stack"] == "react"  # el manifiesto de npm decide, como antes


def test_ac02_laravel_without_artisan_is_not_laravel(tmp_path, tools):
    files = {"composer.json": LARAVEL_12["composer.json"]}
    assert _detect_stack(_project(tmp_path, files))["stack"] == "unknown"
    assert _by_content(tools, files)["stack"] == "unknown"


def test_ac02_content_detection_needs_the_composer_text(tools):
    """Con `composer.json` y `artisan` en los marcadores pero sin el texto del manifiesto no se adivina."""
    result = tools["detect_project_stack"](marker_files_present=["artisan", "composer.json"], dep_files={})
    assert result["stack"] == "unknown"


def test_laravel_11_y_composer_json_roto(tmp_path, tools):
    """Caso límite: la detección no depende de la versión y un manifiesto roto no lanza."""
    eleven = {"composer.json": _composer({"laravel/framework": "^11.31"}), "artisan": ""}
    assert _detect_stack(_project(tmp_path / "once", eleven))["stack"] == "laravel"
    assert _by_content(tools, eleven)["stack"] == "laravel"

    for broken in ('{"require": {"laravel/framework": "^12.0"', "[]", '{"require": ["laravel/framework"]}', ""):
        files = {"composer.json": broken, "artisan": "", "package.json": '{"name": "demo"}'}
        assert _detect_stack(_project(tmp_path / f"roto{len(broken)}", files))["stack"] == "react"
        assert _by_content(tools, files)["stack"] == "react"


# ── AC-01: guía y get_supported_stacks ──────────────────────────────────


def test_ac01_get_supported_stacks_returns_laravel_with_its_docs(tools):
    stacks = {s["stack"]: s for s in tools["get_supported_stacks"]()}
    assert "laravel" in stacks
    assert LARAVEL_DOCS <= set(stacks["laravel"]["docs"])


def test_ac01_the_guide_covers_what_the_criterion_lists():
    text = "\n".join((ENGINE / "architecture" / "laravel" / d).read_text(encoding="utf-8") for d in LARAVEL_DOCS)
    for topic in (
        "Form Request", "Resource", "Eloquent", "with(", "down()", "Policy", "Gate::", "Sanctum",
        "queue:work", "schedule", "Scramble", "Validator::make", "Schema::hasTable", "RefreshDatabase",
        "PostgreSQL", "Pint", "Larastan", "pcov", "Infection", "LARAVEL_PARALLEL_TESTING",
    ):
        assert topic in text, topic


# ── AC-03: onboarding y línea base ──────────────────────────────────────


def _onboarding(stack: str) -> dict[str, str]:
    files, _, warnings = _generate_onboarding_files(ENGINE, "demo", stack, [], "dev")
    assert not [w for w in warnings if "placeholder" in w.lower() or "invalid" in w.lower()], warnings
    return files


def _baseline(files: dict[str, str]) -> dict:
    return json.loads(files[".quality/baselines/demo.json"])


def test_ac03_laravel_onboarding_names_the_stack_and_its_hooks():
    files = _onboarding("laravel")
    claude = files["CLAUDE.md"]
    assert "hooks estandar para" not in claude
    assert "| laravel |" in claude
    for word in ("Pint", "PHPStan", "Larastan"):
        assert word in claude, word
    base = _baseline(files)
    assert base["stack"] == "laravel"
    assert "pint --test" in base["lint"]["command"]
    assert "phpstan analyse" in base["lint"]["command"]
    assert base["tests"]["command"] == "php artisan test"
    assert "--coverage" in base["coverage"]["command"]


def test_pest_usa_php_artisan_test():
    """Caso límite: `php artisan test` lanza PHPUnit o Pest, el que tenga el proyecto."""
    base = _baseline(_onboarding("laravel"))
    assert base["tests"]["command"] == "php artisan test"
    assert base["coverage"]["command"].startswith("php artisan test")
    guide = (ENGINE / "architecture" / "laravel" / "testing-strategy.md").read_text(encoding="utf-8")
    assert "Pest" in guide and "php artisan test" in guide


@pytest.mark.parametrize("stack", [*STACKS, "unknown"])
def test_every_stack_names_its_hooks_and_its_baseline_is_valid_json(stack):
    files = _onboarding(stack)
    assert "hooks estandar para" not in files["CLAUDE.md"]
    base = _baseline(files)  # JSON válido con las órdenes puestas
    if stack != "unknown":
        assert base["lint"]["command"] and base["tests"]["command"], stack


# ── AC-06: listas del engine ────────────────────────────────────────────


def test_ac06_laravel_is_in_the_version_matrix_the_wizard_and_the_mcp_text(tools):
    version = yaml.safe_load((ENGINE / "ENGINE_VERSION.yaml").read_text(encoding="utf-8"))
    assert "laravel" in version["stacks"]

    wizard = tools["get_onboarding_wizard"]()
    stack_step = next(q for q in wizard["questions"] if q.get("field") == "stack")
    assert "laravel" in stack_step["options"]
    assert "laravel" in stack_step["question"]

    from server.server import mcp

    assert "Laravel" in mcp.instructions

    assert _STACK_ROLES["laravel"][1] == "laravel-specialist"
    assert _categorize_stack("laravel") == "Backend (Laravel)"


# ── El caso que motiva la historia: un proyecto registrado como «unknown» ─


async def test_an_unknown_project_moved_to_laravel_gets_its_hooks_on_upgrade(tmp_path):
    """update_project_meta(stack="laravel") y upgrade_project: la zona de permisos y la línea base cambian."""
    from unittest.mock import AsyncMock, patch

    from server.coordination.scope import CallerScope

    state = tmp_path / "state"
    (state / "projects" / "api").mkdir(parents=True)
    (state / "registry.json").write_text(json.dumps({"projects": {"api": {
        "stack": "laravel", "infra": [], "registered_by": "alice",
        "registered_at": "2026-12-01T00:00:00+00:00", "engine_version": "6.55.0"}}}), encoding="utf-8")
    (state / "projects" / "api" / "meta.json").write_text(json.dumps({"stack": "laravel"}), encoding="utf-8")
    before = _generate_onboarding_files(ENGINE, "api", "unknown", [], "dev")[0]["CLAUDE.md"]

    mcp = FastMCP(name="t-upgrade-laravel")
    register_onboarding_tools(mcp, engine_path=ENGINE, state_path=state)
    tool = (await mcp.get_tool("upgrade_project")).fn
    alice = CallerScope("alice", "Alice", frozenset())
    with patch("server.tools.onboarding.resolve_caller_scope", new=AsyncMock(return_value=alice)):
        result = await tool(project="api", ctx=None, claude_md_content=before)

    assert result["claude_md"]["status"] == "merged"
    assert "permisos" in result["claude_md"]["replaced"]
    after = result["files"]["CLAUDE.md"]
    assert "Pint" in after and "Larastan" in after and "hooks estandar para" not in after
    assert json.loads(result["files"][".quality/baselines/api.json"])["tests"]["command"] == "php artisan test"
