## Revisión: Actividad (specbox.build)

El brief dice «modo Inform», que no aparece en `surfaces.md`. La he tratado como **Read**: el visitante viene a entender y a comprobar cifras, y el marco puede llevar el mundo visual, pero no las cifras.

Las mediciones dan 0 hallazgos y ningún desbordamiento (`scrollWidth` 390/390 y 1440/1440). Lo confirmo en las capturas. Aun así, el JSON no ha detectado una cifra que no sale del brief: `numeros` incluye `19204`.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy, las secciones y el método salen del brief, y las cuentas cuadran (3400+76+94+799 = 4369; 3400/4369 = 78 %; 916/1408 = 65,1 %). Pero la cifra de criterios de aceptación es **19.204** y el brief dice **16.886** (`pantalla.html:114`, `data-kpi="acceptance_criteria_count"`; fila de cifras en las dos capturas). En una página cuyo argumento es «fíate de nuestras cifras», un dato que no sale de la fuente es el peor error posible. Además, el botón «Cambiar tema» de la cabecera (`:114`, `data-theme-toggle`) es una función que el brief no lista: su cabecera es SpecBox, Inicio, Engine, Actividad, Contacto, EN e Instalar. |
| 2 | Jerarquía | 4 | Las tres preguntas se contestan en orden: 4369 con el 78 % hecho y el mosaico, el ritmo semanal y la foto con su método. La fecha aparece en el hero, bajo el mosaico y bajo el gráfico. Hay un fallo: la pregunta «¿aguanta la velocidad cuando pasa por revisión?» se contesta con el 65,1 %, que queda en la tercera sección. Y a 390 px el mosaico ocupa unos 1.850 px antes de llegar al ritmo (captura 390, y≈395–1000 a escala). |
| 3 | Tells | 3 | Hay dos sin justificar. (a) Encima de cada título hay una etiqueta en monoespaciada: «SpecBox se construye con SpecBox», «Métrica norte», «Método» (`:114`, `font-mono text-data-md`). Los textos vienen del brief, pero ponerlos en mono como disfraz técnico no viene de ningún sitio. (b) La plantilla de métrica héroe (número grande y etiqueta pequeña) se usa dos veces: en la fila 57/35/953/… y en 1408/1312/916. Los puntos medios de «UTC· Datos…» son texto del brief y no los cuento. La flecha de «Cómo medimos cada cifra» es un icono Lucide de salto dentro de la página y tampoco la cuento. |
| 4 | Tipografía | 4 | IBM Plex Sans con Plex Mono, escala clara y `tabular-nums` en cifras y gráfico (`:106`). No hay mayúsculas forzadas. Fallos: la mono se aplica a etiquetas que no son datos, y las notas al pie se ven muy pequeñas a 1440 (text-data-sm, 12 px; zona «Foto del… archivados no salen»). |
| 5 | Color | 4 | Neutros entonados (#121315, #f2f1ee) y un color por estado: ámbar = en revisión, azul = en curso, contorno = en cola (`:106`, tokens `--status-*`). Contraste AA en cuerpo y secundario (ink-500 #8e9197 sobre #121315 ≈ 6:1). El problema: las 799 casillas «En cola» tienen solo un contorno line-200 (#3a3b40) sobre casi negro, por debajo de 3:1 para un elemento gráfico, y en la captura 1440 apenas se distinguen. |
| 6 | Estados y acabado | 3 | Hay estado vacío en su sitio para el ritmo («Sin datos de ritmo todavía.», `:114`, `data-pace-empty`), `focus-visible` global (`:106`) y `hover`/`disabled` en botones. Fallan las áreas de pulsación: el botón de tema mide unos 36 px (icono de 20 px más `p-2`) y «EN» unos 26 px (`px-3 py-1 text-caption`, `:114`). Las dos están por debajo de 44 px en táctil y de 40 px en escritorio. Los enlaces del pie a 390 también son bajos. |
| 7 | Responsive | 4 | Sin scroll horizontal (medido). Las cifras pasan a dos columnas y el pie y los CTA se apilan bien. Fallos: el mosaico se alarga muchísimo a 390 y las etiquetas MM-DD del gráfico quedan muy juntas (captura 390, zona del ritmo). |
| 8 | Movimiento | 4 | No hay `transition: all`. Las transiciones duran 150 ms y solo afectan al color (`:106`), sin animación al cargar, y `prefers-reduced-motion` anula transiciones y animaciones (`:106`). Fallos: anima color y no solo `transform`/`opacity`, y la curva es `cubic-bezier(.4,0,.2,1)`, que es ease-in-out y no ease-out. |

**Total: 28/40 · Veredicto: Block.** Una cifra central (19.204) no coincide con el brief en una página cuyo argumento es la fiabilidad de los datos.

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:114`, `data-kpi="acceptance_criteria_count"`; fila de cifras en las dos capturas | Muestra 19.204 criterios de aceptación y el brief da 16.886. | Poner 16.886, el valor del brief. Si la fuente viva ha cambiado, mostrar `[DATO REAL: criterios de aceptación]` y avisar. |
| Media | `:114`, `button[data-theme-toggle]` en la cabecera | El botón «Cambiar tema» no está en el brief: es una función sin fuente. | Quitarlo de esta versión o pedir que se añada al brief. |
| Media | `:114`, «EN» (`py-1`) y botón de tema (`p-2`) | Áreas de pulsación de unos 26 y 36 px, por debajo de 44 px en táctil y de 40 px en escritorio. | Dar a los dos `min-height`/`min-width` de 44 px, con padding o con un área ampliada. |
| Media | Mosaico, casillas «En cola» (borde `--line-200` #3a3b40) | 799 casillas casi invisibles sobre #121315; el contraste no llega a 3:1. | Subir el contorno a `--line-300` (#6f7278) o darles un relleno tenue que pase de 3:1. |
| Media | Mosaico a 390 px (captura 390, y≈395–1000) | Unos 1.850 px de casillas antes de llegar al ritmo y a la métrica norte. | Reducir el tamaño de casilla o el hueco a 390 px para que el mosaico quede en una pantalla o pantalla y media. |
| Baja | `:114`, etiquetas `font-mono text-data-md` encima de cada h2 | Mono usada como disfraz técnico en etiquetas que no son datos. | Pasar esas etiquetas a Plex Sans y dejar la mono para fechas, cifras y el comando `ext install`. |
| Baja | `:106`, transiciones con `cubic-bezier(.4,0,.2,1)` | Curva ease-in-out en respuestas al usuario. | Cambiarla por una ease-out (por ejemplo `cubic-bezier(.2,0,0,1)`, que ya existe como `--ease-standard`). |
| Baja | Gráfico de ritmo a 390 px | Las etiquetas MM-DD quedan juntas y apenas legibles. | Reducir el `gap` o girar o abreviar las etiquetas solo por debajo de `sm`. |

No lo penalizo, pero lo dejo anotado: el brief dice «seis métricas que casi nadie publica» y luego enumera cinco pendientes, además de las tres ya publicadas. La pantalla lo reproduce tal cual. Esa incoherencia hay que resolverla en el brief, no en el diseño.

## Tres problemas prioritarios

1. **La cifra de criterios** (`pantalla.html:114`, `acceptance_criteria_count`): cambiar 19.204 por el 16.886 del brief. Es lo único que bloquea la pantalla, y en una página sobre fiabilidad un número sin fuente le quita valor a todo lo demás.
2. **Las casillas «En cola» del mosaico** (borde `--line-200`): subirles el contraste por encima de 3:1 para que se vean 799 casillas en cola y no un hueco vacío.
3. **Los controles de la cabecera** (`:114`, «EN» y el botón de tema): quitar el botón de tema, que no está en el brief, y llevar «EN» a un área de pulsación de 44 px.