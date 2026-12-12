# SpecBox Engine v6.59.1

> **Satélite del ecosistema SpecBox (rol `engine`).** El trabajo nuevo nace como UC en el tablero native del
> orquestador `EmbedBuild/specbox-manager`, etiquetada con `set_uc_satellite(uc, "engine")`; el `doc/tracking/` de este
> repo es histórico congelado y no se reabre. Orquestador en `../..` (layout anidado).

> **SpecBox Engine by JPS** — sistema de programación agéntica para Claude Code. El modelo pone la velocidad; SpecBox
> pone el control y la calidad.

## Qué es

Un monorepo con todo el sistema:

- **Skills** (`.claude/skills/`): `/prd`, `/plan`, `/implement`, `/fix`, `/design-review`, `/release`… El flujo va del
  PRD al plan, del plan a la implementación con PR, y cada UC se cierra con sus criterios y sus recibos.
- **Hooks** (`.claude/hooks/`): lo que se impone solo, como leer antes de escribir, la rama de cada UC, el CI local antes
  de la PR o los topes de los subagentes.
- **Servidor MCP** (`server/`): FastMCP con las tools del tablero (FreeForm, Trello, Plane y native sobre Postgres),
  calidad, Stitch y auditoría. Está alojado en `mcp.specbox.build`.
- **CLI `specbox`** (`packages/specbox-cli/`) y **extensión de VSCode** (`vscode-extension/`): instalan y ponen al día
  en cada proyecto los hooks, las skills y los agentes.
- **Plantillas y patrones** (`templates/`, `architecture/`, `infra/`, `agents/`): lo que reciben los proyectos.

Stacks: Flutter, React, Go, Python (FastAPI), Laravel (PHP) y Google Apps Script.

## Mapa de carpetas

| Carpeta | Qué hay | Regla que carga al tocarla |
|---|---|---|
| `.claude/skills/` | Una carpeta por skill, con su `SKILL.md` y su `reference/` | `.claude/rules/skills.md` |
| `.claude/hooks/` | Los hooks y su `lib/`; los registra `.claude/settings.json` | `.claude/rules/hooks.md` |
| `.claude/agents/` | `specbox-fase` y `specbox-riesgo`, los subagentes de `/implement` | `.claude/rules/skills.md` |
| `agents/` | Los roles AG-XX que van en el encargo de cada fase | `.claude/rules/skills.md` |
| `server/` | Servidor MCP: `tools/`, `backends/`, `coordination/`, `db/migrations/` | `.claude/rules/servidor.md` |
| `supabase/migrations/` | Copia de cada migración, la que se aplica en producción | `.claude/rules/servidor.md` |
| `packages/specbox-cli/` | La CLI `specbox`, publicada en npm | `.claude/rules/cli.md` |
| `vscode-extension/` | La extensión SpecBox del Marketplace | `.claude/rules/extension.md` |
| `templates/` | CLAUDE.md, settings y plantillas de CI y de e2e para los proyectos | — |
| `tests/` | Pruebas de Python (`test_*.py`) y de node (`hooks/`, `docs/`, `scripts/`…) | — |
| `doc/` | Guías, decisiones, runbooks, specs, PRD y planes | — |
| `.quality/` | Scripts de calidad y los límites de Claude Code (`claude-code-limits.json`) | — |

## Reglas que no se negocian

1. **Lee antes de escribir** (quality-first-guard lo impone) y **verifica antes de cerrar**: «debería funcionar» no es
   una verificación.
2. **Nada de código en main.** Cada cambio va en la rama de su UC (`feature/UC-XXXX-…`, o `fix/UC-XXXX-…` si sale de
   `/fix`) y llega por PR.
3. **El repo es público.** Nunca rutas reales de una máquina, registros, ids de organizaciones, correos ni secretos. Los
   ejemplos y las fixtures son sintéticos.
4. **CI en local y GitHub a mano.** `bash scripts/ci-local.sh` en verde antes de `gh pr create` (ci-local-pr-guard lo
   impone). Ningún workflow se dispara con `push` ni `pull_request`: se lanzan con
   `gh workflow run <fichero> -R EmbedBuild/specbox-engine --ref <rama>`.
5. **Sin atajos.** Ni saltarse los hooks de git, ni reescribir la rama remota, ni descartar cambios a la fuerza
   (no-bypass-guard los para): se arregla la causa.
6. **Una versión en todos sus sitios.** Vive en `ENGINE_VERSION.yaml` y se repite en `pyproject.toml`, la cabecera y el
   pie de este fichero, `CHANGELOG.md`, `README.md`, la CLI y la extensión. Solo la cambia `/release`.
7. **Lo que se documenta, se prueba.** Un hook, una skill o un agente nuevo lleva su fila en
   [el inventario](doc/guides/engine/inventario.md), y las pruebas comparan sus tablas con lo que existe.
8. **Este fichero, por debajo de 200 líneas.** Lo que es de un tema va a su guía o a una regla de `.claude/rules/` con
   `paths:`. Los límites y sus fuentes están en `.quality/claude-code-limits.json` (`tests/docs/claude-md-tamano.test.mjs`).

## Cómo se prueba

```bash
bash scripts/ci-local.sh                 # todo: once bloques en paralelo, unos 2 minutos
bash scripts/ci-local.sh hooks python    # solo esos bloques
bash scripts/ci-local/lib.sh estado      # por dónde va
```

Los bloques son secretos, dependencias, python, native, migraciones, inventario, extension, cli, hooks, contenedor y
desviacion. Hacen falta uv, node 22 o posterior, gitleaks y Docker: native, migraciones y contenedor levantan sus
propios contenedores y los borran al acabar. Mientras se itera, la prueba suelta (`uv run pytest tests/test_x.py` o
`node --test tests/hooks/x.test.mjs`) o unos bloques. El CI completo va una vez al final: ci-rounds-guard corta tras tres
rojos seguidos. Windows (`extension-windows.yml`) es lo único que el CI local no reproduce: se lanza a mano cuando una PR
toca la instalación de la extensión.

## Dónde está el resto

| Guía | Qué cuenta |
|---|---|
| [Inventario](doc/guides/engine/inventario.md) | Estructura del repositorio, skills, hooks, agentes, scripts de calidad, contexto y continuidad de sesión |
| [Topología](doc/guides/engine/topologia.md) | Gestores de tablero y backend native, multirepo, OAuth, contrato de rutas y qué ve y toca cada usuario del MCP alojado |
| [Funcionalidades por versión](doc/guides/engine/versiones.md) | Lo que añadió cada versión: aceptación, Stitch, VEG, auditoría, Laravel, mutación, medidas de EP-20… |
| [Hooks](doc/guides/hooks.md) | Cómo registrar, condicionar y probar un hook |
| [CLAUDE.md de los proyectos](doc/guides/claude-md.md) | La plantilla que reciben los proyectos y sus zonas |
| [Permisos](doc/guides/permisos.md) · [Engram](doc/guides/memoria-engram.md) · [Tokens de diseño](doc/guides/design-system-tokens.md) | Lo que dicen sus títulos |

Las reglas para todo proyecto con SpecBox están en `rules/GLOBAL_RULES.md`.

## Engine Version

Current: v6.59.1 "Condición"
Brand: SpecBox Engine (SpecBox Engine by JPS)
Config: ENGINE_VERSION.yaml
