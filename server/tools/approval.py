"""approve_criteria — una persona aprueba los criterios de una UC antes de implementar (US-125 · UC-12502).

La aprobación guarda la huella de los criterios vigentes con quién y cuándo (``server/approval.py``).
La da la sesión que habla con la persona: /prd la pide al terminar de sembrar y la registra si la
persona dice que sí. Un subagente no aprueba (``SUBAGENT_CANNOT_APPROVE``): el hook agent-identity
(o freeform-fragment en FreeForm) pone el contexto de Claude Code en la llamada, no el modelo.

Con ``block`` es un solo sí para varios casos (US-178 · UC-17801): registra a la vez los criterios de todos y
lo que cubre el sí, o nada. Ahí hace falta además que la sesión se abriera en un chat (``PERSON_REQUIRED``).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import asyncpg
import structlog
from fastmcp import Context

from ..approval import criteria_fingerprint, criteria_snapshot
from ..auth_gateway import get_session_backend
from ..block import CHAT_ENTRYPOINTS, BlockError, read_block
from ..review import client_identity
from . import _mutation_helpers as mh
from ._content_passing import returns_items_content
from .block import not_ready, not_supported

logger = structlog.get_logger("approval")

#: Cuántas UC aprueba una llamada como mucho.
MAX_UCS = 50


def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"success": False, "code": code, "error": message, **extra}


async def _approve_block(
    board_id: str, ctx: Context, block: Any, identity: dict[str, str], entrypoint: str, *,
    also_ucs: bool, items_content: str | None,
) -> dict[str, Any]:
    """Un solo sí para todos los casos de un bloque (UC-17801): primero quién lo da y después qué dice."""
    if not identity.get("session_id") or entrypoint not in CHAT_ENTRYPOINTS:
        return _error(
            "PERSON_REQUIRED",
            "A yes to a block is given by a person in a chat, and this call does not come from one "
            f"({', '.join(CHAT_ENTRYPOINTS)}). Ask the person for it in their chat. If this already is their chat, "
            "its hooks do not say where the session was opened: update them with /actualizar and open a new one.",
            **({"entrypoint": entrypoint[:64]} if entrypoint else {}),
        )
    if also_ucs:
        return _error("INVALID_BLOCK", "Pass block alone: it already says its UCs, so uc_ids and us_id do not go with it.")
    try:
        wanted = read_block(block)
    except BlockError as e:
        return _error(e.code, str(e), **e.extra)

    # Un tablero FreeForm sin su contenido también oye que no guarda bloques.
    backend = await get_session_backend(ctx, items_content="[]" if items_content is None else items_content)
    try:
        if not backend.STORES_BLOCKS:
            return not_supported()
        saved = await backend.record_block_approval(board_id, {**wanted, "session_id": identity["session_id"]})
    except asyncpg.UndefinedTableError:
        return not_ready()
    finally:
        await backend.close()

    status = saved["status"]
    if status == "not_found":
        return _error("UC_NOT_FOUND", f"Not on this board: {', '.join(saved['uc_ids'])}. Nothing was saved.",
                      uc_ids=saved["uc_ids"])
    if status == "no_criteria":
        return _error("NO_CRITERIA", f"No acceptance criteria to approve: {', '.join(saved['uc_ids'])}. Nothing was saved.",
                      uc_ids=saved["uc_ids"])
    if status == "criteria_changed":
        return _error("CRITERIA_CHANGED_SINCE_PAGE",
                      "Some criteria changed after the page the person read, so nothing was saved. Show them what is in "
                      "«changed» and ask again.", changed=saved["changed"])
    logger.info("block_approved", board=board_id, block=wanted["id"], ucs=len(wanted["cases"]), status=status)
    return {
        "success": True,
        "approved": [{**{k: a[k] for k in ("uc_id", "fingerprint", "by", "at")}, "criteria": len(a["criteria"])}
                     for a in saved["approved"]],
        "errors": [],
        "already_approved": status == "unchanged",
        "block": saved["block"],
    }


@returns_items_content
async def approve_criteria(
    board_id: str,
    ctx: Context,
    uc_ids: list[str] | None = None,
    us_id: str | None = None,
    approved_by: str | None = None,
    client_session_id: str = "",
    client_agent_id: str = "",
    client_agent_type: str = "",
    items_content: str | None = None,
    block: dict[str, Any] | None = None,
    client_entrypoint: str = "",
) -> dict[str, Any]:
    """Record that a person approved the current acceptance criteria of some UCs (UC-12502).

    Pass `uc_ids` (up to 50) or `us_id` (every UC of that story). Each approval keeps the
    fingerprint of the UC's current criteria (id and text) with who and when; rewriting a
    criterion, adding one or retiring one leaves the UC unapproved until a new approval.
    Call it only after the person said yes (/prd asks at the end of seeding). A call from a
    subagent is rejected (SUBAGENT_CANNOT_APPROVE); the Claude Code context comes from a hook.
    `approved_by` is only used by FreeForm (the freeform-fragment hook puts the git author);
    native takes it from the session. Trello and Plane cannot keep it (APPROVAL_NOT_SUPPORTED).
    The measure ac_approval reads it in start_uc and find_next_uc.

    `block` records a single yes for a whole block of UCs (UC-17801, native only): the criteria of every UC and
    what the yes covers, all or nothing. It comes from the comment «specbox:bloque» at the end of the page that
    `specbox bloque pagina` writes: pass it exactly as it is there, without uc_ids nor us_id. Only a session a
    person opened in a chat can give it (PERSON_REQUIRED). `client_entrypoint` says where the session was opened
    and the agent-identity hook puts it, never the model.

    Returns:
        {success, approved: [{uc_id, criteria, fingerprint, by, at}], errors: [{uc_id, code, error}]}
        With `block`, also already_approved (the last yes was to exactly this: nothing new) and
        block: {id, by, by_name, at, covers, week_limit, page, cases}. Its errors save nothing: PERSON_REQUIRED,
        INVALID_BLOCK, BLOCK_TOO_BIG, SCOPE_NOT_ALLOWED (not_allowed), UC_NOT_FOUND and NO_CRITERIA (uc_ids),
        CRITERIA_CHANGED_SINCE_PAGE (changed: [{uc_id, name, criteria, fingerprint}]), BLOCKS_NOT_SUPPORTED
        and BLOCKS_NOT_READY.
    """
    identity = client_identity(client_session_id, client_agent_id, client_agent_type)
    if identity.get("agent_id"):
        return _error(
            "SUBAGENT_CANNOT_APPROVE",
            "Approving the criteria is a person's decision: a subagent cannot do it. Ask the person "
            "in the main session and call approve_criteria from there.",
        )
    if block is not None:
        return await _approve_block(board_id, ctx, block, identity, client_entrypoint,
                                    also_ucs=bool(uc_ids or us_id), items_content=items_content)
    wanted = [u.strip() for u in (uc_ids or []) if isinstance(u, str) and u.strip()]
    if not wanted and not (us_id or "").strip():
        return _error("NOTHING_TO_APPROVE", "Pass uc_ids or us_id.")
    if len(wanted) > MAX_UCS:
        return _error("TOO_MANY_UCS", f"At most {MAX_UCS} UCs per call; split it.")

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        if not getattr(backend, "STORES_SPEC_META", False):
            # Trello y Plane no tienen dónde guardarla (y escribir el meta reescribiría la descripción
            # en Plane): la medida ac_approval no se aplica en esos tableros.
            return _error(
                "APPROVAL_NOT_SUPPORTED",
                "This board (Trello or Plane) has nowhere to keep the approval of criteria; the "
                "measure ac_approval does not apply to it. Native and FreeForm keep it.",
            )
        targets: list[tuple[str, Any]] = []
        errors: list[dict[str, Any]] = []
        if wanted:
            for uc_id in dict.fromkeys(wanted):
                uc_item = await mh.find_uc(backend, board_id, uc_id)
                if uc_item is None:
                    errors.append({"uc_id": uc_id, "code": "UC_NOT_FOUND", "error": f"Use Case {uc_id} not found"})
                else:
                    targets.append((uc_id, uc_item))
        else:
            story = us_id.strip()  # type: ignore[union-attr]
            for uc_item in await backend.find_uc_items(board_id, story):
                uc_id = (uc_item.meta or {}).get("uc_id") or mh.parse_item_id(uc_item.name, "UC")[0]
                if uc_id:
                    targets.append((uc_id, uc_item))
            if not targets:
                return _error("US_NOT_FOUND", f"{story} has no UCs on this board.", us_id=story)
            if len(targets) > MAX_UCS:
                return _error("TOO_MANY_UCS", f"{story} has {len(targets)} UCs; approve them with uc_ids, "
                              f"at most {MAX_UCS} per call.", us_id=story)

        now = datetime.now(timezone.utc).isoformat()
        approved: list[dict[str, Any]] = []
        for uc_id, uc_item in targets:
            acs = await backend.get_acceptance_criteria(board_id, uc_item.id)
            if not acs:
                errors.append({"uc_id": uc_id, "code": "NO_CRITERIA",
                               "error": f"{uc_id} has no acceptance criteria to approve."})
                continue
            record = {
                "fingerprint": criteria_fingerprint(acs),
                "criteria": criteria_snapshot(acs),
                "by": (approved_by or "").strip()[:100] or None,
                "at": now,
                "source": "person",
                **({"session_id": identity["session_id"]} if identity.get("session_id") else {}),
            }
            try:
                saved = await backend.record_criteria_approval(board_id, uc_item, record)
            except Exception as e:  # noqa: BLE001
                errors.append({"uc_id": uc_id, "code": "BACKEND_ERROR", "error": str(e)})
                continue
            approved.append({
                "uc_id": uc_id,
                "criteria": len(record["criteria"]),
                "fingerprint": saved["fingerprint"],
                "by": saved.get("by"),
                "at": saved.get("at"),
            })
        result: dict[str, Any] = {"success": bool(approved), "approved": approved, "errors": errors}
        if items_content is not None:
            result["items_content"] = backend.get_items_content()
        logger.info("criteria_approved", board=board_id, ucs=[a["uc_id"] for a in approved], errors=len(errors))
        return result
    finally:
        await backend.close()


def register_approval_tools(mcp_instance) -> None:
    """Registra la tool de aprobación de criterios (US-125 · UC-12502)."""
    mcp_instance.tool(
        description="Record that a person approved the current acceptance criteria of some UCs "
        "(uc_ids, or every UC of us_id) before implementing. Keeps a fingerprint of the criteria "
        "with who and when: changing, adding or retiring a criterion leaves the UC unapproved. "
        "Call it only after the person said yes; a subagent cannot approve "
        "(SUBAGENT_CANNOT_APPROVE). start_uc and find_next_uc read it (measure ac_approval). With block, a "
        "single yes for a whole block of UCs: pass it as the comment of its page gives it, unchanged. "
        "client_entrypoint is set by the agent-identity hook, never by the model."
    )(approve_criteria)
