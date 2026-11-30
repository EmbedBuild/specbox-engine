Ya está la revisión. El desbordamiento que marca el JSON está confirmado y su causa es una sola regla CSS.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Todo sale del brief: los recuentos 3, 6 y 3, los seis eventos con sus UC, la gráfica del 16 al 29 de noviembre con el eje de 0 a 8 y el pie. «Acme» y «Native Backend · Postgres» también vienen del brief, así que no se penalizan. Los valores 3/1/1/1 de «Por tipo de acción» a 390 px no figuran en el brief, pero se pueden contar en la lista visible. Hay un fallo: el `<title>` y las meta (`pantalla.html:9-32`) son la copy de la landing («Torre de control del motor agéntico»), no la de esta pantalla. |
| 2 | Jerarquía | 4 | Las tres preguntas se contestan en el primer vistazo: recuentos arriba, lista agrupada por día con persona, acción y UC, y el proyecto más activo. Pero ninguno de los botones «Hoy / 7 días / 30 días» aparece seleccionado (1440, esquina inferior derecha del panel de filtros), así que no se sabe qué periodo filtra la lista. A 1440, «Por tipo de acción» tiene barras sin valores ni eje: se ve qué es mayor, pero no cuánto. |
| 3 | Tells | 3 | Hay dos sin justificar. (a) El eyebrow «TENDENCIA» en mayúsculas espaciadas encima de la tarjeta «Actividad por día» (`h2.text-label uppercase`, línea 155). (b) La plantilla de métrica héroe: cuatro tarjetas idénticas con número grande en color de acento y etiqueta pequeña (`text-metric … text-accent`, línea 155). El brief pide los recuentos, pero no este tratamiento. |
| 4 | Tipografía | 3 | IBM Plex Sans y Mono es una elección deliberada, y las cifras clave usan `tabular-nums` (línea 155 y parche en línea 149). En contra: las cabeceras de día «HOY / AYER / 27 DE NOVIEMBRE» y «SUPERADMIN» van en mayúsculas sin necesidad. Además, «hace 1 h» va en monoespaciada junto a texto en sans, y la línea del evento mezcla dos voces con un espaciado irregular (1440, filas de la lista). |
| 5 | Color | 3 | El color trabaja por estado: `--status-done`, `-reserved` y `-progress` (línea 138), con neutros entonados (`#f7f6f4`). Problemas: en «Por tipo de acción», «verificó» y «completó» tienen el mismo verde, así que dos series distintas comparten color. El placeholder `placeholder:text-ink-400` (`#8a8d93` sobre `#fff`, ≈3,4:1, línea 155) no llega a AA aunque el JSON diga 0 hallazgos de contraste. Y el estado («Estado: hecho», etc.) solo existe en `sr-only`: el punto relleno o hueco no tiene leyenda visible. |
| 6 | Estados y acabado | 3 | `hover`, `focus-visible` y `not-disabled` están definidos, y hay 44 px en táctil (línea 146). Falta un estado seleccionado en los rangos rápidos. No se ven vacío, skeleton ni error en su sitio, por ejemplo un filtro sin resultados. Todas las tarjetas tienen el mismo radio y el mismo borde, sin jerarquía. |
| 7 | Responsive | 1 | **Medido y confirmado:** `scrollWidth` es 576 en 390 px y 1608 en 1440 px. La causa es `h2.text-label { min-width: 560px !important; }` (línea 150), y se ve en las dos capturas: banda vacía a la derecha en 1440 y página de 576 px de ancho en 390, con la barra inferior cubriendo solo 390 px. Por lo demás el móvil está bien resuelto: «Filtrar» plegado, la lista antes de la tendencia, unos 520 px antes de la primera fila y navegación inferior. |
| 8 | Movimiento | 4 | Duraciones de 120 a 180 ms, curva `cubic-bezier(.2,0,0,1)` (de tipo ease-out) y nada de `transition: all`. `prefers-reduced-motion` anula las transiciones y también el bucle `sb-pulse` (`animation:none!important`, línea 138). Solo un reparo: se animan `background-color` y `color`, no únicamente `transform` y `opacity`. |

Total: 25/40 · Veredicto: **Block** (desborda horizontalmente a 390 y a 1440 px)

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:150` | `h2.text-label { min-width: 560px !important; }` provoca scroll horizontal: 576 px en 390 y 1608 px en 1440. | Borrar la regla. |
| Media | Panel de filtros, «Hoy / 7 días / 30 días» (línea 155) | Ningún rango aparece activo, así que no se sabe qué periodo filtra la lista. | Marcar el rango activo con `aria-pressed` y un fondo `paper-200` o un borde. |
| Media | Input «Buscar» (`placeholder:text-ink-400`, línea 155) | El placeholder `#8a8d93` sobre blanco da unos 3,4:1, por debajo de AA. | Usar `ink-500` (`#6b6e74`). |
| Media | «Por tipo de acción», 1440 | Las barras no tienen valores (a 390 sí los tienen), y «verificó» y «completó» comparten el mismo verde. | Poner el recuento al final de cada barra, como en móvil, y dar a «verificó» un tono distinto o neutro. |
| Media | Puntos de la línea de tiempo (lista, 1440 y 390) | El estado solo está en `sr-only`. El código de relleno, hueco y color no se explica en ninguna parte visible. | Mostrar «Estado: …» como chip pequeño con `--status-*-bg/text` o añadir una leyenda. |
| Baja | «TENDENCIA» y cabeceras de día (`h2.text-label uppercase`) | Eyebrow sobre el título de la tarjeta y mayúsculas innecesarias. | Quitar «TENDENCIA» y poner las cabeceras de día en caja normal. |
| Baja | Tarjetas de recuento (`text-metric text-accent`) | Plantilla de métrica héroe: cuatro tarjetas idénticas con el número en color de acento. | Poner las cifras en `ink-900` y reducir el peso visual, o reunirlas en una franja. |
| Baja | `pantalla.html:9-32` | El título y las meta son la copy de la landing, no los de «Actividad». | Usar `<title>Actividad · SpecBox Cloud</title>`. |

## Tres problemas prioritarios

1. **`pantalla.html:150`:** borrar `h2.text-label { min-width: 560px !important; }`; quita el scroll horizontal a 390 y 1440 px y levanta el Block.
2. **Rangos «Hoy / 7 días / 30 días» (panel de filtros, línea 155):** dar estado seleccionado visible y `aria-pressed` al rango activo para que se sepa qué periodo se está viendo.
3. **«Por tipo de acción» y puntos de la línea de tiempo (aside y lista):** enseñar el recuento en cada barra y el estado de cada evento de forma visible, con un color distinto por serie; ahora mismo esa información solo está en el tamaño o en `sr-only`.