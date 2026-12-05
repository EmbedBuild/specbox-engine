"""Lanza mutmut sobre los ficheros que cambia la rama y deja un informe en JSON (UC-14802).

Lo usa `specbox mutar` con el Python del proyecto (el que tiene mutmut 3.10 o posterior):

    python mutar-mutmut.py '{"only_mutate": [...], "mutants_dir": "...", "max_children": N, "informe": "..."}'

mutmut solo lee su configuración del pyproject.toml o del setup.cfg de la carpeta, así que este guion
la envuelve en memoria para limitar la mutación a esos ficheros y llevar su carpeta de trabajo a
`.quality/mutacion/`, sin tocar los ficheros del proyecto. Lo demás (source_paths, pruebas, tiempos)
es lo que diga el proyecto.

Sale con 0 si deja el informe, aunque sobrevivan mutantes: el veredicto lo da `specbox mutar`. Sale
con 2 si mutmut no puede mutar (sin mutmut, configuración que no sirve, pruebas en rojo sin mutar).
"""

import json
import shutil
import sys
import traceback
from pathlib import Path


def _falla(motivo: str, detalle: str = "") -> None:
    sys.stderr.write(json.dumps({"motivo": motivo, "detalle": detalle[-4000:]}) + "\n")
    sys.exit(2)


def _envolver_configuracion(opciones: dict) -> None:
    import mutmut.configuration as configuracion

    original = configuracion._config_reader

    def lector():
        leer = original()

        def leer_con_opciones(clave, defecto):
            if clave in opciones:
                return opciones[clave]
            return leer(clave, defecto)

        return leer_con_opciones

    configuracion._config_reader = lector


def _primera_linea_mutada(diff: str) -> str:
    for linea in diff.splitlines():
        if linea.startswith("+") and not linea.startswith("+++"):
            return linea[1:].strip()
    return ""


def main() -> None:
    if len(sys.argv) != 2:
        _falla("uso", "python mutar-mutmut.py '<opciones en JSON>'")
    entrada = json.loads(sys.argv[1])
    ficheros = [str(f) for f in entrada["only_mutate"]]
    carpeta = Path(entrada["mutants_dir"])
    informe = Path(entrada["informe"])

    try:
        import mutmut  # noqa: F401
        from mutmut.stats import status_by_exit_code
    except ImportError as error:
        _falla("sin mutmut", str(error))

    # Carpeta limpia en cada ejecución: el veredicto no depende de una ejecución anterior.
    shutil.rmtree(carpeta, ignore_errors=True)
    _envolver_configuracion({"only_mutate": ficheros, "mutants_dir": str(carpeta)})

    from mutmut.__main__ import cli

    try:
        cli.main(args=["run", "--max-children", str(entrada.get("max_children", 1))], standalone_mode=False)
    except SystemExit as salida:
        if salida.code not in (0, None):
            _falla("mutmut no terminó", f"código {salida.code}")
    except FileNotFoundError as error:
        _falla("sin código que mutar", str(error))
    except Exception:  # noqa: BLE001 — cualquier fallo de mutmut deja el bloque sin comprobar, nunca en verde
        _falla("mutmut no terminó", traceback.format_exc())

    from mutmut.mutation.diff_apply import get_diff_for_mutant

    mutantes = []
    sin_generar = []
    for fichero in ficheros:
        meta = carpeta / f"{fichero}.meta"
        if not meta.exists():
            sin_generar.append(fichero)
            continue
        datos = json.loads(meta.read_text("utf-8"))
        tramos = datos.get("source_span_by_key", {})
        for clave, codigo in datos.get("exit_code_by_key", {}).items():
            estado = status_by_exit_code[codigo]
            tramo = tramos.get(clave) or [0, 0, 0, 0]
            que = ""
            if estado != "killed":
                try:
                    que = _primera_linea_mutada(get_diff_for_mutant(clave, path=fichero))
                except Exception:  # noqa: BLE001 — sin la línea mutada el informe sigue valiendo
                    que = ""
            mutantes.append(
                {
                    "fichero": fichero,
                    "nombre": clave,
                    "estado": estado,
                    "desde": tramo[0],
                    "hasta": tramo[2] or tramo[0],
                    "que": que,
                }
            )

    informe.parent.mkdir(parents=True, exist_ok=True)
    informe.write_text(
        json.dumps({"mutantes": mutantes, "sin_generar": sin_generar}, ensure_ascii=False, indent=2) + "\n",
        "utf-8",
    )


if __name__ == "__main__":
    main()
