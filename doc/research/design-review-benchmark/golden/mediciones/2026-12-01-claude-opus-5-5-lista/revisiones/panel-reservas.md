## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 264,495,1151,111 | Cada fila de la tabla dice el caso de uso (UC-1302, UC-1301, UC-1401) y la persona (Ana, Tina, Leo) con su inicial. |
| C-02 | no cumple | 1440 | 264,495,1151,111 | Las tres reservas llevan el mismo chip morado «activa» y para encontrar las dos de más de un día (UC-1301 y UC-1401) hay que leer «hace 1 d / hace 2 d»; el fondo gris solo está en UC-1301 y no en UC-1401. |
| C-03 | no cumple | 1440 | 264,460,1151,146 | Están la historia y la fecha y hora, pero falta la rama: no hay columna ni campo de rama, y «branch» solo aparece en el placeholder del buscador. |
| C-04 | cumple | 1440 | 1341,500,62,100 | Cada fila tiene su botón «Liberar», y a 390 px cada tarjeta también lo tiene. |
| C-05 | no cumple | 1440 | 497,188,220,97 | La tarjeta «Colgadas (>24h)» marca 0 aunque en la tabla hay dos reservas de más de 24 h (hace 1 d y hace 2 d), así que cuenta aparte pero cuenta mal. |
| F-01 | cumple | 390 | 0,0,390,1533 | La medición da scrollWidth 390 = clientWidth (y 1440 = 1440) sin nada que sobresalga, y en las capturas no hay scroll horizontal. |
| F-02 | cumple | 1440 | 264,90,1151,520 | La medición no encuentra texto con degradado y en la captura no se ve ninguno. |
| F-03 | cumple | 1440 | 264,188,1151,97 | La medición no encuentra franjas laterales: las tarjetas tienen un borde de 1 px igual en los cuatro lados. |
| F-04 | cumple | 1440 | 264,90,600,75 | La medición no encuentra eyebrows: el título «Reservas activas» no lleva rótulo encima. |
| F-05 | cumple | 1440 | `.transition-colors` | La medición no encuentra `transition: all`; los controles usan `transition-colors`. |
| F-06 | cumple | 1440 | 0,70,240,400 | La medición no encuentra emojis: los iconos son SVG de trazo. |
| F-07 | no cumple | 390 | 26,700,340,150 | La medición da 4,17:1 (hace falta 4,5:1 a 12 px) en las etiquetas `.text-ink-500` de las tarjetas (Proyecto, Developer…) y en «hace 1 d»; también se ve a 1440 en la columna Hora. |
| F-08 | no cumple | 390 | 16,530,358,58 | A 390 px «Filtrar», «Proyecto» y «Developer» miden 32 px de alto, «Liberar» 26 px, el enlace de la historia 20 px y los botones de información 24×24, todos por debajo de 44 px. |
| F-09 | cumple | 1440 | 1240,495,60,111 | La medición no encuentra hallazgos y las cifras KPI llevan `tabular-nums`. |
| F-10 | cumple | 1440 | `.inline-flex` | La medición no encuentra hallazgos: los botones definen `focus-visible`, `disabled` y hover. |
| F-11 | cumple | 1440 | 264,90,1151,520 | La medición no encuentra hallazgos y no hay bucles ni animaciones de carga a la vista. |
| F-15 | no cumple | 1440 | 730,188,685,97 | «0 Huérfanas», «NaNh Antigüedad media» y «3 Developers activos» no salen del brief, y «0» colgadas contradice sus datos; tampoco salen del brief «Native Backend · Postgres» ni la sección SuperAdmin. |
| F-16 | cumple | 1440 | `.focus-visible\:outline-solid` | Botones, filas y enlaces declaran un contorno `focus-visible` con `outline-focus-ring`. |
| F-17 | no cumple | 390 | 26,836,340,20 | En las tarjetas, todos los valores empiezan en x≈94 menos la hora (16:40, 18:40, 17:40), que se va al borde derecho fuera de su columna. |
| F-18 | no cumple | 390 | 201,314,173,90 | «Antigüedad me…» queda cortado con `truncate`, sin `title` ni otra forma de leerlo entero. |
| F-19 | cumple | 1440 | 264,90,1151,200 | Se distinguen el título (~30 px), las cifras KPI, el cuerpo de 14 px y los captions de 12 px. |
| F-20 | cumple | 1440 | 1006,500,50,100 | El único color de estado es el morado de «activa», que se usa igual en las tres filas y a los dos anchos. |

## Observaciones
- La tarjeta «Antigüedad media» enseña «NaNh»: es un cálculo roto que se ve en el primer viewport, a los dos anchos.
- La fila UC-1301 lleva `bg-accent-soft` fija y no está marcada con `aria-selected`. Parece seleccionada sin motivo y se confunde con una marca de «colgada» que UC-1401 no tiene.
- A 390 px hay cinco tarjetas KPI (unos 300 px) antes de la lista. No llega al resumen largo que surfaces.md desaconseja, pero retrasa la primera fila.
- A 390 px la barra inferior fija tapa el «Liberar» de la primera tarjeta en la captura de página completa. Es un efecto de la captura, pero conviene dejar margen inferior para la barra.
- La página mezcla inglés y español: «Developer», «User Story», «Settings».
- La columna «Proyecto» repite «Portal de clientes» en cada fila aunque la tabla ya está agrupada por proyecto.

## Tres problemas prioritarios
1. **C-02** (1440, 264,495,1151,111): las reservas de más de 24 h tienen que verse distintas de las demás sin leer la fecha, por ejemplo con un chip «colgada» de otro color en UC-1301 y UC-1401 en lugar de «activa».
2. **C-05 / F-15** (1440, 497,188,918,97): «Colgadas (>24h)» tiene que contar las dos reservas que lo son y no 0, y hay que quitar «NaNh», «Huérfanas» y «Developers activos», que no salen del brief.
3. **C-03** (1440, 264,460,1151,146): falta mostrar la rama de cada reserva, que el brief pide junto a la historia y la fecha.