"""Spec-Driven tools: Backend-agnostic operations for US/UC/AC management.

Works with both Trello and Plane backends via the SpecBackend ABC.

Consolidated tool modules:
- auth: set_auth_token
- board: setup_board, get_board_status, import_spec
- user_story: list_us, get_us, move_us, get_us_progress
- use_case: list_uc, get_uc, move_uc, start_uc, complete_uc
- acceptance: mark_ac, mark_ac_batch, get_ac_status
- evidence: attach_evidence, get_evidence
- dashboard: get_sprint_status, get_delivery_report, find_next_uc
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import structlog
from ..app_docs.roadmap import with_roadmap_sync  # UC-12203
from ..behavior_doc import with_behavior_doc_sync  # UC-12605
from fastmcp import Context

from ..ac_evidence import (
    NO_REPEATABLE_TEST,
    AcEvidenceInput,
    EvidenceError,
    accepted_from,
    evidence_comment_text,
    evidence_from_comments,
    normalize_evidence,
    repeatable_test,
    verdicts_from_comments,
)
from ..auth_gateway import (
    BACKEND_STATE_KEY,
    get_session_backend,
    store_freeform_credentials,
    store_native_credentials,
    store_plane_credentials,
    store_session_credentials,
)
from ._content_passing import returns_items_content
from ..coordination.enforcement import attach_warnings  # UC-12301
from ..models import (
    ImportSpec,
    WORKFLOW_LIST_NAMES,
)
from ..pdf_generator import markdown_to_pdf
from ..spec_backend import (
    EPICS_NOT_SUPPORTED,
    EpicError,
    ItemDTO,
    ModuleDTO,
    SpecBackend,
    parse_item_id,
    with_item_id,
)
from . import _mutation_helpers as mh

logger = structlog.get_logger(__name__)

# ── Active UC Marker ─────────────────────────────────────────────────
# The spec-guard.mjs hook checks for this file before allowing writes
# to source code. This ensures the pipeline contract is enforced at
# the filesystem level — no UC active = no code writes allowed.

ACTIVE_UC_FILENAME = ".quality/active_uc.json"


def _marker_is_local() -> bool:
    """The marker only means something when the server shares the client's disk.

    The spec-guard hook reads it on the client's machine. A remote server
    (http/sse) would write it next to its own code — invisible to the client —
    and, since UC-3903, it runs unprivileged and may not write there at all.
    """
    from ..transport import is_remote_transport

    return not is_remote_transport()


def _active_uc_marker(
    uc_id: str,
    board_id: str,
    feature: str = "",
    reservation: dict[str, Any] | None = None,
    us_id: str = "",
) -> dict[str, Any]:
    """The content of ``.quality/active_uc.json``: the UC, its story and, in native, the reservation.

    ``start_uc`` returns it as ``active_uc_marker`` in every mode (UC-12216): with the remote MCP the
    server has no access to the client's disk, so the ``uc-state-marker`` hook writes it there.
    """
    payload: dict[str, Any] = {
        "uc_id": uc_id,
        "board_id": board_id,
        "feature": feature,
        "started_at": datetime.now(timezone.utc).isoformat(),
    }
    if us_id:
        payload["us_id"] = us_id
    if reservation:
        # Cache of the remote reservation — spec-guard.mjs revalidates online.
        # Accept ``reserved_at`` (new) with ``claimed_at`` as a deprecated
        # input alias from callers that have not yet migrated to UCReservation.
        reserved_at = (
            reservation.get("reserved_at")
            or reservation.get("claimed_at")
            or ""
        )
        payload["reservation"] = {
            "uc_id": reservation.get("uc_id", uc_id),
            "developer_id": reservation.get("owner") or reservation.get("developer_id", ""),
            "reserved_at": reserved_at,
            "backend": "native",
        }
    return payload


def _write_active_uc_marker(
    uc_id: str,
    board_id: str,
    feature: str = "",
    reservation: dict[str, Any] | None = None,
    us_id: str = "",
) -> dict[str, Any]:
    """Write the active UC marker so spec-guard.mjs allows code writes; returns its content.

    For native sessions, ``reservation`` carries a reference to the remote
    reservation (``developer_id``, ``reserved_at``) so spec-guard.mjs can
    treat the local file as a cache and revalidate against the MCP when
    online [AC-21].

    The on-disk JSON uses the key ``reservation`` (UC-613, v5.35.0). The
    Node-side hook (``.claude/hooks/spec-guard.mjs`` +
    ``lib/native-reservation-revalidate.mjs``) reads ``payload.reservation``
    and falls back to the legacy ``payload.claim`` key for cache files
    written by older versions; the fallback is removed in v5.37.0 (UC-612).
    """
    payload = _active_uc_marker(uc_id, board_id, feature, reservation, us_id)
    if not _marker_is_local():
        return payload
    marker_path = Path(ACTIVE_UC_FILENAME)
    try:
        marker_path.parent.mkdir(parents=True, exist_ok=True)
        marker_path.write_text(json.dumps(payload, indent=2) + "\n")
    except OSError as exc:
        # A local convenience for the hook: never the reason a UC fails to start.
        logger.warning("active_uc_marker_not_written", uc_id=uc_id, reason=type(exc).__name__)
        return payload
    logger.info("active_uc_marker_written", uc_id=uc_id, path=str(marker_path))
    return payload


def _clear_active_uc_marker() -> None:
    """Remove the active UC marker after UC completion."""
    if not _marker_is_local():
        return
    marker_path = Path(ACTIVE_UC_FILENAME)
    try:
        if marker_path.exists():
            marker_path.unlink()
            logger.info("active_uc_marker_cleared", path=str(marker_path))
    except OSError as exc:
        logger.warning("active_uc_marker_not_cleared", reason=type(exc).__name__)


# ── Helpers ──────────────────────────────────────────────────────────


def _extract_meta_str(item: ItemDTO, key: str, default: str = "") -> str:
    """Extract a string value from item metadata."""
    val = item.meta.get(key, default)
    return str(val) if val else default


def _extract_meta_float(item: ItemDTO, key: str, default: float = 0.0) -> float:
    """Extract a float value from item metadata."""
    val = item.meta.get(key, default)
    try:
        return float(val) if val else default
    except (TypeError, ValueError):
        return default


def _is_us(item: ItemDTO) -> bool:
    """Check if an item is a User Story."""
    return "US" in item.labels


def _is_uc(item: ItemDTO) -> bool:
    """Check if an item is a Use Case."""
    return "UC" in item.labels


def _get_us_id(item: ItemDTO) -> str:
    """Get the us_id from item metadata or parse from name."""
    us_id = _extract_meta_str(item, "us_id")
    if us_id:
        return us_id
    parsed_id, _ = parse_item_id(item.name, "US")
    return parsed_id


def _get_uc_id(item: ItemDTO) -> str:
    """Get the uc_id from item metadata or parse from name."""
    uc_id = _extract_meta_str(item, "uc_id")
    if uc_id:
        return uc_id
    parsed_id, _ = parse_item_id(item.name, "UC")
    return parsed_id


# UC-16902: the line `stitch-loop/scripts/loop.mjs` writes at the end of a UC that comes from a Loop
# insight. Same strict shape on both sides (tests/test_stitch_loop_board.py compares them).
_STITCH_INSIGHT_RE = re.compile(
    r"^Mejora de Stitch: (workspaces/{0}/insights/{0})\r?$".format(r"[A-Za-z0-9_][A-Za-z0-9_-]{0,63}"), re.M
)


def _stitch_insight_of(description: str | None) -> str | None:
    """The Loop insight a UC comes from (`workspaces/W/insights/I`), or None. The last line wins."""
    found = _STITCH_INSIGHT_RE.findall(description or "")
    return found[-1] if found else None


def _clean_name(name: str, prefix_id: str) -> str:
    """Remove the prefix ID from a name (e.g., 'US-01: Name' -> 'Name')."""
    if prefix_id and name.startswith(prefix_id):
        cleaned = name[len(prefix_id) :]
        return cleaned.lstrip(":").lstrip(" ").lstrip("]").lstrip(" ")
    return name


def _find_us_item(items: list[ItemDTO], us_id: str) -> ItemDTO | None:
    """Find a US item by us_id in a pre-fetched items list."""
    for item in items:
        if _is_us(item) and _get_us_id(item) == us_id:
            return item
    return None


def _find_uc_item(items: list[ItemDTO], uc_id: str) -> ItemDTO | None:
    """Find a UC item by uc_id in a pre-fetched items list."""
    for item in items:
        if _is_uc(item) and _get_uc_id(item) == uc_id:
            return item
    return None


def _strip_satellite_tags(name: str, satellites: set[str]) -> str:
    """Drop ``[engine]``-style satellite tags from a story title (US-78 / UC-7805 AC-03).

    The satellite lives on each UC; written in the title it duplicated (and
    drifted from) the data. Only tags that name a known satellite go.
    """
    import re as _re

    if not satellites:
        return name
    pattern = _re.compile(r"\s*\[(" + "|".join(_re.escape(x) for x in sorted(satellites)) + r")\]", _re.IGNORECASE)
    return _re.sub(r"\s{2,}", " ", pattern.sub("", name)).strip()


def _id_number(item_id: str) -> tuple[int, str]:
    """Natural sort key for US-9 / UC-0101-style ids."""
    import re as _re

    m = _re.search(r"(\d+)", item_id or "")
    return (int(m.group(1)) if m else 0, item_id or "")


def _satellites_of(ucs: list[ItemDTO]) -> list[str]:
    """US-78 / UC-7803: the satellites a set of UCs works in, without repeats, in order."""
    out: list[str] = []
    for uc in ucs:
        sat = uc.meta.get("satellite")
        if sat and sat not in out:
            out.append(sat)
    return out


def _epic_of_us(items: list[ItemDTO], us_id: str) -> str | None:
    """US-78 / UC-7803: the epic of a story (by its US-XX), or None."""
    us_item = _find_us_item(items, us_id) if us_id else None
    return (us_item.meta.get("epic_id") or None) if us_item else None


def _get_uc_children(items: list[ItemDTO], us_id: str) -> list[ItemDTO]:
    """Get all UC items belonging to a US, matching by parent_id or us_id meta."""
    us_item = _find_us_item(items, us_id)
    children = []
    for item in items:
        if not _is_uc(item):
            continue
        # Match by metadata us_id
        if _extract_meta_str(item, "us_id") == us_id:
            children.append(item)
            continue
        # Match by parent_id
        if us_item and item.parent_id == us_item.id:
            children.append(item)
            continue
    return children


async def _ac_counts(
    backend: SpecBackend, board_id: str, uc_items: list[ItemDTO]
) -> dict[str, tuple[int, int]]:
    """(total, done) AC counts per UC item id, in one backend call (US-89 / UC-8901)."""
    return await backend.count_acceptance_criteria(board_id, [uc.id for uc in uc_items])


# ═══════════════════════════════════════════════════════════════════════
# AUTH (1 tool)
# ═══════════════════════════════════════════════════════════════════════


async def set_auth_token(
    api_key: str,
    token: str,
    ctx: Context,
    backend_type: str = "trello",
    base_url: str = "",
    workspace_slug: str = "",
    root_path: str = "",
    project_id: str = "",
) -> dict[str, Any]:
    """Configure backend API credentials for this session.

    Each user must call this tool before using any other tool.
    Credentials are isolated per session — other users cannot access yours.

    Args:
        api_key: API key (Trello: 32-char key; Plane: API token; FreeForm/Native: ignored)
        token: API token (Trello: 64-char OAuth token; Plane/FreeForm: ignored, pass "";
            Native: the per-developer identity token — authenticates the caller against the
            developers table. Pass "" to use the token the connection was opened with
            (UC-3901): a client that authenticates the transport never repeats it here.)
        backend_type: "trello" (default), "plane", "freeform", or "native"
        base_url: Plane base URL (e.g., "https://plane.example.com"); required for Plane
        workspace_slug: Plane workspace slug; required for Plane
        root_path: FreeForm data directory (default: "doc/tracking"); required for FreeForm
        project_id: Native backend tenant id (Postgres projects.project_id); required for Native.
            FRONTIER 2: the database credential is NEVER passed here — it lives in the
            SPECBOX_NATIVE_DSN env var, read by the connection pool. Only project_id is needed.

    Returns:
        Authentication status with user info if successful.
    """
    if backend_type not in ("freeform", "native") and (not api_key or not api_key.strip()):
        return {"error": "api_key is required", "code": "MISSING_API_KEY"}

    api_key = api_key.strip() if api_key else ""
    token = token.strip() if token else ""

    if backend_type == "native":
        # Native authentication (Postgres, multi-tenant). api_key is ignored —
        # the DB credential lives in SPECBOX_NATIVE_DSN (read by the pool).
        # ``token`` is the per-developer MCP token (emitted by the SpecBox
        # Control Panel) — mandatory since UC-505 [AC-19/AC-21].
        project_id = project_id.strip() if project_id else ""
        if not project_id:
            return {
                "error": "project_id is required for Native backend",
                "code": "MISSING_PROJECT_ID",
            }
        if not token:
            # UC-3901 AC-02: the connection's token (validated by the transport)
            # identifies the caller; nobody has to pass it again.
            from ..coordination.transport_auth import transport_token

            token = transport_token(ctx)
        if not token:
            return {
                "error": (
                    "token (dev_token) is required for Native backend. "
                    "Generate one from the SpecBox Control Panel and pass it "
                    "as the 'token' argument."
                ),
                "code": "MISSING_DEV_TOKEN",
            }

        try:
            from ..backends.native_backend import NativeBackend

            # Annotated as SpecBackend so the shared `backend` local stays
            # compatible across the freeform/plane/trello branches below.
            backend: SpecBackend = NativeBackend(project_id=project_id, dev_token=token)
            user = await backend.validate_auth()
            # Ensure the project row exists (idempotent upsert per UC-101).
            config = await backend.setup_board(project_id)
            await backend.close()
        except Exception as e:
            from ..coordination.identity import ForbiddenError

            if isinstance(e, ForbiddenError):
                # US-83 / UC-8302: opening a session on a project with members
                # requires being one of them — nobody joins by opening a session.
                return {"error": str(e), "code": "FORBIDDEN"}
            logger.error("native_auth_error", error=str(e))
            return {"error": f"Native init failed: {str(e)}", "code": "NATIVE_ERROR"}

        # Frontier 1: the per-developer token is stored in session so every
        # native mutation can re-validate identity via the cached gate
        # (UC-502). It is NEVER logged — only project_id is.
        await store_native_credentials(ctx, project_id, dev_token=token)
        logger.info(
            "auth_token_set",
            backend="native",
            project_id=project_id,
            authenticated=bool(token),
        )

        return {
            "success": True,
            "backend": "native",
            "message": f"Native (Postgres) backend initialized for project {project_id}",
            "board_id": config.board_id,
            "board_url": config.board_url,
            "user": {
                "id": user.id,
                "username": user.username,
                "fullName": user.display_name,
            },
            "summary": (
                f"Backend Native (Postgres) configurado para el proyecto {project_id}. "
                "La credencial de BD vive en SPECBOX_NATIVE_DSN, no en la sesión."
            ),
        }

    if backend_type == "freeform":
        # FreeForm authentication (local filesystem, no API)
        from ..backends.freeform_backend import FreeformBackend, FreeformPathError
        from ..transport import is_remote_transport

        raw_root = root_path.strip() if root_path else ""

        if is_remote_transport():
            # UC-3801 (AC-01/AC-04): the decision keys off the SERVER transport
            # (MCP_TRANSPORT, the same variable that started this process), never
            # off a client-side env var. A remote server has no disk mode: the
            # only FreeForm it can serve is content-passing.
            if raw_root:
                return {
                    "error": (
                        "FREEFORM_REMOTE_DISK_MODE_REJECTED: this MCP server is remote, "
                        f"so it cannot use a directory ({raw_root!r}) as the FreeForm "
                        "board — that path lives on your machine, not on the server. "
                        "Open the session WITHOUT root_path and pass the contents of "
                        "your local doc/tracking/items.json as `items_content` in each "
                        "tool call; every tool returns the updated `items_content` for "
                        "you to write back. With SPECBOX_ENGINE_MCP_URL exported on the "
                        "client, SpecBox hooks and skills do this automatically."
                    ),
                    "code": "FREEFORM_REMOTE_DISK_MODE_REJECTED",
                    "how_to": {
                        "session": (
                            "set_auth_token(api_key='freeform', token='', "
                            "backend_type='freeform')  # no root_path"
                        ),
                        "calls": (
                            "pass items_content=<contents of doc/tracking/items.json> "
                            "and persist the items_content each tool returns"
                        ),
                        "client": "export SPECBOX_ENGINE_MCP_URL=<this server's URL>",
                    },
                }

            user = await FreeformBackend(items_content="[]").validate_auth()
            await store_freeform_credentials(ctx, None, content_only=True)
            logger.info("auth_token_set", backend="freeform", mode="content_only", remote=True)
            return {
                "success": True,
                "backend": "freeform",
                "mode": "content_only",
                "message": (
                    "FreeForm backend initialized in content-passing mode: the server "
                    "keeps no files; the board travels in each call as `items_content`. "
                    "With the SpecBox freeform-fragment hook (UC-11103) do not pass it: the "
                    "hook sends each tool only what it needs and saves what changes in "
                    "doc/tracking/items.json. Without the hook (a tool answers "
                    "FREEFORM_CONTENT_REQUIRED), pass the whole items.json in every call "
                    "and write back the `items_content` each tool returns."
                ),
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "fullName": user.display_name,
                },
                "summary": (
                    "Backend FreeForm en modo contenido: el servidor remoto no guarda "
                    "archivos; el board viaja en cada llamada como items_content (con el "
                    "hook freeform-fragment lo pone el hook, solo la parte que hace falta)."
                ),
            }

        # Local server (stdio): disk mode. Relative paths resolve against the
        # process CWD, which IS the client repo when the server runs locally.
        raw_root = raw_root or "doc/tracking"
        root = raw_root if Path(raw_root).is_absolute() else str(Path(raw_root).resolve())

        try:
            backend = FreeformBackend(root=root)
            user = await backend.validate_auth()
            await backend.close()
        except FreeformPathError as e:
            logger.error("freeform_path_error", error=str(e))
            return {"error": str(e), "code": "FREEFORM_PATH_MUST_BE_ABSOLUTE"}
        except Exception as e:
            logger.error("freeform_auth_error", error=str(e))
            return {"error": f"FreeForm init failed: {str(e)}", "code": "FREEFORM_ERROR"}

        await store_freeform_credentials(ctx, root)
        logger.info("auth_token_set", backend="freeform", root=root, remote=False)

        return {
            "success": True,
            "backend": "freeform",
            "mode": "disk",
            "message": f"FreeForm backend initialized at {root}/",
            "user": {
                "id": user.id,
                "username": user.username,
                "fullName": user.display_name,
            },
            "summary": f"Backend FreeForm configurado. Datos en {root}/. Sin API externa requerida.",
        }

    elif backend_type == "plane":
        # Plane authentication
        if not base_url or not base_url.strip():
            return {"error": "base_url is required for Plane backend", "code": "MISSING_BASE_URL"}
        if not workspace_slug or not workspace_slug.strip():
            return {
                "error": "workspace_slug is required for Plane backend",
                "code": "MISSING_WORKSPACE_SLUG",
            }

        base_url = base_url.strip().rstrip("/")
        workspace_slug = workspace_slug.strip()

        try:
            from ..backends.plane_backend import PlaneBackend

            backend = PlaneBackend(
                base_url=base_url,
                api_key=api_key,
                workspace_slug=workspace_slug,
            )
            user = await backend.validate_auth()
            await backend.close()
        except Exception as e:
            logger.error("plane_auth_error", error=str(e))
            return {"error": f"Plane auth failed: {str(e)}", "code": "INVALID_CREDENTIALS"}

        await store_plane_credentials(ctx, api_key, base_url, workspace_slug)
        logger.info("auth_token_set", backend="plane", user=user.username)

        return {
            "success": True,
            "backend": "plane",
            "message": f"Authenticated as {user.display_name} on Plane",
            "user": {
                "id": user.id,
                "username": user.username,
                "fullName": user.display_name,
            },
        }

    else:
        # Trello authentication (default)
        if not token:
            return {"error": "token is required for Trello backend", "code": "MISSING_TOKEN"}

        try:
            from ..backends.trello_backend import TrelloBackend

            backend = TrelloBackend(api_key=api_key, token=token)
            user = await backend.validate_auth()
            await backend.close()
        except Exception as e:
            logger.error("trello_auth_error", error=str(e))
            return {"error": f"Trello auth failed: {str(e)}", "code": "INVALID_CREDENTIALS"}

        await store_session_credentials(ctx, api_key, token)
        logger.info("auth_token_set", backend="trello", user=user.username)

        return {
            "success": True,
            "backend": "trello",
            "message": f"Authenticated as {user.display_name}",
            "user": {
                "id": user.id,
                "username": user.username,
                "fullName": user.display_name,
            },
        }


# ═══════════════════════════════════════════════════════════════════════
# BOARD & SETUP (3 tools)
# ═══════════════════════════════════════════════════════════════════════


@returns_items_content
async def setup_board(
    board_name: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Create a new board/project with the SpecBox Engine structure.

    Creates the board with 5 workflow states (User Stories, Backlog,
    In Progress, Review, Done), base labels (US, UC, Infra, Bloqueado),
    and any backend-specific configuration (custom fields for Trello).

    Args:
        board_name: Name for the new board/project (e.g., "TALENT-ON")

    Returns:
        Board configuration with IDs for states, custom fields, and labels.
    """
    # UC-11004: creating a board reads nothing, so a remote FreeForm session that
    # sends no items_content starts from an empty items.json instead of failing.
    new_content_board = items_content is None and await _content_only_freeform(ctx)
    backend = await get_session_backend(
        ctx, items_content="" if new_content_board else items_content
    )
    try:
        config = await backend.setup_board(board_name)
        result = {
            "board_id": config.board_id,
            "board_url": config.board_url,
            "lists": config.states,
            "custom_fields": config.custom_fields,
            "labels": config.labels,
        }
        if new_content_board:
            result["items_content"] = backend.get_items_content()
        if new_content_board or _empty_content_board(backend):
            # UC-12212: a FreeForm board born from an empty items.json takes the EP-20 policy
            # with origin «new». The freeform-fragment hook writes doc/tracking/policy.json only
            # when the project does not have one.
            from ..coordination.enforcement import new_policy

            result["policy_content"] = json.dumps(new_policy(), indent=2) + "\n"
        return result
    finally:
        await backend.close()


