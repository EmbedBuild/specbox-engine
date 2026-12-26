"""UC-17404: lo que no miran las pruebas selladas de «solo cuenta lo firmado».

La evidencia que deja un recibo, el recuento de una UC, lo que mide el informe de impacto, la transacción única, una
base sin la migración 0046 y dos personas a la vez. Las pruebas con base se saltan si no hay Postgres.
"""

from __future__ import annotations

import asyncio

import asyncpg
import pytest

from server.backends.native_backend import NativeBackend
from server.coordination.enforcement import IMPACT_EVALUATORS, machine_receipt_result
from server.recibo import receipt_evidence
from server.tools.enforcement import _native_open_ucs
from server.tools.spec_mutations import update_ac
from tests.test_spec_gate_start_uc import pg
from tests.test_uc_17302_sello import EXAM, REPO, _with
from tests.test_uc_17303_examen_cambiado import _accept, _check
from tests.test_uc_17401_verificador import _set_state
from tests.test_uc_17404_recibo import (  # noqa: F401  (alone y board son fixtures)
    CI,
    MEASURE,
    Board,
    _nothing_kept,
    alone,
    board,
    warnings_of,
)

impact = IMPACT_EVALUATORS[MEASURE]


# ── La evidencia que deja un recibo ─────────────────────────────────


def _evidence(*scenarios: tuple[str, str], repo: str = REPO, commit: str = "a" * 40) -> dict:
    criterion = {"scenarios": [{"name": name, "result": result} for name, result in scenarios]}
    return receipt_evidence({"repo": repo, "commit": commit}, criterion, "Mac mini del estudio")


def test_con_varias_pruebas_nombra_la_primera_que_pasa_y_cuenta_las_demas():
    out = _evidence(("Se omite", "skipped"), ("Cobra", "passed"), ("Avisa", "passed"), ("Imprime", "passed"))
    assert (out["type"], out["label"], out["detail"]) == ("test", "Cobra y 2 más", "Firmado por Mac mini del estudio")


@pytest.mark.parametrize("scenarios", [[], [("Se omite", "skipped")], [("   ", "passed")]])
def test_sin_el_nombre_de_ninguna_prueba_que_pase_lleva_un_texto_fijo(scenarios):
    assert _evidence(*scenarios)["label"] == "Recibo de máquina"


def test_un_repositorio_sin_dueno_se_omite():
    assert _evidence(repo="tienda")["repo"] is None
    assert _evidence()["repo"] == REPO


def test_un_commit_sha256_se_abrevia_a_40():
    assert _evidence(commit="ab" * 32)["commit"] == "ab" * 20


# ── El recuento de una UC y el informe de impacto ───────────────────


def _ac(ac_id: str, signed: bool, verification: str | None = None) -> dict:
    return {"ac_id": ac_id, "signed": signed, "verification": verification}


def test_un_criterio_sin_verificacion_es_automatico():
    out = machine_receipt_result([_ac("AC-01", True), _ac("AC-02", False), _ac("AC-03", False, "review")])
    assert out == {"total": 3, "signed": 1, "missing": ["AC-02"], "declared": ["AC-03"], "ok": False}


def test_una_uc_sin_criterios_no_tiene_nada_sin_firmar():
    assert machine_receipt_result([]) == {"total": 0, "signed": 0, "missing": [], "declared": [], "ok": True}


def test_el_informe_solo_cuenta_lo_que_esta_en_revision_y_dice_si_va_firmado():
    acs = [_ac("AC-01", True), _ac("AC-02", False)]
    assert "Sin firmar: AC-02" in impact({"state": "review", "acs": acs})
    assert impact({"state": "in_progress", "acs": acs}) is None
    unknown = [{"ac_id": "AC-01", "verification": None}]  # un tablero que no guarda recibos
    assert impact({"state": "review", "acs": unknown}) is None


