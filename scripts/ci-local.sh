#!/usr/bin/env bash
# shellcheck disable=SC2034,SC2329  # CI_NOMBRE, CI_BLOQUES… y los bloques los usa scripts/ci-local/lib.sh (ci_correr)
# scripts/ci-local.sh [bloques…] [--lista]
# CI local de SpecBox Engine, estándar ci-local v1 (US-121 · UC-12101): la prueba de verdad antes de cada PR.
# Hace lo que hacían los workflows de GitHub, que desde ahora solo se lanzan a mano (workflow_dispatch):
#   secretos      gitleaks sobre el árbol y el historial
#   dependencias  uv sync --extra dev (lo necesitan python, native, migraciones e inventario)
#   python        la suite de pytest sin las pruebas de Postgres
#   native        pruebas native_db contra un Postgres desechable de producción (Docker)  ← native-tests.yml
#   migraciones   una versión por migración y la superficie de la base en un Postgres limpio ← db-surface-check.yml
#   inventario    el inventario que publica el site, contra el tools/list real              ← site-inventory.yml
#   extension     extensión de VS Code: dependencias, compilar, textos y pruebas            ← oauth-e2e.yml
#   cli           CLI specbox: espera de npm, pruebas y contenido del paquete               ← specbox-cli.yml
#                 (sus pruebas de `specbox mutar` usan el Stryker de su npm ci y el mutmut de dependencias, UC-14802,
#                 y un Infection de verdad con PHP 8.4 en Docker, UC-15302)
#   hooks         hooks, documentos, scripts, skills, design-review, conjunto dorado, visual-setup y el MCP  ← hooks.yml, mcp-hosts.yml
#   contenedor    la imagen del servidor arranca sana y su proceso no es root (Docker)     ← container-nonroot.yml
#   desviacion    puerta de desviación (specbox drift): cada fichero de la rama con su UC o «sin UC»  ← UC-12602
# Requisitos: uv, node ≥ 22, npm, docker y gitleaks. Las pruebas en Windows (extension-windows.yml) y la
# comprobación semanal de los dos nombres del MCP (mcp-hosts.yml) siguen en GitHub, a mano o programadas.
# Cada bloque con Postgres o con la imagen usa sus propios contenedores, con nombre y puerto propios, y los borra al acabar.
# El Postgres de native y migraciones es la imagen de la base de producción (UC-16205), CI_POSTGRES_IMAGEN; la primera
# vez se baja (unos 1,75 GB) antes de lanzar los bloques. CI_POSTGRES_ESPERA: los segundos que espera a que responda (60).
# Avance: bash scripts/ci-local/lib.sh estado · registros en $TMPDIR/ci-local/<copia>/ (CI_LOCAL_LOGS lo cambia)
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
. "$ROOT/scripts/ci-local/lib.sh"

CI_NOMBRE="SpecBox Engine"
CI_BLOQUES="secretos dependencias python native migraciones inventario extension cli hooks contenedor desviacion"
CI_DOCKER="native migraciones contenedor cli"
CI_NECESITA_python="dependencias"
CI_NECESITA_native="dependencias"
CI_NECESITA_migraciones="dependencias"
CI_NECESITA_inventario="dependencias"
CI_NECESITA_cli="dependencias" # UC-14802: mutmut, del grupo dev
CI_LIMITE_python=1800
CI_LIMITE_native=1800
CI_LIMITE_contenedor=1500

# ── Postgres desechable: la misma imagen que la base de producción (UC-16205) ─────────────────────────
# La etiqueta es la del servicio db de infra/supabase/docker-compose.yml del orquestador, copiada aquí para que el engine
# clonado solo funcione igual (tests/test_ci_local_postgres.py comprueba que es la misma en los dos workflows y, con el
# orquestador al lado, en producción).
CI_POSTGRES_IMAGEN="${CI_POSTGRES_IMAGEN:-supabase/postgres:17.6.1.136}"
CI_POSTGRES_ESPERA="${CI_POSTGRES_ESPERA:-60}"
PG_CONTENEDOR=""

pg_imagen() { # la baja una vez antes de lanzar los bloques: su descarga no cuenta en el límite de ninguno
  docker image inspect "$CI_POSTGRES_IMAGEN" >/dev/null 2>&1 && return 0
  echo "Bajando $CI_POSTGRES_IMAGEN, la imagen de Postgres de producción (unos 1,75 GB, solo la primera vez)…"
  docker pull -q "$CI_POSTGRES_IMAGEN" >/dev/null
}

