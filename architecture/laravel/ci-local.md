# Arquitectura Laravel - CI local

La CI de un proyecto Laravel corre entera en la máquina, en Docker y con el estándar ci-local v1: la plantilla está
en `templates/ci-local/laravel/` del engine y su [README](../../templates/ci-local/laravel/README.md) dice cómo
ponerla y qué instalar. GitHub Actions, si se usa, solo a mano (`workflow_dispatch`) y lanzando el mismo script.

## Bloques

| Bloque | Qué hace | Queda en rojo si… |
|--------|----------|-------------------|
| `secretos` | gitleaks sobre el árbol y la historia | aparece un secreto no revisado |
| `calidad` | `composer validate --strict`, Pint (`--test`) y PHPStan con Larastan | falla cualquiera |
| `pruebas` | `php artisan test --coverage` contra PostgreSQL; cobertura y junit en `coverage/infection/` | falla una prueba o no llega a `CI_COBERTURA_MIN` |
| `mutacion` | `specbox mutar` sobre las líneas de PHP que cambia la rama, contra su propio PostgreSQL | sobrevive un mutante en una línea cambiada |
| `imagen` | `Dockerfile.produccion` construida y arrancada contra PostgreSQL | no construye, no migra, corre como root o `GET /up` no responde |

`mutacion` va detrás de `pruebas` (reutiliza su cobertura); el resto va a la vez. `mutacion` queda en aviso, nunca
en verde, cuando no puede comprobar (falta la CLI de SpecBox, un PHP nuevo sin `git add`…). Sin
`Dockerfile.produccion`, `imagen` queda «saltado» con su motivo.

## Cómo está montada

- **Sin PHP en la máquina.** `Dockerfile.ci` (PHP 8.4 CLI con pdo_pgsql, pcov, git y Composer) se construye sin
  contexto; el proyecto se monta en `/app` y los contenedores corren con el usuario de la máquina, así que
  `vendor/` y `coverage/` quedan suyos. `composer install` lo hace el primer bloque que llega.
- **PostgreSQL de usar y tirar.** Uno por bloque que lo necesita, sin puertos en la máquina, con los datos en
  memoria y en una red propia; se borra al acabar el bloque, también si se corta.
- **Dos copias a la vez.** Contenedores, redes e imágenes llevan una huella de la ruta de la copia: dos worktrees
  del mismo proyecto pasan la CI a la vez sin pisarse (`bash scripts/ci-local.sh --nombres` los enseña).
- **Worktrees.** La carpeta común de git se monta en su misma ruta para que Infection compare la rama con su base
  dentro del contenedor.
- **Sin `.env`.** Una copia recién sacada no lo trae: el CI copia `.env.example`; las variables del CI mandan.
- **Mutación.** `SPECBOX_PHP` lanza PHP en la imagen de CI, en la red de su PostgreSQL, con la base por variables,
  `LARAVEL_PARALLEL_TESTING` (1 por defecto: un hilo por núcleo y una base por hilo) y las variables de git que
  hacen que un PHP renombrado y editado se mute entero. Reutiliza la cobertura y el junit del bloque `pruebas`
  (`--skip-initial-tests --coverage=…`), y con ellos cada mutante lanza solo las pruebas que pasan por su línea;
  `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` vuelve a los ficheros de prueba enteros.

## La imagen de producción

`Dockerfile.produccion`: FrankenPHP con PHP 8.4, dependencias de Composer sin las de desarrollo, autoload optimizado,
un usuario sin privilegios y HTTP en el 8000. Al arrancar migra, deja las cachés de Laravel (`optimize`) y levanta
el servidor. Lo que entra lo decide `Dockerfile.produccion.dockerignore` (sin `.env`, `vendor/` de la máquina ni
pruebas). El bloque `imagen` la construye, la arranca con solo variables de entorno contra un PostgreSQL de usar y
tirar y espera a `GET /up` (la ruta de salud de Laravel 11 y 12); después comprueba que no corre como root y que no
quedan migraciones pendientes.

Lo que la plantilla no hace y cada proyecto añade si lo necesita: los assets de Vite, la cola y las tareas
programadas como procesos aparte, el correo, y fijar las imágenes por digest.

## Tiempos de referencia

Un Laravel 12 recién creado con una clase y sus pruebas, en un M4 Pro con las imágenes ya bajadas: la CI entera en
~20 s (`calidad` ~10 s, `pruebas` ~6 s, `mutacion` ~4 s con 14 hilos, `imagen` ~7 s con la caché de Docker). La
primera vez, construir las imágenes y `composer install` llevan un par de minutos.

## Documentos Relacionados

- [overview.md](overview.md) · [testing-strategy.md](testing-strategy.md) ·
  [README de la plantilla](../../templates/ci-local/laravel/README.md)
