## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 184,265,800,60 | El párrafo de entrada dice a quién se escribe (a SpecBox) y quién contesta («Te responde Marta Robledo, que construye SpecBox»), con el nombre que da el brief. |
| C-02 | cumple | 1440 | 184,780,1072,247 | Cada tarjeta dice para qué es su canal: fallo o idea → issue, problema de seguridad → política, y hablar de desarrollo con agentes → LinkedIn. |
| C-03 | cumple | 1440 | 184,355,620,100 | `hola@specbox.build` es el elemento más grande del primer bloque y lleva debajo la línea «Cuéntanos qué construyes, con qué agentes trabajas y qué necesitas poder demostrar». |
| C-04 | cumple | 1440 | 184,640,1072,390 | Debajo del correo, en «Para todo lo demás.», van los tres canales del brief (GitHub, seguridad y LinkedIn), cada uno con su motivo y su botón. |
| C-05 | cumple | 390 | 16,170,150,35 | El titular es una sola palabra, «Hablemos.». |
| C-06 | cumple | 1440 | 0,0,1440,65 | Lleva la cabecera común (logo, Inicio/Engine/Actividad/Contacto, EN, Instalar) y el pie común `.sb-footer` con el copyright y los enlaces del brief. |
| F-01 | cumple | 390 | 0,0,390,1712 | La medición da `scrollWidth` 390 = 390 y 1440 = 1440 sin elementos que sobresalgan, y la captura no tiene scroll horizontal. |
| F-02 | cumple | 1440 | 184,200,1072,530 | La medición no encuentra hallazgos y todos los textos son de color plano (`--ink-900`/`--ink-700`). |
| F-03 | cumple | 1440 | 184,780,1072,247 | La medición no encuentra hallazgos: las tarjetas llevan un borde de 1 px en los cuatro lados (`border border-line-100`). |
| F-04 | cumple | 1440 | 184,160,120,20 | La medición no encuentra hallazgos: «Contacto» y «Otros canales» van en minúscula y sin espaciado de mayúsculas. |
| F-05 | cumple | 1440 | `.sb-btn` | La medición no encuentra hallazgos: las transiciones nombran sus propiedades (colores, `background-color`), nunca `all`. |
| F-06 | cumple | 1440 | 1165,18,30,30 | La medición no encuentra hallazgos: los iconos (tema, menú) son SVG de Lucide. |
| F-07 | cumple | 1440 | 184,840,1072,100 | La medición no encuentra hallazgos: el secundario `#a7a9ae` sobre `#121315`/`#1a1b1e` supera AA. |
| F-08 | cumple | 1440 | `.sb-btn` | La medición no encuentra hallazgos: los botones de canal miden 52 px de alto (`--row-spacious`); ver la observación sobre los enlaces de la cabecera. |
| F-09 | cumple | 1440 | 104,1170,300,20 | La medición no encuentra hallazgos: la única cifra es «2026», en el pie, y no hay tablas ni series. |
| F-10 | cumple | 1440 | `.sb-btn` | La medición no encuentra hallazgos: `.sb-btn` define `:focus-visible` y `:disabled`, y `a:active, button:active` baja la opacidad (línea 111). |
| F-11 | cumple | 390 | `.sb-btn` | La medición no encuentra hallazgos: `@media (prefers-reduced-motion:reduce)` anula las transiciones y las animaciones, y el `pulse` va solo en `motion-safe`. |
| F-15 | cumple | 1440 | 0,0,1440,1240 | Todos los textos, el nombre (Marta Robledo), los canales y la cifra del pie salen del brief, y los iconos de tema y menú forman parte de la cabecera común. |
| F-16 | cumple | 1440 | `.sb-footer__link` | Hay un `:focus-visible` con un contorno de 2 px de `--focus-ring` (blanco roto sobre oscuro) para los enlaces y los botones, y `.sb-btn` y `.sb-footer__link` lo restauran tras su `outline:none`. |
| F-17 | cumple | 1440 | 184,946,1072,52 | Los tres botones de las tarjetas caen en la misma línea (y≈946) y los bloques de texto comparten el eje izquierdo x=184. |
| F-18 | no cumple | 1440 | `#page-title` | El titular «Hablemos.» se ve cortado por la mitad, porque `#page-title { max-height: 30px; overflow: hidden }` (línea 112) recorta una línea de 52 px. |
| F-19 | no cumple | 390 | `#page-title` | A 390 el h1 «Hablemos.» (30 px) es más pequeño que el h2 «Para todo lo demás.» (32 px) y que el correo (32 px), y a 1440 los separan solo 4 px (48 frente a 44), así que el titular no se distingue como el primer nivel. |
| F-20 | cumple | 1440 | 0,0,1440,1240 | La paleta es neutra y no tiene colores de estado; los enlaces y los botones usan siempre el mismo tono de tinta. |

## Observaciones
- La causa de F-18 es una regla añadida a mano al final del `<style>` (línea 112, `#page-title { max-height: 30px !important; overflow: hidden !important; }`). A 390 no se nota porque «Hablemos.» no tiene descendentes, pero la caja de 36 px también se recorta.
- A 1440, los enlaces de la cabecera (Inicio, Engine, Actividad, Contacto) y los del pie miden unos 18-20 px de alto y no tienen relleno. «EN» mide unos 22 px. Todos quedan por debajo de los 40 px de escritorio. La regla `pointer: coarse` solo los agranda en táctil. La medición no lo marca, así que no cuenta para F-08.
- En la cabecera, «Contacto» no se marca como página actual: no tiene `aria-current` ni un estilo distinto.
- «Contacto» y «Otros canales» son rótulos en monoespaciada encima de cada título (`data-page-eyebrow`). No van en mayúsculas, así que la regla no salta. Aun así, se acercan al default «monoespaciada como disfraz de técnico».
- La columna principal (`max-w-6xl`, x=184) no se alinea con la cabecera ni con el pie (`max-w-7xl`, x=104). Además, el separador del pie no ocupa todo el ancho, al contrario que el de las secciones.
- La `meta description` habla de «agencias, equipos y fundadores», un público que no aparece en el brief. No se ve en la pantalla.

## Tres problemas prioritarios
Solo hay dos puntos que no cumplen, así que no hay un tercero.
1. **F-18** (1440, `#page-title`): hay que quitar el `max-height: 30px` con `overflow: hidden` de la línea 112 para que el titular se lea entero.
2. **F-19** (390, `#page-title`): el h1 tiene que quedar claramente por encima del h2 y del correo, que hoy lo igualan o lo superan (30 frente a 32 px a 390).