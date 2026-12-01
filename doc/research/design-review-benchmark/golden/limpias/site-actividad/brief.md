# Brief: Actividad (specbox.build, modo Inform)

## Producto y contexto real

SpecBox es un sistema de desarrollo con agentes de código: de cada funcionalidad guarda la especificación, los criterios de aceptación y la prueba de que se cumplen. `specbox.build` es su web pública. La leen personas que desarrollan con agentes y quieren saber qué hace el producto y si pueden fiarse de lo que cuenta.

## Quién la usa y para qué

Alguien que evalúa SpecBox y desconfía de las cifras de marketing. Quiere ver cuánto se construye de verdad con el producto y cómo se mide cada número.

Preguntas que la pantalla tiene que contestar:

- ¿Cuánto se ha construido con SpecBox y cuánto está terminado?
- ¿Aguanta la velocidad cuando pasa por revisión?
- ¿De cuándo son los datos y cómo se han contado?

## Qué enseña la pantalla

Recuentos agregados de todos los tableros (proyectos, desarrolladores, historias, criterios y casos de uso por estado), el muro con una casilla por caso de uso, el ritmo semanal y la fecha de la foto con su método. Sin datos por persona ni por proyecto.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- Foto del 2026-11-19 18:42 UTC
- 4369 casos de uso. Cada casilla es uno.
- 57
- 35
- 953
- 16.886
- 78 %
- 3400
- 76
- 94
- 799
- Foto del 2026-11-19 18:42 UTC· Datos agregados, sin información personal; los archivados no salen.
- 249
- 253
- 141
- 199
- 188
- 114
- 252
- 258
- 09-28
- 10-05
- 10-12
- 10-19
- 10-26
- 11-02
- 11-09
- 11-16
- Semanas que empiezan el lunes indicado (MM-DD); la última puede seguir en curso. Foto del 2026-11-19 18:42 UTC
- 65,1 % de los casos de uso cerrados, con su evidencia completa y aceptados por una persona.
- casos de uso cerrados desde el 2026-10-04 21:12 UTC
- 1408
- 1312
- 916
- Cuántas instalaciones de la extensión se activan y cuántas siguen a los 30 días.
- © 2026 embed.build — Todos los derechos reservados.

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- SpecBox
- Inicio
- Engine
- Actividad
- Contacto
- EN
- Instalar
- Actividad en producción

**Todo lo que se construye con SpecBox, en cifras.**

- Recuentos agregados de todos los boards del ecosistema, sin datos por persona ni por proyecto. Con su fecha y su método, y también lo que no favorece.
- Foto del 2026-11-19 18:42 UTC
- Cómo medimos cada cifra
- SpecBox se construye con SpecBox

**4369 casos de uso. Cada casilla es uno.**

- Todo lo que hay en los boards del ecosistema: lo hecho, lo que espera revisión, lo que está en marcha y lo que sigue en cola. Sin redondear.
- proyectos
- 57
- desarrolladores
- 35
- historias
- 953
- criterios de aceptación
- 16.886
- casos de uso hechos
- 78 %
- Hechos
- 3400
- En revisión
- 76
- En curso
- 94
- En cola
- 799
- Foto del 2026-11-19 18:42 UTC· Datos agregados, sin información personal; los archivados no salen.
- Velocidad que sobrevive a la revisión

**Casos de uso cerrados, semana a semana.**

- Cada barra son los casos de uso que pasaron a hecho esa semana, en todos los proyectos. Publicamos también las semanas flojas.
- 249
- 253
- 141
- 199
- 188
- 114
- 252
- 258
- 09-28
- 10-05
- 10-12
- 10-19
- 10-26
- 11-02
- 11-09
- 11-16
- Semanas que empiezan el lunes indicado (MM-DD); la última puede seguir en curso. Foto del 2026-11-19 18:42 UTC
- Métrica norte

**65,1 % de los casos de uso cerrados, con su evidencia completa y aceptados por una persona.**

