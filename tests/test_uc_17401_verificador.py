"""UC-17401 (US-174) — el verificador pide su alta y el servidor recibe sus recibos.

``register_verifier`` guarda la clave pública de un equipo como «pendiente»: la autoriza una persona en el
panel, nunca una tool. ``submit_receipt`` solo guarda un recibo firmado con una clave autorizada en ese
proyecto. La orden que crea la clave tiene sus pruebas en packages/specbox-cli/test/uc-17401-alta.test.mjs.

El contrato de cada criterio está en .quality/evidence/UC-17401/acceptance/contract.json. Las pruebas con
base se saltan si no hay Postgres. Las claves se crean al ejecutar: ninguna va en el repositorio.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from tests.test_spec_gate_start_uc import CTX, _cleanup, _native_board, pg

ROOT = Path(__file__).resolve().parent.parent
REPO = "Acme/tienda"
COMMIT = "a" * 40
TEXTS = ["El total queda en 120,00 €", "El recibo aparece en el correo del cliente"]


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class Machine:
    """Un equipo con su clave: la pública como la manda la CLI (32 bytes en base64url) y la firma."""

    def __init__(self) -> None:
        self._key = Ed25519PrivateKey.generate()
        raw = self._key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
        self.public_key = b64url(raw)
        self.fingerprint = hashlib.sha256(raw).hexdigest()

    def sign(self, text: str) -> str:
        return b64url(self._key.sign(text.encode("utf-8")))


def receipt_of(board: str, machine: Machine, **changes) -> dict:
    """Un recibo en verde de UC-01 como lo escribe la CLI. ``changes`` cambia campos."""
    started = datetime.now(timezone.utc) - timedelta(minutes=5)
    return {
        "format": 1,
        "board_id": board,
        "uc_id": "UC-01",
        "repo": REPO,
        "commit": COMMIT,
        "verifier": machine.fingerprint,
        "started_at": started.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "duration_s": 271.4,
        "version": "6.62.0",
        "result": "green",
        "blocks": [{"name": "secretos", "state": "ok", "seconds": 3}, {"name": "aceptacion", "state": "ok", "seconds": 90}],
        "criteria": [
            {"id": f"AC-0{i}", "text_hash": hashlib.sha256(text.encode()).hexdigest(), "result": "passed",
             "scenarios": [{"name": f"El criterio {i} se cumple", "result": "passed"}]}
            for i, text in enumerate(TEXTS, 1)
        ],
        "exam": {
            "rule_version": "2026-12-24.2",
            "files": [{"path": "tests/acceptance/features/UC-01.feature", "blob": "1" * 40, "kind": "pruebas_de_la_uc"}],
            "from_base": [],
            "on_github": False,
        },
        "neighbors": [{"name": "tienda_api", "repo": "Acme/tienda_api", "commit": "b" * 40, "branch": "main"}],
        **changes,
    }


async def _register(board: str, ctx, machine: Machine, name: str = "Mac de pruebas") -> dict:
    from server.tools.recibo import register_verifier  # dentro: sin el código, falla la prueba y no la recogida

    return await register_verifier(board, machine.public_key, name, ctx=ctx)


async def _submit(board: str, ctx, machine: Machine, receipt: dict | None = None, **changes) -> dict:
    from server.tools.recibo import submit_receipt

    text = json.dumps(receipt or receipt_of(board, machine), ensure_ascii=False)
    args = {"uc_id": "UC-01", "repo": REPO, "receipt": text, "signature": machine.sign(text),
            "fingerprint": machine.fingerprint, **changes}
    return await submit_receipt(board, ctx=ctx, **args)


async def _set_state(pool, board: str, dev: str, state: str) -> None:
    """Lo que hace el panel: autorizar, o autorizar y revocar después."""
    async with pool.acquire() as conn:
        await conn.execute(
            "UPDATE verifiers SET state = 'authorized', authorized_by = $2, authorized_at = now() "
            "WHERE project_id = $1 AND state = 'pending'", board, dev)
        if state == "revoked":
            await conn.execute(
                "UPDATE verifiers SET state = 'revoked', revoked_by = $2, revoked_at = now() WHERE project_id = $1",
                board, dev)


async def _rows(pool, table: str, board: str) -> list[dict]:
    async with pool.acquire() as conn:
        return [dict(r) for r in await conn.fetch(f"SELECT * FROM {table} WHERE project_id = $1", board)]


async def _marked(pool, board: str) -> int:
    async with pool.acquire() as conn:
        return await conn.fetchval(
            "SELECT count(*) FROM acceptance_criteria WHERE project_id = $1 AND (done OR meta ? 'evidence' "
            "OR meta ? 'verdict')", board)


@pytest.fixture
async def board(monkeypatch, tmp_path):
    """Un tablero native con UC-01 y dos criterios: (pool, proyecto, developer, contexto)."""
    pool, pid, dev, _token, ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        yield pool, pid, dev, ctx
    finally:
        await _cleanup(pool, pid, dev)


# ── AC-01: el alta ──────────────────────────────────────────────────


@pg
async def test_ac01_guarda_la_clave_publica_el_equipo_quien_cuando_y_pendiente(board):
    """contract: AC-01.pre1, AC-01.post2, AC-01.post3"""
    pool, pid, dev, ctx = board
    machine = Machine()
    out = await _register(pid, ctx, machine, "  Mac mini del estudio ")
    assert out["success"] is True and out["created"] is True, out
    assert (out["verifier"]["state"], out["verifier"]["name"]) == ("pending", "Mac mini del estudio")
    assert out["verifier"]["fingerprint"] == machine.fingerprint
    [row] = await _rows(pool, "verifiers", pid)
    assert (row["public_key"], row["fingerprint"]) == (machine.public_key, machine.fingerprint)
    assert (row["name"], row["state"], row["requested_by"]) == ("Mac mini del estudio", "pending", dev)
    assert (row["authorized_by"], row["revoked_by"]) == (None, None)
    async with pool.acquire() as conn:
        assert abs((await conn.fetchval("SELECT now()") - row["requested_at"]).total_seconds()) < 60


@pg
@pytest.mark.parametrize("state", ["pending", "authorized", "revoked"])
async def test_ac01_repetir_el_alta_no_cambia_el_estado(board, state):
    """contract: AC-01.pre1, AC-01.post4, AC-04.post2"""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    if state != "pending":
        await _set_state(pool, pid, dev, state)
    before = await _rows(pool, "verifiers", pid)
    out = await _register(pid, ctx, machine, "Otro nombre")
    assert (out["success"], out["created"], out["verifier"]["state"]) == (True, False, state), out
    assert await _rows(pool, "verifiers", pid) == before


async def test_ac01_rechaza_una_clave_o_un_nombre_que_no_valen():
    """contract: AC-01.pre1, AC-01.post2 — se comprueba antes de abrir el tablero."""
    from server.tools.recibo import register_verifier

    good = Machine().public_key
    for key, name in (("", "Mac"), ("no es una clave", "Mac"), (good[:-3], "Mac"), (good + "AAAA", "Mac"),
                      (b64url(b"x" * 33), "Mac"), (good, "   "), (good, "x" * 81), (good, "Mac\nautorizado")):
        out = await register_verifier("Acme/tienda", key, name, ctx=CTX)
        assert out["success"] is False and out["code"] == "INVALID_INPUT", (key, name, out)


# ── AC-02: una clave que no está autorizada ─────────────────────────


@pg
@pytest.mark.parametrize("state,code", [
    ("pending", "VERIFIER_PENDING"), ("revoked", "VERIFIER_REVOKED"), (None, "VERIFIER_UNKNOWN"),
])
async def test_ac02_rechaza_el_recibo_y_no_marca_nada(board, state, code):
    """contract: AC-02.pre1, AC-02.post1, AC-02.post2"""
    pool, pid, dev, ctx = board
    machine = Machine()
    if state:
        await _register(pid, ctx, machine)
    if state == "revoked":
        await _set_state(pool, pid, dev, "revoked")
    out = await _submit(pid, ctx, machine)
    assert out["success"] is False and out["code"] == code, out
    assert out["error"], "el motivo"
    assert await _rows(pool, "uc_receipts", pid) == []
    assert await _marked(pool, pid) == 0


@pg
async def test_ac02_el_mismo_recibo_con_la_clave_autorizada_si_se_guarda(board):
    """contract: AC-02.pre1, AC-02.post1 — el rechazo es por la clave, no por otra cosa."""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    receipt = receipt_of(pid, machine)
    assert (await _submit(pid, ctx, machine, receipt))["code"] == "VERIFIER_PENDING"
    await _set_state(pool, pid, dev, "authorized")
    out = await _submit(pid, ctx, machine, receipt)
    assert out["success"] is True and out["status"] == "saved", out
    [row] = await _rows(pool, "uc_receipts", pid)
    assert json.loads(row["body"]) == receipt  # el texto firmado, tal cual
    assert (row["uc_id"], row["repo"], row["commit_sha"], row["green"]) == ("UC-01", REPO, COMMIT, True)
    assert (row["verifier"], row["sent_by"]) == (machine.fingerprint, dev)


@pg
async def test_ac02_autorizada_en_un_proyecto_es_desconocida_en_otro(board, monkeypatch, tmp_path):
    """contract: AC-02.pre1, AC-02.post3"""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    _pool, other, other_dev, _token, other_ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        assert (await _submit(other, other_ctx, machine))["code"] == "VERIFIER_UNKNOWN"
        # Y si allí también lo autorizan, el recibo del primero sigue sin valer: lleva su tablero dentro.
        await _register(other, other_ctx, machine)
        await _set_state(pool, other, other_dev, "authorized")
        out = await _submit(other, other_ctx, machine, receipt_of(pid, machine))
        assert out["code"] == "RECEIPT_OF_ANOTHER_BOARD", out
        assert await _rows(pool, "uc_receipts", other) == []
    finally:
        await _cleanup(pool, other, other_dev)


@pg
async def test_ac02_una_firma_que_no_es_de_ese_texto_o_de_esa_clave_no_vale(board):
    """contract: AC-02.pre1, AC-02.post2"""
    pool, pid, dev, ctx = board
    machine, other = Machine(), Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    text = json.dumps(receipt_of(pid, machine))
    for changes in (
        {"signature": other.sign(text)},
        {"signature": machine.sign(text), "receipt": text.replace('"green"', '"red"')},
        {"signature": machine.sign(text), "receipt": text + " "},
        {"signature": "AAAA"},
    ):
        out = await _submit(pid, ctx, machine, **{"receipt": text, **changes})
        assert out["success"] is False and out["code"] == "SIGNATURE_INVALID", (changes, out)
    assert await _rows(pool, "uc_receipts", pid) == []


@pg
async def test_ac02_un_recibo_firmado_que_no_es_lo_que_dice_no_se_guarda(board):
    """contract: AC-02.pre1, AC-02.post2 — la firma vale, pero no para esta UC, este repositorio o este formato."""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    good = receipt_of(pid, machine)
    future = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat().replace("+00:00", "Z")
    leak = [{**good["criteria"][0], "message": "esperaba 120 y salió 119"}]
    for changes, code in (
        ({"uc_id": "UC-02"}, "RECEIPT_OF_ANOTHER_UC"),
        ({"repo": "Acme/otra"}, "RECEIPT_OF_ANOTHER_REPO"),
        ({"started_at": future}, "RECEIPT_INVALID"),
        ({"format": 2}, "RECEIPT_INVALID"),
        ({"commit": "main"}, "RECEIPT_INVALID"),
        ({"result": "casi"}, "RECEIPT_INVALID"),
        ({"verifier": "0" * 64}, "RECEIPT_INVALID"),
        ({"criteria": leak}, "RECEIPT_INVALID"),
        ({"criteria": [good["criteria"][0]] * 2}, "RECEIPT_INVALID"),
        ({"salida": "lo que escribió la prueba"}, "RECEIPT_INVALID"),
    ):
        out = await _submit(pid, ctx, machine, {**good, **changes})
        assert out["success"] is False and out["code"] == code, (changes, out)
        assert "salió 119" not in json.dumps(out, ensure_ascii=False)
    assert await _rows(pool, "uc_receipts", pid) == []


@pg
async def test_ac02_reenviar_no_repite_la_fila_y_uno_anterior_no_adelanta(board):
    """contract: AC-02.pre1, AC-02.post2"""
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    receipt = receipt_of(pid, machine)
    older = {**receipt, "started_at": "2026-12-25T10:00:00.000Z"}
    assert (await _submit(pid, ctx, machine, receipt))["status"] == "saved"
    assert (await _submit(pid, ctx, machine, receipt))["status"] == "unchanged"
    # El nombre del repositorio no distingue mayúsculas, como en GitHub.
    for late in (older, {**older, "repo": "acme/TIENDA"}):
        out = await _submit(pid, ctx, machine, late, repo=late["repo"])
        assert out["success"] is False and out["code"] == "RECEIPT_SUPERSEDED", out
    assert len(await _rows(pool, "uc_receipts", pid)) == 1


@pytest.mark.parametrize("repo", ["Acme/tienda", "acme/tienda"])
def test_ac02_una_firma_de_node_se_comprueba_igual_en_el_servidor(repo):
    """contract: AC-02.pre1, AC-02.post1 — el mismo vector que usa la prueba de la CLI (la clave privada no existe ya)."""
    from server.recibo import fingerprint_of, signature_is_valid

    vector = json.loads((ROOT / "packages/specbox-cli/test/fixtures/uc-17401-vector.json").read_text(encoding="utf-8"))
    assert fingerprint_of(vector["public_key"]) == vector["fingerprint"]
    text = vector["text"].replace("Acme/tienda", repo)
    assert signature_is_valid(vector["public_key"], text, vector["signature"]) is (repo == "Acme/tienda")


# ── AC-04: ninguna tool autoriza ────────────────────────────────────


@pg
async def test_ac04_el_alta_y_el_rechazo_mandan_al_panel_con_su_enlace(board):
    """contract: AC-04.pre1, AC-04.post1"""
    pool, pid, dev, ctx = board
    machine = Machine()
    link = f"https://cloud.specbox.build/projects/{pid}?ver=verificadores"
    out = await _register(pid, ctx, machine)
    assert out["authorize_url"] == link and "panel" in out["message"], out
    rejected = await _submit(pid, ctx, machine)
    assert (rejected["code"], rejected["authorize_url"]) == ("VERIFIER_PENDING", link)
    assert (await _submit(pid, ctx, Machine()))["authorize_url"] == link
    await _set_state(pool, pid, dev, "authorized")
    assert "authorize_url" not in await _register(pid, ctx, machine)


@pg
async def test_ac04_ni_el_alta_ni_un_recibo_cambian_el_estado(board):
    """contract: AC-04.pre1, AC-04.post2"""
    pool, pid, _dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    before = await _rows(pool, "verifiers", pid)
    await _register(pid, ctx, machine, "authorized")
    await _submit(pid, ctx, machine)
    await _submit(pid, ctx, machine, {**receipt_of(pid, machine), "state": "authorized"})
    assert await _rows(pool, "verifiers", pid) == before


def test_ac04_ninguna_orden_del_servidor_escribe_otro_estado():
    """contract: AC-04.pre1, AC-04.post2 — solo el panel autoriza y revoca: el servidor solo añade pendientes."""
    write = re.compile(r"(INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE)\s+(?:TABLE\s+)?(?:public\.)?verifiers\b[^\"]*", re.I)
    found = [
        (path.relative_to(ROOT).as_posix(), statement.group(0))
        for path in (ROOT / "server").rglob("*.py")
        for statement in write.finditer(path.read_text(encoding="utf-8"))
    ]
    assert len(found) == 1, found
    assert found[0][1].upper().startswith("INSERT") and "DO NOTHING" in found[0][1]
    assert "state" not in found[0][1] and "authorized" not in found[0][1]


# ── Casos límite aceptados y lo que no puede romperse ───────────────


@pg
async def test_no_miembro(board, monkeypatch, tmp_path):
    """Caso 3 del plan: quien no es miembro del proyecto no puede pedir el alta."""
    from server.coordination.identity import ForbiddenError

    pool, pid, _dev, _ctx = board
    _pool, other, other_dev, _token, other_ctx = await _native_board(monkeypatch, tmp_path, criteria={"UC-01": TEXTS})
    try:
        with pytest.raises(ForbiddenError):
            await _register(pid, other_ctx, Machine())
        assert await _rows(pool, "verifiers", pid) == []
    finally:
        await _cleanup(pool, other, other_dev)


async def test_sin_tablero_native_lo_dice():
    machine = Machine()
    assert (await _register("ff", CTX, machine))["code"] == "RECEIPTS_NOT_SUPPORTED"
    assert (await _submit("ff", CTX, machine))["code"] == "RECEIPTS_NOT_SUPPORTED"


@pg
async def test_una_base_sin_la_migracion_lo_dice(board, monkeypatch):
    import asyncpg

    from server.backends.native_backend import NativeBackend

    async def missing(*_args, **_kwargs):
        raise asyncpg.UndefinedTableError('relation "verifiers" does not exist')

    _pool, pid, _dev, ctx = board
    for method in ("register_verifier", "get_verifier", "record_receipt"):
        monkeypatch.setattr(NativeBackend, method, missing)
    machine = Machine()
    assert (await _register(pid, ctx, machine))["code"] == "RECEIPTS_NOT_READY"
    assert (await _submit(pid, ctx, machine))["code"] == "RECEIPTS_NOT_READY"


@pg
async def test_las_tablas_y_la_vista_estan_cerradas_a_los_roles_sin_privilegios(board):
    pool, *_ = board
    async with pool.acquire() as conn:
        for table in ("verifiers", "uc_receipts"):
            assert await conn.fetchval("SELECT relrowsecurity FROM pg_class WHERE relname = $1", table)
        options = await conn.fetchval("SELECT reloptions FROM pg_class WHERE relname = 'v_ac_machine_receipt'")
        assert "security_invoker=on" in (options or [])
        for role in await conn.fetch("SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')"):
            for table in ("verifiers", "uc_receipts", "v_ac_machine_receipt"):
                assert not await conn.fetchval("SELECT has_table_privilege($1, $2, 'SELECT')", role["rolname"], table)
        public = await conn.fetchval(
            "SELECT count(*) FROM information_schema.role_table_grants WHERE grantee = 'PUBLIC' "
            "AND table_name IN ('verifiers', 'uc_receipts', 'v_ac_machine_receipt')")
        assert public == 0


# ── La regla de «firmado»: una vista, la que leerán el servidor y el panel ──


async def _signed(pool, board: str) -> dict[str, bool]:
    async with pool.acquire() as conn:
        rows = await conn.fetch("SELECT ac_id, signed FROM v_ac_machine_receipt WHERE project_id = $1", board)
    return {r["ac_id"]: r["signed"] for r in rows}


@pg
async def test_la_vista_cuenta_el_ultimo_recibo_de_cada_repositorio(board):
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine)
    await _set_state(pool, pid, dev, "authorized")
    async with pool.acquire() as conn:
        hashes = [await conn.fetchval("SELECT ac_text_hash($1)", text) for text in TEXTS]
    minutes = iter(range(60, 0, -1))

    async def send(repo: str, results: tuple[str, str], result: str = "green") -> None:
        at = (datetime.now(timezone.utc) - timedelta(minutes=next(minutes))).isoformat().replace("+00:00", "Z")
        criteria = [{"id": f"AC-0{i}", "text_hash": hashes[i - 1], "result": r, "scenarios": []}
                    for i, r in enumerate(results, 1)]
        receipt = receipt_of(pid, machine, repo=repo, started_at=at, result=result, criteria=criteria)
        out = await _submit(pid, ctx, machine, receipt, repo=repo)
        assert out["success"], out

    assert await _signed(pool, pid) == {"AC-01": False, "AC-02": False}
    await send(REPO, ("passed", "no_test"))
    assert await _signed(pool, pid) == {"AC-01": True, "AC-02": False}
    # Otro repositorio: basta con que pase en uno y no falle en el otro.
    await send("Acme/tienda_api", ("no_test", "passed"))
    assert await _signed(pool, pid) == {"AC-01": True, "AC-02": True}
    await send("Acme/tienda_api", ("failed", "passed"), "red")
    assert await _signed(pool, pid) == {"AC-01": False, "AC-02": False}
    # Manda el último de cada uno, también si el anterior estaba en verde.
    await send("Acme/tienda_api", ("no_test", "passed"))
    await send(REPO, ("passed", "no_test"), "red")
    assert await _signed(pool, pid) == {"AC-01": False, "AC-02": True}
    await send(REPO, ("passed", "no_test"))
    # Revocar después no toca lo firmado; reescribir el criterio, sí. Los espacios no cuentan.
    await _set_state(pool, pid, dev, "revoked")
    assert await _signed(pool, pid) == {"AC-01": True, "AC-02": True}
    async with pool.acquire() as conn:
        update = "UPDATE acceptance_criteria SET text = $2 WHERE project_id = $1 AND ac_id = $3"
        await conn.execute(update, pid, TEXTS[0].replace(" ", "  ") + "\n", "AC-01")
        await conn.execute(update, pid, TEXTS[1] + " y en su ficha", "AC-02")
    assert await _signed(pool, pid) == {"AC-01": True, "AC-02": False}


@pg
async def test_la_vista_dice_que_equipo_que_commit_y_cuando(board):
    pool, pid, dev, ctx = board
    machine = Machine()
    await _register(pid, ctx, machine, "Mac mini del estudio")
    await _set_state(pool, pid, dev, "authorized")
    async with pool.acquire() as conn:
        hashes = [await conn.fetchval("SELECT ac_text_hash($1)", text) for text in TEXTS]
    good = receipt_of(pid, machine)
    receipt = {**good, "criteria": [{**c, "text_hash": h} for c, h in zip(good["criteria"], hashes, strict=True)]}
    assert (await _submit(pid, ctx, machine, receipt))["success"]
    async with pool.acquire() as conn:
        row = dict(await conn.fetchrow(
            "SELECT * FROM v_ac_machine_receipt WHERE project_id = $1 AND ac_id = 'AC-01'", pid))
    assert (row["uc_id"], row["signed"], row["machine"]) == ("UC-01", True, "Mac mini del estudio")
    assert (row["repo"], row["commit_sha"], row["verifier"]) == (REPO, COMMIT, machine.fingerprint)
    assert row["signed_at"] is not None
