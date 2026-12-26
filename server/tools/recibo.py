"""register_verifier y submit_receipt: la clave de un equipo y los recibos que firma (US-174 · UC-17401).

Las llama la CLI ``specbox recibo``, con la clave privada en el llavero del equipo: aquí solo llega la pública. Una
clave nueva queda pendiente y ninguna tool la autoriza ni la revoca: lo hace en el panel quien administra el
proyecto. Un recibo solo se guarda si lo firma una clave autorizada en ese proyecto, si la UC se selló en su
repositorio y si sus criterios son los de hoy. En verde marca los que firma y compara el examen con su sello
(UC-17404). Las reglas están en ``server/recibo.py``; qué criterios quedan firmados lo dice la vista
``v_ac_machine_receipt`` (migración 0046).
"""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import quote

import asyncpg
import structlog
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..examen import check_repo, exam_outcome, matches
from ..recibo import HASH, check_name, fingerprint_of, read_receipt, signature_is_valid
from . import _mutation_helpers as mh
from .examen import _error, exam_is_off

logger = structlog.get_logger("recibo")

DEFAULT_PANEL_URL = "https://cloud.specbox.build"

#: Lo que dice el alta según el estado de la clave.
_MESSAGES = {
    "pending": "La clave de «{name}» está pendiente. La autoriza en el panel quien administra el proyecto.",
    "authorized": "La clave de «{name}» ya está autorizada en este proyecto.",
    "revoked": "La clave de «{name}» está revocada en este proyecto y no vuelve a valer. Una clave nueva también se "
               "autoriza en el panel.",
}

#: Por qué no vale un recibo según el estado de su clave (None: no está en el proyecto).
_NOT_AUTHORIZED = {
    None: ("VERIFIER_UNKNOWN", "This machine has no key in this project. «specbox recibo alta» asks for one, and someone "
                               "who administers the project authorizes it in the panel."),
    "pending": ("VERIFIER_PENDING", "The key of this machine is waiting: someone who administers the project has to "
                                    "authorize it in the panel."),
    "revoked": ("VERIFIER_REVOKED", "The key of this machine was revoked in this project. A new key needs a new "
                                    "«specbox recibo alta» and an authorization in the panel."),
}


def _authorize_url(board_id: str) -> str:
    base = os.environ.get("SPECBOX_PANEL_URL", "").strip().rstrip("/") or DEFAULT_PANEL_URL
    return f"{base}/projects/{quote(board_id, safe='/')}?ver=verificadores"


def _not_supported() -> dict[str, Any]:
    return _error("RECEIPTS_NOT_SUPPORTED",
                  "This board (FreeForm, Trello or Plane) does not keep machine receipts; only native does.")


def _not_authorized(board_id: str, state: str | None) -> dict[str, Any]:
    code, why = _NOT_AUTHORIZED[state]
    return _error(code, why, authorize_url=_authorize_url(board_id))


def _not_ready() -> dict[str, Any]:
    return _error("RECEIPTS_NOT_READY",
                  "This server does not have the machine receipts tables yet (migration 0046): nothing was saved.")


