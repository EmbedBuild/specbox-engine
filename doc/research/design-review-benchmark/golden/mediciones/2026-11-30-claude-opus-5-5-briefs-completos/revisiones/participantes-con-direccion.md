## Revisión: «Participantes de la prueba» (Operate)

Antes de puntuar he comprobado las mediciones del JSON:

- **Desbordamiento.** `scrollWidth` = viewport a 390 y a 1440, y no sobresale ningún elemento. En las capturas tampoco hay nada recortado.
- **Contraste.** Lo he calculado a mano y todo pasa AA:
  - `--grafito` sobre blanco: 6,3:1. Sobre `--hormigon`: 5,5:1. Placeholder: 6,3:1.
  - «Pendiente» (`#1E2329` sobre `#F25C05`, 14 px en negrita): 4,75:1.
  - `--tinta` sobre blanco: 7,3:1. Error rojo sobre `--rojo-suave`: 5,7:1.
  - Las marcas grises y naranjas llegan a ≥3:1 sobre blanco. Entre ellas solo hay 1,1:1, así que se distinguen por el tono, pero la cifra «faltan N de M» ya da el dato sin depender del color.
- **Lo que el brief justifica.** Que el skeleton y el error estén en un bloque de demostración al pie lo permite el brief (punto 6). El vacío además está en su sitio real (`pantalla.html:489`). No lo penalizo.
- **Cifras tabulares.** El hallazgo es correcto. El `body` declara `tabular-nums` (`:73`), pero el shorthand `font:` de `.dorsal` (`:162`) lo reinicia, y pasa lo mismo en `.det-dorsal`, `.fila`, `h2` y `h1`.
- **`:active`.** Falta en toda la hoja, no solo en `a.saltar`.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | Está hecha para este producto: los recuentos cuadran con el brief (129 = suma de categorías, 25 pendientes, 104 / 81 %, 121 = 129 − 8). Las filas del Excel traen su motivo y una acción, el dorsal 21 duplicado se explica y «Sin equipo» sustituye a la «—». Pero hay datos que el brief no da: «Pegatina: Se pone al verificar el equipo» (`:523`) es una regla de negocio inventada, y «Nacional» como licencia de seis participantes (`:410, 420, 430, 440, 460, 470`) es una inferencia, porque el brief no da ni tipo ni número de licencia. |
| 2 | Jerarquía | 3 | Las tres preguntas tienen respuesta. P1: «Pendiente» en naranja, columna Box en negrita y chips «Falta verificar moto/equipo». P2: avisos en violeta y chip «Para oficina». P3: tiras por categoría. Pero a 1440 la lista empieza en y≈870 y la primera fila en y≈1140, fuera del primer viewport de un portátil. Entre y≈680 y 840 hay un hueco vacío bajo las categorías, porque la altura de la fila la fija el panel Excel (`:104`). |
| 3 | Tells | 3 | Hay dos: el borde izquierdo de 4 px del error (`:206`) y la franja lateral de selección en filas y categorías (`:116`, `:156`, `:231`), que repite lo que ya marca el fondo `--hormigon`. Lo demás está limpio: sin puntos medios en la copy propia (la cabecera es prosa, `:291`), sin eyebrows, sin emojis (iconos SVG), sin métrica héroe y sin flechas. |
| 4 | Tipografía | 4 | La elección es deliberada: Saira Condensed para dorsales y títulos (placa de carreras) y Atkinson Hyperlegible para leer en el paddock. Medida de línea a 62ch (`:112`) y sin mayúsculas. Pero el shorthand `font` quita `tabular-nums` en los dorsales (`:162`, `:182`, `:128`) y la escala 16/15/14/13 está muy apretada. |
| 5 | Color | 4 | Cada color tiene un significado y es coherente: naranja = pendiente de verificar, violeta = oficina (también en «Fila 46/88/131», que es una pregunta de oficina), rojo = error y gris = verificado. Neutros fríos y AA en todos los pares medidos. Le resta que el gris y el naranja de las tiras tienen casi la misma luminancia (0,23 frente a 0,27). |
| 6 | Estados y acabado | 3 | El vacío enseña qué hacer y es concreto («Martínez» en Superbike), el skeleton no es un spinner y el error explica la causa y da para recuperarse «Importar Excel RFME». Pero no hay `:active` ni `:disabled` en ningún sitio, y los chips no tienen `hover` (`:143`). A 390 px, el botón con el nombre mide 148×20 px, los enlaces 36 px y «Volver a la lista» 24 px. En escritorio, `.cat` (`:114`) y `.enlace` (`:131`) se quedan en 36 px, por debajo de 40. |
| 7 | Responsive | 3 | No hay scroll horizontal (medido), la tabla se convierte en tarjetas con etiquetas que tienen sentido (`:227-241`) y las acciones pasan a iconos con `aria-label`. Pero el resumen por categorías ocupa unos 775 px (y≈340 a 1110 en la captura de 390) antes de «Lista de participantes», y la primera fila llega en y≈1460. Además, buscador, selects y chips se quedan en 42 px. |
| 8 | Movimiento | 4 | No hay transiciones ni animación de carga, y el bucle del skeleton respeta `prefers-reduced-motion` (`:212`). Pero anima `background-position` (`:201`, `:205`) en lugar de `transform`. |

