# Revisión: Inicio (specbox.build, modo Persuade)

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 182,190,1080,480 | Arriba, la entradilla dice que SpecBox obliga al agente a construir lo pedido y lo demuestra criterio a criterio con un recibo, y al lado sale un criterio verificado con su PR. |
| C-02 | cumple | 1440 | 182,2700,1080,690 | «Historia de UC-5301» recorre la entrega con fecha y hora, desde que empezó hasta que se completó, con cada AC, su estado y su PR de recibo, y al lado la tarjeta del criterio. |
| C-03 | cumple | 1440 | 182,6420,1080,800 | La oferta dice qué es gratis y qué está «de pago · precios próximamente», trae los botones de instalar, y el cierre da además `ext install EmbedBuild.specbox-engine`. |
| C-04 | cumple | 1440 | `#hero-title` | El titular es «De la spec / a la evidencia.». |
| C-05 | cumple | 1440 | 182,1255,1080,1200 | El muro de 4369 casillas lleva los recuentos (57, 35, 953, 16.886, 78 %) y una leyenda con Hechos 3400, En revisión 76, En curso 94 y En cola 799. |
| C-06 | cumple | 1440 | 182,6720,345,440 | La tarjeta gratuita trae «Instalar extensión» y «Código en GitHub», y en el hero y el cierre se repite «Instalar extensión VSCode». |
| C-07 | cumple | 1440 | 790,557,200,22 | La tarjeta del hero cierra con «UC-5301 · 3/3 criterios con recibo». |
| F-01 | cumple | 390 | 0,0,390,12976 | La medición da un scrollWidth de 390 a 390 px y de 1440 a 1440 px, sin elementos que sobresalgan. |
| F-02 | no cumple | 1440 | `#hero-title` | El H1 está pintado con `linear-gradient(90deg, #4f46e5, #8b5cf6)` y `background-clip: text` (pantalla.html:121), y el brief no lo pide. |
| F-03 | cumple | 1440 | `.sb-card` | La medición no encuentra bordes laterales de color: las tarjetas solo llevan un borde de 1 px por los cuatro lados. |
| F-04 | cumple | 1440 | `#wall-title` | La medición no encuentra eyebrows: los rótulos sobre los títulos van en monoespaciada minúscula y sin mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.sb-btn` | La medición no encuentra `transition: all`: los botones solo animan las propiedades de color. |
| F-06 | cumple | 1440 | 182,3610,520,300 | La medición no encuentra emojis: las marcas de la lista de guardarraíles son SVG. |
| F-07 | cumple | 1440 | 182,6420,1080,800 | La medición no encuentra pares por debajo de AA. |
| F-08 | cumple | 390 | `.sb-btn` | La medición no encuentra fallos, y en táctil los enlaces y botones tienen 44 px como mínimo (pantalla.html:116-118). |
| F-09 | cumple | 1440 | `#pace-title` | La medición no encuentra fallos: los recuentos y la serie semanal usan clases con `tabular-nums`. |
| F-10 | cumple | 1440 | `.sb-btn` | `.sb-btn` define `:focus-visible` y `:disabled`, y `:active` está en pantalla.html:120; la medición no encuentra fallos. |
| F-11 | cumple | 1440 | `.motion-safe\:animate-pulse` | El pulso solo corre con `prefers-reduced-motion: no-preference`, y con `reduce` se anulan transiciones y animaciones; la medición no encuentra fallos. |
| F-15 | cumple | 1440 | 182,1255,1080,1200 | Todas las cifras medidas, nombres (Marta) e IDs (incluido UC-5303) aparecen en el brief. |
| F-16 | cumple | 1440 | `.sb-btn` | Hay un `:focus-visible` global con contorno de 2 px en el color de foco para enlaces, botones y campos, y `.sb-btn` repite su propio contorno. |
| F-17 | cumple | 1440 | 182,6720,1080,440 | Las tres columnas de la oferta, los cuatro comandos y las barras semanales comparten eje superior y base. |
| F-18 | no cumple | 1440 | 200,4700,1060,320 | Los títulos de US-50, US-51 y US-53 en «Una épica real de nuestro board» se cortan con elipsis (`.truncate`) y no tienen `title` ni otro modo de leerlos enteros. |
| F-19 | cumple | 1440 | 182,190,1080,480 | Los niveles se distinguen bien: hero de 80 px, secciones de 44 px, subtítulos de 17 px, cuerpo de 16 px y datos de 12-13 px en mono. |
| F-20 | no cumple | 1440 | 182,2393,630,25 | En el muro, «Hechos» va en blanco crudo (`.sb-wall .d` = ink-900), mientras que el mismo estado «hecho» va en verde en la épica, la línea de tiempo y los distintivos «verificada». |

## Observaciones
- El degradado del titular sale de la paleta «índigo-violeta de SaaS calmado» (#4F46E5 → #8B5CF6) que `defaults.md` señala. Es el único color fuera del sistema de neutros y estados, y no tiene relación con el resto de la página.
- Todas las secciones abren con un rótulo pequeño en monoespaciada sobre el título («Evidencias, no relatos», «Cómo funciona»…). No son mayúsculas, así que la regla F-04 no salta, pero repiten el patrón de etiqueta sobre cada título.
- En la tarjeta de SpecBox Cloud, SpecBox Mobile va como un bloque anidado con sus propios enlaces, cerca de quedar como tarjeta dentro de tarjeta.
- A 390 px, el muro de 4369 casillas ocupa una franja muy larga antes de llegar a la entrega real, que es la segunda pregunta del brief.
- Los pasos 01-04 son una secuencia real, así que la numeración está justificada.

## Tres problemas prioritarios
1. **F-02**, `#hero-title`: quitar el degradado índigo-violeta del H1 y pintarlo en el color de texto del sistema (ink-900), para que la promesa no lleve el tell más reconocible de la página.
2. **F-18**, 1440 · 200,4700,1060,320: dejar que los títulos de la épica pasen a dos líneas, o añadirles `title`, para que US-50, US-51 y US-53 se lean enteros.
3. **F-20**, 1440 · 182,2393,630,25: pintar las casillas «Hechos» del muro con el mismo verde de «hecho» que la épica y la línea de tiempo, o dar a «hecho» un único color en toda la página.