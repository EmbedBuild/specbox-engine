# /implement · Fases: Paso 2, Execution Strategy, Pasos 5 y 6

> Referencia de `/implement` (US-158 · UC-15802). Cómo se lanza cada fase en un subagente `specbox-fase`,
> con qué encargo, qué se hace tras cada una y la integración. Movido del núcleo en la 6.58.2;
> `correspondencia.md` dice dónde estaba cada paso.

## Paso 2: Orquestacion por Sub-Agentes (Aislamiento Estricto)

> Las fases del plan las implementa el agente de fase; la sesión principal planifica, delega y consolida, y escribe
> las pruebas de aceptación antes de lanzarlas (Paso 3.6). Ver `rules/GLOBAL_RULES.md`, sección «Aislamiento Estricto del Orquestador».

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

> **Sin revisiones en cadena (UC-14903).** /implement ya no lanza AG-08 (Quality Audit),
> AG-09a (Acceptance Tests), AG-09b (Acceptance Gate) ni un evaluador aislado: la calidad la mide el
> CI local (`bash scripts/ci-local.sh` o el `ci:local` del proyecto: lint, pruebas, cobertura con
> trinquete), el contrato y las pruebas de aceptación los escribe **la misma sesión** que implementa,
> antes que el código (Paso 3.6), y el recibo de cada criterio es el resultado de su prueba (Paso 7.7). Fuera del autopilot
> «agresivo», antes de fusionar acepta una persona en el panel (Paso 8.5.1c). Las definiciones de
> `agents/` siguen ahí para `/audit` y `/acceptance-check`.

### 2.2 Orden de ejecucion (secuencial)

```
Orquestador: Parsea plan → Extrae fases → Persiste plan en Engram
  |
  ├─ Orquestador: Diseño Stitch (Paso 3, si aplica; usa el MCP) → checkpoint
  ├─ Orquestador: contrato y pruebas de cada criterio (Paso 3.6, misma sesión) → commit
  ├─ Task(AG-03): DB/Infra → reporte → mem_save → checkpoint
  ├─ Task(AG-02): Design-to-code (si aplica) → reporte → checkpoint
  ├─ Task(AG-01): Feature → reporte → mem_save → checkpoint
  ├─ Task(AG-07): Apps Script (si aplica) → reporte → checkpoint
  ├─ Task(AG-05): n8n (si aplica) → reporte → checkpoint
  ├─ Task(Orq.): Integracion (DI, routing) → commit
  ├─ Task(AG-04): QA → reporte → checkpoint
  ├─ Orquestador: ejecuta las pruebas de aceptación (Paso 7.5) → CI local → recibos
  |
  └─ Orquestador: Consolida → Push → PR → mem_session_summary
```

Cada `Task(AG-XX)` es un subagente del agente de fase (2.1).

### 2.3 Protocolo de delegacion por fase

Para cada fase, el orquestador ejecuta:

```
1. PREPARAR el encargo del Paso 5.0 (por debajo del tope de context-budget-guard: 16.000 tokens
   por defecto, task_isolation.task_budget_tokens):
   - Extraer SOLO la seccion de la fase del plan
   - Cargar overview de arquitectura del stack (~500 words max)
   - Listar los ficheros de la fase y las funciones que toca, con su línea (UC-15802):
     `node <carpeta de esta skill>/scripts/encargo-fase.mjs <plan> <N>` (paths, no contenido)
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

## Execution Strategy: Task Isolation with Context Budget

Cada fase va en el agente de fase (`specbox-fase`): arranca con su propio contexto, de unos 7.000 tokens frente a los
70.000 de un subagente genérico (`doc/research/agente-de-fase/`).

### Context Budget per Phase

El encargo lleva rutas, funciones y líneas, no el contenido de los ficheros: el agente de fase lee lo que necesita.
`context-budget-guard` mide cada encargo y avisa, o en «block» no lo lanza, por encima de su tope (16.000 tokens por
defecto, `task_isolation.task_budget_tokens`).

### Context Loading Rules

**INCLUIR en el Task:**
- Descripción de la fase (copiada literalmente del plan)
- File ownership del agente asignado a esta fase
- Archivos existentes que la fase va a MODIFICAR: ruta, función y línea (`scripts/encargo-fase.mjs`), para que el
  subagente lea la función y no el fichero entero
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

El encargo de cada fase es uno solo: el del Paso 5.0, con el que se lanza el agente de fase (`Agent`,
`subagent_type: "specbox-fase"`). Lleva el contexto por fichero (`execution_context.json`), los ficheros y las
funciones de la fase (`encargo-fase.mjs`), el checkpoint (`implement-checkpoint.mjs`) y el delta en
`phase_outputs.jsonl`, que es lo que el cierre compara con la línea **Ficheros:** del plan.

### Context Saturation Prevention

De cada fase se guardan su delta (`phase_outputs.jsonl`) y el checkpoint; el informe del agente de fase no hace falta
repetirlo.

### Budget Verification (optional, pre-flight)

Before spawning a Task, the main agent can estimate the context load:
```bash
.quality/scripts/context-budget.sh lib/features/{feature_name}/
```
If the result exceeds 30% of context window → split the phase into sub-phases.

---

## Paso 5: Ejecutar Fases de Implementacion (Delegacion a Sub-Agentes)

> Cada fase se delega al agente de fase (2.1). Ver Paso 2.3 para el protocolo de delegacion.

### 5.0 Protocolo de delegacion (v5.32.0 — bloque reusable)

> Este bloque se aplica ANTES de cada `Task(AG-XX)` del Paso 5.1. Los Pasos 3.6, 7.5 y 7.7
> no delegan (UC-14903): los hace la misma sesión. Garantiza:
> - aislamiento real de contexto por Task
> - validacion mecanica de budget (16k tokens por defecto, ver
>   `context-budget-guard.mjs`, que vigila la herramienta de subagentes de
>   Claude Code: `Agent`, o `Task` en versiones anteriores)
>
> `Task(AG-XX)` en esta skill nombra el paso de delegacion, no la herramienta: el subagente es el
> agente de fase (2.1, US-157 · UC-15701). AG-XX es el rol del encargo y de `active_agent.json`, no el tipo.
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

FILES:
- Files to modify: {salida de `node <carpeta de esta skill>/scripts/encargo-fase.mjs <plan> {N}`: «ruta — función (línea N)», «ruta (nuevo)» y las funciones «no encontrada»}

OWNERSHIP (enforced by file-ownership-guard.mjs):
  You may only write/edit files inside: {ownership_paths from file-ownership.md}.
  Suspicious paths (../, /abs) will be blocked. If you need to touch files
  outside your ownership, report it as a pending dependency in your delta.

QUALITY RULES:
  - Las pruebas de la UC y su contrato ya están escritos (Paso 3.6) y no los cambies: tu código hace que pasen. Si crees que una está mal, dilo en tu resumen.
  - Prueba solo lo que tocas: lint, compilación y las pruebas de lo que toca (los ficheros de esta fase, una a una). Lint 0/0/0.
  - El CI local, la mutación, las e2e y la aceptación son de la sesión principal (Paso 7.x): no son de esta fase. Si algo los necesita, dilo en tu resumen.
  - If lint fails, apply self-healing (Level 1 first, then Level 2).
  - Healing budget: max 8 attempts per feature (healing-budget-guard.mjs).
  - Save checkpoint: node .claude/hooks/implement-checkpoint.mjs {feature} {N} {phase_name}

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

**Si el subagente se corta por su tope** (`subagent-guard`), no lances otro para la misma fase desde cero: pídele con
`SendMessage` y su id que responda, sin herramientas, con lo que hizo, qué ficheros tocó y lo que falta. Su cuenta
sigue, así que no puede seguir trabajando. Lanza después un agente de fase nuevo con ese resumen en el encargo, para que
no repita lo que ya está.

**Despues** del retorno del Task:

1. **Limpieza obligatoria del marcador**: `Write` de `.quality/active_agent.json` con `{}`. Sin
   `agent`, `file-ownership-guard.mjs` no actúa (es el orquestador quien escribe).
2. **Telemetría local**: en `.quality/task_isolation.json` (`Read` + `Write`; si no existe, `{}`),
   poner `enabled: true`, `last_feature_slug: "{feature}"` y `last_event_at` (ahora, UTC). El
   contador `tasks_run_total` ya lo subió `context-budget-guard.mjs` al lanzar el subagente.

**Si el Task falla o se corta**: la limpieza del marcador va igual. El siguiente Task lo encuentra
sin `agent` y el guard no supone ningún agente activo.

### 5.1 Para cada fase del plan

El orquestador lanza un subagente por fase con la herramienta `Agent`, `subagent_type: "specbox-fase"` y el encargo
del Paso 5.0. El agente de fase guarda su checkpoint con `implement-checkpoint.mjs` antes de volver.

### 5.1.1 Post-Task (orquestador)

```
¿phase_status?
├── complete → Commit parcial + mem_save resumen + siguiente fase
├── needs_healing → Lanzar otra vez el agente de fase (2.1) con el encargo de healing (ver Self-Healing Protocol)
└── failed → Guardar checkpoint failed + escalar a humano
```

### 5.1.1a Pipeline State Update (Post-Phase) — v5.19.0 Mechanical Enforcement

Despues de guardar el checkpoint, actualiza `pipeline_state.json`: con él `pipeline-phase-guard.mjs` comprueba el
orden de las fases.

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

Si una fase no aplica al proyecto (por ejemplo, no hay DB), márcala como completada al inicio para que el guard no
bloquee las fases que dependen de ella:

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

> La fuente de verdad para los deltas paso de "lo que el orquestador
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

Este paso es informativo (nunca bloquea). Si `phase_outputs.jsonl`
no existe (Task legacy que no lo escribio), `aggregate_phase_outputs` retorna
`overall_status="empty"` y el orquestador continua con la observacion via
git diff como fallback (compat con el flujo anterior).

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
