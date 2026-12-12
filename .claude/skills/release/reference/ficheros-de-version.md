# /release · Ficheros de la versión: Pasos 3 a 5.5

> Referencia de `/release` (US-158 · UC-15803). Al escribir la versión en cada fichero. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 3: Actualizar ENGINE_VERSION.yaml

### 3.1 Actualizar campos base

```yaml
version: {nueva_version}
codename: "{codename}"
release_date: {YYYY-MM-DD de hoy}
```

### 3.2 Agregar nuevas features

Revisar los cambios del Paso 2 y determinar que features nuevas se agregan a la lista.
Agregar bajo comentario `# New (v{X.Y.Z})`.

### 3.3 Agregar changelog entry

Agregar al inicio de la seccion `changelog:`:

```yaml
  {nueva_version}:
    date: {YYYY-MM-DD}
    changes:
      - "feat: ..."
      - "fix: ..."
```

---

## Paso 4: Actualizar CLAUDE.md y las guias del engine

Desde UC-15804 (US-158) el `CLAUDE.md` del engine tiene menos de 200 lineas: lo carga cada sesion, tambien la del
manager al leer el clon. El detalle vive en `doc/guides/engine/`, que el `CLAUDE.md` enlaza.

### 4.1 Version en CLAUDE.md

Siempre: la cabecera `# SpecBox Engine v{nueva_version}` y el pie de `## Engine Version`,
`Current: v{X.Y.Z} "{codename}"`. Nada mas cambia en el `CLAUDE.md` salvo que cambie una regla que no se negocia,
el mapa de carpetas o el modo de probar.

### 4.2 Guias afectadas

Revisar y actualizar si los cambios del release las afectan:

- **`doc/guides/engine/inventario.md`** — «Que es este repositorio», «Stack soportado», «Estructura del repositorio»,
  «Available Skills», «Hooks» y «Agents»: si se anade o retira una skill, un hook, un agente, un stack o una carpeta clave
- **`doc/guides/engine/topologia.md`** — si cambia un backend, el multirepo o lo que ve cada usuario del MCP alojado
- **`doc/guides/engine/versiones.md`** — la seccion de lo que trae la version, si es una funcionalidad nueva
- **`.claude/rules/*.md`** — si cambia una regla de un tema (hooks, servidor, cli, extension, skills); siguen cortas y
  con `paths:`
- **Tools count** — si cambia el numero de tools MCP

### 4.3 Consistencia

- Todos los archivos referenciados en el `CLAUDE.md` y en las guias deben existir
- Las tablas del inventario reflejan el estado actual del codigo (`tests/docs/claude-md-inventory.test.mjs`)
- El `CLAUDE.md` sigue por debajo de 200 lineas y, con las reglas, en el presupuesto de
  `.quality/claude-code-limits.json` (`tests/docs/claude-md-tamano.test.mjs`)
- Counts (108+ tools, etc.) deben ser precisos

---

## Paso 4.5: Actualizar README.md (OBLIGATORIO — v5.32.1+)

> **Regla**: el README se bumpea en TODA release (major, minor o patch).
> Ningun `/release` puede pasar al Paso 6 (commit) sin haber tocado este
> archivo. El validador del Paso 7 abortara la release si la version del
> README no coincide con `ENGINE_VERSION.yaml`.

El README tiene 4 ubicaciones que deben actualizarse en CADA release. Ningun
bloque historico ("Lo nuevo en vX" / "What's new in vX" anteriores) se borra
— se preservan para contexto historico segun el protocolo establecido en
v5.31.1.

### 4.5.1 Subtitulo en espanol (linea ~9)

```markdown
  v{nueva_version} — "{codename}" (sobre vX.Y "{codename anterior}")
```

### 4.5.2 Bloque "Lo nuevo en vX.Y" (espanol, arriba de la primera "Por que vX.X" existente)

Insertar (NO reemplazar) un nuevo bloque:

```markdown
## Lo nuevo en v{nueva_version_minor_or_major}

**v{nueva_version} — "{codename}"** {1-2 frases del cambio principal}:

- **{cambio 1}** — {1 linea}
- **{cambio 2}** — {1 linea}
- ...

100% backwards-compatible. {nota sobre defaults o migracion si aplica}.

---
```

Si la version es un **patch** (X.Y.Z con Z>0) y ya existe un bloque
"Lo nuevo en vX.Y" del minor previo, NO se anade un nuevo bloque
"Lo nuevo en vX.Y.Z". En su lugar, se actualiza el subtitulo del bloque
existente con una linea adicional al final:

```markdown
**v{X.Y.Z}** {1 frase resumen del patch}.
```

### 4.5.3 Subtitulo en ingles (busqueda: `# SpecBox Engine — English version`)

```markdown
> v{nueva_version} — "{codename}" (over vX.Y "{codename anterior}")
```

### 4.5.4 Bloque "What's new in vX.Y" (ingles, simetrico al espanol)

Mismo patron que 4.5.2 pero traducido al ingles.

### 4.5.5 Verificacion

Tras editar:

```bash
grep -n "v{nueva_version}" README.md | head
# Debe haber al menos 4 menciones (subtitulo ES + bloque ES + subtitulo EN + bloque EN).
```

---

## Paso 5: Actualizar pyproject.toml

```toml
version = "{nueva_version}"
```

---

## Paso 5.5: Actualizar CHANGELOG.md (OBLIGATORIO — v5.32.1+)

> **Regla**: el CHANGELOG.md tambien se bumpea en TODA release. La entrada
> nueva va al inicio (debajo del header), arriba de la entrada anterior —
> NO se reemplaza ni se borra ninguna entrada historica.

### 5.5.1 Insertar nueva entrada al inicio

```markdown
## [{nueva_version}] - {YYYY-MM-DD} — "{codename}"

{1 parrafo de contexto: que problema cierra y como}.

### Added

- **{componente 1}** — {descripcion}
- **{componente 2}** — {descripcion}

### Changed

- {cambios sobre archivos existentes}

### Decisions

- {decisiones de diseno tomadas en la release}

### Compatibility

- {nota sobre backwards-compatibility, defaults, migracion}

### Tests

- N nuevos tests, todos verdes:
  - {breakdown por archivo}
- Pre-existing failures on `main` documentados en releases previas
  permanecen.

## [version_anterior] - ...
```

### 5.5.2 Verificacion

```bash
head -10 CHANGELOG.md | grep -E "^## \[{nueva_version}\]"
# Debe matchear. Si no, abortar.
```

### 5.5.3 CHANGELOG de la extensión (si la release toca `vscode-extension/`)

El Marketplace enseña `vscode-extension/CHANGELOG.md`, no el de la raíz: sin esta entrada, la
pestaña «Changelog» de la extensión no dice qué cambió (estuvo parado en 6.6.0 hasta 6.22.1).
Si `git diff --stat {etiqueta_anterior}..HEAD -- vscode-extension/` no está vacío, añade debajo de
`## [Unreleased]` una entrada `## [{nueva_version}] — "{codename}"` en inglés con lo que cambia
para quien usa la extensión, y comprueba:

```bash
grep -E "^## \[{nueva_version}\]" vscode-extension/CHANGELOG.md
```

### 5.5.4 Las medidas de EP-20 y los proyectos que ya existían (UC-12212)

Si la release activa una medida de EP-20 (su `since` en `server/coordination/enforcement.py` pasa a
`{nueva_version}`) o cambia su modo de proyecto nuevo, la entrada del CHANGELOG.md lleva una sección
`### Para los proyectos que ya existían` que nombra la clave de cada medida, dice qué cambia para un
tablero que ya existía (empieza en «warn» y no se bloquea solo) y cómo pasarla a «block»:
`set_enforcement_mode(measure="<clave>", mode="block")`, que hace quien administra el proyecto.
`tests/test_enforcement.py` (`measures_missing_from_changelog`) falla si falta.

---
