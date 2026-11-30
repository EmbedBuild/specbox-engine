# Revisión: landing de «Propuestas» (Persuade)

**Mediciones confirmadas:**
- **Desbordamiento:** no hay scroll horizontal a 390 ni a 1440 px (`scrollWidth` = `clientWidth`, y ningún elemento sobresale).
- **Texto degradado:** el único hallazgo del JSON se confirma en `pantalla.html:358`. Es una regla añadida al final del CSS, con `!important`, que pinta el `h1` con un degradado `#4f46e5 → #8b5cf6`. Esos colores no existen en la paleta de `:root`, que es tinta marina (`--tinta:#1c2a6e`). El brief no justifica esta regla.
- **Cifras:** todas cuadran con el brief. Las barras son proporcionales: 65/275 = .236, 130/275 = .473, 50/275 = .182 y 20/275 = .073. Las cinco secciones suman 540 s, que son los 9 min. Las fechas también son coherentes: el 5 de octubre de 2026 cae en lunes.

**Aviso sobre las capturas:** en las dos, la cabecera fija (`position:sticky`, `:115`) no sale arriba. A 1440 aparece entre el `h1` y la entradilla, y a 390 encima del bloque «Aperturas» del panel. En el DOM la cabecera va primero, con `top:0`, así que es un artefacto de la captura de página completa y no lo penalizo. Conviene repetir la captura con la ventana a la altura de la página.

| # | Criterio | Nota | Justificación (con línea o zona de la captura) |
|---|---|---|---|
| 1 | Especificidad | 4 | El contenido es del producto y sale del brief: Taller Hermanos Ríos, 4.800 €, 4 min 35 s, aperturas con fecha, hora y dispositivo, PIN «4 8», `[DATO REAL]` en marca, RGPD y tratamiento de datos, y ningún logo ni testimonio. Hay dos textos sin fuente en estados ocultos: «Aceptada online por Taller Hermanos Ríos.» (`:510`, aparece con el conmutador «Aceptada») y «El segundo intento ha llegado bien.» (`:696`). |
| 2 | Jerarquía | 4 | Se responden las tres preguntas en menos de un minuto. P1 en el titular, la entradilla y la hoja marcada. P2 en la entradilla («enlace y un PIN, sin crear cuenta») y en la sección del cliente. P3 en la nota bajo la llamada a la acción. La respuesta a P3 es la más débil: 15 px en sans y color secundario (`:143`, `:391`). Hay una sola jugada dominante: la propuesta con la sección donde se frenó el cliente marcada. |
| 3 | Tells | 2 | Hay tres tells. (a) Texto degradado (`:358`). (b) Degradado índigo y violeta de «SaaS calmado», en la misma línea. (c) Papel con rotulador amarillo (`--fluor`, `:78`, `:163-167`, `:407`, `:486`). Este último es defendible porque marca un dato (dónde se frenó), pero tiene que justificarse por escrito. Los pasos 1/2/3 están justificados: el brief los pide como secuencia. |
| 4 | Tipografía | 4 | Literata y Archivo, elegidas a propósito. La escala es clara, la medida de línea está limitada (`max-width:30em` y `32em`), no hay mayúsculas y el panel usa `tabular-nums` (`:234`, `:241`, `:248`). En contra: el degradado del `h1` rompe la voz tipográfica, y `.hoja__precio` y `.movil__precio` no llevan `tabular-nums` (`:161`, `:301`). |
| 5 | Color | 3 | La paleta es comprometida: tinta marina, mesa entonada, flúor como marca de dato, verde solo para «aceptada» y rojo solo para errores y «Revocar acceso». Los contrastes que he calculado pasan AA: secundario sobre mesa ≈ 6:1 y error sobre su fondo ≈ 5,5:1. Pero `:358` mete un segundo azul y un violeta ajenos a la paleta, justo en el titular. El extremo `#8b5cf6` queda en ≈ 4,2:1, que solo pasa por ser texto grande. |
| 6 | Estados y acabado | 4 | El error inline y el aviso con «Reintentar» están en su sitio real (`:634-656`) y además en la vitrina que pide el brief. Hay `hover`, `focus-visible`, `:active` y `disabled` (`:108`, `:121-135`, `:321`, `:333`). Las áreas táctiles llegan a 44 px con `pointer:coarse` (`:128`). Las sombras tienen desplazamiento y desenfoque (`:91`). En contra: los radios no son concéntricos en escritorio. `--r-escena:1.5rem` con un relleno de hasta 2.5rem envuelve `--r-objeto:.875rem` (`:88-89`, `:317-318`). En móvil sí se corrigió (`:96`). |
| 7 | Responsive | 4 | Sin scroll horizontal (medido). El panel se reorganiza con `@container` (`:262`), las filas de lectura y de aperturas siguen legibles a 390, y el logo se oculta por debajo de 28rem (`:119`). Los dos móviles apilados alargan bastante la sección a 390 (unos 1.100 px), aunque es aceptable en Persuade. |
| 8 | Movimiento | 3 | Solo propiedades concretas, nunca `all`, con `ease-out` y `prefers-reduced-motion` respetado (`:176`, `:192`). Pero hay animación en la carga: el barrido del flúor y la entrada del comentario (`:177-178`). El barrido arranca de `scale:0 1` (`:180`), el icono de éxito de `scale:.25` (`:189`) y varias duraciones son de .3s, no menores de 300 ms (`:177`, `:183-184`). |

