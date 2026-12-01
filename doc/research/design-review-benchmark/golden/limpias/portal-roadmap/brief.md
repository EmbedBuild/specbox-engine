# Brief: Roadmap de un proyecto (SpecBox Projects, modo Inform)

## Producto y contexto real

SpecBox Projects es el portal de negocio: la persona que paga un proyecto sigue desde ahí su avance, contesta preguntas y vota decisiones, sin vocabulario técnico. Los datos de esta pantalla son de demostración: Ana Auditoría, propietaria, con los proyectos «Reforma de la sede» y «App de reservas».

## Quién la usa y para qué

La persona que paga el proyecto «Reforma de la sede». Quiere ver qué se entrega, en qué orden y qué partidas se han cobrado.

Preguntas que la pantalla tiene que contestar:

- ¿Qué partes del proyecto están en marcha, hechas o pendientes?
- ¿Cuánto falta de cada una y para cuándo es su objetivo?
- ¿Qué partidas se han cobrado y cuáles no?

## Qué enseña la pantalla

El avance general, el avance por historia agrupado por fases con su objetivo y su estado, las especificaciones con sus criterios y las partidas económicas con su importe y su estado.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- v1.1.0
- 40%
- Progreso general del proyecto — 2 de 5 criterios de aceptacion
- 2 de 4 criterios · 50 %
- Objetivo 30 nov 2026
- 2 de 4 hechos
- 0 de 1 criterios · 0 %
- 0 de 1 hechos
- US-01
- 2/4
- US-02
- 0/1
- 4800 €
- 12.500 €

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- Embed Projects
- v1.1.0
- Inbox
- 3
- Mis proyectos
- ADMINISTRACIÓN
- Admin Dashboard
- Usuarios
- Proyectos
- Audit Log
- A
- Ana Auditoría
- Propietario
- Mis proyectos
- ACTIVO

**Reforma de la sede**

- Obra y mudanza de la oficina central.
- Resumen
- Roadmap
- Actividad
- Miembros
- Configuracion
- 40%
- Progreso general del proyecto — 2 de 5 criterios de aceptacion

**Avance por historia**

- Planta baja
- Qué es «Planta baja»
- 2 de 4 criterios · 50 %
- Objetivo 30 nov 2026
- En marcha
- La planta baja lista para trabajar
- 2 de 4 hechos
- En marcha
- Licencias
- Qué es «Licencias»
- Sin criterios
- —
- Pendiente
- Todavía no tiene historias.
- Sin épica
- 0 de 1 criterios · 0 %
- Pendiente
- Ajustes de la entrega
- 0 de 1 hechos
- Pendiente

**Especificaciones**

- US-01
- La planta baja lista para trabajar
- 2/4
- En marcha
- US-02
- Ajustes de la entrega
- 0/1
- Pendiente
- Proyecto y licencias
- 4800 €
- Cobrada
- Obra de la planta baja
- 12.500 €
- Pendiente
- Cubre Planta baja
- 2 de 4 criterios · 50 %

**A 390 px**

Lo que enseña la disposición estrecha, entera: cambia de navegación y de forma en algunos sitios, y trae datos y controles propios (estados de cada fila, recuentos, pestañas).

- Mis proyectos
- ACTIVO

**Reforma de la sede**

- Obra y mudanza de la oficina central.
- Resumen
- Roadmap
- Actividad
- Miembros
- Configuracion
- 40%
- Progreso general del proyecto — 2 de 5 criterios de aceptacion

**Avance por historia**

- Planta baja
- Qué es «Planta baja»
- 2 de 4 criterios · 50 %
- Objetivo 30 nov 2026
- En marcha
- La planta baja lista para trabajar
- 2 de 4 hechos
- En marcha
- Licencias
- Qué es «Licencias»
- Sin criterios
- —
- Pendiente
- Todavía no tiene historias.
- Sin épica
- 0 de 1 criterios · 0 %
- Pendiente
- Ajustes de la entrega
- 0 de 1 hechos
- Pendiente

**Especificaciones**

- US-01
- La planta baja lista para trabajar
- 2/4
- En marcha
- US-02
- Ajustes de la entrega
- 0/1
- Pendiente
- Proyecto y licencias
- 4800 €
- Cobrada
- Obra de la planta baja
- 12.500 €
- Pendiente
- Cubre Planta baja
- 2 de 4 criterios · 50 %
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
| C-01 | 2 | pregunta 1 | sí | Cada parte del proyecto dice si está en marcha, hecha o pendiente | «¿Qué partes del proyecto están en marcha, hechas o pendientes?» |
| C-02 | 2 | pregunta 2 | sí | Cada parte enseña cuánto le falta y, si el brief se lo da, su objetivo | «¿Cuánto falta de cada una y para cuándo es su objetivo?» |
| C-03 | 2 | pregunta 3 | sí | Las partidas dicen su importe y si se han cobrado | «¿Qué partidas se han cobrado y cuáles no?» |
| C-04 | 2 | pieza | no | El avance por historia va agrupado por fases, con su objetivo y su estado | «el avance por historia agrupado por fases con su objetivo y su estado» |
| C-05 | 1 | pieza | no | Las especificaciones enseñan sus criterios | «las especificaciones con sus criterios» |
| C-06 | 1 | dato | no | El objetivo de la fase es el 30 nov 2026 y el avance general, 2 de 5 criterios | «Objetivo 30 nov 2026» |
| C-07 | 1 | restricción | sí | Ningún texto usa vocabulario técnico | «sin vocabulario técnico» |