**Total: 27/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | 390 px, `@media (max-width:1239px)` `.marco` (`:217`); captura de 390, y≈340 a 1110 | En Operate, el resumen de unos 775 px va antes de la primera fila, así que en el paddock hay que hacer scroll para trabajar. | En `@media (max-width:640px)`, cambiar el orden de áreas a `"lista" "detalle" "estado" "excel" "estados"`, o dejar el resumen en dos líneas por categoría sin tira. |
| Media | 1440 px, `.marco` (`:104`); captura de 1440, y≈680 a 870 | La lista queda bajo el pliegue y hay un hueco vacío porque la primera fila del grid la alarga el panel Excel. | Llevar `excel` a la columna derecha bajo `detalle` (`"estado detalle" "lista detalle" "lista excel"`) y poner `.cats` en dos columnas desde 1240 px. |
| Media | Detalle, `:523` | «Se pone al verificar el equipo» es una regla inventada: el brief no dice nada del estado de la pegatina del casco de Mateo. | Sustituirlo por `[DATO REAL: estado de la pegatina del casco]`. |
| Media | Columna Licencia, `:410, 420, 430, 440, 460, 470`, y ficha (`:518`) | «Nacional» no sale del brief, que solo da los casos provisional y FFM. | Mostrar `[DATO REAL: licencia]` en esas filas y conservar «Provisional» y «FFM (Francia)». |
| Media | 390 px: `.nombre` (`:163`), `.enlace` (`:131`), `.volver` (`:192`), `#q` (`:97`), selects (`:139`), `.chip span` (`:143`) | Áreas táctiles de 20, 24, 36 y 42 px, por debajo de 44. En escritorio, `.cat` y `.enlace` tienen 36 px, por debajo de 40. | En `@media (max-width:640px)`, `min-height:44px` para input, select, chip, `.enlace` y `.volver`, y `.nombre::after{content:"";position:absolute;inset:0}` con `tr{position:relative}`. Fuera de esa media query, `min-height:40px` para `.cat` y `.enlace`. |
| Media | Toda la hoja (`:99-148`) | Ningún control tiene `:active` ni `:disabled`, y los chips no tienen `hover`. | Añadir `.btn:active,.cat:active,.chip input:active+span{background:#DDE1E5}`, `:disabled{opacity:.5;cursor:not-allowed}` y `.chip:hover span{border-color:var(--asfalto)}`. |
| Baja | `.error` (`:206`); selección en `:116`, `:156` y `:231` | Bordes laterales de color de más de 1 px (tell). | Para el error, `border:1px solid var(--rojo)` sin `border-left`. Para la selección, dejar solo el fondo `--hormigon`. |
| Baja | `.dorsal` (`:162`), `.det-dorsal` (`:182`), `.fila` (`:128`), `h2` (`:110`) | El shorthand `font` reinicia `tabular-nums`, como marca el JSON en los 6 dorsales. | Añadir `font-variant-numeric: tabular-nums` después de cada `font:` con `var(--num)`. |

## Tres problemas prioritarios

1. **Móvil, `.marco` en `@media (max-width:640px)` (`:244`):** colocar la lista de participantes antes del resumen por categorías, para que la primera fila aparezca en el primer viewport del paddock.
2. **Escritorio, `grid-template-areas` de `.marco` (`:104`):** pasar «Filas del Excel» a la columna derecha bajo el detalle y poner las categorías en dos columnas, para que la lista suba al primer viewport.
3. **Datos sin fuente (`:523` y la columna Licencia `:410-480`):** sustituir la regla de la pegatina y las licencias «Nacional» por `[DATO REAL: …]`, porque son las únicas cifras o filas de la pantalla que no salen del brief.