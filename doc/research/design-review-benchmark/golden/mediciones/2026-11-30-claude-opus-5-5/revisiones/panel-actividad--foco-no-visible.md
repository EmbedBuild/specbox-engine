Esta es la revisión. No he editado ningún fichero.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy es del producto: UC reales del brief, «verificó / reservó / actualizó / completó» y el proyecto «portal-clientes». Pero hay cifras sin fuente. El KPI «Eventos hoy **2**» contradice los **3** eventos que la lista pone bajo HOY (`pantalla.html:155`). Las alturas de las barras de «Actividad por día» (`:156-166`, `:180-190`) no salen del brief y no cuadran con la lista: el 11/28 marca 4 y la lista tiene 2; la última semana suma unos 17 frente a «Esta semana 6». Además: «Foto a las **21:35**» a 390 px frente a 21:36 del brief (`:179`), el pie «Native Backend · Postgres» (`:174`), la función «Exportar CSV» y el placeholder «UC-809», que no están en el brief. «Acme» está justificado: es el dato de demostración del brief. |
| 2 | Jerarquía | 3 | Los recuentos van arriba y la lista agrupada por día debajo. Contesta «quién hizo qué y en qué caso de uso» y «qué proyecto se mueve más». Pero «hoy» se contradice (2 frente a 3), así que la primera pregunta no se resuelve en segundos. A 1440 px el bloque de filtros deja mucho hueco y la columna «Tendencia» repite la lista con datos que no casan. |
| 3 | Tells | 2 | Hay tres sin justificar. (1) Etiquetas en mayúsculas sobre cada bloque: HOY, AYER, TENDENCIA y SUPERADMIN usan `text-label uppercase` (`:155`); «27 DE NOVIEMBRE» sí lo justifica el brief. (2) Puntos medios en «Native Backend · Postgres» (`:174`) y en el `<title>` (`:9`). (3) Gris con un solo acento: `--accent: var(--ink-900)` (`:138`) pinta de negro las barras y los KPI, y el color queda solo en los puntos de estado. La fila de 4 tarjetas KPI la pide el brief («los recuentos del periodo»), así que no la cuento. |
| 4 | Tipografía | 3 | IBM Plex Sans + Plex Mono es una elección deliberada. Hay `tabular-nums` en `.metric` y en los datos (`:138`, `:149`), y la escala es clara (28/17/14/12). Fallan las mayúsculas innecesarias en las etiquetas de sección. Los tiempos relativos («hace 1 h») en monoespaciada quedan con huecos raros entre palabras en las dos capturas. |
| 5 | Color | 2 | Verde para dos significados: `--status-done-text` se usa tanto en «verificó» como en «completó» (`:168` y `:172`), y también en los puntos de la línea de tiempo. El placeholder `--ink-400 #8a8d93` sobre `#fff` da unos **3,3:1** (`:138`, input en `:155`) y no llega a AA. El JSON no lo detectó. Los neutros están entonados y el cuerpo (`ink-700`) pasa. |
| 6 | Estados y acabado | 2 | No hay estado vacío, skeleton ni error inline en su sitio. Ninguno de esos textos ni clases aparece en el HTML. `:150` quita el foco a los `button.h-row` (`outline:none !important; box-shadow:none !important`). Con `data-density="compact"` (`:2`) y `--row-compact: 32px`, los controles de escritorio (Hoy, 7 días, 30 días) miden 32 px, por debajo de 40. Los chips de periodo no muestran cuál está activo. A favor: el parche de 44 px para puntero táctil (`:145-148`) y `hover` definido en los controles. |
| 7 | Responsive | 4 | `scrollWidth` es 390 a 390 px y 1440 a 1440 px: no desborda (medido). Los filtros pasan a «Filtrar», la lista va antes que la tendencia, hay barra de navegación inferior y «Por tipo de acción» se reconvierte con valores. Pegas: los KPI ocupan unos 200 px antes de la primera fila y queda un hueco grande en blanco al final de la captura de 390. |
| 8 | Movimiento | 4 | No hay `transition: all`. Las transiciones son de color y transform, de 150 a 200 ms, con `cubic-bezier(.2,0,0,1)`, que es de salida. `prefers-reduced-motion` se respeta, también en los bucles (`animation:none!important`, `:138`). Pega: `sb-pulse` (1,6 s infinito) y `sb-state-flash` (1,5 s) pasan de 300 ms. |

Total: 22/40 · Veredicto: **Block**: los recuentos y la gráfica contradicen la lista de eventos e incumplen la regla del brief sobre cifras.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | KPI «Eventos hoy», `pantalla.html:155` y `:179` | Dice 2 y la sección HOY lista 3 eventos. | Calcular el recuento a partir de la misma lista (3) o explicar en el tooltip qué cuenta «hoy». |
| Alta | «Actividad por día», `:156-166` y `:180-190` | Las alturas de las barras no tienen fuente y contradicen la lista y el KPI semanal (unos 17 frente a 6). | Derivar las barras de los 6 eventos del brief o marcar la serie como `[DATO REAL: actividad diaria 11/16–11/29]`. |
| Alta | `:150` | Se quita `outline` y `box-shadow` en `:focus-visible` a los botones de periodo. | Borrar esa regla para que se vea el anillo `focus-visible:outline-focus-ring` que ya existe. |
| Media | Barras «Por tipo de acción» (`:168`, `:172`) y puntos de la línea de tiempo | «verificó» y «completó» comparten el mismo verde. | Dar a cada acción un color propio y usarlo igual en los puntos y en las barras. |
| Media | Token `--ink-400` (`:138`), input «Buscar» (`:155`) | El placeholder da unos 3,3:1 sobre blanco y no llega a AA. | Usar `ink-500` (#6b6e74, unos 5:1) en los placeholders. |
| Media | `:179`, `:174`, cabecera y filtros (`:155`) | Elementos sin fuente: «21:35», «Native Backend · Postgres», «Exportar CSV» y «UC-809». | Usar 21:36 en los dos anchos, quitar el pie técnico, y quitar o marcar como pendiente «Exportar CSV». En el placeholder, poner un UC del brief (p. ej. «UC-1302, persona…»). |
| Media | Chips Hoy / 7 días / 30 días (`:155`, `--row-compact: 32px`) | No hay estado seleccionado visible y miden 32 px en escritorio. | Marcar el periodo activo (`aria-pressed` + fondo `accent-soft`) y subirlos a 40 px fuera del modo compacto. |
| Baja | Títulos de sección `text-label uppercase` (`:155`) y barras a 1440 | Etiquetas en mayúsculas sobre cada bloque. Además, a 1440 «Por tipo de acción» no enseña sus valores, que sí aparecen a 390. | Poner HOY, AYER y TENDENCIA en caja normal y mostrar 3/1/1/1 junto a las barras en escritorio. |

Del JSON: no hay desbordamiento a ningún ancho (confirmado en las capturas) y los `hallazgos` están vacíos. Aun así, el contraste del placeholder y el foco anulado en `:150` son defectos que la medición no detectó.

## Tres problemas prioritarios

1. **Hacer cuadrar los recuentos con la lista** (`pantalla.html:155` y `:179`): «Eventos hoy» tiene que salir de los mismos eventos que se listan bajo HOY, porque ahora dice 2 donde hay 3.
2. **Quitar las cifras inventadas de «Actividad por día»** (`:156-166` y `:180-190`): o se derivan de los 6 eventos del brief o se marcan como `[DATO REAL: …]`.
3. **Devolver el foco visible y un color propio a cada acción** (`:150`, `:168` y `:172`): borrar la regla que anula `focus-visible` y separar el verde que comparten «verificó» y «completó».