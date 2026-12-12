# /plan · Preparación: Pasos 0.0, 0 y 1

> Referencia de `/plan` (US-158 · UC-15803). Al empezar: documentos canónicos, origen, formato del PRD y proyecto. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0.0 — Leer documentos canónicos (v5.29.0 + v6.0.1 content-passing)

**ANTES de cualquier otro paso**:

1. Usa `Read` localmente sobre `doc/app/app_prd.md` y `doc/app/app_spec.md` (si existen).
2. Llama a la tool MCP con el contenido:

```
get_inheritable_values_tool(
  app_prd_content=<contenido o null>,
  app_spec_content=<contenido o null>,
)
```

> **Cambio v6.0.1**: las tools del módulo `app_docs` ya no aceptan `project_path`. El cliente lee los archivos locales y pasa el contenido como string. Lo mismo aplica a `read_app_docs_tool`.

Devuelve un dict que indica qué decisiones de proyecto ya están definidas y son heredables, evitando repreguntar:

| Flag | Si es `True`, NO preguntes |
|------|------------------------------|
| `stack_known` | Stack técnico para análisis de UI Components — usa `stack_text` |
| `veg_mode_known` | Modo VEG (Paso 2.5b) — heredado de `app_spec.md` sección 3 |
| `veg_archetype` | Arquetipo VEG ya elegido a nivel de proyecto |
| `backend_type` | Backend tracking (freeform/trello/plane) — usa para decidir cómo guardar el plan |
| `autopilot_level` | Nivel de autopilot — afecta a qué confirmaciones del Paso 2.5b se auto-aceptan |
| `image_budget_eur_per_feature` | Presupuesto de imágenes — leído por el Paso 3.5.0 advertencia de costes |

**Regla de oro**: si el valor del proyecto contradice algo que el usuario está pidiendo en esta feature, advierte explícitamente y pide confirmación antes de proceder. Si no hay contradicción, hereda silenciosamente.

Si `read_app_docs_tool` retorna `has_app_spec=False`, continúa en modo legacy (preguntar todo) y al final del Paso 0 sugiere:

```
⚠️  Sin doc/app/app_spec.md, /plan opera en modo legacy. Considera /app-init
   para evitar repreguntas en futuras features.
```

### 0.0.1 — Política de Autopilot aplicable a /plan

Antes de cada pregunta o gate de confirmación, llama a `evaluateDecision(decision_key, context)` desde `.claude/hooks/lib/autopilot.mjs`. Si retorna `auto`, aplica el default + log; si retorna `ask`, pregunta.

| Pregunta del skill | decision_key | Default si auto |
|--------------------|--------------|------------------|
| Modo VEG (Paso 2.5b.1) | `veg_mode_selection` | hereda de `app_spec.md` cuando `veg_mode_known=true` |
| VEG preview confirmation (Paso 2.5b.3) | `veg_preview` | `equilibrado`: auto si score≥0.8; `agresivo`: ≥0.7; otros tiers preguntan |
| Stitch config decision (Paso 4.6.6 si projectId falta) | `stitch_config_decision` | siempre `ask` (no se auto-confirma) |
| Stitch API key faltante | `stitch_api_key_missing` | siempre `ask` |
| Origen del plan ambigüo (Paso 0.1) | `origin_detection` | `equilibrado`+ con coincidencia única → auto |
| Aesthetic direction (heredable) | `feature_aesthetic_direction` | hereda de `app_spec.md` cuando `hasAppSpec=true` |
| Aceptar o rechazar cada caso límite (Paso 4.8) | `edge_case_review` | siempre `ask`: decide la persona, en todos los niveles |

**Reglas inviolables**:
- Si el VEG preview score < 0.7 nunca auto-confirmar.
- Generar diseños Stitch costosos no entra aquí: ese gate es la advertencia de costes (Paso 3.5.0) que es `image_cost_under_budget` / `image_cost_over_budget` (este último siempre `ask`).

Tras cada auto-decisión, mostrar:

```
ℹ️  modo VEG heredado de doc/app/app_spec.md: per_icp (autopilot: equilibrado)
```

---

## Paso 0: Detectar Origen y Extraer Requisitos

```
Que recibi?
├── US-XX (ej: "US-01") → Obtener datos de Trello
├── board:BOARD_ID → Listar US del board, elegir una
├── PROYECTO-N (ej: "MCPROFIT-42") → Obtener PRD de Plane
├── Texto entre comillas → Tratar como mini-PRD
└── feature:nombre → Analizar codigo existente en lib/
```

