# Rúbrica de revisión de una pantalla

La usan quienes revisan un diseño: la crítica de candidatos de Stitch o Claude Design en `/plan` y la
verificación de pantallas implementadas en `/implement`. Desde US-133 la revisión es una lista de
comprobación (la del brief y los puntos fijos) y el veredicto sale de ella.

El revisor tiene que ser **un subagente aislado**, que no vea el razonamiento de quien diseñó.
Recibe:
- el brief;
- la pantalla (HTML o captura);
- las capturas reales a 1440 y 390 px;
- las mediciones.

Es la misma rúbrica de 8 criterios de la prueba UC-9001. El pulido medible (make-interfaces-feel-better
y emil-design-eng) está dentro del criterio 6 y del 8: no hay una pasada de pulido aparte. Fuentes en
[../THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## Mediciones antes de opinar

Lo que más puntos movió en la prueba fue una medición, no una opinión. Antes de puntuar:

- **Desbordamiento:** `scrollWidth` del documento a 390 px y a 1440 px, y los elementos que
  sobresalen. Un `scrollWidth` mayor que el ancho es scroll horizontal, salvo que lo que sobra esté
  recortado y oculto.
- **Capturas de página completa** a los dos anchos. Si la pantalla va en un iframe, la ventana tiene
  que ser más alta que el iframe, porque Chrome no pinta lo que queda fuera.
- **Contraste WCAG** de los pares reales: cuerpo, secundario, placeholder, chips, botones y texto
  sobre fondos de estado.
- **Tells:** `verify` ya cuenta los que se miden (`marcas`, con su R-NN y aviso de plantilla a partir
  de 3; UC-14102). El revisor recorre [defaults.md](defaults.md) para los de `sin_detector` y cita la
  línea de cada uno. Lo que el brief pide (`pedidas`) no cuenta.

## Los 8 criterios

Cada punto de la lista comprueba uno de estos criterios, y la nota de cada uno (de 0 a 5) sale de sus
puntos: ver «Veredicto».

1. **Especificidad.** ¿Está pensada para este producto, este usuario y estos datos, o serviría para
   cualquiera? ¿La copy es del producto? **Una cifra, fila o función que no sale del brief ni del PRD
   es un defecto de este criterio.**
2. **Jerarquía.** ¿Responde en segundos a las tres preguntas del brief? (En Persuade: en menos de un
   minuto.) ¿La densidad es la adecuada para la superficie?
3. **Tells.** Cuántos de [defaults.md](defaults.md) aparecen sin que el brief los justifique (las
   `marcas` de `verify` más los que el revisor ve de `sin_detector`): 5 si no hay ninguno, 0 si hay
   cinco o más.
4. **Tipografía.** Elección deliberada, escala clara, medida de línea, `tabular-nums` en cifras y sin
   mayúsculas innecesarias.
5. **Color.** Paleta comprometida y coherente, un color por significado, neutros entonados y contraste
   AA en cuerpo y placeholders.
6. **Estados y acabado.**
   - Estados: vacío que enseña qué hacer, skeleton (no spinner) y error inline con recuperación, **en
     su sitio real** y no solo en una vitrina.
   - Controles: `hover`, `focus-visible`, `:active` y `disabled` definidos, y acciones conectadas.
   - Pulido medible: áreas de pulsación de al menos 44 px en táctil y 40 px en escritorio; radios
     concéntricos (exterior = interior + padding); sombras con desplazamiento y desenfoque.
7. **Responsive.** A 390 px, sin scroll horizontal (medido). La tabla se reconvierte con sentido y la
   navegación es usable. En Operate, la lista antes que un resumen largo.
8. **Movimiento.**
   - Solo `transform` y `opacity`, nunca `transition: all`.
   - Menos de 300 ms, con `ease-out` en las respuestas al usuario y nunca `ease-in`.
   - Sin animación en la carga ni en interacciones de alta frecuencia; nada desde `scale(0)`.
   - `prefers-reduced-motion` respetado, también en los bucles.

## Puntos fijos

Cada pantalla se revisa con una lista de comprobación (US-133): los puntos que salen de su brief
(sección «Lista de comprobación», ver [brief.md](brief.md)) más estos puntos fijos de su plataforma,
que no se escriben en el brief. `scripts/checklist.mjs` lee esta tabla y arma la lista completa.

- **Con regla:** el punto lo decide la medición de `verify.mjs` (web) o de `flutter-rules.mjs`
  (Flutter), no el revisor. Cumple si la regla no tiene hallazgos sin justificar por el brief.
- **Sin regla (—):** lo juzga el revisor, con la zona de la captura que lo justifica.
- **Esencial:** si no se cumple, la pantalla incumple el brief o está rota.

| Punto | Plataforma | Criterio | Esencial | Regla | Qué se comprueba |
|---|---|---|---|---|---|
| F-01 | web | 7 | sí | desbordamiento | Sin scroll horizontal a 1440, 1024, 768, 390 ni 320 px: nada sobresale del ancho sin estar recortado |
| F-02 | web | 3 | no | texto-degradado | Ningún texto pintado con un degradado |
| F-03 | web | 3 | no | borde-lateral | Ninguna tarjeta con una franja de color en un solo lado |
| F-04 | web | 3 | no | eyebrow | Ningún rótulo en mayúsculas espaciadas encima de un título |
| F-05 | web | 8 | no | transition-all | Ninguna transición sobre `all` |
| F-06 | web, flutter | 3 | no | emoji-icono | Ningún emoji haciendo de icono |
| F-07 | web | 5 | no | contraste | Contraste AA en cuerpo, secundario, placeholders, chips y botones |
| F-08 | web, flutter | 6 | no | area-pulsacion | Áreas de pulsación de al menos 44 px en táctil y 40 px en escritorio (48 dp en Flutter) |
| F-09 | web | 4 | no | cifras-tabulares | Cifras alineadas con `tabular-nums` en tablas y series |
| F-10 | web | 6 | no | estados-controles | Los controles tienen `:active`, `:focus-visible` y `:disabled` |
| F-11 | web, flutter | 8 | no | movimiento-reducido | `prefers-reduced-motion` (o la opción del sistema) respetado, también en los bucles |
| F-12 | flutter | 4 | no | escala-texto | El texto respeta el tamaño que elige la persona en el sistema |
| F-13 | flutter | 8 | no | movimiento | Respuestas al usuario de menos de 300 ms, sin `easeIn` ni movimiento decorativo |
| F-14 | flutter | 5 | no | material3 | El tema usa Material 3 |
| F-15 | web, flutter | 1 | sí | — | Cada cifra, fila, nombre y función de la pantalla sale del brief o del PRD |
| F-16 | web | 6 | no | — | El foco se ve al navegar con el teclado |
| F-17 | web, flutter | 2 | no | — | Los elementos de una misma fila o columna están en su eje |
| F-18 | web, flutter | 7 | no | — | Ningún texto queda cortado sin forma de leerlo entero |
| F-19 | web, flutter | 4 | no | — | La escala tipográfica es clara: cada nivel se distingue del siguiente |
| F-20 | web, flutter | 5 | no | — | Un color por significado: el mismo estado tiene el mismo color en toda la pantalla |
| F-21 | web | 6 | no | accesibilidad | Sin fallos de accesibilidad graves ni críticos según la herramienta del proyecto (axe-core) |

F-21 (UC-13403) solo se mide si el proyecto tiene axe-core (o `verify --axe`). Sin él, `verify` dice
«accesibilidad sin medir» y `verdict.mjs` lo cuenta como «no aplica»: ni suma ni resta.

## Veredicto

El revisor no lo escribe: lo calcula `scripts/verdict.mjs` con la lista de la pantalla (los puntos del
brief y los fijos de su plataforma), la medición de `verify.mjs` y el código. El mismo fichero da
siempre el mismo veredicto, y lo que escriba el revisor como veredicto o total no cuenta.

**Resultado de cada punto.**
- **Con regla:** lo decide la medición. No cumple si su regla tiene hallazgos, salvo que el revisor lo
  marque «no aplica» citando entre «» la frase del brief que pide lo señalado: entonces el hallazgo
  está justificado. El desbordamiento (esencial) no se justifica. Sin medición, lo marca el revisor y
  cuenta por su criterio, como los demás puntos.
- **Sin regla:** lo que marque el revisor. Un «no cumple» sin una zona válida (con su ancho) queda
  **sin justificar** y no cuenta, igual que un «no aplica» sin motivo. Un punto que no aparece queda
  **sin revisar**, y también un punto esencial marcado «no aplica»: un punto esencial siempre aplica.

**Veredicto.**
- **Block:** no cumple un punto esencial.
- **Needs changes:** no cumple un punto de tarea (criterios 1, 2, 6 y 7) o una regla medida tiene un
  hallazgo que el brief no justifica.
- **Approve:** en los demás casos.
- **Sin veredicto:** un punto esencial queda sin revisar. La revisión se repite; en modo bloqueante, la
  puerta de diseño no deja pasar la pantalla así.

**Notas.** La de cada criterio sale de sus puntos: `round(5 × cumple / (cumple + no cumple))`, o 5 si
no tiene ninguno evaluado. Total sobre 40; **tarea** (criterios 1, 2, 6 y 7) y **estética** (3, 4, 5
y 8) sobre 20 cada una. La estética da nota, pero no mueve el veredicto. Las observaciones no cambian
ni el veredicto ni las notas.

```bash
node <skill>/scripts/verdict.mjs --review <revisión.md> --brief <brief.md> \
  --verify <pantalla-verify.json> --code <pantalla.html> [--platform flutter] [--out veredicto.json]
```

Escribe `Total: N/40 · Tarea: a/20 · Estética: b/20 · Veredicto: X` (la línea que lee la puerta de
diseño) y el JSON con `fallan`, `sin_justificar`, `sin_revisar`, `cumple_sin_zona` y `observaciones`.

## Formato de la revisión

```markdown
## Lista de comprobación
| Punto | Resultado | Ancho | Zona | Por qué |
| C-01 | cumple | 1440 | 40,180,880,420 | Quien falta por verificar se ve arriba, con su box |
| C-05 | no cumple | 390 | `#lista .fila` | La fila no dice el box |
| F-16 | no aplica | — | — | La pantalla no tiene controles de teclado |

## Observaciones
- Lo que se ve fuera de la lista. No cambia el veredicto ni las notas.

## Tres problemas prioritarios
1. Los tres puntos que no cumplen y que más subirían la pantalla, cada uno con su zona.
```

- **Una fila por punto** de la lista completa, en su orden.
- **Resultado:** `cumple`, `no cumple` o `no aplica`.
- **Ancho:** el de la captura donde se ve (1440 o 390; en Flutter, 390 u 820).
- **Zona:** un rectángulo `x,y,ancho,alto` en píxeles de esa captura, o un selector entre comillas
  invertidas cuyo `#id` o `.clase` está en el código. Va en «cumple» y en «no cumple».
- **Por qué:** una frase. «no aplica» siempre lleva su motivo.
- **Puntos con regla:** los decide la medición. El revisor la confirma en la captura o, si el brief
  justifica el hallazgo, marca «no aplica» y cita la frase del brief entre «».

Cada punto que no cumple se puede arreglar en una sola ronda: concreto, con su zona y sin proponer un
rediseño.

## La ronda de corrección

- **Una sola ronda.** Después se vuelve a medir y capturar.
- **No se inventan datos para cumplir un defecto.** Si arreglarlo exige un dato que el brief o el PRD
  no dan, la pantalla lo muestra como pendiente (`[DATO REAL: …]`) y se avisa. En la prueba, el
  diseñador inventó un participante y unos recuentos de filtro para satisfacer la crítica, y los
  revisores lo penalizaron.
- Si quien corrige no está de acuerdo con un defecto, puede no aplicarlo, pero tiene que dejar escrito
  por qué.
- La verificación siguiente señala como defecto cualquier cifra o elemento nuevo sin fuente.
