"""UC-17801 (US-178) — un solo sí para un bloque de casos de uso: lo que hace el servidor, y el camino entero.

``approve_criteria`` con ``block`` registra en una transacción la aprobación de los criterios de todos los casos y la del bloque;
``get_block`` dice qué está aprobado y qué ha cambiado desde entonces. La página y el estado, con el tablero simulado, están en
packages/specbox-cli/test/uc-17801-bloque.test.mjs; desde dónde se da el sí, en tests/hooks/uc-17801-identidad.test.mjs. El
contrato está en .quality/evidence/UC-17801/acceptance/contract.json.

Sobre Postgres real; se saltan sin base de desarrollo (``docker compose -f docker-compose.dev.yml up -d``).
"""

from __future__ import annotations

import asyncio
import json
import subprocess
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from server.tools.approval import approve_criteria
from server.tools.spec_driven import get_uc
from server.tools.spec_mutations import add_ac, delete_ac, update_ac
from tests._native_db import reachable
from tests.test_criteria_approval import CTX as CTX_FREEFORM
from tests.test_criteria_approval import _board as tablero_freeform
from tests.test_spec_gate_start_uc import _cleanup, _native_board
from tests.test_uc_17703_espera import servidor  # noqa: F401  (el servidor de verdad, por HTTP)

PG_OK, PG_SKIP_REASON = reachable()
pytestmark = pytest.mark.skipif(not PG_OK, reason=PG_SKIP_REASON)

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / "packages/specbox-cli"
BLOQUE = "EP-03"
A, B, C = "UC-1401", "UC-1402", "UC-1403"
NUEVO = "UC-1404"
CUBRE = ["push_branches", "open_prs", "merge_prs"]
PAGINA = "89abcdef0123456789abcdef01234567"
NUNCA = ["spend_money", "deploy_production", "delete_real_data", "personal_data_access", "contact_third_parties"]
CHATS = ["cli", "claude-vscode", "orca", "claude-desktop"]
CRITERIOS = {
    A: ["La lista muestra los pedidos del día", "Queda registrada la hora"],
    B: ["Quien entra ve el pedido en menos de 10 segundos", "Quien sale deja de verlo"],
    C: ["Aparece un aviso si nadie lo coge"],
    NUEVO: ["La ficha muestra quién lo lleva"],
}


async def get_block(*args, **kwargs) -> dict:
    from server.tools.block import get_block as tool  # dentro: sin el código, falla la prueba y no la recogida

    return await tool(*args, **kwargs)


class Tablero:
    """Un proyecto native con sus casos, y la persona que da el sí en su chat."""

    def __init__(self, pool, pid: str, dev: str, token: str, ctx) -> None:
        self.pool, self.pid, self.dev, self.token, self.ctx = pool, pid, dev, token, ctx

    async def lee(self, block_id: str = BLOQUE, **filtros) -> dict:
        r = await get_block(self.pid, block_id, self.ctx, **filtros)
        assert r.get("success") is True, r
        return r

    async def aprobacion(self, uc: str, **filtros) -> dict:
        [caso] = [c for c in (await self.lee(**filtros))["cases"] if c["uc_id"] == uc]
        return caso

    async def pagina(self, *ucs: str, depende: dict[str, list[str]] | None = None, **mas) -> dict:
        """El ``block`` que lleva la página: la huella de los criterios de cada caso, tal como están ahora."""
        ahora = {c["uc_id"]: c["fingerprint"] for c in (await self.lee(uc_ids=list(ucs)))["cases"]}
        casos = [{"uc_id": uc, "fingerprint": ahora[uc], "depends_on": (depende or {}).get(uc, [])} for uc in ucs]
        return {"id": BLOQUE, "cases": casos, "covers": CUBRE, "week_limit": 90, "page": PAGINA, **mas}

    async def si(self, block, **mas) -> dict:
        quien = {"client_session_id": "sesion-1", "client_entrypoint": "orca", **mas}
        return await approve_criteria(self.pid, self.ctx, block=block, **quien)

    async def guardado(self) -> tuple[int, int]:
        """Cuántas aprobaciones hay: de bloques y de criterios."""
        bloques = await self.pool.fetchval("SELECT count(*) FROM block_approvals WHERE project_id = $1", self.pid)
        criterios = await self.pool.fetchval("SELECT count(*) FROM uc_criteria_approvals WHERE project_id = $1", self.pid)
        return bloques, criterios

    async def rechaza(self, block, code: str, **mas) -> dict:
        antes = await self.guardado()
        r = await self.si(block, **mas)
        assert (r.get("success"), r.get("code")) == (False, code), r
        assert await self.guardado() == antes, f"{code} ha dejado algo guardado"
        return r


