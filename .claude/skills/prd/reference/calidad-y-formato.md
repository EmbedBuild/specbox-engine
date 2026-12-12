# /prd · Calidad, formato y épica: Pasos 2.5 a 2.7

> Referencia de `/prd` (US-158 · UC-15803). Antes de sembrar. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 2.5: Validar Calidad de Definicion (se impone en start_uc)

> Antes de crear el Work Item, validar que los acceptance criteria permiten testing automatizado.
> La medida es `validate_ac_quality`: su lista `failed` dice que criterios no pasan. En /prd el
> gate avisa y /prd itera hasta que `failed` sale vacia (Paso 2.5.7). Lo impone `start_uc`
> (UC-12301): con la medida `spec_quality` del tablero en «block», una UC sin criterios o cuyos
> criterios no llegan al umbral del proyecto (1,0 por defecto) no arranca y devuelve
> `AC_QUALITY_BELOW_THRESHOLD` con cada criterio que falla; en «warn» arranca y lo avisa.
> `import_spec` devuelve el resultado de cada UC en `spec_gate`: si una sale con
> `meets_threshold: false`, reescribir sus criterios antes de seguir.

### 2.5.1 Asignar ID a cada criterio

Numerar cada criterio funcional: AC-01, AC-02, AC-03...
En modo spec-driven, los IDs ya vienen de Trello — mantenerlos.
Excluir criterios tecnicos genericos ("compila sin errores", "85% coverage") — estos NO cuentan como funcionales.

### 2.5.1b Decidir cómo se comprueba cada criterio (UC-12307)

Para cada criterio, decidir **antes de sembrarlo** cómo se va a comprobar, y pasarlo como
`verification` al sembrar (`import_spec` con `{text, verification}`, o `add_ac(verification=…)`):

| Valor | Cuándo |
|-------|--------|
| `automated_test` | Una prueba que corre sola lo demuestra (unitaria, de integración, e2e, Gherkin) |
| `manual_test` | Una persona lo prueba a mano y deja un recibo (nota, enlace o captura) |
| `review` | Se comprueba leyendo: código, diseño, documento o contrato |
| `measurement` | Una medida con cifra: tiempo, tamaño, cobertura, número de filas… |

- Un criterio sin `verification` sale en `validate_ac_quality` con el aviso `no_verification`
  (no cuenta para el umbral). Para corregirlo sin reimportar: `update_ac(verification=…)` o
  `update_ac_batch` con `verification` en cada entrada.
- Los criterios sembrados antes de la 6.40.0 no tienen el campo y no reciben el aviso.
- Trello y Plane no lo guardan: la respuesta dice `verification_not_stored`.

### 2.5.2 Evaluar cada criterio funcional

Para cada AC-XX, evaluar 3 metricas (0-2):

| Metrica | 0 (RECHAZAR) | 1 (ACEPTABLE) | 2 (IDEAL) |
|---------|-------------|----------------|-----------|
| **Especificidad** | Vago: "funciona bien", "gestiona datos" | General: "mostrar lista de propiedades" | Preciso: "listado paginado de 20 propiedades con foto thumbnail, nombre y precio" |
| **Medibilidad** | Subjetivo: "es rapido", "user-friendly" | Parcial: "carga en poco tiempo" | Cuantificado: "carga inicial < 2s en 4G" |
| **Testabilidad** | No verificable: "buena experiencia" | Solo manual: "el formulario valida campos" | Automatizable: "mostrar error inline rojo bajo el campo si email no contiene @ al perder foco" |

### 2.5.3 Validar cobertura funcional

- Cada Use Case (UC-XXX) DEBE tener al menos 1 criterio AC-XX asociado
- Si un UC no tiene criterio → RECHAZAR
- Ratio minimo: criterios funcionales / use cases >= 1.0

### 2.5.4 Calcular veredicto

```
SI algun criterio tiene score 0 en cualquier metrica → RECHAZAR
SI promedio general de los 3 scores < 1.5 → RECHAZAR
SI algun Use Case no tiene criterio AC-XX → RECHAZAR
ELSE → APROBADO
```

### 2.5.5 Si RECHAZADO

1. Mostrar tabla de evaluacion por criterio:

```
| AC-XX | UC | Especificidad | Medibilidad | Testabilidad | Veredicto |
|-------|-----|--------------|-------------|--------------|-----------|
| AC-01 | UC-001 | 2 | 1 | 2 | OK |
| AC-02 | UC-002 | 0 | 0 | 0 | RECHAZADO |
```

2. Para cada criterio rechazado, proponer una version mejorada concreta
3. Preguntar: "Acepta las mejoras sugeridas o prefiere redactar manualmente?"
4. Aplicar correcciones y re-evaluar
5. NO crear Work Item hasta que pase
6. Maximo 3 iteraciones. Si tras 3 no pasa → pedir al usuario que defina los criterios manualmente

### 2.5.6 Validar seccion Audiencia (para VEG)

Evaluar la seccion "Audiencia" del PRD:

```
Hay seccion Audiencia?
├── NO → WARNING (no bloqueante): VEG se desactiva en /plan, pipeline legacy
├── SI → Hay al menos 1 target?
│   ├── NO → WARNING: VEG desactivado
│   └── SI → Hay ICPs con JTBD?
│       ├── SI → Validar que cada ICP tiene JTBD racional Y emocional
│       │   ├── Faltan JTBDs → RECHAZAR para Modo 3 (ICP), aceptar para Modo 1/2
│       │   └── Completos → OK para cualquier modo VEG
│       └── NO → OK para Modo 1 (uniforme) o Modo 2 (por perfil)
```

Incluir en el reporte:
```
VEG Readiness: {ENABLED (Modo X) / DISABLED (sin targets)}
Targets definidos: {N}
ICPs definidos: {N}
```

### 2.5.7 Si APROBADO

Continuar a Paso 3 con los AC-XX numerados incorporados al PRD.
Reportar:
```
Definition Quality Gate: APROBADO (start_uc lo vuelve a comprobar al arrancar cada UC)
validate_ac_quality: {passed}/{total} pasan · failed {0} · warnings {N}
Criterios funcionales: {N} (promedio: {score}/2.0)
Cobertura: {N} Use Cases cubiertos de {M}
VEG Readiness: {ENABLED (Modo X) / DISABLED}
```

---

## Paso 2.6: Comprobar el formato del PRD (UC-12304)

> El PRD dice **qué**; el plan, **cómo**. Las plantillas escriben la marca
> `<!-- @specbox:prd format="2" -->` justo debajo del título: no la quites.

1. Con el PRD escrito, llama a `check_prd_format(prd_content=<texto del PRD>)` (pura: no lee el
   tablero ni el disco ni guarda nada).
2. Corrige cada aviso antes de sembrar:
   - `paths_outside_restrictions`: una ruta de fichero fuera de «Restricciones de implementación».
     Llévala al plan o, si este cambio obliga a respetarla, a esa sección.
   - `missing_pending_section`: hay marcas `[POR DECIDIR: …]` sin la sección «Pendiente de decidir».
   - `missing_alternatives`: falta «Alternativas descartadas». Rellénala con lo que se descartó en la
     conversación o en el discovery, o escribe «Ninguna» (UC-12303).
3. Un PRD sin marca es de formato 1 (los de antes): `format_version: 1` y ningún aviso.

---

## Paso 2.7: Épica de cada historia (D20 · US-78)

Antes de crear nada, cada historia tiene que saber a qué épica pertenece (o que no tiene):

1. Si el PRD ya declara la épica de cada historia (sección «Épicas» y `· épica EP-NN` en cada
   US), no preguntes: usa esa declaración.
2. Si no, llama a `list_epics(board_id)` y pregunta al usuario con las opciones reales:
   «¿Se suma a una épica existente (EP-NN — nombre) o abre una nueva?» (`decision_key`
   `feature_epic_assignment`, nunca auto). Una épica nueva necesita nombre y objetivo; el enlace
   es el PRD que estás escribiendo.
3. Anota el resultado en la sección «Épicas» del PRD.

Al sembrar (`import_spec`):

```json
{
  "epics": [{"name": "Épicas", "objective": "…", "link": "doc/prd/<feature>/prd.md"}],
  "user_stories": [
    {"us_id": "US-78", "name": "Cada historia pertenece a una épica", "epic": "Épicas",
     "exclusions": ["…lo que la historia deja fuera (de «No incluye»)"],
     "use_cases": [{"uc_id": "UC-7801", "name": "…", "satellite": "engine", "acceptance_criteria": [
       {"text": "…", "verification": "automated_test"},
       {"text": "…", "verification": "manual_test"}
     ]}]}
  ]
}
```

- Cada criterio va como `{text, verification}` con la forma de comprobación decidida en el
  Paso 2.5.1b; un criterio como texto suelto también se acepta, pero queda con el aviso
  `no_verification`.
- Cada historia lleva `exclusions` con lo que su sección «No incluye» deja fuera. Una historia sin
  exclusiones se crea igual, pero `import_spec` la devuelve en `warnings` con `no_exclusions`; se
  corrige sin reimportar con `update_us(exclusions=[...])`.

- `epics` crea las que no existen y reutiliza las que sí (por `epic_id` o por nombre); `epic`
  en cada historia acepta EP-NN o el nombre. La respuesta trae `epics.created/reused/assigned`.
- **Volver a sembrar una historia que ya existe (UC-12501).** Una UC que ya está en el tablero no
  se toca: `import_spec` la devuelve en `warnings` con `uc_exists` y su diferencia (`name`,
  `fields`, `criteria_added`, `criteria_missing`, `verification_changed`). Las UC nuevas se crean
  igual. Enséñale a la persona la diferencia de cada UC y, solo si la acepta, repite con
  `on_existing_uc="apply"`: añade los criterios nuevos con el siguiente id libre (se emparejan por
  texto, así que los que ya estaban conservan su id) y nunca reescribe ni retira uno. Para
  reescribir uno, `update_ac`; para retirarlo, `delete_ac` con su motivo (obligatorio): el retirado
  queda visible en `get_uc` (`retired_criteria`) y su id no se vuelve a usar.
- **El título de la historia no lleva el satélite entre corchetes** (nada de `[engine][cloud]`):
  el satélite va en cada caso de uso (`satellite`), y `import_spec` quita esas marcas si llegan.
- El nombre va sin el identificador delante: el engine pone «US-78: …» una sola vez.
