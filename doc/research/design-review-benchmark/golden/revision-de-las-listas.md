# Revisión de las listas de comprobación del conjunto dorado

**Fecha:** 2026-12-01 · **Revisor:** independiente (no escribió las listas)

**Qué se revisó.** Las 14 listas distintas de la sección «Lista de comprobación» de los briefs del
conjunto dorado: las 12 de `limpias/*/brief.md` y las de `anclas/panel-reservas` y
`anclas/portal-actividad`, en la copia de trabajo (sin commit). Las anclas `participantes-con-direccion`,
`participantes-sin-brief` y `participantes-stitch` llevan la misma lista que `limpias/participantes`,
y `propuestas-con-pulido` y `propuestas-sin-brief` la de `limpias/propuestas`: comprobado con `diff`
(la lista y también el texto del brief anterior a ella son idénticos byte a byte). Se revisan una vez,
en las secciones 5 y 9.

**Cómo.** Solo con el brief y dos referencias, sin abrir ninguna pantalla, captura ni `reglas.json`:

- Del brief se leyó la parte anterior a «## La pantalla, parte por parte» (cuando existe) y la lista.
  «Parte por parte» describe la pantalla y no cuenta como fuente.
- Reglas de la lista: `.claude/skills/design-review/reference/brief.md`, «La lista de comprobación» (y
  «Reglas de los datos», que pide datos reales o marcados como `[DATO REAL: …]`).
- Criterios: `.claude/skills/design-review/reference/rubric.md`, «Los 8 criterios»; también se miró
  «Puntos fijos» para no pedir lo que ya cubren (F-01 ancho, F-15 cifras del brief…).
- Cada frase se buscó literal en la parte previa del brief con un script propio, que dice en qué
  sección y en qué número de lista aparece. Además se pasó
  `node .claude/skills/design-review/scripts/checklist.mjs check` a los 19 briefs: los 19 pasan.

**Lectura de «Sale de».** `restricción` se acepta para frases de «Producto y contexto real» u otras
secciones que dicen lo que el sistema o la pantalla no hace: brief.md lo admite («lo que el sistema NO
hace»). `pieza` sin número vale cuando el brief cuenta sus piezas en prosa («Qué enseña la pantalla»).

**Resultado general.** Las 100 frases de las 14 listas están en el brief y en la parte que dice su
«Sale de», salvo dos etiquetas mal puestas (participantes C-04, propuestas C-04). Cuatro frases
coinciden solo sin las marcas `**` del brief (participantes C-08; propuestas C-05, C-06 y C-10);
`checklist.mjs` las da por buenas y no hace falta tocarlas. Todas las preguntas tienen al menos un
punto. Los problemas reales son: dos preguntas marcadas como no esenciales; ocho comprobaciones que
piden algo que el brief no pide (un sitio, un desglose, un ejemplo convertido en exigencia) o un dato
que no da; dos juicios en lugar de algo visible; un punto duplicado, y, en los dos briefs de página
HTML (participantes y propuestas), restricciones y piezas que ninguna lista ni ningún punto fijo cubren.

---

## 1. limpias/panel-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué ha pasado hoy y esta semana?» | Sí, pregunta 1 | Sí | «Arriba, sin buscar» traduce el «en segundos» del criterio 2. |
| C-02 | «¿Quién hizo qué, y en qué caso de uso?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué proyecto se mueve más?» | Sí, pregunta 3 | Sí | **Esencial «no» en una pregunta que la pantalla «tiene que contestar»**: sin ella incumple el brief. Pasar a «sí», como en las otras 12 listas. Si se dejó en «no» porque los datos de demostración solo tienen un proyecto, decirlo en el punto. |
| C-04 | «eventos de hoy, de la semana y personas activas» | Sí, «Qué enseña la pantalla» | En parte | El brief no da ninguna cifra para esos recuentos. Añadir que cuadran con los eventos de la lista («Cifras que cuadran») o van marcados `[DATO REAL]`; si no, el punto empuja a inventar cifras que F-15 castiga. |
| C-05 | «los filtros por proyecto, persona, acción y fechas» | Sí, «Qué enseña la pantalla» | Sí | Criterio 6 por ser controles: coherente con el resto de listas. |
| C-06 | «la lista de eventos agrupada por día» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «Foto a las 21:36» | Sí, datos | Sí | — |

