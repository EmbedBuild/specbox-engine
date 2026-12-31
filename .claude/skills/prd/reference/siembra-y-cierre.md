# /prd · Siembra, aprobación y cierre: Pasos 3 a 4

> Referencia de `/prd` (US-158 · UC-15803). Al sembrar y al terminar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 3: Crear Work Items

### 3a: Destino Trello (spec-driven o freeform)

En modo spec-driven, la US ya existe en Trello. Solo adjuntar evidencia (Paso S5).

En modo freeform con destino Trello:
1. Obtener board_id de settings
2. Llamar import_spec via MCP dev-engine-trello con la estructura US/UC/AC generada
3. Esto crea automaticamente: cards US + cards UC + checklists AC + custom fields

### 3b: Destino Plane

#### Detectar configuracion del proyecto

1. Leer `.claude/settings.local.json` para obtener `plane.projectId`
2. Si no existe, usar `plane:list_projects` y preguntar al usuario
3. Obtener estados con `plane:list_states` para encontrar "Backlog" o "To-Do"
4. Obtener labels con `plane:list_labels` para asignar etiquetas apropiadas

#### Crear el Work Item

Usar `plane:create_work_item`:

```json
{
  "project_id": "[projectId del settings o detectado]",
  "name": "[Titulo del PRD]",
  "description_html": "[PRD completo en HTML]",
  "description_stripped": "[PRD en texto plano]",
  "priority": "[urgent|high|medium|low|none]",
  "state": "[ID del estado Backlog o To-Do]",
  "labels": ["[ID de label si aplica]"],
  "assignees": ["{PLANE_ASSIGNEE_ID}"]
}
```

> El campo `assignees` lleva siempre el ID del assignee configurado

#### Mapeo de prioridades

| PRD | Plane Priority |
|-----|----------------|
| Alta | high |
| Media | medium |
| Baja | low |
| Critica | urgent |

---

## Paso 3.5: Pedir la aprobación de los criterios (UC-12502)

**Dentro de un bloque** (`/bloque`) no la pidas aquí: los criterios de todas sus historias se aprueban juntos, con un solo
sí, en la página del bloque.

Cuando la siembra termina (native o FreeForm), una persona aprueba los criterios antes de que nadie
implemente. Pregúntalo una vez por PRD con `AskUserQuestion` (`decision_key` `criteria_approval`,
«ask» en todos los niveles de autopilot: aprobar es el acto de una persona, nunca del agente):

```
¿Apruebas los criterios de estas N UC para empezar a implementarlas?
  UC-XXX — <nombre> (K criterios)
  ...
  (1) Aprobar todas   (2) Revisar antes   (3) Más tarde
```

- **Aprobar todas** → `approve_criteria(board_id, us_id="US-XX")` por historia (o
  `uc_ids=[...]`), desde la sesión principal: un subagente no puede aprobar
  (`SUBAGENT_CANNOT_APPROVE`). Di en el resumen del Paso 4 cuántas quedaron aprobadas.
- **Revisar antes** → enséñale los criterios de cada UC (`get_uc`), aplica lo que corrija con
  `update_ac` / `add_ac` / `delete_ac` y vuelve a preguntar.
- **Más tarde** → no apruebes nada y dilo en el resumen: con la medida `ac_approval` en «block»,
  `start_uc` responde `AC_NOT_APPROVED` y `find_next_uc` no propone esas UC.

Cambiar el texto de un criterio aprobado, añadir uno o retirarlo deja la UC sin aprobar
(`get_uc` → `criteria_approval.state = "stale"`): pide otra vez la aprobación de esa UC.

---

## Paso 4: Confirmar

### Si destino es Trello (spec-driven):

```
PRD Generado y adjuntado a Trello

**Board**: [nombre del board]
**User Story**: [US-XX] [nombre]
**PDF adjuntado**: Si

### Resumen:
- **Use Cases**: [N]
- **Acceptance Criteria**: [N] (promedio calidad: {score}/2.0)
- **Interacciones UI documentadas**: [N]
- **NFRs**: [N]
- **Riesgos**: [N]

### Siguiente paso:
/plan US-XX
```

