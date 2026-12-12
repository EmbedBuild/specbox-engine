# /prd · Preparación: Pasos 0.0 y 0 y los dos modos

> Referencia de `/prd` (US-158 · UC-15803). Al empezar: documentos canónicos, modo, origen y preguntas. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0.0 — Leer documentos canónicos (v5.29.0 + v6.0.1 content-passing)

**ANTES de cualquier otro paso**:

1. Usa `Read` localmente sobre `doc/app/app_prd.md` y `doc/app/app_spec.md`. Si alguno no existe, trata el contenido como `null`.

2. Llama a la tool MCP con el contenido (no con paths):

```
get_inheritable_values_tool(
  app_prd_content=<contenido o null>,
  app_spec_content=<contenido o null>,
)
```

> **Cambio v6.0.1**: las tools `read_app_docs_tool` y `get_inheritable_values_tool` ya no aceptan `project_path`. El cliente lee los archivos locales y pasa el contenido. Esto evita el bug arquitectural por el cual el MCP remoto resolvía `Path(project_path).resolve()` contra el filesystem del servidor en vez del cliente.

El resultado es un dict con flags y valores que indican qué decisiones de proyecto ya están definidas en `doc/app/app_prd.md` y `doc/app/app_spec.md`. Úsalo para **no repreguntar** lo que ya está respondido:

| Flag | Si es `True`, NO preguntes |
|------|------------------------------|
| `audience_defined` | Audiencia / targets / ICPs (Paso 2.X de captura) — usa `audience_text` |
| `scope_defined` | Perímetro v1/v2/nunca (Paso 2.Y) — heredado de app_prd.md sección 3 |
| `veg_mode_known` | Modo VEG (uniforme/per_profile/per_icp) |
| `stack_known` | Stack técnico — usa `stack_text` |
| `backend_type` | Backend de tracking (freeform/trello/plane) |
| `autopilot_level` | Nivel de autopilot |

Solo captura **deltas específicos de la feature** que está pidiendo el usuario. La audiencia general del proyecto, el JTBD genérico, el tono — todo eso vive en `app_prd.md` y se hereda.

**Si `read_app_docs_tool` retorna `has_app_prd=False`**, el proyecto aún no tiene documentos canónicos. Recomienda al usuario:

```
⚠️  No encuentro doc/app/. Considera ejecutar /app-init antes de /prd para
   evitar repreguntas cross-feature. Procediendo en modo legacy...
```

Y continúa con el flujo v5.28 (preguntar todo) sin bloquear.

### 0.0.1 — Política de Autopilot aplicable a /prd

Cada vez que estés a punto de hacer una pregunta al usuario, identifica el `decision_key` correspondiente y delega la decisión al helper `evaluateDecision` (`.claude/hooks/lib/autopilot.mjs`). Si retorna `action: "auto"`, **aplica el default sin preguntar** y registra la decisión en `.quality/autopilot_decisions.jsonl`. Si retorna `action: "ask"`, pregunta como en v5.28.

