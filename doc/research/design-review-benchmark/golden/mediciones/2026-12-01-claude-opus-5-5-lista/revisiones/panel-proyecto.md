## Lista de comprobación

| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 872,88,544,94 | «64 %» va arriba a la derecha, en el primer viewport, con su barra de avance. |
| C-02 | no cumple | 1440 | 264,286,776,150 | A 1440 las filas del árbol no dicen su estado (solo llevan una barra de UC) y los casos de uso están plegados, así que no se sabe qué está en curso, en revisión o en cola sin abrir cada fila; a 390 sí sale el estado («hecho», «en curso», «backlog»). |
| C-03 | cumple | 1440 | 1064,202,352,522 | La tarjeta «SESIÓN» dice «Ninguna sesión trabajando ahora» y debajo va la actividad reciente con sus seis eventos fechados. |
| C-04 | cumple | 1440 | 872,88,544,94 | El avance dice «de los criterios de aceptación hechos» y da los recuentos US 1/3, UC 2/5 y AC 7/11. |
| C-05 | cumple | 1440 | 585,205,418,28 | Encima del árbol hay un control segmentado con Todos 5, Backlog 1, En curso 1, Revisión 1 y Hecho 2. |
| C-06 | cumple | 1440 | 264,286,776,150 | «64 %» en la tarjeta de avance; las filas US-12, US-13 y US-14 llevan 2/2, 0/2 y 0/1 UC, igual que el brief. |
| F-01 | cumple | 390 | `[data-testid="tree-filters"]` | `scrollWidth` es 390 y 1440; lo que sobresale a 390 son los filtros, dentro de un contenedor `overflow-x-auto` que los recorta. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra texto con degradado y en la captura no hay ninguno. |
| F-03 | cumple | 1440 | 264,286,776,150 | La medición no encuentra bordes laterales; las filas y las tarjetas tienen borde completo. |
| F-04 | cumple | 1440 | 1064,202,352,74 | La medición no encuentra eyebrows; «SESIÓN» es la cabecera de su tarjeta, no un rótulo encima de otro título. |
| F-05 | cumple | 1440 | 0,0,240,900 | La medición no encuentra `transition: all`; la navegación usa `transition-colors`. |
| F-06 | cumple | 1440 | 0,60,240,410 | La medición no encuentra emojis; los iconos son SVG de un mismo juego. |
| F-07 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra pares por debajo de AA. |
| F-08 | cumple | 390 | 0,852,390,48 | La medición no encuentra áreas de pulsación pequeñas; la barra inferior y los botones llegan al mínimo. |
| F-09 | cumple | 1440 | 903,296,60,130 | La medición no encuentra fallos; los recuentos «2/2 UC» llevan `tabular-nums`. |
| F-10 | cumple | 1440 | 935,12,110,32 | La medición no encuentra controles sin `:active`, `:focus-visible` o `:disabled`. |
| F-11 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra movimiento sin `prefers-reduced-motion`; no hay bucles visibles. |
| F-15 | cumple | 1440 | 264,88,1152,636 | Todas las cifras, filas y nombres («Acme», Ana/Tina/Leo, UC-1302…, «Native Backend · Postgres») están en el brief. |
| F-16 | cumple | 1440 | 1260,365,120,330 | Los enlaces a US y UC de la actividad y el botón de la descripción llevan `focus-visible:outline` o `focus-visible:ring-2` en el código. |
| F-17 | cumple | 1440 | 264,202,1152,234 | El filtro y la tarjeta de sesión empiezan a la misma altura; las filas del árbol alinean el id, el título y el recuento en sus columnas. |
| F-18 | cumple | 1440 | 264,128,420,20 | La única descripción cortada con «…» lleva `title` y `aria-label` con el texto entero; los títulos de la actividad también llevan `title`. |
| F-19 | no cumple | 1440 | 1064,290,280,36 | El h2 «ACTIVIDAD RECIENTE» va en mayúsculas y casi del tamaño del h1 «Portal de clientes», con lo que compite con él, mientras que «SESIÓN», que está al mismo nivel, es un caption pequeño. |
| F-20 | no cumple | 390 | `.bg-accent` | «Hecho» es una casilla negra (`bg-accent`) en el árbol de 390, pero en la actividad de 1440 es un punto verde (`bg-status-done-text`); además las barras de avance van en negro, el color de acento. |

## Observaciones
- A 390 los filtros de estado se cortan después de «Backlog 1». «En curso», «Revisión» y «Hecho» quedan fuera, tras un scroll horizontal que solo se adivina por el «En» cortado.
- A 390 la actividad reciente está plegada al final, debajo del árbol («6 eventos»). Encaja con Operate (la lista primero), pero la pregunta 3 se contesta a medias sin abrirla.
- La cabecera dice «Equipo (2)» y en la actividad salen tres personas. Las dos cifras vienen del brief, pero quien coordina puede leerlo como una contradicción.
- El recuento «Revisión 1» no corresponde a ninguna fila visible, porque los UC están plegados. No se puede ver qué caso está en revisión.
- Fuera de la actividad, la paleta es casi toda gris con el acento en negro. El color de estado solo trabaja en los puntos de la actividad y en los iconos del árbol de 390.
- «… · Acme/portal-clientes» encadena metadatos con punto medio. Sale del brief, así que no cuenta como tell.

## Tres problemas prioritarios
1. **C-02** (1440, `264,286,776,150`): poner en cada fila del árbol de escritorio el mismo estado que ya sale a 390 («hecho», «en curso», «backlog»), para que el estado se lea sin desplegar.
2. **F-20** (390, `.bg-accent`): que «hecho» use `status-done` en el icono del árbol, igual que en el punto de la actividad, en lugar del negro del acento.
3. **F-19** (1440, `1064,290,280,36`): bajar «Actividad reciente» al mismo nivel que «SESIÓN», más pequeño y sin `uppercase`, para que no compita con el h1.