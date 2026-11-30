## Revisión: landing de «Propuestas» (Persuade)

**Mediciones previas.** No hay scroll horizontal: `scrollWidth` = 390 y 1440, sin elementos que sobresalgan. El JSON no trae hallazgos, pero el detector se dejó dos cosas que sí están en el código: la línea 358 quita el foco del botón de envío, y el rotulador amarillo es un tell. En las dos capturas la cabecera sticky aparece a media página, encima del titular a 1440 y de «Lo que ves tú» a 390. Es un efecto de la captura de página completa y no lo penalizo, pero el titular a 1440 lo he juzgado en el código (`pantalla.html:383`). Contraste comprobado a mano: `--tinta-2` sobre blanco da unos 6,9:1, sobre `--mesa` unos 6,1:1, y el borde de campo sobre blanco unos 3,6:1. Todos cumplen AA.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | Está pensada para este producto: la hoja con «Aquí se frenó 4 min 35 s» (`:412`), el PIN en el móvil (`:547-557`) y el texto en español de España, sin «Acme». Pero hay cifras que no salen del brief: los tiempos de las demás secciones, 1 min 05 s, 2 min 10 s, 50 s y 20 s (`:484-488`); tres aperturas con fecha, hora y dispositivo (`:498-500`), y «Válida hasta 5/11/2026» (`:473`). Esa fecha ya ha caído (hoy es 30/11/2026) y la propuesta sigue «pendiente». |
| 2 | Jerarquía | 4 | En el primer viewport, a los dos anchos, se responden las tres preguntas: la ventaja (`:386`), enlace y PIN sin cuenta (`:386`) y precio (`:391`, «gratuito, precios no decididos»). Hay una pieza central fuerte. El reproche: el hero y «Lo que ves tú» cuentan la misma historia, Inversión resaltada y 4 min 35 s, con el mismo recurso (`:407` y `:486`). |
| 3 | Tells | 3 | (a) Papel con rotulador amarillo como voz de la landing: `--fluor` (`:78`), `.fluor` (`:163-166`) y hasta en `::selection` (`:107`). (b) Animación al cargar desde `scale:0` (`:177`, `:180`). (c) Tarjeta dentro de tarjeta en el formulario (`:317-318`). No hay eyebrows, raya, `→`, degradados, bordes laterales ni emojis, y la numeración 1/2/3 es una secuencia real. |
| 4 | Tipografía | 4 | Literata para la voz y Archivo para la interfaz, una pareja elegida con intención. La escala es clara, la medida está acotada (`max-width:30em`, `:141`, `:206`) y las cifras del panel usan `tabular-nums` (`:234`, `:241`, `:248`). Reproche: abusa de texto de 13 px (`.8125rem`) en leyendas y notas (`:156`, `:233`, `:338`). |
| 5 | Color | 4 | Tinta azul marino sobre blanco y `--mesa` entonada, con un color por significado: verde para aceptada (`:79`), rojo para error (`:81`) y amarillo para «aquí se frenó». Cumple AA. Cuelga del default del rotulador, ya contado en el criterio 3. |
| 6 | Estados y acabado | 3 | Los errores inline están en su sitio real (`:634`, `:639`, `:652`) y además en la vitrina al pie, que el brief permite. Hay `hover`, `:active` y `disabled` (`:122-135`), y áreas de pulsación de 44 px en táctil (`:128`). Pero **`:358` anula el foco del botón principal del formulario**. Los radios no son concéntricos en escritorio: escena de 1,5rem con 2,5rem de padding frente a un objeto de 0,875rem (`:88-89`); solo se corrige en móvil (`:96`). |
| 7 | Responsive | 4 | Sin desbordamiento (medido). El panel se reorganiza con container queries (`:262-268`), la cabecera conserva nombre y CTA (`:119`) y los pasos y las FAQ pasan a una columna. Reproche: a 390 los dos móviles apilados ocupan unos 1.150 px de página. |
| 8 | Movimiento | 3 | No hay `transition: all`, se usa ease-out y se respeta `prefers-reduced-motion` (`:176`, `:192-194`). Fallos: animación al cargar en el hero (`:177-178`), barrido desde `scale:0` (`:180`), icono desde `scale:.25` (`:189`) y duraciones de 300 ms, que no son «menos de 300» (`:177`, `:183-184`). |

