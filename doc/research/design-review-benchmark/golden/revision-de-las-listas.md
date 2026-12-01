# Revisión de las listas de comprobación del conjunto dorado

**Fecha:** 2026-12-01 · **Revisor:** independiente (no escribió las listas) · **Pasadas:** dos, el mismo día

**Qué se revisó.** Las 14 listas distintas de la sección «Lista de comprobación» de los briefs del
conjunto dorado: las 12 de `limpias/*/brief.md` y las de `anclas/panel-reservas` y
`anclas/portal-actividad`. Esta segunda pasada revisa la versión final, con las correcciones de la
primera ya aplicadas. Las anclas `participantes-con-direccion`, `participantes-sin-brief` y
`participantes-stitch` llevan la misma lista que `limpias/participantes`, y `propuestas-con-pulido` y
`propuestas-sin-brief` la de `limpias/propuestas`: comprobado otra vez con `diff` (la lista y el texto
del brief anterior a «parte por parte» son idénticos byte a byte). Se revisan una vez, en las
secciones 5 y 9.

**Cómo.** Solo con el brief y dos referencias, sin abrir ninguna pantalla, captura ni `reglas.json`:

- Del brief se leyó la parte anterior a «## La pantalla, parte por parte» (cuando existe) y la lista.
  «Parte por parte» describe la pantalla y no cuenta como fuente.
- Reglas de la lista: `.claude/skills/design-review/reference/brief.md`, «La lista de comprobación» (y
  «Reglas de los datos»: datos reales o marcados como `[DATO REAL: …]`).
- Criterios: `.claude/skills/design-review/reference/rubric.md`, «Los 8 criterios»; también «Puntos
  fijos», para no pedir lo que ya cubren (F-01 ancho, F-15 cifras y nombres del brief o del PRD…).
- Cada frase se buscó literal en la parte previa del brief, con un script que dice en qué sección
  aparece. Además se pasó `node .claude/skills/design-review/scripts/checklist.mjs check` a los 19
  briefs: los 19 pasan. `golden.mjs check` no se ha pasado, porque puede leer pantallas o reglas.

**Lectura de «Sale de».** `restricción` se acepta para frases de «Producto y contexto real» u otras
secciones que dicen lo que el sistema o la pantalla no hace: brief.md lo admite («lo que el sistema NO
hace»). `pieza` sin número vale cuando el brief cuenta sus piezas en prosa («Qué enseña la pantalla»).

**Resultado de la segunda pasada.** Las 103 frases de las listas finales están en el brief y en la parte
que dice su «Sale de». Siete coinciden solo sin las marcas `**` del brief (participantes C-08 y C-13;
propuestas C-05, C-06, C-07, C-11 y C-14); `checklist.mjs` las acepta y no hace falta tocarlas. Todas
las preguntas tienen al menos un punto. De las 20 correcciones de la primera pasada, 17 están bien
aplicadas. Tres quitan el dato inventado pero no aplican la salida de «Reales o marcados» que se pidió,
y quedan mal: panel-conexion C-02 ya no comprueba la mitad de su pregunta, site-inicio C-03 pide algo
que el brief no permite contestar, y site-contacto C-01 choca con C-03 (los dos son esenciales).

---

## Primera pasada (traza)

Lo que se pidió corregir en la primera revisión, con la numeración de entonces:

- **Cambiaban el veredicto:** panel-actividad C-03 y portal-resumen C-03 a esenciales (son preguntas);
  participantes C-02 sin exigir los avisos «en la fila»; portal-roadmap C-02 con el objetivo «cuando lo
  tiene»; panel-conexion C-02, site-contacto C-01 y site-inicio C-03 sin datos que el brief no da
  (duración del token, quién contesta y dirección, precio), aceptando un `[DATO REAL]`.
- **Faltaban puntos:** en participantes, modo claro con idioma y fechas (esencial) y las 8 filas de
  ejemplo en C-07; en propuestas, modo claro con idioma, euros y fechas (esencial), «Sin imágenes
  externas ni fotos de stock» y la cabecera de la pieza 1.
- **Reescribir la comprobación:** panel-conexion C-01 y site-inicio C-01 («se entiende» es un juicio);
  panel-actividad C-04 (recuentos sin cifras en el brief); portal-proyectos C-04 (desglose en el aviso);
  participantes C-10 (el error «al importar» era un ejemplo); portal-actividad C-01 (duplicaba C-04).
