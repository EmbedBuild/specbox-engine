## Revisión: Reservas (SpecBox Cloud, Operate)

Antes de puntuar comprobé las mediciones. Ninguno de los dos anchos tiene scroll horizontal: `scrollWidth` da 390 a 390 px y 1440 a 1440 px. Los hallazgos de contraste y de área de pulsación del JSON se confirman en el código. La marca «Acme» está en el brief, así que no la cuento como tell. Lo mismo vale para «· 3 reservas», que es texto literal del brief.

En la captura de 390 px, la barra de pestañas inferior aparece encima de la primera tarjeta. Es la barra fija pintada en una captura de página completa, no un defecto, y no lo penalizo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 1 | **Falta la rama**, que el brief exige («la persona, el caso de uso, su historia, **su rama** y desde cuándo»); no aparece ni en la tabla ni en las tarjetas (l.149 y l.154). Hay cifras sin fuente: «Huérfanas 0», «Developers activos 3», «Antigüedad media» y «Colgadas 0», que es un valor y no solo la etiqueta (banda de métricas, l.149). El pie «Native Backend · Postgres» tampoco sale del brief. La columna Proyecto repite «Portal de clientes» tres veces dentro de un grupo que ya se llama así. |
| 2 | Jerarquía | 1 | La pregunta 1 se contesta bien en la tabla. **La pregunta 2 sale al revés**: la tarjeta dice «Colgadas (>24h) 0», pero UC-1301 lleva 1 d y UC-1401 lleva 2 d. Además, ninguna fila colgada se distingue: las tres llevan el mismo chip violeta «activa». La banda de 5 métricas va delante de la lista y ocupa más espacio que ella. |
| 3 | Tells | 2 | Hay tres: (a) la plantilla de métrica héroe, 5 tarjetas iguales con número grande y etiqueta (l.149, `text-metric`); (b) gris con un solo acento, porque `--accent: var(--ink-900)` (l.138) y el único color es el violeta del chip; (c) metadatos con punto medio en el pie, «Native Backend · Postgres». Dudoso: la etiqueta de grupo «SUPERADMIN» en mayúsculas en la barra lateral. La monoespaciada de los UC está justificada porque son datos. |
| 4 | Tipografía | 3 | IBM Plex Sans y Plex Mono, elegidas a propósito (l.46–130). La escala es clara y las horas usan `tabular-nums` (l.149). Pegas: etiquetas en inglés en una interfaz en español («Developer», «User Story», «Developers activos», «Settings»). A 390 px la etiqueta «Antigüedad me…» sale truncada. |
| 5 | Color | 2 | Los estados existen como tokens (`--status-*`, l.138), pero no se usan para lo que importa: «colgada» no tiene color y «activa» en violeta es igual en todas las filas, así que no informa. Contraste confirmado: `#6b6e74` sobre `#efeeeb` da 4,17:1 en «hace 1 d» y en las etiquetas `dt` de la tarjeta gris (l.149 y l.154). |
| 6 | Estados y acabado | 2 | En el CSS hay un skeleton (`animate-pulse`, l.138), pero no hay estado vacío ni error inline en su sitio. «Liberar» tiene `hover` y `focus-visible`, pero le faltan `:active` y `disabled`. Mide unos 60×26 px, por debajo de 40 en escritorio y de 44 en táctil. Los botones de información miden 24×24, y Filtrar y Agrupar 32 px de alto a 390 px (JSON). |
| 7 | Responsive | 3 | No desborda (medido). La tabla pasa a tarjetas `dl` y hay una barra de pestañas usable. Pero a 390 px la banda de 5 métricas empuja la primera fila hasta unos 660 px. Cada tarjeta repite Proyecto y Estado, con lo que mide unos 260 px. La nota «Las acciones en lote están disponibles en escritorio» es un recorte honesto. |
| 8 | Movimiento | 4 | Usa `transition-colors` y no `all`. Duraciones de 120–180 ms con `cubic-bezier(.2,0,0,1)`, que es ease-out, y `prefers-reduced-motion` pone las duraciones a 0 (l.138). No anima la carga. Pega: «Liberar» usa `transition-colors` sin los tokens `--dur-fast` y `ease-standard`, al revés que el resto de controles. |

**Total: 18/40 · Veredicto: Block.** Hay una métrica rota que se ve en pantalla («NaNh»), una cifra que contradice las filas («Colgadas 0») y falta la rama, que el brief exige.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Tarjeta «Colgadas (>24h)», l.149 y l.154 | Marca 0, pero UC-1301 (hace 1 d) y UC-1401 (hace 2 d) superan las 24 h. La pantalla contesta mal la segunda pregunta del brief. | Calcular el recuento a partir de las filas que se ven. Si la fuente no lo da, poner `[DATO REAL: colgadas]`. |
| Alta | Tarjeta «Antigüedad media», l.149 y l.154 (`data-testid="metric-value"`) | Enseña «NaNh», un error de cálculo visible. Además, la cifra no sale del brief. | Quitar la tarjeta. |
| Alta | Tabla (l.149) y tarjetas móviles (l.154) | Falta la rama, que el brief pide explícitamente. | Añadir una columna o un campo «Rama» en monoespaciada. Si no hay dato, poner `[DATO REAL: rama]`; no hay que inventarla. |
| Media | Banda de métricas, l.149 y l.154 | «Huérfanas 0» y «Developers activos 3» no salen del brief. Además forman la plantilla de métrica héroe y, a 390 px, retrasan la lista unos 500 px. | Quitar esas dos tarjetas y dejar como mucho «Colgadas» junto a «· 3 reservas» en una línea. |
| Media | Columna Estado y chip `data-status="reserved"`, l.149 | El chip «activa» es igual en todas las filas y no hay ninguna marca para las reservas de más de 24 h. | Usar la columna para «colgada», con un token de aviso (`--status-review-*`) en UC-1301 y UC-1401. |
| Media | Botón «Liberar», l.149 y l.154 | Mide 60×26 px y no tiene `:active` ni `disabled`. | Usar el botón del sistema (`h-row`, como Filtrar), subiéndolo a 40 px en escritorio y a 44 px en táctil, y añadir esos dos estados. |
| Baja | `text-caption text-ink-500` sobre `bg-paper-200` (fila o tarjeta en hover o seleccionada), l.149 y l.154 | Contraste de 4,17:1 en texto de 12 px. | En esas superficies, usar `text-ink-700` (`#55585e`). |
| Baja | Columna Proyecto (l.149), pie «Native Backend · Postgres» y etiquetas en inglés | La columna repite el nombre del grupo. El pie no sale del brief y lleva punto medio. «Developer», «User Story» y «Settings» están en inglés. | Quitar la columna y el pie, y traducir: «Persona», «Historia», «Ajustes». |

## Tres problemas prioritarios

1. **Banda de métricas (l.149 y l.154):** hay que quitar «NaNh», «Huérfanas» y «Developers activos» y calcular «Colgadas» a partir de las filas, porque ahora mismo la pantalla dice 0 cuando hay dos.
2. **Filas de la tabla y tarjetas (columna Estado, l.149 y l.154):** UC-1301 y UC-1401 deberían marcarse como colgadas con un color de aviso, en lugar del «activa» violeta idéntico en todas, para que la segunda pregunta se responda de un vistazo.
3. **Tabla y tarjetas (l.149 y l.154):** falta añadir el campo «Rama», que pide el brief. Puede ir en lugar de la columna Proyecto, que es redundante, y con `[DATO REAL: rama]` si no hay dato.