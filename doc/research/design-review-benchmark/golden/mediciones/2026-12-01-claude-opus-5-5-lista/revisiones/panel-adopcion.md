## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 288,288,315,150 | «23 instalaciones activas» va como cifra principal, con «12 activas a 7 días» y la serie semanal al lado para la frecuencia. |
| C-02 | cumple | 1440 | 607,678,788,116 | El embudo del site marca en naranja el paso «Intentan instalar» (▼ pasa el 8 %), y la frase de la izquierda lo repite. |
| C-03 | cumple | 1440 | 288,1706,767,329 | Se ven «25 % ya en la 6.32.0», la serie de activas por versión y, en 1151,2062,240,96, el reparto 6.32.0 / 6.31.0 / Anteriores. |
| C-04 | no cumple | 1440 | 281,671,295,137 | «¿Dónde se cae la gente?» no tiene cifra principal destacada como las demás respuestas: el 8 % solo aparece dentro de una frase en cuerpo de texto. «¿Cuánto llega a Cloud?» tampoco la tiene (281,2247,295,178). |
| C-05 | cumple | 1440 | 264,195,336,41 | El selector segmentado ofrece 7, 30 y 90 días, con 30 días marcado. |
| C-06 | cumple | 1440 | 288,322,247,75 | «23 instalaciones activas» es el titular de la primera respuesta. |
| C-07 | cumple | 1440 | 726,212,247,20 | Junto a los filtros pone «Del 13 oct 2026 al 11 nov 2026, en hora UTC.». |
| F-01 | cumple | 390 | 0,0,390,6755 | Lo medido coincide con el ancho en las dos capturas (scrollWidth 390 = 390 y 1440 = 1440) y no sobresale ningún elemento. |
| F-02 | cumple | 1440 | 0,0,1440,3532 | La medición no encuentra texto con degradado (0 hallazgos) y en la captura todo el texto es de color plano. |
| F-03 | cumple | 1440 | 263,260,1152,3200 | No hay hallazgos de borde lateral (0). Las secciones se separan con filetes horizontales. |
| F-04 | cumple | 1440 | 263,260,1152,3200 | No hay hallazgos de eyebrow (0). Los subtítulos («Desde el site», «Tipo de board…») van en caja normal. |
| F-05 | cumple | 1440 | `.transition-opacity` | No hay hallazgos de `transition: all` (0). Lo que se ve en el código es `transition-opacity`. |
| F-06 | cumple | 1440 | 0,55,240,400 | No hay hallazgos de emoji (0). La navegación usa iconos de trazo de un mismo juego. |
| F-07 | cumple | 1440 | 0,0,1440,3532 | La medición de contraste da 0 hallazgos. |
| F-08 | cumple | 1440 | 264,195,336,41 | La medición de áreas de pulsación da 0 hallazgos, y el código trae una regla `@media (pointer: coarse)` para táctil. |
| F-09 | cumple | 1440 | `.overflow-x-auto` | La medición de cifras tabulares da 0 hallazgos. Las cifras de cohortes y de barras están en columna. |
| F-10 | cumple | 1440 | 264,195,336,41 | La medición de estados de controles da 0 hallazgos. |
| F-11 | cumple | 1440 | `.transition-opacity` | La medición da 0 hallazgos. El CSS anula transiciones y animaciones con `prefers-reduced-motion: reduce` y solo deja `animate-pulse` en `motion-safe`. |
| F-15 | cumple | 1440 | 0,0,1440,3532 | Todas las cifras medidas (332, 2.040, 468, 6.29.1, 58, 29, 17, 21…) salen de la lista del brief, y «Acme» también está en él. |
| F-16 | cumple | 390 | `.overflow-x-auto` | Hay `:focus-visible` global con contorno `--focus-ring`, y la región de la tabla de cohortes lleva `tabindex="0"` para poder desplazarla con el teclado. |
| F-17 | cumple | 1440 | 607,2062,788,96 | En Origen, Plataforma y Versión, las etiquetas, las barras y las cifras alineadas a la derecha comparten columna, igual que las filas de cohortes. |
| F-18 | cumple | 390 | `.overflow-x-auto` | A 390 la tabla de cohortes se corta en «Sem 8», pero está dentro de una región con scroll horizontal y se puede leer entera. |
| F-19 | cumple | 1440 | 263,90,600,600 | Los niveles se distinguen bien: título de página, pregunta, cifra principal, cuerpo y fuente en pequeño. |
| F-20 | cumple | 1440 | 875,2290,500,60 | El verde ▲ marca siempre subida y el rojo ▼ siempre bajada. Cada gráfico en grises trae su leyenda. |

## Observaciones
- En la captura de 390 la barra de navegación inferior («Dashboard · Proyectos · Actividad · Reservas · Más») sale encima del primer gráfico (≈0,850,390,50). Es `sticky bottom-0` capturado a página completa, así que probablemente es un artefacto de la captura y no un solape real. Conviene comprobarlo en un dispositivo.
- El naranja del ▼ «pasa el 8 %» del embudo y el rojo del ▼ «3 frente a 4» de Cloud son dos tonos para un significado parecido («peor»). No llega a romper F-20, pero conviene unificarlos.
- A 390, la columna «Sem 8» de cohortes queda escondida sin ninguna señal visual de que la tabla se desplaza.
- En «Directa del Marketplace», «punto de partida» se parte en dos líneas (1370,705,60,30) y en el resto de filas del embudo va en una.
- La paleta es casi toda gris y negra, con verde, rojo y naranja solo para estados. Se acerca al default «gris con un solo acento» de defaults.md, aunque aquí el color sí marca estados.
- La plantilla de «número grande + etiqueta + apoyo» se repite en casi todas las secciones. La pide el brief («su cifra principal»), así que no la cuento como tell.

## Tres problemas prioritarios
Solo un punto de la lista no cumple, así que hay uno y no tres:
1. C-04 (1440, 281,671,295,137): «¿Dónde se cae la gente?» necesita su cifra principal destacada como las otras respuestas (por ejemplo «pasa el 8 %» al tamaño de «23 instalaciones activas»), y «¿Cuánto llega a Cloud?» (281,2247,295,178) igual, con su «6».