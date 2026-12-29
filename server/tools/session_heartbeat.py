"""El latido de cada sesión de Claude Code en el board (US-99 · UC-9901).

Dos tools sobre ``session_heartbeats`` (migraciones 0031 y 0047):

* ``report_session_heartbeat`` — lo manda el hook ``session-heartbeat.mjs`` al empezar la
  sesión, al cambiar de UC, de fase o de espera, como mucho cada dos minutos y al cerrar. Solo
  campos enumerados o de forma fija y con longitud máxima, y el latido entero pesa menos de 1 KB
  (AC-01). La excepción es ``waiting_detail`` (UC-17703): una línea que la sesión escribe para la
  persona a la que espera. Sigue sin viajar texto de la conversación ni de las specs.
* ``get_live_session`` — la sesión viva de un proyecto, para los miembros y el SuperAdmin
  (AC-04). La app y el panel la leen por la API del panel con la misma regla.

Identidad: ``resolve_caller_scope`` (token explícito, sesión native o el del transporte). Un
token revocado no resuelve y no escribe (AC-04). El proyecto se toma del parámetro o de la
sesión native; uno del que el desarrollador no es miembro se responde como inexistente.
"""

from __future__ import annotations

import json
import re
from typing import Any

import asyncpg
import structlog
from fastmcp import Context

from ..coordination.access_log import is_operator
from ..coordination.scope import resolve_caller_scope
from ..coordination.identity import UnauthenticatedError
from ..coordination.waiting import WAITING_REASONS, clean_detail, waiting_text

logger = structlog.get_logger(__name__)

#: Las fases del pipeline que puede decir un latido (la misma lista que el CHECK de 0031).
PHASES: frozenset[str] = frozenset(
    {"idle", "discovery", "prd", "plan", "design", "implement", "tests", "review", "release"}
)
WAITING: frozenset[str] = frozenset({"none", "decision", "permission"})
SESSION_ID = re.compile(r"^[A-Za-z0-9-]{8,64}$")
UC_ID = re.compile(r"^UC-[0-9]{1,6}[a-z]?$")
PROJECT_ID = re.compile(r"^[A-Za-z0-9._/-]{1,200}$")

#: Tope del latido (AC-01): lo que viaja, sin el token.
MAX_BYTES = 1024

#: Lo que responde una base a la que aún no ha llegado la migración 0047: el servidor se despliega antes. El latido se
#: guarda y se lee entonces como antes de UC-17703, sin motivo.
_BEFORE_0047 = (asyncpg.UndefinedColumnError, asyncpg.UndefinedTableError)


def _invalid(message: str) -> dict[str, Any]:
    return {"success": False, "code": "INVALID_HEARTBEAT", "error": message}


def _not_visible(project_id: str) -> dict[str, Any]:
    # Lo ajeno se responde igual que lo inexistente: ninguna pista (modelo de amenazas §4).
    return {"success": False, "code": "PROJECT_NOT_VISIBLE", "error": f"Project {project_id!r} not found."}


def _unauthenticated() -> dict[str, Any]:
    return {
        "success": False,
        "code": "UNAUTHENTICATED",
        "error": "Sin identidad: conecta con tu token de SpecBox o pasa dev_token.",
    }


async def _session_project(ctx: Context | None) -> str:
    """El proyecto de la sesión native, o '' si no la hay."""
    if ctx is None:
        return ""
    from ..auth_gateway import get_native_session

    try:
        session = await get_native_session(ctx)
    except RuntimeError:
        return ""
    return str(session.get("project_id") or "")


def _weight(**fields: Any) -> int:
    return len(json.dumps(fields, ensure_ascii=False).encode("utf-8", "surrogatepass"))


