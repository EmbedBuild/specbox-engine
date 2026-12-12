# /optimize-agents · Puntuación y salida: Pasos 7 y 8

> Referencia de `/optimize-agents` (US-158 · UC-15803). Al puntuar y escribir el informe. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 7: Calcular Health Score

```
Componentes (ponderados):
  Documentation Sync:        25 puntos
  Validation Strategy:       15 puntos
  Model Optimization:        10 puntos
  Team Coordination:         20 puntos   ← NUEVO (reemplaza Parallelization)
  Deprecation Hygiene:       15 puntos
  Agent Teams Readiness:     15 puntos   ← NUEVO
                             ─────────
  TOTAL:                    100 puntos

Penalización por hallazgo:
  LOW:      -2 puntos (mínimo 0 por categoría)
  MEDIUM:   -5 puntos
  HIGH:     -10 puntos
  CRITICAL: -15 puntos

Si un check no aplica (ej: no hay feature pipeline):
  → No penalizar, dar puntos completos de esa categoría
```

| Score | Rating | Etiqueta |
|-------|--------|----------|
| 90-100 | Excelente | Sistema de agentes bien mantenido |
| 70-89 | Bueno | Mejoras menores recomendadas |
| 50-69 | Regular | Varios issues necesitan atención |
| 30-49 | Pobre | Overhaul significativo recomendado |
| 0-29 | Crítico | Reestructuración mayor necesaria |

---

## Paso 8: Generar Output

### Modo: `audit` (default)

Imprimir directamente en la conversación:

```
════════════════════════════════════════════════════════════
  AGENT SYSTEM OPTIMIZATION REPORT v2
  Project: [nombre del proyecto de CLAUDE.md o nombre del directorio]
  Stack: [stacks detectados]
  Infra: [infra detectada]
  System: [LEGACY_ONLY | NATIVE_ONLY | HYBRID | NO_AGENTS]
  Engine: SpecBox Engine v[VERSION] [o "not found"]
  Agents: [N] detected ([N] active, [N] deprecated)
  Teams: [N native teams] ([N active tasks], [N stuck])
  Date: [fecha]
════════════════════════════════════════════════════════════

HEALTH SCORE: [XX]/100 — [Rating]

────────────────────────────────────────────────────────────
1. DOCUMENTATION SYNC                           [XX/25]
────────────────────────────────────────────────────────────

[Si hay issues:]
| # | Sev. | Archivo | Issue | Recomendación |
|---|------|---------|-------|---------------|
| 1 | CRIT | agents/XxxAgent.md | Referencia Firebase, proyecto usa Supabase | Actualizar refs de backend |
| 2 | HIGH | ORCHESTRATOR.md | Lista DesignSystemAgent sin marca deprecated | Añadir DEPRECATED o eliminar |
| 3 | MED  | commands/feature.md | Referencia path lib/data/ que está prohibido | Actualizar paths |

[Si no hay issues:]
✅ Toda la documentación de agentes es consistente con el estado actual del proyecto.

────────────────────────────────────────────────────────────
2. VALIDATION STRATEGY                          [XX/15]
────────────────────────────────────────────────────────────

Pipeline: [nombre del comando]
Pasos: [N] total, [N] checkpoints
Ratio: [X]% — [Rating]

[Si Agent Teams habilitado:]
Hooks configurados:
  TeammateIdle:   [✅ Sí / ❌ No]
  TaskCompleted:  [✅ Sí / ❌ No]

[Si hay issues:]
| # | Entre pasos | Issue | Recomendación |
|---|-------------|-------|---------------|
| 1 | Repository → UI | Sin checkpoint de validación | Añadir `[analyze cmd]` checkpoint |

[Si no hay issues:]
✅ Los checkpoints de validación están bien distribuidos.

────────────────────────────────────────────────────────────
3. MODEL OPTIMIZATION                           [XX/10]
────────────────────────────────────────────────────────────

| Agente/Rol | Modelo Actual | Recomendado | Nota |
|------------|--------------|-------------|------|
| Lead | sonnet | sonnet | ✅ |
| Flutter Specialist | sonnet | sonnet | ✅ |
| QAValidator | (ninguno) | haiku | ⚠️ Añadir recomendación |

[Si Agent Teams:]
Coste estimado por sesión de team (4 teammates × sonnet): ~20x coste base
Ahorro si QA usa haiku: -15% del total

[Si no hay issues:]
✅ Todos los agentes tienen recomendaciones de modelo apropiadas.

────────────────────────────────────────────────────────────
4. TEAM COORDINATION                            [XX/20]
────────────────────────────────────────────────────────────

[File Ownership Matrix:]
                        | Flutter | React  | Python | DB     | QA     |
  lib/                  |    ★    |        |        |        |        |
  src/                  |         |   ★    |        |        |        |
  backend/              |         |        |   ★    |        |        |
  supabase/ + neon/     |         |        |        |   ★    |        |
  test/ + __tests__/    |         |        |        |        |   ★    |

Conflictos detectados: [N]
[Si hay conflictos, listarlos con severidad]

[Paralelización:]
Pipeline actual:
  DB Setup ──→ Models ──→ Repository ──→ BLoC ──→ UI
                                         ↓
                                       Tests

Oportunidades de paralelización:
| Grupo paralelo | Ahorro estimado |
|---------------|-----------------|
| UI + i18n + Routing | ~27% |
| Unit tests + Widget tests | ~15% |

[Comunicación inter-agente:]
| Patrón actual | Recomendado | Razón |
|--------------|-------------|-------|
| Sin comunicación | Agent Teams message | Frontend depende de API contracts de Backend |

[Failure documentation:]
Estado: [GOOD / MODERATE / POOR]

────────────────────────────────────────────────────────────
5. DEPRECATION HYGIENE                          [XX/15]
────────────────────────────────────────────────────────────

[Si hay issues:]
| # | Agente/Archivo | Estado | Issue |
|---|---------------|--------|-------|
| 1 | DesignSystemAgent.md | DEPRECATED | Sigue en ORCHESTRATOR sin marca |
| 2 | OldDataAgent.md | STALE | Referencia feature eliminada |

[Si Agent Teams:]
Teams huérfanos: [N]
Tareas stuck: [N]
Sesiones tmux zombie: [N]

[Si no hay issues:]
✅ No se encontraron agentes obsoletos o deprecados sin marcar.

────────────────────────────────────────────────────────────
6. AGENT TEAMS READINESS                        [XX/15]
────────────────────────────────────────────────────────────

Prerequisitos:
  Agent Teams habilitado:   [✅ / ❌]
  tmux instalado:           [✅ / ❌]
  Git inicializado:         [✅ / ❌]
  CLAUDE.md configurado:    [✅ / ❌]

Complejidad del proyecto: [X]/13 — [Simple/Moderado/Complejo/Masivo]
Recomendación: [Subagents suficientes / Agent Teams opcional / Agent Teams recomendado]

[Si recomienda Agent Teams:]
Estructura propuesta:
| Rol | Modelo | File Ownership |
|-----|--------|---------------|
| Lead | sonnet | (coordinación) |
| [roles según stack] |

[Si ya tiene Agent Teams:]
Estado actual del equipo: [métricas]

────────────────────────────────────────────────────────────
7. ENGINE SYNC                                 [info]
────────────────────────────────────────────────────────────

Engine: SpecBox Engine v[VERSION] — [ruta del engine]

Commands (symlinks):
  /prd              [✅ Linked / ⚠️ Copia suelta — ejecutar ./install.sh]
  /plan             [✅ Linked / ⚠️ Copia suelta]
  /adapt-ui         [✅ Linked / ⚠️ Copia suelta]
  /optimize-agents  [✅ Linked / ⚠️ Copia suelta]

[Si hay archivos copiados del engine en el proyecto:]
Archivos del proyecto vs engine:
| Archivo | Estado | Detalle |
|---------|--------|---------|
| .claude/agents/orchestrator.md | ✅ SYNCED | Idéntico al engine |
| .claude/agents/feature-generator.md | ⚠️ OUTDATED | Engine modificado el [fecha] |
| .claude/team-config.json | 🔧 CUSTOM | Personalizado (revisar manualmente) |

[Si hay archivos OUTDATED:]
Para actualizar, copiar desde el engine:
  cp ~/specbox-engine/agents/feature-generator.md .claude/agents/
  [comando por cada archivo outdated]

[Si no se encontró el engine:]
⚠️ SpecBox Engine no encontrado.
  Instalar: git clone <repo-url> ~/specbox-engine && cd ~/specbox-engine && ./install.sh

════════════════════════════════════════════════════════════
  RESUMEN
════════════════════════════════════════════════════════════

Quick Wins (< 5 min cada uno):
  1. [acción específica con archivo]
  2. [acción específica con archivo]

Mejoras a Medio Plazo:
  1. [acción con estimación de esfuerzo]
  2. [acción con estimación de esfuerzo]

Agent Teams Actions:
  1. [acción relacionada con teams si aplica]

Para aplicar fixes:    /optimize-agents apply
Para generar report:   /optimize-agents report
Para init Agent Teams: /optimize-agents team-init
Para migrar a Teams:   /optimize-agents migrate
════════════════════════════════════════════════════════════
```

