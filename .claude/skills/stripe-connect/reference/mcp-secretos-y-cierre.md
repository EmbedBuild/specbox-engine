# /stripe-connect · MCP, secretos, aceptación y cierre: Pasos 9 a 12

> Referencia de `/stripe-connect` (US-158 · UC-15803). Al cablear y terminar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 9 — Cablear Stripe MCP oficial (AC-34..AC-36)

### 9.1 Leer `.claude/settings.local.json` del proyecto (o crearlo si no existe)

```bash
if [ ! -f .claude/settings.local.json ]; then
  echo '{"permissions":{"allow":[]},"mcpServers":{}}' > .claude/settings.local.json
fi
```

### 9.2 Merge no-destructivo del fragmento

Leer `settings.local.json`, mergear la clave `mcpServers.stripe` desde `templates/settings.local.json.fragment.json` **sin tocar el resto**:

```json
{
  "mcpServers": {
    "stripe": {
      "url": "https://mcp.stripe.com/v1",
      "transport": "http",
      "env": { "STRIPE_API_KEY": "${STRIPE_SECRET_KEY}" }
    }
  }
}
```

Usar `jq` para el merge (está disponible por defecto en macOS/Linux):
```bash
jq -s '.[0] * .[1]' .claude/settings.local.json templates/settings.local.json.fragment.json > .claude/settings.local.json.tmp \
  && mv .claude/settings.local.json.tmp .claude/settings.local.json
```

Aviso al usuario:
```
✓ Stripe MCP oficial cableado. En una nueva sesión de Claude Code, las tools
  mcp__stripe__* estarán disponibles. Ejemplo: "Crea en Stripe los Products
  Básico/Pro con Prices 10/15/20€ en modo test".
```

---

## Paso 9.5 — Inyectar secrets en Supabase Edge Functions (opcional, via specbox-supabase MCP)

**Objetivo**: eliminar la acción manual de copiar los 4 secrets al dashboard de
Supabase. Requiere que el MCP `specbox-supabase` esté registrado en el entorno
del usuario (ver `packages/specbox-supabase-mcp/README.md`).

### 9.5.1 Detectar disponibilidad del MCP

Intentar una llamada trivial a `mcp__specbox-supabase__list_edge_secrets_tool`
con un `supabase_access_token` y `project_ref` del `.claude/settings.local.json`
del proyecto. Si:

- La tool no existe en el entorno → **degradar a flujo manual** (Paso 11 listará
  los 4 secrets para copy-paste en el dashboard, como hoy).
- La tool existe pero retorna `error.code == "E_INVALID_TOKEN"` → pedir al
  usuario un PAT válido y reintentar. Link: <https://supabase.com/dashboard/account/tokens>.
- La tool existe y responde `success=true` → continuar a 9.5.2.

### 9.5.2 Invocar `set_edge_secret`

```python
mcp__specbox-supabase__set_edge_secret_tool({
  supabase_access_token: env.SUPABASE_ACCESS_TOKEN,
  project_ref: settings.supabase.project_ref,
  secrets: {
    STRIPE_SECRET_KEY:              env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET_PLATFORM: env.STRIPE_WEBHOOK_SECRET_PLATFORM,
    STRIPE_WEBHOOK_SECRET_CONNECT:  env.STRIPE_WEBHOOK_SECRET_CONNECT,
    DEFAULT_APPLICATION_FEE_PERCENT: "20"
  },
  project_hint: "{proyecto}"
})
```

Si `success=false`:
- `E_INVALID_INPUT` → revisar formato del PAT (`sbp_*`) y `project_ref` (20
  chars lowercase).
- `E_PROJECT_NOT_FOUND` → verificar que el `project_ref` pertenece al PAT del
  usuario.
- Cualquier otro → abortar e instruir al usuario a inyectar manualmente.

### 9.5.3 Confirmar con `list_edge_secrets`

```python
mcp__specbox-supabase__list_edge_secrets_tool({
  supabase_access_token: env.SUPABASE_ACCESS_TOKEN,
  project_ref: settings.supabase.project_ref,
  expected_names: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET_PLATFORM",
                   "STRIPE_WEBHOOK_SECRET_CONNECT", "DEFAULT_APPLICATION_FEE_PERCENT"]
})
```

Si `data.missing_names == []` → registrar en Engram y continuar al Paso 10.

Aviso al usuario:
```
✓ Secrets Supabase inyectados automáticamente vía specbox-supabase MCP:
  STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET_PLATFORM,
  STRIPE_WEBHOOK_SECRET_CONNECT, DEFAULT_APPLICATION_FEE_PERCENT
```

### 9.5.4 Fallback (MCP no disponible)

Mostrar el bloque manual de siempre y continuar sin abortar:
```
⚠ specbox-supabase MCP no detectado. Copia estos 4 secrets manualmente en:
  dashboard.supabase.com/project/{project_ref}/settings/functions

  STRIPE_SECRET_KEY                = <from .env>
  STRIPE_WEBHOOK_SECRET_PLATFORM   = <from stripe listen output>
  STRIPE_WEBHOOK_SECRET_CONNECT    = <from stripe listen output>
  DEFAULT_APPLICATION_FEE_PERCENT  = 20

  Para automatizarlo en ejecuciones futuras: ver
  packages/specbox-supabase-mcp/README.md
```

---

## Paso 10 — Generar Gherkin `.feature` de aceptación (AC-37..AC-40)

Copiar 12 `.feature` desde `templates/tests/` a `tests/acceptance/sponsorship/` del proyecto:

```
tests/acceptance/sponsorship/
├── UC-301.feature   # Onboarding seller Account Link
├── UC-302.feature   # Retorno onboarding
├── UC-303.feature   # Piloto incompleto oculto
├── UC-304.feature   # Fan elige plan
├── UC-305.feature   # Suscripción con Payment Element/Sheet + fee dinámico
├── UC-306.feature   # Webhook firma + idempotencia (usa stripe trigger --replay)
├── UC-307.feature   # Sync DB sponsorships
├── UC-308.feature   # Payment failed retry
├── UC-309.feature   # Fan cancela
├── UC-310.feature   # Rider dashboard
├── UC-311.feature   # Admin dashboard + export
└── UC-312.feature   # Apple/Google Pay / Express Checkout
```

Cada `.feature` en español, con mínimo 1 flujo feliz + 1 escenario negativo, y comandos `stripe trigger` listos para ejecutar (AC-38, AC-39).

---

## Paso 11 — Resumen final + siguiente paso

Al terminar todos los pasos:

```
✓ /stripe-connect completado.

Creado:
  - US-SPONSORSHIP + 12 UCs en {spec_backend}
  - {N} archivos backend Supabase
  - {N} archivos frontend {react|flutter}
  - {6|0} diseños Stitch en doc/design/sponsorship/
  - Hook stripe-safety-guard instalado
  - Stripe MCP oficial cableado
  - {12} tests Gherkin de aceptación

Siguientes pasos (en orden):

1. Activa Connect en dashboard.stripe.com/test/connect (1 click — irreducible).

2. Aplica migraciones:
   supabase db push

3. Arranca el relay de webhooks (otra terminal):
   stripe listen --forward-to http://localhost:54321/functions/v1/stripe-webhook

4. Ejecuta /plan UC-301 para empezar por el onboarding del seller.

{if specbox-supabase MCP disponible (ver Paso 9.5):
   Los 4 secrets ya fueron inyectados automáticamente en Supabase.
 else:
   5. Copia los 4 secrets (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET_PLATFORM,
      STRIPE_WEBHOOK_SECRET_CONNECT, DEFAULT_APPLICATION_FEE_PERCENT) al
      dashboard de Supabase manualmente, como indica el Paso 9.5.4.}

Advertencia fiscal (España):
  Los sellers necesitan estar dados de alta como autónomos o disponer de
  sociedad para recibir Direct charges. Tu skill UC-301 ya incluye este
  warning en el flujo de onboarding.
```

---

## Paso 12 — Telemetría + Engram (opcional)

Registrar ejecución exitosa:
La telemetría remota (`mcp-report.mjs`) se retiró en la 6.1.0: no hay nada que enviar.

Si `mcp__plugin_engram_engram__mem_save` disponible, guardar observación:
```
mem_save(
  title="stripe-connect executed",
  type="config",
  content="**What**: /stripe-connect ejecutado sobre proyecto {project}. **Stack**: {STACK}. **Fee default**: {fee_default}%. **VEG**: {VEG_PRESENT}."
)
```

---

## Comportamiento en errores

| Situación | Acción |
|-----------|--------|
| Supabase no inicializado | Exit 0, mensaje al usuario, no escribir nada |
| Stack no detectado (ni React ni Flutter) | Exit 0, mensaje, no escribir nada |
| Spec backend offline | Fallback automático a FreeForm local, avisar al usuario |
| Stitch timeout | Generar PENDING_DESIGNS.md con prompts, continuar sin bloquear |
| `.claude/settings.local.json` inexistente | Crearlo mínimo y continuar |
| Migración SQL falla al aplicar | NO revertir archivos ya escritos, avisar al usuario con el error y sugerir `supabase db reset` manual |
| Usuario responde `n` en Paso 2 | Abortar sin escribir nada |
| Hook `stripe-safety-guard` ya presente | Detectar y avisar; no sobreescribir sin confirmación |

---

## Fuera de alcance v1 (explícito)

- Otros backends (Neon, Firestore, FastAPI) → v2
- SaaS vanilla sin Connect → `/stripe` hermana en v2
- Checkout hosted / Payment Links → nunca (embedded-only por diseño)
- Customer Portal de Stripe → no aplica con Direct charges
- Account types Standard o Custom → solo Express en v1
- Charge models Destination o Separate → solo Direct en v1
- Refunds, disputes, proration, multi-currency, Stripe Tax → se añaden UC por UC cuando aparezcan en proyecto real
- React Native → no está en SpecBox
- Connect embedded onboarding en Flutter → no existe limpio, Account Link redirect es la única ruta

## Advertencias legales/fiscales

La skill **no es asesoramiento legal**. El caso piloto asume España + sellers autónomos. Si operas en otra jurisdicción o con sellers sin alta fiscal:
- Consulta asesor antes de lanzar
- El UC-301 del proyecto consumidor debe mostrar warning explícito antes del Account Link

## Referencias

- PRD: `doc/prds/stripe_connect_skill_prd.md` (engine SpecBox)
- Plan técnico: `doc/plans/stripe_connect_skill_plan.md`
- Stripe Docs: [Connect](https://docs.stripe.com/connect) · [Direct charges](https://docs.stripe.com/connect/direct-charges) · [Subscriptions embedded](https://docs.stripe.com/billing/subscriptions/build-subscriptions) · [Webhooks](https://docs.stripe.com/webhooks) · [Testing](https://docs.stripe.com/testing) · [Test clocks](https://docs.stripe.com/billing/testing/test-clocks)
- Stripe MCP oficial: [mcp.stripe.com](https://mcp.stripe.com/v1)
