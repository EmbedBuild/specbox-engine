"""US-34 / UC-3401 — inventario verificado de aislamiento por tenant.

El hueco (encontrado el 2026-08-24 implementando UC-3301):
`NativeBackend._require_membership_cached()` valida la membresía contra
``self.project_id`` —el proyecto de la SESIÓN— mientras los mutadores reciben
``board_id`` como argumento y lo usan en el ``WHERE``. Como las tools MCP
exponen ``board_id`` al llamante, una sesión autenticada en el proyecto A puede
escribir en el proyecto B.

Este módulo NO arregla nada: **mide**. Produce el inventario que UC-3402 va a
cerrar y que UC-3403 convertirá en red permanente.

Por qué contra Postgres real y no mocks (AC-03): el hueco no vive en ninguna de
las dos piezas por separado —la comprobación de membresía es correcta, el WHERE
es correcto— sino en que hablan de proyectos distintos. Un mock de cualquiera de
las dos reproduce la intención del autor, no el comportamiento del sistema. Con
mocks este fallo es invisible.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from tests._native_db import DSN, reachable

PG_OK, PG_SKIP_REASON = reachable()
pytestmark_pg = pytest.mark.skipif(not PG_OK, reason=PG_SKIP_REASON)


async def _pool():
    """Pool del test, migrada. `tests/conftest.py` la cierra al terminar (UC-5901)."""
    from server.db.migrate import apply_migrations
    from server.db.pool import init_pool

    pool = await init_pool(dsn=DSN)
    await apply_migrations(pool)
    return pool


async def _seed_tenant(pool, tag: str):
    """Tenant completo: developer miembro + US + UC + 3 AC + comentario."""
    from server.coordination.identity import (
        add_project_member,
        register_developer,
        register_mcp_token,
    )

    project_id = f"Acme/{tag}-{uuid.uuid4().hex[:8]}"
    developer_id = f"ti-{tag}-{uuid.uuid4().hex[:8]}"
    token = f"ti-tok-{uuid.uuid4().hex[:16]}"

    async with pool.acquire() as conn:
        await register_developer(conn, developer_id=developer_id, display_name=f"Tenant {tag}")
        await register_mcp_token(conn, developer_id=developer_id, token=token)
        await conn.execute(
            "INSERT INTO projects (project_id, name) VALUES ($1,$2) ON CONFLICT DO NOTHING",
            project_id,
            f"Tenant {tag}",
        )
        await add_project_member(
            conn, project_id=project_id, developer_id=developer_id, role="project_admin"
        )
        await conn.execute(
            "INSERT INTO user_stories (id, project_id, name, state) VALUES ($1,$2,$3,'backlog')",
            "US-01",
            project_id,
            "US victima",
        )
        # US-78: una épica de la víctima, para los mutadores de épicas.
        await conn.execute(
            "INSERT INTO epics (project_id, id, name) VALUES ($1, 'EP-01', 'Épica víctima')",
            project_id,
        )
        await conn.execute(
            "INSERT INTO use_cases (id, project_id, us_id, name, state) VALUES ($1,$2,'US-01',$3,'backlog')",
            "UC-001",
            project_id,
            "UC victima",
        )
        for n in (1, 2, 3):
            await conn.execute(
                "INSERT INTO acceptance_criteria (id, project_id, uc_id, ac_id, text) "
                "VALUES ($1,$2,'UC-001',$3,$4)",
                f"UC-001::AC-{n:02d}",
                project_id,
                f"AC-{n:02d}",
                f"Criterio {n} del tenant {tag}",
            )
    return project_id, developer_id, token


async def _snapshot(pool, project_id: str) -> dict:
    """Huella del estado escribible del tenant, para comparar antes/después.

    No basta con mirar la fila que el mutador diría tocar: se comparan TODAS las
    superficies escribibles del tenant, porque un mutador que lanza tras haber
    escrito en OTRO sitio seguiría siendo una fuga.

    El `meta` de US y UC va incluido a propósito: en Native los comentarios y los
    adjuntos NO tienen tabla propia — viven dentro del JSONB del propio ítem. Sin
    capturarlo, `add_comment` y `add_attachment` podrían escribir en el tenant
    ajeno sin que este snapshot lo notara.
    """
    async with pool.acquire() as conn:
        return {
            "us": [
                dict(r)
                for r in await conn.fetch(
                    "SELECT id, name, state, version, epic_id, meta::text FROM user_stories "
                    "WHERE project_id=$1 ORDER BY id",
                    project_id,
                )
            ],
            "uc": [
                dict(r)
                for r in await conn.fetch(
                    "SELECT id, name, state, version, meta::text FROM use_cases "
                    "WHERE project_id=$1 ORDER BY id",
                    project_id,
                )
            ],
            "ac": [
                dict(r)
                for r in await conn.fetch(
                    "SELECT ac_id, text, done, internal, version FROM acceptance_criteria "
                    "WHERE project_id=$1 ORDER BY ac_id",
                    project_id,
                )
            ],
            "epics": [
                dict(r)
                for r in await conn.fetch(
                    "SELECT id, name, objective, position, version FROM epics "
                    "WHERE project_id=$1 ORDER BY id",
                    project_id,
                )
            ],
            "aprobaciones": [  # las de los criterios (UC-12502) y las de un bloque (UC-17801)
                await conn.fetchval(f"SELECT count(*) FROM {tabla} WHERE project_id=$1", project_id)
                for tabla in ("uc_criteria_approvals", "block_approvals")
            ],
            "proyecto_meta": await conn.fetchval(
                "SELECT meta::text FROM projects WHERE project_id=$1", project_id
            ),
        }


async def _cleanup(pool, *tenants):
    async with pool.acquire() as conn:
        for project_id, developer_id, _tok in tenants:
            await conn.execute("DELETE FROM projects WHERE project_id = $1", project_id)
            await conn.execute("DELETE FROM developers WHERE developer_id = $1", developer_id)


def _backend(project_id: str, token: str):
    from server.backends.native_backend import NativeBackend

    return NativeBackend(project_id=project_id, dev_token=token)


async def _block_approval(b, p):
    """El sí de un bloque (UC-17801), con la huella de verdad de sus criterios: sin ella no llegaría a la escritura."""
    from server.approval import criteria_fingerprint

    criteria = await (await b._pool()).fetch(
        "SELECT ac_id AS id, text FROM acceptance_criteria WHERE project_id=$1 AND uc_id='UC-001'", p
    )
    case = {"uc_id": "UC-001", "fingerprint": criteria_fingerprint([dict(c) for c in criteria]), "depends_on": []}
    return await b.record_block_approval(p, {
        "id": "EP-01", "cases": [case], "covers": ["push_branches"], "week_limit": 90, "page": "0" * 32, "session_id": "intruso",
    })


# ═══════════════════════════════════════════════════════════════════════
# El catálogo de mutadores a probar
# ═══════════════════════════════════════════════════════════════════════
#
# Cada entrada es (nombre, callable(backend, board_id_ajeno)). El callable
# intenta UNA escritura sobre el proyecto ajeno. Si retorna sin excepción, el
# mutador es vulnerable.
#
# `set_ac_internal` va incluido a propósito aunque ya lleva guard desde
# UC-3301: es el control positivo del inventario. Si apareciera como vulnerable,
# el propio inventario estaría mal construido.

MUTATORS = [
    # OJO con este: con un nombre sin prefijo `US-`/`UC-`, create_item lanza por
    # una validación de NOMBRE y nunca llega a la escritura — parecía protegido
    # y no lo estaba. La sonda tiene que atravesar las validaciones previas para
    # que lo que se mida sea el aislamiento y no otra cosa.
    ("create_item", lambda b, p: b.create_item(p, "US-99: inyectada por otro tenant", labels=["US"])),
    ("update_item", lambda b, p: b.update_item(p, "UC-001", name="renombrada por otro tenant")),
    ("mark_acceptance_criterion", lambda b, p: b.mark_acceptance_criterion(p, "UC-001", "AC-01", True)),
    ("set_ac_internal", lambda b, p: b.set_ac_internal(p, "UC-001", "AC-01", True)),
    ("create_acceptance_criteria", lambda b, p: b.create_acceptance_criteria(p, "UC-001", [("AC-09", "AC inyectado")])),
    ("update_acceptance_criterion", lambda b, p: b.update_acceptance_criterion(p, "UC-001", "AC-02", text="reescrito por otro tenant")),
    ("delete_acceptance_criterion", lambda b, p: b.delete_acceptance_criterion(p, "UC-001", "AC-03")),
    ("archive_item", lambda b, p: b.archive_item(p, "UC-001", reason="archivada por otro tenant")),
    ("add_comment", lambda b, p: b.add_comment(p, "UC-001", "comentario de otro tenant")),
    ("add_attachment", lambda b, p: b.add_attachment(p, "UC-001", "ajeno.pdf", b"%PDF-1.4 ajeno")),
    ("create_label", lambda b, p: b.create_label(p, "etiqueta-ajena", "#ff0000")),
    # US-78 / UC-7801: las épicas y la épica de cada historia.
    ("create_epic", lambda b, p: b.create_epic(p, name="épica inyectada por otro tenant")),
    ("update_epic", lambda b, p: b.update_epic(p, "EP-01", name="renombrada por otro tenant")),
    ("delete_epic", lambda b, p: b.delete_epic(p, "EP-01")),
    ("set_us_epic", lambda b, p: b.set_us_epic(p, "US-01", "EP-01")),
    # US-78 / UC-7803: la declaración de satélites del proyecto.
    ("set_board_satellites", lambda b, p: b.set_board_satellites(p, ["intruso"])),
    # US-124 / UC-12402: el implementador de una UC y sus veredictos de revisión.
    ("set_uc_implementer", lambda b, p: b.set_uc_implementer(p, SimpleNamespace(id="UC-001", meta={}), {"session_id": "x"})),
    ("record_review_verdict", lambda b, p: b.record_review_verdict(
        p, SimpleNamespace(id="UC-001", meta={}), {"verdict": "accepted", "by_kind": "agent", "independent": True})),
    # US-125 / UC-12501: retirar un criterio y traer retirados de otro tablero.
    ("retire_acceptance_criterion", lambda b, p: b.retire_acceptance_criterion(
        p, "UC-001", "AC-03", reason="retirado por otro tenant")),
    ("import_retired_criteria", lambda b, p: b.import_retired_criteria(
        p, "UC-001", [{"id": "AC-77", "text": "retirado inyectado"}])),
    # US-125 / UC-12502: aprobar los criterios de una UC.
    ("record_criteria_approval", lambda b, p: b.record_criteria_approval(
        p, SimpleNamespace(id="UC-001", meta={}), {"fingerprint": "0" * 32, "criteria": []})),
    ("import_criteria_approval", lambda b, p: b.import_criteria_approval(
        p, SimpleNamespace(id="UC-001", meta={}), {"fingerprint": "0" * 32, "criteria": [], "by": "x"})),
    # US-149 / UC-14902: la pasada por riesgo de una historia.
    ("record_story_risk_check", lambda b, p: b.record_story_risk_check(
        p, SimpleNamespace(id="US-01", meta={}), {"rule_version": "1", "files": []})),
    ("record_story_review", lambda b, p: b.record_story_review(
        p, SimpleNamespace(id="US-01", meta={}), {"rule_version": "1", "files": []})),
    ("record_story_review_findings", lambda b, p: b.record_story_review_findings(
        p, SimpleNamespace(id="US-01", meta={}), [], "2026-12-06T00:00:00+00:00")),
    # US-173 / UC-17302: el sello del examen de una UC.
    ("record_exam_seal", lambda b, p: b.record_exam_seal(
        p, SimpleNamespace(id="UC-001", meta={}),
        {"repo": "Acme/tienda", "commit": "0" * 40, "rule_version": "1", "fingerprint": "0" * 64, "reason": None,
         "files": [{"path": "tests/x.py", "blob": "0" * 40, "kind": "guardas"}], "code_files": [], "criteria": []})),
    # US-173 / UC-17303: la comparación del examen de una entrega con su sello.
    ("record_exam_check", lambda b, p: b.record_exam_check(
        p, SimpleNamespace(id="UC-001", meta={}),
        {"repo": "Acme/tienda", "commit": "0" * 40, "rule_version": "1", "on_github": False, "from_base": [],
         "files": [{"path": "tests/x.py", "blob": "0" * 40, "kind": "guardas"}], "criteria": []})),
    # US-174 / UC-17401: la clave de un equipo y los recibos que firma.
    ("register_verifier", lambda b, p: b.register_verifier(
        p, {"fingerprint": "0" * 64, "public_key": "A" * 43, "name": "intruso"})),
    ("record_receipt", lambda b, p: b.record_receipt(
        p, SimpleNamespace(id="UC-001", meta={}),
        {"repo": "Acme/tienda", "commit": "0" * 40, "body": "{}", "signature": "x", "verifier": "0" * 64,
         "result": "green", "started_at": datetime.now(timezone.utc), "duration_s": 1, "version": "1",
         "blocks": [], "criteria": [], "neighbors": [], "exam": None})),
    # US-178 / UC-17801: el sí de una persona a un bloque de casos de uso. Con la huella de verdad de sus criterios, para que
    # llegue a escribir.
    ("record_block_approval", _block_approval),
]

#: Métodos que reciben `board_id` y llevan verbo de escritura en el nombre pero
#: NO tocan la base: en Native los módulos son implícitos (la jerarquía va por
#: la FK `us_id`), así que estos dos son stubs del ABC. No hay nada que aislar,
#: pero tienen que estar clasificados: si algún día pasan a escribir de verdad,
#: `test_stubs_write_nothing` falla y obliga a moverlos a MUTATORS.
STUB_METHODS = ["create_module", "add_items_to_module"]

# ═══════════════════════════════════════════════════════════════════════
# EL INVENTARIO — cerrado por UC-3402 el 2026-08-24
# ═══════════════════════════════════════════════════════════════════════
#
#   VULNERABLES: 0  ·  PROTEGIDOS: 16  ·  STUBS: 2  ·  sin clasificar: 0
#   (los cuatro de épicas, US-78/UC-7801, entraron el 2026-10-05 ya protegidos)
#
# Estado medido por UC-3401 (2026-08-24): 10 vulnerables de 11 mutadores. Los
# diez completaban la escritura sobre un proyecto ajeno sin error.
#
# UC-3402 los cerró de una vez llevando la validación al punto donde se cruzan
# las dos piezas: `_require_membership_cached(board_id)` valida contra el
# proyecto QUE SE VA A ESCRIBIR, no contra el de la sesión.
#
# El `strict=True` hizo su trabajo: al aplicar el arreglo, los diez pasaron a
# XPASS y la suite se puso ROJA, obligando a vaciar esta lista en el mismo PR.
# Se conserva el mecanismo —no la lista— porque un mutador nuevo mal escrito
# volverá a aparecer aquí, y `test_catalog_covers_every_mutator` obliga a
# clasificarlo.
VULNERABLE: set[str] = set()


def _caso(nombre, operacion):
    """Envuelve el caso con xfail(strict) si el mutador está inventariado como vulnerable."""
    if nombre in VULNERABLE:
        return pytest.param(
            nombre,
            operacion,
            id=nombre,
            marks=pytest.mark.xfail(
                strict=True,
                reason=f"UC-3401: {nombre} completa la escritura cross-tenant. Lo cierra UC-3402.",
            ),
        )
    return pytest.param(nombre, operacion, id=nombre)


CASOS = [_caso(n, op) for n, op in MUTATORS]


@pytestmark_pg
class TestMutatorInventory:
    """AC-01/02/03: cada mutador se prueba desde otro tenant y se clasifica."""

    @pytest.mark.parametrize("nombre,operacion", CASOS)
    async def test_mutator_rejects_cross_tenant_write(self, nombre, operacion):
        """Un mutador NO debe completar una escritura sobre un proyecto ajeno.

        US-34/UC-3403 endurece el aserto. Hasta UC-3402 bastaba con `raises
        (Exception)`, porque lo que se medía era *si* la escritura se completaba.
        Como red permanente eso es débil: un `TypeError` por refactor, un fallo
        de conexión o una validación de nombre —el caso real que estuvo a punto
        de colar un falso negativo en el inventario— darían el test por bueno sin
        que exista aislamiento alguno.

        Ahora se exigen las tres cosas que definen "rechazar":

        1. la excepción es **`ForbiddenError`**, el vocabulario de no-membresía;
        2. la fila de la víctima queda **sin tocar**;
        3. el intento queda **registrado** en `audit_log` contra la víctima.

        La 2 es la que de verdad importa: una excepción con la escritura ya
        aplicada sería el peor de los mundos, y sin comprobarla el test no
        distingue ese caso.
        """
        from server.coordination.audit import OP_CROSS_TENANT_DENIED
        from server.coordination.identity import ForbiddenError

        pool = await _pool()
        atacante = await _seed_tenant(pool, "a")
        victima = await _seed_tenant(pool, "b")
        backend = _backend(atacante[0], atacante[2])
        try:
            antes = await _snapshot(pool, victima[0])

            with pytest.raises(ForbiddenError):
                await operacion(backend, victima[0])

            despues = await _snapshot(pool, victima[0])
            assert antes == despues, (
                f"{nombre} lanzó, pero la escritura sobre el tenant ajeno se aplicó igual. "
                f"antes={antes} después={despues}"
            )

            async with pool.acquire() as conn:
                registrado = await conn.fetchval(
                    "SELECT count(*) FROM audit_log "
                    "WHERE project_id = $1 AND operation = $2 AND developer_id = $3",
                    victima[0],
                    OP_CROSS_TENANT_DENIED,
                    atacante[1],
                )
            assert registrado >= 1, (
                f"{nombre} rechazó el intento pero no dejó rastro en audit_log: "
                "la víctima no tiene forma de saber que alguien lo intentó."
            )
        finally:
            await backend.close()
            await _cleanup(pool, atacante, victima)

    async def test_catalog_covers_every_mutator(self):
        """AC-02: ningún mutador queda sin clasificar.

        Compara el catálogo contra los métodos públicos del backend que reciben
        `board_id` y escriben. Si alguien añade un mutador nuevo y no lo mete en
        MUTATORS, este test falla — que es lo que impide que el inventario
        envejezca en silencio.
        """
        import inspect

        from server.backends.native_backend import NativeBackend

        # Verbos de escritura. `set_`/`emit_` incluidos; los `get_`/`list_` no.
        prefijos_escritura = ("create_", "update_", "mark_", "set_", "delete_", "archive_", "add_", "record_",
                              "retire_", "import_")
        descubiertos = set()
        for nombre, miembro in inspect.getmembers(NativeBackend, inspect.isfunction):
            if nombre.startswith("_"):
                continue
            if not nombre.startswith(prefijos_escritura):
                continue
            params = inspect.signature(miembro).parameters
            if "board_id" not in params:
                continue
            descubiertos.add(nombre)

        catalogados = {m[0] for m in MUTATORS} | set(STUB_METHODS)
        sin_clasificar = descubiertos - catalogados
        assert not sin_clasificar, (
            "mutadores que reciben board_id y no están en el inventario: "
            f"{sorted(sin_clasificar)}. Añádelos a MUTATORS (si escriben) o a "
            "STUB_METHODS (si no tocan la base), o el hueco vuelve a crecer sin "
            "que nadie se entere."
        )

    @pytest.mark.parametrize("nombre", STUB_METHODS)
    async def test_stubs_write_nothing(self, nombre):
        """Los stubs no escriben, así que no hay tenant que aislar.

        Se comprueba ejecutando, no leyendo el código: se invoca el método sobre
        el proyecto ajeno y se verifica que el `updated_at` de ese proyecto no se
        mueve. Si alguien los implementa de verdad, este test falla y obliga a
        reclasificarlos como mutadores.
        """
        pool = await _pool()
        atacante = await _seed_tenant(pool, "a")
        victima = await _seed_tenant(pool, "b")
        backend = _backend(atacante[0], atacante[2])
        try:
            async with pool.acquire() as conn:
                antes = await conn.fetchval(
                    "SELECT updated_at FROM projects WHERE project_id = $1", victima[0]
                )
            metodo = getattr(backend, nombre)
            if nombre == "create_module":
                await metodo(victima[0], "modulo-ajeno")
            else:
                await metodo(victima[0], "mod-x", ["UC-001"])
            async with pool.acquire() as conn:
                despues = await conn.fetchval(
                    "SELECT updated_at FROM projects WHERE project_id = $1", victima[0]
                )
            assert antes == despues, f"{nombre} ya no es un stub: escribió en el proyecto ajeno"
        finally:
            await backend.close()
            await _cleanup(pool, atacante, victima)


# ═══════════════════════════════════════════════════════════════════════
# US-83 / UC-8301 — las lecturas también exigen ser miembro del proyecto
# ═══════════════════════════════════════════════════════════════════════
#
# Hasta UC-8301 solo las escrituras pasaban por el gate: una sesión del
# proyecto A leía el board de B con solo nombrar su board_id. Cada entrada es
# (nombre, callable(backend, board_id_ajeno)) y debe acabar en ForbiddenError
# sin devolver nada. Las que no tocan la base (constantes del flujo) van en
# READ_STUBS; cualquier método público con board_id que no sea escritura tiene
# que estar en una de las dos listas.

READERS = [
    ("get_board_name", lambda b, p: b.get_board_name(p)),
    ("list_items", lambda b, p: b.list_items(p)),
    ("get_item", lambda b, p: b.get_item(p, "US-01")),
    ("find_item_by_field", lambda b, p: b.find_item_by_field(p, "us_id", "US-01")),
    ("get_item_children", lambda b, p: b.get_item_children(p, "US-01")),
    ("get_uc_acceptance", lambda b, p: b.get_uc_acceptance(p, "UC-001")),
    ("get_acceptance_criteria", lambda b, p: b.get_acceptance_criteria(p, "UC-001")),
    ("list_epics", lambda b, p: b.list_epics(p)),
    ("get_comments", lambda b, p: b.get_comments(p, "UC-001")),
    ("get_attachments", lambda b, p: b.get_attachments(p, "UC-001")),
    ("get_labels", lambda b, p: b.get_labels(p)),
    # Atajos heredados del ABC: pasan por list_items.
    ("find_us_items", lambda b, p: b.find_us_items(p)),
    ("find_uc_items", lambda b, p: b.find_uc_items(p)),
    ("get_board_satellites", lambda b, p: b.get_board_satellites(p)),
    # US-89 / UC-8901: las lecturas acotadas del board.
    ("list_story_items", lambda b, p: b.list_story_items(p, uc_id="UC-001")),
    ("list_board_summary", lambda b, p: b.list_board_summary(p, with_acs=True)),
    ("list_done_ucs", lambda b, p: b.list_done_ucs(p)),  # UC-12603
    ("count_acceptance_criteria", lambda b, p: b.count_acceptance_criteria(p, ["UC-001"])),
    # US-124 / UC-12402: los veredictos de revisión de una UC.
    ("get_review_verdicts", lambda b, p: b.get_review_verdicts(p, SimpleNamespace(id="UC-001", meta={}))),
    # US-125 / UC-12501: los criterios retirados de una UC.
    ("get_retired_criteria", lambda b, p: b.get_retired_criteria(p, "UC-001")),
    # US-125 / UC-12502: la última aprobación de los criterios de una UC.
    ("get_criteria_approval", lambda b, p: b.get_criteria_approval(p, SimpleNamespace(id="UC-001", meta={}))),
    # US-149 / UC-14902: lo registrado de la pasada por riesgo de una historia.
    ("get_story_risk", lambda b, p: b.get_story_risk(p, SimpleNamespace(id="US-01", meta={}))),
    # US-173 / UC-17302: los sellos del examen de una UC.
    ("get_exam_seals", lambda b, p: b.get_exam_seals(p, SimpleNamespace(id="UC-001", meta={}))),
    # US-173 / UC-17303: lo último comprobado de cada entrega.
    ("get_exam_checks", lambda b, p: b.get_exam_checks(p, SimpleNamespace(id="UC-001", meta={}))),
    # US-174 / UC-17401: la clave de un equipo y su estado.
    ("get_verifier", lambda b, p: b.get_verifier(p, "0" * 64)),
    # US-174 / UC-17404: qué criterios de una UC firmó un equipo.
    ("get_machine_receipts", lambda b, p: b.get_machine_receipts(p, SimpleNamespace(id="UC-001", meta={}))),
    # US-178 / UC-17801: qué está aprobado de un bloque de casos de uso.
    ("get_block", lambda b, p: b.get_block(p, "EP-01", ["UC-001"], None)),
]

#: Devuelven constantes del flujo sin consultar la base: nada que aislar.
# void_review_verdicts (UC-12402, 0037): en native no toca la base, lo hace el trigger de estado.
READ_STUBS = ["get_state_id", "get_states", "void_review_verdicts"]

_PREFIJOS_ESCRITURA = ("create_", "update_", "mark_", "set_", "delete_", "archive_", "add_", "emit_", "ingest_", "purge_",
                       "record_", "register_", "retire_", "import_")


@pytestmark_pg
class TestReaderInventory:
    """UC-8301: leer un proyecto ajeno se deniega como escribirlo."""

    @pytest.mark.parametrize("nombre,lectura", READERS, ids=[n for n, _ in READERS])
    async def test_reader_rejects_cross_tenant_read(self, nombre, lectura):
        """AC-01/AC-02: denegación sin datos y rastro en la auditoría del proyecto pedido."""
        from server.coordination.audit import OP_CROSS_TENANT_DENIED
        from server.coordination.identity import ForbiddenError

        pool = await _pool()
        atacante = await _seed_tenant(pool, "a")
        victima = await _seed_tenant(pool, "b")
        backend = _backend(atacante[0], atacante[2])
        try:
            with pytest.raises(ForbiddenError):
                await lectura(backend, victima[0])
            async with pool.acquire() as conn:
                registrado = await conn.fetchval(
                    "SELECT count(*) FROM audit_log WHERE project_id = $1 AND operation = $2 AND developer_id = $3",
                    victima[0],
                    OP_CROSS_TENANT_DENIED,
                    atacante[1],
                )
            assert registrado >= 1, f"{nombre} denegó pero no dejó rastro en la auditoría de la víctima"
        finally:
            await backend.close()
            await _cleanup(pool, atacante, victima)

    async def test_own_board_reads_as_before(self):
        """AC-02: leer el propio proyecto devuelve lo de siempre."""
        pool = await _pool()
        propio = await _seed_tenant(pool, "a")
        backend = _backend(propio[0], propio[2])
        try:
            items = await backend.list_items(propio[0])
            assert sorted(i.id for i in items if "US" in i.labels or i.meta.get("tipo") == "US") == ["US-01"]
            assert [c.id for c in await backend.get_acceptance_criteria(propio[0], "UC-001")] == [
                "AC-01",
                "AC-02",
                "AC-03",
            ]
            assert [e.id for e in await backend.list_epics(propio[0])] == ["EP-01"]
            assert (await backend.get_item(propio[0], "US-01")).name == "US victima"
        finally:
            await backend.close()
            await _cleanup(pool, propio)

    async def test_catalog_covers_every_reader(self):
        """AC-03: una lectura nueva sin clasificar hace fallar esta prueba."""
        import inspect

        from server.backends.native_backend import NativeBackend

        descubiertos = {
            nombre
            for nombre, miembro in inspect.getmembers(NativeBackend, inspect.isfunction)
            if not nombre.startswith("_")
            and not nombre.startswith(_PREFIJOS_ESCRITURA)
            and "board_id" in inspect.signature(miembro).parameters
        }
        catalogados = {n for n, _ in READERS} | set(READ_STUBS)
        sin_clasificar = descubiertos - catalogados
        assert not sin_clasificar, (
            f"lecturas con board_id fuera del inventario: {sorted(sin_clasificar)}. "
            "Añádelas a READERS (si consultan la base) o a READ_STUBS (si no)."
        )