def validate_heartbeat(
    *, project_id: str, session_id: str, phase: str, uc_id: str | None, waiting: str, ended: bool,
    waiting_reason: str | None = None,
) -> dict[str, Any] | None:
    """El error del latido, o None si es válido. Pura: la usan la tool y sus pruebas."""
    if not PROJECT_ID.match(project_id or ""):
        return _invalid("project_id no válido.")
    if not SESSION_ID.match(session_id or ""):
        return _invalid("session_id no válido: el id de la sesión de Claude Code, de 8 a 64 caracteres.")
    if phase not in PHASES:
        return _invalid(f"phase no válida; una de: {', '.join(sorted(PHASES))}.")
    if uc_id is not None and not UC_ID.match(uc_id):
        return _invalid("uc_id no válido: «UC-1234».")
    if waiting not in WAITING:
        return _invalid(f"waiting no válido; uno de: {', '.join(sorted(WAITING))}.")
    if waiting_reason is not None and WAITING_REASONS.get(waiting_reason) != waiting:
        validos = sorted(reason for reason, value in WAITING_REASONS.items() if value == waiting)
        return _invalid(f"waiting_reason no válido con waiting={waiting}; uno de: {', '.join(validos) or 'ninguno'}.")
    weight = _weight(
        project_id=project_id, session_id=session_id, phase=phase, uc_id=uc_id, waiting=waiting, ended=bool(ended),
        waiting_reason=waiting_reason,
    )
    if weight >= MAX_BYTES:
        return _invalid("El latido pasa de 1 KB.")
    return None


def _storable_detail(detail: str | None, **heartbeat: Any) -> tuple[str | None, str | None]:
    """La frase que se guarda o, si no se puede, por qué (UC-17703). Perderla nunca hace perder la espera."""
    if not (detail or "").strip():
        return None, None
    if heartbeat["waiting_reason"] is None:
        return None, "el latido no trae motivo"
    if _weight(**heartbeat, waiting_detail=detail) >= MAX_BYTES:
        return None, "el latido pasa de 1 KB"
    return clean_detail(detail)


def _upsert(*, with_reason: bool) -> str:
    """El SQL del latido; sin ``with_reason``, el de una base sin la migración 0047."""
    columns = values = changes = same_wait = ""
    if with_reason:
        columns, values = ", waiting_reason, waiting_detail", ", $8, $9"
        changes = "waiting_reason = EXCLUDED.waiting_reason,\n    waiting_detail = EXCLUDED.waiting_detail,"
        # Con motivo, la hora solo se conserva si espera lo mismo: el mismo motivo y la misma UC.
        same_wait = """ AND (EXCLUDED.waiting_reason IS NULL OR (
            h.waiting_reason = EXCLUDED.waiting_reason AND h.uc_id IS NOT DISTINCT FROM EXCLUDED.uc_id))"""
    return f"""
INSERT INTO session_heartbeats AS h
    (project_id, session_id, developer_id, uc_id, phase, waiting, waiting_since,
     started_at, last_beat_at, ended_at, ended_reason{columns})
VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 = 'none' THEN NULL ELSE now() END,
        now(), now(), CASE WHEN $7 THEN now() END, CASE WHEN $7 THEN 'closed' END{values})
ON CONFLICT (project_id, session_id) DO UPDATE SET
    uc_id = EXCLUDED.uc_id,
    phase = EXCLUDED.phase,
    waiting = EXCLUDED.waiting,
    waiting_since = CASE
        WHEN EXCLUDED.waiting = 'none' THEN NULL
        WHEN h.waiting = EXCLUDED.waiting{same_wait} THEN h.waiting_since
        ELSE now()
    END,
    {changes}
    last_beat_at = now(),
    ended_at = EXCLUDED.ended_at,
    ended_reason = EXCLUDED.ended_reason
WHERE h.developer_id = EXCLUDED.developer_id
RETURNING project_id, session_id, uc_id, phase, waiting, waiting_since, started_at, last_beat_at,
          ended_at, ended_reason{columns}
"""


