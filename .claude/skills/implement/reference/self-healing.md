# /implement · Self-Healing

> Referencia de `/implement` (US-158 · UC-15802). Se lee cuando una fase, el lint, las pruebas o el CI
> fallan. Texto de la versión 6.58.2, movido sin cambios.

## Self-Healing Protocol

Cuando una fase falla, el sistema intenta auto-recuperarse antes de pedir intervención humana.

### Nivel 1: Auto-Fix (automático, sin preguntar)

Para errores de lint/format:
1. Ejecutar auto-fix del stack:
   - Flutter: `dart fix --apply && dart format .`
   - React: `npx eslint --fix . && npx prettier --write .`
   - Python: `ruff check --fix . && ruff format .`
   - GAS: `npx eslint --fix .`
2. Re-ejecutar validación
3. Si pasa → continuar. Si falla → escalar a Nivel 2

### Nivel 2: Diagnóstico + Fix (automático, 1 intento)

Para errores de compilación o imports:
1. Leer el error completo (primeras 50 líneas)
2. Identificar la causa raíz:
   - Import faltante → añadir import
   - Tipo incorrecto → corregir tipo
   - Archivo referenciado no existe → crear stub o corregir path
   - Dependencia faltante → añadir a pubspec/package.json/requirements
3. Aplicar fix
4. Re-ejecutar validación
5. Si pasa → continuar. Si falla → escalar a Nivel 3

### Nivel 3: Rollback parcial (automático, último recurso)

Si el error persiste tras Nivel 2:
1. Guardar checkpoint con status "failed" y error details
2. `git stash` los cambios de la fase actual
3. Registrar en `.quality/evidence/${feature}/healing.jsonl`:
   ```jsonl
   {"phase": N, "error": "...", "level": 3, "action": "rollback", "timestamp": "..."}
   ```
4. Intentar la fase una vez más desde cero (fresh attempt)
5. Si falla de nuevo → escalar a Nivel 4

### Nivel 4: Intervención humana (reportar y pausar)

Si nada funciona:
1. Guardar checkpoint con status "needs_human" y full error context
2. Generar `.quality/evidence/${feature}/error_report.md` con:
   - Fase que falló y número de intentos
   - Error completo
   - Fixes intentados
   - Archivos modificados en la fase
   - Sugerencia de resolución
3. Reportar al usuario: "Phase {N} failed after 2 attempts. See error report at .quality/evidence/{feature}/error_report.md"
4. Preguntar: "¿Quieres que intente un approach diferente, o prefieres intervenir manualmente?"

### Retry Budget

- Máximo 2 intentos completos por fase (original + 1 retry)
- Máximo 3 auto-fixes de lint por fase
- Si 2 fases consecutivas fallan → detener pipeline y generar report completo
- Total de auto-heals por implementación: máximo 8

### Logging

TODOS los intentos de self-healing se registran en `.quality/evidence/${feature}/healing.jsonl`:
```jsonl
{"phase": 1, "error": "dart analyze: 3 errors", "level": 1, "action": "dart fix --apply", "result": "resolved", "timestamp": "..."}
{"phase": 3, "error": "build failed: missing import", "level": 2, "action": "added import to user_bloc.dart", "result": "resolved", "timestamp": "..."}
```

### Error en generacion Stitch

```
1. Registrar el error
2. Reintentar UNA vez
3. Si falla de nuevo:
   - Continuar con las demas pantallas
   - Reportar pantallas fallidas al final
   - La implementacion continua sin esos diseños
```

### Tests no alcanzan 85% coverage

```
1. Identificar archivos sin coverage
2. Generar tests adicionales (hasta 3 intentos)
3. Si no se alcanza:
   - Reportar coverage actual
   - Listar archivos que necesitan tests
   - Crear la PR de todas formas con nota sobre coverage
```

### Conflictos de merge

```
1. NO resolver automaticamente
2. Reportar los archivos en conflicto
3. Pedir al usuario que resuelva
4. Continuar despues de la resolucion
```

---