**Total: 28/40 · Veredicto: Block**

El bloqueo se debe solo al defecto alto. El brief pide expresamente «foco visible», y `:358` lo elimina en el botón que convierte. Se arregla en una línea; sin él, la pantalla quedaría en Needs changes.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:358` | `#enviar:focus-visible { outline:none !important; box-shadow:none !important }` deja sin foco visible el botón «Pedir acceso anticipado». Incumple la accesibilidad que pide el brief. | Borrar la regla para que se aplique el `:focus-visible` global (`:108`). |
| Media | `:484-488`, `:498-500`, `:473` | Cifras y filas inventadas: tiempos de cuatro secciones, fechas, horas y dispositivos de tres aperturas, y una validez ya vencida. El brief solo da 3 aperturas, 9 min y 4 min 35 s en Inversión. | Dejar lo que da el brief y marcar el resto como `[DATO DE EJEMPLO]` o `[CIFRA REAL]`, sin inventar valores nuevos. Si se mantiene la fecha de validez, que no esté vencida respecto al ejemplo, o va como marcador. |
| Media | `:176-181`, `:189` | Animación al cargar en el hero, barrido desde `scale:0` e icono de éxito desde `scale:.25`. | Quitar la animación de carga del hero, o hacer que empiece en `scale:.95` con opacidad. Bajar duraciones a ≤ 250 ms (`:177`, `:183-184`). |
| Media | `:78`, `:107`, `:163-166` | El rotulador amarillo sobre papel está en la lista de defaults («visto dos veces en UC-9001»), y además se usa en `::selection`, que no tiene nada que ver con «aquí se frenó». | Justificarlo por escrito como el único marcador de «dónde se frenó el cliente», o cambiarlo. Quitarlo de `::selection`. |
| Baja | `:88-89`, `:151`, `:228`, `:317-318` | Radios no concéntricos en escritorio: escena de 1,5rem, padding de 2,5rem y panel o formulario de 0,875rem. | Usar `--r-escena: calc(var(--r-objeto) + var(--pad-escena))` en todos los anchos, como ya hace `:96`. |
| Baja | `:317-318` | El formulario es una tarjeta blanca dentro de un bloque `--mesa`, sin un objeto que lo justifique (a diferencia de la hoja y el panel). | Quitar una de las dos capas: o el fondo `--mesa` o la tarjeta. |
| Baja | `:400-420`, `:574-576` | Contenido de la propuesta de ejemplo que el brief no da, como «Desglose por fases y forma de pago» o «Calendario de citas, recordatorios y un panel…». | Reducirlo a los nombres de sección del brief, o marcarlo como texto de ejemplo. |
| Baja | `:407` y `:486` | El hero y el panel repiten la misma jugada: resaltar Inversión con 4 min 35 s. | En el hero, quedarse con la hoja y la anotación. En el panel, que mande la barra y la nota (`:486`) sin un segundo rotulador. |

## Tres problemas prioritarios

1. **`pantalla.html:358`**: borrar la regla que quita el foco a `#enviar`, para que el botón que convierte tenga foco visible como exige el brief.
2. **`pantalla.html:473`, `:484-488`, `:498-500`**: sustituir los tiempos por sección, las aperturas fechadas y la validez vencida por los datos del brief o por marcadores `[CIFRA REAL]`.
3. **`pantalla.html:176-181` y `:189`**: eliminar la animación de carga desde `scale:0` del hero y el icono desde `scale:.25`, y dejar las transiciones en ≤ 250 ms con opacidad o `scale` ≥ 0,95.