### Modo: `report`

Mismo contenido que audit, pero:
1. Crear `doc/plans/agent_optimization_report.md` con el report completo
2. Incluir diffs de modificación propuestos para cada recomendación
3. Añadir "Checklist de Implementación" al final:

```markdown
## Checklist de Implementación

### Quick Wins
- [ ] [Acción 1] — Archivo: [path] — Cambio: [descripción]
- [ ] [Acción 2] — Archivo: [path] — Cambio: [descripción]

### Medio Plazo
- [ ] [Acción 1] — Archivos: [paths] — Esfuerzo: [estimación]
- [ ] [Acción 2] — Archivos: [paths] — Esfuerzo: [estimación]

### Agent Teams
- [ ] [Acción 1] — Config: [detalle]
- [ ] [Acción 2] — Config: [detalle]

---
*Generado por /optimize-agents el [fecha]*
```

### Modo: `apply`

1. Ejecutar audit completo
2. Presentar hallazgos agrupados por tipo de acción
3. Para cada fix, mostrar el cambio propuesto y PEDIR confirmación:

```
Cambio propuesto 1 de N:

Archivo: .claude/agents/XxxAgent.md
Acción: Actualizar referencia de backend
Cambio:
  ANTES: **Backend:** Firebase (Firestore + Auth)
  DESPUÉS: **Backend:** Supabase (PostgreSQL + Auth)

¿Aplicar? (opciones: Sí / No / Aplicar todos / Saltar resto)
```

4. Aplicar cambios confirmados
5. Ejecutar validación post-cambio:

**Flutter:** `dart analyze`
**Node/React:** `npm run lint` o `npx eslint .` o `npx tsc --noEmit`
**Python:** `python -m mypy .` o `python -m flake8 .`
**Rust:** `cargo check`
**Go:** `go vet ./...`

### Modo: `team-init`

Genera la configuración completa de Agent Teams para el proyecto actual.

**Pasos:**

1. Ejecutar detección de stack (Paso 0.1)
2. Evaluar complejidad (Paso 6.2)
3. Proponer estructura de team (Paso 6.3) y pedir confirmación
4. Generar los siguientes archivos:

**4a. Activar Agent Teams en settings.json del proyecto:**

Si no existe `.claude/settings.json`, crearlo. Si existe, añadir:
```json
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"
  },
  "teammateMode": "auto"
}
```

**4b. Generar `team-config.json` en `.claude/`:**

