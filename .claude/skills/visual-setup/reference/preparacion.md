# /visual-setup · Preparación: Pasos 0.0, 0 y 1

> Referencia de `/visual-setup` (US-158 · UC-15803). Al empezar: documentos canónicos, estado actual e identidad visual. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0.0 — Leer documentos canónicos (v5.29.0 + v6.0.1 content-passing)

**ANTES de cualquier otro paso**:

1. Usa `Read` localmente sobre `doc/app/app_prd.md` y `doc/app/app_spec.md`.
2. Llama a la tool MCP con el contenido:

```
get_inheritable_values_tool(
  app_prd_content=<contenido o null>,
  app_spec_content=<contenido o null>,
)
```

> **v6.0.1**: `get_inheritable_values_tool` y `read_app_docs_tool` dejaron de aceptar `project_path` — el cliente lee localmente y pasa el contenido.

Si `app_spec.md` ya define identidad visual (`brand_visual` zone con valores reales — no plantilla):

| Flag | Si es `True`, salta el paso |
|------|------------------------------|
| `veg_archetype` definido | Paso 1 (recopilar identidad estética) — la dirección visual está fijada a nivel de proyecto |
| `veg_mode_known` | Paso 1 (modo VEG) — heredado |

En ese caso, pregunta solo:

```
He detectado en doc/app/app_spec.md:
  - VEG arquetipo: {valor}
  - Modo VEG: {valor}

¿Quieres usarlos para esta sesión de visual-setup, o prefieres redefinir?
  [s] usar app_spec    [r] redefinir    [c] cancelar
```

Si el usuario responde `r`, el flujo legacy de Paso 1 se activa. Si responde `s`, salta directamente a generación de tokens (Paso 2 si existe, o el paso equivalente del flujo).

### 0.0.1 — Política de Autopilot aplicable a /visual-setup

Antes de cada confirmación, llama a `evaluateDecision(decision_key, context)` desde `.claude/hooks/lib/autopilot.mjs`:

| Pregunta del skill | decision_key | Default si auto |
|--------------------|--------------|------------------|
| "¿Quieres actualizar o empezar de cero?" (Paso 0 si COMPLETO) | `design_system_update_check` | `equilibrado`+: conservar existente |
| Dirección estética (Paso 1, 7 opciones) | `feature_aesthetic_direction` | `equilibrado`+: hereda de `app_spec.md` cuando `hasAppSpec=true` |
| "¿Confirmas estos tokens?" (Paso 2.X) | `tokens_confirmation` | `conservador`+: auto-confirma siempre |
| Stitch API key faltante | `stitch_api_key_missing` | siempre `ask` |

Tras cada auto-confirmación visible al usuario:

```
ℹ️  Tokens auto-confirmados (autopilot: equilibrado, decision_key: tokens_confirmation)
```

---

## Paso 0: Detectar Estado Actual

### 0.1 Verificar artefactos existentes

```
¿Que existe ya?
├── doc/brand/brand_kit/SKILL.md     → Brand Kit completo
├── doc/brand/brand_kit/variables.css → Tokens CSS
├── doc/brand/brand_briefing.md      → Briefing parcial
├── doc/veg/base/                    → VEG base existente
├── doc/design/stitch-prompt-template.md → Prompt template
└── .claude/settings.local.json      → Config Stitch/VEG
```

```bash
# Detectar brand kit
ls doc/brand/brand_kit/SKILL.md 2>/dev/null
ls doc/brand/brand_kit/variables.css 2>/dev/null
ls doc/brand/brand_briefing.md 2>/dev/null

# Detectar VEG base
ls doc/veg/base/ 2>/dev/null

# Detectar Stitch config
cat .claude/settings.local.json 2>/dev/null | grep -E "stitch|projectId|designSystem"

# Detectar prompt template
ls doc/design/stitch-prompt-template.md 2>/dev/null
```

### 0.2 Evaluar estado

```
Estado detectado:
├── COMPLETO → Todo existe (brand kit + stitch + VEG + template)
│   └── INFO: "El proyecto ya tiene identidad visual configurada."
│       └── Preguntar: "¿Quieres actualizar algo o empezar de cero?"
│
├── PARCIAL → Algunos artefactos existen
│   └── INFO: "Se encontraron artefactos parciales. Se completara lo que falta."
│   └── Listar que existe y que falta
│   └── Continuar desde el paso que corresponda
│
└── VACIO → Nada existe
    └── INFO: "Proyecto sin identidad visual. Iniciando configuracion completa."
    └── Continuar con Paso 1
```

