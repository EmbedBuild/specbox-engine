# /optimize-agents · Análisis: Pasos 1 a 6

> Referencia de `/optimize-agents` (US-158 · UC-15803). En cada análisis. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 1: Documentation Sync Analysis (25 puntos)

### 1.1 Detectar Tecnologías Reales del Proyecto

**Flutter/Dart:**
- Buscar en `lib/` imports de material.dart, cupertino.dart
- Buscar en `pubspec.yaml` dependencias: flutter_bloc, riverpod, supabase_flutter, firebase_core, stripe_sdk/flutter_stripe
- Buscar refs a supabase/firebase/stripe en archivos .dart

**Node/TS (React incluido):**
- Buscar en `package.json` dependencias: react (19.x), next, vue, angular, svelte
- Buscar en `package.json` ORMs: prisma, typeorm, drizzle, mongoose
- Buscar en `package.json` frameworks: express, fastify, hono, koa
- Buscar en `package.json` servicios: stripe, @stripe/stripe-js, @neondatabase/serverless
- Buscar en `src/` imports de @tanstack/react-query, zustand, redux, jotai

**Python:**
- Buscar en requirements.txt/pyproject.toml: django, fastapi, flask
- Buscar en requirements.txt/pyproject.toml: sqlalchemy, tortoise, peewee
- Buscar en requirements.txt/pyproject.toml: stripe, neon-serverless, psycopg2 (con refs a neon)

Guardar como `$ACTUAL_TECH`.

### 1.2 Cross-Reference: Agentes vs Tecnología Real

Para cada agente (legacy) o rol definido (native teams):
1. Leer contenido completo del archivo/configuración
2. Buscar referencias a tecnologías
3. Comparar contra `$ACTUAL_TECH`
4. Clasificar mismatches:

| Severidad | Ejemplo |
|-----------|---------|
| **CRITICAL** | Agente referencia Firebase, proyecto usa Supabase |
| **HIGH** | Agente referencia Cupertino widgets, proyecto usa Material 3 |
| **MEDIUM** | Agente referencia REST API, proyecto usa GraphQL |
| **LOW** | Agente menciona nombre de paquete deprecado |

### 1.3 Cross-Reference: ORCHESTRATOR.md vs Agentes

Si `$HAS_ORCHESTRATOR`:
- Comparar lista de agentes en ORCHESTRATOR vs archivos reales en `.claude/agents/`
- Detectar agentes listados pero sin archivo
- Detectar archivos de agente no listados en ORCHESTRATOR
- Verificar modelos coinciden entre ORCHESTRATOR y archivos individuales
- Verificar que agentes deprecated tengan marca visible

### 1.4 Cross-Reference: Comandos vs Agentes

Para cada comando:
- Verificar que agentes referenciados existen
- Verificar que rutas de archivo referenciadas existen en el proyecto
- Verificar que tecnologías mencionadas coinciden con `$ACTUAL_TECH`

### 1.5 Cross-Reference: CONVENTIONS.md vs Agentes

Si `$HAS_MEMORY` y existe `CONVENTIONS.md`:
- Extraer reglas de arquitectura
- Verificar que agentes son consistentes con convenciones
- Detectar contradicciones (ej: convenciones dicen "no data/", agente incluye plantilla con "data/")

**Resultado: `$DOC_SYNC_FINDINGS[]` con severidad por hallazgo**

---

## Paso 2: Validation Strategy Analysis (15 puntos)

### 2.1 Analizar Feature Pipeline

Buscar comando de feature (patrones: `feature.md`, `*-feature.md`).

Si existe:
- Leer el archivo completo
- Extraer pasos del workflow (buscar "### Paso", "### Step", "### Phase")
- Identificar checkpoints (buscar "CHECKPOINT", "✅", "validate", "analyze", "verify")
- Contar: `$TOTAL_STEPS`, `$CHECKPOINT_COUNT`

### 2.2 Evaluar Cobertura de Checkpoints

```
Ratio = $CHECKPOINT_COUNT / max($TOTAL_STEPS - 1, 1)
```

