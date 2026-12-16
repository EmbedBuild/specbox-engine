# ADR: Proveedor visual del VEG — Stitch y el lienzo de Claude Design

> Estado: **Accepted** · Revisión: 2026-12-16 (US-168, satélite `engine`) · Anterior: 2026-12-06 (US-142) ·
> Original: 2026-06-25 (US-29)
> PRD de la revisión de US-142: `doc/prd/retirada-designsync/prd.md` en el orquestador `EmbedBuild/specbox-manager`

## Contexto

El VEG genera diseños candidatos con un proveedor visual que cada proyecto elige en
`.claude/settings.local.json` → `veg.providers`. Hay dos: `stitch` y `claude_design`.

La versión de 2026-06 (US-29) hablaba con claude.ai/design desde el MCP del engine; esa vía se retiró
en 2026-12 (US-142) porque el sitio cierra el 14 de diciembre de 2026. Claude Design sigue dentro de
Claude como lienzo: un Artifact del tipo Design.

La revisión de 2026-12-16 (US-168) pone Stitch al día: ya no es solo un generador de maquetas. Tiene un
lienzo (los proyectos Canvas) y un agente propios, y SpecBox trabaja con ellos por su herramienta oficial.

| Eje | Stitch | Claude Design |
|---|---|---|
| Qué es | Lienzo y agente propios, de Google | Lienzo dentro de Claude: un Artifact del tipo Design |
| Entrada | El DESIGN.md del sistema y, por pantalla, su brief y su dirección | El sistema de diseño del proyecto publicado como Artifact del tipo Design System (sus tokens y, si se compilan, sus componentes) |
| Salida | Cada pantalla a 1440 y 390 px, en el lienzo y en la carpeta de la feature | Dos artboards por pantalla (1440 y 390 px) en el lienzo de la feature |
| Cuándo encaja | Con tokens o sin ellos; cuando se quiere que el diseño no gaste el plan de Claude | Proyecto con sus tokens (`design-system.tokens.json`), sobre todo si sus componentes se compilan |
| Cuenta | La sesión de Google de la herramienta `stitch` y el cupo de esa cuenta, sin claves. Un proyecto antiguo sigue con su clave de API | El login de claude.ai de la máquina y su suscripción, sin claves |

## Decisión

1. **`claude_design` es el lienzo dentro de Claude, con el sistema de diseño del proyecto publicado
   como Artifact del tipo Design System.** `/visual-setup` 2.9.3 publica el sistema desde los tokens y
   guarda su dirección en `veg.claude_design.designSystem`; `/plan` 6.0b crea un lienzo por feature con
   ese sistema instalado; `/design-review import` trae al proyecto los artboards aprobados. El lienzo
   solo instala un sistema publicado así (`doc/research/claude-design-import/sistema-instalable.md`).
2. **Con tokens valen los dos** (US-168). Claude Design es el recomendado cuando el proyecto tiene sus tokens y
   se quiere el sistema con sus componentes compilados; Stitch, cuando se quiere que el diseño no gaste el plan
   de Claude. Sin tokens se recomienda Stitch, y Claude Design queda `pending` con el motivo y no bloquea.
   `/visual-setup` 2.9.1 busca `design-system.tokens.json` (en un satélite, en el orquestador) y 2.9.2 pregunta.
3. **Stitch genera candidatos para explorar**, con su agente y en su lienzo, y Claude Design también: nunca la
   fuente de producción, que son los tokens del sistema y su registro de componentes (D18).
4. **Sin `veg.providers`, el proyecto sigue con Stitch**, como siempre. Valores admitidos: `["stitch"]`,
   `["claude_design"]` y los dos, en el orden que se elija. Con los dos, **una feature nueva usa el primero**
   (US-168; antes se prefería Claude Design si había sistema). Una feature que ya tiene registro sigue con el
   suyo, y pasarla al otro es una migración (`/design-review migrar`), con vuelta atrás.
5. **Configuración.** `veg.claude_design` guarda solo `designSystem`, la dirección del sistema
   publicado. Las claves `projectId` y `syncRepo` de la versión de 2026-06 ya no se leen:
   `/visual-setup` avisa si las encuentra y solo las borra si la persona dice que sí.
   `stitch.projectType: "canvas"` lo escribe `/visual-setup` 3.0; sin él, el proyecto de Stitch es de los
   antiguos y sigue por la API de siempre hasta que se migra (US-168).

## Consecuencias

- **Positivas**: se diseña en la misma plataforma que ejecuta el código; el sistema se publica una vez
  desde los tokens y cada lienzo lo instala; el consumo va a la suscripción de quien diseña, sin claves
  compartidas; el MCP deja de depender de un sitio que cierra.
- **Coste y límites**: la sesión necesita la herramienta `Artifact` y la plantilla Design (sin ellas,
  `/plan` dice cuál falta y sigue con Stitch); no hay borrado programático de sistemas ni de lienzos:
  se borran a mano en claude.ai.

## Alternativas descartadas

Las de esta revisión (PRD de US-142):

| Opción | Motivo |
|---|---|
| Dejar las tools del MCP hasta que fallen solas | Desde el 14-12 devolverían planes imposibles de ejecutar, y `/visual-setup` seguiría llamando a una |
| Marcarlas obsoletas durante dos versiones | No hay margen ni nada que conservar: lo que hacían deja de existir |
| Retirar o renombrar el valor `claude_design` | Rompería los proyectos que ya usan el lienzo; el nombre sigue siendo el del producto dentro de Claude |
| Cambiar el proveedor por defecto a `claude_design` | Dejaría sin diseño a los proyectos sin tokens; la recomendación de `/visual-setup` ya cubre el caso |
| Sustituir las tools por `/design-sync` de Claude Code | Es otra cosa (lleva un sistema de diseño al lienzo) y pide Claude Code ≥ 2.1.329; se evalúa aparte |
| Conservar solo la tool de estado | Lo que decía (componentes compilados, login) ya no decide nada: el lienzo funciona con los tokens |

## Trazabilidad

US-29 (2026-06, capa de proveedor visual) · US-92 (lienzo y sistema publicado como Artifact) ·
US-142 (2026-12, retirada de la vía de claude.ai/design: UC-14201 `/visual-setup`, UC-14202 tools del
MCP, UC-14203 la revisión de 2026-12-06) · US-168 (2026-12-16, Stitch con su lienzo y su agente: UC-16801 a
UC-16806, y UC-16807 esta revisión). Guía: `doc/runbooks/stitch-canvas.md`.
