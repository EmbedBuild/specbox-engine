# /visual-setup · Proveedor visual y Stitch: Pasos 2.9 y 3

> Referencia de `/visual-setup` (US-158 · UC-15803). Al elegir proveedor visual y configurar Stitch. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 2.9: Seleccionar proveedor visual del VEG (US-29)

> Antes de configurar Stitch, decide **qué proveedor(es) visual(es)** usará el VEG.
> El resultado se escribe en `veg.providers` de `.claude/settings.local.json`.
> `decision_key`: `visual_provider_selection` (siempre `ask` — elección del usuario).

### 2.9.1 Leer el proyecto

El proveedor se decide con lo que hay en el repositorio (US-142): no se pregunta a ninguna tool del MCP.

- **Tokens del sistema.** Buscar `design-system.tokens.json` en las mismas rutas que el Paso 5.5.1 de
  `/plan`: `doc/design/`, `src/styles/tokens/`, `apps/web/src/styles/tokens/`,
  `web/src/styles/tokens/`, `packages/tokens/dist/` y la raíz. En un satélite (multirepo), en el
  orquestador (`../..`), que es quien guarda el sistema. Basta con encontrar uno.
- **Componentes compilados.** No se detectan aquí: el punto 2 de 2.9.3 pregunta a la persona si
  compila su librería. El lienzo funciona solo con los tokens.

**Aviso de claude.ai/design.** Si `.claude/settings.local.json` tiene `veg.claude_design.projectId` o
`veg.claude_design.syncRepo`, enseñar antes de seguir:

> claude.ai/design cierra el 14 de diciembre de 2026 y SpecBox ya no usa `veg.claude_design.projectId`
> ni `veg.claude_design.syncRepo`. Para mover o exportar ese proyecto, sigue la guía de Anthropic:
> https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude
> Claude Design sigue dentro de Claude como lienzo (Paso 2.9.3). ¿Borro esas dos claves de tu
> configuración?

Solo se borran si la persona dice que sí, con **MERGE** (el resto del JSON no cambia). Si dice que no,
quedan como están: ningún paso las lee.

### 2.9.2 Preguntar proveedor(es)

```
¿Qué proveedor visual quieres para este proyecto?
├── [1] Claude Design — un lienzo dentro de Claude, con el sistema de diseño del proyecto publicado
│        como Artifact (sus tokens y, si se compilan, sus componentes). Gasta la suscripción de Claude.
├── [2] Stitch — lienzo y agente propios, de Google, con el DESIGN.md del sistema.
│        Gasta el cupo de la cuenta de Stitch, no el de Claude.
└── [3] Ambos — una feature nueva usa el primero de `veg.providers`; una que ya tiene registro sigue
         con el suyo.
```

- **Con tokens del sistema** (2.9.1) valen los dos. Recomendar **Claude Design** si se quiere el
  sistema con sus componentes compilados, y **Stitch** si se quiere que el diseño no gaste el plan de
  Claude.
- **Sin tokens del sistema**: recomendar **Stitch** y explicar que Claude Design queda `pending`
  hasta que existan (no bloquea).
- **Con «Ambos»**, preguntar cuál va primero: `["claude_design","stitch"]` o `["stitch","claude_design"]`.
  El registro de una feature es `stitch.json` o `claude-design.json`, en `doc/design/{feature}/`. Pasar
  una de un proveedor a otro es una migración: `/design-review migrar <feature>`.
- Escribir el resultado en `veg.providers` con **MERGE** (no sobrescribir el resto del
  JSON), p. ej. `["claude_design"]`, `["stitch"]` o `["stitch","claude_design"]`.

Los dos casos con Stitch, el proyecto nuevo y la migración, están paso a paso en la guía del engine:
https://github.com/EmbedBuild/specbox-engine/blob/main/doc/runbooks/stitch-canvas.md

### 2.9.3 Publicar el sistema del proyecto para el lienzo (US-92 · UC-9204)

> Un lienzo de Claude Design solo usa un sistema de diseño publicado como Artifact del tipo
> **Design System**: lo instala copiando sus ficheros y su editor ofrece sus colores y estilos de
> texto. Este paso lo publica desde los **tokens del proyecto** con la herramienta `Artifact`. Usa
> el login de claude.ai de esta máquina y su suscripción, y no pide ni guarda ninguna clave.
>
> Basta con `design-system.tokens.json`. Si además hay componentes compilados, se publican y el
> lienzo los monta.

