# Revisión: Cómo se conecta SpecBox

Es una página de lectura: explica cómo funciona algo, así que la evalúo con las reglas de **Read** de `surfaces.md`.

He confirmado el único hallazgo del JSON (`area-pulsacion`, 58×22 px en «English»), tanto en la captura como en el código. No lo causa el diseño general: lo provoca una regla concreta. La línea 150 fija `a.text-accent { min-height: 0 !important; height: 22px !important }`, y eso anula la regla táctil de 44 px de las líneas 146-147. El brief no lo justifica.

El desbordamiento está medido y no existe: `scrollWidth` es 390 a 390 px y 1440 a 1440 px.

He calculado el contraste a partir de los tokens:
- `ink-700 #55585e` sobre `#fff`: unos 7:1.
- `ink-700` sobre `#f7f6f4`: unos 6,6:1.
- `ink-900` sobre `warning-bg #fbf0dc`: más de 14:1.

Todos pasan AA.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | El texto visible es el del brief, palabra por palabra. Todas las cifras (1-4, 90, 14, 60 y «cinco») salen del brief. Pero la cabecera (líneas 9-32) no corresponde a esta página: el título «SpecBox Cloud · Torre de control del motor agéntico» y las descripciones «Observa cada UC, cada claim, cada PR en tiempo real», «MCP-ready, Postgres native, sin vendor lock-in» y `@specbox` son afirmaciones y funciones que no están en el brief, y aparecen en la pestaña y al compartir el enlace. |
| 2 | Jerarquía | 3 | Las preguntas 1 y 3 se contestan por los H2 «Los cuatro pasos» y «Las dos formas de conectarte». La 2 (dónde se guarda el token y cuánto dura) queda en mitad del párrafo de la tarjeta 2, con el mismo peso que el resto. A 1440 px, la rejilla 2×2 deja la tarjeta 1 con unos 60 px vacíos y no transmite que es una secuencia. |
| 3 | Tells | 3 | Hay dos sin justificar: (a) seis tarjetas idénticas con título y texto como estructura, cuatro en los pasos y dos en las formas de conectarse (línea 155, `rounded-lg border bg-paper-100 p-4`); (b) `·` y `—` en `<title>` y `og:image:alt` (líneas 9 y 22). Los demás no son tells: la numeración 1-4 es una secuencia real, el `→` de «Perfil → Dispositivos» y las comillas «…» vienen del brief, y el aviso tiene borde completo de 1 px, no lateral. |
| 4 | Tipografía | 2 | IBM Plex Sans y Mono son una elección deliberada, y la mono se usa para comandos. Pero el cuerpo va a 14 px (`--text-body-md:14px`) dentro de `max-w-3xl` (768 px): unos 115-120 caracteres por línea en la entrada y en «Gestionar». Read pide entre 60 y 75 caracteres y cerca de 16 px. La escala está apretada: H1 de 30, H2 de 24 y H3 de 14, igual que el cuerpo y solo en semibold. La mono también se usa para etiquetas de la interfaz que no son código («Perfil → Dispositivos conectados», «Avanzado»). |
| 5 | Color | 3 | Neutros cálidos y coherentes, y el ámbar de aviso se usa una sola vez y con sentido. Pero `--accent: var(--ink-900)`, así que el enlace «English» (línea 155, `text-accent`) es igual que el texto y solo se subraya al pasar el ratón. En la captura no se distingue que sea un enlace. |
| 6 | Estados y acabado | 3 | El foco está bien definido (`:where(a[href],…):focus-visible`). El estado de error («La conexión… ha terminado») explica cómo recuperarse. Problemas: la línea 150 deja el enlace «English» en 22 px (menos de 44 en táctil y de 40 en escritorio); el logo no tiene `hover`. Además, las vistas ancha y estrecha son copias idénticas y duplican `id="root"`, `steps`, `ways`, `ended` y `manage` (líneas 155 y 160), lo que es HTML inválido y hace que `aria-labelledby` apunte a la copia oculta. |
| 7 | Responsive | 4 | No hay scroll horizontal (medido). Los pasos pasan a una columna y los comandos se parten bien. Lo único que falla a 390 px es el objetivo táctil de «English», que mide 22 px. |
| 8 | Movimiento | 5 | La página no tiene animaciones ni carga con efectos. El CSS global usa transiciones de color de 150 ms, sin `transition: all`, y existe un bloque `prefers-reduced-motion`. No hay nada que reprochar. |

