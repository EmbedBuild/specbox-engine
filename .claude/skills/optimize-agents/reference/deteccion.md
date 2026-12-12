# /optimize-agents · Detección: Paso 0

> Referencia de `/optimize-agents` (US-158 · UC-15803). Al empezar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0: Detectar Proyecto y Sistema de Agentes

### 0.1 Detectar Stack Tecnológico

Buscar en la raíz del proyecto:

| Archivo | Stack | Substacks a detectar |
|---------|-------|---------------------|
| `pubspec.yaml` | Flutter/Dart | BLoC/Riverpod, Material/Cupertino, Supabase/Firebase, Stripe |
| `package.json` | Node | React/Vue/Next/Svelte, Express/Fastify/Hono, Prisma/Drizzle, Stripe, Neon |
| `requirements.txt` o `pyproject.toml` | Python | Django/FastAPI/Flask, SQLAlchemy/Tortoise, Stripe, Neon |
| `Cargo.toml` | Rust | Axum/Actix/Rocket, Diesel/SQLx |
| `go.mod` | Go | Gin/Echo/Fiber, GORM/SQLx |
| `Gemfile` | Ruby | Rails/Sinatra, ActiveRecord |
| `*.csproj` o `*.sln` | .NET/C# | ASP.NET, EF Core |
| `.clasp.json` o `appsscript.json` | Google Apps Script | Bound/Standalone/WebApp/Add-on, clasp, TypeScript |

**Detección multi-stack**: Si el proyecto tiene múltiples archivos de configuración (ej: `pubspec.yaml` + `package.json` + `requirements.txt`), guardar TODOS como `$STACKS[]`. Esto es común en monorepos y proyectos como los de IAutomat.

**Detección de infra**:
| Archivo/Directorio | Infra |
|-------------------|-------|
| `supabase/` o refs a `supabase` | Supabase |
| `firebase.json` o `google-services.json` | Firebase |
| refs a `neon` o `@neondatabase/serverless` en package.json/requirements.txt | Neon.tech (Serverless Postgres) |
| refs a `stripe` en package.json/requirements.txt/pubspec.yaml | Stripe (Pagos) |
| `.github/workflows/` | GitHub Actions CI/CD |
| `docker-compose.yml` | Docker |
| `n8n/` o refs a `n8n` | n8n workflows |
| `vercel.json` o `netlify.toml` | Edge deploy |
| `.claude/settings.local.json` con `stitch.projectId` o MCP `mcp__stitch__*` disponible | Google Stitch (Design-to-Code) |
| `doc/design/` con archivos `.html` | Stitch HTML designs existentes |

Guardar como `$STACK` (principal) y `$INFRA[]`.

### 0.2 Detectar Sistema de Agentes (Dual: Legacy + Native Teams)

**Sistema Legacy (`.claude/agents/`):**
```
.claude/agents/           → $HAS_LEGACY_AGENTS
.claude/ORCHESTRATOR.md   → $HAS_ORCHESTRATOR
.claude/commands/         → $HAS_COMMANDS
.claude/memory/           → $HAS_MEMORY
CLAUDE.md                 → $HAS_PROJECT_CLAUDE
.claude/design/           → $HAS_DESIGN_SYSTEM
doc/design/               → $HAS_STITCH_DESIGNS
doc/plans/                → $HAS_PLANS
stitch config in settings → $HAS_STITCH_MCP
```

**Sistema Nativo (Agent Teams):**
```
~/.claude/teams/          → $HAS_NATIVE_TEAMS (buscar equipos del proyecto actual)
~/.claude/tasks/          → $HAS_NATIVE_TASKS
settings.json con CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS → $TEAMS_ENABLED
```

**Clasificar el estado:**

| Legacy Agents | Native Teams | Estado |
|:---:|:---:|---|
| No | No | `NO_AGENTS` — Proponer setup desde cero |
| Sí | No | `LEGACY_ONLY` — Funcionar + proponer migración |
| No | Sí | `NATIVE_ONLY` — Auditar sistema nativo |
| Sí | Sí | `HYBRID` — Auditar ambos + detectar conflictos |

**Si `NO_AGENTS`:**

