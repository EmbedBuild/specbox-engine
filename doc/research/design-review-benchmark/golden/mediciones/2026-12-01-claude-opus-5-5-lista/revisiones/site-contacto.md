## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 184,290,800,60 | La entradilla dice a quién se escribe y quién contesta («Te responde Marta Robledo, que construye SpecBox»), con el nombre que da el brief. |
| C-02 | cumple | 1440 | 184,800,1072,250 | Cada canal dice para qué sirve: los fallos o ideas van a issues, la seguridad a la política privada («no abras una issue») y LinkedIn es «para hablar… sin más». |
| C-03 | cumple | 1440 | 184,375,620,100 | `hola@specbox.build` es el elemento más grande del bloque, va subrayado como enlace `mailto:` y lleva debajo la línea de qué contar, tal como la da el brief. |
| C-04 | cumple | 1440 | 184,670,1072,380 | Debajo del correo, en su propia sección, están los tres canales que pide el brief (GitHub, seguridad y LinkedIn), cada uno con su motivo y su acción. |
| C-05 | cumple | 1440 | 184,210,230,55 | El titular es una sola palabra: «Hablemos.». |
| C-06 | cumple | 1440 | 0,0,1440,64 | Lleva la cabecera común (logo, Inicio/Engine/Actividad/Contacto, EN, Instalar) y el pie común `.sb-footer` con el © y los enlaces del brief. |
| F-01 | cumple | 390 | 0,0,390,1718 | La medición da `scrollWidth` 390/390 y 1440/1440, sin elementos que sobresalgan; en las capturas no hay nada cortado por el borde. |
| F-02 | cumple | 1440 | 184,210,230,55 | La medición no da hallazgos: los titulares son de color liso `--ink-900`, sin `background-clip:text`. |
| F-03 | cumple | 1440 | 184,800,1072,250 | La medición no da hallazgos: las tarjetas llevan un borde de 1 px en los cuatro lados (`border border-line-100`), sin franja lateral. |
| F-04 | cumple | 1440 | 184,160,230,100 | La medición no da hallazgos: «Contacto» y «Otros canales» van en caja normal y sin espaciado de letras (ver Observaciones). |
| F-05 | cumple | 1440 | `.sb-btn` | La medición no da hallazgos: las transiciones listan propiedades concretas (colores en `.sb-btn` y `.transition-colors`, y background-color y color en `body`), ninguna es `all`. |
| F-06 | cumple | 1440 | 1165,15,30,35 | La medición no da hallazgos: los iconos son SVG de Lucide (`data-icon="lucide-SunMoon"`, `lucide-Menu`), no emojis. |
| F-07 | cumple | 1440 | 184,800,1072,250 | La medición no da hallazgos: el texto secundario `#a7a9ae` sobre `#1a1b1e`/`#121315` supera AA con margen. |
| F-08 | cumple | 390 | 45,868,115,52 | La medición no da hallazgos: los botones de canal miden 52 px de alto (`--row-spacious`) y `@media (pointer: coarse)` lleva enlaces y botones de la cabecera a 44 px. |
| F-09 | cumple | 1440 | 104,1192,300,20 | La medición no da hallazgos: la única cifra es «2026» en el pie y no forma parte de ninguna tabla ni serie. |
| F-10 | cumple | 1440 | `.sb-btn` | La medición no da hallazgos: `.sb-btn` tiene `:focus-visible` y `:disabled`, la base tiene un `:focus-visible` global y la línea 111 define `a:active, button:active`. |
| F-11 | cumple | 1440 | `.sb-btn` | La medición no da hallazgos: `@media (prefers-reduced-motion:reduce)` anula transiciones y animaciones, y el único bucle (`motion-safe:animate-pulse`) solo corre con `no-preference`. |
| F-15 | cumple | 1440 | 184,160,1072,890 | Cada nombre, texto, canal y enlace visible está en la lista del brief, y la única cifra («2026») sale de sus datos reales. |
| F-16 | cumple | 1440 | `.sb-btn` | Todo `a[href]` y `button` recibe un contorno de 2 px en `--focus-ring` (`#f2f1ee`), separado 2 px, que se ve claro sobre el fondo oscuro. |
| F-17 | no cumple | 390 | 16,20,10,1600 | A 390 px el logo y el pie empiezan en x=24 (`px-6`), pero todo el `main` empieza en x=16 (`px-4`), así que la columna izquierda queda descuadrada 8 px. |
| F-18 | cumple | 390 | 0,0,390,1718 | No hay texto cortado: el correo cabe entero a 32 px y los párrafos y enlaces del pie pasan de línea. |
| F-19 | no cumple | 390 | 16,165,300,535 | A 390 px el h1 «Hablemos.» (30 px, `text-display-xl`) es más pequeño que el h2 «Para todo lo demás.» y que el correo (32 px, `text-display-section-sm`), así que el titular principal pierde su nivel. |
| F-20 | cumple | 1440 | 0,0,1440,1262 | La paleta es monocroma y no hay estados de color: los enlaces llevan subrayado y el único botón relleno es «Instalar». |

## Observaciones
- Los rótulos en monoespaciada «Contacto» y «Otros canales» (`font-mono text-data-md`) van encima de cada título. No están en mayúsculas, así que la regla no los cuenta, pero repiten el patrón eyebrow y usan la monoespaciada como disfraz de «técnico», dos defaults de defaults.md. Además, «Contacto» repite lo que ya dice la navegación.
- Los tres canales son tarjetas idénticas (título, texto y botón), que es la estructura por defecto de defaults.md. Aquí el contenido es paralelo y lo sostiene.
- A 1440 px, el H1 de 48 px y el H2 de 44 px casi no se distinguen, y el correo también mide 44 px. El problema es más leve que a 390, pero existe.
- En escritorio, las áreas de pulsación de la navegación (unos 20 px de alto), del selector de tema (36 px) y de los enlaces del pie (18 px) quedan por debajo de 40 px. La medición no las señala porque el ajuste a 44 px solo se aplica con `pointer: coarse`.
- En la cabecera, «Contacto» no se marca como página actual: no hay `aria-current` ni estilo activo.
- El botón de menú móvil `#mobile-menu-btn` tiene `aria-label="Menu"` en inglés en una página en español, y le faltan `aria-expanded` y `aria-controls`.
- A 390 px, «Instalar» desaparece (`hidden sm:inline-flex`) y no está dentro del menú móvil.
- El borde superior del pie va de x=80 a x=1360, mientras que el de la cabecera ocupa todo el ancho.

## Tres problemas prioritarios
Solo dos puntos no cumplen, así que la lista tiene dos entradas.
1. **F-19:** a 390 px el h1 queda por debajo del h2 y del correo. Hay que subir `#page-title` en móvil por encima de los 32 px del h2, por ejemplo con `text-display-hero-sm` reducido (zona 16,165,300,535).
2. **F-17:** a 390 px el contenido de `main` empieza en x=16 y el logo y el pie en x=24. Hay que igualar el margen interior de las secciones con el de la cabecera y el pie, `px-6` (zona 16,20,10,1600).