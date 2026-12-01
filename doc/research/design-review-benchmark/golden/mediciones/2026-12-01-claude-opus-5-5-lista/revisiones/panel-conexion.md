## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 336,240,768,308 | Los cuatro pasos recorren lo que pasa al iniciar sesión: dispositivo con GitHub, token guardado, conexión al servidor y board con tus proyectos. |
| C-02 | cumple | 1440 | 726,240,378,178 | El paso 2 dice dónde se guarda el token (Llavero en macOS, almacén de credenciales en Windows, Secret Service en Linux) y cuánto dura (90 días, renovación 14 días antes), con las cifras del brief. |
| C-03 | cumple | 1440 | 336,580,768,250 | «Las dos formas de conectarte» enseña la extensión de VSCode y la terminal, cada una en su bloque y con su comando. |
| C-04 | cumple | 1440 | 336,128,768,40 | La entrada son dos líneas bajo el h1 y va antes de «Los cuatro pasos». |
| C-05 | cumple | 390 | 16,300,358,588 | Los pasos van numerados del 1 al 4 en el orden del brief dentro de un `<ol>`; a 1440 la rejilla 2×2 también se lee 1-2 / 3-4. |
| C-06 | cumple | 1440 | 1056,44,50,20 | «English» enlaza a `/how-to-connect` con `hreflang="en"`, arriba a la derecha. |
| C-07 | cumple | 1440 | 336,900,768,40 | La página no pide copiar ningún token: dice «no hace falta pedir ni pegar ningún token» y la nota final avisa de no pegarlo nunca. |
| F-01 | cumple | 390 | 0,0,390,1836 | La medición da `scrollWidth` 390/390 y 1440/1440 y ningún elemento sobresale; en la captura tampoco se ve nada cortado. |
| F-02 | cumple | 1440 | 336,80,360,36 | La medición no encuentra hallazgos: titulares y texto van en color plano (`.text-ink-900`, `.text-ink-700`). |
| F-03 | cumple | 1440 | 336,1102,768,46 | La medición no encuentra hallazgos: tarjetas y aviso llevan un borde completo de 1 px (`.border`), no una franja en un solo lado. |
| F-04 | cumple | 1440 | 336,196,768,36 | La medición no encuentra hallazgos: ningún h1 ni h2 lleva encima un rótulo en mayúsculas. |
| F-05 | cumple | 1440 | 0,0,1440,1188 | La medición no encuentra hallazgos: las transiciones del CSS van sobre propiedades concretas (`body` sobre `background-color` y `color`), ninguna sobre `all`. |
| F-06 | cumple | 1440 | 336,44,110,20 | La medición no encuentra hallazgos: la marca es un SVG (`.shrink-0`), no un emoji, y el `→` de «Perfil → Dispositivos conectados» es texto del brief. |
| F-07 | cumple | 1440 | 336,128,768,40 | La medición no encuentra hallazgos: `--ink-700` (#55585e) sobre papel claro supera de sobra AA, y el aviso va en `--ink-900` sobre `--warning-bg`. |
| F-08 | cumple | 390 | `.text-accent` | La medición no encuentra hallazgos; en táctil, `@media (pointer: coarse)` da 44 px a los enlaces. |
| F-09 | cumple | 1440 | 336,240,768,308 | La medición no encuentra hallazgos: no hay tablas ni series de cifras que alinear. |
| F-10 | cumple | 1440 | `.text-accent` | La medición no encuentra hallazgos: los únicos controles son dos enlaces y tienen `:focus-visible` en la capa base. |
| F-11 | cumple | 1440 | 0,0,1440,1188 | La medición no encuentra hallazgos: `@media (prefers-reduced-motion: reduce)` anula transiciones y animaciones, también el bucle de `.sb-pulse`, que aquí no se usa. |
| F-15 | cumple | 1440 | 336,40,768,1108 | Cada cifra (1–4, 90, 14, 60, cinco dispositivos), nombre y comando visible sale del brief. |
| F-16 | cumple | 1440 | `.text-accent` | `:where(a[href],button,…):focus-visible` pinta un contorno de 2 px en `--focus-ring` (ink-900) con 2 px de separación. |
| F-17 | cumple | 1440 | 336,240,768,308 | Las cuatro tarjetas comparten columnas y alto de fila, y titulares, tarjetas y aviso van en el mismo eje izquierdo (x=336). |
| F-18 | cumple | 390 | 16,960,358,310 | Nada se trunca: los `<code>` largos y el h2 entre comillas pasan a la línea siguiente sin cortarse. |
| F-19 | cumple | 1440 | 336,80,768,200 | Hay cuatro niveles que se distinguen: h1 de 30 px, h2 de 24, h3 de 14 seminegrita y cuerpo de 14 normal. |
| F-20 | cumple | 1440 | 336,1102,768,46 | El ámbar de aviso (`.bg-warning-bg`, `.border-warning-text`) solo aparece en la nota de seguridad y no se usa con otro significado. |

## Observaciones
- **«English» es pequeño en escritorio.** A 1440 el enlace mide unos 20 px de alto (1056,44,50,20), por debajo de los 40 px de escritorio. La regla de 44 px solo se aplica con `pointer: coarse`, así que la medición no lo detecta.
- **«English» no parece un enlace.** `--link` es `--ink-900`, el mismo color que el texto, y no lleva subrayado hasta el hover.
- **Columna de lectura demasiado ancha y cuerpo pequeño.** Es una página para leer, pero a 1440 la columna mide 768 px con cuerpo de 14 px: unos 110–115 caracteres por línea (336,128,768,40 y 336,1010,768,60). La guía de la superficie Read pide de 60 a 75 caracteres con un cuerpo cercano a 16 px.
- **Metadatos de otra página.** `<title>` y las etiquetas `meta`/`og` hablan de la «Torre de control del motor agéntico» («UC, claim, PR», «Postgres native»), que no sale del brief ni describe esta página. El título de la pestaña lo verá cualquiera que la visite.
- **Identificadores duplicados.** `#root`, `#steps`, `#ways`, `#ended` y `#manage` aparecen dos veces, por las vistas ancha y estrecha de la copia congelada. Si esto pasa también en producción, `aria-labelledby` queda ambiguo.
- **Pasos y formas con el mismo aspecto.** Las tarjetas de los pasos y las de las formas de conectarse son iguales. Una secuencia y una alternativa se presentan igual, y nada visual las une ni las separa.
- **Hueco en la tarjeta 1 a 1440.** Se estira hasta el alto de la tarjeta 2 y le quedan unos 50 px vacíos abajo (336,240,378,178).

## Tres problemas prioritarios
Ninguno: no falla ningún punto de la lista. Si se quiere subir la pantalla, las tres observaciones que más aportarían son:
1. Limitar la medida de la columna a unos 65 caracteres (`max-w-(--prose-max)`) y subir el cuerpo a 16 px (336,128,768,40).
2. Hacer que «English» se lea como enlace y que su área llegue a 40 px en escritorio (`.text-accent`).
3. Cambiar `<title>` y las etiquetas `meta` para que describan esta página en lugar de la portada.