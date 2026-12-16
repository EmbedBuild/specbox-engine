# /plan · Diseños: Pasos 5.5 y 6

> Referencia de `/plan` (US-158 · UC-15803). Solo con pantallas. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 5.5: Stitch Autopilot — Pre-check (v5.31.0+)

> Solo si el plan tiene pantallas (saltar Paso 6 si es feature backend-only).
> Este paso prepara el pipeline v2 (DESIGN.md canónico + cuota observada)
> para que la generación del Paso 6 sea fiable y trazable.

### 5.5.1 Generar DESIGN.md desde el sistema (US-49 · UC-4901)

DESIGN.md (formato oficial Google: github.com/google-labs-code/design.md) es lo
que Stitch recibe como sistema en cada generación. Si el proyecto tiene **tokens
del sistema** (`design-system.tokens.json`), el DESIGN.md sale solo de ellos; el
Brand Kit y el arquetipo no se leen. Se regenera en cada `/plan` con pantallas
(es idempotente) y siempre en modo contenido: el MCP es remoto y no ve el disco
del proyecto.

1. Buscar los tokens del sistema: el primer `design-system.tokens.json` en
   `doc/design/`, `src/styles/tokens/`, `apps/web/src/styles/tokens/`,
   `web/src/styles/tokens/`, `packages/tokens/dist/` o la raíz del repo.
2. Leer también, si existen: el brand kit (`doc/brand/brand_kit/SKILL.md`, el que escribe
   `/visual-setup`, o `doc/brand/brand_kit.md` en proyectos antiguos), el VEG activo y
   `doc/app/app_prd.md` / `doc/app/app_spec.md`.
3. Llamar (pasar solo los contenidos que existan):

```
generate_design_md_tool(
  project="{project_slug}",
  system_tokens_content=<design-system.tokens.json>,
  system_tokens_path="<ruta relativa del fichero>",
  brand_kit_content=<brand kit>,
  veg_content=<VEG activo>,
  app_prd_content=<app_prd.md>,
  app_spec_content=<app_spec.md>
)
```

4. Escribir `design_md_content` en `suggested_relpath` (`doc/design/DESIGN.md`).
5. Según la respuesta:

```
├── system_tokens.found == true
│     └── values_outside_system tiene que venir vacío. Si no, PARAR y mostrar
│         la lista: el DESIGN.md contiene valores que no son del sistema.
│         Mostrar también `warnings` (p. ej. una fuente que Stitch no ofrece).
├── notice.code == "SYSTEM_TOKENS_MISSING"
│     └── Mostrar notice.message al usuario (incluye el enlace a la guía) y seguir:
│         la fuente es el Brand Kit o el arquetipo. Si tampoco hay Brand Kit,
│         avisar del riesgo de deriva y preguntar si continuar; abortar el
│         Paso 6 si no.
└── code == "SYSTEM_TOKENS_INVALID"
      └── PARAR: los tokens existen pero están rotos. Mostrar el mensaje (dice
          qué falta). No generar desde el Brand Kit.
```

6. Completar la sección «Fuente de diseño» del plan guardado con `system_tokens`
   (ruta, nombre y versión) o con el aviso.

### 5.5.2 Dar el sistema a Stitch

En un proyecto Canvas (`stitch.projectType: "canvas"`) este paso no se hace: el sistema es el
fichero `DESIGN.md` del proyecto de Stitch y lo deja al día la orden de 6.0c antes de cada encargo.

En los demás, si hay `stitch.projectId`, Stitch recibe el DESIGN.md recién generado. Con el
contrato `native_v2` (el de siempre desde v6.4.0):

```
stitch_upload_design_md(project, stitch_project_id, design_md_content)
  → screen_instance {id, sourceScreen}
stitch_create_design_system_from_design_md(project, stitch_project_id,
  screen_instance_id=id, source_screen=sourceScreen, device_type)
```

Si el proyecto Stitch ya tenía un Design System (`stitch_list_design_systems`),
actualizarlo en lugar de crear otro: `stitch_update_design_system(...,
theme=material3.theme)` con el `material3` de la respuesta del 5.5.1.

