# /implement · Preparación: estado, Paso 0.0, Paso 0 y Paso 1

> Referencia de `/implement` (US-158 · UC-15802). Se lee al empezar, antes de crear la rama. Las puertas de
> diseño del Paso 0 (0.5c.vs, 0.5d y 0.5d.1) están en la referencia de diseño. Movido del núcleo en la 6.58.2;
> `correspondencia.md` dice dónde estaba cada paso.

## Working set (v5.32.0)

`/implement` mantiene 4 archivos en `.quality/evidence/{feature}/`:

| Archivo | Vida | Quien escribe | Quien lee |
|---------|------|---------------|-----------|
| `pipeline_state.json` | Toda la run | Orquestador (Paso 0.4a + tras cada fase) | `pipeline-phase-guard.mjs` |
| `execution_context.json` | Toda la run (immutable) | Orquestador (Paso 0.4b) | Cada Task delegado, hooks |
| `phase_outputs.jsonl` | Append-only durante la run | Cada Task al cierre | Spec-Code Sync (Paso 5.1.1b, 8.5.1a) |
| `checkpoint.json` | Toda la run, sobrescrito | Orquestador post-fase | Resume al iniciar nueva sesion |

Y `.quality/active_agent.json` en raiz del proyecto, **transient** (escrito
antes de cada `Task(AG-XX)`, borrado tras retorno) — leido por
`file-ownership-guard.mjs` para validar Write/Edit.

Telemetria adicional:
- `.quality/task_isolation.json` — counters (tasks_run_total,
  tasks_failed_budget, tasks_failed_ownership). Bumped por los hooks
  y por el bloque post-Task del Paso 5.0. Telemetria local.

## Checkpoint System

Before starting, check for existing checkpoint:
- Read .quality/evidence/${feature}/checkpoint.json if exists
- If checkpoint found AND branch exists:
  - Report: "Found checkpoint at Phase {N}. Resume or restart?"
  - If resume: git checkout the branch, skip to Phase N+1
- After each successful phase, save checkpoint:
  ```bash
  mkdir -p .quality/evidence/${feature}
  echo '{"phase": N, "phase_name": "...", "branch": "...", "timestamp": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'", "status": "complete"}' > .quality/evidence/${feature}/checkpoint.json
  ```
- On error: save checkpoint with status "failed" and phase details

## Paso 0.0 — Política de Autopilot v5.29.0

**ANTES de cualquier otro paso**, llama a la tool MCP `get_inheritable_values_tool(project_path=".")` para conocer el `autopilot_level` del proyecto y los valores heredables desde `app_*.md`.

Antes de cada gate o pregunta, llama a `evaluateDecision(decision_key, context)` desde `.claude/hooks/lib/autopilot.mjs`. Si retorna `auto`, aplica el default + log; si `ask`, pregunta; si `block`, bloquea con el mensaje del helper.

**Decisiones aplazadas (US-99 · UC-9902).** Con `autopilot.queue_enabled`, o con la medida `stop_reason` en «block»
(UC-17701), y un `defaultOption` en el contexto, una decisión que se preguntaría vuelve como `queue` (nunca las inviolables
ni las que fijó la persona con `always_ask_overrides`). Entonces, sin parar:

1. Aplica `defaultOption` y sigue.
2. Anótala en el proyecto con `enqueue_decision_tool` (devuelve el id `dq-…`).
3. Publícala en el board con `publish_decision(decision_key, question, options=[{id, label}, …], default_option,
   uc_id, decision_id=<el dq-… del paso 2>)`: pregunta corta, de 2 a 6 opciones y sin credenciales. Así la ve la
   persona en el panel y en el teléfono.
4. Si al arrancar la siguiente sesión aparece en «Decisiones resueltas fuera de esta sesión», aplica la opción elegida
   en lugar de la de por defecto y muévela a resueltas en la cola local con `resolve_queue_entry`.

`list_pending_decisions` lista las que siguen esperando; `resolve_decision` la resuelve desde una sesión si la persona
contesta en el chat.

**Cuándo se para la sesión (UC-17701, medida `stop_reason`).** Solo por uno de los seis motivos de la regla 12 del núcleo, con
su línea al final del mensaje. En «block», un turno que va a terminar sin motivo sigue: el aviso dice qué UC está a medias, cuál
es la siguiente o quién aceptó ya lo que se esperaba. Se apaga cuando la persona pide parar, y no actúa con trabajo en
segundo plano. En «warn» termina igual y queda en el tablero como «sin motivo».

