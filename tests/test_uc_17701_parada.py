"""UC-17701 (US-177) — lo que hace el servidor para que una sesión solo se pare con un motivo.

La medida ``stop_reason`` y su modo de partida, los eventos que se apuntan (la UC y la clave del motivo, nunca la frase),
la siguiente UC de una historia (``find_next_uc`` con ``us``) y la cola de decisiones con la medida en «block». Lo que hace
la sesión al pararse, en tests/hooks/uc-17701-parada.test.mjs. El contrato está en
.quality/evidence/UC-17701/acceptance/contract.json.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from server.app_docs.autopilot import evaluate_decision
from server.backends.freeform_backend import FreeformBackend
from server.coordination import enforcement as pol
from server.coordination.waiting import WAITING_REASONS
from server.tools.enforcement import record_enforcement_event
from server.tools.spec_driven import find_next_uc


class _Ctx:
    """Una sesión FreeForm: el tablero viaja en ``items_content``."""

    def __init__(self) -> None:
        self._s = {"spec_backend_config": {"backend_type": "freeform", "root_path": "/uc17701/nunca"}}

    async def get_state(self, key):
        return self._s.get(key)

    async def set_state(self, key, value):
        self._s[key] = value


# ── AC-07: la medida y lo que se apunta ──────────────────────────────


@pytest.mark.parametrize("raw", [None, pol.new_policy()], ids=["de antes", "nuevo"])
def test_ac_07_un_proyecto_que_no_ha_elegido_modo_esta_en_warn(raw):
    # contract: AC-07.post4
    medida = pol.effective_policy(raw, backend_type="native")["measures"]["stop_reason"]
    assert (medida["mode"], medida["source"], medida["active"]) == ("warn", "default", True)


async def test_ac_07_el_evento_lleva_la_uc_y_la_clave_del_motivo():
    # contract: AC-07.post2, AC-07.post3
    casos = [*((motivo, "warned") for motivo in WAITING_REASONS), ("no_reason", "blocked"), ("blocked", "passed")]
    for motivo, outcome in casos:
        r = await record_enforcement_event(
            None, "stop_reason", "UC-4701", outcome, policy_content="", actor="Ana", details={"reason": motivo}
        )
        assert r["success"] is True, (motivo, r)
        linea = json.loads(r["event_line"])
        assert (linea["measure"], linea["uc_id"], linea["outcome"], linea["reason"]) == ("stop_reason", "UC-4701", outcome, motivo)


@pytest.mark.parametrize("texto", ["dos arreglos sin resultado", "", "UC_ACCEPTANCE", "no_reason ", None, ["no_reason"]])
async def test_ac_07_la_frase_no_se_apunta(texto):
    # contract: AC-07.post2, AC-07.post3
    r = await record_enforcement_event(
        None, "stop_reason", "UC-4701", "warned", policy_content="", actor="Ana", details={"reason": texto}
    )
    assert (r["success"], r["code"]) == (False, "INVALID_DETAILS")
    assert "arreglos" not in r["error"]


# ── AC-02: la siguiente UC de una historia ───────────────────────────


def _us(us_id: str) -> dict:
    return {"id": us_id.lower(), "name": f"{us_id}: Historia", "state": "user_stories", "parent_id": None, "labels": ["US"],
            "priority": "none", "meta": {"us_id": us_id, "tipo": "US"}}


def _uc(uc_id: str, us_id: str, state: str = "backlog", satellite: str = "web") -> dict:
    return {"id": uc_id.lower(), "name": f"{uc_id}: Caso", "state": state, "parent_id": us_id.lower(), "labels": ["UC"],
            "priority": "none", "meta": {"uc_id": uc_id, "us_id": us_id, "tipo": "UC", "satellite": satellite}}


async def _tablero(**estados: str) -> str:
    """US-47 (épica EP-01) con tres UC y US-99, que tiene más pendientes: la que elige una búsqueda sin historia."""
    items = [
        _us("US-99"), *(_uc(f"UC-990{n}", "US-99") for n in range(1, 5)),
        # A propósito fuera de orden: la siguiente es la primera de la historia, no la primera del tablero.
        _us("US-47"), _uc("UC-4710", "US-47"), _uc("UC-4701", "US-47", satellite="api"), _uc("UC-4702", "US-47"),
        _us("US-48"), _uc("UC-4801", "US-48", "done"),
    ]
    for item in items:
        item["state"] = estados.get(item["meta"].get("uc_id", "").replace("-", ""), item["state"])
    tablero = FreeformBackend(items_content=json.dumps(items))
    await tablero.create_epic("ff", name="Avisos")
    await tablero.set_us_epic("ff", "us-47", "EP-01")
    return tablero.get_items_content()


async def _siguiente(contenido: str, **filtros):
    r = await find_next_uc(board_id="ff", ctx=_Ctx(), items_content=contenido, **filtros)
    return r.get("uc_id") or r["code"] if isinstance(r, dict) else r


async def test_ac_02_la_siguiente_de_una_historia_es_suya_y_va_en_su_orden():
    # contract: AC-02.pre1, AC-02.post3
    contenido = await _tablero()
    assert await _siguiente(contenido) == "UC-9901"
    assert await _siguiente(contenido, us="US-47") == "UC-4701"
    assert await _siguiente(await _tablero(UC4701="done"), us="US-47") == "UC-4702"
    assert await _siguiente(await _tablero(UC4701="done", UC4702="review"), us="US-47") == "UC-4710"
    # Y se junta con los otros filtros.
    assert await _siguiente(contenido, us="US-47", satellite="web") == "UC-4702"
    assert await _siguiente(contenido, us="US-47", epic="EP-01") == "UC-4701"
    assert await _siguiente(contenido, us="US-99", epic="EP-01") is None


async def test_ac_02_ninguna_si_no_quedan_y_un_error_si_la_historia_no_existe():
    # contract: AC-02.pre1, AC-02.post3
    contenido = await _tablero()
    assert await _siguiente(contenido, us="US-48") is None
    assert await _siguiente(contenido, us="US-404") == "US_NOT_FOUND"


# ── AC-01: con la medida en «block», la cola cuenta como encendida ───


def _proyecto(raiz: Path, modo: str | None, **autopilot) -> str:
    (raiz / ".claude").mkdir()
    (raiz / ".claude" / "settings.local.json").write_text(
        json.dumps({"specbox": {"autopilot": {"level": "agresivo", **autopilot}}}), encoding="utf-8"
    )
    if modo:
        (raiz / ".quality").mkdir()
        politica = {"origin": "existing", "measures": {"stop_reason": {"mode": modo, "source": "set"}}}
        (raiz / ".quality" / "enforcement_policy.json").write_text(
            json.dumps({"project_id": "Acme/tienda", "fetched_at": 0, "policy": politica}), encoding="utf-8"
        )
    return str(raiz)


@pytest.mark.parametrize(("modo", "accion"), [("block", "queue"), ("warn", "ask"), ("off", "ask"), (None, "ask")])
def test_ac_01_la_cola_se_enciende_sola_solo_en_block(tmp_path, modo, accion):
    # contract: AC-01.pre1, AC-01.post3
    contexto = {"projectPath": _proyecto(tmp_path, modo), "defaultOption": "a"}
    assert evaluate_decision("stitch_config_decision", contexto)["action"] == accion
    # Sin una opción por defecto, o si es irreversible, se sigue preguntando.
    assert evaluate_decision("stitch_config_decision", {"projectPath": str(tmp_path)})["action"] == "ask"
    assert evaluate_decision("destructive_action", contexto)["action"] == "ask"


def test_ac_01_la_cola_que_encendio_el_proyecto_no_depende_de_la_medida(tmp_path):
    # contract: AC-01.post3
    contexto = {"projectPath": _proyecto(tmp_path, "off", queue_enabled=True), "defaultOption": "a"}
    assert evaluate_decision("stitch_config_decision", contexto)["action"] == "queue"