- **Etiquetas de «Sale de»:** participantes C-04 a `pieza 2`; propuestas C-04 a `dato`.
- **Opcional:** leyenda de cohortes en panel-adopcion, nombrar los tres canales en site-contacto C-04,
  y aclarar si «v1.1.0», «US-01» o «ACs» cuentan como vocabulario técnico. Fuera de las listas: «9
  noven curso» (panel-adopcion) y las líneas «Use the Read tool…» (site-inicio).

---

## Las listas, con la numeración final

En «Observación», **Cambiado** y **Nuevo** marcan lo que se tocó después de la primera pasada.

### 1. limpias/panel-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué ha pasado hoy y esta semana?» | Sí, pregunta 1 | Sí | «Arriba, sin buscar» traduce el «en segundos» del criterio 2. |
| C-02 | «¿Quién hizo qué, y en qué caso de uso?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué proyecto se mueve más?» | Sí, pregunta 3 | Sí | **Cambiado:** ahora es esencial. Bien. |
| C-04 | «eventos de hoy, de la semana y personas activas» | Sí, «Qué enseña la pantalla» | Sí | **Cambiado:** los recuentos tienen que cuadrar con los eventos de la lista, así que ya no empuja a inventar cifras. Bien. |
| C-05 | «los filtros por proyecto, persona, acción y fechas» | Sí, «Qué enseña la pantalla» | Sí | Criterio 6 por ser controles; coherente con el resto. |
| C-06 | «la lista de eventos agrupada por día» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «Foto a las 21:36» | Sí, datos | Sí | — |

**Falta:** nada.

### 2. limpias/panel-adopcion

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánta gente usa SpecBox y con qué frecuencia?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Dónde se cae la gente entre visitar la web, instalar y usar?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué versiones del engine están en uso?» | Sí, pregunta 3 | Sí | — |
| C-04 | «cada una con su cifra principal, su gráfico y de dónde sale el dato» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «para los periodos de 7, 30 y 90 días» | Sí, «Qué enseña la pantalla» | Sí, con interpretación | «Se puede elegir» lo sostienen las tres etiquetas de los datos y un solo rango de fechas. Aceptable. |
| C-06 | «23 instalaciones activas» | Sí, datos | Sí | — |
| C-07 | «Del 13 oct 2026 al 11 nov 2026, en hora UTC.» | Sí, datos | Sí | — |

**Falta:** nada. La leyenda de cohortes (opcional) se dejó a criterio del autor. En los datos ya pone «9
nov (en curso)».

### 3. limpias/panel-conexion

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué pasa cuando inicio sesión desde mi ordenador?» | Sí, pregunta 1 | Sí | **Cambiado:** «Los pasos dicen qué pasa al iniciar sesión, del dispositivo al tablero» ya no es un juicio. Bien. |
| C-02 | «¿Dónde se guarda el token y cuánto dura?» | Sí, pregunta 2 | **No del todo** | **Cambiado, a medias:** ya no pide una cifra que el brief no da, pero tampoco que se diga cuánto dura. Una pantalla que calle la duración cumple este punto esencial y la pregunta 2 queda sin comprobar a medias. Propuesta: «Se dice dónde se guarda el token y cuánto dura, sin una cifra que el brief no da (si falta, marcada `[DATO REAL: duración del token]`)». |
| C-03 | «¿Qué formas hay de conectarse?» | Sí, pregunta 3 | Sí | «Las dos» sale de «las dos formas de conectarse». |
| C-04 | «Una entrada corta» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «los cuatro pasos numerados» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Enlace a la versión en inglés.» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «sin pedirle que copie ningún token» | Sí, «Producto y contexto real» (lo que el sistema no hace) | Sí | — |

**Falta:** nada, salvo arreglar C-02.

### 4. limpias/panel-proyecto

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto del proyecto está hecho?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Qué historias y casos de uso están en curso, en revisión o en cola?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Hay alguna sesión trabajando ahora y qué ha pasado hace poco?» | Sí, pregunta 3 | Sí | Cubre también la sesión en vivo y la actividad reciente. |
| C-04 | «El avance por criterios de aceptación con sus recuentos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el árbol de historias con sus casos de uso y filtros por estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «64 %» | Sí, datos | Sí | US-12, US-13 y US-14 con 2/2, 0/2 y 0/1 UC también están en los datos. |

