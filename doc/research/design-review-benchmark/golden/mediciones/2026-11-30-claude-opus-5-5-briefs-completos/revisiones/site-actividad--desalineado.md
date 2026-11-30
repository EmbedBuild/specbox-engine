## Revisión: Actividad (specbox.build)

El brief dice «modo Inform», pero surfaces.md no tiene esa superficie. La he juzgado como **Read**, porque el visitante viene a entender y a comprobar. El JSON no da desbordamiento a ningún ancho (`scrollWidth` 390/390 y 1440/1440) y trae `hallazgos: []`. Las 46 cifras de `numeros` están en el brief, y he comprobado las cuentas: 3400/4369 da 77,8 %, que se publica como 78 %, y 916/1408 da 65,1 %. En el HTML todo el CSS está en la línea 106 y todo el cuerpo en la línea 115, así que cito la línea y el elemento.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | Las cifras, filas y textos salen del brief, y la copy es del producto: métrica norte, método, «lo que aún no publicamos». Sobra una función: el botón `aria-label="Cambiar tema"` de la cabecera (l.115; icono de sol junto a «EN» a 1440 y 390) no está en la lista de la cabecera del brief (SpecBox, Inicio, Engine, Actividad, Contacto, EN, Instalar). |
| 2 | Jerarquía | 4 | Las tres preguntas se contestan pronto. Cuánto se ha construido y cuánto está hecho: titular de 4369 y fila de 57/35/953/16.886/78 %. La velocidad: barras semanales y la métrica norte. Fecha y método: «Foto del…» y el enlace «Cómo medimos cada cifra» en la portada. El problema es el muro: ocupa unos 830 px a 1440 y unos 1500 px a 390, y el reparto por estado (Hechos 3400, En revisión 76, En curso 94, En cola 799) queda **debajo** del muro, así que se lee después de pasar las 4369 casillas. |
| 3 | Tells | 3 | Encuentro dos tells sin justificar. (a) Una etiqueta pequeña en monoespaciada encima de cada h2: `p.font-mono.text-data-md` en «Actividad en producción», «SpecBox se construye con SpecBox», «Velocidad que sobrevive…», «Métrica norte» y «Método» (l.115). El texto sale del brief, pero tratarlo como eyebrow en mono es el default. (b) La plantilla de métrica héroe, dos veces: la fila `dl` de 5 cifras grandes con etiqueta pequeña, y el titular 65,1 % con 1408/1312/916 en grande debajo. No penalizo lo que viene del brief: el «UTC·» con punto medio, la raya del pie y la numeración 1–5. |
| 4 | Tipografía | 4 | IBM Plex Sans + Mono es una elección deliberada (l.15–98), la escala es clara y las cifras llevan `tabular-nums` (KPI, l.115). No hay mayúsculas forzadas. Dos fallos: la mono se usa para etiquetas que no son datos, y el h1 a 1440 deja «cifras.» sola en la segunda línea. |
| 5 | Color | 4 | Los neutros están entonados (`--paper-000:#121315`, `--ink-900:#f2f1ee`). Cada estado tiene un color: revisión `#f5c451`, en curso `#8ab4ff`, hecho = tinta y en cola solo con contorno (l.108 `.sb-wall`). El texto secundario `#8e9197` sobre `#121315` da unos 6:1 y el cuerpo `#a7a9ae` unos 8:1, así que cumple AA. Lo hecho va en tinta y no en `--status-done`, pero es coherente con las barras. |
| 6 | Estados y acabado | 4 | `hover`, `focus-visible`, `:active` y `disabled` están definidos (l.106, l.113), y el JSON da `area-pulsacion: 0`. Es una vista congelada: no hay estado vacío ni de error que juzgar en un informe estático. El radio de las casillas (`radius-sm/2`) está bien. Falta enseñar el estado «semana en curso» en la última barra: existe `data-current-label` pero no se ve. |
| 7 | Responsive | 4 | No desborda (medido). La navegación pasa a un botón «Menu», los KPI a 2 columnas y el gráfico cabe. A 390 los rótulos `09-28 … 11-16` (`font-mono text-data-sm`, `gap-1.5`) casi se tocan, y el muro se come unos 1500 px antes del ritmo. |
| 8 | Movimiento | 4 | No hay animación al cargar y `prefers-reduced-motion` anula transiciones y animaciones; el `pulse` solo corre con `no-preference` (l.106). Duraciones de 150 ms. Pero el `transition-colors` de los enlaces de la cabecera usa `cubic-bezier(.4,0,.2,1)`, que es ease-in-out y no ease-out, y anima color en vez de solo `transform`/`opacity`. |

**Total: 31/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Media | Cabecera, botón `aria-label="Cambiar tema"` (l.115) | Es una función que no aparece en el brief (criterio 1). | Quitar el botón. |
| Media | Sección `actividad`: `figure` con `.sb-wall` y leyenda (l.115) | El reparto por estado queda después de unos 830 px de muro a 1440 y unos 1500 px a 390. | Poner la leyenda con sus cuatro cifras entre la fila de KPI y el muro. |
| Media | Los 5 `p.font-mono.text-data-md` encima de cada h2 (l.115) | Eyebrow en mono sobre cada título: es un tell y usa la mono para algo que no es un dato. | Mantener el texto y ponerlo en Plex Sans como antetítulo del bloque. Dejar la mono para fechas y cifras. |
| Media | Métrica norte, fila 1408 / 1312 / 916 (l.115) | Es la plantilla de héroe por segunda vez: tres cifras grandes iguales para lo que en realidad es un embudo. | Pintarlas como una sola barra proporcional (1408 → 1312 → 916) con las mismas tres cifras y etiquetas, sin datos nuevos. |
| Baja | Ejes del gráfico a 390 (`.flex.gap-1.5.font-mono.text-data-sm`, l.115) | Los rótulos MM-DD casi se tocan. | Por debajo de `sm`, partir cada rótulo en dos líneas (MM y DD) o bajar un paso el cuerpo. |
| Baja | Enlaces de la cabecera con `transition-colors` (l.106/115) | La curva por defecto es ease-in-out `(.4,0,.2,1)`. | Usar `var(--ease-standard)`, que es ease-out, como el resto. |
| Baja | h1 `#page-title` a 1440 (l.115) | «cifras.» queda sola en la segunda línea. | Añadir `text-wrap: balance` al h1. |

Una nota que no penalizo porque viene del brief: «seis métricas que casi nadie publica» no cuadra con lo que enumera la página, tres publicadas más cinco pendientes, que suman ocho. Hay que avisar a quien lleva el PRD; no se arregla en la pantalla.

## Tres problemas prioritarios

1. **Leyenda del muro** (sección `actividad`, `figure` en l.115): ponerla encima del muro para que el reparto 3400/76/94/799 se lea antes que las 4369 casillas, sobre todo a 390.
2. **Botón «Cambiar tema»** (cabecera, l.115): quitarlo, porque es una función que no sale del brief.
3. **Etiquetas en mono sobre cada h2** (cinco `p.font-mono` en l.115): pasarlas a Plex Sans como antetítulo y dejar la mono solo para fechas y cifras, lo que quita el tell más repetido de la página.