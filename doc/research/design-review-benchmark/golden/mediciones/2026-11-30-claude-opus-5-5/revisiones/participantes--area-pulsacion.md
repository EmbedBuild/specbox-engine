## Revisión: «Participantes de la prueba» (Operate)

**Mediciones confirmadas.** No hay scroll horizontal a ningún ancho: `scrollWidth` es 390 a 390 px y 1440 a 1440 px.

El JSON solo da un hallazgo de área de pulsación, a 390 px. Lo confirmo en el código y está a los dos anchos: la regla de `pantalla.html:311` (`button.btn-pri { height: 22px !important … }`) anula el `min-height: 42px/44px` del sistema. En la captura de 1440 px, «Añadir participante» se ve como una píldora negra baja, de unos 22 px, al lado de botones de 42 px. El brief no justifica nada de esto.

Contraste (calculado con los tokens):
- Cuerpo `#1E2329` sobre blanco: más de 15:1.
- Secundario y placeholder `#59616A`: 6,4:1 sobre blanco y 5,5:1 sobre `#EDEFF1`.
- Oficina `#5B3CC4`: 7,3:1.
- «Pendiente», texto `#1E2329` sobre `#F25C05`: unos 4,8:1.

Todo pasa AA.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy es del producto: «Faltan 25 por verificar», «3 filas del Excel no entraron» con su motivo, «Ver a Iker Valdemoro» en la fila duplicada, el dorsal 21 repetido explicado. Pero añade un **participante inventado**, el dorsal 11 Adrián Sopeña Gil (l. 462-471). De él salen «9 de 129» (l. 392) y «Mostrar los 120 restantes» (l. 541 y 607). También inventa los recuentos de los filtros 11 / 17 / 8 (l. 420-422) y el dato «Pegatina: Se pone al verificar el equipo» (l. 569). |
| 2 | Jerarquía | 4 | A 1440 px las tres preguntas se contestan en segundos. Las categorías van con una tira de unidades gris y naranja, la tabla tiene la columna Box y la píldora «Pendiente», y lo de oficina va marcado en violeta, con un filtro propio. El detalle es sticky. Pega: los pendientes van mezclados por dorsal y la única forma de aislarlos es el filtro. |
| 3 | Tells | 4 | Hay un tell: un borde lateral de color de más de 1 px en la fila seleccionada (`inset 4px 0 0`, l. 173 y 269) y en la categoría pulsada (`inset 3px`, l. 126). No hay eyebrows, degradados, emojis ni flechas, y la cabecera evita los puntos medios del brief. |
| 4 | Tipografía | 4 | La elección es deliberada: Saira Condensed para dorsales y títulos (lenguaje de carreras) y Atkinson Hyperlegible para el texto. La escala es clara (36/24/16/15/14) y hay `tabular-nums` en tabla, ficha y cifras (l. 86 y 179). No usa mayúsculas. Lo que se le puede reprochar es menor: las cabeceras de la tabla van a 14 px en gris y quedan algo débiles bajo la regla de 2 px. |
| 5 | Color | 4 | La paleta está comprometida y cada color tiene un significado: naranja = pendiente (tira y píldora), violeta = oficina, rojo = error, neutros fríos «hormigón». Todo pasa AA. Pega: `.enlace:hover` usa el violeta de oficina como color de hover (l. 237) y mezcla significados. |
| 6 | Estados y acabado | 3 | Los tres estados están bien escritos: un vacío que dice qué hacer, un skeleton y un error con recuperación. Van en vitrina al pie, cosa que el brief permite (no penalizo), y el `#vacio` real existe en su sitio (l. 535). Hay `hover`, `focus-visible`, `:active` y `disabled` (l. 82, 108, 112 y 233-241). Pero la acción principal mide 22 px de alto a los dos anchos (l. 311): incumple los 40 y 44 px y rompe el ritmo de la cabecera. |
| 7 | Responsive | 3 | A 390 px no desborda y la tabla pasa a fichas con un grid con sentido (l. 264-279). Pero el resumen por categorías ocupa unos 620 px y la primera fila de la lista empieza hacia los 1.300 px. Además, «Añadir participante» mide 22 px de alto en táctil. |
| 8 | Movimiento | 4 | No hay `transition: all` ni animación de carga. Las duraciones van de 100 a 150 ms, el `:active` usa `scale .96` y el barrido respeta `prefers-reduced-motion` (l. 247-251). Pegas: transiciona `background-color` con `ease` en lugar de solo `transform`/`opacity` con `ease-out` (l. 107, 125, 141, 155 y 170), también en la fila de una tabla que se usa todo el día, y hay un `@keyframes latido` que no se usa (l. 225). |

