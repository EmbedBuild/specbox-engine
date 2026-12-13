"""UC-16205 (US-162): el CI local del engine prueba con la imagen de Postgres de producción.

Los bloques ``native`` y ``migraciones`` de ``scripts/ci-local.sh`` levantan su Postgres desechable con la misma
imagen que la base de producción (``supabase/postgres`` 17.6), en vez de ``postgres:16-alpine``. Estas pruebas lanzan el
CI de verdad en una copia de los dos scripts, con ``docker`` y ``uv`` fingidos, así que no necesitan Docker:

- la imagen es la de producción, y el DSN es el del usuario ``postgres`` en la base ``postgres``;
- casos límite aceptados en el plan de US-162:
  - «sin la imagen el CI la baja una vez y lo dice», antes de lanzar los bloques, así que la bajada no cuenta en su límite;
  - «la tarea de pg_cron no toca la base de las pruebas»: las migraciones 0027 y 0031 programan dos tareas, y la que
    cierra sesiones cada 5 minutos cambiaría filas de una prueba en marcha;
- la espera falla de verdad: si Postgres no responde, el bloque falla y no lanza las pruebas.

La prueba con la imagen real es el propio bloque ``native`` (comprueba ``cron.launch_active_jobs`` en la base).

    uv run pytest tests/test_ci_local_postgres.py
"""
from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

ENGINE = Path(__file__).resolve().parent.parent
CI = ENGINE / "scripts" / "ci-local.sh"
LIB = ENGINE / "scripts" / "ci-local" / "lib.sh"
# Con el layout anidado del ecosistema, el orquestador está dos carpetas por encima del engine.
COMPOSE_PRODUCCION = ENGINE.parent.parent / "infra" / "supabase" / "docker-compose.yml"
WORKFLOWS = [ENGINE / ".github" / "workflows" / n for n in ("native-tests.yml", "db-surface-check.yml")]

DOCKER_FINGIDO = r"""#!/bin/sh
echo "$*" >> "$FALSO_REGISTRO"
case "$1" in
  image) [ -f "$FALSO_ESTADO/imagen" ] ;;
  pull) touch "$FALSO_ESTADO/imagen" ;;
  exec)
    case "$*" in
      *pg_isready*) [ -z "$FALSO_PG_NUNCA" ] ;;
      *launch_active_jobs*) echo "${FALSO_CRON:-off}" ;;
    esac ;;
  port) echo "127.0.0.1:54999" ;;
  logs) echo "registro del Postgres fingido" ;;
esac
"""

UV_FINGIDO = r"""#!/bin/sh
echo "$* | DSN=${SPECBOX_NATIVE_DSN:-}" >> "$FALSO_UV"
"""


def _imagen_del_ci() -> str:
    m = re.search(r'CI_POSTGRES_IMAGEN="\$\{CI_POSTGRES_IMAGEN:-([^}]+)\}"', CI.read_text(encoding="utf-8"))
    assert m, "scripts/ci-local.sh fija la imagen en CI_POSTGRES_IMAGEN"
    return m.group(1)