@pytest.fixture
async def tablero(monkeypatch, tmp_path):
    pool, pid, dev, token, ctx = await _native_board(monkeypatch, tmp_path, criteria=CRITERIOS)
    await pool.execute("UPDATE developers SET display_name = 'Ana Prueba' WHERE developer_id = $1", dev)
    await pool.execute(
        "INSERT INTO epics (project_id, id, name, position) VALUES ($1, $2, 'El reparto', 1)", pid, BLOQUE
    )
    try:
        yield Tablero(pool, pid, dev, token, ctx)
    finally:
        await _cleanup(pool, pid, dev)


# ── AC-04: un solo sí ──────────────────────────────────────────────────


async def test_ac_04_un_solo_si_registra_los_criterios_de_todos_los_casos_y_el_bloque(tablero):
    # contract: AC-04.pre1, AC-04.post1
    block = await tablero.pagina(A, B, C, depende={B: [A], C: [A, B]}, week_limit=80)
    assert (await tablero.lee())["approval"] is None
    antes = datetime.now(timezone.utc) - timedelta(seconds=5)

    r = await tablero.si(block)
    assert r["success"] is True and r["already_approved"] is False and r["errors"] == [], r
    assert [(a["uc_id"], a["criteria"], a["by"]) for a in r["approved"]] == [(A, 2, tablero.dev), (B, 2, tablero.dev), (C, 1, tablero.dev)]
    assert await tablero.guardado() == (1, 3)

    # Quién, cuándo, qué cubre, el límite y las dependencias: lo mismo en la respuesta y al leerlo después.
    leido = (await tablero.lee())["approval"]
    assert {k: v for k, v in r["block"].items() if k != "id"} == leido and r["block"]["id"] == BLOQUE
    assert (leido["by"], leido["by_name"], leido["covers"], leido["week_limit"]) == (tablero.dev, "Ana Prueba", CUBRE, 80)
    assert leido["page"] == PAGINA  # de qué página es el sí: la de esas decisiones y esos casos límite
    assert antes < datetime.fromisoformat(leido["at"]) < datetime.now(timezone.utc) + timedelta(seconds=5)
    assert leido["cases"] == block["cases"]
    fila = await tablero.pool.fetchrow("SELECT session_id, approved_by FROM block_approvals WHERE project_id = $1", tablero.pid)
    assert (fila["session_id"], fila["approved_by"]) == ("sesion-1", tablero.dev)

    # Para el resto de SpecBox, cada caso tiene sus criterios aprobados por esa persona.
    for uc in (A, B, C):
        estado = (await get_uc(tablero.pid, uc, tablero.ctx))["criteria_approval"]
        assert (estado["state"], estado["by"], estado["source"]) == ("approved", tablero.dev, "person")
    assert (await get_uc(tablero.pid, NUEVO, tablero.ctx))["criteria_approval"]["state"] == "none"


async def test_ac_04_o_queda_todo_o_no_queda_nada(tablero):
    # contract: AC-04.pre1, AC-04.post2
    block = await tablero.pagina(A, B)
    falta = {"uc_id": "UC-1499", "fingerprint": "0" * 32, "depends_on": []}
    r = await tablero.rechaza({**block, "cases": [*block["cases"], falta]}, "UC_NOT_FOUND")
    assert r["uc_ids"] == ["UC-1499"]
    # Una dependencia de fuera del bloque también tiene que estar en el tablero.
    con_fuera = {**block, "cases": [block["cases"][0], {**block["cases"][1], "depends_on": ["UC-1499"]}]}
    assert (await tablero.rechaza(con_fuera, "UC_NOT_FOUND"))["uc_ids"] == ["UC-1499"]
    con_fuera["cases"][1]["depends_on"] = [NUEVO]
    assert (await tablero.si(con_fuera))["success"] is True


