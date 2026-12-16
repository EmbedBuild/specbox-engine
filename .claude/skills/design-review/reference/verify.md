# Verificar una pantalla

`/design-review verify <pantalla>` mira el resultado, no la intención: mide la pantalla en un navegador
real y aplica reglas que no dependen de opinión. En la prueba UC-9001 lo que más puntos movió fue una
medición: el `scrollWidth` a 390 px.

**Sin revisor aislado (UC-14903, 6.53.0).** Hasta la 6.52.0 la pantalla pasaba además por un revisor en
un subagente. Se retiró: su tercera medición no cumplió la regla de la sección 5 (falsas alarmas en 9
de 12 pantallas limpias) y costaba más llamadas de las que ahorraba. El veredicto sale solo de lo
medido, y el juicio visual de lo que no se mide queda en la aceptación de la persona.

Sirve para una pantalla implementada (lo llama `/implement`) y para un candidato en HTML de Stitch o
Claude Design. En una app Flutter, las capturas salen de las pruebas de widgets y las reglas se leen
en el código Dart: ver [flutter.md](flutter.md).

## 1. Medir

El script vive junto a esta skill, en `scripts/verify.mjs` (con la instalación global,
`~/.claude/skills/design-review/scripts/verify.mjs`). Se ejecuta **desde la raíz del proyecto**, para
que use el Playwright que el proyecto ya tiene para sus e2e:

```bash
node <skill>/scripts/verify.mjs <URL o fichero.html> \
  --out doc/design/{feature}/verify --name {pantalla} --format jpeg \
  --brief doc/design/{feature}/{pantalla}.brief.md
```

- **Interacciones (UC-13404):** con `--brief`, las de su sección «Interacciones» (hasta 3, ver
  [brief.md](brief.md)): a 1440 y 390, la pantalla se captura después de cada una
  (`{pantalla}-{ancho}-i01.jpg`…) y se le pasan las reglas en ese estado. Lo que solo aparece
  entonces es un hallazgo con `interaccion: I-01`, que cuenta para el veredicto como los demás.
  `interacciones` en el informe lleva cada una con sus capturas y sus hallazgos nuevos. El elemento se
  busca en cada ancho: un menú que solo se ve en móvil se mide a 390, y `sin_medir` dice en qué ancho
  no estaba. Si no se ve en ninguno, «interacción no encontrada» y ninguna captura; si la interacción
  lleva a otra página, ese ancho no se mide («la interacción lleva a otra página»).
