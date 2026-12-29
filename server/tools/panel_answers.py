"""Lo que la persona respondió en el panel, para la sesión que lo espera (US-177 · UC-17702).

``list_panel_answers`` tiene dos usos:

* una sesión parada pregunta por sus UC cada 20 segundos y sigue sola en cuanto hay respuesta;
* una sesión que arranca pregunta, sin UC, qué está aceptado o devuelto y sin cerrar.

Solo lee: recoger una decisión es de ``take_resolved_decisions``. Identidad y alcance como las decisiones aplazadas
(UC-9902): si no eres miembro, el proyecto no existe para ti.
"""

from __future__ import annotations

import re
from typing import Any

from fastmcp import Context

from ..approval import criteria_fingerprint
from ..behavior_doc import _UC_PREFIX
from .autopilot_decisions import MAX_UC_IDS, _scope_for, valid_uc_ids

#: Sin UC, las respuestas de estos días y como mucho estas.
RECENT_DAYS = 14
MAX_RECENT = 5

#: La clave de un satélite: letras, cifras, espacios, puntos y guiones.
SATELLITE = re.compile(r"\w[\w .-]{0,63}")

# Una consulta por tabla. En todas, ``r`` es la respuesta, ``u`` su UC y ``d`` la persona; ``$1`` es el proyecto, ``$2`` el
# satélite (vacío, cualquiera) y ``$3`` las UC pedidas.

_ACCEPTED = """
    SELECT 'accepted' AS kind, r.uc_id, u.name, r.accepted_at AS at, NULL AS comment,
           COALESCE(NULLIF(d.display_name, ''), r.accepted_by_developer_id) AS by
      FROM uc_acceptances r
      JOIN use_cases u ON u.project_id = r.project_id AND u.id = r.uc_id
      LEFT JOIN developers d ON d.developer_id = r.accepted_by_developer_id
     WHERE r.project_id = $1 AND u.state = 'review' AND ($2::text = '' OR u.meta->>'satellite' = $2)
"""

# Al devolver una UC, el panel la pasa a «en curso» y el trigger de la 0037 caduca el veredicto en ese momento: aquí cuenta
# el último de una persona, no ``voided_at``.
_RETURNED = """
    SELECT 'returned' AS kind, r.uc_id, u.name, r.at, r.reason AS comment,
           COALESCE(NULLIF(d.display_name, ''), r.developer_id) AS by
      FROM (SELECT DISTINCT ON (uc_id) * FROM uc_review_verdicts
             WHERE project_id = $1 AND by_kind = 'person' ORDER BY uc_id, at DESC, id DESC) r
      JOIN use_cases u ON u.project_id = r.project_id AND u.id = r.uc_id
      LEFT JOIN developers d ON d.developer_id = r.developer_id
     WHERE r.verdict = 'returned' AND u.state NOT IN ('review', 'done')
       AND ($2::text = '' OR u.meta->>'satellite' = $2)
"""

_APPROVED = """
    SELECT 'criteria_approved' AS kind, r.uc_id, u.name, r.approved_at AS at, NULL AS comment, r.fingerprint,
           COALESCE(NULLIF(d.display_name, ''), r.approved_by) AS by
      FROM (SELECT DISTINCT ON (uc_id) * FROM uc_criteria_approvals
             WHERE project_id = $1 AND uc_id = ANY($3::text[]) ORDER BY uc_id, approved_at DESC, id DESC) r
      JOIN use_cases u ON u.project_id = r.project_id AND u.id = r.uc_id
      LEFT JOIN developers d ON d.developer_id = r.approved_by
     WHERE ($2::text = '' OR u.meta->>'satellite' = $2)
"""

_CRITERIA = "SELECT uc_id, ac_id, text FROM acceptance_criteria WHERE project_id = $1 AND uc_id = ANY($2::text[])"

# Una decisión puede ser de una UC que ya no está en el tablero.
_DECISIONS = """
    SELECT 'decision' AS kind, r.uc_id, u.name, r.resolved_at AS at, NULL AS comment, r.decision_id,
           COALESCE(NULLIF(d.display_name, ''), r.resolved_by) AS by
      FROM autopilot_decisions r
      LEFT JOIN use_cases u ON u.project_id = r.project_id AND u.id = r.uc_id
      LEFT JOIN developers d ON d.developer_id = r.resolved_by
     WHERE r.project_id = $1 AND r.uc_id = ANY($3::text[]) AND r.resolved_at IS NOT NULL AND r.applied_at IS NULL
       AND r.resolution <> r.default_option AND ($2::text = '' OR u.meta->>'satellite' = $2)
"""


def _invalid(message: str) -> dict[str, Any]:
    return {"success": False, "code": "INVALID_INPUT", "error": message}


