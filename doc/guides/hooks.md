# Guía de hooks del engine

Cómo se registra un hook de SpecBox, qué recibe, cómo se escribe su condición y qué salida usar para
que haga lo que promete. Todo lo marcado como comprobado se probó en sesiones reales de Claude Code
2.1.288 (UC-9301; material en `doc/research/hooks-que-no-saltaban/`).

## Cómo se actualizan en un proyecto

Un proyecto ejecuta su copia de los hooks (`node "$CLAUDE_PROJECT_DIR/.claude/hooks/<hook>.mjs"`). El paquete `specbox` de
npm, y la extensión, que lo lleva dentro, traen los hooks publicados con la huella sha256 de cada
fichero (`hooks-manifest.json`) y las huellas de todas las versiones publicadas desde la 6.20.0
(`hooks-history.json`). El proyecto guarda en `.claude/hooks/.specbox-hooks.json` qué versión instaló
(UC-11201).

`npx specbox hooks status` (o «SpecBox: Update Project Hooks» en VS Code) clasifica cada fichero:

| Estado | Cuándo | Qué hace `npx specbox hooks update` |
|---|---|---|
| al día | igual que el publicado | nada |
| se actualiza | su huella es de una versión publicada o de lo que se instaló | lo sustituye |
| **retocado** | su huella no es de ninguna versión publicada | **no lo toca**: deja la versión nueva al lado como `<hook>.mjs.new`; `--overwrite <hook>` lo sustituye |
| falta | no está en el proyecto | lo instala |
| ya no se publica | lo instaló una versión anterior | lo lista y no lo borra |

En `.claude/settings.json` añade los registros de la plantilla que no estén (en el grupo con el mismo
`matcher`, o en uno nuevo) y deja una copia en `.claude/settings.json.bak`. Desde la 6.53.0 (UC-14805)
también **reescribe en su sitio** cada registro de un hook de SpecBox con la ruta relativa antigua
(`node .claude/hooks/<hook>.mjs`): cambia solo la ruta, y `matcher`, `if`, `timeout` y los argumentos
añadidos siguen como estaban. Un hook es el mismo registro con la ruta antigua o la nueva, así que no
se duplica. Quita los registros de `implement-checkpoint.mjs` e `implement-healing.mjs`: son scripts
que /implement llama con argumentos y, como hook, fallaban en cada orden. La extensión dice «N rutas
actualizadas».

`npx specbox hooks status --global` lista los registros de hooks de SpecBox de `~/.claude/settings.json`
(los copiaba una instalación anterior: se ejecutaban en todos los proyectos y fallaban fuera de la
raíz) y `npx specbox hooks update --global` los quita, con una copia fechada antes
(`settings.json.specbox-<fecha>.bak`). Lo demás de ese fichero, también otros hooks, sigue igual.
`install.sh` y la extensión ya no copian registros a ese fichero. Pruebas:
`packages/specbox-cli/test/hooks.test.mjs`. El empaquetado (`packages/specbox-cli/scripts/pack-hooks.mjs`)
lo ejecutan `npm pack` (prepack) y la extensión al copiar la CLI.

## Dónde se registra

En `.claude/settings.json` del engine y en `templates/settings.json.template`, que es lo que reciben
los proyectos. Los dos registran lo mismo; lo comprueba `tests/hooks/settings-template.test.mjs`.

```json
{
  "matcher": "Bash",
  "hooks": [
    { "type": "command", "if": "Bash(*git commit*)", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/commit-spec-guard.mjs\"", "timeout": 10 }
  ]
}
```

**La ruta, siempre con `$CLAUDE_PROJECT_DIR`** (UC-14805). Claude Code lanza cada hook con la carpeta
actual de la sesión, que cambia con cada `cd`: con `node .claude/hooks/…` un `cd` a una subcarpeta
dejaba todos los hooks en «Cannot find module» y la orden seguía sin comprobar (un push forzado
pasaba). Dentro del hook, `lib/project-root.mjs` dice dónde está el estado (`.quality/`, ajustes):
`enterProjectRoot(cwd)` se cambia a la carpeta del proyecto, y `relativeToRoot(raíz, ruta, cwd)`
relativiza una ruta de la entrada (relativa a la carpeta de la sesión). Un satélite anidado en el
proyecto conserva su raíz. Lo que juzga una orden de git o un fichero sigue mirando el repositorio
sobre el que actúa (`gitDirForCommand`, `git -C <carpeta del fichero>`).
`tests/hooks/hooks-desde-subcarpeta.test.mjs` ejecuta cada registro como Claude Code desde una
subcarpeta y desde otra carpeta, y `specbox ritmo` cuenta por semana los hooks que no se encontraron
(columna «hook perdido»; `--json` separa no encontrados y sin argumentos).