@pg
async def test_el_informe_lee_del_tablero_la_firma_y_la_verificacion_de_cada_criterio(board: Board):  # noqa: F811
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, verification="review")
    await board.sign("passed", "no_test")
    [uc] = await _native_open_ucs(board.pid)
    assert {ac["ac_id"]: (ac["signed"], ac["verification"]) for ac in uc["acs"]} == {
        "AC-01": (True, None), "AC-02": (False, "review")}
    assert impact({**uc, "state": "review"}) is None  # AC-02 no lo comprueba una máquina
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, verification="automated_test")
    [uc] = await _native_open_ucs(board.pid)
    assert "Sin firmar: AC-02" in impact({**uc, "state": "review"})


# ── Todo o nada ─────────────────────────────────────────────────────


@pg
@pytest.mark.parametrize("step", ["_mark_criterion", "_compare_exam"])
async def test_si_algo_falla_no_queda_nada_y_el_mismo_recibo_vale_despues(board: Board, monkeypatch, step):  # noqa: F811
    real = getattr(NativeBackend, step)

    async def writes_and_fails(*args):
        await real(*args)
        raise RuntimeError("se corta la conexión")

    receipt = board.receipt()
    with monkeypatch.context() as patch:
        patch.setattr(NativeBackend, step, writes_and_fails)
        with pytest.raises(RuntimeError, match="se corta la conexión"):
            await board.send(receipt)
    await _nothing_kept(board)
    out = await board.send(receipt)
    assert (out["status"], out["marked"]) == ("saved", ["AC-01", "AC-02"]), out


# ── Una base sin la migración 0046 ──────────────────────────────────


@pg
@pytest.mark.parametrize(("mode", "outcomes"), [("warn", []), ("block", ["unchecked"])])
async def test_sin_la_migracion_la_uc_se_lee_y_se_cierra(alone: Board, monkeypatch, mode, outcomes):  # noqa: F811
    async def no_table(*_args):
        raise asyncpg.UndefinedTableError('relation "v_ac_machine_receipt" does not exist')

    await alone.mode(mode)
    await alone.mark("AC-01", "AC-02")
    monkeypatch.setattr(NativeBackend, "get_machine_receipts", no_table)
    uc = await alone.uc()
    assert len(uc["acceptance_criteria"]) == 2
    assert not any({MEASURE, "proof"} & set(part) for part in (uc, *uc["acceptance_criteria"]))
    out = await alone.close()
    assert "code" not in out and (await alone.row())["state"] == "done", out
    assert [w["outcome"] for w in warnings_of(out)] == outcomes and MEASURE not in out


# ── Dos personas a la vez ───────────────────────────────────────────


@pg
@pytest.mark.parametrize(("receipt_first", "answer"), [(True, "saved"), (False, "RECEIPT_CRITERIA_CHANGED")])
async def test_reescribir_un_criterio_mientras_llega_su_recibo_nunca_lo_deja_firmado(
    board: Board, monkeypatch, receipt_first, answer,  # noqa: F811
):
    save, mark = NativeBackend.record_receipt, NativeBackend._mark_criterion
    turn, text = asyncio.Event(), "El recibo aparece en la ficha del cliente"

    async def save_after(*args):
        """Si va delante la reescritura, el recibo ya se leyó y espera justo antes de guardarse."""
        if not receipt_first:
            await turn.wait()
        return await save(*args)

    async def mark_slowly(*args):
        """Si va delante el recibo, la reescritura llega a la base con los criterios ya bloqueados."""
        turn.set()
        await asyncio.sleep(0.2)
        return await mark(*args)

    async def rewrite():
        if receipt_first:
            await turn.wait()
        out = await update_ac(board.pid, "UC-01", "AC-02", board.ctx, text=text)
        turn.set()
        return out

    monkeypatch.setattr(NativeBackend, "record_receipt", save_after)
    monkeypatch.setattr(NativeBackend, "_mark_criterion", mark_slowly)
    out, _ = await asyncio.gather(board.send(board.receipt()), rewrite())
    assert (out.get("code") or out["status"]) == answer, out
    criterion = (await board.criteria())["AC-02"]
    assert (criterion["text"], criterion["done"], criterion["proof"]) == (text, False, None)