**Total: 26/40 · Veredicto: Needs changes**

No hay nada roto ni ilegible y no desborda, pero hay un defecto alto en el criterio 1 (los metadatos inventados) y otro en la zona de pulsación.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `<head>`, líneas 9-32 | El título y las descripciones (`og` y `twitter`) son los de la portada e incluyen afirmaciones que no están en el brief: «Torre de control», «cada UC, cada claim, cada PR en tiempo real», «MCP-ready, Postgres native, sin vendor lock-in». | Poner como título «Cómo se conecta SpecBox · SpecBox Cloud» y usar como descripción la entrada del brief. Quitar las afirmaciones sin fuente y la raya del `og:image:alt`. |
| Alta | Línea 150 (enlace «English», cabecera) | `height: 22px !important` anula la regla táctil de la línea 146. Mide 58×22 px según el JSON: menos de 44 en táctil y de 40 en escritorio. | Borrar la línea 150 o dejarla en `min-height: 44px` con `@media (pointer: coarse)` y 40 px en escritorio, mediante padding vertical. |
| Media | `article.max-w-3xl` y los `p.text-body-md` (línea 155) | El cuerpo va a 14 px con unos 115-120 caracteres por línea a 1440 px; Read pide entre 60 y 75 caracteres y cerca de 16 px. | Poner los párrafos en `text-body-lg` (16/24) y limitar el ancho a `max-w-[68ch]`. Basta con estrechar el `article` a unos 680 px. |
| Media | Enlace «English» (línea 155); `--accent: var(--ink-900)` | El enlace no se distingue del texto: mismo color y sin subrayado. | Subrayarlo siempre (`underline underline-offset-2`) o darle un color de enlace distinto de `ink-900`. |
| Media | Tarjeta «2. Token en el almacén seguro» | La respuesta a «¿dónde se guarda y cuánto dura?» queda escondida dentro de un párrafo de seis líneas. | Marcar con `<strong>` «almacén seguro del sistema» y «Caduca a los 90 días… renueva solo 14 días antes», sin cambiar ni añadir texto. |
| Baja | `ol.grid.sm:grid-cols-2` (línea 155) | La rejilla 2×2 rompe la lectura en secuencia y deja hueco en la tarjeta 1 a 1440 px. Además son tarjetas idénticas (un tell). | Quitar `sm:grid-cols-2` y dejar los cuatro pasos en una sola columna, como lista ordenada. |
| Baja | Líneas 155 y 160 | Las dos vistas son la misma página copiada y duplican los `id`, lo que rompe la referencia de `aria-labelledby`. | Pintar una sola copia; no hace falta `vista-ancha` ni `vista-estrecha`. |
| Baja | Los `h3` y los `code` de «Gestionar» | El H3 va a 14 px, igual que el cuerpo. La mono se usa para etiquetas de la interfaz que no son código. | Subir el H3 a 16 px; poner «Perfil → Dispositivos conectados» y «Avanzado» en sans semibold y reservar la mono para los dos comandos. |

## Tres problemas prioritarios

1. **`<head>`, líneas 9-32:** sustituir el título y las descripciones de la portada, llenos de afirmaciones sin fuente («Torre de control», «MCP-ready, Postgres native…»), por el título y la entrada de esta página tal como vienen en el brief.
2. **Línea 150, enlace «English»:** eliminar el `height: 22px !important` que anula la regla táctil, para que el enlace tenga al menos 44 px en táctil y 40 px en escritorio, y subrayarlo para que se vea que es un enlace.
3. **`article.max-w-3xl` y los párrafos `text-body-md`:** pasar el cuerpo a 16 px y limitar la columna a unos 68 caracteres, para que la página tenga la medida de lectura que pide la superficie Read en lugar de líneas de 120 caracteres.