Si `veg.providers` incluye `"claude_design"`:

1. **Precondiciones.** Si falta alguna, Claude Design queda `pending` con el motivo, y Stitch, si
   está activo, sigue:
   - la herramienta `Artifact` en la sesión;
   - el tipo «Design System» en `Artifact list` con `scope: "types"`;
   - los tokens del sistema (`design-system.tokens.json`, en las rutas del Paso 5.5.1 de `/plan`).
2. **Componentes compilados (opcional).** Si el proyecto tiene una librería de componentes y la
   persona acepta compilarla (es su código: se pregunta antes), se empaqueta en **un script clásico**
   que asigna `window.<Ns>` y usa el React de la página:

   ```bash
   echo 'module.exports = window.React;' > react-global.cjs
   npx esbuild <entrada> --bundle --format=iife --global-name=<Ns> --minify --jsx=transform \
     --alias:react=./react-global.cjs --define:process.env.NODE_ENV='"production"' --outfile=<dist>/bundle.js
   ```

   La hoja que genere va como `--bundle-css` y los tipos (`.d.ts`, con una interfaz `<Comp>Props`
   por componente) como `--types`.
3. **Construir** en una carpeta del scratchpad:

   ```bash
   node .claude/skills/visual-setup/scripts/ds-artifact.mjs build --tokens <design-system.tokens.json> \
     --out <scratch>/ds --title "<nombre del proyecto>" [--namespace <Ns>] [--design-md doc/design/DESIGN.md] \
     [--bundle-js <dist>/bundle.js --bundle-css <dist>/bundle.css --types <dist>/index.d.ts] \
     --by "<persona>" --via "Claude Code · <repo>"
   ```

   Escribe en `project/`:
   - `tokens.json`: validado; lo que se cae se lista en `caidos`, con el motivo;
   - `tokens.css`, con la forma «compilada» del tipo y la primera línea que la página adopta;
   - `components/bundle.css`, que carga las tipografías de Google y la hoja del proyecto;
   - con componentes: `bundle.js` con su cabecera `@ds-bundle`, más un README y una vista previa por
     componente;
   - `README.md` con «Consuming this system»;
   - la portada;
   - el índice.

   Enseña `caidos` y `avisos`.
4. **Publicar.**
   - **Sin `veg.claude_design.designSystem`**: crea el sistema con una llamada que lleva el `type_url`
     del tipo, un `title` y ningún fichero. Después, **una** publicación a la dirección que devuelve:
     `root` = `<scratch>/ds`, `file_path` = su `project/design-system.json` y `files` = los demás.
   - **Con dirección**: el sistema ya existe. `read` su `project/design-system.json` justo antes:
     la página lo vuelve a guardar cuando alguien la abre. Repite el paso 3 con `--index <fichero
     leído>` y publica solo lo que cambió, con el índice.
   - Los tipos van con `contentType: "text/plain"`, porque `.d.ts` no es un tipo servido:
     `"project/components/index.d.ts": {"from": "project/components/index.d.ts", "contentType": "text/plain"}`.
5. **Guardar la dirección** en `.claude/settings.local.json` → `veg.claude_design.designSystem`
   (MERGE). `/plan` la usa para instalar el sistema en cada lienzo.
6. Si solo se eligió Claude Design, se puede **saltar el Paso 3** (Stitch).

> **El lienzo solo instala un sistema publicado como Artifact del tipo Design System**, que es lo
> que deja este paso. Lo dice la prueba real de `doc/research/claude-design-import/sistema-instalable.md`.
>
> **Borrado**: no hay borrado programático. Un sistema o un lienzo se borra a mano en claude.ai.

---

## Paso 3: Configurar Google Stitch

> Saltar este paso si `veg.providers == ["claude_design"]` (solo Claude Design).

### 3.0 Proyecto Canvas (el camino normal) (US-168 · UC-16801)

Se usa cuando:
- el proyecto no tiene Stitch configurado;
- ya tiene uno Canvas (`stitch.projectType: "canvas"`): se reutiliza y solo se pone al día su DESIGN.md;
- tiene uno antiguo y la persona lo quiere pasar a Canvas. El antiguo no se borra ni se cambia: queda en
  `stitch.legacyProjectId` y Google lo actualiza desde su web.

