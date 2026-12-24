"""UC-17302 (US-173) — el servidor guarda el sello del examen.

``seal_exam`` guarda, antes del código, la huella de cada fichero con el que se examina una UC: sus
pruebas, los pasos compartidos, el contrato, el CI local, la configuración de las pruebas y las guardas.
``get_uc`` enseña el sello. La orden que lo calcula tiene sus pruebas en tests/hooks/uc-17302-sello.test.mjs.

El contrato de cada criterio está en .quality/evidence/UC-17302/acceptance/contract.json. Las pruebas con
base se saltan si no hay Postgres. Los casos límite aceptados del plan llevan su nombre tal cual.
"""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path

import pytest

from server.tools.spec_driven import get_uc
from tests.test_spec_gate_start_uc import CTX, _cleanup, _native_board, pg

ROOT = Path(__file__).resolve().parent.parent
REPO = "Acme/tienda"
COMMIT = "a" * 40
VERSION = "2026-12-24.1"
TEXTS = ["El total queda en 120,00 €", "El recibo aparece en el correo del cliente"]
#: Un fichero de cada clase del examen, con la huella que daría git.
EXAM = [
    {"path": "tests/acceptance/features/UC-01.feature", "blob": "1" * 40, "kind": "pruebas_de_la_uc"},
    {"path": "tests/acceptance/steps/common_steps.ts", "blob": "2" * 40, "kind": "pasos_compartidos"},
    {"path": ".quality/evidence/UC-01/acceptance/contract.json", "blob": "3" * 40, "kind": "contrato"},
    {"path": "scripts/ci-local.sh", "blob": "4" * 40, "kind": "ci_local"},
    {"path": "playwright.config.ts", "blob": "5" * 40, "kind": "configuracion_de_pruebas"},
    {"path": ".claude/hooks/merge-guard.mjs", "blob": "6" * 40, "kind": "guardas"},
]


def _with(path: str, blob: str) -> list[dict]:
    """El examen con la huella de un fichero cambiada."""
    return [{**f, "blob": blob} if f["path"] == path else f for f in EXAM]


async def _seal(board: str, ctx, **changes) -> dict:
    from server.tools.examen import seal_exam  # dentro: sin el código, la prueba falla y no se rompe la recogida

    args = {"uc_id": "UC-01", "repo": REPO, "commit": COMMIT, "rule_version": VERSION, "files": EXAM, **changes}
    return await seal_exam(board, ctx=ctx, **args)


async def _seals(board: str, ctx, uc_id: str = "UC-01") -> list[dict]:
    return (await get_uc(board, uc_id, ctx)).get("exam_seals") or []


async def _rows(pool, board: str) -> list[dict]:
    async with pool.acquire() as conn:
        return [dict(r) for r in await conn.fetch("SELECT * FROM uc_exam_seals WHERE project_id = $1 ORDER BY id", board)]


@pytest.fixture
async def board(monkeypatch, tmp_path):
    """Un tablero native con UC-01 y dos criterios: (pool, proyecto, developer, contexto)."""
    pool, pid, dev, _token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        yield pool, pid, dev, ctx
    finally:
        await _cleanup(pool, pid, dev)


# ── AC-01: qué guarda el servidor ───────────────────────────────────


@pg
async def test_ac01_guarda_la_uc_el_commit_el_repositorio_quien_cuando_y_las_huellas(board):
    """contract: AC-01.pre1, AC-01.post3, AC-01.post4"""
    pool, pid, dev, ctx = board
    out = await _seal(pid, ctx)
    assert out["success"] is True and out["status"] == "sealed", out
    [row] = await _rows(pool, pid)
    assert (row["uc_id"], row["repo"], row["commit_sha"], row["sealed_by"]) == ("UC-01", REPO, COMMIT, dev)
    async with pool.acquire() as conn:
        assert abs((await conn.fetchval("SELECT now()") - row["sealed_at"]).total_seconds()) < 60
    assert sorted(json.loads(row["files"]), key=lambda f: f["path"]) == sorted(EXAM, key=lambda f: f["path"])


