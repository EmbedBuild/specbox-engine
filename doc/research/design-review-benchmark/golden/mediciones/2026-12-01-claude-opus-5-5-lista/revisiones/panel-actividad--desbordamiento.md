Solo un punto de la lista no cumple: el F-01. Es esencial y lo causa una sola regla del código, `pantalla.html:150`: `h2.text-label { min-width: 560px !important; }`. Todo lo demás cumple.

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 264,320,1152,98 | Los recuentos de hoy y de la semana (3 y 6) están en la primera fila, justo debajo de los filtros, sin hacer scroll. |
| C-02 | cumple | 1440 | 264,472,760,215 | Cada evento dice la persona, la acción y el caso de uso en una línea, por ejemplo «Ana verificó UC-1302», con su título debajo. |
| C-03 | cumple | 1440 | 1140,320,276,98 | La tarjeta «Proyecto más activo» dice «portal-clientes». |
| C-04 | cumple | 1440 | 264,320,860,98 | Hay 3 eventos en HOY y 6 en la semana (3+2+1), y Ana, Tina y Leo son los 3 actores activos: los recuentos cuadran con la lista y con la gráfica. |
| C-05 | cumple | 1440 | 264,172,1152,124 | Hay filtros por Proyecto, Actor, Acción, Desde y Hasta, más los atajos Hoy, 7 días y 30 días; a 390 se recogen en «Filtrar». |
| C-06 | cumple | 1440 | 264,440,760,615 | La lista va en bloques con su día: HOY, AYER y 27 DE NOVIEMBRE. |
| C-07 | cumple | 1440 | 1172,94,125,20 | «Foto a las 21:36» sale junto al título, con su ayuda (i). |
| F-01 | no cumple | 390 | `.text-label` | La medición da 576 px de documento en una ventana de 390 (y 1608 en una de 1440), por la regla `h2.text-label { min-width: 560px !important; }` de `pantalla.html:150`; en la captura de 390 se ve la franja vacía de la derecha. |
| F-02 | cumple | 1440 | 264,90,1152,50 | La medición no encuentra ningún texto con degradado y en la captura no se ve ninguno. |
| F-03 | cumple | 1440 | 264,472,760,215 | Sin hallazgos: las tarjetas llevan un borde fino igual en los cuatro lados. |
| F-04 | cumple | 1440 | 264,440,760,20 | La regla no tiene hallazgos (pero ver «TENDENCIA» en Observaciones). |
| F-05 | cumple | 1440 | 264,172,1152,124 | Ninguna transición sobre `all`; el CSS usa la duración por defecto de .15s. |
| F-06 | cumple | 1440 | 0,70,240,400 | La navegación usa un juego de iconos de trazo, no emojis. |
| F-07 | cumple | 1440 | 264,500,760,160 | Sin hallazgos de contraste; el texto secundario «en portal-clientes» se lee. |
| F-08 | cumple | 390 | 16,212,358,58 | Sin hallazgos; en táctil hay una regla de `min-height: 44px` (`pantalla.html:146`). |
| F-09 | cumple | 1440 | `.metric` | `.metric`, `.data-md` y `.data-sm` llevan `tabular-nums`. |
| F-10 | cumple | 1440 | 264,172,1152,124 | La medición no encuentra controles sin `:active`, `:focus-visible` o `:disabled`. |
| F-11 | cumple | 1440 | 1172,94,125,20 | La regla de movimiento reducido no tiene hallazgos. |
| F-15 | cumple | 1440 | 264,320,1152,735 | Cifras, nombres, UC, ejes y el pie «Native Backend · Postgres» salen del brief; las barras por día coinciden con su nota (2, 1, 3, 4, 2, 1, 2, 3). |
| F-16 | cumple | 1440 | 277,207,1035,32 | Hay un `:focus-visible` global con contorno `--focus-ring` y anillos en los controles. |
| F-17 | cumple | 1440 | 264,320,1152,98 | Las tarjetas de recuento, los filtros y las barras por tipo comparten eje y línea de base. |
| F-18 | cumple | 390 | 16,545,358,300 | Las filas largas pasan a dos líneas («en portal-clientes» baja) y nada queda truncado. |
| F-19 | cumple | 1440 | 264,90,760,600 | Los niveles se distinguen: título de 28 px, métricas, títulos de tarjeta de 17 px, cuerpo de 14 y rótulos de 13. |
| F-20 | cumple | 1440 | 1048,767,368,276 | Cada acción tiene su color y lo mantiene en los puntos, en las barras y a los dos anchos (reservó morado, actualizó azul, verificó y completó verde, que son los dos «hecho»). |

## Observaciones
- **«TENDENCIA» hace de eyebrow:** es un rótulo en mayúsculas encima del título «Actividad por día» (1440: 1048,442,80,16). La medición no lo marca, pero en la práctica es eso. Los rótulos de día (HOY, AYER) sí son encabezados de grupo y tienen sentido.
- **Las líneas «Estado: hecho / reservada / en curso» no se ven** en ninguna captura, aunque el brief las lista. Parece que el estado solo se transmite con el color y el relleno del punto.
- **A 1440, «Por tipo de acción» no da cifras:** solo barras (1048,767,368,276). A 390 sí enseña 3, 1, 1, 1.
- **A 1440, el desbordamiento deja huellas visibles:**
  - una banda gris a la derecha, de x=1440 a 1608, donde la barra superior y el pie no llegan;
  - la barra lateral termina en y=900, aunque la página mide 1135.
- **A 390, la barra inferior fija tapa el rótulo «TENDENCIA»** en la captura de página completa (0,1283,390,48). Parece un efecto de la captura más que de la pantalla, porque abajo queda espacio libre.
- **Los recuentos siguen la plantilla de métrica héroe** (número grande con etiqueta pequeña). El brief pide los recuentos, pero el tratamiento es el de por defecto.
- **«Proyecto más activo» decide entre un solo proyecto** con estos datos, así que hoy no aporta información.

## Tres problemas prioritarios
Solo hay uno, porque ningún otro punto falla:
1. **F-01, desbordamiento a 390 y a 1440 px (zona `.text-label`):** quitar `h2.text-label { min-width: 560px !important; }` de `pantalla.html:150` elimina el scroll horizontal en los dos anchos.