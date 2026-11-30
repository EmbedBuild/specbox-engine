| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 2 | La copy es del producto («Sin redondear», «La publicamos aunque no nos favorezca») y las cuentas cuadran: 3400+76+94+799 = 4369, 3400/4369 ≈ 78 % y 916/1408 = 65,1 %. Pero hay datos sin fuente. **19.204** criterios de aceptación (`pantalla.html:114`, `data-kpi="acceptance_criteria_count"`), cuando el brief dice **16.886**. En «Lo que aún no publicamos», cuatro de los cinco puntos no salen del brief: hooks y bloqueos, coste en tokens, tiempo de revisión de PR y proyectos abandonados. El brief solo da el de las instalaciones a 30 días. El bloque final de CTA (Instalar extensión, «Soy agencia o equipo», `ext install …`) tampoco está en «Qué enseña la pantalla». |
| 2 | Jerarquía | 4 | A 1440 contesta en segundos la pregunta 1 (4369, 78 % y el muro) y la 3 (la foto con su fecha en el hero y el enlace «Cómo medimos cada cifra»). La pregunta 2 se reparte en dos bloques: «Velocidad que sobrevive a la revisión» y «Métrica norte». Se entiende, pero hay que leer los dos. La densidad es buena para una página que informa. |
| 3 | Tells | 3 | Hay dos tells sin justificar. (a) Una etiqueta encima de cada título, en monoespaciada (`font-mono text-data-md`, `:114`): «Actividad en producción», «SpecBox se construye con SpecBox», «Velocidad…», «Métrica norte» y «Método». No van en mayúsculas, pero repiten el patrón y usan la mono como disfraz «técnico». (b) Una flecha `↓` al final del enlace «Cómo medimos cada cifra». El `·` de «UTC· Datos…» y la `—` del pie vienen literales del brief, así que no cuentan. La fila de KPIs se acerca a la plantilla de métrica héroe, pero el brief pide esos recuentos. |
| 4 | Tipografía | 4 | IBM Plex Sans y Mono con una escala clara y `tabular-nums` en todas las cifras (`:114`), sin mayúsculas forzadas. Se le reprochan dos cosas: los pies de gráfico y del muro, a unos 11 px en gris, cuesta leerlos, y la mono se usa para etiquetas que no son datos. |
| 5 | Color | 4 | Cada color tiene un solo significado: blanco = hecho (en el muro y en las barras), amarillo = en revisión, azul = en curso y contorno = en cola. El JSON da 0 fallos de contraste. Queda cerca del default «casi negro con blanco», aunque los colores de estado trabajan. |
| 6 | Estados y acabado | 3 | Hay `:focus-visible`, `:disabled` y `:hover`, pero `:active` solo aparece en `:113`. Los botones de tema y de menú miden **36 px** (`p-2` + icono de 20 px, `.sb-icon--md`), por debajo de 40 en escritorio y de 44 en táctil. El JSON dice 0 en área de pulsación y esta medición se le escapó. Los recuentos se presentan como «vivos» (meta description), pero la página no tiene estado de foto desactualizada ni de error. |
| 7 | Responsive | 3 | No hay scroll horizontal: `scrollWidth` 390 = 390, confirmado. El problema es que a 390 el muro ocupa unos 3.800 px (de y≈700 a y≈4.500 en la captura). El ritmo y la métrica norte, que contestan la pregunta 2, quedan a más de 4.500 px del inicio. Las etiquetas del eje de semanas van muy apretadas. |
| 8 | Movimiento | 4 | No hay `transition: all`. Las duraciones son de 120 a 180 ms con `cubic-bezier(.2,0,0,1)`, y `prefers-reduced-motion` anula transiciones y animaciones (`:106`). `animate-pulse` solo corre con `motion-safe`. Pierde un punto porque transiciona colores, no solo `transform`/`opacity`. |

**Total: 27/40 · Veredicto: Block.** La pantalla incumple el brief: una página cuya razón de ser es «fíate de nuestras cifras» publica un recuento (19.204) que no coincide con su fuente (16.886).

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | KPI «criterios de aceptación», `pantalla.html:114` (`data-kpi="acceptance_criteria_count"`) | Pone 19.204, pero el brief dice 16.886. | Poner 16.886, o revisar de dónde sale el dato y que coincida con la fuente. |
| Media | «Lo que aún no publicamos», `:114` | Promete «seis métricas» y lista cinco; además, cuatro de esas cinco no salen del brief. | Dejar solo la de las instalaciones a 30 días, que es la que da el brief, y corregir el recuento del texto. Si el PRD trae las demás, marcarlas como `[DATO REAL: …]`. |
| Media | Muro a 390 px | Unos 3.800 px de casillas antes del ritmo y de la métrica norte. | Reducir el tamaño y el hueco de las casillas en móvil (sigue siendo una casilla por caso) para que el muro no pase de un viewport y medio. |
| Media | Botones «Cambiar tema» y «Menu» de la cabecera, `:114` | Área de pulsación de 36 px. | Cambiar `p-2` por un tamaño mínimo de 44 × 44 px (`min-w-11 min-h-11`). |
| Baja | Bloque CTA final | Contenido de conversión que no está en «Qué enseña la pantalla». | Justificarlo con el PRD o reducirlo a un solo enlace de instalación. |
| Baja | Etiquetas encima de cada h2 | Tell: etiqueta en mono repetida sobre cada título. | Quitarlas, o dejar solo la del hero. |
| Baja | Enlace «Cómo medimos cada cifra ↓» | Tell: flecha añadida al final del enlace. | Quitar la flecha. |
| Baja | Pies de figura del muro y del gráfico | Unos 11 px en gris; cuesta leer la fecha y el método. | Subirlos a 13–14 px, el tamaño del texto secundario. |

## Tres problemas prioritarios

1. **KPI de criterios (`pantalla.html:114`, `acceptance_criteria_count`):** sustituir 19.204 por el 16.886 del brief, porque una cifra que no cuadra tumba la credibilidad de toda la página.
2. **«Lo que aún no publicamos» (`:114`):** quitar las cuatro métricas sin fuente y corregir «seis» para que el texto cuente las que de verdad se listan.
3. **Muro a 390 px:** compactar las casillas en móvil para que el ritmo semanal y la métrica norte aparezcan sin recorrer casi 4.000 px de mosaico.