# /implement · Diseño: puertas del Paso 0, Pasos 3, 3.5 y 4

> Referencia de `/implement` (US-158 · UC-15802). Solo si la UC o el plan tienen pantallas: las puertas,
> antes de crear la rama; los Pasos 3 a 4, antes de las fases. Movido del núcleo en la 6.58.2;
> `correspondencia.md` dice dónde estaba cada paso.

## Puertas de diseño del Paso 0 (antes de la rama)

### 0.5c.vs Visual Identity Gate (si UC tiene pantallas) (BLOQUEANTE)

> **REGLA**: No se puede implementar UI sin identidad visual configurada.
> Este gate impide generar diseños genéricos que no representan la marca del producto.
> Se ejecuta ANTES del Design Gate (0.5d) porque sin brand kit los diseños carecen de sentido.

```
¿El UC/plan tiene pantallas listadas?
├── No tiene pantallas → SKIP (gate no aplica, UC sin UI)
└── Tiene pantallas → Verificar identidad visual:
    │
    ¿Existe doc/brand/brand_kit/SKILL.md?
    ├── SI → OK — brand kit configurado, continuar
    └── NO → Verificar mas:
        │
        ¿Existe stitch.designSystemAssetId en .claude/settings.local.json?
        ├── SI → OK — Design System configurado (brand kit parcial aceptable)
        └── NO → Verificar si el proyecto usa Stitch:
            │
            ¿Existe stitch.projectId en .claude/settings.local.json
             O existen doc/design/**/*.html?
            ├── NO → SKIP (proyecto no usa Stitch, gate no aplica)
            └── SI → ❌ BLOCKED
                "❌ BLOCKED: Visual identity not configured.
                 This project uses Stitch but has no brand kit or Design System.
                 Without visual identity, designs are generic and inconsistent.

                 Run /visual-setup first to configure:
                 - Brand Kit (colors, typography, CSS tokens)
                 - Design System in Stitch (applied automatically to every screen)
                 - VEG base (visual directives for sub-agents)
                 - Prompt template (reusable structure for Stitch generation)

                 /visual-setup takes ~5 minutes and only needs to run once per project."
                → Para aquí.
```

```bash
# Verificacion rapida
ls doc/brand/brand_kit/SKILL.md 2>/dev/null
cat .claude/settings.local.json 2>/dev/null | grep -c "designSystemAssetId"
```

**Por que este bloqueo es necesario:**
- Sin brand kit, Stitch genera con paleta y tipografia por defecto
- Los diseños resultantes no representan la marca del producto
- design-to-code hereda el estilo generico, creando deuda visual
- Cada pantalla generada sin brand kit es una pantalla que hay que rehacer
- `/visual-setup` solo se ejecuta UNA VEZ por proyecto (~5 min) y resuelve el problema permanentemente

### 0.5d Stitch Design Gate (si UC tiene pantallas) (BLOQUEANTE)

> **REGLA**: No se puede generar codigo de presentacion sin diseños Stitch previos.
> Este gate impide que el agente en modo autopilot salte el paso de diseño.

```
¿El UC/plan tiene pantallas listadas?
  pantallas = extraer campo "screens" o "pantallas" del UC/plan
  ├── pantallas vacías o no definidas → SKIP (gate no aplica, UC sin UI)
  └── pantallas definidas → Verificar diseños:
      │
      Para cada pantalla listada:
        ¿Existe doc/design/{feature}/*.html con HTML correspondiente?
        ├── SI → OK
        └── NO → Acumular en lista missing_designs[]
      │
      ¿missing_designs está vacío?
      ├── SI → OK — todos los diseños existen, continuar
      └── NO → Verificar campo stitch_designs del plan:
          │
          ¿stitch_designs == "PENDING"?
          ├── SI → ❌ BLOCKED
          │   "❌ BLOCKED: Stitch designs pending for UC-XXX.
          │    The plan has stitch_designs: PENDING — designs were not generated.
          │    Run /plan first to generate Stitch designs, or create them manually
          │    in doc/design/{feature}/ before running /implement."
          │   → Para aquí.
          └── NO (campo no existe o no es PENDING) → ❌ BLOCKED
              "❌ BLOCKED: No Stitch designs found for UC-XXX.
               Missing designs for screens: {missing_designs[]}
               Expected location: doc/design/{feature}/
               Run /plan first or generate designs manually."
              → Para aquí.
```