Trabaja con la herramienta oficial de Google y su sesión: no hace falta clave de API de Stitch. Los pasos
3.1 a 3.6 son el camino antiguo, solo para un proyecto que sigue con `stitch.projectId` sin
`stitch.projectType: "canvas"`.

1. **Generar el DESIGN.md** con lo de 3.7, hasta escribirlo en `doc/design/DESIGN.md` y con sus avisos: sin
   tokens del sistema sale del Brand Kit y se enseña `notice.message`. Las dos llamadas del final de 3.7
   (`stitch_upload_design_md` y `stitch_create_design_system_from_design_md`) no se hacen: son del camino
   antiguo.
2. **Dejar el proyecto Canvas con ese DESIGN.md**, desde la raíz del proyecto:

   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs proyecto --design-md doc/design/DESIGN.md --title "{Nombre del Producto}"
   ```

   Crea el proyecto o reutiliza el que haya, guarda el DESIGN.md, comprueba que el de Stitch es idéntico y
   apunta el proyecto en `.claude/settings.local.json` (MERGE). Repetirlo no crea otro.
3. **Según la salida:**

   | Salida | Qué hacer |
   |---|---|
   | 0 | Enseñar el proyecto, su enlace (`proyecto.url`) y los `avisos`. Si viene `antiguo`, enseñar también `antiguo.url`: desde ahí se actualiza el proyecto antiguo en la web de Stitch |
   | 2 | No se ha creado nada ni ha cambiado la configuración. Enseñar `motivo` y la `orden` exacta, y esperar a que la persona la lance: `npm install -g @google/stitch@latest` (falta o es anterior a la 0.14.1), `stitch login` (abre su navegador) o `stitch enable canvas`. Después, repetir el punto 2 |
   | 1 | Enseñar el error y parar. No crear el proyecto por otra vía |

4. **Confirmar** y seguir en el Paso 4:

   ```
   Stitch configurado (proyecto Canvas):
   ├── Proyecto: "{proyecto.titulo}" ({creado | reutilizado}) → {proyecto.url}
   ├── DESIGN.md: idéntico al del proyecto ({design_md.huella, 8 primeros})
   └── Proyecto antiguo: {antiguo.url, para actualizarlo en la web | no había}
   ```

### 3.1 Verificar API Key de Stitch

La clave **no pasa por la conversación** (UC-11301): el ayudante de cabeceras de SpecBox la
envía en cada petición al MCP (`X-Stitch-Api-Key`), como el token del board. No leas su valor ni
lo pases a una tool; comprueba solo que existe, sin imprimirlo:

```bash
node -e 'const s=require("./.claude/settings.local.json");console.log(Boolean(s.stitch?.apiKey))'
```

```
¿Hay API Key de Stitch?
├── true, o STITCH_API_KEY exportada → Continuar
└── false → Pedir a la persona que la ponga ella:
    "Necesito tu API Key de Google Stitch (https://stitch.withgoogle.com/settings).
     No la pegues aquí: guárdala en `stitch.apiKey` de .claude/settings.local.json
     (o exporta STITCH_API_KEY) y reconecta el MCP con /mcp."
```

Si una tool `stitch_*` responde «not configured», el ayudante instalado está desactualizado: actualizar
la extensión SpecBox (o `npx specbox@latest login`) y reconectar con `/mcp`.

`stitch_set_api_key` está **obsoleta**: solo para un cliente sin ayudante (el conector de
claude.ai), avisando de que la clave quedará en la conversación. El servidor nunca escribe la
clave en disco (UC-8601).

### 3.2 Crear proyecto en Stitch

> Solo si no hay `stitch.projectId` valido en settings.

```
mcp__stitch__create_project(
  title="{Nombre del Producto}"
)
```

Guardar el `projectId` retornado para el siguiente paso.

### 3.3 Crear Design System en Stitch

**CRITICO**: El `designMd` es el campo mas importante. Stitch lo lee para guiar TODA la generacion visual. Debe ser un resumen denso y completo del brand kit.

```
mcp__stitch__create_design_system(
  projectId="{stitch_project_id}",
  designSystem={
    "displayName": "{Nombre del Producto} Design System",
    "theme": {
      "colorMode": "LIGHT",
      "headlineFont": "{FONT_ENUM}",
      "bodyFont": "{FONT_ENUM}",
      "labelFont": "{FONT_ENUM}",
      "roundness": "{ROUND_FOUR|ROUND_EIGHT|ROUND_TWELVE|ROUND_FULL}",
      "customColor": "{primary_hex}",
      "overridePrimaryColor": "{primary_hex}",
      "overrideSecondaryColor": "{secondary_hex}",
      "overrideTertiaryColor": "{accent_hex}",
      "overrideNeutralColor": "{neutral_500_hex}",
      "colorVariant": "{color_variant}",
      "designMd": "{design_md_content}"
    }
  }
)
```

**colorVariant:** `FIDELITY` por defecto, para que Stitch respete los colores de la dirección tal
cual. Solo con otro valor si la dirección lo pide de forma explícita: `NEUTRAL` (paleta casi
monocroma), `VIBRANT` (saturación alta) o `TONAL_SPOT` (armónicos derivados del color de acción).

**Contenido del `designMd`** (~2000 palabras max):

Generar un Markdown denso que incluya:

```markdown
# {Nombre del Producto} — Design Guidelines

