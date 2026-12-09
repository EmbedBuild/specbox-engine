# Arquitectura Laravel - Estrategia de Testing

## Tipos de pruebas

| Tipo | Carpeta | Base de datos | Qué prueba |
|------|---------|---------------|------------|
| Unit | `tests/Unit/` | No | Acciones y clases puras (cálculos, reglas, enums) |
| Feature | `tests/Feature/` | PostgreSQL, `RefreshDatabase` | La API de verdad: rutas, validación, autorización, Resources y la base |
| Mutación | (las mismas) | PostgreSQL, una base por hilo | Que las pruebas fallan cuando el código cambia (`specbox mutar`, Infection) |

`php artisan test` lanza PHPUnit o Pest, el que tenga el proyecto: es la orden de la línea base de SpecBox y la del
CI. Con Pest, en `infection.json5` va `"testFramework": "pest"`.

## Feature contra PostgreSQL

Las pruebas de Feature corren contra PostgreSQL con `RefreshDatabase`, nunca contra SQLite en memoria: tipos, JSON,
índices únicos, claves ajenas y mayúsculas en `like` se comportan distinto. El CI local levanta un PostgreSQL de
usar y tirar por ejecución y pasa la conexión por variables de entorno; en `phpunit.xml`, las `<env>` sin
`force="true"` no las pisan.

```php
final class GuardarTareaTest extends TestCase
{
    use RefreshDatabase;

    public function test_un_miembro_crea_una_tarea(): void
    {
        $proyecto = Proyecto::factory()->conMiembro($user = User::factory()->create())->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/tareas', ['titulo' => 'Revisar', 'proyecto_id' => $proyecto->id])
            ->assertCreated()
            ->assertJsonPath('data.titulo', 'Revisar');

        $this->assertDatabaseHas('tareas', ['titulo' => 'Revisar', 'proyecto_id' => $proyecto->id]);
    }

    public function test_quien_no_es_miembro_recibe_403(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/tareas', ['titulo' => 'x', 'proyecto_id' => Proyecto::factory()->create()->id])
            ->assertForbidden();

        $this->assertDatabaseCount('tareas', 0);
    }

    public function test_el_titulo_es_obligatorio(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/tareas', [])->assertJsonValidationErrors(['titulo', 'proyecto_id']);
    }
}
```

Cada ruta que cambia datos tiene, como mínimo, su caso bueno, el 403 de quien no puede y el 422 de la entrada mala.
Las factories dan datos realistas; un estado con nombre (`conMiembro`) vale más que diez `create([...])`.

## Unit

```php
final class PrecioTest extends TestCase // PHPUnit\Framework\TestCase: sin arrancar Laravel
{
    public function test_redondea_al_centimo_mas_cercano(): void
    {
        $this->assertSame(83, Precio::conIva(69));
    }
}
```

## Cobertura con pcov

`php artisan test --coverage` usa pcov (la imagen de CI lo trae activo). El CI guarda además la cobertura en XML y el
junit en `coverage/infection/`, que la mutación reutiliza para no repetir la batería. `CI_COBERTURA_MIN` pone un
mínimo de líneas (`--min`).

## Pruebas afectadas durante una UC

La cobertura XML de la última batería dice qué pruebas recorren cada fichero (`<covered by>`). Durante una UC,
`specbox phpunit afectadas --uc UC-XXXXX` la usa para lanzar solo las pruebas que recorren lo cambiado desde la rama
base, más las del grupo de la UC, y enseña la lista antes de empezar:

```
Pruebas afectadas por UC-15401: 3 de 6.
  · tests/Feature/PedidoTest.php  Tests\Feature\PedidoTest::test_crea_un_pedido  ← recorre app/Actions/CrearPedido.php
  · tests/Feature/PedidoTest.php  Tests\Feature\PedidoTest::test_rechaza_sin_lineas  ← grupo UC-15401
```

- **Etiquetar con la UC**: `#[Group('UC-15401')]` en la clase o en el método (o `@group UC-15401`, que PHPUnit 11 da
  por obsoleto). Esas pruebas entran siempre, recorran o no lo cambiado.
- **Batería entera, y dice por qué**: sin cobertura, con la cobertura a medias (el CI local la está reescribiendo) o
  con un fichero cambiado que la cobertura no conoce. Con el `<source>` de Laravel (`app/`), eso incluye `routes/`,
  `config/`, `database/`, las vistas Blade y `composer.lock`: tocan a muchas pruebas a la vez.
- **Nada que lanzar**: un cambio solo de documentación, imágenes o carpetas de configuración del repositorio
  (`.github/`, `.claude/`, `.quality/`…).
- PHP es el de la máquina o la orden de `SPECBOX_PHP`; las rutas del contenedor se llevan a las del proyecto. La
  orden no rehace la cobertura: la rehace la batería entera del CI local antes de la PR. `--list` solo enseña la
  lista y `--cobertura <carpeta>` lee otra. Pest no se soporta todavía.

## Mutación con Infection

`specbox mutar` muta solo las líneas de PHP que cambia la rama (`--git-diff-lines` desde el merge-base) y decide con
ellas: rojo si un mutante sobrevive en una línea cambiada, con su fichero y su línea; el MSI mínimo del proyecto no
cuenta. Un superviviente pide una prueba mejor, no subir un porcentaje:

```
Surviving on the changed lines (1):
  · app/Support/Precio.php:10  IncrementInteger → return intdiv($centimos * (100 + $porcentaje) + 51, 100);
```

Aquí faltaba la prueba del redondeo en el límite (`conIva(69)` da 83 con `+ 50` y 84 con `+ 51`).

