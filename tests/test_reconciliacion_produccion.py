"""UC-16102 (US-161): lo que el tablero tenía solo en la base de producción vuelve al repo.

Prueba la migración ``0042_reconciliacion_produccion.sql`` contra un Postgres de verdad:

- AC-01: con el índice ``engine_release_one_current``, marcar una segunda versión como actual falla
  por la restricción de unicidad.
- AC-02: la clave primaria de ``uc_reservations`` se llama ``uc_reservations_pkey``.
- AC-03: ``public.rls_auto_enable()`` existe, con su texto, y solo la ejecutan su dueño y
  ``service_role``.
- AC-05: con dos versiones marcadas como actuales, la migración falla con un mensaje que dice
  cuántas hay y qué hacer, y no cambia ninguna fila.
- Casos límite aceptados en el plan de US-161: reaplicada no cambia nada, la función queda sin
  disparador de eventos y anon y authenticated no la ejecutan.

``engine_release`` solo existe en la cadena de ``supabase/migrations`` (tablas del site). Los roles de
Supabase ya vienen en la imagen de producción con la que prueba el CI local (UC-16205), pero no en el
Postgres de desarrollo (``docker-compose.dev.yml``): las pruebas que los necesitan los crean si faltan,
dentro de una transacción que se deshace, así que la base compartida queda como estaba.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import asyncpg
import pytest

from server.db.migrate import apply_migrations
from server.db.pool import close_pool, init_pool
from tests._native_db import DSN, reachable

_ok, _reason = reachable()
if not _ok:
    pytest.skip(_reason, allow_module_level=True)

RAIZ = Path(__file__).resolve().parents[1]
MIGRACION = RAIZ / "server" / "db" / "migrations" / "0042_reconciliacion_produccion.sql"

# La huella del cuerpo de public.rls_auto_enable() en producción (md5 de prosrc), leída el
# 2026-12-12. Es la función que Supabase crea para activar la RLS en las tablas nuevas de public.
HUELLA_RLS_AUTO_ENABLE = "99be20677b456ea8d3be47bdd44fb369"

ROLES_SUPABASE = """
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;
"""

ENGINE_RELEASE = """
CREATE TABLE IF NOT EXISTS public.engine_release (
    version    text PRIMARY KEY,
    is_current boolean NOT NULL DEFAULT false
);
"""

HUELLA = """
SELECT 'funcion', md5(pg_get_functiondef(p.oid)) || ' ' || coalesce(p.proacl::text, '')
  FROM pg_proc p WHERE p.oid = to_regprocedure('public.rls_auto_enable()')
UNION ALL
SELECT 'indice', pg_get_indexdef(to_regclass('public.engine_release_one_current'))
UNION ALL
SELECT 'clave', string_agg(conname, ',' ORDER BY conname)
  FROM pg_constraint WHERE conrelid = 'public.uc_reservations'::regclass AND contype = 'p'
