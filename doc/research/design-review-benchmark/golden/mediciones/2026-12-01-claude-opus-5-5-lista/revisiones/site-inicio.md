## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 0,125,1440,520 | La primera pantalla dice que SpecBox «obliga a tus agentes a construir lo que se pidió y lo demuestra criterio a criterio, con un recibo», y al lado enseña un criterio verificado con su PR. |
| C-02 | cumple | 1440 | 180,2700,1080,720 | «Historia de UC-5301» recorre la entrega de principio a fin (empezó, verificó AC-01/02/03 y completó), cada paso con su recibo, y al lado está la tarjeta del criterio con su PR. |
| C-03 | cumple | 1440 | 180,6545,1080,680 | Se instala con «Instalar extensión» y con `ext install EmbedBuild.specbox-engine`, y el precio se dice como lo da el brief: gratis el engine y «precios próximamente» en Cloud, Mobile y Portal. |
| C-04 | cumple | 1440 | `#hero-title` | El H1 es «De la spec / a la evidencia.». |
| C-05 | cumple | 1440 | 180,1360,1080,1090 | El muro trae los cinco KPI y una leyenda con los recuentos por estado (3400 / 76 / 94 / 799). |
| C-06 | cumple | 1440 | `.sb-btn--primary` | Se llama a instalar en la cabecera, en el hero, en la oferta y en el cierre, y el enlace «Código en GitHub» está en la tarjeta gratuita (180,6700,340,490). |
| C-07 | cumple | 1440 | 790,555,190,22 | La tarjeta del hero lleva la píldora «UC-5301 · 3/3 criterios con recibo», y la historia que se cuenta es la de UC-5301. |
| F-01 | cumple | 390 | 0,0,390,12976 | La medición da scrollWidth 390/1440 sin nada que sobresalga, y la captura de 390 no muestra scroll horizontal. |
| F-02 | cumple | 1440 | `#hero-title` | La medición no encuentra texto con degradado y el titular es de un color sólido. |
| F-03 | cumple | 1440 | 180,6545,1080,680 | La medición no encuentra bordes laterales y las tarjetas llevan borde completo. |
| F-04 | cumple | 1440 | 180,1255,400,20 | La medición no encuentra eyebrows, porque los rótulos van en monoespaciada minúscula y no en mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.sb-btn` | La medición no encuentra transiciones sobre `all`, y en el CSS solo se transicionan `background-color` y `color`. |
| F-06 | cumple | 1440 | 180,3640,500,330 | La medición no encuentra emojis, y las casillas y los iconos son SVG. |
| F-07 | cumple | 1440 | 180,6545,1080,680 | La medición no encuentra problemas de contraste. |
| F-08 | cumple | 390 | `.sb-btn` | La medición no encuentra áreas de pulsación por debajo del mínimo. |
| F-09 | cumple | 1440 | 640,4240,620,200 | La medición no encuentra fallos, y los KPI, los recuentos del muro y las barras semanales usan `tabular-nums`. |
| F-10 | cumple | 1440 | `.sb-btn` | La medición no encuentra fallos, y hay `:focus-visible` global y en `.sb-btn` y `.sb-footer__link`. |
| F-11 | cumple | 1440 | `.sb-wall` | La medición no encuentra fallos: `prefers-reduced-motion: reduce` pone las duraciones a 0 y anula transiciones y animaciones, y el pulso solo corre con `motion-safe`. |
| F-15 | cumple | 1440 | 180,2700,1080,720 | Cada cifra medida (incluidas 5303 y 2026-10-31) está en el brief, y los nombres (Marta) y las funciones salen de él. |
| F-16 | cumple | 1440 | `.sb-btn` | Hay un contorno de foco definido con `:focus-visible` para enlaces, botones, campos y `[tabindex]`. |
| F-17 | cumple | 1440 | 180,5480,1080,300 | Las cuatro columnas de comandos, las tres tarjetas de precio y la columna de fechas de la historia comparten eje. |
| F-18 | no cumple | 1440 | `.truncate` | Los títulos de las historias de la épica se cortan con elipsis («Todo el ecosistema tiene su dirección decidida…») y no hay `title` ni otra forma de leerlos enteros (205,4720,370,320). |
| F-19 | cumple | 1440 | 0,125,1440,1200 | Cada nivel se distingue del siguiente: display del hero, display de sección, H3 de tarjeta, cuerpo y datos en mono. |
| F-20 | no cumple | 1440 | `.sb-wall .d` | «Hecho» es blanco neutro (`--ink-900`) en el muro, su leyenda (180,2395,500,25) y las barras semanales, pero verde (`status-done`) en las píldoras «hecho», en «verificada» y en las barras de progreso de la épica. |

## Observaciones
- Encima de cada título de sección hay un rótulo en monoespaciada («Evidencias, no relatos», «Cómo funciona»…). No es el eyebrow medido porque no va en mayúsculas, pero repite el mismo patrón en todas las secciones.
- Los enlaces de instalar llevan un parámetro `utm_anon=8c676255-…` fijo dentro de la vista congelada.
- La CTA de ver el código solo es un enlace subrayado pequeño dentro de la tarjeta gratuita y el pie. Ni el hero ni el cierre la llevan, al contrario que la de instalar.
- En la tarjeta gratuita, «Instalar extensión» queda más arriba que «Entrar en Cloud» y «Hablemos» en las otras dos tarjetas, porque la licencia va debajo.
- A 390 px el muro de 4369 casillas ocupa mucha altura antes de llegar a la entrega real.
- El selector «Quien construye / Quien aprueba» no se puede juzgar en la vista congelada.

## Tres problemas prioritarios
1. **F-18** · 1440 · `.truncate` (205,4720,370,320): los títulos de la épica, que son justo el «lenguaje llano» que ve el cliente, se cortan con elipsis aunque hay sitio. Hay que dejarlos partir en dos líneas o, al menos, poner un `title`.
2. **F-20** · 1440 · `.sb-wall .d` (180,2395,500,25): «hecho» es blanco en el muro y en las barras semanales y verde en las píldoras y las barras de la épica. Hay que darle un único color en toda la página.
3. Solo hay dos puntos que no cumplen, así que no hay tercero.