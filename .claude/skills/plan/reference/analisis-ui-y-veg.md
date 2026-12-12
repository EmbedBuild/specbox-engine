# /plan · Análisis de UI, VEG y agentes: Pasos 2, 2.5b y 3

> Referencia de `/plan` (US-158 · UC-15803). Al analizar los componentes de UI, el VEG y los agentes. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 2: Análisis de Componentes UI (OBLIGATORIO)

> Esta fase se ejecuta SIEMPRE, independiente del origen

### 2.1 Leer skill de decisiones UI

```
Consultar: .claude/skills/adapt-ui/SKILL.md (seccion de criterios UI)
Si no existe: Usar criterios embebidos (ver Anexo A)
```

### 2.2 Extraer requisitos UI del PRD

Del PRD (o texto), identificar:

| Categoría | Qué buscar | Archivo de referencia |
|-----------|------------|----------------------|
| Navegación | Secciones, tabs, flujos | navigation.md |
| Visualización | Listas, tablas, cards, volúmenes | data-display.md |
| Selección | Filtros, opciones, dropdowns | selection.md |
| Entrada | Formularios, campos, validación | data-entry.md |
| Feedback | Confirmaciones, errores, loading | feedback.md |
| Acciones | Botones, FAB, swipe actions | actions.md |

### 2.3 Aplicar árboles de decisión

Para cada requisito funcional:

```
Requisito: "Mostrar lista de propiedades con acciones"
    ↓
Volumen: 20-100 items
Acciones por item: ver, editar, eliminar
Visual importante: Sí (thumbnail)
    ↓
Decisión: Cards con actions (no lista simple)
    ↓
Widget: PropertyCard
```

### 2.4 Buscar en biblioteca existente

```bash
# Buscar widgets existentes
find lib/core/widgets lib/presentation/shared/widgets -name "*.dart" 2>/dev/null
```

### 2.5 Generar tabla de componentes

```markdown
## Componentes UI Requeridos

| Requisito | Componente | Existe | Ubicación | Acción |
|-----------|------------|--------|-----------|--------|
| Lista de propiedades | PropertyCard | ✅ | core/widgets/cards/ | Reutilizar |
| Filtro por tipo | FilterDropdown | ❌ | - | CREAR |
| Confirmación eliminar | ConfirmDialog | ✅ | core/widgets/feedback/ | Reutilizar |
| Empty state | EmptyStateView | ❌ | - | CREAR |

### Widgets a Crear

1. **FilterDropdown** (`lib/core/widgets/inputs/filter_dropdown.dart`)
   - Props: options, selected, onChanged
   - Criterio: 5-7 opciones, selección única, uso frecuente

2. **EmptyStateView** (`lib/core/widgets/feedback/empty_state_view.dart`)
   - Props: icon, title, subtitle, action
   - Criterio: Estado inicial, guiar al usuario
```

---

## Paso 2.5b: Visual Experience Generation (VEG)

> Este paso genera artefactos VEG que condicionan los diseños Stitch y el design-to-code.
> Se ejecuta SOLO si el PRD tiene seccion "Audiencia" con al menos 1 target.
> Si no hay targets → saltar a Paso 3 (pipeline legacy, backward compatible).

### 2.5b.1 Determinar modo VEG

Leer la seccion "Audiencia" del PRD y decidir:

```
Hay ICPs con JTBD definidos para landings?
├── SI → Modo 3: VEG por ICP + JTBD
│   └── Generar 1 VEG por ICP
├── NO → Hay multiples targets con expectativas visuales distintas?
│   ├── SI → Modo 2: VEG por Perfil
│   │   └── Generar 1 VEG por target
│   └── NO → Hay al menos 1 target definido?
│       ├── SI → Modo 1: VEG Uniforme
│       │   └── Generar 1 VEG unico
│       └── NO → Sin VEG (pipeline legacy)
```

### 2.5b.2 Generar VEG(s)

Para cada VEG a generar:

1. Tomar el perfil del target/ICP como entrada
2. Cruzar con:
   - Tipo de producto (SaaS, e-commerce, app interna, landing...)
   - Stack del proyecto (Flutter = flutter_animate, React = motion)
   - Branding del proyecto (si existe en settings o design system)
   - Plataforma (mobile-first vs desktop-first)
