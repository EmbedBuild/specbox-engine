# /stripe-connect · Plantillas, hook, diseños y documentación: Pasos 4 a 8

> Referencia de `/stripe-connect` (US-158 · UC-15803). Al escribir los ficheros. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 4 — Escribir templates backend Supabase (AC-09..AC-13)

Copiar y parametrizar desde `.claude/skills/stripe-connect/templates/supabase/`:

### 4.1 Edge Functions

5 funciones copiadas a `supabase/functions/` del proyecto:
- `create-rider-account-link/index.ts`
- `create-fan-subscription/index.ts` — usa `application_fee_percent` dinámico desde `riders.fee_percent` (fallback env `DEFAULT_APPLICATION_FEE_PERCENT={fee_default}`), `payment_behavior: 'default_incomplete'`, expansión `pending_setup_intent`
- `cancel-fan-subscription/index.ts`
- `create-rider-dashboard-link/index.ts`
- `stripe-webhook/index.ts` — verificación firma con `constructEventAsync`, routing platform vs connect por header, idempotencia con tabla `stripe_processed_events`

Placeholders a sustituir: `{project_name}`, `{fee_default}`.

### 4.2 Migraciones SQL

4 migraciones copiadas a `supabase/migrations/` con timestamp prefix:
- `NNN_riders_stripe_account.sql` — columnas `stripe_account_id`, `fee_percent NULL`, `onboarding_status`
- `NNN_sponsorships.sql` — tabla completa
- `NNN_stripe_processed_events.sql` — idempotencia
- `NNN_rls_policies.sql` — RLS sobre sponsorships + riders

Todas con `CREATE ... IF NOT EXISTS` para idempotencia (AC-13).

### 4.3 Verificación

```bash
# Opcional: intentar aplicar migraciones localmente si supabase está corriendo
if supabase status 2>/dev/null | grep -q "API URL"; then
  echo "Aplicando migraciones a Supabase local..."
  supabase db push --local && echo "✓ Migraciones aplicadas" || echo "⚠ Revisa los logs de Supabase"
fi
```

---

## Paso 5 — Escribir templates frontend (AC-14..AC-21)

Según `STACK` detectado en Paso 0:

### 5.1 Si STACK=react

Copiar desde `templates/react/` a `src/billing/` del proyecto:
- `stripe-provider.tsx` — `<Elements>` con `appearance` parametrizada
- `sponsor-rider-form.tsx` — `<PaymentElement>` + `<ExpressCheckoutElement>`
- `use-sponsorship.ts` — hook estado loading/success/error/requires_action
- `rider-onboarding-button.tsx`

**Brand Kit integration (AC-16)**:
```bash
if [ -f doc/design/brand-kit.md ]; then
  # Extraer colorPrimary, fontFamily, borderRadius del brand-kit
  # Sustituir en stripe-provider.tsx
else
  # Dejar valores neutros + comentario TODO
fi
```

Mergear dependencias en `package.json` del proyecto (no reemplazar):
```json
{ "@stripe/stripe-js": "^3", "@stripe/react-stripe-js": "^2" }
```

### 5.2 Si STACK=flutter-web o flutter-mobile

Copiar desde `templates/flutter/` a `lib/billing/` del proyecto:
- `stripe_service.dart` — init + Apple Pay + Google Pay con `merchantCountryCode: 'ES'` default
- `sponsor_rider_controller.dart` — detectar si proyecto usa Riverpod o BLoC (`grep -l "flutter_bloc\|flutter_riverpod" pubspec.yaml`) y generar la variante correspondiente
- `apple_pay_button.dart` + `google_pay_button.dart`
- `rider_onboarding_launcher.dart`
- `api_interceptor.dart` — añade `Stripe-Account` header

Mergear deps en `pubspec.yaml`:
```yaml
dependencies:
  flutter_stripe: ^10.0.0
  url_launcher: ^6.0.0
```

**Apple Pay + Google Pay default on** (AC-20): los templates no tienen TODOs — vienen activos. El dev puede desactivarlos comentando manualmente si quiere.

---

## Paso 6 — Instalar hook `stripe-safety-guard` (AC-26..AC-29)

### 6.1 Copiar hook al proyecto

