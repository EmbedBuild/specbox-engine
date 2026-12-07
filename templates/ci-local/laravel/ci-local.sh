#!/usr/bin/env bash
# shellcheck disable=SC2034,SC2329  # CI_* las lee scripts/ci-local/lib.sh; las funciones de bloque las llama ci_correr
# scripts/ci-local.sh [bloques…] [--lista] [--nombres]
# CI local de un proyecto Laravel (plantilla de SpecBox, UC-15304), estándar ci-local v1: la CI entera en esta
# máquina, todo en Docker. La máquina necesita Docker, gitleaks y Node (la CLI de SpecBox del bloque mutacion);
# PHP y Composer, no. Instalación y requisitos del proyecto: README.md de la plantilla.
#   secretos  gitleaks sobre el árbol y la historia (falsos positivos ya revisados: scripts/ci-local.gitleaksignore)
#   calidad   composer validate --strict, Pint (pint --test) y PHPStan con Larastan (phpstan.neon)
#   pruebas   php artisan test con cobertura (pcov) contra un PostgreSQL de usar y tirar; deja en coverage/infection
#             la cobertura y el junit que reutiliza mutacion (CI_COBERTURA_MIN: mínimo de líneas, opcional)
#   mutacion  `specbox mutar` (Infection) sobre las líneas de PHP que cambia la rama, contra su propio PostgreSQL;
#             con LARAVEL_PARALLEL_TESTING=1 (por defecto) un hilo por núcleo, cada uno con su base. Rojo con un
#             mutante vivo en una línea cambiada; aviso («sin comprobar») si no se puede comprobar, nunca verde
#   imagen    Dockerfile.produccion construida y arrancada contra un PostgreSQL de usar y tirar: migra, no corre
#             como root y GET /up responde. Sin Dockerfile.produccion queda «saltado», con su motivo
# Van a la vez salvo mutacion, que va detrás de pruebas. La imagen de CI (Dockerfile.ci) y `composer install` los
# prepara el primero de calidad o pruebas que llega; el otro lo espera.
# Contenedores, redes e imágenes llevan una huella de la ruta de esta copia: dos copias (o worktrees) del mismo
# proyecto pasan el CI a la vez sin pisarse. --nombres los enseña (para borrarlos a mano si hiciera falta).
# Avance: bash scripts/ci-local/lib.sh estado
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=scripts/ci-local/lib.sh
. "$ROOT/scripts/ci-local/lib.sh"
# shellcheck source=scripts/ci-local/bloque-mutacion.sh
. "$ROOT/scripts/ci-local/bloque-mutacion.sh"

# CI_NOMBRE="Mi API"   # por defecto, el nombre de la carpeta
CI_BLOQUES="secretos calidad pruebas mutacion imagen"
CI_DOCKER="calidad pruebas mutacion imagen"
CI_NECESITA_mutacion="pruebas"
CI_PASOS_mutacion=3
CI_LIMITE_calidad=1200
CI_LIMITE_pruebas=1800
CI_LIMITE_mutacion=1800
CI_LIMITE_imagen=1200

CI_POSTGRES_IMAGEN="${CI_POSTGRES_IMAGEN:-postgres:17}"
HUELLA="$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)"
IMAGEN="specbox-laravel-ci:$HUELLA"
RED="specbox-laravel-ci-$HUELLA"
PG="specbox-laravel-ci-pg-$HUELLA"
RED_MUT="specbox-laravel-ci-mut-$HUELLA"
PG_MUT="specbox-laravel-ci-mut-pg-$HUELLA"
IMAGEN_PROD="specbox-laravel-prod:$HUELLA"
RED_PROD="specbox-laravel-ci-prod-$HUELLA"
PG_PROD="specbox-laravel-ci-prod-pg-$HUELLA"
APP_PROD="specbox-laravel-ci-prod-app-$HUELLA"
COBERTURA="coverage/infection"

