## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 12,428,1043,370 | Las etiquetas naranjas «Moto pendiente» y «Equip. pendiente» marcan quién falta, y la columna box está en la misma fila. |
| C-02 | cumple | 1440 | 855,510,200,250 | Las etiquetas violetas de la fila y la casilla «Con incidencias de oficina» señalan qué hay que resolver sin abrir la ficha. |
| C-03 | cumple | 1440 | 24,135,920,125 | Cada una de las 9 categorías muestra sus participantes, sus pendientes y una barra de verificados frente a pendientes. |
| C-04 | cumple | 1440 | 24,85,920,175 | Dice «129 inscritos · 104 verificados · 81%» y el desglose coincide fila a fila con la tabla del brief. |
| C-05 | no cumple | 1440 | 290,0,95,95 | La prueba, el circuito y las fechas quedan aplastados en una columna de unos 90 px que se sale de la cabecera y pisa el resumen; a 390 la prueba y el buscador están ocultos (`hidden xl:flex`, `hidden lg:block`). |
| C-06 | no cumple | 1440 | 12,805,1043,22 | No se puede ordenar por dorsal: el pie dice «Orden: Registro oficial RFME» y las cabeceras de la tabla no ordenan. |
| C-07 | no cumple | 1440 | 12,395,1043,32 | La tabla no tiene columna de licencia, y varias filas no copian los datos del brief (horas, equipos, el box de Hugo Cebrián). |
| C-08 | no cumple | 1440 | 1070,395,357,700 | A la ficha le faltan los cascos (pegatina y QR FIM) y el país. |
| C-09 | cumple | 1440 | 966,70,460,255 | Se ven las 3 filas descartadas de 132, cada una con su motivo. |
| C-10 | no cumple | 1440 | 727,0,270,55 | La lista vacía, la carga y el error solo existen como bloques ocultos (`#state-empty`, `#state-error`) detrás de unos conmutadores: no se ven en la pantalla, y la carga va mezclada con el error. |
| C-11 | no cumple | 1440 | 1082,936,332,52 | El aviso «Ficha médica federativa & Fianza de transponder: Abonada y depositada en ventanilla» presenta un pago como algo que registra PaddockManager. |
| C-12 | no cumple | 390 | 13,68,366,1056 | A 390 hay unos 1.050 px de resumen y filas del Excel antes de la primera fila de la lista. |
| C-13 | no cumple | 1440 | 1082,408,160,16 | La interfaz mezcla inglés: «FICHA DE SCRUTINEERING», «Pendiente Scrutineering», «Técnica & Admin OK» y, en el estado de error, «Import Aborted». |
| F-01 | no cumple | 1440 | 1265,0,246,55 | Medido: el documento mide 1511 px a 1440 y 795 px a 390, porque la cabecera se desborda (en la captura, «Añadir participante» queda fuera de la ventana). |
| F-02 | cumple | 1440 | 0,0,1511,1153 | La medición no encuentra texto con degradado y el código no tiene ninguno. |
| F-03 | no cumple | 1440 | 1082,682,332,152 | Medido: hay 12 bordes laterales (`border-l-2` en las categorías, `border-l-4` naranja en las tarjetas de verificación y en la fila seleccionada) y el brief no los pide. |
| F-04 | cumple | 1440 | 0,0,1511,1153 | La medición no encuentra rótulos en mayúsculas espaciadas encima de un título (ver Observaciones). |
| F-05 | cumple | 1440 | 0,0,1511,1153 | Sin `transition: all`: los controles usan `transition-none`. |
| F-06 | cumple | 1440 | 1185,12,80,32 | Los iconos son de Material Symbols, no emojis. |
| F-07 | no cumple | 1440 | 256,141,64,14 | Medido: los recuentos naranjas de las categorías («29 (6 pend.)») dan 3,33:1 a 11 px, por debajo del 4,5:1 que piden. |
| F-08 | no cumple | 390 | 13,982,366,143 | Medido: 19 controles por debajo de 44 px a 390; por ejemplo, las categorías miden 24 px de alto y las casillas 14×14. |
| F-09 | no cumple | 1440 | 14,428,60,370 | Medido: los dorsales (`.font-metric-table`) no llevan `tabular-nums`. |
| F-10 | no cumple | 1440 | 386,10,90,30 | Medido y visto en el CSS: no hay ningún `:active` ni `:focus-visible`, y tampoco estilos `:disabled`. |
| F-11 | no cumple | 1440 | `.animate-pulse` | La medición no da hallazgos, pero el esqueleto usa `animate-pulse` (bucle infinito) y no hay ninguna regla `prefers-reduced-motion`. |
| F-15 | no cumple | 1440 | 12,428,1043,370 | Hay datos cambiados (#39 equipo a las 08:45 en vez de 08:42; #15 a las 07:55 y 08:05; «Team Ferrandis» y «French Junior Team») y datos inventados («689 cc», «2026-ESP-88219», «11:42 CEST», IP, «14 comisarios», «Marcar verificado manualmente»). |
| F-16 | no cumple | 1440 | 985,350,435,22 | Las casillas de filtro quitan el anillo de foco (`focus:ring-0` sobre un `outline` transparente), así que al llegar con el teclado no se ve el foco. |
| F-17 | no cumple | 1440 | 290,0,95,95 | El bloque de la prueba se sale del eje de la cabecera (llega a unos 95 px en una barra de 56) y monta su texto sobre el borde del resumen. |
| F-18 | no cumple | 1440 | 1020,15,155,25 | El texto de ayuda del buscador queda cortado en «Buscar piloto, dorsal (#» y no hay forma de leerlo entero. |
| F-19 | no cumple | 1440 | 1082,660,332,180 | En la ficha, el rótulo de sección (11 px), el título de tarjeta (12 px) y el cuerpo (11 px) apenas se distinguen entre sí, y en toda la pantalla hay unos diez tamaños entre 9 y 32 px. |
| F-20 | no cumple | 1440 | 1082,1011,332,34 | El naranja significa «pendiente», pero también pinta la acción principal «Marcar verificado manualmente»; y el aviso de oficina de #44 va en rojo mono («SIN MARCA») en lugar de en el violeta de los avisos. |

## Observaciones
- A 390, las columnas de verificación y box quedan fuera de la vista, dentro del desplazamiento horizontal de la tabla. Desde el móvil no se responde a la pregunta 1 sin desplazar la tabla hacia la derecha.
- La medición de F-11 no encuentra el bucle, probablemente porque el esqueleto está dentro de un bloque oculto. Si el veredicto sale de la medición, este punto contará como cumplido aunque el código no respete el movimiento reducido.
- En la ficha, el rótulo «FICHA DE SCRUTINEERING» va en monoespaciada y mayúsculas encima del `h2`. La regla del rótulo encima del título no lo detecta porque no lleva espaciado, pero funciona igual.
- Faltan avisos del brief: #39 «Corría en Superbike la prueba anterior» y, en Hugo, que el dorsal 21 también está en Sportbike. En cambio, «Tutor OK» es añadido.
- En la fila y en la ficha de Hugo Cebrián, el equipo pone «Carpas Yamaha R7», que según el brief es su box. El box sale como «Carpas Paddock» y su equipo real, Montaner Junior Team, no aparece.
- La navegación muestra «Boxes», «Cronometraje» y «Reglamento», y el pie habla de transpondedores MyLaps. Son funciones que el brief no menciona.
- La hora es 11:42 CEST, cuando el brief dice viernes 8 de mayo a las 09:40. El porcentaje va escrito «81%», sin el espacio que lleva en español («81 %»).
- El texto de los estados ocultos es inventado: «UTF-16», «Moto4/PreMoto3», «PROCESANDO MATRIZ DE TELEMETRÍA…».
- La monoespaciada se usa como disfraz técnico en «RFME DIRECCIÓN DE CARRERA» y en las celdas «Box 12».

## Tres problemas prioritarios
1. **F-01**, 1440 `1265,0,246,55`: la cabecera mide 1511 px a 1440 y 795 a 390. Hay que dejar que se parta en líneas y que los conmutadores de demostración salgan de ella.
2. **F-15**, 1440 `12,428,1043,370`: hay que volver a copiar las 8 filas y la ficha tal como vienen en el brief (horas, equipos, box de Hugo) y quitar las cifras y funciones inventadas.
3. **C-11**, 1440 `1082,936,332,52`: hay que quitar el aviso de «Fianza … Abonada» para que nada presente pagos como algo que gestiona PaddockManager.