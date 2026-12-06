"""La pasada por riesgo al fusionar una historia (US-149 · UC-14902).

``story_risk_status`` dice, para la UC que se va a fusionar, si su fusión cierra la historia (las
demás UC están hechas o en revisión), qué ficheros cerró cada UC y qué hay registrado: el último «sin
riesgo» y la revisión única. ``record_story_risk`` lo registra:

- «sin riesgo», con la versión de la regla y los ficheros que miró. El servidor no ve el contenido del
  cambio, pero comprueba con las reglas de ruta (``server/riesgo_historia.py``) que ninguno de esos
  ficheros es por sí solo un riesgo (una migración, un contrato de API, una carpeta de políticas…);
- «riesgo» sin hallazgos: reserva la revisión única de la historia. Un segundo intento responde
  ``already_reviewed`` con quién y cuándo, y no se lanza otra;
- «riesgo» con hallazgos (lista, vacía si no hubo): los guarda en esa revisión, una sola vez.

La regla la aplica el cliente (``.claude/hooks/lib/riesgo-historia.mjs``), que tiene git.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import structlog
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..review import client_identity
from ..riesgo_historia import path_triggers
from ..riesgo_historia import rule_version as _server_rule_version
from . import _mutation_helpers as mh
from ._content_passing import returns_items_content
from .spec_driven import _get_uc_id, _get_us_id, _is_uc, _is_us

logger = structlog.get_logger("riesgo_historia")

#: Topes de lo que se guarda por registro.
MAX_FILES = 2000
MAX_PATH = 1024
MAX_TRIGGERS = 500
MAX_FINDINGS = 100
MAX_FINDING_CHARS = 4000
VERDICTS = ("sin_riesgo", "riesgo")


def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"success": False, "code": code, "error": message, **extra}


def _closed_files(meta: dict[str, Any], repo: str | None) -> list[str] | None:
    by_repo = meta.get("closed_files_by_repo")
    if repo and isinstance(by_repo, dict) and isinstance(by_repo.get(repo), list):
        return [f for f in by_repo[repo] if isinstance(f, str)]
    files = meta.get("closed_files")
    return [f for f in files if isinstance(f, str)] if isinstance(files, list) else None


@returns_items_content
async def story_risk_status(
    board_id: str,
    uc_id: str,
    ctx: Context,
    repo: str | None = None,
    items_content: str | None = None,
) -> dict[str, Any]:
    """The story of a UC about to be merged, for the risk pass at the story's merge (UC-14902).

    Read-only. `closes_story` is true when the story's other UCs (archived ones aside) are done or in
    review: this merge is the story's last. Each UC comes with its state and the files its close kept
    (`repo` picks that repository's list in multirepo). `latest` is the last «sin riesgo» recorded and
    `review` the story's single risk review, or null. `rule_version` is the server's rule.

    Returns:
        {success, uc_id, us_id, closes_story, ucs: [{uc_id, status, closed_files}], latest, review, rule_version}
    """
    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        items = await backend.list_story_items(board_id, uc_id=uc_id)
        uc_item = next((i for i in items if _is_uc(i) and _get_uc_id(i) == uc_id), None)
        if uc_item is None:
            return _error("UC_NOT_FOUND", f"Use Case {uc_id} not found", uc_id=uc_id)
        us_item = next((i for i in items if _is_us(i) and (i.id == uc_item.parent_id
                        or (uc_item.meta or {}).get("us_id") == _get_us_id(i))), None)
        if us_item is None:
            return _error("US_NOT_FOUND", f"{uc_id} has no story on this board.", uc_id=uc_id)
        us_id = _get_us_id(us_item)
        ucs = [
            {"uc_id": _get_uc_id(i), "status": i.state, "closed_files": _closed_files(i.meta or {}, repo)}
            for i in items
            if _is_uc(i) and (i.parent_id == us_item.id or (i.meta or {}).get("us_id") == us_id)
        ]
        others = [u for u in ucs if u["uc_id"] != uc_id and u["status"] != "archived"]
        supported = bool(getattr(backend, "STORES_SPEC_META", False))
        stored = await backend.get_story_risk(board_id, us_item) if supported else {"latest": None, "review": None}
        out: dict[str, Any] = {
            "success": True,
            "uc_id": uc_id,
            "us_id": us_id,
            "closes_story": all(u["status"] in ("done", "review") for u in others),
            "ucs": ucs,
            "latest": stored["latest"],
            "review": stored["review"],
            "rule_version": _server_rule_version(),
            "supported": supported,
        }
        if items_content is not None:
            out["items_content"] = backend.get_items_content()
        return out
    finally:
        await backend.close()


async def _closed_files_of_story(backend: Any, board_id: str, us_id: str) -> set[str]:
    """Los ficheros que cerraron las UC de la historia (todas sus listas, de cualquier repositorio)."""
    out: set[str] = set()
    for item in await backend.list_story_items(board_id, us_id=us_id):
        if not _is_uc(item):
            continue
        meta = item.meta or {}
        lists = [meta.get("closed_files")]
        if isinstance(meta.get("closed_files_by_repo"), dict):
            lists.extend(meta["closed_files_by_repo"].values())
        for files in lists:
            if isinstance(files, list):
                out.update(f for f in files if isinstance(f, str) and f)
    return out


def _not_read_by(review: dict[str, Any] | None, triggers: list[Any]) -> list[str]:
    """Los ficheros con riesgo de ahora que la revisión única no leyó."""
    read = set((review or {}).get("files") or [])
    risky = {t.get("path") for t in triggers if isinstance(t, dict) and isinstance(t.get("path"), str)}
    return sorted(risky - read)


def _clean_list(raw: Any, max_items: int, kind: str) -> list[Any]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > max_items:
        raise ValueError(f"{kind}: a list of at most {max_items}")
    return raw


def _clean_findings(raw: Any) -> list[dict[str, Any]]:
    findings = _clean_list(raw, MAX_FINDINGS, "findings")
    out: list[dict[str, Any]] = []
    for f in findings:
        if not isinstance(f, dict) or not str(f.get("summary") or "").strip():
            raise ValueError("findings: each one {summary, ac_id?, file?, test?}")
        clean = {k: str(f[k]).strip()[:MAX_FINDING_CHARS] for k in ("summary", "ac_id", "uc_id", "file", "test", "fix")
                 if f.get(k) not in (None, "")}
        out.append(clean)
    return out


@returns_items_content
async def record_story_risk(
    board_id: str,
    us_id: str,
    verdict: str,
    rule_version: str,
    ctx: Context,
    files: list[str] | None = None,
    triggers: list[dict[str, Any]] | None = None,
    findings: list[dict[str, Any]] | None = None,
    recorded_by: str | None = None,
    client_session_id: str = "",
    client_agent_id: str = "",
    client_agent_type: str = "",
    items_content: str | None = None,
) -> dict[str, Any]:
    """Record the risk pass of a story at its merge (UC-14902).

    - verdict="sin_riesgo": the rule found no risk. Pass the rule's `rule_version` and the `files` it
      read; the server checks that none of them is a risk by its path alone (STORY_HAS_RISK).
    - verdict="riesgo" without `findings`: reserves the story's single risk review. A second attempt
      answers status «already_reviewed» with who and when: do not launch another review.
    - verdict="riesgo" with `findings` (a list, empty if the review found nothing): keeps them in that
      review, once (each one {summary, ac_id, uc_id, file, test, fix}).
    Native and FreeForm keep it; Trello and Plane cannot (STORY_RISK_NOT_STORED).

    A reservation without findings from another session answers «review_pending» (do not launch
    another; the same session that reserved it resumes it). After the review, a new attempt answers
    «already_reviewed» and, in `uncovered`, the risky files of its `triggers` the review did not read.
    «sin_riesgo» also checks the files the story's closed UCs kept.

    Returns:
        {success, us_id, status: recorded|reserved|review_pending|already_reviewed|findings_recorded|
         already_recorded, record, uncovered?, resumed?}
    """
    if verdict not in VERDICTS:
        return _error("INVALID_VERDICT", f"verdict must be one of {', '.join(VERDICTS)}")
    version = (rule_version or "").strip()
    if not version or len(version) > 64:
        return _error("INVALID_RULE_VERSION", "rule_version: the version of the rule that decided (1 to 64 characters).")
    try:
        paths = _clean_list(files, MAX_FILES, "files")
        if not all(isinstance(x, str) and 0 < len(x) <= MAX_PATH for x in paths):
            raise ValueError(f"files: paths of 1 to {MAX_PATH} characters")
        trig = _clean_list(triggers, MAX_TRIGGERS, "triggers")
        if not all(isinstance(t, dict) for t in trig):
            raise ValueError("triggers: a list of {path, rule, label, why}")
        clean_findings = _clean_findings(findings) if findings is not None else None
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))
    if verdict == "sin_riesgo" and clean_findings is not None:
        return _error("INVALID_INPUT", "findings only go with verdict=\"riesgo\".")

    identity = client_identity(client_session_id, client_agent_id, client_agent_type)
    now = datetime.now(timezone.utc).isoformat()
    record: dict[str, Any] = {
        "verdict": verdict,
        "rule_version": version,
        "files": sorted(set(paths)),
        "triggers": trig,
        "by": (recorded_by or "").strip()[:100] or None,
        "at": now,
        **({"session_id": identity["session_id"]} if identity.get("session_id") else {}),
    }
    if version != _server_rule_version():
        record["rule_version_server"] = _server_rule_version()

    backend = await get_session_backend(ctx, items_content=items_content)
    try:
        if not getattr(backend, "STORES_SPEC_META", False):
            return _error("STORY_RISK_NOT_STORED",
                          "This board (Trello or Plane) has nowhere to keep the risk pass; native and FreeForm keep it.")
        us_item = await mh.find_us(backend, board_id, us_id)
        if us_item is None:
            return _error("US_NOT_FOUND", f"User Story {us_id} not found", us_id=us_id)
        stored = await backend.get_story_risk(board_id, us_item)

        resumed = False
        if verdict == "sin_riesgo":
            if stored["review"]:
                pending = not stored["review"].get("reviewed_at")
                return {"success": True, "us_id": us_id, "status": "review_pending" if pending else "already_reviewed",
                        "record": stored["review"],
                        "note": "The story already has its single risk review: «sin riesgo» is not recorded over it."}
            # El servidor no ve el contenido, pero sí lo que la historia ya cerró: sus ficheros cuentan
            # aunque el cliente no los mande.
            risky = path_triggers(sorted(set(record["files"]) | await _closed_files_of_story(backend, board_id, us_id)))
            if risky:
                return _error("STORY_HAS_RISK",
                              "The rule marks some of these files as a risk by their path alone: run the single "
                              "risk review (verdict=\"riesgo\") instead of recording «sin riesgo».",
                              us_id=us_id, triggers=risky)
            saved = await backend.record_story_risk_check(board_id, us_item, record)
            status = "recorded"
        elif clean_findings is None:
            created, saved = await backend.record_story_review(board_id, us_item, record)
            if created:
                status = "reserved"
            elif saved.get("reviewed_at"):
                status = "already_reviewed"
            elif identity.get("session_id") and saved.get("session_id") == identity["session_id"]:
                status, resumed = "reserved", True  # la sesión que la reservó y se cortó la retoma
            else:
                status = "review_pending"
        else:
            if stored["review"] is None:
                await backend.record_story_review(board_id, us_item, record)
            closed, saved = await backend.record_story_review_findings(board_id, us_item, clean_findings, now)
            status = "findings_recorded" if closed else "already_recorded"

        out: dict[str, Any] = {"success": True, "us_id": us_id, "status": status, "record": saved}
        if resumed:
            out["resumed"] = True
        if status == "already_reviewed":
            out["note"] = "The story's single risk review is already done: do not launch another one."
            uncovered = _not_read_by(saved, trig)
            if uncovered:
                out["uncovered"] = uncovered
                out["note"] += (" It did not read these risky files, which came later: " + ", ".join(uncovered[:20])
                                + ". There is one review per story: the person decides.")
        elif status == "review_pending":
            out["note"] = (f"The story's single risk review was reserved at {saved.get('at')} by {saved.get('by')} "
                           "and has no findings yet: do not launch another one. Finish it from that session "
                           "(record_story_risk with findings) or tell the person.")
        if items_content is not None:
            out["items_content"] = backend.get_items_content()
        logger.info("story_risk_recorded", board=board_id, us=us_id, status=status)
        return out
    finally:
        await backend.close()


def register_riesgo_historia_tools(mcp_instance) -> None:
    """Registra las dos tools de la pasada por riesgo de la historia (US-149 · UC-14902)."""
    mcp_instance.tool(
        description="Before merging the last UC of a story: says whether this merge closes the story "
        "(its other UCs done or in review), each UC's state and the files its close kept, and what is "
        "recorded for the story's risk pass (the last «sin riesgo» and the single risk review). Read-only."
    )(story_risk_status)
    mcp_instance.tool(
        description="Record the risk pass of a story at its merge: «sin_riesgo» with the rule version and "
        "the files it read (rejected if a file is a risk by its path), or «riesgo» to reserve the story's "
        "single risk review (a second attempt answers already_reviewed: do not launch another) and, with "
        "findings, to keep its findings once."
    )(record_story_risk)
