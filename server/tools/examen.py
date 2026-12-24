"""seal_exam y check_exam — el sello del examen de una UC y si cambió después (US-173 · UC-17302 y UC-17303).

Las llama la orden ``examen.mjs`` (``sellar`` antes de programar, ``comprobar`` al entregar), que tiene git:
manda la ruta, la huella (id de blob) y la clase de cada fichero del examen, nunca su contenido. Quién lo hace
sale de la sesión y cuándo, del reloj de la base. Las reglas están en ``server/examen.py``; ``get_uc`` enseña
el sello en ``exam_seals`` y la última comprobación en ``exam_checks``.
"""

from __future__ import annotations

import re
from typing import Any

import asyncpg
import structlog
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..coordination.enforcement import effective_policy, mode_of
from ..examen import (
    GIT_ID,
    MAX_CODE_FILES,
    MAX_FILES,
    SHOWN_CHANGES,
    check_files,
    check_paths,
    exam_criteria,
    exam_fingerprint,
    seal_summary,
)
from . import _mutation_helpers as mh
from .enforcement import _gate_policy

logger = structlog.get_logger("examen")

MIN_REASON = 10
MAX_REASON = 500
_REPO = re.compile(r"[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)?")
_RULE_VERSION = re.compile(r"[A-Za-z0-9._-]{1,64}")
#: Lo que Postgres no guarda en un texto: el carácter nulo y los medios pares de UTF-16.
_NOT_TEXT = re.compile(r"[\x00\ud800-\udfff]")


def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"success": False, "code": code, "error": message, **extra}


def _exam_of(repo: str, commit: str, rule_version: str, files: Any) -> dict[str, Any]:
    """El examen de un commit, comprobado. El error dice el campo, nunca el valor."""
    if len(repo) > 200 or not _REPO.fullmatch(repo):
        raise ValueError("repo: «name» or «owner/name», 1 to 200 letters, digits, dots, hyphens, underscores")
    if not GIT_ID.fullmatch(commit):
        raise ValueError("commit: a full git id of 40 or 64 lowercase hex characters")
    if not _RULE_VERSION.fullmatch(rule_version):
        raise ValueError("rule_version: 1 to 64 letters, digits, dots, hyphens and underscores")
    return {"repo": repo, "commit": commit, "rule_version": rule_version, "files": check_files(files)}


async def _find_uc(backend: Any, board_id: str, uc_id: str, unsupported: str) -> tuple[Any, dict[str, Any] | None]:
    """``(la UC, None)``, o ``(None, el error)`` si el tablero no guarda sellos o no tiene esa UC."""
    if not backend.STORES_EXAM_SEALS:
        return None, _error(unsupported,
                            "This board (FreeForm, Trello or Plane) does not keep exam seals; only native does.")
    uc_item = await mh.find_uc(backend, board_id, uc_id)
    if uc_item is None:
        return None, _error("UC_NOT_FOUND", f"Use Case {uc_id} not found", uc_id=uc_id)
    return uc_item, None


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
        if len(why) > MAX_REASON or _NOT_TEXT.search(why):
            raise ValueError(f"reason: a text of at most {MAX_REASON} characters")
        record = {
            **_exam_of(repo, commit, rule_version, files),
            "code_files": check_paths(code_files or [], "code_files", MAX_CODE_FILES),
            "reason": why if len(why) >= MIN_REASON else None,
        }
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))
    record["fingerprint"] = exam_fingerprint(files)

    # El tablero vacío solo lo lee FreeForm: sin él, su sesión remota pediría items_content en vez de oír
    # que ese tablero no guarda sellos.
    backend = await get_session_backend(ctx, items_content="[]")
    try:
        uc_item, error = await _find_uc(backend, board_id, uc_id, "EXAM_SEAL_NOT_SUPPORTED")
        if error:
            return error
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


