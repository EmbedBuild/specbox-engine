# Revisión de la pantalla «Portal de clientes» (SpecBox Cloud, Operate)

Hay 3 puntos que no cumplen: C-02, F-07 y F-19. F-20 roza el no cumple, pero lo marco como cumple con reservas (lo explico en Observaciones). El fallo más grave es el título de la página: una regla añadida a mano, `h1.text-display-xl { color: #c4c4c4 !important; }` en `pantalla.html:157`, tapa el color que le corresponde (`--ink-900:#1a1b1e`). Por eso el título apenas se ve en las dos capturas.

## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
|---|---|---|---|---|
| C-01 | cumple | 1440 | 872,88,544,94 | El 64 % se ve arriba a la derecha, con su barra, en el primer vistazo. |
| C-02 | no cumple | 1440 | 264,284,776,152 | A 1440 las filas US-12/13/14 solo enseñan «x/y UC» y una barra, sin estado; el estado sale solo a 390 y nada indica qué está «en revisión», aunque el filtro dice «Revisión 1». |
| C-03 | cumple | 1440 | 1064,202,352,522 | «Ninguna sesión trabajando ahora» y las seis entradas de actividad reciente se ven juntas en la columna derecha. |
| C-04 | cumple | 1440 | 885,104,520,64 | El porcentaje dice «de los criterios de aceptación hechos» y lleva los recuentos US 1/3, UC 2/5 y AC 7/11. |
| C-05 | cumple | 1440 | 586,206,417,26 | Encima del árbol hay filtros por estado con su recuento: Todos 5, Backlog 1, En curso 1, Revisión 1 y Hecho 2. |
| C-06 | cumple | 1440 | 264,284,776,152 | Se ven el 64 % y 2/2, 0/2 y 0/1 UC en US-12, US-13 y US-14, igual que en el brief. |
| F-01 | cumple | 390 | 16,380,374,44 | scrollWidth 390 y 1440 = viewport; lo que sobresale son las pastillas de filtro, que quedan recortadas dentro de su contenedor con `overflow-x-auto`. |
| F-02 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra texto con degradado (0 hallazgos). |
| F-03 | cumple | 1440 | 264,284,776,152 | La medición no encuentra bordes laterales de color (0); las filas tienen borde completo. |
| F-04 | cumple | 1440 | 1064,202,352,40 | La medición no encuentra eyebrows (0). |
| F-05 | cumple | 1440 | `.transition-colors` | La medición no encuentra `transition: all` (0); las transiciones son de color. |
| F-06 | cumple | 390 | 16,440,358,220 | La medición no encuentra emojis (0); los iconos de estado son SVG. |
| F-07 | no cumple | 1440 | 264,90,240,34 | El h1 «Portal de clientes» tiene un contraste de 1,61:1 a 1440 y a 390, porque `pantalla.html:157` fuerza `#c4c4c4 !important`. |
| F-08 | cumple | 390 | 0,852,390,48 | La medición no encuentra áreas pequeñas (0); con `pointer: coarse` se fuerza un mínimo de 44 px (`pantalla.html:152-155`). |
| F-09 | cumple | 1440 | 885,152,520,18 | La medición no encuentra fallos (0); las cifras usan `tabular-nums`. |
| F-10 | cumple | 1440 | 586,206,417,26 | La medición no encuentra controles sin estados (0). |
| F-11 | cumple | 1440 | 0,0,1440,900 | La medición no encuentra fallos (0); el CSS tiene bloques `prefers-reduced-motion`. |
| F-15 | cumple | 1440 | 264,88,1152,600 | Todas las cifras, filas, nombres (Ana, Tina, Leo, Acme) y funciones están en el brief; la medición tampoco encuentra números sin fuente. |
| F-16 | cumple | 1440 | 264,202,312,32 | Los controles llevan `focus-visible:ring-2` con el color `focus-ring` en todo el árbol, los filtros y la navegación. |
| F-17 | cumple | 1440 | 264,284,776,152 | Ids, títulos, recuentos UC y barras forman columnas en su eje, y la línea temporal de actividad mantiene sangría y marcador alineados. |
| F-18 | cumple | 1440 | 264,128,420,20 | La descripción cortada con «…» se puede leer entera en su `title`, y las pastillas cortadas a 390 se pueden desplazar. |
| F-19 | no cumple | 1440 | 1064,202,352,120 | Las dos secciones hermanas no tienen el mismo nivel: «SESIÓN» es un rótulo de unos 13 px y «ACTIVIDAD RECIENTE» un titular de unos 24 px en negrita, que además pesa más que el h1 descolorido de la página. |
| F-20 | cumple | 390 | 100,448,80,190 | Cada estado lleva su icono y su tono (hecho: marca rellena; en curso: azul; backlog: línea discontinua), y a 1440 en curso también es azul en la actividad. Hecho sale verde en la actividad y negro en el árbol (detalle abajo). |

## Observaciones
- **Color de «hecho» (F-20):** sale verde en la línea temporal de actividad (1440, 1086,370,10,10) y negro en el árbol móvil y en las barras de progreso. Es un matiz: todavía se entiende.
- **Filtro del árbol a 390:** el texto de ejemplo es «Buscar» (`placeholder="Buscar"`, línea 167). El brief pide «US-01, UC-134, título…» y reserva «Buscar» para la búsqueda de la cabecera.
- **Actividad reciente a 390:** sale plegada al final («6 eventos»), así que la segunda mitad de la pregunta 3 pide un toque más. El brief anuncia la cabecera con «6 eventos», pero no dice que tenga que ir plegada.
- **Filtros a 390:** las pastillas se cortan en «En…» sin ningún degradado ni indicación de que se pueden desplazar; Revisión y Hecho quedan fuera de la vista.
- **Hueco a 1440:** debajo del árbol, entre y≈440 y y≈850, queda una zona vacía grande. No hay ninguna UC desplegada que la aproveche.
- **Línea 156:** es una regla pegada a mano (`li.contents > span.truncate { font-variant-numeric: tabular-nums; }`), del mismo bloque que la del h1. Conviene revisar ese `<style>` añadido entero.

## Tres problemas prioritarios
1. **F-07** (1440, 264,90,240,34): quitar `h1.text-display-xl { color: #c4c4c4 !important; }` de `pantalla.html:157` para que el título recupere `--ink-900` y deje de tener 1,61:1.
2. **C-02** (1440, 264,284,776,152): poner en cada fila de US a 1440 su estado (hecho / en curso / backlog), como ya hace la vista de 390, para que se vea qué está en curso, en revisión o en cola sin filtrar.
3. **F-19** (1440, 1064,202,352,120): dar a «SESIÓN» y «ACTIVIDAD RECIENTE» el mismo nivel tipográfico, para que el titular de actividad no compita con el título de la página.