# Brief: Mis proyectos (SpecBox Projects, modo Operate)

## Producto y contexto real

SpecBox Projects es el portal de negocio: la persona que paga un proyecto sigue desde ahí su avance, contesta preguntas y vota decisiones, sin vocabulario técnico. Los datos de esta pantalla son de demostración: Ana Auditoría, propietaria, con los proyectos «Reforma de la sede» y «App de reservas».

## Quién la usa y para qué

La persona que paga uno o varios proyectos. Entra cada pocos días para ver si alguien espera algo de ella.

Preguntas que la pantalla tiene que contestar:

- ¿Tengo algo pendiente de contestar o de decidir?
- ¿En qué estado está cada uno de mis proyectos?

## Qué enseña la pantalla

El aviso con el número de acciones pendientes y una tarjeta por proyecto con su estado, sus preguntas y decisiones pendientes y la fecha del último movimiento.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- v1.1.0
- Tienes 3 acciones pendientes
- 1 pregunta para ti
- 2 decisiones pendientes
- 30 sept
- 0 preguntas
- 0 decisiones

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- Embed Projects
- v1.1.0
- Inbox
- 3

**Mis proyectos**

- ADMINISTRACIÓN
- Admin Dashboard
- Usuarios
- Proyectos
- Audit Log
- A
- Ana Auditoría
- Propietario

**Mis proyectos**

- Vista general de tus proyectos y acciones pendientes
- Tienes 3 acciones pendientes
- VER TODAS

**Reforma de la sede**

- Obra y mudanza de la oficina central.
- Activo
- 1 pregunta para ti
- 2 decisiones pendientes
- 30 sept

**App de reservas**

- En pausa
- 0 preguntas
- 0 decisiones
- 30 sept

**A 390 px**

Lo que enseña la disposición estrecha, entera: cambia de navegación y de forma en algunos sitios, y trae datos y controles propios (estados de cada fila, recuentos, pestañas).

**Mis proyectos**

- Vista general de tus proyectos y acciones pendientes
- Tienes 3 acciones pendientes
- VER TODAS

**Reforma de la sede**

- Obra y mudanza de la oficina central.
- Activo
- 1 pregunta para ti
- 2 decisiones pendientes
- 30 sept

**App de reservas**

- En pausa
- 0 preguntas
- 0 decisiones
- 30 sept
- Inicio
- Inbox3
- Admin
- Usuarios
- Proyectos
- Perfil

**Notas sobre esta versión**

- En esta versión (1.1.0, compilación de diseño del 2026-10-25) el portal se presenta como «Embed Projects» en su marca, su título y sus metas: es el nombre que tenía entonces. «SpecBox Projects» es el mismo producto.
- La cuenta de la demostración tiene permisos de administración, así que la navegación enseña también la sección «Administración» (y, en el móvil, las pestañas «Admin» y «Usuarios») y la bandeja «Inbox» con sus mensajes sin leer.

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Lo pendiente de contestar o de decidir se ve arriba, con su número | «¿Tengo algo pendiente de contestar o de decidir?» |
| C-02 | 2 | pregunta 2 | sí | Cada proyecto tiene su tarjeta con su estado | «¿En qué estado está cada uno de mis proyectos?» |
| C-03 | 1 | pieza | no | Cada tarjeta enseña sus preguntas y decisiones pendientes y la fecha del último movimiento | «sus preguntas y decisiones pendientes y la fecha del último movimiento» |
| C-04 | 1 | dato | no | El aviso dice 3 acciones pendientes, y la cifra cuadra con las preguntas y decisiones de las tarjetas | «Tienes 3 acciones pendientes» |
| C-05 | 1 | restricción | sí | Ningún texto usa vocabulario técnico | «sin vocabulario técnico» |
