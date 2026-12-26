"""UC-17404 (US-174) — el servidor solo cuenta lo que va firmado.

Un recibo en verde marca los criterios que pasan y ``get_uc`` distingue lo que firma un equipo de lo que declara el
agente. Con la medida ``machine_receipt`` en «block», ``complete_uc`` no cierra una UC con un criterio automático sin
firmar. La guarda de fusión tiene sus pruebas en tests/hooks/uc-17404-recibo.test.mjs.

El contrato de cada criterio está en .quality/evidence/UC-17404/acceptance/contract.json. Las pruebas con base se
saltan si no hay Postgres. Los casos límite aceptados del plan llevan su nombre tal cual.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
from datetime import datetime, timedelta, timezone

import pytest

from server.coordination import enforcement as pol
from server.tools.spec_driven import complete_uc, get_uc, mark_ac_batch
from server.tools.spec_mutations import add_ac, delete_ac, update_ac
from tests.test_closing_evidence import GOOD, UC
from tests.test_spec_gate_start_uc import AT, CTX, US, _cleanup, _native_board, pg
from tests.test_uc_17302_sello import EXAM, REPO, TEXTS, VERSION, _seal, _with
from tests.test_uc_17401_verificador import Machine, _register, _rows, _set_state, _submit, receipt_of

API = "Acme/tienda_api"
CI = "scripts/ci-local.sh"
MEASURE = "machine_receipt"
NAME = "Mac mini del estudio"


def hash_of(text: str) -> str:
    return hashlib.sha256(" ".join(text.split()).encode()).hexdigest()


class Board:
    """Un tablero native con UC-01, sus dos criterios, el examen sellado en REPO y un equipo autorizado."""

    def __init__(self, pool, pid, dev, ctx) -> None:
        self.pool, self.pid, self.dev, self.ctx = pool, pid, dev, ctx
        self.machine = Machine()
        self.texts = {f"AC-0{i}": text for i, text in enumerate(TEXTS, 1)}
        self._start = datetime.now(timezone.utc) - timedelta(hours=1)

    def receipt(self, *results: str, exam: list[dict] = EXAM, **changes) -> dict:
        """Un recibo que empieza un minuto después del anterior, con un resultado por criterio."""
        self._start += timedelta(minutes=1)
        results = results or ("passed",) * len(self.texts)
        criteria = [
            {"id": ac, "text_hash": hash_of(text), "result": result,
             "scenarios": [] if result == "no_test" else [{"name": f"Se cumple {ac}", "result": result}]}
            for (ac, text), result in zip(self.texts.items(), results, strict=True)
        ]
        return receipt_of(self.pid, self.machine, **{
            "started_at": self._start.isoformat().replace("+00:00", "Z"),
            "result": "red" if "failed" in results else "green",
            "criteria": criteria,
            "exam": {"rule_version": VERSION, "files": exam, "from_base": [], "on_github": False},
            **changes,
        })

    async def send(self, receipt: dict, **changes) -> dict:
        return await _submit(self.pid, self.ctx, self.machine, receipt, **{"repo": receipt["repo"], **changes})

    async def sign(self, *results: str, **changes) -> dict:
        out = await self.send(self.receipt(*results, **changes))
        assert out["success"] is True and out["status"] == "saved", out
        return out

    async def mark(self, *acs: str) -> dict:
        """Lo que hacía hasta ahora el agente: marcar a mano con un recibo que escribe él."""
        results = [{"ac_id": ac, "passed": True, "evidence": {"type": "test", "label": "pasa en mi equipo"}} for ac in acs]
        return await mark_ac_batch(self.pid, "UC-01", results, self.ctx)

    async def uc(self) -> dict:
        return await get_uc(self.pid, "UC-01", self.ctx)

    async def criteria(self) -> dict[str, dict]:
        return {ac["id"]: ac for ac in (await self.uc())["acceptance_criteria"]}

    async def proofs(self) -> dict[str, str | None]:
        return {ac: c["proof"] for ac, c in (await self.criteria()).items()}

    async def close(self) -> dict:
        return await complete_uc(self.pid, "UC-01", self.ctx)

    async def mode(self, mode: str, measure: str = MEASURE, **extra) -> None:
        policy = {**pol.new_policy(), "measures": {measure: {"mode": mode, "source": "set", **extra}}}
        async with self.pool.acquire() as conn:
            await conn.execute(
                "UPDATE projects SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('enforcement', $2::jsonb) "
                "WHERE project_id = $1", self.pid, json.dumps(policy))

    async def row(self) -> dict:
        async with self.pool.acquire() as conn:
            row = dict(await conn.fetchrow("SELECT * FROM use_cases WHERE project_id = $1 AND id = 'UC-01'", self.pid))
        return {**row, "meta": json.loads(row["meta"]) if isinstance(row["meta"], str) else row["meta"]}


def warnings_of(out: dict) -> list[dict]:
    return [w for w in out.get("enforcement_warnings", []) if w["measure"] == MEASURE]


@pytest.fixture
async def alone(monkeypatch, tmp_path):
    """El tablero sin ningún equipo dado de alta."""
    pool, pid, dev, _token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        assert (await _seal(pid, ctx))["status"] == "sealed"
        yield Board(pool, pid, dev, ctx)
    finally:
        await _cleanup(pool, pid, dev)


@pytest.fixture
async def board(alone):
    """El mismo, con su equipo autorizado por una persona."""
    await _register(alone.pid, alone.ctx, alone.machine, NAME)
    await _set_state(alone.pool, alone.pid, alone.dev, "authorized")
    return alone


# ── AC-01: la medida empieza en «warn» ──────────────────────────────


@pytest.mark.parametrize("backend", ["native", "freeform", "trello", "plane"])
def test_ac_01_la_politica_de_cada_tablero_trae_la_medida_en_warn(backend):
    """contract: AC-01.pre1, AC-01.post1"""
    for raw in (None, pol.new_policy()):
        measure = pol.effective_policy(raw, backend_type=backend)["measures"][MEASURE]
        assert (measure["mode"], measure["active"], measure["uc"]) == ("warn", True, "UC-17404")


@pg
async def test_ac_01_en_warn_la_uc_se_cierra_y_avisa_de_los_criterios_sin_firmar(board):
    """contract: AC-01.pre1, AC-01.post2"""
    await board.mark("AC-01", "AC-02")
    out = await board.close()
    assert "code" not in out and (await board.row())["state"] == "done", out
    [warning] = warnings_of(out)
    assert (warning["outcome"], warning["missing"]) == ("warned", ["AC-01", "AC-02"])
    assert "AC-01" in warning["reason"] and "AC-02" in warning["reason"]


@pg
async def test_ac_01_con_todo_firmado_cierra_sin_aviso_y_guarda_el_recuento(board):
    """contract: AC-01.pre1, AC-01.post3"""
    await board.sign()
    out = await board.close()
    assert "code" not in out and warnings_of(out) == [], out
    assert (out[MEASURE]["signed"], out[MEASURE]["total"]) == (2, 2)
    kept = (await board.row())["meta"][MEASURE]
    assert (kept["signed"], kept["total"]) == (2, 2) and kept["at"]


@pg
async def test_en_off_se_cierra_sin_decir_nada(board):
    await board.mode("off")
    await board.mark("AC-01", "AC-02")
    out = await board.close()
    assert "code" not in out and warnings_of(out) == [] and MEASURE not in out, out


@pg
async def test_una_uc_empezada_antes_del_block_se_cierra_con_aviso(board):
    await board.mode("block", block_since=datetime.now(timezone.utc).isoformat())
    async with board.pool.acquire() as conn:
        await conn.execute("UPDATE use_cases SET started_at = now() - interval '1 day' WHERE project_id = $1", board.pid)
    await board.mark("AC-01", "AC-02")
    out = await board.close()
    assert [w["outcome"] for w in warnings_of(out)] == ["predates_rule"], out
    assert (await board.row())["state"] == "done"


@pytest.mark.parametrize("mode", ["warn", "block"])
async def test_sin_tablero_native_nunca_detiene(mode):
    policy, _ = pol.with_mode(None, MEASURE, mode, by="ana", at=AT, backend_type="freeform", open_ucs={})
    out = await complete_uc("ff", "UC-701", CTX, items_content=json.dumps([US, UC, GOOD]), policy_content=json.dumps(policy))
    assert "code" not in out, out
    assert ["native" in w["reason"] for w in warnings_of(out)] == ([True] if mode == "block" else [])


# ── AC-02: en «block» solo cuenta lo firmado ────────────────────────


@pg
async def test_ac_02_get_uc_distingue_lo_firmado_de_lo_declarado(board):
    """contract: AC-02.pre1, AC-02.post1"""
    assert await board.proofs() == {"AC-01": None, "AC-02": None}
    receipt = board.receipt("passed", "no_test")
    await board.send(receipt)
    await board.mark("AC-02")
    uc = await board.uc()
    signed, declared = uc["acceptance_criteria"]
    assert (signed["proof"], declared["proof"]) == ("signed", "declared")
    by = signed[MEASURE]
    assert (by["machine"], by["repo"], by["commit"]) == (NAME, REPO, receipt["commit"])
    assert datetime.fromisoformat(by["at"]) == datetime.fromisoformat(receipt["started_at"])
    assert declared[MEASURE] is None
    summary = uc[MEASURE]
    assert (summary["signed"], summary["total"]) == (1, 2)
    assert (summary["missing"], summary["declared"], summary["authorized_machines"]) == (["AC-02"], [], 1)
    [last] = summary["receipts"]
    assert (last["repo"], last["commit"], last["result"], last["machine"]) == (REPO, receipt["commit"], "green", NAME)


@pg
async def test_ac_02_cerrar_devuelve_los_que_faltan_y_no_mueve_la_uc(board):
    """contract: AC-02.pre1, AC-02.post2"""
    await board.mode("block")
    await board.sign("passed", "no_test")
    await board.mark("AC-02")
    before = (await board.row())["state"]
    out = await board.close()
    assert (out["success"], out["code"], out["measure"]) == (False, "AC_WITHOUT_MACHINE_RECEIPT", MEASURE), out
    assert (out["missing"], out["total"]) == (["AC-02"], 2)
    assert "AC-02" in out["error"] and "specbox recibo UC-01" in out["how_to_continue"]
    row = await board.row()
    assert row["state"] == before and MEASURE not in row["meta"]


@pg
async def test_ac_02_un_recibo_en_verde_marca_los_que_pasan_y_la_uc_se_cierra(board):
    """contract: AC-02.pre1, AC-02.post4"""
    await board.mode("block")
    out = await board.sign("passed", "no_test")
    assert out["marked"] == ["AC-01"]
    criteria = await board.criteria()
    assert (criteria["AC-01"]["done"], criteria["AC-02"]["done"]) == (True, False)
    [evidence] = criteria["AC-01"]["evidence"]
    assert (evidence["type"], evidence["passed"], evidence["repo"], evidence["commit"]) == ("test", True, REPO, "a" * 40)
    assert evidence["label"] and evidence["by"] == board.dev and criteria["AC-01"]["repeatable_test"] is True
    assert (await board.sign())["marked"] == ["AC-01", "AC-02"]
    closed = await board.close()
    assert "code" not in closed and (await board.row())["state"] == "done", closed


@pg
async def test_ac_02_un_recibo_en_rojo_no_marca_ninguno(board):
    """contract: AC-02.pre1, AC-02.post5"""
    out = await board.sign("passed", "failed")
    assert (out["result"], out["marked"]) == ("red", [])
    assert [c["done"] or bool(c["evidence"]) for c in (await board.criteria()).values()] == [False, False]
    assert (await board.uc())[MEASURE]["signed"] == 0


@pg
async def test_manda_el_ultimo(board):
    """Caso 11: tras uno en verde llega uno en rojo. Siguen hechos, pero ya no van firmados."""
    await board.mode("block")
    await board.sign()
    assert await board.proofs() == {"AC-01": "signed", "AC-02": "signed"}
    await board.sign("passed", "failed")
    assert await board.proofs() == {"AC-01": "declared", "AC-02": "declared"}
    summary = (await board.uc())[MEASURE]
    assert summary["missing"] == ["AC-01", "AC-02"] and [r["result"] for r in summary["receipts"]] == ["red"]
    assert (await board.close())["code"] == "AC_WITHOUT_MACHINE_RECEIPT"


@pg
async def test_criterio_reescrito(board):
    """Caso 12: un criterio firmado que se reescribe es «declarado» hasta el siguiente recibo."""
    await board.sign()
    board.texts["AC-02"] = "El recibo aparece en el correo y en la ficha del cliente"
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, text=board.texts["AC-02"])
    await board.mark("AC-02")
    assert await board.proofs() == {"AC-01": "signed", "AC-02": "declared"}
    await board.sign()
    assert await board.proofs() == {"AC-01": "signed", "AC-02": "signed"}


@pg
async def test_reenviar(board):
    """Caso 14: el mismo recibo no marca ni apunta otra vez, ni pasa por delante de uno posterior."""
    first = board.receipt()
    outs = await asyncio.gather(board.send(first), board.send(first))
    assert sorted(out["status"] for out in outs) == ["saved", "unchanged"], outs
    await board.sign("passed", "failed")
    out = await board.send(first)
    assert (out["success"], out["status"], out["marked"]) == (True, "unchanged", [])
    assert await board.proofs() == {"AC-01": "declared", "AC-02": "declared"}
    assert [len(c["evidence"]) for c in (await board.criteria()).values()] == [1, 1]
    assert len(await _rows(board.pool, "uc_receipts", board.pid)) == 2


# ── AC-03: lo que se rechaza ────────────────────────────────────────


async def _nothing_kept(board: Board) -> None:
    assert await _rows(board.pool, "uc_receipts", board.pid) == []
    assert await _rows(board.pool, "uc_exam_checks", board.pid) == []
    assert not any(c["done"] or c["evidence"] for c in (await board.criteria()).values())


@pg
async def test_ac_03_una_firma_alterada_otra_uc_u_otro_repositorio(board):
    """contract: AC-03.pre1, AC-03.post1, AC-03.post4"""
    from server.tools.recibo import submit_receipt

    good = board.receipt()
    forged = await submit_receipt(
        board.pid, "UC-01", REPO, json.dumps({**good, "commit": "c" * 40}), board.machine.sign(json.dumps(good)),
        board.machine.fingerprint, ctx=board.ctx)
    for out, code in (
        (forged, "SIGNATURE_INVALID"),
        (await board.send({**good, "uc_id": "UC-02"}), "RECEIPT_OF_ANOTHER_UC"),
        (await board.send(good, repo=API), "RECEIPT_OF_ANOTHER_REPO"),
    ):
        assert (out["success"], out["code"]) == (False, code) and out["error"], out
    await _nothing_kept(board)


@pg
@pytest.mark.parametrize("results", [("passed", "passed"), ("passed", "failed")])
async def test_ac_03_la_huella_de_un_criterio_que_ya_cambio(board, results):
    """contract: AC-03.pre1, AC-03.post2, AC-03.post4"""
    receipt = board.receipt(*results)
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, text="El recibo aparece en la ficha del cliente")
    out = await board.send(receipt)
    assert (out["success"], out["code"], out["criteria"]) == (False, "RECEIPT_CRITERIA_CHANGED", ["AC-02"]), out
    assert "AC-02" in out["error"]
    await _nothing_kept(board)


@pg
async def test_ac_03_un_criterio_que_se_retiro(board):
    """contract: AC-03.pre1, AC-03.post2"""
    receipt = board.receipt()
    await delete_ac(board.pid, "UC-01", "AC-02", board.ctx, reason="El cliente ya no quiere el correo")
    out = await board.send(receipt)
    assert (out["code"], out["criteria"]) == ("RECEIPT_CRITERIA_CHANGED", ["AC-02"]), out


@pg
async def test_ac_03_un_repositorio_en_el_que_no_se_sello(board):
    """contract: AC-03.pre1, AC-03.post3, AC-03.post4"""
    out = await board.send(board.receipt(repo=API))
    assert (out["success"], out["code"]) == (False, "RECEIPT_OF_ANOTHER_REPO"), out
    assert "seal" in out["error"] and API in out["error"]
    await _nothing_kept(board)


@pg
async def test_un_criterio_anadido_despues_no_invalida_el_recibo(board):
    receipt = board.receipt()
    await add_ac(board.pid, "UC-01", "El total aparece también en la factura", board.ctx)
    assert (await board.send(receipt))["status"] == "saved"
    assert await board.proofs() == {"AC-01": "signed", "AC-02": "signed", "AC-03": None}
    assert (await board.uc())[MEASURE]["missing"] == ["AC-03"]


# ── AC-05: lo que no comprueba una máquina ──────────────────────────


@pg
async def test_ac_05_los_declarados_van_aparte_y_no_impiden_cerrar(board):
    """contract: AC-05.pre1, AC-05.post3"""
    await board.mode("block")
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, verification="review")
    await board.sign("passed", "no_test")
    await board.mark("AC-02")
    summary = (await board.uc())[MEASURE]
    assert (summary["signed"], summary["total"]) == (1, 2)
    assert (summary["missing"], summary["declared"]) == ([], ["AC-02"])
    assert "code" not in (closed := await board.close()), closed


@pg
async def test_un_criterio_no_automatico_que_firma_un_recibo_cuenta_como_firmado(board):
    await update_ac(board.pid, "UC-01", "AC-02", board.ctx, verification="manual_test")
    await board.sign()
    summary = (await board.uc())[MEASURE]
    assert (summary["signed"], summary["missing"], summary["declared"]) == (2, [], [])


# ── AC-06: el examen del recibo ─────────────────────────────────────


@pg
async def test_ac_06_otras_huellas_dejan_el_examen_cambiado(board):
    """contract: AC-06.pre1, AC-06.post1, AC-06.post2"""
    out = await board.sign(exam=_with(CI, "9" * 40))
    assert (out["exam"]["status"], out["exam"]["needs_person"]) == ("changed", True), out
    [check] = (await board.uc())["exam_checks"]
    assert (check["repo"], check["commit"], check["changed"]) == (REPO, "a" * 40, True)
    assert check["files"] == [{"path": CI, "change": "modified"}]


@pg
async def test_las_mismas_huellas_dejan_el_examen_intacto(board):
    out = await board.sign()
    assert (out["exam"]["status"], out["exam"]["needs_person"]) == ("unchanged", False), out
    assert [c["changed"] for c in (await board.uc())["exam_checks"]] == [False]


@pg
async def test_con_el_sello_en_off_no_se_compara_el_examen(board):
    await board.mode("off", "sealed_exam")
    out = await board.sign(exam=_with(CI, "9" * 40))
    assert (out["exam"]["status"], out["exam"]["needs_person"]) == ("off", False), out
    assert "exam_checks" not in await board.uc()


# ── AC-08: una UC en dos repositorios ───────────────────────────────


@pg
async def test_ac_08_basta_con_que_pase_en_uno_y_no_falle_en_el_otro(board):
    """contract: AC-08.pre1, AC-08.post1"""
    await _seal(board.pid, board.ctx, repo=API)
    await board.sign("passed", "no_test")
    await board.sign("no_test", "passed", repo=API)
    assert await board.proofs() == {"AC-01": "signed", "AC-02": "signed"}
    repos = {ac: c[MEASURE]["repo"] for ac, c in (await board.criteria()).items()}
    assert repos == {"AC-01": REPO, "AC-02": API}


@pg
async def test_dos_repositorios(board):
    """Caso 13: un fallo en el otro repositorio quita la firma, y cada uno enseña su último recibo."""
    await _seal(board.pid, board.ctx, repo=API)
    await board.sign("passed", "passed")
    await board.sign("failed", "passed", repo=API, commit="b" * 40)
    summary = (await board.uc())[MEASURE]
    assert (summary["signed"], summary["missing"]) == (1, ["AC-01"])
    last = {r["repo"]: (r["commit"], r["result"]) for r in summary["receipts"]}
    assert last == {REPO: ("a" * 40, "green"), API: ("b" * 40, "red")}


# ── AC-09: sin ningún equipo autorizado ─────────────────────────────


@pg
@pytest.mark.parametrize("mode", ["warn", "block"])
async def test_ac_09_los_criterios_se_marcan_como_hasta_ahora_y_dice_como_dar_de_alta(alone, mode):
    """contract: AC-09.pre1, AC-09.post1, AC-09.post2"""
    await alone.mode(mode)
    await alone.mark("AC-01", "AC-02")
    uc = await alone.uc()
    assert [ac["done"] for ac in uc["acceptance_criteria"]] == [True, True]
    assert (uc[MEASURE]["authorized_machines"], uc[MEASURE]["receipts"]) == (0, [])
    out = await alone.close()
    said = out if mode == "block" else warnings_of(out)[0]
    assert "specbox recibo alta" in said["how_to_continue"], out
    assert out.get("code") == ("AC_WITHOUT_MACHINE_RECEIPT" if mode == "block" else None)