| Ratio | Rating | Recomendación |
|-------|--------|---------------|
| 0% | **POOR** | Añadir checkpoints después de cada fase de agente |
| < 33% | **LOW** | Añadir checkpoints después de fases de generación de código |
| 33-66% | **MODERATE** | Considerar checkpoint después de fase UI |
| > 66% | **GOOD** | Buena cobertura |

### 2.3 Evaluar Calidad de Checkpoints

Para cada checkpoint encontrado:
- ¿Ejecuta análisis estático? (dart analyze, eslint, tsc, etc.)
- ¿Ejecuta tests?
- ¿Tiene instrucción "corregir antes de continuar"?
- ¿Bloquea avance?

### 2.4 Evaluar Hooks de Quality Gate (Agent Teams)

Si `$TEAMS_ENABLED`:
- ¿Existen hooks `TeammateIdle`? → Quality gate cuando un agente termina
- ¿Existen hooks `TaskCompleted`? → Quality gate cuando una tarea se completa
- ¿Los hooks ejecutan linting/testing?

| Hooks | Rating |
|-------|--------|
| Ambos configurados con linting + tests | **EXCELLENT** |
| Solo TaskCompleted | **GOOD** |
| Solo TeammateIdle | **MODERATE** |
| Ninguno | **POOR** — Proponer hooks |

**Resultado: `$VALIDATION_FINDINGS[]`**

---

## Paso 3: Model Optimization Analysis (10 puntos)

### 3.1 Clasificar Tareas de Agentes

Para cada agente/rol, clasificar su tarea principal:

| Tipo de Tarea | Modelo Óptimo | Criterios |
|---------------|---------------|-----------|
| Validación read-only | `haiku` | Grep, analyze, verificar patrones |
| Decisiones de arquitectura | `haiku` | Validación de estructura, sin generar código |
| Generación de código (simple) | `sonnet` | Repositories, modelos, boilerplate |
| Generación de código (complejo) | `sonnet` | UI, lógica compleja, multi-archivo |
| Diseño/planificación estratégica | `opus` | Decisiones arquitectónicas de alto nivel, PRDs |
| **Lead Agent (coordinación)** | `sonnet` | Delegación, síntesis, no genera código |
| **Reviewer (debate/challenge)** | `sonnet` | Revisión de código, hipótesis competitivas |

### 3.2 Comparar con Estado Actual

Para cada agente:
- Modelo actual (extraído en paso 0.3) o "ninguno"
- Modelo recomendado (según clasificación)
- ¿Mismatch o falta modelo?

### 3.3 Estimar Impacto en Coste

```
Coste relativo por llamada:
  haiku  ≈ 1x
  sonnet ≈ 5x
  opus   ≈ 25x

Para Agent Teams: multiplicar por N teammates activos simultáneamente.
Ej: 4 teammates sonnet = 20x coste base

Ahorro potencial = suma(agentes donde actual > óptimo)
```

**Resultado: `$MODEL_FINDINGS[]`**

---

## Paso 4: Team Coordination Analysis (20 puntos) — NUEVO

> Este paso reemplaza y amplía el anterior "Parallelization Analysis".
> Evalúa tanto la paralelización como la coordinación entre agentes.

### 4.1 Construir Grafo de Dependencias

Del feature pipeline (si existe):
- Extraer cada paso
- Determinar dependencias (qué pasos dependen de outputs de cuáles)
- Identificar pasos independientes que podrían ser paralelos

### 4.2 File Ownership Matrix

**CRÍTICO para Agent Teams** — Dos agentes editando el mismo archivo = conflictos.

Para cada agente/rol:
1. Extraer los archivos/directorios que modifica (de su definición o por convención del stack)
2. Construir matriz de ownership:

```
                        | Frontend  | Backend   | Tests    | DB       |
  src/components/       |    ★      |           |          |          |
  src/api/              |           |    ★      |          |          |
  src/hooks/            |    ★      |    ◆      |          |          |  ← CONFLICTO
  __tests__/            |           |           |    ★     |          |
  supabase/migrations/  |           |           |          |    ★     |

★ = Owner principal    ◆ = Puede modificar (conflicto potencial)
```

Clasificar conflictos:

