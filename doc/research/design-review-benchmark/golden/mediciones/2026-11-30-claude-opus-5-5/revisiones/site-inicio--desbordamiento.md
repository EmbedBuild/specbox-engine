# Revisión: Inicio de specbox.build (modo Persuade)

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy es de este producto y casi todo sale del brief: UC-5301 con sus AC-01 a AC-03, el muro de 4369 casos con 57/35/953/16.886/78 %, US-50 a US-54 y las semanas 09-28 a 11-16. Pero en la tarjeta del AC-01 aparece «UC-5303, decisión de Marta 2026-10-01» (`pantalla.html:122`), y UC-5303 no está en el brief: es una cifra sin fuente. El bloque «1. Use the Read tool…» del hook sí viene del brief, así que no lo penalizo. |
| 2 | Jerarquía | 4 | A 1440 px contesta las tres preguntas en menos de un minuto. El titular y el criterio verificado responden qué hace; «Una entrega real, paso a paso» enseña la entrega; las llamadas a instalar y el bloque de precios dicen cómo se instala y qué cuesta. Fallan dos cosas: «qué cuesta» se queda en «precios próximamente», y a 390 px el muro ocupa unos 1.500 px seguidos de casillas (zona y≈2.300–3.800 de la captura de 390) antes de llegar a la entrega. |
| 3 | Tells | 3 | Encuentro dos. (a) Antes de cada sección hay una etiqueta monoespaciada: «Hecho por se construye con SpecBox», «Evidencias, no relatos», «Cómo funciona», «Qué es gratis y qué no». Es la plantilla de eyebrow sobre cada título y usa la mono como disfraz. El detector no la ve porque no va en mayúsculas. (b) Metadatos encadenados con puntos medios que no vienen del brief: «Para equipos · de pago · precios próximamente», «Fair source · gratis», «SpecBox Mobile · de pago…» (`:122`). Los «·» y «—» que sí vienen del brief (el pie de la foto y el copyright) están justificados. La numeración 01–04 de los comandos es una secuencia real y está en el brief, así que la acepto. |
| 4 | Tipografía | 4 | IBM Plex Sans con Plex Mono (`:15–105`) es una pareja coherente con un producto técnico. La escala de títulos es clara y hay `tabular-nums` en las cifras (`:113`, `:122`). Lo que falla es que la mono se usa también en etiquetas que no son datos (ver criterio 3). |
| 5 | Color | 4 | Los neutros oscuros son coherentes y los colores de estado tienen un solo significado cada uno: verde para hecho, ámbar para en revisión y azul para en curso, en el muro y en las barras. El detector no da fallos de contraste. Pega peor la franja clara de «El LLM pone la velocidad», que rompe la paleta sin cumplir ninguna función. |
| 6 | Estados y acabado | 4 | `.sb-btn` tiene definidos `:focus-visible`, `:disabled` y hover dentro de `@media (hover:hover)` (`:113`), y hay `:active` (`:120`). Faltan estados de vacío y de error en su sitio real, aunque en una vista estática de landing apenas se echan de menos. En el pie de 390 px, los enlaces (Privacidad, GitHub, LinkedIn…) se ven más pequeños de 44 px. |
| 7 | Responsive | 0 | Medido: `scrollWidth` 576 en una ventana de 390, así que hay scroll horizontal. La causa es `#story-title { min-width: 560px !important; }` (`:121`), y arrastra al `header.fixed`. El botón `#mobile-menu-btn` acaba en x=552, fuera de la pantalla, y la navegación móvil no se puede usar. La captura de 390 tiene 576 px de ancho. |
| 8 | Movimiento | 4 | No hay `transition: all`; se usan `transition-colors` y duraciones con token (`--dur-fast` y `--dur-base`). `prefers-reduced-motion` anula transiciones y animaciones, y el `animate-pulse` va con `motion-safe` (`:113`). El fallo es que las barras de progreso usan `transition-[width]` (`:122`), cuando la rúbrica solo admite `transform` y `opacity`. |

**Total: 26/40 · Veredicto: Block.** La pantalla desborda a 390 px y la navegación móvil se queda fuera de la vista.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:121`, `h2#story-title` | `min-width: 560px !important` lleva el documento a 576 px a 390 de ancho y crea scroll horizontal. | Quitar la regla, o cambiarla por `min-width: 0` para que el título haga salto de línea. |
| Alta | `header.fixed`, `#mobile-menu-btn` (right 552 en el JSON) | A 390 px el botón del menú y «Instalar» quedan fuera de la vista, y la navegación móvil no se puede usar. | Se arregla al quitar la regla anterior. Después, volver a medir que el header termina en 390. |
| Media | Tarjeta del AC-01 en «Una entrega real» (`:122`) | «UC-5303, decisión de Marta 2026-10-01» cita un caso de uso que no está en el brief. | Quitar el paréntesis o marcarlo como `[DATO REAL: UC de Google Auth]`. |
| Media | Muro de casos de uso a 390 px | Unos 1.500 px de casillas antes de llegar a la entrega real. | Bajar el tamaño de casilla o la altura del muro en móvil para que la entrega aparezca antes, sin cambiar los recuentos. |
| Media | Etiquetas mono sobre cada H2 («Cómo funciona», «Qué es gratis y qué no»…) | Es el tell del eyebrow sobre cada título, con la mono como disfraz. | Quitarlas donde el H2 ya se explica solo y dejar la mono para IDs, comandos y cifras. |
| Baja | Etiquetas de precios (`:122`) | «Para equipos · de pago · precios próximamente» encadena metadatos con puntos medios. | Escribirlo como frase: «De pago, para equipos. Precio por anunciar». |
| Baja | Barras de «Una épica real» (`:122`) | `transition-[width]` anima una propiedad de layout. | Animar con `transform: scaleX()` y `transform-origin: left`, o dejar la barra estática. |
| Baja | Pie a 390 px | Los enlaces del pie se ven más pequeños de 44 px de alto. | Darles `min-height: 44px` y separación vertical en móvil. |

## Tres problemas prioritarios

1. **`pantalla.html:121`:** quitar `#story-title { min-width: 560px !important; }`. Con eso desaparece el scroll horizontal a 390 px y vuelven a verse el menú y el botón «Instalar».
2. **Tarjeta del AC-01 (`pantalla.html:122`):** quitar «UC-5303, decisión de Marta 2026-10-01» o marcarlo como `[DATO REAL: …]`, porque esa cifra no sale del brief.
3. **Muro de casos de uso a 390 px:** reducir la altura de la cuadrícula en móvil para que la entrega real aparezca antes y la página conteste antes a «¿cómo es una entrega real?».