class Copia:
    """Una copia de los dos scripts del CI con docker y uv fingidos."""

    def __init__(self, base: Path, imagen_bajada: bool = True):
        self.raiz = base / "engine"
        (self.raiz / "scripts" / "ci-local").mkdir(parents=True)
        shutil.copy(CI, self.raiz / "scripts" / "ci-local.sh")
        shutil.copy(LIB, self.raiz / "scripts" / "ci-local" / "lib.sh")
        subprocess.run(["git", "init", "-q"], cwd=self.raiz, check=True)
        self.bin = base / "bin"
        self.bin.mkdir()
        for nombre, texto in (("docker", DOCKER_FINGIDO), ("uv", UV_FINGIDO)):
            (self.bin / nombre).write_text(texto, encoding="utf-8")
            (self.bin / nombre).chmod(0o755)
        self.estado = base / "docker-estado"
        self.estado.mkdir()
        if imagen_bajada:
            (self.estado / "imagen").touch()
        self.registro = base / "docker.registro"
        self.uv = base / "uv.registro"
        self.logs = base / "registros"
        node = shutil.which("node")
        assert node, "el CI pide node en el PATH"
        self.path = f"{self.bin}:/usr/bin:/bin:/usr/sbin:{Path(node).parent}"

    def ci(self, *bloques: str, **entorno: str) -> subprocess.CompletedProcess:
        env = {
            "PATH": self.path,
            "HOME": str(self.raiz),
            "CI_LOCAL_LOGS": str(self.logs),
            "FALSO_REGISTRO": str(self.registro),
            "FALSO_ESTADO": str(self.estado),
            "FALSO_UV": str(self.uv),
            **entorno,
        }
        return subprocess.run(
            ["bash", "scripts/ci-local.sh", *bloques], cwd=self.raiz, env=env,
            capture_output=True, text=True, check=False, timeout=120,
        )

    def docker(self) -> list[str]:
        return self.registro.read_text(encoding="utf-8").splitlines() if self.registro.exists() else []

    def llamadas_uv(self) -> list[str]:
        """Lo que se lanza con uv run (el bloque dependencias, que native necesita, hace antes su uv sync)."""
        lineas = self.uv.read_text(encoding="utf-8").splitlines() if self.uv.exists() else []
        return [ln for ln in lineas if ln.startswith("run ")]

    def estado_de(self, bloque: str) -> str:
        return (self.logs / f"{bloque}.estado").read_text(encoding="utf-8").strip()

    def log_de(self, bloque: str) -> str:
        return (self.logs / f"{bloque}.log").read_text(encoding="utf-8")


def _arranques(copia: Copia) -> list[str]:
    return [ln for ln in copia.docker() if ln.startswith("run ")]


def _borrado_tras_arrancar(copia: Copia) -> bool:
    llamadas = copia.docker()
    desde = llamadas.index(_arranques(copia)[0])
    return any(ln.startswith("rm -f ci-engine-native-") for ln in llamadas[desde:])


def test_la_imagen_es_la_de_produccion(tmp_path):
    copia = Copia(tmp_path)
    r = copia.ci("native")
    assert r.returncode == 0, r.stdout + r.stderr
    imagen = _imagen_del_ci()
    assert imagen == "supabase/postgres:17.6.1.136"
    [arranque] = _arranques(copia)
    assert f" {imagen} " in f"{arranque} ", arranque
    assert "postgres:16" not in arranque
    # La orden de la imagen, sin cambiarla, y sus puertos solo en 127.0.0.1.
    assert re.search(re.escape(imagen) + r" postgres -D /etc/postgresql\b", arranque), arranque
    assert "-p 127.0.0.1::5432" in arranque
    # Las pruebas hablan con el usuario postgres en la base postgres, la de producción.
    dsn = {ln.split("DSN=", 1)[1] for ln in copia.llamadas_uv()}
    assert dsn == {"postgresql://postgres:specbox_dev_only@127.0.0.1:54999/postgres"}, dsn
    assert any("pytest -m native_db" in ln for ln in copia.llamadas_uv())
    assert _borrado_tras_arrancar(copia), "el contenedor se borra al acabar"


def test_la_misma_etiqueta_en_el_ci_los_workflows_y_produccion():
    imagen = _imagen_del_ci()
    for wf in WORKFLOWS:
        texto = wf.read_text(encoding="utf-8")
        assert imagen in texto, f"{wf.name} no usa {imagen}"
        assert "postgres:16" not in texto, wf.name
        assert re.search(r"^on:\n  workflow_dispatch:\n\n", texto, re.MULTILINE), f"{wf.name} solo se lanza a mano"
        assert "cron.launch_active_jobs=off" in texto, wf.name
    # Fuera del orquestador (el engine clonado solo) no hay composición de producción con la que comparar.
    if COMPOSE_PRODUCCION.exists():
        etiquetas = re.findall(r"image:\s*(supabase/postgres:\S+)", COMPOSE_PRODUCCION.read_text(encoding="utf-8"))
        assert etiquetas == [imagen], etiquetas