| Tipo | Severidad | Ejemplo |
|------|-----------|---------|
| **Overlap total** | CRITICAL | Dos agentes "ownan" mismo directorio |
| **Overlap parcial** | HIGH | Ambos pueden editar `src/hooks/` |
| **Overlap de tipos** | MEDIUM | Frontend y Backend editan archivos `.ts` en mismo dir |
| **Sin overlap** | OK | Ownership limpio por directorio |

### 4.3 Evaluar Estrategia de Paralelización

**Si usa Agent Teams nativo:**
- ¿Los teammates tienen scope claro y no superpuesto?
- ¿El número de teammates es adecuado? (3-5 recomendado)
- ¿Ratio tareas/teammate? (5-6 es óptimo)
- ¿Se usa plan approval para tareas riesgosas?

**Si usa Legacy agents:**
- Identificar oportunidades de paralelización:

| Paso A | Paso B | ¿Paralelo? |
|--------|--------|------------|
| Generación UI | Traducciones/i18n | SÍ |
| Generación UI | Configuración de rutas/navegación | SÍ |
| Tests unitarios | Tests de widget/componente | SÍ |
| Linting | Type checking | SÍ |
| Frontend components | Backend API endpoints | SÍ |
| **Stitch design generation** | **DB migrations** | **SÍ** (Stitch tarda minutos, aprovechar la espera) |
| **Stitch design generation** | **Backend API endpoints** | **SÍ** (diseño y API en paralelo) |
| **Stitch HTML → code** | Backend code | SÍ (si el HTML ya está listo) |
| Repository | BLoC/Store (depende del repo) | NO |
| Entity/Model | Repository (depende de entity) | NO |
| DB migrations | Backend code (depende de migrations) | NO |
| **Stitch HTML → code** | DB migrations (depende de schema) | NO (necesita schema definido para datos reales) |

### 4.4 Evaluar Comunicación Inter-agente

| Patrón | Cuándo usar | ¿El proyecto lo necesita? |
|--------|------------|--------------------------|
| **Subagents** (report-only) | Tareas focalizadas sin discusión | Para linting, análisis estático |
| **Agent Teams message** (punto a punto) | Un agente necesita output de otro | Para Frontend que depende de API |
| **Agent Teams broadcast** | Todos deben saber algo | Para decisiones de arquitectura |
| **Debate/Challenge** | Debugging, hipótesis competitivas | Para bugs complejos |
| **Async handoff (Stitch)** | Tarea larga bloqueante (diseño UI) | Para Stitch: lanzar generación y continuar con otra tarea mientras espera |

Evaluar si el proyecto está usando el patrón correcto para cada tipo de interacción.

### 4.6 Evaluar Flujo Stitch (Design-to-Code)

Si `$HAS_STITCH_MCP` o `$HAS_STITCH_DESIGNS`:

**Detectar el flujo actual:**
- ¿Se usa Stitch via MCP (`mcp__stitch__generate_screen_from_text`)?
- ¿Los HTMLs se guardan en `doc/design/{feature}/`?
- ¿Se registran prompts en `doc/design/{feature}/{feature}_stitch_prompts.md`?
- ¿Existe `/design-to-code` como comando o se hace manualmente?

**Evaluar eficiencia del flujo Stitch:**

| Patrón | Estado | Rating |
|--------|--------|--------|
| Stitch genera mientras otro agente trabaja en DB/API | Paralelo | **EXCELLENT** |
| Stitch genera y todos esperan | Secuencial bloqueante | **POOR** |
| HTMLs generados pero no convertidos a código | Pendiente | **NEEDS_ACTION** |
| No usa Stitch en features con UI | Oportunidad perdida | **SUGGEST** |

**Oportunidades de Agent Teams con Stitch:**

El flujo ideal con Agent Teams es:

```
Lead asigna tareas:
  T1: [DBInfra]           → Crear migrations/schemas      (paralelo)
  T2: [DesignSpecialist]  → Generar pantallas en Stitch    (paralelo, tarda minutos)
  T3: [PythonBackend]     → Crear API endpoints            (paralelo)
      ⏳ Stitch generando...
  T4: [FlutterSpecialist] → Convertir HTML → Flutter code  (depende de T2)
  T5: [ReactSpecialist]   → Convertir HTML → React code    (depende de T2)
  T6: [QA]                → Tests                          (depende de T3, T4, T5)
```

