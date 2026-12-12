# /release · Versión, auditoría y cambios: Pasos 0 a 2

> Referencia de `/release` (US-158 · UC-15803). Al empezar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 0: Resolver Version

### 0.1 Leer version actual

```bash
grep "^version:" ENGINE_VERSION.yaml | head -1
```

### 0.2 Calcular nueva version

```
¿Que recibi?
├── X.Y.Z explicito → Usar directamente
├── "patch" → Bump patch (X.Y.Z → X.Y.Z+1)
├── "minor" o sin argumento → Bump minor (X.Y.Z → X.Y+1.0)
├── "major" → Bump major (X.Y.Z → X+1.0.0)
└── Codename → Segundo argumento o preguntar
```

Si no se proporciona codename, **preguntar al usuario**:
> "Version {X.Y.Z} — ¿Con que codename? (ej: 'Pipeline Guards', 'FreeForm', etc.)"

### 0.3 Verificar estado git

```bash
git status --short
git branch --show-current
```

- Si hay cambios sin commitear → WARNING: "Hay cambios pendientes. Los incluire en el release commit."
- Si no esta en `main` → WARNING: "No estas en main. ¿Continuar en rama `{branch}`?"

### 0.4 Pre-flight: VSCode extension version sync (v6.2.0+)

> Desde v6.14.2 la versión de `packages/specbox-cli/package.json` también va con la del engine:
> el workflow de npm (Paso 6.6) falla si no coincide con la etiqueta. Bumpéala en el mismo commit.


> Gate INVIOLABLE introducido por US-VSCODE-MARKETPLACE (UC-635).
> Si `vscode-extension/package.json:version` no coincide con `ENGINE_VERSION.yaml:version`,
> el publish CI fallará con drift. NO se permite tagear con drift.

Ejecutar:

```bash
bash scripts/sync-extension-version.sh --check
```

Interpretar el exit code:

| Exit | Significado | Acción |
|------|-------------|--------|
| 0    | Versions sincronizadas | Continuar a Paso 1 |
| 1    | Drift detectado entre engine y extensión | Presentar las dos opciones de abajo |
| 2    | Error de ejecución (script ausente, YAML inválido) | Abortar release, investigar |

Si exit == 1, presentar al usuario EXACTAMENTE estas dos opciones (NO añadir una tercera "ignorar"):

```
✗ Drift detectado entre ENGINE_VERSION.yaml y vscode-extension/package.json

Opciones:
  [a] Auto-fix + commit
      Ejecuta sync-extension-version.sh --write, hace commit
      "chore(vscode-ext): sync version to v{nueva_version}" y continúa el release.
      El commit de sync va ANTES del commit de release notes y del tag.

  [b] Abortar release
      Termina el skill. Resuelve el drift manualmente y vuelve a lanzar /release.

¿Qué prefieres? [a/b]
```

Si el usuario elige `[a]`:

```bash
bash scripts/sync-extension-version.sh --write
git add vscode-extension/package.json vscode-extension/package-lock.json
git commit -m "chore(vscode-ext): sync version to v{nueva_version}"
```

Después de este commit, continuar normalmente a Paso 1. El orden final de commits en el release será:

```
HEAD          <tag v{nueva_version}>
HEAD~1        release: v{nueva_version} - <codename>
HEAD~2        chore(vscode-ext): sync version to v{nueva_version}
```

Verificable post-release con `git log --oneline -3`.

#### Test manual del gate

Para verificar que el gate dispara correctamente sin lanzar un release real:

```bash
# 1. Simular drift (modifica el package.json en una rama scratch)
python3 -c "import json; p=json.load(open('vscode-extension/package.json')); p['version']='0.0.1'; json.dump(p, open('vscode-extension/package.json','w'), indent=2)"

# 2. Ejecutar el gate
bash scripts/sync-extension-version.sh --check
# Debe salir con exit 1 + mensaje rojo "DRIFT detected"

# 3. Restaurar
git checkout vscode-extension/package.json
```

