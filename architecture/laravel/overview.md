# Arquitectura Laravel - Overview

Guía del stack `laravel` de SpecBox (UC-15304): una API o una aplicación web en PHP con Laravel y Eloquent,
probada contra PostgreSQL de verdad y con la CI entera en local y en Docker.

## Stack Principal

| Tecnología | Versión | Propósito |
|------------|---------|-----------|
| PHP | 8.4 | Lenguaje (la imagen de CI y la de producción usan la misma versión) |
| Laravel | 11.x / 12.x | Framework: rutas, validación, Eloquent, colas, tareas programadas |
| PostgreSQL | 17 | Base de datos, también en las pruebas |
| Sanctum | 4.x | Autenticación por token (API) o por cookie (SPA del mismo dominio) |
| Scramble | 0.13 | Contrato OpenAPI generado desde el código |
| Pint | 1.x | Estilo de código (preset de Laravel) |
| PHPStan + Larastan | 2.x / 3.x | Análisis estático que entiende Eloquent y los facades |
| PHPUnit o Pest | 11.x / 3.x | Pruebas; `php artisan test` lanza el que tenga el proyecto |
| pcov | 1.x | Cobertura rápida para las pruebas y para Infection |
| Infection | 0.35 | Mutación de las líneas que cambia la rama (`specbox mutar`) |
| FrankenPHP | 1.x | Servidor de la imagen de producción |

## Principios

### 1. Controladores finos

El controlador recibe la petición ya validada, llama a una acción y devuelve un Resource. La lógica de negocio no
vive en el controlador ni en el modelo: vive en una acción (una clase con un método público) que se prueba sola.

```php
public function store(GuardarTareaRequest $request, CrearTarea $crear): TareaResource
{
    $tarea = $crear($request->user(), $request->validated());

    return new TareaResource($tarea);
}
```

### 2. Validar en la frontera

Toda entrada se valida antes de tocar el dominio: un Form Request por petición que cambia datos, con sus reglas y
su `authorize()`. Lo que sale de `validated()` es lo único que pasa a la acción. Ver [patterns.md](patterns.md).

### 3. Lo que sale, con forma fija

Las respuestas salen por API Resources: el contrato público no depende de las columnas de la tabla, y una columna
nueva no se publica por accidente.

### 4. Eloquent sin sorpresas

Relaciones declaradas con su tipo de retorno, carga ansiosa (`with`) donde se recorre una relación, `casts()` para
fechas, enums y JSON, y `Model::preventLazyLoading()` fuera de producción para que una N+1 rompa las pruebas.

### 5. Migraciones reversibles

Cada migración tiene `down()` y se prueba ida y vuelta. Nunca se edita una migración ya aplicada en otro entorno:
se añade otra. Un borrado de columna o de tabla pasa por la revisión por riesgo de la historia (ver abajo).

### 6. Autorización explícita

Policies para los modelos y Gates para lo que no es de un modelo; cada acción protegida llama a `authorize` (o lo
hace su Form Request). Una ruta nueva sin autorización es un fallo, no un olvido.

### 7. Probado contra PostgreSQL

Las pruebas de Feature corren contra PostgreSQL con `RefreshDatabase`, no contra SQLite en memoria: tipos, índices,
restricciones y JSON se comportan distinto. Ver [testing-strategy.md](testing-strategy.md).

## Lo que SpecBox mira en un proyecto Laravel

| Pieza | Qué hace |
|-------|----------|
| Detección | `composer.json` con `laravel/framework` (en `require` o `require-dev`) y `artisan` en la raíz: stack `laravel`, patrón `laravel-app`, aunque haya `package.json` |
| `pre-commit-lint` | Pint (`vendor/bin/pint --test`) sobre los PHP del commit, respetando las exclusiones de `pint.json` |
| `post-implement-validate` | Errores de PHPStan con Larastan si hay `phpstan.neon` |
| Línea base | Lint `vendor/bin/pint --test && vendor/bin/phpstan analyse`, pruebas `php artisan test`, cobertura `php artisan test --coverage` |
| `specbox mutar` | Infection sobre las líneas de PHP que cambia la rama; rojo con un mutante vivo en ellas |
| Pasada por riesgo | Borrados de Eloquent y de esquema, `Route::delete`, Policies, Gates y `->can(` / `->authorize(` cuentan como riesgo de la historia |
| CI local | Plantilla `templates/ci-local/laravel/`: secretos, calidad, pruebas, mutación e imagen, todo en Docker. Ver [ci-local.md](ci-local.md) |

Con PHP en Docker (sin PHP en la máquina), los hooks y `specbox mutar` usan la orden de `SPECBOX_PHP`; se pone en
el `env` de `.claude/settings.local.json`. Sin `php` ni `SPECBOX_PHP`, los hooks de PHP no dicen nada.

Un proyecto ya registrado con otro stack (por ejemplo `unknown`) pasa a `laravel` con
`update_project_meta(project, stack="laravel")`; el siguiente `upgrade_project` reescribe la zona de hooks del
CLAUDE.md y la línea base con las órdenes de Laravel.

## Reglas

- Ninguna consulta en un controlador: la consulta vive en la acción, en un scope o en el Resource que la necesita.
- `$request->validated()`, nunca `$request->all()`, para crear o actualizar.
- `$fillable` explícito en cada modelo (nunca `$guarded = []`).
- Cada ruta que cambia datos, con su autorización y su prueba de Feature que la comprueba (también el 403).
- Sin `env()` fuera de `config/`: con la configuración en caché, `env()` devuelve `null`.
- Las tareas largas van a la cola; un trabajo es idempotente porque puede repetirse.

## Anti-Patrones

| Anti-patrón | Por qué | En su lugar |
|-------------|---------|-------------|
| Lógica en el controlador | No se prueba sola y se duplica | Una acción |
| Devolver el modelo tal cual | Publica columnas internas | Un API Resource |
| Pruebas contra SQLite | Otra base, otros fallos | PostgreSQL con `RefreshDatabase` |
| Migración sin `down()` | No hay vuelta atrás | `down()` probado |
| `env()` en el código | `null` con la configuración en caché | `config()` |
| Bucle con relaciones sin `with` | N+1 | Carga ansiosa y `preventLazyLoading` |

## Documentos Relacionados

- [folder-structure.md](folder-structure.md) — carpetas y nombres
- [patterns.md](patterns.md) — Form Requests, Resources, Eloquent, Policies, Sanctum, colas, Scramble
- [testing-strategy.md](testing-strategy.md) — Feature contra PostgreSQL, pcov, Pest, Infection
- [ci-local.md](ci-local.md) — la plantilla de CI local y la imagen de producción