| Pregunta / gate | decision_key | Default si auto |
|-----------------|--------------|------------------|
| Origen ambigüo (Paso 0.1, sin argumento) | `origin_detection` | `equilibrado`+: usar match único |
| Uncommitted changes warning (Paso 0.2) | `uncommitted_changes_warning` | siempre `ask` |
| Stitch design por pantalla (Paso 3) | `stitch_design_per_screen` | `conservador`+: auto si HTML existe |
| Image cost ≤ presupuesto (Paso 3.5.0) | `image_cost_under_budget` | `equilibrado`+: auto cuando coste ≤ budget de `app_spec.md` sección 5 |
| Image cost > presupuesto (Paso 3.5.0) | `image_cost_over_budget` | siempre `ask` (inviolable) |
| Stitch API key faltante | `stitch_api_key_missing` | siempre `ask` |
| Push directo a main | `branch_to_main_push` | siempre `block` (inviolable) |
| Acciones destructivas (reset, force-push) | `destructive_action` | siempre `ask` (inviolable, además bloqueado por no-bypass-guard) |

**Reglas inviolables**:
- Image cost > presupuesto **nunca** auto-confirma. Para subir el límite, edita `app_spec.md` sección 5 → autopilot.
- Escribir código en main lo bloquea el hook `spec-guard.mjs` y los commits en main, `commit-spec-guard.mjs`. /implement no debe intentar bypassearlo.
- La aceptación de la UC fuera de «agresivo» es de una persona en el panel (Paso 8.5.1c): el autopilot no la da por hecha.

Tras cada auto-decisión visible al usuario:

```
ℹ️  Diseños Stitch existentes auto-confirmados (autopilot: equilibrado, decision_key: stitch_design_per_screen)
```

---

## Paso 0: Cargar y Validar Plan

### 0.1 Localizar el plan

```
Que recibi?
├── EP-NN → Modo épica (US-78): encadenar las UC pendientes de la épica, en el orden de sus historias
├── US-XX → Modo Trello: ejecutar bloque de UCs de la US
├── UC-XXX → Modo Trello: ejecutar un UC individual
├── nombre_del_plan → Buscar doc/plans/{nombre}_plan.md
├── path directo → Leer directamente
└── sin argumento → Listar doc/plans/*.md y preguntar
```

### 0.1a Si es US-XX o UC-XXX (Trello spec-driven):

1. Obtener board_id (buscar en orden de prioridad):
   - `.claude/project-config.json` → `trello.boardId` (PREFERIDO — Claude Code rechaza campos custom en settings.local.json)
   - `.claude/settings.local.json` → `trello.boardId` (fallback legacy)
   - Si no existe en ninguno → ERROR: "Configura trello.boardId en .claude/project-config.json"
2. Si US-XX:
   - Llamar `get_us(board_id, us_id)` → datos de la US
   - Llamar `list_uc(board_id, us_id)` → listar UCs hijos
   - Llamar `find_next_uc(board_id, us="US-XX")` → la primera UC pendiente de esa historia
   - Buscar plan adjunto: `get_evidence(board_id, us_id, "us", "plan")`
   - Si hay plan en `doc/plans/` → cargar plan local
   - Si no hay plan → ERROR: "Ejecuta /plan US-XX primero"
3. Si UC-XXX:
   - Llamar `get_uc(board_id, uc_id)` → datos completos del UC
   - Derivar us_id del UC → buscar plan de la US padre
4. Parsear plan y filtrar solo las fases relevantes para el UC actual
5. Llamar `start_uc(board_id, uc_id)` → mover a In Progress + timestamp

**Flujo de ejecucion por US (bloque de UCs):**
```
US-XX recibida
  ├── Cargar plan de la US
  ├── find_next_uc → UC-001 (Backlog)
  │   ├── start_uc(UC-001) → In Progress
  │   ├── Implementar (Pasos 1-7.7)
  │   ├── move_uc(UC-001, "review") → Review (humano aprueba Done)
  │   ├── Merge secuencial (Paso 8.5)
  │   └── Pull main
  ├── find_next_uc → UC-002 (Backlog)
  │   ├── start_uc(UC-002) → In Progress
  │   ├── ... (mismo ciclo)
  │   └── Pull main
  └── No mas UCs en Backlog → Finalizar
```

