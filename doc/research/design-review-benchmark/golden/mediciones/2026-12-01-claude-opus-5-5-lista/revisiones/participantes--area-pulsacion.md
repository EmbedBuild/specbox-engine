## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 32,630,1016,705 | Las dos columnas de verificación marcan «Pendiente» con una pastilla naranja junto a la columna Box en cada fila; a 390 la tarjeta conserva Box, Moto verificada y Equipo verificado. |
| C-02 | cumple | 1440 | 32,572,1016,760 | El chip «Para oficina 8» filtra y la columna Avisos marca en morado lo que hay que resolver en oficina, separado de las notas grises. |
| C-03 | cumple | 1440 | 32,220,700,250 | Cada categoría tiene una tira de unidades (gris verificados, naranja pendientes) y el texto «faltan N de M». |
| C-04 | cumple | 1440 | 32,180,700,290 | «104 de 129 verificados (81 %)» y las nueve categorías coinciden con la tabla del brief: suman 129 participantes y 25 pendientes. |
| C-05 | cumple | 1440 | 32,10,1376,140 | Prueba, circuito y fechas a la izquierda; buscador, «Importar Excel RFME», «Imprimir PDF» y «Añadir participante» a la derecha. |
| C-06 | cumple | 1440 | 32,515,1016,100 | Hay búsqueda en la cabecera, un desplegable de categoría, chips de moto pendiente, equipo pendiente y oficina, y un desplegable «Orden» por dorsal. |
| C-07 | cumple | 1440 | 32,630,1016,705 | Se ven 9 filas (las 8 del brief y una más), cada una con dorsal, piloto, equipo, categoría, moto, licencia, box y las dos verificaciones. |
| C-08 | cumple | 1440 | 1080,500,360,760 | La ficha de Mateo Rubial reúne las verificaciones («Hoy, 8 de mayo, 09:12» y «Pendiente»), el casco, los avisos y «Editar participante» y «Asignar box». |
| C-09 | cumple | 1440 | 1080,165,360,320 | Salen las filas 46, 88 y 131, cada una con su motivo y una acción. |
| C-10 | cumple | 1440 | 32,1460,1376,420 | Lista vacía con una salida, esqueleto de carga y error inline con recuperación, en el bloque de demostración que el brief permite; además, `#vacio` está en su sitio real. |
| C-11 | cumple | 1440 | 587,100,821,50 | Las acciones son importar el Excel de la RFME, añadir e imprimir; nada habla de inscripción ni de pagos. |
| C-12 | cumple | 1440 | 0,0,1440,1430 | Es una herramienta densa de lista, ficha y pendientes, sin héroe ni tarjetas de relleno. |
| C-13 | cumple | 1440 | 0,0,1440,1909 | Fondo claro con `color-scheme: light`, `lang="es"`, «Viernes 8 de mayo de 2026, 09:40», horas en 24 h y «81 %» con espacio. |
| F-01 | cumple | 390 | 0,0,390,6363 | Medido: `scrollWidth` es 390 a 390 px y 1440 a 1440 px, y no sobresale nada. |
| F-02 | cumple | 1440 | `.tira` | La medición no encuentra texto con degradado; el degradado de `.tira` pinta barras, no texto. |
| F-03 | cumple | 1440 | `.tabla` | La medición no da hallazgos (pero ver «Observaciones»). |
| F-04 | cumple | 1440 | `.estado-cab` | La medición no encuentra rótulos en mayúsculas espaciadas encima de los títulos. |
| F-05 | cumple | 1440 | `.btn` | Las transiciones nombran sus propiedades (`background-color`, `scale`) y ninguna usa `all`. |
| F-06 | cumple | 1440 | `.i` | Los iconos son símbolos SVG, sin emojis. |
| F-07 | cumple | 1440 | `.pend` | La medición no encuentra pares por debajo de AA. |
| F-08 | no cumple | 390 | `.btn-pri` | «Añadir participante» mide 358×22 px por la regla `button.btn-pri { height: 22px !important }` de la línea 311, por debajo de los 44 px táctiles. |
| F-09 | cumple | 1440 | `.tabla` | Hay `tabular-nums` en la tabla, los recuentos, las cifras por categoría y la ficha. |
| F-10 | cumple | 1440 | `.chip` | La medición no da hallazgos: hay `:active`, `:focus-visible` y `:disabled` en botones y chips. |
| F-11 | cumple | 1440 | `.esq` | El barrido infinito del esqueleto se apaga con `prefers-reduced-motion`, igual que el `scale` de `:active`. |
| F-15 | cumple | 1440 | 32,630,1016,705 | Todas las cifras, filas y nombres están en el brief: los 8 participantes en sus datos, y Adrián Sopeña Gil y los recuentos 11, 17 y 8 en «La pantalla, parte por parte». |
| F-16 | cumple | 1440 | `.chip` | Hay un contorno de 3 px en `:focus-visible` global, que se lleva al `span` de los chips de radio ocultos, y un enlace `.saltar` que aparece con el foco. |
| F-17 | cumple | 1440 | 32,640,1016,700 | Las columnas de la tabla, los checks y las pastillas «Pendiente» comparten borde izquierdo, y la ficha alinea etiquetas y valores en dos columnas. |
| F-18 | cumple | 390 | `.tabla` | A 390 las tarjetas parten las líneas («Carpas Yamaha R7», «FFM (Francia)») sin recortar ni usar puntos suspensivos. |
| F-19 | cumple | 1440 | 32,40,1050,520 | El H1 tiene 36 px y los H2 24 px en Saira Condensed; los H3 de la ficha 15 px en negrita, el cuerpo 15–16 px y el texto secundario 14 px en gris; los dorsales, 28 px. |
| F-20 | cumple | 1440 | 32,180,1408,1150 | El naranja siempre es pendiente (tiras, pastillas, chips), el morado siempre es para oficina (avisos, chip, «No tiene», filas del Excel) y el rojo solo es error. |