### 0.3 Detectar proyecto Stitch existente

Si hay `stitch.projectId` en `.claude/settings.local.json`:
1. Llamar `mcp__stitch__get_project` con ese projectId
2. Si responde OK → reusar proyecto existente
3. Si falla → crear nuevo en Paso 3

---

## Paso 1: Recopilar Identidad Visual

### 1.1 Arbol de decision de fuentes de datos

```
¿De donde vienen los tokens?
├── doc/brand/brand_kit/SKILL.md existe
│   └── Parsear SKILL.md y extraer:
│       ├── Nombre del producto
│       ├── Dominio/sector
│       ├── Colores (primary, secondary, accent, neutral)
│       ├── Tipografia (heading, body, mono)
│       ├── Roundness
│       ├── Shadows
│       └── Dispositivo principal
│   └── Confirmar con usuario: "He extraido estos tokens del brand kit existente: [tabla]. ¿Correcto?"
│
├── doc/brand/brand_briefing.md existe
│   └── Parsear briefing y extraer tokens parciales
│   └── Completar datos faltantes con preguntas al usuario
│
└── No hay fuentes → Modo interactivo completo (1.2)
```

### 1.2 Modo interactivo

Preguntar al usuario en este orden. Mostrar las opciones como tabla para facilitar la eleccion.

**Pregunta 1: Nombre y dominio**

```
¿Cual es el nombre del producto y su dominio?
Ejemplo: "McProfit — fintech para gestion de inversiones"
```

**Pregunta 2: Dirección visual (US-90 · UC-9002)**

> No se ofrecen estéticas prefabricadas. Los presets que había (índigo con violeta y Geist, violeta
> con rosa, Inter, Space Grotesk…) eran justo los valores por defecto que hacen que una interfaz
> parezca generada. La dirección sale de la audiencia del proyecto y se revisa antes de presentarla.
> El proceso es el de `/design-review` aplicado a nivel de proyecto:
> `.claude/skills/design-review/reference/direction.md` y `.../reference/defaults.md`.

1. **Reunir audiencia y JTBD sin repreguntar.** Leer la audiencia de `doc/app/app_prd.md` (Paso 0.0),
   los ICP y JTBD de `doc/app/app_market.md` si existe, y el dominio de la Pregunta 1. Preguntar solo
   lo que falte: quién usa el producto, en qué situación y qué tiene que sentir (JTBD emocional).
2. **Proponer la dirección** con la pasada 1 de `direction.md`:
   - **Tema:** una frase sacada del dominio.
   - **Paleta de 4 a 6 colores con su función:** fondo, superficie, texto, acción y uno o dos
     significados (por ejemplo, pendiente o error). Un color, un significado.
   - **Tipografía:** familias con su papel (titulares y texto), elegidas de la tabla de la
     Pregunta 5 si el proyecto usa Stitch.
   - **Concepto de composición:** densidad, alineación y radios por función.
   - **Principios:** 2 o 3.
3. **Revisar contra lo que saldría por defecto**, con la pasada 2 y `defaults.md`. Como mínimo:
   Inter, Roboto, Arial o Space Grotesk como única voz; degradado violeta o índigo; crema con
   terracota; negro con verde ácido; beige con latón. Cada coincidencia se **sustituye**, o se
   **justifica con la audiencia**, y el motivo queda escrito.
4. **Presentar**:
   - la tabla de paleta con función y la tipografía con papel;
   - el tema y el concepto;
   - la tabla «Default que aparecía | Qué hice | Por qué»;
   - la lista «Lo que se rehúsa».

   El usuario confirma o ajusta cualquier campo.

**Si el usuario trae su propia paleta o tipografía**, se usa la suya: es la marca. Aun así pasa por
la revisión del punto 3, que avisa de las coincidencias sin imponer el cambio.

Las Preguntas 3-7 solo se hacen si la dirección no fijó ese valor o el usuario quiere cambiarlo.

**Pregunta 3: Color primario** (solo si la dirección no lo fijó)

```
¿Color primario? (hex, ej: #4F46E5)
Puedo sugerir uno si me dices el sector del producto.
```

**Pregunta 4: Color secundario** (solo si la dirección no lo fijó)

```
¿Color secundario? (hex, ej: #8B5CF6)
Si no tienes uno, puedo derivarlo del primario (complementario o analogo).
```

**Pregunta 5: Tipografia** (solo si la dirección no lo fijó)

