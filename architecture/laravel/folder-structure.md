# Arquitectura Laravel - Estructura de Carpetas

La de Laravel 11 y 12 (sin `app/Http/Kernel.php` ni `app/Console/Kernel.php`: el arranque vive en
`bootstrap/app.php`), con tres carpetas más: acciones, Resources y Policies.

## Estructura

```
proyecto/
├── app/
│   ├── Actions/              # Una clase por caso de uso: CrearTarea, CerrarProyecto…
│   ├── Enums/                # Enums de PHP con sus casts
│   ├── Http/
│   │   ├── Controllers/      # Finos: validan con un Form Request, llaman a la acción, devuelven un Resource
│   │   ├── Middleware/
│   │   ├── Requests/         # Form Requests: reglas + authorize()
│   │   └── Resources/        # API Resources: la forma pública de cada respuesta
│   ├── Jobs/                 # Trabajos de la cola (idempotentes)
│   ├── Models/               # Eloquent: relaciones, casts, scopes; sin lógica de negocio
│   ├── Policies/             # Autorización por modelo
│   └── Providers/            # AppServiceProvider: Gates, preventLazyLoading, binds
├── bootstrap/app.php         # Rutas, middleware, excepciones y la ruta de salud (/up)
├── config/                   # Lo único que lee env()
├── database/
│   ├── factories/            # Una por modelo; datos de prueba realistas
│   ├── migrations/           # Reversibles; nunca se edita una ya aplicada
│   └── seeders/
├── routes/
│   ├── api.php               # Rutas de la API (prefijo /api)
│   ├── console.php           # Comandos y tareas programadas (Schedule)
│   └── web.php
├── tests/
│   ├── Feature/              # HTTP de verdad contra PostgreSQL (RefreshDatabase)
│   └── Unit/                 # Acciones y clases puras, sin base de datos
├── scripts/ci-local.sh       # CI local (plantilla de SpecBox) y scripts/ci-local/
├── Dockerfile.ci             # Imagen de las pruebas (PHP 8.4, pcov, Composer)
├── Dockerfile.produccion     # Imagen de producción (FrankenPHP)
├── infection.json5           # Mutación (specbox mutar)
├── phpstan.neon              # PHPStan con Larastan
├── phpunit.xml
└── pint.json                 # Opcional: exclusiones y reglas de Pint
```

## Nombres

| Pieza | Nombre | Ejemplo |
|-------|--------|---------|
| Acción | Verbo + objeto | `CrearTarea`, `CerrarProyecto` |
| Form Request | Verbo + objeto + `Request` | `GuardarTareaRequest` |
| Resource | Modelo + `Resource` | `TareaResource` (y `TareaResource::collection`) |
| Policy | Modelo + `Policy` | `TareaPolicy` |
| Job | Lo que hace | `EnviarResumenSemanal` |
| Migración | Lo que cambia | `2026_12_07_000000_add_cerrada_at_to_tareas_table` |
| Prueba | Lo que comprueba, en frase | `test_un_miembro_sin_permiso_recibe_403` |

El idioma de los nombres del dominio es el del proyecto; los sufijos de Laravel (`Request`, `Resource`, `Policy`)
se mantienen para que Larastan y los generadores de `artisan make:` los reconozcan.

## Convenciones

- Un controlador por recurso (`TareaController` con `index`, `store`, `show`, `update`, `destroy`); una acción
  que no encaja en REST va a un controlador invocable (`__invoke`).
- Las rutas de la API con nombre (`->name('tareas.store')`) y agrupadas por middleware (`auth:sanctum`).
- Las acciones no reciben la `Request`: reciben datos ya validados y el usuario.
- Los modelos no llaman a servicios externos; eso es de una acción o de un Job.

## Documentos Relacionados

- [overview.md](overview.md) · [patterns.md](patterns.md) · [testing-strategy.md](testing-strategy.md) ·
  [ci-local.md](ci-local.md)