def _empty_content_board(backend: Any) -> bool:
    """True for a FreeForm board in content mode that arrived with no items (UC-12212)."""
    from ..backends.freeform_backend import FreeformBackend

    return (
        isinstance(backend, FreeformBackend)
        and backend._memory_mode
        and backend._fragment_max_ids is None
        and not backend._load_items()
    )


async def _content_only_freeform(ctx: Context) -> bool:
    """True for a FreeForm session that has no disk on this server (UC-3801)."""
    from ..transport import is_remote_transport

    config = await ctx.get_state(BACKEND_STATE_KEY) or {}
    return config.get("backend_type") == "freeform" and bool(
        config.get("content_only") or is_remote_transport()
    )


async def get_board_status(
    board_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get comprehensive status of a SpecBox Engine board/project.

    Reads all items, counts US vs UC per state, and calculates
    progress metrics (hours done/total, UCs done/total).

    Args:
        board_id: Board/project ID

    Returns:
        Board status with state counts, progress percentages, and US summary.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_board_summary(board_id, with_acs=True)

        # Build per-state counts
        list_stats: list[dict[str, Any]] = []
        for state_key, display_name in WORKFLOW_LIST_NAMES.items():
            state_items = [i for i in items if i.state == state_key]
            us_count = sum(1 for i in state_items if _is_us(i))
            uc_count = sum(1 for i in state_items if _is_uc(i))
            list_stats.append({"name": display_name, "us_count": us_count, "uc_count": uc_count})

        # Progress metrics
        total_hours = 0.0
        done_hours = 0.0
        total_ucs = 0
        done_ucs = 0

        for item in items:
            if _is_uc(item):
                total_ucs += 1
                h = _extract_meta_float(item, "horas")
                total_hours += h
                if item.state == "done":
                    done_ucs += 1
                    done_hours += h

        pct = (done_hours / total_hours * 100) if total_hours > 0 else 0

        # US summary
        us_summary: list[dict[str, Any]] = []
        for item in items:
            if not _is_us(item):
                continue
            us_id = _get_us_id(item)
            uc_children = _get_uc_children(items, us_id)
            uc_done = sum(1 for c in uc_children if c.state == "done")
            us_summary.append(
                {
                    "us_id": us_id,
                    "name": item.name,
                    "status": item.state,
                    "epic_id": item.meta.get("epic_id") or None,
                    "uc_progress": f"{uc_done}/{len(uc_children)}",
                }
            )

        # US-78 / UC-7803: the board by epic, with the stories without epic last,
        # so the groups add up to the whole board.
        from ..epics import summarize_board

        by_epic = [
            {
                k: g[k]
                for k in (
                    "epic_id", "name", "state", "us_total", "us_done", "uc_total", "uc_done",
                    "ac_total", "ac_done", "pct", "satellites",
                )
            }
            for g in summarize_board(await backend.list_epics(board_id), items)
        ]

        blocked_count = sum(1 for us in us_summary if us.get("status") == "blocked")
        summary_text = f"{total_ucs} UCs ({done_ucs} done) | {round(pct, 1)}% horas completadas | {len(us_summary)} US"
        if blocked_count:
            summary_text += f" | {blocked_count} bloqueados"

        return {
            "lists": list_stats,
            "progress": {
                "horas_done": done_hours,
                "horas_total": total_hours,
                "pct": round(pct, 1),
            },
            "us_summary": us_summary,
            "by_epic": by_epic,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "summary": summary_text,
        }
    finally:
        await backend.close()


def _uc_exists_warning(uc_id: str, plan: dict[str, Any], *, applied: bool) -> dict[str, Any]:
    """El aviso ``uc_exists`` de import_spec para una UC que ya estaba (UC-12501 AC-04)."""
    if applied:
        added = len(plan["new"])
        nuevos = "1 criterio nuevo" if added == 1 else f"{added} criterios nuevos"
        message = (
            f"{uc_id} ya existía: se ha aplicado la spec ({nuevos}). Los criterios que la spec no "
            "trae siguen como estaban; para retirar uno, delete_ac con su motivo."
        )
    elif plan["identical"]:
        message = f"{uc_id} ya existe y coincide con la spec: no se ha cambiado nada."
    else:
        message = (
            f"{uc_id} ya existe y no se ha cambiado. Para aplicar la spec, repite import_spec con "
            'on_existing_uc="apply": añade los criterios nuevos y nunca reescribe ni retira uno '
            "(eso es update_ac o delete_ac)."
        )
    return {
        "uc_id": uc_id,
        "code": "uc_exists",
        "applied": applied,
        "identical": plan["identical"],
        "message": message,
        "differences": plan["differences"],
    }


async def import_spec(
    board_id: str,
    spec: dict,
    ctx: Context,
    items_content: str | None = None,
    on_existing_uc: str = "report",
) -> dict[str, Any]:
    """Import a full project specification into the board/project (idempotent).

    Uses find-or-create pattern: if items already exist they are updated,
    otherwise they are created. Safe to call multiple times with the same spec.

    Args:
        board_id: Board/project ID
        spec: JSON spec with structure: {epics?: [{epic_id?, name, objective?, link?,
              target_date?}], user_stories: [{us_id, name, hours, screens,
              description, epic? (EP-NN or epic name), exclusions?: [str],
              use_cases: [{uc_id, name, actor,
              hours, screens, acceptance_criteria: [str | {text, verification}], context,
              satellite?}]}]}.
              Declared epics that do not exist are created (an existing one, by id
              or name, is reused) and each story goes to its epic (US-78 / UC-7805).
              `verification` (UC-12307) says how the criterion is checked:
              automated_test, manual_test, review or measurement. An existing criterion
              takes a new verification (`updated.ac_verification`); its text is never
              rewritten here. Trello and Plane do not store it (`verification_not_stored`).
              `exclusions` (UC-12306, per story): what the story leaves out, the PRD's
              «No incluye». A story that ends up with none is still created, and the
              answer lists it in `warnings` with code `no_exclusions`. Omitting them keeps
              what an existing story had. Trello and Plane do not store them
              (`exclusions_not_stored`).
        items_content: FreeForm content-passing (UC-660). Pass items.json as a
            string for remote MCP; the mutated string is returned under
            `items_content`. Omit for local MCP / disk mode.
        on_existing_uc: what to do with a UC that already exists (UC-12501).
            "report" (default): the UC is left exactly as it is and `warnings` carries
            `uc_exists` with the differences (name, fields, criteria_added,
            criteria_missing, verification_changed). "apply": updates its name,
            description and fields, adds the spec's new criteria with the next free id
            (criteria are matched by text, so the existing ones keep their ids) and
            updates their verification; it never rewrites or retires a criterion
            (that is update_ac / delete_ac). New UCs and the stories are created and
            updated as always.

    Returns:
        Import results with counts of created/updated items and any errors,
        plus `items_content` (mutated items.json string) when `items_content`
        was provided.
    """
    if on_existing_uc not in mh.ON_EXISTING_UC:
        return {
            "error": f"on_existing_uc must be one of {list(mh.ON_EXISTING_UC)}, got {on_existing_uc!r}",
            "code": "INVALID_OPTION",
        }
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        parsed = ImportSpec(**spec)

        # UC-706: on the Native backend, suppress the per-item creation audit
        # events during a bulk seed and emit ONE aggregate OP_IMPORT_SPEC at the
        # end (AC-03), so the activity feed isn't flooded with hundreds of rows.
        # Other backends ignore this (they have no audit_log).
        is_native = type(backend).__name__ == "NativeBackend"
        seed_kw: dict[str, Any] = {"emit_audit": False} if is_native else {}

        created_us = 0
        updated_us = 0
        created_uc = 0
        updated_uc = 0
        reported_uc = 0  # UC-12501: existing UCs left as they were (on_existing_uc="report")
        created_ac = 0
        errors: list[str] = []
        gate_inputs: list[dict[str, Any]] = []  # UC-12301 AC-04
        verification_given = False  # UC-12307
        updated_verifications = 0
        warnings: list[dict[str, Any]] = []  # UC-12306: no_exclusions per story
        exclusions_not_stored = False

        def exclusions_of_item(item: Any) -> list[str]:
            return mh.exclusions_of(item.meta) if item is not None else []

        # US-78 / UC-7805: the epics the PRD declares — reuse what exists (by id
        # or name), create the rest — and the key → EP-NN map the stories use.
        epic_report: dict[str, Any] = {"created": [], "reused": [], "assigned": {}, "skipped": None}
        epic_keys: dict[str, str] = {}
        if parsed.epics or any(us.epic for us in parsed.user_stories):
            for e in await backend.list_epics(board_id):
                epic_keys[e.id.lower()] = e.id
                epic_keys.setdefault(e.name.strip().lower(), e.id)
            for e_spec in parsed.epics:
                known = epic_keys.get((e_spec.epic_id or "").lower()) or epic_keys.get(e_spec.name.strip().lower())
                if known:
                    epic_report["reused"].append(known)
                    epic_keys.setdefault(e_spec.name.strip().lower(), known)
                    continue
                try:
                    created = await backend.create_epic(
                        board_id,
                        name=e_spec.name,
                        objective=e_spec.objective,
                        link=e_spec.link,
                        target_date=e_spec.target_date,
                        epic_id=e_spec.epic_id,
                    )
                except EpicError as exc:
                    if exc.code == EPICS_NOT_SUPPORTED:
                        epic_report["skipped"] = exc.message
                        break
                    errors.append(f"Epic {e_spec.epic_id or e_spec.name}: {exc.message}")
                    continue
                epic_report["created"].append(created.id)
                epic_keys[created.id.lower()] = created.id
                epic_keys[created.name.strip().lower()] = created.id

        # UC-7805 AC-03: satellite tags never reach a story title.
        known_satellites = {uc.satellite for us in parsed.user_stories for uc in us.use_cases if uc.satellite}
        known_satellites |= set(await backend.get_board_satellites(board_id) or [])

        for us_spec in parsed.user_stories:
            us_spec.name = _strip_satellite_tags(us_spec.name, known_satellites)
            try:
                # Build US description
                us_desc = (
                    f"# {us_spec.us_id}: {us_spec.name}\n\n"
                    f"**Horas estimadas:** {us_spec.hours}\n"
                    f"**Pantallas:** {us_spec.screens}\n\n"
                    f"{us_spec.description}"
                )

                us_meta = {
                    "tipo": "US",
                    "us_id": us_spec.us_id,
                    "horas": us_spec.hours,
                    "pantallas": us_spec.screens,
                }
                # UC-12306: the story's exclusions, only when the spec says them (an existing
                # story keeps its own otherwise: native and FreeForm merge the meta).
                stores_spec = bool(getattr(backend, "STORES_SPEC_META", False))
                if us_spec.exclusions is not None and stores_spec:
                    us_meta["exclusions"] = us_spec.exclusions

                # Find-or-create US item
                existing_us = await backend.find_item_by_field(board_id, "us_id", us_spec.us_id)
                if us_spec.exclusions is not None:
                    story_exclusions = us_spec.exclusions
                    if us_spec.exclusions and not stores_spec:
                        exclusions_not_stored = True
                else:
                    story_exclusions = exclusions_of_item(existing_us) if stores_spec else []
                if not story_exclusions:
                    warnings.append({
                        "us_id": us_spec.us_id,
                        "code": "no_exclusions",
                        "message": mh.NO_EXCLUSIONS_MESSAGE,
                    })
                module: ModuleDTO | None = None
                if existing_us:
                    # UC-7805: re-seeding a story keeps its state; it follows its
                    # UCs (UC-4305) and moving it back to user_stories lied.
                    us_item = await backend.update_item(
                        board_id,
                        existing_us.id,
                        name=with_item_id(us_spec.us_id, us_spec.name),
                        description=us_desc,
                        meta=us_meta,
                    )
                    updated_us += 1
                else:
                    us_item = await backend.create_item(
                        board_id,
                        name=with_item_id(us_spec.us_id, us_spec.name),
                        description=us_desc,
                        state="user_stories",
                        labels=["US"],
                        **seed_kw,
                        meta=us_meta,
                    )
                    # Create module only for new US items (pass only us_id)
                    module = await backend.create_module(board_id, us_spec.us_id)
                    created_us += 1

                if us_spec.epic and epic_report["skipped"] is None:
                    target = epic_keys.get(us_spec.epic.strip().lower())
                    if target is None:
                        errors.append(f"US {us_spec.us_id}: epic {us_spec.epic!r} is neither declared nor on the board")
                    else:
                        try:
                            await backend.set_us_epic(board_id, us_item.id, target)
                            epic_report["assigned"][us_spec.us_id] = target
                        except EpicError as exc:
                            if exc.code == EPICS_NOT_SUPPORTED:
                                epic_report["skipped"] = exc.message
                            else:
                                errors.append(f"US {us_spec.us_id}: {exc.message}")

                new_uc_item_ids: list[str] = []

                for uc_spec in us_spec.use_cases:
                    try:
                        def _uc_description(criteria_lines: list[tuple[str, str]]) -> str:
                            # UC-12501: the criteria with their real ids, never by position.
                            ac_lines = "\n".join(f"- {i}: {t}" for i, t in criteria_lines)
                            return (
                                f"# {uc_spec.uc_id}: {uc_spec.name}\n\n"
                                f"**User Story:** {us_spec.us_id}: {us_spec.name}\n"
                                f"**Actor:** {uc_spec.actor}\n"
                                f"**Horas estimadas:** {uc_spec.hours}\n"
                                f"**Pantallas:** {uc_spec.screens}\n\n"
                                f"## Criterios de Aceptacion\n{ac_lines}\n\n"
                                f"## Contexto\n{uc_spec.context}"
                            )

                        # Build labels for UC
                        uc_labels = ["UC"]
                        if uc_spec.actor:
                            uc_labels.append(f"Actor:{uc_spec.actor}")

                        uc_meta = {
                            "tipo": "UC",
                            "uc_id": uc_spec.uc_id,
                            "us_id": us_spec.us_id,
                            "horas": uc_spec.hours,
                            "pantallas": uc_spec.screens,
                            "actor": uc_spec.actor,
                        }
                        if uc_spec.satellite:
                            ok, err = await mh.check_satellite(backend, board_id, uc_spec.satellite)
                            if ok:
                                uc_meta["satellite"] = uc_spec.satellite
                            else:
                                errors.append(f"UC {uc_spec.uc_id}: {err}")

                        # UC-12307: how each criterion is checked, when the spec says it.
                        if any(uc_spec.acceptance_verifications):
                            verification_given = True

                        def _create_kw(metas: dict[str, str]) -> dict[str, Any]:
                            by_ac = {a: {"verification": v} for a, v in metas.items() if v}
                            return {**seed_kw, **({"meta_by_ac": by_ac} if by_ac else {})}

                        existing_uc = await backend.find_item_by_field(board_id, "uc_id", uc_spec.uc_id)
                        if existing_uc:
                            # UC-12501 AC-04: a UC that exists is only changed when asked for.
                            existing_acs = await backend.get_acceptance_criteria(board_id, existing_uc.id)
                            plan = mh.plan_existing_uc(
                                existing_name=_clean_name(existing_uc.name, uc_spec.uc_id),
                                existing_meta=existing_uc.meta,
                                existing_description=existing_uc.description,
                                existing_acs=existing_acs,
                                retired=await backend.get_retired_criteria(board_id, existing_uc.id),
                                spec_name=uc_spec.name,
                                spec_meta=uc_meta,
                                spec_context=uc_spec.context,
                                spec_criteria=list(uc_spec.acceptance_criteria),
                                spec_verifications=list(uc_spec.acceptance_verifications),
                                stores_meta=bool(getattr(backend, "STORES_SPEC_META", False)),
                            )
                            apply = on_existing_uc == "apply"
                            warnings.append(_uc_exists_warning(uc_spec.uc_id, plan, applied=apply))
                            gate_acs = [(ac.id, ac.text, ac.spec_rules) for ac in existing_acs]
                            if apply:
                                uc_item = await backend.update_item(
                                    board_id,
                                    existing_uc.id,
                                    name=with_item_id(uc_spec.uc_id, uc_spec.name),
                                    description=_uc_description(plan["final"]),
                                    labels=uc_labels,
                                    parent_id=us_item.id,
                                    meta=uc_meta,
                                )
                                updated_uc += 1
                                if plan["new"]:
                                    await backend.create_acceptance_criteria(
                                        board_id, uc_item.id, plan["new"], **_create_kw(plan["new_verifications"])
                                    )
                                    created_ac += len(plan["new"])
                                    gate_acs += [(i, t, mh.SPEC_RULES_VERSION) for i, t in plan["new"]]
                                for ac_id, wanted in plan["verification_updates"]:
                                    await backend.update_acceptance_criterion(
                                        board_id, uc_item.id, ac_id, meta={"verification": wanted}
                                    )
                                    updated_verifications += 1
                            else:
                                uc_item = existing_uc
                                reported_uc += 1
                        else:
                            criteria = [
                                (f"AC-{idx:02d}", ac_text)
                                for idx, ac_text in enumerate(uc_spec.acceptance_criteria, 1)
                            ]
                            uc_item = await backend.create_item(
                                board_id,
                                name=with_item_id(uc_spec.uc_id, uc_spec.name),
                                description=_uc_description(criteria),
                                state="backlog",
                                labels=uc_labels,
                                parent_id=us_item.id,
                                meta=uc_meta,
                                **seed_kw,
                            )
                            created_uc += 1
                            if criteria:
                                verifs = {
                                    f"AC-{idx:02d}": v
                                    for idx, v in enumerate(uc_spec.acceptance_verifications, 1)
                                    if v
                                }
                                await backend.create_acceptance_criteria(
                                    board_id, uc_item.id, criteria, **_create_kw(verifs)
                                )
                                created_ac += len(criteria)
                            gate_acs = [(i, t, mh.SPEC_RULES_VERSION) for i, t in criteria]
                        # UC-12301 AC-04: the criteria the UC ends up with, for the spec gate.
                        gate_inputs.append({
                            "uc_id": uc_spec.uc_id,
                            "acs": [{"ac_id": i, "text": t, "spec_rules": r} for i, t, r in gate_acs],
                        })

                        # Only track new UCs for module linking
                        if not existing_uc:
                            new_uc_item_ids.append(uc_item.id)

                    except Exception as e:
                        errors.append(f"UC {uc_spec.uc_id}: {str(e)}")
                        logger.error("import_uc_error", uc_id=uc_spec.uc_id, error=str(e))

                # Add only new UC items to module
                if new_uc_item_ids:
                    if module:
                        # Module was just created for new US
                        await backend.add_items_to_module(board_id, module.id, new_uc_item_ids)
                    elif existing_us:
                        # US existed — create module (finds existing US card/item)
                        # In Trello this creates a new checklist; in Plane a new module
                        try:
                            existing_module = await backend.create_module(board_id, us_spec.us_id)
                            await backend.add_items_to_module(board_id, existing_module.id, new_uc_item_ids)
                        except Exception:
                            logger.warning(
                                "import_module_link_skip",
                                us_id=us_spec.us_id,
                                msg="Could not link new UCs to module",
                            )

            except Exception as e:
                errors.append(f"US {us_spec.us_id}: {str(e)}")
                logger.error("import_us_error", us_id=us_spec.us_id, error=str(e))

        # UC-706 (AC-03): one aggregate audit event for the whole seed, so the
        # Cloud panel refreshes once with a "seeded N items" event instead of
        # hundreds of per-item rows. Only when something was actually created.
        if is_native and (created_us or created_uc or created_ac):
            await backend.emit_import_spec_event(
                board_id,
                counts={"us": created_us, "uc": created_uc, "ac": created_ac},
            )

        result = {
            "created": {"us": created_us, "uc": created_uc, "ac": created_ac},
            "updated": {"us": updated_us, "uc": updated_uc},
            "errors": errors,
        }
        if reported_uc:
            result["unchanged"] = {"uc": reported_uc}  # UC-12501: see the uc_exists warnings
        if epic_keys or epic_report["skipped"]:
            result["epics"] = epic_report
        if warnings:
            result["warnings"] = warnings  # UC-12306 no_exclusions, UC-12501 uc_exists
        if exclusions_not_stored:
            result["exclusions_not_stored"] = True  # UC-12306: Trello and Plane
        if updated_verifications:
            result["updated"]["ac_verification"] = updated_verifications
        if verification_given and not getattr(backend, "STORES_SPEC_META", False):
            result["verification_not_stored"] = True  # UC-12307: Trello and Plane have nowhere for it
        if gate_inputs:
            from .enforcement import spec_gate_summary

            result["spec_gate"] = await spec_gate_summary(ctx, board_id, gate_inputs)
        if items_content is not None:
            result["items_content"] = backend.get_items_content()
        return result
    finally:
        await backend.close()


# ═══════════════════════════════════════════════════════════════════════
# USER STORIES (4 tools)
# ═══════════════════════════════════════════════════════════════════════


async def list_us(
    board_id: str,
    ctx: Context,
    status: str | None = None,
    items_content: str | None = None,
) -> list[dict[str, Any]]:
    """List all User Stories on the board/project.

    Filters items with label US. Optionally filter by workflow
    status (user_stories, backlog, in_progress, review, done).

    Args:
        board_id: Board/project ID
        status: Optional workflow state filter

    Returns:
        List of US summaries with progress metrics.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_board_summary(board_id)
        stories = [i for i in items if _is_us(i) and not (status and i.state != status)]
        children = {s.id: _get_uc_children(items, _get_us_id(s)) for s in stories}
        counts = await _ac_counts(backend, board_id, [uc for ucs in children.values() for uc in ucs])

        result: list[dict[str, Any]] = []
        for item in stories:
            us_id = _get_us_id(item)
            hours = _extract_meta_float(item, "horas")
            screens = _extract_meta_str(item, "pantallas")

            uc_children = children[item.id]
            uc_done = sum(1 for c in uc_children if c.state == "done")
            ac_total = sum(counts[uc.id][0] for uc in uc_children)
            ac_done = sum(counts[uc.id][1] for uc in uc_children)

            result.append(
                {
                    "us_id": us_id,
                    "name": item.name,
                    "hours": hours,
                    "status": item.state,
                    "screens": screens,
                    "epic_id": item.meta.get("epic_id") or None,
                    "satellites": _satellites_of(uc_children),
                    "uc_total": len(uc_children),
                    "uc_done": uc_done,
                    "ac_total": ac_total,
                    "ac_done": ac_done,
                }
            )

        return result
    finally:
        await backend.close()


async def get_us(
    board_id: str,
    us_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get detailed information about a User Story and its Use Cases.

    Reads the US item and all child UC items.

    Args:
        board_id: Board/project ID
        us_id: User Story ID (e.g., "US-01")

    Returns:
        Full US detail with child UCs, attachments, and progress.
        A UC made from a Stitch Loop insight also carries `stitch_insight` (UC-16902).
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, us_id=us_id)

        us_item = _find_us_item(items, us_id)
        if not us_item:
            return {"error": f"User Story {us_id} not found", "code": "US_NOT_FOUND"}

        # Get attachments
        attachments = await backend.get_attachments(board_id, us_item.id)
        attach_list = [{"name": a.name, "url": a.url, "date": a.created_at} for a in attachments]

        # Get child UCs
        uc_children = _get_uc_children(items, us_id)
        counts = await _ac_counts(backend, board_id, uc_children)
        use_cases: list[dict[str, Any]] = []
        for uc_item in uc_children:
            uc_id = _get_uc_id(uc_item)
            uc_hours = _extract_meta_float(uc_item, "horas")
            actor = _extract_meta_str(uc_item, "actor")

            ac_total, ac_done = counts[uc_item.id]
            insight = _stitch_insight_of(uc_item.description)

            use_cases.append(
                {
                    "uc_id": uc_id,
                    "name": uc_item.name,
                    "actor": actor,
                    "hours": uc_hours,
                    "status": uc_item.state,
                    "satellite": uc_item.meta.get("satellite") or None,
                    "ac_total": ac_total,
                    "ac_done": ac_done,
                    # UC-16902: only when the UC comes from a Loop insight.
                    **({"stitch_insight": insight} if insight else {}),
                }
            )

        return {
            "us_id": us_id,
            "name": us_item.name,
            "hours": _extract_meta_float(us_item, "horas"),
            "status": us_item.state,
            "screens": _extract_meta_str(us_item, "pantallas"),
            "epic_id": us_item.meta.get("epic_id") or None,
            "satellites": _satellites_of(uc_children),
            "description": us_item.description,
            # UC-12306: what the story leaves out ([] when it does not say).
            "exclusions": mh.exclusions_of(us_item.meta),
            "use_cases": use_cases,
            "attachments": attach_list,
        }
    finally:
        await backend.close()


@returns_items_content
async def move_us(
    board_id: str,
    us_id: str,
    target: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Move a User Story and its Use Cases through the workflow.

    Movement rules:
    - user_stories: moves US + ALL UCs to User Stories
    - backlog: moves US to Backlog + UCs in User Stories to Backlog
    - in_progress: moves US to In Progress + UCs in User Stories/Backlog to Backlog
    - review: ONLY if all UCs are in Review or Done
    - done: ONLY if ALL UCs are in Done

    Args:
        board_id: Board/project ID
        us_id: User Story ID (e.g., "US-01")
        target: Target workflow state

    Returns:
        Movement result with count of UCs moved and any errors.
    """
    if target not in WORKFLOW_LIST_NAMES:
        return {
            "error": f"Invalid target: {target}. Must be one of: {list(WORKFLOW_LIST_NAMES.keys())}",
            "code": "INVALID_TARGET",
        }

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, us_id=us_id)

        us_item = _find_us_item(items, us_id)
        if not us_item:
            return {"error": f"User Story {us_id} not found", "code": "US_NOT_FOUND"}

        uc_children = _get_uc_children(items, us_id)
        ucs_moved = 0
        errors: list[str] = []

        # Validate state transitions
        if target == "review":
            review_done_states = {"review", "done"}
            for uc in uc_children:
                if uc.state not in review_done_states:
                    uc_id = _get_uc_id(uc)
                    return {
                        "error": f"Cannot move to review: UC {uc_id} is in '{uc.state}'",
                        "code": "UC_NOT_READY_FOR_REVIEW",
                    }

        elif target == "done":
            for uc in uc_children:
                if uc.state != "done":
                    uc_id = _get_uc_id(uc)
                    return {
                        "error": f"Cannot move to done: UC {uc_id} is in '{uc.state}'",
                        "code": "UC_NOT_DONE",
                    }

        # Move US
        await backend.update_item(board_id, us_item.id, state=target)

        # Move children based on rules
        if target == "user_stories":
            for uc in uc_children:
                await backend.update_item(board_id, uc.id, state=target)
                ucs_moved += 1

        elif target == "backlog":
            for uc in uc_children:
                if uc.state == "user_stories":
                    await backend.update_item(board_id, uc.id, state="backlog")
                    ucs_moved += 1

        elif target == "in_progress":
            for uc in uc_children:
                if uc.state in ("user_stories", "backlog"):
                    await backend.update_item(board_id, uc.id, state="backlog")
                    ucs_moved += 1

        return {
            "us_id": us_id,
            "new_status": target,
            "ucs_moved": ucs_moved,
            "errors": errors,
        }
    finally:
        await backend.close()