Con el Design System aplicado, `stitch_generate_screen_v2` quita del prompt los
colores, fuentes y radios: los pone Stitch desde el sistema. Con el contrato
legado `inline_prefix_v1`, pasar `design_md_content` en cada
`stitch_generate_screen_v2`.

---

## Paso 6: Generar Diseños en Google Stitch (vía MCP)

> Esta sección genera diseños HTML automáticamente usando el MCP de Stitch.
> No se copia ni se pega a mano: Claude ejecuta la generación.
> Si la UC o el plan tiene pantallas, los diseños se generan aquí.
> /implement bloqueará la implementación si no existen diseños (Paso 0.5d).

### Quién diseña esta feature (US-168 · UC-16802)

Con pantallas, lo primero es saber qué proveedor le toca a la feature:

```bash
node .claude/skills/design-review/scripts/stitch.mjs proveedor --feature {feature}
```

| Respuesta | Sigue en |
|---|---|
| `proveedor: "claude_design"` | 6.0b |
| `proveedor: "stitch"`, `canvas: true` | 6.0c |
| `proveedor: "stitch"`, `canvas: false` | 6.0a, la API antigua de Stitch |

`motivo` dice de dónde sale: el registro de la feature (`stitch.json`), su lienzo de Claude Design o el
primero de `veg.providers`. Cambiar una feature de proveedor es una migración, no un ajuste de `/plan`.
Cuando 6.0b dice «se sigue con Stitch» y el proyecto es Canvas, se sigue en 6.0c.

En una feature ya migrada a Stitch, las pantallas nuevas van por 6.0c, sin meter en `<pantallas.json>` las
migradas (`origen: "claude_design"` en `stitch.json`): esas se corrigen con `stitch.mjs corregir`.

### 6.0a Stitch Config Gate (si hay pantallas)

```
¿El plan tiene pantallas/screens definidos?
├── NO → Saltar Paso 6 completamente (UC sin UI)
└── SI → Verificar config Stitch:
    │
    ¿Existe stitch.projectId en configuración?
    ├── SI → Continuar con 6.0 (detección normal)
    └── NO → preguntar al usuario, sin saltarse el paso en silencio:
        "El plan requiere {N} pantallas pero no hay config Stitch.
         Opciones:
         a) Configurar Stitch ahora (necesito projectId)
         b) Marcar diseños como PENDING (bloquea /implement)
         c) Generar diseños manualmente en doc/design/{feature}/

         ¿Qué prefieres?"
        │
        ├── a) → Obtener projectId → Continuar con 6.0
        ├── b) → Registrar en plan: stitch_designs: PENDING
        │        Crear doc/design/{feature}/ vacío
        │        Continuar sin generar
        └── c) → Registrar en plan: stitch_designs: MANUAL
                 Crear doc/design/{feature}/ vacío
                 Continuar sin generar
```

### 6.0b Lienzo de Claude Design (US-92 · UC-9201 — si `veg.providers` incluye `claude_design`)

> Con Claude Design, cada feature tiene **un lienzo**: un Artifact del tipo **Design**, con dos
> artboards por pantalla (1440 y 390) y el sistema de diseño del proyecto instalado. El lienzo se
> hace con la herramienta `Artifact`, igual que `/design`. **El lienzo solo instala un sistema
> publicado como Artifact del tipo Design System**, el que deja `/visual-setup` 2.9.3
> (`doc/research/claude-design-import/sistema-instalable.md`). Lo que se dibuja es un **candidato**
> (D18).

```
¿veg.providers incluye "claude_design"?
├── NO → omitir 6.0b (seguir con Stitch según 6.0a)
└── SI → 1. Precondiciones. Si falta una, se dice CUÁL y se sigue con Stitch (6.0a), sin fallar:
         - la herramienta Artifact en esta sesión
           → «Esta sesión no tiene la herramienta Artifact (Claude Code 2.1.265 o posterior)»
         - la plantilla Design: Artifact list con scope "types" incluye «Design»
           → «La plantilla Design no está disponible para esta cuenta»
         - sesión de claude.ai: la creación del lienzo (paso 3) falla por autorización
           → «No hay sesión de claude.ai en esta máquina: inicia sesión y vuelve a /plan»
         - el sistema del proyecto: veg.claude_design.designSystem (su dirección)
           → si falta y hay design-system.tokens.json: publicarlo ahora con /visual-setup 2.9.3
           → si no hay tokens: claude_design_veg: PENDING («sin tokens del sistema») y Stitch
         Registrar en el plan: claude_design_veg: PENDING (motivo) cuando no se use el lienzo.
```