pg_arrancar() { # $1 = sufijo del contenedor → exporta SPECBOX_NATIVE_DSN
  PG_CONTENEDOR="ci-engine-$1-$$"
  docker rm -f "$PG_CONTENEDOR" >/dev/null 2>&1
  # La orden de la imagen (postgres -D /etc/postgresql) con pg_cron sin lanzar tareas: las migraciones 0027 y 0031
  # programan dos, como en producción, y la que cierra sesiones cada 5 minutos cambiaría filas de una prueba en marcha.
  docker run -d --rm --name "$PG_CONTENEDOR" -e POSTGRES_PASSWORD=specbox_dev_only \
    -p 127.0.0.1::5432 "$CI_POSTGRES_IMAGEN" postgres -D /etc/postgresql -c cron.launch_active_jobs=off >/dev/null || return 1
  local i listo="" cron puerto
  for i in $(seq 1 "$CI_POSTGRES_ESPERA"); do
    # Por TCP: durante la inicialización el servidor temporal solo escucha en el socket local.
    docker exec "$PG_CONTENEDOR" pg_isready -h 127.0.0.1 -U postgres -d postgres >/dev/null 2>&1 && { listo=1; break; }
    sleep 1
  done
  if [ -z "$listo" ]; then
    echo "Postgres no respondió en $CI_POSTGRES_ESPERA s ($CI_POSTGRES_IMAGEN). Lo último de su registro:"
    docker logs --tail 20 "$PG_CONTENEDOR" 2>&1
    return 1
  fi
  cron="$(docker exec "$PG_CONTENEDOR" psql -U postgres -d postgres -Atc 'show cron.launch_active_jobs' 2>&1)"
  if [ "$cron" != off ]; then
    echo "pg_cron lanzaría sus tareas en la base de las pruebas (cron.launch_active_jobs: $cron)"
    return 1
  fi
  puerto="$(docker port "$PG_CONTENEDOR" 5432/tcp | head -1 | sed 's/.*://')"
  [ -n "$puerto" ] || return 1
  # El usuario postgres en la base postgres, como en producción (cron.database_name de la imagen).
  export SPECBOX_NATIVE_DSN="postgresql://postgres:specbox_dev_only@127.0.0.1:$puerto/postgres"
  echo "Postgres desechable $PG_CONTENEDOR ($CI_POSTGRES_IMAGEN) en el puerto $puerto"
}
pg_parar() { [ -n "$PG_CONTENEDOR" ] && docker rm -f "$PG_CONTENEDOR" >/dev/null 2>&1; true; }

# Los informes con los que «specbox recibo» sabe qué criterio pasó (UC-17404). El lector de la CLI los busca por su
# nombre, *junit*.xml, en la carpeta de estado del CI. Cada bloque escribe el suyo y pisa el de la pasada anterior.
informe() { printf '%s/%s-junit.xml' "$CI_DIR" "$1"; } # $1 = bloque
pruebas_node() { # $1 = bloque; el resto, los ficheros de node --test
  local bloque="$1"
  shift
  node --test --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=junit --test-reporter-destination="$(informe "$bloque")" "$@"
}

# ── Bloques ────────────────────────────────────────────────────────────────────────────────────────
secretos() { ci_secretos; }

dependencias() { cd "$ROOT" && ci_paso "uv sync" uv sync --extra dev; }

python() { cd "$ROOT" && ci_paso "pytest" uv run pytest -m "not native_db" --junitxml="$(informe python)" tests; } # sin -q: el «collected» da el total al estado

native() {
  cd "$ROOT" || return 1
  pg_arrancar native || { pg_parar; return 1; }
  ci_paso "Postgres accesible" uv run python -c "from tests._native_db import reachable; ok, why = reachable(); assert ok, why; print('Postgres reachable')" &&
    ci_paso "pytest native_db" uv run pytest -m native_db -rs --durations=15 --junitxml="$(informe native)" tests
  local rc=$?
  pg_parar
  return "$rc"
}

