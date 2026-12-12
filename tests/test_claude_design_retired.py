"""US-142: las cinco tools de claude.ai/design se retiraron y no vuelven.

claude.ai/design cierra el 14 de diciembre de 2026. Lo que hacía ese sitio sigue dentro de Claude
(el lienzo y el sistema de diseño publicado como Artifact), pero la vía con la que el MCP hablaba
con él desaparece con el sitio.

- UC-14202 AC-01: la lista de tools del MCP no incluye ninguna de las cinco, y los módulos que solo
  existían para ellas ya no están.
- UC-14202 AC-02: ni la plantilla de permisos ni el inventario de la superficie remota las nombran.
- UC-14203 AC-01: ni «DesignSync» ni las cinco aparecen en la documentación vigente del engine.
- UC-14203 AC-02 y AC-03: el documento de decisión y la guía cuentan Claude Design como el lienzo
  dentro de Claude y el paso desde claude.ai/design.

Cada prueba cita las condiciones del contrato que comprueba
(.quality/evidence/UC-14202/acceptance/contract.json y .quality/evidence/UC-14203/...).
"""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path

ENGINE = Path(__file__).resolve().parent.parent

#: Las cinco tools que delegaban en claude.ai/design (US-29), retiradas en US-142.
RETIRED = (
    "claude_design_list_projects",
    "claude_design_get_project",
    "claude_design_create_project",
    "claude_design_sync_design_system",
    "claude_design_status",
)

#: Los módulos que solo existían para ellas.
RETIRED_MODULES = (
    "server/tools/claude_design.py",
    "server/veg/claude_design_sync.py",
    "server/veg/design_system_gate.py",
    "server/veg/visual_provider.py",
)


def _registered_tools() -> set[str]:
    from server.server import mcp

    return {t.name for t in asyncio.run(mcp.list_tools())}


# contract: UC-14202 AC-01.pre1, AC-01.post1
def test_uc14202_ac01_the_mcp_lists_none_of_the_five():
    tools = _registered_tools()
    assert tools, "el servidor no registró ninguna tool"
    assert not set(RETIRED) & tools, sorted(set(RETIRED) & tools)


# contract: UC-14202 AC-01.pre1, AC-01.post2
def test_uc14202_ac01_the_modules_only_they_used_are_gone():
    present = [m for m in RETIRED_MODULES if (ENGINE / m).exists()]
    assert not present, present


# contract: UC-14202 AC-02.pre1, AC-02.post1
def test_uc14202_ac02_the_permission_template_names_none():
    settings = json.loads((ENGINE / "templates" / "settings.json.template").read_text(encoding="utf-8"))
    rules = [*settings["permissions"].get("allow", []), *settings["permissions"].get("ask", [])]
    found = [r for r in rules if any(name in r for name in RETIRED)]
    assert not found, found


# contract: UC-14202 AC-02.pre1, AC-02.post2
def test_uc14202_ac02_the_remote_surface_inventory_names_none():
    from server.coordination.client_paths import CLIENT_PATH_TOOLS
    from tests.test_remote_surface_inventory import APPROVED_PATHS

    found = sorted(set(RETIRED) & (set(CLIENT_PATH_TOOLS) | set(APPROVED_PATHS)))
    assert not found, found


# ── UC-14203: la documentación vigente ya no cuenta la vía retirada ──────────────────────────────

#: Lo que se lee hoy para usar el engine. El historial queda fuera: CHANGELOG.md, ENGINE_VERSION.yaml,
#: doc/research, doc/prd, doc/plans, doc/discovery, .quality, tests y las secciones «Lo nuevo en vX» y
#: «What's new in vX» del README.
VIGENTE = (
    ".claude/skills", ".claude/hooks", ".claude/rules", "templates", "agents", "rules", "docs", "doc/decisions",
    "doc/runbooks", "doc/guides", "doc/security", "doc/specs", "doc/templates", "server",
    "CLAUDE.md", "README.md",
)

BUSCADO = re.compile("DesignSync|" + "|".join(RETIRED))

#: Encabezado de una sección de historial del README.
HISTORIAL_README = re.compile(r"^#{1,2} (Lo nuevo en|What's new in) v\d")
ENCABEZADO = re.compile(r"^#{1,2} ")

