"""La revisión de una UC antes de fusionar: la aceptación de una persona (UC-14903, antes UC-12402).

Hasta la 6.53.0 un evaluador aislado (un subagente) daba el visto bueno en autopilot «agresivo». Se
retiró (UC-14903): costaba más de tres veces las llamadas por UC y lo que cazaba ya lo cazaban el CI
local y las pruebas. Lo que queda, sin tablero ni red:

- **Lo que deja fusionar** (:func:`human_acceptance_result`): la aceptación de una persona (el panel)
  en cualquier nivel de autopilot. En «agresivo», y en FreeForm, que no tiene panel, no se pide nada
  más. Solo cuenta lo que hace una persona: los veredictos de un agente se ignoran. Una UC que una
  persona devolvió después de aceptarla no se fusiona.
- **Caducan** (:func:`voids_review`): al volver a trabajo desde revisión o hecha, o al reabrir una UC
  hecha, los veredictos vigentes caducan (``voided_at``), igual que la aceptación de una persona.
- **El visto bueno de una persona va con su aceptación** (UC-12404): el panel guarda un «aceptada» de
  persona al aceptar, para ordenarlo frente a una devolución. Sin la aceptación ese veredicto no cuenta.
- **Identidad del contexto** (compatibilidad). ``record_review_verdict`` se sigue aceptando para los
  clientes anteriores a la 6.53.0: guarda quién lo dio (``client_session_id``, ``client_agent_id``,
  ``client_agent_type``, que pone un hook) y rechaza el del mismo contexto que implementó. Ya no decide
  la fusión.

El hook merge-guard aplica la misma regla en ``lib/human-acceptance.mjs`` (una prueba compara las dos).
"""

from __future__ import annotations

import re
from typing import Any

VERDICTS: tuple[str, ...] = ("accepted", "returned")
REASON_MIN = 10
REASON_MAX = 500
#: Lo que se guarda de cada UC en la lista de veredictos (FreeForm) y lo que enseña get_uc.
MAX_VERDICTS = 20
SHOWN_VERDICTS = 5

_ID_RE = re.compile(r"^[A-Za-z0-9_.:@/-]{1,128}$")
AGGRESSIVE = "agresivo"


