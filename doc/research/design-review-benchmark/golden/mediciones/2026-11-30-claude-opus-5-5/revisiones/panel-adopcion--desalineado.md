# Revisión: Adopción (SpecBox Cloud, SuperAdmin)

Antes de puntuar:

- **Desbordamiento:** el JSON da `scrollWidth` = viewport a 390 y a 1440 px, sin elementos que sobresalgan y con `hallazgos: []`. No hay scroll horizontal de página.
- **Superficie:** el brief dice «modo Inform», que no está en surfaces.md. La he juzgado como Operate (es un panel interno), con la densidad de lectura semanal que pide el brief.
- **Artefacto de la captura:** a 390 px, la barra inferior (`nav … sticky bottom-0`, `pantalla.html:257`) aparece encima del primer gráfico. Es un efecto de la captura de página completa, no un solape real, así que no lo penalizo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | Las tres preguntas del brief están bien resueltas y sus cifras cuadran: 24/33 = 73 %, 9/22, 3/12 = 25 %, 7/13 = 54 %. Pero hay tres secciones enteras que el brief no pide y cuyas cifras no salen de él: «¿Cuánto llega a Cloud?» (6, 1, 15, 3, 4, ▲7 frente a 8, la serie 3/4/2/5/4/3/4/1), «¿Qué se ve desde fuera?» (135, 298, 2.040, 468, 19, «20 descargas al día», 6.29.0/6.29.1) y «¿Desde qué pantalla se usa el panel?» (58, 29, 17, 21 y todos sus desgloses). También sobran el bloque «Plataforma» (macOS 14, Windows 7, Linux 2), el filtro «Idioma del site» y los periodos «Todo» y «A medida» (`pantalla.html:162`; el brief da solo 7, 30 y 90 días), la serie «Nuevas» del primer gráfico y el pie «Native Backend · Postgres». «Acme» y los ▲▼ salen del brief y no cuentan. |
| 2 | Jerarquía | 3 | A 1440 px las preguntas 1 y 2 se leen en el primer viewport, con cifra, gráfico y fuente. La 3 (versiones) queda en torno a y≈1.700 px, detrás del heatmap de cohortes; a 390 px, en torno a y≈2.000. Además, las cuatro secciones añadidas doblan la página (3.532 / 6.755 px) y diluyen las tres respuestas. |
| 3 | Tells | 3 | Hay dos sin justificar. (a) La paleta es gris con el acento igual a la tinta (`--accent: var(--ink-900)`, `pantalla.html:145`) y todas las series van en grises: es la categoría sin su acabado. (b) Metadatos con punto medio en el pie: «Native Backend · Postgres». La plantilla de métrica héroe repetida la justifica el brief («cada una con su cifra principal»), y «Al día · 6.32.0» sale de él. |
| 4 | Tipografía | 4 | IBM Plex Sans para el texto y Plex Mono para ejes y cifras: es una elección deliberada y la mono se reserva a datos. Hay `tabular-nums` (`:145`, `:156`) y la escala es clara. En contra, las fuentes y notas al pie son muy pequeñas (≈11 px) y el titular héroe parte en dos líneas en una columna estrecha («23 instalaciones / activas»). |
| 5 | Color | 3 | El contraste está bien (no hay hallazgos; `ink-500 #6b6e74` sobre blanco ≈ 5:1). Pero el color no trabaja. En el primer gráfico, Cloud, Otros boards y FreeForm se separan solo por grises, y la línea negra «Nuevas» va sobre los segmentos negros de Cloud. El ▼ del embudo (naranja, «la mayor caída») y el ▼ rojo de «3 frente a 4» no son el mismo significado, pero se parecen demasiado. |
| 6 | Estados y acabado | 3 | Hay estados en su sitio: la semana «en curso» en gris claro y la celda «Vacía: aún no ha pasado» en el heatmap. Los controles tienen `hover` y `focus-visible`, y «Ver como tabla» llega a 44 px en móvil (`max-md:py-3`). En contra, ningún bloque enseña un estado de carga o de error en su sitio, no hay estilos `disabled` ni `:active` en el selector de periodo, y «A medida» no enseña cómo elegir el rango. |
| 7 | Responsive | 4 | No hay scroll horizontal (medido), el selector de periodo pasa a `<select>` (`md:hidden`, `:162`) y las barras horizontales se apilan bien. Pero el heatmap no se reconvierte: va en `overflow-x-auto` (`:162`) y a 390 px la columna «Sem 8» queda cortada sin indicar que hay más. |
| 8 | Movimiento | 4 | Se respeta `prefers-reduced-motion` con un reset global (`:145`, que también corta el bucle `sb-pulse`). Las transiciones son de 150–200 ms con `cubic-bezier(.2,0,0,1)` y no hay `transition: all`. En contra, la barra lateral anima `width` (`transition-[width] duration-200`, `:162`), no `transform`. |

