## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 332,380,1036,330 | Cada fase y cada historia lleva su chip de estado («En marcha», «Pendiente») al final de la fila. |
| C-02 | cumple | 1440 | 1151,383,130,32 | Cada fila dice cuánto lleva («2 de 4 criterios · 50 %», «0 de 1 hechos») y la única fase con objetivo en el brief enseña «Objetivo 30 nov 2026». |
| C-03 | cumple | 1440 | `.shadow-sm` | Las dos partidas dicen su importe (4800 €, 12.500 €) y su estado («Cobrada», «Pendiente»); está en el código porque queda por debajo de la captura (cortada a 900 px). |
| C-04 | cumple | 1440 | 332,380,1036,330 | El avance va agrupado en Planta baja, Licencias y Sin épica, y cada grupo tiene estado y, si el brief lo da, objetivo. |
| C-05 | cumple | 1440 | 332,785,1036,65 | Cada especificación enseña su recuento de criterios (2/4, 0/1) junto a su estado. |
| C-06 | cumple | 1440 | 332,265,1036,50 | Sale «Objetivo 30 nov 2026» y «Progreso general del proyecto — 2 de 5 criterios de aceptacion». |
| C-07 | no cumple | 1440 | 332,785,280,65 | Quien paga ve jerga de producto: los códigos «US-01»/«US-02» en monoespaciada, la fase «Sin épica» (332,625,75,22) y «criterios de aceptacion». |
| F-01 | cumple | 390 | 32,205,326,45 | scrollWidth 390 = viewport; lo que sobresale son las pestañas dentro de `nav` con `overflow-x-auto`, que quedan recortadas. |
| F-02 | cumple | 1440 | 332,100,300,40 | La medición no encuentra texto con degradado y el título es tinta plana. |
| F-03 | cumple | 1440 | `.shadow-sm` | Sin hallazgos medidos: las tarjetas de partida llevan borde completo de 1 px, no una franja lateral. |
| F-04 | cumple | 1440 | 332,76,70,16 | «ACTIVO» va en mayúsculas pero sin espaciado y es el estado del proyecto, no un rótulo de sección; la medición da 0. |
| F-05 | no cumple | 1440 | `.transition-all` | La medición da 0, pero en el código `.transition-all{transition-property:all}` está aplicado a la `aside`, a los enlaces de la barra lateral y al botón de contraerla. |
| F-06 | cumple | 1440 | 24,95,220,300 | Todos los iconos son SVG de Lucide; no hay emojis. |
| F-07 | cumple | 1440 | 332,295,340,16 | Sin hallazgos de contraste; el secundario #6b6e74 sobre #f7f6f4 pasa AA. |
| F-08 | no cumple | 390 | 124,428,24,22 | La medición da 0, pero el botón de información de cada fase es `size-6` (24×24 px), muy por debajo de 44 px en táctil. |
| F-09 | cumple | 1440 | 1151,383,130,32 | Avances, recuentos e importes llevan `tabular-nums`. |
| F-10 | cumple | 1440 | 332,195,650,35 | Sin hallazgos; hay un `:focus-visible` global para botones y enlaces y reglas `:disabled` en el CSS. |
| F-11 | cumple | 1440 | 690,390,500,10 | Con `prefers-reduced-motion: reduce` las duraciones pasan a 0 y se anulan transiciones y animaciones. |
| F-15 | cumple | 1440 | 332,30,1036,820 | Todas las cifras, filas y nombres (incluidos Inbox 3 y Administración) están en el brief. |
| F-16 | cumple | 1440 | 332,195,650,35 | La regla `:where(a[href],button,…):focus-visible` pinta un contorno con `--focus-ring` en todos los controles. |
| F-17 | no cumple | 1440 | 690,390,500,310 | Las barras de las fases empiezan en x≈874 y las de sus historias en x≈691, así que dentro de un mismo grupo no comparten eje. |
| F-18 | cumple | 390 | 32,205,326,45 | La pestaña cortada («Activid») se puede desplazar, y los títulos que podrían truncarse se leen enteros en el roadmap. |
| F-19 | no cumple | 1440 | 332,335,300,75 | Los títulos de sección («Avance por historia», «Especificaciones», ~13 px en gris) son más pequeños que las filas que encabezan (~18 px), y la escala queda al revés. |
| F-20 | no cumple | 1440 | `.bg-warning-bg` | «Pendiente» es gris (`bg-status-backlog-bg`) en roadmap y especificaciones, y ámbar (`bg-warning-bg`) en la partida de 12.500 €. |

## Observaciones
- Las dos capturas solo enseñan la primera pantalla (900 px de alto), no la página entera. Las partidas no salen en ninguna, así que C-03, F-03 y F-20 los he juzgado por el código.
- En F-05 y F-08 la medición da 0 hallazgos y el código los contradice. Conviene revisar los detectores de `transition-all` y `area-pulsacion`.
- Las partidas no tienen título de sección. Quedan pegadas bajo «Especificaciones» y parecen parte de ella.
- A 390 px se repite el problema de «una lista antes que un resumen largo»: la primera especificación queda a más de 1000 px.
- El fondo #f7f6f4 con tinta casi negra y un solo acento azul se acerca al default «gris con un acento».
- «4800 €» no lleva separador de miles y «12.500 €» sí. Viene así del brief, pero en pantalla es incoherente.
- «aceptacion» y «Configuracion» van sin tilde, igual que en el brief.
- La fracción «2/4» de las especificaciones no dice de qué es.

## Tres problemas prioritarios
1. **C-07** (1440, 332,785,280,65): quitar de la vista del cliente la jerga «US-01/US-02», «Sin épica» y «criterios de aceptacion».
2. **F-08** (390, 124,428,24,22): el botón de información mide 24×24 px y necesita un área de pulsación de 44 px en táctil.
3. **F-17** (1440, 690,390,500,310): las barras de las fases y las de sus historias tienen que arrancar en la misma columna.