---
name: prd-generator
description: >
  Generate structured Product Requirements Documents from feature descriptions.
  Use when the user says "create PRD", "new feature", "write requirements",
  "define feature", or references creating specifications for implementation.
  Supports Trello (spec-driven) and Plane work item creation.
context: direct
---

# /prd (Global)

Genera un PRD (Product Requirements Document) y crea Work Items en Trello o Plane.

## Uso

```
/prd [titulo] [descripcion de requerimientos]
/prd US-01                    # Spec-driven: enriquece desde Trello
/prd board:BOARD_ID           # Spec-driven: lista US del board para elegir
```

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
| Paso 0 | Detectar Modo y Origen | `reference/preparacion.md` |
| Modo SPEC-DRIVEN | Modo SPEC-DRIVEN (Trello) | `reference/preparacion.md` |
| Modo FREEFORM | Modo FREEFORM (Plane o Trello nuevo) | `reference/preparacion.md` |
| Template | Template: PRD Spec-Driven | `reference/plantilla-spec-driven.md` |
| Regla de redaccion cara-al-cliente | Regla de redaccion cara-al-cliente (US-33 / UC-3302) | `reference/regla-cara-al-cliente.md` |
| Template | Template: PRD Feature (Freeform) | `reference/plantillas-freeform-y-tecnico.md` |
| Template | Template: PRD Tecnico | `reference/plantillas-freeform-y-tecnico.md` |
| Paso 2.5 | Validar Calidad de Definicion (se impone en start_uc) | `reference/calidad-y-formato.md` |
| Paso 2.6 | Comprobar el formato del PRD (UC-12304) | `reference/calidad-y-formato.md` |
| Paso 2.7 | Épica de cada historia (D20 · US-78) | `reference/calidad-y-formato.md` |
| Paso 3 | Crear Work Items | `reference/siembra-y-cierre.md` |
| Paso 3.5 | Pedir la aprobación de los criterios (UC-12502) | `reference/siembra-y-cierre.md` |
| Paso 4 | Confirmar | `reference/siembra-y-cierre.md` |
| Checklist de Calidad | Checklist de Calidad | `reference/siembra-y-cierre.md` |
| Jerarquia Conceptual | Jerarquia Conceptual | `reference/siembra-y-cierre.md` |
| Referencia MCP | Referencia MCP | `reference/siembra-y-cierre.md` |
<!-- /orden-de-pasos -->
