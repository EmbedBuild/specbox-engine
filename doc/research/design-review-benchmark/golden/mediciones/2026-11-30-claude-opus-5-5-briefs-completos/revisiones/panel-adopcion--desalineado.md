Ya he revisado el CSS y el HTML. Esta es la revisión.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Todas las cifras, filas y textos visibles salen del brief: el embudo 332 → 26 → 9, la tabla de cohortes, las barras de board, plataforma y origen, y las fuentes con «Dato de hace 3 sem.». Las 105 cifras del JSON (`numeros`) cuadran con el brief. Hay dos cosas sin fuente. El `<title>` y las metas (líneas 9-32) llevan copy de landing que el brief no da: «Torre de control del motor agéntico», «MCP-ready, Postgres native, sin vendor lock-in». La etiqueta «Rango» del selector a 390 (líneas 162 y 212) tampoco está en el brief. |
| 2 | Jerarquía | 4 | Cada pregunta tiene su respuesta en negrita en la columna izquierda y el gráfico a la derecha. Las tres preguntas del brief se contestan en las cuatro primeras bandas. La caída del 8 % se ve sola gracias al color y a ▼. Lo que falla: en el primer gráfico no se distinguen Cloud, Otros boards y FreeForm, y la página mide 3.532 px a 1440. |
| 3 | Tells | 4 | Hay uno sin justificar: la paleta gris con un único acento de tinta (línea 145: `--accent: var(--ink-900)` y `--chart-1/2/3` de la misma rampa ink). Los demás los justifica el brief: «Acme» es la organización de demostración, ▲ y ▼ vienen en sus textos, «Al día · 6.32.0» y «Native Backend · Postgres» también, «SUPERADMIN» va en mayúsculas en el brief, y la cifra principal por pregunta la pide el brief en «Qué enseña la pantalla». |
| 4 | Tipografía | 4 | Usa IBM Plex Sans y reserva Plex Mono para ejes y cifras de las barras, que es su sitio. La escala de tokens está clara (`--text-display-*`, `--text-metric`, `--text-data-*`) y `tabular-nums` está en todas las cifras (líneas 156, 162 y 212). En cambio, las fuentes van a 12 px en ink-500 y en la columna estrecha de 1440 se hacen bloques densos de 5 o 6 líneas. |
| 5 | Color | 3 | El color trabaja en muy pocos sitios: los deltas verde y rojo y la caída del embudo. Las series del gráfico de adopción y del de versiones son tres grises (#1a1b1e, #55585e y #8a8d93). Cloud y Otros boards casi no se separan, y Cloud es justo la serie que importa. Los tramos de la tabla de cohortes también son grises, y el tramo «Menos de 20 %» apenas se distingue del blanco. Medición: contraste de texto 0. |
| 6 | Estados y acabado | 4 | Los estados vacíos están en su sitio real: la celda discontinua «aún no ha pasado» en cohortes y «Sin histórico todavía» en Marketplace. La medición da 0 en estados de controles y en áreas de pulsación. La región de cohortes tiene `tabindex="0"` y `aria-label`. En la captura congelada no se ve ningún skeleton ni error, y no se puede comprobar. |
| 7 | Responsive | 4 | `scrollWidth` es 390 y 1440, sin desbordamiento (medido). A 390 los segmentos de periodo pasan a un select y hay barra inferior. Pero la tabla de cohortes se recorta en Sem 4 u Sem 8 dentro de `overflow-x-auto` (línea 212) sin ningún aviso de que se puede desplazar, y la página llega a 6.755 px. |
| 8 | Movimiento | 4 | No hay `transition: all`. `prefers-reduced-motion` anula transiciones y animaciones, también el bucle `sb-pulse` (línea 145). Pero hay transiciones de `color`, `background-color` y `width`, no solo `transform` y `opacity`, y se usa `duration-300` (líneas 145 y 162), en el límite de la rúbrica. |

**Total: 31/40 · Veredicto: Needs changes**

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | Gráfico «¿Cuánta gente usa SpecBox?» y «Activas por versión»; tokens `--chart-1/2/3` (línea 145) | Las tres series son grises muy próximos: Cloud (#1a1b1e) y Otros boards (#55585e) no se distinguen en la captura. | Dar a Cloud, y a «Al día» en el gráfico de versiones, un tono propio, y dejar los grises para el resto. |
| Media | Tabla de cohortes y leyenda (captura 1440, banda «¿Se queda?») | Los tramos son una rampa de gris. El de «Menos de 20 %» casi no contrasta con el fondo y la leyenda de cuatro tramos no se puede leer. | Usar una rampa de un solo tono con al menos 3:1 entre tramos y frente al fondo. |
| Baja | `pantalla.html:9-32` | `<title>`, `description` y `og:*` llevan copy de landing que no sale del brief. | Poner como título «Adopción · SpecBox Cloud» y quitar las afirmaciones sin fuente. |
| Baja | `pantalla.html:162` y `:212`, «Rango» a 390 | Es una etiqueta visible que no está en el brief. | Llevar el nombre del control a `aria-label`, o mostrarlo como `[DATO REAL: etiqueta del selector]`. |
| Baja | Cohortes a 390 (línea 212, `overflow-x-auto`) | Sem 8 queda fuera sin ningún aviso de scroll. | Añadir un degradado o sombra en el borde derecho, o fijar la columna «Cohorte» con `sticky`. |
| Baja | Embudo, «Directa del Marketplace» (captura 1440) | «punto de partida» se parte en dos líneas y no se alinea con las filas de «Desde el site». | Dar a la columna de nota el mismo ancho que en «Desde el site». |
| Baja | Línea 145, `transition-property` y `duration-300` | Hay transiciones de propiedades de color y de `width`, y una duración de 300 ms. | Bajar a 150-200 ms con `ease-out` y animar las barras con `transform: scaleX`. |

## Tres problemas prioritarios

1. **Series del primer gráfico (`--chart-1/2/3`, línea 145):** hay que darle a Cloud un color propio, porque ahora la pregunta principal de la pantalla se lee con tres grises que no se distinguen.
2. **Rampa de la tabla de cohortes (banda «¿Se queda?»):** hay que pasar a una rampa de un solo tono con contraste suficiente entre tramos, para que la leyenda de cuatro niveles se pueda leer de verdad.
3. **Cohortes a 390 (línea 212):** hay que indicar que la tabla se desplaza o fijar la columna «Cohorte», porque ahora Sem 8 desaparece sin aviso en el móvil.