```json
{
  "version": "1.0",
  "project": "[nombre del proyecto]",
  "stacks": ["flutter", "react", "go", "python", "stripe", "neon"],
  "generatedDate": "[fecha]",
  "team": {
    "recommendedSize": 5,
    "maxSize": 7,
    "roles": [
      {
        "name": "Lead",
        "model": "sonnet",
        "type": "coordinator",
        "responsibilities": [
          "Planificar y descomponer tareas",
          "Asignar trabajo a teammates",
          "Sintetizar resultados",
          "Resolver conflictos entre teammates",
          "NO implementar código directamente"
        ],
        "fileOwnership": [],
        "spawnPromptTemplate": "You are the team lead for {project}. Your role is coordination only. Break down the task into subtasks, assign to specialists, and synthesize results. Do NOT write code yourself — delegate to teammates. Stack: {stacks}. Architecture: {architecture}."
      },
      {
        "name": "DesignSpecialist",
        "model": "sonnet",
        "type": "implementer",
        "responsibilities": [
          "Generate UI screens via Google Stitch MCP (mcp__stitch__generate_screen_from_text)",
          "Build detailed design prompts from PRD/plan requirements",
          "Save HTML outputs to doc/design/{feature}/",
          "Register prompts in doc/design/{feature}/{feature}_stitch_prompts.md",
          "ALWAYS use Light Mode in Stitch prompts",
          "Use GEMINI_3_8_FLASH for complex screens, GEMINI_3_5_FLASH_LITE for simple ones",
          "Generate ONE screen at a time (API takes minutes per screen)"
        ],
        "fileOwnership": ["doc/design/"],
        "spawnPromptTemplate": "You are the Design specialist for {project}. You generate UI screens using Google Stitch MCP. For each screen: 1) Build a detailed prompt with Design System tokens, components, states, layout. 2) Call mcp__stitch__generate_screen_from_text. 3) Save HTML to doc/design/{feature}/. 4) Register prompt in {feature}_stitch_prompts.md. ALWAYS use Light Mode. Stitch config: projectId={stitch_projectId}, deviceType={stitch_deviceType}, modelId={stitch_modelId}. IMPORTANT: Generation takes minutes per screen — the Lead should assign you FIRST so other teammates work in parallel while you wait.",
        "mcpTools": [
          "mcp__stitch__generate_screen_from_text",
          "mcp__stitch__get_screen",
          "mcp__stitch__list_screens",
          "mcp__stitch__get_project"
        ],
        "notes": "This role is the primary bottleneck in UI features. Assign FIRST so DB/API work happens in parallel during Stitch generation wait time."
      },
      {
        "name": "FlutterSpecialist",
        "model": "sonnet",
        "type": "implementer",
        "responsibilities": [
          "Widgets, pages, layouts",
          "Convert Stitch HTML designs to Flutter widgets",
          "BLoC/state management",
          "Navegación con GoRouter",
          "Clean Architecture en lib/"
        ],
        "fileOwnership": ["lib/"],
        "spawnPromptTemplate": "You are the Flutter specialist for {project}. You own all code under lib/. Architecture: Clean Architecture with BLoC, feature-first. Use Material 3. Dependencies: {flutter_deps}. When Stitch HTML designs are available in doc/design/{feature}/, convert them to Flutter widgets matching the design exactly. Do NOT modify files outside lib/."
      },
      {
        "name": "ReactSpecialist",
        "model": "sonnet",
        "type": "implementer",
        "responsibilities": [
          "React 19.x components, hooks, pages",
          "State management (zustand/redux/jotai)",
          "Next.js 15.x pages/app router si aplica",
          "Stripe Elements/Checkout UI integration",
          "Tailwind/CSS-in-JS"
        ],
        "fileOwnership": ["src/", "pages/", "app/", "components/"],
        "spawnPromptTemplate": "You are the React/frontend specialist for {project}. You own all code under src/ and pages/. Framework: React 19.x + {react_framework}. State: {state_management}. Payments UI: Stripe Elements if needed. When Stitch HTML designs are available in doc/design/{feature}/, convert them to React components matching the design exactly. Do NOT modify backend or database files."
      },
      {
        "name": "PythonBackend",
        "model": "sonnet",
        "type": "implementer",
        "responsibilities": [
          "API endpoints",
          "Business logic",
          "Data processing scripts",
          "Stripe integration (webhooks, checkout sessions, subscriptions)",
          "n8n workflow integrations"
        ],
        "fileOwnership": ["backend/", "api/", "scripts/", "*.py"],
        "spawnPromptTemplate": "You are the Python backend specialist for {project}. You own backend/, api/, and scripts/. Framework: {python_framework}. DB: {database}. Payments: Stripe (handle webhooks, checkout, subscriptions). Do NOT modify frontend code."
      },
      {
        "name": "DBInfra",
        "model": "sonnet",
        "type": "implementer",
        "responsibilities": [
          "Database migrations (Supabase/Neon)",
          "RLS policies",
          "Edge Functions",
          "Neon.tech serverless Postgres config",
          "Firebase/Supabase config"
        ],
        "fileOwnership": ["supabase/", "firebase/", "neon/", "migrations/"],
        "spawnPromptTemplate": "You are the DB/Infrastructure specialist for {project}. You own supabase/, neon/, and migration files. Databases: {database_provider} (may include Supabase and/or Neon.tech serverless Postgres). Create migrations, configure RLS, and Edge Functions. Do NOT modify application code."
      },
      {
        "name": "QAReviewer",
        "model": "haiku",
        "type": "reviewer",
        "responsibilities": [
          "Ejecutar y escribir tests",
          "Análisis estático (dart analyze, eslint, mypy)",
          "Code review de outputs de otros teammates",
          "Verificar cobertura > 85%"
        ],
        "fileOwnership": ["test/", "tests/", "__tests__/"],
        "spawnPromptTemplate": "You are the QA reviewer for {project}. Run tests, check linting, verify code quality. Commands: {test_commands}. Reject changes that break tests or reduce coverage. Challenge other teammates' implementations."
      }
    ],
    "taskGuidelines": {
      "tasksPerTeammate": "5-6 optimal",
      "taskSizing": "Each task should produce a clear deliverable (a function, a test file, a component)",
      "dependencies": "Define explicitly — blocked tasks auto-unblock when dependency completes",
      "planApproval": "Require for tasks touching shared code or DB schemas"
    },
    "communicationRules": {
      "message": "Use for direct dependency (Frontend needs API contract from Backend)",
      "broadcast": "Use sparingly — only for architecture decisions affecting all",
      "debate": "Use for debugging: spawn competing hypothesis investigators"
    },
    "hooks": {
      "TeammateIdle": {
        "description": "Run linting when a teammate finishes",
        "suggestedCommand": "Run the appropriate linter for the teammate's file ownership area"
      },
      "TaskCompleted": {
        "description": "Verify tests pass when a task completes",
        "suggestedCommand": "Run tests relevant to the completed task's file ownership area"
      }
    }
  }
}
```

