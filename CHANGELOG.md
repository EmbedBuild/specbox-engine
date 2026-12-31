# Changelog

All notable changes to SpecBox Engine (formerly SDD-JPS Engine) are documented here.

## [Unreleased]

## [6.65.0] - 2026-12-31 — "Pliego"

Un bloque entero de casos de uso se prepara en una sola página y se aprueba con un solo sí, con todo lo que hace falta para construirlo
pedido antes de empezar (US-178). El sí aprueba; construir el bloque sigue siendo cosa de `/implement`, caso a caso.

### Security

- El sí de un bloque solo vale desde un chat que abrió una persona: ni un subagente, ni una sesión lanzada por un programa o que se quedó
  suelta en segundo plano.
- Nada de lo que venga escrito en el bloque, en un criterio o en un caso límite puede esconder parte de la página a quien la aprueba.
- Al comprobar los accesos no se pide, no se enseña y no se guarda el valor de ninguna clave. Lo que trae `bloque.json` se enseña y no se
  lanza, y una dirección con una clave dentro se rechaza.

### Added

- **Un bloque entero de casos de uso, aprobado con un solo sí** (UC-17801, US-178). La skill `/bloque EP-03`, o `/bloque` con una
  lista de casos, prepara una sola página: qué se hace y qué no, qué cubre el sí y las cinco cosas que no cubre nunca (gastar
  dinero, publicar en producción, borrar datos reales, dar acceso a datos personales y escribir a terceros), lo que se ha decidido
  con la opción recomendada, el orden con sus dependencias, las pantallas y, plegados, todos los criterios y casos límite. Hace
  antes el PRD y los planes que falten, y sus preguntas van a la página.
  - `specbox bloque pagina <bloque>` la compone desde `doc/bloques/<bloque>/bloque.json`, el tablero y los planes. Si falta algo o no
    encaja, no la hace y dice todo de una vez. `estado` dice de cada caso si está hecho, listo, esperando a otro o sin aprobar, y
    por qué. `aprobado` pasa a «Aceptado» los casos límite propuestos en los planes y apunta quién dio el sí, con lo que pidió
    cambiar (`--menos`, `--cambio`).
  - `approve_criteria` admite `block`: con una sola llamada quedan aprobados los criterios de todos los casos y el bloque, o nada. Se
    aprueba lo que se leyó: si un criterio ha cambiado desde la página, responde `CRITERIA_CHANGED_SINCE_PAGE` con lo que ha
    cambiado. La tool nueva `get_block`, de solo lectura, dice qué sigue aprobado: si después cambia un criterio o se añade un caso,
    solo ese queda sin aprobar.
  - El sí de un bloque se da en un chat. `agent-identity` dice en esa llamada desde dónde se abrió la sesión, y una lanzada por un
    programa (también un `claude -p` lanzado desde un chat, que hereda su nombre) recibe `PERSON_REQUIRED`. Un proyecto necesita
    los hooks de esta versión (`/actualizar`) antes de aprobar su primer bloque.
  - Solo tableros native, con la migración 0048 (`block_approvals`). Aprobar los criterios de una historia sigue igual.
- **Los accesos de un bloque se piden antes de empezar** (UC-17802, US-178). `bloque.json` dice en `accesos` qué cuentas, claves,
  permisos y programas hacen falta para construir y probar cada caso. La página enseña cuáles están comprobados y cuáles pendientes,
  con el enlace o la orden para darlos. El sí se puede dar aunque falte alguno: solo esperan los casos que lo necesitan.
  - `specbox bloque accesos <bloque>` los comprueba otra vez y cambia solo esa parte de la página. Los que ningún programa puede
    comprobar se apuntan con `--hecho` y `--falta`. No enseña ni guarda el valor de ninguna clave, y las órdenes que lleva
    `bloque.json` solo se enseñan: no las lanza.
  - `specbox bloque siguiente <bloque>` dice qué caso puede empezar. Si un acceso que se veía bien deja de valer, los casos que lo
    necesitan y no han empezado quedan aparcados, y `estado` dice cuál es y desde cuándo.
  - Con `duracion_horas`, la página avisa si la sesión de Claude o de AWS caduca antes de que acabe el bloque.

## [6.64.1] - 2026-12-30 — "Linde"

`/implement` vuelve a funcionar en una carpeta que acaba en `_api`: el control de fases mira solo dentro del proyecto (UC-12931).
Y dos arreglos de seguridad en el MCP alojado.

### Security

Dos hallazgos de la revisión por riesgo de US-177:

- **El cupo de los hooks solo vale para lo que llaman los hooks** (UC-17702). Bastaba con usar su nombre de cliente para tener
  40.000 llamadas al día en cualquier tool del MCP alojado, en vez de 5.000. Ahora las demás cuentan en el cupo de la persona.
- **La línea con la que una sesión dice lo que necesita se descarta con más tipos de credencial** (UC-17703): las claves de
  Anthropic, OpenAI, OpenRouter, GitHub, GitLab, AWS, Google, Slack, Stripe, Resend y Supabase, una URL con contraseña, una clave
  privada, una clave o un PIN con su valor y 32 letras y cifras al azar. Antes hacía falta la palabra «contraseña» o uno de siete
  prefijos. Vale también para las decisiones que se publican y los motivos que se escriben, y `/prd` avisa si un criterio la lleva.
- Un texto enorme sin espacios ya no para el servidor mientras se buscan en él credenciales y rutas: 200.000 letras tardaban 16 s.

### Fixed

- **En un proyecto cuya carpeta acaba en `_api` ya se puede escribir con la base de datos por hacer** (UC-12931, incidencia 463).
  `pipeline-phase-guard` clasificaba cada fichero por su ruta absoluta, y en el satélite de una API todo contaba como código:
  el README, el estado de la UC y hasta el fichero donde se apunta que esa fase ha terminado, así que tampoco se podía seguir.
  Ahora mira la ruta dentro del proyecto y nombres de carpeta enteros, y deja fuera `.quality/`. Debajo de una carpeta `schema`
  o `prisma` pasaba lo contrario, el código no esperaba a nada, y también queda arreglado.

## [6.64.0] - 2026-12-29 — "Timbre"

Las sesiones solo se paran cuando hace falta la persona, y siguen solas cuando contesta (US-177). El tablero sabe qué sesión
espera, por qué y desde cuándo; con la regla en «block», una sesión con trabajo a medias no se para sin decirlo; y lo que la
persona responde en el panel la reanuda, sin escribir en el chat.

### Added

- **El tablero guarda por qué espera una sesión** (UC-17703), con la migración 0047. `report_session_heartbeat` admite
  `waiting_reason`, de una lista cerrada, y `waiting_detail`, una línea de 200 caracteres con lo que necesita de la persona.
  - Una espera con motivo dura hasta que la sesión continúa, se cierra o pasan 7 días. Antes se perdía a los 15 minutos.
  - `get_live_session` da el motivo, su texto («Espera que aceptes UC-4701») y la frase, que solo ven los miembros del proyecto.
    Una frase que menciona una credencial no se guarda; la espera, sí.
  - Al pasar un minuto queda un solo aviso en `notification_events`, con el motivo, la UC y quién lleva la sesión. También por
    un permiso sin contestar y por una parada sin motivo.
  - Con los hooks anteriores, o con la base sin la migración, el latido funciona como hasta ahora.
- **Los hooks dicen por qué se para una sesión** (UC-17703), con `stop-reason-guard`.
  - Lee al final del mensaje la línea «Te espero: <motivo> · UC-XXXX · <lo que necesito>». Los seis motivos están en
    `doc/guides/hooks.md`.
  - Registra también la pregunta con opciones, el permiso sin contestar y la parada sin motivo de la sesión que lleva la UC
    en curso.
  - Si el tablero no responde, la señal se repite sola hasta cuatro minutos. Una espera que ya acabó no vuelve.
- **La regla de parada** (UC-17701), con la medida nueva `stop_reason`, que aplica el mismo hook. En «block», una sesión con una
  UC a medias que lanzó la persona no termina el turno sin decir uno de los seis motivos: sigue, y al cerrar la UC pasa a la
  siguiente de la historia o de la épica. Solo en autopilot «equilibrado» o «agresivo».
  - El tablero apunta cada aviso y cada bloqueo con la UC y la clave del motivo (`reason` en los `details` de
    `record_enforcement_event`), nunca la frase.
- **`find_next_uc(us="US-NN")`** da la siguiente UC pendiente de una historia, en el orden de su número (UC-17701). Se combina con
  `epic`, `satellite` y `uc_scope`. Si no queda ninguna responde `null`, y si la historia no existe, `US_NOT_FOUND`.
- **La respuesta del panel llega a la sesión que espera** (UC-17702), con un hook nuevo, `stop-wait`. Una sesión parada con un
  motivo mira el tablero en segundo plano, sin llamadas al modelo, y sigue sola en menos de un minuto cuando la persona acepta
  su UC, la devuelve con un comentario, aprueba sus criterios o cambia una decisión que había aplazado.
  - Deja de mirar si la persona escribe, si el chat se cierra o a las 24 horas. Con `claude -p` no espera.
  - Una devolución o una decisión cambiada mientras la sesión trabaja le llega al terminar el turno, una sola vez.
  - Una sesión que arranca dice qué UC está aceptada o devuelta y sin cerrar, cinco como mucho.
- **`list_panel_answers`** da lo que la persona respondió en el panel y aún no está cerrado (UC-17702): qué UC, quién, cuándo y,
  si la devolvió, su comentario. Solo lee, y solo responde a los miembros del proyecto.
  - Sin `uc_ids`, las UC aceptadas o devueltas en los últimos 14 días, cinco como mucho. `satellite` deja solo las suyas.
  - Con `uc_ids` (de 1 a 50), todo lo de esas UC: también sus criterios aprobados y las decisiones que la persona cambió.
- **`take_resolved_decisions` admite `uc_ids` y `session_id`** (UC-17702). Con `uc_ids`, la sesión que lleva una UC recoge solo
  las decisiones en las que la persona eligió otra opción. Con `session_id`, una sesión que arranca recoge todas menos las de
  una UC sin cerrar que lleva otra sesión viva.
  - Los hooks anteriores la llaman sin ninguno de los dos y las recogen todas al arrancar, como hasta ahora.

### Changed

- **Con `stop_reason` en «block», la cola de decisiones cuenta como encendida** (UC-17701), aunque el proyecto no tenga
  `queue_enabled`. Una decisión que se preguntaría se aplaza con su opción recomendada. Lo irreversible se sigue preguntando.
- **`/implement` dice cuándo se para una sesión** (UC-17701): los seis motivos, con cuándo vale cada uno en
  `rules/GLOBAL_RULES.md`, y la línea con la que se dicen. Con una historia pide su siguiente UC con `find_next_uc(us=…)` y no
  salta a las de otra; con una sola UC, acaba al cerrarla.
- La inactividad del terminal ya no cuenta como espera (UC-17701): que nadie escriba no es un motivo para estar parada.
- **Las llamadas de los hooks tienen su propio cupo en el MCP alojado** (UC-17702): 3.000 por hora y 40.000 al día, que se
  cambian con `SPECBOX_HOOK_RATE_LIMITS`. Compartían las 5.000 al día de la persona, y los latidos de muchas sesiones podían
  dejar sin tablero a las que trabajaban. El cupo de las sesiones no cambia.
- **El latido se guarda por sesión**, en `.quality/heartbeat/<sesión>.json` y siempre en la carpeta con la que se abrió
  (UC-17703). Con un fichero por proyecto, dos sesiones a la vez se borraban la espera una a otra. El latido ya no viaja en
  los argumentos del proceso que lo envía.
- `.quality/active_uc.json` apunta qué sesión lleva la UC (`session_id`): la que hizo `start_uc` o la última que la cambió
  (UC-17703).

### Security

- La frase con la que una sesión dice lo que necesita solo la ven los miembros del proyecto, y una que menciona una credencial no
  se guarda.
- Lo que la persona escribe al devolver una UC llega a la sesión citado y marcado como dato, nunca como una instrucción.
- `list_panel_answers` solo responde a los miembros del proyecto, y no dice si existe lo que no es suyo.

### Para los proyectos que ya existían

- `stop_reason` («motivo para pararse con trabajo a medias») es una medida nueva y empieza en «warn» en todos los tableros: apunta
  cada parada sin motivo y no detiene a nadie. Quien administra el proyecto la pasa a «block» con
  `set_enforcement_mode(measure="stop_reason", mode="block")`.
- En FreeForm, Trello y Plane no se guarda la espera y la regla no actúa.

## [6.63.0] - 2026-12-26 — "Lacre"

El resultado de las pruebas de una UC lo firma una máquina (US-174). Un equipo autorizado repite el CI en una copia limpia del
commit, firma qué criterios pasan y lo manda al servidor. Hasta ahora lo contaba la misma sesión que había programado la UC.

### Added

- **Las claves de los equipos** (UC-17401). Cada equipo tiene su clave Ed25519: la privada se queda en él y el servidor
  guarda la pública, con el nombre del equipo, quién la pidió y cuándo. Empieza pendiente y la autoriza en el panel quien
  administra el proyecto. Ninguna tool autoriza ni revoca una clave.
- **Tools `register_verifier` y `submit_receipt`** y migración 0046 (`verifiers`, `uc_receipts` y la vista
  `v_ac_machine_receipt`), solo en tableros native (UC-17401).
  - Un recibo se guarda si lo firma una clave autorizada en ese proyecto y nombra el mismo tablero, la misma UC y el mismo
    repositorio que la llamada. Con la clave pendiente, revocada o desconocida se rechaza, con el motivo y el enlace al
    panel.
  - Solo llegan nombres, huellas y resultados. Un recibo con un campo de más se rechaza: no viajan ni código ni la salida
    de las pruebas.
- **`specbox recibo UC-XXX`** (UC-17403) repite el CI local entero en una copia nueva del commit, sin los cambios sin confirmar ni
  la configuración del equipo, y borra la copia al acabar. Lee los informes Cucumber y JUnit de las pruebas, firma el resultado
  de cada criterio y lo envía. Si el servidor no responde, `specbox recibo enviar` lo manda después.
  - Un proyecto que necesita otro repositorio al lado lo declara en `specbox.receipt.neighbors` de `.claude/settings.json`, y sus
    informes en `specbox.receipt.reports`. Se leen de la rama principal: una rama no cambia su propio recibo.
- **Los hooks, `specbox drift` y `get_uc` entienden `specbox recibo UC-XXX`** (UC-17403): `ci-local-pr-guard` deja abrir la
  PR con un recibo en verde del commit actual firmado por este equipo, `ci-rounds-guard` lo cuenta como un CI completo, un
  subagente no puede lanzarlo y `get_uc` da en cada criterio `text_hash`, la huella del texto que se firma (solo native).
- **La fusión solo cuenta lo que va firmado** (UC-17404), con la medida nueva `machine_receipt`. Un recibo en verde marca los
  criterios que pasan, con su prueba y su commit; uno en rojo no marca ninguno.
  - `get_uc` dice de cada criterio si va firmado o lo declara el agente (`proof`), y el recuento de la UC
    (`machine_receipt`). `submit_receipt` responde con los que ha marcado (`marked`) y si el examen cambió (`exam`).
  - Se rechaza un recibo si un criterio cambió o se retiró después de leerlo (`RECEIPT_CRITERIA_CHANGED`), o si la UC solo
    se selló en otros repositorios.
  - En «block», `complete_uc` responde `AC_WITHOUT_MACHINE_RECEIPT` con los criterios automáticos sin firmar. `merge-guard`
    detiene la fusión por ellos, si el último recibo del repositorio falta o está en rojo, o si después cambió algo que no
    es documentación ni evidencias. Un criterio que no comprueba una máquina espera a que una persona acepte la UC,
    también en «agresivo».
  - `/implement` y `/fix` lanzan `specbox recibo` en lugar del CI local y de marcar a mano, si hay un equipo autorizado. El
    resumen dice cuántos criterios van firmados y, sin equipo, cómo dar de alta uno.

### Security

- **Lo que firma un equipo solo lo deshace otro recibo** (UC-17404). `check_exam`, que no va firmado, ya no puede dejar «sin
  cambios» un fichero del examen que el último recibo de ese repositorio da por cambiado.
- **La PR de otro repositorio también cuenta** (UC-17303 y UC-17404). `merge-guard` pide el sello y el recibo a la PR de una
  rama que nombra la UC activa, aunque allí no haya ninguno. Una PR que solo lleva documentación sigue sin pedir nada.
- **`specbox recibo` compara siempre con la rama principal** (UC-17404). `--base` queda para un repositorio que no tiene `main`
  ni `master` en `origin`: con una rama intermedia, un examen cambiado parecía venir de ella.
- **Una clave revocada deja de firmar en ese momento** (UC-17402), también si su recibo ya estaba llegando.

### Fixed

- `encargo-fase.mjs` no escribía nada si se lanzaba desde `~/.claude/skills`, que es un enlace a las skills del engine.

### Para los proyectos que ya existían

- `machine_receipt` («criterios firmados por una máquina») es una medida nueva y empieza en «warn» en todos los tableros. Quien
  administra el proyecto la pasa a «block» con `set_enforcement_mode(measure="machine_receipt", mode="block")`. Antes hace
  falta un equipo autorizado: `specbox recibo alta` y el permiso en el panel.
- En «block», sin respuesta del servidor no se fusiona. En FreeForm, Trello y Plane no hay recibos y nunca detiene nada.

### Migration

- La migración 0046 va antes que el servidor nuevo. Sin ella no se pueden leer los criterios de una UC en un tablero
  native (`get_uc` usa su función `ac_text_hash`), y las dos tools responden `RECEIPTS_NOT_READY` y no guardan nada.

## [6.62.0] - 2026-12-24 — "Precinto"

`/implement` escribe el contrato y las pruebas de cada criterio antes que el código, y el servidor guarda su sello
(US-173). Hasta ahora la misma sesión programaba primero y probaba después, y un criterio podía salir en verde porque se
había ajustado la prueba.

### Added

- **Paso 3.6 de `/implement`: el contrato y las pruebas, antes del primer código** (UC-17301). Van en su propio commit y
  tienen que fallar antes de programar. El Paso 7.5 queda para ejecutarlas y recoger la evidencia.
- **El sello del examen** (UC-17302). `node .claude/hooks/lib/examen.mjs sellar --uc UC-XXXX` calcula la huella de cada
  fichero con el que se comprueba la UC: sus pruebas, los pasos compartidos, el contrato, el CI local, la configuración
  de las pruebas y las guardas. El servidor la guarda y `get_uc` la enseña. `/implement` y `/fix` sellan tras confirmar
  las pruebas y antes del código.
  - Solo salen del equipo rutas, huellas de git e identificadores, nunca el contenido de un fichero.
  - El sello sale «tardío» si ya había código en la rama, «repetido» si se volvió a sellar (con su motivo; el anterior se
    conserva) y «caducado» si los criterios cambiaron después, con los que cambiaron.
  - Un proyecto añade ficheros a su examen con `exam.globs` en `.claude/settings.json`. Se lee de la rama base, para que
    una rama no cambie su propio examen.
- **Tool `seal_exam`** y migración 0044 (`uc_exam_seals`): la llama la orden de arriba, solo en tableros native (UC-17302).
- **Si el examen cambia, la UC espera a una persona** (UC-17303), con la medida nueva `sealed_exam`. Al dejar la UC en
  revisión, `node .claude/hooks/lib/examen.mjs comprobar --uc UC-XXXX` compara el examen de la entrega con el sellado, y
  `merge-guard` lo repite sobre el commit de la PR antes de fusionar.
  - Con el examen intacto no dice nada. Si un fichero cambió, se borró o se añadió, o el sello es «tardío», «repetido»,
    «caducado» o «ausente», en «warn» avisa y en «block» no fusiona hasta que una persona acepta la UC habiendo visto esos
    cambios, también en autopilot «agresivo».
  - Un commit que solo cambia código no obliga a aceptar otra vez, y lo que llega de la rama principal no cuenta como
    cambio de la UC. Con un sello repetido se compara con el primero: volver a sellar no esconde lo que cambió.
  - La guarda ve la fusión aunque vaya dentro de `$(…)`, de comillas invertidas, de `bash -c` o de `eval`, o con la ruta
    de `gh`. Comprueba una PR por orden: con varias fusiones en la misma, pide lanzarlas una a una.
- **Tool `check_exam`** y migración 0045 (`uc_exam_checks` y la columna `exam_seen` de `uc_acceptances`, que escribe el
  panel). `get_uc` enseña lo último comprobado de cada repositorio en `exam_checks` (UC-17303).

### Changed

- **`contract-first-guard` mira también los criterios antes de escribir código** (UC-17301), con la medida
  `contract_first` de siempre: avisa en «warn» y detiene la escritura en «block».
  - Cada criterio de prueba automática necesita una prueba de la UC que cite su postcondición (`AC-01.post1`). La prueba
    lleva el id de la UC en su nombre o en su carpeta. Un criterio que no dice cómo se comprueba cuenta como automático.
  - Los que se comprueban a mano, leyendo o midiendo no paran nada: salen como «sin prueba automática».
  - La configuración de las pruebas y del CI (`playwright.config.ts`, `conftest.py`, `scripts/ci-local/`…) deja de contar
    como código.

### Fixed

- **El triaje previo de `/implement` ya no pregunta por una sección «Pendiente de decidir» que dice «Ninguno»**
  (UC-12928). Contaba siempre el encabezado como una decisión. Con algo pendiente, o vacía, la sección sigue contando.
- **`prd-sync-guard` no mide la PR del orquestador como si fuera la de la UC** (UC-12928). Al fusionar los documentos con
  una UC del satélite activa avisaba, y en «block» habría detenido la fusión. La PR del satélite se mide igual que antes.
- **`e2e-gate` deja confirmar el contrato y las pruebas de una UC antes del código** (UC-12929). En un proyecto sin
  resultados de aceptación tomaba el contrato por evidencia de una ejecución y detenía el primer commit de `/implement`.
  Una captura o un informe sin sus resultados siguen detenidos.
- **Las guardas de Bash leen bien una orden con `<<<` o con comillas y heredocs dentro de `$(…)`** (US-173). Tomaban
  `<<< "texto"` por un heredoc y se saltaban las órdenes de las líneas siguientes. Un paréntesis suelto en un mensaje
  cortaba el `$(…)` antes de tiempo.

### Security

- Con `sealed_exam` en «block», un cambio en las pruebas, el CI o las guardas de una UC no llega a la rama principal con
  `gh pr merge` sin que una persona lo haya visto.
- El servidor guarda huellas y rutas, nunca el contenido de un fichero, y las tablas nuevas están cerradas a los roles
  públicos.
- Límite: la huella la calcula el equipo de quien programa. El sello descubre un cambio, no a quien falsee la orden.

### Compatibility

- Ningún tablero cambia de modo. Con `contract_first` en «warn», el valor de partida, solo aparece un aviso por sesión.
- Una UC empezada con los hooks anteriores sigue como hasta ahora. Los arreglos con `/fix`, también.
- `sealed_exam` empieza en «warn» en todos los tableros. Una UC sin sello, como las empezadas con los hooks anteriores,
  sale con un aviso al fusionar y sigue. En FreeForm, Trello y Plane no hay sello: el aviso lo dice y nunca detiene nada.
- Con `sealed_exam` en «block», la fusión se detiene también cuando no se puede comprobar el examen (sin red, sin
  credencial o sin la PR). Es la única medida que lo hace: sin saber si cambió, no se da por bueno. Sin respuesta del
  tablero vale el último modo guardado en el equipo; uno que nunca lo ha leído usa «warn».

### Para los proyectos que ya existían

- El hook y la orden de sellar llegan con `npx specbox@latest hooks update`. Con `contract_first` en «block», escribir código se detiene hasta
  que cada criterio automático tiene su prueba.
- `sealed_exam` («cambios del examen sellado, vistos por una persona») es una medida nueva. Un tablero que ya existía
  empieza en «warn» y no se bloquea solo. Quien administra el proyecto la pasa a «block» con
  `set_enforcement_mode(measure="sealed_exam", mode="block")`. Conviene hacerlo cuando el acta de la UC, en el panel,
  ya enseñe los cambios: es donde se dan por vistos.

## [6.61.2] - 2026-12-24 — "Tamiz"

La guarda de migraciones separa mejor lo que cambia producción de lo que no, y `/stitch-loop` funciona con una cuenta
que ya tiene acceso a Loop, la parte de Google Stitch que mira el código.

### Fixed

- **`migration-guard` mira cada sentencia de un `-c`, y no solo una lista de objetos** (UC-12926, #533). Para un DROP,
  CREATE, ALTER, GRANT o REVOKE detrás de un SELECT, sea cual sea el objeto.
  - Entiende las opciones cortas de `psql` pegadas o juntas (`-hHOST`, `-Atc`, `-Xf`), el host en mayúsculas y una
    tubería que sigue en la línea siguiente.
  - Compara el host entero: otro que solo empieza igual que un destino declarado, o un subdominio suyo, ya no se para.
  - El texto que solo escriben `echo` o `printf` ya no se para. Si otra orden lo ejecuta después (`echo … | bash`), sí.
- **`/stitch-loop` crea el primer loop del repo** (US-169, #532). Con una cuenta con acceso, Stitch rechazaba la lectura
  de los loops y la orden terminaba en error.
- **Cada mejora de Loop lleva en el tablero el enlace a su página de Stitch**, y no el de la página general (US-169, #532).

### Security

- En un proyecto que declara su entorno local, un cambio de estructura o de permisos contra producción se para también
  cuando va detrás de otra sentencia o con las opciones de `psql` escritas de otra forma.

### Compatibility

- El hook llega a cada proyecto al actualizar sus hooks: `npx specbox@latest hooks update`, o el aviso de la extensión.
- Solo cambia algo en los proyectos con `.claude/entorno-local.json`. En ellos, una orden que antes pasaba puede pararse
  ahora, por ejemplo `psql -Atc "DROP TABLE …"` contra un destino declarado.
- Sigue sin mirarse el SQL que va en el cuerpo de un heredoc.

### Tests

- `tests/hooks/migration-guard.test.mjs`: 55 pruebas nuevas. Las 77 que había pasan sin cambios.
- `tests/stitch-loop/loop.test.mjs`: la herramienta de Stitch simulada rechaza los campos que rechaza la de verdad.

## [6.61.1] - 2026-12-16 — "Vitrina"

La página de la extensión en el Marketplace, que es también la que enseña VSCode, salía con las imágenes rotas y tres
insignias que decían «retired badge». Al empaquetar, `vsce` convierte las rutas relativas del README en enlaces a la
raíz del repositorio, y la extensión vive en `vscode-extension/`. Esta versión la arregla y trae otros cuatro arreglos
del repositorio hechos desde la 6.61.0.

### Fixed

- **La página de la extensión enseña su banner, su icono y su captura, y sus enlaces abren** (UC-12924, #527).
  - La clave `vsce` de `vscode-extension/package.json` da la base de las imágenes y de los enlaces.
  - Los dos enlaces escritos en HTML, que `vsce` no convierte, llevan su dirección completa.
- **Fuera las tres insignias del Marketplace** (versión, instalaciones y valoración), que shields.io retiró (UC-12925,
  #528). La cabecera del Marketplace ya enseña esos datos. Se van del README en inglés y del README en español.
- **El repositorio deja de llevar configuración y carpetas de un ordenador** (UC-12922, UC-12923, #525, #526). Entre
  ellas, un `.mcp.json` que definía un segundo SpecBox-MCP y chocaba con el de la persona al abrir Claude Code en el
  clon.
- **El CI local pasa con base de datos las 20 pruebas que se saltaba** (UC-12920, #523).

### Security

- La extensión se publica con la `vsce` fijada en `package-lock.json`, y no con la última que haya ese día: la
  herramienta que recibe el permiso de publicar es siempre la que se ha probado (UC-12921, #524).
- Las herramientas de desarrollo de la extensión y de la CLI pasan a versiones corregidas. Ninguna de las dos instala
  dependencias en el ordenador de quien las usa.

### Compatibility

- Nada cambia en lo que hacen el engine, la extensión, la CLI ni el MCP. No hay nada que poner al día en los proyectos.
- La página se ve bien a partir de esta versión: el Marketplace enseña el README que va dentro de cada paquete.

### Tests

- `vscode-extension/tests/marketplace-readme.test.mjs`: pasa el README por el mismo conversor que usa `vsce` y exige
  que cada imagen y cada enlace a este repositorio exista en él. Antes del arreglo daba 7 rotos.
- `vscode-extension/tests/readme-badges.test.mjs`: ningún README lleva insignias retiradas.
- `tests/scripts/publicar-extension.test.mjs`, `tests/scripts/repo-sin-datos-de-una-maquina.test.mjs` y
  `tests/test_native_db_marca.py`: los otros arreglos.

## [6.61.0] - 2026-12-16 — "Caballete"

SpecBox diseña con Google Stitch de principio a fin: un proyecto nuevo nace con su sistema de diseño en Stitch y sus
pantallas las dibuja el agente de Stitch, con el cupo de la cuenta de Google. Un proyecto que ya diseña en el lienzo de
Claude Design se lleva a Stitch feature a feature, sin perder nada y pudiendo volver (US-168). Loop, la parte de Stitch
que mira el código, se conecta al tablero, a la espera de que Google abra el acceso a cada cuenta (US-169). Además,
un proyecto se puede apuntar a un MCP local, y un hook no deja que una migración sin ensayar llegue a producción (EP-25).

### Added

- **Un proyecto Canvas de Stitch con el sistema del proyecto** (UC-16801, #513). `/visual-setup` lo crea, guarda su
  `DESIGN.md` y comprueba que vuelve idéntico. Usa la herramienta oficial de Google, `@google/stitch` 0.14.1 o posterior.
  Si falta la herramienta o la sesión, no crea nada y da la orden exacta.
- **Las pantallas, con el agente de Stitch** (UC-16802, #514).
  - `/plan` le encarga cada pantalla con su brief y su dirección, y deja el HTML en el disco a 1440 y a 390.
  - Un encargo que se corta no se repite: se espera y se recoge.
  - `/design-review verify` mide los colores y las fuentes que no son del sistema y las cifras sin fuente.
- **Corregir una pantalla y atender sus comentarios** (UC-16803, #515). Las demás pantallas no cambian: si el agente
  toca una, se restaura. `/design-review comments` lee los comentarios del lienzo de Stitch, los contesta y los resuelve.
- **Migrar de Claude Design a Stitch** con `stitch-migrar.mjs`, feature a feature.
  - `--comprobar` dice qué pasaría con cada pantalla, lámina y estado sin tocar nada (UC-16804, #516).
  - La migración sube las láminas y sus estados con sus fuentes e imágenes. La feature cambia de proveedor solo cuando
    ha subido todo (UC-16805, #517).
  - `--volver` la deja otra vez en Claude Design, sin borrar nada en Stitch (UC-16806, #518).
- **Guía de Stitch**, `doc/runbooks/stitch-canvas.md`: proyecto nuevo, migración y qué hacer cuando algo falla. Con los
  dos proveedores activos, una feature nueva usa el primero de `veg.providers` (UC-16807, #519).
- **Skill `/stitch-loop`**, que conecta un repo a Loop y trae sus mejoras al tablero.
  - `conectar` deja el repo en su espacio de Stitch y crea el primer loop, siempre solo para proponer. Sin acceso a
    Loop, lo dice y no cambia nada (UC-16901, #520).
  - `traer` crea una UC en pendiente por mejora, con su satélite, sin repetirlas. `descartar` la quita de Stitch y
    del tablero (UC-16902, #521).
- **Hook `migration-guard`**: en un proyecto que declara su entorno local en `.claude/entorno-local.json`, a producción
  solo llega una migración ensayada, por la orden que declara el proyecto. Sin esa declaración no hace nada (UC-16503,
  #509, #510; UC-16506, #511).
- **Un proyecto, contra un MCP local.** La CLI lo apunta solo en ese proyecto (UC-16401, #504), y la extensión, con el
  ajuste `specbox.mcpUrl`; la barra de estado dice «SpecBox local» (UC-16402, #505).
- **`get_us` dice de qué mejora de Loop sale cada UC** (`stitch_insight`), solo en las que vienen de una (UC-16902, #521).
- **Base de datos**: la migración `0042` lleva al repo lo que solo estaba en producción (UC-16102, #502), y producción
  lleva el registro de las migraciones aplicadas (UC-16504, #508).

### Changed

- El CI local prueba con la misma imagen de Postgres que producción, `supabase/postgres:17.6.1.136` (UC-16205, #503).
- `/visual-setup` explica qué es cada proveedor visual hoy y qué cupo gasta (UC-16807, #519).

### Fixed

- El cliente de Stitch fija la versión 1 de su MCP (`/mcp/v1`). Google prepara el paso de `/mcp` a la 2, con
  herramientas de otros nombres, y ese día habrían dejado de funcionar las tools `stitch_*` (UC-12919, #512).
- El rol por defecto de un miembro de proyecto es `developer`, el que admite la base. `member` se rechaza con los roles
  válidos en el mensaje (UC-16505, #506).

### Security

- Una migración solo llega a producción ensayada y por la orden del proyecto: `migration-guard` mira también dentro de
  `$(…)`, de las variables y de las tuberías, y solo da por local una base cuyo host lo es.
- Un repositorio no puede apuntar Claude Code a otro servidor: `specbox.mcpUrl` solo admite producción o este ordenador,
  y se ignora en el modo restringido.
- Lo que propone Loop es texto de fuera: entra citado en la UC, sin caracteres invisibles y marcado como dato.
  `descartar` solo alcanza los espacios conectados al proyecto.

### Decisions

- SpecBox usa la herramienta oficial de Google y no su MCP v2 para los proyectos Canvas. Los proyectos antiguos de
  Stitch siguen por la API de antes hasta que se migran.
- Del HTML migrado solo cambia una cosa: cada `@import` local pasa a `<link>`, porque el lienzo de Stitch no carga los
  relativos.
- Un espacio de Loop por repo, porque una mejora no dice de qué repo es.

### Compatibility

- Nada cambia para un proyecto que no use Stitch, ni para uno antiguo de Stitch hasta que se migra. La plantilla sigue
  con `providers: ["stitch"]`.
- Stitch pide Node 20 o posterior, la herramienta `@google/stitch` y una sesión (`stitch login`).
- Loop es experimental y depende de que Google dé acceso a la cuenta. Sus respuestas no se han visto aún con datos
  reales, así que la primera conexión puede pedir ajustes.
- `migration-guard` llega a cada proyecto con `specbox actualizar` y no actúa hasta que el proyecto lo declara.

### Tests

- Todo en verde en el CI local: 2.839 pruebas de Python, 761 con Postgres, 39 de migraciones, 1.151 de hooks, skills y
  guías, 310 de la CLI y 283 de la extensión.
- Stitch: `tests/design-review/stitch.test.mjs` (97) y `stitch-migrar.test.mjs` (45), con una herramienta simulada.
  Además, con una cuenta real: una pantalla nueva, dos correcciones, un comentario y una feature migrada de 8 láminas
  y 14 estados, con sus 22 páginas idénticas a las originales.
- Loop: `tests/stitch-loop/loop.test.mjs` (36), con la herramienta simulada. Con una cuenta real solo se ha probado la
  respuesta sin acceso.
- `migration-guard`: `tests/hooks/migration-guard.test.mjs` (77).

## [6.60.0] - 2026-12-12 — "Albarán"

Hasta ahora cada pieza de SpecBox se ponía al día por su lado. La extensión movía la copia gestionada a la etiqueta
nueva, pero no enlazaba las skills nuevas. La CLI de npm no la actualizaba nadie, y los hooks de cada proyecto se
actualizaban a mano, repo a repo. Al terminar, nada decía de qué versión se venía ni qué había cambiado. Con
`specbox actualizar`, la skill `/actualizar` o el aviso de VSCode, la máquina y los proyectos quedan en la última
versión, y un informe dice de cuál a cuál y cada operación, sin pisar nada retocado (US-160, EP-03).

### Added

- **`specbox actualizar --comprobar`** (`update --check`) dice qué cambiaría sin tocar nada (UC-16001, #494).
  - La última versión es la menor entre la de npm y la última etiqueta `vX.Y.Z`, sin prereleases. Sin red, dice «no
    se pudo saber la última versión» y sale con 1.
  - Una CLI anterior se relanza una vez con `npx -y specbox@<última>`, con los argumentos como lista.
  - Foto del antes: la copia gestionada, la extensión, la CLI de npm y los hooks del proyecto, cada una con su
    versión, y las skills y los hooks que se añadirían, cambiarían o se dejarían.
- **La máquina queda en la última versión** (UC-16002, #495).
  - La copia gestionada pasa a la etiqueta y se relee su versión. No se mueve si es más nueva, si tiene cambios
    locales (que nombra) o si la ruta es un enlace a otro clon.
  - Las skills se ajustan contra lo que hay en la copia: se enlazan las nuevas y las que nunca se enlazaron, y se
    quitan los enlaces a las retiradas. Una carpeta propia, un enlace ajeno o una copia retocada de Windows se dejan.
  - La CLI de npm y la extensión se instalan en la última. Si no se puede, por ejemplo npm sin permisos, el informe da
    la orden exacta.
  - `~/.specbox/actualizar.lock` impide dos actualizaciones a la vez. Caduca a los 10 minutos, o en cuanto su proceso
    ya no existe.
- **El proyecto queda en la última versión** (UC-16003, #496).
  - Hooks, registros de `.claude/settings.json`, agentes y sensores de la e2e, con `updateHooks` y `updateE2e`, y
    solo si hay algo pendiente: una segunda pasada no cambia ningún fichero.
  - Un hook retocado se queda y su versión nueva va al `.new`.
  - Lo que SpecBox ya no publica se nombra y se deja.
  - Un `settings.json` que no es JSON deja el proyecto sin tocar.
  - No hace commits ni ramas.
- **El informe** (UC-16004, #497):
  - En el terminal, en 15 líneas como mucho:
    - de qué versión a cuál, pieza a pieza;
    - las skills, los hooks y los ficheros cambiados;
    - los títulos del changelog;
    - lo que queda a la persona: `/reload-skills` o una sesión nueva, recargar VSCode y la PR de cada proyecto.
  - Con `--json`, el mismo objeto, con su esquema en `lib/actualizar-informe.schema.json`.
  - Guardado en `~/.specbox/actualizaciones/<UTC>_<de>_<a>.{json,md}`.
- **Varios proyectos de una vez** (UC-16005, #498).
  - `--satelites`: el orquestador y sus satélites.
  - `--todos`: las carpetas de `~/.claude.json` con el registro de hooks de SpecBox.
  - `--rama`: los cambios de cada proyecto van a `chore/specbox-<versión>` con un commit que solo lleva lo que escribió
    SpecBox. Nunca hace push ni stash.
  - La máquina se actualiza una vez. Se salta, con su motivo, un proyecto con cambios sin commit en esos ficheros, en
    otra rama con `--rama`, o el repo del propio engine.
- **La skill `/actualizar`** lo hace desde el chat de Claude Code (UC-16006, #499). Comprueba, pregunta solo por los
  hooks retocados o retirados, lanza la orden y enseña su salida tal como sale.
- **La extensión avisa y actualiza** (UC-16007, #500).
  - Al abrir, un aviso por carpeta de confianza cuyo proyecto va por detrás de la última: «Este proyecto tiene
    SpecBox X y la última es Y», con «Actualizar» y «Más tarde» (que vale para esa versión durante la sesión).
  - El comando «SpecBox: Actualizar a la última versión» y el botón lanzan la misma actualización que la orden y abren
    el informe `.md`.
  - Sin red, sin confianza o con el proyecto al día, no avisa.

### Fixed

- El aviso de siempre de la extensión, tras mover la copia gestionada, enlaza las skills nuevas y quita las retiradas,
  con el mismo cerrojo que la CLI. Antes solo se enlazaban al instalar el engine (UC-16007, #500).

### Security

- `specbox actualizar` no eleva privilegios: si `npm i -g` no tiene permisos, no lanza `sudo` ni cambia carpetas del
  sistema, y el informe da la orden para que la lance la persona.
- Solo mueve la copia gestionada, y solo a una etiqueta publicada: una ruta que es un enlace a otro clon, o una copia
  con cambios locales, se queda como está.
- Con `--rama`, los cambios quedan en una rama local: la orden nunca hace push ni stash.

### Decisions

- La lógica vive en la CLI. La extensión la llama con su CLI empaquetada (`_actualizar` y `_skills_enlazar`) y la
  skill con `npx`: un solo código para los tres caminos.
- Sin mod nuevo: el informe es texto, `--json` y un `.md` que abre VSCode.
- Los ficheros que SpecBox ya no publica se avisan y se dejan; nunca se borran.

### Compatibility

- Nada cambia para quien no lance la orden. Los hooks del proyecto siguen igual hasta que se actualizan.
- La 6.60.0 no cambia hooks, agentes ni plantillas. Un proyecto con los hooks de la 6.59.x sale «al día»: VSCode no
  le avisa y `--rama` no le crea rama. El aviso sale en los proyectos con hooks anteriores.
- La primera vez, una CLI anterior no conoce `actualizar`: se lanza como `npx -y specbox@latest actualizar`.
- Llega por npm (`specbox@6.60.0`) y en la extensión del Marketplace.

### Tests

- CLI: 6 ficheros de prueba nuevos para `actualizar` (`actualizar-comprobar`, `-maquina`, `-proyecto`, `-informe`,
  `-proyectos` e `-interno`), con git real en carpetas desechables, sin red y con su arnés en `test/helpers/`. Pasan
  las 292 de la CLI.
- Extensión: `tests/actualizar.test.mjs` (20 pruebas) sobre lo compilado; pasan las 268.
- El workflow de Windows (`extension-windows.yml`) lanza también las pruebas de `actualizar`: en verde en Node 20, 22 y
  24 en cada UC.

## [6.59.2] - 2026-12-12 — "Rótulo"

Desde la 6.59.1, `specbox hooks update` cambia la condición de un registro de hook que dejó una versión anterior de
SpecBox, pero la salida de texto de la CLI no lo decía: con los ficheros al día, `hooks status` respondía que todos los
hooks estaban al día y `hooks update` decía «0 escritos», aunque cambiaba la condición y dejaba la copia
`.claude/settings.json.bak`. La extensión sí lo enseñaba (UC-12918, #492).

### Fixed

- **La CLI dice cuántas condiciones de hooks cambia.**
  - `specbox hooks status`: «.claude/settings.json: N condiciones de hooks de una versión anterior pasan a la actual
    (las tuyas siguen)».
  - `specbox hooks update`: «.claude/settings.json: N condiciones de hooks puestas al día; las tuyas siguen (copia en
    …)».
  - En español y en inglés, con los mismos textos que la extensión.
  - Fichero: `packages/specbox-cli/lib/messages.mjs`.
- La entrada de la 6.59.1 dice qué condiciones con expresión regular cambian: solo las que tienen una única candidata
  en la plantilla actual (#491).

### Compatibility

- Solo cambia lo que imprime la CLI; lo que hace `hooks update` es lo mismo que en la 6.59.1. Llega por npm
  (`specbox@6.59.2`). La extensión no cambia.

### Tests

- `packages/specbox-cli/test/hooks.test.mjs`: una prueba nueva lanza `hooks status` y `hooks update` en español y en
  inglés sobre un proyecto con la condición de la 6.58.0. Falla antes del arreglo (la CLI dice «3 hooks al día») y pasa
  después. Pasan las 18 del fichero y las 218 de la CLI.

## [6.59.1] - 2026-12-12 — "Condición"

En la 6.59.0, `uc-lifecycle-guard` pasó a avisar al abrir la PR, y su registro en la plantilla cambió de
`Bash(*git push*)` a `Bash(*gh pr create*)`. `specbox hooks update`, y la extensión, que usa el mismo código,
renovaban el fichero del hook pero dejaban el registro del proyecto con la condición antigua. Con ella el aviso de UC
sin pasar a revisión no salía nunca, y `hooks status` decía que no había nada que cambiar. Se vio al llevar la 6.59.0
a los satélites, que se arreglaron a mano (UC-12917, #489).

### Fixed

- **`specbox hooks update` pone al día la condición de un registro de SpecBox.**
  - El paquete trae `settings-history.json`: la condición (`if`) de cada registro de la plantilla en cada etiqueta
    desde la 6.20.0 y en la actual, por evento, hook y matcher.
  - Una condición que está en esa historia pasa a la de la plantilla.
  - Una que el proyecto retocó se queda, como el `Write(**/src/**)` de `spec-guard`.
  - Si para ese evento, hook y matcher hay más de una candidata libre, no se toca.
  - El estado de los hooks la lista en `settings_realign` y la cuenta como diferencia, y la extensión dice cuántas
    condiciones cambia. La salida de texto de `specbox hooks status` y `hooks update` todavía no la enseña.
  - Ficheros: `packages/specbox-cli/lib/hooks.mjs`, `packages/specbox-cli/scripts/pack-hooks.mjs`.
- Una condición con expresión regular de las plantillas de la 6.23 y anteriores, que Claude Code no reconocía y no
  saltaba nunca, también cambia si la plantilla actual solo tiene una que le pueda corresponder: es el caso de
  `Bash(.*git push.*)` en `uc-lifecycle-guard`. Las de `spec-guard` (`Write(src/.*)` y `Write(lib/.*)`, y las de
  `Edit`) no cambian, porque cada matcher tiene dos: se cambian a mano por `Write(src/**)` y `Write(lib/**)`.

### Compatibility

- Un proyecto con los registros de la plantilla actual no cambia. Uno con condiciones de una versión anterior recibe
  las actuales que no dejan duda en el siguiente `specbox hooks update`, con copia en `.claude/settings.json.bak`. Las
  condiciones retocadas a mano no se tocan.
- El registro cambiado vale en las sesiones que se abran después, porque Claude Code lee `settings.json` al arrancar.
- La CLI nueva llega por npm (`specbox@6.59.1`) y la extensión, por el Marketplace.

### Tests

- `packages/specbox-cli/test/hooks.test.mjs`: una prueba nueva con un engine de dos versiones, la 6.58.0 con
  `Bash(*git push*)` y la actual con `Bash(*gh pr create*)`, y un proyecto con un `if` retocado. Falla antes del
  arreglo (el `if` sigue en `git push`) y pasa después; una segunda pasada no cambia nada. Pasan las 17 del fichero y
  las 248 de la extensión.
- CI local del engine en verde (11 bloques).

## [6.59.0] - 2026-12-12 — "Holgura"

US-158 «SpecBox cabe en su contexto» (EP-23). Desde S46 las llamadas por UC pasaron de 104 a 373, y de los
~100.000 tokens fijos de cada sesión SpecBox ponía 15.000-20.000. /implement tenía 2.794 líneas, de las que tras una
compactación solo vuelven las primeras 5.000 tokens, y siete skills llegaban sin descripción. Esta versión mide
primero (UC-15801), recorta lo que se carga (UC-15802 a UC-15804), reescribe las instrucciones y los hooks con las
decisiones de Jesús sobre dos auditorías (UC-15805 y UC-15806) y deja que el MCP alojado sirva las referencias
(UC-15808).

### Added

- **`specbox ritmo` mide los bloqueos de los hooks y las compactaciones**: por semana y por proyecto, cuántas llamadas
  detuvo cada hook (por su nombre), cuántas compactaciones hubo, los bytes que añaden los hooks y la parte de
  herramientas que leen o buscan código (UC-15801, #481).
- **`scripts/encargo-fase.mjs`**: el encargo de cada fase de /implement lleva sus ficheros con las funciones y líneas
  que toca (UC-15802, #483). **`scripts/listado-skills.mjs`** dice qué skills llegan al modelo con su descripción
  (UC-15803, #484).
- **`lib/aviso-una-vez.mjs`**: un aviso de hook sale la primera vez de la sesión; la marca va a
  `.quality/avisos/<sesión>/`, fuera de git (UC-15806, #486).
- **`read_skill` trae las referencias**: entra en las subcarpetas de la skill, devuelve `reference_files`, marca el
  corte de cada vista previa con su tamaño y `file="…"`, y con el parámetro opcional `file` devuelve ese fichero
  entero. La ruta pasa por `_safe_paths.file_within`, segmento a segmento (UC-15808, #487).

### Changed

- **CLAUDE.md del engine en 95 líneas** (antes 3.392, 290 KB): el resto pasa a `doc/guides/engine/` (inventario,
  topología y versiones) y a cinco reglas de `.claude/rules/` con `paths:`. Leer el clon desde el orquestador añade
  1.849 tokens (antes 37.559) (UC-15804, #482).
- **Skills en núcleo y `reference/`**: /implement pasa de 2.794 líneas a un núcleo de 100. feedback, optimize-agents,
  plan, prd, release, stripe-connect, stripe-standard y visual-setup pasan a núcleos de 53 a 95 líneas. Una prueba de
  tamaño recorre todas las skills: menos de 500 líneas y con descripción (UC-15802 y UC-15803, #483 y #484).
- **Instrucciones para los modelos de hoy**: un solo encargo de fase, sin mayúsculas de presión, las descripciones más
  largas a unos 300 caracteres, y se dice una vez quién implementa cada fase (UC-15805, #485).
- **Hooks** (UC-15806, #486):
  - `pipeline-phase-guard` deja escribir las pruebas antes que el código.
  - Un traspaso de más de 24 h entra en una línea.
  - `checkpoint-freshness-guard` solo salta tras un `git commit` y busca también en el orquestador.
  - «CASOS LÍMITE», «CONTRACT FIRST», el checkpoint, APP-DOCS-SYNC y «Agente sin mapa» avisan una vez por sesión.
  - `impact-radius-guard` ya no deja nota del código interno.
  - En un satélite, el aviso sin UC dice «en esta carpeta».
  - El mapa de propiedad viaja con `specbox hooks update`.
  - El registro de lecturas es uno por sesión, en el orquestador si es un satélite.
  - `uc-lifecycle-guard` avisa al abrir la PR (`gh pr create`), no en cada `git push`.
- **/implement, Paso 5.0**: con un subagente que se corta por su tope, la sesión principal le pide su resumen con
  `SendMessage` y su id, sin herramientas, y sigue con un agente nuevo que recibe ese resumen.

### Security

- `read_skill(file=…)` no sale de la carpeta de la skill. Una ruta absoluta, `..`, una barra invertida, NUL o un
  enlace que apunta fuera reciben la misma respuesta que un fichero que no existe (`_safe_paths.file_within`, segmento
  a segmento por `child_within`). Las vistas previas dejan fuera lo que, resuelto, cae fuera de la skill.
- Un aviso que sale una vez por sesión no calla ningún bloqueo: con la medida en «block», el hook detiene cada vez. Sin
  sesión, o sin poder escribir su marca, el aviso sale siempre.
- La puerta de leer antes de escribir sigue igual: el registro por sesión se suma al antiguo y no lo sustituye.

### Decisions

- Jesús decidió cada hallazgo de las dos auditorías (`doc/auditorias/2026-12-instrucciones.md` y
  `doc/auditorias/2026-12-hooks.md`). Ningún control se quita: las puertas de `pipeline-phase-guard` y
  `quality-first-guard` detienen lo mismo. I-11, K-10 y K-13 se miden antes de cambiar nada.

### Compatibility

- Con «block», las medidas detienen igual que antes; lo que cambia es cuántas veces sale un aviso. Sin `session_id`
  en la entrada del hook, el aviso sale siempre, como antes.
- El registro de lecturas antiguo (`.quality/read_tracker.jsonl`) sigue contando.
- `read_skill` sin `file` responde como antes, y además trae `reference_files`, las subcarpetas y la marca de corte.
- Los proyectos reciben los hooks, el mapa de propiedad y las skills con `specbox hooks update`.

### Tests

- Pruebas nuevas, todas en verde:
  - `tests/hooks/aviso-una-vez.test.mjs`
  - `tests/hooks/pipeline-phase-guard.test.mjs`
  - `tests/test_read_skill.py`
  - `tests/skills/tamano-skills.test.mjs`
  - `tests/docs/claude-md-tamano.test.mjs`
- Las de cada hook tocado y las de `file_within` en `tests/test_safe_paths.py`.
- El CI local del engine pasa en verde en cada PR (11 bloques).

## [6.58.2] - 2026-12-12 — "Recuento"

`specbox ritmo` juntaba en un solo conjunto las UC de todos los proyectos por su identificador: una UC-101 de dos
tableros contaba una vez y las llamadas por UC salían infladas. Lo encontró el análisis de eficiencia del 11-12, que
contó 75 UC en una semana donde había 84 (UC-12916, #479).

### Fixed

- **`specbox ritmo` cuenta cada UC por su tablero**: la clave de una UC entregada es su tablero (el `board_id` de la
  llamada a `complete_uc` o `move_uc`) y su identificador; si la llamada no trae tablero, hace de tablero la carpeta
  del proyecto. Dos UC-101 de tableros distintos cuentan dos, y una UC que se mueve a revisión desde la carpeta del
  orquestador y se cierra desde la del satélite cuenta una en la semana y una en cada carpeta con `--by-project`
  (`packages/specbox-cli/lib/ritmo-worker.mjs`).

### Compatibility

- Una semana sin identificadores repetidos entre tableros da las mismas cifras que antes; una con repetidos da más UC
  y menos llamadas por UC. La salida (`--json` incluido) no cambia de forma. La CLI nueva llega por npm
  (`specbox@6.58.2`).

### Tests

- `packages/specbox-cli/test/ritmo.test.mjs`: una prueba nueva con dos tableros que cierran la misma UC-101 y una UC
  que pasa por dos carpetas (falla antes del arreglo con 2 UC en la semana y pasa después con 3); pruebas de la CLI,
  0 fallos.
- CI local del engine en verde (11 bloques).

## [6.58.1] - 2026-12-11 — "Desglose"

La primera tanda medida con la 6.58.0 (A-plica, Tanda B de US-07) se cortó dos veces en la fase 6 por el tope de
vida de los subagentes, con 277.611 y 194.934 tokens de contexto, cuando el real era 139.616 y 98.469. Los dos
subagentes habían consultado al advisor (UC-15706, #477).

### Fixed

- **El tope de vida mide el contexto de la última inferencia del subagente**: una respuesta que llama al advisor
  suma en su `usage` dos inferencias del propio subagente (antes y después del advisor), con el desglose en
  `usage.iterations` (`type: "message"` las del subagente, `"advisor_message"` la del advisor). `contextoDe`
  (`.claude/hooks/lib/subagent-budget.mjs`) toma la última iteración `message`; sin desglose, o sin ninguna
  `message`, el total de siempre.

### Security

- **El tope de vida sigue sin leer la conversación** — del `usage` de cada respuesta toma solo cifras (ahora
  también las de `usage.iterations`), y al tablero llegan las mismas cifras y el escalón, nunca texto. Los
  «tokens» de esta versión son los de contexto del modelo, no credenciales.

### Compatibility

- Una respuesta sin advisor da el mismo contexto que antes. El hook nuevo llega a cada proyecto con
  `specbox hooks update` (o la extensión) y vale en la sesión abierta sin reiniciarla: los hooks leen sus
  ficheros en cada llamada.

### Tests

- `tests/hooks/subagent-budget.test.mjs`: una prueba nueva con las cifras reales (falla antes del arreglo con
  277.611 y pasa después con 139.616); subagent-budget 16/16, subagent-guard 27/27, hook-channels 62/62.
- CI local del engine en verde (11 bloques).

## [6.58.0] - 2026-12-11 — "Reparto"

Un subagente lanzaba la mutación, el CI local o las e2e, y lo que las reglas decían en texto no lo paraba
nadie. Desde esta versión los subagentes implementan y prueban lo que tocan, y el CI local de la sesión
principal prueba el resto (US-157). Lo imponen hooks, con cinco medidas nuevas: cuatro empiezan en «block», también en
los tableros que ya existían, y la del código de la sesión principal solo avisa.

### Added

- **Un tope de vida para cada subagente** (UC-15703, medida `subagent_budget`, hooks `subagent-guard` y
  `subagent-start`): a las 80 llamadas, 30 minutos o 120.000 tokens de contexto, un aviso para cerrar; a las 120,
  45 minutos o 180.000, se le pide que responda ya con su resumen; 10 llamadas después se le corta, y la sesión
  principal sigue. Los umbrales se cambian en `specbox.subagentes.tope`.
- **Órdenes que un subagente no lanza** (UC-15702, medida `subagent_commands`): el CI local, la mutación, las e2e,
  instalar un mutador y las esperas en bucle se le deniegan con el motivo y qué hacer. Al arrancar, cada subagente
  recibe la regla «probar es del CI local». `specbox.subagentes.ordenes` cambia la lista.
- **El agente de fase y el control del lanzamiento** (UC-15701, medida `subagent_launch`): /implement lanza cada
  fase con `specbox-fase` (lee, edita y prueba solo lo que toca, sin el CLAUDE.md del proyecto, 150 turnos como
  mucho) y la revisión por riesgo de la historia con `specbox-riesgo` (solo lee, 80 turnos). Con una UC activa,
  `subagent-launch-guard` no deja lanzar un subagente sin tipo, genérico (`general-purpose`, `claude`) o `fork`, ni
  un encargo que pida las pruebas del CI local, la mutación, las e2e o la aceptación. `specbox hooks update`
  instala los dos agentes en `.claude/agents/` y avisa si falta alguno.
- **Los CI locales completos de una UC se cuentan** (UC-15704, medida `ci_rounds`, hook `ci-rounds-guard`): antes de
  cada CI local con una UC activa se apunta el resultado del anterior de ese repositorio. Tras tres completos en rojo
  sin uno en verde entre medias, el cuarto no arranca: enseña los tres y cómo pedir el permiso de una persona
  (`skip_enforcement(measure="ci_rounds", …)` desde la sesión principal; el de un subagente lo rechaza el tablero).
  Un CI parcial, en marcha o interrumpido no cuenta; uno cortado por su límite de tiempo es rojo. Al cerrar la UC
  la cuenta se borra.
- **Aviso cuando la sesión principal escribe código durante /implement** (UC-15704, medida `orchestrator_code`, en
  `file-ownership-guard`): una nota que pide el agente de fase; la escritura se hace. El código se reconoce por su
  extensión en cualquier carpeta (también `app/` de Laravel y `server/`), sin pruebas, documentación ni
  configuración.

### Changed

- **La plantilla de fase de /implement** pide solo el lint, la compilación y las pruebas de lo que toca, en vez de
  «tests pass (BLOQUEANTE)», y dice que el CI local, la mutación, las e2e y la aceptación son de la sesión
  principal. Las reglas globales lo escriben como regla («Quién prueba qué»), con el hook que impone cada parte, y
  la guía de hooks explica cómo sabe un hook que corre en un subagente.
- **Los diseños con Stitch del Paso 3 de /implement los hace la sesión principal**: necesitan el MCP, que el
  agente de fase no tiene.
- `record_enforcement_event` admite `warned` y unos `details` de claves cerradas (tipo de subagente, escalón,
  llamadas, minutos, contexto y clase de orden), nunca texto libre.

### Compatibility

- Las cuatro medidas que bloquean (`subagent_budget`, `subagent_commands`, `subagent_launch` y `ci_rounds`)
  empiezan en «block» también en los tableros que ya existían (decisión de Jesús del
  2026-12-11, escrita en el PRD). Se bajan con `set_enforcement_mode` a «warn» (nota) u «off».
- Un proyecto sin el agente de fase instalado no se queda parado: con una UC activa, el subagente genérico se lanza
  con un aviso para instalarlo (`specbox hooks update`).
- Sin una UC activa, el control del lanzamiento no dice nada.

### Security

- Un subagente ya no puede borrar ni reescribir su propia cuenta de llamadas para alargar su vida, ni dar el permiso
  que deja arrancar un CI tras tres en rojo: ese permiso solo lo da una persona desde la sesión principal, y el
  tablero rechaza el de un subagente.
- Los eventos de estas medidas llevan solo claves cerradas (tipo de subagente, escalón, cifras y clase de orden),
  nunca el texto de una orden ni de un encargo.

### Decisions

- Jesús aceptó el 2026-12-11 la recomendación entera del informe de A-plica: cinco controles, los cuatro primeros y
  `ci_rounds` en «block» desde el principio, también en los tableros existentes, y `orchestrator_code` en «warn».
- Medido (UC-15701 AC-01, `doc/research/agente-de-fase/`): en un proyecto con los hooks, la primera llamada de
  `specbox-fase` lleva 6.900 tokens y la de `general-purpose`, 70.002.
- La revisión por riesgo se lanza con un agente propio, `specbox-riesgo`, porque con la UC activa el control del
  lanzamiento habría parado al genérico.

### Para los proyectos que ya existían

- `subagent_budget`, `subagent_commands`, `subagent_launch` y `ci_rounds` empiezan en «block» también en los
  tableros que ya existían: no hace falta pasarlas a «block». Quien administra el proyecto las baja con
  `set_enforcement_mode(measure="<clave>", mode="warn")` (nota) u `"off"`.
- `orchestrator_code` empieza en «warn» y nunca bloquea: `set_enforcement_mode(measure="orchestrator_code",
  mode="block")` la deja igual que «warn».
- Los hooks y los dos agentes llegan con `specbox hooks update` (o la extensión). Hasta entonces, un proyecto sin el
  agente de fase lanza el subagente genérico con un aviso para instalarlo.

### Tests

- Pruebas nuevas, todas verdes en el CI local: `subagent-budget` y `subagent-guard` (tope y órdenes),
  `subagent-commands`, `agente-fase`, `subagent-launch-guard`, `encargo-pruebas`, `ci-rounds-guard`, y casos nuevos
  en `file-ownership-guard`, `uc-state-marker`, `hook-channels`, `settings-template`, `settings-if-syntax`,
  `enforcement-policy` (paridad JS/Python), `tests/test_enforcement.py` y `tests/test_enforcement_native.py`, y en
  `packages/specbox-cli/test/hooks.test.mjs` y `vscode-extension/tests/project-hooks.test.mjs`.
- Prueba real (`doc/research/tope-de-vida-subagentes/`): con umbrales de 3, 5 y 7 llamadas, el subagente recibe el
  aviso, después el «responde ya con tu resumen» y, si insiste, el corte; la sesión principal sigue.

## [6.57.1] - 2026-12-10 — "Mediana"

`specbox ritmo` daba las llamadas por UC del total de la máquina: una media, en la que un proyecto con mil
llamadas por UC arrastra a los demás. El criterio que cierra EP-23 (UC-15002 AC-03) pide la mediana de los
proyectos actualizados junto a la de la semana anterior, y la orden no la calculaba. Esta versión la calcula
(UC-15002, #469).

### Added

- **La mediana de llamadas por UC de los proyectos**: `specbox ritmo` cuenta también por proyecto (la carpeta
  de sus registros), y cada semana lleva `projects_with_ucs` y `median_calls_per_uc`. La tabla gana la columna
  «mediana/UC» junto a «llamadas/UC», así que la de la semana anterior queda en la fila de encima. Los
  proyectos que no entregaron ninguna UC esa semana no cuentan.
- **`--por-proyecto`** (`--by-project`): cada proyecto por semana, con el nombre de su carpeta de trabajo (la
  última carpeta de la primera respuesta de su sesión principal); `--json` lo da en `projects`.

### Changed

- **`--proyecto` acepta una lista**, con comas o repitiendo la opción: entra el proyecto cuya carpeta contenga
  alguno de los nombres, y la mediana sale solo de esos.

### Decisions

- Jesús eligió el 2026-12-10 que la orden diera la mediana en vez de reescribir el criterio.
- La mediana es entre proyectos, no entre UC: la orden no sabe qué llamadas son de cada UC, solo cuántas hace
  cada proyecto en la semana y cuántas UC entrega.

### Compatibility

- La tabla gana una columna y `--json` dos campos por semana; lo demás sale igual. `--proyecto` con un solo
  nombre filtra como antes.

### Tests

- 4 pruebas nuevas en `packages/specbox-cli/test/ritmo.test.mjs` (mediana con número par e impar de
  proyectos, proyectos sin UC, semana sin UC, lista de proyectos, desglose, y lo mismo con hilos que sin
  ellos) y un caso nuevo en `test/cli.test.mjs`. CI local entero en verde.

## [6.57.0] - 2026-12-10 — "Constancia"

La mutación de PHP con Infection tardaba mucho y daba resultados distintos con el mismo código. En un proyecto
Laravel, cada mutante lanzaba los ficheros de prueba enteros que tenían alguna prueba de su línea, y un mutante que
llegaba al tiempo máximo contaba como muerto aunque ninguna prueba lo detectara, algo que cerca del límite dependía de
la carga de la máquina. Esta versión lanza solo las pruebas de cada línea (UC-15601, #465), repasa los que llegan al
tiempo máximo antes de darlos por muertos (UC-15602, #466) y guarda cada pasada para compararla con la anterior
(UC-15603, #467).

### Added

- **El repaso de los que llegan al tiempo máximo**: un mutante de una línea cambiada que llega al tiempo máximo se
  vuelve a lanzar solo, por su id (`--id`), con la misma orden y una copia de la configuración con el `timeout`
  triplicado (`SPECBOX_INFECTION_TIEMPO_REPASO` fija los segundos). Muere si una prueba falla, sobrevive si pasan y,
  si vuelve a llegar, sale aparte como «muere por tiempo» y cuenta como muerto. Sin informe del repaso, la mutación
  queda «sin comprobar».
- **Las pasadas guardadas** (`packages/specbox-cli/lib/mutar-pasadas.mjs`): cada pasada que lanza Infection, también
  la que acaba «sin comprobar», se guarda con gzip en `.quality/mutacion/pasadas/<fecha y hora UTC>-<commit
  corto>-<pid>/`. Lleva el informe de SpecBox, los de Infection tal cual llegaron y cada mutante con la huella de su
  fichero. Se conservan las 5 más recientes (`SPECBOX_MUTAR_PASADAS`), y la poda nunca borra la recién guardada.
- **La comparación con la pasada anterior**: el resumen lista cada mutante que cambia de resultado en los ficheros con
  el mismo código, también el que deja de salir con la misma base. Si nada cambia, dice «Mismo resultado que la
  pasada anterior» con cuántos compara.

### Changed

- **Cada mutante de PHP lanza solo las pruebas que pasan por su línea** (`--only-covering-test-cases`), no los
  ficheros de prueba enteros que tienen alguna. `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` (o `true`) vuelve a los
  ficheros enteros, y el resumen y el informe dicen el modo. En el proyecto de prueba del engine, con 1 hilo y 7
  mutantes, tarda 3,7 s frente a 17,8 s.
- **Contrato de mutación 3**: `specbox _capacidades` responde `{"ok":true,"mutar":3}` y el bloque de mutación del CI
  local pide 3 o más. Una CLI 6.56 contaba como muerto un mutante que llegaba al tiempo máximo y podía dar verde donde
  esta saca un vivo.

### Decisions

- Los que llegan al tiempo máximo se repasan con más tiempo, no se cuentan como vivos (`--with-timeouts`): un bucle
  sin fin de verdad saldría vivo y pediría una prueba que no se puede escribir.
- La copia de la configuración del repaso va junto a la original, con nombre único, sin `logs` y borrada al acabar,
  porque Infection lee sus rutas desde su carpeta. Las que deja un proceso que ya no existe se borran al empezar.
- Las pasadas se comparan por id y solo en ficheros con el mismo código, porque Infection calcula el id con la ruta,
  el mutador y la posición. Una pasada en la máquina y otra en un contenedor no se pueden comparar, y el resumen lo
  dice.
- Las pasadas se guardan con gzip, que se abre con `zcat`. Un informe sintético de 41,6 MB queda en 1,7 MB, y el real
  del proyecto que lo motivó, de 42 MB, en 2,2 MB. Límite: gzip solo ve 32 KB hacia atrás, así que con ficheros mutados
  de más de 32 KB comprime mucho menos (44,4 MB de ficheros de 30 a 60 KB quedan en 11,2 MB).

### Compatibility

- Sin opciones nuevas obligatorias. El bloque de mutación nuevo pide la CLI 6.57.0 (`npm i -g specbox`): con una
  anterior queda en aviso, nunca en verde.
- Infection 0.35 salta, sin id en el informe, el mutante cuyas clases de prueba tardan todas más que el `timeout` y el
  que llega a un límite que sus pruebas ya pasaban: el repaso no los ve y siguen dejando la mutación «sin comprobar».
  Para esos, hay que subir el `timeout` de la configuración.

### Tests

- 32 pruebas nuevas, todas verdes:
  - `packages/specbox-cli/test/mutar.test.mjs` (21): el modo de pruebas, el repaso y las pasadas con un PHP falso.
  - `packages/specbox-cli/test/mutar-pasadas.test.mjs` (7): las carpetas, la poda, una pasada rota, la comparación y
    el tamaño (AC-06).
  - `packages/specbox-cli/test/mutar-php.test.mjs` (4): con Infection 0.35 de verdad en Docker, 4,8 veces más rápido
    y un mutante cerca del tiempo máximo que sale igual en 3 pasadas.
- CI local del engine en verde (11 bloques).

## [6.56.3] - 2026-12-07 — "Herencia"

El nivel de autopilot es del proyecto del tablero, que en un ecosistema multirepo es el orquestador. Los hooks
lo leían solo del repositorio donde corrían, así que desde un satélite sin nivel propio trabajaban en «low»:
al fusionar en el engine con el manager en «agresivo», merge-guard pedía la aceptación de una persona en el
panel (UC-12912, #461). Esta versión trae también la CLI de vuelta a npm: la 6.56.2 no llegó porque dos
pruebas de PHP se borraban la caché de `vendor/` en el runner limpio (UC-12911, #460).

### Changed

- **Un satélite sin nivel de autopilot propio trabaja con el de su orquestador**: `getAutopilotSettings(root)`
  (`.claude/hooks/lib/config.mjs`) da el bloque `specbox.autopilot` con el que trabaja un repositorio. Lo usan
  merge-guard (la aceptación de una persona fuera de «agresivo»), design-system-gate (bloquea en autopilot) y
  `loadAutopilotConfig` (las decisiones de las skills).
- **Las pruebas de PHP de la CLI comparten la caché de `vendor/` sin pisarse**: `test/helpers/php-vendor.mjs`
  instala en una carpeta de obra por proceso y la publica con un renombrado atómico; si otra batería ya la
  publicó, usa la suya y no la toca.

### Decisions

- Un satélite que declara su propio nivel conserva el suyo, y un proyecto de un solo repositorio sigue con el
  de su configuración. Hereda el bloque entero (nivel, presupuesto y excepciones), no solo
  el nivel.
- `specpox_site` y `projects-embed` no se declaran satélites en su configuración local: para heredar el nivel
  tienen que declarar `multirepo`.

### Compatibility

- Sin cambios para un proyecto de un solo repositorio ni para un satélite con nivel propio. Los hooks nuevos
  llegan a cada proyecto con `specbox hooks update` (o la extensión); hasta entonces, el hook que corre es la
  copia anterior.

### Tests

- 10 pruebas nuevas, todas verdes:
  - `tests/hooks/satelite-autopilot.test.mjs` (6): merge-guard con un MCP native falso, design-system-gate y
    `loadAutopilotConfig` desde un satélite, con sus controles. Fallaban 3 antes del arreglo.
  - `packages/specbox-cli/test/php-vendor-cache.test.mjs` (4): la caché que otra batería publicó no se borra.
    Fallaba 1 antes del arreglo; la batería de la CLI pasa con un `TMPDIR` vacío.
- CI local del engine en verde (11 bloques).

## [6.56.2] - 2026-12-07 — "Compás"

El VEG es lo que `/visual-setup` y `/plan` aplican por defecto a una pantalla, y tres de sus seis arquetipos
pedían animaciones de más de 300 ms, que la regla R-29 de «Lo que se rehúsa» rechaza. El VEG empujaba así
justo lo que la dirección y la verificación de la pantalla tenían que quitar después. Esta versión los alinea
(UC-12910, #458).

### Changed

- **Los arquetipos del VEG piden 300 ms como mucho** (`doc/templates/veg-archetypes.md`): Startup (entrada de
  400 a 300 ms), Creative (entrada de 500 a 300 ms y transición de página de 400 a 300 ms) y Gen-Z (entrada de
  400 a 300 ms y transición de página de 350 a 300 ms).
- **La plantilla del VEG y `/visual-setup` dicen el tope**: en cualquier nivel, cada animación dura 300 ms como
  mucho y ninguna respuesta al usuario usa `ease-in`, así que un VEG derivado no vuelve a pasarse.

### Decisions

- `bounce`, `spring`, `parallax` y `confetti` no están en «Lo que se rehúsa» y no cambian: solo R-29
  contradecía al VEG. `scale-in` empieza en 0,9, así que tampoco choca con R-30.

### Compatibility

- Solo cambian plantillas y guías: los VEG ya generados de cada proyecto no se reescriben. Llega a los
  proyectos con la actualización del engine.

### Tests

- 15 pruebas nuevas en `tests/test_veg_archetypes_motion.py`, todas verdes: duración y `ease-in` de los seis
  arquetipos, el tope en la plantilla y que R-29 siga diciendo 300 ms. Fallaban 4 antes del arreglo.
- CI local del engine en verde (11 bloques).

## [6.56.1] - 2026-12-07 — "Criba"

Durante una UC en un proyecto PHP, pasar la batería entera de PHPUnit tras cada cambio cuesta minutos que
no hacen falta. Esta versión añade `specbox phpunit afectadas` (EP-24, US-154): lanza solo las pruebas que
recorren lo cambiado, con la cobertura por prueba que ya deja la última batería, y ante la duda lanza de
más, nunca de menos.

### Added

- **`specbox phpunit afectadas --uc UC-XXXXX`** (UC-15401, #456).
  - Lee la cobertura XML por prueba de la última batería con pcov (`<covered by>`): por defecto
    `coverage/infection/coverage-xml`, la que deja el bloque `pruebas` de la plantilla de CI local de
    Laravel; `--cobertura` la cambia.
  - Elige las pruebas que recorren los ficheros PHP cambiados en la rama (desde el merge-base, más los
    nuevos sin añadir) y las del grupo de la UC (`#[Group]` en la clase o el método, o `@group` en el
    docblock, leídas con `phpunit --list-tests-xml`), aunque no recorran nada cambiado. Un fichero de
    prueba cambiado elige sus pruebas.
  - Muestra la lista antes de lanzarla, con el fichero de cada prueba y por qué entra; `--list` solo la
    muestra. Lanza PHPUnit con un `--filter` que cubre todos los conjuntos de datos de cada método.
  - PHP en la máquina o en Docker (`SPECBOX_PHP`), como `specbox mutar`.

### Changed

- **Ante la duda, la batería entera, y dice por qué** (UC-15401, #456): sin cobertura, con una cobertura a
  medias (se está escribiendo o se cortó) o con un fichero cambiado que la cobertura no conoce (lo nombra).
- **Un cambio solo de documentación, imágenes o carpetas de configuración no lanza nada**, y la salida lo
  dice; también sin cobertura (UC-15401, #456).
- **Rutas con espacios y tildes**: las rutas del contenedor se llevan a las del repositorio por sufijo y lo
  cambiado se lee con `git -z`, sin comillas ni escapes (UC-15401, #456).

### Decisions

- Mismas reglas que `specbox e2e afectadas`: ante la duda, de más. La cobertura no se genera aquí: se
  reutiliza la de la última batería entera (la del bloque `pruebas` o la de `specbox mutar`).
- Casos límite que Jesús rechazó en el plan (no se cubren): batería en paralelo, PHP sin pruebas, PHP
  borrado, cobertura vieja, formas de la etiqueta, proveedores de datos y proyectos con Pest.

### Compatibility

- Orden nueva; nada cambia para quien no la usa. Necesita la CLI 6.56.1 (`npm i -g specbox`) y PHPUnit 11
  en `vendor/bin/phpunit`.

### Tests

- 17 pruebas nuevas, todas verdes:
  - `packages/specbox-cli/test/phpunit-afectadas.test.mjs`: 16, con la lista y la cobertura de una
    ejecución real de PHPUnit 11.5 como datos.
  - `packages/specbox-cli/test/phpunit-afectadas-real.test.mjs`: 1, con PHPUnit y pcov en Docker sobre una
    ruta con espacios y tildes.
- CI local del engine en verde (11 bloques).

## [6.56.0] - 2026-12-07 — "Artesano"

PHP, Laravel y Eloquent pasan a ser un stack oficial (EP-24, US-153). Hasta ahora, un proyecto Laravel
corría como stack «unknown» y su mutación en el CI local daba verde sin comprobar nada. Esta versión le da
guía, detección, hooks, plantilla de CI local y mutación con Infection, y cierra el falso verde: la
mutación no da verde con código que no sabe mutar, y el bloque del CI local no se fía de una CLI anterior.

### Added

- **Stack `laravel`** (UC-15304, #454).
  - Guía en `architecture/laravel/`: controladores finos, Form Requests, Resources, Eloquent y relaciones,
    migraciones reversibles, Policies y Gates, Sanctum, colas y tareas programadas, el contrato OpenAPI con
    Scramble (con sus dos trampas de la 0.13) y pruebas de Feature contra PostgreSQL. `get_supported_stacks`
    la devuelve.
  - Detección con disco y con contenido: `composer.json` con `laravel/framework` (en `require` o
    `require-dev`) y `artisan` dan `laravel`, aunque haya `package.json`. Un `composer.json` roto no lanza.
  - El onboarding y el upgrade nombran en el CLAUDE.md los hooks de cada stack (para todos, no solo
    Laravel) y escriben la línea base con sus órdenes (Pint y PHPStan con Larastan, `php artisan test`).
  - `laravel` está en `ENGINE_VERSION.yaml`, en el asistente de onboarding, en el texto del MCP y en el
    benchmark.
- **Pint y PHPStan en los hooks** (UC-15304, #454). `pre-commit-lint` pasa Pint a los PHP del commit, con
  `php` o con `SPECBOX_PHP`, sin lo que excluye `pint.json` (Pint no aplica su `exclude` a una ruta que se le
  da). Un `SPECBOX_PHP` que no arranca se dice distinto de un fallo de Pint. `post-implement-validate`
  cuenta los errores de PHPStan.
- **Infection en `specbox mutar`** (UC-15302, #452).
  - Muta solo las líneas que cambia la rama desde el merge-base. Queda en rojo con un superviviente en una
    línea cambiada, con su fichero y su línea, y con un `@infection-ignore-all` sin motivo.
  - PHP en la máquina o en Docker (`SPECBOX_PHP`), con las rutas del contenedor llevadas a las del proyecto.
  - En Laravel, un hilo salvo con `LARAVEL_PARALLEL_TESTING=1`: entonces un hilo por núcleo, cada uno con
    su base de pruebas.
  - Sin Infection, sin PHP, sin configuración, con un PHP sin `git add` o con mutantes saltados queda «sin
    comprobar», nunca en verde. El MSI mínimo del proyecto no decide.
- **Plantilla de CI local para Laravel** en `templates/ci-local/laravel/` (UC-15304, #454).
  - Cinco bloques: secretos, calidad, pruebas, mutación e imagen de producción con FrankenPHP.
  - Todo en Docker, con un PostgreSQL de usar y tirar y nombres por copia de trabajo. En un worktree se
    monta la carpeta común de git, y si falta `.env` se copia `.env.example`.
  - Sin `Dockerfile.produccion`, el bloque imagen queda «saltado».
  - Probada sobre un Laravel 12 recién creado, sin PHP en la máquina. Con una prueba débil, la mutación
    quedó en rojo; corregida, los cinco bloques en verde. Dos copias pasaron a la vez.
- **`specbox _capacidades`** (UC-15304, #454): orden interna que da el contrato de mutación de la CLI
  (`{"ok":true,"mutar":2}`).

### Changed

- **La mutación no da verde con código de un lenguaje sin mutador** (UC-15301, #451). Go, Dart, Ruby,
  Java… se listan con su lenguaje y dejan `specbox mutar` en «sin comprobar» (salida 2) y el bloque en
  aviso, cuya línea de resumen nombra el lenguaje. Sus pruebas y generados (`_test.go`, `_test.dart`,
  `*Test.php`, `.g.dart`, `.freezed.dart`, `.pb.go`) no avisan. Plantillas, estilos, shell y SQL siguen en
  «nada que mutar».
- **El bloque de mutación pregunta a la CLI su contrato antes de mutar** (UC-15304, #454). Con la CLI 6.55,
  la plantilla de Laravel daba «nada que mutar» en verde con PHP cambiado. Ahora una CLI sin
  `_capacidades`, con un contrato anterior o con una respuesta rota deja el bloque en aviso. La tabla del
  CI de Laravel dice el motivo.
- **La regla de riesgo de la historia ve Laravel** (UC-15303, #453; versión 2026-12-07.2 en #454).
  - Cuentan como borrado los de Eloquent, del constructor de consultas, de Storage y de esquema
    (`->delete(`, `->forceDelete(`, `::destroy(`, `->truncate(`, `::truncate(`, `Storage::delete(`,
    `DB::delete(`, `Route::delete(`, `Schema::drop…(`, `$table->drop…(`).
  - Cuentan como permisos `Policies/`, `Gate::…(`, `->can(`, `->cannot(`, `->authorize(` y los `@can`,
    `@cannot` y `@canany` de Blade. Blade no es pantalla: se pinta en el servidor.
  - Los `*Test.php` y los sembradores y factorías de `database/` no cuentan. La paridad entre el hook y el
    servidor tiene los casos nuevos.
- La ayuda de `specbox mutar` nombra Infection y el «sin comprobar».

### Fixed

- Desde un satélite, los hooks usan el tablero del orquestador y no el tablero antiguo congelado del
  satélite (UC-12906, #450).

### Security

- La pasada por riesgo de la historia ya no deja sin revisión una clave de servicio, un cobro o un borrado
  en una carpeta `factories/` o `seeders/` fuera de `database/`.
- La pasada por riesgo de la historia revisa los borrados estáticos de Laravel y la retirada de una
  comprobación de permisos en una plantilla Blade.
- La imagen de producción de la plantilla de Laravel no lleva `.env`, `auth.json`, `.npmrc` ni la base
  SQLite local. Los excluye su `.dockerignore`, y la etapa de dependencias los borra por si el constructor
  no lo lee.

### Decisions

- La mutación sigue la misma regla en todos los lenguajes: verde solo si se comprobó, aviso si no se pudo
  y rojo con un superviviente en lo cambiado. El contrato de la CLI (`CONTRATO_MUTAR`) sube cuando una CLI
  anterior pueda dar verde donde la nueva no.
- La plantilla de Laravel corre todo en Docker y pide BuildKit: con `DOCKER_BUILDKIT=0` no se lee el
  `.dockerignore` de la imagen y la construcción falla.
- El proyecto de referencia que motivó la historia es privado: el engine solo lleva patrones, ni código
  ni datos suyos.

### Compatibility

- Un proyecto registrado como `unknown` pasa a `laravel` con `update_project_meta(stack="laravel")` y
  `upgrade_project`, que reescribe la zona de hooks del CLAUDE.md y la línea base.
- Con la CLI 6.55 o anterior, el bloque de mutación de esta versión queda en aviso. Para que mute, la CLI
  6.56.0 (`npm i -g specbox`).
- Una historia ya registrada con la regla de riesgo anterior conserva su versión en el registro.

### Tests

- `tests/test_stack_laravel.py` (20 casos): detección, guía, onboarding, línea base, listas y upgrade.
- `tests/test_ci_local_laravel.py` (7): copias que no comparten contenedores, imagen saltada, shellcheck y
  ruta con espacios, usuario de la máquina, README e imagen sin credenciales.
- `tests/hooks/pre-commit-lint-php.test.mjs` (8): Pint con `php` y con `SPECBOX_PHP`, sin PHP, Blade,
  exclusiones de `pint.json` y PHPStan.
- `packages/specbox-cli/test/mutar.test.mjs` (27 nuevos) y `mutar-php.test.mjs` (4, Infection real en
  Docker): lenguajes sin mutador, Infection, Laravel y la CLI antigua.
- `tests/hooks/riesgo-historia.test.mjs` (10 nuevos) y la paridad de `tests/test_riesgo_historia.py`.
- `tests/hooks/satelite-tablero.test.mjs` (UC-12906) y `_capacidades` en `packages/specbox-cli/test/cli.test.mjs`.

## [6.55.0] - 2026-12-06 — "Relevo"

claude.ai/design cierra el 14 de diciembre de 2026. Esta versión deja de hablar con él y sigue con
Claude Design dentro de Claude, como lienzo: `/visual-setup` elige el proveedor leyendo el proyecto,
el MCP retira las cinco tools que delegaban en el sitio y la documentación cuenta el lienzo. Un
proyecto sin `veg.providers` no cambia: sigue con Stitch.

### Removed

- **Las cinco tools del MCP que hablaban con claude.ai/design**, con los cuatro módulos que solo
  existían para ellas y sus permisos en la plantilla del proyecto (UC-14202, #447). Las tools son
  `claude_design_list_projects`, `claude_design_get_project`, `claude_design_create_project`,
  `claude_design_sync_design_system` y `claude_design_status`; los módulos,
  `server/tools/claude_design.py`, `server/veg/claude_design_sync.py`,
  `server/veg/design_system_gate.py` y `server/veg/visual_provider.py`.
  - Las sustituyen `/visual-setup` 2.9.3 (publica el sistema como Artifact), `/plan` 6.0b (un lienzo
    por feature) y `/design-review import` (trae los artboards aprobados).
  - Para mover un proyecto de claude.ai/design antes del cierre, el 14-12-2026, está la
    [guía de Anthropic](https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude).
  - Un proyecto sin `veg.providers` no cambia: sigue con Stitch. Un cliente antiguo que llame a una de
    las tools retiradas recibe el error de tool desconocida del MCP.

### Changed

- **`/visual-setup` elige el proveedor leyendo el proyecto** (UC-14201, #446).
  - 2.9.1 busca `design-system.tokens.json` en las rutas del Paso 5.5.1 de `/plan` (en un satélite,
    en el orquestador) y 2.9.2 recomienda Claude Design con tokens y Stitch sin ellos. Ya no pregunta
    a ninguna tool del MCP.
  - Si `settings.local.json` tiene `veg.claude_design.projectId` o `syncRepo`, avisa del cierre con
    la guía de Anthropic y solo borra esas claves si la persona dice que sí.
  - La plantilla deja en `veg.claude_design` solo `designSystem`, la dirección del sistema publicado.
- **La documentación cuenta Claude Design como el lienzo dentro de Claude** (UC-14203, #448).
  - El documento de decisión del proveedor visual y la guía de Claude Design, reescritos; la guía
    explica el paso desde claude.ai/design en 4 pasos.
  - `/plan` 6.0b: el lienzo solo instala un sistema publicado como Artifact del tipo Design System.
  - CLAUDE.md, el modelo de amenazas y la guía de tokens dejan de citar las tools retiradas.

### Security

- El MCP ya no recibe el contenido del sistema de diseño de un proyecto para llevarlo a claude.ai/design:
  las tools que lo aceptaban (`files_content`) ya no existen, y en remoto quedan menos tools que
  reciben ficheros del cliente.
- La plantilla de permisos deja de permitir sin preguntar tres nombres de tools retiradas: si una tool
  volviera con uno de esos nombres, no heredaría el permiso.

### Tests

- `tests/test_visual_setup_provider.py` (7): el Paso 2.9 sin las tools retiradas, las rutas de los
  tokens, la regla de recomendación, el aviso de claude.ai/design y la plantilla.
- `tests/test_claude_design_retired.py` (10): el MCP no lista ninguna de las cinco y sus módulos no
  existen; ni la plantilla de permisos ni el inventario remoto las nombran; la documentación vigente
  no nombra DesignSync ni las cinco (fuera el historial), con el fichero y la línea de cada
  coincidencia; y el documento de decisión y la guía dicen lo que deben.
- Se borran las cuatro pruebas de los módulos retirados. Las del lienzo y del sistema publicado
  siguen en verde.

### Para los proyectos que ya existían

- **Sin `veg.providers`, nada cambia**: el proyecto sigue con Stitch.
- **Con `claude_design` en `veg.providers`**: si `veg.claude_design.designSystem` está vacío,
  `/visual-setup` (Paso 2.9.3) publica el sistema desde tus tokens. Si tenías `projectId` o
  `syncRepo`, `/visual-setup` te avisa y pregunta si se borran.
- **Permisos y hooks**: la plantilla de `upgrade_project` ya no trae los permisos de las tools
  retiradas, y `npx specbox@latest hooks update` trae el `autopilot.mjs` sin la clave que ya no se
  usa. Las dos cosas son opcionales: un permiso de una tool que no existe no hace nada.

## [6.54.0] - 2026-12-06 — "Sensor"

EP-23, tanda 2: lo que antes cazaba una revisión con un LLM lo cazan ahora sensores y pruebas en
local. La e2e del proyecto mide cada pantalla, corre en paralelo y elige las pruebas de lo que cambia.
La mutación comprueba que las pruebas prueban. /plan busca casos límite antes del código. Un LLM
revisa solo cuando una regla dice que la historia toca riesgo, y una sola vez por historia.

### Added

- **Sensores de pantalla para la e2e del proyecto** (UC-14801, #438).
  - Miden el desborde de la página, el foco al cerrar un diálogo, los elementos marcados con
    `data-importante` y el tamaño táctil (mínimo `specbox.sensores.tactilMinimo`, 44 por defecto).
  - Recorren 320, 360, 390, 1280 y 1440 px, en Chromium y en WebKit.
  - Usan el mismo módulo de medidas que `/design-review verify`, que ahora también cuenta lo que se
    sale de la página aunque `html` o `body` lo escondan con `overflow-x: hidden`.
  - `specbox e2e estado|instalar|actualizar` los instala junto al `playwright.config` del proyecto.
    Lo retocado en local no se pisa: la versión nueva queda en `.new`, salvo con `--overwrite`.
- **E2e locales rápidas y fiables** (UC-14804, #439).
  - `specbox e2e afectadas --uc UC-XXXXX` lanza las pruebas etiquetadas con la UC y las que recorren
    los ficheros cambiados, según el mapa de cobertura de la última batería entera. Sin mapa, o con un
    fichero que el mapa no conoce, lanza la batería entera y dice por qué.
  - Módulos que instala `specbox e2e instalar`: configuración en paralelo con un reintento
    (`paralelo.mjs`), datos propios por prueba (`datos-propios.mjs`), cobertura del navegador,
    contrato entre la API local y la simulación del cliente (`contrato.mjs`) e informe de pruebas
    inestables por nombre, que no bloquea.
  - `check_plan_contract` avisa de una fase que toca un contrato de API sin su prueba de contrato
    (`contract_tests_missing`). Es un aviso: `ok` no cambia.
- **Las pruebas prueban: mutación de lo cambiado** (UC-14802, #440).
  - `specbox mutar` y el bloque de mutación del CI local estándar (`templates/ci-local/bloque-mutacion.sh`)
    mutan solo el código que cambia la rama: Stryker del proyecto en TS/JS y mutmut en Python.
  - En rojo si sobrevive un mutante en una línea cambiada (con fichero y línea) o si una línea cambiada
    desactiva la mutación sin su motivo al lado.
  - Nunca en verde sin comprobar: sin herramienta, con las pruebas en rojo antes de mutar o sin
    informe, sale con 2 y el bloque queda en aviso.
- **Una pasada de casos límite sobre la spec, antes del código** (UC-14901, #442).
  - /plan, Paso 4.8: la misma sesión recorre siete clases de casos límite por UC
    (`.claude/skills/plan/reference/casos-limite.md`) y la persona acepta o rechaza cada caso. El plan
    deja una tabla por UC.
  - `check_plan_contract` devuelve `edge_cases`, y `contract-first-guard` pide el escenario de cada
    caso aceptado antes de escribir código (medida `contract_first`, «warn» por defecto).
- **Una pasada por riesgo al fusionar la historia** (UC-14902, #443).
  - Una regla determinista y versionada (`lib/riesgo-patrones.mjs`) decide si el cambio entero de la
    historia toca riesgo: política de acceso, clave de servicio, permisos, pagos, borrado de datos,
    contrato de API o migración. Mira las líneas añadidas y las quitadas. El servidor lee el mismo
    fichero y decide lo mismo.
  - Con riesgo, una sola revisión por historia, con un encargo limitado a seguridad y datos
    (`.claude/skills/implement/reference/encargo-riesgo.md`). Cada hallazgo se convierte en una prueba
    que falla antes del arreglo y pasa después, en el recibo del criterio que protege.
  - Sin riesgo no hay revisión: el tablero registra «sin riesgo» con la versión de la regla.
  - Tools nuevas `story_risk_status` y `record_story_risk`. Native lo guarda en `story_risk_checks`
    (migración 0041); FreeForm, en el `meta` de la historia.
  - merge-guard avisa cuando la fusión cierra una historia con riesgo y sin su revisión, con una
    revisión reservada sin terminar o con un riesgo que entró después de revisarla.
  - **Medido.** En la propia US-149, la revisión única encontró 6 defectos. Los 6 quedaron como 13
    pruebas que fallaban antes del arreglo.

### Fixed

- **El sensor de desborde con un `main` que se desplaza** (#441). En una aplicación con barra lateral
  fija, quien se desplaza es el `main`, y el sensor lo tomaba por un carrusel.
- **Mutación sin comprobar** (#441). Si todos los mutantes de las líneas cambiadas daban error, el
  veredicto era verde con 0 de 0. Ahora es «sin comprobar» y dice por qué.
- **merge-guard no leía el tablero native** (UC-14902, #444).
  - `get_uc` y `story_risk_status` leen el tablero de la sesión MCP, y el cliente de los hooks abría
    una sesión nueva sin abrirlo. El servidor respondía «Backend credentials not configured» y el hook
    seguía sin datos.
  - Desde UC-12401, en native, `closing_evidence` y `human_acceptance` no detenían ni avisaban en una
    fusión. `complete_uc` sí aplicaba `closing_evidence` en el servidor.
  - Ahora el cliente abre el tablero en la misma sesión (`set_auth_token` con el token de la conexión)
    antes de esas tools. Una prueba con un MCP que exige la sesión comprueba que merge-guard detiene en
    «block» una UC native sin recibos.

### Changed

- **El piloto en el portal** (UC-14806). La batería e2e entera pasó de 197 s en serie a 66 s de mediana
  en un M4 Pro. De los 7 defectos de pantalla que había devuelto el evaluador, la batería local detecta
  los 7. La UC se cerró con 0 subagentes de revisión.

### Security

- Un cambio que toca una política de acceso, la clave de servicio (también en una pantalla), permisos,
  pagos o un borrado de datos se señala antes de fusionar la historia: /implement lanza su revisión
  única y, si falta, merge-guard lo avisa (UC-14902).
- La tabla nueva `story_risk_checks` queda cerrada a `anon` y `authenticated`, con RLS (UC-14902).
- En un tablero native con `closing_evidence` o `human_acceptance` en «block», la fusión de una UC sin
  sus recibos o sin la aceptación de una persona se detiene en merge-guard (UC-14902, #444).

### Para los proyectos que ya existían

- **Hooks.** `npx specbox@latest hooks update` (o «SpecBox: Update Project Hooks») trae el aviso de
  riesgo de `merge-guard`, la identidad de `record_story_risk` en `agent-identity` y los casos límite
  de `contract-first-guard`.
- **merge-guard en native empieza a decidir.** Tras `hooks update`, un tablero native con
  `closing_evidence` o `human_acceptance` en «block» detiene de verdad la fusión de una UC sin recibos
  o sin la aceptación de una persona. Hasta ahora el hook no tenía los datos y la dejaba pasar. Con
  `get_enforcement_policy` se ve el modo de cada medida antes de actualizar. `contract_first` sigue en el modo que tenga el tablero; para que
  bloquee: `set_enforcement_mode(measure="contract_first", mode="block")`, que hace quien administra
  el proyecto.
- **Sensores y e2e.** `npx specbox@latest e2e instalar` en un proyecto con Playwright. Un proyecto sin
  e2e de navegador no recibe nada.
- **Mutación.** El bloque de mutación se añade a mano al `scripts/ci-local.sh` del proyecto desde
  `templates/ci-local/bloque-mutacion.sh`, con Stryker o mutmut como dependencia de desarrollo.
- **La pasada por riesgo** no pide nada: con un servidor 6.54.0, /implement la hace al fusionar la UC
  que cierra la historia.

## [6.53.0] - 2026-12-05 — "Tijera"

EP-23, tanda 1: cortar el gasto. Las revisiones en cadena con un LLM salen del flujo. Lo que decide
una regla lo comprueba el ordenador en local: el CI local, las pruebas de cada criterio y los hooks.
Fuera del autopilot «agresivo», una persona acepta la UC. `specbox ritmo` mide el efecto por semana.

### Removed

- **Las revisiones en cadena** (UC-14903, #433).
  - /implement ya no lanza AG-08 (Quality Audit), AG-09a (Acceptance Tests) ni AG-09b (Acceptance
    Gate) en subagentes, ni el evaluador aislado que registraba `record_review_verdict` antes de
    fusionar. /fix tampoco.
  - `/design-review verify` y la medición de candidatos de /plan (6.4b) ya no lanzan un revisor
    aislado.
  - La medida `independent_review` (UC-12402) sale de la política de todos los tableros.
  - **Por qué.** Lo medimos el 2026-12-05 en local, con los registros de Claude Code de la máquina
    (`specbox ritmo`, UC-15001). Antes de la revisión independiente, en la semana 2026-S46, una UC
    entregada costaba **110 llamadas**. Con ella, en la 2026-S49, costaba **356**: más del triple.
    De las 82 devoluciones del evaluador, la mayoría las habría cazado el CI local o una prueba del
    criterio. Lo determinista se comprueba en local, sin LLM.

### Added

- **`specbox ritmo`: el ritmo por semana, medido en local** (UC-15001, #432).
  - Lee los registros de Claude Code de la máquina (`~/.claude/projects`, con los subagentes de cada
    sesión). Por semana ISO da las UC entregadas, las llamadas por UC, los subagentes por UC (y cuántos
    eran de revisión) y el contexto medio por llamada.
  - No abre conexiones ni escribe nada. Recorre 10,9 GB de registros en unos 3 s en un M4 Pro.
  - `lib/subagentes.mjs` define una sola vez qué es un «subagente de revisión».
- **Ninguna PR sale con el CI local en rojo** (UC-14803, #435).
  - Hook nuevo `ci-local-pr-guard` (PreToolUse sobre `gh pr create`). Lee el estado que deja el CI
    local estándar de la copia donde se abre la PR y la detiene si la última ejecución:
    - terminó en fallo en el commit actual (dice qué bloques fallaron y dónde están sus registros);
    - es de otro commit (dice los dos y `bash scripts/ci-local.sh`);
    - sigue en marcha, se interrumpió o no existe;
    - solo corrió algunos bloques.
  - En verde y completa en el commit actual pasa sin decir nada, en menos de 1 s: una llamada a git y
    ninguna a la red. Un bloque en «aviso» no para.
  - Un repo sin CI local estándar pasa; el aviso queda en `.quality/logs/ci-local-pr-guard.jsonl`,
    como cada veredicto.
  - Mira el repo donde se abre la PR (`cd repositorios/<satélite> && gh pr create`), no la carpeta de
    la sesión, y no cuenta una mención entre comillas (`lib/shell-segments.mjs`, el troceado que ya
    usaba impact-radius-guard).
  - **Por qué.** Hasta ahora nada impedía abrir una PR con el CI local sin pasar o en rojo: lo
    comprobaba el agente, si se acordaba.

### Changed

- **Lo que sustituye a cada revisión** (UC-14903).
  - La calidad (lo que hacía AG-08) la mide el CI local: lint, pruebas y cobertura con trinquete.
  - El contrato y las pruebas de aceptación (AG-09a) los escribe la misma sesión que implementa.
  - El veredicto de cada criterio (AG-09b) es el resultado de su prueba, en su recibo.
  - El veredicto de una pantalla sale de `verdict.mjs --solo-medidas`, sin revisor: «Block» si falla
    un punto esencial medido, «Needs changes» si falla otro, «Approve» si no. Nunca «sin veredicto».
    El juicio visual de lo que no se mide queda en la aceptación de la persona.
  - Fuera del autopilot «agresivo», antes de fusionar una persona acepta la UC en el panel: medida
    nueva `human_acceptance`, que merge-guard comprueba (`lib/human-acceptance.mjs`, la misma regla
    que `server/review.py`). En «agresivo» y en FreeForm no se pide nada más. Los veredictos de un
    agente ya no cuentan; una persona que devuelve la UC la detiene.
  - `design-review-gate`, en «block», solo para con un «Block» medido.

### Fixed

- **Los hooks se ejecutan desde cualquier carpeta** (UC-14805, #434).
  - Claude Code lanza cada hook con la carpeta actual de la sesión. Con `node .claude/hooks/x.mjs`, un
    `cd` a una subcarpeta dejaba cada hook en «Cannot find module» y la orden seguía sin comprobar: un
    push forzado pasaba. En una sesión del 2026-12-05 hubo 545 errores de hook, casi todos así.
  - Los registros llevan ahora la ruta del proyecto: `node "$CLAUDE_PROJECT_DIR/.claude/hooks/x.mjs"`.
  - El estado (`.quality/`, ajustes) se lee y se escribe en la carpeta del proyecto aunque la sesión
    esté en otra (`lib/project-root.mjs`). Un satélite anidado conserva su raíz.
  - `specbox ritmo` cuenta por semana los hooks que no se encontraron y los scripts de /implement
    registrados como hook (columna «hook perdido»).
  - `install.sh` y la extensión ya no copian los registros del engine a `~/.claude/settings.json`: allí
    se ejecutaban en todos los proyectos.
- **Las descargas de Stitch** (UC-12904, #430). Desde diciembre de 2026, las URL de descarga de
  `get_screen` exigen credenciales y daban 401. `stitch_fetch_screen_code` y
  `stitch_fetch_screen_image` piden ahora el fichero a la tool `download_file` de Stitch, por su
  nombre, y la clave no sale a otro host.
- **Abrir una sesión ya no reescribe el nombre del proyecto** (UC-12905, #431). `set_auth_token`
  (native) escribía en cada sesión el nombre sacado del id. Ahora un proyecto existente conserva el
  suyo; solo se sustituye el que aún es el id en crudo.

### Security

- La clave de Stitch solo viaja a Stitch: las capturas y el HTML de una pantalla se piden a su tool
  `download_file`, por el nombre del fichero, y no a una URL de descarga (UC-12904).

### Para los proyectos que ya existían

- `human_acceptance` sustituye a `independent_review` y empieza en «warn». Un tablero que guardó
  `independent_review` con un modo lo conserva: se lee como `human_acceptance`, sin reescribir ninguna
  fila. Para que bloquee: `set_enforcement_mode(measure="human_acceptance", mode="block")`, que hace
  quien administra el proyecto. `set_enforcement_mode(measure="independent_review", …)` responde
  `RETIRED_MEASURE`.
- `record_review_verdict` se sigue aceptando para los clientes anteriores: guarda el veredicto como
  antes, ya no decide la fusión y la respuesta lo dice.
- Un `.verify.md` antiguo con «sin veredicto» ya no para el paso a revisión.
- Las definiciones de `agents/` siguen: `/audit` y `/acceptance-check` las usan.
- **Hooks: rutas nuevas sin perder tus retoques.** `npx specbox@latest hooks update` (o «SpecBox:
  Update Project Hooks») reescribe en su sitio cada registro de SpecBox con la ruta relativa: cambia
  solo la ruta y deja igual matcher, condición, tope y argumentos, sin duplicar nada. También quita
  los registros de `implement-checkpoint.mjs` e `implement-healing.mjs`, que fallaban en cada orden
  por falta de argumentos. Deja copia en `.claude/settings.json.bak`.
- **El fichero global.** Si una instalación anterior copió los hooks a `~/.claude/settings.json`,
  `npx specbox@latest hooks status --global` los lista y `hooks update --global` los quita con una
  copia fechada antes. Lo demás de ese fichero, también otros hooks, sigue igual. Después, `hooks
  update` en cada proyecto.
- **El hook de las PR y la librería del CI local.** `hooks update` trae `ci-local-pr-guard`. Para que
  una ejecución parcial no cuente hace falta la librería 1.3.0 del CI local estándar, que apunta
  `"completo"` en `inicio.json`: `ci_local.py actualizar <repo>` (skill ci-local). Con una librería
  anterior, una ejecución en verde del commit actual deja abrir la PR con una nota que lo pide.

## [6.52.0] - 2026-12-02 — "Lupa"

US-134 y US-141 enteras (tanda 1 de EP-21): `/design-review verify` mira cada pantalla más de cerca
antes de que la vea el revisor. La mide a cinco anchos y con zoom, con datos de peor caso, con la
herramienta de accesibilidad del proyecto y tras cada interacción del brief. Además cuenta las marcas
de la lista «Lo que se rehúsa», que ahora lleva versión, fecha y fuente. Nada de esto cambia el
veredicto, que sigue en aviso.

### Added

- **Cinco anchos y zoom al 200 %** (UC-13401, #422).
  - Por defecto, 1440, 1024, 768, 390 y 320 px; `--widths` los sustituye y el informe guarda los usados.
  - Los hallazgos van por regla y por ancho.
  - El zoom del navegador al 200 % sobre el ancho mayor: lo que solo desborda o se corta con zoom va
    aparte, en `zoom`.
- **Datos de peor caso** (UC-13402, #423): la medición se repite con cada texto al doble y cada lista
  por tres, al ancho de escritorio y al más estrecho. Lo que solo entonces desborda o se corta va en
  `peor_caso`, como aviso.
- **Accesibilidad con el axe-core del proyecto** (UC-13403, #424).
  - Sus fallos a 1440 y 390 van a `accesibilidad`. Los graves y críticos son hallazgos del punto fijo
    nuevo F-21.
  - `--axe <ruta>` lo indica a mano y `--no-axe` lo apaga.
  - Sin axe-core, el informe dice «accesibilidad sin medir» y F-21 no aplica: ni suma ni resta.
- **La pantalla tras cada interacción** (UC-13404, #425).
  - El brief puede nombrar hasta 3 interacciones (clic, foco o encima sobre un selector).
  - `verify --brief` captura la pantalla tras cada una, en cada ancho donde el elemento se ve, y le pasa
    las reglas en ese estado.
  - La lista gana un punto por interacción (I-01…), que el revisor juzga en esas capturas y que
    `verdict.mjs` lee. Un elemento que no se ve en ningún ancho da «interacción no encontrada», sin
    captura.
- **Las marcas de «Lo que se rehúsa», contadas por pantalla** (UC-14102, #427).
  - `scripts/tells.mjs` convierte lo que se ve en la página en las entradas de la lista (R-NN):
    paleta, tipografía, estructura, superficies, texto y movimiento. Las reglas que ya se medían cuentan
    como su marca.
  - Con 3 marcas o más, aviso de pantalla de plantilla.
  - Lo que pide el brief (sección opcional «Marcas pedidas») o ya tienen los tokens del sistema de
    diseño sale como «pedida por el brief» y no cuenta.

### Changed

- **«Lo que se rehúsa» versionado** (UC-14101, #426).
  - Cada una de sus 32 entradas lleva identificador (R-01…R-32), fecha de entrada y fuente.
  - Cada cambio queda en su historial, con versión, fecha y motivo.
- **La guía de dirección deja «memorable» y «ambiciosa»** (UC-14101) y registra las frases quitadas.
  Una prueba vigila una lista de frases de gusto aspiracional en la rúbrica, la guía, el encargo del
  revisor y las superficies.
- **El criterio 3 de la rúbrica** parte de las marcas que cuenta `verify`. El revisor completa las
  entradas sin detector.
- **La medición del revisor de diseño se para tras la tercera** (#420, #421): `/design-review` sigue en
  aviso.

### Fixed

- **La comprobación previa a la release** ya no toma «cifras» ni «cifra» (números) por cifrado, y
  ahora reconoce «descifrar» (UC-12903, #428).

### Decisions

- Las marcas, el peor caso y el zoom son avisos: no cambian el veredicto. Una sola marca puede ser una
  decisión; tres o más juntas son la plantilla.
- La accesibilidad solo se mide con la herramienta que el proyecto ya tiene: verify sigue sin instalar
  nada.

### Compatibility

- 100% backwards-compatible: con un brief sin «Interacciones» ni «Marcas pedidas», verify hace lo de
  antes más las medidas nuevas, que van en sus propios campos del informe.

### Tests

- Pruebas nuevas en `tests/design-review/`: `verify.test.mjs` (anchos, zoom, peor caso, accesibilidad
  e interacciones), `verdict.test.mjs` (F-21 y los puntos I-NN), `checklist.test.mjs` (interacciones),
  `vocabulario.test.mjs` (UC-14101) y `tells.test.mjs` (UC-14102). Fixtures nuevas: `desborde-320`,
  `zoom`, `peor-caso`, `accesibilidad`, `interacciones`, `interacciones-anchos`, `plantilla`, `normal` y
  `tarjetas`.
- `tests/test_design_review_verify.py`: la suite de navegador tiene 300 s dentro de pytest.

## [6.51.0] - 2026-12-01 — "Casilla"

US-133 entera: la rúbrica del revisor de diseño pasa a ser una lista de comprobación por pantalla. El
revisor marca cada punto con la zona de la captura que lo justifica, y el veredicto lo calcula un
guion. La primera medición mostró que el revisor no aprobaba nunca una pantalla limpia porque su nota
absoluta dependía de llenar un cupo de defectos.

### Added

- **La lista de comprobación del brief** (UC-13301, #416).
  - Cada brief termina con sus puntos (C-01…). Cada punto lleva su criterio de la rúbrica, la parte del
    brief de la que sale (pregunta, pieza, dato, estado o restricción), si es esencial y una frase
    literal del brief.
  - `scripts/checklist.mjs check` da error en cinco casos: una pregunta sin punto, un punto que no dice
    de dónde sale, más de 20 puntos, una frase que no está en el brief o un brief sin preguntas.
  - `rubric.md` trae los puntos fijos de la web y de Flutter, que se añaden solos. Hay uno por cada regla
    de `verify.mjs` (11) y de `flutter-rules.mjs` (6), y esos los decide la medición, no el revisor.
  - El paso `brief` de la skill escribe la lista antes de que exista ningún diseño.
- **El veredicto calculado** (UC-13302, #417).
  - `scripts/verdict.mjs` lee la revisión punto a punto (cumple, no cumple o no aplica, con el ancho y la
    zona) y calcula el veredicto. Block si no cumple un punto esencial. Needs changes si no cumple uno de
    tarea o una regla medida. Approve en los demás casos. «Sin veredicto» si queda sin revisar un punto
    esencial.
  - La nota de cada criterio sale de sus puntos, y tarea y estética van sobre 20 cada una. La estética no
    mueve el veredicto, y el veredicto que escriba el revisor no cuenta.
- **`golden.mjs reparse`** (UC-13303, #418) recalcula una medición a partir de sus revisiones guardadas,
  sin volver a lanzar al revisor ni medir otra vez.

### Changed

- **Los tres sitios que revisan usan la lista y el veredicto calculado** (UC-13302): `/design-review
  verify`, la crítica de candidatos de `/plan` (6.4b) y `/implement` (6.5.3 y 6.5.4). El encargo del
  revisor (`reviewer-brief.md`) recibe `{lista}` y no pide veredicto ni total. La ronda de corrección
  apunta a los puntos que no cumplen.
- **La puerta de diseño** lee las verificaciones nuevas y las anteriores. En modo `block`, también para
  una revisión «sin veredicto».
- **Las 19 pantallas del conjunto dorado** tienen su lista (14 distintas), escrita a partir del brief y
  sin abrir la pantalla. Un revisor independiente comparó cada punto con su frase en dos pasadas
  (`golden/revision-de-las-listas.md`).
- **La medición** prepara cada caso con su lista y calcula su veredicto con `verdict.mjs`. Guarda lo que
  no cumple, lo «sin justificar», tarea, estética y los hallazgos de las reglas. Una revisión sin
  veredicto se repite una vez y, si sigue así, cuenta contra el revisor. Las revisiones de las
  mediciones anteriores se siguen leyendo.

### Decisions

- La detección que cuenta para que el veredicto pueda bloquear es la de la **verificación entera**
  (Jesús, 2026-11-30). Una variante cuenta como detectada cuando su veredicto calculado no es
  «Approve» y además pasa una de dos cosas:
  - un punto que no cumple nombra el tipo y el elemento;
  - la regla del tipo tiene un hallazgo que la limpia no tenía.

  Los umbrales no cambian (falsas alarmas ≤ 10 % y detección ≥ 80 %).
- La estética solo da nota (Jesús, 2026-11-30). Las capturas tras interactuar quedan para US-134.
- **Tercera medición**, lanzada con el sí de Jesús al coste: `claude-opus-5-5`, 43 casos, 10,2 M tokens,
  22,93 USD. Cifras:
  - falsas alarmas: 9 de 12 (la segunda, 12 de 12);
  - detección de la verificación: 22 de 24 (la segunda, recalculada, 21 de 24);
  - anclas: 2 de 7.

  No cumple la regla, así que `design_review` sigue en aviso. Tres de las cinco «Block» de las limpias
  vienen de la restricción de vocabulario técnico de los portales, que choca con los datos de su brief.

### Compatibility

- El veredicto de diseño sigue en aviso por defecto. Las verificaciones y mediciones anteriores se
  siguen leyendo, y un brief sin lista se completa en la verificación antes de revisar.

### Security

- **El revisor sigue sin saber qué caso mide.** La medición guarda en el repositorio solo los anchos y
  los hallazgos de las reglas de cada caso, sin capturas ni el HTML, y su carpeta sigue siendo opaca.
- **Los tokens y el coste de cada revisión se suman sin datos de la sesión.** Pasa también cuando la
  revisión se repite.
- **Las listas del conjunto son públicas y solo citan frases de los briefs**, que no llevan datos
  personales. `check` sigue rechazando correos, teléfonos y perfiles sin declarar.

### Tests

- `tests/design-review/checklist.test.mjs` y `verdict.test.mjs` (nuevos).
- `tests/design-golden/` (medición con la lista, detección, reparse y tercera medición) y
  `tests/hooks/design-review-gate.test.mjs`.
- Las pruebas de Python de la skill, de `verify` y de `/plan`.
- En el CI local pasan 170 pruebas de Node de diseño y 29 de Python, y quedan 12 omitidas que
  necesitan Playwright.

## [6.50.0] - 2026-11-30 — "Vara"

US-130 entera: el revisor aislado de `/design-review verify` se mide con pantallas de las que ya se
sabe el veredicto, antes de dejar que ese veredicto pueda bloquear una entrega.

### Added

- **El conjunto dorado** (UC-13001, #410) en `doc/research/design-review-benchmark/golden/`: 12
  pantallas limpias de cuatro productos (la comparativa de diseño del engine, el site público, y el
  panel y el portal con datos de demostración), cada una con su brief, sus capturas a 1440 y 390 px y
  cero hallazgos de las reglas; 24 variantes con un único defecto inyectado (8 tipos, tres de cada
  uno); y 7 anclas valoradas por el propietario del producto.
- **`scripts/design-golden/golden.mjs`**:
  - `freeze` congela una página viva en un HTML sin scripts ni red, con las dos disposiciones en el
    mismo fichero para las aplicaciones que cambian de árbol en el móvil;
  - `capture`, `build` (las variantes se regeneran byte a byte), `probe` (un navegador comprueba que
    cada defecto se ve o lo mide su regla, y que no salta ninguna más) y `check`.
- **La orden que mide al revisor** (UC-13002, #412): `golden.mjs measure` lo pasa por cada caso en una
  carpeta con nombre opaco fuera del repositorio, con la CLI de Claude Code sin interfaz, solo con
  herramientas de lectura y sin los ajustes del proyecto. Es reanudable y admite revisiones grabadas.
  `golden.mjs report` da las falsas alarmas, la detección por tipo de defecto, lo que detectan las
  reglas frente al revisor, el acuerdo con las anclas y una tabla que compara con la medición anterior.
  Lo que no queda claro sale «dudoso» y lo adjudica una persona: ningún modelo juzga al revisor.
- **La primera y la segunda medición** (UC-13003 y UC-13004, #413 y #414), con `claude-opus-5-5`:
  falsas alarmas en 12 de 12 limpias; 16 y 17 de 24 defectos detectados (22 con los dudosos); 2 y 1 de
  7 anclas. Completar los briefs bajó los defectos graves que citaban el brief de 18 de 21 a 3 de 4,
  pero el revisor sigue sin aprobar ninguna limpia.

### Changed

- **El encargo del revisor vive en un solo fichero**, `.claude/skills/design-review/reference/reviewer-brief.md`:
  lo usan `/design-review verify`, el Paso 6.5.3 de `/implement` y la medición, que guarda su huella y
  la de la rúbrica.
- **`verify.md` §5** fija la regla para que el veredicto pueda bloquear (falsas alarmas del 10 % o
  menos y detección del 80 % o más, con el conjunto dorado), deja el aviso como modo por defecto y dice
  cuándo se repite la medición: al cambiar el modelo del revisor, la rúbrica o el encargo.

### Fixed

- `verify` medía las reglas después de la captura de página completa, y tras esa captura Chrome deja
  de emular el táctil: el área de pulsación se medía con el tamaño de ratón. Ahora mide antes.

### Decisions

- La regla para bloquear se fijó antes de medir (US-130), y la primera medición no la cumple: el
  veredicto de diseño sigue en aviso.
- Con los briefs completos, la falsa alarma ya no es del conjunto: el revisor pone siempre defectos
  medios y la rúbrica solo aprueba sin defectos altos ni medios. La siguiente palanca es la rúbrica.

### Security

- El conjunto es público: sus pantallas solo llevan nombres ficticios y datos públicos o de
  demostración. `check` rechaza correos y teléfonos sin declarar, y también perfiles personales de
  redes y correos en los enlaces, aunque no se vean, porque el revisor lee el HTML entero.
- `freeze` solo deja pasar peticiones de lectura mientras congela: congelar una página no escribe nada
  ni cuenta como visita en la analítica.

### Tests

- `tests/design-golden/` (conjunto, inyectores, congelado, medición, informe, línea base y segunda
  medición) y `tests/design-review/blocking-rule.test.mjs`, en el bloque `hooks` del CI local:
  113 pruebas de Node, 111 pasan y 2 se omiten (necesitan Flutter o el motor del lienzo).

## [6.49.0] - 2026-11-19 — "Cláusula"

US-128 entera: AG-09a escribe el contrato de cada criterio antes de las pruebas de aceptación, y lo
que lo hace obligatorio por defecto es una medición, no una intuición.

### Added

- **El contrato de cada criterio** (UC-12801, #408): `.quality/evidence/<feature>/acceptance/contract.json`
  con las precondiciones (`AC-NN.preN`), las postcondiciones (`AC-NN.postN`) y lo que el criterio no
  define (`undefined`, que puede ir vacío pero se escribe). Formato en `doc/specs/results-json-spec.md`.
  - Módulo puro `server/acceptance_contract.py` con su espejo `lib/acceptance-contract.mjs` y prueba
    de paridad.
  - Tool pura nueva `check_acceptance_contract`: qué criterios no tienen contrato, cuáles lo tienen
    incompleto, qué entradas no valen y, con `results.json`, qué pruebas no citan una `pre` y una
    `post` de su criterio. `validate-results-json.js --check-contract` aplica las mismas reglas.
- **AG-09a lo escribe antes de las pruebas** (Paso 7.5.0 de /implement) y cada prueba cita lo que
  comprueba: etiquetas `@pre:AC-01.pre1 @post:AC-01.post1`, o un comentario `contract:` en los flujos
  de Maestro y los tests de Patrol. Los tres generadores de evidencia llevan las citas a
  `results[].contract` y enseñan el contrato en la tarjeta de cada criterio.
- **Medida `contract_first`**, activa desde 6.49.0 y en «warn» por defecto. Hook nuevo
  `contract-first-guard` (PreToolUse de Write/Edit en `tests/acceptance/`, `test/acceptance/`,
  `e2e/acceptance/` y `.maestro/`) y la misma medida en `e2e-gate` al hacer commit. En «block»
  detienen la escritura o el commit hasta que el contrato está completo; las UC de /fix no se miden.
- **`run_acceptance_check(contract_content)`**: el contrato junto al veredicto de cada criterio, o
  «Sin contrato» y el aviso de un contrato incompleto.
- **La medición que decidió el valor por defecto** (`scripts/contract-eval/`): 50 fallos sembrados en
  5 UC, registrados antes de generar ninguna prueba, y dos brazos × dos pasadas. Con contrato, 94 de
  100 detectados; sin él, 91 de 100; ningún falso positivo. Con más tokens (~9 %) y tiempo (~80 %)
  por UC, y un margen pequeño, la regla fijada antes da el contrato por bueno.

### Changed

- `acceptance.contract: true` en la plantilla: AG-09a escribe el contrato siempre; un proyecto que lo
  ponga a `false` lo salta.

### Fixed

- /implement adjuntaba la evidencia de aceptación con el tipo `acceptance`, que el servidor no acepta
  (`INVALID_EVIDENCE_TYPE`); ahora es `ag09`, con el contrato de cada criterio.

### Security

- `check_acceptance_contract` es pura: solo lee el contrato y los resultados que recibe, sin tablero,
  disco ni identidad. Por eso la plantilla de permisos la deja correr sin preguntar, como las demás tools
  de solo lectura. Tiene topes antes de leer: 512 KB el contrato, 5 MB los resultados, 200 criterios, 50
  condiciones por clase y 2000 caracteres por texto. Un JSON con `NaN`, un anidamiento sin fin o un
  carácter suelto responden `INVALID_CONTRACT` o `INVALID_RESULTS`, nunca un fallo. Tiene su fila en el
  modelo de amenazas.

### Para los proyectos que ya existían

- `contract_first` queda en «warn»: una UC sin contrato pasa a las pruebas y el aviso lo dice. Las UC
  ya empezadas cuentan como anteriores a la regla. Para que bloquee:
  `set_enforcement_mode(measure="contract_first", mode="block")`.
- Si el proyecto no quiere contratos, `acceptance.contract: false` en `.claude/settings.json` y la
  medida en «off».

## [6.48.0] - 2026-11-19 — "Remiendo"

Primera pieza de US-127: un camino ligero para los bugs pequeños, sin PRD ni plan pero con su UC, su
criterio aprobado y una prueba que falla primero.

### Added

- **/fix** (UC-12701, #406), skill nueva (`context: direct`).
  - Antes de tocar el tablero escribe una prueba que reproduce el bug y comprueba que falla por el bug,
    en la carpeta de pruebas normal (nunca en las de aceptación), y también en la rama principal.
  - Crea la UC con un criterio en la historia indicada o en «Arreglos sin PRD» (con `uc_id` explícito,
    `validate_ac_quality` y `update_uc(no_prd_reason=…)`); una persona aprueba el criterio.
  - `start_uc`, rama `fix/UC-XXXX-<slug>`, commit de la prueba sola, el arreglo, el recibo con la prueba
    y los ficheros antes del CI, el visto bueno independiente (evaluador aislado en «agresivo» o en
    FreeForm; una persona en el panel en los demás casos) y `complete_uc(files, repo)`.
  - Sin tablero dice que lo necesita y termina sin error; si el bug no se reproduce con una prueba,
    propone /feedback.
- **`scripts/scope.mjs` de /fix**: cuenta los ficheros del arreglo frente a la rama base sin sus
  pruebas, `.quality/` ni `doc/tracking/`, los clasifica con la regla del radio de impacto (también los
  de carpetas de pruebas: un `spec/openapi.yaml` es un contrato) y para con más de 5 ficheros, un
  contrato de API o una migración de datos; entonces la UC vuelve a pendiente para /prd. Los ficheros
  nuevos sin añadir no cuentan; una `--base` que no existe sale con 2.

### Changed

- **/manual-test con tablero** arregla cada bug de código con /fix (la tabla de bugs lleva UC y PR) y
  no cambia el código si /fix no puede reproducir el bug; sin tablero, como siempre.
- **Hooks**: `uc-lifecycle-guard` mira también las ramas `fix/`; `commit-spec-guard` y
  `checkpoint-freshness-guard` no piden checkpoint a una UC de /fix en su rama `fix/`; `getActiveUC`
  lleva `no_prd_reason`.
- **Extensión**: conoce /fix (27 skills, categoría Pipeline).

### Para los proyectos que ya existían

- No hay medida nueva ni nada que pase a «block». /fix llega con las skills al actualizar; sin
  tablero solo dice que lo necesita.

## [6.47.0] - 2026-11-19 — "Spec viva"

Tercera y última tanda de US-126: el gobierno de cada commit depende de lo que toca, y cada
funcionalidad tiene un documento que dice lo que el sistema hace hoy, aparte de los PRD de cada cambio.

### Added

- **El radio de impacto del cambio** (UC-12606, #402).
  - Hook nuevo `impact-radius-guard` (PreToolUse de `git commit`): clasifica el commit en contrato de
    API, migración de datos, dependencias o código interno por sus ficheros, y lo dice en su mensaje y
    en `.quality/logs/impact-radius.jsonl` con los ficheros de cada clase.
  - Un contrato es openapi, swagger, `.proto`, `schema*.graphql`, `.graphqls` o un cambio en los
    parámetros de una función pública de los ficheros de `impact.signature_globs`. Una migración es lo
    de `migrations/`, `alembic/versions/`, `db/migrate/`, un `.sql` o `schema.prisma`, sin documentación
    ni semillas o datos de prueba fuera de una carpeta de migraciones.
  - Tool nueva `use_enforcement_skip`: el hook gasta la aprobación de una persona en un intento
    concreto (el commit y la huella del contenido que decide la clase).
  - El triaje de /implement pide la aprobación por adelantado para las fases cuyos ficheros son
    contrato o migración (decisión `impact_radius_approval`, «ask» en los cuatro niveles de autopilot).
- **Medida `impact_radius`**, activa desde 6.47.0 y en «warn» por defecto. En «block», un commit de
  contrato o de migración se detiene hasta que una persona lo aprueba con
  `skip_enforcement(measure="impact_radius", uc_id, reason)` desde la sesión principal.
- **Una spec viva por funcionalidad** (UC-12605, #404).
  - `doc/spec/<funcionalidad>.md`: una sección por historia con sus UC cerradas y sus criterios. La
    escribe el hook `app-docs-fragment` al cerrar una UC, junto al PRD de la historia (en el
    orquestador si es multirepo).
  - `complete_uc`, `move_uc` y `add_uc` aceptan `with_behavior_doc` y `behavior_doc_us_ids`, que pone
    el hook, y devuelven `behavior_doc` con la sección de cada historia del PRD y las historias sin nada
    pendiente.
  - Un PRD cuyas historias están todas cerradas (o archivadas) queda marcado como superado, con la
    fecha y el documento que lo sustituye; si una vuelve a tener trabajo (`start_uc`, `import_spec`,
    `add_uc`, `move_uc` fuera de «done»), pierde la marca en cualquier rama.
  - `run_acceptance_check`, `get_e2e_gap_report` y `regenerate_evidence` dejan fuera los PRD superados
    (`superseded_prds`) y leen el documento. /acceptance-check une cada fichero con su marca. Una UC
    pedida sin criterios en lo vigente los toma del PRD superado (`from_superseded_prd`).

### Changed

- **`skip_enforcement`** pasa por el hook `agent-identity`: en `impact_radius` un subagente recibe
  `SUBAGENT_CANNOT_APPROVE` y una llamada sin el contexto de Claude Code, `PERSON_REQUIRED`.
- **El localizador del PRD de una historia** (`find_prd_path`, `lib/prd-locate.mjs`) encuentra
  también los superados: siguen siendo el PRD de sus historias.

### Para los proyectos que ya existían

- **La medida `impact_radius` nace en «warn»**: el hook dice la clase del commit y lo deja seguir.
  Para que detenga los commits de contrato o de migración,
  `set_enforcement_mode(measure="impact_radius", mode="block")`, con el informe de impacto antes.
- **El engine declara sus propios contratos** en `.claude/settings.json` (`impact.signature_globs`:
  `server/tools/*.py`). Un proyecto añade los suyos ahí; se leen de la rama base.
- **Ningún PRD queda superado por actualizar**: la marca solo la pone el hook al cerrar una UC en la
  rama principal del canon, con un servidor 6.47.0. Sin ningún PRD superado, la comprobación de
  aceptación lee exactamente lo de antes.
- **Los hooks** llegan con `specbox hooks update` (o la extensión); un hook anterior no pide el
  documento y el servidor responde como antes.

### Security

- **Una aprobación no se inventa en local** (native): la guarda el tablero con quién, cuándo, por qué
  y desde qué sesión, y se gasta ligada al commit y a la huella del contenido.
- **El documento de comportamiento solo se escribe dentro del repositorio del canon**, sin `..` ni
  enlaces simbólicos, y un `<!--` o `-->` de un criterio va como texto.
- **El hook solo manda `with_behavior_doc` a un servidor que lo conoce** (`/health`, 6.47.0 o
  posterior).

### Tests

- `tests/test_impact_radius.py` y `tests/hooks/impact-radius-guard.test.mjs` (20 casos): formas de la
  orden, opciones de `git commit`, firmas, paridad JS/Python, aprobaciones en native y FreeForm.
- `tests/test_behavior_doc.py` (16) y `tests/hooks/behavior-doc.test.mjs` (17): secciones, marca solo
  en la cabecera, PRD de varias historias, reapertura en cualquier rama, respaldo de los lectores,
  enlaces, paridad con FreeForm y versión del servidor.

## [6.46.0] - 2026-11-19 — "La puerta"

Segunda tanda de US-126: el tablero recuerda qué ficheros cambió cada UC cerrada, y el CI local tiene
una puerta que compara lo que cambia una rama con lo que reclaman sus UC.

### Added

- **Los ficheros de una UC cerrada** (UC-12603, #399).
  - `complete_uc(files, repo)` guarda los ficheros que cambió su PR en `meta.closed_files` y, con
    `repo`, en la lista de ese repositorio. /implement los saca con `gh api …/pulls/<n>/files --paginate`.
  - Si se vuelve a cerrar, se suman. Por encima de 1000 rutas se quedan las más recientes
    (`closed_files_truncated`). `get_uc` los devuelve en `closed_files`.
  - Tool nueva `get_closed_uc_files`: qué UC cerradas del mismo repositorio cambiaron unas rutas, con
    la propuesta de revisar sus criterios. Solo lee.
- **La puerta de desviación** (UC-12602, #401).
  - Orden nueva `specbox drift` y tool `get_drift_report`, que solo lee. Cada fichero que cambia la rama
    sale con la UC que lo reclama, por la línea `Ficheros:` de su plan o por los recibos de sus
    criterios, o «sin UC».
  - Nombra las dependencias que la rama añade y el plan no declara en «## Dependencias nuevas»
    (`package.json`, `pyproject.toml` con extras y Poetry, `pubspec.yaml`, `go.mod`).
  - Lista las exclusiones del proyecto (`drift.exclude`) y las UC cerradas que el cambio toca.
  - El CI local la ejecuta en el bloque `desviacion`, y su resultado sale en el resumen.
- **Medida `drift_gate`**, activa desde 6.46.0 y en «warn» por defecto. En «block», la orden termina con
  1 si hay un fichero sin UC o una dependencia sin declarar.

### Changed

- **`complete_uc` y `move_uc` a «done»** avisan cuando la UC se cierra sin su lista de ficheros
  (`closed_files_missing`).
- **Las lecturas de tablero entero** no llevan la lista (`_LIGHT_META`, y el hook `freeform-fragment`
  tampoco la manda en el contexto). Se lee con `list_done_ucs`.

### Para los proyectos que ya existían

- **La medida `drift_gate` nace en «warn»**: la puerta enseña el informe y el CI sigue. Para que detenga
  la rama, `set_enforcement_mode(measure="drift_gate", mode="block")`, con el informe de impacto antes.
- **Las UC cerradas antes de 6.46.0 no avisan** hasta tener su lista: se cuentan en
  `closed_without_files`.
- **Una rama cuyas UC tienen plan anterior al contrato** y no reclaman nada queda «sin comprobar», como
  aviso y nunca en verde. Los planes nuevos de /plan traen las líneas `Ficheros:`.
- **La configuración `drift`** (exclusiones y prefijos de rama) se lee de la rama base: un cambio vale
  cuando llega a main.
- **Trello y Plane** no guardan la lista (`closed_files_not_stored`), y en esos tableros la puerta solo
  avisa.

### Security

- **Una exclusión no puede colgar el servidor compartido**: los globs se comparan en tiempo lineal, con
  un tope de trabajo por llamada (`EXCLUDE_TOO_COSTLY`, que en «block» falla) y hasta 20 comodines.
- **Una rama no afloja su propia puerta**: las exclusiones y los prefijos salen de la rama base, y en
  «block» fallan una rama de más de 20 000 ficheros o una ruta de más de 1024 caracteres.

### Tests

- `tests/test_closed_files.py` y `tests/test_drift_gate.py` (21 casos). Cubren native y FreeForm, PR
  en dos repositorios, recortes, globs patológicos, UC inventadas, cerradas o de plan viejo, y planes
  de otra UC.
- `packages/specbox-cli/test/drift.test.mjs` (10). Cubren satélite, prefijos, configuración de la base,
  rutas con tildes, rutas largas y «block».

## [6.45.0] - 2026-11-19 — "Hilo conductor"

Primera tanda de US-126: el plan relaciona cada fase con sus criterios y sus ficheros, el recibo de un
criterio dice qué ficheros lo implementan y qué prueba lo comprueba, y al cerrar lo hecho se compara
con el plan y cada criterio se juzga por su prueba.

### Added

- **El contrato del plan** (UC-12604, #397).
  - Cada fase de un plan de /plan lleva una línea `Criterios:` (los AC que cubre) y otra `Ficheros:` (los que
    espera tocar). El plan lleva además una sección `## Dependencias nuevas`.
  - `server/plan_contract.py` lo lee. Lo que va en un bloque de código es un ejemplo y no cuenta.
    `contract_version` es 1 si alguna línea `Criterios:` nombra un criterio, y 0 en un plan anterior,
    que no se adivina.
  - Tool nueva `check_plan_contract`: devuelve `uncovered` (criterios sin fase), `incomplete_phases`
    (fases sin sus dos líneas), `unattributed` (criterios sin su UC en un plan de varias) y `ok`.
    /plan la llama antes de entregar y /implement al empezar (Paso 0.4d).
- **El recibo de un criterio dice sus ficheros, su prueba y su fase** (UC-12604, #397): `files` (hasta
  50 rutas relativas de hasta 200 caracteres), `test` y `phase`. `get_uc` los devuelve en cada criterio,
  y aparte, en `plan_files`, los ficheros que el plan espera en su fase.
- **Al cerrar, lo hecho se compara con el plan** (UC-12601, #398).
  - `aggregate_phase_outputs(plan_content)` compara cada línea de `phase_outputs.jsonl` que trae
    `plan_phase` (campo nuevo: la «Fase N» del plan) con esa fase. Empareja por número, no por
    posición.
  - El bloque de cada fase lista lo que sobra y lo que falta: hasta 50 de cada, con el total.
  - `plan_comparison` da lo hecho frente a las fases ejecutadas.
  - Sin comparación, el motivo verdadero, que no cuenta como desviación.
- **Cada criterio, por su prueba** (UC-12601, #398).
  - Con `results_content`, `run_acceptance_check` juzga cada criterio por las pruebas que llevan su
    etiqueta: FAIL falla, SKIP no da resultado y sin prueba sale «Sin prueba». Manda la ejecución más
    reciente.
  - Un `results.json` que no se entiende es `INVALID_RESULTS`.

### Changed

- **Trello y Plane guardan el recibo entero** en el comentario del criterio, en un bloque
  ` · recibo {…}` en JSON que se valida al leerlo. El comentario de un lote se reparte en varios si pasa
  de 15 000 caracteres.
- **Plane deshace el escape HTML de sus comentarios** al leerlos: vuelven el recibo y los enlaces
  `<https://…>`, que antes se perdían.
- **El lector de criterios del PRD**:
  - salta las secciones «Implementation Status»;
  - lee los ids enteros (`AC-02.1.1` no es AC-02);
  - no repite una sección que se vuelve a abrir;
  - toma las UC de una historia de sus encabezados, listas o tablas (`MGR-US-20` nombra US-20).
- **`regenerate_evidence`** pasa el `results.json` de cada UC y dice por qué queda pendiente.
- **Spec-Code Sync vuelve a comparar con el plan**: se retira la nota de UC-12204.

### Para los proyectos que ya existían

- **Los planes anteriores siguen funcionando** (contrato 0): /implement trabaja igual y su informe dice
  que el plan no relaciona fases y criterios. Los planes nuevos de /plan traen las líneas.
- **Los recibos de siempre no cambian**: los campos nuevos solo aparecen si llegan.
- **`plan_phase` es opcional**: sin él, la fase dice «Comparación no disponible» y por qué.
- **`run_acceptance_check` sin `results_content`** busca el id en el código como antes y lo avisa en
  `note`. Si no hay `results.json`, se omite el campo: un texto vacío es un fichero vacío.
- **Los hooks llegan con la plantilla** (`specbox hooks update`).

### Security

- **El recibo de Trello y Plane se valida al leerlo**: un texto que imite el bloque no se toma por un
  recibo si no es el JSON que escribe el engine.

### Tests

- `tests/test_plan_contract.py` (23) y `tests/test_plan_comparison.py` (14). Cubren planes reales con
  ejemplos, listas, casillas, rangos y varias UC, recibos en comentarios de Trello y de Plane simulado,
  y `results.json` rotos, vacíos o con varias ejecuciones.
- Los 109 planes reales del orquestador y de los satélites se leen como contrato 0, y 265 UC del
  orquestador se leen sin diferencias.

## [6.44.0] - 2026-11-19 — "Visto previo"

Segunda y última tanda de US-125: una persona aprueba los criterios de una UC antes de implementarla,
y cualquier cambio en ellos pide una aprobación nueva.

### Added

- **Aprobar los criterios antes de implementar** (UC-12502, #395) — tool nueva `approve_criteria`
  (`uc_ids` o `us_id`).
  - Guarda la huella de los criterios vigentes (id y texto, `server/approval.py`) con quién y cuándo.
  - La llama la sesión que habla con la persona; un subagente no puede (`SUBAGENT_CANNOT_APPROVE`,
    con la identidad que pone el hook `agent-identity`).
  - Reescribir un criterio, añadir uno o retirarlo cambia la huella: la UC queda «stale» hasta otra
    aprobación.
  - `get_uc` devuelve `criteria_approval` (`approved`, `stale` o `none`).
- **Medida `ac_approval`** (activa desde 6.44.0).
  - En «block», `start_uc` responde `AC_NOT_APPROVED` y no reserva la UC.
  - En «block», `find_next_uc` no propone UC sin aprobar (`NO_APPROVED_UC`, salvo
    `include_unapproved=True`).
  - En «warn», `start_uc` arranca con aviso y `find_next_uc` propone primero las aprobadas.
  - Una UC abierta cuando la medida pasó a «block» cuenta como «aprobada por migración».
  - El informe de impacto la mide.
- **/prd pide la aprobación** al terminar de sembrar (paso 3.5): una pregunta por PRD con la
  `decision_key` nueva `criteria_approval`, «ask» en los cuatro niveles de autopilot. /implement se
  detiene ante `AC_NOT_APPROVED` y nunca aprueba.
- Migración **0040** (`uc_criteria_approvals`), con su copia en `supabase/migrations`.

### Changed

- **Los hooks `agent-identity` y `freeform-fragment` cubren `approve_criteria`**. En FreeForm la
  aprobación queda en `meta.criteria_approval` de la UC, con el nombre de git (`approved_by`), y
  `find_next_uc` recibe la política del tablero.
- **Las migraciones de backend y el espejo dual llevan la aprobación** con su autor y su fecha.

### Para los proyectos que ya existían

- **`ac_approval` empieza en «warn»** en todos los tableros, nuevos y existentes.
  - `start_uc` arranca como siempre, con un aviso mientras los criterios no estén aprobados.
  - `find_next_uc` propone primero las UC aprobadas.
  - Para que detenga el trabajo, quien administra el proyecto ejecuta
    `set_enforcement_mode(measure="ac_approval", mode="block")`, que primero enseña el informe de
    impacto. Las UC abiertas en ese momento cuentan como «aprobadas por migración» mientras sus
    criterios no cambien.
- **Trello y Plane no aplican la medida**: no tienen dónde guardar la aprobación
  (`approve_criteria` responde `APPROVAL_NOT_SUPPORTED`).
- **Los hooks llegan con la plantilla.** Hasta actualizar los del proyecto (`specbox hooks update`),
  `agent-identity` no cubre `approve_criteria` y nada distingue a un subagente.
- **Quién puede aprobar**: en native, cualquier miembro del proyecto. Que sea una persona y no el
  autopilot lo pide la skill (/prd pregunta siempre); el servidor solo rechaza a un subagente.
- **Self-hosted**: aplica la migración 0040 de `supabase/migrations` en tu base antes de desplegar
  esta versión. En el MCP alojado ya está aplicada.

### Security

- **El contexto de quien aprueba no lo declara el modelo**: lo pone el hook `agent-identity` con lo
  que Claude Code da a los hooks.
- **La tabla nueva está cerrada a los roles públicos**, con seguridad por filas y la política
  restrictiva del board.

### Tests

- `tests/test_criteria_approval.py`: 16 pruebas en FreeForm y en Postgres. Cubren la huella, los
  estados, el arranque en «warn» y «block», la UC anterior a la regla con descripción, más de 25
  candidatas, Trello y Plane, y la migración de FreeForm a native.
- Pruebas de arranque, aislamiento por tenant e informe de impacto adaptadas.
- Revisión aislada en dos rondas.

## [6.43.0] - 2026-11-19 — "Para siempre"

Primera tanda de US-125: un criterio conserva su id para siempre, el que se retira sigue visible con
su motivo y `import_spec` ya no reescribe en silencio una UC que existe.

### Added

- **Retirar un criterio en vez de borrarlo** (UC-12501, #393) — `delete_ac` retira el criterio con un
  motivo obligatorio (10 a 500 caracteres) y no renumera los demás: retirar AC-03 de AC-01 a AC-05
  deja AC-04 y AC-05 con su id, su veredicto y sus recibos. El retirado queda con su texto, el
  motivo, la fecha y quién, y `get_uc` lo devuelve aparte, en `retired_criteria`.
- **Un id retirado no se vuelve a usar** — `add_ac` toma el siguiente id contando los retirados (si
  se retira AC-05, el nuevo es AC-06). En native, el trigger de la migración 0039 rechaza reutilizarlo
  lo escriba quien lo escriba.
- **`import_spec` con `on_existing_uc`** — por defecto (`"report"`) no toca una UC que ya existe y
  la devuelve en `warnings` con `uc_exists` y la diferencia:
  - `name` y los campos que cambian;
  - los criterios que la spec añade, los vigentes que no trae y los que coinciden con uno retirado;
  - las `verification` que cambian.

  Con `"apply"` actualiza la UC, empareja los criterios por texto (los que coinciden conservan su
  id), añade los nuevos con el siguiente id libre y nunca reescribe ni retira uno.
- Migración **0039** (`acceptance_criteria_retired` y sus triggers), con su copia en
  `supabase/migrations`.

### Changed

- **`delete_ac` responde con `retired_ac_id`**, el motivo y el retirado; ya no hay `renumbered_acs`.
  Sin motivo responde `REASON_REQUIRED` y no retira nada.
- **`mark_ac`, `mark_ac_batch`, `update_ac` y `update_ac_batch` responden `AC_RETIRED`** ante un
  criterio retirado, con su motivo.
- **Retirar un criterio no interno anula la aceptación humana de la UC**, como ya pasaba al crear o
  desmarcar uno (migración 0039, misma función que 0029).
- **Las migraciones de backend llevan los retirados** entre native y FreeForm. El envoltorio dual une
  los del primario y los del espejo.
- **El validador de la spec ya no modifica el diccionario que recibe**: una segunda `import_spec` con
  la misma spec perdía las `verification`.
- `/prd`, `/stripe-standard` y `/stripe-connect` explican cuándo volver a sembrar con
  `on_existing_uc="apply"`.

### Para los proyectos que ya existían

- **Volver a sembrar ya no actualiza las UC que existen.** `import_spec` sin opción crea las UC
  nuevas y deja las existentes como estaban, con un aviso `uc_exists` por cada una. Quien resembraba
  para actualizar criterios o nombres repite con `on_existing_uc="apply"` después de revisar la
  diferencia. Para reescribir o retirar un criterio: `update_ac` o `delete_ac`.
- **`delete_ac` pide un motivo.** Las llamadas sin él responden `REASON_REQUIRED`.
- **Los totales no cambian.** La migración 0039 solo crea una tabla y dos triggers: no mueve ninguna
  fila. El panel, el portal, la app y el site siguen contando los criterios vigentes.
- **Trello y Plane** dejan de renumerar, pero no guardan el retirado: lo borran
  (`retired_not_stored`) y el id del retirado más alto puede reutilizarse.
- **Self-hosted**: aplica la migración 0039 de `supabase/migrations` en tu base antes de desplegar
  esta versión: `add_ac` e `import_spec` la usan. En el MCP alojado ya está aplicada.

### Security

- **La tabla nueva está cerrada a los roles públicos**, con seguridad por filas y la política
  restrictiva del board, como el resto (0024).

### Tests

- `tests/test_retired_criteria.py` (13, Postgres y FreeForm), prueba del hook `freeform-fragment`
  con dos retiradas a la vez y pruebas de `import_spec` adaptadas. Revisión aislada en dos rondas: la
  primera devolvió la UC por dos defectos que perdían criterios; la segunda la aceptó.

## [6.42.0] - 2026-11-18 — "Otra mirada"

Segunda y última tanda de US-124: quien implementa una UC no le da el visto bueno, y el tablero mide lo
que cuesta cada UC y cuánto tarda su revisión.

### Added

- **Revisión independiente antes de fusionar** (UC-12402, #387) — medida `independent_review`. La UC
  necesita el visto bueno de alguien que no la implementó:
  - una persona que la acepta en el panel, en cualquier nivel de autopilot;
  - en autopilot «agresivo», y en FreeForm (sin panel), el veredicto «aceptada» de un evaluador
    aislado (subagente AG-09b) en otro contexto.
  - Una devolución posterior la detiene. El hook `merge-guard` la aplica antes de `gh pr merge`
    (`lib/independent-review.mjs`; una prueba la compara con `server/review.py`).
- **Tool nueva `record_review_verdict`** — «accepted» o «returned», con un motivo de 10 a 500
  caracteres para devolver; rechaza datos sensibles en el motivo. `start_uc` guarda quién implementó
  la UC (developer, sesión y agente de Claude Code) y el tablero rechaza un veredicto del mismo
  contexto (`SAME_AGENT_VERDICT`). `get_uc` devuelve `implementer` y `review_verdicts`.
- **Hook nuevo `agent-identity`** — pone en `start_uc` y `record_review_verdict` la sesión y el agente
  que da Claude Code a los hooks, en lugar de lo que diga el modelo. Sin el hook, un veredicto se
  guarda pero no cuenta como independiente.
- **Coste real de cada UC en tokens** (UC-12403, #390) — hook nuevo `uc-usage` (`Stop`,
  `SubagentStop` y antes de `complete_uc`) y tool `report_uc_usage`:
  - el hook lee la transcripción de la sesión y la de cada subagente desde su cursor;
  - suma `message.usage` contando cada respuesta una vez, solo desde que empezó la UC activa;
  - lo envía en segundo plano, y el cursor solo avanza si el tablero lo acepta.
- **`get_project_kpis` añade tiempo de revisión y tokens** (UC-12403, #390, #391):
  - `review_time_p50` y `review_time_p90` van de la entrada en revisión a la aceptación o la
    devolución de una persona, o a la vuelta a trabajo;
  - `tokens` da p50 y p90 por UC y por criterio, y las 20 UC más recientes;
  - una UC sin dato real lleva `estimated: true`.
- Migraciones **0036** (`uc_review_verdicts`), **0037** (`voided_at`) y **0038** (`uc_usage`), con su
  copia en `supabase/migrations`.

### Changed

- **La aceptación de una persona vale ya en revisión** (0036). Se anula al volver a trabajo o al
  reabrir una UC hecha, no al pasar de revisión a hecha. Es lo que permite aceptar antes de fusionar
  desde el panel (UC-12404, panel v0.28.0 «Visto bueno»).
- **Un veredicto caduca cuando la UC vuelve a trabajo** (#388, migración 0037). Ocurre desde
  revisión o hecha, igual que la aceptación: lo revisado tiene que ser lo que se fusiona.
- **El «aceptada» de una persona solo cuenta mientras su aceptación sigue en pie** (#389). Si se
  retira, vuelve a mandar lo anterior.
- `/implement` pide el veredicto de un evaluador aislado antes de fusionar (paso 8.5.1c).

### Para los proyectos que ya existían

- **`independent_review` empieza en «warn»** en todos los tableros, nuevos y existentes: avisa y no
  detiene nada. Para que detenga la fusión, quien administra el proyecto ejecuta
  `set_enforcement_mode(measure="independent_review", mode="block")`, que primero enseña el informe
  de impacto. Una UC abierta antes de ese momento solo recibe aviso.
- **Los hooks nuevos llegan con la plantilla.** Hasta actualizar los hooks del proyecto
  (`specbox hooks update`):
  - `agent-identity`, `merge-guard` y `uc-usage` no están, y la fusión sigue como antes;
  - un veredicto registrado sin `agent-identity` no cuenta como independiente;
  - no se mide el coste en tokens.
- **Las UC empezadas antes de esta versión no tienen implementador.** Para ellas solo un subagente
  cuenta como contexto independiente.
- **Tokens**: solo native. Las UC anteriores no tienen dato real y salen «estimado».
- **Self-hosted**: aplica en tu base las migraciones 0036, 0037 y 0038 de `supabase/migrations`, como
  cada migración del board, antes de desplegar esta versión: `get_project_kpis` y los veredictos las
  usan. En el MCP alojado ya están aplicadas.

### Security

- **El contexto de quien revisa no lo declara el modelo.** Lo pone el hook `agent-identity` con lo
  que Claude Code da a los hooks; un veredicto del mismo contexto que implementó se rechaza.
- **Solo cifras en el coste.** `report_uc_usage` rechaza todo lo que no sea un entero o un
  identificador corto, la tabla `uc_usage` no tiene columnas de texto y el hook nunca envía texto de
  la conversación.
- **Las tablas nuevas están cerradas a los roles públicos**, con seguridad por filas y la política
  restrictiva de denegación, como el resto del board.

### Tests

- `tests/test_independent_review.py`: la regla, la paridad con el hook, FreeForm y native con
  Postgres, incluidas la caducidad y la aceptación retirada.
- `tests/test_uc_usage.py`: 8 pruebas, Postgres incluido.
- `tests/hooks/merge-guard.test.mjs`, `tests/hooks/agent-identity.test.mjs` y
  `tests/hooks/uc-usage.test.mjs` (10).
- `uc_review_verdicts` y `uc_usage` entran en las tablas del board que se comprueban cerradas.

## [6.41.0] - 2026-11-18 — "Con recibo"

Primera tanda de US-124: «hecho» significa lo mismo para quien implementa y para quien revisa. Una UC
solo se cierra, y su PR solo se fusiona, con cada criterio hecho y con un recibo que pasa.

### Added

- **`complete_uc` exige cada criterio con evidencia que pasa** (UC-12401, #385) — medida
  `closing_evidence`. Un criterio está demostrado si está hecho y tiene al menos un recibo con
  `passed: true`; cuentan todos los criterios, también los internos.
  - En «block», `complete_uc` devuelve `AC_WITHOUT_PASSING_EVIDENCE` con cada criterio y su motivo
    (`not_done`, `no_evidence`, `failing_evidence`); la UC queda en su estado y con su reserva.
  - En «warn», cierra y la respuesta lleva `enforcement_warnings` con esos criterios.
  - Una UC empezada antes de que la medida pasara a «block» cierra con aviso; un salto con
    `skip_enforcement` y motivo deja cerrar una vez. Bloqueos y correcciones quedan en el tablero.
- **Hook nuevo `merge-guard`** (UC-12401) — antes de `gh pr merge` aplica la misma regla a la UC activa
  (`lib/closing-evidence.mjs`; una prueba la compara con la del servidor). En «warn» avisa; en «block»
  detiene la fusión con cada criterio sin demostrar.
- **FreeForm guarda veredicto y recibos de cada criterio** en `items.json` (UC-12401 AC-05), como
  native, con quién lo marcó: `mark_ac` y `mark_ac_batch` aceptan `marked_by`, que el hook
  `freeform-fragment` pone con el nombre de git. Así los recibos también se ven con el MCP remoto.

### Changed

- **/implement marca los criterios y pasa la UC a revisión antes de fusionar** (paso 8.5.1b, antes
  8.5.4). Una prueba de aceptación que falla se marca con `passed: false` y el autopilot para antes
  de la fusión, con el criterio que falla en el informe; la skill ya no dice «NO bloquear aquí».
- `freeform-fragment` pasa la política a `complete_uc` y guarda lo que devuelve, como con `start_uc`.
- En FreeForm, reescribir el texto de un criterio hecho deja su veredicto en «no pasa», como el
  trigger de native.

### Para los proyectos que ya existían

- **`closing_evidence` empieza en «warn»** en todos los tableros, nuevos y existentes: avisa y no
  detiene nada. Para que detenga el cierre y la fusión, quien administra el proyecto:
  `set_enforcement_mode(measure="closing_evidence", mode="block")`, que primero enseña el informe de
  impacto. Una UC empezada antes de ese momento cierra con aviso.
- **Las UC que ya están cerradas no se revalidan.** Las que se marcaron antes de los recibos por
  criterio (US-56) tienen criterios sin recibo; solo cuentan si se vuelven a abrir.
- **FreeForm**: los criterios marcados antes de esta versión tienen su recibo en los comentarios de la
  UC; `complete_uc` los sigue leyendo de ahí. Con el MCP remoto, que no ve esos comentarios, un
  criterio así cuenta solo por «hecho» en el informe de impacto.
- **No hay tipo de recibo nuevo.** Una nota escrita (un criterio comprobado a mano) es el recibo de
  texto libre de siempre; el panel, el portal y la app lo enseñan sin cambios.
- El hook `merge-guard` llega con la plantilla; hasta actualizar los hooks del proyecto
  (`specbox hooks update`), la fusión sigue como antes y solo `complete_uc` aplica la medida.

### Security

- **Lo que se fusiona y se cierra está demostrado** — `complete_uc` y `merge-guard` comprueban los
  recibos en el servidor o en el tablero, no en lo que dice el agente; `merge-guard` solo lee (`get_uc`
  con la identidad del dispositivo, o `items.json`) y, sin datos, no detiene nada.
- **El autor de un recibo de FreeForm es un nombre, no texto libre** — `marked_by` se recorta a 100
  caracteres en una línea, y en native se ignora: firma siempre el developer de la sesión.

### Tests

- `tests/test_closing_evidence.py` (18, dos contra Postgres), `tests/hooks/merge-guard.test.mjs` (7),
  la paridad de la regla entre el servidor y el hook, y los escenarios de `merge-guard` en
  `hook-channels` y de `complete_uc` y `mark_ac` en `freeform-fragment`.

## [6.40.0] - 2026-11-18 — "Por escrito"

Segunda y última tanda de US-123: la spec dice más y lo deja escrito junto a ella. Cada criterio dice cómo se
comprueba, cada historia dice qué queda fuera, y el PRD separa el qué del cómo y guarda las alternativas que se
descartaron. Todo avisa; nada detiene el trabajo.

### Added

- **Cada criterio dice cómo se comprueba** (UC-12307, #380) — campo `verification`: `automated_test`,
  `manual_test`, `review` o `measurement`.
  - Entra por `import_spec` (`{text, verification}`), `add_ac`, `add_uc`, `update_ac` y `update_ac_batch`; un
    valor que no es de los cuatro devuelve `INVALID_VERIFICATION`. `get_uc` lo devuelve en cada criterio.
  - Native y FreeForm lo guardan en el `meta` del criterio. Reimportar pone la forma de comprobación en un
    criterio que ya existía sin reescribir su texto ni dejarlo pendiente.
  - `validate_ac_quality` avisa `no_verification` en un criterio que no la dice; el aviso no cuenta para el
    umbral. /prd la decide para cada criterio antes de sembrarlo (Paso 2.5.1b).
- **Cada historia dice qué queda fuera** (UC-12306, #381) — `import_spec` acepta `exclusions` por historia (la
  sección «No incluye» del PRD); `get_us` las devuelve.
  - Una historia que termina sin exclusiones se crea igual y sale en `warnings` con `no_exclusions`.
  - `update_us(exclusions=[...])` las pone o las quita sin reimportar; reimportar sin `exclusions` conserva las
    que había.
  - Las plantillas del PRD ganan «Casos límite», con cada caso y su comportamiento esperado.
- **El PRD dice qué; el plan, cómo** (UC-12304, #382) — formato 2 del PRD, con la marca
  `<!-- @specbox:prd format="2" -->` bajo el título.
  - Las plantillas dejan «Stack técnico» y «Archivos principales» para el plan y ganan «Restricciones de
    implementación (opcional, de este cambio)», la única sección donde el PRD nombra ficheros.
  - Tool nueva `check_prd_format(prd_content)`, pura: la versión de formato y los avisos
    `paths_outside_restrictions` (con línea, sección y rutas) y `missing_pending_section`. /prd la llama al
    escribir el PRD (Paso 2.6) y /plan antes de planificar (Paso 0.5); /implement lee los dos formatos igual.
- **Las alternativas descartadas quedan junto a la spec** (UC-12303, #383) — las plantillas ganan «Alternativas
  descartadas» (opción, motivo y quién la descartó, o «Ninguna»); /prd pregunta por ellas, también las del
  discovery, y `check_prd_format` avisa `missing_alternatives` si falta la sección.

### Fixed

- **La guía de redacción para el cliente ya no se copia en cada PRD** (UC-12304) — la «Regla de redacción
  cara-al-cliente» estaba dentro del bloque de la plantilla Spec-Driven, así que acababa en cada PRD generado con
  sus ejemplos de rutas. Ahora va justo después de la plantilla, como guía del agente.

### Para los proyectos que ya existían

- **Los criterios que ya existían no reciben `no_verification`.** El aviso solo sale en criterios creados o
  reescritos desde esta versión (sello de reglas 3); para añadir la forma de comprobación a uno anterior:
  `update_ac(verification=…)` o `update_ac_batch`.
- **`no_exclusions` es solo un aviso**: una historia sin exclusiones se crea igual que antes. Para corregirlo:
  `update_us(exclusions=[...])`.
- **Los PRD que ya existían no cambian ni avisan.** Un PRD sin la marca de formato es de formato 1:
  `check_prd_format` devuelve `format_version: 1` sin avisos, y /plan y /implement lo leen como siempre. Los PRD
  nuevos salen de las plantillas con la marca.
- En Trello y Plane, `verification` y `exclusions` no se guardan: la respuesta lo dice con
  `verification_not_stored` y `exclusions_not_stored`.
- No hay medidas nuevas: `spec_quality` y `pending_decisions` siguen en el modo que tenga cada tablero.

### Security

- **`check_prd_format` no añade superficie** — recibe el texto del PRD en la llamada y no lee el tablero ni el
  disco ni guarda nada; la plantilla de permisos la pone entre las de solo lectura.
- **Una tool solo escribe la forma de comprobación de un criterio** — los backends aceptan de las tools solo las
  claves de `AC_META_KEYS` (`verification`); el sello de reglas, los recibos y el veredicto los sigue escribiendo
  únicamente el propio backend.

### Tests

- `tests/test_ac_verification.py` (14, uno contra Postgres), `tests/test_us_exclusions.py` (8, uno contra
  Postgres), `tests/test_prd_format.py` (15: las tres plantillas pasan su propia comprobación;
  `find_prd_path`, `append_implementation_status`, `prd-locate.mjs` y `write_implementation_status` con los dos
  formatos) y `tests/test_prd_alternatives.py` (5).

## [6.39.0] - 2026-11-18 — "Umbral"

Primera tanda de US-123: la calidad de la spec se comprueba en la puerta de la UC. `start_uc` mide los criterios
contra un umbral del proyecto y busca lo que falta por decidir antes de reservar la UC; con la medida en «block»,
una spec que no llega no arranca. Los criterios ganan dos reglas nuevas (lenguaje normativo y límites con cifra),
que solo se aplican a los criterios escritos o cambiados desde esta versión.

### Added

- **`start_uc` comprueba la calidad de la spec antes de reservar** (UC-12301, #376) — medida `spec_quality`.
  Antes de reservar (native) o de mover (FreeForm), y solo al arrancar desde backlog o user_stories:
  - en «block», una UC sin criterios o con menos criterios buenos que el umbral devuelve
    `AC_QUALITY_BELOW_THRESHOLD` con cada criterio y su motivo; la UC no se reserva y sigue en su estado;
  - en «warn», arranca y la respuesta lleva el aviso;
  - una UC anterior a la regla, o con un salto pedido con `skip_enforcement`, arranca.
  - Umbral por proyecto (1,0 por defecto): `set_enforcement_mode(measure="spec_quality", threshold=0.8)`;
    `get_enforcement_policy` lo enseña.
  - Cada bloqueo, y el arranque que lo corrige, queda en el tablero (`audit_log` en native;
    `.quality/enforcement_events.jsonl` en FreeForm, escrito por el hook `freeform-fragment`).
- **Lo que falta por decidir queda marcado y detiene el arranque** (UC-12305, #377) — medida `pending_decisions`.
  Una marca `[POR DECIDIR: …]` en el nombre, la descripción o un criterio de la UC:
  - en «block», `start_uc` devuelve `PENDING_DECISIONS` con cada marca y no reserva;
  - en «warn», arranca y las enseña.
  - Lo citado entre comillas invertidas o angulares no cuenta, y una marca de la descripción que repite la de un
    criterio cuenta una vez.
  - Las tres plantillas de PRD y la del plan ganan la sección «Pendiente de decidir».
- **`import_spec` y `add_ac` devuelven `spec_gate`** (UC-12301, UC-12305) — por cada UC que tocan, el resultado
  del gate y sus marcas pendientes, para corregir antes de llegar a `start_uc`.
- **Reglas versión 2 de los criterios** (UC-12302, #378) — dejan el criterio en `failed`:
  - `weak_modal`: «debería», «en lo posible», «should», «may», o «intenta» + infinitivo sin otro resultado;
  - `no_threshold`: un límite dicho con un calificativo y sin cifra («rápido», «pocos segundos»).
  - Y avisa (`threshold_without_condition`) de una cifra de rendimiento sin red, volumen ni dispositivo.
  - Lo citado entre comillas no cuenta.
- **Sello por criterio** (UC-12302) — native y FreeForm guardan qué reglas se aplicaron al crear un criterio o
  cambiar su texto (no si el texto es el mismo). Un criterio sin sello se juzga con las reglas de antes, y
  `validate_ac_quality` enseña en `predates_rule` lo que las nuevas le dirían, sin contar para el umbral.

### Fixed

- **Una UC sin criterios ya no pasa el gate** (UC-12301) — `validate_ac_quality` la contaba con `pass_rate` 1,0;
  ahora es 0.
- **La documentación dice dónde y cuándo se impone el gate** (UC-12301) — `/prd`, `/implement`, quickstart,
  CLAUDE.md y `rules/GLOBAL_RULES.md`: el gate avisa en `/prd` y lo impone `start_uc` con la medida en «block».
  Se quita la nota de UC-12201 («se impondrá más adelante»), y `tests/test_doc_promises.py` lo vigila.
- **`/implement` para si falta el triaje** (UC-12305) — antes de `start_uc` y de crear la rama; se quita la nota
  de degradación.

### Para los proyectos que ya existían

- **`spec_quality` y `pending_decisions` empiezan en «warn»** en todos los tableros, nuevos y existentes: avisan
  y no detienen nada. Para que detengan el arranque, quien administra el proyecto:
  `set_enforcement_mode(measure="spec_quality", mode="block")` o
  `set_enforcement_mode(measure="pending_decisions", mode="block")`, que primero enseña el informe de impacto. Las
  UC abiertas y sin cambios cuando la medida pasa a «block» quedan como anteriores a la regla y arrancan.
- **Los criterios que ya existían no cambian de veredicto.** Las reglas nuevas solo se aplican a los criterios
  creados o reescritos desde esta versión. Medido en los 1.835 criterios del tablero del orquestador: ninguno
  cambia de veredicto y 4 reciben el aviso de condición.
- En Trello y Plane las dos medidas se quedan en «warn» (el tope de esos backends).

### Security

- **El gate lo decide el servidor, antes de tocar el tablero** — `start_uc` comprueba las dos medidas antes de
  reservar (en native, después de identificar a quien llama): un cliente con skills anteriores no se lo salta, y un
  arranque detenido no deja reserva ni UC movida.
- **Un salto vale para un arranque** — se gasta con la fila del proyecto bloqueada, así que dos `start_uc` a la vez
  no aprovechan el mismo salto.
- **Los eventos de bloqueo guardan la medida y la UC, no la spec** — ni el texto de los criterios ni las marcas
  pendientes pasan al registro de auditoría.

### Tests

- `tests/test_spec_gate_start_uc.py` (16, 3 contra Postgres y una de tiempo), `tests/test_pending_decisions.py`
  (14), `tests/test_spec_rules_v2.py` (20) y `tests/hooks/freeform-fragment.test.mjs` (arranque bloqueado y salto
  gastado en FreeForm).
- `tests/test_doc_promises.py`: un documento que dice que el gate bloquea dice también `start_uc` y «block»; cada
  elemento de lista es una afirmación propia.

## [6.38.1] - 2026-11-18 — "Sin atascos"

Dos arreglos encontrados el mismo día de la 6.38.0: la copia del engine que gestiona la extensión se había quedado
en la 6.34.0, y la búsqueda del PRD del hook nuevo no veía todos los PRD del orquestador.

### Fixed

- **La copia gestionada del engine vuelve a actualizarse** (UC-1405, #373) — al reconstruirse, la extensión hacía
  `npm install` dentro de `~/.specbox/specbox-engine` y npm corregía la licencia del `package-lock.json` versionado
  (decía MIT; `package.json`, FSL-1.1-ALv2 desde la 6.30.0). La copia quedaba con un cambio local y cada
  actualización posterior fallaba al pasar a la etiqueta nueva: la extensión avisaba y seguía con la copia de la
  6.34.0, de la que salen las skills y los hooks. Ahora:
  - la reconstrucción instala con `npm ci` (si no puede, sin lock) y nunca reescribe el `package-lock.json`;
  - el `package-lock.json` versionado lleva la licencia de `package.json`, y una prueba lo comprueba;
  - antes de cambiar de versión, la extensión restaura ese fichero, así que una copia ya atascada pasa a la versión
    nueva; cualquier otro cambio local bloquea la actualización y el aviso nombra los ficheros y cómo seguir.
- **`prd-sync-guard` encuentra los PRD con nombre propio en su carpeta** (UC-12219, #374) — la búsqueda (servidor y
  hook, en paridad) acepta `doc/prd/<carpeta>/PRD.md` y `<carpeta>_prd.md`, devuelve el nombre que el fichero tiene
  en disco (un disco que no distingue mayúsculas también «encontraba» `PRD.md` al pedir `prd.md`) y prefiere el PRD
  que define la historia —un encabezado o una línea `>` la nombra— al que solo la cita.

### Para los proyectos que ya existían

- Quien actualizó con la extensión desde la 6.34.0 tiene la copia gestionada parada en esa versión. Al instalar la
  extensión 6.38.1 desde el Marketplace y aceptar «Update now», la copia pasa a la 6.38.1 sin hacer nada a mano. Si
  la copia tiene cambios propios en otros ficheros, el aviso los nombra y no se toca nada.

### Tests

- `vscode-extension/tests/updater-remote.test.mjs` (restaurar el lock y bloquear con otros cambios) y
  `vscode-extension/tests/package-lock-sync.test.mjs`; prueba real con dos clones (v6.38.0 con `npm install` queda
  con el lock cambiado; la 6.38.1 con `npm ci`, sin cambios).
- `tests/test_spec_in_pr.py`: servidor y hook devuelven el mismo PRD en 15 disposiciones, y la ruta conserva las
  mayúsculas del disco.

## [6.38.0] - 2026-11-18 — "Lo justo"

Cuarta y última tanda de US-122: el agente recibe lo que necesita y nada más, y la spec se actualiza en la misma
PR que el código. El CLAUDE.md de plantilla se queda en lo que hace falta en cada sesión, la zona «roadmap» deja de
viajar en cada respuesta, el presupuesto de contexto de los subagentes se mide y el PRD de la historia cambia con
la PR de la UC.

### Fixed

- **La zona «roadmap» solo viaja cuando se pide** (UC-12218, #368) — desde la 6.37.0, `complete_uc`, `move_uc`,
  `add_uc`, `delete_uc` y `mark_ac_batch` devolvían la zona entera (~8 KB en el tablero del orquestador) a todos
  los clientes. Ahora solo la calculan con `with_roadmap=true`, que pone el hook `app-docs-fragment` cuando el
  repo del canon tiene `app_prd.md` y está en main o master; sin él, la respuesta es la de la 6.36.0.
- **`upgrade_project` deja de pisar el CLAUDE.md del proyecto** (UC-12209, #371) — antes devolvía un CLAUDE.md
  regenerado entero y quien lo copiaba perdía sus secciones propias. Ahora recibe el actual en
  `claude_md_content` y solo cambia las zonas de la plantilla; sin contenido, el CLAUDE.md no va en `files`.

### Added

- **El CLAUDE.md de plantilla pasa de 390 a 160 líneas** (UC-12209, #371) — siete zonas
  `<!-- @specbox:claude-md start id="…" -->` (`version`, `memoria`, `calidad`, `recorrido`, `agentes`, `pruebas`,
  `permisos`); lo de fuera (Stack, Arquitectura, Reglas del Proyecto, Sistema de Diseño, Servicios Externos y lo
  que añada cada uno) es del proyecto. Se quedan las innegociables: Quality Contract, comprobación de Engram y
  recorrido de la UC. Guía: `doc/guides/claude-md.md`.
- **Medida `context_budget`** (UC-12210, #369) — `context-budget-guard` registra cada lanzamiento de subagente en
  `.quality/logs/context-budget.jsonl` (tokens estimados, presupuesto, modo y resultado). En «block», el subagente
  que pasa del presupuesto no se lanza y el mensaje da el tamaño, el presupuesto y cómo reducir el contexto; el
  bloqueo y la corrección quedan en el tablero.
- **Medida `spec_in_pr` y hook `prd-sync-guard`** (UC-12211, #370) — antes de `gh pr merge` comprueba que la PR de
  la UC activa cambia el PRD de su historia (en un satélite, el del orquestador), que enlaza una PR del orquestador
  que lo cambia, o que la UC está marcada «sin PRD» con `update_uc(no_prd_reason=...)`. En «warn» avisa; en
  «block» detiene la fusión con el PRD esperado y cómo seguir. `write_implementation_status` acepta `behaviors`:
  una frase por criterio con el comportamiento entregado.

### Para los proyectos que ya existían

- **`context_budget` y `spec_in_pr` empiezan en «warn»** en todos los tableros, nuevos y existentes: avisan y no
  detienen nada. Para que bloqueen, quien administra el proyecto:
  `set_enforcement_mode(measure="context_budget", mode="block")` o
  `set_enforcement_mode(measure="spec_in_pr", mode="block")`, que primero enseña el informe de impacto. Las UC
  abiertas y sin cambios cuando la medida pasa a «block» quedan como anteriores a la regla y no se detienen.
- Un proyecto con `task_budget_mode` propio en `settings.local.json` lo conserva; ese valor manda sobre la
  política del tablero.
- **El CLAUDE.md de un proyecto no cambia sin `upgrade_project`.** Uno de la plantilla anterior (sin marcadores)
  recibe una propuesta con las secciones que salen y adónde van, y solo se escribe con `confirm_claude_md=true`.
  Adónde fue cada sección:

| Sección de la plantilla anterior | Adónde va |
|----------------------------------|-----------|
| Memoria Persistente (Engram) — REQUERIDO | Zona `memoria`; instalación por sistema, persistencia y tools, a `doc/guides/memoria-engram.md` |
| Quality Contract — Calidad sobre velocidad | Zona `calidad`; la tabla de antipatrones, a `rules/GLOBAL_RULES.md` |
| Agentes del Proyecto | Zona `agentes`; Agent Teams, a `docs/agent-teams.md` |
| Comandos Disponibles | Zona `recorrido` |
| Flujo de Desarrollo | Zona `recorrido` |
| Trello — Fuente de Verdad (Spec-Driven) | Zona `recorrido`; lo propio de Trello, a `doc/guides/claude-md.md` |
| Acceptance Testing — Gherkin BDD | Zona `pruebas`; formato y paquete por stack, a la skill `/implement` (Paso 7.5) y `rules/GLOBAL_RULES.md` |
| Visual Experience Generation — VEG (v3.9) | Zona `pruebas`; pilares y configuración, a las skills `/visual-setup` y `/plan` (Paso 2.5b) |
| E2E Testing | Zona `pruebas`; patrones, a `architecture/{stack}/e2e-testing.md` |
| Permisos de Claude Code | Zona `permisos`; detalle, a `doc/guides/permisos.md` |
| Hooks | Zona `permisos`; cada hook, a `doc/guides/hooks.md` |

- El hook nuevo `prd-sync-guard` llega con la plantilla; hasta actualizar los hooks del proyecto
  (`specbox hooks update`), todo sigue como antes.

### Security

- **Las prohibiciones de permisos siguen en el CLAUDE.md compacto** — la zona `permisos` mantiene que no se lee
  `~/.ssh`, `~/.specbox` ni `.env` y que no se usa `curl` ni `wget`; `upgrade_project` la actualiza sin tocar
  `settings.local.json`.
- **`upgrade_project` no lee ni escribe el disco del cliente** — el CLAUDE.md llega como contenido y vuelve como
  contenido; el servidor no lo guarda.
- **El registro del presupuesto de contexto guarda tamaños, no el texto** — cada línea lleva la tool, los tokens
  estimados, el presupuesto, el modo y el resultado; nunca el encargo del subagente.
- **El motivo «sin PRD» no admite credenciales** — `update_uc(no_prd_reason=...)` rechaza un texto que parece una
  credencial, porque el motivo queda en el tablero y lo ve quien revisa la UC.

### Tests

- `tests/test_claude_md_template.py` (con un CLAUDE.md real de la 6.37 como estado sucio),
  `tests/test_spec_in_pr.py`, `tests/hooks/prd-sync-guard.test.mjs`, `tests/hooks/context-budget-policy.test.mjs`
  y la comparación de las cinco tools con su respuesta de la 6.36.0 (`tests/test_app_docs_roadmap.py`).
- Las pruebas ya no escriben `.quality/active_uc.json` en la raíz del repo: una prueba native sustituía el
  marcador real de quien trabajaba en él.

## [6.37.0] - 2026-11-18 — "A la vista"

Tercera tanda de US-122: los hooks ven el proyecto de verdad. Con el MCP remoto, el de siempre, varios hooks
trabajaban a ciegas: no veían la UC activa, avisaban en cada push, revisaban la reserva contra una dirección
que no existía y no reconocían los proyectos dados de alta con la extensión. Además, la zona «roadmap» del
canon no se sincronizaba nunca.

### Fixed

- **La UC activa queda marcada en el proyecto** (UC-12216, #361) — `start_uc` devuelve `active_uc_marker` (UC,
  historia, tablero y, en native, la reserva) en todos los modos y el hook nuevo `uc-state-marker` lo escribe en
  `.quality/active_uc.json`; `complete_uc` y `release_uc` lo borran si es de esa UC.
- **uc-lifecycle-guard deja de avisar en falso** (UC-12206, #362) — `uc-state-marker` escribe `ac_marked.json`
  tras `mark_ac_batch` y `uc_moved_to_review.json` tras `move_uc` a revisión; el aviso nombra los criterios que
  faltan o la UC fuera de revisión.
- **spec-guard revisa la reserva de verdad** (UC-12217, #363) — con la tool nueva de solo lectura
  `get_uc_reservation` y la identidad del dispositivo (3 s; las respuestas confirmadas se guardan 60 s). Una
  reserva liberada o de otra persona da el bloqueo, con quién la tiene; sin red se usa la guardada y una nota lo
  dice.
- **Los hooks leen el bloque `specbox`** de `settings.local.json`, que escriben `onboard_project` y la extensión
  (UC-12215, #364).
- **La zona «roadmap» de `app_prd.md` sigue al tablero** (UC-12203, #365) — `complete_uc`, `move_uc`, `add_uc`,
  `delete_uc` y `mark_ac_batch` devuelven el cuerpo de la zona calculado con el tablero (una fila por historia con
  sus UC hechas/total) y el hook nuevo `app-docs-fragment` lo escribe en el `app_prd.md` del orquestador, solo en
  main o master. Un fallo da `app_docs_sync.ok=false` con el motivo y la UC conserva su cambio.

### Para los proyectos que ya existían

- **`commit_on_main`, la primera medida de EP-20 que actúa** (commit-spec-guard y spec-guard en main o master):
  - un proyecto reconocido por su configuración de siempre (claves en el primer nivel o
    `.claude/project-config.json`) **conserva el bloqueo** que ya tenía;
  - uno que se reconoce ahora por primera vez (solo el bloque `specbox`, como los dados de alta con la extensión)
    empieza en **«warn»**: el commit se hace con un aviso. Para que bloquee, quien administra el proyecto:
    `set_enforcement_mode(measure="commit_on_main", mode="block")`, que primero enseña el informe de impacto;
  - el modo que ponga una persona manda en los dos casos.
- Los hooks nuevos (`uc-state-marker`, `app-docs-fragment`) llegan con la plantilla; hasta actualizar los hooks del
  proyecto (`specbox hooks update`), todo sigue como antes.
- La zona «roadmap» se escribe solo en main: en una rama de trabajo no cambia, así que no aparece en los diffs de
  las PR.

### Security

- **Escribir código de una UC que ya no es tuya se detiene** — spec-guard comprueba con el tablero la reserva que
  guarda el marcador: si se liberó o la tiene otra persona, la escritura se señala y hay que volver a empezar la
  UC o coordinarse.
- **La consulta de la reserva solo responde a miembros del proyecto** — `get_uc_reservation` usa la identidad del
  dispositivo o de la sesión; un proyecto ajeno responde como si no existiera y la respuesta solo lleva quién
  tiene la reserva, cuándo y en qué rama.

### Tests

- `tests/hooks/uc-state-marker.test.mjs`, `uc-lifecycle-guard.test.mjs`, `spec-guard-reservation.test.mjs` (spec-guard
  real contra un MCP falso local), `config-formats.test.mjs` y `app-docs-fragment.test.mjs`;
  `tests/test_uc_reservation_tool.py` y `tests/test_app_docs_roadmap.py` (con Postgres), y la equivalencia de
  fragmentos comprueba que la zona del cliente es la del servidor.

## [6.36.0] - 2026-11-18 — "Convivencia"

EP-20 va a añadir medidas que detienen el trabajo que no cumple la spec. Antes de la primera, esta versión
pone la base para que convivan con los proyectos que ya existían: cada medida tiene un modo por proyecto, nada
pasa a «block» sin un informe y una confirmación, y lo que ya estaba abierto queda a salvo. Segunda tanda de
US-122.

### Added

- **Un modo por medida y por proyecto** (UC-12212, #358) — `off`, `warn` o `block` para cada una de las diez
  medidas de EP-20 que pueden detener el trabajo. Native lo guarda en `projects.meta.enforcement`; FreeForm, en
  `doc/tracking/policy.json` (con el MCP remoto lo lleva el hook freeform-fragment); Trello y Plane quedan en
  «warn» como máximo y lo dicen. Tools `get_enforcement_policy`, `set_enforcement_mode` (en native, solo
  `project_admin`) y `skip_enforcement` (motivo obligatorio, una vez por medida y UC). Los cambios y los saltos
  quedan en `audit_log`. Un error de una medida que bloquea lleva en su texto la medida, el motivo y cómo
  seguir. Los hooks leen el mismo modo (`leerPolitica`, 10 minutos de caché en native).
- **Antes de endurecer, un informe** (UC-12213, #359) — `get_enforcement_impact` dice, sin cambiar nada,
  cuántas UC abiertas detendría cada medida en «block» y por qué, cuántas son anteriores a la regla y los
  bloqueos de 14 días con su porcentaje de saltos. Pasar a «block» va en dos pasos (`CONFIRMATION_REQUIRED` con
  el informe y un código `confirm`). Las UC abiertas en ese momento quedan anteriores a la regla hasta que
  cambie su texto o sus criterios. `record_enforcement_event` registra cada bloqueo y cómo termina.
  `enforcement_readiness` (solo operador) dice qué medidas podrían nacer en «block».

### Para los proyectos que ya existían

- **No cambia nada en su trabajo.** Ninguna medida comprueba nada todavía (`since` sin versión en el
  catálogo), y cuando lo haga empezará en «warn»: avisa y la operación sigue. Un tablero sin política se lee
  como uno que ya existía.
- **Quien administra el proyecto decide cuándo endurecer.** Para pasar una medida a «block»:
  `set_enforcement_mode(measure="<clave>", mode="block")` devuelve el informe de impacto y un código; la misma
  llamada con `confirm="<código>"` la aplica. Las UC que ya estaban abiertas no se detienen hasta que cambien.
- **Los proyectos nuevos** nacen con `origin: "new"` y el modo de proyecto nuevo de cada medida, que hoy es
  «warn» en todas. Una medida solo pasará a «block» por defecto con 14 días de datos en los tableros de
  EmbedBuild (al menos 20 bloqueos y un 10 % de saltos o menos), en una versión con su codename.
- La plantilla de permisos pide confirmación antes de `set_enforcement_mode` y `skip_enforcement`.

### Tests

- `tests/test_enforcement.py` (33), `tests/test_enforcement_native.py` (9, Postgres: sin identidad, otro
  developer, `member` frente a `project_admin`, tablero nuevo frente a existente, informe sin cambios, dos pasos
  y UC a salvo, bloqueos y saltos en la auditoría, lectura solo de operador), `tests/hooks/enforcement-policy.test.mjs`
  (6) y 3 casos de la política en `tests/hooks/freeform-fragment.test.mjs`.

## [6.35.0] - 2026-11-18 — "Palabra"

La auditoría de la 6.34.0 frente a lo que pide un Spec-Driven Development (EP-20) encontró promesas de la
documentación que el código no cumplía y medidas que existían pero no se ejecutaban. Esta versión es la primera
tanda de US-122: la documentación dice lo que pasa hoy, y tres medidas que no corrían vuelven a correr.

### Fixed

- **Las zonas automáticas de `app_spec` entran al empezar la sesión** (UC-12205, #350) — la expresión de
  session-start exigía cerrar el marcador justo después del id y la plantilla trae `auto_sync_on` detrás: no casaba
  ninguna zona y el stack, el backend de tracking y el autopilot nunca llegaban a la sesión. Ahora lee los
  atributos en cualquier orden, con otros atributos y con comillas dobles o simples.
- **El presupuesto de contexto vigila a los subagentes** (UC-12208, #351) — Claude Code los lanza con la
  herramienta `Agent` y el guard solo escuchaba `Task`, así que no se ejecutaba nunca. El matcher es `Agent|Task`
  en `.claude/settings.json` y en la plantilla, y los ajustes se leen por clave de `settings.local.json` (gana) y
  de `settings.json`, donde los escribe la plantilla.
- **Un proyecto nuevo nace con el control de discovery en «warn»** (UC-12207, #352) — `onboard_project` escribe
  `specbox.discovery.gate_mode` y `specbox.engine_version_at_onboard`, y la extensión hace lo mismo al configurar
  FreeForm si `settings.local.json` no existía. Un valor que ya estuviera no se toca, y `upgrade_project` no crea
  los ajustes: los proyectos que ya existían siguen en «off».
- **`add_uc` sigue la numeración de la historia** (UC-12214, #356) — tomaba el máximo del tablero y en US-122 creó
  UC-12802. Si todas las UC de la historia siguen `UC-{historia}{NN}`, la nueva continúa la serie; si no, el
  siguiente del tablero, como antes. Acepta `uc_id` explícito y responde `INVALID_UC_ID`, `UC_ID_TAKEN` o
  `UC_ID_CONFLICT` sin crear nada. En FreeForm el hook de fragmentos calcula el mismo id y lo reserva.

### Changed

- **La documentación dice lo que pasa** (UC-12201 #353, UC-12202 #354, UC-12204 #355):
  - El Definition Quality Gate avisa y se reescribe; no bloquea (`/prd`, `/plan`, `/quickstart`, GLOBAL_RULES,
    CLAUDE.md y README).
  - spec-guard corre después de escribir: sin UC activa deja una nota y bloquea en `main`/`master`. branch-guard
    figura como no registrado.
  - Spec-Code Sync lista los ficheros tocados en cada fase y aún no los compara con el plan. Lo dicen también las
    instrucciones que el servidor MCP manda a los clientes.

### Security

- **Configurar FreeForm desde la extensión no pisa los ajustes del proyecto** — al conectar un proyecto FreeForm,
  la extensión conserva los ajustes y las variables de entorno que ya tenía `settings.local.json`; esta versión
  solo añade el modo del discovery cuando el fichero no existía, y el flujo de conexión no cambia en lo que toca a
  credenciales.

### Tests

- `tests/test_doc_promises.py` (11): falla si la documentación viva o las instrucciones del MCP vuelven a prometer
  un bloqueo o una comparación con el plan que el código no hace.
- `app-spec-zones.test.mjs` (8) y una prueba de session-start con la plantilla real; 6 pruebas nuevas de
  context-budget-guard con la carga real de un subagente; `test_onboard_discovery_gate.py` (8) y 3 de la extensión;
  pruebas de numeración en `test_spec_mutations.py`, `test_freeform_fragment_equivalence.py` y
  `freeform-fragment.test.mjs`.

### Compatibility

- Los proyectos existentes conservan sus ajustes de discovery. Los tableros numerados de forma correlativa siguen
  la regla de antes en `add_uc`. Las UC-12301, UC-12601 y UC-12602 volverán a subir las promesas cuando el código
  las cumpla.

## [6.34.0] - 2026-11-12 — "Foto fija"

`get_marketplace_stats` dependía de un workflow que escribía un fichero ignorado y nunca guardaba nada: la
herramienta no tenía de dónde sacar la historia. Desde US-119 una tarea del servidor guarda cada mañana una foto
de lo que se ve desde fuera (Marketplace, npm y GitHub) en la base, y esta versión hace que la herramienta la lea
de ahí.

### Changed

- **`get_marketplace_stats` lee la foto diaria** (UC-11903, #348) — instalaciones y actualizaciones del
  Marketplace con su crecimiento y su serie diaria, descargas de npm de la ventana y estrellas y forks de GitHub,
  desde `public.external_signal_daily`. `total_installs` y `daily_series` mantienen su forma. Solo cifras
  públicas: el tráfico de GitHub (visitas y clones) no sale de la herramienta. Sin base o sin foto todavía,
  responde `no_data_yet` con el motivo y sin detalles internos.
- **Lista de superficies de la base** — sale `public.site_funnel`, que el panel retiró con su página «Adopción»,
  y el motivo de `public.ingest_site_event` describe también el latido de la extensión.

### Removed

- El workflow `marketplace-stats.yml` y `scripts/fetch-marketplace-stats.mjs`: escribían en un fichero ignorado y
  no guardaban nada (#348). El runbook `doc/runbooks/marketplace-stats.md` describe ahora la foto diaria y la
  telemetría de uso de la extensión.

### Security

- **La lista de superficies aprobadas ya no aprueba lo que no existe** — `public.site_funnel` sale de la lista:
  si algún día volviera a crearse una función con ese nombre y abierta a más roles, la comprobación de la base la
  marcaría en lugar de darla por buena.
- **`get_marketplace_stats` solo da cifras públicas** — las visitas y clones de GitHub, que la foto diaria
  también guarda, no salen de la herramienta.

### Compatibility

- 100% backwards-compatible para quien llama a la herramienta. `jsonl_content` se acepta y se ignora. La
  extensión no cambia.

### Tests

- `tests/test_marketplace_tool.py`: 9 pruebas (resumen, consulta, límites y errores).
- CI local completo en verde.

## [6.33.1] - 2026-11-11 — "A la primera"

La 6.33.0 arregló la activación, pero una instalación limpia desde el Marketplace seguía sin contarse: la
extensión lanzaba la activación y el latido al final de su arranque, detrás de avisos que esperan un clic, y en
toda instalación limpia sale «SpecBox Engine detected but not installed. Run the setup wizard?». Se comprobó el
mismo día de publicarla, con una instalación limpia en un perfil nuevo de VS Code: ningún evento en 5 minutos.
Esta versión los lanza lo primero. Además, el engine pasa a probarse en local con el estándar ci-local (US-121).

### Fixed

- **Una instalación nueva cuenta en su primer arranque** (UC-11801, #346) — la activación y el latido salen
  antes de cualquier aviso y sin esperarlos. Con este cambio, en un perfil limpio la activación llega 6 s después
  de abrir la carpeta (los 5 s de espera del enlace de la web más el envío) y el latido 1 s más tarde.
- **`changelog-security-check`** termina el rango de una versión ya etiquetada en su etiqueta: un commit que llega
  a main después de una release es de la siguiente y ya no rompe la prueba viva del changelog (#345).
- **`test-npm-publish-and-wait.sh`** demuestra «sin espera» con una sola consulta a npm, no con el texto
  «after 0s», que fallaba cuando la máquina iba cargada (#345).

### Changed

- **CI del engine en local** (UC-12101, #345) — `bash scripts/ci-local.sh` (estándar ci-local v1, librería
  1.2.1) corre diez bloques en ~2 min: secretos, dependencias, python, native con un Postgres desechable,
  migraciones, inventario del site, extensión, CLI, hooks y contenedor. `bash scripts/ci-local/lib.sh estado`
  enseña el paso de cada bloque y, en los de pytest, la prueba X de Y.
- **Workflows solo a mano** — ninguno se lanza ya con un push o una PR. Conservan su disparador las publicaciones
  por etiqueta, la prueba del Marketplace que va tras ellas, la comprobación semanal de los nombres del MCP y la
  foto diaria del Marketplace. La protección de main deja de exigir comprobaciones de GitHub y mantiene la
  historia lineal.
- CLAUDE.md, CONTRIBUTING.md y la plantilla de PR piden el CI local antes de cada PR.

### Security

- **Búsqueda de claves antes de cada PR** — el CI local pasa gitleaks por todo el historial del repositorio. Los
  falsos positivos revisados (claves inventadas de las pruebas y la clave pública de Supabase de la extensión)
  quedan fijados uno a uno por su huella, así que una clave nueva, en cualquier fichero, para la PR.

### Compatibility

- 100% backwards-compatible. La extensión no cambia lo que envía, solo cuándo lo envía. Ni el MCP ni el board
  cambian.

### Tests

- `vscode-extension/tests/startup-order.test.mjs` (2 pruebas): falla con el código de la 6.33.0 y pasa con este.
- `tests/test_changelog_security_check.py`: una prueba nueva, con un repositorio git temporal, para una versión
  etiquetada y otra sin etiquetar.
- CI local completo: 10/10 bloques en verde.

## [6.33.0] - 2026-11-11 — "Latido"

SpecBox no sabía cuánta gente lo usa: la activación de la extensión nunca llegaba a la base (mandaba un
identificador vacío cuando la instalación no venía de la web y la base lo rechazaba) y no había ninguna señal
de uso. Esta versión arregla la activación y añade un latido anónimo diario, para que la página «Adopción» del
panel cuente las instalaciones activas, su retención, su versión y su tipo de board (US-118 del board del
orquestador, épica EP-19 «Saber quién usa SpecBox»).

### Added

- **Latido diario anónimo** (`vscode-extension/src/heartbeat.ts`, UC-11802) — como mucho un evento
  `heartbeat` por instalación y día natural UTC, con el identificador de la activación y solo la versión de la
  extensión, la plataforma, la versión de VS Code y el backend de tracking de la carpeta abierta (`freeform`,
  `native`, `trello`, `plane` o `none`, detectado como `detect_project_backend`). Se envía al arrancar y se
  comprueba cada 6 horas mientras VS Code sigue abierto.
- **Sección de telemetría de uso** en `vscode-extension/README.md` (la ficha del Marketplace) y
  `README.es.md`: qué se envía, cada cuánto y cómo desactivarlo.

### Fixed

- **La activación se registra** (UC-11801) — cada instalación tiene su identificador: el de la visita si llegó
  por la web (`meta.origin = site`) o un UUID v4 aleatorio (`meta.origin = marketplace`). Se guarda antes de
  enviar y no cambia; la primera emisión espera 5 s a que llegue el enlace de la web y el propio enlace también
  la dispara. Antes se mandaba `p_anon_id: null` y la base lo rechazaba: 0 activaciones desde junio.

### Decisions

- Con la telemetría de VS Code desactivada no se envía nada y ni siquiera se crea el identificador.
- La base guarda una activación por instalación y un latido por instalación y día (`specbox_cloud` UC-11803,
  ya en producción): los reintentos no duplican nada.

### Compatibility

- Solo cambia la extensión; el engine, el MCP y las tools no cambian.

### Tests

- `vscode-extension/tests/activation.test.mjs` (reescrito) y `tests/heartbeat.test.mjs` (nuevo): 234/234.

## [6.32.0] - 2026-11-10 — "Sello"

El justificante de cada criterio de aceptación dice ahora qué demuestra y deja de valer cuando cambia lo
aceptado: reescribir un criterio hecho lo deja pendiente y anula la aceptación de su UC, cada justificante
lleva el commit con el que se comprobó y `get_uc` marca los criterios que ninguna prueba vuelve a comprobar
(US-117 del board del orquestador, a partir de la pregunta de un desarrollador externo).

### Security

- Un criterio aceptado ya no se puede reescribir conservando su aceptación: cambiar el texto de un criterio
  hecho, por cualquier vía, lo deja pendiente y anula la aceptación de su UC (UC-11701).
- El MCP alojado ya no se puede desplegar desde fuera de GitHub: el webhook del repositorio que llamaba al
  panel anterior se ha borrado y el despliegue solo sale de una fusión en `main` (UC-11606, #337).

### Added

- Migración `0035_ac_text_change_resets_done.sql` (y su copia en `supabase/migrations`): un trigger `BEFORE
  UPDATE OF text` deja sin hacer un criterio hecho que cambia de texto y pone su veredicto en «no pasa»
  (`reason: text_changed`, quién y el texto anterior); la anulación de la aceptación de 0029 se dispara
  también con `UPDATE OF text`. Vale para `update_ac`, una importación o SQL directo (UC-11701, #338).
- `commit` y `repo` en el recibo de `mark_ac` y `mark_ac_batch`: el commit con el que se comprobó el criterio
  (de 7 a 40 hexadecimales) y su repositorio (`owner/nombre`). Uno no válido devuelve `INVALID_EVIDENCE` y no se
  marca nada (UC-11702, #339).
- `get_uc` da en cada criterio hecho `repeatable_test` y, si ningún recibo `test` pasa, la marca
  `sin_prueba_que_se_repita` en `flags`. Se calcula al leer (UC-11703, #340).

### Changed

- `update_ac` y `update_ac_batch`: un criterio hecho cuyo texto cambia queda pendiente también en Trello, Plane
  y FreeForm, con un comentario `FAILED` que lo explica; la respuesta lleva `reset_to_pending` y `warning`, y un
  `done=true` en la misma llamada no se aplica.
- Trello, Plane y FreeForm: el comentario del recibo lleva ` · commit owner/repo@sha` y `get_uc` recupera de los
  comentarios estructurados el tipo, el enlace, el detalle y el commit (antes, todo como texto libre).
- `/implement`: el Paso 7.5.11 apunta en la rama el commit con el que pasaron las pruebas
  (`tested_commit.json`); los recibos de 6.5.5 y 8.5.4 lo llevan y enlazan a `blob/<sha>` en vez de a
  `blob/main`, y cada criterio que cubre una prueba de aceptación lleva un recibo `test` además de su captura.

### Decisions

- Se invalida por eventos (desmarcar, `/feedback`, la UC sale de hecho y reescribir el criterio), no por
  versión ni por ficheros tocados.
- El estado de la UC no cambia al reescribir un criterio, como al desmarcarlo; la aceptación sí cae.
- Con la fusión squash el commit de la rama no queda en `main`, pero GitHub lo conserva por la PR: el enlace
  `…/commit/<sha>` sigue abriendo.

### Compatibility

- 100% backwards-compatible. Los justificantes anteriores se conservan y salen con `commit: null`; la marca no
  necesita migración.

### Tests

- `tests/test_ac_text_change_resets.py`, `tests/test_ac_receipt_commit.py` y `tests/test_get_uc_repeatable.py`
  (Postgres real y FreeForm en memoria); `tests/test_ac_evidence.py` y `tests/test_spec_mutations.py` pasan a
  la regla nueva. Suite completa: 2.942 en verde.

## [6.31.0] - 2026-11-08 — "Mudanza"

La base de SpecBox se muda a un Supabase propio, en la misma máquina que el MCP alojado y el panel
(`supabase.specbox.build`), sin cuotas de tráfico. La extensión envía allí su evento de activación y
`/release` publica allí el estado del engine; además, el MCP alojado pone un tope de llamadas por identidad y
`get_uc` lee solo lo que necesita (US-114 y US-115 del board del orquestador).

### Security

- Un solo cliente ya no puede acaparar el MCP alojado ni la base que hay detrás: ninguna identidad pasa de
  1.200 llamadas por hora ni de 5.000 al día. Pasado el límite, la tool no se ejecuta y responde
  `RATE_LIMITED` con los segundos que faltan (`retry_after_s`); las llamadas rechazadas no cuentan y quedan
  en el registro de accesos. El tope por minuto sigue siendo el de UC-3903.

### Added

- `server/coordination/rate_limit.py` — `RateLimitMiddleware`, justo después de
  `ToolAccessLogMiddleware`: ventanas deslizantes por identidad (sin identidad, por sesión MCP o dirección),
  solo con transporte remoto. `SPECBOX_RATE_LIMITS` cambia los límites sin publicar (`"600/h,3000/d"`) y
  `"off"` los quita; un valor mal escrito deja los de por defecto (UC-11401, #333, #334).

### Changed

- `get_uc` lee solo la UC pedida y su historia, sin las UC hermanas: en una UC de una historia grande pasa de
  19–20 KB a 3–4 KB (UC-11402, #332).
- La extensión de VS Code envía el evento de activación a `supabase.specbox.build` con la clave publicable de
  la pila propia (la misma que lleva el site), en vez de al proyecto de Supabase Cloud, que queda congelado
  (UC-11509, #335).
- `/release` (Paso 6.5.1) publica el estado y el inventario del engine en la base nueva.

### Compatibility

- 100% backwards-compatible. Los límites quedan muy por encima de lo que hace una persona trabajando; los
  proyectos no tienen que cambiar nada.

### Tests

- `tests/test_rate_limit.py` (10 pruebas, entre ellas una hora real de sondeo con menos de 60 llamadas por
  minuto que recibe `RATE_LIMITED` en la llamada 1.201).
- `tests/test_board_reads_scoped.py`: `get_uc` lee una UC y su historia, sin las hermanas.
- `vscode-extension/tests/activation.test.mjs`: la activación va a `supabase.specbox.build` y nunca a
  Supabase Cloud.

## [6.30.0] - 2026-10-28 — "Juego limpio"

SpecBox pasa a ser **fair source**. El engine, la CLI y la extensión de VS Code cambian a la licencia
FSL-1.1-ALv2 y se pueden usar gratis, también en producción y en los proyectos de los clientes, sin firmar
nada; la licencia comercial se convierte en una página de servicios y soporte. Y la plantilla de proyecto deja
de pedir permiso para las tools del MCP que solo leen (decisión D21, US-87; US-110 del board del orquestador).

### Security

- La plantilla de proyecto solo deja usar sin preguntar las tools del MCP que leen. Una prueba compara esa
  lista con las tools del servidor y falla si se cuela una que crea, cambia, borra, reserva, marca o informa,
  así que permitir la lectura nunca abre la puerta a una escritura sin confirmar.

### Changed

- **Licencia**: el engine, la CLI (`specbox` en npm) y la extensión pasan de BSL 1.1 (engine) y MIT (CLI y
  extensión) a la **FSL-1.1-ALv2** (Functional Source License 1.1 con licencia futura Apache 2.0): cualquier
  uso salvo ofrecer un producto o un servicio que compita con SpecBox, y cada versión pasa a Apache 2.0 a los
  dos años de publicarse. **Aplica desde la 6.30.0; las versiones anteriores conservan la licencia con la que
  se publicaron: BSL 1.1 el engine y MIT la CLI y la extensión** (UC-8701, #330).
- `README.md` (ES y EN) explica qué permite y qué no la licencia; el CLA de `CONTRIBUTING.md` la refleja en
  los dos idiomas; `package.json` de la CLI y de la extensión declaran `FSL-1.1-ALv2`.
- `templates/settings.json.template` permite por su nombre exacto las 99 tools del MCP de SpecBox que solo
  leen; las que escriben siguen preguntando (UC-11306, #329).

### Added

- `NOTICE` — autor (Jesús Pérez Sánchez), Embed Build y desde qué versión aplica la licencia.
- `SERVICES.md` — servicios y soporte (consultoría, implantación, formación y soporte), sin contrato para
  usar el engine en producción.

### Removed

- `COMMERCIAL_LICENSE.md`: con la FSL ya no hace falta una licencia comercial para usar el engine en
  producción.

### Decisions

- Se comunica como «fair source», nunca como «open source» (D21).
- Las tres tools que escriben en `.quality/` aunque su nombre parezca de lectura
  (`detect_app_docs_drift`, `app_docs_drift_for_heartbeat`, `evaluate_autopilot_decision`) quedan fuera de la
  lista de permisos.

### Compatibility

- 100% backwards-compatible. Los proyectos reciben los permisos nuevos al actualizar la plantilla
  (`upgrade_project`).

### Tests

- `tests/test_template_permissions.py`: la lista se compara con las tools registradas en el servidor y falla
  si se cuela una que escribe o si falta una de lectura (12 pruebas).

## [6.29.2] - 2026-10-28 — "Tesela"

FreeForm con el MCP alojado aguanta un proyecto real: el tablero viaja en piezas que encajan, en vez de entero
en cada llamada. Los proyectos actualizan sus hooks sin perder lo que cambiaron, `/implement` ya no necesita el
Python del engine y la clave de Stitch deja de pasar por la conversación. Cierra el feedback de un usuario real
de FreeForm (US-111, US-112 y US-113 del board del orquestador).

### Security

- **La clave de Stitch no pasa por la conversación.** El ayudante de cabeceras la envía en `X-Stitch-Api-Key`
  con cada petición al MCP, como el token del board, desde `STITCH_API_KEY` o `stitch.apiKey` del
  `.claude/settings.local.json` del proyecto. El MCP alojado nunca toma una clave de su propio entorno, y
  `stitch_set_api_key`, que la recibía como argumento, queda obsoleta y lo dice en su respuesta (#323,
  UC-11301).

### Added

- **FreeForm en fragmentos.** `items_content` admite, además del array de siempre, un objeto
  `specbox-freeform-fragment/1` con la parte del tablero que necesita la tool y el mayor número US, UC y EP del
  tablero entero. El hook nuevo `freeform-fragment` lo prepara antes de cada llamada y fusiona lo que cambia en
  `doc/tracking/items.json`, campo a campo y bajo un cerrojo, sin que el modelo lea ni escriba el tablero.
  Con 134 elementos, `add_uc` pasa de ~113 KB a ~0,6 KB y `get_uc` o `start_uc` a ~5 KB; los ids nuevos no se
  repiten aunque el tablero viaje por partes (#325, UC-11103 y UC-11102).
- **`specbox hooks status|update`** y «SpecBox: Update Project Hooks» en la extensión: listan los hooks del
  proyecto que difieren de los publicados y los actualizan sin pisar los que se cambiaron en local; la versión
  nueva de un hook retocado queda al lado como `.mjs.new` y `--overwrite` lo sustituye. El paquete `specbox`
  trae los hooks con sus huellas y las de las versiones anteriores (#326, UC-11201).
- **`build_execution_context` y `aggregate_phase_outputs`**: `/implement` calcula su contexto y el agregado de
  Spec-Code Sync con estas tools, sin clon del engine ni Python (#324, UC-11202).
- **`keep_theme_directives`** en `stitch_generate_screen_v2`: con un Design System aplicado, la respuesta dice
  qué líneas de tema quitó del prompt y este parámetro las conserva (#322, UC-11302).

### Changed

- **`stitch_list_projects`** devuelve por defecto un resumen de cada proyecto (id, título, fechas, dispositivo
  y número de pantallas): con 38 proyectos, 11 KB en vez de 430 KB. `full=true` devuelve la respuesta de
  Stitch entera (#327, UC-11303).
- `/plan`, `/visual-setup` e `/implement` comprueban que la clave de Stitch existe sin leer su valor; `/app-init`
  y `/feedback` dejan el envío del tablero al hook.

### Compatibility

- El array entero en `items_content` sigue funcionando para clientes sin hooks. Un tablero de la 6.28 o la 6.29
  se abre sin migrar.
- Los hooks nuevos llegan a un proyecto con `npx specbox@latest hooks update` o el comando de la extensión;
  `freeform-fragment` solo actúa con `specbox.backend_type = "freeform"` y el MCP remoto.
- La extensión reinstala el ayudante de cabeceras si es de otra versión; con la CLI, `npx specbox@latest login`.

### Tests

- `tests/test_freeform_fragment.py`, `tests/test_freeform_fragment_equivalence.py` (cada tool con fragmento da
  la misma respuesta y el mismo tablero que con el entero), `tests/hooks/freeform-fragment.test.mjs`,
  `packages/specbox-cli/test/hooks.test.mjs`, `tests/test_implement_context_tools.py`,
  `tests/test_stitch_key_session_only.py`, `tests/test_stitch_generate_v2_prompts.py`,
  `tests/test_stitch_list_summary.py`. Extensión: `project-hooks.test.mjs`, `device-connection.test.mjs`.

## [6.29.1] - 2026-10-27 — "Bisagra"

La 6.29.0 cerró puertas; esta hace que se abran para quien debe pasar. FreeForm con el MCP alojado vuelve a
funcionar desde `/app-init`, la extensión pide la cuenta de GitHub también en FreeForm antes de que el MCP la
exija el 30 de octubre, las skills de SpecBox se pueden leer otra vez con la plantilla de permisos, y se
arreglan los puntos del feedback de un usuario real de FreeForm.

### Security

- La plantilla de proyectos sigue prohibiendo leer las credenciales de `~/.specbox` (los `.json` de su raíz,
  `credentials/` y `backups/`), también a través de un enlace, y editar cualquier cosa de `~/.specbox`; ya no
  prohíbe leer el clon del engine al que enlazan las skills (#308, UC-11009).

### Fixed

- **FreeForm con el MCP alojado.** `setup_board` crea el tablero en modo contenido y devuelve `items_content`
  en vez de fallar en el disco del servidor (#307, UC-11004). La sesión se abre al primer intento: el guardián
  de rutas sabe que el MCP es remoto por la entrada `SpecBox-MCP` de Claude Code (`http` o `mcp-remote`), no
  solo por la variable que escribe la extensión; `detect_local_root_path` responde por el transporte del
  servidor, y `/app-init` tiene su paso para el MCP remoto (#311, UC-11101).
- **Las skills de SpecBox se leen** con la plantilla de permisos de la 6.29.0 (#308, UC-11009).
- **El freno de discovery** solo actúa con `/prd` (#313, UC-11001).
- **Los scripts de las skills** (`verify`, `verify-flutter`, `canvas`, `flutter-rules`, `ds-artifact`)
  funcionan ejecutados por su enlace en `~/.claude/skills` (#314, UC-11002).
- **El lint previo al commit** no bloquea por ficheros que la configuración de ESLint ignora (#315,
  UC-11003).
- **`/prd` y `/plan` heredan** los valores escritos entre backticks o en negrita y el backend `native` (#316,
  UC-11005).
- **`/handoff`** enlaza el PRD y el plan que existen (#317, UC-11006) y valida el handoff en cualquier
  proyecto: el validador viaja con la skill (#318, UC-11007).
- **La plantilla de `CLAUDE.md`** dice dónde viven los agentes y nombra los 13 (#319, UC-11008).

### Added

- **La extensión pide la cuenta también en FreeForm.** Desde el 2026-10-30 el MCP alojado solo acepta
  conexiones con cuenta. Al elegir FreeForm, la bienvenida ofrece iniciar sesión con GitHub (gratis; el board
  sigue en el repositorio), y la vista de estado y un recordatorio diario avisan con la fecha mientras falte
  el token. `doc/runbooks/transport-auth.md` cuenta qué ve Claude Code o `mcp-remote` sin token (#312,
  UC-11013).
- **`scripts/smoke-freeform-remote.mjs`**: recorre el flujo FreeForm contra los dos nombres del MCP tras cada
  despliegue y en `/release` (`doc/runbooks/mcp-smoke-freeform.md`) (#309, UC-11012).

Las UC son del board del orquestador (`EmbedBuild/specbox-manager`, US-110 y US-111) y salen del feedback de un
usuario de FreeForm con el MCP alojado; UC-11009 sale de la UC-10808 de la 6.29.0.

### Compatibility

- Quien use FreeForm con el MCP alojado tiene que iniciar sesión con GitHub antes del 2026-10-30 (extensión o
  `npx specbox login`). Con un MCP propio por `stdio` no cambia nada.
- Un proyecto que haga `upgrade_project` recibe la plantilla de permisos nueva; `settings.local.json` no se
  toca.

### Tests

- `tests/test_freeform_content_passing.py`, `tests/hooks/freeform-path-guard.test.mjs`,
  `tests/test_freeform_path_guard.py`, `scripts/smoke-freeform-remote.test.mjs`,
  `tests/test_template_permissions.py`, `tests/test_transport_auth.py`,
  `tests/test_pre_prd_discovery_check_hook.py`, `tests/design-review/scripts-by-link.test.mjs`,
  `tests/hooks/pre-commit-lint.test.mjs`, `tests/test_app_docs_content_api.py`,
  `tests/hooks/handoff-builder.test.mjs`, `tests/hooks/handoff-validate.test.mjs`,
  `tests/test_claude_md_agents.py`. Extensión: `account-notice.test.mjs`; 210/210.

## [6.29.0] - 2026-10-27 — "Candado"

Esta versión cierra puertas: las tools de solo lectura del MCP no salen de su carpeta, el servidor remoto no
arranca sin decir cómo trata las peticiones sin token, la plantilla de proyectos pide permiso para comandos
y webs, y la extensión de VS Code no ejecuta nada de la carpeta abierta y sigue las versiones publicadas.

### Security

- Las tools de solo lectura del MCP (planes, diseños, hooks, skills, prompts de agentes, documentación de
  arquitectura e infraestructura, baselines, evidencias y logs de sesión) solo leen dentro de su carpeta:
  un nombre absoluto, con `..`, con barra invertida o un enlace que apunta fuera se responde como un nombre
  que no existe (#298).
- Un servidor remoto ya no arranca sin `SPECBOX_TRANSPORT_AUTH`, así que perder la variable en un despliegue
  no deja las tools abiertas sin token (#299).
- La imagen del servidor instala exactamente las versiones de `requirements.lock`, comprobando el hash de
  cada paquete, con `mcp` 1.30 o superior, que limita las sesiones abiertas en el transporte HTTP (#299).
- La plantilla de proyectos ya no deja ejecutar comandos ni abrir webs sin preguntar, y prohíbe leer o
  editar `~/.ssh` y `~/.specbox`, leer `.env` y usar `curl` o `wget` (#300).
- La extensión de VS Code no ejecuta código de la carpeta abierta: solo corre `install-ext.mjs` del clon
  gestionado y en una carpeta de confianza, una carpeta solo cuenta como engine si es de confianza, e
  instalar, el onboarding, configurar el MCP e iniciar sesión piden confianza (#301).
- El clon gestionado sigue las versiones publicadas (etiquetas `vX.Y.Z`), no `main` (#301).

### Changed

- **La extensión ya no actualiza el engine sola.** El clon gestionado nace en la última versión publicada y
  solo cambia cuando aceptas una: «Update now» pasa a esa etiqueta y «Later» espera. Un clon propio no se
  toca; su extensión se actualiza desde el Marketplace (#301).
- **`docker-compose.yml`** exige `SPECBOX_TRANSPORT_AUTH` y deja de pasar `GITHUB_TOKEN` y
  `SPECBOX_SYNC_TOKEN`, que ningún código usa (#299).
- Guía nueva `doc/guides/permisos.md` y sección «Permisos de Claude Code» en la plantilla de `CLAUDE.md`
  (#300).

### Compatibility

- Quien despliegue el servidor con su propia imagen o con `docker compose` tiene que declarar
  `SPECBOX_TRANSPORT_AUTH` (`off`, `grace` o `enforce`): `doc/runbooks/transport-auth.md`. Con `stdio` no
  cambia nada.
- Un proyecto que haga `upgrade_project` recibe la plantilla nueva y Claude Code vuelve a preguntar antes de
  ejecutar comandos. El modo sin preguntas se activa en `.claude/settings.local.json`, que la actualización
  no toca.

### Tests

- `tests/test_safe_paths.py` y la comprobación nueva del inventario de la superficie remota.
- `tests/test_server_main.py`: un servidor remoto sin política no arranca.
- `tests/test_template_permissions.py`: permisos y prohibiciones de la plantilla.
- Extensión: `updater-remote.test.mjs` y `autoclone.test.mjs` (un `install-ext.mjs` trampa que no se
  ejecuta, etiquetas, «Later»); 205/205.

## [6.28.0] - 2026-10-26 — "Plural"

El board pasa de «la sesión» a «las sesiones». Cada satélite del ecosistema (manager, cloud, site, projects y
mobile) manda su latido al board del orquestador, pero el board solo daba la última sesión de cada proyecto: con
dos sesiones a la vez, el panel y la app SpecBox Mobile veían solo la más reciente. Ahora el board las da todas
(EP-17, US-99). Además, la publicación de la extensión comprueba que la etiqueta es su versión.

### Security

- La lista de sesiones vivas queda cerrada a los roles públicos como el resto del board: corre con los
  derechos de quien consulta y solo la leen el servidor y el panel con su rol de servicio, que aplican la
  pertenencia al proyecto; quien no es miembro recibe lo mismo que si el proyecto no existiera (#296).

### Added

- **Todas las sesiones vivas de un proyecto (UC-10609, #296).** La migración 0034 crea la vista
  `v_project_live_sessions`: cada sesión sin terminar con latido en los últimos quince minutos, con su UC, su
  fase y si espera una respuesta. `get_live_session` devuelve `sessions`, de la del último latido a la más
  antigua; una sesión cerrada, o callada quince minutos, no sale aunque el barrido aún no la haya cerrado.

### Fixed

- **La publicación de la extensión compara la etiqueta con su versión (UC-10608, #295).**
  `sync-extension-version.sh --check-tag vX.Y.Z` se para antes de empaquetar si la etiqueta no es la versión
  de la extensión y enseña la etiqueta, la de la extensión y la del engine. Con la 6.27.0, una etiqueta puesta
  sobre el commit anterior llegó hasta la subida al Marketplace, que la rechazó por versión repetida.

### Compatibility

- `v_live_sessions` y `session` no cambian: los siguen leyendo el vistazo, el Inicio del teléfono y la ficha
  del panel. La vista nueva ya está aplicada en el board de producción.

### Tests

- `tests/test_session_heartbeats.py`: dos sesiones a la vez ordenadas por su latido, cerradas y calladas fuera,
  solo las del proyecto y la vista cerrada a los roles públicos (17 en verde; `pytest -m native_db`, 599).
- `scripts/tests/test-sync-extension-version.sh`: 22 comprobaciones, 5 nuevas.

## [6.27.0] - 2026-10-25 — "Bolsillo"

El board cabe en el bolsillo: el engine le cuenta qué hace cada sesión, qué decisiones esperan a una
persona y qué eventos merecen un aviso. Es la parte del engine que el panel y la app SpecBox Mobile
necesitan para ser una torre de control de las sesiones en autopilot: verlas vivas, resolver una decisión
sin volver al terminal y recibir avisos (EP-17, US-99 y US-100).

### Security

- El latido de una sesión solo lleva campos enumerados o de forma fija (proyecto, desarrollador, UC, fase,
  espera y horas), nunca texto de specs, prompts ni rutas. Su tabla queda cerrada a los roles públicos;
  solo los miembros del proyecto la escriben y la leen, una sesión ajena no se sobrescribe y lo ajeno
  responde como lo inexistente (#289).
- El hook del latido usa la credencial del dispositivo, nunca bloquea ni escribe en la conversación, y un
  fallo queda en `.quality/logs/heartbeat.log` como mucho una vez por minuto (#289).
- Las decisiones aplazadas aplican la pertenencia al proyecto en cada tool y lo ajeno responde como lo
  inexistente. Se rechazan las que llevan credenciales y las que nunca se aplazan (irreversibles o que
  definen la feature), y la sesión que las recoge al arrancar las recibe marcadas como datos, no como
  instrucciones (#290).
- Los eventos de aviso no guardan texto de specs ni datos personales, su tabla queda cerrada a los roles
  públicos y un evento que no se puede apuntar nunca impide el cambio del board (#291).

### Added

- **Latido de cada sesión de Claude Code (UC-9901, #289).** El hook `session-heartbeat.mjs` (SessionStart,
  PostToolUse, Notification, UserPromptSubmit y SessionEnd) calcula la UC, la fase y si la sesión espera
  una respuesta, y lo envía al cambiar algo o cada dos minutos desde un proceso aparte con un tope de 3 s.
  Migración 0031 `session_heartbeats`, vista `v_live_sessions` (una sesión sin latido en 15 minutos deja de
  contar como viva) y `close_stale_sessions()` cada 5 minutos con pg_cron. Tools `report_session_heartbeat`
  y `get_live_session`. Cliente MCP mínimo para hooks (`.claude/hooks/lib/mcp-client.mjs`).
- **Decisiones aplazadas del autopilot en el board (UC-9902, #290).** Con `autopilot.queue_enabled` y una
  opción por defecto, lo que antes se preguntaba se aplaza: la sesión sigue con esa opción y publica la
  decisión con su UC, su pregunta y sus opciones (migración 0032 `autopilot_decisions`). Una persona la
  resuelve desde el panel, la app u otra sesión, queda quién, cuándo y qué opción, y `session-start` la
  pone al principio del contexto de la sesión siguiente una sola vez. Tools `publish_decision`,
  `list_pending_decisions`, `resolve_decision` y `take_resolved_decisions`.
- **Eventos que merecen un aviso (UC-10001, #291).** Migración 0033 `notification_events`: una fila por
  cambio (`event_key` único) que escriben cinco triggers en la misma transacción: UC hecha, historia
  cerrada, UC lista para aceptar (la misma regla que la vista del panel), sesión que espera una respuesta y
  sesión que se para con una UC abierta. El panel los convierte en avisos para el teléfono.

### Fixed

- **El linter de commit analiza proyectos Dart 3.12 (UC-9707, #288).** Dart 3.12 rechaza
  `--no-fatal-infos`, así que ningún commit con ficheros Dart pasaba `pre-commit-lint`. El hook llama a
  `dart analyze` sin opciones: los avisos siguen bloqueando y los infos no. Mismo cambio en
  `post-implement-validate` y en las versiones en bash.
- **`implement-checkpoint.mjs` vuelve a guardar el checkpoint**: le faltaba importar `join` (#289).

### Changed

- `heartbeat-sender-hook` sale de la lista de funcionalidades de `ENGINE_VERSION.yaml`: ese hook ya no
  existe y su papel lo cumple `session-heartbeat`.

### Compatibility

- Las migraciones 0031, 0032 y 0033 ya están aplicadas en el board de producción y el MCP alojado ya sirve
  las tools nuevas.
- El hook del latido llega con la plantilla de `settings.json`. Los proyectos ya creados lo reciben al
  propagar la plantilla; sin él, el panel y la app no ven sus sesiones en vivo, y nada más cambia.
- Sin `autopilot.queue_enabled` (por defecto, apagado), el autopilot pregunta como antes.

### Tests

- Pruebas nuevas, todas verdes: `test_session_heartbeats.py` y `tests/hooks/session-heartbeat.test.mjs`
  (UC-9901), `test_autopilot_decisions.py`, `tests/hooks/decisiones.test.mjs` y `autopilot.test.mjs`
  (UC-9902), `test_notification_events.py` (UC-10001) y tres escenarios de Dart en `hook-channels`
  (UC-9707). En total, 2.721 pruebas de Python y 206 de hooks en verde.

## [6.26.1] - 2026-10-22 — "Extensión"

La extensión de la 6.26.0 no llegó al Marketplace: rechazó su icono, de 1200×1200, porque ahora admite
como mucho 1024×1024. Esta versión es la 6.26.0 con el icono reescalado (UC-9606).

### Fixed

- **El icono de la extensión mide 1024×1024**: el mismo dibujo, reescalado, para que el Marketplace
  acepte la publicación (#286).

### Tests

- `vscode-extension/tests/marketplace-icon.test.mjs` falla si el icono que declara `package.json` pasa
  de 1024×1024 (202 pruebas en la extensión, todas verdes).

## [6.26.0] - 2026-10-22 — "Extensión"

La extensión de VSCode deja de borrar las skills en Windows y dice qué falta. Una persona de la
comunidad instaló el engine, inicializó un proyecto y se quedó sin las 26 skills de SpecBox: la
segunda instalación borró, a través de los junctions de `~/.claude/skills`, lo que había en la copia
gestionada del engine. El diagnóstico decía «Engine: Not installed» y «Skills 28/54», y el aviso tras
actualizar pedía un asistente que no existe. Cierra la US-96 (EP-03).

### Security

- La extensión ya no puede borrar ficheros fuera de su carpeta a través de un acceso de
  `~/.claude/skills`: si un acceso apunta a otra carpeta (la copia del engine o una carpeta propia de
  la persona), se quita el acceso y lo que hay detrás no se toca (#279).
- La reparación de la copia del engine solo escribe en `~/.specbox/specbox-engine` y solo los ficheros
  que git da por borrados: nunca descarta un cambio ni toca una copia en otra carpeta (#281).

### Fixed

- **Reinstalar no borra a través de los enlaces.** Un acceso de `~/.claude/skills` que ya apunta a su
  carpeta del engine se deja como está; uno que apunta a otra se quita solo (`unlink` o `rmdir` sin
  recursión) y esa carpeta conserva sus ficheros; el borrado recursivo queda para carpetas reales
  (UC-9601, #279).
- **El aviso tras actualizar no contradice al panel.** Usa la misma comprobación de MCP que la fila
  «MCP SpecBox» (también `~/.claude.json`), dice que comprueba la configuración global de este
  ordenador y nombra «SpecBox: Inicializar Proyecto» con un botón que lo ejecuta (UC-9605, #284).

### Added

- **La copia gestionada se repara sola.** Al arrancar la extensión, y antes de que «Instalar Engine»
  enlace las skills, `git ls-files --deleted` + `git checkout-index -u` reponen lo borrado en
  `~/.specbox/specbox-engine` y un aviso dice cuántas skills ha recuperado. Nunca pisa un fichero
  modificado ni toca una copia del engine en otra carpeta (UC-9602, #281).
- **Workflow `extension-windows.yml`**: las pruebas de skills con junctions reales en `windows-latest`
  (Node 20, 22 y 24) en cada PR que toca la instalación o el diagnóstico.

### Changed

- **«Instalar Engine» comprueba las skills que deja.** El aviso final cuenta las skills cuyo `SKILL.md`
  se puede leer, no los accesos creados, y si falta alguna de las 26 las nombra y ofrece la
  comprobación de salud en vez de dar la instalación por buena (UC-9603, #282).
- **El diagnóstico separa engine y skills.** La fila Engine enseña la versión cuando el engine se
  encuentra (también en el panel lateral y la barra de estado); el contador de skills cuenta solo las
  26 de SpecBox (0/26 … 26/26); el informe y el panel nombran las que faltan y la acción que las
  repone, y «Comprobar Salud» actualiza el panel con sus mismas cifras (UC-9604, #283).

### Compatibility

- Quien perdió las skills las recupera al actualizar la extensión, sin ejecutar nada.
- `engineInstalled` sigue significando «engine y skills completas»: los comandos que habilitaba se
  habilitan igual.
- Los runners de Windows no reproducen el borrado original (allí `rmSync` quita el junction limpio);
  lo cubren las pruebas con un sistema de ficheros simulado, que fallan con el código anterior.

### Tests

- 39 pruebas nuevas en la extensión (201 en total, todas verdes): `skills-junction` (10),
  `skills-restore` (8), `skills-install-summary` (7), `skills-diagnosis` (7) y `update-notice` (7).

## [6.25.0] - 2026-10-10 — "Lienzo"

Las pantallas que se diseñan en Claude Design llegan al proyecto. `/plan` crea un lienzo por feature
con el sistema de diseño del proyecto instalado. `/design-review import` trae los artboards aprobados
como HTML que funciona sin el motor del lienzo, y `/design-review comments` convierte los comentarios
del lienzo en correcciones o en feedback de un criterio. Además, cada hook avisa o bloquea por el
canal que llega al agente. Cierra la épica EP-16 (US-92) y la US-93 en el engine.

### Security

- Las guardias bloquean de verdad, antes de la acción y con el motivo para el agente (`exit 2`):
  `no-bypass-guard` para `--no-verify`, los push forzados que no son `--force-with-lease` y
  `reset --hard`, y `commit-spec-guard` para un commit en main de un proyecto spec-driven (#265).
- `pre-commit-lint` pasa el linter del repositorio a los ficheros del commit antes de hacerlo, y los
  avisos que no bloquean llegan al agente como nota (`additionalContext`); una prueba recorre todos
  los hooks registrados (#265).
- La puerta de diseño bloquea una página que lleve piezas del motor del lienzo (`support.js`,
  `<x-dc>`, `DCLogic`, `/_blob/`…) (#266).

### Added

- **`/design-review import <feature> <artboard…>`** trae los artboards aprobados de un lienzo a
  `doc/design/<feature>/`: su fuente, una vista HTML congelada (pintada con el motor del propio lienzo
  y guardada sin él, que se abre sin conexión y da 0 píxeles distintos frente a la viva), una vista
  del lienzo con dirección y versión, y el manifiesto `claude-design.json`. Si nada cambió, no escribe
  nada, y `--states` congela cada estado de una pantalla como vista aparte (#266, #268).
- **Lienzo por feature en `/plan`** (Paso 6.0b), con la herramienta `Artifact` y el tipo Design:
  `canvas.mjs scaffold` coloca dos artboards por pantalla (1440 y 390) desde el brief, con el sistema
  del proyecto instalado y sus componentes reales. Sin la herramienta, la plantilla o la sesión de
  claude.ai, dice cuál falta y sigue con Stitch. La crítica de 6.4b revisa la copia congelada (#268).
- **Sistema del proyecto para el lienzo** (`/visual-setup` 2.9.3, `ds-artifact.mjs`): publica
  `design-system.tokens.json` como Artifact del tipo Design System, con tokens validados, un
  `tokens.css` compilado que la página adopta, Google Fonts y los componentes compilados si los hay.
  El lienzo pinta con sus valores sin declarar variables y su editor ofrece los colores y estilos del
  sistema (#267).
- **`/design-review comments <feature>`** convierte cada hilo del lienzo en una corrección en su
  artboard o, si es un cambio de alcance, en un feedback del AC afectado (pasos de `/feedback`) sin
  tocar el lienzo; contesta en el hilo, lo resuelve y lo apunta con `canvas.mjs comment-record` (#269).
- Informes de las pruebas reales en `doc/research/claude-design-import/` (#266-#269).

### Changed

- `/plan` deja de usar `DesignSync` para el lienzo: un proyecto de claude.ai/design sincronizado no se
  puede instalar en un lienzo, según la prueba real de `sistema-instalable.md` (#267, #268).
- `/implement` (Paso 4) parte de la vista congelada cuando la pantalla viene de un lienzo (#266).
- `claude_design_status` devuelve la dirección del sistema publicado (`design_system_artifact`) y el
  siguiente paso del lienzo (#268).
- La ficha de `/design-review` en la extensión explica `import` y `comments`.

### Compatibility

- Los proyectos que reciban la plantilla nueva de hooks con `upgrade_project` pasan a ver bloqueados
  los commits en main si son spec-driven, los push forzados, `reset --hard` y los commits que no pasan
  su linter; la propagación a los satélites va en UC aparte.
- El motor del lienzo (`artifact-type/dc-runtime.js`) se lee de cada lienzo solo para pintar: no se
  copia al proyecto ni se versiona en el engine.

## [6.24.0] - 2026-10-10 — "Criterio"

El engine generaba diseño (Stitch, Claude Design, tokens, DESIGN.md), pero no lo juzgaba ni lo
verificaba. Esta versión le da criterio: un brief y una dirección por pantalla antes de dibujar, una
crítica de cada candidato y una verificación con capturas y reglas de cada pantalla implementada, en
web y en Flutter. De paso arregla las puertas que no avisaban: ni la de diseño ni los hooks
condicionados se ejecutaban en una sesión real. Es la épica EP-16 (US-90 y US-91) y la US-93 del
board del orquestador.

### Security

- Los hooks condicionados se ejecutan en las sesiones reales. Sus condiciones estaban escritas como
  expresiones regulares (`Bash(.*git commit.*)`, `Write(src/.*)`) y, para Claude Code, son reglas de
  permisos: ninguna se disparaba. Ahora `no-bypass-guard` ve `--no-verify`, `push --force` y
  `reset --hard`; `spec-guard`, la escritura de código sin UC o en main; y los hooks de `git commit`
  y `git push`, cada commit y cada push. Todavía avisan sin bloquear: el bloqueo llega con UC-9302
  (#262).
- `design-system-gate` comprueba también `gh pr create`: en autopilot, una PR con código que se sale
  de los tokens del sistema no se crea (#262).
- La puerta de diseño avisa al agente cuando escribe una página de interfaz sin diseño, en vez de
  callar (#260).

### Added

- **`/design-review`**: brief (usuario, tres preguntas, datos reales y superficie) y dirección visual
  revisada contra lo que saldría por defecto, por pantalla. Sin brief no hay diseño. Incorpora
  contenido de frontend-design, Impeccable, make-interfaces-feel-better, emil-design-eng y
  taste-skill con su atribución y sus licencias (#256).
- **`/design-review verify`**: capturas de página completa a 1440 y 390 (este como móvil táctil),
  desbordamiento con los elementos que sobresalen y reglas con selector, texto y línea (texto con
  degradado, borde lateral, eyebrow, `transition: all`, emoji como icono, contraste, áreas de 44 px,
  cifras tabulares, estados de los controles y movimiento reducido). Un revisor aislado puntúa con la
  rúbrica de 8 criterios y devuelve Block, Needs changes o Approve con los tres problemas
  prioritarios. Usa el Playwright del proyecto y no instala nada (#259).
- **Flutter**: capturas a 390 y 820 con las pruebas de widgets, sin simulador ni dependencias nuevas;
  desbordamientos con su línea y reglas del código Dart (48 dp, escala de texto, movimiento,
  Material 3) (#263).
- **Paso 6.5 de `/implement`**: verifica cada pantalla implementada, con una ronda de corrección que no
  inventa datos y el veredicto en la PR y en la evidencia de los AC. `specbox.design_review.mode`
  (`warn` por defecto, `block` u `off`) y el hook `design-review-gate.mjs` deciden si un «Block» para
  el paso a revisión (#261).
- **Crítica de candidatos en `/plan`** (Paso 6.4b): cada pantalla de Stitch o Claude Design la revisa
  un subagente aislado, con una sola edición y quedándose con la mejor versión (#257).
- **Guía de hooks** (`doc/guides/hooks.md`) e informe de impacto de los hooks que no saltaban
  (`doc/research/hooks-que-no-saltaban/`) (#262).
- La prueba comparativa de las capas de diseño (`doc/research/design-review-benchmark/`) (#255).

### Changed

- `/visual-setup` propone una dirección propia a partir de la audiencia y los JTBD, en vez de
  estéticas prefabricadas, y deja escrito lo que se rehúsa; el DESIGN.md lee el brand kit que escribe
  y lleva esa lista (#258).
- `/implement` genera las pantallas que faltan con la cadena de `/plan` (validación del prompt, marca
  de candidato y crítica), no llamando a Stitch directamente; el agente de interfaz toma colores,
  tipografía y espaciado de los tokens del sistema, nunca del HTML candidato (#260).
- `no-bypass-guard`, `spec-guard` y `uc-lifecycle-guard` leen la entrada que manda Claude Code
  (`tool_input`) (#262).

### Compatibility

- En proyectos con `design-system.tokens.json`, `design-system-gate` puede parar ahora un
  `gh pr create` en autopilot; `specbox.design_gate.mode` lo cambia.
- En el engine, `pre-commit-lint` empieza a ejecutarse después de cada commit (`gga run` o el linter
  del repo). Los proyectos reciben la plantilla nueva de hooks con `upgrade_project`.
- La verificación de pantallas avisa por defecto: ningún proyecto se bloquea sin pasar a `block`.

### Tests

- `tests/design-review/verify.test.mjs` y `flutter.test.mjs` (con Playwright y Flutter reales si
  están; si no, se saltan), `tests/hooks/design-gate.test.mjs`, `design-review-gate.test.mjs`,
  `settings-if-syntax.test.mjs` y `hook-input-shape.test.mjs`, y sus envoltorios en pytest.
- Sesiones reales de Claude Code para las condiciones de los hooks: antes 0 disparos, ahora 21 de 21
  esperados y ninguno de más.

## [6.23.0] - 2026-10-07 — "Poda"

La 6.21.0 anunció que los milestones se irían en la 6.23.0 y lo avisó en cada respuesta durante
dos versiones: esta los quita. Con la poda sale también la última tool que leía el disco del
servidor alojado sin recibir una ruta. Es la parte del engine de US-78 (UC-7807) y de US-86
(UC-8905) del board del orquestador.

### Security

- `get_board_diff` ya no abre ficheros del servidor: compara las dos instantáneas del board que
  envía el cliente (`from_content`, `to_content`). Sin ellas, el MCP alojado responde
  `CLIENT_CONTENT_REQUIRED` antes de abrir nada, así que una llamada ya no puede leer ni sondear
  ficheros `.json` del servidor con un `board_id` o un nombre de instantánea que salga de la
  carpeta; con el MCP local esos nombres se rechazan (`VALIDATION_FAILED`) (UC-8905, #252).
- El inventario de tools registradas falla también si una tool lee relativo al directorio de
  trabajo del servidor (`Path("…")` relativo, `Path.cwd()`, `os.getcwd()` o una constante `Path`
  relativa de su módulo) sin pasar por la guarda remota, para que no vuelva a aparecer otra.

### Removed

- Las tools `set_uc_milestone`, `set_uc_milestone_batch`, `get_milestone_status`,
  `rebalance_milestones` y `milestone_acceptance_check` (UC-7807, #250). El servidor registra 194
  tools.
- El parámetro `milestone` de `update_uc`, `update_us`, `add_uc` y `get_satellite_queue`: una
  llamada con él es un error de validación. `update_us` deja de propagarlo a sus UC
  (`propagate_milestone`, `propagated_to_ucs`).
- `blocks_milestone` en `get_cross_repo_dependencies` y `milestone_moves` en `get_board_diff`.

### Changed

- `update_uc_batch` rechaza la entrada que trae `milestone` (`MILESTONES_REMOVED`, con las épicas
  como alternativa) y aplica las demás.
- `get_board_diff` acepta `from_content` y `to_content`.

### Compatibility

- Una llamada a una tool de milestones recibe un error de tool desconocida. Las épicas agrupan el
  trabajo: `add_epic`, `set_us_epic`, `list_epics` y `get_epic`.
- Quien guardaba instantáneas en `.quality/board_snapshots` las sigue usando con el MCP local; con
  el alojado, las envía como contenido.

### Tests

- `tests/test_milestones_removed.py` sustituye a `test_milestone_deprecation.py`: las cinco tools no
  están registradas, ninguna tool acepta `milestone`, una llamada con él se rechaza y
  `update_uc_batch` responde `MILESTONES_REMOVED`.
- `tests/test_board_operations.py`, `tests/test_client_path_guard.py` y
  `tests/test_remote_surface_inventory.py` cubren UC-8905.

## [6.22.2] - 2026-10-07 — "Mesura"

La 6.22.1 hizo que la extensión preguntara quién eres cada 30 minutos en vez de cada minuto, pero
la pestaña de cambios del Marketplace no lo contaba: enseña el `CHANGELOG.md` de la extensión,
parado desde la 6.6.0, y `/release` solo escribía el de la raíz. Parte del engine de US-89
(UC-8903) del board del orquestador.

### Changed

- `vscode-extension/CHANGELOG.md` vuelve a decir qué cambia: entrada de 6.22.1 (identidad cada 30
  minutos, al recuperar el foco tras 5 minutos y al iniciar sesión o renovar el token) y enlace a
  este fichero para 6.7.0–6.22.0 (#249).
- `/release` gana el paso 5.5.3: si la release toca `vscode-extension/`, también añade su entrada
  en `vscode-extension/CHANGELOG.md` y la incluye en el `git add` (#249).

### Compatibility

- Solo documentación: la extensión, la CLI y el servidor se comportan igual que en 6.22.1.

## [6.22.1] - 2026-10-07 — "Llave"

Con el cerrojo echado, cada uno abre con sus propios ficheros: las tools que trabajan sobre el
repositorio del cliente vuelven a funcionar con el MCP alojado sin que el servidor toque su disco.
Y el ecosistema pide a Supabase solo lo que usa. Es la parte del engine de US-86 (UC-8604 y
UC-8605) y de US-89 (UC-8901 y UC-8903) del board del orquestador.

### Security

- El modo contenido trabaja sobre los ficheros que envía el cliente en un árbol en memoria: una
  ruta de `files_content` absoluta, con `..` o con `\` se rechaza (`INVALID_FILES_CONTENT`), y
  nada de lo que hace la tool puede llegar al disco del servidor (`VirtualPath` no tiene
  `__fspath__`).
- Sin contenido, estas tools siguen respondiendo antes de resolver la ruta del cliente
  (`APP_DOCS_CONTENT_REQUIRED`, `CLIENT_CONTENT_REQUIRED`).

### Added

- **Modo contenido** (`server/app_docs/workspace.py`) — las 18 tools de documentos canónicos,
  decisiones canónicas, cola, autopilot, deriva, migración v5.29 y estado de implementación
  aceptan `files_content` (`{ruta relativa: texto}`) y responden además con `files_changed`
  (contenido completo), `files_deleted`, `files_appended` (líneas de los `.jsonl`) y
  `files_requested` (lo que la tool buscó y no llegó). Claude Design acepta `files_content`,
  `validate_stitch_prompt` `design_md_content` y `sync_multirepo_state` `settings_content`
  (US-86/UC-8604, #244).
- `CLIENT_CONTENT_REQUIRED`: el aviso de las tools que no son de documentos cuando falta el
  contenido.

### Changed

- Las skills `/app-sync`, `/queue-review`, `/discovery`, `/implement`, `/plan`, `/visual-setup` y
  `/switch-backend` envían los ficheros que lee cada llamada y aplican la respuesta en el
  repositorio; `/switch-backend` vuelve a verificar con `detect_project_backend` (UC-8605, #245).
- `REMOTE_PATH_REJECTED` queda solo para `upload_design_md_to_stitch` (usa
  `stitch_upload_design_md`) y `migrate_to_freeform_tool` (usa `switch_project_backend`).
  `claude_design_create_project` deja de pasar por la guarda: nunca usó su `project_root`.
- La extensión de VSCode pregunta quién eres al activarse, al iniciar o cerrar sesión, al renovar
  el token, al recuperar el foco si han pasado 5 minutos y cada 30 minutos en segundo plano; antes,
  cada minuto por ventana (US-89/UC-8903, #246).

### Fixed

- Cada tool lee del board native solo lo que necesita: las de una UC o una historia leen esa
  historia, las del board entero leen US y UC sin texto largo y los recuentos son un `GROUP BY`.
  Sobre el board del orquestador, `get_uc` pasa de 1.866 KB a 19 KB y las del board entero de
  1,9–3,7 MB a 137–175 KB (US-89/UC-8901, #243).

### Compatibility

- Sin cambios incompatibles. Con el MCP local (`stdio`) todo sigue igual. Con el MCP alojado, las
  tools de documentos vuelven a funcionar si la llamada trae `files_content`; sin él responden
  como en la 6.22.0. Sin migraciones de base de datos.

### Tests

- Nuevos: `tests/test_content_mode.py` (cada tool con ruta en local y con contenido en remoto da
  la misma respuesta y los mismos ficheros, sin un solo acceso a disco),
  `tests/test_board_reads_scoped.py` y `vscode-extension/tests/identity-schedule.test.mjs`.

## [6.22.0] - 2026-10-07 — "Cerrojo"

El servidor alojado deja de usar lo que no es de quien llama: la clave de Stitch de otro proyecto,
el estado de un proyecto ajeno o un fichero del disco que nombra el cliente. Y las tools de Stitch
vuelven a hablar la API de hoy. Es la parte del engine de las US-84 y US-86 del board del
orquestador.

### Security

- La clave de Stitch vive solo en la sesión MCP: `stitch_set_api_key` ya no la escribe en
  `meta.json` y ninguna tool de Stitch la lee del disco, así que otra sesión que nombre el mismo
  proyecto no puede usarla.
- En el servidor alojado, la telemetría (`report_*`, `report_heartbeat`), las lecturas de
  actividad (`get_project_activity`, `get_project_timeline`) y la evidencia de auditoría
  (`attach_audit_evidence`, `get_last_audit`) solo leen o escriben el estado de un proyecto
  registrado que quien llama puede ver. Lo demás se responde como inexistente y la lista de
  proyectos de la respuesta solo enseña los propios.
- Un nombre de proyecto solo puede ser un nombre o un `owner/repo`: nunca sale de
  `STATE_PATH/projects/` (`INVALID_PROJECT_NAME`).
- En el servidor alojado ninguna tool lee ni escribe una ruta que vive en la máquina del cliente
  (`project_path`, `project_root`, `target_path`, `design_md_path`, `orchestrator_path`), tampoco
  con el valor por defecto `"."`: responde `APP_DOCS_CONTENT_REQUIRED` o `REMOTE_PATH_REJECTED`
  antes de tocar el disco. Cambiar de backend o activar el espejo escribe solo el registro y
  devuelve `client_writes` con los dos ficheros del cliente.
- Los registros de uso de Stitch y Claude Design solo se escriben con servidor local.

### Added

- **`ProjectStateScopeMiddleware` y `project_state_dir`** (`server/coordination/project_state_scope.py`)
  — comprueban el nombre del proyecto en todo transporte y, en remoto, a quien llama (US-86/UC-8603,
  #239).
- **`ClientPathGuardMiddleware`** (`server/coordination/client_paths.py`) y
  **`envelope_result`** (`server/coordination/tool_envelope.py`, el sobre respeta el esquema de
  salida de cada tool) (UC-8604, #240).
- **Sistemas de diseño de la cuenta y proyectos compartidos** — `stitch_create_design_system` y
  `stitch_list_design_systems` sin proyecto, `stitch_list_projects(view="shared")`; generar
  pantalla envía el sistema de diseño del proyecto (UC-8501, #236).
- **`python -m server.stitch_schema`** refresca el esquema de Stitch desde `tools/list`
  (UC-8408, #227).

### Changed

- `apply_switch_transactional` y `apply_mirror_transactional`: en remoto solo el registro y
  `client_writes`; `/switch-backend` lo aplica en el repositorio (UC-8604).
- `/plan` y `/visual-setup` envían `stitch.apiKey` al empezar cada sesión; `/visual-setup` usa el
  slug del proyecto (UC-8601, #238).
- `get_version_matrix`, el benchmark y las señales de auditoría construyen la carpeta de cada
  proyecto con `project_state_dir` (UC-8606, #241).

### Fixed

- Stitch con la API de hoy (US-84): una llamada rechazada llega como error y no como `ok`
  (UC-8401); proyectos y pantallas por nombre de recurso (UC-8402); crear y actualizar sistemas
  de diseño con `designSystem` completo (UC-8403); editar y variantes con `selectedScreenIds` y
  `variantOptions` (UC-8404); modelo por defecto `GEMINI_3_8_FLASH`, con los `modelId` antiguos
  traducidos y avisados (UC-8405); HTML y captura desde las URL de `get_screen` (UC-8406);
  fuentes, esquinas y `AGNOSTIC` según el esquema del 2026-10-05 (UC-8407). PRs #226, #228–#234.
- Generar, editar y variar esperan lo que tarda Stitch (6 min) y se envían una sola vez: un tiempo
  agotado avisa de que la pantalla puede aparecer después (UC-8503, #231).
- `stitch_build_site_batched_v2` genera de verdad cada pantalla y dice cuáles fallaron (UC-8504,
  #235).
- La prueba de `commit-spec-guard` pasa igual en una PR que en `main` (UC-8502, #225).

### Compatibility

- Con el MCP alojado, las tools de documentos canónicos, decisiones, cola, autopilot, deriva,
  migración v5.29 y estado de implementación responden `APP_DOCS_CONTENT_REQUIRED` en lugar de
  usar el disco del servidor (lo que devolvían ahí no era del proyecto del cliente); se usan con
  el MCP local hasta que tengan modo contenido. El autopilot de las skills no cambia: usa su
  helper local.
- La clave de Stitch hay que enviarla en cada sesión (`stitch_set_api_key`); el servidor ya no la
  recuerda entre sesiones.
- En remoto, la telemetría de un proyecto que no está registrado a tu nombre ya no se guarda ni lo
  registra solo.
- Con el MCP local (`stdio`) todo sigue igual. Sin migraciones de base de datos.

### Tests

- Nuevos: `tests/test_stitch_key_session_only.py`, `tests/test_project_state_scope.py`,
  `tests/test_client_path_guard.py` (cada tool rechazada sin un solo acceso a disco, con las
  llamadas de fichero instrumentadas) y `tests/test_remote_surface_inventory.py` (inventario sobre
  las tools registradas, con una prueba de que cada comprobación detecta lo que debe);
  `tests/test_stitch_contract.py` valida cada llamada del cliente contra el esquema de Stitch.

## [6.21.0] - 2026-10-05 — "Gavilla"

Las historias se atan en épicas. Por encima de la historia hay una sola agrupación, la épica, con
ficha propia; su estado y su avance se deducen de sus historias, y el board, las lecturas, la
siembra y el autopilot la conocen. Los milestones, que agrupaban casos de uso de otra manera,
avisan de que se retiran. Además, el board guarda la aceptación de una persona aparte de la
verificación del agente. Es la parte del engine de las US-76, US-78 y US-83 del board del
orquestador.

### Added

- **Épicas en el board** (US-78/UC-7801) — tabla `epics` (EP-NN, nombre, objetivo, enlace, orden y
  fecha objetivo) y `user_stories.epic_id`: cada historia en una épica o en ninguna. Borrar una
  épica deja sus historias sin épica, nunca las borra. Native, con auditoría en la misma
  transacción; FreeForm, con elementos `EP` en `items.json`; Trello y Plane listan cero y
  rechazan crear con `EPICS_NOT_SUPPORTED`. Migración 0030 (y su gemela de Supabase).
- **Seis tools de épicas** (UC-7802) — `add_epic`, `update_epic`, `delete_epic`, `set_us_epic`,
  `list_epics` y `get_epic`. El estado sale de sus historias con la misma regla que el de una
  historia, el avance se cuenta por criterios (sin criterios no hay porcentaje, no un 0 %) y los
  satélites son los de sus casos de uso.
- **Las lecturas dicen la épica y el satélite** (UC-7803) — `list_us` y `get_us` traen `epic_id`
  y los satélites de la historia; `list_uc` y `get_uc`, el satélite y la épica de su historia;
  `get_board_status` suma el board épica a épica (`by_epic`, con «sin épica» al final).
- **`declare_satellites`** (UC-7803) — guarda en el board los satélites del proyecto, y
  `set_uc_satellite` valida contra esa lista también con el MCP remoto. El rechazo dice cuáles
  valen.
- **`/prd` declara la épica y la siembra la crea** (UC-7805) — `import_spec` acepta `epics`, la
  épica de cada historia y el satélite de cada caso de uso; crea o reutiliza las épicas y asigna
  las historias. El Paso 2.7 de `/prd` pregunta a qué épica va la feature salvo que el PRD lo diga
  (`decision_key` `feature_epic_assignment`, siempre `ask`).
- **El autopilot trabaja por épica o por satélite** (UC-7804) — `find_next_uc` acepta `epic` y
  `satellite`: con épica, las UC van en el orden de sus historias, la que tiene trabajo en curso
  primero, y al acabar devuelve `None`. `/implement EP-NN` encadena las UC de la épica y para.
- **Aceptación humana de cada UC** (US-76/UC-7601) — tabla `uc_acceptances`: la verificación de
  `mark_ac` la firma la sesión que marca; la aceptación la da una persona desde el panel. La
  aceptación se anula sola si la UC sale de hecha o un criterio visible queda sin hacer. `get_uc`
  devuelve `human_acceptance` por UC y `verified` por criterio (`accepted` queda como alias).
  Migración 0029 (y su gemela).
- **La métrica norte, en público** (UC-7606) — `site_activity` publica `north_star`: desde la
  fecha de lanzamiento, las UC cerradas, las que tienen la evidencia completa, las aceptadas por
  una persona y su porcentaje. `site_showcase` dice quién verificó cada criterio y quién y cuándo
  aceptó la UC fijada.

### Changed

- Re-sembrar una historia que ya existe no le cambia el estado, y el título deja de llevar marcas
  `[satélite]` y repite el identificador una sola vez (UC-7802, UC-7805).
- `get_cross_repo_dependencies` reconoce identificadores de cualquier longitud (UC-7803).
- Las plantillas FreeForm llevan `epic` en la historia y `satellite` en el caso de uso (UC-7806).

### Deprecated

- **Los milestones se retiran en la 6.23.0** (UC-7806). Usa las épicas en su lugar.
  `set_uc_milestone`, `set_uc_milestone_batch`, `get_milestone_status`, `rebalance_milestones` y
  `milestone_acceptance_check` siguen funcionando en la 6.21 y la 6.22, llevan `[DEPRECATED …]`
  en su descripción y responden con `deprecation` (`since: 6.21.0`, `removed_in: 6.23.0`,
  `use_instead`). El parámetro `milestone` de `update_uc`, `update_uc_batch`, `update_us`,
  `add_uc` y `get_satellite_queue` avisa solo cuando se usa. La documentación, las plantillas y
  las skills ya no los enseñan.

### Security

- Cada lectura del backend native comprueba que la sesión es miembro del proyecto que lee, con la
  misma comprobación y el mismo registro que las escrituras. Un token revocado ya no lee.
- Abrir sesión en un proyecto que ya tiene miembros no da ningún rol: hay que serlo antes, y el rol
  que se tenía se conserva. Solo se recibe rol al crear un proyecto o al adoptar uno sin miembros.
- Las tablas `epics` y `uc_acceptances` están cerradas a los roles públicos, la aceptación solo la
  escribe el panel y las vistas públicas solo conceden lectura.

### Compatibility

- Sin cambios incompatibles. Migraciones 0029 y 0030, aplicadas en producción. Sin épicas, el
  board, las lecturas y `find_next_uc` dan el mismo resultado de siempre. `/switch-backend`
  todavía no migra las épicas entre backends.

### Tests

- Nuevos: `tests/test_epics.py`, `tests/test_epics_tools.py`,
  `tests/test_board_reads_epic_satellite.py`, `tests/test_import_spec_epics.py`,
  `tests/test_find_next_uc_epic.py`, `tests/test_milestone_deprecation.py` y
  `tests/test_uc_acceptances.py`; `tests/test_tenant_isolation.py` clasifica cada lectura y falla
  con una lectura nueva sin clasificar.

## [6.20.0] - 2026-10-04 — "Cableado"

Los hooks que SpecBox promete llegan conectados. La plantilla de los proyectos no activaba siete
hooks que el engine sí usa; un proyecto podía configurar hooks cuyos ficheros no tenía sin que nada
avisara (le pasaba al propio panel del ecosistema desde junio), y el `CLAUDE.md` del engine nombraba
menos de lo que hay. Es la parte del engine de la US-72 del board del orquestador.

### Added

- **La plantilla de los proyectos activa los hooks que el engine instala** (US-72/UC-7201) —
  `templates/settings.json.template` registra `session-start`, `pre-read-budget-guard`,
  `context-budget-guard`, `file-ownership-guard`, `freeform-path-guard`,
  `pre-prd-discovery-check` y `app-docs-sync-guard` con el mismo evento, matcher, condición y tiempo
  que el engine. Ninguno bloquea por defecto. Un `onboard_project` nuevo los recibe todos.
- **«Comprobar salud» avisa si un hook configurado no existe** (UC-7202) — en cada proyecto abierto
  lee su `.claude/settings.json` y el global, resuelve cada script como Claude Code (relativo al
  proyecto, `$CLAUDE_PROJECT_DIR`, `~` y `$HOME`) y, si alguno falta, Hooks sale pendiente y los
  nombra uno a uno. Antes solo contaba los hooks globales.
- **Workflow `hooks.yml`** (UC-7201, UC-7203, UC-7204) — corre las pruebas de los hooks, la paridad
  de la plantilla y el inventario de `CLAUDE.md` en cada PR que los toca, en segundos.

### Changed

- **`CLAUDE.md` nombra lo que hay** (UC-7203) — árbol con los 28 hooks y los 13 agentes, y tablas
  de skills (25) y hooks (28) completas; `branch-guard` figura como sustituido por `spec-guard` y
  `post-implement-validate` como manual.
- **El auditor de `/audit` es AG-11** (UC-7203) — compartía AG-10 con Developer Tester. El fichero
  conserva su nombre para que el inventario publicado no cambie de clave.
- `/implement` ya no atribuye a `branch-guard` el bloqueo de main (lo hace `spec-guard`) y
  `/stripe-connect` ya no llama a `mcp-report.mjs`.

### Fixed

- **Pruebas de los hooks que dependían del ordenador o de módulos borrados** (UC-7204) — fuera la
  prueba huérfana `native-claim-revalidate.test.mjs` (el módulo se renombró en UC-613 y su prueba
  nueva cubre lo mismo) y el caso de `mcp-report.mjs`, retirado en la 6.1.0; la prueba de
  `pre-commit-lint` corre aislada del linter del ordenador (en un portátil pasaba con gga y en CI
  fallaba con ruff).
- `implement-healing.mjs` ya no lanza `mcp-report.mjs`, que no existe desde la 6.1.0.
- **`/compliance` exige los hooks que la plantilla instala** (US-75/UC-7501) — la lista de
  `specbox-audit.mjs` estaba escrita a mano: exigía `mcp-report.mjs` y `lib/http.mjs`, retirados en
  la 6.1.0 (cualquier proyecto salía con dos «Missing»), daba por crítico `branch-guard` y no
  conocía los hooks nuevos. Ahora `.quality/scripts/audit-hooks.mjs` la deriva de
  `templates/settings.json.template` y de los ayudantes de `/implement`, con los módulos de `lib/`
  que importan.

### Compatibility

- 100% backwards-compatible y sin migraciones. Ningún hook nuevo bloquea por defecto. Un proyecto
  existente recibe la plantilla nueva con `upgrade_project`, pero esa tool devuelve los ficheros
  regenerados enteros: en un repo con configuración propia conviene añadir las entradas nuevas a su
  `settings.json` conservando lo suyo, como se hizo en los satélites del ecosistema.

### Tests

- Nuevos: `tests/hooks/settings-template.test.mjs` (4; con la plantilla anterior fallan 2),
  `tests/docs/claude-md-inventory.test.mjs` (6; con el `CLAUDE.md` anterior fallan 5) y
  `vscode-extension/tests/health-hooks.test.mjs` (4) y `tests/hooks/compliance-required-hooks.test.mjs`
  (4). Hooks 84/84 y `test-hooks.mjs` 22/22 en local y en Linux; extensión 155/155; autoaudit de
  `/compliance` del engine: 100.

## [6.19.0] - 2026-10-04 — "Escaparate"

Lo que el engine enseña en público cuadra con lo que tiene. La home de `specbox.build` enseña en
vivo una UC real de nuestro board con los recibos de sus criterios, sin exponer nada interno; el
inventario del site cuenta las mismas tools que lista el MCP y deja de contar lo retirado; el
changelog conserva los nombres de código, y el hook que bloquea escribir sin leer deja de decir
que SpecBox aporta la velocidad: la velocidad la pone el modelo; SpecBox, el control y la calidad.
Es la parte del engine de la US-70 del board del orquestador.

### Added

- **Escaparate público de la home** (US-70/UC-7001) — `site_showcase`, vista pública de solo
  lectura: de cada UC fijada en `site_showcase_pin` (solo del board `EmbedBuild/specbox-manager`,
  lo impone un CHECK), sus criterios sin los internos y, de cada recibo, tipo, etiqueta, fecha,
  resultado y el nombre público de quien lo acepta (`site_showcase_signer`); de cada US fijada,
  hechas y totales sin archivadas. Migración solo de Supabase (`migration_twins.yaml`), aprobada
  en `surface_allowlist.yaml` y aplicada en producción el 2026-10-04.
- **`server/db/migration_twins.py`** (UC-6202) — comprueba que cada migración de
  `server/db/migrations` tiene su copia idéntica en `supabase/migrations` (falta, difiere,
  duplicada, solo de Supabase sin declarar, nombre mal formado); `--fix` regenera las copias. Lo
  ejecuta `db-surface-check.yml` antes de montar Postgres.

### Changed

- **La foto de actividad cuadra** (UC-7002) — `site_activity` publica todos los estados (los
  archivados aparte) y su total es la suma.
- **El inventario del site cuenta lo que lista el MCP** (UC-6201) — `site_publish` toma las tools
  del registro del servidor, lo mismo que devuelve `tools/list`: 192, no 126. Si `engine_root` no
  es el checkout importado, se niega en vez de publicar las tools de otro engine.
- **Y deja de contar lo retirado** (UC-6209) — tras cada UPSERT, un DELETE de los agentes, tools y
  skills que ya no están en el inventario. Una superficie vacía no borra nada y, si el UPSERT
  falla, no se borra nada.
- **Los eventos de AC dicen a qué UC pertenecen** (UC-6405) — `mark_ac`, `unmark_ac`, `update_ac`,
  `set_ac_internal` y la creación y el borrado de criterios guardan `uc_id` en el `audit_log`,
  porque AC-01 existe en todas las UC. El histórico no se rellena: se podría deducir por la hora,
  pero sería una deducción, no un dato.
- **Cada migración del board tiene una sola versión** (UC-6202) — las doce copias de
  `supabase/migrations` que divergían se regeneran byte a byte, y 0004–0006 se crean con la fecha
  en que se aplicaron en producción.
- **El bloqueo de `quality-first-guard` explica sin el lema invertido** (UC-7006) — fuera
  «SpecBox provides speed. YOUR job is QUALITY.»; sigue diciendo qué se bloqueó, por qué y qué
  hacer. El mismo lema estaba al revés en `CLAUDE.md` y en la plantilla del `CLAUDE.md` de los
  proyectos («La velocidad ya está resuelta por el sistema»).

### Fixed

- **El changelog del site conserva los nombres de código** (UC-6210) — el parser de
  `site_publish` quitaba todos los `_`, `*` y comillas de código, y 565 de sus 1.078 ítems
  llegaban mutilados («sitepublish»). Ahora el código se conserva y la negrita o la cursiva solo se
  quitan si rodean texto.
- `CLAUDE.md` ya no pone de ejemplo la skill `remote`, eliminada, y la skill de release ya no
  manda revisar un directorio `commands/` que no existe.

### Security

- La home pública nunca enseña el detalle de un recibo ni los criterios internos, solo enlaza a
  `specbox.build` o al repositorio público del engine, y solo puede enseñar UC del board del
  orquestador: fijar una de otro proyecto lo rechaza la base de datos.
- Las tablas del escaparate son privadas (seguridad por filas sin políticas ni privilegios para
  los roles públicos), y las tres vistas públicas (`site_activity`, `site_stats` y
  `site_showcase`) solo admiten lectura: nadie puede escribir en ellas desde la API pública.
- `site_publish` se niega a publicar el inventario de un engine que no es el checkout importado,
  y un inventario vacío nunca vacía las tablas del site.

### Compatibility

- 100% backwards-compatible. La migración del escaparate es solo de Supabase y ya está aplicada
  en producción; el runner del board no la necesita. Los proyectos reciben la plantilla corregida
  del `CLAUDE.md` en su próximo `upgrade_project`.

### Tests

- Nuevos: `tests/test_site_showcase.py` (9; publicar el detalle, quitar el filtro de enlaces o no
  cerrar las escrituras lo hacen fallar), `tests/test_migration_twins.py` y
  `tests/hooks/quality-first-guard.test.mjs` (4). El inventario se compara con lo que un cliente
  MCP real recibe en `tools/list` (`site-inventory.yml`, en cada PR que toca `server/`), y crecen
  las pruebas del parser del changelog, del borrado del inventario y del `audit_log`.

## [6.18.0] - 2026-10-02 — "Mudanza"

El servidor alojado se muda a `mcp.specbox.build` y los clientes se mudan solos, sin que nadie
pierda la conexión. Es la parte del engine de la épica de dominios del orquestador (D19): el
site ya vive en `specbox.build`, el portal en `projects.specbox.build` y el correo sale de
`@specbox.build`. Cierra la US-51 del board del orquestador.

### Added

- **El servidor responde en `mcp.specbox.build`** (US-51/UC-5101) — y en su nombre anterior,
  `mcp-specbox-engine.jpsdeveloper.com`, que es el mismo servicio y no tiene fecha de retirada.
- **`scripts/check-mcp-hosts.mjs`** (UC-5101) — compara los dos nombres: misma versión, token
  inválido rechazado, la misma respuesta sin token (vale en la gracia y después) y, con
  `--with-device-token`, sesión abierta con el token del ordenador, que nunca se imprime. Corre
  cada lunes sin token (`.github/workflows/mcp-hosts.yml`) y con token en el Paso 6.7 de
  `/release`.

### Changed

- **La extensión y `specbox login` usan `mcp.specbox.build`** (UC-5102) — una instalación nueva
  configura Claude Code con el nombre nuevo.
- **Las entradas antiguas se mudan solas, con copia** (UC-5102) — `claudeUsesHelper()` da
  `false` si `SpecBox-MCP` apunta al nombre anterior, así que la extensión actualizada
  reconfigura Claude Code: reescribe al nombre nuevo la entrada de usuario y las locales de cada
  proyecto, y antes guarda las entradas tal como estaban en
  `~/.specbox/backups/claude-mcp-<fecha>.json` (0600, sin el valor de ningún `Authorization`).
- **Una sola credencial para los dos nombres** (UC-5102) — `accountFor()` traduce el nombre
  anterior al nuevo y el almacén copia a la clave nueva la credencial guardada con la antigua la
  primera vez que la lee; `specbox logout` borra las dos.
- **Enlaces publicados a specbox.build** (UC-5202, UC-5302, UC-5401) — README (ES/EN), página del
  Marketplace, página de npm, skill de release y docstring de `site_publish`; contacto
  `hola@specbox.build` en la licencia comercial y en la guía de contribución; la skill `/prd` y
  `set_ac_internal` nombran el portal en `projects.specbox.build`; `SECURITY.md`, el runbook de
  autenticación de transporte y las guías de conexión nombran `mcp.specbox.build`.

### Fixed

- `test_parse_changelog_latest_version` ya no exige una sección «Added» en la última entrada:
  una release de parche puede traer solo «Changed» o «Fixed».

### Security

- La mudanza nunca saca la credencial del almacén seguro del sistema: se copia de una clave a
  otra dentro del mismo almacén, sin pasar por un fichero ni por la salida de una orden.
- La copia de las entradas de Claude Code que se guarda antes de reescribirlas solo la puede leer
  su usuario (0600) y nunca lleva el valor de una cabecera `Authorization`.
- La comparación de los dos nombres no imprime el token, y la que corre en GitHub lo hace sin
  token: ningún token con acceso a los boards queda guardado en los secretos del repositorio.

### Compatibility

- 100% backwards-compatible: el nombre anterior sigue respondiendo, así que una instalación sin
  actualizar sigue funcionando, y la credencial guardada con él se sigue usando. Sin migraciones
  de base de datos. Quien configure su propio servidor con `SPECBOX_MCP_URL` no se ve afectado.

### Tests

- `packages/specbox-cli/test/mudanza.test.mjs` (9, nuevo; sin la lista de nombres anteriores
  fallan 8), `scripts/check-mcp-hosts.test.mjs` (7, nuevo) y `vscode-extension/tests/mcp.test.mjs`.
  CLI 49/49 (Linux, macOS y Windows; Node 18 y 22) y extensión 151/151.

## [6.17.1] - 2026-10-01 — "EngineFirst"

El engine vuelve a funcionar sin el panel: un operador que monta su propio Postgres y cuyos
developers no pertenecen a ninguna organización ya puede crear proyectos con `setup_board`. La
migración 0020 había declarado el engine agnóstico a organizaciones, pero
`provision_native_project` seguía rechazando a un developer sin organización. Cierra la US-60 del
board del orquestador.

### Changed

- **`provision_native_project` (y `setup_board`) crean el proyecto aunque no haya organización
  que asignar** (US-60/UC-6001) — en vez de `OrgResolutionError`, el proyecto se crea con
  `organization_id` NULL y queda el aviso `native_project_without_organization` en el log (solo
  al crearlo). Con organización resoluble (la explícita, la del proyecto o una del developer) se
  asigna como hasta ahora, y re-aprovisionar nunca la cambia ni la quita.
- **En el panel**, un proyecto sin organización no lo ve ningún tenant (filtros de UC-1304) hasta
  que el SuperAdmin se la asigna: la «degradación segura» que ya describía la 0020.
- **`CLAUDE.md`** explica los proyectos sin organización y deja de hablar del NOT NULL de la 0019.

### Compatibility

- 100% backwards-compatible para quien usa el panel: el registro (UC-1303) da organización a
  cada developer, así que sus proyectos siguen cayendo en ella. Desaparece la excepción
  `OrgResolutionError`, que nadie más capturaba. Sin migraciones de base de datos.

### Tests

- `tests/test_native_provision.py` (proyecto sin organización con aviso único; re-aprovisionar
  no cambia ni quita la organización) y `tests/test_native_orphan_provision.py` (`setup_board`
  real sin panel). Suite completa contra Postgres: 2205 passed.

## [6.17.0] - 2026-10-01 — "Evidencias"

Cada criterio de aceptación aceptado enseña su recibo: qué lo respalda, dónde está, quién lo
aceptó y cuándo. Hasta ahora la evidencia vivía como texto libre en un comentario de la UC, sin
tipo, enlace ni autor, y el panel y el portal no podían enseñarla. Además, las pruebas del
backend native vuelven a pasar y corren en cada PR. Cierra la US-56 (parte engine) y la US-59 del
board del orquestador.

### Added

- **Recibos estructurados en `mark_ac` y `mark_ac_batch`** (US-56/UC-5601) — `evidence` acepta,
  además del texto libre, un objeto `{type: test|screenshot|diff|url|pr, label, link?, detail?}`
  (`server/ac_evidence.py`). El board native guarda cada recibo en
  `acceptance_criteria.meta.evidence` con `by` (el developer de la sesión) y `at` (el reloj del
  servidor), y el último veredicto en `meta.verdict`, en el mismo `UPDATE` que mueve `done`. Un
  recibo inválido devuelve `INVALID_EVIDENCE` sin marcar nada; en `mark_ac_batch`, o todo o nada.
- **`get_uc` devuelve los recibos de cada AC** — `evidence` (tipo, etiqueta, enlace, detalle,
  quién y cuándo) y `accepted` `{by, at}`, que solo existe si el AC está hecho y su último
  veredicto lo aceptó. Trello, Plane y FreeForm no tienen almacén por AC: se reconstruyen de los
  comentarios de la UC con el autor desconocido.
- **Migración 0028** (sin DDL) — convierte los comentarios «AC-XX: PASSED|FAILED — …» en recibos
  con su fecha y `by: null`, y el último veredicto de cada AC en `verdict` cuando coincide con su
  `done`. Idempotente y segura en cualquier orden con el despliegue: conserva los recibos escritos
  antes y un veredicto con autor siempre gana.
- **CI `native-tests`** (US-59/UC-5901) — cada PR y cada push a main ejecutan las pruebas del
  backend native contra un Postgres de servicio; el check es obligatorio en main.
- **`scripts/npm-publish-and-wait.sh`** (US-59/UC-5902) — publica la CLI y espera a que npm la
  sirva, con sus pruebas contra un npm falso.

### Changed

- **La publicación de la CLI espera a npm** — hasta 45 minutos, y un `E409 previously staged`
  cuenta como publicación aceptada; pasado el plazo, falla diciendo cómo relanzar el workflow.
- **El Postgres de desarrollo** toma el puerto de `SPECBOX_NATIVE_PG_PORT` (55432 por defecto) y
  las pruebas construyen su DSN con la misma variable (US-59/UC-5903).
- **`SpecBackend.mark_acceptance_criterion`** recibe `evidence=None`; los cinco backends lo
  aceptan y el dual lo reenvía a su espejo native.
- **La guía de `acceptance-validator`** usaba `{"status": "passed"}` en `mark_ac_batch`, que la
  tool ignora (lee `passed`); ahora pide un recibo por AC, igual que `/implement`.

### Security

- **Nadie puede atribuirse ni atribuir una aceptación**: quién y cuándo de cada recibo y de cada
  veredicto los pone el servidor con la sesión que marca, nunca quien llama, y donde el autor no
  consta se deja vacío en vez de suponerlo.
- **Un recibo solo enlaza a http(s)**: cualquier otro esquema se rechaza al escribirlo.

### Compatibility

- 100% backwards-compatible. La evidencia en texto libre se guarda como recibo de tipo `url` con
  el texto completo y el comentario de la UC no cambia ni un carácter. Quien implemente
  `SpecBackend` por su cuenta debe aceptar el parámetro `evidence`.

### Tests

- `tests/test_ac_evidence.py` (26, la mitad contra Postgres: autor y fecha del recibo, veredicto,
  `get_uc` real, migración idempotente que no atribuye lo que no consta),
  `tests/test_native_pool_hygiene.py` y `scripts/tests/test-npm-publish-and-wait.sh` (8). La
  suite completa con Postgres pasa de 55 fallos y 13 errores (y cuelgues) a 2203 passed: la pool
  compartida se cierra tras la prueba que la abrió, las fixtures crean la organización que exige
  el aprovisionamiento y una prueba bloqueada falla por tiempo límite.

## [6.16.0] - 2026-10-01 — "Goma"

Borra lo que se creó por error y corrige lo que salió mal al cerrar «Tinta»: una UC creada por
error se puede borrar de verdad sin perder el rastro, la extensión deja de mezclar inglés y
español y el comprobador de seguridad de cada versión deja de confundir los tokens de diseño con
credenciales. Cierra la US-55 y la US-57 del board del orquestador.

### Added

- **`delete_uc` con `purge=true` borra de verdad una UC que nunca tuvo trabajo** (US-55/UC-5501) —
  solo si está en backlog o archivada, sin AC hechos, sin evidencia (adjunto o metadatos de
  `set_ac_metadata`) y sin reserva (`purge_refusal` en `server/spec_backend.py`). En native, una
  transacción con la UC bloqueada borra sus AC, sus transiciones de estado, su reserva, su
  registro de rama y la UC, y deja en `audit_log` la operación `purge_uc` con el motivo, las filas
  borradas y la copia de la UC y de sus AC. FreeForm la borra de `items.json`/`archive.json` con
  sus comentarios y deja la copia en `purged.jsonl`. Si no se puede borrar, la tool archiva como
  siempre y devuelve `purge_refused` con el código y el motivo.
- **Prueba de traducciones de la extensión** (US-57/UC-5702) — `vscode-extension/tests/l10n.test.mjs`
  corre con `npm test`: cada texto de `l10n.t` está en los dos bundles, los dos tienen las mismas
  claves, el español conserva los huecos `{0}` y el linter de cadenas pasa.

### Changed

- **La extensión habla español de principio a fin** (US-57/UC-5702) — 113 claves nuevas en los
  bundles (39 textos no tenían entrada en ninguno y VSCode los enseñaba en inglés). Pasan por
  `l10n.t` la instalación, el asistente de inicio, la configuración de MCP, el resumen tras cada
  actualización, el aviso de requisitos y la ficha y el árbol de skills. Ningún fichero queda
  fuera del linter de cadenas, que ahora vigila también títulos y pasos de progreso, diálogos de
  carpeta, terminales y la barra de estado. «Revertir la última migración» recupera sus tildes.
- **El comprobador de seguridad de cada versión** (US-57/UC-5703) — en un mensaje que habla de
  diseño, «token» a secas no cuenta como cambio de seguridad; los tokens de acceso
  (`mcp_token`, `dev_token`, Bearer, `service_role`, API key) cuentan siempre.

### Security

- **Un borrado real no deja trabajo ni rastro fuera de su sitio**: solo alcanza una UC sin
  trabajo del proyecto de la sesión (se comprueba la membresía del proyecto que se escribe), lo
  que no cumple las condiciones se archiva y nunca se pierde, y cada borrado deja la copia de la
  UC y de sus AC en `audit_log`, que no se borra. Modelo de amenazas: T14.
- **El comprobador de cada versión reconoce siempre una credencial** aunque el mismo mensaje
  hable de diseño, de modo que un cambio en `mcp_token`, `dev_token`, `service_role` o una API
  key no puede pasar como cambio visual.

### Compatibility

- 100% backwards-compatible. Sin `purge`, `delete_uc` sigue archivando; en Trello y Plane,
  `purge` archiva y responde `PURGE_NOT_SUPPORTED`. Sin migraciones de base de datos.

### Tests

- `tests/test_uc_purge.py` (27, 9 de ellas contra Postgres: cascada, copia en auditoría, progreso
  de la US, rechazos que no tocan nada, aislamiento por tenant, sin identidad),
  `tests/test_changelog_security_check.py` (19) y `vscode-extension/tests/l10n.test.mjs`; suite
  de la extensión 151/151, suite Python sin base 1952 passed.

## [6.15.0] - 2026-10-01 — "Tinta"

El engine y la extensión hablan el sistema de diseño único del ecosistema SpecBox («Tinta», D18):
las herramientas de diseño toman los tokens del sistema como única fuente, el gate de diseño
bloquea el código de interfaz que se sale de ellos y la extensión de VSCode deja sus colores
propios. Cierra la US-49 del board del orquestador.

### Added

- **Las herramientas de diseño leen el sistema** (US-49/UC-4901) — paquete
  `server/design_system/`: lector de `design-system.tokens.json` (alias por tema y papeles),
  comprobador de valores fuera del sistema y marca de procedencia. `generate_design_md_tool` en
  modo contenido (`system_tokens_content`…) devuelve el DESIGN.md hecho solo de tokens y
  `values_outside_system`; sin tokens avisa (`SYSTEM_TOKENS_MISSING`) y con tokens rotos falla
  (`SYSTEM_TOKENS_INVALID`), nunca un DESIGN.md del Brand Kit en silencio. Lo que generan Stitch y
  Claude Design lleva `design_role: candidate`. `/plan` escribe la «Fuente de diseño». Guía:
  `doc/guides/design-system-tokens.md`.
- **El gate de diseño bloquea lo que se sale del sistema** (US-49/UC-4902) — escáner gemelo
  (`server/design_system/code_gaps.py` y `.claude/hooks/lib/design-gaps.mjs`, mismo contrato de
  casos): colores escritos, fuentes ajenas, pesos por encima del máximo y gradientes, con
  `fichero:línea` y qué hacer. `get_visual_gap_report(code_files=…)` devuelve `design_gate`; el hook
  `design-system-gate.mjs` bloquea en autopilot antes de revisión, cierre o PR. Entiende las pistas
  de tipo de Tailwind v4 (`text-(length:…)`).
- **La extensión de VSCode habla el mismo idioma visual** (US-49/UC-4903) — tokens vendorizados en
  `vscode-extension/media/tokens` (sincronización del orquestador) y `src/design.ts`. La página de
  vuelta del inicio de sesión y el diagnóstico usan los tokens (oscuros por defecto, con el tema de
  VSCode), IBM Plex, el símbolo del sistema e iconos Lucide con nombre accesible. La barra de estado
  dice siempre la palabra del estado (`comprobando`, `sin instalar`, `N pendientes`) y, con todo
  bien, `[x] SpecBox vX · listo`; los avisos de acciones terminadas empiezan por `[x]`.
- **La CLI `specbox` se publica sola en npm** con cada etiqueta, con trusted publishing
  (`.github/workflows/publish-specbox-cli.yml`); la comprobación del paquete entiende la salida de
  `npm pack` ≥ 12.

### Changed

- El diagnóstico de la extensión pasa de una tabla Markdown sin estado a una página con columna de
  estado (`[x] Listo`, `[ ] Pendiente`, `[ ] Opcional`) y detalle.
- Limpieza tras la auditoría de la 6.14.2 (documentación, `install.sh`, backends) y el lema del
  README: el LLM aporta velocidad; SpecBox, calidad y trazabilidad.

### Security

- **Publicar la CLI no necesita ningún token guardado**: npm la publica con trusted publishing
  (una credencial de un solo uso por ejecución) y cada versión lleva su procedencia firmada, así
  que no hay un token de npm en los secretos del repositorio que pueda filtrarse ni publicaciones
  que no salgan de una etiqueta.
- **La página de vuelta del inicio de sesión, rehecha con el sistema de diseño, no muestra el
  token** y escapa todo lo que llega en la dirección (el código y la descripción del error), así
  que un enlace manipulado no puede inyectar contenido; solo ejecuta el cierre de la pestaña.

### Compatibility

- 100% backwards-compatible. Un proyecto sin tokens del sistema sigue con su Brand Kit en las
  herramientas de diseño y recibe un aviso con el enlace a la guía; el gate no tiene nada que
  comparar y pasa. Fuera de autopilot el gate avisa sin bloquear (`specbox.design_gate.mode`).

### Tests

- `tests/test_design_system_tokens.py`, `tests/test_design_md_system_tokens.py`,
  `tests/test_design_candidate_output.py`, `tests/test_design_code_gaps.py` (casos compartidos en
  Python y Node) y `vscode-extension/tests/design-system.test.mjs`; suite de la extensión 144/144.

## [6.14.2] - 2026-09-30 — "Idle Watch"

Un token que nadie usa deja de valer solo y una persona no acumula más de
cinco dispositivos. La extensión mantiene la conexión del ordenador antes de
cualquier aviso de arranque que pueda quedarse esperando un clic.

### Added

- **Revocación por inactividad** (US-39/UC-3902 AC-03) — migración
  `0027_token_policy.sql`: `public.revoke_idle_mcp_tokens(p_idle_days = 60,
  p_floor = 2026-09-29)` revoca con `revoked_reason = 'idle'` los tokens activos
  y no caducados cuyo último uso real tiene más de 60 días, con una fila de
  `audit_log` por token. El reloj nunca empieza antes del 2026-09-29 (cuando el
  engine empezó a anotar el uso), así que el primer token puede caer el
  2026-11-28 y nadie pierde la conexión por datos que el engine no tenía. Donde
  hay pg_cron (Supabase) queda el job diario `revoke-idle-mcp-tokens`; sin
  pg_cron la función existe y nada la programa.
- **Cinco dispositivos por persona** (US-39/UC-3902 AC-04) —
  `public.issue_device_token` rechaza el sexto dispositivo nuevo con
  `DEVICE_LIMIT` (SQLSTATE 53400) y deshace lo que había revocado: un intento
  rechazado no cambia nada. Entrar de nuevo, renovar o reemplazar en un
  dispositivo conocido nunca tropieza; los tokens sin dispositivo y los caducados
  no ocupan plaza. El panel (specbox_cloud v0.6.4) lo convierte en
  `409 device_limit` con la lista de dispositivos para desconectar uno.
- `specbox login` explica ese caso y dónde desconectar un dispositivo; la
  extensión avisa con «Gestionar dispositivos» cuando la adopción de un token
  antiguo no cabe.
- **La sección Security llega al site** (US-43/UC-4302 AC-02) — el parser del
  changelog une los ítems envueltos en varias líneas y el publicador envía la
  sección `### Security` de cada versión (`engine_changelog_entry.security_notes`).
- **Modelo de amenazas del MCP remoto** (US-43/UC-4303) —
  `doc/security/threat-model.md`, referencia obligatoria para toda tool nueva.

### Changed

- **La extensión mantiene la conexión antes de las puertas de arranque**
  (US-39/UC-3901 AC-03) — adopción del token antiguo, renovación y limpieza de
  la entrada legacy `SpecBox-MCP` de `~/.claude/settings.local.json` se ejecutan
  antes del health check, el updater y los avisos de arranque, que pueden
  quedarse esperando un clic; hasta ahora eso dejaba la entrada sin limpiar en
  un ordenador ya conectado.
- El runbook `doc/runbooks/transport-auth.md` describe la política de
  inactividad, el job de pg_cron y el límite de dispositivos.
- Dependencias de desarrollo de la extensión al día (brace-expansion,
  markdown-it, linkify-it).

### Security

- **Un token olvidado deja de valer solo**: sin uso real durante 60 días se
  revoca, y la persona ve el motivo en el panel.
- **Nadie acumula dispositivos**: el sexto no entra hasta que se desconecta
  otro, y el intento rechazado no cambia nada.
- **La conexión del ordenador no depende de un aviso pendiente**: la extensión
  adopta, renueva y limpia antes de cualquier diálogo de arranque.
- **El modelo de amenazas del MCP remoto está escrito** y cada tool nueva se
  contrasta con él antes de registrarse.

### Compatibility

- 100 % retrocompatible. Hoy nadie tiene más de un dispositivo y ningún token
  acumula 60 días sin uso desde el 2026-09-29: el primer efecto de la
  inactividad llega el 2026-11-28, y los tokens anteriores a la caducidad
  caducan igualmente el 2026-12-28.

### Tests

- Engine: `tests/test_token_policy.py` (14 nuevos, PG-gated) — 35/35 junto a
  `tests/test_device_tokens.py` contra `postgres:16-alpine`.
- CLI: 40 (node:test), 2 nuevos. Extensión: 137.

## [6.14.1] - 2026-09-29 — "Forward Only"

La extensión de VSCode solo avanza: un paquete antiguo olvidado en su carpeta ya
no puede devolverla a una versión anterior. Los tokens emitidos antes de que
existiera la caducidad reciben fecha, el proyecto publica cómo avisar de un
problema de seguridad, y cada versión con cambios de seguridad tiene que contar
qué evita.

### Added

- **Política de divulgación responsable** (US-43/UC-4301) — `SECURITY.md` (ES y
  EN) explica cómo avisar de un problema de seguridad, el canal privado de GitHub
  y los plazos de respuesta.
- **Comprobación de seguridad del release** (US-43/UC-4302) —
  `node .quality/scripts/changelog-security-check.mjs` lista los commits desde la
  etiqueta de la versión anterior, los clasifica como de seguridad por su mensaje
  (ES/EN) o por los ficheros sensibles que tocan, y falla si la entrada superior
  del changelog no tiene una sección `### Security` con contenido, o si esa
  sección habla de severidades, incidentes o reportes en lugar de contar qué
  evita la versión. `/release` la ejecuta en el paso 7;
  `tests/test_changelog_security_check.py` la cubre, con un caso vivo sobre el
  propio repositorio.

### Changed

- **La extensión nunca se degrada al actualizarse** (US-14/UC-4307) — al
  reconstruirse solo instala el paquete cuya versión es la esperada, nunca una
  inferior a la que está en ejecución; si el engine local está por detrás, no
  hace nada; el aviso muestra la versión que quedó instalada y, si no coincide,
  lo dice como error en vez de declarar éxito.
- **Tokens anteriores a la caducidad** (US-39/UC-3902) — migración 0026: los
  tokens emitidos sin fecha de caducidad caducan el 2026-12-28. Iniciar sesión
  desde la extensión o con `specbox login` emite uno nuevo, con caducidad y
  renovación automática.
- El smoke test del Marketplace vuelve a ejecutarse en CI y reconoce la
  extensión publicada.
- La excepción de `ingest_site_event` en la lista aprobada de la comprobación de
  superficie describe sus límites.
- Dependencias de desarrollo de la extensión al día (js-yaml, undici, fast-uri).

### Security

- **La actualización automática solo instala la versión que toca**: un paquete
  antiguo en la carpeta de la extensión ya no puede sustituir la versión en
  ejecución por una anterior.
- **Los tokens sin caducidad tienen fecha**: los emitidos antes de esta versión
  dejan de valer el 2026-12-28; desde entonces solo conectan los tokens de
  dispositivo, que caducan y se renuevan solos.
- **Cómo avisar de un problema de seguridad** queda publicado en `SECURITY.md`,
  con un canal privado y plazos de respuesta.
- **Cada versión cuenta qué evita**: la comprobación del release exige esta
  sección siempre que haya cambios de seguridad.

### Compatibility

- 100 % retrocompatible. La caducidad de los tokens antiguos queda a 90 días
  vista; quien vuelva a iniciar sesión desde la extensión o con `specbox login`
  no nota el cambio.

### Tests

- Engine: 1838 passed (8 nuevos en `tests/test_changelog_security_check.py`).
- Extensión: 137 (node:test), con `tests/extension-no-downgrade.test.mjs`.

## [6.14.0] - 2026-09-29 — "Front Door"

Nadie habla con el MCP remoto sin identificarse, y conectarse ya no obliga a
copiar tokens. Cada ordenador es un dispositivo con su propio token, que caduca
y se renueva solo; `specbox login` y la extensión de VSCode lo guardan en el
almacén seguro del sistema y Claude Code lo envía en cada conexión. El
servidor, por su parte, separa a cada usuario y deja rastro de cada llamada.

### Added

- **Autenticación en el transporte** (US-39) — el servidor remoto comprueba
  `Authorization: Bearer` en cada petición HTTP, inicialización incluida. Un
  token inválido, caducado o revocado se rechaza siempre; qué pasa con una
  conexión sin token lo decide el operador (`SPECBOX_TRANSPORT_AUTH`: `off` por
  defecto, `grace` con aviso y fecha límite, `enforce`). Los rechazos enlazan
  "Cómo se conecta SpecBox" en el idioma de quien se conecta.
- **Tokens por dispositivo** (US-39) — migración 0025: un token activo por
  persona y dispositivo (ordenador + cliente MCP), con nombre automático,
  caducidad (90 días) y motivo de revocación. Iniciar sesión otra vez desde el
  mismo ordenador reemplaza el token en lugar de sumar otro.
- **`specbox`, paquete npm** (`packages/specbox-cli`) — `npx specbox login`
  muestra un código de un solo uso que se confirma en el panel con GitHub; el
  token va al almacén seguro (Llavero, Secret Service, DPAPI) sin que nadie lo
  vea, y Claude Code queda configurado con un ayudante de cabeceras que además
  lo renueva. El ayudante usa la ruta de Node que mantiene el gestor de
  paquetes (p. ej. `/opt/homebrew/bin/node`), así que sobrevive a sus
  actualizaciones; si aun así deja de poder ejecutarse, la extensión lo
  reconfigura al arrancar. `specbox status` y `specbox logout`.
- **Registro de accesos por tool** (US-38) — cada llamada queda en una tabla de
  solo inserción (quién, qué tool, cuándo, resultado), consultable solo por el
  operador.
- **Comprobación de la superficie de la base de datos en CI** (US-40) — falla
  si una vista ignora la seguridad por filas, una tabla no la tiene, una
  función es ejecutable por el rol anónimo o una tabla es escribible por los
  roles públicos, salvo excepciones aprobadas con motivo.
- **La historia sigue a sus casos de uso** (US-02) — `start_uc`, `move_uc` y
  `complete_uc` mueven también la historia.

### Changed

- **Extensión de VSCode** — al iniciar sesión envía los datos del dispositivo,
  guarda el token en el almacén del sistema y configura Claude Code con el
  ayudante (la configuración anterior no llegaba a usarse). Al actualizarse,
  conecta el ordenador sin pasos manuales y retira la entrada antigua. La
  barra de estado enseña la cuenta, el dispositivo, la caducidad y que se
  renueva sola; si la conexión termina, explica cómo reconectar.
- **Servidor remoto** — corre con un usuario sin privilegios y rechaza
  peticiones de más de 2 MB o más de 60 llamadas por minuto de una misma
  identidad.
- **`last_used_at`** refleja el uso real del MCP (el servidor lo anota al
  validar el token, como mucho una vez por hora).

### Security

- **Aislamiento por usuario en el servidor remoto**: el backend FreeForm remoto
  trabaja solo con el contenido que envía el cliente y el registro de proyectos
  solo muestra los proyectos de quien llama.
- **Base de datos del board**: las vistas se evalúan con los derechos de quien
  consulta y los roles públicos no pueden escribir en ninguna tabla.
- **Operaciones de borrado de estado** reservadas al operador.
- **Identidad en cada conexión** y tokens que caducan (ver Added).

### Compatibility

- 100 % retrocompatible. La autenticación del transporte nace en `off`: nada
  cambia para quien se conecta hasta que el operador active la gracia. Los
  tokens existentes siguen funcionando, sin caducidad, hasta que se decida su
  política.
- La extensión necesita Node.js (ya era prerequisito desde v6.7.0) para que
  Claude Code envíe el token.

### Tests

- Engine: 1830 passed (Postgres de pruebas: `test_device_tokens.py`,
  `test_db_surface_*`, `test_tool_access_log.py`, `test_registry_scope.py`).
- `packages/specbox-cli`: 38 (node:test) en macOS, Linux y Windows.
- Extensión: 131 (node:test).

## [6.13.0] - 2026-08-25 — "Tenant Guard"

Dos historias que se cruzan en el mismo sitio: qué se le enseña al cliente y quién puede
tocarlo. US-34 cerró una escritura cruzada entre clientes en los mutadores del backend
native; US-33 convirtió los criterios de aceptación en algo que se le puede enseñar a
quien paga, en vez de notas internas.

### Added

- **`internal` en los criterios de aceptación** — marca lo que no se le enseña al cliente.
  Se oculta al mostrar, pero **sigue contando** en el avance: ocultar no descuenta.
- **Check de exposición** — avisa de criterios que citan credenciales o rutas internas.
  Solo avisa, no bloquea: la señal es útil, el bloqueo sería ruido.
- **Guía de redacción cara-al-cliente** en `/prd`, referenciada desde `/plan`. Vive en un
  solo sitio a propósito; duplicarla garantizaría que divergen, y hay un test que lo impide.
- **Batería permanente de aislamiento por tenant** sobre todos los mutadores native.

### Changed

- **La membresía se valida contra el proyecto que se escribe**, no contra el de la sesión.
  Éste es el cambio importante de la release: el guard vive en un único punto, de modo que
  el mutador número catorce lo hereda sin que nadie se acuerde de añadirlo.
- **El gate de testabilidad de criterios** pasa del 30,54 % al 98,17 % de aprobación.
  Aprobaba lo vago ("debe ser rápida") y rechazaba lo verificable por tests.
- Las migraciones `0018` y `0019` abortaban el ledger completo sobre una base limpia, lo
  que impedía montar el engine desde cero. Se enmiendan en sitio: como abortan, ninguna
  migración posterior corre y no había forma de arreglarlas desde delante.

### Decisions

- **No se maximiza la tasa del gate de criterios.** Aceptar verbos genéricos la subía del
  98,17 % al 99,63 %, pero la señal pasaba de "afirma un resultado observable" a "es una
  oración en español". Se descartó con datos.
- **El check de exposición no aplica su criterio al pie de la letra**: marcar toda mención
  de "usuario" o "token" señalaba 72 de 547 criterios, y 46 eran "usuario" como rol.

### Compatibility

- 100 % retrocompatible. `internal` nace en `false`, así que ningún criterio existente
  cambia de visibilidad. El gate más estricto solo afecta a criterios nuevos.

### Tests

- Batería de aislamiento por tenant validada **por mutación en dos direcciones**: quitar el
  guard reabre el agujero, y el inventario de mutadores vulnerables pasa a XPASS al arreglar.
- Los tests del publicador del site dejan de congelar valores del repo (la versión y el
  número de tools) y verifican el contrato: leen lo que el fichero dice. Llevaban en rojo
  desde v6.12.0 sin que nadie lo notara — y uno de ellos es ahora la red que caza liberar
  una versión sin escribir su entrada en este changelog.

## [6.12.0] - 2026-06-25 — "Claude Design Native"

Adds **Claude Design** as a second visual provider of the VEG, alongside Stitch. Claude Design (`claude.ai/design`, operated through the harness `DesignSync` tool) designs with the **real compiled components** of the project's design-system — a 1:1 mapping to code — whereas Stitch is text-to-mockup. SpecBox is an agentic system *for Claude*, so the design platform now matches the execution platform. One US from the orchestrator board `EmbedBuild/specbox-manager` (engine satellite), discovery `disc-52cbe4033fae`.

### Added

- **`visual_provider` abstraction** (`server/veg/visual_provider.py`, UC-2901) — the VEG resolves a per-project provider from `veg.providers` ∈ `["stitch"]` | `["claude_design"]` | both. A project without the key resolves to `["stitch"]` (legacy behaviour preserved). When `claude_design` is active and the gate is ready, it is the preferred provider; Stitch is the fallback. Config schema `veg.claude_design` (`projectId`, `syncRepo`) in `templates/settings.json.template`. ADR `doc/decisions/veg_visual_provider.md`.
- **5 `claude_design_*` MCP tools** (`server/tools/claude_design.py`, UC-2902) — `list_projects`, `get_project`, `create_project`, `sync_design_system`, `status`. Orchestrators that delegate to the harness `DesignSync` tool under the session's claude.ai login: no token is accepted or persisted, no programmatic delete. `assert_session_identity` + `resolve_writability` guarantee the consumption is billed to the logged-in user's subscription (multi-account: a writable project owned by another account proceeds with a warning; otherwise pending). Registered in `server/server.py`.
- **Topology-aware design-system gate** (`server/veg/design_system_gate.py`, UC-2903) — resolves where the design-system lives (orchestrator in multirepo, repo in monorepo) and checks `package.json` + `dist/`/Storybook. Not-ready yields `pending` with a reason, never raises.
- **Design-system sync engine** (`server/veg/claude_design_sync.py`, UC-2905) — prepares `.design-sync/config.json` with the anchored `projectId` and delegates the repo→bundle conversion to the harness `/design-sync` skill (does not reimplement `package-build.mjs`/`resync.mjs`). Idempotent via the `_ds_sync.json` anchor.
- **User runbook** `doc/runbooks/claude-design-veg.md` (UC-2906) — activation, Stitch-vs-Claude-Design table, topology anchoring, subscription model, no-delete.

### Changed

- **`/visual-setup`** gains a provider-selection step (Claude Design / Stitch / both; recommends Claude Design when a design-system is compiled) and **`/plan`** gains a Claude Design gate (sync when ready, pending when not — never fails). **`.claude/hooks/lib/autopilot.mjs`** adds `visual_provider_selection` + `claude_design_config_check` decision keys (always `ask`). (UC-2904)

### Decisions

- Claude Design is **complementary**, not a replacement for Stitch: it has its own precondition (a compiled design-system). It is the **preferred** provider when that precondition holds, but Stitch remains the default for projects without the new config.
- **No credentials**: auth is the session's claude.ai login (DesignSync), never an API key — the opposite of Stitch's stored key. **No programmatic delete**: DesignSync exposes none.

### Compatibility

- 100% backwards-compatible. A project without `veg.providers` behaves exactly like Stitch-only. No migration required.

### Tests

- 54 new tests, all green:
  - `test_visual_provider.py` (18), `test_design_system_gate.py` (11), `test_claude_design.py` (16), `test_claude_design_sync.py` (9).
- 34 regression tests on the existing Stitch + VEG suite stay green. `ruff` clean, `server.py` boots with the new tools registered, `autopilot.mjs` valid.

## [6.11.1] - 2026-06-23 — "Living Funnel"

Closes the site↔engine funnel end-to-end. The engine now publishes its own live state and capability inventory to the site `specbox.embed.build` on every `/release`, and the VSCode extension emits the activation event that closes the anonymous funnel. The only path to release is also the only path to publish, so the site changelog and inventory never diverge from the engine. Three US from the orchestrator board `EmbedBuild/specbox-manager` (engine satellite).

### Added

- **US-16 — publish-on-release of the engine state.** Pure parser of `ENGINE_VERSION.yaml` + `CHANGELOG.md` (`server/site_publish/parser.py`) with deterministic `public_highlights` derivation; idempotent UPSERT publisher to Supabase via PostgREST with the service-role (`server/site_publish/publisher.py`), injectable HTTP client, secret redaction; re-runnable CLI `python -m server.site_publish`. The site reads the tables and reflects the freshly-released version without editing `.astro` by hand (UC-1601..1603, PR #126).
- **US-20 — capability inventory publish.** Pure parser `build_capability_inventory` extracts from the engine's own code: agents (`agents/*.md`), real `@*.tool` decorators (not commented-out), skills (`.claude/skills/*/SKILL.md`) and the VSCode extension version — verified vs the real repo: 13 agents, 120 tools, 25 skills, ext v6.11.x. Idempotent `merge-duplicates` UPSERT to 4 `public.engine_*` tables; versioned SQL migration `20260618000020` (RLS read-only anon) closes the US-15 debt of tables created by MCP without an `.sql` in the repo (UC-2001..2003, PR #127).
- **US-26 — activation event that closes the funnel.** `registerActivationUriHandler` persists an `anon_id` from the activation deep-link in `globalState`; `maybeEmitActivation` emits ONE idempotent `activation` event to the `ingest_site_event` RPC over `node:https` (zero deps), no PII (only `ext_version`/`platform`/`vscode_version`), respecting `isTelemetryEnabled`. Verified e2e: `page_view→cta_click→install_intent→activation` is one correlated conversion in `site_event` (UC-2601/2602).

### Changed

- **`/release` Paso 6.5** publishes engine state + capability inventory in one invocation (`python -m server.site_publish`) as a non-blocking post-commit step — a publish failure is an actionable WARNING, never a release rollback. The publisher is idempotent UPSERT, safe to re-run.

### Compatibility

- 100% backwards-compatible. The site_publish subsystem is additive; the activation event is opt-in via existing telemetry consent. The new SQL migration is idempotent (`IF NOT EXISTS` + RLS read-only anon).

### Tests

- +56 tests green:
  - 44 Python (`tests/test_site_publish_parser.py`, `test_site_publish_publisher.py`, `test_site_publish_inventory_parser.py`, `test_site_publish_inventory_publisher.py`, `test_site_publish_main_inventory.py`).
  - 6 VSCode `node:test` (`vscode-extension/tests/activation.test.mjs`).
- 94% coverage on the new `site_publish` code, ruff clean, service-role never logged.

## [6.11.0] - 2026-06-14 — "Self Update"

US-14 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) cierra el funnel que abrió el auto-clone de v6.9.0: la extensión VSCode clonaba y hacía `git pull --ff-only` al arrancar, pero **solo comparaba la versión de la extensión instalada contra el `ENGINE_VERSION.yaml` en disco** — nunca consultaba el remoto. Un clon managed en versión vieja (o una rama divergida del developer) se quedaba atrás en silencio: el `--ff-only` fallaba sobre historia divergida y solo emitía un warning no bloqueante. Reproducido en dogfooding el 2026-06-14 (clon en 6.9.4 mientras `origin/main` ya estaba en 6.10.2).

### Added

- **Chequeo de versión remota al arrancar (UC-1401)** — fase −1 de `runUpdateFlow`: `git fetch origin --tags` + `git show origin/main:ENGINE_VERSION.yaml`. Helpers puros `fetchRemote` / `remoteEngineVersion` en [vscode-extension/src/install.ts](vscode-extension/src/install.ts) (git inyectable, nunca lanzan). Sin red / sin git (code 127) → se omite en silencio, activación normal.
- **Diálogo accionable X→Y + comparación semver (UC-1402)** — `compareSemver` numérico (`6.10.2 > 6.9.4`, no lexicográfico); si remota > local, modal `Update now` / `View changes` / `Later`. "Later" silencia esa versión durante la sesión (`Set` en memoria); una versión más nueva sí vuelve a preguntar. `View changes` abre el CHANGELOG y reabre la decisión.
- **Upgrade garantizado con verificación (UC-1403)** — `pull --ff-only` en progress bar, luego **relee `ENGINE_VERSION.yaml`** y verifica que la versión es la objetivo; un pull que reporta éxito pero no movió la versión se surface como `showErrorMessage` accionable, nunca como éxito.
- **Camino de divergencia con backup (UC-1404)** — si `--ff-only` falla por historia divergida, `reset --hard origin/main` **con backup `git branch specbox-backup/{rama}-{stamp}` previo + confirmación modal**. Un clon de usuario (no managed) **nunca** se resetea, solo se avisa (`isManagedPath` gate, ICP-1). Detección robusta vía `git rev-list --left-right --count origin/main...HEAD` además del stderr.

### Changed

- `vscode-extension/src/updater.ts` — `ExtensionUpdater` acepta un `GitRunner` inyectable; `runUpdateFlow` gana la fase −1 antes del pull. `extension.ts` **sin cambios** (sigue llamando `runUpdateFlow` fire-and-forget — el patrón de activación de v6.6.2 se preserva).

### Decisions

- Fuente de verdad de la versión remota = `origin/main:ENGINE_VERSION.yaml` (no GitHub Releases API ni tags) — reutiliza el `GitRunner` existente y funciona sin publicar releases.
- El `reset --hard` es opt-in y solo para el clon managed: los usuarios normales tienen el managed limpio en `main` y un `--ff-only` basta; solo el developer del engine diverge.

### Compatibility

- 100% backwards-compatible. `extension.ts` intacto; los helpers nuevos son aditivos. La feature solo *ofrece* el upgrade — nunca lo aplica sin consentimiento explícito del usuario.

### Tests

- 16 nuevos casos `node:test` en [vscode-extension/tests/updater-remote.test.mjs](vscode-extension/tests/updater-remote.test.mjs) con un `GitRunner` mock guionizado, cubriendo AC-01..AC-15. Suite completa de la extensión 109/109 verde; ningún test toca git ni la red.

## [6.10.2] - 2026-06-12 — "Mirror Bootstrap"

Production hotfix found in dogfooding while enabling the Native mirror on the client project `potencial_digital_2026` (Trello primary). The Trello→Native backfill ran and verified (11 US / 36 UC / 111 AC), but persisting the `mirror` config block failed with `CONFIG_FAILED` / `failing_place: "registry"` / `Project registry not found at /data/state/projects.json`, so the dual-write never activated. The primary (Trello) stayed read-only throughout — the hard guarantee held.

### Fixed

- **enable_mirror: registry auto-init + entry auto-seed (US-11 / UC-1104, FIX_enable_mirror_registry_autoinit)** — `_write_registry_mirror` ([server/migration/transactional_switch.py](server/migration/transactional_switch.py)) raised `FileNotFoundError` when `$STATE_PATH/projects.json` was absent and `KeyError` when the slug was missing. On a **cloud** MCP host that registry was never materialised for the project, so the very first config write (the mirror block) aborted the 3-place transaction at the first writer. The mirror is opt-in best-effort over an already-live primary, so it now bootstraps what it needs: a missing `projects.json` is created, and a missing project entry is **auto-seeded from the PRIMARY** (`spec_backend`/`board_id` taken from the live session's `spec_backend_config` + the `primary_board_id` tool arg) **before** the `mirror` block is set. An existing entry's primary fields are **never overwritten** — the on-disk primary always wins; the mirror block is purely additive. `disable_mirror` over a missing file/entry is a safe no-op (no entry is fabricated to remove something that isn't there).
- **Transactional rollback coherent for the just-created file** — `_read_registry_snapshot` now records `file_present`, and `_restore_registry` **deletes** a `projects.json` that a writer created (instead of leaving an empty-but-present registry) when a later place (app_spec/settings) fails — the state dir returns byte-identical to before the transaction.

### Changed

- `apply_mirror_transactional` gains optional `primary_backend` / `primary_board_id` kwargs (default empty → 100% backwards-compatible); `enable_mirror` passes the session primary's `backend_type` + `primary_board_id`. `disable_mirror` is unchanged.

### Tests

- 5 new tests in [tests/test_dual_backend.py](tests/test_dual_backend.py) exercise the real dirty state the previous suite never hit (the `trello_project` fixture always pre-seeded the entry — UC-827 pattern): file-missing auto-init, slug-absent auto-seed (other projects untouched), existing-primary-not-overwritten, rollback-deletes-the-created-file, and an end-to-end `enable_mirror` that seeds the registry from the session when `projects.json` is absent. `test_registry_snapshot_absent_when_no_registry` updated for the new `file_present` key. Dual-backend + transactional-switch suites: 63 passed, 1 skipped; mirror/migration/switch keyword slice: 59 passed.

### Compatibility

- 100% backwards-compatible; no API changes. `disable_mirror` behavior unchanged. Projects whose `projects.json` already contains the entry are written exactly as before.

## [6.10.1] - 2026-06-11 — "Reentrant Reserve"

Hotfix for a bug found in dogfooding while closing MGR-US-01 UC-06: after `reserve_uc(UC)`, calling `start_uc(UC)` with the same developer failed with `current transaction is aborted, commands ignored until end of transaction block`. Reads, standalone `reserve_uc`, and `move_uc` all worked — only `start_uc` broke.

### Fixed

- **reserve_uc reentrant inside a caller transaction (UC-1208, PR #118)** — `reserve_uc` ([server/coordination/reservations.py](server/coordination/reservations.py)) implemented idempotent re-reserve by catching `asyncpg.UniqueViolationError` and running a recovery `SELECT`. In Postgres a failed statement aborts the entire transaction, and a Python `try/except` does NOT open a savepoint to recover it. `start_uc_atomic` wraps `reserve_uc` + `UPDATE use_cases` in one transaction; when the same developer re-reserved a held UC, the duplicate INSERT violated `uc_reservations_pkey(project_id, uc_id)`, poisoning the transaction so the recovery SELECT and the later state UPDATE both failed. Rewritten to `INSERT ... ON CONFLICT (project_id, uc_id) DO NOTHING RETURNING *` — never raises, the transaction stays alive, the recovery SELECT is safe. Idempotency (same dev) and `AlreadyReservedError` (other dev) preserved; `audit_log` only written on the genuine first reservation. NOT the US-12 lifecycle trigger (the `UPDATE use_cases` with its triggers works in isolation).

### Tests

- New PG-gated `test_start_uc_atomic_after_reserve_same_dev_does_not_abort_tx` reproduces the bug (fails with `asyncpg.exceptions.InFailedSQLTransactionError` without the fix, passes with it; confirmed adversarially by stashing only the source). `FakeConn` unit mock updated to ON CONFLICT semantics (the old mock didn't replicate Postgres' aborted-transaction behaviour — UC-827 pattern). Native/reservations/coordination/lifecycle suite: 347 passed, 0 failed.

## [6.10.0] - 2026-06-11 — "UC Lifecycle Metrics"

Two complete User Stories from the orchestrator board (`EmbedBuild/specbox-manager`, satellite `engine`). US-12 makes per-UC implementation lead time honestly measurable on the Native backend — the start was never recorded (`start_uc_atomic` raw UPDATE, unaudited), the completion event was best-effort and could be silently lost (`_release_uc_native` swallows by design), and there were no lifecycle timestamps. The fix delegates capture and analytics to Postgres (triggers + views) keeping the engine thin. US-11 adds the dual-backend Native mirror for clients whose primary tracker is untouchable.

### Added

- **Dual-backend mirror (US-11, PRs #106-#110)** — `DualBackendWrapper` (best-effort Native mirror over a Trello/Plane/FreeForm primary; reads never touch the mirror; mirror failures are logged, never propagated), dual dispatch at the `get_session_backend` chokepoint, transactional 3-place `mirror` config, `enable_mirror`/`disable_mirror` tools with idempotent initial backfill, `tests/test_dual_backend.py` (injected-failure guarantee: the primary is never degraded).
- **Lifecycle capture (US-12 / 0012)** — append-only `uc_state_transitions` (from/to state, snapshotted `us_id`, developer, source; no FKs, audit_log pattern) + `use_cases.started_at` (first start wins) / `completed_at` (last completion wins) maintained by triggers. ANY writer of `use_cases.state` is captured transactionally — including raw SQL. Imports are excluded by construction (INSERTs don't fire the UPDATE trigger).
- **Per-transaction GUC context (0012/UC-1202)** — `server/coordination/lifecycle.py::set_lifecycle_context` (`app.developer_id` / `app.change_source`, SET LOCAL semantics, zero pool leakage) injected in `start_uc_atomic`, `update_item` (state changes) and `ingest_atomic` (`source='import'`). Honest degradation: no GUC → NULL developer + 'interactive', never an error.
- **Analytics views (0013)** — `v_uc_lifecycle` (lead_time, measurable, cycles, last_source), `v_lifecycle_kpis` (`coverage_pct` honesty KPI; p50/p90 over measurable+interactive only; `done_by_import`/`done_by_backfill`/`done_unmeasured` visible, never averaged), `v_us_progress`, `v_weekly_throughput`, `fn_lifecycle_kpis(project_id)`. Plain views — 2.8ms with 1004 UCs.
- **Read-only analytics role + tool (0014)** — `specbox_analytics_ro` (schema USAGE + SELECT on the lifecycle views only; base tables denied) for the panel to read directly; `get_project_kpis` MCP tool (Frontier-1 gated, session-tenant only, intervals as seconds).
- **Historical backfill PREPARED, not executed (0015)** — `fn_backfill_lifecycle(project_id, dry_run DEFAULT true)`: estimators `reserve_uc` → `branch_registry.created_at` for start, `complete_uc` with <10s same-developer `burst` flag for completion; fills NULLs only, marks everything `source='backfill_estimate'` with `metadata {estimator, burst}`. `fn_recompute_lifecycle_columns` makes rollback exact (transitions = source of truth, columns = cache). Execution gated on estimator calibration against real trigger data.
- **Active-time estimate (0016)** — `v_active_time_estimate`: session clustering (>30min gap) over transitions ∪ audit_log events; `events_count`/`sessions_count` as confidence; NULL over a fake 0.

### Changed

- `update_item`: a state change now wraps UPDATE + audit event in one transaction (side-fix: previously two separate autocommits; the audit row could survive without its mutation or vice versa).
- `start_uc_atomic` / `ingest_atomic`: GUC context injection (no behavioral change otherwise).
- `server/tools/coordination.py`: registers `get_project_kpis`.

### Decisions

- Capture lives in DB triggers, not a Python choke point: `use_cases.state` has three writers with no common code path; the trigger captures present and future writers (and manual fixes) transactionally.
- Honesty contract: every aggregated lead-time KPI is computed ONLY over measurable, interactive UCs; everything excluded stays visible and counted. `coverage_pct` reports how representative the metric is.
- Per-UC migration files (0012-0016): the Supabase ledger applies each file once — no post-merge edits to applied migrations.
- RLS on `uc_state_transitions` mirrors the 20260522000004 posture, role-guarded so the local dev Postgres (no anon/authenticated roles) keeps the file byte-for-byte mirrorable.

### Compatibility

- 100% backwards-compatible; no API changes to existing tools.
- **Deploy note**: production applies `supabase/migrations/20260611000012..16` via the Supabase ledger (`apply_migration`), in order — PENDING at release time (gated). Until applied, `get_project_kpis` fails in production (views absent). The local dev runner picks them up automatically.

### Tests

- 23 new tests, all green; full suite **1603 passed / 0 failed**:
  - `tests/test_uc_lifecycle_capture.py` (10) — trigger capture via the real raw UPDATE, re-cycles, ingest shape, injected-failure rollback, chain idempotency, GUC attribution, dirty-state E2E (UC-827 standard: coverage 60.0% / p50 3h exact).
  - `tests/test_audit_uc_lifecycle.py` (+1) — the done transition survives an injected `_release_uc_native` failure.
  - `tests/test_dual_backend.py` (12, US-11) — injected mirror failure never degrades the primary.

## [6.9.5] - 2026-06-04 — "Tenant-Scoped Keys"

Closes the last blocker of the FreeForm→Cloud/Native migration chain, found dogfooding `Dental-Data/DDBoss-Web-Saas`: the atomic ingest collided on `user_stories_pkey` because the native spec-table PK was the logical id alone (`US-01`), not namespaced by project — two projects could not both hold a `US-01` in the same shared Postgres. Plus two follow-ups surfaced in the same run: a format-dialect gap in `/switch-backend` and stale tests left behind by UC-660/UC-706.

### Added

- **`server/migration/freeform_normalize.py` (UC-709)** — pure transform from the nested FreeForm `index.json` (`{user_stories:[...]}`) to the flat `items.json` array the migration consumes (labels US/UC/AC, `parent_id`, `meta`). Faithful mode when the caller passes `ac_texts` extracted from the `.md` checkboxes; degraded mode synthesizes `ac_total` placeholder AC with exact counts (so the count guard passes) and sets `ac_degraded`.
- **`0009_tenant_scoped_pks.sql` (+ supabase mirror, UC-707)** — moves the PK of `user_stories` / `use_cases` / `acceptance_criteria` to composite `(project_id, id)` and rewires the two child FKs to composite same-tenant. Idempotent via `pg_constraint` catalog guards; no data backfill (`project_id` already populated).

### Changed

- **`server/backends/freeform_backend.py` (UC-709)** — memory-mode now detects a nested `index.json` dict and raises an actionable error naming the exploded dialect + the `normalize_source_content` recipe + the AC-in-markdown caveat, instead of the cryptic "got dict".
- **`server/tools/migration.py` (UC-707)** — `_ensure_target` builds the native backend from `dev_token` directly (no longer requires the unsatisfiable `migration_target_config` for native); new `SOURCE_TOO_LARGE_USE_BATCH` envelope for >64 KB freeform→native without a batch session.
- **`server/spec_backend.py` (UC-707)** — `parse_item_id` accepts an optional alphabetic id suffix (`[UC-004b]` → `UC-004b`).
- **`.claude/skills/switch-backend/SKILL.md` (UC-709)** — adds a format pre-flight (Paso 3/3a) that surfaces the items.json-vs-index.json mismatch at step 0, and a native prerequisite gate (Paso 2: tenant + whoami + DSN-on-server) before reading the source.
- **`tests/test_spec_mutations.py` + `tests/test_audit_log_destructive.py` (UC-708)** — realigned to the UC-660 (`items_content` kwarg in the session-backend mock) and UC-706 (creates now audit) contracts.

### Decisions

- Composite PK over surrogate UUID: the app layer was already tenant-scoped (every query filters `project_id AND id`), so the composite PK needs ~zero app-code change — minimal blast radius.
- AC normalization degradation is explicit, not silent: when AC texts aren't extracted from the markdown, counts round-trip exactly with placeholder text and `ac_degraded=True` so the skill warns.

### Compatibility

- 100% backwards-compatible. The PK migration is idempotent and recables constraints only (no row rewrite, no id change). The normalizer passes a flat `items.json` through unchanged.

### Tests

- 11 new in `tests/test_freeform_normalize.py`; `tests/test_native_tenant_pk.py` (cross-tenant isolation, Postgres-gated). Full suite **1548 passed, 0 failed**.

## [6.9.4] - 2026-06-03 — "Orphan Tenant Recovery"

Cierra el **cuarto eslabón** de la cadena de hallazgos del dogfooding (v6.9.1 → v6.9.2 → v6.9.3 → **v6.9.4**). v6.9.3 implementó la lógica de auto-provisión correctamente, pero **otra ruta la desactivaba en el camino real**: `setup_board` (`server/backends/native_backend.py`) hacía `INSERT INTO projects` **sin crear membresía**, fuera de `provision_native_project`. Se dispara en cada `set_auth_token` native, `import_spec` y migraciones legacy → deja un **tenant huérfano** (fila `public.projects` con CERO miembros). Entonces `_maybe_auto_provision` veía `exists=True` → `return False` → el gate de membresía → **FORBIDDEN** sobre una BD verificada vacía. El ecosistema se saboteaba a sí mismo. US-ORPHAN-PROVISION — 4 UC (UC-824..827), PR #90.

### Added

- **`tests/test_native_orphan_provision.py`** (UC-826) — 7 tests Postgres-gated (3 FIX B + 3 FIX A + 1 E2E del camino sucio). El E2E `test_e2e_orphan_then_migrate_recovers` crea la fila huérfana **PRIMERO** y verifica la recuperación end-to-end por el transporte por lotes (≥64 KB), estados done/backlog preservados 1:1 — la cobertura de estado sucio que faltaba y por la que pasó el gap.
- **`provision_native_project(name=..., validate_id=...)`** — dos parámetros opcionales (UC-824): `name` propaga el nombre del board en la provisión (preservando la semántica de `setup_board`); `validate_id=False` salta la validación del contrato canónico cuando el caller (setup_board) ya tiene un id aceptado, manteniendo `setup_board` permisivo sobre el id.

### Changed

- **FIX A — `setup_board` para native** (`server/backends/native_backend.py`, UC-824) delega en `provision_native_project` (tenant + membresía en una transacción), resolviendo la identidad del session `dev_token`. Nunca deja un proyecto con cero miembros; idempotente, no degrada admin. `setup_board` ahora **requiere** un token registrado válido (no puede crear un tenant sin dueño).
- **FIX B — `_maybe_auto_provision`** (`server/tools/migration.py`, UC-825) cuenta `project_members`: la condición pasa de "no existe" a "no existe O sin miembros". Adopta un tenant huérfano (0 miembros) creando la membresía del creador; mantiene `FORBIDDEN` para un tenant con ≥1 miembro (AC-13 intacto).
- **Fixtures de test** (`tests/test_native_handling.py`, `tests/test_native_provision.py`) — `setup_board` ahora requiere identidad registrada (helper `_setup_board_with_identity`); el test AC-13 siembra un owner real (antes era, implícitamente, el caso huérfano que ahora se adopta); el test "empty" espera `developers: 1` (el admin provisionado).

### Decisions

- **Invariante**: un tenant native nunca debe existir sin al menos un miembro; si por estado sucio legacy lo está, la auto-provisión lo adopta. Flujo convergente: cualquier estado sucio (0 miembros) se recupera a limpio (1 miembro = creador admin) en el primer `start_migration_session`, sin `FORBIDDEN`.
- **No contradice D2** (`native_provision_authority`): la refina — "proyecto pre-existente protegido por AC-13" = fila con **≥1 miembro**. Seguridad: un tenant con 0 miembros no tiene a quién robar → adoptarlo es seguro.
- **Estándar transversal (UC-827)**: los E2E de migración deben partir de **estados sucios realistas**, no solo de BD/fixtures vírgenes. Patrón recurrente de los 4 hallazgos: *el test pasa con el camino ideal; el dogfooding encuentra el camino real.*

### Compatibility

- 100% backwards-compatible. `provision_native_project` se reutiliza tal cual (los nuevos params son opcionales con defaults que preservan el comportamiento previo). El contrato `project_id` (D1) y el flujo OAuth/identidad no cambian.

### Tests

- 7 nuevos tests en `tests/test_native_orphan_provision.py`, todos verdes:
  - FIX B (UC-825): adopta huérfano / no adopta tenant con miembros / limpia cache de auth.
  - FIX A (UC-824): crea membresía / idempotente sin degradar admin / adopta huérfano preexistente.
  - E2E (UC-826): huérfano primero → migración por lotes se recupera sin FORBIDDEN, estados 1:1.
- Suite native completa sin regresión (396 passed).
- Las 7 fallas de `test_spec_mutations.py` son **preexistentes** (mock `_fake_get_session_backend` sin `items_content`), verificadas stasheando la rama — no son de esta release.

## [6.9.3] - 2026-06-03 — "Tenant Provisioning"

Cierra los **dos gaps combinados** descubiertos en dogfooding v6.9.2 al migrar `specbox_cloud` freeform→native **de cero**: el transporte por lotes funcionó, pero la migración se bloqueó en `start_migration_session` con `Developer X is not a member of project EmbedBuild/specbox_cloud`. **GAP 1**: el path batch no provisionaba `public.projects` + `public.project_members` cuando el proyecto nace de cero (huevo-gallina enforced por la FK `project_members→projects`). **GAP 2**: engine (`owner/repo`) y panel (slug) nunca acordaron el formato de `project_id`. US-NATIVE-PROVISION — 6 UC (UC-818..823), PR #89.

### Added

- **`server/coordination/project_id.py`** (UC-818) — contrato canónico, punto único de verdad compartido engine↔panel: `canonical_project_id(owner, repo) → "owner/repo"` (identidad, case-preserving), `display_slug(project_id) → "owner-repo"` (proyección URL-safe, idempotente), `validate_project_id` (rechaza malformados con `InvalidProjectIdError`). Funciones puras.
- **`provision_native_project()`** (`server/migration/native_handling.py`, UC-820) — UPSERT `public.projects` + `seed_native_identity(role="project_admin")` para el caller + fila `audit_log` (`OP_PROVISION_PROJECT`), todo en **una transacción**. Idempotente; nunca degrada un admin existente (decisión D2).
- **`_maybe_auto_provision`** (`server/tools/migration.py`, UC-821) — `start_migration_session` auto-provisiona el tenant + creador antes del gate de membresía cuando el target nace de cero, rompiendo el huevo-gallina. Resuelve el `developer_id` real del token y limpia la cache de auth para que el gate relea la membresía fresca.
- **`tests/test_native_provision.py`** (UC-822) — 15 tests (4 puros + 11 Postgres-gated). E2E `test_e2e_provision_then_migrate_from_scratch`: BD vacía → start (auto-provisión) → append → commit → verifica project_id canónico, creador `project_admin`, 1 US / 40 UC / 120 AC con estados done/backlog preservados, display_slug correcto. El camino que no tenía cobertura y por el que pasó el gap de v6.9.2.
- **`doc/decisions/native_project_id_contract.md`** (UC-823) — declara D1 + D2 como decisiones canónicas y documenta el cambio coordinado requerido en el panel (`specbox_cloud`).

### Changed

- **`seed_native_identity`** gana parámetro `role` (default `member`); lo propaga a `add_project_member` (UC-819).
- **`add_project_member`** valida `role` contra `VALID_PROJECT_ROLES` (`{project_admin, member}`) antes del INSERT — un rol arbitrario nunca se persiste (UC-819 AC-06).
- **`server/coordination/audit.py`** — nueva constante `OP_PROVISION_PROJECT` (operación auditada no destructiva).
- **`app_spec.md` §6** — D1 (`native_project_id_contract`) + D2 (`native_provision_authority`) registradas como decisiones canónicas del engine.

### Fixed

- **`start_migration_session`** ahora captura `ForbiddenError` y devuelve un envelope `FORBIDDEN` limpio. Un token válido que no es miembro de un proyecto **pre-existente** era antes un crash sin capturar — la superficie original del error "not a member" del hallazgo. Un proyecto pre-existente del que el caller no es miembro NO se auto-une (§6 del panel acotado a excepción de bootstrap, UC-821 AC-13).

### Decisions

- **D1 — `native_project_id_contract` = `owner/repo` + display slug derivado**: identidad `owner/repo` (cero migración de ids existentes, sin colisión cross-owner, trazabilidad GitHub); slug solo para URLs. Punto único de normalización.
- **D2 — `native_provision_authority` = el engine auto-provisiona al creador como `project_admin` (excepción de bootstrap)**: el panel sigue siendo el único editor de **otros** miembros; el engine solo auto-provisiona al propio creador en una migración de cero.

### Compatibility

- 100% backwards-compatible. El path no-batch (`migrate_backend`) y los proyectos ya provisionados quedan intactos. Cero migración de `project_id` existentes (ya son `owner/repo`).
- Cambio coordinado en el repo del panel (`specbox_cloud`): relajar la validación INSERT de `apps/api/src/routes/projects.ts:140,173` para aceptar `owner/repo` en native + derivar el display slug con el contrato compartido. Se implementa en su propio repo.

### Tests

- 15 nuevos tests en `tests/test_native_provision.py`, todos verdes (4 puros UC-818 + 11 Postgres-gated). Suite native/coordination/migration/audit sin regresión: **402 passed**.
- Pre-existing failures on `main` (`tests/test_spec_mutations.py`, 7 tests, fixture stale `_fake_get_session_backend`) permanecen — verificadas idénticas en el commit base, fuera del alcance de esta release.

## [6.9.2] - 2026-06-02 — "Batch Ingest"

Cierra el gap de **transporte** de v6.9.1 descubierto en dogfooding: la lógica del switch-backend funcionaba, pero `switch_project_backend` con `source_type='freeform'` exigía el `items.json` completo como **un único string** (`source_content`), y un board real (`specbox_cloud`: 133 KB / 568 ítems) no cabe fiablemente en un parámetro de tool sin riesgo de truncado/corrupción silenciosa. El MCP es siempre remoto desde v6.7.0. La migración a Native ahora cruza por **ingesta por lotes server-side**: `start → append × N → commit`, troceo verificable por SHA-256, escritura en **una transacción atómica**. US-NATIVE-BATCH-INGEST — 5 UC (UC-680..684), PR #88.

### Added

- **`server/migration/batch_session.py`** — `MigrationSession` + `SessionStore`: zona de staging en memoria por `session_id`, efímera (TTL), con `time_fn`/`id_fn` inyectables para tests. Una sesión sin commit expira y el cliente reinicia limpio (no hay resume; el commit es el único punto que toca Postgres).
- **`server/migration/integrity.py`** — `sha256_hex`: único punto de hashing para la verificación por chunk y el pre-flight global.
- **`NativeBackend.ingest_atomic`** (`server/backends/native_backend.py`) — escribe las 3 fases (US, UC+AC, comments) dentro de **una** `conn.transaction()` → rollback total real ante fallo a mitad (vs el per-item `continue` de `write_target`). Estados preservados verbatim (done queda done, backlog queda backlog). Re-valida membresía al commit.
- **Tools MCP** (`server/tools/migration.py`): `start_migration_session` (valida `dev_token` una vez, cache reusado, no escribe), `append_migration_chunk` (verifica hash por chunk), `commit_migration_session` (pre-flight global hash + conteo antes de cualquier INSERT, luego `ingest_atomic`).

### Changed

- **`server/migration/writer.py`** — nuevo `build_write_plan(source_data)` + `WritePlan`/`PlannedUC`: extrae la clasificación + resolución de parent + orden como datos I/O-free, compartido por `ingest_atomic`. `write_target` genérico queda intacto.
- **`switch_project_backend`** acepta `batch_session_id`: cuando el source freeform excede `BATCH_TRANSPORT_THRESHOLD_BYTES` (64 KB) y el target es native, su paso de escritura es la ingesta por lotes; el resto del switch atómico (3 lugares de config) no cambia.
- **`.claude/skills/switch-backend/SKILL.md`** — Paso 3b: plan de transporte por lotes (nº chunks, tamaño, hash) + resumen post-commit, sin pegar el blob.
- **`tests/test_native_unauthenticated.py`** — allowlist documentada de `migration.py` en el guard arquitectural (las batch tools son tools native que legítimamente devuelven el envelope `UNAUTHENTICATED`).

### Decisions

- El gap #3 (transacción envolvente) NO se resolvió hilando una `conn` por el `write_target` genérico — rompería la abstracción multi-backend (Trello/Plane no tienen `conn`). Se añadió un método `ingest_atomic` dedicado a Native que abre una transacción única.
- Staging efímero (no reanudable) por decisión de discovery: YAGNI para v1, sin estado parcial en Postgres que reconciliar.
- Chunk recomendado ≤16 KB; verificación SHA-256 por chunk + reensamblado global.

### Compatibility

- 100% backwards-compatible y aditivo. `switch_project_backend` sin `batch_session_id` usa la ruta `source_content` de siempre. No relaja el blindaje de seguridad (dev_token server-side, escritura solo en el tenant, sin exponer `service_role`, sin relajar `deny_anon`).

### Tests

- 19 nuevos tests en `tests/test_native_batch_ingestion.py`, todos verdes:
  - 10 unit (sin DB): `sha256_hex` + `SessionStore` (open/append/hash-mismatch/duplicate/reassemble/close/TTL) + sanity de la fixture ≥100 KB.
  - 9 Postgres-gated (`docker-compose.dev.yml`): tools start/append/commit, identidad cacheada, switch batch integration, `ingest_atomic` E2E ≥100 KB / 120 UC mixtos, atomicidad (rollback total + retry limpio).
- No-regresión en la suite native: 78 passed.
- Los 7 fallos pre-existentes en `main` de `tests/test_spec_mutations.py` (fixture desactualizada con kwarg `items_content`) permanecen, ajenos a esta release.

## [6.9.1] - 2026-06-02 — "Atomic Switch"

Rediseña "cambiar de backend" como **una sola operación atómica todo-o-nada** y cierra el path-bug de MCP remoto que dejaba el cambio hacia/desde `native` (Cloud) roto en producción. Reproducido en dogfooding: un `migrate_backend(freeform→native, dry_run=True)` con MCP remoto leía el filesystem del **servidor** (22 US/112 UC del propio engine en el VPS, o 0/0) en vez de las 11/88 del cliente — ejecutar el real habría escrito un proyecto vacío en Postgres y apuntado el panel Cloud a la nada. US-BACKEND-SWITCH-NATIVE — 8 UC (UC-810..817), PR #87.

### Added

- **`switch_project_backend`** (`server/tools/migration.py`) — tool MCP que orquesta migrate → seed identity → switch de los 3 lugares de config → exit-report como **todo-o-nada**, con rollback end-to-end.
- **`server/migration/orchestrator.py`** — `run_switch` compone los pasos como callables inyectables (testeable sin MCP/Postgres).
- **`server/migration/rollback.py`** — `rollback_data_migration` deshace la migración de datos (DELETE del proyecto native nuevo) si un paso posterior falla.
- **`server/migration/count_guard.py`** — `verify_count` bloquea el execute si el dry-run leyó 0 items o el conteo confirmado no coincide con el preview.
- **`require_dev_token` + `delete_native_project`** (`server/migration/native_handling.py`) — fail-fast de identidad native + DELETE para rollback.

### Changed

- **`resolve_source_backend` / `migrate_preview`** — content-passing: el source `freeform` se lee del `source_content` del cliente (memory-mode `FreeformBackend`), nunca del FS del servidor. trello/plane de la API; native del `NativeBackend` DTO.
- **`migrate_backend` / `switch_backend`** — siguen funcionando pero recomiendan la tool atómica en su respuesta.
- **`FreeformBackend`** — `get_labels`/`get_board_name` hechos FS-safe en memory-mode (devuelven vacío/default en vez de tocar `self.root`). Imports `os`/`shutil` muertos eliminados.
- **`onboard_project --backend native`** — documenta `native_db_state="empty"` + `next_action` (no dejar al usuario esperando datos inexistentes en el panel).
- **Skill `/switch-backend`** — online-first: elimina la precondición bloqueante "MCP local" (contradecía la decisión canónica "Transporte único MCP remoto + content-passing", UC-668), lee el source del cliente y escribe los 3 lugares de config de vuelta en el cliente.

### Decisions

- **Operación única atómica** (D1): `migrate`/`seed`/`switch`/`exit-report` pasan a ser pasos internos, no interfaz pública que el usuario encadena.
- **Salida de native** (D2): reservas/membresías/audit se descartan (no tienen destino single-user) + reporte auditable mostrado antes de confirmar.
- **Guard rail dry-run** (D3): confirmación de conteo obligatoria ("N US / M UC leídas del cliente") antes del execute.
- **Rollback de datos**: garantizado solo para `created_fresh` (proyecto native nuevo). Para `reuse` el rollback cubre la config pero no deshace el merge de items — documentado y avisado en el preview.

### Compatibility

- 100% backwards-compatible: `migrate_backend`/`switch_backend` mantienen su firma (params nuevos opcionales). Ningún cambio de schema.

### Tests

- `tests/test_backend_switch_native.py` — **24 passed** (0 skipped con `docker compose -f docker-compose.dev.yml up`; AC-19 gated en `PG_OK`).
  - AC-18 reproduce el bug original (MCP remoto + 11/88 cliente → lee 11/88, FS del servidor intacto).
  - AC-19 migra freeform→native contra **Postgres real** preservando estados `in_progress`/`done` + developer como miembro.
- Suites native existentes sin regresión: 51 passed (conformance + native_handling + dispatch + nxn).
- Los 7 fallos de `test_spec_mutations.py` en la suite global son preexistentes en `main` (mock desactualizado), ajenos a esta release.

## [6.9.0] - 2026-06-01 — "Self-Provisioning"

Cierra el funnel de onboarding en máquina limpia: la extensión VSCode ahora se auto-aprovisiona el engine. Cuando no encuentra el repo en disco, clona el engine público (`github.com/EmbedBuild/specbox-engine`) a un directorio gestionado (`~/.specbox/specbox-engine`) automáticamente — notifica, no pregunta — y lo mantiene al día con `git pull`. Un clon propio del usuario nunca se toca. US-VSCODE-AUTOCLONE — 4 UC (PR #86).

### Added

- **Auto-clone del engine** (UC-109/UC-110) — `resolveEnginePath()` clona el engine público a `~/.specbox/specbox-engine` automáticamente como paso 3.5, antes del `showOpenDialog` (que queda como degradación). Helpers puros `ENGINE_REPO_URL` / `managedEnginePath()` / `isManagedPath()`; `cloneManagedEngine(deps)` con git runner inyectable que nunca lanza y limpia el dir parcial en fallo. Idempotente: un clon gestionado presente no se re-clona.
- **Auto-pull del clon gestionado** (UC-111) — Phase 0 de `runUpdateFlow` hace `git pull --ff-only` solo si el engine resuelto ES el gestionado (`isManagedPath===true`); un clon de usuario en otra ruta nunca recibe pull (protección ICP-1). Pull fallido → warning no bloqueante (fire-and-forget v6.6.2).

### Changed

- **Walkthrough + README (ES+EN)** (UC-112) — describen el auto-clone gestionado; el `git clone` manual deja de ser prerequisito de la extensión. El bloque Quick Start de instalación CLI manual se conserva.
- **ENGINE_VERSION.yaml** — añadida la entrada 6.8.0 al changelog del manifiesto, que faltaba del release anterior (solo estaba en CHANGELOG.md).

### Compatibility

- 100% backwards-compatible. La extensión sigue resolviendo config/workspace/rutas comunes primero; el auto-clone es el último recurso antes del diálogo. Clones de usuario intactos.

### Tests

- +14 nuevos tests, todos verdes:
  - `vscode-extension/tests/autoclone.test.mjs` — AC-01..AC-08 + NFR idempotencia (stub de vscode/git/fs, sin red).
- Suite de la extensión 94/94 verde, sin regresión. `tsc -p ./` limpio.

## [6.8.0] - 2026-05-31 — "Connectivity UX"

Reenfoca la conectividad cliente/servidor bajo un transporte único (MCP remoto, online-first) donde el server nunca toca un filesystem ajeno y el estado del cliente fluye por content-passing vía un bridge Node. Cierra la regresión #82 (fallo silencioso en MCP remoto), hace `/audit` operativo en remoto, convierte la actualización de la extensión en un proceso pedagógico, y blinda el drift gate contra violaciones de decisiones canónicas. US-CONN-TRANSPORT — 9 UC en 4 hitos (PR #85).

### Added

- **FreeForm content-passing** (UC-660/661/662) — las 7 tools de mutación aceptan `items_content` y operan sobre un dict en memoria; bridge cliente `lib/mcp-client-io.mjs` (`readTrackingBundle`/`writeTrackingBundle`) con guard de path-traversal; FreeForm first-class en el onboarding de la extensión sin Python.
- **Audit analyzers client-side** (UC-663) — los 8 analyzers SQuaRE ISO/IEC 25010 portados de Python a Node `.mjs` en `.quality/scripts/audit/`; `lib/scoring.mjs` réplica de `scoring.py`; `submit_quality_audit(report)` valida el reporte construido en el cliente. El PDF se sigue renderizando server-side.
- **Updater pedagógico de la extensión** (UC-664/665/666) — `detectClientConfigCase()` (5 casos), auto-migración de transporte con backup `.bak-<ts>` + comando "Revert last migration", orquestador `runUpdateFlow()` fire-and-forget por fase, mensaje mínimo para el caso sin cambios.
- **Drift gate canónico** (UC-667/668) — `validate_discovery_completeness` valida contra `app_spec.md § canonical_decisions`; registrada la nueva decisión canónica de transporte (append-only).

### Changed

- `server/tools/spec_mutations.py`, `spec_driven.py`, `backends/freeform_backend.py`, `auth_gateway.py` — content-passing en mutadores FreeForm.
- `server/tools/discovery.py` — gate validado contra decisiones canónicas.
- `.claude/skills/audit/SKILL.md`, `feedback/SKILL.md` — flujo de analyzers locales + cableado al bridge (UC-661 AC-02).
- `vscode-extension/src/{updater,extension,mcp,auth}.ts` — updater orquestador + FreeForm first-class.

### Compatibility

- 100% backwards-compatible. Cierra la clase de fallo silencioso del #82 sin cambios de schema.

### Tests

- Bridge FreeForm 21/21 · Audit analyzers 19/19 · Extensión VSCode 80/80 · suite Python de la feature verde · tsc RC=0.
- Bug fix de paso: regex `/g` module-level con `lastIndex` compartido bajo concurrencia (portability analyzer) → regex fresco por uso + test de regresión.

## [6.7.0] - 2026-05-28 — "Zero-Friction Onboarding"

Dos features encadenadas del onboarding de la extensión VSCode, mergeadas en [PR #82](https://github.com/EmbedBuild/specbox-engine/pull/82). Disparadas por el feedback de un beta-tester (ICP-2) bloqueado por la dependencia de Python: como el MCP server se sirve gratis en remoto, el modo Local no aportaba valor suficiente para justificar la fricción; y la extensión sabía qué faltaba pero no lo comunicaba proactivamente.

### Added

- **Gate de prerequisitos no bloqueante** (US-VSCODE-PREREQ-GATE) — nuevo `vscode-extension/src/prerequisites.ts` con `evaluatePrerequisites(health)` (pura, testeable) que clasifica el entorno en `ready`/`degraded` sobre el set crítico (Claude Code, Engram, Node, MCP SpecBox, MCP Engram; GGA es opcional). En el arranque, si `degraded`, `showWarningMessage` no bloqueante avisa que SpecBox puede no funcionar correctamente, con acciones (Run Setup Wizard / Configure MCP / Open Guide). Silencio si `ready`.
- **Comando "SpecBox: Check Prerequisites"** (`specbox.checkPrerequisites`) — re-evalúa el entorno a demanda desde la paleta; declarado en `package.json` + nls EN/ES.
- **Helpers puros en `mcp.ts`** — `buildRemoteServerConfig` y `buildEngramInstallPlan`, testeables sin `vscode`.

### Changed

- **Onboarding cero-Python** (US-VSCODE-ZERO-PYTHON) — `mcp.ts`: eliminado el modo Local del MCP (QuickPick local/remote + rama `uv`/`python` + `findEnginePath` huérfano); `configureSpecbox` escribe directo el endpoint hospedado (`npx mcp-remote`). Engram migra de `pip/pipx` a `brew install gentleman-programming/tap/engram` con fallback manual; sigue Required.
- **Python eliminado de la UI** — `health.ts` (sin `checkPython` ni campo `python`), `constants.ts` (sin `REQUIRED_PYTHON_VERSION`), `statusbar.ts`, `onboard.ts`, `views/status-tree.ts`. El panel Status ya no muestra fila Python.
- **Docs** — walkthrough, `package.json`, `README.md` y `README.es.md` de la extensión purgados de Python; Engram documentado vía Homebrew. README raíz + CLAUDE.md con sección v6.7.0.

### Decisions

- Sin fallback air-gapped: el cliente depende del MCP remoto gratuito (decisión de producto explícita; no se conserva un modo local oculto).
- Severidad del gate: warning no bloqueante (filosofía "avisar, no impedir" + arranque rápido de v6.6.2).
- Alcance del gate incluye MCP configurado (SpecBox + Engram), no solo binarios.

### Compatibility

- 100% backwards-compatible. No toca el server Python ni el backend de tracking. La decisión canónica "FreeForm requiere MCP local (stdio)" es sobre el MCP de tracking, no sobre el MCP del engine que configura la extensión — no afectada.

### Tests

- +9 tests de la extensión (`tests/mcp.test.mjs` + `tests/prerequisites.test.mjs`), 56/56 verde. `npm run compile` limpio.

## [6.6.2] - 2026-05-28 — "Fast Activate"

Hotfix crítico descubierto tras publicar v6.6.1 al Marketplace: la extensión VSCode se quedaba indefinidamente en **"Activating…"** para prácticamente todos los usuarios. Trazabilidad: UC-653 bajo US-VSCODE-GITHUB-OAUTH ([PR #81](https://github.com/EmbedBuild/specbox-engine/pull/81)).

### Fixed

- **Extensión atascada en "Activating…"** — `activate()` hacía `await` en serie de `health.run()`, el prompt del `ExtensionUpdater` ("Update extension?") y el onboarding gate. El `showInformationMessage` del updater **bloquea hasta que el usuario pulsa**. Como cada release bumpa la versión, tras publicar v6.6.1 todos los usuarios tenían engine local 6.6.0 ≠ extensión 6.6.1 → el prompt saltaba en cada primer `activate` y, al estar `await`eado dentro de `activate()`, VS Code se quedaba en "Activating…" hasta que el usuario respondiera (o para siempre si lo ignoraba). Confirmado vía Extension Host log: `specbox-engine` inicia activación y nunca reporta finalización.

### Changed

- `vscode-extension/src/extension.ts` — `activate()` registra comandos/vistas y arma el polling de identidad de forma **síncrona** y retorna de inmediato. Todo el trabajo lento/interactivo (health check, prompt de update, onboarding gate, refresh inicial de identidad) se mueve a `runStartupTasks()`, disparado con `void` (fire-and-forget) y con guards por fase para que nada pueda volver a colgar la activación.

### Decisions

- Trade-off aceptado: las welcome views del sidebar pueden mostrar estado vacío ~1-15s al arrancar (hasta que `health.run()` resuelve y dispara `setContext`) — un parpadeo breve a cambio de eliminar el cuelgue eterno.

### Compatibility

- 100% backwards-compatible. Sólo toca `vscode-extension/src/extension.ts`; backend MCP, cloud y los otros backends de tracking no se ven afectados.

### Tests

- 47/47 verde en la suite `node:test` de la extensión (sin regresión). `tsc -p ./` y lint i18n limpios. Verificación manual en directo: la extensión pasa de "Activating…" a estado normal sin requerir interacción del usuario.

## [6.6.1] - 2026-05-28 — "Loopback Resilience"

Patch que cierra dos defectos del flujo OAuth de la extensión VSCode descubiertos en el smoke test post-deploy de v6.3.0 (cross-repo con [specbox_cloud#49](https://github.com/EmbedBuild/specbox_cloud/pull/49) / UC-905, ya en producción). El bug de captación de usuarios (identidad cruzada) lo arregló el cloud; este patch endurece el lado consumidor de la extensión. Trazabilidad: UC-652 bajo US-VSCODE-GITHUB-OAUTH ([PR #80](https://github.com/EmbedBuild/specbox-engine/pull/80)).

### Fixed

- **Loopback timeout prematuro (`ERR_CONNECTION_REFUSED`)** — `startLoopbackServer` armaba el timeout de 5 min al crear el server, antes de que el usuario navegara. Leer la pantalla "Confirm your account" del cloud, cambiar de cuenta GitHub o despejar el diálogo "open external website" de VS Code agotaba el reloj y el callback caía en un puerto muerto. Ahora el timeout es de 10 min y se arma vía `armTimeout()` idempotente **sólo tras un `openExternal` exitoso**, de modo que el tiempo de setup no cuenta contra la ventana de sign-in.
- **Token persistido sin verificar identidad** — `runSignIn` guardaba el `mcp_token` sin comprobar a qué developer resuelve. Ahora llama `fetchWhoami()` antes de persistir, rechaza con `identity_unverified` si el cloud no confirma identidad, y muestra el handle real ("Signed in as @handle"). Cierra **UC-645 AC-05**, especificado en v6.3.0 pero sin implementar.

### Added

- **`describeSignInError()`** — helper que centraliza los copys accionables de error de sign-in (`timeout` / `browser_blocked` / `identity_unverified`) para el onboarding y el comando directo `specbox.signIn`. Strings nuevas en los bundles l10n EN + ES (paridad 42/42).

### Changed

- `vscode-extension/src/oauth.ts` — `LoopbackServer` expone `armTimeout()`; `CALLBACK_TIMEOUT_MS` 5 → 10 min.
- `vscode-extension/src/auth.ts` — `runSignIn` verifica identidad vía whoami; `maybeShowOnboarding` muestra el handle real.
- `vscode-extension/src/extension.ts` — el comando `specbox.signIn` usa `describeSignInError`.

### Compatibility

- 100% backwards-compatible. Sólo toca `vscode-extension/`; backend MCP, cloud y los otros 3 backends de tracking no se ven afectados.

### Tests

- 47/47 verde en la suite `node:test` de la extensión (+4 nuevos del timeout diferido, sin regresión sobre los 43 previos). Lint i18n y `tsc -p ./` limpios.

## [6.5.0] - 2026-05-27 — "Stitch Native Migration — Behavioural (PR-2)"

Cierra el ciclo de la migración Stitch iniciado en v6.4.0. PR-1 introdujo la foundation (cliente nativo + enums reales + mapper VEG↔M3 + cleanup quota). **Esta PR-2 cablea esa foundation al pipeline real**: `generate_design_md_tool` emite Material 3 estricto, `stitch_generate_screen_v2` limpia prompts cuando hay DS aplicado, `/visual-setup --migrate-stitch` cubre los 6 casos de migración, y `upgrade_project` + `version_matrix` surfacean el nuevo `stitch.contract`. Cutover duro de `inline_prefix_v1` sigue planificado para v7.0 (ver `doc/migrations/v7_stitch_native_chain.md`).

Trazabilidad: PRD `doc/prd/stitch_native_migration_prd.md` UCs UC-704 (F5), UC-705 (F6), UC-706+UC-707 (F7) y UC-709+UC-710 (F9). UC-700–UC-703 y UC-708 ya entregados en v6.4.0.

### Added

- **`server/design_md/material3_view.py`** — proyección Material 3 de un `DesignMd`. `build_material3_frontmatter(doc, archetype, brand_kit?, jtbd_overrides?)` produce el YAML que Stitch parsea server-side (theme block + tokens M3 + typescale semántica). `render_veg_notes_section` preserva semántica VEG en el cuerpo Markdown.
- **`server/design_md/writer.py`** acepta `material3=<Material3FrontMatter>` y emite el frontmatter alternativo + una sección final `## VEG Notes`. `io.save(...)` propaga el parámetro.
- **`stitch_generate_screen_v2` parámetros nuevos**: `contract` (`native_v2` default, `inline_prefix_v1` legacy) y `design_md_content` (solo legacy). Cuando `native_v2` detecta DS aplicado vía `list_design_systems`, el helper `_strip_theme_directives` elimina líneas con colors / fonts / roundness del prompt antes de pasarlo a la fallback chain. Output enriquecido con `prompt_mode` (`design_system_applied` / `design_system_missing` / `inline_prefix`) + `design_system_info`.
- **`server/tools/stitch_migration.py`** — 3 MCP tools nuevos:
  - `detect_stitch_migration_case(project, settings_local_json?, design_md_content?, generated_screens_count)` clasifica el proyecto en uno de los 6 casos A–F con `evidence` + `recommended_action`.
  - `migrate_project_to_native_v2(project, case, ...)` devuelve la recipe ordenada (`actions`, `files_to_write`, `stitch_calls`, `settings_patch`, `confirmation_required`). Planning-only: no ejecuta, la skill `/visual-setup --migrate-stitch` orquesta. Caso D pide literal `MIGRATE-RETROACTIVE`, caso E pide `APPLY-PROPOSAL`.
  - `get_stitch_migration_stats(project, migration_jsonl_content?)` agrega `.quality/logs/stitch-migration.jsonl` (content-passing) y devuelve `status` ∈ `{no_data, in_progress, completed, failed}` + counts por case / action / outcome.
- **`.claude/skills/visual-setup/SKILL.md`** — sección "Modo `--migrate-stitch` (v6.5.0)" con el playbook de 5 pasos (pre-check → recipe → preview → exec → telemetría) + tabla resumen de los 6 casos.
- **`upgrade_project`** devuelve `stitch_migration_alignment` (advisory con `current_contract`, `target_contract`, `cutover_release=v7.0`, doc link) + `stitch_contract` para que consumidores agreguen sin re-leer meta.
- **`get_version_matrix`** añade columna `stitch_contract` por proyecto (`native_v2 | inline_prefix_v1 | unknown | not_applicable`) + `stitch_contract_summary` con totales globales + `stitch_migration_hint` que cuenta cuántos proyectos siguen en legacy y enlaza al runbook v7.0.
- **3 nuevos archivos de tests** (67 tests):
  - `tests/test_stitch_migration.py` — clasificador (6 casos + multirepo precedence), recipe shape per case, agregador telemetría, recomendaciones.
  - `tests/test_design_md_material3_view.py` — resolución fonts/roundness/luminance, derivación colors M3, mapping ArchetypeId → VegArchetype, serializer M3 vs default.
  - `tests/test_stitch_generate_v2_prompts.py` — heurística `_strip_theme_directives`, `_resolve_prompt_for_contract` en los 5 modos (inline / native_v2 con/sin DS / fallback / list_design_systems failure).

### Changed

- **`generate_design_md_tool`** acepta `contract` (default `native_v2`) y emite el frontmatter Material 3 cuando se activa. Output incluye campos nuevos `contract` y `material3`. `inline_prefix_v1` reproduce el output v5.31 sin cambios.
- **`_StitchOpsAdapter`** ya no expone `build_site` (la tool fantasma se eliminó en v6.4.0); reemplazado por un comentario apuntando a `stitch_build_site_batched_v2`.
- **`server/server.py`** registra `register_stitch_migration_tools(mcp)` después de los wrappers v5.31.
- **`tests/test_stitch_v2_design_md.py::TestUploadDesignMdToStitch`** ajustado: la tool legacy `upload_design_md_to_stitch` requiere ahora `contract="inline_prefix_v1"` en `generate_design_md_tool` porque parsea con el schema SpecBox-native (incompatible con el frontmatter M3 por diseño). El path moderno (v6.4.0+) es `stitch_upload_design_md`.

### Versions

- `ENGINE_VERSION.yaml`: 6.4.0 → 6.5.0.
- `pyproject.toml`: 6.4.0 → 6.5.0 con descripción actualizada.
- `CLAUDE.md` header + "Engine Version" alineados a v6.5.0.

### Tests

Suite final: **1316 passed, 71 skipped, 0 failed** (+67 vs v6.4.0).

### Migration

100% backwards-compatible. Comportamientos relevantes:

- **`generate_design_md_tool` cambia default a `native_v2`**. Proyectos nuevos arrancan directamente en M3. Proyectos legacy que dependan del frontmatter SpecBox-native deben pasar `contract="inline_prefix_v1"` explícitamente (sólo `upload_design_md_to_stitch` v5.31 requiere esto — todo lo demás funciona con M3).
- **`stitch_generate_screen_v2`** ahora ignora colors/fonts/roundness del prompt cuando hay DS aplicado. Si el caller necesita el comportamiento viejo, pasar `contract="inline_prefix_v1"` + `design_md_content`.
- **Skill `/visual-setup --migrate-stitch`** es el camino oficial para migrar proyectos existentes. Caso D (Stitch con screens sin DS) por default usa **D.2 retroactive asistido** con preview pre/post + literal `MIGRATE-RETROACTIVE` antes de aplicar.

---

## [6.4.0] - 2026-05-26 — "Stitch Native Migration"

PR-1 de la migración Stitch a la chain nativa post-Google-I/O. **Foundation, no cutover.** Esta release introduce los componentes técnicos (cliente + enums reales + mapper VEG↔M3 + tests) y elimina deuda visible (subsistema de cuota, tools fantasma). La adaptación de `generate_design_md_tool`, `stitch_generate_screen_v2` y la skill `/visual-setup --migrate-stitch` se entrega en una **PR-2 posterior** una vez validado el mapping VEG↔M3 con el mantenedor.

El smoke test contra la API real (incluido en evidencia bajo `.quality/evidence/stitch_smoke/`) confirma 8 de 8 pasos verde para la chain canónica (upload → create_design_system_from_design_md → list → update → apply), validando el contrato técnico del PRD.

Trazabilidad: PRD `doc/prd/stitch_native_migration_prd.md` con 13 UCs (UC-700 a UC-712). PR-1 cubre UC-700 (foundation cliente), UC-701 (tools MCP de design-system), UC-702 (REST batchCreate), UC-703 (mapper VEG↔M3) y UC-708 (quota purge). PR-2 cubrirá el resto.

### Added

- **`server/stitch_enums.py`** — 8 enums sincronizados con `tools/list` del MCP real: `ColorMode` (3v), `ColorVariant` (10v incluyendo `TONAL_SPOT` y `NEUTRAL` que las docs públicas no listan), `Roundness` (6v incluyendo `ROUND_TWO`), `StitchFont` (**65 fonts** vs 9 documentadas públicamente), `DeviceType` (sin `AGNOSTIC`), `CreativeRange`, `VariantAspect`, `ScreenType`.
- **6 wrappers nativos en `server/stitch_client.py`**: `upload_design_md`, `create_design_system`, `create_design_system_from_design_md`, `update_design_system`, `list_design_systems`, `apply_design_system`. Pre-flight validation: rechaza el campo legacy `font` y los campos `x/y/width/height` en `selectedScreenInstances` que el servidor rechazaría con error opaco.
- **`server/stitch_client.py::upload_via_rest_batch_create`** — helper REST `POST /v1/projects/{id}/screens:batchCreate` para DESIGN.md > 5KB, HTML, e imágenes (PNG / JPEG / WebP). Bypassa el límite de output tokens del LLM en el base64 echo de la MCP tool.
- **6 `@mcp.tool` correspondientes en `server/tools/stitch.py`**: `stitch_upload_design_md` (auto-elige MCP vs REST según tamaño), `stitch_create_design_system`, `stitch_create_design_system_from_design_md`, `stitch_update_design_system`, `stitch_list_design_systems`, `stitch_apply_design_system`.
- **`server/veg/material3_mapper.py`** — mapper determinista de los 6 arquetipos VEG (`corporate`, `startup`, `creative`, `consumer`, `gen_z`, `gobierno`) a `Material3Theme`. Resolution order: archetype defaults → JTBD overrides → brand-kit overrides. Función inversa `material3_to_veg_hints` para migration case E.
- **`tests/test_stitch_enums.py`, `tests/test_veg_material3_mapper.py`, `tests/test_stitch_client_native.py`** — 40 tests dedicados pinning enums contra `mcp_tools_schema.json`, validando todas las combinaciones del mapper y los payloads JSON-RPC de los 6 wrappers nuevos.
- **`.quality/evidence/stitch_smoke/`** — 3 scripts Python standalone (`smoke_test.py`, `smoke_test_mcp.py`, `smoke_test_mcp_v2.py`) + 4 reports (Markdown + JSON) + `mcp_tools_schema.json` con los 14 tool schemas reales del servidor. Reusables: `STITCH_API_KEY=... python3 smoke_test_mcp_v2.py` reproduce el verdict.
- **`doc/prd/stitch_native_migration_prd.md`** (615 líneas) — PRD canónico con 13 UCs, evidencia smoke, decisiones (D.2 retroactivo, cutover v7.0), mapping table VEG↔M3, riesgos, orden de ejecución.

### Removed

- **`server/stitch_quota/`** entero (módulo `computation.py` + `__init__.py`). Stitch MCP es free of charge (verificado por la extensión oficial Gemini CLI + smoke v2). La cuota documentada 350+200 corresponde a la UI web, no al MCP.
- **`get_stitch_quota_status` MCP tool** — junto con los imports muertos en `server/tools/stitch_v2.py`.
- **`FlashSafetyNet` strategy** del enum `FallbackStrategy` + parámetros `enable_flash_safety_net` / `flash_model_id` / `flash_safety_net` de `generate_screen_with_fallback` y `stitch_generate_screen_v2`. Degradar a Flash era un workaround para una cuota que no existe.
- **`.claude/hooks/stitch-quota-guard.mjs`** + su entry `PreToolUse` en `.claude/settings.json`.
- **Secciones `quota` y `flash_safety_net`** de `templates/settings.json.template`.
- **`tests/test_stitch_quota.py`** + clase `TestFlashSafetyNet` de `tests/test_stitch_orchestration.py`.
- **2 tools fantasma**: `StitchClient.extract_design_context` y `StitchClient.build_site` + sus MCP wrappers `stitch_extract_design_context` y `stitch_build_site`. No existen en la API del MCP de Stitch (verificado vía `tools/list`); los tests legacy quedaron como assertions de no-existencia.

### Changed

- **`server/stitch_client.py`** — añadido `STITCH_MCP_URL` y `STITCH_REST_BASE` como constantes separadas; `STITCH_BASE_URL` se mantiene como alias backwards-compat para callers externos. Nuevo timeout `DESIGN_SYSTEM_TIMEOUT = 180s` para tools de DS (la latencia real medida es 43s para `create_design_system_from_design_md` y 19s para `apply_design_system`).
- **`templates/settings.json.template`** — añadida zona `stitch.contract` con valor default `native_v2` (proyectos nuevos arrancan en la chain nativa). El valor `inline_prefix_v1` queda como contrato legacy soportado en v6.x; removido en v7.0.
- **`pyproject.toml`** y **`ENGINE_VERSION.yaml`** bumpeados a `6.4.0` "Stitch Native Migration".

### Documentation

- **`CLAUDE.md`** — sección "Stitch MCP Proxy v5.6.0" reescrita en `Stitch MCP Proxy (v6.4.0)`: lista las 14 tools nativas reales, los enums verdaderos (65 fonts, TONAL_SPOT, etc.), elimina las afirmaciones obsoletas ("350 Standard + 200 Experimental por mes", "Stitch MCP no expone endpoint nativo de attach", `AGNOSTIC` en DeviceType).
- **`CHANGELOG.md`** — esta entrada.

### Tests

Suite verde post-cleanup: **1249 passed, 71 skipped, 0 failed** (+57 vs baseline v6.1.1, -3 tests obsoletos eliminados).

### Migration

**Aditivo, no destructivo.** Proyectos onboarded antes de v6.4.0 mantienen `stitch.contract=inline_prefix_v1` (o sin setting alguno) y siguen funcionando sin cambios. Las 6 tools nativas + el mapper + los enums están disponibles para callers nuevos y para la PR-2 que las integrará en `generate_design_md_tool` y `stitch_generate_screen_v2`.

Para usar la chain nativa hoy manualmente:

```python
client = StitchClient(api_key=STITCH_API_KEY)
upload = await client.upload_via_rest_batch_create(
    project_id, content_bytes=design_md.encode(), mime_type="text/markdown"
)
inst = upload["screenInstances"][0]
ds = await client.create_design_system_from_design_md(
    project_id, selected_screen_instance={"id": inst["id"], "sourceScreen": inst["sourceScreen"]}
)
await client.apply_design_system(project_id, ds["assetId"], [{"id": s, "sourceScreen": ss} for ...])
```

Cutover duro previsto para v7.0: el contrato `inline_prefix_v1` se eliminará y `upload_design_md_to_stitch` operará exclusivamente sobre la chain nativa. Documentado en el PRD bajo "Backwards compat strategy".

---

## [6.1.1] - 2026-05-25 — "Cutover Followup"

Patch release que cierra 11 residuos identificados tras v6.1.0 (Cloud Cutover). La pieza más grave era la tool MCP `get_sala_de_maquinas` que seguía registrada y expuesta — un cliente que la llamase recibía datos vivos en vez del esperado tool-not-found. Sumado a docstrings, menciones en skills, canónicos `doc/app/` desactualizados, entradas huérfanas en VSCode extension y `ENGINE_VERSION.yaml` features array. Cero código nuevo, sólo deletes + cleanup de strings.

Trazabilidad: US-CUTOVER-FOLLOWUP → UC-625..UC-633 → 26 ACs en backend FreeForm `ff-ed0c02f4565a`. PRD en `doc/prd/US-CUTOVER-FOLLOWUP_prd.md`, plan en `doc/plans/US-CUTOVER-FOLLOWUP_plan.md`.

### Removed

- **Tool MCP `get_sala_de_maquinas`** — el gran agujero del cutover. 177 LoC eliminadas de `server/tools/state.py`. Los helpers privados (`_read_registry`, `_filter_by_days`, `_read_jsonl`, `_read_meta`, `_compute_e2e_trend`) se preservan porque las tools `report_*` los siguen usando (UC-625).
- **Línea en `server/server.py:135`** "View the Sala de Máquinas global dashboard..." del FastMCP `instructions` string (UC-625).
- **Fila Dashboard React + fila Dashboard Vite** de la tabla Stack en `doc/app/app_spec.md`. Apuntaban a `server/dashboard/package.json` que ya no existe (UC-629).
- **Entry `sala-de-maquinas-embedded`** del array `features:` en `ENGINE_VERSION.yaml` (UC-630). Array `commits:` histórico preservado.
- **VSCode extension command `specbox.openDashboard` + setting `specbox.dashboardUrl`** + 3 líneas de `src/extension.ts`. Las 5 capacidades restantes (install / healthCheck / onboard / showStatus / configureMcp) + sidebar trees (status / skills) intactas (UC-632).

### Changed

- **Docstrings Python** reescritos para apuntar a "consumidores externos (specbox_cloud, scripts ad-hoc)" en vez de a Sala de Máquinas específicamente (UC-626):
  - `server/tools/benchmark.py::generate_benchmark_snapshot`
  - `server/audit/persistence.py` module docstring
  - `server/app_docs/drift_detector.py` module docstring + `app_docs_drift_for_heartbeat` tool docstring
- **Docstrings Node hooks** mismo cleanup (UC-627):
  - `.claude/hooks/app-docs-sync-guard.mjs`
  - `.claude/hooks/context-budget-guard.mjs`
- **Skills body** (frontmatter intacto) reescriben menciones a "consumidores externos (specbox_cloud)" (UC-628):
  - `.claude/skills/plan/SKILL.md:584`
  - `.claude/skills/audit/SKILL.md:61`
  - `.claude/skills/discovery/SKILL.md:414`
- **Canónicos `doc/app/`** (UC-629):
  - `app_spec.md` versión doc 1 → 2; tabla Stack actualizada (Engine package 5.33.0 → 6.1.x; Contenedor multi-stage → single-stage Python); zona brand_visual menciona specbox_cloud en vez de "salvo Sala de Máquinas"
  - `app_prd.md` versión doc 1 → 2; zona vision menciona specbox_cloud y elimina "164 tools + Sala de Máquinas"; zona scope v1 actualizada
- **VSCode extension** bumped 5.21.0 → 5.21.1 (UC-632).
- **`.claude/settings.local.json`** (gitignored, local-only): entrada `mcp__specbox-engine__get_sala_de_maquinas` eliminada del array de allowedTools (UC-631).

### Documentation

- **`doc/decisions/cloud_cutover.md`** recibe sección final "v6.1.1 followup" documentando que la deuda residual quedó cerrada en esta release (UC-633).
- **`doc/prd/US-CUTOVER-FOLLOWUP_prd.md`** (370 LoC) — PRD técnico con 9 UCs, 26 ACs, Definition Quality Gate aprobado.
- **`doc/plans/US-CUTOVER-FOLLOWUP_plan.md`** (244 LoC) — plan de implementación por fases.

### Tests

Suite verde sin cambios numéricos: **1192 passed, 71 skipped, 0 failed** (idéntico a baseline v6.1.0). Node `node:test` lib tests 15/15 verde.

### Migration

Cero acción requerida para proyectos onboarded. La tool `get_sala_de_maquinas` eliminada no era invocada por specbox_cloud (que lee Supabase directo). Las menciones residuales en proyectos cliente (si las hay en su `.claude/settings.local.json`) se ignoran silenciosamente: tool deregistrada = no aparece en discovery.

## [6.1.0] - 2026-05-25 — "Cloud Cutover"

> **⚠️ NOTA POSTERIOR (añadida 2026-07-31) — esta entrada está PARCIALMENTE SUPERADA.**
> El apagado del VPS `mcp-specbox-engine.jpsdeveloper.com` que anuncia este release
> **no llegó a consumarse**. Desde **v6.7.0 "Zero-Friction Onboarding"** ese endpoint es el
> **transporte MCP remoto canónico** del ecosistema: la extensión VSCode eliminó el modo
> local y escribe directamente
> `npx mcp-remote https://mcp-specbox-engine.jpsdeveloper.com/mcp`.
>
> Lo que **sí** se eliminó y sigue eliminado es la "Sala de Máquinas" (dashboard React,
> REST `/api/*`, heartbeats, skill `/remote`) — esa parte de la entrada es correcta.
>
> **No sigas la instrucción de la sección Migration** que pide mover `SPECBOX_ENGINE_MCP_URL`
> a stdio local: te saca del endpoint canónico. `SPECBOX_SYNC_TOKEN` sí sigue muerto y se
> puede borrar del shell profile.

Minor release que **elimina la "Sala de Máquinas"** — dashboard global multi-proyecto que vivía dentro del MCP server (frontend React + REST API + heartbeats + GitHub sync + skill `/remote`). La función de panel multi-proyecto la absorbe **specbox_cloud** (panel web externo), que lee directamente la instancia Supabase del Native Backend y llama al MCP para escrituras de coordinación (`reserve_uc` / `release_uc`). Reduce ~3.800 LoC de código vivo + ~237k LoC de `node_modules`, deja el Dockerfile single-stage Python (sin Node), apaga el VPS `mcp-specbox-engine.jpsdeveloper.com` y su dominio.

### Removed

- **Frontend dashboard** — `server/dashboard/` completo (React 19 + Vite + Tailwind + Recharts, ~1.800 LoC TSX/TS).
- **Backend HTTP** — `server/dashboard_api.py` (877 LoC, 16 endpoints REST: `/api/sala`, `/api/projects`, `/api/heartbeat`, `/api/sync/github`, etc.) y `server/github_sync.py` (225 LoC).
- **MCP tools** — `get_project_live_state`, `get_all_projects_overview`, `get_active_sessions`, `refresh_project_state`, `get_heartbeat_stats`.
- **Hooks** — `heartbeat-sender.mjs` (231 LoC), `mcp-report.mjs` (29 LoC), `e2e-report.mjs` (59 LoC), `lib/http.mjs` (144 LoC, cliente MCP HTTP).
- **Hooks legacy** — `legacy-bash/{heartbeat-sender,mcp-report,e2e-report,on-session-end,implement-checkpoint}.sh`.
- **Skill** — `/remote` (wrapper conversacional para OpenClaw / WhatsApp / Discord).
- **Tests** — `test_dashboard_api`, `test_github_sync`, `test_heartbeat`, `test_heartbeat_stats`, `test_live_state`, `test_remote_summaries`.
- **Artefacto en repo** — `specbox-state.json` en la raíz (era live state pero se commiteaba a `main`).
- **Env var** — `SPECBOX_SYNC_TOKEN` deja de tener sentido en cualquier lado.
- **Dockerfile Stage 1** — `dashboard-builder` (Node 20-slim) ya no existe; build single-stage Python.

### Changed

- **`server/server.py`** ahora expone una única `@mcp.custom_route("/health")` mínima (status + version) para que el `HEALTHCHECK` del Dockerfile siga funcionando. Sin telemetría, sin live state.
- **`on-session-end.mjs`** y **`implement-checkpoint.mjs`** dejan de hacer `spawn` a los hooks de heartbeat / mcp-report. La telemetría local (`.quality/logs/`, Engram save) sigue intacta.
- **`/handoff` skill** ya no menciona heartbeat en su mensaje final ni en su sección de idempotencia.
- **`/implement` skill** ajusta los dos docstrings que mencionaban `heartbeat-sender.mjs` y "Sala de Máquinas".
- **`CLAUDE.md`** reescrito: header sin "176 tools" ni "Sala de Máquinas dashboard"; tabla de skills sin `/remote`; tabla de hooks sin `heartbeat-sender` / `mcp-report` / `e2e-report`; secciones "Remote Telemetry (v3.3)" y "Remote State Management (v5.6.0)" reemplazadas por una sección "Cross-project state (v6.1.0 Cloud Cutover)" que documenta el cambio y apunta a specbox_cloud.
- **`README.md`** drops 2 menciones de "Sala de Máquinas" (ES + EN) en la sección v5.32.0.
- **`install.sh`** drops `/remote` del echo final de skills instaladas.
- **`pyproject.toml`** versión 6.0.2 → 6.1.0 + nueva descripción.
- **`ENGINE_VERSION.yaml`** versión 6.0.2 → 6.1.0 + codename "Cloud Cutover".

### Preserved

- **NativeBackend on Supabase** (`server/backends/native_backend.py` 1.260 LoC + `server/db/` + `server/coordination/`) intacto. specbox_cloud lee la misma instancia.
- **Tools de coordinación** (`whoami`, `reserve_uc`, `release_uc`, `register_native_branch`) intactas — son la API que specbox_cloud llama para escrituras.
- **Audit log + audit submit** (`submit_quality_audit`, `attach_audit_evidence`) intactos.
- **Engram local save** en `on-session-end.mjs` se mantiene.

### Migration

Proyectos onboarded en v5.x con los 3 hooks `.mjs` viejos en su `.claude/hooks/` **siguen funcionando**: los `spawn` desde `on-session-end.mjs` y `implement-checkpoint.mjs` ahora fallan silenciosamente con `ENOENT` (los archivos ya no existen en el engine) y el resto del hook continúa. Para limpiar a fondo: re-ejecutar `./install.sh` desde v6.1.0 o borrar manualmente los `.mjs`.

Si alguien tiene `SPECBOX_SYNC_TOKEN` o `SPECBOX_ENGINE_MCP_URL=https://mcp-specbox-engine.jpsdeveloper.com/mcp` exportados, puede borrar el primero (ya no se lee en ningún sitio) y debe cambiar el segundo a `stdio` local o al endpoint MCP que provea specbox_cloud — la URL del VPS deja de responder cuando se apague el servicio.

### Documentation

- **`doc/decisions/cloud_cutover.md`** — decisión arquitectural completa con contexto, rationale, consecuencias, riesgo (no duplicar escrituras de reservations en specbox_cloud) y rollback plan.

### Tests

Suite: `1243 passed → 1192 passed` (-51 tests, todos del dominio eliminado). 71 skipped, 0 failed. Node `node:test` lib tests: 15/15 verde.

## [6.0.2] - 2026-05-25 — "Smoke Test Followups"

Patch release que cierra los 3 issues abiertos descubiertos durante el smoke test de v6.0.1 (#60, #61, #62) y elimina el último hardcodeo de versión runtime que sobrevivía en `server/server.py` desde v5.29. Bumpea también `fastmcp 3.1.0 → 3.3.1` con pin upper-bounded para evitar saltos major silenciosos. Cero cambios de comportamiento para tools no-deprecadas.

### Added

- **`submit_quality_audit` autogenera `audit_id`** (issue #61). Cuando el cliente no incluye `audit_id` en el `report` payload, el server lo genera con `new_audit_id()` (formato `audit_YYYYMMDDTHHMMSSZ`). Si el cliente quiere idempotencia, puede seguir pasando su propio `audit_id` y el server lo respeta verbatim. Documentado en el docstring de la tool.
- **`drift.kind` en respuesta de `validate_discovery_completeness`** (issue #62). Cuando el parser encuentra la resolución, expone qué resolución matcheó (`feature_creep_rejected`, `app_market_updated`, `documented_exception`, `no_drift`). Habilita futuros gates estrictos sin requerir otro release.
- **Sección "Smoke Test Followups (v6.0.2)" en CLAUDE.md** documentando los cambios + bug latente eliminado.
- **Caso (d) `no_drift` en `.claude/skills/discovery/SKILL.md`** Paso 3, con enumeración explícita de las 4 resoluciones canónicas.
- **9 tests nuevos**:
  - `tests/test_discovery_content_api.py::TestDriftResolutionParsing` (6 casos): 4 resoluciones + alias legacy `no drift detected` + pending.
  - `tests/test_audit_content_api.py::TestSubmitQualityAudit::test_audit_id_autogenerated_when_missing`
  - `tests/test_audit_content_api.py::TestSubmitQualityAudit::test_audit_id_respected_when_provided`
  - `tests/test_server.py::TestServerSetup::test_engine_version_read_from_yaml_not_hardcoded`

### Changed

- **`run_quality_audit` deprecation shim ahora `raise RuntimeError`** (issue #60). Cuando se invoca sin `report`, lanza excepción → MCP envelope con `isError=true`. Antes devolvía `dict {error: ..., migration: ...}` con `isError=false`, lo cual era un silent success para clientes que solo inspeccionaban el envelope. El mensaje de la excepción incluye replacement, scope requested, y project_path requested para que el cliente migre fácilmente.
- **`validate_discovery_completeness` parser acepta 4 resoluciones canónicas** en lugar de 3 (issue #62). Añadido `no_drift` (forma canónica). Alias legacy `no drift detected` (con espacios) se sigue aceptando y se normaliza a `no_drift` en la respuesta.
- **`server/server.py` lee la versión de `ENGINE_VERSION.yaml`** al cargar el módulo via nuevo helper `_load_engine_version()`. Antes era `"v5.29.0"` hardcoded en `FastMCP(instructions=...)`, lo cual drifteaba en cada release y los clientes MCP veían una versión incorrecta. Mismo patrón que `dashboard_api._health_version`. Module docstring banner también desacoplado de versión concreta.
- **`fastmcp >=3.0.0 → >=3.3.1,<4.0.0`** en `pyproject.toml`. Bump a latest stable (2026-05-15, security hardening). Pin upper-bounded.
- **CLAUDE.md tool count corregido** de `167`/`159` (stale) → `176` (real, medido via `mcp.list_tools()`).
- **`tests/test_audit_content_api.py` helper `_build_minimal_report`** reescrito sin dependencia de `QualityReport.empty()` (que nunca existió). Esto unskippea 3 tests previos.
- **`tests/test_audit_content_api.py::test_no_report_returns_deprecation`** renombrado a `test_no_report_raises_for_iserror_envelope` y reescrito para validar el nuevo comportamiento.

### Fixed

- **Bug latente eliminado**: `submit_quality_audit.fn(...)` en `run_quality_audit` siempre lanzaba `AttributeError` desde el closure local. No estallaba en producción porque el único test que lo cubría estaba `pytest.skip`-eado por la dependencia de `QualityReport.empty()`. Refactor a llamada directa `submit_quality_audit(project=project, report=report)`.

### Decisions

- **Patrón consistente para versión runtime**: ningún módulo del server debe hardcodear el string de versión. La única source of truth es `ENGINE_VERSION.yaml`, leída al cargar el módulo. Patrón canónico: `dashboard_api._health_version` y nuevo `server._load_engine_version()`.
- **`audit_id` autogenerado server-side por defecto** (opción 3 del issue #61, recomendación del propio issue): cliente sin requisito de idempotencia obtiene comportamiento "just works"; cliente con requisito puede opt-in pasando su propio `audit_id`. Ningún cambio breaking para callers existentes.
- **`run_quality_audit` deprecation no se elimina aún**: queda como `raise` shim para que clientes que lo invoquen en producción reciban señal correcta de migración via `isError=true`. Eliminación formal planeada para v6.1 junto con la limpieza de las defensas v5.29 de FreeForm que ya están en deuda.
- **PR aislada para el bump de fastmcp** (chore #63) separada del PR de fixes (fix #64). Si el bump introdujera regresión, se revierte solo el bump sin tocar los fixes de los 3 issues.

### Compatibility

- 100% backwards-compatible. Clientes calling `submit_quality_audit` sin `audit_id` ahora succeed (antes erraban con `Invalid report payload: 'audit_id'`). Clientes solo inspeccionando MCP `isError` en `run_quality_audit` deprecation ahora detectan correctamente la deprecación. No hay schema changes — `QualityReport.from_dict` sigue aceptando el mismo shape.
- `fastmcp 3.3.1` no requiere ajustes de código consumido por nuestras tools. Las 176 tools registradas siguen funcionando idénticas. Pin upper-bounded `<4.0.0` previene saltos major silenciosos.
- README + CLAUDE.md no afectan runtime — son documentación.

### Tests

- **Suite final: 1243 passed / 71 skipped / 0 failed** en 28.5s (vs baseline post-bump 1232/73/0).
- +11 passed: 6 nuevos TestDriftResolutionParsing + 2 nuevos audit_id + 1 nuevo engine_version + 2 unskippeados (al reparar fixture).
- -2 skipped: los `pytest.skip` antes ocultos ahora corren.
- Smoke import: `from server.server import mcp, _ENGINE_VERSION` carga OK, 176 tools, `instructions` contiene `v6.0.2` leído del YAML.
- Pre-existing failures on `main` documentados en releases previas permanecen y son no relacionados.

## [6.0.1] - 2026-05-25 — "MCP Path Contract"

**Hotfix arquitectural.** v6.0.0 introdujo `/discovery` y el registro multi-doc canónico, pero la prueba con MCP remoto (`SPECBOX_ENGINE_MCP_URL=...`) reveló un bug arquitectural latente: **17 tools cat A en `server/tools/`** resolvían `Path(project_path).resolve()` contra el filesystem del proceso MCP server, no del cliente. En MCP remoto las tools leían/escribían el VPS en vez del repo del usuario, devolviendo datos falsos sin error visible.

v6.0.1 migra las 17 tools a un patrón **content-passing universal**: el cliente lee los archivos localmente, pasa el contenido como string, y escribe cualquier artefacto que la tool devuelva. Las tools quedan filesystem-agnósticas — funcionan idéntico en stdio (local), HTTP/SSE remoto (VPS, claude.ai web) y futuros entornos multi-tenant.

### Added

- **Content-passing API en 17 tools cat A** (`server/tools/`):
  - `discovery.py`: `start_discovery(feature_name, app_market_content, existing_artifact_content, mode)`, `validate_discovery_completeness(feature_name, icp_jtbd_content)`, `detect_v60_migration_case(app_prd_content, app_spec_content, app_market_content, settings_local_json_content, active_uc_present, pending_critical_feedback, has_discovery_dir, has_app_dir)`.
  - `app_docs.py`: `read_app_docs_tool(app_prd_content, app_spec_content)`, `get_inheritable_values_tool(app_prd_content, app_spec_content)`.
  - `onboarding.py`: `detect_project_stack(project_name, marker_files_present, dep_files, feature_dirs_present)`, `get_onboarding_status(project_name, artifact_presence)`, `get_visual_gap_report(settings_local_json_content, artifact_presence, has_design_htmls, has_veg_base_files)`.
  - `acceptance.py`: `run_acceptance_check(prd_content, item_id, branch, code_index)`, `get_acceptance_report(uc_id, report_json_content, report_md_content)`, `get_e2e_gap_report(prd_content, project_name, stack, evidence_index, feature_files, acceptance_check_ucs, code_index)`.
  - `audit.py`: `check_audit_tools_status(stack)`, **nueva** `submit_quality_audit(project, report)`; `run_quality_audit` queda como shim deprecado.
  - `hints.py`: `get_skill_hint(skill_name, current_counter, completed_uc_count)`, `record_skill_hint(skill_name, counters)` (devuelve `updated_counters` para que el cliente escriba).
  - `skill_registry.py`: `list_skills_v2(project_local_manifests)`, `discover_skills(stack, keywords, project_local_manifests)`, `validate_skill_manifest(manifest_yaml_content)`.
  - `telemetry.py`: `get_context_budget(file_inventory, context_window_tokens)` — calcula tokens sobre byte counts proveídos por el cliente; no invoca scripts shell.
  - `benchmark.py`: `generate_benchmark_snapshot()` devuelve `markdown_content` + `suggested_relpath`; el cliente escribe el archivo.
  - `evidence_regen.py`: `regenerate_evidence(prd_content, uc_evidence_inputs, ucs, branch)` devuelve un plan + `report_content` para `doc/migrations/regenerate-evidence-<ts>.md`.

- **`.claude/hooks/lib/mcp-client-io.mjs`** (UC-621): helper Node.js cliente con `resolveProjectRoot()`, `readContentBundle(paths)`, `writeContentBundle(bundle)`. Implementa path-traversal guard + rechazo de paths absolutos. Tests: 15 casos en `mcp-client-io.test.mjs` corriendo con `node:test`.

- **`.quality/scripts/audit/README.md`** (UC-618): documenta el plan de mover los 8 analizadores SQuaRE al cliente (porting completo programado para v6.0.2).

- **6 archivos de tests nuevos** (~120 casos): `test_discovery_content_api.py`, `test_app_docs_content_api.py`, `test_onboarding_content_api.py`, `test_acceptance_content_api.py`, `test_misc_cat_a_content_api.py`, `test_audit_content_api.py`.

### Changed

- **7 skills actualizadas** (UC-622) para reflejar el nuevo contrato: `/discovery`, `/prd`, `/plan`, `/visual-setup`, `/app-sync`, `/audit`, `/acceptance-check`. El patrón es leer ficheros locales con `Read`, pasar el contenido al MCP, escribir las respuestas con `Write`.

- **`tests/test_acceptance_check.py`** re-targeted a `run_acceptance_check_impl` / `get_acceptance_report_impl` (los helpers Path-based in-process siguen vivos para callers internos como `evidence_regen.py`).

- **Defensas v5.29 de FreeForm**: el hook `freeform-path-guard.mjs` y `FreeformPathError` siguen vivos. Eliminación formal planeada para v6.1.

### Fixed (32 fallos pre-existentes en main, UC-624)

- `tests/test_spec_mutations.py` y `tests/test_milestone_management.py`: `InMemoryBackend` mock recibió `archive_item` stub que faltaba tras la adición del método abstracto al `SpecBackend` ABC en v5.34. 26 errors → 26 PASS.
- `tests/test_server.py`: 4 aserciones stale eliminadas (esperaban 21 tools / nombre `dev-engine-trello`); reemplazadas por checks dinámicos (≥100 tools, foundational set presente, nombre `specbox-engine`).
- `tests/test_server_main.py`: aserción `test_main_invalid_transport_defaults` ajustada (el default real es `stdio`, no `streamable-http`).
- `tests/test_quickstart.py::test_skill_frontmatter_has_required_fields`: `triggers:` añadido al frontmatter de `quickstart/SKILL.md`.

### Breaking changes (intencional, sin compatibilidad pre-v6.0.1)

Las 17 tools cat A cambiaron firma sin deprecation warnings. v6.0 llevaba <24h en main; la superficie de uso externo es mínima. Los únicos consumidores reales del engine — los skills — se migran en este mismo release.

### Compatibility

100% backwards-compatible para callers **in-process** (otros módulos Python del propio MCP):
- Los helpers Path-based `read_app_docs(project_path)` / `get_inheritable_values(project_path)` siguen vivos en `server/tools/app_docs.py`.
- `run_acceptance_check_impl` / `get_acceptance_report_impl` siguen siendo la API in-process en `server/tools/acceptance.py`.
- Los Path-based `_detect_v60_case(project_path)` / `_app_market_is_pristine_or_missing(project_path)` siguen disponibles en `server/tools/discovery.py`.

### Test results

`pytest tests/ -q` → **1232 passed, 73 skipped, 0 failed, 0 errors**. Pre-v6.0.1: 1103 passed, 6 failed, 26 errors.

### Decisión arquitectural

`doc/decisions/mcp_path_contract.md` documenta las alternativas consideradas y por qué se eligió content-passing universal sobre absolute-path-only o convivencia híbrida.

### Plan técnico

`doc/plans/v6.0.1_mcp_path_contract_plan.md` — fases, dependencias entre UCs, métricas de éxito, rollback plan.

---

## [6.0.0] - 2026-05-25 — "Discovery Foundations"

**Release stable, no experimental.** Introduce el módulo permanente de **Product Discovery** integrado en el pipeline canónico + la **fundación arquitectural multi-doc** que sostiene la extensión a N documentos canónicos en futuras versiones (v6.x+).

### Added

**Product Discovery (US-D01 + US-D02 parcial + US-D03 parcial)**

- **`/discovery <feature_name>`** — slash command nuevo con flujo conversacional de 3 fases (ICP identification, JTBD extraction, validation gate). Produce `doc/discovery/<feature>/icp_jtbd.md` como espinazo trazable que viaja con la feature hasta los AC del PRD, las UC del plan y los tests E2E.
- **Modo bootstrap** (UC-D002): cuando `app_market.md` está vacío/ausente, el flujo primero rellena el doc nivel producto (ICPs canónicos, no-ICPs, JTBDs globales racionales y emocionales, NSM, posicionamiento, anti-features) y después desciende al nivel feature.
- **Pedagogical layer**: micro-justificaciones por concepto, ejemplos del ecosistema (PaddockManager / McProfit / Futbase / SpecBox), anti-patterns explícitos. Progressive onboarding: expanded primeras 5 features, conciso después.
- **Drift detection** (UC-D004 parcial): durante Phase 3 del flujo `/discovery`, compara los ICPs/JTBDs declarados contra `app_market.md` y obliga resolución 3 vías por elemento nuevo: `feature_creep_rejected` (cancela feature) / `app_market_updated` (actualiza producto) / `documented_exception` (excepción justificada).

**Multi-doc canonical registry (US-D04 — Foundation arquitectural permanente)**

- **`server/app_docs/registry.py`** — NEW: `CanonicalDoc` dataclass + `CANONICAL_DOCS` list (3 entries: `app_prd` 5.29, `app_spec` 5.29, `app_market` 6.0.0). Source-of-truth única para qué docs canónicos existen, en qué versión se introdujeron, qué zonas requieren, qué eventos los mutan.
- **`templates/canonical_docs.json`** — NEW: descriptor JSON regenerado desde Python (`registry.py`) por `.quality/scripts/regenerate-canonical-docs-json.py`. Consumido por el hook Node.js. CI valida sincronización (test `test_canonical_docs_sync.py`).
- **`templates/app_market.md.template`** — NEW: plantilla nivel producto con 8 zonas (7 manual con `status="template-pristine"`, 1 auto `exportable_copy`). Creada automáticamente por `upgrade_project` en proyectos cuyo `engine_version_at_onboard < 6.0.0`.
- **Marcador `status="template-pristine"`**: zonas vacías de plantilla recién creada no producen warnings de drift hasta que el usuario las rellena (vía `/discovery` o `/app-init`). El parser de zonas (`server/app_docs/zones.py`) extrae el atributo; sync y hook lo respetan.
- **`engine_version_at_onboard`**: nuevo campo en `meta.json` capturado por `onboard_project` y preservado por `upgrade_project`. Proyectos v5.x preexistentes sin el campo → política conservadora `"unknown"` (verifier solo chequea docs con `introduced_in <= 5.29.0`).
- **`/app-init` y `/app-sync`**: respetan `app_market.md` automáticamente vía el registry. Sin modificar ningún skill.

**MCP tools nuevos (3)**

- **`start_discovery(feature_name, project_path, mode="auto")`** — inicializa/resume artefacto Discovery, idempotente, auto-detecta bootstrap vs standard.
- **`validate_discovery_completeness(feature_name, project_path)`** — verifica las 5 secciones del `icp_jtbd.md`, devuelve verdict `READY_FOR_PRD` o `DISCOVERY_INCOMPLETE` con missing específicos.
- **`detect_v60_migration_case(project_path)`** — clasifica el proyecto en uno de 8 casos del PRD §4.8. Análogo a `detect_v529_migration_case`. Priority-ordered: `case_3_active_uc` y `case_4_pending_feedback` chequean primero (deferral si en curso).

**Hooks**

- **`pre-prd-discovery-check.mjs`** — NEW: PreToolUse hook que intercepta `/prd` invocations. 3 modos: `off` (default upgrade), `warn` (default fresh-clone v6.0), `block` (opt-in power users). Bypass automático en spec-driven (`US-XX`, `UC-XXX`, `board:ID`). Telemetría a `.quality/discovery_gate_events.jsonl`.
- **`app-docs-sync-guard.mjs`** — REFACTOR: itera sobre `templates/canonical_docs.json` con fallback graceful a `app_prd`+`app_spec` hardcoded si descriptor falta (proyectos v5.x). Filtra por `engine_version_at_onboard` para no warnear sobre docs no introducidos aún. Respeta `template-pristine`.

**Refactorizaciones internas (no breaking)**

- `server/app_docs/sync.py`: `verify_app_docs_in_sync`, `record_sync_signature`, `EVENT_ZONE_MAP` ahora iteran sobre `CANONICAL_DOCS`. Constantes `PRD_PATH`/`SPEC_PATH` eliminadas. Backwards compat: `SyncResult.prd_signature`/`spec_signature` preserved + nuevo `signatures: dict[doc_id, str]`.
- `server/tools/onboarding.py`: `upgrade_project` extendido con `_collect_canonical_doc_templates` helper. Devuelve `canonical_docs_to_create: list[dict]` y `discovery_alignment` hint sin modificar archivos existentes. `onboard_project` captura `engine_version_at_onboard` en `meta.json`.

### Changed

- **`get_engine_version` → `"6.0.0"`** codename `"Discovery Foundations"`.
- Server description en `pyproject.toml` refleja v6.0.0 con 167 tools (164 v5.34 + 3 nuevos).

### Decisions resolved

11 open decisions del PRD §11 resueltas. Las nuevas (introducidas por US-D04):
- **D-09**: PR atómica para el refactor multi-doc (mergeada como PR #55 + cadena).
- **D-10**: Python source-of-truth + JSON regenerado (CI verifica sync).
- **D-11**: `engine_version_at_onboard` `"unknown"` con política conservadora (no inferir).

Las 8 originales resueltas en commits previos (PRD §11).

### Backwards compatibility

- ✅ Proyectos v5.29-v5.35: `engine_version_at_onboard < 6.0.0` → hook ignora `app_market.md`. Sin cambio de comportamiento perceptible.
- ✅ Proyectos sin `engine_version_at_onboard` en meta: tratados como `"unknown"` → política conservadora.
- ✅ Hook fallback: si `canonical_docs.json` falta, vuelve a hardcoded `app_prd+app_spec`.
- ✅ Plantillas `template-pristine` no producen warnings.
- ✅ Invariante "upgrade_project nunca pisa contenido existente" preservada — solo CREA archivos nuevos.
- ✅ API externa preservada: tools v5.29 funcionan con su signatura previa.

### Deferred to v6.0.1 / v6.1

- AC-D003-02, AC-D003-03, AC-D003-05, AC-D003-07: integración full de `/discovery` con skills globales `/prd`, `/plan`, `/implement`. Contrato documentado en `SKILL.md` de discovery; promoción cuando v6.0 sea stable.
- AC-D004-05: hook `verify_app_market` drift sistemático → v6.0.1.
- AC-D004-06: `/discovery --review` dashboard → v6.1 (D-08).

### Documentation

- **`doc/decisions/multi_doc_registry.md`** — NEW: documento arquitectural completo sobre por qué multi-doc, qué patrón se eligió, qué se descartó (subclasses, plugins), cómo extender en futuras versiones.
- **`doc/prd/discovery_module_v6_prd.md`** — PRD v6.0.0 stable con 4 US, 6 UCs, 47 ACs, 11 decisions resueltas.
- **`doc/plans/discovery_foundations_plan.md`** — plan consolidado para los 6 UCs con sub-fases, mapping AC→Fase, 5 riesgos adicionales identificados.

### Tests

- 111 tests nuevos verdes:
  - 13 multi-doc registry regression
  - 3 canonical_docs Python↔JSON sync
  - 15 product_discovery tools (start, validate, detect_v60_case, 8 cases)
  - 13 pre-prd-discovery-check hook
  - Plantillas, drift detection, byte-by-byte preservation v5.35→v6.0 fixture
- Regresión 0 en suite app_docs existente (73 tests verdes pre y post refactor).

### Beta validation period

Post-release validation (4 semanas) con 5 power users:
- Jesús (ICP-1) — McProfit + Futbase
- Valentín Ayesa (ICP-2) — flow propio
- Nani (ICP-3) — test pedagógico crítico
- Julio Fariñas (ICP-1) — Tempo
- Ramón Iborra (ICP-1/2) — landing/marketing

Safety net: si ≥3/5 dicen "no aporta", marcar Discovery feature como "needs UX redesign". **Multi-doc Foundation queda en pie en cualquier caso** — es base arquitectural permanente.

### PRs (cadena de merge)

- PR #55 — UC-D005 + UC-D006: Foundation multi-doc + app_market.md
- PR #56 — UC-D001 + UC-D002: Product Discovery flow (basada en PR #55)
- PR #57 — UC-D003 + UC-D004 (parcial): Gate hook + drift detection (basada en PR #56)
- PR #58 (esta): v6.0.0 version bump + CHANGELOG + CLAUDE.md (basada en PR #57)

Orden recomendado de merge: #55 → #56 → #57 → #58.

---

## [5.34.1] - 2026-05-23 — "Native Collaboration" (patch)

Patch sobre v5.34.0 que extiende y blinda la misma línea Native: ahora un
proyecto puede **cambiar de backend de tracking de forma guiada entre los 4
backends (FreeForm/Trello/Plane/Native)** sin perder datos ni avance, y el
**Native Backend queda blindado contra mutaciones de identidades revocadas**
con una ventana de exposición ≤ 30s y un audit log forense de operaciones
destructivas. Cierra US-BACKEND-SWITCH (UC-401..406) y US-NATIVE-SECURITY
(UC-501..506). 13 PRs (#34–#46).

### Added

- **`server/migration/` paquete nuevo** — `backend_dispatch` (build_backend
  de los 4) + `writer` (write_target genérico, aditivo, idempotente vía
  external_id) + `state_mapping` (matriz canónico↔nativo bidireccional;
  Plane es el único *lossy*, las degradaciones se reportan como warnings
  estructurados en vez de perderse en silencio) + `native_handling`
  (salida Native descarta claims/identidad con reporte, entrada Native
  siembra `expected_version=1` + identidad) + `transactional_switch`
  (snapshot + rollback sobre los 3 lugares de verdad).
- **Tool MCP `migrate_backend(source_type, source_id, target_type,
  target_id?, dry_run=True)`** — migración N×N entre los 4 backends,
  aditiva e idempotente. Reemplaza el `migrate_project` solo-Trello-Plane.
- **Tool MCP `switch_backend` generalizada a los 4** con actualización
  atómica de `projects.json` + zona `tracking_backend` de `app_spec.md` +
  `specbox.backend_type` en `settings.local.json`, con rollback completo
  si alguno falla.
- **Tool MCP `regenerate_evidence(project, ucs?)`** — opt-in
  post-migración. Reescanea `.quality/evidence/*/acceptance/results.json`
  (indexada por `uc_id` lógico) y reejecuta acceptance por UC, con progreso
  `[X/N] UC-XXX: PASS|FAIL|SKIP (n ACs)` y reporte persistido en
  `doc/migrations/evidence_regeneration_{ts}.md`.
- **Skill `/switch-backend`** (`.claude/skills/switch-backend/`,
  `context: direct`) — orquestador guiado: detecta backend actual → pide
  credenciales del destino de forma segura (Native vía
  `SPECBOX_NATIVE_DSN` env, jamás por chat) → preview obligatorio →
  confirmación literal → migra → switch transaccional → reporte final
  de 4 secciones. Documenta la precondición de MCP local.
- **Mutation gate con cache TTL 30s** en `authenticate_and_authorize_cached`
  (constante de módulo `_CACHE_TTL_SECONDS = 30`, hardcoded). Aplicado a
  los 9 mutadores del NativeBackend (`create_item`, `update_item`,
  `archive_item`, `mark_acceptance_criterion`, `create_acceptance_criteria`,
  `update_acceptance_criterion`, `delete_acceptance_criterion`,
  `add_comment`, `add_attachment`). Cache hit ~1µs, miss ~10-25ms.
  Lecturas bypassan el gate por diseño (forensics + whoami preservados
  para tokens revocados).
- **`audit_log`** (migración `0006`) — registro forense de las 2
  operaciones destructivas (`delete_acceptance_criterion`, `archive_item`).
  Campos: `developer_id`, `project_id`, `operation`, `target_id`,
  `occurred_at`. Sin diff antes/después: la recuperación se hace desde
  backups de Supabase, no desde el audit.
- **Modelo de identidad rediseñado** — `developers` + `github_identities`
  (N:1 al developer, cubre caso freelance con varias cuentas GitHub;
  `github_user_id BIGINT` como PK estable que sobrevive a renames) +
  `mcp_tokens` (revocable vía `revoked_at`, sin TTL, emitido solo por el
  panel). Migraciones `0004_github_identities.sql` + `0005_mcp_tokens.sql`
  (dropea `developers.token_hash` atómicamente en el mismo archivo).
- **Helpers internos** `register_mcp_token` (idempotente vía
  `ON CONFLICT (token_hash)`) y `revoke_mcp_token` en
  `server/coordination/identity.py`. NO se exponen como tools MCP — los
  usa el panel y los fixtures de tests.

### Changed

- **`NativeBackend.__init__(project_id, dev_token)`** — ambos argumentos
  obligatorios. Empty / `None` → `ValueError` desde el constructor.
- **`auth_gateway.get_session_backend`** rama native ahora lee
  `config["dev_token"]` y lo reenvía al constructor.
- **`store_native_credentials` + `set_auth_token` rama native** rechazan
  `dev_token` vacío con `MISSING_DEV_TOKEN`.
- **`resolve_developer`** ahora consulta
  `mcp_tokens t JOIN developers d ON d.developer_id = t.developer_id WHERE
  t.token_hash = $1 AND t.revoked_at IS NULL`. Un revoke desde el panel
  hace fallar `UnauthenticatedError` la siguiente cache miss del MCP.
- **`register_developer`** firma reducida a `(*, developer_id,
  display_name)` — la emisión de tokens es responsabilidad del panel
  (helper `register_mcp_token` separado).
- **Renderer `tracking_backend` de `server/app_docs/sync.py`** y
  `_extract_backend_from_spec` de `server/app_docs/discovery.py`
  extendidos a `native` (paridad de los 4 backends).
- **Suite de conformance Native** (`test_native_backend_conformance.py`):
  fixture refactorizada para crear `developer + mcp_token + project_member`
  antes de instanciar `NativeBackend`, alineada con el nuevo modelo de
  identidad. 24/24 verde.

### Removed

- **`register_native_developer`** — eliminada del MCP (era una tool
  `@mcp.tool` en `server/tools/coordination.py`). El CRUD de developers /
  github_identities / mcp_tokens ahora es responsabilidad exclusiva del
  SpecBox Control Panel. Las 4 tools native restantes (`whoami`,
  `claim_uc`, `release_uc`, `register_native_branch`) permanecen.
- **`developers.token_hash`** + índice `idx_developers_token_hash` —
  eliminados atómicamente en la migración `0005_mcp_tokens.sql`. El
  almacenamiento de tokens se mueve a la nueva tabla `mcp_tokens`.

### Fixed

- **`0002_developers.sql` ya no rompe la cadena tras un drop de
  `token_hash`** — el `CREATE UNIQUE INDEX` se envolvió en un `DO $$` block
  con check de `information_schema.columns`. Antes, re-aplicar la cadena
  completa tras 0005 fallaba con `column does not exist` (porque
  `IF NOT EXISTS` solo guarda el índice, no la referencia a la columna).
- **`register_mcp_token` idempotencia** — el `INSERT` pasa a `ON CONFLICT
  (token_hash) DO UPDATE ... RETURNING token_id`, así re-registrar el
  mismo token clear no rompe la `UNIQUE` y devuelve el `token_id`
  existente.
- **Lint preexistente saneado en `server/tools/spec_driven.py`** y
  `server/tools/migration.py` (3 errores `E741`/`F841` que el hook
  pre-commit habría bloqueado al tocar esos archivos).

### Security

- **Despersonalización del repo público** (`chore(security)`, PR #40) —
  el `project_ref` específico del mantenedor (`nywjsvumsvxlpflpbord`) y el
  nombre concreto del proyecto Supabase (`SpecBox-DataBase`) fueron
  reemplazados por placeholders genéricos en `CHANGELOG.md`, `CLAUDE.md`,
  `ENGINE_VERSION.yaml`, `doc/runbooks/native-supabase-credential.md`,
  `doc/tracking/items.json`, `doc/tracking/progress/UC-401.md`, y
  `tests/test_native_pool_supabase.py`. El runbook ahora es genérico:
  cada operador del MCP provisiona y opera su propia instancia Supabase.
- **Frontier 2 inalterado** — el DSN sigue siendo env-only
  (`SPECBOX_NATIVE_DSN`); ningún cambio de esta release lo expone. El
  `dev_token` en sesión es Frontier 1 (credencial de usuario), no de DB.
- **Aislamiento de los proyectos existentes** — los proyectos en
  FreeForm/Trello/Plane no tocan código Native por construcción (dispatch
  en `auth_gateway.py` solo construye `NativeBackend` cuando
  `backend_type == "native"`).

### Tests

- **6 nuevos archivos de test** (Postgres dev real, gated por `PG_OK`):
  `test_native_security_schema.py`, `test_native_init_signature.py`,
  `test_resolve_developer.py`, `test_auth_cache_ttl.py`,
  `test_native_mutation_authz.py`, `test_audit_log_destructive.py`,
  `test_native_revoke_adversarial.py`, `test_migrate_backend_nxn.py`,
  `test_switch_backend_transactional.py`, `test_state_mapping.py`,
  `test_write_target_dispatch.py`, `test_native_handling.py`,
  `test_evidence_regen.py`.
- **347 tests verde** tras el merge final (suite Native-Security
  completa + migración + estado global del MCP).
- Conformance suite restaurada al 100% (24/24) con el nuevo modelo de
  identidad.

### Pending operational task (no blocking)

Propagar las 3 migraciones nuevas (`0004_github_identities.sql`,
`0005_mcp_tokens.sql`, `0006_audit_log.sql`) + el patch idempotente de
`0002_developers.sql` a `supabase/migrations/` y aplicar contra la instancia
Supabase real vía `mcp__supabase__apply_migration`. El runbook documenta
el patrón.

## [5.34.0] - 2026-05-22 — "Native Collaboration"

Estrena el **Native Backend**: un cuarto backend del `SpecBackend` ABC (junto a
Trello / Plane / FreeForm) respaldado por una instancia gestionada de Supabase
Postgres, pensado para equipos donde varios developers comparten un único board
source-of-truth. Hasta ahora los backends asumían un solo developer (FreeForm
local) o un servicio externo de reporting (Trello / Plane); ninguno resolvía la
concurrencia multi-developer sobre un mismo board. El Native Backend lo hace con
concurrencia optimista, identidad de developer y claims de UC. Es **opt-in por
proyecto** y **aditivo** — no toca el comportamiento de los tres backends
existentes.

### Added

- **Native Backend** (`server/backends/native_backend.py`) — implementa los 26
  métodos del `SpecBackend` ABC sobre un pool asyncpg contra Supabase Postgres.
  Despachado desde `auth_gateway.py` solo cuando `backend_type='native'`.
- **Schema multi-tenant** (`server/db/migrations/0001_native_schema.sql`) —
  tablas US/UC/AC con guard de **concurrencia optimista** (`expected_version`,
  pasado vía `meta` para no romper la firma del ABC).
- **Identidad de developer** (`0002_developers.sql` +
  `server/coordination/identity.py`) — resolución token→developer, Frontier 1
  authz (UNAUTHENTICATED cuando el token es desconocido, FORBIDDEN cuando un
  developer toca un proyecto del que no es miembro). Tools `whoami`,
  `register_native_developer`.
- **Claims de UC + registro de ramas** (`0003_claims.sql` +
  `server/coordination/{claims,branches}.py`) — un developer reserva un UC y
  registra su rama feature. Tools `claim_uc`, `release_uc`,
  `register_native_branch`.
- **`docker-compose.dev.yml`** — Postgres dev local (postgres:16, puerto 55432,
  db `specbox_native`) para verificar migraciones y tests sin tocar producción.

### Changed

- **Native Backend migrado de Postgres-on-VPS a Supabase gestionado**
  (Postgres 17+, región a elección del operador). El cutover de la instancia
  del mantenedor quedó validado en producción; cada operador del MCP es
  responsable de provisionar su propia instancia Supabase.
- **`auth_gateway.py`** — rama `native` añadida en `get_session_backend`; el DSN
  se lee de `SPECBOX_NATIVE_DSN` (nunca se persiste).
- **Dashboard `/health`** — lee la versión real de `ENGINE_VERSION.yaml` en vez
  de un string hardcoded.
- **Dockerfile** — ARG `CACHEBUST` para forzar recopy del engine en rebuilds de
  EasyPanel.

### Decisions

- El Native Backend es **opt-in y aditivo**, no un reemplazo. Es un cuarto
  backend; los proyectos que no configuran `backend_type='native'` se comportan
  exactamente igual que antes. Por eso la release es un **minor** sin breaking
  changes.
- **Frontier 2 — seguridad de credenciales**: el DSN vive solo en
  `SPECBOX_NATIVE_DSN`. Nunca en disco ni en `meta.json`, de modo que una fuga de
  board export o config no expone acceso a la base.
- **Concurrencia optimista** (`expected_version`) elegida sobre locking para
  evitar que un developer con un lock obsoleto bloquee a todo el equipo.

### Compatibility

- 100% backwards-compatible. La firma del `SpecBackend` ABC no cambia
  (`expected_version` fluye por `meta`). `detect_project_backend` mantiene su
  cadena de prioridad de 5 niveles; native solo se selecciona si está
  explícitamente configurado. Sin `SPECBOX_NATIVE_DSN`, el pool native nunca se
  instancia.

### Tests

- Suites native verdes contra la instancia Supabase real: 50 passed, 0 skipped.
  - `tests/test_native_schema.py`, `tests/test_native_backend_conformance.py`
    (conformance parametrizado del ABC), `tests/test_native_dispatch.py`,
    `tests/test_native_pool_supabase.py`, harness `tests/_native_db.py`.
- Fallos preexistentes en `main` (mock de `InMemoryBackend` sin `archive_item`
  en `test_spec_mutations.py`) documentados en releases previas permanecen y son
  ajenos a este trabajo.

## [5.33.0] - 2026-05-13 — "FreeForm Path Safety"

Convierte el BLOCKER de v5.29 (FreeForm + MCP remoto escribiendo el tracking en
el VPS) en un bug mecánicamente imposible. v5.29 ya tenía el server-side guard
(`FREEFORM_PATH_MUST_BE_ABSOLUTE`) y la skill `/app-init` resolvía el absoluto
explícitamente, pero cualquier cliente que llamara a `set_auth_token` u
`onboard_project` por fuera de la skill (claude.ai mobile, integraciones
externas, otros skills) seguía siendo vulnerable: el server tiraba error y el
usuario tenía que copiar/pegar el path absoluto a mano. v5.33 añade dos capas
más para que el path llegue auto-resuelto al MCP, no para que muera ahí.

### Added

- **`.claude/hooks/freeform-path-guard.mjs`** — nuevo hook PreToolUse que
  intercepta `mcp__SpecBox-MCP__set_auth_token` y
  `mcp__SpecBox-MCP__onboard_project`. Cuando `backend_type='freeform'` y el
  path es relativo (o la default `"doc/tracking"` queda implícita), el hook
  reescribe el argumento al absoluto del repo cliente via
  `git rev-parse --show-toplevel` usando el protocolo nativo del harness
  (`hookSpecificOutput.updatedInput`, exit 0). Cubre el caso implícito donde
  `onboard_project` se llama sin `backend_type` AND sin `trello_board_name`
  (engine defaults a freeform). Bloquea con exit 2 solo cuando el CWD no es
  git y la resolución sería ambigua. Cada reescritura queda en
  `.quality/logs/freeform-path-rewrites.jsonl` para audit trail.
- **`detect_local_root_path()`** — nueva tool MCP read-only en
  `server/tools/onboarding.py`. Declara el contrato:
  `requires_absolute_path`, `default_relative_path`,
  `client_resolution_recipe` (la receta exacta de shell), `hook_helper`
  (path al helper JS). Sirve a `/app-init`, claude.ai mobile e integraciones
  externas como documentación ejecutable del protocolo de path resolution.
- **`/app-init` Paso 2.3 reforzado** — 3-step handshake: (1) llamar
  primero a `detect_local_root_path()` para declarar el contrato, (2)
  resolver `ABS_TRACKING` desde `PROJECT_ROOT` computado en Paso 1, (3)
  pasar el absoluto explícito a `set_auth_token`. Nota nueva sobre el hook
  como defensa en profundidad — la skill sigue pasando el absoluto, el
  hook es red de seguridad para clientes que no usan la skill.

### Changed

- **`.claude/settings.json`** — nuevo matcher en PreToolUse
  `mcp__SpecBox-MCP__(set_auth_token|onboard_project)` que invoca
  `freeform-path-guard.mjs` con timeout 3s.
- **`CLAUDE.md`** — header bumpeado a v5.33.0, sección "Hooks" añade fila
  para `freeform-path-guard`, sección "BLOCKER fix: FreeForm + remote MCP"
  añade párrafo "Defense in depth" documentando las 3 capas aditivas.
  Tools count actualizado en 4 lugares (163→164 total, 158→159 server.py,
  10→11 onboarding.py).

### Decisions

- **Auto-rewrite silencioso > block-with-message.** El protocolo PreToolUse
  del harness soporta `hookSpecificOutput.updatedInput` (exit 0) para
  mutar argumentos antes de la llamada, así que el bug se vuelve
  mecánicamente imposible en lugar de generar un error visible que el
  usuario tiene que arreglar manualmente. El server-side guard
  `FREEFORM_PATH_MUST_BE_ABSOLUTE` de v5.29 sigue activo como última red.
- **3 capas aditivas e independientes.** Capa 1 (`/app-init` explícita) +
  Capa 2 (hook universal) + Capa 3 (server-side reject). Cada capa
  refuerza a las otras sin acoplarse. Quitar cualquiera no desbloquea el
  bug mientras las otras estén en pie.
- **Hook cubre las 2 tools + caso implícito.** Tanto `set_auth_token`
  (arg `root_path`) como `onboard_project` (arg `freeform_root_absolute`),
  y también `onboard_project` sin `backend_type` AND sin
  `trello_board_name` donde el engine cae a freeform por default. 8
  escenarios probados.

### Compatibility

- 100% backwards-compatible. Clientes pre-v5.33 sin el hook instalado
  siguen hitting el server-side guard de v5.29 con el mismo error
  message. Clientes nuevos con el hook obtienen auto-rewrite silencioso.
  La skill `/app-init` de v5.29-v5.32 sigue funcionando — el cambio en
  SKILL.md solo añade el handshake nuevo, el patrón legacy
  `ABS_TRACKING=$(pwd)/doc/tracking` sigue produciendo el mismo absoluto.

### Out of scope

- Extender el hook a claude.ai mobile (transport distinto, hoy sin
  soporte de PreToolUse hooks). Mobile sigue dependiendo del server-side
  guard hasta que Anthropic añada soporte equivalente.
  `detect_local_root_path()` compensa parcialmente surfaceando el
  contrato via MCP discovery.

### Tests

- 8 smoke tests del hook ejecutados manualmente vía stdin simulado:
  relativo → reescribe ✅, absoluto → no-op ✅, tool no watched →
  no-op ✅, trello backend → no-op ✅, `onboard_project` implicit
  freeform → reescribe + stampea `backend_type` ✅, root vacío → reescribe
  al canónico ✅, no-git CWD → bloquea exit 2 ✅, log JSONL escrito ✅.
- Sintaxis validada: `node --check freeform-path-guard.mjs` ✅,
  `ast.parse(onboarding.py)` ✅, `json.load(settings.json)` ✅.
- Pre-existing failures en `main` (test_acceptance_check, test_spec_mutations,
  test_milestone_management, test_pdf_generator) documentados desde v5.29
  permanecen y son ortogonales a esta release.

## [5.32.1] - 2026-05-02 — "Release Skill — README + CHANGELOG enforcement"

Convierte la regla "README + CHANGELOG en cada bump" en un guardrail mecánico
verificable. La regla vivía en memoria persistida desde v5.31.1 y dependía de
que la sesión la cargara — frágil. v5.32.1 la mueve al SKILL de `/release`
como pasos obligatorios y añade un validador que aborta la release si
cualquiera de los 5 archivos de versión queda desincronizado. Misma filosofía
que aplicamos en v5.32 con los Task isolation guards: no confiar en
convenciones, hacerlas verificables.

### Added

- **`/release` SKILL.md Paso 4.5 'Actualizar README.md'** — paso obligatorio
  con sub-steps 4.5.1-4.5.5 que detallan las 4 ubicaciones a bumpear
  (subtítulo ES, bloque "Lo nuevo en vX", subtítulo EN, bloque "What's new
  in vX") y la verificación con `grep`. Documenta la regla del patch sobre
  minor existente: en patch releases NO se añade nuevo bloque "Lo nuevo en
  vX.Y.Z" — se actualiza el bloque vX.Y existente con una línea adicional.
- **`/release` SKILL.md Paso 5.5 'Actualizar CHANGELOG.md'** — paso
  obligatorio que detalla el formato de la entrada nueva (Added / Changed /
  Decisions / Compatibility / Tests) y la verificación con `head -10 | grep`.
- **`/release` SKILL.md Paso 7 'Pre-commit Consistency Check'** —
  bloqueante. Ejecuta el nuevo validador antes del `git commit` del Paso 6.
  Si exit 1, aborta la release.
- **`.quality/scripts/version-consistency-check.mjs`** — validador zero-deps
  que lee `ENGINE_VERSION.yaml` como canónico y verifica la versión en
  `pyproject.toml`, `CLAUDE.md` (header + footer Engine Version),
  `CHANGELOG.md` (entrada superior), `README.md` (subtítulo ES + EN). Per-
  file diagnosis a stderr (OK / MISMATCH / MISSING). Exit 0 = aligned, 1 =
  out of sync.
- **`tests/scripts/version-consistency-check.test.mjs`** — 8 smoke tests
  con mini-repos sintéticos en `/tmp` cubriendo happy path, README out of
  sync, CHANGELOG missing new entry, CLAUDE.md header forgotten, pyproject
  misaligned, ENGINE_VERSION.yaml unreadable, README file absent, y varios
  archivos out of sync simultáneamente.

### Changed

- **`/release` SKILL.md Paso 6.2** — `git add` ahora lista explícitamente
  `README.md` y `CHANGELOG.md` además de los archivos previos.
- README.md y CHANGELOG.md de este repo ahora bumpean con esta release
  siguiendo el nuevo protocolo (patch sobre minor: actualizar bloque
  existente con línea adicional, no nuevo bloque).

### Decisions

- **Mecanizar > Recordar.** La regla "README en cada bump" vivía sólo en
  memoria persistida desde v5.31.1. Funcional cuando la sesión la cargaba,
  frágil cuando no. v5.32.1 la convierte en código verificable.
- **Validador aborta, no avisa.** Exit 1 detiene la release. Si genera falso
  positivo, reportar como bug en lugar de bypasear.
- **Patch sobre minor preserva el bloque "Lo nuevo en vX.Y"** — añade una
  línea, no un nuevo bloque. Mantiene el README legible cuando hay varios
  patches consecutivos.

### Compatibility

- 100% backwards-compatible. Releases pre-v5.32.1 no se ven afectadas — el
  validador sólo se invoca desde el nuevo Paso 7. Proyectos que usen una
  copia anterior del SKILL `/release` siguen funcionando sin el guardrail
  (degradación graceful).

### Tests

- 8 nuevos tests verdes para el validador (`version-consistency-check.test.mjs`).
- Smoke manual contra el repo actual (todo en v5.32.0 al momento del
  desarrollo) verificó que el validador detecta correctamente el estado
  alineado antes del bump.

## [5.32.0] - 2026-05-02 — "Implement Task Isolation"

Cierra el out-of-scope explícito de v5.30.0 (PR #20): el SKILL.md de
`/implement` ya **documentaba** la delegación a Tasks aisladas, pero el
contrato no estaba mecánicamente forzado. v5.32 añade los 5 guardrails
que faltaban — sin rediseñar la arquitectura — y los cablea de forma
observable. En modo warn por defecto durante la migración. Plan técnico
completo en [doc/plans/v5.32.0_implement_task_isolation_plan.md](doc/plans/v5.32.0_implement_task_isolation_plan.md).

### Added

- **`execution_context.json`** persistido en `.quality/evidence/{feature}/`
  con `branch`, `feature_slug`, `stack`, `project_root_absolute`, `plan_hash`
  y demás. Cada Task delegado lee este archivo en lugar de recibir esos
  valores verbatim en el prompt — fixea la causa raíz del context exhaustion
  en UCs grandes. Helpers en `server/implement_context/execution_context.py`
  (Pydantic, atomic write, idempotente) y `.claude/hooks/lib/execution-context.mjs`
  (read-only para hooks).
- **`context-budget-guard.mjs`** PreToolUse(Task). Estima tokens via chars/4
  (zero-deps) y warn|block según
  `specbox.implement.task_isolation.task_budget_mode` (default `warn`,
  budget 16000). Bumpea counters en `.quality/task_isolation.json`.
- **`file-ownership-guard.mjs`** PreToolUse(Write/Edit). Lee
  `.quality/active_agent.json` (transient) para identificar el agente activo
  y valida la ruta contra el ownership map en
  `.claude/skills/implement/file-ownership.md`. Modes warn|strict|off. Path
  traversal (`..`, `/abs`) siempre BLOCKED. Sugiere el owner correcto al
  bloquear. Parser y glob → regex en `lib/ownership-map.mjs`.
- **`phase_outputs.jsonl`** append-only por feature con un delta estructurado
  por Task: `files_created/modified/deleted`, `summary`, `duration_s`,
  `tokens_used_*`, `healing_attempts`, `status`. Schema v1 definido en
  `doc/specs/phase-outputs-spec.md`. Validador zero-deps en
  `.quality/scripts/validate-phase-outputs.mjs`. Aggregator
  `aggregate_for_spec_sync` reemplaza el cálculo de deltas vía git diff que
  vivía en el contexto del orquestador.
- **`/implement` SKILL.md** Paso 0.4b (escribir execution_context.json),
  Paso 5.0 (bloque reusable antes/después de cada `Task(AG-XX)`: write
  active_agent → spawn → cleanup → bump counters), Paso 5.1.1b y 8.5.1a
  (consumen `aggregate_for_spec_sync` en vez de la lista en memoria del
  orquestador). Banner "Working set (v5.32.0)" al inicio del SKILL.
- **Heartbeat enriquecido** con `task_isolation: {enabled, tasks_run_total,
  tasks_failed_budget, tasks_failed_ownership, last_feature_slug,
  last_event_at}` añadido **después** del bloque v5.31 Stitch Autopilot
  (que sigue intacto, igual que el bloque v5.30 Session Continuity).

### Changed

- `pyproject.toml`, `ENGINE_VERSION.yaml`, `CLAUDE.md` bumpean a 5.32.0.
- `templates/settings.json.template` añade el bloque
  `specbox.implement.task_isolation` con defaults preservando comportamiento
  pre-v5.32 (modes warn).
- `.claude/settings.json` registra los dos nuevos hooks.

### Decisions

- **Modo `warn` por defecto** en ambos guards. Promoción a `strict` queda
  como settings flip tras 2 semanas de telemetría — no es cambio de código.
- **NO se rediseña** el SKILL.md de `/implement`. La delegación ya estaba
  documentada (líneas 469-536, 496-506). v5.32 implementa los 5 guardrails
  para que el contrato sea verificable y observable.
- **Healing sigue dentro del mismo Task** que falló. Mover healing a Task
  propio queda como v5.32.1 — release minimalista primero.

### Compatibility

- **100% backwards-compatible.** Proyectos sin `execution_context.json` ni
  `phase_outputs.jsonl` ven los guards como no-ops; el heartbeat reporta
  `task_isolation: null`; Spec-Code Sync cae al fallback de `git diff`.
- Los hooks v1 (`quality-first-guard`, `healing-budget-guard`,
  `pipeline-phase-guard`, `stripe-safety-guard`) siguen ejecutándose en
  Write/Edit antes de `file-ownership-guard`.

### Tests

- 69 tests nuevos, todos verdes:
  - `test_implement_context.py` (18) — schema, paths, write/read,
    idempotency, plan hash, atomic writes
  - `test_phase_outputs.py` (17) — schema, append/read, aggregation,
    dedup, status logic
  - `tests/hooks/context-budget-guard.test.mjs` (11) — token estimator
    + hook end-to-end
  - `tests/hooks/file-ownership-guard.test.mjs` (23) — parser, globs,
    suspicious paths, hook modes
- Pre-existing failures on `main` (`test_acceptance_check::test_registers_two_tools`
  y los TypeErrors en `test_spec_mutations` / `test_milestone_management`
  documentados en v5.29 changelog) NO causados por este PR y persisten.

## [5.31.1] - 2026-05-02 — "Stitch Autopilot — /plan migration"

Patch release que cierra el out-of-scope explícito de v5.31.0: migra
`/plan` Paso 6 al pipeline v2. A partir de esta release, todas las
generaciones de Stitch invocadas por `/plan` pasan por el validator de
prompts y la fallback chain — el agente ya no llama `mcp__stitch__generate_screen_from_text`
directamente. Se añaden Pasos 5.5 (pre-check DESIGN.md + cuota), 6.3.1
(validar prompt antes de generar), 6.3.3 (refinamiento incremental con
`baseline_screen_id`) y 6.7 (batched build_site cuando hay >5 pantallas).

### Changed

- **`/plan` Paso 6.3** — `mcp__stitch__generate_screen_from_text` →
  `stitch_generate_screen_v2`. La instrucción "no reintentar manualmente
  en timeout" del SKILL.md ahora explica que la fallback chain
  (edit_baseline → variants_refine → regenerate) lo hace
  automáticamente, y que el agente debe presentar `attempts[]` al
  usuario si el outcome es `failed`.
- **`/plan` Paso 6.3.1** (nuevo) — toda generación es precedida por
  `validate_stitch_prompt(mode="warn", project_root=...)`. Tabla de
  acción para `valid+warnings`, `requires_split`, modo strict.
- **`/plan` Paso 6.3.3** (nuevo) — documenta uso de `baseline_screen_id`
  para forzar `edit_baseline` sobre `regenerate` en refinamientos
  incrementales (preserva trabajo + ahorra cuota PRO).

### Added

- **`/plan` Paso 5.5** entre Paso 5 y Paso 6:
  - 5.5.1 verifica `doc/design/DESIGN.md`. Si no existe pero hay Brand
    Kit, lo genera automáticamente. Si no hay ninguno, avisa y pide
    confirmación.
  - 5.5.2 registra DESIGN.md frente al Stitch project (mode
    `inline-prefix`) para que las generaciones lo prependan
    automáticamente.
  - 5.5.3 pre-warning de cuota antes del loop de generación. Tabla de
    acción tiered: <80% silencioso, 80-100% pregunta, ≥100% bloquea
    hasta safety net opt-in o reset.
- **`/plan` Paso 6.7** (nuevo) — multi-pantalla con
  `stitch_build_site_batched_v2` cuando hay >5 pantallas relacionadas.
  Documenta cuándo conviene (flujo cohesivo) vs cuándo mantener serial
  (pantallas independientes), y cómo asignar `group` para particionado
  fino.

### Compatibility

- 100% backwards-compatible. Las 13 tools v1 siguen registradas; los
  proyectos que tengan forks personales del SKILL.md verán que el
  call site cambió y deberán mergear, pero ningún proyecto rompe
  funcionalmente.
- Sin cambios de settings necesarios. Defaults preservan calidad-first:
  `GEMINI_3_PRO`, `flash_safety_net=false`, validator en `warn`.

### Decisions

- **Modelo default sigue siendo `GEMINI_3_PRO`**. La migración no
  cambia las decisiones de calidad de v5.31.0 — solo activa
  programáticamente lo que ya estaba construido y disponible.
- **Validator en `warn` mode** durante la migración. Promoción a
  `strict` queda como decisión empírica futura tras 2 semanas de
  telemetría.

## [5.31.0] - 2026-05-02 — "Stitch Autopilot"

Closes the gap between SpecBox and Google's official Stitch best practices,
removing the most common source of autopilot blockers in `/visual-setup` and
`/plan` Paso 2.5b. Modelo default sigue siendo `GEMINI_3_PRO` — la prioridad
declarada del usuario es calidad de diseño, no reducir tiempo. Flash queda
únicamente como red de seguridad opt-in
(`specbox.stitch.fallback.flash_safety_net=false` por defecto). Plan técnico
completo en [doc/plans/v5.31.0_stitch_autopilot_plan.md](doc/plans/v5.31.0_stitch_autopilot_plan.md).

### Added

- **DESIGN.md canonical format** ([google-labs-code/design.md](https://github.com/google-labs-code/design.md))
  with Pydantic schema (rejects named colors at parse time), generator with
  6 VEG archetype defaults (corporate / startup / creative / consumer /
  gen_z / gov), serializer in fixed section order per spec, signature-based
  drift detection. New module `server/design_md/`.
- **Two new MCP tools**: `generate_design_md_tool` (synthesises
  `doc/design/DESIGN.md` from Brand Kit + VEG + canonical app docs,
  idempotent, persists provenance + signature in `meta.json`) and
  `upload_design_md_to_stitch` (registers DESIGN.md against a Stitch
  project; mode `inline-prefix` until Google ships a native attach
  endpoint).
- **`/visual-setup` Paso 3.7 + 3.8** invoke the two new tools right after
  the existing Stitch Design System creation. Existing flow preserved.
- **4-layer prompt template v2** (Context ≤80 words / Components bullets /
  Style hex-only / Platform) at `design/stitch/prompt-template-v2.md` and
  module `server/stitch_prompt/`. New MCP tool `validate_stitch_prompt`
  with `warn` (default) and `strict` modes; detects E1 named colors
  (auto-resolves against DESIGN.md palette), E2 layout+components mixing
  (proposes split, robust to single-line mixed intents), W1-W4 length and
  structure warnings.
- **Fallback chain** at `server/stitch_orchestration/fallback.py` —
  ladder `edit_baseline → variants_refine → regenerate`, optional
  `flash_safety_net` last-resort marking results `degraded=True`. Error
  classification (transient | quota | content | unknown). New MCP tool
  `stitch_generate_screen_v2` over a thin `_StitchOpsAdapter` against the
  real `StitchClient`.
- **Batched build_site** at `server/stitch_orchestration/batching.py` —
  partitions screens into ≤4-screen groups (priority: explicit `group`
  tag → route prefix → order chunks), runs `build_site` per partition,
  applies a final unifying `edit_screens` pass when >1 batch is needed.
  New MCP tool `stitch_build_site_batched_v2`.
- **Quota tracking** at `server/stitch_quota/computation.py` — pure
  aggregator over `stitch_usage.jsonl` by month and model class.
  Pro=Experimental (200/mo), Flash=Standard (350/mo). Counts only
  successful generations; metadata operations are free. New MCP tool
  `get_stitch_quota_status` with optional `write_cache=True` that
  persists a compact summary at `.quality/stitch_quota.json`.
- **Heartbeat enriched** with a `stitch_quota` field appended *after*
  the v5.30.0 Session Continuity block (`handoff_present`,
  `context_pressure` preserved). Best-effort: null when no cache exists.
- **PreToolUse hook `stitch-quota-guard.mjs`** — warns at ≥80% on either
  bucket (exit 0); blocks (exit 2) when PRO is exhausted AND
  `flash_safety_net=false`. Registered in `.claude/settings.json`
  matching `mcp__SpecBox-MCP__stitch_.*`.
- **Settings template** gains `stitch.fallback`, `stitch.quota`,
  `stitch.prompt.validator_mode` blocks. Defaults preserve v5.30
  behaviour: PRO model, no Flash safety net, validator in `warn` mode.

### Changed

- `pyproject.toml` and CLAUDE.md bumped to v5.31.0; tool count 158 → 163.
- New section "Stitch Autopilot (v5.31.0)" in CLAUDE.md right after the
  existing "Stitch MCP Proxy (v5.6.0)" describes the 5 capas, settings
  shape, and compatibility notes. Hooks table gains a row for
  `stitch-quota-guard`.
- `heartbeat-sender.mjs` — appends `stitch_quota` after the v5.30.0
  block (no overwrites, no reordering).

### Decisions

- **Model default stays GEMINI_3_PRO**. Calidad over velocidad.
  `flash_safety_net=false` by default.
- **Slot v5.31.0 reassigned** from "delegación de fases de /implement
  a Tasks aisladas" (originally reserved by PR #20's commit message)
  to Stitch Autopilot, after confirming no PRs or active branches
  existed for that work. The /implement phase delegation moves to a
  future v5.32+ with its own dedicated plan.

### Compatibility

- **100% backwards-compatible.** v1 Stitch tools (the 13 originals) stay
  registered alongside the new v2 tools. `/plan` Paso 2.5b is **NOT**
  modified — it continues to use v1 by default. The migration of
  `/plan` Paso 2.5b to v2 will land in a follow-up patch (`v5.31.x`)
  once telemetry from the warn-only validator confirms a low
  false-positive rate.
- Projects without `doc/design/DESIGN.md` continue to behave like v5.30:
  the heartbeat `stitch_quota` field stays null, the validator passes
  through prompts unchanged in warn mode.

### Tests

- 131 new tests, all green:
  - 38 in `test_design_md.py` (schema, archetypes, generator, writer
    round-trip, signature stability)
  - 15 in `test_stitch_v2_design_md.py` (MCP tool wiring for the
    DESIGN.md tools)
  - 25 in `test_stitch_prompt.py` (builder + validator + tool)
  - 27 in `test_stitch_orchestration.py` (fallback ladder, partitioning,
    end-to-end batched build with FakeOps)
  - 26 in `test_stitch_quota.py` (classification, monthly aggregation,
    payload thresholds, file loader, MCP tool, cache writes)
- Pre-existing failures on `main` (`test_acceptance_check::test_registers_two_tools`
  and the `test_spec_mutations` / `test_milestone_management` TypeErrors
  documented in the v5.29 changelog) are unrelated to this release and
  remain.

## [5.30.0] - 2026-05-02 — "Session Continuity"

Minor release dedicada a **preservar el contexto cuando una sesión de Claude Code se hace larga**. Antes de v5.30, una compactación o `/clear` perdía toda decisión, hot file y "próximo paso" que no estuviera persistido en commits o checkpoints — el usuario tenía que poner al día a la siguiente sesión a mano. v5.30 introduce un protocolo de handoff explícito + carga automática del estado en la nueva sesión + observabilidad de presión de contexto en vivo. Plan técnico completo en [doc/plans/v5.30.0_session_continuity_plan.md](doc/plans/v5.30.0_session_continuity_plan.md).

### Added

- **`/handoff` skill** ([.claude/skills/handoff/SKILL.md](.claude/skills/handoff/SKILL.md)) que persiste estado fino de sesión a `.quality/handoff.md` (Markdown narrativo) y a Engram como observación estructurada bajo topic `session:<project>:<branch>`. Idempotente. Capa human-readable que complementa el checkpoint mecánico de `/implement`. CLAUDE.md instruye a Claude a invocarla **antes** de proponer compactación.
- **`SessionStart` hook** ([.claude/hooks/session-start.mjs](.claude/hooks/session-start.mjs)) que inyecta `.quality/handoff.md` (si existe y es <24h) como `additionalContext` al arrancar la nueva sesión. Cap a 14 000 chars (~3.5k tokens). Marca `[STALE]` cuando supera `ttl_minutes`. Fallback: UC activo + último checkpoint + zonas auto de `app_spec.md`.
- **`pre-read-budget-guard` hook** ([.claude/hooks/pre-read-budget-guard.mjs](.claude/hooks/pre-read-budget-guard.mjs)) — PreToolUse(Read) **no bloqueante** que estima tokens del archivo (chars/4) y avisa si supera `warn_pct` de la ventana de Claude (default 5% de 1M). Empuja a usar Grep/Explore en vez de Read masivo. Configurable vía `.claude/settings.local.json` → `specbox.context_budget`.
- **Builder puro** [.claude/hooks/lib/handoff-builder.mjs](.claude/hooks/lib/handoff-builder.mjs) con API `computeSessionId / buildHandoffData / renderHandoff / writeHandoff`. Auto-redacta `sk_live_*`, `sk_test_*` y tokens >=32 chars. `session_id` determinista (12 chars) por `cwd+date` para correlación cross-tool.
- **Contrato formal** [doc/specs/handoff-spec.md](doc/specs/handoff-spec.md) con frontmatter (9 campos) + 7 secciones obligatorias + tamaño máximo 14000 chars. Validador en [.quality/scripts/validate-handoff.mjs](.quality/scripts/validate-handoff.mjs). Template en [templates/handoff.md.template](templates/handoff.md.template). Fixtures cubren casos válidos + 3 inválidos en [tests/fixtures/handoff/](tests/fixtures/handoff/).
- **Heartbeat enriquecido** ([.claude/hooks/heartbeat-sender.mjs](.claude/hooks/heartbeat-sender.mjs)) reporta `handoff_present`, `handoff_age_minutes` y `context_pressure` ({tokens_est, pct_of_window, level∈{healthy,warn,critical}}). El endpoint `/api/heartbeat` los persiste para Sala de Máquinas.
- **Métrica `handoff_rate`** en [.quality/scripts/analyze-sessions.sh](.quality/scripts/analyze-sessions.sh): % de sesiones que terminaron con `.quality/handoff.md` presente. ≥80% verde, 50-80% amarillo, <50% rojo.
- **CLAUDE.md sección Session Continuity** con el protocolo "antes de proponer compactar → ejecutá /handoff". Tabla de hooks v5.30 incluye `session-start` y `pre-read-budget-guard`. Tabla de skills incluye `/handoff`.
- **19 smoke tests nuevos** (todos verdes, sin framework externo): [tests/hooks/handoff-builder.test.mjs](tests/hooks/handoff-builder.test.mjs) (13) + [tests/hooks/session-start.test.mjs](tests/hooks/session-start.test.mjs) (6).

### Changed

- **`on-session-end.mjs`** ahora escribe a Engram un payload JSON estructurado en lugar del string libre que usaba v5.29.x. Topic key cambia a `session:<project>:<branch>` para permitir filtrado por rama. La forma vieja sigue siendo legible — solo el emisor cambió.
- **`heartbeat-sender.mjs`** payload contiene 3 campos nuevos (handoff_present, handoff_age_minutes, context_pressure). [server/dashboard_api.py](server/dashboard_api.py) `POST /api/heartbeat` los acepta y persiste.

### Compatibility

- 100% backwards-compatible. Proyectos sin `/handoff` siguen funcionando: SessionStart hook solo emite cuando hay state local; budget guard solo avisa; el refactor de Engram preserva la lectura de observaciones legacy.
- Proyectos en v5.29.0 pueden adoptar v5.30 selectivamente vía `/compliance --fix`.

### Out of scope (deferido a v5.31)

- Delegación de fases de `/implement` a Tasks aisladas (idea original O6 del plan). Esta release reduce el **coste** de quedarse sin contexto vía continuity; v5.31 atacará la **probabilidad** vía mejor aislamiento.

## [5.29.0] - 2026-05-02 — "Cognitive Load Reduction"

Minor release diseñada para que un usuario pueda llevar **múltiples proyectos en paralelo** sin que el engine le interrumpa más de la cuenta. Baseline v5.28: ≥17 puntos de fricción por feature; v5.29 con preset `equilibrado`: ≤8. PRD y plan técnico completos en [doc/prds/cognitive_load_reduction_prd.md](doc/prds/cognitive_load_reduction_prd.md) y [doc/plans/v5.29.0_cognitive_load_reduction_plan.md](doc/plans/v5.29.0_cognitive_load_reduction_plan.md).

### Added

**Capa 1 — Documentos canónicos del proyecto** (`doc/app/`):
- `app_prd.md` y `app_spec.md` con zonas tipadas: `manual` (solo usuario), `auto` (solo engine reescribe), `hybrid` (append-only). Marcadores HTML invisibles `<!-- @specbox:zone start kind="..." id="..." -->`.
- Nueva skill `/app-init` (`context: direct`, idempotente) con 3 modos: `init` (5 preguntas mínimas), `refresh` (solo zonas auto), `upgrade-zones` (insertar marcadores en docs creados a mano con backup obligatorio).
- Templates `templates/app_prd.md.template` y `templates/app_spec.md.template` con 6 zonas cada uno.
- Parser `server/app_docs/zones.py`: `parse_document`, `validate_document`, `compute_signature` (SHA-256 sobre tuplas (id, kind, body) ordenadas, preamble-insensitive), `replace_zone_body` (rewrite seguro preservando marcadores).
- Tools MCP `read_app_docs_tool` y `get_inheritable_values_tool` que `/prd`, `/plan`, `/visual-setup` consultan en su Paso 0 para heredar audiencia, stack, modo VEG, backend sin repreguntar.

**Capa 2 — Autopilot policy engine**:
- 4 tiers (`low` / `conservador` / `equilibrado` / `agresivo`) con 19 `decision_keys` catalogados (ver [doc/plans/v5.29.0_*.md](doc/plans/v5.29.0_cognitive_load_reduction_plan.md) sección 3).
- Implementación dual-language: `.claude/hooks/lib/autopilot.mjs` (JS, hooks) + `server/app_docs/autopilot.py` (Python, MCP tools). Test de paridad asegura que ambos catálogos no derivan.
- Reglas inviolables (no auto-confirman a ningún tier ni override): `image_cost_over_budget`, `destructive_action`, `branch_to_main_push` (este último siempre `block`, nunca `ask`).
- Trazabilidad: cada auto-decisión escribe línea en `.quality/autopilot_decisions.jsonl` con timestamp, decision_key, level, valor, razón.
- Config en `.claude/settings.local.json`: `specbox.autopilot.{level, image_budget_eur_per_feature, auto_confirm_overrides, always_ask_overrides, queue_enabled}`.

**Capa 3 — Cola diferida** (off por defecto en v5.29.0, activa en v5.29.1):
- `doc/app/decisions_queue.md` con secciones Pendientes / Resueltas. Cada entrada con `engine_id` único `dq-<utc>-<rand>-<key>`.
- Nueva skill `/queue review` (`context: direct`) para resolver decisiones en batch (confirmar / ajustar / revertir / skip).
- Tools MCP `enqueue_decision_tool`, `list_decisions_queue`, `resolve_queue_entry`.
- Inviolables-for-queue: `destructive_action`, `image_cost_over_budget`, `branch_to_main_push`, `definition_quality_gate`, `feature_problem_definition`, `feedback_field_classification` (nunca aceptan diferimiento).

**Capa 4 — Decisiones canónicas**:
- Almacén local `.quality/canonical_decisions.json`. Tras 3 confirmaciones idénticas consecutivas, una decisión se promueve a canónica y se reutiliza sin preguntar.
- Auto-invalida cuando el usuario elige un valor distinto (reason `user_chose_different_value`) y arranca un counter limpio.
- Tools MCP `get_canonical_decision`, `record_canonical_confirmation`, `list_canonical_decisions`, `revoke_canonical_decision`.
- Engram **no requerido**: el sistema funciona local-first; si Engram está disponible, los callers pueden además persistir cross-session con `topic_key="autopilot/{project}/{decision_key}"`.

**Capa 5 — Sync enforcement** (modo warning-only en v5.29.0; flips a blocking en v5.29.1 vía `specbox.app_docs_sync.block_on_drift=true`):
- Orquestador `server/app_docs/sync.py`: `verify_app_docs`, `apply_app_docs_sync(event, payload)`, `record_signature`. 12 events cableados al map `EVENT_ZONE_MAP`: `complete_uc`/`move_uc`/`add_uc`/`delete_uc`/`mark_ac_batch` → roadmap; `set_auth_token` → tracking_backend; `lockfile_change`/`framework_detected`/`release_version_bump` → stack; `autopilot_config_change` → autopilot; `canonical_decision_created`/`_revoked` → canonical_decisions.
- Decorador `@requires_app_docs_sync(event_type, payload_extractor=, skip_when=)` en `server/app_docs/decorators.py` con built-in extractors para `set_auth_token`, eventos UC, eventos canonical. Strict-mode opt-in (`SPECBOX_APP_DOCS_STRICT_SYNC=true`) promueve fallos a top-level `ok=false`.
- Hook pre-commit `.claude/hooks/app-docs-sync-guard.mjs`. Reimplementa el parser de zonas + signature en JS puro (sin dependencia Python en commit-time) — test de paridad byte-a-byte con la implementación Python. Skip cuando: no `doc/app/`, sin `.quality/app_docs_sync.lock`, o con `.quality/active_uc.json` activo (Caso 7 de la migración). Telemetría a `.quality/app_docs_drift.jsonl`.
- Skill `/app-sync` con 4 subcomandos: `--check` (CI-friendly), `--repair` (auto-reconciliación con confirmación previa), `--review` (caso por caso interactivo), `--rebuild-from-tracking` (emergencia con literal `"RECONSTRUIR"` confirmation y backup obligatorio).
- Drift detector multi-fuente `server/app_docs/drift_detector.py` con 4 signals para drift implícito que el hook por sí solo no captura: **S1** lockfiles presentes pero no declarados en `app_spec.md` zona `stack` (12 lockfiles conocidos), **S2** referencias a paths Markdown en `brand_visual` que no existen, **S3** roadmap dice `done` pero ningún UC para esa US está done en `doc/tracking/items.json` (FreeForm-only en v5.29.0), **S4** entrada activa en `canonical_decisions.json` no documentada en `app_spec.md` zona `canonical_decisions`.
- Tools MCP `verify_app_docs`, `apply_app_docs_sync`, `record_app_docs_signature`, `detect_app_docs_drift`, `app_docs_drift_for_heartbeat` (compact summary para Sala de Máquinas).

**FreeForm First-Class**:
- `onboard_project` defaults a `backend_type="freeform"` cuando no se pide Trello/Plane explícitamente. Genera `settings.local.json` con bloque canónico `specbox.{backend_type, autopilot.level=equilibrado, freeform_root_absolute}`.
- Auto-discovery `server/app_docs/discovery.py` con cadena de prioridad de 5 niveles: (1) `specbox.backend_type` explícito → (2) `doc/tracking/items.json` filesystem signal → (3) legacy `trello.boardId`/`plane.projectId` → (4) `app_spec.md` zona `tracking_backend` → (5) default `freeform`. Tool MCP `detect_project_backend`.
- Migración Trello/Plane → FreeForm: `migrate_to_freeform_tool(project, target_path, dry_run=True)` descarga items + comments + attachment metadata al filesystem local con `config.json` y reporte Markdown bajo `doc/migrations/`. Valida path absoluto (BLOCKER fix). Inverse del `migrate_project` Trello↔Plane existente; código separado intencionalmente.

**Migración v5.28 → v5.29**:
- Tool `detect_v529_migration_case(project_path)` clasifica el proyecto en uno de 10 estados conocidos (empty / freeform-local / freeform-vps / trello / plane / multirepo / feature-in-progress / pending-feedback / manual-app-md / fresh-clone) y retorna un MigrationPlan con steps + severity + backup_required.
- Tool `run_v529_migration(project_path, apply=False, backend_type="freeform")` aplica el subset seguro (solo `settings.local.json`). Casos sensibles (3 VPS, 7 active UC, 9 manual app_md) reportan como `mode: "deferred"` sin tocar nada — esos requieren intervención usuario via `/app-init` o pasos manuales.

### Fixed

**BLOCKER silencioso de FreeForm + remote MCP**:
- Pre-v5.29: `set_auth_token(backend_type="freeform", root_path="doc/tracking")` con MCP en VPS resolvía el path relativo contra el CWD del proceso del VPS, no del cliente. Datos se escribían en el filesystem del VPS sin error visible.
- Fix: `FreeformBackend.__init__` ahora exige path absoluto, lanza `FreeformPathError` si recibe relativo (con `allow_relative=True` como escape hatch para tests). `set_auth_token` detecta MCP remoto via env `SPECBOX_ENGINE_MCP_URL`, rechaza paths relativos en remote, y resuelve transparentemente en local.
- Helper cliente `.claude/hooks/lib/freeform-path.mjs` con `resolveFreeformPath(p)` y `isRemoteMcp()` para que skills/hooks construyan el absoluto desde `git rev-parse --show-toplevel`.

**Consolidación `src/` → `server/`** (deuda fósil eliminada):
- Pre-v5.29 el repo cargaba un directorio `src/` bit-idéntico a `server/` pero gitignored desde v5.21.0. Sin script de sync; los tests importaban `from src.*` y un `git clone` limpio fallaba con `ModuleNotFoundError`. Sin CI = nadie lo notó.
- 29 test files migrados de `from src.X` / `import src.X` / `patch("src.X")` a las rutas canónicas `server.X`. Línea `/src` eliminada de `.gitignore`. Directorio `src/` borrado.
- `server/server.py:STATE_PATH.mkdir` ahora atrapa `OSError` para no abortar imports en filesystems read-only (deuda preexistente que destapó la consolidación). 501 tests collect en clone limpio post-fix.

### Changed

- `onboard_project` añade parámetros `backend_type: str = ""` y `freeform_root_absolute: str = ""`. Default = freeform cuando no se pasa `trello_board_name` (back-compat con scripts v5.28).
- `/prd`, `/plan`, `/visual-setup` añaden bloque "Paso 0.0 — Leer documentos canónicos" que llama `get_inheritable_values_tool` antes de cualquier otra captura. Soft fallback a v5.28 cuando `doc/app/` no existe.
- `/implement` añade "Paso 0.0 — Política de Autopilot" con tabla de 8 decision_keys aplicables (origin_detection, uncommitted_changes_warning, stitch_design_per_screen, image_cost_under_budget, image_cost_over_budget inviolable, stitch_api_key_missing, branch_to_main_push siempre block, destructive_action).
- `/feedback` añade política autopilot mínima — `feedback_field_classification` y `destructive_action` (creación de GitHub issue) siempre `ask`.

### Defaults v5.29.0

- Backend: `freeform` (cuando no hay reporting externo a cliente).
- Autopilot level: `equilibrado`.
- Image budget: 5€/feature.
- Cola diferida: `queue_enabled=false`.
- Sync enforcement: `block_on_drift=false` (warning-only).

### Backwards compatibility

- 100% backwards-compatible: sin `doc/app/`, sin sección `autopilot`, sin `decisions_queue.md`, sin canonicals — el proyecto se comporta idéntico a v5.28.
- Hooks v5.28 instalados siguen funcionando; los nuevos son aditivos.
- Default implícito sin sección `autopilot`: `level=low` (= v5.28 ask-everything).

### Tests

- 222 tests nuevos verde (190 Python + 32 Node test runner). Distribución: BLOCKER fix (16), zonas (29), app_docs tools (10), autopilot Python (38), autopilot JS (32), cola diferida (12), canonicals (15), FreeForm first-class (9), migración v5.29 (18), sync orchestrator (13), decoradores (11), hook (7), drift detector (12).
- Pre-existing failures unaffected (test_pdf_generator reportlab Python 3.14, test_server stale assertions del repo histórico, test_spec_mutations InMemoryBackend missing `archive_item`, test_milestone_management mismo issue).

---

## [5.28.0] - 2026-05-01 — "Maestro Flutter E2E"

Minor release que añade **Maestro (mobile-dev-inc)** como runner E2E recomendado para Flutter Mobile, complementando a Patrol v4 que sigue soportado como ruta legacy.

### Added

**Stack adapter `architecture/flutter/maestro-setup.md`**:
- Instalación, semantics (Flutter 3.19+ `Semantics.identifier` guidance), YAML flow examples con convención de naming `AC-XX_step_N_description` para screenshots, native dialog handling, troubleshooting.
- Matriz "when to use Patrol instead": estado Dart-side (Provider, BLoC, GetIt singleton), mocks desde la app, suite Patrol estable existente sin ROI de migrar.

**Post-processor `.quality/scripts/maestro-evidence-generator.js`**:
- Parsea Maestro JUnit XML + screenshots y genera el mismo HTML Evidence Report y `results.json` que Patrol/Playwright. AG-09b no distingue el origen.
- Contrato `results.json` extendido con `source="maestro-junit-xml"` (registrado en [doc/specs/results-json-spec.md](doc/specs/results-json-spec.md)). `validate-results-json.js` no requirió cambios — el campo `source` acepta strings libres.

**Agent updates**:
- `agents/acceptance-tester.md` — sección Flutter Mobile ahora ofrece Option A (Maestro, recomendado) y Option B (Patrol, legacy). Auto-invocation block 8.5 documenta ambos generators.
- Template CI `templates/github-actions/maestro-e2e.yml` — Android emulator + iOS simulator, incluye Evidence Report generation y validación de contrato.

**CLAUDE.md**: nueva sección "Maestro Flutter E2E (v5.28.0)" explicando rationale, when to choose Patrol, integration points, y limitaciones heredadas (CanvasKit web fragility, no desktop support, iOS solo inglés en diálogos sistema).

### Notes

- Flutter Web sigue en Playwright. Maestro web sobre CanvasKit es frágil (issue mobile-dev-inc/maestro#2591), mismo techo estructural — cambiar herramienta no resuelve el problema raíz.
- Sin breaking changes. Proyectos Patrol existentes siguen funcionando. Migración a Maestro es opt-in por proyecto.

---

## [5.27.1] - 2026-04-29 — Patch (`specbox-stripe-mcp` SDK 7.x compat)

Patch release para arreglar incompatibilidad silenciosa con stripe-python SDK 7.x en Python 3.14.

### Fixed

- **`specbox-stripe-mcp` v0.3.1**: `as_dict()` ahora prueba `to_dict()` (canónico SDK 7+) antes de `to_dict_recursive()` (legacy SDK ≤5). Stripe SDK 7.x renombró el método canónico de serialización a `to_dict()` y eliminó `to_dict_recursive()`. El `as_dict()` previo caía a `dict(StripeObject)` que retorna `{}` en Python 3.14 porque `StripeObject` no es estrictamente mapping-like. Resultado: cada tool recibía `{}` después de cada llamada API exitosa y crasheaba con `KeyError 'id'` en el siguiente `obj['id']`.
- Bug confirmado reproduciendo `setup_products_and_prices` contra una cuenta `sk_test` real el 2026-04-29. Crash en `setup_products_and_prices.py:320` (`product['id']` dentro de `_reconcile_tier`) inmediatamente después de que `Product.create` retornara HTTP 200. Fix validado end-to-end: mismo script ahora succeeds e idempotente en re-run.

### Tests

- 10 tests nuevos en `tests/unit/test_stripe_object_sdk7.py` con un mock `StripeSdk7Object` que explícitamente NO tiene `to_dict_recursive` (replicando el shape real de SDK 7). Pre-fix code reproduce el mismo `KeyError 'id'`; código fixed pasa.
- Combinado con los 15 tests existentes de `test_stripe_object_py314.py` (legacy SDK ≤5 path), el paquete cubre ambas eras del SDK.
- 193 unit tests pasando (era 183), ruff clean. Backward-compat preservado — proyectos pinned a stripe SDKs legacy siguen funcionando vía el fallback `to_dict_recursive()`.

---

## [5.27.0] - 2026-04-28 — "Stripe Standard + Switch Account"

Minor release con dos skills nuevas en el dominio billing: `/stripe-standard` (Stripe sin Connect) y `/stripe-switch-account` (rotación segura de credenciales).

### Added

**Skill `/stripe-standard`** (`context: direct`, scaffolder Stripe sin Connect):
- 4 modalidades canónicas (flags opt-in): single subscription, tiered subscriptions, metered billing, one-shot checkout.
- Genera US-STRIPE-CHECKOUT con hasta 12 UCs en el spec backend del proyecto.
- Backend Edge Functions + SQL migrations con RLS, frontend templates con Payment Element/Sheet + Apple/Google Pay + Express Checkout.
- Reutiliza el hook `stripe-safety-guard` de v5.25.
- Stitch designs (si VEG configurado), events catalog, MCP wiring oficial Stripe.
- Scope v1: Supabase únicamente; las 4 modalidades son flags así que el usuario opta in.

**Skill `/stripe-switch-account`** (`context: direct`):
- Rotación segura de credenciales Stripe. Wrapper UX sobre `switch_stripe_account` MCP tool.
- Muestra alias store actual, pide from/to, ejecuta dry-run, formatea plan en Markdown, pide confirmación literal, ejecuta, surface runbook de rollback si falla.
- Soporta `account_mode='standard'` (SaaS, e-commerce) y `'connect'` (marketplace).

**`specbox-stripe-mcp` v0.3.0**:
- Decoupled Connect-specific functionality — `setup_*` tools detectan account mode y se adaptan.
- Alias store en `state.json` para gestionar múltiples cuentas Stripe del mismo proyecto.
- Tool `switch_stripe_account` con dry-run + execute modes.

### Notes

- v0.3.0 backwards-compatible con proyectos onboardeados con v0.2.x — alias store se inicializa lazy.

---

## [5.26.0] - 2026-04-22 — "Supabase Edge Secrets"

Minor release que cierra la última acción manual del flujo `/stripe-connect`: inyectar secrets en las Edge Functions del proyecto Supabase. Cubre un gap del MCP oficial de Supabase ([supabase-community/supabase-mcp#120](https://github.com/supabase-community/supabase-mcp/issues/120)).

### Added

**Paquete nuevo `packages/specbox-supabase-mcp/`** (Python + FastMCP + httpx wrapper de Supabase Management API):
- Tool `set_edge_secret` — bulk POST `/v1/projects/{ref}/secrets`. Idempotente (GET previo para computar `previously_present`/`absent`). Valores **NUNCA** en logs ni Engram.
- Tool `list_edge_secrets` — GET read-only. Devuelve nombres + `updated_at` (nunca valores). Si `expected_names`, computa `missing_names`/`extra_names`.
- Tool `unset_edge_secret` — bulk DELETE con `confirm_token` literal. Pre-action Engram audit observation antes del DELETE.

**Skill `/stripe-connect` Paso 9.5**:
- Invoca `set_edge_secret` con los 4 secrets obtenidos de los pasos 9.5.2 previos.
- Graceful degradation si el MCP no está registrado (fallback a copy-paste manual en dashboard).

**CLAUDE.md**:
- Nueva sección "SpecBox-Supabase MCP (v0.1 alpha)" documentando 3 tools H1, principios (idempotencia por existence-by-name, PAT redactado en logs como `sbp_****<last6>`, valores nunca persisten), integración con `/stripe-connect`, y referencias.

### Notes

- 91% test coverage. Reuso de `lib/response.py`, `lib/engram_writer.py`, `lib/heartbeat.py` vía copy-from-stripe (Opción A del PRD §6).
- `base_url` para self-hosted Supabase parcialmente implementado (alpha) — refinamiento en v1.1.

---

## [5.25.0] - 2026-04-17 — "Stripe Connect"

Minor release introduciendo la primera skill operativa del dominio **billing**: `/stripe-connect` scaffoldea una integración Stripe Connect marketplace completa (Express + Direct charges + subscriptions embedded) en proyectos **Supabase + React/Flutter** en un único comando. PRD y plan técnico en [doc/prds/stripe_connect_skill_prd.md](doc/prds/stripe_connect_skill_prd.md) y [doc/plans/stripe_connect_skill_plan.md](doc/plans/stripe_connect_skill_plan.md).

### Added

**Nueva skill `/stripe-connect`** (`context: direct`, 12 pasos conversacionales):
- Detecta stack frontend (React / Flutter Web / Flutter Mobile), backend (Supabase obligatorio en v1), spec backend (Trello/Plane/FreeForm) y presencia de VEG
- Pregunta solo 2 cosas: confirmación stack + fee default %, todo lo demás se infiere
- Crea US-SPONSORSHIP con 12 UCs (UC-301..UC-312) en el spec backend del proyecto
- Escribe ~30 archivos: backend Supabase, frontend React/Flutter, docs parametrizadas, hook, Gherkin features, fragmento MCP
- Fallback automático a FreeForm local si el spec backend remoto está offline
- Abort limpio si backend no es Supabase (otros backends → v2)

**Templates parametrizados** (`.claude/skills/stripe-connect/templates/`):
- **Backend Supabase** (9 archivos): 5 Edge Functions (`create-rider-account-link`, `create-fan-subscription` con `application_fee_percent` dinámico, `cancel-fan-subscription`, `create-rider-dashboard-link`, `stripe-webhook`) + 4 migraciones SQL idempotentes (riders con stripe fields, sponsorships con lifecycle completo, stripe_processed_events para idempotencia, RLS policies default-deny)
- **Frontend React** (5 archivos): `stripe-provider.tsx` con `stripeAccount` header para Direct charges, `sponsor-rider-form.tsx` con `<PaymentElement>` + `<ExpressCheckoutElement>`, `use-sponsorship.ts`, `rider-onboarding-button.tsx` con warning fiscal, `package.json.fragment.json`
- **Frontend Flutter** (7 archivos): `stripe_service.dart` con Apple/Google Pay default on, `sponsor_rider_controller.dart` (variante Riverpod), `apple_pay_button.dart` + `google_pay_button.dart`, `rider_onboarding_launcher.dart` con modal de warning fiscal, `api_interceptor.dart` (Dio) con header `Stripe-Account`, `pubspec.fragment.yaml`
- **Documentación** (5 archivos): `infra-stripe-README.md` con checklist envvars + despliegue, `connect-setup.md` con activación Connect, `apple-google-pay-setup.md` (Merchant ID Apple, domain verification), `events-catalog.md` (10 eventos críticos con acción backend), `test-scenarios.md` (comandos `stripe trigger` + test clocks por UC)
- **Tests Gherkin** (12 archivos): `UC-301.feature` a `UC-312.feature` en español con mínimo 1 escenario feliz + 1 negativo cada uno. UC-306 incluye test de idempotencia con `stripe events resend`
- **MCP wiring** (1 fragmento JSON): cable el Stripe MCP oficial en `.claude/settings.local.json` del proyecto sin reemplazar config existente

**Hook `stripe-safety-guard.mjs`** (`.claude/hooks/`, también copiable a proyectos):
- PreToolUse sobre Write/Edit en `src/billing/`, `lib/billing/`, `supabase/functions/stripe-*|-webhook|create-*-subscription`
- 5 detectores BLOCKING con mensajes accionables: sk_live_* hardcoded, webhook sin `constructEvent`/`constructEventAsync`, webhook sin referencia a `stripe_processed_events`, `redirectToCheckout` o `ui_mode: hosted`, Payment Link URL
- Escape hatches: `// stripe-safety-guard:ignore` (línea), `:disable-file`, `:ignore-signature`, `:ignore-idempotency`
- Registrado en `.claude/settings.json` y `templates/settings.json.template` para todos los proyectos futuros
- **30 tests sintéticos** en `.quality/hooks/stripe-safety-guard.test.mjs` (10 positivos, 20 negativos). 30/30 pasan

### Design decisions (rechazos explícitos)

Documentados en el PRD para referencia futura:
- **NO envolver API de Stripe en tools MCP del engine** — duplica SDK oficial + Stripe MCP oficial, consume contexto. La skill orquesta piezas existentes
- **NO Destination/Separate charges en v1** — Direct charges obligatorio por constraint fiscal (seller como merchant of record → tributa su IRPF, no el de la plataforma)
- **NO Checkout hosted / Payment Links** — embedded-only por diseño (Payment Element + Payment Sheet)
- **NO Customer Portal** — con Direct charges el Customer vive en la connected account, cancelación via API propia (UC-309)
- **NO otros backends en v1** — Supabase únicamente; Neon/Firestore/FastAPI → v2 cuando aparezca proyecto real que lo pida
- **NO SaaS vanilla** — `/stripe` hermana (sin Connect) → v2 reutilizando templates depurados con Connect

### Caso piloto de validación

Marketplace de micropatrocinios para pilotos de motociclismo no profesionales. Fans suscriben al piloto 10/15/20€ mensuales. Plataforma cobra fee dinámico (15% estándar, menos para ambassadors) vía `application_fee_percent`. Pilotos reciben el resto directamente en su cuenta Stripe Connect Express. Validación end-to-end reservada para la fase manual sobre el proyecto real (AC-41..AC-44 del PRD).

### Scope v1 vs fuera de v1

Ver [doc/prds/stripe_connect_skill_prd.md](doc/prds/stripe_connect_skill_prd.md) sección "Alcance" para el desglose completo.

---

## [5.23.0] - 2026-04-16 — "Full Mutations"

Minor release que cierra el hueco de mutaciones granulares sobre spec-driven items. Tool count: 114 → **138** (+24). Diseño técnico completo en [doc/design/v5.23.0-full-mutations.md](doc/design/v5.23.0-full-mutations.md).

### Added

**Tier 1 — Granular mutations** (`server/tools/spec_mutations.py` — 8 tools):
- `update_uc` / `update_uc_batch` — UC metadata edits (name, description, hours, screens, actor, context, milestone, satellite) with merge semantics
- `update_us` — US metadata edits with optional milestone propagation to child UCs (existing milestones never overwritten)
- `update_ac` / `update_ac_batch` — AC text/done rewrites; distinct from mark_ac which only toggles done
- `add_ac` — auto-numbered AC append (finds max AC-NN and increments)
- `delete_ac` — AC deletion with automatic renumber of subsequent ACs
- `add_uc` — auto-numbered UC creation under existing US (finds max UC-NNN and increments)

**Tier 2 — Milestone & multirepo** (`server/tools/milestone_management.py` — 8 tools):
- `set_uc_milestone` / `set_uc_milestone_batch` — assign H1..H4 milestones with post-hoc distribution report
- `set_uc_satellite` — assign UC to a satellite repo with validation
- `get_milestone_status` — sprint status filtered by milestone (counts by state, AC pass rate, blocked items)
- `rebalance_milestones` — greedy algorithm to align AC distribution with target percentages (dry_run=True default)
- `get_satellite_queue` — ordered queue of backlog UCs per satellite, optionally filtered by milestone
- `sync_multirepo_state` — propagate satellite labels from orchestrator settings.local.json via uc_prefix matching
- `get_cross_repo_dependencies` — detect UC-NNN references across different satellites

**Tier 3 — Board operations** (`server/tools/board_operations.py` — 5 tools):
- `validate_ac_quality` — retroactive Definition Quality Gate scan (flags too_short, vague, not_testable ACs)
- `set_ac_metadata` — attach evidence_url/screenshot/verdict to a single AC via META JSON suffix
- `link_uc_parent` — formalize UC-to-UC relationships (absorbs, blocks, depends_on, supersedes, related_to) with audit comment on BOTH cards
- `delete_uc` — soft-delete via archive_item; optional absorbed_by link before archival
- `get_board_diff` — compare two timestamped board snapshots (added/removed/modified UCs, milestone moves, AC changes)

**Tier 4 — Acceptance automation** (`server/tools/acceptance_automation.py` — 3 tools):
- `bulk_update_hours_from_description` — parse "Horas estimadas: N" patterns from UC descriptions and sync to hours field (dry_run default; conflict detection)
- `estimate_from_ac` — classify ACs as simple(2h)/integration(4h)/e2e(6h) and return estimate (3 strategies: specbox_heuristic, fibonacci, t_shirt)
- `milestone_acceptance_check` — consolidated acceptance validation per milestone with GO/CONDITIONAL_GO/NO_GO verdicts

**ABC deltas** (+3 methods on SpecBackend, implemented in all 3 backends):
- `update_acceptance_criterion(text?, done?)` — rewrite AC text and/or toggle done state
- `delete_acceptance_criterion(ac_id)` — remove AC from UC (precondition for delete_ac renumber)
- `archive_item(item_id, reason)` — soft-delete per backend (Trello: archived list/label; Plane: cancelled state+comment; FreeForm: archive.json)

**Infrastructure**:
- `server/tools/_mutation_helpers.py` — shared constants (MILESTONES, LINK_TYPES, VERDICT_TYPES), validators, finders, merge_meta, classify_ac, compute_distribution
- TrelloClient: update_checklist_item extended with name param, new delete_checklist_item
- PlaneClient: new delete_work_item method
- 78 new tests across 5 files, 0 regressions on 350-test suite

**Design principles** (documented in design doc, enforced mechanically):
- Batch-first: batch tools call list_items once, granular docstrings reference batch equivalents
- Idempotent: every mutation returns reason="no_change" on repeat calls
- Structured errors: {error, code} dicts, never raised exceptions to MCP client
- Validation in tool layer: milestone/satellite/link_type validated before backend dispatch

### AC-21 (post-merge manual test)

Smoke test end-to-end contra el board real `69cd517b0a0bde849084a262` (proyecto `potencial_digital_2026`) verificando `set_uc_milestone_batch`, `bulk_update_hours_from_description`, `get_milestone_status("H1")`, y `milestone_acceptance_check("H1")`.

---

## [5.22.1] - 2026-04-15

Patch release centrado en consolidar el modelo de frontmatter de skills, eliminar los `commands/*.md` legacy del repo y dejar el compliance audit del propio engine en 100% sin falsos negativos estructurales.

### Fixed
- **Skill Frontmatter Bug** — skills operativos (`plan`, `prd`, `visual-setup`) usaban `context: fork` + `agent: Plan`, lo que los delegaba al sub-agente nativo Plan de Claude Code (arquitecto read-only). Resultado: los skills podían llamar MCPs externos (Trello, Stitch) pero no podían escribir archivos al filesystem local
  - Síntoma reproducible: `/plan US-24` adjuntaba el plan como PDF en la card de Trello pero nunca creaba `doc/plans/us-24_plan.md`
  - Fix: los 3 skills pasan a `context: direct` (ejecución en sesión principal con herramientas completas)
  - Los 4 skills read-only (`explore`, `adapt-ui`, `check-designs`, `optimize-agents`) siguen con `context: fork` + `agent: Explore` — correcto, son análisis sin escritura
- **Frontmatter obsoleto en `acceptance-check` y `quickstart`** — ambos skills tenían el formato antiguo `context: fork` + `mode: direct` + `triggers:` + `tools:` (campos que el harness actual ignora). Normalizados a `context: direct` con `description:` extendido con triggers inline — ahora son auto-descubribles y se ejecutan en sesión principal con permisos de escritura (ambos crean archivos)
- **`/compliance` self-audit falso negativo** — `specbox-audit.mjs` reportaba 2 checks críticos cuando se ejecutaba sobre el propio engine (`Registered in engine state` y `Spec-driven configured`). Son comprobaciones que no aplican al engine como meta-proyecto: no se onboardea consigo mismo ni usa su propia pipeline Trello/Plane/FreeForm. Añadida detección `IS_SELF_AUDIT` que resuelve cuando `projectPath === ENGINE_ROOT` y marca esos checks como "N/A (self-audit)" con pass=true. El header del report muestra "(self-audit)" y el JSON incluye `self_audit: true` para trazabilidad. Score del self-audit ahora: 100% A+

### Changed
- **`commands/audit.md` migrado a skill** — `/audit` pasa a ser `.claude/skills/audit/SKILL.md` con frontmatter correcto (`context: direct` — escribe PDF + JSON de evidencia). Contenido funcional idéntico al command legacy. Ahora descubrible por el harness vía `description:` y alineado con el resto de skills del engine
- **CLAUDE.md — sección "Skill Frontmatter Model"** — nueva sección documentando cuándo usar cada combinación (`direct` vs `fork + agent: Explore`) y cuáles son combinaciones rotas (`fork` solo, `fork + agent: Plan` para skills de escritura). Incluye test rápido para detectar skills mal configurados
- **CLAUDE.md — afirmaciones obsoletas corregidas** — eliminada la mención a `commands/` como "referencia legacy" y la instrucción de reinstalar tras editar un SKILL.md (los skills globales son symlinks al repo, los cambios se propagan automáticamente)
- **Tabla "Available Skills" actualizada** — `prd`, `plan`, `visual-setup`, `acceptance-check`, `quickstart`, `audit` ahora muestran el modo real (`direct`)
- **`install.sh` limpio** — eliminada toda la lógica de instalación/uninstall de `commands/*.md` (ya no existe ese directorio); removida variable `CLAUDE_COMMANDS_DIR`. La sección "Commands:" del summary final también eliminada. El installer ahora gestiona solo skills + hooks + GGA + VSCode extension

### Removed
- **7 commands legacy** eliminados del repo (`commands/adapt-ui.md`, `feedback.md`, `implement.md`, `optimize-agents.md`, `plan.md`, `prd.md`, `quality-gate.md`) y sus symlinks colgantes en `~/.claude/commands/`. Todos tenían equivalente activo en `.claude/skills/*` desde hace versiones
- **`commands/audit.md`** — migrado a `.claude/skills/audit/SKILL.md`, el archivo command original eliminado
- **Directorio `commands/` del repo** — queda vacío y git lo purga automáticamente. El concepto de "command legacy" desaparece del engine por completo — a partir de esta versión **todos los slash commands son skills**

### Added
- **`manual-test` al repo** — el skill `manual-test` vivía suelto en `~/.claude/skills/manual-test/` como directorio plano sin versionar. Se trae al repo (`.claude/skills/manual-test/` con `SKILL.md` + `manifest.yaml` + `templates/`) para que sea symlinkeable como el resto tras `install.sh`

### Compliance
- `/compliance` sobre el propio engine: **100% — A+ (Full Compliance)** tras todos los fixes de esta versión. Todos los bloques a 100% sin críticos, warnings o recommendations

---

## [5.20.1] - 2026-04-10

### Fixed
- **Hook Schema Fix (complete)** — removed invalid `blocking` field and corrected `timeout` from milliseconds to seconds across settings.json and template
  - `blocking` is not a valid Claude Code hook field — PreToolUse hooks block automatically on non-zero exit
  - `timeout` was in milliseconds (5000, 10000, 60000) but Claude Code expects seconds (5, 10, 60)
  - `server/tools/hooks.py`: `list_hooks` now infers blocking status from event type (`PreToolUse`) instead of reading the removed field
  - Root cause: v5.19.0 "Hook Schema Fix" corrected `matcher` format but left `blocking` and `timeout` units untouched

---

## [5.20.0] - 2026-04-10

### Added
- **Multi-Repo Mode** — opt-in support for projects with multiple repositories sharing a single board
  - `lib/config.mjs`: `getProjectConfig()` returns `orchestratorRoot` (defaults to `'.'` for mono-repo, resolves to orchestrator path for satellites)
  - `design-gate.mjs`: resolves Stitch designs from orchestrator repo via `orchestratorRoot`
  - `e2e-gate.mjs`: fallback validator script resolution from orchestrator repo
  - `onboard_project()`: new optional params `multirepo_role` ("orchestrator"|"satellite") and `orchestrator_project` (name of orchestrator in registry)
  - Satellite onboarding auto-generates `.claude/settings.local.json` with multi-repo config and inherited `boardId`
  - `find_next_uc()`: new optional `uc_scope` param to filter UCs by satellite assignment
  - Registry and meta.json store `multirepo_role` and `multirepo_group` fields

### Design Decisions
- **Not preselected**: multi-repo is disabled by default. Only activates when `multirepo.enabled: true` is in settings.local.json
- **100% backwards-compatible**: all defaults reproduce mono-repo behavior (`orchestratorRoot='.'`, `uc_scope=None`, optional params with empty defaults)
- **Upgrade-safe**: multi-repo config lives in `settings.local.json` which is never touched by `upgrade_project`
- **Install-safe**: hook changes use additive patterns with fallbacks — `path.join('.', x)` === `path.join(x)`

---

## [5.6.0] - 2026-03-23

### Added
- **Stitch MCP Proxy** — 13 tools que cubren los 12 tools nativos de Google Stitch + gestion de API Key por proyecto
  - `stitch_set_api_key` — configurar API Key por proyecto (session + disco con base64)
  - `stitch_create_project` — crear proyecto/workspace en Stitch
  - `stitch_list_projects`, `stitch_get_project` — descubrimiento y detalles de proyectos
  - `stitch_list_screens`, `stitch_get_screen` — listado y metadata de pantallas
  - `stitch_fetch_screen_code` — descarga HTML raw de diseños generados
  - `stitch_fetch_screen_image` — screenshots hi-res en base64
  - `stitch_generate_screen` — generacion de pantallas desde prompt (timeout 6 min)
  - `stitch_edit_screen` — edicion de pantallas existentes con prompt
  - `stitch_generate_variants` — variantes con CreativeRange (REFINE/EXPLORE/REIMAGINE) y Aspects
  - `stitch_extract_design_context` — extraccion de Design DNA (fuentes, colores, layouts)
  - `stitch_build_site` — ensamblaje de sitios multi-pagina mapeando screens a rutas
- **StitchClient** — cliente async MCP JSON-RPC con soporte SSE, retry con backoff exponencial
- **Stitch usage telemetry** — `stitch_usage.jsonl` por proyecto para tracking de uso
- **auth_gateway extended** — `store_stitch_credentials()` / `get_stitch_client()` per-project con fallback a disco

### Tests
- `tests/test_stitch.py` — 17 tests (payloads JSON-RPC, auth headers, SSE parsing, errores, telemetria)

---

## [5.5.0] - 2026-03-23

### Added
- **Remote Management** — operabilidad remota completa desde iPhone (Claude.ai iOS + MCP remoto) y WhatsApp/Discord (OpenClaw Gateway)
- **Heartbeat Observability** — nuevo tool `get_heartbeat_stats` con metricas 24h, stale detection, y logging JSONL por proyecto
- `GET /api/heartbeats/stats` REST endpoint protegido con Bearer auth
- **Conversational Summaries** — campos `summary` y `summary_table` en tools de live_state para respuestas humanizadas en movil
  - `get_project_live_state` — summary Markdown (max 300 chars)
  - `get_all_projects_overview` — summary_table con tabla Markdown
  - `get_active_sessions` — summary conversacional en espanol
- **Spec-Driven Summaries** — campos `summary` + `generated_at` en 6 tools de escritura:
  - `move_uc`, `mark_ac`, `mark_ac_batch` — confirmacion humanizada
  - `get_board_status`, `get_sprint_status` — resumen compacto
- **Skill `/remote`** — skill para OpenClaw Gateway (WhatsApp/Discord), texto plano max 2000 chars
- **E2E Seed Strategies** — gestion del ciclo de vida de datos de prueba para acceptance tests (Flutter + React)
- **AG-09a Enhanced** — integracion E2E Seed Lifecycle con Gherkin BDD

### Documentation
- `doc/remote-management/setup-claude-ios.md` — guia paso a paso para Claude.ai iOS
- `doc/remote-management/setup-openclaw.md` — configuracion OpenClaw para WhatsApp/Discord
- `doc/prd/PRD-remote-management.md` — PRD completo (dogfooding con SpecBox)
- `doc/plans/remote-management-plan.md` — plan tecnico en 5 fases
- `doc/research/remote-management-audit.md` — auditoria de Sala de Maquinas

### Tests
- `tests/test_heartbeat_stats.py` — 8 tests de observabilidad
- `tests/test_remote_summaries.py` — 7 tests de summaries

### Version Cleanup
- Todas las referencias de version actualizadas a v5.5.0 en agents, templates, architecture, scripts
- Eliminado residuo de versiones anteriores (v3.9.0, v4.1.0, v4.2.0) en headers de agentes

## [5.2.0] - 2026-03-17

### Added
- **Remote State Management** — gestionar proyectos desde iPhone via Claude.ai iOS + MCP remoto
- **Heartbeat Protocol** — `report_heartbeat` MCP tool + `POST /api/heartbeat` REST endpoint para recibir snapshots consolidados de estado de cada proyecto
- **heartbeat-sender.sh** — hook que auto-detecta estado local (git branch, coverage, checkpoint, feedback) y envia heartbeat al VPS; queue local para offline resilience
- **GitHub Sync** — `github_sync.py` lee `specbox-state.json` de repos via GitHub API; solo actualiza si heartbeat tiene > 30 min de antiguedad
- `POST /api/sync/github` REST endpoint para trigger manual o cron de sync
- **4 MCP tools conversacionales** para iPhone:
  - `get_project_live_state(slug)` — "¿Como va McProfit?"
  - `get_all_projects_overview()` — resumen de todos los proyectos con health emoji
  - `get_active_sessions()` — proyectos con sesion activa
  - `refresh_project_state(slug)` — force refresh desde GitHub
- **project_state.json** — snapshot consolidado por proyecto (overwrite, no append)
- **Session decay lazy** — `session_active=false` si no hay heartbeat en 30 min (sin cron)
- **specbox-state.json** — escrito en raiz del repo tras heartbeat exitoso para GitHub sync
- **Pending heartbeat queue** — `.quality/pending_heartbeats.jsonl` para reintentos
- `SPECBOX_SYNC_TOKEN` y `GITHUB_TOKEN` env vars en docker-compose.yml
- `on-session-end.sh` y `implement-checkpoint.sh` extendidos con emision de heartbeat
- 36 nuevos tests (test_heartbeat, test_github_sync, test_live_state)

### Technical Plan
- `doc/plans/remote_state_management_plan.md`

## [5.1.0] - 2026-03-13

### Changed
- **Rebrand**: SDD-JPS Engine → SpecBox Engine by JPS — display text only, all filesystem paths and API preserved
- `ENGINE_VERSION.yaml`: brand "SpecBox Engine", brand_full "SpecBox Engine by JPS", version 5.1.0, codename "SpecBox"
- All Skills, Agent prompts, templates, server docstrings, install.sh, and dashboard updated
- Tests updated to reflect new brand name
- CHANGELOG header updated (historical entries preserved as-is)

### Also Changed (v5.1.0 phase 2)
- MCP server ID: `sdd-jps-engine` → `specbox-engine` (FastMCP name in server.py)
- Package name: `sdd-jps-engine` → `specbox-engine` (pyproject.toml)
- Docker service/container: `sdd-jps-engine` → `specbox-engine` (docker-compose.yml)
- All ~40 filesystem path references: `sdd-jps-engine/` → `specbox-engine/` (agents, templates, docs, skills, commands)
- GitHub URLs: `jesusperezdeveloper/sdd-jps-engine` → `jesusperezdeveloper/specbox-engine`
- Baseline file: `.quality/baselines/sdd-jps-engine.json` → `specbox-engine.json`
- Migration engine source: `ENGINE_SOURCE = "specbox-engine"` (migration.py)
- Hook client name: `specbox-engine-hook` (mcp-report.sh)

### Not Changed
- Historical documents: ENGINE_VERSION.yaml changelog, doc/prds/, doc/plans/, CHANGELOG entries
- No tool names, endpoints, or API contract changes

## [5.0.0] - 2026-03-13

### Added
- **Spec-Code Sync Layer** — automatic PRD update with Implementation Status after each /implement phase
- **Delta Generator** — structured Markdown delta blocks per phase (max 500 tokens)
- **PRD Writer** — append-only PRD writing with Implementation Status sections
- **PRD Parser** — parse Implementation Status from PRDs into structured data
- MCP tools `get_implementation_status` and `write_implementation_status`
- `/implement` SKILL.md steps 5.1.1a (delta capture), 7.7a (freeform write), 8.5.1a (spec-driven write)
- **/quickstart** skill — interactive tutorial guiding new devs through the full pipeline in < 5 min
- **Hint Manager** — contextual hints system with `.quality/hint_counters.json` (disappear after 3 uses)
- MCP tools `get_skill_hint` and `record_skill_hint`
- **Skill Registry** — external skill manifests, install/uninstall, auto-discovery
- MCP tools `discover_skills`, `validate_skill_manifest`
- `templates/skill-manifest.yaml.template` for external skill authors
- **/acceptance-check** skill — standalone BDD acceptance without full /implement
- MCP tools `run_acceptance_check` and `get_acceptance_report`
- `templates/github-actions/acceptance-gate.yml` — GitHub Action for automated acceptance gates
- **Benchmark Snapshot** — aggregated, anonymized project metrics
- MCP tool `generate_benchmark_snapshot`
- REST endpoint `GET /api/benchmark/public`
- 114+ new tests covering all v5.0 modules

## [4.2.0] - 2026-03-12

### Added
- **Stitch Design Gate** (Paso 0.5d in `/implement`) — BLOQUEANTE: impide generar codigo de presentacion sin diseños Stitch previos. Si el UC tiene pantallas y no existen HTMLs en `doc/design/{feature}/`, el pipeline se detiene con mensaje claro.
- **Stitch Config Gate** (Paso 6.0a in `/plan`) — Si el plan tiene pantallas y no hay config Stitch, pregunta al usuario (nunca salta silenciosamente). Opciones: configurar Stitch, marcar PENDING, o generar manualmente.
- **`stitch_designs` field** — Campo obligatorio en el output de `/plan` con valores `GENERATED`, `PENDING`, `MANUAL`, o `N/A`. `/implement` lee este campo y bloquea si es `PENDING`.
- **Design traceability comment** — Paso 4.3 en `/implement` obliga a incluir `// Generated from: doc/design/{feature}/{screen}.html` en cada pagina generada por design-to-code.
- **AG-08 Check 6: Design Traceability Audit** — Nuevo check en Quality Auditor que verifica que toda pagina bajo `presentation/pages/` tiene comentario de trazabilidad. Pagina sin trazabilidad = CRITICAL → NO-GO.
- **`/check-designs` skill** — Escaneo retroactivo de compliance Stitch. Soporta Trello, Plane y planes locales. Genera tabla con status COMPLIANT/MISSING/PARTIAL/PENDING/SKIP por UC.
- **`design-gate.sh` hook** — PostToolUse hook (NON-BLOCKING) que emite WARNING cuando se crean/modifican archivos en `presentation/pages/` sin diseño Stitch correspondiente o sin comentario de trazabilidad.
- **Design Compliance Ratchet** — Enforcement progresivo en 3 niveles (L0=info, L1=ratchet, L2=zero-tolerance) para proyectos con codigo UI legacy. El nivel sube automaticamente al cruzar umbrales de compliance (30% → L1, 80% → L2). Nunca baja.
- **`design-baseline.sh`** — Script que mide design compliance (features con diseño, paginas con trazabilidad, compliance rate) y aplica ratchet enforcement.
- **`/quality-gate` Paso 5.6: Design Compliance Gate** — Verifica ratchet de diseño segun nivel del proyecto. Integrado en el flujo existente.
- **`/implement` Paso 0.5d.1: Retrofit Protocol** — En L0 el design gate emite WARNING (no bloquea), en L1 solo bloquea planes nuevos, en L2 bloquea siempre. Permite migracion gradual.
- **`/check-designs` retrofit roadmap** — Genera roadmap de retrofit priorizado por frecuencia de modificacion + actualizacion de baseline.
- **`quality-baseline.json.template` seccion `designCompliance`** — Metricas de compliance, nivel de enforcement, lista de features grandfathered.
- **`GLOBAL_RULES.md` politica Design Compliance** — Tabla L0/L1/L2, reglas de trazabilidad, umbrales de escalado automatico.

### Changed
- **`/implement` pre-flight checks** — Nuevo Paso 0.5d se ejecuta despues de 0.5c y antes de crear la rama feature/.
- **`/implement` Paso 4.3 → 4.4** — El commit parcial de diseños se renumero a 4.4 para dar espacio al nuevo paso de traceability.
- **AG-08 responsibilities** — 6 verificaciones (antes 5) + 2 outputs (report + evidence). Design Traceability añadido como Check 6.
- **AG-08 audit.json** — Nuevo campo `designTraceability` con `pagesWithoutTraceability` y `brokenReferences`.
- **`settings.json`** — 2 nuevos hooks PostToolUse para Write y Edit con `input_contains: "presentation/pages/"`.
- **CLAUDE.md** — Skills table incluye `/check-designs`, hooks table incluye `design-gate`, directory tree actualizado.

## [4.1.0] - 2026-03-11

### Added
- **Multi-Backend Abstraction** — Plane added as alternative project manager alongside Trello. Both backends work identically through backend-agnostic `SpecBackend` ABC.
- **SpecBackend ABC** (`server/spec_backend.py`) — Abstract interface defining 23 methods for unified project management operations. Includes DTOs: `ItemDTO`, `ChecklistItemDTO`, `CommentDTO`, `AttachmentDTO`, `ModuleDTO`, `BackendUser`, `BoardConfig`.
- **TrelloBackend** (`server/backends/trello_backend.py`) — Wraps existing `TrelloClient` + `board_helpers` into `SpecBackend` interface. Zero breaking changes.
- **PlaneBackend** (`server/backends/plane_backend.py`) — Full `SpecBackend` implementation for Plane (Cloud and CE). Metadata encoding via labels and name prefixes. AC stored as sub-work-items.
- **PlaneClient** (`server/backends/plane_client.py`) — Direct httpx async client for Plane REST API v1 with retry logic and pagination.
- **Migration tools** (`server/tools/migration.py`) — 5 new MCP tools: `migrate_preview`, `migrate_project`, `migrate_status`, `set_migration_target`, `switch_backend`. Idempotent via `external_source` + `external_id`.
- **Per-session backend selection** — `get_session_backend(ctx)` returns appropriate backend based on session credentials. `store_plane_credentials()` for Plane auth.
- **78+ MCP tools** — 21 spec-driven tools (backend-agnostic) + 5 migration tools + 52 engine tools.
- **Test suite expansion** — `test_spec_backend.py`, `test_plane_backend.py`, `test_migration.py`, `test_auth_gateway_v2.py` (82 new tests).

### Changed
- **spec_driven.py rewritten** — All 21 tools now use `get_session_backend(ctx)` instead of direct `TrelloClient`. Tool descriptions updated to say "board/project" instead of "Trello board".
- **auth_gateway.py** — `store_session_credentials()` now stores both legacy and unified keys. `clear_session_credentials()` clears both.
- **models.py** — `UseCaseDetail` gains `backend_item_id`, `backend_item_url`, `backend_type` fields.
- **server.py** — Registers migration tools after spec-driven tools.
- **`set_auth_token`** — Now accepts `backend_type`, `base_url`, `workspace_slug` params for Plane.
- **CLAUDE.md** — Updated to v4.1.0, 78+ tools, new "Gestores de proyecto" section.
- **ENGINE_VERSION.yaml** — v4.1.0 "Multi-Backend Abstraction", new `project_managers` section.

### Fixed
- **PlaneBackend priority mapping** — `update_item()` now maps priority strings consistently with `create_item()`.
- **PlaneClient auth header** — Uses `X-Api-Key` header (Plane REST API standard).
- **PlaneClient parent expand** — Default expand includes `parent` to prevent AttributeError on hierarchy traversal.
- **PlaneBackend AC label** — `create_acceptance_criteria()` auto-creates "AC" label if missing.
- **TrelloBackend UC parent_id** — Now resolves `parent_id` from `us_id` metadata during `list_items()`.
- **PlaneBackend state cache** — Repopulates caches after `setup_board()` instead of just invalidating.
- **PlaneBackend HTML entity round-trip** — `_extract_meta_from_html()` now unescapes HTML entities.
- **spec_backend parse_item_id** — Unknown prefix returns `("", name)` instead of silently falling back to US pattern.
- **Unused imports removed** — `WorkflowState`, `ChecklistItemDTO` from spec_driven.py; `TargetType` from models.py.
- **Stale test files removed** — 8 test files with broken imports from pre-consolidation module layout.

## [4.0.3] - 2026-03-10

### Security
- **CORS configurable** — `DASHBOARD_CORS_ORIGIN` env var controla que origenes pueden hacer requests al dashboard. Sin configurar = no se envian headers CORS (same-origin only). Antes era `Access-Control-Allow-Origin: *` hardcodeado.
- **.gitignore hardened** — Añadidos patrones para `.env*`, `*.key`, `*.pem`, `*.p12`, `*.pfx`, `*.jks`, `id_rsa*`, `secrets.*`, `credentials.json`, `firebase-adminsdk*.json`, `google-services.json`, `GoogleService-Info.plist`.
- **Dashboard dist removido del tracking** — `server/dashboard/dist/` ya no se commitea (el Dockerfile lo construye en Stage 1).
- **Credenciales personales eliminadas** — Email, UUID de Plane y rutas locales absolutas parametrizadas o eliminadas.
- **URLs internas reemplazadas** — Dominios de infraestructura reemplazados por placeholders `example.com`.

### Added
- **SECURITY.md** — Politica de responsible disclosure, versiones soportadas, best practices de seguridad.
- **.env.example** — Template de variables de entorno con documentacion inline.
- **`DASHBOARD_CORS_ORIGIN`** — Nueva variable de entorno para configurar CORS del dashboard.

### Changed
- **README.md** — Seccion "Sala de Maquinas" clarifica que cada usuario despliega su propia instancia (no hay servidor central compartido). Incluye tabla de configuracion de seguridad en produccion.
- **docker-compose.yml** — Incluye `DASHBOARD_CORS_ORIGIN` en variables de entorno.
- **Plane assignee** — Parametrizado como `{PLANE_ASSIGNEE_ID}` en `/prd` skill y command (antes era UUID hardcodeado).

## [4.0.2] - 2026-03-09

### Changed
- **Board Taxonomy refactor** — Trello workflow lists renamed for semantic clarity:
  - `Backlog` → `User Stories` (static US registry, cards don't move)
  - `Ready` → `Backlog` (UC queue, cards flow through pipeline)
- **WorkflowState enum** — Internal states renamed: `backlog` → `user_stories`, `ready` → `backlog`
- **spec_driven.py** — All hardcoded list name lookups (`lst["name"].lower()`) updated to match new names
- **find_next_uc** — Now searches "Backlog" list (formerly "Ready") for next UC to implement
- **move_us** — Movement rules updated: `user_stories` replaces `backlog`, `backlog` replaces `ready`
- **Tests** — conftest fixtures, test_models assertions, test_board_helpers, test_coverage_edges, test_tools_board all aligned
- **implement SKILL.md** — UC lifecycle diagram and merge flow reference new list names

## [4.0.1] - 2026-03-09

### Added
- **HARD BLOCK: Anti-main implementation guard** (Paso 0.5b) — Implementar directamente en main/master es ahora un ERROR FATAL que detiene el pipeline inmediatamente. Previene la violacion mas critica del protocolo de ramas.
- **HARD BLOCK: Pre-merge validation** (Paso 8.5.0) — 4 validaciones bloqueantes antes de cualquier merge: rama feature/ existente, PR abierta, estado UC correcto en Trello, y flag VEG images.
- **HARD BLOCK: Trello state validation** (Paso 0.5c) — Verifica que `start_uc` fue llamado exitosamente antes de permitir implementacion. Incluye recovery automatico si el estado es inconsistente.
- **VEG images pending flag** — Cuando las imagenes VEG no se generan (MCP no disponible o skip), se activa `veg_images_pending = true` que:
  - Limita AG-08 verdict a CONDITIONAL GO maximo
  - Bloquea auto-merge
  - Anade banner visible en el PR body
- **CSS placeholder prohibition** (Paso 3.5.5) — Regla explicita que prohibe sustituir imagenes VEG por gradientes CSS, iconos SVG inline, o iniciales de texto. Solo se permiten imagenes reales o placeholders `<img>` apuntando a paths pendientes.
- **project-config.json support** (Paso 0.1a) — `.claude/project-config.json` es ahora la ubicacion preferida para `trello.boardId` y `stitch` config, ya que Claude Code rechaza campos custom en `settings.local.json`.

### Changed
- **Auto-merge conditions** (Paso 8.5.1) — Nueva condicion: `veg_images_pending == false` requerido para auto-merge.
- **README.md** — Reescrito completamente con documentacion exhaustiva de v4.0.1.

### Fixed
- **Protocol compliance gap** — Las validaciones de rama, PR, y Trello state que antes eran "soft requirements" (documentadas pero no validadas) ahora son HARD BLOCKS que detienen el pipeline.

## [4.0.0] - 2026-03-08

### Added
- **Monorepo unification** — Fusion de jps_dev_engine + dev_engine_mcp + dev-engine-trello-mcp en un solo repositorio
- **MCP unificado** — 73+ tools en un solo endpoint (engine + spec-driven + telemetria)
- **Gherkin en espanol** — Mecanismo estandar de validacion de AC con BDD
- **AG-09a reescrito** — Genera .feature + step definitions por stack
- **AG-09b adaptado** — Valida desde .feature + JSON Cucumber report
- **PDF de evidencia** — Escenarios + screenshots adjuntos a card UC en Trello
- **Template .feature estandar** — doc/templates/gherkin-feature-template.md
- **Frameworks BDD por stack** — bdd_widget_test, playwright-bdd, pytest-bdd, jest-cucumber
- **setup_board** — Integrado en onboard_project como paso opcional
- **archive_project** — Ocultar proyectos obsoletos del dashboard
- **Sala de Maquinas embebida** — React 19 + Vite dashboard en el monorepo
- **Dockerfile multi-stage** — Node dashboard + Python server unificado
- **Backward compatibility** — Symlink ~/jps_dev_engine → ~/sdd-jps-engine

## [3.9.1] - 2026-03-07

### Fixed
- Bump all remaining v3.8.x references to v3.9.0 across 27 files
- Templates updated to v3.9.0 for upgrade_project compatibility
- Knowledge guide updated to v3.9.0 with VEG section

## [3.9.0] - 2026-03-07

### Added
- **VEG (Visual Experience Generation)** — 3-mode visual customization system
- VEG Pilar 1 (Images) — MCP-agnostic image generation with stock-first strategy
- VEG Pilar 2 (Motion) — flutter_animate (Flutter) + motion/Framer Motion (React)
- VEG Pilar 3 (Design) — density/whitespace/hierarchy/typography directives for Stitch
- VEG Mode 1 (Uniform), Mode 2 (Per Profile), Mode 3 (Per ICP+JTBD)
- /prd Audiencia section with targets, ICPs, JTBD definitions
- /plan VEG generation with archetype-based derivation
- /implement Pasos 0.3, 3.5, 4, 6.1b for VEG pipeline
- 6 archetype derivation rules (Corporate, Startup, Creative, Consumer, Gen-Z, Government)
- Image providers: Canva MCP (primary, €0), Freepik, lansespirit (fallback)
- Safety gates: MCP health check, cost warning, PENDING_IMAGES.md fallback

## [3.8.1] - 2026-03-07

### Changed
- **Rebrand** to SDD-JPS Engine (Spec-Driven Development Engine by JPS)
- 50 files updated with new brand — display text only, filesystem paths preserved

## [3.8.0] - 2026-03-07

### Added
- **Spec-Driven pipeline** — US-XX → UC-XXX → AC-XX hierarchy as source of truth
- /prd dual mode: spec-driven (Trello) and freeform
- /plan Trello input: reads US/UC/AC from domain MCP, attaches plan as PDF
- /implement UC execution cycle: find_next_uc → start_uc → implement → complete_uc → merge
- AG-09b per-UC validation with Trello reporting
- Evidence pipeline: PRD→US, Plan→US, AG-09→UC, Delivery→US as PDF
- dev-engine-trello domain MCP with 15 business tools

## [3.7.0] - 2026-03-07

### Added
- **Engram persistent memory** (FTS5) for context compaction survival
- Strict Orchestrator Isolation — main thread under 15% token budget
- GGA (Gentleman Guardian Angel) cached lint validation
- implement.md and SKILL.md rewritten with Phase Task Template

## [3.6.1] - 2026-03-03

### Fixed
- **mcp-report.sh**: Add `Accept: application/json, text/event-stream` header to Steps 2 (initialized notification) and 3 (tool call). FastMCP requires this header on all requests — was causing silent HTTP 406 rejection, preventing all hook telemetry from reaching the MCP server.
- **Project name normalization**: All hooks now normalize project names with `tr '_' '-'` to match MCP registry convention (e.g., `tempo_zenon` → `tempo-zenon`). Affected hooks: `on-session-end.sh`, `implement-checkpoint.sh`, `implement-healing.sh`, `post-implement-validate.sh`.

## [3.3.0] - 2026-02-25

### Added
- **Remote Telemetry**: Hooks report to remote MCP server via `mcp-report.sh` (fire-and-forget)
- `mcp-report.sh` — reusable MCP client helper for streamable-http protocol (initialize → call tool)
- `on-session-end.sh`, `implement-checkpoint.sh`, `implement-healing.sh` now report to remote MCP
- `DEV_ENGINE_MCP_URL` env var controls remote reporting (empty = disabled, no new dependencies)
- Project identification by git root basename, no absolute paths

## [3.2.0] - 2026-02-25

### Added
- **Context Engineering System**: Token budget per phase (~8,700 tokens max), context pruning rules, and context saturation prevention in `/implement` Task Isolation
- `context-budget.sh` — estimates token cost of files and directories with breakdown and threshold indicators
- `on-session-end.sh` now tracks context metrics: estimated tokens consumed, files modified, healing events, active feature
- `analyze-sessions.sh` rewritten with context metrics, per-session averages, and budget health indicator (green/yellow/red)
- `GLOBAL_RULES.md` new section "Context Engineering" with budgets per operation type, pruning rules, and telemetry thresholds

### Changed
- `/implement` Task Isolation section rewritten with explicit context budget table, loading rules (include/exclude), phase task template, and saturation prevention protocol
- `CLAUDE.md` section "Context Rules" renamed to "Context Engineering (v3.2)" with budget references

### Fixed
- CLAUDE.md tree: remaining `(v3.0)` annotations changed to `(v3.1)` on skills/ and .quality/ lines

## [3.1.2] - 2026-02-25

### Fixed
- `install.sh --uninstall` now removes skills (symlinks) and hooks in addition to commands
- `install.sh` summary now generates dynamic hook list instead of hardcoding 3 of 5
- `install.sh` header comment no longer hardcodes version number

### Changed
- CLAUDE.md section headers updated from `(v3.0)` to `(v3.1)` for Available Skills, Hooks, and Context Rules
- CLAUDE.md tree structure now lists all 5 hooks (added `implement-healing.sh` and `post-implement-validate.sh`)

## [3.1.1] - 2026-02-25

### Added
- `docs/agent-teams.md` — executive summary of Agent Teams for developers (8 roles, engine awareness, File Ownership, hooks, setup, migration)
- `docs/architecture.md` — multi-stack architecture guide with per-stack document inventory (Flutter 5 docs, React 1, Python 1, GAS 4) and infra/design references
- Complete `docs/` directory now matches CLAUDE.md structure: getting-started, commands, agent-teams, architecture

## [3.1.0] - 2026-02-24

### Added
- Self-healing protocol: 4-level auto-recovery in `/implement` with healing log
- Telemetry analysis script: `analyze-sessions.sh` with healing and checkpoint reports
- Ratchet-safe baseline updater: `update-baseline.sh` (only improves, never regresses)
- Post-implement validation hook for baseline regression detection
- `implement-healing.sh` hook for structured healing event logging

### Changed
- Agent Teams prompts updated for v3 engine integration (Skills, hooks, quality)
- `install.sh` migrated from cp to symlinks for Skills (instant updates with git pull)

## [3.0.0] - 2026-02-24

### Added
- Agent Skills system with YAML frontmatter and auto-discovery
- Hooks system: pre-commit lint, session telemetry, checkpointing
- Context isolation with fork and Task patterns
- File ownership enforcement per agent
- `/explore` Skill for read-only codebase analysis
- `/quality-gate` Skill for adaptive quality gates
- Checkpoint/resume system for `/implement`

### Changed
- All commands migrated to Agent Skills
- `install.sh` updated to copy skills + hooks

## [2.4.0] - 2026-02-24

### Added
- `/quality-gate` command — auto-discovered baseline, progressive ratchet, auditable evidence
- AG-08 Quality Auditor — independent quality verification agent
- Quality gates between `/implement` phases — lint 0/0/0 blocking, coverage ratchet
- `.quality/` directory with baseline.json, plan.md, evidence/ and reports/
- Policies: zero-tolerance (lint), ratchet (coverage/arch/deadcode), no-regression (tests)
- Evidence auditable per feature: pre-gate, phase-N-gate, final-gate, report
- Agent Teams prompt for quality-auditor
- Template `quality-baseline.json.template`

### Changed
- Orchestrator updated with AG-08 and mandatory gates between phases
- GLOBAL_RULES updated with Quality Gates section

## [2.3.0] - 2026-02-24

### Added
- `/implement` command — end-to-end autopilot implementation
- Multi-stack support: Flutter, React, Python, Google Apps Script
- Partial commits per phase, coverage check 85%+, automatic PR with gh

### Changed
- Development flow updated: /prd → /plan → /implement → done

## [2.2.0] - 2026-02-24

### Added
- Google Apps Script stack (V8 + clasp + TypeScript)
- `architecture/google-apps-script/` — overview, folder-structure, patterns, testing-strategy
- AG-07 Apps Script Specialist
- Agent Teams: AppScriptSpecialist role with prompt and file ownership
- Detection of `.clasp.json` / `appsscript.json` in optimize-agents, plan and adapt-ui

### Changed
- GLOBAL_RULES.md updated with Apps Script rules
- Templates updated (CLAUDE.md, team-config, feature-generator)

## [2.1.0] - 2026-02-24

### Added
- `/optimize-agents` Engine Sync section — detects engine version and compares project files
- Step 0.6: locates jps_dev_engine, compares copied agents/prompts/config vs engine
- Audit output section 7: Engine Sync with symlink status and outdated files

## [2.0.1] - 2026-02-24

### Removed
- `uiux/` library — Stitch MCP defines visual style freely

### Changed
- AG-02 (uiux-designer) rewritten: works from Stitch designs, no predefined styles
- Cleaned references to uiux/ in CLAUDE.md, README.md, docs

## [2.0.0] - 2026-02-24

### Added
- Complete restructuring: canonical repository for the agentic system
- Multi-stack: Flutter 3.38+, React 19.x, Python 3.12+
- Agent Teams native (Claude Code experimental)
- Google Stitch MCP integration for UI design
- Infrastructure patterns: Supabase, Neon, Stripe, Firebase, n8n
- `/optimize-agents` command with Agent Teams support
- Generic agent templates per role

### Changed
- `install.sh`: command installation via symlinks

### Removed
- Sync/upgrade scripts (engine is reference, not tool)

## [1.0.0] - 2025-01-15

### Added
- Initial engine setup
- Global commands (prd, plan, adapt-ui)
- GLOBAL_RULES.md for Claude Code
- Setup and sync scripts (removed in v2)
