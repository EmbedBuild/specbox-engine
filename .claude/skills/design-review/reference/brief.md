# Brief de pantalla

El brief es lo que más mejora una pantalla diseñada por un agente. En la prueba UC-9001, quitarlo
bajó la puntuación 5,75 puntos sobre 40 de media, y en una de las dos pantallas el agente diseñó
otra prueba de otro campeonato con otros datos. Un brief corto y concreto vale más que una guía de
estilo larga.

## De dónde sale cada campo (y qué no se pregunta)

| Campo | Fuente, en este orden | Se pregunta solo si… |
|---|---|---|
| Producto y contexto | `doc/app/app_prd.md` (visión) → PRD de la feature | no hay ninguno de los dos |
| Quién la usa | Audiencia del PRD → `app_prd.md` (audiencia) → `app_market.md` (ICP) | la pantalla es para alguien que no aparece en ninguno |
| Cuándo y dónde la usa | Audiencia del PRD (contexto de uso) → AC de la UC | no se puede deducir (frecuencia, dispositivo, prisa) |
| Las tres preguntas | JTBD del PRD y de `app_market.md` → AC de la UC | casi siempre: confírmalas con quien pide la pantalla |
| Contenido de la pantalla | «Interacciones UI» del PRD → AC de la UC → pantallas de la UC | falta una pieza que los AC exigen |
| Datos reales | Ejemplos del PRD y de los AC → fixtures, seeds, documentación del dominio | no hay ninguna fuente: pide 6-10 filas de ejemplo |
| Superficie | [surfaces.md](surfaces.md) | la pantalla mezcla dos superficies |
| Marca y sistema | `app_spec.md` (Brand & Visual) → tokens → `doc/design/DESIGN.md` | nunca: si no hay, se dice «sin sistema» |
| Restricciones técnicas | `app_spec.md` (stack) → plan de la feature | nunca |

Usa `get_inheritable_values_tool(app_prd_content, app_spec_content)` para no repreguntar lo que el
canon ya responde. Si el MCP es remoto, pásale el contenido de los ficheros, no sus rutas.

## Reglas de los datos

- **Reales o marcados.** Un dato que no sale de una fuente del proyecto va como `[DATO REAL: qué
  falta]`, visible en la pantalla. Nunca se inventa para que la pantalla «quede completa».
- **Personas ficticias, dominio real.** Si los datos reales tienen nombres de personas, usa nombres
  inventados verosímiles en el idioma del producto y conserva todo lo demás: categorías, importes,
  estados, fechas, volúmenes.
- **Volumen real.** Indica cuántos elementos hay de verdad (129 participantes, 8 propuestas) aunque
  se muestren menos. El diseño de una lista de 8 no es el de una de 129.
- **Cifras que cuadran.** Los totales del resumen tienen que salir de las filas de ejemplo.
- **Fechas y formatos del idioma del producto**, y la fecha de «hoy» fijada en el brief.

## La lista de comprobación

El brief termina con su **lista de comprobación**: lo que la pantalla tiene que dejar ver para
cumplirlo, punto a punto. Con ella se revisa cualquier diseño de la pantalla (candidato de Stitch o
Claude Design, o código), y el veredicto sale de sus puntos (ver [rubric.md](rubric.md)).

- **Se escribe con el brief**, antes de que exista ningún diseño de la pantalla. Una lista escrita
  mirando la pantalla describe la pantalla, no el encargo.
- **Uno o más puntos por pregunta.** Ninguna de las preguntas puede quedar sin punto.
- **Un punto por pieza y por estado** que el brief pida, y otro por cada dato o restricción que una
  pantalla podría saltarse (un total, lo que el sistema NO hace).
- **Sale de** dice de qué parte del brief sale el punto: `pregunta N`, `pieza N` (o `pieza` si el
  brief cuenta sus piezas en prosa), `dato`, `estado` o `restricción`.