# ── La aceptación de una persona ────────────────────────────────────


@pg
@pytest.mark.parametrize("seen", [False, True])
async def test_quien_acepto_sin_ver_los_cambios_del_examen_tiene_que_verlos(board: Board, seen):  # noqa: F811
    await board.sign(exam=_with(CI, "9" * 40))
    await _accept(board.pool, board.pid, board.dev, seen=seen)
    out = await board.sign(exam=_with(CI, "9" * 40))
    assert out["exam"] == {"status": "changed", "needs_person": not seen}, out


# ── Lo que firma un equipo, frente a lo que no (revisión por riesgo de US-174) ──────


SIGNED_CHANGES = {
    "modified": _with(CI, "9" * 40),
    "deleted": [f for f in EXAM if f["path"] != CI],
    "added": [*EXAM, {"path": "tests/acceptance/steps/otro.ts", "blob": "9" * 40, "kind": "pasos_compartidos"}],
}


@pg
@pytest.mark.parametrize("change", SIGNED_CHANGES)
async def test_comprobar_sin_firma_no_deshace_el_cambio_que_firmo_un_equipo(board: Board, change):  # noqa: F811
    await board.sign(exam=SIGNED_CHANGES[change])
    [signed] = (await board.uc())["exam_checks"]
    [file] = signed["files"]
    assert file["change"] == change
    # El mismo examen que el sello, o el cambio como si viniera de la rama principal: lo que mandaría una guarda tocada.
    for sent in ({}, {"files": SIGNED_CHANGES[change], "from_base": [file["path"]]}):
        out = await _check(board.pid, board.ctx, **sent)
        assert (out["status"], out["files"], out["needs_person"]) == ("changed", [file], True), out
        assert [c["files"] for c in (await board.uc())["exam_checks"]] == [[file]]
    # Verlo una vez basta: es el mismo cambio, lo mande quien lo mande.
    await _accept(board.pool, board.pid, board.dev, seen=True)
    assert (await _check(board.pid, board.ctx))["needs_person"] is False


@pg
async def test_comprobar_sin_firma_suma_lo_que_cambio_despues_del_recibo(board: Board):  # noqa: F811
    await board.sign(exam=_with(CI, "9" * 40))
    out = await _check(board.pid, board.ctx, files=_with("playwright.config.ts", "8" * 40))
    assert [f["path"] for f in out["files"]] == ["playwright.config.ts", CI], out


@pg
async def test_otro_recibo_si_deja_el_examen_como_en_el_sello(board: Board):  # noqa: F811
    await board.sign(exam=_with(CI, "9" * 40))
    assert (await board.sign())["exam"]["status"] == "unchanged"
    assert (await _check(board.pid, board.ctx))["status"] == "unchanged"
    # Y uno que cambia después sigue contando sin esperar a otro recibo.
    assert (await _check(board.pid, board.ctx, files=_with(CI, "9" * 40)))["status"] == "changed"


@pg
async def test_un_equipo_revocado_mientras_llega_su_recibo_no_firma_nada(board: Board, monkeypatch):  # noqa: F811
    async def revoked_meanwhile(*_args):
        """Entre comprobar la clave y guardar el recibo, una persona la revoca en el panel."""
        await _set_state(board.pool, board.pid, board.dev, "revoked")
        return False

    monkeypatch.setattr("server.tools.recibo.exam_is_off", revoked_meanwhile)
    out = await board.send(board.receipt())
    assert out.get("code") == "VERIFIER_REVOKED" and out["authorize_url"], out
    await _nothing_kept(board)
