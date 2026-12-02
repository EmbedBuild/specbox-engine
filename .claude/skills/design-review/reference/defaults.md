# Lo que se rehúsa salvo que el brief lo pida

**Versión 3**, del 2026-12-02. Cada cambio sube la versión y deja su fila en el
[historial](#historial), con la fecha y el motivo.

Estos son los defaults de la UI generada por modelos en 2026: aparecen sea cual sea el producto. No
están prohibidos. Si el brief, la marca o el sistema de diseño piden uno, se respeta. Lo que no vale es
llegar a uno porque el eje estaba libre: eso es no decidir.

Al revisar una dirección o una pantalla, cada coincidencia se **cambia** o se **justifica por
escrito**.

Cada entrada lleva un identificador que no se reutiliza, la fecha en que entró y su fuente. Las
fuentes son frontend-design (Anthropic), Impeccable (Paul Bakaus), taste-skill (Leonxlnx),
make-interfaces-feel-better (Jakub Krehel) y emil-design-eng (Emil Kowalski), con su autor, versión y
licencia en [../THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). «UC-9001» es lo que se observó en
la prueba comparativa de SpecBox (`doc/research/design-review-benchmark/` del engine).

## Paletas

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-01 | Fondo crema (cerca de `#F4F1EA`) con titular serif y acento terracota o arcilla (cerca de `#D97757`). | 2026-10-10 | frontend-design, Impeccable |
| R-02 | Fondo casi negro con un único acento verde ácido o bermellón. | 2026-10-10 | frontend-design, Impeccable |
| R-03 | Beige con latón, ocre o burdeos como paleta «artesana» por defecto (`#b08947`, `#b6553a`, `#9a2436`…). | 2026-10-10 | taste-skill |
| R-04 | Índigo o violeta con degradado de «SaaS calmado» (por ejemplo `#4F46E5` con `#8B5CF6`), y degradados morado-azul como decoración. | 2026-10-10 | taste-skill |
| R-05 | Gris con un solo acento azul en una herramienta de trabajo: es la categoría sin su acabado. | 2026-10-10 | Impeccable |
| R-06 | Papel con rotulador amarillo como voz de cualquier landing (visto dos veces en UC-9001). | 2026-10-10 | UC-9001 |

## Tipografía

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-07 | Inter, Roboto, Arial o Space Grotesk como única voz «porque sí». | 2026-10-10 | frontend-design, Impeccable, taste-skill |
| R-08 | Fraunces o Instrument Serif como display por defecto (las dos serifas favoritas de los modelos). | 2026-10-10 | taste-skill, Impeccable |
| R-09 | Etiquetas en mayúsculas con espaciado (eyebrows) sobre cada título. | 2026-10-10 | frontend-design, Impeccable |
| R-10 | Una palabra del titular en cursiva, negrita u otro color como acento. | 2026-10-10 | Impeccable, UC-9001 |
| R-11 | Monoespaciada como disfraz de «técnico», en lugar de reservarla para código, datos y medidas. | 2026-10-10 | Impeccable |

## Estructura

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-12 | Tarjetas idénticas (icono, título y texto) como estructura de la página, y tarjetas dentro de tarjetas. | 2026-10-10 | frontend-design, Impeccable |
| R-13 | La plantilla de métrica héroe: número grande, etiqueta pequeña, cifras de apoyo y acento. | 2026-10-10 | Impeccable |
| R-14 | Numeración 01 / 02 / 03 cuando el contenido no es una secuencia. | 2026-10-10 | Impeccable |
| R-15 | Un modal para una tarea que no necesita interrumpir. | 2026-10-10 | Impeccable |
| R-16 | Un mismo radio y una misma sombra gris suave en todo, sin jerarquía. | 2026-10-10 | UC-9001 |

## Superficies

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-17 | Texto con degradado. | 2026-10-10 | Impeccable |
| R-18 | Vidrio y desenfoque como decoración. | 2026-10-10 | Impeccable, taste-skill |
| R-19 | Borde lateral de color de más de 1 px en tarjetas, filas, avisos o callouts. | 2026-10-10 | Impeccable |
| R-20 | Sombra dura desplazada (`4px 4px 0`) fuera de un mundo neobrutalista elegido. | 2026-10-10 | Impeccable |
| R-21 | Sparklines, anillos de progreso o rectángulos con sombra que sustituyen al contenido. | 2026-10-10 | Impeccable |
| R-22 | Emojis o caracteres Unicode en lugar de un juego de iconos. | 2026-10-10 | Impeccable |

## Texto

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-23 | «Acme», «John Doe», `99,99 %`, lorem ipsum y cualquier cifra, testimonio o logo inventado. | 2026-10-10 | taste-skill |
| R-24 | `→` añadido al final de enlaces y botones. | 2026-10-10 | frontend-design |
| R-25 | Metadatos encadenados con puntos medios (`A · B · C`) y etiquetas «PALABRA — fragmento». | 2026-10-10 | frontend-design, taste-skill |
| R-26 | La raya (`—`) como recurso de estilo en titulares, etiquetas y botones. | 2026-10-10 | taste-skill |
| R-27 | Botones que no dicen qué pasa («Enviar», «Continuar») en lugar de la acción («Guardar cambios»). | 2026-10-10 | frontend-design, Impeccable |

## Movimiento

| Id | Entrada | Desde | Fuente |
|---|---|---|---|
| R-28 | La misma entrada de fundido y subida en cada sección al cargar. | 2026-10-10 | Impeccable |
| R-29 | `transition: all`, animaciones de más de 300 ms en la interfaz y `ease-in` en respuestas al usuario. | 2026-10-10 | make-interfaces-feel-better, emil-design-eng |
| R-30 | Animar desde `scale(0)`. Se empieza desde `0.95` o más, con opacidad. | 2026-10-10 | emil-design-eng |
| R-31 | Animación en interacciones de alta frecuencia (atajos de teclado, filas de una tabla que se usa cien veces al día). | 2026-10-10 | emil-design-eng |
| R-32 | Bucles infinitos (brillos, pulsos) que no respetan `prefers-reduced-motion`. | 2026-10-10 | emil-design-eng, taste-skill |

## Cómo se aplica

1. En la **dirección**: la pasada 2 de [direction.md](direction.md) recorre esta lista contra el plan.
2. En la **verificación**: `verify` cuenta las marcas de esta lista que se ven en la pantalla
   (`scripts/tells.mjs`, por su identificador) y, con 3 o más, avisa de una pantalla de plantilla. Lo
   que el brief pide en «## Marcas pedidas», o lo que ya está en los tokens del sistema de diseño, sale
   como «pedida por el brief» y no cuenta: el texto del propio brief («ESBK 2026 · Navarra I») no es un
   tell aunque lleve puntos medios. Las entradas sin detector (R-05, R-13, R-15, R-21 y R-31) las mira
   el revisor.
3. El criterio 3 de [rubric.md](rubric.md) parte de esa cuenta y descuenta según cuántas haya. El
   detector **no decide** el veredicto: cada marca se comprueba en la captura y en el código.

## Cómo se cambia

1. Una entrada nueva va en su grupo con el siguiente identificador libre, la fecha y la fuente. Una
   entrada que se quita deja su identificador sin usar.
2. Cada cambio sube la versión de la cabecera y añade una fila al historial con la versión, la fecha
   y el motivo. Un cambio sin motivo no entra.
3. La prueba `tests/design-review/vocabulario.test.mjs` del engine comprueba que cada entrada lleva
   fecha y fuente y que la versión de la cabecera es la última del historial.

## Historial

| Versión | Fecha | Cambio | Motivo |
|---|---|---|---|
| 1 | 2026-10-10 | Primera lista: 32 entradas en seis grupos (UC-9003). | Recoger los defaults de la UI hecha con modelos que señalan las cinco fuentes y que se vieron en la prueba UC-9001. |
| 2 | 2026-12-02 | Versión, identificador, fecha y fuente en cada entrada, e historial (UC-14101). Ninguna entrada cambia. | Que la lista no se quede vieja: saber desde cuándo está cada entrada y de dónde sale permite revisarla y quitar lo que deje de ser un default. |
| 3 | 2026-12-02 | «Cómo se aplica»: `verify` cuenta las marcas por pantalla, con aviso a partir de 3 y las pedidas por el brief aparte (UC-14102). Ninguna entrada cambia. | Contar las marcas de una pantalla en vez de vetarlas una a una: una sola puede ser una decisión; tres o más juntas son la plantilla. |