async def register_verifier(board_id: str, public_key: str, name: str, ctx: Context) -> dict[str, Any]:
    """Ask for this machine to sign receipts in a project (UC-17401). Native boards only.

    The client command (specbox recibo alta) creates an Ed25519 key pair and keeps the private one in the
    keychain of the machine. `public_key` is the other half, 32 bytes in base64url without padding, and `name`
    the name of the machine (1 to 80 characters). Never send the private key.

    The key is kept as «pending». No tool authorizes or revokes it: someone who administers the project does it
    in the panel, at `authorize_url`. Asking again with the same key changes nothing and answers its state.

    Returns:
        {success, created, verifier: {name, fingerprint, state: pending|authorized|revoked, requested_at,
         authorized_by?, authorized_at?, revoked_at?}, message, authorize_url? (unless authorized)}
        Errors: INVALID_INPUT, RECEIPTS_NOT_SUPPORTED, RECEIPTS_NOT_READY.
    """
    try:
        record = {"fingerprint": fingerprint_of(public_key), "public_key": public_key, "name": check_name(name)}
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))

    # El tablero vacío solo lo lee FreeForm, como en seal_exam: así oye que no guarda recibos.
    backend = await get_session_backend(ctx, items_content="[]")
    try:
        if not backend.STORES_RECEIPTS:
            return _not_supported()
        created, verifier = await backend.register_verifier(board_id, record)
    except asyncpg.UndefinedTableError:
        return _not_ready()
    finally:
        await backend.close()
    state = verifier["state"]
    logger.info("verifier_registered", board=board_id, verifier=verifier["fingerprint"], created=created, state=state)
    out = {
        "success": True,
        "created": created,
        "verifier": {k: v for k, v in verifier.items() if k != "public_key" and v is not None},
        "message": _MESSAGES[state].format(name=verifier["name"]),
    }
    return out if state == "authorized" else {**out, "authorize_url": _authorize_url(board_id)}


async def _submit(
    board_id: str, uc_id: str, repo: str, receipt: str, signature: str, fingerprint: str, ctx: Context
) -> dict[str, Any]:
    try:
        check_repo(repo)
        if not matches(HASH, fingerprint):
            raise ValueError("fingerprint: 64 lowercase hex characters")
    except ValueError as e:
        return _error("INVALID_INPUT", str(e))

    backend = await get_session_backend(ctx, items_content="[]")  # vacío, como en register_verifier
    try:
        if not backend.STORES_RECEIPTS:
            return _not_supported()
        uc_item = await mh.find_uc(backend, board_id, uc_id)
        if uc_item is None:
            return _error("UC_NOT_FOUND", f"Use Case {uc_id} not found", uc_id=uc_id)
        verifier = await backend.get_verifier(board_id, fingerprint)
        state = verifier["state"] if verifier else None
        if state != "authorized":
            return _not_authorized(board_id, state)
        # La firma, antes de leer nada: hasta aquí el recibo es un texto que pudo escribir cualquiera.
        if not signature_is_valid(verifier["public_key"], receipt, signature):
            return _error("SIGNATURE_INVALID", "The signature is not of this exact text with the key of this machine.")
        try:
            record = read_receipt(receipt)
            if record["verifier"] != fingerprint:
                raise ValueError("verifier: not the key that signed it")
        except ValueError as e:
            return _error("RECEIPT_INVALID", str(e))
        for what, same in (
            ("board", record["board_id"] == board_id),
            ("UC", record["uc_id"] == uc_id),
            ("repo", record["repo"].lower() == repo.lower()),  # como en GitHub, sin mayúsculas
        ):
            if not same:
                return _error(f"RECEIPT_OF_ANOTHER_{what.upper()}",
                              f"The signed receipt names another {what} than this call: nothing was saved.")
        if await exam_is_off(ctx, board_id):
            record["exam"] = None
        saved = await backend.record_receipt(board_id, uc_item, {**record, "body": receipt, "signature": signature})
    except asyncpg.UndefinedTableError:
        return _not_ready()
    finally:
        await backend.close()
    status = saved["status"]
    if status == "not_authorized":  # la revocaron mientras tanto
        return _not_authorized(board_id, saved["state"])
    if status == "not_sealed_here":
        return _error("RECEIPT_OF_ANOTHER_REPO",
                      f"The exam of {uc_id} has no seal in {record['repo']}, only in other repositories: nothing was "
                      "saved. Seal it there first, or run «specbox recibo» in a repository where it was sealed.")
    if status == "criteria_changed":
        return _error("RECEIPT_CRITERIA_CHANGED",
                      f"These criteria of {uc_id} changed or were retired after the receipt read them: "
                      f"{', '.join(saved['criteria'])}. Nothing was saved: run «specbox recibo {uc_id}» again.",
                      criteria=saved["criteria"])
    if status == "superseded":
        return _error("RECEIPT_SUPERSEDED",
                      f"{uc_id} already has a receipt of this repository that started at the same time or later.")
    out = {"success": True, "uc_id": uc_id, "status": status,
           **{key: record[key] for key in ("result", "repo", "commit")}, "marked": saved.get("marked", [])}
    return out if status == "unchanged" else {**out, "exam": exam_outcome(saved["exam"])}


