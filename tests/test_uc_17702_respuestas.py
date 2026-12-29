"""UC-17702 (US-177) — lo que la persona responde en el panel llega a la sesión.

Lo que hace el servidor: ``list_panel_answers`` (las UC aceptadas o devueltas en el panel y sin cerrar y, para las de una
sesión, también sus criterios aprobados y sus decisiones cambiadas) y ``take_resolved_decisions`` para la sesión que lleva la
UC. Y el camino entero: los hooks de verdad, el servidor por HTTP y la base. Lo que hace la sesión con cada respuesta, en
tests/hooks/uc-17702-vuelta.test.mjs. El contrato está en .quality/evidence/UC-17702/acceptance/contract.json.

Sobre Postgres real; se saltan sin base de desarrollo (``docker compose -f docker-compose.dev.yml up -d``).
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import subprocess
import time
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from server.tools.approval import approve_criteria
from server.tools.autopilot_decisions import list_pending_decisions, publish_decision, resolve_decision, take_resolved_decisions
from server.tools.session_heartbeat import report_session_heartbeat
from server.tools.spec_driven import get_uc, start_uc
from tests._native_db import reachable
from tests.test_spec_gate_start_uc import _cleanup, _native_board
from tests.test_uc_17703_espera import servidor  # noqa: F401  (el servidor de verdad, por HTTP)

PG_OK, PG_SKIP_REASON = reachable()
pytestmark = pytest.mark.skipif(not PG_OK, reason=PG_SKIP_REASON)

ROOT = Path(__file__).resolve().parents[1]
UC, OTRA_UC = "UC-4701", "UC-4702"
OPCIONES = [{"id": "ep-05", "label": "EP-05 Avisos"}, {"id": "nueva", "label": "Una épica nueva"}]
PREGUNTA = "¿A qué épica va la historia de avisos?"


async def list_panel_answers(*args, **kwargs) -> dict:
    from server.tools.panel_answers import list_panel_answers as tool  # dentro: sin el código, falla la prueba y no la recogida

    return await tool(*args, **kwargs)


class Tablero:
    """Un proyecto native, lo que la persona hace en el panel (los mismos cambios en la base) y lo que preguntan las sesiones."""

    def __init__(self, pool, pid: str, dev: str, token: str, ctx) -> None:
        self.pool, self.pid, self.dev, self.token, self.ctx = pool, pid, dev, token, ctx
        self.yo = {"project_id": pid, "dev_token": token}

    async def estado(self, uc: str, state: str) -> None:
        await self.pool.execute("UPDATE use_cases SET state = $3 WHERE project_id = $1 AND id = $2", self.pid, uc, state)

    async def _veredicto(self, uc: str, verdict: str, reason: str | None, by_kind: str, hace: timedelta) -> None:
        await self.pool.execute(
            "INSERT INTO uc_review_verdicts (project_id, uc_id, verdict, by_kind, developer_id, independent, reason, at) "
            "VALUES ($1, $2, $3, $4, $5, true, $6, now() - $7::interval)", self.pid, uc, verdict, by_kind, self.dev, reason, hace,
        )

    async def acepta(self, uc: str = UC, **hace) -> None:
        """«Aceptar UC»: el visto bueno de la persona y su aceptación."""
        await self._veredicto(uc, "accepted", None, "person", timedelta(**hace))
        await self.pool.execute(
            "INSERT INTO uc_acceptances (project_id, uc_id, accepted_by_developer_id, accepted_at) "
            "VALUES ($1, $2, $3, now() - $4::interval)", self.pid, uc, self.dev, timedelta(**hace),
        )

    async def devuelve(self, comentario: str, uc: str = UC, by_kind: str = "person") -> None:
        """«Devolver»: el veredicto con el comentario y la UC, otra vez en curso (el trigger lo caduca al momento)."""
        await self._veredicto(uc, "returned", comentario, by_kind, timedelta())
        await self.estado(uc, "in_progress")

    async def respuestas(self, **filtros) -> list[dict]:
        r = await list_panel_answers(None, **self.yo, **filtros)
        assert r.get("success") is True, r
        assert r["total"] >= len(r["answers"])
        return r["answers"]

    async def aplaza(self, uc: str | None = UC, elegida: str | None = "nueva") -> str:
        """La sesión aplaza una decisión con «EP-05» por defecto; la persona elige `elegida` en el panel."""
        r = await publish_decision(
            None, decision_key="feature_epic_assignment", question=PREGUNTA, options=OPCIONES, default_option="ep-05", uc_id=uc, **self.yo
        )
        did = r["decision"]["decision_id"]
        if elegida:
            assert (await resolve_decision(None, did, elegida, via="panel", **self.yo))["success"] is True
        return did

    async def recoge(self, **filtros) -> list[str]:
        r = await take_resolved_decisions(None, **self.yo, **filtros)
        assert r.get("success") is True, r
        return [d["decision_id"] for d in r["decisions"]]

    async def late(self, sesion: str, uc: str = UC, **mas) -> None:
        r = await report_session_heartbeat(None, session_id=sesion, phase="implement", uc_id=uc, **self.yo, **mas)
        assert r.get("success") is True, r


@pytest.fixture
async def tablero(monkeypatch, tmp_path):
    criterios = {f"UC-470{n}": ["El aviso queda registrado con su hora"] for n in range(1, 9)}
    pool, pid, dev, token, ctx = await _native_board(monkeypatch, tmp_path, criteria=criterios)
    try:
        yield Tablero(pool, pid, dev, token, ctx)
    finally:
        await _cleanup(pool, pid, dev)


# ── Las respuestas del panel ───────────────────────────────────────────


async def test_ac_06_una_uc_aceptada_y_sin_cerrar_sale_con_quien_y_cuando(tablero):
    # contract: AC-06.pre1, AC-06.post1, AC-06.post2
    await tablero.estado(UC, "review")
    assert await tablero.respuestas() == []
    await tablero.acepta()
    [r] = await tablero.respuestas()
    cuando = await tablero.pool.fetchval("SELECT accepted_at FROM uc_acceptances WHERE project_id = $1", tablero.pid)
    assert (r["kind"], r["uc_id"], r["uc_name"], r["by"], r["comment"]) == ("accepted", UC, f"Caso {UC}", tablero.dev, None)
    assert datetime.fromisoformat(r["at"]) == cuando
    await tablero.estado(UC, "done")
    assert await tablero.respuestas() == []


async def test_ac_06_una_uc_devuelta_sale_con_su_comentario_hasta_que_vuelve_a_revision(tablero):
    # contract: AC-06.pre1, AC-06.post1, AC-06.post2
    await tablero.estado(UC, "review")
    await tablero.acepta(minutes=5)
    await tablero.devuelve("Falta el aviso por correo")
    [r] = await tablero.respuestas()
    assert (r["kind"], r["uc_id"], r["by"], r["comment"]) == ("returned", UC, tablero.dev, "Falta el aviso por correo")
    await tablero.estado(UC, "review")  # corregida: espera otra vez a la persona
    assert await tablero.respuestas() == []
    await tablero.acepta()
    assert [r["kind"] for r in await tablero.respuestas()] == ["accepted"]


async def test_ac_06_el_veredicto_de_un_agente_no_es_una_respuesta_de_la_persona(tablero):
    # contract: AC-06.pre1, AC-06.post1
    await tablero.estado(UC, "review")
    await tablero.devuelve("El evaluador ve un fallo en la prueba", by_kind="agent")
    assert await tablero.respuestas() == []
    await tablero.estado(UC, "review")
    await tablero.devuelve("Falta el aviso por correo")
    assert [r["comment"] for r in await tablero.respuestas()] == ["Falta el aviso por correo"]


async def test_ac_06_cinco_como_mucho_las_mas_recientes_de_14_dias_y_en_un_satelite_las_suyas(tablero):
    # contract: AC-06.pre1, AC-06.post1
    for n in range(1, 9):
        await tablero.estado(f"UC-470{n}", "review")
        await tablero.acepta(f"UC-470{n}", days=15 if n == 1 else n - 1)  # UC-4701, fuera de plazo; las demás, de más a menos reciente
        satelite = json.dumps({"satellite": "api" if n in (1, 4) else "web"})
        await tablero.pool.execute("UPDATE use_cases SET meta = meta || $3::jsonb WHERE project_id = $1 AND id = $2", tablero.pid, f"UC-470{n}", satelite)
    assert [r["uc_id"] for r in await tablero.respuestas()] == ["UC-4702", "UC-4703", "UC-4704", "UC-4705", "UC-4706"]
    assert [r["uc_id"] for r in await tablero.respuestas(satellite="api")] == ["UC-4704"]


async def test_ac_01_para_las_uc_de_una_sesion_salen_tambien_sus_criterios_aprobados_y_sus_decisiones_cambiadas(tablero):
    # contract: AC-01.pre1, AC-01.post1, AC-03.pre1, AC-03.post1
    await tablero.estado(OTRA_UC, "review")
    await tablero.acepta(OTRA_UC)
    assert await tablero.respuestas(uc_ids=[UC]) == []
    assert (await approve_criteria(tablero.pid, tablero.ctx, uc_ids=[UC]))["approved"]
    did = await tablero.aplaza()
    await tablero.aplaza(elegida="ep-05")  # confirmada: no cambia nada
    await tablero.aplaza(elegida=None)  # nadie ha contestado
    por_tipo = {r["kind"]: r for r in await tablero.respuestas(uc_ids=[UC])}
    assert set(por_tipo) == {"criteria_approved", "decision"}
    assert {(r["uc_id"], r["by"]) for r in por_tipo.values()} == {(UC, tablero.dev)}
    assert por_tipo["decision"]["decision_id"] == did
    assert [r["uc_id"] for r in await tablero.respuestas()] == [OTRA_UC], "sin UC, solo lo aceptado y lo devuelto"
    # Cambiar un criterio deja la aprobación sin valor.
    await tablero.pool.execute("UPDATE acceptance_criteria SET text = text || ' exacta' WHERE project_id = $1 AND uc_id = $2", tablero.pid, UC)
    assert [r["kind"] for r in await tablero.respuestas(uc_ids=[UC])] == ["decision"]


async def test_leer_las_respuestas_no_cambia_nada_y_solo_las_ven_los_miembros(tablero):
    # contract: AC-01.pre1, AC-01.post1, AC-06.pre1, AC-06.post1
    from server.coordination.identity import register_developer, register_mcp_token

    await tablero.estado(UC, "review")
    await tablero.acepta()
    did = await tablero.aplaza()
    assert await tablero.respuestas(uc_ids=[UC]) == await tablero.respuestas(uc_ids=[UC])
    assert await tablero.recoge(uc_ids=[UC], session_id=str(uuid.uuid4())) == [did], "leerlas no las recoge"

    ajeno, credencial = f"dev-ajeno-{uuid.uuid4().hex[:6]}", f"tok-{uuid.uuid4().hex}"
    async with tablero.pool.acquire() as conn:
        await register_developer(conn, developer_id=ajeno, display_name="Ajeno")
        await register_mcp_token(conn, developer_id=ajeno, token=credencial)
    try:
        r = await list_panel_answers(None, project_id=tablero.pid, dev_token=credencial)
        inexistente = await list_panel_answers(None, project_id="Acme/no-existe", dev_token=credencial)
        assert (r["code"], inexistente["code"]) == ("PROJECT_NOT_VISIBLE", "PROJECT_NOT_VISIBLE")
        assert (await list_panel_answers(None, project_id=tablero.pid))["code"] == "UNAUTHENTICATED"
    finally:
        await tablero.pool.execute("DELETE FROM developers WHERE developer_id = $1", ajeno)
    for mal in ({"uc_ids": ["UC-4701; DROP"]}, {"uc_ids": "UC-4701"}, {"uc_ids": [f"UC-{n}" for n in range(51)]}, {"satellite": "../api"}):
        assert (await list_panel_answers(None, **tablero.yo, **mal))["success"] is False, mal


# ── Las decisiones, para la sesión que lleva la UC ─────────────────────


async def test_ac_03_la_sesion_recoge_una_vez_las_decisiones_cambiadas_de_sus_uc(tablero):
    # contract: AC-03.pre1, AC-03.post1, AC-03.post2
    mia, nueva = str(uuid.uuid4()), str(uuid.uuid4())
    cambiada, confirmada = await tablero.aplaza(), await tablero.aplaza(elegida="ep-05")
    de_otra, sin_uc = await tablero.aplaza(OTRA_UC), await tablero.aplaza(None)
    pendiente = await tablero.aplaza(elegida=None)
    assert await tablero.recoge(uc_ids=[UC], session_id=mia) == [cambiada]
    assert await tablero.recoge(uc_ids=[UC], session_id=mia) == []
    # Lo demás, en la siguiente sesión que arranca; y ya no sale más.
    assert await tablero.recoge(session_id=nueva) == [confirmada, de_otra, sin_uc]
    assert await tablero.recoge(session_id=nueva) == []
    assert [d["decision_id"] for d in (await list_pending_decisions(None, **tablero.yo))["decisions"]] == [pendiente]


async def test_ac_03_otra_sesion_que_arranca_no_se_lleva_las_de_una_uc_que_lleva_una_sesion_viva(tablero):
    # contract: AC-03.pre1, AC-03.post1, AC-03.post2
    mia, otra = str(uuid.uuid4()), str(uuid.uuid4())
    await tablero.estado(UC, "in_progress")
    await tablero.late(mia)
    primera = await tablero.aplaza()
    assert await tablero.recoge(session_id=otra) == []
    assert await tablero.recoge(session_id=mia) == [primera], "a la suya, sí: también al reanudarla"
    # Esperando sin dar señales sigue siendo suya; cerrada, ya no.
    segunda = await tablero.aplaza()
    await tablero.late(mia, waiting="decision", waiting_reason="uc_acceptance")
    await tablero.pool.execute("UPDATE session_heartbeats SET last_beat_at = now() - interval '3 hours' WHERE session_id = $1", mia)
    assert await tablero.recoge(session_id=otra) == []
    await tablero.late(mia, ended=True)
    assert await tablero.recoge(session_id=otra) == [segunda]


async def test_ac_03_la_de_una_uc_cerrada_sale_al_arrancar_aunque_la_sesion_siga_viva(tablero):
    # contract: AC-03.pre1, AC-03.post1, AC-03.post2
    mia, otra = str(uuid.uuid4()), str(uuid.uuid4())
    await tablero.late(mia)
    await tablero.estado(UC, "done")
    did = await tablero.aplaza()
    assert await tablero.recoge(session_id=otra) == [did]
    assert await tablero.pool.fetchval("SELECT state FROM use_cases WHERE project_id = $1 AND id = $2", tablero.pid, UC) == "done"


async def test_ac_03_con_unos_hooks_anteriores_se_recogen_todas_al_arrancar_como_hasta_ahora(tablero):
    # contract: AC-03.pre1, AC-03.post1
    await tablero.estado(UC, "in_progress")
    await tablero.late(str(uuid.uuid4()))
    todas = [await tablero.aplaza(), await tablero.aplaza(elegida="ep-05"), await tablero.aplaza(None)]
    assert await tablero.recoge() == todas
    for mal in ({"uc_ids": ["no"]}, {"uc_ids": UC}, {"session_id": "x"}):
        assert (await take_resolved_decisions(None, **tablero.yo, **mal))["code"] == "INVALID_DECISION", mal


# ── El camino entero ───────────────────────────────────────────────────


class Equipo:
    """El equipo de la persona: un repositorio del proyecto, su credencial y un chat abierto de Claude Code."""

    NUESTROS = {"uc-state-marker", "session-heartbeat", "stop-reason-guard", "stop-wait"}

    def __init__(self, carpeta: Path, tablero: Tablero, url: str) -> None:
        self.repo, self.sesion, self.transcripcion = carpeta / "tienda", str(uuid.uuid4()), carpeta / "sesion.jsonl"
        casa = carpeta / "casa"
        for ruta in (self.repo / ".claude", casa / "bin"):
            ruta.mkdir(parents=True)
        git = ["git", "-c", "user.name=p", "-c", "user.email=p@example.com"]
        for orden in (["init", "-q", "-b", "main"], ["commit", "-q", "--allow-empty", "-m", "base"], ["checkout", "-q", "-b", "feature/UC-4701-avisos"], ["commit", "-q", "--allow-empty", "-m", "entrega"]):
            subprocess.run([*git, *orden], cwd=self.repo, check=True)
        (self.repo / ".claude/project-config.json").write_text(json.dumps({"boardId": tablero.pid, "backend_type": "native"}))
        (self.repo / ".claude/settings.local.json").write_text(json.dumps({"specbox": {"autopilot": {"level": "equilibrado"}}}))
        cabeceras = json.dumps({"Authorization": f"Bearer {tablero.token}"})
        (casa / "bin/mcp-headers.mjs").write_text(f"export async function headersFor() {{ return {cabeceras}; }}\n")
        self.transcripcion.write_text(json.dumps({"type": "user", "version": "2.1.358"}) + "\n")
        self.env = {k: v for k, v in os.environ.items() if not k.startswith(("SPECBOX_", "CLAUDE_"))}
        self.env |= {"SPECBOX_HOME": str(casa), "SPECBOX_MCP_URL": url, "CLAUDE_PROJECT_DIR": str(self.repo), "CLAUDE_CODE_ENTRYPOINT": "cli", "TZ": "Europe/Madrid"}

    def pasa(self, evento: str, **entrada) -> tuple[str, subprocess.Popen | None]:
        """Lanza a la vez los hooks nuestros de ese evento: el aviso de los que se esperan y el que queda en segundo plano."""
        entrada = {"hook_event_name": evento, "session_id": self.sesion, "transcript_path": str(self.transcripcion), "cwd": str(self.repo), **entrada}
        aviso, vigia, seguidos = "", None, []
        for grupo in json.loads((ROOT / ".claude/settings.json").read_text())["hooks"].get(evento, []):
            if grupo.get("matcher") and not re.fullmatch(grupo["matcher"], entrada.get("tool_name", "")):
                continue
            for hook in grupo["hooks"]:
                nombre = re.search(r"hooks/([a-z-]+)\.mjs", hook["command"])[1]
                if nombre in self.NUESTROS:
                    proceso = subprocess.Popen(
                        ["node", str(ROOT / f".claude/hooks/{nombre}.mjs")], cwd=self.repo, env=self.env, text=True,
                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                    )
                    proceso.stdin.write(json.dumps(entrada))
                    proceso.stdin.close()
                    if hook.get("asyncRewake"):
                        vigia = proceso
                    else:
                        seguidos.append(proceso)
        for proceso in seguidos:
            codigo, dicho = proceso.wait(timeout=20), proceso.stderr.read()
            assert codigo in (0, 2), dicho
            aviso += dicho if codigo == 2 else ""
        return aviso, vigia

    def usa(self, tool: str, respuesta: dict, **entrada) -> None:
        contenido = [{"type": "text", "text": json.dumps(respuesta, default=str)}]
        self.pasa("PostToolUse", tool_name=f"mcp__SpecBox-MCP__{tool}", tool_input={"uc_id": UC, **entrada}, tool_response=contenido)


async def _con_la_uc_en_revision(tablero: Tablero, url: str, carpeta: Path) -> tuple[Equipo, subprocess.Popen]:
    """La persona lanza UC-4701, la sesión la deja en revisión y se para a esperar su aceptación."""
    equipo = Equipo(carpeta, tablero, url)
    assert (await approve_criteria(tablero.pid, tablero.ctx, uc_ids=[UC]))["approved"]
    equipo.pasa("UserPromptSubmit", prompt=f"/implement {UC}")
    equipo.usa("start_uc", await start_uc(board_id=tablero.pid, uc_id=UC, ctx=tablero.ctx))
    await tablero.estado(UC, "review")
    equipo.usa("move_uc", {"success": True}, target="review")
    aviso, vigia = equipo.pasa(
        "Stop", stop_hook_active=False, background_tasks=[], session_crons=[],
        last_assistant_message=f"La PR está abierta.\n\nTe espero: UC por aceptar · {UC} · aceptarla en el panel",
    )
    assert aviso == "" and vigia is not None
    await asyncio.sleep(1.5)
    assert vigia.poll() is None, f"no se queda esperando: {vigia.returncode} {vigia.stderr.read()}"
    return equipo, vigia


async def _despierta(vigia: subprocess.Popen) -> tuple[float, str]:
    inicio = time.monotonic()
    try:
        codigo = await asyncio.to_thread(vigia.wait, 60)
        dicho = vigia.stderr.read()
        assert codigo == 2, (codigo, dicho)
        return time.monotonic() - inicio, dicho
    finally:
        vigia.kill()


async def test_ac_01_de_aceptar_en_el_panel_a_que_la_sesion_siga_en_menos_de_60_segundos(tablero, servidor, tmp_path):  # noqa: F811
    # contract: AC-01.pre1, AC-01.post1, AC-01.post2
    _equipo, vigia = await _con_la_uc_en_revision(tablero, servidor, tmp_path)
    await tablero.acepta()
    segundos, aviso = await _despierta(vigia)
    cuando = datetime.fromisoformat((await get_uc(tablero.pid, UC, tablero.ctx))["human_acceptance"]["at"])
    assert segundos < 60
    for parte in (UC, tablero.dev, cuando.astimezone(ZoneInfo("Europe/Madrid")).strftime("%H:%M")):
        assert parte in aviso, aviso


async def test_ac_02_de_devolver_con_un_comentario_a_que_la_sesion_lo_reciba(tablero, servidor, tmp_path):  # noqa: F811
    # contract: AC-02.pre1, AC-02.post1, AC-02.post2
    _equipo, vigia = await _con_la_uc_en_revision(tablero, servidor, tmp_path)
    await tablero.devuelve("Falta el aviso por correo")
    segundos, aviso = await _despierta(vigia)
    assert segundos < 60
    for parte in (UC, tablero.dev, "Falta el aviso por correo"):
        assert parte in aviso, aviso