2. **Brief y dirección de cada pantalla** (6.1): `/design-review brief` y `direction`. **Sin brief no
   hay artboard**: cada artboard parte de su brief (usuario, las tres preguntas y datos reales) y lo
   que falta va como `[DATO REAL: …]`.
3. **Un lienzo por feature.** Si `doc/design/{feature}/claude-design.json` ya tiene una dirección, se
   usa ese lienzo: se revisa, nunca se crea otro. Si no, una llamada a `Artifact` con el `type_url` del
   tipo Design (de `list` con `scope: "types"`), `title` = la feature y `auto_open:
   "after_first_write"`, sin ficheros. La respuesta trae la dirección y la guía del tipo: síguela para
   los ficheros.
4. **Esqueleto** en una carpeta del scratchpad:

   ```bash
   node .claude/skills/design-review/scripts/canvas.mjs scaffold --feature {feature} --title "{feature}" \
     --url <lienzo> --screens <pantallas.json> --root <scratch>/lienzo \
     --ds-url <veg.claude_design.designSystem> --ds-namespace <Ns> --ds-version <versión> \
     --ds-files tokens.json,tokens.css,components/bundle.css[,components/bundle.js]
   ```

   - `<pantallas.json>`: `[{"slug", "titulo", "ucs": [...], "brief": "doc/design/{feature}/{pantalla}.brief.md"}]`,
     una entrada por pantalla de las UC.
   - El namespace y los ficheros salen de «Consuming this system» del README del sistema; la versión,
     de `Artifact list` con `scope: "files"`.

   El script escribe `project/canvas.json`:
   - dos artboards por pantalla, a 1440 y 390 (el de escritorio de la primera es `Main.dc.html`);
   - un título por fila y una nota con las tres preguntas del brief;
   - el registro del sistema.

   Devuelve la `cabecera` de cada artboard y las `copias_del_sistema`, y apunta en
   `doc/design/{feature}/claude-design.json` qué pantalla y qué UC son de cada artboard.
5. **Artboards**, según la guía del tipo:
   - La primera llamada lleva `canvas.json`, `Main.dc.html` y las `copias_del_sistema`, entradas
     `{artifact, path}` que copia el servidor. Después, un artboard por llamada.
   - Cada artboard abre con la `cabecera`. Pinta con `var(--token)` y las clases de los estilos de
     texto del sistema, **sin declarar variables**.
   - Si el sistema publica componentes (`window.<Ns>`), monta los reales con
     `<x-import component-from-global-scope="<Ns>.<Comp>">`; nunca imitaciones.
   - El artboard de 390 puede montar la página fluida de 1440 con `<dc-import>`: es la misma pantalla
     a otro ancho, no una copia.
6. **Anotar en el plan** («Fuente de diseño»): la dirección del lienzo y, por pantalla, sus dos
   artboards.
7. **Medición**: 6.4b, sobre la copia congelada del lienzo.

### 6.0c Pantallas con el agente de Stitch (proyecto Canvas · US-168 · UC-16802)

> Cada pantalla la dibuja el agente de Stitch, con el cupo de la cuenta de Google y el modelo que Stitch
> tenga por defecto: el encargo nunca fija uno. Una conversación por feature. El HTML va de Stitch al
> disco; **no se lee ni se pega en esta conversación**. Lo que se dibuja es un **candidato** (D18).
> Los pasos 6.0, 6.2, 6.3 y 6.4 son de la API antigua y aquí no se hacen.

1. **Precondición.** `node .claude/skills/design-review/scripts/stitch.mjs comprobar`. Si sale con 2, se
   enseñan `motivo` y la `orden` exacta, que lanza la persona, y se repite. Si no puede ser ahora,
   `stitch_designs: PENDING` en el plan, con el motivo. No se cae a la API antigua: no abre los proyectos
   Canvas.