ci_argumento() {
  case "$1" in
    --nombres)
      printf '%s\n' "imagen de CI: $IMAGEN" "imagen de producción: $IMAGEN_PROD" \
        "redes: $RED $RED_MUT $RED_PROD" "contenedores: $PG $PG_MUT $PG_PROD $APP_PROD"
      exit 0
      ;;
  esac
  return 1
}

# Con un worktree, git guarda la historia fuera de la copia: se monta en su misma ruta para que git funcione
# dentro del contenedor (Infection compara la rama con su base).
GIT_COMUN="$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
case "$GIT_COMUN" in
  "$ROOT"/*) GIT_COMUN="" ;;
esac

# La base de datos de las pruebas, por variables de entorno (ganan a las <env> sin force de phpunit.xml).
bd() { # <contenedor de postgres>
  printf '%s\n' -e DB_CONNECTION=pgsql -e "DB_HOST=$1" -e DB_PORT=5432 -e DB_DATABASE=laravel \
    -e DB_USERNAME=laravel -e DB_PASSWORD=laravel -e DB_URL= -e "APP_KEY=base64:$(head -c 32 /dev/urandom | base64)"
}

# en_php <red|-> <postgres|-> <orden…>: la orden en la imagen de CI, con el proyecto en /app y el usuario de la
# máquina (vendor/ y coverage/ quedan suyos, no de root).
en_php() {
  local red="$1" pg="$2" linea extra=()
  shift 2
  [ -n "$GIT_COMUN" ] && extra=(-v "$GIT_COMUN:$GIT_COMUN")
  if [ "$red" != - ]; then
    extra+=(--network "$red")
    while IFS= read -r linea; do extra+=("$linea"); done < <(bd "$pg")
  fi
  # ${extra[@]+…}: con `set -u`, el bash 3.2 de macOS da por no definida una lista vacía.
  docker run --rm --user "$(id -u):$(id -g)" -v "$ROOT:/app" -w /app ${extra[@]+"${extra[@]}"} "$IMAGEN" "$@"
}

# La imagen de CI y las dependencias, una vez por ejecución: la prepara el primer bloque que llega.
preparar() {
  local hecho="$CI_DIR/.laravel-preparado" rc
  if mkdir "$CI_DIR/.laravel-preparando" 2>/dev/null; then
    # Una copia recién sacada (clon o worktree) no trae .env y `php artisan test` lo busca: se parte del ejemplo.
    # Las variables que pone el CI mandan sobre lo que diga el fichero.
    if [ ! -f "$ROOT/.env" ] && [ -f "$ROOT/.env.example" ]; then
      cp "$ROOT/.env.example" "$ROOT/.env" && echo "Sin .env: copio .env.example"
    fi
    docker build --quiet --tag "$IMAGEN" - <"$ROOT/Dockerfile.ci" >/dev/null &&
      en_php - - composer install --no-interaction --no-progress --prefer-dist
    rc=$?
    echo "$rc" >"$hecho.tmp" && mv -f "$hecho.tmp" "$hecho"
    return "$rc"
  fi
  echo "La imagen de CI y las dependencias las prepara el otro bloque de esta ejecución: espero"
  until [ -f "$hecho" ]; do sleep 1; done
  read -r rc <"$hecho"
  return "$rc"
}

postgres_abajo() { # <contenedor> <red>
  docker rm -f "$1" >/dev/null 2>&1
  docker network rm "$2" >/dev/null 2>&1
  return 0
}

# PostgreSQL sin puertos en la máquina y con los datos en memoria, en una red propia. Listo cuando contesta por
# TCP (mientras se inicializa, solo escucha por su socket).
postgres_arriba() { # <contenedor> <red>
  local s
  postgres_abajo "$1" "$2"
  docker network create "$2" >/dev/null || return 1
  docker run --detach --name "$1" --network "$2" --tmpfs /var/lib/postgresql/data \
    -e POSTGRES_DB=laravel -e POSTGRES_USER=laravel -e POSTGRES_PASSWORD=laravel "$CI_POSTGRES_IMAGEN" >/dev/null || return 1
  for s in $(seq 1 60); do
    if docker exec "$1" pg_isready -h 127.0.0.1 -U laravel -d laravel >/dev/null 2>&1; then
      echo "$CI_POSTGRES_IMAGEN listo en $s s"
      return 0
    fi
    sleep 1
  done
  echo "PostgreSQL no contesta en 60 s:"
  docker logs --tail 20 "$1"
  return 1
}

secretos() { ci_secretos; }

calidad() {
  local rc=0
  ci_paso "Imagen de CI y dependencias" preparar || return 1
  ci_paso "composer validate --strict" en_php - - composer validate --strict || rc=1
  ci_paso "Pint (pint --test)" en_php - - php vendor/bin/pint --test || rc=1
  ci_paso "PHPStan con Larastan" en_php - - php vendor/bin/phpstan analyse --no-progress --memory-limit=1G || rc=1
  return "$rc"
}

pruebas() {
  local min=()
  [ -n "${CI_COBERTURA_MIN:-}" ] && min=(--min="$CI_COBERTURA_MIN")
  trap 'postgres_abajo "$PG" "$RED"' EXIT
  trap 'exit 143' TERM INT
  rm -rf "${ROOT:?}/$COBERTURA"
  ci_paso "PostgreSQL de usar y tirar" postgres_arriba "$PG" "$RED" || return 1
  ci_paso "Imagen de CI y dependencias" preparar || return 1
  ci_paso "Pruebas con cobertura contra PostgreSQL" en_php "$RED" "$PG" php artisan test --coverage \
    ${min[@]+"${min[@]}"} --coverage-xml="$COBERTURA/coverage-xml" --log-junit="$COBERTURA/junit.xml"
}

comillas() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

# mutacion: `specbox mutar` (scripts/ci-local/bloque-mutacion.sh) con PHP en la imagen de CI, en la red de su
# PostgreSQL. SPECBOX_PHP pasa a Infection la base, LARAVEL_PARALLEL_TESTING y las variables de git (un PHP
# renombrado y editado se muta entero). Si pruebas dejó su cobertura, Infection la reutiliza y no repite la batería.
mutacion_laravel() {
  local git_v="" bd_e="" linea
  trap 'postgres_abajo "$PG_MUT" "$RED_MUT"' EXIT
  trap 'exit 143' TERM INT
  ci_paso "PostgreSQL de usar y tirar" postgres_arriba "$PG_MUT" "$RED_MUT" || return 1
  ci_paso "Imagen de CI y dependencias" preparar || return 1
  [ -n "$GIT_COMUN" ] && git_v="-v $(comillas "$GIT_COMUN:$GIT_COMUN") "
  while IFS= read -r linea; do bd_e="$bd_e $(comillas "$linea")"; done < <(bd "$PG_MUT")
  export LARAVEL_PARALLEL_TESTING="${LARAVEL_PARALLEL_TESTING:-1}"
  SPECBOX_PHP="docker run --rm --user $(id -u):$(id -g) --network $RED_MUT -v $(comillas "$ROOT:/app") -w /app $git_v$bd_e -e LARAVEL_PARALLEL_TESTING -e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0 $IMAGEN php"
  export SPECBOX_PHP
  if [ -f "$ROOT/$COBERTURA/junit.xml" ] && [ -d "$ROOT/$COBERTURA/coverage-xml" ]; then
    export SPECBOX_INFECTION_OPCIONES="--skip-initial-tests --coverage=$COBERTURA ${SPECBOX_INFECTION_OPCIONES:-}"
  fi
  mutacion "$@"
}

imagen_abajo() {
  docker rm -f "$APP_PROD" >/dev/null 2>&1
  postgres_abajo "$PG_PROD" "$RED_PROD"
}

# La aplicación como en producción: solo variables de entorno, sin .env. Lista cuando GET /up responde; si el
# contenedor se para antes (una migración que falla, por ejemplo), el bloque falla con sus últimas líneas.
arrancar_app() {
  local s
  docker run --detach --name "$APP_PROD" --network "$RED_PROD" -e APP_URL=http://localhost:8000 \
    -e DB_CONNECTION=pgsql -e DB_HOST="$PG_PROD" -e DB_PORT=5432 -e DB_DATABASE=laravel -e DB_USERNAME=laravel \
    -e DB_PASSWORD=laravel -e APP_KEY="base64:$(head -c 32 /dev/urandom | base64)" "$IMAGEN_PROD" >/dev/null || return 1
  for s in $(seq 1 90); do
    if docker exec "$APP_PROD" curl -fsS -o /dev/null http://127.0.0.1:8000/up 2>/dev/null; then
      echo "GET /up responde 200 a los $s s"
      return 0
    fi
    if [ "$(docker inspect -f '{{.State.Running}}' "$APP_PROD" 2>/dev/null)" != true ]; then
      echo "El contenedor se ha parado:"
      docker logs --tail 30 "$APP_PROD" 2>&1
      return 1
    fi
    sleep 1
  done
  echo "GET /up no responde en 90 s:"
  docker logs --tail 30 "$APP_PROD" 2>&1
  return 1
}

sin_root_y_migrada() {
  local uid
  uid="$(docker exec "$APP_PROD" id -u)" || return 1
  echo "Usuario del contenedor: $uid"
  [ "$uid" != 0 ] || { echo "La imagen corre como root"; return 1; }
  docker exec "$APP_PROD" php artisan migrate:status --pending
}

imagen() {
  trap imagen_abajo EXIT
  trap 'exit 143' TERM INT
  ci_paso "Imagen de producción (Dockerfile.produccion)" docker build --progress=plain -f "$ROOT/Dockerfile.produccion" \
    -t "$IMAGEN_PROD" "$ROOT" || return 1
  ci_paso "PostgreSQL de usar y tirar" postgres_arriba "$PG_PROD" "$RED_PROD" || return 1
  ci_paso "Arranque y GET /up" arrancar_app || return 1
  ci_paso "Sin root y sin migraciones pendientes" sin_root_y_migrada
}

# Detalle del resumen: la línea de pruebas de PHPUnit o Pest, la de la mutación (también su aviso: sin
# herramienta, sin la CLI o con una CLI anterior a la 6.56.0) y el tamaño de la imagen de producción.
ci_detalle() {
  case "$1" in
    pruebas) sed 's/\x1b\[[0-9;]*m//g' "$CI_DIR/pruebas.log" 2>/dev/null | grep -a -E '^ *Tests: ' | tail -n 1 | sed 's/^ *//' ;;
    mutacion) head -n 1 "$CI_DIR/mutacion.resumen" 2>/dev/null ;;
    imagen)
      local bytes
      bytes="$(docker image inspect -f '{{.Size}}' "$IMAGEN_PROD" 2>/dev/null)" && printf 'Imagen: %s MB\n' "$((bytes / 1000000))"
      ;;
  esac
  return 0
}

