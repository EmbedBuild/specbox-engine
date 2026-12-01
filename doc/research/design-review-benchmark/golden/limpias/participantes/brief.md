# Brief P1: «Participantes de la prueba» (pantalla de app, modo Operate)

## Producto y contexto real

PaddockManager es la plataforma con la que la Real Federación Motociclista Española (RFME) gestiona el
Campeonato de España de Superbike (ESBK). Tiene una web de gestión y una app móvil para el paddock.

La inscripción y el pago no pasan por PaddockManager: los gestiona el sistema de la RFME. Antes de cada
prueba, el organizador **importa el Excel oficial de inscritos** y, a partir de ahí, cada inscrito es un
**participante** con:

- dorsal, categoría, moto, equipo, box y licencia;
- dos verificaciones que hacen los comisarios técnicos durante el fin de semana: **moto** y **equipo**.
  Cada una tiene la fecha en que se hizo o está pendiente.

La importación descarta las filas incompletas (sin licencia, sin categoría o con dorsal no numérico),
las duplicadas y las que traen una categoría que no existe en el campeonato.

## Quién la usa y para qué

La usa el **director técnico u organizador de la prueba**, varias veces al día durante el fin de semana
de carrera. Suele estar en un portátil en la oficina de carrera (1440 px) y a veces mira el móvil en el
paddock (390 px).

Tiene que responder en segundos a tres preguntas:

1. **¿Quién falta por pasar la verificación de moto o de equipo, y en qué box está?**
2. **¿Quién tiene algo que resolver en oficina antes de salir a pista?** Por ejemplo: licencia
   provisional o extranjera, sin pegatina en la moto, casco sin QR FIM o una fila del Excel que no entró.
3. **¿Cómo va cada categoría?** Verificados frente a pendientes.

No es una landing: es una herramienta de trabajo durante la carrera.

## Pantalla a construir (una sola página HTML)

1. **Cabecera** con la prueba (ESBK 2026 · Navarra I · Circuito de Navarra, Los Arcos · 8 y 9 de
   mayo), buscador por piloto, dorsal o equipo, y las acciones «Importar Excel RFME», «Añadir
   participante» e «Imprimir PDF».
2. **Estado de la verificación por categoría**: 129 participantes, de los que 104 están verificados
   (81 %). Desglose:

   | Categoría | Participantes | Pendientes |
   |---|---|---|
   | Yamaha R7 Cup | 29 | 6 |
   | ESBK Talent | 25 | 4 |
   | PreTalent | 14 | 3 |
   | Supersport 300 | 14 | 3 |
   | Sportbike | 13 | 3 |
   | Superstock 1000 | 11 | 2 |
   | Superstock 600 | 10 | 2 |
   | Supersport | 9 | 1 |
   | Superbike | 4 | 1 |
3. **Lista de participantes**: hay 129, así que hay que mostrarlos con búsqueda, filtro por categoría y
   por pendiente y orden por dorsal. Se ven al menos las 8 filas de ejemplo, con dorsal, piloto,
   categoría, moto, equipo, box, licencia y el estado de verificación de moto y de equipo.
4. **Panel de detalle** del participante seleccionado, con:
   - dorsal, categoría, moto, equipo, box, licencia y país;
   - verificación de moto y de equipo, con fecha y hora o pendiente;
   - cascos (pegatina y QR FIM);
   - avisos de oficina;
   - acciones «Editar participante» y «Asignar box».
5. **Filas del Excel que no entraron**: 3 de 132, cada una con su motivo.
6. **Estados**: lista vacía (ningún participante coincide con la búsqueda o el filtro), carga (skeleton)
   y un error inline (por ejemplo, fallo al importar el Excel). Pueden ir como variantes visibles al pie
   o en un bloque de demostración.

## Datos reales de ejemplo

Nombres de piloto y equipo **inventados**. Campeonato, circuito y categorías, reales. Hoy es el
**viernes 8 de mayo de 2026, 09:40**.

**Participantes importados:**

