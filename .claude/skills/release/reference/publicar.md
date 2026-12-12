# /release · Commit, publicación y comprobación: Pasos 6 a 7

> Referencia de `/release` (US-158 · UC-15803). Al hacer el commit y publicar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 6: Commit y Push

### 6.1 Verificar cambios

```bash
git diff --stat
git status --short
```

Mostrar resumen al usuario de todos los archivos que se van a commitear.

### 6.2 Commit

```bash
git add ENGINE_VERSION.yaml CLAUDE.md pyproject.toml CHANGELOG.md README.md \
        [vscode-extension/CHANGELOG.md si 5.5.3 aplica] \
        [doc/guides/engine/*.md y .claude/rules/*.md si 4.2 los toco] \
        [otros archivos corregidos en auditoria]
git commit -m "feat: v{nueva_version} {codename} — {resumen de 1 linea}

{lista de cambios principales, max 5 lineas}

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>"
```

> **README.md y CHANGELOG.md SON OBLIGATORIOS en el `git add`**. Si el
> validador del Paso 7 detecta que faltan, la release se aborta.

### 6.3 Push

```bash
git push
```

### 6.4 Confirmacion final

```
## Release v{nueva_version} "{codename}" completado

- Commit: {hash corto}
- Archivos modificados: N
- Changelog: N entries
- Auditoria: {resultado}
- Pushed to: {remote}/{branch}
```

---

## Paso 6.5: Publicar estado del engine al site (US-16 + US-20 — v6.11.0+)

> **Qué**: tras bumpear `ENGINE_VERSION.yaml` + `CHANGELOG.md` (Pasos 3 y 5.5) y
> commitear (Paso 6), publica al schema público de Supabase `SpecBox-Cloud`, en una sola
> invocación, **dos** cosas: (1) el **estado del engine** —release actual, features, changelog
> curado (US-16)— y (2) el **inventario de capacidades** —agentes, MCP tools, skills y la
> extensión VSCode (US-20)— extraído del propio engine (`agents/*.md`, el registro de tools del
> servidor —lo mismo que `tools/list`, UC-6201—, `.claude/skills/*/SKILL.md`,
> `vscode-extension/package.json`). El site
> `specbox.build` (satélite `site`) lee esas tablas y refleja la versión y el inventario
> recién liberados **sin editar `.astro` a mano**.
>
> **Por qué aquí**: la única vía de liberar (`/release`) es también la única vía de
> publicar → el changelog Y el inventario del site nunca divergen del engine.

### 6.5.1 Ejecutar el publicador

El paso es **no bloqueante**: el release ya está consumado (commit + push hechos). Si la
publicación falla, se reporta como WARNING accionable, NO se revierte el release.

```bash
# Requiere la clave de servicio de la base de SpecBox (service-role, NO anon key), que vive
# desde el 2026-11-08 en la pila propia del VPS (US-115). Vive en el entorno del mantenedor,
# nunca en el repo.
SUPABASE_URL="https://supabase.specbox.build" \
SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
  uv run python -m server.site_publish
```

Exit codes:

| Exit | Significado | Acción |
|------|-------------|--------|
| 0 | Publicado OK | Reportar en el resumen del release: "Estado + inventario publicados al site (N features, M versiones; A agentes, T tools, S skills, ext vX.Y.Z)" |
| 2 | Faltan credenciales | WARNING accionable: "No se publicó al site — define SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY y re-ejecuta `uv run python -m server.site_publish`". El release NO se aborta. |
| 3 | Fallo de red / HTTP | WARNING accionable con el mismo comando de re-ejecución. El release NO se aborta. |

### 6.5.2 Idempotencia

El publicador hace UPSERT (`resolution=merge-duplicates`): re-ejecutarlo es seguro y deja
la BD en el mismo estado. Por eso el comando de recuperación de 6.5.1 puede correrse las
veces que haga falta hasta exit 0, incluso días después del release.

### 6.5.3 Reflejar en el reporte final

Añadir una línea al bloque "Release completado" del Paso 6.4:

```
- Estado + inventario publicados al site: {OK (N features, M versiones; A agentes, T tools, S skills, ext vX.Y.Z) | WARNING: no publicado — re-ejecutar `uv run python -m server.site_publish`}
```

---

## Paso 6.6: La CLI `specbox` se publica sola en npm (v6.14.2+)

> La etiqueta `vX.Y.Z` que publica la extensión dispara también
> `.github/workflows/publish-specbox-cli.yml`, que publica `packages/specbox-cli` en npm con
> trusted publishing (sin token). Runbook: `doc/runbooks/npm-trusted-publishing.md`.