2. **DESIGN.md** al día (5.5.1).
3. **Brief y dirección de cada pantalla** (6.1). Sin los dos no hay encargo.
4. **`<pantallas.json>`** en el scratchpad, una entrada por pantalla de las UC:

   ```json
   [{"slug": "resumen", "titulo": "Resumen", "ucs": ["UC-XXX"],
     "brief": "doc/design/{feature}/resumen.brief.md",
     "direccion": "doc/design/{feature}/resumen.direction.md", "opcion": "B · Mesa"}]
   ```

   `opcion` es la opción elegida de la dirección, si tiene varias.
5. **Encargar**, en segundo plano: cada pantalla tarda entre 2 y 5 minutos.

   ```bash
   node .claude/skills/design-review/scripts/stitch.mjs encargo --feature {feature} \
     --screens <pantallas.json> --design-md doc/design/DESIGN.md
   ```

   Hace las pantallas una a una y apunta cada paso en `doc/design/{feature}/stitch.json`. Por pantalla deja:
   - la **vista**, `{pantalla}.html` y `{pantalla}-390.html`: autocontenida y con el banner de candidata;
   - la copia tal cual de Stitch, en `stitch/`;
   - sus dos marcos en el lienzo, a 1440 y a 390.

   Antes de cada encargo pone el DESIGN.md y después comprueba que el agente no lo ha cambiado. Si el turno
   se pasa de tiempo no lo reenvía: espera y recoge lo que el agente guardó.
6. **Según la salida:**

   | Salida | Qué hacer |
   |---|---|
   | 0 | Seguir en el punto 7 |
   | 1 | Enseñar `pendientes` con su motivo o, si no hay resumen, el error. Repetir la misma orden: las hechas no se vuelven a encargar, y un turno que siga en Stitch se espera |
   | 2 | Falta la herramienta o la sesión: enseñar `motivo` y `orden` |
   | 3 | Stitch no admite más encargos ahora, por ritmo o por cupo. Decir qué pantallas faltan y parar; la misma orden retoma donde quedó. Mientras falte alguna, `stitch_designs: PENDING` |

7. **Anotar en el plan** («Fuente de diseño»): el enlace del proyecto y, por pantalla, su fichero y sus marcos.
8. **Medir**: 6.4b, con lo suyo de Canvas.

### 6.0 Detectar Proyecto Stitch

> Solo la API antigua (6.0a). Un proyecto Canvas va por 6.0c.

1. Buscar `stitch.projectId` en `.claude/settings.local.json` del proyecto
2. Si no existe, buscar en `~/.claude/settings.local.json` (global)
3. Si no se encuentra → preguntar al usuario o usar `mcp__stitch__list_projects`
4. **La clave no pasa por la conversación (UC-11301).** El ayudante de cabeceras de SpecBox la
   envía en cada petición al MCP (`X-Stitch-Api-Key`), como el token del board, desde
   `stitch.apiKey` del `.claude/settings.local.json` del proyecto o desde `STITCH_API_KEY`. No
   leas su valor ni lo pases a una tool: comprueba solo que existe, sin imprimirlo,
   `node -e 'const s=require("./.claude/settings.local.json");console.log(Boolean(s.stitch?.apiKey))'`.
   - Si no existe, pide a la persona que la ponga ella en `stitch.apiKey` (o que exporte
     `STITCH_API_KEY`) y reconecte el MCP con `/mcp`; que no la pegue en el chat.
   - Si una tool `stitch_*` responde «not configured», el ayudante instalado está desactualizado:
     actualizar la extensión SpecBox (o `npx specbox@latest login`) y reconectar con `/mcp`.
   - `stitch_set_api_key` está obsoleta: solo para un cliente sin ayudante (el conector de
     claude.ai) y avisando de que la clave quedará en la conversación.

**Configuración en settings:**
```json
{
  "stitch": {
    "projectId": "10448117637612065749",
    "deviceType": "DESKTOP",
    "modelId": "GEMINI_3_8_FLASH"
  }
}
```

### 6.1 Determinar pantallas a generar

Del análisis del PRD (Paso 2), identificar las pantallas únicas necesarias.

**Regla de decisión:**

