"""El examen de una UC, su sello y si cambió (US-173 · UC-17302 y UC-17303): la parte pura, sin base ni red.

El examen son los ficheros que dicen si una UC está bien. Antes de programar, una orden manda la huella
(id de blob de git) de cada uno y el servidor la guarda. Aquí se comprueba lo que llega, se calcula la
huella del conjunto y se decide qué marcas enseña el sello:

- «tardío»: al sellar ya había código en la rama;
- «repetido»: no es el primero de esa UC en ese repositorio;
- «caducado»: los criterios de la UC cambiaron después de sellar.

Al entregar, ``compare_exam`` dice qué cambió desde el sello. Sin sello, la marca es «ausente».
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable
from typing import Any

from .approval import _ac_number, criteria_snapshot

#: Las clases de fichero de un examen (las elige .claude/hooks/lib/examen-patrones.mjs).
KINDS = ("pruebas_de_la_uc", "pasos_compartidos", "contrato", "ci_local", "configuracion_de_pruebas",
         "guardas", "proyecto")
MAX_FILES = 5000
MAX_PATH = 1024
MAX_CODE_FILES = 2000
#: Cuántas rutas de una lista larga enseña get_uc.
SHOWN_FILES = 20
#: Cuántos ficheros cambiados enseña check_exam.
SHOWN_CHANGES = 100
#: Lo único que no lleva prueba automática, como NOT_AUTOMATED en .claude/hooks/lib/contract-first.mjs.
NOT_AUTOMATED = frozenset({"manual_test", "review", "measurement"})

#: Un id de git: 40 hexadecimales (SHA-1) o 64 (SHA-256).
GIT_ID = re.compile(r"[0-9a-f]{40}|[0-9a-f]{64}")
_REPO = re.compile(r"[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)?")
_RULE_VERSION = re.compile(r"[A-Za-z0-9._-]{1,64}")
#: Controles y medios pares de UTF-16: ni git los da ni Postgres los guarda.
UNPRINTABLE = re.compile(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff]")


def matches(pattern: re.Pattern[str], value: Any) -> bool:
    """Si ``value`` es un texto que cumple entero el patrón."""
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def check_repo(repo: Any, where: str = "repo") -> str:
    if not matches(_REPO, repo) or len(repo) > 200:
        raise ValueError(f"{where}: «name» or «owner/name», 1 to 200 letters, digits, dots, hyphens, underscores")
    return repo


def _check_path(path: Any, where: str) -> str:
    if not isinstance(path, str) or not 0 < len(path) <= MAX_PATH:
        raise ValueError(f"{where}: a path of 1 to {MAX_PATH} characters")
    if UNPRINTABLE.search(path):
        raise ValueError(f"{where}: a path without control characters")
    if any(part in ("", ".", "..") for part in path.split("/")):
        raise ValueError(f"{where}: a path relative to the repository root, without empty, «.» or «..» segments")
    return path


def check_files(files: Any) -> list[dict[str, str]]:
    """Los ficheros del examen, comprobados. El error dice la posición y el campo, nunca el valor."""
    if not isinstance(files, list) or not 1 <= len(files) <= MAX_FILES:
        raise ValueError(f"files: a list of 1 to {MAX_FILES} files")
    seen: set[str] = set()
    for i, entry in enumerate(files):
        if not isinstance(entry, dict) or set(entry) != {"path", "blob", "kind"}:
            raise ValueError(f"files[{i}]: exactly path, blob and kind")
        path = _check_path(entry["path"], f"files[{i}].path")
        if path in seen:
            raise ValueError(f"files[{i}].path: repeated")
        seen.add(path)
        if not matches(GIT_ID, entry["blob"]):
            raise ValueError(f"files[{i}].blob: a git id of 40 or 64 lowercase hex characters")
        if entry["kind"] not in KINDS:
            raise ValueError(f"files[{i}].kind: one of {', '.join(KINDS)}")
    return files


def check_paths(paths: Any, where: str, most: int) -> list[str]:
    """Una lista de como mucho ``most`` rutas, comprobadas, sin repetir y en orden."""
    if not isinstance(paths, list) or len(paths) > most:
        raise ValueError(f"{where}: a list of at most {most} paths")
    return sorted({_check_path(p, f"{where}[{i}]") for i, p in enumerate(paths)})


def exam_of(repo: Any, commit: Any, rule_version: Any, files: Any) -> dict[str, Any]:
    """El examen de un commit, comprobado. El error dice el campo, nunca el valor."""
    check_repo(repo)
    if not matches(GIT_ID, commit):
        raise ValueError("commit: a full git id of 40 or 64 lowercase hex characters")
    if not matches(_RULE_VERSION, rule_version):
        raise ValueError("rule_version: 1 to 64 letters, digits, dots, hyphens and underscores")
    return {"repo": repo, "commit": commit, "rule_version": rule_version, "files": check_files(files)}


def exam_fingerprint(files: Iterable[dict[str, str]]) -> str:
    """La huella del conjunto (ruta, blob): no depende del orden, del commit ni de la clase."""
    joined = "\n".join(sorted(f"{f['path']}\0{f['blob']}" for f in files))
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def exam_criteria(acs: Iterable[Any]) -> list[dict[str, Any]]:
    """Los criterios vigentes como ``[{id, text, verification}]`` en orden de id."""
    acs = list(acs)
    how = {ac.id: ac.verification for ac in acs}
    return [{**c, "verification": how[c["id"]]} for c in criteria_snapshot(acs)]


def changed_criteria(sealed: list[dict[str, Any]], current: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Qué criterios cambiaron desde el sello: ``[{id, change}]`` en orden de id.

    ``verification`` solo cuenta si el criterio pasa de automático a no automático o al revés: es lo que
    cambia si lleva prueba. Sin declarar cuenta como automático.
    """
    before, now = ({c["id"]: c for c in criteria} for criteria in (sealed, current))
    out = []
    for ac_id in sorted(before.keys() | now.keys(), key=_ac_number):
        old, new = before.get(ac_id), now.get(ac_id)
        if old is None:
            change = "added"
        elif new is None:
            change = "retired"
        elif old["text"] != new["text"]:
            change = "text"
        elif (old["verification"] in NOT_AUTOMATED) != (new["verification"] in NOT_AUTOMATED):
            change = "verification"
        else:
            continue
        out.append({"id": ac_id, "change": change})
    return out