Mostrar:
```
No se detectó sistema de agentes en este proyecto.

Stack detectado: [$STACK] (+ [$INFRA])

════════════════════════════════════════════════════════════
  OPCIÓN A: Agent Teams Nativo (RECOMENDADO)
════════════════════════════════════════════════════════════

Ejecutar: /optimize-agents team-init

Esto generará:
  1. Activación de CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS en settings.json
  2. Configuración de roles especializados para tu stack
  3. CLAUDE.md con instrucciones de coordinación por rol
  4. team-config.json con estructura del equipo

════════════════════════════════════════════════════════════
  OPCIÓN B: Sistema Legacy (.claude/agents/)
════════════════════════════════════════════════════════════

Crear manualmente:
  .claude/agents/         — Archivos de definición de agentes
  .claude/ORCHESTRATOR.md — Routing y workflow de agentes

Setup mínimo recomendado para [$STACK]:
  1. ArchitectAgent (haiku) — Validar estructura antes de cambios
  2. [Stack]BuilderAgent (sonnet) — Generación de código core
  3. QAValidatorAgent (haiku) — Validación post-cambio
```
**EXIT aquí si no hay agentes Y el usuario no elige opción.**

### 0.3 Inventariar Agentes (Legacy)

Listar todos los archivos en `.claude/agents/*.md`.

Para cada agente, extraer:
- **Nombre** (del `# Título` o nombre de archivo)
- **Rol** (de la línea `**Rol:**`)
- **Modelo recomendado** (de `**Modelo recomendado:**` o "ninguno")
- **Responsabilidades** (lista numerada)
- **Tecnologías referenciadas** (buscar: Firebase, Supabase, Neon, Stripe, Material, Cupertino, React, Next, Django, FastAPI, etc.)
- **¿Referencia `_AGENT_COMMON.md`?** (sí/no)
- **File ownership** (buscar rutas de archivos que el agente modifica)

### 0.4 Inventariar Equipos Nativos (Agent Teams)

Si `$HAS_NATIVE_TEAMS`:
- Leer `~/.claude/teams/*/config.json`
- Para cada team, extraer:
  - **Nombre del team**
  - **Miembros** (nombre, agent_id, agent_type)
  - **Estado** (activo/inactivo — verificar si hay procesos Claude corriendo)
- Leer `~/.claude/tasks/*/`
  - **Tareas pendientes** vs completadas vs en progreso
  - **Tareas huérfanas** (en in_progress sin agente activo)
  - **Dependencias rotas** (dependen de tarea inexistente)

### 0.5 Inventariar Comandos

Listar todos los archivos en `.claude/commands/*.md`.

Para cada comando, extraer:
- **Nombre** (del filename)
- **Agentes referenciados** (@NombreAgente)
- **Número de pasos** del workflow
- **¿Tiene checkpoints?** (buscar "CHECKPOINT", "verificar", "validate", "analyze")
- **¿Usa subagents?** (buscar "Task tool", "subagent", "agent team")

### 0.6 Detectar SpecBox Engine y Comparar Versiones

**Localizar el engine**: Buscar `specbox-engine` en estas ubicaciones (en orden):
1. `~/specbox-engine/`
2. `~/Desktop/Proyectos/jpsdeveloper/specbox-engine/`
3. Seguir symlinks de `~/.claude/commands/*.md` para encontrar la ruta del engine

Si se encuentra el engine, leer `ENGINE_VERSION.yaml` y guardar `$ENGINE_VERSION`.

**Comparar archivos del proyecto con el engine**:

| Archivo del proyecto | Fuente en el engine | Tipo |
|---------------------|---------------------|------|
| `.claude/commands/*.md` | `commands/*.md` | Symlink (auto-actualizado) o copia |
| `.claude/agents/*.md` | `agents/*.md` | Copia (puede estar desactualizado) |
| `.claude/team-config.json` | `templates/team-config.json.template` | Copia (puede estar desactualizado) |
| `.claude/team-prompts/*.md` | `agent-teams/prompts/*.md` | Copia (puede estar desactualizado) |
| `CLAUDE.md` | `templates/CLAUDE.md.template` | Personalizado (comparar estructura) |

**Para cada archivo copiado (no symlink)**:
1. Verificar si existe en el proyecto
2. Si existe, comparar fecha de modificación y contenido con la fuente del engine
3. Clasificar: `SYNCED` (idéntico o personalizado correctamente) / `OUTDATED` (engine tiene versión más nueva) / `CUSTOM` (modificado por el usuario, no se puede comparar directamente)

**Para commands (symlinks)**:
1. Verificar que cada `.md` en `~/.claude/commands/` es un symlink al engine (no una copia suelta)
2. Si es copia suelta → marcar como `NOT_LINKED` (recomendación: ejecutar `./install.sh`)

Guardar resultados en `$ENGINE_SYNC[]`.

---
