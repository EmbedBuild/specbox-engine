"""seal_exam — el servidor guarda el sello del examen de una UC antes de programar (US-173 · UC-17302).

Lo llama la orden ``examen.mjs sellar``, que tiene git: manda la ruta, la huella (id de blob) y la clase de
cada fichero del examen, nunca su contenido. Quién sella sale de la sesión y cuándo, del reloj de la base.
Las reglas están en ``server/examen.py``; ``get_uc`` enseña el sello en ``exam_seals``.
"""

from __future__ import annotations

import re
from typing import Any

import asyncpg
import structlog
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..examen import GIT_ID, check_code_files, check_files, exam_criteria, exam_fingerprint, seal_summary
from . import _mutation_helpers as mh

logger = structlog.get_logger("examen")

MIN_REASON = 10
MAX_REASON = 500
_REPO = re.compile(r"[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)?")
_RULE_VERSION = re.compile(r"[A-Za-z0-9._-]{1,64}")
#: Lo que Postgres no guarda en un texto: el carácter nulo y los medios pares de UTF-16.
_NOT_TEXT = re.compile(r"[\x00\ud800-\udfff]")


def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"success": False, "code": code, "error": message, **extra}


async def seal_exam(
    board_id: str,
    uc_id: str,
    repo: str,
    commit: str,
    rule_version: str,
    files: list[dict[str, Any]],
    ctx: Context,
    code_files: list[str] | None = None,
    reason: str | None = None,
) -> dict[str, Any]:
    """Seal the exam of a UC before writing its code (UC-17302). Native boards only.

    The exam is the set of files that tell whether the UC is right: its tests, the shared steps, the
    contract, the local CI, the test configuration and the guards. The client command (examen.mjs
    sellar) reads them from git and sends, for each one, only {path, blob, kind}: the path relative to
    the repository, its git blob id and its class. Never send file contents: any other field is rejected.
    `repo` is «name» or «owner/name», `commit` the sealed commit and `rule_version` the version of the
    rule that chose the files. `code_files` are the paths of the code already on the branch: with any,
    the seal is marked «tardío». Who seals comes from the session and when, from the server clock.

    There is one current seal per repository. The same exam again answers «unchanged» with the seal that
    exists; a different one needs a `reason` (10 to 500 characters) and keeps the previous seal.
    get_uc shows the seals in `exam_seals`, marked «caducado» when the criteria change afterwards.

    Returns:
        {success, uc_id, status: sealed|unchanged, seal: {repo, commit, by, at, rule_version,
         files: {kind: count}, marks, code_files?, code_files_total?, reason?, changed_criteria?}}
        Errors: INVALID_INPUT, EXAM_SEAL_NOT_SUPPORTED, UC_NOT_FOUND, REASON_REQUIRED (with the
        current `seal`), EXAM_SEALS_NOT_READY.
    """
    why = (reason or "").strip()
    try:
        if len(repo) > 200 or not _REPO.fullmatch(repo):
            raise ValueError("repo: «name» or «owner/name», 1 to 200 letters, digits, dots, hyphens, underscores")
        if not GIT_ID.fullmatch(commit):
            raise ValueError("commit: a full git id of 40 or 64 lowercase hex characters")
        if not _RULE_VERSION.fullmatch(rule_version):
            raise ValueError("rule_version: 1 to 64 letters, digits, dots, hyphens and underscores")
        if len(why) > MAX_REASON or _NOT_TEXT.search(why):
            raise ValueError(f"reason: a text of at most {MAX_REASON} characters")
        record = {
            "repo": repo,
            "commit": commit,
            "rule_version": rule_version,
            "files": check_files(files),
            "code_files": check_code_files(code_files or []),
            "reason": why if len(why) >= MIN_REASON else None,
        }
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))
    record["fingerprint"] = exam_fingerprint(files)

    # El tablero vacío solo lo lee FreeForm: sin él, su sesión remota pediría items_content en vez de oír
    # que ese tablero no guarda sellos.
    backend = await get_session_backend(ctx, items_content="[]")
    try:
        if not backend.STORES_EXAM_SEALS:
            return _error("EXAM_SEAL_NOT_SUPPORTED",
                          "This board (FreeForm, Trello or Plane) does not keep exam seals; only native does.")
        uc_item = await mh.find_uc(backend, board_id, uc_id)
        if uc_item is None:
            return _error("UC_NOT_FOUND", f"Use Case {uc_id} not found", uc_id=uc_id)
        criteria = exam_criteria(await backend.get_acceptance_criteria(board_id, uc_item.id))
        try:
            status, saved = await backend.record_exam_seal(board_id, uc_item, {**record, "criteria": criteria})
        except asyncpg.UndefinedTableError:
            return _error("EXAM_SEALS_NOT_READY",
                          "This server does not have the exam seals table yet (migration 0044): nothing was sealed.")
        logger.info("exam_seal", board=board_id, uc=uc_id, repo=repo, status=status, files=len(files))
        seal = seal_summary(saved, criteria)
        if status == "reason_required":
            return _error("REASON_REQUIRED",
                          f"{uc_id} already has a seal in this repository and its exam or its criteria changed: "
                          f"seal again with a reason of {MIN_REASON} to {MAX_REASON} characters.",
                          uc_id=uc_id, seal=seal)
        return {"success": True, "uc_id": uc_id, "status": status, "seal": seal}
    finally:
        await backend.close()


def register_examen_tools(mcp_instance) -> None:
    """Registra la tool del sello del examen (US-173 · UC-17302)."""
    mcp_instance.tool(
        description="Seal the exam of a UC before writing its code: keeps the git blob id of each file that "
        "decides whether the UC is right (tests, shared steps, contract, local CI, test configuration, guards), "
        "with who and when. Paths, git ids and classes only, never file contents. The same exam again answers "
        "«unchanged»; a different one needs a reason (REASON_REQUIRED). get_uc shows it in exam_seals. "
        "Native boards only (EXAM_SEAL_NOT_SUPPORTED)."
    )(seal_exam)
