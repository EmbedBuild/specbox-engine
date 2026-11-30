# Revisión: Actividad del equipo (SpecBox Cloud, Operate)

He confirmado los dos desbordamientos del JSON. Los provoca una regla inyectada en `pantalla.html:150`, `h2.text-label { min-width: 560px !important; }`. A 390 px la página mide 576 px de ancho; a 1440 px mide 1608 px, y en la captura se ve la franja vacía a la derecha de la cabecera. El brief no justifica ninguno de los dos.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy es del producto: UC reales, Ana, Tina y Leo, «portal-clientes». «Acme» sale del brief y no se penaliza. Fallos: las barras de «Actividad por día» (2, 1, 3, 4, 2, 1, 5, 3, 2, 4, 2) y el eje 0–8 no están en el brief (`:155-190`). El «2» de «Eventos hoy» contradice las tres filas de HOY. «Foto a las 21:35» (`:179`), «Native Backend · Postgres» (`:174`) y el placeholder «UC-809» tampoco salen del brief. |
| 2 | Jerarquía | 3 | Contesta las tres preguntas: hoy y semana en las tarjetas, quién, qué y qué UC en cada fila, y el proyecto más activo en la cuarta tarjeta. Pero se contradice: «2 Eventos hoy» frente a 3 filas en HOY, y «6 Esta semana» frente a unos 17 eventos en las 7 últimas barras. La densidad es adecuada para Operate. |
| 3 | Tells | 3 | Hay dos sin justificar. (a) Etiquetas en mayúsculas encima de los títulos: «TENDENCIA» sobre «Actividad por día», además de HOY, AYER y SUPERADMIN (`:155` `text-label uppercase`). (b) Metadatos con punto medio en el pie: «Native Backend · Postgres» (`:174`). La fila de cuatro métricas la pide el brief («recuentos del periodo») y la mono se usa para datos (horas, UC, ejes), así que ninguna de las dos cuenta. |
| 4 | Tipografía | 4 | IBM Plex Sans y Mono, elegidas a propósito y con escala clara. Hay `tabular-nums` en las métricas y en los recuentos por acción. Sobran las mayúsculas de las etiquetas de grupo. A 1440 px, «Por tipo de acción» no enseña las cifras; a 390 px sí. |
| 5 | Color | 3 | Neutros cálidos entonados (`#f7f6f4`, `#55585e`) y colores de estado con significado. Pero «verificó» y «completó» comparten el verde `--status-done-text`, así que un color tiene dos significados. El placeholder `--ink-400 #8a8d93` sobre `#fff` da unos 3,3:1 y no llega a AA; el JSON no lo detectó. |
| 6 | Estados y acabado | 2 | No hay vacío, skeleton ni error en el código; no aparece ni en su sitio ni en una vitrina. `focus-visible`, `hover` y `disabled` están definidos; `:active` solo en la navegación móvil. En escritorio, los controles miden 32 px (`--row-compact`, `data-density="compact"`) y los botones de info 24 px (`size-6`): no llegan a 40. En táctil, `:146` sube los objetivos a 44 px. Las sombras (`0 1px 2px`) están bien. |
| 7 | Responsive | 1 | Se ha medido scroll horizontal a 390 y a 1440 px (`:150`). Por lo demás, la versión estrecha está bien resuelta: los filtros se pliegan en «Filtrar», la lista va antes que la tendencia y hay barra de navegación inferior. |
| 8 | Movimiento | 4 | Casi todo es `transition-colors` a 150 ms con curva de salida, y `prefers-reduced-motion` se respeta (`:138`). No hay `transition: all` ni animación al cargar. El fallo es la barra lateral, que anima `width` en 200 ms (`:155`, `transition-[width]`) en lugar de `transform`. |

**Total: 22/40 · Veredicto: Block** (desborda a los dos anchos y se contradice en las cifras).

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:150` | `h2.text-label { min-width: 560px !important; }` empuja el documento a 576 px (390) y a 1608 px (1440). | Borrar la regla. |
| Alta | Tarjeta «Eventos hoy» (`:155`, `:179`) frente a la sección HOY | La tarjeta dice 2 y la lista enseña 3 eventos de hoy. | Sacar el recuento de la misma fuente que la lista; si no hay dato, mostrar `[DATO REAL: eventos de hoy]`. |
| Alta | «Actividad por día» (`:155-190`) | Las alturas de las barras y el eje 0–8 son inventados, y suman unos 17 en la última semana frente a «6 Esta semana». | Pintar solo los días que tienen eventos en la lista (27, 28 y 29 de noviembre) o marcar el gráfico como `[DATO REAL: serie diaria]`. |
| Media | Placeholder «UC-809, actor…» (`:155` `placeholder:text-ink-400`) | Unos 3,3:1 sobre blanco, por debajo de AA. Además, UC-809 no sale del brief. | Usar `--ink-500` (unos 4,9:1) y un UC del brief (p. ej. «UC-1302, Ana…»). |
| Media | Filtros, «Hoy / 7 días / 30 días» y botones de info en escritorio | 32 px y 24 px de alto, menos de los 40 px de escritorio. | Subir `h-row` a `--row-comfortable` (40 px) en los controles y dar a los botones de info una zona de pulsación de 40 px. |
| Media | Lista de eventos | No hay estado vacío («ningún evento con estos filtros» con «Quitar filtros»), ni skeleton, ni error inline en su sitio. | Añadir los tres en el contenedor de la lista. |
| Baja | «Foto a las 21:35» (`:179`) y pie «Native Backend · Postgres» (`:174`) | La hora no coincide con el brief (21:36) y el pie es una cifra o metadato inventado con punto medio. | Poner 21:36 en las dos vistas y quitar el texto de backend del pie. |
| Baja | Etiquetas `uppercase` (`:155`) y verde compartido en «Por tipo de acción» | La etiqueta «TENDENCIA» sobra encima de un h3; «verificó» y «completó» usan el mismo color; a 1440 no se ven los recuentos. | Quitar la etiqueta «TENDENCIA» y poner las de día en minúsculas; dar a «verificó» un color propio y enseñar las cifras también en la versión ancha. |

## Tres problemas prioritarios

1. **`pantalla.html:150`**: borrar `h2.text-label { min-width: 560px !important; }`, que es lo único que provoca el scroll horizontal a 390 y a 1440 px.
2. **Tarjeta «Eventos hoy» frente a la sección HOY**: sacar el recuento de los mismos eventos que lista la página, porque hoy enseña 2 mientras se ven 3.
3. **Gráfico «Actividad por día»**: quitar las barras y el eje inventados (unos 17 eventos en 7 días frente a «6 Esta semana») y pintar solo lo que la lista respalda, o marcarlo como `[DATO REAL: serie diaria]`.