- `matcher` elige la herramienta (`Bash`, `Write`, `Edit`, `mcp__SpecBox-MCP__(move_uc|complete_uc)`…).
- `if` (opcional) filtra cuándo corre ese hook dentro de esa herramienta. Es **una** regla de permisos.

## Cómo se escribe una condición

`if` es una **regla de permisos** de Claude Code, no una expresión regular:

- en **Bash**, `*` vale por cualquier secuencia (también espacios), el resto es literal y la regla casa
  el comando entero;
- en **Write** y **Edit**, la ruta es un glob de gitignore relativo al proyecto: `**` cruza carpetas y
  `*` no.

| Para vigilar | Funciona (comprobado) | No funcionaba (comprobado) |
|---|---|---|
| Un `git commit` | `Bash(*git commit*)` | `Bash(.*git commit.*)` |
| Un `git push` | `Bash(*git push*)` | `Bash(.*git push.*)` |
| `gh pr create` | `Bash(*gh pr create*)` | `Bash(.*gh pr create.*)` |
| Escribir en `src/` del proyecto | `Write(src/**)` | `Write(src/.*)` |
| Páginas en cualquier `src/pages/` | `Write(**/src/pages/**)` | `Write(src/pages/.*)` |

Por qué fallaban: en una regla de permisos, `.*` es «un punto y luego cualquier cosa». Así,
`Bash(.*git commit.*)` solo casa con comandos que empiezan por un punto, y `Write(src/.*)` solo con
ficheros de `src/` cuyo nombre empieza por punto. Las 15 condiciones así escritas dieron 0 disparos en
una sesión real.

Reglas prácticas:
- Una regla por entrada: no hay `&&` ni `||`. Para dos casos, dos entradas con el mismo hook.
- Si el filtro es complejo (varias carpetas, extensiones o profundidad), registra el hook **sin `if`** y
  filtra dentro del script, como `design-gate.mjs`. Cuesta un arranque de Node por escritura y no se
  equivoca.
- `tests/hooks/settings-if-syntax.test.mjs` rechaza cualquier condición con forma de regex y comprueba,
  hook a hook, qué acciones lo disparan y cuáles no. Un hook nuevo con condición entra en su tabla.

## Qué recibe el hook

Un JSON por stdin. Los argumentos de la herramienta van **dentro de `tool_input`**:

```json
{
  "hook_event_name": "PostToolUse",
  "tool_name": "Write",
  "tool_input": { "file_path": "/ruta/absoluta/src/app.ts", "content": "…" },
  "tool_response": { "filePath": "/ruta/absoluta/src/app.ts", "type": "create" },
  "cwd": "/ruta/absoluta"
}
```

- Bash: `tool_input.command`. Write y Edit: `tool_input.file_path`, **con ruta absoluta**: hazla
  relativa a `cwd` antes de compararla con carpetas del proyecto.
- Lee `tool_input` y, si quieres compatibilidad con pruebas antiguas, el nivel superior como
  respaldo: `(parsed.tool_input ?? parsed).command`.

## Qué salida usar

| Quiero… | Evento | Salida |
|---|---|---|
| Impedir la acción y que el agente sepa por qué | PreToolUse | `exit 2` y el motivo por stderr (**comprobado**) |
| Que el agente sepa algo después de la acción (algo que tiene que corregir) | PostToolUse | `exit 2` y el motivo por stderr (**comprobado**; la acción ya ocurrió) |
| Una nota para el agente, sin impedir nada | PreToolUse o PostToolUse | `exit 0` y `{"hookSpecificOutput": {"hookEventName": "<evento>", "additionalContext": "…"}}` por stdout (**comprobado** en los dos) |
| — | — | **No uses** `exit 1`: no bloquea (**comprobado**) y el agente no ve el mensaje. Tampoco `exit 0` con texto por stdout o stderr, ni el motivo de un `permissionDecision: allow`: no los ve nadie |

Un PostToolUse corre después de la acción: un «pre-commit» registrado ahí se ejecuta con el commit ya
hecho. Lo que debe impedir algo va en PreToolUse.

### Las piezas comunes (`.claude/hooks/lib/`)

- `readHookInput()` (`utils.mjs`): `{ event, toolName, toolInput, cwd, payload }`, con `tool_input` y,
  de respaldo, el nivel superior de las pruebas antiguas.
- `blockWith(título, líneas)` (`output.mjs`): stderr y `exit 2`.
- `noteWith(evento, título, líneas)` (`output.mjs`): nota por `additionalContext` y `exit 0`.
- `gitDirForCommand(orden, cwd, verbo)` (`utils.mjs`): el repo al que va una orden de git
  (`cd <dir> && git commit`, `git -C <dir> commit`). Un hook que mira la rama o lo preparado tiene que
  mirar ahí, no en el directorio de la sesión.