def seal_summary(seal: dict[str, Any], current_criteria: list[dict[str, Any]]) -> dict[str, Any]:
    """Lo que enseñan ``get_uc`` y ``seal_exam`` de un sello del tablero (``get_exam_seals``)."""
    changed = changed_criteria(seal["criteria"], current_criteria)
    marks = (("tardío", seal["code_files"]), ("repetido", seal["number"] > 1), ("caducado", changed))
    out = {
        **{key: seal[key] for key in ("repo", "commit", "by", "at", "rule_version", "files")},
        "marks": [name for name, applies in marks if applies],
    }
    if seal["number"] > 1:
        out["first_commit"] = seal["first_commit"]
    if seal["code_files"]:
        out["code_files"] = seal["code_files"]
        out["code_files_total"] = seal["code_files_total"]
    if seal["reason"]:
        out["reason"] = seal["reason"]
    if changed:
        out["changed_criteria"] = changed
    return out


def _changed_paths(first: dict[str, Any] | None, record: dict[str, Any]) -> list[str]:
    """Las rutas de ``record`` que no son como en el primer sello. Las de ``from_base`` no las cambió la UC."""
    if not first:
        return []
    before, now = ({f["path"]: f["blob"] for f in files} for files in (first["files"], record["files"]))
    return sorted(p for p in (before.keys() | now.keys()) - set(record["from_base"]) if before.get(p) != now.get(p))


def with_signed_changes(
    first: dict[str, Any] | None, record: dict[str, Any], signed: dict[str, Any]
) -> dict[str, Any]:
    """``record``, una entrega sin firma, con lo que cambió según el examen del último recibo y ella da por igual.

    Lo que firmó un equipo solo lo deshace otro recibo: si no, bastaría con mandar después las huellas del sello.
    """
    hidden = set(_changed_paths(first, signed)) - set(_changed_paths(first, record))
    return {
        **record,
        "files": [f for f in record["files"] if f["path"] not in hidden]
        + [f for f in signed["files"] if f["path"] in hidden],
        "from_base": [p for p in record["from_base"] if p not in hidden],
    }


def compare_exam(first: dict[str, Any] | None, last: dict[str, Any] | None, record: dict[str, Any]) -> dict[str, Any]:
    """Qué cambió del examen entre el sello y la entrega ``record`` = ``{rule_version, files, from_base, criteria}``.

    Los ficheros se comparan con los de ``first`` (``{rule_version, files}``), para que volver a sellar no
    esconda lo que cambió; las marcas y los criterios salen de ``last`` (``get_exam_seals``). Las rutas de
    ``from_base`` llegaron de la rama principal: no las cambió la UC.

    ``fingerprint`` es la huella de lo que cambió, sin el commit ni el resto del examen: así ni un commit de
    código ni traer la rama principal obligan a aceptar otra vez.
    """
    before, now = ({f["path"]: f["blob"] for f in files} for files in (first["files"] if first else [], record["files"]))
    paths = _changed_paths(first, record)
    seal = seal_summary(last, record["criteria"]) if last else None
    marks = seal["marks"] if seal else ["ausente"]
    criteria = seal.get("changed_criteria", []) if seal else []
    seen: dict[str, Any] = {
        "seal": last["number"] if last else 0,
        "files": [[p, now.get(p)] for p in paths],
        "criteria": [[c["id"], c["change"]] for c in criteria],
    }
    if not first:  # no hay con qué comparar: lo que se ve es el examen entero
        seen["exam"] = exam_fingerprint(record["files"])
    versions = {"sealed": first["rule_version"], "delivered": record["rule_version"]} if first else {}
    return {
        "changed": bool(paths or marks),
        "fingerprint": hashlib.sha256(json.dumps(seen, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
        "files": [
            {"path": p, "change": "added" if p not in before else "modified" if p in now else "deleted"} for p in paths
        ],
        "marks": marks,
        "changed_criteria": criteria,
        "rule_changed": versions if len(set(versions.values())) > 1 else None,
        "seal": seal,
    }


def exam_outcome(check: dict[str, Any] | None) -> dict[str, Any]:
    """Cómo quedó el examen de una entrega y si aún tiene que verlo una persona. None: no se comparó («off»)."""
    if check is None:
        return {"status": "off", "needs_person": False}
    return {"status": "changed" if check["changed"] else "unchanged",
            "needs_person": check["changed"] and check["acceptance"] != "seen"}