- **Solo las pruebas que pasan por la línea.** Cada mutante lanza solo las pruebas que pasan por su línea
  (`--only-covering-test-cases`; con PHPUnit, por `--filter`), no los ficheros de prueba enteros que tienen alguna,
  que es lo que hace Infection sin opciones. En un fichero de Feature con decenas de pruebas, cada mutante pasa de
  segundos a milisegundos, y el resumen dice qué modo se usó. `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` (o `true`)
  vuelve a los ficheros enteros; con `0`, `false` o vacía sigue el modo rápido. Una línea cambiada sin ninguna prueba
  que pase por ella sigue saliendo como viva (sin cubrir). Si una línea la cubren tantas pruebas que el filtro
  pasaría de unos 30 000 caracteres, Infection lo acorta (el método entero en vez de cada dato del data provider) y,
  en último caso, lanza los ficheros enteros: nunca más lento que sin la opción.
- **El repaso de los que llegan al tiempo máximo.** Infection da a cada mutante un límite: el menor entre 5 s más 5
  veces lo que tardan sus clases de prueba y el `timeout` de la configuración. Si lo alcanza, lo cuenta como muerto
  aunque ninguna prueba lo detecte, y cerca del límite eso depende de la carga de la máquina: dos pasadas sobre el
  mismo commit daban mutantes distintos. `specbox mutar` vuelve a lanzar solo esos, los de las líneas cambiadas, por
  su id, con la misma orden y el `timeout` triplicado (`SPECBOX_INFECTION_TIEMPO_REPASO=<segundos>` lo fija; con 0,
  un negativo o texto usa el triple y lo avisa). Muere si una prueba falla y sobrevive si pasan; si vuelve a llegar
  al límite, sale aparte como «muere por tiempo» y cuenta como muerto: revísalo, suele ser un bucle sin fin. Más
  tiempo solo ayuda cuando manda el `timeout`; cuando manda el tope de Infection, el repaso ayuda porque lanza solo
  los dudosos, con menos procesos a la vez. Sin `--skip-initial-tests`, el repaso vuelve a pasar la batería inicial.
- **Las pasadas guardadas.** Cada pasada que lanza Infection, también la que acaba «sin comprobar», se guarda en
  `.quality/mutacion/pasadas/<fecha y hora UTC>-<commit corto>-<pid>/`, comprimida con gzip: el informe de SpecBox,
  los de Infection tal cual llegaron y cada mutante con su id, fichero, línea, mutador, estado tras el repaso y la
  huella de su fichero. Un informe de Infection de 42 MB queda en unos 2 MB (con ficheros de más de 32 KB comprime
  bastante menos: 44 MB de ficheros de 30 a 60 KB quedan en 11 MB). Se guardan las 5 más recientes
  (`SPECBOX_MUTAR_PASADAS` cambia el número) y el resumen compara con la anterior: por id y solo en los ficheros con
  el mismo código, lista cada mutante que cambia de resultado (también el que deja de salir, con la misma base), o
  dice «Mismo resultado que la pasada anterior» con los comparados. Infection calcula el id con la ruta del fichero:
  una pasada en la máquina y otra en un contenedor no se pueden comparar, y el resumen lo dice. Para revisar una a
  mano: `zcat .quality/mutacion/pasadas/<pasada>/infection-raiz.json.gz | jq '.escaped'`.
- **Saltados.** Infection no lanza un mutante cuyas clases de prueba tardan todas más que el `timeout`, y no cuenta
  como muerto el que llega al límite cuando sus pruebas ya tardaban más: los dos salen como saltados, sin id en el
  informe, y la mutación queda «sin comprobar». Para esos, sube el `timeout` de la configuración.
- **Una base por hilo.** Con `LARAVEL_PARALLEL_TESTING=1`, Infection da a cada hilo su `TEST_TOKEN` y Laravel crea
  y migra `<base>_test_<n>` para él: los hilos no se pisan. El usuario de la base necesita poder crear bases. Sin
  esa variable, Infection corre con un hilo y el informe lo dice.
- **Solo lo que ve git.** Un PHP nuevo sin `git add` deja la mutación «sin comprobar». Un PHP renombrado y editado se
  muta entero.
- **Mutante equivalente.** Se desactiva en su línea con su motivo: `/** @infection-ignore-all <motivo> */`. Sin
  motivo, la mutación queda en rojo.
- **PHP en Docker.** `SPECBOX_PHP` es la orden que lanza PHP (la plantilla de CI la monta con la red de su
  PostgreSQL, la carpeta común de git en un worktree y las variables que hacen falta).

## Análisis estático y estilo

- **Larastan** (`phpstan.neon`, nivel 6 en la plantilla): entiende Eloquent, los facades y los genéricos de las
  relaciones. Sin errores y sin lista de excepciones; se sube de nivel cuando el proyecto lo aguanta.
- **Pint** (preset de Laravel): el hook de SpecBox lo pasa a los PHP de cada commit (`pint --test`), respetando las
  exclusiones de `pint.json`.

## Reglas

- Una prueba por criterio de aceptación, con el nombre del criterio en la frase de la prueba.
- Nada de `sleep` ni de reloj real: `$this->travelTo(...)` y `Carbon::setTestNow`.
- Servicios externos con `Http::fake()` y `Mail::fake()`; la cola con `Queue::fake()` cuando se prueba que se encola.
- Una prueba que pasa sin el código que prueba no prueba nada: la mutación lo dice.

## Documentos Relacionados

- [overview.md](overview.md) · [patterns.md](patterns.md) · [ci-local.md](ci-local.md)
