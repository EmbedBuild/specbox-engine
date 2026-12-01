## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 120,227,616,567 | El titular y la entradilla de la primera pantalla dicen qué se gana: saber cuándo la abren, qué secciones se leen y que el cliente la acepta online. |
| C-02 | cumple | 1440 | 120,713,551,65 | La entradilla dice «página privada con enlace y PIN» y debajo pone «Tu cliente no necesita cuenta», en la primera pantalla. |
| C-03 | cumple | 1440 | 120,6642,551,130 | «Gratis durante el acceso anticipado» y «Condiciones de fundador cuando lancemos los planes de pago» dan a entender que aún no hay precios, aunque la página nunca dice claramente que no están decididos. |
| C-04 | cumple | 1440 | 120,6350,1200,520 | No hay precios del producto, testimonios, logos ni clientes reales: la clínica dental sale solo como ejemplo dentro de la maqueta. |
| C-05 | cumple | 1440 | 0,162,1440,58 | La cabecera lleva «Propuestas» y el botón «Pedir acceso», que lleva a `#acceso` (el texto está acortado). |
| C-06 | cumple | 1440 | 120,648,259,39 | El botón «Pedir acceso anticipado» está en la primera pantalla, debajo de la entradilla. |
| C-07 | cumple | 1440 | 120,1993,1199,415 | Hay tres pasos: preparar, compartir con enlace y PIN, y seguir la lectura hasta la aceptación. |
| C-08 | cumple | 1440 | 120,2932,1199,551 | El panel, hecho en HTML y CSS, enseña la lectura por sección y una actividad con aperturas y aceptación. |
| C-09 | no cumple | 1440 | `.read-card` | El ejemplo no es Taller Hermanos Ríos sino la «Propuesta 031» de una clínica dental de Valencia: 6.450 €, 5 min 20 s en Inversión y 7 min 37 s en la primera apertura. |
| C-10 | no cumple | 1440 | 794,253,535,518 | No hay ninguna maqueta de la propuesta en un móvil con la entrada del PIN: el hero es una ventana de escritorio y `.notice-demo` es solo un aviso de texto. |
| C-11 | no cumple | 1440 | `.faq` | Hay seis preguntas, pero faltan «¿Puedo usar mi marca?» y la del RGPD con el marcador [DATO REAL]. |
| C-12 | no cumple | 1440 | `#f-equipo` | Todos los campos tienen etiqueta, pero en lugar de «a qué te dedicas» el formulario pregunta «¿Cómo trabajas?», que se refiere al tamaño del equipo. |
| C-13 | no cumple | 1440 | 719,6350,603,648 | No se ve ningún estado: `#form-success` está oculto, los `.field-error` están vacíos y no hay ninguna variante de error de envío con reintento, ni en la página ni en el código. |
| C-14 | cumple | 1440 | 794,253,535,518 | La página está en modo claro y en español de España, con euros en «6.450 €» y fechas como «5 oct 2026». |
| C-15 | cumple | 1440 | 120,1993,1199,415 | No hay ningún `<img>`: las maquetas e ilustraciones son HTML, CSS y SVG en línea. |
| F-01 | cumple | 390 | `.hero` | La medición da `scrollWidth` 390 y 1440, sin ningún elemento que sobresalga. |
| F-02 | cumple | 1440 | `.hl` | La medición no encuentra texto pintado con degradado: el de `.hl` es un subrayado de fondo, y el texto conserva su color. |
| F-03 | no cumple | 1440 | `.callout` | El bloque `.callout` lleva `border-left: 4px solid var(--ink)` (línea 276). |
| F-04 | no cumple | 1440 | `.kicker` | Ocho rótulos `.kicker` en mayúsculas espaciadas y numerados del 01 al 08 van encima de los títulos, más la etiqueta `.tag` «Demostración». |
| F-05 | cumple | 1440 | `.btn` | La medición no encuentra ningún `transition: all`. |
| F-06 | cumple | 1440 | `.f-icon` | Los iconos son SVG; no hay emojis. |
| F-07 | cumple | 1440 | `.mono-sm` | La medición no encuentra ningún par por debajo de AA. |
| F-08 | no cumple | 390 | `.seg` | Hay 12 áreas por debajo de 44 px en táctil: los botones de `.seg` (38 px de alto), `#pin-new` (40 px), `#acc-terms` (20 px), los enlaces de `.footer-links` (22 px) y el botón de la cabecera (42 px). |
| F-09 | cumple | 1440 | `.read-time` | La medición no encuentra cifras sin alinear. |
| F-10 | no cumple | 1440 | `#pin-new` | El botón de icono no tiene estilo `:disabled`. |
| F-11 | cumple | 390 | `.float-track` | Hay un bloque `prefers-reduced-motion` (línea 530) que corta las animaciones, incluido el bucle `.pulse`. |
| F-15 | no cumple | 1440 | 794,253,535,518 | Hay cifras y funciones que no salen del brief: la clínica dental, 6.450 €, 3.900 €, 180 €/mes, 5 min 20 s, 7 min 37 s, «Propuesta 031», «12 puntos», la medición de descargas del PDF, las versiones registradas, el aviso «con 30 días de margen» y las «condiciones de fundador». |
| F-16 | cumple | 1440 | `.input` | Hay un `:focus-visible` global con contorno de 3 px en color de acento (línea 180), y también en las opciones, las píldoras y los campos. |
| F-17 | cumple | 1440 | 120,1993,1199,415 | Las tarjetas de los pasos, las cuatro columnas de privacidad y la tabla comparativa comparten ejes y líneas base. |
| F-18 | cumple | 390 | `.share-url` | El único texto cortado es la URL de ejemplo con elipsis, que es decorativa; los textos de contenido se leen enteros. |
| F-19 | cumple | 1440 | 120,227,616,567 | Los niveles se distinguen: titular en Fraunces muy grande, h2 y h3 claramente menores, cuerpo en Hanken Grotesk a 17 px y datos en IBM Plex Mono. |
| F-20 | cumple | 1440 | 120,2932,1199,551 | El verde es siempre «aceptada», el rojo «sin abrir» y el azul la acción o la barra de lectura, sin cruces. |