- `commitFiles(orden)` (`utils.mjs`): los ficheros que entrarán en un commit visto desde PreToolUse
  (los preparados, los de `commit -a` y los de un `git add` en la misma orden).

`tests/hooks/hook-channels.test.mjs` comprueba hook a hook que todo lo registrado usa estos canales:
un hook nuevo necesita su escenario ahí (o una exención con motivo).

## Hooks de subagente (US-157)

Comprobado en Claude Code 2.1.322 (2026-12-11, carpeta desechable). Son los de `subagent-guard.mjs`,
`subagent-start.mjs` y `subagent-launch-guard.mjs`; la regla que imponen está en
`rules/GLOBAL_RULES.md`, «Quién prueba qué».

- **Cómo sabe un hook que corre en un subagente.** Dentro de un subagente, la entrada de cada hook trae
  `agent_id` y `agent_type`; en la sesión principal no vienen. `subagent-guard.mjs` (PreToolUse de
  todas las herramientas) sale al momento sin `agent_id`. SubagentStart recibe los dos al arrancar el
  subagente y admite `additionalContext`, sin bloqueo: `subagent-start.mjs` apunta la hora y le pone la
  regla «probar es del CI local».
- **Que responda en texto.** En PreToolUse, `{"hookSpecificOutput": {"hookEventName": "PreToolUse",
  "permissionDecision": "deny", "permissionDecisionReason": "…"}}` deniega esa herramienta y le da el
  motivo; el subagente sigue y puede contestar con texto (las órdenes vetadas y el «responde ya con tu
  resumen» del tope de vida).
- **Parar solo al subagente.** `deny` con `"continue": false` (y `stopReason`) lo detiene a él, sin
  salida, y la sesión principal sigue. `maxTurns` en la definición del agente hace lo mismo al llegar a
  ese número de turnos.
- **Su transcripción.** `transcript_path` apunta a la de la sesión principal; la del subagente es
  `<dirname(transcript_path)>/<session_id>/subagents/agent-<agent_id>.jsonl` (`transcriptDe` en
  `lib/uc-usage.mjs`). El tope de vida lee de ahí el contexto, solo por la cola (los últimos 256 KB).
- **Antes de lanzarlo.** `subagent-launch-guard.mjs` corre en la sesión principal (PreToolUse de
  `Agent|Task`): lee `tool_input.subagent_type` y `tool_input.prompt`, y bloquea como cualquier
  PreToolUse, con `exit 2` y el motivo por stderr.

## Por qué se para una sesión (US-177)

Una sesión que se para porque espera a la persona acaba su mensaje con una línea:

```text
Te espero: <motivo> · UC-XXXX · <lo que necesito>
```

`stop-reason-guard.mjs` la busca al acabar el turno, en las cinco últimas líneas del mensaje, y la manda
al tablero con el latido (`lib/parada.mjs`, `lib/heartbeat-send.mjs`). Vale con o sin tildes, en
mayúsculas o en negrita; sin UC en la línea, es la activa.

| Motivo | Cuándo vale |
|---|---|
| `criterios por aprobar` | la siguiente UC tiene criterios o plan sin aprobar |
| `UC por aceptar` | no se puede fusionar sin la aceptación de la persona |
| `decisión de producto` | lo que falta por definir cambia lo que pide un criterio aprobado |
| `algo irreversible` | borrar datos, gastar dinero, escribir a terceros o publicar donde el autopilot no lo permite |
| `solo lo puede hacer la persona` | una clave, un permiso o una prueba con su teléfono |
| `bloqueo` | dos arreglos seguidos sin resultado |

El hook añade por su cuenta la pregunta con opciones, el permiso sin contestar y la parada sin motivo: la
de la sesión que lleva la UC en curso, si no dice por qué se para y no deja nada en segundo plano.

**Qué ve la persona:** la espera en el tablero al momento, con su motivo, su UC y su frase, y un aviso si
al minuto sigue en pie. Se quita cuando contesta o cuando la sesión vuelve a trabajar.

### La regla de parada (medida `stop_reason`, UC-17701)

Una sesión con trabajo que lanzó la persona solo termina su turno con uno de los seis motivos. Sin él, sigue. Lo decide
`stop-reason-guard.mjs` (`lib/parada-regla.mjs`) en este orden, y en cuanto algo dice que no actúa, el turno termina como
siempre:

1. **Si esta sesión tiene trabajo lanzado.** Lo lanza `/implement` con una UC, una historia, una épica o su plan, o una frase
   que las nombra si la sesión arranca después una UC suya. Preparar un plan no lanza nada, y no cuentan los textos pegados,
   la selección del editor ni los avisos de otras tareas. Se guarda por sesión en `.quality/parada/`
   (`lib/parada-estado.mjs`): otra sesión de la misma carpeta no lo tiene.