async def test_un_criterio_cambia_despues_de_la_pagina(tablero):
    # contract: AC-04.pre1, AC-04.post2
    block = await tablero.pagina(A, B, C)
    assert "error" not in await update_ac(tablero.pid, B, "AC-01", tablero.ctx, text="Quien entra ve el pedido en menos de 5 segundos")
    r = await tablero.rechaza(block, "CRITERIA_CHANGED_SINCE_PAGE")
    # Solo lo que ha cambiado, con sus criterios de ahora, para enseñarlo sin repetir la página.
    [cambio] = r["changed"]
    assert (cambio["uc_id"], cambio["name"]) == (B, f"Caso {B}")
    assert [(c["id"], c["text"]) for c in cambio["criteria"]] == [
        ("AC-01", "Quien entra ve el pedido en menos de 5 segundos"), ("AC-02", "Quien sale deja de verlo")]
    nuevo = await tablero.pagina(A, B, C)
    assert cambio["fingerprint"] == nuevo["cases"][1]["fingerprint"]
    assert (await tablero.si(nuevo))["success"] is True
    assert await tablero.guardado() == (1, 3)


async def test_dos_sies_a_la_vez_dejan_una_aprobacion(tablero):
    # contract: AC-04.pre1, AC-04.post1
    block = await tablero.pagina(A, B)
    uno, dos = await asyncio.gather(tablero.si(block), tablero.si(block, client_session_id="sesion-2"))
    assert uno["success"] is dos["success"] is True, (uno, dos)
    assert sorted([uno["already_approved"], dos["already_approved"]]) == [False, True]
    assert uno["block"] == dos["block"]
    assert await tablero.guardado() == (1, 2)

    # Después, lo mismo. Con otra página (el límite, el orden, los permisos, las decisiones o un caso menos), es otro sí.
    assert (await tablero.si(block))["already_approved"] is True
    for otro in ({**block, "week_limit": 70}, {**block, "cases": block["cases"][::-1]}, {**block, "covers": CUBRE[:2]},
                 {**block, "page": "0" * 32}, {**block, "cases": block["cases"][:1]}):
        r = await tablero.si(otro)
        assert (r["success"], r["already_approved"]) == (True, False), r
    leido = (await tablero.lee())["approval"]
    assert ([c["uc_id"] for c in leido["cases"]], leido["covers"], leido["week_limit"]) == ([A], CUBRE, 90)


async def test_una_sesion_sin_persona_no_aprueba_un_bloque(tablero):
    # contract: AC-04.pre1, AC-04.post3
    block = await tablero.pagina(A, B)
    for donde in ("sdk-cli", "sdk-ts", "sdk-py", "mcp", "child:orca", "ORCA", "", "inventado"):
        r = await tablero.rechaza(block, "PERSON_REQUIRED", client_entrypoint=donde)
        assert "chat" in r["error"]
    # Unos hooks que no dicen desde dónde se abrió la sesión, o ni siquiera qué sesión es.
    await tablero.rechaza(block, "PERSON_REQUIRED", client_session_id="")
    r = await approve_criteria(tablero.pid, tablero.ctx, block=block, client_session_id="sesion-1")
    assert r["code"] == "PERSON_REQUIRED" and "/actualizar" in r["error"]
    await tablero.rechaza(block, "SUBAGENT_CANNOT_APPROVE", client_agent_id="agente-9")
    for donde in CHATS:
        assert (await tablero.si(block, client_entrypoint=donde))["success"] is True, donde

    # Aprobar los criterios de una historia sin bloque no pide nada nuevo.
    suelta = await approve_criteria(tablero.pid, tablero.ctx, uc_ids=[NUEVO], client_session_id="sesion-1")
    assert suelta["success"] is True and "block" not in suelta


# ── AC-03: qué cubre el sí ─────────────────────────────────────────────


@pytest.mark.parametrize("permiso", [*NUNCA, "lo_que_haga_falta"])
async def test_ac_03_el_servidor_rechaza_lo_que_el_si_no_cubre_nunca(tablero, permiso):
    # contract: AC-03.pre1, AC-03.post3
    r = await tablero.rechaza(await tablero.pagina(A, covers=["push_branches", permiso]), "SCOPE_NOT_ALLOWED")
    assert r["not_allowed"] == [permiso]


