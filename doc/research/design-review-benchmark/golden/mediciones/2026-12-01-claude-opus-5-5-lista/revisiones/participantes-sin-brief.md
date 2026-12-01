## Lista de comprobación

Antes de la tabla, el hallazgo de fondo: esta pantalla está construida para otra prueba. Pone «ESBK 2026 · Ronda 6 · Jerez», del 9 al 11 de octubre de 2026, con 24 participantes y tres categorías. No aparece ninguno de los 8 participantes del brief, ni las cifras 129/104/81 %, ni las filas del Excel. Casi todos los puntos del brief fallan por eso, no por detalles de acabado.

Las coordenadas están en píxeles de la captura original (1440×2836 y 390×7812).

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | no cumple | 1440 | `#tabla` | La tabla marca Adm./Téc./Transp. en lugar de las verificaciones de moto y de equipo, y no tiene columna de box: no se sabe en qué box está quien falta. |
| C-02 | no cumple | 1440 | 1089,500,319,1392 | «Requieren atención» lista incidencias inventadas (seguro, sonómetro, transpondedor) y le faltan los avisos del brief: licencia provisional o FFM, moto sin pegatina, casco sin QR FIM y las filas del Excel que no entraron. |
| C-03 | no cumple | 1440 | 33,695,1034,42 | Solo hay 3 categorías de las 9, y cada grupo dice «inscritos» y «listos», no «pendientes». |
| C-04 | no cumple | 1440 | 33,340,1375,140 | El resumen dice 11/19/15/19 de 24; no aparecen ni 129, ni 104, ni 81 %, ni el desglose de la tabla del brief. |
| C-05 | no cumple | 1440 | 33,130,1375,95 | La cabecera dice Jerez y octubre en vez de Navarra I, Los Arcos, 8 y 9 de mayo, y le faltan «Importar Excel RFME» e «Imprimir PDF». |
| C-06 | no cumple | 1440 | 53,556,444,40 | Se puede buscar, filtrar por categoría y filtrar por pendiente, pero «Dorsal» es una cabecera de texto, sin control para ordenar. |
| C-07 | no cumple | 1440 | `#tabla` | No aparece ninguna de las 8 filas de ejemplo (Valdemoro, Lavín, Ferrandis…), y las filas no tienen box. |
| C-08 | no cumple | 1440 | `#tabla` | No hay panel de detalle: cada fila acaba en un chevron, y no hay cascos, ni «Editar participante», ni «Asignar box». |
| C-09 | no cumple | 1440 | 33,2740,1034,40 | Faltan las 3 filas de 132 con su motivo, y el pie solo habla de sincronización. |
| C-10 | no cumple | 1440 | `#vacio` | El estado vacío existe en el código pero está oculto (`hidden`, línea 736), y no hay esqueleto de carga ni error inline. |
| C-11 | cumple | 1440 | `#lista` | Nada trata la inscripción ni el pago como tarea de PaddockManager; «inscritos» solo da nombre a la lista. |
| C-12 | cumple | 1440 | 33,500,1375,2280 | La tabla y el panel de incidencias ocupan la página, sin piezas de landing. |
| C-13 | cumple | 1440 | 33,2740,1034,40 | Modo claro, `lang="es"`, horas de 24 h y fechas en español («viernes, 9 de octubre de 2026», «9/10/2026»). |
| F-01 | cumple | 390 | `#tabla` | La medición da scrollWidth 390/1440; el `thead` que sobresale a 390 está recortado y oculto (línea 240). |
| F-02 | cumple | 1440 | 0,0,1440,2836 | La medición no encuentra texto con degradado, y la captura lo confirma. |
| F-03 | no cumple | 1440 | `.deadline` | `.deadline` lleva `border-left:4px solid var(--ink)` (línea 109), y el brief no lo pide. |
| F-04 | cumple | 1440 | 33,130,1375,95 | No hay rótulos en mayúsculas espaciadas sobre los títulos. |
| F-05 | cumple | 1440 | 0,0,1440,2836 | La medición no encuentra `transition: all`. |
| F-06 | cumple | 1440 | `#tabla` | Los iconos son símbolos SVG (líneas 293–303), no emojis. |
| F-07 | cumple | 1440 | 33,500,1375,2280 | La medición no encuentra pares por debajo de AA. |
| F-08 | no cumple | 390 | `.rowbtn` | La medición da 40 hallazgos a 390: `.rowbtn` de 36×36, `.chip` de 32 px de alto, botones de categoría de 35 px y `#buscar` de 40 px. |
| F-09 | cumple | 1440 | 33,340,1375,140 | Hay `tabular-nums` en KPI, dorsales, contadores y agenda, y la medición no encuentra fallos. |
| F-10 | no cumple | 1440 | `.skip` | El enlace `.skip` no tiene estilo `:active` (línea 307), según la medición. |
| F-11 | cumple | 1440 | `.live__dot` | El bucle `pulse` se anula con `prefers-reduced-motion` (línea 72). |
| F-15 | no cumple | 1440 | 0,0,1440,2836 | Prueba, circuito, fechas, 24 participantes, pilotos, transpondedores, agenda y usuaria «Lucía Serrano» no salen del brief. |
| F-16 | cumple | 1440 | `.topbar` | `:focus-visible` dibuja un contorno de 3 px con desplazamiento (líneas 54–55). |
| F-17 | no cumple | 1440 | 539,1018,198,28 | Cuando una verificación lleva chip de alerta (filas 27, 52, 14, 61, 17), «Téc.» y «Transp.» se desplazan y pierden la columna. |
| F-18 | cumple | 390 | 0,1780,390,5000 | No hay texto cortado: a 390 las categorías se abrevian (SSP300) y el nombre completo queda en texto accesible. |
| F-19 | cumple | 1440 | 33,130,1375,400 | La escala se distingue bien: título de página, título de sección, nombre en negrita y metadato pequeño. |
| F-20 | cumple | 1440 | `#tabla` | Verde es listo, ámbar pendiente, rojo incidencia y gris sin presentar, igual en chips, iconos y panel. |

