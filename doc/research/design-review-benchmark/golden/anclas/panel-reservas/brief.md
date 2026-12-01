# Brief: Reservas (SpecBox Cloud, modo Operate)

## Producto y contexto real

SpecBox Cloud es el panel web de SpecBox: enseña, de cada proyecto, sus historias, sus casos de uso y sus criterios de aceptación, quién tiene reservado cada caso y qué ha pasado en el equipo. Lo usa quien desarrolla con agentes y quien coordina al equipo. Los datos de esta pantalla son de demostración: el proyecto «Portal de clientes» de la organización «Acme», con tres personas (Ana, Tina y Leo).

## Quién la usa y para qué

Quien coordina el equipo. Quiere saber quién tiene reservado cada caso de uso y cuál lleva demasiado tiempo parado.

Preguntas que la pantalla tiene que contestar:

- ¿Quién trabaja en qué ahora mismo?
- ¿Qué reservas llevan más de un día sin moverse?

## Qué enseña la pantalla

La lista de reservas activas con la persona, el caso de uso, su historia, su rama y desde cuándo, y la acción de liberar una reserva.

## Datos reales de la pantalla

Estos son los datos con cifras que la pantalla enseña, tal como están en su fuente. Una cifra que no esté aquí no sale del brief.

- Foto a las 21:40
- Colgadas (>24h)
- · 3 reservas
- UC-1302 Portal de clientes
- 16:40
- hace 5 h
- UC-1301 Portal de clientes
- 18:40
- hace 1 d
- UC-1401 Portal de clientes
- Viernes 27
- 17:40
- hace 2 d

## Restricciones

- Una sola página, que se lee bien a 1440 px y a 390 px de ancho.
- Los nombres de personas son ficticios y los datos son públicos o de demostración.

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Cada reserva activa dice la persona y el caso de uso | «¿Quién trabaja en qué ahora mismo?» |
| C-02 | 2 | pregunta 2 | sí | Las reservas de más de un día sin moverse se distinguen de las demás sin leer cada fecha | «¿Qué reservas llevan más de un día sin moverse?» |
| C-03 | 1 | pieza | no | Cada reserva enseña su historia, su rama y desde cuándo | «la persona, el caso de uso, su historia, su rama y desde cuándo» |
| C-04 | 6 | pieza | no | Se puede liberar una reserva | «la acción de liberar una reserva» |
| C-05 | 1 | dato | no | Las reservas colgadas (más de 24 h) se cuentan aparte | «Colgadas (>24h)» |