### Si es US-XX (Trello spec-driven):
1. Obtener board_id de `.claude/settings.local.json` → `trello.boardId`
2. Llamar `get_us(board_id, us_id)` via MCP dev-engine-trello
3. Llamar `list_uc(board_id, us_id)` para obtener todos los UCs hijos
4. Para cada UC: `get_uc(board_id, uc_id)` para detalle completo (ACs, pantallas, actor)
5. Buscar PRD adjunto: `get_evidence(board_id, us_id, "us", "prd")`
6. Si hay PRD adjunto → parsear secciones (Interacciones UI, NFRs, Riesgos)
7. Si no hay PRD → usar datos directos de Trello (nombre, descripcion, UCs, ACs)

**Datos disponibles desde Trello:**
- US: nombre, descripcion, horas, pantallas, estado
- UCs: nombre, actor, horas, pantallas, ACs con estado
- Evidencia: PDFs adjuntos (PRD, plans anteriores)

### Si es identificador de Plane (PROYECTO-N):
1. Usar `plane:retrieve_work_item_by_identifier` con:
   - `project_identifier`: "MCPROFIT" (extraer del identificador)
   - `issue_identifier`: 42 (numero extraido)
2. Extraer descripcion del work item (contiene el PRD)
3. Parsear secciones: User Stories, Use Cases, Interacciones UI, Criterios

### Si es texto directo:
1. Generar PRD minimo internamente:
   - Inferir funcionalidades del texto
   - Preguntar datos faltantes para seccion UI si es ambiguo
2. Continuar con el flujo

### Si es feature existente:
1. Buscar en `lib/presentation/features/{nombre}/`
2. Analizar codigo para extraer: modelos, estados, widgets
3. Identificar gaps o mejoras posibles

### 0.5 Formato del PRD (UC-12304)

El PRD dice **qué**; el plan, **cómo**. Si hay PRD en el repositorio, antes de generar el plan:

1. Llama a `check_prd_format(prd_content=<texto del PRD>)` (pura: no lee el disco ni guarda nada).
2. Enseña cada aviso al usuario antes de seguir:
   - `paths_outside_restrictions`: rutas de fichero fuera de «Restricciones de implementación»;
     el plan las recoge en «Archivos a Crear/Modificar» y el PRD debería quitarlas.
   - `missing_pending_section`: marcas `[POR DECIDIR: …]` sin su sección «Pendiente de decidir».
   - `missing_alternatives`: el PRD no tiene «Alternativas descartadas» (UC-12303). El plan sigue,
     pero pide al usuario las opciones que se descartaron antes de decidir las suyas en
     «Alternativas y Tradeoffs».
3. Un PRD sin la marca `<!-- @specbox:prd format="2" -->` es de formato 1: se lee igual que
   siempre y no recibe avisos.
4. El stack y los ficheros salen de aquí (Paso 1 y sección «Archivos a Crear/Modificar»), no del
   PRD: las plantillas del formato 2 ya no traen «Stack técnico» ni «Archivos principales».

---

## Paso 1: Explorar Proyecto

### Detectar estructura
```bash
# Buscar configuración Claude
ls -la .claude/ 2>/dev/null

# Detectar stack
cat pubspec.yaml 2>/dev/null | grep -E "flutter:|dependencies:"  # Flutter
cat package.json 2>/dev/null | grep -E "react|next"              # React/Node
cat pyproject.toml 2>/dev/null | grep -E "fastapi|django"        # Python
ls .clasp.json appsscript.json 2>/dev/null                       # Google Apps Script

# Encontrar biblioteca de widgets/componentes
find lib -type d -name "widgets" 2>/dev/null                      # Flutter
find src -type d -name "components" 2>/dev/null                   # React
find src -type d \( -name "html" -o -name "ui" \) 2>/dev/null    # Apps Script
```

### Mapeo de estructura detectada

| Detectado | Acción |
|-----------|--------|
| `.claude/orchestrator.md` | Usar agentes del proyecto |
| `.claude/agents/` | Mapear tareas a agentes específicos |
| `lib/core/widgets/` | Usar como biblioteca de componentes (Flutter) |
| `lib/presentation/shared/widgets/` | Alternativa de biblioteca (Flutter) |
| `src/components/` | Biblioteca de componentes (React) |
| `.clasp.json` + `src/html/` | Proyecto Apps Script con clasp |
| Ninguna biblioteca | Proponer crear según stack detectado |

---