async def get_us_progress(
    board_id: str,
    us_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get detailed progress for a User Story.

    Reads all child UCs and their acceptance criteria to calculate
    comprehensive progress metrics.

    Args:
        board_id: Board/project ID
        us_id: User Story ID (e.g., "US-01")

    Returns:
        Progress detail with UC-level and AC-level completion stats.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, us_id=us_id)

        us_item = _find_us_item(items, us_id)
        if not us_item:
            return {"error": f"User Story {us_id} not found", "code": "US_NOT_FOUND"}

        uc_children = _get_uc_children(items, us_id)
        counts = await _ac_counts(backend, board_id, uc_children)

        ucs_data: list[dict[str, Any]] = []
        total_acs = 0
        passed_acs = 0
        hours_total = 0.0
        hours_done = 0.0

        for uc_item in uc_children:
            uc_id = _get_uc_id(uc_item)
            uc_hours = _extract_meta_float(uc_item, "horas")
            is_done = uc_item.state == "done"

            acs_total_uc, acs_passed_uc = counts[uc_item.id]

            total_acs += acs_total_uc
            passed_acs += acs_passed_uc
            hours_total += uc_hours
            if is_done:
                hours_done += uc_hours

            ucs_data.append(
                {
                    "uc_id": uc_id,
                    "name": uc_item.name,
                    "status": uc_item.state,
                    "acs_total": acs_total_uc,
                    "acs_passed": acs_passed_uc,
                }
            )

        done_ucs = sum(1 for u in ucs_data if u["status"] == "done")

        return {
            "us_id": us_id,
            "name": us_item.name,
            "total_ucs": len(ucs_data),
            "done_ucs": done_ucs,
            "total_acs": total_acs,
            "passed_acs": passed_acs,
            "hours_total": hours_total,
            "hours_done": hours_done,
            "ucs": ucs_data,
        }
    finally:
        await backend.close()


