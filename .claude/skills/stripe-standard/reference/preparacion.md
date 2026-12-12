# /stripe-standard · Alcance y preparación: Pasos 0 a 3

> Referencia de `/stripe-standard` (US-158 · UC-15803). Al empezar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Alcance v1 (opinionado)

| Dimensión | Decisión |
|-----------|----------|
| Backend | **Supabase únicamente** (Neon/Firestore/FastAPI → v2) |
| Frontend | React 19 o Flutter 3.38+ |
| Account type | **Stripe Standard** (la cuenta normal — sin Connect) |
| Charge model | Direct charges sobre la propia cuenta |
| Subscriptions | 4 modalidades disponibles, opt-in vía flags |
| Checkout UX | Embedded-only: Payment Element (React) + Payment Sheet (Flutter). Hosted Checkout queda como fallback opcional vía `stripe-create-checkout-session` |
| Apple/Google Pay | Default on |
| Customer Portal | **Sí** (en Standard sí podemos abrir el portal — el customer vive en nuestra propia cuenta) |
| Webhook endpoints | **1 solo** (vs 2 de Connect) |
| MCP underneath | `specbox-stripe-mcp` v0.2 con `account_mode='standard'` |

---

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
  if [ -d ios ] || [ -d android ]; then STACK="flutter-mobile"; else STACK="flutter-web"; fi
fi
```

Si no detecta ni React ni Flutter → abortar: *"v1 solo soporta React o Flutter. Otros stacks no están cubiertos."*

### 0.3 Detectar backend Supabase (obligatorio en v1)

```bash
test -d supabase && test -f supabase/config.toml || {
  echo "ERROR: v1 de /stripe-standard requiere Supabase CLI inicializado."
  echo "Ejecuta 'supabase init' antes de continuar, o espera a v2 para otros backends."
  exit 0
}
```

### 0.4 Detectar spec backend activo (Trello / Plane / FreeForm)

Leer `.claude/settings.local.json`:
- `trello.boardId` → Trello
- `plane.defaultProject` → Plane
- Sin ninguno → FreeForm en `doc/tracking/`

### 0.5 Detectar presencia de VEG

```bash
test -d doc/veg && test -f doc/design/brand-kit.md && VEG_PRESENT=true || VEG_PRESENT=false
```

### 0.6 Parsear flag `--modes`

```bash
MODES_INPUT="${1:---modes=single_sub,tiered_sub,metered,one_shot}"
MODES=$(echo "$MODES_INPUT" | sed 's/--modes=//')

# Validate every mode is in the supported set.
VALID="single_sub tiered_sub metered one_shot"
for m in $(echo "$MODES" | tr ',' ' '); do
  echo "$VALID" | grep -qw "$m" || {
    echo "ERROR: modalidad '$m' no soportada. Válidas: single_sub, tiered_sub, metered, one_shot."
    exit 1
  }
done
```

### 0.7 Detectar specbox-stripe-mcp instalado

```bash
# Either as a globally registered MCP or as a workspace package.
test -d packages/specbox-stripe-mcp || command -v specbox-stripe-mcp >/dev/null || {
  echo "WARN: specbox-stripe-mcp no detectado. La skill puede continuar pero los tools de"
  echo "      setup-as-code (verify_account_setup, setup_webhook_endpoints, etc.) no estarán"
  echo "      disponibles para el proyecto. Instálalo con: pip install specbox-stripe-mcp"
}
```

---

## Paso 1 — Confirmar plan con el usuario

Antes de tocar el filesystem, presentar:

```
📋 Stripe Standard scaffolder — plan de generación

  Stack detectado:    {STACK}
  Spec backend:       {Trello|Plane|FreeForm}
  VEG presente:       {sí|no}
  Modalidades:        {modes activadas}

  Va a crear:
  - 1 US-STRIPE-CHECKOUT + N UCs en {spec_backend}
  - Edge Functions Supabase ({lista funciones})
  - Migraciones SQL ({lista migraciones})
  - Templates frontend en {src/billing|lib/billing}/
  - {N} pantallas Stitch (si VEG activo)
  - 1 PRD en doc/prd/stripe_standard_prd.md

  Va a NO crear:
  - Cuenta Stripe (debes tenerla ya, en test mode)
  - Secrets en .env (los pegas tú; la skill solo guía con el placeholder)

¿Continuar? (s/n)
```

Si responde `n` → exit 0 sin tocar nada.

---

## Paso 2 — Crear US-STRIPE-CHECKOUT + UCs en spec backend (AC-01..AC-06)

El catálogo canónico de los 12 UCs vive en `templates/uc-catalog.json`. La skill
filtra por `MODES` activadas y llama `import_spec` con el subset.

```python
# Pseudocódigo de la skill — la implementación real es Bash + jq.
catalog = json.load(open(".claude/skills/stripe-standard/templates/uc-catalog.json"))
selected_ucs = [
    uc for uc in catalog["ucs"]
    if any(m in uc["modes"] for m in MODES.split(","))
    or "always" in uc["modes"]   # webhook handler, customer creation, paywall siempre van
]

spec = {
    "user_stories": [{
        "us_id": "US-STRIPE-CHECKOUT",
        "name": "Integración de pagos Stripe (cuenta Standard, modalidades activadas: " + MODES + ")",
        "description": "...",
        "hours": sum(u["hours"] for u in selected_ucs),
        "use_cases": selected_ucs,
    }]
}

import_spec(board_id=board_id, spec=spec)
```

### 2.1 Re-run idempotente (AC-05)

Si `list_us(board_id)` ya devuelve un US-STRIPE-CHECKOUT:

```
⚠ Ya existe US-STRIPE-CHECKOUT en este board.
  ¿Qué quieres hacer?
  (1) skip — no cambiar nada en el spec backend
  (2) update — añadir las UCs nuevas (las modalidades que faltan)
  (3) replace — borrar la US existente y crearla desde cero (destructivo)
```

Por defecto la skill elige (1) si no hay TTY interactivo.

Con (2), `import_spec` crea las UC que faltan y deja como están las que ya existían (UC-12501):
cada una vuelve en `warnings` con `uc_exists` y su diferencia. Si el catálogo cambió los criterios
de una UC que ya estaba, enséñale la diferencia a la persona y, si la acepta, repite con
`import_spec(board_id=board_id, spec=spec, on_existing_uc="apply")`: añade los criterios nuevos con
el siguiente id libre y nunca reescribe ni retira uno.

### 2.2 Fallback si el spec backend está offline

Try/catch sobre `import_spec`. Si falla:

```
⚠ Spec backend {Trello|Plane} no responde. Guardando como FreeForm local en doc/tracking/.
```

Llamar `set_auth_token(backend_type="freeform", root_path="doc/tracking")` y reintentar.

---

## Paso 3 — Generar PRD adjunto (AC-07)

Escribir `doc/prd/stripe_standard_prd.md` desde
`templates/docs/stripe_standard_prd.md.template` con las secciones por modalidad
activada. Cada modalidad incluye:

- **Caso de uso** (resumen de 2-3 frases)
- **Flujo principal** (numerado)
- **Casos de error** (lista)
- **Eventos Stripe relevantes** (subset del events catalog)
- **Frontend components afectados**

Si `--modes=single_sub,one_shot`, el PRD solo tiene esas 2 secciones.

---
