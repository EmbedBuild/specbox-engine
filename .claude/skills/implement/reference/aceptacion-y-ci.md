# /implement · Aceptación y CI local: Pasos 7.5 a 7.8

> Referencia de `/implement` (US-158 · UC-15802). El contrato y las pruebas de aceptación de cada criterio,
> el CI local en la sesión principal, el recibo de cada criterio y la puerta del sistema de diseño. Movido
> del núcleo en la 6.58.2; `correspondencia.md` dice dónde estaba cada paso.

## Paso 7.5: Acceptance Tests con Gherkin BDD (en esta misma sesión)

> Generar y ejecutar tests BDD en formato Gherkin que validen los criterios de la UC.
> Los criterios salen del tablero (`get_uc`). Sin criterios no hay pruebas de aceptación: la UC para y se piden.
>
> **Sin agente aparte (UC-14903).** El contrato y las pruebas de aceptación los escribe la misma
> sesión que implementa, junto a sus pruebas: no se lanza AG-09a. `agents/acceptance-tester.md` queda
> como guía de cómo escribirlas.

### 7.5.0 El contrato de cada criterio, antes de las pruebas (UC-12801)

> Las pruebas se generan desde el **contrato** de cada criterio, no directamente desde su texto. La
> medida `contract_first` (desde 6.49.0, «warn» por defecto; modo en `get_enforcement_policy`)
> decide si una UC sin contrato completo pasa a generar pruebas.

0. **Por defecto, siempre** (`acceptance.contract: true` en `.claude/settings.json`; la plantilla lo
   trae así). La medición de UC-12801 (5 UC, 50 fallos sembrados, dos pasadas por brazo) dio 94 de
   100 detectados con contrato frente a 91 sin él, sin falsos positivos en ninguno
   (`.quality/evidence/UC-12801/contract-eval/report.md` del engine). Un proyecto que ponga
   `acceptance.contract: false` lo salta, y entonces pone también la medida `contract_first` en «off».
1. Con los criterios vigentes de la UC (`get_uc`, sin los retirados), esta misma sesión escribe
   `.quality/evidence/{feature}/acceptance/contract.json` (formato en
   `doc/specs/results-json-spec.md`, «Contrato de cada criterio»). Por cada criterio:
   - `pre`: lo que tiene que ser cierto antes (datos, sesión, estado), cada una con su id
     (`AC-01.pre1`) y su texto.
   - `post`: lo observable que la prueba comprueba después (`AC-01.post1`, …), con su valor.
   - `undefined`: lo que el criterio no dice (límites, errores, concurrencia, vacíos). Lista
     vacía si no hay nada, pero se escribe.
2. `check_acceptance_contract(contract_content=<contract.json>, uc_criteria=[<ids de get_uc>],
   uc_id=<UC>)`:
   - `ok: true` → 7.5.1.
   - `ok: false` → corrige lo que dicen `missing`, `incomplete` e `invalid` y vuelve a llamarla.
     Con `contract_first` en «block» no se genera ninguna prueba hasta `ok: true`; en «warn» se
     sigue, el informe de aceptación enseña «Sin contrato» en esos criterios y el resumen lo avisa.
3. Si algo de `undefined` cambia lo que el criterio espera, es una decisión de producto:
   pregúntala (o aplázala en la cola de decisiones), no la decidas dentro de la prueba.
4. Cada escenario cita lo que comprueba (7.5.2) y, tras ejecutar (7.5.6),
   `check_acceptance_contract(..., results_content=<results.json>)` y
   `validate-results-json.js --check-contract <contract.json>` dicen qué prueba no cita su `pre` y
   su `post` o cita una condición que no es de su criterio.

### 7.5.1 Localizar PRD

```
¿Cómo encontrar el PRD?
├── Spec-Driven (Trello/Plane/FreeForm)
│   └── get_evidence(board_id, us_id, "us", "prd") → extraer PRD adjunto
├── Existe doc/prd/{feature}.md o doc/prd/PRD_{feature}.md
│   └── Leer directamente
├── Existe en attachment de la US card/item
│   └── Descargar y leer
└── No hay PRD
    ├── La UC tiene `no_prd_reason` (por ejemplo, nació con /fix) → seguir con los criterios de `get_uc`
    └── Sin motivo → parar y decir: «Esta UC no tiene PRD ni motivo. Ejecuta /prd, o apunta el motivo con
        update_uc(no_prd_reason=…).»
```