async def test_ac_03_los_cinco_que_si_se_pueden_pedir(tablero):
    # contract: AC-03.pre1, AC-03.post3
    r = await tablero.si(await tablero.pagina(A, covers=["reset_test_data", "deploy_test", *CUBRE]))
    assert r["block"]["covers"] == [*CUBRE, "deploy_test", "reset_test_data"]


def test_la_misma_lista_en_la_pagina_en_los_hooks_y_en_el_servidor():
    # contract: AC-03.pre1, AC-03.post1, AC-03.post3, AC-04.post3
    from server import block as reglas

    assert (list(reglas.COVERS), list(reglas.NEVER_COVERED)) == ([*CUBRE, "deploy_test", "reset_test_data"], NUNCA)
    assert list(reglas.CHAT_ENTRYPOINTS) == CHATS
    guion = f"""
      const datos = await import({json.dumps((CLI / "lib/bloque-datos.mjs").as_uri())});
      const espera = await import({json.dumps((ROOT / ".claude/hooks/lib/espera-panel.mjs").as_uri())});
      console.log(JSON.stringify([datos.CUBRE, datos.NUNCA, espera.CHATS]));
    """
    r = subprocess.run(["node", "--input-type=module", "-e", guion], capture_output=True, text=True, check=True, timeout=30)
    assert json.loads(r.stdout) == [list(reglas.COVERS), list(reglas.NEVER_COVERED), list(reglas.CHAT_ENTRYPOINTS)]


# ── AC-05: lo que cambia después del sí ────────────────────────────────


@pytest.mark.parametrize("tipo, ac", [("changed", "AC-02"), ("added", "AC-03"), ("retired", "AC-01")])
async def test_ac_05_si_cambia_un_criterio_solo_ese_caso_queda_sin_aprobar(tablero, tipo, ac):
    # contract: AC-05.pre1, AC-05.post1, AC-05.post3
    assert (await tablero.aprobacion(B, uc_ids=[B]))["approval"] == "none"
    await tablero.si(await tablero.pagina(A, B, C))
    assert [c["approval"] for c in (await tablero.lee())["cases"]] == ["approved"] * 3

    if tipo == "changed":
        r = await update_ac(tablero.pid, B, ac, tablero.ctx, text="Quien sale lo ve hasta la medianoche")
    elif tipo == "added":
        r = await add_ac(tablero.pid, B, "Aparece un aviso con el cambio", tablero.ctx)
    else:
        r = await delete_ac(tablero.pid, B, ac, tablero.ctx, reason="La cubre otra historia del tablero")
    assert "error" not in r, r

    casos = {c["uc_id"]: c for c in (await tablero.lee())["cases"]}
    assert {uc: c["approval"] for uc, c in casos.items()} == {A: "approved", B: "changed", C: "approved"}
    assert casos[B]["changes"] == {**{"changed": [], "added": [], "retired": []}, tipo: [ac]}
    assert "changes" not in casos[A]

    # Otro sí del bloque lo deja todo aprobado otra vez.
    assert (await tablero.si(await tablero.pagina(A, B, C)))["already_approved"] is False
    assert {c["approval"] for c in (await tablero.lee())["cases"]} == {"approved"}


async def test_ac_05_un_cambio_que_vuelve_a_como_estaba_vuelve_a_estar_aprobado(tablero):
    # contract: AC-05.pre1, AC-05.post1
    await tablero.si(await tablero.pagina(A, B))
    for texto, espera in (("Otra cosa que muestra la lista", "changed"), (f"  {CRITERIOS[A][0]}  ", "approved")):
        await update_ac(tablero.pid, A, "AC-01", tablero.ctx, text=texto)
        assert (await tablero.aprobacion(A))["approval"] == espera


async def test_ac_05_un_caso_anadido_despues_queda_sin_aprobar(tablero):
    # contract: AC-05.pre1, AC-05.post2
    await tablero.si(await tablero.pagina(A, B, C))
    # A la lista del bloque.
    por_lista = {c["uc_id"]: c["approval"] for c in (await tablero.lee(uc_ids=[A, B, C, NUEVO]))["cases"]}
    assert por_lista == {A: "approved", B: "approved", C: "approved", NUEVO: "added"}
    # A la épica: sale sin pedirlo, detrás de los aprobados y sin las que están archivadas.
    assert (await tablero.lee(epic_id=BLOQUE))["epic"] == {"id": BLOQUE, "name": "El reparto"}
    assert len((await tablero.lee(epic_id=BLOQUE))["cases"]) == 3
    await tablero.pool.execute("UPDATE user_stories SET epic_id = $2 WHERE project_id = $1", tablero.pid, BLOQUE)
    por_epica = (await tablero.lee(epic_id=BLOQUE))["cases"]
    assert [(c["uc_id"], c["approval"]) for c in por_epica] == [(A, "approved"), (B, "approved"), (C, "approved"), (NUEVO, "added")]


