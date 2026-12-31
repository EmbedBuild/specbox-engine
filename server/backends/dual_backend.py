"""DualBackendWrapper — best-effort Native mirror over a primary backend.

US-DUAL-BACKEND (board UC-1101): a project reports to TWO backends at once.
The *primary* (trello / plane / freeform) is the source of truth: every write
goes there first, synchronously, and its result (or exception) propagates to
the caller untouched. The *mirror* (always native) is written AFTER the
primary, wrapped so that ANY mirror failure is logged as structured drift and
swallowed — the primary flow is never blocked, slowed by retries, nor rolled
back because the mirror is down. That guarantee is the reason this class
exists: the primary may feed client-facing tooling tied to payment milestones.

Reads delegate ONLY to the primary; the mirror is never consulted.

item_id translation: backend ids are not portable (a Trello card id means
nothing to Native). Mirror writes addressed at an existing item resolve the
equivalent mirror item by its *logical* id (``UC-XXX`` / ``US-XX``) via
``find_item_by_field`` against the mirror's own board id. A missing mirror
item is logged (``mirror_item_missing``) and the write is skipped —
best-effort, recoverable later by an ``enable_mirror`` re-backfill.
"""

from __future__ import annotations

from typing import Any, Awaitable, Callable

import structlog

from ..spec_backend import (
    AttachmentDTO,
    BackendUser,
    BoardConfig,
    ChecklistItemDTO,
    CommentDTO,
    EpicDTO,
    ItemDTO,
    ModuleDTO,
    SpecBackend,
    parse_item_id,
)

logger = structlog.get_logger("dual_backend")


