He terminado la revisión. Total: 27/40 y veredicto Block, por una cifra inventada que contradice el brief.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La tarjeta «App de reservas» dice **«4 preguntas»**, pero el brief da «0 preguntas» (`pantalla.html:148` y `:153`; aparece en las dos capturas). Es una cifra sin fuente y contradice el dato real. El resto sí sale del brief: Ana Auditoría, los dos proyectos, «Embed Projects» y la sección Administración, que el brief justifica en sus notas. En el móvil, la pestaña «Inicio» no tiene equivalente en el brief ni en la navegación ancha. |
| 2 | Jerarquía | 3 | El aviso de arriba contesta a la primera pregunta y las tarjetas a la segunda. Pero el aviso dice 3 acciones y las tarjetas suman 1 + 2 + 4 = 7. Además, «30 sept» no lleva etiqueta y no se sabe que es el último movimiento. Los chips «4 preguntas» y «0 decisiones» pesan casi lo mismo que los pendientes reales. |
| 3 | Tells | 4 | Encuentro uno: el mismo `rounded-lg` con `shadow-sm` en tarjetas, aviso, chips y navegación activa (`:148`), sin jerarquía de superficies. No cuento como tells «ADMINISTRACIÓN» y «VER TODAS», porque son texto literal del brief, ni la mono del dato, que es un dato. Las dos tarjetas iguales las pide el brief («una tarjeta por proyecto»). |
| 4 | Tipografía | 4 | IBM Plex Sans con Plex Mono es una elección deliberada (`:41`, `:84`). La escala se lee clara y las cifras usan `tabular-nums` (`:132`). Pegas menores: la mono solo aparece en la fecha, como pieza aislada, y «VER TODAS» en mayúsculas no aporta. |
| 5 | Color | 3 | El ámbar significa dos cosas: «En pausa» y «1 pregunta para ti». El aviso, que es lo más importante de la pantalla, es gris neutro con icono negro (`bg-accent-soft`, captura 1440, y=150). El contraste pasa AA según el JSON (0 hallazgos), y `--ink-500:#6b6e74` sobre blanco da unos 5:1. |
| 6 | Estados y acabado | 3 | `:focus-visible` está definido globalmente (`:132`) y hay `hover` en tarjetas y aviso. No hay `:active`. Los radios no son concéntricos: la tarjeta lleva `rounded-lg` con `p-6` y los chips de dentro también `rounded-lg`. Los ceros se pintan como chips grises en vez de un estado «Nada pendiente». |
| 7 | Responsive | 4 | El `scrollWidth` es 390 y 1440, sin desbordamiento. La lista va antes que cualquier resumen y la barra inferior es usable. Pegas: a 390 px «pendientes» y «VER TODAS» quedan casi pegados (captura 390, y=142). Ninguna pestaña marca la página actual: `aria-current` solo está en la vista ancha (`:148`). |
| 8 | Movimiento | 4 | 140 ms con `cubic-bezier(.2,0,0,1)`, que es ease-out, y `prefers-reduced-motion` anula las transiciones (`:132`). No hay animación al cargar. La pega: `.transition-all` se redefine con `width` y colores (`:139`), así que no se limita a `transform` y `opacity`. |

**Total: 27/40 · Veredicto: Block**. Incumple el brief con una cifra inventada. El arreglo es de una línea.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Tarjeta «App de reservas», `pantalla.html:148` y `:153` | «4 preguntas» no sale del brief, que da «0 preguntas». Además contradice el aviso de 3 acciones. | Cambiar a «0 preguntas». |
| Media | Aviso «Tienes 3 acciones pendientes», `:148` y `:153` | Es lo más importante de la pantalla y va en gris neutro, con menos color que los chips de las tarjetas. | Darle el color de «pendiente de ti», distinto del de estado del proyecto. |
| Media | Chip «1 pregunta para ti» y etiqueta «En pausa» | El mismo ámbar significa «te toca contestar» y «proyecto parado». | Dejar el ámbar para una de las dos cosas y pasar «En pausa» a un neutro de estado. |
| Media | Pie de cada tarjeta, «30 sept» | La fecha no lleva etiqueta y no se entiende que es el último movimiento. | Añadir una etiqueta, por ejemplo «Último movimiento: 30 sept», sin datos nuevos. |
| Baja | Chips «0 preguntas» y «0 decisiones» | Los ceros pesan casi igual que los pendientes reales. | Pintarlos como texto secundario, sin fondo. |
| Baja | Barra de pestañas a 390 px, `:153` | Ninguna pestaña marca la página actual, y «Inicio» no tiene equivalente en el brief. | Poner `aria-current` y el estilo activo en la pestaña de Mis proyectos, y justificar o quitar «Inicio». |
| Baja | Tarjetas y chips, `:148` | Los radios no son concéntricos y falta `:active` en tarjetas y aviso. | Reducir el radio de los chips respecto al de la tarjeta y añadir un estado `:active`. |
| Baja | `:139` | `.transition-all` anima `width` y colores. | Limitarla a `opacity` y `transform`. |

## Tres problemas prioritarios

1. **«4 preguntas» → «0 preguntas»** (`pantalla.html:148` y `:153`): quita la cifra inventada y el descuadre con el aviso de 3 acciones.
2. **El aviso de acciones pendientes necesita color propio** (bloque `bg-accent-soft`, `:148` y `:153`): es la respuesta a la primera pregunta del brief y ahora es lo más apagado de la pantalla.
3. **Un color por significado en ámbar** (chip «1 pregunta para ti» frente a la etiqueta «En pausa»): separar «te toca» de «proyecto parado» para que lo pendiente se vea de un vistazo.