| Situación | ¿Generar en Stitch? |
|-----------|:-------------------:|
| Feature con pantallas nuevas | Si |
| Feature solo backend/lógica | No (saltar Paso 6) |
| Modificación menor de UI existente | No |
| Nuevo flujo o experiencia de usuario | Si |

Para cada pantalla, definir:
- **Nombre**: Título descriptivo (ej: "Staff Management - Main View")
- **Brief y dirección (US-90)**: `doc/design/{feature}/{pantalla}.brief.md` y
  `{pantalla}.direction.md`, escritos por `/design-review brief <pantalla>` y
  `/design-review direction <pantalla>`. **Sin brief no se construye el prompt**: si falta,
  ejecutar esos dos subcomandos antes de 6.2.
- **Prompt**: Descripción detallada para Stitch
- **Device**: DESKTOP o MOBILE (según proyecto)

### 6.2 Construir prompts por pantalla

> Los prompts van en Light Mode: el modo oscuro se hace en el código, con los tokens.

**El prompt sale del brief y de la dirección (US-90):**
- La descripción funcional, los datos reales y los estados salen del brief.
- El bloque «Visual Direction» de la dirección va **antes** del prompt (formato en
  `.claude/skills/design-review/reference/direction.md`). En la prueba UC-9001, ese bloque subió el
  candidato de Stitch de 5,5 a 12 sobre 40.
- Con un Design System aplicado en Stitch, el bloque no lleva colores, fuentes ni radios.

Cada prompt DEBE incluir:

1. **Contexto del Design System** (colores, tipografía, estilos del proyecto)
2. **Descripción funcional** de la pantalla
3. **Componentes requeridos** (del análisis UI del Paso 2)
4. **Estados** (loaded, empty, loading, error)
5. **Layout** (desktop-first o mobile-first)
6. **Iconos** (Material Symbols)

**Template de prompt por pantalla:**

> **El prompt no inventa valores de diseño.** Con Design System aplicado (5.5.2),
> no se escriben colores, fuentes ni radios: los pone Stitch desde el sistema.
> Sin él, se copian del DESIGN.md generado en 5.5.1; nunca se escriben de memoria.

```
Design a [screen description] for [App Name].

Design System:
- Theme: Light Mode
- Use the project's design system applied in this Stitch project
  (sin Design System aplicado: colores, fuente, radio y sombra copiados del DESIGN.md)

Screen: [Nombre de la pantalla]

[Descripcion detallada de que muestra la pantalla, que elementos tiene,
que acciones puede hacer el usuario, que datos se muestran]

Components:
- [Lista de componentes del analisis UI]

States to show:
- Loaded state with sample data
- Empty state with illustration + CTA
- [Loading state if complex]

Layout: Desktop (1280px wide)
Icons: Material Symbols
```

**Si hay VEG activo (Paso 2.5b), ENRIQUECER el prompt con directivas visuales:**

```
Design a [screen description] for [App Name].

Design System:
- Theme: Light Mode
- Use the project's design system applied in this Stitch project

Visual Direction (from VEG - {target_name}):
- Density: {density}, Whitespace: {whitespace}
- Visual hierarchy: {style}, CTA prominence: {prominence}
- Typography: headings {weight}, body {spacing}, hero {scale}
- Section separation: {separation_style}
- Mood: {mood} — this should FEEL {JTBD emocional}
- Data presentation: {data_style}

Image Placeholders (generate with placeholder boxes):
- Hero: [{type}] {brief description of what the image should convey}
- Section 2: [{type}] {description}
- (mark each with [IMAGE: {id}] for later replacement)

Screen: [Nombre de la pantalla]
[Descripcion funcional]

Components:
- [Lista de componentes]

States to show:
- Loaded state with sample data
- Empty state with illustration + CTA

Layout: Desktop (1280px wide)
Icons: Material Symbols
```

### 6.3 Ejecutar generación en Stitch (pipeline v2 — v5.31.0+)

**Importante**: a partir de v5.31.0 NO se usa `mcp__stitch__generate_screen_from_text`
directamente. Las llamadas pasan por el pipeline v2 que añade prompt
validation, fallback chain, telemetría granular, y propaga el DESIGN.md
canónico como contexto persistente.

#### 6.3.1 Validar prompt antes de generar