superficie_base() { # las migraciones del engine sobre la base como la entrega Supabase (db-surface-check.yml)
  # La imagen de producción ya trae anon, authenticated y service_role con los privilegios por defecto que les dan todo
  # sobre lo nuevo de public (UC-16205): antes había que crearlos a mano sobre un Postgres 16.
  uv run python - <<'EOF'
import asyncio
import os

import asyncpg

from server.db.migrate import apply_migrations


async def main() -> None:
    conn = await asyncpg.connect(os.environ["SPECBOX_NATIVE_DSN"])
    try:
        applied = await apply_migrations(conn)
        print(f"{len(applied)} migrations applied, last {applied[-1]}")
    finally:
        await conn.close()


asyncio.run(main())
EOF
}

migraciones() {
  cd "$ROOT" || return 1
  ci_paso "Una versión por migración" uv run python -m server.db.migration_twins || return 1
  pg_arrancar superficie || { pg_parar; return 1; }
  ci_paso "Base de Supabase y migraciones" superficie_base &&
    ci_paso "Superficie" uv run python -m server.db.surface_check --schemas public &&
    ci_paso "Pruebas de superficie" uv run pytest tests/test_db_surface_views.py tests/test_db_surface_tables.py \
      tests/test_db_surface_check.py tests/test_migration_twins.py
  local rc=$?
  pg_parar
  return "$rc"
}

inventario() { cd "$ROOT" && ci_paso "pytest" uv run pytest -rs tests/test_site_publish_*.py; }

textos_extension() ( cd "$ROOT" && node scripts/lint-extension-strings.mjs ) # se lanza desde la raíz, como en oauth-e2e.yml