**Proyecto Canvas de Stitch (UC-16802).** Las vistas que deja `/plan` 6.0c (`{pantalla}.html` y
`{pantalla}-390.html`) cuentan igual que las del lienzo de Claude. Para leer el diseño al escribir el código,
mejor la copia de `stitch/`: es la misma página sin las fuentes ni las imágenes incrustadas.

**Verificacion concreta:**
```bash
# Contar HTMLs de diseño existentes para el feature
ls doc/design/${feature}/*.html 2>/dev/null | wc -l

# Si es 0 y el UC tiene pantallas → BLOCKED
```

**Por que este bloqueo es necesario:**
- Sin diseños previos, el design-to-code genera UI sin referencia visual
- El agente en autopilot inventa layouts que no fueron aprobados por el usuario
- Se pierde la trazabilidad diseño → codigo que vigila el hook `design-gate`
- El resultado es UI generica en lugar de UI intencional derivada de VEG/Stitch

### 0.5d.1 Retrofit: Enforcement progresivo para proyectos legacy

> Para proyectos con codigo UI pre-v4.2.0, el Design Gate aplica enforcement
> progresivo basado en el nivel de compliance del proyecto.

```
¿Existe baseline de design compliance?
  .quality/scripts/design-baseline.sh . → leer enforcementLevel
  │
  ├── L0 (compliance < 30%): Proyecto legacy, mucho codigo sin Stitch
  │   → Paso 0.5d se comporta como WARNING, no BLOCK
  │   → Mensaje: "⚠️ Design compliance L0: {rate}%. UC-XXX no tiene diseños.
  │     Recomendacion: ejecutar /plan para generar diseños antes de implementar.
  │     Este proyecto esta en modo retrofit — el gate no bloquea aun."
  │   → Continuar implementacion (el codigo se genera sin diseño)
  │   → la trazabilidad de diseño (design-gate) avisa como INFO, no CRITICAL
  │   → /check-designs muestra deuda de diseño acumulada
  │
  ├── L1 (compliance 30-79%): Proyecto en transicion
  │   → Paso 0.5d BLOQUEA solo si el plan es nuevo (post-v4.2.0)
  │   → Planes legacy (sin campo stitch_designs) → WARNING + continuar
  │   → Planes nuevos (con campo stitch_designs) → BLOCK si PENDING/missing
  │   → trazabilidad de diseño: CRITICAL solo en archivos nuevos del diff
  │   → Archivos existentes modificados: WARNING (no CRITICAL)
  │   → complianceRate solo puede subir (ratchet)
  │
  └── L2 (compliance >= 80%): Proyecto alineado
      → Paso 0.5d BLOQUEA siempre (comportamiento estandar)
      → trazabilidad de diseño: CRITICAL en todo archivo de presentation/pages/
      → Sin excepciones — el proyecto ya esta alineado
```

**Como migrar de L0 a L2 progresivamente:**

1. **Fase 1 (L0 → L1)**: Ejecutar `/check-designs` para ver deuda. Al implementar
   features nuevas, usar `/plan` con Stitch. Cada feature alineada sube el rate.
   Al alcanzar 30% → upgrade automatico a L1.

2. **Fase 2 (L1 → L2)**: Aprovechar cada modificacion de features existentes para
   generar diseños Stitch retroactivos. Usar `/plan feature:nombre_existente` para
   generar diseños de features legacy que se estan tocando. Al alcanzar 80% → L2.

3. **Fase 3 (L2 estable)**: Todo nuevo codigo pasa por Stitch. La deuda legacy
   restante se resuelve en sprints dedicados o cuando se toca el codigo.

## Paso 3: Generar Diseños en Stitch (si faltan)

> Solo ejecutar si el plan referencia diseños que NO existen aun.

### 3.1 Verificar HTMLs existentes

```bash
# Buscar HTMLs de diseño referenciados en el plan
ls doc/design/{feature}/*.html 2>/dev/null
```