Extraer sección "Criterios de Aceptación > Funcionales":
- Extraer cada AC-XX con su descripción
- Ignorar sección "Técnicos"
- Los criterios que cuentan son los de la UC en el tablero (`get_uc`); si la UC no tiene ninguno, para y pídelos
- Los dos formatos del PRD se leen igual (UC-12304): la marca `<!-- @specbox:prd format="2" -->`
  es un comentario bajo el título y no mueve los AC-XX; un PRD sin marca (formato 1) sigue valiendo.
  El stack y los ficheros salen del plan, no del PRD.

### 7.5.2 Generar archivos .feature

Escríbelos en esta misma sesión, con la guía de `agents/acceptance-tester.md` (no se delega).

Generar un archivo `.feature` por cada UC del plan actual, con un `Escenario` por cada AC-XX:

```gherkin
# language: es
@US-XX @UC-XXX
Característica: {Título del UC-XXX}

  @AC-01 @pre:AC-01.pre1 @post:AC-01.post1
  Escenario: {Descripción del AC-01}
    Dado ...
    Cuando ...
    Entonces ...

  @AC-02 @pre:AC-02.pre1 @post:AC-02.post1
  Escenario: {Descripción del AC-02}
    Dado ...
    Cuando ...
    Entonces ...
```

**Reglas:**
- Tags obligatorios: `@US-XX`, `@UC-XXX`, `@AC-XX` en cada escenario
- Con contrato (7.5.0), cada escenario cita la precondición y la postcondición que comprueba:
  `@pre:AC-NN.preN @post:AC-NN.postN`, de su propio criterio (UC-12801). En Maestro y Patrol, sin
  etiquetas, un comentario `# contract: AC-01.pre1, AC-01.post1` en la cabecera del flujo o
  `// contract: …` justo encima del test
- Idioma obligatorio: `# language: es`
- Un `.feature` por UC, un `Escenario` por AC-XX

**Ubicación por stack:**

| Stack | Directorio |
|-------|-----------|
| Flutter | `test/acceptance/features/` |
| React | `tests/acceptance/features/` |
| Python | `tests/acceptance/features/` |
| GAS | `tests/acceptance/features/` |

### 7.5.3 Generar step definitions

Generar step definitions usando el framework BDD nativo del stack:

**Flutter (Playwright E2E contra CanvasKit web build):**
- Step file: `e2e/acceptance/steps/UC-XXX_steps.ts`
- Framework: `playwright-bdd` + `@playwright/test`
- Reutilizar `e2e/acceptance/steps/common_steps.ts` si existe
- Screenshot: via `evidenceStep()` en cada paso (PASS y FAIL)
- Traces: `retain-on-failure`
- Reporter: `html` + `json` (los dos)
- Pre-requisito: `flutter build web --web-renderer canvaskit --release`
- Selectores: `getByRole()` semánticos (CanvasKit no genera DOM)

**React (Playwright E2E real):**
- Step file: `tests/acceptance/steps/UC-XXX_steps.ts`
- Framework: `playwright-bdd` + `@playwright/test`
- Reutilizar `tests/acceptance/steps/common_steps.ts` si existe
- Screenshot: via `evidenceStep()` en cada paso (PASS y FAIL)
- Traces: `retain-on-failure`
- Reporter: `html` + `json` (los dos)

**Python (pytest-bdd):**
- Step file: `tests/acceptance/steps/UC_XXX_steps.py`
- Framework: `pytest-bdd`
- Reutilizar `tests/acceptance/steps/common_steps.py` si existe
- Evidence: request/response log por escenario

**GAS (jest-cucumber):**
- Step file: `tests/acceptance/steps/UC-XXX_steps.ts`
- Framework: `jest-cucumber`
- Reutilizar `tests/acceptance/steps/common_steps.ts` si existe

### 7.5.4 Instalar dependencias BDD (si no están)

Verificar que las dependencias BDD están instaladas. Si no, instalarlas:

```bash
# Flutter
flutter pub add --dev bdd_widget_test

# React
npm install -D playwright-bdd

# Python
pip install pytest-bdd

# GAS
npm install -D jest-cucumber
```

### 7.5.5 Ejecutar tests

```bash
# Flutter
flutter test test/acceptance/ --reporter json > reports/cucumber-report.json

# React
npx bddgen && npx playwright test tests/acceptance/ --reporter=json

# Python
pytest tests/acceptance/ --cucumberjson=reports/cucumber-report.json

# GAS
npx jest tests/acceptance/ --json --outputFile=reports/cucumber-report.json
```

**E2e de navegador rápidas y fiables (UC-14804).** Con los módulos de `npx specbox e2e instalar` en
`<carpeta del playwright.config>/e2e/specbox/`:

- **Durante la UC**, `npx specbox e2e afectadas --uc UC-XXX` lanza solo las pruebas etiquetadas
  `@UC-XXX` y las que recorren los ficheros cambiados desde la rama base, y enseña la lista antes de
  empezar. Sin mapa (`.quality/e2e/mapa.json`), o con un fichero cambiado que el mapa no conoce, lanza
  la batería entera, dice por qué y guarda el mapa nuevo (cobertura JS de cada prueba en Chromium).
  `--listar` solo enseña la lista.
- **PHP (UC-15401)**: en un proyecto con PHPUnit, `npx specbox phpunit afectadas --uc UC-XXX` hace lo
  mismo con la cobertura por prueba de la última batería con pcov (`coverage/infection/coverage-xml`, la
  del CI local de Laravel): las pruebas que recorren lo cambiado y las del grupo de la UC
  (`#[Group('UC-XXX')]`). Sin cobertura, o con un fichero que no conoce, la batería entera y por qué.
- **Antes de la PR**, la batería entera (`npx playwright test`): con `configBase()` de `paralelo.mjs`
  va en paralelo con un proceso por núcleo libre y un reintento. Cada prueba crea sus datos con el
  fixture `datos` de `datos-propios.mjs` (un prefijo único), así que dos ejecuciones seguidas sobre la
  misma base local dan lo mismo sin limpiarla.
- **Inestables:** una prueba que falla y pasa al repetirla queda en `.quality/e2e/inestables.json` y
  en el resumen, con su nombre, y no bloquea; dilo en el informe de la UC. Una que falla también al
  repetirla es un fallo.
- **Contrato:** una UC que añade o cambia una llamada a una API lleva su prueba de contrato contra la
  API y la base locales (`comprobarContrato` de `contrato.mjs`); el plan la declara en **Ficheros:**.

### 7.5.6 Recopilar evidencia

Guardar en `.quality/evidence/{feature}/acceptance/`:
- Screenshots automáticos en cada Escenario (AC-01.png, AC-02.png...)
- JSON report en formato Cucumber estándar (`cucumber-report.json`)
- Traces (solo Playwright)

### 7.5.7 Generar HTML Evidence Report (Flutter y React OBLIGATORIO)

> Para Flutter y React, generar informe HTML self-contained con screenshots base64.
> El humano abre este archivo en su browser para validar calidad visual del E2E.

1. Leer `results.json` de `.quality/evidence/{feature}/acceptance/`
2. Para cada AC-XX con screenshot → leer PNG, convertir a base64
3. Generar HTML usando el template definido en `agents/acceptance-tester.md` seccion 8
4. Guardar en `.quality/evidence/{feature}/acceptance/e2e-evidence-report.html`

**El informe DEBE incluir:**
- Pass rate (%) con color verde/amarillo/rojo
- Card por cada AC-XX con: status badge, screenshot embebido, steps, duration y su **contrato**
  (precondiciones, postcondiciones con las que comprueba esa prueba marcadas, y lo no definido; o
  «Sin contrato para este criterio»). Los generadores de Maestro, Patrol y Python lo leen de
  `contract.json` junto al informe (UC-12801)
- Error details con stack trace para los FAIL
- Resumen de viewports testeados

### 7.5.8 Generar PDF de evidencia