Stitch es **el cuello de botella ideal para paralelizar**: mientras genera (minutos), otros teammates trabajan en DB, API, tests, etc.

**Checklist Stitch:**
- [ ] ¿Config de Stitch en `.claude/settings.local.json`?
- [ ] ¿`doc/design/` existe con HTMLs?
- [ ] ¿Prompts registrados para trazabilidad?
- [ ] ¿Flujo de Stitch se ejecuta en paralelo con otras tareas?
- [ ] ¿Existe teammate o subagent dedicado a design?

### 4.5 Evaluar Failure Documentation

- ¿Existe `doc/failures/` o documentación de intentos fallidos?
- ¿Los agentes tienen instrucciones de documentar errores?
- ¿Hay README de progreso mantenidos por agentes?

| Estado | Rating |
|--------|--------|
| doc/failures/ + instrucciones en agentes | **GOOD** |
| Solo instrucciones en agentes | **MODERATE** |
| Nada | **POOR** — Proponer failure docs |

**Resultado: `$COORDINATION_FINDINGS[]`**

---

## Paso 5: Deprecation Hygiene Analysis (15 puntos)

### 5.1 Buscar Deprecaciones Explícitas

En `.claude/agents/*.md`: buscar "DEPRECATED", "deprecated", "obsolete", "obsoleto".

Para cada agente deprecated:
- ¿Sigue listado en ORCHESTRATOR.md sin marca?
- ¿Sigue referenciado en comandos?
- ¿Tiene un reemplazo claro indicado?

### 5.2 Buscar Staleness Implícito

Para cada agente:
- ¿Referencia archivos/directorios que ya no existen?
- ¿Referencia patrones no usados en el codebase?
- ¿Cuándo se actualizó por última vez? (git log)

### 5.3 Verificar Consistencia de `_AGENT_COMMON.md`

Si existe `_AGENT_COMMON.md`:
- ¿Todos los agentes lo referencian?
- ¿Hay reglas en common que conflicten con agentes individuales?
- ¿El archivo common coincide con estado actual del proyecto?

### 5.4 Auditar Teams Nativos (si aplica)

Si `$HAS_NATIVE_TEAMS`:
- **Teams huérfanos**: config.json sin actividad reciente y sin cleanup
- **Tareas stuck**: in_progress > 24h sin agente activo
- **Tareas con dependencias rotas**: dependen de tarea que no existe
- **Sesiones tmux huérfanas**: `tmux ls` para detectar sesiones zombie

### 5.5 Detectar Gaps (Agentes Faltantes)

Basado en la estructura del proyecto:

| El Proyecto Tiene | Agente Esperado | ¿Existe? |
|-------------------|----------------|----------|
| Base de datos (Supabase/Neon/Prisma/etc) | DB Specialist | ? |
| Componentes UI (Flutter widgets / React components) | UI/Design Agent | ? |
| Directorio de tests | QA/Test Agent | ? |
| Capa API (REST/GraphQL) | API/Integration Agent | ? |
| Pagos (Stripe) | Payments/Billing Agent | ? |
| Stitch MCP + `doc/design/` HTMLs | Design Specialist (Stitch) | ? |
| Config CI/CD | DevOps Agent | ? |
| Multiple stacks (Flutter + Python + React) | Cross-stack Coordinator | ? |
| n8n workflows | Automation Agent | ? |

Solo reportar como sugerencia, NO como error.

**Resultado: `$STALE_FINDINGS[]`**

---

## Paso 6: Agent Teams Readiness Assessment (15 puntos) — NUEVO

> Evalúa cuán preparado está el proyecto para usar Agent Teams nativo.

### 6.1 Prerequisitos Técnicos

| Requisito | Estado | Acción |
|-----------|--------|--------|
| `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` en settings.json | ✅/❌ | Activar |
| tmux instalado (para split panes) | ✅/❌ | `brew install tmux` |
| Proyecto git inicializado | ✅/❌ | Requerido para worktrees |
| CLAUDE.md con instrucciones de proyecto | ✅/❌ | Crear con contexto del stack |

