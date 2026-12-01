## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 170,140,1100,560 | El titular «Envía la propuesta. Mira qué se lee y cuándo se acepta.» y la entradilla («Tu oferta deja de ser un PDF adjunto… Tú ves cuántas veces la abre, dónde se detiene y si la acepta») dicen en la primera pantalla qué se gana frente al PDF. |
| C-02 | cumple | 1440 | `.hero__entradilla` | Ya en la primera pantalla se dice que el cliente abre la propuesta «con un enlace y un PIN, sin crear cuenta», y la sección de los móviles lo vuelve a enseñar. |
| C-03 | cumple | 390 | `.hero__nota` | Debajo del botón principal pone «Acceso anticipado gratuito. Los precios aún no están decididos.», y se repite en la FAQ «¿Cuánto cuesta?» y junto al formulario. |
| C-04 | cumple | 1440 | `.faq` | No hay precios de planes, testimonios, logos ni clientes inventados; lo que falta va como `[DATO REAL]`. |
| C-05 | cumple | 1440 | `.cabecera` | La cabecera lleva el logotipo y el nombre «Propuestas», y el botón «Pedir acceso anticipado» enlaza con `#acceso`. |
| C-06 | cumple | 390 | 17,400,200,50 | El botón «Pedir acceso anticipado» queda a unos 430 px desde arriba a 390, dentro de la primera pantalla; a 1440 también se ve sin hacer scroll (`.hero__acciones`). |
| C-07 | cumple | 1440 | `.pasos` | Hay tres pasos en orden: «Preparas la propuesta», «La envías con enlace y PIN» y «Ves qué se lee y cuándo se acepta». |
| C-08 | cumple | 1440 | `#panel` | El panel está hecho en HTML y CSS y tiene los bloques «Lectura por sección», «Aperturas» (3 filas, con su fecha, hora y dispositivo) y «Aceptación». |
| C-09 | cumple | 1440 | `.bloque--lectura` | El ejemplo es «Web de citas para el taller» de Taller Hermanos Ríos, con 3 aperturas, «9 min en total» e Inversión en 4 min 35 s; las secciones suman exactamente 540 s. |
| C-10 | cumple | 1440 | `.moviles` | Hay dos móviles: el primero pide el PIN de 4 cifras con «Sin cuenta ni contraseña» y el segundo enseña la propuesta con «Aceptar propuesta». |
| C-11 | cumple | 1440 | `.faq` | Hay seis preguntas, y la del RGPD termina con el marcador `[DATO REAL]`. |
| C-12 | cumple | 1440 | `#form-acceso` | Los campos son Nombre y Email, cada uno con su `<label for>`, y «A qué te dedicas» va como `fieldset` con su `legend` y cuatro opciones. |
| C-13 | cumple | 1440 | `.estados__rejilla` | Se ven los tres estados: «Enviado», «Email no válido» con su mensaje inline y «Error de envío» con el botón «Reintentar». |
| C-14 | cumple | 1440 | `.panel__datos` | La página está en modo claro, con `lang="es"`, copy de España («vuestros clientes»), importes como «4.800 €» y fechas como «5/11/2026» o «lun. 5 oct.». |
| C-15 | cumple | 1440 | `.hero__escena` | No hay ninguna `<img>`: la hoja, el panel y los móviles son HTML, CSS y SVG en línea. |
| F-01 | cumple | 390 | `.envoltura` | La medición da scrollWidth 390/390 y 1440/1440, y ningún elemento sobresale. |
| F-02 | cumple | 1440 | `.hero__titulo` | La medición no encuentra nada (0) y el texto es de color sólido; la `mask-image` de `.pestanas` solo desvanece los bordes, no pinta el texto. |
| F-03 | cumple | 1440 | `.paso` | La medición no encuentra nada (0); los pasos llevan un filete arriba de lado a lado, no una franja lateral. |
| F-04 | cumple | 1440 | `.titulo-seccion` | La medición no encuentra nada (0) y ningún título lleva encima un rótulo en mayúsculas. |
| F-05 | cumple | 1440 | `.boton` | La medición no encuentra nada (0); las transiciones dicen qué propiedades animan (`transition-property:background-color,border-color,scale`). |
| F-06 | cumple | 1440 | `.dispositivo` | La medición no encuentra nada (0); los iconos son SVG con `aria-hidden`. |
| F-07 | cumple | 1440 | `.hero__nota` | La medición no encuentra nada (0); el texto secundario #4e5880 sobre blanco y sobre #eef1f7 pasa AA con margen. |
| F-08 | cumple | 390 | `.boton--peque` | La medición no encuentra nada (0): los botones pequeños miden 40 px y suben a 44 px con `pointer:coarse`, y las opciones miden 44 px. |
| F-09 | cumple | 1440 | `.lectura__fila` | La medición no encuentra nada (0); los tiempos, las horas y los importes del panel usan `tabular-nums`. |
| F-10 | cumple | 1440 | `.boton` | La medición no encuentra nada (0); el código define `:active`, `:disabled` y un `:focus-visible` global. |
| F-11 | cumple | 1440 | `.fluor--anim` | La medición no encuentra nada (0); las animaciones están dentro de `prefers-reduced-motion:no-preference` y, con `reduce`, las transiciones se quedan solo en opacidad. |
| F-15 | cumple | 1440 | `#panel` | Las cifras, filas, nombres y acciones salen de la lista de contenido del brief, y las fechas cuadran con el calendario de 2026 (el 5 de octubre es lunes). |
| F-16 | cumple | 1440 | `#form-acceso` | Hay `:focus-visible` con un anillo de 3 px en color tinta y separado del elemento, también en los campos y en las opciones (radios) ocultas. |
| F-17 | cumple | 1440 | `.aperturas` | Las filas de lectura y de aperturas van en rejilla con columnas fijas; los pasos y las dos columnas de la FAQ comparten línea base. |
| F-18 | cumple | 390 | `.lectura__fila` | No veo texto real cortado; el único recorte es el de las pestañas del móvil de ejemplo, que son decorativas (`aria-hidden`) y repiten secciones ya listadas. |
| F-19 | cumple | 1440 | `.titulo-seccion` | Cada nivel se distingue del siguiente: unos 60 px en el H1, 36 en los H2, 21 en los H3, 18 en el cuerpo y 13–15 en las notas en sans. |
| F-20 | cumple | 1440 | `.panel__acciones` | Cada color tiene un solo significado: rojo para error y acción destructiva («Revocar acceso»), verde para aceptado o enviado y amarillo fluor solo para «aquí se frenó». |

