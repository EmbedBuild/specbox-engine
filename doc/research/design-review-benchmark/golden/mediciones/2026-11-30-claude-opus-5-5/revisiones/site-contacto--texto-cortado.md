# Revisión: Contacto (specbox.build, Persuade)

**Mediciones confirmadas.** No hay scroll horizontal: `scrollWidth` es 390 a 390 px y 1440 a 1440 px, y la captura lo confirma. El JSON no trae ningún hallazgo, pero **se le escapa un defecto que se ve en la captura de 1440**: el titular «Hablemos.» sale cortado por la mitad. La causa está en `pantalla.html:112`: `#page-title { max-height: 30px !important; overflow: hidden !important; }`. A ≥768 px el h1 usa `md:text-display-hero-sm` (48/52 px) y la regla lo recorta a 30 px. A 390 px el h1 mide 30/36 px y el corte cae bajo la línea base, así que no se nota.

**Contraste medido a mano:**
- `ink-700 #a7a9ae` sobre `#121315` da unos 7,9:1, y sobre las tarjetas `#1a1b1e`, unos 7,3:1.
- La firma `ink-500 #8e9197` da unos 5,9:1.
- Todo cumple AA.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy es del producto: «tienes que demostrar qué se construyó» y «Cuéntanos qué construyes, con qué agentes…» (l.113). Marta Robledo es un nombre ficticio, que el brief permite, y contesta a «¿quién me va a contestar?». La única cifra, «© 2026 embed.build — …», sale del brief. Contra: el enlace de LinkedIn apunta a `https://example.com/perfil-de-linkedin`, tanto en la tarjeta como en el pie (l.113). La tarjeta tampoco dice de quién es el perfil. La meta description añade «agencias, equipos y fundadores», que no sale del brief (l.2). «Hablemos.» es un titular genérico y «by embed.build» repite el copyright. |
| 2 | Jerarquía | 3 | El correo es la acción principal y la línea de qué contar va justo debajo, como pide el brief. Pero a 1440 el h1 sale cortado. Además, el h2 «Para todo lo demás.» (44 px) mide lo mismo que el correo (44 px) y casi lo mismo que el h1 (48 px), así que la sección secundaria compite con la principal. Aunque los canales están explicados en las tarjetas, el bloque de «fallo» se titula «Contribuir al engine». En la captura de 1440, la columna de contenido (x≈184) no se alinea con la cabecera ni con el pie (x≈104). |
| 3 | Tells | 3 | Hay dos. (a) Una etiqueta en monoespaciada encima de cada título, «Contacto» y «Otros canales» (`font-mono`, l.113): es monoespaciada como disfraz de «técnico» y repite la nav. (b) Tres tarjetas idénticas (título, texto y botón) como estructura de la sección (l.113, `md:grid-cols-3`). La raya del copyright viene del brief, así que no cuenta. |
| 4 | Tipografía | 2 | IBM Plex Sans y Plex Mono, una elección coherente con el producto. Pero el titular sale cortado a 1440 (l.112). La escala es plana: 48 / 44 / 44 px para h1, correo y h2. La entradilla, de 20 px con `max-w-[40em]`, llega a unos 80 caracteres por línea. No hay mayúsculas innecesarias, y `tabular-nums` no aplica. |
| 5 | Color | 4 | Paleta monocroma comprometida, con neutros fríos entonados (`#121315` / `#1a1b1e` / `#f2f1ee`) y AA en todo el texto medido. Falta algo que se haga propio en una superficie Persuade, pero no hay incoherencias. |
| 6 | Estados y acabado | 2 | Bien: `focus-visible` es global (l.106, capa base), `:active` está en l.111, `disabled` y `hover` están en `.sb-btn`, y en táctil la pulsación es de 44 px (l.107-110). Mal, por tres cosas. Falta el aviso de privacidad, que pide el brief: el CSS referencia `#privacy-dismiss` (l.109) pero el elemento no existe. La acción de LinkedIn no lleva a ningún sitio real. En escritorio hay áreas de pulsación por debajo de 40 px: EN mide unos 26 px, el selector de tema unos 36 y los enlaces de la nav y del pie, 18-20 px. Además, el botón de menú no tiene `aria-expanded`, su `aria-label` dice «Menu», y «Contacto» no se marca como página actual en la nav. |
| 7 | Responsive | 4 | Sin scroll horizontal a 390 px (medido). Las tarjetas se apilan, el correo cabe a 32 px y los enlaces del pie se reparten en filas. Contra: «Instalar» desaparece por debajo de 640 px (`hidden sm:inline-flex`) y no aparece en el menú móvil. |
| 8 | Movimiento | 4 | No hay `transition: all` ni animación de carga, y `prefers-reduced-motion` se respeta (l.106). El botón usa 120 ms con `cubic-bezier(.2,0,0,1)`, una salida suave. Contra: los enlaces de la nav usan `transition-colors` con la curva por defecto `cubic-bezier(.4,0,.2,1)` (ease-in-out), y se transicionan colores, no `transform` ni `opacity`. |

