"""Toda prueba que se salta sin Postgres lleva la marca ``native_db``.

El CI local reparte las pruebas en dos bloques: ``python`` (``-m "not native_db"``), sin base, y
``native`` (``-m native_db``), contra un Postgres desechable. Una prueba que necesita la base y no
lleva la marca cae en el primero, se salta y no se ejecuta en ninguno: el CI sale en verde sin
haberla pasado. Les ocurrió a 20 pruebas de 12 ficheros, que tomaban la guarda ``pg`` de otro
fichero de pruebas en lugar de importar ``tests/_native_db.py``.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]

#: Un puerto en el que no escucha nadie: las guardas ven que no hay base, la haya o no en la máquina.
SIN_POSTGRES = "postgresql://nadie:nadie@127.0.0.1:1/nada"

#: Recolecta sin ejecutar y da las pruebas con la guarda de Postgres y, de ellas, las que no llevan la marca.
RECOLECTAR = """
import json
import sys

import pytest


class Guardas:
    def pytest_collection_finish(self, session):
        con_guarda = [
            item
            for item in session.items
            if any("Postgres not reachable" in str(m.kwargs.get("reason")) for m in item.iter_markers("skipif"))
        ]
        datos = {
            "con_guarda": len(con_guarda),
            "sin_marca": [item.nodeid for item in con_guarda if item.get_closest_marker("native_db") is None],
        }
        with open(sys.argv[1], "w", encoding="utf-8") as salida:
            json.dump(datos, salida)


sys.exit(pytest.main(["--collect-only", "-q", "-p", "no:cacheprovider", "tests"], plugins=[Guardas()]))
"""


def test_las_pruebas_que_se_saltan_sin_postgres_llevan_la_marca_native_db(tmp_path):
    salida = tmp_path / "guardas.json"
    hecho = subprocess.run(
        [sys.executable, "-c", RECOLECTAR, str(salida)],
        cwd=RAIZ,
        env={**os.environ, "SPECBOX_NATIVE_DSN": SIN_POSTGRES},
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert hecho.returncode == 0, hecho.stdout[-2000:] + hecho.stderr[-2000:]
    datos = json.loads(salida.read_text(encoding="utf-8"))

    assert datos["con_guarda"] > 0, "ninguna prueba lleva la guarda de Postgres: ¿ha cambiado su texto?"
    assert datos["sin_marca"] == [], (
        f"{len(datos['sin_marca'])} pruebas se saltan sin Postgres y no llevan la marca native_db: "
        "no se ejecutan en ningún bloque del CI"
    )