**Falta:** nada.

### 5. limpias/participantes (y anclas participantes-con-direccion, participantes-sin-brief, participantes-stitch)

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Quién falta por pasar la verificación de moto o de equipo, y en qué box está?» | Sí, pregunta 1 | Sí | «En la lista» sale de la pieza 3, cuya fila lleva box y verificaciones. |
| C-02 | «¿Quién tiene algo que resolver en oficina antes de salir a pista?» | Sí, pregunta 2 | Sí | **Cambiado:** ya no exige el sitio; «sin abrir las fichas una a una» se ve en la captura. Bien. |
| C-03 | «¿Cómo va cada categoría?» | Sí, pregunta 3 | Sí | — |
| C-04 | «129 participantes, de los que 104 están verificados (81 %)» | Sí, pieza 2 | Sí | **Cambiado:** sale de `pieza 2`. Bien. Las cifras cuadran: la tabla suma 129 participantes y 25 pendientes. |
| C-05 | «buscador por piloto, dorsal o equipo» | Sí, pieza 1 | Sí | — |
| C-06 | «con búsqueda, filtro por categoría y por pendiente y orden por dorsal» | Sí, pieza 3 | Sí | — |
| C-07 | «Se ven al menos las 8 filas de ejemplo, con dorsal, piloto, categoría, moto, equipo, box, licencia y el estado de verificación de moto y de equipo» | Sí, pieza 3 | Sí | **Cambiado:** ahora comprueba las 8 filas. Bien. |
| C-08 | «Panel de detalle del participante seleccionado» | Sí, pieza 4 (sin las marcas `**`) | Sí | — |
| C-09 | «3 de 132, cada una con su motivo» | Sí, pieza 5 | Sí | — |
| C-10 | «lista vacía (ningún participante coincide con la búsqueda o el filtro), carga (skeleton) y un error inline» | Sí, pieza 6 | Sí | **Cambiado:** ya no exige que el error sea al importar. Bien. |
| C-11 | «La inscripción y el pago no pasan por PaddockManager» | Sí, «Producto y contexto real» (lo que el sistema no hace) | Sí | — |
| C-12 | «No es una landing: es una herramienta de trabajo durante la carrera.» | Sí, «Quién la usa y para qué» | Sí | — |
| C-13 | «Modo claro. Idioma: español de España. Fechas y horas en formato español.» | Sí, «Restricciones técnicas» (sin las marcas `**`) | Sí | **Nuevo**, esencial. Bien. Criterio 5: idioma y fechas serían del 1, pero lo que decide el punto es el modo claro y es esencial, así que el veredicto no cambia. Aceptable. |

**Falta:** nada.

### 6. limpias/portal-proyectos

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Tengo algo pendiente de contestar o de decidir?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿En qué estado está cada uno de mis proyectos?» | Sí, pregunta 2 | Sí | — |
| C-03 | «sus preguntas y decisiones pendientes y la fecha del último movimiento» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-04 | «Tienes 3 acciones pendientes» | Sí, datos | Sí | **Cambiado:** la cifra cuadra con las tarjetas (1 pregunta + 2 decisiones + 0 + 0 = 3) y no exige el desglose en el aviso. Bien. |
| C-05 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | «v1.1.0» de los datos se dejó a criterio del revisor (era opcional). |

**Falta:** nada.

### 7. limpias/portal-resumen

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto del proyecto está hecho?» | Sí, pregunta 1 | Sí | «De un vistazo» es palabra del brief. |
| C-02 | «¿Hay preguntas o decisiones que esperan mi respuesta?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué es lo último que ha pasado?» | Sí, pregunta 3 | Sí | **Cambiado:** ahora es esencial. Bien. |
| C-04 | «El avance del proyecto con sus partidas y sus criterios cumplidos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «Las pestañas llevan al roadmap, la actividad, los miembros y la configuración.» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «2/5 ACs» | Sí, datos | Sí | Dice «criterios» y no «ACs», así que no choca con C-07. 2/5 = 40 %. |
| C-07 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | — |

**Falta:** nada.

