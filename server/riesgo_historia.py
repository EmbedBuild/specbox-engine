"""La regla de riesgo de una historia (US-149 · UC-14902), en el servidor.

La misma regla que ``.claude/hooks/lib/riesgo-historia.mjs``: las dos clases del radio de impacto
(contrato de API y migración de datos, ``server/impact_radius.py``) más las cuatro reglas de
``.claude/hooks/lib/riesgo-patrones.mjs`` (política de acceso, permisos, pagos y borrado de datos),
que este módulo lee del mismo fichero: lo que va tras «export default» es JSON. Una prueba compara
las dos implementaciones (tests/test_riesgo_historia.py).

El servidor no ve el contenido de los cambios: ``record_story_risk`` comprueba con las reglas de ruta
que un «sin riesgo» no lleve un fichero que la regla marca por su ruta. Puro: solo lee el fichero de
patrones una vez.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from .drift import glob_matcher
from .impact_radius import classify_path

PATTERNS_PATH = Path(__file__).resolve().parent.parent / ".claude" / "hooks" / "lib" / "riesgo-patrones.mjs"

_RADIUS = {"api_contract": ("contrato_de_api", "contrato de API", "fichero de contrato"),
           "data_migration": ("migracion", "migración de datos", "migración")}
_IN_MIGRATIONS = re.compile(r"(^|/)(migrations|alembic/versions|db/migrate)/")


def parse_patterns(text: str) -> dict[str, Any]:
    """El objeto que exporta ``riesgo-patrones.mjs`` (JSON tras «export default», sin el «;» final)."""
    found = re.search(r"^export default\s*", text, re.MULTILINE)
    if found is None:
        raise ValueError("riesgo-patrones.mjs: falta la línea «export default»")
    body = text[found.end():].strip()
    if body.endswith(";"):
        body = body[:-1]
    data = json.loads(body)
    if not isinstance(data, dict) or not data.get("version") or not isinstance(data.get("reglas"), list):
        raise ValueError("riesgo-patrones.mjs: falta version o reglas")
    return data


@lru_cache(maxsize=1)
def load_patterns() -> dict[str, Any]:
    return parse_patterns(PATTERNS_PATH.read_text(encoding="utf-8"))


def rule_version() -> str:
    return str(load_patterns()["version"])


def _flags(flags: str) -> int:
    return re.IGNORECASE if "i" in (flags or "") else 0


@lru_cache(maxsize=4)
def _compiled(raw: str) -> dict[str, Any]:
    patterns = json.loads(raw)
    globs = lambda xs: [glob_matcher(g) for g in xs or []]  # noqa: E731
    return {
        "no_cuentan": globs(patterns.get("no_cuentan")),
        "pantallas": globs(patterns.get("pantallas")),
        "reglas": [
            {
                "id": r["id"],
                "etiqueta": r["etiqueta"],
                "en_pantallas": bool(r.get("en_pantallas")),
                "rutas": globs(r.get("rutas")),
                "contenido": [re.compile(c["re"], _flags(c.get("flags", ""))) for c in r.get("contenido") or []],
            }
            for r in patterns.get("reglas") or []
        ],
    }


def _rules(patterns: dict[str, Any] | None) -> tuple[dict[str, Any], dict[str, Any]]:
    p = patterns or load_patterns()
    return p, _compiled(json.dumps(p, sort_keys=True))


def _clean(path: str) -> str:
    p = str(path or "").strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    return p.lstrip("/")


def not_counted(path: str, patterns: dict[str, Any] | None = None) -> bool:
    """Pruebas y documentación no se miran; dentro de una carpeta de migraciones, sí."""
    p = _clean(path)
    if _IN_MIGRATIONS.search(p):
        return False
    _, rules = _rules(patterns)
    return any(m(p) for m in rules["no_cuentan"])


def _short(line: str) -> str:
    t = " ".join(str(line).split())
    return t if len(t) <= 120 else t[:117] + "..."


def evaluate_changes(
    changes: list[dict[str, Any]],
    unchecked: list[str] | None = None,
    patterns: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Lo mismo que ``evaluarCambios`` del hook: ``changes`` = [{path, added, removed}] (sin listas = solo la ruta).

    Devuelve {verdict, rule_version, files, excluded, triggers: [{path, rule, label, why}], unchecked}.
    """
    p, rules = _rules(patterns)
    by_path: dict[str, dict[str, Any]] = {}
    for c in changes or []:
        path = _clean((c or {}).get("path", ""))
        if not path:
            continue
        entry = by_path.setdefault(path, {"added": [], "removed": [], "path_only": True})
        for key in ("added", "removed"):
            if isinstance(c.get(key), list):
                entry[key].extend(str(x) for x in c[key])
                entry["path_only"] = False
    files: list[str] = []
    excluded: list[str] = []
    triggers: list[dict[str, str]] = []
    for path in sorted(by_path):
        entry = by_path[path]
        if not_counted(path, p):
            excluded.append(path)
            continue
        files.append(path)
        radius = classify_path(path)
        if radius in _RADIUS:
            rule, label, why = _RADIUS[radius]
            triggers.append({"path": path, "rule": rule, "label": label, "why": why})
        screen = any(m(path) for m in rules["pantallas"])
        for r in rules["reglas"]:
            if any(m(path) for m in r["rutas"]):
                triggers.append({"path": path, "rule": r["id"], "label": r["etiqueta"], "why": "ruta"})
                continue
            if entry["path_only"] or (screen and not r["en_pantallas"]):
                continue
            hits = lambda ln: any(rx.search(ln) for rx in r["contenido"])  # noqa: E731
            line = next((ln for ln in entry["added"] if hits(ln)), None)
            removed = next((ln for ln in entry["removed"] if hits(ln)), None) if line is None else None
            if line is not None:
                triggers.append({"path": path, "rule": r["id"], "label": r["etiqueta"], "why": f"línea «{_short(line)}»"})
            elif removed is not None:
                triggers.append({"path": path, "rule": r["id"], "label": r["etiqueta"],
                                 "why": f"línea quitada «{_short(removed)}»"})
    left = sorted(set(unchecked or []))
    verdict = "riesgo" if triggers else ("sin_comprobar" if left else "sin_riesgo")
    return {"verdict": verdict, "rule_version": str(p["version"]), "files": files, "excluded": excluded,
            "triggers": triggers, "unchecked": left}


def path_triggers(paths: list[str], patterns: dict[str, Any] | None = None) -> list[dict[str, str]]:
    """Lo que la regla marca solo por la ruta (lo único que el servidor puede comprobar)."""
    return evaluate_changes([{"path": x, "added": None} for x in paths or []], patterns=patterns)["triggers"]