**Total: 26/40 · Veredicto: Block.** No hay nada roto ni ilegible, pero la pantalla incumple el brief: unas sesenta cifras de cuatro bloques no salen de él. El arreglo cabe en una sola ronda: quitar esos bloques.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | Secciones «¿Cuánto llega a Cloud?», «¿Qué se ve desde fuera?» y «¿Desde qué pantalla se usa el panel?» (1440: y≈1.640–2.500) | Son tres bloques con cifras, series y fuentes que no están en el brief ni contestan a sus preguntas. | Quitarlos. Si hacen falta, marcarlos `[DATO REAL: …]` y pedirlos al PRD; no rellenarlos. |
| Alta | Bloque «Plataforma (23 activas)» en «¿Con qué versión y qué board?» | macOS 14, Windows 7 y Linux 2 no tienen fuente. | Quitar el bloque y dejar Origen y Versión a 7 días, que sí salen del brief. |
| Media | Filtros de cabecera (`pantalla.html:162`) | «Todo», «A medida» e «Idioma del site» no están en el brief, que pide 7, 30 y 90 días. | Dejar solo 7, 30 y 90 días. Quitar el filtro de idioma y la nota que lo explica en el embudo. |
| Media | Primer gráfico, «¿Cuánta gente usa SpecBox?» | Las tres series van en grises y la línea «Nuevas», que no tiene fuente, va en negro sobre el negro de Cloud. | Quitar «Nuevas» y dar a Cloud un color propio de la paleta que no sea gris ni el de los deltas. |
| Media | Orden de secciones | La pregunta 3 (versiones) queda detrás del heatmap de cohortes y hace falta scroll largo, sobre todo a 390 px. | Subir «¿Con qué versión y qué board?» a tercera posición y dejar «¿Se queda?» como cuarta. |
| Media | Heatmap de cohortes a 390 px (`overflow-x-auto`, `:162`) | La columna «Sem 8» queda cortada sin ninguna señal de que hay más. | Reducir el padding de celda o el `border-spacing` a <md para que quepan las cinco columnas, o añadir un degradado de borde que indique el scroll. |
| Baja | Pie de página | «Native Backend · Postgres» es un dato de depuración con punto medio y no le sirve a quien dirige el producto. | Quitarlo. |
| Baja | Barra lateral (`transition-[width]`, `:162`) | Anima `width` en lugar de `transform`. | Animar el colapso con `transform` y `opacity`, o no animarlo. |

## Tres problemas prioritarios

1. **Secciones sin fuente (1440: y≈1.640–2.500; 390: segunda mitad de la página):** hay que eliminar «¿Cuánto llega a Cloud?», «¿Qué se ve desde fuera?», «¿Desde qué pantalla se usa el panel?» y el bloque «Plataforma», porque ninguna de sus cifras sale del brief.
2. **Controles de cabecera (`pantalla.html:162`):** hay que dejar el selector en 7, 30 y 90 días y quitar «Todo», «A medida» e «Idioma del site», que el brief no pide.
3. **Primer gráfico y orden de lectura (bloque «¿Cuánta gente usa SpecBox?» y sección de versiones):** hay que quitar la serie «Nuevas», dar a Cloud un color propio y subir la sección de versiones a tercera posición, para que las tres preguntas se contesten seguidas.