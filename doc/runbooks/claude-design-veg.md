# Claude Design como proveedor visual del VEG

> US-92 · US-142 · US-168 · Engine ≥ v6.55. Qué es el lienzo de Claude Design, en qué se diferencia de Stitch,
> cómo activarlo y cómo traer sus pantallas al proyecto.
> ADR: `doc/decisions/veg_visual_provider.md`. La guía de Stitch: [Diseñar con Stitch](stitch-canvas.md).

## TL;DR

El VEG diseña con el proveedor que elijas por proyecto en `.claude/settings.local.json` →
`veg.providers`:

- **`stitch`** (por defecto) — **lienzo y agente propios**, de Google, con el DESIGN.md del sistema. Gasta el
  cupo de la cuenta de Stitch, no el de Claude.
- **`claude_design`** — el **lienzo dentro de Claude**: un Artifact del tipo Design, con dos artboards
  por pantalla (1440 y 390 px) y el sistema de diseño del proyecto instalado. Gasta la
  suscripción de Claude. Recomendado cuando hay tokens y se quieren los componentes compilados.

Con los dos, una feature nueva usa el primero de la lista; una que ya tiene registro sigue con el suyo.
Un proyecto **sin** `veg.providers` sigue con Stitch. Los dos dan **candidatos**: la fuente de
producción son los tokens del sistema (D18).

## Stitch frente a Claude Design

| Eje | Stitch | Claude Design |
|---|---|---|
| **Entrada** | El DESIGN.md del sistema y, por pantalla, su brief y su dirección | El sistema del proyecto publicado como Artifact del tipo Design System |
| **Salida** | Cada pantalla a 1440 y 390 px, en el lienzo del proyecto y en el disco | Un lienzo por feature, con dos artboards por pantalla |
| **Cuándo encaja** | Con tokens o sin ellos; si no se quiere gastar el plan de Claude | Proyecto con `design-system.tokens.json`, sobre todo con componentes compilados |
| **Cuenta** | La sesión de Google de la herramienta `stitch`; en un proyecto antiguo, su clave de API | El login de claude.ai de tu máquina, sin claves |
| **Coste** | El cupo de tu cuenta de Stitch | Tu suscripción de Claude |

## Activarlo

### Con `/visual-setup` (recomendado)

El **Paso 2.9** de `/visual-setup`:

1. **2.9.1** busca `design-system.tokens.json` en `doc/design/`, `src/styles/tokens/`,
   `apps/web/src/styles/tokens/`, `web/src/styles/tokens/`, `packages/tokens/dist/` y la raíz (en un
   satélite, en el orquestador).
2. **2.9.2** te ofrece *Claude Design / Stitch / Ambos*: con tokens valen los dos
   y te ayuda a elegir; sin ellos recomienda Stitch. Con *Ambos* te pregunta cuál va primero.
3. **2.9.3** publica el sistema del proyecto como Artifact del tipo Design System (los tokens y, si
   aceptas compilarlos, los componentes) y guarda su dirección.

### A mano

```jsonc
// .claude/settings.local.json
{
  "veg": {
    "providers": ["claude_design"],   // o ["stitch"], o los dos: gana el primero
    "claude_design": {
      "designSystem": null             // /visual-setup 2.9.3 escribe aquí la dirección del sistema
    }
  }
}
```

Valores admitidos de `providers`: `["stitch"]`, `["claude_design"]` y los dos, en cualquier orden.
`veg.claude_design` no guarda ninguna credencial.

## Precondiciones

`/plan` 6.0b comprueba antes de crear el lienzo; si falta algo, dice qué y sigue con Stitch:

- la herramienta `Artifact` en la sesión (Claude Code 2.1.265 o posterior);
- la plantilla Design (`Artifact list` con `scope: "types"` la incluye);
- sesión de claude.ai en la máquina;
- el sistema publicado (`veg.claude_design.designSystem`). Si falta y hay tokens, se publica con
  `/visual-setup` 2.9.3; sin tokens, Claude Design queda `pending` («sin tokens del sistema»).

## El lienzo de cada feature

`/plan` 6.0b crea **un lienzo por feature** con el sistema instalado y dibuja cada pantalla desde su
brief (`/design-review brief`). Si `doc/design/<feature>/claude-design.json` ya tiene un lienzo, lo
reutiliza. Procedimiento: `.claude/skills/plan/SKILL.md`, Paso 6.0b.

## Traer las pantallas al proyecto

`/design-review import <feature> <artboard…>`:

1. lee el lienzo con la herramienta `Artifact`;
2. lo congela en local con el motor que sirve el propio lienzo;
3. deja en `doc/design/<feature>/` la fuente, una vista HTML que se abre sin conexión, la vista del
   lienzo con su dirección y versión, y el manifiesto `claude-design.json`.

Si nada cambió, no escribe nada. Procedimiento y códigos de salida:
`.claude/skills/design-review/reference/canvas.md`. Evidencia: `doc/research/claude-design-import/`.

## Borrado

No hay borrado programático: un sistema publicado o un lienzo se borran a mano en claude.ai.

## Si venías de claude.ai/design

claude.ai/design cierra el **14 de diciembre de 2026** y el engine ya no habla con él. Para pasar al
lienzo:

1. Mueve o exporta tu proyecto antes del cierre con la guía de Anthropic:
   https://support.claude.com/en/articles/17440474-move-from-standalone-claude-design-to-claude
2. Quita `veg.claude_design.projectId` y `veg.claude_design.syncRepo` de tu
   `.claude/settings.local.json`, o deja que `/visual-setup` te lo pregunte.
3. Ejecuta `/visual-setup` (Paso 2.9.3): publica el sistema desde tus tokens.
4. Ejecuta `/plan` en cada feature: crea su lienzo con el sistema instalado.