### 6.2 Evaluar Complejidad para Agent Teams

```
Puntuación de complejidad:
  Líneas de código > 20k          +3
  Multi-stack (Flutter + Python)   +3
  Componentes UI > 20              +2
  Capa de DB compleja              +2
  CI/CD pipeline                   +1
  Tests > 50 archivos              +1
  n8n/automations                  +1
  Stitch design-to-code flow       +2 (agrega bottleneck paralelizable + rol extra)
                                   ────
  TOTAL:                           /15

  0-3:  Simple   → Subagents suficientes, Agent Teams innecesario
  4-7:  Moderado → Agent Teams opcional, beneficioso para features grandes
  8-11: Complejo → Agent Teams recomendado para productividad
  12+:  Masivo   → Agent Teams esencial, considerar equipos especializados
```

### 6.3 Proponer Estructura de Team

Basado en `$STACKS[]` y complejidad, proponer roles:

**Para Flutter + Python + React + Supabase/Neon + Stripe + Stitch (stack tipo IAutomat):**

| Rol | Modelo | Responsabilidad | File Ownership |
|-----|--------|----------------|----------------|
| **Lead** (coordinador) | sonnet | Planifica, delega, sintetiza. NO implementa. | Ninguno |
| **Design Specialist** | sonnet | Genera pantallas en Stitch (MCP), guarda HTMLs, registra prompts. Tarea larga → lanzar primero y en paralelo. | `doc/design/` |
| **Flutter Specialist** | sonnet | Widgets, BLoC, navegación, UI. Convierte HTML de Stitch a Flutter. | `lib/` |
| **React Specialist** | sonnet | Components, hooks, state management. Convierte HTML de Stitch a React. | `src/`, `pages/` |
| **Python Backend** | sonnet | APIs, lógica de negocio, scripts, Stripe webhooks | `backend/`, `scripts/`, `*.py` |
| **DB/Infra** | sonnet | Migrations, RLS, Edge Functions (Supabase/Neon) | `supabase/`, `firebase/`, `neon/`, `migrations/` |
| **QA Reviewer** | haiku | Tests, linting, análisis estático | `tests/`, `__tests__/` |

> **Nota sobre Design Specialist**: Este rol lanza generación en Stitch como primera tarea (tarda minutos). Mientras Stitch genera, DBInfra y PythonBackend trabajan en paralelo. Cuando el HTML está listo, FlutterSpecialist/ReactSpecialist lo convierten a código.

**Para Flutter solo:**

| Rol | Modelo | Responsabilidad | File Ownership |
|-----|--------|----------------|----------------|
| **Lead** | sonnet | Coordinación | Ninguno |
| **Feature Builder** | sonnet | Modelos, repos, BLoCs | `lib/data/`, `lib/domain/` |
| **UI Builder** | sonnet | Widgets, pages, layouts | `lib/presentation/` |
| **QA** | haiku | Tests + dart analyze | `test/` |

**Para React + Python:**

| Rol | Modelo | Responsabilidad | File Ownership |
|-----|--------|----------------|----------------|
| **Lead** | sonnet | Coordinación | Ninguno |
| **Frontend** | sonnet | React components, hooks, pages | `src/` |
| **Backend** | sonnet | FastAPI/Django endpoints, models | `backend/`, `api/` |
| **QA** | haiku | Tests + linting | `tests/`, `__tests__/` |

### 6.4 Evaluar si Migrar de Legacy a Native

| Factor | Peso | Beneficio de migrar |
|--------|------|-------------------|
| Agentes necesitan comunicarse entre sí | Alto | Teams tiene messaging directo |
| Pipeline tiene oportunidades de paralelización | Alto | Teams ejecuta en paralelo real |
| Proyecto > 50k LOC | Medio | Context isolation mejora rendimiento |
| Equipos > 3 agentes | Medio | Task board nativo mejor que manual |
| Debugging complejo frecuente | Medio | Debate/challenge entre teammates |
| Solo 1-2 agentes simples | Bajo | Subagents suficientes |

**Resultado: `$READINESS_FINDINGS[]`**

---
