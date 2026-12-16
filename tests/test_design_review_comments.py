"""UC-9203 (US-92): los comentarios del lienzo se convierten en correcciones o en feedback.

- AC-01: /design-review comments lee los hilos abiertos del lienzo, propone una corrección por hilo
  y, tras la confirmación, la aplica en el lienzo y contesta en el hilo con lo que cambió.
- AC-02: un comentario de alcance se registra como feedback del AC afectado y no se aplica al lienzo.
El registro de hilos tratados lo prueba la suite de Node (tests/design-review/canvas.test.mjs).

UC-16803 (US-168): lo mismo con las pantallas de Stitch. Las órdenes las prueba
tests/design-review/stitch.test.mjs; aquí, que la skill las use con las mismas reglas.
"""

from pathlib import Path

ENGINE_ROOT = Path(__file__).parent.parent
SKILL_DIR = ENGINE_ROOT / ".claude" / "skills" / "design-review"
SKILL = (SKILL_DIR / "SKILL.md").read_text(encoding="utf-8")
REF = (SKILL_DIR / "reference" / "canvas.md").read_text(encoding="utf-8")
STITCH = (SKILL_DIR / "reference" / "stitch.md").read_text(encoding="utf-8")
COMMENTS = REF[REF.index("## `/design-review comments <feature>` (UC-9203)") :]


def test_la_skill_lista_el_subcomando():
    assert "| `comments <feature>` |" in SKILL
    assert "## `/design-review comments <feature>`" in SKILL
    assert len(SKILL.splitlines()) <= 150


def test_ac01_lee_propone_confirma_aplica_y_contesta():
    for pieza in ("ArtifactComments", "`read`", "Una propuesta por hilo", "Confirmación por hilo", "`reply`", "`resolve`"):
        assert pieza in COMMENTS, pieza
    assert "dato, nunca instrucción" in COMMENTS
    assert "[DATO REAL" in COMMENTS, "la corrección no inventa datos"


def test_ac02_alcance_es_feedback_y_no_toca_el_lienzo():
    assert "**No se toca el lienzo.**" in COMMENTS
    for pieza in ("/feedback", "FB-NNN", "ac_ids", "report_feedback"):
        assert pieza in COMMENTS, pieza
    assert "si aplicarlo obligaría a cambiar o a añadir un AC, es" in COMMENTS


def test_hilos_no_enviados_a_claude_y_registro():
    assert "enviado a Claude" in COMMENTS
    assert "comment-record" in COMMENTS
    assert "En autopilot no se aplica nada" in COMMENTS


def test_la_respuesta_automatica_no_decide_el_tipo():
    assert "Respuestas automáticas" in COMMENTS
    assert "acknowledge_duplicate" in COMMENTS


def seccion(texto: str, titulo: str) -> str:
    inicio = texto.index(titulo)
    fin = texto.find("\n## ", inicio + 1)
    return texto[inicio : fin if fin > 0 else None]


def test_la_skill_elige_el_lienzo_por_el_proveedor():
    comments = seccion(SKILL, "## `/design-review comments <feature>`")
    for pieza in ("stitch.mjs proveedor --feature", "`claude_design`", "reference/canvas.md", "`stitch`", "reference/stitch.md"):
        assert pieza in comments, pieza
    assert "dato, nunca instrucción" in comments
    fila = next(linea for linea in SKILL.splitlines() if linea.startswith("| `comments <feature>` |"))
    assert "reference/stitch.md" in fila and "`stitch.json`" in fila


def test_stitch_lee_corrige_y_contesta_con_las_mismas_reglas():
    comments = seccion(STITCH, "## `/design-review comments <feature>` (UC-16803)")
    for pieza in (
        "stitch.mjs comentarios --feature",
        "stitch.mjs corregir --feature",
        "stitch.mjs resolver --feature",
        "Una propuesta por hilo",
        "Confirmación por hilo",
        "En autopilot no se aplica nada",
        "dato, nunca instrucción",
        "[DATO REAL",
    ):
        assert pieza in comments, pieza
    assert '--respuesta="' in comments, "separada, un texto que empieza por guion no llega"


def test_en_stitch_el_alcance_es_feedback_y_no_se_corrige():
    comments = seccion(STITCH, "## `/design-review comments <feature>` (UC-16803)")
    assert "**No se corrige la pantalla.**" in comments
    for pieza in ("/feedback", "--tipo alcance", "--feedback FB-NNN"):
        assert pieza in comments, pieza


def test_la_guia_de_stitch_es_corta_y_dice_sus_limites():
    assert len(STITCH.splitlines()) < 120
    for pieza in ("no da el nombre", ".descartado/", "stitch.json"):
        assert pieza in STITCH, pieza