UNION ALL
SELECT 'filas', string_agg(version || '=' || is_current, ',' ORDER BY version) FROM public.engine_release
"""


def _sql() -> str:
    return MIGRACION.read_text(encoding="utf-8")


@pytest.fixture
async def conn():
    """Una conexión a la base con las migraciones del engine aplicadas (0042 incluida)."""
    pg = await init_pool(dsn=DSN)
    await apply_migrations(pg)
    try:
        async with pg.acquire() as c:
            yield c
    finally:
        await close_pool()


async def _con_supabase(c: asyncpg.Connection) -> None:
    """Roles de Supabase, engine_release y la 0042 otra vez, dentro de la transacción abierta."""
    await c.execute(ROLES_SUPABASE)
    await c.execute(ENGINE_RELEASE)
    await c.execute(_sql())


async def test_segunda_version_actual_falla_por_unicidad(conn):
    """AC-01: dos versiones actuales chocan con engine_release_one_current."""
    tx = conn.transaction()
    await tx.start()
    try:
        await _con_supabase(conn)
        await conn.execute("DELETE FROM public.engine_release")
        await conn.execute("INSERT INTO public.engine_release (version, is_current) VALUES ('9.0.0', true)")
        with pytest.raises(asyncpg.UniqueViolationError) as e:
            await conn.execute("INSERT INTO public.engine_release (version, is_current) VALUES ('9.0.1', true)")
        assert "engine_release_one_current" in str(e.value)
    finally:
        await tx.rollback()


async def test_clave_primaria_de_reservas_con_su_nombre(conn):
    """AC-02: la clave primaria de uc_reservations se llama como en producción."""
    nombres = await conn.fetch(
        "SELECT conname FROM pg_constraint WHERE conrelid = 'public.uc_reservations'::regclass AND contype = 'p'"
    )
    assert [r["conname"] for r in nombres] == ["uc_reservations_pkey"]
    assert await conn.fetchval("SELECT to_regclass('public.uc_claims_pkey')") is None


async def test_funcion_rls_auto_enable_con_permisos_de_produccion(conn):
    """AC-03: la función existe con su texto y solo la ejecutan su dueño y service_role."""
    fila = await conn.fetchrow(
        "SELECT md5(prosrc) AS huella, prosecdef, prorettype::regtype::text AS devuelve, proconfig,"
        " proowner::regrole::text AS dueno"
        " FROM pg_proc WHERE oid = to_regprocedure('public.rls_auto_enable()')"
    )
    assert fila is not None, "falta public.rls_auto_enable()"
    assert fila["huella"] == HUELLA_RLS_AUTO_ENABLE
    assert fila["prosecdef"] is True
    assert fila["devuelve"] == "event_trigger"
    assert fila["proconfig"] == ["search_path=pg_catalog"]
    tx = conn.transaction()
    await tx.start()
    try:
        await _con_supabase(conn)
        acl = await conn.fetchval(
            "SELECT array_agg(DISTINCT coalesce(nullif(a.grantee::regrole::text, '-'), 'PUBLIC'))"
            " FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = 'public.rls_auto_enable()'::regprocedure"
        )
        assert sorted(acl) == sorted([fila["dueno"], "service_role"])
    finally:
        await tx.rollback()


async def test_dos_versiones_actuales_falla_con_mensaje(conn):
    """AC-05: con dos versiones actuales, falla diciendo cuántas y qué hacer, sin tocar filas."""
    tx = conn.transaction()
    await tx.start()
    try:
        await conn.execute(ROLES_SUPABASE)
        await conn.execute(ENGINE_RELEASE)
        await conn.execute("DROP INDEX IF EXISTS public.engine_release_one_current")
        await conn.execute("DELETE FROM public.engine_release")
        await conn.execute(
            "INSERT INTO public.engine_release (version, is_current) VALUES ('9.0.0', true), ('9.0.1', true)"
        )
        antes = await conn.fetch("SELECT version, is_current FROM public.engine_release ORDER BY version")
        sp = conn.transaction()
        await sp.start()
        with pytest.raises(asyncpg.RaiseError) as e:
            await conn.execute(_sql())
        await sp.rollback()
        assert "2 versiones marcadas como actuales" in str(e.value)
        assert "is_current" in (e.value.hint or "")
        despues = await conn.fetch("SELECT version, is_current FROM public.engine_release ORDER BY version")
        assert despues == antes
        assert await conn.fetchval("SELECT to_regclass('public.engine_release_one_current')") is None
    finally:
        await tx.rollback()


async def test_reaplicada_no_cambia_nada(conn):
    """Caso límite: reaplicada donde el índice y el nombre ya existen, no falla ni cambia nada."""
    tx = conn.transaction()
    await tx.start()
    try:
        await _con_supabase(conn)
        await conn.execute("DELETE FROM public.engine_release")
        await conn.execute("INSERT INTO public.engine_release (version, is_current) VALUES ('9.0.0', true)")
        antes = await conn.fetch(HUELLA)
        await conn.execute(_sql())
        despues = await conn.fetch(HUELLA)
        assert [tuple(r) for r in despues] == [tuple(r) for r in antes]
        assert all(r[1] for r in antes), f"falta algo en la huella: {antes}"
    finally:
        await tx.rollback()


async def test_funcion_sin_disparador_de_eventos(conn):
    """Caso límite: la función no tiene disparador de eventos; una tabla nueva no recibe RLS."""
    enganchada = await conn.fetchval(
        "SELECT count(*) FROM pg_event_trigger WHERE evtfoid = to_regprocedure('public.rls_auto_enable()')"
    )
    assert enganchada == 0
    tx = conn.transaction()
    await tx.start()
    try:
        await conn.execute("CREATE TABLE public.prueba_uc16102 (id int)")
        rls = await conn.fetchval("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.prueba_uc16102'::regclass")
        assert rls is False
    finally:
        await tx.rollback()


async def test_anon_y_authenticated_sin_ejecutar(conn):
    """Caso límite: anon, authenticated y PUBLIC no ejecutan la función (es SECURITY DEFINER)."""
    tx = conn.transaction()
    await tx.start()
    try:
        await _con_supabase(conn)
        for rol in ("public", "anon", "authenticated"):
            puede = await conn.fetchval(
                "SELECT has_function_privilege($1, 'public.rls_auto_enable()', 'EXECUTE')", rol
            )
            assert puede is False, f"{rol} puede ejecutar public.rls_auto_enable()"
        assert await conn.fetchval(
            "SELECT has_function_privilege('service_role', 'public.rls_auto_enable()', 'EXECUTE')"
        )
    finally:
        await tx.rollback()


def test_huella_es_la_del_texto_de_la_migracion():
    """La huella de la prueba es la del cuerpo que lleva la migración (sin base de datos)."""
    sql = _sql()
    inicio = sql.index("AS $function$") + len("AS $function$")
    fin = sql.index("$function$", inicio)
    assert hashlib.md5(sql[inicio:fin].encode("utf-8")).hexdigest() == HUELLA_RLS_AUTO_ENABLE
