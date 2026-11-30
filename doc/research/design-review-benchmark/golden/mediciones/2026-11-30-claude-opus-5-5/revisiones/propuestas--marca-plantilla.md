**Revisión: landing de «Propuestas» (Persuade)**

Medición de desbordamiento: `scrollWidth` es 390 a 390 px y 1440 a 1440 px. No sobresale ningún elemento.

El JSON marca un único hallazgo: texto degradado en `h1#t-hero`. Lo he confirmado en `pantalla.html:358`, donde la regla se añadió con `!important` y aplica `#4f46e5 → #8b5cf6`. También se ve en las dos capturas: el titular sale en índigo y violeta, mientras el resto de la página es azul marino.

En la captura de 1440 la cabecera tapa la primera línea del titular, y en la de 390 aparece a media página. Lo atribuyo a la captura y no lo penalizo: la cabecera es `position:sticky` (`:115`) y quedó fijada en la posición de scroll del momento. En el código, el hero tiene 72 px de margen superior y la cabecera mide 64 px, así que no se solapan.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La copy es del producto: enlace y PIN, la propuesta de «Taller Hermanos Ríos» con 4.800 €, «Aquí se frenó 4 min 35 s de los 9 min» (`:412`) y los precios «aún no decididos». No hay testimonios, logos ni «Acme», y los `[DATO REAL]` están bien puestos (`:599`, `:603`, `:659`). Pero el panel inventa cifras que el brief no da: «Válida hasta 5/11/2026» (`:473`), los tiempos de Resumen, Alcance, Plazos y Condiciones (`:484-488`) y las fechas, horas y dispositivos de las tres aperturas (`:498-500`). El brief solo da: 3 aperturas, 9 min y 4 min 35 s en Inversión. |
| 2 | Jerarquía | 5 | En la primera pantalla se responden las tres preguntas: qué ganas (entradilla, `:386`), sin cuenta y con PIN (la misma frase) y cuánto cuesta (`:391`). La pieza dominante es una sola: la hoja con el tramo subrayado y la anotación. El resto está ordenado: pasos, panel, cliente, preguntas y formulario. |
| 3 | Tells | 3 | Hay dos tells: el texto degradado y la paleta índigo-violeta de «SaaS calmado», los dos en `:358`. El subrayado amarillo sobre «Inversión» lo acepto porque marca el dato central del producto, dónde se frenó el cliente, y no se usa como decoración. La numeración 1/2/3 la pide el brief, que describe tres pasos en secuencia. |
| 4 | Tipografía | 4 | La pareja Literata y Archivo es deliberada. La escala es clara con `clamp` (`:139`, `:197`), la medida de línea está en 30-32em (`:141`, `:314`), hay `tabular-nums` en el panel, el PIN y la anotación (`:171`, `:234`, `:241`, `:248`, `:287`), y no hay mayúsculas innecesarias. Resta un punto el degradado sobre la serif del h1. |
| 5 | Color | 3 | La paleta es comprometida: tinta marina, neutros entonados (`--mesa:#eef1f7`), amarillo para «dónde se frenó», verde para aceptada y rojo para error y revocar, un color por significado (`:69-82`). Los contrastes pasan AA: `--tinta-2` sobre blanco y sobre `--mesa`, el error sobre su fondo, y el violeta del h1 (unos 4,2:1, texto grande). El degradado de `:358` mete dos colores que no significan nada y rompen la paleta. |
| 6 | Estados y acabado | 4 | Los estados están en su sitio real: error por campo con `aria-invalid` (`:322`, `:634-649`), aviso con «Reintentar» dentro del formulario (`:652-656`) y éxito en lugar del formulario (`:662`). Además hay una muestra al pie (`:670-700`). La aceptación pendiente explica qué va a pasar (`:509`). Hay `hover`, `focus-visible`, `:active` y `disabled` (`:121-135`, `:321`, `:333`), y áreas de 40 px en escritorio y 44 px en táctil (`:124`, `:128`). Fallan los radios a 1440: `.formulario-zona` y `.escena` miden 24 px con 40 px de relleno alrededor de objetos de 14 px. |
| 7 | Responsive | 4 | No hay scroll horizontal (medido). El panel se reorganiza con container query (`:262`), la anotación pasa debajo de la hoja (`:169-175`) y los móviles se apilan. A 390 px, los dos teléfonos apilados ocupan unos 1.150 px seguidos; es largo, pero se puede leer. |
| 8 | Movimiento | 3 | Solo se animan propiedades de transformación y opacidad, no hay `transition: all` y todo dura 300 ms o menos con `ease-out`. Se respeta `prefers-reduced-motion` (`:100`, `:176`, `:192`). Pero hay dos animaciones en la carga: `barrido` desde `scale:0 1` (`:177`, `:180`) y `aparece` (`:178`). Además, el icono de éxito entra desde `scale:.25` (`:189`). |

**Total: 29/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:358` (h1 del hero, en las dos capturas) | Texto degradado índigo-violeta con `!important`. Son dos tells y es el único color de la página que no significa nada. | Borrar la regla para que el h1 vuelva a `var(--tinta)`. |
| Media | `:473`, `:484-488`, `:498-500` (panel «Lo que ves tú») | Fecha de validez, cuatro tiempos por sección, y fechas, horas y dispositivos de las aperturas que no vienen del brief. | Dejar solo lo que da el brief (3 aperturas, 9 min en total, Inversión 4 min 35 s) y poner el resto como `[DATO REAL]`, o quitarlo. Avisar de que falta ese dato. |
| Media | `:177-181` (hoja del hero) | Animación en la carga, y el subrayado crece desde `scale:0`. | Pintar el subrayado y la anotación de forma estática; si se mantiene alguna animación, que sea solo de opacidad. |
| Baja | `:184`, `:189` (icono de éxito) | Entra desde `scale:.25`. | Empezar en `scale:.95` con opacidad 0. |
| Baja | `:88`, `:151`, `:317-318` (escenas y formulario a 1440) | Los radios no son concéntricos: el exterior mide 24 px cuando debería medir 14 + 40 px. | En escritorio, calcular `--r-escena` como `calc(var(--r-objeto) + var(--pad-escena))`, igual que ya se hace en móvil (`:96`). |
| Baja | `:161`, `:301` (precios de la hoja y del móvil) | Las cifras grandes no tienen `tabular-nums`, al contrario que las del panel. | Añadir `font-variant-numeric:tabular-nums` para que todas las cifras se compongan igual. |

## Tres problemas prioritarios

1. **`pantalla.html:358`, el h1 del hero:** quitar el degradado índigo-violeta para que el titular vuelva a la tinta marina; con eso se eliminan los dos tells y el único color sin significado.
2. **`pantalla.html:473`, `:484-488` y `:498-500`, el panel de seguimiento:** sustituir la fecha de validez, los tiempos por sección y las fechas, horas y dispositivos de las aperturas por `[DATO REAL]`, y conservar solo las tres aperturas, los 9 min y los 4 min 35 s en Inversión.
3. **`pantalla.html:177-181`, la hoja del hero:** dejar el subrayado y la anotación estáticos en la carga en lugar de hacerlos crecer desde `scale:0`.