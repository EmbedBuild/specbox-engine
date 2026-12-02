# Conjunto dorado del revisor de diseño (US-130)

> UC-13001 · 2026-11-29 · Engine 6.49.0 «Cláusula»
> Para qué sirve: medir al revisor de `/design-review verify` contra pantallas de las que ya se sabe
> el veredicto. La medición (falsas alarmas, defectos detectados y acuerdo con las anclas) es de
> UC-13002 y UC-13003; aquí está el conjunto.

## Qué hay

| Grupo | Cuántas | Veredicto que se conoce |
|---|---|---|
| **Limpias** (`limpias/`) | 12 | Bien hechas: las reglas medidas no dan ningún hallazgo. Si el revisor las frena, es una falsa alarma. |
| **Variantes** (`variantes/`, se generan) | 24 | Una pantalla limpia con **un único defecto** inyectado. Si el revisor no lo ve, es un defecto sin detectar. |
| **Anclas** (`anclas/`) | 7 | Las valoró el propietario del producto el 2026-11-30: «excelente», «aceptable» o «mala», con una línea de motivo (en `conjunto.json`). |

Las limpias salen de cuatro productos: la comparativa de diseño del propio engine (UC-9001), el site
público `specbox.build`, el panel SpecBox Cloud y el portal SpecBox Projects. Hay pantallas de operar
(listas y tableros), de informar y de persuadir. Los nombres de personas son ficticios y los datos son
públicos o de demostración.

## Ficheros

```
golden/
  conjunto.json      el manifiesto: cada pantalla, su origen, sus correcciones, sus defectos y las anclas
  defectos.json      el catálogo: los 8 tipos de defecto y la regla que debería detectar cada uno
  variantes.json     el registro de las 24 variantes: tipo, elemento afectado y huella (lo escribe build)
  sondeo.json        lo que un navegador vio de cada variante (lo escribe probe)
  limpias/<id>/
    pantalla.html    la pantalla congelada: sin scripts, con sus hojas dentro
    recursos/        sus fuentes e imágenes
    brief.md         el brief de la pantalla, con los datos que enseña y su lista de comprobación
    correcciones.css lo que se añadió para que quedara limpia (si hizo falta)
    reglas.json      lo que dicen las reglas medidas a 1440 y 390 px
    pantalla-1440.webp, pantalla-390.webp
  anclas/<id>/       pantalla.html, recursos/, brief.md (con su lista) y reglas.json (sin capturas)
  variantes/<id>/    no se versiona: lo regenera build
```

## Órdenes

Todas son de `scripts/design-golden/golden.mjs`. `build` y `check` solo necesitan Node; las demás, el
Playwright que se les indique (`--playwright <ruta>` o `SPECBOX_PLAYWRIGHT`), como `verify`.

| Orden | Qué hace |
|---|---|
| `build` | Genera las variantes a partir de las pantallas limpias. Dos ejecuciones dejan lo mismo, byte a byte. Con `--check` no escribe: dice si `variantes.json` está al día. |
| `check` | Comprueba el conjunto entero y sale con 1 si algo no cumple. |
| `probe [id…]` | Abre cada variante en un navegador y apunta si el defecto se ve y qué reglas saltan de más. |
| `capture <id>` | Mide una pantalla con las reglas y, si es limpia, guarda sus dos capturas. |
| `freeze <URL o fichero> --id <id>` | Congela una página en `pantalla.html` y `recursos/`. |
| `measure [id…] [--model <modelo>]` | Pasa al revisor aislado por cada caso y escribe la medición y su informe (ver «Medir al revisor»). |
| `report --from <carpeta>` | Vuelve a calcular el informe de una medición, por ejemplo después de adjudicar los dudosos. |

## Medir al revisor (UC-13002)

`measure` recorre las 12 limpias, las 24 variantes y las anclas valoradas. Por cada caso:

1. Prepara una carpeta con nombre opaco (`caso-<huella>/`) con lo mismo que recibe un revisor de
   verdad: `pantalla.html` con sus recursos, `brief.md` y la rúbrica (`rubric.md`, `defaults.md` y
   `surfaces.md`). Ni el manifiesto, ni el tipo de defecto, ni el nombre de la pantalla. Las carpetas
   van fuera del repositorio (en la carpeta temporal del sistema; la orden dice dónde), para que ni la
   ruta ni git le digan al revisor que lo están midiendo.
