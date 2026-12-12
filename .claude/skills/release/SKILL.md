---
name: engine-release
description: >
  Audits, cleans, and releases a new SpecBox Engine version. Checks for residual
  code, updates ENGINE_VERSION.yaml, CLAUDE.md, changelog, and pushes to remote.
  Use when the user says "release", "bump version", "new version", "cut release",
  "audit and release", "sube version", "prepara release".
context: direct
allowed-tools: Read, Grep, Glob, Bash(*), Write, Edit, Agent
---

# /release — SpecBox Engine Release Pipeline

Audita residuos, actualiza version, CLAUDE.md, changelog, y sube a remoto.

## Uso

```
/release [version] [codename]
```

**Ejemplos:**
- `/release 5.9.0` — Release con version explicita
- `/release 5.9.0 "Pipeline Guards"` — Con codename
- `/release` — Auto-detecta: bump minor desde version actual
- `/release patch` — Bump patch (5.8.0 → 5.8.1)
- `/release major` — Bump major (5.8.0 → 6.0.0)

---

## Cómo se lee esta skill (US-158)

Este fichero es el núcleo: el orden de los pasos y la referencia que se lee al llegar a cada uno. El detalle está
en `reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla). Al llegar a un
paso, lee su sección en la referencia antes de actuar; tras una compactación, vuelve a este orden.

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Lee al llegar |
|---|---|---|
| Paso 0 | Resolver Version | `reference/version-y-auditoria.md` |
| Paso 1 | Auditoria de Residuos | `reference/version-y-auditoria.md` |
| Paso 2 | Recolectar Cambios para Changelog | `reference/version-y-auditoria.md` |
| Paso 3 | Actualizar ENGINE_VERSION.yaml | `reference/ficheros-de-version.md` |
| Paso 4 | Actualizar CLAUDE.md y las guias del engine | `reference/ficheros-de-version.md` |
| Paso 4.5 | Actualizar README.md (OBLIGATORIO — v5.32.1+) | `reference/ficheros-de-version.md` |
| Paso 5 | Actualizar pyproject.toml | `reference/ficheros-de-version.md` |
| Paso 5.5 | Actualizar CHANGELOG.md (OBLIGATORIO — v5.32.1+) | `reference/ficheros-de-version.md` |
| Paso 6 | Commit y Push | `reference/publicar.md` |
| Paso 6.5 | Publicar estado del engine al site (US-16 + US-20 — v6.11.0+) | `reference/publicar.md` |
| Paso 6.6 | La CLI `specbox` se publica sola en npm (v6.14.2+) | `reference/publicar.md` |
| Paso 6.7 | Los dos nombres del MCP responden igual (UC-5101, v6.18.0+) | `reference/publicar.md` |
| Paso 7 | Pre-commit Consistency Check (BLOQUEANTE — v5.32.1+) | `reference/publicar.md` |
<!-- /orden-de-pasos -->

El Paso 7 (comprobación de versiones) va antes del commit del Paso 6.

## Reglas de Seguridad

1. **NUNCA** hacer release si hay tests fallando (verificar con `pytest` o equivalente si hay tests)
2. **NUNCA** eliminar codigo sin confirmar con el usuario
3. **NUNCA** modificar archivos de `server/tools/` o `server/backends/` durante release — solo docs y config
4. Si la auditoria encuentra problemas criticos → **BLOQUEAR** release y reportar
5. El codename es obligatorio — si no se proporciona, preguntar
6. Siempre mostrar diff completo antes de commitear para que el usuario revise
