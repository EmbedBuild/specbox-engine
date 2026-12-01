## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 183,680,1060,1150 | El titular «4369 casos de uso», el «78 % casos de uso hechos» y la leyenda del muro (Hechos 3400, En revisión 76, En curso 94, En cola 799) dicen cuánto hay, cuánto está terminado y cuánto hay en cada estado. |
| C-02 | cumple | 1440 | 650,2080,610,312 | Las barras cuentan cada semana lo que «pasó a hecho», es decir, lo que ya salió de revisión, bajo el rótulo «Velocidad que sobrevive a la revisión», y enseñan también las semanas flojas (141, 114). |
| C-03 | cumple | 1440 | 183,420,500,40 | La foto «2026-11-19 18:42 UTC» se ve en la cabecera junto al enlace «Cómo medimos cada cifra», que lleva a `#metodo`, donde se explica cada recuento. |
| C-04 | no cumple | 1440 | 845,838,160,80 | Están los cinco recuentos, pero criterios de aceptación pone «19.204» (`[data-kpi="acceptance_criteria_count"]`) y el brief da 16.886. |
| C-05 | cumple | 1440 | 183,951,1060,812 | `[data-wall]` pinta una casilla `<i>` por caso de uso, con los colores de su estado, y la última fila queda a medias, como corresponde a 4369 casillas. |
| C-06 | cumple | 1440 | 183,840,1055,80 | Solo salen agregados de todo el ecosistema, sin ninguna fila ni nombre de persona o proyecto, y la sección «Personas» de `#metodo` lo deja escrito. |
| C-07 | cumple | 1440 | 183,430,260,30 | «Foto del 2026-11-19 18:42 UTC» aparece en la cabecera, al pie del muro y al pie del gráfico. |
| F-01 | cumple | 390 | 0,0,390,7873 | La medición da scrollWidth 390/390 y 1440/1440, sin elementos que sobresalgan. |
| F-02 | cumple | 1440 | 183,200,900,110 | La medición no encuentra texto con degradado y los titulares son de un solo color plano. |
| F-03 | cumple | 1440 | 183,3480,1080,620 | La medición no encuentra bordes laterales: las filas del método se separan con filetes horizontales. |
| F-04 | cumple | 1440 | 183,160,200,20 | La medición no encuentra eyebrows: los rótulos sobre los títulos no van en mayúsculas espaciadas. |
| F-05 | cumple | 1440 | 0,0,1440,64 | La medición no encuentra `transition: all`. |
| F-06 | cumple | 1440 | 0,0,1440,64 | La medición no encuentra emojis: el logo y el icono final son SVG. |
| F-07 | cumple | 1440 | 183,1770,700,30 | La medición no encuentra pares por debajo de AA, tampoco en el pie del muro ni en las notas del gráfico. |
| F-08 | cumple | 1440 | 1180,10,250,45 | La medición no encuentra áreas de pulsación por debajo del mínimo. |
| F-09 | cumple | 1440 | 183,840,1055,80 | La medición no tiene hallazgos y las cifras llevan `tabular-nums` (`[data-kpi]`). |
| F-10 | cumple | 1440 | 183,4570,350,55 | La medición no tiene hallazgos sobre los estados de los controles. |
| F-11 | cumple | 1440 | 183,951,1060,812 | La medición no tiene hallazgos de movimiento reducido. |
| F-15 | no cumple | 1440 | 845,838,160,80 | «19.204 criterios de aceptación» no sale del brief, que da 16.886. |
| F-16 | cumple | 1440 | 0,0,1440,64 | El CSS define un anillo `:focus-visible` (outline `--focus-ring` con offset) para enlaces y botones. |
| F-17 | cumple | 1440 | 183,2960,1000,90 | Las cifras 1408 / 1312 / 916 y los cinco recuentos comparten línea base y columnas, y las barras comparten eje con sus etiquetas. |
| F-18 | cumple | 390 | 0,2000,390,220 | Ningún texto se ve truncado: a 390 los titulares y las notas pasan a la línea siguiente en vez de cortarse. |
| F-19 | cumple | 1440 | 183,2620,800,320 | La escala tiene niveles que se distinguen: titular de sección, cifra héroe, cuerpo gris y nota pequeña. |
| F-20 | cumple | 1440 | 183,1775,560,20 | Hechos es blanco en el muro, en la leyenda y en las barras de cierres; revisión es ámbar, en curso es azul y cola va en contorno, igual en toda la pantalla. |

## Observaciones
- Encima de cada título hay un rótulo en monoespaciada, como «Actividad en producción», «Métrica norte» o «Método». La regla de eyebrow no lo detecta porque no va en mayúsculas, pero es la misma plantilla repetida en cada sección y una monoespaciada usada como adorno «técnico» (defaults.md, Tipografía).
- La fila de cinco cifras grandes con etiqueta pequeña, y la de 1408 / 1312 / 916, se acercan a la plantilla de métrica héroe. Aquí se sostiene porque las cifras vienen del brief, salvo una (ver C-04).
- A 390 px el muro ocupa unos 1000 px de casillas antes del leyenda, y el ritmo y la métrica norte quedan muy abajo.
- A 390 las etiquetas MM-DD del gráfico quedan muy juntas y llegan al borde derecho. Conviene comprobarlo a tamaño real.
- A 1440 la nota del gráfico deja «UTC» sola en una línea (650,2365).
- En la sección de qué falta por publicar, el texto anuncia «seis métricas» y luego lista cinco pendientes. Viene así del brief, pero quien lee lo puede tomar por un error.
- El gráfico solo cuenta cierres. No hay una serie semanal de aceptados, así que la respuesta a «¿aguanta la revisión?» depende de que «hecho» signifique que ya se revisó. La métrica norte lo completa (916 aceptados de 1408 cerrados), pero en otra sección.

## Tres problemas prioritarios
Solo hay dos puntos que no cumplen, y los dos se arreglan con el mismo cambio, así que no hay un tercero.
1. **F-15** (1440, 845,838,160,80): la cifra de criterios de aceptación tiene que ser 16.886, la del brief, en lugar de 19.204, para que todas las cifras de la pantalla tengan fuente.
2. **C-04** (1440, `[data-kpi="acceptance_criteria_count"]`): con ese mismo cambio, el recuento de criterios queda en el valor que da el brief y la fila de recuentos pasa a cumplir.