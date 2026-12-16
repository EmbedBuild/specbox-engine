"""UC-16802 (US-168): /plan encarga las pantallas de una feature al agente de Stitch.

- AC-01: una conversación por feature, brief y dirección por pantalla, vistas a 1440 y 390 en la carpeta
  de diseño y sin que el HTML pase por la conversación. Lo hace `stitch.mjs encargo`
  (tests/design-review/stitch.test.mjs); aquí se mira que /plan la usa y qué hace con cada salida.
- AC-02: el encargo no fija modelo.
- AC-03: un turno que se pasa de tiempo no se reenvía.
- AC-06: la puerta de diseños de /implement cuenta las vistas de Stitch.

UC-16805: en una feature migrada, las pantallas nuevas se encargan a Stitch y las migradas se corrigen.
"""

from tests._skill_text import skill_text

PLAN = skill_text("plan")
IMPLEMENT = skill_text("implement")


def _entre(texto: str, desde: str, hasta: str) -> str:
    inicio = texto.index(desde)
    return texto[inicio : texto.index(hasta, inicio)]


QUIEN = _entre(PLAN, "### Quién diseña esta feature", "### 6.0a")
PASO = _entre(PLAN, "### 6.0c Pantallas con el agente de Stitch", "### 6.0 Detectar Proyecto Stitch")
MEDIR = _entre(PLAN, "### 6.4b", "### 6.5")
PUERTA = _entre(IMPLEMENT, "### 0.5d Stitch Design Gate", "### 0.5d.1")


def test_el_proveedor_lo_decide_la_feature_antes_de_disenar():
    assert "stitch.mjs proveedor --feature {feature}" in QUIEN
    for fila in (
        '| `proveedor: "claude_design"` | 6.0b |',
        '| `proveedor: "stitch"`, `canvas: true` | 6.0c |',
        '| `proveedor: "stitch"`, `canvas: false` | 6.0a, la API antigua de Stitch |',
    ):
        assert fila in QUIEN
    assert "es una migración, no un ajuste" in QUIEN


def test_uc16805_en_una_feature_migrada_lo_nuevo_se_encarga_y_lo_migrado_se_corrige():
    assert "En una feature ya migrada a Stitch, las pantallas nuevas van por 6.0c" in QUIEN
    assert "esas se corrigen con `stitch.mjs corregir`" in QUIEN


def test_ac01_cada_pantalla_con_brief_y_direccion_en_una_conversacion():
    assert "Una conversación por feature" in PASO
    assert "stitch.mjs encargo --feature {feature}" in PASO
    assert "Sin los dos no hay encargo" in PASO
    for clave in ('"brief"', '"direccion"', "`{pantalla}.html` y `{pantalla}-390.html`"):
        assert clave in PASO


def test_ac01_el_html_no_pasa_por_la_conversacion():
    assert "**no se lee ni se pega en esta conversación**" in PASO
    for tool in ("stitch_fetch_screen_code", "stitch_generate_screen", "stitch_edit_screen"):
        assert tool not in PASO


def test_ac02_el_encargo_no_fija_modelo():
    assert "el encargo nunca fija uno" in PASO
    assert "modelId" not in PASO and "GEMINI" not in PASO


def test_ac03_no_reenvia_y_dice_que_hacer_con_cada_salida():
    assert "no lo reenvía: espera y recoge" in PASO
    for salida in ("| 0 |", "| 1 |", "| 2 |", "| 3 |"):
        assert salida in PASO
    assert "stitch_designs: PENDING" in PASO


def test_se_mide_la_vista_y_se_corrige_una_vez_en_la_misma_conversacion():
    canvas = _entre(MEDIR, "**En un proyecto Canvas**", "Con la API antigua de Stitch")
    assert "--sources" in canvas and "`dato-sin-fuente`" in canvas and "`sistema`" in canvas
    assert "**Una sola corrección**" in canvas and "stitch.mjs corregir" in canvas
    assert "no hay segunda ronda" in canvas


def test_el_plan_anota_el_proyecto_y_los_marcos():
    fuente = _entre(PLAN, "## Fuente de diseño", "## Fases de Implementación")
    assert "Proyecto Canvas de Stitch" in fuente
    assert "| Pantalla | Fichero en Stitch | Marco 1440 | Marco 390 | Brief |" in fuente


def test_ac06_la_puerta_cuenta_las_vistas_de_stitch():
    assert "Proyecto Canvas de Stitch" in PUERTA
    assert "cuentan igual que las del lienzo de Claude" in PUERTA


def test_el_sistema_de_un_canvas_no_se_sube_por_la_api_antigua():
    assert "En un proyecto Canvas" in _entre(PLAN, "### 5.5.2", "## Paso 6:")
