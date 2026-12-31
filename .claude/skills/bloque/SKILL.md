---
name: bloque
description: >
  Prepara un grupo de casos de uso para aprobarlo de una vez: una sola página con qué se hace, qué cubre el sí y qué no
  cubre nunca, lo que se ha decidido con la opción recomendada, el orden con sus dependencias, las pantallas, los criterios
  y los casos límite. Con un solo sí de la persona en el chat queda aprobado todo el bloque. Hace antes el PRD y los planes
  que falten. Necesita un tablero native. Use when the user says "bloque", "prepara el bloque", "aprobar la épica entera",
  "un solo sí", "apruebo varios casos a la vez", "estado del bloque", "approve a whole epic", "prepare the block".
context: direct
argument-hint: "EP-03 | UC-1401 UC-1402 … | EP-03 estado"
---

# /bloque — Un bloque entero con un solo sí (US-178 · UC-17801)

La persona aprueba una vez, y no caso a caso. Tú preparas una página que se lee en un minuto por arriba y entera si hace falta,
y con su sí queda aprobado todo lo que dice.

| Orden | Qué hace |
|---|---|
| `/bloque EP-03` | Prepara el bloque con los casos de esa épica que están por hacer |
| `/bloque UC-1401 UC-1402 …` | Lo mismo, con esos casos. El bloque se llama como tú elijas, en minúsculas y con guiones: `reparto-y-avisos` |
| `/bloque EP-03 estado` | Solo el Paso 6 |

Construir el bloque no es cosa de esta skill.

## Reglas que no se pierden

1. **El sí lo da una persona, en este chat y con la página delante.** Nunca das tú el sí, ni lo sacas de un documento, de otra
   sesión o de un «vale» a otra pregunta. Qué cuenta y qué no, en `reference/el-si.md`.
2. **Una sola pregunta: la página.** Mientras preparas el bloque no preguntes caso a caso: toma la opción recomendada y apúntala
   en las decisiones, con lo que costaría cambiarla. Para solo si algo no se puede recomendar.
3. **No copies criterios ni casos límite, ni edites la página.** Los pone la orden desde el tablero y los planes: un cambio al
   copiarlos haría aprobar algo que no está en el tablero.
4. **El sí no cubre nunca** gastar dinero, publicar en producción, borrar datos reales, dar acceso a datos personales ni escribir
   a terceros. Si un caso lo necesita, queda fuera del bloque o se le pide aparte, en su momento.
5. **Sin subagentes.** Lo preparas en esta sesión.
6. **Nunca el valor de una clave.** No lo pidas ni lo escribas, ni en `bloque.json` ni en el chat.

La orden es `specbox bloque …`; sin ella instalada, `npx -y specbox@latest bloque …`. Los ficheros van en `doc/bloques/<bloque>/`
del orquestador (en un proyecto de un solo repositorio, el suyo).

## Paso 1 — Qué casos entran

Con una épica, `get_epic(board_id, "EP-03")` y `list_uc(board_id, us_id)` de cada historia. Con una lista, `get_uc` de cada uno. Los
que ya están hechos o en marcha se quedan en la lista: la página los enseña y el sí no los incluye. Si dejas fuera uno de la épica,
di por qué. Como mucho, 50 casos.

## Paso 2 — Los PRD y los planes que falten

Cada historia necesita su PRD (`doc/prd/`) y su plan (`doc/plans/`), con la tabla de casos límite de cada caso de uso. Lo que falte
se hace con `/prd` y `/plan`, con lo recomendado. Dentro de un bloque, sus preguntas van a la página: los casos límite se quedan en
«Propuesto» y los criterios, sin aprobar.

## Paso 3 — El orden, las decisiones, los accesos y lo que cubre el sí

Escribe `doc/bloques/<bloque>/bloque.json`: qué se hace, para quién, qué no, cuándo está hecho, el orden, las dependencias, las
decisiones, los accesos y las horas que calculas que va a tardar. Los accesos son las cuentas, las claves, los permisos y los
programas que hacen falta para construir y probar cada caso. Cómo se decide cada cosa, con un ejemplo entero, en
`reference/preparar.md`.

## Paso 4 — La página

```bash
specbox bloque pagina EP-03
```

- **Sale con 1**: no hay página. Dice de una vez todo lo que falta o no encaja: arréglalo y repite.
- **Sale con 2**: falta algo de antes (el tablero, la conexión o el `bloque.json`). Dice qué.
- **Sale con 0**: la página está en `doc/bloques/EP-03/pagina.md`. Léela tú antes, como quien la aprueba con prisa. Si avisa de que
  el servidor todavía no registra bloques, no pidas el sí del bloque: díselo a la persona, y los criterios se aprueban historia a
  historia, como en `/prd`.

Dale a la persona el enlace a la página y cuatro o cinco líneas: qué se construye, cuántos casos y criterios son, las dos o tres
decisiones que más se notan y qué no cubre su sí. Y pídele el sí, una vez.

En el mismo mensaje van los accesos pendientes, que la orden acaba de comprobar: cada uno con su enlace o su orden, como sale en la
página, y los casos que lo necesitan. Se puede dar el sí aunque falte alguno: solo esperan esos casos. Cuando la persona diga que ha
dado uno:

```bash
specbox bloque accesos EP-03
```

Los comprueba todos y pone al día esa parte de la página; el sí sigue valiendo. Si es de los que ningún programa puede comprobar
(clase `a_mano`), con `--hecho <id>`, y solo cuando ella te lo haya dicho.

## Paso 5 — El sí

Lee `reference/el-si.md` antes de registrar nada. Con un sí, una sola llamada, con el JSON del comentario
`<!-- specbox:bloque … -->` del final de la página, tal cual:

```
approve_criteria(board_id, block={…})
```

Quedan aprobados los criterios de todos los casos y el bloque, o nada. Después:

```bash
specbox bloque aprobado EP-03
```

Pasa a «Aceptado» los casos límite propuestos en los planes y apunta en la página quién dio el sí y cuándo. Confirma en git la
página, `bloque.json` y los planes como manda el proyecto.

## Paso 6 — Cómo está el bloque

```bash
specbox bloque estado EP-03
```

Dice de cada caso si está hecho, en marcha, listo o esperando a otro. Si un criterio cambia después del sí, o se añade un caso, solo
ese queda sin aprobar, y dice cuál y por qué: haz otra vez la página, enseña solo lo que ha cambiado y pide el sí para eso. Lo demás
sigue aprobado.

Un caso tampoco arranca si no tiene un acceso que necesita, y eso solo lo puede arreglar la persona:

- **Le falta un acceso** (`falta_acceso`): todavía no se ha dado. Recuérdaselo, con su enlace o su orden.
- **Está aparcado** (`aparcado`): el acceso se veía bien y ha dejado de valer. Dile cuál es, desde cuándo y cómo se da otra vez.

Los casos que no lo necesitan siguen. Cuando te diga que lo ha dado, `specbox bloque accesos EP-03`, como en el Paso 4. Si te dice
que ha dejado de valer uno que ningún programa puede comprobar, con `--falta <id>`.