extension() {
  cd "$ROOT/vscode-extension" || return 1
  ci_paso "npm ci" npm ci --no-audit --no-fund &&
    ci_paso "Compilar" npm run compile &&
    ci_paso "Textos de la extensión" textos_extension &&
    ci_paso "Pruebas" node --test tests/*.test.mjs
}

paquete_cli() { # el paquete publica solo bin, lib, hooks, e2e, agents y README (specbox-cli.yml)
  npm pack --dry-run --json > "$CI_DIR/cli-pack.json" || return 1
  PACK_JSON="$CI_DIR/cli-pack.json" node -e "
    // npm ≤ 11 prints an array; npm ≥ 12 prints an object keyed by package name.
    const out = require(process.env.PACK_JSON);
    const pkg = Array.isArray(out) ? out[0] : (out.files ? out : Object.values(out)[0]);
    const files = (pkg.files || []).map(f => f.path);
    if (!files.length) { console.error('npm pack no devolvió ficheros:', JSON.stringify(out).slice(0, 300)); process.exit(1); }
    // UC-11201: hooks/ lo genera prepack (scripts/pack-hooks.mjs) con su manifest.
    const bad = files.filter(p => !/^(bin|lib|hooks|e2e|agents)\//.test(p) && !['README.md', 'package.json'].includes(p));
    if (bad.length) { console.error('Ficheros inesperados en el paquete:', bad); process.exit(1); }
    if (!files.includes('hooks/hooks-manifest.json')) { console.error('Falta hooks/hooks-manifest.json (prepack)'); process.exit(1); }
    // UC-14801: e2e/ son los sensores de pantalla, del mismo prepack.
    for (const f of ['e2e/e2e-manifest.json', 'e2e/sensores.mjs', 'e2e/medidas.mjs']) if (!files.includes(f)) { console.error('Falta ' + f + ' (prepack)'); process.exit(1); }
    // UC-15701: agents/ es el agente de fase de /implement, del mismo prepack.
    for (const f of ['agents/agents-manifest.json', 'agents/specbox-fase.md']) if (!files.includes(f)) { console.error('Falta ' + f + ' (prepack)'); process.exit(1); }
    console.log(files.join('\n'));
  "
}

cli() {
  cd "$ROOT" || return 1
  ci_paso "Publicar y esperar a npm" bash scripts/tests/test-npm-publish-and-wait.sh &&
    cd "$ROOT/packages/specbox-cli" &&
    ci_paso "npm ci (Stryker para las pruebas de mutar)" npm ci --no-audit --no-fund &&
    ci_paso "Pruebas" pruebas_node cli test/*.test.mjs &&
    ci_paso "Contenido del paquete" paquete_cli
}

hooks() {
  cd "$ROOT" || return 1
  ci_paso "Hooks, documentos y diseño" pruebas_node hooks tests/hooks/*.test.mjs tests/docs/*.test.mjs \
    tests/design-review/*.test.mjs tests/design-golden/*.test.mjs tests/visual-setup/*.test.mjs \
    tests/scripts/*.test.mjs tests/skills/*.test.mjs .claude/hooks/lib/*.test.mjs &&
    ci_paso "test-hooks" node .claude/hooks/test-hooks.mjs &&
    ci_paso "Comprobaciones del MCP" node --test scripts/check-mcp-hosts.test.mjs scripts/smoke-freeform-remote.test.mjs
}

# UC-12602: la puerta lee el tablero con la identidad de este equipo (specbox login). Con la medida
# drift_gate en «warn» y desvíos queda en «aviso»; en «block», en fallo. Si no pudo comprobar (sin
# identidad, sin MCP o sin la tool) también queda en «aviso», nunca en verde. Su primera línea va al
# resumen (ci_detalle).
desviacion() {
  cd "$ROOT" || return 1
  ci_paso "Puerta de desviación" node packages/specbox-cli/bin/specbox.mjs drift --summary "$CI_DIR/desviacion.resumen" || return 1
  grep -qE '^(aviso|sin comprobar):' "$CI_DIR/desviacion.resumen" 2>/dev/null && return 3
  return 0
}

ci_detalle() { # $1 = bloque → su línea de detalle en el resumen
  case "$1" in
    desviacion) sed -E 's/^[a-z ]+: //' "$CI_DIR/desviacion.resumen" 2>/dev/null ;;
  esac
}

esperar_salud() { # $1 = contenedor
  local i
  for i in $(seq 1 30); do
    docker exec "$1" curl -sf http://localhost:8000/health && return 0
    sleep 2
  done
  docker logs "$1"
  return 1
}

contenedor() {
  cd "$ROOT" || return 1
  local tag="specbox-engine:ci-local-$$" nombre="ci-engine-servidor-$$" vol="ci-engine-estado-$$"
  ci_paso "Imagen" docker build -t "$tag" . || { docker rmi "$tag" >/dev/null 2>&1; return 1; }
  docker volume create "$vol" >/dev/null &&
    docker run --rm -v "$vol":/data/state --entrypoint sh "$tag" \
      -c 'mkdir -p /data/state/projects && echo "{}" > /data/state/registry.json && chown -R root:root /data/state' &&
    docker run -d --name "$nombre" -e SPECBOX_TRANSPORT_AUTH=enforce -v "$vol":/data/state "$tag" >/dev/null &&
    ci_paso "Arranca sano" esperar_salud "$nombre" &&
    ci_paso "El proceso no es root" sh scripts/verify-nonroot.sh "$nombre"
  local rc=$?
  docker rm -f "$nombre" >/dev/null 2>&1
  docker volume rm "$vol" >/dev/null 2>&1
  docker rmi "$tag" >/dev/null 2>&1
  return "$rc"
}

# ── Orden ──────────────────────────────────────────────────────────────────────────────────────────
ci_abrir "$@"
command -v uv >/dev/null 2>&1 || ci_abortar "falta uv (https://docs.astral.sh/uv/)"
command -v node >/dev/null 2>&1 || ci_abortar "falta node ≥ 22"
if ci_elegido native || ci_elegido migraciones || ci_elegido contenedor || ci_elegido cli; then
  docker info >/dev/null 2>&1 || ci_abortar "Docker no responde: arranca Docker Desktop o elige bloques sin Docker"
fi
if ci_elegido native || ci_elegido migraciones; then
  pg_imagen || ci_abortar "no se pudo bajar $CI_POSTGRES_IMAGEN: mira la conexión y docker pull $CI_POSTGRES_IMAGEN"
fi

ci_correr secretos & P_SECRETOS=$!
ci_correr extension & P_EXTENSION=$!
ci_correr hooks & P_HOOKS=$!
ci_correr contenedor & P_CONTENEDOR=$!
ci_correr desviacion & P_DESVIACION=$!
if ci_correr dependencias; then
  ci_correr python & P_PYTHON=$!
  ci_correr native & P_NATIVE=$!
  ci_correr migraciones & P_MIGRACIONES=$!
  ci_correr inventario & P_INVENTARIO=$!
  ci_correr cli & P_CLI=$!
  wait "$P_PYTHON" "$P_NATIVE" "$P_MIGRACIONES" "$P_INVENTARIO" "$P_CLI"
else
  for b in python native migraciones inventario cli; do ci_saltar "$b" "falló dependencias"; done
fi
wait "$P_SECRETOS" "$P_EXTENSION" "$P_HOOKS" "$P_CONTENEDOR" "$P_DESVIACION"
ci_cerrar
