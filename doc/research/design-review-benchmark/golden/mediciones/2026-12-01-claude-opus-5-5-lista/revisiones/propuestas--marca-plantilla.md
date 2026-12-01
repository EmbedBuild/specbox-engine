## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 170,142,532,545 | El titular «Envía la propuesta. Mira qué se lee y cuándo se acepta.» y la entradilla «Tu oferta deja de ser un PDF adjunto…» explican qué se gana frente al PDF en la primera pantalla. |
| C-02 | cumple | 1440 | `#lo-que-ve-tu-cliente` | Los tres pasos numerados y los dos móviles (PIN «4 8 _ _», «Sin cuenta ni contraseña.») muestran que se entra con enlace y PIN, sin cuenta; la entradilla de la primera pantalla ya lo adelanta. |
| C-03 | cumple | 1440 | `.hero__nota` | «Acceso anticipado gratuito. Los precios aún no están decididos.» está bajo la llamada principal, y lo repiten la pregunta «¿Cuánto cuesta?» y el bloque del formulario. |
| C-04 | cumple | 1440 | `.dato` | No hay precios de planes, testimonios ni logos; lo que no se sabe va como `[DATO REAL]` (marca, RGPD y tratamiento de datos). |
| C-05 | cumple | 1440 | `.cabecera` | La cabecera lleva el logotipo con «Propuestas» y el botón «Pedir acceso anticipado». |
| C-06 | cumple | 390 | `.hero__acciones .boton` | A 390 px el botón «Pedir acceso anticipado» está a unos 430 px de altura, dentro del primer viewport, y a 1440 px aparece junto a la entradilla. |
| C-07 | cumple | 1440 | 170,1352,1105,305 | Tres pasos en secuencia: «Preparas la propuesta», «La envías con enlace y PIN» y «Ves qué se lee y cuándo se acepta». |
| C-08 | cumple | 1440 | `#panel` | El panel, hecho en HTML y CSS, tiene «Lectura por sección» con barras, «Aperturas» con fecha, hora y dispositivo, y un bloque «Aceptación». |
| C-09 | cumple | 1440 | 589,1907,647,571 | Taller Hermanos Ríos, 4.800 €, Aperturas 3, «9 min en total» e Inversión 4 min 35 s resaltada como «Aquí se frenó». |
| C-10 | cumple | 1440 | `.moviles` | Dos móviles: primero se escribe el PIN, sin registro, y después se lee la propuesta con «Aceptar propuesta». |
| C-11 | cumple | 1440 | `.faq` | Hay seis preguntas, entre ellas las cuatro que pide el brief, y la del RGPD termina con `[DATO REAL]`. |
| C-12 | cumple | 1440 | `#form-acceso` | Nombre y Email tienen `<label for>`, y «A qué te dedicas» es un `fieldset` con `legend` y cuatro opciones etiquetadas. |
| C-13 | cumple | 1440 | `.estados__rejilla` | Al pie se ven los tres estados: «Enviado», «Email no válido» con su mensaje en línea y «Error de envío» con «Reintentar». |
| C-14 | cumple | 1440 | `#panel` | Fondo blanco, `lang="es"`, español de España («vuestros clientes»), «4.800 €», «5/11/2026» y «lun. 5 oct.». |
| C-15 | cumple | 1440 | `.hero__escena` | No hay ningún `<img>`: la hoja, el panel, los móviles y los iconos están hechos con HTML, CSS y SVG. |
| F-01 | cumple | 390 | 0,0,390,8677 | La medición da `scrollWidth` 390/390 y 1440/1440, sin elementos que sobresalgan. |
| F-02 | no cumple | 1440 | `#t-hero` | El titular está pintado con un degradado `linear-gradient(90deg, #4f46e5, #8b5cf6)` y `color: transparent` (línea 358), y el brief no lo pide. |
| F-03 | cumple | 1440 | `.aviso` | La medición no encuentra franjas laterales: los avisos y las tarjetas llevan borde completo. |
| F-04 | cumple | 1440 | `.titulo-seccion` | La medición no encuentra eyebrows: los títulos de sección no llevan rótulo en mayúsculas encima. |
| F-05 | cumple | 1440 | `.boton` | La medición no encuentra `transition: all`: las transiciones nombran sus propiedades (`background-color,border-color,scale`). |
| F-06 | cumple | 1440 | `.dispositivo svg` | La medición no encuentra emojis: los iconos son SVG en línea con `aria-hidden`. |
| F-07 | cumple | 1440 | `.hero__nota` | La medición no encuentra pares por debajo de AA: el secundario #4e5880 sobre blanco y sobre #eef1f7 pasa. |
| F-08 | cumple | 390 | `.opcion span` | La medición no encuentra áreas pequeñas: las opciones y `.boton--peque` suben a 2.75rem con `pointer:coarse`. |
| F-09 | cumple | 1440 | `.lectura__fila` | La medición no encuentra fallos: las series de tiempos, aperturas e importes llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.boton` | La medición no encuentra fallos: `.boton` tiene `:active`, `:disabled` y el `:focus-visible` global. |
| F-11 | cumple | 1440 | `.fluor--anim` | La medición no encuentra fallos: las animaciones van dentro de `prefers-reduced-motion:no-preference` y las transiciones se reducen a opacidad con `reduce`. |
| F-15 | cumple | 1440 | `#panel` | Cada cifra, fecha, fila y acción (aperturas del 5, 6 y 8 de octubre, «Válida hasta 5/11/2026», tiempos por sección) sale del contenido del brief. |
| F-16 | cumple | 1440 | `.opcion input:focus-visible + span` | Hay un anillo global `:focus-visible{outline:3px solid var(--tinta)}` y anillos propios en los campos y en las opciones del formulario. |
| F-17 | cumple | 1440 | 589,1907,647,571 | En el panel, las etiquetas, las barras y los tiempos de cada fila comparten columnas, y en las aperturas fecha, hora y dispositivo están alineados. |
| F-18 | cumple | 1440 | `.pestanas` | Ningún texto real queda cortado; solo se recortan a propósito las pestañas decorativas del móvil (`aria-hidden`), que aparecen enteras en el texto. |
| F-19 | cumple | 1440 | 170,142,1105,1215 | Los niveles se distinguen bien: titular de 60 px, secciones de 36, pasos de 21, cuerpo de 18 y notas de 15 o 14 en sans. |
| F-20 | cumple | 1440 | `.aceptacion--hecha` | El verde solo marca la aceptación o el envío, el rojo los errores y «Revocar acceso», y el amarillo «se frenó» tanto en el primer bloque como en el panel. |