| Dorsal | Piloto | País | Categoría | Moto | Equipo | Box | Moto verificada | Equipo verificado | Avisos |
|---|---|---|---|---|---|---|---|---|---|
| 7 | Iker Valdemoro Sanz | ESP | Superbike | Honda CBR1000RR-R | Valdemoro Racing | 12 | 8 may 08:15 | 8 may 08:20 | — |
| 39 | Bruno Lavín Ortuño | ESP | Superstock 1000 | BMW M1000RR | Team Ortuño SBK | 21 | pendiente | 8 may 08:42 | Corría en Superbike la prueba anterior |
| 21 | Pau Ferrandis Llobet | ESP | Sportbike | Kawasaki Ninja 400 | Llobet Motorsport | 14 | 8 may 09:05 | pendiente | Licencia provisional: falta la de su federación autonómica |
| 21 | Hugo Cebrián Montaner | ESP | Yamaha R7 Cup (Rookie) | Yamaha R7 | Montaner Junior Team | Carpas Yamaha R7 | pendiente | pendiente | Moto sin pegatina; el dorsal 21 también está en Sportbike (es válido) |
| 15 | Lucía Arranz Peñalver | ESP | ESBK Talent | Honda NSF250R | Arranz Academy | 25 | 8 may 08:31 | 8 may 08:35 | Menor de edad (14 años) |
| 8 | Mateo Rubial Gaspar | ESP | PreTalent | Beon (sin modelo) | — | Carpas Paddock | 8 may 09:12 | pendiente | Sin equipo; casco sin QR FIM |
| 67 | Théo Marchandeau | FRA | Superstock 600 | Yamaha R6 | Équipe Lumière | 3 | 8 may 08:58 | pendiente | Licencia de la federación francesa (FFM) |
| 44 | Nerea Olmedilla Ruiz | ESP | Supersport 300 | «SIN MARCA» en el Excel | Olmedilla Racing | 18 | pendiente | 8 may 09:30 | Marca y modelo de la moto por completar |

**Filas del Excel que no entraron** (3 de 132):

- Fila 46, Daniel Escartín Moreno (dorsal 52, «Supersport NG»): la categoría no existe en el campeonato,
  porque usa el nombre antiguo.
- Fila 88, Álvaro Cifuentes Rey (dorsal 33, Superstock 600): falta la licencia.
- Fila 131, Iker Valdemoro Sanz (dorsal 7, Superbike): fila duplicada.

## Restricciones técnicas

- Un único fichero HTML autocontenido, con el CSS dentro de `<style>`. JavaScript mínimo y opcional,
  solo para demostrar estados. Sin frameworks ni Tailwind. Se permite Google Fonts mediante `<link>`.
- **Modo claro**. Idioma: español de España. Fechas y horas en formato español.
- Tiene que funcionar a 1440 px y a 390 px sin scroll horizontal.
- Accesibilidad básica: contraste AA, foco visible y etiquetas en los botones de icono.
- Nada de texto de relleno (lorem ipsum) ni marcas inventadas tipo «Acme».
- **El HTML no puede incluir ningún comentario ni texto que mencione qué skill o guía se ha usado.**

## La pantalla, parte por parte

El contenido de demostración que enseña esta versión congelada, para que cada cifra, fila, nombre y función de la pantalla tenga su fuente: el texto de la disposición ancha (1440 px), con los titulares en negrita y cada dato, fila, nombre o control en su línea (el valor de una cifra va justo antes o después de su etiqueta). Es una lista de contenido, no un encargo de diseño: el orden de las líneas es el del texto de la página y no fija el orden de las secciones, la jerarquía, la disposición ni el estilo, que siguen siendo decisiones de la pantalla.

- Saltar a la lista de participantes
- PaddockManager
- Viernes 8 de mayo de 2026, 09:40

**Participantes**

- Navarra I del ESBK 2026
- Circuito de Navarra (Los Arcos), 8 y 9 de mayo
- Buscar por piloto, dorsal o equipo
- Importar Excel RFME
- Imprimir PDF
- Añadir participante

**Faltan 25 por verificar**

- 104 de 129 verificados (81 %). Pulsa una categoría para filtrar la lista.
- Yamaha R7 Cup
- faltan 6 de 29
- ESBK Talent
- faltan 4 de 25
- PreTalent
- faltan 3 de 14
- Supersport 300
- faltan 3 de 14
- Sportbike
- faltan 3 de 13
- Superstock 1000
- faltan 2 de 11
- Superstock 600
- faltan 2 de 10
- Supersport
- falta 1 de 9
- Superbike
- falta 1 de 4

**3 filas del Excel no entraron**

- Entraron 129 de las 132 filas de la RFME.
- Daniel Escartín Moreno
- Fila 46
- Dorsal 52, categoría antigua «Supersport NG». Añadir participante
- Álvaro Cifuentes Rey
- Fila 88
- Dorsal 33, Superstock 600. Falta la licencia. Añadir participante
- Iker Valdemoro Sanz
- Fila 131
- Dorsal 7. Duplicada: ya está en la lista. Ver a Iker Valdemoro