GUIA_ANTHROPIC = "https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude"


def coincidencias(raiz: Path, entradas=VIGENTE) -> list[str]:
    """Cada línea vigente que nombra DesignSync o una de las cinco, como «fichero:línea: texto»."""
    hits = []
    for entrada in entradas:
        ruta = raiz / entrada
        if ruta.is_file():
            ficheros = [ruta]
        elif ruta.is_dir():
            ficheros = sorted(p for p in ruta.rglob("*") if p.is_file())
        else:
            continue
        for fichero in ficheros:
            if {"node_modules", "__pycache__"} & set(fichero.parts):
                continue
            try:
                texto = fichero.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            readme = fichero == raiz / "README.md"
            historial = False
            for numero, linea in enumerate(texto.splitlines(), 1):
                if readme and ENCABEZADO.match(linea):
                    historial = HISTORIAL_README.match(linea) is not None
                if historial:
                    continue
                if BUSCADO.search(linea):
                    hits.append(f"{fichero.relative_to(raiz)}:{numero}: {linea.strip()[:160]}")
    return hits


# contract: UC-14203 AC-01.pre1, AC-01.post1
def test_uc14203_ac01_la_documentacion_vigente_no_nombra_la_via_retirada():
    hits = coincidencias(ENGINE)
    assert not hits, "\n" + "\n".join(hits)


# contract: UC-14203 AC-01.pre1, AC-01.post2
def test_uc14203_ac01_la_busqueda_caza_lo_que_debe(tmp_path):
    (tmp_path / "doc" / "runbooks").mkdir(parents=True)
    (tmp_path / "doc" / "runbooks" / "guia.md").write_text("Usa `claude_design_status`.\n", encoding="utf-8")
    (tmp_path / "doc" / "research").mkdir(parents=True)
    (tmp_path / "doc" / "research" / "viejo.md").write_text("DesignSync\n", encoding="utf-8")
    (tmp_path / "README.md").write_text(
        "# Engine\n\n## Lo nuevo en v6.12\n\n- vía `DesignSync`\n\n## Quick Start\n\n- DesignSync\n",
        encoding="utf-8",
    )
    assert coincidencias(tmp_path) == [
        "doc/runbooks/guia.md:1: Usa `claude_design_status`.",
        "README.md:9: - DesignSync",
    ]


def _decision() -> str:
    return (ENGINE / "doc" / "decisions" / "veg_visual_provider.md").read_text(encoding="utf-8")


# contract: UC-14203 AC-02.pre1, AC-02.post1
def test_uc14203_ac02_claude_design_es_el_lienzo_con_el_sistema_publicado():
    texto = _decision()
    assert "US-142" in texto and "2026-12" in texto
    assert "lienzo dentro de Claude" in texto
    assert "publicado como Artifact" in texto and "Design System" in texto


# contract: UC-14203 AC-02.pre1, AC-02.post2
def test_uc14203_ac02_recomendado_con_tokens_stitch_candidatos_y_por_defecto():
    texto = _decision()
    assert re.search(r"recomendado cuando el proyecto tiene sus tokens", texto)
    assert re.search(r"Stitch genera candidatos para explorar", texto)
    assert re.search(r"[Ss]in `veg\.providers`[^.\n]*Stitch", texto)


def _seccion_si_venias() -> str:
    texto = (ENGINE / "doc" / "runbooks" / "claude-design-veg.md").read_text(encoding="utf-8")
    inicio = texto.index("## Si venías de claude.ai/design")
    fin = texto.find("\n## ", inicio + 1)
    return texto[inicio: fin if fin != -1 else len(texto)]


# contract: UC-14203 AC-03.pre1, AC-03.post1
def test_uc14203_ac03_el_paso_desde_claude_ai_design_tiene_5_pasos_o_menos():
    pasos = re.findall(r"^\d+\. ", _seccion_si_venias(), flags=re.M)
    assert 1 <= len(pasos) <= 5, pasos


# contract: UC-14203 AC-03.pre1, AC-03.post2
def test_uc14203_ac03_enlaza_la_guia_de_anthropic_y_da_la_fecha():
    seccion = _seccion_si_venias()
    assert GUIA_ANTHROPIC in seccion
    assert "14 de diciembre de 2026" in seccion