2. Pasa `verify` (las reglas medidas): deja las capturas y `pantalla-verify.json` en esa carpeta.
3. Lanza al revisor con la CLI de Claude Code sin interfaz, dentro de la carpeta: `claude -p` con el
   encargo de `.claude/skills/design-review/reference/reviewer-brief.md` (el mismo que usan
   `/design-review` y `/implement`), solo `Read`, `Grep` y `Glob`, sin ajustes ni MCP del proyecto y sin
   guardar la sesión.
4. Lee de la revisión el veredicto, el total, las notas y los defectos, y lo apunta en `results.jsonl`
   con el modelo, los tokens, el coste y los segundos.

Es reanudable: una segunda ejecución sobre la misma carpeta solo mide lo que falta o falló. Con
`--runner recorded --recorded <carpeta>` usa revisiones ya guardadas (`<id>.md`) en lugar de la CLI: es
lo que usan las pruebas, y la vía para medir con subagentes de la sesión.

La medición queda en `mediciones/<fecha>-<modelo>/` (o en `--out`):

| Fichero | Qué es |
|---|---|
| `meta.json` | fecha, modelo del revisor, huella de la rúbrica y del encargo, versión del engine, tokens, coste y tiempo |
| `results.jsonl` | una línea por caso: veredicto, total, notas, defectos, reglas que saltaron y consumo |
| `revisiones/<id>.md` | la revisión tal como la escribió el revisor |
| `report.md` y `metricas.json` | el informe y sus cifras (las lee la medición siguiente para compararse) |
| `adjudicacion.json` | lo escribe una persona: `{"<variante>": "detectado" \| "no detectado"}` para los dudosos |

**El informe** da las tres cifras con su número sobre el total:
- **falsas alarmas:** limpias sin «Approve»;
- **detección:** la de la verificación entera, que es la que cuenta para bloquear desde US-133; aparte,
  los defectos que señala el revisor solo, por tipo y con y sin los dudosos;
- **anclas:** coincidencias con el propietario («excelente» = Approve, «aceptable» = Needs changes,
  «mala» = Block), más cuántos pares de anclas ordena igual que él.

Para cada tipo dice si el defecto lo detectan las reglas, el revisor, los dos o ninguno, y termina con
una tabla que compara con la medición anterior.

**Cómo se decide si el revisor vio el defecto.** Sin otro modelo que juzgue: un defecto de la revisión
(o uno de sus «Tres problemas prioritarios») tiene que nombrar el tipo (sus palabras clave) y el
elemento (su id, sus clases o su texto visible). Si nombra solo una de las dos cosas, si la revisión de
la pantalla limpia ya decía lo mismo o si no hay revisión de la limpia con la que comparar, queda
**dudoso** y lo adjudica una persona. La cifra inyectada no está en el brief ni en la pantalla limpia:
una larga («19.204», «2.400 €») basta con que la nombre como cifra; una corta tiene que ir con su
palabra («4 preguntas», «Faltan 37»). Un número de línea, un rango o una medida («l.37», «3–4 px») no
cuenta.

## Primera medición (UC-13003)

> `mediciones/2026-11-30-claude-opus-5-5/`, del 2026-11-30 · revisor `claude-opus-5-5`, el modelo de
> las sesiones de hoy · rúbrica `3840502aff2d` · encargo `b375bede2afa` · con la nota de vista
> congelada · engine 6.49.0 · 43 casos sin errores · 8.585.535 tokens (25,49 USD a precio de lista) ·
> 69 minutos de revisor en total, con tres casos a la vez.

| Cifra | Resultado | Regla para que el veredicto pueda bloquear |
|---|---|---|
| Falsas alarmas: limpias sin «Approve» | **12 de 12** (100 %) | 10 % o menos |
| Defectos inyectados que señala el revisor | **16 de 24** (66,7 %); con los dudosos, 22 de 24 (91,7 %) | 80 % o más |
| Anclas en las que coincide con el propietario | **2 de 7** (28,6 %); pares en el mismo orden: 9 de 16 | — |

**No cumple la regla: el veredicto de diseño sigue en aviso.**

Detección por tipo de defecto (las reglas, a la izquierda; el revisor, a la derecha):