@pg
async def test_ac01_get_uc_ensena_el_sello(board):
    """contract: AC-01.pre1, AC-01.post5"""
    _pool, pid, dev, ctx = board
    assert await _seals(pid, ctx) == []  # sin sello, get_uc no lo inventa
    await _seal(pid, ctx)
    [seal] = await _seals(pid, ctx)
    assert (seal["repo"], seal["commit"], seal["by"]) == (REPO, COMMIT, dev) and seal["at"]
    assert seal["files"] == {f["kind"]: 1 for f in EXAM}  # cuántos de cada clase, no la lista entera
    assert seal["marks"] == []


# ── AC-02: solo rutas, huellas e identificadores ────────────────────


async def test_ac02_rechaza_lo_que_no_es_una_ruta_una_huella_o_un_identificador():
    """contract: AC-02.pre1, AC-02.post3 — se comprueba antes de abrir el tablero."""
    ok = EXAM[0]
    for files in (
        [{**ok, "content": "Escenario: el total"}],
        [{**ok, "blob": "Escenario: el total"}],
        [{**ok, "blob": "1" * 39}],
        [{**ok, "kind": "otra"}],
        [{**ok, "path": "/Users/ana/tienda/UC-01.feature"}],
        [{**ok, "path": "../otro/UC-01.feature"}],
        [{"path": ok["path"], "kind": ok["kind"]}],
        [ok, ok],
        [{**ok, "path": f"tests/UC-01_{i}.py"} for i in range(5001)],
        [],
    ):
        out = await _seal("Acme/tienda", CTX, files=files)
        assert out["success"] is False and out["code"] == "INVALID_INPUT", (files[:1], out)
        assert "Escenario: el total" not in json.dumps(out, ensure_ascii=False)
    for changes in ({"commit": "main"}, {"repo": "https://github.com/Acme/tienda"}, {"rule_version": ""},
                    {"code_files": ["../fuera.ts"]}, {"reason": "x" * 501}):
        assert (await _seal("Acme/tienda", CTX, **changes))["code"] == "INVALID_INPUT", changes


@pg
async def test_ac02_un_rechazo_no_guarda_nada(board):
    """contract: AC-02.pre1, AC-02.post3"""
    pool, pid, _dev, ctx = board
    assert (await _seal(pid, ctx, files=[{**EXAM[0], "content": "x"}]))["code"] == "INVALID_INPUT"
    assert await _rows(pool, pid) == []


# ── AC-03: el sello que llega tarde ─────────────────────────────────


@pg
async def test_ac03_con_codigo_en_la_rama_el_sello_es_tardio_y_ensena_los_ficheros(board):
    """contract: AC-03.pre1, AC-03.post2"""
    _pool, pid, _dev, ctx = board
    code = [f"src/pagina_{i:02d}.ts" for i in range(30)]
    out = await _seal(pid, ctx, code_files=code)
    assert out["seal"]["marks"] == ["tardío"]
    [seal] = await _seals(pid, ctx)
    assert seal["marks"] == ["tardío"]
    assert seal["code_files"] == code[:20] and seal["code_files_total"] == 30


@pg
async def test_ac03_sin_codigo_no_lleva_la_marca(board):
    """contract: AC-03.pre1, AC-03.post3"""
    _pool, pid, _dev, ctx = board
    await _seal(pid, ctx, code_files=[])
    [seal] = await _seals(pid, ctx)
    assert seal["marks"] == [] and "code_files" not in seal


# ── AC-04: volver a sellar ──────────────────────────────────────────


@pg
async def test_ac04_sin_motivo_se_rechaza_y_el_sello_sigue_siendo_el_que_era(board):
    """contract: AC-04.pre1, AC-04.post1"""
    pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    changed = _with("scripts/ci-local.sh", "9" * 40)
    for reason in (None, "", "   ", "corto"):
        out = await _seal(pid, ctx, files=changed, reason=reason)
        assert out["success"] is False and out["code"] == "REASON_REQUIRED", out
        assert out["seal"]["commit"] == COMMIT  # el que hay
    assert len(await _rows(pool, pid)) == 1


@pg
async def test_ac04_con_motivo_conserva_el_anterior_y_registra_el_nuevo(board):
    """contract: AC-04.pre1, AC-04.post2"""
    pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    [before] = await _rows(pool, pid)
    why = "La prueba esperaba el total sin IVA"
    out = await _seal(pid, ctx, files=_with("scripts/ci-local.sh", "9" * 40), commit="b" * 40, reason=f"  {why} ")
    assert out["status"] == "sealed", out
    first, second = await _rows(pool, pid)
    assert first == before  # el anterior, igual
    assert (second["commit_sha"], second["reason"]) == ("b" * 40, why)
    [seal] = await _seals(pid, ctx)
    assert (seal["commit"], seal["marks"], seal["reason"]) == ("b" * 40, ["repetido"], why)