async def check_exam(
    board_id: str,
    uc_id: str,
    repo: str,
    commit: str,
    rule_version: str,
    files: list[dict[str, Any]],
    ctx: Context,
    from_base: list[str] | None = None,
    on_github: bool = False,
) -> dict[str, Any]:
    """Compare the exam of a delivery with the one sealed before the code (UC-17303). Native boards only.

    The client command (examen.mjs comprobar) sends the exam of the delivered commit exactly as seal_exam
    takes it: {path, blob, kind} per file, never contents. `from_base` are the paths that came from the main
    branch after the seal: they do not count as changes. `on_github` says whether the sealed and the delivered
    commits are both on GitHub, so that the panel can link their comparison.

    Files are compared with the first seal of that repository, so sealing again does not hide a change. The
    exam also counts as changed when its seal is «tardío», «repetido», «caducado» or «ausente» (`marks`).
    A changed exam needs a person: accepting the UC in the panel after seeing these changes (`acceptance:
    "seen"`). A commit that leaves the exam alone does not ask for it again. The last check of each repository
    is kept and get_uc shows it in `exam_checks`. With the measure `sealed_exam` in «off» nothing is compared
    or kept, and the answer only has `status` and `needs_person`.

    Returns:
        {success, uc_id, status: off|unchanged|changed, repo, commit, files: [{path, change:
         modified|deleted|added}] (the first 100), files_total, marks, changed_criteria?,
         rule_changed?: {sealed, delivered}, seal: the last seal as in get_uc or null,
         acceptance: none|seen|unseen, needs_person}
        Errors: INVALID_INPUT, EXAM_CHECK_NOT_SUPPORTED, UC_NOT_FOUND, EXAM_CHECKS_NOT_READY.
    """
    try:
        record = {
            **_exam_of(repo, commit, rule_version, files),
            "from_base": check_paths(from_base or [], "from_base", MAX_FILES),
            "on_github": on_github,
        }
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))

    backend = await get_session_backend(ctx, items_content="[]")  # vacío, como en seal_exam
    try:
        uc_item, error = await _find_uc(backend, board_id, uc_id, "EXAM_CHECK_NOT_SUPPORTED")
        if error:
            return error
        # Después de buscar la UC, que exige poder leer el tablero: _gate_policy no lo comprueba.
        backend_type, raw, _ = await _gate_policy(ctx, board_id, None)
        if mode_of(effective_policy(raw, backend_type=backend_type), "sealed_exam") == "off":
            return {"success": True, "uc_id": uc_id, "status": "off", "needs_person": False}
        criteria = exam_criteria(await backend.get_acceptance_criteria(board_id, uc_item.id))
        try:
            check = await backend.record_exam_check(board_id, uc_item, {**record, "criteria": criteria})
        except (asyncpg.UndefinedTableError, asyncpg.UndefinedColumnError):
            return _error("EXAM_CHECKS_NOT_READY",
                          "This server cannot keep exam checks yet (migration 0045): nothing was compared.")
    finally:
        await backend.close()
    status = "changed" if check["changed"] else "unchanged"
    logger.info("exam_check", board=board_id, uc=uc_id, repo=check["repo"], status=status, files=len(check["files"]))
    return {
        "success": True,
        "uc_id": uc_id,
        "status": status,
        "repo": check["repo"],
        "commit": commit,
        "files": check["files"][:SHOWN_CHANGES],
        "files_total": len(check["files"]),
        "marks": check["marks"],
        **{key: check[key] for key in ("changed_criteria", "rule_changed") if check[key]},
        "seal": check["seal"],
        "acceptance": check["acceptance"],
        "needs_person": check["changed"] and check["acceptance"] != "seen",
    }


def register_examen_tools(mcp_instance) -> None:
    """Registra las tools del examen de una UC (US-173): sellarlo (UC-17302) y comprobarlo (UC-17303)."""
    mcp_instance.tool(
        description="Seal the exam of a UC before writing its code: keeps the git blob id of each file that "
        "decides whether the UC is right (tests, shared steps, contract, local CI, test configuration, guards), "
        "with who and when. Paths, git ids and classes only, never file contents. The same exam again answers "
        "«unchanged»; a different one needs a reason (REASON_REQUIRED). get_uc shows it in exam_seals. "
        "Native boards only (EXAM_SEAL_NOT_SUPPORTED)."
    )(seal_exam)
    mcp_instance.tool(
        description="Compare the exam of a delivered commit with the one sealed before the code: which files were "
        "modified, deleted or added, whether the seal is late, repeated, expired or missing, and whether a person "
        "still has to see it (needs_person) or already accepted the UC seeing it (acceptance). Paths, git ids and "
        "classes only, never file contents. Keeps the last check of each repository; get_uc shows it in "
        "exam_checks. Native boards only (EXAM_CHECK_NOT_SUPPORTED)."
    )(check_exam)