- **Criterio:** el de la rúbrica que comprueba (1 especificidad, 2 jerarquía, 6 estados, 7
  responsive son de tarea; 3, 4, 5 y 8, de estética).
- **Esencial = sin él la pantalla incumple el brief.** Un punto esencial que no se cumple bloquea.
- **Qué se comprueba:** algo que se ve en una captura («quien falta por verificar se ve sin buscar,
  con su box»), no un juicio («la lista es clara»).
- **Frase del brief:** una cita literal del brief, entre «». La comprobación la busca en el brief.
- **Como mucho 20 puntos.** Los puntos fijos de la plataforma (desbordamiento, contraste, área de
  pulsación, foco…) no se escriben: viven en [rubric.md](rubric.md) y se añaden solos.

Antes de dar el brief por bueno:

```bash
node ~/.claude/skills/design-review/scripts/checklist.mjs check doc/design/{feature}/{pantalla}.brief.md
```

Sale con 1 y dice qué falla si una pregunta queda sin punto, un punto no dice de dónde sale, la lista
pasa de 20 puntos o una frase no está en el brief.

## Interacciones (opcional, UC-13404)

Lo que solo aparece al usar la pantalla (un menú que se abre, el foco en el buscador, el detalle al
pasar por encima) no sale en una captura en reposo. Si la pantalla lo tiene, el brief nombra hasta
3 interacciones en su sección «## Interacciones», con la tabla `| Interacción | Acción | Elemento |`:
la acción es `clic`, `foco` o `encima`, y el elemento, un selector CSS que esté en el código.

`verify --brief` captura la pantalla a 1440 y 390 después de cada una y le pasa las reglas en ese
estado; lo que solo aparece entonces es un hallazgo marcado con la interacción. La lista completa
lleva un punto por cada una (I-01…, criterio 6), que el revisor juzga sobre sus capturas. Si el
elemento no se ve en ningún ancho, el informe dice «interacción no encontrada» y no hay captura.
`checklist.mjs check` avisa de más de 3 interacciones, de una acción desconocida o de una sin elemento.

## Marcas pedidas (opcional, UC-14102)

`verify` cuenta en cada pantalla las marcas de [defaults.md](defaults.md) («Lo que se rehúsa»), y con
3 o más avisa de una pantalla de plantilla. Si el producto pide una de esas soluciones (la marca usa
Fraunces, el cartel del evento encadena datos con puntos medios), el brief lo dice en «## Marcas
pedidas», una fila por entrada con la frase que lo pide entre «»: esa marca sale como «pedida por el
brief» y no cuenta. Lo que ya está en los tokens del sistema de diseño (una familia o los colores de
la marca) se reconoce solo.

## Plantilla

```markdown
# Brief: {pantalla} ({superficie})

## Producto y contexto
{2-4 frases: qué es el producto, qué parte es esta pantalla y qué NO hace el sistema
(lo que vive en otro sitio).}

## Quién la usa y para qué
{Rol, frecuencia, dispositivo y situación (por ejemplo: oficina de carrera, portátil, varias veces al día).}

Tiene que responder en segundos a:
1. {pregunta 1}
2. {pregunta 2}
3. {pregunta 3}

## Pantalla a construir
1. {pieza}: {qué muestra y qué acciones tiene}
2. …
N. Estados: vacío ({cuándo}), carga ({dónde}) y error ({cuál}), **en su sitio real**, no solo en
   una vitrina.

## Interacciones
{Opcional, hasta 3. Quítala si la pantalla no tiene nada que aparezca al usarla.}
| Interacción | Acción | Elemento |
|---|---|---|
| {nombre corto} | {clic, foco o encima} | `{selector CSS}` |

## Datos reales de ejemplo
{Tabla o lista con los datos. Hoy es {fecha}. Lo que falta, como [DATO REAL: …].}

## Marca y sistema
{Sistema de diseño y tokens, o «sin sistema: la dirección decide».}

## Marcas pedidas
{Opcional. Quítala si el producto no pide nada de «Lo que se rehúsa».}
| Entrada | Frase que lo pide |
|---|---|
| {R-NN de defaults.md} | «{frase literal del brief o de la marca}» |

## Restricciones técnicas
- Stack: {…}
- Modo: {claro/oscuro}. Idioma y formatos: {…}.
- Anchos: 1440, 1024, 768, 390 y 320 px sin scroll horizontal.
- Accesibilidad: contraste AA, foco visible, áreas de pulsación de 44 px en táctil y 40 px en escritorio.
- Sin datos inventados, sin lorem ni marcas tipo «Acme».

## Lista de comprobación
| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | {1-8} | pregunta 1 | sí | {lo que la pantalla deja ver, comprobable en una captura} | «{cita literal del brief}» |
| C-02 | {1-8} | {pregunta N, pieza N, dato, estado o restricción} | {sí o no} | … | «…» |
```