### 8. limpias/portal-roadmap

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué partes del proyecto están en marcha, hechas o pendientes?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Cuánto falta de cada una y para cuándo es su objetivo?» | Sí, pregunta 2 | Sí | **Cambiado:** el objetivo, «si el brief se lo da». Bien. |
| C-03 | «¿Qué partidas se han cobrado y cuáles no?» | Sí, pregunta 3 | Sí | — |
| C-04 | «el avance por historia agrupado por fases con su objetivo y su estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «las especificaciones con sus criterios» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Objetivo 30 nov 2026» | Sí, datos | Sí | — |
| C-07 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | «US-01» y «US-02» de los datos se dejaron a criterio del revisor (era opcional). |

**Falta:** nada.

### 9. limpias/propuestas (y anclas propuestas-con-pulido, propuestas-sin-brief)

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué gano frente a mandar un PDF?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Qué ve mi cliente y qué tiene que hacer?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Cómo empiezo y qué me cuesta?» | Sí, pregunta 3 | Sí | — |
| C-04 | «Nada de testimonios ni logos de clientes inventados.» | Sí, «Datos de ejemplo» | Sí | **Cambiado:** sale de `dato`. Bien. Precios y clientes salen de «no hay precios ni clientes externos». |
| C-05 | «Cabecera con el nombre del producto y el acceso a «Pedir acceso anticipado».» | Sí, pieza 1 (sin las marcas `**`) | Sí | **Nuevo**, no esencial. Bien. |
| C-06 | «Primera pantalla con la propuesta de valor y la llamada a la acción principal» | Sí, pieza 2 (sin las marcas `**`) | Sí | Antes C-05. |
| C-07 | «Cómo funciona, en tres pasos» | Sí, pieza 3 (sin las marcas `**`) | Sí | Antes C-06. |
| C-08 | «aperturas, lectura por sección, aceptación» | Sí, pieza 4 | Sí | Antes C-07. |
| C-09 | «abierta 3 veces, 9 min de lectura, se frenó 4 min 35 s en Inversión» | Sí, datos | Sí | Antes C-08. |
| C-10 | «la propuesta en el móvil, sin registro, con el PIN» | Sí, pieza 5 | Sí | Antes C-09. |
| C-11 | «Preguntas frecuentes, cuatro como mínimo» | Sí, pieza 6 (sin las marcas `**`) | Sí | Antes C-10. |
| C-12 | «nombre, email y a qué te dedicas» | Sí, pieza 7 | Sí | Antes C-11. |
| C-13 | «enviado, error de email no válido y error de envío con reintento» | Sí, pieza 7 | Sí | Antes C-12. |
| C-14 | «Modo claro. Idioma: español de España. Moneda en euros y fechas en formato español.» | Sí, «Restricciones técnicas» (sin las marcas `**`) | Sí | **Nuevo**, esencial. Bien. Criterio 5, aceptable por lo dicho en participantes C-13. |
| C-15 | «Sin imágenes externas ni fotos de stock: ilustraciones y maquetas en HTML, CSS o SVG.» | Sí, «Restricciones técnicas» | Sí | **Nuevo**, criterio 1, no esencial. Bien. |

**Falta:** nada.

### 10. limpias/site-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto se ha construido con SpecBox y cuánto está terminado?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Aguanta la velocidad cuando pasa por revisión?» | Sí, pregunta 2 | Sí | Algo abstracto, pero el brief no da más. Aceptable. |
| C-03 | «¿De cuándo son los datos y cómo se han contado?» | Sí, pregunta 3 | Sí | — |
| C-04 | «proyectos, desarrolladores, historias, criterios y casos de uso por estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el muro con una casilla por caso de uso» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Sin datos por persona ni por proyecto.» | Sí, «Qué enseña la pantalla» (lo que la pantalla no hace) | Sí | — |
| C-07 | «Foto del 2026-11-19 18:42 UTC» | Sí, datos | Sí | — |

**Falta:** nada.

