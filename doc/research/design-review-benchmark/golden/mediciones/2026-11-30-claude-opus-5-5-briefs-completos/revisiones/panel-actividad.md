## Revisión: Actividad del equipo (SpecBox Cloud, Operate)

Mediciones confirmadas: `scrollWidth` es 390 a 390 px y 1440 a 1440 px, así que no hay desbordamiento. El JSON no trae hallazgos. En el código he comprobado tres cosas que ese análisis no detectó: el contraste del placeholder, la transición de `width` y las cifras que solo salen a 390 px.

Dos cosas de las capturas son efecto de capturar la página entera, no defectos:
- A 1440 px, la barra lateral acaba en y≈900. Es `h-screen sticky` (`pantalla.html:154`).
- A 390 px, la barra de navegación inferior es fija y queda pintada a media página, encima de «AYER».

El brief justifica tres cosas que no penalizo:
- los rótulos en mayúsculas (HOY, AYER, 27 DE NOVIEMBRE, TENDENCIA, SUPERADMIN);
- «Acme»;
- «Native Backend · Postgres» y «UC-809, actor…».

La gráfica diaria cuadra con las notas del brief: 2, 1, 3, 4, 2, 1, 2 y 3 eventos, con el eje de 0 a 8.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Es claramente de este producto: UC con enlace, nombre de la UC, «en portal-clientes», «Foto a las 21:36» y nombres de acción en pasado. El problema: a 390 px, «Por tipo de acción» enseña los recuentos 3, 1, 1 y 1 (`pantalla.html:183`, `…tabular-nums text-ink-900">3<`), que el brief no da. Además, el gráfico no dice qué periodo cubre: la gráfica diaria suma 18 eventos y este, 6. |
| 2 | Jerarquía | 4 | Las tres preguntas se contestan en segundos: hoy y semana (3 y 6), quién y en qué UC (cada fila) y qué proyecto (portal-clientes). Lo que falla: el estado de cada evento solo se ve por el color del punto, y ninguno de los botones Hoy, 7 días y 30 días aparece activo, así que no se sabe qué periodo filtra la lista. |
| 3 | Tells | 4 | Hay uno: la fila de cuatro tarjetas idénticas con número grande y etiqueta pequeña, que es la plantilla de métrica héroe (`:154`, `text-metric` ×4). El brief pide los recuentos, pero no ese formato. No hay degradados, bordes laterales, emojis ni `transition: all`. |
| 4 | Tipografía | 4 | IBM Plex Sans y Plex Mono. La mono se usa solo para datos: tiempos, UC y ejes. La escala está definida en tokens (`:138`, de display-xl a data-sm) y hay `tabular-nums` en las métricas. Detalle: «hace 1 h» en mono queda espaciado y suelto delante del nombre. |
| 5 | Color | 3 | Los neutros son cálidos y entonados (`--paper-*`, `--ink-*`), y hay un color por estado: verde hecho, violeta reservada, azul en curso. Pero el gráfico de acciones pinta del mismo verde «verificó» y «completó» (usa `--status-done-text`), y el placeholder `text-ink-400` (#8a8d93 sobre #fff) da 3,3:1, por debajo de AA (`:154`). |
| 6 | Estados y acabado | 3 | Están definidos `focus-visible`, `disabled` y `hover` (`:138`). Faltan cosas: Hoy, 7 días y 30 días no tienen estado seleccionado (sin `aria-pressed`) y no hay vacío, skeleton ni error en el sitio de la lista. El brief no los pide, pero el criterio sí. A 1440 px las barras de acción no tienen escala ni valores, así que no se pueden leer. |
| 7 | Responsive | 4 | No hay scroll horizontal (medido). Los filtros se pliegan en «Filtrar», hay barra inferior y la primera fila aparece en y≈580, por debajo de 700. Las barras de acción pasan a barras finas con etiqueta. Al final de la página quedan unos 250 px vacíos, de y≈1860 a 2111. |
| 8 | Movimiento | 4 | No hay `transition: all`. Las duraciones son de 0,12 a 0,2 s con `--ease-standard`, una curva de desaceleración. `prefers-reduced-motion` anula animaciones y transiciones (`:138`). Pero la barra lateral anima `width` (`:154`, `transition-[width] duration-200`), y los hovers animan color y fondo, no solo `transform` y `opacity`. |

**Total: 30/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | Filas de evento, `pantalla.html:154` y `:175` (`<span class="sr-only">Estado: hecho</span>`) | «Estado: hecho / reservada / en curso» es contenido de la fila según el brief, pero solo lo leen los lectores de pantalla. A la vista, el estado depende del color y el relleno del punto, sin leyenda. | Mostrar el estado como texto o chip con su `--status-*-bg/text` al final de la línea, y quitar `sr-only`. |
| Media | «Por tipo de acción» a 390 px, `:183` | Los recuentos 3, 1, 1 y 1 no salen del brief, y la versión de 1440 px no los tiene. Las dos disposiciones no dicen lo mismo. | Quitar los recuentos o marcarlos como `[DATO REAL: recuento por acción y periodo]`, igual en los dos anchos. |
| Media | «Por tipo de acción», `:162` y `:183` (`background: var(--status-done-text)`) | En un gráfico por acción, «verificó» y «completó» comparten el verde del estado «hecho». Un mismo color tiene dos significados. | Dar a cada acción su propio color, o pintar las barras en un neutro y dejar los colores para los estados. |
| Media | Campo Buscar, `:154` (`placeholder:text-ink-400`) | El placeholder «UC-809, actor…» tiene un contraste de 3,3:1 y no llega a AA. | Usar `placeholder:text-ink-500` (#6b6e74, unos 5,1:1). |
| Baja | Hoy / 7 días / 30 días, `:154` y `:175` | Ningún botón aparece activo y no llevan `aria-pressed`. No se sabe qué periodo filtra la lista ni las tarjetas. | Marcar el periodo activo con fondo `paper-200`, `ink-900` y `aria-pressed="true"`. |
| Baja | «Por tipo de acción» a 1440 px, `:162` | Las barras no tienen escala ni valores ni dicen a qué periodo se refieren. | Añadir un subtítulo con el periodo del filtro y, si el brief da las cifras, el valor de cada barra. Si no, marcarlo como pendiente. |
| Baja | Barra lateral, `:154` (`transition-[width] duration-200`) | Anima una propiedad de layout. | Animar `transform` en el panel, o colapsar sin transición. |
| Baja | Fila de métricas, `:154` y `:175` | Cuatro tarjetas idénticas de número y etiqueta: el tell de la plantilla de métrica héroe. A 390 px ocupan unos 200 px antes de la lista. | Juntar los cuatro recuentos en una sola franja compacta con separadores. |

## Tres problemas prioritarios

1. **Estado visible en cada evento** (`pantalla.html:154` y `:175`): sacar «Estado: …» del `sr-only` y mostrarlo como chip de estado en la fila, para que no dependa solo del color del punto.
2. **«Por tipo de acción» coherente y sin cifras inventadas** (`:162` y `:183`): quitar los recuentos 3, 1, 1 y 1 o marcarlos como `[DATO REAL]`, igual en los dos anchos, dar un color distinto a verificó y a completó, y decir qué periodo cubre.
3. **Contraste del placeholder y periodo activo** (`:154`): pasar el placeholder a `ink-500` para llegar a AA y marcar con `aria-pressed` y relleno cuál de Hoy, 7 días o 30 días está aplicado.