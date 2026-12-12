---
name: visual-setup
description: >
  Configure complete visual identity for a project before development.
  Use when the user says "visual setup", "setup design", "configure brand",
  "design system", "visual identity", "brand kit", or wants to set up
  Stitch + VEG + brand tokens before running /plan.
context: direct
---

# /visual-setup (Global)

Configura la identidad visual completa de un proyecto ANTES de empezar a desarrollar: Brand Kit + Google Stitch Design System + VEG base + Multi-Form-Factor + Prompt Template. Tras ejecutar este skill, `/plan` y `/implement` generan disenos consistentes con la marca sin intervencion adicional.

## Uso

```
/visual-setup                          # Modo interactivo completo
/visual-setup --from doc/brand/        # Parsear brand kit existente
```

## Posicion en el pipeline

```
/prd → PRD + Trello/Plane
  ↓
/visual-setup → Brand Kit + Stitch DS + VEG + Multi-FF  ← ESTE SKILL
  ↓
/plan → Plan tecnico + Disenos Stitch (ya con brand)
  ↓
/implement → Codigo con design-to-code fiel a la marca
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
| Paso 0 | Detectar Estado Actual | `reference/preparacion.md` |
| Paso 1 | Recopilar Identidad Visual | `reference/preparacion.md` |
| Paso 2 | Generar Brand Kit | `reference/brand-kit.md` |
| Paso 2.9 | Seleccionar proveedor visual del VEG (US-29) | `reference/proveedor-y-stitch.md` |
| Paso 3 | Configurar Google Stitch | `reference/proveedor-y-stitch.md` |
| Paso 4 | Configurar VEG Base | `reference/veg-y-plantilla.md` |
| Paso 5 | Configurar Multi-Form-Factor y Prompt Template | `reference/veg-y-plantilla.md` |
| Paso 6 | Actualizar CLAUDE.md del Proyecto | `reference/cierre.md` |
| Paso 7 | Resumen y Validacion | `reference/cierre.md` |
| Manejo de Errores | Manejo de Errores | `reference/cierre.md` |
| Referencia de Enums Stitch | Referencia de Enums Stitch | `reference/stitch-enums-y-migracion.md` |
| Modo `--migrate-stitch` | Modo `--migrate-stitch` (v6.5.0) | `reference/stitch-enums-y-migracion.md` |
<!-- /orden-de-pasos -->