# ═══════════════════════════════════════════════════════════════════════
# USE CASES (5 tools)
# ═══════════════════════════════════════════════════════════════════════


async def list_uc(
    board_id: str,
    ctx: Context,
    us_id: str | None = None,
    status: str | None = None,
    items_content: str | None = None,
) -> list[dict[str, Any]]:
    """List Use Cases on the board/project, optionally filtered by parent US or status.

    Args:
        board_id: Board/project ID
        us_id: Optional parent US ID filter (e.g., "US-01")
        status: Optional workflow state filter (user_stories, backlog, in_progress, review, done)

    Returns:
        List of UC summaries with AC progress.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        if us_id:
            items = await backend.list_story_items(board_id, us_id=us_id)
        else:
            items = await backend.list_board_summary(board_id)

        selected: list[tuple[ItemDTO, str]] = []
        for item in items:
            if not _is_uc(item):
                continue
            item_us_id = _extract_meta_str(item, "us_id")
            # Also check parent_id for Plane-style hierarchy
            if not item_us_id and item.parent_id:
                parent = next((i for i in items if i.id == item.parent_id), None)
                if parent:
                    item_us_id = _get_us_id(parent)
            if us_id and item_us_id != us_id:
                continue
            if status and item.state != status:
                continue
            selected.append((item, item_us_id))

        counts = await _ac_counts(backend, board_id, [item for item, _ in selected])
        result: list[dict[str, Any]] = []
        for item, item_us_id in selected:
            uc_id = _get_uc_id(item)
            hours = _extract_meta_float(item, "horas")
            screens = _extract_meta_str(item, "pantallas")
            actor = _extract_meta_str(item, "actor")

            ac_total, ac_done = counts[item.id]

            result.append(
                {
                    "uc_id": uc_id,
                    "us_id": item_us_id,
                    "name": item.name,
                    "actor": actor,
                    "hours": hours,
                    "status": item.state,
                    "screens": screens,
                    "satellite": item.meta.get("satellite") or None,
                    "epic_id": _epic_of_us(items, item_us_id),
                    "ac_total": ac_total,
                    "ac_done": ac_done,
                }
            )

        return result
    finally:
        await backend.close()


async def get_uc(
    board_id: str,
    uc_id: str,
    ctx: Context,
    items_content: str | None = None,
    plan_content: str | None = None,
) -> dict[str, Any]:
    """Get full details of a Use Case, optimized for LLM consumption.

    Reads the UC item, its acceptance criteria, and attachments,
    returning a complete JSON representation.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        items_content: FreeForm content-passing (UC-660). Read-only — pass
            items.json as a string for remote MCP so the detail reflects the
            client's board without the server touching disk. Used by start_uc
            and find_next_uc to forward the in-memory board.
        plan_content: UC-12604. The text of the UC's plan (the client reads it): when a
            criterion's receipt does not say its phase, it comes from the plan's
            **Criterios:** lines.

    Returns:
        Complete UC detail with acceptance criteria, context, and attachments.
        Each done criterion carries `repeatable_test` (true when at least one
        receipt of type "test" passes) and, when false, the flag
        "sin_prueba_que_se_repita" in `flags` (UC-11703): nothing re-checks
        it automatically. A pending criterion has `repeatable_test: null`.
        Each criterion also has `phase`, `files` and `test` (UC-12604): from its last
        passing receipt that brings them, the phase otherwise from `plan_content`;
        `files` are only the receipt's, and the files the plan expects for that
        phase come apart in `plan_files`.
        Retired criteria (UC-12501) come apart, under `retired_criteria`, with
        their reason, date, who retired them and their receipts; they keep
        their id, which is never used again in that UC.
        `text_hash` is the hash of a criterion's text that `specbox recibo` signs
        (UC-17403); only on native boards.
        `exam_seals` is the exam sealed in each repository (UC-17302) and `exam_checks`
        what changed in the last delivery checked (UC-17303); only when there is any.
        On native boards, `machine_receipt` of a criterion is who signed it ({machine, repo, commit,
        at}, or null) and `proof` tells «signed» (by a machine), «declared» (done, but only the
        session says so) and null (neither) (UC-17404). `machine_receipt` of the UC sums them up:
        {signed, total, missing: automatic criteria not signed, declared: the ones no machine checks
        and are not signed, authorized_machines, receipts: the last one of each repository
        ({repo, commit, result: green|red, machine, at})}.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        # UC-11402: the UC and its story are all get_uc shows; the other UCs
        # of the story stay in the database.
        items = await backend.list_story_items(board_id, uc_id=uc_id, with_siblings=False)

        uc_item = _find_uc_item(items, uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        # Get parent US info
        item_us_id = _extract_meta_str(uc_item, "us_id")
        if not item_us_id and uc_item.parent_id:
            parent = next((i for i in items if i.id == uc_item.parent_id), None)
            if parent:
                item_us_id = _get_us_id(parent)

        us_name = ""
        if item_us_id:
            us_item = _find_us_item(items, item_us_id)
            if us_item:
                us_name = _clean_name(us_item.name, item_us_id)

        # Get ACs, each with its receipts (US-56/UC-5601). The Native board
        # stores them per AC; for any AC without stored receipts (Trello, Plane,
        # FreeForm, or a Native AC marked before UC-5601) they are rebuilt from
        # the UC comments, with the author unknown.
        acs = await backend.get_acceptance_criteria(board_id, uc_item.id)
        from_comments: dict[str, list[dict[str, Any]]] = {}
        verdicts: dict[str, dict[str, Any]] = {}
        if any(not ac.evidence and ac.verdict is None for ac in acs):
            comments = await backend.get_comments(board_id, uc_item.id)
            from_comments = evidence_from_comments(comments)
            verdicts = verdicts_from_comments(comments)
        contract = None
        if plan_content:
            from ..plan_contract import parse_plan_contract

            contract = parse_plan_contract(plan_content, default_uc=uc_id)
        ac_list = []
        for ac in acs:
            stored = bool(ac.evidence) or ac.verdict is not None
            evidence = ac.evidence if stored else from_comments.get(ac.id, [])
            # UC-11702: cada recibo dice con qué commit se comprobó; uno anterior a que existiera
            # el campo sale sin commit (null), nunca con uno deducido.
            evidence = [{**e, "commit": e.get("commit"), "repo": e.get("repo")} for e in evidence]
            verdict = ac.verdict if stored else verdicts.get(ac.id)
            # US-76: el veredicto de mark_ac es una verificación de la sesión (en autopilot la firma
            # la persona dueña del token aunque marque el agente), no una aceptación humana.
            # `accepted` queda como alias de `verified` para quien ya lo lee.
            verified = accepted_from(ac.done, verdict)
            # UC-11703: un criterio hecho sin un recibo «test» que pase lleva la marca: nada lo
            # vuelve a comprobar solo. No dice que falle. Se calcula al leer.
            repeatable = repeatable_test(ac.done, evidence)
            ac_list.append(
                {
                    "id": ac.id,
                    "text": ac.text,
                    "done": ac.done,
                    # UC-12307: how it is checked (None when the criterion does not say).
                    "verification": getattr(ac, "verification", None),
                    # UC-17403: what `specbox recibo` signs for this criterion; only on native boards.
                    **({"text_hash": ac.text_hash} if getattr(ac, "text_hash", None) else {}),
                    "evidence": evidence,
                    "verified": verified,
                    "accepted": verified,
                    "repeatable_test": repeatable,
                    "flags": [NO_REPEATABLE_TEST] if repeatable is False else [],
                    # UC-12604: su fase del plan, sus ficheros y su prueba, del último recibo que
                    # pasa y los trae; la fase, si no, del plan que pase el cliente.
                    **_criterion_links(evidence, contract, uc_id, ac.id),
                }
            )

        # US-76 (UC-7601): la aceptación de una persona, por UC, que solo da el panel.
        human_acceptance = await backend.get_uc_acceptance(board_id, uc_item.id)

        # Get attachments
        attachments = await backend.get_attachments(board_id, uc_item.id)
        attach_list = [{"name": a.name, "url": a.url, "date": a.created_at} for a in attachments]

        # Extract metadata
        hours = _extract_meta_float(uc_item, "horas")
        screens_raw = _extract_meta_str(uc_item, "pantallas")
        actor = _extract_meta_str(uc_item, "actor")
        context = _extract_meta_str(uc_item, "context")

        screens = [s.strip() for s in screens_raw.split(",") if s.strip()] if screens_raw else []

        result: dict[str, Any] = {
            "uc_id": uc_id,
            "name": _clean_name(uc_item.name, uc_id),
            "us_id": item_us_id,
            "us_name": us_name,
            "satellite": uc_item.meta.get("satellite") or None,
            "epic_id": _epic_of_us(items, item_us_id),
            "actor": actor,
            "hours": hours,
            "screens": screens,
            "status": uc_item.state,
            "acceptance_criteria": ac_list,
            "human_acceptance": human_acceptance,
            "context": context,
            "description_raw": uc_item.description,
            "attachments": attach_list,
            # Backend-agnostic identifiers
            "backend_item_id": uc_item.id,
            "backend_item_url": uc_item.url,
            "card_id": uc_item.id,
            "card_url": uc_item.url,
        }
        # UC-12402: quién la implementa y los últimos veredictos de revisión (solo si hay).
        from ..review import SHOWN_VERDICTS

        implementer = uc_item.meta.get("implementer") if isinstance(uc_item.meta, dict) else None
        if isinstance(implementer, dict):
            result["implementer"] = implementer
        try:
            verdicts = await backend.get_review_verdicts(board_id, uc_item)
        except Exception:  # noqa: BLE001 — un tablero sin la tabla 0036 todavía: sin veredictos
            verdicts = []
        if verdicts:
            result["review_verdicts"] = verdicts[-SHOWN_VERDICTS:]
        # UC-12501: los retirados, aparte de los vigentes, con su motivo y su fecha (solo si hay).
        try:
            retired = await backend.get_retired_criteria(board_id, uc_item.id)
        except Exception:  # noqa: BLE001 — un tablero sin la tabla 0039 todavía: sin retirados
            retired = []
        if retired:
            result["retired_criteria"] = retired
        # UC-12603: los ficheros que cambió su PR, si se cerró con ellos.
        closed = (uc_item.meta or {}).get("closed_files")
        if isinstance(closed, list) and closed:
            result["closed_files"] = [f for f in closed if isinstance(f, str)]
        # UC-12502: si una persona aprobó estos criterios (approved), los aprobó y cambiaron (stale) o
        # nunca (none). Solo native y FreeForm la guardan. «Aprobada por migración» la dicen start_uc y
        # find_next_uc, que leen la política del tablero.
        if getattr(backend, "STORES_SPEC_META", False):
            from ..approval import approval_state, criteria_fingerprint

            try:
                latest = await backend.get_criteria_approval(board_id, uc_item)
            except Exception:  # noqa: BLE001 — un tablero sin la tabla 0040 todavía
                latest = None
            result["criteria_approval"] = approval_state(latest, criteria_fingerprint(acs))
        # UC-17302: el sello del examen de cada repositorio, con sus marcas (solo si hay).
        try:
            seals = await backend.get_exam_seals(board_id, uc_item)
        except Exception:  # noqa: BLE001 — un tablero sin la tabla 0044 todavía: sin sellos
            seals = []
        if seals:
            from ..examen import exam_criteria, seal_summary

            current = exam_criteria(acs)
            result["exam_seals"] = [seal_summary(s, current) for s in seals]
        # UC-17303: lo último comprobado de la entrega de cada repositorio (solo si hay).
        try:
            checks = await backend.get_exam_checks(board_id, uc_item)
        except Exception:  # noqa: BLE001 — un tablero sin la tabla 0045 todavía: sin comprobaciones
            checks = []
        if checks:
            result["exam_checks"] = checks
        # UC-17404: qué criterios firmó un equipo y cuáles solo declara la sesión.
        if getattr(backend, "STORES_RECEIPTS", False):
            try:
                receipts = await backend.get_machine_receipts(board_id, uc_item)
            except Exception:  # noqa: BLE001 — un tablero sin las tablas 0046 todavía: sin recibos
                receipts = None
            if receipts:
                from ..coordination.enforcement import machine_receipt_result

                for ac in ac_list:
                    signed = receipts["criteria"].get(ac["id"])
                    ac["machine_receipt"] = signed
                    ac["proof"] = "signed" if signed else "declared" if ac["done"] else None
                summary = machine_receipt_result([
                    {"ac_id": ac["id"], "verification": ac["verification"], "signed": bool(ac["machine_receipt"])}
                    for ac in ac_list
                ])
                result["machine_receipt"] = {
                    **{key: summary[key] for key in ("signed", "total", "missing", "declared")},
                    **{key: receipts[key] for key in ("authorized_machines", "receipts")},
                }

        return result
    finally:
        await backend.close()


def _criterion_links(
    evidence: list[dict[str, Any]], contract: Any, uc_id: str, ac_id: str,
) -> dict[str, Any]:
    """UC-12604: fase, ficheros y prueba de un criterio.

    `phase`, `files` y `test` salen del último recibo que pasa y los trae; la fase, si ningún recibo la
    trae, de la fase del plan que cubre el criterio. `files` son solo los ficheros que lo implementan
    según sus recibos; los que el plan espera para esa fase van aparte, en `plan_files`, para no
    confundir lo hecho con lo previsto.
    """
    links: dict[str, Any] = {"phase": None, "files": [], "test": None, "plan_files": []}
    for receipt in reversed(evidence):
        if receipt.get("passed") is False:
            continue
        if links["phase"] is None and receipt.get("phase"):
            links["phase"] = receipt["phase"]
        if not links["files"] and receipt.get("files"):
            links["files"] = list(receipt["files"])
        if links["test"] is None and receipt.get("test"):
            links["test"] = receipt["test"]
    if contract is not None:
        from ..plan_contract import phase_named, phase_of

        # La fase que dice el recibo, si el plan la tiene; si no, la primera que nombra el criterio.
        phase = (phase_named(contract, links["phase"], uc_id, ac_id) if links["phase"] else None) or phase_of(
            contract, uc_id, ac_id
        )
        if phase is not None:
            if links["phase"] is None:
                links["phase"] = phase.title
            links["plan_files"] = list(phase.files)
    return links


@with_behavior_doc_sync
@with_roadmap_sync
@returns_items_content
async def move_uc(
    board_id: str,
    uc_id: str,
    target: str,
    ctx: Context,
    items_content: str | None = None,
    with_roadmap: bool = False,
    with_behavior_doc: bool = False,
    behavior_doc_us_ids: list[str] | None = None,
) -> dict[str, Any]:
    """Move a Use Case to a workflow state.

    When moving to 'done', automatically updates the parent US module/checklist.
    The story always follows its UCs (UC-4305): In Progress while one is being
    worked on, Review when all are in review or done, Done when all are done.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        target: Target state (user_stories, backlog, in_progress, review, done)
        with_behavior_doc: UC-12605, as in `complete_uc`: put by the app-docs-fragment hook so it
            can update the behavior document and take the «superseded» mark off a PRD whose story
            has work again.
        behavior_doc_us_ids: UC-12605, as in `complete_uc`.

    Returns:
        Movement result with parent US update status.
    """
    if target not in WORKFLOW_LIST_NAMES:
        return {"error": f"Invalid target: {target}", "code": "INVALID_TARGET"}

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, uc_id=uc_id)

        uc_item = _find_uc_item(items, uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        # Capture original state for summary (AC-16)
        original_state = uc_item.state or "unknown"

        # Move UC
        await backend.update_item(board_id, uc_item.id, state=target)
        # UC-12402: back to work, the review verdicts expire (0037).
        await _void_review_if_needed(backend, board_id, uc_item, uc_item.state, target)

        # UC-1007 (US-10): moving a UC to `done` releases its native reservation,
        # symmetric to complete_uc. Without this, a UC closed via move_uc(done)
        # leaves an orphan reservation alive in `uc_reservations` indefinitely —
        # the UC is "done" yet still shows in "Reservas activas" until released by
        # hand. Best-effort and only on `done` (other targets keep the reservation
        # so the work stays attributable while in review/backlog) [AC-21]. No-op
        # for non-native backends (no reservations to release).
        if target == "done":
            native_session = await _get_native_session_config(ctx)
            if native_session is not None:
                await _release_reservation_native(native_session, uc_id)

        us_checklist_updated = False
        us_all_done = False
        item_us_id = _extract_meta_str(uc_item, "us_id")
        if not item_us_id and uc_item.parent_id:
            parent = next((i for i in items if i.id == uc_item.parent_id), None)
            if parent:
                item_us_id = _get_us_id(parent)

        if target == "done" and item_us_id:
            us_checklist_updated, us_all_done = await _handle_uc_completion(backend, board_id, items, item_us_id, uc_id)

        # UC-4305: the story follows its UCs (in progress / review / done).
        us_state_change = await _sync_parent_us_state(backend, board_id, uc_item, target, items)

        result = {
            "uc_id": uc_id,
            "new_status": target,
            "us_checklist_updated": us_checklist_updated,
            "us_all_done": us_all_done,
            "summary": f"{uc_id} movido de {original_state} a {target}",
        }
        # UC-12603: cerrar así no guarda los ficheros de su PR; un cambio posterior en ellos no avisará.
        if target == "done" and getattr(backend, "STORES_SPEC_META", False) and not (uc_item.meta or {}).get("closed_files"):
            from ..closed_files import NO_FILES_AT_CLOSE_NOTICE

            result["closed_files_missing"] = NO_FILES_AT_CLOSE_NOTICE
        if us_state_change:
            result["us_state_change"] = us_state_change
        return result
    finally:
        await backend.close()


async def start_uc(
    board_id: str,
    uc_id: str,
    ctx: Context,
    items_content: str | None = None,
    policy_content: str | None = None,
    client_session_id: str = "",
    client_agent_id: str = "",
    client_agent_type: str = "",
) -> dict[str, Any]:
    """Start working on a Use Case.

    Shortcut that moves the UC to In Progress, moves its story to In Progress
    when it was not there yet (UC-4305), adds a timestamp comment, and returns
    the full UC detail for the LLM to work with.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        items_content: FreeForm content-passing (UC-660). Pass items.json as a
            string when the MCP server is remote; the mutated string is returned
            under `items_content`. Omit for local MCP / disk mode.

    `client_session_id`, `client_agent_id` and `client_agent_type` (UC-12402) are the Claude Code
    context that starts the UC; the agent-identity / freeform-fragment hooks fill them from the hook
    input, never the model. They are kept as the UC's implementer, so that a review verdict from the
    same context is rejected (record_review_verdict).

    Returns:
        Full UC detail (same as get_uc) for immediate use, plus `items_content`
        (mutated items.json string) when `items_content` was provided, and
        `us_state_change` when the story moved.
    """
    from ..review import client_identity, implementer_record

    identity = client_identity(client_session_id, client_agent_id, client_agent_type)
    # Native sessions go through the reservation-aware path: reserve + in_progress
    # in one transaction (no orphan reservation) [AC-18], conflict carries owner /
    # reserved_at / branch [AC-19].
    native_session = await _get_native_session_config(ctx)
    if native_session is not None:
        reservation_result = await _start_uc_native(native_session, board_id, uc_id, ctx)
        if reservation_result.get("error"):
            return reservation_result
        # UC-4305: the story follows its UCs.
        backend = await get_session_backend(ctx)
        try:
            uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
            us_state_change = (
                await _sync_parent_us_state(backend, board_id, uc_item, "in_progress") if uc_item else None
            )
            if uc_item:  # UC-12402: who implements, to tell an independent review apart
                developer = ((reservation_result.get("active_uc_marker") or {}).get("reservation") or {}).get(
                    "developer_id", ""
                )
                await _record_implementer(backend, board_id, uc_item, implementer_record(
                    developer, identity, datetime.now(timezone.utc).isoformat()))
        finally:
            await backend.close()
        # Fall through to return the full UC detail.
        detail = await get_uc(board_id, uc_id, ctx)
        if "error" not in detail:
            if us_state_change:
                detail["us_state_change"] = us_state_change
            # UC-12216: the client writes it with the remote MCP (uc-state-marker hook).
            marker = dict(reservation_result.get("active_uc_marker") or {})
            marker.update(await _marker_extras(ctx, board_id, uc_id, uc_item, None, policy_content))
            detail["active_uc_marker"] = marker
            if reservation_result.get("criteria_approval"):
                detail["criteria_approval"] = reservation_result["criteria_approval"]  # UC-12502
            detail = attach_warnings(detail, reservation_result.get("enforcement_warnings") or [])
        return detail

    from .enforcement import start_gate

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        # UC-12301: the EP-20 measures of start_uc, before anything moves. A block returns the
        # error with the board untouched (no items_content: there is nothing to merge).
        gate = await start_gate(ctx, board_id, uc_id, uc_item, backend, policy_content=policy_content)
        if gate.get("error"):
            return {**gate["error"], **_gate_extras(gate)}

        # Move to in_progress
        await backend.update_item(board_id, uc_item.id, state="in_progress")
        await _void_review_if_needed(backend, board_id, uc_item, uc_item.state, "in_progress")
        # UC-12402: who implements, to tell an independent review apart.
        await _record_implementer(backend, board_id, uc_item, implementer_record(
            "", identity, datetime.now(timezone.utc).isoformat()))

        # UC-4305: the story follows its UCs.
        us_state_change = await _sync_parent_us_state(backend, board_id, uc_item, "in_progress")

        # Add timestamp comment
        now = datetime.now(timezone.utc).isoformat()
        await backend.add_comment(board_id, uc_item.id, f"Desarrollo iniciado: {now}")

        # Write active UC marker for spec-guard.mjs enforcement.
        # In content-passing mode the marker is the client's responsibility
        # (the server has no client filesystem) — skip the server-side write;
        # the answer carries it for the uc-state-marker hook (UC-12216).
        feature = _extract_meta_str(uc_item, "feature", uc_id)
        us_id = _extract_meta_str(uc_item, "us_id")
        if items_content is None:
            marker = _write_active_uc_marker(uc_id, board_id, feature, us_id=us_id)
        else:
            marker = _active_uc_marker(uc_id, board_id, feature, us_id=us_id)
        marker.update(await _marker_extras(ctx, board_id, uc_id, uc_item, items_content, policy_content))

        # Content-passing: capture the mutated board now (before close), then
        # build the detail from it. get_uc re-parses the same string, so the
        # in_memory mutation (state=in_progress) is reflected.
        if items_content is not None:
            mutated = backend.get_items_content()
    finally:
        await backend.close()

    if items_content is not None:
        detail = await get_uc(board_id, uc_id, ctx, items_content=mutated)
        if "error" not in detail:
            detail["items_content"] = mutated
            if us_state_change:
                detail["us_state_change"] = us_state_change
            detail["active_uc_marker"] = marker
            detail.update(_gate_extras(gate))
            detail = attach_warnings(detail, gate["warnings"])
        return detail

    # Disk mode: return full UC detail (creates a new backend session)
    detail = await get_uc(board_id, uc_id, ctx)
    if "error" not in detail:
        if us_state_change:
            detail["us_state_change"] = us_state_change
        detail["active_uc_marker"] = marker
        if gate.get("criteria_approval"):
            detail["criteria_approval"] = gate["criteria_approval"]  # UC-12502
        detail = attach_warnings(detail, gate["warnings"])
    return detail


async def _record_implementer(backend: Any, board_id: str, uc_item: Any, implementer: dict[str, Any]) -> None:
    """UC-12402: guarda quién arrancó la UC; nunca hace fallar start_uc."""
    try:
        await backend.set_uc_implementer(board_id, uc_item, implementer)
    except Exception as e:  # noqa: BLE001 — sin implementador, la revisión pide un subagente
        logger.warning("record_implementer_failed", error=str(e))


async def _void_review_if_needed(backend: Any, board_id: str, uc_item: Any, old_state: Any, new_state: str) -> None:
    """UC-12402 (0037): al volver a trabajo, los veredictos de revisión de la UC caducan.

    Native lo hace su trigger en la misma transacción; el resto, en el meta. Nunca hace fallar el
    movimiento: la UC ya cambió de estado.
    """
    from ..review import voids_review

    if not voids_review(old_state, new_state):
        return
    try:
        await backend.void_review_verdicts(board_id, uc_item, datetime.now(timezone.utc).isoformat())
    except Exception as e:  # noqa: BLE001
        logger.warning("void_review_verdicts_failed", error=str(e))


def _gate_extras(gate: dict[str, Any]) -> dict[str, Any]:
    """Lo que el hook freeform-fragment escribe en el cliente tras start_uc (UC-12301).

    ``event_line`` (una línea JSON por evento, como en skip_enforcement) va a
    doc/tracking/enforcement_events.jsonl; ``policy_content``, a doc/tracking/policy.json.
    """
    extras: dict[str, Any] = {}
    if gate.get("criteria_approval"):
        extras["criteria_approval"] = gate["criteria_approval"]  # UC-12502, también «aprobada por migración»
    if gate.get("event_lines"):
        extras["event_line"] = "\n".join(gate["event_lines"])
    if gate.get("policy_content") is not None:
        extras["policy_content"] = gate["policy_content"]
    return extras


async def _marker_extras(
    ctx: Context, board_id: str, uc_id: str, uc_item: Any, items_content: str | None, policy_content: str | None
) -> dict[str, Any]:
    """UC-12211: lo que el marcador sabe de la UC para las medidas: «sin PRD» y «anterior a la regla»."""
    from .enforcement import marker_policy_extras

    extras: dict[str, Any] = {}
    reason = (getattr(uc_item, "meta", None) or {}).get("no_prd_reason")
    if isinstance(reason, str) and reason.strip():
        extras["no_prd_reason"] = reason.strip()
    extras.update(await marker_policy_extras(ctx, board_id, uc_id, items_content, policy_content))
    return extras


async def _get_native_session_config(ctx: Context) -> dict[str, str] | None:
    """Return the native session config, or None if the session is not native."""
    config = await ctx.get_state(BACKEND_STATE_KEY)
    if config and config.get("backend_type") == "native":
        return config
    return None


async def _start_uc_native(session: dict[str, str], board_id: str, uc_id: str, ctx: Context) -> dict[str, Any]:
    """Reserve + set in_progress atomically for a native session [AC-18, AC-19].

    Authenticates (Frontier 1), resolves the UC's DB id, then reserves and flips
    state in one transaction. Writes the active_uc marker with a cache of the
    remote reservation [AC-21]. Returns ``{}``-ish success metadata or a coded
    error.
    """
    from ..coordination.identity import (
        ForbiddenError,
        UnauthenticatedError,
        authenticate_and_authorize,
    )
    from ..coordination.reservations import AlreadyReservedError, start_uc_atomic
    from ..db.pool import get_pool

    project_id = session["project_id"]
    token = session.get("dev_token", "")
    pool = await get_pool()

    # Frontier 1 gate.
    try:
        async with pool.acquire() as conn:
            dev = await authenticate_and_authorize(conn, token=token, project_id=project_id)
    except UnauthenticatedError as e:
        return {"error": str(e), "code": "UNAUTHENTICATED"}
    except ForbiddenError as e:
        return {"error": str(e), "code": "FORBIDDEN"}

    # Resolve the UC's DB id (find by uc_id) and, before reserving anything, pass the EP-20
    # measures of start_uc (UC-12301): a block leaves the UC unreserved and in its state.
    from .enforcement import start_gate

    backend = await get_session_backend(ctx)
    try:
        uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}
        gate = await start_gate(ctx, board_id, uc_id, uc_item, backend, developer_id=dev.developer_id)
    finally:
        await backend.close()
    if gate.get("error"):
        return gate["error"]

    try:
        reservation = await start_uc_atomic(
            pool,
            project_id=project_id,
            uc_db_id=uc_item.id,
            uc_id=uc_id,
            developer_id=dev.developer_id,
        )
    except AlreadyReservedError as e:
        # Conflict carries owner / reserved_at / branch [AC-19].
        return {"error": str(e), **e.to_payload()}

    marker = _write_active_uc_marker(
        uc_id,
        board_id,
        _extract_meta_str(uc_item, "feature", uc_id),
        reservation=reservation.to_public(),
        us_id=_extract_meta_str(uc_item, "us_id"),
    )
    return {
        "success": True,
        "reserved_by": dev.developer_id,
        "active_uc_marker": marker,
        "enforcement_warnings": gate["warnings"],
        **({"criteria_approval": gate["criteria_approval"]} if gate.get("criteria_approval") else {}),
    }


