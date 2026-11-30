Ya he leído todo; aquí va la revisión.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | La página es de este producto. Los datos del Taller Hermanos Ríos cuadran: las cinco secciones suman 9 min, 4 min 35 s es el 51 % y las barras de las l. 483-487 son proporcionales. Los `[DATO REAL]` están donde pide el brief y no hay testimonios ni logos. Pero hay dos textos que no salen del brief: «Aceptada online por Taller Hermanos Ríos.» (l. 509) y «El segundo intento ha llegado bien.» (l. 695). |
| 2 | Jerarquía | 4 | En la primera pantalla se responde a P1 (el titular y la hoja con «Aquí se frenó»), a P2 («sin crear cuenta», l. 385) y a P3 (l. 390). La pieza dominante es una sola, la hoja anotada, y lo demás está contenido. Fallo: lo que cuesta, la respuesta a P3, va en una nota de 15 px, sans y gris, bajo el CTA (l. 143). |
| 3 | Tells | 4 | Hay un tell: el rotulador amarillo sobre papel como voz de la página (`--fluor` l. 78, `.fluor` l. 163-167, que se usa en el hero l. 406 y en el panel l. 485), junto a la nota manuscrita en cursiva (l. 169). El brief no lo pide. El 1/2/3 de «Cómo funciona» (l. 204) sí está justificado, porque es una secuencia de verdad. No hay eyebrows, flechas, puntos medios, rayas, bordes laterales ni emojis, y los iconos son SVG. El JSON tampoco encuentra nada. |
| 4 | Tipografía | 4 | Combinación pensada: Literata para la voz y Archivo para la interfaz y los datos. La escala es clara, la medida está limitada a 30-32em (l. 141, 314), hay `tabular-nums` en el panel, los tiempos y el PIN (l. 234, 241, 248, 287) y no hay mayúsculas. Pega: las acciones del panel (l. 260) y el texto legal (l. 338) están a 13 px. |
| 5 | Color | 4 | La paleta es tinta azul marino sobre blanco, con neutros entonados en azul (`--mesa`, `--linea`). Cada color tiene un significado: amarillo = dónde se frenó, verde = aceptada, rojo = error o peligro. El contraste es AA, según mi cálculo: `--tinta-2` sobre blanco da ≈6,9:1 y sobre `--mesa` ≈6,1:1, y el error sobre su fondo ≈5,7:1. El borde de los campos da ≈3,6:1. El amarillo cuenta ya como tell en el criterio 3. |
| 6 | Estados y acabado | 4 | Los estados están en su sitio real: `aria-invalid` (l. 322), `.campo__error` (l. 633-648) y el aviso con «Reintentar» dentro del formulario (l. 651-655). Además hay una vitrina de estados al pie, que el brief permite. Están definidos `hover`, `focus-visible`, `:active` y `disabled`. Las áreas de pulsación miden 40 px en escritorio y 44 px en táctil (l. 124, 128). Las sombras tienen desplazamiento y desenfoque. En cambio, los radios no son concéntricos en escritorio: la escena tiene 24 px de radio y 40 px de padding, y el panel interior 14 px (l. 88-89, 151, 228, 318). Solo se corrige por debajo de 47rem (l. 96). |
| 7 | Responsive | 4 | Medido: `scrollWidth` es 390 y 1440, y no sobresale nada. El panel se recoloca con un container query (l. 262-268), la nota del hero pasa debajo de la hoja y las preguntas quedan en una columna. La cabecera que aparece a media página en las dos capturas es la cabecera sticky (l. 115) pintada en la posición de scroll de la captura. Es un artefacto y no lo penalizo. Coste: a 390 px los dos móviles se apilan y alargan la sección unos 1.200 px (l. 270-276). |
| 8 | Movimiento | 3 | `prefers-reduced-motion` se respeta (l. 100, 176, 193) y no hay `transition: all`. Problemas: hay animación en la carga del hero (l. 177-178), el barrido arranca desde `scale: 0 1` (l. 180), el SVG de éxito arranca desde `scale: .25` (l. 189), varias duraciones son de exactamente 300 ms (l. 177, 183, 184) y hay transiciones de color además de transform y opacity (l. 121, 224, 330). |

**Total: 31/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | l. 509, `.aceptacion--hecha` | «Aceptada online por Taller Hermanos Ríos.» no sale del brief. | Sustituirlo por un marcador `[DATO REAL: texto del estado aceptado]`, o dejar solo la etiqueta «Aceptada» del brief. |
| Media | l. 693-696, `#demo-error-ok` | «El segundo intento ha llegado bien.» no sale del brief. | Quitar el bloque o reutilizar los textos del estado «Enviado» que da el brief. |
| Media | l. 78, 163-167, 406, 485 | El rotulador amarillo sobre papel es un default de la lista y es el recurso principal de la página; ni el brief ni la marca lo piden. | Justificarlo por escrito fuera del HTML (es el marcador de «se frenó») o cambiarlo por un fondo de tinta plano, sin trazo irregular ni rotación. |
| Baja | l. 177-181 | La hoja del hero se anima al cargar, con un barrido que arranca desde `scale: 0 1`. | Quitar la animación de carga, o dejarla en opacidad sola y por debajo de 250 ms. |
| Baja | l. 183-184, 189 | Hay transiciones de 300 ms y el icono de éxito arranca desde `scale: .25`. | Bajarlas a 200-250 ms y arrancar desde `scale: .95` con opacidad. |
| Baja | l. 88-89, 96, 151, 317-318 | Los radios no son concéntricos en escritorio (escena 1,5rem frente a objeto 0,875rem con 2,5rem de padding). | Aplicar `--r-escena: calc(var(--r-objeto) + var(--pad-escena))` en todos los anchos, no solo en `max-width:47rem`. |
| Baja | l. 143, 390 | La respuesta a «¿qué me cuesta?» queda en una nota pequeña, gris y sans. | Pasarla a `--tinta` con el tamaño de la entradilla. |
| Baja | l. 121, 224, 330 | Se transicionan `background-color`, `border-color` y `color`, fuera de transform y opacity. | Dejar los cambios de color instantáneos y mantener solo `scale` en `:active`. |

## Tres problemas prioritarios

1. **Textos sin fuente, `pantalla.html:509` y `pantalla.html:695`:** hay que quitar o sustituir por `[DATO REAL]` las dos frases que no salen del brief, porque son el único defecto del criterio 1 y son lo que impide aprobar.
2. **Rotulador amarillo, `pantalla.html:163-167` (en uso en las l. 406 y 485):** hay que justificarlo por escrito o convertirlo en un fondo plano de un solo significado, porque es el único tell y ocupa el centro del hero.
3. **Movimiento de carga, `pantalla.html:176-189`:** hay que quitar la animación al cargar y el arranque desde `scale: 0` y `.25`, y bajar las duraciones de 300 ms, porque es el criterio con la nota más baja.