**Total: 25/40 · Veredicto: Block.** El titular sale roto a 1440 y falta el aviso de privacidad que pide el brief.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:112`, h1 «Hablemos.» (captura 1440, y≈210-235) | `max-height: 30px; overflow: hidden` recorta un titular de 48/52 px: se ve medio texto. | Borrar la regla. |
| Alta | Página entera; `pantalla.html:109` | El brief pide el aviso de privacidad y no aparece ni en el HTML ni en las capturas; solo queda el selector huérfano `#privacy-dismiss`. | Incluir el aviso en el HTML servido, con su botón para cerrarlo y enlace a `/privacy`. |
| Media | `pantalla.html:113`, tarjeta LinkedIn y enlace del pie | `href="https://example.com/perfil-de-linkedin"`: el enlace no lleva a ningún sitio y no dice de quién es el perfil. | Poner la URL real o mostrar `[DATO REAL: URL del perfil de LinkedIn]`, y cambiar «Conectar» por «Ver perfil en LinkedIn». |
| Media | `pantalla.html:113`, h2 `#channels-title` | El h2 (44 px) iguala al correo y casi al h1, así que la sección secundaria compite con la acción principal. | Bajar el h2 a `text-display-lg` o `text-display-xl` (24-30 px). |
| Media | `pantalla.html:113`, cabecera (EN, selector de tema, nav) y pie | En escritorio las áreas de pulsación miden entre 18 y 36 px, menos de los 40 que pide la rúbrica. | Añadir `min-height: 40px` y `display: inline-flex` a esos enlaces y botones también con puntero fino. |
| Baja | `pantalla.html:113`, etiquetas «Contacto» y «Otros canales» | Monoespaciada como disfraz de «técnico», encima de cada título. «Contacto» repite la nav. | Quitar las dos etiquetas o dejarlas en Plex Sans; la mono queda para el correo o los datos. |
| Baja | `pantalla.html:113`, nav y `#mobile-menu-btn` | «Contacto» no se marca como página actual. El botón de menú no tiene `aria-expanded` ni `aria-controls`, y su etiqueta dice «Menu». | Añadir `aria-current="page"` con su estilo, `aria-expanded` y `aria-controls="mobile-menu"`, y poner `aria-label="Menú"`. |
| Baja | `pantalla.html:2`, meta description y `og:description` | «agencias, equipos y fundadores» no sale del brief. | Reescribirla con la copy de la página: «Escribe a hola@specbox.build si construyes con agentes de código…». |

## Tres problemas prioritarios

1. **El titular cortado** (`pantalla.html:112`): borrar `#page-title { max-height: 30px; overflow: hidden }`, que parte «Hablemos.» por la mitad a 1440.
2. **El aviso de privacidad que falta** (página entera, selector huérfano en `pantalla.html:109`): incluirlo en el HTML servido con su botón para cerrarlo, porque el brief lo exige.
3. **El enlace de LinkedIn de relleno** (`pantalla.html:113`, tarjeta y pie): sustituir `example.com/perfil-de-linkedin` por la URL real o por `[DATO REAL: URL del perfil de LinkedIn]`, y renombrar el botón como «Ver perfil en LinkedIn».