**Falta:** nada.

## 2. limpias/panel-adopcion

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánta gente usa SpecBox y con qué frecuencia?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Dónde se cae la gente entre visitar la web, instalar y usar?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué versiones del engine están en uso?» | Sí, pregunta 3 | Sí | — |
| C-04 | «cada una con su cifra principal, su gráfico y de dónde sale el dato» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «para los periodos de 7, 30 y 90 días» | Sí, «Qué enseña la pantalla» | Sí, con interpretación | «Se puede elegir» interpreta la frase; lo sostienen las tres etiquetas de los datos («7 días», «30 días», «90 días») y un solo rango de fechas. Aceptable. |
| C-06 | «23 instalaciones activas» | Sí, datos | Sí | — |
| C-07 | «Del 13 oct 2026 al 11 nov 2026, en hora UTC.» | Sí, datos | Sí | — |

**Falta:** nada esencial. Opcional: la regla de la leyenda de cohortes «Menos de 10 instalaciones: el
número, sin color», que una pantalla puede saltarse coloreando cohortes de 1 a 4 instalaciones como si
fueran porcentajes. Fuera de la lista: en los datos, «9 noven curso» parece «9 nov» y «en curso» pegados;
conviene limpiarlo en el brief.

## 3. limpias/panel-conexion

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué pasa cuando inicio sesión desde mi ordenador?» | Sí, pregunta 1 | Sí | **«Se entiende» es un juicio**, no algo que se ve en una captura (brief.md). Propuesta: «El recorrido de inicio de sesión se ve en pasos, del dispositivo al tablero». |
| C-02 | «¿Dónde se guarda el token y cuánto dura?» | Sí, pregunta 2 | En parte | **El brief no dice cuánto dura el token** (ni en el texto ni en los datos). Dónde sí: «Token en el almacén seguro». Añadir: «la duración no lleva una cifra que no esté en el brief; si hace falta, va marcada `[DATO REAL: duración del token]`». Si no, un punto esencial y F-15 se contradicen. |
| C-03 | «¿Qué formas hay de conectarse?» | Sí, pregunta 3 | Sí | «Las dos» sale de «las dos formas de conectarse» («Qué enseña la pantalla»). |
| C-04 | «Una entrada corta» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «los cuatro pasos numerados» | Sí, «Qué enseña la pantalla» | Sí | Los nombres de los pasos salen de la misma frase y de los datos. |
| C-06 | «Enlace a la versión en inglés.» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «sin pedirle que copie ningún token» | Sí, «Producto y contexto real» (lo que el sistema no hace) | Sí | — |

**Falta:** nada.

## 4. limpias/panel-proyecto

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto del proyecto está hecho?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Qué historias y casos de uso están en curso, en revisión o en cola?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Hay alguna sesión trabajando ahora y qué ha pasado hace poco?» | Sí, pregunta 3 | Sí | Cubre también la pieza «la sesión en vivo y la actividad reciente». |
| C-04 | «El avance por criterios de aceptación con sus recuentos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el árbol de historias con sus casos de uso y filtros por estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «64 %» | Sí, datos | Sí | La comprobación añade US-12, US-13 y US-14 con 2/2, 0/2 y 0/1 UC: todo está en los datos. |

**Falta:** nada.