Mostrar tabla de fuentes soportadas por Stitch:

| # | Fuente | Estilo | Recomendada para |
|---|--------|--------|------------------|
| 1 | GEIST | Modern, clean, Vercel-style | SaaS, tech products, calm enterprise |
| 2 | INTER | Neutral, versatile | Universal, safe choice |
| 3 | DM_SANS | Geometric, friendly | Startups, consumer products |
| 4 | PLUS_JAKARTA_SANS | Elegant, modern | Fintech, premium SaaS |
| 5 | SPACE_GROTESK | Technical, distinctive | Developer tools, data products |
| 6 | SORA | Geometric, balanced | Modern apps, dashboards |
| 7 | IBM_PLEX_SANS | Corporate, reliable | Enterprise, B2B |
| 8 | MANROPE | Warm, rounded | Health, education, HR |
| 9 | RUBIK | Soft, approachable | Consumer, mobile-first |
| 10 | SOURCE_SANS_3 | Clean, readable | Content-heavy, documentation |
| 11 | MONTSERRAT | Bold, impactful | Marketing, landing pages |
| 12 | WORK_SANS | Professional, balanced | Business tools, enterprise |

```
¿Tipografia? (1-12, o nombre directamente)
```

> INTER y SPACE_GROTESK como única voz están en la lista de lo que se rehúsa por defecto. Si se
> eligen, la revisión de la Pregunta 2 deja escrito por qué la audiencia lo justifica.

**Pregunta 6: Roundness** (solo si la dirección no lo fijó)

| # | Nombre | CSS radius | Stitch enum | Efecto |
|---|--------|------------|-------------|--------|
| 1 | Sharp | 4px | ROUND_FOUR | Profesional, tecnico |
| 2 | Medium | 8px | ROUND_EIGHT | Balanceado, moderno |
| 3 | Rounded | 12px | ROUND_TWELVE | Amigable, suave |
| 4 | Full/Pill | 9999px | ROUND_FULL | Jugueton, bold |

```
¿Roundness? (1-4)
```

**Pregunta 7: Dispositivo principal** (solo si la dirección no lo fijó)

```
¿Desktop-first o mobile-first?
```

### 1.3 Derivar colores complementarios

A partir de los colores primario y secundario, derivar automaticamente:

```
Paleta completa:
├── primary: {color elegido}
├── secondary: {color elegido}
├── accent: {derivar — triadic o split-complementary del primary}
├── success: #10B981 (Emerald 500 — standard)
├── warning: #F59E0B (Amber 500 — standard)
├── error: #EF4444 (Red 500 — standard)
├── info: #3B82F6 (Blue 500 — standard)
├── neutral-50 a neutral-900: {escala de grises derivada}
├── surface-light: #FFFFFF
├── surface-dark: #0F172A
├── text-primary-light: #1E293B
├── text-primary-dark: #F1F5F9
├── text-secondary-light: #64748B
└── text-secondary-dark: #94A3B8
```

### 1.4 Mapear tipografia a Stitch enum

```
Mapeo de fuentes:
├── headlineFont: {fuente elegida} (para titulos h1-h3)
├── bodyFont: {fuente elegida} (para texto body)
├── labelFont: {fuente elegida} (para labels, captions, buttons)
└── monoFont: "JetBrains Mono" o "Fira Code" (para code blocks — solo CSS, no Stitch)
```

**REGLA**: Las 3 fuentes de Stitch (headline, body, label) usan la MISMA familia por defecto. Solo separar si el usuario lo pide explicitamente o si la dirección lo requiere (ej: serif para titulares y sans para el texto).

### 1.5 Confirmar tokens con el usuario

Antes de generar cualquier artefacto, mostrar resumen completo:

```markdown
## Identidad Visual — {Nombre del Producto}

| Token | Valor |
|-------|-------|
| Nombre | {nombre} |
| Dominio | {dominio} |
| Dirección | {tema en una frase} |
| Lo que se rehúsa | {N elementos: lista corta} |
| Primary | {hex} ████ |
| Secondary | {hex} ████ |
| Accent | {hex} ████ |
| Font Headline | {FONT_ENUM} |
| Font Body | {FONT_ENUM} |
| Roundness | {nombre} ({Npx}) |
| Device | {desktop-first / mobile-first} |

¿Confirmas estos tokens? (si / ajustar campo)
```

**IMPORTANTE**: No avanzar al Paso 2 sin confirmacion explicita del usuario.

---
