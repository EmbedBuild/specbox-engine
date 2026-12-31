"""Abstract backend interface for spec-driven development.

SpecBackend defines the contract that both TrelloBackend and PlaneBackend
must implement. The 21 spec_driven tools call ONLY methods on this interface,
never Trello or Plane APIs directly.

This allows transparent backend switching per project via configuration.
"""

from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


# ── Lightweight DTOs (backend-agnostic) ──────────────────────────────


@dataclass
class BackendUser:
    """Authenticated user info."""

    id: str
    username: str
    display_name: str


@dataclass
class BoardConfig:
    """Result of setup_board: IDs for states, labels, etc."""

    board_id: str
    board_url: str
    states: dict[str, str]  # workflow_state -> state/list ID
    labels: dict[str, str]  # label_name -> label ID
    custom_fields: dict[str, str]  # field_name -> field ID (Trello only, empty for Plane)


@dataclass
class ItemDTO:
    """A work item (card in Trello, work item in Plane).

    Unified representation for US, UC, and AC across backends.
    """

    id: str
    name: str
    description: str = ""  # raw markdown (Trello) or HTML (Plane)
    state: str = ""  # workflow state key: user_stories, backlog, in_progress, review, done
    state_id: str = ""  # backend-specific state/list ID
    parent_id: str | None = None  # parent item ID (for UC->US, AC->UC)
    labels: list[str] = field(default_factory=list)  # label names
    label_ids: list[str] = field(default_factory=list)  # backend label IDs
    priority: str = "none"
    url: str = ""
    external_source: str = ""
    external_id: str = ""
    # Metadata extracted from custom fields or description
    meta: dict[str, Any] = field(default_factory=dict)
    # Raw backend-specific data (for advanced operations)
    raw: dict[str, Any] = field(default_factory=dict)


@dataclass
class ChecklistItemDTO:
    """An acceptance criterion (checklist item in Trello, sub-item in Plane)."""

    id: str
    text: str
    done: bool = False
    # In Plane, this is the work item ID; in Trello, the checkItem ID
    backend_id: str = ""
    # US-33/UC-3301: when true, this AC is internal — the business portal does
    # not show it to the stakeholder. Additive with a `False` default, so the
    # backends that have no such concept (Trello / Plane / FreeForm) keep
    # behaving exactly as before: every AC they return is client-facing.
    internal: bool = False
    # US-56/UC-5601: the receipts of this AC — each {type, label, link, detail,
    # by, at, passed} — and its last verdict {passed, by, at}. Only the Native
    # board stores them per AC; the other backends return them empty and
    # `get_uc` rebuilds them from the UC comments (server/ac_evidence.py).
    evidence: list[dict[str, Any]] = field(default_factory=list)
    verdict: dict[str, Any] | None = None
    # UC-12302: the version of the quality-gate rules the AC was written under. Native and
    # FreeForm stamp it (meta.spec_rules) when an AC is created or its text rewritten; 1 = the
    # rules from before, so an older AC is never judged by rules it did not know.
    spec_rules: int = 1
    # UC-12307: how the AC is checked — automated_test, manual_test, review or measurement.
    # Native and FreeForm keep it in the AC's meta; Trello and Plane have nowhere to put it.
    verification: str | None = None
    # UC-17403: the hash of the text a machine receipt signs, as the Native board computes it
    # (ac_text_hash); None in the other backends.
    text_hash: str | None = None


@dataclass
class CommentDTO:
    """A comment/activity entry."""

    id: str
    text: str  # raw text or HTML
    created_at: str = ""
    author: str = ""


@dataclass
class AttachmentDTO:
    """A file attachment or link."""

    id: str
    name: str
    url: str
    size: int = 0
    created_at: str = ""
    mime_type: str = ""


@dataclass
class ModuleDTO:
    """A module (groups UCs under a US)."""

    id: str
    name: str
    status: str = ""
    item_ids: list[str] = field(default_factory=list)


@dataclass
class EpicDTO:
    """An epic: groups user stories (US-78 / UC-7801, decision D20).

    Each story belongs to one epic or to none; the story carries the link
    (``meta["epic_id"]`` on its ItemDTO). State and progress are not stored:
    :mod:`server.epics` derives them from the epic's stories.
    """

    id: str  # EP-NN, unique within the project
    name: str
    objective: str = ""
    link: str = ""  # its PRD or discovery
    position: int = 0
    target_date: str | None = None  # YYYY-MM-DD
    created_at: str = ""
    updated_at: str = ""


#: An epic id: ``EP-`` and a number (EP-01, EP-12, EP-100).
EPIC_ID_RE = re.compile(r"^EP-\d+$")


