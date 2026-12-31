<p align="center">
  <img src=".github/assets/Logo SpecBox.png" alt="SpecBox Engine" width="280" />
</p>

<h1 align="center">SpecBox Engine</h1>

<p align="center">
  <strong>Programación agéntica con Claude Code, sin ceder calidad por velocidad.</strong><br/>
  v 6.65.0 — "Pliego" (sobre v6.64 "Timbre")<br/>
  <a href="https://specbox.build">specbox.build</a> · <a href="#english-version">English version below</a>
</p>

---

## ¿Qué es esto?

Un sistema que convierte a Claude Code en un compañero de equipo serio:

- **Te ayuda a ir rápido** sin saltarse trazabilidad ni calidad.
- **Aprende de tu proyecto** y deja de preguntarte lo que ya has decidido.
- **Bloquea atajos peligrosos**: commit en main, `--no-verify`, `push --force`.
- **Avisa** de los AC vagos y del código sin UC, para corregirlos antes de seguir.
- **Convive con tu flujo**: spec-driven con FreeForm/Trello/Plane según el cliente.

> The LLM provides speed. SpecBox provides quality and traceability.

---

## Lo nuevo en v6.65

**v6.65.0 — "Pliego"** reúne varios casos de uso en una sola página, y los apruebas todos con un solo sí:

- **Una página y un sí**: `/bloque EP-03` prepara lo que falte de una épica y lo deja en una página: qué se hace, qué cubre tu sí, lo
  que se ha decidido con la opción recomendada, el orden, los criterios y los casos límite. Dices que sí en el chat, una vez.
- **Hay cosas que tu sí no cubre nunca**: gastar dinero, publicar en producción, borrar datos reales, dar acceso a datos personales y
  escribir a terceros. Y si después cambia un criterio, solo te vuelve a preguntar por ese caso.
- **Los accesos, antes de empezar**: la página dice qué cuentas, claves, permisos y programas hacen falta, cuáles están ya y cómo se da
  cada uno de los que faltan. Lo comprueba sin pedir ni enseñar el valor de ninguna clave.

Necesita un tablero de SpecBox Cloud y los hooks del proyecto al día (`/actualizar`). Sin bloques, todo sigue igual.

---

## Lo nuevo en v6.64

**v6.64.0 — "Timbre"** hace que las sesiones solo se paren cuando hace falta una persona, y que sigan solas cuando contesta:

- **Solo se para con un motivo**: hay seis, como «UC por aceptar» o «decisión de producto». Con la medida `stop_reason` en «block»,
  una sesión con trabajo que le encargaste no termina sin decir uno: sigue, y al cerrar una UC pasa a la siguiente de la historia.
- **Contestas en el panel y la sesión sigue**: aceptas una UC, la devuelves con un comentario o cambias una decisión, y en menos
  de un minuto continúa sola, sin escribirle en el chat. Mientras espera no gasta: no llama al modelo.
- **El tablero sabe quién espera, por qué y desde cuándo**, aunque se apague el ordenador, y avisa cuando pasa un minuto.

Todo esto necesita un tablero de SpecBox Cloud. Ningún proyecto cambia de modo: la medida empieza en «warn».

**v6.64.1 — "Linde"** arregla `/implement` en una carpeta que acaba en `_api`: el control de fases tomaba todos los ficheros por
código y no dejaba escribir ninguno hasta acabar la base de datos. Ahora mira solo dentro del proyecto. Y dos arreglos de
seguridad en el MCP alojado.

---

## Lo nuevo en v6.63

**v6.63.0 — "Lacre"** hace que el resultado de las pruebas lo firme una máquina, y no quien escribió el código:

- **El CI, en una copia limpia**: `specbox recibo UC-XXX` repite todas las comprobaciones sobre el commit exacto, en una copia
  nueva, y firma qué criterios pasan. Lo que solo funciona en tu carpeta ya no cuela.
- **La clave la autoriza una persona**: cada equipo tiene la suya, guardada en el llavero del sistema. Quien administra el
  proyecto la autoriza o la revoca en el panel; ningún agente puede hacerlo.
- **Lo firmado y lo declarado, aparte**: SpecBox dice de cada criterio si lo firmó una máquina o si solo lo dice el agente. Con la
  medida `machine_receipt` en «block», sin la firma no se fusiona ni se cierra.

Los recibos necesitan un tablero de SpecBox Cloud y el CI local estándar. Ningún proyecto cambia de modo: la medida empieza en
«warn».

---

## Lo nuevo en v6.62

**v6.62.0 — "Precinto"** escribe las pruebas antes que el código y avisa si alguien las cambia después:

- **Las pruebas, primero**: `/implement` escribe el contrato y las pruebas de cada criterio antes de programar, y tienen
  que fallar. Así el código se ajusta a la prueba, y no al revés.
- **El examen queda sellado**: antes del código, el servidor guarda la huella de cada fichero con el que se comprueba la
  UC, como sus pruebas, su contrato y el CI. Solo salen rutas y huellas, nunca el contenido.
- **Si el examen cambia, se dice**: al fusionar, SpecBox compara lo que se entrega con lo sellado y enseña qué cambió. Con
  la medida `sealed_exam` en «block», la fusión espera a que una persona vea los cambios y acepte.

El sello necesita un tablero de SpecBox Cloud. En los demás, las pruebas también van primero y el aviso dice que no hay
sello. Ningún proyecto cambia de modo: la medida empieza en «warn».

---

## Lo nuevo en v6.61

**v6.61.2 — "Tamiz"** afina la guarda de migraciones: para un cambio de estructura contra producción aunque vaya detrás
de una consulta, y no molesta con otros hosts ni con un `echo`. Y `/stitch-loop` ya crea loops con una cuenta que tiene
acceso a Loop.

**v6.61.1 — "Vitrina"** arregla la página de la extensión en el Marketplace: las imágenes y los enlaces funcionan, y se
van tres insignias que su servicio había retirado.

**v6.61.0 — "Caballete"** diseña con Google Stitch de principio a fin, con el cupo de tu cuenta de Google:

- **Proyecto nuevo**: `/visual-setup` deja un proyecto de Stitch con tu sistema de diseño, y `/plan` encarga cada
  pantalla a su agente, con su brief y su dirección. El HTML queda en tu repo a 1440 y a 390.
- **Corregir y comentar**: `/design-review` corrige una pantalla sin que cambien las demás, y atiende los comentarios
  que dejas en el lienzo de Stitch.
- **Migrar desde Claude Design**, feature a feature: primero dice qué pasaría, después sube cada lámina con sus estados,
  y con `--volver` la deja como estaba.
- **`/stitch-loop`** conecta tu repo a Loop, la parte de Stitch que mira el código y propone mejoras, y las trae al
  tablero como UC en pendiente. Espera a que Google dé acceso a tu cuenta.
- **Migraciones ensayadas**: en un proyecto con entorno local, el hook `migration-guard` no deja que una migración sin
  ensayar llegue a producción.
- **MCP local**: la CLI y la extensión apuntan un proyecto a un MCP de tu ordenador, solo ese.

La guía paso a paso está en [doc/runbooks/stitch-canvas.md](doc/runbooks/stitch-canvas.md). Un proyecto que no usa
Stitch no cambia.

---

## Lo nuevo en v6.60

**v6.60.0 — "Albarán"** pone SpecBox al día con una orden y dice de qué versión a cuál ha pasado y qué ha hecho:

- **`npx -y specbox@latest actualizar`** deja en la última versión la copia del engine, las skills, la CLI, la
  extensión de VSCode y los hooks, agentes y sensores del proyecto. `--comprobar` dice qué cambiaría sin tocar nada.
- **Nunca pisa lo tuyo.** Un hook retocado se queda y su versión nueva va al `.new`. Lo que SpecBox ya no publica se
  nombra y se deja. No hace commits.
- **El informe**: de qué versión a cuál, cada operación, los títulos del changelog y lo que te queda a ti, en el
  terminal, en `--json` y guardado en `~/.specbox/actualizaciones/`.
- **Varios proyectos a la vez**: `--satelites` (el orquestador y sus satélites), `--todos` (todos los proyectos
  SpecBox de la máquina) y `--rama` (una rama con su commit por proyecto, sin subirla).
- **`/actualizar`** lo hace desde el chat de Claude Code y solo pregunta por los hooks retocados o retirados.
- **VSCode avisa** al abrir un proyecto atrasado, con «Actualizar» y «Más tarde», y el comando «SpecBox: Actualizar a
  la última versión» abre el informe. El aviso de siempre de la copia ya enlaza las skills nuevas.

La primera vez, una CLI anterior no conoce la orden: por eso es `npx -y specbox@latest actualizar`.

---

## Lo nuevo en v6.59

**v6.59.2 — "Rótulo"** hace que `specbox hooks status` y `hooks update` digan cuántas condiciones de hooks cambian;
antes decían que todo estaba al día mientras las cambiaban.

**v6.59.1 — "Condición"** arregla `specbox hooks update`: renovaba el fichero de un hook pero dejaba su registro con la
condición de la versión anterior, y el aviso de la UC al abrir la PR no llegaba a salir. Ahora cambia una condición que
publicó SpecBox y respeta la que retocó el proyecto.

**v6.59.0 — "Holgura"** hace que SpecBox quepa en el contexto del modelo y deje de obligarle a repetir:

- **CLAUDE.md del engine en 95 líneas** (antes 3.392). El detalle pasa a guías y a reglas cortas que cargan con los
  ficheros de su tema.
- **Skills en núcleo y referencias**: /implement cabe en lo que sobrevive a una compactación, y las 26 skills que el
  modelo puede invocar le llegan con su descripción.
- **Instrucciones para los modelos de hoy**: un solo encargo de fase, con los ficheros y las funciones que toca, y sin
  mayúsculas de presión.
- **Los hooks avisan una vez por sesión**: checkpoint, casos límite, contract first y APP-DOCS-SYNC. Las pruebas no
  esperan a ninguna fase, y el aviso de la UC sale al abrir la PR.
- **`read_skill` trae las referencias** de cada skill por el MCP alojado.
- **`specbox ritmo` cuenta los bloqueos de los hooks y las compactaciones por UC**, para medir el antes y el después.

Las puertas siguen deteniendo lo mismo. Los proyectos reciben los cambios con `specbox hooks update`.

---

## Lo nuevo en v6.58

**v6.58.2 — "Recuento"** arregla `specbox ritmo`: dos UC con el mismo identificador en tableros
distintos contaban como una, y las llamadas por UC salían infladas. Ahora cuenta cada UC por su tablero.

**v6.58.1 — "Desglose"** arregla el tope de vida de los subagentes: cuando un subagente consultaba al advisor, contaba
dos veces su contexto y podía cortarlo antes de tiempo. Ahora mide el de su última inferencia.

**v6.58.0 — "Reparto"** reparte el trabajo: los subagentes implementan y prueban lo que tocan, y el CI local de la
sesión principal prueba el resto. Lo imponen hooks, no reglas de texto:

- **Agente de fase** `specbox-fase`: herramientas justas, sin el CLAUDE.md y 150 turnos como mucho. Arranca con
  6.900 tokens frente a 70.002 del agente genérico. La revisión por riesgo usa `specbox-riesgo`, de solo lectura.
- **Control del lanzamiento**: con una UC activa no se lanza un subagente genérico, sin tipo o una bifurcación, ni un
  encargo que pida el CI local, la mutación o las e2e.
- **Tope de vida**: aviso a las 80 llamadas, «responde ya con tu resumen» a las 120 y corte 10 después.
- **Órdenes vetadas**: dentro de un subagente, el CI local, la mutación, las e2e y las esperas en bucle no arrancan.
- **CI contados**: tras tres CI completos en rojo de una UC, el cuarto espera el permiso de una persona.

`specbox hooks update` instala los hooks y los dos agentes. Las cuatro medidas que bloquean empiezan en «block» también
en los tableros que ya existían; se bajan con `set_enforcement_mode`.

---

## Lo nuevo en v6.57

**v6.57.0 — "Constancia"** hace que la mutación de PHP tarde lo justo y dé el mismo resultado con el mismo código:

- **Cada mutante lanza solo las pruebas que pasan por su línea**, no los ficheros de prueba enteros: 4,8 veces más
  rápido en el proyecto de prueba. `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` vuelve a los ficheros enteros.
- **Un mutante que llega al tiempo máximo ya no se da por muerto sin más**: se vuelve a lanzar solo, con el triple de
  tiempo, y si vuelve a llegar sale aparte como «muere por tiempo».
- **Cada pasada se guarda comprimida en `.quality/mutacion/pasadas/`** (las 5 más recientes), y el resumen dice qué
  mutantes cambian de resultado respecto a la anterior, o «Mismo resultado que la pasada anterior».

El bloque de mutación del CI local pide la CLI 6.57.0 (`npm i -g specbox`).

**v6.57.1 — "Mediana"** `specbox ritmo` da la mediana de llamadas por UC de los proyectos que entregaron alguna UC
cada semana, junto a la de la semana anterior; `--por-proyecto` enseña cada uno y `--proyecto a,b` la acota.

---

## Lo nuevo en v6.56

**v6.56.0 — "Artesano"** hace de PHP, Laravel y Eloquent un stack oficial, y la mutación deja de dar verde
con código que no sabe mutar:

- **`laravel` es un stack**: guía de arquitectura, detección por `composer.json` con `laravel/framework` y
  `artisan` (aunque haya `package.json`), CLAUDE.md con sus hooks y línea base con sus órdenes.
- **Pint antes de cada commit y PHPStan con Larastan** al validar, con PHP en la máquina o en Docker
  (`SPECBOX_PHP`).
- **`specbox mutar` muta PHP con Infection**, solo las líneas que cambia la rama; en Laravel, un hilo por base
  de pruebas con `LARAVEL_PARALLEL_TESTING=1`.
- **Nunca verde sin comprobar**: el código de un lenguaje sin mutador (Go, Dart…) deja la mutación «sin
  comprobar», y el bloque del CI local pregunta antes a la CLI qué sabe hacer.
- **Plantilla de CI local para Laravel**: secretos, calidad, pruebas, mutación e imagen de producción con
  FrankenPHP, todo en Docker con un PostgreSQL de usar y tirar.
- **La pasada por riesgo ve Laravel**: borrados de Eloquent y de esquema, Policies, Gates y los `@can` de Blade.

Un proyecto ya registrado como `unknown` pasa a `laravel` con `update_project_meta(stack="laravel")` y
`upgrade_project`. La mutación necesita la CLI 6.56.0 (`npm i -g specbox`).

**v6.56.1 — "Criba"** añade `specbox phpunit afectadas --uc UC-XXXXX`: durante una UC lanza solo las
pruebas de PHPUnit que recorren lo cambiado, según la cobertura por prueba de la última batería, y las del
grupo de la UC; sin cobertura, la batería entera, y un cambio solo de documentación no lanza nada.

**v6.56.2 — "Compás"** alinea el movimiento del VEG con «Lo que se rehúsa»: ningún arquetipo pide ya
animaciones de más de 300 ms (R-29), y la plantilla del VEG y `/visual-setup` dicen el tope.

**v6.56.3 — "Herencia"** hace que un satélite sin nivel de autopilot propio trabaje con el de su orquestador:
merge-guard deja de pedir la aceptación de una persona con el orquestador en «agresivo». Además, la CLI vuelve
a publicarse en npm (las pruebas de PHP ya no se pisan la caché de `vendor/`).

---

## Lo nuevo en v6.55

**v6.55.0 — "Relevo"** deja claude.ai/design antes de que cierre, el 14 de diciembre de 2026, y sigue
con Claude Design dentro de Claude, como lienzo:

- **`/visual-setup` lee tu proyecto**: con `design-system.tokens.json` recomienda Claude Design; sin
  él, Stitch. Si tu configuración aún apunta a claude.ai/design, te avisa y solo borra esas claves si
  dices que sí.
- **El MCP retira las cinco tools que hablaban con claude.ai/design.** Las sustituyen `/visual-setup`
  2.9.3 (publica tu sistema como Artifact), `/plan` 6.0b (un lienzo por feature) y
  `/design-review import`.
- **La guía de Claude Design** explica el paso desde claude.ai/design en 4 pasos.

Un proyecto sin `veg.providers` no cambia: sigue con Stitch. Para mover un proyecto de claude.ai/design,
la [guía de Anthropic](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude).

---

## Lo nuevo en v6.54

**v6.54.0 — "Sensor"** caza en local lo que antes cazaba una revisión con un LLM:

- **Sensores de pantalla en tu e2e**: desborde, foco, elementos importantes y tamaño táctil a cinco
  anchos, en Chromium y WebKit. `specbox e2e instalar` los deja junto a tu `playwright.config`.
- **E2e rápidas**: en paralelo, con datos propios por prueba, y `specbox e2e afectadas --uc` lanza solo
  las pruebas de lo que cambia. En el portal, la batería pasó de 197 s a 66 s.
- **Las pruebas prueban**: `specbox mutar` y el bloque de mutación del CI local mutan solo lo cambiado
  y se ponen en rojo si un mutante sobrevive.
- **Casos límite antes del código**: /plan recorre siete clases de casos límite por UC y la persona
  decide cada uno.
- **Un LLM solo donde hay riesgo**: una regla decide si la historia toca acceso, permisos, pagos,
  borrados o migraciones. Si los toca, una sola revisión por historia, y sus hallazgos quedan como
  pruebas.

100% backwards-compatible. `npx specbox@latest hooks update` trae los avisos nuevos;
`npx specbox@latest e2e instalar`, los sensores.

---

## Lo nuevo en v6.53

**v6.53.0 — "Tijera"** corta el gasto de las revisiones. Lo que decide una regla lo comprueba el
ordenador en local:

- **Sin revisiones en cadena**: /implement y /fix ya no lanzan AG-08, AG-09a ni AG-09b en subagentes,
  ni el evaluador aislado antes de fusionar. Con ellos, una UC entregada pasó de 110 llamadas a 356
  (medido el 2026-12-05).
- **Lo que las sustituye**: el CI local (lint, pruebas y cobertura) y las pruebas de cada criterio,
  escritas por la misma sesión. Fuera del autopilot «agresivo», además, la aceptación de una persona en
  el panel (`human_acceptance`).
- **`specbox ritmo`**: llamadas, subagentes y contexto por UC y por semana, leídos de los registros
  locales de Claude Code y sin red.
- **Hooks desde cualquier carpeta**: los registros llevan `$CLAUDE_PROJECT_DIR`. `specbox hooks
  update` reescribe las rutas antiguas, y con `--global` quita los registros de `~/.claude/settings.json`.
- **Ninguna PR con el CI local en rojo**: `ci-local-pr-guard` detiene `gh pr create` si el CI local
  no está en verde y completo en el commit actual.

100% backwards-compatible: `human_acceptance` empieza en «warn» y `record_review_verdict` se sigue
aceptando. Para las rutas nuevas de los hooks, `npx specbox@latest hooks update` en cada proyecto.

---

## Lo nuevo en v6.52

**v6.52.0 — "Lupa"** mira cada pantalla más de cerca antes de que la vea el revisor:

- **Cinco anchos y zoom**: 1440, 1024, 768, 390 y 320 px, y el zoom del navegador al 200 %; lo que solo
  falla con zoom va aparte.
- **Datos de peor caso**: los textos al doble y las listas por tres; lo que solo entonces desborda o se
  corta sale como aviso.
- **Accesibilidad**: con el axe-core del proyecto, sus fallos graves son un punto fijo más (F-21); sin él,
  el informe dice «sin medir».
- **Tras cada interacción**: hasta 3 interacciones del brief (clic, foco o encima), con captura y reglas
  en ese estado y un punto por cada una en la lista.
- **«Lo que se rehúsa», con fecha y contador**: la lista lleva versión, fecha y fuente por entrada, y
  `verify` cuenta sus marcas en cada pantalla; con 3 o más avisa de una pantalla de plantilla, y lo que
  el brief pide no cuenta.

100% backwards-compatible: el veredicto de diseño sigue en aviso y las marcas no lo cambian.

---

## Lo nuevo en v6.51

**v6.51.0 — "Casilla"** convierte la rúbrica del revisor de diseño en una lista de comprobación:

- **La lista sale del brief**: cada pantalla lleva sus puntos (las preguntas, las piezas, los datos y
  las restricciones del brief, cada uno con su frase), más los puntos fijos de su plataforma, uno por
  cada regla que se mide.
- **El revisor marca casillas, no pone nota**: cada punto cumple, no cumple o no aplica, con la zona de
  la captura que lo justifica. Un «no cumple» sin zona no cuenta.
- **El veredicto lo calcula un guion**: Block si falla un punto esencial, Needs changes si falla uno de
  tarea o una regla medida, y Approve si no; la estética da nota pero no frena.
- **La tercera medición**: el revisor ya aprueba pantallas limpias (falsas alarmas 9 de 12; antes 12 de
  12) y detecta 22 de 24 defectos. Aún no cumple la regla, así que su veredicto sigue en aviso.

100% backwards-compatible: el veredicto de diseño sigue en aviso por defecto y la puerta de diseño lee
las verificaciones de antes.

---

## Lo nuevo en v6.50

**v6.50.0 — "Vara"** mide al revisor de diseño antes de dejarle bloquear nada:

- **Un conjunto dorado**: 12 pantallas limpias de cuatro productos, 24 variantes con un único defecto
  inyectado (8 tipos) y 7 anclas valoradas por el propietario, todo regenerable con una orden.
- **Una orden que mide al revisor**: lo pasa por cada pantalla en una carpeta aislada y da tres cifras
  (falsas alarmas, defectos detectados por tipo y acuerdo con las anclas), comparadas con la medición
  anterior.
- **La primera medición, publicada**: el revisor encuentra los defectos, pero no aprueba ninguna
  pantalla limpia. No cumple la regla (falsas alarmas del 10 % o menos y detección del 80 % o más), así
  que su veredicto sigue en aviso. La siguiente palanca es la rúbrica.

100% backwards-compatible: el veredicto de diseño sigue en aviso por defecto.

---

## Lo nuevo en v6.49

**v6.49.0 — "Cláusula"** pone un contrato delante de cada prueba de aceptación:

- **El contrato de cada criterio**: antes de generar ninguna prueba, AG-09a escribe sus
  precondiciones, sus postcondiciones y lo que el criterio no define. Cada prueba cita lo que
  comprueba y el informe de evidencia enseña el contrato junto al resultado.
- **Medido antes de imponerlo**: con 50 fallos sembrados en 5 UC, las pruebas desde el contrato
  detectaron 94 de 100 frente a 91 sin él, sin falsos positivos. Por eso el contrato es lo de siempre.
- **La medida `contract_first`**: en «block», no se escriben pruebas de aceptación sin el contrato
  completo; nace en «warn».

100% backwards-compatible: la medida nace en «warn» y un proyecto puede apagar el contrato.

---

## Lo nuevo en v6.48

**v6.48.0 — "Remiendo"** trae un camino ligero para los bugs pequeños:

- **/fix**: un arreglo sin PRD ni plan, pero con rastro. Primero una prueba que reproduce el bug y
  falla; después una UC con un criterio que aprueba una persona (en la historia que digas o en
  «Arreglos sin PRD»), la rama `fix/`, el arreglo, el recibo con la prueba, la revisión y el cierre
  en el tablero.
- **Para cuando deja de ser pequeño**: con más de 5 ficheros (sin contar sus pruebas), un contrato de
  API o una migración de datos, /fix para y propone /prd. Si el bug no se puede reproducir con una
  prueba, propone /feedback.
- **/manual-test con tablero** arregla cada bug de código con /fix, y sin tablero sigue como siempre.

100% backwards-compatible: no hay medida nueva y sin tablero /fix solo dice que lo necesita.

---

## Lo nuevo en v6.47

**v6.47.0 — "Spec viva"** cierra la puerta del CI local con dos piezas:

- **El radio de impacto**: cada commit sale clasificado por lo que toca (contrato de API, migración de
  datos, dependencias o código interno). En «block», un contrato o una migración espera a que una
  persona lo apruebe, también en autopilot.
- **Una spec viva por funcionalidad**: `doc/spec/<funcionalidad>.md` dice lo que el sistema hace hoy,
  con los criterios de las UC cerradas, y el PRD que ya está entregado entero queda marcado como superado.

100% backwards-compatible: la medida nace en «warn» y ningún PRD queda superado por actualizar.

---

## Lo nuevo en v6.46

**v6.46.0 — "La puerta"** pone una puerta en el CI local entre el código y su spec:

- **La puerta de desviación**: `specbox drift` muestra cada fichero que cambia la rama con la UC que
  lo reclama, o «sin UC», y nombra las dependencias que el plan no declara. En «block», el CI falla.
- **Lo cerrado se recuerda**: el tablero guarda los ficheros que cambió cada UC cerrada, y un cambio
  posterior en ellos avisa con la propuesta de revisar sus criterios.

100% backwards-compatible: la medida nace en «warn» y una UC cerrada antes no avisa.

---

## Lo nuevo en v6.45

**v6.45.0 — "Hilo conductor"** une cada criterio con su fase, su código y su prueba:

- **El plan dice qué cubre cada fase**: cada fase lleva sus criterios y los ficheros que espera tocar,
  y la tool nueva `check_plan_contract` avisa del criterio que ninguna fase cubre.
- **El recibo dice qué lo implementa**: los ficheros, la prueba y la fase de cada criterio, en los
  cuatro backends, y `get_uc` los devuelve.
- **Al cerrar, lo hecho frente al plan**: cada fase lista lo que sobra y lo que falta.
- **Cada criterio, por su prueba**: con el `results.json` de las pruebas de aceptación, un criterio
  pasa solo si su prueba pasa.

100% backwards-compatible: un plan anterior sigue funcionando y el informe dice que falta la relación.

---

## Lo nuevo en v6.44

**v6.44.0 — "Visto previo"** hace que una persona dé el visto bueno a los criterios antes de implementar:

- **Aprobar los criterios** — la tool nueva `approve_criteria` guarda quién aprobó los criterios de una
  UC y cuándo; /prd lo pregunta al sembrar y el autopilot nunca lo hace por la persona.
- **Un cambio pide otra aprobación** — reescribir, añadir o retirar un criterio deja la UC sin aprobar.
- **La medida `ac_approval`** — en «block», `start_uc` no arranca una UC sin aprobar y `find_next_uc`
  no la propone; en «warn», el valor de partida, avisa y propone primero las aprobadas.

100% backwards-compatible: la medida empieza en «warn» y las UC abiertas al endurecerla cuentan como
«aprobadas por migración».

---

## Lo nuevo en v6.43

**v6.43.0 — "Para siempre"** hace que lo que se acepta al final sea lo que se pidió con ese id:

- **Un criterio conserva su id para siempre** — `delete_ac` lo retira con un motivo y no renumera
  los demás; el retirado sigue visible en `get_uc` con su motivo, su fecha y sus recibos, y su id no
  se vuelve a usar.
- **Volver a sembrar no reescribe en silencio** — `import_spec` deja como está una UC que ya existe
  y avisa con la diferencia; solo la cambia con `on_existing_uc="apply"`.

Los totales de criterios que ven el panel, el portal y la app no cambian con esta versión.

---

## Lo nuevo en v6.42

**v6.42.0 — "Otra mirada"** hace que quien implementa una UC no sea quien le da el visto bueno:

- **Revisión independiente antes de fusionar** — con la medida `independent_review`, la fusión pide
  que una persona acepte la UC en el panel o, en autopilot «agresivo», el «aceptada» de un evaluador
  aislado en otro contexto. El tablero sabe quién implementó y rechaza un veredicto suyo.
- **La aceptación llega antes de fusionar** — una persona acepta o devuelve con motivo una UC en
  revisión desde el panel (v0.28.0 «Visto bueno»).
- **Lo que cuesta cada UC** — el hook nuevo `uc-usage` registra los tokens reales de cada UC, y
  `get_project_kpis` da el tiempo de revisión (p50 y p90) y los tokens por UC y por criterio.

100% backwards-compatible: la medida empieza en «warn» y las UC anteriores salen «estimado».

---

## Lo nuevo en v6.41

**v6.41.0 — "Con recibo"** hace que «hecho» signifique lo mismo para quien implementa y para quien revisa:

- **Cerrar una UC pide cada criterio con un recibo que pasa** — con la medida `closing_evidence` en
  «block», `complete_uc` no cierra y dice qué criterio falta y por qué; en «warn», cierra y lo avisa.
- **Fusionar, también** — el hook nuevo `merge-guard` aplica la misma regla antes de `gh pr merge`, y
  `/implement` marca los criterios antes de fusionar: una prueba de aceptación que falla no se fusiona.
- **FreeForm guarda los recibos de cada criterio**, con quién lo marcó, igual que native.

100% backwards-compatible: la medida empieza en «warn» y las UC ya cerradas no se revalidan.

---

## Lo nuevo en v6.40

**v6.40.0 — "Por escrito"** deja escrito, junto a la spec, lo que antes solo vivía en la conversación:

- **Cada criterio dice cómo se comprueba** — prueba automática, prueba manual, revisión o medida; un criterio
  nuevo sin ella sale con el aviso `no_verification`.
- **Cada historia dice qué queda fuera** — sus exclusiones viajan al tablero con `import_spec`; una historia sin
  ellas se crea igual y sale con el aviso `no_exclusions`.
- **El PRD dice qué; el plan, cómo** — el formato 2 del PRD deja el stack y los ficheros para el plan y solo
  nombra ficheros en «Restricciones de implementación»; la tool `check_prd_format` lo comprueba.
- **Las alternativas descartadas quedan junto a la spec** — opción, motivo y quién la descartó, o «Ninguna».

100% backwards-compatible: todo avisa y nada detiene el trabajo; los criterios y los PRD que ya existían no
reciben avisos nuevos.

---

## Lo nuevo en v6.39

**v6.39.0 — "Umbral"** comprueba la spec en la puerta de la UC:

- **`start_uc` mide los criterios antes de reservar** — con la medida `spec_quality` en «block», una UC sin
  criterios o por debajo del umbral del proyecto (1,0 por defecto) no arranca, y la respuesta dice qué criterio
  falla y por qué; en «warn», arranca con el aviso.
- **Lo que falta por decidir queda marcado** — una marca `[POR DECIDIR: …]` en la UC o en un criterio detiene el
  arranque con `pending_decisions` en «block»; las plantillas de PRD y plan ganan «Pendiente de decidir».
- **Los criterios usan lenguaje normativo y límites con cifra** — «debería» o «rápido» sin número dejan de pasar;
  una cifra de rendimiento sin red, volumen ni dispositivo avisa. Solo para criterios escritos desde esta versión.

100% backwards-compatible: las dos medidas empiezan en «warn» y los criterios que ya existían no cambian de
veredicto.

---

## Lo nuevo en v6.38

**v6.38.0 — "Lo justo"** da al agente lo que necesita y nada más, y deja la spec al día en la misma PR:

- **El CLAUDE.md de plantilla pasa de 390 a 160 líneas** — se quedan el Quality Contract, la comprobación de la
  memoria persistente y el recorrido de la UC; lo demás vive en las skills y en las guías. `upgrade_project` solo
  cambia las zonas de la plantilla y conserva las secciones del proyecto; un CLAUDE.md anterior recibe antes una
  propuesta con lo que sale y adónde va.
- **La zona «roadmap» solo viaja cuando se pide** — los cambios de estado responden como en la 6.36 salvo que el
  hook la pida.
- **El presupuesto de contexto se mide** — cada subagente queda registrado con su tamaño; en «block», el que pasa
  del presupuesto no se lanza.
- **El PRD cambia en la misma PR que el código** — el hook nuevo `prd-sync-guard` lo revisa antes de fusionar; una
  UC sin PRD pasa marcada con un motivo.

100% backwards-compatible: las dos medidas nuevas empiezan en «warn» y el CLAUDE.md de un proyecto no cambia sin
`upgrade_project`.

**v6.38.1 — "Sin atascos"** desatasca la copia del engine que gestiona la extensión: desde la 6.34.0 se quedaba en
esa versión porque la reconstrucción dejaba un cambio en `package-lock.json`; ahora no lo deja y la extensión cura
las copias ya atascadas al actualizar. Y `prd-sync-guard` encuentra los PRD con nombre propio en su carpeta.

---

## Lo nuevo en v6.37

**v6.37.0 — "A la vista"** hace que los hooks vean el proyecto de verdad, también con el MCP remoto:

- **La UC activa queda marcada en el proyecto** — `start_uc` devuelve el marcador y un hook lo escribe; los
  avisos de «código sin UC activa» dejan de salir con una UC en curso.
- **El push deja de avisar en falso** — tras marcar los criterios y pasar la UC a revisión no hay aviso; si falta
  algo, dice qué criterios o que la UC no está en revisión.
- **La reserva se comprueba con el tablero** — si otra persona tiene la UC o la reserva se liberó, el aviso lo
  dice; sin red se usa la reserva guardada y se avisa.
- **Los proyectos dados de alta con la extensión se reconocen** — y la primera medida de EP-20 que actúa,
  `commit_on_main`, empieza en «warn» para ellos; los de siempre conservan el bloqueo del commit en main.
- **El roadmap del canon sigue al tablero** — la zona «roadmap» de `app_prd.md` se regenera tras cada cambio de
  estado, en el orquestador y solo en main.

100% backwards-compatible: nada que ya bloqueaba deja de hacerlo, y lo que se enciende por primera vez avisa.

---

## Lo nuevo en v6.36

**v6.36.0 — "Convivencia"** prepara SpecBox para imponer lo que la spec pide sin romper los proyectos
que ya trabajaban con él:

- **Un modo por medida y por proyecto** — cada medida que puede detener el trabajo está en «off», «warn» o
  «block», y se guarda con el tablero (native o FreeForm). Un proyecto que ya existía empieza con todo en
  «warn»; uno nuevo, con el modo de proyecto nuevo de cada medida, que hoy también es «warn».
- **Nada se endurece a ciegas** — pasar una medida a «block» enseña antes cuántas UC abiertas detendría y
  por qué, y pide confirmación. Las UC que ya estaban abiertas quedan «anteriores a la regla» hasta que cambie
  su texto o sus criterios.
- **Saltar un bloqueo deja rastro** — exige un motivo, vale una vez y queda quién, cuándo y por qué. El
  informe enseña el porcentaje de saltos de cada medida.
- **Una medida solo nace en «block» con datos** — 14 días bloqueando en los tableros de EmbedBuild, al menos
  20 bloqueos y un 10 % de saltos o menos.

100% backwards-compatible: ninguna medida pasa a «block» sola, y Trello y Plane solo avisan.

---

## Lo nuevo en v6.35

**v6.35.0 — "Palabra"** hace que el engine diga solo lo que cumple y cumpla lo que dice:

- **La documentación dice lo que pasa** — el Definition Quality Gate avisa de los criterios vagos, spec-guard
  deja una nota si no hay UC activa, y Spec-Code Sync lista los ficheros de cada fase sin compararlos aún con el
  plan. Lo dicen
  las skills, las reglas, este README y las instrucciones que el MCP manda a los clientes, y una prueba falla si
  la promesa vuelve sin el código que la cumpla.
- **El arranque de sesión lee el canon** — el stack, el backend de tracking y el autopilot de
  `doc/app/app_spec.md` entran al empezar la sesión, como prometía CLAUDE.md.
- **El presupuesto de contexto ve a los subagentes** — el guard escucha la herramienta `Agent`, que es la que
  usa Claude Code.
- **Un proyecto nuevo nace con el discovery en «warn»** — `onboard_project` y la extensión lo escriben al crear
  los ajustes; un proyecto que ya existía no cambia.
- **`add_uc` sigue la numeración de la historia** — en un tablero que numera `UC-{historia}{NN}` la nueva UC
  continúa la serie; acepta un `uc_id` explícito y no crea nada si el id choca con otra historia.

100% backwards-compatible: los proyectos existentes conservan sus ajustes, y los tableros numerados de forma
correlativa siguen con la regla de antes.

---

## Lo nuevo en v6.34

**v6.34.0 — "Foto fija"** hace que `get_marketplace_stats` lea la foto diaria de lo que se ve desde fuera,
guardada en la base:

- **Una foto cada día** — una tarea del servidor guarda cada mañana las instalaciones y actualizaciones del
  Marketplace, las descargas de npm y las estrellas de GitHub. La herramienta las lee de ahí, con su
  crecimiento y su serie diaria, en lugar de depender de un workflow que nunca guardaba nada.
- **Solo cifras públicas** — el tráfico de GitHub no sale de la herramienta. Sin foto todavía, lo dice y por
  qué, sin detalles internos.

100% backwards-compatible: `total_installs` y `daily_series` mantienen su forma; nada cambia en la extensión.

---

## Lo nuevo en v6.33

**v6.33.0 — "Latido"** hace que SpecBox sepa cuánta gente lo usa, sin saber quién es nadie:

- **La activación por fin cuenta** — antes la extensión mandaba un identificador vacío cuando no se instalaba
  desde la web, la base la rechazaba y no se registró ninguna desde junio. Ahora cada instalación tiene su
  identificador aleatorio y dice si llegó por la web o directamente desde el Marketplace.
- **Un latido anónimo al día** — la extensión avisa como mucho una vez al día de que sigue en uso, con la
  versión, la plataforma, la versión de VS Code y el tipo de board de la carpeta abierta. Nada de rutas,
  nombres ni correos.
- **Se apaga con la telemetría de VS Code** — con `telemetry.telemetryLevel` en `off` no se envía nada; el
  README de la extensión dice qué se envía y cada cuánto.

100% backwards-compatible: nada cambia en el engine ni en el MCP; solo la extensión.

**v6.33.1 — "A la primera"** cuenta cada instalación nueva del Marketplace en su primer arranque: en la 6.33.0
la activación esperaba a que se contestara el aviso de instalación del engine. Y el engine se prueba en local,
con el mismo CI estándar que el resto del ecosistema.

---

## Lo nuevo en v6.32

**v6.32.0 — "Sello"** hace que el justificante de cada criterio diga qué demuestra y deje de valer cuando cambia
lo aceptado:

- **Reescribir un criterio hecho lo deja pendiente** — y la aceptación de su UC cae: lo que se comprobó era el
  texto anterior. Pasa por cualquier vía (`update_ac`, una importación o SQL directo) y la respuesta avisa.
- **Cada justificante lleva su commit** — `mark_ac` acepta el commit y el repositorio con los que se comprobó
  el criterio; `/implement` los pone solo y enlaza a ese commit, no a `main`.
- **«Sin prueba que se repita»** — `get_uc` marca los criterios hechos que ninguna prueba automática vuelve a
  comprobar (solo tienen una captura, un enlace o una nota).

100% backwards-compatible: los justificantes anteriores siguen ahí, sin commit, y la marca se calcula al leer.

---

## Lo nuevo en v6.31

**v6.31.0 — "Mudanza"** acompaña la mudanza de la base de SpecBox a un Supabase propio, en la misma máquina
que el MCP alojado y el panel, sin cuotas de tráfico:

- **Un tope por identidad en el MCP alojado** — nadie pasa de 1.200 llamadas por hora ni de 5.000 al día;
  pasado el tope, la tool responde `RATE_LIMITED` y dice cuándo volver. Muy por encima de lo que hace una
  persona trabajando.
- **`get_uc` más ligero** — lee solo la UC pedida y su historia: de 19–20 KB a 3–4 KB en una historia grande.
- **La extensión, a la base nueva** — el evento de activación (anónimo, una sola vez) va a
  `supabase.specbox.build`.

100% backwards-compatible: los proyectos no tienen que cambiar nada.

---

## Lo nuevo en v6.30

**v6.30.0 — "Juego limpio"** hace de SpecBox **fair source**: el engine, la CLI y la extensión pasan a la
licencia FSL-1.1-ALv2 y se usan gratis, también en producción y con clientes, sin firmar nada:

- **Licencia FSL-1.1-ALv2** — cualquier uso salvo ofrecer un producto o un servicio que compita con SpecBox;
  cada versión pasa a Apache 2.0 a los dos años. Las versiones anteriores a la 6.30.0 conservan la BSL 1.1
  (engine) y la MIT (CLI y extensión). Autoría en `NOTICE`.
- **Servicios y soporte** — `SERVICES.md` sustituye a la licencia comercial: consultoría, implantación,
  formación y soporte, sin contrato para usar el engine en producción.
- **Sin preguntar para leer** — la plantilla de proyecto deja usar sin pedir permiso las 99 tools del MCP de
  SpecBox que solo leen (`get_*`, `list_*`, `read_*`, `find_next_uc`…); las que escriben siguen preguntando.

100% backwards-compatible: los proyectos reciben los permisos nuevos al actualizar la plantilla.

---

## Lo nuevo en v6.29

**v6.29.0 — "Candado"** cierra puertas: lo que el MCP lee, lo que el servidor deja pasar sin cuenta, lo que
un proyecto deja hacer a Claude sin preguntar y lo que la extensión ejecuta:

- **Las tools de solo lectura no salen de su carpeta.** Planes, hooks, skills, prompts de agentes,
  documentación y evidencias se leen solo dentro de su carpeta; un nombre con ruta se responde como uno
  que no existe.
- **El servidor remoto no arranca sin política de transporte.** Hay que declarar `SPECBOX_TRANSPORT_AUTH`
  (`off`, `grace` o `enforce`), y la imagen instala dependencias fijadas y comprobadas una a una.
- **La plantilla de proyectos pide permiso** para ejecutar comandos y abrir webs, y prohíbe leer tus
  credenciales y `.env`. El modo sin preguntas se activa en tu `settings.local.json`.
- **La extensión no ejecuta nada de la carpeta abierta** y sigue las versiones publicadas: el clon del
  engine solo cambia cuando aceptas una versión, y «Later» espera de verdad.

Si despliegas el engine con Docker, declara `SPECBOX_TRANSPORT_AUTH`; si quieres el autopilot sin preguntas,
mira `doc/guides/permisos.md`.

**v6.29.1 — "Bisagra"** hace que esas puertas se abran para quien debe pasar: FreeForm con el MCP alojado
funciona desde `/app-init`, la extensión pide la cuenta de GitHub también en FreeForm antes de que el MCP la
exija el 30 de octubre (gratis; el board sigue en tu repositorio), las skills de SpecBox se vuelven a leer con
la plantilla de permisos, y se arreglan el freno de discovery, los scripts de las skills, el lint previo al
commit, los valores heredados por `/prd` y `/plan` y `/handoff`.

