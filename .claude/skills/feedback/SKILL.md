---
name: developer-feedback
description: >
  Capture developer testing feedback as structured evidence and GitHub issues.
  Use when the user says "report feedback", "found a bug", "this doesn't work",
  "feedback on feature", "AC-XX is wrong", or reports an issue found during
  manual testing. Links feedback to acceptance criteria and blocks merge if unresolved.
context: direct
allowed-tools: Read, Grep, Glob, Bash(*), Write, Edit, mcp__github__create_issue, mcp__SpecBox-MCP__update_uc, mcp__SpecBox-MCP__mark_ac, mcp__SpecBox-MCP__move_uc
---

# /feedback (Global)

Captura feedback de testing manual del desarrollador, genera evidencia local y crea GitHub issue vinculado a acceptance criteria.

## Uso

```
/feedback [feature] [--ac AC-XX] [--severity critical|major|minor]
```

**Modos de invocacion:**
- `/feedback invoice-detail` → Feedback para feature "invoice-detail"
- `/feedback` → Sin argumento: auto-detecta feature desde la rama actual
- `/feedback invoice-detail --ac AC-03 --severity critical` → Con metadata inline
- `/feedback resolve FB-NNN` → Marcar feedback como resuelto
- `/feedback list [feature]` → Listar feedback del feature

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Paso 0.0 | Política de Autopilot v5.29.0 | `reference/registrar.md` |
| Paso 0 | Detectar Contexto del Feature | `reference/registrar.md` |
| Paso 1 | Localizar PRD y Acceptance Criteria | `reference/registrar.md` |
| Paso 2 | Recopilar Feedback del Desarrollador | `reference/registrar.md` |
| Paso 3 | Asignar ID al Feedback | `reference/registrar.md` |
| Paso 4 | Crear Archivo de Feedback Local | `reference/registrar.md` |
| Paso 5 | Crear GitHub Issue | `reference/registrar.md` |
| Paso 6 | Actualizar Estado del Pipeline | `reference/pipeline-y-subcomandos.md` |
| Output Final | Output Final | `reference/pipeline-y-subcomandos.md` |
| Sub-comando | Sub-comando: /feedback resolve FB-{NNN} | `reference/pipeline-y-subcomandos.md` |
| Sub-comando | Sub-comando: /feedback list [feature] | `reference/pipeline-y-subcomandos.md` |
| Checklist | Checklist | `reference/pipeline-y-subcomandos.md` |
| Referencia rapida | Referencia rapida | `reference/pipeline-y-subcomandos.md` |
<!-- /orden-de-pasos -->