Para cada pantalla, validar el prompt construido en 6.2:

```
validate_stitch_prompt(
  project="{project_slug}",
  prompt="{prompt construido}",
  mode="warn",
  project_root="{absolute_path}"
)
# MCP remoto (UC-8604): en lugar de project_root, design_md_content=<doc/design/DESIGN.md>
```

Tomar acción según el resultado:

| Resultado | Acción |
|-----------|--------|
| `valid=true`, sin warnings | Continuar a 6.3.2 con el prompt original |
| `valid=true`, con warnings | Mostrar warnings al usuario; usar `normalized_prompt` (color-substitutions ya resueltas) y continuar |
| `requires_split=true` | Avisar: "El prompt mezcla layout + componentes. Voy a dividirlo en {N} llamadas: layout primero, componentes después." Iterar 6.3.2 una vez por cada `split_prompts[i]` |
| `valid=false` (modo strict) | Pedir al usuario revisar el prompt antes de seguir |

#### 6.3.2 Generar con fallback chain

```
stitch_generate_screen_v2(
  project="{project_slug}",
  stitch_project_id="{stitch.projectId}",
  prompt="{normalized_prompt o split_prompt[i]}",
  device_type="{stitch.deviceType}",       // DESKTOP por defecto
  model_id="{stitch.modelId}",             // GEMINI_3_8_FLASH por defecto (calidad-first)
  baseline_screen_id=null,                 // null en primera generación; ver 6.3.3
  max_total_attempts=3
)
```

La respuesta trae `design_role: "candidate"`, `design_role_note` y `html_banner`:
la pantalla es un **candidato** para decidir disposición y flujo, nunca fuente de
producción. Decirlo así al presentarla al usuario.

**Reglas de ejecución:**
- Generar UNA pantalla a la vez (la tool tarda minutos por pantalla en PRO).
- **NO reintentar manualmente si falla**: el pipeline v2 ya aplica
  `edit_baseline → variants_refine → regenerate` automáticamente. Si la
  respuesta es `outcome: "failed"`, presentar el campo `attempts[]` al usuario
  y preguntar qué hacer (ajustar prompt, omitir pantalla, etc.).
- Si `outcome: "ok_degraded"` (Flash safety net), avisar al usuario: la
  pantalla salió en Flash y debería regenerarse manualmente con PRO cuando
  la cuota se reinicie. La respuesta incluye `degraded_reason`.
- Si `output_components` o sugerencias del result, presentarlas al usuario
  igual que antes.

#### 6.3.3 Pasada incremental (cuando aplica)

Si una pantalla tiene una versión previa (ej. usuario quiere refinar),
pasar el `screen_id` previo como `baseline_screen_id` para que el pipeline
priorice `edit_baseline` sobre regenerar from scratch — preserva trabajo
parcial y consume menos cuota.

#### 6.3.4 Confirmación entre pantallas

- Presentar el resultado de la pantalla generada al usuario, **junto al veredicto medido de
  6.4b** (veredicto y hallazgos principales).
- Esperar confirmación antes de la siguiente pantalla. En autopilot, el veredicto no detiene el
  plan (ver 6.4b).

### 6.4 Obtener y guardar HTML

Para cada pantalla generada:

1. Obtener el HTML completo con `stitch_fetch_screen_code(project, stitch_project_id, screen_id)`:
   el HTML viene en `result.html` (el engine lo pide a la tool `download_file` de Stitch con
   el `htmlCode.name` de `get_screen`; la captura, con `stitch_fetch_screen_image`, en
   `result.image_base64`)
2. Guardar en `doc/design/{feature}/{screen_name}.html` con el `html_banner` de la
   respuesta como **primera línea**: el fichero queda marcado como diseño candidato
   (`specbox:design-role=candidate`) y nadie lo toma por fuente de producción
3. Crear carpeta `doc/design/{feature}/` si no existe

Los diseños de Claude Design llegan con `/design-review import <feature> <artboard…>` (US-92 ·
UC-9202). Por cada artboard aprobado deja:
- su fuente (`canvas/<artboard>.dc.html`);
- su **vista congelada** (`<artboard>.html`), que es HTML sin el motor del lienzo, con el banner de
  candidato y su origen (lienzo, versión y artboard) en la primera línea;