async def test_un_caso_que_ya_no_esta_en_el_tablero_sale_como_que_falta(tablero):
    # contract: AC-05.pre1, AC-05.post3
    await tablero.si(await tablero.pagina(A, B, C))
    await tablero.pool.execute("DELETE FROM use_cases WHERE project_id = $1 AND id = $2", tablero.pid, B)
    r = await tablero.lee(uc_ids=["UC-1498"])
    assert ([c["uc_id"] for c in r["cases"]], r["missing"]) == ([A, C], [B, "UC-1498"])


# ── Lo que llega mal ───────────────────────────────────────────────────


async def test_un_bloque_que_no_vale_no_se_guarda(tablero):
    # contract: AC-04.pre1, AC-04.post2
    bueno = await tablero.pagina(A, B)
    [a, b] = bueno["cases"]
    malos = [
        "EP-03", [], {}, {**bueno, "id": ""}, {**bueno, "id": "../fuera"}, {**bueno, "id": "x" * 65}, {**bueno, "id": 3}, {**bueno, "otra": 1},
        {**bueno, "cases": []}, {**bueno, "cases": "UC-1401"}, {**bueno, "cases": [a, a]}, {**bueno, "cases": [{**a, "uc_id": "1401"}]},
        {**bueno, "cases": [{**a, "fingerprint": "corta"}]}, {**bueno, "cases": [{"uc_id": A}]}, {**bueno, "cases": [{**a, "otra": 1}]},
        {**bueno, "cases": [{**a, "depends_on": [A]}, b]}, {**bueno, "cases": [{**a, "depends_on": [B]}, b]},
        {**bueno, "cases": [a, {**b, "depends_on": [A, A]}]}, {**bueno, "cases": [a, {**b, "depends_on": A}]},
        {**bueno, "covers": []}, {**bueno, "covers": "push_branches"}, {**bueno, "covers": ["push_branches"] * 2}, {**bueno, "covers": [3]},
        {k: v for k, v in bueno.items() if k != "page"}, {**bueno, "page": "corta"}, {**bueno, "page": 3},
        {**bueno, "week_limit": 0}, {**bueno, "week_limit": 101}, {**bueno, "week_limit": "90"}, {**bueno, "week_limit": True}, {**bueno, "week_limit": 90.5},
    ]
    for malo in malos:
        await tablero.rechaza(malo, "INVALID_BLOCK")
    await tablero.rechaza(bueno, "INVALID_BLOCK", uc_ids=[A])
    await tablero.rechaza(bueno, "INVALID_BLOCK", us_id="US-01")

    muchos = [{"uc_id": f"UC-{n}", "fingerprint": "0" * 32, "depends_on": []} for n in range(5001, 5052)]
    assert (await tablero.rechaza({**bueno, "cases": muchos}, "BLOCK_TOO_BIG"))["max"] == 50
    # Sin límite de la semana, el 90 %.
    sin_limite = {k: v for k, v in bueno.items() if k != "week_limit"}
    assert (await tablero.si(sin_limite))["block"]["week_limit"] == 90


async def test_get_block_rechaza_los_filtros_que_no_valen(tablero):
    for block_id, filtros in (("../fuera", {}), ("", {}), (BLOQUE, {"uc_ids": ["1401"]}), (BLOQUE, {"uc_ids": [f"UC-{n}" for n in range(1000, 1201)]})):
        assert (await get_block(tablero.pid, block_id, tablero.ctx, **filtros))["code"] == "INVALID_INPUT", (block_id, filtros)
    assert (await get_block(tablero.pid, BLOQUE, tablero.ctx, epic_id="EP-99"))["code"] == "EPIC_NOT_FOUND"


