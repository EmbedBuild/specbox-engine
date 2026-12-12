# /stripe-standard · Plantillas, diseños, hook y MCP: Pasos 4 a 8

> Referencia de `/stripe-standard` (US-158 · UC-15803). Al escribir los ficheros. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 4 — Escribir templates backend Supabase (AC-07/UC-007)

Copiar y parametrizar desde `.claude/skills/stripe-standard/templates/supabase/`:

### 4.1 Edge Functions

Funciones generadas según modalidades activadas:

| Function | Modalidad |
|----------|-----------|
| `stripe-create-customer/index.ts` | always |
| `stripe-webhook/index.ts` | always (1 solo endpoint, sin separar platform/connect) |
| `stripe-create-subscription/index.ts` | si activas `single_sub`, `tiered_sub` o `metered` |
| `stripe-create-payment-intent/index.ts` | si activas `one_shot` |
| `stripe-create-checkout-session/index.ts` | siempre — fallback hosted (con `ui_mode='embedded'` por defecto) |
| `stripe-create-portal-session/index.ts` | always (Customer Portal) |
| `stripe-report-usage/index.ts` | si activas `metered` |

Placeholders: `{project_name}`, `{frontend_url}`, `{currency}` (default `eur`).

### 4.2 Migraciones SQL

3 migraciones copiadas a `supabase/migrations/` con timestamp prefix:

| Migration | Contenido |
|-----------|-----------|
| `NNN_stripe_customers.sql` | tabla `stripe_customers (user_id FK auth.users, stripe_customer_id UNIQUE)` |
| `NNN_stripe_subscriptions.sql` | tabla `stripe_subscriptions (customer_id FK, stripe_subscription_id, price_id, status, current_period_end, cancel_at_period_end, metadata JSONB)` |
| `NNN_stripe_processed_events.sql` | tabla `stripe_processed_events (event_id UNIQUE PK, type, processed_at)` |

RLS policies en una 4ª migración: usuarios solo ven sus propias rows; service_role
lee/escribe todo desde Edge Functions.

Todas con `CREATE ... IF NOT EXISTS` para idempotencia.

---

## Paso 5 — Escribir templates frontend (UC-009 / UC-010)

### 5.1 React (`STACK=react`)

Copiar desde `templates/react/` a `src/billing/` del proyecto:

- `stripe-provider.tsx` — `<Elements>` con `appearance` parametrizada por brand-kit
- `subscription-form.tsx` — `<PaymentElement>` + `<ExpressCheckoutElement>` para single/tiered subs
- `checkout-embedded.tsx` — `loadStripe + initEmbeddedCheckout` para one-shot
- `paywall-gate.tsx` — wrapper que bloquea acceso si no hay sub activa
- `billing-portal-link.tsx` — botón que abre el Customer Portal vía Edge Function
- `usage-meter.tsx` — solo si `metered` activado (componente para mostrar uso)
- `use-billing.ts` — hook centralizado de estado de subs/payments

Mergear dependencias en `package.json`:
```json
{
  "@stripe/stripe-js": "^3",
  "@stripe/react-stripe-js": "^2"
}
```

### 5.2 Flutter (`STACK=flutter-mobile` o `flutter-web`)

Copiar desde `templates/flutter/` a `lib/billing/`:

- `stripe_service.dart` — init + Apple Pay + Google Pay
- `subscription_screen.dart` — PaymentSheet para single/tiered subs
- `one_shot_checkout_sheet.dart` — PaymentSheet para compras únicas
- `paywall_gate.dart` — widget gate que bloquea si no hay sub
- `billing_portal_button.dart` — abre el portal en navegador (`url_launcher`)
- `usage_meter_card.dart` — solo si `metered` activado
- `billing_controller.dart` — estado centralizado

Mergear dependencias en `pubspec.yaml`:
```yaml
flutter_stripe: ^11.0.0
url_launcher: ^6.0.0
```

---

## Paso 6 — Stitch designs (UC-011)

Si `VEG_PRESENT=true`, generar pantallas vía `mcp__stitch__generate_screen_from_text`.

Pantallas según modalidades activadas:

| Pantalla | Modalidades requeridas |
|----------|------------------------|
| `paywall.html` | siempre |
| `billing-portal.html` | siempre |
| `checkout-success.html` | siempre |
| `checkout-cancel.html` | siempre |
| `subscription-management.html` | si hay alguna sub modalidad activa |
| `metered-usage-dashboard.html` | si `metered` activado |

Guardar en `doc/design/stripe_standard/`. Registrar prompts en
`doc/design/stripe_standard/stripe_standard_stitch_prompts.md`.

Si `VEG_PRESENT=false` → saltar este paso silenciosamente.

---

## Paso 7 — Reusar hook stripe-safety-guard (UC-012)

El hook ya existe en `.claude/hooks/stripe-safety-guard.mjs` (vino con
`/stripe-connect`). Detecta los 5 anti-patterns en `src/billing/`,
`lib/billing/` y `supabase/functions/stripe-*`:

1. `sk_live_*` hardcoded
2. Webhook handler sin verificación de firma
3. Webhook handler sin idempotencia (`stripe_processed_events`)
4. `redirectToCheckout` o `ui_mode='hosted'`
5. Payment Links

No tocamos el hook. Solo verificamos que está activado en `.claude/settings.json`:

```bash
grep -q "stripe-safety-guard" .claude/settings.json || {
  echo "WARN: stripe-safety-guard hook no activo. Activa con /compliance --fix."
}
```

---

## Paso 8 — Wire Stripe MCP oficial (idéntico a /stripe-connect Paso 8)

Mergear en `.claude/settings.local.json`:

```json
{
  "mcpServers": {
    "stripe": {
      "command": "npx",
      "args": ["-y", "@stripe/mcp", "--api-key", "${STRIPE_API_KEY}"],
      "env": { "STRIPE_API_KEY": "${STRIPE_SECRET_KEY}" }
    }
  }
}
```

Esto da acceso al **MCP oficial** de Stripe (runtime de negocio: customers,
charges, refunds, etc.) además del `specbox-stripe-mcp` (setup-as-code).

---
