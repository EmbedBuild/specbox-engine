# /implement · Pruebas: Pasos 6.5 y 7

> Referencia de `/implement` (US-158 · UC-15802). La verificación medida de las pantallas (solo con
> pantallas) y las pruebas, la cobertura y el lint. Texto de la versión 6.58.2, movido sin cambios.

## Paso 6.5: Verificación de pantallas (US-91 · UC-9102)

> Solo si la UC tiene pantallas (hubo design-to-code en el Paso 4). Va aquí y no al final del
> Paso 4 porque la pantalla ya está integrada y se puede servir; lo que se corrija pasa después por
> los tests (Paso 7) y por las puertas 7.7 y 7.8. Usa `/design-review verify`
> (`design-review/reference/verify.md`).

### 6.5.0 Modo

`.claude/settings.local.json` → `specbox.design_review.mode`. Cambiarlo no exige tocar esta skill.

| Modo | Qué pasa con un «Block» o un «Needs changes» |
|------|----------------------------------------------|
| `warn` (por defecto) | Va a la descripción de la PR y a la evidencia de la UC; no impide el merge |
| `block` | Un «Block» para antes de crear la PR o de pasar la UC a revisión (lo hace cumplir el hook `design-review-gate.mjs`) |
| `off` | No se verifica |

### 6.5.1 Servir la pantalla

1. **Brief.** Si no existe `doc/design/{feature}/{pantalla}.brief.md`, ejecutar antes
   `/design-review brief {pantalla}`: sin brief, el revisor no sabe qué tenía que resolver.
2. **Levantar la app como la levantan las e2e del proyecto:** el `webServer` de
   `playwright.config` (su `command` y su `url`) o, sin él, el servidor de desarrollo. En segundo
   plano, esperando a que la URL responda.
3. **URL de la pantalla:** la `baseURL` más la ruta registrada en el Paso 6.1. Si necesita sesión o
   datos, los mismos que usan las e2e (su `storageState` o su semilla), nunca datos inventados.

### 6.5.2 Medir

Desde la raíz del proyecto, para que use su Playwright:

```bash
node ~/.claude/skills/design-review/scripts/verify.mjs <url> \
  --out doc/design/{feature}/verify --name {pantalla} --format jpeg \
  --brief doc/design/{feature}/{pantalla}.brief.md
```

- Con `--brief`, también la pantalla después de cada interacción de su brief (UC-13404), con sus
  capturas.
- Reglas con su ubicación a 1440, 1024, 768, 390 y 320 px (los dos últimos, como móvil táctil), y
  el zoom al 200 % a 1440 aparte (UC-13401).
- El **pulido medible** no es una pasada aparte: va en las mismas reglas (`area-pulsacion` a 44 px
  en táctil, `estados-controles` para `:active`, `:focus-visible` y `:disabled`,
  `movimiento-reducido` y `cifras-tabulares`) y en los criterios 6 y 8 de la rúbrica.
- Las capturas en JPEG se versionan con la UC: así la PR y la evidencia las pueden enlazar.
- Código de salida 2 = el proyecto no tiene Playwright: seguir sin capturas y decirlo en el veredicto.
- **Flutter** (`pubspec.yaml`): la pantalla no se sirve; se pinta con las pruebas de widgets. Una
  vez por pantalla, `verify-flutter.mjs init` crea su prueba de captura con el tema y los datos de
  prueba del proyecto, y el destino de `verify.mjs` pasa a ser esa prueba (`…_design_review_test.dart`):
  capturas a 390 y 820, desbordamientos con su línea y las reglas en Dart (48 dp, escala de texto,
  movimiento). Ver `design-review/reference/flutter.md`.

### 6.5.3 El veredicto, solo con lo medido (UC-14903)

Sin revisor aislado: desde la 6.53.0 el veredicto sale solo de las reglas medidas, y el juicio visual
de lo que no se mide queda en la aceptación de la persona (Paso 8.5.1c).

1. La lista de la pantalla (US-133): `node ~/.claude/skills/design-review/scripts/checklist.mjs
   list doc/design/{feature}/{pantalla}.brief.md --platform web > doc/design/{feature}/verify/{pantalla}-lista.json`
   (`--platform flutter` en Flutter). Si el brief no tiene lista, se escribe antes, a partir del brief.
2. **El veredicto lo calcula** `verdict.mjs --solo-medidas` con la lista, el JSON de verify y el código
   (`design-review/reference/verify.md`, sección 2): «Block» si falla un punto esencial medido (el
   desbordamiento), «Needs changes» si falla otro punto medido, «Approve» si no. Nunca sale «sin
   veredicto».

