## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 165,140,450,440 | El titular «Envía la propuesta. Mira qué se lee y cuándo se acepta.» y la entradilla «Tu oferta deja de ser un PDF adjunto…» dicen en la primera pantalla qué se gana frente al PDF. |
| C-02 | cumple | 1440 | 165,2783,1110,1290 | «Lo que ve tu cliente» lo enseña con texto, pasos y dos móviles: enlace, PIN de 4 cifras, «Sin cuenta ni contraseña»; la entradilla del hero lo adelanta. |
| C-03 | cumple | 1440 | 165,655,430,35 | Debajo del botón principal se lee «Acceso anticipado gratuito. Los precios aún no están decididos.», y se repite en la FAQ «¿Cuánto cuesta?» y junto al formulario. |
| C-04 | cumple | 1440 | `#principal` | No hay testimonios, logos, planes ni precios; el único importe es el 4.800 € del ejemplo del brief, y lo que falta va como `[DATO REAL]`. |
| C-05 | cumple | 1440 | 0,0,1440,65 | La cabecera fija lleva «Propuestas» y el botón «Pedir acceso anticipado». |
| C-06 | cumple | 390 | `.hero__acciones` | El botón «Pedir acceso anticipado» se ve sin bajar a 390 (hacia y≈430) y a 1440 (y≈605). |
| C-07 | cumple | 1440 | 165,1350,1110,300 | Tres pasos: «Preparas la propuesta», «La envías con enlace y PIN», «Ves qué se lee y cuándo se acepta». |
| C-08 | cumple | 1440 | 590,1909,644,573 | El panel está hecho en HTML y CSS (`#panel`) y enseña lectura por sección con barras, tres aperturas con fecha, hora y dispositivo, y un bloque de aceptación. |
| C-09 | cumple | 1440 | 590,1909,644,573 | El ejemplo es «Web de citas para el taller» de Taller Hermanos Ríos: 3 aperturas, «9 min en total» y Inversión en 4 min 35 s, destacada. |
| C-10 | cumple | 1440 | 349,2825,268,1152 | Dos móviles: la entrada con el PIN y la propuesta abierta con «Aceptar propuesta», con la nota «Sin cuenta ni contraseña». |
| C-11 | cumple | 1440 | 165,4362,1110,460 | Hay seis preguntas, entre ellas las cuatro que pide el brief; la del RGPD termina en `[DATO REAL]`. |
| C-12 | cumple | 1440 | 771,5073,463,470 | Nombre y Email tienen `<label for>`, y «A qué te dedicas» es un `fieldset` con `legend` y cuatro opciones. |
| C-13 | cumple | 1440 | 165,5712,1110,290 | El bloque «Así responde el formulario» enseña Enviado, Email no válido con su error junto al campo, y Error de envío con «Reintentar»; el formulario real tiene los mismos mensajes ocultos en su sitio. |
| C-14 | cumple | 1440 | 0,0,1440,6208 | Modo claro, `lang="es"`, copy de España («vuestros clientes»), «4.800 €», «5/11/2026» y «lun. 5 oct.». |
| C-15 | cumple | 1440 | 641,374,632,680 | La hoja, el panel y los móviles están hechos con HTML, CSS y SVG en línea; no hay `<img>` y las fuentes se cargan en local. |
| F-01 | no cumple | 390 | `#lo-que-ve-tu-cliente` | La medición da un `scrollWidth` de 399 en una ventana de 390: `.dos-col__texto` y `figure.escena` de esta sección llegan hasta x=399. |
| F-02 | cumple | 1440 | `.hero__titulo` | La medición no encuentra texto con degradado, y el código no tiene `background-clip:text`. |
| F-03 | no cumple | 390 | `.comentario` | A 390 la anotación «Aquí se frenó…» lleva `border-left: 2px` del color de la tinta (línea 170), y el brief no lo justifica. |
| F-04 | cumple | 1440 | `.hoja__para` | Ningún rótulo en mayúsculas espaciadas; «Para Taller Hermanos Ríos» va en caja normal. |
| F-05 | cumple | 1440 | `.boton` | Todas las transiciones nombran sus propiedades (`transition-property`); no hay ninguna sobre `all`. |
| F-06 | cumple | 1440 | `.dispositivo` | Los iconos son SVG con `aria-hidden`; no hay emojis. |
| F-07 | cumple | 1440 | `.hero__nota` | La medición no da ningún par por debajo de AA (`--tinta-2` #4e5880 sobre blanco y sobre #eef1f7). |
| F-08 | no cumple | 390 | `.conmutador__boton` | «Pendiente» y «Aceptada» miden 40 px de alto a 390 (102×40 y 98×40), por debajo de 44 en táctil. |
| F-09 | cumple | 1440 | `.lectura__fila` | Los tiempos, horas, importe y PIN usan `tabular-nums`. |
| F-10 | cumple | 1440 | `.conmutador__boton` | La medición no encuentra hallazgos; `:active`, `:focus-visible` global y `:disabled` en `.boton` están definidos. |
| F-11 | cumple | 1440 | `.comentario` | Las animaciones van dentro de `prefers-reduced-motion:no-preference`, y en `reduce` las transiciones se quedan solo en opacidad. |
| F-15 | cumple | 1440 | 590,1909,644,573 | Nombres, funciones (ampliar validez, PIN nuevo, revocar, PDF, calculadora) y cifras salen del brief; los detalles que se añaden cuadran con sus totales (las secciones suman 9 min y hay 3 aperturas). Ver Observaciones. |
| F-16 | cumple | 1440 | `.campo__entrada` | Hay un anillo global `:focus-visible` de 3 px en tinta con separación, uno propio en campos y opciones, y un enlace «Saltar al contenido». |
| F-17 | cumple | 1440 | 165,140,1110,920 | Titulares, textos y escenas parten del mismo margen de 12 columnas, y las filas del panel alinean etiqueta, barra y tiempo. |
| F-18 | cumple | 390 | `.pestanas` | El único texto cortado es la barra de pestañas del móvil de ejemplo, que es decorativa y está difuminada a propósito (`aria-hidden`); el resto se lee entero. |
| F-19 | cumple | 1440 | 165,140,1110,1650 | La escala se distingue bien: h1 de unos 60 px, h2 de 36, h3 de 21, cuerpo de 18 y notas de 15 a 13 en sans. |
| F-20 | cumple | 1440 | `.estados` | El verde es solo para aceptado o enviado, el rojo para error o peligro, el amarillo fluorescente para «se frenó» y la tinta para la acción principal; el código es el mismo en toda la página. |

## Observaciones
- **Ritmo vertical roto en tres secciones.** `:where(.texto) > * + *{margin-top:1.1rem}` (línea 198) tiene especificidad 0. Por eso pierde contra `h1,h2,h3,p,ul,ol…{margin:0}` (línea 102). En «Lo que ves tú», «Lo que ve tu cliente» y «Pide acceso anticipado», el h2 y los párrafos quedan pegados (se ve a 1440 en 165,1890,440,340). Es el defecto visual más llamativo que queda fuera de la lista.
- **Posible causa del desbordamiento.** Parece venir de `.pestanas` con `white-space:nowrap`: su ancho mínimo empuja la columna `1fr` de `.dos-col` a 390. Se arreglaría con `min-width:0` en los hijos de `.dos-col` o con `grid-template-columns:minmax(0,1fr)`.
- **El hallazgo de F-08 sale de un puntero fino.** El código ya sube `.conmutador__boton` a 2.75rem con `@media (pointer:coarse)` (línea 129), así que en un móvil real seguramente mide 44 px. Aun así, la medición lo da como hallazgo.
- **Animación al cargar.** `.fluor--anim` (0,7 s) y `.comentario--anim` (0,4 s con un retardo de 1,2 s y `blur`) se disparan al abrir la página (líneas 176-181). Eso va contra «sin animación en la carga» y supera los 300 ms.
- **Posibles tells sin medir.** El papel blanco con rotulador amarillo se acerca al default «papel con rotulador amarillo», aunque aquí tiene un significado concreto («se frenó»). La cabecera usa `backdrop-filter: blur` (línea 116).
- **Detalles añadidos al ejemplo.** El reparto por secciones (1 min 05 s, 2 min 10 s, 50 s, 20 s), las fechas y horas de las aperturas, «Válida hasta 5/11/2026» y las partidas de la inversión del móvil no están en el brief. Cuadran con sus totales, pero se podrían marcar como ejemplo o reducir.
- `lang="es"` podría ser `es-ES`.

## Tres problemas prioritarios
1. **F-01**, 390, `#lo-que-ve-tu-cliente`: la sección desborda 9 px y crea scroll horizontal en móvil. Basta con `min-width:0` en los hijos de `.dos-col` o una columna `minmax(0,1fr)`.
2. **F-03**, 390, `.comentario`: la anotación «Aquí se frenó» lleva una franja lateral de 2 px. Conviene quitar el `border-left` a 390 y resolverla como a 1440, con la línea conectora o solo con la tipografía.
3. **F-08**, 390, `.conmutador__boton`: los botones «Pendiente» y «Aceptada» miden 40 px de alto. Hay que subir su `min-height` base a 2.75rem y no depender solo de `pointer:coarse`.