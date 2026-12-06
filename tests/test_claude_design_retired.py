"""US-142: las cinco tools de claude.ai/design se retiraron y no vuelven.

claude.ai/design cierra el 14 de diciembre de 2026. Lo que hacía ese sitio sigue dentro de Claude
(el lienzo y el sistema de diseño publicado como Artifact), pero la vía con la que el MCP hablaba
con él desaparece con el sitio.

- UC-14202 AC-01: la lista de tools del MCP no incluye ninguna de las cinco, y los módulos que solo
  existían para ellas ya no están.
- UC-14202 AC-02: ni la plantilla de permisos ni el inventario de la superficie remota las nombran.

Cada prueba cita las condiciones del contrato que comprueba
(.quality/evidence/UC-14202/acceptance/contract.json).
"""

from __future__ import annotations

import asyncio
import json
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