| Pregunta del skill | decision_key | Default si auto |
|--------------------|--------------|------------------|
| "¿Qué problema resuelve?" (Paso 2 #1) | `feature_problem_definition` | siempre `ask` (no auto) |
| "¿Quién es el usuario objetivo?" (Paso 2 #2) | `feature_ui_interaction_profile` | hereda `audience_text` de `app_prd.md` cuando `hasAppPrd=true` |
| "¿A quién va dirigida la app?" (Paso 2 #4) | `feature_ui_interaction_profile` | hereda de `app_prd.md` cuando `audience_defined=true` |
| Definition Quality Gate (Paso 2.5) — AC vagos | `definition_quality_gate` | en `agresivo` con `score>=0.7` auto-confirma; en otros tiers siempre itera |
| Backend ambigüo en Paso 0.2 | `backend_selection` | `equilibrado`+ → freeform por defecto |
| "¿A qué épica pertenece?" (Paso 2.7) | `feature_epic_assignment` | siempre `ask`, salvo que el PRD ya declare la épica de cada historia |

**Inviolables que /prd debe respetar**:
- Si el AC objetivamente falla calidad (score <0.7), nunca auto-confirmar — itera.
- Acciones que crean cards en Trello/Plane reales son `destructive_action` parcial: confirmar antes del primer create.

Tras cada auto-decisión, mostrar al usuario una línea como:

```
ℹ️  audiencia heredada de doc/app/app_prd.md (autopilot: equilibrado)
```

Para que tenga visibilidad de qué se está saltando.

---

## Paso 0: Detectar Modo y Origen

### 0.1 Detectar modo

```
Que recibi?
├── US-XX (ej: "US-01") → Modo SPEC-DRIVEN (Trello)
├── board:BOARD_ID → Modo SPEC-DRIVEN (listar US, elegir)
├── PROYECTO-N (ej: "MCPROFIT-42") → Modo FREEFORM (Plane)
└── Texto libre → Modo FREEFORM (detectar destino)
```

### 0.2 Detectar configuracion del proyecto

Buscar en `.claude/settings.local.json`:

```json
{
  "trello": {
    "boardId": "BOARD_ID_AQUI"
  },
  "plane": {
    "defaultProject": "MCPROFIT",
    "projectId": "uuid",
    "defaultState": "Backlog",
    "defaultAssignee": "{PLANE_ASSIGNEE_ID}"
  }
}
```

**Prioridad de destino:**
1. Si el input es US-XX o board:ID → Trello
2. Si el input es PROYECTO-N → Plane
3. Si hay `trello.boardId` → Trello
4. Si hay `plane.defaultProject` → Plane
5. Si ninguno → Preguntar al usuario

### 0.3 Asignee por defecto (Plane)

En Plane, todas las tareas se asignan al usuario configurado en:
- **Variable**: `PLANE_DEFAULT_ASSIGNEE_EMAIL` (env var o settings.local.json → `plane.assigneeEmail`)
- **ID**: `PLANE_DEFAULT_ASSIGNEE_ID` (env var o settings.local.json → `plane.assigneeId`)

Si no están configurados, preguntar al usuario.

---

## Modo SPEC-DRIVEN (Trello)

> El documento del cliente (US/UC/AC) ya existe en Trello.
> El PRD ENRIQUECE pero nunca reinventa lo que el cliente firmo.

### S1: Cargar datos desde Trello

```
1. Obtener board_id de settings o del input
2. Llamar get_us(board_id, us_id) via MCP dev-engine-trello
3. Llamar list_uc(board_id, us_id) para obtener todos los UCs hijos
4. Para cada UC: llamar get_uc(board_id, uc_id) para detalle completo
```

**Datos que se obtienen automaticamente:**
- US: nombre, descripcion, horas estimadas, pantallas
- UCs: nombre, actor, horas, pantallas, estado
- ACs: ID (AC-XX), texto, estado (done/pending)

### S2: Enriquecer con contexto tecnico

El PRD spec-driven NO repite la info del cliente. Anade:
1. **Contexto tecnico**: stack, dependencias, integraciones
2. **Interacciones UI**: volumenes, frecuencias, criticidad (del analisis)
3. **NFRs**: rendimiento, seguridad, accesibilidad
4. **Riesgos**: dependencias externas, complejidad, incertidumbres
5. **Alcance**: que SI incluye y que NO incluye explicitamente

### S3: Generar PRD Spec-Driven

Usar la plantilla de `reference/plantilla-spec-driven.md`.

### S4: Validar Calidad de Definicion (Paso 2.5)

Ejecutar el Definition Quality Gate sobre los AC-XX que vienen de Trello.
Si algun criterio no pasa → proponer mejoras al usuario ANTES de continuar.

Aplicar tambien la **Regla de redaccion cara-al-cliente** (`reference/regla-cara-al-cliente.md`). El gate
devuelve dos listas separadas: `failed` (calidad de definicion) y `warnings`
(exposicion). En /prd las dos avisan; `failed` es ademas lo que comprueba
`start_uc` al arrancar cada UC (UC-12301): con la medida `spec_quality` en
«block», una UC con criterios en `failed` no arranca. Revisar las dos y
reescribir los criterios de `failed`.

### S5: Adjuntar evidencia a Trello

```
1. Llamar attach_evidence(board_id, us_id, "us", "prd", markdown_content)
   → Genera PDF y lo adjunta a la card US en Trello
2. Confirmar al usuario
```

---

## Modo FREEFORM (Plane o Trello nuevo)

> No hay spec previa. Se genera el PRD desde cero a partir de descripcion del usuario.

### Paso 1: Detectar Tipo de PRD

#### PRD Feature
**Detectar**: "nueva", "anadir", "crear", "implementar", "feature", "funcionalidad", "como [usuario] quiero"

#### PRD Tecnico (Refactor)
**Detectar**: "refactor", "simplificar", "migrar", "eliminar", "cambiar", "reorganizar"

### Paso 2: Recopilar Informacion

#### Preguntas obligatorias para PRD Feature:
1. Que problema resuelve?
2. Quien es el usuario objetivo?
3. Cuales son las User Stories principales? (minimo 1 US con sus UCs)
4. A quien va dirigida la app? (targets/audiencia — activa VEG si se responde)
5. Que alternativas se plantearon y por que se descartaron? (opcion, motivo y quien la descarto;
   las del discovery cuentan). Van a «Alternativas descartadas»; si no hubo, «Ninguna» (UC-12303)

#### Preguntas para seccion UI (CRITICO):
Para cada Use Case, determinar:
- **Datos**: Que datos muestra? Cuantos items tipicamente?
- **Acciones**: Que puede hacer el usuario? (ver, filtrar, seleccionar, crear, editar, eliminar)
- **Frecuencia**: Con que frecuencia se usa? (diaria, ocasional, rara)
- **Criticidad**: Que pasa si el usuario se equivoca? (reversible, irreversible, costoso)

---