def test_sin_la_imagen_el_ci_la_baja_una_vez_y_lo_dice(tmp_path):
    """Caso límite: sin la imagen el CI la baja una vez y lo dice, antes de lanzar los bloques."""
    copia = Copia(tmp_path, imagen_bajada=False)
    r = copia.ci("native", "migraciones")
    assert r.returncode == 0, r.stdout + r.stderr
    llamadas = copia.docker()
    bajadas = [ln for ln in llamadas if ln.startswith("pull ")]
    assert len(bajadas) == 1, bajadas
    assert _imagen_del_ci() in bajadas[0]
    # Antes de arrancar ningún Postgres, y antes de lanzar los bloques: la bajada no cuenta en su límite de tiempo.
    assert llamadas.index(bajadas[0]) < min(llamadas.index(a) for a in _arranques(copia))
    assert len(_arranques(copia)) == 2
    aviso = f"Bajando {_imagen_del_ci()}"
    assert aviso in r.stdout, r.stdout
    assert r.stdout.index(aviso) < r.stdout.index("▶ native")
    # Con la imagen ya bajada, ni la baja ni lo dice.
    copia.registro.unlink()
    r = copia.ci("native")
    assert r.returncode == 0, r.stdout + r.stderr
    assert not [ln for ln in copia.docker() if ln.startswith("pull ")]
    assert "Bajando" not in r.stdout


def test_sin_poder_bajar_la_imagen_el_ci_se_para(tmp_path):
    copia = Copia(tmp_path, imagen_bajada=False)
    (copia.bin / "docker").write_text(DOCKER_FINGIDO.replace('pull) touch "$FALSO_ESTADO/imagen" ;;', "pull) exit 1 ;;"),
                                      encoding="utf-8")
    r = copia.ci("native")
    assert r.returncode == 2, r.stdout + r.stderr
    assert "no se pudo bajar" in r.stderr
    assert not _arranques(copia)
    assert (copia.logs / "fin").read_text(encoding="utf-8").startswith("fallo")


def test_la_espera_falla_de_verdad(tmp_path):
    copia = Copia(tmp_path)
    r = copia.ci("native", FALSO_PG_NUNCA="1", CI_POSTGRES_ESPERA="2")
    assert r.returncode != 0, r.stdout + r.stderr
    assert copia.estado_de("native").startswith("fallo")
    assert "Postgres no respondió en 2 s" in copia.log_de("native")
    assert not copia.llamadas_uv(), "sin Postgres no se lanza ninguna prueba"
    assert _borrado_tras_arrancar(copia), "y el contenedor se borra"


def test_la_tarea_de_pg_cron_no_toca_la_base_de_las_pruebas(tmp_path):
    """Caso límite: la tarea de pg_cron no toca la base de las pruebas.

    El Postgres arranca con ``cron.launch_active_jobs=off``: las tareas quedan programadas, como en producción, pero
    pg_cron no lanza ninguna. Si la base no lo confirma, el bloque falla antes de las pruebas.
    """
    copia = Copia(tmp_path)
    r = copia.ci("native", "migraciones")
    assert r.returncode == 0, r.stdout + r.stderr
    for arranque in _arranques(copia):
        assert arranque.endswith(" -c cron.launch_active_jobs=off"), arranque
    comprobaciones = [ln for ln in copia.docker() if ln.startswith("exec ") and "launch_active_jobs" in ln]
    assert len(comprobaciones) == 2, comprobaciones
    # Si la base dijera que sí las lanza, el bloque falla y no corre ninguna prueba.
    otra = Copia(tmp_path / "otra")
    r = otra.ci("native", FALSO_CRON="on")
    assert r.returncode != 0, r.stdout + r.stderr
    assert "pg_cron lanzaría sus tareas" in otra.log_de("native")
    assert not otra.llamadas_uv()
