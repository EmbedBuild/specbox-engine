"""Los veredictos de revisión y la aceptación de una persona antes de fusionar.

UC-12402 (US-124) puso un evaluador aislado que daba el visto bueno en «agresivo»; UC-14903 (EP-23,
6.53.0) lo retiró. Lo que queda:

- **La regla** (``human_acceptance_result``, y el hook merge-guard con ``lib/human-acceptance.mjs``:
  aquí la paridad): fuera de «agresivo», en native, hace falta que una persona acepte en el panel; en
  «agresivo» y en FreeForm no se pide nada más; los veredictos de un agente no cuentan.
- **Los veredictos** (``record_review_verdict``) se siguen guardando para los clientes anteriores:
  quién lo dio, el rechazo del mismo contexto que implementó (``SAME_AGENT_VERDICT``) y su caducidad al
  volver a trabajo (0037). Ya no deciden la fusión.

FreeForm por contenido (el MCP remoto) aquí; native contra Postgres al final (SKIP sin base).
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from server.coordination import enforcement as pol
from server.review import (
    AGGRESSIVE,
    client_identity,
    human_acceptance_result,
    is_independent,
    same_context,
    void_verdicts,
    voids_review,
)
from server.tools.review import record_review_verdict
from server.tools.spec_driven import get_uc, move_uc, start_uc
from tests.test_spec_gate_start_uc import CTX, US, _cleanup, _native_board, pg

ROOT = Path(__file__).resolve().parent.parent
UC = {"id": "uc701", "name": "UC-701: Cobrar", "description": "Cobrar con tarjeta", "state": "backlog",
      "labels": ["UC"], "parent_id": "us7", "meta": {"uc_id": "UC-701", "us_id": "US-07"}}
AC = {"id": "ac1", "name": "[AC-01] El cobro queda registrado con su recibo", "state": "backlog", "labels": ["AC"],
      "parent_id": "uc701", "meta": {"ac_id": "AC-01"}}
MAIN = {"client_session_id": "sess-1"}
EVALUATOR = {"client_session_id": "sess-1", "client_agent_id": "agent-9", "client_agent_type": "general-purpose"}

AGENT_OK = {"verdict": "accepted", "by_kind": "agent", "independent": True, "at": "2026-11-19T10:00:00Z"}
AGENT_BACK = {"verdict": "returned", "by_kind": "agent", "reason": "falta el caso vacío", "independent": True,
              "at": "2026-11-19T11:00:00Z"}
PERSON_OK = {"verdict": "accepted", "by_kind": "person", "independent": True, "at": "2026-11-19T12:00:00Z"}
PERSON_BACK = {"verdict": "returned", "by_kind": "person", "reason": "el total no cuadra", "independent": True,
               "at": "2026-11-19T13:00:00Z"}


# ── La regla ────────────────────────────────────────────────────────


def test_identity_and_independence():
    implementer = {"developer_id": "ana", **client_identity("sess-1"), "at": "x"}
    assert same_context(implementer, client_identity("sess-1"))
    assert not same_context(implementer, client_identity("sess-1", "agent-9"))
    assert is_independent(implementer, client_identity("sess-1", "agent-9"))
    assert is_independent(implementer, client_identity("sess-2"))
    assert not is_independent(implementer, client_identity())  # sin el hook no cuenta
    assert is_independent(None, client_identity("sess-1", "agent-9"))  # implementador desconocido: subagente
    assert not is_independent(None, client_identity("sess-1"))
    assert client_identity("a b", "x" * 200, "Explore") == {"agent_type": "Explore"}


def test_what_lets_a_uc_merge_is_a_persons_acceptance():
    """UC-14903: una persona basta en cualquier nivel; en «agresivo» y FreeForm no se pide nada más."""
    rule = human_acceptance_result
    assert rule(human_acceptance={"by": "Ana"}, verdicts=[], level="equilibrado")["ok"]
    assert rule(human_acceptance=None, verdicts=[], level=AGGRESSIVE)["ok"]
    assert rule(human_acceptance=None, verdicts=[], level="", backend_type="freeform")["ok"]
    # Fuera de «agresivo», en native, el «aceptada» de un evaluador ya no basta.
    assert rule(human_acceptance=None, verdicts=[AGENT_OK], level="equilibrado") == {
        "ok": False,
        "reason_code": "no_person_acceptance",
        "reason": "Falta que una persona acepte la UC en el panel (fuera del autopilot «agresivo»).",
    }
    # Y su «devuelta» ya no detiene nada: los veredictos de un agente no cuentan.
    assert rule(human_acceptance=None, verdicts=[AGENT_BACK], level=AGGRESSIVE)["ok"]
    assert rule(human_acceptance={"by": "Ana"}, verdicts=[AGENT_OK, AGENT_BACK], level="")["ok"]
    # Un veredicto sin by_kind (anterior a UC-12404) es de un agente: tampoco cuenta.
    assert rule(human_acceptance=None, verdicts=[{**AGENT_BACK, "by_kind": None}], level=AGGRESSIVE)["ok"]


def test_a_person_who_returns_the_uc_stops_it_at_any_level():
    for level in ("", "equilibrado", AGGRESSIVE):
        assert human_acceptance_result(human_acceptance=None, verdicts=[PERSON_BACK], level=level) == {
            "ok": False, "reason_code": "returned", "reason": "Una persona devolvió la UC: el total no cuadra.",
        }
    # Una persona que acepta después de devolver manda; sin su aceptación, vuelve a mandar la devolución.
    later_ok = {**PERSON_OK, "at": "2026-11-19T14:00:00Z"}
    assert human_acceptance_result(human_acceptance={"by": "Ana"}, verdicts=[PERSON_BACK, later_ok])["ok"]
    assert human_acceptance_result(human_acceptance=None, verdicts=[PERSON_BACK, later_ok],
                                   level=AGGRESSIVE)["reason_code"] == "returned"


def test_verdicts_expire_when_the_uc_goes_back_to_work():
    """0037: lo revisado tiene que ser el trabajo que se fusiona; un veredicto caducado no cuenta."""
    assert voids_review("review", "in_progress") and voids_review("done", "backlog")
    assert voids_review("done", "review") and voids_review("review", "user_stories")
    assert not voids_review("review", "done") and not voids_review("in_progress", "review")
    assert not voids_review("review", "review") and not voids_review(None, "in_progress")
    [voided] = void_verdicts([PERSON_BACK], "2026-11-19T15:00:00Z")
    assert voided["voided_at"] == "2026-11-19T15:00:00Z" and "voided_at" not in PERSON_BACK
    assert void_verdicts([voided], "otra")[0]["voided_at"] == "2026-11-19T15:00:00Z"  # no se reescribe
    assert human_acceptance_result(human_acceptance=None, verdicts=[voided], level=AGGRESSIVE)["ok"]
    assert human_acceptance_result(human_acceptance={"by": "Ana"}, verdicts=[voided], level="")["ok"]


@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
def test_merge_guard_applies_the_same_rule():
    voided = {**PERSON_BACK, "voided_at": "2026-11-19T15:00:00Z"}
    cases = [
        {"human_acceptance": None, "verdicts": [AGENT_OK], "level": AGGRESSIVE, "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [AGENT_OK], "level": "equilibrado", "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [AGENT_OK], "level": "", "backend_type": "freeform"},
        {"human_acceptance": {"by": "Ana"}, "verdicts": [], "level": "", "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [AGENT_OK, AGENT_BACK], "level": AGGRESSIVE, "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [], "level": "conservador", "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [PERSON_BACK], "level": AGGRESSIVE, "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [voided], "level": AGGRESSIVE, "backend_type": "native"},
        {"human_acceptance": {"by": "Ana"}, "verdicts": [PERSON_BACK, {**PERSON_OK, "at": "2026-11-19T14:00:00Z"}],
         "level": "", "backend_type": "native"},
        {"human_acceptance": None, "verdicts": [PERSON_BACK, {**PERSON_OK, "at": "2026-11-19T14:00:00Z"}],
         "level": AGGRESSIVE, "backend_type": "native"},
    ]
    lib = ROOT / ".claude" / "hooks" / "lib" / "human-acceptance.mjs"
    js_cases = [{"humanAcceptance": c["human_acceptance"], "verdicts": c["verdicts"], "level": c["level"],
                 "backendType": c["backend_type"]} for c in cases]
    code = (f"import('{lib}').then(m => process.stdout.write(JSON.stringify("
            f"{json.dumps(js_cases)}.map(c => m.humanAcceptance(c)))))")
    js = json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout)
    for case, got in zip(cases, js):
        assert got == human_acceptance_result(**case)


def test_human_acceptance_is_active_and_measurable():
    assert pol.MEASURES["human_acceptance"].since == "6.53.0"
    assert "human_acceptance" not in pol.NOT_MEASURABLE
    review = {"uc_id": "UC-1", "state": "review", "human_accepted": False, "review_verdicts": [AGENT_OK]}
    assert "persona" in pol.IMPACT_EVALUATORS["human_acceptance"](review)
    assert pol.IMPACT_EVALUATORS["human_acceptance"]({**review, "human_accepted": True}) is None
    assert pol.IMPACT_EVALUATORS["human_acceptance"]({**review, "state": "in_progress"}) is None


# ── FreeForm por contenido ──────────────────────────────────────────


async def _in_review(identity: dict) -> str:
    started = await start_uc("ff", "UC-701", CTX, items_content=json.dumps([US, UC, AC]), **identity)
    moved = await move_uc("ff", "UC-701", "review", CTX, items_content=started["items_content"])
    return moved["items_content"]


async def test_the_implementer_is_kept_and_the_same_context_is_rejected():
    board = await _in_review(MAIN)
    detail = await get_uc("ff", "UC-701", CTX, items_content=board)
    assert detail["implementer"]["session_id"] == "sess-1" and "agent_id" not in detail["implementer"]
    same = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=board, **MAIN)
    assert same["code"] == "SAME_AGENT_VERDICT"


async def test_an_older_clients_evaluator_is_still_recorded_with_its_identity():
    """Compatibilidad (UC-14903): un cliente anterior a la 6.53.0 sigue llamando a record_review_verdict."""
    board = await _in_review(MAIN)
    out = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=board, **EVALUATOR)
    assert out["success"] and out["independent"] is True
    assert "no longer decides the merge" in out["note"]
    assert out["by"] == {"kind": "agent", "developer_id": None, "session_id": "sess-1", "agent_id": "agent-9",
                         "agent_type": "general-purpose"}
    detail = await get_uc("ff", "UC-701", CTX, items_content=out["items_content"])
    [verdict] = detail["review_verdicts"]
    assert verdict["verdict"] == "accepted" and verdict["agent_id"] == "agent-9" and verdict["independent"]


async def test_a_verdict_without_the_hook_is_kept_but_not_independent():
    board = await _in_review(MAIN)
    out = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=board)
    assert out["success"] and out["independent"] is False and "note" in out


async def test_freeform_back_to_work_expires_the_verdicts():
    board = await _in_review(MAIN)
    out = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=board, **EVALUATOR)
    back = await move_uc("ff", "UC-701", "in_progress", CTX, items_content=out["items_content"])
    again = await move_uc("ff", "UC-701", "review", CTX, items_content=back["items_content"])
    detail = await get_uc("ff", "UC-701", CTX, items_content=again["items_content"])
    [verdict] = detail["review_verdicts"]
    assert verdict["voided_at"]
    # De revisión a hecha no caduca nada.
    fresh = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=again["items_content"],
                                        **EVALUATOR)
    done = await move_uc("ff", "UC-701", "done", CTX, items_content=fresh["items_content"])
    kept = await get_uc("ff", "UC-701", CTX, items_content=done["items_content"])
    assert not kept["review_verdicts"][-1].get("voided_at")


async def test_returning_needs_a_reason_and_the_uc_must_be_in_review():
    board = await _in_review(MAIN)
    no_reason = await record_review_verdict("ff", "UC-701", "returned", CTX, items_content=board, **EVALUATOR)
    assert no_reason["code"] == "INVALID_REASON"
    secret = await record_review_verdict("ff", "UC-701", "returned", CTX, reason="usa la password: hunter2 en prod",
                                         items_content=board, **EVALUATOR)
    assert secret["code"] == "SENSITIVE_DATA"
    bad = await record_review_verdict("ff", "UC-701", "maybe", CTX, items_content=board, **EVALUATOR)
    assert bad["code"] == "INVALID_VERDICT"
    backlog = await record_review_verdict("ff", "UC-701", "accepted", CTX, items_content=json.dumps([US, UC, AC]),
                                          **EVALUATOR)
    assert backlog["code"] == "UC_NOT_IN_REVIEW"


# ── Native ──────────────────────────────────────────────────────────


@pg
async def test_native_verdicts_the_implementer_and_the_acceptance_in_review(monkeypatch, tmp_path):
    """Native: tabla 0036, implementador, rechazo del mismo contexto y aceptación humana en revisión.

    Desde UC-14903 el «aceptada» de un evaluador no quita la UC del informe: solo una persona lo hace.
    """
    pool, pid, dev, token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": ["El cobro queda registrado"]})
    try:
        assert (await start_uc(board_id=pid, uc_id="UC-01", ctx=ctx, **MAIN))["status"] == "in_progress"
        async with pool.acquire() as conn:
            implementer = json.loads(await conn.fetchval(
                "SELECT meta->'implementer' FROM use_cases WHERE project_id = $1 AND id = 'UC-01'", pid))
        assert implementer["developer_id"] == dev and implementer["session_id"] == "sess-1"
        await move_uc(board_id=pid, uc_id="UC-01", target="review", ctx=ctx)

        same = await record_review_verdict(pid, "UC-01", "accepted", ctx, **MAIN)
        assert same["code"] == "SAME_AGENT_VERDICT"
        ok = await record_review_verdict(pid, "UC-01", "accepted", ctx, **EVALUATOR)
        assert ok["success"] and ok["independent"] and ok["by"]["developer_id"] == dev
        detail = await get_uc(pid, "UC-01", ctx)
        assert detail["review_verdicts"][-1]["agent_id"] == "agent-9"

        report = await pol_report(pid, token)
        assert any(u["uc_id"] == "UC-01" for u in report["measures"]["human_acceptance"]["ucs"])

        # Una persona acepta en revisión (lo escribe el panel); vale al pasar a hecha y se anula al
        # volver a trabajo.
        async with pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO uc_acceptances (project_id, uc_id, accepted_by_developer_id) VALUES ($1, 'UC-01', $2)",
                pid, dev)
        report = await pol_report(pid, token)
        assert all(u["uc_id"] != "UC-01" for u in report["measures"]["human_acceptance"]["ucs"])
        async with pool.acquire() as conn:
            await conn.execute("UPDATE use_cases SET state = 'done' WHERE project_id = $1 AND id = 'UC-01'", pid)
            kept = await conn.fetchval("SELECT count(*) FROM uc_acceptances WHERE project_id = $1", pid)
            live = await conn.fetchval(
                "SELECT count(*) FROM uc_review_verdicts WHERE project_id = $1 AND voided_at IS NULL", pid)
            await conn.execute("UPDATE use_cases SET state = 'in_progress' WHERE project_id = $1 AND id = 'UC-01'", pid)
            voided = await conn.fetchval("SELECT count(*) FROM uc_acceptances WHERE project_id = $1", pid)
            still_live = await conn.fetchval(
                "SELECT count(*) FROM uc_review_verdicts WHERE project_id = $1 AND voided_at IS NULL", pid)
        assert kept == 1 and voided == 0
        assert live == 1 and still_live == 0  # 0037: de revisión a hecha no caduca; a trabajo, sí

        # De vuelta en revisión, la aceptación anulada no cuenta: hace falta otra.
        await move_uc(board_id=pid, uc_id="UC-01", target="review", ctx=ctx)
        detail = await get_uc(pid, "UC-01", ctx)
        assert detail["review_verdicts"][-1]["voided_at"]
        report = await pol_report(pid, token)
        assert any(u["uc_id"] == "UC-01" for u in report["measures"]["human_acceptance"]["ucs"])
    finally:
        await _cleanup(pool, pid, dev)


@pg
async def test_native_a_withdrawn_acceptance_brings_back_the_return(monkeypatch, tmp_path):
    """UC-12404: devuelta por un evaluador, aceptada por una persona (panel) y retirada: falta la persona."""
    pool, pid, dev, token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": ["El cobro queda registrado"]})
    try:
        await start_uc(board_id=pid, uc_id="UC-01", ctx=ctx, **MAIN)
        await move_uc(board_id=pid, uc_id="UC-01", target="review", ctx=ctx)
        returned = await record_review_verdict(pid, "UC-01", "returned", ctx, reason="falta el caso vacío", **EVALUATOR)
        assert returned["success"]
        ucs = lambda r: [u["uc_id"] for u in r["measures"]["human_acceptance"]["ucs"]]  # noqa: E731
        assert "UC-01" in ucs(await pol_report(pid, token))
        async with pool.acquire() as conn:  # lo que escribe el panel al aceptar
            await conn.execute(
                "INSERT INTO uc_acceptances (project_id, uc_id, accepted_by_developer_id) VALUES ($1, 'UC-01', $2)",
                pid, dev)
            await conn.execute(
                "INSERT INTO uc_review_verdicts (project_id, uc_id, verdict, by_kind, developer_id, independent, at)"
                " VALUES ($1, 'UC-01', 'accepted', 'person', $2, true, now() + interval '1 second')", pid, dev)
        assert "UC-01" not in ucs(await pol_report(pid, token))
        async with pool.acquire() as conn:  # se retira la aceptación (el panel no caducara el veredicto)
            await conn.execute("DELETE FROM uc_acceptances WHERE project_id = $1", pid)
        assert "UC-01" in ucs(await pol_report(pid, token))
    finally:
        await _cleanup(pool, pid, dev)


async def pol_report(pid: str, token: str) -> dict:
    from server.tools.enforcement import get_enforcement_impact

    out = await get_enforcement_impact(None, board_id=pid, dev_token=token)
    assert out["success"], out
    return out["report"]


@pytest.mark.parametrize("name", ["0036_review_verdicts", "0037_review_verdicts_void"])
def test_the_migrations_have_their_twin(name):
    local = ROOT / "server" / "db" / "migrations" / f"{name}.sql"
    twin = ROOT / "supabase" / "migrations" / f"2026111800{name}.sql"
    assert local.read_bytes() == twin.read_bytes()