## Observaciones
- La causa de F-08 es una sola línea añadida al final del CSS (`pantalla.html:311`), que pisa el `min-height` del botón. A 1440 el mismo botón también mide 22 px (por debajo de los 40 px de escritorio), aunque la medición solo lo da a 390. Además, en la fila de acciones de la cabecera se ve más bajo que el buscador y los otros botones (1233,114,175,22 a 1440).
- La medición no da hallazgos de borde lateral, pero en el código hay franjas laterales hechas con `box-shadow` inset: la fila seleccionada lleva 4 px a la izquierda (`.tabla tbody tr.sel td:first-child`, líneas 173 y 269) y la categoría pulsada 3 px (`.cat[aria-pressed="true"]`, línea 126). Es el tell «borde lateral de color de más de 1 px en filas» y el detector no lo ve.
- A 390, la cabecera y el resumen por categoría ocupan unos 1.000 px antes de la primera fila: el título de la lista queda hacia y≈1010 y la primera fila hacia y≈1320. En Operate, la lista debería ir antes que el resumen.
- Adrián Sopeña Gil (dorsal 11) y los recuentos de los chips (11, 17 y 8) solo tienen fuente en la transcripción «La pantalla, parte por parte». No están en la tabla «Datos reales de ejemplo» ni se pueden deducir de ella.
- «Faltan 25 por verificar» y la suma de los chips (11 + 17 = 28) solo cuadran si al menos 3 personas tienen las dos verificaciones pendientes. La pantalla no lo explica.

## Tres problemas prioritarios
1. **F-08**: «Añadir participante» (`.btn-pri`, 390) mide 22 px de alto por la regla `!important` de la línea 311. Hay que quitarla para que el botón recupere los 42 px (44 px en táctil).

Solo ese punto no cumple, así que no hay un segundo ni un tercer problema que listar. Lo siguiente que más subiría la pantalla está en «Observaciones»: las franjas laterales con `box-shadow` inset en `.tabla tbody tr.sel td:first-child` y `.cat[aria-pressed="true"]`, y la longitud del resumen por categoría antes de la lista a 390.