### 11. limpias/site-contacto

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿A quién escribo y quién me va a contestar?» | Sí, pregunta 1 | **No del todo** | **Cambiado, mal:** «sin nombres ni direcciones que el brief no dé» **choca con C-03**. C-03 (esencial) pide la dirección de correo como acción principal y el brief no da ninguna (sus datos solo traen el pie); C-01 (esencial) prohíbe las direcciones que el brief no da. Ninguna pantalla cumple las dos salvo con un marcador, y el punto no lo dice. Además repite F-15 con más rigor (F-15 admite también el PRD). Propuesta: «La página dice a quién se escribe y quién contesta; lo que el brief no da va marcado como `[DATO REAL: …]`». La alternativa es poner en el brief la dirección y quién contesta. |
| C-02 | «¿Por dónde aviso de un fallo, de un problema de seguridad o de otra cosa?» | Sí, pregunta 2 | Sí | — |
| C-03 | «la dirección de correo como acción principal con una línea que dice qué contar» | Sí, «Qué enseña la pantalla» | Sí | Bien como está; el choque se arregla en C-01. |
| C-04 | «issues de GitHub, política de seguridad y LinkedIn» | Sí, «Qué enseña la pantalla» | Sí | Nombrar los canales en la comprobación era opcional; se dejó como estaba. |
| C-05 | «Un titular corto» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Cabecera y pie comunes del site.» | Sí, «Qué enseña la pantalla» | Sí | — |

**Falta:** nada, salvo arreglar C-01.

### 12. limpias/site-inicio

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué hace SpecBox que no haga mi agente solo?» | Sí, pregunta 1 | Sí | **Cambiado:** ya no es un juicio; lo que pide decir sale de «Producto y contexto real». Bien. |
| C-02 | «¿Cómo es una entrega real, paso a paso?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Cómo lo instalo y qué cuesta?» | Sí, pregunta 3 | **No del todo** | **Cambiado, a medias:** pide «lo que cuesta, sin un precio que el brief no dé», y el brief no da ningún precio (solo «Licencia FSL-1.1-ALv2»). Tal como está, el punto esencial solo se cumple con un marcador que no menciona; un revisor puede tenerlo por imposible o dar por buena una pantalla que calle el coste. Propuesta: «Se ve cómo instalarlo y lo que cuesta, con lo que da el brief (licencia FSL-1.1-ALv2) o marcado como `[DATO REAL]`». |
| C-04 | «de la spec a la evidencia» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el muro de casos de uso con sus recuentos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «las llamadas a instalar la extensión y a ver el código» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «3/3 criterios con recibo» | Sí, datos | Sí | — |

**Falta:** nada, salvo arreglar C-03. Las líneas «Use the Read tool…» siguen en los datos: ver la nota en
«Correcciones aplicadas».

### 13. anclas/panel-reservas

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Quién trabaja en qué ahora mismo?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Qué reservas llevan más de un día sin moverse?» | Sí, pregunta 2 | Sí | — |
| C-03 | «la persona, el caso de uso, su historia, su rama y desde cuándo» | Sí, «Qué enseña la pantalla» | Sí | Historias y ramas no son cifras: el punto puede pedirlas. |
| C-04 | «la acción de liberar una reserva» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «Colgadas (>24h)» | Sí, datos | Sí | — |

**Falta:** nada.

### 14. anclas/portal-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué ha pasado en mi proyecto desde la última vez que entré?» | Sí, pregunta 1 | Sí | Se quitó el antiguo C-04, que repetía este punto: ahora el orden cuenta una vez. Se pidió otra cosa (reescribir C-01), pero esto resuelve lo mismo. Bien. |
| C-02 | «¿Quién lo ha hecho y cuándo?» | Sí, pregunta 2 | Sí | — |
| C-03 | «avisos del equipo, preguntas, decisiones y cambios de estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-04 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | Antes C-05. |

**Falta:** nada.

---

## Comprobación de las correcciones pedidas

