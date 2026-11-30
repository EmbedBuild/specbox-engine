He revisado la pantalla con el brief, la rúbrica y la medición, y la he contrastado con el HTML. Antes de la tabla, dos límites de la medición:

- **Capturas cortadas.** Las dos tienen 900 px de alto (`pantalla-verify.json:10,71`), así que no son de página completa. Las partidas económicas no salen en ninguna. Las he juzgado por el código (`pantalla.html:149`, `data-testid="partida-e-1"` y `"partida-e-2"`).
- **Un falso cero.** El JSON da `transition-all: 0`, pero la clase aparece en el `<aside>` y en los seis ítems de la barra lateral (`pantalla.html:149`).

Todo el marcado de la página está en `pantalla.html:149` y todo el CSS en `pantalla.html:132`. La línea 154 repite el marcado.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | El producto se llama «Embed Projects» en la barra lateral, en `<title>` y en og (`:9`, `:13`, `:15`) y la descripción habla de «embed.build» (`:11`); el brief dice SpecBox Projects. Hay elementos sin fuente: el contador «3» de Inbox y el bloque «Administración» (Admin Dashboard, Usuarios, Proyectos, Audit Log), en inglés y técnico, cuando el portal debe hablar «sin vocabulario técnico». También «Sin épica» y «Propietario», cuando Ana es propietaria. Las cifras de avance y partidas sí salen del brief. |
| 2 | Jerarquía | 3 | La primera y la segunda pregunta (qué está en marcha, cuánto falta y para cuándo) se leen bien en la captura de 1440 (40 %, barras, objetivo del 30 nov 2026, chips de estado). La tercera (qué se ha cobrado) queda por debajo del pliegue a 1440 y muy abajo a 390. Además, la lista de partidas no tiene título: el grep de «Partida» solo encuentra `data-testid`. La épica («Planta baja») y su historia («La planta baja lista para trabajar») tienen el mismo sangrado y casi el mismo peso, así que no se distingue qué cuelga de qué. |
| 3 | Tells | 3 | Hay tres sin justificar: (a) el eyebrow en mayúsculas «ACTIVO» sobre el título (clase `uppercase`, `:149`); (b) `transition-all` (`:149`); (c) gris con un solo acento: las barras son negras y el color solo aparece en los chips. Estos están justificados por el brief: la raya de «Progreso general del proyecto — 2 de 5…», el punto medio de «2 de 4 criterios · 50 %» y la monoespaciada de US-01 y US-02, que es un dato. |
| 4 | Tipografía | 4 | IBM Plex Sans y Plex Mono, con una escala clara (título, grupo, fila, caption) y `tabular-nums` en importes y recuentos. Fallan el `uppercase` de «ACTIVO» y la «Configuracion» sin tilde. «aceptacion» viene así del brief, así que no la penalizo. |
| 5 | Color | 3 | Contraste AA calculado: ink-500 `#6b6e74` sobre `#f7f6f4` da unos 4,7:1; backlog `#5b6270` sobre `#eeeff1`, unos 5,3:1. La paleta de estados es coherente (`:132`), pero «Pendiente» significa dos cosas con dos colores: gris para la fase sin empezar y ámbar para la partida no cobrada (`bg-warning-bg`, `:149`). Las barras de progreso no usan el color de su estado. |
| 6 | Estados y acabado | 3 | Hay un foco global con `:focus-visible` (`:132`) y `hover`/`active` en la navegación. El vacío «Todavía no tiene historias.» no dice nada útil a quien paga; la fila «Sin criterios — Pendiente» repite el vacío tres veces. Los botones de información (ⓘ) miden unos 16 px, por debajo de los 40/44 px. No hay skeleton ni error visibles (vista congelada). |
| 7 | Responsive | 3 | `scrollWidth` es 390 a 390 px. Los `sobresalen` del JSON son las pestañas, que se recortan dentro de su contenedor: se confirma en la captura con «Activid» cortado sin indicación de que hay más. La barra inferior de seis ítems da a la clienta Admin y Usuarios. En «Licencias», «Sin criterios» y «—» bajan a líneas sueltas, y los huecos grandes entre grupos empujan las partidas muy abajo. |
| 8 | Movimiento | 3 | `transition-all duration-300` en el `<aside>` y `transition-all` en los ítems de navegación (`:149`): la propiedad es «all» y la duración llega al límite de 300 ms. Las barras animan `width` (`transition-property:width`, `:132`), no `transform`. Está bien resuelto: `ease-standard` es un ease-out, las duraciones son de 120 a 180 ms y `prefers-reduced-motion` anula transiciones y bucles con `!important` (`:132`). |

**Total: 24/40 · Veredicto: Needs changes**

El nombre de producto equivocado roza el Block («incumple el brief»), pero se corrige en una ronda.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Barra lateral, `<title>` y meta (`:9–26`, `:149`) | El producto se llama «Embed Projects» y «embed.build», no SpecBox Projects. | Sustituir el nombre por «SpecBox Projects» en todas las apariciones. |
| Alta | Partidas (`partida-e-1` y `-e-2`, `:149`) | La tercera pregunta del brief está bajo el pliegue y su bloque no tiene título. | Añadir un `<h3>` «Partidas» y subir el bloque justo después del progreso general, o dejarle un ancla visible. |
| Media | Barra lateral «Administración» y barra inferior a 390 | Admin Dashboard, Usuarios, Proyectos, Audit Log y el contador «3» de Inbox no salen del brief y meten vocabulario técnico en inglés. | Quitar el grupo Administración y el contador. Si el contador tiene fuente, mostrarlo como `[DATO REAL: preguntas pendientes]`. |
| Media | Chip «Pendiente» de la partida de 12.500 € (`:149`) | La misma palabra nombra «fase sin empezar» (gris) y «sin cobrar» (ámbar). | Cambiar el chip de la partida a «Por cobrar» y mantener el ámbar. |
| Media | Avance por historia (captura 1440, y≈390–460) | La historia no se distingue de su épica: mismo sangrado y casi el mismo peso. | Sangrar las filas de historia y bajar su tamaño a cuerpo. |
| Media | `<aside>` e ítems de navegación (`:149`) | `transition-all duration-300` (el JSON no lo detectó). | Cambiarlo por `transition-[width] duration-200` en el aside y `transition-colors` en los ítems. |
| Baja | Eyebrow «ACTIVO» (`:149`) | Etiqueta en mayúsculas sobre el título: es un tell. | Convertirla en un chip de estado en minúsculas junto al título. |
| Baja | Pestañas a 390 px (captura, y≈225) | «Activid» queda cortado sin indicar que se puede desplazar. | Añadir un degradado de borde o acortar las etiquetas para que quepan. |

## Tres problemas prioritarios

1. **Nombre del producto** (barra lateral, `<title>` y meta, `pantalla.html:9–26` y `:149`): cambiar «Embed Projects» por «SpecBox Projects» en todas partes, porque ahora la pantalla no es la del brief.
2. **Partidas** (`partida-e-1` y `-e-2`, `pantalla.html:149`): darles el título «Partidas» y subirlas detrás del progreso general, para que «qué se ha cobrado» se conteste sin hacer scroll.
3. **Navegación de administración** (barra lateral y barra inferior a 390, `pantalla.html:149`): quitar Admin Dashboard, Usuarios, Proyectos, Audit Log y el «3» sin fuente, que meten jerga técnica en un portal para quien paga.