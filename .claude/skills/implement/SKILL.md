---
name: autopilot-implement
description: >
  Autonomous implementation from a plan file. Creates feature branch,
  implements all phases, generates Stitch designs if needed, converts
  designs to code, runs QA validation, and creates GitHub PR.
  Use when the user says "implement plan", "execute plan", "autopilot",
  or references implementing a previously created plan.
disable-model-invocation: true
---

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

# /implement (Global)

Autopilot de implementacion: lee un plan, crea rama, ejecuta todas las fases, genera diseños si aplica, valida con QA, commitea y crea PR.

## Uso

```
/implement [plan]
```

**Origenes soportados:**
- `US-XX` → User Story de Trello (ejecuta todos los UCs en secuencia)
- `UC-XXX` → Use Case individual de Trello
- `nombre_del_plan` → Busca `doc/plans/{nombre}_plan.md`
- `doc/plans/mi_plan.md` → Path directo al archivo del plan
- Sin argumento → Lista planes disponibles en `doc/plans/` y pregunta cual ejecutar

---

## Paso 0.0 — Política de Autopilot v5.29.0

**ANTES de cualquier otro paso**, llama a la tool MCP `get_inheritable_values_tool(project_path=".")` para conocer el `autopilot_level` del proyecto y los valores heredables desde `app_*.md`.

Antes de cada gate o pregunta, llama a `evaluateDecision(decision_key, context)` desde `.claude/hooks/lib/autopilot.mjs`. Si retorna `auto`, aplica el default + log; si `ask`, pregunta como en v5.28; si `block`, bloquea con el mensaje del helper.

**Decisiones aplazadas (US-99 · UC-9902).** Con `autopilot.queue_enabled` y un `defaultOption` en el contexto, una
decisión que se preguntaría vuelve como `queue` (nunca las inviolables ni las que fijó la persona con
`always_ask_overrides`). Entonces, sin parar:

1. Aplica `defaultOption` y sigue.
2. Anótala en el proyecto con `enqueue_decision_tool` (devuelve el id `dq-…`).
3. Publícala en el board con `publish_decision(decision_key, question, options=[{id, label}, …], default_option,
   uc_id, decision_id=<el dq-… del paso 2>)`: pregunta corta, de 2 a 6 opciones y sin credenciales. Así la ve la
   persona en el panel y en el teléfono.
4. Si al arrancar la siguiente sesión aparece en «Decisiones resueltas fuera de esta sesión», aplica la opción elegida
   en lugar de la de por defecto y muévela a resueltas en la cola local con `resolve_queue_entry`.

`list_pending_decisions` lista las que siguen esperando; `resolve_decision` la resuelve desde una sesión si la persona
contesta en el chat.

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
   - Llamar `find_next_uc(board_id)` → determinar primer UC a ejecutar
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
persona**: enséñale los criterios (`get_uc`) y, si dice que sí, regístrala con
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

**IMPORTANTE**: Este archivo es OBLIGATORIO. Sin el, `pipeline-phase-guard.mjs` permite todo
(modo permisivo). Con el, enforce mecánico del orden de fases.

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
(Paso 5, pruebas primero): el fichero `file` con un escenario o una prueba que se llame `name`, y que
falle antes del arreglo. contract-first-guard, con la medida `contract_first`, lo comprueba al escribir
código: avisa en «warn» y detiene la escritura en «block» mientras falte alguno. Los rechazados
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

> **REGLA INNEGOCIABLE**: Nunca se puede implementar directamente en main/master.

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
│   → PARAR el pipeline. No continuar bajo ninguna circunstancia.
└── NO: OK — continuar normalmente
```

**Por que este bloqueo es necesario:**
- Sin rama feature/, no hay PR posible
- Sin PR, no hay acceptance evidence ni review
- Sin review, el merge secuencial no puede funcionar
- Implementar en main directamente rompe TODO el pipeline de calidad

### 0.5c.vs Visual Identity Gate (si UC tiene pantallas) (BLOQUEANTE)

> **REGLA**: No se puede implementar UI sin identidad visual configurada.
> Este gate impide generar diseños genéricos que no representan la marca del producto.
> Se ejecuta ANTES del Design Gate (0.5d) porque sin brand kit los diseños carecen de sentido.

```
¿El UC/plan tiene pantallas listadas?
├── No tiene pantallas → SKIP (gate no aplica, UC sin UI)
└── Tiene pantallas → Verificar identidad visual:
    │
    ¿Existe doc/brand/brand_kit/SKILL.md?
    ├── SI → OK — brand kit configurado, continuar
    └── NO → Verificar mas:
        │
        ¿Existe stitch.designSystemAssetId en .claude/settings.local.json?
        ├── SI → OK — Design System configurado (brand kit parcial aceptable)
        └── NO → Verificar si el proyecto usa Stitch:
            │
            ¿Existe stitch.projectId en .claude/settings.local.json
             O existen doc/design/**/*.html?
            ├── NO → SKIP (proyecto no usa Stitch, gate no aplica)
            └── SI → ❌ BLOCKED
                "❌ BLOCKED: Visual identity not configured.
                 This project uses Stitch but has no brand kit or Design System.
                 Without visual identity, designs are generic and inconsistent.

                 Run /visual-setup first to configure:
                 - Brand Kit (colors, typography, CSS tokens)
                 - Design System in Stitch (applied automatically to every screen)
                 - VEG base (visual directives for sub-agents)
                 - Prompt template (reusable structure for Stitch generation)

                 /visual-setup takes ~5 minutes and only needs to run once per project."
                → PARAR. No continuar bajo ninguna circunstancia.