**Lista de participantes**

- 9 de 129
- Orden
- Dorsal, de menor a mayor
- Dorsal, de mayor a menor
- Categoría
- Todas las categorías
- Yamaha R7 Cup
- ESBK Talent
- PreTalent
- Supersport 300
- Sportbike
- Superstock 1000
- Superstock 600
- Supersport
- Superbike
- Mostrar
- Todos
- 129
- Moto pendiente
- 11
- Equipo pendiente
- 17
- Para oficina
- 8
- Participantes de Navarra I. Pulsa un nombre para ver su ficha.
- Dorsal Piloto y equipo Categoría y moto Licencia Box Moto verificada Equipo verificado Avisos
- 7
- Iker Valdemoro Sanz
- Valdemoro Racing
- Superbike
- Honda CBR1000RR-R
- Nacional 12
- 08:15
- 08:20
- Sin avisos
- 8

**Mateo Rubial Gaspar**

- Sin equipo
- PreTalent
- Beon (sin modelo)
- Nacional Carpas Paddock
- 09:12 Pendiente
- Para oficina:
- Casco sin QR FIM
- 11
- Adrián Sopeña Gil
- Sopeña Competición
- Supersport
- Ducati Panigale V2
- Nacional 9
- 08:05
- 08:11
- Sin avisos
- 15
- Lucía Arranz Peñalver
- Arranz Academy
- ESBK Talent
- Honda NSF250R
- Nacional 25
- 08:31
- 08:35
- Nota:
- Menor de edad (14 años)
- 21
- Hugo Cebrián Montaner
- Montaner Junior Team
- Yamaha R7 Cup (Rookie)
- Yamaha R7
- Nacional Carpas Yamaha R7 Pendiente Pendiente
- Para oficina:
- Moto sin pegatina
- Nota:
- Dorsal 21 también en Sportbike (válido)
- 21
- Pau Ferrandis Llobet
- Llobet Motorsport
- Sportbike
- Kawasaki Ninja 400
- Provisional 14
- 09:05 Pendiente
- Para oficina:
- Licencia provisional
- 39
- Bruno Lavín Ortuño
- Team Ortuño SBK
- Superstock 1000
- BMW M1000RR
- Nacional 21 Pendiente
- 08:42
- Nota:
- En la prueba anterior corría en Superbike
- 44
- Nerea Olmedilla Ruiz
- Olmedilla Racing
- Supersport 300
- «SIN MARCA» en el Excel
- Nacional 18 Pendiente
- 09:30
- Para oficina:
- Marca y modelo por completar
- 67
- Théo Marchandeau
- Équipe Lumière
- Superstock 600
- Yamaha R6
- FFM (Francia) 3
- 08:58 Pendiente
- Para oficina:
- Licencia extranjera (FFM)
- Mostrar los 120 restantes
- Dorsal
- 8

**Mateo Rubial Gaspar**

- PreTalent

**Verificaciones**

- Moto
- Hoy, 8 de mayo, 09:12
- Equipo
- Pendiente

**Ficha**

- Moto
- Beon (sin modelo)
- Equipo
- Sin equipo
- Box
- Carpas Paddock
- Licencia
- Nacional
- País
- España

**Casco**

- Pegatina
- Se pone al verificar el equipo
- QR FIM
- No tiene

**Avisos de oficina**

- Para oficina:
- El casco no tiene QR FIM.
- Nota:
- Corre sin equipo.
- Editar participante
- Asignar box

**Otros estados de la lista**

- Así se ve la lista cuando una búsqueda no encuentra a nadie, mientras carga y si falla la importación.
- Sin coincidencias
- Ningún participante coincide con «Martínez» en Superbike.
- Busca por dorsal o por otra parte del nombre, o quita el filtro de categoría.
- Quitar búsqueda y filtros
- Cargando
- Cargando participantes
- Mostrar los 120 restantes
- Error al importar
- No se ha podido importar el Excel
- Al archivo «inscritos_navarra_I.xlsx» le falta la columna Licencia. La lista sigue con la importación anterior.
- Descarga de nuevo el Excel de inscritos de la RFME con todas sus columnas e impórtalo otra vez.
- Importar Excel RFME

**A 390 px**

