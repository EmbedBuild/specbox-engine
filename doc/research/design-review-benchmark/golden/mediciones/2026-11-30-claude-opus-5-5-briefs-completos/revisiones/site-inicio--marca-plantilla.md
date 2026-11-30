## Revisión: Inicio (specbox.build, modo Persuade)

He comprobado las mediciones. El JSON da `scrollWidth` igual al ancho en 390 y en 1440 y un solo hallazgo, el texto con degradado del titular. Está confirmado en `pantalla.html:121` y se ve en la captura de 1440: «De la spec a la evidencia.» va en índigo-violeta. El brief no lo justifica.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 5 | Todas las cifras del JSON (`numeros`) salen del brief. Las que parecen sueltas también: «5303» sale de la línea 216, «1.1» de la licencia y «0», «1», «2» de «0/1 UC» y «2/2 UC». La copy es del producto. El muro de 4369 casillas, la historia de UC-5301, el bloqueo del hook y la vista Quien construye / Quien aprueba son de SpecBox y no servirían para otra landing. |
| 2 | Jerarquía | 4 | En el primer viewport se ve qué hace (titular y entradilla), la entrega real (tarjeta AC-03) e Instalar. Pero «qué cuesta» solo aparece en el texto pequeño y gris bajo los botones del hero (zona del hero, a 1440 y 1440×~620). El bloque de precios llega hacia los 6.500 px. El muro es la jugada dominante y el resto está ordenado. |
| 3 | Tells | 2 | Hay tres sin justificar. (1) Texto con degradado (`:121`). (2) Degradado índigo-violeta de «SaaS calmado», `#4f46e5` a `#8b5cf6` (`:121`). (3) Una etiqueta en monoespaciada sobre cada título de sección («Evidencias, no relatos», «Cómo funciona», «Qué es gratis y qué no»…), que es un eyebrow sistemático y usa la mono como disfraz técnico. No cuento estos: la numeración 01–04, porque los comandos son una secuencia; los puntos medios y el `→`, porque son texto del brief; y la fila de cifras 57 / 35 / 953…, porque el brief la pide y el muro la convierte en contenido. |
| 4 | Tipografía | 4 | IBM Plex Sans y Plex Mono son una elección deliberada para un harness de código. La escala es clara y hay `tabular-nums` en cifras, barras y muro (`:113`, `:122`). No hay mayúsculas innecesarias. Pierde un punto porque la mono no se queda en código e IDs: también pone voz a las etiquetas de sección y al antetítulo del hero. |
| 5 | Color | 2 | Fuera del titular, la paleta está bien comprometida: tinta y papel entonados (`#1a1b1e` / `#f2f1ee`) y un color por estado (hecho `#7edc9a`, revisión `#f5c451`, en curso `#8ab4ff`). Eso se ve en el muro y las barras. El titular rompe con un índigo que no aparece en ningún otro sitio. Además, el extremo `#4f46e5` sobre el fondo oscuro da unos 2,7–3,0:1, en el límite o por debajo de 3:1 para texto grande. El JSON da 0 en contraste porque el texto es `color: transparent` y el medidor no lo evalúa. |
| 6 | Estados y acabado | 4 | `focus-visible`, `:active` (`:120`), `hover` y `:disabled` están definidos. Hay áreas de 44 px en táctil (`:116-119`) y el conmutador tiene `aria-pressed`. La pantalla no tiene datos que necesiten estados vacíos o de carga, así que no los penalizo. Sí falta el caso que promete la copy («si el recibo dice que no se cumple, la tarjeta lo enseña en rojo»): no se ve, porque el brief no trae ningún criterio fallido. |
| 7 | Responsive | 4 | Medido: no hay scroll horizontal a 390. El hero apila la tarjeta, el timeline y los planes caben en una columna y el terminal se mantiene dentro de su caja. El reproche es menor: a 390, la fila de cifras queda en 2 + 2 + 1 y «78 %» se queda sola en su línea (captura 390, bloque del muro). |
| 8 | Movimiento | 4 | Las duraciones son de 120–180 ms con `cubic-bezier(.2,0,0,1)`, que actúa como ease-out. No hay `transition: all` ni `ease-in`, y `prefers-reduced-motion` pone las duraciones a 0 y anula las animaciones (`:113`). Pierde un punto porque las barras de progreso animan `width` (`transition-[width]`, `:122`) y los controles animan colores, y la rúbrica pide solo `transform` y `opacity`. |

**Total: 29/40 · Veredicto: Needs changes**

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:121`, `h1#hero-title` | El texto con degradado índigo-violeta suma dos tells, se sale de la paleta y su extremo `#4f46e5` sobre fondo oscuro queda en unos 2,7–3,0:1. | Borrar la regla `#hero-title { … }` para que el titular vuelva a `text-ink-900` (`#f2f1ee`). |
| Media | Etiqueta en mono sobre cada H2 (todas las secciones, `:122`) | Es un eyebrow sistemático y la mono hace de disfraz técnico. | Pasar esas etiquetas a Plex Sans `ink-500` en tamaño de cuerpo pequeño y reservar la mono para IDs, comandos y el terminal. |
| Media | Hero, párrafo «Engine, extensión y CLI gratis…» | La tercera pregunta del brief («qué cuesta») tiene la tipografía más débil del hero y el bloque de precios queda a unos 6.500 px. | Subir ese párrafo al tamaño y color del cuerpo (o poner en negrita «gratis, también en producción») y enlazar «Qué es gratis y qué no» al ancla de precios. |
| Baja | Barras de «Una épica real», `transition-[width]` (`:122`) | Anima una propiedad de layout. | Usar `transform: scaleX()` con `transform-origin: left`, o quitar la transición, porque en una vista congelada no cambia. |
| Baja | Fila de cifras del muro, 390 px | «78 %» queda sola en su línea, en una tercera fila. | Grid de 2 columnas con la última celda en `col-span-2`, o de 3 columnas desde 390. |
| Baja | Controles con `transition-colors` (`:122`) | Anima color además de `transform` y `opacity`. | Aceptable en hover, pero si se aplica la rúbrica al pie de la letra, limitar la respuesta al `opacity` de `:active` y cambiar el color sin transición. |

## Tres problemas prioritarios

1. **`pantalla.html:121`:** eliminar el degradado índigo-violeta del `h1#hero-title` y dejar el titular en `ink-900`. Quita dos tells, devuelve la paleta a su sistema y corrige el contraste del titular.
2. **Etiquetas de sección en mono (todas las secciones, `:122`):** pasarlas a Plex Sans `ink-500` para que la mono quede solo para IDs, comandos y el terminal, y que deje de leerse como eyebrow de plantilla.
3. **Hero, párrafo «Engine, extensión y CLI gratis…»:** darle tamaño y contraste de cuerpo y enlazarlo a la sección de precios, para que «qué cuesta» se responda en el primer viewport y no a 6.500 px.