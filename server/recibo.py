"""El recibo que firma un equipo (US-174 · UC-17401): la parte pura, sin base ni red.

Un equipo ejecuta el CI de una UC en una copia limpia, escribe el resultado como JSON y firma ese texto con su
clave Ed25519. Aquí se comprueban la clave, la firma y la forma del recibo. La firma es de los bytes exactos que
llegan: nunca se vuelve a escribir el JSON para comprobarla, porque Node y Python no lo escriben igual.

El recibo tiene los campos justos, y uno de más o repetido se rechaza a cualquier nivel: así no llega código ni la
salida de una prueba. Un error dice la posición y el campo, nunca el valor.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from .ac_evidence import REPO_RE, normalize_evidence
from .examen import GIT_ID, MAX_FILES, UNPRINTABLE, check_paths, check_repo, exam_of, matches

FORMAT = 1
MAX_BYTES = 2 * 1024 * 1024
MAX_NAME = 80
#: Lo que puede adelantarse el reloj de un equipo.
MAX_AHEAD = timedelta(minutes=10)
MAX_SECONDS = 86400

HASH = re.compile(r"[0-9a-f]{64}")
_VERSION = re.compile(r"[A-Za-z0-9._+-]{1,64}")


def _b64url(text: Any, size: int) -> bytes | None:
    """``size`` bytes escritos en base64url sin relleno, o None. Solo su forma canónica: la decodificación de
    Python se salta los caracteres que no conoce, y dos textos darían la misma clave."""
    if not isinstance(text, str):
        return None
    try:
        raw = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    except ValueError:
        return None
    return raw if len(raw) == size and base64.urlsafe_b64encode(raw).rstrip(b"=").decode() == text else None


def fingerprint_of(public_key: Any) -> str:
    """La huella de una clave pública: el sha256 de sus 32 bytes. ValueError si no es una clave."""
    raw = _b64url(public_key, 32)
    if raw is None:
        raise ValueError("public_key: an Ed25519 public key, 32 bytes in base64url without padding")
    return hashlib.sha256(raw).hexdigest()


def signature_is_valid(public_key: str, text: str, signature: Any) -> bool:
    """Si ``signature`` es la firma de ``text``, tal cual, con esa clave. Una firma mal formada no lo es."""
    key, raw = _b64url(public_key, 32), _b64url(signature, 64)
    if key is None or raw is None:
        return False
    try:
        Ed25519PublicKey.from_public_bytes(key).verify(raw, text.encode("utf-8"))
    except (InvalidSignature, ValueError):
        return False
    return True


def _text(value: Any, where: str, most: int) -> str:
    if not isinstance(value, str) or not 1 <= len(value) <= most or UNPRINTABLE.search(value):
        raise ValueError(f"{where}: a text of 1 to {most} printable characters")
    return value


def check_name(name: str) -> str:
    """El nombre del equipo, sin los espacios de los extremos."""
    return _text(name.strip(), "name", MAX_NAME)


def _fields(value: Any, where: str, *names: str) -> dict[str, Any]:
    if not isinstance(value, dict) or set(value) != set(names):
        raise ValueError(f"{where}: exactly {', '.join(names)}")
    return value


def _entries(value: Any, where: str, least: int, most: int, *names: str) -> list[tuple[str, dict[str, Any]]]:
    """Cada elemento de una lista con su posición, con los campos justos."""
    if not isinstance(value, list) or not least <= len(value) <= most:
        raise ValueError(f"{where}: a list of {least} to {most} entries")
    return [(f"{where}[{i}]", _fields(entry, f"{where}[{i}]", *names)) for i, entry in enumerate(value)]


def _one_of(value: Any, where: str, *options: str) -> None:
    if value not in options:
        raise ValueError(f"{where}: one of {', '.join(options)}")


def _seconds(value: Any, where: str) -> None:
    if isinstance(value, bool) or not isinstance(value, int | float) or not 0 <= value <= MAX_SECONDS:
        raise ValueError(f"{where}: a number of seconds from 0 to {MAX_SECONDS}")


def _started_at(value: Any) -> datetime:
    try:
        at = datetime.fromisoformat(value)
        if at.tzinfo is None:
            raise ValueError
        at = at.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("started_at: an ISO 8601 date and time with its zone") from None
    if at > datetime.now(timezone.utc) + MAX_AHEAD:
        raise ValueError("started_at: in the future; the clock of the machine is ahead")
    return at


def _no_repeats(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    """json se queda con el último de dos campos iguales, y el primero llegaría a la base dentro del texto."""
    out = dict(pairs)
    if len(out) != len(pairs):
        raise ValueError("receipt: a repeated field")
    return out


def read_receipt(text: str) -> dict[str, Any]:
    """El recibo leído y comprobado, con ``started_at`` como fecha. ValueError si su forma no es la del formato 1."""
    if len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError(f"receipt: at most {MAX_BYTES} bytes")
    try:
        data = json.loads(text, object_pairs_hook=_no_repeats)
    except (json.JSONDecodeError, RecursionError):
        raise ValueError("receipt: not valid JSON") from None
    receipt = _fields(data, "receipt", "format", "board_id", "uc_id", "repo", "commit", "verifier", "started_at",
                      "duration_s", "version", "result", "blocks", "criteria", "exam", "neighbors")
    if type(receipt["format"]) is not int or receipt["format"] != FORMAT:
        raise ValueError(f"format: {FORMAT}")
    for field in ("board_id", "uc_id"):
        _text(receipt[field], field, 200)
    if not matches(HASH, receipt["verifier"]):
        raise ValueError("verifier: a fingerprint of 64 lowercase hex characters")
    started = _started_at(receipt["started_at"])
    _seconds(receipt["duration_s"], "duration_s")
    if not matches(_VERSION, receipt["version"]):
        raise ValueError("version: 1 to 64 letters, digits, dots, hyphens, underscores and plus signs")
    _one_of(receipt["result"], "result", "green", "red")

    for where, block in _entries(receipt["blocks"], "blocks", 1, 100, "name", "state", "seconds"):
        _text(block["name"], f"{where}.name", 100)
        _one_of(block["state"], f"{where}.state", "ok", "aviso", "fallo", "saltado")
        _seconds(block["seconds"], f"{where}.seconds")

    seen: set[str] = set()
    for where, ac in _entries(receipt["criteria"], "criteria", 0, 200, "id", "text_hash", "result", "scenarios"):
        if _text(ac["id"], f"{where}.id", 64) in seen:
            raise ValueError(f"{where}.id: repeated")
        seen.add(ac["id"])
        if not matches(HASH, ac["text_hash"]):
            raise ValueError(f"{where}.text_hash: 64 lowercase hex characters")
        _one_of(ac["result"], f"{where}.result", "passed", "failed", "no_test")
        for spot, scenario in _entries(ac["scenarios"], f"{where}.scenarios", 0, 500, "name", "result"):
            _text(scenario["name"], f"{spot}.name", 500)
            _one_of(scenario["result"], f"{spot}.result", "passed", "failed", "skipped")

    exam = _fields(receipt["exam"], "exam", "rule_version", "files", "from_base", "on_github")
    exam_of(receipt["repo"], receipt["commit"], exam["rule_version"], exam["files"])
    check_paths(exam["from_base"], "from_base", MAX_FILES)
    if not isinstance(exam["on_github"], bool):
        raise ValueError("on_github: true or false")

    for where, near in _entries(receipt["neighbors"], "neighbors", 0, 20, "name", "repo", "commit", "branch"):
        _text(near["name"], f"{where}.name", 200)
        if near["repo"] is not None:
            check_repo(near["repo"], f"{where}.repo")
        if not matches(GIT_ID, near["commit"]):
            raise ValueError(f"{where}.commit: a full git id of 40 or 64 lowercase hex characters")
        if near["branch"] is not None:
            _text(near["branch"], f"{where}.branch", 255)
    return {**receipt, "started_at": started}


def receipt_evidence(record: dict[str, Any], criterion: dict[str, Any], machine: str) -> dict[str, Any]:
    """La evidencia que deja un recibo en un criterio que firma (UC-17404), con la forma de mark_ac.

    Un recibo admite cosas que una evidencia no: un criterio sin el nombre de ninguna prueba, un repositorio sin
    dueño o un commit SHA-256. Nada de eso puede dejar fuera un recibo que vale: se pone un texto fijo, se omite
    el repositorio y se abrevia el commit.
    """
    names = [s["name"] for s in criterion["scenarios"] if s["result"] == "passed" and s["name"].strip()]
    label = names[0] if names else "Recibo de máquina"
    return normalize_evidence({
        "type": "test",
        "label": f"{label} y {len(names) - 1} más" if len(names) > 1 else label,
        "detail": f"Firmado por {machine}",
        "commit": record["commit"][:40],
        "repo": record["repo"] if REPO_RE.match(record["repo"]) else None,
    })