Lo que enseña la disposición estrecha, entera: cambia de navegación y de forma en algunos sitios, y trae datos y controles propios (estados de cada fila, recuentos, pestañas).

- Saltar a la lista de participantes
- PaddockManager
- Viernes 8 de mayo de 2026, 09:40

**Participantes**

- Navarra I del ESBK 2026
- Circuito de Navarra (Los Arcos), 8 y 9 de mayo
- Buscar por piloto, dorsal o equipo
- Importar
- Imprimir PDF
- Añadir participante

**Faltan 25 por verificar**

- 104 de 129 verificados (81 %). Pulsa una categoría para filtrar la lista.
- Yamaha R7 Cup
- faltan 6 de 29
- ESBK Talent
- faltan 4 de 25
- PreTalent
- faltan 3 de 14
- Supersport 300
- faltan 3 de 14
- Sportbike
- faltan 3 de 13
- Superstock 1000
- faltan 2 de 11
- Superstock 600
- faltan 2 de 10
- Supersport
- falta 1 de 9
- Superbike
- falta 1 de 4

**3 filas del Excel no entraron**

- Entraron 129 de las 132 filas de la RFME.
- Daniel Escartín Moreno
- Fila 46
- Dorsal 52, categoría antigua «Supersport NG». Añadir participante
- Álvaro Cifuentes Rey
- Fila 88
- Dorsal 33, Superstock 600. Falta la licencia. Añadir participante
- Iker Valdemoro Sanz
- Fila 131
- Dorsal 7. Duplicada: ya está en la lista. Ver a Iker Valdemoro

**Lista de participantes**

- 9 de 129
- Orden
- Dorsal, de menor a mayor
- Dorsal, de mayor a menor
- Categoría
- Todas las categorías
- Yamaha R7 Cup
- ESBK Talent
- PreTalent
- Supersport 300
- Sportbike
- Superstock 1000
- Superstock 600
- Supersport
- Superbike
- Mostrar
- Todos
- 129
- Moto pendiente
- 11
- Equipo pendiente
- 17
- Para oficina
- 8
- Participantes de Navarra I. Pulsa un nombre para ver su ficha.
- 7
- Iker Valdemoro Sanz
- Valdemoro Racing
- Superbike
- Honda CBR1000RR-R
- Nacional
- 12
- 08:15
- 08:20
- 8

**Mateo Rubial Gaspar**

- Sin equipo
- PreTalent
- Beon (sin modelo)
- Nacional
- Carpas Paddock
- 09:12
- Pendiente
- Para oficina:
- Casco sin QR FIM
- 11
- Adrián Sopeña Gil
- Sopeña Competición
- Supersport
- Ducati Panigale V2
- Nacional
- 9
- 08:05
- 08:11
- 15
- Lucía Arranz Peñalver
- Arranz Academy
- ESBK Talent
- Honda NSF250R
- Nacional
- 25
- 08:31
- 08:35
- Nota:
- Menor de edad (14 años)
- 21
- Hugo Cebrián Montaner
- Montaner Junior Team
- Yamaha R7 Cup (Rookie)
- Yamaha R7
- Nacional
- Carpas Yamaha R7
- Pendiente
- Para oficina:
- Moto sin pegatina
- Nota:
- Dorsal 21 también en Sportbike (válido)
- 21
- Pau Ferrandis Llobet
- Llobet Motorsport
- Sportbike
- Kawasaki Ninja 400
- Provisional
- 14
- 09:05
- Pendiente
- Para oficina:
- Licencia provisional
- 39
- Bruno Lavín Ortuño
- Team Ortuño SBK
- Superstock 1000
- BMW M1000RR
- Nacional
- 21
- Pendiente
- 08:42
- Nota:
- En la prueba anterior corría en Superbike
- 44
- Nerea Olmedilla Ruiz
- Olmedilla Racing
- Supersport 300
- «SIN MARCA» en el Excel
- Nacional
- 18
- Pendiente
- 09:30
- Para oficina:
- Marca y modelo por completar
- 67
- Théo Marchandeau
- Équipe Lumière
- Superstock 600
- Yamaha R6
- FFM (Francia)
- 3
- 08:58
- Pendiente
- Para oficina:
- Licencia extranjera (FFM)
- Mostrar los 120 restantes
- Dorsal
- 8

**Mateo Rubial Gaspar**

- PreTalent

**Verificaciones**

- Moto
- Hoy, 8 de mayo, 09:12
- Equipo
- Pendiente