- la vista del lienzo (`canvas.html`);
- el manifiesto (`claude-design.json`).

Si el lienzo no cambió, no escribe nada. Detalle en `.claude/skills/design-review/reference/canvas.md`.

### 6.4b Medir el candidato antes de darlo por bueno (US-90 · UC-9004; sin revisor desde UC-14903)

> **Por qué.** En la prueba UC-9001, los candidatos de Stitch sacaron 5,5 y 12 sobre 40: solo
> escritorio, datos del brief alterados y tells. Un candidato no se guarda sin pasar por aquí.
>
> **Solo lo medido (UC-14903, 6.53.0).** El revisor aislado se retiró: costaba más llamadas de las que
> ahorraba. El candidato pasa por `verify` y su veredicto sale de `verdict.mjs --solo-medidas`; el
> juicio visual de lo que no se mide lo hace la persona que aprueba el diseño.
>
> **Alcance.** Toda pantalla de Stitch y todo artboard de un lienzo de Claude Design (US-92 · UC-9201).
> El lienzo no se abre ni se captura: se mide la **copia congelada**. `/design-review import`
> (UC-9202), con `--out <scratch>/critica`, todos los artboards de la feature y `--states` con los
> estados del brief (vacío, carga, error…), la deja sin motor. A esa copia se le pasa `verify`.
> **Reglas:** `.claude/skills/design-review/reference/verify.md`.

**En un proyecto Canvas** (6.0c) los pasos 1 a 3 cambian en esto; el 4, el 5 y el 6 son los mismos, con el
fichero de Stitch en lugar del `screen_id`:

- **Medir** la vista, sin captura de Stitch:

  ```bash
  node .claude/skills/design-review/scripts/verify.mjs doc/design/{feature}/{pantalla}.html \
    --out doc/design/{feature}/verify --name {pantalla} --brief doc/design/{feature}/{pantalla}.brief.md \
    --sources doc/design/{feature}/{pantalla}.brief.md,doc/prd/{feature}/prd.md
  ```

  Además de los hallazgos, se miran `sistema` (colores y fuentes que no son del sistema) y
  `dato-sin-fuente` (cifras que no están en el brief ni en el PRD).
- **Una sola corrección**, en la misma conversación, si hay un hallazgo alto, un color o una fuente de
  fuera, o una cifra sin fuente. Los cambios van en un fichero, uno por línea y con su zona:

  ```bash
  node .claude/skills/design-review/scripts/stitch.mjs corregir --feature {feature} --pantalla {pantalla} \
    --cambios <cambios.md> --design-md doc/design/DESIGN.md
  ```

  Se mide otra vez con `--name {pantalla}-r1` y `--previous`. Lo que quede se anota: no hay segunda ronda.

Con la API antigua de Stitch y con el lienzo de Claude:

1. **Captura.** `stitch_fetch_screen_image(project, stitch_project_id, screen_id)` y guardar
   `result.image_base64` en `doc/design/{feature}/{screen_name}.png`.
2. **Medir.** Si el proyecto tiene Playwright, `verify` sobre el HTML de 6.4 al ancho del dispositivo
   del candidato (1440 px en DESKTOP, 390 px en MOBILE), con `--brief` para las interacciones. Sin
   Playwright no hay medición: el candidato se guarda «sin medir» y lo juzga la persona.
3. **Veredicto medido.** `node .claude/skills/design-review/scripts/verdict.mjs --solo-medidas --verify
   <json> --checklist doc/design/{feature}/{screen_name}-lista.json --code doc/design/{feature}/{screen_name}.html`
   (la lista sale de `checklist.mjs list <brief>`).
   - **Approve** o **Needs changes:** seguir; los hallazgos quedan anotados.
   - **Block** (un hallazgo alto: falla un punto esencial medido, como el desbordamiento): **una sola**
     edición con `stitch_edit_screen(project, stitch_project_id, screen_id, prompt=<los hallazgos, uno
     por línea con su zona>)`, sin pedir datos que el brief no da. Se vuelve a medir y **se conserva la
     versión con menos hallazgos**, que queda en `{screen_name}.html`; la otra, con su `screen_id`, se
     anota. Si sigue en «Block», en modo interactivo se propone regenerar; en autopilot se avisa.