- La cifra que dice si SpecBox cumple lo que promete: no cuánto se cierra, sino cuánto de lo cerrado tiene recibos que lo demuestran y una persona que lo dio por bueno. La publicamos aunque no nos favorezca.
- Cómo se mide
- casos de uso cerrados desde el 2026-10-04 21:12 UTC
- 1408
- con la evidencia completa
- 1312
- aceptados por una persona
- 916
- Método

**Cómo medimos cada cifra.**

- Todo sale de una vista pública de la base de datos de SpecBox Cloud, que cuenta en el momento de la consulta todos los boards native.
- Proyectos, desarrolladores, historias, casos de uso y criterios
- El recuento total en el momento de la consulta, en todos los boards, también los de prueba y los nuestros.
- Estados
- El estado actual de cada caso de uso. Los archivados se cuentan aparte: no salen en el mosaico ni en el porcentaje.
- Ritmo
- Los casos de uso cuyo cierre cae en cada semana (de lunes a domingo, UTC), en las últimas ocho. La última puede estar en curso, y un caso que se reabre cuenta en la semana de su último cierre.
- Métrica norte
- Los casos de uso cerrados desde el 2026-10-04 21:12 UTC, el día que el panel estrenó el botón «Aceptar». Evidencia completa: cada criterio visible está hecho y tiene un recibo que pasa. Aceptado: el owner o un admin del proyecto lo aceptó en el panel; que una sesión verifique un criterio no cuenta, aunque lo firme una persona. Si un criterio se deshace o el caso se reabre, la aceptación se anula sola.
- Personas
- Nunca publicamos nada por persona ni por proyecto: solo agregados.

**Lo que aún no publicamos**

- Nos hemos comprometido a publicar seis métricas que casi nadie publica. Hoy están los recuentos, el ritmo y la métrica norte; estas llegarán cuando las midamos con el mismo cuidado:
- 1
- Cuántas veces bloquean los hooks por sesión y cuántos bloqueos acaban en una corrección útil.
- 2
- El coste en tokens de cada caso de uso y de cada criterio.
- 3
- El tiempo de revisión de cada PR.
- 4
- Cuántas instalaciones de la extensión se activan y cuántas siguen a los 30 días.
- 5
- Cuántos proyectos se abandonan, cuántos llegan a producción y cada cuánto se traspasa el trabajo.

**Que tus agentes demuestren lo que hicieron.**

- Instala la extensión, abre Claude Code y empieza con /discovery. El primer recibo llega con el primer criterio cerrado.
- Instalar extensión VSCode
- Soy agencia o equipo
- O desde la paleta de VSCode:
- ext install EmbedBuild.specbox-engine
- © 2026 embed.build — Todos los derechos reservados.
- by embed.build
- Privacidad
- Privacidad de la app
- GitHub
- LinkedIn
- Seguridad

**Notas sobre esta versión**

- El enlace a LinkedIn del pie apunta a una dirección de ejemplo (`example.com`): se cambió al congelar la pantalla para no publicar el perfil de una persona real.

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Se ve cuánto se ha construido y cuánto está terminado, con los casos de uso por estado | «¿Cuánto se ha construido con SpecBox y cuánto está terminado?» |
| C-02 | 2 | pregunta 2 | sí | El ritmo semanal deja ver si la velocidad aguanta al pasar por revisión | «¿Aguanta la velocidad cuando pasa por revisión?» |
| C-03 | 2 | pregunta 3 | sí | La fecha de la foto y el método de recuento se ven | «¿De cuándo son los datos y cómo se han contado?» |
| C-04 | 1 | pieza | no | Recuentos de proyectos, desarrolladores, historias, criterios y casos de uso por estado | «proyectos, desarrolladores, historias, criterios y casos de uso por estado» |
| C-05 | 1 | pieza | no | El muro tiene una casilla por caso de uso | «el muro con una casilla por caso de uso» |
| C-06 | 1 | restricción | sí | No hay datos por persona ni por proyecto | «Sin datos por persona ni por proyecto.» |
| C-07 | 1 | dato | no | La foto es del 2026-11-19 18:42 UTC | «Foto del 2026-11-19 18:42 UTC» |
