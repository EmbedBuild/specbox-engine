"""UC-14201 (US-142): /visual-setup elige el proveedor visual sin claude.ai/design.

claude.ai/design cierra el 14 de diciembre de 2026. El Paso 2.9 de /visual-setup llamaba a una de
las cinco tools que hablaban con ese sitio para decidir qué proveedor recomendar; desde ahora lo
decide leyendo el proyecto (sus tokens del sistema), y avisa a quien tenga configurado un proyecto
de claude.ai/design.

- AC-01: recomienda Claude Design con tokens del sistema y Stitch sin ellos, y el procedimiento no
  llama a ninguna de las cinco tools.
- AC-02: con veg.claude_design.projectId o syncRepo, avisa con el enlace a la guía de Anthropic y
  solo borra esas claves si la persona dice que sí; ningún otro paso las lee.
- AC-03: la plantilla deja en veg.claude_design solo la dirección del sistema publicado.

Cada prueba cita las condiciones del contrato que comprueba
(.quality/evidence/UC-14201/acceptance/contract.json).
"""

import json
import re
from pathlib import Path

ENGINE_ROOT = Path(__file__).parent.parent
SKILL = (ENGINE_ROOT / ".claude" / "skills" / "visual-setup" / "SKILL.md").read_text(encoding="utf-8")
TEMPLATE = json.loads((ENGINE_ROOT / "templates" / "settings.json.template").read_text(encoding="utf-8"))

PASO_29 = SKILL[SKILL.index("## Paso 2.9") : SKILL.index("## Paso 3: Configurar Google Stitch")]
LEER = PASO_29[PASO_29.index("### 2.9.1") : PASO_29.index("### 2.9.2")]
RECOMENDAR = PASO_29[PASO_29.index("### 2.9.2") : PASO_29.index("### 2.9.3")]

RETIRED = (
    "claude_design_list_projects",
    "claude_design_get_project",
    "claude_design_create_project",
    "claude_design_sync_design_system",
    "claude_design_status",
)
GUIA = "https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude"
RUTAS_DE_TOKENS = (
    "doc/design/",
    "src/styles/tokens/",
    "apps/web/src/styles/tokens/",
    "web/src/styles/tokens/",
    "packages/tokens/dist/",
)


def _lineas(texto: str, buscado: str) -> list[str]:
    return [f"línea {n}: {linea.strip()}" for n, linea in enumerate(texto.splitlines(), 1) if buscado in linea]


def _aviso() -> str:
    """El aviso de claude.ai/design: el bloque del Paso 2.9.1 que empieza en «Aviso»."""
    inicio = LEER.index("**Aviso de claude.ai/design")
    return LEER[inicio:]


# contract: AC-01.pre1, AC-01.post3
def test_ac01_la_skill_no_nombra_ninguna_tool_retirada():
    hallazgos = []
    for nombre in (*RETIRED, "DesignSync", "gate_ready", "login_active"):
        hallazgos += [f"{nombre} → {linea}" for linea in _lineas(SKILL, nombre)]
    assert not hallazgos, "La skill sigue nombrando la vía de claude.ai/design:\n" + "\n".join(hallazgos)


# contract: AC-01.pre1, AC-01.post1
def test_ac01_lee_los_tokens_del_proyecto():
    assert "design-system.tokens.json" in LEER
    for ruta in RUTAS_DE_TOKENS:
        assert ruta in LEER, f"falta la ruta {ruta} en 2.9.1"
    assert "la raíz" in LEER
    assert "orquestador" in LEER and "../.." in LEER, "en un satélite, los tokens se buscan en el orquestador"


# contract: AC-01.pre1, AC-01.post2
def test_ac01_recomienda_por_los_tokens():
    con = [linea for linea in RECOMENDAR.splitlines() if re.search(r"\bCon tokens del sistema\b", linea)]
    sin = [linea for linea in RECOMENDAR.splitlines() if re.search(r"\bSin tokens del sistema\b", linea)]
    assert con and "Claude Design" in con[0], "con tokens se recomienda Claude Design"
    assert sin and "Stitch" in sin[0], "sin tokens se recomienda Stitch"


# contract: AC-02.pre1, AC-02.post1
def test_ac02_avisa_con_el_enlace_y_la_fecha():
    aviso = _aviso()
    for pieza in ("veg.claude_design.projectId", "veg.claude_design.syncRepo", GUIA, "14 de diciembre de 2026"):
        assert pieza in aviso, pieza


# contract: AC-02.pre1, AC-02.post2
def test_ac02_las_claves_quedan_hasta_que_la_persona_dice_que_si():
    aviso = _aviso()
    assert "Solo se borran si la persona dice que sí" in aviso
    # Fuera del aviso ningún paso lee esas claves.
    fuera = SKILL.replace(aviso, "")
    hallazgos = _lineas(fuera, "projectId`") + _lineas(fuera, "syncRepo")
    hallazgos = [h for h in hallazgos if "claude_design" in h or "syncRepo" in h]
    assert not hallazgos, "Otro paso lee las claves de claude.ai/design:\n" + "\n".join(hallazgos)


# contract: AC-03.pre1, AC-03.post1
def test_ac03_la_plantilla_solo_guarda_la_direccion_del_sistema():
    claves = {k for k in TEMPLATE["veg"]["claude_design"] if not k.startswith("_")}
    assert claves == {"designSystem"}


# contract: AC-03.pre1, AC-03.post2, AC-03.post3
def test_ac03_la_plantilla_no_trae_la_via_de_claude_ai_design():
    veg = json.dumps(TEMPLATE["veg"], ensure_ascii=False)
    for pieza in ("projectId", "syncRepo", "DesignSync", "claude.ai/design", "_anchor_rule"):
        assert pieza not in json.dumps(TEMPLATE["veg"]["claude_design"], ensure_ascii=False), pieza
    assert "DesignSync" not in veg
    assert TEMPLATE["veg"]["providers"] == ["stitch"]
