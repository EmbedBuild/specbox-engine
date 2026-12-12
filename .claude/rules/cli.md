---
paths:
  - "packages/specbox-cli/**"
---

# CLI `specbox`

- **La versión va con la del engine** (`packages/specbox-cli/package.json`) y la cambia `/release`. La publica en npm
  la etiqueta `vX.Y.Z` (`.github/workflows/publish-specbox-cli.yml`, sin token): nunca se publica a mano.
- **El paquete solo lleva `bin/`, `lib/`, `hooks/`, `e2e/`, `agents/` y el README.** `hooks/`, `e2e/` y `agents/` los
  genera el prepack (`scripts/pack-hooks.mjs`) desde `.claude/hooks/`, `templates/e2e/` y `.claude/agents/`, con su
  manifiesto; el paso «Contenido del paquete» del CI local lo comprueba.
- **Las credenciales no pasan por la conversación.** `lib/mcp-headers.mjs` manda el token del tablero y la clave de
  Stitch en cabeceras a cada petición del MCP.
- **El contrato de `specbox mutar`** es `CONTRATO_MUTAR` en `lib/mutar.mjs`, que `specbox _capacidades` responde.
  Súbelo cuando una CLI anterior pueda dar verde donde la nueva no.
- **Pruebas:** `node --test test/<fichero>.test.mjs` desde `packages/specbox-cli/` mientras se itera; el bloque `cli` del
  CI local las pasa todas (las de PHP usan Docker).