### 3.2 Detectar configuracion Stitch

Igual que `/plan` 6.0: `stitch.projectId` en `.claude/settings.local.json` (o en el global). La
clave la envía el ayudante de cabeceras en cada petición (UC-11301): comprobar que `stitch.apiKey`
existe sin leer su valor y no llamar a `stitch_set_api_key` (obsoleta). Si no hay proyecto,
`/plan` 6.0a (Stitch Config Gate): preguntar, nunca inventarlo.

### 3.3 Generar pantallas faltantes (misma cadena que `/plan`, US-91 · UC-9103)

Las pantallas que faltan se generan **con la cadena del Paso 6 de `/plan`**, no llamando a Stitch
directamente. Esa cadena valida el prompt, lleva el DESIGN.md del proyecto como contexto y marca el
resultado como candidato (D18). Para cada pantalla del plan que no tenga HTML:

1. **Brief y dirección.** Si faltan `doc/design/{feature}/{pantalla}.brief.md` o `.direction.md`,
   ejecutar antes `/design-review brief` y `direction`: sin brief no hay diseño.
2. **Prompt** como en `/plan` 6.2 (siempre Light Mode, sin valores de diseño inventados), con el
   bloque «Visual Direction» de la dirección y, si hay VEG activo, sus directivas (abajo).
3. **Validar** con `validate_stitch_prompt` (`/plan` 6.3.1; con MCP remoto,
   `design_md_content=<doc/design/DESIGN.md>`) y actuar según su resultado: `normalized_prompt` con
   avisos, `split_prompts` si hay que dividir.
4. **Generar** con `stitch_generate_screen_v2` (`/plan` 6.3.2), una pantalla a la vez. El pipeline
   ya reintenta (`edit_baseline → variants_refine → regenerate`): no se reintenta a mano.
5. **Guardar** con `stitch_fetch_screen_code` en `doc/design/{feature}/{screen_name}.html`, con el
   `html_banner` de la respuesta como **primera línea** (`/plan` 6.4): el fichero es un candidato
   para decidir disposición y flujo, nunca fuente de producción.
6. **Medir el candidato** como en `/plan` (6.4b): `verify` y `verdict.mjs --solo-medidas`, sin
   revisor; una edición como mucho si mide un hallazgo alto, y se queda la mejor versión. En autopilot
   avisa y sigue.
7. **Registrar** el prompt en `doc/design/{feature}/{feature}_stitch_prompts.md` (`/plan` 6.5).

**Prohibido aquí:** `mcp__stitch__generate_screen_from_text` y `mcp__stitch__get_screen`
directos. Se saltan la validación del prompt, el DESIGN.md y la marca de candidato.

**Si hay VEG activo**: Enriquecer cada prompt Stitch con las directivas del Pilar 3 (Diseno):

```
Visual Direction (from VEG - {target_name}):
- Density: {density}, Whitespace: {whitespace}
- Visual hierarchy: {style}, CTA prominence: {prominence}
- Typography: headings {weight}, body {spacing}, hero {scale}
- Section separation: {separation_style}
- Mood: {mood} — this should FEEL {JTBD emocional}
- Data presentation: {data_style}

Image Placeholders (generate with placeholder boxes):
- Hero: [{type}] {description from VEG Pilar 1}
- (mark each with [IMAGE: {id}] for later replacement)
```

**Reglas:**
- Una pantalla a la vez (la API tarda minutos)
- NO preguntar entre pantallas (modo autopilot) — generar todas las que falten
- Si una pantalla sale con `outcome: "failed"`, registrar sus `attempts[]` y continuar con las
  demas; con `ok_degraded`, avisar de que salio en Flash

---

## Paso 3.5: Generar Imagenes con MCP (si hay VEG activo)

> Prerequisito: VEG activo con prompts de imagen definidos (Pilar 1).
> Si el MCP de imagenes no esta configurado → registrar prompts pendientes y continuar.

### 3.5.0 Advertencia de costes

Antes de generar imágenes, informa al usuario del coste:

```
📷 VEG Image Generation — {N} imagenes
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Provider configurado: {primary} ({fallback} como fallback)

Coste estimado:
  • Canva (Pro/Premium): €0 adicional (incluido en suscripcion)
  • Freepik (Mystic): Segun plan contratado
  • OpenAI GPT-Image-1: ~$0.02-0.19/imagen → total ~${min}-${max}
  • Gemini Imagen 4: ~$0.02-0.06/imagen → total ~${min}-${max}

¿Continuar con la generacion de imagenes? (s/n/skip)
  s = generar imagenes con MCP
  n = cancelar VEG imagenes completamente
  skip = documentar prompts para generacion manual posterior
```

Si el provider es `canva` y el usuario tiene suscripcion activa, el coste es €0 — mencionar explicitamente.
Si el usuario elige `skip` o `n` → saltar a Paso 3.5.4 (registrar prompts pendientes).

### 3.5.1 Verificar MCP de imagenes (Health Check)

**No basta con leer la config — hay que probar que el MCP responde.**

1. Leer `veg.image_provider` de `.claude/settings.local.json`
2. Determinar el provider a usar:
   - Si `primary: "canva"` → intentar Canva MCP
   - Si `primary: "freepik"` → intentar Freepik MCP
   - Si `primary: "lansespirit"` → intentar lansespirit MCP
3. **Health check obligatorio** — intentar una operacion trivial:
   - Canva: llamar `mcp__canva__search-designs` con query trivial (ej: "test")
   - Freepik: llamar `mcp__freepik__check_status` o `mcp__freepik__search_resources` con query trivial
   - lansespirit: llamar `mcp__image-gen__generate_image` con un prompt de test minimo
   - Si la llamada retorna "tool not found" o error de conexion → MCP no instalado
4. **Decision:**
   ```
   Health check OK?
   ├── SI → Continuar con generacion
   ├── NO (tool not found) → MCP no instalado
   │   ├── Informar: "El MCP '{provider}' no esta configurado en este entorno.
   │   │   Para configurarlo, anadir a .vscode/mcp.json o .claude/settings.json:"
   │   │   {mostrar bloque JSON de configuracion del provider}
   │   │
   │   │   Canva: Solo necesita suscripcion Pro/Premium. Auth via OAuth (browser popup).
   │   │   Freepik: Necesita FREEPIK_API_KEY con plan activo.
   │   │   lansespirit: Necesita OPENAI_API_KEY y/o GOOGLE_API_KEY con billing activo.
   │   └── Saltar a Paso 3.5.4 (registrar prompts pendientes)
   ├── NO (auth error / 401 / 403) → Sesion expirada o suscripcion inactiva
   │   ├── Canva: "La sesion OAuth de Canva expiro. Reconectar en el navegador."
   │   ├── Otros: "Verificar que la API key es valida y tiene creditos."
   │   └── Saltar a Paso 3.5.4
   └── NO (timeout / 500) → intentar fallback
       ├── Si hay fallback configurado → repetir health check con fallback
       └── Si no hay fallback → Paso 3.5.4
   ```

### 3.5.2 Generar imagenes

El flujo depende del provider configurado.

#### Si provider = "canva" (RECOMENDADO — €0 con suscripcion)

Para cada `[IMAGE: {id}]` identificado en los disenos Stitch:

1. Leer el prompt base del VEG para ese tipo de seccion (hero, features, etc.)
2. Contextualizar con el contenido especifico de la pantalla
3. Construir prompt para Canva `generate-design`:
   ```
   Create a {width}x{height} design: {prompt del VEG}.
   Style: {mood from Pilar 1}. Palette: {palette}. Type: {photography/illustration}.
   This is a standalone visual asset, not a presentation.
   ```
4. Llamar `mcp__canva__generate-design` con el prompt
5. Llamar `mcp__canva__export-design` para exportar como PNG
6. Guardar en: `doc/veg/{feature}/assets/{image_id}.png`
7. Registrar en: `doc/veg/{feature}/image_prompts.md`

**Dimensiones por tipo de asset:**
| Tipo | Dimensiones | Uso |
|------|------------|-----|
| Hero | 1920x1080 | Banner principal, above the fold |
| Feature illustration | 800x800 | Secciones de features |
| Background | 1920x1080 | Fondos de seccion |
| Icon/badge | 512x512 | Iconos decorativos |
| Social proof | 1200x630 | Testimonios, logos |

