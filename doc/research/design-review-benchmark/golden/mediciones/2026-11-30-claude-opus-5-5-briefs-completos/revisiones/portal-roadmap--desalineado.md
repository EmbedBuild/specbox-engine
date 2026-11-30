Lo he leído todo: brief, rúbrica, `defaults.md`, `surfaces.md`, las dos capturas, el JSON y el HTML. No he editado nada.

**Antes de puntuar:** las dos capturas miden 900 px de alto y no son de página completa. El layout usa `h-screen` con el scroll dentro de `<main>` (`pantalla.html:149`), así que la herramienta solo pinta el primer viewport. Las partidas económicas (4800 € y 12.500 €) no salen en ninguna de las dos capturas: las he comprobado solo en el código. A 1440 se ve el borde superior de la primera tarjeta en y≈890. El JSON no da hallazgos (`hallazgos: []`) y tampoco desbordamiento: `scrollWidth` es 390 y 1440. Los elementos que sobresalen a 390 son pestañas dentro de un `nav` con `overflow-x-auto`, que las recorta: no es scroll horizontal del documento.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Todas las cifras salen del brief: 40 %, 2 de 5, 2 de 4 · 50 %, 30 nov 2026, US-01 2/4, US-02 0/1, 4800 € y 12.500 €. El brief justifica la jerga (Roadmap, épica, criterios de aceptación, US-01), las faltas de tilde («Configuracion», «aceptacion») y «Propietario», porque los da literales; no lo penalizo. Sin fuente: en la barra inferior del móvil aparecen «Inicio» y «Perfil» (`pantalla.html:149`, `nav[aria-label="Navegación principal"]`). El brief solo nombra las pestañas «Admin» y «Usuarios» para el móvil. |
| 2 | Jerarquía | 3 | Las preguntas 1 y 2 se contestan en el primer viewport, con estado y objetivo por fase. La 3 (qué partidas se han cobrado) queda fuera del pliegue a 1440 y muy abajo a 390. Además, las partidas no tienen titular: cuelgan sin rótulo bajo «Especificaciones». Los títulos de sección («Avance por historia», «Especificaciones», `text-label`) son más pequeños que los nombres de fase (`h4 text-display-sm`), y la jerarquía queda invertida (captura 1440, y≈344 frente a y≈398). |
| 3 | Tells | 4 | Uno sin justificar: paleta gris con un solo acento azul (`--accent: var(--ink-900)`, y el azul `--status-progress-text: #1d4ed8` como único color, `:132`). El brief justifica estos, que no cuento: los puntos medios y la raya («2 de 4 criterios · 50 %», «Progreso general… — 2 de 5…») y las mayúsculas de «ACTIVO» y «ADMINISTRACIÓN». La monoespaciada en US-01 es un código, así que es un uso legítimo. |
| 4 | Tipografía | 3 | IBM Plex Sans + Plex Mono es una pareja deliberada, y `tabular-nums` está aplicado a las cifras (`:149`). La escala falla en los h3 de sección. El `h1` está desplazado 9 px con `left: 9px !important` (`:144`) y se ve descuadrado respecto a «ACTIVO» y a la descripción en las dos capturas. |
| 5 | Color | 3 | El contraste cumple AA: `#6b6e74` sobre `#f7f6f4` ≈ 4,9:1, y los chips backlog y progress dan más de 5:1. Pero «Pendiente» tiene dos colores con dos significados: gris backlog en el avance (`:149`, `bg-status-backlog-bg`) y ámbar de aviso en la partida de 12.500 € (`bg-warning-bg`). Todas las barras van en `ink-900` sea cual sea su estado. |
| 6 | Estados y acabado | 3 | `:focus-visible` global y `:disabled` están definidos (`:132`), y en táctil los controles tienen un mínimo de 44 px (`:140-143`). En escritorio no llegan a 40 px: los botones de información (`size-6`, 24 px), el de contraer la barra (`p-1`, unos 24 px) y el de tema y salida (unos 32 px). El vacío de «Licencias» dice «Todavía no tiene historias.» sin explicar qué esperar. Fuera de la barra móvil no hay `:active`. |
| 7 | Responsive | 3 | No hay scroll horizontal (medido) y las filas se apilan con sentido. Pero las pestañas se cortan en «Activid» sin ninguna pista de que se puede desplazar (captura 390, y≈225). En «Licencias», la «—» queda huérfana en su propia línea (y≈759). Las partidas, que contestan la pregunta 3, quedan al final de un scroll largo. |
| 8 | Movimiento | 3 | `prefers-reduced-motion` se respeta de forma global (`:132`). Pero `.transition-all` se redefine para animar `width` (`:139`), y el `aside` usa `duration-300`: 300 ms de anchura, que no llega a quedar por debajo de 300. Las barras animan `width` (`transition-[width]`, `:149`) en lugar de `transform: scaleX`. |

**Total: 26/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Partidas, `pantalla.html:149` (`div.space-y-3` tras «Especificaciones») | La tercera pregunta del brief no tiene titular, queda bajo «Especificaciones» y no se ve en ninguna de las dos capturas. | Darle un h3 propio («Partidas», que es la palabra del brief) y sacarla de debajo de Especificaciones. |
| Media | `pantalla.html:144` | El hack `h1.text-display-xl { left: 9px !important }` descuadra el título respecto a «ACTIVO» y a la descripción (visible a 1440 y a 390). | Quitar la regla. |
| Media | Chips «Pendiente», `:149` | La misma palabra lleva gris backlog en el avance y ámbar de aviso en la partida: un color con dos significados. | Usar un solo token para «Pendiente», o reservar el ámbar para el estado de cobro y usarlo en todas las partidas. |
| Media | Avance por historia, `:149` (grid de épica `2fr/1fr` frente a historia `1.4fr/2fr`) | Las barras de fase y de historia empiezan en x distintas (874 frente a 691 a 1440), y las columnas quedan dentadas. | Dar a las filas de épica y de historia la misma plantilla `grid-cols`. |
| Media | Capturas / medición | Las capturas son de 900 px por el `h-screen` con scroll interno, así que no son de página completa, como pide la rúbrica. | Volver a capturar desplazando el `main` o con `h-auto` en la herramienta. |
| Baja | h3 «Avance por historia» y «Especificaciones», `:149` | Los títulos de sección son más pequeños que los nombres de fase. | Subirlos al menos a `text-display-sm`, o bajar los h4 un paso. |
| Baja | `:139` y `aside` `duration-300`, barras `transition-[width]` | Se anima `width` a 300 ms. | Barras con `transform: scaleX` y `origin-left`, y `aside` a 200 ms o menos. |
| Baja | Barra inferior del móvil, `:149` | «Inicio» y «Perfil» no salen en el brief. | Justificarlos como equivalentes de «Mis proyectos» y del menú de usuario, o quitarlos. |

## Tres problemas prioritarios

1. **Partidas sin titular y fuera de vista** (`pantalla.html:149`, bloque `div.space-y-3` tras «Especificaciones»): darles un h3 propio y subirlas, o como mínimo separarlas de Especificaciones, para que «¿qué se ha cobrado?» se conteste sin buscar.
2. **«Pendiente» en dos colores** (`pantalla.html:149`, chips `bg-status-backlog-bg` frente a `bg-warning-bg`): unificar un solo token por significado, para que el mismo estado no se lea como aviso en un sitio y como neutro en otro.
3. **Título desplazado 9 px** (`pantalla.html:144`): eliminar el `left: 9px !important`, que descuadra el h1 en los dos anchos.