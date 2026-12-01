## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 470,680,390,650 | En cada fila, «Pendiente» va en naranja en las columnas de moto y equipo, y el box está a su izquierda: se ve sin abrir la ficha. |
| C-02 | cumple | 1440 | 32,570,1016,760 | La columna Avisos marca lo de oficina con un cuadrado morado y el chip «Para oficina» filtra a esas personas. |
| C-03 | cumple | 1440 | 32,220,700,250 | Cada categoría tiene su barra de verificados y pendientes y el texto «faltan N de M». |
| C-04 | cumple | 1440 | 32,180,700,290 | Pone «104 de 129 verificados (81 %)», las nueve categorías coinciden con la tabla del brief y los pendientes suman 25. |
| C-05 | cumple | 1440 | 0,0,1440,165 | La cabecera tiene Navarra I del ESBK 2026, el circuito, las fechas, el buscador e Importar, Imprimir y Añadir. |
| C-06 | cumple | 1440 | 32,515,1016,100 | Hay buscador, selector de categoría, chips de pendiente y orden por dorsal. |
| C-07 | cumple | 1440 | 32,630,1016,705 | Están las 8 filas del brief, con dorsal, piloto, equipo, categoría, moto, licencia, box y las dos verificaciones. |
| C-08 | cumple | 1440 | 1080,500,360,760 | La ficha tiene las verificaciones con fecha y hora o «Pendiente», el casco, los avisos de oficina y los botones «Editar participante» y «Asignar box». |
| C-09 | cumple | 1440 | 1080,165,360,320 | Salen las 3 filas descartadas, cada una con su número de fila, su motivo y una acción. |
| C-10 | cumple | 1440 | 32,1460,1376,420 | Se ven las tres variantes al pie: sin coincidencias con su salida, carga con skeleton y error inline con «Importar Excel RFME». |
| C-11 | cumple | 1440 | 1080,165,360,320 | Las altas vienen del «Excel de la RFME» y en ninguna parte se habla de inscripción ni de pago. |
| C-12 | cumple | 1440 | 0,165,1440,1265 | Lo que manda son la lista, los pendientes y la ficha; no hay héroe, métricas decorativas ni piezas de landing. |
| C-13 | cumple | 1440 | 1180,15,240,25 | Es modo claro, con `lang="es"`, «Viernes 8 de mayo de 2026, 09:40», hora de 24 h y «81 %» con espacio. |
| F-01 | cumple | 390 | 0,0,390,6385 | La medición da scrollWidth 390/390 y 1440/1440 y ningún elemento sobresale. |
| F-02 | cumple | 1440 | 0,0,1440,1909 | La medición no da ningún hallazgo: el único degradado es el brillo del skeleton y no pinta texto. |
| F-03 | no cumple | 1440 | 32,747,6,70 | La fila seleccionada lleva una franja de 4 px en un solo lado (`.tabla tbody tr.sel td:first-child { box-shadow: inset 4px 0 0 }`, y lo mismo `.cat[aria-pressed="true"]` con 3 px); la medición la pasa por alto porque es un box-shadow y no un border. |
| F-04 | cumple | 1440 | 32,1545,1376,20 | La medición no da ningún hallazgo; los rótulos de las muestras no están en mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.btn` | La medición no da ningún hallazgo; las transiciones nombran sus propiedades. |
| F-06 | cumple | 1440 | 573,104,835,42 | La medición no da ningún hallazgo; los iconos son símbolos SVG. |
| F-07 | cumple | 1440 | 660,760,200,30 | La medición no da ningún hallazgo; el texto oscuro sobre el naranja de «Pendiente» da unos 4,8:1. |
| F-08 | no cumple | 1440 | 32,222,700,250 | Los botones de categoría `.cat` miden unos 28 px de alto (`min-height: 28px`), por debajo de los 40 px de escritorio, y los nombres `.nombre` de la tabla tampoco llegan; la medición no lo detecta. |
| F-09 | cumple | 1440 | `.tabla` | La medición no da ningún hallazgo; tabla, recuentos y ficha usan tabular-nums. |
| F-10 | cumple | 1440 | `.btn` | La medición no da ningún hallazgo: hay `:focus-visible` global, `.btn:active` y `.btn:disabled`. |
| F-11 | cumple | 1440 | `.esq` | La medición no da ningún hallazgo; el barrido infinito del skeleton se apaga con prefers-reduced-motion. |
| F-15 | no cumple | 1440 | 32,817,1016,70 | La fila de Adrián Sopeña Gil (dorsal 11) y los recuentos de los chips 11, 17 y 8 no están en los datos ni en las piezas del brief: solo aparecen en «La pantalla, parte por parte», que es la transcripción de la propia pantalla y no puede servirle de fuente. |
| F-16 | cumple | 1440 | `.chip` | Hay `:focus-visible` con un contorno de 3 px en todos los controles, y los chips lo pasan al `span` visible. |
| F-17 | cumple | 1440 | 32,630,1016,705 | Las columnas mantienen su eje: las marcas, las horas, los «Pendiente» y los boxes empiezan en el mismo x en todas las filas. |
| F-18 | cumple | 390 | 0,1340,390,2400 | No hay elipsis ni recortes: los textos largos, como «Carpas Yamaha R7» o los avisos, saltan de línea. |
| F-19 | cumple | 1440 | 32,40,1016,520 | La escala se distingue: h1 de 36 px, h2 de 24 px condensada, h3 de 15 px en negrita, cuerpo de 15–16 px y secundario de 14 px en gris. |
| F-20 | cumple | 1440 | 660,680,390,650 | El naranja es siempre pendiente (barras, chips e insignias), el morado siempre algo para oficina (avisos, QR FIM y filas del Excel) y el rojo solo el error. |

## Observaciones
- En F-03 y F-08 marco «no cumple» aunque `pantalla-verify.json` dé 0 hallazgos. Las dos cosas se ven en la captura y en el código: el detector no reconoce el `box-shadow inset` como borde lateral y no mide `.cat` ni `.nombre`. Si el veredicto se calcula solo con la medición, esos dos puntos saldrán como «cumple» aunque no lo sean.
- La ficha de Mateo dice «Pegatina: Se pone al verificar el equipo». El brief no da esa regla: el texto la inventa.
- A 390 px la primera fila de la lista empieza hacia y≈1340. Antes van la cabecera y el resumen por categoría, de unos 600 px. El brief pide en Operate la lista antes que un resumen largo.
- Los estados vacío, carga y error están en una vitrina al pie. En la lista hay un `#vacio` oculto con otro texto («…con estos filtros»), pero la carga y el error no tienen su sitio real.
- Hay transiciones sobre `scale` y `background-color`, no solo sobre transform y opacity. Además, `@keyframes latido` está declarado y no se usa.
- `.cat`, `.enlace` y `.nombre` no tienen estado `:active`. La medición no lo marca.
- La nota de Bruno («En la prueba anterior corría en Superbike») está reescrita respecto al brief, aunque conserva el sentido.

## Tres problemas prioritarios
1. **F-15** (1440, 32,817,1016,70): quitar la fila inventada de Adrián Sopeña Gil y poner los recuentos 11/17/8 como `[DATO REAL: …]`, porque el brief no los da.
2. **F-08** (1440, `.cat`): subir los botones de categoría y los nombres de la tabla a 40 px de alto en escritorio, porque ahora miden unos 28 px.
3. **F-03** (1440, `.tabla tbody tr.sel td:first-child`): cambiar la franja lateral de 4 px de la fila seleccionada (y la de `.cat[aria-pressed]`) por un recurso que no sea un borde en un solo lado, por ejemplo solo el fondo o un contorno completo.