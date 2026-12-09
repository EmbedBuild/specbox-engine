#!/usr/bin/env bash
# shellcheck disable=SC2329  # mutacion() la llama ci_correr del estándar ci-local
# Bloque «mutacion» del CI local (SpecBox, UC-14802): las pruebas prueban.
#
# Muta solo el código que cambia la rama (`specbox mutar`): Stryker para TS/JS, mutmut para Python e
# Infection para PHP (UC-15302), con todos los núcleos. Queda en rojo si sobrevive un mutante en las
# líneas cambiadas, con su fichero y su línea; sin código cambiado dice «nada que mutar» y termina en menos
# de 5 s. El código de un lenguaje sin mutador (Go, Dart, Ruby, Java…) lo deja en aviso, nunca en verde, y
# la línea de resumen nombra el lenguaje («aviso: sin comprobar: sin mutador para Go, Dart…», UC-15301).
# No son código que mutar las pruebas, la documentación, la configuración, lo generado, las plantillas
# (.blade.php, .html), los estilos, el shell ni el SQL. Para un mutante equivalente se desactiva esa línea
# con su motivo al lado:
#   // Stryker disable next-line all: <motivo>      (TS/JS)
#   # pragma: no mutate: <motivo>                   (Python)
#   /** @infection-ignore-all <motivo> */           (PHP; también en un comentario //)
#
# PHP (UC-15302): Infection del proyecto (vendor/bin/infection, con pcov o Xdebug) y su configuración
# (infection.json5, infection.json o sus .dist), con --git-diff-lines desde el merge-base: solo lo
# cambiado, y lo que su source.directories deja fuera no se muta. Infection solo ve lo que da git diff: un
# PHP nuevo sin `git add` deja el bloque en aviso. Un PHP renombrado y editado se muta entero (cuentan sus
# líneas cambiadas): Infection corre con diff.renames=false en GIT_CONFIG_COUNT, GIT_CONFIG_KEY_0 y
# GIT_CONFIG_VALUE_0. PHP es `php` del PATH o la orden de SPECBOX_PHP, que se lanza con los argumentos de
# Infection detrás. Con PHP en Docker hay que montar la raíz del repositorio (git la necesita), entrar en
# la carpeta del proyecto y pasar esas variables (si no, un renombrado deja el bloque en aviso):
#   SPECBOX_PHP='docker run --rm --user "$(id -u):$(id -g)" -v "$(git rev-parse --show-toplevel)":/repo
#     -w "/repo/$(git rev-parse --show-prefix)" -e LARAVEL_PARALLEL_TESTING
#     -e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0 <imagen> php'
# En una copia de trabajo (git worktree), monta también la carpeta común de git en su misma ruta:
#   -v "$(git rev-parse --path-format=absolute --git-common-dir)":"$(git rev-parse --path-format=absolute --git-common-dir)"
# Laravel: sin LARAVEL_PARALLEL_TESTING=1 (o si no llega al contenedor: -e LARAVEL_PARALLEL_TESTING),
# Infection corre con 1 hilo y el informe lo dice; con ella, un hilo por núcleo, y Laravel da a cada uno su
# base de pruebas por su TEST_TOKEN (el usuario de la base necesita poder crearlas). SPECBOX_INFECTION_OPCIONES
# añade opciones a Infection (p. ej. --skip-initial-tests --coverage=<carpeta> para reutilizar la cobertura
# del bloque de pruebas). Cada mutante lanza solo las pruebas que pasan por su línea (UC-15601,
# --only-covering-test-cases); SPECBOX_INFECTION_FICHEROS_ENTEROS=1 vuelve a los ficheros de prueba enteros.
# El MSI mínimo del proyecto no decide: decide lo cambiado.
#
# En un scripts/ci-local.sh del estándar ci-local v1:
#   . "$ROOT/scripts/ci-local/bloque-mutacion.sh"
#   CI_BLOQUES="… mutacion"
#   ci_correr mutacion & P_MUTACION=$!
# Fuera del estándar, desde la raíz del repositorio: bash bloque-mutacion.sh [--base <rama>] [opciones de
# `specbox mutar`]. Sale con 0 (verde o nada que mutar), 1 (rojo) o 3 (aviso: sin comprobar; nunca verde).
#
# Necesita la CLI de SpecBox 6.56.0 o posterior: SPECBOX_CLI=<ruta>, la del proyecto
# (node_modules/.bin/specbox) o `specbox` en el PATH. Antes de mutar le pregunta su contrato
# (`specbox _capacidades`, UC-15304): una CLI que no lo tiene (la 6.55 daba «nada que mutar» en verde con PHP
# cambiado), con un contrato anterior o con una respuesta que no se entiende deja el bloque en aviso, nunca en
# verde. Las herramientas se resuelven desde el proyecto: @stryker-mutator/core (y su runner, p. ej.
# @stryker-mutator/vitest-runner) en sus devDependencies, mutmut ≥ 3.10 en su Python (o
# SPECBOX_MUTMUT_PYTHON) e infection/infection en su composer.json (require-dev). CI_MUTAR_BASE cambia la
# rama base; SPECBOX_MUTAR_CONCURRENCIA, los procesos.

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
  # El contrato de la CLI (2: un lenguaje sin mutador queda «sin comprobar» y el PHP se muta con Infection;
  # 3: un mutante de PHP que llega al tiempo máximo se repasa antes de darlo por muerto, UC-15602). Una CLI sin
  # la orden responde unknown_command; cualquier cosa que no sea un 3 o más, aviso.
  local contrato
  # `|| true`: con set -e y pipefail, la salida 1 de una CLI antigua no puede tumbar el bloque (sería rojo, no aviso).
  contrato="$({ "${SPECBOX_CLI_ORDEN[@]}" _capacidades </dev/null 2>/dev/null || true; } \
    | sed -n 's/.*"mutar":\([0-9][0-9]*\).*/\1/p' | head -n 1)"
  if [ -z "$contrato" ] || [ "$contrato" -lt 3 ]; then
    echo "Sin comprobar: la CLI de SpecBox (${SPECBOX_CLI_ORDEN[*]}) no es la 6.57.0 o posterior: no garantiza el"
    echo "«sin comprobar» de los lenguajes sin mutador, ni muta PHP repasando los mutantes que llegan al tiempo máximo."
    echo "Actualízala (npm i -g specbox) o da SPECBOX_CLI=<ruta>."
    echo "aviso: sin comprobar: la CLI de SpecBox no es la 6.57.0 o posterior" >"$resumen"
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
