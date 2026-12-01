Ya he leído todo y lo he comparado con el código. Esta es la revisión.

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 284,118,1132,66 | El aviso «Tienes 3 acciones pendientes» es lo primero que se ve bajo el título, con su número. |
| C-02 | cumple | 1440 | 284,216,1132,247 | Hay una tarjeta por proyecto y cada una lleva su estado en una píldora («Activo», «En pausa»). |
| C-03 | cumple | 390 | 16,208,358,494 | Las dos tarjetas enseñan preguntas, decisiones y la fecha «30 sept». |
| C-04 | no cumple | 1440 | 886,281,505,32 | El aviso dice 3, pero las tarjetas suman 1 + 2 + 4 + 0 = 7, porque «App de reservas» enseña «4 preguntas». |
| C-05 | cumple | 1440 | 284,30,1132,433 | En la zona del cliente todo está en lenguaje llano. Los términos de administración de la barra lateral los justifica el brief: «la navegación enseña también la sección «Administración»». |
| F-01 | cumple | 390 | 0,0,390,900 | La medición da scrollWidth 390/390 y 1440/1440, sin nada que sobresalga, y la captura lo confirma. |
| F-02 | cumple | 1440 | 284,30,1132,433 | Medición sin hallazgos; ningún texto está pintado con degradado. |
| F-03 | cumple | 1440 | 284,216,1132,247 | Medición sin hallazgos; las tarjetas tienen un borde de 1 px uniforme. |
| F-04 | cumple | 1440 | 24,198,110,16 | Medición sin hallazgos; «ADMINISTRACIÓN» es una cabecera de grupo de la navegación, no un rótulo sobre un título. |
| F-05 | no cumple | 1440 | `.transition-all` | La medición no da hallazgos, pero los enlaces de la barra lateral usan la clase `transition-all`, que en el CSS es `transition-property:all`. |
| F-06 | cumple | 390 | 0,852,390,48 | Medición sin hallazgos; los iconos son SVG de trazo, no emojis. |
| F-07 | cumple | 1440 | 886,281,505,76 | Medición sin hallazgos; el texto secundario y el de los chips se lee bien sobre su fondo. |
| F-08 | cumple | 390 | 0,852,390,48 | Medición sin hallazgos; las pestañas inferiores y los enlaces laterales (h-10) llegan al mínimo. |
| F-09 | cumple | 1440 | 762,420,52,18 | Medición sin hallazgos; las fechas van en `font-mono`, que ya tiene cifras de ancho fijo. |
| F-10 | cumple | 390 | `.sb-btn` | Medición sin hallazgos; hay `:active`, `:focus-visible` y `:disabled` definidos. |
| F-11 | cumple | 1440 | `.motion-reduce\:transition-none` | Medición sin hallazgos; un `@media (prefers-reduced-motion: reduce)` anula transiciones y animaciones. |
| F-15 | no cumple | 1440 | 886,281,505,32 | «4 preguntas» no sale del brief, que dice «0 preguntas» para «App de reservas». |
| F-16 | cumple | 1440 | `.sb-btn` | Hay un contorno `:focus-visible` global para `a[href]` y `button`, y uno propio en `.sb-btn` y en las pestañas. |
| F-17 | cumple | 1440 | 284,216,1132,247 | Títulos, píldoras, chips, separadores y fechas comparten eje en las dos tarjetas. |
| F-18 | cumple | 390 | 16,208,358,494 | Ningún título ni chip queda cortado a 390, aunque los `h3` llevan `truncate`. |
| F-19 | cumple | 1440 | 284,30,1132,433 | Título de página, título de tarjeta, cuerpo y chips tienen tamaños y pesos distintos. |
| F-20 | no cumple | 1440 | 1325,241,66,20 | «En pausa» usa el mismo ámbar de aviso que «1 pregunta para ti» (`text-warning-text`), así que un mismo color significa dos cosas. |

## Observaciones
- La medición de `transition-all` da 0 aunque el código usa esa clase en los enlaces de la barra lateral. Conviene revisar el detector.
- A 390 px, «Tienes 3 acciones pendientes» y «VER TODAS» quedan pegados en una sola línea (16,110,358,66), casi sin aire entre ellos.
- «App de reservas» no tiene descripción, mientras que «Reforma de la sede» sí. Coincide con el brief, pero las dos tarjetas quedan desiguales.
- Las fechas van en monoespaciada sin ser tabla ni serie. Es un leve disfraz «técnico» (defaults.md, Tipografía).
- La paleta es gris con un acento oscuro. El color solo trabaja en los chips y las píldoras de estado.
- Las acciones pendientes de «Reforma de la sede» van en dos colores (ámbar y azul) aunque significan lo mismo: algo que espera a la persona.

## Tres problemas prioritarios
1. **F-15** (1440, 886,281,505,32): «App de reservas» enseña «4 preguntas» cuando el brief dice «0 preguntas». Hay que poner la cifra del brief.
2. **C-04** (1440, 886,281,505,32): por esa misma cifra, el aviso de 3 acciones no cuadra con lo que suman las tarjetas (7). Con 0 preguntas vuelve a cuadrar: 1 + 2 = 3.
3. **F-20** (1440, 1325,241,66,20): «En pausa» comparte el ámbar de «1 pregunta para ti». Hay que darle a «En pausa» un tono neutro y dejar el ámbar solo para lo que espera a la persona.