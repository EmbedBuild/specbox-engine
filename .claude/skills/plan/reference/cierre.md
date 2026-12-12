# /plan · Cierre: Paso 7, resumen, anexo y checklist

> Referencia de `/plan` (US-158 · UC-15803). Al terminar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 7: Actualizar Work Item y Adjuntar Evidencia

### Si origen es Trello (US-XX):
1. Adjuntar plan como PDF a la card US en Trello:
   ```
   attach_evidence(board_id, us_id, "us", "plan", plan_markdown)
   ```
2. Esto genera un PDF y lo sube como attachment a la card

### Si origen es Plane (PROYECTO-N):
1. Anadir link al plan generado en comentario
2. Cambiar estado a "To-Do" si estaba en "Backlog"

Usar `plane:create_work_item_comment`:
```json
{
  "project_id": "[projectId]",
  "work_item_id": "[workItemId]",
  "comment_html": "Plan generado: `doc/plans/[nombre]_plan.md`"
}
```

---

## Output Final

```
## ✅ Plan Generado

**Archivo**: `doc/plans/[nombre]_plan.md`
**Origen**: [tipo de origen]

### Resumen:
- **Fases**: [N]
- **Componentes UI analizados**: [N]
- **Widgets a crear**: [N]
- **Agentes involucrados**: [lista o "N/A"]

### Componentes UI:
| Estado | Cantidad |
|--------|----------|
| ✅ Existentes | [N] |
| ❌ A crear | [N] |

### Visual Experience Generation:
| Campo | Valor |
|-------|-------|
| Modo VEG | {1-Uniforme / 2-Por Perfil / 3-Por ICP / Desactivado} |
| VEGs generados | {N} |
| Archivos | `doc/veg/[feature]/` |

### Disenos Stitch:

**stitch_designs**: {GENERATED / PENDING / MANUAL / N/A}

| Pantalla | Screen ID | Estado | VEG aplicado |
|----------|-----------|--------|--------------|
| [nombre] | [id] | Generado | {Si/No} |
| [nombre] | [id] | Generado | {Si/No} |

**HTMLs guardados en**: `doc/design/[feature]/` (todos **candidatos**: la fuente de
producción son los tokens del sistema; ver «Fuente de diseño» en el plan)
**Prompts registrados en**: `doc/design/[feature]/[feature]_stitch_prompts.md`

### Revisión de candidatos (6.4b):

| Pantalla | Veredicto medido | Hallazgos | Edición (antes → después) |
|----------|------------------|-----------|---------------------------|
| [nombre] | Approve / Needs changes / Block | [N] | [—, o 4 → 1] |

> Los «Block» quedan pendientes de tu decisión: regenerar con el prompt corregido o seguir.
> Mediciones completas en `doc/design/[feature]/[pantalla].review.md`.

> Si `stitch_designs: PENDING` — /implement bloqueará la implementación hasta que
> los diseños se generen manualmente o se re-ejecute /plan con config Stitch.

### Siguiente paso:
1. Revisar disenos HTML generados
2. Ejecutar `/implement` (verificará diseños en Paso 0.5d)
```

---

## Anexo A: Criterios UI Embebidos

Si el skill `ui-component-decisions` no está disponible, usar estos criterios mínimos:

### Visualización de Datos

```
Volumen < 5 → Cards inline
Volumen 5-20 → Lista/Cards con scroll
Volumen 20-100 → Lista virtualizada o paginada
Volumen 100+ → Búsqueda obligatoria + paginación
```

### Selección

```
Opciones 2-3 → Radio buttons / Segmented control
Opciones 4-7 → Dropdown
Opciones 8+ → Autocomplete / Search
Múltiple selección → Chips / Checkboxes
```

### Acciones

```
Acción principal → FAB o botón primario prominente
Acciones secundarias → IconButtons en AppBar
Acciones por item → Trailing icons o swipe actions
Acciones destructivas → Requieren confirmación
```

### Feedback

```
Éxito/Info transitoria → SnackBar (auto-dismiss)
Error recuperable → SnackBar con action
Confirmación crítica → Dialog modal
Loading → Skeleton o CircularProgressIndicator
Empty state → Ilustración + CTA
```

---

## Checklist de Calidad

- [ ] Origen identificado correctamente
- [ ] Fase 0 (UI) ejecutada
- [ ] Tabla de componentes generada
- [ ] Widgets faltantes identificados con specs
- [ ] Fases ordenadas lógicamente
- [ ] Agentes mapeados (si existen)
- [ ] Archivo guardado en `doc/plans/`
- [ ] VEG generado si PRD tiene seccion Audiencia (Paso 2.5b)
- [ ] VEG preview mostrado al usuario y confirmado (Paso 2.5b.3)
- [ ] Costes de imagenes advertidos al usuario en preview
- [ ] VEGs guardados en `doc/veg/{feature}/` con los 3 pilares
- [ ] Resumen VEG compacto (<400 tokens) incluido en el plan
- [ ] Stitch config verificada (Paso 6.0a — si hay pantallas, NUNCA saltar silenciosamente)
- [ ] Campo `stitch_designs` incluido en el plan (GENERATED/PENDING/MANUAL/N/A)
- [ ] Pantallas Stitch generadas via MCP (si aplica UI)
- [ ] Prompts Stitch enriquecidos con VEG (si aplica)
- [ ] HTMLs guardados en `doc/design/{feature}/`
- [ ] Prompts de Stitch registrados para trazabilidad
- [ ] Seccion Alternativas/Tradeoffs incluida
- [ ] Plan adjuntado como evidencia a Trello (si spec-driven)

---

## Referencia MCP

### Trello (dev-engine-trello):
- `get_us(board_id, us_id)` — Detalle completo de US con UCs hijos
- `get_uc(board_id, uc_id)` — Detalle completo de UC con ACs
- `list_us(board_id)` — Listar todas las US del board
- `list_uc(board_id, us_id)` — Listar UCs de una US
- `get_evidence(board_id, target_id, target_type)` — Obtener evidencia adjunta
- `attach_evidence(board_id, target_id, target_type, evidence_type, markdown)` — Adjuntar PDF

### Plane — Herramientas principales:
- `plane:list_projects` - Listar proyectos del workspace
- `plane:retrieve_work_item_by_identifier` - Obtener work item por identificador (ej: MCPROFIT-42)
- `plane:retrieve_work_item` - Obtener work item por UUID
- `plane:update_work_item` - Actualizar work item
- `plane:create_work_item_comment` - Añadir comentario a work item
- `plane:list_states` - Listar estados de un proyecto

### Formato de identificador:
- `MCPROFIT-42` → project_identifier: "MCPROFIT", issue_identifier: 42
- El número se extrae parseando el identificador
