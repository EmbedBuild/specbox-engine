No he editado ningún fichero. El JSON no trae hallazgos (`"hallazgos": []`) y no hay desbordamiento a ningún ancho. Los defectos de abajo salen de la captura y del código: la línea 161 del HTML es el marcado de escritorio y la 166 el de móvil.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | Es claramente SpecBox: IDs US/UC, «verificó/reservó», datos de Ana, Tina y Leo. «Acme» y «Equipo (2)» salen del brief y no se penalizan. Pero hay cifras y elementos que no salen del brief: los recuentos de filtro **5 · 1 · 1 · 1 · 2** (aria-label «Revisión · 1 UC», l.161/166), «**6 eventos**» (l.166, `project-activity-count`, que el JSON recoge como `"6"`), el pie «Native Backend · Postgres», la descripción «El portal donde cada cliente…», el slug `Acme/portal-clientes`, el placeholder «US-01, UC-134» con IDs que no existen y «Board» como opción de orden. |
| 2 | Jerarquía | 3 | La pregunta 1 se contesta al momento: 64 % con US/UC/AC. La 3 también: tarjeta Sesión y actividad. La 2 falla a 1440: las filas del árbol no llevan el estado (los chips «hecho/en curso/backlog» solo existen en el marcado móvil, l.166) y hay que filtrar para saberlo. Además, el título «ACTIVIDAD RECIENTE» (`text-display-lg uppercase`, l.161) compite con el H1. |
| 3 | Tells | 3 | Aparecen dos. (1) Etiquetas en mayúsculas: «SESIÓN», «ORDEN» y «ACTIVIDAD RECIENTE» (`uppercase`, l.161/166). (2) Metadatos con punto medio: «…incidencias. · Acme/portal-clientes» y «Native Backend · Postgres» (l.161). La métrica héroe del 64 % queda justificada porque el brief pide el avance con sus recuentos. |
| 4 | Tipografía | 3 | IBM Plex Sans + Mono es una elección deliberada. La mono se reserva para IDs, tiempos y recuentos, y hay `tabular-nums`. Pero la escala se rompe con un H2 al tamaño display, y las mayúsculas sobran en tres títulos. |
| 5 | Color | 4 | Neutros cálidos entonados (`--paper-000 #f7f6f4`, `--ink-*`) y una paleta de estado con un color por significado: progreso azul, revisión ámbar, hecho verde, reservado violeta. Los puntos de la actividad la respetan. Contraste AA: placeholder `--ink-500 #6b6e74` ≈ 5:1 sobre blanco. El reproche: «hecho» sale en negro (acento) en el árbol y la barra, y en verde en la actividad. |
| 6 | Estados y acabado | 3 | `focus-visible` y `hover` están definidos, pero `:active` casi no existe (una sola regla `active:` en todo el fichero). El vacío de sesión «Ninguna sesión trabajando ahora» no dice cómo arrancar una. En el código no hay skeleton ni error inline. Los controles segmentados («Todos…Hecho», «Actividad/Recientes/Board») miden unos 26 px de alto a 1440, por debajo de 40. |
| 7 | Responsive | 4 | `scrollWidth` 390 = viewport. La lista va antes que la actividad, que pasa a plegable, y hay barra inferior. Los 15 elementos que sobresalen (`right` hasta 650) son la tira de filtros, recortada por `overflow-x-auto` (l.166). Está contenida, pero corta «En…» sin indicar que hay más, y «Orden» desaparece en móvil. |
| 8 | Movimiento | 3 | Respeta `prefers-reduced-motion`, también en el bucle `sb-pulse`, no hay `transition: all` y usa ease-out. En contra: las transiciones animan `color/background` y la barra lateral anima `width` (`transition-[width] duration-200`, l.161), y `sb-state-flash` dura 1,5 s sobre `background-color` (l.145). |

**Total: 26/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Árbol a 1440 (l.161, filas US-12/13/14) | Las filas no enseñan el estado, así que no se ve qué está en curso, en revisión o en cola. En móvil sí lo enseñan (l.166). | Pintar en escritorio el mismo chip de estado que en móvil, con los colores `--status-*`. |
| Alta | Filtros (l.161/166) y «6 eventos» (l.166) | Los recuentos 5/1/1/1/2 y «6 eventos» no están en el brief. Además, los filtros cuentan UC sobre un árbol de US y no lo dicen. | Quitar los recuentos o marcarlos `[DATO REAL: recuento por estado]`, y quitar «6 eventos». |
| Media | Título «Actividad reciente» a 1440 (l.161) | `text-display-lg uppercase` lo pone al nivel del H1 y es un tell de mayúsculas. | Usar el estilo de título de sección (`text-label` o `text-title`) sin `uppercase`, igual que «Sesión». |
| Media | Cabecera y pie (l.161) | La descripción, `Acme/portal-clientes` y «Native Backend · Postgres» no salen del brief, y usan punto medio. | Quitar el pie técnico y el slug, o marcarlos `[DATO REAL: …]`. Quitar los separadores `·`. |
| Media | Segmentados de filtros y orden a 1440 | Unos 26 px de alto, por debajo de los 40 px de escritorio. | Subir a `h-10` (o `py-2.5`) sin cambiar el diseño. |
| Baja | Placeholder de búsqueda (l.161) | «US-01, UC-134» son IDs que no existen. | Usar IDs reales («US-12, UC-1302, título…»). |
| Baja | Tarjeta Sesión (l.161/166) | El vacío no enseña qué hacer. | Añadir una línea con la acción o el comando para arrancar una sesión, sacado del PRD o marcado `[DATO REAL]`. |
| Baja | Movimiento (l.145, l.161) | La barra lateral anima `width`, y `sb-state-flash` dura 1,5 s sobre `background-color`. | Pasar la barra a `transform` y bajar el flash a ≤300 ms con `opacity`. |

## Tres problemas prioritarios

1. **Árbol de escritorio (l.161):** añadir a cada fila US el chip de estado que ya existe en móvil, para que a 1440 se lea al momento qué está en curso, en revisión o en cola.
2. **Filtros y actividad (l.161/166):** quitar los recuentos 5/1/1/1/2 y «6 eventos», o marcarlos `[DATO REAL]`, porque son cifras sin fuente en el brief.
3. **Título «Actividad reciente» a 1440 (l.161):** pasarlo de `text-display-lg uppercase` al estilo de título de sección, para que no compita con el H1 y desaparezca el tell de mayúsculas.