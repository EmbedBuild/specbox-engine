# Casos límite: las siete clases de la pasada sobre la spec (UC-14901)

Antes de guardar el plan (Paso 4.8 de /plan), la misma sesión que lo escribe lee la spec de cada UC
(nombre, descripción y criterios) y busca, clase por clase, lo que la spec no decide: los casos que
una revisión posterior acabaría devolviendo. No se lanza ningún subagente.

Las siete clases salen del triaje del 2026-12-05: 82 devoluciones de un evaluador en varios
proyectos; 23 eran un caso que la spec no decidía y que el agente no probó. Cada clase cita las
devoluciones reales de las que sale, con el id de su UC y una descripción genérica.

## Cómo se usa

- Para cada UC, recorre las siete clases en este orden. En cada una, propone de 0 a 3 casos concretos
  que la spec no resuelve, en una frase que diga la entrada o la situación y lo que podría salir mal.
- Si una clase no aplica (una orden sin pantalla no tiene navegador), escribe «Ninguno» y el motivo
  en una línea. Así consta que la pasada miró esa clase.
- No propongas lo que un criterio ya decide, ni casos genéricos («datos inválidos»). Un caso vale si
  se puede escribir como un escenario con una entrada concreta.
- El agente propone y la persona decide. El agente nunca rellena la columna Decisión. Un caso
  aceptado se convierte en un escenario de prueba de la UC; uno rechazado se queda en la tabla con su
  motivo.

## 1. Dobles clics y peticiones simultáneas

Qué buscar:

- ¿Qué pasa si la misma acción llega dos veces seguidas: un doble clic, un doble toque, Intro
  mantenido, un reintento del cliente o dos pestañas?
- ¿La operación comprueba y después escribe o envía? Entre las dos cosas puede entrar otra igual.
- ¿Lo que está «en camino» (pendiente, enviando) cuenta al decidir si ya se hizo?
- Tras un fallo, ¿dos reintentos iguales hacen una cosa o dos? ¿Y dicen la verdad sobre lo hecho?

**De dónde sale:**

- UC-134 (aplicación web de un cliente). Hay dos confirmaciones del mismo recordatorio a la vez, o un
  doble clic mientras el proveedor contesta. Las dos dan 200 y mandan dos avisos el mismo día. La
  comprobación leía y después enviaba, y no contaba el mensaje que iba en camino.
- UC-117 (aplicación web de un cliente). Con un aviso puesto, un doble clic en una fila apunta también
  la siguiente. Un doble toque en el diálogo pasa a dos personas a la cola.
- UC-127 (aplicación web de un cliente). Tras una devolución fallida, dos peticiones iguales seguidas
  hacen una sola y responden «hecho» a las dos.

## 2. Vacíos y límites

Qué buscar:

- ¿Qué pasa con la lista vacía, el cero y el uno? ¿Y con el máximo o con el tope de una consulta
  (`LIMIT 5`)?
- ¿Una referencia que no existe (una rama, un id, un fichero) da «0 resultados» en silencio, en vez
  de un error que lo diga?
- ¿Un tope ordenado por un campo pierde el elemento que importa porque se ordena por otro?
- ¿Qué hace el sistema con una persona, un grupo o un periodo sin datos dentro?

**De dónde sale:**

- UC-12701 (herramienta de línea de órdenes del engine). Una rama base que no existe da 0 ficheros
  cambiados, sin aviso, y el límite de tamaño deja pasar el cambio.
- UC-14304 (portal de seguimiento de proyectos). La consulta pide las 5 últimas decisiones por fecha
  de creación, pero la pantalla las fecha por la de decisión. Una decisión antigua que se toma hoy
  desaparece si hay 5 creadas después.
- UC-074 (aplicación de control horario de un cliente). Una responsable sin turnos en el cuadrante
  publicado cuenta como descanso todos los días que cubre. Un aviso que salía al momento tarda días.

## 3. Fechas y periodos

Qué buscar:

- ¿Un periodo tiene inicio y fin? Al compararlo con otro, ¿se usa el que toca?
- ¿De cuántas formas puede llegar la etiqueta de un periodo: un código, una fecha, un año? ¿Cada forma
  se compara bien?
- ¿Qué pasa con un periodo aún abierto, el último día del mes, una ventana más corta que la separación
  entre dos datos, la zona horaria o el cambio de hora?
- ¿Una marca de tiempo que se reescribe al tocar el registro por otro motivo cambia una decisión que
  dependía de ella?

**De dónde sale:**

- UC-142 (aplicación web de un cliente). Una confirmación que no salió a su hora sale después. Al
  reclamar otro recordatorio, se reescribe la fecha de cambio del registro, y el sistema lo da por
  recién cambiado.
- UC-3902 (skill de Claude Code). Hay dos medidas separadas por más días que la ventana de la
  tendencia. La orden dice «sin historial todavía», aunque hay medidas de sobra.
- UC-074 (aplicación de control horario de un cliente). Los días de un cuadrante publicado se toman
  como descanso de quien no tiene turnos en él. Un aviso del día 7 queda esperando hasta el 13.

## 4. Formatos reales de entrada

Qué buscar:

- ¿Qué forma tiene la entrada real, no la de la prueba: la respuesta de la API, el mensaje de commit,
  el fichero que sube la persona o el texto que pega?
