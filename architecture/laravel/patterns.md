# Arquitectura Laravel - Patrones

## Controlador fino + acción

```php
// app/Http/Controllers/TareaController.php
final class TareaController extends Controller
{
    public function store(GuardarTareaRequest $request, CrearTarea $crear): TareaResource
    {
        return new TareaResource($crear($request->user(), $request->validated()));
    }

    public function destroy(Tarea $tarea, BorrarTarea $borrar): Response
    {
        $this->authorize('delete', $tarea);
        $borrar($tarea);

        return response()->noContent();
    }
}
```

```php
// app/Actions/CrearTarea.php
final class CrearTarea
{
    /** @param array{titulo: string, proyecto_id: int, vence_el?: string|null} $datos */
    public function __invoke(User $autor, array $datos): Tarea
    {
        return DB::transaction(function () use ($autor, $datos): Tarea {
            $tarea = $autor->tareas()->create($datos);
            TareaCreada::dispatch($tarea);

            return $tarea;
        });
    }
}
```

La acción se prueba sola (Unit, o Feature si toca la base) y el controlador solo con su prueba HTTP.

## Validación: Form Requests

```php
final class GuardarTareaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', [Tarea::class, $this->integer('proyecto_id')]);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'titulo' => ['required', 'string', 'max:200'],
            'proyecto_id' => ['required', 'integer', Rule::exists('proyectos', 'id')],
            'vence_el' => ['nullable', 'date', 'after:today'],
        ];
    }
}
```

- `$request->validated()` es lo único que pasa a la acción.
- Un 422 con los errores por campo sale solo; su prueba de Feature comprueba el campo (`assertJsonValidationErrors`).
- Para una validación pequeña dentro del propio controlador vale `$request->validate([...])`.

## Respuestas: API Resources

```php
final class TareaResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'titulo' => $this->titulo,
            'vence_el' => $this->vence_el?->toDateString(),
            'proyecto' => new ProyectoResource($this->whenLoaded('proyecto')),
            'puede_borrar' => $request->user()?->can('delete', $this->resource) ?? false,
        ];
    }
}
```

`whenLoaded` evita consultas escondidas: el Resource enseña la relación solo si el controlador la cargó.

## Eloquent

```php
final class Tarea extends Model
{
    use HasFactory;

    protected $fillable = ['titulo', 'proyecto_id', 'vence_el'];

    /** @return BelongsTo<Proyecto, $this> */
    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class);
    }

    /** @param Builder<Tarea> $query */
    public function scopePendientes(Builder $query): void
    {
        $query->whereNull('cerrada_at');
    }

    protected function casts(): array
    {
        return ['vence_el' => 'date', 'cerrada_at' => 'datetime', 'estado' => EstadoTarea::class];
    }
}
```

- Carga ansiosa donde se recorre una relación: `Tarea::with('proyecto')->pendientes()->paginate()`.
- `Model::preventLazyLoading(! app()->isProduction())` en `AppServiceProvider`: una N+1 rompe las pruebas.
- Los tipos genéricos en los docblocks (`BelongsTo<Proyecto, $this>`) son los que Larastan comprueba.
- Escrituras que van juntas, en `DB::transaction`.

## Migraciones reversibles

```php
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tareas', function (Blueprint $table): void {
            $table->timestamp('cerrada_at')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('tareas', function (Blueprint $table): void {
            $table->dropColumn('cerrada_at');
        });
    }
};
```

- `down()` siempre, y probado: `php artisan migrate:rollback --step=1` y `migrate` otra vez en una base de usar y tirar.
- Una migración aplicada en otro entorno no se edita: se añade otra.
- Un cambio que borra datos (`dropColumn`, `Schema::drop…`, `->delete()`, `truncate`) lo marca la pasada por riesgo de
  la historia: revisión única antes de fusionar.

## Autorización: Policies y Gates

```php
final class TareaPolicy
{
    public function delete(User $user, Tarea $tarea): bool
    {
        return $tarea->proyecto->miembros()->whereKey($user->id)->wherePivot('rol', 'admin')->exists();
    }
}
```

```php
// AppServiceProvider::boot()
Gate::define('ver-informes', fn (User $user): bool => $user->es_responsable);
```

- Cada acción protegida pasa por `authorize` (en el controlador o en el `authorize()` del Form Request).
- La prueba de Feature comprueba el 403 de quien no puede, no solo el 200 de quien puede.

## Sanctum

- API para otra aplicación o un móvil: tokens personales (`$user->createToken('nombre', ['tareas:escribir'])`) y
  rutas con `auth:sanctum`; las habilidades del token se comprueban con `tokenCan`.
- SPA en el mismo dominio: autenticación por cookie de sesión de Sanctum (sin tokens en el navegador).
- En las pruebas: `Sanctum::actingAs($user, ['tareas:escribir'])`.

## Colas y tareas programadas

```php
final class EnviarResumenSemanal implements ShouldQueue, ShouldBeUnique
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public readonly int $proyectoId) {}

    public function handle(GenerarResumen $generar): void
    {
        // Idempotente: si ya se envió esta semana, no hace nada.
    }
}
```

```php
// routes/console.php
Schedule::job(new EnviarResumenSemanal(1))->weeklyOn(1, '8:00')->onOneServer();
```

- Los trabajos se repiten si fallan: idempotentes, con `$tries` y, si hace falta, `ShouldBeUnique`.
- En producción corren `php artisan queue:work` y `php artisan schedule:work` (o el cron de `schedule:run`) junto al
  servidor web; con la cola en base de datos no hace falta Redis.
- En las pruebas, `Queue::fake()` comprueba que se encola; el trabajo se prueba llamando a `handle` directamente.

## Contrato OpenAPI con Scramble

Scramble genera el OpenAPI leyendo el código. El contrato se guarda en un fichero versionado (se exporta con
`php artisan scramble:export`) y no se edita a mano. La plantilla de CI no lo comprueba: si el proyecto publica su
contrato, añade al bloque `calidad` un paso que exporte y compare con el fichero versionado.

Dos trampas conocidas de Scramble 0.13:

1. **Infiere el cuerpo de la petición solo de `Validator::make` o `validate` dentro de la acción.** Si la
   validación va en otro sitio, revisa en el contrato generado que el cuerpo de esa petición está.
2. **Consulta la base de datos (`Schema::hasTable`) si una respuesta lee propiedades del modelo sin cast**, y rompe
   la generación sin base. Da su cast a lo que devuelve la respuesta, para que generar el contrato no necesite base.

## Documentos Relacionados

- [overview.md](overview.md) · [folder-structure.md](folder-structure.md) · [testing-strategy.md](testing-strategy.md)
  · [ci-local.md](ci-local.md)
