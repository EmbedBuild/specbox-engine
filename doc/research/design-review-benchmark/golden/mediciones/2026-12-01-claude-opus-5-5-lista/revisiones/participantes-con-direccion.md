## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 32,1140,1016,585 | Las verificaciones pendientes salen como etiqueta naranja «Pendiente» en las columnas de moto y equipo, y el box va en negrita en la misma fila, así que no hace falta abrir la ficha. |
| C-02 | cumple | 1440 | 866,1140,182,585 | La columna «Avisos» señala con un cuadrado morado lo que hay que resolver en oficina, separado de las notas en gris, y el filtro «Para oficina» (`.chip`) reúne esos casos. |
| C-03 | cumple | 1440 | 32,335,820,340 | Cada categoría tiene una tira con una marca por participante (gris verificado, naranja pendiente) y la cifra «faltan N de M». |
| C-04 | cumple | 1440 | 32,205,650,110 | «Faltan 25 por verificar» y «104 de 129 (81 %)» coinciden con el brief, y las nueve categorías dan los mismos totales y pendientes que su tabla (6/29 … 1/4, que suman 25). |
| C-05 | cumple | 1440 | 32,60,1376,95 | La cabecera tiene Navarra I del ESBK 2026, el circuito (Los Arcos), «8 y 9 de mayo», el buscador «Piloto, dorsal o equipo» y las tres acciones; a 390 px importar e imprimir pasan a iconos con `aria-label`. |
| C-06 | cumple | 1440 | 32,920,830,145 | Hay buscador, desplegable de categoría, filtros de pendiente de moto y de equipo y un desplegable «Dorsal, de menor a mayor»; la columna de dorsal lleva `aria-sort`. |
| C-07 | cumple | 1440 | 32,1090,1016,635 | Están las 8 filas del brief, cada una con dorsal, piloto, categoría, moto, equipo, box, licencia y las dos verificaciones. |
| C-08 | cumple | 1440 | 1108,875,305,730 | La ficha de Mateo tiene las verificaciones con fecha y hora o «Pendiente», el casco con pegatina y QR FIM, los avisos de oficina y los botones «Editar participante» y «Asignar box». |
| C-09 | cumple | 1440 | 1080,180,360,665 | Las filas 46, 88 y 131 salen con su piloto, su motivo y una acción («Añadir participante» o «Ver a Iker Valdemoro»). |
| C-10 | cumple | 1440 | 32,1940,1376,270 | Se ven la lista vacía con salida («Quitar búsqueda y filtros»), un esqueleto en lugar de un spinner y un error de importación inline con «Importar Excel RFME», en el bloque de pie que el brief permite. |
| C-11 | cumple | 1440 | 32,1965,1376,240 | La pantalla no presenta la inscripción ni el pago como algo de PaddockManager: el error remite al «Excel de inscritos de la RFME». |
| C-12 | cumple | 1440 | 0,180,1440,1640 | Es una herramienta de trabajo: arriba van los pendientes, luego la lista y la ficha, y no hay héroe ni tarjetas de relleno. |
| C-13 | cumple | 1440 | 1188,20,220,20 | Modo claro (`color-scheme: light`), `lang="es"`, «Viernes 8 de mayo de 2026, 09:40», horas en 24 h y «81 %» con espacio. |
| F-01 | cumple | 390 | 0,0,390,6255 | Medición: `scrollWidth` es 390 a 390 px y 1440 a 1440 px; no hay scroll horizontal. |
| F-02 | cumple | 1440 | 0,0,1440,2242 | Medición: sin hallazgos; ningún texto lleva degradado. |
| F-03 | no cumple | 1440 | 965,1965,443,240 | Medición confirmada en el código (línea 206): `.error` lleva `border-left: 4px solid var(--rojo)`. |
| F-04 | cumple | 1440 | 0,0,1440,2242 | Medición: sin hallazgos; los rótulos de los campos («Categoría», «Mostrar») van en minúscula normal. |
| F-05 | cumple | 1440 | 0,0,1440,2242 | Medición: sin hallazgos; el CSS no declara ninguna `transition`. |
| F-06 | cumple | 1440 | 0,0,1440,2242 | Medición: sin hallazgos; los iconos son SVG propios (`#i-ok`, `#i-error`…). |
| F-07 | cumple | 1440 | 666,1360,182,30 | Medición: sin hallazgos; el par más justo, texto `#1E2329` sobre naranja `#F25C05`, da unos 4,9:1. |
| F-08 | no cumple | 390 | `.nombre` | Medición confirmada: a 390 px el nombre de cada piloto es un botón de 20 px de alto, los `.enlace` del Excel miden 36 px, `.volver` 24 px y `#q` y los desplegables 42 px; ninguno llega a 44. |
| F-09 | no cumple | 1440 | 32,1140,60,585 | Medición confirmada: `.dorsal` usa el atajo `font:` (línea 162), que devuelve `font-variant-numeric` a `normal` y anula el `tabular-nums` del body. |
| F-10 | no cumple | 1440 | `#q` | Medición confirmada: `#q` no tiene estilo `:disabled` ni `.saltar` estilo `:active`, y en el CSS tampoco hay `:active` para `.btn`. |
| F-11 | cumple | 1440 | 498,1965,443,245 | Medición: sin hallazgos; el bucle del esqueleto se detiene con `prefers-reduced-motion: reduce` (línea 212). |
| F-15 | no cumple | 1440 | 1108,1340,305,90 | El casco dice «Pegatina: Se pone al verificar el equipo», un procedimiento que el brief no da, y la licencia «Nacional» de seis pilotos (columna `.c-lic`) tampoco sale del brief; los dos debían ir como `[DATO REAL: …]`. |
| F-16 | cumple | 1440 | `.chip` | Hay `:focus-visible` global con contorno de 3 px (línea 79), y los chips con el input oculto lo pasan a la etiqueta visible (línea 145). |
| F-17 | cumple | 1440 | 32,1090,1016,635 | Columnas, cabeceras y cifras de categoría están alineadas, y el texto de las notas sangradas cae en el mismo eje que el de los avisos con marca. |
| F-18 | cumple | 390 | 0,1450,390,2200 | Ningún texto se recorta: «Carpas Yamaha R7» o «Marca y modelo por completar» pasan a otra línea a los dos anchos. |
| F-19 | cumple | 1440 | 32,60,1050,1080 | Los niveles se distinguen: h1 de 36 px y h2 de 24 px en Saira Condensed, cuerpo de 15–16 px y secundario de 14 px en gris. |
| F-20 | cumple | 1440 | 0,180,1440,1640 | Cada color tiene un significado: naranja para pendiente, gris para verificado, morado para lo que va a oficina (también las filas del Excel y «QR FIM: No tiene») y rojo solo para el error. |

