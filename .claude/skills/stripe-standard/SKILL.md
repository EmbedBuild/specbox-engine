---
name: stripe-standard
description: >
  Scaffolds a Stripe **Standard account** integration (no Connect) in
  Supabase + React/Flutter projects. Generates US-STRIPE-CHECKOUT with up to
  12 UCs covering the 4 canonical billing modalities (single subscription,
  tiered subscriptions, metered billing, one-shot checkout) in the project's
  spec backend, backend Edge Functions + SQL migrations with RLS, frontend
  templates with Payment Element/Sheet + Apple/Google Pay + Express Checkout,
  Stitch designs (if VEG configured), reuses the stripe-safety-guard hook,
  events catalog, and wires the official Stripe MCP. Use when the user says
  "stripe standard", "stripe sin connect", "subscriptions saas",
  "checkout one-shot", "billing saas", "monta pagos saas", "monta pagos
  e-commerce". v1 scope: Supabase only, the 4 modalities are flags so the
  user opts in.
context: direct
allowed-tools: Read, Grep, Glob, Bash(*), Write, Edit, mcp__specbox-engine__*, mcp__stitch__*
---

# /stripe-standard — Stripe billing scaffolder for normal (non-Connect) accounts

The companion of `/stripe-connect` for the 80% of Stripe consumers that don't
need a marketplace: SaaS subscriptions, e-commerce one-shot, B2B invoicing,
metered billing, donations, paywalls. Generates the same kind of bundle
(spec + Edge Functions + SQL + RLS + frontend templates + Stitch designs +
safety hook) but tuned for **a single Stripe account** with **a single
webhook endpoint** and zero Connect machinery.

## When to use this vs /stripe-connect

| Use case | Skill |
|----------|-------|
| You sell access to your own product (SaaS, app, content) | **`/stripe-standard`** |
| You run an e-commerce shop selling your own goods | **`/stripe-standard`** |
| You have one-shot purchases (donations, lifetime deals) | **`/stripe-standard`** |
| You need metered billing (usage-based pricing) | **`/stripe-standard`** |
| You operate a marketplace where other sellers receive money | `/stripe-connect` |
| You take a cut from third-party transactions | `/stripe-connect` |

If unsure, default to `/stripe-standard`. Adding Connect later is a refactor
but supported by the same `setup_webhook_endpoints(account_mode='connect')`
of the underlying MCP — no data loss.

## Uso

```
/stripe-standard
```

Sin argumentos por defecto activa **las 4 modalidades**. Para acotar:

```
/stripe-standard --modes=single_sub,one_shot
/stripe-standard --modes=metered
```

Modalidades válidas:

| Flag | Qué genera |
|------|-----------|
| `single_sub` | 1 sola suscripción mensual o anual fija (caso SaaS clásico) |
| `tiered_sub` | Múltiples planes con upgrade/downgrade y proration |
| `metered` | Facturación por uso (usage records + reporting) |
| `one_shot` | Pagos únicos sin recurrencia (e-commerce, donaciones, lifetime) |

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Alcance v1 | Alcance v1 (opinionado) | `reference/preparacion.md` |
| Paso 0 | Preflight: detectar entorno del proyecto | `reference/preparacion.md` |
| Paso 1 | Confirmar plan con el usuario | `reference/preparacion.md` |
| Paso 2 | Crear US-STRIPE-CHECKOUT + UCs en spec backend (AC-01..AC-06) | `reference/preparacion.md` |
| Paso 3 | Generar PRD adjunto (AC-07) | `reference/preparacion.md` |
| Paso 4 | Escribir templates backend Supabase (AC-07/UC-007) | `reference/plantillas.md` |
| Paso 5 | Escribir templates frontend (UC-009 / UC-010) | `reference/plantillas.md` |
| Paso 6 | Stitch designs (UC-011) | `reference/plantillas.md` |
| Paso 7 | Reusar hook stripe-safety-guard (UC-012) | `reference/plantillas.md` |
| Paso 8 | Wire Stripe MCP oficial (idéntico a /stripe-connect Paso 8) | `reference/plantillas.md` |
| Paso 9 | Inyectar secrets en Supabase Edge Functions (UC-013) | `reference/secretos-y-cierre.md` |
| Paso 10 | Tests + acceptance evidence (UC-015) | `reference/secretos-y-cierre.md` |
| Paso 11 | Próximos pasos (mostrar al usuario) | `reference/secretos-y-cierre.md` |
| Anexo A | Anexo A — Comparativa Standard vs Connect | `reference/secretos-y-cierre.md` |
| Errores frecuentes | Errores frecuentes (FAQ rápido) | `reference/secretos-y-cierre.md` |
| Referencias | Referencias | `reference/secretos-y-cierre.md` |
<!-- /orden-de-pasos -->
