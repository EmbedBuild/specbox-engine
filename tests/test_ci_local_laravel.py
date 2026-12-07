"""UC-15304: la plantilla de CI local de Laravel (templates/ci-local/laravel/).

Casos límite aceptados en el plan:
- dos copias no comparten contenedores (dos worktrees del mismo proyecto pasan la CI a la vez);
- sin Dockerfile de producción el bloque imagen queda saltado (ni fallo ni verde falso);
- shellcheck sin avisos y ruta con espacios;
- el contenedor corre con el usuario de la máquina (vendor/ y coverage/ no quedan de root).

La prueba de verdad (AC-05, los cinco bloques en verde sobre un Laravel 12 recién creado con PostgreSQL) es
manual y su recibo está en el tablero; estas no necesitan Docker.

    uv run pytest tests/test_ci_local_laravel.py
"""
from __future__ import annotations

import fnmatch
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ENGINE = Path(__file__).resolve().parent.parent
PLANTILLA = ENGINE / "templates" / "ci-local" / "laravel"
SCRIPT = PLANTILLA / "ci-local.sh"


def _proyecto(base: Path, nombre: str, produccion: bool = False) -> Path:
    """Un proyecto con la plantilla puesta como dice su README (scripts/ y scripts/ci-local/)."""
    raiz = base / nombre
    (raiz / "scripts" / "ci-local").mkdir(parents=True)
    shutil.copy(SCRIPT, raiz / "scripts" / "ci-local.sh")
    shutil.copy(ENGINE / "scripts" / "ci-local" / "lib.sh", raiz / "scripts" / "ci-local" / "lib.sh")
    shutil.copy(ENGINE / "templates" / "ci-local" / "bloque-mutacion.sh", raiz / "scripts" / "ci-local")
    shutil.copy(PLANTILLA / "Dockerfile.ci", raiz)
    if produccion:
        shutil.copy(PLANTILLA / "Dockerfile.produccion", raiz)
    subprocess.run(["git", "init", "-q"], cwd=raiz, check=True)
    return raiz


def _ci(raiz: Path, *args: str, logs: Path | None = None) -> subprocess.CompletedProcess:
    env = {"PATH": "/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin", "HOME": str(raiz)}
    if logs is not None:
        env["CI_LOCAL_LOGS"] = str(logs)
    return subprocess.run(
        ["bash", "scripts/ci-local.sh", *args], cwd=raiz, env=env, capture_output=True, text=True, check=False,
    )


def test_dos_copias_no_comparten_contenedores(tmp_path):
    uno = _ci(_proyecto(tmp_path, "copia uno"), "--nombres")
    dos = _ci(_proyecto(tmp_path, "copia dos"), "--nombres")
    assert uno.returncode == 0 and dos.returncode == 0, uno.stderr + dos.stderr

    def nombres(salida: str) -> set[str]:
        return {n for linea in salida.splitlines() for n in linea.split(": ", 1)[1].split()}

    a, b = nombres(uno.stdout), nombres(dos.stdout)
    assert len(a) == len(b) == 9  # 2 imágenes, 3 redes y 4 contenedores
    assert not a & b, a & b
    # Docker solo acepta minúsculas, cifras y . _ - (y «:» para la etiqueta de la imagen).
    for nombre in a | b:
        assert re.fullmatch(r"[a-z0-9][a-z0-9_.-]*(:[a-z0-9_.-]+)?", nombre), nombre


def test_sin_dockerfile_de_produccion_el_bloque_imagen_queda_saltado(tmp_path):
    raiz = _proyecto(tmp_path, "sin produccion")
    logs = tmp_path / "registros"
    r = _ci(raiz, "imagen", logs=logs)  # sin Docker: el bloque ni se lanza
    assert r.returncode == 0, r.stdout + r.stderr
    assert "imagen (saltado: sin Dockerfile.produccion)" in r.stdout
    assert (logs / "imagen.estado").read_text(encoding="utf-8").strip() == "saltado 0 sin Dockerfile.produccion"
    assert "fallo" not in (logs / "fin").read_text(encoding="utf-8")