Tras subir la etiqueta:

```bash
gh run list --repo EmbedBuild/specbox-engine --workflow publish-specbox-cli.yml --limit 1
npm view specbox version        # debe responder la versión recién etiquetada
```

Si el job falla porque `packages/specbox-cli/package.json` no coincide con la etiqueta, la
versión no se sincronizó en el Paso 0.4/5: corrígela y relanza con
`gh workflow run publish-specbox-cli.yml -f tag=vX.Y.Z`. Reflejar en el reporte final:

```
- CLI en npm: {OK specbox@X.Y.Z | WARNING: no publicada — ver el run del workflow}
```

---

## Paso 6.7: Los dos nombres del MCP responden igual (UC-5101, v6.18.0+)

> El servidor responde en `mcp.specbox.build` (nombre canónico) y en
> `mcp-specbox-engine.jpsdeveloper.com` (antiguo, sin fecha de retirada). El workflow
> `mcp-hosts.yml` lo comprueba cada semana **sin** token; la sesión **con** token se comprueba
> aquí, en local, con el token de dispositivo de este ordenador (no se guarda en GitHub).

Cuando el MCP de producción ya sirve la versión nueva (`/health`):

```bash
node scripts/check-mcp-hosts.mjs --with-device-token
```

Exige en los dos nombres: misma versión, token inválido rechazado (401), la misma respuesta sin
token (200 en la gracia de UC-3901, 401 después) y sesión abierta con token. Si falla, revisar
los dominios de la aplicación `mcp-specbox-engine` en `https://coolify.embed.build`
(desde el 2026-11-08, US-116; antes EasyPanel).

Después, el flujo FreeForm con el MCP remoto (UC-11012, `doc/runbooks/mcp-smoke-freeform.md`):

```bash
node scripts/smoke-freeform-remote.mjs --with-device-token
```

Recorre `setup_board`, `import_spec`, `find_next_uc`, `start_uc`, `mark_ac` y `get_uc` en los dos
nombres y sale con 1 si una tool falla. Un fallo aquí es un fallo de la release: un usuario de
FreeForm no podría trabajar. Reflejar en el reporte final:

```
- MCP en los dos nombres: {OK | FALLO — salida de check-mcp-hosts}
- FreeForm en el MCP: {OK | FALLO — tool y error de smoke-freeform-remote}
```

---

## Paso 7: Pre-commit Consistency Check (BLOQUEANTE — v5.32.1+)

> **Regla**: ANTES del `git commit` del Paso 6, correr el validador automatico
> que verifica que los 5 archivos de version estan alineados. Si falla,
> abortar la release y reportar al usuario los archivos desincronizados.

### 7.1 Ejecutar validadores

```bash
node .quality/scripts/version-consistency-check.mjs
node .quality/scripts/changelog-security-check.mjs
```

El segundo (US-43/UC-4302, v6.14.1) lista los commits desde la etiqueta de la
versión anterior y los clasifica como de seguridad por su mensaje o por los
ficheros sensibles que tocan. Si hay alguno, la entrada nueva del CHANGELOG.md
tiene que llevar una sección `### Security` con contenido que cuente **qué evita
la versión a partir de ahora**, sin severidades, incidentes, reportes, testers
ni identificadores de vulnerabilidad (decisión del 2026-09-29). Exit 0 conforme,
1 falta o sobra algo, 2 error de uso (p. ej. falta la etiqueta anterior).

El script lee la version canonica de `ENGINE_VERSION.yaml` y verifica que
aparezca en:

1. `pyproject.toml` (campo `version = "..."`)
2. `CLAUDE.md` (header `# SpecBox Engine vX.Y.Z` + footer `Current: vX.Y.Z`)
3. `CHANGELOG.md` (entrada `## [X.Y.Z] - ...` al inicio)
4. `README.md` (subtitulo ES + subtitulo EN)

### 7.2 Interpretacion del resultado

| Exit code | Significado | Accion |
|-----------|-------------|--------|
| 0 | Todas las versiones alineadas | Continuar a Paso 6 (commit) |
| 1 | Al menos un archivo desincronizado | **ABORTAR** release. Stderr lista los archivos y la version detectada en cada uno |

### 7.3 Si falla

1. Volver a los Pasos 3, 4, 4.5, 5, 5.5 y corregir el archivo desincronizado.
2. Re-ejecutar el validador.
3. Solo cuando devuelva exit 0, proceder al Paso 6.

**NUNCA** bypasear este check. Si el validador tiene un falso positivo, repor
tarlo como bug en lugar de saltarse el bloqueo.

---
