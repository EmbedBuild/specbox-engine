## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 284,118,1132,66 | El aviso «Tienes 3 acciones pendientes» es lo primero que se ve debajo del título, con su número. |
| C-02 | cumple | 390 | 16,208,358,494 | Cada proyecto tiene su tarjeta con su chip de estado («Activo», «En pausa») junto al nombre. |
| C-03 | no cumple | 1440 | 309,405,504,40 | Las tarjetas enseñan las preguntas y las decisiones, pero «30 sept» sale suelto, en monoespaciada y sin etiqueta: no dice que es el último movimiento y puede leerse como un plazo. |
| C-04 | cumple | 1440 | 284,118,1132,345 | El aviso dice 3, y cuadra con las tarjetas: 1 pregunta + 2 decisiones + 0 + 0. |
| C-05 | no cumple | 1440 | 20,40,220,350 | Quien paga ve jerga técnica y en inglés: «v1.1.0», «Inbox», «Admin Dashboard» y «Audit Log»; el brief explica por qué está la sección de administración, pero no por qué se usan esas palabras. |
| F-01 | cumple | 390 | 0,0,390,900 | La medición da `scrollWidth` 390/390 y 1440/1440, sin elementos que sobresalgan; en las capturas no hay scroll horizontal. |
| F-02 | cumple | 1440 | 284,30,1132,432 | La medición no encuentra texto con degradado, y todos los textos son de color plano. |
| F-03 | cumple | 1440 | 284,216,1132,246 | Las tarjetas y el aviso tienen el borde completo de 1 px (`.border-line-100`), sin franja lateral. |
| F-04 | cumple | 1440 | 24,198,110,16 | La medición no tiene hallazgos: «ADMINISTRACIÓN» va en mayúsculas pero sin espaciado y encabeza enlaces, no un título. |
| F-05 | cumple | 1440 | `.transition-all` | La medición no tiene hallazgos, y el código lo confirma: la línea 139 limita `.transition-all` a color, fondo, borde, opacidad, transform y ancho. |
| F-06 | cumple | 1440 | `.lucide` | Todos los iconos son SVG de Lucide, sin ningún emoji. |
| F-07 | cumple | 1440 | 309,305,504,76 | La medición no encuentra pares de contraste por debajo de AA en el cuerpo, los chips ni los estados. |
| F-08 | cumple | 390 | 0,852,390,48 | La medición no tiene hallazgos y las pestañas del móvil tienen `min-h-11` (44 px); en escritorio hay botones pequeños que ella no detecta (ver Observaciones). |
| F-09 | cumple | 390 | `.tabular-nums` | La medición no tiene hallazgos; no hay tablas ni series, y el contador de la pestaña «Inbox» lleva `tabular-nums`. |
| F-10 | cumple | 390 | `.min-h-11` | La medición no tiene hallazgos; los controles tienen `:focus-visible` global y estados `active:` en las pestañas. |
| F-11 | cumple | 1440 | `.motion-reduce\:transition-none` | La medición no tiene hallazgos; con `prefers-reduced-motion: reduce`, la regla global anula las transiciones y las animaciones. |
| F-15 | cumple | 1440 | 284,30,1132,432 | Todas las cifras, nombres y filas (3, 1, 2, 0, 30 sept, v1.1.0, los dos proyectos, Ana Auditoría) están en el brief. |
| F-16 | cumple | 1440 | `.focus-visible\:outline-solid` | Hay una regla global `:focus-visible` con un contorno de `--focus-ring`, y todos los controles son `<a>` o `<button>` que reciben el foco. |
| F-17 | no cumple | 1440 | 284,216,1132,246 | Las dos tarjetas de la misma fila tienen el chip de preguntas, la línea divisoria y la fecha a alturas distintas (321/297, 405/381, 430/406), porque la segunda no tiene descripción. |
| F-18 | cumple | 390 | 16,208,358,494 | A 390 px los títulos y la descripción caben enteros, aunque llevan `truncate`/`line-clamp-1`. |
| F-19 | cumple | 1440 | 284,36,560,400 | El título de página, los títulos de tarjeta, el cuerpo y los chips tienen tamaños y pesos distintos entre sí. |
| F-20 | no cumple | 1440 | 309,240,1082,98 | El ámbar sirve para dos cosas: «1 pregunta para ti» (algo que hacer) y el estado «En pausa». |

## Observaciones
- **F-08: la medición deja fuera botones pequeños.** En escritorio, el botón de plegar la barra (`p-1` con un icono de 16 px, unos 24 px) y los de tema y salir (`p-2`, unos 32 px) quedan por debajo de los 40 px. La regla `@media (pointer: coarse)` solo los agranda en pantallas táctiles.
- **El aviso no destaca.** Usa el gris neutro (`.bg-accent-soft`) con borde gris, y es lo más importante de la pantalla. Tampoco desglosa «1 pregunta y 2 decisiones», aunque ese dato está en las tarjetas.
- **A 390 px el aviso queda apretado.** «Tienes 3 acciones pendientes» y «VER TODAS» van pegados en una sola línea (16,110,358,66).
- **Tarjeta sin nada pendiente.** Los chips «0 preguntas» y «0 decisiones» ocupan tanto como los de la tarjeta que sí tiene algo pendiente. Repiten «nada» dos veces en lugar de un estado vacío que diga que no hay nada pendiente.
- **Mayúsculas sin necesidad** en «VER TODAS» y «ADMINISTRACIÓN».
- **Paleta.** Es un gris con un único acento casi negro, que defaults.md cita como «gris con un solo acento» de categoría.
- **Duración de la barra.** La barra lateral anima su ancho con `duration-300`, justo en el límite de 300 ms, y animar `width` no es solo `transform`/`opacity`.
- **El móvil pierde datos.** No muestra la marca, la versión ni el nombre de la persona: solo la pestaña «Perfil».

## Tres problemas prioritarios
1. **C-05** (1440, 20,40,220,350): cambiar «Inbox», «Admin Dashboard» y «Audit Log» por palabras llanas en castellano, y sacar «v1.1.0» de la cabecera de quien paga.
2. **C-03** (1440, 309,405,504,40): etiquetar la fecha como último movimiento, con texto sin monoespaciada, para que no se lea como un plazo.
3. **F-17** (1440, 284,216,1132,246): alinear los chips, la línea divisoria y la fecha de las dos tarjetas, reservando la línea de descripción aunque esté vacía o pegando el pie abajo.