## Observaciones
- A 1440 px la lista empieza en y ≈ 1090. La banda de arriba se alarga hasta y ≈ 845 porque la columna del Excel es más alta que el resumen, y deja unos 165 px vacíos bajo las categorías (32,680,1040,165). La primera pregunta del brief se responde por debajo del primer pliegue.
- La fila seleccionada y la categoría pulsada llevan una franja lateral hecha con `box-shadow: inset 4px 0 0` (líneas 116, 156 y 231). Es el mismo recurso que F-03, pero la medición no lo detecta porque no es un borde.
- El atajo `font:` también anula `tabular-nums` en `h1`, `h2`, `.fila`, `.det-dorsal` y `.vacio-tit`, aunque la medición solo cuenta los dorsales de la tabla.
- A 390 px los chips de «Mostrar» se quedan en 42 px (`.chip span`), porque la regla de 44 px solo se aplica a `.btn`.
- No hay un filtro «cualquier pendiente»: moto y equipo se filtran por separado, y para ver a todos los que faltan hay que mirar los dos.
- El aviso de Bruno Lavín («En la prueba anterior corría en Superbike») sale como nota gris y no como asunto de oficina. Es una interpretación razonable, pero el brief no lo decide.
- A 390 px el resumen por categorías ocupa unos 600 px antes de la lista: está en el límite de lo que pide Operate en móvil.
- En la ficha, los subtítulos (`.detalle h3`, 15 px en negrita) tienen el mismo tamaño que el cuerpo; solo los separan el peso y la línea superior.

## Tres problemas prioritarios
1. **F-15** (1440, 1108,1340,305,90): quitar el texto inventado «Se pone al verificar el equipo» y la licencia «Nacional» que no da el brief, y mostrarlos como `[DATO REAL: …]`.
2. **F-08** (390, `.nombre`): llevar a 44 px de alto los nombres que abren la ficha, los `.enlace`, `.volver`, `#q` y los desplegables a 390 px.
3. **F-10** (1440, `#q`): añadir `:active` a `.btn`, `.chip`, `.enlace` y `.saltar`, y `:disabled` al buscador y a los botones.