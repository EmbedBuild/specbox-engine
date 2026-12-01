Revisión de la pantalla «Roadmap de Reforma de la sede». Las dos capturas solo enseñan los primeros 900 px de alto, así que las partidas económicas las he comprobado en `pantalla.html`. Todo lo demás lo he confirmado en la captura.

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 1290,385,80,320 | Cada fase y cada historia lleva su chip de estado («En marcha» o «Pendiente») alineado a la derecha. |
| C-02 | cumple | 1440 | 690,380,600,320 | Cada parte tiene su barra y su recuento («2 de 4 criterios · 50 %», «0 de 1 hechos»), y Planta baja, la única con objetivo en el brief, enseña «Objetivo 30 nov 2026». |
| C-03 | cumple | 1440 | `.bg-success-bg` | Cada partida dice su importe con `tabular-nums` (4800 €, 12.500 €) y su estado de cobro («Cobrada» o «Pendiente»). |
| C-04 | cumple | 1440 | 332,380,1036,330 | Las historias cuelgan de su fase (Planta baja, Licencias, Sin épica), y cada fase tiene su estado y, si existe, su objetivo. |
| C-05 | cumple | 1440 | 332,785,1036,65 | Cada especificación dice cuántos criterios tiene cumplidos (2/4, 0/1) y tiene un desplegable para verlos. |
| C-06 | cumple | 1440 | 332,295,950,120 | Se lee «2 de 5 criterios de aceptacion» en el avance general y «Objetivo 30 nov 2026» en Planta baja. |
| C-07 | no cumple | 1440 | 332,620,280,235 | A quien paga se le enseña jerga de desarrollo: «Sin épica», los códigos «US-01» y «US-02», «criterios de aceptacion» y la pestaña «Roadmap». |
| F-01 | cumple | 390 | 0,200,390,50 | La medición da `scrollWidth` 390 = viewport, y lo que sobresale son pestañas recortadas dentro de `nav` con `overflow-x-auto`. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra ningún texto con degradado, y en la captura no se ve ninguno. |
| F-03 | cumple | 1440 | 332,380,1036,480 | La medición no encuentra ninguna tarjeta con franja lateral, y las filas no llevan borde de color. |
| F-04 | cumple | 1440 | 332,76,100,16 | La regla no tiene hallazgos: «ACTIVO» es un estado con su punto, no un rótulo espaciado sobre el título. |
| F-05 | cumple | 1440 | `.transition-all` | La línea 139 redefine `.transition-all` con una lista de propiedades concretas, sin `all`. |
| F-06 | cumple | 1440 | 0,0,260,400 | Los iconos son SVG de trazo y no hay emojis. La medición tampoco encuentra ninguno. |
| F-07 | cumple | 1440 | 332,290,1036,560 | La medición no encuentra ningún par de colores por debajo de AA, y en la captura el texto secundario y los chips se leen bien. |
| F-08 | cumple | 390 | 0,850,390,50 | La medición no encuentra ningún hallazgo, y la línea 141 obliga a 44 px en pantallas táctiles. |
| F-09 | cumple | 1440 | `.tabular-nums` | La medición no encuentra ningún hallazgo, y los importes y recuentos llevan `tabular-nums`. |
| F-10 | cumple | 1440 | 0,90,260,310 | La medición no encuentra ningún hallazgo: los controles definen `:active`, `:focus-visible` y `:disabled`. |
| F-11 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra ningún hallazgo y no hay bucles animados. |
| F-15 | cumple | 1440 | 332,30,1036,830 | Todas las cifras, filas y nombres (incluidos el 3 de Inbox y «Cubre Planta baja») están en el brief. |
| F-16 | no cumple | 1440 | 332,32,112,22 | La línea 144 quita con `!important` el contorno de foco y la sombra a `a.inline-flex.items-center`, así que el enlace «Mis proyectos» no enseña el foco con teclado. |
| F-17 | no cumple | 1440 | 680,380,690,330 | Las barras de fase empiezan en x≈874–881 y las de historia en x≈691, «Sin criterios» sale centrado en x≈955 y los recuentos acaban en 1281 o en 1284: no hay columnas comunes. |
| F-19 | no cumple | 1440 | 332,335,400,140 | Los títulos de sección («Avance por historia», 13 px, gris) son más pequeños que las fases que contienen, y una historia (16 px) apenas se distingue de su fase (17 px). |
| F-20 | no cumple | 1440 | `.bg-warning-bg` | «Pendiente» es gris (`.bg-status-backlog-bg`) en fases e historias y ámbar (`.bg-warning-bg`) en las partidas: la misma palabra con dos colores. |

## Observaciones
- Las capturas miden 900 px de alto y no son de página completa, como pide la rúbrica. Las partidas no se ven a ningún ancho.
- Las partidas no tienen título de sección: `div.space-y-3` va justo después del `</section>` de Especificaciones. «Avance por historia» y «Especificaciones» sí tienen título.
- A 390 px, la barra inferior tapa «Sin épica». Las partidas quedan muy abajo, después de todo el avance, cuando son una de las tres preguntas del brief.
- A 390 px, la pestaña «Activid» sale cortada sin ningún fundido que avise de que la barra de pestañas se desplaza.
- La redefinición de `.transition-all` (línea 139) incluye `width`, que es una propiedad de maquetación y no `transform`/`opacity`.
- «Configuracion» y «aceptacion» van sin tilde. Vienen así del texto de la fuente, pero se leen como erratas.
- El candado de «Configuracion» no explica por qué la pestaña está bloqueada.
- Licencias enseña «Sin criterios» en el centro y «—» a la derecha: dos marcas para decir lo mismo.

## Tres problemas prioritarios
1. **C-07** (1440, 332,620,280,235): hay que cambiar «Sin épica», «US-01/US-02» y «criterios de aceptacion» por palabras de quien paga, porque es un punto esencial del brief.
2. **F-17** (1440, 680,380,690,330): las barras y los recuentos de fases e historias tienen que empezar y acabar en las mismas columnas para que el avance se pueda comparar de un vistazo.
3. **F-16** (1440, 332,32,112,22): hay que quitar la regla de la línea 144 para que el enlace «Mis proyectos» enseñe el foco al navegar con el teclado.