#### Si provider = "freepik"

Para cada `[IMAGE: {id}]`:
1. **Si stockSearchFirst = true**: buscar en stock con `search_resources`
   - Si hay match profesional → `download_resource` → usar
   - Si no → generar con `generate_image` (Mystic AI)
2. Guardar y registrar igual que arriba

#### Si provider = "lansespirit" (fallback de pago)

Para cada `[IMAGE: {id}]`:
1. Generar con `generate_image` (OpenAI GPT-Image-1 o Gemini Imagen 4)
   - Imagenes con texto legible → preferir OpenAI
   - Fotorrealismo puro → preferir Gemini Imagen 4 (mas barato)
2. Guardar y registrar igual que arriba

### 3.5.3 Reglas

- Maximo de imagenes por pantalla: `veg.image_provider.maxImagesPerScreen` (default 5)
- Prioridad: hero > feature illustrations > social proof > backgrounds > decorativas
- Si el MCP falla mid-generation: registrar prompt + continuar (imagen pendiente)
- Retry: 1 intento. Si falla 2 veces → skip con log
- Budget de contexto: Los prompts de imagen NO se incluyen en el contexto de los sub-agentes. Solo el orquestador ejecuta este paso.
- Canva genera diseños con layers — el export como PNG aplana automaticamente. El resultado es una imagen usable directamente.

### 3.5.4 Registrar imagenes pendientes (fallback manual)

Si el MCP no estaba disponible, fallo, o el usuario eligio `skip`:

1. Crear `doc/veg/{feature}/PENDING_IMAGES.md`:

```markdown
# Imagenes Pendientes — {feature}

> Generadas por VEG pero no producidas por MCP.
> Usar estos prompts para generar manualmente en Canva, Midjourney, DALL-E, Freepik, etc.

| ID | Tipo | Prompt | Aspect Ratio | Prioridad |
|----|------|--------|-------------|-----------|
| hero | photography | "{prompt completo}" | 16:9 | Alta |
| feature-1 | illustration | "{prompt completo}" | 1:1 | Media |

## Como completar

1. Generar cada imagen con el provider de tu preferencia
2. Guardar en `doc/veg/{feature}/assets/{id}.{ext}`
3. Ejecutar `/implement` de nuevo — detectara las imagenes y las integrara (Paso 6.1b)

## Coste estimado si se usa API

| Provider | Coste/imagen | Total ({N} imagenes) |
|----------|-------------|---------------------|
| Canva (Pro/Premium) | €0 | €0 |
| Freepik Mystic | Segun plan | Segun plan |
| OpenAI GPT-Image-1 | $0.02-0.19 | ${min}-${max} |
| Gemini Imagen 4 | $0.02-0.06 | ${min}-${max} |
```

2. Mantener placeholders `[IMAGE: {id}]` en los diseños — el Paso 6.1b los reemplazara cuando las imagenes existan.
3. Log en consola: `⚠️ {N} imagenes pendientes. Ver doc/veg/{feature}/PENDING_IMAGES.md`
4. **NUEVO: Activar flag de calidad visual degradada:**
   ```
   veg_images_pending = true
   ```
   Este flag tiene consecuencias en pasos posteriores:
   - **Paso 7.6 (calidad)**: Si `veg_images_pending == true`, el resumen de calidad lo dice:
     "VEG Pilar 1 no completado — {N} imagenes usan placeholders CSS", con la lista de pendientes.
   - **Paso 8 (PR body)**: Anadir banner visible:
     ```
     > ⚠️ **VEG Pilar 1 incompleto**: Este PR usa {N} imagenes placeholder.
     > Las imagenes profesionales deben generarse antes del deploy a produccion.
     > Ver `doc/veg/{feature}/PENDING_IMAGES.md` para prompts listos.
     ```
   - **Paso 8.5 (Auto-merge)**: Auto-merge BLOQUEADO si `veg_images_pending == true`
     - Razon: "No se puede auto-merge con imagenes placeholder — calidad visual degradada"
     - El usuario puede aprobar manualmente si acepta el estado visual actual