## Brand Identity
- Product: {nombre} — {dominio}
- Direction: {tema de la dirección, en una frase}
- Visual tone: {profesional/energetico/minimal/calido/tecnico}

## Color System
- Primary: {hex} — Use for CTAs, active states, focus rings, primary actions
- Secondary: {hex} — Use for secondary buttons, tags, badges, supporting elements
- Accent: {hex} — Use for highlights, notifications, progress indicators
- Semantic: Success #10B981, Warning #F59E0B, Error #EF4444, Info #3B82F6
- Neutrals: Scale from {neutral-50} (lightest bg) to {neutral-900} (darkest text)
- RULE: Primary buttons are solid primary bg with white text. Secondary buttons are outlined with neutral border.
- RULE: Card backgrounds use neutral-50. Section alternating backgrounds use neutral-100.

## Typography
- Headings: {font-name}, bold, sizes 36/30/24/20px (h1/h2/h3/h4)
- Body: {font-name}, regular, 16px base, line-height 1.5
- Labels: {font-name}, medium, 14px, letter-spacing 0.01em
- RULE: Maximum 2 font weights per page. Bold for headings, regular for body.

## Shape & Spacing
- Border radius: {N}px base ({roundness-name})
- Buttons: {radius-md}px radius
- Cards: {radius-lg}px radius
- Inputs: {radius-md}px radius
- Spacing: 4px grid. Minimum padding inside cards: 16px. Section gaps: 48px.
- RULE: All interactive elements have at least 44px tap target.

## Component Patterns
- Cards: white bg, {radius-lg}px radius, shadow-sm, 1px border neutral-200, 24px padding
- Buttons: {radius-md}px radius, 14px font, 500 weight, 12px 24px padding
- Inputs: {radius-md}px radius, 1px border neutral-300, 12px 16px padding, focus ring 2px primary/20%
- Tables: header bg neutral-50, rows alternate white/neutral-50, 1px border-b neutral-200
- Navigation: fixed top, white bg, shadow-sm, 64px height
- Sidebar: 280px width, white bg, border-r neutral-200

## Layout Principles
- Max content width: 1280px (centered)
- Grid: 12 columns with 24px gap
- Responsive breakpoints: sm 640px, md 768px, lg 1024px, xl 1280px
- {desktop-first|mobile-first} approach

## Visual Hierarchy
1. Page title (h1) — largest, bold, primary text color
2. Section title (h2) — medium, semibold
3. Card title (h3) — smaller, semibold
4. Body text — regular weight, secondary text for descriptions

## Do NOT
- Use gradients on backgrounds (flat colors only)
- Use more than 2 font sizes in a single card
- Stack more than 3 CTAs in one viewport
- Use shadows heavier than shadow-md on cards
- Mix rounded and sharp corners in the same view
- {each item of «Lo que se rehúsa» from the brand kit, translated}
```

### 3.4 Guardar asset ID del Design System

Tras la creacion, `create_design_system` retorna un `name` con formato `assets/{asset_id}`.
Extraer el `asset_id` y guardar para siguiente paso.

### 3.5 Aplicar Design System al proyecto

Inmediatamente despues de crear el Design System, llamar a `update_design_system` para activarlo:

```
mcp__stitch__update_design_system(
  name="assets/{asset_id}",
  projectId="{stitch_project_id}",
  designSystem={...mismo objeto que en create...}
)
```

### 3.6 Confirmar con usuario

```
Google Stitch configurado:
├── Proyecto: "{Nombre}" (ID: {stitch_project_id})
├── Design System: "{Nombre} Design System" (Asset: {asset_id})
├── Color Mode: LIGHT (dark mode se implementa en codigo)
├── Font: {font_name}
├── Roundness: {roundness_name}
└── Color Variant: {variant}

