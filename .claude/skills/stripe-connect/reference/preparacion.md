# /stripe-connect · Preparación: Pasos 0 a 3

> Referencia de `/stripe-connect` (US-158 · UC-15803). Al empezar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0 — Preflight: detectar entorno del proyecto

### 0.1 Validar que estamos en un proyecto SpecBox onboardeado

```bash
test -f .claude/settings.local.json || test -f .claude/settings.json || {
  echo "ERROR: Este directorio no parece un proyecto SpecBox. Ejecuta 'onboard_project' primero."
  exit 1
}
```

### 0.2 Detectar stack frontend

```bash
# React
if [ -f package.json ] && grep -q '"react"' package.json; then STACK="react"; fi

# Flutter
if [ -f pubspec.yaml ] && grep -q "flutter:" pubspec.yaml; then
  # Distinguir Web vs Mobile por platforms
  if [ -d ios ] || [ -d android ]; then STACK="flutter-mobile"; else STACK="flutter-web"; fi
fi
```

Si no detecta ni React ni Flutter → abortar con mensaje: *"v1 solo soporta React o Flutter. Otros stacks no están cubiertos."*

### 0.3 Detectar backend Supabase (obligatorio en v1)

```bash
test -d supabase && test -f supabase/config.toml || {
  echo "ERROR: v1 de /stripe-connect requiere Supabase CLI inicializado."
  echo "Ejecuta 'supabase init' antes de continuar, o espera a v2 para otros backends."
  exit 0
}
```

Si Supabase no está inicializado → salir con exit 0 (no es error del engine, es prerequisito del proyecto). AC-02.

### 0.4 Detectar spec backend activo (Trello / Plane / FreeForm)

Leer `.claude/settings.local.json`:
- `trello.boardId` → Trello
- `plane.defaultProject` → Plane
- Sin ninguno → FreeForm en `doc/tracking/`

### 0.5 Detectar presencia de VEG

```bash
test -d doc/veg && test -f doc/design/brand-kit.md && VEG_PRESENT=true || VEG_PRESENT=false
```

Si VEG está presente, la skill generará diseños Stitch en Paso 7. Si no, skip limpio con aviso.

### 0.6 Resumen al usuario

```
Detectado:
  Stack frontend: {STACK}
  Backend: Supabase ✓
  Spec backend: {Trello|Plane|FreeForm}
  VEG: {Sí (arquetipo X) | No — se saltará Stitch}
```

---

## Paso 1 — Pregunta mínima al usuario (AC-03)

Solo 2 preguntas obligatorias:

1. **Confirmar stack detectado** (`y/n`). Si `n`, salir — el dev debe corregir el proyecto antes de volver.
2. **Fee default en porcentaje** para sellers estándar: número entre 1 y 50. Se usará como `DEFAULT_APPLICATION_FEE_PERCENT` en el template de env vars y como default cuando `riders.fee_percent IS NULL`.

No hay más preguntas. El usuario puede ajustar todo lo demás editando los templates generados.

---

## Paso 2 — Mostrar plan de archivos a crear + confirmación (AC-04)

Antes de escribir nada, mostrar lista completa de archivos que se crearán/modificarán, agrupados por categoría:

```
Voy a crear:
  Backend Supabase (9 archivos):
    supabase/functions/create-rider-account-link/index.ts
    supabase/functions/create-fan-subscription/index.ts
    supabase/functions/cancel-fan-subscription/index.ts
    supabase/functions/create-rider-dashboard-link/index.ts
    supabase/functions/stripe-webhook/index.ts
    supabase/migrations/NNN_riders_stripe_account.sql
    supabase/migrations/NNN_sponsorships.sql
    supabase/migrations/NNN_stripe_processed_events.sql
    supabase/migrations/NNN_rls_policies.sql

  Frontend {react|flutter} (N archivos):
    ...

  Documentación (5 archivos):
    infra/stripe/README.md
    infra/stripe/connect-setup.md
    infra/stripe/apple-google-pay-setup.md  (solo Flutter)
    doc/design/billing/events-catalog.md
    doc/design/billing/test-scenarios.md

  Tests de aceptación (12 archivos):
    tests/acceptance/sponsorship/UC-301.feature
    ... UC-312.feature

  Hook de seguridad:
    .claude/hooks/stripe-safety-guard.mjs
    .claude/settings.json (modificado: añade PreToolUse entry)

  MCP externo:
    .claude/settings.local.json (modificado: añade Stripe MCP oficial)

  Spec backend:
    {N} US-SPONSORSHIP + 12 UCs con ACs generados

Total: ~30 archivos nuevos + 2 modificados.
¿Continuar? (s/n)
```

Si `n` → abortar sin escribir nada. Si `s` → proceder.

---

## Paso 3 — Crear US-SPONSORSHIP + 12 UCs en spec backend (AC-05..AC-08)

Usar tools del MCP SpecBox según backend detectado:

```
spec = {
  "us": [{
    "id": "US-SPONSORSHIP",
    "name": "Integración de pagos marketplace con Stripe Connect",
    "description": "Marketplace con fans suscribiendo a sellers vía Stripe Connect Express + Direct charges + application_fee_percent dinámico. Generado por /stripe-connect v5.25.0.",
    "hours": 90,
    "ucs": [
      {"id": "UC-301", "name": "Onboarding de seller (piloto) vía Account Link Express", "actor": "Seller", "hours": 6, ...},
      {"id": "UC-302", "name": "Retorno post-onboarding: activación de perfil", "actor": "Sistema", "hours": 4, ...},
      ... (12 UCs totales)
    ]
  }]
}
```

Cada UC con **mínimo 3 ACs** redactados para pasar el Definition Quality Gate (score ≥ 1.5/2.0). Los AC templates viven en `templates/tests/UC-NNN.feature` y se generan en Paso 10, pero los títulos/descripciones de los ACs se escriben en el spec backend aquí.

**Si la skill ya se ejecutó en este board** (US-SPONSORSHIP existe): `import_spec` crea solo las UC
que faltan y deja las demás como están, con un aviso `uc_exists` y su diferencia en `warnings`
(UC-12501). Para aplicar a una UC existente los criterios nuevos de la plantilla, enséñale la
diferencia a la persona y, si la acepta, repite la llamada con `on_existing_uc="apply"`: añade los
criterios nuevos con el siguiente id libre y nunca reescribe ni retira uno.

### 3.1 Fallback si el spec backend está offline (AC-08)

Try/catch sobre la llamada MCP. Si falla:
```
⚠ Spec backend {Trello|Plane} no responde. Guardando como FreeForm local en doc/tracking/.
```
Llamar `set_auth_token(backend_type="freeform", root_path="doc/tracking")` y reintentar `import_spec`.

---
