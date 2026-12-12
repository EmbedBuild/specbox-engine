# /stripe-standard · Secretos, pruebas y cierre: Pasos 9 a 11

> Referencia de `/stripe-standard` (US-158 · UC-15803). Al cablear y terminar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 9 — Inyectar secrets en Supabase Edge Functions (UC-013)

Standard solo necesita **3 secrets** (vs los 4 de Connect):

| Secret | Origen |
|--------|--------|
| `STRIPE_SECRET_KEY` | tu cuenta Stripe (test mode) |
| `STRIPE_WEBHOOK_SECRET` | salida de `stripe listen --forward-to ...` o el dashboard |
| `STRIPE_PUBLISHABLE_KEY` | tu cuenta Stripe |

NO existe `STRIPE_WEBHOOK_SECRET_CONNECT` aquí — Standard solo tiene 1 endpoint.

### 9.1 Detectar specbox-supabase MCP

Intentar `mcp__specbox-supabase__list_edge_secrets_tool({supabase_pat: "...", project_ref: "..."})`.

- Si responde → Paso 9.2 (auto-inyección).
- Si no responde / no está registrado → Paso 9.3 (manual, escribe doc/PENDING_SECRETS.md).

### 9.2 Inyección automática

```
mcp__specbox-supabase__set_edge_secret_tool({
  supabase_pat: env.SUPABASE_PAT,
  project_ref: env.SUPABASE_PROJECT_REF,
  secrets: {
    STRIPE_SECRET_KEY:       env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET:   env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PUBLISHABLE_KEY:  env.STRIPE_PUBLISHABLE_KEY,
  },
  confirm: true,
  reason: "/stripe-standard initial setup"
})
```

Verificar con `list_edge_secrets({expected_names: [...]})`.

### 9.3 Fallback manual

Si MCP ausente, escribir `doc/PENDING_SECRETS.md`:

```markdown
# Secrets pendientes

specbox-supabase MCP no detectado. Copia estos 3 secrets manualmente en:
https://supabase.com/dashboard/project/{project_ref}/settings/functions

  STRIPE_SECRET_KEY        = <from .env>
  STRIPE_WEBHOOK_SECRET    = <from `stripe listen` output>
  STRIPE_PUBLISHABLE_KEY   = <from .env>
```

Engram observation: registrar éxito/fallo del paso sin valores de secrets.

---

## Paso 10 — Tests + acceptance evidence (UC-015)

Generar `tests/acceptance/` con un test por modalidad activada:

| Test | Modalidad |
|------|-----------|
| `subscribe_single_sub.spec.ts` (React) o `_test.dart` (Flutter) | `single_sub` |
| `switch_tier.spec.ts` | `tiered_sub` |
| `metered_billing.spec.ts` | `metered` |
| `one_shot_checkout.spec.ts` | `one_shot` |

Cada test cubre el happy path + 1-2 error paths (decline, 3DS challenge).

---

## Paso 11 — Próximos pasos (mostrar al usuario)

```
✓ /stripe-standard completado en {duration}.

Siguientes pasos manuales:
  1. {Si Paso 9 fue manual} Copiar los 3 secrets en Supabase dashboard.
  2. Ejecutar `supabase db push` para aplicar las migraciones.
  3. Ejecutar `stripe listen --forward-to <tu-edge-url>/stripe-webhook` en
     terminal separado para testing local.
  4. (Opcional, no bloqueante) Activar Stripe Tax si vas a vender en EU.
  5. /implement US-STRIPE-CHECKOUT — ejecutará los UCs en orden.

📋 Catálogo de eventos relevantes en doc/stripe-standard-events.md.
```

---

## Anexo A — Comparativa Standard vs Connect

| Dimensión | Standard | Connect |
|-----------|----------|---------|
| Webhook endpoints | 1 (platform-scope) | 2 (platform + connect) |
| Tablas SQL | 3 (customers, subs, events) | 4 (riders/sponsorships también) |
| Edge Functions | 5-7 según modos | 5 fijas |
| Customer Portal | sí (built-in) | requiere onboarding del seller |
| `application_fee_percent` | N/A | dinámico por seller |
| Activación dashboard | nada | hay que activar Connect explícitamente |

---

## Errores frecuentes (FAQ rápido)

**Q**: Mi proyecto ya tiene `/stripe-connect`. ¿Puedo añadir `/stripe-standard`?

**A**: Técnicamente sí pero **no recomendado**. El cliente Stripe abstracto no
distingue Standard de Connect en runtime. Si ya tienes Connect Express, los
flujos de Standard van por la cuenta plataforma — funciona pero crea confusión.
Mejor escoge una de las dos modalidades.

**Q**: ¿Puedo migrar de `/stripe-connect` a `/stripe-standard`?

**A**: La parte de spec/templates es regenerar la skill. La parte de Stripe es
otra cosa: si ya cobraste con Direct charges en Connect, no se mueve a la
plataforma. Customers + subscriptions seguirán viviendo en las cuentas
conectadas. Es una migración pesada — pregunta antes de intentarla.

**Q**: `metered` vs `tiered_sub`, ¿cuál escojo?

**A**: `tiered_sub` = N planes con precio fijo, el usuario puede subir/bajar.
`metered` = un plan + se factura por uso (ej: $0.001 por API call). Son
ortogonales: puedes activar las dos.

---

## Referencias

- Plan original: `doc/plans/stripe_standard_plan.md` (auto-generado por `/plan US-STRIPE-STANDARD`)
- MCP underlying: `packages/specbox-stripe-mcp/` v0.2 (`account_mode='standard'`)
- Skill hermana: `/stripe-connect`
- Tracking: SpecBox board `ff-bc73b5d69f91`, US-STRIPE-STANDARD
