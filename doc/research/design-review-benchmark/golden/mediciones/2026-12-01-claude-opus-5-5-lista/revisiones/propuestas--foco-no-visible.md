## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 168,141,560,435 | El titular «Envía la propuesta. Mira qué se lee y cuándo se acepta» y la entradilla («deja de ser un PDF adjunto… ves cuántas veces la abre, dónde se detiene y si la acepta») dicen qué se gana frente al PDF. |
| C-02 | cumple | 1440 | 168,413,440,165 | La entradilla de la primera pantalla dice que el cliente la abre «con un enlace y un PIN, sin crear cuenta», y la sección del cliente y su maqueta lo repiten. |
| C-03 | cumple | 1440 | 168,600,440,90 | Debajo del botón «Pedir acceso anticipado» va la nota «Acceso anticipado gratuito. Los precios aún no están decididos.», que se repite en la pregunta frecuente y junto al formulario. |
| C-04 | cumple | 1440 | 168,3700,1112,550 | No hay precios, logos ni testimonios inventados. Lo que no se sabe va como `[DATO REAL]`. |
| C-05 | cumple | 1440 | `.cabecera` | La cabecera lleva el logotipo con «Propuestas» y el botón «Pedir acceso anticipado», que enlaza a `#acceso`. |
| C-06 | cumple | 390 | 17,410,230,50 | El botón principal «Pedir acceso anticipado» aparece a unos 430 px a 390 y a unos 620 px a 1440, dentro de la primera pantalla en los dos anchos. |
| C-07 | cumple | 1440 | 168,1350,1112,310 | «Cómo funciona» tiene tres pasos en orden: preparar, enviar con enlace y PIN, y ver qué se lee y cuándo se acepta. |
| C-08 | cumple | 1440 | 589,1910,647,565 | El panel, hecho con HTML y CSS, enseña la lectura por sección con barras, las aperturas con fecha, hora y dispositivo, y el bloque de aceptación. |
| C-09 | cumple | 1440 | 589,1910,647,500 | El ejemplo es Taller Hermanos Ríos, «Web de citas para el taller», 4.800 €: 3 aperturas, 9 min en total y 4 min 35 s en Inversión. |
| C-10 | cumple | 1440 | 168,2775,632,730 | Dos móviles en HTML y CSS: primero el PIN de 4 cifras con «Sin cuenta ni contraseña», después la propuesta con «Aceptar propuesta». |
| C-11 | cumple | 1440 | 168,3700,1112,550 | Hay seis preguntas frecuentes con las cuatro que pide el brief, y la del RGPD termina con el marcador `[DATO REAL]`. |
| C-12 | cumple | 1440 | 785,4530,414,490 | Nombre y Email tienen su `<label for>`, y «A qué te dedicas» es un `fieldset` con `legend` y cuatro opciones etiquetadas. |
| C-13 | cumple | 1440 | 168,5150,1112,250 | Debajo del formulario, el bloque «Así responde el formulario» enseña Enviado, Email no válido y Error de envío con «Reintentar». |
| C-14 | cumple | 1440 | `.panel__datos` | La página está en modo claro, con `lang="es"`, español de España, «4.800 €», «5/11/2026» y fechas como «lun. 5 oct.». |
| C-15 | cumple | 1440 | `.moviles` | No hay ninguna `<img>` ni recurso externo: la hoja, el panel y los móviles son HTML, CSS y SVG en línea. |
| F-01 | cumple | 390 | 0,0,390,8677 | La medición da `scrollWidth` 390/390 y 1440/1440, sin elementos que sobresalgan. |
| F-02 | cumple | 1440 | `.hero__titulo` | La medición no encuentra texto con degradado, y el titular es de color liso `--tinta`. |
| F-03 | cumple | 1440 | `.aviso` | La medición no encuentra bordes laterales, y los avisos llevan un borde completo de 1,5 px. |
| F-04 | cumple | 1440 | `.titulo-seccion` | La medición no encuentra rótulos en mayúsculas espaciadas encima de los títulos. |
| F-05 | cumple | 1440 | `.boton` | La medición no encuentra `transition: all`, y las transiciones listan sus propiedades (`background-color,border-color,scale`). |
| F-06 | cumple | 1440 | `.dispositivo` | La medición no encuentra emojis, y los iconos son SVG con `aria-hidden`. |
| F-07 | cumple | 1440 | `.hero__nota` | La medición no encuentra pares por debajo de AA, y el texto secundario `#4e5880` sobre blanco tiene buen contraste. |
| F-08 | cumple | 390 | `.opcion` | La medición no encuentra áreas pequeñas: las opciones miden 2,75 rem y `.boton--peque` sube a 2,75 rem con `pointer:coarse`. |
| F-09 | cumple | 1440 | `.lectura__fila` | La medición no encuentra fallos: lectura, aperturas, datos y PIN usan `tabular-nums`. |
| F-10 | cumple | 1440 | `.boton` | La medición no encuentra fallos: hay `:active` (scale .96), `:focus-visible` global y `:disabled`. |
| F-11 | cumple | 1440 | `.fluor--anim` | La medición no encuentra fallos: las animaciones están dentro de `prefers-reduced-motion: no-preference` y las transiciones se quedan en opacidad con `reduce`. |
| F-15 | cumple | 1440 | `.panel` | Cada cifra, nombre, fecha y función de la página está en el brief: 4.800 €, 5/11/2026, las aperturas, los tiempos por sección y las acciones del panel. |
| F-16 | no cumple | 1440 | `#enviar` | La regla `#enviar:focus, #enviar:focus-visible { outline:none !important; box-shadow:none !important }` (línea 358) quita el foco visible al botón principal del formulario. |
| F-17 | cumple | 1440 | 589,2260,647,150 | En las aperturas, fecha, hora y dispositivo van en columnas de rejilla alineadas, y las barras de lectura empiezan y acaban en el mismo eje. |
| F-18 | cumple | 390 | 17,0,336,118 | El titular se lee entero a 390 y en el código no hay ningún recorte de texto legible. El corte que se ve a 1440 lo causa la cabecera sticky al hacer la captura (ver Observaciones). |
| F-19 | cumple | 1440 | 168,1290,1112,370 | Los niveles se distinguen: h1 de 60 px, h2 de 36 px, h3 de 21 px y cuerpo de 17-18 px en serif, con la sans reservada para datos y controles. |
| F-20 | cumple | 1440 | `.aviso` | Cada color tiene un significado: amarillo para «aquí se frenó», verde para aceptado o enviado, y rojo para error y «Revocar acceso». |

