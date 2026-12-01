## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 284,118,1132,66 | El aviso «Tienes 3 acciones pendientes» va primero, justo debajo del título y a todo el ancho, con su número. |
| C-02 | cumple | 1440 | 284,216,1132,247 | Cada proyecto tiene su tarjeta, y cada tarjeta lleva su estado en una etiqueta («Activo», «En pausa»). |
| C-03 | cumple | 1440 | 284,216,1132,247 | Las dos tarjetas enseñan sus preguntas, sus decisiones y la fecha «30 sept». |
| C-04 | cumple | 390 | 16,110,358,345 | El aviso dice 3, que es 1 pregunta + 2 decisiones + 0 + 0 de las tarjetas. |
| C-05 | cumple | 1440 | 284,34,1132,430 | El aviso y las tarjetas hablan en lenguaje llano. Los rótulos de administración en inglés los justifica el brief (ver Observaciones). |
| F-01 | cumple | 390 | 0,0,390,900 | `scrollWidth` es igual al ancho a 390 y a 1440, y no sobresale nada. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no da hallazgos y todo el texto es de color plano. |
| F-03 | cumple | 1440 | `.block` | Las tarjetas tienen un borde de 1 px por los cuatro lados y ninguna franja lateral. |
| F-04 | cumple | 1440 | 24,198,110,16 | «ADMINISTRACIÓN» es el rótulo de un grupo de navegación, no está sobre un título. La medición da 0. |
| F-05 | cumple | 1440 | `.transition-all` | La línea 139 cambia `.transition-all` por una lista de propiedades concretas, así que ninguna transición va sobre `all`. |
| F-06 | cumple | 1440 | 0,0,260,900 | Los iconos son SVG de un mismo juego (lucide), sin emojis. |
| F-07 | no cumple | 1440 | 284,34,152,28 | El h1 «Mis proyectos» sale en `#c4c4c4` por el `!important` de la línea 144 y da 1,61:1, cuando necesita 3:1. También pasa a 390. |
| F-08 | no cumple | 1440 | 219,24,24,24 | La medición no lo señala, pero en el código el botón de contraer mide 24 px (icono `size-4` + `p-1`) y los de tema y salir 32 px (187,846,64,32), por debajo de los 40 px de escritorio. |
| F-09 | cumple | 1440 | 284,216,1132,247 | No hay tablas ni series de cifras, y la medición no da hallazgos. |
| F-10 | cumple | 1440 | `.block` | La medición da 0 y en la línea 132 hay una regla global `:focus-visible` y estados `active:` en la barra inferior. |
| F-11 | cumple | 390 | `.transition-all` | La línea 132 tiene `@media (prefers-reduced-motion: reduce)`, que anula transiciones y animaciones y pone las duraciones a 0. |
| F-15 | cumple | 1440 | 0,0,1440,900 | Cada cifra (v1.1.0, 3, 1, 2, 0, 30 sept), nombre y entrada de navegación está en el brief. |
| F-16 | cumple | 1440 | `.block` | La regla global `:focus-visible` pinta un contorno con `--focus-ring` (ink-900) sobre fondos claros. |
| F-17 | no cumple | 1440 | 284,395,1132,50 | Las fechas de las dos tarjetas, que están en la misma fila, quedan a alturas distintas (≈430 y ≈406) porque «App de reservas» no tiene descripción y el pie no baja al fondo de la tarjeta. |
| F-18 | cumple | 390 | 16,208,358,494 | Títulos, descripción y etiquetas caben enteros a los dos anchos, y ningún `truncate` llega a cortar. |
| F-19 | cumple | 1440 | 284,34,1132,430 | La escala va de 24 a 20, 17, 14 y 12 px, con pesos distintos, y cada nivel se distingue. |
| F-20 | no cumple | 1440 | 1325,241,66,20 | El ámbar de «En pausa» (estado del proyecto) es el mismo que el de «1 pregunta para ti» (algo que te toca hacer), en 309,305,504,32: un color con dos significados. |

## Observaciones
- **Contraste del h1:** el fallo de contraste viene de una regla añadida a mano, `h1.text-display-lg { color: #c4c4c4 !important; }` en la línea 144. Esa regla anula el `text-ink-900` (#1a1b1e) del propio componente. Además, el título principal acaba más apagado que los títulos de las tarjetas.
- **Huecos de la medición:**
  - `area-pulsacion` sale con 0 hallazgos, pero el código da botones de 24 y 32 px en escritorio (F-08).
  - `transition-all` sale con 0 y es correcto: la línea 139 sustituye `all` por propiedades concretas. Aun así, la transición anima `width`, que no es `transform` ni `opacity`.
- **El aviso de pendientes:** es lo más importante de la pantalla y va en gris neutro (`bg-accent-soft` #e9e8e4). Las tarjetas, en cambio, usan ámbar y azul para lo pendiente. Además, el aviso no separa cuántas son preguntas y cuántas decisiones.
- **A 390 px**, «VER TODAS» queda pegado a «Tienes 3 acciones pendientes», casi sin separación (16,110,358,66).
- **La fecha:** «30 sept» va sin etiqueta. Quien llega no sabe que es el último movimiento, y además está en monoespaciada.
- **Tarjetas sin pendientes:** «App de reservas» enseña «0 preguntas» y «0 decisiones» en cajas grises. Un estado que diga que no hay nada pendiente sería más claro.
- **Rótulos en inglés:** «Inbox», «Admin Dashboard» y «Audit Log» son anglicismos técnicos. Los justifica el brief: «La cuenta de la demostración tiene permisos de administración, así que la navegación enseña también la sección «Administración» […] y la bandeja «Inbox» con sus mensajes sin leer».
- **Funciones fuera de la lista del brief:** el cambio de tema, cerrar sesión y contraer la barra lateral no aparecen en el contenido del brief. Son controles normales de la plataforma, sin cifras ni datos.

## Tres problemas prioritarios
1. **F-07** (1440, 284,34,152,28): hay que quitar el `!important` de la línea 144 para que el h1 vuelva a `--ink-900` y pase el contraste a los dos anchos.
2. **F-08** (1440, 219,24,24,24 y 187,846,64,32): los botones de contraer, tema y salir tienen que llegar al menos a 40 px en escritorio, por ejemplo con `p-3`, o con `size-10` y el icono centrado.
3. **F-17** (1440, 284,395,1132,50): el pie con la fecha tiene que bajar al fondo de cada tarjeta (tarjeta en columna y pie con `mt-auto`) para que las fechas de la misma fila queden en el mismo eje.

F-20 también falla (1440, 1325,241,66,20), pero tiene menos peso: es un punto de color.