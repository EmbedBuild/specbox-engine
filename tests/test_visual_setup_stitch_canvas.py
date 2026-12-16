"""UC-16801 (US-168): /visual-setup deja un proyecto Canvas de Stitch con el DESIGN.md del sistema.

- AC-01: el DESIGN.md que SpecBox genera de los tokens llega a Stitch byte a byte, a un proyecto Canvas.
- AC-02: sin la herramienta o sin sesión, el paso enseña la orden exacta y no crea nada.
- AC-03: con un proyecto antiguo, el paso enseña el enlace para actualizarlo en la web.

El script se lanza con la herramienta de Stitch simulada (tests/design-review/fixtures/stitch-falso.mjs):
nunca con la de verdad. Sus ramas se prueban en tests/design-review/stitch.test.mjs.

UC-16807 AC-03: la guía `doc/runbooks/stitch-canvas.md` cuenta el proyecto nuevo y la migración, y sus
órdenes existen.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from fastmcp import FastMCP

from server.design_md.generator import GeneratorInputs, generate_design_md
from server.design_md.system_view import build_material3_from_system
from server.design_md.writer import serialize
from server.design_system import parse_system_tokens
from server.tools.stitch_v2 import register_stitch_v2_tools
from tests._skill_text import skill_text

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / ".claude" / "skills" / "design-review" / "scripts" / "stitch.mjs"
FALSO = ROOT / "tests" / "design-review" / "fixtures" / "stitch-falso.mjs"
TINTA = ROOT / "tests" / "fixtures" / "design_system" / "tinta.design-system.tokens.json"
BRAND_KIT = "- primary: #112233\n- background: #FFFFFF\n- text_primary: #000000\n- font_family: Inter\n"
ORDEN = (
    "node .claude/skills/design-review/scripts/stitch.mjs proyecto "
    '--design-md doc/design/DESIGN.md --title "{Nombre del Producto}"'
)


def _paso_30() -> str:
    skill = skill_text("visual-setup")
    return skill[skill.index("### 3.0 ") : skill.index("### 3.1 ")]


def _proyecto(tmp_path: Path, design_md: str) -> tuple[dict, dict, bytes]:
    """Lanza `stitch.mjs proyecto` como lo hace el paso 3.0: su resultado, el «Stitch» y lo guardado."""
    destino = tmp_path / "doc" / "design" / "DESIGN.md"
    destino.parent.mkdir(parents=True)
    destino.write_bytes(design_md.encode("utf-8"))
    stitch = tmp_path / "stitch"
    res = subprocess.run(
        ["node", str(SCRIPT), "proyecto", "--design-md", "doc/design/DESIGN.md", "--title", "Panadería Ñandú"],
        cwd=tmp_path,
        env={**os.environ, "SPECBOX_STITCH_BIN": str(FALSO), "STITCH_FALSO_DIR": str(stitch)},
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    assert res.returncode == 0, res.stderr
    salida = json.loads(res.stdout)
    pid = salida["proyecto"]["id"]
    estado = json.loads((stitch / "estado.json").read_text(encoding="utf-8"))
    return salida, estado["proyectos"][pid], (stitch / "ficheros" / pid / "DESIGN.md").read_bytes()


def test_ac01_el_design_md_de_los_tokens_llega_identico_a_un_proyecto_canvas(tmp_path):
    tokens = parse_system_tokens(TINTA.read_text(encoding="utf-8"), source="doc/design/design-system.tokens.json")
    doc = generate_design_md(GeneratorInputs(project_root=None, project_name="Panadería Ñandú", system_tokens=tokens))
    generado = serialize(doc, material3=build_material3_from_system(doc, tokens))

    salida, en_stitch, guardado = _proyecto(tmp_path, generado)

    assert guardado == generado.encode("utf-8")
    assert en_stitch["projectType"] == "DESIGN_V2"
    assert salida["design_md"]["identico"] is True
    config = json.loads((tmp_path / ".claude" / "settings.local.json").read_text(encoding="utf-8"))
    assert config["stitch"] == {"projectId": salida["proyecto"]["id"], "projectType": "canvas"}


@pytest.mark.asyncio
async def test_sin_tokens_sigue_con_el_brand_kit_y_avisa(tmp_path):
    """sin tokens sigue con el brand kit y avisa"""
    mcp = FastMCP("test-uc16801")
    estado = tmp_path / "state"
    estado.mkdir()
    register_stitch_v2_tools(mcp, estado)
    tool = await mcp._get_tool("generate_design_md_tool")
    res = await tool.fn(AsyncMock(), project="panaderia", brand_kit_content=BRAND_KIT)

    assert res["notice"]["code"] == "SYSTEM_TOKENS_MISSING"
    assert res["design_source"] == {"kind": "brand_kit"}
    _, en_stitch, guardado = _proyecto(tmp_path, res["design_md_content"])
    assert guardado == res["design_md_content"].encode("utf-8")
    assert b"#112233" in guardado
    assert en_stitch["projectType"] == "DESIGN_V2"
    paso = _paso_30()
    assert "Brand Kit" in paso and "notice.message" in paso


def test_ac01_el_paso_canvas_va_delante_y_lanza_el_script():
    skill = skill_text("visual-setup")
    paso_3 = skill[skill.index("## Paso 3: Configurar Google Stitch") :]
    assert paso_3.index("### 3.0 Proyecto Canvas") < paso_3.index("### 3.1 ")
    paso = _paso_30()
    assert ORDEN in paso
    assert paso.index("3.7") < paso.index(ORDEN), "el DESIGN.md se genera antes de lanzar el script"
    assert "no hace falta" in paso.lower() and "clave de API" in paso
    assert '`stitch.projectType: "canvas"`' in paso


def test_ac02_la_salida_2_no_crea_nada_y_ensena_la_orden():
    fila = next(linea for linea in map(str.strip, _paso_30().splitlines()) if linea.startswith("| 2 |"))
    assert "No se ha creado nada" in fila
    for pieza in (
        "`motivo`",
        "`orden`",
        "npm install -g @google/stitch@latest",
        "stitch login",
        "stitch enable canvas",
    ):
        assert pieza in fila, pieza


def test_ac03_la_salida_0_ensena_el_enlace_del_antiguo():
    fila = next(linea for linea in map(str.strip, _paso_30().splitlines()) if linea.startswith("| 0 |"))
    for pieza in ("`proyecto.url`", "`antiguo.url`", "web de Stitch", "`avisos`"):
        assert pieza in fila, pieza
    assert "stitch.legacyProjectId" in _paso_30()


# ── UC-16807 AC-03: la guía ──────────────────────────────────────────────

GUIA = (ROOT / "doc" / "runbooks" / "stitch-canvas.md").read_text(encoding="utf-8")
STITCH = ".claude/skills/design-review/scripts/stitch.mjs"
MIGRAR = ".claude/skills/design-review/scripts/stitch-migrar.mjs"


def _ordenes(texto: str) -> list[list[str]]:
    """Las órdenes de los bloques `bash`, en trozos; una orden partida con «\\» cuenta como una."""
    bloques = re.findall(r"^ *```bash\n(.*?)^ *```", texto, flags=re.M | re.S)
    lineas = "".join(bloques).replace("\\\n", " ").splitlines()
    return [shlex.split(linea) for linea in lineas if linea.strip()]


def _uso(script: str) -> list[list[str]]:
    """Las formas de uso que imprime el script sin argumentos, en trozos. Así no llega a llamar a Stitch."""
    res = subprocess.run(["node", str(ROOT / script)], capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert res.returncode == 1 and res.stderr.startswith("Uso: "), res.stderr
    return [re.findall(r"[^\s\[\]]+", linea.split(".mjs", 1)[1]) for linea in res.stderr.strip().splitlines()]


def _no_existe(orden: list[str]) -> str | None:
    """Por qué no existe una orden `node …` o `stitch …` de la guía, o None si existe."""
    if orden[0] != "node":
        herramienta = (ROOT / ".claude/skills/design-review/scripts/lib/stitch-cli.mjs").read_text(encoding="utf-8")
        return None if f"'{' '.join(orden)}'" in herramienta else "no es una orden de ORDENES"
    script, *args = orden[1:]
    if not (ROOT / script).is_file():
        return f"no está {script}"
    # El subcomando de stitch.mjs, o el modo de stitch-migrar.mjs, elige su línea de uso.
    modo = next((a for a in args if a in ("--comprobar", "--volver")), None) if script == MIGRAR else args[0]
    usos = [u for u in _uso(script) if (modo in u if modo else not {"--comprobar", "--volver"} & set(u))]
    if len(usos) != 1:
        return f"{modo} no es un modo de {script}"
    sobran = [a for a in args if a.startswith("--") and a.split("=")[0] not in usos[0]]
    return f"{script} {modo} no tiene {sobran}" if sobran else None


def _caso(numero: int) -> str:
    inicio = GUIA.index(f"\n## Caso {numero} · ")
    return GUIA[inicio : GUIA.index("\n## ", inicio + 1)]


def test_uc16807_ac03_cada_orden_de_la_guia_existe():
    ordenes = _ordenes(GUIA)
    fallos = {" ".join(o): motivo for o in ordenes if (motivo := _no_existe(o))}
    assert not fallos, fallos
    assert {o[1] for o in ordenes if o[0] == "node"} == {STITCH, MIGRAR}
    assert len([o for o in ordenes if o[0] == "stitch"]) == 2


def test_uc16807_ac03_la_comprobacion_de_ordenes_caza_las_que_no_existen():
    for mala in (
        "stitch entrar",
        "node .claude/skills/design-review/scripts/no-esta.mjs",
        f"node {STITCH} pintar --feature ventas",
        f"node {STITCH} proveedor --feature ventas --pantalla resumen",
        f"node {MIGRAR} --feature ventas --lienzo",
        f"node {MIGRAR} --volver --feature ventas --design-md doc/design/DESIGN.md",
    ):
        assert _no_existe(shlex.split(mala)), mala


def test_uc16807_ac03_los_dos_casos_van_paso_a_paso_y_dicen_que_debe_salir():
    esperadas = {
        1: ["proyecto", "proveedor", "encargo", "corregir"],
        2: ["--comprobar", "--feature", "--volver"],
    }
    for numero, modos in esperadas.items():
        caso = _caso(numero)
        pasos = re.split(r"^\d+\. ", caso, flags=re.M)[1:]
        assert re.findall(r"^(\d+)\. ", caso, flags=re.M) == [str(n) for n in range(1, len(pasos) + 1)]
        assert [o[2] for o in _ordenes(caso)] == modos
        for paso in pasos:
            assert "```bash" not in paso or ("**Debe salir**" in paso and "**Si " in paso), paso


def test_uc16807_ac03_la_guia_cita_lo_que_de_verdad_sale():
    codigo = "".join(p.read_text(encoding="utf-8") for p in sorted(SCRIPT.parent.rglob("stitch*.mjs")))
    codigo += (SCRIPT.parent / "lib" / "migracion.mjs").read_text(encoding="utf-8")
    for texto in ("Stitch no admite más encargos ahora", "sin terminar", "Sin subir", "migrada", "devuelta"):
        assert texto in codigo, texto
    for texto in ("Stitch no admite más encargos ahora", "`sin terminar`", "`Sin subir`", "· migrada`", "· devuelta`"):
        assert texto in GUIA, texto


def test_uc16807_ac03_la_guia_es_corta_y_sus_enlaces_existen():
    assert len(GUIA.splitlines()) <= 135  # 120 y el apartado de Loop (UC-16902)
    for titulo in ("Qué hace falta una vez", "Comentarios", "Loop", "Cupo agotado", "Sin sesión", "Un proyecto antiguo de Stitch"):
        assert f"\n## {titulo}\n" in GUIA, titulo
    for enlace in re.findall(r"\]\(([^)#]+)\)", GUIA):
        assert (ROOT / "doc" / "runbooks" / enlace).resolve().is_file(), enlace
