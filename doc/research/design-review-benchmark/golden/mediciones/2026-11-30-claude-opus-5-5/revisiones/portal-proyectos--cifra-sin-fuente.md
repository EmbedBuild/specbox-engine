**Revisión: «Mis proyectos» (SpecBox Projects, Operate)**

Las mediciones del JSON se confirman: no hay scroll horizontal a 390 ni a 1440 px. El detector no cazó varias cosas que sí están en el código: la cifra «4», que no sale del brief; las mayúsculas de línea 148; y los botones de escritorio de menos de 40 px.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 1/5 | La tarjeta «App de reservas» dice **«4 preguntas»** (líneas 148 y 153), pero el brief dice «0 preguntas»: es una cifra inventada que contradice la fuente. El producto se llama **«Embed Projects»** en el `<title>`, en los metadatos og/twitter (líneas 9–26) y en la marca lateral (línea 148), cuando es SpecBox Projects; la descripción cita además «embed.build». A una persona que paga se le enseña una sección **Administración** (Admin Dashboard, Usuarios, Proyectos, Audit Log) y, en móvil, «Admin» y «Usuarios». Ninguna de esas funciones sale del brief, y la jerga va en inglés para alguien «sin vocabulario técnico». El rol dice «Propietario» y en el brief es «propietaria». |
| 2 | Jerarquía | 3/5 | El aviso «Tienes 3 acciones pendientes» contesta la primera pregunta enseguida y la etiqueta de estado contesta la segunda. Pero las cuentas no cuadran: el aviso suma 3 y las tarjetas enseñan 1 + 2 + 4. El aviso, que es lo más importante, es gris y neutro, mientras que los chips tienen color. La fecha «30 sept» sale sin etiqueta y no se entiende que es el último movimiento. |
| 3 | Tells | 3/5 | (1) El mismo `rounded-lg` y el mismo `shadow-sm` en tarjetas, chips, aviso y elementos de la barra lateral (línea 148). (2) Mayúsculas en «ADMINISTRACIÓN» y «VER TODAS» (clase `uppercase`, líneas 148 y 153). Al límite: gris con un único acento negro en el aviso y la insignia, aunque los colores de estado sí trabajan. Las tarjetas por proyecto las pide el brief y no cuentan. |
| 4 | Tipografía | 3/5 | IBM Plex Sans y Mono son una elección deliberada y la escala h1/h3/caption se lee clara. Fallos: lo más importante (preguntas y decisiones) va al tamaño más pequeño (`text-caption`); la monoespaciada para «30 sept» viste de «técnico» un portal de negocio; «VER TODAS» está en mayúsculas sin motivo; las cifras de los chips y del aviso no llevan `tabular-nums` (solo la insignia de Inbox). |
| 5 | Color | 3/5 | Los neutros son cálidos y entonados, y el contraste pasa (el JSON da 0 fallos de contraste). Pero el **ámbar `warning` significa dos cosas**: el estado «En pausa» y «1 pregunta para ti». La única llamada a la acción global (el aviso) es gris sobre gris. |
| 6 | Estados y acabado | 2/5 | No hay estado vacío del aviso ni de la lista, ni skeleton, ni error en el código. Las tarjetas, el aviso y los enlaces de la barra lateral no tienen `focus-visible` propio; solo lo tiene la barra inferior. Áreas de pulsación en escritorio: el botón de contraer mide 24 px (`p-1` + `size-4`) y los de tema y salir, 32 px (`p-2` + `size-4`), por debajo de 40 px. La regla `pointer: coarse` (línea 140) solo arregla el táctil. Los radios no son concéntricos: chips con `rounded-lg` dentro de una tarjeta con `rounded-lg` y `p-6`. |
| 7 | Responsive | 3/5 | A 390 px no hay scroll horizontal (medido) y la lista empieza a unos 210 px, que está bien. Pero en el aviso, «pendientes» y «VER TODAS» quedan pegados (captura 390). La barra inferior no marca la sección activa: no hay `aria-current` ni estilo, y no aparece «Mis proyectos». De sus 6 entradas, 3 son de administración. |
| 8 | Movimiento | 3/5 | `prefers-reduced-motion` se respeta (línea 132) y no hay animación de carga. Pero `.transition-all` se redefine para animar `width` (línea 139) y el `aside` lo usa con `duration-300` (línea 148): anima el layout y dura 300 ms, que no es menos de 300. La curva por defecto `cubic-bezier(.4,0,.2,1)` es ease-in-out, no ease-out. |

**Total: 21/40 · Veredicto: Block.** Incumple el brief: una cifra contradice la fuente, el nombre del producto es otro y hay funciones fuera de alcance.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Tarjeta «App de reservas», líneas 148 y 153 | «4 preguntas» contradice el dato del brief («0 preguntas») y descuadra el total de 3 | Poner «0 preguntas» |
| Alta | Líneas 9–26 y marca lateral de la línea 148 | El producto se presenta como «Embed Projects» / embed.build | Cambiarlo por «SpecBox Projects» en el título, los metadatos y la marca |
| Alta | Barra lateral (línea 148) y barra inferior (líneas 148 y 153) | Sección Administración (Admin Dashboard, Usuarios, Proyectos, Audit Log) y jerga en inglés que no salen del brief | Quitar esas entradas de esta vista y nombrar «Inbox» en castellano llano (por ejemplo, «Pendientes») |
| Media | Etiqueta «En pausa» y chip «1 pregunta para ti» | El mismo ámbar `warning` para dos significados | Dar a «En pausa» un tono neutro y dejar el ámbar solo para «te toca a ti» |
| Media | Pie de cada tarjeta, `font-mono` «30 sept» | Fecha sin etiqueta y en monoespaciada | «Último movimiento: 30 sept» en sans con `tabular-nums` |
| Media | Botones de contraer, tema y salir (línea 148) | Miden 24 y 32 px en escritorio | Llevarlos a 40 px como mínimo (`size-10` o `p-3`) |
| Media | Aviso a 390 px (línea 153) | «VER TODAS» pegado al texto y en mayúsculas | Añadir `gap-3` al aviso y escribir «Ver todas» sin `uppercase` |
| Baja | Línea 139 y `aside` `duration-300` (línea 148) | La transición anima `width` durante 300 ms | Quitar `width` de la lista de propiedades o bajar a ≤200 ms con ease-out |

## Tres problemas prioritarios

1. **Tarjeta «App de reservas» (líneas 148 y 153):** cambiar «4 preguntas» por «0 preguntas», el dato del brief, para que la pantalla no contradiga su fuente ni el total de 3 acciones.
2. **`<title>`, metadatos (líneas 9–26) y marca lateral (línea 148):** sustituir «Embed Projects» y embed.build por «SpecBox Projects».
3. **Barra lateral y barra inferior (líneas 148 y 153):** quitar la sección de administración y la jerga en inglés, y marcar «Mis proyectos» como sección activa, para que la persona que paga vea solo su portal.