async def _release_uc_native(session: dict[str, str], uc_id: str) -> None:
    """Release a native reservation + audit the completion when completing a UC.

    Symmetric to start_uc (which reserves via _start_uc_native). Also emits the
    UC-506 ``complete_uc`` audit event here because this is the only point in the
    complete_uc flow with an authenticated dev + live connection.

    Best-effort by design: the UC is already moved to ``done`` by the time we get
    here, so a failure to release must NOT abort the completion — an orphan
    reservation is a far smaller problem than a failed ``complete_uc``. Every
    failure path is logged and swallowed. Never raises.

    Behaviour:
      - Owner releases own reservation → deleted [AC-01].
      - No reservation present → ``release_uc`` returns False → no-op.
      - Reservation owned by ANOTHER developer → ``NotReservationOwnerError`` is
        caught and the reservation is left intact (no forced release) [AC-03].
      - Unauthenticated / DB error → logged and swallowed (UC stays done).
    """
    from ..coordination import audit
    from ..coordination.identity import (
        ForbiddenError,
        UnauthenticatedError,
        authenticate_and_authorize,
    )
    from ..coordination.reservations import NotReservationOwnerError, release_uc
    from ..db.pool import get_pool

    project_id = session["project_id"]
    token = session.get("dev_token", "")
    try:
        pool = await get_pool()
        async with pool.acquire() as conn:
            dev = await authenticate_and_authorize(conn, token=token, project_id=project_id)
            # UC-506: audit the completion. This is the only point in the
            # complete_uc flow with an authenticated dev + live conn, so the
            # `complete_uc` lifecycle event is emitted here. The state→done
            # change itself was done by backend.update_item just before; this
            # records WHO closed WHICH uc. Always emitted on completion, even
            # when there is no reservation to release below.
            await audit.record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=project_id,
                operation=audit.OP_COMPLETE_UC,
                target_id=uc_id,
            )
            released = await release_uc(
                conn,
                project_id=project_id,
                uc_id=uc_id,
                developer_id=dev.developer_id,
            )
            if released:
                logger.info("uc_reservation_released_on_complete", project_id=project_id, uc_id=uc_id)
    except NotReservationOwnerError as e:
        # AC-03: another developer holds the reservation — never force a release.
        logger.warning(
            "complete_uc_reservation_owned_by_other",
            project_id=project_id,
            uc_id=uc_id,
            error=str(e),
        )
    except (UnauthenticatedError, ForbiddenError) as e:
        logger.warning("complete_uc_release_auth_failed", uc_id=uc_id, error=str(e))
    except Exception as e:  # noqa: BLE001 — best-effort, the UC is already done
        logger.warning("complete_uc_release_failed", uc_id=uc_id, error=str(e))