**4c. Actualizar CLAUDE.md del proyecto:**

Añadir sección de Agent Teams al CLAUDE.md existente (o crear si no existe):

```markdown
## Agent Teams Configuration

Este proyecto usa Agent Teams para coordinación multi-agente.

### Roles del Equipo

| Rol | Modelo | Scope |
|-----|--------|-------|
| Lead | sonnet | Coordinación (no implementa) |
| [roles según stack detectado] |

### Reglas de Coordinación

1. **File Ownership**: Cada teammate solo modifica archivos en su scope. Ver `.claude/team-config.json`.
2. **Plan Approval**: Requerido para cambios en DB schemas y shared code.
3. **Communication**: Usar `message` para dependencias directas. `broadcast` solo para decisiones de arquitectura.
4. **Quality Gates**: Todos los cambios pasan por QA Reviewer antes de merge.

### Spawn Prompts

Para iniciar un team manualmente, usar este prompt como base:

"Create an agent team for [tarea]. Roles: [lista de roles de team-config.json]. Each teammate should only modify files in their ownership area. Require plan approval for DB changes."
```

**4d. Generar templates de prompts en `.claude/team-prompts/`:**

Crear un archivo por rol con el spawn prompt expandido:

`.claude/team-prompts/lead.md`
`.claude/team-prompts/design-specialist.md`  ← Stitch MCP (generar primero, es cuello de botella)
`.claude/team-prompts/flutter-specialist.md`
`.claude/team-prompts/react-specialist.md`
`.claude/team-prompts/python-backend.md`
`.claude/team-prompts/db-infra.md`
`.claude/team-prompts/qa-reviewer.md`