| Tipo | Lo mide su regla | Lo señala el revisor | Dudosas |
|---|---|---|---|
| desbordamiento | 3 de 3 | 3 de 3 | 0 |
| contraste | 3 de 3 | 2 de 3 | 1 |
| area-pulsacion | 3 de 3 | 2 de 3 | 1 |
| marca-plantilla | 3 de 3 | 2 de 3 | 1 |
| texto-cortado | sin regla | 3 de 3 | 0 |
| cifra-sin-fuente | sin regla | 3 de 3 | 0 |
| foco-no-visible | sin regla | 1 de 3 | 1 |
| desalineado | sin regla | 0 de 3 | 2 |

**Lo que dice.**

- **El revisor encuentra los defectos.** Ve todo lo que no mide ninguna regla salvo el foco y la
  alineación: los tres textos cortados y las tres cifras inventadas (en una: «“Faltan 37 por verificar” no
  sale de ningún dato: 129 − 104 = 25»). Las reglas y el revisor se complementan: lo que se mide, lo miden las reglas; lo que hay
  que leer, lo lee el revisor.
- **No aprueba nunca.** Las 12 limpias reciben «Needs changes» o «Block», todas con 8 defectos, el tope
  de la rúbrica (puede que el revisor tienda a llenar el cupo).
  Pesan dos cosas. La primera es del conjunto: 18 de los 21 defectos de severidad alta que ve en las
  limpias citan el brief. Los briefs no recogen todas las cifras que la pantalla enseña (la regla 1 de
  la rúbrica las castiga), el de `site-contacto` todavía pide el aviso de privacidad que se quitó al
  congelarla, y el portal se llama «Embed Projects» donde su brief dice «SpecBox Projects». La segunda
  es del revisor: incluso las dos limpias sin ningún defecto alto (`propuestas` y `site-actividad`)
  reciben «Needs changes» por defectos de severidad media, y la rúbrica solo da «Approve» sin defectos
  altos ni medios.
- **No coincide con el propietario.** Da «Block» a las tres anclas valoradas como «excelentes» y
  «Needs changes» a una «mala». Ordena las anclas igual que el propietario en 9 de 16 pares, poco más
  que al azar.

**Antes de la siguiente medición.** Completar los briefs de las limpias con lo que enseñan (y quitar
el aviso de privacidad del de `site-contacto`) separaría el ruido del conjunto del juicio del revisor.
Las palancas sobre el revisor son la rúbrica como lista de comprobación y la comparación por pares
contra las anclas (US-132 y US-133 de EP-21). Las 6 variantes dudosas siguen sin adjudicar
(`adjudicacion.json`): con ellas, la detección queda entre 16 y 22 de 24.

## Segunda medición: con los briefs completos (UC-13004)

> `mediciones/2026-11-30-claude-opus-5-5-briefs-completos/`, del 2026-11-30 · el mismo revisor que la
> primera (`claude-opus-5-5`, rúbrica `3840502aff2d`, encargo `b375bede2afa`, nota de vista congelada) ·
> 43 casos sin errores · 10.894.973 tokens (27,24 USD a precio de lista).

Entre las dos solo cambió el conjunto:

- Cada brief de pantalla limpia recoge ahora su pantalla parte por parte (el texto de la disposición
  ancha con sus titulares) y notas de la versión: la serie de la gráfica de actividad, el enlace de
  ejemplo de LinkedIn, que el portal se presentaba como «Embed Projects» y que la cuenta de la
  demostración tiene permisos de administración.
- El brief de `site-contacto` ya no pide el aviso de privacidad.
- `panel-actividad` deja de contradecirse: 3 eventos hoy en la tarjeta y en la lista, la serie de la
  semana suma 6, y la foto es de las 21:36 en los dos anchos.
- `check` exige que cada cifra visible de una limpia esté en su brief.

| Cifra | Primera | Segunda | Regla |
|---|---|---|---|
| Falsas alarmas: limpias sin «Approve» | 12 de 12 | **12 de 12** | 10 % o menos |
| Defectos inyectados que señala el revisor | 16 de 24 (22 con los dudosos) | **17 de 24** (22 con los dudosos) | 80 % o más |
| Anclas en las que coincide con el propietario | 2 de 7 | **1 de 7** (pares: 8 de 16) | — |
| Defectos de severidad alta en las limpias que citan el brief | 18 de 21 | **3 de 4** | — |

**Sigue sin cumplir la regla: el veredicto de diseño sigue en aviso.**

**Lo que dice.**