3. Consultar tabla de arquetipos en `doc/templates/veg-archetypes.md`
4. Identificar el arquetipo base mas cercano por senales del target
5. Aplicar defaults del arquetipo
6. Si hay JTBD emocional: evaluar si contradice algun pilar y ajustar (max 2 cambios)
7. Si hay referentes visuales: cruzar con defaults y ajustar mood/type si difieren
8. Generar prompts de imagen contextualizados:
   - Combinar: mood del pilar 1 + tipo de imagen + contexto del producto + JTBD
   - Ejemplo: Target "CTO enterprise" + producto "analytics SaaS" + JTBD emocional "sentirse en control"
     → Hero prompt: "Professional executive reviewing holographic data dashboard,
       blue ambient lighting, modern office, photorealistic, cinematic composition,
       sense of control and clarity"

9. Guardar en `doc/veg/{feature}/veg-{slug}.md` usando template de `doc/templates/veg-template.md`

### 2.5b.3 Preview y confirmacion del VEG

**OBLIGATORIO**: Presentar al usuario un resumen del VEG derivado antes de continuar.

```
📋 VEG Preview — {feature}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Modo: {1-Uniforme / 2-Por Perfil / 3-Por ICP}
Target: {nombre del target/ICP}
Arquetipo base: {Corporate / Startup / Creative / Consumer / Gen-Z / Gobierno}

Pilar 1 — Imagenes:
  Tipo: {photography / illustration_flat / illustration_3d / mixed}
  Mood: {professional / energy / premium / confidence / playful / calm}
  Paleta: {cool / vibrant / muted / warm / neutral}

Pilar 2 — Motion:
  Nivel: {subtle / moderate / expressive}
  Page enter: {animation} {duration}ms
  Loading: {style}

Pilar 3 — Diseno:
  Densidad: {compact / balanced / spacious}
  Whitespace: {tight / moderate / generous}
  Jerarquia: {card-based / full-bleed / editorial / dashboard}
  CTA: {subtle / medium / high}

⚠️ Costes de imagenes (Paso 3.5 de /implement):
  Las imagenes se generan via MCP de pago. Coste estimado:
  {N} imagenes × $0.02-0.19 = ${min}-${max} (segun provider)
  Puedes elegir "skip" en /implement para solo documentar prompts.

¿El VEG derivado es correcto? (s/n/ajustar)
  s = continuar con este VEG
  n = descartar VEG, usar pipeline legacy
  ajustar = indicar que cambiar (ej: "cambiar motion a subtle", "usar photography en vez de illustration")
```

Si el usuario dice `ajustar`:
1. Aplicar los cambios indicados al VEG
2. Mostrar preview actualizado
3. Repetir hasta confirmacion

Si el usuario dice `n`:
1. Descartar VEG generado
2. Continuar con pipeline legacy (sin VEG)
3. No generar archivos en `doc/veg/`

### 2.5b.4 Incluir VEG en el output del plan

Anadir seccion al plan generado:

```markdown
## Visual Experience Generation

**Modo**: {1-Uniforme / 2-Por Perfil / 3-Por ICP}
**Justificacion**: {por que este modo}

### VEGs Generados

| Target/ICP | Archivo | Modo |
|------------|---------|------|
| {nombre} | doc/veg/{feature}/veg-{slug}.md | {modo} |

### VEG Activo para Stitch
{Indicar cual VEG se usara para la generacion Stitch.
En Modo 1: el unico. En Modo 2/3: el del target principal o todos si se generan variantes.}

### Resumen VEG Compacto (para sub-agentes)

> Este bloque (~400 tokens) se inyecta en el contexto de AG-02 y AG-06.

{Pegar el bloque "Resumen para inyeccion" del VEG activo}
```

---

## Paso 3: Detectar Agentes/Skills Disponibles

### Si existe `.claude/orchestrator.md`:

Leer y mapear agentes:

| Agente | Tareas que puede ejecutar |
|--------|--------------------------|
| AG-01 Feature Generator | Estructura, modelos, BLoC, routes |
| AG-02 UI/Design | Widgets, estilos, layouts |
| AG-03 Supabase | DB, queries, RLS |
| AG-04 QA | Tests, validación |
| AG-05 n8n | Workflows, automatizaciones |
| AG-07 Apps Script | Scripts GAS, clasp, triggers, Web Apps |

### Si NO existe orquestador:

Generar plan sin referencias a agentes (tareas genéricas)

---
