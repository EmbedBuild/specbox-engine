"""US-84 · UC-8406, UC-12904 — a screen's HTML and screenshot come from download_file.

Stitch has no ``fetch_screen_code`` nor ``fetch_screen_image`` tool (rpc
-32602 «Tools Call name is not found»); ``get_screen`` returns each file's
resource name (``htmlCode.name``, ``screenshot.name``) and its ``downloadUrl``.
Since 2026-12 those URLs answer 401 without credentials, so the client asks
``download_file`` for the file by its name (UC-12904).
"""

from __future__ import annotations

import base64
import json
from pathlib import Path
from unittest.mock import AsyncMock

import httpx
import pytest
import respx
from fastmcp import FastMCP

import server.tools.stitch as stitch_v1
from server.stitch_client import STITCH_MCP_URL, StitchClient, StitchClientError

HTML_URL = "https://contribution.usercontent.google.com/download?c=abc"
PNG_URL = "https://lh3.googleusercontent.com/aida/xyz"
PNG = b"\x89PNG\r\n\x1a\nfake"
SCREEN = {
    "name": "projects/123/screens/abc",
    "title": "Cita confirmada",
    "htmlCode": {"downloadUrl": HTML_URL, "mimeType": "text/html"},
    "screenshot": {"downloadUrl": PNG_URL},
}


def _rpc(payload) -> httpx.Response:
    return httpx.Response(
        200, json={"jsonrpc": "2.0", "id": "x", "result": {"content": [{"type": "text", "text": json.dumps(payload)}]}}
    )


@pytest.fixture
def client():
    return StitchClient(api_key="test-api-key-12345678")


class TestClient:
    @respx.mock
    async def test_screen_without_html(self, client):
        respx.post(STITCH_MCP_URL).mock(return_value=_rpc({"name": "projects/123/screens/abc", "screenshot": {}}))
        with pytest.raises(StitchClientError, match="no htmlCode.name"):
            await client.fetch_screen_code("123", "abc")
        await client.close()

    @respx.mock
    async def test_screen_without_screenshot(self, client):
        respx.post(STITCH_MCP_URL).mock(return_value=_rpc({"name": "projects/123/screens/abc", "screenshot": {}}))
        with pytest.raises(StitchClientError, match="no screenshot.name"):
            await client.fetch_screen_image("123", "abc")
        await client.close()


HTML_FILE = "projects/123/files/h1"
PNG_FILE = "projects/123/files/p1"
SCREEN_WITH_FILES = {
    **SCREEN,
    "htmlCode": {"name": HTML_FILE, "downloadUrl": HTML_URL, "mimeType": "text/html"},
    "screenshot": {"name": PNG_FILE, "downloadUrl": PNG_URL, "mimeType": "image/png"},
}


def _stitch_since_december(files: dict):
    """Stitch as of 2026-12: get_screen gives each file's name and download_file serves it.

    The download URLs answer 401 without credentials (and a JSON wrapper with them),
    so the client has to ask download_file for the file by its name.
    """

    def _answer(request: httpx.Request) -> httpx.Response:
        params = json.loads(request.content)["params"]
        if params["name"] == "get_screen":
            return _rpc(SCREEN_WITH_FILES)
        if params["name"] == "download_file":
            return _rpc(files[params["arguments"]["name"]])
        return httpx.Response(500)

    api = respx.post(STITCH_MCP_URL).mock(side_effect=_answer)
    respx.get(HTML_URL).mock(return_value=httpx.Response(401, text="unauthenticated"))
    respx.get(PNG_URL).mock(return_value=httpx.Response(401, text="unauthenticated"))
    return api


class TestDownloadFile:
    """Fix: the download URLs of get_screen answer 401 since 2026-12; download_file serves the file."""

    @respx.mock
    async def test_code_comes_from_download_file(self, client):
        api = _stitch_since_december({HTML_FILE: {"html": "<!DOCTYPE html><html>hola</html>"}})
        res = await client.fetch_screen_code("123", "abc")
        assert res["html"] == "<!DOCTYPE html><html>hola</html>"
        calls = [json.loads(c.request.content)["params"] for c in api.calls]
        assert [c["name"] for c in calls] == ["get_screen", "download_file"]
        assert calls[1]["arguments"] == {"name": HTML_FILE}
        await client.close()

    @respx.mock
    async def test_image_comes_from_download_file(self, client):
        b64 = base64.b64encode(PNG).decode("ascii")
        _stitch_since_december({PNG_FILE: {"image": b64, "imageMetadata": {"mimeType": "png"}}})
        res = await client.fetch_screen_image("123", "abc")
        assert base64.b64decode(res["image_base64"]) == PNG
        assert res["mime_type"] == "image/png"
        await client.close()

    @respx.mock
    async def test_the_key_only_goes_to_the_mcp(self, client):
        """No request leaves for the download hosts: the file comes through the MCP."""
        _stitch_since_december({HTML_FILE: {"html": "<html></html>"}})
        await client.fetch_screen_code("123", "abc")
        assert {c.request.url.host for c in respx.calls} == {"stitch.googleapis.com"}
        await client.close()

    @respx.mock
    async def test_failed_download_is_an_error(self, client):
        """download_file rejects the call (isError): the tool answers with an error, not empty HTML."""

        def _answer(request: httpx.Request) -> httpx.Response:
            if json.loads(request.content)["params"]["name"] == "get_screen":
                return _rpc(SCREEN_WITH_FILES)
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": "x", "result": {
                "isError": True, "content": [{"type": "text", "text": "Requested entity was not found."}]}})

        respx.post(STITCH_MCP_URL).mock(side_effect=_answer)
        with pytest.raises(StitchClientError, match="not found"):
            await client.fetch_screen_code("123", "abc")
        await client.close()


@pytest.fixture
def tools(tmp_path: Path, monkeypatch):
    real = StitchClient(api_key="test-api-key-12345678")

    async def _client(*_a, **_k):
        return real

    monkeypatch.setattr(stitch_v1, "get_stitch_client", _client)
    mcp = FastMCP("test-fetch")
    state = tmp_path / "state"
    state.mkdir()
    stitch_v1.register_stitch_tools(mcp, state)
    return mcp


class TestTools:
    @respx.mock
    async def test_fetch_screen_code_tool(self, tools):
        _stitch_since_december({HTML_FILE: {"html": "<html>hola</html>"}})
        tool = await tools._get_tool("stitch_fetch_screen_code")
        res = await tool.fn(AsyncMock(), project="p", stitch_project_id="123", screen_id="abc")
        assert res["status"] == "ok" and res["result"]["html"] == "<html>hola</html>"
        assert res["design_role"] == "candidate"
