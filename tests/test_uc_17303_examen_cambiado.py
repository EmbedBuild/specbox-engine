"""UC-17303 (US-173) — si el examen de una UC cambia, espera a una persona.

``check_exam`` compara el examen de la entrega con el que se selló antes del código (UC-17302) y dice qué
cambió, si hace falta una persona y si una aceptación ya lo vio. La orden que lo manda y la guarda de
fusión tienen sus pruebas en tests/hooks/uc-17303-examen-cambiado.test.mjs.

El contrato de cada criterio está en .quality/evidence/UC-17303/acceptance/contract.json. Las pruebas con
base se saltan si no hay Postgres. El caso límite aceptado del plan lleva su nombre tal cual.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from server.coordination.enforcement import MEASURES, effective_policy, new_policy
from server.tools.spec_driven import get_uc
from tests.test_spec_gate_start_uc import CTX, _cleanup, _native_board, pg
from tests.test_uc_17302_sello import COMMIT, EXAM, REPO, TEXTS, VERSION, _seal, _with

ROOT = Path(__file__).resolve().parent.parent
DELIVERY = "d" * 40
CI = "scripts/ci-local.sh"


async def _check(board: str, ctx, **changes) -> dict:
    from server.tools.examen import check_exam  # dentro: sin el código, la prueba falla y no se rompe la recogida

    args = {"uc_id": "UC-01", "repo": REPO, "commit": DELIVERY, "rule_version": VERSION, "files": EXAM, **changes}
    return await check_exam(board, ctx=ctx, **args)


async def _checks(pool, board: str) -> list[dict]:
    async with pool.acquire() as conn:
        rows = await conn.fetch("SELECT * FROM uc_exam_checks WHERE project_id = $1 ORDER BY repo", board)
    return [dict(r) for r in rows]


async def _accept(pool, board: str, dev: str, *, seen: bool) -> None:
    """La aceptación de una persona como la escribe el panel: con o sin los cambios que estaba viendo."""
    shown = {row["repo"]: row["fingerprint"] for row in await _checks(pool, board)} if seen else None
    async with pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO uc_acceptances (project_id, uc_id, accepted_by_developer_id, exam_seen) "
            "VALUES ($1, 'UC-01', $2, $3::jsonb) ON CONFLICT (project_id, uc_id) DO UPDATE "
            "SET exam_seen = EXCLUDED.exam_seen",
            board, dev, json.dumps(shown) if shown else None,
        )


async def _mode(pool, board: str, mode: str) -> None:
    policy = {**new_policy(), "measures": {"sealed_exam": {"mode": mode}}}
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE projects SET meta = COALESCE(meta, '{}'::jsonb) || jsonb_build_object('enforcement', $2::jsonb) "
            "WHERE project_id = $1", board, json.dumps(policy),
        )


@pytest.fixture
async def board(monkeypatch, tmp_path):
    """Un tablero native con UC-01, dos criterios y su examen sellado: (pool, proyecto, developer, contexto)."""
    pool, pid, dev, _token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        assert (await _seal(pid, ctx))["status"] == "sealed"
        yield pool, pid, dev, ctx
    finally:
        await _cleanup(pool, pid, dev)


@pytest.fixture
async def unsealed(monkeypatch, tmp_path):
    """El mismo tablero, sin sellar."""
    pool, pid, dev, _token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        yield pool, pid, dev, ctx
    finally:
        await _cleanup(pool, pid, dev)


# ── AC-01: la medida ────────────────────────────────────────────────


@pytest.mark.parametrize("backend", ["native", "freeform", "trello", "plane"])
def test_ac01_la_politica_de_cada_tablero_trae_la_medida_en_warn(backend):
    """contract: AC-01.pre1, AC-01.post1"""
    for raw in (None, new_policy()):
        measure = effective_policy(raw, backend_type=backend)["measures"]["sealed_exam"]
        assert (measure["mode"], measure["active"], measure["uc"]) == ("warn", True, "UC-17303")
    assert "examen" in MEASURES["sealed_exam"].label


@pg
async def test_ac01_en_off_no_comprueba_ni_guarda(board):
    """contract: AC-01.pre1, AC-01.post2"""
    pool, pid, _dev, ctx = board
    await _mode(pool, pid, "off")
    out = await _check(pid, ctx, files=_with(CI, "9" * 40))
    assert out["success"] is True and out["status"] == "off", out
    assert out["needs_person"] is False
    assert await _checks(pool, pid) == []


# ── AC-02: el examen cambia después del sello ───────────────────────


@pg
async def test_ac02_un_fichero_cambiado_borrado_o_anadido_pide_una_persona(board):
    """contract: AC-02.pre1, AC-02.post1"""
    pool, pid, dev, ctx = board
    await _mode(pool, pid, "block")
    new = {"path": "tests/utilidades/ñandú.ts", "blob": "7" * 40, "kind": "pasos_compartidos"}
    delivered = [f for f in _with(CI, "9" * 40) if f["path"] != "playwright.config.ts"] + [new]
    out = await _check(pid, ctx, files=delivered)
    assert out["success"] is True and out["status"] == "changed", out
    assert out["files"] == [
        {"path": "playwright.config.ts", "change": "deleted"},
        {"path": CI, "change": "modified"},
        {"path": new["path"], "change": "added"},
    ]
    assert (out["files_total"], out["marks"], out["acceptance"], out["needs_person"]) == (3, [], "none", True)
    # Lo que lee el acta: la entrega, contra qué sello, qué cambió, quién lo comprobó y cuándo.
    [row] = await _checks(pool, pid)
    assert (row["commit_sha"], row["seal_commit"], row["changed"], row["checked_by"]) == (DELIVERY, COMMIT, True, dev)
    assert json.loads(row["files"]) == out["files"] and row["checked_at"] and row["sealed_at"]
    [shown] = (await get_uc(pid, "UC-01", ctx))["exam_checks"]
    assert (shown["repo"], shown["commit"], shown["changed"], shown["files_total"]) == (REPO, DELIVERY, True, 3)


@pg
async def test_ac02_aceptar_habiendo_visto_los_cambios_basta(board):
    """contract: AC-02.pre1, AC-02.post3"""
    pool, pid, dev, ctx = board
    await _mode(pool, pid, "block")
    changed = _with(CI, "9" * 40)
    assert (await _check(pid, ctx, files=changed))["needs_person"] is True
    await _accept(pool, pid, dev, seen=True)
    out = await _check(pid, ctx, files=changed)
    assert (out["status"], out["acceptance"], out["needs_person"]) == ("changed", "seen", False), out


@pg
async def test_ac02_aceptar_sin_ver_los_cambios_no_basta(board):
    """contract: AC-02.pre1, AC-02.post4"""
    pool, pid, dev, ctx = board
    changed = _with(CI, "9" * 40)
    await _check(pid, ctx, files=changed)
    await _accept(pool, pid, dev, seen=False)
    out = await _check(pid, ctx, files=changed)
    assert (out["acceptance"], out["needs_person"]) == ("unseen", True), out


# ── AC-03: el examen intacto ────────────────────────────────────────


@pg
async def test_ac03_con_el_examen_intacto_no_hace_falta_nadie(board):
    """contract: AC-03.pre1, AC-03.post1"""
    pool, pid, _dev, ctx = board
    await _mode(pool, pid, "block")
    out = await _check(pid, ctx, files=list(reversed(EXAM)), repo=REPO.lower())  # el remoto puede ir en minúsculas
    assert (out["status"], out["files"], out["marks"], out["needs_person"]) == ("unchanged", [], [], False), out
    [row] = await _checks(pool, pid)
    assert (row["repo"], row["changed"]) == (REPO, False)


@pg
async def test_ac03_la_uc_se_cierra_sin_nada_de_esta_medida(board):
    """contract: AC-03.pre1, AC-03.post4"""
    from server.tools.spec_driven import complete_uc, mark_ac_batch, move_uc

    pool, pid, _dev, ctx = board
    await _mode(pool, pid, "block")
    await _check(pid, ctx)
    receipt = {"type": "test", "label": "test_total", "commit": DELIVERY}
    await mark_ac_batch(pid, "UC-01", [{"ac_id": a, "passed": True, "evidence": receipt} for a in ("AC-01", "AC-02")], ctx)
    await move_uc(pid, "UC-01", "review", ctx)
    out = await complete_uc(pid, "UC-01", ctx)
    assert out["uc_id"] == "UC-01" and out.get("completed_at"), out
    assert "sealed_exam" not in json.dumps(out) and "examen" not in json.dumps(out, ensure_ascii=False)


# ── AC-04: el sello que no vale ─────────────────────────────────────


@pg
async def test_ac04_un_sello_tardio_cuenta_como_cambiado(unsealed):
    """contract: AC-04.pre1, AC-04.post1"""
    _pool, pid, _dev, ctx = unsealed
    await _seal(pid, ctx, code_files=["src/total.ts"])
    out = await _check(pid, ctx)
    assert (out["status"], out["marks"], out["files"], out["needs_person"]) == ("changed", ["tardío"], [], True), out


@pg
async def test_ac04_un_sello_repetido_ensena_lo_que_cambio_desde_el_primero(board):
    """contract: AC-04.pre1, AC-04.post1 — volver a sellar no esconde lo que cambió."""
    pool, pid, _dev, ctx = board
    changed = _with(CI, "9" * 40)
    why = "La prueba esperaba el total sin IVA"
    await _seal(pid, ctx, files=changed, commit="b" * 40, reason=why)
    out = await _check(pid, ctx, files=changed)
    assert (out["status"], out["marks"], out["needs_person"]) == ("changed", ["repetido"], True), out
    assert out["files"] == [{"path": CI, "change": "modified"}] and out["seal"]["reason"] == why
    assert (await _checks(pool, pid))[0]["seal_commit"] == COMMIT  # la comparación sale del primero
    [seal] = (await get_uc(pid, "UC-01", ctx))["exam_seals"]
    assert (seal["commit"], seal["first_commit"]) == ("b" * 40, COMMIT)


@pg
async def test_ac04_un_sello_caducado_cuenta_como_cambiado(board):
    """contract: AC-04.pre1, AC-04.post1"""
    from server.tools.spec_mutations import update_ac

    _pool, pid, _dev, ctx = board
    await update_ac(pid, "UC-01", "AC-01", ctx, text="El total queda en 145,20 €")
    out = await _check(pid, ctx)
    assert (out["status"], out["marks"], out["needs_person"]) == ("changed", ["caducado"], True), out
    assert out["changed_criteria"] == [{"id": "AC-01", "change": "text"}]


@pg
async def test_ac04_sin_sello_cuenta_como_cambiado(unsealed):
    """contract: AC-04.pre1, AC-04.post1"""
    pool, pid, dev, ctx = unsealed
    out = await _check(pid, ctx)
    assert (out["status"], out["marks"], out["files"], out["seal"]) == ("changed", ["ausente"], [], None), out
    await _accept(pool, pid, dev, seen=True)
    assert (await _check(pid, ctx, commit="e" * 40))["needs_person"] is False
    # Sin sello no hay con qué comparar: si el examen cambia después de aceptar, se vuelve a mirar.
    assert (await _check(pid, ctx, files=_with(CI, "9" * 40)))["needs_person"] is True


@pg
async def test_si_la_regla_cambio_lo_dice(board):
    _pool, pid, _dev, ctx = board
    assert "rule_changed" not in await _check(pid, ctx)
    out = await _check(pid, ctx, rule_version="2027-01-08.1", files=[*EXAM, {**EXAM[0], "path": "tests/nueva.ts"}])
    assert out["rule_changed"] == {"sealed": VERSION, "delivered": "2027-01-08.1"}


# ── AC-05: los tableros sin sello ───────────────────────────────────


async def test_ac05_un_tablero_que_no_es_native_lo_dice():
    """contract: AC-05.pre1, AC-05.post3"""
    out = await _check("ff", CTX)
    assert out["success"] is False and out["code"] == "EXAM_CHECK_NOT_SUPPORTED"
    assert "native" in out["error"]


# ── Casos límite ────────────────────────────────────────────────────


@pg
async def test_cambia_despues_de_aceptar(board):
    """Si el examen cambia después de aceptar, hay que aceptar otra vez (Jesús, 2026-12-24)."""
    pool, pid, dev, ctx = board
    changed = _with(CI, "9" * 40)
    await _check(pid, ctx, files=changed)
    await _accept(pool, pid, dev, seen=True)
    # Otro commit con el mismo examen, solo código nuevo: sigue valiendo.
    assert (await _check(pid, ctx, files=changed, commit="e" * 40))["needs_person"] is False
    # El mismo fichero con otro contenido, u otro fichero más: ya no es lo que se vio.
    for again in (_with(CI, "8" * 40), [f if f["path"] != "playwright.config.ts" else {**f, "blob": "8" * 40} for f in changed]):
        out = await _check(pid, ctx, files=again)
        assert (out["acceptance"], out["needs_person"]) == ("unseen", True), out
    # Aceptarla viéndolo lo arregla, y volver a lo sellado también.
    await _accept(pool, pid, dev, seen=True)
    assert (await _check(pid, ctx, files=again))["needs_person"] is False
    assert (await _check(pid, ctx))["needs_person"] is False


@pg
async def test_aceptada_con_el_examen_intacto_y_cambiado_despues(board):
    pool, pid, dev, ctx = board
    await _check(pid, ctx)
    await _accept(pool, pid, dev, seen=True)
    assert (await _check(pid, ctx, files=_with(CI, "9" * 40)))["needs_person"] is True


@pg
async def test_lo_que_llega_de_main_no_cuenta(board):
    """Ni cuenta como cambio ni obliga a aceptar otra vez al traer main a la rama."""
    pool, pid, dev, ctx = board
    guard = ".claude/hooks/merge-guard.mjs"
    from_main = [{**f, "blob": "8" * 40} if f["path"] == guard else f for f in EXAM if f["path"] != "playwright.config.ts"]
    out = await _check(pid, ctx, files=from_main, from_base=[guard, "playwright.config.ts"])
    assert (out["status"], out["files"], out["needs_person"]) == ("unchanged", [], False), out
    mine = _with(CI, "9" * 40)
    await _check(pid, ctx, files=mine)
    await _accept(pool, pid, dev, seen=True)
    merged = [{**f, "blob": "8" * 40} if f["path"] == guard else f for f in mine]
    out = await _check(pid, ctx, files=merged, from_base=[guard])
    assert out["files"] == [{"path": CI, "change": "modified"}] and out["needs_person"] is False, out


@pg
async def test_cada_repositorio_con_su_entrega(board):
    pool, pid, dev, ctx = board
    await _seal(pid, ctx, repo="Acme/api")
    await _check(pid, ctx, files=_with(CI, "9" * 40))
    await _accept(pool, pid, dev, seen=True)
    assert (await _check(pid, ctx, repo="Acme/api"))["status"] == "unchanged"
    assert (await _check(pid, ctx, repo="Acme/api", files=_with(CI, "7" * 40)))["needs_person"] is True
    assert (await _check(pid, ctx, files=_with(CI, "9" * 40)))["needs_person"] is False  # el otro sigue aceptado
    assert len(await _checks(pool, pid)) == 2


# ── Lo que no puede romperse ────────────────────────────────────────


async def test_solo_admite_rutas_huellas_e_identificadores():
    ok = EXAM[0]
    for changes in (
        {"files": [{**ok, "content": "Escenario: el total"}]}, {"files": [{**ok, "blob": "Escenario: el total"}]},
        {"files": [{**ok, "path": "/Users/ana/tienda/UC-01.feature"}]}, {"commit": "main"}, {"repo": "https://x.y/a/b"},
        {"rule_version": ""}, {"from_base": ["../fuera.ts"]}, {"from_base": "scripts/ci-local.sh"},
        {"from_base": [f"tests/{i}.ts" for i in range(5001)]},
    ):
        out = await _check("Acme/tienda", CTX, **changes)
        assert out["success"] is False and out["code"] == "INVALID_INPUT", (list(changes), out)
        assert "Escenario: el total" not in json.dumps(out, ensure_ascii=False)


@pg
async def test_una_uc_que_no_existe(board):
    _pool, pid, _dev, ctx = board
    assert (await _check(pid, ctx, uc_id="UC-99"))["code"] == "UC_NOT_FOUND"


@pg
async def test_sin_la_migracion_todavia_get_uc_responde_igual_y_comprobar_lo_dice(board):
    """El servidor se despliega al fusionar, antes de aplicar la 0045: get_uc lo usan todos los proyectos."""
    pool, pid, dev, ctx = board
    await _accept(pool, pid, dev, seen=False)
    before = await get_uc(pid, "UC-01", ctx)
    async with pool.acquire() as conn:
        await conn.execute("ALTER TABLE uc_acceptances RENAME COLUMN exam_seen TO exam_seen_x")
        await conn.execute("ALTER TABLE uc_exam_checks RENAME TO uc_exam_checks_x")
        try:
            after = await get_uc(pid, "UC-01", ctx)
            out = await _check(pid, ctx)
        finally:
            await conn.execute("ALTER TABLE uc_exam_checks_x RENAME TO uc_exam_checks")
            await conn.execute("ALTER TABLE uc_acceptances RENAME COLUMN exam_seen_x TO exam_seen")
    assert after == before and after["human_acceptance"]["by_id"] == dev and after["exam_seals"]
    assert out["success"] is False and out["code"] == "EXAM_CHECKS_NOT_READY", out


def test_la_migracion_solo_anade_y_tiene_su_copia():
    src = ROOT / "server/db/migrations/0045_uc_exam_checks.sql"
    [twin] = list((ROOT / "supabase/migrations").glob("*_uc_exam_checks.sql"))
    assert src.read_bytes() == twin.read_bytes()
    sql = src.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS uc_exam_checks" in sql and "ENABLE ROW LEVEL SECURITY" in sql
    assert re.search(r"ALTER TABLE (public\.)?uc_acceptances ADD COLUMN IF NOT EXISTS exam_seen\s+JSONB", sql)
    assert not re.search(r"^\s*(UPDATE|DELETE|INSERT|TRUNCATE)\b", sql, re.MULTILINE | re.IGNORECASE)
    assert not re.search(r"\bDROP (TABLE|COLUMN)\b", sql)
