# CI local de un proyecto Laravel

Plantilla de SpecBox (UC-15304) del estándar ci-local v1 para un proyecto Laravel 11 o 12 con PostgreSQL. Toda
la CI corre en esta máquina y dentro de Docker: no hace falta PHP ni Composer en la máquina. GitHub Actions, si se
usa, solo a mano (`workflow_dispatch`) y lanzando este mismo script.

| Bloque | Qué hace |
|---|---|
| `secretos` | gitleaks sobre el árbol y la historia |
| `calidad` | `composer validate --strict`, Pint (`pint --test`) y PHPStan con Larastan |
| `pruebas` | `php artisan test` con cobertura (pcov) contra un PostgreSQL de usar y tirar |
| `mutacion` | `specbox mutar`: Infection sobre las líneas de PHP que cambia la rama |
| `imagen` | `Dockerfile.produccion` construida y arrancada: migra, no corre como root y `GET /up` responde |

`mutacion` va detrás de `pruebas` y reutiliza su cobertura; el resto va a la vez. Sin `Dockerfile.produccion`,
`imagen` queda «saltado» con su motivo. Avance: `bash scripts/ci-local/lib.sh estado`.

## Requisitos de la máquina

- Docker con BuildKit (el constructor por defecto; con `DOCKER_BUILDKIT=0` no se lee
  `Dockerfile.produccion.dockerignore` y la imagen no se construye), git, gitleaks (`brew install gitleaks`) y
  Node 22 o superior.
- La CLI de SpecBox 6.56.0 o posterior para `mutacion`: `npm i -g specbox`, en el proyecto
  (`node_modules/.bin/specbox`) o la ruta en `SPECBOX_CLI`. Sin ella, o con una anterior (la 6.55 no muta PHP y
  daría «nada que mutar»), `mutacion` queda en aviso, nunca en verde: el bloque le pregunta antes su contrato.

## Instalación

Desde la raíz del proyecto Laravel, con `ENGINE` apuntando al repositorio de SpecBox Engine:

```bash
mkdir -p scripts/ci-local
cp "$ENGINE/templates/ci-local/laravel/ci-local.sh" scripts/ci-local.sh
cp "$ENGINE/scripts/ci-local/lib.sh" "$ENGINE/templates/ci-local/bloque-mutacion.sh" scripts/ci-local/
cp "$ENGINE"/templates/ci-local/laravel/{Dockerfile.ci,Dockerfile.produccion,Dockerfile.produccion.dockerignore,infection.json5,phpstan.neon} .
echo "/coverage/" >> .gitignore
```

Larastan e Infection, instalados con la imagen de CI (PHP 8.4, sin PHP en la máquina):

```bash
docker build -t laravel-ci - < Dockerfile.ci
php() { docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/app" laravel-ci "$@"; }
php composer config --no-plugins allow-plugins.infection/extension-installer true
php composer require --dev --no-interaction larastan/larastan infection/infection
```

Pint ya viene con Laravel. Con Pest en vez de PHPUnit, `php artisan test` vale igual y en `infection.json5` va
`"testFramework": "pest"`.

`phpunit.xml`: las `<env>` sin `force="true"` no pisan las variables del CI, así que las pruebas del CI van contra
PostgreSQL aunque `phpunit.xml` diga SQLite. Quita las líneas de `DB_CONNECTION` y `DB_DATABASE` de SQLite si
quieres que también en tu máquina vayan siempre contra PostgreSQL.

Infection solo ve lo que da `git diff`: añade con `git add` los ficheros nuevos antes de pasar la CI.

## Uso

```bash
bash scripts/ci-local.sh                 # todos los bloques
bash scripts/ci-local.sh calidad pruebas # solo esos (y lo que necesiten)
bash scripts/ci-local.sh --nombres       # contenedores, redes e imágenes de esta copia
```

| Variable | Para qué |
|---|---|
| `CI_MUTAR_BASE` | Rama con la que se compara la mutación (por defecto, la principal de `origin`) |
| `CI_COBERTURA_MIN` | Mínimo de cobertura de líneas en `pruebas` (`--min` de `php artisan test`) |
| `CI_POSTGRES_IMAGEN` | Imagen de PostgreSQL (por defecto `postgres:17`) |
| `LARAVEL_PARALLEL_TESTING` | `1` por defecto en `mutacion`: un hilo por núcleo, cada uno con su base (`laravel_test_<n>`); `0`, un hilo |
| `SPECBOX_CLI` | Ruta de la CLI de SpecBox |

Durante una UC no hace falta la batería entera: `specbox phpunit afectadas --uc UC-XXXXX` (CLI 6.56.1 o posterior)
lanza solo las pruebas que recorren lo cambiado y las del grupo de la UC, con la cobertura por prueba que deja
`pruebas` en `coverage/infection/coverage-xml`. Necesita la misma `SPECBOX_PHP` que los hooks (abajo) y una base para
las pruebas que la usan. Ver `architecture/laravel/testing-strategy.md` del engine.

Dos copias del mismo proyecto (o dos worktrees) pasan la CI a la vez: contenedores, redes e imágenes llevan una
huella de la ruta. Los contenedores corren con el usuario de la máquina, así que `vendor/` y `coverage/` quedan
tuyos. En un worktree, la carpeta común de git se monta en su misma ruta para que Infection pueda comparar ramas.

## Los hooks de SpecBox con PHP en Docker

`pre-commit-lint` pasa Pint a los PHP del commit y `post-implement-validate` cuenta los errores de PHPStan. Usan
`php` de la máquina o, si PHP va en Docker, la orden de `SPECBOX_PHP`, que se pone en `.claude/settings.local.json`
(los hooks heredan su `env`):

```json
{
  "env": {
    "SPECBOX_PHP": "docker run --rm --user \"$(id -u):$(id -g)\" -v \"$(git rev-parse --show-toplevel)\":/app -w /app laravel-ci php"
  }
}
```

Sin `php` ni `SPECBOX_PHP`, esos hooks no dicen nada.

## Lo que la plantilla no hace

- Construir los assets de Vite para la imagen de producción: si la aplicación sirve `public/build`, añade una etapa
  de Node a `Dockerfile.produccion`.
- Comprobar colas, tareas programadas o correo en la imagen: añade a `imagen` lo que tu aplicación necesite.
- Fijar las imágenes por digest: hazlo al adoptarla (`docker buildx imagetools inspect <imagen>`).
