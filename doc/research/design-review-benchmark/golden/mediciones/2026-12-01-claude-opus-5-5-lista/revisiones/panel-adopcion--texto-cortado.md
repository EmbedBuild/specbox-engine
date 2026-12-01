## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 262,245,1150,388 | «23 instalaciones activas» es la cifra principal y al lado van las activas a 7 días, el pico semanal y un gráfico por semana, así que se ve cuánta gente lo usa y con qué frecuencia. |
| C-02 | cumple | 1440 | 262,640,1150,415 | El embudo marca en color la caída «▼ pasa el 8 %» entre Visitan e Intentan instalar, y el titular la nombra con palabras. |
| C-03 | cumple | 1440 | 262,1665,1150,530 | «25 % ya en la 6.32.0», las columnas apiladas por versión cada semana y el desglose «Versión a 7 días» enseñan qué versiones del engine están en uso. |
| C-04 | cumple | 1440 | 262,245,1150,3100 | Las siete respuestas llevan su cifra grande, su gráfico (en «¿Se queda?», la tabla de cohortes coloreada) y su línea «Fuente: … Dato de hace 3 sem.». |
| C-05 | cumple | 1440 | 262,174,338,44 | El selector segmentado ofrece 7, 30 y 90 días (y Todo y A medida), con 30 días marcado. |
| C-06 | cumple | 1440 | 286,302,245,75 | «23 instalaciones activas» sale como titular de la primera respuesta. |
| C-07 | cumple | 1440 | 723,197,245,16 | Junto a los filtros se lee «Del 13 oct 2026 al 11 nov 2026, en hora UTC.». |
| F-01 | cumple | 390 | 0,0,390,6737 | La medición da scrollWidth 390/390 y 1440/1440, sin elementos que sobresalgan. |
| F-02 | cumple | 1440 | 262,245,1150,388 | La medición no encuentra texto con degradado y en la captura todos los textos tienen color plano. |
| F-03 | cumple | 1440 | 262,245,1150,3100 | No hay hallazgos de borde lateral; las secciones se separan con filetes horizontales completos. |
| F-04 | cumple | 1440 | 262,245,1150,3100 | No hay hallazgos de eyebrow; los subtítulos («Desde el site», «Tipo de board…») van en caja normal. |
| F-05 | cumple | 1440 | `.vista-ancha` | No hay hallazgos de `transition: all`; la barra lateral anima solo `transition-[width]`. |
| F-06 | cumple | 1440 | 0,55,240,400 | No hay hallazgos de emoji; la navegación usa iconos de trazo de un mismo juego. |
| F-07 | cumple | 1440 | 605,2230,790,163 | La medición no da ningún par por debajo de AA, y en la captura el texto secundario gris se lee sobre el blanco. |
| F-08 | cumple | 390 | 0,140,390,40 | No hay hallazgos de área de pulsación; el código sube a 44 px los controles con `pointer: coarse` (línea 153). |
| F-09 | cumple | 1440 | 612,1081,381,503 | No hay hallazgos de cifras tabulares; las columnas de recuentos y porcentajes quedan alineadas. |
| F-10 | cumple | 1440 | 262,174,338,44 | No hay hallazgos de estados de controles; el CSS define `:focus-visible`, `:active` y `:disabled`. |
| F-11 | cumple | 1440 | `.vista-ancha` | No hay hallazgos de movimiento reducido y la pantalla no tiene bucles. |
| F-15 | cumple | 1440 | 262,245,1150,3100 | Cada cifra, fila y nombre que veo (embudo, cohortes, boards, plataformas, Cloud, npm, GitHub, pantallas) está en el brief. |
| F-16 | cumple | 1440 | 262,174,338,44 | Los controles llevan anillo `focus-visible:ring-2` con `--focus-ring` y separación, así que el foco se ve con el teclado. |
| F-17 | cumple | 1440 | 605,680,800,100 | En el embudo, las barras de distribución y la tabla de cohortes, etiquetas, cifras y barras comparten columna. |
| F-18 | no cumple | 1440 | `h1.text-display-xl` | El título «Adopción» está recortado a 18 px con `overflow: hidden` (línea 157): se ve cortado a 1440 (262,88,170,28) y a 390, y no hay forma de leerlo entero. |
| F-19 | cumple | 1440 | 262,245,560,600 | Se distinguen bien la pregunta en negrita, la cifra principal grande, el cuerpo, el texto de la fuente en pequeño y las etiquetas de los ejes. |
| F-20 | cumple | 1440 | 605,2230,790,163 | Verde con ▲ siempre es subida y rojo con ▼ es bajada, y la tinta oscura es la serie principal en todos los gráficos. |

## Observaciones
- A 390 px, en la captura de página completa, la barra de navegación inferior (Dashboard · Proyectos · Actividad · Reservas · Más) aparece a media página (0,850,390,55) y tapa la leyenda del primer gráfico. Será casi seguro un elemento fijo pintado en la captura, pero conviene confirmar que en uso real no tapa contenido y que deja espacio inferior al final de la página.
- El brief pone «▼ pasa el 8 %» en el embudo y «▼ 3 frente a 4» en Cloud. La pantalla pinta el primero en marrón/naranja y el segundo en rojo. Son dos tonos parecidos para dos bajadas, aunque no llegan a significar cosas distintas.
- «▲ 7 frente a 8» (proyectos: 15 frente a 8) y «▲ 2 frente a 2» (MCP: 4 frente a 2) se leen raros, porque mezclan la diferencia con el valor anterior. El texto sale tal cual del brief.
- A 1440 px, el embudo «Directa del Marketplace» flota a la derecha con mucho blanco, y «punto de partida» se parte en dos líneas (1095,685,60,30).
- La densidad es alta pero adecuada para un panel semanal de Operate. La paleta es casi toda gris con tinta negra, y el color solo aparece en los deltas y en la caída del embudo.

## Tres problemas prioritarios
1. F-18: el título de la página «Adopción» sale cortado por la mitad a los dos anchos. Basta con quitar la regla `h1.text-display-xl { max-height: 18px; overflow: hidden }` (línea 157) para que se lea entero, en 1440 · 262,88,170,28.

Solo un punto de la lista no cumple. Los otros dos huecos se quedan sin cubrir. Los candidatos más cercanos están fuera de la lista: la barra inferior que tapa contenido a 390 y el doble tono de las bajadas.