## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 872,88,544,94 | El 64 % está arriba a la derecha, a la altura del título, con su barra de avance. |
| C-02 | no cumple | 1440 | 264,286,776,150 | A 1440 las filas US-12, US-13 y US-14 no dicen en qué estado están, los casos de uso están plegados y nada señala qué está en revisión: solo están los recuentos de los filtros (las etiquetas «hecho», «en curso» y «backlog» solo salen a 390). |
| C-03 | cumple | 1440 | 1064,203,352,520 | La tarjeta SESIÓN dice «Ninguna sesión trabajando ahora» y debajo están los seis eventos de la actividad con su hora. |
| C-04 | cumple | 1440 | 872,88,544,94 | El avance se da como «de los criterios de aceptación hechos», con los recuentos US 1/3, UC 2/5 y AC 7/11. |
| C-05 | cumple | 1440 | 585,204,418,30 | El árbol tiene filtros por estado (Todos, Backlog, En curso, Revisión y Hecho), cada uno con su recuento. |
| C-06 | cumple | 1440 | 264,286,776,150 | Sale el 64 %, y US-12, US-13 y US-14 llevan 2/2, 0/2 y 0/1 UC, como en el brief. |
| F-01 | cumple | 390 | `.overflow-x-auto` | La medición da scrollWidth 390/390 y 1440/1440: lo que sobresale son los filtros, que están dentro de un contenedor con scroll propio. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra texto con degradado. |
| F-03 | cumple | 1440 | 264,286,776,150 | La medición no encuentra bordes laterales de color; las filas tienen el borde completo. |
| F-04 | cumple | 1440 | 1064,203,352,72 | La medición no encuentra eyebrows: «SESIÓN» y «ORDEN» son rótulos de su propio bloque y no van encima de un título. |
| F-05 | cumple | 1440 | `.transition-colors` | La medición no encuentra `transition: all`; las transiciones son de color o de transform. |
| F-06 | cumple | 390 | 0,853,390,47 | La medición no encuentra emojis; los iconos son SVG. |
| F-07 | cumple | 1440 | 264,204,776,120 | La medición no encuentra pares de color por debajo de AA. |
| F-08 | no cumple | 390 | `.size-6` | La medición encuentra 4 botones «Qué es…» de 44×22 px a 390, por debajo de los 44 px de alto en táctil. |
| F-09 | cumple | 1440 | 872,150,544,22 | La medición no encuentra cifras sin `tabular-nums`; los recuentos van en mono o tabulares. |
| F-10 | cumple | 1440 | `.focus-visible\:outline-solid` | La medición no encuentra controles sin `:active`, `:focus-visible` o `:disabled`. |
| F-11 | cumple | 390 | 0,0,390,900 | La medición no encuentra movimiento sin `prefers-reduced-motion`. |
| F-15 | cumple | 1440 | 0,0,1440,900 | Todas las cifras, filas y nombres (Acme, Ana, Tina, Leo, los recuentos de los filtros, «Native Backend · Postgres») están en el brief. |
| F-16 | cumple | 1440 | `.focus-visible\:outline-solid` | Los botones, los enlaces de la actividad y la descripción tienen un contorno o un anillo de foco con `focus-visible`. |
| F-17 | cumple | 1440 | 264,203,1152,520 | La fila de filtros y la tarjeta SESIÓN empiezan a la misma altura, y en las filas del árbol el id, el título y el recuento UC están en su eje. |
| F-18 | cumple | 1440 | 264,128,420,20 | La descripción cortada con «…» lleva `title` y `aria-label` con el texto entero; los filtros cortados a 390 se pueden desplazar. |
| F-19 | no cumple | 1440 | 1064,290,290,35 | «ACTIVIDAD RECIENTE» sale a unos 24 px en negrita y mayúsculas, compite con el título de la página y es de otro nivel que «SESIÓN» (13 px), aunque las dos son secciones hermanas de la misma columna. |
| F-20 | no cumple | 390 | 101,451,18,18 | «Hecho» es una casilla negra (`.bg-accent`) en el árbol, pero un punto verde (`.bg-status-done-text`) en la actividad: el mismo estado tiene dos colores. |

## Observaciones
- A 390 la actividad reciente está plegada («6 eventos»), así que «qué ha pasado hace poco» solo se contesta con un toque. El brief recoge esa disposición.
- A 390 los filtros de estado se cortan en «En…» y nada indica que se pueden desplazar. «En curso», «Revisión» y «Hecho» no se ven sin hacer scroll horizontal dentro del bloque.
- A 390 el campo de filtro dice «Buscar», y a 1440 «US-01, UC-134, título…». La nota del brief asigna «Buscar» a la búsqueda de la cabecera.
- El filtro «Revisión 1» no corresponde a ninguna historia visible en revisión: a 390 las tres historias salen como hecho, en curso y backlog. El recuento debe de ser de casos de uso, pero la pantalla no lo dice.
- Los puntos del filtro «En vivo» y de «Actualizado ahora» son grises y huecos, parecidos al punto gris de «Ninguna sesión». Se leen bien, aunque sin color de estado.
- En la cabecera de 1440, «Actualizar» y «Equipo (2)» son botones con borde del mismo peso, sin una acción principal.
- La pantalla es gris con un solo acento negro y el color solo aparece en los puntos de la actividad. Está cerca del default «gris con un solo acento» de una herramienta de trabajo.

## Tres problemas prioritarios
1. **C-02** (1440, `264,286,776,150`): añadir a cada fila del árbol en la disposición ancha la etiqueta de estado que ya sale a 390, para que se vea qué está en curso, en revisión o en cola sin desplegar ni filtrar.
2. **F-08** (390, `.size-6`): llevar los cuatro botones «Qué es…» a un área de pulsación de 44×44 px en táctil.
3. **F-20** (390, `101,451,18,18`): pintar «hecho» del mismo color en el árbol (`.bg-accent`) y en la actividad (`.bg-status-done-text`).