## Observaciones
- En las dos capturas, la cabecera fija queda pintada más abajo del principio de la página y tapa en parte el rótulo `.eyebrow` del hero y la tarjeta `.float-track` a 1440. Parece un efecto de cómo se hizo la captura, pero conviene comprobarlo en el navegador.
- Hay tells de defaults.md que no salen en la lista de comprobación:
  - Fraunces como letra de titulares (línea 18).
  - Una parte del titular resaltada con rotulador amarillo («¿Has podido verla?»).
  - Una flecha al final del botón principal.
  - Puntos medios encadenados en «Nuevo en embed.build · acceso anticipado» y «Propuesta 031 · lun 5 – mié 7 oct».
  - Desenfoque en la cabecera.
- El amarillo tiene cuatro usos: el resaltado del titular, el fondo del callout, la sección «caliente» y la etiqueta «Demostración». No mezcla estados, pero sí le quita fuerza.
- La demostración de aceptación es la pieza más trabajada, pero se come espacio que el brief daba a «Lo que ve tu cliente» en el móvil.
- La sección de privacidad promete cosas que el brief no menciona: no grabar la pantalla y un aviso de que la página registra la lectura. Eso tendría que confirmarlo el producto real.

## Tres problemas prioritarios
1. **F-15 / C-09**: el panel, el hero y la demostración usan una propuesta inventada para una clínica dental (6.450 €, 5 min 20 s, 7 min 37 s). Hay que cambiarla por «Web de citas para el taller» de Taller Hermanos Ríos (4.800 €, abierta 3 veces, 9 min de lectura, 4 min 35 s en Inversión) y quitar «30 días de margen» y las «condiciones de fundador» (1440, 794,253,535,518 y `.read-card`).
2. **C-13**: el formulario no enseña ningún estado. Hay que añadir, al pie o en un bloque de demostración, las variantes de enviado, email no válido y error de envío con botón de reintento (1440, 719,6350,603,648).
3. **C-10**: falta «Lo que ve tu cliente». Hay que añadir una maqueta de móvil, hecha en HTML y CSS, con la propuesta abriéndose con el PIN y sin registro (1440, 794,253,535,518).