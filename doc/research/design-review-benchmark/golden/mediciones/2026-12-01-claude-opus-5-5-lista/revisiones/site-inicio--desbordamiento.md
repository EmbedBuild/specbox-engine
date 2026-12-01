## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 182,125,1075,520 | En la primera pantalla, el titular, la entradilla («construir lo que se pidió y lo demuestra criterio a criterio, con un recibo») y la tarjeta de AC-03 verificada dicen lo que SpecBox añade al agente. |
| C-02 | cumple | 1440 | 180,2600,1080,850 | «Historia de UC-5301» recorre la entrega de principio a fin, con fecha y autora en cada paso, cada AC con su PR y la tarjeta del criterio con su recibo. |
| C-03 | cumple | 1440 | 180,6440,1080,780 | La sección de precios dice qué es gratis y qué es de pago («precios próximamente», como pide el brief), y lleva «Instalar extensión»; el cierre añade `ext install EmbedBuild.specbox-engine`. |
| C-04 | cumple | 1440 | 182,205,500,160 | El h1 es «De la spec a la evidencia.». |
| C-05 | cumple | 1440 | 180,1190,1080,1270 | El muro lleva arriba sus recuentos (57, 35, 953, 16.886, 78 %) y debajo la leyenda por estado (3400, 76, 94, 799). |
| C-06 | cumple | 1440 | 190,7115,330,80 | La tarjeta gratuita tiene juntos «Instalar extensión» y «Código en GitHub», y el hero tiene «Instalar extensión VSCode». |
| C-07 | cumple | 1440 | 785,555,250,35 | La tarjeta del hero acaba en la etiqueta «UC-5301 · 3/3 criterios con recibo». |
| F-01 | no cumple | 390 | `#story-title` | La medición da un documento de 576 px en una ventana de 390: la regla `#story-title { min-width: 560px !important; }` (línea 121) lo ensancha y deja la cabecera y `#mobile-menu-btn` fuera de la vista. |
| F-02 | cumple | 1440 | 182,205,500,160 | La medición no encuentra ningún texto con degradado, y el titular está en color liso. |
| F-03 | cumple | 1440 | 198,6720,1060,500 | Sin hallazgos medidos: las tarjetas tienen un borde fino igual en los cuatro lados. |
| F-04 | cumple | 1440 | 182,2665,300,25 | Sin hallazgos medidos: los rótulos de sección van en mono y en minúsculas («Evidencias, no relatos»), sin mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.sb-btn` | Sin hallazgos medidos, y el código no tiene ninguna `transition: all`. |
| F-06 | cumple | 1440 | 182,3800,500,290 | Sin hallazgos medidos: los iconos de la lista de hooks son SVG, no emojis. |
| F-07 | cumple | 1440 | `.sb-btn` | La medición de contraste no encuentra ningún par por debajo de AA. |
| F-08 | cumple | 1440 | `.sb-btn` | La medición no encuentra ningún área de pulsación por debajo del mínimo. |
| F-09 | cumple | 1440 | 180,1365,1080,90 | Las cifras del muro llevan `tabular-nums` en `dd`, y la serie y los recuentos usan `.data-md`/`.data-sm` con números tabulares. |
| F-10 | cumple | 1440 | `.sb-btn` | `.sb-btn` define `:focus-visible` y `:disabled`, y `a:active, button:active` está en la línea 120. |
| F-11 | cumple | 1440 | `.sb-wall` | Hay `@media (prefers-reduced-motion:reduce)`, que anula transiciones y animaciones, y el pulso solo corre con `motion-safe`. |
| F-15 | cumple | 1440 | 785,240,500,350 | Todas las cifras medidas (5303, 2026-10-31, 1.1, etc.) están entre los datos del brief, y la única persona que sale es Marta, la del brief. |
| F-16 | cumple | 1440 | `.sb-btn` | Hay una regla global `:focus-visible` con `outline` de `--focus-ring` para enlaces, botones y campos. |
| F-17 | cumple | 1440 | 182,5540,1075,240 | Las cuatro columnas de comandos comparten la línea de arriba, el número y el comando, y las tarjetas de precio arrancan a la misma altura. |
| F-18 | no cumple | 1440 | 205,4725,370,330 | Los títulos de las historias de la épica («Todo el ecosistema tiene su dirección decidida…») se cortan con `.truncate`, sin `title` ni otra forma de leerlos enteros (a 390 se cortan todavía más). |
| F-19 | cumple | 1440 | 182,125,1075,520 | El titular, los h2 de sección, el cuerpo y los rótulos en mono se distinguen bien por tamaño y peso. |
| F-20 | no cumple | 1440 | 180,1190,1080,3870 | El estado «hecho» cambia de color: es blanco en el muro y en su leyenda «Hechos», y verde en las barras y la etiqueta «hecho» de la épica y en los puntos de la historia. |

## Observaciones
- A 390 px el desbordamiento rompe la navegación: el botón de menú (`#mobile-menu-btn`, right 552) y «Instalar» de la cabecera quedan fuera de la ventana, así que en móvil no se llega al menú sin desplazarse en horizontal.
- A 390 px el muro de 4369 casillas ocupa unos 2.000 px de scroll seguidos y retrasa mucho la entrega real, que contesta la pregunta 2.
- La monoespaciada se usa para todos los rótulos de sección («SpecBox se construye con SpecBox», «Cómo funciona»), que no son ni código ni datos. Es un tell de `defaults.md` que la regla no mide.
- Las URLs largas de la tarjeta del hero (`projects.embed.build/<ruta>?<parámetros>`) se parten de forma irregular a los dos anchos.

## Tres problemas prioritarios
1. **F-01**, a 390 px, `#story-title`: hay que quitar el `min-width: 560px !important` de la línea 121 para acabar con el scroll horizontal y devolver a la vista la cabecera y el botón de menú.
2. **F-18**, a 1440 px, en 205,4725,370,330: los títulos de las historias de la épica tienen que poder leerse enteros, sea dejando que pasen a otra línea o con su texto completo accesible, en vez de cortarlos con `.truncate`.
3. **F-20**, a 1440 px, en 180,1190,1080,3870: «hecho» debe tener un solo color, y el blanco del muro y de su leyenda tiene que pasar a ser el mismo verde de la épica y de la historia.