## Ejemplo completo (de la prueba UC-9001)

> # Brief: Participantes de la prueba (Operate)
>
> ## Producto y contexto
> PaddockManager gestiona el Campeonato de España de Superbike. Las inscripciones y los pagos son de
> la federación, no de esta pantalla.
>
> ## Quién la usa y para qué
> El director técnico, durante el fin de semana de carrera, en un portátil de la oficina y a veces
> en el móvil del paddock. Tiene que responder en segundos a:
> 1. ¿Quién falta por verificar moto o equipo, y en qué box está?
> 2. ¿Quién tiene algo que resolver en oficina antes de salir a pista?
> 3. ¿Cómo va cada categoría?
>
> ## Pantalla a construir
> 1. Estado por categoría: verificados frente a pendientes.
> 2. Lista de participantes con búsqueda, filtro por categoría y por pendiente.
> 3. Ficha del participante seleccionado, con sus avisos de oficina.
> 4. Estados: lista vacía, carga (skeleton) y error al importar el Excel, en su sitio real.
>
> ## Datos reales de ejemplo
> 129 participantes, 104 verificados y 8 filas reales con dorsal, categoría, box y estado de
> verificación.
>
> ## Restricciones técnicas
> - Anchos: 1440 y 390 px sin scroll horizontal.
>
> ## Lista de comprobación
> | Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
> |---|---|---|---|---|---|
> | C-01 | 2 | pregunta 1 | sí | Quien falta por verificar moto o equipo se ve sin buscar, con su box | «¿Quién falta por verificar moto o equipo, y en qué box está?» |
> | C-02 | 2 | pregunta 2 | sí | Los avisos de oficina se ven en la lista, no solo en la ficha | «¿Quién tiene algo que resolver en oficina antes de salir a pista?» |
> | C-03 | 2 | pregunta 3 | no | Cada categoría enseña sus verificados y sus pendientes | «¿Cómo va cada categoría?» |
> | C-04 | 1 | dato | sí | Los totales son 129 y 104, y cuadran con las filas | «129 participantes, 104 verificados» |
> | C-05 | 6 | pieza 2 | no | La lista se busca y se filtra por categoría y por pendiente | «búsqueda, filtro por categoría y por pendiente» |
> | C-06 | 6 | estado | no | Vacío, carga y error están en su sitio, no en una vitrina | «lista vacía, carga (skeleton) y error al importar el Excel, en su sitio real» |
> | C-07 | 1 | restricción | sí | Nada de la pantalla habla de inscripciones ni de pagos | «Las inscripciones y los pagos son de la federación» |

La restricción C-07 deja fuera de la pantalla lo que el producto no hace; sin ella, un diseño de
«inscripciones» tiende a inventar estados de pago. Los puntos fijos de la web (desbordamiento a 390
px, contraste, área de pulsación, foco…) no están en la lista: se añaden solos.