ci_abrir "$@"
PROD=1
[ -f "$ROOT/Dockerfile.produccion" ] || PROD=0
NECESITA_DOCKER=0
for b in calidad pruebas mutacion; do ci_elegido "$b" && NECESITA_DOCKER=1; done
[ $PROD = 1 ] && ci_elegido imagen && NECESITA_DOCKER=1
if [ $NECESITA_DOCKER = 1 ]; then
  docker info >/dev/null 2>&1 || ci_abortar "Docker no responde: arráncalo (calidad, pruebas, mutacion e imagen lo necesitan)"
  [ -f "$ROOT/Dockerfile.ci" ] || ci_abortar "Falta Dockerfile.ci en la raíz del proyecto (copia el de la plantilla)"
fi

ci_correr secretos & P_SECRETOS=$!
ci_correr calidad & P_CALIDAD=$!
if [ $PROD = 1 ]; then
  ci_correr imagen & P_IMAGEN=$!
else
  ci_saltar imagen "sin Dockerfile.produccion"
  P_IMAGEN=""
fi
if ci_correr pruebas; then
  ci_correr mutacion mutacion_laravel
else
  ci_saltar mutacion "fallaron las pruebas"
fi
wait "$P_SECRETOS" "$P_CALIDAD" ${P_IMAGEN:+"$P_IMAGEN"}
ci_cerrar
