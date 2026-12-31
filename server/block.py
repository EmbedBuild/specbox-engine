"""Un solo sí para un bloque de casos de uso: las reglas, sin base ni red (US-178 · UC-17801).

El sí de una persona a un bloque aprueba los criterios de todos sus casos y dice qué puede hacer la sesión sin volver a
preguntar. Aquí está lo que se puede pedir, qué bloque vale y cuándo un caso sigue aprobado:

- ``none``: el bloque no tiene ningún sí;
- ``approved``: el caso está en el último sí y sus criterios son los de entonces;
- ``changed``: está, pero después se cambió, se añadió o se retiró un criterio;
- ``added``: el bloque está aprobado y este caso no estaba en su sí.

La página (``packages/specbox-cli/lib/bloque-datos.mjs``) y el hook agent-identity (``lib/espera-panel.mjs``) llevan las
mismas listas: una prueba compara las tres.
"""

from __future__ import annotations

import re
from typing import Any

from .tools._mutation_helpers import is_valid_uc_id

#: Lo que puede cubrir un sí, en el orden en que se guarda y se enseña.
COVERS = ("push_branches", "open_prs", "merge_prs", "deploy_test", "reset_test_data")
#: Lo que no cubre nunca: se pregunta cada vez.
NEVER_COVERED = ("spend_money", "deploy_production", "delete_real_data", "personal_data_access", "contact_third_parties")
#: Desde dónde se abre una sesión que tiene a una persona delante.
CHAT_ENTRYPOINTS = ("cli", "claude-vscode", "orca", "claude-desktop")

MAX_CASES = 50
#: Cuántas UC admite una consulta de ``get_block``, además de las del sí y las de la épica.
MAX_UC_IDS = 200
DEFAULT_WEEK_LIMIT = 90

_BLOCK_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}")
_FINGERPRINT = re.compile(r"[0-9a-f]{32}")
_BLOCK_KEYS = {"id", "cases", "covers", "week_limit", "page"}
_CASE_KEYS = {"uc_id", "fingerprint", "depends_on"}


class BlockError(ValueError):
    """Un bloque que no vale: ``code`` es el de la respuesta y ``extra``, lo que lleva además."""

    def __init__(self, code: str, message: str, **extra: Any) -> None:
        super().__init__(message)
        self.code = code
        self.extra = extra


def _invalid(message: str) -> BlockError:
    return BlockError("INVALID_BLOCK", message)


def is_block_id(value: Any) -> bool:
    """El id de un bloque o de una épica: letras, cifras, puntos y guiones, 64 como mucho."""
    return isinstance(value, str) and bool(_BLOCK_ID.fullmatch(value))


def is_uc_list(value: Any) -> bool:
    """Una lista de ids de UC bien escritos. Vacía también vale."""
    return isinstance(value, list) and all(isinstance(uc, str) and is_valid_uc_id(uc) for uc in value)


def _read_case(raw: Any, before: set[str], all_ids: set[str]) -> dict[str, Any]:
    if not isinstance(raw, dict) or set(raw) != _CASE_KEYS:
        raise _invalid("cases: each one has exactly uc_id, fingerprint and depends_on")
    uc_id, depends_on = raw["uc_id"], raw["depends_on"]
    if not is_uc_list([uc_id]) or uc_id in before:
        raise _invalid("cases: uc_id is a UC id, like UC-1234, and is not repeated")
    if not isinstance(raw["fingerprint"], str) or not _FINGERPRINT.fullmatch(raw["fingerprint"]):
        raise _invalid(f"{uc_id}: fingerprint is 32 lowercase hex characters")
    if not is_uc_list(depends_on) or len(set(depends_on)) != len(depends_on):
        raise _invalid(f"{uc_id}: depends_on is a list of UC ids, none repeated")
    # Cada una detrás de las suyas: así no puede haber un círculo.
    if any(uc in all_ids and uc not in before for uc in depends_on):
        raise _invalid(f"{uc_id}: what it depends on goes before it in cases")
    return {"uc_id": uc_id, "fingerprint": raw["fingerprint"], "depends_on": list(depends_on)}