def _answer(row: Any) -> dict[str, Any]:
    out = {
        "kind": row["kind"],
        "uc_id": row["uc_id"],
        "uc_name": _UC_PREFIX.sub("", row["name"] or "").strip(),
        "by": row["by"],
        "at": row["at"].isoformat(),
        "comment": row["comment"],
    }
    if row["kind"] == "decision":
        out["decision_id"] = row["decision_id"]
    return out


async def _recent(conn: Any, pid: str, satellite: str) -> list[Any]:
    """Lo aceptado y lo devuelto en los últimos días, y sin cerrar."""
    since = f"now() - interval '{RECENT_DAYS} days'"
    return [
        *await conn.fetch(f"{_ACCEPTED} AND r.accepted_at >= {since}", pid, satellite),
        *await conn.fetch(f"{_RETURNED} AND r.at >= {since}", pid, satellite),
    ]


async def _of_ucs(conn: Any, pid: str, satellite: str, uc_ids: list[str]) -> list[Any]:
    """Todo lo respondido a esas UC. Una aprobación cuenta mientras los criterios sean los que se aprobaron."""
    args = (pid, satellite, uc_ids)
    criteria: dict[str, list[dict[str, str]]] = {}
    for row in await conn.fetch(_CRITERIA, pid, uc_ids):
        criteria.setdefault(row["uc_id"], []).append({"id": row["ac_id"], "text": row["text"]})
    approved = await conn.fetch(_APPROVED, *args)
    return [
        *await conn.fetch(f"{_ACCEPTED} AND r.uc_id = ANY($3::text[])", *args),
        *await conn.fetch(f"{_RETURNED} AND r.uc_id = ANY($3::text[])", *args),
        *(r for r in approved if r["fingerprint"] == criteria_fingerprint(criteria.get(r["uc_id"], []))),
        *await conn.fetch(_DECISIONS, *args),
    ]


async def list_panel_answers(
    ctx: Context,
    project_id: str = "",
    uc_ids: list[str] | None = None,
    satellite: str = "",
    dev_token: str = "",
) -> dict[str, Any]:
    """Lo que una persona respondió y la sesión aún no ha cerrado, de lo más reciente a lo más antiguo (UC-17702).

    Cada respuesta es ``{kind, uc_id, uc_name, by, at, comment}``:

    * ``accepted`` — la persona aceptó la UC, que sigue en revisión.
    * ``returned`` — la devolvió, con su ``comment``, y la UC no ha vuelto a revisión.
    * ``criteria_approved`` — los criterios de ahora están aprobados. Solo con ``uc_ids``.
    * ``decision`` — eligió otra opción que la de por defecto y ninguna sesión la ha recogido; lleva su
      ``decision_id``. Solo con ``uc_ids``.

    Sin ``uc_ids``, las cinco más recientes de los últimos 14 días; ``total`` dice cuántas hay. Con ``uc_ids`` (de 1 a 50),
    todas las de esas UC. ``satellite`` deja solo las UC de ese satélite. No cambia nada: se puede repetir.
    """
    if uc_ids is not None and not valid_uc_ids(uc_ids):
        return _invalid(f"uc_ids no válido: de 1 a {MAX_UC_IDS} UC, como «UC-1234».")
    if satellite and not SATELLITE.fullmatch(satellite):
        return _invalid("satellite no válido.")
    found, error = await _scope_for(ctx, project_id, dev_token, invalid_code="INVALID_INPUT")
    if error is not None:
        return error
    pid, _scope = found

    from ..db.pool import get_pool

    pool = await get_pool()
    # Las consultas ven el mismo momento: una UC que la persona devuelve a la vez no sale aceptada y devuelta.
    async with pool.acquire() as conn, conn.transaction(isolation="repeatable_read", readonly=True):
        if uc_ids is None:
            rows = await _recent(conn, pid, satellite)
        else:
            rows = await _of_ucs(conn, pid, satellite, uc_ids)
    rows.sort(key=lambda r: (r["at"], r["uc_id"]), reverse=True)
    shown = rows if uc_ids is not None else rows[:MAX_RECENT]
    return {"success": True, "project_id": pid, "total": len(rows), "answers": [_answer(r) for r in shown]}


def register_panel_answers_tools(mcp_instance) -> None:
    """Registra la tool de las respuestas del panel (UC-17702)."""
    mcp_instance.tool(
        description=(
            "Lo que una persona respondió en el panel y aún no está cerrado, de lo más reciente a lo más "
            "antiguo. Sin uc_ids, las UC aceptadas o devueltas en los últimos 14 días (cinco como mucho). Con "
            "uc_ids, todo lo de esas UC: también sus criterios aprobados y sus decisiones cambiadas. satellite "
            "deja solo las suyas. Solo lectura. Exige ser miembro del proyecto."
        )
    )(list_panel_answers)
