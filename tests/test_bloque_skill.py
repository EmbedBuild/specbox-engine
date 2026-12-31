"""UC-17801 (US-178) — /bloque: preparar un bloque de casos de uso y pedir un solo sí.

/bloque es una skill (instrucciones para el agente): aquí se comprueba que su texto lleva los pasos en orden, que el sí es una
sola llamada con lo que dice la página, qué cuenta como un sí, y que /plan y /prd llevan sus preguntas a la página cuando
trabajan dentro de un bloque. Lo que hacen las órdenes está en packages/specbox-cli/test/uc-17801-bloque.test.mjs, y el
servidor, en tests/test_uc_17801_bloque.py.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from server.site_publish.inventory import parse_skills
from tests._skill_text import skill_text

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / ".claude/skills"


def _lee(ruta: str) -> str:
    fichero = ROOT / ruta
    assert fichero.is_file(), f"falta {ruta}"
    return fichero.read_text(encoding="utf-8")


def _en_orden(texto: str, *trozos: str) -> None:
    donde = 0
    for trozo in trozos:
        donde = texto.find(trozo, donde)
        assert donde >= 0, f"falta «{trozo}», o va antes de lo que toca"


def test_el_inventario_y_la_extension_la_conocen():
    skills = {s.skill_key: s for s in parse_skills(SKILLS)}
    assert skills["bloque"].command == "/bloque" and skills["bloque"].description
    assert "'bloque'" in _lee("vscode-extension/src/constants.ts")
    assert "bloque: 'pipeline'" in _lee("vscode-extension/src/views/skill-categories.ts")
    assert re.search(r"^\tbloque: \{", _lee("vscode-extension/src/views/skill-defaults.ts"), re.MULTILINE)


def test_los_pasos_van_en_el_orden_que_hace_falta():
    # contract: AC-01.post1, AC-02.post1, AC-04.post1
    nucleo = _lee(".claude/skills/bloque/SKILL.md")
    _en_orden(nucleo, "get_epic(", "doc/prd/", "doc/plans/", "bloque.json", "bloque pagina", "approve_criteria(board_id, block=", "bloque aprobado", "bloque estado")


def test_el_si_es_una_sola_llamada_con_lo_que_dice_la_pagina():
    # contract: AC-04.post1, AC-04.post2
    texto = skill_text("bloque")
    # Los datos del sí salen del comentario de la página: ni se escriben a mano ni se calculan otra vez.
    assert "<!-- specbox:bloque" in texto and "tal cual" in texto
    assert "approve_criteria(board_id, uc_ids=" not in texto and "approve_criteria(board_id, us_id=" not in texto
    for code in ("CRITERIA_CHANGED_SINCE_PAGE", "PERSON_REQUIRED", "SCOPE_NOT_ALLOWED", "BLOCKS_NOT_SUPPORTED"):
        assert code in texto, code
    # Si ha cambiado algo desde la página, se enseña solo eso.
    assert re.search(r"solo lo que ha cambiado", texto)


@pytest.mark.parametrize("trozo", ["sí, menos el caso 12", "--menos", "sí, pero", "--cambio", "no es un sí"])
def test_dice_que_cuenta_como_un_si(trozo):
    # contract: AC-04.post3, AC-04.post4
    assert trozo in _lee(".claude/skills/bloque/reference/el-si.md")


def test_no_lanza_subagentes_ni_aprueba_ella():
    # contract: AC-04.post3
    texto = skill_text("bloque")
    assert "subagent_type" not in texto and "Task(" not in texto
    assert re.search(r"sin subagentes", texto, re.IGNORECASE)
    assert re.search(r"nunca (lo )?da(s|r) (tú )?el sí|el sí (es|lo da) (siempre )?(de )?(la|una) persona", texto, re.IGNORECASE)


@pytest.mark.parametrize("ruta", [".claude/skills/plan/reference/contrato-y-guardar.md", ".claude/skills/prd/reference/siembra-y-cierre.md"])
def test_plan_y_prd_llevan_sus_preguntas_a_la_pagina_dentro_de_un_bloque(ruta):
    # contract: AC-01.post1
    texto = _lee(ruta)
    [parrafo] = [p for p in texto.split("\n\n") if "Dentro de un bloque" in p]
    assert "/bloque" in parrafo and "la página" in parrafo
    if "/plan/" in ruta:
        assert "Propuesto" in parrafo


def test_hay_una_guia_y_esta_en_la_lista_de_ordenes():
    guia = _lee("doc/guides/bloques.md")
    for trozo in ("bloque.json", "specbox bloque pagina", "specbox bloque estado", "specbox bloque aprobado"):
        assert trozo in guia, trozo
    assert "/bloque" in _lee("docs/commands.md") and "specbox bloque" in _lee("packages/specbox-cli/README.md")
