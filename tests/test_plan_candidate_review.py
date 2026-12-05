"""UC-9004 (US-90): /plan mide cada candidato de Stitch o Claude Design antes de guardarlo.

- AC-01: tras generar cada pantalla, /plan obtiene su captura y la mide. Desde UC-14903 (6.53.0) sin
  revisor aislado: el veredicto lo calcula verdict.mjs --solo-medidas con la lista y la medición.
- AC-02: con un hallazgo alto («Block»), una sola edición con los hallazgos concretos; se conserva la
  versión con menos hallazgos y la medición queda junto al diseño.
- AC-03: en autopilot el veredicto avisa sin detener el plan y queda anotado en el plan.
"""

from pathlib import Path

ENGINE_ROOT = Path(__file__).parent.parent
PLAN = (ENGINE_ROOT / ".claude" / "skills" / "plan" / "SKILL.md").read_text(encoding="utf-8")
RUBRIC = ENGINE_ROOT / ".claude" / "skills" / "design-review" / "reference" / "rubric.md"


def _seccion(titulo: str, siguiente: str) -> str:
    inicio = PLAN.index(titulo)
    return PLAN[inicio : PLAN.index(siguiente, inicio)]


CRITICA = _seccion("### 6.4b Medir el candidato", "### 6.5 Registrar prompts usados")


def test_la_critica_va_despues_de_guardar_el_html_y_antes_de_registrar_prompts():
    assert PLAN.index("### 6.4 Obtener y guardar HTML") < PLAN.index("### 6.4b") < PLAN.index("### 6.5")


def test_ac01_captura_y_medicion_sin_revisor():
    assert "stitch_fetch_screen_image" in CRITICA
    assert "{screen_name}.png" in CRITICA
    assert "verify" in CRITICA and "--solo-medidas" in CRITICA
    assert RUBRIC.is_file(), "la rúbrica de /design-review tiene que existir"
    # UC-14903: no se lanza ningún revisor.
    assert "reviewer-brief.md" not in CRITICA and "herramienta Agent" not in CRITICA


def test_uc13302_ac06_la_medicion_usa_la_lista_y_el_veredicto_calculado():
    assert "checklist.mjs" in CRITICA and "scripts/verdict.mjs" in CRITICA
    assert "prompt=<los hallazgos, uno" in CRITICA
    assert "línea del veredicto medido" in CRITICA


def test_ac02_una_sola_edicion_mejor_version_y_medicion_junto_al_diseno():
    assert "**una sola**" in CRITICA
    assert "stitch_edit_screen" in CRITICA
    assert "versión con menos hallazgos" in CRITICA
    assert "{screen_name}.review.md" in CRITICA
    assert "sin pedir datos que el brief no da" in CRITICA


def test_ac03_autopilot_avisa_sin_detener_y_se_anota_en_el_plan():
    assert "avisa y no detiene el plan" in CRITICA
    assert "Revisión de candidatos" in CRITICA
    resumen = PLAN[PLAN.index("## Output Final") :]
    assert "### Revisión de candidatos (6.4b)" in resumen


def test_sin_brief_no_hay_prompt_y_el_lote_tambien_se_critica():
    assert "Sin brief no se construye el prompt" in PLAN
    assert "/design-review brief <pantalla>" in PLAN
    assert "pasa por la medición de 6.4b" in PLAN


def test_claude_design_se_critica_sobre_la_copia_congelada():
    # UC-9201 (US-92): el lienzo no se abre ni se captura; se mide su copia congelada.
    assert "todo artboard de un lienzo de Claude Design" in CRITICA
    assert "copia congelada" in CRITICA