**v6.29.2 — "Tesela"** hace que FreeForm con el MCP alojado aguante un proyecto real: el tablero viaja en
fragmentos (crear una UC en un tablero de 134 elementos pasa de ~113 KB a ~0,6 KB, sin repetir ids),
`npx specbox hooks update` pone al día los hooks del proyecto sin pisar los que tocaste, `/implement` ya no
necesita el Python del engine, y la clave de Stitch viaja en una cabecera, no por la conversación.

---

## Lo nuevo en v6.28

**v6.28.0 — "Plural"** pasa de «la sesión» a «las sesiones»: cada satélite del ecosistema manda su latido al
board del orquestador, y con varias sesiones trabajando a la vez el panel y la app las ven todas, no solo la
última:

- **Todas las sesiones vivas de un proyecto.** Una vista nueva del board lista cada sesión sin terminar con
  latido en los últimos quince minutos, con su UC, su fase y si espera una respuesta, y `get_live_session`
  las devuelve en `sessions`, de la del último latido a la más antigua. La sesión «viva» de siempre no
  cambia.
- **La publicación de la extensión comprueba la etiqueta.** Si la etiqueta no es la versión de la extensión,
  se para antes de empaquetar y enseña las tres versiones.

100% compatible hacia atrás: `session` y `v_live_sessions` siguen igual, y la vista nueva ya está en el board
de producción.

---

## Lo nuevo en v6.27

**v6.27.0 — "Bolsillo"** pone el board en el bolsillo: el engine le cuenta qué hace cada sesión, qué
decisiones esperan a una persona y qué merece un aviso, que es lo que el panel y la app SpecBox Mobile
necesitan para vigilar las sesiones en autopilot desde el teléfono:

- **Latido de cada sesión.** Un hook nuevo manda al board la UC, la fase y si la sesión espera una
  respuesta, cada vez que algo cambia o cada dos minutos, sin bloquear nunca. El panel y la app ven qué
  sesiones están vivas y en qué están.
- **Decisiones aplazadas.** Con la cola activa (`autopilot.queue_enabled`), el autopilot sigue con la
  opción por defecto y deja la decisión en el board; se resuelve desde el panel, la app u otra sesión, y
  la sesión siguiente la aplica al arrancar.
- **Eventos de aviso.** El board apunta, en la misma transacción del cambio, cuándo una UC se hace, una
  historia se cierra, una UC queda lista para aceptar o una sesión espera o se para. Sin texto de specs
  ni datos personales.
- **El linter de commit analiza proyectos Dart 3.12**, que rechaza la opción que usaba.

100% compatible hacia atrás: sin la cola activa, el autopilot pregunta como siempre, y las tablas nuevas
ya están en el board de producción.

---

## Lo nuevo en v6.26

**v6.26.0 — "Extensión"** arregla la extensión de VSCode en Windows y hace que diga qué falta:

- **Instalar ya no borra las skills en Windows.** Instalar e inicializar un proyecto podía vaciar, a
  través de los junctions de `~/.claude/skills`, las 26 skills de la copia del engine.
- **La copia del engine se repara sola**: al arrancar, la extensión repone desde git lo que se borró y
  dice cuántas skills ha recuperado. Nunca toca un fichero modificado ni una copia en otra carpeta.
- **«Instalar Engine» solo dice que ha terminado si las skills funcionan**; si falta alguna, la nombra
  y ofrece la comprobación de salud.
- **El diagnóstico separa engine y skills**: la fila Engine enseña la versión y el contador cuenta
  solo las 26 de SpecBox (0/26 … 26/26), con las que faltan y cómo reponerlas.
- **El aviso tras actualizar no contradice al panel** y nombra el comando real, «SpecBox: Inicializar
  Proyecto», con un botón.

**v6.26.1** publica la extensión en el Marketplace con un icono de 1024×1024, el máximo que ahora admite.

---

## Lo nuevo en v6.25

**v6.25.0 — "Lienzo"** trae al proyecto lo que se diseña en Claude Design:

- **`/plan` crea un lienzo por feature**, con dos artboards por pantalla (1440 y 390) a partir del
  brief, el sistema de diseño del proyecto instalado y sus componentes reales.
- **`/design-review import`** trae los artboards aprobados a `doc/design/`, como HTML que funciona sin
  el motor del lienzo y que dice de qué lienzo y versión sale. Si nada cambió, no escribe nada.
- **`/design-review comments`** convierte cada comentario del lienzo en una corrección o, si pide
  otra cosa, en feedback del criterio afectado.
- **`/visual-setup` publica el sistema de diseño** desde los tokens del proyecto, para que el lienzo
  pinte con él sin declarar nada.
- **Los hooks avisan o bloquean de verdad**: las guardias paran la acción antes de que ocurra y los
  avisos llegan al agente como nota.

---

## Lo nuevo en v6.24

**v6.24.0 — "Criterio"** enseña al engine a juzgar lo que diseña, no solo a generarlo:

- **`/design-review`** — antes de dibujar una pantalla, un brief (para quién, qué tres preguntas responde y con qué datos reales) y una dirección visual revisada contra lo que saldría por defecto. Sin brief no hay diseño.
- **`/design-review verify`** — capturas a 1440 y 390, el scroll horizontal medido y reglas que dicen dónde está cada fallo (contraste, áreas de pulsación, `transition: all`, movimiento reducido…), y un revisor que no diseñó la pantalla con su veredicto. También en Flutter, con capturas de las pruebas de widgets y sin simulador.
- **`/implement` verifica cada pantalla** y deja el veredicto en la PR y en la evidencia. Por defecto avisa; con `specbox.design_review.mode: "block"`, un «Block» para el paso a revisión.
- **`/plan` critica cada candidato** de Stitch o Claude Design antes de guardarlo, y **`/visual-setup`** propone una dirección propia en vez de estéticas prefabricadas.
- **Los hooks vuelven a ejecutarse** — sus condiciones eran expresiones regulares que Claude Code nunca casaba. La guía de hooks explica cómo se escriben.

Todo avisa por defecto: ningún proyecto se bloquea sin pedirlo.

---

## Lo nuevo en v6.23

**v6.23.0 — "Poda"** corta lo que ya había avisado que se iría:

- **Los milestones se van** — `set_uc_milestone`, `set_uc_milestone_batch`, `get_milestone_status`, `rebalance_milestones` y `milestone_acceptance_check` desaparecen, y `update_uc`, `update_us`, `add_uc` y `get_satellite_queue` ya no aceptan `milestone`. Agrupa el trabajo con épicas (`add_epic`, `set_us_epic`, `list_epics`, `get_epic`).
- **`get_board_diff` compara lo que le envías** — le mandas tus dos instantáneas del board y te dice qué cambió; el servidor alojado ya no busca esos ficheros en su disco.

Una llamada a una tool de milestones responde ahora que la tool no existe.

---

## Lo nuevo en v6.22

**v6.22.0 — "Cerrojo"** echa el cerrojo a lo que el servidor alojado abría a quien nombrara un proyecto, y pone las tools de Stitch al día con su API:

- **La clave de Stitch vive solo en tu sesión** — el servidor ya no la guarda en disco, y otra sesión que nombre tu proyecto no puede usarla. `/plan` y `/visual-setup` la vuelven a enviar en cada sesión.
- **El estado de un proyecto solo lo toca quien lo ve** — en el servidor alojado, la telemetría, la actividad y la evidencia de auditoría exigen que el proyecto sea tuyo, y los errores solo listan tus proyectos.
- **El servidor alojado no lee ni escribe tu disco** — las tools que reciben una ruta de tu máquina responden antes de tocar nada; úsalas con el MCP local. Cambiar de backend devuelve los cambios de tus ficheros para que los escribas tú.
- **Una prueba impide que vuelva a pasar** — recorre todas las tools registradas y falla si una nueva abre alguno de estos huecos.
- **Stitch, al día** — llamadas con la forma actual de la API, errores que llegan como errores, esperas de 6 minutos sin repetir la generación, modelo por defecto `GEMINI_3_8_FLASH`, sistemas de diseño de la cuenta y proyectos compartidos.

Con el MCP alojado cambia una cosa: las tools de documentos canónicos, cola, decisiones y estado de implementación responden con un aviso en vez de usar el disco del servidor. Con el MCP local todo sigue igual.

**v6.22.1 — "Llave"** devuelve esas tools al MCP alojado: les envías tus ficheros y te devuelven lo que hay que escribir, sin que el servidor toque su disco. Además, el MCP lee del board solo lo que necesita y la extensión pregunta quién eres cada 30 minutos en vez de cada minuto.

**v6.22.2 — "Mesura"** hace que la pestaña de cambios de la extensión en el Marketplace vuelva a decir qué cambia en cada versión.

---

## Lo nuevo en v6.21

**v6.21.0 — "Gavilla"** ata las historias en épicas, como espigas en un haz:

- **Épicas en el board** — por encima de la historia hay una sola agrupación, la épica, con nombre, objetivo y orden. Su estado y su avance no se escriben: se deducen de sus historias, y sin criterios no inventa un 0 %.
- **Todo el flujo las conoce** — seis tools para crearlas y consultarlas; las lecturas dicen la épica y el satélite de cada historia y caso de uso; `/prd` pregunta a qué épica va la feature y la siembra la crea; `/implement EP-NN` trabaja una épica de principio a fin.
- **Verificado no es aceptado** — el board guarda aparte la aceptación de una persona, que se anula sola si la UC deja de estar hecha, y la home pública cuenta cuántas UC cerradas aceptó alguien.
- **Cada proyecto solo se lee desde dentro** — las lecturas del board comprueban la membresía igual que las escrituras, y abrir sesión no hace miembro a nadie.
- **Los milestones se retiran en la 6.23.0** — siguen funcionando dos versiones más y avisan en cada respuesta; usa las épicas.

100% backwards-compatible: sin épicas, el board y el autopilot responden como siempre.

---

## Lo nuevo en v6.20

**v6.20.0 — "Cableado"** hace que los hooks que SpecBox promete lleguen conectados:

- **Los proyectos reciben todos los hooks** — la plantilla activa los siete que el engine usaba y no llegaban a los proyectos: retomar la sesión con el traspaso, avisar antes de leer ficheros enormes, el presupuesto de contexto y la propiedad de ficheros de los subagentes de `/implement`, las rutas de FreeForm, el gate de discovery y el de los documentos canónicos. Ninguno bloquea por defecto.
- **La extensión avisa de un hook roto** — «Comprobar salud» lista cada hook que un proyecto configura y no tiene en disco. Un hook que no arranca no protege.
- **`CLAUDE.md` cuenta lo que hay** — skills, hooks y agentes completos y comprobados en cada PR; el auditor de `/audit` pasa a AG-11.

100% backwards-compatible: ningún hook nuevo bloquea por defecto y no hay migraciones.

---

## Lo nuevo en v6.19

**v6.19.0 — "Escaparate"** hace que lo que el engine enseña en público cuadre con lo que tiene:

- **Un escaparate con recibos reales** — la home de [specbox.build](https://specbox.build) enseña en vivo una UC de nuestro propio board y los recibos de sus criterios, desde una vista pública de solo lectura que nunca enseña el detalle ni los criterios internos.
- **Cifras que cuadran** — el site cuenta las 192 tools que lista el MCP (antes 126), deja de contar lo retirado, conserva los nombres de código en el changelog y su foto de actividad suma.
- **Cada evento de AC sabe de qué UC es** — el `audit_log` guarda `uc_id` en cada marca, edición, alta o borrado de un criterio.
- **Una sola versión de cada migración** — `migration_twins.py` comprueba que `supabase/migrations` es copia exacta de `server/db/migrations`.
- **El hook dice lo que es** — el bloqueo de «lee antes de escribir» ya no dice que SpecBox aporta la velocidad: la velocidad la pone el modelo; SpecBox, el control y la calidad.

100% backwards-compatible: sin migraciones del board.

---

## Lo nuevo en v6.18

**v6.18.0 — "Mudanza"** lleva el servidor alojado a `mcp.specbox.build` y deja que los clientes se muden solos:

- **El servidor responde en `mcp.specbox.build`** — y en su nombre anterior, `mcp-specbox-engine.jpsdeveloper.com`, que sigue funcionando sin fecha de retirada. `scripts/check-mcp-hosts.mjs` comprueba que los dos responden igual: cada lunes en GitHub y en cada release con el token del ordenador.
- **La extensión y `specbox login` usan el nombre nuevo** — al actualizarse, la extensión reescribe las entradas de Claude Code que apuntaban al anterior (la de usuario y las de cada proyecto) y antes guarda una copia en `~/.specbox/backups/`, sin ningún token.
- **Nadie pierde la conexión** — la credencial del ordenador vale para los dos nombres: la que se guardó con el nombre anterior se sigue usando.
- **Todo bajo specbox.build** — el site vive en [specbox.build](https://specbox.build), el contacto es `hola@specbox.build`, y la política de seguridad, las guías de conexión y las páginas de npm y del Marketplace apuntan ahí.

100% backwards-compatible: una instalación sin actualizar sigue funcionando con el nombre anterior.

---

## Lo nuevo en v6.17

**v6.17.0 — "Evidencias"** hace que cada criterio de aceptación aceptado enseñe su recibo:

- **Recibos estructurados** — `mark_ac` y `mark_ac_batch` aceptan, además del texto libre de siempre, un recibo `{type: test|screenshot|diff|url|pr, label, link?, detail?}`. El board native lo guarda junto al AC con quién lo marcó y cuándo; un recibo mal formado no marca nada.
- **`get_uc` enseña los recibos** — por cada AC, sus evidencias con tipo, etiqueta, enlace, quién y cuándo, y quién lo aceptó. En Trello, Plane y FreeForm se reconstruyen de los comentarios con el autor desconocido: nunca se inventa.
- **Lo de antes también tiene recibo** — la migración 0028 convierte los comentarios «AC-XX: PASSED — …» en recibos con su fecha.
- **Las pruebas del backend native corren en cada PR** contra un Postgres real y la suite completa ya no se cuelga; la CLI espera a npm aunque la versión quede «staged», y el Postgres de desarrollo arranca en el puerto que elijas (`SPECBOX_NATIVE_PG_PORT`).

100% backwards-compatible: la evidencia en texto libre se guarda y se comenta igual que antes.

**v6.17.1 — "EngineFirst"** el engine crea proyectos aunque no haya panel: si no hay organización que asignar, `setup_board` crea el proyecto sin ella en vez de fallar.

---

## Lo nuevo en v6.16

**v6.16.0 — "Goma"** borra lo que se creó por error y corrige lo que salió mal al cerrar "Tinta":

- **Borrar de verdad una UC creada por error** — `delete_uc` con `purge=true` borra la UC, sus AC, sus transiciones, su reserva y su rama en una sola transacción y deja una copia en la auditoría. Solo si la UC nunca tuvo trabajo (en backlog o archivada, sin AC hechos, sin evidencia y sin reserva); si no, la archiva como siempre y dice por qué.
- **La extensión habla español de principio a fin** — con VSCode en español ya no aparecen avisos, botones ni pasos de instalación en inglés; `npm test` falla si un texto se queda sin traducir.
- **El comprobador de seguridad de cada release** ya no confunde los tokens de diseño con credenciales.

100% backwards-compatible: sin `purge`, `delete_uc` sigue archivando; en Trello y Plane, `purge` archiva.

---

## Lo nuevo en v6.15

**v6.15.0 — "Tinta"** pone el engine y la extensión a hablar el sistema de diseño único del ecosistema SpecBox: una sola fuente de colores, tipografía y componentes para el panel, el portal, el site y la extensión.

- **Las herramientas de diseño leen el sistema** — `generate_design_md_tool` toma los tokens del sistema (`design-system.tokens.json`) como única fuente y dice qué valores se salen; lo que generan Stitch y Claude Design queda marcado como candidato y `/plan` escribe la fuente de diseño de cada plan.
- **El gate de diseño bloquea lo que se sale del sistema** — colores escritos a mano, fuentes ajenas, pesos por encima del máximo y gradientes, con fichero y línea; en autopilot bloquea antes de pasar a revisión o abrir la PR.
- **La extensión habla el mismo idioma visual** — la página de vuelta del inicio de sesión y el diagnóstico usan los tokens del sistema (oscuros por defecto y con el tema de VSCode) e iconos Lucide con nombre; la barra de estado dice siempre la palabra del estado y, con todo bien, `[x] SpecBox vX · listo`.
- **La CLI `specbox` se publica sola en npm** con cada etiqueta (trusted publishing).

100% backwards-compatible: un proyecto sin tokens del sistema sigue con su Brand Kit y recibe un aviso con el enlace a la guía.

---

## Lo nuevo en v6.14

**v6.14.0 — "Front Door"** hace que nadie hable con el MCP remoto sin identificarse, y que conectarse no obligue a copiar tokens.

- **Autenticación en el transporte** — el servidor remoto comprueba el token en cada petición HTTP; el operador decide cuándo exigirlo (modos `off`, `grace` con aviso y fecha, `enforce`).
- **Un token por dispositivo, con caducidad** — iniciar sesión otra vez desde el mismo ordenador reemplaza el token en vez de sumar otro; caduca a los 90 días y se renueva solo.
- **`npx specbox login`** — un código de un solo uso que se confirma en el panel con GitHub; el token va al almacén seguro del sistema (Llavero, Secret Service, DPAPI) y Claude Code lo envía con un ayudante de cabeceras.
- **La extensión de VSCode hace lo mismo al iniciar sesión** — y, al actualizarse, conecta el ordenador sin pasos manuales. La barra de estado enseña con qué cuenta y dispositivo, y cuándo caduca.
- **Aislamiento por usuario** — el backend FreeForm remoto trabaja solo con el contenido que envía el cliente, el registro de proyectos solo enseña los de quien llama, cada llamada a una tool queda en un registro de accesos y la base de datos del board solo es legible por quien tiene permiso.

100% backwards-compatible: la autenticación del transporte nace en `off` y los tokens existentes siguen funcionando.

**v6.14.1 — "Forward Only"** — la extensión nunca se degrada al actualizarse, los tokens anteriores a la caducidad caducan el 2026-12-28, `SECURITY.md` explica cómo avisar de un problema de seguridad y el release exige que cada versión con cambios de seguridad cuente qué evita.

**v6.14.2 — "Idle Watch"** — un token sin uso durante 60 días se revoca solo (el reloj empieza el 2026-09-29, así que el primero cae el 2026-11-28), nadie tiene más de cinco dispositivos (el sexto no entra hasta desconectar otro, y el panel enseña cuál) y la extensión mantiene la conexión del ordenador antes de cualquier aviso de arranque que pueda quedarse esperando.

---

## Lo nuevo en v6.13

**v6.13.0 — "Tenant Guard"** cruza dos historias en el mismo punto: qué se le enseña al cliente y quién puede tocarlo.

- **La membresía se valida contra el proyecto que se escribe** — no contra el de la sesión. Cierra una escritura cruzada entre clientes en los mutadores del backend native. El guard vive en un único punto, así que el mutador número catorce lo hereda sin que nadie se acuerde.
- **Criterios de aceptación como entregable** — el campo `internal` oculta lo que no se le enseña al cliente, pero **sigue contando** en el avance: ocultar no descuenta.
- **El gate de testabilidad pasa del 30,54 % al 98,17 %** — aprobaba lo vago ("debe ser rápida") y rechazaba lo verificable por tests.
- **Check de exposición** — avisa de criterios que citan credenciales o rutas internas. Avisa, no bloquea.

100% backwards-compatible. `internal` nace en `false`: ningún criterio existente cambia de visibilidad.

---

## Lo nuevo en v6.12

**v6.12.0 — "Claude Design Native"** añade **Claude Design** como segundo proveedor visual del VEG, alineando la plataforma de diseño con la de ejecución (SpecBox es agéntico para Claude):

- **Proveedor visual seleccionable por proyecto** — `veg.providers` ∈ `["stitch"]`, `["claude_design"]` o ambos. Claude Design diseña con los **componentes reales compilados** del design-system (1:1 a código), no con mockups de texto.
- **Preferido cuando hay design-system compilado** — sin él, Stitch. Desde US-168, Stitch tiene lienzo y agente propios y con los dos activos una feature nueva usa el primero de `veg.providers` ([guía](doc/runbooks/stitch-canvas.md)). Un proyecto sin config nueva se comporta **exactamente como hoy** (solo Stitch).
- **Sin tokens** — usa el login de claude.ai de la máquina vía la tool `DesignSync`; el consumo recae en la **suscripción del usuario logueado**. Sin login → `pending`.
- **Anclaje por topología** — en multirepo el design-system vive una sola vez en el **orquestador** (los satélites de UI lo consumen); en monorepo, en el repo. Gate que detecta `package.json` + `dist/`/Storybook.
- **5 MCP tools `claude_design_*`** + integración en `/visual-setup` y `/plan` + motor de sync idempotente que delega en `/design-sync`.

100% backwards-compatible. Stitch sigue siendo el default; no hay borrado programático de proyectos Claude Design (US-29).

---

## Lo nuevo en v6.11

**v6.11.0 — "Self Update"** la extensión VSCode ahora detecta una versión más nueva del engine al arrancar y ofrece actualizar — antes solo comparaba la versión instalada contra el disco, nunca el remoto:

- **Chequeo de versión remota al arrancar** — `git fetch` + leer `origin/main:ENGINE_VERSION.yaml`, comparación semver numérica (`6.10.2 > 6.9.4`). Sin red / sin git → se omite en silencio, la activación no se bloquea.
- **Diálogo accionable X→Y** — modal `Update now` / `View changes` / `Later`; "Later" silencia esa versión durante la sesión, una más nueva sí vuelve a preguntar.
- **Upgrade garantizado** — `pull --ff-only` y luego **verifica** releyendo la versión en disco: un pull que no movió la versión se reporta como error, nunca como éxito silencioso.
- **Camino de divergencia con backup** — un clon managed divergido (el caso del developer del engine) ofrece `reset --hard` con backup `git branch` previo y confirmación modal; un clon de usuario nunca se resetea, solo se avisa.

100% backwards-compatible. `extension.ts` intacto; la feature solo *ofrece* el upgrade, nunca lo aplica sin consentimiento (US-14, PR #125).

**v6.11.1 — "Living Funnel"** cierra el funnel site↔engine: el engine publica su estado vivo y su inventario de capacidades (13 agentes, 120 tools, 25 skills) al site en cada `/release`, y la extensión VSCode emite el evento de activación que cierra el funnel anónimo — `page_view→cta_click→install_intent→activation` como una conversión correlada y sin PII (US-16/US-20/US-26).

---

## Lo nuevo en v6.10

**v6.10.0 — "UC Lifecycle Metrics"** dos capacidades nuevas: métricas honestas de lead time por UC computadas en la BD, y espejo dual-backend hacia Native:

- **Captura de lifecycle por triggers** — toda transición de `use_cases.state` (sea cual sea el escritor) queda registrada transaccionalmente en `uc_state_transitions`, con `started_at`/`completed_at` mantenidos en la fila. El inicio que antes no se registraba y el fin best-effort que podía perderse quedan blindados.
- **KPIs en la BD, engine fino** — `v_lifecycle_kpis` (lead time p50/p90 solo sobre UCs medibles, `coverage_pct` como KPI de honestidad, imports excluidos por construcción y visibles), `v_active_time_estimate` (tiempo activo estimado por clustering de sesiones), rol read-only para el panel y tool `get_project_kpis`.
- **Backfill histórico preparado, no ejecutado** — `fn_backfill_lifecycle` (dry-run default) con rollback exacto; se activará por proyecto tras calibrar estimadores con datos reales.
- **Dual-backend espejo Native (US-11)** — un primario Trello/Plane/FreeForm intocable puede reportar a la vez a un espejo Native best-effort que jamás degrada al primario (`enable_mirror`/`disable_mirror` con backfill idempotente).

100% backwards-compatible. Las migraciones de producción (`20260611000012..16`) se aplican vía Supabase ledger en el despliegue.

**v6.10.1 — "Reentrant Reserve"** hotfix: `reserve_uc` reentrante dentro de una transacción usa `INSERT ... ON CONFLICT DO NOTHING` en vez de capturar `UniqueViolationError`, arreglando el `current transaction is aborted` de `start_uc` tras `reserve_uc` del mismo developer (UC-1208, PR #118).

**v6.10.2 — "Mirror Bootstrap"** hotfix: `enable_mirror` auto-inicializa `projects.json` y auto-siembra la entrada del proyecto desde el primario cuando el registry nunca se materializó en el host MCP cloud — cierra el `CONFIG_FAILED`/`failing_place=registry` al activar el espejo Native sobre el cliente potencial_digital_2026; el primario en disco nunca se sobrescribe y la rollback transaccional borra el `projects.json` recién creado (US-11/UC-1104, PR #123).

---

## Lo nuevo en v6.9

**v6.9.0 — "Self-Provisioning"** la extensión de VS Code se aprovisiona el engine ella misma, sin clone manual:

- **Auto-clone del engine público** — cuando la extensión no encuentra el engine en disco, clona `github.com/EmbedBuild/specbox-engine` a una carpeta gestionada (`~/.specbox/specbox-engine`) automáticamente (notifica, no pregunta), antes de recurrir a pedirte la carpeta a mano.
- **Auto-pull del clon gestionado** — el update flow mantiene ese clon al día con `git pull --ff-only`. Un clon propio tuyo en otra ruta **nunca** se toca.
- **Onboarding sin "clona primero"** — el walkthrough y el README ya no te piden `git clone` como paso previo de la extensión.

100% backwards-compatible. El auto-clone es el último recurso: config/workspace/rutas comunes ganan, y un clone fallido degrada al diálogo de selección manual.

**v6.9.1 — "Atomic Switch"** cambiar de backend (incl. hacia/desde Cloud/Native) pasa a ser **una sola operación atómica todo-o-nada**: el nuevo `switch_project_backend` migra datos + asocia identidad + conmuta la config + reporta lo descartado en una llamada con rollback total. Cierra además el path-bug de MCP remoto: el source se lee del cliente (content-passing), nunca del filesystem del servidor.

**v6.9.2 — "Batch Ingest"** subir un proyecto freeform real (133 KB / cientos de ítems) a Cloud/Native ya funciona end-to-end: la migración cruza por **lotes verificables** (`start → append × N → commit`, SHA-256 por chunk) que el servidor reensambla y escribe en **una transacción atómica** (rollback total ante fallo). Cierra el gap de transporte de v6.9.1 — el `items.json` ya no tiene que caber en un único parámetro de tool.

**v6.9.3 — "Tenant Provisioning"** subir un proyecto a Cloud/Native **de cero** ya funciona: la migración **auto-aprovisiona** el tenant + tu membresía como `project_admin` server-side antes del gate (rompe el huevo-gallina "no eres miembro de un proyecto que aún no existe"), y engine y panel acuerdan un único formato de `project_id` (`owner/repo` canónico + slug derivado para URLs). Cierra los 2 gaps de v6.9.2.

**v6.9.4 — "Orphan Tenant Recovery"** cierra el bug que aún rompía la migración de cero real: `setup_board` creaba la fila del proyecto **sin membresía** (tenant huérfano), y eso **desactivaba** la auto-provisión de v6.9.3 → `FORBIDDEN` sobre una BD vacía. Doble defensa: `setup_board` native ahora aprovisiona tenant + membresía de forma atómica (nunca deja 0 miembros), y la auto-provisión **adopta** un tenant huérfano (0 miembros) mientras sigue protegiendo los tenants con dueño (AC-13). El E2E ahora parte del **estado sucio real** (huérfano primero), no de una BD virgen. 100% backwards-compatible.

**v6.9.5 — "Tenant-Scoped Keys"** cierra el último bloqueante de la migración a Cloud/Native: el ingest colisionaba en `user_stories_pkey` porque la PK era el id lógico (`US-01`) **sin** namespacing por proyecto — dos proyectos no podían compartir un `US-01` en el mismo Postgres. La PK de US/UC/AC pasa a **compuesta `(project_id, id)`** (migración 0009, idempotente). Además, `/switch-backend` ahora entiende el **dialecto FreeForm "exploded"** (`index.json` anidado + AC en checkboxes `.md`) vía un normalizador puro a `items.json` + un **pre-flight de formato** y un **gate de prerequisitos native** que sacan los fallos al paso 0 en vez de a mitad de la migración. Tests stale realineados a los contratos UC-660/UC-706. 100% backwards-compatible.

---

## Lo nuevo en v6.8

**v6.8.0 — "Connectivity UX"** hace que SpecBox funcione de verdad con el MCP server en remoto: el server nunca toca un filesystem ajeno y el estado del cliente fluye por content-passing:

- **FreeForm operativo end-to-end** — las 7 tools de mutación + un bridge Node (`readTrackingBundle`/`writeTrackingBundle`) leen/escriben `doc/tracking` del cliente vía content-passing. Cierra la regresión #82.
- **`/audit` operativo en remoto** — los 8 analyzers ISO/IEC 25010 portados a Node client-side escanean el FS del cliente, no el del VPS.
- **Updater pedagógico de la extensión** — detecta config obsoleta tras un update, migra el transporte sola (con backup + revert) y explica qué cambió.
- **Drift gate consciente de las decisiones canónicas** — valida contra `app_spec.md`, la causa-raíz que dejó pasar #82.

100% backwards-compatible. Cierra una clase de fallo silencioso en MCP remoto.

---

## Lo nuevo en v6.7

**v6.7.0 — "Zero-Friction Onboarding"** quita toda la fricción de instalar la extensión VSCode y hace que avise con claridad cuando le falta algo:

- **Onboarding cero-Python** — el MCP server se consume solo por el endpoint hospedado gratuito (se eliminó el modo Local que pedía Python). Engram se instala como binario nativo vía Homebrew, no por pip. Health check, walkthrough y README ya no mencionan Python.
- **Gate de prerequisitos** — al arrancar, si falta un requisito crítico (Claude Code, Engram, Node o los servidores MCP) la extensión avisa de forma clara y no bloqueante que SpecBox puede no funcionar correctamente, con acciones de un clic. Silencio cuando todo está listo.
- **Comando "SpecBox: Check Prerequisites"** — re-evalúa el entorno a demanda desde la paleta.

100% backwards-compatible. Decisión: sin fallback air-gapped (el MCP remoto es gratuito); el aviso avisa, no impide.

---

## Lo nuevo en v6.0

**v6.0.2 — "Smoke Test Followups"** cierra los 3 issues abiertos descubiertos en el smoke test de v6.0.1 (#60, #61, #62) y elimina el último hardcodeo de versión runtime que arrastraba el server desde v5.29:

- **`submit_quality_audit` autogenera `audit_id`** si el cliente no lo pasa (cliente puede seguir pasando el suyo si necesita idempotencia).
- **`run_quality_audit` deprecation hace `raise`** → MCP envelope con `isError=true`. Clientes que solo inspeccionan el envelope detectan la deprecación correctamente.
- **`validate_discovery_completeness`** acepta las 4 resoluciones canónicas de drift (`feature_creep_rejected`, `app_market_updated`, `documented_exception`, `no_drift`) y expone nuevo campo `drift.kind` para futuros gates estrictos.
- **`server/server.py`** ya no hardcodea la versión — la lee de `ENGINE_VERSION.yaml` al cargar el módulo. Bug latente `submit_quality_audit.fn(...)` eliminado de paso. `fastmcp 3.1.0 → 3.3.1` con pin `>=3.3.1,<4.0.0`.

100% backwards-compatible. Suite `1243 passed / 71 skipped / 0 failed`.

---

**v6.0.1 — "MCP Path Contract"** hotfix arquitectural que migra 17 tools cat A en `server/tools/` a un patrón de **content-passing universal**: ninguna tool registrada con `@mcp.tool` resuelve `Path(project_path).resolve()` para acceder al filesystem del cliente. El cliente lee los archivos localmente con `Read`, pasa el contenido como string, y escribe lo que la tool devuelva. Resuelve el bug crítico de MCP remoto donde las tools devolvían datos del filesystem del VPS, no del cliente. Skills actualizadas (`/discovery`, `/prd`, `/plan`, `/visual-setup`, `/app-sync`, `/audit`, `/acceptance-check`) + nuevo helper cliente `.claude/hooks/lib/mcp-client-io.mjs`.

---

**v6.0.0 — "Discovery Foundations"** introduce un módulo de **Product Discovery** permanente integrado en el pipeline canónico (`/discovery → /prd → /plan → /implement`) + el tercer documento canónico `doc/app/app_market.md` (ICPs primarios + no-ICPs + JTBDs globales + NSM + posicionamiento) + la **fundación arquitectural multi-doc** (`server/app_docs/registry.py`) que sostiene la extensión a N documentos canónicos en v6.x+. Proyectos v5.x reciben `app_market.md` como plantilla `template-pristine` vía `upgrade_project` sin modificar archivos existentes.

---

## Lo nuevo en v5.34

**v5.34.0 — "Native Collaboration"** estrena el **Native Backend**: un cuarto backend del `SpecBackend` ABC (junto a Trello / Plane / FreeForm), respaldado por una instancia gestionada de Supabase Postgres, pensado para equipos donde varios developers comparten un único board source-of-truth.

- **Backend Postgres/Supabase multi-tenant** — los 26 métodos del ABC sobre un pool asyncpg, con **concurrencia optimista** (`expected_version`) para que dos developers no pisen el mismo trabajo.
- **Identidad de developer + autorización** — resolución token→developer, Frontier 1 authz (UNAUTHENTICATED / FORBIDDEN). Tools `whoami`, `claim_uc`, `release_uc`, `register_native_branch` (la emisión / revoke de tokens vive en el SpecBox Control Panel desde v5.34.1).
- **Claims de UC + registro de ramas** — un developer reserva un UC y registra su rama feature.
- **Seguridad de credenciales (Frontier 2)** — el DSN vive solo en `SPECBOX_NATIVE_DSN`, nunca en disco ni en `meta.json`.

Opt-in y aditivo: si no configuras `backend_type='native'`, todo se comporta como antes. 100% backwards-compatible — Trello / Plane / FreeForm intactos. Validado en producción contra Supabase real (50 tests verdes).

**v5.34.1** añade dos piezas grandes sobre la misma línea Native, sin tocar el comportamiento de los otros 3 backends:

- **Cambio guiado de backend N×N (`/switch-backend`)** — un proyecto puede migrar de cualquiera de los 4 backends a cualquier otro (12 pares) sin perder US/UC/AC, estado, comments ni evidencia. Migración aditiva (el origen permanece intacto), preview obligatorio, switch transaccional de los 3 lugares de verdad (registry, `app_spec.md`, `settings.local.json`) con rollback, y oferta opt-in de `regenerate_evidence` para refrescar acceptance tras la migración.
- **Native blindado contra mutaciones de identidades revocadas** — cada uno de los 9 mutadores del NativeBackend re-valida identidad + membresía contra `mcp_tokens` con cache TTL hardcoded 30s. Ventana de exposición tras revoke ≤ 30s (antes: horas). `delete_acceptance_criterion` y `archive_item` dejan rastro forense en `audit_log`. Modelo de identidad rediseñado limpio (`developers` + `github_identities` N:1 + `mcp_tokens` revocables) listo para el panel web — el CRUD de equipo deja de vivir en el MCP.

---

## Lo nuevo en v5.33

**v5.33.0 — "FreeForm Path Safety"** convierte el BLOCKER de v5.29 (FreeForm + MCP remoto escribiendo en el VPS) en un bug mecánicamente imposible. v5.29 ya lo resolvía a nivel `/app-init` y server-side; v5.33 añade dos capas más para cubrir clientes que no pasan por la skill:

- **Hook universal `freeform-path-guard.mjs`** — PreToolUse intercepta `set_auth_token` y `onboard_project`. Si el path es relativo (o `doc/tracking` queda implícito), lo reescribe al absoluto del repo via `git rev-parse --show-toplevel` antes de que la llamada salga al MCP. Auto-rewrite silencioso vía `hookSpecificOutput.updatedInput`. Audit trail en `.quality/logs/freeform-path-rewrites.jsonl`.
- **Tool MCP `detect_local_root_path()`** — read-only handshake que declara el contrato (requires_absolute_path, client_resolution_recipe). Sirve a `/app-init`, claude.ai mobile e integraciones externas como documentación ejecutable.
- **`/app-init` Paso 2.3 reforzado** — 3-step handshake: handshake con la tool del contrato, resolución explícita desde PROJECT_ROOT, pasa absoluto a `set_auth_token`. El hook queda como red de seguridad para clientes que no usan la skill.

3 capas aditivas e independientes. Remover cualquiera no desbloquea el bug mientras las otras estén en pie. 100% backwards-compatible — clientes pre-v5.33 sin el hook siguen hitting el server-side guard de v5.29.

---

## Lo nuevo en v5.32

**v5.32.0 — "Implement Task Isolation"** cierra el out-of-scope explícito de v5.30: el SKILL.md de `/implement` ya documentaba la delegación a Tasks aisladas, pero el contrato no estaba mecánicamente forzado. v5.32 añade los 5 guardrails que faltaban — sin rediseñar la arquitectura — y los cablea de forma observable:

- **`execution_context.json`** persistido por feature (branch / stack / paths). Cada Task lo lee del disco en lugar de recibir esos valores en el prompt → fixea la causa raíz del context exhaustion en UCs grandes.
- **`context-budget-guard.mjs`** PreToolUse(Task) — estima tokens, warn @ 16k (default), strict como settings flip.
- **`file-ownership-guard.mjs`** PreToolUse(Write/Edit) — valida la ruta contra el ownership del agente activo. Suspicious paths (`..`, `/abs`) siempre BLOCKED.
- **`phase_outputs.jsonl`** — cada Task escribe su delta estructurado al cierre. Spec-Code Sync deja de depender de `git diff` vivo desde el orquestador.
- **Telemetría local** en `.quality/task_isolation.json` con `{enabled, tasks_run_total, tasks_failed_*}` (consumible por scripts ad-hoc o specbox_cloud).

100% backwards-compatible. Modos `warn` por defecto durante la migración.

**v5.32.1** convierte la regla "README + CHANGELOG en cada bump" en un guardrail mecánico: el skill `/release` ahora bumpea ambos archivos como pasos obligatorios y un nuevo validador `version-consistency-check.mjs` aborta la release si cualquiera de los 5 archivos de versión queda desincronizado.

---

## Lo nuevo en v5.31

**v5.31.0 — "Stitch Autopilot"** alinea la integración de Google Stitch con sus best practices oficiales y elimina los bloqueadores recurrentes de autopilot al generar diseños:

- **DESIGN.md canónico** ([formato oficial Google](https://github.com/google-labs-code/design.md)) generado automáticamente desde Brand Kit + VEG. Resuelve el drift visual entre pantallas en raíz.
- **Pipeline v2 con fallback chain** (`edit_baseline → variants_refine → regenerate`) — los timeouts y errores transitorios ya no rompen autopilot.
- **Validator de prompts en 4 capas** (Context / Components / Style con hex codes / Platform) — primera generación más cerca de la marca, menos iteración.
- **Batched build_site** para planes con >5 pantallas + pasada final de tema unificado.
- **Quota tracking** (350 Standard + 200 Experimental) con warnings ≥80% y hook bloqueante a 100% (Flash safety net opt-in).

**Modelo default sigue siendo `GEMINI_3_PRO`**. Calidad-first. Flash queda solo como red de seguridad opt-in.

**v5.31.1** activa todo lo anterior en `/plan` Paso 6 (antes seguía usando v1 directo). Migración transparente — sin cambios de settings necesarios.

---

## ¿Por qué v5.29.0?

**Problema**: a medida que llevas más proyectos en paralelo, SpecBox te interrumpe demasiado. Cada decisión, cada confirmación, cada pregunta — multiplicado por proyectos abiertos = carga cognitiva imposible.

**v5.29.0** introduce un sistema de **decisiones con autonomía auditable**: el engine se queda decidiendo lo cosmético y lo repetitivo por ti, mientras te garantiza que nunca toca lo crítico (acciones destructivas, push a main, gastos sobre presupuesto).

**Resultado medido**: las interrupciones por feature pasan de ≥17 (baseline v5.28) a ≤8 con el preset por defecto `equilibrado`.

---

## Lo nuevo en una imagen

```
┌─────────────────────────────────────────────────────────────────┐
│                    Tu proyecto en v5.29                         │
│                                                                 │
│   doc/app/app_prd.md      ← Producto: visión, audiencia, scope │
│   doc/app/app_spec.md     ← Técnico: stack, brand, autopilot   │
│              │                                                  │
│              ▼  /prd, /plan, /visual-setup leen esto antes      │
│              │  de preguntar nada                               │
│                                                                 │
│   Autopilot: [equilibrado]  ─── reduce preguntas a la mitad    │
│   Hooks: pre-commit + drift detection                           │
│   Sync: doc/app/ siempre alineado con la realidad              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Quick Start

> **¿Usas la extensión de VS Code?** No necesitas clonar nada a mano: cuando la
> extensión no encuentra el engine, lo clona por ti automáticamente desde el
> repo público a una carpeta gestionada (`~/.specbox/specbox-engine`) y la
> mantiene al día. Los pasos de abajo son para la instalación manual del engine
> por CLI.

```bash
# Instalar el engine globalmente (instalación manual por CLI)
git clone <repo-url> ~/specbox-engine
cd ~/specbox-engine
./install.sh

# En tu proyecto
cd /ruta/a/mi-proyecto
/app-init                 # crea doc/app/ + configura autopilot=equilibrado
/prd "tu primera feature" # hereda audiencia y stack desde app_prd.md
/plan US-01
/implement
```

Eso es todo. Las skills se auto-descubren cuando son relevantes; los hooks corren solos.

---

## Arrancar un proyecto con la extensión de VS Code

Si usas la **extensión de VS Code** (Marketplace), el arranque no tiene un botón
"Init" mágico: la extensión **instala y configura** el engine, y el *onboarding
del proyecto* (crear el board, elegir backend) sigue ocurriendo en el chat de
Claude Code con las skills/tools. Esto es lo que hace cada acción de la UI por
debajo:

| Acción en la extensión (Command Palette / sidebar) | Comando interno | Qué dispara por debajo |
|---|---|---|
| **SpecBox: Onboard Project** | `specbox.onboard` | Wizard de 5 pasos: prerequisitos → localizar/clonar engine (`resolveEnginePath`, auto-clone desde el repo público si falta) → instalar skills+hooks (`runFullInstall`) → **Configure MCP** → health check. **No crea el board**: deja el entorno listo para que tú corras las skills. |
| **SpecBox: Install Engine** | `specbox.install` | Copia skills a `~/.claude/skills/` y hooks a `~/.claude/hooks/` (equivale a `./install.sh`). |
| **SpecBox: Configure MCP Servers** | `specbox.configureMcp` | Configura SpecBox-MCP en Claude Code (`~/.claude.json`, entrada `http` con un ayudante de cabeceras que envía el token de este equipo) + Engram. |
| **SpecBox: Sign in with GitHub** | `specbox.signIn` | OAuth de GitHub (loopback) → el token de este equipo para el MCP alojado, guardado en el almacén seguro del sistema. Es gratis y, **desde el 30 de octubre de 2026, el MCP alojado solo acepta conexiones con cuenta, también en FreeForm** (el board sigue en el repositorio; no hace falta pagar Cloud). Con SpecBox Cloud habilita además el board native compartido. |
| **SpecBox: Check Prerequisites** | `specbox.checkPrerequisites` | Re-evalúa el entorno (Claude Code, Engram, Node, MCPs) y avisa si falta algo. |

Tras `Onboard Project` + `Sign in with GitHub`, el **arranque real del proyecto**
(crear/poblar el board) se hace en el chat con las tools del MCP:

```text
onboard_project(...)   # registra el proyecto (backend native por defecto desde v6.3.0)
setup_board(...)       # crea el tenant native + tu membresía como project_admin
/app-init              # crea los documentos canónicos doc/app/ (ver nota abajo)
/prd → /plan → /implement
```

> **Nota — "app init" ≠ ningún botón.** Si alguien dice *"app init"*, se refiere a
> la **skill `/app-init`** (crea/refresca `doc/app/app_prd.md` y `app_spec.md` —
> v5.29). **No** es lo mismo que **`onboard_project`** (tool MCP que registra el
> proyecto y autodetecta el stack) ni que **`/quickstart`** (tutorial interactivo
> de onboarding). Los tres son cosas distintas; la extensión no renombra ninguno.

---

## ¿Cómo funciona?

### 1. Documentos canónicos del proyecto

Cuando ejecutas `/app-init`, SpecBox crea dos documentos vivos:

- **`doc/app/app_prd.md`** — Producto: visión, audiencia, JTBDs, perímetro, métricas, roadmap.
- **`doc/app/app_spec.md`** — Técnico: stack, backend, brand, convenciones, autopilot.

Cada documento tiene **zonas tipadas** que el engine respeta:

- 🔒 **`manual`** — solo tú las editas. El engine las lee como input.
- 🤖 **`auto`** — solo el engine las reescribe (tras eventos como `complete_uc`).
- 🤝 **`hybrid`** — append-only, ambos contribuyen con marcadores explícitos.

A partir de aquí, `/prd`, `/plan` y `/visual-setup` consultan estos documentos en su Paso 0 y **dejan de repreguntarte** la audiencia, el stack, el modo VEG, el backend de tracking, etc.

### 2. Autopilot

Cada gate del engine se etiqueta con un `decision_key`. El nivel de autopilot decide qué se auto-confirma y qué se pregunta:

| Nivel | A quién pregunta | Cuándo usarlo |
|-------|------------------|---------------|
| `low` | Todo (= v5.28) | Proyecto con muchas decisiones críticas todavía abiertas |
| `conservador` | Todo menos cosmético | Quieres control visual fino |
| **`equilibrado`** ← default | Solo arquitectura, presupuesto, ambigüedad real | Caso por defecto |
| `agresivo` | Solo destructivo y AC objetivamente malos | Tras 1-2 semanas validando equilibrado |

**Reglas inviolables** que ningún nivel ni override puede saltar:

- ❌ Acciones destructivas (`reset --hard`, force-push, etc.).
- ❌ Push directo a main.
- ❌ Coste de imágenes por encima del presupuesto declarado.

Toda auto-decisión se registra en `.quality/autopilot_decisions.jsonl` (auditable, revertible).

### 3. Sync enforcement (Capa 5)

Sin enforcement, los documentos canónicos se convierten en mentira documentada en 2-3 sprints. Por eso v5.29 incluye:

- **Hook pre-commit** que detecta drift entre `app_*.md` y la realidad del proyecto.
- **Skill `/app-sync`** para reconciliar (4 modos: check / repair / review / rebuild).
- **Drift detector multi-fuente** que pilla cosas que el hook por sí solo no ve (lockfiles nuevos, brand kit roto, roadmap mintiendo, canonicals sin documentar).

En v5.29.0 está en **modo warning**: avisa pero no bloquea. Cuando hayas validado que los warnings son siempre accionables (1-2 semanas típicamente), pones `specbox.app_docs_sync.block_on_drift=true` y se vuelve bloqueante.

---

## Pipeline de desarrollo

```
/app-init       (una vez por proyecto)
    ↓
/prd            ← captura feature, hereda audiencia desde app_prd.md
    ↓
/visual-setup   ← brand kit + VEG + Stitch DS, hereda arquetipo
    ↓
/plan US-XX     ← plan técnico por UC + diseños Stitch
    ↓
/implement      ← fases + pruebas de cada criterio + CI local + PR auto
    ↓
/feedback       ← testing manual del usuario, puede invalidar verdict
    ↓
merge secuencial → siguiente UC
```

Cada paso del pipeline tiene su skill, su hook bloqueante, y su evidencia auditable.

---

## Skills disponibles

27 skills auto-descubribles. Las que más vas a usar:

| Skill | Para qué |
|-------|----------|
| `/app-init` ← v5.29 | Crea/refresca documentos canónicos del proyecto |
| `/app-sync` ← v5.29 | Reconcilia drift entre canónicos y realidad |
| `/queue review` ← v5.29 | Resuelve decisiones diferidas en batch |
| `/prd` | Genera PRD spec-driven con quality gate |
| `/visual-setup` | Brand kit + Stitch + VEG |
| `/plan` | Plan técnico por UC con designs |
| `/implement` | Auto-implementación con acceptance gates |
| `/fix` | Un bug pequeño sin PRD ni plan: prueba que falla primero, UC con su criterio, rama `fix/` y cierre en el tablero |
| `/feedback` | Captura bugs como evidencia + GitHub issue |
| `/release` | Audita, bumpa version, push |

Skills de billing (Stripe): `/stripe-connect`, `/stripe-standard`, `/stripe-switch-account`.

Skills de auditoría: `/audit` (ISO 25010), `/compliance`, `/quality-gate`, `/check-designs`, `/manual-test`.

Skills de exploración: `/explore`, `/adapt-ui`, `/optimize-agents`, `/quickstart`, `/remote`.

---

## Backends de tracking

| Backend | Cuándo |
|---------|--------|
| **`freeform`** ← default v5.29 | Proyectos personales, prototipos, sin reporting externo. Datos en `doc/tracking/` (JSON + Markdown auto-generado). |
| `trello` | Cliente externo necesita ver progreso. |
| `plane` | Equipo distribuido, multi-equipo. Self-hosted o cloud. |

Auto-discovery: SpecBox detecta tu backend leyendo settings, filesystem, o app_spec.md sin preguntarte.

Migración bidireccional: Trello ↔ Plane (`migrate_project`), Trello/Plane → FreeForm (`migrate_to_freeform_tool`).

---

## Hooks que importan

23 hooks `.mjs` ejecutados automáticamente por Claude Code. Los **bloqueantes** son los que evitan que metas la pata:

- `quality-first-guard` — no escribir sin haber leído el archivo primero.
- `spec-guard` — tras escribir código en main o master, para al agente para que lo mueva a la rama de la UC. Sin UC activa solo deja una nota.
- `commit-spec-guard` — no commitear en main, avisos sobre UC y checkpoint.
- `e2e-gate` — no commitear evidencia E2E sin `results.json` válido.
- `no-bypass-guard` — bloquea `--no-verify`, `push --force`, `reset --hard`.
- `design-gate` — no UI sin diseño Stitch primero.
- `pipeline-phase-guard` — no feature code antes de DB phase.
- `healing-budget-guard` — corta self-healing tras 8 intentos.
- `stripe-safety-guard` — bloquea anti-patterns Stripe (sk_live, webhook sin firma, etc.).
- `app-docs-sync-guard` ← v5.29 — detecta drift en docs canónicos (warning por defecto).

---

## Stacks soportados

| Stack | Versión | E2E |
|-------|---------|-----|
| Flutter | 3.38+ | Maestro (recomendado) o Patrol v4 (legacy) |
| React | 19.x | Playwright |
| Go | 1.23+ | testing + httptest + testcontainers-go |
| Python (FastAPI) | 3.12+ | pytest-bdd + httpx |
| Google Apps Script | V8 | jest-cucumber |
| Laravel (PHP) | 12.x (PHP 8.4) | Pruebas de Feature (PHPUnit o Pest) contra PostgreSQL |

Servicios de infraestructura: Supabase, Neon, Stripe, Firebase, n8n, Stitch MCP.

MCPs propios en [`packages/`](packages/): `specbox-stripe-mcp` (setup-as-code Stripe), `specbox-supabase-mcp` (Edge Function secrets).

---

## Migración desde v5.28

Tooling automático que clasifica tu proyecto en uno de 10 estados conocidos:

```python
detect_v529_migration_case(project_path=".")  # te dice qué caso aplica
run_v529_migration(project_path=".", apply=False)  # dry-run / apply seguro
```

Casos sensibles que se difieren para revisión manual: feature en curso (caso 7), datos posiblemente en VPS (caso 3), `app_*.md` creados a mano (caso 9).

100% backwards-compatible. Sin `doc/app/`, sin sección `autopilot`, sin nada — el proyecto se comporta como v5.28.

---

## ¿Quieres saber más?

- 📖 **Plan completo de v5.29.0**: [doc/plans/v5.29.0_cognitive_load_reduction_plan.md](doc/plans/v5.29.0_cognitive_load_reduction_plan.md)
- 📋 **PRD del problema**: [doc/prds/cognitive_load_reduction_prd.md](doc/prds/cognitive_load_reduction_prd.md)
- 📜 **Histórico**: [CHANGELOG.md](CHANGELOG.md)
- 🛠️ **Reference técnico exhaustivo**: [CLAUDE.md](CLAUDE.md)

---

## Releases recientes

- **v5.29.0** ← actual — Cognitive Load Reduction.
- **v5.28.0** — Maestro Flutter E2E como runner recomendado para mobile.
- **v5.27.0** — `/stripe-standard` + `/stripe-switch-account`.
- **v5.26.0** — Paquete `specbox-supabase-mcp` para Edge Function secrets.
- **v5.25.0** — `/stripe-connect` para marketplaces.

---

## Configuración mínima

`.claude/settings.local.json`:

```json
{
  "specbox": {
    "backend_type": "freeform",
    "freeform_root_absolute": "/ruta/absoluta/al/proyecto/doc/tracking",
    "autopilot": {
      "level": "equilibrado",
      "image_budget_eur_per_feature": 5
    },
    "app_docs_sync": {
      "block_on_drift": false
    }
  }
}
```

---

## Licencia

SpecBox es **fair source**: el código está a la vista y su uso es gratis, también en producción y con
clientes, con licencia [FSL-1.1-ALv2](LICENSE) (Functional Source License, versión 1.1, con licencia futura
Apache 2.0).

- **Puedes**: usar el engine, la extensión, la CLI y el tablero FreeForm en tus proyectos y en los de tus
  clientes, en producción, sin firmar nada; estudiarlo, modificarlo y redistribuirlo con la licencia; y
  prestar servicios profesionales a quien lo use.
- **No puedes**: ofrecer un producto o un servicio comercial que compita con SpecBox (que lo sustituya o que
  ofrezca lo mismo o algo sustancialmente parecido).
- **A los dos años** de publicarse, cada versión pasa a Apache 2.0.

La FSL-1.1-ALv2 aplica desde la 6.30.0; las versiones anteriores conservan la licencia con la que se
publicaron (BSL 1.1 el engine, MIT la CLI y la extensión). Autoría y créditos en [NOTICE](NOTICE). Si
quieres consultoría, implantación, formación o soporte, mira [SERVICES.md](SERVICES.md).

---

<a id="english-version"></a>

# SpecBox Engine — English version

> **Agentic programming with Claude Code, without trading quality for speed.**
> v 6.65.0 — "Pliego" (over v6.64 "Timbre")
> [specbox.build/en](https://specbox.build/en/)

## What is this?

A system that turns Claude Code into a serious teammate:

- **Helps you go fast** without skipping traceability or quality.
- **Learns your project** and stops asking you what you already decided.
- **Blocks dangerous shortcuts**: commit on main, `--no-verify`, `push --force`.
- **Warns** about vague AC and code without a UC, so you fix them before moving on.
- **Coexists with your flow**: spec-driven with FreeForm/Trello/Plane depending on the client.

> The LLM provides speed. SpecBox provides quality and traceability.

## What's new in v6.65

**v6.65.0 — "Pliego"** ("terms sheet") gathers several use cases on a single page, and you approve them all with one yes:

- **One page, one yes**: `/bloque EP-03` prepares whatever an epic is missing and leaves it on one page: what gets done, what your yes
  covers, what was decided with the recommended option, the order, the criteria and the edge cases. You say yes in the chat, once.
- **Some things your yes never covers**: spending money, publishing to production, deleting real data, giving access to personal data
  and writing to third parties. And if a criterion changes later, it only asks again about that use case.
- **Access, before starting**: the page says which accounts, keys, permissions and programs are needed, which ones are there and how to
  give each missing one. It checks them without asking for or showing the value of any key.

It needs a SpecBox Cloud board and your project's hooks up to date (`/actualizar`). Without blocks, everything stays the same.

---

## What's new in v6.64

**v6.64.0 — "Timbre"** ("doorbell") makes sessions stop only when a person is needed, and go on by themselves once they answer:

- **It only stops with a reason**: there are six, such as «UC to accept» or «product decision». With the `stop_reason` measure in
  «block», a session with work you gave it does not end without one: it goes on, and after closing a UC it takes the next one.
- **You answer in the panel and the session goes on**: accept a UC, return it with a comment or change a decision, and in under a
  minute it continues by itself, with nothing to type in the chat. While it waits it costs nothing: no model calls.
- **The board knows who waits, why and since when**, even with the computer off, and lets you know after a minute.

All of this needs a SpecBox Cloud board. No project changes mode: the measure starts in «warn».

**v6.64.1 — "Linde"** ("boundary") fixes `/implement` in a folder that ends in `_api`: the phase guard took every file for code
and let none be written until the database was done. It now looks only inside the project. And two security fixes in the hosted
MCP.

---

## What's new in v6.63

**v6.63.0 — "Lacre"** ("sealing wax") has the result of the tests signed by a machine, not by whoever wrote the code:

- **The CI, in a clean copy**: `specbox recibo UC-XXX` repeats every check on the exact commit, in a new copy, and signs which
  criteria pass. What only works in your folder no longer gets through.
- **A person authorizes the key**: each computer has its own, kept in the system keychain. Whoever administers the project
  authorizes or revokes it in the panel; no agent can.
- **Signed and declared, apart**: SpecBox tells you whether a machine signed each criterion or only the agent says so. With the
  `machine_receipt` measure in «block», nothing is merged or closed without the signature.

Receipts need a SpecBox Cloud board and the standard local CI. No project changes mode: the measure starts in «warn».

---

## What's new in v6.62

**v6.62.0 — "Precinto"** ("seal") writes the tests before the code and says so if anyone changes them later:

- **Tests first**: `/implement` writes the contract and the tests of every criterion before any code, and they have to
  fail. The code is fitted to the test, not the other way round.
- **The exam is sealed**: before the code, the server keeps the fingerprint of every file that checks the UC, such as its
  tests, its contract and the CI. Only paths and fingerprints leave your computer, never the content.
- **If the exam changes, you are told**: when merging, SpecBox compares what is delivered with what was sealed and shows
  what changed. With the `sealed_exam` measure in «block», the merge waits until a person sees the changes and accepts.

The seal needs a SpecBox Cloud board. On the others, tests go first too and the note says there is no seal. No project
changes mode: the measure starts in «warn».

---

## What's new in v6.61

**v6.61.2 — "Tamiz"** ("sieve") sharpens the migration guard: it stops a schema change against production even behind a
query, and leaves other hosts and a plain `echo` alone. And `/stitch-loop` now creates loops with an account that has
access to Loop.

**v6.61.1 — "Vitrina"** ("display case") fixes the extension's Marketplace page: its images and links work, and three
badges their service had retired are gone.

**v6.61.0 — "Caballete"** designs with Google Stitch from start to finish, using your Google account's quota:

- **New project**: `/visual-setup` leaves a Stitch project with your design system, and `/plan` hands each screen to
  its agent, with its brief and its direction. The HTML stays in your repo at 1440 and 390.
- **Correct and comment**: `/design-review` corrects one screen without changing the others, and handles the comments
  you leave on the Stitch canvas.
- **Migrate from Claude Design**, feature by feature: first it says what would happen, then it uploads each artboard
  with its states, and `--volver` puts it back as it was.
- **`/stitch-loop`** connects your repo to Loop, the part of Stitch that reads the code and proposes improvements, and
  brings them to the board as pending UCs. It waits for Google to give your account access.
- **Rehearsed migrations**: in a project with a local environment, the `migration-guard` hook does not let a migration
  that was not rehearsed reach production.
- **Local MCP**: the CLI and the extension point one project, and only that one, at an MCP on your computer.

The step-by-step guide is in [doc/runbooks/stitch-canvas.md](doc/runbooks/stitch-canvas.md) (in Spanish). A project
that does not use Stitch does not change.

---

## What's new in v6.60

**v6.60.0 — "Albarán"** brings SpecBox up to date with one command and says which version it went from and to and
what it did:

- **`npx -y specbox@latest update`** brings the engine copy, the skills, the CLI, the VSCode extension and the
  project's hooks, agents and sensors to the latest version. `--check` says what would change without touching
  anything.
- **It never overwrites yours.** A hook you changed stays and its new version goes to a `.new`. What SpecBox no
  longer publishes is named and left in place. It makes no commits.
- **The report**: from which version to which, each operation, the changelog titles and what is left to you, in the
  terminal, as `--json` and saved in `~/.specbox/actualizaciones/`.
- **Several projects at once**: `--satellites` (the orchestrator and its satellites), `--all` (every SpecBox project
  on the machine) and `--branch` (a branch with its commit per project, never pushed).
- **`/actualizar`** does it from the Claude Code chat and only asks about changed or retired hooks.
- **VSCode warns** when you open a project that is behind, with «Update» and «Later», and the command «SpecBox:
  Update to the Latest Version» opens the report. The usual engine update now links new skills too.

The first time, an older CLI does not know the command: that is why it is `npx -y specbox@latest update`.

---

## What's new in v6.59

**v6.59.2 — "Rótulo"** makes `specbox hooks status` and `hooks update` say how many hook conditions change; before,
they said everything was up to date while changing them.

**v6.59.1 — "Condición"** fixes `specbox hooks update`: it renewed a hook's file but left its registration with the
previous version's condition, so the UC notice on opening the PR never fired. It now updates a condition SpecBox
published and keeps one the project changed.

**v6.59.0 — "Holgura"** makes SpecBox fit in the model's context and stop making it repeat itself:

- **The engine CLAUDE.md in 95 lines** (from 3,392). The detail moves to guides and to short rules that load with the
  files of their topic.
- **Skills split into a core and references**: /implement fits in what survives a compaction, and the 26
  model-invocable skills reach the model with their description.
- **Instructions for current models**: a single phase brief, with the files and functions it touches, and no
  pressure capitals.
- **Hooks warn once per session**: checkpoint, edge cases, contract first and APP-DOCS-SYNC. Tests wait for no
  phase, and the UC notice comes when the PR opens.
- **`read_skill` returns each skill's references** through the hosted MCP.
- **`specbox ritmo` counts hook blocks and compactions per UC**, to measure before and after.

The gates still stop the same things. Projects get the changes with `specbox hooks update`.

---

## What's new in v6.58

**v6.58.2 — "Recuento"** fixes `specbox ritmo`: two UCs with the same id on different boards
counted as one, which inflated calls per UC. It now counts each UC by its board.

**v6.58.1 — "Desglose"** fixes the subagent life cap: when a subagent asked the advisor, its context was counted
twice and the subagent could be stopped too early. It now measures the context of its last inference.

**v6.58.0 — "Reparto"** splits the work: subagents implement and test what they touch, and the main session's local
CI tests the rest. Hooks enforce it, not written rules:

- **Phase agent** `specbox-fase`: only the tools it needs, no CLAUDE.md and at most 150 turns. It starts with 6,900
  tokens against 70,002 for the generic agent. The risk review uses the read-only `specbox-riesgo`.
- **Launch control**: with an active UC, a generic, untyped or forked subagent is not launched, nor a brief that asks
  for the local CI, mutation or e2e.
- **Life cap**: a note at 80 calls, «answer now with your summary» at 120 and a stop 10 calls later.
- **Vetoed commands**: inside a subagent, the local CI, mutation, e2e and sleep loops do not start.
- **Counted CI runs**: after three full red local CI runs of a UC, the fourth waits for a person's approval.

`specbox hooks update` installs the hooks and both agents. The four blocking measures start in «block» on existing
boards too; `set_enforcement_mode` lowers them.

---

## What's new in v6.57

**v6.57.0 — "Constancia"** makes PHP mutation take only the time it needs and give the same result for the same
code:

- **Each mutant runs only the tests that go through its line**, not the whole test files: 4.8 times faster in the
  test project. `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` goes back to whole files.
- **A mutant that reaches the timeout is no longer just taken as killed**: it is rerun alone with three times the
  time, and if it reaches it again it is listed apart as «dies by timeout».
- **Each run is saved compressed in `.quality/mutacion/pasadas/`** (the 5 most recent), and the summary lists the
  mutants whose result changes since the previous run, or «Mismo resultado que la pasada anterior».

The local CI mutation block needs CLI 6.57.0 (`npm i -g specbox`).

**v6.57.1 — "Mediana"** `specbox ritmo` shows the median of calls per UC across the projects that delivered a UC
each week, next to the previous week's; `--by-project` shows each one and `--project-name a,b` limits it.

---

## What's new in v6.56

**v6.56.0 — "Artesano"** makes PHP, Laravel and Eloquent an official stack, and mutation no longer gives green
for code it cannot mutate:

- **`laravel` is a stack**: architecture guide, detection by `composer.json` with `laravel/framework` and
  `artisan` (even with a `package.json`), CLAUDE.md with its hooks and a baseline with its commands.
- **Pint before every commit and PHPStan with Larastan** when validating, with PHP on the machine or in Docker
  (`SPECBOX_PHP`).
- **`specbox mutar` mutates PHP with Infection**, only the lines the branch changes; in Laravel, one thread per
  test database with `LARAVEL_PARALLEL_TESTING=1`.
- **Never green without checking**: code in a language without a mutator (Go, Dart…) leaves the mutation
  «unchecked», and the local CI block first asks the CLI what it can do.
- **Local CI template for Laravel**: secrets, quality, tests, mutation and a FrankenPHP production image, all
  in Docker with a throwaway PostgreSQL.
- **The risk pass sees Laravel**: Eloquent and schema deletes, Policies, Gates and Blade's `@can`.

A project already registered as `unknown` moves to `laravel` with `update_project_meta(stack="laravel")` and
`upgrade_project`. Mutation needs CLI 6.56.0 (`npm i -g specbox`).

**v6.56.1 — "Criba"** adds `specbox phpunit afectadas --uc UC-XXXXX`: during a UC it runs only the PHPUnit
tests that cover what changed, from the last run's per-test coverage, plus the UC's group; without coverage,
the whole suite, and a change that only touches documentation runs nothing.

**v6.56.2 — "Compás"** brings the VEG's motion in line with «Lo que se rehúsa»: no archetype asks for
animations over 300 ms any more (R-29), and the VEG template and `/visual-setup` state the cap.

**v6.56.3 — "Herencia"** makes a satellite without an autopilot level of its own work with its orchestrator's:
merge-guard no longer asks for a person's acceptance when the orchestrator is in «agresivo». The CLI is also
published to npm again (the PHP tests no longer step on each other's `vendor/` cache).

---

## What's new in v6.55

**v6.55.0 — "Relevo"** leaves claude.ai/design before it closes on December 14, 2026, and carries on
with Claude Design inside Claude, as a canvas:

- **`/visual-setup` reads your project**: with `design-system.tokens.json` it recommends Claude
  Design; without it, Stitch. If your settings still point to claude.ai/design, it warns you and only
  deletes those keys if you say yes.
- **The MCP retires the five tools that talked to claude.ai/design.** `/visual-setup` 2.9.3 (publishes
  your system as an Artifact), `/plan` 6.0b (one canvas per feature) and `/design-review import`
  replace them.
- **The Claude Design guide** explains the move from claude.ai/design in 4 steps.

A project without `veg.providers` does not change: it stays with Stitch. To move a claude.ai/design
project, see [Anthropic's guide](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude).

---

## What's new in v6.54

**v6.54.0 — "Sensor"** catches locally what a review with an LLM used to catch:

- **Screen sensors in your e2e**: overflow, focus, important elements and touch size at five widths,
  in Chromium and WebKit. `specbox e2e instalar` puts them next to your `playwright.config`.
- **Fast e2e**: in parallel, with own data per test, and `specbox e2e afectadas --uc` runs only the
  tests of what changed. In the portal, the suite went from 197 s to 66 s.
- **Tests that test**: `specbox mutar` and the local CI mutation block mutate only the changed code and
  go red when a mutant survives.
- **Edge cases before code**: /plan goes through seven classes of edge cases per UC and the person
  decides each one.
- **An LLM only where there is risk**: a rule decides whether the story touches access, permissions,
  payments, deletions or migrations. If it does, one single review per story, and its findings stay as
  tests.

100% backwards-compatible. `npx specbox@latest hooks update` brings the new notes;
`npx specbox@latest e2e instalar`, the sensors.

---

## What's new in v6.53

**v6.53.0 — "Tijera"** cuts the cost of reviews. What a rule decides, the computer checks locally:

- **No chained reviews**: /implement and /fix no longer launch AG-08, AG-09a or AG-09b in subagents, nor
  the isolated evaluator before merging. With them, a delivered UC went from 110 calls to 356
  (measured on 2026-12-05).
- **What replaces them**: the local CI (lint, tests and coverage) and the tests of each criterion,
  written by the same session. Outside the «agresivo» autopilot, also a person's acceptance in the
  panel (`human_acceptance`).
- **`specbox ritmo`**: calls, subagents and context per UC and per week, read from the local Claude Code
  transcripts, without network.
- **Hooks from any folder**: registrations use `$CLAUDE_PROJECT_DIR`. `specbox hooks update`
  rewrites old paths, and `--global` removes the registrations from `~/.claude/settings.json`.
- **No PR with the local CI red**: `ci-local-pr-guard` stops `gh pr create` unless the local CI is
  green and complete on the current commit.

100% backwards-compatible: `human_acceptance` starts in «warn» and `record_review_verdict` is still
accepted. For the new hook paths, run `npx specbox@latest hooks update` in each project.

---

## What's new in v6.52

**v6.52.0 — "Lupa"** looks closer at every screen before the reviewer sees it:

- **Five widths and zoom**: 1440, 1024, 768, 390 and 320 px, plus the browser zoom at 200 %; what only
  fails with zoom goes apart.
- **Worst-case data**: texts doubled and lists tripled; what only then overflows or gets cut is reported
  as a warning.
- **Accessibility**: with the project's axe-core, its serious failures are one more fixed point (F-21);
  without it, the report says «not measured».
- **After each interaction**: up to 3 interactions from the brief (click, focus or hover), with a capture
  and the rules in that state, and one checklist point each.
- **«What we refuse», dated and counted**: the list has a version, a date and a source per entry, and
  `verify` counts its marks on each screen; 3 or more warn of a template screen, and what the brief
  asks for does not count.

100% backwards-compatible: the design verdict stays in warn and the marks do not change it.

---

## What's new in v6.51

**v6.51.0 — "Casilla"** turns the design reviewer's rubric into a checklist:

- **The checklist comes from the brief**: each screen has its points (the brief's questions, pieces,
  data and constraints, each with its phrase), plus its platform's fixed points, one per measured rule.
- **The reviewer ticks boxes instead of scoring**: each point passes, fails or does not apply, with the
  capture zone that justifies it. A failure without a zone does not count.
- **A script computes the verdict**: Block when an essential point fails, Needs changes when a task
  point or a measured rule fails, Approve otherwise; aesthetics are scored but never block.
- **The third measurement**: the reviewer now approves clean screens (false alarms 9 of 12, was 12 of 12)
  and catches 22 of 24 defects. It still does not meet the rule, so its verdict stays in warn.

100% backwards-compatible: the design verdict stays in warn by default and the design gate reads older
verifications.

---

## What's new in v6.50

**v6.50.0 — "Vara"** measures the design reviewer before letting it block anything:

- **A golden set**: 12 clean screens from four products, 24 variants with a single injected defect
  (8 types) and 7 anchors rated by the product owner, all regenerated with one command.
- **A command that measures the reviewer**: it runs the reviewer over each screen in an isolated folder
  and gives three figures (false alarms, defects caught per type and agreement with the anchors),
  compared with the previous measurement.
- **The first measurement, published**: the reviewer finds the defects but approves no clean screen.
  It does not meet the rule (false alarms of 10 % or less and detection of 80 % or more), so its
  verdict stays in warn. The next lever is the rubric.

100% backwards-compatible: the design verdict stays in warn by default.

---

## What's new in v6.49

**v6.49.0 — "Cláusula"** puts a contract in front of every acceptance test:

- **A contract per criterion**: before generating any test, AG-09a writes its preconditions, its
  postconditions and what the criterion leaves undefined. Each test cites what it checks and the
  evidence report shows the contract next to the result.
- **Measured before enforcing it**: with 50 seeded faults in 5 UCs, the tests written from the contract
  caught 94 of 100 against 91 without it, with no false positives. That is why the contract is the default.
- **The `contract_first` measure**: in «block», no acceptance test is written without the complete
  contract; it starts in «warn».

100% backwards-compatible: the measure starts in «warn» and a project can switch the contract off.

---

## What's new in v6.48

**v6.48.0 — "Remiendo"** brings a light path for small bugs:

- **/fix**: a fix without a PRD or a plan, but with a trail. First a test that reproduces the bug and
  fails; then a UC with one criterion a person approves (in the story you name or in «Arreglos sin
  PRD»), the `fix/` branch, the fix, the receipt with the test, the review and the close on the board.
- **When it stops being small**: over 5 files (tests aside), an API contract or a data migration, /fix
  stops and proposes /prd. If no test can reproduce the bug, it proposes /feedback.
- **/manual-test with a board** fixes each code bug with /fix, and without a board works as before.

100% backwards-compatible: no new measure, and without a board /fix only says it needs one.

---

## What's new in v6.47

**v6.47.0 — "Spec viva"** closes the local CI gate with two pieces:

- **The impact radius**: every commit is classified by what it touches (API contract, data migration,
  dependencies or internal code). In «block», a contract or a migration waits for a person to approve
  it, autopilot included.
- **A living spec per feature**: `doc/spec/<feature>.md` says what the system does today, with the
  criteria of the closed UCs, and a PRD that is fully delivered is marked as superseded.

100% backwards-compatible: the measure starts in «warn» and no PRD becomes superseded by upgrading.

---

## What's new in v6.46

**v6.46.0 — "La puerta"** puts a gate between the code and its spec in the local CI:

- **The drift gate**: `specbox drift` shows each file the branch changes with the UC that claims it,
  or «sin UC», and names the dependencies the plan does not declare. In «block», the CI fails.
- **What was closed is remembered**: the board keeps the files each closed UC changed, and a later
  change to them warns with the proposal to review its criteria.

100% backwards-compatible: the measure starts in «warn» and a UC closed earlier never warns.

---

## What's new in v6.45

**v6.45.0 — "Hilo conductor"** ties each criterion to its phase, its code and its test:

- **The plan says what each phase covers**: each phase lists its criteria and the files it expects to
  touch, and the new `check_plan_contract` tool flags a criterion no phase covers.
- **The receipt says what implements it**: each criterion's files, test and phase, on the four
  backends, returned by `get_uc`.
- **At the close, the work against the plan**: each phase lists what is extra and what is missing.
- **Each criterion, by its test**: with the acceptance tests' `results.json`, a criterion passes only
  when its test passes.

100% backwards-compatible: an older plan still works and the report says the link is missing.

---

## What's new in v6.44

**v6.44.0 — "Visto previo"** has a person approve the criteria before anyone implements them:

- **Approve the criteria** — the new `approve_criteria` tool records who approved a UC's criteria and
  when; /prd asks for it at the end of seeding and the autopilot never does it for the person.
- **A change needs a new approval** — rewriting, adding or retiring a criterion leaves the UC unapproved.
- **The `ac_approval` measure** — in «block», `start_uc` does not start an unapproved UC and
  `find_next_uc` does not propose it; in «warn», the default, it warns and proposes approved UCs first.

100% backwards-compatible: the measure starts in «warn» and the UCs open when it is hardened count as
«approved by migration».

---

## What's new in v6.43

**v6.43.0 — "Para siempre"** makes what gets accepted at the end what was asked for under that id:

- **A criterion keeps its id forever** — `delete_ac` retires it with a reason and does not renumber
  the others; the retired one stays visible in `get_uc` with its reason, date and receipts, and its id
  is never used again.
- **Re-seeding does not rewrite silently** — `import_spec` leaves a UC that exists as it is and
  reports the differences; it only changes it with `on_existing_uc="apply"`.

The criteria totals the panel, the portal and the app show do not change with this version.

---

## What's new in v6.42

**v6.42.0 — "Otra mirada"** makes sure whoever implements a UC is not whoever approves it:

- **Independent review before merging** — with the `independent_review` measure, merging needs a
  person accepting the UC in the panel or, in «agresivo» autopilot, an isolated evaluator's «accepted»
  verdict from another context. The board knows who implemented it and rejects their own verdict.
- **Acceptance comes before the merge** — a person accepts, or returns with a reason, a UC in review
  from the panel (v0.28.0 «Visto bueno»).
- **What each UC costs** — the new `uc-usage` hook records the real tokens of each UC, and
  `get_project_kpis` gives the review time (p50 and p90) and the tokens per UC and per criterion.

100% backwards-compatible: the measure starts in «warn» and older UCs show as «estimated».

---

## What's new in v6.41

**v6.41.0 — "Con recibo"** makes «done» mean the same for whoever implements and whoever reviews:

- **Closing a UC needs every criterion with a passing receipt** — with the `closing_evidence` measure in
  «block», `complete_uc` does not close and says which criterion is missing and why; in «warn», it
  closes and warns.
- **So does merging** — the new `merge-guard` hook applies the same rule before `gh pr merge`, and
  `/implement` marks the criteria before merging: a failing acceptance test is not merged.
- **FreeForm keeps the receipts of each criterion**, with who marked it, like native.

100% backwards-compatible: the measure starts in «warn» and UCs already closed are not rechecked.

---

## What's new in v6.40

**v6.40.0 — "Por escrito"** writes down, next to the spec, what used to live only in the conversation:

- **Each criterion says how it is checked** — automated test, manual test, review or measurement; a new
  criterion without it gets the `no_verification` warning.
- **Each story says what it leaves out** — its exclusions reach the board through `import_spec`; a story
  without them is still created and gets the `no_exclusions` warning.
- **The PRD says what; the plan, how** — PRD format 2 leaves the stack and the files to the plan and only names
  files under «Restricciones de implementación»; the `check_prd_format` tool checks it.
- **Discarded alternatives stay next to the spec** — option, reason and who discarded it, or «Ninguna».

100% backwards-compatible: everything warns and nothing stops the work; existing criteria and PRDs get no new
warnings.

---

## What's new in v6.39

**v6.39.0 — "Umbral"** checks the spec at the UC's door:

- **`start_uc` measures the criteria before reserving** — with the `spec_quality` measure in «block», a UC with no
  criteria or below the project threshold (1.0 by default) does not start, and the answer says which criterion
  fails and why; in «warn», it starts with the warning.
- **What is still undecided stays marked** — a `[POR DECIDIR: …]` mark in the UC or a criterion stops the start
  with `pending_decisions` in «block»; the PRD and plan templates gain «Pendiente de decidir».
- **Criteria use normative language and limits with a figure** — «should» or «fast» without a number stop passing;
  a performance figure with no network, volume or device warns. Only for criteria written from this version on.

100% backwards-compatible: both measures start in «warn» and existing criteria keep their verdict.

---

## What's new in v6.38

**v6.38.0 — "Lo justo"** gives the agent what it needs and no more, and keeps the spec current in the same PR:

- **The template CLAUDE.md goes from 390 to 160 lines** — the Quality Contract, the persistent memory check and
  the UC walk stay; the rest lives in the skills and the guides. `upgrade_project` only changes the template's
  zones and keeps the project's sections; an older CLAUDE.md first gets a proposal with what leaves and where it
  goes.
- **The «roadmap» zone only travels when asked for** — state changes answer as in 6.36 unless the hook asks.
- **The context budget is measured** — every subagent is logged with its size; in «block», one over budget is
  not launched.
- **The PRD changes in the same PR as the code** — the new `prd-sync-guard` hook checks it before merging; a UC
  without a PRD passes when marked with a reason.

100% backwards-compatible: both new measures start in «warn» and a project's CLAUDE.md does not change without
`upgrade_project`.

**v6.38.1 — "Sin atascos"** unsticks the engine copy the extension manages: since 6.34.0 it stayed on that version
because the rebuild left a change in `package-lock.json`; now it leaves none and the extension heals copies already
stuck when it updates. And `prd-sync-guard` finds PRDs with their own name inside their folder.

---

## What's new in v6.37

**v6.37.0 — "A la vista"** makes the hooks see the real project, with the remote MCP too:

- **The active UC is marked in the project** — `start_uc` returns the marker and a hook writes it; the «code
  with no active UC» note stops appearing with a UC in progress.
- **Pushing stops warning for nothing** — after marking the criteria and moving the UC to review there is no
  note; when something is missing, it says which criteria or that the UC is not in review.
- **The reservation is checked against the board** — when someone else holds the UC or the reservation was
  released, the note says so; offline it uses the saved reservation and says that too.
- **Projects onboarded by the extension are recognized** — and the first EP-20 measure that acts,
  `commit_on_main`, starts in «warn» for them; the usual ones keep the commit-on-main block.
- **The canon's roadmap follows the board** — the «roadmap» zone of `app_prd.md` is regenerated after each
  state change, in the orchestrator and only on main.

100% backwards-compatible: nothing that blocked stops blocking, and what turns on for the first time warns.

---

## What's new in v6.36

**v6.36.0 — "Convivencia"** gets SpecBox ready to enforce what the spec asks without breaking the projects
that already worked with it:

- **One mode per measure and per project** — every measure that can stop work is «off», «warn» or «block»,
  stored with the board (native or FreeForm). A project that already existed starts with everything in
  «warn»; a new one, with each measure's new-project mode, which today is also «warn».
- **Nothing hardens blindly** — moving a measure to «block» first shows how many open UCs it would stop and
  why, and asks for confirmation. UCs that were already open predate the rule until their text or criteria
  change.
- **Skipping a block leaves a trace** — it needs a reason, works once, and records who, when and why. The
  report shows each measure's skip rate.
- **A measure is only born in «block» with data** — 14 days blocking on the EmbedBuild boards, at least 20
  blocks and 10 % skips or fewer.

100% backwards-compatible: no measure goes to «block» by itself, and Trello and Plane only warn.

---

## What's new in v6.35

**v6.35.0 — "Palabra"** makes the engine say only what it does, and do what it says:

- **The documentation says what happens** — the Definition Quality Gate warns about vague criteria, spec-guard
  leaves a note when no UC is active, and Spec-Code Sync lists each phase's files without checking them against
  the plan yet.
  The skills, the rules, this README and the instructions the MCP sends to clients say so, and a test fails if
  the promise comes back without the code that keeps it.
- **Session start reads the canon** — the stack, tracking backend and autopilot from `doc/app/app_spec.md`
  reach the session when it starts, as CLAUDE.md promised.
- **The context budget sees subagents** — the guard listens to the `Agent` tool, the one Claude Code uses.
- **A new project starts with discovery in «warn»** — `onboard_project` and the extension write it when they
  create the settings; a project that already existed does not change.
- **`add_uc` follows the story's numbering** — on a board numbered `UC-{story}{NN}` the new UC continues the
  series; it takes an explicit `uc_id` and creates nothing if the id belongs to another story.

100% backwards-compatible: existing projects keep their settings, and boards numbered in sequence keep the old
rule.

---

## What's new in v6.34

**v6.34.0 — "Foto fija"** makes `get_marketplace_stats` read the daily snapshot of what is visible from
outside, stored in the database:

- **One snapshot a day** — a server task stores every morning the Marketplace installs and updates, npm
  downloads and GitHub stars. The tool reads them from there, with their growth and daily series, instead of
  relying on a workflow that never kept anything.
- **Public figures only** — GitHub traffic stays out of the tool. With no snapshot yet, it says so and why,
  without internal details.

100% backwards-compatible: `total_installs` and `daily_series` keep their shape; nothing changes in the
extension.

---

## What's new in v6.33

**v6.33.0 — "Latido"** lets SpecBox know how many people use it, without knowing who anyone is:

- **The activation finally counts** — the extension used to send an empty id when it was not installed from
  the website; the database rejected it and none was recorded since June. Now every install has its own random
  id and says whether it came through the website or straight from the Marketplace.
- **An anonymous heartbeat a day** — at most once a day the extension says it is still in use, with its
  version, the platform, the VS Code version and the board type of the open folder. No paths, names or emails.
- **Off with VS Code telemetry** — with `telemetry.telemetryLevel` set to `off` nothing is sent; the
  extension's README says what is sent and how often.

100% backwards-compatible: nothing changes in the engine or the MCP; only the extension.

**v6.33.1 — "A la primera"** counts every new install from the Marketplace on its first start: in 6.33.0 the
activation waited until the engine install notification was answered. And the engine is tested in local, with
the same standard CI as the rest of the ecosystem.

## What's new in v6.32

**v6.32.0 — "Sello"** makes each acceptance criterion's receipt say what it proves, and stop counting when
what was accepted changes:

- **Rewriting a done criterion leaves it pending** — and its UC's acceptance is voided: what was checked was
  the previous text. It happens through any path (`update_ac`, an import or direct SQL) and the response says
  so.
- **Every receipt carries its commit** — `mark_ac` takes the commit and repository the criterion was checked
  against; `/implement` fills them in and links to that commit, not to `main`.
- **"No repeatable test"** — `get_uc` flags done criteria that no automated test checks again (they only have
  a screenshot, a link or a note).

100% backwards-compatible: older receipts stay, without a commit, and the flag is computed on read.

## What's new in v6.31

**v6.31.0 — "Mudanza"** comes with SpecBox's database moving to its own Supabase stack, on the same machine
as the hosted MCP and the panel, with no traffic quotas:

- **A cap per identity on the hosted MCP** — no one goes over 1,200 calls per hour or 5,000 per day; past the
  cap, the tool returns `RATE_LIMITED` and says when to come back. Far above what a person working does.
- **A lighter `get_uc`** — it reads only the requested UC and its story: 19–20 KB down to 3–4 KB on a large
  story.
- **The extension, on the new database** — the activation event (anonymous, sent once) goes to
  `supabase.specbox.build`.

100% backwards-compatible: projects don't need to change anything.

## What's new in v6.30

**v6.30.0 — "Juego limpio"** makes SpecBox **fair source**: the engine, the CLI and the extension move to the
FSL-1.1-ALv2 and are free to use, also in production and with clients, without signing anything:

- **FSL-1.1-ALv2 license** — any use except offering a product or service that competes with SpecBox; each
  version becomes Apache 2.0 two years after its release. Versions before 6.30.0 keep BSL 1.1 (engine) and
  MIT (CLI and extension). Authorship in `NOTICE`.
- **Services and support** — `SERVICES.md` replaces the commercial license: consulting, implementation,
  training and support, with no contract needed to use the engine in production.
- **No prompts to read** — the project template lets the 99 SpecBox MCP tools that only read (`get_*`,
  `list_*`, `read_*`, `find_next_uc`…) run without asking; the tools that write keep asking.

100% backwards-compatible: projects get the new permissions when they update the template.

## What's new in v6.29

**v6.29.0 — "Candado"** closes doors: what the MCP reads, what the server lets through without an account,
what a project lets Claude do without asking and what the extension runs:

- **The read-only tools stay in their folder.** Plans, hooks, skills, agent prompts, docs and evidence are
  read only inside their folder; a name with a path is answered like one that does not exist.
- **The remote server does not start without a transport policy.** `SPECBOX_TRANSPORT_AUTH` has to be
  declared (`off`, `grace` or `enforce`), and the image installs pinned dependencies, each one checked.
- **The project template asks** before running commands and opening the web, and forbids reading your
  credentials and `.env`. The mode without questions goes in your `settings.local.json`.
- **The extension runs nothing from the opened folder** and follows the published releases: the engine
  clone only moves when you accept a release, and "Later" really waits.

If you deploy the engine with Docker, declare `SPECBOX_TRANSPORT_AUTH`; for the autopilot without questions,
see `doc/guides/permisos.md`.

**v6.29.1 — "Bisagra"** opens those doors for whoever should pass: FreeForm with the hosted MCP works from
`/app-init`, the extension asks for the GitHub account in FreeForm too before the MCP requires it on 30 October
(free; the board stays in your repository), the SpecBox skills can be read again under the permissions
template, and the discovery gate, the skill scripts, the pre-commit lint, the values `/prd` and `/plan` inherit
and `/handoff` are fixed.

**v6.29.2 — "Tesela"** makes FreeForm with the hosted MCP hold a real project: the board travels in fragments
(creating a UC on a 134-item board goes from ~113 KB to ~0.6 KB, without repeating ids), `npx specbox hooks
update` updates the project's hooks without overwriting the ones you changed, `/implement` no longer needs the
engine's Python, and the Stitch key travels in a header, not through the conversation.

## What's new in v6.28

**v6.28.0 — "Plural"** goes from "the session" to "the sessions": each satellite of the ecosystem sends its
heartbeat to the orchestrator board, and with several sessions working at once the panel and the app see
all of them, not only the last one:

- **Every live session of a project.** A new board view lists each unfinished session with a heartbeat in
  the last fifteen minutes, with its UC, its phase and whether it waits for an answer, and
  `get_live_session` returns them in `sessions`, from the latest heartbeat to the oldest. The usual "live"
  session does not change.
- **Publishing the extension checks the tag.** If the tag is not the extension version, it stops before
  packaging and prints the three versions.

100% backwards-compatible: `session` and `v_live_sessions` stay the same, and the new view is already in the
production board.

## What's new in v6.27

**v6.27.0 — "Bolsillo"** ("pocket") puts the board in your pocket: the engine tells it what each session
is doing, which decisions wait for a person and what deserves a notification, which is what the panel and
the SpecBox Mobile app need to watch autopilot sessions from the phone:

- **A heartbeat for each session.** A new hook sends the board the UC, the phase and whether the session
  waits for an answer, whenever something changes or every two minutes, never blocking. The panel and the
  app see which sessions are alive and what they are on.
- **Deferred decisions.** With the queue on (`autopilot.queue_enabled`), the autopilot keeps going with
  the default option and leaves the decision in the board; it is resolved from the panel, the app or
  another session, and the next session applies it when it starts.
- **Notification events.** The board records, in the same transaction as the change, when a UC is done,
  a story is closed, a UC becomes ready to accept or a session waits or stops. No spec text or personal
  data.
- **The commit linter analyses Dart 3.12 projects**, which reject the option it used.

100% backwards-compatible: without the queue on, the autopilot asks as before, and the new tables are
already in the production board.

---

## What's new in v6.26

**v6.26.0 — "Extensión"** ("extension") fixes the VSCode extension on Windows and makes it say what is
missing:

- **Installing no longer deletes the skills on Windows.** Installing and then onboarding a project
  could empty, through the junctions in `~/.claude/skills`, the 26 skills of the engine copy.
- **The engine copy repairs itself**: on startup the extension writes back from git what was deleted
  and says how many skills came back. It never touches a modified file or a copy in another folder.
- **«Install Engine» only says it finished when the skills work**; if one is missing, it names it and
  offers the Health Check.
- **The diagnosis separates engine and skills**: the Engine row shows the version and the count is only
  the 26 SpecBox skills (0/26 … 26/26), with the missing ones and how to restore them.
- **The notice after an update no longer contradicts the panel** and names the real command, «SpecBox:
  Onboard Project», with a button.

**v6.26.1** publishes the extension on the Marketplace with a 1024×1024 icon, the largest it now accepts.

---

## What's new in v6.25

**v6.25.0 — "Lienzo"** ("canvas") brings what is designed in Claude Design into the project:

- **`/plan` creates one canvas per feature**, with two artboards per screen (1440 and 390) from the
  brief, the project's design system installed and its real components.
- **`/design-review import`** brings the approved artboards to `doc/design/` as HTML that works
  without the canvas engine and says which canvas and version it comes from. If nothing changed,
  nothing is written.
- **`/design-review comments`** turns every canvas comment into a fix or, when it asks for
  something else, into feedback on the affected criterion.
- **`/visual-setup` publishes the design system** from the project's tokens, so the canvas paints
  with it without declaring anything.
- **Hooks warn or block for real**: guards stop the action before it happens and notes reach the
  agent.

## What's new in v6.24

**v6.24.0 — "Criterio"** ("judgement") teaches the engine to judge what it designs, not just to generate it:

- **`/design-review`** — before a screen is drawn, a brief (who it is for, which three questions it answers and with what real data) and a visual direction checked against what would come out by default. No brief, no design.
- **`/design-review verify`** — screenshots at 1440 and 390, horizontal scroll measured and rules that say where each problem is (contrast, tap areas, `transition: all`, reduced motion…), plus a reviewer who did not design the screen and gives a verdict. Also on Flutter, with widget-test screenshots and no simulator.
- **`/implement` verifies every screen** and leaves the verdict in the PR and in the evidence. It warns by default; with `specbox.design_review.mode: "block"`, a Block stops the move to review.
- **`/plan` critiques every candidate** from Stitch or Claude Design before keeping it, and **`/visual-setup`** proposes its own direction instead of preset aesthetics.
- **Hooks run again** — their conditions were regular expressions that Claude Code never matched. The hooks guide explains how to write them.

Everything warns by default: no project is blocked unless it asks to be.


**v6.23.0 — "Poda"** ("pruning") cuts what it had already announced would go:

- **Milestones are gone** — `set_uc_milestone`, `set_uc_milestone_batch`, `get_milestone_status`, `rebalance_milestones` and `milestone_acceptance_check` disappear, and `update_uc`, `update_us`, `add_uc` and `get_satellite_queue` no longer take `milestone`. Group the work with epics (`add_epic`, `set_us_epic`, `list_epics`, `get_epic`).
- **`get_board_diff` compares what you send** — you send your two board snapshots and it tells you what changed; the hosted server no longer looks for those files on its disk.

A call to a milestone tool now answers that the tool does not exist.

## What's new in v6.22

**v6.22.0 — "Cerrojo"** ("deadbolt") bolts what the hosted server left open to anyone who named a project, and brings the Stitch tools up to date with its API:

- **Your Stitch key lives only in your session** — the server no longer stores it on disk, and another session naming your project cannot use it. `/plan` and `/visual-setup` send it again in each session.
- **A project's state is touched only by who can see it** — on the hosted server, telemetry, activity and audit evidence require the project to be yours, and errors list only your projects.
- **The hosted server neither reads nor writes your disk** — tools that take a path on your machine answer before touching anything; use them with the local MCP. Switching backend returns the changes to your files for you to write.
- **A test keeps it from coming back** — it walks every registered tool and fails when a new one opens any of these holes.
- **Stitch, up to date** — calls in the current API shape, failures that arrive as errors, 6-minute waits without repeating a generation, `GEMINI_3_8_FLASH` by default, account design systems and shared projects.

With the hosted MCP one thing changes: the canonical documents, queue, decisions and implementation status tools answer with a notice instead of using the server's disk. With the local MCP nothing changes.

**v6.22.1 — "Llave"** ("key") brings those tools back to the hosted MCP: you send your files and get back what to write, without the server touching its disk. Also, the MCP reads from the board only what it needs and the extension asks who you are every 30 minutes instead of every minute.

**v6.22.2 — "Mesura"** ("restraint") makes the extension's changelog tab on the Marketplace say again what each version changes.

## What's new in v6.21

**v6.21.0 — "Gavilla"** ("sheaf") binds stories into epics, like ears of wheat in a sheaf:

- **Epics in the board** — above the story there is a single grouping, the epic, with a name, an objective and an order. Its state and progress are not written: they come from its stories, and without criteria it does not make up a 0 %.
- **The whole flow knows them** — six tools to create and query them; reads name the epic and the satellite of each story and use case; `/prd` asks which epic a feature belongs to and seeding creates it; `/implement EP-NN` works an epic from start to finish.
- **Verified is not accepted** — the board keeps a person's acceptance apart, voided by itself if the use case stops being done, and the public home counts how many closed use cases someone accepted.
- **A project is only read from inside** — board reads check membership just like writes, and opening a session makes nobody a member.
- **Milestones go away in 6.23.0** — they keep working for two more versions and warn in every answer; use epics.

100% backwards-compatible: without epics, the board and the autopilot answer as always.

## What's new in v6.20

**v6.20.0 — "Cableado"** ("wiring") makes the hooks SpecBox promises arrive connected:

- **Projects get every hook** — the template wires the seven the engine used and projects never received: resuming the session from the handoff, warning before reading huge files, the context budget and file ownership of `/implement` subagents, FreeForm paths, the discovery gate and the canonical-docs gate. None blocks by default.
- **The extension flags a broken hook** — the health check lists every hook a project configures and does not have on disk. A hook that does not start protects nothing.
- **`CLAUDE.md` names what exists** — skills, hooks and agents complete and checked on every PR; the `/audit` auditor becomes AG-11.

100% backwards-compatible: no new hook blocks by default and there are no migrations.

## What's new in v6.19

**v6.19.0 — "Escaparate"** ("shop window") makes what the engine shows in public match what it has:

- **A shop window with real receipts** — the [specbox.build](https://specbox.build/en/) home shows, live, a use case from our own board and the receipts of its criteria, from a public read-only view that never shows the detail nor the internal criteria.
- **Figures that add up** — the site counts the 192 tools the MCP lists (126 before), stops counting what was retired, keeps code names in the changelog, and its activity snapshot adds up.
- **Every AC event knows its use case** — the `audit_log` stores `uc_id` on every mark, edit, creation or deletion of a criterion.
- **One version of each migration** — `migration_twins.py` checks that `supabase/migrations` is an exact copy of `server/db/migrations`.
- **The hook says what it is** — the "read before you write" block no longer says SpecBox brings the speed: the LLM brings the speed; SpecBox, the control and the quality.

100% backwards-compatible: no board migrations.

## What's new in v6.18

**v6.18.0 — "Mudanza"** ("moving house") moves the hosted server to `mcp.specbox.build` and lets clients move by themselves:

- **The server answers at `mcp.specbox.build`** — and at its earlier name, `mcp-specbox-engine.jpsdeveloper.com`, which keeps working with no retirement date. `scripts/check-mcp-hosts.mjs` checks that both answer the same: every Monday on GitHub and in every release with this computer's token.
- **The extension and `specbox login` use the new name** — after updating, the extension rewrites the Claude Code entries that pointed at the earlier one (user scope and every project) and first saves a copy in `~/.specbox/backups/`, without any token.
- **Nobody loses the connection** — this computer's credential serves both names: the one saved under the earlier name keeps being used.
- **Everything under specbox.build** — the site lives at [specbox.build](https://specbox.build/en/), the contact is `hola@specbox.build`, and the security policy, the connection guides and the npm and Marketplace pages point there.

100% backwards-compatible: an installation that is not updated keeps working with the earlier name.

## What's new in v6.17

**v6.17.0 — "Evidencias"** ("receipts") makes every accepted acceptance criterion show its receipt:

- **Structured receipts** — `mark_ac` and `mark_ac_batch` accept, besides the usual free text, a receipt `{type: test|screenshot|diff|url|pr, label, link?, detail?}`. The Native board stores it with the AC, together with who marked it and when; a malformed receipt marks nothing.
- **`get_uc` shows the receipts** — per AC, its evidence with type, label, link, who and when, and who accepted it. On Trello, Plane and FreeForm they are rebuilt from the comments with the author unknown: never invented.
- **What came before has a receipt too** — migration 0028 turns the `AC-XX: PASSED — …` comments into receipts with their date.
- **The native backend tests run on every PR** against a real Postgres and the full suite no longer hangs; the CLI waits for npm even when a version stays "staged", and the dev Postgres starts on the port you choose (`SPECBOX_NATIVE_PG_PORT`).

100% backwards-compatible: free-text evidence is stored and commented exactly as before.

**v6.17.1 — "EngineFirst"** the engine creates projects without the panel: when there is no organization to assign, `setup_board` creates the project without one instead of failing.

**v6.16.0 — "Goma"** ("eraser") removes what was created by mistake and fixes what went wrong when closing "Tinta":

- **Really delete a UC created by mistake** — `delete_uc` with `purge=true` deletes the UC, its ACs, its state transitions, its reservation and its branch record in one transaction and keeps a copy in the audit log. Only when the UC never had work (backlog or archived, no AC done, no evidence, no reservation); otherwise it archives it as always and says why.
- **The extension speaks Spanish end to end** — with VS Code in Spanish, no notification, button or install step is left in English; `npm test` fails when a text is left untranslated.
- **The release security check** no longer takes design tokens for credentials.

100% backwards-compatible: without `purge`, `delete_uc` keeps archiving; on Trello and Plane, `purge` archives.

**v6.15.0 — "Tinta"** makes the engine and the extension speak the SpecBox ecosystem's single design system: one source of colours, type and components for the panel, the portal, the site and the extension.

- **Design tools read the system** — `generate_design_md_tool` takes the system tokens (`design-system.tokens.json`) as the only source and reports which values fall outside; Stitch and Claude Design output is marked as a candidate and `/plan` writes each plan's design source.
- **The design gate blocks what leaves the system** — hand-written colours, foreign fonts, weights above the maximum and gradients, with file and line; in autopilot it blocks before review or opening the PR.
- **The extension speaks the same visual language** — the sign-in return page and the health panel use the system tokens (dark by default and following the VS Code theme) and named Lucide icons; the status bar always shows the state word and, when everything is fine, `[x] SpecBox vX · ready`.
- **The `specbox` CLI publishes itself to npm** on every tag (trusted publishing).

100% backwards-compatible: a project without system tokens keeps its Brand Kit and gets a notice with a link to the guide.

---

## What's new in v6.14

**v6.14.0 — "Front Door"** makes sure nobody talks to the remote MCP without identifying themselves, and that connecting never means copying tokens.

- **Transport authentication** — the remote server checks the token on every HTTP request; the operator decides when to require it (`off`, `grace` with a notice and a deadline, `enforce`).
- **One token per device, with expiry** — signing in again from the same computer replaces the token instead of adding one; it expires after 90 days and renews itself.
- **`npx specbox login`** — a one-time code confirmed in the panel with GitHub; the token goes into the system secure store (Keychain, Secret Service, DPAPI) and Claude Code sends it through a headers helper.
- **The VS Code extension does the same on sign-in** — and, when it updates, connects the computer with no manual steps. The status bar shows the account, the device and when the token expires.
- **Per-user isolation** — remote FreeForm works only with the content the client sends, the project registry only shows the caller's projects, every tool call lands in an access log and the board database is readable only by those allowed.

100% backwards-compatible: transport authentication starts in `off` and existing tokens keep working.

**v6.14.1 — "Forward Only"** — the extension never downgrades when it updates, tokens issued before expiry existed expire on 2026-12-28, `SECURITY.md` explains how to report a security problem, and the release now requires every version with security changes to say what it prevents.

**v6.14.2 — "Idle Watch"** — a token unused for 60 days is revoked by itself (the clock starts on 2026-09-29, so the first one falls on 2026-11-28), nobody holds more than five devices (the sixth does not get in until another is disconnected, and the panel shows which) and the extension keeps the computer connected before any start-up notice that might sit waiting.

---

## What's new in v6.13

**v6.13.0 — "Tenant Guard"** brings together two stories that meet at the same place: what the client is shown, and who may change it.

- **Membership is validated against the project being written** — not the session's. Closes a cross-tenant write in the native backend mutators. The guard lives in a single place, so mutator number fourteen inherits it without anyone remembering to add it.
- **Acceptance criteria as a deliverable** — the `internal` flag hides what the client shouldn't see, while it **still counts** towards progress: hiding does not discount.
- **The testability gate goes from 30.54% to 98.17%** — it used to approve vague statements ("must be fast") and reject test-verified ones.
- **Exposure check** — warns about criteria quoting credentials or internal paths. Warns, never blocks.

100% backwards-compatible. `internal` defaults to `false`: no existing criterion changes visibility.

---

## What's new in v6.12

**v6.12.0 — "Claude Design Native"** adds **Claude Design** as a second VEG visual provider, aligning the design platform with the execution platform (SpecBox is agentic for Claude):

- **Per-project visual provider** — `veg.providers` ∈ `["stitch"]`, `["claude_design"]`, or both. Claude Design designs with the **real compiled components** of the design-system (1:1 to code), not text mockups.
- **Preferred when a design-system is compiled** — without one, Stitch. Since US-168, Stitch has its own canvas and agent, and with both active a new feature uses the first one in `veg.providers` ([guide, in Spanish](doc/runbooks/stitch-canvas.md)). A project without the new config behaves **exactly like today** (Stitch-only).
- **No tokens** — uses the machine's claude.ai login via the `DesignSync` tool; consumption is billed to the **logged-in user's subscription**. No login → `pending`.
- **Topology-aware anchoring** — in multirepo the design-system lives once in the **orchestrator** (UI satellites consume it); in monorepo, in the repo. Gate detects `package.json` + `dist/`/Storybook.
- **5 `claude_design_*` MCP tools** + `/visual-setup` and `/plan` integration + an idempotent sync engine that delegates to `/design-sync`.

100% backwards-compatible. Stitch remains the default; there is no programmatic delete of Claude Design projects (US-29).

---

## What's new in v6.11

**v6.11.0 — "Self Update"** the VSCode extension now detects a newer engine version on start-up and offers to update — it used to only compare the installed version against the on-disk one, never the remote:

- **Remote version check on start-up** — `git fetch` + read `origin/main:ENGINE_VERSION.yaml`, numeric semver compare (`6.10.2 > 6.9.4`). No network / no git → skipped silently, activation never blocks.
- **Actionable X→Y dialog** — `Update now` / `View changes` / `Later` modal; "Later" postpones that version for the session, a newer one re-prompts.
- **Guaranteed upgrade** — `pull --ff-only` then **verifies** by re-reading the on-disk version: a pull that did not move the version is surfaced as an error, never a silent success.
- **Diverged path with backup** — a diverged managed clone (the engine developer's case) offers `reset --hard` with a `git branch` backup first and a modal confirmation; a user clone is never reset, only warned.

100% backwards-compatible. `extension.ts` untouched; the feature only *offers* the upgrade, never applies it without consent (US-14, PR #125).

**v6.11.1 — "Living Funnel"** closes the site↔engine funnel: the engine publishes its live state and capability inventory (13 agents, 120 tools, 25 skills) to the site on every `/release`, and the VSCode extension emits the activation event that closes the anonymous funnel — `page_view→cta_click→install_intent→activation` as one correlated, PII-free conversion (US-16/US-20/US-26).

## What's new in v6.10

**v6.10.0 — "UC Lifecycle Metrics"** two new capabilities: honest per-UC lead-time metrics computed in the database, and a dual-backend Native mirror:

- **Trigger-based lifecycle capture** — every `use_cases.state` transition (whatever the writer) is recorded transactionally in `uc_state_transitions`, with `started_at`/`completed_at` maintained on the row. The start that was never recorded and the best-effort completion that could be silently lost are now bulletproof.
- **KPIs in the DB, thin engine** — `v_lifecycle_kpis` (lead time p50/p90 over measurable UCs only, `coverage_pct` as the honesty KPI, imports excluded by construction yet visible), `v_active_time_estimate` (session-clustering active-time estimate), a read-only role for the panel and the `get_project_kpis` tool.
- **Historical backfill prepared, not executed** — `fn_backfill_lifecycle` (dry-run default) with exact rollback; activated per project after calibrating estimators against real trigger data.
- **Dual-backend Native mirror (US-11)** — an untouchable Trello/Plane/FreeForm primary can simultaneously report to a best-effort Native mirror that never degrades the primary (`enable_mirror`/`disable_mirror` with idempotent backfill).

100% backwards-compatible. Production migrations (`20260611000012..16`) apply via the Supabase ledger at deploy time.

**v6.10.1 — "Reentrant Reserve"** hotfix: reentrant `reserve_uc` inside a transaction uses `INSERT ... ON CONFLICT DO NOTHING` instead of catching `UniqueViolationError`, fixing the `current transaction is aborted` error on `start_uc` after the same developer's `reserve_uc` (UC-1208, PR #118).

**v6.10.2 — "Mirror Bootstrap"** hotfix: `enable_mirror` auto-inits `projects.json` and auto-seeds the project entry from the primary when the registry was never materialised on the cloud MCP host — fixes the `CONFIG_FAILED`/`failing_place=registry` when enabling the Native mirror on the potencial_digital_2026 client; the on-disk primary is never overwritten and the transactional rollback deletes a just-created `projects.json` (US-11/UC-1104, PR #123).

---

## What's new in v6.9

**v6.9.0 — "Self-Provisioning"** the VS Code extension provisions the engine itself, no manual clone:

- **Auto-clone of the public engine** — when the extension can't find the engine on disk, it clones `github.com/EmbedBuild/specbox-engine` into a managed folder (`~/.specbox/specbox-engine`) automatically (notifies, doesn't ask), before falling back to asking you for the folder.
- **Auto-pull of the managed clone** — the update flow keeps that clone current with `git pull --ff-only`. A clone of your own in any other path is **never** touched.
- **Onboarding without "clone first"** — the walkthrough and README no longer ask you to `git clone` as a prerequisite of the extension.

100% backwards-compatible. Auto-clone is the last resort: config/workspace/common paths win, and a failed clone degrades to the manual folder picker.

**v6.9.1 — "Atomic Switch"** changing a project's backend (incl. to/from Cloud/Native) becomes **one all-or-nothing operation**: the new `switch_project_backend` migrates data + seeds identity + switches the config + reports what was discarded in a single call with full rollback. It also closes the remote-MCP path bug: the source is read from the client (content-passing), never the server filesystem.

**v6.9.2 — "Batch Ingest"** uploading a real freeform project (133 KB / hundreds of items) to Cloud/Native now works end-to-end: the migration crosses in **verifiable chunks** (`start → append × N → commit`, SHA-256 per chunk) that the server reassembles and writes in **one atomic transaction** (full rollback on failure). Closes the v6.9.1 transport gap — the `items.json` no longer has to fit in a single tool parameter.

**v6.9.3 — "Tenant Provisioning"** uploading a project to Cloud/Native **from scratch** now works: the migration **auto-provisions** the tenant + your membership as `project_admin` server-side before the gate (breaks the egg-chicken "you're not a member of a project that doesn't exist yet"), and engine and panel agree on a single `project_id` format (canonical `owner/repo` + a derived slug for URLs). Closes the two v6.9.2 gaps.

**v6.9.4 — "Orphan Tenant Recovery"** closes the bug that still broke real from-scratch migration: `setup_board` created the project row **without a membership** (orphan tenant), which **disabled** v6.9.3's auto-provision → `FORBIDDEN` on an empty DB. Double defense: native `setup_board` now provisions tenant + membership atomically (never leaves 0 members), and the auto-provision **adopts** an orphan tenant (0 members) while still protecting tenants that have owners (AC-13). The E2E now starts from the **real dirty state** (orphan first), not a virgin DB. 100% backwards-compatible.

**v6.9.5 — "Tenant-Scoped Keys"** closes the last Cloud/Native migration blocker: the ingest collided on `user_stories_pkey` because the PK was the logical id (`US-01`) **without** per-project namespacing — two projects couldn't share a `US-01` in the same Postgres. The US/UC/AC PK moves to **composite `(project_id, id)`** (migration 0009, idempotent). On top, `/switch-backend` now understands the **FreeForm "exploded" dialect** (nested `index.json` + AC as `.md` checkboxes) via a pure normalizer to `items.json` + a **format pre-flight** and a **native prerequisite gate** that surface failures at step 0 instead of mid-migration. Stale tests realigned to the UC-660/UC-706 contracts. 100% backwards-compatible.

---

## What's new in v6.8

**v6.8.0 — "Connectivity UX"** makes SpecBox truly work with the MCP server running remotely: the server never touches a foreign filesystem and client state flows via content-passing:

- **FreeForm operative end-to-end** — the 7 mutation tools + a Node bridge (`readTrackingBundle`/`writeTrackingBundle`) read/write the client's `doc/tracking` via content-passing. Closes the #82 regression.
- **`/audit` operative over remote MCP** — the 8 ISO/IEC 25010 analyzers ported to Node client-side scan the client's FS, not the VPS.
- **Pedagogical extension updater** — detects stale config after an update, auto-migrates transport (with backup + revert) and explains what changed.
- **Canonical-decision-aware drift gate** — validates against `app_spec.md`, the root cause that let #82 through.

100% backwards-compatible. Closes a class of silent failure on remote MCP.

---

## What's new in v6.7

**v6.7.0 — "Zero-Friction Onboarding"** removes all the friction from installing the VSCode extension and makes it tell you clearly when something is missing:

- **Python-free onboarding** — the MCP server is consumed only through the free hosted endpoint (the Local mode that required Python is gone). Engram installs as a native binary via Homebrew, not pip. Health check, walkthrough and README no longer mention Python.
- **Prerequisites gate** — on startup, if a critical requirement is missing (Claude Code, Engram, Node, or the MCP servers) the extension warns — clearly and non-blocking — that SpecBox may not work correctly, with one-click fixes. Silent when everything is ready.
- **"SpecBox: Check Prerequisites" command** — re-evaluate the environment on demand from the Command Palette.

100% backwards-compatible. Decision: no air-gapped fallback (the remote MCP is free); the gate warns, it does not block.

---

## What's new in v6.0

**v6.0.2 — "Smoke Test Followups"** closes the 3 open issues surfaced by the v6.0.1 smoke test (#60, #61, #62) and removes the last runtime version literal that survived in the server since v5.29:

- **`submit_quality_audit` autogenerates `audit_id`** if the client does not pass one (clients that need idempotency can still pass their own).
- **`run_quality_audit` deprecation now `raise`s** → MCP envelope correctly sets `isError=true`. Clients that only inspect the envelope now detect the deprecation.
- **`validate_discovery_completeness`** accepts all 4 canonical drift resolutions (`feature_creep_rejected`, `app_market_updated`, `documented_exception`, `no_drift`) and exposes new `drift.kind` field for future strict-gate modes.
- **`server/server.py`** no longer hardcodes the version — reads it from `ENGINE_VERSION.yaml` at module load. Latent `submit_quality_audit.fn(...)` bug eliminated as a side effect. `fastmcp 3.1.0 → 3.3.1` pinned `>=3.3.1,<4.0.0`.

100% backwards-compatible. Suite `1243 passed / 71 skipped / 0 failed`.

---

**v6.0.1 — "MCP Path Contract"** architectural hotfix that migrates 17 cat-A tools in `server/tools/` to a **universal content-passing pattern**: no `@mcp.tool`-registered function resolves `Path(project_path).resolve()` against the host filesystem. The client reads files locally with `Read`, passes content as string, and writes whatever the tool returns. Fixes the critical remote-MCP bug where tools were returning data from the VPS filesystem, not the client's. Skills updated (`/discovery`, `/prd`, `/plan`, `/visual-setup`, `/app-sync`, `/audit`, `/acceptance-check`) + new client helper `.claude/hooks/lib/mcp-client-io.mjs`.

---

**v6.0.0 — "Discovery Foundations"** introduces a permanent **Product Discovery** module integrated into the canonical pipeline (`/discovery → /prd → /plan → /implement`) + the third canonical document `doc/app/app_market.md` (primary ICPs + non-ICPs + global JTBDs + NSM + positioning) + the **multi-doc architectural foundation** (`server/app_docs/registry.py`) that supports extending to N canonical docs in v6.x+. v5.x projects get `app_market.md` as a `template-pristine` template via `upgrade_project` without touching existing files.

---

## What's new in v5.34

**v5.34.0 — "Native Collaboration"** introduces the **Native Backend**: a fourth `SpecBackend` implementation (alongside Trello / Plane / FreeForm), backed by a managed Supabase Postgres instance, built for teams where multiple developers share a single source-of-truth board.

- **Multi-tenant Postgres/Supabase backend** — all 26 ABC methods over an asyncpg pool, with **optimistic concurrency** (`expected_version`) so two developers don't clobber each other's work.
- **Developer identity + authorization** — token→developer resolution, Frontier 1 authz (UNAUTHENTICATED / FORBIDDEN). Tools `whoami`, `claim_uc`, `release_uc`, `register_native_branch` (token issuance / revoke moves to the SpecBox Control Panel in v5.34.1).
- **UC claims + branch registry** — a developer claims a UC and registers its feature branch.
- **Credential security (Frontier 2)** — the DSN lives only in `SPECBOX_NATIVE_DSN`, never on disk or in `meta.json`.

Opt-in and additive: if you don't set `backend_type='native'`, everything behaves as before. 100% backwards-compatible — Trello / Plane / FreeForm untouched. Validated in production against real Supabase (50 green tests).

**v5.34.1** adds two big pieces along the same Native line, without touching the other 3 backends:

- **Guided N×N backend switching (`/switch-backend`)** — a project can migrate from any of the 4 backends to any other (12 pairs) without losing US/UC/AC, state, comments or evidence. Additive migration (origin stays intact), mandatory dry-run preview, transactional switch of the 3 sources of truth (registry, `app_spec.md`, `settings.local.json`) with rollback, and opt-in `regenerate_evidence` to refresh acceptance after a migration.
- **Native hardened against mutations from revoked identities** — each of the 9 NativeBackend mutators re-validates identity + membership against `mcp_tokens` with a hardcoded 30s TTL cache. Exposure window after a revoke ≤ 30s (previously: hours). `delete_acceptance_criterion` and `archive_item` leave a forensic trail in `audit_log`. Cleanly redesigned identity model (`developers` + `github_identities` N:1 + revocable `mcp_tokens`) ready for the panel — team CRUD leaves the MCP.

---

## What's new in v5.33

**v5.33.0 — "FreeForm Path Safety"** turns the v5.29 BLOCKER (FreeForm + remote MCP writing the tracking folder on the VPS) into a mechanically impossible bug. v5.29 fixed it at the `/app-init` and server-side levels; v5.33 adds two more layers covering clients that don't go through the skill:

- **Universal hook `freeform-path-guard.mjs`** — PreToolUse intercepts `set_auth_token` and `onboard_project`. If the path is relative (or `doc/tracking` is the implicit default), it auto-rewrites to the absolute repo path via `git rev-parse --show-toplevel` before the call reaches the MCP. Silent auto-rewrite via `hookSpecificOutput.updatedInput`. Audit trail at `.quality/logs/freeform-path-rewrites.jsonl`.
- **MCP tool `detect_local_root_path()`** — read-only handshake declaring the contract (requires_absolute_path, client_resolution_recipe). Serves `/app-init`, claude.ai mobile, and external integrations as executable documentation.
- **`/app-init` Paso 2.3 reinforced** — 3-step handshake: call the contract tool, resolve from PROJECT_ROOT explicitly, pass absolute to `set_auth_token`. The hook remains as safety net for clients that don't use the skill.

3 additive, independent layers. Removing any one does not unblock the bug while the others stand. 100% backwards-compatible — pre-v5.33 clients without the hook still hit the v5.29 server-side guard.

---

## What's new in v5.32

**v5.32.0 — "Implement Task Isolation"** closes the explicit out-of-scope from v5.30: the `/implement` SKILL.md already documented Task delegation, but the contract wasn't mechanically enforced. v5.32 adds the 5 missing guardrails — without redesigning the architecture — and wires them observably:

- **`execution_context.json`** persisted per-feature (branch / stack / paths). Each Task reads it from disk instead of receiving those values in the prompt → fixes the root cause of context exhaustion on large UCs.
- **`context-budget-guard.mjs`** PreToolUse(Task) — estimates tokens, warns @ 16k (default), strict as a settings flip.
- **`file-ownership-guard.mjs`** PreToolUse(Write/Edit) — validates the path against the active agent's ownership. Suspicious paths (`..`, `/abs`) always BLOCKED.
- **`phase_outputs.jsonl`** — every Task writes a structured delta at close. Spec-Code Sync no longer depends on live `git diff` from the orchestrator.
- **Local telemetry** in `.quality/task_isolation.json` with `{enabled, tasks_run_total, tasks_failed_*}` (consumable by ad-hoc scripts or specbox_cloud).

100% backwards-compatible. `warn` modes default during the migration.

**v5.32.1** turns the "bump README + CHANGELOG on every release" rule into a mechanical guardrail: the `/release` skill now bumps both files as mandatory steps and a new `version-consistency-check.mjs` validator aborts the release if any of the 5 version files drifts out of sync.

---

## What's new in v5.31

**v5.31.0 — "Stitch Autopilot"** aligns the Google Stitch integration with its official best practices and removes the recurring autopilot blockers when generating designs:

- **Canonical DESIGN.md** ([Google's official format](https://github.com/google-labs-code/design.md)) auto-generated from Brand Kit + VEG. Solves cross-screen visual drift at the root.
- **v2 pipeline with fallback chain** (`edit_baseline → variants_refine → regenerate`) — timeouts and transient errors no longer break autopilot.
- **4-layer prompt validator** (Context / Components / Style with hex codes / Platform) — first generations closer to the brand, less iteration.
- **Batched build_site** for plans with >5 screens + final unified-theme pass.
- **Quota tracking** (350 Standard + 200 Experimental) with warnings ≥80% and a blocking hook at 100% (Flash safety net opt-in).

**Default model stays `GEMINI_3_PRO`**. Quality-first. Flash is only an opt-in safety net.

**v5.31.1** activates the above inside `/plan` Paso 6 (which until v5.31.0 still used the legacy v1 tool directly). Transparent migration — no settings change required.

## Why v5.29.0?

**Problem**: as you take on more parallel projects, SpecBox interrupts you too much. Every decision, every confirmation — multiplied by open projects = unmanageable cognitive load.

**v5.29.0** introduces a system of **decisions with auditable autonomy**: the engine handles cosmetic and repetitive choices, while guaranteeing it never touches the critical ones (destructive actions, push to main, costs over budget).

**Measured result**: friction points per feature drop from ≥17 (v5.28 baseline) to ≤8 with the default `equilibrado` preset.

## Quick Start

> **Using the VS Code extension?** You don't need to clone anything by hand —
> when the extension can't find the engine, it clones the public engine for you
> automatically into a managed folder (`~/.specbox/specbox-engine`) and keeps it
> up to date. The steps below are for the manual CLI install of the engine.

```bash
# Manual CLI install of the engine
git clone <repo-url> ~/specbox-engine
cd ~/specbox-engine
./install.sh

cd /path/to/your-project
/app-init                 # creates doc/app/ + configures autopilot=equilibrado
/prd "your first feature" # inherits audience and stack from app_prd.md
/plan US-01
/implement
```

That's it. Skills auto-discover when relevant; hooks run automatically.

## How it works

**1. Canonical project documents**: `/app-init` creates `doc/app/app_prd.md` (product: vision, audience, scope, metrics, roadmap) and `doc/app/app_spec.md` (technical: stack, backend, brand, conventions, autopilot). Each has typed zones — `manual` (only you edit), `auto` (only the engine rewrites), `hybrid` (append-only, both contribute). From here, `/prd`, `/plan` and `/visual-setup` consult these documents and **stop re-asking** for project-level decisions.

**2. Autopilot**: 4 tiers (low / conservador / **equilibrado** / agresivo) decide per-decision whether to auto-confirm, ask, or block. Inviolable rules: no auto-confirm of destructive actions, push to main, or costs over budget. Every auto-decision is logged to `.quality/autopilot_decisions.jsonl`.

**3. Sync enforcement**: pre-commit hook detects drift between `app_*.md` and reality. `/app-sync` reconciles. Multi-source drift detector catches what the hook alone misses (new lockfiles, broken brand kit refs, lying roadmaps, undocumented canonical decisions). Warning-only by default; flip `block_on_drift=true` when validated.

## Skills

23 auto-discoverable skills. v5.29 highlights:

- `/app-init` — Creates/refreshes canonical docs.
- `/app-sync` — Verify, repair, review, or rebuild canonical docs.
- `/queue review` — Resolve deferred decisions in batch.

Plus existing pipeline skills: `/prd`, `/plan`, `/visual-setup`, `/implement`, `/feedback`, `/release`, `/audit`, `/compliance`, `/quality-gate`, plus billing (`/stripe-*`), exploration (`/explore`, `/adapt-ui`, `/quickstart`), and operations (`/manual-test`, `/check-designs`, `/optimize-agents`, `/remote`, `/acceptance-check`).

## Backends

`freeform` is the v5.29 default for personal projects. `trello` and `plane` remain first-class for projects with external client reporting. 5-level auto-discovery picks the right one without asking.

Migration: Trello ↔ Plane (existing), Trello/Plane → FreeForm (new in v5.29).

## Stacks

Flutter 3.38+ (Maestro recommended), React 19.x (Playwright), Go 1.23+ (testing + httptest), Python 3.12+ FastAPI (pytest-bdd), Google Apps Script V8, Laravel 12.x on PHP 8.4 (Feature tests with PHPUnit or Pest against PostgreSQL). Services: Supabase, Neon, Stripe, Firebase, n8n, Stitch MCP. Independent MCP packages in `packages/`.

## Migrating from v5.28

`detect_v529_migration_case` classifies your project into one of 10 known states. Sensitive cases (active feature, possible VPS data, manually-created app docs) are deferred for user review. 100% backwards-compatible: without `doc/app/` or `autopilot` config, behavior is identical to v5.28.

## Recent releases

- **v5.29.0** ← current — Cognitive Load Reduction.
- **v5.28.0** — Maestro Flutter E2E.
- **v5.27.0** — Stripe Standard + Switch Account.
- **v5.26.0** — Supabase Edge Secrets MCP.
- **v5.25.0** — Stripe Connect.

Full history in [CHANGELOG.md](CHANGELOG.md). Exhaustive technical reference in [CLAUDE.md](CLAUDE.md).

## Philosophy

> The LLM provides speed. SpecBox provides quality and traceability.

The engine doesn't take shortcuts for you — it **prevents them**. Every blocking hook exists because the alternative (LLM bypassing under pressure) is systematically worse than the friction.

## License

SpecBox is **fair source**: the code is public and using it is free, also in production and with clients,
under the [FSL-1.1-ALv2](LICENSE) (Functional Source License, version 1.1, with an Apache 2.0 future
license).

- **You can**: use the engine, the extension, the CLI and the FreeForm board in your projects and your
  clients' projects, in production, without signing anything; study, modify and redistribute it under the
  license; and provide professional services to people who use it.
- **You cannot**: offer a commercial product or service that competes with SpecBox (one that substitutes it
  or offers the same or substantially similar functionality).
- **Two years** after its release, each version becomes Apache 2.0.

The FSL-1.1-ALv2 applies from 6.30.0 on; earlier versions keep the license they were released with (BSL 1.1
for the engine, MIT for the CLI and the extension). Authorship and credits in [NOTICE](NOTICE). For
consulting, implementation, training or support, see [SERVICES.md](SERVICES.md).