### Si destino es Trello (freeform):

```
PRD Creado en Trello

**Board**: [nombre del board]
**User Stories creadas**: [N]
**Use Cases creados**: [N]

### Siguiente paso:
/plan US-XX
```

### Si destino es Plane:

```
PRD Creado en Plane

**Proyecto**: [nombre del proyecto]
**Work Item**: [nombre]
**ID**: [identifier - ej: MCPROFIT-42]
**Estado**: [estado asignado]
**Prioridad**: [prioridad]

### Resumen:
- **User Stories**: [N]
- **Use Cases**: [N]
- **Acceptance Criteria**: [N]
- **Interacciones UI documentadas**: [N]

### Siguiente paso:
/plan MCPROFIT-[numero]
```

---

## Checklist de Calidad

### PRD Feature (spec-driven o freeform):
- [ ] Titulo claro (max 60 chars)
- [ ] Descripcion explica el problema
- [ ] Seccion Alcance (incluye + no incluye)
- [ ] Minimo 1 User Story con Use Cases
- [ ] Cada UC tiene minimo 1 AC-XX
- [ ] Seccion "Interacciones UI" completa
- [ ] Tabla de acciones con UC asociado, frecuencia y criticidad
- [ ] Seccion "Audiencia" con targets (opcional — activa VEG)
- [ ] Si hay ICPs para Modo 3: JTBD racional Y emocional definidos
- [ ] Seccion NFRs con criterios medibles
- [ ] Seccion Riesgos con mitigacion
- [ ] Cada criterio: especificidad >= 1, medibilidad >= 1, testabilidad >= 1
- [ ] Promedio de calidad de criterios >= 1.5/2.0
- [ ] Definition Quality Gate (Paso 2.5) aprobado
- [ ] VEG Readiness evaluado (Paso 2.5.6)

### PRD Tecnico:
- [ ] Resumen ejecutivo claro
- [ ] Seccion Alcance (incluye + no incluye)
- [ ] Al menos un cambio ANTES/DESPUES
- [ ] Seccion "Cambios de UI" si afecta interfaz
- [ ] Plan por fases
- [ ] Seccion Riesgos
- [ ] Minimo 2 criterios de aceptacion funcionales con ID (AC-XX)
- [ ] Definition Quality Gate (Paso 2.5) aprobado

---

## Jerarquia Conceptual

```
US-XX (User Story) = unidad presupuestable, valor para el cliente
  └── UC-XXX (Use Case) = unidad atomica de desarrollo
        └── AC-XX (Acceptance Criteria) = verificacion contractual
```

- **US** → se mapea a una card en Trello (label azul) o work item en Plane
- **UC** → se mapea a una card hija en Trello (label verde) vinculada via us_id
- **AC** → se mapea a checkitems en el checklist "Criterios de Aceptacion" del UC
- La US es lo que se presupuesta y el cliente firma
- El UC es lo que el agente implementa (1 UC = 1 ciclo /implement)
- El AC es lo que AG-09 valida

---

## Referencia MCP

### Trello (dev-engine-trello):
- `get_us(board_id, us_id)` — Detalle completo de US con UCs hijos
- `get_uc(board_id, uc_id)` — Detalle completo de UC con ACs
- `list_us(board_id)` — Listar todas las US del board
- `list_uc(board_id, us_id)` — Listar UCs de una US
- `import_spec(board_id, spec)` — Importar estructura US/UC/AC completa
- `attach_evidence(board_id, target_id, target_type, evidence_type, markdown)` — Adjuntar PDF

### Plane:
- `plane:list_projects` — Listar proyectos del workspace
- `plane:list_states` — Listar estados de un proyecto
- `plane:list_labels` — Listar etiquetas de un proyecto
- `plane:create_work_item` — Crear nuevo work item
- `plane:retrieve_work_item_by_identifier` — Obtener work item por identificador
