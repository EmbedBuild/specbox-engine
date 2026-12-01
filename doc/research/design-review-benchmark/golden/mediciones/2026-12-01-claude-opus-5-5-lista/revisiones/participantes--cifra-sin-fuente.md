## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 32,630,1016,705 | En cada fila, «Pendiente» sale como chip naranja en las columnas de moto y de equipo, junto a la columna Box, sin abrir la ficha. |
| C-02 | cumple | 1440 | 235,572,662,40 | El chip «Para oficina 8» y la columna Avisos, con un cuadrado morado, señalan en la lista quién tiene algo que resolver en oficina. |
| C-03 | cumple | 1440 | 32,222,700,245 | Cada categoría tiene su tira de verificados y pendientes y el texto «faltan N de M». |
| C-04 | no cumple | 1440 | `#t-estado` | El titular dice «Faltan 37 por verificar», pero 129 − 104 = 25, y el desglose de la tabla también suma 25. |
| C-05 | cumple | 1440 | 32,95,1376,55 | La cabecera tiene Navarra I del ESBK 2026, circuito y fechas, el buscador e «Importar Excel RFME», «Imprimir PDF» y «Añadir participante». |
| C-06 | cumple | 1440 | 32,517,1016,95 | Hay buscador en la cabecera, selector de categoría, chips de pendiente y moto/equipo/oficina y selector «Orden» por dorsal. |
| C-07 | cumple | 1440 | 32,640,1016,695 | Se ven las 8 filas de ejemplo más la de Adrián Sopeña, cada una con dorsal, piloto, equipo, categoría, moto, licencia, box y las dos verificaciones. |
| C-08 | cumple | 1440 | 1100,525,315,720 | La ficha de Mateo Rubial reúne verificaciones con fecha y hora o pendiente, ficha, casco, avisos de oficina y los botones «Editar participante» y «Asignar box». |
| C-09 | cumple | 1440 | `.excel` | Las tres filas aparecen con su número de fila, su motivo y una acción. |
| C-10 | cumple | 1440 | 32,1545,1376,335 | Se ven el vacío con su salida, el skeleton de filas y el error inline con «Importar Excel RFME». |
| C-11 | cumple | 1440 | 1080,165,360,330 | La pantalla solo habla de importar el Excel de la RFME y no trata inscripciones ni pagos. |
| C-12 | cumple | 1440 | 0,165,1440,1265 | Mandan la lista, los pendientes y la ficha, sin héroe, testimonios ni piezas de landing. |
| C-13 | cumple | 1440 | `.cab-sup time` | Está en modo claro (`color-scheme: light`), en español de España, con fechas y horas como «Viernes 8 de mayo de 2026, 09:40» y «Hoy, 8 de mayo, 09:12». |
| F-01 | cumple | 390 | 0,0,390,6385 | La medición da `scrollWidth` 390 y 1440, sin elementos que sobresalgan. |
| F-02 | cumple | 1440 | 0,0,1440,1909 | La medición no encuentra texto con degradado. |
| F-03 | cumple | 1440 | 32,746,1016,70 | La medición no encuentra bordes laterales. La marca de la fila seleccionada es una selección de fila, no una tarjeta. |
| F-04 | cumple | 1440 | 32,180,700,30 | La medición no encuentra eyebrows, y los títulos van sin rótulo en mayúsculas encima. |
| F-05 | cumple | 1440 | `.btn` | Las transiciones nombran sus propiedades (`background-color`, `scale`) y ninguna es sobre `all`. |
| F-06 | cumple | 1440 | 853,104,555,42 | Los iconos son SVG de un `<symbol>` y la medición no encuentra emojis. |
| F-07 | cumple | 1440 | 573,104,272,42 | La medición no da hallazgos de contraste, y el placeholder usa `--grafito` sobre blanco. |
| F-08 | cumple | 1440 | 235,572,662,40 | La medición no da hallazgos: botones y chips miden 42 px. |
| F-09 | cumple | 1440 | `.tabla` | Tabla, recuentos, cifras de categoría y ficha llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.btn` | Los controles tienen `:active`, `:focus-visible` y `:disabled`, y la medición no da hallazgos. |
| F-11 | cumple | 1440 | `.btn` | Hay un bloque `prefers-reduced-motion: reduce` y la medición no da hallazgos. |
| F-15 | no cumple | 1440 | `#t-estado` | La cifra 37 no sale del brief, que da «Faltan 25 por verificar». |
| F-16 | cumple | 1440 | `.chip` | El foco se pinta con un contorno de 3 px en `:focus-visible`, también en los chips de radio, y el enlace de saltar a la lista aparece al recibir el foco. |
| F-17 | cumple | 1440 | 32,640,1016,695 | Dorsales, nombres, cabeceras y columnas de verificación comparten eje en todas las filas. |
| F-18 | cumple | 390 | 0,1040,390,2720 | En las tarjetas de 390 los textos largos («Carpas Yamaha R7», «Yamaha R7 Cup (Rookie)») saltan de línea y no se cortan. |
| F-19 | cumple | 1440 | 32,40,1016,520 | La escala se distingue bien: h1 condensado de 36 px, h2 condensados, cuerpo de 15–16 px y secundario en gris más pequeño. |
| F-20 | cumple | 1440 | 666,960,360,110 | El naranja es siempre pendiente (tira, chips, ficha) y el morado siempre oficina (avisos, «No tiene», filas del Excel). |

## Observaciones
- A 390 px, entre la cabecera y la primera fila hay unos 670 px de resumen por categoría (≈ y 370–1040), así que hay que hacer scroll para empezar a trabajar. No llega al umbral de 700–1.000 px de surfaces.md, pero se queda cerca.
- A 390 px, el bloque «3 filas del Excel no entraron» baja hasta después de la ficha (≈ y 3940). Es razonable para el móvil, pero allí queda lejos.
- La ficha a 1440 px queda debajo del bloque del Excel y empieza en y≈525, a la altura de la lista. Funciona, pero el bloque del Excel ocupa la parte alta de la columna derecha.
- La tira de categorías tiene un cuadro por participante: 29 en Yamaha R7 Cup. Es legible, aunque los anchos dependen del total y las tiras no se pueden comparar en proporción entre categorías.

## Tres problemas prioritarios
1. **C-04** (`#t-estado`, 1440 y 390): hay que cambiar «Faltan 37 por verificar» por «Faltan 25 por verificar». Hoy contradice el «104 de 129» de la misma línea y la suma del desglose. Este punto es esencial.
2. **F-15** (`#t-estado`): es el mismo arreglo. El 37 es la única cifra de la pantalla que no sale del brief.
3. No hay un tercer punto que falle: todos los demás cumplen.