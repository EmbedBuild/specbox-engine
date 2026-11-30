## Revisión: landing de «Propuestas» (Persuade)

**Mediciones**
- **Desbordamiento a 390 px:** el documento mide 399 px de ancho (`scrollWidth`). La captura móvil también sale de 399 px. Todo lo que sobresale está en `#lo-que-ve-tu-cliente`, así que es scroll horizontal real.
- **A 1440 px:** no hay desbordamiento.
- **Contraste**, calculado sobre los pares reales:
  - `--tinta-2` #4e5880 sobre blanco: unos 6,9:1. Sobre `--mesa`: unos 6,1:1.
  - Error #b42318 sobre #fdecea: unos 5,8:1.
  - Borde de campo #7d85a6 sobre blanco: unos 3,6:1, suficiente para un elemento que no es texto.
  - No hay placeholders.
- **Áreas de pulsación:** el JSON marca el conmutador a 40 px. Es un artefacto de la medición, que no emula pantalla táctil: `pantalla.html:129` lo sube a 44 px con `pointer:coarse`. No lo penalizo.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 3 | La pantalla es del producto. Usa el ejemplo de Taller Hermanos Ríos, el PIN, el PDF, la calculadora de retorno y las acciones de validez, PIN y revocar, y todo sale del brief. Hay marcadores `[DATO REAL]` donde no había dato (592, 596, 652). Pero hay cifras que el brief no da: los tiempos por sección 1 min 05 s, 2 min 10 s, 50 s y 20 s (477-481), las fechas, horas y dispositivos de las tres aperturas (491-493) y «Válida hasta 5/11/2026» (466). Esa fecha además ya ha pasado a día de hoy. |
| 2 | Jerarquía | 4 | La primera pantalla responde a las tres preguntas. Qué ganas está en el H1 y la entradilla (376-379). Que el cliente no necesita cuenta, también en la entradilla. Que es gratis, en `.hero__nota` (384). La hoja subrayada es la única jugada dominante y el resto está disciplinado. A 390 px, la sección del cliente, con dos móviles apilados, alarga mucho la página. |
| 3 | Tells | 1 | Cuento cuatro sin justificación en el brief: ① el rotulador amarillo con giro y radios irregulares como voz de la landing (78, 165, 400, 479); ② el borde lateral de 2 px en `.comentario` por debajo de 40rem (170, confirmado en la captura de 390); ③ animaciones de más de 300 ms (177-178); ④ una entrada desde `scale:.25` (189). El desenfoque de la cabecera fija (116) es discutible y no lo cuento. No hay eyebrows, flechas, rayas ni puntos medios. |
| 4 | Tipografía | 3 | La pareja Literata para la voz y Archivo para la interfaz es deliberada, la escala es clara, las cifras usan `tabular-nums` (171, 232, 239, 281) y no hay mayúsculas innecesarias. **Pero** la regla `:where(.texto) > * + *` (198) tiene especificidad 0 y la anula `p{margin:0}` (102). Por eso los párrafos y la lista van pegados al H2 y entre sí en «Lo que ves tú», «Lo que ve tu cliente» y «Pide acceso anticipado», como se ve en la captura de 1440. |
| 5 | Color | 4 | La paleta es tinta azul marino con neutros entonados en azul, y cada color tiene su significado: amarillo para «se frenó aquí», verde para aceptada y rojo para error o revocar. Cumple AA. Pierde un punto por el amarillo con tratamiento de rotulador (tell ①), que además se reutiliza en `::selection` (107). |
| 6 | Estados y acabado | 4 | Los tres estados del formulario están en su sitio real, ocultos (627, 632, 645-649, 655-658), y además en la vitrina (663-692). El error es inline y se puede reintentar. Hay `focus-visible` global, `:active`, `hover` solo con puntero fino y `disabled` (122-136). Las sombras tienen desplazamiento y desenfoque. Los radios son concéntricos en `.estado` y el conmutador, pero no en `.escena` y `.formulario-zona` en escritorio: 24 px de radio frente a 14 px + 40 px de padding (88-89, 96). |
| 7 | Responsive | 2 | Hay 9 px de scroll horizontal a 390 px, medido y visible en la captura. La causa probable es la fila de pestañas con `nowrap` (290), que infla el min-content de `.movil` (su ancho es un porcentaje) dentro de una pista de grid `auto` (208). Lo demás se adapta bien: el panel con container query (260-266), los móviles apilados y la cabecera, que conserva el botón de acción. |
| 8 | Movimiento | 2 | Hay animación en la carga: `barrido` dura 0,7 s con `ease-in-out` (177) y `aparece` dura 0,4 s con 1,2 s de retraso y anima `filter: blur` (178, 181). También anima `filter` en `.aparece` (183, 188), y el icono de éxito entra desde `scale:.25` (189). No hay `transition: all` y se respeta `prefers-reduced-motion` (176, 192-194). |

