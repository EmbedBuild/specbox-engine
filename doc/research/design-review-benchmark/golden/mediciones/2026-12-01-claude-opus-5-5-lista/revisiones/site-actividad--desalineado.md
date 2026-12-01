## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 183,685,1062,1148 | El titular «4369 casos de uso» y el «78 %» de hechos aparecen sobre el muro, y la leyenda da los cuatro estados con su recuento (3400 / 76 / 94 / 799). |
| C-02 | cumple | 1440 | 183,2084,1081,309 | Las ocho barras semanales de casos que pasaron a «hecho» (el estado que va después de «En revisión») dejan ver que el ritmo se mantiene, con la caída de 10-12 y 11-02 a la vista. |
| C-03 | cumple | 1440 | 183,425,480,30 | En la cabecera están «Foto del 2026-11-19 18:42 UTC» y, al lado, el enlace «Cómo medimos cada cifra» a la sección Método; la fecha se repite bajo el muro y bajo el gráfico. |
| C-04 | cumple | 1440 | 183,840,1062,960 | La fila de cifras tiene proyectos, desarrolladores, historias y criterios, y la leyenda del muro da los casos de uso por estado. |
| C-05 | cumple | 1440 | `.sb-wall` | En el código hay exactamente 3400 `.d`, 76 `.r`, 94 `.p` y 799 `.b`, que suman 4369 casillas, una por caso de uso. |
| C-06 | cumple | 1440 | 183,345,780,60 | Todas las cifras son agregados, y la página dice expresamente que no publica nada por persona ni por proyecto. |
| C-07 | cumple | 1440 | 183,428,240,23 | La foto sale como «2026-11-19 18:42 UTC», igual que en el brief. |
| F-01 | cumple | 390 | 0,0,390,7873 | Medido: scrollWidth es 390 a 390 px y 1440 a 1440 px, y no sobresale ningún elemento. |
| F-02 | cumple | 1440 | `#page-title` | La regla texto-degradado no tiene hallazgos y todos los titulares son de color liso. |
| F-03 | cumple | 1440 | `.sb-wall` | La regla borde-lateral no tiene hallazgos y las filas del método usan solo un filete superior. |
| F-04 | cumple | 1440 | `#wall-title` | La regla eyebrow no tiene hallazgos: los rótulos sobre los títulos van en minúsculas y monoespaciada, no en mayúsculas espaciadas. |
| F-05 | cumple | 1440 | `.sb-btn` | La regla transition-all no tiene hallazgos y las transiciones solo afectan a background-color y color. |
| F-06 | cumple | 1440 | `.sb-icon` | La regla emoji-icono no tiene hallazgos y los iconos son SVG `.sb-icon`. |
| F-07 | cumple | 1440 | `.sb-btn` | La regla contraste no tiene hallazgos y el texto secundario gris se lee sobre el fondo oscuro. |
| F-08 | cumple | 390 | `.sb-footer__link` | La regla area-pulsacion no tiene hallazgos, y con `pointer: coarse` los enlaces y botones llegan a 44 px como mínimo. |
| F-09 | cumple | 1440 | `.tabular-nums` | La regla cifras-tabulares no tiene hallazgos y las cifras de recuentos, leyenda y barras llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.sb-btn` | La regla estados-controles no tiene hallazgos, y hay `:active` (opacidad 0.8) y `:focus-visible` en botones y enlaces. |
| F-11 | cumple | 1440 | `.sb-btn` | La regla movimiento-reducido no tiene hallazgos, y con `prefers-reduced-motion: reduce` se anulan transiciones y animaciones. |
| F-15 | cumple | 1440 | 0,0,1440,4974 | Todas las cifras de la medición (`numeros`) y todas las filas, nombres y enlaces están en el brief. |
| F-16 | cumple | 1440 | `.sb-btn` | Hay un `outline` de foco, con color y offset, en `:where(a[href],button,…):focus-visible`, `.sb-btn` y `.sb-footer__link`. |
| F-17 | no cumple | 1440 | `#pace-title` | Una regla añadida a mano (`#pace-title { position: relative; left: 9px }`) desplaza el titular «Casos de uso cerrados, semana a semana.» 9 px a la derecha de su rótulo y de su párrafo (193,2152,386,145). |
| F-18 | cumple | 390 | 0,4026,390,30 | No hay texto cortado: las ocho etiquetas de semana y las notas al pie se leen enteras a 390 px. |
| F-19 | no cumple | 390 | `#page-title` | A 390 px el h1 mide 30 px y los h2 (`#wall-title` y los demás) 32 px, así que los títulos de sección son mayores que el de la página; a 1440 px el h1 (48 px) apenas se distingue de los h2 (44 px) y mide lo mismo que las cifras grandes. |
| F-20 | cumple | 1440 | 183,1780,500,20 | Cada estado tiene un solo color: hecho en el blanco de tinta en muro, leyenda y barras, revisión en ámbar, en curso en azul y en cola solo con contorno. |

## Observaciones
- C-02 cumple, pero por poco. La relación con la revisión solo la cuentan el rótulo «Velocidad que sobrevive a la revisión» y que «hecho» viene después de «En revisión». El método «Ritmo» no menciona la revisión, y el gráfico no separa por semana lo aceptado de lo que no. El brief no da ese dato por semana: si se quiere añadir, tendría que salir como `[DATO REAL: …]`.
- «Lo que aún no publicamos» dice «seis métricas» y enumera cinco. Así viene en el brief, pero quien lea se puede preguntar por la sexta.
- Cada h2 lleva encima un rótulo pequeño en monoespaciada. No va en mayúsculas, así que la regla no lo detecta, pero repite el patrón de eyebrow de defaults.md en todas las secciones.
- La fila de cinco cifras grandes con su etiqueta pequeña, sobre todo el «78 %», se acerca a la plantilla de métrica héroe. Aquí se defiende porque son exactamente los recuentos que pide el brief.
- A 390 px el muro ocupa unos 1.600 px de casillas antes del ritmo. Es la pieza propia y la regla no se incumple, pero alarga mucho el recorrido hasta las otras dos preguntas.
- «Lo que aún no publicamos» es un h3 del tamaño de los subtítulos del método, aunque funciona como una sección hermana de Método.

## Tres problemas prioritarios
Solo hay dos puntos que no cumplen, así que la lista tiene dos entradas, no tres:
1. F-19 · 390 · `#page-title`: subir el h1 por encima de los h2 en móvil (ahora mide 30 px frente a 32 px) y separarlo más de los h2 y de las cifras grandes a 1440 px (ahora 48 px frente a 44 px y 48 px).
2. F-17 · 1440 · `#pace-title`: quitar el `left: 9px` para que el titular del ritmo quede alineado con su rótulo y su párrafo.