- **El ruido del conjunto era el de los defectos graves.** Con los briefs completos, los defectos de
  severidad alta en las limpias bajan de 21 a 4, ninguna limpia recibe «Block» (antes, 3) y la nota
  media sube de 25,8 a 27,6 sobre 40.
- **Pero el revisor sigue sin aprobar ninguna.** Las 12 limpias reciben «Needs changes», con 2 a 5
  defectos de severidad media cada una y, salvo una, 8 defectos en total: el tope de la rúbrica. La
  rúbrica solo da «Approve» sin defectos altos ni medios, y el revisor llena el cupo con defectos
  medios de diseño (jerarquía, áreas de pulsación, eyebrows). Con eso, la falsa alarma ya no es del
  conjunto: es de cómo la rúbrica convierte los defectos en veredicto.
- **Detecta lo mismo.** 17 de 24 defectos frente a 16; con los dudosos, 22 de 24 en las dos. Las
  diferencias entre tipos de una medición a otra (contraste 2 → 1, desalineado 0 → 1) son de una
  variante; no hay mediciones repetidas con la misma entrada para saber cuánto varía el revisor.
- **Las anclas siguen sin cuadrar** (1 de 7, 8 de 16 pares: lo mismo que al azar). Las tres
  «excelentes» vuelven a recibir «Block».
- **Aún quedaban huecos en el brief, en los defectos medios**: contenido que solo aparece a 390 px, como
  los recuentos por tipo de `panel-actividad`, las pestañas «Inicio» y «Perfil» del portal o el texto
  de ejemplo y los estados de `panel-proyecto`; y, en `propuestas`, dos estados que la página trae
  ocultos y el brief no nombraba. Los 3 defectos altos que citan el brief no son huecos: son juicios de
  diseño que se apoyan en él (vocabulario técnico donde el brief pide evitarlo, un texto cortado a
  390 px y una sección sin titular).

**Después de esta medición** (hecha con el conjunto del commit `613d17b`), los briefs se completaron
con la disposición estrecha entera, los textos de ejemplo de los campos y esos estados ocultos, y su
introducción dice que son una lista de contenido que no fija el orden ni la disposición: con la
anterior, algún revisor tomó el orden de las secciones como fijado por el brief. No se volvió a medir
(decisión de Jesús, 2026-11-30): cada limpia tiene al menos un defecto medio que no depende del brief,
así que la cifra de falsas alarmas no cambiaría. Por eso la huella de esta medición
(`pantallas_y_briefs`) ya no coincide con la del conjunto de hoy.

**Siguiente.** La palanca ya no está en el conjunto sino en la rúbrica: un veredicto que no dependa de
llenar un cupo de defectos, por ejemplo la rúbrica como lista de comprobación (US-133). Las 5
variantes dudosas siguen sin adjudicar.

## La lista de comprobación de cada brief (UC-13301)

Desde US-133 cada brief termina con su **lista de comprobación**: lo que la pantalla tiene que dejar
ver para cumplirlo, punto a punto (C-01, C-02…), cada uno con su criterio de la rúbrica, la parte del
brief de la que sale (pregunta, pieza, dato, estado o restricción), si es esencial y la frase literal
del brief. Las reglas para escribirla están en `.claude/skills/design-review/reference/brief.md`; los
puntos fijos de la web (uno por regla medida, más el foco, la alineación, el texto cortado y que todo
salga del brief) no se escriben: los añade `scripts/checklist.mjs` desde la rúbrica.

- **Cómo se escribieron.** A partir del brief y sin abrir la pantalla, con frases de la parte del brief
  anterior a «La pantalla, parte por parte» (esa parte describe la pantalla limpia, no el encargo).
  Hay 14 listas: las tres anclas de participantes llevan la de `limpias/participantes` y las dos de
  propuestas, la de `limpias/propuestas`, porque comparten su encargo.
- **Revisión independiente.** Un revisor que no las escribió comparó cada punto con su frase y con el
  brief, nunca con la pantalla: [revision-de-las-listas.md](revision-de-las-listas.md), con la frase
  de la que sale cada punto. Lo que pidió corregir se corrigió antes de la PR.
- **`check` las comprueba.** Un brief sin lista, una pregunta sin punto, un punto sin parte del brief,
  más de 20 puntos o una frase que no está en el brief son errores del conjunto.
- **La huella cambia.** Añadir la lista cambia los briefs, así que la siguiente medición no comparte
  huella con la segunda; se compara con ella cifra a cifra (UC-13303).