```bash
node ~/.claude/skills/design-review/scripts/verdict.mjs --solo-medidas \
  --verify doc/design/{feature}/verify/{pantalla}-verify.json \
  --checklist doc/design/{feature}/verify/{pantalla}-lista.json --code <fichero de la pantalla> \
  --out doc/design/{feature}/verify/{pantalla}-veredicto.json
```

3. Escribir `doc/design/{feature}/{pantalla}.verify.md` con la plantilla de la referencia: la línea
   «Total · Tarea · Estética · Veredicto», los puntos medidos y los tres problemas prioritarios
   (`prioridades` del JSON).

### 6.5.4 Corregir lo medido (si el veredicto no es «Approve»)

1. La misma sesión arregla los puntos que no cumplen (`fallan` en el JSON del veredicto, cada uno
   con su zona) con las reglas de `design-review/reference/rubric.md`:
   - **sin datos inventados:** si un punto pide un dato que ni el brief ni el PRD dan, la pantalla
     lo muestra como pendiente con un marcador visible (`[DATO REAL: …]`) y se avisa al usuario;
   - los valores, de los tokens del sistema (D18);
   - lo que no se aplique queda en el `.verify.md` con su motivo.
2. Medir otra vez, con la medición anterior y las fuentes, y recalcular con `--solo-medidas`:

```bash
node ~/.claude/skills/design-review/scripts/verify.mjs <url> \
  --out doc/design/{feature}/verify --name {pantalla}-r1 --format jpeg \
  --previous doc/design/{feature}/verify/{pantalla}-verify.json \
  --sources doc/design/{feature}/{pantalla}.brief.md,<ruta del PRD>
```

   Cada cifra de `dato_sin_fuente` es un defecto del criterio 1 hasta que se diga de dónde sale.
3. `.verify.md` actualizado con la ronda 1. **No hay ronda 2:** lo que quede va al veredicto y a la
   evidencia.

### 6.5.5 Evidencia

1. **En los AC de la UC que tocan la pantalla**, al marcarlos en el Paso 7.7, una evidencia por
   pantalla:

```
mark_ac(board_id, uc_id, ac_id, passed, evidence={
  "type": "screenshot",
  "label": "Verificación de {pantalla}: {veredicto} · {N}/40",
  "link": "https://github.com/{repo}/blob/{tested_commit}/doc/design/{feature}/verify/{pantalla}-390.jpg",
  "detail": "{tres problemas prioritarios}; hallazgos: {regla: n, ...}; informe: doc/design/{feature}/{pantalla}.verify.md",
  "commit": "{tested_commit}",
  "repo": "{repo}"
})
```

   `tested_commit` y `repo` salen de `.quality/evidence/{feature}/tested_commit.json` (Paso 7.5.11).
   El enlace apunta a ese commit y no a `main` (UC-11702): `main` se mueve, y el recibo tiene que
   seguir enseñando lo que se comprobó. Con la fusión squash el commit de la rama no queda en `main`,
   pero GitHub lo conserva por la PR y el enlace sigue abriendo.
2. **En la UC:** `attach_evidence(board_id, uc_id, "uc", "ag09", <los .verify.md de la UC>,
   summary="Verificación de pantallas: {veredictos}")`.
3. **En la PR:** la sección «Design Review» del Paso 8.3. Con `warn`, un «Block» o un «Needs changes»
   también va ahí, a la vista, sin impedir el merge.

### 6.5.6 Commit

```bash
git add doc/design/{feature}/
git commit -m "design({feature}): verificación de pantallas"
```

---

## Paso 7: QA y Validacion

> **Es de la sesión principal (US-157).** La batería entera, la cobertura, el CI local (7.6), la
> mutación, las e2e y la aceptación (7.5) las lanza la sesión principal cuando terminan las fases.
> Un subagente (AG-04 incluido) solo prueba lo que toca; `subagent-guard` le deniega el CI local, la
> mutación y las e2e.

### 7.1 Ejecutar tests

```bash
# Flutter
flutter test --coverage
lcov -l coverage/lcov.info | tail -1  # Verificar >= 85%

# React
npx jest --coverage --passWithNoTests

# Python
pytest --cov --cov-report=term-missing

# Apps Script
npm run test
```

### 7.2 Verificar coverage minimo

**Cobertura minima**: 85%

Si la cobertura es menor:
1. Identificar archivos sin cobertura
2. Generar tests adicionales
3. Re-ejecutar hasta alcanzar 85%

### 7.3 Lint final

```bash
# Flutter
dart analyze

# React
npx eslint . && npx tsc --noEmit

# Python
ruff check . && mypy .

# Apps Script
npm run lint
```

### 7.4 Commit de tests

```bash
git add .
git commit -m "test({feature}): add tests with 85%+ coverage"
```

---
