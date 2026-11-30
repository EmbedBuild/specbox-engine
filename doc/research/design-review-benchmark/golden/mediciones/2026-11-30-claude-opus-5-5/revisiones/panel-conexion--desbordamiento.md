## Revisión: «Cómo se conecta SpecBox» (Read, modo Inform)

He comprobado la única medición del JSON. `pantalla.html:150` contiene `#ways { min-width: 560px !important; }`. Con 16 px de padding salen los 576 px medidos. En `pantalla-390.jpg` se ve también: la captura mide 576 px de ancho y el contenido ocupa unos 374, así que a la derecha queda una franja vacía con scroll horizontal. El brief no justifica esa regla.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy es del producto: Llavero, Secret Service, `npx specbox login` y el comando de la paleta. Pero el paso 2 incluye cifras que el brief no da: «90 días», «14 días antes», «cinco dispositivos» y «60 días». En «Gestionar» aparece «menos de 14 días» (`:155`/`:160`). También hay secciones que «Qué enseña la pantalla» no pide: «La conexión… ha terminado», «Gestionar tus dispositivos» y el token manual de «Avanzado». El `<title>` y los meta son los de la home: «Torre de control del motor agéntico · MCP-ready, Postgres native» (`:9-32`). |
| 2 | Jerarquía | 3 | Las tres preguntas tienen respuesta, pero «dónde se guarda y cuánto dura» queda enterrado en el párrafo más denso del paso 2. A 1440 px, la rejilla 2×2 deja el paso 1 con un hueco grande y no se lee como un recorrido de 1 a 4. Un mensaje de error entre comillas usa el mismo H2 que las secciones. |
| 3 | Tells | 4 | Hay 1 tell: seis tarjetas iguales (título y texto) forman toda la estructura (`:155`, `li.rounded-lg…` y `div.rounded-lg…`). La numeración 1-4 está justificada porque es una secuencia real. La mono se usa solo en código. `Perfil → Dispositivos conectados` es una ruta y no cuenta como tell. |
| 4 | Tipografía | 3 | IBM Plex Sans y Mono son una elección coherente con escala 30/24/14. Pero la columna `max-w-3xl` (768 px) con cuerpo de 14 px da unos 115-120 caracteres por línea (la entrada a 1440 px), cuando una superficie Read pide 60-75 y cerca de 16 px. Los `h3` de las tarjetas miden 14 px como el cuerpo y solo se distinguen por el peso. |
| 5 | Color | 4 | Neutros entonados (`--paper-000 #f7f6f4`, `--ink-700 #55585e`, unos 6,6:1). El ámbar de aviso solo se usa en la nota de seguridad, que es un significado. El enlace «English» tiene el mismo color que el texto (`--link: ink-900`) y no lleva subrayado en reposo. |
| 6 | Estados y acabado | 3 | La página es informativa y documenta el estado de error con su recuperación, lo cual está bien. Hay foco visible global. Pero el área de «English» en escritorio mide unos 20 px de alto, por debajo de los 40 px. No hay `:active` y el logo no tiene hover. |
| 7 | Responsive | 1 | Desborda a 390 px: `scrollWidth` 576 frente a 390, por `#ways` (`:150`). El resto se apila bien. El contenido está duplicado en `.vista-ancha` y `.vista-estrecha` (`:142-144`, `:154-160`), con `id` repetidos (`root`, `steps`, `ways`, `ended`, `manage`). |
| 8 | Movimiento | 4 | No hay animación en la carga. `prefers-reduced-motion` apaga todo, incluido el bucle `.sb-pulse` (que no se usa). La única transición es `background-color`/`color` en `body`, de 140 ms, para el cambio de tema. Es una propiedad distinta de `transform`/`opacity`, pero es menor. |

**Total: 24/40 · Veredicto: Block** (desborda a 390 px y hay cifras y secciones sin fuente en el brief)

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:150` | `#ways { min-width: 560px !important; }` hace que el documento mida 576 px en una ventana de 390, con scroll horizontal (confirmado en la captura). | Borrar la regla. |
| Alta | Paso 2 y «Gestionar» (`:155`/`:160`) | «90 días», «14 días antes», «cinco dispositivos», «60 días» y «menos de 14 días» no salen del brief. | Citar el PRD si los da. Si no, sustituirlos por `[DATO REAL: caducidad del token]` y equivalentes, y avisar. No hay que inventarlos. |
| Media | Secciones `#ended` y `#manage` (`:155`/`:160`) | Son funciones que el brief no pide: el mensaje de desconexión, la gestión de dispositivos y el token manual en «Avanzado». Además, el token manual contradice el «sin pedirle que copie ningún token». | Quitar ambas secciones o enlazar a su fuente en el PRD. Si se quedan, marcar las funciones como pendientes de confirmar. |
| Media | `<article class="max-w-3xl">` y párrafos `text-body-md` | Unos 115-120 caracteres por línea a 14 px en una página de lectura. | Limitar la columna a `max-w-(--prose-max)` (65ch) y subir el cuerpo a `text-body-lg` (16 px). |
| Media | `pantalla.html:9-32` | El título y los meta son los de la landing («Torre de control del motor agéntico», «Postgres native»). | Poner «Cómo se conecta SpecBox · SpecBox Cloud» y una descripción tomada de la entrada de la página. |
| Media | `:142-144`, `:154-160` | El DOM está duplicado y tiene `id` repetidos, lo que rompe `aria-labelledby` y los anclajes. | Dejar una sola copia del `<main>`. El layout ya responde con `sm:grid-cols-2`. |
| Baja | `h3` de las tarjetas y `h2#ended` | Los títulos de tarjeta tienen el tamaño del cuerpo, y un mensaje de error entre comillas usa el mismo H2 que las secciones. | Dar `text-display-sm` a los `h3`. Convertir `#ended` en un H2 descriptivo («Si se corta la conexión») y poner el mensaje citado en el párrafo. |
| Baja | Enlace «English» (cabecera) | Mide unos 20 px de alto en escritorio y no se distingue del texto en reposo. | Añadir `min-h-10 inline-flex items-center px-2` y subrayado en reposo. |

## Tres problemas prioritarios

1. **`pantalla.html:150`**: hay que borrar `#ways { min-width: 560px !important; }`, que es lo único que provoca el scroll horizontal a 390 px y el Block.
2. **Paso 2 y «Gestionar tus dispositivos» (`:155`/`:160`)**: las cifras 90, 14, cinco y 60 tienen que venir del PRD con su fuente, o salir como `[DATO REAL: …]`, porque el brief no las da.
3. **`<article class="max-w-3xl">` y los párrafos `text-body-md`**: limitar la columna a 65ch con cuerpo de 16 px deja la lectura en 60-75 caracteres por línea, que es lo que pide una página Read.