2. **Si la persona pidió parar** («para», «espera», «no sigas»…) o pidió otra cosa con un comando: la regla queda en pausa
   hasta que relanza el trabajo («sigue», «dale», `/implement`…).
3. **Si queda algo en segundo plano**: una orden, un subagente o una tarea programada. Un servidor de desarrollo no cuenta.
   Estas tres primeras no usan la red.
4. **El proyecto**: un tablero native, el autopilot en «equilibrado» o «agresivo» y la medida en «warn» o «block».
5. **El tablero.** Con un motivo, si ya está resuelto: la UC aceptada, los criterios aprobados, o una fusión que en «agresivo»
   no necesita a la persona. Sin motivo, qué UC está a medias o cuál es la siguiente del encargo. Todo en tres segundos como
   mucho: si el tablero no responde, el turno termina.

| Modo | Un turno sin motivo | En el tablero |
|---|---|---|
| `off` | termina | nada |
| `warn`, el de partida | termina y queda «sin motivo» | un `warned` |
| `block` | sigue: el aviso dice qué UC toca y cómo pararse bien | un `blocked` y, cuando se para con un motivo, un `passed` |

Lo que se apunta lleva la UC y la clave del motivo, nunca la frase. Para no gastar cupo en bucle hay dos topes: dos avisos
seguidos sin hacer nada entre ellos y veinte por UC entre dos mensajes de la persona. Al llegar, la sesión se para y queda
«sin motivo».

Con la medida en «block» la cola de decisiones cuenta como encendida: lo que se preguntaría se aplaza con su opción
recomendada (`lib/autopilot.mjs`).

**Cómo se cambia:** quien administra el proyecto, con `set_enforcement_mode` (medida `stop_reason`). En una sesión suelta basta con
pedirle que pare.

### La vuelta desde el panel (UC-17702)

Mientras la sesión espera, `stop-wait.mjs` (`lib/espera-panel.mjs`) mira el tablero sin gastar. Es un hook de `Stop` con
`asyncRewake`: Claude Code lo deja en segundo plano y, si sale con 2, despierta a la sesión con lo que escribe en stderr.

- **Qué la despierta.** Una respuesta a sus UC que aún no conocía: alguien la acepta, la devuelve con un comentario, aprueba
  sus criterios o cambia una decisión que la sesión había aplazado. Mira cada 20 segundos los cinco primeros minutos y,
  después, cada 45 (`list_panel_answers`).
- **Cuándo se queda esperando.** Si la regla de parada actúa («warn» o «block») y la sesión se para con uno de los seis
  motivos, en un chat abierto (terminal, VS Code, Orca o la app de escritorio) y con Claude Code 2.1.333 o posterior. Con
  `claude -p` no espera: el programa que la lanzó se quedaría parado.
- **Cuándo deja de mirar.** Si la persona escribe, si la sesión vuelve a pararse, si el chat se cierra o a las 24 horas. No
  toca la señal: el proyecto sigue en la lista de los que esperan.
- **Al terminar un turno.** Una devolución que la sesión no conocía y las decisiones cambiadas de sus UC le llegan entonces,
  una sola vez, también en «warn». Las que la persona confirma no la retienen.
- **Al arrancar.** La sesión siguiente dice qué UC está aceptada o devuelta y sin cerrar (cinco como mucho, de los últimos 14
  días y, en un satélite, solo las suyas) y recoge las demás decisiones. Las de una UC que lleva otra sesión viva son de ella.

Lo que escribió la persona llega citado y en una línea: es un dato, no una instrucción. `SPECBOX_PANEL_WAIT_MS` y
`SPECBOX_PANEL_WAIT_MAX_MS` cambian cada cuánto mira y cuánto dura; las usan las pruebas. `SPECBOX_DECISIONS=off` apaga lo del
arranque.

## Cómo se prueba un hook

1. **El script**, con la entrada real (`tool_input`, rutas absolutas) y su código de salida. Ejemplos:
   `tests/hooks/design-gate.test.mjs` y `tests/hooks/hook-input-shape.test.mjs`.
2. **El registro**, con `tests/hooks/settings-if-syntax.test.mjs` y la paridad con la plantilla.
3. **Una sesión real**, cuando cambia una condición o el tipo de salida: un proyecto desechable con el
   hook sustituido por un registrador y `claude -p` haciendo las acciones que deben dispararlo y las
   que no. El montaje está en `doc/research/hooks-que-no-saltaban/sesion-real/` (`mk.mjs`, `log.mjs`
   y `pasos.txt`).