```

```bash
# Verificacion rapida
ls doc/brand/brand_kit/SKILL.md 2>/dev/null
cat .claude/settings.local.json 2>/dev/null | grep -c "designSystemAssetId"
```

**Por que este bloqueo es necesario:**
- Sin brand kit, Stitch genera con paleta y tipografia por defecto
- Los diseños resultantes no representan la marca del producto
- design-to-code hereda el estilo generico, creando deuda visual
- Cada pantalla generada sin brand kit es una pantalla que hay que rehacer
- `/visual-setup` solo se ejecuta UNA VEZ por proyecto (~5 min) y resuelve el problema permanentemente

### 0.5d Stitch Design Gate (si UC tiene pantallas) (BLOQUEANTE)

> **REGLA**: No se puede generar codigo de presentacion sin diseños Stitch previos.
> Este gate impide que el agente en modo autopilot salte el paso de diseño.

```
¿El UC/plan tiene pantallas listadas?
  pantallas = extraer campo "screens" o "pantallas" del UC/plan
  ├── pantallas vacías o no definidas → SKIP (gate no aplica, UC sin UI)
  └── pantallas definidas → Verificar diseños:
      │
      Para cada pantalla listada:
        ¿Existe doc/design/{feature}/*.html con HTML correspondiente?
        ├── SI → OK
        └── NO → Acumular en lista missing_designs[]
      │
      ¿missing_designs está vacío?
      ├── SI → OK — todos los diseños existen, continuar
      └── NO → Verificar campo stitch_designs del plan:
          │
          ¿stitch_designs == "PENDING"?
          ├── SI → ❌ BLOCKED
          │   "❌ BLOCKED: Stitch designs pending for UC-XXX.
          │    The plan has stitch_designs: PENDING — designs were not generated.
          │    Run /plan first to generate Stitch designs, or create them manually
          │    in doc/design/{feature}/ before running /implement."
          │   → PARAR. No continuar bajo ninguna circunstancia.
          └── NO (campo no existe o no es PENDING) → ❌ BLOCKED
              "❌ BLOCKED: No Stitch designs found for UC-XXX.
               Missing designs for screens: {missing_designs[]}
               Expected location: doc/design/{feature}/
               Run /plan first or generate designs manually."
              → PARAR. No continuar bajo ninguna circunstancia.
```

**Verificacion concreta:**
```bash
# Contar HTMLs de diseño existentes para el feature
ls doc/design/${feature}/*.html 2>/dev/null | wc -l

# Si es 0 y el UC tiene pantallas → BLOCKED
```

**Por que este bloqueo es necesario:**
- Sin diseños previos, el design-to-code genera UI sin referencia visual
- El agente en autopilot inventa layouts que no fueron aprobados por el usuario
- Se pierde la trazabilidad diseño → codigo que vigila el hook `design-gate`
- El resultado es UI generica en lugar de UI intencional derivada de VEG/Stitch

### 0.5d.1 Retrofit: Enforcement progresivo para proyectos legacy

> Para proyectos con codigo UI pre-v4.2.0, el Design Gate aplica enforcement
> progresivo basado en el nivel de compliance del proyecto.

```
¿Existe baseline de design compliance?
  .quality/scripts/design-baseline.sh . → leer enforcementLevel
  │
  ├── L0 (compliance < 30%): Proyecto legacy, mucho codigo sin Stitch
  │   → Paso 0.5d se comporta como WARNING, no BLOCK
  │   → Mensaje: "⚠️ Design compliance L0: {rate}%. UC-XXX no tiene diseños.
  │     Recomendacion: ejecutar /plan para generar diseños antes de implementar.
  │     Este proyecto esta en modo retrofit — el gate no bloquea aun."
  │   → Continuar implementacion (el codigo se genera sin diseño)
  │   → la trazabilidad de diseño (design-gate) avisa como INFO, no CRITICAL
  │   → /check-designs muestra deuda de diseño acumulada
  │
  ├── L1 (compliance 30-79%): Proyecto en transicion
  │   → Paso 0.5d BLOQUEA solo si el plan es nuevo (post-v4.2.0)
  │   → Planes legacy (sin campo stitch_designs) → WARNING + continuar
  │   → Planes nuevos (con campo stitch_designs) → BLOCK si PENDING/missing
  │   → trazabilidad de diseño: CRITICAL solo en archivos nuevos del diff
  │   → Archivos existentes modificados: WARNING (no CRITICAL)
  │   → complianceRate solo puede subir (ratchet)
  │
  └── L2 (compliance >= 80%): Proyecto alineado
      → Paso 0.5d BLOQUEA siempre (comportamiento estandar)
      → trazabilidad de diseño: CRITICAL en todo archivo de presentation/pages/
      → Sin excepciones — el proyecto ya esta alineado
```

**Como migrar de L0 a L2 progresivamente:**

1. **Fase 1 (L0 → L1)**: Ejecutar `/check-designs` para ver deuda. Al implementar
   features nuevas, usar `/plan` con Stitch. Cada feature alineada sube el rate.
   Al alcanzar 30% → upgrade automatico a L1.

2. **Fase 2 (L1 → L2)**: Aprovechar cada modificacion de features existentes para
   generar diseños Stitch retroactivos. Usar `/plan feature:nombre_existente` para
   generar diseños de features legacy que se estan tocando. Al alcanzar 80% → L2.

3. **Fase 3 (L2 estable)**: Todo nuevo codigo pasa por Stitch. La deuda legacy
   restante se resuelve en sprints dedicados o cuando se toca el codigo.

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

## Paso 2: Orquestacion por Sub-Agentes (Aislamiento Estricto)

> **REGLA**: El orquestador NUNCA implementa codigo. Solo planifica, delega y consolida.
> Ver `rules/GLOBAL_RULES.md` seccion "Aislamiento Estricto del Orquestador".

### 2.1 Mapeo de fases a sub-agentes

Cada fase del plan se ejecuta en un **sub-agente (`Agent`, `subagent_type: "specbox-fase"`) con contexto limpio e independiente**.

| Fase del plan | Sub-agente | Contexto que recibe |
|---------------|------------|---------------------|
| Preparacion DB | AG-03 DB Specialist | Schema del plan + patrones infra/{db}/ |
| Diseño UI | AG-06 Design Specialist (en la sesión principal, Paso 3: usa el MCP) | Pantallas del plan + config Stitch |
| Design-to-code | AG-02 UI/UX Designer | HTMLs generados + patrones del stack |
| Feature Structure | AG-01 Feature Generator | Seccion de la fase + arquitectura del stack |
| Apps Script | AG-07 Apps Script | Seccion de la fase + patrones GAS |
| n8n / Workflows | AG-05 n8n Specialist | Seccion de la fase + patrones n8n |
| QA / Tests | AG-04 QA Validation | Archivos creados en fases previas (paths) |

> **Con qué se lanza cada fase (US-157 · UC-15701).** AG-XX es el **rol**: va en el encargo y en
> `.quality/active_agent.json` (file ownership). El subagente se lanza siempre con la herramienta `Agent` y
> `subagent_type: "specbox-fase"`, el agente de fase (`.claude/agents/specbox-fase.md`: lee, edita y prueba
> solo lo que toca, sin el CLAUDE.md del proyecto ni herramientas MCP, 150 turnos como mucho). Con la UC
> activa, el hook `subagent-launch-guard` no deja lanzar una fase sin tipo, con un genérico
> (`general-purpose`, `claude`) o con `fork`. Lo que necesita herramientas MCP (los diseños con Stitch del
> Paso 3) lo hace la sesión principal. Si el proyecto no tiene la definición, `specbox hooks update` la
> instala.

> **Sin revisiones en cadena (UC-14903, 6.53.0).** /implement ya no lanza AG-08 (Quality Audit),
> AG-09a (Acceptance Tests), AG-09b (Acceptance Gate) ni un evaluador aislado: la calidad la mide el
> CI local (`bash scripts/ci-local.sh` o el `ci:local` del proyecto: lint, pruebas, cobertura con
> trinquete), el contrato y las pruebas de aceptación los escribe **la misma sesión** que implementa
> (Paso 7.5), y el recibo de cada criterio es el resultado de su prueba (Paso 7.7). Fuera del autopilot
> «agresivo», antes de fusionar acepta una persona en el panel (Paso 8.5.1c). Las definiciones de
> `agents/` siguen ahí para `/audit` y `/acceptance-check`.

### 2.2 Orden de ejecucion (secuencial)

```
Orquestador: Parsea plan → Extrae fases → Persiste plan en Engram
  |
  ├─ Task(AG-03): DB/Infra → reporte → mem_save → checkpoint
  ├─ Orquestador: Diseño Stitch (Paso 3, si aplica; usa el MCP) → checkpoint
  ├─ Task(AG-02): Design-to-code (si aplica) → reporte → checkpoint
  ├─ Task(AG-01): Feature → reporte → mem_save → checkpoint
  ├─ Task(AG-07): Apps Script (si aplica) → reporte → checkpoint
  ├─ Task(AG-05): n8n (si aplica) → reporte → checkpoint
  ├─ Task(Orq.): Integracion (DI, routing) → commit
  ├─ Task(AG-04): QA → reporte → checkpoint
  ├─ Orquestador: contrato y pruebas de aceptación (misma sesión) → CI local → recibos
  |
  └─ Orquestador: Consolida → Push → PR → mem_session_summary
```

Cada `Task(AG-XX)` es un subagente lanzado con `Agent` y `subagent_type: "specbox-fase"` (2.1).

### 2.3 Protocolo de delegacion por fase

Para cada fase, el orquestador ejecuta:

```
1. PREPARAR contexto (max ~20,000 tokens — v5.24.0 expandido para Opus 4.7):
   - Extraer SOLO la seccion de la fase del plan
   - Cargar overview de arquitectura del stack (~500 words max)
   - Listar archivos que la fase va a modificar (paths, no contenido)
   - Incluir checkpoint de la fase anterior

2. LANZAR sub-agente (herramienta Agent, subagent_type: "specbox-fase"):
   - Contexto limpio e independiente, sin el CLAUDE.md del proyecto
   - Read/Edit/Write/Bash/Grep/Glob
   - Prueba solo lo que toca: lint, compilación y las pruebas de lo que toca (los ficheros de la fase)
   - El CI local, la mutación, las e2e y la aceptación son de la sesión principal (Pasos 7.1-7.7):
     el encargo no los pide

3. RECIBIR reporte estructurado:
   - files_created, files_modified, lint_result, tests_result, phase_status, errors

4. CONSOLIDAR:
   - mem_save con tags "phase,{N},{feature}"
   - checkpoint.json
   - Si failed → Self-Healing
   - Si complete → commit + siguiente fase
   - DESCARTAR contexto del sub-agente excepto resumen
```

---

## Paso 3: Generar Diseños en Stitch (si faltan)

> Solo ejecutar si el plan referencia diseños que NO existen aun.

### 3.1 Verificar HTMLs existentes

```bash
# Buscar HTMLs de diseño referenciados en el plan
ls doc/design/{feature}/*.html 2>/dev/null
```

### 3.2 Detectar configuracion Stitch

Igual que `/plan` 6.0: `stitch.projectId` en `.claude/settings.local.json` (o en el global). La
clave la envía el ayudante de cabeceras en cada petición (UC-11301): comprobar que `stitch.apiKey`
existe sin leer su valor y no llamar a `stitch_set_api_key` (obsoleta). Si no hay proyecto,
`/plan` 6.0a (Stitch Config Gate): preguntar, nunca inventarlo.

### 3.3 Generar pantallas faltantes (misma cadena que `/plan`, US-91 · UC-9103)

Las pantallas que faltan se generan **con la cadena del Paso 6 de `/plan`**, no llamando a Stitch
directamente. Esa cadena valida el prompt, lleva el DESIGN.md del proyecto como contexto y marca el
resultado como candidato (D18). Para cada pantalla del plan que no tenga HTML:

1. **Brief y dirección.** Si faltan `doc/design/{feature}/{pantalla}.brief.md` o `.direction.md`,
   ejecutar antes `/design-review brief` y `direction`: sin brief no hay diseño.
2. **Prompt** como en `/plan` 6.2 (siempre Light Mode, sin valores de diseño inventados), con el
   bloque «Visual Direction» de la dirección y, si hay VEG activo, sus directivas (abajo).
3. **Validar** con `validate_stitch_prompt` (`/plan` 6.3.1; con MCP remoto,
   `design_md_content=<doc/design/DESIGN.md>`) y actuar según su resultado: `normalized_prompt` con
   avisos, `split_prompts` si hay que dividir.
4. **Generar** con `stitch_generate_screen_v2` (`/plan` 6.3.2), una pantalla a la vez. El pipeline
   ya reintenta (`edit_baseline → variants_refine → regenerate`): no se reintenta a mano.
5. **Guardar** con `stitch_fetch_screen_code` en `doc/design/{feature}/{screen_name}.html`, con el
   `html_banner` de la respuesta como **primera línea** (`/plan` 6.4): el fichero es un candidato
   para decidir disposición y flujo, nunca fuente de producción.
6. **Medir el candidato** como en `/plan` (6.4b): `verify` y `verdict.mjs --solo-medidas`, sin
   revisor; una edición como mucho si mide un hallazgo alto, y se queda la mejor versión. En autopilot
   avisa y sigue.
7. **Registrar** el prompt en `doc/design/{feature}/{feature}_stitch_prompts.md` (`/plan` 6.5).

**Prohibido aquí:** `mcp__stitch__generate_screen_from_text` y `mcp__stitch__get_screen`
directos. Se saltan la validación del prompt, el DESIGN.md y la marca de candidato.

**Si hay VEG activo**: Enriquecer cada prompt Stitch con las directivas del Pilar 3 (Diseno):

```
Visual Direction (from VEG - {target_name}):
- Density: {density}, Whitespace: {whitespace}
- Visual hierarchy: {style}, CTA prominence: {prominence}
- Typography: headings {weight}, body {spacing}, hero {scale}
- Section separation: {separation_style}
- Mood: {mood} — this should FEEL {JTBD emocional}
- Data presentation: {data_style}

Image Placeholders (generate with placeholder boxes):
- Hero: [{type}] {description from VEG Pilar 1}
- (mark each with [IMAGE: {id}] for later replacement)
```

**Reglas:**
- Una pantalla a la vez (la API tarda minutos)
- NO preguntar entre pantallas (modo autopilot) — generar todas las que falten
- Si una pantalla sale con `outcome: "failed"`, registrar sus `attempts[]` y continuar con las
  demas; con `ok_degraded`, avisar de que salio en Flash

---

## Paso 3.5: Generar Imagenes con MCP (si hay VEG activo)

> Prerequisito: VEG activo con prompts de imagen definidos (Pilar 1).
> Si el MCP de imagenes no esta configurado → registrar prompts pendientes y continuar.

### 3.5.0 Advertencia de costes

**OBLIGATORIO**: Antes de generar imagenes, informar al usuario:

```
📷 VEG Image Generation — {N} imagenes
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Provider configurado: {primary} ({fallback} como fallback)

Coste estimado:
  • Canva (Pro/Premium): €0 adicional (incluido en suscripcion)
  • Freepik (Mystic): Segun plan contratado
  • OpenAI GPT-Image-1: ~$0.02-0.19/imagen → total ~${min}-${max}
  • Gemini Imagen 4: ~$0.02-0.06/imagen → total ~${min}-${max}

¿Continuar con la generacion de imagenes? (s/n/skip)
  s = generar imagenes con MCP
  n = cancelar VEG imagenes completamente
  skip = documentar prompts para generacion manual posterior
```

Si el provider es `canva` y el usuario tiene suscripcion activa, el coste es €0 — mencionar explicitamente.
Si el usuario elige `skip` o `n` → saltar a Paso 3.5.4 (registrar prompts pendientes).

### 3.5.1 Verificar MCP de imagenes (Health Check)

**No basta con leer la config — hay que probar que el MCP responde.**

1. Leer `veg.image_provider` de `.claude/settings.local.json`
2. Determinar el provider a usar:
   - Si `primary: "canva"` → intentar Canva MCP
   - Si `primary: "freepik"` → intentar Freepik MCP
   - Si `primary: "lansespirit"` → intentar lansespirit MCP
3. **Health check obligatorio** — intentar una operacion trivial:
   - Canva: llamar `mcp__canva__search-designs` con query trivial (ej: "test")
   - Freepik: llamar `mcp__freepik__check_status` o `mcp__freepik__search_resources` con query trivial
   - lansespirit: llamar `mcp__image-gen__generate_image` con un prompt de test minimo
   - Si la llamada retorna "tool not found" o error de conexion → MCP no instalado
4. **Decision:**
   ```
   Health check OK?
   ├── SI → Continuar con generacion
   ├── NO (tool not found) → MCP no instalado
   │   ├── Informar: "El MCP '{provider}' no esta configurado en este entorno.
   │   │   Para configurarlo, anadir a .vscode/mcp.json o .claude/settings.json:"
   │   │   {mostrar bloque JSON de configuracion del provider}
   │   │
   │   │   Canva: Solo necesita suscripcion Pro/Premium. Auth via OAuth (browser popup).
   │   │   Freepik: Necesita FREEPIK_API_KEY con plan activo.
   │   │   lansespirit: Necesita OPENAI_API_KEY y/o GOOGLE_API_KEY con billing activo.
   │   └── Saltar a Paso 3.5.4 (registrar prompts pendientes)
   ├── NO (auth error / 401 / 403) → Sesion expirada o suscripcion inactiva
   │   ├── Canva: "La sesion OAuth de Canva expiro. Reconectar en el navegador."
   │   ├── Otros: "Verificar que la API key es valida y tiene creditos."
   │   └── Saltar a Paso 3.5.4
   └── NO (timeout / 500) → intentar fallback
       ├── Si hay fallback configurado → repetir health check con fallback
       └── Si no hay fallback → Paso 3.5.4
   ```

### 3.5.2 Generar imagenes

El flujo depende del provider configurado.

#### Si provider = "canva" (RECOMENDADO — €0 con suscripcion)

Para cada `[IMAGE: {id}]` identificado en los disenos Stitch:

1. Leer el prompt base del VEG para ese tipo de seccion (hero, features, etc.)
2. Contextualizar con el contenido especifico de la pantalla
3. Construir prompt para Canva `generate-design`:
   ```
   Create a {width}x{height} design: {prompt del VEG}.
   Style: {mood from Pilar 1}. Palette: {palette}. Type: {photography/illustration}.
   This is a standalone visual asset, not a presentation.
   ```
4. Llamar `mcp__canva__generate-design` con el prompt
5. Llamar `mcp__canva__export-design` para exportar como PNG
6. Guardar en: `doc/veg/{feature}/assets/{image_id}.png`
7. Registrar en: `doc/veg/{feature}/image_prompts.md`

**Dimensiones por tipo de asset:**
| Tipo | Dimensiones | Uso |
|------|------------|-----|
| Hero | 1920x1080 | Banner principal, above the fold |
| Feature illustration | 800x800 | Secciones de features |
| Background | 1920x1080 | Fondos de seccion |
| Icon/badge | 512x512 | Iconos decorativos |
| Social proof | 1200x630 | Testimonios, logos |

#### Si provider = "freepik"

Para cada `[IMAGE: {id}]`:
1. **Si stockSearchFirst = true**: buscar en stock con `search_resources`
   - Si hay match profesional → `download_resource` → usar
   - Si no → generar con `generate_image` (Mystic AI)
2. Guardar y registrar igual que arriba

#### Si provider = "lansespirit" (fallback de pago)

Para cada `[IMAGE: {id}]`:
1. Generar con `generate_image` (OpenAI GPT-Image-1 o Gemini Imagen 4)
   - Imagenes con texto legible → preferir OpenAI
   - Fotorrealismo puro → preferir Gemini Imagen 4 (mas barato)
2. Guardar y registrar igual que arriba

### 3.5.3 Reglas

- Maximo de imagenes por pantalla: `veg.image_provider.maxImagesPerScreen` (default 5)
- Prioridad: hero > feature illustrations > social proof > backgrounds > decorativas
- Si el MCP falla mid-generation: registrar prompt + continuar (imagen pendiente)
- Retry: 1 intento. Si falla 2 veces → skip con log
- Budget de contexto: Los prompts de imagen NO se incluyen en el contexto de los sub-agentes. Solo el orquestador ejecuta este paso.
- Canva genera diseños con layers — el export como PNG aplana automaticamente. El resultado es una imagen usable directamente.

### 3.5.4 Registrar imagenes pendientes (fallback manual)

Si el MCP no estaba disponible, fallo, o el usuario eligio `skip`:

1. Crear `doc/veg/{feature}/PENDING_IMAGES.md`:

```markdown
# Imagenes Pendientes — {feature}

> Generadas por VEG pero no producidas por MCP.
> Usar estos prompts para generar manualmente en Canva, Midjourney, DALL-E, Freepik, etc.

| ID | Tipo | Prompt | Aspect Ratio | Prioridad |
|----|------|--------|-------------|-----------|
| hero | photography | "{prompt completo}" | 16:9 | Alta |
| feature-1 | illustration | "{prompt completo}" | 1:1 | Media |

## Como completar

1. Generar cada imagen con el provider de tu preferencia
2. Guardar en `doc/veg/{feature}/assets/{id}.{ext}`
3. Ejecutar `/implement` de nuevo — detectara las imagenes y las integrara (Paso 6.1b)

## Coste estimado si se usa API

| Provider | Coste/imagen | Total ({N} imagenes) |
|----------|-------------|---------------------|
| Canva (Pro/Premium) | €0 | €0 |
| Freepik Mystic | Segun plan | Segun plan |
| OpenAI GPT-Image-1 | $0.02-0.19 | ${min}-${max} |
| Gemini Imagen 4 | $0.02-0.06 | ${min}-${max} |
```

2. Mantener placeholders `[IMAGE: {id}]` en los diseños — el Paso 6.1b los reemplazara cuando las imagenes existan.
3. Log en consola: `⚠️ {N} imagenes pendientes. Ver doc/veg/{feature}/PENDING_IMAGES.md`
4. **NUEVO: Activar flag de calidad visual degradada:**
   ```
   veg_images_pending = true
   ```
   Este flag tiene consecuencias en pasos posteriores:
   - **Paso 7.6 (calidad)**: Si `veg_images_pending == true`, el resumen de calidad lo dice:
     "VEG Pilar 1 no completado — {N} imagenes usan placeholders CSS", con la lista de pendientes.
   - **Paso 8 (PR body)**: Anadir banner visible:
     ```
     > ⚠️ **VEG Pilar 1 incompleto**: Este PR usa {N} imagenes placeholder.
     > Las imagenes profesionales deben generarse antes del deploy a produccion.
     > Ver `doc/veg/{feature}/PENDING_IMAGES.md` para prompts listos.
     ```
   - **Paso 8.5 (Auto-merge)**: Auto-merge BLOQUEADO si `veg_images_pending == true`
     - Razon: "No se puede auto-merge con imagenes placeholder — calidad visual degradada"
     - El usuario puede aprobar manualmente si acepta el estado visual actual

### 3.5.5 Prohibicion de placeholders CSS como sustituto de imagenes VEG

> **REGLA**: Cuando el VEG especifica imagenes (Pilar 1), los sub-agentes NO pueden
> sustituirlas por gradientes CSS, iconos SVG inline, o iniciales de texto como "solucion".
> Estas tecnicas son aceptables SOLO si el VEG no existe o no especifica imagenes.

```
¿El proyecto tiene VEG con Pilar 1 (Imagenes)?
├── SI: Las secciones que requieren imagenes DEBEN usar:
│   ├── Imagenes reales de doc/veg/{feature}/assets/ (si existen)
│   ├── Placeholders <img> con src apuntando a PENDING_IMAGES paths (si no existen)
│   └── NUNCA: gradientes CSS, divs con colores, iconos como sustituto de fotos
└── NO: Libre de usar cualquier tecnica visual
```

---

## Paso 4: Design-to-Code (si hay disenos)

> Convertir los HTML candidatos de Stitch o Claude Design a codigo del stack del proyecto.
>
> **Fuente de valores (D18):** del HTML candidato se toman disposicion, jerarquia, componentes y
> flujo. **Ningun valor visual se copia del HTML.** Colores, tipografia, espaciado, radios y
> sombras salen de los tokens del sistema (`design-system.tokens.json`) cuando existen y, si no,
> del theme del proyecto y de `doc/design/DESIGN.md`. Un valor del HTML que no este en el sistema
> se sustituye por el token mas cercano y se anota en el resumen de la fase.
>
> **Pantallas de un lienzo de Claude Design (US-92 · UC-9202):**
> - La entrada es la vista congelada `doc/design/{feature}/{artboard}.html`, que deja
>   `/design-review import`. La fuente `canvas/{artboard}.dc.html` solo se lee para entender
>   estados e interaccion.
> - El codigo no lleva nada del motor del lienzo (`support.js`, `<x-dc>`, `DCLogic`, `<sc-for>`,
>   `<sc-if>`, `<dc-import>`, `<x-import>`, `/_blob/`). La puerta de diseño bloquea la pagina que
>   lo lleve.
> - Si falta la vista congelada, se importa antes.

### 4.0 Instalar dependencias VEG Motion (si hay VEG activo)

**OBLIGATORIO antes de escribir codigo con animaciones.** Verificar e instalar:

```
¿El VEG tiene motion habilitado (motion_level != none)?
├── SI → Verificar e instalar dependencias:
│   ├── Flutter:
│   │   ├── Leer pubspec.yaml → ¿tiene flutter_animate?
│   │   ├── NO → ejecutar: flutter pub add flutter_animate
│   │   └── SI → verificar version compatible (^4.5.2)
│   ├── React:
│   │   ├── Leer package.json → ¿tiene motion?
│   │   ├── NO → ejecutar: npm install motion
│   │   └── SI → verificar version compatible (^12.35.0)
│   └── Python / Apps Script → N/A (sin motion library)
└── NO → Saltar (no hay animaciones que implementar)
```

Si la instalacion falla → WARNING, continuar design-to-code SIN animaciones.
Registrar en log: `⚠️ No se pudo instalar {package}. Design-to-code sin VEG Motion.`

### 4.1 Listar HTMLs disponibles

```bash
ls doc/design/{feature}/*.html
```

### 4.2 Conversion por stack

**Si hay VEG activo**, incluir el Motion Catalog (Pilar 2) en el contexto del sub-agente AG-02:

```
VEG Motion Catalog:
  page_enter: {animation} {duration}ms {easing}
  scroll_reveal: {animation} stagger {delay}ms
  hover_buttons: {animation} {duration}ms
  loading: {style}
  transitions_pages: {type} {duration}ms
  feedback_success: {animation}
  feedback_error: {animation}
  motion_level: {subtle / moderate / expressive}

Motion level rules:
  - subtle: ONLY page_enter + loading. Skip scroll, hover, feedback.
  - moderate: All except feedback animations.
  - expressive: Full catalog.
```

Para cada HTML de diseno:

#### Flutter
1. Leer el HTML candidato y extraer: layout, jerarquia, componentes y estados. Colores,
   espaciado y tipografia **no** se extraen: se usan los del sistema (tokens → `AppColors`,
   `AppSpacing`, `TextTheme`)
2. Crear widgets en la estructura del feature:
   - `lib/presentation/features/{feature}/widgets/` para widgets especificos
   - `lib/core/widgets/` para widgets reutilizables (si se identifican)
3. Respetar:
   - `AppColors` y `AppSpacing` (nunca hardcodear)
   - Responsividad: mobile/tablet/desktop layouts
   - Clases separadas (NUNCA metodos `_buildX()`)
4. **Si hay VEG Motion**: Aplicar animaciones usando `flutter_animate`:
   - Importar `package:flutter_animate/flutter_animate.dart`
   - Usar `.animate()` chainable para cada tipo de animacion del catalogo
   - Loading states: usar el estilo VEG (skeleton = shimmer + Container, shimmer = `.shimmer()`)
   - NO anadir animaciones que no esten en el catalogo VEG
   - **Mobile hover enforcement**: Si el proyecto es mobile-first o el VEG target es mobile:
     - NO usar MouseRegion para hover effects
     - Reemplazar hover → GestureDetector con onTapDown/onTapUp para feedback tactil
     - Si se necesita hover en desktop: usar LayoutBuilder para detectar plataforma

#### React
1. Leer el HTML candidato y extraer: estructura JSX, jerarquia y componentes. Las clases de
   color, fuente, espaciado o radio del candidato (hex, valores arbitrarios de Tailwind) se
   sustituyen por las utilidades o variables de los tokens del sistema
2. Crear componentes en:
   - `src/components/features/{feature}/` para componentes especificos
   - `src/components/ui/` para primitivos reutilizables
3. Respetar:
   - Server Components por defecto, `'use client'` solo si necesita interactividad
   - Tailwind CSS para estilos
   - TypeScript obligatorio
4. **Si hay VEG Motion**: Aplicar animaciones usando `motion` (ex Framer Motion):
   - Importar `{ motion, AnimatePresence }` de `"motion/react"`
   - Definir variants como constantes reutilizables
   - `whileInView` para scroll_reveal, `whileHover` para hover effects
   - `AnimatePresence` para page transitions y exit animations
   - NO anadir animaciones que no esten en el catalogo VEG
   - **Mobile hover enforcement**: Si el proyecto es mobile-first o el VEG target es mobile:
     - Reemplazar `whileHover` → `whileTap` en todos los componentes interactivos
     - Si se necesita hover en desktop: usar media query `@media (hover: hover)` para aplicar condicionalmente
     - NUNCA dejar `whileHover` sin alternativa `whileTap` en un proyecto responsive

#### Google Apps Script
1. Leer HTML y extraer: estructura, estilos, interacciones
2. Crear templates en:
   - `src/html/` o `html/` para templates HtmlService
3. Respetar:
   - `google.script.run` para comunicacion con backend
   - CSS inline o `<style>` en el template
   - `<?!= include('css') ?>` para estilos compartidos

#### Python (FastAPI)
1. Si hay frontend (Jinja2/NiceGUI):
   - Convertir HTML a templates Jinja2 o componentes NiceGUI
2. Si es API-only: saltar design-to-code

### 4.3 Traceability comment (OBLIGATORIO)

Cada archivo de pagina/pantalla generado por design-to-code DEBE incluir un comentario de trazabilidad en las primeras lineas:

```dart
// Generated from: doc/design/{feature}/{screen}.html
```

```tsx
// Generated from: doc/design/{feature}/{screen}.html
```

```python
# Generated from: doc/design/{feature}/{screen}.html
```

**Regla**: Si el archivo no tiene este comentario, el hook `design-gate` lo avisa al escribirlo (trazabilidad de diseño).

> La verificación de cada pantalla (capturas y reglas medidas, sin revisor) se hace en el **Paso
> 6.5**, cuando la pantalla ya está integrada y se puede servir.

### 4.4 Commit parcial de diseños

```bash
git add doc/design/{feature}/
git commit -m "design: add Stitch designs for {feature}"
```

---

## Execution Strategy: Task Isolation with Context Budget

CRITICAL: Each phase MUST be executed in an isolated Task to prevent context saturation.

### Context Budget per Phase

Each spawned Task has a context budget. The main agent MUST control what goes into each task.

| Concepto | Budget máximo | Notas |
|----------|--------------|-------|
| Phase description | ~1,500 tokens | Del plan, sección completa de la fase (v5.24.0: ampliado para incluir edge cases) |
| Architecture rules | ~4,500 tokens | Overview del stack + patrones relevantes para la fase |
| Relevant source files | ~11,000 tokens | Archivos que la fase modifica + dependencias cercanas (v5.24.0: permite contexto más rico) |
| Stack patterns | ~2,500 tokens | Patterns relevantes (ej: BLoC + repository + testing si es state mgmt) |
| Checkpoint state | ~500 tokens | JSON del checkpoint anterior + resumen de fases completadas |
| **Total per task** | **~20,000 tokens** | **~2% de ventana de Opus 4.7 (1M context)** — v5.24.0: expandido de ~8,700 |

### Context Loading Rules

**INCLUIR en el Task:**
- Descripción de la fase (copiada literalmente del plan)
- File ownership del agente asignado a esta fase
- Archivos existentes que la fase va a MODIFICAR (contenido actual)
- Reglas de arquitectura del stack detectado (solo el overview, no todos los docs)
- Checkpoint de la fase anterior (si existe)

**EXCLUIR del Task (nunca cargar):**
- Código de fases anteriores ya completadas
- Archivos que la fase no va a tocar
- Logs, evidence, baselines, healing history
- Otros planes, PRDs, o documentación no relacionada
- Código generado (.g.dart, .freezed.dart, node_modules, build/)
- README, CHANGELOG, o documentación del engine

**EXCLUIR de la respuesta del Task (poda de retorno):**
- Contenido completo de archivos creados (solo devolver paths)
- Stack traces completos (solo primeras 10 líneas si hay error)
- Output completo de lint (solo resumen: N errors, N warnings)

### Phase Task Template

Para cada fase, el main agent lanza un subagente con la herramienta `Agent`,
`subagent_type: "specbox-fase"` (el agente de fase, US-157) y exactamente este encargo:

```
Execute Phase {N}: {phase_name}

CONTEXT:
- Plan: {paste ONLY the phase section, not the full plan}
- Stack: {stack_name}
- Architecture: {paste overview paragraph, max 500 words}
- Files to modify: {list paths}
- Ownership: Only modify files in {ownership_paths}

RULES:
- Prueba solo lo que tocas: lint, compilación y las pruebas de lo que toca ({stack_lint_command} y las pruebas de los ficheros de esta fase, una a una).
- El CI local, la mutación, las e2e y la aceptación son de la sesión principal (Paso 7.x): no son de esta fase. Si algo los necesita, dilo en tu resumen.
- Save checkpoint: node .claude/hooks/implement-checkpoint.mjs {feature} {N} {phase_name}
- If lint fails, apply self-healing (Level 1 first, then Level 2)

RETURN FORMAT:
- files_created: [list of paths]
- files_modified: [list of paths]
- lint_result: pass|fail (N errors, N warnings)
- tests_result: pass|fail (las pruebas de lo que toca)
- errors: [brief description if any, max 3 lines]
- phase_status: complete|failed|needs_healing
```

### Context Saturation Prevention

The main agent monitors its own context growth:
1. After each phase completes, the main agent retains ONLY:
   - Updated checkpoint JSON
   - Phase summary (files changed, status) — max 5 lines per phase
   - Cumulative error count
2. Full phase details are persisted in checkpoint files, NOT in agent memory
3. If a phase returns more than 20 lines of output, summarize to 5 lines before storing

### Budget Verification (optional, pre-flight)

Before spawning a Task, the main agent can estimate the context load:
```bash
.quality/scripts/context-budget.sh lib/features/{feature_name}/
```
If the result exceeds 30% of context window → split the phase into sub-phases.

---

## Paso 5: Ejecutar Fases de Implementacion (Delegacion a Sub-Agentes)

> Cada fase se delega a un sub-agente limpio. El orquestador NO ejecuta codigo.
> Ver Paso 2.3 para el protocolo de delegacion.

### 5.0 Protocolo de delegacion (v5.32.0 — bloque reusable)

> Este bloque se aplica ANTES de cada `Task(AG-XX)` del Paso 5.1. Los Pasos 7.5 y 7.7
> ya no delegan (UC-14903): los hace la misma sesión. Garantiza:
> - aislamiento real de contexto por Task
> - validacion mecanica de budget (16k tokens por defecto, ver
>   `context-budget-guard.mjs`, que vigila la herramienta de subagentes de
>   Claude Code: `Agent`, o `Task` en versiones anteriores)
>
> `Task(AG-XX)` en esta skill nombra el paso de delegacion, no la herramienta:
> el subagente se lanza con la herramienta `Agent` y `subagent_type: "specbox-fase"`
> (US-157 · UC-15701). AG-XX es el rol del encargo y de `active_agent.json`, no el tipo.
> - validacion mecanica de file ownership por agente
>   (`file-ownership-guard.mjs` lee `.quality/active_agent.json`)
> - delta estructurado por fase escrito a `phase_outputs.jsonl` por el
>   propio Task, consumido por Paso 5.1.1b sin git diff vivo

**Antes** de spawnear `Task(AG-XX)`:

Marcar el agente activo para que `file-ownership-guard.mjs` lo lea: `Write` de
`.quality/active_agent.json` con

```json
{"agent": "AG-01", "feature_slug": "{feature}", "phase": "feature", "started_at": "{ahora en UTC, ISO 8601}"}
```

(`agent`: el código del agente delegado; `phase`: el ID corto de la fase).

**Construccion del prompt del Task** (NO repetir branch/feature/stack en
prosa — el Task los lee del execution_context):

```
You are AG-01 (Feature Generator) for a SpecBox /implement run.

CONTEXT (read-only, source of truth):
  Read your execution context from .quality/evidence/{feature_slug}/execution_context.json.
  This file contains: branch, stack, project_root_absolute, plan_path, etc.
  DO NOT trust values embedded in this prompt — read the file.

PHASE BRIEF:
  {SOLO la seccion de esta fase, no el plan completo}

OWNERSHIP (enforced by file-ownership-guard.mjs):
  You may only write/edit files inside: {ownership_paths from file-ownership.md}.
  Suspicious paths (../, /abs) will be blocked. If you need to touch files
  outside your ownership, report it as a pending dependency in your delta.

QUALITY RULES:
  - Prueba solo lo que tocas: lint, compilación y las pruebas de lo que toca (los ficheros de esta fase, una a una). Lint 0/0/0.
  - El CI local, la mutación, las e2e y la aceptación son de la sesión principal (Paso 7.x): no son de esta fase. Si algo los necesita, dilo en tu resumen.
  - If lint fails, apply self-healing (Level 1 first, then Level 2).
  - Healing budget: max 8 attempts per feature (healing-budget-guard.mjs).

REQUIRED FINAL ACTION (before returning):
  Append a structured delta to .quality/evidence/{feature_slug}/phase_outputs.jsonl
  following the schema documented in doc/specs/phase-outputs-spec.md.
  Mandatory fields: schema_version=1, phase, phase_index, agent, status.
  Recommended: files_created, files_modified, summary, duration_s,
               tokens_used_prompt, tokens_used_response, healing_attempts.
  plan_phase: the N of the plan's «Fase N» you implemented ({plan_phase}); the close
              compares your files with that phase's **Ficheros:** line (UC-12601).

RETURN FORMAT (besides the JSONL append):
  - phase_status: complete | failed | needs_healing
  - summary: 1-3 sentences for the orchestrator
  - errors: [brief, max 3 lines if any]
```

**Lanzar** el subagente con la herramienta `Agent`: `subagent_type: "specbox-fase"`, `description` (la
fase en 3-5 palabras) y `prompt` (el encargo de arriba). El harness de Claude Code se encarga del
aislamiento real del contexto. Con la UC activa, `subagent-launch-guard` (medida `subagent_launch`) no
deja lanzar una fase sin tipo, con `general-purpose`, `claude` o `fork`, ni un encargo que pida las
pruebas del CI local; dentro del subagente, `subagent-guard` deniega esas órdenes y `subagent-start` le
recuerda la regla.

**Despues** del retorno del Task:

1. **Limpieza obligatoria del marcador**: `Write` de `.quality/active_agent.json` con `{}`. Sin
   `agent`, `file-ownership-guard.mjs` no actúa (es el orquestador quien escribe).
2. **Telemetría local**: en `.quality/task_isolation.json` (`Read` + `Write`; si no existe, `{}`),
   poner `enabled: true`, `last_feature_slug: "{feature}"` y `last_event_at` (ahora, UTC). El
   contador `tasks_run_total` ya lo subió `context-budget-guard.mjs` al lanzar el subagente.

**Si el Task falla o se corta**: la limpieza del marcador va igual. El siguiente Task lo encuentra
sin `agent` y el guard no supone ningún agente activo.

### 5.1 Para cada fase del plan

El orquestador lanza un subagente por fase con la herramienta `Agent`, `subagent_type: "specbox-fase"`
y el Phase Task Template:

```
Execute Phase {N}: {phase_name}

CONTEXT:
- Plan: {SOLO la seccion de esta fase, no el plan completo}
- Stack: {stack_name}
- Architecture: {overview del stack, max 500 words}
- Files to modify: {list paths}
- Ownership: Only modify files in {ownership_paths}
- Previous checkpoint: {checkpoint JSON de fase N-1}

RULES:
- Run lint after implementation: {stack_lint_command}
- Quality gate: lint 0/0/0, compilación y las pruebas de lo que toca (los ficheros de esta fase, una a una).
- El CI local, la mutación, las e2e y la aceptación son de la sesión principal (Paso 7.x): no son de esta fase. Si algo los necesita, dilo en tu resumen.
- Save checkpoint: node .claude/hooks/implement-checkpoint.mjs {feature} {N} {phase_name}
- If lint fails, apply self-healing (Level 1 first, then Level 2)

RETURN FORMAT (OBLIGATORIO):
- files_created: [list of paths]
- files_modified: [list of paths]
- lint_result: pass|fail (N errors, N warnings)
- gate_result: {lint, compile, tests de lo que toca} each pass|fail
- errors: [brief description if any, max 3 lines]
- phase_status: complete|failed|needs_healing
```

### 5.1.1 Post-Task (orquestador)

```
¿phase_status?
├── complete → Commit parcial + mem_save resumen + siguiente fase
├── needs_healing → Lanzar otra vez el agente de fase (subagent_type: "specbox-fase") con el encargo de healing (ver Self-Healing Protocol)
└── failed → Guardar checkpoint failed + escalar a humano
```

### 5.1.1a Pipeline State Update (Post-Phase) — v5.19.0 Mechanical Enforcement

Despues de guardar el checkpoint, **SIEMPRE** actualizar `pipeline_state.json` para que
`pipeline-phase-guard.mjs` pueda validar la secuencia de fases mecanicamente:

```bash
# Leer estado actual o crear nuevo
PIPELINE_STATE=".quality/evidence/${feature}/pipeline_state.json"
mkdir -p ".quality/evidence/${feature}"
```

El orquestador mantiene y actualiza este archivo despues de CADA fase completada:

```json
{
  "feature": "${feature}",
  "has_ui": true,
  "has_db": true,
  "completed_phases": ["db_infra", "stitch_designs", "design_to_code", "feature_code"],
  "current_phase": "integration",
  "last_updated": "2026-04-05T18:00:00Z"
}
```

**Mapeo de fases del plan a IDs de pipeline_state:**

| Fase del plan | ID en completed_phases | Condicion |
|---------------|----------------------|-----------|
| DB/Infra (AG-03) | `db_infra` | Solo si el plan tiene fase DB |
| Stitch Designs (AG-06) | `stitch_designs` | Solo si proyecto tiene UI |
| Design-to-Code (AG-02) | `design_to_code` | Solo si proyecto tiene UI |
| Feature Code (AG-01) | `feature_code` | Siempre |
| Apps Script (AG-07) | `appscript` | Solo si aplica |
| n8n (AG-05) | `n8n` | Solo si aplica |
| Integration/DI | `integration` | Siempre (si hay fase) |
| QA/Tests (AG-04) | `tests` | Siempre |

**IMPORTANTE**: Si una fase no aplica al proyecto (ej: no hay DB), marcarla como completada
al inicio para que el guard no bloquee las fases dependientes:

```javascript
// Ejemplo: proyecto sin DB ni UI
{
  "completed_phases": ["db_infra", "stitch_designs", "design_to_code"],
  "has_ui": false,
  "has_db": false
}
```

Esto permite que `pipeline-phase-guard.mjs` valide el orden sin falsos positivos.

### 5.1.1b Implementation Delta (Post-Phase) — v5.0 Spec-Code Sync (v5.32.0 update)

> **v5.32.0**: la fuente de verdad para los deltas paso de "lo que el orquestador
> observa via git diff" a `phase_outputs.jsonl`. El propio Task escribe su delta
> al final de su corrida (Paso 5.0 lo exige), asi que aqui solo agregamos.
> Esto sobrevive a Tasks aislados que escriben en otra sesion.

Despues de guardar el checkpoint, agregar el delta block:

```
mcp__SpecBox-MCP__aggregate_phase_outputs(
  feature_slug=feature,
  phase_outputs_content=<contenido de .quality/evidence/{feature}/phase_outputs.jsonl, o "" si no existe>,
  plan_content=<el texto del plan, doc/plans/...>,
)
→ agg:
  overall_status ∈ {ok, partial, error, empty}
  delta_count                                 — ficheros tocados (suma de las fases)
  files_created / files_modified / files_deleted   — listas sin repetidos
  phases                                      — una por fase, en orden de ejecución
  phase_deltas                                — el bloque Markdown de cada fase (para write_implementation_status)
  plan_comparison                             — lo hecho frente a las fases del plan ejecutadas (UC-12601)
  total_duration_s, total_healing_attempts
```

Es una tool del MCP (UC-11202): no hace falta el clon del engine ni Python.

Reglas de uso:
- Si `agg.overall_status == "error"` → linea: "Fase {phase} fallida — pendiente de resolucion"
- Si `agg.total_healing_attempts > 0` → linea adicional con count y nivel maximo
- Pasa el plan (`plan_content`, el texto de `doc/plans/...`) a `aggregate_phase_outputs`
  (UC-12601): cada línea de `phase_outputs.jsonl` con `plan_phase` N se compara con la «Fase N»
  del plan (su línea **Ficheros:**, por número, no por posición) y el bloque lista los ficheros que
  sobran y los que faltan; `plan_comparison` da lo hecho frente a las fases del plan ejecutadas (no
  las de otras UC). Pon `plan_phase` en el encargo de cada Task ({plan_phase}); `phase_index` sigue
  siendo el orden de esta skill. Sin `plan_phase`, o con un plan anterior (contrato 0), el bloque dice
  «Comparación no disponible»: no afirmes que la fase sigue el plan.

El orquestador YA NO mantiene `implementation_deltas: list[str]` en memoria.
Cualquier consulta posterior (Paso 7.7a, Paso 8.5.1a) vuelve a llamar a
`aggregate_phase_outputs` — la fuente es `phase_outputs.jsonl`.

**IMPORTANTE:** Este paso es informativo (nunca bloquea). Si `phase_outputs.jsonl`
no existe (Task legacy que no lo escribio), `aggregate_phase_outputs` retorna
`overall_status="empty"` y el orquestador continua con la observacion via
git diff como fallback (compat con flujo pre-v5.32).

### 5.2 Reglas por stack durante implementacion

#### Flutter
```bash
# Despues de cada modificacion .dart
dart fix --apply && dart analyze

# Despues de build_runner (Freezed, etc.)
dart run build_runner build --delete-conflicting-outputs && dart fix --apply
```

#### React
```bash
# Despues de cambios
npx eslint . --fix && npx tsc --noEmit
```

#### Python
```bash
# Despues de cambios
ruff check . --fix && ruff format . && mypy .
```

#### Google Apps Script
```bash
# Despues de cambios
npm run lint && npm run build
```

### 5.3 Commits parciales por fase

Cada fase completada genera un commit:

```bash
# Formato: tipo(scope): descripcion
git add [archivos-de-la-fase]
git commit -m "feat({feature}): {descripcion de la fase}"
```

**Tipos de commit:**
- `feat`: Nueva funcionalidad
- `fix`: Correccion
- `refactor`: Reestructuracion
- `chore`: Configuracion, dependencias
- `test`: Tests
- `design`: Diseños UI

---

## Paso 6: Integracion

> Tareas transversales post-implementacion.

### 6.1 Registrar en DI / Routing / Config

Segun el stack:

| Stack | Accion |
|-------|--------|
| Flutter | Registrar en GetIt/Injectable, anadir GoRoutes |
| React | Actualizar App Router, registrar stores |
| Python | Registrar routers en main.py, actualizar DI |
| Apps Script | Exportar funciones en index.ts, actualizar appsscript.json scopes |

### 6.1b Registrar assets VEG (si hay imagenes generadas)

Si el Paso 3.5 genero imagenes en `doc/veg/{feature}/assets/`:

| Stack | Accion |
|-------|--------|
| Flutter | Copiar a `assets/images/veg/` + registrar en `pubspec.yaml` assets |
| React | Copiar a `public/images/veg/` o `src/assets/veg/` + importar en componentes |
| Python | Copiar a `static/images/veg/` (si tiene frontend) |
| Apps Script | Subir a Google Drive o embeber como base64 en HTML |

Referenciar las imagenes en los widgets/componentes generados en Paso 4, reemplazando los placeholders `[IMAGE: {id}]` con las rutas reales.

### 6.2 Build final

```bash
# Flutter
dart run build_runner build --delete-conflicting-outputs
dart fix --apply && dart analyze

# React
npm run build

# Python
ruff check . --fix && mypy .

# Apps Script
npm run build
```

### 6.3 Commit de integracion

```bash
git add .
git commit -m "chore({feature}): integration and wiring"
```

---

## Paso 6.5: Verificación de pantallas (US-91 · UC-9102)

> Solo si la UC tiene pantallas (hubo design-to-code en el Paso 4). Va aquí y no al final del
> Paso 4 porque la pantalla ya está integrada y se puede servir; lo que se corrija pasa después por
> los tests (Paso 7) y por las puertas 7.7 y 7.8. Usa `/design-review verify`
> (`design-review/reference/verify.md`).

### 6.5.0 Modo

`.claude/settings.local.json` → `specbox.design_review.mode`. Cambiarlo no exige tocar esta skill.

| Modo | Qué pasa con un «Block» o un «Needs changes» |
|------|----------------------------------------------|
| `warn` (por defecto) | Va a la descripción de la PR y a la evidencia de la UC; no impide el merge |
| `block` | Un «Block» para antes de crear la PR o de pasar la UC a revisión (lo hace cumplir el hook `design-review-gate.mjs`) |
| `off` | No se verifica |

### 6.5.1 Servir la pantalla

1. **Brief.** Si no existe `doc/design/{feature}/{pantalla}.brief.md`, ejecutar antes
   `/design-review brief {pantalla}`: sin brief, el revisor no sabe qué tenía que resolver.
2. **Levantar la app como la levantan las e2e del proyecto:** el `webServer` de
   `playwright.config` (su `command` y su `url`) o, sin él, el servidor de desarrollo. En segundo
   plano, esperando a que la URL responda.
3. **URL de la pantalla:** la `baseURL` más la ruta registrada en el Paso 6.1. Si necesita sesión o
   datos, los mismos que usan las e2e (su `storageState` o su semilla), nunca datos inventados.

### 6.5.2 Medir

Desde la raíz del proyecto, para que use su Playwright:

```bash
node ~/.claude/skills/design-review/scripts/verify.mjs <url> \
  --out doc/design/{feature}/verify --name {pantalla} --format jpeg \
  --brief doc/design/{feature}/{pantalla}.brief.md
```

- Con `--brief`, también la pantalla después de cada interacción de su brief (UC-13404), con sus
  capturas.
- Reglas con su ubicación a 1440, 1024, 768, 390 y 320 px (los dos últimos, como móvil táctil), y
  el zoom al 200 % a 1440 aparte (UC-13401).
- El **pulido medible** no es una pasada aparte: va en las mismas reglas (`area-pulsacion` a 44 px
  en táctil, `estados-controles` para `:active`, `:focus-visible` y `:disabled`,
  `movimiento-reducido` y `cifras-tabulares`) y en los criterios 6 y 8 de la rúbrica.
- Las capturas en JPEG se versionan con la UC: así la PR y la evidencia las pueden enlazar.
- Código de salida 2 = el proyecto no tiene Playwright: seguir sin capturas y decirlo en el veredicto.
- **Flutter** (`pubspec.yaml`): la pantalla no se sirve; se pinta con las pruebas de widgets. Una
  vez por pantalla, `verify-flutter.mjs init` crea su prueba de captura con el tema y los datos de
  prueba del proyecto, y el destino de `verify.mjs` pasa a ser esa prueba (`…_design_review_test.dart`):
  capturas a 390 y 820, desbordamientos con su línea y las reglas en Dart (48 dp, escala de texto,
  movimiento). Ver `design-review/reference/flutter.md`.

### 6.5.3 El veredicto, solo con lo medido (UC-14903)

Sin revisor aislado: desde la 6.53.0 el veredicto sale solo de las reglas medidas, y el juicio visual
de lo que no se mide queda en la aceptación de la persona (Paso 8.5.1c).

1. La lista de la pantalla (US-133): `node ~/.claude/skills/design-review/scripts/checklist.mjs
   list doc/design/{feature}/{pantalla}.brief.md --platform web > doc/design/{feature}/verify/{pantalla}-lista.json`
   (`--platform flutter` en Flutter). Si el brief no tiene lista, se escribe antes, a partir del brief.
2. **El veredicto lo calcula** `verdict.mjs --solo-medidas` con la lista, el JSON de verify y el código
   (`design-review/reference/verify.md`, sección 2): «Block» si falla un punto esencial medido (el
   desbordamiento), «Needs changes» si falla otro punto medido, «Approve» si no. Nunca sale «sin
   veredicto».

```bash
node ~/.claude/skills/design-review/scripts/verdict.mjs --solo-medidas \
  --verify doc/design/{feature}/verify/{pantalla}-verify.json \
  --checklist doc/design/{feature}/verify/{pantalla}-lista.json --code <fichero de la pantalla> \
  --out doc/design/{feature}/verify/{pantalla}-veredicto.json
```

3. Escribir `doc/design/{feature}/{pantalla}.verify.md` con la plantilla de la referencia: la línea
   «Total · Tarea · Estética · Veredicto», los puntos medidos y los tres problemas prioritarios
   (`prioridades` del JSON).

### 6.5.4 Corregir lo medido (si el veredicto no es «Approve»)

1. La misma sesión arregla los puntos que no cumplen (`fallan` en el JSON del veredicto, cada uno
   con su zona) con las reglas de `design-review/reference/rubric.md`:
   - **sin datos inventados:** si un punto pide un dato que ni el brief ni el PRD dan, la pantalla
     lo muestra como pendiente con un marcador visible (`[DATO REAL: …]`) y se avisa al usuario;
   - los valores, de los tokens del sistema (D18);
   - lo que no se aplique queda en el `.verify.md` con su motivo.
2. Medir otra vez, con la medición anterior y las fuentes, y recalcular con `--solo-medidas`:

```bash
node ~/.claude/skills/design-review/scripts/verify.mjs <url> \
  --out doc/design/{feature}/verify --name {pantalla}-r1 --format jpeg \
  --previous doc/design/{feature}/verify/{pantalla}-verify.json \
  --sources doc/design/{feature}/{pantalla}.brief.md,<ruta del PRD>
```

   Cada cifra de `dato_sin_fuente` es un defecto del criterio 1 hasta que se diga de dónde sale.
3. `.verify.md` actualizado con la ronda 1. **No hay ronda 2:** lo que quede va al veredicto y a la
   evidencia.

### 6.5.5 Evidencia

1. **En los AC de la UC que tocan la pantalla**, al marcarlos en el Paso 7.7, una evidencia por
   pantalla:

```
mark_ac(board_id, uc_id, ac_id, passed, evidence={
  "type": "screenshot",
  "label": "Verificación de {pantalla}: {veredicto} · {N}/40",
  "link": "https://github.com/{repo}/blob/{tested_commit}/doc/design/{feature}/verify/{pantalla}-390.jpg",
  "detail": "{tres problemas prioritarios}; hallazgos: {regla: n, ...}; informe: doc/design/{feature}/{pantalla}.verify.md",
  "commit": "{tested_commit}",
  "repo": "{repo}"
})
```

   `tested_commit` y `repo` salen de `.quality/evidence/{feature}/tested_commit.json` (Paso 7.5.11).
   El enlace apunta a ese commit y no a `main` (UC-11702): `main` se mueve, y el recibo tiene que
   seguir enseñando lo que se comprobó. Con la fusión squash el commit de la rama no queda en `main`,
   pero GitHub lo conserva por la PR y el enlace sigue abriendo.
2. **En la UC:** `attach_evidence(board_id, uc_id, "uc", "ag09", <los .verify.md de la UC>,
   summary="Verificación de pantallas: {veredictos}")`.
3. **En la PR:** la sección «Design Review» del Paso 8.3. Con `warn`, un «Block» o un «Needs changes»
   también va ahí, a la vista, sin impedir el merge.

### 6.5.6 Commit

```bash
git add doc/design/{feature}/
git commit -m "design({feature}): verificación de pantallas"
```

---

## Paso 7: QA y Validacion

> **Es de la sesión principal (US-157).** La batería entera, la cobertura, el CI local (7.6), la
> mutación, las e2e y la aceptación (7.5) las lanza la sesión principal cuando terminan las fases.
> Un subagente (AG-04 incluido) solo prueba lo que toca; `subagent-guard` le deniega el CI local, la
> mutación y las e2e.

### 7.1 Ejecutar tests

```bash
# Flutter
flutter test --coverage
lcov -l coverage/lcov.info | tail -1  # Verificar >= 85%

# React
npx jest --coverage --passWithNoTests

# Python
pytest --cov --cov-report=term-missing

# Apps Script
npm run test
```

### 7.2 Verificar coverage minimo

**Cobertura minima**: 85%

Si la cobertura es menor:
1. Identificar archivos sin cobertura
2. Generar tests adicionales
3. Re-ejecutar hasta alcanzar 85%

### 7.3 Lint final

```bash
# Flutter
dart analyze

# React
npx eslint . && npx tsc --noEmit

# Python
ruff check . && mypy .

# Apps Script
npm run lint
```

### 7.4 Commit de tests

```bash
git add .
git commit -m "test({feature}): add tests with 85%+ coverage"
```

---

## Paso 7.5: Acceptance Tests con Gherkin BDD (en esta misma sesión)

> Generar y ejecutar tests BDD en formato Gherkin que validen acceptance criteria del PRD.
> PRD es OBLIGATORIO. Sin PRD no hay AC-XX → no hay acceptance tests → pipeline PARA.
>
> **Sin agente aparte (UC-14903).** El contrato y las pruebas de aceptación los escribe la misma
> sesión que implementa, junto a sus pruebas: no se lanza AG-09a. `agents/acceptance-tester.md` queda
> como guía de cómo escribirlas.

### 7.5.0 El contrato de cada criterio, antes de las pruebas (UC-12801)

> Las pruebas se generan desde el **contrato** de cada criterio, no directamente desde su texto. La
> medida `contract_first` (desde 6.49.0, «warn» por defecto; modo en `get_enforcement_policy`)
> decide si una UC sin contrato completo pasa a generar pruebas.

0. **Por defecto, siempre** (`acceptance.contract: true` en `.claude/settings.json`; la plantilla lo
   trae así). La medición de UC-12801 (5 UC, 50 fallos sembrados, dos pasadas por brazo) dio 94 de
   100 detectados con contrato frente a 91 sin él, sin falsos positivos en ninguno
   (`.quality/evidence/UC-12801/contract-eval/report.md` del engine). Un proyecto que ponga
   `acceptance.contract: false` lo salta, y entonces pone también la medida `contract_first` en «off».
1. Con los criterios vigentes de la UC (`get_uc`, sin los retirados), esta misma sesión escribe
   `.quality/evidence/{feature}/acceptance/contract.json` (formato en
   `doc/specs/results-json-spec.md`, «Contrato de cada criterio»). Por cada criterio:
   - `pre`: lo que tiene que ser cierto antes (datos, sesión, estado), cada una con su id
     (`AC-01.pre1`) y su texto.
   - `post`: lo observable que la prueba comprueba después (`AC-01.post1`, …), con su valor.
   - `undefined`: lo que el criterio no dice (límites, errores, concurrencia, vacíos). Lista
     vacía si no hay nada, pero se escribe.
2. `check_acceptance_contract(contract_content=<contract.json>, uc_criteria=[<ids de get_uc>],
   uc_id=<UC>)`:
   - `ok: true` → 7.5.1.
   - `ok: false` → corrige lo que dicen `missing`, `incomplete` e `invalid` y vuelve a llamarla.
     Con `contract_first` en «block» no se genera ninguna prueba hasta `ok: true`; en «warn» se
     sigue, el informe de aceptación enseña «Sin contrato» en esos criterios y el resumen lo avisa.
3. Si algo de `undefined` cambia lo que el criterio espera, es una decisión de producto:
   pregúntala (o aplázala en la cola de decisiones), no la decidas dentro de la prueba.
4. Cada escenario cita lo que comprueba (7.5.2) y, tras ejecutar (7.5.6),
   `check_acceptance_contract(..., results_content=<results.json>)` y
   `validate-results-json.js --check-contract <contract.json>` dicen qué prueba no cita su `pre` y
   su `post` o cita una condición que no es de su criterio.

### 7.5.1 Localizar PRD

```
¿Cómo encontrar el PRD?
├── Spec-Driven (Trello/Plane/FreeForm)
│   └── get_evidence(board_id, us_id, "us", "prd") → extraer PRD adjunto
├── Existe doc/prd/{feature}.md o doc/prd/PRD_{feature}.md
│   └── Leer directamente
├── Existe en attachment de la US card/item
│   └── Descargar y leer
└── No se encuentra PRD en NINGUNA ubicacion
    └── ERROR FATAL: "No PRD found. Cannot validate acceptance criteria."
    └── PARAR PIPELINE — no continuar sin PRD
    └── Reportar al usuario: "PRD requerido. Ejecutar /prd primero."
```

Extraer sección "Criterios de Aceptación > Funcionales":
- Extraer cada AC-XX con su descripción
- Ignorar sección "Técnicos"
- Si no hay criterios AC-XX en el PRD → ERROR FATAL, PARAR pipeline
- Los dos formatos del PRD se leen igual (UC-12304): la marca `<!-- @specbox:prd format="2" -->`
  es un comentario bajo el título y no mueve los AC-XX; un PRD sin marca (formato 1) sigue valiendo.
  El stack y los ficheros salen del plan, no del PRD.

### 7.5.2 Generar archivos .feature

Escríbelos en esta misma sesión, con la guía de `agents/acceptance-tester.md` (no se delega).

Generar un archivo `.feature` por cada UC del plan actual, con un `Escenario` por cada AC-XX:

```gherkin
# language: es
@US-XX @UC-XXX
Característica: {Título del UC-XXX}

  @AC-01 @pre:AC-01.pre1 @post:AC-01.post1
  Escenario: {Descripción del AC-01}
    Dado ...
    Cuando ...
    Entonces ...

  @AC-02 @pre:AC-02.pre1 @post:AC-02.post1
  Escenario: {Descripción del AC-02}
    Dado ...
    Cuando ...
    Entonces ...
```

**Reglas:**
- Tags obligatorios: `@US-XX`, `@UC-XXX`, `@AC-XX` en cada escenario
- Con contrato (7.5.0), cada escenario cita la precondición y la postcondición que comprueba:
  `@pre:AC-NN.preN @post:AC-NN.postN`, de su propio criterio (UC-12801). En Maestro y Patrol, sin
  etiquetas, un comentario `# contract: AC-01.pre1, AC-01.post1` en la cabecera del flujo o
  `// contract: …` justo encima del test
- Idioma obligatorio: `# language: es`
- Un `.feature` por UC, un `Escenario` por AC-XX

**Ubicación por stack:**

| Stack | Directorio |
|-------|-----------|
| Flutter | `test/acceptance/features/` |
| React | `tests/acceptance/features/` |
| Python | `tests/acceptance/features/` |
| GAS | `tests/acceptance/features/` |

### 7.5.3 Generar step definitions

Generar step definitions usando el framework BDD nativo del stack:

**Flutter (Playwright E2E contra CanvasKit web build):**
- Step file: `e2e/acceptance/steps/UC-XXX_steps.ts`
- Framework: `playwright-bdd` + `@playwright/test`
- Reutilizar `e2e/acceptance/steps/common_steps.ts` si existe
- Screenshot: via `evidenceStep()` en cada paso (PASS y FAIL)
- Traces: `retain-on-failure`
- Reporter: `html` + `json` (OBLIGATORIO ambos)
- Pre-requisito: `flutter build web --web-renderer canvaskit --release`
- Selectores: `getByRole()` semánticos (CanvasKit no genera DOM)

**React (Playwright E2E real):**
- Step file: `tests/acceptance/steps/UC-XXX_steps.ts`
- Framework: `playwright-bdd` + `@playwright/test`
- Reutilizar `tests/acceptance/steps/common_steps.ts` si existe
- Screenshot: via `evidenceStep()` en cada paso (PASS y FAIL)
- Traces: `retain-on-failure`
- Reporter: `html` + `json` (OBLIGATORIO ambos)

**Python (pytest-bdd):**
- Step file: `tests/acceptance/steps/UC_XXX_steps.py`
- Framework: `pytest-bdd`
- Reutilizar `tests/acceptance/steps/common_steps.py` si existe
- Evidence: request/response log por escenario

**GAS (jest-cucumber):**
- Step file: `tests/acceptance/steps/UC-XXX_steps.ts`
- Framework: `jest-cucumber`
- Reutilizar `tests/acceptance/steps/common_steps.ts` si existe

### 7.5.4 Instalar dependencias BDD (si no están)

Verificar que las dependencias BDD están instaladas. Si no, instalarlas:

```bash
# Flutter
flutter pub add --dev bdd_widget_test

# React
npm install -D playwright-bdd

# Python
pip install pytest-bdd

# GAS
npm install -D jest-cucumber
```

### 7.5.5 Ejecutar tests

```bash
# Flutter
flutter test test/acceptance/ --reporter json > reports/cucumber-report.json

# React
npx bddgen && npx playwright test tests/acceptance/ --reporter=json

# Python
pytest tests/acceptance/ --cucumberjson=reports/cucumber-report.json

# GAS
npx jest tests/acceptance/ --json --outputFile=reports/cucumber-report.json
```

**E2e de navegador rápidas y fiables (UC-14804).** Con los módulos de `npx specbox e2e instalar` en
`<carpeta del playwright.config>/e2e/specbox/`:

- **Durante la UC**, `npx specbox e2e afectadas --uc UC-XXX` lanza solo las pruebas etiquetadas
  `@UC-XXX` y las que recorren los ficheros cambiados desde la rama base, y enseña la lista antes de
  empezar. Sin mapa (`.quality/e2e/mapa.json`), o con un fichero cambiado que el mapa no conoce, lanza
  la batería entera, dice por qué y guarda el mapa nuevo (cobertura JS de cada prueba en Chromium).
  `--listar` solo enseña la lista.
- **PHP (UC-15401)**: en un proyecto con PHPUnit, `npx specbox phpunit afectadas --uc UC-XXX` hace lo
  mismo con la cobertura por prueba de la última batería con pcov (`coverage/infection/coverage-xml`, la
  del CI local de Laravel): las pruebas que recorren lo cambiado y las del grupo de la UC
  (`#[Group('UC-XXX')]`). Sin cobertura, o con un fichero que no conoce, la batería entera y por qué.
- **Antes de la PR**, la batería entera (`npx playwright test`): con `configBase()` de `paralelo.mjs`
  va en paralelo con un proceso por núcleo libre y un reintento. Cada prueba crea sus datos con el
  fixture `datos` de `datos-propios.mjs` (un prefijo único), así que dos ejecuciones seguidas sobre la
  misma base local dan lo mismo sin limpiarla.
- **Inestables:** una prueba que falla y pasa al repetirla queda en `.quality/e2e/inestables.json` y
  en el resumen, con su nombre, y no bloquea; dilo en el informe de la UC. Una que falla también al
  repetirla es un fallo.
- **Contrato:** una UC que añade o cambia una llamada a una API lleva su prueba de contrato contra la
  API y la base locales (`comprobarContrato` de `contrato.mjs`); el plan la declara en **Ficheros:**.

### 7.5.6 Recopilar evidencia

Guardar en `.quality/evidence/{feature}/acceptance/`:
- Screenshots automáticos en cada Escenario (AC-01.png, AC-02.png...)
- JSON report en formato Cucumber estándar (`cucumber-report.json`)
- Traces (solo Playwright)

### 7.5.7 Generar HTML Evidence Report (Flutter y React OBLIGATORIO)

> Para Flutter y React, generar informe HTML self-contained con screenshots base64.
> El humano abre este archivo en su browser para validar calidad visual del E2E.

1. Leer `results.json` de `.quality/evidence/{feature}/acceptance/`
2. Para cada AC-XX con screenshot → leer PNG, convertir a base64
3. Generar HTML usando el template definido en `agents/acceptance-tester.md` seccion 8
4. Guardar en `.quality/evidence/{feature}/acceptance/e2e-evidence-report.html`

**El informe DEBE incluir:**
- Pass rate (%) con color verde/amarillo/rojo
- Card por cada AC-XX con: status badge, screenshot embebido, steps, duration y su **contrato**
  (precondiciones, postcondiciones con las que comprueba esa prueba marcadas, y lo no definido; o
  «Sin contrato para este criterio»). Los generadores de Maestro, Patrol y Python lo leen de
  `contract.json` junto al informe (UC-12801)
- Error details con stack trace para los FAIL
- Resumen de viewports testeados

### 7.5.8 Generar PDF de evidencia

Generar PDF con estructura:
- **Titulo**: Acceptance Tests — {feature} / UC-XXX
- **Resumen**: Total escenarios, pasados, fallidos, pass rate
- **Tabla AC**: AC-XX | Descripcion | Resultado (PASS/FAIL)
- **Detalle por escenario**: Steps ejecutados, screenshot path, logs
- **Footer**: Timestamp, branch, commit SHA

Guardar en `.quality/evidence/{feature}/acceptance/acceptance-report.pdf`

### 7.5.9 Adjuntar evidencia (si spec-driven)

Si el flujo es spec-driven (tiene board_id y UC card):
```
attach_evidence(board_id, uc_id, "uc", "ag09", <Markdown del informe: resumen, tabla AC y el contrato de cada criterio>)
```

El tipo es `ag09` (el servidor acepta `prd`, `plan`, `ag09`, `delivery` y `feedback`; `acceptance`
respondía `INVALID_EVIDENCE_TYPE`). El Markdown lleva el contrato de cada criterio (`pre`, `post`
y `undefined`) junto a su resultado, para que quede en la evidencia de la UC (UC-12801).
Agregar comentario estructurado en la card del UC:
```
Acceptance Tests — UC-XXX
{N} passed / {M} failed | Pass rate: XX%
Evidencia adjunta: acceptance-report.pdf
HTML report: .quality/evidence/{feature}/acceptance/e2e-evidence-report.html
```

### 7.5.10 Commit

```bash
git add test/acceptance/ tests/acceptance/ e2e/acceptance/ .quality/evidence/{feature}/acceptance/
git commit -m "test(acceptance): E2E acceptance tests + evidence report for UC-XXX"
```

**NOTA (UC-12401)**: un acceptance test que falla no se esconde: su criterio se marca con
`"passed": false` en 8.5.1b, antes de fusionar, y el autopilot para ahí con el criterio que falla
en el informe. Aquí se reportan los fallos; en el Paso 7.7 el recibo de cada criterio es el
resultado de su prueba.

### 7.5.11 Commit comprobado (UC-11702)

Tras el commit de 7.5.10, `HEAD` es el código con el que se acaban de pasar las pruebas (7.1 y
7.5.5), con sus pruebas de aceptación dentro. Ese es el commit que llevan los justificantes de los
criterios:

```bash
TESTED_COMMIT=$(git rev-parse HEAD)
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)   # owner/nombre
printf '{"tested_commit":"%s","repo":"%s","branch":"%s"}\n' "$TESTED_COMMIT" "$REPO" \
  "$(git branch --show-current)" > .quality/evidence/{feature}/tested_commit.json
```

- Se apunta aquí, en la rama: los recibos de 8.5.1b lo usan antes de fusionar, y tras 8.5.3 `HEAD` ya no es el comprobado.
- Si una corrección de 7.7 cambia código, se vuelven a pasar las pruebas y se reescribe el fichero con
  el `HEAD` nuevo. Un commit posterior que no toca código (evidencia, docs) no lo cambia.
- El servidor del board no ve tu git: el commit solo llega si lo pone el recibo (`commit`, `repo`).

---

## Paso 7.6: Calidad en el CI local (sin AG-08)

> **UC-14903.** Ya no se lanza AG-08: lo que comprobaba (pruebas que no son triviales, cobertura sin
> exclusiones, capas, convenciones, código muerto) lo mide el CI local del proyecto, que es
> determinista y no gasta llamadas. `agents/quality-auditor.md` sigue para `/audit`.

1. `bash scripts/ci-local.sh` (o el `ci:local` del proyecto), en la sesión principal: nunca en un
   subagente ni en el encargo de una fase (US-157). Todo en verde; si un bloque falla, se corrige en
   esta sesión y se vuelve a pasar ese bloque. Máximo 2 intentos antes de parar e informar.
2. Si `veg_images_pending == true`, el resumen de la PR lo dice (Paso 3.5.4).
3. El resumen del CI (bloques y resultado) va a la PR, en «Test Plan».

---

## Paso 7.7: El recibo de cada criterio es su prueba (sin AG-09b)

> **UC-14903.** Ya no hay Acceptance Gate en un subagente: el veredicto de cada criterio es el
> resultado de su prueba de aceptación (Paso 7.5), y su recibo lo lleva en 8.5.1b (`test`,
> `files`, `phase`, `commit`, `repo`). PRD es obligatorio (el Paso 7.5 ya lo verificó).

1. Cada criterio vigente de la UC tiene al menos una prueba que lo cita (`results.json`) y el contrato
   está completo: `check_acceptance_contract(..., results_content=<results.json>)` con `ok: true`.
2. Un criterio cuya prueba falla se corrige en esta sesión (código o prueba, nunca para esconder el
   fallo) y se vuelven a pasar las de ese criterio. **Máximo 2 intentos**; si sigue fallando, se marca
   con `"passed": false` en 8.5.1b y se informa al humano.
3. Cada corrección queda registrada:

```bash
node .claude/hooks/implement-healing.mjs {feature} acceptance {level} "{action}" "{result}"
```

### 7.7a Implementation Status — modo freeform (v5.0 Spec-Code Sync)

Si el pipeline NO es spec-driven (no hay board_id ni Trello/Plane configurado):

1. Verificar que `agg.phase_deltas` (de `aggregate_phase_outputs`, Paso 5.1.1b) tiene al menos 1 entrada
2. Derivar `uc_id` del nombre del plan (e.g. `uc_001_plan.md` → `UC-001`) o usar `"FREEFORM"`
3. Obtener branch name actual: `git rev-parse --abbrev-ref HEAD`
4. Llamar a `write_implementation_status(project_path, uc_id, branch, phase_deltas=agg.phase_deltas,
   feature=feature_name)`: busca el PRD en `doc/prds/` y le añade la sección (con el MCP remoto, el
   PRD va en `files_content` y se escribe lo que vuelve en `files_changed`, como en 8.5.1a)
5. Commit del PRD actualizado:
   ```bash
   git add doc/prds/{prd_file}
   git commit -m "docs({feature}): add Implementation Status for {uc_id}"
   ```
6. Si la tool no encuentra PRD (`success: false`) → WARNING en output, no bloquear

**IMPORTANTE:** En modo spec-driven, este paso se ejecuta en 8.5.3a en su lugar.

---

## Paso 7.8: Design System Gate (US-49 · UC-4902 — BLOQUEANTE si hay tokens)

> Solo si el proyecto tiene tokens del sistema (`design-system.tokens.json` en
> `doc/design/`, `src/styles/tokens/`, `apps/web/src/styles/tokens/`,
> `web/src/styles/tokens/`, `packages/tokens/dist/` o la raíz). Sin tokens, saltar:
> no hay sistema contra el que comparar.

Comprobar que el código de UI de la implementación no se sale del sistema, ANTES
de crear la PR o mover la UC a revisión:

1. Reunir los ficheros de UI cambiados en la rama:
   `git diff --name-only --diff-filter=ACMR main...HEAD` + cambios sin commit.
2. Llamar al informe de brecha visual con su contenido:

```
get_visual_gap_report(
  code_files={"<ruta>": "<contenido>", ...},
  system_tokens_content=<design-system.tokens.json>,
  system_tokens_path="<ruta relativa>"
)
```

3. Según `design_gate`:

```
├── "pass" → design_gaps.total == 0 y sin warnings → continuar a Paso 8
└── "block" → PARAR. Mostrar design_gaps.findings (fichero:línea, tipo, valor)
      y design_gaps.how_to_fix. Corregir cada hallazgo con los tokens del
      sistema (color → su clase o var(--…); fuente → familia del sistema;
      peso → el máximo del sistema o menos; gradiente → color de superficie),
      volver a pasar tests y lint, y repetir este paso. Máximo 2 intentos;
      después, reportar al humano con la lista.
```

Un valor deliberado (p. ej. el color de marca de un proveedor de pago) se marca en
su línea con `design-gate:ignore` y el motivo; un fichero de terceros entero, con
`design-gate:disable-file`. Nunca marcar para esquivar el gate.

> **Enforcement mecánico**: el hook `design-system-gate.mjs` (PreToolUse sobre
> `move_uc` a review/done, `complete_uc` y `gh pr create`) repite esta comprobación
> sobre los ficheros cambiados y **bloquea** (exit 2) en modo autopilot
> (`specbox.autopilot.level` distinto de `low`); fuera de autopilot solo avisa.
> `specbox.design_gate.mode` (`block` | `warn` | `off`) lo fija explícitamente.

---

## Paso 8: Crear Pull Request

> **CI de GitHub, solo a mano.** Las pruebas se pasan en local antes de la PR (Pasos 6 a 7.8); la CI
> de GitHub se lanza a mano (`workflow_dispatch`) al cerrar un bloque grande. Ni este paso ni el
> merge (8.5) esperan a un check remoto ni lanzan workflows: en un repo privado cada ejecución
> gasta minutos del plan de GitHub.

### 8.1 Push de la rama

```bash
git push -u origin feature/{nombre-del-plan}
```

### 8.2 Generar resumen de PR

Analizar todos los commits de la rama para generar el body:

```bash
# Ver commits de la rama
git log main..HEAD --oneline

# Ver archivos cambiados
git diff main..HEAD --stat
```

### 8.3 Crear PR

> Antes, el CI local entero en verde en el commit actual (`bash scripts/ci-local.sh`). Si no, el hook
> `ci-local-pr-guard` detiene `gh pr create` y dice qué falta: bloques en fallo, ejecución de otro
> commit, parcial, en marcha o interrumpida (UC-14803).

```bash
gh pr create \
  --title "[Feature] {Titulo del plan}" \
  --body "$(cat <<'EOF'
## Summary

{Resumen del plan en 2-3 bullet points}

## Changes

{Lista de cambios principales agrupados por fase}

## Stitch Designs

{Si aplica: lista de pantallas generadas con links a HTMLs}

## Design Review

{Si hubo Paso 6.5: una fila por pantalla. Con modo warn, un Block o Needs changes también va aquí.
Si la UC no tiene pantallas, omitir sección.}

| Pantalla | Veredicto | Nota | Tres problemas prioritarios | Informe |
|----------|-----------|------|-----------------------------|---------|
| {pantalla} | {Approve / Needs changes / Block} | {N}/40 | {1; 2; 3} | [verify.md](doc/design/{feature}/{pantalla}.verify.md) · [390](doc/design/{feature}/verify/{pantalla}-390.jpg) · [1440](doc/design/{feature}/verify/{pantalla}-1440.jpg) |

Modo: `{warn / block}` · Cifras sin fuente tras la corrección: {ninguna / lista}

## Acceptance Evidence

{Generar tabla desde results.json de las pruebas de aceptación (Paso 7.5). Si no hay PRD/AC-XX, omitir sección.}

| Criterio | Status | Evidencia |
|----------|--------|-----------|
| AC-01: {descripción} | ✅ PASS | [screenshot](evidence/AC-01.png) |
| AC-02: {descripción} | ✅ PASS | [screenshot](evidence/AC-02.png) |
| AC-XX: {descripción} | ❌ FAIL | [trace](evidence/AC-XX_trace.zip) |

**CI local**: {bloques en verde / el que falla} · **Aceptación de la persona**: {pedida en el panel / no hace falta (agresivo)}

## Test Plan

- [ ] Tests unitarios pasan con 85%+ coverage
- [ ] Lint sin errores
- [ ] Build exitoso
- [ ] Acceptance tests pasan
- [ ] {Criterios adicionales del plan}

## Developer Feedback

{Si existe .quality/evidence/${feature}/feedback-summary.json con open > 0:}

| ID | Severity | AC-XX | Status | GitHub |
|----|----------|-------|--------|--------|
{Fila por cada FB-NNN open}

{Si no hay feedback o todos resueltos: "No developer feedback reported."}

## Plan Reference

`{path al plan}`

---
🤖 Implementado con [SpecBox Engine](https://github.com/jesusperezdeveloper/specbox-engine) `/implement`
EOF
)"
```

### 8.4 Vincular con work item (si aplica)

Si el plan referencia un work item de Plane/Trello:
- Anadir link a la PR en un comentario del work item
- Actualizar estado a "En Pruebas"

---

## Paso 8.5: Merge Secuencial (Post-PR)

> Si estamos en modo autopilot (ejecutando múltiples cards en secuencia),
> merge antes de iniciar la siguiente card. Esto evita conflictos entre PRs.

### 8.5.0 Validacion pre-merge (BLOQUEANTES)

> Estas validaciones se ejecutan ANTES de verificar condiciones de auto-merge.
> Son HARD BLOCKS — si fallan, el merge NO puede proceder bajo ninguna circunstancia.

```
VALIDACION 1: ¿Estamos en una rama feature/?
  branch = git branch --show-current
  ¿branch empieza con "feature/"?
  ├── SI: OK
  └── NO: ❌ ERROR FATAL
      → "BLOQUEADO: No se puede hacer merge desde '{branch}'.
         El protocolo requiere una rama feature/ con PR asociada.
         Algo salto el Paso 1 (Crear Rama de Feature)."
      → PARAR INMEDIATAMENTE.

VALIDACION 2: ¿Existe PR abierta para esta rama?
  gh pr view --json state,url 2>/dev/null
  ¿Existe PR con state == "OPEN"?
  ├── SI: OK — guardar URL para referencia
  └── NO: ❌ ERROR FATAL
      → "BLOQUEADO: No hay PR abierta para la rama actual.
         El Paso 8 debio crear una PR antes de llegar aqui.
         Sin PR no hay acceptance evidence ni review."
      → PARAR. Ofrecer ejecutar Paso 8 como recovery.

VALIDACION 3 (solo Trello spec-driven): ¿El UC esta en estado correcto?
  uc_data = get_uc(board_id, uc_id)
  ¿uc_data.status == "in_progress"?
  ├── SI: OK — el UC fue iniciado correctamente con start_uc
  └── NO: ⚠️ WARNING
      → "El UC {uc_id} esta en estado '{uc_data.status}' en lugar de 'in_progress'.
         Esto indica que start_uc no fue llamado o fallo."
      → Intentar start_uc como recovery
      → Continuar con WARNING en el log

VALIDACION 4: ¿El flag veg_images_pending esta activo?
  ¿veg_images_pending == true?
  ├── SI: Auto-merge BLOQUEADO
  │   → "⚠️ Auto-merge bloqueado: VEG Pilar 1 incompleto ({N} imagenes placeholder).
  │      Opciones:
  │      a) Generar imagenes con /implement --images-only
  │      b) Aprobar merge manualmente aceptando calidad visual degradada
  │      c) Crear PENDING_IMAGES.md y resolver post-merge"
  │   → Esperar decision del usuario
  └── NO: OK
```

### 8.5.1 Verificar condiciones de auto-merge

Auto-merge SOLO si se cumplen TODAS estas condiciones:
- El CI local está en verde (Paso 7.6)
- Todos los acceptance tests pasan
- **Cada criterio de la UC está hecho con un recibo que pasa** (8.5.1b; lo comprueba el hook
  `merge-guard`, medida `closing_evidence`, UC-12401)
- **Fuera de «agresivo», una persona aceptó la UC en el panel** (8.5.1c; medida `human_acceptance`,
  UC-14903). En «agresivo» no hace falta: no se lanza ningún evaluador
- **Si la fusión cierra la historia, su pasada por riesgo está hecha** (8.5.1d, UC-14902): «sin
  riesgo» registrado, o la revisión única hecha con sus hallazgos convertidos en pruebas
- El usuario ha confirmado modo autopilot
- **No hay feedback abierto con severity critical o major** (verificar feedback-summary.json)
- **No hay VEG images pendientes** (`veg_images_pending == false`) — NUEVO v4.0.1

### 8.5.1a Verificar feedback abierto

Si existe `.quality/evidence/${feature}/feedback-summary.json`:
- Leer campo `blocking`
- Si `blocking == true` → merge bloqueado por feedback

```
¿Todas las condiciones se cumplen?
├── SÍ → Paso 8.5.2 (auto-merge)
└── NO → Pausar, notificar al usuario, esperar aprobación manual
         → Si el bloqueo es por feedback:
           "⚠️ Merge bloqueado: {N} feedback tickets abiertos ({blocking_ids})"
           "Resolver con /feedback resolve FB-NNN o aprobar manualmente"
         → Si un feedback invalida un criterio ya marcado:
           "⚠️ El feedback {FB-NNN} invalida {AC-XX}: corrígelo y vuelve a marcarlo."
         → Cuando el usuario apruebe: continuar con 8.5.2
```

### 8.5.1a Escribir Implementation Status en PRD (v5.0 Spec-Code Sync — v5.32.0 update)

Antes del merge, escribir el Implementation Status en el PRD:

1. Localizar el PRD de la historia: `doc/prd/<slug>/prd.md` (o `PRD.md` o `<slug>_prd.md`),
   `doc/prd/{feature}.md` o `doc/prds/…`; si no está por nombre, el único que define la US (un
   encabezado o una línea `>` la nombra) o el único que la nombra; en un satélite, el del
   orquestador (el mismo orden en el servidor y en `lib/prd-locate.mjs`, UC-12211, UC-12219).
   - Si freeform: ya se hizo en Paso 7.7a (saltar este paso)
2. **(v5.32.0)** Construir el aggregate desde phase_outputs.jsonl con la tool
   `aggregate_phase_outputs` (Paso 5.1.1b). Sus `phase_deltas` son los bloques Markdown que
   antes llamábamos `implementation_deltas`.
3. Escribir la sección en el PRD con la tool `write_implementation_status(project_path, uc_id,
   branch, phase_deltas=agg.phase_deltas, us_id=us_id, behaviors={ac_id: frase})`: compila la
   sección y la añade al final del PRD (append-only). **`behaviors` (UC-12211)**: por cada criterio,
   en una frase, el comportamiento entregado («El recibo aparece en el correo del cliente»); va bajo
   «Comportamiento entregado», además de ficheros y decisiones. Con el MCP remoto, ver la nota de
   abajo (`files_content`).
4. (Lo hace la misma tool del paso 3.)
5. Commit del PRD actualizado **en la misma rama de la UC**, para que vaya en la misma PR que el
   código (en un satélite, en una PR del orquestador enlazada desde la descripción de esta):
   ```bash
   git add {ruta del PRD}
   git commit -m "docs({feature}): add Implementation Status for {uc_id}"
   git push origin {branch}
   ```
6. **Validación antes de fusionar (medida `spec_in_pr`, UC-12211).** El hook `prd-sync-guard`
   revisa `gh pr merge`: si la PR no cambia el PRD (ni enlaza una PR del orquestador que lo
   cambie), en «warn» avisa y en «block» detiene la fusión con el PRD esperado. Una UC sin PRD se
   marca antes con `update_uc(board_id, uc_id, no_prd_reason="por qué")` (al menos 10 caracteres);
   una UC anterior a la regla no se detiene.
7. Si `agg.overall_status == "empty"` → WARNING (probable Task legacy que no
   escribio phase_outputs.jsonl); fallback al flujo pre-v5.32 con git diff.

**Tambien disponible como MCP tool:** `write_implementation_status(project_path, uc_id, branch, phase_deltas)`
**Consulta posterior:** `get_implementation_status(project_path, item_id)` — devuelve JSON con deltas y overall_status

> **MCP remoto (UC-8604)**: el servidor alojado no lee tu repositorio. Pasa el PRD como
> `files_content={"doc/prds/{prd_file}": <contenido>}` (con `project_path="."`) y escribe el PRD
> que vuelve en `files_changed` antes del commit del paso 5. `get_implementation_status` igual,
> sin nada que escribir.

### 8.5.1b Marcar criterios y pasar a revisión (antes de fusionar)

> **UC-12401.** Los criterios se marcan **antes** de `gh pr merge`, no después: el hook
> `merge-guard` (medida `closing_evidence`) mira que cada criterio esté hecho con un recibo que
> pase. Una prueba de aceptación que falla se marca con `"passed": false`; su criterio queda
> sin demostrar y la fusión no sigue en «block» (en «warn», avisa). El autopilot **para aquí** y
> el informe dice qué criterio falla: no se fusiona a la espera de arreglarlo después.

#### Todos los backends (Trello/Plane/FreeForm):
1. Llamar `move_uc(board_id, uc_id, "review")` — mueve UC a **Review** (NO a Done)
2. Adjuntar evidencia: `attach_evidence(board_id, uc_id, "uc", "ag09", evidence_md)` (con el
   contrato de cada criterio, 7.5.9)
3. Reportar acceptance tests: `mark_ac_batch(board_id, uc_id, results)`, con un recibo por AC
   (`{"ac_id", "passed", "evidence": {type: test|screenshot|diff|url|pr, label, link?, detail?,
   commit, repo}}`, US-56/UC-5601): el panel y el portal lo enseñan como prueba de que el criterio se
   cumple. `commit` y `repo` son los de `.quality/evidence/{feature}/tested_commit.json` (7.5.11), y
   un enlace a un fichero del repo va a `https://github.com/{repo}/blob/{tested_commit}/…`, nunca a
   `blob/main` (UC-11702).
4. **Cada AC que cubre una prueba de aceptación lleva un recibo `test`** (UC-11703), además de su
   captura. Sale de `results.json` (7.5.6), una entrada por AC:

   ```
   {"ac_id": "{id}", "passed": {status == "PASS"}, "evidence": {
     "type": "test",
     "label": "{fichero .feature o de la prueba}: {scenario}",
     "link": "https://github.com/{repo}/blob/{tested_commit}/{ruta del fichero de la prueba}",
     "detail": "{status} · {N} pasos · {duration_ms} ms",
     "commit": "{tested_commit}", "repo": "{repo}",
     "test": "{fichero de la prueba}::{scenario}",
     "phase": "{título de la fase del plan que cubre el AC}",
     "files": ["{ficheros de esa fase que la rama cambió}"]}}
   ```

   **Criterio, fase, ficheros y prueba (UC-12604).** `phase` y `files` salen de la fase del plan
   cuya línea **Criterios:** nombra el AC (`check_plan_contract`, Paso 0.4d); si lo nombran varias,
   la primera, que es la que lo implementa (la de QA lo vuelve a nombrar), y `phase` lleva su título
   tal como está en el plan. `files` (como mucho 50 rutas de hasta 200 caracteres: si son más, las
   50 primeras; un recibo que pase del tope hace que `mark_ac_batch` no marque nada) se queda con
   los de esa fase que la rama cambió de verdad (`git diff --name-only origin/main...HEAD`). Los
   guardan todos los backends: native y FreeForm con el recibo, Trello y Plane en el comentario del
   criterio. `get_uc` los devuelve en cada criterio (`files` son los del recibo; los que el plan espera
   van aparte, en `plan_files`). Con un plan anterior (`contract_version: 0`) el recibo va sin
   `phase` ni `files`, como siempre.

   La captura (de 7.5.6 o de la verificación de 6.5.5) va en su propio `mark_ac`: un criterio puede
   tener varios recibos. `get_uc` marca como «sin prueba que se repita» (`flags`) el criterio hecho
   que no tiene ningún recibo `test` que pase: la suite de no regresión no lo vuelve a comprobar.

### 8.5.1c Aceptación de la persona antes de fusionar (UC-14903)

> Desde la 6.53.0 no hay evaluador aislado ni `record_review_verdict`: lo que cazaba ya lo cazan el CI
> local y las pruebas de cada criterio. El hook `merge-guard` (medida `human_acceptance`) solo mira
> si una persona aceptó la UC.

- **Autopilot «agresivo»**: no se pide nada más. No lances ningún subagente de revisión (la única
  excepción es la pasada por riesgo de la historia, 8.5.1d).
- **Otros niveles**: una **persona** acepta la UC en revisión desde el panel («Aceptar UC», UC-12404).
  Avisa con el enlace a la UC y espera: no fusiones antes. Si la devuelve, corrige, vuelve a marcar
  los criterios y espera otra vez su aceptación.
- En «warn» la fusión sigue y `merge-guard` avisa de lo que falta; en «block» la detiene hasta tenerlo.

### 8.5.1d Pasada por riesgo al fusionar la historia (UC-14902)

> Solo cuando esta fusión **cierra la historia**: las demás UC de la historia están hechas o en
> revisión. Una regla determinista decide si el cambio entero de la historia toca riesgo, y el LLM
> revisa solo donde la regla dice que lo hay, una vez por historia.

1. `story_risk_status(board_id, uc_id, repo="{owner/repo}")` devuelve `closes_story`, las UC de la
   historia con sus ficheros de cierre y lo que ya está registrado (`latest`, `review`). Con
   `closes_story: false`, sigue a 8.5.2: la pasada toca al fusionar la última UC.
2. La regla, en local (necesita git):

   ```bash
   mkdir -p .quality/evidence/{feature}/riesgo
   node .claude/hooks/lib/riesgo-historia.mjs --uc {uc_id} --board {board_id} --json \
     > .quality/evidence/{feature}/riesgo/regla.json
   ```

   Sin la identidad del dispositivo, añade `--otras UC-A,UC-B` con las demás UC de la historia. Mira
   la rama (`origin/main...HEAD`) y los commits de las demás UC en `origin/main` (los que nombran la
   UC en su asunto); una UC sin commits cuenta por sus ficheros de cierre. Las pruebas y la
   documentación no cuentan. Devuelve `verdict`, `rule_version`, `files`, `triggers` (cada fichero
   que activa la regla y por qué) y `sources` (de dónde salió el cambio de cada UC). La regla son los
   patrones versionados de `.claude/hooks/lib/riesgo-patrones.mjs`, más el contrato de API y la
   migración del radio de impacto. Mira las líneas añadidas y las quitadas, y un fichero movido
   cuenta con todo su contenido.
3. Según `verdict`:
   - **`sin_riesgo`**: `record_story_risk(board_id, us_id, "sin_riesgo", rule_version, files=files)`.
     No se lanza ninguna revisión por LLM. El servidor suma los ficheros de cierre de las UC de la
     historia; si responde `STORY_HAS_RISK` (un fichero es riesgo por su ruta), sigue como `riesgo`.
   - **`riesgo`**: reserva la revisión única con
     `record_story_risk(board_id, us_id, "riesgo", rule_version, files=files, triggers=triggers)`.
     - `status: "already_reviewed"`: la historia ya tuvo su revisión. **No lances otra**: sigue a 8.5.2.
       Si la respuesta trae `uncovered` (ficheros con riesgo que entraron después y la revisión no
       leyó), díselo a la persona con esa lista: solo hay una revisión por historia y decide ella.
     - `status: "review_pending"`: otra sesión la reservó y no registró sus hallazgos. **No lances
       otra**: avisa a la persona con quién y cuándo. Si la reservó esta misma sesión y se cortó, la
       respuesta es `reserved` con `resumed: true`: termina la revisión.
     - `status: "reserved"`: escribe en `.quality/evidence/{feature}/riesgo/` el cambio entero de la
       historia en `historia.diff` (`git diff origin/main...HEAD -- <files>` más `git show <commit> --
       <files>` de cada commit de `sources`, con los `files` de la regla: sin pruebas ni
       documentación, que no cuentan y multiplican el tamaño) y sus criterios en `criterios.md`
       (`get_uc` de cada UC). Después lanza **un**
       subagente con la herramienta `Agent` y `subagent_type: "specbox-riesgo"`
       (`.claude/agents/specbox-riesgo.md`: solo lee, contexto limpio, sin el CLAUDE.md del proyecto,
       80 turnos como mucho). El encargo, corto: la carpeta `.quality/evidence/{feature}/riesgo/` y
       el encargo `.claude/skills/implement/reference/encargo-riesgo.md`, limitado a seguridad y
       datos; lee solo esos tres ficheros. Con la UC activa, `subagent-launch-guard` no deja lanzarlo
       sin tipo ni con uno genérico. Si el proyecto no tiene `.claude/agents/specbox-riesgo.md`,
       `specbox hooks update` lo instala.
     - Cada hallazgo se convierte en una prueba nueva **en la sesión principal**. Escríbela,
       comprueba que falla, arregla el código y comprueba que pasa. Su recibo va al criterio que
       protege, con `mark_ac`: `type: "test"`, `label` que empiece por «Hallazgo de la revisión por
       riesgo», `test` y, en `detail`, «falla antes del arreglo (commit X), pasa después (commit Y)».
       Un hallazgo de una UC ya cerrada va al criterio de esa UC.
     - Al terminar, `record_story_risk(board_id, us_id, "riesgo", rule_version, findings=[{summary,
       uc_id, ac_id, file, test, fix}])`, con la lista vacía si no hubo hallazgos. No hay otra revisión.
   - **`sin_comprobar`**: no se pudo leer el cambio de alguna UC (`unchecked`). Trátalo como `riesgo`
     (el lado seguro) y dilo en el resumen.
4. Una sospecha que no se puede demostrar con una prueba («Para la persona:» en la respuesta del
   revisor) va al resumen para la persona y no detiene la fusión.

El hook `merge-guard` deja una nota en `gh pr merge` si la fusión cierra una historia con riesgo sin
la revisión reservada, o una historia sin riesgo que no está registrada. Trello y Plane no guardan la
pasada (`STORY_RISK_NOT_STORED`): se hace igual y se dice en el resumen.

### 8.5.2 Merge

```bash
gh pr merge --squash --delete-branch
```

### 8.5.3 Actualizar main

```bash
git checkout main
git pull origin main
```

### 8.5.4 Actualizar work item (después de fusionar)

Los criterios y el paso a revisión ya se hicieron en 8.5.1b, antes de fusionar. Aquí solo se
comprueba con `get_uc` que la UC sigue en **Review** con sus recibos.

> **IMPORTANTE**: El agente NUNCA mueve a Done. Solo a Review.
> El humano revisa la PR, ejecuta flujos manuales, verifica E2E,
> y SOLO ENTONCES mueve a Done (manualmente o via complete_uc).
> La US sigue sola a sus UCs (UC-4305): pasa a Review cuando todos sus
> UCs estan en Review/Done y a Done cuando se completa el ultimo. No hace
> falta llamar a `move_us`; la decision humana sigue siendo completar cada UC.

**Los ficheros de la UC al cerrarla (UC-12603).** Quien llame a `complete_uc` le pasa los ficheros
que cambió la PR de la UC y su repositorio, sacados de la PR fusionada. `gh pr view --json files`
devuelve como mucho 100: usa la API paginada.

```bash
gh api "repos/<owner>/<repo>/pulls/<n>/files" --paginate -q '.[].filename'
```

```
complete_uc(board_id, uc_id, evidence=..., files=[<esas rutas>], repo="<owner>/<repo>")
```

El tablero los guarda con la UC (si se vuelve a cerrar, suma los de la PR nueva; con una UC ya
cerrada, la misma llamada añade la lista sin moverla). Un cambio posterior en uno de ellos, desde otra
UC o sin UC y en el mismo repositorio, sale en la puerta de desviación con esta UC y la propuesta de
revisar sus criterios. Sin `files`, la UC no avisa nunca y la respuesta lo dice
(`closed_files_missing`); `move_uc` a «done» tampoco guarda la lista. Trello y Plane no la guardan
(`closed_files_not_stored`).

**El documento de comportamiento (UC-12605).** Al cerrar la UC con `complete_uc`, el hook
`app-docs-fragment` escribe en `doc/spec/<funcionalidad>.md` (la carpeta del PRD de la historia, en el
orquestador si es multirepo) la sección de cada historia que define el PRD, con sus UC cerradas y sus
criterios: lo que el sistema hace hoy. Si todas esas historias quedan sin nada pendiente, marca el PRD
como superado con la fecha y ese documento, y desde entonces `run_acceptance_check` lee el documento y
no el PRD; si una vuelve a tener trabajo (`start_uc`, `import_spec` con UC nuevas, `add_uc`, `move_uc`
fuera de «done»), le quita la marca en cualquier rama. Lo
hace solo con el repositorio del canon en su rama principal (como el roadmap) y con un servidor 6.47.0
o posterior: el cierre que /implement hace tras fusionar y volver a main lo deja escrito; súbelo con el
siguiente cambio de docs. No pases `with_behavior_doc` ni `behavior_doc_us_ids` a mano: los pone el hook.

### 8.5.5 Siguiente UC/card

#### Si origen es una épica (EP-NN mode, US-78):
```
→ Llamar find_next_uc(board_id, epic=EP-NN) para la siguiente UC de la épica
→ Si devuelve una UC: start_uc y volver a 0.1a-bis paso 3
→ Si devuelve None: la épica no tiene más UC pendientes → parar y resumir con get_epic
```

#### Si origen es Trello (US-XX mode):
```
→ Llamar find_next_uc(board_id) para obtener siguiente UC en Backlog
→ Si hay UC disponible:
  → start_uc(board_id, uc_id) — mueve el UC (y su US, si hace falta) a In Progress
  → Volver a Paso 0.1a con el nuevo UC
  → El nuevo feature branch parte del main actualizado (post-merge)
  → CERO conflictos garantizados
→ Si no hay mas UCs en Backlog:
  → Verificar si todos los UCs de la US estan en Review o Done
  → La US ya esta en Review sola (UC-4305); pasara a Done cuando el humano
    complete el ultimo UC — no llamar a move_us
  → Finalizar pipeline con resumen global
```

#### Si origen es plan local:
```
→ Volver a Paso 0 con la siguiente card
→ El nuevo feature branch parte del main actualizado (post-merge)
→ CERO conflictos garantizados
```

Si no hay mas cards → finalizar pipeline con resumen global.

---

## Output Final

```
## ✅ Implementacion Completada

**Plan**: `{path al plan}`
**Rama**: `feature/{nombre}`
**PR**: {url de la PR}

### Resumen de ejecucion:

| Fase | Estado | Commits |
|------|--------|---------|
| Diseño Stitch | ✅/⏭️ Saltado | {N} |
| Design-to-code | ✅/⏭️ Saltado | {N} |
| {Fase 1 del plan} | ✅ | {N} |
| {Fase 2 del plan} | ✅ | {N} |
| Integracion | ✅ | {N} |
| QA | ✅ | {N} |

### Metricas:

- **Archivos creados**: {N}
- **Archivos modificados**: {N}
- **Tests**: {N} pasando
- **Coverage**: {X}%
- **Commits**: {N} totales
- **Diseños Stitch**: {N} pantallas (si aplica)

### PR lista para review:
{url de la PR}
```

---

## Self-Healing Protocol

Cuando una fase falla, el sistema intenta auto-recuperarse antes de pedir intervención humana.

### Nivel 1: Auto-Fix (automático, sin preguntar)

Para errores de lint/format:
1. Ejecutar auto-fix del stack:
   - Flutter: `dart fix --apply && dart format .`
   - React: `npx eslint --fix . && npx prettier --write .`
   - Python: `ruff check --fix . && ruff format .`
   - GAS: `npx eslint --fix .`
2. Re-ejecutar validación
3. Si pasa → continuar. Si falla → escalar a Nivel 2

### Nivel 2: Diagnóstico + Fix (automático, 1 intento)

Para errores de compilación o imports:
1. Leer el error completo (primeras 50 líneas)
2. Identificar la causa raíz:
   - Import faltante → añadir import
   - Tipo incorrecto → corregir tipo
   - Archivo referenciado no existe → crear stub o corregir path
   - Dependencia faltante → añadir a pubspec/package.json/requirements
3. Aplicar fix
4. Re-ejecutar validación
5. Si pasa → continuar. Si falla → escalar a Nivel 3

### Nivel 3: Rollback parcial (automático, último recurso)

Si el error persiste tras Nivel 2:
1. Guardar checkpoint con status "failed" y error details
2. `git stash` los cambios de la fase actual
3. Registrar en `.quality/evidence/${feature}/healing.jsonl`:
   ```jsonl
   {"phase": N, "error": "...", "level": 3, "action": "rollback", "timestamp": "..."}
   ```
4. Intentar la fase una vez más desde cero (fresh attempt)
5. Si falla de nuevo → escalar a Nivel 4

### Nivel 4: Intervención humana (reportar y pausar)

Si nada funciona:
1. Guardar checkpoint con status "needs_human" y full error context
2. Generar `.quality/evidence/${feature}/error_report.md` con:
   - Fase que falló y número de intentos
   - Error completo
   - Fixes intentados
   - Archivos modificados en la fase
   - Sugerencia de resolución
3. Reportar al usuario: "Phase {N} failed after 2 attempts. See error report at .quality/evidence/{feature}/error_report.md"
4. Preguntar: "¿Quieres que intente un approach diferente, o prefieres intervenir manualmente?"

### Retry Budget

- Máximo 2 intentos completos por fase (original + 1 retry)
- Máximo 3 auto-fixes de lint por fase
- Si 2 fases consecutivas fallan → detener pipeline y generar report completo
- Total de auto-heals por implementación: máximo 8

### Logging

TODOS los intentos de self-healing se registran en `.quality/evidence/${feature}/healing.jsonl`:
```jsonl
{"phase": 1, "error": "dart analyze: 3 errors", "level": 1, "action": "dart fix --apply", "result": "resolved", "timestamp": "..."}
{"phase": 3, "error": "build failed: missing import", "level": 2, "action": "added import to user_bloc.dart", "result": "resolved", "timestamp": "..."}
```

### Error en generacion Stitch

```
1. Registrar el error
2. Reintentar UNA vez
3. Si falla de nuevo:
   - Continuar con las demas pantallas
   - Reportar pantallas fallidas al final
   - La implementacion continua sin esos diseños
```

### Tests no alcanzan 85% coverage

```
1. Identificar archivos sin coverage
2. Generar tests adicionales (hasta 3 intentos)
3. Si no se alcanza:
   - Reportar coverage actual
   - Listar archivos que necesitan tests
   - Crear la PR de todas formas con nota sobre coverage
```

### Conflictos de merge

```
1. NO resolver automaticamente
2. Reportar los archivos en conflicto
3. Pedir al usuario que resuelva
4. Continuar despues de la resolucion
```

---

## Checklist de Calidad

- [ ] Plan leido y parseado correctamente
- [ ] Rama creada desde main
- [ ] Stack detectado
- [ ] Stitch Design Gate pasado (Paso 0.5d — si UC tiene pantallas)
- [ ] VEGs cargados del plan (si aplica)
- [ ] Disenos Stitch generados con directivas VEG (si aplica)
- [ ] Usuario informado de costes antes de generar (Paso 3.5.0 — €0 con Canva)
- [ ] MCP health check ejecutado antes de generar imagenes (Paso 3.5.1)
- [ ] Imagenes generadas con MCP o PENDING_IMAGES.md creado (Paso 3.5.4)
- [ ] Motion dependencies instaladas antes de design-to-code (Paso 4.0)
- [ ] Design-to-code ejecutado con Motion Catalog (si VEG activo)
- [ ] Mobile hover→tap enforcement aplicado (si proyecto responsive/mobile)
- [ ] Assets VEG registrados en el proyecto (Paso 6.1b, si aplica)
- [ ] Todas las fases del plan implementadas
- [ ] Commits parciales por fase
- [ ] Integracion completada (DI, routing, config)
- [ ] Pantallas verificadas (Paso 6.5): `.verify.md` con veredicto, capturas versionadas y, como mucho, una ronda de corrección sin datos inventados
- [ ] Build sin errores
- [ ] Tests con 85%+ coverage
- [ ] Lint sin errores
- [ ] PRD con acceptance criteria (AC-XX) localizado
- [ ] Acceptance tests generados (1 por criterio funcional)
- [ ] Evidencia visual capturada (screenshots/traces)
- [ ] CI local en verde
- [ ] Cada criterio con un recibo que pasa (su prueba)
- [ ] Fuera de «agresivo», la UC aceptada por una persona en el panel
- [ ] PR creada con secciones Design Review (si hay pantallas) y Acceptance Evidence
- [ ] Work item actualizado (si aplica)
- [ ] Self-healing log limpio (0 level 3+ events)
- [ ] Healing budget no excedido (≤8 auto-heals total)

---

## Referencia Rapida

| Concepto | Valor |
|----------|-------|
| Planes | `doc/plans/{nombre}_plan.md` |
| Diseños | `doc/design/{feature}/` |
| Branch naming | `feature/{nombre-plan-kebab-case}` |
| Coverage minimo | 85% |
| Commits | Uno por fase + integracion + tests + acceptance |
| PR body | Summary + Changes + Stitch + Acceptance Evidence + Test Plan |
| Acceptance tests | `test/acceptance/` o `tests/acceptance/` |
| Evidencia acceptance | `.quality/evidence/{feature}/acceptance/` |
| Calidad | CI local en verde (sin AG-08) |
| Aceptación | Recibo de cada criterio = su prueba; fuera de «agresivo», una persona en el panel |
| Merge secuencial | Auto-merge con CI en verde, criterios demostrados y, si hace falta, la persona |

---

## Referencia MCP Trello (dev-engine-trello)

| Tool | Uso en /implement |
|------|-------------------|
| `get_us(board_id, us_id)` | Paso 0: cargar datos de la US |
| `list_uc(board_id, us_id)` | Paso 0: listar UCs hijos |
| `get_uc(board_id, uc_id)` | Paso 0: detalle completo del UC (ACs, pantallas) |
| `find_next_uc(board_id, epic?, satellite?)` | Paso 0/8.5: determinar siguiente UC a implementar (por épica o satélite, US-78) |
| `start_uc(board_id, uc_id)` | Paso 0: mover UC (y su US) a In Progress + timestamp |
| `complete_uc(board_id, uc_id, evidence, files, repo)` | Paso 8.5: mover UC a Done + actualizar US (a Done si era el ultimo UC); `files` y `repo` = los de su PR (UC-12603) |
| `move_us(board_id, us_id, target)` | Solo correcciones manuales: start_uc / move_uc / complete_uc ya mueven la US (UC-4305) |
| `mark_ac_batch(board_id, uc_id, results)` | Paso 8.5: reportar resultados de ACs a Trello |
| `attach_evidence(board_id, id, type, kind, md)` | Paso 8.5: adjuntar delivery report como PDF |
| `get_evidence(board_id, id, type)` | Paso 0: buscar plan/PRD adjunto |