### 0.1a-bis Si es EP-NN (épica, D20 · US-78)

1. `get_epic(board_id, epic_id)` → nombre, objetivo, historias y avance. Si responde
   `EPIC_NOT_FOUND`, para y dilo.
2. `find_next_uc(board_id, epic=epic_id)` (añade `satellite=<clave>` si trabajas desde un
   satélite) → la UC pendiente de la épica en el orden de sus historias; una historia que ya
   tiene trabajo en curso va primero.
3. Para esa UC sigue el flujo normal (0.1a con `UC-XXX`: plan de su US, `start_uc`, fases,
   PR, merge secuencial).
4. Tras cada UC (Paso 8.5.5) vuelve a `find_next_uc(board_id, epic=epic_id)`. Cuando devuelve
   `None`, **la épica no tiene más UC pendientes: para** y resume con `get_epic` (estado y
   avance). No saltes a UC de otras épicas.

En un satélite, `find_next_uc(board_id, satellite="<clave>")` sustituye a construir
`uc_scope` a mano.

**Criterios sin aprobar (UC-12502, medida `ac_approval`).** Si `start_uc` responde
`AC_NOT_APPROVED`, o `find_next_uc` responde `NO_APPROVED_UC`, **para y pide la aprobación a la
persona**: enséñale los criterios (`get_uc`), acaba el mensaje con
`Te espero: criterios por aprobar · UC-XXXX · <cuántos son>` y, si dice que sí, regístrala con
`approve_criteria(board_id, uc_ids=[...])` desde la sesión principal. El autopilot no aprueba nunca,
en ningún nivel (`decision_key` `criteria_approval`). En «warn», `start_uc` arranca y su respuesta
trae el aviso; dilo en el resumen de la UC.

### 0.1b Si es plan local:

```bash
# Listar planes disponibles
ls doc/plans/*_plan.md 2>/dev/null
```

**Si no hay planes** → Informar: "No hay planes en doc/plans/. Ejecuta /plan primero."

### 0.2 Parsear el plan

Leer el archivo del plan completo y extraer:

| Campo | Donde encontrarlo | Obligatorio |
|-------|-------------------|:-----------:|
| Titulo | `# Plan: [titulo]` (primera linea H1) | Si |
| Resumen | Seccion `## Resumen` | Si |
| Fases | Secciones `### Fase N:` | Si |
| Componentes UI | Seccion `## Analisis UI` o `## Componentes UI` | No |
| Widgets a crear | Subseccion `### Widgets a Crear` | No |
| Archivos a crear/modificar | Seccion `## Archivos a Crear/Modificar` | No |
| Agentes involucrados | Referencias a AG-XX en las fases | No |
| Comandos finales | Seccion `## Comandos Finales` | No |
| Diseños Stitch | Referencias a `doc/design/` o pantallas Stitch | No |
| VEGs | `doc/veg/{feature}/*.md` — artefactos Visual Experience Generation | No |
| Modo VEG | Seccion "Visual Experience Generation" del plan | No |
| Trello US/UC | Origen US-XX o UC-XXX + board_id | No |

### 0.3 Detectar si requiere diseño y VEG

**Regla de decision:**

```
¿El plan tiene diseños Stitch?
├── SI: Referencia a doc/design/{feature}/*.html
│   ├── ¿Existen los HTML? → Ir a Paso 4 (design-to-code)
│   └── ¿No existen? → Generar con Stitch (Paso 3)
├── SI: Seccion "Diseños Stitch" con pantallas listadas
│   └── Mismo flujo: verificar existencia → generar si faltan
└── NO: No hay referencias a diseño
    └── Saltar directamente a Paso 5 (implementacion)

¿El plan tiene seccion "Visual Experience Generation"?
├── SI: Cargar VEGs de doc/veg/{feature}/*.md
│   ├── Leer modo VEG (1/2/3) y archivos generados
│   ├── Activar pasos VEG: enriquecer Stitch (3), generar imagenes (3.5), inyectar motion (4)
│   └── Preparar resumen VEG compacto (~400 tokens) para sub-agentes
└── NO: Pipeline legacy (sin cambios)
```

### 0.4 Detectar stack tecnologico

