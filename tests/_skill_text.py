"""El texto entero de una skill: su SKILL.md y sus referencias (UC-15802, US-158).

Desde US-158 una skill grande es un núcleo (SKILL.md) y unas referencias (reference/*.md) que cada
paso nombra. Las pruebas que buscan una frase de la skill la buscan aquí: si la frase cambia de
fichero, la prueba sigue valiendo; si desaparece, falla.

Orden: el SKILL.md y después las referencias en el orden en que el SKILL.md las nombra por primera
vez; las que no nombra van al final, por nombre. Así el texto sigue el orden de los pasos.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_REF = re.compile(r"reference/([A-Za-z0-9._-]+\.md)")


def skill_files(name: str, root: Path = ROOT) -> list[Path]:
    base = root / ".claude" / "skills" / name
    core = base / "SKILL.md"
    refs_dir = base / "reference"
    refs = sorted(refs_dir.glob("*.md")) if refs_dir.is_dir() else []
    named: list[str] = []
    for m in _REF.finditer(core.read_text(encoding="utf-8")):
        if m.group(1) not in named:
            named.append(m.group(1))
    by_name = {p.name: p for p in refs}
    ordered = [by_name[n] for n in named if n in by_name]
    ordered += [p for p in refs if p not in ordered]
    return [core, *ordered]


def skill_text(name: str, root: Path = ROOT) -> str:
    return "\n".join(p.read_text(encoding="utf-8") for p in skill_files(name, root))