### 3.5.5 Prohibicion de placeholders CSS como sustituto de imagenes VEG

> **REGLA**: Cuando el VEG especifica imagenes (Pilar 1), los sub-agentes NO pueden
> sustituirlas por gradientes CSS, iconos SVG inline, o iniciales de texto como "solucion".
> Estas tecnicas son aceptables SOLO si el VEG no existe o no especifica imagenes.

```
¿El proyecto tiene VEG con Pilar 1 (Imagenes)?
├── SI: Las secciones que requieren imagenes DEBEN usar:
│   ├── Imagenes reales de doc/veg/{feature}/assets/ (si existen)
│   ├── Placeholders <img> con src apuntando a PENDING_IMAGES paths (si no existen)
│   └── No: gradientes CSS, divs con colores ni iconos como sustituto de fotos
└── NO: Libre de usar cualquier tecnica visual
```

---

## Paso 4: Design-to-Code (si hay disenos)

> Convertir los HTML candidatos de Stitch o Claude Design a codigo del stack del proyecto.
>
> **Fuente de valores (D18):** del HTML candidato se toman disposicion, jerarquia, componentes y
> flujo. **Ningun valor visual se copia del HTML.** Colores, tipografia, espaciado, radios y
> sombras salen de los tokens del sistema (`design-system.tokens.json`) cuando existen y, si no,
> del theme del proyecto y de `doc/design/DESIGN.md`. Un valor del HTML que no este en el sistema
> se sustituye por el token mas cercano y se anota en el resumen de la fase.
>
> **Pantallas de un lienzo de Claude Design (US-92 · UC-9202):**
> - La entrada es la vista congelada `doc/design/{feature}/{artboard}.html`, que deja
>   `/design-review import`. La fuente `canvas/{artboard}.dc.html` solo se lee para entender
>   estados e interaccion.
> - El codigo no lleva nada del motor del lienzo (`support.js`, `<x-dc>`, `DCLogic`, `<sc-for>`,
>   `<sc-if>`, `<dc-import>`, `<x-import>`, `/_blob/`). La puerta de diseño bloquea la pagina que
>   lo lleve.
> - Si falta la vista congelada, se importa antes.

### 4.0 Instalar dependencias VEG Motion (si hay VEG activo)

Antes de escribir código con animaciones, verifica e instala:

```
¿El VEG tiene motion habilitado (motion_level != none)?
├── SI → Verificar e instalar dependencias:
│   ├── Flutter:
│   │   ├── Leer pubspec.yaml → ¿tiene flutter_animate?
│   │   ├── NO → ejecutar: flutter pub add flutter_animate
│   │   └── SI → verificar version compatible (^4.5.2)
│   ├── React:
│   │   ├── Leer package.json → ¿tiene motion?
│   │   ├── NO → ejecutar: npm install motion
│   │   └── SI → verificar version compatible (^12.35.0)
│   └── Python / Apps Script → N/A (sin motion library)
└── NO → Saltar (no hay animaciones que implementar)
```

Si la instalacion falla → WARNING, continuar design-to-code SIN animaciones.
Registrar en log: `⚠️ No se pudo instalar {package}. Design-to-code sin VEG Motion.`

### 4.1 Listar HTMLs disponibles

```bash
ls doc/design/{feature}/*.html
```

### 4.2 Conversion por stack

**Si hay VEG activo**, incluir el Motion Catalog (Pilar 2) en el contexto del sub-agente AG-02:

```
VEG Motion Catalog:
  page_enter: {animation} {duration}ms {easing}
  scroll_reveal: {animation} stagger {delay}ms
  hover_buttons: {animation} {duration}ms
  loading: {style}
  transitions_pages: {type} {duration}ms
  feedback_success: {animation}
  feedback_error: {animation}
  motion_level: {subtle / moderate / expressive}

Motion level rules:
  - subtle: ONLY page_enter + loading. Skip scroll, hover, feedback.
  - moderate: All except feedback animations.
  - expressive: Full catalog.
```

Para cada HTML de diseno:

#### Flutter
1. Leer el HTML candidato y extraer: layout, jerarquia, componentes y estados. Colores,
   espaciado y tipografia **no** se extraen: se usan los del sistema (tokens → `AppColors`,
   `AppSpacing`, `TextTheme`)
2. Crear widgets en la estructura del feature:
   - `lib/presentation/features/{feature}/widgets/` para widgets especificos
   - `lib/core/widgets/` para widgets reutilizables (si se identifican)
3. Respetar:
   - `AppColors` y `AppSpacing` (nunca hardcodear)
   - Responsividad: mobile/tablet/desktop layouts
   - Clases separadas (no métodos `_buildX()`)
4. **Si hay VEG Motion**: Aplicar animaciones usando `flutter_animate`:
   - Importar `package:flutter_animate/flutter_animate.dart`
   - Usar `.animate()` chainable para cada tipo de animacion del catalogo
   - Loading states: usar el estilo VEG (skeleton = shimmer + Container, shimmer = `.shimmer()`)
   - NO anadir animaciones que no esten en el catalogo VEG
   - **Mobile hover enforcement**: Si el proyecto es mobile-first o el VEG target es mobile:
     - NO usar MouseRegion para hover effects
     - Reemplazar hover → GestureDetector con onTapDown/onTapUp para feedback tactil
     - Si se necesita hover en desktop: usar LayoutBuilder para detectar plataforma

#### React
1. Leer el HTML candidato y extraer: estructura JSX, jerarquia y componentes. Las clases de
   color, fuente, espaciado o radio del candidato (hex, valores arbitrarios de Tailwind) se
   sustituyen por las utilidades o variables de los tokens del sistema
2. Crear componentes en:
   - `src/components/features/{feature}/` para componentes especificos
   - `src/components/ui/` para primitivos reutilizables
3. Respetar:
   - Server Components por defecto, `'use client'` solo si necesita interactividad
   - Tailwind CSS para estilos
   - TypeScript obligatorio
4. **Si hay VEG Motion**: Aplicar animaciones usando `motion` (ex Framer Motion):
   - Importar `{ motion, AnimatePresence }` de `"motion/react"`
   - Definir variants como constantes reutilizables
   - `whileInView` para scroll_reveal, `whileHover` para hover effects
   - `AnimatePresence` para page transitions y exit animations
   - NO anadir animaciones que no esten en el catalogo VEG
   - **Mobile hover enforcement**: Si el proyecto es mobile-first o el VEG target es mobile:
     - Reemplazar `whileHover` → `whileTap` en todos los componentes interactivos
     - Si se necesita hover en desktop: usar media query `@media (hover: hover)` para aplicar condicionalmente
     - No dejes `whileHover` sin alternativa `whileTap` en un proyecto responsive

#### Google Apps Script
1. Leer HTML y extraer: estructura, estilos, interacciones
2. Crear templates en:
   - `src/html/` o `html/` para templates HtmlService
3. Respetar:
   - `google.script.run` para comunicacion con backend
   - CSS inline o `<style>` en el template
   - `<?!= include('css') ?>` para estilos compartidos

#### Python (FastAPI)
1. Si hay frontend (Jinja2/NiceGUI):
   - Convertir HTML a templates Jinja2 o componentes NiceGUI
2. Si es API-only: saltar design-to-code

### 4.3 Traceability comment (OBLIGATORIO)

Cada archivo de pagina/pantalla generado por design-to-code DEBE incluir un comentario de trazabilidad en las primeras lineas:

```dart
// Generated from: doc/design/{feature}/{screen}.html
```

```tsx
// Generated from: doc/design/{feature}/{screen}.html
```

```python
# Generated from: doc/design/{feature}/{screen}.html
```

**Regla**: Si el archivo no tiene este comentario, el hook `design-gate` lo avisa al escribirlo (trazabilidad de diseño).

> La verificación de cada pantalla (capturas y reglas medidas, sin revisor) se hace en el **Paso
> 6.5**, cuando la pantalla ya está integrada y se puede servir.

### 4.4 Commit parcial de diseños

```bash
git add doc/design/{feature}/
git commit -m "design: add Stitch designs for {feature}"
```

---