## Tercera medición: con la lista de comprobación (UC-13303)

> `mediciones/2026-12-01-claude-opus-5-5-lista/`, del 2026-12-01.

**Qué cambió.** El revisor no puntúa ni da veredicto. Marca la lista de comprobación de cada pantalla
(la de su brief y los puntos fijos de la web) con la zona de la captura que lo justifica, y
`verdict.mjs` calcula el veredicto. Lo demás es igual que en la segunda:
- el mismo modelo (`claude-opus-5-5`);
- la misma nota de vista congelada;
- las mismas pantallas, con los briefs completos y su lista.

Cambian la rúbrica y el encargo, así que no comparte huella con la segunda. Esta medición se lanzó con
el sí de Jesús al coste (2026-12-01), tras una prueba con 2 casos.

| Cifra | Segunda (2026-11-30) | Tercera (2026-12-01) | Para poder bloquear |
|---|---|---|---|
| Falsas alarmas: limpias sin «Approve» | 12 de 12 | **9 de 12** | 10 % o menos |
| Detección de la verificación (la que cuenta) | 21 de 24, recalculada con la regla de hoy | **22 de 24 (91,7 %)** | 80 % o más |
| Detección del revisor solo | 17 de 24 (22 con los dudosos) | 22 de 24 (24 con los dudosos) | — |
| Anclas en las que coincide con el propietario | 1 de 7 (pares: 8 de 16) | 2 de 7 (pares: 11 de 16) | — |
| Tokens y coste | 10,9 M · 27,24 USD | 10,2 M · 22,93 USD (55 min) | — |

**Qué es detectar.** Cuenta la detección de la verificación entera (decisión de Jesús, 2026-11-30):
una variante está detectada cuando se dan las dos cosas:
- su veredicto calculado no es «Approve»;
- un punto que no cumple nombra el tipo de defecto y el elemento, o la regla de su tipo tiene un
  hallazgo que la limpia no tenía, con su punto sin cumplir.

La del revisor solo cuenta sus «no cumple», sin observaciones ni prioridades.

**No cumple la regla**: la detección sí (22 de 24), pero las falsas alarmas no (9 de 12). El veredicto
sigue en aviso.

**Lo que dice.**
- **La lista funciona como lista.** Por primera vez el revisor aprueba pantallas limpias: 3 de 12
  (propuestas, site-actividad y panel-conexion), y las notas de tarea de las limpias van de 16 a 20
  sobre 20. Ningún caso quedó sin veredicto, y ningún punto quedó «sin justificar» ni «sin revisar».
- **Tres de las cinco «Block» de las limpias son de la lista, no del revisor.** En los tres portales,
  el punto esencial «ningún texto usa vocabulario técnico» choca con los datos del propio brief: «2/5
  ACs», «US-01» y «v1.1.0» son textos reales de esas pantallas. La primera revisión de las listas ya lo
  había dejado como duda abierta. Las otras dos «Block» son juicios del revisor:
  - participantes (F-15): no acepta «La pantalla, parte por parte» como fuente de las cifras;
  - panel-proyecto (C-02): echa en falta el estado de cada fila a 1440 px.
- **Las «Needs changes» de las limpias salen de puntos de juicio del revisor**, como la alineación
  (F-17) y el texto cortado (F-18). Ninguna sale de una regla medida: las limpias no tienen
  hallazgos.
- **La detección apenas cambia** (21 → 22 de 24), porque ya era alta con la verificación entera. Lo
  que mueve la regla son las falsas alarmas.
- **Los dos desalineados que faltan** (panel-adopcion y portal-roadmap) quedan dudosos: el revisor
  nombra el tipo o el elemento, no los dos. Están por adjudicar en `adjudicacion.json`.

**Siguiente.** Sin volver a medir:
- decidir si en los portales la restricción de vocabulario es esencial y qué palabras de los datos
  admite (hecho: ver la relectura de abajo);
- decir en los briefs que «La pantalla, parte por parte» es fuente de las cifras (no se hace: ver
  «Decisión: la medición se para aquí»).

Después, `reparse` y `report` recalculan esta medición sin volver a lanzar al revisor, porque la lista
la marca el revisor pero el veredicto lo calcula el guion.

### Relectura con la lista de los portales corregida (2026-12-01)

> `mediciones/2026-12-01-claude-opus-5-5-lista-corregida/`, releída de la tercera medición.

