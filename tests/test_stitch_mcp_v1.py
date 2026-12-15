"""UC-12919: el cliente de Stitch habla con la v1 del MCP aunque /mcp pase a la v2.

Google prepara el paso de ``https://stitch.googleapis.com/mcp`` a la v2 (otras
herramientas: ``project_*``, ``canvas_*``, ``file_*``, ``conversation_*``). El
engine usa las herramientas de la v1, así que fija ``/mcp/v1``, que hoy sirve
las mismas 18 que ``/mcp``.
"""

from __future__ import annotations

import inspect

from server import stitch_client, stitch_schema

V1 = "https://stitch.googleapis.com/mcp/v1"


def test_client_points_to_mcp_v1() -> None:
    assert stitch_client.STITCH_MCP_URL == V1
    assert stitch_client.STITCH_BASE_URL == V1


def test_client_default_base_url_is_mcp_v1() -> None:
    default = inspect.signature(stitch_client.StitchClient.__init__).parameters["base_url"].default
    assert default == V1
    assert stitch_client.StitchClient(api_key="k").base_url == V1


def test_schema_snapshot_reads_mcp_v1() -> None:
    assert stitch_schema.STITCH_MCP_URL == V1
    assert inspect.signature(stitch_schema.fetch_tools).parameters["url"].default == V1