Generar PDF con estructura:
- **Titulo**: Acceptance Tests — {feature} / UC-XXX
- **Resumen**: Total escenarios, pasados, fallidos, pass rate
- **Tabla AC**: AC-XX | Descripcion | Resultado (PASS/FAIL)
- **Detalle por escenario**: Steps ejecutados, screenshot path, logs
- **Footer**: Timestamp, branch, commit SHA

Guardar en `.quality/evidence/{feature}/acceptance/acceptance-report.pdf`

### 7.5.9 Adjuntar evidencia (si spec-driven)

Si el flujo es spec-driven (tiene board_id y UC card):
```
attach_evidence(board_id, uc_id, "uc", "ag09", <Markdown del informe: resumen, tabla AC y el contrato de cada criterio>)
```

El tipo es `ag09` (el servidor acepta `prd`, `plan`, `ag09`, `delivery` y `feedback`; `acceptance`
respondía `INVALID_EVIDENCE_TYPE`). El Markdown lleva el contrato de cada criterio (`pre`, `post`
y `undefined`) junto a su resultado, para que quede en la evidencia de la UC (UC-12801).
Agregar comentario estructurado en la card del UC:
```
Acceptance Tests — UC-XXX
{N} passed / {M} failed | Pass rate: XX%
Evidencia adjunta: acceptance-report.pdf
HTML report: .quality/evidence/{feature}/acceptance/e2e-evidence-report.html
```

### 7.5.10 Commit

```bash
git add test/acceptance/ tests/acceptance/ e2e/acceptance/ .quality/evidence/{feature}/acceptance/
git commit -m "test(acceptance): E2E acceptance tests + evidence report for UC-XXX"
```

**NOTA (UC-12401)**: un acceptance test que falla no se esconde: su criterio se marca con
`"passed": false` en 8.5.1b, antes de fusionar, y el autopilot para ahí con el criterio que falla
en el informe. Aquí se reportan los fallos; en el Paso 7.7 el recibo de cada criterio es el
resultado de su prueba.

### 7.5.11 Commit comprobado (UC-11702)

Tras el commit de 7.5.10, `HEAD` es el código con el que se acaban de pasar las pruebas (7.1 y
7.5.5), con sus pruebas de aceptación dentro. Ese es el commit que llevan los justificantes de los
criterios:

```bash
TESTED_COMMIT=$(git rev-parse HEAD)
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)   # owner/nombre
printf '{"tested_commit":"%s","repo":"%s","branch":"%s"}\n' "$TESTED_COMMIT" "$REPO" \
  "$(git branch --show-current)" > .quality/evidence/{feature}/tested_commit.json
```

- Se apunta aquí, en la rama: los recibos de 8.5.1b lo usan antes de fusionar, y tras 8.5.3 `HEAD` ya no es el comprobado.
- Si una corrección de 7.7 cambia código, se vuelven a pasar las pruebas y se reescribe el fichero con
  el `HEAD` nuevo. Un commit posterior que no toca código (evidencia, docs) no lo cambia.
- El servidor del board no ve tu git: el commit solo llega si lo pone el recibo (`commit`, `repo`).

---

## Paso 7.6: Calidad en el CI local (sin AG-08)

> **UC-14903.** Ya no se lanza AG-08: lo que comprobaba (pruebas que no son triviales, cobertura sin
> exclusiones, capas, convenciones, código muerto) lo mide el CI local del proyecto, que es
> determinista y no gasta llamadas. `agents/quality-auditor.md` sigue para `/audit`.

1. `bash scripts/ci-local.sh` (o el `ci:local` del proyecto), en la sesión principal: nunca en un
   subagente ni en el encargo de una fase (US-157). Todo en verde; si un bloque falla, se corrige en
   esta sesión y se vuelve a pasar ese bloque. Máximo 2 intentos antes de parar e informar.
2. Si `veg_images_pending == true`, el resumen de la PR lo dice (Paso 3.5.4).
3. El resumen del CI (bloques y resultado) va a la PR, en «Test Plan».

---

## Paso 7.7: El recibo de cada criterio es su prueba (sin AG-09b)

> **UC-14903.** Ya no hay Acceptance Gate en un subagente: el veredicto de cada criterio es el
> resultado de su prueba de aceptación (Paso 7.5), y su recibo lo lleva en 8.5.1b (`test`,
> `files`, `phase`, `commit`, `repo`). PRD es obligatorio (el Paso 7.5 ya lo verificó).

