## Revisión: landing de «Propuestas» (Persuade)

Antes de puntuar, he comprobado esto:

- **Desbordamiento.** El JSON da `scrollWidth` 390/390 y 1440/1440, sin elementos que sobresalgan. Las capturas lo confirman.
- **La cabecera que tapa el titular no es un defecto de la página.** En la captura de 1440 la cabecera aparece encima del h1 («Mira qué se lee y»), y en la de 390 aparece a mitad de «Lo que ves tú». La cabecera es `position: sticky; top: 0` (`pantalla.html:115`), así que es un efecto de la captura de página completa. No lo penalizo, pero conviene repetir la captura con la cabecera fijada arriba.
- **Hallazgos del JSON.** Viene vacío (`hallazgos: []`, todas las reglas a 0), y no lo he dado por bueno sin más. Al revisar el código salen un tell, cifras sin fuente y animación en la carga que el detector no ha marcado.
- **Contraste, calculado a mano:**
  - `--tinta-2` #4e5880 sobre blanco: unos 6,9:1. Sobre `--mesa`: unos 6,1:1.
  - `--error` #b42318 sobre `--error-fondo`: unos 5,7:1.
  - Borde de campo #7d85a6 sobre blanco: unos 3,6:1.
  - Todo pasa AA. No hay placeholders.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy es del producto: enlace y PIN, «Inversión», Taller Hermanos Ríos, 4.800 €, 3 aperturas, 9 min y 4 min 35 s, que vienen del brief. Los dos `[DATO REAL]` de las FAQ (598, 602) y el del texto legal (658) están bien puestos. Pero hay cifras que el brief no da: el reparto del resto de secciones (1 min 05 s, 2 min 10 s, 50 s y 20 s, en 483-487), las fechas, horas y dispositivos de cada apertura (lun. 5 oct. 19:06, etc., en 497-499) y «Válida hasta 5/11/2026» (472). También es inventado el contenido de la propuesta de ejemplo (399-403, 573-575). |
