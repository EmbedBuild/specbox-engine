"""Hallazgos de la revisión por riesgo de US-177: cada prueba falla sin su arreglo.

1. UC-17702: el cupo de los hooks se daba solo por el nombre del cliente, así que valía para cualquier tool.
2. UC-17703: la línea con la que una sesión dice lo que necesita guardaba credenciales que no llevan al lado la palabra
   «contraseña» ni uno de los siete prefijos conocidos.
"""

from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Any

import pytest
from fastmcp import Client, FastMCP
from mcp.types import Implementation

from server.coordination import access_log as al
from server.coordination import rate_limit as rl
from server.coordination.rate_limit import RateLimiter, RateLimitMiddleware, parse_limits
from server.coordination.waiting import clean_detail
from server.tools._mutation_helpers import detect_ac_exposure
from server.transport import TRANSPORT_ENV

HOOKS = Path(__file__).resolve().parents[1] / ".claude/hooks"


# ── Hallazgo 1 (UC-17702 AC-01): el cupo de los hooks es para lo que llaman los hooks ──


async def test_hallazgo_1_el_nombre_de_los_hooks_no_da_mas_llamadas_a_las_demas_tools(monkeypatch):
    monkeypatch.setenv(TRANSPORT_ENV, "http")

    async def identified(_ctx: Any) -> tuple[str | None, str, str | None]:
        return "dev-ana", al.KIND_DEVELOPER, "Acme/tienda"

    monkeypatch.setattr(rl, "identity_for_log", identified)
    mcp = FastMCP(name="t-us-177-riesgo")

    @mcp.tool
    def get_delivery_report() -> dict:
        return {"success": True}

    @mcp.tool
    def report_session_heartbeat() -> dict:
        return {"success": True}

    mcp.add_middleware(RateLimitMiddleware(RateLimiter(parse_limits("2/h")), RateLimiter(parse_limits("100/h"))))

    async def llamadas(client: Client, tool: str, veces: int) -> list[str]:
        salidas = [await client.call_tool(tool, {}, raise_on_error=False) for _ in range(veces)]
        return [(s.structured_content or {}).get("code", "ok") for s in salidas]

    async with Client(mcp, client_info=Implementation(name=rl.HOOKS_CLIENT, version="1")) as prestado:
        assert await llamadas(prestado, "get_delivery_report", 3) == ["ok", "ok", "RATE_LIMITED"]
        assert await llamadas(prestado, "report_session_heartbeat", 3) == ["ok"] * 3, "las suyas siguen con su cupo"


def test_hallazgo_1_la_lista_es_la_de_las_tools_que_llaman_los_hooks():
    fuentes = [f for f in (*HOOKS.glob("*.mjs"), *HOOKS.glob("lib/*.mjs")) if not f.name.endswith(".test.mjs")]
    llamada = re.compile(r"(?:\bnombre: |\b(?:llamar|pregunta)\()'([a-z_]+)'")
    en_los_hooks = {tool for f in fuentes for tool in llamada.findall(f.read_text(encoding="utf-8"))}
    assert en_los_hooks == rl.HOOK_TOOLS, "una tool que un hook empieza o deja de llamar cambia HOOK_TOOLS"


# ── Hallazgo 2 (UC-17703 AC-01): una credencial no se guarda en la línea de la espera ──

#: Inventadas y montadas por partes: enteras, el detector de secretos del CI y el de GitHub las tomarían por buenas.
_AZAR = "aB3dE5fG7hJ9kL2mN4pQ6rS8tV"
CREDENCIALES = {
    "Anthropic": "sk-" + "ant-api03-" + _AZAR,
    "OpenAI": "sk-" + "proj-" + _AZAR,
    "OpenRouter": "sk-" + "or-v1-" + "0a1b2c3d" * 8,
    "GitHub, de permisos finos": "github" + "_pat_" + _AZAR,
    "GitHub, de una aplicación": "gh" + "s_" + _AZAR,
    "GitLab": "gl" + "pat-" + _AZAR,
    "AWS": "AK" + "IA" + "Q7RSTUVWX2YZ4ABC",
    "Google": "AI" + "za" + _AZAR + "uV8wX9yZ0",
    "Slack": "xo" + "xb-" + "123456789012-" + _AZAR,
    "Stripe, restringida": "rk" + "_live_" + _AZAR,
    "Resend": "re" + "_AbCd1234_" + _AZAR,
    "Supabase": "sb" + "_secret_" + _AZAR,
    "sin prefijo conocido": _AZAR + _AZAR,
    "la cabecera": "Authorization: " + "Bearer " + _AZAR,
    "una URL con contraseña": "postgres://panel:" + "girasol9@db.example.com/panel",
    "una clave privada": "-----BEGIN OPENSSH " + "PRIVATE KEY-----",
}


@pytest.mark.parametrize("credencial", CREDENCIALES.values(), ids=CREDENCIALES.keys())
def test_hallazgo_2_una_credencial_no_se_guarda_aunque_nada_la_anuncie(credencial):
    assert clean_detail(f"¿Sigo con {credencial} o la cambio?") == (None, "menciona una credencial")


@pytest.mark.parametrize("frase", [
    "La clave del panel es girasol9",
    "clave: Girasol-2026",
    "El token es girasol9",
    "El PIN es 4821",
    "El PIN de la caja es 4821",
    "Entrar con el PIN 482159",
])
def test_hallazgo_2_una_clave_o_un_pin_con_su_valor_no_se_guarda(frase):
    assert clean_detail(frase) == (None, "menciona una credencial")


@pytest.mark.parametrize("frase", [
    "¿La clave de cada pedido es única por cliente?",
    "¿La clave del pedido es UC-17702 o su número?",
    "El PIN es de 4 cifras. ¿Lo dejo en 6?",
    "¿El token de reserva caduca a los 30 minutos?",
    "¿Dejo la vuelta en /issue-token?return_to=https://example.com/v2?",
    "Aceptar UC-17702 en https://cloud.specbox.build/seguimiento?uc=UC-17702",
    "¿Fusiono el commit 4a47f75d0c1e2b3a4d5e6f708192a3b4c5d6e7f8?",
    "Ver el proyecto 12079648551704295605 y la sesión 7922085d-46d1-4622-958d-6f545096e42e",
    "¿Cobramos el IVA dentro del precio o aparte?",
])
def test_hallazgo_2_lo_que_no_es_una_credencial_se_guarda(frase):
    assert clean_detail(frase) == (frase, None)


@pytest.mark.parametrize("trozo", ["a", "sk-", "re_", "aB3", "clave ", "token a ", "pin a b ", "a://", "a:", "bearer ", "-", " "])
def test_hallazgo_2_un_texto_enorme_no_para_el_servidor(trozo):
    texto = trozo * (200_000 // len(trozo))
    empieza = time.perf_counter()
    detect_ac_exposure(texto)
    assert time.perf_counter() - empieza < 2