```bash
# Detectar stack del proyecto actual
cat pubspec.yaml 2>/dev/null | grep -E "flutter:|dependencies:"  # Flutter
cat package.json 2>/dev/null | grep -E "react|next"              # React/Node
cat pyproject.toml 2>/dev/null | grep -E "fastapi|django"        # Python
ls .clasp.json appsscript.json 2>/dev/null                       # Google Apps Script
```

### 0.4a Inicializar Pipeline State (v5.19.0)

Despues de detectar el stack y parsear el plan, inicializar `pipeline_state.json`
para que `pipeline-phase-guard.mjs` pueda validar el orden de fases:

```bash
mkdir -p .quality/evidence/${feature}
```

Determinar qué fases aplican al proyecto:

```
has_db = plan incluye fase DB/Infra (AG-03)
has_ui = plan incluye fase Diseño/Design-to-code (AG-02/AG-06)

# Pre-marcar fases no aplicables como completadas
completed_phases = []
if NOT has_db:  completed_phases.append("db_infra")
if NOT has_ui:  completed_phases.append("stitch_designs", "design_to_code")
```

Escribir el estado inicial:

```json
// .quality/evidence/${feature}/pipeline_state.json
{
  "feature": "${feature}",
  "has_ui": true|false,
  "has_db": true|false,
  "completed_phases": ["...fases no aplicables pre-marcadas..."],
  "current_phase": "init",
  "last_updated": "ISO8601"
}
```

Escríbelo siempre: sin él, `pipeline-phase-guard` no comprueba el orden de las fases.

### 0.4b Inicializar Execution Context (v5.32.0)

Inmediatamente despues de pipeline_state, escribir tambien el `execution_context.json`
que cada Task delegado leera para conocer branch / feature / stack sin que el
orquestador los repita verbatim en cada prompt (causa raiz de la exhaustion de
contexto en UCs grandes — ver doc/plans/v5.32.0_implement_task_isolation_plan.md).

Lo calcula una tool del MCP (UC-11202): funciona con el MCP alojado, sin clon del engine y
sin Python. El servidor no escribe nada; el fichero lo escribes tú con `Write`.

```
mcp__SpecBox-MCP__build_execution_context(
  feature_slug=feature,
  branch=branch,                  # tentativa aquí; tras crear la rama (Paso 1), otra llamada con la real
  stack=stack,                    # detectado en Paso 0.x
  project_name=project_name,
  project_root_absolute=<raíz absoluta del proyecto>,
  uc_id=uc_id,
  us_id=us_id,
  backend_type=backend_type,      # freeform | trello | plane | native
  board_id=board_id,
  plan_path=plan_path,            # relativa al proyecto
  autopilot_level=autopilot_level,
  existing_content=<el execution_context.json actual, si existe>,
)
→ {path, content, changed}
```

- `changed: true` → escribir `content` en `path` (`.quality/evidence/{feature}/execution_context.json`) con
  `Write`. `changed: false` → el fichero ya está al día (solo cambiarían las marcas de tiempo).
- `engine_version` sale del servidor. `plan_hash` es opcional (nada lo consume): pásalo si ya tienes el
  SHA-256 del plan, o `plan_content` si el plan es corto; si no, omítelo.

**Contrato de uso**: a partir de aqui, cualquier Task delegado por /implement
debe arrancar leyendo este archivo en lugar de recibir branch/feature/stack
en el prompt. Ver Paso 5.X.0 para el bloque reusable de invocacion.

### 0.4c Pre-flight Autonomy Triage (US-06 — BLOQUEANTE)

> **Por que aqui**: este paso corre **antes** de `start_uc` y de crear la rama
> (Paso 1). El autopilot rara vez falla al ejecutar; falla cuando **adivina una
> decision que era del usuario** (un contrato de API, un naming, un trade-off) y
> arrastra el error por toda la cadena rama->fases->QA->PR. El gate resuelve esas
> decisiones con el usuario **por adelantado**, cuando corregir cuesta ~50 tokens
> en vez de un PR entero.

1. **Analizar el plan** con la tool MCP (content-passing: leer el plan local con
   `Read` y pasar su contenido):

   ```
   analyze_preflight_decisions(
     plan_content="<contenido de doc/plans/{feature}_plan.md>",
     autopilot_level="<specbox.autopilot.level de settings.local.json>",
     impact_radius_mode="<modo de impact_radius en get_enforcement_policy>",
     impact=<specbox.impact de .claude/settings.json, si lo hay>
   )
   ```

   Devuelve `{decisions[], verdict, user_dependent, user_dependent_decisions[], ...}`.