class ReviewError(ValueError):
    """Un veredicto que no se puede registrar; ``code`` es el del envelope."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def client_identity(session_id: Any = "", agent_id: Any = "", agent_type: Any = "") -> dict[str, str]:
    """La identidad del contexto que llama, solo con los campos válidos (identificadores cortos)."""
    out: dict[str, str] = {}
    for key, value in (("session_id", session_id), ("agent_id", agent_id), ("agent_type", agent_type)):
        if isinstance(value, str) and _ID_RE.match(value.strip()):
            out[key] = value.strip()
    return out


def implementer_record(developer_id: str, identity: dict[str, str], at: str) -> dict[str, Any]:
    """Quién arrancó la UC: developer, sesión, agente y cuándo (va en el ``meta`` de la UC)."""
    return {"developer_id": developer_id or None, **identity, "at": at}


def same_context(implementer: dict[str, Any] | None, identity: dict[str, str]) -> bool:
    """True si el que revisa es el mismo contexto que implementó (misma sesión y mismo agente)."""
    if not implementer or not identity.get("session_id") or not implementer.get("session_id"):
        return False
    return (
        implementer.get("session_id") == identity.get("session_id")
        and (implementer.get("agent_id") or "") == (identity.get("agent_id") or "")
    )


def is_independent(implementer: dict[str, Any] | None, identity: dict[str, str]) -> bool:
    """True si el contexto que revisa no es el que implementó.

    Sin identidad (un cliente sin el hook) nunca es independiente. Sin implementador conocido (una UC
    empezada antes de la 6.42.0 o sin el hook) solo un subagente (``agent_id``) cuenta: quien
    implementa suele ser la sesión principal.
    """
    if not identity.get("session_id"):
        return False
    if not implementer or not implementer.get("session_id"):
        return bool(identity.get("agent_id"))
    return not same_context(implementer, identity)


def validate_verdict(verdict: Any, reason: Any) -> tuple[str, str | None]:
    """(veredicto, motivo) válidos, o ReviewError. Devolver una UC exige un motivo de 10 a 500 caracteres."""
    if verdict not in VERDICTS:
        raise ReviewError("INVALID_VERDICT", f"verdict must be one of: {', '.join(VERDICTS)}")
    text = " ".join(str(reason).split()) if isinstance(reason, str) else ""
    if verdict == "returned" and not (REASON_MIN <= len(text) <= REASON_MAX):
        raise ReviewError(
            "INVALID_REASON",
            f"returning a UC needs a reason of {REASON_MIN} to {REASON_MAX} characters: what to fix",
        )
    if text and len(text) > REASON_MAX:
        raise ReviewError("INVALID_REASON", f"reason is longer than {REASON_MAX} characters")
    return verdict, (text or None)


#: Estados de trabajo: volver a uno de ellos desde revisión o hecha caduca los veredictos.
REVIEWED_STATES: frozenset[str] = frozenset({"review", "done"})


def voids_review(old_state: str | None, new_state: str | None) -> bool:
    """True si pasar de ``old_state`` a ``new_state`` caduca los veredictos y la aceptación humana.

    La misma regla que el trigger de la migración 0037 (y que la aceptación humana de 0036): volver a
    trabajo desde revisión o hecha, o reabrir una UC hecha. Pasar de revisión a hecha no caduca nada.
    """
    if old_state == new_state:
        return False
    return (old_state in REVIEWED_STATES and new_state not in REVIEWED_STATES) or (
        old_state == "done" and new_state == "review"
    )


def void_verdicts(verdicts: list[dict[str, Any]], at: str) -> list[dict[str, Any]]:
    """Los veredictos con ``voided_at`` puesto en los que estaban vigentes (FreeForm y el meta)."""
    return [
        {**v, "voided_at": at} if isinstance(v, dict) and not v.get("voided_at") else v
        for v in verdicts or []
    ]


def _counts(verdict: Any, human: bool) -> bool:
    """Si un veredicto cuenta: de una persona, vigente y, si es «aceptada», con su aceptación en pie."""
    if not isinstance(verdict, dict) or verdict.get("by_kind") != "person":
        return False
    if verdict.get("verdict") not in VERDICTS or verdict.get("voided_at"):
        return False
    return human or verdict.get("verdict") != "accepted"


def _latest(verdicts: list[dict[str, Any]], human: bool = False) -> dict[str, Any] | None:
    valid = [v for v in verdicts or [] if _counts(v, human)]
    return max(valid, key=lambda v: str(v.get("at") or "")) if valid else None


def human_acceptance_result(
    *,
    human_acceptance: dict[str, Any] | None,
    verdicts: list[dict[str, Any]],
    level: str = "",
    backend_type: str = "",
) -> dict[str, Any]:
    """Si la aceptación de una persona deja fusionar la UC (UC-14903).

    Devuelve ``{"ok", "reason_code"?, "reason"?}``. ``reason_code``: ``returned`` (una persona la
    devolvió después de aceptarla) o ``no_person_acceptance`` (fuera del autopilot «agresivo», en
    native, hace falta una persona). Los veredictos de un agente no cuentan.
    """
    latest = _latest(verdicts, bool(human_acceptance))
    if latest is not None and latest.get("verdict") == "returned":
        why = latest.get("reason") or "sin motivo"
        return {"ok": False, "reason_code": "returned", "reason": f"Una persona devolvió la UC: {why}."}
    if human_acceptance or level == AGGRESSIVE or backend_type == "freeform":
        return {"ok": True}
    return {
        "ok": False,
        "reason_code": "no_person_acceptance",
        "reason": "Falta que una persona acepte la UC en el panel (fuera del autopilot «agresivo»).",
    }


HUMAN_HOW_TO = (
    "Una persona revisa la UC en revisión y la acepta desde el panel («Aceptar UC»). En autopilot "
    "«agresivo» no hace falta."
)