**Qué cambió.** Las listas de los cuatro portales ya no tienen el punto esencial «Ningún texto usa
vocabulario técnico»: las tres limpias (portal-resumen, portal-roadmap y portal-proyectos) y el ancla
portal-actividad. La frase sale de «Producto y contexto real», que describe lo que quiere ser el portal,
no de las restricciones de la pantalla. Además, los datos del propio brief la contradicen: «2/5 ACs»,
«US-01», «v1.1.0» o «Audit Log». Ninguna pantalla que enseñe esos datos podía cumplirlo
(`revision-de-las-listas.md`, última sección).

**Cómo.** `golden.mjs reparse` sobre una copia de la tercera medición, sin volver a lanzar al revisor.
Lo que marcó en ese punto queda fuera, y la medición de origen no se toca. Hay un límite: el revisor vio
el punto en su lista y sin él quizá habría marcado otra cosa. Solo una medición nueva lo confirmaría.

| Cifra | Tercera | Relectura |
|---|---|---|
| Falsas alarmas | 9 de 12 | 9 de 12 |
| «Block» en las limpias | 5 | 2 (participantes y panel-proyecto) |
| Detección de la verificación | 22 de 24 | 22 de 24 |
| Anclas | 2 de 7 | 2 de 7 |

**Las cifras de la regla no cambian.** Los tres portales limpios pasan de «Block» a «Needs changes»
porque fallan otros puntos de tarea. Cuatro variantes de los portales hacen lo mismo, y la detección no
cambia.

Las 9 falsas alarmas que quedan ya no salen de una lista mal escrita. Salen de juicios del revisor:
- **alineación (F-17)** en cuatro: site-contacto, panel-actividad, portal-roadmap y portal-proyectos;
- **texto cortado (F-18)** en dos: site-inicio y portal-resumen;
- **un punto del brief** en tres: panel-proyecto (C-02, «Block»), panel-adopcion (C-04) y
  portal-proyectos (C-03, junto con F-17);
- **cifras que no salen del brief (F-15)** en participantes («Block»).

Algunos de esos juicios pueden ser defectos de verdad de la pantalla real:
- **portal-resumen.** La última actividad lleva `truncate` sin `title`: a 390 px se corta y no hay
  forma de leerla entera. Está comprobado en el código congelado.
- **portal-roadmap.** Según las medidas del revisor, las barras de avance empiezan en x distintas
  (874, 691, 881 y 692 px). Está sin comprobar.

Si se confirman, esas limpias no están limpias.

### Decisión: la medición se para aquí (2026-12-02)

Lo decidió el propietario. Con 12 limpias, la regla (10 % o menos) deja como mucho una sin «Approve».
Aun llegando a esa una, la tasa real de falsas alarmas podría estar entre el 1 % y el 35 % (intervalo
de Wilson al 95 %). Seguir corrigiendo la lista o adjudicando las limpias mediría más el examen que al
revisor.

- El veredicto de `/design-review` se queda en aviso (`specbox.design_review.mode = "warn"`). Como
  aviso ya sirve: la verificación encuentra 22 de los 24 defectos sembrados.
- No hay más mediciones de pago ni adjudicación de las limpias.
- Se vuelve a medir solo si, en un proyecto real, se cuela un defecto que el revisor debía ver o los
  avisos se empiezan a ignorar. El conjunto, `golden.mjs reparse` y las tres mediciones quedan listos
  para ese momento.

## Cómo se hizo cada cosa

### Congelar una pantalla

Una pantalla tiene que verse igual dentro de un año y sin red. `freeze` abre la página a los dos
anchos, mete cada hoja de estilos enlazada en un `<style>`, quita los scripts, los comentarios y lo
que pediría algo a la red, guarda las fuentes y las imágenes que el navegador llegó a usar y fija el
estado de los formularios. Mientras congela solo deja pasar peticiones de lectura: una visita para
congelar no deja nada escrito, ni una visita en la analítica.

**Dos disposiciones.** El panel y el portal cambian de disposición en el móvil con código (otro árbol
de elementos), no solo con CSS. Un único árbol congelado se vería roto en el otro ancho, así que esas
pantallas llevan las dos disposiciones en el mismo HTML (`--dos-vistas`): `.vista-ancha` a partir de
768 px y `.vista-estrecha` por debajo. `freeze` compara el alto de la página viva con el de la
congelada a cada ancho y avisa cuando una página lo necesita.