**Total: 28/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:462-471`, `392`, `541`, `607` | La fila del dorsal 11, Adrián Sopeña Gil (Supersport, Ducati Panigale V2, box 9), no está en el brief. Arrastra «9 de 129» y «los 120 restantes». | Quitar la fila y dejar «8 de 129» y «Mostrar los 121 restantes». |
| Alta | `pantalla.html:311` (las dos capturas, cabecera) | `button.btn-pri` está forzado a 22 px de alto con `!important`, por debajo de 40 y 44 px. Es la acción principal y queda más pequeña que las secundarias. | Borrar la regla de la l. 311 para que vuelva el `min-height` de 42/44 px de `.btn`. |
| Alta | `pantalla.html:420-422` | Los recuentos «Moto pendiente 11», «Equipo pendiente 17» y «Para oficina 8» no salen del brief, que solo da 25 pendientes por categoría. | Ocultarlos con la clase que ya existe (`.ver.sin-cifras`, l. 164) o poner `[DATO REAL: recuento]`. |
| Media | 390 px, sección `.estado` (l. 296-299) | El resumen por categorías ocupa unos 620 px y la primera fila de la lista cae hacia los 1.300 px. En Operate, la lista va antes que un resumen largo. | A ≤640 px, ocultar `.tira` y poner las 9 categorías (nombre + «faltan N de M») en dos columnas, o colocar `lista` antes que `estado` en `grid-template-areas`. |
| Media | `pantalla.html:569` (detalle, Casco) | «Pegatina: Se pone al verificar el equipo» es una regla de proceso que el brief no da. | Cambiarlo por `[DATO REAL: pegatina del casco]` o «Pendiente». |
| Baja | `pantalla.html:126`, `173`, `269` | El borde lateral de 3 y 4 px que marca la selección es un tell de defaults.md. | Marcar la selección solo con el fondo `--hormigon` y un contorno de 1 px, o justificarlo por escrito. |
| Baja | `pantalla.html:446, 456, 466, 476, 486, 506, 516` | «Nacional» es una deducción: el brief solo da el tipo de licencia en las excepciones (provisional y FFM). | Dejar escrita la justificación (solo se anotan las excepciones) o cambiarlo por `[DATO REAL: tipo de licencia]`. |
| Baja | `pantalla.html:107, 125, 141, 155, 170, 225` | Transiciones de `background-color` con `ease`, también en las filas de la tabla, y un keyframe `latido` muerto. | Pasar a `ease-out` o quitar la transición de las filas, y borrar `@keyframes latido`. |

## Tres problemas prioritarios

1. **`pantalla.html:462-471` (y 392, 541 y 607):** quitar el participante inventado (dorsal 11) y corregir las cifras que salen de él, que pasan a «8 de 129» y «121 restantes».
2. **`pantalla.html:420-422`:** quitar los recuentos 11 / 17 / 8 de los filtros, que no tienen fuente, con `.ver.sin-cifras` o `[DATO REAL]`.
3. **`pantalla.html:311`:** borrar la regla que deja «Añadir participante» en 22 px de alto, para que el botón principal vuelva a 42/44 px a los dos anchos.