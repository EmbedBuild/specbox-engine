"""get_block — qué está aprobado de un bloque y qué ha cambiado desde entonces (US-178 · UC-17801).

La leen la CLI (``specbox bloque``), para hacer la página y decir el estado, y la sesión. El sí se da con
``approve_criteria`` y su ``block``. Las reglas están en ``server/block.py`` y solo native guarda bloques
(``block_approvals``, migración 0048).
"""

from __future__ import annotations

from typing import Any

import asyncpg
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..block import MAX_UC_IDS, is_block_id, is_uc_list
from ..spec_backend import EpicError


def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"success": False, "code": code, "error": message, **extra}


def not_supported() -> dict[str, Any]:
    return _error("BLOCKS_NOT_SUPPORTED",
                  "This board (FreeForm, Trello or Plane) does not keep approved blocks; only native does.")


def not_ready() -> dict[str, Any]:
    return _error("BLOCKS_NOT_READY",
                  "This server does not have the approved blocks table yet (migration 0048): nothing was saved.")


async def get_block(
    board_id: str,
    block_id: str,
    ctx: Context,
    uc_ids: list[str] | None = None,
    epic_id: str | None = None,
) -> dict[str, Any]:
    """What a person approved of a block of UCs, and what has changed since (UC-17801). Read only, native boards only.

    `cases` has the UCs of the last approval in their order, then those of `uc_ids` (up to 200) and then those of
    `epic_id`, without the archived ones. Each one has the fingerprint of its current criteria and its `approval`:
    «none» (the block has no approval), «approved», «changed» (its criteria changed later; `changes` says which) or
    «added» (it was not in the approval). `missing` has the ones that are no longer on the board.

    Returns:
        {success, board_id, block_id, approval: {by, by_name, at, covers, week_limit, page, cases} | null,
         epic: {id, name} | null, cases: [{uc_id, name, us_id, us_name, satellite, status, screens,
         criteria: [{id, text, internal}], fingerprint, approval, changes?: {changed, added, retired}}], missing}
        Errors: INVALID_INPUT, EPIC_NOT_FOUND, BLOCKS_NOT_SUPPORTED, BLOCKS_NOT_READY.
    """
    wanted = [] if uc_ids is None else uc_ids
    if not is_block_id(block_id):
        return _error("INVALID_INPUT", "block_id: 1 to 64 letters, digits, dots, dashes or underscores")
    if not is_uc_list(wanted) or len(wanted) > MAX_UC_IDS:
        return _error("INVALID_INPUT", f"uc_ids: at most {MAX_UC_IDS} UC ids, like UC-1234")
    if epic_id is not None and not is_block_id(epic_id):
        return _error("INVALID_INPUT", "epic_id: the id of an epic, like EP-03")

    # El tablero vacío solo lo lee FreeForm: así oye que no guarda bloques.
    backend = await get_session_backend(ctx, items_content="[]")
    try:
        if not backend.STORES_BLOCKS:
            return not_supported()
        found = await backend.get_block(board_id, block_id, wanted, epic_id)
    except asyncpg.UndefinedTableError:
        return not_ready()
    except EpicError as e:
        return _error(e.code, e.message)
    finally:
        await backend.close()
    return {"success": True, "board_id": board_id, "block_id": block_id, **found}


def register_block_tools(mcp_instance) -> None:
    """Registra la tool de solo lectura de los bloques (US-178 · UC-17801)."""
    mcp_instance.tool(
        description="What a person approved of a block of UCs with a single yes, and what has changed since: the "
        "last approval (who, when, what it covers, the week limit) and, for each UC, its current criteria and "
        "whether it is approved, changed or added later. Pass uc_ids or epic_id to also see UCs that are not in "
        "the approval. Read only. Native boards only. Requires being a member of the project."
    )(get_block)