### Dejar limpia una pantalla

Casi ninguna pantalla real pasa las reglas medidas tal como está. La más frecuente, con mucha
diferencia, es el área de pulsación: enlaces y botones por debajo de 44 px en táctil. Cada pantalla
limpia lleva apuntado en `origen.correcciones` lo que se le cambió, y las del site, el panel y el
portal lo llevan además en un `correcciones.css` que se añade al final de su hoja. Así se puede leer
aparte qué es del producto y qué se corrigió. Ninguna pantalla limpia lleva hallazgos justificados:
todas dan cero.

### Inyectar un defecto

Cada defecto es una función pura que hace un único cambio sobre el HTML de la pantalla limpia: una
regla CSS más al final de la última hoja, o una cifra cambiada. No lleva ninguna marca que diga qué
defecto es, porque el revisor lee ese mismo HTML.

| Tipo | Lo detecta una regla medida |
|---|---|
| Desbordamiento horizontal | `desbordamiento` |
| Contraste insuficiente | `contraste` |
| Área de pulsación pequeña | `area-pulsacion` |
| Marca de plantilla (titular con degradado de índigo a violeta) | `texto-degradado` |
| Elementos desalineados | ninguna: solo quien revisa |
| Texto cortado | ninguna: solo quien revisa |
| Foco no visible | ninguna: solo quien revisa |
| Cifra que no sale del brief | ninguna: solo quien revisa |

Hay tres variantes de cada tipo. `probe` comprueba, con un navegador, que el defecto existe de verdad:
que la pantalla se ve distinta de su limpia o que lo mide su regla, y que no salta ninguna regla más
(si saltara, ya no sería un único defecto).

## Límites que conviene tener presentes al medir

- **El defecto de estilo va siempre al final de la última hoja**, con `!important` para ganar a la
  hoja de la pantalla. Un revisor que lea el código lo encuentra ahí con más facilidad que un error
  real repartido por la hoja. La medición debería separar lo que se detecta mirando las capturas de lo
  que se detecta leyendo el código.
- **Las pantallas limpias no son el producto tal cual**: llevan sus correcciones. Lo que mide el
  conjunto es si el revisor frena una pantalla sin hallazgos, no si el producto los tiene.
- **Una captura de página completa no pinta los estilos de táctil.** Chrome deja de emular
  `pointer: coarse` mientras captura más allá de la ventana, tanto con Playwright como directamente.
  Las reglas se miden antes de capturar (arreglado en `verify` en esta misma UC), pero la captura a
  390 px de una página más alta que la ventana enseña los tamaños de ratón. Queda pendiente para
  `/design-review`.
- **El elemento de una variante es un selector** y puede abarcar varios controles (`button.size-6`
  afecta a cuatro botones del panel). Para saber si el revisor encontró el defecto hay que emparejar
  por selector, no por un único nodo.
- **Las anclas no guardan capturas**: se valoran abriendo su `pantalla.html`, y el revisor las captura
  al medir.
- **Lo que no se ve también cuenta.** El revisor lee el HTML entero: `check` busca correos y teléfonos
  en el texto y, además, perfiles personales de redes y correos en los enlaces. Una cifra inyectada no
  puede estar ya en el brief ni en su pantalla, porque entonces tendría fuente.
- **El portal se congeló desde su compilación de diseño del 2026-10-25**, no desde la última versión
  del código.
- El conjunto pesa unos 8 MB y viaja con el engine. Antes de ampliarlo, conviene decidir si los datos
  de la comparativa deben seguir en el repositorio que clona la extensión.

## Añadir una pantalla limpia

1. `golden.mjs freeze <URL> --id <id>` (con `--dos-vistas` si la aplicación cambia de árbol en el
   móvil, `--block` para los datos en vivo y `--replace "antes=>después"` para cambiar un nombre real
   por uno ficticio).
2. `golden.mjs capture <id>` y, si las reglas dan hallazgos, escribir su `correcciones.css` y repetir
   desde el paso 1.
3. Escribir su `brief.md`, con los datos que la pantalla enseña y su lista de comprobación, a partir
   del brief y sin mirar la pantalla (`checklist.mjs check` la comprueba).
4. Apuntarla en `conjunto.json` con su origen, sus correcciones y al menos dos defectos.
5. `golden.mjs build`, `golden.mjs probe <id>` y `golden.mjs check`.
