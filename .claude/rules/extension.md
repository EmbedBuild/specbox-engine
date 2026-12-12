---
paths:
  - "vscode-extension/**"
---

# Extensión de VSCode

- **La versión va con la del engine.** `bash scripts/sync-extension-version.sh --check` lo comprueba y `--write` la
  alinea; `/release` lo hace en cada versión. La publica la etiqueta `vX.Y.Z`
  (`.github/workflows/publish-vscode-extension.yml`), nunca a mano.
- **El Marketplace enseña `vscode-extension/CHANGELOG.md`**, no el de la raíz: una versión que toca la extensión lleva
  ahí su entrada, en inglés.
- **Los textos de la extensión** pasan `node scripts/lint-extension-strings.mjs`, lanzado desde la raíz del repo.
- **Pruebas:** `npm ci`, `npm run compile` y `node --test tests/*.test.mjs` desde `vscode-extension/` (el bloque
  `extension` del CI local).
- **Windows no lo reproduce el CI local**: si la PR toca la instalación de la extensión, lanza a mano
  `gh workflow run extension-windows.yml -R EmbedBuild/specbox-engine --ref <rama>`.
