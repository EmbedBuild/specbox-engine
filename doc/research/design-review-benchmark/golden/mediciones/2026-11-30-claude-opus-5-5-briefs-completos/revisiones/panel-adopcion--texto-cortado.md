Ya está la revisión. No he editado ningún fichero.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Todas las cifras, filas y textos visibles salen de «La pantalla, parte por parte» del brief. «Acme», los ▲▼ y «Al día · 6.32.0» también vienen del brief, así que no los penalizo. El fallo está en el `<title>` y los meta (`pantalla.html:9-32`): dicen «Torre de control del motor agéntico… MCP-ready, Postgres native, sin vendor lock-in». Ese texto no sale del brief, y la pestaña del navegador no dice «Adopción». |
| 2 | Jerarquía | 4 | Cada pregunta del brief tiene su titular, una cifra principal («23 instalaciones activas», «pasa el 8 %», «25 % ya en la 6.32.0»), su fuente y su gráfico. A 1440 px las tres se contestan en segundos. Falla el embudo «Desde el site» (captura 1440, y≈535-560): «Intentan instalar 26» tiene una barra casi vacía y «Activan 9» una más larga. Cada barra mide la conversión desde el paso anterior, no la cantidad, así que una cifra menor sale más larga. |
| 3 | Tells | 3 | Hay dos tells sin justificar en el brief. (a) La paleta es gris con acentos solo en los deltas (verde/rojo) y el naranja de la caída; todas las series van en grises. (b) `backdrop-blur-md` en la cabecera (`:162`, `:212`) con fondo opaco `bg-paper-000`: es decoración que no hace nada. Además, la raya «—» aparece en `og:image:alt` (`:22`, `:32`). «SUPERADMIN» en mayúsculas en la barra lateral viene así en el brief, y la plantilla de métrica principal la pide el brief («cada una con su cifra principal»); ninguno de los dos penaliza. |
| 4 | Tipografía | 4 | IBM Plex Sans para el texto y Plex Mono reservada para datos y ejes. Hay `tabular-nums` en cifras (`:145`, `:156`, `:162`) y la escala está clara (display de 30/36). Pegas: el h1 «Adopción» sale cortado en las dos capturas (ver defectos) y las notas de fuente van a ~11 px en gris, en el límite de lo legible a 1440. |
| 5 | Color | 3 | Contraste sin incidencias (el JSON da `contraste: 0`). Pero no se cumple «un color por significado»: el negro sirve para Cloud, para la línea «Nuevas» (que se pierde sobre las barras negras, gráfico 1), para «Al día», para «60 % o más» y para las barras de personas. Cloud, Otros boards y FreeForm solo se distinguen por tres grises cercanos. |
| 6 | Estados y acabado | 4 | `focus-visible`, `:active` y `:disabled` están definidos (`:145`, `:162`). Hay estados vacíos reales en su sitio: «Sin histórico todavía» en Marketplace y «Vacía: aún no ha pasado» en las cohortes. El JSON da 0 problemas de área de pulsación. No se ve ningún skeleton ni error inline, aunque es una vista congelada. |
| 7 | Responsive | 4 | `scrollWidth` = 390 y 1440, sin desbordamiento (medido). El segmentado de periodos pasa a un select, la tabla de cohortes cabe y el embudo se apila. La barra inferior es `sticky bottom-0` (`:257`); en la captura completa aparece encima del primer gráfico, pero es un efecto de la captura y no lo penalizo. La página mide 6.737 px a 390. |
| 8 | Movimiento | 4 | No hay `transition: all` ni `ease-in`. La curva es `cubic-bezier(.2,0,0,1)`, las duraciones van de 150 a 300 ms, hay `prefers-reduced-motion` y no hay animación al cargar (ningún elemento usa `animate-`/`sb-pulse`). Pega: la barra lateral anima `width` (`transition-[width] duration-200`, `:162`), una propiedad de layout en vez de `transform`. |

**Total: 30/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Cabecera de página, h1 «Adopción» (captura 1440 y≈70-80; 390 arriba) | El título sale cortado por abajo y el subtítulo se le monta en los dos anchos. El CSS (h1 de 36 px de interlineado y `gap-1`, `:162`/`:212`) no explica el solape. | Reproducirlo en vivo. Si se confirma, quitar lo que lo tapa o ajustar el `line-height`/margen del header para que el h1 quede entero. Si se confirma, la pantalla pasa a Block. |
| Media | Embudo «Desde el site» y «Juntos» (captura 1440, y≈510-670) | La longitud de la barra es la conversión desde el paso anterior: 26 sale más corta que 9, y «Usan Cloud» no tiene barra. | Hacer que la barra represente la cantidad respecto al punto de partida (332 / 20) y dejar «pasa el X %» como texto. Dar barra también a «Usan Cloud». |
| Media | Gráfico «¿Cuánta gente usa SpecBox?» y leyendas | Cloud, Otros boards y FreeForm son tres grises; la línea «Nuevas», negra, desaparece sobre el segmento negro de Cloud. | Asignar un tono propio a Cloud (es la serie que importa) y dar a «Nuevas» otro color o un trazo con halo blanco. |
| Media | `pantalla.html:9-32` | `<title>` y meta con copy de landing que no sale del brief («Torre de control…», «MCP-ready…», «—»). | Usar `<title>Adopción · SpecBox Cloud</title>` y quitar o neutralizar la descripción inventada. |
| Baja | Header, `:162` y `:212` | `backdrop-blur-md` sobre un fondo opaco: decoración sin efecto. | Quitar `backdrop-blur-md`. |
| Baja | Barra lateral, `:162` | Al colapsar se anima `width`. | Animar con `transform` o quitar la transición. |
| Baja | Notas de fuente en todas las secciones | Texto de ~11 px en gris secundario: en el límite de lo legible a 1440. | Subir a 12 px como mínimo. |
| Baja | «Descargas de npm» y «Estrellas en GitHub» | Los minigráficos no tienen eje ni valores de referencia. | Añadir el máximo del eje Y o rotular el pico (468, 27 oct, que ya está en el brief). |

## Tres problemas prioritarios

1. **Título cortado** (`pantalla.html:162`/`:212`, h1 «Adopción»): conseguir que el h1 se vea entero en los dos anchos sin que el subtítulo se le monte.
2. **Barras del embudo engañosas** (sección «¿Dónde se cae la gente?», filas Intentan instalar / Activan / Usan Cloud): que la barra mida la cantidad respecto al punto de partida, para que 26 no salga más corta que 9.
3. **Series indistinguibles** (gráfico de «¿Cuánta gente usa SpecBox?» y su leyenda): dar a Cloud un color propio y separar la línea «Nuevas» del negro de las barras.