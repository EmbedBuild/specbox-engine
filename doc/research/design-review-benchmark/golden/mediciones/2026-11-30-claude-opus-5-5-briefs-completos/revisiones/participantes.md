## Revisión: «Participantes de la prueba» (PaddockManager · Navarra I)

He comprobado las mediciones del JSON en las capturas y en el código:
- **Desbordamiento:** no hay. `scrollWidth` es 390 a 390 px y 1440 a 1440 px.
- **Hallazgos automáticos:** el JSON trae 0 en todas las reglas.
- **Contraste:** lo he calculado a mano.
  - «Pendiente», texto `#1E2329` sobre `#F25C05`: 4,86:1, pasa AA.
  - Gris secundario `#59616A`: unos 6,2:1 sobre blanco y unos 5,4:1 sobre `#EDEFF1`, pasa.
  - Violeta `#5B3CC4` sobre blanco: más de 7:1, pasa.
- **Estados en vitrina:** el brief permite poner vacío, carga y error «al pie o en un bloque de demostración», así que no lo penalizo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La pantalla está pensada para este producto: tiras por categoría, «Carpas Paddock», «FFM (Francia)», el dorsal 21 repetido como válido y las filas del Excel con su acción. Pero hay datos que no salen de los «Datos reales de ejemplo» del brief, que traen 8 participantes. Son una **9.ª fila, Adrián Sopeña Gil, dorsal 11, Supersport** (`pantalla.html:461-470`), y los **recuentos de filtro 11 / 17 / 8** (`:419-421`). Con los datos del brief solo se pueden contar 3, 4 y 5 en las filas de ejemplo. Además, «Pegatina: Se pone al verificar el equipo» (`:568`) es una regla de proceso que el brief no da. La sección «parte por parte» del brief los recoge, pero solo describe lo que ya está en la pantalla, no les da origen. |
| 2 | Jerarquía | 4 | Las tres preguntas se responden en segundos. Para la 1, insignias naranjas de «Pendiente», la columna Box en negrita y los chips «Moto/Equipo pendiente». Para la 2, el violeta «Para oficina» y el panel de filas del Excel. Para la 3, las tiras por categoría. La densidad es correcta para Operate. A 1440 px la lista empieza a unos 520 px, porque el resumen y el panel del Excel ocupan bien la primera franja. |
| 3 | Tells | 4 | Encuentro uno: **barra lateral de más de 1 px** en la fila seleccionada (`inset 4px`, `:173` y `:269`) y en la categoría pulsada (`inset 3px`, `:126`). No hay eyebrows, `→`, puntos medios, emojis, degradados de adorno ni métrica héroe. |
| 4 | Tipografía | 4 | Pareja deliberada: Saira Condensed para cifras y titulares, que encaja con el mundo de los dorsales, y Atkinson Hyperlegible para el texto. Escala clara y `tabular-nums` en tabla, cuentas, cifras y ficha (`:86`, `:179`). No hay mayúsculas innecesarias. Un reproche: el cero tachado de Atkinson se lee como «Ø» en los modelos y categorías («CBR1ØØØRR-R», «Supersport 3ØØ» en la captura de 1440). |
| 5 | Color | 4 | Cada color tiene un significado: naranja para pendiente, violeta para oficina, rojo para error y gris para verificado. Los neutros tienen un matiz frío asfalto/hormigón coherente y todo pasa AA. El violeta de «Fila 46/88/131» (`:139`) cabe en el significado «oficina», aunque no se dice en ningún sitio. |
| 6 | Estados y acabado | 4 | Los tres estados existen: vacío que enseña qué hacer, skeleton y error con recuperación (`:589-619`). El vacío también está en su sitio real, oculto (`:534`). `focus-visible`, `hover`, `:active` y `disabled` están definidos (`:82`, `:108`, `:112`, `:166`, `:233-241`). Fallo medible: los botones de categoría miden **28 px** en escritorio (`.cat min-height: 28px`, `:125`), por debajo de los 40 px. |
| 7 | Responsive | 3 | No hay scroll horizontal y la tabla pasa a tarjetas con etiquetas (`:261-280`). Pero a 390 px el resumen de categorías ocupa unos 650 px y **la primera fila aparece hacia los 1.340 px**, dos pantallas más abajo. Es justo el caso de «resumen largo antes de la lista» que la rúbrica penaliza en Operate. El detalle queda detrás de las 9 tarjetas, aunque tiene «Volver a la lista». |
| 8 | Movimiento | 3 | Hay `transition: background-color 100ms ease` en las celdas de la tabla (`:170`, `:268`), que se usan cientos de veces al día. También en botones, chips y categorías (`:107`, `:125`, `:155`), con una propiedad que no es `transform` ni `opacity` y con `ease` en vez de `ease-out`. El `scale` de `:active` es correcto (150 ms, ease-out). El bucle del skeleton respeta `prefers-reduced-motion` (`:248`). `@keyframes latido` (`:225`) no se usa. |

