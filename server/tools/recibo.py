"""register_verifier y submit_receipt: la clave de un equipo y los recibos que firma (US-174 · UC-17401).

Las llama la CLI ``specbox recibo``, con la clave privada en el llavero del equipo: aquí solo llega la pública. Una
clave nueva queda pendiente y ninguna tool la autoriza ni la revoca: lo hace en el panel quien administra el
proyecto. Un recibo solo se guarda si lo firma una clave autorizada en ese proyecto. Las reglas están en
``server/recibo.py``; qué criterios quedan firmados lo dice la vista ``v_ac_machine_receipt`` (migración 0046).
"""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import quote

import asyncpg
import structlog
from fastmcp import Context

from ..auth_gateway import get_session_backend
from ..examen import check_repo, matches
from ..recibo import HASH, check_name, fingerprint_of, read_receipt, signature_is_valid
from . import _mutation_helpers as mh
from .examen import _error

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
            code, why = _NOT_AUTHORIZED[state]
            return _error(code, why, authorize_url=_authorize_url(board_id))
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
        status = await backend.record_receipt(board_id, uc_item, {**record, "body": receipt, "signature": signature})
    except asyncpg.UndefinedTableError:
        return _not_ready()
    finally:
        await backend.close()
    if status == "superseded":
        return _error("RECEIPT_SUPERSEDED",
                      f"{uc_id} already has a receipt of this repository that started at the same time or later.")
    return {"success": True, "uc_id": uc_id, "status": status,
            **{key: record[key] for key in ("result", "repo", "commit")}}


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

    The same text again answers «unchanged». A receipt that did not start after the last one of its repository is
    not kept (RECEIPT_SUPERSEDED). It does not mark any criterion.

    Returns:
        {success, uc_id, status: saved|unchanged, result: green|red, repo, commit}
        Errors: INVALID_INPUT, RECEIPTS_NOT_SUPPORTED, UC_NOT_FOUND, VERIFIER_UNKNOWN, VERIFIER_PENDING and
        VERIFIER_REVOKED (with `authorize_url`), SIGNATURE_INVALID, RECEIPT_INVALID, RECEIPT_OF_ANOTHER_BOARD,
        RECEIPT_OF_ANOTHER_UC, RECEIPT_OF_ANOTHER_REPO, RECEIPT_SUPERSEDED, RECEIPTS_NOT_READY.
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
        "receipt again answers «unchanged». It does not mark criteria. Native boards only (RECEIPTS_NOT_SUPPORTED)."
    )(submit_receipt)
