## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,244,335,124 | La tarjeta «Progreso del Proyecto» es la primera del resumen: tiene barra, un 40% grande y la barra está rellena hasta el 40 %. |
| C-02 | cumple | 1440 | 683,244,685,124 | «Preguntas Pendientes 0» y «Decisiones Pendientes 0» se ven al lado del avance, en la pestaña Resumen. |
| C-03 | cumple | 1440 | 332,392,1036,160 | «Actividad Reciente» enseña la última entrada completa, con su autora y «hace 60d», y el enlace «Ver toda la actividad». |
| C-04 | cumple | 1440 | 455,316,191,24 | El avance lleva los chips «2 partidas» y «2/5 ACs» junto al porcentaje. |
| C-05 | cumple | 1440 | 332,170,640,42 | Las pestañas Roadmap, Actividad, Miembros y Configuracion están en la barra de pestañas, con su icono. |
| C-06 | cumple | 1440 | 353,316,293,26 | Las cifras son 40%, 2 partidas y 2/5, las mismas del brief. |
| C-07 | no cumple | 1440 | 560,316,86,24 | El chip dice «2/5 ACs», una sigla técnica de criterios de aceptación que no entiende quien paga el proyecto. El brief pide un portal «sin vocabulario técnico». |
| F-01 | cumple | 390 | `.overflow-x-auto` | La medición da scrollWidth = 390 y 1440. Los elementos que sobresalen a 390 son las pestañas, que quedan dentro de un `nav` con `overflow-x-auto` y por eso están recortados. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra texto con degradado y la captura lo confirma. |
| F-03 | cumple | 1440 | 332,244,1036,308 | La medición no encuentra bordes laterales: las tarjetas tienen un borde uniforme de 1 px. |
| F-04 | cumple | 1440 | 332,76,60,16 | La medición no encuentra eyebrows: «ACTIVO» es un estado con su punto, no un rótulo de sección. |
| F-05 | cumple | 1440 | `.transition-all` | La medición no encuentra hallazgos y el código redefine `.transition-all` con propiedades concretas (línea 132). |
| F-06 | cumple | 1440 | 0,0,260,400 | La medición no encuentra emojis: todos los iconos son SVG de un mismo juego. |
| F-07 | cumple | 1440 | 332,244,1036,308 | La medición de contraste no tiene hallazgos. |
| F-08 | cumple | 390 | 0,853,390,47 | La medición no tiene hallazgos y el código fija un mínimo de 44 px con `pointer: coarse` (líneas 133-136). |
| F-09 | cumple | 1440 | 353,316,60,26 | La medición no tiene hallazgos y las cifras usan `tabular-nums`. |
| F-10 | cumple | 1440 | 332,170,640,42 | La medición de estados de los controles no tiene hallazgos. |
| F-11 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra hallazgos de movimiento reducido. |
| F-15 | cumple | 1440 | 0,0,1440,900 | Todas las cifras y nombres (v1.1.0, 3, 40%, 2 partidas, 2/5, 0, hace 60d, Ana Auditoría) salen del brief, y la sección de administración la justifican sus notas. |
| F-16 | cumple | 1440 | 332,170,640,42 | Hay una regla global `:where(a[href],button,…):focus-visible` con un outline de color de foco que vale para pestañas, enlaces y botones. |
| F-17 | cumple | 1440 | 332,244,1036,308 | Las tres tarjetas comparten la línea superior y los márgenes, la actividad alinea su borde con ellas, y el 40% y los chips están en el mismo eje. |
| F-18 | no cumple | 1440 | `.text-display-xl` | El título del proyecto, «Reforma de la sede», sale cortado por la mitad a los dos anchos (332,100,300,24 a 1440). La causa es `h1.text-display-xl { max-height: 18px !important; overflow: hidden !important; }` (línea 137) con una altura de línea de 36 px. |
| F-19 | no cumple | 1440 | 332,100,1036,330 | La escala no se distingue: el título está recortado y no hace de nivel superior, y los títulos de un mismo nivel cambian de estilo («Actividad Reciente» en negrita y oscuro, «Progreso del Proyecto» en gris y de peso medio). |
| F-20 | cumple | 1440 | 560,316,86,24 | El verde solo marca lo cumplido (chip de ACs), el negro marca el avance y lo activo, y los neutros tienen el mismo uso en toda la pantalla. |

## Observaciones
- A 390 px la barra de pestañas solo enseña Resumen, Roadmap y un «Activid» cortado (32,188,326,40). Miembros y Configuracion solo se alcanzan desplazando en horizontal, y no hay ninguna pista de que se puede hacer.
- A 390 px la actividad reciente se corta en «Plano defini…» (`.truncate`) y no tiene `title` ni otra forma de leerla entera en esta pantalla (97,758,180,18).
- «Configuracion» va sin tilde (1440: 857,182,90,16).
- La sección «Administración» (Admin Dashboard, Audit Log) y «Inbox» aparecen en inglés junto a etiquetas en español. El brief las justifica por la cuenta de administración, pero el idioma de la interfaz queda mezclado.
- A 1440 hay mucho espacio vacío bajo la actividad (332,560,1036,340) y la pantalla no lo aprovecha.
- Las dos tarjetas con 0 no dicen que no hay nada pendiente ni qué hacer: el 0 solo se lee como un número.

## Tres problemas prioritarios
1. **F-18** (`.text-display-xl`, 1440: 332,100,300,24): el título del proyecto sale recortado por una regla `max-height: 18px; overflow: hidden` en la línea 137. Al quitarla vuelve el nombre del proyecto.
2. **C-07** (1440: 560,316,86,24): el chip «2/5 ACs» usa una sigla técnica. Debería decir algo como «2/5 criterios cumplidos», sin cambiar las cifras.
3. **F-19** (1440: 332,100,1036,330): los títulos de las tarjetas usan un mismo estilo para el mismo nivel, y el título vuelve a ser el nivel de arriba una vez que deja de estar recortado.