4. **Guardar la medición junto al diseño**: `doc/design/{feature}/{screen_name}.review.md`, con la
   línea del veredicto medido, los hallazgos y, si hubo edición, el antes y el después.
5. **Anotar en el plan** de la feature la tabla «Revisión de candidatos»:

   | Pantalla | Screen ID conservado | Veredicto medido | Hallazgos | Edición (antes → después) |
   |---|---|---|---|---|

6. **Autopilot.** El veredicto **avisa y no detiene el plan** (modo `warn`): queda en la tabla del
   paso 5 y en el resumen final. Un «Block» se lista además como pendiente de decisión del usuario.

### 6.5 Registrar prompts usados

Guardar los prompts en `doc/design/{feature}/{feature}_stitch_prompts.md` para trazabilidad:

```markdown
# Stitch Prompts - {Feature Name}

> Generado automáticamente por /plan
> Proyecto Stitch: {projectId}
> Fecha: {fecha}

## Screen 1: {nombre}
**Screen ID**: {screenId}
**Prompt**:
{prompt usado}

## Screen 2: {nombre}
**Screen ID**: {screenId}
**Prompt**:
{prompt usado}
```

### 6.6 Preguntar si continuar con más pantallas

Después de cada pantalla generada, preguntar:
- "¿Quieres generar la siguiente pantalla: [nombre]?"
- "¿Quieres ajustar el prompt antes de generar?"
- "¿Saltamos el diseño y pasamos a implementación?"

### 6.7 Multi-pantalla con batching (cuando aplica — v5.31.0+)

> Solo aplica si el plan tiene **>5 pantallas relacionadas** que comparten un
> mismo flujo o área funcional (ej. dashboard con varias vistas, marketplace
> con landing + listing + detalle + cart + checkout). Si las pantallas son
> independientes, mantén el flujo serial 6.3.

Stitch's `build_site` tiene un límite duro de ~5 pantallas conectadas por
llamada. Para superar ese techo sin romper consistencia visual, usar:

```
stitch_build_site_batched_v2(
  project="{project_slug}",
  stitch_project_id="{stitch.projectId}",
  screens=[
    {"name": "landing", "prompt": "{prompt validado}", "route": "/", "order": 1, "group": "public"},
    {"name": "listing", "prompt": "{prompt validado}", "route": "/marketplace", "order": 2, "group": "public"},
    {"name": "detail",  "prompt": "{prompt validado}", "route": "/marketplace/:id", "order": 3, "group": "public"},
    {"name": "cart",    "prompt": "{prompt validado}", "route": "/cart", "order": 4, "group": "checkout"},
    {"name": "checkout","prompt": "{prompt validado}", "route": "/checkout", "order": 5, "group": "checkout"},
    {"name": "confirm", "prompt": "{prompt validado}", "route": "/confirm", "order": 6, "group": "checkout"},
    ...
  ],
  batch_size=4,
  apply_unified_theme_pass=true,
  unified_theme_prompt=null   // null usa el default referenciando DESIGN.md
)
```

**Reglas:**
- Validar **cada** prompt con `validate_stitch_prompt` antes de incluirlo
  en `screens[]` (mismo flujo que 6.3.1).
- Particionado automático prioriza `group` explícito → prefijo de `route`
  → chunks por `order`. Si quieres control fino, asigna `group`.
- `apply_unified_theme_pass=true` (default) ejecuta una pasada final de
  `edit_screens` por pantalla que homogeniza header/nav/footer/buttons
  contra DESIGN.md. Sin esta pasada, batches distintos pueden divergir.
- El response devuelve `batches[]` con duración y status por batch +
  `unified_pass[]` con el resultado de la pasada final + flags
  `total_screens`, `total_batches`, `unified_pass_applied`.
- Para descargar el HTML de cada pantalla generada por el batched build,
  seguir usando `mcp__stitch__get_screen` (Paso 6.4) screen-by-screen.
- Cada pantalla del lote, una vez descargada, pasa por la medición de 6.4b como cualquier otra
  (con su brief y, como mucho, una edición si mide un hallazgo alto). El lote no se da por bueno en bloque.

---