async def _release_reservation_native(session: dict[str, str], uc_id: str) -> None:
    """Release a native reservation when a UC is moved to ``done`` via move_uc.

    Sibling of :func:`_release_uc_native`, but it emits ``OP_RELEASE_UC`` (not
    ``OP_COMPLETE_UC``): moving a UC to ``done`` with ``move_uc`` is *not* a
    ``complete_uc`` lifecycle event, so faking one would pollute the activity
    feed [UC-1007 / US-10]. The honest audit event for "the reservation went
    away" is ``release_uc``.

    Best-effort by design — the UC is already ``done`` by the time we get here,
    so a failure to release must NOT abort the move (an orphan reservation is a
    far smaller problem than a failed ``move_uc``). Mirrors the error contract of
    :func:`_release_uc_native`: every failure path is logged and swallowed,
    never raises.

    Behaviour:
      - Owner releases own reservation → deleted [AC-19].
      - No reservation present → ``release_uc`` returns False → no-op.
      - Reservation owned by ANOTHER developer → ``NotReservationOwnerError`` is
        caught and the reservation is left intact (no forced release).
      - Unauthenticated / DB error → logged and swallowed (UC stays done) [AC-20].
    """
    from ..coordination import audit
    from ..coordination.identity import (
        ForbiddenError,
        UnauthenticatedError,
        authenticate_and_authorize,
    )
    from ..coordination.reservations import NotReservationOwnerError, release_uc
    from ..db.pool import get_pool

    project_id = session["project_id"]
    token = session.get("dev_token", "")
    try:
        pool = await get_pool()
        async with pool.acquire() as conn:
            dev = await authenticate_and_authorize(conn, token=token, project_id=project_id)
            released = await release_uc(
                conn,
                project_id=project_id,
                uc_id=uc_id,
                developer_id=dev.developer_id,
            )
            if released:
                # Honest audit: a reservation was released (not a completion).
                await audit.record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=project_id,
                    operation=audit.OP_RELEASE_UC,
                    target_id=uc_id,
                )
                logger.info("uc_reservation_released_on_move_done", project_id=project_id, uc_id=uc_id)
    except NotReservationOwnerError as e:
        # Another developer holds the reservation — never force a release.
        logger.warning(
            "move_uc_reservation_owned_by_other",
            project_id=project_id,
            uc_id=uc_id,
            error=str(e),
        )
    except (UnauthenticatedError, ForbiddenError) as e:
        logger.warning("move_uc_release_auth_failed", uc_id=uc_id, error=str(e))
    except Exception as e:  # noqa: BLE001 — best-effort, the UC is already done
        logger.warning("move_uc_release_failed", uc_id=uc_id, error=str(e))


async def _native_uc_ids_reserved_by_others(session: dict[str, str]) -> set[str]:
    """uc_ids reserved by a developer other than the session's dev [AC-20].

    Best-effort: if the session is unauthenticated we still exclude *all* active
    reservations (an unauthenticated reader should not be steered onto someone
    else's work). Never raises — on any error returns an empty set so
    find_next_uc degrades to its non-reservation behaviour.
    """
    from ..coordination.identity import UnauthenticatedError, resolve_developer
    from ..coordination.reservations import list_active_reservations, reserved_uc_ids_by_others
    from ..db.pool import get_pool

    project_id = session["project_id"]
    token = session.get("dev_token", "")
    try:
        pool = await get_pool()
        async with pool.acquire() as conn:
            try:
                dev = await resolve_developer(conn, token)
                developer_id = dev.developer_id
            except UnauthenticatedError:
                developer_id = None
            if developer_id is not None:
                return await reserved_uc_ids_by_others(conn, project_id, developer_id)
            # Unauthenticated → exclude every active reservation.
            return {r.uc_id for r in await list_active_reservations(conn, project_id)}
    except Exception as e:  # noqa: BLE001 — degrade gracefully, never block discovery
        logger.warning("native_reservation_filter_failed", error=str(e))
        return set()