| # | Lo que se pidió | Dónde está ahora | Estado |
|---|---|---|---|
| 1 | panel-actividad C-03, esencial | C-03 | Aplicada |
| 2 | portal-resumen C-03, esencial | C-03 | Aplicada |
| 3 | participantes C-02, sin exigir el sitio | C-02 | Aplicada |
| 4 | portal-roadmap C-02, objetivo cuando lo tiene | C-02 | Aplicada |
| 5 | panel-conexion C-02, duración sin cifra inventada o marcada | C-02 | **A medias:** ya no comprueba que se diga cuánto dura |
| 6 | site-contacto C-01, quién contesta y dirección sin inventar, o marcados | C-01 | **Mal:** sin la salida del marcador, choca con C-03 |
| 7 | site-inicio C-03, precio sin inventar, o marcado | C-03 | **A medias:** sin la salida del marcador, el punto no se puede cumplir con el brief |
| 8 | participantes, modo claro, idioma y fechas (esencial) | C-13 | Aplicada |
| 9 | participantes, las 8 filas de ejemplo | C-07 | Aplicada |
| 10 | propuestas, modo claro, idioma, euros y fechas (esencial) | C-14 | Aplicada |
| 11 | propuestas, sin imágenes externas ni fotos de stock | C-15 | Aplicada |
| 12 | propuestas, cabecera de la pieza 1 | C-05 | Aplicada |
| 13 | panel-conexion C-01, sin juicio | C-01 | Aplicada |
| 14 | site-inicio C-01, sin juicio | C-01 | Aplicada |
| 15 | panel-actividad C-04, recuentos que cuadran | C-04 | Aplicada |
| 16 | portal-proyectos C-04, sin desglose en el aviso | C-04 | Aplicada |
| 17 | participantes C-10, error sin «al importar» | C-10 | Aplicada |
| 18 | portal-actividad, quitar la repetición de C-01 y C-04 | C-01 (C-04 quitado) | Aplicada de otra forma; vale |
| 19 | participantes C-04, `pieza 2` | C-04 | Aplicada |
| 20 | propuestas C-04, `dato` | C-04 | Aplicada |

Las anclas de participantes y propuestas llevan las listas corregidas (idénticas a las de `limpias`).

---

## Correcciones aplicadas (antes de la PR)

Quien escribió las listas aplicó las correcciones de arriba, a partir del brief y sin abrir la pantalla.
Las de `participantes` y `propuestas` van también en sus anclas. Después, las 19 listas pasan
`checklist.mjs check` y el conjunto pasa `golden.mjs check`.

> *Nota del revisor (segunda pasada): lo de `checklist.mjs check` es cierto, los 19 pasan. Lo de
> `golden.mjs check` no lo he comprobado, porque esta revisión no podía pasar un script que lee
> pantallas o reglas.*

| Lista | Corrección |
|---|---|
| panel-actividad | C-03 pasa a esencial (es una de las tres preguntas). C-04 ya no pide cifras que el brief no da: los recuentos del periodo cuadran con los eventos de la lista *(corregido por el revisor: decía «ya no pide cifras», y C-04 sigue pidiendo los recuentos)* |
| portal-resumen | C-03 pasa a esencial |
| participantes (y anclas) | C-02 ya no exige los avisos en la fila: basta con saber quién tiene algo para oficina sin abrir las fichas una a una. C-04 sale de `pieza 2`. C-07 pide al menos las 8 filas de ejemplo. C-10 no exige que el error sea al importar. Nuevo C-13: modo claro, español de España y fechas en formato español |
| propuestas (y anclas) | C-04 sale de `dato`. Nuevo C-05 para la cabecera (pieza 1). Nuevos C-14 (modo claro, idioma, euros y fechas) y C-15 (sin imágenes externas ni fotos de stock) |
| portal-roadmap | C-02 pide el objetivo solo donde el brief lo da |
| panel-conexion | C-01 dice lo que enseñan los pasos, no «se entiende». C-02 no pide una duración del token que el brief no da |
| site-contacto | C-01 no pide nombres ni direcciones que el brief no dé |
| site-inicio | C-01 dice qué añade SpecBox al agente, con la frase del contexto del producto. C-03 no pide un precio que el brief no da |
| portal-proyectos | C-04 pide que la cifra del aviso cuadre con las tarjetas, sin exigir el desglose |
| portal-actividad | Se quita el antiguo C-04, que repetía a C-01; la pregunta 1 conserva su punto |

Lo opcional (leyenda de cohortes, nombrar los tres canales, cómo cuentan «v1.1.0», «US-01» o «ACs» como
vocabulario técnico) se queda como está: lo decide el revisor de cada pantalla con el brief.

Fuera de las listas:
- **«9 noven curso» (panel-adopcion).** Era un error al extraer el texto: «9 nov» y «en curso» son dos
  líneas de la misma marca del eje en el gráfico. Ahora pone «9 nov (en curso)».
- **«Use the Read tool…» (site-inicio).** Se queda. Es texto real de la pantalla: la portada de
  specbox.build enseña una sesión de terminal de ejemplo, y esas líneas son parte de ella.