@pg
async def test_hallazgo_de_la_revision_por_riesgo_otras_mayusculas_son_el_mismo_repositorio(board):
    """Hallazgo de la revisión por riesgo: GitHub no distingue mayúsculas, y volver a sellar pide el motivo igual.

    contract: AC-04.post1, AC-04.post2
    """
    pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    other = REPO.swapcase()
    assert (await _seal(pid, ctx, repo=other))["status"] == "unchanged"
    changed = _with("scripts/ci-local.sh", "9" * 40)
    out = await _seal(pid, ctx, repo=other, files=changed)
    assert out["success"] is False and out["code"] == "REASON_REQUIRED", out
    assert len(await _rows(pool, pid)) == 1
    out = await _seal(pid, ctx, repo=other, files=changed, commit="b" * 40, reason="El CI no lanzaba las pruebas")
    assert out["status"] == "sealed", out
    assert [(r["repo"], r["number"]) for r in await _rows(pool, pid)] == [(REPO, 1), (REPO, 2)]
    [seal] = await _seals(pid, ctx)
    assert (seal["repo"], seal["commit"], seal["marks"]) == (REPO, "b" * 40, ["repetido"])


@pg
async def test_hallazgo_de_la_revision_por_riesgo_dos_sellos_que_ya_estaban_con_otras_mayusculas(board):
    """Hallazgo de la revisión por riesgo: si ya hay sellos con los dos nombres, vale solo el último."""
    pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO uc_exam_seals (project_id, uc_id, repo, number, commit_sha, rule_version, fingerprint, files, criteria)
            SELECT project_id, uc_id, $2, 1, $3, rule_version, fingerprint, files, criteria
            FROM uc_exam_seals WHERE project_id = $1
            """,
            pid, REPO.lower(), "c" * 40,
        )
    [seal] = await _seals(pid, ctx)
    assert seal["commit"] == "c" * 40


# ── AC-05: los criterios cambian después ────────────────────────────


@pg
async def test_ac05_cambiar_el_texto_de_un_criterio_caduca_el_sello(board):
    """contract: AC-05.pre1, AC-05.post1, AC-05.post4"""
    from server.tools.spec_mutations import update_ac

    _pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    await update_ac(pid, "UC-01", "AC-01", ctx, done=True)
    assert (await _seals(pid, ctx))[0]["marks"] == []  # marcarlo como hecho no cambia el examen
    await update_ac(pid, "UC-01", "AC-01", ctx, text="El total queda en 145,20 €")
    [seal] = await _seals(pid, ctx)
    assert seal["marks"] == ["caducado"]
    assert seal["changed_criteria"] == [{"id": "AC-01", "change": "text"}]
    await update_ac(pid, "UC-01", "AC-01", ctx, text=TEXTS[0])
    assert (await _seals(pid, ctx))[0]["marks"] == []  # el mismo examen de antes


@pg
async def test_ac05_anadir_o_retirar_un_criterio_caduca_el_sello(board):
    """contract: AC-05.pre1, AC-05.post2, AC-05.post3"""
    from server.tools.spec_mutations import add_ac, delete_ac

    _pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    await add_ac(pid, "UC-01", "La factura muestra el IVA aparte", ctx)
    [seal] = await _seals(pid, ctx)
    assert seal["marks"] == ["caducado"] and seal["changed_criteria"] == [{"id": "AC-03", "change": "added"}]
    await delete_ac(pid, "UC-01", "AC-02", ctx, reason="El correo lo manda otra UC")
    [seal] = await _seals(pid, ctx)
    assert seal["changed_criteria"] == [{"id": "AC-02", "change": "retired"}, {"id": "AC-03", "change": "added"}]
    # Volver a sellar con sus motivos lo pone al día, aunque los ficheros sean los mismos.
    assert (await _seal(pid, ctx))["code"] == "REASON_REQUIRED"
    assert (await _seal(pid, ctx, reason="Cambiaron los criterios de la UC"))["status"] == "sealed"
    assert (await _seals(pid, ctx))[0]["marks"] == ["repetido"]


# ── Casos límite aceptados (Jesús, 2026-12-24) ──────────────────────


@pg
async def test_sellar_dos_veces_igual(board):
    """Repetir el sello sin cambios devuelve el mismo, sin motivo ni «repetido»: también a la vez."""
    pool, pid, _dev, ctx = board
    a, b = await asyncio.gather(_seal(pid, ctx), _seal(pid, ctx))
    assert sorted([a["status"], b["status"]]) == ["sealed", "unchanged"]
    # Mandan las huellas: el mismo examen en otro commit (un rebase), con el código ya escrito.
    again = await _seal(pid, ctx, commit="b" * 40, files=list(reversed(EXAM)), code_files=["src/total.ts"])
    assert again["success"] is True and again["status"] == "unchanged"
    assert again["seal"]["commit"] == COMMIT and again["seal"]["marks"] == []
    assert len(await _rows(pool, pid)) == 1


@pg
async def test_un_sello_por_repositorio(board):
    """Una UC con dos repositorios lleva un sello en cada uno, sin pedir motivo por el otro."""
    _pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    out = await _seal(pid, ctx, repo="Acme/api", commit="c" * 40, files=EXAM[:1])
    assert out["status"] == "sealed" and out["seal"]["marks"] == []
    assert {(s["repo"], s["commit"]) for s in await _seals(pid, ctx)} == {(REPO, COMMIT), ("Acme/api", "c" * 40)}


@pg
async def test_de_automatico_a_manual_caduca(board):
    """Un criterio sin declarar cuenta como automático: declararlo no caduca, pasarlo a manual sí."""
    from server.tools.spec_mutations import update_ac

    _pool, pid, _dev, ctx = board
    await _seal(pid, ctx)
    await update_ac(pid, "UC-01", "AC-01", ctx, verification="automated_test")
    assert (await _seals(pid, ctx))[0]["marks"] == []
    await update_ac(pid, "UC-01", "AC-01", ctx, verification="manual_test")
    [seal] = await _seals(pid, ctx)
    assert seal["marks"] == ["caducado"]
    assert seal["changed_criteria"] == [{"id": "AC-01", "change": "verification"}]


# ── Lo que no puede romperse ────────────────────────────────────────


async def test_sin_tablero_native_lo_dice():
    out = await _seal("ff", CTX)
    assert out["success"] is False and out["code"] == "EXAM_SEAL_NOT_SUPPORTED"


@pg
async def test_una_uc_que_no_existe(board):
    _pool, pid, _dev, ctx = board
    assert (await _seal(pid, ctx, uc_id="UC-99"))["code"] == "UC_NOT_FOUND"


@pg
async def test_sin_la_tabla_todavia_get_uc_responde_y_sellar_lo_dice(board, monkeypatch):
    """El servidor se despliega al fusionar, antes de aplicar la migración."""
    import asyncpg

    from server.backends.native_backend import NativeBackend

    async def missing(*_args, **_kwargs):
        raise asyncpg.UndefinedTableError('relation "uc_exam_seals" does not exist')

    _pool, pid, _dev, ctx = board
    monkeypatch.setattr(NativeBackend, "get_exam_seals", missing)
    monkeypatch.setattr(NativeBackend, "record_exam_seal", missing)
    detail = await get_uc(pid, "UC-01", ctx)
    assert detail["uc_id"] == "UC-01" and "exam_seals" not in detail
    assert (await _seal(pid, ctx))["code"] == "EXAM_SEALS_NOT_READY"


def test_la_migracion_anade_una_tabla_cerrada_y_tiene_su_copia():
    src = ROOT / "server/db/migrations/0044_uc_exam_seals.sql"
    [twin] = list((ROOT / "supabase/migrations").glob("*_uc_exam_seals.sql"))
    assert src.read_bytes() == twin.read_bytes()
    sql = src.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS uc_exam_seals" in sql and "ENABLE ROW LEVEL SECURITY" in sql
    # Solo añade su tabla: ninguna sentencia de datos ni cambios en otra.
    assert not re.search(r"^\s*(UPDATE|DELETE|INSERT|TRUNCATE)\b", sql, re.MULTILINE | re.IGNORECASE)
    assert set(re.findall(r"ALTER TABLE (\S+)", sql)) == {"public.uc_exam_seals"}
