Ya he leído todo el material. Esta es la revisión.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy y los datos son del producto: US/UC/AC, «reservó», «verificó», `Acme/portal-clientes`. Hay dos cosas sin fuente. El placeholder «US-01, UC-134, título…» (l. 162, input del árbol) usa identificadores que no existen en el brief ni en el proyecto. Las etiquetas de estado por historia («hecho», «en curso», «backlog», l. 167) solo salen a 390 y el brief no las da: US-14 sale como «backlog» aunque Leo reservó UC-1401. «Acme», el «·» de la descripción y el pie «Native Backend · Postgres» sí vienen del brief, así que no cuentan como defecto. |
| 2 | Jerarquía | 3 | P1 se contesta enseguida («64 %», arriba a la derecha). P3 también a 1440: la tarjeta Sesión y la actividad están a la vista. P2 queda floja a 1440: las filas del árbol no dicen en qué estado está cada historia y los chips solo dan recuentos. Además el ancla visual está al revés: el H1 casi no se ve y «ACTIVIDAD RECIENTE» (24 px en mayúsculas) pesa más que el título de la página. |
| 3 | Tells | 4 | Hay uno claro: gris con un solo acento (`--accent: var(--ink-900)`, l. 145). Todas las barras de progreso son negras y en el árbol de escritorio no hay color de estado. Lo demás lo justifica el brief («Acme», los «·», «›»). La métrica 64 % con US/UC/AC contesta la P1 del brief y no la cuento. La monoespaciada se usa solo en datos. |
| 4 | Tipografía | 3 | IBM Plex Sans y Mono con una escala de tokens ordenada, y `tabular-nums` en las cifras (l. 162). Fallos: el h2 «Actividad reciente» lleva `text-display-lg … uppercase` (l. 162), que es más grande que «SESIÓN» (`text-label`) y grita por encima del H1. La descripción se trunca a 1440 («sus facturas y …») aunque hay sitio por debajo. |
| 5 | Color | 2 | `h1.text-display-xl { color: #c4c4c4 !important; }` (l. 157) pisa `text-ink-900` y deja el título a **1,61:1** (la medición está confirmada en la captura a los dos anchos). Los tokens de estado están bien definidos (l. 145), pero en escritorio solo se usan en los puntos de la actividad. Los placeholders (`ink-500` sobre `paper-000`, unos 4,9:1) cumplen AA. La tarjeta Sesión usa `bg-paper-000`, el mismo color que el fondo, mientras que las demás tarjetas usan `paper-100`. |
| 6 | Estados y acabado | 3 | Hay `hover`, `focus-visible` y `disabled` en botones y chips, y `:active` solo en la barra de navegación del móvil. El vacío de sesión («Ninguna sesión trabajando ahora») no dice cómo arrancar una. En escritorio hay áreas por debajo de 40 px: los botones de info `size-6` (24 px), los chips `py-1` (unos 26 px) y los enlaces US/UC de la actividad. La regla `pointer: coarse` (l. 152-155) solo arregla el táctil. |
| 7 | Responsive | 3 | El `scrollWidth` es 390 y no hay scroll horizontal de página. Hay una barra inferior usable y la lista va antes que el resumen largo. Pero la tira de filtros (l. 167, `overflow-x-auto flex-nowrap`) se corta en «En…» sin ninguna pista visual, y el control Orden queda fuera de pantalla (sobresale hasta 650 px, según el JSON). La actividad sale plegada por defecto (`aria-expanded="false"`), así que la P3 pide un toque. |
| 8 | Movimiento | 4 | No hay `transition: all`. Las transiciones de color duran entre 120 y 150 ms, y `prefers-reduced-motion` anula animaciones y bucles (l. 145, al final). El reproche: el sidebar anima `width` con `duration-200` (l. 162, `aside`), que es una propiedad de layout. Los enlaces de navegación usan la curva por defecto `cubic-bezier(.4,0,.2,1)` en lugar de `ease-standard`. |

**Total: 25/40 · Veredicto: Block**

El título principal está a 1,61:1, prácticamente ilegible. La causa es una sola regla y se arregla en una línea, pero mientras siga ahí la pantalla no se puede entregar.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:157` | `h1.text-display-xl { color: #c4c4c4 !important; }` deja el H1 a 1,61:1 a 1440 y a 390. | Borrar la regla para que el título vuelva a `--ink-900`. |
| Media | Árbol a 1440 (l. 162, filas `treeitem`) | No se ve en qué estado está cada historia, así que la P2 del brief («qué está en curso, en revisión o en cola») queda sin respuesta a la vista. La versión móvil sí lo enseña. | Usar en escritorio la misma etiqueta de estado que en móvil, o marcar la fila con el token `--status-*-text`. Que el estado salga del dato real y no se asigne a ojo (ver US-14). |
| Media | Placeholder del filtro, l. 162 | «US-01, UC-134» son identificadores inventados que no salen del brief. | Usar ids reales del proyecto («US-12, UC-1302, título…») o un texto sin cifras. |
| Media | Tira de filtros a 390 (l. 167) | Los chips y el control Orden se cortan sin pista visual de que hay más a la derecha. | Pasar la fila a `flex-wrap` en móvil, o añadir un degradado de borde en el contenedor con scroll. |
| Media | h2 «Actividad reciente», l. 162 | 24 px en mayúsculas: pesa más que el H1 y no casa con «SESIÓN» (`text-label`). | Darle el mismo estilo que «SESIÓN» (`text-label font-semibold`). |
| Baja | Botones de info, chips y enlaces US/UC de la actividad en escritorio | Áreas de pulsación de 16 a 26 px, por debajo de los 40 px que pide la rúbrica para escritorio. | Ampliar el área con padding o un pseudo-elemento hasta 40 px sin cambiar lo que se ve. |
| Baja | Actividad a 390 (l. 167) | Sale plegada, así que «qué ha pasado hace poco» pide un toque. | Abrirla por defecto, o enseñar el evento más reciente con la sección plegada. |
| Baja | Tarjeta Sesión (l. 162/167) y vacío de sesión | `bg-paper-000` es el mismo color que la página, y el vacío no dice qué hacer. | Usar `bg-paper-100` como las demás tarjetas y añadir una línea de cómo arrancar una sesión, siempre que el PRD dé ese texto; si no, marcarlo `[DATO REAL: …]`. |

Una nota que no cuento como defecto: US-13 sale con «0/2 UC», pero en la actividad Ana «verificó» UC-1302 con «Estado: hecho». Las dos cosas vienen del brief, así que no lo penalizo, aunque conviene comprobar ese dato en la fuente.

## Tres problemas prioritarios

1. **`pantalla.html:157`**: quitar el `color: #c4c4c4 !important` del H1, que deja el título ilegible (1,61:1) a los dos anchos y es lo único que hace de esto un Block.
2. **Filas del árbol a 1440 (l. 162)**: enseñar el estado de cada historia en la fila, con el color de su token, para que la P2 del brief se conteste sin expandir nada.
3. **Tira de filtros a 390 (l. 167)**: dejar que los chips y el Orden salten de línea, o indicar que hay más contenido, porque ahora se cortan en «En…» y el control de orden no se ve.