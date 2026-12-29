"""Por qué espera una sesión a la persona (US-177 · UC-17703).

La lista de motivos es la misma en tres sitios: aquí, en el CHECK de ``session_heartbeats.waiting_reason``
(migración 0047) y en ``.claude/hooks/lib/parada.mjs``. ``tests/test_uc_17703_espera.py`` comprueba que coinciden.
"""

from __future__ import annotations

#: Cada motivo, con el valor de ``waiting`` que le toca. Los seis primeros los dice la sesión al pararse; los otros
#: tres los pone el hook: una pregunta con opciones, un permiso y una parada sin motivo.
WAITING_REASONS: dict[str, str] = {
    "criteria_approval": "decision",
    "uc_acceptance": "decision",
    "product_decision": "decision",
    "irreversible": "decision",
    "person_only": "decision",
    "blocked": "decision",
    "question": "decision",
    "permission": "permission",
    "no_reason": "decision",
}

#: Lo que lee la persona, cuando se sabe la UC y cuando no.
_TEXTS: dict[str, tuple[str, str]] = {
    "criteria_approval": ("Espera que apruebes los criterios de {uc}", "Espera que apruebes los criterios"),
    "uc_acceptance": ("Espera que aceptes {uc}", "Espera que aceptes una UC"),
    "product_decision": ("Espera tu decisión en {uc}", "Espera tu decisión"),
    "irreversible": ("Espera tu visto bueno en {uc}", "Espera tu visto bueno"),
    "person_only": ("Espera algo que solo puedes hacer tú en {uc}", "Espera algo que solo puedes hacer tú"),
    "blocked": ("Bloqueada en {uc}", "Bloqueada"),
    "question": ("Espera tu respuesta en {uc}", "Espera tu respuesta"),
    "permission": ("Espera tu permiso en {uc}", "Espera tu permiso"),
    "no_reason": ("Parada sin motivo en {uc}", "Parada sin motivo"),
}

#: Lo que cabe en ``session_heartbeats.waiting_detail``.
DETAIL_MAX = 200


def waiting_text(reason: str, uc_id: str | None) -> str:
    """«Espera que aceptes UC-4701». Un motivo que no conoce se lee como una pregunta."""
    with_uc, without_uc = _TEXTS.get(reason, _TEXTS["question"])
    return with_uc.format(uc=uc_id) if uc_id else without_uc


def clean_detail(text: str) -> tuple[str | None, str | None]:
    """La frase como se guarda, en una línea y recortada; o ``None`` y por qué no se puede guardar."""
    # Lo que no se ve se quita antes de buscar credenciales: partiría la palabra que las delata.
    visible = "".join(c for c in text if c.isprintable() or c.isspace())
    line = " ".join(visible.split())
    from ..tools._mutation_helpers import detect_ac_exposure

    if any("credential" in tag for tag in detect_ac_exposure(line)):
        return None, "menciona una credencial"
    return line[:DETAIL_MAX].rstrip() or None, None
