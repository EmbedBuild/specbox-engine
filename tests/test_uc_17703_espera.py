"""UC-17703 (US-177) — el tablero sabe qué sesión espera, por qué y desde cuándo.

Una sesión que se para con un motivo, hace una pregunta con opciones, espera un permiso o se para sin decir por qué
queda en espera en el tablero, aunque no dé señales, 7 días como máximo. Al minuto se registra un solo aviso.

Aquí van el servidor, la base (migración 0047) y el camino entero, del hook al tablero. Lo que hace el hook con cada
evento está en tests/hooks/uc-17703-senal.test.mjs. El contrato de cada criterio, en
.quality/evidence/UC-17703/acceptance/contract.json. Los casos límite aceptados del plan llevan su nombre tal cual.

Sobre Postgres real; se saltan sin base de desarrollo (``docker compose -f docker-compose.dev.yml up -d``).
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
import uuid
from datetime import timedelta
from pathlib import Path

import asyncpg
import pytest

from server.tools.session_heartbeat import get_live_session, report_session_heartbeat
from tests._native_db import DSN, reachable
from tests.test_session_heartbeats import _cleanup, _pool, _seed

PG_OK, PG_SKIP_REASON = reachable()
pytestmark = pytest.mark.skipif(not PG_OK, reason=PG_SKIP_REASON)

ROOT = Path(__file__).resolve().parents[1]
UC = "UC-4701"
FRASE = "aceptarla en el panel"
MOTIVOS = {
    "criteria_approval": "decision",
    "uc_acceptance": "decision",
    "product_decision": "decision",
    "irreversible": "decision",
    "person_only": "decision",
    "blocked": "decision",
    "question": "decision",
    "permission": "permission",
    "no_reason": "decision",
}


class Sesion:
    """Una sesión de Claude Code en un proyecto de prueba: lo que manda y lo que el tablero sabe de ella."""

    def __init__(self, pool, project_id: str, owner: tuple[str, str], stranger: tuple[str, str]) -> None:
        self.pool, self.project_id = pool, project_id
        (self.developer_id, self.token), self.ajena = owner, stranger
        self.id = str(uuid.uuid4())

    async def late(self, **cambios) -> dict:
        latido = {"session_id": self.id, "phase": "implement", "uc_id": UC, **cambios}
        return await report_session_heartbeat(None, project_id=self.project_id, dev_token=self.token, **latido)

    async def espera(self, motivo: str = "uc_acceptance", **cambios) -> dict:
        out = await self.late(waiting=MOTIVOS[motivo], waiting_reason=motivo, **cambios)
        assert out.get("success") is True, out
        return out

    async def lleva(self, **tiempo) -> None:
        """Como si la última señal fuera de hace ese tiempo, y la espera hubiera empezado entonces."""
        await self.pool.execute(
            "UPDATE session_heartbeats SET last_beat_at = now() - $2::interval, "
            "waiting_since = CASE WHEN waiting = 'none' THEN NULL ELSE now() - $2::interval END WHERE session_id = $1",
            self.id, timedelta(**tiempo),
        )

    async def fila(self) -> dict | None:
        fila = await self.pool.fetchrow("SELECT * FROM session_heartbeats WHERE session_id = $1", self.id)
        return None if fila is None else dict(fila)

    async def viva(self, token: str | None = None) -> dict:
        return await get_live_session(None, project_id=self.project_id, dev_token=token or self.token)

    async def mira_el_tablero(self) -> None:
        """Lo que hace la tarea programada del tablero cada 10 segundos."""
        await self.pool.fetchval("SELECT notify_waiting_sessions()")

    async def avisos(self, kind: str = "session_waiting") -> list[dict]:
        filas = await self.pool.fetch(
            "SELECT * FROM notification_events WHERE project_id = $1 AND kind = $2 ORDER BY id", self.project_id, kind
        )
        return [dict(f) for f in filas]


@pytest.fixture
async def sesion():
    pool = await _pool()
    project_id, owner, stranger = await _seed(pool)
    try:
        yield Sesion(pool, project_id, owner, stranger)
    finally:
        await _cleanup(pool, project_id, owner, stranger)


# ── El camino entero: el hook, el servidor por HTTP y la base ──────────


@pytest.fixture(scope="module")
def servidor(tmp_path_factory):
    """El servidor de verdad, por HTTP y con la credencial obligatoria, sobre la base de las pruebas."""
    carpeta = tmp_path_factory.mktemp("servidor")
    with socket.socket() as libre:
        libre.bind(("127.0.0.1", 0))
        puerto = libre.getsockname()[1]
    env = {
        **os.environ, "SPECBOX_NATIVE_DSN": DSN, "MCP_TRANSPORT": "http", "MCP_HOST": "127.0.0.1",
        "MCP_PORT": str(puerto), "SPECBOX_TRANSPORT_AUTH": "enforce", "STATE_PATH": str(carpeta / "estado"),
    }
    registro = carpeta / "servidor.log"
    with registro.open("w") as salida:
        proceso = subprocess.Popen([sys.executable, "-m", "server"], cwd=ROOT, env=env, stdout=salida, stderr=salida)
    try:
        limite = time.monotonic() + 60
        while True:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{puerto}/health", timeout=2):
                    break
            except OSError:
                assert proceso.poll() is None and time.monotonic() < limite, registro.read_text()[-2000:]
                time.sleep(0.2)
        yield f"http://127.0.0.1:{puerto}/mcp"
    finally:
        proceso.terminate()
        try:
            proceso.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proceso.kill()


class Equipo:
    """El equipo de la persona: un repositorio con la UC-4700 activa y su credencial de SpecBox."""

    SENAL = {"session-heartbeat", "stop-reason-guard"}

    def __init__(self, carpeta: Path, sesion: Sesion, url: str) -> None:
        self.repo, self.sesion = carpeta / "tienda", sesion
        casa = carpeta / "casa"
        for ruta in (self.repo / ".claude", self.repo / ".quality", casa / "bin"):
            ruta.mkdir(parents=True)
        subprocess.run(["git", "init", "-q", "-b", "feature/UC-4700-cobro"], cwd=self.repo, check=True)
        config = {"boardId": sesion.project_id, "backend_type": "native"}
        (self.repo / ".claude/project-config.json").write_text(json.dumps(config))
        marcador = {"uc_id": "UC-4700", "feature": "UC-4700", "session_id": sesion.id}
        (self.repo / ".quality/active_uc.json").write_text(json.dumps(marcador))
        cabeceras = json.dumps({"Authorization": f"Bearer {sesion.token}"})
        (casa / "bin/mcp-headers.mjs").write_text(f"export async function headersFor() {{ return {cabeceras}; }}\n")
        propias = ("CLAUDE_PROJECT_DIR", "SPECBOX_HEARTBEAT", "SPECBOX_HEARTBEAT_DRY_RUN", "SPECBOX_ENGINE_MCP_URL")
        self.env = {k: v for k, v in os.environ.items() if k not in propias}
        self.env |= {"SPECBOX_HOME": str(casa), "SPECBOX_MCP_URL": url}

    def pasa(self, evento: str, **entrada) -> None:
        """Claude Code lanza los hooks de la señal que el proyecto registra para ese evento y esa herramienta."""
        entrada = {"hook_event_name": evento, "session_id": self.sesion.id, "cwd": str(self.repo), **entrada}
        lanzados = 0
        for grupo in json.loads((ROOT / ".claude/settings.json").read_text())["hooks"].get(evento, []):
            if grupo.get("matcher") and not re.fullmatch(grupo["matcher"], entrada.get("tool_name", "")):
                continue
            for hook in grupo["hooks"]:
                nombre = re.search(r"hooks/([a-z-]+)\.mjs", hook["command"])[1]
                if nombre in self.SENAL:
                    lanzados += 1
                    subprocess.run(
                        ["node", str(ROOT / f".claude/hooks/{nombre}.mjs")], cwd=self.repo, env=self.env,
                        input=json.dumps(entrada), text=True, check=True, timeout=10,
                    )
        assert lanzados, f"ningún hook de la señal mira {evento} {entrada.get('tool_name', '')}"

    async def tarda(self, evento: str, hasta, **entrada) -> tuple[float, dict]:
        """Los segundos que pasan desde el evento hasta que el tablero lo sabe, y lo que sabe."""
        inicio = time.monotonic()
        self.pasa(evento, **entrada)
        while time.monotonic() - inicio < 15:
            fila = await self.sesion.fila()
            if fila and hasta(fila):
                return time.monotonic() - inicio, fila
            await asyncio.sleep(0.1)
        raise AssertionError(f"el tablero no lo sabe a los 15 segundos: {await self.sesion.fila()}")


async def test_ac_01_al_pararse_con_un_motivo_el_servidor_lo_sabe_en_menos_de_diez_segundos(sesion, servidor, tmp_path):
    # contract: AC-01.pre1, AC-01.post1
    equipo = Equipo(tmp_path, sesion, servidor)
    antes = await sesion.pool.fetchval("SELECT clock_timestamp()")
    segundos, fila = await equipo.tarda(
        "Stop", lambda f: f["waiting"] != "none",
        last_assistant_message=f"UC-4701 está en revisión.\n\nTe espero: UC por aceptar · {UC} · {FRASE}",
    )
    assert segundos < 10
    assert (fila["waiting_reason"], fila["uc_id"], fila["waiting_detail"]) == ("uc_acceptance", UC, FRASE)
    assert antes <= fila["waiting_since"] <= await sesion.pool.fetchval("SELECT clock_timestamp()")


async def test_ac_01_una_pregunta_con_opciones_espera_hasta_que_se_contesta(sesion, servidor, tmp_path):
    # contract: AC-01.pre1, AC-01.post2
    equipo = Equipo(tmp_path, sesion, servidor)
    pregunta = {"questions": [{"question": "¿Qué nombre lleva la versión?", "header": "Versión", "options": []}]}
    segundos, fila = await equipo.tarda(
        "PreToolUse", lambda f: f["waiting"] != "none", tool_name="AskUserQuestion", tool_input=pregunta
    )
    assert segundos < 10
    assert (fila["waiting"], fila["waiting_reason"], fila["uc_id"]) == ("decision", "question", "UC-4700")
    assert fila["waiting_since"] is not None
    segundos, fila = await equipo.tarda(
        "PostToolUse", lambda f: f["waiting"] == "none", tool_name="AskUserQuestion", tool_input=pregunta,
        tool_response={"answers": {"¿Qué nombre lleva la versión?": "Atalaya"}},
    )
    assert segundos < 10
    assert (fila["waiting_reason"], fila["waiting_detail"], fila["waiting_since"]) == (None, None, None)


# ── El servidor y la base ──────────────────────────────────────────────


async def test_ac_01_la_lista_de_motivos_es_la_misma_en_los_hooks_el_servidor_y_la_base(sesion):
    # contract: AC-01.pre1, AC-01.post3
    from server.coordination.waiting import WAITING_REASONS

    guion = "import('./.claude/hooks/lib/parada.mjs').then(({ MOTIVOS }) => console.log(JSON.stringify(MOTIVOS)))"
    salida = subprocess.run(["node", "-e", guion], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    assert {clave: motivo["waiting"] for clave, motivo in json.loads(salida).items()} == MOTIVOS
    assert dict(WAITING_REASONS) == MOTIVOS
    for motivo in MOTIVOS:
        assert (await sesion.espera(motivo))["waiting_reason"] == motivo
    with pytest.raises(asyncpg.CheckViolationError):
        await sesion.pool.execute(
            "UPDATE session_heartbeats SET waiting = 'decision', waiting_reason = 'otra' WHERE session_id = $1", sesion.id
        )


@pytest.mark.parametrize(
    "latido",
    [
        {"waiting": "decision", "waiting_reason": "le duele la cabeza"},
        {"waiting": "none", "waiting_reason": "uc_acceptance"},
        {"waiting": "decision", "waiting_reason": "permission"},
        {"waiting": "permission", "waiting_reason": "uc_acceptance"},
    ],
)
async def test_ac_01_un_motivo_que_no_es_de_la_lista_no_entra(sesion, latido):
    # contract: AC-01.pre1, AC-01.post3
    out = await sesion.late(**latido)
    assert out["code"] == "INVALID_HEARTBEAT"
    assert await sesion.fila() is None


async def test_ac_01_la_hora_solo_cambia_con_otro_motivo_o_con_otra_uc(sesion):
    # contract: AC-01.pre1, AC-01.post4
    await sesion.espera("uc_acceptance", waiting_detail=FRASE)
    await sesion.lleva(minutes=5)
    desde = (await sesion.fila())["waiting_since"]
    await sesion.espera("uc_acceptance", waiting_detail=FRASE)
    assert (await sesion.fila())["waiting_since"] == desde
    await sesion.espera("product_decision")
    con_otro_motivo = (await sesion.fila())["waiting_since"]
    assert con_otro_motivo > desde
    await sesion.lleva(minutes=5)
    desde = (await sesion.fila())["waiting_since"]
    await sesion.espera("product_decision", uc_id="UC-4702")
    assert (await sesion.fila())["waiting_since"] > desde


@pytest.mark.parametrize("frase", ["la contraseña del panel es girasol", "pegar la api key", "ñ" * 200 + "🟢" * 200])
async def test_ac_01_una_frase_que_no_se_puede_guardar_no_pierde_la_espera(sesion, frase):
    # contract: AC-01.pre1, AC-01.post1
    out = await sesion.espera("person_only", waiting_detail=frase)
    assert out["waiting_reason"] == "person_only" and out["waiting_detail"] is None
    assert out["waiting_detail_dropped"]
    assert frase not in json.dumps(out, ensure_ascii=False)
    fila = await sesion.fila()
    assert (fila["waiting_reason"], fila["uc_id"], fila["waiting_detail"]) == ("person_only", UC, None)
    assert fila["waiting_since"] is not None


async def test_ac_01_la_frase_solo_la_ven_los_miembros_del_proyecto(sesion, monkeypatch):
    # contract: AC-01.pre1, AC-01.post1
    await sesion.espera("uc_acceptance", waiting_detail=FRASE)
    propia = await sesion.viva()
    for vista in (propia["session"], propia["sessions"][0]):
        assert (vista["waiting_reason"], vista["waiting_detail"]) == ("uc_acceptance", FRASE)
        assert vista["waiting_text"] == f"Espera que aceptes {UC}"
    developer_id, token = sesion.ajena
    assert (await sesion.viva(token))["code"] == "PROJECT_NOT_VISIBLE"
    monkeypatch.setenv("SPECBOX_OPERATOR_DEVELOPER_IDS", developer_id)
    operador = await sesion.viva(token)
    assert operador["session"]["waiting_reason"] == operador["sessions"][0]["waiting_reason"] == "uc_acceptance"
    assert FRASE not in json.dumps(operador, ensure_ascii=False)


# ── AC-02: la espera dura hasta que continúa, se cierra o pasan 7 días ─


async def test_ac_02_sin_dar_senales_sigue_en_espera_hasta_los_siete_dias(sesion):
    # contract: AC-02.pre1, AC-02.post1
    await sesion.espera("uc_acceptance", waiting_detail=FRASE)
    await sesion.lleva(days=6, hours=23)
    desde = (await sesion.fila())["waiting_since"]
    await sesion.pool.fetchval("SELECT close_stale_sessions()")
    viva = await sesion.viva()
    assert viva["session"]["session_id"] == sesion.id and viva["session"]["stale"] is False
    assert [s["session_id"] for s in viva["sessions"]] == [sesion.id]
    for vista in (viva["session"], viva["sessions"][0]):
        assert (vista["waiting"], vista["waiting_reason"], vista["uc_id"]) == ("decision", "uc_acceptance", UC)
        assert vista["waiting_since"] == desde.isoformat()


@pytest.mark.parametrize("motivo", sorted(MOTIVOS))
async def test_ac_02_al_continuar_o_cerrarse_deja_de_esperar(sesion, motivo):
    # contract: AC-02.pre1, AC-02.post2
    await sesion.espera(motivo, waiting_detail="lo que necesita")
    await sesion.lleva(days=2)
    await sesion.late()
    fila = await sesion.fila()
    assert (fila["waiting"], fila["waiting_reason"], fila["waiting_detail"], fila["waiting_since"]) == (
        "none", None, None, None,
    )
    assert fila["ended_at"] is None
    await sesion.espera(motivo)
    await sesion.lleva(days=2)
    await sesion.late(phase="idle", ended=True)
    assert (await sesion.fila())["ended_reason"] == "closed"
    viva = await sesion.viva()
    assert viva["session"] is None and viva["sessions"] == []


async def test_ac_02_pasados_los_siete_dias_se_cierra_sin_aviso(sesion):
    # contract: AC-02.pre1, AC-02.post3
    await sesion.espera("uc_acceptance", waiting_detail=FRASE)
    await sesion.lleva(days=7, minutes=1)
    assert await sesion.pool.fetchval("SELECT close_stale_sessions()") >= 1
    fila = await sesion.fila()
    assert fila["ended_at"] is not None and fila["ended_reason"] == "expired"
    assert (fila["waiting"], fila["waiting_reason"], fila["waiting_detail"]) == ("none", None, None)
    assert await sesion.avisos("session_stopped") == []
    assert (await sesion.viva())["sessions"] == []


# ── AC-03: un solo aviso por espera, pasado un minuto ──────────────────


async def test_ac_03_una_espera_de_mas_de_un_minuto_registra_un_solo_aviso(sesion):
    # contract: AC-03.pre1, AC-03.post1
    await sesion.espera("product_decision", waiting_detail="elegir el nombre de la versión")
    await sesion.lleva(seconds=61)
    await sesion.mira_el_tablero()
    await asyncio.gather(sesion.mira_el_tablero(), sesion.mira_el_tablero())
    await sesion.espera("product_decision", waiting_detail="elegir el nombre de la versión")
    await sesion.mira_el_tablero()
    [aviso] = await sesion.avisos()
    assert (aviso["reason"], aviso["target_id"], aviso["developer_id"]) == ("product_decision", UC, sesion.developer_id)
    assert "elegir el nombre" not in json.dumps(aviso, default=str)


async def test_ac_03_una_espera_mas_corta_no_registra_ninguno(sesion):
    # contract: AC-03.pre1, AC-03.post2
    await sesion.espera("product_decision")
    await sesion.lleva(seconds=50)
    await sesion.mira_el_tablero()
    assert await sesion.avisos() == []
    await sesion.late()
    await sesion.lleva(minutes=10)
    await sesion.mira_el_tablero()
    assert await sesion.avisos() == []


async def test_ac_03_otra_espera_de_la_sesion_registra_su_aviso(sesion):
    # contract: AC-03.pre1, AC-03.post3
    for motivo, uc in (("product_decision", UC), ("uc_acceptance", "UC-4702")):
        await sesion.espera(motivo, uc_id=uc)
        await sesion.lleva(seconds=61)
        await sesion.mira_el_tablero()
        await sesion.late(uc_id=uc)
    assert [(a["reason"], a["target_id"]) for a in await sesion.avisos()] == [
        ("product_decision", UC), ("uc_acceptance", "UC-4702"),
    ]


async def test_ac_03_el_tablero_mira_cada_diez_segundos_y_sin_nada_que_avisar_no_escribe(sesion):
    # contract: AC-03.pre1, AC-03.post4
    if await sesion.pool.fetchval("SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'"):
        # Parada o en marcha: el ensayo de una migración para las tareas de su base para que no se crucen con las pruebas.
        tareas = await sesion.pool.fetch(
            "SELECT schedule FROM cron.job WHERE command ILIKE '%notify_waiting_sessions()%'"
        )
        assert [t["schedule"] for t in tareas] == ["10 seconds"]
    await sesion.espera("uc_acceptance")
    async with sesion.pool.acquire() as conn:
        prueba = conn.transaction()
        await prueba.start()
        try:
            await conn.execute("CREATE TEMP TABLE escrituras (n int)")
            await conn.execute(
                "CREATE FUNCTION pg_temp.apunta() RETURNS trigger LANGUAGE plpgsql AS "
                "$$ BEGIN INSERT INTO pg_temp.escrituras VALUES (1); RETURN NULL; END $$"
            )
            await conn.execute(
                "CREATE TRIGGER apunta AFTER INSERT ON notification_events FOR EACH STATEMENT "
                "EXECUTE FUNCTION pg_temp.apunta()"
            )
            await conn.fetchval("SELECT notify_waiting_sessions()")  # lo que dejaran otras pruebas
            await conn.execute("DELETE FROM pg_temp.escrituras")
            assert await conn.fetchval("SELECT notify_waiting_sessions()") == 0
            assert await conn.fetchval("SELECT count(*) FROM pg_temp.escrituras") == 0
        finally:
            await prueba.rollback()


# ── AC-04: lo de antes sigue como estaba ───────────────────────────────


async def test_ac_04_una_sesion_con_los_hooks_anteriores_sale_como_hasta_ahora(sesion):
    # contract: AC-04.pre1, AC-04.post1
    await sesion.late(waiting="decision")
    fila = await sesion.fila()
    for vista in ("v_live_sessions", "v_project_live_sessions"):
        leida = dict(await sesion.pool.fetchrow(f"SELECT * FROM {vista} WHERE project_id = $1", sesion.project_id))
        assert leida.pop("stale", False) is False
        assert leida == {clave: fila[clave] for clave in leida}
        assert {"session_id", "developer_id", "uc_id", "phase", "waiting", "waiting_since", "last_beat_at"} <= leida.keys()
    viva = await sesion.viva()
    for leida in (viva["session"], viva["sessions"][0]):
        assert (leida["waiting"], leida["waiting_reason"], leida["waiting_detail"]) == ("decision", None, None)
    [aviso] = await sesion.avisos()
    assert (aviso["target_id"], aviso["reason"]) == (UC, None)
    await sesion.lleva(seconds=61)
    await sesion.mira_el_tablero()
    assert len(await sesion.avisos()) == 1
    await sesion.late(waiting="permission")
    assert len(await sesion.avisos()) == 1


async def test_ac_04_sin_motivo_a_los_quince_minutos_se_da_por_terminada(sesion):
    # contract: AC-04.pre1, AC-04.post2
    await sesion.late(waiting="decision")
    await sesion.lleva(minutes=16)
    viva = await sesion.viva()
    assert viva["session"]["stale"] is True and viva["sessions"] == []
    assert await sesion.pool.fetchval("SELECT close_stale_sessions()") >= 1
    assert (await sesion.fila())["ended_reason"] == "timeout"
    assert [a["target_id"] for a in await sesion.avisos("session_stopped")] == [UC]


class BaseSinLaMigracion:
    """La base de producción hasta que se aplica la 0047: no conoce sus columnas, ni sus vistas, ni sus funciones."""

    NUEVO = re.compile(r"waiting_reason|waiting_detail|waiting_sessions")

    def __init__(self, pool) -> None:
        self._pool = pool

    def _mira(self, sql: str) -> str:
        nuevo = self.NUEVO.search(sql)
        if nuevo and re.search(rf"\b(FROM|JOIN)\s+(public\.)?\w*{nuevo[0]}", sql):
            raise asyncpg.UndefinedTableError(f'relation "{nuevo[0]}" does not exist')
        if nuevo:
            raise asyncpg.UndefinedColumnError(f'column "{nuevo[0]}" does not exist')
        return sql

    async def fetchrow(self, sql, *args):
        return await self._pool.fetchrow(self._mira(sql), *args)

    async def fetch(self, sql, *args):
        return await self._pool.fetch(self._mira(sql), *args)

    def __getattr__(self, nombre):
        return getattr(self._pool, nombre)


async def test_ac_04_con_la_base_sin_la_migracion_el_latido_se_guarda_y_se_lee_como_hasta_ahora(sesion, monkeypatch):
    # contract: AC-04.pre1, AC-04.post4
    async def base_de_antes():
        return BaseSinLaMigracion(sesion.pool)

    monkeypatch.setattr("server.db.pool.get_pool", base_de_antes)
    out = await sesion.late(waiting="decision", waiting_reason="uc_acceptance", waiting_detail=FRASE)
    assert out["success"] is True and out["waiting"] == "decision"
    assert out["waiting_reason"] is None
    fila = await sesion.fila()
    assert (fila["waiting"], fila["uc_id"], fila["waiting_reason"]) == ("decision", UC, None)
    viva = await sesion.viva()
    assert viva["session"]["waiting"] == viva["sessions"][0]["waiting"] == "decision"
    assert viva["session"]["waiting_reason"] is None


# ── AC-05: los permisos y las paradas sin motivo también avisan ────────


async def _avisa_al_minuto(sesion: Sesion, motivo: str, texto: str) -> None:
    from server.coordination.waiting import waiting_text

    await sesion.espera(motivo)
    await sesion.mira_el_tablero()
    assert await sesion.avisos() == []
    await sesion.lleva(seconds=61)
    await sesion.mira_el_tablero()
    await sesion.mira_el_tablero()
    [aviso] = await sesion.avisos()
    assert (aviso["reason"], aviso["target_id"]) == (motivo, UC)
    assert waiting_text(aviso["reason"], aviso["target_id"]) == f"{texto} en {UC}"
    assert waiting_text(aviso["reason"], None) == texto
    assert (await sesion.viva())["session"]["waiting_text"] == f"{texto} en {UC}"


async def test_un_permiso_avisa_al_minuto(sesion):
    # Caso límite 9 · contract: AC-05.pre1, AC-05.post1
    await _avisa_al_minuto(sesion, "permission", "Espera tu permiso")


async def test_parada_sin_motivo_avisa_al_minuto(sesion):
    # Caso límite 10 · contract: AC-05.pre1, AC-05.post2
    await _avisa_al_minuto(sesion, "no_reason", "Parada sin motivo")