async def report_session_heartbeat(
    ctx: Context,
    session_id: str,
    phase: str,
    uc_id: str | None = None,
    waiting: str = "none",
    ended: bool = False,
    project_id: str = "",
    dev_token: str = "",
    waiting_reason: str | None = None,
    waiting_detail: str | None = None,
) -> dict[str, Any]:
    """Registra el latido de una sesión de Claude Code (UC-9901).

    ``phase`` ∈ idle · discovery · prd · plan · design · implement · tests · review · release;
    ``waiting`` ∈ none · decision · permission; ``ended=True`` da la sesión por cerrada. El
    proyecto es ``project_id`` o el de la sesión native. Exige que quien llama sea miembro del
    proyecto; una sesión de otro desarrollador no se puede sobrescribir. Nunca recibe texto de la
    conversación ni de las specs.

    ``waiting_reason`` dice por qué espera a la persona: una clave de ``WAITING_REASONS`` que cuadre con
    ``waiting`` (UC-17703). Con motivo, la sesión sigue en espera aunque no mande más latidos, siete días
    como mucho. ``waiting_detail`` es lo que necesita, en una línea de 200 caracteres para esa persona. Si no
    se puede guardar (menciona una credencial o el latido llega a 1 KB), la espera se guarda sin ella y
    ``waiting_detail_dropped`` dice por qué.
    """
    pid = (project_id or "").strip() or await _session_project(ctx)
    heartbeat = {
        "project_id": pid, "session_id": session_id, "phase": phase, "uc_id": uc_id, "waiting": waiting,
        "ended": bool(ended), "waiting_reason": waiting_reason,
    }
    error = validate_heartbeat(**heartbeat)
    if error is not None:
        return error
    detail, dropped = _storable_detail(waiting_detail, **heartbeat)
    try:
        scope = await resolve_caller_scope(ctx, token=dev_token)
    except UnauthenticatedError:
        return _unauthenticated()
    if pid not in scope.project_ids:
        return _not_visible(pid)

    from ..db.pool import get_pool

    pool = await get_pool()
    values = (pid, session_id, scope.developer_id, uc_id, phase, waiting, bool(ended))
    try:
        row = await pool.fetchrow(_upsert(with_reason=True), *values, waiting_reason, detail)
    except _BEFORE_0047:
        row = await pool.fetchrow(_upsert(with_reason=False), *values)
        dropped = dropped or (detail and "el tablero aún no guarda el motivo")
    if row is None:
        # La sesión existe y es de otro desarrollador: tampoco se dice.
        return _not_visible(pid)
    logger.info(
        "session_heartbeat", project_id=pid, phase=phase, waiting=waiting, waiting_reason=waiting_reason, ended=bool(ended)
    )
    out = {
        "success": True,
        "project_id": row["project_id"],
        "session_id": row["session_id"],
        "state": "ended" if row["ended_at"] is not None else "live",
        "uc_id": row["uc_id"],
        "phase": row["phase"],
        "waiting": row["waiting"],
        "waiting_reason": row.get("waiting_reason"),
        "waiting_detail": row.get("waiting_detail"),
        "waiting_since": row["waiting_since"].isoformat() if row["waiting_since"] else None,
        "last_beat_at": row["last_beat_at"].isoformat(),
    }
    if dropped:
        out["waiting_detail_dropped"] = dropped
    return out


def _isoformat(row) -> dict[str, Any]:
    fila = dict(row)
    for key in ("waiting_since", "started_at", "last_beat_at"):
        if fila.get(key) is not None:
            fila[key] = fila[key].isoformat()
    return fila


def _session_view(row, *, is_member: bool) -> dict[str, Any]:
    """Una sesión como la enseña ``get_live_session``. La frase solo la ven los miembros del proyecto (UC-17703)."""
    view = _isoformat(row)
    reason, detail = view.get("waiting_reason"), view.get("waiting_detail")
    return {
        **view,
        "waiting_reason": reason,
        "waiting_detail": detail if is_member else None,
        "waiting_text": waiting_text(reason, view["uc_id"]) if reason else None,
    }