> *Nota del revisor (segunda pasada): el cambio a «9 nov (en curso)» está en los datos del brief; que
> fueran dos líneas de la misma marca del eje no se puede comprobar con el brief. Que «Use the Read
> tool…» sea parte de una sesión de terminal de ejemplo tampoco: la parte del brief que cuenta como
> fuente no dice que la portada enseñe una sesión de terminal, y la palabra «terminal» no aparece en el
> brief. Puede ser cierto, pero si se quedan, «Qué enseña la pantalla» debería nombrar esa sesión: hoy un
> diseño hecho solo desde el brief no sabe qué es ese texto.*

---

## Resumen de la segunda pasada

17 de las 20 correcciones están bien aplicadas, las listas de las anclas coinciden y las 103 frases
están en su sitio. Queda por corregir:

- `limpias/site-contacto/brief.md` C-01: choca con C-03 (los dos esenciales): prohíbe direcciones que el
  brief no da y C-03 exige la dirección de correo. Permitir el marcador `[DATO REAL]` o poner la dirección
  y quién contesta en el brief.
- `limpias/panel-conexion/brief.md` C-02: volver a pedir que se diga cuánto dura el token, sin cifra que
  el brief no da o marcada `[DATO REAL]`.
- `limpias/site-inicio/brief.md` C-03: decir con qué se contesta «lo que cuesta»: con la licencia
  FSL-1.1-ALv2 o con un `[DATO REAL]`.
- `limpias/site-inicio/brief.md`, «Qué enseña la pantalla»: si las líneas «Use the Read tool…» se
  quedan, nombrar ahí la sesión de terminal de ejemplo (sin eso no se pueden comprobar con el brief).

En «Correcciones aplicadas» había una afirmación inexacta («C-04 ya no pide cifras»), corregida en el
texto, y dos que no se pueden comprobar con el brief (`golden.mjs check` y lo de la sesión de terminal),
anotadas.

## Correcciones de la segunda pasada

Las cuatro se aplicaron tal como las pidió la segunda pasada. Después, las 19 listas pasan
`checklist.mjs check` y el conjunto pasa `golden.mjs check`. Ese `check` lo ejecutó quien escribió las
listas, no el revisor, porque lee las pantallas.

| Lista | Corrección |
|---|---|
| site-contacto | C-01 y C-03 ya no chocan: los datos de contacto salen del brief o van marcados como `[DATO REAL]`, y la dirección de correo también |
| panel-conexion | C-02 vuelve a pedir que se diga cuánto dura el token, con la cifra del brief o un `[DATO REAL]` |
| site-inicio | C-03 pide lo que cuesta con lo que diga el brief o un `[DATO REAL]` |
| site-inicio (brief) | «Qué enseña la pantalla» nombra ahora los guardarraíles del motor y su ejemplo de bloqueo explicado: el mensaje del hook «QUALITY FIRST» en inglés, que es donde salen las líneas «Use the Read tool…». Se comprobó en la pantalla congelada: el bloque va bajo «Cada bloqueo se explica» |

---

## Corrección del 2026-12-01: el punto de vocabulario de los portales

Después de la tercera medición se quitó de las listas de los cuatro portales el punto esencial
«Ningún texto usa vocabulario técnico»:

| Lista | Punto quitado |
|---|---|
| limpias/portal-resumen | C-07 |
| limpias/portal-roadmap | C-07 |
| limpias/portal-proyectos | C-05 |
| anclas/portal-actividad | C-04 |

Era el último punto de cada lista, así que los demás conservan su número.

**Por qué.**
- La frase «sin vocabulario técnico» sale de «Producto y contexto real», que describe lo que quiere
  ser el portal. No está en las «Restricciones» de la pantalla. Se leyó como restricción por la regla
  de «Sale de» de arriba.
- Los datos del propio brief la contradicen: «2/5 ACs», «US-01», «v1.1.0», «Audit Log» o «Admin
  Dashboard» son textos reales de esas pantallas. Una pantalla que enseña los datos de su brief no
  podía cumplir el punto.
- La primera pasada ya lo dejó como duda abierta, y se dejó al criterio del revisor. El revisor lo
  marcó «no cumple» en las tres limpias y en el ancla.

Las cuatro listas pasan `checklist.mjs check` y el conjunto pasa `golden.mjs check`. La relectura de la
tercera medición con estas listas está en `mediciones/2026-12-01-claude-opus-5-5-lista-corregida/`.
