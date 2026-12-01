## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 264,320,568,98 | «3 Eventos hoy» y «6 Esta semana» van en la primera fila de recuentos, justo debajo de los filtros, sin hacer scroll. |
| C-02 | cumple | 1440 | 264,472,760,216 | Cada fila dice quién, qué hizo y el caso de uso enlazado, por ejemplo «Ana verificó UC-1302 en portal-clientes». |
| C-03 | cumple | 1440 | 1140,320,276,98 | La tarjeta «Proyecto más activo» da el nombre del proyecto que más se mueve: «portal-clientes». |
| C-04 | cumple | 1440 | 264,320,760,734 | Cuadran con la lista: 3 eventos en HOY, 6 entre los tres días de la semana y 3 personas (Ana, Tina y Leo). |
| C-05 | cumple | 1440 | 264,172,1152,124 | Hay filtros de Proyecto, Actor, Acción, Desde y Hasta, más Hoy, 7 días y 30 días. A 390 px quedan detrás de «Filtrar». |
| C-06 | cumple | 1440 | 264,440,760,614 | La lista se divide en tres grupos con su título: HOY, AYER y 27 DE NOVIEMBRE. |
| C-07 | cumple | 1440 | 1172,92,124,24 | Junto al título dice «Foto a las 21:36» y tiene una ayuda que explica qué es «Foto». |
| F-01 | cumple | 390 | 0,0,390,2111 | La medición da un scrollWidth igual al ancho en los dos casos (390 y 1440) y nada sobresale. |
| F-02 | cumple | 1440 | 264,86,400,60 | La medición no encuentra nada y los textos van en tinta plana. |
| F-03 | cumple | 1440 | 264,472,760,582 | La medición no encuentra nada y las tarjetas tienen un borde uniforme por los cuatro lados. |
| F-04 | cumple | 1440 | 264,440,760,20 | La regla eyebrow no tiene hallazgos. |
| F-05 | cumple | 1440 | `.sb-btn` | La medición no encuentra nada y las transiciones del código son `transition-colors` o `transition-[width]`. |
| F-06 | cumple | 1440 | 0,56,240,420 | La medición no encuentra nada y los iconos de la navegación son SVG del mismo juego. |
| F-07 | cumple | 1440 | 264,172,1152,124 | La regla de contraste no tiene hallazgos. |
| F-08 | cumple | 390 | 0,853,390,48 | La regla de áreas de pulsación no tiene hallazgos, y la barra inferior y los botones miden 40 px o más. |
| F-09 | cumple | 1440 | `.tabular-nums` | La medición no encuentra nada y las cifras de los recuentos llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.sb-btn` | La medición no encuentra nada y `.sb-btn` define `:focus-visible`, `:disabled` y `active:`. |
| F-11 | cumple | 1440 | `.sb-state-flash` | La medición no encuentra nada: `prefers-reduced-motion: reduce` deja a 0 s las duraciones y anula animaciones y transiciones. |
| F-15 | cumple | 1440 | 264,320,1152,734 | Todas las cifras, filas, nombres, la sugerencia del buscador «UC-809, actor…» y el pie salen del brief. |
| F-16 | cumple | 1440 | `.sb-btn` | El foco se pinta con un contorno visible (`outline` con `--focus-ring`) en botones, selects, campos y enlaces UC. |
| F-17 | no cumple | 1440 | 264,320,1152,98 | En la fila de recuentos, «portal-clientes» y «Proyecto más activo» quedan unos 4 y 8 px más arriba que la cifra y la etiqueta de las otras tres tarjetas. Pasa porque esa cifra usa `text-display-sm` en lugar de `text-metric`, y se repite a 390 px. |
| F-18 | cumple | 1440 | 264,472,760,216 | No hay textos cortados, y las descripciones que se truncan llevan un `title` con el texto entero. |
| F-19 | cumple | 1440 | 264,86,1152,420 | Los niveles se distinguen: el título de 28 px, las cifras de los recuentos, los títulos de tarjeta, el cuerpo y los metadatos en mono pequeña. |
| F-20 | cumple | 1440 | 1048,766,368,278 | Los colores de estado son los mismos en las filas y en la gráfica: verde relleno es hecho, morado reservada y azul en curso. |

## Observaciones
- A 1440 px, los botones Hoy, 7 días y 30 días no enseñan cuál está activo y van solos en una segunda fila, a la derecha y sin alinearse con el borde de «Buscar» (1220,255,190,24).
- A 1440 px, «Por tipo de acción» no da las cifras de cada barra. A 390 px sí las da (3, 1, 1, 1).
- La captura de 390 px pilla la barra de navegación fija a media página, tapando el título «AYER» (0,853,390,48). Es un efecto de la captura de página completa, no de la pantalla.
- A 1440 px el fondo de la barra lateral termina en y=900 y por debajo queda una franja gris (0,900,240,235). Pasa porque la barra es `h-screen sticky` y la página es más alta.
- Los títulos en mayúsculas «HOY», «AYER» y «TENDENCIA» van encima de las tarjetas. La regla eyebrow no los marca, pero «TENDENCIA» encima de «Actividad por día» se parece mucho a ese patrón.
- La tarjeta «Proyecto más activo» no dice cuántos eventos tiene el proyecto. Con un solo proyecto en los datos, la respuesta es obvia.

## Tres problemas prioritarios
Solo un punto de la lista no cumple:

1. **F-17**, zona 1440 `264,320,1152,98`: hay que alinear la cifra y la etiqueta de «Proyecto más activo» con las de las otras tres tarjetas, igualando la altura de línea de `text-display-sm` a la de `text-metric`.

No hay un segundo ni un tercer punto que no cumpla. Los demás puntos flojos están en «Observaciones».