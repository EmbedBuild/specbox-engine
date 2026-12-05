# specbox

Connect this computer to [SpecBox](https://specbox.build/en/) without copying tokens.

```bash
npx specbox login
```

1. It shows a one-time code and opens `https://cloud.specbox.build/device`.
2. You sign in with GitHub and confirm the code.
3. Done: the token goes straight into your system's secure store, and Claude Code is configured to send it on every connection. You never see it or paste it.

The token expires after 90 days and **renews itself** from 14 days before. If a connection ever ends ("the connection from this device has ended"), run `specbox login` again.

## Commands

| Command | What it does |
|---|---|
| `specbox login` | Connects this computer (one device = this computer + Claude Code). Signing in again replaces the previous token of this device. |
| `specbox status` | Account, device, expiry date, whether the token is still valid and whether Claude Code uses it. |
| `specbox logout` | Disconnects this device in the panel and deletes the local credential. |
| `specbox hooks status` | Lists the project's hooks (`.claude/hooks/`) that differ from the ones this version publishes. |
| `specbox hooks update` | Lists them, then installs the missing ones and replaces the ones you did not change. A hook you changed is left as it is and the new version is saved next to it as `<hook>.mjs.new`; `--overwrite <hook>` replaces it. Missing registrations are added to `.claude/settings.json` (copy in `settings.json.bak`). |
| `specbox e2e` | Whether the SpecBox screen sensors in the project's browser e2e are up to date (`specbox e2e status` too). They live in `<playwright.config folder>/e2e/specbox/` (the root or a first-level folder such as `web/`; `--dir <folder>` sets it): `sensores.mjs` and `medidas.mjs`, the same measuring module `/design-review verify` uses. A project without `playwright.config` gets no sensors. |
| `specbox e2e install` | Installs or updates them (`instalar`, `actualizar`, `update`): the sensors, `paralelo.mjs` (`configBase()`: fully parallel, one worker per free core, one retry), `datos-propios.mjs` (a `datos` fixture with a unique prefix per test and run, so two runs in a row on the same local database give the same result), `contrato.mjs` (the real response of the local API against the client's mock) and `informe-inestables.mjs` (tests that fail and pass on retry, by name, in `.quality/e2e/inestables.json`; they do not block). A sensor you changed is left as it is and the new version is saved next to it as `<file>.mjs.new`; `--overwrite sensores` replaces it. What was installed is recorded in `.specbox-e2e.json`. |
| `specbox e2e afectadas --uc UC-XXXXX` | During a UC, runs only the e2e tests tagged `@UC-XXXXX` and the ones that cover the files changed since the base branch (`--base`), and lists them before starting (`--listar` only lists). What each test covers comes from the map of the last full run (`.quality/e2e/mapa.json`, JS coverage per test in Chromium); without a map, or with a changed file the map does not know, it runs the full suite, says why and saves the new map. `--dir <folder>` is the folder of the `playwright.config`. |
| `specbox drift` | The drift gate of the local CI: each file the branch changes (against `origin/main`, `--base` to change it) with the UC that claims it, by its plan or by the receipts of its criteria, or «sin UC»; the dependencies the plan does not declare; the excluded files; and the closed UCs the change touches. It exits with 1 only when the board's `drift_gate` measure is in «block» and something has no UC; in «warn» it shows the report and exits with 0. `--json` for machines, `--summary <file>` for one line. |
| `specbox ritmo` | Weekly pace, read from this computer's Claude Code logs (`~/.claude/projects`, or `CLAUDE_CONFIG_DIR/projects`, or `--dir`): per ISO week, the UCs delivered (closed or moved to review), calls per UC (main session and subagents), subagents per UC and how many were reviewers, and the main session's average context per call. It opens no connection and writes nothing: the logs are private conversations. It reads in threads, one per core (`--workers` changes it). `--semanas N`, `--desde`/`--hasta <date>`, `--proyecto <name>`, `--json`. |

Options: `--no-browser` (just print the link), `--server <url>` and `--cloud <url>` for self-hosted servers (or `SPECBOX_MCP_URL` / `SPECBOX_CLOUD_API`), `--project <dir>` for `hooks`, `e2e` and `drift` (default: the current repository).

`specbox drift` reads its settings from `drift` in the `.claude/settings.json` of the base branch (a branch cannot loosen its own gate): `exclude` (up to 200 globs that never count, as in .gitignore: `docs` covers the folder, `docs/**` too, `/CHANGELOG.md` only the root) and `skip_branch_prefixes` (branches that carry no UC by design; by default `dependabot/`, `deps/`, `docs/`, `ci/` and `release/`). In a satellite repository it reads the board and the plans from the orchestrator, not from the satellite. When the branch's UCs exist on the board but their plans do not declare files per phase (older plans), it says it cannot judge, counts no file as «sin UC» and reports «sin comprobar»; a UC the board does not have, or one without a plan, does not switch the gate off. With the measure in «off» it checks nothing. Without a board, without `specbox login` or without an answer from the MCP it checks nothing, says why («sin comprobar» in `--summary`) and exits with 0.

## What it changes on your computer

- **Secure store:** the macOS Keychain, Secret Service on Linux (`secret-tool`) or Windows DPAPI. Without any of them (headless Linux), a `~/.specbox/credentials.json` file with `0600` permissions; `specbox login` says so.
- **`~/.specbox/bin/mcp-headers.mjs`:** a small helper. Claude Code runs it when it connects (and after a `401`) to get the `Authorization` header; it reads the store and renews the token when due. If the project has a Google Stitch key (`STITCH_API_KEY`, or `stitch.apiKey` in the nearest `.claude/settings.local.json`), it also sends it as `X-Stitch-Api-Key`, so the key never goes through the conversation. It never prints anything but those headers.
- **Claude Code:** the `SpecBox-MCP` server (user scope) becomes `{"type": "http", "url": …, "headersHelper": "<node> ~/.specbox/bin/mcp-headers.mjs"}` through the official `claude mcp` command, and other entries pointing to the same server get the same helper.
- **`~/.specbox/device-id`:** only if the machine id cannot be read. The server only ever sees a SHA-256 of it.

Your devices are listed in the panel under **Profile → Connected devices**, where you can rename or disconnect them. For clients that cannot sign in (Cursor, Claude Desktop…), **Advanced** creates a manual token with the exact configuration for each client.

More: [How SpecBox connects](https://cloud.specbox.build/how-to-connect) · [Cómo se conecta SpecBox](https://cloud.specbox.build/como-se-conecta)

---

**En español.** `npx specbox login` conecta este ordenador: te muestra un código, lo confirmas en el navegador con tu cuenta de GitHub y el token queda en el almacén seguro del sistema; Claude Code lo envía solo y se renueva solo. Si el proyecto tiene clave de Google Stitch (`STITCH_API_KEY` o `stitch.apiKey` en su `.claude/settings.local.json`), la envía también, en la cabecera `X-Stitch-Api-Key`, sin que pase por la conversación. `specbox status` dice con qué cuenta estás conectado y cuándo caduca; `specbox logout` desconecta el ordenador. `specbox ritmo` mide el ritmo por semana con los registros de Claude Code de esta máquina, sin red: UC entregadas, llamadas y subagentes por UC (y cuántos eran de revisión) y el contexto medio por llamada. `specbox hooks update` pone al día los hooks del proyecto: primero lista los que difieren y no pisa los que cambiaste tú (deja la versión nueva al lado como `<hook>.mjs.new`; `--overwrite <hook>` la sustituye). `specbox e2e instalar` deja los sensores de pantalla en la e2e de navegador del proyecto (desborde, foco al cerrar un diálogo, elementos importantes y tamaño táctil, en Chromium y WebKit), con el mismo módulo de medida que `/design-review verify`, y `specbox e2e actualizar` los pone al día sin pisar los que cambiaste. Los mensajes salen en español si tu sistema está en español.
