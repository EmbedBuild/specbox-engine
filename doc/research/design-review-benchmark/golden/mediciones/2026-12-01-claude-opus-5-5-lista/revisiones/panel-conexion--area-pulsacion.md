Ya he leído todo y paso a escribir la revisión. Solo un punto no cumple: el área de pulsación del enlace «English».

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 336,240,768,308 | Los cuatro pasos siguen la sesión de principio a fin: inicias sesión en el dispositivo, el token se guarda, el servidor te identifica y ves solo tu board. |
| C-02 | cumple | 1440 | 726,240,378,178 | El paso 2 dice dónde se guarda el token (Llavero, almacén de credenciales, Secret Service) y que caduca a los 90 días, con renovación 14 días antes, cifras que vienen del brief. |
| C-03 | cumple | 1440 | 336,622,768,208 | La sección «Las dos formas de conectarte» enseña la extensión de VSCode y la terminal, cada una con su comando. |
| C-04 | cumple | 1440 | 336,128,768,40 | Una entrada de dos líneas va entre el titular y «Los cuatro pasos». |
| C-05 | cumple | 390 | 16,300,358,588 | Los pasos van numerados del 1 al 4 en una `ol`, en el orden del brief, y a 390 px se apilan en ese mismo orden. |
| C-06 | cumple | 1440 | 1050,42,50,22 | Arriba a la derecha hay un enlace «English» con `hreflang="en"`. |
| C-07 | cumple | 1440 | 336,1102,768,46 | La página no pide copiar ningún token y lo deja claro en «no hace falta pedir ni pegar ningún token» y en el aviso final. |
| F-01 | cumple | 390 | 0,0,390,1836 | La medición da `scrollWidth` 390 a 390 px y 1440 a 1440 px, sin nada que sobresalga, y en la captura no se ve scroll horizontal. |
| F-02 | cumple | 1440 | 336,40,768,1110 | La medición no encuentra nada (0) y en la captura todo el texto es de color plano. |
| F-03 | cumple | 1440 | 336,240,768,590 | La medición da 0 y las tarjetas tienen un borde de 1 px igual en los cuatro lados. |
| F-04 | cumple | 1440 | 336,80,768,140 | La medición da 0 y ningún titular lleva encima un rótulo en mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.text-accent` | La medición da 0 y esta página no anima nada. |
| F-06 | cumple | 1440 | 336,42,110,24 | La medición da 0 y la marca es un SVG, no un emoji. |
| F-07 | cumple | 1440 | 336,128,768,40 | La medición da 0 y el texto secundario #55585e sobre #f7f6f4 supera AA. |
| F-08 | no cumple | 390 | `.text-accent` | El enlace «English» mide 58×22 px, por debajo de 44 en táctil, porque la línea 150 fuerza `height: 22px !important` y anula la regla `pointer: coarse` de la línea 146. |
| F-09 | cumple | 1440 | 336,240,768,308 | La medición da 0 y la página no tiene tablas ni series de cifras que alinear. |
| F-10 | cumple | 1440 | `.text-accent` | La medición da 0 y los únicos controles son dos enlaces, que tienen estilo `:focus-visible` global. |
| F-11 | cumple | 1440 | `.text-accent` | La medición da 0, no hay bucles y la hoja trae `prefers-reduced-motion`. |
| F-15 | cumple | 1440 | 336,40,768,1110 | Cada cifra (90, 14, 60, cinco), nombre y comando del texto visible viene del brief. |
| F-16 | cumple | 1440 | `.text-accent` | La regla `:where(a[href],…):focus-visible` pinta un contorno `--focus-ring` en los dos enlaces. |
| F-17 | cumple | 1440 | 336,240,768,308 | Las tarjetas comparten columna y alto de fila, y los titulares y los bloques empiezan en el mismo eje x=336. |
| F-18 | cumple | 390 | 16,960,358,310 | Nada se trunca: a 390 px los códigos largos y los titulares pasan a la línea siguiente. |
| F-19 | cumple | 1440 | 336,80,768,200 | Los niveles se distinguen: H1 a 30 px, H2 a 24 px y los H3 en seminegrita sobre un cuerpo de 14 px. |
| F-20 | cumple | 1440 | 336,1102,768,46 | El único color de estado es el de aviso, en la nota sobre no pegar tokens, y no se repite con otro significado. |

## Observaciones
- El enlace «English» (`.text-accent`) no parece un enlace: `--accent` vale `var(--ink-900)`, así que tiene el mismo color que el texto y solo se subraya al pasar el ratón. En táctil no tiene ninguna pista visual.
- La columna de lectura mide 768 px a 14 px (`text-body-md`), unos 110 caracteres por línea a 1440. Para una página de lectura pasa del rango de 60 a 75 caracteres y de un cuerpo cercano a 16 px.
- Los H3 de las tarjetas tienen el mismo tamaño que el cuerpo y solo se distinguen por el peso. Funciona, pero la escala queda justa en ese nivel.
- El `<title>` y las metas OG/Twitter son los de la portada («Torre de control del motor agéntico…»), no los de esta página.
- A 1440 px, la tarjeta del paso 1 deja un hueco abajo de unos 50 px porque se estira al alto del paso 2.
- La página mezcla «board» y «tablero». El brief usa los dos términos, así que no es un defecto.

## Tres problemas prioritarios
Solo un punto no cumple, así que hay un problema, no tres:
1. **F-08**, a 390 px, en `.text-accent`: hay que quitar el `height: 22px !important` de la línea 150 (o limitarlo a `pointer: fine`) para que «English» llegue a 44 px en táctil.