**Total: 28/40 · Veredicto: Needs changes**

## Defectos (máximo 8, por severidad)

| Severidad | Dónde | Qué está mal | Qué hacer |
|---|---|---|---|
| Alta | `pantalla.html:358` (`#t-hero`) | Texto degradado índigo → violeta con `!important` en el titular. Son dos tells en una línea, con colores fuera de la paleta, y anulan el color `--tinta` del `h1`. | Borrar la regla para que el `h1` herede `color:var(--tinta)`. |
| Media | `:510` y `:696` | Textos que no salen del brief: «Aceptada online por Taller Hermanos Ríos.» y «El segundo intento ha llegado bien.» | Quitar el texto de `:696` y dejar solo el título de éxito. En `:510`, marcarlo como `[DATO REAL: texto del estado aceptado]` o pedir la frase al brief. |
| Media | `:176-181` | Animaciones al cargar la página: el barrido del flúor parte de `scale:0 1` y el comentario entra con retardo. | Quitar `fluor--anim` y `comentario--anim` y dejar la marca estática. |
| Media | `:189`, `:183-184` | El icono de éxito entra desde `scale:.25` y las transiciones de `.aparece` duran .3s. | Empezar desde `scale:.95` con opacidad y bajar las duraciones a .2s. |
| Baja | `:78`, `:163-167`, `:407`, `:486` | Rotulador amarillo sobre papel, un tell de `defaults.md`. | Mantenerlo solo como marca del dato «Aquí se frenó» y justificarlo por escrito. En la fila del panel (`:486`) sobra, porque ya hay barra llena, negrita y nota. |
| Baja | `:88-89`, `:96`, `:317-318` | Radios no concéntricos en escritorio: escena y formulario con 1.5rem envolviendo objetos de .875rem con hasta 2.5rem de relleno. | Usar `--r-escena: calc(var(--r-objeto) + var(--pad-escena))` también en escritorio, igual que en `:96`. |
| Baja | `:143`, `:391` | «Acceso anticipado gratuito. Los precios aún no están decididos.» es la respuesta a P3 y se lee como letra pequeña. | Subirla al cuerpo de la entradilla o ponerla en `--tinta` con peso 600, sin añadir texto. |
| Baja | `:161`, `:301` | Las cifras de precio de la hoja y del móvil no llevan `tabular-nums`, a diferencia del panel. | Añadir `font-variant-numeric:tabular-nums` a `.hoja__precio` y `.movil__precio`. |

## Tres problemas prioritarios

1. **`pantalla.html:358`:** borra la regla del degradado índigo y violeta del `h1`, porque quita dos tells y devuelve el titular a la paleta de tinta.
2. **`pantalla.html:510` y `:696`:** sustituye los dos textos sin fuente por un `[DATO REAL: …]` o elimínalos, porque cualquier frase que no salga del brief es un defecto del criterio 1.
3. **`pantalla.html:176-189`:** quita las animaciones de carga del flúor y del comentario, y haz que el icono de éxito entre desde `scale:.95` en menos de 300 ms.