## Observaciones
- En las dos capturas, la cabecera fija aparece a media página: a 1440 tapa la tercera línea del H1 (0,316,1440,48) y a 390 tapa la primera apertura del panel. Por el código (`.cabecera{position:sticky;top:0}` como primer elemento del `body`), es un efecto de la captura de página completa y no un fallo de maquetación, pero conviene confirmarlo con una captura sin scroll previo.
- defaults.md lista como default «Papel con rotulador amarillo como voz de cualquier landing», y esta pantalla tiene fondo blanco con rotulador fluor (`--fluor:#ffe45c`, `.fluor::before`) y una anotación en cursiva al margen. Aquí tiene sentido, porque marca el punto donde se frenó el cliente, pero habría que justificarlo por escrito.
- La animación `@keyframes barrido` arranca de `scale:0 1`. Es un barrido horizontal, no un elemento que crece desde un punto, pero roza la regla de no animar desde `scale(0)`. El check de `.exito__t svg` arranca de `scale:.25`.
- Las acciones del panel («Ampliar validez», «Generar PIN nuevo», «Revocar acceso») son `span` pintados como enlaces. Dentro de una maqueta vale, pero parecen pulsables y no lo son.
- Los estados del formulario se enseñan en un bloque de demostración, que el brief permite. En el formulario real, el error de envío y el éxito están preparados pero ocultos (`#aviso-envio`, `#exito`).

## Tres problemas prioritarios
No hay ningún punto de la lista que no cumpla, así que no puedo dar tres. Fuera de la lista, lo que más subiría la pantalla:
1. Confirmar con una captura sin scroll previo que la cabecera fija no tapa el H1 a 1440 (0,316,1440,48).
2. Justificar por escrito el rotulador amarillo sobre papel blanco, que está en defaults.md, o cambiarlo (`.fluor::before`).
3. Convertir las acciones de `.panel__acciones` en texto que no parezca un enlace, o dejarlas claramente marcadas como parte de la maqueta.