async def submit_receipt(
    board_id: str,
    uc_id: str,
    repo: str,
    receipt: str,
    signature: str,
    fingerprint: str,
    ctx: Context,
) -> dict[str, Any]:
    """Keep the signed receipt of a CI run of a UC in a clean copy (UC-17401). Native boards only.

    `receipt` is the JSON text exactly as it was signed, `signature` its Ed25519 signature (64 bytes in base64url
    without padding) and `fingerprint` the one of the key, which must be authorized in this project. The receipt
    only has names, git ids, hashes and results: any other field is rejected, so never send code or test output.
    It must name the same board, UC and repository («name» or «owner/name») as the call.

    The same text again answers «unchanged» and changes nothing. A receipt that did not start after the last one of
    its repository is not kept (RECEIPT_SUPERSEDED), nor one of a repository without a seal of the exam of the UC
    when others have it (RECEIPT_OF_ANOTHER_REPO), nor one with a criterion that was rewritten or retired
    (RECEIPT_CRITERIA_CHANGED, with its ids in `criteria`).

    A green receipt marks as done the criteria it signs, with its evidence (UC-17404): those that pass here and do
    not fail in the last receipt of another repository. A red one marks none, and no receipt ever unmarks. The exam
    is compared with its seal and kept as check_exam does; with the measure `sealed_exam` in «off», it is not.

    Returns:
        {success, uc_id, status: saved|unchanged, result: green|red, repo, commit, marked: [criterion ids],
         exam: {status: off|unchanged|changed, needs_person} (only when saved)}
        Errors: INVALID_INPUT, RECEIPTS_NOT_SUPPORTED, UC_NOT_FOUND, VERIFIER_UNKNOWN, VERIFIER_PENDING and
        VERIFIER_REVOKED (with `authorize_url`), SIGNATURE_INVALID, RECEIPT_INVALID, RECEIPT_OF_ANOTHER_BOARD,
        RECEIPT_OF_ANOTHER_UC, RECEIPT_OF_ANOTHER_REPO, RECEIPT_CRITERIA_CHANGED, RECEIPT_SUPERSEDED,
        RECEIPTS_NOT_READY.
    """
    out = await _submit(board_id, uc_id, repo, receipt, signature, fingerprint, ctx)
    logger.info("machine_receipt", board=board_id, uc=uc_id, outcome=out.get("code") or out["status"])
    return out


def register_recibo_tools(mcp_instance) -> None:
    """Registra las tools del recibo de máquina (US-174): el alta de un equipo y sus recibos (UC-17401)."""
    mcp_instance.tool(
        description="Ask for this machine to sign receipts in a project: keeps its Ed25519 public key as «pending», "
        "with its name, who asked and when. No tool authorizes or revokes a key: someone who administers the project "
        "does it in the panel (authorize_url). Asking again changes nothing and answers its state. Never send the "
        "private key. Native boards only (RECEIPTS_NOT_SUPPORTED)."
    )(register_verifier)
    mcp_instance.tool(
        description="Keep the signed receipt of a CI run of a UC in a clean copy: the exact JSON text, its Ed25519 "
        "signature and the fingerprint of a key authorized in the project (VERIFIER_PENDING, VERIFIER_REVOKED and "
        "VERIFIER_UNKNOWN say why not). Names, git ids, hashes and results only, never code or test output. The same "
        "receipt again answers «unchanged». A green one marks as done the criteria it signs (`marked`), and the exam "
        "is compared with its seal (`exam`). One with a criterion that changed since is rejected "
        "(RECEIPT_CRITERIA_CHANGED). Native boards only (RECEIPTS_NOT_SUPPORTED)."
    )(submit_receipt)
