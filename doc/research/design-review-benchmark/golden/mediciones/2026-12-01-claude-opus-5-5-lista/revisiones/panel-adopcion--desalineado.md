He leído todo. La medición no da hallazgos en ninguna regla. A 390 px, la tabla de cohortes va dentro de una región `overflow-x-auto` con scroll y la barra de abajo es `sticky`, así que lo que se ve recortado o tapado en la captura no es un fallo de la pantalla. Las zonas son rectángulos en píxeles de la captura original.

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 263,260,1151,390 | «23 instalaciones activas» abre la sección, y la frecuencia se ve en «12 activas a 7 días» y en el gráfico de activas por semana. |
| C-02 | cumple | 1440 | 263,655,1151,425 | Los tres pasos del site tienen su cifra y su barra, y la mayor caída («▼ pasa el 8 %», entre visitar e intentar instalar) es la única marcada en otro color. |
| C-03 | cumple | 1440 | 263,1685,1151,534 | Se ven «25 % ya en la 6.32.0», las activas por versión cada semana y el desglose 6.32.0 / 6.31.0 / anteriores. |
| C-04 | no cumple | 1440 | 288,712,274,55 | «¿Dónde se cae la gente?» no tiene cifra principal: la respuesta es una frase en cuerpo de texto, mientras las otras secciones abren con una cifra grande (23, 9 de 22, 25 %, 24 %). |
| C-05 | cumple | 1440 | 263,192,337,44 | El grupo de radios da 7 días, 30 días y 90 días (más Todo y A medida); a 390 px pasa a un selector «Rango». |
| C-06 | cumple | 1440 | 288,323,233,69 | «23 instalaciones activas» es la cifra principal de la primera sección. |
| C-07 | cumple | 1440 | 726,215,247,17 | Junto a los filtros pone «Del 13 oct 2026 al 11 nov 2026, en hora UTC.». |
| F-01 | cumple | 1440 | 0,0,1440,3532 | Medido: el scrollWidth es igual al ancho a 1440 y a 390 px, y no sobresale nada. |
| F-02 | cumple | 1440 | 0,0,1440,3532 | La regla de texto con degradado no da hallazgos y no se ve ninguno en la captura. |
| F-03 | cumple | 1440 | 263,260,1151,3140 | La regla de borde lateral no da hallazgos; las secciones se separan con filetes horizontales. |
| F-04 | cumple | 1440 | 263,90,500,60 | La regla de eyebrow no da hallazgos; el único rótulo en mayúsculas es «SUPERADMIN», que agrupa la navegación y no va sobre un título. |
| F-05 | cumple | 1440 | 0,0,1440,3532 | La regla transition-all no da hallazgos; el código usa `transition-opacity`. |
| F-06 | cumple | 1440 | 0,0,240,480 | La regla emoji-icono no da hallazgos; la navegación lleva iconos de trazo. |
| F-07 | cumple | 1440 | 263,520,330,70 | La medición de contraste no da hallazgos, tampoco en los textos de fuente en gris. |
| F-08 | cumple | 1440 | 263,192,337,44 | La regla de área de pulsación no da hallazgos; los botones del rango miden unos 44 px de alto. |
| F-09 | cumple | 1440 | 608,1110,370,520 | La regla de cifras tabulares no da hallazgos; la tabla y las series van en `font-mono` o `tabular-nums`. |
| F-10 | cumple | 1440 | 263,192,337,44 | La regla de estados de controles no da hallazgos; los controles definen `focus-visible:` y `active:`. |
| F-11 | cumple | 1440 | 0,0,1440,3532 | La regla de movimiento reducido no da hallazgos y no hay bucles ni animación de carga. |
| F-15 | cumple | 1440 | 263,260,1151,3140 | Todas las cifras, filas y etiquetas que he contrastado salen del brief, y los deltas de Cloud cuadran (15 − 8 = 7, 4 − 2 = 2, 1 − 4 = −3). |
| F-16 | cumple | 1440 | 263,192,337,44 | El rango, los «Ver como tabla» y la región de la tabla con `tabindex="0"` llevan un contorno `focus-visible` con el color de foco. |
| F-17 | cumple | 1440 | 600,700,790,350 | Las etiquetas, las cifras y las barras del recorrido y de los desgloses comparten columna. |
| F-18 | cumple | 390 | 0,1810,390,760 | A 390 px, Sem 8 queda fuera de la tabla de cohortes, pero se llega con scroll horizontal dentro de su región; no hay texto truncado sin salida. |
| F-19 | cumple | 1440 | 263,90,600,600 | Los niveles se distinguen bien: título de página, pregunta de sección, cifra grande, cuerpo y nota de fuente. |
| F-20 | cumple | 1440 | 263,390,1151,1980 | La subida va siempre en verde y la bajada siempre en rojo (▲/▼); cada serie de tinta tiene su leyenda en su gráfico. |

## Observaciones
- A 390 px, en la captura de página completa, la barra de navegación `sticky` aparece pintada sobre el gráfico de uso (390: 0,860,390,40). Seguramente es cosa de la captura, pero conviene mirarlo con scroll real.
- Las barras de «Desde el site» y las de «Juntos» tienen pistas de distinto largo (1440: 845,725,320,20 frente a 845,890,315,20), así que sus longitudes no se pueden comparar entre bloques.
- A 1440, «punto de partida» de Directa del Marketplace salta a dos líneas (1440: 1340,705,60,30) y no se alinea con el mismo rótulo de la columna del site.
- Las notas de «Fuente» van a unos 11 px en gris claro y son densas. Pasan el AA, pero leerlas cuesta.
- A 390 px, nada indica que la tabla de cohortes tiene más columnas a la derecha.
- La etiqueta «6.32.0» del gráfico de uso queda pegada al eje, fuera del área del gráfico (1440: 1310,478,50,16).
- «¿Qué se ve desde fuera?» tampoco abre con una cifra principal propia: reparte tres (135, 2.040 y 19).

## Tres problemas prioritarios
Solo hay un punto que no cumple, así que esta lista tiene un problema y no tres:
1. **C-04**, 1440, 288,712,274,55: falta una cifra principal en «¿Dónde se cae la gente?»; poner «pasa el 8 %» con el mismo tratamiento que las cifras de las demás secciones.