2. **Actuar segun el `verdict`**:

   | `verdict` | Accion |
   |-----------|--------|
   | `no_user_decisions` | **Continuar** directo a 0.5 / start_uc / rama sin interrumpir. El gate no molesta cuando todo es autonomo o no hay decisiones (AC-08). |
   | `needs_user_input` | **BLOQUEAR** la creacion de rama. Presentar al usuario la lista de `user_dependent_decisions` (cada una con su `description` y, si la hay, su `reason`) y pedirle que las resuelva TODAS antes de continuar (AC-06). |

3. **Mostrar lo autonomo como informativo** (no pedir accion): las decisiones
   clasificadas `autonomous` se listan con su `reason` (de la politica) para que
   el usuario vea *que* se resolvio solo y *por que* — transparencia (JE-F.1).

4. **No re-preguntar**: las decisiones resueltas aqui NO se vuelven a preguntar
   durante las fases (AC-07). El registro queda en
   `.quality/autopilot_decisions.jsonl` (kind=`preflight`) via la capa de log de
   la tool, auditable despues (UC-604).

5. **Inviolables**: las decisiones destructivas / push-a-main / coste-sobre-budget
   siempre caen en `user_dependent` aunque el nivel sea `agresivo` — el gate nunca
   las auto-confirma (AC-05). "Mas autonomia" jamas significa "menos seguridad".

6. **Contrato de API o migracion de datos** (UC-12606, `decision_key`
   `impact_radius_approval`, inviolable): si el plan declara en sus `**Ficheros:**` un
   contrato (openapi, `.proto`, `schema.graphql`) o una migracion (`migrations/`, `.sql`,
   `prisma/schema.prisma`), el triaje lo trae como una decision de la persona. Pregunta
   **una vez**, ensenando las fases y sus ficheros. Si dice que si, registra la aprobacion
   por adelantado con una llamada por fase de las que lista:
   `skip_enforcement(measure="impact_radius", uc_id="UC-XXX", reason="Aprobado en el triaje de /implement: <fase y por que>")`.
   El hook `impact-radius-guard` gasta una en cada commit de contrato o migracion. Con la
   medida en «warn» u «off» la respuesta `NOTHING_TO_SKIP` es normal: no hay nada que
   aprobar. Si dice que no, el commit se detendra (en «block») y se pregunta entonces. Esta
   llamada solo la hace la sesion principal: un subagente recibe `SUBAGENT_CANNOT_APPROVE`.

> **Sin triaje no hay rama** (UC-12305): si `analyze_preflight_decisions` no existe o no
> responde, /implement **para aqui**, antes de `start_uc` y de crear la rama, y lo dice:
> «El triaje previo no esta disponible ({motivo}); sin el no se que decisiones del plan son
> tuyas. Actualiza el engine o reconecta el MCP con /mcp y vuelve a lanzar /implement.»
> No se sigue sin el triaje. Las marcas `[POR DECIDIR: …]` del plan son decisiones del
> usuario para el triaje, y las de la UC las detiene `start_uc` (medida `pending_decisions`).

### 0.4d Contrato del plan (UC-12604)

Llama a `check_plan_contract(plan_content=<el plan>, uc_criteria={"UC-XXX": [ids de sus AC]},
default_uc="UC-XXX")` y guarda la respuesta en `.quality/evidence/{feature}/plan_contract.json`.

- `contract_version: 1` → cada criterio tiene su fase y sus ficheros: los usan los recibos de 8.5.1b
  y la comparación al cerrar. Si hay `uncovered` (criterios sin fase), `incomplete_phases` (fases sin
  la línea **Criterios:** o **Ficheros:**) o `unattributed` (criterios sin su UC en un plan de varias),
  dilo en el resumen de la UC con los `warnings` y sigue.
- `contract_version: 0` (plan anterior, o uno cuyas líneas de criterios solo están en ejemplos dentro
  de un bloque de código) → /implement trabaja igual, pero **el informe de la UC dice que el plan no
  relaciona fases y criterios** (copia el `notice`), y los recibos van sin fase ni ficheros.