1. Cada criterio vigente de la UC tiene al menos una prueba que lo cita (`results.json`) y el contrato
   está completo: `check_acceptance_contract(..., results_content=<results.json>)` con `ok: true`.
2. Un criterio cuya prueba falla se corrige en esta sesión (código o prueba, nunca para esconder el
   fallo) y se vuelven a pasar las de ese criterio. **Máximo 2 intentos**; si sigue fallando, se marca
   con `"passed": false` en 8.5.1b y se informa al humano.
3. Cada corrección queda registrada:

```bash
node .claude/hooks/implement-healing.mjs {feature} acceptance {level} "{action}" "{result}"
```

### 7.7a Implementation Status — modo freeform (v5.0 Spec-Code Sync)

Si el pipeline NO es spec-driven (no hay board_id ni Trello/Plane configurado):

1. Verificar que `agg.phase_deltas` (de `aggregate_phase_outputs`, Paso 5.1.1b) tiene al menos 1 entrada
2. Derivar `uc_id` del nombre del plan (e.g. `uc_001_plan.md` → `UC-001`) o usar `"FREEFORM"`
3. Obtener branch name actual: `git rev-parse --abbrev-ref HEAD`
4. Llamar a `write_implementation_status(project_path, uc_id, branch, phase_deltas=agg.phase_deltas,
   feature=feature_name)`: busca el PRD en `doc/prds/` y le añade la sección (con el MCP remoto, el
   PRD va en `files_content` y se escribe lo que vuelve en `files_changed`, como en 8.5.1a)
5. Commit del PRD actualizado:
   ```bash
   git add doc/prds/{prd_file}
   git commit -m "docs({feature}): add Implementation Status for {uc_id}"
   ```
6. Si la tool no encuentra PRD (`success: false`) → WARNING en output, no bloquear

En modo spec-driven, este paso se ejecuta en 8.5.3a en su lugar.

---

## Paso 7.8: Design System Gate (US-49 · UC-4902 — BLOQUEANTE si hay tokens)

> Solo si el proyecto tiene tokens del sistema (`design-system.tokens.json` en
> `doc/design/`, `src/styles/tokens/`, `apps/web/src/styles/tokens/`,
> `web/src/styles/tokens/`, `packages/tokens/dist/` o la raíz). Sin tokens, saltar:
> no hay sistema contra el que comparar.

Comprobar que el código de UI de la implementación no se sale del sistema, ANTES
de crear la PR o mover la UC a revisión:

1. Reunir los ficheros de UI cambiados en la rama:
   `git diff --name-only --diff-filter=ACMR main...HEAD` + cambios sin commit.
2. Llamar al informe de brecha visual con su contenido:

```
get_visual_gap_report(
  code_files={"<ruta>": "<contenido>", ...},
  system_tokens_content=<design-system.tokens.json>,
  system_tokens_path="<ruta relativa>"
)
```

3. Según `design_gate`:

```
├── "pass" → design_gaps.total == 0 y sin warnings → continuar a Paso 8
└── "block" → PARAR. Mostrar design_gaps.findings (fichero:línea, tipo, valor)
      y design_gaps.how_to_fix. Corregir cada hallazgo con los tokens del
      sistema (color → su clase o var(--…); fuente → familia del sistema;
      peso → el máximo del sistema o menos; gradiente → color de superficie),
      volver a pasar tests y lint, y repetir este paso. Máximo 2 intentos;
      después, reportar al humano con la lista.
```

Un valor deliberado (p. ej. el color de marca de un proveedor de pago) se marca en
su línea con `design-gate:ignore` y el motivo; un fichero de terceros entero, con
`design-gate:disable-file`. Nunca marcar para esquivar el gate.

> **Enforcement mecánico**: el hook `design-system-gate.mjs` (PreToolUse sobre
> `move_uc` a review/done, `complete_uc` y `gh pr create`) repite esta comprobación
> sobre los ficheros cambiados y **bloquea** (exit 2) en modo autopilot
> (`specbox.autopilot.level` distinto de `low`); fuera de autopilot solo avisa.
> `specbox.design_gate.mode` (`block` | `warn` | `off`) lo fija explícitamente.

---
