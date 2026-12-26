"""UC-17403 (US-174): lo que `specbox recibo` pide al servidor y lo que hace el servidor con un recibo en rojo.

La orden toma de ``get_uc`` la huella del texto de cada criterio: la calcula la base (``ac_text_hash``), que es quien
después decide si el criterio sigue siendo el que se comprobó. El contrato está en
.quality/evidence/UC-17403/acceptance/contract.json; la orden, en packages/specbox-cli/test/uc-17403-recibo.test.mjs.
"""

from __future__ import annotations

from tests.test_uc_17401_verificador import (  # noqa: F401 - `board` es el fixture del tablero
    TEXTS,
    Machine,
    _marked,
    _register,
    _rows,
    _set_state,
    _submit,
    board,
    pg,
    receipt_of,
)


async def _get_uc(board_id: str, ctx) -> dict:
    from server.tools.spec_driven import get_uc

    return await get_uc(board_id, "UC-01", ctx=ctx)


@pg
async def test_ac02_get_uc_da_la_huella_del_texto_que_calcula_la_base(board):  # noqa: F811
    """contract: AC-02.pre1, AC-02.post1"""
    pool, pid, _dev, ctx = board
    async with pool.acquire() as conn:
        # Con espacios de más y un espacio duro: la regla es la de la base, no la de quien pregunta.
        await conn.execute("UPDATE acceptance_criteria SET text = $2 WHERE project_id = $1 AND ac_id = 'AC-01'",
                           pid, "  El total \n queda\u00a0en  120,00 € ")
        expected = {r["ac_id"]: r["h"] for r in await conn.fetch(
            "SELECT ac_id, ac_text_hash(text) AS h FROM acceptance_criteria WHERE project_id = $1", pid)}
    out = await _get_uc(pid, ctx)
    assert len(expected) == len(TEXTS)
    assert {ac["id"]: ac["text_hash"] for ac in out["acceptance_criteria"]} == expected


@pg
async def test_ac04_un_recibo_en_rojo_se_guarda_y_no_marca_ningun_criterio(board):  # noqa: F811
    """contract: AC-04.pre1, AC-04.post2"""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    red = receipt_of(pid, machine, result="red", blocks=[
        {"name": "pruebas", "state": "fallo", "seconds": 3}, {"name": "aceptacion", "state": "ok", "seconds": 90}])
    out = await _submit(pid, ctx, machine, red)
    assert out["success"] is True, out
    [row] = await _rows(pool, "uc_receipts", pid)
    assert (row["uc_id"], row["green"]) == ("UC-01", False)
    assert await _marked(pool, pid) == 0
    assert {r["ac_id"]: r["signed"] for r in await _rows(pool, "v_ac_machine_receipt", pid)} == {"AC-01": False, "AC-02": False}
