"""Native Postgres backend implementation of SpecBackend (UC-101).

A first-class, multi-tenant backend that persists the spec hierarchy
(US -> UC -> AC) to Postgres instead of an external PM API (Trello/Plane)
or the local filesystem (FreeForm). Built on the asyncpg pool and the
schema delivered by UC-102 (``server/db/``).

It mirrors the *semantics* of FreeformBackend method-by-method — item type
detection by name prefix, the same DTO field mapping, parent_id-based
hierarchy, the same workflow state keys — but every operation is a
parametrized SQL statement against three tables: ``user_stories``,
``use_cases`` and ``acceptance_criteria``.

FRONTIER 2 — credential security
================================
This backend NEVER takes a DSN or any database credential. The constructor
accepts only a ``project_id`` (the tenant root). The connection is obtained
exclusively through :func:`server.db.pool.get_pool`, which is the single
chokepoint that reads the DSN from the ``SPECBOX_NATIVE_DSN`` environment
variable. Callers wire ``board_id`` (the SpecBackend API key) to
``projects.project_id``; a NativeBackend instance is scoped to one project.

TENANT ISOLATION [AC-05]
========================
Every read and write filters by ``project_id``. The ``board_id`` argument of
the SpecBackend API maps directly to ``projects.project_id``. There is no
query in this module that touches a row of another tenant — the project_id
predicate is present in every WHERE clause, including UPDATE and DELETE.

OPTIMISTIC CONCURRENCY [AC-03] — how ``expected_version`` is passed
===================================================================
The SpecBackend ABC signatures for ``update_item`` /
``update_acceptance_criterion`` have no version parameter, and they are
frozen (other backends must not break). Adding a required parameter is not
allowed. We therefore pass the caller's expected version **through the
existing ``meta`` dict** under the reserved key ``"expected_version"``:

    await backend.update_item(board_id, item_id, name="...",
                              meta={"expected_version": 2})

This keeps the ABC contract byte-for-byte identical (other backends simply
ignore the extra meta key — FreeForm merges it harmlessly into stored meta,
which is why we strip it before persisting here). When the key is present:

- The UPDATE carries ``... AND version = $expected``.
- Every successful UPDATE sets ``version = version + 1``.
- If 0 rows are affected but the row exists (with a different version), a
  :class:`StaleVersionError` is raised and the row is left UNCHANGED.

When the key is absent, the UPDATE is a plain last-writer-wins that still
increments ``version`` (so readers can detect concurrent edits next time).

JSONB
=====
``labels`` and ``meta`` are JSONB. asyncpg returns JSONB as ``str`` unless a
codec is configured; rather than mutating the shared pool, this module
serializes with :func:`json.dumps` on write (passing the encoded string and
casting with ``$n::jsonb`` in SQL) and decodes with :func:`json.loads` on
read. One approach, applied consistently.

Out of scope (later cycles): wiring into ``auth_gateway.py`` / ``server.py``
(UC-103). This module is only required to be importable and correct.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any

import asyncpg
import structlog

from ..approval import criteria_fingerprint, criteria_snapshot
from ..block import case_state, criteria_changes, id_number, same_block  # UC-17801
from ..db.pool import get_pool
from ..examen import (  # UC-17302, UC-17303
    SHOWN_FILES,
    changed_criteria,
    compare_exam,
    exam_criteria,
    with_signed_changes,
)
from ..recibo import receipt_evidence  # UC-17404
from ..tools._mutation_helpers import SPEC_RULES_VERSION  # UC-12302
from ..spec_backend import (
    AC_METADATA_MARK,
    EPIC_EXISTS,
    EPIC_NOT_FOUND,
    AttachmentDTO,
    BackendUser,
    BoardConfig,
    ChecklistItemDTO,
    CommentDTO,
    EpicDTO,
    EpicError,
    ItemDTO,
    ModuleDTO,
    SpecBackend,
    next_epic_id,
    parse_item_id,
    purge_refusal,
    validate_epic_fields,
)

if TYPE_CHECKING:
    from ..coordination.identity import Developer

logger = structlog.get_logger(__name__)


# ── Exceptions ───────────────────────────────────────────────────────


class StaleVersionError(Exception):
    """Raised when an optimistic-concurrency UPDATE is rejected.

    The caller supplied ``meta["expected_version"]`` but the row's current
    ``version`` differs (a concurrent writer won the race). The row is NOT
    mutated. Carries STALE_VERSION semantics so dispatch (UC-103) can map it
    to a stable error code for clients.
    """

    code = "STALE_VERSION"

    def __init__(
        self,
        item_id: str,
        expected_version: int,
        actual_version: int,
    ) -> None:
        self.item_id = item_id
        self.expected_version = expected_version
        self.actual_version = actual_version
        super().__init__(
            f"Stale version for item {item_id!r}: expected {expected_version}, "
            f"found {actual_version}. The row was not modified."
        )


# ── Constants (mirror FreeformBackend / spec_backend semantics) ──────

NATIVE_STATES: dict[str, str] = {
    "user_stories": "user_stories",
    "backlog": "backlog",
    "in_progress": "in_progress",
    "review": "review",
    "done": "done",
}

_DEFAULT_LABELS: dict[str, str] = {
    "US": "#3B82F6",
    "UC": "#22C55E",
    "AC": "#A855F7",
    "Infra": "#EAB308",
    "Bloqueado": "#EF4444",
}

#: Reserved meta key used to pass the optimistic-concurrency expected version
#: without changing the frozen ABC signatures. Stripped before persisting.
_EXPECTED_VERSION_KEY = "expected_version"


# ── Helpers ──────────────────────────────────────────────────────────


def _detect_item_type(name: str) -> str:
    """Detect US/UC/AC from name prefix (mirrors FreeformBackend)."""
    if re.match(r"\[?US-\d+", name):
        return "US"
    if re.match(r"\[?UC-\d+", name):
        return "UC"
    if re.match(r"\[?AC-\d+", name):
        return "AC"
    return ""


def _jsonb(value: Any) -> str:
    """Serialize a Python value for a ``$n::jsonb`` parameter."""
    return json.dumps(value, ensure_ascii=False)


def _from_jsonb(value: Any) -> Any:
    """Decode a JSONB column. asyncpg returns ``str`` by default."""
    if value is None:
        return None
    if isinstance(value, (str, bytes, bytearray)):
        return json.loads(value)
    # Already decoded (a json codec was configured upstream) — pass through.
    return value


def _ac_receipts(row: Any) -> dict[str, Any]:
    """The receipts of an AC row (US-56/UC-5601): ``evidence`` list and last ``verdict``."""
    from ..tools._mutation_helpers import spec_rules_of, verification_of

    meta = _from_jsonb(row["meta"]) or {}
    evidence = meta.get("evidence")
    verdict = meta.get("verdict")
    return {
        "evidence": evidence if isinstance(evidence, list) else [],
        "verdict": verdict if isinstance(verdict, dict) else None,
        "spec_rules": spec_rules_of(meta),  # UC-12302
        "verification": verification_of(meta),  # UC-12307
    }


def _retired_row(row: Any) -> dict[str, Any]:
    """Una fila de acceptance_criteria_retired con la forma común de un retirado (UC-12501)."""
    meta = _from_jsonb(row["meta"]) or {}
    out: dict[str, Any] = {
        "id": row["ac_id"],
        "text": row["text"],
        "reason": row["reason"],
        "retired_at": row["retired_at"].isoformat(),
        "retired_by": row["retired_by"],
        "done": row["done"],
        "internal": row["internal"],
    }
    for key in ("verdict", "evidence", "verification"):
        if meta.get(key) is not None:
            out[key] = meta[key]
    return out


def _parse_ts(value: Any) -> datetime | None:
    """Una fecha ISO de otro tablero, o None si no la hay o no se entiende."""
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


_JSONB_COLUMNS = frozenset({"labels", "meta"})


def _snapshot_row(row: asyncpg.Record) -> dict[str, Any]:
    """A row as JSON-safe data, for the audit copy of a purged UC (UC-5501 AC-03)."""
    out: dict[str, Any] = {}
    for key, value in dict(row).items():
        if key in _JSONB_COLUMNS:
            value = _from_jsonb(value)
        elif hasattr(value, "isoformat"):
            value = value.isoformat()
        out[key] = value
    return out


def _split_expected_version(
    meta: dict[str, Any] | None,
) -> tuple[dict[str, Any] | None, int | None]:
    """Extract the reserved ``expected_version`` from a meta dict.

    Returns ``(clean_meta, expected_version)``. ``clean_meta`` has the
    reserved key removed so it never gets persisted. If meta is None or has
    no expected version, returns ``(meta, None)``.
    """
    if not meta or _EXPECTED_VERSION_KEY not in meta:
        return meta, None
    clean = {k: v for k, v in meta.items() if k != _EXPECTED_VERSION_KEY}
    raw = meta[_EXPECTED_VERSION_KEY]
    expected = int(raw) if raw is not None else None
    # If the only key was expected_version, treat meta as "no field changes".
    return (clean if clean else None), expected


# ── NativeBackend ────────────────────────────────────────────────────


class NativeBackend(SpecBackend):
    """SpecBackend implementation backed by Postgres (asyncpg + UC-102 schema).

    Scoped to a single project (tenant). ``board_id`` in the API maps to
    ``projects.project_id``; the constructor's ``project_id`` is the default
    used when a method's ``board_id`` is not the canonical one — but every
    method honours the ``board_id`` it is given so the instance can serve any
    project it is asked about while still filtering by tenant.
    """

    STORES_SPEC_META = True  # UC-12307: acceptance_criteria.meta.verification
    STORES_EXAM_SEALS = True  # UC-17302: uc_exam_seals
    STORES_RECEIPTS = True  # UC-17401: verifiers y uc_receipts
    STORES_BLOCKS = True  # UC-17801: block_approvals

    def __init__(self, project_id: str, dev_token: str) -> None:
        """Initialize the backend scoped to a project + a developer session.

        Args:
            project_id: The tenant root id (``projects.project_id``). NEVER a
                DSN or credential — the connection comes from
                :func:`server.db.pool.get_pool`.
            dev_token: The developer's MCP token (clear form). Used by UC-502
                to re-validate identity + membership on every mutation via the
                cached gate. Cannot be empty: an empty token is the same as
                no token, and the gate would always raise UNAUTHENTICATED — we
                fail fast at construction instead [UC-505 AC-01].

        Raises:
            ValueError: If ``project_id`` or ``dev_token`` is empty / falsy.
        """
        if not project_id:
            raise ValueError("project_id is required for NativeBackend")
        if not dev_token:
            raise ValueError("dev_token is required for NativeBackend")
        self.project_id = project_id
        self._dev_token = dev_token

    # ── Pool access ──────────────────────────────────────────────

    async def _pool(self) -> asyncpg.Pool:
        return await get_pool()

    # ── UC-502: mutation gate (cached identity + authorization) ──

    async def _require_membership_cached(self, board_id: str | None = None) -> "Developer":
        """Re-validate identity + membership before every mutation [UC-502].

        Calls the cached gate. Cache hit is ~1µs (dict lookup); cache miss is
        ~10-25ms (single indexed SELECT on ``mcp_tokens`` + ``project_members``).
        After a revoke from the panel, the window of exposure is at most
        ``_CACHE_TTL_SECONDS`` (30s).

        US-34 / UC-3402 — ``board_id`` es el proyecto SOBRE EL QUE SE VA A
        ESCRIBIR, y es contra ése contra el que se valida la membresía.

        Antes se validaba siempre contra ``self.project_id``, el proyecto de la
        SESIÓN, mientras los mutadores usaban en el ``WHERE`` el ``board_id``
        que reciben como argumento. Como las tools MCP exponen ese parámetro al
        llamante, una sesión autenticada en el proyecto A escribía en el
        proyecto B sin más que pasar el board_id de B. El inventario de UC-3401
        midió 10 mutadores afectados.

        Ninguna de las dos piezas estaba mal por separado: la comprobación de
        membresía era correcta y el WHERE era correcto. El fallo era que
        hablaban de proyectos distintos. Por eso el arreglo va aquí, en el punto
        donde se cruzan, y no repartido por los mutadores.

        El default ``None`` conserva el comportamiento previo para los pocos
        llamantes que operan sobre la sesión y no reciben board_id.
        """
        from ..coordination.audit import OP_CROSS_TENANT_DENIED, record_destructive
        from ..coordination.identity import (
            ForbiddenError,
            authenticate_and_authorize_cached,
        )

        target = self.project_id if board_id is None else board_id
        pool = await self._pool()
        async with pool.acquire() as conn:
            try:
                return await authenticate_and_authorize_cached(
                    conn, token=self._dev_token, project_id=target
                )
            except ForbiddenError as denied:
                # AC-04: el intento queda registrado ANTES de propagar, contra el
                # proyecto que se intentó tocar, para que sea visible desde la
                # auditoría de la víctima y no solo en los logs del servidor.
                # Un fallo al auditar no puede convertir un DENEGADO en otra
                # cosa: el ForbiddenError se propaga igual.
                try:
                    await record_destructive(
                        conn,
                        developer_id=denied.developer_id,
                        project_id=target,
                        operation=OP_CROSS_TENANT_DENIED,
                        target_id=target,
                        metadata={"session_project": self.project_id},
                    )
                except Exception:  # noqa: BLE001 — auditar es best-effort aquí
                    pass
                raise

    async def _require_read_access(self, board_id: str) -> None:
        """Reading a board takes membership of THAT board too (US-83 / UC-8301).

        Until UC-8301 only writes went through the gate (US-34): a reader passed
        the ``board_id`` the client sent straight to SQL, so a session of
        project A read project B's stories, criteria, comments and epics just by
        naming B. Same crossing point, same gate, same audit row
        (``cross_tenant_denied``) against the project that was asked for.
        """
        await self._require_membership_cached(board_id)

    # ── Row -> DTO mapping ───────────────────────────────────────

    def _us_row_to_dto(self, row: asyncpg.Record) -> ItemDTO:
        labels = _from_jsonb(row["labels"]) or []
        meta = _from_jsonb(row["meta"]) or {}
        # US-78: the story's epic lives in its own column; a stale copy in the
        # JSON meta never wins over it.
        meta.pop("epic_id", None)
        meta = {**meta, "tipo": "US", "version": row["version"]}
        epic_id = row.get("epic_id")
        if epic_id:
            meta["epic_id"] = epic_id
        return ItemDTO(
            id=row["id"],
            name=row["name"],
            description=row["description"],
            state=row["state"],
            state_id=row["state"],
            parent_id=None,
            labels=labels,
            label_ids=labels,
            priority=row["priority"],
            url="",
            external_source=row["external_source"],
            external_id=row["external_id"],
            meta=meta,
            raw=dict(row),
        )

    def _uc_row_to_dto(self, row: asyncpg.Record) -> ItemDTO:
        labels = _from_jsonb(row["labels"]) or []
        meta = _from_jsonb(row["meta"]) or {}
        extra: dict[str, Any] = {"tipo": "UC", "version": row["version"]}
        if row["us_id"]:
            extra["us_id"] = row["us_id"]
        meta = {**meta, **extra}
        return ItemDTO(
            id=row["id"],
            name=row["name"],
            description=row["description"],
            state=row["state"],
            state_id=row["state"],
            parent_id=row["us_id"],
            labels=labels,
            label_ids=labels,
            priority=row["priority"],
            url="",
            external_source=row["external_source"],
            external_id=row["external_id"],
            meta=meta,
            raw=dict(row),
        )

    def _ac_row_to_item_dto(self, row: asyncpg.Record) -> ItemDTO:
        """Map an acceptance_criteria row to an ItemDTO (for list_items / children)."""
        meta = _from_jsonb(row["meta"]) or {}
        meta = {
            **meta,
            "tipo": "AC",
            "ac_id": row["ac_id"],
            "version": row["version"],
        }
        return ItemDTO(
            id=row["id"],
            name=f"[{row['ac_id']}] {row['text']}",
            description="",
            state="done" if row["done"] else "backlog",
            state_id="done" if row["done"] else "backlog",
            parent_id=row["uc_id"],
            labels=["AC"],
            label_ids=["AC"],
            priority="none",
            url="",
            meta=meta,
            raw=dict(row),
        )

    # ── SpecBackend: Auth ────────────────────────────────────────

    async def validate_auth(self) -> BackendUser:
        # Connectivity check doubles as auth validation: if the pool opens, the
        # env DSN is valid. No per-user identity in the native backend.
        pool = await self._pool()
        async with pool.acquire() as conn:
            await conn.fetchval("SELECT 1")
        return BackendUser(
            id="native",
            username="native",
            display_name="Native (Postgres)",
        )

    # ── SpecBackend: Board / Project Setup ───────────────────────

    async def setup_board(self, name: str) -> BoardConfig:
        """Create (or upsert) the project row + the caller's membership atomically.

        UC-824 (v6.9.4 — orphan tenant fix): a bare ``INSERT INTO projects``
        without a membership row left a *tenant orphan* (a project with zero
        members) that disabled v6.9.3's auto-provision and produced a spurious
        ``FORBIDDEN`` on the next migration. ``setup_board`` for native now
        resolves the developer from the session ``dev_token`` and delegates to
        :func:`provision_native_project`, which creates the ``projects`` row and
        the ``project_admin`` membership in one transaction. It is idempotent
        (re-running never degrades an existing admin), so every ``setup_board``
        is safe — the tenant can never exist without a member.

        Raises ``UnauthenticatedError`` if the session token is invalid rather
        than silently creating an orphan (the token is already validated upstream
        in ``set_auth_token`` via ``validate_auth``).
        """
        from ..coordination.identity import resolve_developer
        from ..migration.native_handling import provision_native_project

        board_id = self.project_id
        board_url = f"native://{board_id}"
        # UC-504 (US-05): some callers pass the project_id itself as `name`
        # (e.g. spec_driven set_auth_token → setup_board(project_id)), which
        # stored the cryptic ``owner/repo`` slug as the project title. When the
        # supplied name is just the id repeated, it is not a name: nothing is
        # passed, so a new project gets the name derived from the id and an
        # existing one keeps the name a person gave it (UC-12905: every session
        # wrote the derived name back). A genuinely different name (migration
        # target_name) is respected and refreshes the stored one.
        explicit_name = None if name == board_id else name
        pool = await self._pool()
        developer = await resolve_developer(pool, self._dev_token)
        await provision_native_project(
            pool,
            project_id=board_id,
            developer_id=developer.developer_id,
            display_name=developer.display_name,
            role="project_admin",
            name=explicit_name,
            validate_id=False,  # setup_board stays permissive on the id (UC-824)
        )
        return BoardConfig(
            board_id=board_id,
            board_url=board_url,
            states=dict(NATIVE_STATES),
            labels=dict(_DEFAULT_LABELS),
            custom_fields={},
        )

    async def get_board_name(self, board_id: str) -> str:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT name FROM projects WHERE project_id = $1",
                board_id,
            )
        return row["name"] if row else "Native Project"

    # ── SpecBackend: Items (CRUD) ────────────────────────────────

    async def list_items(self, board_id: str) -> list[ItemDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            us_rows = await conn.fetch(
                "SELECT * FROM user_stories WHERE project_id = $1 ORDER BY id",
                board_id,
            )
            uc_rows = await conn.fetch(
                "SELECT * FROM use_cases WHERE project_id = $1 ORDER BY id",
                board_id,
            )
            ac_rows = await conn.fetch(
                "SELECT * FROM acceptance_criteria WHERE project_id = $1 ORDER BY id",
                board_id,
            )
        items: list[ItemDTO] = []
        items.extend(self._us_row_to_dto(r) for r in us_rows)
        items.extend(self._uc_row_to_dto(r) for r in uc_rows)
        items.extend(self._ac_row_to_item_dto(r) for r in ac_rows)
        return items

    # ── Reading only what a tool needs (US-89 / UC-8901) ─────────

    async def list_story_items(
        self,
        board_id: str,
        *,
        us_id: str | None = None,
        uc_id: str | None = None,
        with_siblings: bool = True,
    ) -> list[ItemDTO]:
        """One story (by ``us_id``, or the story of ``uc_id``) and its UCs, whole.

        A UC without a story comes alone; an unknown UC or story gives ``[]``.
        Without either id, the whole board as ``list_items``. With ``uc_id`` and
        ``with_siblings=False`` (UC-11402): that UC whole and its story without
        description nor long meta, the other UCs left in the database —
        ``get_uc`` read every UC of the story to show one, and a client polling
        it every few minutes filled the egress quota (2026-11-07).
        """
        if us_id is None and uc_id is None:
            return await self.list_items(board_id)
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            if uc_id is not None:
                uc_row = await conn.fetchrow(
                    "SELECT * FROM use_cases WHERE project_id = $1 AND id = $2",
                    board_id,
                    uc_id,
                )
                if uc_row is None:
                    return []
                if uc_row["us_id"] is None:
                    return [self._uc_row_to_dto(uc_row)]
                us_id = uc_row["us_id"]
                if not with_siblings:
                    us_row = await conn.fetchrow(
                        "SELECT id, name, '' AS description, state, labels, priority, "
                        f"external_source, external_id, {self._LIGHT_META}, version, epic_id "
                        "FROM user_stories WHERE project_id = $1 AND id = $2",
                        board_id,
                        us_id,
                    )
                    alone = [self._uc_row_to_dto(uc_row)]
                    return [self._us_row_to_dto(us_row), *alone] if us_row else alone
            us_rows = await conn.fetch(
                "SELECT * FROM user_stories WHERE project_id = $1 AND id = $2",
                board_id,
                us_id,
            )
            uc_rows = await conn.fetch(
                "SELECT * FROM use_cases WHERE project_id = $1 AND us_id = $2 ORDER BY id",
                board_id,
                us_id,
            )
        items: list[ItemDTO] = []
        items.extend(self._us_row_to_dto(r) for r in us_rows)
        items.extend(self._uc_row_to_dto(r) for r in uc_rows)
        return items

    #: What the board-wide tools never show, left in the database.
    # UC-12603: closed_files (the files of a closed UC's PR) too; the drift gate reads it with
    # list_done_ucs.
    _LIGHT_META = "meta - 'comments' - 'context' - 'attachments' - 'closed_files' - 'closed_files_by_repo' AS meta"

    async def list_done_ucs(self, board_id: str) -> list[ItemDTO]:
        """The stories (light) and the UCs in «done» with their whole meta (UC-12603)."""
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            us_rows = await conn.fetch(
                "SELECT id, name, '' AS description, state, labels, priority, "
                f"external_source, external_id, {self._LIGHT_META}, version, epic_id "
                "FROM user_stories WHERE project_id = $1 ORDER BY id",
                board_id,
            )
            uc_rows = await conn.fetch(
                "SELECT id, us_id, name, '' AS description, state, labels, priority, "
                "external_source, external_id, meta - 'comments' - 'context' - 'attachments' AS meta, version "
                "FROM use_cases WHERE project_id = $1 AND state = 'done' ORDER BY id",
                board_id,
            )
        return [*(self._us_row_to_dto(r) for r in us_rows), *(self._uc_row_to_dto(r) for r in uc_rows)]

    async def list_board_summary(
        self, board_id: str, *, with_acs: bool = False
    ) -> list[ItemDTO]:
        """Every story and UC without description nor long meta; criteria only to count."""
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            us_rows = await conn.fetch(
                "SELECT id, name, '' AS description, state, labels, priority, "
                f"external_source, external_id, {self._LIGHT_META}, version, epic_id "
                "FROM user_stories WHERE project_id = $1 ORDER BY id",
                board_id,
            )
            uc_rows = await conn.fetch(
                "SELECT id, us_id, name, '' AS description, state, labels, priority, "
                f"external_source, external_id, {self._LIGHT_META}, version "
                "FROM use_cases WHERE project_id = $1 ORDER BY id",
                board_id,
            )
            ac_rows = (
                await conn.fetch(
                    "SELECT id, uc_id, ac_id, '' AS text, done, '{}'::jsonb AS meta, version "
                    "FROM acceptance_criteria WHERE project_id = $1 ORDER BY id",
                    board_id,
                )
                if with_acs
                else []
            )
        items: list[ItemDTO] = []
        items.extend(self._us_row_to_dto(r) for r in us_rows)
        items.extend(self._uc_row_to_dto(r) for r in uc_rows)
        items.extend(self._ac_row_to_item_dto(r) for r in ac_rows)
        return items

    async def count_acceptance_criteria(
        self, board_id: str, uc_item_ids: list[str]
    ) -> dict[str, tuple[int, int]]:
        """One ``GROUP BY`` instead of reading every criterion of every UC."""
        await self._require_read_access(board_id)
        counts: dict[str, tuple[int, int]] = {uc: (0, 0) for uc in uc_item_ids}
        if not uc_item_ids:
            return counts
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT uc_id, count(*)::int AS total, count(*) FILTER (WHERE done)::int AS done "
                "FROM acceptance_criteria WHERE project_id = $1 AND uc_id = ANY($2::text[]) "
                "GROUP BY uc_id",
                board_id,
                list(uc_item_ids),
            )
        for r in rows:
            counts[r["uc_id"]] = (r["total"], r["done"])
        return counts

    async def get_item(self, board_id: str, item_id: str) -> ItemDTO:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT * FROM user_stories WHERE project_id = $1 AND id = $2",
                board_id,
                item_id,
            )
            if row:
                return self._us_row_to_dto(row)
            row = await conn.fetchrow(
                "SELECT * FROM use_cases WHERE project_id = $1 AND id = $2",
                board_id,
                item_id,
            )
            if row:
                return self._uc_row_to_dto(row)
            row = await conn.fetchrow(
                "SELECT * FROM acceptance_criteria WHERE project_id = $1 AND id = $2",
                board_id,
                item_id,
            )
            if row:
                return self._ac_row_to_item_dto(row)
        raise ValueError(f"Item {item_id} not found")

    async def create_item(
        self,
        board_id: str,
        name: str,
        description: str = "",
        state: str = "backlog",
        labels: list[str] | None = None,
        parent_id: str | None = None,
        priority: str = "none",
        external_source: str = "",
        external_id: str = "",
        meta: dict[str, Any] | None = None,
        emit_audit: bool = True,
    ) -> ItemDTO:
        # UC-706: ``emit_audit=False`` lets a bulk caller (``import_spec``)
        # suppress the per-item creation event and emit ONE aggregate instead,
        # so a large seed doesn't flood the activity feed.
        dev = await self._require_membership_cached(board_id)
        labels = list(labels or [])
        meta = dict(meta or {})

        item_type = _detect_item_type(name)
        if item_type and item_type not in labels:
            labels.insert(0, item_type)

        parsed_id, _ = parse_item_id(name, item_type) if item_type else ("", name)
        if item_type and parsed_id:
            meta[f"{item_type.lower()}_id"] = parsed_id
            meta["tipo"] = item_type

        # The DB id follows the spec id (US-xx / UC-xxx). For ACs created via
        # create_item the id is namespaced under the parent UC.
        if item_type == "US":
            item_id = parsed_id or name
            return await self._insert_us(
                conn_board=board_id,
                item_id=item_id,
                name=name,
                description=description,
                state=state or "user_stories",
                labels=labels,
                priority=priority,
                external_source=external_source,
                external_id=external_id,
                meta=meta,
                developer_id=dev.developer_id if emit_audit else None,
            )
        if item_type == "UC":
            item_id = parsed_id or name
            return await self._insert_uc(
                board_id=board_id,
                item_id=item_id,
                us_id=parent_id,
                name=name,
                description=description,
                state=state,
                labels=labels,
                priority=priority,
                external_source=external_source,
                external_id=external_id,
                meta=meta,
                developer_id=dev.developer_id if emit_audit else None,
            )
        if item_type == "AC":
            if not parent_id:
                raise ValueError("Creating an AC via create_item requires parent_id (the UC id)")
            ac_short = parsed_id or name
            db_id = f"{parent_id}::{ac_short}"
            _, text = parse_item_id(name, "AC")
            return await self._insert_ac(
                board_id=board_id,
                db_id=db_id,
                uc_id=parent_id,
                ac_id=ac_short,
                text=text or name,
                done=state == "done",
                meta=meta,
                developer_id=dev.developer_id if emit_audit else None,
            )
        raise ValueError(
            f"Cannot determine item type from name {name!r}. Native items must be named with a US-/UC-/AC- prefix."
        )

    async def _insert_us(
        self,
        *,
        conn_board: str,
        item_id: str,
        name: str,
        description: str,
        state: str,
        labels: list[str],
        priority: str,
        external_source: str,
        external_id: str,
        meta: dict[str, Any],
        developer_id: str | None = None,
    ) -> ItemDTO:
        from ..coordination.audit import OP_CREATE_US, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    """
                    INSERT INTO user_stories
                        (id, project_id, name, description, state, labels, priority,
                         external_source, external_id, meta)
                    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::jsonb)
                    RETURNING *
                    """,
                    item_id,
                    conn_board,
                    name,
                    description,
                    state,
                    _jsonb(labels),
                    priority,
                    external_source,
                    external_id,
                    _jsonb(meta),
                )
                # UC-706: audit the creation on the same connection/tx so the
                # audit_log broadcast trigger fires and the Cloud panel refreshes
                # the tree live (no reload), exactly like UC-513 did for mark_ac.
                # ``developer_id is None`` means a bulk caller suppressed the
                # per-item event (it emits one aggregate instead).
                if developer_id is not None:
                    await record_destructive(
                        conn,
                        developer_id=developer_id,
                        project_id=conn_board,
                        operation=OP_CREATE_US,
                        target_id=item_id,
                    )
        logger.info("native_item_created", item_id=item_id, type="US")
        return self._us_row_to_dto(row)

    async def _insert_uc(
        self,
        *,
        board_id: str,
        item_id: str,
        us_id: str | None,
        name: str,
        description: str,
        state: str,
        labels: list[str],
        priority: str,
        external_source: str,
        external_id: str,
        meta: dict[str, Any],
        developer_id: str | None = None,
    ) -> ItemDTO:
        from ..coordination.audit import OP_CREATE_UC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    """
                    INSERT INTO use_cases
                        (id, project_id, us_id, name, description, state, labels,
                         priority, external_source, external_id, meta)
                    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb)
                    RETURNING *
                    """,
                    item_id,
                    board_id,
                    us_id,
                    name,
                    description,
                    state,
                    _jsonb(labels),
                    priority,
                    external_source,
                    external_id,
                    _jsonb(meta),
                )
                if developer_id is not None:  # UC-706 (see _insert_us)
                    await record_destructive(
                        conn,
                        developer_id=developer_id,
                        project_id=board_id,
                        operation=OP_CREATE_UC,
                        target_id=item_id,
                    )
        logger.info("native_item_created", item_id=item_id, type="UC")
        return self._uc_row_to_dto(row)

    async def _insert_ac(
        self,
        *,
        board_id: str,
        db_id: str,
        uc_id: str,
        ac_id: str,
        text: str,
        done: bool,
        meta: dict[str, Any],
        developer_id: str | None = None,
    ) -> ItemDTO:
        from ..coordination.audit import OP_CREATE_AC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    """
                    INSERT INTO acceptance_criteria
                        (id, project_id, uc_id, ac_id, text, done, meta)
                    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
                    RETURNING *
                    """,
                    db_id,
                    board_id,
                    uc_id,
                    ac_id,
                    text,
                    done,
                    _jsonb(meta),
                )
                if developer_id is not None:  # UC-706 (see _insert_us)
                    # UC-6405: un AC-NN se repite en cada UC; la UC dice de cuál es.
                    await record_destructive(
                        conn,
                        developer_id=developer_id,
                        project_id=board_id,
                        operation=OP_CREATE_AC,
                        target_id=ac_id,
                        metadata={"uc_id": uc_id},
                    )
        logger.info("native_item_created", item_id=db_id, type="AC")
        return self._ac_row_to_item_dto(row)

    async def _insert_comment_on_conn(
        self, conn: asyncpg.Connection, board_id: str, item_id: str, text: str
    ) -> None:
        """Append a comment to a US/UC row's ``meta.comments`` on a shared conn.

        Mirrors :meth:`add_comment` but reuses the caller's transactional
        connection (used by :meth:`ingest_atomic`). No identity re-check here —
        the caller already validated membership for the whole transaction.
        """
        from datetime import datetime, timezone

        created_at = datetime.now(timezone.utc).isoformat()
        comment = {"text": text, "created_at": created_at, "author": "native"}
        table = await self._locate_us_or_uc(conn, board_id, item_id)
        if table is None:
            return  # parent not found in this batch — skip (best-effort, like write_target)
        await conn.execute(
            f"""
            UPDATE {table}
            SET meta = jsonb_set(
                    meta,
                    '{{comments}}',
                    COALESCE(meta->'comments', '[]'::jsonb) || $3::jsonb
                ),
                updated_at = now()
            WHERE project_id = $1 AND id = $2
            """,
            board_id,
            item_id,
            _jsonb([comment]),
        )

    async def ingest_atomic(
        self,
        board_id: str,
        source_data: dict[str, Any],
        *,
        source_type: str | None = None,
    ) -> dict[str, Any]:
        """Write a whole ``_read_source`` payload in ONE transaction (UC-682).

        This is the atomic write path for batch ingestion. Unlike the generic
        :func:`server.migration.writer.write_target` (which calls ``create_item``
        per item, each acquiring its own connection and using per-item
        try/except — so a mid-way failure leaves earlier items written), this
        method acquires a SINGLE connection, opens a SINGLE transaction, and runs
        all three phases (US, UC+AC, comments) on it. Any exception propagates
        and the transaction rolls back **everything** — there is no
        partially-migrated state (UC-682 AC-10).

        Idempotency matches ``write_target``: US/UC already present (matched by
        logical id) are skipped, not duplicated. UC workflow states are written
        verbatim — ``done`` stays ``done``, ``backlog`` stays ``backlog`` (AC-12);
        no degrade-to-backlog.

        Args:
            board_id: The native ``project_id`` (tenant) to write into.
            source_data: Payload from ``_read_source``.
            source_type: Source backend type for the traceability external_id.

        Returns:
            ``{"migrated": {us, uc, ac, comments}, "skipped": int, "id_map": {...}}``.
        """
        from ..migration.writer import build_write_plan, meta_without_retired
        from ..tools.migration import ENGINE_SOURCE, _build_external_id

        # Re-validate identity + membership at commit time. The session may have
        # been open longer than the 30s identity-cache TTL during a slow
        # multi-chunk upload; this guarantees a revoked token cannot commit.
        await self._require_membership_cached(board_id)

        plan = build_write_plan(source_data, source_type)
        id_map: dict[str, str] = {}  # source_item_id -> target db id
        migrated = {"us": 0, "uc": 0, "ac": 0, "comments": 0}
        skipped = 0

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                # UC-1202: tag the whole ingestion transaction as 'import' so
                # any state transition it might produce is excluded from the
                # lifecycle metric. Defense in depth: this path INSERTs rows
                # (the 0012 UPDATE triggers never fire), but a future
                # collision-update would inherit the correct source.
                from ..coordination.lifecycle import set_lifecycle_context

                await set_lifecycle_context(conn, source="import")

                # ── Phase 1: User Stories ────────────────────────────
                for us_item in plan.us_items:
                    us_id, _ = parse_item_id(us_item.name, "US")
                    existing = await conn.fetchval(
                        "SELECT id FROM user_stories WHERE project_id = $1 AND id = $2",
                        board_id,
                        us_id,
                    )
                    if existing:
                        id_map[us_item.id] = existing
                        skipped += 1
                        continue
                    labels = list(us_item.labels) if "US" in us_item.labels else ["US", *us_item.labels]
                    meta = {**us_item.meta, "us_id": us_id, "tipo": "US"}
                    await conn.execute(
                        """
                        INSERT INTO user_stories
                            (id, project_id, name, description, state, labels, priority,
                             external_source, external_id, meta)
                        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::jsonb)
                        """,
                        us_id,
                        board_id,
                        us_item.name,
                        us_item.description,
                        us_item.state or "user_stories",
                        _jsonb(labels),
                        us_item.priority,
                        ENGINE_SOURCE,
                        _build_external_id(plan.src_type, us_item.id),
                        _jsonb(meta),
                    )
                    id_map[us_item.id] = us_id
                    migrated["us"] += 1

                # ── Phase 2: Use Cases (+ acceptance criteria) ───────
                for puc in plan.ucs:
                    uc_item = puc.item
                    uc_id, _ = parse_item_id(uc_item.name, "UC")
                    existing = await conn.fetchval(
                        "SELECT id FROM use_cases WHERE project_id = $1 AND id = $2",
                        board_id,
                        uc_id,
                    )
                    if existing:
                        id_map[uc_item.id] = existing
                        skipped += 1
                        continue
                    target_parent = id_map.get(puc.source_parent_id)
                    # UC-12501: FreeForm's list of retired criteria goes to its table, not to meta.
                    meta = {**meta_without_retired(uc_item.meta), "uc_id": uc_id, "tipo": "UC"}
                    await conn.execute(
                        """
                        INSERT INTO use_cases
                            (id, project_id, us_id, name, description, state, labels,
                             priority, external_source, external_id, meta)
                        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb)
                        """,
                        uc_id,
                        board_id,
                        target_parent,
                        uc_item.name,
                        uc_item.description,
                        uc_item.state,  # verbatim — no degrade (AC-12)
                        _jsonb(puc.labels),
                        uc_item.priority,
                        ENGINE_SOURCE,
                        _build_external_id(plan.src_type, uc_item.id),
                        _jsonb(meta),
                    )
                    id_map[uc_item.id] = uc_id
                    migrated["uc"] += 1

                    for ac in puc.acs:
                        ac_id = ac["id"]
                        await conn.execute(
                            """
                            INSERT INTO acceptance_criteria
                                (id, project_id, uc_id, ac_id, text, done, meta)
                            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
                            """,
                            f"{uc_id}::{ac_id}",
                            board_id,
                            uc_id,
                            ac_id,
                            ac["text"],
                            bool(ac.get("done")),
                            _jsonb({"ac_id": ac_id, "tipo": "AC"}),
                        )
                        migrated["ac"] += 1

                    # UC-12501: the retired criteria keep their id and stay visible on the target.
                    for r in puc.retired:
                        if not r.get("id") or not r.get("text"):
                            continue
                        status = await conn.execute(
                            """
                            INSERT INTO acceptance_criteria_retired
                                (project_id, uc_id, ac_id, text, internal, done, meta, reason,
                                 retired_by, retired_at)
                            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, COALESCE($10::timestamptz, now()))
                            ON CONFLICT (project_id, uc_id, ac_id) DO NOTHING
                            """,
                            board_id,
                            uc_id,
                            str(r["id"]),
                            str(r["text"]),
                            bool(r.get("internal")),
                            bool(r.get("done")),
                            _jsonb({k: r[k] for k in ("verdict", "evidence", "verification") if r.get(k) is not None}),
                            str(r.get("reason") or "retirado antes de la migración"),
                            r.get("retired_by"),
                            _parse_ts(r.get("retired_at")),
                        )
                        migrated["retired_ac"] = migrated.get("retired_ac", 0) + int(status.split()[-1])

                    # UC-12502: the approval of its criteria travels with who and when.
                    if puc.approval and puc.approval.get("fingerprint"):
                        await conn.execute(
                            """
                            INSERT INTO uc_criteria_approvals
                                (project_id, uc_id, fingerprint, criteria, approved_by, session_id,
                                 source, approved_at)
                            VALUES ($1, $2, $3, $4::jsonb, $5, $6, 'person', COALESCE($7::timestamptz, now()))
                            """,
                            board_id,
                            uc_id,
                            puc.approval["fingerprint"],
                            _jsonb(puc.approval.get("criteria") or []),
                            puc.approval.get("by"),
                            puc.approval.get("session_id"),
                            _parse_ts(puc.approval.get("at")),
                        )
                        migrated["approvals"] = migrated.get("approvals", 0) + 1

                # ── Phase 3: Comments (audit trail) ──────────────────
                for source_item_id, comments in plan.comments_data.items():
                    target_item_id = id_map.get(source_item_id)
                    if not target_item_id:
                        continue
                    for comment in comments:
                        ts = comment.get("created_at", "")
                        text = f"[Migrated from {plan.src_type} — {ts}]\n{comment['text']}"
                        await self._insert_comment_on_conn(conn, board_id, target_item_id, text)
                        migrated["comments"] += 1

        logger.info(
            "native_ingest_atomic_complete",
            project_id=board_id,
            migrated=migrated,
            skipped=skipped,
        )
        return {"migrated": migrated, "skipped": skipped, "id_map": id_map}

    async def update_item(
        self,
        board_id: str,
        item_id: str,
        *,
        name: str | None = None,
        description: str | None = None,
        state: str | None = None,
        labels: list[str] | None = None,
        parent_id: str | None = None,
        priority: str | None = None,
        external_source: str | None = None,
        external_id: str | None = None,
        meta: dict[str, Any] | None = None,
    ) -> ItemDTO:
        """Update a US or UC. Increments ``version`` on success.

        Optimistic concurrency: pass ``meta={"expected_version": N}`` to make
        the UPDATE guarded by ``version = N``. On a version mismatch (row
        exists, different version) a :class:`StaleVersionError` is raised and
        the row is unchanged. See the module docstring.
        """
        dev = await self._require_membership_cached(board_id)
        clean_meta, expected = _split_expected_version(meta)

        # Determine which table holds the item.
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_us_or_uc(conn, board_id, item_id)
            if table is None:
                raise ValueError(f"Item {item_id} not found")

            set_clauses: list[str] = []
            params: list[Any] = []

            def add(expr_template: str, value: Any) -> None:
                """Append a param and a SET fragment.

                ``expr_template`` uses ``{p}`` as the placeholder for the
                positional parameter (e.g. ``"name = {p}"`` or
                ``"meta = meta || {p}::jsonb"``).
                """
                params.append(value)
                set_clauses.append(expr_template.format(p=f"${len(params)}"))

            if name is not None:
                add("name = {p}", name)
            if description is not None:
                add("description = {p}", description)
            if state is not None:
                add("state = {p}", state)
            if labels is not None:
                add("labels = {p}::jsonb", _jsonb(labels))
            if priority is not None:
                add("priority = {p}", priority)
            if external_source is not None:
                add("external_source = {p}", external_source)
            if external_id is not None:
                add("external_id = {p}", external_id)
            if table == "use_cases" and parent_id is not None:
                add("us_id = {p}", parent_id)
            if clean_meta is not None:
                # MERGE into existing meta (mirror FreeForm's update semantics).
                add("meta = meta || {p}::jsonb", _jsonb(clean_meta))

            # Always bump version + updated_at on a successful UPDATE.
            set_clauses.append("version = version + 1")
            set_clauses.append("updated_at = now()")

            params.append(board_id)
            board_param = f"${len(params)}"
            params.append(item_id)
            id_param = f"${len(params)}"

            where = f"project_id = {board_param} AND id = {id_param}"
            if expected is not None:
                params.append(expected)
                where += f" AND version = ${len(params)}"

            sql = f"UPDATE {table} SET {', '.join(set_clauses)} WHERE {where} RETURNING *"

            async def _update_and_audit() -> Any:
                inner_row = await conn.fetchrow(sql, *params)
                if inner_row is None:
                    await self._raise_if_stale(conn, table, board_id, item_id, expected)
                    # No expected version but still no row → row vanished mid-update.
                    raise ValueError(f"Item {item_id} not found")

                # UC-513: audit the US/UC update so the detail view refreshes live
                # (audit_log broadcast trigger + useProjectRealtime). The operation
                # distinguishes US from UC by the table the item lives in.
                from ..coordination.audit import (
                    OP_UPDATE_UC,
                    OP_UPDATE_US,
                    record_destructive,
                )

                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation=OP_UPDATE_US if table == "user_stories" else OP_UPDATE_UC,
                    target_id=item_id,
                )
                return inner_row

            if state is not None:
                # UC-1202: a state change fires the 0012 lifecycle triggers,
                # which read app.developer_id from a per-transaction GUC (SET
                # LOCAL needs an open transaction). Wrapping UPDATE + audit in
                # one transaction also makes them atomic — previously they were
                # two separate autocommits.
                from ..coordination.lifecycle import set_lifecycle_context

                async with conn.transaction():
                    await set_lifecycle_context(conn, developer_id=dev.developer_id)
                    row = await _update_and_audit()
            else:
                row = await _update_and_audit()

        return self._us_row_to_dto(row) if table == "user_stories" else self._uc_row_to_dto(row)

    async def _locate_us_or_uc(self, conn: asyncpg.Connection, board_id: str, item_id: str) -> str | None:
        """Return the table name holding the item, or None."""
        exists_us = await conn.fetchval(
            "SELECT 1 FROM user_stories WHERE project_id = $1 AND id = $2",
            board_id,
            item_id,
        )
        if exists_us:
            return "user_stories"
        exists_uc = await conn.fetchval(
            "SELECT 1 FROM use_cases WHERE project_id = $1 AND id = $2",
            board_id,
            item_id,
        )
        if exists_uc:
            return "use_cases"
        return None

    async def _raise_if_stale(
        self,
        conn: asyncpg.Connection,
        table: str,
        board_id: str,
        item_id: str,
        expected: int | None,
    ) -> None:
        """Raise StaleVersionError if the row exists with a different version."""
        if expected is None:
            return
        # Table name is from a fixed allow-list (set internally), never user input.
        actual = await conn.fetchval(
            f"SELECT version FROM {table} WHERE project_id = $1 AND id = $2",
            board_id,
            item_id,
        )
        if actual is not None:
            raise StaleVersionError(item_id, expected, actual)

    async def find_item_by_field(self, board_id: str, field_name: str, value: str) -> ItemDTO | None:
        await self._require_read_access(board_id)
        # us_id / uc_id / ac_id resolve directly to the primary key (id) of the
        # respective table. Other fields fall back to a meta scan over list_items.
        if field_name == "us_id":
            pool = await self._pool()
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    "SELECT * FROM user_stories WHERE project_id = $1 AND id = $2",
                    board_id,
                    value,
                )
            return self._us_row_to_dto(row) if row else None
        if field_name == "uc_id":
            pool = await self._pool()
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    "SELECT * FROM use_cases WHERE project_id = $1 AND id = $2",
                    board_id,
                    value,
                )
            return self._uc_row_to_dto(row) if row else None
        if field_name == "ac_id":
            pool = await self._pool()
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    "SELECT * FROM acceptance_criteria WHERE project_id = $1 AND ac_id = $2 LIMIT 1",
                    board_id,
                    value,
                )
            return self._ac_row_to_item_dto(row) if row else None

        # Generic fallback: scan items for a matching meta field or label.
        items = await self.list_items(board_id)
        for item in items:
            if field_name == "tipo":
                if value in item.labels:
                    return item
            elif item.meta.get(field_name) == value:
                return item
        return None

    async def get_item_children(self, board_id: str, parent_id: str) -> list[ItemDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            # Children of a US are UCs; children of a UC are ACs.
            uc_rows = await conn.fetch(
                "SELECT * FROM use_cases WHERE project_id = $1 AND us_id = $2 ORDER BY id",
                board_id,
                parent_id,
            )
            ac_rows = await conn.fetch(
                "SELECT * FROM acceptance_criteria WHERE project_id = $1 AND uc_id = $2 ORDER BY id",
                board_id,
                parent_id,
            )
        children: list[ItemDTO] = []
        children.extend(self._uc_row_to_dto(r) for r in uc_rows)
        children.extend(self._ac_row_to_item_dto(r) for r in ac_rows)
        return children

    # ── SpecBackend: Acceptance Criteria ─────────────────────────

    async def get_uc_acceptance(self, board_id: str, uc_item_id: str) -> dict[str, Any] | None:
        """La aceptación humana de la UC (US-76 · UC-7601). Solo lectura: la escribe el panel."""
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT a.accepted_by_developer_id, a.accepted_at, d.display_name "
                "FROM uc_acceptances a LEFT JOIN developers d "
                "ON d.developer_id = a.accepted_by_developer_id "
                "WHERE a.project_id = $1 AND a.uc_id = $2",
                board_id,
                uc_item_id,
            )
        if row is None:
            return None
        return {
            "by": row["display_name"] or row["accepted_by_developer_id"],
            "by_id": row["accepted_by_developer_id"],
            "at": row["accepted_at"].isoformat(),
        }

    # ── Revisión independiente (UC-12402) ────────────────────────

    async def set_uc_implementer(self, board_id: str, uc_item: Any, implementer: dict[str, Any]) -> None:
        """Quién arrancó la UC, en su ``meta``: sin versión nueva ni evento (no es un cambio de la spec)."""
        await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            await conn.execute(
                "UPDATE use_cases SET meta = meta || jsonb_build_object('implementer', $3::jsonb) "
                "WHERE project_id = $1 AND id = $2",
                board_id,
                uc_item.id,
                _jsonb(implementer),
            )

    async def record_review_verdict(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Una fila de ``uc_review_verdicts`` (migración 0036), con la fecha del servidor."""
        await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                INSERT INTO uc_review_verdicts
                    (project_id, uc_id, verdict, by_kind, developer_id, session_id, agent_id, agent_type,
                     independent, reason)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                RETURNING at
                """,
                board_id,
                uc_item.id,
                record["verdict"],
                record.get("by_kind", "agent"),
                record.get("developer_id"),
                record.get("session_id"),
                record.get("agent_id"),
                record.get("agent_type"),
                bool(record.get("independent")),
                record.get("reason"),
            )
        return {**record, "at": row["at"].isoformat()}

    async def get_review_verdicts(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        from ..review import MAX_VERDICTS

        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT verdict, by_kind, developer_id, session_id, agent_id, agent_type, independent, reason, at, "
                "voided_at FROM uc_review_verdicts WHERE project_id = $1 AND uc_id = $2 "
                "ORDER BY at DESC, id DESC LIMIT $3",
                board_id,
                uc_item.id,
                MAX_VERDICTS,
            )
        # 0037: voided_at solo si caducó (la UC volvió a trabajo); las fechas, en ISO.
        return [
            {k: (r[k].isoformat() if k in ("at", "voided_at") else r[k]) for k in r.keys() if r[k] is not None}
            for r in reversed(rows)
        ]

    async def void_review_verdicts(self, board_id: str, uc_item: Any, at: str) -> None:
        """Nada que hacer: el trigger de estado de la UC los caduca en la misma transacción (0037)."""
        return None

    # ── Aprobación de los criterios (UC-12502, migración 0040) ──

    async def record_criteria_approval(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> dict[str, Any]:
        """Una fila de ``uc_criteria_approvals``: quién sale de la sesión, la fecha del servidor."""
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                INSERT INTO uc_criteria_approvals
                    (project_id, uc_id, fingerprint, criteria, approved_by, session_id, source)
                VALUES ($1, $2, $3, $4::jsonb, $5, $6, 'person')
                RETURNING approved_at
                """,
                board_id,
                uc_item.id,
                record["fingerprint"],
                _jsonb(record.get("criteria") or []),
                dev.developer_id,
                record.get("session_id"),
            )
        return {**record, "by": dev.developer_id, "at": row["approved_at"].isoformat(), "source": "person"}

    async def import_criteria_approval(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> dict[str, Any] | None:
        """Una aprobación de otro tablero (migración o espejo): conserva quién y cuándo."""
        await self._require_membership_cached(board_id)
        if not record.get("fingerprint"):
            return None
        pool = await self._pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO uc_criteria_approvals
                    (project_id, uc_id, fingerprint, criteria, approved_by, session_id, source, approved_at)
                VALUES ($1, $2, $3, $4::jsonb, $5, $6, 'person', COALESCE($7::timestamptz, now()))
                """,
                board_id,
                uc_item.id,
                record["fingerprint"],
                _jsonb(record.get("criteria") or []),
                record.get("by"),
                record.get("session_id"),
                _parse_ts(record.get("at")),
            )
        return record

    async def get_criteria_approval(self, board_id: str, uc_item: Any) -> dict[str, Any] | None:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                "SELECT fingerprint, criteria, approved_by, session_id, source, approved_at "
                "FROM uc_criteria_approvals WHERE project_id = $1 AND uc_id = $2 "
                "ORDER BY approved_at DESC, id DESC LIMIT 1",
                board_id,
                uc_item.id,
            )
        if row is None:
            return None
        out = {
            "fingerprint": row["fingerprint"],
            "criteria": _from_jsonb(row["criteria"]) or [],
            "by": row["approved_by"],
            "at": row["approved_at"].isoformat(),
            "source": row["source"],
        }
        if row["session_id"]:
            out["session_id"] = row["session_id"]
        return out

    # ── Un solo sí para un bloque de casos (UC-17801, migración 0048) ──

    @staticmethod
    async def _last_block(conn: Any, board_id: str, block_id: str) -> dict[str, Any] | None:
        """El último sí del bloque, como lo enseña ``get_block``, o None."""
        row = await conn.fetchrow(
            """
            SELECT b.approved_by, COALESCE(NULLIF(d.display_name, ''), b.approved_by) AS by_name, b.approved_at,
                   b.covers, b.week_limit, b.page, b.cases
            FROM block_approvals b LEFT JOIN developers d ON d.developer_id = b.approved_by
            WHERE b.project_id = $1 AND b.block_id = $2 ORDER BY b.id DESC LIMIT 1
            """,
            board_id,
            block_id,
        )
        if row is None:
            return None
        return {
            "by": row["approved_by"],
            "by_name": row["by_name"],
            "at": row["approved_at"].isoformat(),
            "covers": list(row["covers"]),
            "week_limit": row["week_limit"],
            "page": row["page"],
            "cases": _from_jsonb(row["cases"]),
        }

    @staticmethod
    async def _criteria_of(conn: Any, board_id: str, uc_ids: list[str]) -> dict[str, list[dict[str, Any]]]:
        """Los criterios vigentes de cada UC, en orden de id."""
        found: dict[str, list[dict[str, Any]]] = {uc_id: [] for uc_id in uc_ids}
        for row in await conn.fetch(
            "SELECT uc_id, ac_id, text, internal FROM acceptance_criteria "
            "WHERE project_id = $1 AND uc_id = ANY($2::text[])",
            board_id,
            uc_ids,
        ):
            found[row["uc_id"]].append({"id": row["ac_id"], "text": row["text"], "internal": row["internal"]})
        return {uc_id: sorted(acs, key=lambda ac: id_number(ac["id"])) for uc_id, acs in found.items()}

    @staticmethod
    async def _all_approved(conn: Any, board_id: str, prints: dict[str, str]) -> bool:
        """Si la última aprobación de cada UC es de esos criterios: lo que miran ``get_uc`` y ``start_uc``."""
        rows = await conn.fetch(
            "SELECT DISTINCT ON (uc_id) uc_id, fingerprint FROM uc_criteria_approvals "
            "WHERE project_id = $1 AND uc_id = ANY($2::text[]) ORDER BY uc_id, approved_at DESC, id DESC",
            board_id,
            list(prints),
        )
        return {r["uc_id"]: r["fingerprint"] for r in rows} == prints

    async def record_block_approval(self, board_id: str, block: dict[str, Any]) -> dict[str, Any]:
        """Una fila de ``block_approvals`` y una de ``uc_criteria_approvals`` por caso, en una transacción."""
        dev = await self._require_membership_cached(board_id)
        cases = {c["uc_id"]: c for c in block["cases"]}
        ids = list(cases)
        wanted = list(dict.fromkeys([*ids, *(uc for c in block["cases"] for uc in c["depends_on"])]))
        pool = await self._pool()
        async with pool.acquire() as conn, conn.transaction():
            # Dos síes al mismo bloque van de uno en uno: el segundo ve lo que dejó el primero.
            await conn.execute("SELECT pg_advisory_xact_lock(hashtext($1))", f"block:{board_id}:{block['id']}")
            # Ninguna se borra hasta que acabe. Un criterio sí puede cambiar a la vez: es un cambio de después del sí.
            rows = await conn.fetch(
                "SELECT id, name FROM use_cases WHERE project_id = $1 AND id = ANY($2::text[]) "
                "AND state <> 'archived' ORDER BY id FOR KEY SHARE",
                board_id,
                wanted,
            )
            names = {r["id"]: parse_item_id(r["name"], "UC")[1] for r in rows}
            lost = [uc_id for uc_id in wanted if uc_id not in names]
            if lost:
                return {"status": "not_found", "uc_ids": lost}
            now = {k: criteria_snapshot(v) for k, v in (await self._criteria_of(conn, board_id, ids)).items()}
            prints = {uc_id: criteria_fingerprint(now[uc_id]) for uc_id in ids}
            changed = [uc_id for uc_id in ids if prints[uc_id] != cases[uc_id]["fingerprint"]]
            if changed:
                return {"status": "criteria_changed", "changed": [
                    {"uc_id": i, "name": names[i], "criteria": now[i], "fingerprint": prints[i]} for i in changed
                ]}
            empty = [uc_id for uc_id in ids if not now[uc_id]]
            if empty:
                return {"status": "no_criteria", "uc_ids": empty}
            last = await self._last_block(conn, board_id, block["id"])
            # Unos criterios que cambiaron, se aprobaron sueltos y volvieron a como estaban piden otra vez el mismo sí.
            repeated = same_block(last, block) and await self._all_approved(conn, board_id, prints)
            if not repeated:
                # La hora se toma con el bloqueo ya puesto: el sí de id mayor es también el más reciente.
                at = await conn.fetchval(
                    """
                    INSERT INTO block_approvals
                        (project_id, block_id, cases, covers, week_limit, page, approved_by, session_id, approved_at)
                    VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8, clock_timestamp()) RETURNING approved_at
                    """,
                    board_id,
                    block["id"],
                    _jsonb(block["cases"]),
                    block["covers"],
                    block["week_limit"],
                    block["page"],
                    dev.developer_id,
                    block["session_id"],
                )
                await conn.execute(
                    """
                    INSERT INTO uc_criteria_approvals
                        (project_id, uc_id, fingerprint, criteria, approved_by, session_id, source, approved_at)
                    SELECT $1, c.uc_id, c.fingerprint, c.criteria::jsonb, $5, $6, 'person', $7
                    FROM unnest($2::text[], $3::text[], $4::text[]) AS c(uc_id, fingerprint, criteria)
                    """,
                    board_id,
                    ids,
                    [prints[uc_id] for uc_id in ids],
                    [_jsonb(now[uc_id]) for uc_id in ids],
                    dev.developer_id,
                    block["session_id"],
                    at,
                )
                last = await self._last_block(conn, board_id, block["id"])
        said = {"by": last["by"], "at": last["at"], "session_id": block["session_id"], "source": "person"}
        return {
            "status": "unchanged" if repeated else "saved",
            "block": {"id": block["id"], **last},
            "approved": [{"uc_id": i, "fingerprint": prints[i], "criteria": now[i], **said} for i in ids],
        }

    async def get_block(
        self, board_id: str, block_id: str, uc_ids: list[str], epic_id: str | None,
    ) -> dict[str, Any]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        # Una consulta por tabla, y todas ven el mismo momento.
        async with pool.acquire() as conn, conn.transaction(isolation="repeatable_read", readonly=True):
            epic = None
            if epic_id is not None:
                epic = await conn.fetchrow(
                    "SELECT id, name FROM epics WHERE project_id = $1 AND id = $2", board_id, epic_id
                )
                if epic is None:
                    raise EpicError(EPIC_NOT_FOUND, f"{epic_id} does not exist.")
            approval = await self._last_block(conn, board_id, block_id)
            agreed = {c["uc_id"]: c["fingerprint"] for c in approval["cases"]} if approval else {}
            asked = list(dict.fromkeys([*agreed, *uc_ids]))
            rows = await conn.fetch(
                """
                SELECT u.id, u.name, u.state, u.us_id, s.name AS us_name, u.meta ->> 'satellite' AS satellite,
                       u.meta ->> 'pantallas' AS screens
                FROM use_cases u LEFT JOIN user_stories s ON s.project_id = u.project_id AND s.id = u.us_id
                WHERE u.project_id = $1 AND u.state <> 'archived' AND (u.id = ANY($2::text[]) OR s.epic_id = $3::text)
                """,
                board_id,
                asked,
                epic_id,
            )
            place = {uc_id: n for n, uc_id in enumerate(asked)}
            rows.sort(key=lambda r: (place.get(r["id"], len(place)), id_number(r["us_id"]), id_number(r["id"])))
            criteria = await self._criteria_of(conn, board_id, [r["id"] for r in rows])
            prints = {uc_id: criteria_fingerprint(acs) for uc_id, acs in criteria.items()}
            changed = [uc_id for uc_id in prints if case_state(approval, uc_id, prints[uc_id]) == "changed"]
            copies = await conn.fetch(
                """
                SELECT DISTINCT ON (a.uc_id) a.uc_id, a.criteria FROM uc_criteria_approvals a
                JOIN unnest($2::text[], $3::text[]) AS w(uc_id, fingerprint) USING (uc_id, fingerprint)
                WHERE a.project_id = $1 ORDER BY a.uc_id, a.id DESC
                """,
                board_id,
                changed,
                [agreed[uc_id] for uc_id in changed],
            ) if changed else []
        approved = {r["uc_id"]: _from_jsonb(r["criteria"]) or [] for r in copies}
        cases = []
        for row in rows:
            uc_id = row["id"]
            case = {
                "uc_id": uc_id,
                "name": parse_item_id(row["name"], "UC")[1],
                "us_id": row["us_id"],
                "us_name": parse_item_id(row["us_name"] or "", "US")[1],
                "satellite": row["satellite"] or None,
                "status": row["state"],
                "screens": [s.strip() for s in (row["screens"] or "").split(",") if s.strip()],
                "criteria": criteria[uc_id],
                "fingerprint": prints[uc_id],
                "approval": case_state(approval, uc_id, prints[uc_id]),
            }
            if case["approval"] == "changed":
                case["changes"] = criteria_changes(approved.get(uc_id, []), criteria_snapshot(criteria[uc_id]))
            cases.append(case)
        return {
            "approval": approval,
            "epic": dict(epic) if epic else None,
            "cases": cases,
            "missing": [uc_id for uc_id in asked if uc_id not in criteria],
        }

    # ── Pasada por riesgo de la historia (UC-14902, migración 0041) ──

    @staticmethod
    def _story_risk_row(row: Any) -> dict[str, Any]:
        out = {
            "verdict": row["verdict"],
            "rule_version": row["rule_version"],
            "files": _from_jsonb(row["files"]) or [],
            "triggers": _from_jsonb(row["triggers"]) or [],
            "by": row["checked_by"],
            "at": row["checked_at"].isoformat(),
        }
        if row["session_id"]:
            out["session_id"] = row["session_id"]
        if row["verdict"] == "riesgo":
            out["findings"] = _from_jsonb(row["findings"]) if row["findings"] is not None else None
            out["reviewed_at"] = row["reviewed_at"].isoformat() if row["reviewed_at"] else None
        return out

    async def get_story_risk(self, board_id: str, us_item: Any) -> dict[str, Any]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                """
                SELECT DISTINCT ON (verdict) verdict, rule_version, files, triggers, findings,
                       checked_by, session_id, checked_at, reviewed_at
                FROM story_risk_checks WHERE project_id = $1 AND us_id = $2
                ORDER BY verdict, checked_at DESC, id DESC
                """,
                board_id,
                us_item.id,
            )
        by_verdict = {r["verdict"]: self._story_risk_row(r) for r in rows}
        return {"latest": by_verdict.get("sin_riesgo"), "review": by_verdict.get("riesgo")}

    async def record_story_risk_check(
        self, board_id: str, us_item: Any, record: dict[str, Any],
    ) -> dict[str, Any]:
        """Un «sin riesgo»: una fila nueva (cuenta la última); quién sale de la sesión."""
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                INSERT INTO story_risk_checks
                    (project_id, us_id, verdict, rule_version, files, triggers, checked_by, session_id)
                VALUES ($1, $2, 'sin_riesgo', $3, $4::jsonb, $5::jsonb, $6, $7)
                RETURNING verdict, rule_version, files, triggers, findings, checked_by, session_id,
                          checked_at, reviewed_at
                """,
                board_id,
                us_item.id,
                record["rule_version"],
                _jsonb(record.get("files") or []),
                _jsonb(record.get("triggers") or []),
                dev.developer_id,
                record.get("session_id"),
            )
        return self._story_risk_row(row)

    async def record_story_review(
        self, board_id: str, us_item: Any, record: dict[str, Any],
    ) -> tuple[bool, dict[str, Any]]:
        """La revisión única: el índice único parcial decide entre dos intentos a la vez."""
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        cols = "verdict, rule_version, files, triggers, findings, checked_by, session_id, checked_at, reviewed_at"
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                f"""
                INSERT INTO story_risk_checks
                    (project_id, us_id, verdict, rule_version, files, triggers, checked_by, session_id)
                VALUES ($1, $2, 'riesgo', $3, $4::jsonb, $5::jsonb, $6, $7)
                ON CONFLICT (project_id, us_id) WHERE verdict = 'riesgo' DO NOTHING
                RETURNING {cols}
                """,
                board_id,
                us_item.id,
                record["rule_version"],
                _jsonb(record.get("files") or []),
                _jsonb(record.get("triggers") or []),
                dev.developer_id,
                record.get("session_id"),
            )
            if row is not None:
                return True, self._story_risk_row(row)
            row = await conn.fetchrow(
                f"SELECT {cols} FROM story_risk_checks "
                "WHERE project_id = $1 AND us_id = $2 AND verdict = 'riesgo'",
                board_id,
                us_item.id,
            )
        return False, self._story_risk_row(row)

    async def record_story_review_findings(
        self, board_id: str, us_item: Any, findings: list[dict[str, Any]], at: str,
    ) -> tuple[bool, dict[str, Any] | None]:
        await self._require_membership_cached(board_id)
        pool = await self._pool()
        cols = "verdict, rule_version, files, triggers, findings, checked_by, session_id, checked_at, reviewed_at"
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                f"""
                UPDATE story_risk_checks SET findings = $3::jsonb, reviewed_at = now()
                WHERE project_id = $1 AND us_id = $2 AND verdict = 'riesgo' AND reviewed_at IS NULL
                RETURNING {cols}
                """,
                board_id,
                us_item.id,
                _jsonb(findings),
            )
            if row is not None:
                return True, self._story_risk_row(row)
            row = await conn.fetchrow(
                f"SELECT {cols} FROM story_risk_checks "
                "WHERE project_id = $1 AND us_id = $2 AND verdict = 'riesgo'",
                board_id,
                us_item.id,
            )
        return False, (self._story_risk_row(row) if row is not None else None)

    # ── El sello del examen (UC-17302, migración 0044) ──

    #: Las listas pueden llevar miles de rutas: la base cuenta por clase y recorta el código.
    _SEAL_COLS = f"""
        repo, number, commit_sha, rule_version, fingerprint, criteria, reason, sealed_by, sealed_at,
        (SELECT jsonb_object_agg(kind, n) FROM (
            SELECT f->>'kind' AS kind, count(*) AS n FROM jsonb_array_elements(files) AS f GROUP BY 1
        ) AS by_kind) AS files,
        jsonb_path_query_array(code_files, '$[0 to {SHOWN_FILES - 1}]') AS code_files,
        jsonb_array_length(code_files) AS code_files_total,
        (SELECT s.commit_sha FROM uc_exam_seals s
         WHERE s.project_id = uc_exam_seals.project_id AND s.uc_id = uc_exam_seals.uc_id
           AND lower(s.repo) = lower(uc_exam_seals.repo) ORDER BY s.id LIMIT 1) AS first_commit
    """

    @staticmethod
    def _seal_row(row: Any) -> dict[str, Any]:
        return {
            **{k: row[k] for k in ("repo", "number", "rule_version", "fingerprint", "reason", "code_files_total",
                                   "first_commit")},
            **{k: _from_jsonb(row[k]) for k in ("files", "code_files", "criteria")},
            "commit": row["commit_sha"],
            "by": row["sealed_by"],
            "at": row["sealed_at"].isoformat(),
        }

    async def get_exam_seals(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                f"""
                SELECT DISTINCT ON (lower(repo)) {self._SEAL_COLS} FROM uc_exam_seals
                WHERE project_id = $1 AND uc_id = $2 ORDER BY lower(repo), id DESC
                """,
                board_id,
                uc_item.id,
            )
        return [self._seal_row(r) for r in rows]

    async def record_exam_seal(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> tuple[str, dict[str, Any]]:
        """Una fila nueva, salvo que el examen sea el mismo; quién sale de la sesión y la fecha, de la base.

        El bloqueo de la UC ordena dos sellos a la vez: el segundo ya lee el del primero. El nombre del
        repositorio no distingue mayúsculas, como en GitHub: se queda el del primer sello.
        """
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    "SELECT 1 FROM use_cases WHERE project_id = $1 AND id = $2 FOR UPDATE",
                    board_id,
                    uc_item.id,
                )
                row = await conn.fetchrow(
                    f"SELECT {self._SEAL_COLS} FROM uc_exam_seals WHERE project_id = $1 AND uc_id = $2 "
                    "AND lower(repo) = lower($3) ORDER BY id DESC LIMIT 1",
                    board_id,
                    uc_item.id,
                    record["repo"],
                )
                last = self._seal_row(row) if row is not None else None
                if last:
                    if last["fingerprint"] == record["fingerprint"] and not changed_criteria(
                        last["criteria"], record["criteria"]
                    ):
                        return "unchanged", last
                    if not record["reason"]:
                        return "reason_required", last
                row = await conn.fetchrow(
                    f"""
                    INSERT INTO uc_exam_seals
                        (project_id, uc_id, repo, number, commit_sha, rule_version, fingerprint,
                         files, code_files, criteria, reason, sealed_by)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12)
                    RETURNING {self._SEAL_COLS}
                    """,
                    board_id,
                    uc_item.id,
                    last["repo"] if last else record["repo"],
                    last["number"] + 1 if last else 1,
                    record["commit"],
                    record["rule_version"],
                    record["fingerprint"],
                    _jsonb(record["files"]),
                    _jsonb(record["code_files"]),
                    _jsonb(record["criteria"]),
                    record["reason"] if last else None,
                    dev.developer_id,
                )
        return "sealed", self._seal_row(row)

    # ── Si el examen cambió después del sello (UC-17303, migración 0045) ──

    async def get_exam_checks(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                f"""
                SELECT repo, commit_sha, seal_commit, changed, marks, criteria, on_github, checked_by, checked_at,
                       jsonb_path_query_array(files, '$[0 to {SHOWN_FILES - 1}]') AS files,
                       jsonb_array_length(files) AS files_total
                FROM uc_exam_checks WHERE project_id = $1 AND uc_id = $2 ORDER BY repo
                """,
                board_id,
                uc_item.id,
            )
        return [
            {
                **{k: r[k] for k in ("repo", "seal_commit", "changed", "files_total", "on_github")},
                **{k: _from_jsonb(r[k]) for k in ("files", "marks")},
                "changed_criteria": _from_jsonb(r["criteria"]),
                "commit": r["commit_sha"],
                "by": r["checked_by"],
                "at": r["checked_at"].isoformat(),
            }
            for r in rows
        ]

    async def record_exam_check(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Compara la entrega con el sello y la deja en la fila de su repositorio, con el nombre del sello.

        Los sellos de un repositorio son una sola serie aunque su nombre cambie de mayúsculas: si no, volver a
        sellar con otras escondería lo que cambió. Por eso el número del último es cuántos hay.

        ``record`` no va firmado: lo que da por cambiado el último recibo de ese repositorio sigue cambiado.
        """
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                # El mismo bloqueo que al sellar: el primer sello y el último son de la misma foto.
                await conn.execute(
                    "SELECT 1 FROM use_cases WHERE project_id = $1 AND id = $2 FOR UPDATE", board_id, uc_item.id
                )
                body = await conn.fetchval(
                    "SELECT body FROM uc_receipts WHERE project_id = $1 AND uc_id = $2 AND lower(repo) = lower($3) "
                    "ORDER BY id DESC LIMIT 1",
                    board_id,
                    uc_item.id,
                    record["repo"],
                )
                signed = json.loads(body)["exam"] if body else None
                return await self._compare_exam(conn, dev, (board_id, uc_item.id), record, signed)

    async def _compare_exam(
        self, conn: Any, dev: "Developer", uc: tuple[str, str], record: dict[str, Any],
        signed: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Lo de record_exam_check con la conexión y el bloqueo de la UC de quien llama.

        ``signed``: el examen del último recibo, si ``record`` no es el de un recibo.
        """
        seals = "FROM uc_exam_seals WHERE project_id = $1 AND uc_id = $2 AND lower(repo) = lower($3) ORDER BY id"
        first = await conn.fetchrow(
            f"SELECT repo, commit_sha, rule_version, files, sealed_at {seals} LIMIT 1", *uc, record["repo"]
        )
        last = await conn.fetchrow(
            f"SELECT {self._SEAL_COLS}, count(*) OVER () AS total {seals} DESC LIMIT 1", *uc, record["repo"]
        )
        repo = first["repo"] if first else record["repo"]
        number = last["total"] if last else 0
        sealed = {"rule_version": first["rule_version"], "files": _from_jsonb(first["files"])} if first else None
        check = compare_exam(
            sealed,
            {**self._seal_row(last), "number": number} if last else None,
            with_signed_changes(sealed, record, signed) if signed else record,
        )
        await conn.execute(
            """
            INSERT INTO uc_exam_checks
                (project_id, uc_id, repo, commit_sha, rule_version, seal_number, seal_commit, sealed_at,
                 changed, fingerprint, files, marks, criteria, on_github, checked_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15)
            ON CONFLICT (project_id, uc_id, lower(repo)) DO UPDATE SET
                (repo, commit_sha, rule_version, seal_number, seal_commit, sealed_at, changed,
                 fingerprint, files, marks, criteria, on_github, checked_by, checked_at) =
                (EXCLUDED.repo, EXCLUDED.commit_sha, EXCLUDED.rule_version, EXCLUDED.seal_number,
                 EXCLUDED.seal_commit, EXCLUDED.sealed_at, EXCLUDED.changed, EXCLUDED.fingerprint,
                 EXCLUDED.files, EXCLUDED.marks, EXCLUDED.criteria, EXCLUDED.on_github,
                 EXCLUDED.checked_by, EXCLUDED.checked_at)
            """,
            *uc,
            repo,
            record["commit"],
            record["rule_version"],
            number,
            first["commit_sha"] if first else None,
            first["sealed_at"] if first else None,
            check["changed"],
            check["fingerprint"],
            _jsonb(check["files"]),
            _jsonb(check["marks"]),
            _jsonb(check["changed_criteria"]),
            record["on_github"],
            dev.developer_id,
        )
        accepted = await conn.fetchrow(
            "SELECT exam_seen FROM uc_acceptances WHERE project_id = $1 AND uc_id = $2", *uc
        )
        acceptance = "none"
        if accepted:
            seen = {name.lower(): shown for name, shown in (_from_jsonb(accepted["exam_seen"]) or {}).items()}
            acceptance = "seen" if seen.get(repo.lower()) == check["fingerprint"] else "unseen"
        return {**check, "repo": repo, "acceptance": acceptance}

    # ── Las claves de los equipos y sus recibos (UC-17401, migración 0046) ──

    async def register_verifier(self, board_id: str, record: dict[str, str]) -> tuple[bool, dict[str, Any]]:
        """Añade la clave si no está; si está, su fila se queda como estaba. El estado de partida lo pone la base."""
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            created = await conn.fetchval(
                """
                INSERT INTO verifiers (project_id, fingerprint, public_key, name, requested_by)
                VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING true
                """,
                board_id,
                record["fingerprint"],
                record["public_key"],
                record["name"],
                dev.developer_id,
            )
        return bool(created), await self.get_verifier(board_id, record["fingerprint"])

    async def get_verifier(self, board_id: str, fingerprint: str) -> dict[str, Any] | None:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                SELECT fingerprint, public_key, name, state, requested_at, authorized_by, authorized_at, revoked_at
                FROM verifiers WHERE project_id = $1 AND fingerprint = $2
                """,
                board_id,
                fingerprint,
            )
        if row is None:
            return None
        return {k: v.isoformat() if isinstance(v, datetime) else v for k, v in row.items()}

    async def get_machine_receipts(self, board_id: str, uc_item: Any) -> dict[str, Any]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        uc = (board_id, uc_item.id)
        async with pool.acquire() as conn:
            criteria = await conn.fetch(
                "SELECT ac_id, signed, machine, repo, commit_sha, signed_at AS started_at FROM v_ac_machine_receipt "
                "WHERE project_id = $1 AND uc_id = $2", *uc
            )
            authorized = await conn.fetchval(
                "SELECT count(*) FROM verifiers WHERE project_id = $1 AND state = 'authorized'", board_id
            )
            last = await conn.fetch(
                """
                SELECT DISTINCT ON (lower(u.repo)) u.repo, u.commit_sha, u.green, u.started_at, v.name AS machine
                FROM uc_receipts u
                JOIN verifiers v ON v.project_id = u.project_id AND v.fingerprint = u.verifier
                WHERE u.project_id = $1 AND u.uc_id = $2 ORDER BY lower(u.repo), u.id DESC
                """,
                *uc,
            )

        def shown(row: Any) -> dict[str, Any]:
            return {"machine": row["machine"], "repo": row["repo"], "commit": row["commit_sha"],
                    "at": row["started_at"].isoformat()}

        return {
            "criteria": {r["ac_id"]: shown(r) if r["signed"] else None for r in criteria},
            "authorized_machines": authorized,
            "receipts": [{**shown(r), "result": "green" if r["green"] else "red"} for r in last],
        }

    async def record_receipt(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Una fila nueva con sus marcas y su examen, salvo que ese texto ya esté o el recibo no valga.

        El bloqueo de la UC ordena dos recibos a la vez, así que el de id mayor es siempre el último que empezó:
        es lo que mira v_ac_machine_receipt. Todo va en una transacción: si algo falla, no queda nada.
        """
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        uc = (board_id, uc_item.id)
        digest = hashlib.sha256(record["body"].encode("utf-8")).hexdigest()
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute("SELECT 1 FROM use_cases WHERE project_id = $1 AND id = $2 FOR UPDATE", *uc)
                # Quien llama ya miró la clave, pero fuera de esta transacción: una revocación a la vez espera aquí.
                state = await conn.fetchval(
                    "SELECT state FROM verifiers WHERE project_id = $1 AND fingerprint = $2 FOR SHARE",
                    board_id,
                    record["verifier"],
                )
                if state != "authorized":
                    return {"status": "not_authorized", "state": state}
                if await conn.fetchval(
                    "SELECT 1 FROM uc_receipts WHERE project_id = $1 AND digest = $2", board_id, digest
                ):
                    return {"status": "unchanged"}
                last = await conn.fetchval(
                    "SELECT started_at FROM uc_receipts WHERE project_id = $1 AND uc_id = $2 "
                    "AND lower(repo) = lower($3) ORDER BY id DESC LIMIT 1",
                    *uc,
                    record["repo"],
                )
                if last is not None and record["started_at"] <= last:
                    return {"status": "superseded"}
                # NULL si la UC no tiene ningún sello: entonces vale cualquier repositorio.
                sealed_here = await conn.fetchval(
                    "SELECT bool_or(lower(repo) = lower($3)) FROM uc_exam_seals WHERE project_id = $1 AND uc_id = $2",
                    *uc,
                    record["repo"],
                )
                if sealed_here is False:
                    return {"status": "not_sealed_here"}
                # Bloqueados hasta el final: un criterio que se reescribe a la vez espera, o se ve ya reescrito.
                current = [self._criterion(r) for r in await conn.fetch(f"{self._CRITERIA_SQL} FOR UPDATE", *uc)]
                hashes = {ac.id: ac.text_hash for ac in current}
                changed = [c["id"] for c in record["criteria"] if hashes.get(c["id"]) != c["text_hash"]]
                if changed:
                    return {"status": "criteria_changed", "criteria": changed}
                receipt_id = await conn.fetchval(
                    """
                    INSERT INTO uc_receipts
                        (project_id, uc_id, repo, commit_sha, digest, body, signature, verifier, green, started_at,
                         duration_s, version, blocks, criteria, neighbors, sent_by)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15::jsonb, $16)
                    RETURNING id
                    """,
                    *uc,
                    record["repo"],
                    record["commit"],
                    digest,
                    record["body"],
                    record["signature"],
                    record["verifier"],
                    record["result"] == "green",
                    record["started_at"],
                    record["duration_s"],
                    record["version"],
                    _jsonb(record["blocks"]),
                    _jsonb(record["criteria"]),
                    _jsonb(record["neighbors"]),
                    dev.developer_id,
                )
                # En rojo la vista no da ninguno por firmado con este recibo: no se marca nada.
                signed = await conn.fetch(
                    "SELECT ac_id, machine FROM v_ac_machine_receipt "
                    "WHERE project_id = $1 AND uc_id = $2 AND receipt_id = $3 ORDER BY ac_id",
                    *uc,
                    receipt_id,
                )
                said = {c["id"]: c for c in record["criteria"]}
                for row in signed:
                    evidence = receipt_evidence(record, said[row["ac_id"]], row["machine"])
                    await self._mark_criterion(conn, dev, uc, row["ac_id"], True, evidence)
                exam = None
                if record["exam"] is not None:
                    exam = await self._compare_exam(conn, dev, uc, {
                        **record["exam"], "repo": record["repo"], "commit": record["commit"],
                        "criteria": exam_criteria(current),
                    })
        return {"status": "saved", "marked": [row["ac_id"] for row in signed], "exam": exam}

    _CRITERIA_SQL = (
        "SELECT *, ac_text_hash(text) AS text_hash FROM acceptance_criteria "
        "WHERE project_id = $1 AND uc_id = $2 ORDER BY id"
    )

    @staticmethod
    def _criterion(row: Any) -> ChecklistItemDTO:
        return ChecklistItemDTO(
            id=row["ac_id"],
            text=row["text"],
            done=row["done"],
            backend_id=row["id"],
            internal=row["internal"],
            text_hash=row["text_hash"],
            **_ac_receipts(row),
        )

    async def get_acceptance_criteria(self, board_id: str, uc_item_id: str) -> list[ChecklistItemDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(self._CRITERIA_SQL, board_id, uc_item_id)
        return [self._criterion(r) for r in rows]

    async def mark_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        passed: bool,
        evidence: dict[str, Any] | None = None,
        *,
        marked_by: str | None = None,  # UC-12401: FreeForm only; native signs with the session developer
    ) -> ChecklistItemDTO:
        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await self._mark_criterion(conn, dev, (board_id, uc_item_id), ac_id, passed, evidence)
        return ChecklistItemDTO(
            id=ac_id,
            text=row["text"],
            done=row["done"],
            backend_id=row["id"],
            internal=row["internal"],
            **_ac_receipts(row),
        )

    async def _mark_criterion(
        self, conn: Any, dev: "Developer", uc: tuple[str, str], ac_id: str, passed: bool,
        evidence: dict[str, Any] | None,
    ) -> Any:
        """Lo de mark_acceptance_criterion con la conexión de quien llama; devuelve la fila."""
        from ..coordination.audit import OP_MARK_AC, OP_UNMARK_AC, record_destructive

        # US-56/UC-5601: one UPDATE moves `done`, records the verdict (who
        # and when, taken from the session and the server clock — never from
        # the caller) and appends the receipt, so a concurrent mark can't
        # leave the AC done without its verdict or drop a receipt.
        row = await conn.fetchrow(
            """
            UPDATE acceptance_criteria
            SET done = $4::boolean,
                meta = meta
                    || jsonb_build_object(
                           'verdict',
                           jsonb_build_object('passed', $4::boolean, 'by', $5::text, 'at', now())
                       )
                    || CASE
                           WHEN $6::jsonb IS NULL THEN '{}'::jsonb
                           ELSE jsonb_build_object(
                               'evidence',
                               COALESCE(meta->'evidence', '[]'::jsonb)
                               || jsonb_build_array(
                                      $6::jsonb
                                      || jsonb_build_object('by', $5::text, 'at', now(), 'passed', $4::boolean)
                                  )
                           )
                       END,
                version = version + 1,
                updated_at = now()
            WHERE project_id = $1 AND uc_id = $2 AND ac_id = $3
            RETURNING *
            """,
            *uc,
            ac_id,
            passed,
            dev.developer_id,
            _jsonb(evidence) if evidence is not None else None,
        )
        if row is None:
            raise ValueError(f"AC '{ac_id}' not found as child of '{uc[1]}'")
        # UC-513: audit the progress mutation AFTER the UPDATE succeeded, on
        # the same connection. This is what makes the audit_log broadcast
        # trigger fire so the detail view refreshes live (useProjectRealtime).
        # UC-6405: con la UC, el panel enseña US › UC › AC y salta al árbol.
        await record_destructive(
            conn,
            developer_id=dev.developer_id,
            project_id=uc[0],
            operation=OP_MARK_AC if passed else OP_UNMARK_AC,
            target_id=ac_id,
            metadata={"uc_id": uc[1]},
        )
        return row

    async def set_ac_internal(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        internal: bool,
    ) -> ChecklistItemDTO:
        """Mark/unmark an AC as internal (US-33/UC-3301).

        The UPDATE names `internal` and nothing else: it must never move
        `done`, the same way `mark_acceptance_criterion` must never move
        `internal` (AC-03). Ocultar un AC y darlo por cumplido son dos
        decisiones distintas y ninguna debe arrastrar a la otra.

        AC-02 — aislamiento por tenant. El guard de `board_id` NO es redundante
        con `_require_membership_cached(board_id)`: ese método valida la membresía
        contra ``self.project_id`` (el proyecto de la SESIÓN), mientras que el
        WHERE usa el ``board_id`` que llega como argumento. Como las tools MCP
        exponen `board_id` al llamante, sin este guard una sesión autenticada en
        el proyecto A podría escribir en el proyecto B pasando el board_id de B.

        US-34/UC-3402: el guard explícito que este método llevaba desde UC-3301
        SE RETIRA. Ya no hace falta —`_require_membership_cached(board_id)` valida
        contra el proyecto que se escribe— y mantener dos mecanismos para lo
        mismo era peor que tener uno: el guard lanzaba `ValueError` («no
        encontrado») y el gate lanza `ForbiddenError`, de modo que el mismo
        intento cruzado daba una respuesta distinta según el mutador. El
        vocabulario de no-membresía del backend es FORBIDDEN, y ahora también
        aquí.
        """
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import OP_SET_AC_INTERNAL, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                UPDATE acceptance_criteria
                SET internal = $4, version = version + 1, updated_at = now()
                WHERE project_id = $1 AND uc_id = $2 AND ac_id = $3
                RETURNING *
                """,
                board_id,
                uc_item_id,
                ac_id,
                internal,
            )
            if row is None:
                raise ValueError(f"AC '{ac_id}' not found as child of '{uc_item_id}'")
            await record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=board_id,
                operation=OP_SET_AC_INTERNAL,
                target_id=ac_id,
                metadata={"internal": internal, "uc_id": uc_item_id},  # UC-6405
            )
        return ChecklistItemDTO(
            id=ac_id,
            text=row["text"],
            done=row["done"],
            backend_id=row["id"],
            internal=row["internal"],
        )

    async def create_acceptance_criteria(
        self,
        board_id: str,
        uc_item_id: str,
        criteria: list[tuple[str, str]],
        emit_audit: bool = True,
        *,
        meta_by_ac: dict[str, dict[str, Any]] | None = None,
    ) -> list[ChecklistItemDTO]:
        from ..coordination.audit import OP_CREATE_AC, record_destructive
        from ..tools._mutation_helpers import ac_meta_extra

        dev = await self._require_membership_cached(board_id)
        result: list[ChecklistItemDTO] = []
        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                for ac_id, text in criteria:
                    db_id = f"{uc_item_id}::{ac_id}"
                    # UC-12307: what the tool says about this AC (only AC_META_KEYS).
                    extra = ac_meta_extra((meta_by_ac or {}).get(ac_id))
                    row = await conn.fetchrow(
                        """
                        INSERT INTO acceptance_criteria
                            (id, project_id, uc_id, ac_id, text, done, meta)
                        VALUES ($1, $2, $3, $4, $5, false, $6::jsonb)
                        RETURNING *
                        """,
                        db_id,
                        board_id,
                        uc_item_id,
                        ac_id,
                        text,
                        # UC-12302: written under the current gate rules.
                        _jsonb({**extra, "ac_id": ac_id, "tipo": "AC", "spec_rules": SPEC_RULES_VERSION}),
                    )
                    result.append(
                        ChecklistItemDTO(
                            id=ac_id,
                            text=text,
                            done=False,
                            backend_id=row["id"],
                            internal=False,
                            spec_rules=SPEC_RULES_VERSION,
                            verification=extra.get("verification"),
                        )
                    )
                # UC-706: one audit event for the create. A single AC targets
                # that AC (AC-02); a bulk create targets the UC with a count in
                # metadata so the feed isn't flooded with one row per AC.
                # ``emit_audit=False`` lets import_spec suppress this and emit a
                # single OP_IMPORT_SPEC for the whole seed instead (AC-03).
                if criteria and emit_audit:
                    if len(criteria) == 1:
                        await record_destructive(
                            conn,
                            developer_id=dev.developer_id,
                            project_id=board_id,
                            operation=OP_CREATE_AC,
                            target_id=criteria[0][0],
                            metadata={"uc_id": uc_item_id},  # UC-6405
                        )
                    else:
                        await record_destructive(
                            conn,
                            developer_id=dev.developer_id,
                            project_id=board_id,
                            operation=OP_CREATE_AC,
                            target_id=uc_item_id,
                            metadata={"ac": len(criteria)},
                        )
        return result

    async def emit_import_spec_event(
        self, board_id: str, *, counts: dict[str, int]
    ) -> None:
        """UC-706 (AC-03): emit ONE aggregate ``import_spec`` audit event after a
        bulk seed, so the Cloud panel refreshes once (not once per item). The
        counts (us/uc/ac) ride in ``metadata`` so the feed can render
        "seeded N items"."""
        from ..coordination.audit import OP_IMPORT_SPEC, record_destructive

        dev = await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            await record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=board_id,
                operation=OP_IMPORT_SPEC,
                target_id=board_id,
                metadata=counts,
            )

    async def update_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        *,
        text: str | None = None,
        done: bool | None = None,
        meta: dict[str, Any] | None = None,
    ) -> ChecklistItemDTO:
        """Update an AC's text, done state and/or tool metadata (UC-12307). Increments ``version``.

        Optimistic concurrency: the ABC signature has no meta param here, so an
        expected version is passed positionally is impossible. Callers that
        need the stale check route through ``update_item`` semantics is N/A for
        ACs; instead an optional behaviour is offered: when neither field is
        provided we no-op-return the current row. The version is still bumped on
        any real change so concurrent edits remain detectable on the next read.
        """
        from ..tools._mutation_helpers import ac_meta_extra

        dev = await self._require_membership_cached(board_id)
        extra = ac_meta_extra(meta)  # UC-12307: only the keys a tool may write
        if text is None and done is None and not extra:
            # Nothing to change — return current state without bumping version.
            # No audit row (no mutation → no realtime event).
            pool = await self._pool()
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    "SELECT * FROM acceptance_criteria WHERE project_id = $1 AND uc_id = $2 AND ac_id = $3",
                    board_id,
                    uc_item_id,
                    ac_id,
                )
            if row is None:
                raise ValueError(f"AC '{ac_id}' not found as child of '{uc_item_id}'")
            return ChecklistItemDTO(
                id=ac_id,
                text=row["text"],
                done=row["done"],
                backend_id=row["id"],
                internal=row["internal"],
                **_ac_receipts(row),
            )

        set_clauses: list[str] = []
        params: list[Any] = []
        # One assignment to `meta` (Postgres rejects two): the rules stamp and the tool's keys.
        meta_expr = "meta"
        if text is not None:
            params.append(text)
            set_clauses.append(f"text = ${len(params)}")
            # UC-12302: a rewritten criterion is judged by the current gate rules. SET reads the
            # old row, so the comparison is against the text before this update.
            meta_expr = (
                f"CASE WHEN text IS DISTINCT FROM ${len(params)} "
                f"THEN meta || jsonb_build_object('spec_rules', {SPEC_RULES_VERSION}) ELSE meta END"
            )
        if extra:
            params.append(_jsonb(extra))
            meta_expr = f"({meta_expr}) || ${len(params)}::jsonb"
        if meta_expr != "meta":
            set_clauses.append(f"meta = {meta_expr}")
        if done is not None:
            params.append(done)
            set_clauses.append(f"done = ${len(params)}")
        set_clauses.append("version = version + 1")
        set_clauses.append("updated_at = now()")

        params.append(board_id)
        board_param = f"${len(params)}"
        params.append(uc_item_id)
        uc_param = f"${len(params)}"
        params.append(ac_id)
        ac_param = f"${len(params)}"

        sql = (
            f"UPDATE acceptance_criteria SET {', '.join(set_clauses)} "
            f"WHERE project_id = {board_param} AND uc_id = {uc_param} "
            f"AND ac_id = {ac_param} RETURNING *"
        )
        from ..coordination.audit import OP_UPDATE_AC, record_destructive
        from ..coordination.lifecycle import set_lifecycle_context

        pool = await self._pool()
        async with pool.acquire() as conn, conn.transaction():
            # UC-11701: el trigger de 0035 firma con este developer el veredicto
            # «no pasa» de un criterio hecho que cambia de texto.
            await set_lifecycle_context(conn, developer_id=dev.developer_id)
            row = await conn.fetchrow(sql, *params)
            if row is None:
                raise ValueError(f"AC '{ac_id}' not found as child of '{uc_item_id}'")
            # UC-513: audit the AC edit (fires the realtime broadcast trigger).
            await record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=board_id,
                operation=OP_UPDATE_AC,
                target_id=ac_id,
                metadata={"uc_id": uc_item_id},  # UC-6405
            )
        return ChecklistItemDTO(
            id=ac_id,
            text=row["text"],
            done=row["done"],
            backend_id=row["id"],
            internal=row["internal"],
            **_ac_receipts(row),
        )

    async def delete_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
    ) -> None:
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import OP_DELETE_AC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            result = await conn.execute(
                "DELETE FROM acceptance_criteria WHERE project_id = $1 AND uc_id = $2 AND ac_id = $3",
                board_id,
                uc_item_id,
                ac_id,
            )
            # asyncpg returns e.g. 'DELETE 1'. Audit ONLY on a real delete;
            # a 0-row delete raises below and never reaches the audit insert.
            if result.split()[-1] == "0":
                raise ValueError(f"AC '{ac_id}' not found as child of '{uc_item_id}'")
            # UC-503 AC-02: record the destructive operation after the SQL
            # has succeeded, on the SAME connection (cheap, no extra acquire).
            await record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=board_id,
                operation=OP_DELETE_AC,
                target_id=ac_id,
                metadata={"uc_id": uc_item_id},  # UC-6405
            )

    # ── SpecBackend: Criterios retirados (UC-12501) ──────────────

    async def retire_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        *,
        reason: str,
        retired_by: str | None = None,
    ) -> dict[str, Any] | None:
        """Pasa el criterio a acceptance_criteria_retired (0039) en una transacción.

        Quién lo retira sale de la sesión (``retired_by`` del cliente no cuenta aquí). Dos retiradas
        a la vez de la misma UC esperan una a otra por el bloqueo de su fila. Que un add_ac a la vez
        no reutilice el id lo garantiza el trigger de 0039, no este bloqueo. El audit_log conserva la
        operación de siempre (``delete_acceptance_criterion``), que el panel y la app ya nombran, con
        ``retired`` y el motivo; retirar un criterio no interno anula la aceptación humana de la UC.
        """
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import OP_DELETE_AC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    "SELECT 1 FROM use_cases WHERE project_id = $1 AND id = $2 FOR UPDATE",
                    board_id,
                    uc_item_id,
                )
                row = await conn.fetchrow(
                    "DELETE FROM acceptance_criteria WHERE project_id = $1 AND uc_id = $2 AND ac_id = $3 "
                    "RETURNING text, internal, done, meta",
                    board_id,
                    uc_item_id,
                    ac_id,
                )
                if row is None:
                    raise ValueError(f"AC '{ac_id}' not found as child of '{uc_item_id}'")
                retired = await conn.fetchrow(
                    """
                    INSERT INTO acceptance_criteria_retired
                        (project_id, uc_id, ac_id, text, internal, done, meta, reason, retired_by)
                    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
                    RETURNING *
                    """,
                    board_id,
                    uc_item_id,
                    ac_id,
                    row["text"],
                    row["internal"],
                    row["done"],
                    _jsonb(_from_jsonb(row["meta"]) or {}),
                    reason,
                    dev.developer_id,
                )
                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation=OP_DELETE_AC,
                    target_id=ac_id,
                    metadata={"uc_id": uc_item_id, "retired": True, "reason": reason},
                )
        return _retired_row(retired)

    async def get_retired_criteria(self, board_id: str, uc_item_id: str) -> list[dict[str, Any]]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT * FROM acceptance_criteria_retired WHERE project_id = $1 AND uc_id = $2 "
                "ORDER BY retired_at, ac_id",
                board_id,
                uc_item_id,
            )
        return [_retired_row(r) for r in rows]

    async def import_retired_criteria(
        self, board_id: str, uc_item_id: str, retired: list[dict[str, Any]],
    ) -> int:
        """Los retirados de otro tablero (migración). Conserva fecha y motivo; quién, si se sabe."""
        await self._require_membership_cached(board_id)
        records = [r for r in retired if isinstance(r, dict) and r.get("id") and r.get("text")]
        if not records:
            return 0
        pool = await self._pool()
        added = 0
        async with pool.acquire() as conn:
            async with conn.transaction():
                for r in records:
                    meta = {k: r[k] for k in ("verdict", "evidence", "verification") if r.get(k) is not None}
                    status = await conn.execute(
                        """
                        INSERT INTO acceptance_criteria_retired
                            (project_id, uc_id, ac_id, text, internal, done, meta, reason, retired_by, retired_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, COALESCE($10::timestamptz, now()))
                        ON CONFLICT (project_id, uc_id, ac_id) DO NOTHING
                        """,
                        board_id,
                        uc_item_id,
                        str(r["id"]),
                        str(r["text"]),
                        bool(r.get("internal")),
                        bool(r.get("done")),
                        _jsonb(meta),
                        str(r.get("reason") or "retirado antes de la migración"),
                        r.get("retired_by"),
                        _parse_ts(r.get("retired_at")),
                    )
                    added += int(status.split()[-1])
        return added

    # ── SpecBackend: Archival ────────────────────────────────────

    async def archive_item(
        self,
        board_id: str,
        item_id: str,
        *,
        reason: str,
    ) -> dict[str, Any]:
        """Archive by stamping meta and moving state to a terminal 'archived'.

        Native has no separate archive table in UC-102 scope; we record the
        archival in the item's meta and set state to 'archived' so it falls out
        of active queries while remaining recoverable.
        """
        dev = await self._require_membership_cached(board_id)
        from datetime import datetime, timezone

        from ..coordination.audit import OP_ARCHIVE_ITEM, record_destructive

        archived_at = datetime.now(timezone.utc).isoformat()
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_us_or_uc(conn, board_id, item_id)
            if table is None:
                # Maybe an AC.
                ac = await conn.fetchval(
                    "SELECT 1 FROM acceptance_criteria WHERE project_id = $1 AND id = $2",
                    board_id,
                    item_id,
                )
                if ac:
                    await conn.execute(
                        """
                        UPDATE acceptance_criteria
                        SET meta = meta || $3::jsonb, version = version + 1, updated_at = now()
                        WHERE project_id = $1 AND id = $2
                        """,
                        board_id,
                        item_id,
                        _jsonb({"archived_at": archived_at, "archive_reason": reason}),
                    )
                    # UC-503 AC-03: audit AFTER the AC archive UPDATE succeeded.
                    await record_destructive(
                        conn,
                        developer_id=dev.developer_id,
                        project_id=board_id,
                        operation=OP_ARCHIVE_ITEM,
                        target_id=item_id,
                    )
                    return {"archive_location": "meta", "archived_at": archived_at}
                # Item not found in any table — no destruction happened, no
                # audit row.
                raise ValueError(f"Item '{item_id}' not found")

            await conn.execute(
                f"""
                UPDATE {table}
                SET state = 'archived',
                    meta = meta || $3::jsonb,
                    version = version + 1,
                    updated_at = now()
                WHERE project_id = $1 AND id = $2
                """,
                board_id,
                item_id,
                _jsonb({"archived_at": archived_at, "archive_reason": reason}),
            )
            # UC-503 AC-03: audit AFTER the US/UC archive UPDATE succeeded.
            await record_destructive(
                conn,
                developer_id=dev.developer_id,
                project_id=board_id,
                operation=OP_ARCHIVE_ITEM,
                target_id=item_id,
            )
        return {"archive_location": "state=archived", "archived_at": archived_at}

    async def purge_use_case(
        self, board_id: str, uc_item_id: str, *, reason: str,
    ) -> dict[str, Any]:
        """Delete a UC that never had work, with everything that hangs from it (UC-5501).

        One transaction, with the UC row locked: the eligibility check
        (:func:`purge_refusal`) and the deletes see the same state, so a
        concurrent ``mark_ac`` or ``reserve_uc`` either lands before (and the
        purge is refused) or after (and finds nothing). Membership is checked
        against ``board_id``, the project being written (US-34). The audit row
        keeps the reason and a copy of the UC and its ACs (AC-03); the audit
        trail itself (``audit_log`` rows about this UC) is never deleted.
        """
        dev = await self._require_membership_cached(board_id)
        from datetime import datetime, timezone

        from ..coordination.audit import OP_PURGE_UC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                uc = await conn.fetchrow(
                    "SELECT * FROM use_cases WHERE project_id = $1 AND id = $2 FOR UPDATE",
                    board_id,
                    uc_item_id,
                )
                if uc is None:
                    raise ValueError(f"UC '{uc_item_id}' not found")
                acs = await conn.fetch(
                    "SELECT * FROM acceptance_criteria WHERE project_id = $1 AND uc_id = $2 ORDER BY ac_id",
                    board_id,
                    uc_item_id,
                )
                reserved_by = await conn.fetchval(
                    "SELECT developer_id FROM uc_reservations WHERE project_id = $1 AND uc_id = $2",
                    board_id,
                    uc_item_id,
                )
                has_evidence = bool((_from_jsonb(uc["meta"]) or {}).get("attachments")) or any(
                    (_from_jsonb(ac["meta"]) or {}).get("attachments") or AC_METADATA_MARK in ac["text"]
                    for ac in acs
                )
                refusal = purge_refusal(
                    uc_item_id,
                    state=uc["state"],
                    done_ac_ids=[ac["ac_id"] for ac in acs if ac["done"]],
                    has_evidence=has_evidence,
                    reserved_by=reserved_by,
                )
                if refusal is not None:
                    raise refusal

                deleted: dict[str, int] = {}
                for table in ("acceptance_criteria", "uc_state_transitions", "uc_reservations", "branch_registry"):
                    status = await conn.execute(
                        f"DELETE FROM {table} WHERE project_id = $1 AND uc_id = $2",
                        board_id,
                        uc_item_id,
                    )
                    deleted[table] = int(status.split()[-1])
                status = await conn.execute(
                    "DELETE FROM use_cases WHERE project_id = $1 AND id = $2",
                    board_id,
                    uc_item_id,
                )
                deleted["use_cases"] = int(status.split()[-1])

                snapshot = {
                    "uc": _snapshot_row(uc),
                    "acceptance_criteria": [_snapshot_row(ac) for ac in acs],
                }
                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation=OP_PURGE_UC,
                    target_id=uc_item_id,
                    metadata={"reason": reason, "deleted": deleted, "snapshot": snapshot},
                )
        return {
            "purged_at": datetime.now(timezone.utc).isoformat(),
            "deleted": deleted,
            "snapshot": snapshot,
        }

    # ── SpecBackend: Epics (US-78 / UC-7801) ─────────────────────
    #
    # One row per epic in ``epics`` (0030) and the story's epic in
    # ``user_stories.epic_id``. Every write checks membership against the
    # project being written (US-34) and leaves its audit row in the same
    # transaction, so the panel refreshes live like with any other change.

    @staticmethod
    def _epic_row_to_dto(row: asyncpg.Record) -> EpicDTO:
        return EpicDTO(
            id=row["id"],
            name=row["name"],
            objective=row["objective"],
            link=row["link"],
            position=row["position"],
            target_date=row["target_date"].isoformat() if row["target_date"] else None,
            created_at=row["created_at"].isoformat(),
            updated_at=row["updated_at"].isoformat(),
        )

    async def list_epics(self, board_id: str) -> list[EpicDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT * FROM epics WHERE project_id = $1 ORDER BY position, id",
                board_id,
            )
        return [self._epic_row_to_dto(r) for r in rows]

    async def create_epic(
        self,
        board_id: str,
        *,
        name: str,
        objective: str = "",
        link: str = "",
        position: int | None = None,
        target_date: str | None = None,
        epic_id: str | None = None,
    ) -> EpicDTO:
        validate_epic_fields(epic_id=epic_id, name=name, target_date=target_date)
        dev = await self._require_membership_cached(board_id)
        from datetime import date

        from ..coordination.audit import OP_CREATE_EPIC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                # Two creations at once must not pick the same EP-NN.
                await conn.execute("SELECT pg_advisory_xact_lock(hashtext($1))", f"epics:{board_id}")
                existing = await conn.fetch("SELECT id, position FROM epics WHERE project_id = $1", board_id)
                ids = [r["id"] for r in existing]
                if epic_id is None:
                    epic_id = next_epic_id(ids)
                elif epic_id in ids:
                    raise EpicError(EPIC_EXISTS, f"{epic_id} already exists in {board_id}.")
                if position is None:
                    position = max((r["position"] for r in existing), default=0) + 1
                row = await conn.fetchrow(
                    """
                    INSERT INTO epics (project_id, id, name, objective, link, position, target_date)
                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                    RETURNING *
                    """,
                    board_id,
                    epic_id,
                    name.strip(),
                    objective,
                    link,
                    position,
                    date.fromisoformat(target_date) if target_date else None,
                )
                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation=OP_CREATE_EPIC,
                    target_id=epic_id,
                    metadata={"name": row["name"]},
                )
        return self._epic_row_to_dto(row)

    async def update_epic(
        self,
        board_id: str,
        epic_id: str,
        *,
        name: str | None = None,
        objective: str | None = None,
        link: str | None = None,
        position: int | None = None,
        target_date: str | None = None,
    ) -> EpicDTO:
        validate_epic_fields(name=name, target_date=target_date)
        dev = await self._require_membership_cached(board_id)
        from datetime import date

        from ..coordination.audit import OP_UPDATE_EPIC, record_destructive

        changes: dict[str, Any] = {}
        if name is not None:
            changes["name"] = name.strip()
        if objective is not None:
            changes["objective"] = objective
        if link is not None:
            changes["link"] = link
        if position is not None:
            changes["position"] = position
        if target_date is not None:
            changes["target_date"] = date.fromisoformat(target_date) if target_date else None

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                if not changes:
                    row = await conn.fetchrow(
                        "SELECT * FROM epics WHERE project_id = $1 AND id = $2", board_id, epic_id
                    )
                else:
                    sets = ", ".join(f"{col} = ${i}" for i, col in enumerate(changes, start=3))
                    row = await conn.fetchrow(
                        f"UPDATE epics SET {sets}, version = version + 1, updated_at = now() "
                        "WHERE project_id = $1 AND id = $2 RETURNING *",
                        board_id,
                        epic_id,
                        *changes.values(),
                    )
                if row is None:
                    raise EpicError(EPIC_NOT_FOUND, f"{epic_id} does not exist in {board_id}.")
                if changes:
                    await record_destructive(
                        conn,
                        developer_id=dev.developer_id,
                        project_id=board_id,
                        operation=OP_UPDATE_EPIC,
                        target_id=epic_id,
                        metadata={"fields": sorted(changes)},
                    )
        return self._epic_row_to_dto(row)

    async def delete_epic(self, board_id: str, epic_id: str) -> dict[str, Any]:
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import OP_DELETE_EPIC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    "SELECT * FROM epics WHERE project_id = $1 AND id = $2 FOR UPDATE", board_id, epic_id
                )
                if row is None:
                    raise EpicError(EPIC_NOT_FOUND, f"{epic_id} does not exist in {board_id}.")
                detached = [
                    r["id"]
                    for r in await conn.fetch(
                        "SELECT id FROM user_stories WHERE project_id = $1 AND epic_id = $2 ORDER BY id",
                        board_id,
                        epic_id,
                    )
                ]
                # ON DELETE SET NULL (epic_id) takes the stories out of the epic.
                await conn.execute("DELETE FROM epics WHERE project_id = $1 AND id = $2", board_id, epic_id)
                epic = self._epic_row_to_dto(row)
                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation=OP_DELETE_EPIC,
                    target_id=epic_id,
                    metadata={"snapshot": _snapshot_row(row), "detached_us": detached},
                )
        return {"epic": asdict(epic), "detached_us": detached}

    async def set_us_epic(self, board_id: str, us_item_id: str, epic_id: str | None) -> ItemDTO:
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import OP_SET_US_EPIC, record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                current = await conn.fetchrow(
                    "SELECT epic_id FROM user_stories WHERE project_id = $1 AND id = $2 FOR UPDATE",
                    board_id,
                    us_item_id,
                )
                if current is None:
                    raise ValueError(f"Item {us_item_id} not found")
                previous = current["epic_id"]
                if epic_id is not None and not await conn.fetchval(
                    "SELECT 1 FROM epics WHERE project_id = $1 AND id = $2", board_id, epic_id
                ):
                    raise EpicError(EPIC_NOT_FOUND, f"{epic_id} does not exist in {board_id}.")
                row = await conn.fetchrow(
                    "UPDATE user_stories SET epic_id = $3, version = version + 1, updated_at = now() "
                    "WHERE project_id = $1 AND id = $2 RETURNING *",
                    board_id,
                    us_item_id,
                    epic_id,
                )
                if previous != epic_id:
                    await record_destructive(
                        conn,
                        developer_id=dev.developer_id,
                        project_id=board_id,
                        operation=OP_SET_US_EPIC,
                        target_id=us_item_id,
                        metadata={"from": previous, "to": epic_id},
                    )
        return self._us_row_to_dto(row)

    # ── SpecBackend: Declared satellites (US-78 / UC-7803) ───────

    async def get_board_satellites(self, board_id: str) -> list[str] | None:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            raw = await conn.fetchval("SELECT meta->'satellites' FROM projects WHERE project_id = $1", board_id)
        declared = _from_jsonb(raw)
        return [str(x) for x in declared] if isinstance(declared, list) and declared else None

    async def set_board_satellites(self, board_id: str, satellites: list[str]) -> list[str]:
        clean: list[str] = []
        for sat in satellites:
            key = str(sat).strip()
            if key and key not in clean:
                clean.append(key)
        if not clean:
            raise ValueError("Declare at least one satellite.")
        dev = await self._require_membership_cached(board_id)
        from ..coordination.audit import record_destructive

        pool = await self._pool()
        async with pool.acquire() as conn:
            async with conn.transaction():
                previous = _from_jsonb(
                    await conn.fetchval("SELECT meta->'satellites' FROM projects WHERE project_id = $1", board_id)
                )
                await conn.execute(
                    "UPDATE projects SET meta = meta || jsonb_build_object('satellites', $2::jsonb), "
                    "updated_at = now() WHERE project_id = $1",
                    board_id,
                    _jsonb(clean),
                )
                await record_destructive(
                    conn,
                    developer_id=dev.developer_id,
                    project_id=board_id,
                    operation="declare_satellites",
                    target_id=board_id,
                    metadata={"from": previous, "to": clean},
                )
        return clean

    # ── SpecBackend: Comments ────────────────────────────────────
    #
    # UC-102 schema has no comments table. Comments are stored in the item's
    # meta under a "comments" list — append-only, mirroring FreeForm's jsonl.

    async def add_comment(self, board_id: str, item_id: str, text: str) -> CommentDTO:
        await self._require_membership_cached(board_id)
        from datetime import datetime, timezone

        created_at = datetime.now(timezone.utc).isoformat()
        comment = {"text": text, "created_at": created_at, "author": "native"}
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_table_any(conn, board_id, item_id)
            if table is None:
                raise ValueError(f"Item '{item_id}' not found")
            await conn.execute(
                f"""
                UPDATE {table}
                SET meta = jsonb_set(
                        meta,
                        '{{comments}}',
                        COALESCE(meta->'comments', '[]'::jsonb) || $3::jsonb
                    ),
                    updated_at = now()
                WHERE project_id = $1 AND id = $2
                """,
                board_id,
                item_id,
                _jsonb([comment]),
            )
        return CommentDTO(id="", text=text, created_at=created_at, author="native")

    async def get_comments(self, board_id: str, item_id: str) -> list[CommentDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_table_any(conn, board_id, item_id)
            if table is None:
                return []
            raw = await conn.fetchval(
                f"SELECT meta->'comments' FROM {table} WHERE project_id = $1 AND id = $2",
                board_id,
                item_id,
            )
        comments = _from_jsonb(raw) or []
        return [
            CommentDTO(
                id="",
                text=c.get("text", ""),
                created_at=c.get("created_at", ""),
                author=c.get("author", ""),
            )
            for c in comments
        ]

    async def _locate_table_any(self, conn: asyncpg.Connection, board_id: str, item_id: str) -> str | None:
        """Locate the table holding an item across all three tables."""
        table = await self._locate_us_or_uc(conn, board_id, item_id)
        if table is not None:
            return table
        ac = await conn.fetchval(
            "SELECT 1 FROM acceptance_criteria WHERE project_id = $1 AND id = $2",
            board_id,
            item_id,
        )
        return "acceptance_criteria" if ac else None

    # ── SpecBackend: Attachments / Evidence ──────────────────────
    #
    # UC-102 has no blob storage. Native stores attachment *references* (URL +
    # metadata) in the item meta under "attachments"; raw bytes are not held in
    # Postgres. add_attachment records the reference; content is expected to be
    # persisted out-of-band by the caller (UC-103 wiring decides where).

    async def add_attachment(
        self,
        board_id: str,
        item_id: str,
        filename: str,
        content: bytes,
        mime_type: str = "application/pdf",
    ) -> AttachmentDTO:
        await self._require_membership_cached(board_id)
        from datetime import datetime, timezone

        created_at = datetime.now(timezone.utc).isoformat()
        url = f"native://{board_id}/{item_id}/{filename}"
        att: dict[str, Any] = {
            "name": filename,
            "url": url,
            "size": len(content),
            "created_at": created_at,
            "mime_type": mime_type,
        }
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_table_any(conn, board_id, item_id)
            if table is None:
                raise ValueError(f"Item '{item_id}' not found")
            await conn.execute(
                f"""
                UPDATE {table}
                SET meta = jsonb_set(
                        meta,
                        '{{attachments}}',
                        COALESCE(meta->'attachments', '[]'::jsonb) || $3::jsonb
                    ),
                    updated_at = now()
                WHERE project_id = $1 AND id = $2
                """,
                board_id,
                item_id,
                _jsonb([att]),
            )
        return AttachmentDTO(
            id="",
            name=filename,
            url=url,
            size=len(content),
            created_at=created_at,
            mime_type=mime_type,
        )

    async def get_attachments(self, board_id: str, item_id: str) -> list[AttachmentDTO]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            table = await self._locate_table_any(conn, board_id, item_id)
            if table is None:
                return []
            raw = await conn.fetchval(
                f"SELECT meta->'attachments' FROM {table} WHERE project_id = $1 AND id = $2",
                board_id,
                item_id,
            )
        atts = _from_jsonb(raw) or []
        return [
            AttachmentDTO(
                id="",
                name=a.get("name", ""),
                url=a.get("url", ""),
                size=a.get("size", 0),
                created_at=a.get("created_at", ""),
                mime_type=a.get("mime_type", ""),
            )
            for a in atts
        ]

    # ── SpecBackend: Modules ─────────────────────────────────────

    async def create_module(self, board_id: str, name: str, description: str = "") -> ModuleDTO:
        """Modules are implicit in Native (hierarchy via us_id). Returns a stub."""
        return ModuleDTO(id=f"mod-{name}", name=name, status="planned")

    async def add_items_to_module(self, board_id: str, module_id: str, item_ids: list[str]) -> None:
        """No-op — Native hierarchy is via us_id FK, not modules."""
        return None

    # ── SpecBackend: Labels ──────────────────────────────────────
    #
    # Labels are not a separate entity in UC-102; they live inline in each
    # item's labels JSONB. We expose the project's known label palette via the
    # project's meta["labels"], seeded with the defaults.

    async def create_label(self, board_id: str, name: str, color: str) -> dict[str, str]:
        # US-34/UC-3402: este mutador NO validaba membresía en absoluto — era el
        # peor de los diez del inventario de UC-3401. Escribía sobre
        # `projects.meta` de cualquier proyecto sin pasar por el gate.
        await self._require_membership_cached(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE projects
                SET meta = jsonb_set(
                        meta,
                        '{labels}',
                        COALESCE(meta->'labels', '{}'::jsonb) || $2::jsonb
                    ),
                    updated_at = now()
                WHERE project_id = $1
                """,
                board_id,
                _jsonb({name: color}),
            )
        return {"name": name, "id": name, "color": color}

    async def get_labels(self, board_id: str) -> list[dict[str, str]]:
        await self._require_read_access(board_id)
        pool = await self._pool()
        async with pool.acquire() as conn:
            raw = await conn.fetchval(
                "SELECT meta->'labels' FROM projects WHERE project_id = $1",
                board_id,
            )
        stored = _from_jsonb(raw) or {}
        merged = {**_DEFAULT_LABELS, **stored}
        return [{"name": k, "id": k, "color": v} for k, v in merged.items()]

    # ── SpecBackend: States ──────────────────────────────────────

    async def get_state_id(self, board_id: str, state: str) -> str:
        return NATIVE_STATES.get(state, "backlog")

    async def get_states(self, board_id: str) -> dict[str, str]:
        return dict(NATIVE_STATES)

    # ── SpecBackend: Cleanup ─────────────────────────────────────

    async def close(self) -> None:
        """No-op — the shared asyncpg pool is owned by server.db.pool, not by
        this instance. Closing it here would break other backends sharing it.
        """
        return None
