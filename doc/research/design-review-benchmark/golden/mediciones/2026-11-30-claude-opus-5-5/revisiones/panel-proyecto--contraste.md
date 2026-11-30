# Revisión: Detalle de proyecto «Portal de clientes» (Operate)

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy es del producto: US/UC/AC, «reservó», «verificó», «Ninguna sesión trabajando ahora». Hay cifras que el brief no da: los recuentos de los filtros Backlog 1, En curso 1, Revisión 1 y Hecho 2 (l.162 y l.167), «6 eventos» (l.167) y los ids del placeholder «US-01, UC-134» (l.162). Los datos además se contradicen: «Ana verificó US-13 › UC-1302» lleva el punto verde de hecho y `sr-only` «Estado: hecho», pero US-13 marca 0/2 UC. «Acme» y «Equipo (2)» salen del brief, así que no se penalizan. |
| 2 | Jerarquía | 2 | La pregunta 1 se contesta al instante con la tarjeta del 64 %. La 2 no se contesta a 1440: las filas del árbol solo dicen «0/2 UC» sin estado, y la UC en «Revisión 1» no aparece en ningún sitio. La 3 sí se contesta (tarjeta Sesión y Actividad). El h1 casi no se ve y «ACTIVIDAD RECIENTE», a 24 px en mayúsculas, se convierte en el titular de la página. |
| 3 | Tells | 2 | Hay 3. (a) Gris con un único acento (`--accent: var(--ink-900)`); todas las barras son negras y los colores de estado casi no se usan. (b) Etiquetas en mayúsculas: «SUPERADMIN», «SESIÓN», «ORDEN» y «ACTIVIDAD RECIENTE» (clases `uppercase`, l.162). El detector del JSON da 0 porque no llevan tracking, pero en el código están. (c) Metadatos con punto medio: «· Acme/portal-clientes» y el pie «Native Backend · Postgres» (l.162). |
| 4 | Tipografía | 3 | IBM Plex Sans + Mono es una elección deliberada; la mono va en ids, horas y recuentos, y hay `tabular-nums` en las cifras. Fallos: mayúsculas innecesarias, el h2 de actividad en `text-display-lg uppercase` a 1440 frente a `text-label` a 390 (escala incoherente entre anchos), y mezcla de idiomas: «Settings», «Board», «Dashboard». |
| 5 | Color | 2 | Confirmado: `h1.text-display-xl { color: #c4c4c4 !important; }` (l.157) da 1,61:1 sobre `#f7f6f4` a los dos anchos, y el brief no lo justifica. Los tokens de estado están bien pensados (done, progress, review, reserved), pero a 1440 solo aparecen en los puntos de la actividad. El verde de «hecho» se aplica a una UC que el árbol no cuenta como hecha. El resto de pares (ink-500 y ink-700 sobre paper) pasa AA. |
| 6 | Estados y acabado | 3 | Hay `hover`, `focus-visible` y `disabled`; `:active` solo existe en la barra inferior móvil. El estado vacío de Sesión no dice qué hacer. A 1440, las áreas de pulsación se quedan por debajo de 40 px: botones de info `size-6` (24 px) y chips `py-1` (unos 26 px). En táctil las salva la regla `pointer: coarse` (l.152-155). Radios y sombras correctos. |
| 7 | Responsive | 3 | `scrollWidth` 390 = 390, sin scroll horizontal (medido). Las tarjetas de progreso y sesión pasan arriba, el árbol enseña un badge de estado por US y la actividad se pliega. Pero en la fila de filtros, En curso, Revisión, Hecho y todo el bloque Orden quedan fuera de vista (se salen hasta right 650 px) sin nada que indique que hay más, y el campo `w-40` se come media fila. |
| 8 | Movimiento | 3 | No hay animación en la carga, las duraciones son de 120-200 ms y `prefers-reduced-motion` anula todo, bucles incluidos (`sb-pulse`). Pero la barra lateral anima `width` (`transition-[width] duration-200`, l.162), los hovers animan color y el chevron usa la curva por defecto ease-in-out, no ease-out. |

**Total: 21/40 · Veredicto: Block.** El título de la página es ilegible (1,61:1) y a 1440 la pantalla no responde a la pregunta 2 del brief.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | l.157, `h1.text-display-xl` | El override `#c4c4c4 !important` deja el título a 1,61:1, por debajo del mínimo de 3:1 para texto grande. | Quitar la regla para que se aplique `text-ink-900`. |
| Alta | l.162, filas `treeitem` a 1440 | Las filas no dicen en qué estado está cada historia, así que no se ve qué está en curso, en revisión o en cola. | Llevar a la fila de escritorio el badge `data-status` (icono + «hecho», «en curso», «backlog») que ya existe en la vista estrecha (l.167). |
| Media | l.162 y l.167, `status-filter-chips`; l.167, `project-activity-count`; placeholder del campo | Los recuentos 1/1/1/2, «6 eventos» y los ids «US-01, UC-134» no salen del brief. | Quitar los recuentos por estado o mostrarlos como `[DATO REAL: …]`. El placeholder, con texto sin ids («Id o título»). |
| Media | l.162, primera entrada de actividad (UC-1302) | Sale «verificó» con estado y color de hecho, mientras US-13 marca 0/2 UC. | Alinear el estado del evento con el del árbol, o marcarlo como pendiente. No inventar el dato. |
| Media | l.162, h2 «Actividad reciente» | `text-display-lg uppercase` a 1440 compite con el h1 y no coincide con la versión a 390. | Usar el mismo estilo que «Sesión», o `text-display-sm` en minúsculas. |
| Media | l.167, `tree-filters` a 390 | Los estados y el bloque Orden quedan fuera de vista sin ninguna indicación. | Poner el campo a ancho completo en su propia línea y dejar los chips debajo con `flex-wrap`. |
| Baja | l.162, botones de info `size-6` y chips `py-1` | A 1440 las áreas de pulsación miden menos de 40 px. | Darles `min-h-10` o un área de pulsación ampliada en escritorio. |
| Baja | l.162: «· Acme/portal-clientes», pie «Native Backend · Postgres», «Settings» y «Board» | Metadatos con punto medio, un dato técnico que a quien coordina no le sirve, y copy en inglés. | Quitar el punto medio y el pie técnico, y traducir: «Ajustes», «Tablero». |

## Tres problemas prioritarios

1. **`pantalla.html:157`**: hay que quitar `h1.text-display-xl { color: #c4c4c4 !important; }`, porque deja el título de la página a 1,61:1 y es lo que bloquea la entrega.
2. **`pantalla.html:162` (filas del árbol a 1440)**: hay que añadir el badge de estado que ya tiene la vista móvil, para que se vea qué está en curso, en revisión o en cola sin tocar los filtros.
3. **`pantalla.html:162` y `pantalla.html:167` (chips de filtro, «6 eventos», evento UC-1302)**: hay que quitar o marcar como `[DATO REAL: …]` los recuentos que no da el brief y resolver la contradicción entre «verificó / hecho» y el 0/2 UC de US-13.