#!/usr/bin/env bash
# shellcheck disable=SC2329  # mutacion() la llama ci_correr del estándar ci-local
# Bloque «mutacion» del CI local (SpecBox, UC-14802): las pruebas prueban.
#
# Muta solo el código que cambia la rama (`specbox mutar`): Stryker para TS/JS y mutmut para Python, con
# todos los núcleos. Queda en rojo si sobrevive un mutante en las líneas cambiadas, con su fichero y su
# línea; sin código cambiado dice «nada que mutar» y termina en menos de 5 s. El código de un lenguaje sin
# mutador (Go, Dart, PHP, Ruby, Java…) lo deja en aviso, nunca en verde, y la línea de resumen nombra el
# lenguaje («aviso: sin comprobar: sin mutador para Go, Dart…», UC-15301). No son código que mutar las
# pruebas, la documentación, la configuración, lo generado, las plantillas (.blade.php, .html), los
# estilos, el shell ni el SQL. Para un mutante equivalente se desactiva esa línea con su motivo al lado:
#   // Stryker disable next-line all: <motivo>      (TS/JS)
#   # pragma: no mutate: <motivo>                   (Python)
#
# En un scripts/ci-local.sh del estándar ci-local v1:
#   . "$ROOT/scripts/ci-local/bloque-mutacion.sh"
#   CI_BLOQUES="… mutacion"
#   ci_correr mutacion & P_MUTACION=$!
# Fuera del estándar, desde la raíz del repositorio: bash bloque-mutacion.sh [--base <rama>] [opciones de
# `specbox mutar`]. Sale con 0 (verde o nada que mutar), 1 (rojo) o 3 (aviso: sin comprobar; nunca verde).
#
# Necesita la CLI de SpecBox: SPECBOX_CLI=<ruta>, la del proyecto (node_modules/.bin/specbox) o `specbox`
# en el PATH. Las herramientas se resuelven desde el proyecto: @stryker-mutator/core (y su runner, p. ej.
# @stryker-mutator/vitest-runner) en sus devDependencies, y mutmut ≥ 3.10 en su Python (o
# SPECBOX_MUTMUT_PYTHON). CI_MUTAR_BASE cambia la rama base; SPECBOX_MUTAR_CONCURRENCIA, los procesos.

_specbox_cli() { # deja en SPECBOX_CLI_ORDEN la orden de la CLI, o falla
  local raiz
  raiz="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
  if [ -n "${SPECBOX_CLI:-}" ]; then
    case "$SPECBOX_CLI" in
      *.mjs | *.js) SPECBOX_CLI_ORDEN=(node "$SPECBOX_CLI") ;;
      *) SPECBOX_CLI_ORDEN=("$SPECBOX_CLI") ;;
    esac
  elif [ -x "$raiz/node_modules/.bin/specbox" ]; then
    SPECBOX_CLI_ORDEN=("$raiz/node_modules/.bin/specbox")
  elif command -v specbox >/dev/null 2>&1; then
    SPECBOX_CLI_ORDEN=(specbox)
  else
    return 1
  fi
}

mutacion() {
  local resumen="${CI_DIR:-${TMPDIR:-/tmp}}/mutacion.resumen" base=()
  [ -n "${CI_MUTAR_BASE:-}" ] && base=(--base "$CI_MUTAR_BASE")
  if ! _specbox_cli; then
    echo "Sin comprobar: falta la CLI de SpecBox (npm i -g specbox, o SPECBOX_CLI=<ruta>)."
    echo "aviso: sin comprobar: falta la CLI de SpecBox" >"$resumen"
    return 3
  fi
  # ${base[@]+…}: con `set -u`, el bash 3.2 de macOS da por no definida una lista vacía.
  ci_paso "Mutación de lo cambiado" "${SPECBOX_CLI_ORDEN[@]}" mutar ${base[@]+"${base[@]}"} --summary "$resumen" "$@"
  case $? in
    0) return 0 ;;
    2) return 3 ;; # sin comprobar: aviso, nunca verde
    *) return 1 ;;
  esac
}

# Fuera del estándar ci-local: el mismo bloque, sin su librería.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  declare -F ci_paso >/dev/null || ci_paso() {
    echo "── $1"
    shift
    "$@"
  }
  mutacion "$@"
  exit $?
fi