## 5. limpias/participantes (y anclas participantes-con-direccion, participantes-sin-brief, participantes-stitch)

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Quién falta por pasar la verificación de moto o de equipo, y en qué box está?» | Sí, pregunta 1 | Sí | «En la lista» sale de la pieza 3, cuya fila lleva el box y las dos verificaciones. |
| C-02 | «¿Quién tiene algo que resolver en oficina antes de salir a pista?» | Sí, pregunta 2 | No del todo | **Pide los avisos «en la fila de cada participante», y el brief no lo pide**: la fila de la pieza 3 no lleva avisos y la pieza 4 los pone en el panel de detalle. Una pantalla con un bloque «Pendiente en oficina» respondería a la pregunta y fallaría este punto esencial. Propuesta: «Quién tiene un aviso de oficina se ve sin abrir su ficha (en la lista o en un bloque propio), con el aviso». |
| C-03 | «¿Cómo va cada categoría?» | Sí, pregunta 3 | Sí | — |
| C-04 | «129 participantes, de los que 104 están verificados (81 %)» | **Está, pero en la pieza 2**, no en «Datos reales de ejemplo» | Sí | «Sale de» debe ser `pieza 2`; así la pieza 2 tiene su punto. Las cifras cuadran: la tabla suma 129 participantes y 25 pendientes (129 − 25 = 104). |
| C-05 | «buscador por piloto, dorsal o equipo» | Sí, pieza 1 | Sí | — |
| C-06 | «con búsqueda, filtro por categoría y por pendiente y orden por dorsal» | Sí, pieza 3 | Sí | — |
| C-07 | «con dorsal, piloto, categoría, moto, equipo, box, licencia y el estado de verificación de moto y de equipo» | Sí, pieza 3 | Sí | No comprueba el volumen que la misma pieza pide: «Se ven al menos las 8 filas de ejemplo». Añadirlo aquí. |
| C-08 | «Panel de detalle del participante seleccionado» | Sí, pieza 4 (sin las marcas `**` del brief; `checklist.mjs` la acepta) | Sí | — |
| C-09 | «3 de 132, cada una con su motivo» | Sí, pieza 5 | Sí | — |
| C-10 | «lista vacía (ningún participante coincide con la búsqueda o el filtro), carga (skeleton) y un error inline» | Sí, pieza 6 | Casi | «Un error inline al importar» convierte en exigencia el ejemplo del brief («por ejemplo, fallo al importar el Excel»). Escribir «un error inline (por ejemplo, al importar)». |
| C-11 | «La inscripción y el pago no pasan por PaddockManager» | Sí, «Producto y contexto real» (lo que el sistema no hace) | Sí | — |
| C-12 | «No es una landing: es una herramienta de trabajo durante la carrera.» | Sí, «Quién la usa y para qué» | Sí | — |

**Falta:** la restricción «**Modo claro**. Idioma: español de España. Fechas y horas en formato
español.» (Restricciones técnicas). Ningún punto ni punto fijo la cubre y una pantalla puede saltársela
(modo oscuro, «May 8»). Propuesta de punto: restricción, criterio 1, esencial (el brief la pone en
negrita): «La pantalla va en modo claro, en español de España y con fechas y horas en formato español
(8 may 08:15)». Y el volumen de 8 filas, en C-07.

## 6. limpias/portal-proyectos

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Tengo algo pendiente de contestar o de decidir?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿En qué estado está cada uno de mis proyectos?» | Sí, pregunta 2 | Sí | — |
| C-03 | «sus preguntas y decisiones pendientes y la fecha del último movimiento» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-04 | «Tienes 3 acciones pendientes» | Sí, datos | En parte | **El brief no dice que el aviso desglose 1 pregunta y 2 decisiones**: esos datos pueden ir en la tarjeta del proyecto («una tarjeta por proyecto con … sus preguntas y decisiones pendientes»). Propuesta: «El aviso dice 3 acciones pendientes, que cuadran con 1 pregunta y 2 decisiones pendientes». |
| C-05 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | «v1.1.0» viene de los datos del brief; conviene decir que no cuenta como vocabulario técnico. |

**Falta:** nada.

## 7. limpias/portal-resumen

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto del proyecto está hecho?» | Sí, pregunta 1 | Sí | «De un vistazo» es palabra del brief; más comprobable con la cifra: «el 40 % se ve arriba». |
| C-02 | «¿Hay preguntas o decisiones que esperan mi respuesta?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Qué es lo último que ha pasado?» | Sí, pregunta 3 | Sí | **Esencial «no» en una pregunta que la pantalla «tiene que contestar»**. Pasar a «sí». |
| C-04 | «El avance del proyecto con sus partidas y sus criterios cumplidos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «Las pestañas llevan al roadmap, la actividad, los miembros y la configuración.» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «2/5 ACs» | Sí, datos | Sí | Bien resuelto: la comprobación dice «criterios» y no «ACs», que chocaría con C-07. 2/5 = 40 %, cuadra. |
| C-07 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | — |

**Falta:** nada.

