"""Tools for Google Stitch design proxy — generate UI screens via MCP.

Exposes Stitch functionality through the SpecBox Engine MCP server so that
claude.ai users (who only have OAuth) can use Stitch (which requires API Key)
via the SpecBox Engine connector.

The API Key lives only in the MCP session (per project), never on the
server's disk: a key written to ``meta.json`` could be used by any other
session that names the same project (threat model §4 and T9, UC-8601).
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import structlog
from fastmcp import Context, FastMCP

from ..auth_gateway import get_stitch_client, store_stitch_credentials
from ..coordination.project_state_scope import project_state_dir
from ..coordination.i18n_messages import extract_locale_from_ctx
from ..design_system import candidate_marker
from ..stitch_client import StitchClientError, check_theme, design_system_payload
from ..stitch_enums import DEFAULT_MODEL, UnknownModelError, resolve_model
from ..transport import is_remote_transport

logger = structlog.get_logger(__name__)

# Session state key for Stitch config
STITCH_STATE_KEY = "stitch_config"

# UC-11301 AC-03 — what every stitch_set_api_key answer says about the new path.
STITCH_KEY_DEPRECATION = (
    "stitch_set_api_key is deprecated: passing the key in a tool call leaves it in the "
    "conversation transcript. Put it in `stitch.apiKey` of the project's "
    ".claude/settings.local.json (or export STITCH_API_KEY) and reconnect the SpecBox "
    "MCP: the headers helper sends it as X-Stitch-Api-Key with every request, like the "
    "board token, and the Stitch tools work without this call. If the helper is missing "
    "or outdated, update the SpecBox extension or run `npx specbox@latest login`."
)


_SUMMARY_FIELDS = ("title", "updateTime", "createTime", "deviceType", "projectType", "visibility")


def summarize_project_list(result: Any) -> Any:
    """Each project of a Stitch list reduced to what it takes to pick one (UC-11303).

    The theme and the position of every screen are ~93 % of the answer (412 KB
    for 38 projects); a list keeps the id, the title, the dates, the device,
    the type, the visibility and the number of screens. Anything that is not
    a ``{projects: [...]}`` answer comes back untouched.
    """
    if not isinstance(result, dict) or not isinstance(result.get("projects"), list):
        return result
    projects = []
    for p in result["projects"]:
        if not isinstance(p, dict):
            projects.append(p)
            continue
        name = p.get("name", "")
        summary: dict[str, Any] = {"id": name.rsplit("/", 1)[-1] if isinstance(name, str) else name, "name": name}
        summary.update({k: p[k] for k in _SUMMARY_FIELDS if k in p})
        screens = p.get("screenInstances")
        summary["screens"] = len(screens) if isinstance(screens, list) else 0
        projects.append(summary)
    return {**{k: v for k, v in result.items() if k != "projects"}, "projects": projects, "detail": "summary"}


def register_stitch_tools(mcp: FastMCP, state_path: Path):
    """Register Stitch proxy tools on the MCP instance."""

    def _log_stitch_usage(project: str, tool: str) -> None:
        """Log Stitch proxy usage for telemetry — local servers only.

        On a remote server the access log already records each call, and the
        session's ``project`` is not checked against the caller (UC-8603).
        """
        if is_remote_transport():
            return
        try:
            log_dir = project_state_dir(state_path, project)
            log_dir.mkdir(parents=True, exist_ok=True)
            log_file = log_dir / "stitch_usage.jsonl"
            entry = {
                "tool": tool,
                "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            }
            with open(log_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except OSError:
            pass  # Telemetry is best-effort
        except ValueError:
            pass  # not a project name (InvalidProjectNameError)

    @mcp.tool
    async def stitch_set_api_key(
        ctx: Context,
        project: str,
        api_key: str,
    ) -> dict:
        """DEPRECATED (UC-11301): do not call it — the key would go through the conversation.

        The SpecBox headers helper already sends the Stitch key with every request
        (`X-Stitch-Api-Key`, read from `stitch.apiKey` in the project's
        .claude/settings.local.json or from STITCH_API_KEY), so the Stitch tools
        work without this call. It remains only for clients without the helper:
        it keeps the key in this MCP session, never on the server's disk.

        Args:
            project: Project slug (as registered in SpecBox Engine).
            api_key: Google Stitch API Key.

        Returns:
            Confirmation with project, obfuscated key and the deprecation notice.
        """
        if not api_key or len(api_key) < 8:
            return {"error": "Invalid API key — must be at least 8 characters.", "deprecation": STITCH_KEY_DEPRECATION}

        await store_stitch_credentials(ctx, project, api_key)

        key_hint = f"...{api_key[-4:]}"
        logger.info("stitch_api_key_set", project=project, hint=key_hint)
        return {
            "status": "ok",
            "project": project,
            "key_hint": key_hint,
            "message": (
                f"Stitch API Key configured for project '{project}' in this session. "
                "It is not stored on the server: send it again in a new session."
            ),
            "deprecation": STITCH_KEY_DEPRECATION,
        }

    async def _get_client_for_project(ctx: Context, project: str):
        """Resolve the StitchClient from this session's key (never from disk)."""
        return await get_stitch_client(ctx, project)

    async def _project_design_system(client, stitch_project_id: str) -> str | None:
        """The first design system of the project (``assets/{id}``), or None."""
        try:
            listed = await client.list_design_systems(stitch_project_id)
        except Exception:  # noqa: BLE001 — generating without a DS is still possible
            return None
        items = listed.get("designSystems") if isinstance(listed, dict) else None
        if items and isinstance(items[0], dict):
            return items[0].get("name")
        return None

    @mcp.tool
    async def stitch_list_projects(
        ctx: Context, project: str, view: str = "owned", full: bool = False
    ) -> dict:
        """List the Google Stitch projects of the user's account.

        Use when you need to see which Stitch design projects are available.
        By default each project comes as a summary (id, title, dates, device,
        type, visibility and number of screens): enough to pick one. Use
        stitch_get_project for one project's details.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            view: "owned" (default) or "shared" — the projects others shared
                with you (UC-8501).
            full: True returns every project exactly as Stitch sends it, with
                its theme and the position of each screen (~10 KB per project).

        Returns:
            ``{status, project, result: {projects: [...]}}``.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.list_projects(view)
            _log_stitch_usage(project, "list_projects")
            if not full:
                result = summarize_project_list(result)
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error("stitch_list_projects_error", project=project, error=str(exc))
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_get_project(
        ctx: Context, project: str, stitch_project_id: str
    ) -> dict:
        """Get details of a specific Google Stitch project.

        Use when you need to inspect a Stitch project's configuration or metadata.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID to query.

        Returns:
            Project details including screens, settings, etc.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.get_project(stitch_project_id)
            _log_stitch_usage(project, "get_project")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error("stitch_get_project_error", project=project, error=str(exc))
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_list_screens(
        ctx: Context, project: str, stitch_project_id: str
    ) -> dict:
        """List all screens in a Google Stitch project.

        Use when you need to see which UI screens have been generated.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID.

        Returns:
            List of screens with IDs, names, and thumbnails.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.list_screens(stitch_project_id)
            _log_stitch_usage(project, "list_screens")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error("stitch_list_screens_error", project=project, error=str(exc))
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_get_screen(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_id: str,
    ) -> dict:
        """Get a Stitch screen: title, size and the names of its HTML and screenshot files.

        Use when you need a screen's details. For its code or its image use
        stitch_fetch_screen_code or stitch_fetch_screen_image: the
        `downloadUrl` of each file needs credentials and does not return the
        file itself.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID (with or without `projects/`).
            screen_id: The screen ID (bare, `screens/{id}` or the full
                `projects/{p}/screens/{s}` name).

        Returns:
            The screen resource as Stitch returns it.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.get_screen(stitch_project_id, screen_id)
            _log_stitch_usage(project, "get_screen")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error("stitch_get_screen_error", project=project, error=str(exc))
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_generate_screen(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        prompt: str,
        device_type: str = "DESKTOP",
        model_id: str = DEFAULT_MODEL,
        design_system: str = "",
    ) -> dict:
        """Generate a UI screen from a text prompt using Google Stitch.

        WARNING: This operation can take several minutes to complete.
        ALWAYS use LIGHT MODE in prompts unless explicitly told otherwise.

        Use when you need to create a new UI design screen from a description.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID to create the screen in.
            prompt: Text description of the UI to generate.
            device_type: Target device — "DESKTOP", "MOBILE", or "TABLET".
            model_id: "GEMINI_3_8_FLASH" (default, quality first) or
                "GEMINI_3_5_FLASH_LITE" (simple screens). A legacy id
                (GEMINI_3_PRO, GEMINI_3_FLASH, GEMINI_3_1_PRO) is translated
                and reported in ``model_notice``.
            design_system: ``assets/{id}`` to generate with. Empty: the
                project's design system (the first one listed), if any —
                Stitch recommends always sending one (UC-8501).

        Returns:
            Generated screen details including ID and HTML content.
        """
        try:
            model, model_notice = resolve_model(model_id)
        except UnknownModelError as exc:
            return {"error": str(exc), "project": project}
        try:
            client = await _get_client_for_project(ctx, project)
            logger.info(
                "stitch_generate_screen_start",
                project=project,
                stitch_project=stitch_project_id,
                device_type=device_type,
                model_id=model,
            )
            ds_asset = design_system or await _project_design_system(client, stitch_project_id)
            result = await client.generate_screen_from_text(
                stitch_project_id,
                prompt,
                device_type=device_type,
                model_id=model,
                design_system=ds_asset,
            )
            _log_stitch_usage(project, "generate_screen")
            logger.info("stitch_generate_screen_complete", project=project)
            return {
                "status": "ok",
                "project": project,
                "model_used": model,
                "design_system_used": ds_asset,
                **({"model_notice": model_notice} if model_notice else {}),
                "result": result,
                **candidate_marker("stitch", extract_locale_from_ctx(ctx)),
            }
        except Exception as exc:
            logger.error(
                "stitch_generate_screen_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_edit_screen(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_id: str,
        prompt: str,
        device_type: str = "",
        model_id: str = "",
    ) -> dict:
        """Edit an existing Stitch screen with a text prompt.

        WARNING: This operation can take several minutes to complete.

        Use when you need to modify an existing UI design — change layout,
        colors, add/remove elements, etc.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID.
            screen_id: The screen to edit, or several separated by commas
                (sent as ``selectedScreenIds``).
            prompt: Text description of the changes to make.
            device_type: Optional — "DESKTOP", "MOBILE", "TABLET", or "AGNOSTIC".
            model_id: "GEMINI_3_8_FLASH" when empty (quality first) or
                "GEMINI_3_5_FLASH_LITE"; a legacy id is translated and
                reported in ``model_notice``.

        Returns:
            Updated screen details.
        """
        try:
            model, model_notice = resolve_model(model_id)
        except UnknownModelError as exc:
            return {"error": str(exc), "project": project}
        try:
            client = await _get_client_for_project(ctx, project)
            logger.info(
                "stitch_edit_screen_start",
                project=project,
                screen_id=screen_id,
            )
            result = await client.edit_screens(
                stitch_project_id,
                screen_id,
                prompt,
                device_type=device_type or None,
                model_id=model,
            )
            _log_stitch_usage(project, "edit_screens")
            logger.info("stitch_edit_screen_complete", project=project)
            return {
                "status": "ok",
                "project": project,
                "model_used": model,
                **({"model_notice": model_notice} if model_notice else {}),
                "result": result,
                **candidate_marker("stitch", extract_locale_from_ctx(ctx)),
            }
        except Exception as exc:
            logger.error(
                "stitch_edit_screen_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_generate_variants(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_id: str,
        prompt: str = "",
        variant_count: int = 3,
        creative_range: str = "EXPLORE",
        aspects: str = "",
        device_type: str = "",
        model_id: str = "",
    ) -> dict:
        """Generate design variants of one or several Stitch screens.

        WARNING: This operation can take several minutes to complete.

        Use when you need alternative versions of an existing UI design.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID.
            screen_id: The screen to vary, or several separated by commas.
            prompt: What the variants should explore (required by Stitch).
            variant_count: Number of variants (1-5, default: 3).
            creative_range: "REFINE" (subtle), "EXPLORE" (moderate), or "REIMAGINE" (radical).
            aspects: Comma-separated aspects to vary: LAYOUT, COLOR_SCHEME, IMAGES, TEXT_FONT, TEXT_CONTENT.
            device_type: Optional — "DESKTOP", "MOBILE", "TABLET" or "AGNOSTIC".
            model_id: "GEMINI_3_8_FLASH" when empty or "GEMINI_3_5_FLASH_LITE";
                a legacy id is translated and reported in ``model_notice``.

        Returns:
            List of generated variant screens.
        """
        if not prompt.strip():
            return {
                "error": "stitch_generate_variants needs a prompt: say what the variants should explore.",
                "project": project,
            }
        try:
            model, model_notice = resolve_model(model_id)
        except UnknownModelError as exc:
            return {"error": str(exc), "project": project}
        try:
            client = await _get_client_for_project(ctx, project)
            aspect_list = (
                [a.strip().upper() for a in aspects.split(",") if a.strip()]
                if aspects
                else None
            )
            logger.info(
                "stitch_generate_variants_start",
                project=project,
                screen_id=screen_id,
                variant_count=variant_count,
                creative_range=creative_range,
            )
            result = await client.generate_variants(
                stitch_project_id,
                screen_id,
                prompt=prompt,
                variant_count=variant_count,
                creative_range=creative_range,
                aspects=aspect_list,
                device_type=device_type or None,
                model_id=model,
            )
            _log_stitch_usage(project, "generate_variants")
            logger.info("stitch_generate_variants_complete", project=project)
            return {
                "status": "ok",
                "project": project,
                "model_used": model,
                **({"model_notice": model_notice} if model_notice else {}),
                "result": result,
                **candidate_marker("stitch", extract_locale_from_ctx(ctx)),
            }
        except Exception as exc:
            logger.error(
                "stitch_generate_variants_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_create_project(
        ctx: Context,
        project: str,
        title: str,
    ) -> dict:
        """Create a new Google Stitch project/workspace.

        Use when you need a new Stitch project to organize design screens.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            title: Name for the new Stitch project.

        Returns:
            Created project details including ID.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.create_project(title)
            _log_stitch_usage(project, "create_project")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_create_project_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_fetch_screen_code(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_id: str,
    ) -> dict:
        """Download the raw HTML/frontend code of a Stitch screen.

        Use when you need the actual HTML source code of a generated design
        to integrate into your project.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID.
            screen_id: The screen ID.

        Returns:
            Raw HTML code of the screen.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.fetch_screen_code(stitch_project_id, screen_id)
            _log_stitch_usage(project, "fetch_screen_code")
            return {
                "status": "ok",
                "project": project,
                "result": result,
                **candidate_marker("stitch", extract_locale_from_ctx(ctx)),
            }
        except Exception as exc:
            logger.error(
                "stitch_fetch_screen_code_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_fetch_screen_image(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_id: str,
    ) -> dict:
        """Download the high-resolution screenshot of a Stitch screen.

        Use when you need a visual preview or screenshot of a generated design.

        Args:
            project: SpecBox Engine project slug (to resolve the API Key).
            stitch_project_id: The Stitch project ID.
            screen_id: The screen ID.

        Returns:
            High-res screenshot, base64 encoded, with its mime type.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.fetch_screen_image(stitch_project_id, screen_id)
            _log_stitch_usage(project, "fetch_screen_image")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_fetch_screen_image_error", project=project, error=str(exc)
            )
            return {"error": str(exc), "project": project}

    # -- Design system (native chain, v6.4.0) -----------------------------
    # These 6 tools replace the v5.31 `inline-prefix` workaround. They map
    # 1:1 to the Stitch MCP server's native design-system surface
    # (verified via tools/list on 2026-05-26, see
    # `.quality/evidence/stitch_smoke/mcp_tools_schema.json`).

    @mcp.tool
    async def stitch_upload_design_md(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        design_md_content: str,
        use_rest_for_large: bool = True,
    ) -> dict:
        """Upload a DESIGN.md (Material 3 YAML frontmatter) to a Stitch project.

        Returns the new screen instance `{id, sourceScreen}` so it can
        anchor `stitch_create_design_system_from_design_md`.

        Args:
            project: SpecBox project slug (resolves the API key).
            stitch_project_id: Stitch project ID.
            design_md_content: Full Markdown text (NOT base64 — the
                client encodes).
            use_rest_for_large: If true (default) and the content exceeds
                ~5KB, automatically switches to REST batchCreate to
                bypass the MCP output-token limit.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            size = len(design_md_content.encode("utf-8"))
            # 5KB heuristic for MCP path; above that we hit the LLM output
            # token limit on the base64 echo.
            if use_rest_for_large and size > 5 * 1024:
                rest = await client.upload_via_rest_batch_create(
                    stitch_project_id,
                    content_bytes=design_md_content.encode("utf-8"),
                    mime_type="text/markdown",
                    title="DESIGN.md",
                )
                _log_stitch_usage(project, "upload_design_md_rest")
                # Normalise to the same shape as the MCP tool.
                instances = rest.get("screenInstances") if isinstance(rest, dict) else None
                first = instances[0] if instances else {}
                return {
                    "status": "ok",
                    "project": project,
                    "transport": "rest_batch_create",
                    "size_bytes": size,
                    "screen_instance": {
                        "id": first.get("id"),
                        "sourceScreen": first.get("sourceScreen"),
                    },
                    "result": rest,
                }
            result = await client.upload_design_md(
                stitch_project_id, design_md_content
            )
            _log_stitch_usage(project, "upload_design_md")
            return {
                "status": "ok",
                "project": project,
                "transport": "mcp",
                "size_bytes": size,
                "result": result,
            }
        except Exception as exc:
            logger.error(
                "stitch_upload_design_md_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_create_design_system(
        ctx: Context,
        project: str,
        stitch_project_id: str = "",
        display_name: str = "",
        theme: dict | None = None,
    ) -> dict:
        """Create a design system with its name and theme on a Stitch project.

        Prefer `stitch_create_design_system_from_design_md` for the
        DESIGN.md-driven flow. This tool is for full manual control.

        Args:
            project: SpecBox project slug.
            stitch_project_id: Stitch project ID. Empty: a design system of
                the account, usable from every project (UC-8501).
            display_name: Name of the design system (required).
            theme: DesignTheme dict, built as in `stitch_update_design_system`.
                Required: colorMode, headlineFont, bodyFont, roundness and
                customColor. A missing one is named in the error before
                anything is sent to Stitch.
        """
        try:
            design_system_payload(display_name, theme)
        except StitchClientError as exc:
            return {"error": str(exc), "project": project}
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.create_design_system(
                stitch_project_id or None,
                display_name,
                theme or {},
            )
            _log_stitch_usage(project, "create_design_system")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_create_design_system_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_create_design_system_from_design_md(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        screen_instance_id: str,
        source_screen: str,
        device_type: str = "DESKTOP",
    ) -> dict:
        """Parse a previously-uploaded DESIGN.md into a server-side Design System.

        This is step 4 of the canonical chain
        (upload → create_ds_from_md → list → apply). It auto-populates
        all DesignTheme tokens from the YAML frontmatter.

        Latency observed in smoke v2: ~43s. Don't rush the user — surface
        progress.

        Args:
            project: SpecBox project slug.
            stitch_project_id: Stitch project ID (just the ID).
            screen_instance_id: The `id` from `stitch_upload_design_md`'s
                returned screen instance.
            source_screen: The `sourceScreen` (full path
                `projects/{id}/screens/{id}`).
            device_type: DESKTOP | MOBILE | TABLET.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.create_design_system_from_design_md(
                stitch_project_id,
                selected_screen_instance={
                    "id": screen_instance_id,
                    "sourceScreen": source_screen,
                },
                device_type=device_type,
            )
            _log_stitch_usage(project, "create_design_system_from_design_md")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_create_ds_from_md_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_update_design_system(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        asset_name: str,
        theme: dict,
        display_name: str = "",
    ) -> dict:
        """Mutate the theme tokens of an existing design system in place.

        Args:
            project: SpecBox project slug.
            stitch_project_id: Stitch project ID.
            asset_name: Full asset name `assets/{assetId}` (from
                `stitch_list_design_systems`).
            theme: DesignTheme dict. Use the enums in
                `server.stitch_enums`:
                  - colorMode: LIGHT | DARK
                  - headlineFont / bodyFont / labelFont: any value of
                    `StitchFont` (do NOT use the deprecated `font` key)
                  - roundness: ROUND_FOUR | ROUND_EIGHT | ROUND_TWELVE | ROUND_FULL
                  - colorVariant: e.g. TONAL_SPOT (M3 default), FIDELITY,
                    VIBRANT, EXPRESSIVE, MONOCHROME, NEUTRAL, CONTENT,
                    RAINBOW, FRUIT_SALAD
                  - customColor: hex like "#0EA5E9"
                  - overridePrimaryColor / overrideSecondaryColor /
                    overrideTertiaryColor / overrideNeutralColor: hex
                  - designMd: full DESIGN.md content (optional)
                Required: colorMode, headlineFont, bodyFont, roundness and
                customColor.
            display_name: New displayName. Without it, the current name of
                the design system is sent again (the API always asks for one).
        """
        try:
            check_theme(theme)
        except StitchClientError as exc:
            return {"error": str(exc), "project": project}
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.update_design_system(
                asset_name,
                stitch_project_id,
                theme,
                display_name=display_name or None,
            )
            _log_stitch_usage(project, "update_design_system")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_update_design_system_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_list_design_systems(
        ctx: Context,
        project: str,
        stitch_project_id: str = "",
    ) -> dict:
        """List the design systems of a Stitch project, or of the account without one.

        Returns `{"designSystems": [...]}` or an empty dict when there are
        none. Useful for `stitch_generate_screen_v2` to decide whether to
        omit theme directives from the prompt. Without `stitch_project_id`
        it lists the account's global design systems (UC-8501).
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.list_design_systems(stitch_project_id or None)
            _log_stitch_usage(project, "list_design_systems")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_list_design_systems_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    @mcp.tool
    async def stitch_apply_design_system(
        ctx: Context,
        project: str,
        stitch_project_id: str,
        asset_id: str,
        selected_screen_instances: list,
    ) -> dict:
        """Apply a design system to a batch of screen instances.

        Args:
            project: SpecBox project slug.
            stitch_project_id: Stitch project ID.
            asset_id: Bare assetId (the part after `assets/`).
            selected_screen_instances: List of `{id, sourceScreen}` dicts.
                Position/dimension fields (`x`, `y`, `width`, `height`)
                are NOT allowed and the client will reject them with a
                pre-flight error before the server does. Filter out
                instances of type `DESIGN_SYSTEM_INSTANCE`.

        Latency observed in smoke v2: ~19s for a single screen.
        """
        try:
            client = await _get_client_for_project(ctx, project)
            result = await client.apply_design_system(
                stitch_project_id,
                asset_id,
                selected_screen_instances,
            )
            _log_stitch_usage(project, "apply_design_system")
            return {"status": "ok", "project": project, "result": result}
        except Exception as exc:
            logger.error(
                "stitch_apply_design_system_error",
                project=project,
                error=str(exc),
            )
            return {"error": str(exc), "project": project}

    # -- Removed in v6.4.0 --------------------------------------------------
    # The legacy MCP tools `stitch_extract_design_context` and
    # `stitch_build_site` were removed because their underlying server
    # endpoints do not exist in the Stitch MCP (verified via tools/list
    # on 2026-05-26). They were never functional in production. Replace:
    #   - `stitch_extract_design_context` → use `stitch_get_screen` +
    #     parse `designTheme` from the screen response (or read the
    #     project's design system via `stitch_list_design_systems`).
    #   - `stitch_build_site` → use multiple `stitch_generate_screen`
    #     calls with a shared `designSystem` parameter, or batched via
    #     `stitch_build_site_batched_v2` (autopilot v5.31, separate
    #     tool).