**Total: 23/40 · Veredicto: Block.** La página desborda a 390 px, y el brief exige que funcione a ese ancho sin scroll horizontal.

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `#lo-que-ve-tu-cliente`, `.dos-col` (208) y `.pestanas` (290) | El documento mide 399 px a 390 px de ancho: scroll horizontal. | Fijar una pista que pueda encoger con `.dos-col{grid-template-columns:minmax(0,1fr)}` en la base, o poner `min-width:0` en `.dos-col > *`. Después, volver a medir. |
| Media | Panel, líneas 466, 477-481 y 491-493 | Hay tiempos por sección, fechas, horas, dispositivos y una validez que no salen del brief. La validez, además, ya ha vencido. | Mantener solo lo que da el brief (3 aperturas, 9 min, 4 min 35 s en Inversión, 4.800 €) y mostrar el resto como `[DATO REAL: …]`, o pedir que esos datos se añadan al brief. |
| Media | Línea 198 (`:where(.texto) > * + *`) | Especificidad 0: `p{margin:0}` la anula y los bloques de texto quedan sin ritmo vertical (captura de 1440, columnas de texto de tres secciones). | Cambiarla por `.texto > * + *`. |
| Media | Líneas 176-181 | Animaciones en la carga de 700 ms con `ease-in-out` y de 400 ms con `blur` y 1,2 s de retraso. | Quitarlas y dejar el subrayado y el comentario ya pintados, o reducirlas a menos de 250 ms con `ease-out`, usando solo `opacity` y `transform`. |
| Baja | `.comentario` por debajo de 40rem (170) | Borde lateral de color de 2 px (tell). | Usar en móvil el mismo trazo horizontal corto que en escritorio (174), o ningún borde. |
| Baja | Líneas 183-189 | `@starting-style` anima desde `scale:.25` y con `filter: blur`. | Empezar desde `scale:.95` y animar solo `opacity` y `translate`. |
| Baja | `.fluor::before` (165) | El rotulador con giro y radios irregulares es el tell «papel con rotulador amarillo». | Conservar el amarillo como significado de «se frenó aquí», pero quitar `rotate` y los radios irregulares. |
| Baja | `.escena` y `.formulario-zona` desde 47rem (88-89, 96) | Radios no concéntricos: 24 px por fuera, frente a 14 px por dentro + 40 px de padding. | Aplicar también en escritorio la fórmula que ya se usa en móvil: `--r-escena: calc(var(--r-objeto) + var(--pad-escena))`. |

## Tres problemas prioritarios

1. **Desbordamiento a 390 px** (`pantalla.html:208`, sección `#lo-que-ve-tu-cliente`): con `grid-template-columns:minmax(0,1fr)` en `.dos-col` desaparece el scroll horizontal y se levanta el Block.
2. **Cifras sin fuente en el panel** (`pantalla.html:466`, `477-481` y `491-493`): hay que dejar solo los datos del brief y marcar como `[DATO REAL]` los tiempos por sección, las aperturas y la validez.
3. **Ritmo vertical anulado** (`pantalla.html:198`): cambiar `:where(.texto) > * + *` por `.texto > * + *` devuelve el espacio entre el título y los párrafos en tres secciones.