@with_behavior_doc_sync
@with_roadmap_sync
async def complete_uc(
    board_id: str,
    uc_id: str,
    ctx: Context,
    evidence: str | None = None,
    items_content: str | None = None,
    with_roadmap: bool = False,
    policy_content: str | None = None,
    files: list[str] | None = None,
    repo: str | None = None,
    with_behavior_doc: bool = False,
    behavior_doc_us_ids: list[str] | None = None,
) -> dict[str, Any]:
    """Mark a Use Case as complete.

    Moves to Done, updates the parent US module/checklist, moves the story to
    the state its UCs imply — Done when this was its last pending UC (UC-4305) —
    and optionally adds evidence as a comment.

    Before closing, the `closing_evidence` measure (UC-12401): every criterion must be done, with a
    last verdict that is not «fails» and at least one receipt that passes (mark_ac evidence). With
    the measure in «block», a UC that misses any returns AC_WITHOUT_PASSING_EVIDENCE with each
    criterion and its reason (not_done, no_evidence, failing_evidence) and stays as it was; in
    «warn» it closes and `enforcement_warnings` lists them. A UC started before the measure went to
    «block», or with a skip_enforcement, closes with a warning. `policy_content` is the FreeForm
    doc/tracking/policy.json for the remote MCP (the freeform-fragment hook passes it).

    Then the `machine_receipt` measure (UC-17404), on native boards: every automatic criterion must be
    signed by an authorized machine (`specbox recibo`). In «block» a UC that misses any returns
    AC_WITHOUT_MACHINE_RECEIPT with their ids in `missing` and stays as it was; the rest is as above.
    The count is kept in the UC's `meta.machine_receipt`.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        evidence: Optional evidence text to add as comment
        items_content: FreeForm content-passing (UC-660). Pass items.json as a
            string for remote MCP; the mutated string is returned under
            `items_content`. Omit for local MCP / disk mode.
        files: UC-12603. The files the UC's PR changed (`gh pr view <n> --json files`),
            relative to the repo. Kept in the UC's `meta.closed_files` (added to the list of
            an earlier close) so that a later change in one of them is reported by the drift
            gate with this UC. Native and FreeForm keep it; Trello and Plane answer
            `closed_files_not_stored`. An invalid list closes nothing (INVALID_FILES).
            Calling it again with `files` on a UC already done adds the list without moving it.
        repo: UC-12603. The repository of that PR («owner/name»), kept with its own list in
            `meta.closed_files_by_repo`: in multirepo the drift gate only compares a change with
            the files a closed UC changed in the same repository (a UC with PRs in two
            repositories keeps two lists). A PR over 1000 files closes and keeps the most recent
            (`closed_files_truncated`).
        with_behavior_doc: UC-12605. Put by the app-docs-fragment hook: the answer carries
            `behavior_doc` with the section of the UC's story for `doc/spec/<feature>.md` (its
            closed UCs with their criteria), `sections` (one per story of `behavior_doc_us_ids`
            too) and `complete_stories` (stories with nothing pending: archived, or with every
            non-archived UC done), for the hook to write the behavior document and mark a PRD as
            superseded. Without it the answer is as before.
        behavior_doc_us_ids: UC-12605. The other stories the PRD defines (up to 20), whose
            sections come too; ids that are not «US-NN» are ignored (`ignored_us_ids`).

    Returns:
        Completion result with US update status, plus `items_content` (mutated
        items.json string) when `items_content` was provided, `closed_files`
        (how many the UC keeps) when `files` was given, and `machine_receipt`
        ({signed, total, at}) when that measure was checked.
    """
    from ..closed_files import NO_FILES_AT_CLOSE_NOTICE, ClosedFilesError, merge_closed_files, normalize_closed_files

    try:
        closed_files = normalize_closed_files(files)
    except ClosedFilesError as e:
        return {"error": f"Ficheros del cierre no válidos: {e}", "code": "INVALID_FILES", "uc_id": uc_id}
    closed_repo = (repo or "").strip()
    if closed_repo and not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", closed_repo):
        return {"error": "repo tiene que ser «owner/nombre»", "code": "INVALID_FILES", "uc_id": uc_id}
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, uc_id=uc_id)

        uc_item = _find_uc_item(items, uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        # UC-12401: the closing_evidence measure, before anything moves. A block returns the error
        # with the UC in its state and its reservation kept.
        from .enforcement import closing_gate

        native_session = await _get_native_session_config(ctx)
        developer_id = ""
        if native_session is not None and hasattr(backend, "_require_membership_cached"):
            try:  # who closes: the bloqueo and its correction are signed with it in audit_log
                developer_id = (await backend._require_membership_cached(board_id)).developer_id
            except Exception:  # noqa: BLE001 — the update below re-checks membership and reports it
                developer_id = ""
        gate = await closing_gate(
            ctx, board_id, uc_id, uc_item, backend, policy_content=policy_content, developer_id=developer_id,
        )
        if gate.get("error"):
            return {**gate["error"], **_gate_extras(gate)}

        # Move to done. UC-12603: with the files of its PR, in the same write. UC-17404: and how many
        # criteria a machine had signed.
        counted = {"machine_receipt": gate["machine_receipt"]} if gate.get("machine_receipt") else {}
        closed_meta: dict[str, Any] = dict(counted)
        stores_files = bool(closed_files) and bool(getattr(backend, "STORES_SPEC_META", False))
        kept_files: list[str] = []
        truncated = False
        if stores_files:
            kept_files, truncated = merge_closed_files((uc_item.meta or {}).get("closed_files"), closed_files)
            closed_meta["closed_files"] = kept_files
            closed_meta["closed_files_at"] = datetime.now(timezone.utc).isoformat()
            if closed_repo:
                # Una lista por repositorio: una UC con PR en dos repositorios no mezcla sus ficheros.
                by_repo = dict((uc_item.meta or {}).get("closed_files_by_repo") or {})
                by_repo[closed_repo], repo_truncated = merge_closed_files(by_repo.get(closed_repo), closed_files)
                truncated = truncated or repo_truncated
                closed_meta["closed_files_by_repo"] = by_repo
        if closed_meta:
            await backend.update_item(board_id, uc_item.id, state="done", meta=closed_meta)
        else:
            await backend.update_item(board_id, uc_item.id, state="done")

        # Native sessions release the reservation symmetrically to start_uc
        # (which reserves via _start_uc_native). Without this, completing a UC
        # leaves an orphan reservation: the UC is "done" yet still shows in
        # "Reservas activas" / get_satellite_queue [US-NATIVE-RESERVATION-RELEASE].
        # No-op for non-native backends (no reservations to release) [AC-02].
        if native_session is not None:
            await _release_uc_native(native_session, uc_id)

        # Add evidence comment
        if evidence:
            await backend.add_comment(board_id, uc_item.id, evidence)

        # Handle parent US updates
        item_us_id = _extract_meta_str(uc_item, "us_id")
        if not item_us_id and uc_item.parent_id:
            parent = next((i for i in items if i.id == uc_item.parent_id), None)
            if parent:
                item_us_id = _get_us_id(parent)

        us_checklist_updated = False
        us_all_done = False

        if item_us_id:
            us_checklist_updated, us_all_done = await _handle_uc_completion(backend, board_id, items, item_us_id, uc_id)

        # UC-4305: the story follows its UCs (Done when this was the last one).
        us_state_change = await _sync_parent_us_state(backend, board_id, uc_item, "done", items)

        # Clear active UC marker — next UC must call start_uc again.
        # In content-passing mode the marker is the client's responsibility.
        if items_content is None:
            _clear_active_uc_marker()

        now = datetime.now(timezone.utc).isoformat()
        result = {
            "uc_id": uc_id,
            "completed_at": now,
            "us_checklist_updated": us_checklist_updated,
            "us_all_done": us_all_done,
            "us_id": item_us_id,
            **counted,
        }
        if us_state_change:
            result["us_state_change"] = us_state_change
        if stores_files:
            result["closed_files"] = len(kept_files)
            if truncated:
                result["closed_files_truncated"] = True  # por encima del tope se quedan los más recientes
        elif closed_files:
            result["closed_files_not_stored"] = True  # UC-12603: Trello y Plane no tienen dónde
        elif getattr(backend, "STORES_SPEC_META", False) and not (uc_item.meta or {}).get("closed_files"):
            result["closed_files_missing"] = NO_FILES_AT_CLOSE_NOTICE
        result = attach_warnings(result, gate.get("warnings") or [])  # UC-12401: «warn» y anteriores a la regla
        result.update(_gate_extras(gate))
        if items_content is not None:
            result["items_content"] = backend.get_items_content()
        return result
    finally:
        await backend.close()


# ═══════════════════════════════════════════════════════════════════════
# ACCEPTANCE CRITERIA (3 tools)
# ═══════════════════════════════════════════════════════════════════════


def _marked_by_kw(marked_by: str | None) -> dict[str, Any]:
    """``{"marked_by": …}`` para el backend, solo si llega un nombre (UC-12401, FreeForm).

    Un texto corto, de una línea y sin caracteres de control: es un nombre, no un comentario.
    """
    if not isinstance(marked_by, str):
        return {}
    name = " ".join(marked_by.split())[:100]
    return {"marked_by": name} if name else {}


async def mark_ac(
    board_id: str,
    uc_id: str,
    ac_id: str,
    passed: bool,
    ctx: Context,
    evidence: str | AcEvidenceInput | None = None,
    items_content: str | None = None,
    marked_by: str | None = None,
) -> dict[str, Any]:
    """Mark a single Acceptance Criterion as passed or failed.

    Updates the AC status, stores its receipt and adds a comment.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        ac_id: Acceptance Criterion ID (e.g., "AC-01")
        passed: True if the criterion passed, False if failed
        evidence: Optional receipt. Either free text (stored as type "url"
            with the full text as label and no link) or an object
            {type: test|screenshot|diff|url|pr, label, link?, detail?,
            commit?, repo?}. The Native board stores it with the AC together
            with the session developer and the date (US-56/UC-5601). `commit`
            is the hash the check ran against (7-40 hex chars, UC-11702) and
            `repo` its repository ("owner/name"); the server cannot see your
            git, so send them yourself. An invalid commit marks nothing.
            `files` (up to 50 paths relative to the repo), `test` and `phase`
            (UC-12604) say which files implement the criterion, which test
            checks it and in which phase of the plan. Native and FreeForm keep
            them with the receipt; Trello and Plane, in the comment, from
            which `get_uc` reads them back.
        items_content: FreeForm content-passing (UC-660). Pass items.json as a
            string for remote MCP; the mutated string is returned under
            `items_content`. Omit for local MCP / disk mode.
        marked_by: FreeForm only (UC-12401): who marked it, kept with the verdict
            and the receipt in items.json (the freeform-fragment hook sends the
            git user name). Native signs with the session developer and ignores it.

    Returns:
        AC status update result with totals, plus `items_content` (mutated
        items.json string) when `items_content` was provided.
    """
    try:
        receipt = normalize_evidence(evidence)  # type: ignore[arg-type]
    except EvidenceError as e:
        return {"error": f"Evidencia no válida para {ac_id}: {e}", "code": "INVALID_EVIDENCE"}
    by_kw = _marked_by_kw(marked_by)

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        # Mark the AC
        try:
            await backend.mark_acceptance_criterion(
                board_id, uc_item.id, ac_id, passed, evidence=receipt, **by_kw
            )
        except Exception as e:
            # UC-12501: a retired criterion is not marked; say so instead of «not found».
            retired = await mh.retired_error(backend, board_id, uc_item.id, uc_id, ac_id)
            if retired is not None:
                return retired
            return {
                "error": f"AC {ac_id} not found in {uc_id}: {str(e)}",
                "code": "AC_NOT_FOUND",
            }

        # Add comment
        status_text = "PASSED" if passed else "FAILED"
        comment = f"{ac_id}: {status_text}"
        if receipt:
            comment += f" — {evidence_comment_text(receipt)}"
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        comment += f" [{now}]"
        await backend.add_comment(board_id, uc_item.id, comment)

        # Get updated AC counts
        acs = await backend.get_acceptance_criteria(board_id, uc_item.id)

        status_label = "PASSED" if passed else "FAILED"
        result = {
            "uc_id": uc_id,
            "ac_id": ac_id,
            "passed": passed,
            "ac_total": len(acs),
            "ac_done": sum(1 for ac in acs if ac.done),
            "summary": f"{ac_id} marcado como {status_label} en {uc_id}",
        }
        if items_content is not None:
            result["items_content"] = backend.get_items_content()
        return result
    finally:
        await backend.close()


@with_roadmap_sync
@returns_items_content
async def mark_ac_batch(
    board_id: str,
    uc_id: str,
    results: list[dict],
    ctx: Context,
    items_content: str | None = None,
    with_roadmap: bool = False,
    marked_by: str | None = None,
) -> dict[str, Any]:
    """Mark multiple Acceptance Criteria at once.

    Processes all AC results in a single operation and adds a consolidated comment.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")
        results: List of {ac_id: str, passed: bool, evidence: str | object | None}.
            Each evidence follows the same rules as in `mark_ac` (US-56/UC-5601):
            free text, or {type, label, link?, detail?, commit?, repo?}. If any
            evidence is invalid (an invalid commit included), nothing is marked.
        marked_by: FreeForm only (UC-12401), as in `mark_ac`.

    Returns:
        Batch result with total/passed/failed counts.
    """
    by_kw = _marked_by_kw(marked_by)
    # Validate every receipt before touching the board: a batch is either
    # recorded whole or not at all.
    receipts: list[dict[str, Any] | None] = []
    for r in results:
        try:
            receipts.append(normalize_evidence(r.get("evidence")))
        except EvidenceError as e:
            return {
                "error": f"Evidencia no válida para {r.get('ac_id', '?')}: {e}",
                "code": "INVALID_EVIDENCE",
            }

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        details: list[dict[str, Any]] = []
        passed_count = 0
        failed_count = 0

        for r, receipt in zip(results, receipts):
            ac_id = r.get("ac_id", "")
            passed = r.get("passed", False)

            try:
                await backend.mark_acceptance_criterion(
                    board_id, uc_item.id, ac_id, passed, evidence=receipt, **by_kw
                )
            except Exception:
                # UC-12501: a retired criterion is skipped and the answer says why.
                if await mh.retired_error(backend, board_id, uc_item.id, uc_id, ac_id) is not None:
                    details.append({"ac_id": ac_id, "passed": False, "receipt": None, "code": "AC_RETIRED"})
                    continue
                logger.warning("mark_ac_batch_skip", uc_id=uc_id, ac_id=ac_id, error="not_found")

            if passed:
                passed_count += 1
            else:
                failed_count += 1

            details.append({"ac_id": ac_id, "passed": passed, "receipt": receipt})

        # Add consolidated comment
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        header = f"Validacion AG-09b [{now}]:"
        comment_lines: list[str] = []
        for d in details:
            if d.get("code"):
                continue  # UC-12501: retired, nothing was marked
            status_text = "PASSED" if d["passed"] else "FAILED"
            line = f"  {d['ac_id']}: {status_text}"
            if d["receipt"]:
                # One line per AC: a multi-line receipt would break the batch format.
                line += " — " + evidence_comment_text(d["receipt"], single_line=True)
            comment_lines.append(line)
        # UC-12604: con ficheros en los recibos el comentario crece; Trello no admite más de 16 384
        # caracteres, así que va en varios comentarios, cada uno con su cabecera.
        for chunk in _batch_comment_chunks(header, comment_lines):
            await backend.add_comment(board_id, uc_item.id, chunk)

        if failed_count == 0 and passed_count > 0:
            await backend.add_comment(
                board_id,
                uc_item.id,
                "Todos los criterios de aceptacion validados",
            )

        return {
            "uc_id": uc_id,
            "total": len(results),
            "passed": passed_count,
            "failed": failed_count,
            "details": [
                {"ac_id": d["ac_id"], "passed": d["passed"], **({"code": d["code"]} if d.get("code") else {})}
                for d in details
            ],
            "summary": f"Marcados {passed_count}/{len(results)} criterios como done en {uc_id}",
        }
    finally:
        await backend.close()


#: Lo que cabe en un comentario de Trello (16 384), con margen.
MAX_COMMENT_CHARS = 15_000


def _batch_comment_chunks(header: str, lines: list[str], limit: int = MAX_COMMENT_CHARS) -> list[str]:
    """El comentario de un lote en trozos de como mucho ``limit`` caracteres, cada uno con su
    cabecera (el lector de comentarios los lee igual que uno solo). Sin líneas, solo la cabecera."""
    chunks: list[str] = []
    current = [header]
    size = len(header)
    for line in lines:
        if len(current) > 1 and size + 1 + len(line) > limit:
            chunks.append("\n".join(current))
            current, size = [header], len(header)
        current.append(line)
        size += 1 + len(line)
    chunks.append("\n".join(current))
    return chunks


async def get_ac_status(
    board_id: str,
    uc_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get the status of all Acceptance Criteria for a Use Case.

    Args:
        board_id: Board/project ID
        uc_id: Use Case ID (e.g., "UC-001")

    Returns:
        AC status with total, done, pending counts and individual criteria.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        uc_item = await backend.find_item_by_field(board_id, "uc_id", uc_id)
        if not uc_item:
            return {"error": f"Use Case {uc_id} not found", "code": "UC_NOT_FOUND"}

        acs = await backend.get_acceptance_criteria(board_id, uc_item.id)
        done_count = sum(1 for ac in acs if ac.done)

        return {
            "uc_id": uc_id,
            "total": len(acs),
            "done": done_count,
            "pending": len(acs) - done_count,
            "criteria": [{"id": ac.id, "text": ac.text, "done": ac.done} for ac in acs],
        }
    finally:
        await backend.close()


# ═══════════════════════════════════════════════════════════════════════
# EVIDENCE (2 tools)
# ═══════════════════════════════════════════════════════════════════════


@returns_items_content
async def attach_evidence(
    board_id: str,
    target_id: str,
    target_type: str,
    evidence_type: str,
    markdown_content: str,
    ctx: Context,
    summary: str | None = None,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Convert markdown to PDF and attach it to a US or UC item.

    Generates a PDF from the markdown content, uploads it as an attachment,
    and adds a summary comment.

    Args:
        board_id: Board/project ID
        target_id: US or UC ID (e.g., "US-01" or "UC-001")
        target_type: "us" or "uc"
        evidence_type: Type of evidence: "prd", "plan", "ag09", "delivery", "feedback"
        markdown_content: Markdown text to convert to PDF
        summary: Optional summary for the comment

    Returns:
        Attachment result with URL and comment status.
    """
    if target_type not in ("us", "uc"):
        return {
            "error": "target_type must be 'us' or 'uc'",
            "code": "INVALID_TARGET_TYPE",
        }
    if evidence_type not in ("prd", "plan", "ag09", "delivery", "feedback"):
        return {"error": "Invalid evidence_type", "code": "INVALID_EVIDENCE_TYPE"}

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        field_name = "us_id" if target_type == "us" else "uc_id"
        item = await backend.find_item_by_field(board_id, field_name, target_id)
        if not item:
            return {
                "error": f"{target_type.upper()} {target_id} not found",
                "code": "TARGET_NOT_FOUND",
            }

        filename = f"{target_id}_{evidence_type}.pdf"
        title = f"{target_id} - {evidence_type.upper()}"
        pdf_bytes = markdown_to_pdf(markdown_content, title=title)

        attachment = await backend.add_attachment(board_id, item.id, filename, pdf_bytes)

        if not summary:
            summary = f"Evidencia {evidence_type.upper()} generada ({len(markdown_content)} chars)"
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        await backend.add_comment(
            board_id,
            item.id,
            f"{evidence_type.upper()} generado [{now}] — {summary}",
        )

        return {
            "target_id": target_id,
            "evidence_type": evidence_type,
            "attachment_id": attachment.id,
            "attachment_url": attachment.url,
            "comment_added": True,
        }
    finally:
        await backend.close()


async def get_evidence(
    board_id: str,
    target_id: str,
    target_type: str,
    ctx: Context,
    evidence_type: str | None = None,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get evidence attachments and activity for a US or UC item.

    Args:
        board_id: Board/project ID
        target_id: US or UC ID (e.g., "US-01" or "UC-001")
        target_type: "us" or "uc"
        evidence_type: Optional filter by evidence type name

    Returns:
        Attachments and activity comments for the target item.
    """
    if target_type not in ("us", "uc"):
        return {
            "error": "target_type must be 'us' or 'uc'",
            "code": "INVALID_TARGET_TYPE",
        }

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        field_name = "us_id" if target_type == "us" else "uc_id"
        item = await backend.find_item_by_field(board_id, field_name, target_id)
        if not item:
            return {
                "error": f"{target_type.upper()} {target_id} not found",
                "code": "TARGET_NOT_FOUND",
            }

        # Get attachments
        attachments = await backend.get_attachments(board_id, item.id)
        attach_list: list[dict[str, Any]] = []
        for a in attachments:
            if evidence_type and evidence_type not in a.name.lower():
                continue
            attach_list.append(
                {
                    "name": a.name,
                    "url": a.url,
                    "date": a.created_at,
                    "size": a.size,
                }
            )

        # Get comments as activity
        comments = await backend.get_comments(board_id, item.id)
        activity = [{"text": c.text, "date": c.created_at} for c in comments]

        return {
            "target_id": target_id,
            "attachments": attach_list,
            "activity": activity,
        }
    finally:
        await backend.close()


# ═══════════════════════════════════════════════════════════════════════
# DASHBOARD (3 tools)
# ═══════════════════════════════════════════════════════════════════════


async def get_sprint_status(
    board_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Get executive summary of the entire board/project.

    Provides counts by status, hours progress, AC pass rates, and blocked items.

    Args:
        board_id: Board/project ID

    Returns:
        Sprint status dashboard with comprehensive metrics.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        board_name = await backend.get_board_name(board_id)
        items = await backend.list_board_summary(board_id)
        counts = await _ac_counts(backend, board_id, [i for i in items if not _is_us(i) and _is_uc(i)])

        total_us = 0
        total_uc = 0
        total_ac = 0
        by_status: dict[str, dict[str, int]] = {}
        hours_total = 0.0
        hours_done = 0.0
        hours_in_progress = 0.0
        acs_passed = 0
        blocked: list[dict[str, Any]] = []

        for state in WORKFLOW_LIST_NAMES:
            by_status[state] = {"us": 0, "uc": 0}

        for item in items:
            is_us = _is_us(item)
            is_uc = _is_uc(item)

            if is_us:
                total_us += 1
                if item.state in by_status:
                    by_status[item.state]["us"] += 1
            elif is_uc:
                total_uc += 1
                if item.state in by_status:
                    by_status[item.state]["uc"] += 1

                h = _extract_meta_float(item, "horas")
                hours_total += h
                if item.state == "done":
                    hours_done += h
                elif item.state == "in_progress":
                    hours_in_progress += h

                ac_t, ac_d = counts[item.id]
                total_ac += ac_t
                acs_passed += ac_d

            # Check for blocked
            if "Bloqueado" in item.labels or "bloqueado" in [label.lower() for label in item.labels]:
                item_id_val = ""
                if is_us:
                    item_id_val = _get_us_id(item)
                elif is_uc:
                    item_id_val = _get_uc_id(item)
                blocked.append(
                    {
                        "id": item_id_val,
                        "name": item.name,
                        "status": item.state,
                    }
                )

        hours_pct = (hours_done / hours_total * 100) if hours_total > 0 else 0
        acs_pct = (acs_passed / total_ac * 100) if total_ac > 0 else 0

        summary_parts = [
            f"{board_name}: {total_us} US, {total_uc} UCs",
            f"Horas: {round(hours_pct, 1)}% ({hours_done:.0f}/{hours_total:.0f}h)",
            f"ACs: {round(acs_pct, 1)}% ({acs_passed}/{total_ac})",
        ]
        if blocked:
            summary_parts.append(f"{len(blocked)} bloqueados")

        return {
            "board_name": board_name,
            "total_us": total_us,
            "total_uc": total_uc,
            "total_ac": total_ac,
            "by_status": by_status,
            "hours": {
                "total": hours_total,
                "done": hours_done,
                "in_progress": hours_in_progress,
                "pct": round(hours_pct, 1),
            },
            "acs": {
                "total": total_ac,
                "passed": acs_passed,
                "pct": round(acs_pct, 1),
            },
            "blocked": blocked,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "summary": " | ".join(summary_parts),
        }
    finally:
        await backend.close()


async def get_delivery_report(
    board_id: str,
    ctx: Context,
    items_content: str | None = None,
) -> dict[str, Any]:
    """Generate a client-oriented delivery report.

    Summarizes progress per User Story with completion percentages.

    Args:
        board_id: Board/project ID

    Returns:
        Delivery report with per-US progress and overall summary.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        board_name = await backend.get_board_name(board_id)
        items = await backend.list_board_summary(board_id)

        us_items = [i for i in items if _is_us(i)]
        total_us = len(us_items)
        completed_us = 0
        user_stories: list[dict[str, Any]] = []
        children = {s.id: _get_uc_children(items, _get_us_id(s)) for s in us_items}
        counts = await _ac_counts(backend, board_id, [uc for ucs in children.values() for uc in ucs])

        for us_item in us_items:
            us_id = _get_us_id(us_item)
            us_name = _clean_name(us_item.name, us_id)
            us_hours = _extract_meta_float(us_item, "horas")

            uc_children = children[us_item.id]
            uc_done = sum(1 for c in uc_children if c.state == "done")
            uc_total = len(uc_children)

            ac_total = sum(counts[uc.id][0] for uc in uc_children)
            ac_passed = sum(counts[uc.id][1] for uc in uc_children)

            if us_item.state == "done":
                completed_us += 1

            user_stories.append(
                {
                    "us_id": us_id,
                    "name": us_name,
                    "status": us_item.state,
                    "hours": us_hours,
                    "ucs_completed": f"{uc_done}/{uc_total}",
                    "acs_passed": f"{ac_passed}/{ac_total}",
                }
            )

        pct = (completed_us / total_us * 100) if total_us > 0 else 0

        summary_text = f"{board_name}: {completed_us}/{total_us} US completadas ({round(pct, 1)}%)"

        return {
            "project": board_name,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "summary": {
                "total_us": total_us,
                "completed_us": completed_us,
                "pct": round(pct, 1),
            },
            "summary_text": summary_text,
            "user_stories": user_stories,
        }
    finally:
        await backend.close()


async def find_next_uc(
    board_id: str,
    ctx: Context,
    uc_scope: list[str] | None = None,
    items_content: str | None = None,
    epic: str | None = None,
    satellite: str | None = None,
    include_unapproved: bool = False,
    policy_content: str | None = None,
    us: str | None = None,
) -> dict[str, Any] | None:
    """Find the next Use Case to work on.

    Priority:
    1. UCs in Backlog whose US has UCs in In Progress (maintain focus)
    2. UCs in Backlog from the US with most UCs in Backlog (start a block)
    3. First UC in Backlog by position

    Args:
        board_id: Board/project ID
        uc_scope: Optional list of UC IDs to restrict selection (multi-repo satellite filter). When provided, only UCs whose uc_id is in this list are considered. Leave empty/null for all UCs on the board (default, backwards-compatible).
        epic: Optional EP-NN (US-78 / UC-7804): only UCs of that epic's stories, in
            the order of its stories (a story already in progress keeps priority).
            None when the epic has nothing pending — the signal for
            ``/implement EP-NN`` to stop. An unknown epic answers EPIC_NOT_FOUND.
        us: Optional US-NN (UC-17701): only the pending UCs of that story, in the order of
            their number; it combines with ``epic``, ``satellite`` and ``uc_scope``. None when
            the story has nothing pending. An unknown story answers US_NOT_FOUND.
        satellite: Optional satellite key (US-78 / UC-7804): only UCs of that repo.
        items_content: FreeForm content-passing (UC-660). Read-only — pass
            items.json as a string for remote MCP so the lookup reflects the
            client's board without the server touching disk (enables the
            add_uc → mark_ac → find_next_uc chain in AC-02).
        include_unapproved: UC-12502. With the measure ac_approval in «block», UCs whose
            criteria a person has not approved are not proposed unless this is True; in
            «warn», approved UCs come first and an unapproved one comes with a notice.
            A UC that predates the rule counts as approved («aprobada por migración»).
        policy_content: FreeForm content-passing: doc/tracking/policy.json (the
            freeform-fragment hook passes it).

    Returns:
        Full UC detail (same as get_uc) or None if nothing in Backlog. With ac_approval
        in «block» and only unapproved UCs left, an error NO_APPROVED_UC that lists them.
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_board_summary(board_id)

        # Find all UCs in Backlog
        ready_ucs = [i for i in items if _is_uc(i) and i.state == "backlog"]

        # Multi-repo: filter by satellite scope if provided
        if uc_scope:
            scope_set = set(uc_scope)
            ready_ucs = [i for i in ready_ucs if _extract_meta_str(i, "uc_id") in scope_set]

        # US-78 / UC-7804: by satellite and/or by epic. Without them nothing changes.
        if satellite:
            ready_ucs = [i for i in ready_ucs if i.meta.get("satellite") == satellite]
        if epic:
            if not any(e.id == epic for e in await backend.list_epics(board_id)):
                return {"error": f"{epic} does not exist on this board.", "code": "EPIC_NOT_FOUND"}
            epic_us = {_get_us_id(i) for i in items if _is_us(i) and i.meta.get("epic_id") == epic}
            ready_ucs = [
                i for i in ready_ucs if (_extract_meta_str(i, "us_id") or "") in epic_us
            ]
            # The order of its stories, then of their UCs (US-9 before US-10).
            ready_ucs.sort(key=lambda i: (_id_number(_extract_meta_str(i, "us_id")), _id_number(_get_uc_id(i))))
        # UC-17701: by story, in the order of its UCs.
        if us:
            if _find_us_item(items, us) is None:
                return {"error": f"User Story {us} not found", "code": "US_NOT_FOUND"}
            of_us = {i.id for i in _get_uc_children(items, us)}
            ready_ucs = sorted((i for i in ready_ucs if i.id in of_us), key=lambda i: _id_number(_get_uc_id(i)))

        # Native: exclude UCs already reserved by another developer [AC-20] so
        # two devs running find_next_uc concurrently get distinct UCs.
        native_session = await _get_native_session_config(ctx)
        if native_session is not None:
            reserved = await _native_uc_ids_reserved_by_others(native_session)
            if reserved:
                ready_ucs = [i for i in ready_ucs if _get_uc_id(i) not in reserved]

        if not ready_ucs:
            return None

        # Find USs that have UCs in progress
        us_with_ip: set[str] = set()
        for item in items:
            if _is_uc(item) and item.state == "in_progress":
                uid = _extract_meta_str(item, "us_id")
                if not uid and item.parent_id:
                    parent = next((i for i in items if i.id == item.parent_id), None)
                    if parent:
                        uid = _get_us_id(parent)
                if uid:
                    us_with_ip.add(uid)

        # Priority 1: UCs from USs with in-progress work
        def _get_item_us_id(item: ItemDTO) -> str:
            uid = _extract_meta_str(item, "us_id")
            if not uid and item.parent_id:
                parent = next((i for i in items if i.id == item.parent_id), None)
                if parent:
                    uid = _get_us_id(parent)
            return uid

        priority1 = [c for c in ready_ucs if _get_item_us_id(c) in us_with_ip]

        # Priority 2: US with most UCs in backlog; then the rest, in board order. The first of
        # this list is the UC chosen until UC-12502 (the approval only reorders or filters it).
        us_ready_count: dict[str, int] = {}
        for c in ready_ucs:
            uid = _get_item_us_id(c)
            us_ready_count[uid] = us_ready_count.get(uid, 0) + 1
        top_us = max(us_ready_count, key=lambda k: us_ready_count[k]) if us_ready_count else None
        priority2 = [c for c in ready_ucs if _get_item_us_id(c) == top_us]
        seen_ids: set[str] = set()
        ordered = []
        for candidate in [*priority1, *priority2, *ready_ucs]:
            if candidate.id not in seen_ids:
                seen_ids.add(candidate.id)
                ordered.append(candidate)

        approval_extra: dict[str, Any] = {}
        if include_unapproved:
            chosen = ordered[0]
        else:
            picked = await _pick_by_approval(ctx, backend, board_id, ordered, policy_content)
            if "error" in picked:
                return picked
            chosen = picked["chosen"]
            approval_extra = picked["extra"]

        uc_id = _get_uc_id(chosen)
        # Capture the board so get_uc (a fresh backend) sees the same
        # content-passing state instead of re-reading the (unreachable) disk.
        mutated = backend.get_items_content() if items_content is not None else None
    finally:
        await backend.close()

    # Return full UC detail (creates a new backend session — forward content).
    detail = await get_uc(board_id, uc_id, ctx, items_content=mutated)
    if approval_extra and isinstance(detail, dict) and "error" not in detail:
        detail.update(approval_extra)
    return detail


async def _pick_by_approval(
    ctx: Context, backend: Any, board_id: str, ordered: list[Any], policy_content: str | None,
) -> dict[str, Any]:
    """La UC que propone find_next_uc según la medida ac_approval (UC-12502 AC-04).

    Sin la medida (o en «off»), o con Trello y Plane (no guardan la aprobación), la primera, como
    siempre. En «warn», la primera aprobada; si ninguna lo está, la primera con su estado y el aviso.
    En «block», la primera aprobada o anterior a la regla («aprobada por migración»); si no hay,
    ``NO_APPROVED_UC``. Recorre todas las candidatas, pero solo lee los criterios de las que tienen
    una aprobación o están en la foto de «anteriores a la regla»; las demás no pueden estar aprobadas.
    Si no puede leer las aprobaciones, propone la primera como antes y lo deja en el log.
    """
    from ..approval import approval_state, criteria_fingerprint, is_approved
    from ..coordination import enforcement as policy_mod
    from .enforcement import _gate_policy

    if not getattr(backend, "STORES_SPEC_META", False):
        return {"chosen": ordered[0], "extra": {}}
    try:
        backend_type, raw, _ = await _gate_policy(ctx, board_id, policy_content)
        policy = policy_mod.effective_policy(raw, backend_type=backend_type)
        entry = policy["measures"]["ac_approval"]
        mode = policy_mod.mode_of(policy, "ac_approval")
    except Exception as e:  # noqa: BLE001 — sin política no se filtra: find_next_uc sigue como antes
        logger.warning("find_next_uc_policy_failed", error=str(e))
        return {"chosen": ordered[0], "extra": {}}
    if not entry.get("active") or mode == "off":
        return {"chosen": ordered[0], "extra": {}}

    grandfathered = policy_mod.grandfathered_ids(raw, "ac_approval")
    unapproved: list[str] = []
    first_state: dict[str, Any] | None = None
    try:
        for item in ordered:
            uc_id = _get_uc_id(item)
            latest = await backend.get_criteria_approval(board_id, item)
            if latest is None and uc_id not in grandfathered:
                state: dict[str, Any] = {"state": "none"}
            else:
                acs = await backend.get_acceptance_criteria(board_id, item.id)
                predates = False
                if uc_id in grandfathered:
                    # La huella de «anterior a la regla» lleva nombre y descripción, y el resumen del
                    # tablero no siempre trae la descripción (native): se lee la UC entera.
                    full = await backend.get_item(board_id, item.id)
                    predates = policy_mod.predates_rule(raw, "ac_approval", {
                        "uc_id": uc_id, "name": full.name, "description": full.description,
                        "state": full.state, "acs": [{"ac_id": ac.id, "text": ac.text} for ac in acs],
                    })
                state = approval_state(latest, criteria_fingerprint(acs), predates=predates)
            if is_approved(state):
                return {"chosen": item, "extra": {"criteria_approval": state}}
            if first_state is None:
                first_state = state
            unapproved.append(uc_id)
    except Exception as e:  # noqa: BLE001 — sin las aprobaciones (p. ej. sin la tabla 0040), como antes
        logger.warning("find_next_uc_approval_failed", error=str(e))
        return {"chosen": ordered[0], "extra": {}}
    if mode == "block":
        return {
            "error": (
                f"Ninguna UC pendiente tiene sus criterios aprobados ({', '.join(unapproved)}). "
                + policy_mod.AC_APPROVAL_HOW_TO
            ),
            "code": "NO_APPROVED_UC",
            "unapproved_ucs": unapproved,
            "how_to_continue": "Para verlas igualmente, find_next_uc con include_unapproved=True.",
        }
    return {
        "chosen": ordered[0],
        "extra": {
            "criteria_approval": first_state or {"state": "none"},
            "enforcement_warnings": [{
                "measure": "ac_approval",
                "reason": f"Ninguna de las UC pendientes tiene sus criterios aprobados; la primera es {unapproved[0]}.",
                "how_to_continue": policy_mod.AC_APPROVAL_HOW_TO,
                "message": (
                    f"Aviso de SpecBox: los criterios de {unapproved[0]} no están aprobados; con la medida "
                    "ac_approval en «block», start_uc no la arrancaría."
                ),
                "outcome": "warned",
            }],
        },
    }


# ═══════════════════════════════════════════════════════════════════════
# INTERNAL HELPERS
# ═══════════════════════════════════════════════════════════════════════


def derive_us_state(uc_states: list[str]) -> str | None:
    """Return the state a US should show given its UCs' states, or None.

    UC-4305: the board says at every moment what is in progress, in review and
    done without anyone moving the story by hand. Archived UCs (any state
    outside the workflow) do not count. A story never goes back to the pending
    columns on its own: while none of its UCs has started this returns None and
    the story stays where it is.
    """
    states = [s for s in uc_states if s in WORKFLOW_LIST_NAMES]
    if not states:
        return None
    if all(s == "done" for s in states):
        return "done"
    if "in_progress" in states:
        return "in_progress"
    if all(s in ("review", "done") for s in states):
        return "review"
    if any(s in ("review", "done") for s in states):
        return "in_progress"
    return None


async def _sync_parent_us_state(
    backend: SpecBackend,
    board_id: str,
    uc_item: ItemDTO,
    new_state: str,
    items: list[ItemDTO] | None = None,
) -> dict[str, Any] | None:
    """Move ``uc_item``'s story to the state its UCs imply after the UC moved.

    ``items`` may predate the move: the moved UC counts with ``new_state``
    either way. Only the story changes — sibling UCs keep their state, unlike
    ``move_us``, which cascades. Best-effort: the UC has already moved when this
    runs, so a failure is logged and reported, never raised.

    Returns ``{"us_id", "from", "to"}`` when the story moved, ``{"us_id",
    "error"}`` when moving it failed and ``None`` when nothing had to change.
    """
    us_id = ""
    try:
        if items is None:
            items = await backend.list_story_items(board_id, uc_id=_get_uc_id(uc_item))
        us_id = _extract_meta_str(uc_item, "us_id")
        if not us_id and uc_item.parent_id:
            parent = next((i for i in items if i.id == uc_item.parent_id), None)
            if parent:
                us_id = _get_us_id(parent)
        us_item = _find_us_item(items, us_id) if us_id else None
        if us_item is None:
            return None
        states = [
            new_state if child.id == uc_item.id else (child.state or "") for child in _get_uc_children(items, us_id)
        ]
        target = derive_us_state(states)
        if target is None or target == us_item.state:
            return None
        await backend.update_item(board_id, us_item.id, state=target)
        return {"us_id": us_id, "from": us_item.state, "to": target}
    except Exception as exc:  # noqa: BLE001 — the UC move already succeeded
        logger.warning("parent_us_sync_failed", board_id=board_id, uc_id=_get_uc_id(uc_item), error=str(exc))
        return {"us_id": us_id, "error": str(exc)}


async def _handle_uc_completion(
    backend: SpecBackend,
    board_id: str,
    items: list[ItemDTO],
    us_id: str,
    completed_uc_id: str,
) -> tuple[bool, bool]:
    """Handle parent US updates when a UC is completed.

    Checks if all sibling UCs are done and adds a completion comment
    to the parent US if so.

    Returns:
        (checklist_updated, all_done) tuple.
    """
    us_item = _find_us_item(items, us_id)
    if not us_item:
        return False, False

    uc_siblings = _get_uc_children(items, us_id)

    # Check if all UCs are done (including the one just completed)
    all_done = all(c.state == "done" or _get_uc_id(c) == completed_uc_id for c in uc_siblings)

    checklist_updated = True  # Backend handles module/checklist updates internally

    if all_done and uc_siblings:
        total_ucs = len(uc_siblings)
        counts = await _ac_counts(backend, board_id, uc_siblings)
        total_acs = sum(counts[uc.id][0] for uc in uc_siblings)

        await backend.add_comment(
            board_id,
            us_item.id,
            f"{us_id} completada: {total_ucs}/{total_ucs} UCs, {total_acs} ACs",
        )

    return checklist_updated, all_done


# ═══════════════════════════════════════════════════════════════════════
# TOOL REGISTRATION
# ═══════════════════════════════════════════════════════════════════════


def register_spec_driven_tools(mcp_instance) -> None:
    """Register all 21 spec-driven tools on the given FastMCP instance."""

    # Auth (1)
    mcp_instance.tool(
        description="Configure backend API credentials (Trello or Plane) for this session. "
        "MUST be called before any other spec-driven tool."
    )(set_auth_token)

    # Board & Setup (3)
    mcp_instance.tool(
        description="Create a new board/project with SpecBox Engine structure: 5 workflow states, "
        "custom fields (Trello), and base labels."
    )(setup_board)
    mcp_instance.tool(description="Get board/project status: item counts per state, hours progress, US summary.")(
        get_board_status
    )
    mcp_instance.tool(description="Import a full project spec (US + UC + AC) into the board/project from JSON.")(
        import_spec
    )

    # User Stories (4)
    mcp_instance.tool(description="List all User Stories. Optional filter by status.")(list_us)
    mcp_instance.tool(description="Get full detail of a User Story including child Use Cases and attachments.")(get_us)
    mcp_instance.tool(description="Move a User Story through the workflow. Enforces rules.")(move_us)
    mcp_instance.tool(description="Get detailed progress for a User Story: UC completion, AC pass rates, hours.")(
        get_us_progress
    )

    # Use Cases (5)
    mcp_instance.tool(description="List Use Cases. Optional filter by parent US or status.")(list_uc)
    mcp_instance.tool(description="Get full UC detail optimized for LLM: acceptance criteria, context, screens.")(
        get_uc
    )
    mcp_instance.tool(
        description="Move a UC to a workflow state. Auto-updates parent US module/checklist; "
        "the parent US follows its UCs (In Progress / Review / Done)."
    )(move_uc)
    mcp_instance.tool(
        description="Start working on a UC: moves it and its parent US to In Progress, adds timestamp, "
        "returns full detail."
    )(start_uc)
    mcp_instance.tool(
        description="Complete a UC: moves to Done, updates parent US (Done when it was the last UC), adds evidence. "
        "Measure closing_evidence (UC-12401): every criterion done with a receipt that passes; in «block» a "
        "UC that misses any returns AC_WITHOUT_PASSING_EVIDENCE with each criterion and stays as it was. "
        "Measure machine_receipt (UC-17404), native boards: the same with every automatic criterion signed by an "
        "authorized machine (specbox recibo) and AC_WITHOUT_MACHINE_RECEIPT. "
        "files (UC-12603): the files its PR changed, kept so that the drift gate reports a later change "
        "in them with this UC."
    )(complete_uc)

    # Acceptance Criteria (3)
    mcp_instance.tool(
        description=(
            "Mark a single AC as passed/failed with optional evidence: free text, or a receipt "
            "{type: test|screenshot|diff|url|pr, label, link?, detail?, commit?, repo?, files?, test?, "
            "phase?} stored with the AC, the session developer and the date. files (up to 50 relative "
            "paths), test and phase (UC-12604) say which files implement the criterion, which test "
            "checks it and in which phase of the plan; every backend keeps them."
        )
    )(mark_ac)
    mcp_instance.tool(
        description=(
            "Mark multiple ACs at once (batch AG-09b validation); each result may carry "
            "evidence like mark_ac, files, test and phase included."
        )
    )(mark_ac_batch)
    mcp_instance.tool(description="Get status of all Acceptance Criteria for a UC.")(get_ac_status)

    # Evidence (2)
    mcp_instance.tool(description="Convert markdown to PDF and attach as evidence to a US or UC item.")(attach_evidence)
    mcp_instance.tool(description="Get evidence attachments and activity for a US or UC.")(get_evidence)

    # Dashboard (3)
    mcp_instance.tool(description="Executive sprint dashboard: counts by status, hours, AC rates, blocked items.")(
        get_sprint_status
    )
    mcp_instance.tool(description="Client-oriented delivery report: per-US progress with completion percentages.")(
        get_delivery_report
    )
    mcp_instance.tool(
        description="Find the next UC to work on. Priority: active US focus, then largest ready block. "
        "us (US-NN): only that story's pending UCs, in order; null when none is left, US_NOT_FOUND if it does not exist."
    )(find_next_uc)