**Total: 29/40 · Veredicto: Needs changes**

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | `pantalla.html:461-470`, `:391`, `:540` | La 9.ª fila (Adrián Sopeña Gil, dorsal 11) no está en los datos del brief, y de ella salen «9 de 129» y «Mostrar los 120 restantes». | Quitar la fila y dejar «8 de 129» y «Mostrar los 121 restantes». |
| Media | `:418-421` | Los recuentos de los chips 11 / 17 / 8 no salen de ningún dato del brief. Es el caso que la rúbrica cita como penalizado. | Ocultarlos con la clase que ya existe, `.ver.sin-cifras` (`:164`), o mostrar `[DATO REAL: nº con moto pendiente]` y avisar. |
| Media | Captura de 390 px; `:296-299` | Unos 650 px de resumen antes de la lista: la primera tarjeta queda hacia los 1.340 px. | A 640 px o menos, ocultar `.tira` y poner las categorías en dos columnas de nombre y cifra, para que el resumen baje a unos 200 px. |
| Media | `:125` | `.cat` mide 28 px de alto en escritorio, por debajo del mínimo de 40 px. | `min-height: 40px` en `.cat`, o ampliar el área de pulsación sin solapar filas vecinas. |
| Baja | `:170`, `:268`, `:107`, `:155`, `:125` | Transiciones de `background-color` con `ease` en filas de tabla de alta frecuencia y en controles. | Quitar la transición de `td` y `tr`. En el resto, cambio instantáneo o solo `opacity`/`transform` con `ease-out`. |
| Baja | `:568` | «Se pone al verificar el equipo» es una regla inventada. El brief no da el estado de la pegatina del casco de Mateo. | Sustituirla por `[DATO REAL: pegatina del casco]`. |
| Baja | `:126`, `:173`, `:269` | Barra lateral de 3–4 px como indicador de selección (tell). | Marcar la selección solo con fondo y `aria-current`, o justificarlo por escrito como indicador de fila activa. |
| Baja | `:225`, `:249` | Código muerto: `@keyframes latido` y `.esq { animation: none }` sobre una animación que no existe. | Borrar las dos reglas. |

## Tres problemas prioritarios

1. **Datos sin fuente** (`pantalla.html:461-470` y `:418-421`): quitar la fila de Adrián Sopeña Gil y ocultar o marcar como `[DATO REAL]` los recuentos 11 / 17 / 8 de los chips, ajustando «8 de 129» y «121 restantes».
2. **Lista enterrada en móvil** (`@media (max-width: 640px)`, `:296-299`): compactar el resumen por categorías, sin tiras y en dos columnas, para que la primera fila de participantes quede dentro de la primera pantalla y media.
3. **Movimiento y área de pulsación** (`:125` y `:170`): subir `.cat` a 40 px de alto y quitar las transiciones de `background-color` de las filas de la tabla y de los controles.