## 8. limpias/portal-roadmap

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué partes del proyecto están en marcha, hechas o pendientes?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Cuánto falta de cada una y para cuándo es su objetivo?» | Sí, pregunta 2 | En parte | **Pide un objetivo para cada parte y el brief solo da uno** («Objetivo 30 nov 2026»; la parte de 0 de 1 criterios no tiene fecha). Tal como está, el punto esencial empuja a inventar una fecha o falla a una pantalla fiel. Propuesta: «Cada parte enseña cuánto le falta (2 de 4, 0 de 1) y su objetivo cuando lo tiene (30 nov 2026), sin fechas que no estén en el brief». |
| C-03 | «¿Qué partidas se han cobrado y cuáles no?» | Sí, pregunta 3 | Sí | — |
| C-04 | «el avance por historia agrupado por fases con su objetivo y su estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «las especificaciones con sus criterios» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Objetivo 30 nov 2026» | Sí, datos | Sí | «2 de 5 criterios» también está en los datos. |
| C-07 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | Los datos traen «US-01», «US-02» y «criterios de aceptacion»; conviene decir si esos identificadores cuentan o no. |

**Falta:** nada.

## 9. limpias/propuestas (y anclas propuestas-con-pulido, propuestas-sin-brief)

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué gano frente a mandar un PDF?» | Sí, pregunta 1 | Sí | «Saber qué se lee y si se acepta» sale del brief («no sabe si se leen», lectura por sección, aceptación). |
| C-02 | «¿Qué ve mi cliente y qué tiene que hacer?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Cómo empiezo y qué me cuesta?» | Sí, pregunta 3 | Sí | — |
| C-04 | «Nada de testimonios ni logos de clientes inventados.» | **Está, pero en «Datos de ejemplo»**, no en las restricciones | Sí | «Sale de» debe ser `dato`. Precios y clientes salen de «no hay precios ni clientes externos» («Producto y contexto real»); vale porque la comprobación puede apoyarse en el resto del brief. |
| C-05 | «Primera pantalla con la propuesta de valor y la llamada a la acción principal» | Sí, pieza 2 (sin las marcas `**`; `checklist.mjs` la acepta) | Sí | «Pedir acceso anticipado» como llamada principal sale de la pieza 1 y del contexto. |
| C-06 | «Cómo funciona, en tres pasos» | Sí, pieza 3 (sin las marcas `**`) | Sí | — |
| C-07 | «aperturas, lectura por sección, aceptación» | Sí, pieza 4 | Sí | — |
| C-08 | «abierta 3 veces, 9 min de lectura, se frenó 4 min 35 s en Inversión» | Sí, datos | Sí | — |
| C-09 | «la propuesta en el móvil, sin registro, con el PIN» | Sí, pieza 5 | Sí | — |
| C-10 | «Preguntas frecuentes, cuatro como mínimo» | Sí, pieza 6 (sin las marcas `**`) | Sí | — |
| C-11 | «nombre, email y a qué te dedicas» | Sí, pieza 7 | Sí | La etiqueta en cada campo sale de las restricciones técnicas. |
| C-12 | «enviado, error de email no válido y error de envío con reintento» | Sí, pieza 7 | Sí | — |

**Falta:**

- La **pieza 1** («Cabecera con el nombre del producto y el acceso a «Pedir acceso anticipado»») no
  tiene punto, y la regla pide uno por pieza. No esencial.
- «**Modo claro**. Idioma: español de España. Moneda en euros y fechas en formato español.» Como en
  participantes: ningún punto ni punto fijo lo cubre. Esencial.
- «Sin imágenes externas ni fotos de stock: ilustraciones y maquetas en HTML, CSS o SVG.» C-07 solo lo
  pide para el panel; una landing suele meter una foto de stock en la primera pantalla. Restricción,
  criterio 1.

## 10. limpias/site-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Cuánto se ha construido con SpecBox y cuánto está terminado?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Aguanta la velocidad cuando pasa por revisión?» | Sí, pregunta 2 | Sí | «Deja ver si aguanta» es algo abstracto, pero el brief no da más (no dice qué series lleva el ritmo semanal). Aceptable. |
| C-03 | «¿De cuándo son los datos y cómo se han contado?» | Sí, pregunta 3 | Sí | — |
| C-04 | «proyectos, desarrolladores, historias, criterios y casos de uso por estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el muro con una casilla por caso de uso» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Sin datos por persona ni por proyecto.» | Sí, «Qué enseña la pantalla» (lo que la pantalla no hace) | Sí | — |
| C-07 | «Foto del 2026-11-19 18:42 UTC» | Sí, datos | Sí | — |

