**Revisión: «Participantes de la prueba»**

La pantalla está bien construida, pero responde a otra prueba. Pone Jerez, Ronda 6, del 9 al 11 de octubre y 24 inscritos. El brief pide Navarra I en Los Arcos, 8 y 9 de mayo y 129 participantes. Ninguno de los 8 participantes del brief aparece y casi todas las cifras están inventadas.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 0 | **Evento:** prueba, circuito y fechas no son los del brief (l.317, l.350, l.826). **Cifras:** el total es 24 y no 129 (l.405, l.409); no aparece el 104/129 (81 %). **Participantes:** son 24 inventados (Álvaro Romero, Iker Etxeberria…) y no los 8 del brief. **Categorías:** salen 3 en lugar de las 9; Supersport 300 es la única que coincide. **Verificaciones:** hay tres, Adm., Téc. y Transp. (l.442-444), en lugar de las dos del brief, moto y equipo. **Funciones sin fuente:** KPI de transpondedores, «Agenda de hoy», «Avisar al equipo», «Exportar lista», sonómetro y horarios de Libres. |
| 2 | Jerarquía | 2 | La estructura para trabajar está bien: aviso de plazo, lista agrupada y panel «Requieren atención» a la derecha. Aun así, no responde a las preguntas del brief. **P1:** no hay columna de box ni estado de moto y equipo. **P2:** las incidencias son inventadas, sin licencia provisional ni QR FIM, y faltan las filas del Excel. **P3:** solo hay 3 categorías y ningún desglose de verificados frente a pendientes del brief. |
| 3 | Tells | 2 | Aparecen tres sin justificar en el brief: **(a)** borde lateral de 4 px en `.deadline` (l.109, confirmado en la captura). **(b)** Plantilla de métrica héroe: tarjeta oscura con número grande, «/24», barra y pie (l.375-398). **(c)** Metadatos encadenados con puntos medios (l.385, l.436, l.759: «Administrativa · detectada a las 09:02 · rueda a las 15:10»). El pulso respeta `reduced-motion` (l.72) y no cuenta. |
| 4 | Tipografía | 4 | Archivo con ancho variable (75 % en cifras y 87,5 % en títulos) es una elección pensada para dorsales. Tiene `tabular-nums` en dorsales, KPI y agenda (l.126, l.174, l.219) y no usa mayúsculas. Fallo: no hay `tabular-nums` en las horas de `.detail` y `.inc__meta` (l.191, l.215). |
| 5 | Color | 4 | Tinta y neutros cálidos (l.27-34), con un color por estado: ok, aviso, error y sin presentar. Contraste AA en cuerpo, secundario (#5B6170) y placeholder (#6B7080, l.156). Fallo: el rojo de marca (#C4161C), usado en la pestaña activa y en el badge de la campana, se confunde con el rojo de error (#B42318). |
| 6 | Estados y acabado | 1 | **Estados:** el vacío existe pero está `hidden` (l.736). No hay skeleton ni error inline en ningún sitio. **Controles:** no hay `:active` en todo el CSS; el JSON solo lo marca en `a.skip`, pero falta en todos. El único `disabled` (l.107) se pinta como éxito. **Áreas de pulsación a 390 px:** chips de 32 px, segmentado de 35, `rowbtn` de 36 y buscador de 40, todo confirmado en el CSS. |
| 7 | Responsive | 3 | No hay scroll horizontal: `scrollWidth` es 390. El `thead` que sobresale hasta 404 px está oculto y recortado (l.240), así que no es un defecto. La tabla se convierte en tarjetas con sentido (l.244). Fallos: el aviso de plazo y 4 KPI ocupan unos 750 px antes de la lista, y los toques no llegan a 44 px. |
| 8 | Movimiento | 3 | No hay `transition: all` ni animaciones al cargar. El pulso de `.live__dot` es un bucle infinito de 2,4 s que anima `box-shadow`, no `transform` ni `opacity` (l.70-71). Sí respeta `reduced-motion`. |

**Total: 19/40 · Veredicto: Block.** Incumple el brief en el evento, los datos y las secciones obligatorias.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Cabecera, l.317, l.350, l.826 y l.743 | Prueba, circuito y fechas equivocados. | Poner «ESBK 2026 · Navarra I · Circuito de Navarra, Los Arcos · 8 y 9 de mayo» y «viernes 8 de mayo de 2026, 09:40». |
| Alta | Tabla, l.435-735 | Hay 24 participantes inventados y faltan los 8 del brief. Los datos son de otro modelo: Adm./Téc./Transp., sin box ni país del brief. | Sustituir las filas por las 8 del brief. Columnas: dorsal, piloto, categoría, moto, equipo, box, licencia, moto verificada y equipo verificado, con la fecha o «pendiente». |
| Alta | Resumen, l.373-398 | Los KPI de 24 están inventados y falta el estado por categoría: 129, 104 verificados (81 %) y las 9 categorías. | Cambiar los 4 KPI por una tabla compacta con las 9 filas del brief (participantes y pendientes) y el total 104/129. |
| Alta | Ausente | No está el panel de detalle: país, verificaciones con fecha y hora, cascos (pegatina y QR FIM), avisos, «Editar participante» y «Asignar box». | Añadir el panel del participante seleccionado en la columna lateral, en lugar de «Agenda de hoy». |
| Alta | Ausente; cabecera en l.352-355 | Faltan las filas del Excel que no entraron (3 de 132) y las acciones «Importar Excel RFME» e «Imprimir PDF». «Exportar lista» no sale del brief. | Añadir el bloque de las 3 filas con su motivo y poner las tres acciones del brief en la cabecera. |
| Alta | Lista, l.736 | No se ve ningún estado: el vacío está oculto y no hay skeleton ni error de importación. | Mostrar las tres variantes en su sitio real: vacío en la lista, skeleton de filas y error inline junto a «Importar Excel RFME» con «Reintentar». |
| Media | `.chip`, `.seg button`, `.rowbtn` y `.search input` (l.148, l.155, l.158, l.193) | Áreas de 32 a 40 px en móvil y ningún `:active` en todo el CSS. | Subirlas a 44 px dentro de `@media (max-width:719px)` y definir `:active` en `.btn`, `.chip`, `.seg button` y `.rowbtn`. |
| Media | `.deadline` (l.109), KPI héroe (l.375) y metadatos (l.759) | Tres tells: borde lateral de 4 px, plantilla de métrica héroe y puntos medios encadenados. | Dejar el borde en 1 px como el resto, quitar la variante `kpi--hero` y separar los metadatos en etiquetas o columnas. |

## Tres problemas prioritarios

1. **Datos y evento (tabla l.435-735, cabecera l.317 y l.350):** sustituir la prueba de Jerez y sus 24 inscritos por Navarra I, con los 8 participantes del brief y las columnas moto/equipo verificados y box.
2. **Resumen por categoría (l.373-398):** cambiar los 4 KPI inventados por el desglose del brief, 104/129 verificados (81 %) en las 9 categorías, con sus participantes y pendientes.
3. **Secciones que faltan (columna lateral l.746-836 y cabecera l.352):** sustituir «Agenda de hoy» por el panel de detalle del participante y el bloque de las 3 filas del Excel, y poner «Importar Excel RFME» e «Imprimir PDF» en la cabecera.