| 2 | Jerarquía | 5 | La primera pantalla responde a las tres preguntas. Qué gano: el h1 y la entradilla (382, 385). Qué ve mi cliente: «enlace y un PIN, sin crear cuenta» (385). Qué me cuesta: «Acceso anticipado gratuito. Los precios aún no están decididos» (390), junto a la llamada a la acción. Hay una sola jugada dominante, la hoja con la lectura encima. El resto, disciplinado. |
| 3 | Tells | 4 | Hay uno. Hoja de papel blanca con rotulador amarillo (`--fluor` #ffe45c, la forma irregular rotada en 163-166, y su uso en 406 y 485). Es literalmente «papel con rotulador amarillo como voz de la landing» de defaults.md, y el brief no lo pide. No hay eyebrows, flechas `→`, puntos medios, degradados, vidrio, emojis ni tarjetas idénticas. La numeración 1/2/3 (202-204) está justificada porque es una secuencia. |
| 4 | Tipografía | 4 | Las dos familias son deliberadas: Literata para la lectura y Archivo para la interfaz. La escala es clara (139, 197). La medida está acotada (30–32em en 141, 206 y 314). Las cifras usan `tabular-nums` (234, 239, 241, 248, 287). No hay mayúsculas. Le resto un punto por los textos de 12–13 px en las maquetas y en las acciones del panel (260, 278, 293). |
| 5 | Color | 4 | La paleta está comprometida: tinta marina, neutros entonados en azul (#eef1f7, #d3d9e8), verde para aceptar y rojo para error, cada uno con un significado (79-82). Todo pasa AA. Le resto un punto porque el amarillo es el tell del criterio 3 y además hace dos papeles: marca el «freno» y es el color de selección (107). |
| 6 | Estados y acabado | 4 | Los estados del formulario están en su sitio real aunque ocultos: `#e-email`, `#aviso-envio` con «Reintentar» y `#exito` (638, 651-664). Además se ven en una vitrina al pie, como permite el brief. Hay `hover`, `focus-visible`, `:active` y `disabled` (108, 121-135, 321, 333). Las áreas de pulsación miden 40 px en escritorio y 44 px en táctil (124, 128). Los radios no son concéntricos en escritorio: escena de 24 px con 40 px de padding sobre un panel de 14 px o una hoja de 3 px (88-89, 154). Solo se corrige en móvil (96). |
| 7 | Responsive | 4 | Sin scroll horizontal, medido. El panel se reorganiza con container queries (262-268). En la sección del cliente, el texto va antes que los móviles. El comentario pasa debajo de Inversión (169-175). Le resto un punto porque a 390 px los dos móviles apilados ocupan unos 1.100 px (271: `height: 33.5rem` cada uno). |
| 8 | Movimiento | 3 | Bien: no hay `transition: all` y se respeta `prefers-reduced-motion` (176, 192-194). Mal: hay animación en la carga, el barrido del rotulador y la aparición del comentario (177-178), y el barrido arranca desde `scale: 0 1` (180). Las duraciones son de 300 ms, no menos (183-184). El icono de éxito entra desde `scale: .25` (189). Se animan `background-color` y `color` (121, 224, 330). |

**Total: 31/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | Panel, `pantalla.html:472, 483-487, 497-499` | Hay cifras sin fuente: tiempos del resto de secciones, fechas, horas y dispositivos de las aperturas, y la fecha de validez. | Deja solo lo que da el brief: 3 aperturas, 9 min en total y 4 min 35 s en Inversión. Lo demás va como `[DATO REAL]` o se quita. No hay que inventar otros valores, y hay que avisar a quien escribió el brief. |
| Media | Rotulador, `pantalla.html:163-166, 406, 485` | Es el tell «papel con rotulador amarillo» y el brief no lo justifica. | Cambia el resaltado de Inversión por un recurso de la paleta, por ejemplo un fondo `--mesa-2` con filete de tinta. Si se quiere mantener, hay que justificarlo por escrito. |
| Media | `pantalla.html:176-180` | Anima en la carga y el barrido arranca desde `scale: 0 1`. | Quita `fluor--anim` y `comentario--anim` del hero. Si se quiere conservar, que solo ocurra al interactuar y empiece desde una escala de 0,95 o más con opacidad. |
| Baja | `pantalla.html:183-184, 189` | Las duraciones son de 300 ms y el icono de éxito entra desde `scale: .25`. | Baja a 200–250 ms con `ease-out` y empieza el icono en `scale: .95`. |
| Baja | `pantalla.html:121, 224, 330` | Se animan `background-color`, `border-color` y `color`, cuando la rúbrica solo admite `transform` y `opacity`. | Deja en la transición solo `scale` y que el cambio de color sea instantáneo. |
| Baja | `pantalla.html:88-89, 154, 228, 318` | Los radios no son concéntricos en escritorio: 24 px por fuera, 40 px de padding y 3 o 14 px por dentro. | Aplica en todos los anchos `--r-escena: calc(var(--r-objeto) + var(--pad-escena))`, como ya se hace en móvil (96). |
| Baja | Hoja y móvil, `pantalla.html:399-403, 573-575` | El alcance de la propuesta de ejemplo («Calendario de citas, recordatorios…») no sale del brief. | Mantenlo genérico, como ya se hace con Plazos y Condiciones, o márcalo como ejemplo pendiente. |
| Baja | Móviles a 390 px, `pantalla.html:271` | Los dos móviles apilados ocupan unos 1.100 px. | Por debajo de 60rem, reduce la altura de `.movil`, por ejemplo a 28rem. |

## Tres problemas prioritarios

1. **Cifras inventadas en el panel** (`pantalla.html:472, 483-487, 497-499`): quita o marca como `[DATO REAL]` todos los tiempos, fechas, horas, dispositivos y la validez que no vienen del brief, y deja solo 3 aperturas, 9 min y 4 min 35 s en Inversión.
2. **Tell del rotulador amarillo** (`pantalla.html:163-166, 406, 485`): cambia el resaltado de Inversión por un recurso de la paleta marina, o justifica por escrito por qué se queda.
3. **Animación en la carga desde escala 0** (`pantalla.html:176-180`, con `183-189`): elimina el barrido y la aparición del hero al cargar, y deja el resto de transiciones por debajo de 300 ms, empezando desde una escala de 0,95 o más.