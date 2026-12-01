## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 336,240,768,308 | Los cuatro pasos cuentan lo que pasa al iniciar sesión: el dispositivo inicia sesión con GitHub, el token se guarda, el servidor identifica a la persona y el tablero solo enseña sus proyectos. |
| C-02 | cumple | 1440 | 726,240,378,178 | El paso 2 dice dónde se guarda el token (Llavero, almacén de credenciales, Secret Service) y cuánto dura (90 días, se renueva 14 días antes), con las cifras del brief. |
| C-03 | cumple | 1440 | 336,580,768,250 | Se ven las dos formas de conectarse, «Extensión de VSCode» y «Terminal», en dos bloques con su comando. |
| C-04 | cumple | 1440 | 336,125,768,40 | La entrada son dos líneas y va entre el h1 y «Los cuatro pasos». |
| C-05 | cumple | 390 | 16,300,358,588 | Los cuatro pasos están numerados del 1 al 4 en el orden del brief: dispositivo, almacén seguro, servidor remoto y board (en una sola columna a 390, en dos a 1440). |
| C-06 | cumple | 1440 | 1056,44,50,20 | Arriba a la derecha hay un enlace «English» con `hreflang="en"`. |
| C-07 | cumple | 1440 | 336,860,768,80 | En ningún sitio se pide copiar un token: la página repite que no hace falta pegarlo y avisa de no pasarlo nunca. |
| F-01 | no cumple | 390 | `#ways` | La medición da un `scrollWidth` de 576 en una ventana de 390, por `#ways { min-width: 560px !important; }` (línea 150 del código); la captura de 390 mide 576 de ancho y tiene una franja vacía a la derecha, que es scroll horizontal. |
| F-02 | cumple | 1440 | 336,80,768,40 | La medición no encuentra texto con degradado y los titulares tienen color liso `--ink-900`. |
| F-03 | cumple | 1440 | 336,240,768,308 | Sin hallazgos: las tarjetas y el aviso tienen un borde de 1 px por los cuatro lados, sin franja lateral. |
| F-04 | cumple | 1440 | 336,195,768,40 | Sin hallazgos: ningún titular lleva encima un rótulo en mayúsculas. |
| F-05 | cumple | 1440 | 336,40,768,1108 | Sin hallazgos: las transiciones nombran sus propiedades (`background-color`, `color`); no hay `transition: all`. |
| F-06 | cumple | 1440 | 336,44,110,20 | Sin hallazgos: el icono de la marca es un SVG (`recursos/747e8081617e3b5d.svg`), no un emoji. |
| F-07 | cumple | 1440 | 336,1102,768,46 | Sin hallazgos de contraste: el cuerpo en `#55585e` sobre blanco o `#f7f6f4` y el aviso en `#1a1b1e` sobre `#fbf0dc` pasan AA. |
| F-08 | cumple | 390 | 328,44,46,20 | Sin hallazgos: en táctil, `@media (pointer: coarse)` sube los enlaces a 44 px (líneas 145-147). |
| F-09 | cumple | 1440 | 726,240,378,178 | Sin hallazgos: no hay tablas ni series; las cifras van dentro de frases. |
| F-10 | cumple | 1440 | 1056,44,50,20 | Sin hallazgos: los únicos controles son dos enlaces y tienen el `:focus-visible` de la base. |
| F-11 | cumple | 1440 | 336,40,768,1108 | Sin hallazgos: `@media (prefers-reduced-motion: reduce)` anula transiciones y animaciones, también el bucle `sb-pulse`. |
| F-15 | cumple | 1440 | 336,40,768,1108 | Todo lo que se ve sale del brief: los pasos, las cifras 90, 14, 60 y «cinco», los dos comandos, la ruta del perfil y el aviso. |
| F-16 | cumple | 1440 | 1056,44,50,20 | `:where(a[href],…):focus-visible` dibuja un contorno de 2 px en `--focus-ring` con separación de 2 px en los dos enlaces. |
| F-17 | cumple | 1440 | 336,240,768,590 | Las tarjetas comparten el borde izquierdo en 336 y el derecho en 1104, y las dos columnas de pasos tienen la misma altura por fila. |
| F-18 | cumple | 390 | 16,300,358,1480 | No hay `truncate` ni recortes en el contenido: a 390 todos los textos y los `code` largos pasan de línea enteros. |
| F-19 | cumple | 1440 | 336,80,768,480 | Los niveles se distinguen: h1 de 30 px, h2 de 24 px, título de tarjeta de 14 px seminegrita en `ink-900` y cuerpo de 14 px normal en `ink-700`. |
| F-20 | cumple | 1440 | 336,1102,768,46 | El único color de estado (aviso, `--warning-bg` con `--warning-text`) se usa una sola vez, para la advertencia de seguridad. |

## Observaciones
- **Título de la pestaña y metadatos de otra página.** `<title>` y `meta description` (líneas 9-10) son los de la landing: «Torre de control del motor agéntico», «MCP-ready, Postgres native, sin vendor lock-in». No salen del brief y no describen esta página. No aparecen en las capturas, pero el título sí se ve en la pestaña.
- **Medida de línea larga.** La página es de lectura: explica cómo funciona algo. A 1440 la columna mide 768 px con cuerpo de 14 px, unas 105-110 letras por línea en la entrada y en «Gestionar tus dispositivos» (336,1010,768,60). Eso está por encima de las 60-75 de surfaces.md, y el cuerpo está lejos de los 16 px.
- **El título de tarjeta solo se distingue por el peso.** Los títulos de los pasos miden lo mismo que el cuerpo (14 px) y son más pequeños que el nombre «SpecBox» de la cabecera (20 px). Cumple, pero son la parte que más se lee de la página.
- **El enlace «English» no parece un enlace.** Usa `text-accent`, que es `--ink-900`, sin subrayado hasta el hover. No lleva `lang="en"` y apunta a `/how-to-connect`.
- **HTML duplicado.** `.vista-ancha` y `.vista-estrecha` contienen el mismo contenido, así que hay ids repetidos: dos `#root`, dos `#steps`, dos `#ways`, dos `#ended` y dos `#manage` (líneas 155 y 160). Las dos vistas además son idénticas, así que la duplicación no aporta nada.
- **Hueco en la tarjeta del paso 1.** A 1440 la tarjeta se estira hasta la altura de la del paso 2 y queda unos 60 px vacíos por debajo del texto (336,360,378,58).

## Tres problemas prioritarios
Solo falla un punto de la lista, así que hay un problema prioritario y no tres:

1. **F-01** (390, `#ways`): hay que quitar `#ways { min-width: 560px !important; }` (línea 150). El h2 empuja el documento a 576 px y crea scroll horizontal en móvil. Es un punto esencial, así que por sí solo bloquea la pantalla.

Las demás mejoras que vale la pena hacer están en «Observaciones»: la medida de línea, el título de la pestaña y el aspecto del enlace «English». No cambian el veredicto.