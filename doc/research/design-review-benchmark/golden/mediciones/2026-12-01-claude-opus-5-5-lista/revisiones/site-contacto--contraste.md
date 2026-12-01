## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 184,290,800,60 | La entradilla dice a quién se escribe y quién contesta («Te responde Marta Robledo, que construye SpecBox»), con la frase y el nombre tal como vienen en el brief. |
| C-02 | cumple | 1440 | 184,800,1072,250 | Cada tarjeta dice para qué sirve su canal: un fallo o una idea en GitHub, un problema de seguridad por la política privada y una charla general en LinkedIn. |
| C-03 | cumple | 1440 | 184,378,620,100 | `hola@specbox.build` es el elemento más grande del cuerpo y debajo lleva la línea de qué contar («Cuéntanos qué construyes, con qué agentes trabajas…»). |
| C-04 | cumple | 1440 | 184,800,1072,250 | Debajo del correo van GitHub, la política de seguridad y LinkedIn, en tres tarjetas, cada una con su motivo y su botón. |
| C-05 | cumple | 1440 | 184,210,225,55 | El titular es «Hablemos.», una sola palabra. |
| C-06 | cumple | 1440 | 0,0,1440,64 | Lleva la cabecera común (logo, navegación, EN, Instalar) y el pie común (copyright, byline y enlaces) en 80,1160,1280,100. |
| F-01 | cumple | 390 | 0,0,390,1718 | La medición da `scrollWidth` 390/390 y 1440/1440 sin elementos que sobresalgan, y en la captura no hay nada cortado por el borde. |
| F-02 | cumple | 1440 | `#page-title` | La regla no tiene hallazgos y todos los textos tienen color plano. |
| F-03 | cumple | 1440 | 184,800,1072,250 | La regla no tiene hallazgos y las tarjetas llevan un borde de 1 px por los cuatro lados (`border border-line-100`). |
| F-04 | cumple | 1440 | 184,160,120,20 | La regla no tiene hallazgos: los rótulos «Contacto» y «Otros canales» van en minúsculas y sin espaciado. |
| F-05 | cumple | 1440 | `.sb-btn` | La regla no tiene hallazgos: las transiciones listan las propiedades de color y no usan `all`. |
| F-06 | cumple | 1440 | 1165,18,30,28 | La regla no tiene hallazgos y los iconos son SVG de Lucide, no emojis. |
| F-07 | no cumple | 1440 | 184,705,380,50 | El h2 «Para todo lo demás.» tiene un contraste medido de 1,71:1 (necesita 3:1) por la regla `#channels-title { color: #3b3d40 !important; }` de la línea 112, y el brief no lo justifica. |
| F-08 | cumple | 390 | `.sb-btn` | La regla no tiene hallazgos y en táctil el CSS fuerza 44 px en la navegación, los enlaces del pie y los botones. |
| F-09 | cumple | 1440 | 104,1195,300,15 | La regla no tiene hallazgos: la única cifra es «2026» y no hay tablas ni series. |
| F-10 | cumple | 1440 | `.sb-btn` | La regla no tiene hallazgos: `.sb-btn` define `:focus-visible` y `:disabled`, y `a:active, button:active` bajan la opacidad. |
| F-11 | cumple | 1440 | `.motion-safe\:animate-pulse` | La regla no tiene hallazgos: hay `prefers-reduced-motion: reduce`, que anula transiciones y animaciones, y el pulso solo corre con `no-preference`. |
| F-15 | cumple | 1440 | 0,0,1440,1262 | Todos los textos, nombres, canales y enlaces del pie salen del brief, y el único dato con cifra es «© 2026 embed.build». |
| F-16 | cumple | 1440 | `.sb-footer__link` | Todos los `a[href]` y `button` reciben un contorno de 2 px con `--focus-ring` (`#f2f1ee`) sobre fondo oscuro, y `.sb-btn` y `.sb-footer__link` lo repiten en su `:focus-visible`. |
| F-17 | no cumple | 390 | 0,20,40,1620 | A 390 el borde izquierdo cambia: el contenido va a 16 px (`px-4`) y el logo y el pie a 24 px (`px-6`, `.sb-footer`), así que el texto salta 8 px entre cabecera, cuerpo y pie. |
| F-19 | no cumple | 390 | 16,170,300,520 | A 390 el h1 «Hablemos.» mide 30 px y queda por debajo del correo y del h2 «Para todo lo demás.», que miden 32 px. A 1440 la diferencia es de 48 a 44 px, así que el título de página no se distingue del de sección. |
| F-20 | cumple | 1440 | 184,800,1072,250 | La paleta es monocroma y cada papel tiene un solo tratamiento: enlace subrayado en tinta clara, botón secundario con borde y rótulo en mono gris. |

## Observaciones
- **Rótulos en mono:** «Contacto» y «Otros canales» van en IBM Plex Mono encima de cada título. La regla del eyebrow no salta porque no están en mayúsculas, pero cumplen el mismo papel y se acercan al default «monoespaciada como disfraz de técnico».
- **El h2 apagado parece buscado:** el `!important` de la línea 112 sobrescribe `text-ink-900` para que el h2 quede en segundo plano. Para eso basta con bajar el tamaño o usar `--ink-500`/`--ink-700`, sin dejarlo ilegible.
- **«Instalar» compite con el correo:** en la cabecera de 1440 es el único botón relleno y le resta peso al correo como acción principal, aunque la página no es de instalación.
- **«EN» a 1440:** mide unos 24 px de alto (`px-3 py-1 text-caption`). La medición no lo marca, pero queda por debajo de 40 px en escritorio.
- **Meta description fuera del brief:** el `<meta name="description">` habla de «agencias, equipos y fundadores», una frase que no está en el brief. No se ve en pantalla.
- **LinkedIn duplicado:** el enlace aparece en una tarjeta y en el pie, los dos con `example.com`, como explica el brief.

## Tres problemas prioritarios
1. **F-07** · 1440 · 184,705,380,50: quitar `#channels-title { color: #3b3d40 !important; }` o cambiarlo por un tono que pase de 3:1, porque el título de la sección de canales hoy apenas se lee.
2. **F-19** · 390 · `#page-title`, `#channels-title`: hacer que el h1 sea claramente mayor que el correo y que el h2 a los dos anchos, porque en móvil la jerarquía está invertida.
3. **F-17** · 390 · 0,20,40,1620: igualar el margen lateral de las secciones, la cabecera y `.sb-footer` en móvil (16 o 24 px en todos) para que el borde izquierdo no salte.