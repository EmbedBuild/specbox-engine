---
name: agent-optimizer
description: >
  Audit, score, and optimize the multi-agent system. Analyzes documentation
  sync, validation strategy, model optimization, team coordination, and
  Agent Teams readiness. Use when the user says "audit agents", "optimize system",
  "agent score", "check agent health", or references improving the agentic setup.
context: fork
agent: Explore
allowed-tools: Read, Grep, Glob
---

# /optimize-agents (Global)

Analiza el sistema multi-agente del proyecto actual y propone optimizaciones.
Soporta tanto el patrón legacy (`.claude/agents/` + `ORCHESTRATOR.md`) como el sistema nativo de **Agent Teams** de Claude Code.

## Uso

```
/optimize-agents [mode]
```

**Modos:**
- `audit` (default) — Analiza y reporta inline, sin modificar archivos
- `report` — Genera report detallado en `doc/plans/agent_optimization_report.md`
- `apply` — Analiza, muestra cambios propuestos, pide confirmación, aplica
- `team-init` — Genera configuración completa de Agent Teams para el proyecto
- `migrate` — Propone plan de migración de `.claude/agents/` a Agent Teams nativo

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Paso 0 | Detectar Proyecto y Sistema de Agentes | `reference/deteccion.md` |
| Paso 1 | Documentation Sync Analysis (25 puntos) | `reference/analisis.md` |
| Paso 2 | Validation Strategy Analysis (15 puntos) | `reference/analisis.md` |
| Paso 3 | Model Optimization Analysis (10 puntos) | `reference/analisis.md` |
| Paso 4 | Team Coordination Analysis (20 puntos) — NUEVO | `reference/analisis.md` |
| Paso 5 | Deprecation Hygiene Analysis (15 puntos) | `reference/analisis.md` |
| Paso 6 | Agent Teams Readiness Assessment (15 puntos) — NUEVO | `reference/analisis.md` |
| Paso 7 | Calcular Health Score | `reference/salida.md` |
| Paso 8 | Generar Output | `reference/salida.md` |
| Notas Importantes | Notas Importantes | `reference/salida.md` |
<!-- /orden-de-pasos -->
