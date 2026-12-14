"""US-165 · UC-16504: el registro de las migraciones aplicadas en producción.

``supabase/migrations/<versión>_specbox_aplicadas.sql`` crea ``supabase_migrations.specbox_aplicadas``, la tabla en
la que ``specbox-local registro iniciar`` marca la cadena reconciliada y ``specbox-local aplicar`` apunta cada
migración ensayada que llega a producción. Solo existe en la cadena de Supabase (no es esquema del tablero), así que
aquí se aplica dentro de una transacción que se deshace; sobre la cadena entera (una instancia de specbox-local, como
producción tras ``registro iniciar``) ya está, y las aserciones miran la tabla tal como la deja la cadena.

- Una fila por migración (repo, ruta): la segunda de la misma migración choca con la clave, que es lo que deja a una
  de dos ``aplicar`` a la vez con «ya aplicada» (caso 21).
- La ruta es relativa a su repo, nunca una ruta del Mac (caso 28); la huella es un sha256; el origen, «reconciliada»
  o «aplicar», y una aplicada lleva siempre su recibo.
- La fecha la pone la base (caso 26): el INSERT no la lleva.
- Nadie más que postgres: anon, authenticated y service_role no tienen nada sobre el esquema ni sobre la tabla, y la
  tabla lleva RLS.
"""

from __future__ import annotations

import json
from pathlib import Path

import asyncpg
import pytest

from server.db.migration_twins import load_manifest
from tests._native_db import DSN, reachable

_PG_OK, _PG_SKIP_REASON = reachable()
pytestmark = pytest.mark.skipif(not _PG_OK, reason=_PG_SKIP_REASON)

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS = sorted((ROOT / "supabase" / "migrations").glob("*_specbox_aplicadas.sql"))
TABLE = "supabase_migrations.specbox_aplicadas"
OTHER_ROLES = ("anon", "authenticated", "service_role")
HUELLA = "a" * 64
RECIBO = json.dumps({"version": 2, "huella": HUELLA})


def test_una_sola_migracion_declarada_solo_de_supabase() -> None:
    assert len(MIGRATIONS) == 1, MIGRATIONS
    manifest = load_manifest(ROOT / "server" / "db" / "migration_twins.yaml")
    assert MIGRATIONS[0].name in manifest
    assert "specbox_aplicadas" in manifest[MIGRATIONS[0].name] or "registro" in manifest[MIGRATIONS[0].name]
    # Se aplica en una transacción (psql -1) en local y en producción: no abre ni cierra la suya.
    text = MIGRATIONS[0].read_text(encoding="utf-8").upper()
    for word in ("BEGIN;", "COMMIT;", "ROLLBACK;", "CONCURRENTLY"):
        assert word not in text, word


@pytest.fixture
async def conn():
    """Una conexión con la tabla del registro, dentro de una transacción que se deshace."""
    connection = await asyncpg.connect(DSN)
    tr = connection.transaction()
    await tr.start()
    try:
        if not await connection.fetchval(f"SELECT to_regclass('{TABLE}') IS NOT NULL"):
            await connection.execute(MIGRATIONS[0].read_text(encoding="utf-8"))
        yield connection
    finally:
        await tr.rollback()
        await connection.close()


async def _insert(conn: asyncpg.Connection, **row) -> None:
    values = {
        "repo": "engine",
        "ruta": "supabase/migrations/20990101000000_x.sql",
        "huella": HUELLA,
        "origen": "reconciliada",
    }
    values.update(row)
    cols = ", ".join(values)
    params = ", ".join(f"${i}" for i in range(1, len(values) + 1))
    await conn.execute(f"INSERT INTO {TABLE} ({cols}) VALUES ({params})", *values.values())


async def _fails(conn: asyncpg.Connection, error: type[Exception], **row) -> None:
    tr = conn.transaction()
    await tr.start()
    try:
        with pytest.raises(error):
            await _insert(conn, **row)
    finally:
        await tr.rollback()


async def test_columnas_y_clave(conn: asyncpg.Connection) -> None:
    cols = {
        r["column_name"]: (r["data_type"], r["is_nullable"])
        for r in await conn.fetch(
            "SELECT column_name, data_type, is_nullable FROM information_schema.columns "
            "WHERE table_schema = 'supabase_migrations' AND table_name = 'specbox_aplicadas'"
        )
    }
    assert cols == {
        "repo": ("text", "NO"),
        "ruta": ("text", "NO"),
        "huella": ("text", "NO"),
        "aplicada_en": ("timestamp with time zone", "NO"),
        "origen": ("text", "NO"),
        "recibo": ("jsonb", "YES"),
    }
    pk = await conn.fetchval(
        "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'p'", TABLE
    )
    assert pk == "PRIMARY KEY (repo, ruta)"


async def test_dos_veces_la_misma_migracion_choca_con_la_clave(conn: asyncpg.Connection) -> None:
    await _insert(conn)
    await _fails(conn, asyncpg.UniqueViolationError)
    await _insert(conn, repo="cloud")  # la misma ruta en otro repo es otra migración


@pytest.mark.parametrize(
    "row",
    [
        {"repo": "site"},
        {"ruta": "/Users/alguien/repositorios/specbox-engine/supabase/migrations/x.sql"},
        {"ruta": "supabase/migrations/../../x.sql"},
        {"ruta": "supabase/migrations/x.txt"},
        {"huella": "A" * 64},
        {"huella": "a" * 63},
        {"origen": "a mano"},
        {"origen": "aplicar"},  # una aplicada lleva siempre su recibo
        {"origen": "aplicar", "recibo": "[]"},
    ],
)
async def test_lo_que_no_es_un_registro_valido_no_entra(conn: asyncpg.Connection, row: dict) -> None:
    await _fails(conn, asyncpg.CheckViolationError, **row)


async def test_una_aplicada_lleva_su_recibo(conn: asyncpg.Connection) -> None:
    await _insert(conn, origen="aplicar", recibo=RECIBO)
    recibo = await conn.fetchval(f"SELECT recibo->>'huella' FROM {TABLE}")
    assert recibo == HUELLA


async def test_la_fecha_la_pone_la_base(conn: asyncpg.Connection) -> None:
    await _insert(conn)
    aplicada, ahora = await conn.fetchrow(f"SELECT aplicada_en, now() FROM {TABLE}")
    assert aplicada == ahora


async def test_solo_postgres_lo_lee_y_lo_escribe(conn: asyncpg.Connection) -> None:
    assert await conn.fetchval("SELECT relrowsecurity FROM pg_class WHERE oid = $1::regclass", TABLE)
    roles = [r for r in OTHER_ROLES if await conn.fetchval("SELECT 1 FROM pg_roles WHERE rolname = $1", r)]
    assert roles, "la base de pruebas es la imagen de producción: trae anon, authenticated y service_role"
    for role in [*roles, "public"]:
        assert not await conn.fetchval("SELECT has_schema_privilege($1, 'supabase_migrations', 'USAGE')", role), role
        for privilege in ("SELECT", "INSERT", "UPDATE", "DELETE"):
            assert not await conn.fetchval("SELECT has_table_privilege($1, $2, $3)", role, TABLE, privilege), (
                role,
                privilege,
            )
