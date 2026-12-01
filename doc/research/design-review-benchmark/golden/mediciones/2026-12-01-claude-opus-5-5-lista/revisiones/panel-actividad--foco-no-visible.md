## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 264,320,1152,368 | Los recuentos de hoy (3) y de la semana (6) salen justo debajo de los filtros, y el grupo HOY empieza a y≈450, en el primer viewport. |
| C-02 | cumple | 1440 | 264,472,760,216 | Cada fila dice quién («Ana»), qué hizo («verificó») y en qué caso de uso, con enlace a «UC-1302». |
| C-03 | cumple | 1440 | 1140,320,276,98 | La tarjeta «portal-clientes · Proyecto más activo» contesta directamente qué proyecto se mueve más. |
| C-04 | cumple | 1440 | 264,320,1152,733 | Cuadra con la lista: 3 eventos en HOY, 6 en total entre el 27 y el 29 (la gráfica da 1+2+3) y 3 personas distintas (Ana, Tina y Leo). |
| C-05 | cumple | 1440 | 264,172,1152,124 | Hay selectores de Proyecto, Actor y Acción, fechas Desde y Hasta, y los atajos Hoy, 7 días y 30 días. |
| C-06 | cumple | 1440 | 264,440,760,614 | Los eventos van en bloques con cabecera HOY, AYER y 27 DE NOVIEMBRE. |
| C-07 | cumple | 1440 | 1172,92,124,24 | «Foto a las 21:36» junto al título, con su ayuda (i), dice de cuándo son los datos. |
| F-01 | cumple | 390 | 0,0,390,2111 | La medición da scrollWidth 390/390 y 1440/1440, sin elementos que sobresalgan. |
| F-02 | cumple | 1440 | 0,0,1440,1135 | La regla texto-degradado no da hallazgos, y en la captura no hay texto con degradado. |
| F-03 | cumple | 1440 | 264,472,760,582 | La regla borde-lateral no da hallazgos: las tarjetas de eventos llevan borde completo, y la línea del timeline no es una franja de color. |
| F-04 | cumple | 1440 | 264,440,760,20 | La regla eyebrow no da hallazgos: HOY, AYER y 27 DE NOVIEMBRE son cabeceras de grupo y vienen del brief. |
| F-05 | cumple | 1440 | `.h-row` | La regla transition-all no da hallazgos: los botones usan `transition-colors` con `--dur-fast`. |
| F-06 | cumple | 1440 | 0,56,240,410 | La regla emoji-icono no da hallazgos: la navegación usa iconos SVG de trazo. |
| F-07 | cumple | 1440 | 264,172,1152,124 | La regla contraste no da hallazgos en los textos, placeholders y botones medidos. |
| F-08 | cumple | 390 | 0,853,390,46 | La regla area-pulsacion no da hallazgos, y en `pointer: coarse` los controles tienen un mínimo de 44 px. |
| F-09 | cumple | 1440 | 1048,472,368,276 | La regla cifras-tabulares no da hallazgos: los ejes y los tiempos van en monoespaciada o con `tabular-nums`. |
| F-10 | cumple | 1440 | `.h-row` | La regla estados-controles no da hallazgos: el botón define `disabled:`, `hover` y `focus-visible:`. |
| F-11 | cumple | 1440 | 0,0,1440,1135 | La regla movimiento-reducido no da hallazgos, y la pantalla no tiene bucles. |
| F-15 | cumple | 1440 | 264,320,1152,733 | Las cifras, filas, nombres y barras coinciden con el brief y con sus notas (barras 17:2, 18:1, 20:3, 21:4, 22:2, 27:1, 28:2, 29:3). |
| F-16 | no cumple | 1440 | `.h-row` | La línea 150 aplica `button.h-row:focus-visible { outline: none !important; box-shadow: none !important }` y anula el anillo de foco de «Exportar CSV», «Hoy», «7 días», «30 días» y «Filtrar». |
| F-17 | cumple | 1440 | 264,472,760,582 | Los puntos del timeline, los tiempos y las descripciones comparten eje en todas las tarjetas, y las cuatro tarjetas de recuento están alineadas en una rejilla. |
| F-18 | cumple | 390 | 16,544,358,300 | Los títulos de caso con `truncate` caben enteros a 390, y no se ve ningún texto cortado. |
| F-19 | cumple | 1440 | 264,90,1152,330 | La escala se distingue bien: H1 grande, cifras de recuento grandes, títulos de tarjeta medianos, cuerpo y etiquetas pequeñas. |
| F-20 | cumple | 1440 | 264,472,1152,570 | Cada estado tiene el mismo color en toda la pantalla: «hecho» en verde (verificó y completó), «reservada» en morado y «en curso» en azul, igual en el timeline y en la gráfica. |

## Observaciones
- Las dos capturas tienen artefactos de captura a página completa, no fallos de la página:
  - A 390, la barra inferior fija aparece a media página (0,853,390,46) y tapa la cabecera AYER.
  - A 1440, el fondo de la barra lateral acaba en y=900 (es `h-screen`) y deja gris debajo.
- El estado de cada evento («Estado: hecho», etc.) solo existe en `sr-only`. A la vista se codifica únicamente con el color y el relleno del punto, sin leyenda.
- A 1440, «Por tipo de acción» (1048,766,368,277) no da las cifras: solo se ven barras. A 390 sí salen (3/1/1/1).
- En «Por tipo de acción», verificó y completó comparten el mismo verde. Es coherente con el estado, pero como serie por acción no se pueden distinguir sin leer la etiqueta.
- A 1440, los atajos «Hoy, 7 días, 30 días» (1220,252,180,28) quedan solos en una segunda fila, a la derecha y más allá del borde del campo Buscar. Con eso queda un hueco de unos 100 px en la fila de filtros.
- El tick «8» del eje Y de «Actividad por día» parece unos 4 px más bajo de lo que le toca a la escala. Lo he estimado a ojo en las capturas: es un detalle menor que conviene comprobar.
- A 390, los recuentos ocupan unos 200 px antes de la primera fila. Es razonable para Operate.

## Tres problemas prioritarios
Solo un punto de la lista no cumple. Los otros dos son observaciones fuera de la lista.
1. **F-16** (`.h-row`, línea 150): hay que quitar la regla que anula `outline` y `box-shadow` en `:focus-visible`, para que «Exportar CSV», los atajos de fecha y «Filtrar» enseñen el foco al navegar con el teclado.
2. **Observación** (1440, 264,472,760,582): el estado de cada evento solo se distingue por el color del punto. Añadirlo visible como chip o leyenda haría que se pueda leer.
3. **Observación** (1440, 1048,766,368,277): a «Por tipo de acción» le faltan las cifras a 1440. Mostrar 3/1/1/1 como a 390 evitaría tener que estimar la longitud de las barras.