def test_con_dockerfile_de_produccion_imagen_pide_docker(tmp_path):
    """El contrario: con Dockerfile.produccion el bloque corre, y sin Docker la CI se para y lo dice."""
    raiz = _proyecto(tmp_path, "con produccion", produccion=True)
    r = subprocess.run(
        ["bash", "scripts/ci-local.sh", "imagen"], cwd=raiz, capture_output=True, text=True, check=False,
        env={"PATH": "/usr/bin:/bin", "HOME": str(raiz), "CI_LOCAL_LOGS": str(tmp_path / "registros")},
    )
    if shutil.which("docker", path="/usr/bin:/bin"):
        pytest.skip("hay un docker en /usr/bin: la prueba necesita una máquina sin él en ese PATH")
    assert r.returncode == 2
    assert "Docker no responde" in r.stderr


def test_shellcheck_sin_avisos_y_ruta_con_espacios(tmp_path):
    raiz = _proyecto(tmp_path, "ruta con espacios y acentos ñ")
    assert subprocess.run(["bash", "-n", "scripts/ci-local.sh"], cwd=raiz, check=False).returncode == 0
    shellcheck = shutil.which("shellcheck")
    if not shellcheck:
        pytest.skip("shellcheck no está instalado (brew install shellcheck)")
    r = subprocess.run([shellcheck, "-x", "scripts/ci-local.sh"], cwd=raiz, capture_output=True, text=True, check=False)
    assert r.returncode == 0, r.stdout
    # Y la ruta con espacios funciona de verdad: la librería y el bloque de mutación se cargan.
    assert _ci(raiz, "--lista").stdout.split() == ["secretos", "calidad", "pruebas", "mutacion", "imagen"]


def test_el_contenedor_corre_con_el_usuario_de_la_maquina():
    texto = SCRIPT.read_text(encoding="utf-8")
    # Toda orden que corre en la imagen de CI (la que escribe vendor/ y coverage/ en el proyecto) lleva --user.
    lanzamientos = [ln for ln in texto.splitlines() if re.search(r"docker run\b", ln) and "--detach" not in ln]
    assert lanzamientos, "la plantilla lanza la imagen de CI"
    for linea in lanzamientos:
        assert re.search(r"--user \"?\$\(id -u\):\$\(id -g\)", linea), linea
    ci = (PLANTILLA / "Dockerfile.ci").read_text(encoding="utf-8")
    assert "HOME=/tmp" in ci and "COMPOSER_HOME=/tmp/composer" in ci  # el usuario de la máquina no tiene carpeta
    produccion = (PLANTILLA / "Dockerfile.produccion").read_text(encoding="utf-8")
    assert re.search(r"^USER laravel$", produccion, re.MULTILINE)


def test_hallazgo_4_la_imagen_de_produccion_no_lleva_credenciales_ni_la_base_local():
    """Hallazgo 4 de la revisión por riesgo de US-153: `COPY . .` no mete en la imagen auth.json (credenciales de
    Composer), la base SQLite que crea `composer create-project` ni .npmrc; y si el constructor no lee
    Dockerfile.produccion.dockerignore (DOCKER_BUILDKIT=0), la etapa de dependencias los borra antes de que pasen a
    la imagen final."""
    ignora = [
        ln.strip() for ln in (PLANTILLA / "Dockerfile.produccion.dockerignore").read_text(encoding="utf-8").splitlines()
        if ln.strip() and not ln.lstrip().startswith("#")
    ]
    for ruta in (".env", ".env.produccion", "auth.json", ".npmrc", "database/database.sqlite",
                 "database/database.sqlite-journal"):
        assert any(fnmatch.fnmatchcase(ruta, patron) for patron in ignora), ruta

    produccion = (PLANTILLA / "Dockerfile.produccion").read_text(encoding="utf-8")
    dependencias = produccion.split("AS dependencias", 1)[1].split("AS produccion", 1)[0]
    tras_copiar = dependencias.split("COPY . .", 1)[1]
    borrado = re.search(r"\brm -f ([^\n\\&]+)", tras_copiar)
    assert borrado, "la etapa de dependencias borra los secretos tras COPY . ."
    for ruta in (".env", ".env.*", "auth.json", ".npmrc", "database/*.sqlite*"):
        assert ruta in borrado.group(1).split(), ruta


def test_el_readme_nombra_ficheros_que_existen():
    readme = (PLANTILLA / "README.md").read_text(encoding="utf-8")
    for ruta in re.findall(r"\$ENGINE/([\w./-]+)", readme):
        assert (ENGINE / ruta).exists(), ruta
    for nombre in re.findall(r"\{([^}]+)\}", readme.split("```bash", 2)[1].split("```")[0]):
        for fichero in nombre.split(","):
            assert (PLANTILLA / fichero).exists(), fichero
