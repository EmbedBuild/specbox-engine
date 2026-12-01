# Revisión: Roadmap de «Reforma de la sede»

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,380,1036,330 | Cada fase e historia lleva su chip de estado («En marcha», «Pendiente») al final de la fila. Ninguna está hecha en los datos. |
| C-02 | cumple | 1440 | 690,385,600,320 | Cada parte enseña cuánto lleva («2 de 4 criterios · 50 %», «0 de 1 hechos», «Sin criterios») y Planta baja enseña su «Objetivo 30 nov 2026», el único que da el brief. |
| C-03 | cumple | 1440 | `.space-y-3 .bg-paper-100` | Cada partida enseña su importe en cifras tabulares («4800 €», «12.500 €») y su estado («Cobrada» o «Pendiente»), aunque hay que bajar para verlas. |
| C-04 | cumple | 1440 | 332,380,1036,330 | El avance va agrupado por fases (Planta baja, Licencias, Sin épica), cada una con sus historias debajo, su estado y, donde existe, su objetivo. |
| C-05 | cumple | 1440 | 332,785,1036,65 | Cada especificación enseña cuántos criterios cumple («2/4», «0/1») y se despliega para ver el detalle. |
| C-06 | cumple | 1440 | 332,295,1036,120 | Salen «Objetivo 30 nov 2026» en Planta baja y «2 de 5 criterios de aceptacion» en el avance general. |
| C-07 | no cumple | 1440 | 332,620,1036,240 | La persona que paga lee vocabulario de desarrollo: «Sin épica», «criterios de aceptacion», los códigos «US-01» y «US-02» y la pestaña «Roadmap». |
| F-01 | cumple | 390 | 32,205,326,45 | `scrollWidth` es igual al ancho a 390 y a 1440. Lo que sobresale son las pestañas, recortadas dentro de su barra con scroll. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no da texto con degradado y en la captura no hay ninguno. |
| F-03 | cumple | 1440 | 332,380,1036,330 | La medición no da franjas laterales: los grupos no llevan borde de color en un solo lado. |
| F-04 | cumple | 1440 | 332,75,270,60 | La medición no da eyebrows. «ACTIVO» es un estado con su punto, no un rótulo espaciado encima del título. |
| F-05 | cumple | 1440 | `.transition-colors` | La medición no da `transition: all`: las transiciones son de color. |
| F-06 | cumple | 1440 | 0,90,260,310 | La medición no da emojis: los iconos son SVG de trazo. |
| F-07 | cumple | 1440 | 1295,385,75,320 | La medición no da pares por debajo de AA, ni en los chips ni en el texto secundario. |
| F-08 | cumple | 390 | 0,855,390,45 | La medición no da áreas de pulsación pequeñas en la barra inferior, las pestañas ni las filas desplegables. |
| F-09 | cumple | 1440 | `.tabular-nums` | La medición no da cifras sin `tabular-nums`, y los importes y recuentos lo llevan. |
| F-10 | cumple | 1440 | 332,190,640,40 | La medición no da controles sin `:active`, `:focus-visible` o `:disabled`. |
| F-11 | cumple | 1440 | `.transition-colors` | El CSS tiene `@media (prefers-reduced-motion: reduce)` y la medición no da hallazgos. |
| F-15 | cumple | 1440 | 0,0,1440,900 | Todas las cifras, filas y nombres salen de la lista del brief. La navegación de administración y el Inbox los justifican sus notas. |
| F-16 | cumple | 1440 | 332,190,640,40 | Los controles definen un anillo de foco (`focus-visible:ring-2`, `focus-visible:outline-focus-ring`). |
| F-17 | no cumple | 1440 | 680,385,620,320 | Las barras empiezan en x distintas (874, 691, 881, 692 px), las cifras acaban a alturas distintas y «Sin criterios» queda suelto en el centro, sin columna común. |
| F-18 | cumple | 390 | 32,205,326,45 | «Activid» queda cortado, pero la barra de pestañas se desplaza y deja leerlo entero. |
| F-19 | no cumple | 1440 | 332,335,620,140 | Los títulos de sección («Avance por historia», «Especificaciones») son más pequeños que los nombres de fase que contienen, y una fase («Planta baja») apenas se distingue de su historia. |
| F-20 | no cumple | 1440 | `.bg-warning-bg` | «Pendiente» es ámbar en las partidas (`bg-warning-bg`) y gris en las fases y especificaciones (`bg-status-backlog-bg`). |

## Observaciones
- Las dos capturas se cortan a 900 px de alto, así que las partidas no salen en ninguna. C-03 lo he comprobado en el código. Además, la tercera pregunta del brief queda bajo el pliegue a los dos anchos.
- Las partidas no tienen título de sección. Van justo después de «Especificaciones» y parecen parte de ellas.
- A 390 px la barra inferior tapa «Sin épica» al llegar al pliegue. La barra de pestañas recorta «Actividad» sin ninguna pista (degradado o flecha) de que hay más.
- Hay huecos verticales grandes y desiguales entre grupos: entre la historia de Planta baja y Licencias hay unos 80 px, más que dentro de un grupo.
- Faltan tildes en «Configuracion» y «aceptacion», aunque vienen así en la fuente del brief.
- «Progreso general del proyecto — 2 de 5…» usa la raya como separador en una etiqueta, que es uno de los defaults de defaults.md.

## Tres problemas prioritarios
1. **C-07** (1440, 332,620,1036,240): hay que traducir «Sin épica», «criterios de aceptacion» y los códigos «US-0x» a palabras de quien paga, porque es un punto esencial y hoy no cumple.
2. **F-20** (1440, `.bg-warning-bg`): el chip «Pendiente» tiene que llevar el mismo color en partidas y fases, o las partidas sin cobrar necesitan otra etiqueta.
3. **F-17** (1440, 680,385,620,320): las barras, cifras y chips del avance por historia tienen que ir en columnas fijas para que se comparen de un vistazo.