async def _read_sessions(pool, project_id: str, *, with_reason: bool):
    """La última sesión sin terminar y todas las vivas; sin ``with_reason``, en una base sin la migración 0047."""
    columns = "s.session_id, s.developer_id, s.uc_id, s.phase, s.waiting, s.waiting_since, s.started_at, s.last_beat_at"
    join = ""
    if with_reason:
        columns += ", w.waiting_reason, w.waiting_detail"
        join = "LEFT JOIN v_waiting_sessions w ON w.project_id = s.project_id AND w.session_id = s.session_id "
    last = await pool.fetchrow(
        f"SELECT s.project_id, {columns}, s.stale FROM v_live_sessions s {join}WHERE s.project_id = $1", project_id
    )
    live = await pool.fetch(
        f"SELECT {columns} FROM v_project_live_sessions s {join}WHERE s.project_id = $1 "
        "ORDER BY s.last_beat_at DESC, s.session_id",
        project_id,
    )
    return last, live


async def get_live_session(ctx: Context, project_id: str = "", dev_token: str = "") -> dict[str, Any]:
    """La sesión viva de un proyecto, para sus miembros y el SuperAdmin (UC-9901 AC-04).

    Devuelve ``session: null`` cuando no hay ninguna sin terminar; ``stale: true`` cuando la más
    reciente lleva más de quince minutos sin latido (el board la cerrará en el siguiente barrido).
    ``sessions`` son todas las sesiones vivas del proyecto, de la del último latido a la más antigua
    (UC-10609): las de cada satélite que trabaja a la vez en el mismo board, sin las cerradas ni las
    que llevan quince minutos sin latido.

    Una sesión que espera con motivo sigue viva siete días aunque no mande latidos (UC-17703). Lleva
    ``waiting_reason``, ``waiting_text`` (lo que lee la persona: «Espera que aceptes UC-4701») y
    ``waiting_detail``, que un operador que no es miembro recibe vacío.
    """
    pid = (project_id or "").strip() or await _session_project(ctx)
    if not PROJECT_ID.match(pid or ""):
        return _invalid("project_id no válido.")
    try:
        scope = await resolve_caller_scope(ctx, token=dev_token)
    except UnauthenticatedError:
        return _unauthenticated()

    from ..db.pool import get_pool

    pool = await get_pool()
    is_member = pid in scope.project_ids
    if not is_member and not await is_operator(scope.developer_id, pool=pool):
        return _not_visible(pid)
    try:
        row, vivas = await _read_sessions(pool, pid, with_reason=True)
    except _BEFORE_0047:
        row, vivas = await _read_sessions(pool, pid, with_reason=False)
    return {
        "success": True,
        "project_id": pid,
        "session": None if row is None else _session_view(row, is_member=is_member),
        "sessions": [_session_view(v, is_member=is_member) for v in vivas],
    }


def register_session_heartbeat_tools(mcp_instance) -> None:
    """Registra las dos tools del latido (UC-9901)."""
    mcp_instance.tool(
        description=(
            "Registra el latido de una sesión de Claude Code en el board: proyecto, UC, fase "
            "(idle/discovery/prd/plan/design/implement/tests/review/release), si espera "
            "(none/decision/permission), por qué (waiting_reason) y si ha terminado. Menos de 1 KB y nunca "
            "texto de la conversación: lo único que se escribe es waiting_detail, una línea sin credenciales "
            "con lo que la sesión necesita de la persona. Exige ser miembro del proyecto."
        )
    )(report_session_heartbeat)
    mcp_instance.tool(
        description=(
            "La sesión viva de un proyecto (fase, UC, si espera, por qué y desde cuándo, stale a los 15 "
            "minutos sin latido si no espera con motivo) o null, y en sessions todas las sesiones vivas del "
            "proyecto, de la del último latido a la más antigua. Para miembros del proyecto y el SuperAdmin; "
            "lo que necesita cada una (waiting_detail), solo para los miembros."
        )
    )(get_live_session)