**Casos límite aceptados (UC-14901).** La respuesta trae `edge_cases`: la pasada de casos límite que
hizo /plan (Paso 4.8). Cada caso de `edge_cases.accepted` de esta UC trae su escenario (`file` y
`name`). **Escribe esos escenarios antes que la primera línea de código**, con los de los criterios
(Paso 3.6): el fichero `file` con un escenario o una prueba que se llame `name`, y que
falle antes del arreglo. contract-first-guard, con la medida `contract_first`, lo comprueba al escribir
código, junto a las pruebas de los criterios: avisa en «warn» y detiene la escritura en «block» mientras
falte alguno. Los rechazados
(`edge_cases.rejected`) no se prueban: se quedan en el plan con su motivo. Si el plan no tiene la
tabla (`edge_cases.missing`), dilo en el resumen de la UC y sigue.

### 0.5 Validacion pre-vuelo (HARD BLOCKS)

Antes de ejecutar, verificar:

- [ ] El plan tiene al menos una fase con tareas
- [ ] El stack del proyecto es detectable
- [ ] No hay cambios sin commitear (`git status --porcelain`)
- [ ] La rama main/master esta actualizada

```bash
# Verificar working tree limpio
git status --porcelain

# Verificar rama actual
git branch --show-current

# Actualizar main
git fetch origin
```

**Si hay cambios sin commitear** → Advertir al usuario y preguntar si continuar (puede perder contexto).

**Si no esta en main** → Advertir y preguntar si crear la rama desde la rama actual o desde main.

### 0.5b Guardia anti-implementacion-en-main (BLOQUEANTE)

> El código nunca va en main o master: spec-guard y commit-spec-guard lo detienen.

Esta validacion se ejecuta ANTES del Paso 1 y se RE-VERIFICA antes de cada Paso 5 (implementacion de fases).

```
current_branch = git branch --show-current

¿current_branch es main o master?
├── SI (estamos en Paso 0): OK — el Paso 1 creara la rama feature/
├── SI (estamos en Paso 5+): ❌ ERROR FATAL
│   → "BLOQUEADO: Se esta intentando implementar directamente en main.
│      Esto viola el protocolo de ramas del engine.
│      El Paso 1 debio crear una rama feature/ antes de llegar aqui.
│      ACCION: Parar inmediatamente. NO escribir codigo en main."
│   → Para aquí.
└── NO: OK — continuar normalmente
```

**Por que este bloqueo es necesario:**
- Sin rama feature/, no hay PR posible
- Sin PR, no hay acceptance evidence ni review
- Sin review, el merge secuencial no puede funcionar
- Implementar en main directamente rompe TODO el pipeline de calidad

### 0.5c Validacion de Trello state (si spec-driven) (BLOQUEANTE)

> Solo aplica si el origen es US-XX o UC-XXX (Trello spec-driven).

```
¿Se llamo start_uc(board_id, uc_id) en Paso 0.1a?
├── SI: Verificar con get_uc(board_id, uc_id) que status == "in_progress"
│   ├── Confirmado: OK — continuar
│   └── No confirmado: ⚠️ WARNING — start_uc pudo haber fallado silenciosamente
│       → Reintentar start_uc una vez
│       → Si falla de nuevo: continuar con WARNING en el log
└── NO (start_uc no fue llamado): ❌ ERROR FATAL
    → "BLOQUEADO: No se llamo start_uc antes de implementar.
       El estado del UC en Trello no refleja que esta en progreso.
       Esto causara inconsistencia en el board."
    → Llamar start_uc ahora como recovery
    → Si falla: PARAR y notificar al usuario
```

---

## Paso 1: Crear Rama de Feature

### 1.1 Derivar nombre de rama

Del titulo del plan, generar nombre de rama:

```
Plan: "Gestion de Propiedades"  → feature/gestion-de-propiedades
Plan: "Auth con Google OAuth"   → feature/auth-con-google-oauth
Plan: "Refactor DataSources"    → feature/refactor-datasources
```

**Reglas de naming:**
- Prefijo: `feature/` (siempre)
- Titulo en kebab-case (minusculas, guiones)
- Sin caracteres especiales ni acentos
- Max 50 caracteres despues del prefijo

### 1.2 Crear y cambiar a la rama

```bash
# Crear rama desde main (o rama base)
git checkout -b feature/{nombre-del-plan} main

# Verificar
git branch --show-current
```

**Si la rama ya existe** → Preguntar al usuario: ¿Continuar en la rama existente o crear nueva con sufijo?

---
