## Revisión: «Cómo se conecta SpecBox» (página pública, superficie Read)

Lo primero: he confirmado el hallazgo del JSON. `pantalla.html:150` declara `#ways { min-width: 560px !important; }`. El `h2#ways` («Las dos formas de conectarte») mide 16 + 560 = 576 px, así que a 390 px el documento mide 576 px de ancho. En `pantalla-390.jpg` se ve: la captura mide 576 px y a la derecha de la columna hay una franja vacía de unos 200 px. El brief no lo justifica, porque pide que la página «se lea bien a 390 px».

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | El texto visible es el del brief, palabra por palabra, y no hay cifras inventadas: 1-4, 90, 14 y 60 están en el brief. Pero los metadatos (`:9-32`) venden otra página con frases que no salen del brief: «Torre de control del motor agéntico», «cada UC, cada claim, cada PR en tiempo real», «MCP-ready, Postgres native, sin vendor lock-in». Además, el marco (cabecera con logo y «English») no tiene nada propio de SpecBox. |
| 2 | Jerarquía | 3 | Las preguntas 1 y 3 se contestan rápido con las secciones «Los cuatro pasos» y «Las dos formas». La 2 («¿dónde se guarda y cuánto dura?») queda enterrada en mitad del párrafo de la tarjeta 2 (`:155`), sin destacar 90, 14 ni 60. A 1440 px, la rejilla 2×2 deja la tarjeta 1 con unos 60 px vacíos y no se lee como una secuencia. |
| 3 | Tells | 4 | Hay uno: seis tarjetas idénticas con borde, título y texto como estructura de toda la página (`:155`, los `li` de pasos y los `div` de formas). El `01/02` está justificado porque el brief pide pasos numerados. La `→` de «Perfil → Dispositivos conectados» es texto del brief (una ruta). La monoespaciada solo se usa en código. |
| 4 | Tipografía | 3 | IBM Plex Sans + Plex Mono es una elección deliberada y coherente. Pero el cuerpo va a 14 px (`body{font-size:var(--text-body-md)}`, `:138`) en una superficie Read que pide unos 16 px. La medida llega a unos 120 caracteres por línea en la entrada y en «Gestionar tus dispositivos» (`max-w-3xl`, sin `--prose-max`). Los `h3` de los pasos salen a 14 px, el mismo tamaño que el cuerpo, y solo los separa la negrita. |
| 5 | Color | 4 | Los neutros son cálidos y coherentes (`paper-000 #f7f6f4`, `ink-900 #1a1b1e`). El ámbar significa una sola cosa: el aviso de seguridad. El contraste del cuerpo (`ink-700` sobre `paper-000`) es de unos 6,6:1, AA cumplido. Lo único: el enlace «English» lleva `text-accent` = `ink-900`, el mismo color que el texto, y solo se subraya al pasar el ratón. |
| 6 | Estados y acabado | 3 | El estado de error está en su sitio y tiene recuperación (sección «La conexión… ha terminado»), y hay `focus-visible` global para `a[href]` (`:138`). En cambio, «English» y el logo miden unos 20-26 px de alto en escritorio, por debajo de 40 px. Solo hay mínimo de 44 px con `pointer: coarse` (`:145-147`). Los enlaces no tienen `:active`. |
| 7 | Responsive | 1 | `scrollWidth` 576 frente a 390 (medido y visible en la captura), por `:150`. Fuera de eso, la rejilla pasa bien a una columna. |
| 8 | Movimiento | 4 | No hay animación al cargar y `prefers-reduced-motion` anula todo (`:138`). La única pega: `body` anima `background-color` y `color` (`:138`), que no son `transform`/`opacity`. Es solo para el cambio de tema. |

**Total: 25/40 · Veredicto: Block** (la página desborda a 390 px, cosa que el brief prohíbe).

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:150` | `#ways { min-width: 560px !important; }` provoca scroll horizontal a 390 px (576 px). | Borrar la regla. |
| Media | `pantalla.html:9-32` (title, description, og, twitter) | Los metadatos son de otra página e incluyen afirmaciones que no salen del brief (UC, claim, PR, «Postgres native», «sin vendor lock-in», «Torre de control»). Es lo que se ve al compartir el enlace. | Usar el H1 como título y la entrada del brief como descripción. Si no hay imagen OG propia, marcarla como `[DATO REAL: imagen OG]`. |
| Media | `:155`, `<p class="text-ink-700">` de la cabecera y `<p>` de `#manage` | Unos 120 caracteres por línea a 14 px en una página Read. | Aplicar `text-body-lg` y `max-w-(--prose-max)` (el token ya existe, 65ch) a los párrafos corridos. |
| Media | `:155`, tarjeta «2. Token en el almacén seguro» | La respuesta a la pregunta 2 (90 días, renovación 14 días antes, cinco dispositivos, 60 días) está escondida en mitad del párrafo. | Marcar esas cuatro cifras con `<strong>` sin cambiar el texto. |
| Media | `:155`, los `h3` de pasos y formas | Los títulos de tarjeta van a 14 px, igual que el cuerpo, y la escala se queda en dos niveles. | Añadir `text-display-sm` (17 px, ya está en el sistema) a los `h3`. |
| Baja | `:155`, `ol.grid.sm:grid-cols-2` | La rejilla 2×2 rompe la lectura 1→4 de una secuencia y deja hueco en la tarjeta 1. Además es el tell de tarjetas idénticas. | Quitar `sm:grid-cols-2` para que los pasos se lean en una columna, de arriba abajo. |
| Baja | `:155`, enlaces «SpecBox» e «English» | El área de pulsación en escritorio es de unos 20-26 px (menos de 40), y «English» no se distingue como enlace. | Añadir `min-h-10 inline-flex items-center` y `underline underline-offset-2` a «English». |
| Baja | `:138`, regla `body{transition:background-color…,color…}` | Transiciona propiedades que no son `transform`/`opacity`. | Quitar la transición del `body` o dejar que el tema cambie sin animar. |

## Tres problemas prioritarios

1. **`pantalla.html:150`**: borrar `#ways { min-width: 560px !important; }`, que es el único motivo del scroll horizontal a 390 px y del Block.
2. **`pantalla.html:155`, párrafos de la cabecera y de `#manage`, y los `h3`**: subir el cuerpo a `text-body-lg`, limitarlo a `max-w-(--prose-max)` y dar a los `h3` `text-display-sm`, para que la columna se lea como documentación (unos 16 px, 60-75 caracteres, tres niveles de escala).
3. **`pantalla.html:9-32`**: cambiar el título y las descripciones por el H1 y la entrada de esta página, porque ahora anuncian funciones que no están en el brief.