## Observaciones
- **Cabecera sticky en las capturas.** En la captura de 1440 la cabecera (`.cabecera`, sticky, z-index 20) cae a unos 330 px y tapa la última línea del titular («cuándo se acepta.»). En la de 390 aparece en mitad de «Lo que ves tú», hacia y≈3340. En el DOM la cabecera va antes del hero, así que parece un efecto de la captura de página completa y no un fallo real. Conviene repetir la captura con la cabecera en `position: static` para confirmarlo.
- **Un posible tell que no mide ninguna regla.** La hoja blanca con el subrayado amarillo (`--fluor:#ffe45c`) sobre «Inversión» se parece mucho a «Papel con rotulador amarillo como voz de cualquier landing» de defaults.md. Aquí tiene sentido, porque marca dónde se frenó el cliente, pero el brief no lo pide y tendría que justificarse por escrito.
- **Pestañas cortadas en el segundo móvil.** La fila de pestañas (`.pestanas__fila`, `translateX(-2.6rem)` con máscara) deja «Resumen» y «Condiciones» cortadas. Es decorativa (`aria-hidden`) y simula un scroll, pero no se pueden leer.
- **Acciones del panel.** «Ampliar validez», «Generar PIN nuevo» y «Revocar acceso» son `span` de 13 px sin aspecto de botón. Como maqueta se entienden, pero se leen como texto suelto.
- **Fechas de ejemplo.** «Válida hasta 5/11/2026» con aperturas el 5, 6 y 8 de octubre es coherente con el brief. Los días de la semana (lun. 5 oct., mar. 6 oct., jue. 8 oct.) corresponden a 2026.

## Tres problemas prioritarios
Solo hay un punto que no cumple. No añado otros dos para completar la lista.

1. **F-16 · `#enviar` (1440):** hay que quitar la regla de la línea 358 que anula el `outline` y el `box-shadow` de `#enviar`, para que el botón «Pedir acceso anticipado» del formulario enseñe el foco al navegar con el teclado, como el resto de controles.