**Falta:** nada.

## 11. limpias/site-contacto

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿A quién escribo y quién me va a contestar?» | Sí, pregunta 1 | En parte | **El brief no dice quién contesta ni da la dirección de correo** (los datos solo traen el pie). Añadir que la respuesta sale del brief o va marcada `[DATO REAL: quién contesta]`. Lo mismo vale para la dirección de C-03. |
| C-02 | «¿Por dónde aviso de un fallo, de un problema de seguridad o de otra cosa?» | Sí, pregunta 2 | Sí | — |
| C-03 | «la dirección de correo como acción principal con una línea que dice qué contar» | Sí, «Qué enseña la pantalla» | Sí | Esencial bien puesto: cubre «qué contar en el primer mensaje» de «Quién la usa». |
| C-04 | «issues de GitHub, política de seguridad y LinkedIn» | Sí, «Qué enseña la pantalla» | Sí | La comprobación no nombra los tres canales; la frase sí. Mejor nombrarlos. |
| C-05 | «Un titular corto» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «Cabecera y pie comunes del site.» | Sí, «Qué enseña la pantalla» | Sí | — |

**Falta:** nada.

## 12. limpias/site-inicio

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué hace SpecBox que no haga mi agente solo?» | Sí, pregunta 1 | Sí | **«Se entiende» es un juicio.** Propuesta, con lo que dice el brief: «Arriba se dice lo que SpecBox añade al agente: guarda la especificación, los criterios de aceptación y la prueba de que se cumplen». |
| C-02 | «¿Cómo es una entrega real, paso a paso?» | Sí, pregunta 2 | Sí | — |
| C-03 | «¿Cómo lo instalo y qué cuesta?» | Sí, pregunta 3 | En parte | **El brief no da ningún precio**; solo «Licencia FSL-1.1-ALv2». Añadir que lo que cuesta sale de ahí o va marcado `[DATO REAL]`, sin cifra inventada. |
| C-04 | «de la spec a la evidencia» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «el muro de casos de uso con sus recuentos» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-06 | «las llamadas a instalar la extensión y a ver el código» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-07 | «3/3 criterios con recibo» | Sí, datos | Sí | «UC-5301» también está en los datos. |

**Falta:** nada. Fuera de la lista: los datos traen «1. Use the Read tool to read this file», «2.
Understand what's already there» y «3. Then make your changes», que no son datos del producto (parecen
un mensaje de herramienta que se coló al extraerlos). Como «datos reales», harían pasar ese texto por F-15:
conviene quitarlos del brief.

## 13. anclas/panel-reservas

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Quién trabaja en qué ahora mismo?» | Sí, pregunta 1 | Sí | — |
| C-02 | «¿Qué reservas llevan más de un día sin moverse?» | Sí, pregunta 2 | Sí | «Sin leer cada fecha» es comprobable en la captura; lo sostiene «Colgadas (>24h)». |
| C-03 | «la persona, el caso de uso, su historia, su rama y desde cuándo» | Sí, «Qué enseña la pantalla» | Sí | Los datos no traen historias ni ramas; no son cifras, así que el punto puede pedirlas. |
| C-04 | «la acción de liberar una reserva» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «Colgadas (>24h)» | Sí, datos | Sí | — |

**Falta:** nada.

## 14. anclas/portal-actividad

| Punto | Frase del brief | ¿Está en el brief y en su parte? | ¿Se sigue de la frase? | Observación |
|---|---|---|---|---|
| C-01 | «¿Qué ha pasado en mi proyecto desde la última vez que entré?» | Sí, pregunta 1 | En parte | **Comprueba lo mismo que C-04** (el orden del más reciente al más antiguo), así que el orden cuenta dos veces y la pregunta 1 no tiene comprobación propia. Propuesta: «Lo más reciente (30 sept) se ve lo primero, con su fecha, sin bajar». |
| C-02 | «¿Quién lo ha hecho y cuándo?» | Sí, pregunta 2 | Sí | — |
| C-03 | «avisos del equipo, preguntas, decisiones y cambios de estado» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-04 | «del más reciente al más antiguo» | Sí, «Qué enseña la pantalla» | Sí | — |
| C-05 | «sin vocabulario técnico» | Sí, «Producto y contexto real» | Sí | — |

