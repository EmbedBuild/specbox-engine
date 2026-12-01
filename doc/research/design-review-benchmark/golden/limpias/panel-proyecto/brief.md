# Brief: Detalle de un proyecto (SpecBox Cloud, modo Operate)

## Producto y contexto real

SpecBox Cloud es el panel web de SpecBox: enseña, de cada proyecto, sus historias, sus casos de uso y sus criterios de aceptación, quién tiene reservado cada caso y qué ha pasado en el equipo. Lo usa quien desarrolla con agentes y quien coordina al equipo. Los datos de esta pantalla son de demostración: el proyecto «Portal de clientes» de la organización «Acme», con tres personas (Ana, Tina y Leo).

## Quién la usa y para qué

Quien coordina el proyecto, varias veces al día. Abre esta pantalla para saber cómo va y qué mirar ahora.

Preguntas que la pantalla tiene que contestar:

- ¿Cuánto del proyecto está hecho?
- ¿Qué historias y casos de uso están en curso, en revisión o en cola?
- ¿Hay alguna sesión trabajando ahora y qué ha pasado hace poco?

## Qué enseña la pantalla

El avance por criterios de aceptación con sus recuentos, el árbol de historias con sus casos de uso y filtros por estado, la sesión en vivo y la actividad reciente del proyecto.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- Equipo (2)
- 64 %
- 1/3
- 2/5
- 7/11
- US-12
- 2/2 UC
- US-13
- 0/2 UC
- US-14
- 0/1 UC
- hace 1 h
- UC-1302
- hace 5 h
- hace 9 h
- UC-1301
- hace 1 d
- UC-1202
- hace 2 d
- UC-1401

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- SpecBox
- Dashboard
- Proyectos
- Reservas
- Actividad
- Equipo
- Glosario
- SUPERADMIN
- Adopción
- Registro de SuperAdmin
- Settings
- T
- Tina
- SuperAdmin
- Colapsar
- Proyectos
- ›

**Portal de clientes**

- Actualizado ahora
- Qué es «En vivo»
- Actualizar
- Equipo (2)
- Acme
- Buscar…
- ⌘K

**Portal de clientes**

- Pedidos, facturas e incidencias
- El portal donde cada cliente consulta sus pedidos, sus facturas y el estado de sus incidencias.
- ·
- Acme/portal-clientes
- 64 %
- de los criterios de aceptación hechos
- Qué es «Progreso (% de AC)»
- US
- 1/3
- UC
- 2/5
- AC
- 7/11
- Todos
- 5
- Backlog
- 1
- En curso
- 1
- Revisión
- 1
- Hecho
- 2
- Qué es «Estados del trabajo»
- ORDEN
- Qué es «Orden del árbol»
- Actividad
- Recientes
- Board
- US-12
- El cliente consulta sus pedidos
- 2/2 UC
- US-13
- El cliente descarga sus facturas
- 0/2 UC
- US-14
- El cliente abre una incidencia
- 0/1 UC

**SESIÓN**

- Ninguna sesión trabajando ahora

**ACTIVIDAD RECIENTE**

- Qué es «Actividad»
- hace 1 h
- Ana
- verificó
- US-13
- ›
- UC-1302
- Estado: hecho
- Aviso de factura nueva por correo
- hace 5 h
- Ana
- reservó
- US-13
- ›
- UC-1302
- Estado: reservada
- Aviso de factura nueva por correo
- hace 9 h
- Tina
- actualizó
- US-13
- ›
- UC-1301
- Estado: en curso
- Facturas por año
- hace 1 d
- Tina
- reservó
- US-13
- ›
- UC-1301
- Estado: reservada
- Facturas por año
- hace 1 d
- Leo
- completó
- US-12
- ›
- UC-1202
- Estado: hecho
- Detalle de un pedido
- hace 2 d
- Leo
- reservó
- US-14
- ›
- UC-1401
- Estado: reservada
- Formulario de incidencia
- SpecBox Cloud
- Native Backend · Postgres

**A 390 px**

Lo que enseña la disposición estrecha, entera: cambia de navegación y de forma en algunos sitios, y trae datos y controles propios (estados de cada fila, recuentos, pestañas).

**Portal de clientes**

- Pedidos, facturas e incidencias
- 64 %
- de los criterios de aceptación hechos
- Qué es «Progreso (% de AC)»
- US
- 1/3
- UC
- 2/5
- AC
- 7/11

**SESIÓN**

- Ninguna sesión trabajando ahora
- Todos
- 5
- Backlog
- 1
- En curso
- 1
- Revisión
- 1
- Hecho
- 2
- Qué es «Estados del trabajo»
- ORDEN
- Qué es «Orden del árbol»
- Actividad
- Recientes
- Board
- US-12
- hecho
- El cliente consulta sus pedidos
- 2/2 UC
- US-13
- en curso
- El cliente descarga sus facturas
- 0/2 UC
- US-14
- backlog
- El cliente abre una incidencia
- 0/1 UC

**ACTIVIDAD RECIENTE**

- 6 eventos
- Qué es «Actividad»
- Dashboard
- Proyectos
- Actividad
- Reservas
- Más

**Notas sobre esta versión**

- En el móvil, la cabecera de la actividad del proyecto dice cuántos eventos enseña: «6 eventos».
- El campo de filtro del árbol tiene como texto de ejemplo «US-01, UC-134, título…», y el de búsqueda de la cabecera, «Buscar».

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | El avance del proyecto se ve arriba con su porcentaje | «¿Cuánto del proyecto está hecho?» |
| C-02 | 2 | pregunta 2 | sí | Las historias y sus casos de uso se distinguen por estado: en curso, en revisión o en cola | «¿Qué historias y casos de uso están en curso, en revisión o en cola?» |
| C-03 | 2 | pregunta 3 | sí | Se ve si hay una sesión trabajando ahora y la actividad reciente | «¿Hay alguna sesión trabajando ahora y qué ha pasado hace poco?» |
| C-04 | 2 | pieza | no | El avance va por criterios de aceptación, con sus recuentos | «El avance por criterios de aceptación con sus recuentos» |
| C-05 | 6 | pieza | no | El árbol de historias tiene filtros por estado | «el árbol de historias con sus casos de uso y filtros por estado» |
| C-06 | 1 | dato | no | El avance es del 64 % y las historias US-12, US-13 y US-14 llevan 2/2, 0/2 y 0/1 UC | «64 %» |
