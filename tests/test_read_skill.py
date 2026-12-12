"""read_skill trae también las referencias de la skill (US-158 · UC-15808, hallazgo K-15).

Diez skills tienen el detalle en ``reference/``: el núcleo dice «lee la referencia al llegar al paso». Por el MCP
alojado, read_skill devolvía los ficheros de la carpeta de la skill sin entrar en subcarpetas y cortados a 2.000
caracteres sin marca. Ahora la respuesta lista las referencias, ``file`` devuelve una entera y una vista previa
cortada dice su tamaño y cómo pedirla.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastmcp import FastMCP

from server.tools.skills import register_skill_tools

ENGINE = Path(__file__).resolve().parent.parent
LARGO = "## Paso\n" + "línea de la referencia con acentos y ñ\n" * 120  # más de 2.000 caracteres
CORTO = "# Lista\n- uno\n- dos\n"


async def _read_skill(engine: Path):
    mcp = FastMCP("read-skill")
    register_skill_tools(mcp, engine)
    return {tool.name: tool.fn for tool in await mcp.list_tools()}["read_skill"]


@pytest.fixture
def engine(tmp_path) -> Path:
    skill = tmp_path / ".claude" / "skills" / "demo"
    for rel, text in {
        "SKILL.md": "---\nname: demo\n---\nNúcleo: lee reference/fases.md al llegar al paso.",
        "reference/fases.md": LARGO,
        "reference/checklist.md": CORTO,
        "scripts/ayuda.mjs": "export const x = 1;\n",
        "notas.md": CORTO,
        "__pycache__/x.md": "fuera",
        ".oculto/y.md": "fuera",
    }.items():
        path = skill / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    return tmp_path


async def test_lista_las_referencias_y_entra_en_las_subcarpetas(engine):
    """AC-01: la respuesta incluye la lista de los ficheros de referencia."""
    out = (await _read_skill(engine))(skill_name="demo")
    assert out["reference_files"] == ["reference/checklist.md", "reference/fases.md"]
    assert set(out["supporting_files"]) == {"notas.md", "reference/checklist.md", "reference/fases.md"}
    assert out["content"].startswith("---\nname: demo")


async def test_pedir_una_referencia_por_su_nombre_la_devuelve_entera(engine):
    """AC-01: al pedir un fichero por su nombre, devuelve ese fichero entero."""
    read_skill = await _read_skill(engine)
    out = read_skill(skill_name="demo", file="reference/fases.md")
    assert out["content"] == LARGO
    assert out["size"] == len(LARGO) and out["file"] == "reference/fases.md"
    assert read_skill(skill_name="demo", file="scripts/ayuda.mjs")["content"] == "export const x = 1;\n"


async def test_un_fichero_que_no_existe_dice_cuales_hay(engine):
    out = (await _read_skill(engine))(skill_name="demo", file="reference/no-existe.md")
    assert "error" in out
    assert "reference/fases.md" in out["available"]
    assert not any(f.startswith(("__pycache__/", ".oculto/")) for f in out["available"])


async def test_una_vista_previa_cortada_dice_su_tamano_y_como_pedirla(engine):
    """AC-02: el corte queda marcado al final con el tamaño completo y cómo pedirlo entero."""
    preview = (await _read_skill(engine))(skill_name="demo")["supporting_files"]["reference/fases.md"]
    assert preview.startswith(LARGO[:2000])
    assert preview.endswith(f'[… cortado: {len(LARGO)} caracteres; pide file="reference/fases.md"]')


async def test_una_vista_previa_corta_llega_entera_y_sin_marca(engine):
    preview = (await _read_skill(engine))(skill_name="demo")["supporting_files"]["reference/checklist.md"]
    assert preview == CORTO


async def test_implement_del_engine_trae_sus_referencias():
    """AC-01 sobre la skill real: /implement tiene el detalle de cada paso en reference/."""
    read_skill = await _read_skill(ENGINE)
    out = read_skill(skill_name="implement")
    assert "reference/fases.md" in out["reference_files"]
    disco = (ENGINE / ".claude" / "skills" / "implement" / "reference" / "fases.md").read_text(encoding="utf-8")
    assert read_skill(skill_name="implement", file="reference/fases.md")["content"] == disco
    assert len(disco) > 2000
    assert out["supporting_files"]["reference/fases.md"].endswith(
        f'[… cortado: {len(disco)} caracteres; pide file="reference/fases.md"]'
    )