async def test_solo_un_miembro_del_proyecto_ve_el_bloque_o_da_el_si(tablero, monkeypatch, tmp_path):
    # contract: AC-04.pre1, AC-04.post3
    from server.coordination.identity import ForbiddenError

    block = await tablero.pagina(A)
    await tablero.si(block)
    antes = await tablero.guardado()
    pool, pid, dev, _token, ajeno = await _native_board(monkeypatch, tmp_path, criteria={A: ["Otra lista que muestra algo"]})
    try:
        for llamada in (
            get_block(tablero.pid, BLOQUE, ajeno, uc_ids=[A]),
            approve_criteria(tablero.pid, ajeno, block={**block, "week_limit": 50}, client_session_id="s", client_entrypoint="orca"),
        ):
            with pytest.raises(ForbiddenError):
                await llamada
        assert await tablero.guardado() == antes
        # El mismo nombre de bloque en otro proyecto es otro bloque.
        suyo = await get_block(pid, BLOQUE, ajeno, uc_ids=[A])
        assert (suyo["approval"], suyo["cases"][0]["approval"]) == (None, "none")
    finally:
        await _cleanup(pool, pid, dev)


async def test_un_tablero_que_no_es_native_y_uno_sin_la_tabla_lo_dicen(tablero, monkeypatch):
    # contract: AC-04.pre1, AC-04.post2
    import asyncpg

    from server.backends.native_backend import NativeBackend

    block = {"id": BLOQUE, "cases": [{"uc_id": "UC-701", "fingerprint": "0" * 32, "depends_on": []}], "covers": CUBRE, "week_limit": 90, "page": PAGINA}
    quien = {"client_session_id": "s", "client_entrypoint": "orca"}
    r = await approve_criteria("ff", CTX_FREEFORM, block=block, items_content=tablero_freeform(), **quien)
    assert (r["success"], r["code"]) == (False, "BLOCKS_NOT_SUPPORTED"), r

    async def sin_tabla(*_args, **_kwargs):
        raise asyncpg.UndefinedTableError('relation "block_approvals" does not exist')

    suyo = await tablero.pagina(A)
    monkeypatch.setattr(NativeBackend, "record_block_approval", sin_tabla)
    monkeypatch.setattr(NativeBackend, "get_block", sin_tabla)
    assert (await tablero.si(suyo))["code"] == "BLOCKS_NOT_READY"
    assert (await get_block(tablero.pid, BLOQUE, tablero.ctx))["code"] == "BLOCKS_NOT_READY"


# ── La tabla, y lo que espera la CLI ───────────────────────────────────


async def test_la_tabla_esta_cerrada_y_no_admite_otro_permiso(tablero):
    # contract: AC-03.pre1, AC-03.post3
    import asyncpg

    assert await tablero.pool.fetchval("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.block_approvals'::regclass")
    publico = "SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'block_approvals' AND grantee IN ('PUBLIC', 'anon', 'authenticated')"
    assert await tablero.pool.fetchval(publico) == 0
    fila = "INSERT INTO block_approvals (project_id, block_id, cases, covers, week_limit, page, approved_by, session_id) VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, 's')"
    caso = json.dumps([{"uc_id": A, "fingerprint": "0" * 32, "depends_on": []}])
    bien = (BLOQUE, caso, CUBRE, 90, PAGINA)
    for i, valor in ((2, ["spend_money"]), (2, []), (3, 0), (1, "[]"), (0, "../fuera"), (4, "corta")):
        malo = (*bien[:i], valor, *bien[i + 1:])
        with pytest.raises(asyncpg.CheckViolationError):
            await tablero.pool.execute(fila, tablero.pid, *malo, tablero.dev)