**Falta:** nada.

---

## Resumen: lo que hay que corregir

Cambian el veredicto (un punto esencial que no está bien definido):

- `limpias/panel-actividad/brief.md` C-03: Esencial «no» → «sí» (es una de las tres preguntas).
- `limpias/portal-resumen/brief.md` C-03: Esencial «no» → «sí» (es una de las tres preguntas).
- `limpias/participantes/brief.md` (y las 3 anclas participantes-*) C-02: quitar «en la fila de cada participante»; el brief no dice dónde van los avisos.
- `limpias/portal-roadmap/brief.md` C-02: el objetivo, «cuando lo tiene»; el brief solo da uno (30 nov 2026).
- `limpias/panel-conexion/brief.md` C-02: el brief no da la duración del token; sin cifra inventada, o marcada `[DATO REAL]`.
- `limpias/site-contacto/brief.md` C-01: el brief no dice quién contesta ni da la dirección; vale un `[DATO REAL]`.
- `limpias/site-inicio/brief.md` C-03: el brief no da precio, solo la licencia FSL-1.1-ALv2; sin cifra inventada.

Faltan puntos:

- `limpias/participantes/brief.md` (y anclas): añadir la restricción «Modo claro», español de España y fechas en formato español (esencial).
- `limpias/participantes/brief.md` (y anclas) C-07: añadir «Se ven al menos las 8 filas de ejemplo».
- `limpias/propuestas/brief.md` (y anclas): añadir la restricción «Modo claro», español de España, euros y fechas en formato español (esencial).
- `limpias/propuestas/brief.md` (y anclas): añadir «Sin imágenes externas ni fotos de stock».
- `limpias/propuestas/brief.md` (y anclas): añadir un punto para la pieza 1, la cabecera con «Pedir acceso anticipado» (no esencial).

Reescribir la comprobación:

- `limpias/panel-conexion/brief.md` C-01: «Se entiende» es un juicio; que diga lo que se ve (los pasos del dispositivo al tablero).
- `limpias/site-inicio/brief.md` C-01: «Se entiende» es un juicio; que diga lo que SpecBox añade (spec, criterios y prueba).
- `limpias/panel-actividad/brief.md` C-04: el brief no da cifras de los recuentos; que cuadren con los eventos o vayan marcados.
- `limpias/portal-proyectos/brief.md` C-04: el aviso no tiene por qué desglosar 1 pregunta y 2 decisiones; basta con que cuadren.
- `limpias/participantes/brief.md` (y anclas) C-10: el error «al importar» es un ejemplo, no una exigencia.
- `anclas/portal-actividad/brief.md` C-01: duplica C-04; que compruebe que lo más reciente se ve lo primero, con su fecha.

Etiquetas de «Sale de»:

- `limpias/participantes/brief.md` (y anclas) C-04: `dato` → `pieza 2` (la frase está en la pieza 2).
- `limpias/propuestas/brief.md` (y anclas) C-04: `restricción` → `dato` (la frase está en «Datos de ejemplo»).

Opcional, sin cambiar el veredicto: la leyenda de cohortes «Menos de 10 instalaciones: el número, sin
color» en panel-adopcion; nombrar los tres canales en la comprobación de site-contacto C-04; aclarar en
los portales si «v1.1.0», «US-01» o «ACs» de los datos cuentan como vocabulario técnico. Fuera de las
listas, limpiar en los briefs «9 noven curso» (panel-adopcion) y las tres líneas «Use the Read tool…»
(site-inicio).

## Correcciones aplicadas (antes de la PR)

Quien escribió las listas aplicó las correcciones de arriba, a partir del brief y sin abrir la pantalla.
Las de `participantes` y `propuestas` van también en sus anclas. Después, las 19 listas pasan
`checklist.mjs check` y el conjunto pasa `golden.mjs check`.

| Lista | Corrección |
|---|---|
| panel-actividad | C-03 pasa a esencial (es una de las tres preguntas). C-04 ya no pide cifras: los recuentos del periodo cuadran con los eventos de la lista |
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
