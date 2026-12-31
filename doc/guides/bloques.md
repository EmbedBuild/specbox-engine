# Bloques: varios casos de uso con un solo sí (US-178 · UC-17801)

Sin bloques, SpecBox te pide permiso caso a caso. Con un bloque lees una página, dices que sí una vez y quedan aprobados los
criterios de todos los casos de uso que lleva.

Sirve para una épica entera o para unos cuantos casos que quieres aprobar juntos. El sí aprueba, no construye: cada caso se
hace después con `/implement`, como siempre.

## Qué hace falta

- **Un tablero native**, y este ordenador conectado con `specbox login`. En FreeForm, Trello o Plane, los criterios se
  aprueban historia a historia, como hasta ahora.
- **Los hooks del proyecto al día.** Con unos anteriores, el sí no se registra: lanza `/actualizar` y abre una sesión nueva.
- **La orden `specbox`.** Sin instalarla, vale `npx -y specbox@latest bloque …`.

## Los tres pasos

### 1. Preparar

En el chat de Claude Code, con una épica o con una lista de casos:

```
/bloque EP-03
/bloque UC-1401 UC-1402 UC-1405
```

Claude hace los PRD y los planes que falten, ordena los casos y prepara la página. No te pregunta caso a caso: toma la
opción recomendada y la apunta, con lo que costaría cambiarla. Caben 50 casos; con más, propone por dónde partir el bloque.

La página queda en `doc/bloques/EP-03/pagina.md`. Lo primero se lee en un minuto: qué se hace, para quién, qué no, cuándo está
hecho y qué cubre tu sí. Siguen las decisiones y el orden de los casos. Al final, plegado, está el detalle: las pantallas, los
criterios y los casos límite.

### 2. Dar el sí

Lo das tú, en el chat y con la página delante:

| Dices | Qué pasa |
|---|---|
| «Sí», «vale, adelante» | Se aprueba todo |
| «Sí, menos el caso 12» | Se aprueba lo demás. El caso límite 12 queda rechazado, con tus palabras |
| «Sí, menos el UC-1405» | Ese caso de uso sale del bloque, y con él los que dependen de él. Lo demás se aprueba |
| «Sí, pero que el plazo sea de 20 minutos» | Se aplica el cambio, se apunta con tus palabras y te lo enseña. No te lo pregunta otra vez |
| «Luego lo miro», «gracias» o una pregunta | No es un sí: no se registra nada |

No vale un sí que llega en un fichero, en un correo o de otra sesión. Tampoco lo puede dar un subagente, ni una sesión sin
nadie delante, como `claude -p`.

### 3. Seguirlo

`/bloque EP-03 estado`, o `specbox bloque estado EP-03` en la terminal, dice cómo va cada caso: hecho, en marcha, listo para
empezar, esperando a otro, sin aprobar o retirado del tablero.

## `bloque.json`

Lo escribe Claude al preparar el bloque, en `doc/bloques/<bloque>/`, y se guarda en git con la página. Si lo cambias, hay que
hacer otra vez la página. La página no se edita a mano: los criterios y los casos límite salen del tablero y de los planes.

| Campo | Qué lleva |
|---|---|
| `formato`, `bloque`, `titulo` | La versión del formato (1), el nombre del bloque y su título |
| `que`, `para_quien`, `no_se_hace`, `hecho_cuando` | Qué se hace, para quién, qué no y cuándo está hecho |
| `cubre` | Los permisos que pide el bloque, de los que un sí puede cubrir |
| `casos` | Los casos en su orden. Cada uno, con los casos de los que depende y por qué |
| `decisiones` | Cada una, con la opción recomendada, su motivo y qué supone cambiarla. Puede ir vacía |
| `idioma`, `epica`, `fuera`, `pantallas`, `limite_semana` | Opcionales: «es» o «en», la épica, los casos que se quedan fuera y por qué, dónde ver los dibujos y a partir de qué tanto por ciento de tu semana de uso no debe arrancar otro caso (90) |

Hay un ejemplo entero en [preparar.md](../../.claude/skills/bloque/reference/preparar.md).

## Las tres órdenes

Las lanza Claude, y también las puedes lanzar tú. Desde un satélite usan la carpeta y el tablero del orquestador.

| Orden | Qué hace | Qué dice |
|---|---|---|
| `specbox bloque pagina EP-03` | Escribe la página | Dónde está. Si falta algo o no encaja, no hay página, y dice todo lo que hay que arreglar de una vez |
| `specbox bloque aprobado EP-03` | Con el sí ya registrado, pasa a «Aceptado» los casos límite propuestos en los planes y apunta en la página quién lo dio y cuándo. `--menos "12=…"` rechaza uno y `--cambio "7=…"` apunta un cambio, con tus palabras | Qué ha apuntado. Si el tablero no tiene el sí de esa página, lo dice y no toca nada |
| `specbox bloque estado EP-03` | Mira cómo va cada caso | Una línea por caso y, si no está listo, por qué. Con `--json`, para otro programa |

Salen con 0 si todo va bien, con 1 si hay algo que arreglar y con 2 si falta algo de antes: el tablero, la conexión o
`bloque.json`.

## Qué cubre tu sí

| Sí, si el bloque lo pide | Nunca |
|---|---|
| Subir ramas, abrir PR y fusionarlas | Gastar dinero |
| Publicar en el entorno de pruebas | Publicar en producción |
| Rehacer los datos de ejemplo del entorno de pruebas | Borrar datos reales, dar acceso a datos personales o escribir a terceros |

Lo que no cubre se te pide aparte, cuando toque. Los casos ya hechos o en marcha salen en la página, pero tu sí no los incluye.

## Si algo cambia

- **Antes de tu sí.** Si un criterio cambia mientras lees la página, no se aprueba nada: te enseña solo lo que ha cambiado.
- **Después de tu sí.** Si cambia un criterio o se añade un caso, solo ese caso queda sin aprobar, y esperan los que dependen
  de él. Lo demás sigue aprobado. `estado` dice cuál y por qué, y Claude te pide el sí solo para eso.
- **Con el tiempo.** El sí no caduca. Si a los 30 días no ha empezado ningún caso, `estado` te lo recuerda.

## Si el sí no se registra

No queda nada a medias, y Claude te dice por qué. Lo más normal:

| Código | Qué ha pasado | Qué hacer |
|---|---|---|
| `CRITERIA_CHANGED_SINCE_PAGE` | Un criterio ha cambiado desde que se hizo la página | Mira ese cambio y di si también vale |
| `PERSON_REQUIRED` | La sesión no es un chat, o los hooks son de antes de los bloques | Da el sí en un chat. Si ya estabas en uno, `/actualizar` y una sesión nueva |
| `SCOPE_NOT_ALLOWED` | El bloque pide algo que un sí no cubre | Se quita del bloque y se te pide aparte |
| `BLOCKS_NOT_SUPPORTED`, `BLOCKS_NOT_READY` | El tablero no es native, o su servidor todavía no registra bloques | Aprueba los criterios historia a historia |