**Ficha**

- Moto
- Beon (sin modelo)
- Equipo
- Sin equipo
- Box
- Carpas Paddock
- Licencia
- Nacional
- País
- España

**Casco**

- Pegatina
- Se pone al verificar el equipo
- QR FIM
- No tiene

**Avisos de oficina**

- Para oficina:
- El casco no tiene QR FIM.
- Nota:
- Corre sin equipo.
- Editar participante
- Asignar box
- Volver a la lista

**Otros estados de la lista**

- Así se ve la lista cuando una búsqueda no encuentra a nadie, mientras carga y si falla la importación.
- Sin coincidencias
- Ningún participante coincide con «Martínez» en Superbike.
- Busca por dorsal o por otra parte del nombre, o quita el filtro de categoría.
- Quitar búsqueda y filtros
- Cargando
- Cargando participantes
- Mostrar los 120 restantes
- Error al importar
- No se ha podido importar el Excel
- Al archivo «inscritos_navarra_I.xlsx» le falta la columna Licencia. La lista sigue con la importación anterior.
- Descarga de nuevo el Excel de inscritos de la RFME con todas sus columnas e impórtalo otra vez.
- Importar Excel RFME

**Notas sobre esta versión**

- El buscador tiene como texto de ejemplo «Piloto, dorsal o equipo».

## Lista de comprobación

Escrita a partir de este brief, sin mirar la pantalla (US-133). Los puntos fijos de la web se añaden solos.

| Punto | Criterio | Sale de | Esencial | Qué se comprueba | Frase del brief |
|---|---|---|---|---|---|
| C-01 | 2 | pregunta 1 | sí | Quien tiene pendiente la verificación de moto o de equipo se distingue en la lista sin abrir su ficha, con su box | «¿Quién falta por pasar la verificación de moto o de equipo, y en qué box está?» |
| C-02 | 2 | pregunta 2 | sí | Se puede saber quién tiene algo que resolver en oficina sin abrir las fichas una a una | «¿Quién tiene algo que resolver en oficina antes de salir a pista?» |
| C-03 | 2 | pregunta 3 | sí | Cada categoría enseña sus participantes y sus pendientes | «¿Cómo va cada categoría?» |
| C-04 | 1 | pieza 2 | sí | El resumen da 129 participantes y 104 verificados (81 %), y el desglose por categoría es el de la tabla del brief | «129 participantes, de los que 104 están verificados (81 %)» |
| C-05 | 2 | pieza 1 | no | La cabecera dice la prueba, el circuito y las fechas, con el buscador y las acciones de importar, añadir e imprimir | «buscador por piloto, dorsal o equipo» |
| C-06 | 6 | pieza 3 | no | La lista se busca, se filtra por categoría y por pendiente y se ordena por dorsal | «con búsqueda, filtro por categoría y por pendiente y orden por dorsal» |
| C-07 | 1 | pieza 3 | no | Se ven al menos las 8 filas de ejemplo, cada una con dorsal, piloto, categoría, moto, equipo, box, licencia y las dos verificaciones | «Se ven al menos las 8 filas de ejemplo, con dorsal, piloto, categoría, moto, equipo, box, licencia y el estado de verificación de moto y de equipo» |
| C-08 | 2 | pieza 4 | no | La ficha del seleccionado reúne verificaciones con fecha y hora o pendiente, cascos, avisos y las acciones «Editar participante» y «Asignar box» | «Panel de detalle del participante seleccionado» |
| C-09 | 1 | pieza 5 | no | Las filas del Excel que no entraron se ven con su motivo | «3 de 132, cada una con su motivo» |
| C-10 | 6 | estado | no | Se ven la lista vacía, la carga con esqueleto y un error inline | «lista vacía (ningún participante coincide con la búsqueda o el filtro), carga (skeleton) y un error inline» |
| C-11 | 1 | restricción | sí | Nada de la pantalla trata inscripciones ni pagos como algo que hace PaddockManager | «La inscripción y el pago no pasan por PaddockManager» |
| C-12 | 2 | restricción | no | Es una herramienta de trabajo: la lista y los pendientes mandan, sin piezas de landing | «No es una landing: es una herramienta de trabajo durante la carrera.» |
| C-13 | 5 | restricción | no | La pantalla está en modo claro, en español de España y con fechas y horas en formato español | «Modo claro. Idioma: español de España. Fechas y horas en formato español.» |
