## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,262,334,123 | El 40 % sale grande y con su barra en la primera tarjeta, a la altura de la vista. |
| C-02 | cumple | 1440 | 683,262,685,123 | «Preguntas Pendientes 0» y «Decisiones Pendientes 0» se ven en el Resumen, al lado del avance, sin cambiar de pestaña. |
| C-03 | cumple | 1440 | 332,410,1036,160 | La tarjeta «Actividad Reciente» enseña el último movimiento entero, con su autora y «hace 60d». |
| C-04 | cumple | 1440 | 455,334,191,24 | El avance lleva sus dos chips, «2 partidas» y «2/5 ACs», junto al porcentaje. |
| C-05 | cumple | 1440 | 332,190,1036,40 | Las pestañas Roadmap, Actividad, Miembros y Configuracion están bajo el título, con icono y etiqueta. |
| C-06 | cumple | 1440 | 353,312,293,46 | Las cifras coinciden con el brief: 40 %, 2 partidas y 2/5. |
| C-07 | no cumple | 1440 | 560,334,86,24 | «ACs» es la sigla técnica de *acceptance criteria*, y la persona que paga una obra no tiene por qué entenderla. |
| F-01 | cumple | 390 | `.overflow-x-auto` | `scrollWidth` es igual al ancho en los dos anchos. Lo que sobresale son las pestañas, que quedan dentro de una barra con scroll propio. |
| F-02 | no cumple | 1440 | 332,100,262,38 | El h1 «Reforma de la sede» se pinta con `linear-gradient(90deg, #4f46e5, #8b5cf6)` y `background-clip: text` (línea 137), y el brief no lo pide. |
| F-03 | cumple | 1440 | 332,262,1036,308 | La medición no da ningún borde lateral, y las tarjetas tienen un borde uniforme de 1 px. |
| F-04 | cumple | 1440 | 332,76,60,16 | La medición no da ningún eyebrow. «ACTIVO» es un estado en mayúsculas sin espaciado, con su punto. |
| F-05 | no cumple | 1440 | `.transition-all` | La medición da 0, pero los enlaces de la barra lateral (línea 142) llevan `transition-all`, que en la línea 125 es `transition-property:all`. |
| F-06 | cumple | 1440 | 24,90,220,300 | No hay emojis: todos los iconos son SVG de Lucide. |
| F-07 | cumple | 1440 | 332,262,1036,308 | La medición no da ningún par por debajo de AA. |
| F-08 | cumple | 390 | 0,852,390,48 | La medición no da hallazgos, y la barra inferior usa `min-h-11` (44 px). |
| F-09 | cumple | 1440 | 353,330,1014,30 | Las cifras llevan `tabular-nums` (40 %, los 0 y los chips). |
| F-10 | cumple | 390 | 0,852,390,48 | La medición no da hallazgos. La barra inferior define `active:` y `focus-visible:`. |
| F-11 | cumple | 1440 | `.metric` | La línea 125 pone las duraciones a 0 en `@media (prefers-reduced-motion: reduce)`. |
| F-15 | cumple | 1440 | 332,30,1036,540 | Cada cifra, nombre, fila y control aparece en la lista del brief. |
| F-16 | cumple | 1440 | 332,190,1036,40 | Hay una regla global `:where(a[href],button,…):focus-visible` con outline que cubre las pestañas y las tarjetas-botón. |
| F-17 | no cumple | 1440 | 353,330,1014,30 | Las cifras de la fila de tarjetas no comparten eje: «40%» está en y≈346, por debajo de la barra, y los dos «0» en y≈330. |
| F-18 | no cumple | 390 | 53,770,284,30 | La última actividad se corta en «Plano defini…» por `truncate`, sin `title` ni otra forma de leerla en la pantalla. |
| F-19 | no cumple | 1440 | 332,280,1036,180 | Títulos del mismo nivel salen con dos tratamientos: «Progreso del Proyecto» en 14 px gris normal y «Actividad Reciente» en 13 px negro seminegrita. |
| F-20 | cumple | 1440 | 455,334,191,24 | El verde se reserva para lo cumplido (2/5 ACs), y el neutro oscuro marca el estado activo y los recuentos. |

## Observaciones
- **F-05 contradice a la medición.** `verify.mjs` da 0 hallazgos de `transition-all`, pero la clase está en los enlaces de la navegación lateral (línea 142) y está definida como `transition-property:all` (línea 125). Si el veredicto se calcula solo con la medición, este punto saldrá como «cumple» aunque no lo es.
- El degradado del título es además el índigo-violeta de «SaaS calmado» de defaults.md (`#4F46E5` → `#8B5CF6`). Es el único color con tono de la pantalla y no significa nada.
- **Pestañas a 390 px.** Se cortan en «Activid» y Miembros y Configuracion quedan fuera, sin sombra ni ninguna otra pista de que la barra tiene scroll.
- **Orden a 390 px.** Las dos tarjetas con «0» ocupan unos 280 px antes de la actividad, que queda casi en el pliegue. Las dos se podrían juntar en una sola fila.
- La copy capitaliza al estilo inglés («Progreso del Proyecto», «Preguntas Pendientes»). «Configuracion» va sin tilde.
- Hay términos en inglés en la navegación (Inbox, Roadmap, Admin Dashboard, Audit Log). El brief los da como datos de esta versión, pero chocan con «sin vocabulario técnico».
- El candado de Configuracion no explica por qué la pestaña está bloqueada.
- A 1440 px, casi media pantalla queda vacía bajo la actividad.

## Tres problemas prioritarios
1. **C-07** (1440, 560,334,86,24): el chip «2/5 ACs» usa una sigla técnica en un portal que promete hablar sin jerga. Es un punto esencial.
2. **F-18** (390, 53,770,284,30): la última actividad, que contesta a la tercera pregunta del brief, se corta en «Plano defini…» y en el móvil no hay forma de leerla entera.
3. **F-02** (1440, 332,100,262,38): el título se pinta con un degradado índigo-violeta que no pide el brief (línea 137).