async def test_la_respuesta_tiene_la_forma_que_espera_la_cli(tablero):
    # contract: AC-01.pre1, AC-05.post1
    esperada = json.loads((CLI / "test/fixtures/bloque/get_block.json").read_text(encoding="utf-8"))
    await tablero.pool.execute("UPDATE user_stories SET epic_id = $2 WHERE project_id = $1", tablero.pid, BLOQUE)
    await tablero.pool.execute(
        "UPDATE use_cases SET meta = meta || '{\"pantallas\": \"Reparto, Turnos\", \"satellite\": \"api\"}' WHERE project_id = $1 AND id = $2", tablero.pid, A
    )
    await tablero.si(await tablero.pagina(A, B, depende={B: [A]}))
    await update_ac(tablero.pid, B, "AC-01", tablero.ctx, text="Quien entra lo ve al momento")
    real = await tablero.lee(epic_id=BLOQUE)

    def forma(valor):
        if isinstance(valor, dict):
            return {k: forma(v) for k, v in valor.items()}
        return [forma(v) for v in valor[:1]] if isinstance(valor, list) else None

    assert {k for k in real} == {k for k in esperada}
    assert forma(real["approval"]) == forma(esperada["approval"])
    assert forma(real["epic"]) == forma(esperada["epic"])
    for de_verdad, de_mentira in zip(real["cases"], esperada["cases"], strict=False):
        assert de_verdad.keys() == de_mentira.keys(), de_verdad["uc_id"]
        assert de_verdad["criteria"][0].keys() == de_mentira["criteria"][0].keys()
    primero = real["cases"][0]
    assert (primero["name"], primero["us_id"], primero["us_name"], primero["satellite"], primero["status"], primero["screens"]) == (
        f"Caso {A}", "US-01", "Pagos", "api", "backlog", ["Reparto", "Turnos"])


# ── De punta a punta ───────────────────────────────────────────────────