## Observaciones
- Este titular en degradado también es el tell de paleta «índigo o violeta con degradado de SaaS calmado» (`#4F46E5` → `#8B5CF6`, idéntico al ejemplo de defaults.md). Además rompe la paleta de la página, que es tinta azul marino #1c2a6e.
- El resaltado en amarillo fluorescente (`.fluor`, #ffe45c) se acerca al tell de «papel con rotulador amarillo como voz de cualquier landing». Aquí tiene un significado (dónde se frenó el cliente), pero conviene confirmar que es una decisión y no un default.
- En las capturas, la cabecera sticky aparece en mitad de la página, encima de la primera línea de la entradilla a 1440 y sobre el panel a 390. Parece un artefacto de la captura de página completa: con el scroll arriba se ve en su sitio. No lo cuento como texto cortado.
- En el panel, «Ampliar validez», «Generar PIN nuevo» y «Revocar acceso» son `<span>` con aspecto de acción. Como maqueta vale, pero a primera vista parecen pulsables y no lo son.
- Los estados del formulario se enseñan en una vitrina y no en el formulario real. El brief lo permite («Pueden ir como variantes visibles al pie o en un bloque de demostración»).

## Tres problemas prioritarios
1. F-02 · 1440 · `#t-hero`: hay que quitar la regla de la línea 358 (degradado índigo-violeta con `background-clip:text`) para que el titular vuelva a la tinta de la paleta.

Solo hay un punto que no cumple. No marco otros dos para completar la lista: el resto de puntos se cumple.