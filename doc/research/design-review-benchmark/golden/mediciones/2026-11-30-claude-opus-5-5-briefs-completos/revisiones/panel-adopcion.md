He revisado brief, rúbrica, `defaults.md`, `surfaces.md`, las dos capturas, el JSON y el HTML. No he editado ningún fichero.

**Mediciones confirmadas:** a 390 y a 1440 px el `scrollWidth` es igual al ancho de la ventana, así que no hay scroll horizontal. El JSON no trae hallazgos (`hallazgos: []`, todas las reglas a 0).

Al mirar las capturas, dos cosas no son defectos:
- **La barra inferior encima del primer gráfico a 390.** Es un efecto de la captura de página completa. La barra es `sticky bottom-0` y es el último elemento de la página (`pantalla.html:256`), así que en uso real no tapa el contenido.
- **La barra lateral que se corta hacia y≈655 a 1440.** También es un efecto de la captura.

Muchas cosas que parecen tells las justifica el brief: «Acme», «Al día · 6.32.0», «Native Backend · Postgres», «SUPERADMIN» y una cifra principal por pregunta. Por eso no las penalizo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Cada cifra, fila y cohorte coincide con el brief: el heatmap, las barras de corte, «Personas activas por semana» 3·4·2·5·4·3·4·1 y los textos de fuente. Solo sobra la etiqueta «Rango» del selector de periodo en móvil (`pantalla.html:211`, `<label …>Rango</label>`), que no sale del brief. |
| 2 | Jerarquía | 4 | Las preguntas 1 y 2 se contestan en el primer vistazo: «23 instalaciones activas» y «La mayor caída… pasa el 8 %». La pregunta 3, «25 % ya en la 6.32.0», queda hacia y≈1720 px a 1440, debajo de «¿Se queda?». Ese orden lo fija el brief y no lo penalizo, pero el heatmap ocupa unos 440 px. La densidad es la adecuada para un panel Operate. |
| 3 | Tells | 4 | Hay un tell: una paleta gris donde el «acento» es el propio negro (`--accent:var(--ink-900)`, `pantalla.html:145`), que es el default de la categoría sin su acabado (`defaults.md:22`). Lo demás está justificado o no aparece: no hay `transition: all`, bordes laterales, degradados ni eyebrows. La mono se usa solo en datos y ejes. |
| 4 | Tipografía | 4 | IBM Plex Sans y Plex Mono son una elección deliberada y las cifras llevan `tabular-nums` (`:145`, `:161`). Hay una incoherencia: las cifras principales de «¿Qué se ve desde fuera?» (135, 2.040 y 19) van en mono, mientras que las de las demás secciones van en sans. Las líneas «Fuente:» son muy pequeñas a 1440. |
| 5 | Color | 3 | Las series no se distinguen. «Cloud» (casi negro) y «Otros boards» (gris oscuro) en el primer gráfico, y «Al día» y «Una por detrás» en el de versiones, son grises casi iguales (captura de 1440, y≈300 y y≈1350). El color solo aparece en los deltas verde y rojo y en la caída naranja del embudo. El contraste está bien: el texto secundario `--ink-500` #6b6e74 sobre blanco da unos 5:1. |
| 6 | Estados y acabado | 4 | Los estados `focus-visible`, `:active` y `disabled` están definidos (`:145`). El estado vacío de las cohortes está en su sitio real («aún no ha pasado» y la leyenda «Vacía»), y «Menos de 10: el número, sin color» se cumple. En táctil, los `select` de periodo e idioma miden `min-h-10`, que son 40 px y no llegan a 44 (`:211`). «Ver como tabla» sí agranda su área con `max-md:py-3`. |
| 7 | Responsive | 4 | No hay desbordamiento (medido). Las barras horizontales y los KPI se apilan bien. El heatmap de cohortes se desplaza dentro de un `overflow-x-auto` (`:211`), y a 390 la columna «Sem 8» queda cortada sin ninguna pista de que hay más. |
| 8 | Movimiento | 4 | Las duraciones son de 150 a 200 ms con `cubic-bezier(.2,0,0,1)`, que es tipo ease-out. `prefers-reduced-motion` anula transiciones y animaciones (`:145`) y no hay animación al cargar. Falla una cosa: la barra lateral anima `width` (`transition-[width] duration-200`, `:161`) en lugar de `transform`. |

**Total: 31/40 · Veredicto: Needs changes**

## Defectos (por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | Gráfico «¿Cuánta gente usa SpecBox?» y «Activas por versión» (1440, y≈220–400 y y≈1270–1400); tokens en `pantalla.html:145` | Las series apiladas se pintan con grises casi iguales: Cloud y Otros boards, Al día y Una por detrás no se separan a simple vista. | Dar un tono propio a una serie por gráfico (Cloud y «Al día») y reutilizarlo en «Usan Cloud» y en la barra Cloud de «Tipo de board». El resto se queda en grises. |
| Media | Heatmap de cohortes a 390 (`pantalla.html:211`, `overflow-x-auto` sobre `border-spacing-1`) | «Sem 8» queda fuera de la vista sin ninguna señal de que la tabla se desplaza. | Por debajo de `md`, reducir el padding de celda y el `border-spacing` para que las 6 columnas quepan en 358 px. Si no caben, fijar la columna «Cohorte» y añadir un degradado en el borde derecho. |
| Baja | Selectores de periodo e idioma en móvil (`pantalla.html:211`, `min-h-10`) | El área de pulsación es de 40 px, por debajo de los 44 px que pide el táctil. | Usar `min-h-11` por debajo de `md`. |
| Baja | Barra lateral (`pantalla.html:161`, `transition-[width] duration-200`) | Anima `width`, una propiedad de layout. | Pasar a `transform` y `opacity`, o quitar la transición. |
| Baja | «¿Qué se ve desde fuera?», cifras 135, 2.040 y 19 (1440, y≈2020) | Las cifras principales van en mono y en otra escala que las del resto de secciones. | Usar la misma clase de cifra principal que las demás secciones, con sans y `tabular-nums`. |
| Baja | Etiqueta «Rango» del selector móvil (`pantalla.html:211`) | Es un texto que no sale del brief. | Dejarla solo para lectores de pantalla (`sr-only`) o reutilizar un texto del brief. |
| Baja | «Directa del Marketplace», «punto de partida» (1440, x≈975, y≈520) | La etiqueta se parte en dos líneas y descuadra esa fila respecto de las filas de «Desde el site». | Ensanchar la columna de la etiqueta o evitar el salto de línea en ese bloque. |

## Tres problemas prioritarios

1. **Color de series** (`pantalla.html:145` y los dos gráficos apilados): dar a Cloud y a «Al día» un tono propio y reutilizado, para que las series se lean sin consultar la leyenda.
2. **Heatmap a 390** (`pantalla.html:211`, `overflow-x-auto` del heatmap): compactar las celdas por debajo de `md` para que «Sem 8» se vea sin desplazar la tabla, o señalar con claridad que se desplaza.
3. **Áreas de pulsación en móvil** (`pantalla.html:211`, los `select` con `min-h-10`): subirlos a 44 px.