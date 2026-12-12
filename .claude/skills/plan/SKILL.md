---
name: implementation-plan
description: >
  Generate technical implementation plans with UI component analysis,
  agent mapping, and Stitch design generation. Use when the user says
  "plan feature", "create plan", "technical plan", "analyze for implementation",
  or references planning before coding. Reads PRDs from Plane/Trello.
context: direct
---

# /plan (Global)

Genera un plan de implementacion detallado con analisis de componentes UI.

## Uso

```
/plan [origen]
```

**Origenes soportados:**
- `US-XX` → User Story de Trello (spec-driven)
- `board:BOARD_ID` → Listar US de un board Trello para elegir
- `MCPROFIT-42` → Work Item de Plane por identificador
- `"descripcion de feature"` → Texto directo
- `feature:nombre` → Analiza feature existente en el proyecto

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Paso 0.0 | Leer documentos canónicos (v5.29.0 + v6.0.1 content-passing) | `reference/preparacion.md` |
| Paso 0 | Detectar Origen y Extraer Requisitos | `reference/preparacion.md` |
| Paso 1 | Explorar Proyecto | `reference/preparacion.md` |
| Paso 2 | Análisis de Componentes UI (OBLIGATORIO) | `reference/analisis-ui-y-veg.md` |
| Paso 2.5b | Visual Experience Generation (VEG) | `reference/analisis-ui-y-veg.md` |
| Paso 3 | Detectar Agentes/Skills Disponibles | `reference/analisis-ui-y-veg.md` |
| Paso 4 | Generar Plan de Implementación | `reference/plantilla-del-plan.md` |
| Paso 4.8 | Pasada de casos límite (UC-14901) | `reference/contrato-y-guardar.md` |
| Paso 5 | Guardar Plan | `reference/contrato-y-guardar.md` |
| Casos límite | Las siete clases y las devoluciones de las que salen (Paso 4.8) | `reference/casos-limite.md` |
| Paso 5.5 | Stitch Autopilot — Pre-check (v5.31.0+) | `reference/disenos.md` |
| Paso 6 | Generar Diseños en Google Stitch (OBLIGATORIO via MCP) | `reference/disenos.md` |
| Paso 7 | Actualizar Work Item y Adjuntar Evidencia | `reference/cierre.md` |
| Output Final | Output Final | `reference/cierre.md` |
| Anexo A | Anexo A: Criterios UI Embebidos | `reference/cierre.md` |
| Checklist de Calidad | Checklist de Calidad | `reference/cierre.md` |
| Referencia MCP | Referencia MCP | `reference/cierre.md` |
<!-- /orden-de-pasos -->