class EpicError(Exception):
    """An epic operation refused with a stable ``code`` (US-78 / UC-7801)."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


EPICS_NOT_SUPPORTED = "EPICS_NOT_SUPPORTED"
EPIC_EXISTS = "EPIC_EXISTS"
EPIC_NOT_FOUND = "EPIC_NOT_FOUND"
EPIC_INVALID = "EPIC_INVALID"


def next_epic_id(existing: list[str]) -> str:
    """The next free EP-NN after the highest one in use (EP-01 for an empty board)."""
    numbers = [int(e[3:]) for e in existing if EPIC_ID_RE.match(e)]
    return f"EP-{(max(numbers) + 1 if numbers else 1):02d}"


def validate_epic_fields(
    *, epic_id: str | None = None, name: str | None = None, target_date: str | None = None
) -> None:
    """Raise :class:`EpicError` (``EPIC_INVALID``) for a malformed id, an empty name or a bad date.

    ``target_date`` may be ``""`` (clear it) or ``YYYY-MM-DD``.
    """
    from datetime import date

    if epic_id is not None and not EPIC_ID_RE.match(epic_id):
        raise EpicError(EPIC_INVALID, f"Epic id {epic_id!r} must look like EP-01.")
    if name is not None and not name.strip():
        raise EpicError(EPIC_INVALID, "An epic needs a name.")
    if target_date:
        try:
            date.fromisoformat(target_date)
        except ValueError as exc:
            raise EpicError(EPIC_INVALID, f"target_date {target_date!r} must be YYYY-MM-DD.") from exc


# ── Name parsing helpers ─────────────────────────────────────────────

# UC-707 bug C: accept an optional single-letter suffix on the numeric id
# (e.g. "[UC-004b]") so a split/derived item keeps its full logical id instead
# of collapsing to "UC-004". The suffix is captured as part of group 1.
_US_RE = re.compile(r"\[?(US-\d+[a-zA-Z]?)\]?\s*:?\s*(.*)")
_UC_RE = re.compile(r"\[?(UC-\d+[a-zA-Z]?)\]?\s*:?\s*(.*)")
_AC_RE = re.compile(r"\[?(AC-\d+[a-zA-Z]?)\]?\s*:?\s*(.*)")


def with_item_id(item_id: str, name: str) -> str:
    """The name with its id in front exactly once: ``US-78: Name`` (US-78 / UC-7802 AC-03).

    Strips any leading copies of the id (``US-78: US-78: Name``, ``[US-78] Name``)
    before adding it, so a caller that already writes the id never doubles it.
    """
    pattern = re.compile(rf"^\[?{re.escape(item_id)}(?![0-9A-Za-z])\]?\s*:?\s*", re.IGNORECASE)
    rest = (name or "").strip()
    while True:
        stripped = pattern.sub("", rest, count=1)
        if stripped == rest:
            break
        rest = stripped
    return f"{item_id}: {rest}" if rest else item_id


def parse_item_id(name: str, prefix: str = "US") -> tuple[str, str]:
    """Extract item ID and clean name from formatted name.

    Supports both Trello format 'US-01: Name' and Plane format '[US-01] Name'.

    Returns:
        (item_id, clean_name) — e.g., ('US-01', 'Registro de usuario')
    """
    patterns = {"US": _US_RE, "UC": _UC_RE, "AC": _AC_RE}
    pattern = patterns.get(prefix)
    if pattern is None:
        return "", name
    match = pattern.match(name)
    if match:
        return match.group(1), match.group(2).strip()
    return "", name


# ── Real deletion of a UC that never had work (US-55 / UC-5501) ──────

#: States from which a UC can be deleted for real: never started, or archived.
PURGEABLE_UC_STATES = frozenset({"backlog", "archived"})

PURGE_NOT_SUPPORTED = "PURGE_NOT_SUPPORTED"
PURGE_UC_STATE = "PURGE_UC_STATE"
PURGE_UC_HAS_DONE_AC = "PURGE_UC_HAS_DONE_AC"
PURGE_UC_HAS_EVIDENCE = "PURGE_UC_HAS_EVIDENCE"
PURGE_UC_RESERVED = "PURGE_UC_RESERVED"


class PurgeRefused(Exception):
    """A UC cannot be deleted for real; ``code`` says why (``PURGE_*``).

    The caller keeps today's behaviour: the UC is archived, never lost.
    """

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def purge_refusal(
    uc_id: str,
    *,
    state: str,
    done_ac_ids: list[str],
    has_evidence: bool,
    reserved_by: str | None,
) -> PurgeRefused | None:
    """Why a UC cannot be deleted for real, or None when it can (UC-5501 AC-02).

    Real deletion is only for a UC that never had work: in backlog or archived,
    no AC done, no evidence attached and nobody holding a reservation on it.
    """
    if state not in PURGEABLE_UC_STATES:
        return PurgeRefused(
            PURGE_UC_STATE,
            f"{uc_id} is in '{state}': only a UC in backlog or archived can be deleted for real.",
        )
    if done_ac_ids:
        return PurgeRefused(
            PURGE_UC_HAS_DONE_AC,
            f"{uc_id} has {len(done_ac_ids)} AC done ({', '.join(done_ac_ids)}): it had work.",
        )
    if has_evidence:
        return PurgeRefused(
            PURGE_UC_HAS_EVIDENCE,
            f"{uc_id} has evidence attached (to the UC or to one of its AC): it had work.",
        )
    if reserved_by:
        return PurgeRefused(
            PURGE_UC_RESERVED,
            f"{uc_id} is reserved by {reserved_by}: release it first.",
        )
    return None


#: An AC carries evidence when set_ac_metadata wrote its JSON suffix into the text.
AC_METADATA_MARK = "[META:"


# ── Abstract Backend ─────────────────────────────────────────────────


class SpecBackend(ABC):
    """Unified interface for project management backends (Trello, Plane, etc.).

    Every method maps to operations needed by the 21 spec_driven tools.
    Backend implementations handle API-specific details internally.
    """

    #: Whether the backend keeps the spec fields that live in an item's meta: how each AC is
    #: checked (``verification``, UC-12307) and what a story leaves out (``exclusions``,
    #: UC-12306). Native and FreeForm keep them; Trello and Plane accept them and drop them,
    #: and the tools then answer ``verification_not_stored`` / ``exclusions_not_stored``.
    STORES_SPEC_META: bool = False
    #: Si el tablero guarda los sellos del examen de una UC (UC-17302). Solo native, en su tabla: un sello
    #: que el cliente pudiera reescribir (el meta de FreeForm) no probaría nada.
    STORES_EXAM_SEALS: bool = False
    #: Si el tablero guarda las claves de los equipos y los recibos que firman (UC-17401). Solo native, por lo mismo.
    STORES_RECEIPTS: bool = False
    #: Si el tablero guarda el sí de una persona a un bloque de casos (UC-17801). Solo native, por lo mismo.
    STORES_BLOCKS: bool = False

    # ── Auth ──────────────────────────────────────────────────────

    @abstractmethod
    async def validate_auth(self) -> BackendUser:
        """Validate credentials and return user info."""

    # ── Board / Project Setup ────────────────────────────────────

    @abstractmethod
    async def setup_board(self, name: str) -> BoardConfig:
        """Create a new board/project with SpecBox Engine structure.

        Must create:
        - 5 workflow states/lists
        - Base labels (US, UC, AC, Infra, Bloqueado)
        - Custom fields (Trello) or equivalent (Plane: labels + name convention)
        """

    @abstractmethod
    async def get_board_name(self, board_id: str) -> str:
        """Get the board/project name."""

    # ── Items (CRUD) ─────────────────────────────────────────────

    @abstractmethod
    async def list_items(self, board_id: str) -> list[ItemDTO]:
        """List ALL items in the board/project.

        Must include: name, state, labels, parent_id, meta fields.
        This is the main data source — tools filter client-side.
        """

    @abstractmethod
    async def get_item(self, board_id: str, item_id: str) -> ItemDTO:
        """Get a single item by its backend ID with full detail."""

    @abstractmethod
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
    ) -> ItemDTO:
        """Create a new item (US, UC, or AC).

        Args:
            board_id: Board/project ID
            name: Item name (formatted: '[US-01] Name' for Plane, 'US-01: Name' for Trello)
            description: Markdown (Trello) or HTML (Plane)
            state: Workflow state key
            labels: Label names to apply
            parent_id: Parent item ID (for hierarchy)
            priority: Priority level
            external_source: Source system for migration tracking
            external_id: Source ID for migration tracking
            meta: Additional metadata (tipo, us_id, uc_id, horas, pantallas, actor)
        """

    @abstractmethod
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
        """Update an existing item. Only non-None fields are changed."""

    @abstractmethod
    async def find_item_by_field(
        self, board_id: str, field_name: str, value: str
    ) -> ItemDTO | None:
        """Find an item by a metadata field value (e.g., us_id='US-01').

        In Trello: searches custom fields.
        In Plane: searches name prefix or labels.
        """

    @abstractmethod
    async def get_item_children(
        self, board_id: str, parent_id: str
    ) -> list[ItemDTO]:
        """Get all direct children of an item.

        In Trello: finds items with matching us_id/uc_id custom field.
        In Plane: uses parent field natively.
        """

    # ── Acceptance Criteria ──────────────────────────────────────

    @abstractmethod
    async def get_acceptance_criteria(
        self, board_id: str, uc_item_id: str
    ) -> list[ChecklistItemDTO]:
        """Get acceptance criteria for a UC.

        In Trello: reads checklist 'Criterios de Aceptacion'.
        In Plane: reads child items with label 'AC'.
        """

    async def get_uc_acceptance(self, board_id: str, uc_item_id: str) -> dict[str, Any] | None:
        """La aceptación humana de una UC (US-76), o None si no la tiene.

        Una persona owner o admin del proyecto la da desde el panel, nunca un agente por MCP: el
        engine solo la lee. Devuelve ``{by, by_id, at}`` (nombre de quien aceptó, su developer_id
        y la fecha ISO). Solo el backend Native la guarda; Trello, Plane y FreeForm no tienen
        dónde y devuelven None.
        """
        return None

    # ── Revisión independiente (UC-12402) ────────────────────────
    # Por defecto en el ``meta`` de la UC (FreeForm lo guarda en items.json; Trello y Plane no
    # tienen dónde y lo descartan). Native los sobrescribe con su columna y su tabla.

    async def set_uc_implementer(self, board_id: str, uc_item: Any, implementer: dict[str, Any]) -> None:
        """Guarda quién arrancó la UC (developer, sesión, agente y cuándo)."""
        await self.update_item(board_id, uc_item.id, meta={"implementer": implementer})

    async def record_review_verdict(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Añade un veredicto de revisión a la UC y lo devuelve como quedó guardado."""
        from .review import MAX_VERDICTS

        current = uc_item.meta.get("review_verdicts") if isinstance(uc_item.meta, dict) else None
        verdicts = [v for v in (current or []) if isinstance(v, dict)][-(MAX_VERDICTS - 1):] + [record]
        await self.update_item(board_id, uc_item.id, meta={"review_verdicts": verdicts})
        return record

    async def get_review_verdicts(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        """Los veredictos de revisión de la UC, del más antiguo al más reciente."""
        current = uc_item.meta.get("review_verdicts") if isinstance(uc_item.meta, dict) else None
        return [v for v in (current or []) if isinstance(v, dict)]

    async def void_review_verdicts(self, board_id: str, uc_item: Any, at: str) -> None:
        """Caduca los veredictos vigentes de la UC (vuelve a trabajo, ``voids_review``).

        Native lo hace el trigger de estado de la UC (migración 0037); aquí, en el ``meta``.
        """
        from .review import void_verdicts

        current = await self.get_review_verdicts(board_id, uc_item)
        if any(not v.get("voided_at") for v in current):
            await self.update_item(board_id, uc_item.id, meta={"review_verdicts": void_verdicts(current, at)})

    # ── Aprobación de los criterios (UC-12502) ───────────────────
    # Por defecto en el ``meta.criteria_approval`` de la UC (FreeForm lo guarda en items.json;
    # Trello y Plane no tienen dónde y lo descartan). Native lo sobrescribe con su tabla (0040).

    async def record_criteria_approval(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> dict[str, Any]:
        """Guarda una aprobación ``{fingerprint, criteria, by, session_id, at, source}`` y la devuelve."""
        await self.update_item(board_id, uc_item.id, meta={"criteria_approval": record})
        return record

    async def get_criteria_approval(self, board_id: str, uc_item: Any) -> dict[str, Any] | None:
        """La última aprobación de los criterios de la UC, o None."""
        current = uc_item.meta.get("criteria_approval") if isinstance(uc_item.meta, dict) else None
        return current if isinstance(current, dict) else None

    async def import_criteria_approval(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> dict[str, Any] | None:
        """Una aprobación que viene de otro tablero (migración o espejo), con su autor y su fecha.

        Por defecto como ``record_criteria_approval``; un backend que no guarda el meta (Trello,
        Plane) no la guarda y devuelve None.
        """
        if not self.STORES_SPEC_META:
            return None
        return await self.record_criteria_approval(board_id, uc_item, record)

    # ── Pasada por riesgo de la historia (UC-14902) ─────────────
    # Por defecto en el ``meta`` de la historia: ``story_risk_latest`` (el último «sin riesgo», con la
    # versión de la regla y los ficheros) y ``story_risk_review`` (la revisión única, con sus
    # hallazgos). FreeForm lo guarda en items.json; Trello y Plane no tienen dónde (STORES_SPEC_META).
    # Native lo sobrescribe con su tabla (migración 0041).

    async def get_story_risk(self, board_id: str, us_item: Any) -> dict[str, Any]:
        """``{latest, review}`` de la historia: el último «sin riesgo» y la revisión única (o None)."""
        meta = us_item.meta if isinstance(us_item.meta, dict) else {}
        latest = meta.get("story_risk_latest")
        review = meta.get("story_risk_review")
        return {"latest": latest if isinstance(latest, dict) else None,
                "review": review if isinstance(review, dict) else None}

    async def record_story_risk_check(
        self, board_id: str, us_item: Any, record: dict[str, Any],
    ) -> dict[str, Any]:
        """Guarda un «sin riesgo» ``{verdict, rule_version, files, triggers, by, session_id, at}``."""
        await self.update_item(board_id, us_item.id, meta={"story_risk_latest": record})
        return record

    async def record_story_review(
        self, board_id: str, us_item: Any, record: dict[str, Any],
    ) -> tuple[bool, dict[str, Any]]:
        """Reserva la revisión única: ``(True, record)`` o ``(False, la que ya había)``."""
        current = (await self.get_story_risk(board_id, us_item))["review"]
        if current:
            return False, current
        await self.update_item(board_id, us_item.id, meta={"story_risk_review": record})
        return True, record

    async def record_story_review_findings(
        self, board_id: str, us_item: Any, findings: list[dict[str, Any]], at: str,
    ) -> tuple[bool, dict[str, Any] | None]:
        """Guarda los hallazgos de la revisión una vez: ``(True, revisión)``, o ``(False, la que había)``."""
        current = (await self.get_story_risk(board_id, us_item))["review"]
        if current is None or current.get("reviewed_at"):
            return False, current
        closed = {**current, "findings": findings, "reviewed_at": at}
        await self.update_item(board_id, us_item.id, meta={"story_risk_review": closed})
        return True, closed

    # ── El sello del examen (UC-17302) ───────────────────────────
    # Solo native lo guarda (STORES_EXAM_SEALS), en su tabla (migración 0044).

    async def get_exam_seals(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        """El último sello de cada repositorio, en orden de repositorio.

        ``{repo, number, commit, rule_version, fingerprint, criteria, reason, by, at, files, code_files,
        code_files_total, first_commit}``, con ``files`` como cuántos hay de cada clase, ``code_files``
        recortada y ``first_commit`` el commit del primer sello de ese repositorio.
        """
        return []

    async def record_exam_seal(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> tuple[str, dict[str, Any]]:
        """Sella ``{repo, commit, rule_version, fingerprint, files, code_files, criteria, reason}``.

        ``("sealed", el nuevo)``, ``("unchanged", el que hay)`` si el examen es el mismo, o
        ``("reason_required", el que hay)`` si es otro y no trae motivo.
        """
        raise NotImplementedError("this board does not keep exam seals")

    # Lo último comprobado de cada entrega (UC-17303), también solo en native (migración 0045).

    async def get_exam_checks(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        """La última comprobación de cada repositorio, en orden de repositorio.

        ``{repo, commit, seal_commit, changed, files, files_total, marks, changed_criteria, on_github, by,
        at}``, con ``files`` recortada.
        """
        return []

    async def record_exam_check(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Compara y guarda ``{repo, commit, rule_version, on_github, from_base, files, criteria}``.

        Devuelve lo de ``compare_exam`` con ``repo`` (como lo escribe el sello) y ``acceptance``: «none» si
        nadie aceptó la UC, «seen» si quien la aceptó vio estos cambios y «unseen» si no.
        """
        raise NotImplementedError("this board does not keep exam checks")

    # ── Un solo sí para un bloque de casos (UC-17801) ────────────
    # Solo native lo guarda (STORES_BLOCKS), en su tabla (migración 0048).

    async def record_block_approval(self, board_id: str, block: dict[str, Any]) -> dict[str, Any]:
        """Guarda el sí a ``block``: lo que da ``read_block`` más ``session_id``. O queda todo o no queda nada.

        ``status`` dice qué pasó: «saved», «unchanged» (el último sí ya era a esto mismo), «not_found» (con ``uc_ids``),
        «no_criteria» (con ``uc_ids``) o «criteria_changed» (con ``changed``). Las dos primeras llevan ``block``, como lo
        enseña ``get_block`` más su id, y ``approved``: la aprobación de los criterios de cada caso.
        """
        raise NotImplementedError("this board does not keep approved blocks")

    async def get_block(
        self, board_id: str, block_id: str, uc_ids: list[str], epic_id: str | None,
    ) -> dict[str, Any]:
        """``{approval, epic, cases, missing}``: el último sí del bloque y cómo está ahora cada caso.

        Los casos del sí, los de ``uc_ids`` y los de la épica, en ese orden. :class:`EpicError` si la épica no existe.
        """
        raise NotImplementedError("this board does not keep approved blocks")

    # ── Las claves de los equipos y sus recibos (UC-17401) ───────
    # Solo native los guarda (STORES_RECEIPTS), en sus tablas (migración 0046).

    async def register_verifier(self, board_id: str, record: dict[str, str]) -> tuple[bool, dict[str, Any]]:
        """Apunta como pendiente la clave ``{fingerprint, public_key, name}``: ``(True, la nueva)``.

        ``(False, la que había)`` si esa clave ya estaba: su fila no cambia. Autorizarla es del panel.
        """
        raise NotImplementedError("this board does not keep machine keys")

    async def get_verifier(self, board_id: str, fingerprint: str) -> dict[str, Any] | None:
        """``{fingerprint, public_key, name, state, requested_at, authorized_by, authorized_at, revoked_at}``."""
        return None

    async def get_machine_receipts(self, board_id: str, uc_item: Any) -> dict[str, Any]:
        """Qué criterios de la UC firmó un equipo y el último recibo de cada repositorio (UC-17404).

        ``{criteria: {ac_id: {machine, repo, commit, at} | None}, authorized_machines, receipts: [{repo, commit,
        result: green|red, machine, at}]}``. ``at`` es cuándo empezó y ``authorized_machines`` son los del proyecto.
        """
        return {"criteria": {}, "authorized_machines": 0, "receipts": []}

    async def record_receipt(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        """Guarda un recibo ya comprobado: los campos de ``read_receipt`` con ``body`` y ``signature``.

        ``{status: "saved", marked, exam}``, con los criterios que marca y lo de ``record_exam_check`` (None si el
        recibo llega con ``exam`` a None, que no compara el examen). Sin guardar nada, solo ``status``: «unchanged»
        si es el mismo texto de otra vez, «superseded» si no es posterior al último de ese repositorio,
        «not_sealed_here» si la UC solo se selló en otros, o «criteria_changed» con ``criteria``, los que ya no
        son los que leyó.
        """
        raise NotImplementedError("this board does not keep machine receipts")

    @abstractmethod
    async def mark_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        passed: bool,
        evidence: dict[str, Any] | None = None,
        *,
        marked_by: str | None = None,
    ) -> ChecklistItemDTO:
        """Mark a single AC as passed/failed.

        In Trello: updates checklist item state.
        In Plane: moves AC sub-item to Done/Backlog state.

        ``evidence`` (US-56/UC-5601) is the normalized receipt
        ``{type, label, link, detail}`` from `server.ac_evidence`. The Native
        board stores it with the AC, plus who marked it and when; Trello, Plane
        and FreeForm have nowhere to put it per AC and ignore it — the UC
        comment the tool writes is their record.
        """

    async def set_ac_internal(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        internal: bool,
    ) -> ChecklistItemDTO:
        """Mark/unmark an AC as internal (US-33/UC-3301).

        Deliberately **not** abstract: `internal` is a property of the Native
        board, which is what the business portal reads. Trello, Plane and
        FreeForm have no equivalent, and forcing them to grow a stub would be
        pretending they support something they don't.

        The default raises so a caller on those backends gets a precise reason
        instead of a silent no-op — the failure mode this whole US exists to
        avoid.
        """
        raise NotImplementedError(
            f"{type(self).__name__} does not support internal ACs; "
            "this is a Native-board feature (US-33/UC-3301)."
        )

    @abstractmethod
    async def create_acceptance_criteria(
        self,
        board_id: str,
        uc_item_id: str,
        criteria: list[tuple[str, str]],
        *,
        meta_by_ac: dict[str, dict[str, Any]] | None = None,
    ) -> list[ChecklistItemDTO]:
        """Create ACs for a UC.

        Args:
            criteria: list of (ac_id, text) tuples, e.g. [('AC-01', 'Email validates')]
            meta_by_ac: UC-12307 — extra per-AC metadata keyed by ac_id (today only
                ``verification``). Backends without per-AC metadata (``STORES_SPEC_META``
                False) accept and ignore it. Callers only pass it when there is something.

        In Trello: creates checklist items.
        In Plane: creates sub-work-items with label AC.
        """

    @abstractmethod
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
        """Rewrite an AC's text and/or change its done state.

        Only non-None fields are updated. Distinct from mark_acceptance_criterion
        which only toggles done. ``meta`` (UC-12307) is merged into the AC's metadata
        (today only ``verification``); backends without per-AC metadata ignore it.

        In Trello: renames the checklist item and/or updates its state.
        In Plane: updates the sub-work-item name and/or state.
        In FreeForm: updates items.json and regenerates the progress README.

        Raises ValueError if the AC is not found.
        """

    @abstractmethod
    async def delete_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
    ) -> None:
        """Remove an AC from a UC, with no trace left.

        delete_ac no longer calls it directly: it retires (``retire_acceptance_criterion``,
        UC-12501), and only the default of that method, for backends with nowhere to keep a
        retired criterion (Trello, Plane), falls back here. Raises ValueError if the AC is not
        found.
        """

    # ── Criterios retirados (UC-12501) ───────────────────────────
    # Un criterio retirado sale de los vigentes y conserva su id, que no se vuelve a usar en su
    # UC. Native lo guarda en acceptance_criteria_retired (migración 0039); FreeForm, en el
    # ``meta.retired_criteria`` de la UC. Trello y Plane no tienen dónde: lo borran.
    # Forma común de un retirado: {id, text, reason, retired_at, retired_by, done, internal,
    # verdict, evidence, verification}.

    async def retire_acceptance_criterion(
        self,
        board_id: str,
        uc_item_id: str,
        ac_id: str,
        *,
        reason: str,
        retired_by: str | None = None,
    ) -> dict[str, Any] | None:
        """Retira un criterio de su UC sin renumerar los demás.

        Devuelve el retirado como quedó guardado, o None si el backend no tiene dónde guardarlo
        (por defecto: lo borra, y delete_ac responde ``retired_not_stored``). ``retired_by`` es
        quién lo retira cuando el backend no lo sabe por la sesión (FreeForm: el nombre de git que
        pone el hook freeform-fragment). Raises ValueError si el criterio no existe.
        """
        await self.delete_acceptance_criterion(board_id, uc_item_id, ac_id)
        return None

    async def get_retired_criteria(self, board_id: str, uc_item_id: str) -> list[dict[str, Any]]:
        """Los criterios retirados de la UC, del primero al último que se retiró."""
        return []

    async def import_retired_criteria(
        self, board_id: str, uc_item_id: str, retired: list[dict[str, Any]],
    ) -> int:
        """Guarda retirados que vienen de otro tablero (migración de backend). Devuelve cuántos.

        Un retirado que ya está (mismo id en la UC) se deja como está. Por defecto no guarda nada.
        """
        return 0

    # ── Archival ─────────────────────────────────────────────────

    @abstractmethod
    async def archive_item(
        self, board_id: str, item_id: str, *, reason: str,
    ) -> dict[str, Any]:
        """Archive an item without physical deletion.

        Each backend implements archival differently:
        - Trello: move card to "Archived" list (create if needed), or add
          "archived" label as fallback.
        - Plane: move work item to "Cancelled" state + add comment with reason.
        - FreeForm: move entry from items.json to archive.json.

        Returns: {"archive_location": str, "archived_at": str}
        """

    async def purge_use_case(
        self, board_id: str, uc_item_id: str, *, reason: str,
    ) -> dict[str, Any]:
        """Delete a UC that never had work for real, with its ACs (US-55 / UC-5501).

        Only backends that own their storage implement it (Native, FreeForm);
        Trello and Plane keep archiving, so the default refuses with
        ``PURGE_NOT_SUPPORTED``. Implementations check :func:`purge_refusal`
        and raise :class:`PurgeRefused` without touching anything, or delete
        and return ``{"purged_at": str, "deleted": {what: count}, "snapshot":
        {"uc": {...}, "acceptance_criteria": [...]}}``.

        Raises ValueError if the UC is not found.
        """
        raise PurgeRefused(
            PURGE_NOT_SUPPORTED,
            f"{type(self).__name__} cannot delete for real: the UC is archived instead.",
        )

    # ── Epics (US-78 / UC-7801) ──────────────────────────────────
    #
    # Not abstract: epics live in the boards SpecBox owns (Native and
    # FreeForm). Trello and Plane list none and refuse to write, so a reader
    # on those backends sees "no epics" and a writer gets a precise reason
    # (decision D20: they are added only if someone asks).

    async def list_epics(self, board_id: str) -> list[EpicDTO]:
        """All epics of the board, ordered by ``position`` and then id."""
        return []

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
        """Create an epic. Without ``epic_id`` it takes the next free EP-NN.

        ``position`` defaults to the end of the list. Raises :class:`EpicError`
        (``EPIC_EXISTS`` if ``epic_id`` is taken, ``EPIC_INVALID`` for bad data).
        """
        raise EpicError(EPICS_NOT_SUPPORTED, f"{type(self).__name__} has no epics (D20: Native and FreeForm).")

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
        """Change the given fields; ``target_date=""`` clears the date."""
        raise EpicError(EPICS_NOT_SUPPORTED, f"{type(self).__name__} has no epics (D20: Native and FreeForm).")

    async def delete_epic(self, board_id: str, epic_id: str) -> dict[str, Any]:
        """Delete an epic; its stories stay, without epic.

        Returns ``{"epic": <EpicDTO as dict>, "detached_us": [us_id, ...]}``.
        """
        raise EpicError(EPICS_NOT_SUPPORTED, f"{type(self).__name__} has no epics (D20: Native and FreeForm).")

    async def set_us_epic(self, board_id: str, us_item_id: str, epic_id: str | None) -> ItemDTO:
        """Put a story in an epic (it leaves its previous one), or take it out with ``None``."""
        raise EpicError(EPICS_NOT_SUPPORTED, f"{type(self).__name__} has no epics (D20: Native and FreeForm).")

    # ── Declared satellites (US-78 / UC-7803) ────────────────────

    async def get_board_satellites(self, board_id: str) -> list[str] | None:
        """The satellites the project declared on its board, or None if it declared none.

        Only the Native board keeps them (``projects.meta.satellites``); the
        others answer None and satellite validation falls back to the local
        orchestrator settings when the MCP is local.
        """
        return None

    async def set_board_satellites(self, board_id: str, satellites: list[str]) -> list[str]:
        """Declare the project's satellites on its board (Native only)."""
        raise NotImplementedError(
            f"{type(self).__name__} cannot store declared satellites; this is a Native-board feature."
        )

    # ── Comments ─────────────────────────────────────────────────

    @abstractmethod
    async def add_comment(
        self, board_id: str, item_id: str, text: str
    ) -> CommentDTO:
        """Add a comment to an item."""

    @abstractmethod
    async def get_comments(
        self, board_id: str, item_id: str
    ) -> list[CommentDTO]:
        """Get all comments for an item."""

    # ── Attachments / Evidence ───────────────────────────────────

    @abstractmethod
    async def add_attachment(
        self,
        board_id: str,
        item_id: str,
        filename: str,
        content: bytes,
        mime_type: str = "application/pdf",
    ) -> AttachmentDTO:
        """Upload a file attachment to an item.

        In Trello: direct upload via /attachments.
        In Plane: link-based or S3 presigned URL.
        """

    @abstractmethod
    async def get_attachments(
        self, board_id: str, item_id: str
    ) -> list[AttachmentDTO]:
        """Get all attachments for an item."""

    # ── Modules (US grouping) ────────────────────────────────────

    @abstractmethod
    async def create_module(
        self, board_id: str, name: str, description: str = ""
    ) -> ModuleDTO:
        """Create a module to group UCs under a US.

        In Trello: creates a checklist 'Casos de Uso' on the US card.
        In Plane: creates a Module and adds UC items.
        """

    @abstractmethod
    async def add_items_to_module(
        self, board_id: str, module_id: str, item_ids: list[str]
    ) -> None:
        """Add items to a module.

        In Trello: adds checklist items to 'Casos de Uso'.
        In Plane: adds work items to module.
        """

    # ── Labels ───────────────────────────────────────────────────

    @abstractmethod
    async def create_label(
        self, board_id: str, name: str, color: str
    ) -> dict[str, str]:
        """Create a label. Returns {name, id, color}."""

    @abstractmethod
    async def get_labels(self, board_id: str) -> list[dict[str, str]]:
        """Get all labels for the board/project."""

    # ── States ───────────────────────────────────────────────────

    @abstractmethod
    async def get_state_id(self, board_id: str, state: str) -> str:
        """Get the backend-specific ID for a workflow state.

        In Trello: returns list ID for the state name.
        In Plane: returns state UUID.
        """

    @abstractmethod
    async def get_states(self, board_id: str) -> dict[str, str]:
        """Get mapping of workflow_state_key -> backend ID."""

    # ── Cleanup ──────────────────────────────────────────────────

    @abstractmethod
    async def close(self) -> None:
        """Release HTTP resources."""

    # ── Reading only what a tool needs (US-89 / UC-8901) ─────────
    #
    # The defaults read the whole board, so Trello, Plane and FreeForm behave as
    # before. Native reads less: on the hosted MCP every byte crosses the
    # database pooler, and a tool about one UC used to read every story, UC and
    # criterion of the project.

    async def list_done_ucs(self, board_id: str) -> list[ItemDTO]:
        """The board's stories and its UCs in «done», with their whole meta (UC-12603).

        The drift gate reads ``meta.closed_files`` of the closed UCs from here: the whole-board
        summaries (``list_board_summary``) leave that list out so that they do not carry it. The
        stories come so that a UC finds its story. Default: ``list_items``, filtered.
        """
        items = await self.list_items(board_id)
        return [i for i in items if "UC" not in i.labels or i.state == "done"]

    async def list_story_items(
        self,
        board_id: str,
        *,
        us_id: str | None = None,
        uc_id: str | None = None,
        with_siblings: bool = True,
    ) -> list[ItemDTO]:
        """The items a tool about one story or one UC needs, whole.

        With ``uc_id``: that UC, its story and the story's other UCs. With
        ``us_id``: that story and its UCs. Criteria are not included (read them
        with ``get_acceptance_criteria`` or ``count_acceptance_criteria``).
        ``with_siblings=False`` (UC-11402) says the tool only needs the UC and
        its story: a backend may leave out the other UCs, and the story's
        description and long meta. Default: ``list_items``; a tool keeps
        filtering as before.
        """
        return await self.list_items(board_id)

    async def list_board_summary(
        self, board_id: str, *, with_acs: bool = False
    ) -> list[ItemDTO]:
        """Every story and UC, for the tools that look at the whole board.

        A backend may leave out what those tools never show: the description
        and the ``comments``, ``context`` and ``attachments`` meta keys. With
        ``with_acs`` the criteria come too, only to count them (no text, no
        receipts). Default: ``list_items``.
        """
        return await self.list_items(board_id)

    async def count_acceptance_criteria(
        self, board_id: str, uc_item_ids: list[str]
    ) -> dict[str, tuple[int, int]]:
        """``(total, done)`` criteria per UC backend id, internal ones included.

        Default: one ``get_acceptance_criteria`` per UC.
        """
        counts: dict[str, tuple[int, int]] = {}
        for uc_item_id in uc_item_ids:
            acs = await self.get_acceptance_criteria(board_id, uc_item_id)
            counts[uc_item_id] = (len(acs), sum(1 for ac in acs if ac.done))
        return counts

    def logical_id_floor(self, kind: str) -> int:
        """Lowest number a new ``US``/``UC``/``EP`` id must exceed besides what the backend sees.

        Only a FreeForm fragment (UC-11102) knows ids it does not carry; every
        other backend sees the whole board. Default: 0.
        """
        return 0

    def reserved_logical_numbers(self, kind: str) -> frozenset[int]:
        """Numbers of ``kind`` that calls still in flight already took (UC-12214).

        Only a FreeForm fragment knows them (the client hook reserves one per parallel
        ``add_uc``); every other backend writes in one place. Default: none.
        """
        return frozenset()

    # ── Convenience (non-abstract) ───────────────────────────────

    async def find_us_items(self, board_id: str) -> list[ItemDTO]:
        """Find all US items. Default: filter list_items by label."""
        items = await self.list_items(board_id)
        return [i for i in items if "US" in i.labels]

    async def find_uc_items(
        self, board_id: str, us_id: str | None = None
    ) -> list[ItemDTO]:
        """Find all UC items, optionally filtered by parent US."""
        items = await self.list_items(board_id)
        ucs = [i for i in items if "UC" in i.labels]
        if us_id:
            ucs = [
                uc for uc in ucs
                if uc.meta.get("us_id") == us_id or self._parent_matches_us(uc, us_id, items)
            ]
        return ucs

    def _parent_matches_us(
        self, uc: ItemDTO, us_id: str, all_items: list[ItemDTO]
    ) -> bool:
        """Check if a UC's parent is the US with the given us_id."""
        if not uc.parent_id:
            return False
        parent = next((i for i in all_items if i.id == uc.parent_id), None)
        if not parent:
            return False
        parsed_id, _ = parse_item_id(parent.name, "US")
        return parsed_id == us_id


# ── Backend type registry ────────────────────────────────────────────

BackendType = str  # "trello" | "plane" | "freeform"
