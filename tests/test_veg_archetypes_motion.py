"""Los arquetipos del VEG no piden el movimiento que «Lo que se rehúsa» rechaza.

R-29 de `.claude/skills/design-review/reference/defaults.md`: nada de animaciones de más de
300 ms en la interfaz ni de `ease-in` en respuestas al usuario. El VEG es lo que /visual-setup y
/plan aplican por defecto, así que un arquetipo que pide 400 ms empuja justo lo que la dirección
y la verificación de la pantalla tienen que quitar después.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
ARCHETYPES = ROOT / "doc" / "templates" / "veg-archetypes.md"
TEMPLATE = ROOT / "doc" / "templates" / "veg-template.md"
DEFAULTS = ROOT / ".claude" / "skills" / "design-review" / "reference" / "defaults.md"

MAX_MS = 300


def _motion_blocks() -> dict[str, str]:
    """El bloque `motion_strategy` de cada arquetipo, por su título."""
    text = ARCHETYPES.read_text(encoding="utf-8")
    blocks: dict[str, str] = {}
    for section in re.split(r"^### ", text, flags=re.M)[1:]:
        title = section.splitlines()[0].strip()
        match = re.search(r"motion_strategy:\n(.*?)\n\n", section, flags=re.S)
        if match:
            blocks[title] = match.group(1)
    return blocks


def test_hay_seis_arquetipos_con_movimiento() -> None:
    assert len(_motion_blocks()) == 6


@pytest.mark.parametrize("archetype", sorted(_motion_blocks()))
def test_ninguna_animacion_pasa_de_300_ms(archetype: str) -> None:
    block = _motion_blocks()[archetype]
    largas = [
        line.strip()
        for line in block.splitlines()
        if (m := re.search(r"\bduration:\s*(\d+)", line)) and int(m.group(1)) > MAX_MS
    ]
    assert largas == [], f"{archetype} pide animaciones de más de {MAX_MS} ms (R-29): {largas}"


@pytest.mark.parametrize("archetype", sorted(_motion_blocks()))
def test_ninguna_animacion_usa_ease_in(archetype: str) -> None:
    block = _motion_blocks()[archetype]
    assert not re.search(r"easing:\s*ease-in\b", block), f"{archetype} usa ease-in (R-29)"


def test_la_regla_sigue_en_lo_que_se_rehusa() -> None:
    # Si R-29 cambia de tope, esta prueba tiene que cambiar con ella.
    assert re.search(r"R-29 \|.*más de 300 ms", DEFAULTS.read_text(encoding="utf-8"))


def test_la_plantilla_del_veg_fija_el_tope() -> None:
    text = TEMPLATE.read_text(encoding="utf-8")
    assert "300 ms" in text and "R-29" in text, "veg-template.md no dice el tope de 300 ms (R-29)"