```bash
cp .claude/skills/stripe-connect/templates/hooks/stripe-safety-guard.mjs \
   {PROJECT_ROOT}/.claude/hooks/stripe-safety-guard.mjs
```

### 6.2 Registrar en `.claude/settings.json` del proyecto

Añadir (merge no-destructivo) bajo `hooks.PreToolUse`:
```json
{
  "matcher": "Write|Edit",
  "hooks": [{
    "type": "command",
    "command": "node .claude/hooks/stripe-safety-guard.mjs"
  }]
}
```

El hook bloquea con exit 2:
1. `sk_live_*` en código (no en `.env*` ni `.md`)
2. Handler webhook sin `constructEvent`/`constructEventAsync`
3. Edge Function que procesa eventos sin consultar `stripe_processed_events`
4. Import de `redirectToCheckout` o `ui_mode: 'hosted'`
5. URL de Payment Link `https://buy.stripe.com/`

Escape hatch: `// stripe-safety-guard:ignore` en la línea previa al patrón.

---

## Paso 7 — Generar diseños Stitch si VEG presente (AC-22..AC-25)

Si `VEG_PRESENT=false` → skip con mensaje:
```
⚠ No se detectó VEG en el proyecto. Saltando generación de diseños Stitch.
  Ejecuta /visual-setup antes de /stripe-connect para diseños coherentes con tu brand.
```

Si `VEG_PRESENT=true`:

### 7.1 Leer arquetipo VEG activo

```bash
ARCHETYPE=$(grep "^archetype:" doc/veg/*.md | head -1 | awk '{print $2}')
# Ejemplo: Corporate | Startup | Creative | Consumer | Gen-Z | Gobierno
```

### 7.2 Invocar Stitch 6 veces

Prompts pre-armados en `templates/stitch-prompts/{screen}.txt`, adaptados por arquetipo:

1. `rider-onboarding` — pantalla piloto con CTA Account Link + warning autónomo
2. `rider-public-profile` — perfil piloto con 3 planes (10/15/20€)
3. `sponsor-modal` — **contenedor del Payment Element/Sheet embebido**, NO redirect a Stripe
4. `sponsorship-success` — confirmación inline
5. `fan-subscriptions` — gestión de suscripciones del fan
6. `rider-dashboard` — MRR, sponsors, Express Dashboard link

Para cada pantalla:
```
mcp__stitch__generate_screen_from_text(
  projectId: "{stitch_project_id}",
  prompt: "{prompt_adaptado_arquetipo}",
  deviceType: "DESKTOP",
  modelId: "GEMINI_3_8_FLASH"
)
```

Guardar HTMLs en `doc/design/sponsorship/{screen}.html` y registrar prompts en `doc/design/sponsorship/stitch_prompts.md`.

**Regla obligatoria en prompts (AC-25)**: nunca pedir "botón que redirige a Stripe Checkout". Siempre: *"contenedor modal que aloja el Payment Element de Stripe embedded, con header precio/plan, form interno, footer Powered by Stripe"*.

### 7.3 Fallback si Stitch falla

```
⚠ Stitch no respondió a tiempo. Generando PENDING_DESIGNS.md con los 6 prompts.
   Puedes re-ejecutar manualmente con: mcp__stitch__generate_screen_from_text(...)
```

---

## Paso 8 — Escribir documentación parametrizada (AC-30..AC-33)

Copiar desde `templates/docs/` al proyecto:

- `infra/stripe/README.md` — checklist 4-6 pasos: envvars exactas (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET_PLATFORM`, `STRIPE_WEBHOOK_SECRET_CONNECT`, `STRIPE_PUBLISHABLE_KEY`, `DEFAULT_APPLICATION_FEE_PERCENT={fee_default}`), comando `stripe listen --forward-to`, activación Connect en dashboard
- `infra/stripe/connect-setup.md` — pasos específicos de Connect: branding Express onboarding, test sellers por país
- `infra/stripe/apple-google-pay-setup.md` — solo si STACK=flutter-*: Merchant ID Apple, domain verification, entitlements iOS, manifest Android
- `doc/design/billing/events-catalog.md` — 10 eventos críticos v1 con: trigger, endpoint plataforma vs Connect, acción backend, fila DB modificada
- `doc/design/billing/test-scenarios.md` — bloques `stripe trigger` + test clocks por UC

---