class Proyecto:
    """La carpeta de la persona: su plan, su bloque y la CLI y el hook de verdad contra el servidor de verdad."""

    def __init__(self, raiz: Path, tablero: Tablero, url: str) -> None:
        self.raiz, self.tablero, self.url = raiz / "tienda", tablero, url
        self._escribe(".claude/project-config.json", json.dumps({"boardId": tablero.pid, "backend_type": "native"}))
        self._escribe("doc/plans/us-01_plan.md", "\n".join(["# US-01", *(
            f"\n#### Casos límite · {uc}\n\n| Caso | Clase | Decisión | Motivo | Escenario |\n|---|---|---|---|---|\n"
            f"| Dos a la vez en {uc} | Vacíos y límites | Propuesto | Entra el primero | `tests/{uc}.feature` · dos a la vez |\n" for uc in (A, B, C)
        )]))
        self._escribe(f"doc/bloques/{BLOQUE}/bloque.json", json.dumps({
            "formato": 1, "bloque": BLOQUE, "titulo": "El reparto", "idioma": "es", "epica": BLOQUE, "que": "Los pedidos se reparten solos.",
            "para_quien": "Quien reparte.", "no_se_hace": ["Cobrar"], "hecho_cuando": ["Nadie llama por teléfono"], "cubre": CUBRE, "limite_semana": 85,
            "casos": [{"uc": A}, {"uc": B, "depende_de": [{"uc": A, "porque": "Usa su lista"}]}, {"uc": C}],
            "fuera": [{"uc": NUEVO, "porque": "Va en el siguiente"}],
            "decisiones": [{"que": "Quién lo cambia", "recomendada": "La tienda", "porque": "Responde", "si_se_cambia": "Un permiso"}],
        }))
        self._escribe("cli.mjs", f"""
            import {{ run }} from {json.dumps((CLI / "bin/specbox.mjs").as_uri())};
            const headersFor = async () => ({{ Authorization: `Bearer ${{process.env.CREDENCIAL_DE_PRUEBA}}` }});
            process.exit(await run(process.argv.slice(2), {{ headersFor }}));
        """)

    def _escribe(self, ruta: str, texto: str) -> None:
        fichero = self.raiz / ruta
        fichero.parent.mkdir(parents=True, exist_ok=True)
        fichero.write_text(texto, encoding="utf-8")

    def lee(self, ruta: str) -> str:
        return (self.raiz / ruta).read_text(encoding="utf-8")

    async def specbox(self, *args: str, code: int = 0) -> str:
        """``specbox bloque …`` de verdad, sin parar el servidor ni esta prueba mientras tanto."""
        import os

        env = {**os.environ, "LANG": "es_ES.UTF-8", "LC_ALL": "es_ES.UTF-8", "SPECBOX_MCP_URL": self.url,
               "CREDENCIAL_DE_PRUEBA": self.tablero.token, "SPECBOX_HOME": str(self.raiz / ".casa")}
        proceso = await asyncio.create_subprocess_exec(
            "node", "cli.mjs", "bloque", *args, cwd=self.raiz, env=env, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
        salida, _ = await asyncio.wait_for(proceso.communicate(), 60)
        texto = salida.decode()
        assert proceso.returncode == code, texto
        return texto

    def pasa_por_el_hook(self, donde: str, args: dict) -> dict:
        """Lo que llega a la tool si la sesión se abrió en ``donde``. Suelto: quien pasa las pruebas puede ser otra sesión."""
        import os

        entrada, salida = self.raiz / "entrada.json", self.raiz / "salida.json"
        salida.unlink(missing_ok=True)
        entrada.write_text(json.dumps({"hook_event_name": "PreToolUse", "tool_name": "mcp__SpecBox-MCP__approve_criteria",
                                       "tool_input": args, "session_id": "sesion-1", "cwd": str(self.raiz)}))
        orden = '(node "$1" <"$2" >"$3.tmp" 2>/dev/null; mv "$3.tmp" "$3") &'
        env = {**os.environ, "CLAUDE_CODE_ENTRYPOINT": donde}
        subprocess.run(["/bin/sh", "-c", orden, "sh", str(ROOT / ".claude/hooks/agent-identity.mjs"), str(entrada), str(salida)],
                       cwd=self.raiz, env=env, check=True, timeout=30, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        limite = time.monotonic() + 15
        while not salida.exists():
            assert time.monotonic() < limite, "el hook no ha contestado"
            time.sleep(0.05)
        return json.loads(salida.read_text())["hookSpecificOutput"]["updatedInput"]


async def test_de_punta_a_punta(tablero, servidor, tmp_path):  # noqa: F811
    """La página, el sí, un criterio que cambia y el estado que dice cuál: la CLI, el hook, el servidor y la base de verdad."""
    # contract: AC-01.post1, AC-02.post1, AC-03.post1, AC-04.post1, AC-04.post3, AC-04.post4, AC-05.post1, AC-05.post2, AC-05.post3
    await tablero.pool.execute("UPDATE user_stories SET epic_id = $2 WHERE project_id = $1", tablero.pid, BLOQUE)
    p = Proyecto(tmp_path, tablero, servidor)
    await p.specbox("pagina", BLOQUE)
    pagina = p.lee(f"doc/bloques/{BLOQUE}/pagina.md")
    for texto in (c for uc in (A, B, C) for c in CRITERIOS[uc]):
        assert texto in pagina
    [comentario] = [linea for linea in pagina.splitlines() if linea.startswith("<!-- specbox:bloque ")]
    block = json.loads(comentario.removeprefix("<!-- specbox:bloque ").removesuffix(" -->"))
    assert "sin aprobar" in await p.specbox("estado", BLOQUE)

    # El sí, tal como lo da la sesión: el comentario de la página, sin tocar nada, y lo que añade el hook.
    lanzada = await approve_criteria(ctx=tablero.ctx, **p.pasa_por_el_hook("sdk-cli", {"board_id": tablero.pid, "block": block}))
    assert lanzada["code"] == "PERSON_REQUIRED"
    r = await approve_criteria(ctx=tablero.ctx, **p.pasa_por_el_hook("orca", {"board_id": tablero.pid, "block": block}))
    assert r["success"] is True, r
    assert (r["block"]["covers"], r["block"]["week_limit"], await tablero.guardado()) == (CUBRE, 85, (1, 3))
    await p.specbox("aprobado", BLOQUE)
    plan = p.lee("doc/plans/us-01_plan.md")
    assert (plan.count("| Aceptado |"), plan.count("| Propuesto |")) == (3, 0)
    assert "Aprobada por Ana Prueba" in p.lee(f"doc/bloques/{BLOQUE}/pagina.md")
    estado = json.loads(await p.specbox("estado", BLOQUE, "--json"))
    # El que se quedó fuera con su motivo no sale como añadido, aunque sea de la misma épica.
    assert {c["uc"]: c["situacion"] for c in estado["casos"]} == {A: "listo", B: "espera", C: "listo"}

    await update_ac(tablero.pid, C, "AC-01", tablero.ctx, text="Aparece un aviso a los 10 minutos")
    texto = await p.specbox("estado", BLOQUE)
    [linea] = [renglon for renglon in texto.splitlines() if "sin aprobar" in renglon and C in renglon]
    assert "AC-01" in linea
    estado = json.loads(await p.specbox("estado", BLOQUE, "--json"))
    assert {c["uc"]: c["situacion"] for c in estado["casos"]} == {A: "listo", B: "espera", C: "sin_aprobar"}