- **Marcas de «Lo que se rehúsa» (UC-14102):** `marcas` en el informe cuenta las entradas de
  [defaults.md](defaults.md) que se ven en la pantalla (`scripts/tells.mjs`: paleta, tipografía,
  estructura, superficies, texto y movimiento), con el número, cuáles son (`lista`, con su R-NN) y,
  con 3 o más, `aviso` de pantalla de plantilla. Las reglas que ya se miden (eyebrow, texto con
  degradado, borde lateral, emoji, `transition: all`, bucles sin movimiento reducido) cuentan como su
  marca. Lo que pide el brief («## Marcas pedidas», ver [brief.md](brief.md)) o los tokens del sistema
  de diseño (`--tokens`, o donde los buscan los ganchos del engine) va en `pedidas` como «pedida por el
  brief» y no cuenta. `sin_detector` dice qué entradas no se miden: las mira la persona al aceptar. Las marcas no
  cambian el veredicto.
- **Sistema de diseño (UC-16802):** `sistema` en el informe lleva los colores (`colores_fuera`) y las
  fuentes (`fuentes_fuera`) de la pantalla que no están en los tokens del proyecto (`--tokens`, o donde
  los buscan los ganchos del engine), en todos los anchos. Mira lo que se pinta, no el código: texto,
  fondo, bordes, degradados y formas SVG, sin lo transparente ni lo oculto. Cada valor trae sus
  propiedades, un selector de ejemplo, sus anchos y las veces.
  - El color se compara sin su transparencia y con 2 de margen por canal, lo que se mueve al redondear.
    Un token translúcido (un velo negro) no da por bueno ese mismo color opaco.
  - Una fuente genérica (`sans-serif`, `system-ui`) es de fuera si los tokens no la nombran. Una fuente
    de iconos, también.
  - `fuentes_sin_cargar` avisa de una fuente del sistema que la pantalla pide y no se ha cargado.
    `colores_sin_leer` lista los que no se pudieron comparar: con alguno ahí, un 0 no es seguro.
  - Sin tokens, «sistema sin medir» con el motivo, nunca un 0. Si los tokens solo traen colores o solo
    fuentes, la otra mitad va a `null`.
  - No mira sombras, imágenes, `::before` y `::after`, iconos traídos con `<use>` ni lo que solo aparece
    tras una interacción. No entra en los hallazgos ni cambia el veredicto.
- **Destino:** la URL de la pantalla con el servidor de desarrollo levantado (el `webServer` o la
  `baseURL` de `playwright.config`), o el fichero HTML del candidato. Con un fichero, cada hallazgo
  lleva la línea donde está el elemento.
- **Navegador:** primero el Chrome del sistema y después el Chromium de Playwright (`CHROME_PATH` lo
  fuerza). No instala nada.
- **Pantalla quieta:** antes de medir recorre la página (para que aparezca lo que entra al hacer
  scroll) y espera a las fuentes y al final de las animaciones, como mucho 5 s. Así la captura no
  sale a mitad de una animación de carga.
- **Anchos (UC-13401):** 1440, 1024, 768, 390 y 320 px. `--widths` los sustituye (por ejemplo
  `--widths 1440,390`) y el informe registra los usados en `anchos_usados`. Las capturas de 1440
  y 390 van a la evidencia; los demás anchos son para las reglas.
- **Salida:** `{pantalla}-{ancho}.jpg` por cada ancho (página completa; sin `--format jpeg`, PNG),
  `{pantalla}-1440-zoom200.jpg` y `{pantalla}-verify.json`. Se versionan con la pantalla para que la PR
  y la evidencia de los AC puedan enlazarlas. Tarda unos 20 s por pantalla, y hasta unos 50 s con la
  herramienta de accesibilidad en una página larga (medido con la portada de specbox.build).
- **Móvil de verdad:** los anchos de 480 px o menos (390 y 320) se miden como un móvil táctil
  (`pointer: coarse`), así que cuentan las reglas que la página pone para pantallas táctiles.
- **Zoom al 200 %:** el ancho mayor se mide además como lo deja el zoom del navegador (la ventana de
  1440 queda en 720 px CSS con densidad 2). Lo que solo entonces desborda o corta un texto (overflow
  oculto, puntos suspensivos o `line-clamp`) va aparte, en `zoom`, con su captura. No entra en los
  hallazgos ni cambia el veredicto: es un aviso de accesibilidad (WCAG 1.4.4). Sin ningún ancho de
  768 px o más, `zoom.omitido` dice por qué no se midió.
- **Peor caso (UC-13402):** al ancho mayor y al más estrecho, la página se vuelve a medir con cada
  texto visible repetido una vez (el doble de largo) y con cada lista (`ul`, `ol`, filas de `tbody`,
  `dl`, `role=list`) con sus elementos por tres. Lo que solo entonces desborda, sobresale o se corta
  va en `peor_caso.textos` y `peor_caso.listas`, por ancho, con cuántos textos o listas se tocaron;
  `resumen.peor_caso` dice en qué anchos hubo algo. Es un aviso: no entra en los hallazgos ni en el
  veredicto. Los menús (dentro de `nav` o con `role` de navegación, menú o pestañas) y las rejillas
  de tarjetas que no son listas no se multiplican. Los valores de los campos de formulario no se
  alargan.
- **Accesibilidad (UC-13403):** si el proyecto tiene `axe-core` (en la raíz de `node_modules`, como
  lo deja npm, o dentro de `@axe-core/playwright`, como lo deja pnpm) o se pasa `--axe <ruta>`, se
  pasa a 1440 y 390 antes de cada captura (con el táctil aún emulado). Se carga evaluando su código,
  así que el CSP de la página no lo frena y la página no se abre distinta. Todos sus fallos van a
  `accesibilidad.fallos`, con su regla, su impacto, su texto de ayuda, los elementos afectados y los
  anchos donde aparecen. Los graves y críticos (`serious` y `critical`) son además hallazgos de la
  regla `accesibilidad`, el punto fijo F-21 de la rúbrica. Sin la herramienta (o con `--no-axe`), con
  una ruta de `--axe` que no existe, o si axe falla en una página, el informe dice «accesibilidad sin
  medir» con el motivo, F-21 no aplica y la verificación termina igual: no se instala nada.
- **Código de salida:** `0` informe escrito; `2` el proyecto no tiene Playwright; `1` error. Con `2`
  se sigue sin capturas: no hay veredicto medido y el `.verify.md` dice que no hubo medición.

`resumen.por_ancho` cuenta los hallazgos de cada regla en cada ancho (un hallazgo visto en varios
anchos cuenta en cada uno).

Qué mide en cada ancho:

| Regla | Qué detecta |
|---|---|
| `desbordamiento` | La página se sale por la derecha: `scrollWidth` mayor que la ventana o un elemento visible que pasa del borde aunque el documento lo esconda (`overflow-x: hidden` en `html` o `body`), con los píxeles, el elemento más ancho y su selector |
| `texto-degradado` | `background-clip: text` con degradado |
| `borde-lateral` | Un solo lado con más de 1 px y color (la tarjeta o el aviso con franja) |
| `eyebrow` | Mayúsculas pequeñas con espaciado justo encima de un título |
| `transition-all` | `transition-property: all` |
| `emoji-icono` | Pictogramas Unicode como icono de un botón, un enlace o un icono |
| `contraste` | Texto por debajo de 4,5:1, o de 3:1 si es grande, contra su fondo efectivo |
| `area-pulsacion` | A 390 y 320 px (táctil), controles de menos de 44 px, salvo enlaces dentro de un texto |
| `cifras-tabulares` | Cifras que se comparan (en una tabla o repetidas con la misma forma) sin `tabular-nums` |
| `estados-controles` | Hojas de estilo sin `:active`, `:focus-visible` o `:disabled` para los controles que hay |
| `movimiento-reducido` | Animaciones que siguen activas al cargar con `prefers-reduced-motion: reduce` |
| `accesibilidad` | A 1440 y 390, fallos graves y críticos de axe-core (solo si el proyecto lo tiene) |

Cada hallazgo trae `selector`, un fragmento del texto, el ancho donde aparece y, con un fichero, la
`linea`. Hay un tope de 40 por regla; los que pasan se cuentan en `resumen.omitidos`. Las cuatro
últimas son el pulido medible de la rúbrica (criterios 6 y 8): no hay una pasada de pulido aparte.

**Son mediciones.** Una puede estar justificada por el brief; el veredicto medido la cuenta igual y el
`.verify.md` lo dice («¿Justificado por el brief?»). Límites conocidos: el contraste se calcula
contra los colores de fondo del árbol, no contra imágenes ni degradados (esos textos se saltan); lo
que solo aparece con una interacción se mide solo si el brief la nombra (UC-13404); la línea es la
primera que casa, así que en elementos repetidos o pintados por un script es una pista.

### La misma medida en la e2e del proyecto (UC-14801)

El desbordamiento, lo que sobresale o se corta y las áreas de pulsación se miden en un solo módulo,
`scripts/lib/medidas.mjs`, que usan `verify.mjs` y los sensores de pantalla de la e2e del proyecto. No
hay una segunda copia: el paquete de la CLI lleva ese fichero byte a byte.

- **Desborde de la página entera.** Cuenta el `scrollWidth` del documento y el borde derecho de cada
  elemento visible. Un elemento que se sale aunque `html` o `body` lo escondan con `overflow-x: hidden`
  también desborda (el detalle dice «el documento lo esconde»). No cuenta lo que está dentro de un
  contenedor que recorta o se desplaza (un carrusel con `overflow-x: auto`), lo transparente ni lo que
  queda entero fuera de la ventana si el documento no se desplaza (un menú lateral escondido).
- **Táctil por ancho.** Las áreas de pulsación se miden en los anchos de 480 px o menos, los mismos que
  se miden como móvil.
- **Instalar los sensores:** `npx specbox e2e instalar` deja `sensores.mjs` y `medidas.mjs` en
  `<carpeta del playwright.config>/e2e/specbox/` (la raíz o una carpeta de primer nivel, como `web/`;
  `--dir <carpeta>` la fija). `specbox e2e` dice si están al día y `specbox e2e actualizar` los pone al
  día sin pisar lo retocado en local: la versión nueva queda al lado (`sensores.mjs.new`), salvo con
  `--overwrite sensores`. Un proyecto sin `playwright.config` no recibe sensores. Lo instalado queda en
  `.specbox-e2e.json`, en esa carpeta.
- **Qué miden**, en 320, 360, 390, 1280 y 1440 px, en Chromium y WebKit: el desborde (con el ancho, los
  píxeles y el elemento más ancho); los elementos marcados con `data-importante="<nombre>"` (dentro de la
  ventana de ese ancho por 900 de alto y con el texto entero, solo en los anchos donde existen); el
  tamaño de los controles táctiles (mínimo `specbox.sensores.tactilMinimo` de `.claude/settings.json`,
  44 si no está); y, con `comprobarFoco`, que al cerrar un diálogo el foco vuelve al control que lo
  abrió en lugar de quedarse en el cuerpo de la página (el fallo nombra el diálogo).

```js
import { comprobarFoco, informe, recorrer } from './specbox/sensores.mjs';

test('detalle del proyecto: sensores', async ({ page }) => {
  await page.goto('/proyectos/demo');
  const { fallos } = await recorrer(page); // 320, 360, 390, 1280 y 1440
  expect(fallos, informe(fallos)).toEqual([]);
  const foco = await comprobarFoco(page, { abrir: page.getByRole('button', { name: 'Filtros' }) });
  expect(foco.fallos, informe(foco.fallos)).toEqual([]);
});
```

`recorrer` cambia el tamaño de la ventana sin recargar, y eso no emula un teléfono: si la pantalla
cambia sus controles con `(pointer: coarse)`, los anchos táctiles se miden en un proyecto de Playwright
con `hasTouch`, o con `medirPantalla(url, { playwright })`, que abre los dos navegadores en paralelo y
un contexto táctil para los anchos de 480 px o menos. Medido con la página de prueba de los sensores:
los cinco anchos en los dos navegadores, con el arranque, en menos de 1 s (mediana de 3).

### Cifras sin fuente: `dato-sin-fuente`

En la primera pasada, con `--sources` y sin `--previous`, `dato_sin_fuente` lista cada cifra visible de la
pantalla que no está en las fuentes (UC-16802):

```bash
node <skill>/scripts/verify.mjs <destino> --out <dir> --name {pantalla} \
  --sources doc/design/{feature}/{pantalla}.brief.md,doc/prd/{feature}/prd.md
```

Después de una corrección, con `--previous`, solo las que no estaban antes ni aparecen en las fuentes:

```bash
node <skill>/scripts/verify.mjs <destino> --out <dir> --name {pantalla}-r1 \
  --previous <dir>/{pantalla}-verify.json \
  --sources doc/design/{feature}/{pantalla}.brief.md,doc/prd/{feature}/prd.md
```

En la prueba, el diseñador inventó un participante y unos recuentos para cumplir la crítica: cada cifra
de esa lista es un defecto del criterio 1 hasta que alguien diga de dónde sale.

La salida escribe «dato-sin-fuente: 0» cuando se ha medido y no hay ninguna. Sin `--sources` ni
`--previous` no se mide. Si en la primera pasada no existe ninguna de las fuentes, tampoco:
`dato_sin_fuente_motivo` lo dice. En Flutter sigue haciendo falta `--previous`.

## 2. El veredicto, solo con lo medido

Antes, la lista completa de la pantalla (la del brief y los puntos fijos de su plataforma):

```bash
node <skill>/scripts/checklist.mjs list doc/design/{feature}/{pantalla}.brief.md --platform web \
  > doc/design/{feature}/verify/{pantalla}-lista.json
```

Si el brief no tiene lista (es anterior a US-133), se escribe ahora, a partir del brief y sin mirar la
pantalla, y el `.verify.md` lo anota («Lista escrita en la verificación»).

**El veredicto
lo calcula** `scripts/verdict.mjs --solo-medidas`, sin revisión: cuentan solo los puntos de la lista
que tienen regla, y los decide la medición.

```bash
node <skill>/scripts/verdict.mjs --solo-medidas \
  --checklist doc/design/{feature}/verify/{pantalla}-lista.json \
  --verify doc/design/{feature}/verify/{pantalla}-verify.json --code <código de la pantalla> \
  --out doc/design/{feature}/verify/{pantalla}-veredicto.json
```

- **Block**: falla un punto esencial medido (el desbordamiento). Es el «hallazgo alto».
- **Needs changes**: falla otro punto medido.
- **Approve**: ningún punto medido falla.

Nunca sale «sin veredicto»: no queda ningún punto que alguien tenga que revisar. Escribe la línea
`Total: N/40 · Tarea: a/20 · Estética: b/20 · Veredicto: X` (las notas, solo sobre lo medido), y el JSON
con los puntos que fallan, los tres problemas prioritarios (`prioridades`) y cuántos puntos quedan sin
medir (`sin_medir`: los juzga la persona al aceptar). La rúbrica de los ocho criterios está en
[rubric.md](rubric.md).

## 3. Escribir `{pantalla}.verify.md`

En `doc/design/{feature}/`, junto al brief y la dirección:

```markdown
# Verificación: {pantalla}

> {fecha} · Destino: {URL o fichero} · Veredicto: solo medidas · Ronda: 0 | 1

**Total: N/40 · Tarea: a/20 · Estética: b/20 · Veredicto: Block | Needs changes | Approve**

## Tres problemas prioritarios
1. …
2. …
3. …

## Lista de comprobación
| Punto | Criterio | Esencial | Resultado | Ancho | Zona | Regla |
(los puntos medidos, los que no cumplen primero; al final, cuántos quedan sin medir)

## Notas
| # | Criterio | Nota (de sus puntos) |

## Observaciones
- Lo que la medición señala fuera de la lista (avisos, marcas de plantilla). No cambia el veredicto.

## Mediciones
| Ancho | scrollWidth | Desborda | Sobresalen | Hallazgos de las reglas |
| 1440 | … | no | — | 0 |
| 1024 | … | no | — | 0 |
| 768 | … | no | — | 1 |
| 390 | … | sí | `selector` (right: N px) | 2 |
| 320 | … | sí | `selector` (right: N px) | 3 |

## Avisos (no cambian el veredicto)
- Zoom al 200 % a 1440: nada nuevo | desborda (N px en 720) · N textos cortados (`selector`) | omitido: motivo
- Peor caso, textos al doble: nada nuevo | a {ancho}: N elementos sobresalen · N textos cortados
- Peor caso, listas por tres: nada nuevo | a {ancho}: desborda · N elementos sobresalen
- Accesibilidad: sin medir | N reglas con fallos (los graves y críticos ya están en los hallazgos)
- Marcas de «Lo que se rehúsa»: N (R-NN: detalle; …) | pantalla de plantilla: N marcas · pedidas por el brief: R-NN («frase»)
- Sistema de diseño: sin medir | N colores y N fuentes fuera (valor en `selector`; …) · fuentes sin cargar: ninguna | lista

## Interacciones
| Punto | Interacción | Acción y elemento | Capturas | Hallazgos nuevos |
| I-01 | {nombre} | clic en `selector` | 1440 · 390 | N (o «interacción no encontrada») |

## Hallazgos de las reglas
| Regla | Dónde | Línea | Detalle | ¿Justificado por el brief? |

## Ronda de corrección (si la hubo)
| Punto | Aplicado | Si no, por qué |
Cifras sin fuente tras la corrección: ninguna | lista

Capturas, lista y veredicto: `doc/design/{feature}/verify/{pantalla}-*`
```

## 4. Una ronda de corrección, como mucho

Con «Needs changes» o «Block», la misma sesión arregla los puntos que no cumplen (los de `fallan` en el
JSON del veredicto, cada uno con su zona) con las reglas de la ronda de [rubric.md](rubric.md): una sola
ronda, sin inventar datos (lo que falte va como `[DATO REAL: …]`) y con motivo escrito para lo que no
se aplique. Después se vuelve a medir con `--previous` y `--sources`, se recalcula con `--solo-medidas`
y el `.verify.md` se actualiza con la ronda 1. No hay ronda 2: lo que quede va al veredicto y a la
evidencia.

## 5. Cuándo puede bloquear el veredicto

**Desde la 6.53.0 (UC-14903)** el veredicto sale solo de lo medido: un «Block» es un punto esencial que
falla en la medición, sin opinión de por medio. Con `specbox.design_review.mode` en `block`, el hook
`design-review-gate` solo para el paso a revisión con ese «Block» medido. La regla de abajo es la que se
fijó para el revisor aislado; se conserva como historia, porque su última medición no la cumplió y es
una de las razones por las que se retiró.

El veredicto empieza y sigue **en aviso**: con `specbox.design_review.mode` en `warn`, el valor por
defecto, un «Block» va a la PR y a la evidencia pero no para nada. Pasarlo a `block` es decisión de
cada proyecto, y **no se pasa a bloqueo sin una medición del revisor que cumpla esta regla**, medida
con el conjunto dorado del engine (`doc/research/design-review-benchmark/golden/`, orden
`node scripts/design-golden/golden.mjs measure`):

| Cifra de la medición | Para poder bloquear |
|---|---|
| Falsas alarmas: pantallas limpias con un veredicto distinto de «Approve» | **10 % o menos** |
| Detección: defectos inyectados que la verificación entera señala | **80 % o más** |

La regla se fijó antes de medir (US-130), para que nadie la ajuste a lo que salga.

**Qué es detectar.** Cuenta la detección de la **verificación entera**, no la del revisor solo
(decisión de Jesús, 2026-11-30, US-133). Una variante con defecto cuenta como detectada cuando se dan
las dos cosas:
- su veredicto, el que calcula `verdict.mjs`, no es «Approve»;
- un punto de la lista que no cumple, o un hallazgo de la regla del tipo de defecto, nombra el tipo
  y el elemento.

Los umbrales no cambian. El informe da también la detección del revisor solo: sus «no cumple»,
sin observaciones ni prioridades. La detección es la segura: una variante en la que no está claro si el
revisor vio el defecto («dudosa») solo suma por él cuando una persona la adjudica como detectada. El acuerdo con las anclas que valoró el propietario
se mide y se publica, pero no entra en la regla. Un revisor que frena
pantallas buenas o deja pasar los defectos no puede detener una entrega.

**Cuándo se repite la medición.** Siempre que cambie una de las tres cosas que deciden lo que dice el
revisor: **el modelo del revisor**, **la rúbrica** ([rubric.md](rubric.md), [defaults.md](defaults.md)
o [surfaces.md](surfaces.md)) o **el encargo que recibe** ([reviewer-brief.md](reviewer-brief.md)).
También al cambiar cómo prepara la medición cada caso, como la nota de vista congelada que lleva su
brief. Cada medición guarda el modelo y la huella de la rúbrica, del encargo y de esa nota, y su
informe se compara con la anterior: una medición hecha con otro modelo, otra rúbrica u otro encargo no
vale para el revisor de hoy. La medición lanza al revisor con la CLI sin interfaz y el mismo encargo.
Desde la 6.53.0, `/implement` ya no lanza ese revisor.

**La medición vigente** es la tercera, del 2026-12-01 con `claude-opus-5-5`, la lista de comprobación
y el veredicto calculado (`doc/research/design-review-benchmark/golden/mediciones/2026-12-01-claude-opus-5-5-lista/report.md`
del engine). Sus cifras:
- falsas alarmas en 9 de 12 limpias;
- detección de la verificación de 22 de 24 defectos (91,7 %);
- anclas: 2 de 7.

**No cumple la regla**, así que el veredicto sigue en aviso. La detección pasa del 80 %, pero las falsas
alarmas no bajan del 10 %. Con la lista, el revisor ya aprueba 3 de las 12 limpias (la segunda, ninguna).
Tres de las cinco «Block» las causaba la propia lista: la restricción de vocabulario técnico de los
portales chocaba con los datos de su brief. Sin ese punto, la relectura de la misma medición da las
mismas cifras: esos tres portales pasan a «Needs changes» por otros puntos de juicio, sobre todo la
alineación (F-17) y el texto cortado (F-18).