¿Todo correcto?
```

### 3.7 Generar DESIGN.md canónico (v5.31.0 · sistema: US-49 · UC-4901)

Materializar el `DESIGN.md` canónico — formato oficial de Google
(github.com/google-labs-code/design.md) — que Stitch recibe como sistema en
cada generación. Sin esto, las pantallas tienden a derivar visualmente entre sí.

**Si el proyecto tiene tokens del sistema** (`design-system.tokens.json`), el
DESIGN.md sale solo de ellos: el Brand Kit y el arquetipo no se leen. Buscar el
fichero en `doc/design/`, `src/styles/tokens/`, `apps/web/src/styles/tokens/`,
`web/src/styles/tokens/`, `packages/tokens/dist/` o la raíz. El MCP es remoto,
así que se envía el contenido (pasar solo lo que exista):

```
generate_design_md_tool(
  project="{project-slug}",
  project_name="{Nombre Visible}",
  system_tokens_content=<design-system.tokens.json>,
  system_tokens_path="<ruta relativa del fichero>",
  brand_kit_content=<doc/brand/brand_kit/SKILL.md>,  # el que escribe el Paso 2.4
  veg_content=<VEG si ya existe>,
  app_prd_content=<doc/app/app_prd.md>,
  app_spec_content=<doc/app/app_spec.md>,
  archetype_override=None  # solo sin tokens: corporate|startup|creative|consumer|gen_z|gov
)
```

Escribir `design_md_content` en `suggested_relpath` (`doc/design/DESIGN.md`):
- YAML front-matter con `colors`, `typography`, `rounded`, `spacing`, `components` (hex o referencias a token — nunca nombres de color) y la vista Material 3 que Stitch parsea
- Body Markdown con secciones `Overview`, `Colors`, `Typography`, `Layout`, `Elevation & Depth`, `Shapes`, `Components`, `Do's and Don'ts`

Según la respuesta:
- `system_tokens.found == true` → `values_outside_system` tiene que venir vacío
  (si no, parar y mostrar la lista). Mostrar `warnings` si los hay.
- `notice` (`SYSTEM_TOKENS_MISSING`) → mostrar `notice.message` al usuario: explica
  cómo adoptar los tokens y enlaza la guía. El DESIGN.md sale del Brand Kit y, lo
  que falte, del arquetipo VEG más cercano (default `startup`).
- `SYSTEM_TOKENS_INVALID` → parar: los tokens existen pero están rotos; el mensaje
  dice qué falta. No generar desde el Brand Kit.

Inmediatamente después, dar el DESIGN.md a Stitch (contrato `native_v2`):

```
stitch_upload_design_md(project, stitch_project_id, design_md_content)
stitch_create_design_system_from_design_md(project, stitch_project_id,
  screen_instance_id, source_screen, device_type)
```

Si el proyecto Stitch ya tiene Design System, actualizarlo con
`stitch_update_design_system(..., theme=material3.theme)`. Con Claude Design, la
publicación del Paso 2.9.3 deja el sistema (tokens y componentes) listo para el lienzo. En los dos casos
**lo que generen son candidatos** (`design_role: "candidate"`): nunca fuente de
producción.

### 3.8 Confirmar DESIGN.md

```
DESIGN.md canónico generado:
├── Path: doc/design/DESIGN.md
├── Signature: {sha256_first_8}
├── Fuente: {tokens del sistema <ruta> (versión N) | Brand Kit | arquetipo <id>}
├── Valores fuera del sistema: {0 | lista}
├── Secciones presentes: {sections_list}
└── Design System en Stitch: {stitch_project_id} ({creado | actualizado})

A partir de ahora, /plan y /implement leerán este DESIGN.md como fuente
de verdad visual. Si cambian los tokens (o el Brand Kit, sin tokens), vuelve a
correr este skill o `generate_design_md_tool` para regenerarlo (idempotente).
```

---