def _read_covers(raw: Any) -> list[str]:
    if not isinstance(raw, list) or not raw or not all(isinstance(p, str) for p in raw) or len(set(raw)) != len(raw):
        raise _invalid("covers: a list of permissions, not empty and none repeated")
    outside = [p for p in raw if p not in COVERS]
    if outside:
        raise BlockError("SCOPE_NOT_ALLOWED",
                         f"A yes for a block only covers {', '.join(COVERS)}. Anything else is asked each time.",
                         not_allowed=outside)
    return [p for p in COVERS if p in raw]


def read_block(raw: Any) -> dict[str, Any]:
    """El ``block`` que llega, comprobado: ``{id, cases, covers, week_limit, page}``. :class:`BlockError` si no vale.

    ``page`` es la huella de lo que la página enseña y el tablero no guarda: las decisiones, los casos límite, qué se hace.
    """
    if not isinstance(raw, dict) or not set(raw) <= _BLOCK_KEYS:
        raise _invalid("block: an object with id, cases, covers, week_limit and page, as the page of the block gives it")
    if not is_block_id(raw.get("id")):
        raise _invalid("id: 1 to 64 letters, digits, dots, dashes or underscores")
    cases = raw.get("cases")
    if not isinstance(cases, list) or not cases:
        raise _invalid("cases: a list with at least one UC")
    if len(cases) > MAX_CASES:
        raise BlockError("BLOCK_TOO_BIG", f"At most {MAX_CASES} UCs per block; split it.", max=MAX_CASES)
    all_ids = {c["uc_id"] for c in cases if isinstance(c, dict) and isinstance(c.get("uc_id"), str)}
    read: list[dict[str, Any]] = []
    for case in cases:
        read.append(_read_case(case, {c["uc_id"] for c in read}, all_ids))
    week_limit = raw.get("week_limit", DEFAULT_WEEK_LIMIT)
    if type(week_limit) is not int or not 1 <= week_limit <= 100:  # un bool también es un int
        raise _invalid("week_limit: a whole number from 1 to 100")
    if not isinstance(raw.get("page"), str) or not _FINGERPRINT.fullmatch(raw["page"]):
        raise _invalid("page: 32 lowercase hex characters, the ones in the page of the block")
    return {"id": raw["id"], "cases": read, "covers": _read_covers(raw.get("covers")), "week_limit": week_limit,
            "page": raw["page"]}


def same_block(last: dict[str, Any] | None, block: dict[str, Any]) -> bool:
    """Si el último sí es a esto mismo: la misma página, los casos en su orden, con su huella y sus dependencias, y lo que cubre."""
    return last is not None and all(last[key] == block[key] for key in ("cases", "covers", "week_limit", "page"))


def criteria_changes(approved: list[dict[str, str]], now: list[dict[str, str]]) -> dict[str, list[str]]:
    """Qué criterios cambiaron desde el sí, por id, comparando dos ``criteria_snapshot``."""
    before = {c["id"]: c["text"] for c in approved}
    current = {c["id"]: c["text"] for c in now}
    return {
        "changed": [i for i in current if i in before and before[i] != current[i]],
        "added": [i for i in current if i not in before],
        "retired": [i for i in before if i not in current],
    }


def case_state(approval: dict[str, Any] | None, uc_id: str, fingerprint: str) -> str:
    """``none``, ``approved``, ``changed`` o ``added`` (ver el docstring del módulo)."""
    if approval is None:
        return "none"
    agreed = next((c["fingerprint"] for c in approval["cases"] if c["uc_id"] == uc_id), None)
    if agreed is None:
        return "added"
    return "approved" if agreed == fingerprint else "changed"


def id_number(item_id: str | None) -> tuple[int, str]:
    """Para ordenar por número: US-2 va antes que US-10. Lo que no tiene número, al final."""
    digits = re.search(r"\d+", item_id or "")
    return (int(digits.group()) if digits else 10**9, item_id or "")