class DualBackendWrapper(SpecBackend):
    """Compose a primary backend with a best-effort native mirror.

    Args:
        primary: Source-of-truth backend (trello / plane / freeform).
        mirror: Replica backend (native). Written best-effort, never read.
        mirror_board_id: The mirror's own board id (the native project_id).
            Primary board ids arrive per-call and are NOT valid on the mirror.
    """

    def __init__(
        self, primary: SpecBackend, mirror: SpecBackend, mirror_board_id: str
    ) -> None:
        self.primary = primary
        self.mirror = mirror
        self.mirror_board_id = mirror_board_id
        # primary item/module id -> mirror id (None = known-missing).
        # Session-scoped; a stale entry only costs one skipped mirror write.
        self._mirror_ids: dict[str, str | None] = {}

    @property
    def STORES_SPEC_META(self) -> bool:  # type: ignore[override]  # noqa: N802
        """UC-12307: what the caller reads back comes from the primary, so its answer counts."""
        return bool(getattr(self.primary, "STORES_SPEC_META", False))

    @property
    def STORES_EXAM_SEALS(self) -> bool:  # type: ignore[override]  # noqa: N802
        """UC-17302: los sellos van al primario, así que cuenta lo que diga él."""
        return bool(getattr(self.primary, "STORES_EXAM_SEALS", False))

    @property
    def STORES_RECEIPTS(self) -> bool:  # type: ignore[override]  # noqa: N802
        """UC-17401: las claves y los recibos se guardan en el primario."""
        return bool(getattr(self.primary, "STORES_RECEIPTS", False))

    @property
    def STORES_BLOCKS(self) -> bool:  # type: ignore[override]  # noqa: N802
        """UC-17801: el sí de un bloque se guarda en el primario."""
        return bool(getattr(self.primary, "STORES_BLOCKS", False))

    # ── Mirror guard (the critical guarantee) ─────────────────────

    async def _guarded_mirror(
        self, method: str, thunk: Callable[[], Awaitable[Any]]
    ) -> None:
        """Run a mirror write; log and swallow ANY failure (drift log)."""
        try:
            await thunk()
        except Exception as exc:  # noqa: BLE001 - best-effort by contract
            logger.warning(
                "mirror_write_failed",
                method=method,
                mirror_board=self.mirror_board_id,
                error=str(exc),
            )

    @staticmethod
    def _logical_id(item: ItemDTO) -> tuple[str, str]:
        """Extract (field_name, logical_id) from a primary item, or ("", "")."""
        for label, field_name, prefix in (
            ("UC", "uc_id", "UC"),
            ("US", "us_id", "US"),
        ):
            if label in item.labels or item.meta.get("tipo") == label:
                logical = item.meta.get(field_name) or parse_item_id(item.name, prefix)[0]
                if logical:
                    return field_name, logical
        # No labels to go by — try the name with both prefixes.
        for field_name, prefix in (("uc_id", "UC"), ("us_id", "US")):
            logical = parse_item_id(item.name, prefix)[0]
            if logical:
                return field_name, logical
        return "", ""

    async def _resolve_mirror_id(
        self, board_id: str, primary_item_id: str
    ) -> str | None:
        """Map a primary item id to the equivalent mirror item id (or None)."""
        if primary_item_id in self._mirror_ids:
            return self._mirror_ids[primary_item_id]
        item = await self.primary.get_item(board_id, primary_item_id)
        field_name, logical = self._logical_id(item)
        mirror_id: str | None = None
        if logical:
            found = await self.mirror.find_item_by_field(
                self.mirror_board_id, field_name, logical
            )
            mirror_id = found.id if found else None
        self._mirror_ids[primary_item_id] = mirror_id
        if mirror_id is None:
            logger.warning(
                "mirror_item_missing",
                primary_item_id=primary_item_id,
                logical_id=logical or "<unresolvable>",
                mirror_board=self.mirror_board_id,
            )
        return mirror_id

    # ── Auth / setup (primary only) ───────────────────────────────

    async def validate_auth(self) -> BackendUser:
        return await self.primary.validate_auth()

    async def setup_board(self, name: str) -> BoardConfig:
        # Mirror provisioning is enable_mirror's job, not the wrapper's.
        return await self.primary.setup_board(name)

    async def get_board_name(self, board_id: str) -> str:
        return await self.primary.get_board_name(board_id)

    # ── Reads (primary only — the mirror is never consulted) ─────

    async def list_items(self, board_id: str) -> list[ItemDTO]:
        return await self.primary.list_items(board_id)

    async def get_item(self, board_id: str, item_id: str) -> ItemDTO:
        return await self.primary.get_item(board_id, item_id)

    async def find_item_by_field(
        self, board_id: str, field_name: str, value: str
    ) -> ItemDTO | None:
        return await self.primary.find_item_by_field(board_id, field_name, value)

    async def get_item_children(
        self, board_id: str, parent_id: str
    ) -> list[ItemDTO]:
        return await self.primary.get_item_children(board_id, parent_id)

    async def get_acceptance_criteria(
        self, board_id: str, uc_item_id: str
    ) -> list[ChecklistItemDTO]:
        return await self.primary.get_acceptance_criteria(board_id, uc_item_id)

    def logical_id_floor(self, kind: str) -> int:
        return self.primary.logical_id_floor(kind)

    async def get_comments(self, board_id: str, item_id: str) -> list[CommentDTO]:
        return await self.primary.get_comments(board_id, item_id)

    async def get_attachments(
        self, board_id: str, item_id: str
    ) -> list[AttachmentDTO]:
        return await self.primary.get_attachments(board_id, item_id)

    async def get_labels(self, board_id: str) -> list[dict[str, str]]:
        return await self.primary.get_labels(board_id)

    async def get_state_id(self, board_id: str, state: str) -> str:
        return await self.primary.get_state_id(board_id, state)

    async def get_states(self, board_id: str) -> dict[str, str]:
        return await self.primary.get_states(board_id)

    # ── Writes (primary first, then best-effort mirror) ──────────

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
        result = await self.primary.create_item(
            board_id,
            name,
            description=description,
            state=state,
            labels=labels,
            parent_id=parent_id,
            priority=priority,
            external_source=external_source,
            external_id=external_id,
            meta=meta,
        )

        async def _mirror() -> None:
            mirror_parent: str | None = None
            if parent_id is not None:
                mirror_parent = await self._resolve_mirror_id(board_id, parent_id)
                if mirror_parent is None:
                    # Creating under an unresolvable parent would corrupt the
                    # mirror hierarchy — skip; re-backfill recovers it.
                    return
            created = await self.mirror.create_item(
                self.mirror_board_id,
                name,
                description=description,
                state=state,
                labels=labels,
                parent_id=mirror_parent,
                priority=priority,
                external_source=external_source,
                external_id=external_id,
                meta=meta,
            )
            self._mirror_ids[result.id] = created.id

        await self._guarded_mirror("create_item", _mirror)
        return result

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
        result = await self.primary.update_item(
            board_id,
            item_id,
            name=name,
            description=description,
            state=state,
            labels=labels,
            parent_id=parent_id,
            priority=priority,
            external_source=external_source,
            external_id=external_id,
            meta=meta,
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, item_id)
            if mirror_id is None:
                return
            mirror_parent: str | None = None
            if parent_id is not None:
                mirror_parent = await self._resolve_mirror_id(board_id, parent_id)
                if mirror_parent is None:
                    return
            await self.mirror.update_item(
                self.mirror_board_id,
                mirror_id,
                name=name,
                description=description,
                state=state,
                labels=labels,
                parent_id=mirror_parent,
                priority=priority,
                external_source=external_source,
                external_id=external_id,
                meta=meta,
            )

        await self._guarded_mirror("update_item", _mirror)
        return result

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
        kw: dict[str, Any] = {"marked_by": marked_by} if marked_by else {}  # UC-12401: only when given
        result = await self.primary.mark_acceptance_criterion(
            board_id, uc_item_id, ac_id, passed, evidence=evidence, **kw
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            # UC-5601: the Native mirror is where the receipt is stored per AC.
            await self.mirror.mark_acceptance_criterion(
                self.mirror_board_id, mirror_id, ac_id, passed, evidence=evidence
            )

        await self._guarded_mirror("mark_acceptance_criterion", _mirror)
        return result

    async def create_acceptance_criteria(
        self,
        board_id: str,
        uc_item_id: str,
        criteria: list[tuple[str, str]],
        *,
        meta_by_ac: dict[str, dict[str, Any]] | None = None,
    ) -> list[ChecklistItemDTO]:
        # UC-12307: only forwarded when there is something, like every caller does.
        kw: dict[str, Any] = {"meta_by_ac": meta_by_ac} if meta_by_ac else {}
        result = await self.primary.create_acceptance_criteria(
            board_id, uc_item_id, criteria, **kw
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            await self.mirror.create_acceptance_criteria(
                self.mirror_board_id, mirror_id, criteria, **kw
            )

        await self._guarded_mirror("create_acceptance_criteria", _mirror)
        return result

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
        kw: dict[str, Any] = {"meta": meta} if meta else {}  # UC-12307
        result = await self.primary.update_acceptance_criterion(
            board_id, uc_item_id, ac_id, text=text, done=done, **kw
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            await self.mirror.update_acceptance_criterion(
                self.mirror_board_id, mirror_id, ac_id, text=text, done=done, **kw
            )

        await self._guarded_mirror("update_acceptance_criterion", _mirror)
        return result

    async def delete_acceptance_criterion(
        self, board_id: str, uc_item_id: str, ac_id: str
    ) -> None:
        result = await self.primary.delete_acceptance_criterion(
            board_id, uc_item_id, ac_id
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            await self.mirror.delete_acceptance_criterion(
                self.mirror_board_id, mirror_id, ac_id
            )

        await self._guarded_mirror("delete_acceptance_criterion", _mirror)
        return result

    # UC-12501: retirar va al primario (el que manda) y, como el resto de escrituras, al espejo.
    async def retire_acceptance_criterion(
        self, board_id: str, uc_item_id: str, ac_id: str, *, reason: str, retired_by: str | None = None,
    ) -> dict[str, Any] | None:
        result = await self.primary.retire_acceptance_criterion(
            board_id, uc_item_id, ac_id, reason=reason, retired_by=retired_by
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            await self.mirror.retire_acceptance_criterion(
                self.mirror_board_id, mirror_id, ac_id, reason=reason, retired_by=retired_by
            )

        await self._guarded_mirror("retire_acceptance_criterion", _mirror)
        return result

    # UC-12502: la aprobación se guarda en el primario y, best-effort, en el espejo con su autor.
    async def record_criteria_approval(
        self, board_id: str, uc_item: Any, record: dict[str, Any],
    ) -> dict[str, Any]:
        saved = await self.primary.record_criteria_approval(board_id, uc_item, record)
        await self._mirror_criteria_approval(board_id, uc_item.id, saved)
        return saved

    async def _mirror_criteria_approval(self, board_id: str, uc_item_id: str, saved: dict[str, Any]) -> None:
        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            if mirror_id is None:
                return
            mirror_item = await self.mirror.get_item(self.mirror_board_id, mirror_id)
            await self.mirror.import_criteria_approval(self.mirror_board_id, mirror_item, saved)

        await self._guarded_mirror("record_criteria_approval", _mirror)

    # UC-17801: el sí de un bloque vive en el primario; al espejo van, como siempre, las aprobaciones de criterios.
    async def record_block_approval(self, board_id: str, block: dict[str, Any]) -> dict[str, Any]:
        saved = await self.primary.record_block_approval(board_id, block)
        if saved["status"] == "saved":
            for record in saved["approved"]:
                await self._mirror_criteria_approval(board_id, record["uc_id"], record)
        return saved

    async def get_block(
        self, board_id: str, block_id: str, uc_ids: list[str], epic_id: str | None,
    ) -> dict[str, Any]:
        return await self.primary.get_block(board_id, block_id, uc_ids, epic_id)

    async def get_criteria_approval(self, board_id: str, uc_item: Any) -> dict[str, Any] | None:
        return await self.primary.get_criteria_approval(board_id, uc_item)

    # UC-14902: la pasada por riesgo de la historia vive en el primario (el espejo no la lleva).
    async def get_story_risk(self, board_id: str, us_item: Any) -> dict[str, Any]:
        return await self.primary.get_story_risk(board_id, us_item)

    async def record_story_risk_check(self, board_id: str, us_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        return await self.primary.record_story_risk_check(board_id, us_item, record)

    async def record_story_review(self, board_id: str, us_item: Any, record: dict[str, Any]):
        return await self.primary.record_story_review(board_id, us_item, record)

    async def record_story_review_findings(self, board_id: str, us_item: Any, findings: list[dict[str, Any]], at: str):
        return await self.primary.record_story_review_findings(board_id, us_item, findings, at)

    # UC-17302 y UC-17303: los sellos del examen y sus comprobaciones viven en el primario (el espejo no los lleva).
    async def get_exam_seals(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        return await self.primary.get_exam_seals(board_id, uc_item)

    async def record_exam_seal(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        return await self.primary.record_exam_seal(board_id, uc_item, record)

    async def get_exam_checks(self, board_id: str, uc_item: Any) -> list[dict[str, Any]]:
        return await self.primary.get_exam_checks(board_id, uc_item)

    async def record_exam_check(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        return await self.primary.record_exam_check(board_id, uc_item, record)

    # UC-17401: las claves de los equipos y sus recibos viven en el primario (el espejo no los lleva).
    async def register_verifier(self, board_id: str, record: dict[str, str]) -> tuple[bool, dict[str, Any]]:
        return await self.primary.register_verifier(board_id, record)

    async def get_verifier(self, board_id: str, fingerprint: str) -> dict[str, Any] | None:
        return await self.primary.get_verifier(board_id, fingerprint)

    async def get_machine_receipts(self, board_id: str, uc_item: Any) -> dict[str, Any]:
        return await self.primary.get_machine_receipts(board_id, uc_item)

    async def record_receipt(self, board_id: str, uc_item: Any, record: dict[str, Any]) -> dict[str, Any]:
        return await self.primary.record_receipt(board_id, uc_item, record)

    async def get_retired_criteria(self, board_id: str, uc_item_id: str) -> list[dict[str, Any]]:
        """Los retirados del primario y los del espejo, unidos por id.

        Trello y Plane no guardan retirados: sin los del espejo native, add_ac calcularía otra vez un
        id retirado, el trigger de 0039 lo rechazaría en el espejo y los dos tableros se separarían.
        Leer el espejo es best-effort: si falla, quedan los del primario.
        """
        retired = await self.primary.get_retired_criteria(board_id, uc_item_id)
        try:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
            mirrored = (
                await self.mirror.get_retired_criteria(self.mirror_board_id, mirror_id) if mirror_id else []
            )
        except Exception as exc:  # noqa: BLE001 — el espejo nunca hace fallar al primario
            logger.warning("mirror_retired_read_failed", uc_item_id=uc_item_id, error=str(exc))
            mirrored = []
        known = {r.get("id") for r in retired}
        return [*retired, *(r for r in mirrored if r.get("id") not in known)]

    async def archive_item(
        self, board_id: str, item_id: str, *, reason: str
    ) -> dict[str, Any]:
        result = await self.primary.archive_item(board_id, item_id, reason=reason)

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, item_id)
            if mirror_id is None:
                return
            await self.mirror.archive_item(
                self.mirror_board_id, mirror_id, reason=reason
            )

        await self._guarded_mirror("archive_item", _mirror)
        return result

    async def purge_use_case(
        self, board_id: str, uc_item_id: str, *, reason: str
    ) -> dict[str, Any]:
        # The primary decides (and refuses with PurgeRefused, which propagates);
        # the mirror follows best-effort like every other write. Resolve the
        # mirror id BEFORE the primary deletes the item it is resolved from.
        mirror_id = None
        try:
            mirror_id = await self._resolve_mirror_id(board_id, uc_item_id)
        except Exception as exc:  # noqa: BLE001 - the mirror never breaks the primary
            logger.warning(
                "mirror_write_failed",
                method="purge_use_case",
                mirror_board=self.mirror_board_id,
                error=str(exc),
            )
        result = await self.primary.purge_use_case(board_id, uc_item_id, reason=reason)

        async def _mirror() -> None:
            if mirror_id is None:
                return
            await self.mirror.purge_use_case(self.mirror_board_id, mirror_id, reason=reason)

        await self._guarded_mirror("purge_use_case", _mirror)
        return result

    async def add_comment(
        self, board_id: str, item_id: str, text: str
    ) -> CommentDTO:
        result = await self.primary.add_comment(board_id, item_id, text)

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, item_id)
            if mirror_id is None:
                return
            await self.mirror.add_comment(self.mirror_board_id, mirror_id, text)

        await self._guarded_mirror("add_comment", _mirror)
        return result

    async def add_attachment(
        self,
        board_id: str,
        item_id: str,
        filename: str,
        content: bytes,
        mime_type: str = "application/pdf",
    ) -> AttachmentDTO:
        result = await self.primary.add_attachment(
            board_id, item_id, filename, content, mime_type
        )

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, item_id)
            if mirror_id is None:
                return
            await self.mirror.add_attachment(
                self.mirror_board_id, mirror_id, filename, content, mime_type
            )

        await self._guarded_mirror("add_attachment", _mirror)
        return result

    async def create_module(
        self, board_id: str, name: str, description: str = ""
    ) -> ModuleDTO:
        result = await self.primary.create_module(board_id, name, description)

        async def _mirror() -> None:
            created = await self.mirror.create_module(
                self.mirror_board_id, name, description
            )
            self._mirror_ids[result.id] = created.id

        await self._guarded_mirror("create_module", _mirror)
        return result

    async def add_items_to_module(
        self, board_id: str, module_id: str, item_ids: list[str]
    ) -> None:
        result = await self.primary.add_items_to_module(board_id, module_id, item_ids)

        async def _mirror() -> None:
            mirror_module = self._mirror_ids.get(module_id)
            if mirror_module is None:
                logger.warning(
                    "mirror_item_missing",
                    primary_item_id=module_id,
                    logical_id="<module>",
                    mirror_board=self.mirror_board_id,
                )
                return
            mirror_items: list[str] = []
            for item_id in item_ids:
                resolved = await self._resolve_mirror_id(board_id, item_id)
                if resolved is not None:
                    mirror_items.append(resolved)
            if mirror_items:
                await self.mirror.add_items_to_module(
                    self.mirror_board_id, mirror_module, mirror_items
                )

        await self._guarded_mirror("add_items_to_module", _mirror)
        return result

    async def create_label(
        self, board_id: str, name: str, color: str
    ) -> dict[str, str]:
        result = await self.primary.create_label(board_id, name, color)

        async def _mirror() -> None:
            await self.mirror.create_label(self.mirror_board_id, name, color)

        await self._guarded_mirror("create_label", _mirror)
        return result

    # ── Cleanup ──────────────────────────────────────────────────

    # ── Epics (US-78 / UC-7801): primary first, mirror best-effort ──
    #
    # The mirror gets the same EP-NN as the primary, so both boards name the
    # epic the same way; a story is resolved by its logical US-XX.

    async def list_epics(self, board_id: str) -> list[EpicDTO]:
        return await self.primary.list_epics(board_id)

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
        epic = await self.primary.create_epic(
            board_id,
            name=name,
            objective=objective,
            link=link,
            position=position,
            target_date=target_date,
            epic_id=epic_id,
        )

        async def _mirror() -> None:
            await self.mirror.create_epic(
                self.mirror_board_id,
                name=epic.name,
                objective=epic.objective,
                link=epic.link,
                position=epic.position,
                target_date=epic.target_date,
                epic_id=epic.id,
            )

        await self._guarded_mirror("create_epic", _mirror)
        return epic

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
        fields = {"name": name, "objective": objective, "link": link, "position": position, "target_date": target_date}
        epic = await self.primary.update_epic(board_id, epic_id, **fields)

        async def _mirror() -> None:
            await self.mirror.update_epic(self.mirror_board_id, epic_id, **fields)

        await self._guarded_mirror("update_epic", _mirror)
        return epic

    async def delete_epic(self, board_id: str, epic_id: str) -> dict[str, Any]:
        result = await self.primary.delete_epic(board_id, epic_id)

        async def _mirror() -> None:
            await self.mirror.delete_epic(self.mirror_board_id, epic_id)

        await self._guarded_mirror("delete_epic", _mirror)
        return result

    async def set_us_epic(self, board_id: str, us_item_id: str, epic_id: str | None) -> ItemDTO:
        result = await self.primary.set_us_epic(board_id, us_item_id, epic_id)

        async def _mirror() -> None:
            mirror_id = await self._resolve_mirror_id(board_id, us_item_id)
            if mirror_id is not None:
                await self.mirror.set_us_epic(self.mirror_board_id, mirror_id, epic_id)

        await self._guarded_mirror("set_us_epic", _mirror)
        return result

    async def close(self) -> None:
        # Mirror first, guarded: its failure must never block the primary's
        # cleanup (AC-05). Primary close propagates normally.
        try:
            await self.mirror.close()
        except Exception as exc:  # noqa: BLE001 - best-effort by contract
            logger.warning(
                "mirror_close_failed",
                mirror_board=self.mirror_board_id,
                error=str(exc),
            )
        await self.primary.close()
