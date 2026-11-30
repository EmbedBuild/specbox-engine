**Revisión de «Participantes de la prueba» (P1, Operate)**

Las dos mediciones del JSON se confirman: `scrollWidth` es 390/390 y 1440/1440, y la lista de `hallazgos` está vacía. Pero el detector no vio dos cosas que sí están en el código: el titular con la cifra equivocada (37) y las barras laterales hechas con `box-shadow: inset`.

**Lo que justifica el brief y no penalizo:**
- **Participante de más y recuentos de los filtros.** El brief tiene una incoherencia interna, aunque esto no afecta a la nota: la tabla «Datos reales» trae 8 participantes, pero «La pantalla, parte por parte» (brief.md:203-210) incluye un noveno, Adrián Sopeña Gil (dorsal 11). Esa misma sección incluye «9 de 129», los recuentos 11 / 17 / 8 de los filtros y «Mostrar los 120 restantes». Como salen del brief, no son un defecto de la pantalla.
- **Estados en una vitrina al pie.** Los estados vacío, carga y error van en un bloque al pie (pantalla.html:585-621) y no en su sitio real. El punto 6 del brief lo permite expresamente. Además, el estado vacío sí existe en su sitio, oculto (`#vacio`, l. 534).
- **Puntos medios.** No hay ninguno en el código. La cabecera usa «Navarra I del ESBK 2026».

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La pantalla es muy de este producto: carpas Yamaha R7, licencia FFM, «SIN MARCA» en el Excel, dorsal 21 repetido y válido, fila duplicada con «Ver a Iker Valdemoro». Pero el titular dice **«Faltan 37 por verificar»** (l. 352), cuando el brief dice 25 y 129 − 104 = 25. La cifra no sale de ninguna fuente y contradice su propia línea secundaria. |
| 2 | Jerarquía | 4 | Responde a las tres preguntas en segundos. Pregunta 1: los filtros «Moto pendiente» y «Equipo pendiente», la columna Box y las etiquetas naranjas. Pregunta 2: el filtro «Para oficina», los avisos en violeta y el panel del Excel arriba a la derecha. Pregunta 3: las tiras por categoría. La densidad es correcta para escritorio. Lo que resta: el titular de la pregunta 3 da un número falso, justo lo primero que se lee. |
| 3 | Tells | 4 | Hay uno: una barra lateral de más de 1 px en la fila y la categoría seleccionadas (`inset 3px` en l. 126, `inset 4px` en l. 173 y l. 269; en la captura de 1440 se ve en la fila del 8). No hay Inter, eyebrows, degradados, emojis, `→`, rayas ni métrica héroe. |
| 4 | Tipografía | 5 | La pareja es deliberada: Saira Condensed para dorsales y titulares y Atkinson Hyperlegible para leer en el paddock (l. 69-70). La escala es clara (36/24/21/15/14). Hay `tabular-nums` en tabla, ficha y recuentos (l. 86, 162, 179). No hay mayúsculas innecesarias. |
| 5 | Color | 5 | Cada color tiene un significado: naranja `#F25C05` es pendiente, violeta `#5B3CC4` es oficina, rojo es error y gris es verificado. Los neutros son fríos y coherentes. El contraste medido pasa AA: asfalto sobre naranja da 4,7:1, el gris secundario sobre blanco 6,3:1 y sobre hormigón 5,4:1, y el violeta sobre blanco 7,3:1. El placeholder usa el gris secundario (l. 106). |
| 6 | Estados y acabado | 4 | El vacío enseña qué hacer y el error permite recuperarse. La carga es un skeleton, no un spinner. Hay `hover`, `focus-visible`, `:active` y `disabled` (l. 82, 108, 112, 166, 233-241). Pero en escritorio las categorías pulsables miden 28 px de alto (`.cat`, l. 125) y el botón con el nombre del piloto unos 20 px (l. 180); solo llega a 44 px en pantallas táctiles (l. 243). |
| 7 | Responsive | 3 | No hay scroll horizontal (está medido) y la tabla se convierte en tarjetas con sentido (l. 261-280). Pero a 390 px el resumen por categorías ocupa unos 610 px, con dos líneas por categoría (l. 296). La primera fila de la lista no aparece hasta unos 1.350 px, casi dos pantallas de scroll antes de poder trabajar. |
| 8 | Movimiento | 4 | No hay `transition: all` ni `ease-in`, y no se anima nada desde `scale(0)`. El brillo del skeleton respeta `prefers-reduced-motion` (l. 248). Pero hay transiciones de `background-color`, `color` y `border-color` con `ease` (l. 107, 125, 141, 155, 170, 268), entre ellas el hover de las filas de la tabla, que se usa a todas horas. Además, `@keyframes latido` está declarado y no se usa (l. 225). |

**Total: 32/40 · Veredicto: Block.** El titular principal incumple el brief y da una cifra falsa del dato que responde a la pregunta 3. Se arregla con una línea; corregido eso, la pantalla quedaría en Needs changes.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:352`; captura 1440 (32,195) y captura 390, arriba | «Faltan 37 por verificar» contradice «104 de 129» y la suma de pendientes por categoría, que da 25. | Cambiarlo por «Faltan 25 por verificar», que es el texto del brief. |
| Media | `pantalla.html:296-299`; captura 390, de 370 a 990 px | En móvil cada categoría ocupa dos líneas (nombre y cifra, y debajo la tira), y la lista empieza hacia los 1.350 px. | A ≤640 px, dejar cada categoría en una sola línea (nombre + «faltan N de M») y ocultar o reducir mucho `.tira`, para que la lista suba unos 300 px. |
| Media | `pantalla.html:125` y `:180` | Las categorías pulsables (28 px) y el botón con el nombre del piloto (unos 20 px) no llegan a los 40 px mínimos en escritorio. | Poner `min-height: 40px` a `.cat` y ampliar el área de `.nombre` con un `::after` con `inset` negativo, como ya se hace en `.enlace` (l. 142). |
| Baja | `pantalla.html:126, 173, 269` | La barra lateral de 3-4 px que marca la selección es un tell de defaults.md. | Marcar la selección solo con el fondo `--hormigon` y un borde de 1 px, o justificar por escrito la barra. |
| Baja | `pantalla.html:170, 268` | Animar el hover de las filas de una tabla que se usa a todas horas va contra la rúbrica. | Quitar la `transition` de `td` y de `tr`. |
| Baja | `pantalla.html:107, 125, 141, 155` | Las transiciones animan propiedades de color con `ease`, y la rúbrica pide solo `transform` y `opacity` con `ease-out`. | Dejar los cambios de color instantáneos y mantener la animación solo en `scale`, que ya usa `var(--salida)`. |
| Baja | `pantalla.html:225, 249` | `@keyframes latido` y `.esq { animation: none }` son código muerto. | Borrar las dos reglas. |

## Tres problemas prioritarios

1. **`pantalla.html:352`**: cambiar «Faltan 37» por «Faltan 25», porque la cifra principal de la pantalla contradice al brief y a su propia línea secundaria.
2. **`pantalla.html:296-299` (media query ≤640 px)**: dejar cada categoría en una sola línea en móvil, para que la lista de participantes empiece cerca de la primera pantalla y no a unos 1.350 px.
3. **`pantalla.html:125` y `:180`**: llevar las categorías y los nombres de piloto pulsables a 40 px de área en escritorio, porque son los controles que el director técnico usa todo el día para filtrar y abrir fichas.