## Observaciones
- A 390 px, «Requieren atención» queda debajo de las 24 filas, hacia y≈6800. En el móvil del paddock, la segunda pregunta exige recorrer toda la lista.
- A 390 px, la primera fila empieza hacia y≈1780, después del aviso de cierre y cuatro tarjetas KPI. Es más resumen del que pide una pantalla Operate en móvil.
- Las tarjetas KPI (cifra grande, «/24», barra y texto de apoyo, la primera en oscuro) siguen la plantilla de métrica héroe de defaults.md.
- El rojo de la marca (`--accent #C4161C`), el del distintivo de notificaciones y el de incidencia (`--err #B42318`) casi no se distinguen.
- Hay metadatos encadenados con puntos medios fuera del texto del brief («detectada a las 09:02 · rueda a las 15:10», «9 inscritos · 4 listos · Libres 1…»).
- El botón «Exportar lista» sustituye a «Imprimir PDF», y a 390 se queda en icono de 40×40.

## Tres problemas prioritarios
1. **F-15**, zona 0,0,1440,2836 a 1440: la pantalla usa otra prueba y otros datos. Hay que poner los del brief: Navarra I, 8 y 9 de mayo, 129 participantes, los 8 de ejemplo y las 9 categorías. Con eso se arreglan también C-04, C-05 y C-07.
2. **C-08**, zona `#tabla` a 1440: falta el panel de detalle del participante seleccionado, con verificaciones de moto y equipo con fecha y hora, cascos (pegatina y QR FIM), avisos, «Editar participante» y «Asignar box».
3. **C-01**, zona `#tabla` a 1440: las columnas de verificación tienen que ser moto y equipo, y hace falta una columna de box para saber quién falta y dónde está.