- ¿La prueba simula la misma forma que manda el sistema de verdad (un array frente a un objeto, un
  campo ausente frente a uno vacío)?
- ¿Qué entradas acepta el sistema que el destino luego rechaza (extensiones, tamaños, tipos)?
- ¿Hay variantes que la gente usa y la spec no nombra (prefijos, corchetes, mayúsculas)?

**De dónde sale:**

- UC-1604 (asistente personal de un desarrollador). Los mensajes de commit reales llevan formas que el
  reconocedor no esperaba: «[Feature] UC-n · … (#k)», «(UC-n)» sin PR, «feat: UC-n». Decenas de UC
  fusionadas se seguían enseñando como pendientes.
- UC-286 (aplicación de un cliente). La API manda una lista donde el código esperaba un objeto, y salta
  un error de tipos. La prueba unitaria simulaba la forma equivocada.
- UC-3101 (skill de Claude Code). Se aceptaban ficheros (.heic, .mov, .zip) que el servicio de destino
  rechaza. Pasaban la vista previa y fallaban después de que la persona dijera que sí.

## 5. Acentos y rutas

Qué buscar:

- ¿Qué pasa con tildes, eñes y espacios en nombres, rutas y textos? ¿Alguna orden del sistema los
  escapa (`LC_ALL=C`)?
- ¿Un nombre que empieza por «-» llega a otra orden como una opción?
- ¿El disco distingue mayúsculas? «Build» y «build» pueden ser la misma carpeta.
- ¿Rutas con enlaces simbólicos, con «..» o fuera del repositorio?

**De dónde sale:**

- UC-4002 (skill de Claude Code). Las órdenes del sistema, lanzadas con `LC_ALL=C`, escapan tildes y
  eñes. No se veía un proceso en una carpeta con tilde, y se borraban carpetas en uso. Además, en un
  disco sin mayúsculas, «build» tocaba lo versionado en «Build».
- UC-4001 (skill de Claude Code). Una carpeta llamada «-f» pasaba a una orden de limpieza como una
  opción y borraba toda la caché.

## 6. Roles sin permiso o sin módulo

Qué buscar:

- ¿Qué ve y qué puede hacer cada rol, también el que no tiene permiso o no tiene contratado el módulo?
- ¿Una pantalla o una acción pide datos que ese rol no puede leer (un 403) y se queda rota o
  reintentando sin sentido?
- ¿Una persona puede deshacer, editar o borrar lo que hizo otra?
- ¿La prueba se pasó con un solo rol?

**De dónde sale:**

- UC-285 (aplicación móvil de un cliente). Sin el módulo comercial, una reunión llega sin su cliente.
  La pantalla pide datos que dan 403 y deja un «Reintentar» que no sirve.
- UC-117 (aplicación web de un cliente). Probada con los dos roles, «Deshacer» podía borrar el apunte
  de otra persona.

## 7. Navegador

Qué buscar:

- ¿Funciona igual en Safari (WebKit) que en Chrome? Un botón que no toma el foco al pulsarlo cambia el
  orden de los eventos.
- ¿Adónde va el foco al cerrar un diálogo o al cambiar una pestaña? ¿Se pierde en el cuerpo de la
  página?
- ¿A 320 y 390 px cabe todo? ¿Queda algún botón fuera de la vista? ¿Y con el zoom al 200 %?
- ¿El teclado llega a todo? ¿El primer clic se pierde porque algo se pliega o se mueve antes?

**De dónde sale:**

- UC-14402 (portal de seguimiento de proyectos). En Safari, los botones de la entrada desplegada no
  toman el foco. El formulario se pliega al perderlo, la fila se mueve y el primer clic se pierde.
- UC-14502 (portal de seguimiento de proyectos). Al cerrar el detalle de una historia, el foco cae en
  el cuerpo de la página en vez de volver a la historia.
- UC-14601 (portal de seguimiento de proyectos). A 390 px, la tabla del equipo deja «Quitar» fuera de
  la vista. A 320 px corta el rol.

## La tabla del plan

Va en el plan, una por UC, bajo un encabezado con su UC:

```markdown
#### Casos límite · UC-XXXX

| Caso | Clase | Decisión | Motivo | Escenario |
|---|---|---|---|---|
| Dos confirmaciones del mismo aviso a la vez | Dobles clics y peticiones simultáneas | Aceptado | El cliente recibiría dos avisos | `tests/acceptance/UC-XXXX.feature` · dos confirmaciones a la vez mandan un aviso |
| Un impago del último día del mes | Fechas y periodos | Rechazado | El cobro se cierra el día 1 | |
| Ninguno | Navegador | — | Sin pantalla: es un proceso nocturno | |
```

- **Decisión**: «Aceptado» o «Rechazado». La escribe la persona. Una fila sin decidir hace que
  `check_plan_contract` avise.
- **Escenario** (solo los aceptados): el fichero de la prueba entre comillas invertidas y el nombre
  del escenario (`` `ruta` · nombre ``, o `ruta::nombre`). Antes de la primera línea de código,
  contract-first-guard comprueba que ese fichero existe y contiene ese nombre.
- **Motivo**: por qué se acepta o se rechaza. En los rechazados es obligatorio.