Si el script sale exit 0 con drift artificial, el gate está roto — investigar antes de lanzar /release real.

---

## Paso 1: Auditoria de Residuos

Lanzar **3 auditorias en paralelo** usando Agent tool (subagent_type=Explore):

### 1.1 Codigo residual

Buscar en todo el proyecto:

- `TODO`, `FIXME`, `HACK`, `XXX` en archivos de codigo (`.py`, `.ts`, `.tsx`, `.sh`, `.dart`)
- `console.log`, `print(` en archivos de produccion (no tests, no scripts)
- Archivos `.bak`, `.orig`, `.tmp`, archivos vacios
- Imports no usados (buscar patrones comunes)
- Archivos en `server/` que no esten referenciados desde `server.py` o `tools/`

### 1.2 Consistencia de documentacion

- Version en `ENGINE_VERSION.yaml` vs `CLAUDE.md` header vs `pyproject.toml`
- Features listadas en ENGINE_VERSION.yaml que no estan en `doc/guides/engine/versiones.md`
- Skills, hooks y agents del inventario (`doc/guides/engine/inventario.md`) que no existen en `.claude/skills/`,
  `.claude/hooks/` o `agents/` (lo comprueba `node --test tests/docs/claude-md-inventory.test.mjs`)
- Tools count en las guias vs archivos reales en `server/tools/`
- `CLAUDE.md` por debajo de 200 lineas (`node --test tests/docs/claude-md-tamano.test.mjs`, UC-15804)

### 1.3 Integridad estructural

- `__init__.py` en cada directorio de `server/` y `server/backends/` y `server/tools/`
- Todos los backends en `server/backends/` importados en `auth_gateway.py`
- Cada carpeta de `.claude/skills/` tiene su `SKILL.md`
- `install.sh` copia todas las skills que existen

### 1.4 Reporte de auditoria

Presentar resultados al usuario como tabla:

```
## Auditoria de Release v{X.Y.Z}

| Categoria | Estado | Hallazgos |
|-----------|--------|-----------|
| Codigo residual | OK/WARN | N TODOs, N console.logs, N archivos tmp |
| Documentacion | OK/WARN | N inconsistencias |
| Estructura | OK/WARN | N problemas |
```

**Si hay hallazgos WARN:**
- Listar cada uno con ubicacion (archivo:linea)
- Preguntar: "¿Corrijo estos N problemas antes de continuar con el release?"

**Si el usuario dice si:** Corregir automaticamente lo que sea safe:
- Eliminar archivos `.bak`, `.orig`, `.tmp`
- Corregir version inconsistente en docs
- NO eliminar TODOs (pueden ser intencionales)
- NO eliminar console.log/print (pueden ser logging real)

**Si el usuario dice no o no hay hallazgos:** Continuar al Paso 2.

---

## Paso 2: Recolectar Cambios para Changelog

### 2.1 Obtener commits desde ultima version

```bash
# Encontrar tag o commit de la version anterior
git log --oneline $(git log --oneline --all --grep="feat: v" | head -2 | tail -1 | cut -d' ' -f1)..HEAD
```

Si no hay tags, comparar con el commit del changelog anterior:

```bash
git log --oneline --since="$(grep -A1 'date:' ENGINE_VERSION.yaml | tail -1 | sed 's/.*date: //')" 2>/dev/null || git log --oneline -20
```

### 2.2 Categorizar cambios

Agrupar commits por tipo:
- `feat:` → Nuevas funcionalidades
- `fix:` → Correcciones
- `refactor:` → Refactorizaciones
- `docs:` → Documentacion
- `test:` → Tests

### 2.3 Generar changelog entries

Para cada cambio significativo, crear entrada con formato:
```yaml
- "tipo: descripcion clara y concisa"
```

**Reglas:**
- Maximo 15 entries (agrupar cambios menores)
- Cada entry empieza con `feat:`, `fix:`, `refactor:`, `docs:`, o `test:`
- Descripcion en ingles (consistente con changelog existente)
- No incluir merges, bumps, ni commits de infraestructura triviales

---
