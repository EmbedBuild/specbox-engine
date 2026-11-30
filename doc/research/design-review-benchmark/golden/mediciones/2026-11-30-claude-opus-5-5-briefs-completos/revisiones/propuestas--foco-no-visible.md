## Revisión: landing de «Propuestas» (Persuade)

**Mediciones confirmadas:** el `scrollWidth` es 390/390 y 1440/1440, así que no hay desbordamiento ni elementos que sobresalgan. El JSON no trae ningún hallazgo. Lo he comprobado en el código y las capturas, y encuentro defectos que el detector no ve (se detallan abajo).

**Nota sobre las capturas:** la cabecera aparece en mitad del titular a 1440 (unos 250 px) y en mitad de la página a 390. No es un defecto de la pantalla: la cabecera es `position:sticky` (`pantalla.html:115`) y la captura de página completa la pinta en la posición del scroll. No la penalizo.

**Contraste de los pares reales, calculado:**
- `--tinta-2` (#4e5880) sobre blanco: unos 6,9:1. Sobre `--mesa`: unos 6,1:1.
- Rojo de error (#b42318) sobre su fondo: unos 5,7:1.
- Borde de los campos (#7d85a6) sobre blanco: unos 3,6:1, que cumple el mínimo de 3:1 para elementos que no son texto.
- No hay placeholders.

**Cifras:** las del panel salen del brief y cuadran. 65 + 130 + 275 + 50 + 20 s suman 9 min, y las barras son proporcionales a 4 min 35 s (`--v:.236`, `.473`, `1`, `.182`, `.073`). El 5 de octubre de 2026 cae en lunes.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | El contenido es del producto de punta a punta: Taller Hermanos Ríos, 4.800 €, freno de 4 min 35 s en Inversión, PIN por WhatsApp o teléfono, `[DATO REAL]` donde toca (599, 603, 659). No hay testimonios ni logos. Hay dos textos que no salen del brief: «Aceptada online por Taller Hermanos Ríos.» (510) y «El segundo intento ha llegado bien.» (696). |
| 2 | Jerarquía | 4 | La primera pantalla responde a las tres preguntas: qué gano (entradilla, 386), qué ve el cliente (enlace y PIN, sin cuenta) y qué cuesta (nota de gratuidad, 391). Tiene una sola jugada dominante, la propuesta con su lectura encima. Lo que se le puede reprochar: a 390 los dos móviles apilados ocupan unos 1.100 px y la página llega a 8.677 px. |
| 3 | Tells | 4 | Hay uno: «papel con rotulador amarillo» (`--fluor` en 78, `.fluor` en 163-167, usado en 407 y 486, y también en `::selection` en 107). Marca el freno con un solo significado, pero es justo el default que se vio dos veces en UC-9001 y nadie lo ha justificado por escrito. No aparecen eyebrows, flechas, puntos medios ni rayas. Los números 1/2/3 (204) están justificados porque es una secuencia de tres pasos que pide el brief. |
| 4 | Tipografía | 4 | Pareja deliberada: Literata para la voz y las anotaciones en cursiva, Archivo para la interfaz. La escala es clara, la medida está limitada (`max-width:30em`, 141 y 206) y no hay mayúsculas. Hay `tabular-nums` en el panel, la lectura, las aperturas y el PIN (171, 234, 241, 248, 287). El reproche es menor: las mayúsculas del móvil (278, 293) y algunas etiquetas del panel bajan a 12-13 px. |
| 5 | Color | 4 | Paleta comprometida: tinta azul marino, neutros con matiz azul (`--mesa`, `--linea`), verde solo para aceptar y rojo solo para error o peligro. Cumple AA según las mediciones de arriba. El amarillo pierde exclusividad porque también se usa en `::selection` (107). |
| 6 | Estados y acabado | 2 | **El botón principal del formulario no tiene foco visible:** `#enviar:focus, #enviar:focus-visible { outline:none !important; box-shadow:none !important }` (358). El resto está bien resuelto: el error inline y el aviso con reintento están en su sitio real (634-656) y además en la vitrina. Las áreas de pulsación miden 40 px en escritorio y 44 px en táctil (124, 128, 330). Los radios no son concéntricos en escritorio: escena de 1.5rem con padding de 2.5rem e interior de .875rem (88-89, 151, 228, 317-318). |
| 7 | Responsive | 4 | No hay scroll horizontal a ninguno de los dos anchos. El panel se reorganiza con container query (262-268), la cabecera es usable a 390 (119) y el CTA queda dentro del primer viewport. Lo único reprochable es la altura de los móviles apilados (271). |
| 8 | Movimiento | 3 | Bien: no hay `transition: all`, se animan `scale`, `translate` y `opacity`, se usa ease-out, y `prefers-reduced-motion` está gestionado (100, 176, 192). Mal: hay animación en la carga de la página (177-178) y el resaltado crece desde `scale:0 1` (180). El icono de éxito arranca en `scale:.25` (189). Las duraciones de .3s más un retardo de .08s (183-184) se van por encima de 300 ms. |

**Total: 29/40 · Veredicto: Block**

El bloqueo se debe solo a la línea 358: quita el foco visible del CTA del formulario, y el brief exige «foco visible». Se arregla borrando una línea. Sin ella, la pantalla quedaría en Needs changes.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:358` | La regla anula el `outline` y la sombra del foco en `#enviar`, el botón de envío del formulario. Incumple el «foco visible» del brief. | Borrar la regla para que se aplique el `:focus-visible` global de la línea 108. |
| Media | `pantalla.html:176-180` | La animación `barrido` y la de `.comentario--anim` se disparan al cargar la página, y el resaltado crece desde `scale:0 1`. | Quitarlas y dejar el resaltado y la anotación pintados desde el inicio. Si se mantiene alguna, que entre solo con opacidad o desde `0.95` o más. |
| Media | `pantalla.html:78, 107, 163-167, 407, 486` | Es el tell de rotulador amarillo y no tiene justificación escrita. Además se diluye su significado al usarlo en `::selection`. | Justificarlo por escrito como marca exclusiva del «aquí se frenó» y sacar `--fluor` de `::selection`, o sustituir el recurso. |
| Media | `pantalla.html:510` | «Aceptada online por Taller Hermanos Ríos.» no sale del brief. | Usar un texto que derive literalmente del brief o marcarlo como `[DATO REAL: texto del estado aceptada]`. |
| Baja | `pantalla.html:694-697` | «El segundo intento ha llegado bien.» es un estado y una copy que no pide el brief. | Eliminar el bloque `#demo-error-ok` o reutilizar el mensaje de «Enviado» del brief. |
| Baja | `pantalla.html:183-184, 189` | Las transiciones de .3s más un retardo de .08s pasan de 300 ms, y el icono parte de `scale:.25`. | Bajar a unos 200 ms, sin retardo, y empezar en `scale:.95` como mínimo. |
| Baja | `pantalla.html:88-89, 151, 228, 317-318` | En escritorio el radio exterior (1.5rem) no equivale al interior más el padding (.875rem + 2.5rem). | Aplicar también por encima de 47rem la fórmula que ya existe en la línea 96: `--r-escena: calc(var(--r-objeto) + var(--pad-escena))`. |
| Baja | `pantalla.html:271-277` | A 390 los dos móviles apilados suman unos 1.100 px de maqueta. | Por debajo de 60rem, reducir la altura de `.movil` o ponerlos lado a lado a escala. Es un ajuste de CSS, no un rediseño. |

## Tres problemas prioritarios

1. **`pantalla.html:358`:** borrar la regla que anula el foco de `#enviar`, para que el CTA del formulario tenga foco visible y la pantalla deje de incumplir el brief.
2. **`pantalla.html:176-180` y `189`:** quitar las animaciones de carga y el crecimiento desde `scale(0)` y desde `.25`, y dejar el resaltado y la anotación estáticos (o, como mucho, con un fundido corto con ease-out).
3. **`pantalla.html:510` y `694-697`:** sustituir las dos frases sin fuente por texto del brief o un marcador `[DATO REAL]`, y ya no quedará ningún texto inventado.