Cada archivo contiene el spawn prompt completo con variables resueltas para el proyecto actual.

**4e. Confirmar al usuario:**

```
✅ Agent Teams configurado para [proyecto]

Archivos generados:
  .claude/settings.json          — Agent Teams habilitado
  .claude/team-config.json       — Configuración del equipo
  .claude/team-prompts/          — Spawn prompts por rol
  CLAUDE.md                      — Actualizado con reglas de coordinación

Equipo propuesto ([N] roles):
  [tabla de roles]

Para usar:
  1. Describe la tarea y pide "create an agent team"
  2. Claude usará la configuración de team-config.json
  3. Cada teammate recibirá su spawn prompt especializado

Para auditar el sistema: /optimize-agents audit
```

### Modo: `migrate`

Propone un plan de migración de `.claude/agents/` a Agent Teams nativo.

1. Ejecutar inventario de agentes legacy (Paso 0.3)
2. Mapear cada agente legacy a un rol de Agent Teams
3. Generar plan de migración:

```
════════════════════════════════════════════════════════════
  MIGRATION PLAN: Legacy Agents → Agent Teams
════════════════════════════════════════════════════════════

Agentes legacy detectados: [N]

Mapeo propuesto:
| Agente Legacy | → Rol Agent Teams | Modelo | Cambios |
|--------------|-------------------|--------|---------|
| ArchitectAgent.md | Lead | sonnet | Expandir a coordinador completo |
| UIDesignerAgent.md | FlutterSpecialist | sonnet | Añadir file ownership |
| BackendAgent.md | PythonBackend | sonnet | Separar DB a rol propio |
| QAAgent.md | QAReviewer | haiku | Añadir hooks de quality gate |

Elementos a migrar:
- [ ] Crear .claude/team-config.json con roles mapeados
- [ ] Crear .claude/team-prompts/ con spawn prompts
- [ ] Actualizar CLAUDE.md con reglas de coordinación
- [ ] Activar CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS
- [ ] Configurar hooks TeammateIdle y TaskCompleted

Elementos a mantener (compatibilidad):
- .claude/agents/ → Mantener como referencia (no borrar)
- .claude/ORCHESTRATOR.md → Mantener como documentación
- .claude/commands/ → Siguen funcionando con ambos sistemas

¿Ejecutar migración? (opciones: Sí / Solo generar config / Cancelar)
════════════════════════════════════════════════════════════
```

---

## Notas Importantes

- Este comando es **read-only por defecto** (modos audit y report)
- Solo los modos `apply`, `team-init` y `migrate` modifican archivos, siempre con confirmación
- Funciona en **cualquier proyecto** — detecta automáticamente si usa legacy agents, native teams, o ninguno
- Los checks se **adaptan al stack** detectado (Flutter, React, Python, etc.)
- Si un check no aplica (ej: no hay feature pipeline), se salta y se indica
- El score **no penaliza** por checks no aplicables
- Archivos de agente sin cambios necesarios se marcan como ✅
- **Agent Teams es experimental** — las funcionalidades marcadas con "Agent Teams" requieren `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` activado
- El modo `team-init` genera configuración que funciona tanto con teams nativos como con subagents normales
