---
paths:
  - ".claude/hooks/**"
  - ".claude/settings.json"
  - "tests/hooks/**"
  - "templates/settings.json.template"
---

# Hooks del engine

Cómo registrar, condicionar y probar un hook: [doc/guides/hooks.md](../../doc/guides/hooks.md). Lo que hace cada uno:
la tabla «Hooks» de [doc/guides/engine/inventario.md](../../doc/guides/engine/inventario.md).

- **Un `if` es una regla de permisos** (`Bash(*git commit*)`, `Write(src/**)`), nunca una expresión regular: con una
  regex el hook no salta nunca.
- **Para detener, exit 2 y el motivo en stderr; para avisar, `additionalContext`.** El exit 1 no detiene nada
  (`tests/hooks/hook-channels.test.mjs` lo comprueba con cada hook registrado).
- **La orden es `node "$CLAUDE_PROJECT_DIR/.claude/hooks/<hook>.mjs"`** y el estado se guarda en la carpeta del
  proyecto (`lib/project-root.mjs`), así el hook funciona desde cualquier carpeta y un satélite anidado guarda el suyo.
- **Sin respuesta, no se detiene nada.** Un hook que pregunta al tablero, a `gh` o a la red avisa y deja seguir si no
  tiene respuesta; nunca bloquea por un fallo propio. Las dos excepciones son `sealed_exam` y `machine_receipt` en «block»
  (merge-guard, UC-17303 y UC-17404): si no se puede comprobar el examen o el recibo del equipo, no se fusiona.
- **Las medidas de EP-20 tienen modo por proyecto** («off», «warn» o «block»). Un bloqueo, y el paso siguiente de esa
  UC, se apuntan en el tablero con `lib/enforcement-events.mjs`.
- **Un hook nuevo o retirado** lleva su fila en la tabla «Hooks» y su línea en el árbol del inventario
  (`tests/docs/claude-md-inventory.test.mjs`), y su registro en `.claude/settings.json` y en
  `templates/settings.json.template`.
- **A los proyectos llega con `specbox hooks update`**: el paquete de la CLI los lleva con su manifiesto
  (`packages/specbox-cli/scripts/pack-hooks.mjs`). Nada se escribe en `~/.claude/settings.json`.
- **Pruebas:** `node --test tests/hooks/<hook>.test.mjs` mientras se itera; el bloque `hooks` del CI local pasa todas,
  las de `.claude/hooks/lib/` y `node .claude/hooks/test-hooks.mjs`.
