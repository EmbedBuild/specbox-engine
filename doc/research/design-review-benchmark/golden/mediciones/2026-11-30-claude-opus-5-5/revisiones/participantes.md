| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | El texto es del producto: «Faltan 25 por verificar», motivos de cada fila del Excel, «Carpas Yamaha R7», «Dorsal 21 también en Sportbike (válido)». Pero hay datos que no salen del brief. Sobra una fila inventada: dorsal 11, Adrián Sopeña Gil, Supersport, Ducati Panigale V2 (L461-470). De ella salen dos cifras falsas: «9 de 129» (L391) y «Mostrar los 120 restantes» (L540, L606). Los recuentos de los filtros «Moto pendiente 11», «Equipo pendiente 17» y «Para oficina 8» tampoco tienen fuente (L419-421); en la muestra solo hay 5 filas para oficina. Otros valores sin fuente: la pegatina «Se pone al verificar el equipo» (L568) y la licencia «Nacional» en 6 filas (L445 y siguientes). |
| 2 | Jerarquía | 4 | Las tres preguntas se responden de un vistazo. Pregunta 1: chip naranja «Pendiente» y el box en negrita en la fila. Pregunta 2: marcador violeta y el filtro «Para oficina». Pregunta 3: tiras por categoría con «faltan N de M» (zona superior). A 1440 px la lista empieza hacia y≈520 y el detalle queda al lado; la densidad es buena para Operate. Pega: los avisos de Bruno (39) y Lucía (15) van en gris sin aclarar si requieren algo de oficina. |
| 3 | Tells | 4 | Solo hay uno: un borde lateral de 3-4 px en la fila y la categoría seleccionadas (`inset 3px/4px 0 0`, L126, L173, L269). El JSON da 0 porque es un `box-shadow`. No hay eyebrows, flechas, puntos medios, emojis, métrica héroe ni paleta por defecto. Saira Condensed con Atkinson Hyperlegible es una elección deliberada. |
| 4 | Tipografía | 4 | La escala es clara: h1 36, h2 24, h3 15 y cuerpo 15-16 (L99, L120, L201). Los dorsales van en Saira (L179) y hay `tabular-nums` en tabla, cifras, ficha y hora (L86). No hay mayúsculas. Faltan cifras tabulares en `.fila` y `.excel-sub` (L135, L139), y las cabeceras «Moto verificada» y «Equipo verificado» ocupan dos líneas. |
| 5 | Color | 5 | Hay un color por significado: naranja para pendiente, violeta para oficina, rojo para error y grafito para lo secundario. Las «Fila 46/88/131» en violeta están justificadas, porque el brief incluye la fila que no entró en la pregunta 2. Contrastes: grafito sobre blanco ≈6,2:1, violeta ≈7,3:1, asfalto sobre naranja ≈4,8:1 y el placeholder usa grafito (L106). Todo pasa AA. |
| 6 | Estados y acabado | 4 | El vacío enseña qué hacer y el error ofrece recuperación. El skeleton no es un spinner. Vacío, skeleton y error están en una vitrina, pero el brief lo permite («bloque de demostración»), así que no lo penalizo; el vacío además existe en su sitio real (L534). Hay `hover`, `focus-visible`, `:active` y `disabled` (L82, L108, L112, L166, L233-241). Defecto: las barras de categoría son botones de 28 px de alto en escritorio (L125), por debajo de 40 px. |
| 7 | Responsive | 3 | Sin scroll horizontal: `scrollWidth` es 390 a 390 px y 1440 a 1440 px (lo confirman el JSON y la captura). La tabla se convierte en fichas con sentido (L264-279) y la cabecera se reordena bien. Pero a 390 px el resumen de categorías ocupa unos 630 px en dos líneas por categoría (L296-299). La primera fila aparece hacia y≈1340, más de una pantalla de scroll antes de poder trabajar. |
| 8 | Movimiento | 4 | No hay `transition: all`. `scale` dura 150 ms con curva de salida (L71, L107) y el barrido del skeleton se desactiva con `prefers-reduced-motion` (L247-251). En contra: transiciones de `background-color` en filas de tabla, que se usan cien veces al día (L170, L268), con `ease` genérico; y un `@keyframes latido` muerto (L225). |

**Total: 30/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | L461-470; L391; L540 y L606 | La fila del dorsal 11 (Adrián Sopeña Gil) no está en el brief, y por ella la lista dice «9 de 129» y «120 restantes». | Borrar la fila y poner «8 de 129» y «Mostrar los 121 restantes». |
| Alta | L419-421 | Los recuentos 11, 17 y 8 de los filtros no tienen fuente: el brief solo da 25 pendientes por categoría. | Quitar las cifras de esos tres chips (ya existe `.ver.sin-cifras`, L164) o marcarlas `[DATO REAL: …]`. Mantener «Todos 129». |
| Media | L296-299 (390 px) | Unos 630 px de resumen antes de la lista; la primera fila cae hacia y≈1340. | A ≤640 px, poner nombre, tira y cifra en una sola línea por categoría (o tira más corta a la derecha) para bajar el resumen a unos 300 px. |
| Media | L125 `.cat` | Las barras de categoría pulsables miden 28 px de alto en escritorio, por debajo de 40 px. | Subir `min-height` a 40 px. |
| Baja | L568 | «Pegatina: Se pone al verificar el equipo» es una regla inventada; el brief no da el estado de la pegatina del casco de Mateo. | Sustituirlo por `[DATO REAL: pegatina del casco]`. |
| Baja | L445, 455, 465, 475, 485, 505, 515 | El brief no da «Nacional» como tipo de licencia; está deducido de que no haya aviso. | Marcarlo como dato pendiente o justificar por escrito la deducción. |
| Baja | L126, L173, L269 | Borde lateral de 3-4 px como marca de selección (tell). | Dejar solo el fondo `--hormigon` para la selección o reducir la marca a 1 px. |
| Baja | L170, L268, L225 | Hay transiciones de color en las filas, que se usan con mucha frecuencia, y un keyframe muerto. | Quitar la `transition` de `td` y `tr` y borrar `@keyframes latido`. |

## Tres problemas prioritarios

1. **Fila inventada** (L461-470, L391, L540, L606): borrar al dorsal 11 y corregir la cuenta a «8 de 129» y el botón a «121 restantes», para que todo lo visible salga del brief.
2. **Recuentos sin fuente en los filtros** (L419-421): quitar o marcar como `[DATO REAL]` los números 11, 17 y 8 de «Moto pendiente», «Equipo pendiente» y «Para oficina».
3. **Lista primero a 390 px** (L296-299): poner cada categoría en una sola línea para que la primera fila aparezca en la primera pantalla y no hacia los 1340 px.