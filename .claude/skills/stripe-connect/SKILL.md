---
name: stripe-connect
description: >
  Scaffolds a Stripe Connect marketplace integration (Express + Direct charges +
  subscriptions embedded) in Supabase + React/Flutter projects. Generates
  US-SPONSORSHIP with 12 UCs in the project's spec backend, backend Edge
  Functions + SQL migrations with RLS, frontend templates with Payment
  Element/Sheet + Apple/Google Pay + Express Checkout, Stitch designs (if VEG
  configured), stripe-safety-guard hook, events catalog, and wires the official
  Stripe MCP. Use when the user says "stripe connect", "marketplace billing",
  "integrar pagos marketplace", "implementar pagos stripe", "monta pagos
  marketplace". v1 scope: Supabase only, Connect Express only, Direct charges
  only, subscriptions only.
context: direct
allowed-tools: Read, Grep, Glob, Bash(*), Write, Edit, mcp__specbox-engine__*, mcp__stitch__*
---

# /stripe-connect — Marketplace Connect integration scaffolder

Genera en un solo comando la integración de Stripe Connect marketplace para un proyecto SpecBox: 12 UCs en el backlog + templates backend Supabase + templates frontend React/Flutter + diseños Stitch (si VEG) + hook de seguridad + docs parametrizadas + Stripe MCP cableado.

La skill **NO envuelve la API de Stripe**. Orquesta piezas existentes (SDK oficial, Stripe MCP oficial, Stripe CLI, pipeline spec-driven, Stitch MCP) con opinión fuerte: **Connect Express + Direct charges + subscriptions embedded-only**.

## Uso

```
/stripe-connect
```

Sin argumentos. La skill detecta todo del proyecto y pregunta solo lo imprescindible.

## Alcance v1 (opinionado)

| Dimensión | Decisión |
|-----------|----------|
| Backend | **Supabase únicamente** (Neon/Firestore/FastAPI → v2 si hay demanda real) |
| Frontend | React 19 o Flutter 3.38+ (Web + Mobile) |
| Account type | Stripe Connect Express |
| Charge model | Direct charges (no Destination, no Separate) |
| Subscriptions | Sí (es el modelo core) |
| Checkout UX | Embedded-only: Payment Element (React) + Payment Sheet (Flutter) |
| Apple/Google Pay | Default on |
| Customer Portal | Fuera (Direct charges → Customer vive en connected account) |
| Marketplace de referencia | Fan suscribe a seller con fee dinámico vía `application_fee_percent` |

Si tu caso no encaja con esto, sal de la skill y usa `infra/stripe/patterns.md` manualmente, o espera a `/stripe` (SaaS vanilla) en v2.

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Paso 0 | Preflight: detectar entorno del proyecto | `reference/preparacion.md` |
| Paso 1 | Pregunta mínima al usuario (AC-03) | `reference/preparacion.md` |
| Paso 2 | Mostrar plan de archivos a crear + confirmación (AC-04) | `reference/preparacion.md` |
| Paso 3 | Crear US-SPONSORSHIP + 12 UCs en spec backend (AC-05..AC-08) | `reference/preparacion.md` |
| Paso 4 | Escribir templates backend Supabase (AC-09..AC-13) | `reference/plantillas.md` |
| Paso 5 | Escribir templates frontend (AC-14..AC-21) | `reference/plantillas.md` |
| Paso 6 | Instalar hook `stripe-safety-guard` (AC-26..AC-29) | `reference/plantillas.md` |
| Paso 7 | Generar diseños Stitch si VEG presente (AC-22..AC-25) | `reference/plantillas.md` |
| Paso 8 | Escribir documentación parametrizada (AC-30..AC-33) | `reference/plantillas.md` |
| Paso 9 | Cablear Stripe MCP oficial (AC-34..AC-36) | `reference/mcp-secretos-y-cierre.md` |
| Paso 9.5 | Inyectar secrets en Supabase Edge Functions (opcional, via specbox-supabase MCP) | `reference/mcp-secretos-y-cierre.md` |
| Paso 10 | Generar Gherkin `.feature` de aceptación (AC-37..AC-40) | `reference/mcp-secretos-y-cierre.md` |
| Paso 11 | Resumen final + siguiente paso | `reference/mcp-secretos-y-cierre.md` |
| Paso 12 | Telemetría + Engram (opcional) | `reference/mcp-secretos-y-cierre.md` |
| Comportamiento en errores | Comportamiento en errores | `reference/mcp-secretos-y-cierre.md` |
| Fuera de alcance v1 | Fuera de alcance v1 (explícito) | `reference/mcp-secretos-y-cierre.md` |
| Advertencias legales/fiscales | Advertencias legales/fiscales | `reference/mcp-secretos-y-cierre.md` |
| Referencias | Referencias | `reference/mcp-secretos-y-cierre.md` |
<!-- /orden-de-pasos -->
