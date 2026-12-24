# /implement · El examen antes que el código: Paso 3.6

> Referencia de `/implement` (US-173 · UC-17301 y UC-17302). El contrato y las pruebas de cada criterio, antes de la primera
> línea de código. Los apartados 7.5.0 a 7.5.4 vienen del Paso 7.5 y conservan su número, el que citan los hooks, los agentes y
> los planes. El Paso 7.5 solo las ejecuta.

## Paso 3.6: El contrato y las pruebas de cada criterio, antes del código

> La misma sesión que escribe el código escribe sus pruebas. Si las escribe después, puede ajustar la prueba a lo que ha
> hecho y dar por bueno un criterio que no se cumple. Por eso van antes, en su propio commit.

Se hace en la sesión principal, con la rama creada y antes del Paso 4 y de lanzar ninguna fase. No necesita pantallas:
vale para todas las UC. Las de `/fix` tienen su propio orden y no pasan por aquí.

1. **El contrato** (7.5.0), con todos los criterios vigentes de la UC.
2. **Una prueba por criterio que se comprueba con una prueba automática** (7.5.1 a 7.5.4). Es el criterio cuya
   `verification` en `get_uc` es `automated_test`, y también el que no la declara.
   - El fichero lleva el id de la UC en su nombre o en su carpeta: `UC-701.feature`, `test_uc_701_total.py`,
     `uc-701-total.spec.ts`, `UC701TotalTest.php` o `.maestro/flows/UC-701_total/AC-01_total.yaml`. La de UC-7011 no
     vale para UC-701.
   - Cita la postcondición que comprueba: `@post:AC-01.post1`, o `contract: AC-01.post1` en un comentario.
   - Un proyecto sin carpeta de aceptación las pone donde tenga las suyas, con esas dos reglas.
3. **Los casos límite aceptados** en el plan, con el fichero y el nombre que trae `edge_cases.accepted` (Paso 0.4d).
4. **Los criterios `manual_test`, `review` y `measurement`** van en el contrato, pero no llevan prueba automática. No
   paran el código: la guarda los enseña como «sin prueba automática», y su recibo dice cómo se comprobaron (8.5.1b).
5. **Comprobar y confirmar** (3.6.1).
6. **Sellar el examen** (3.6.2), si el tablero es native.

`contract-first-guard` lo vigila con la medida `contract_first`: antes de escribir código mira que cada criterio
automático y cada caso límite aceptado tiene su prueba. En «warn» avisa una vez por sesión; en «block» detiene la escritura
y dice qué criterios faltan. La configuración de las pruebas y del CI (`playwright.config.ts`, `conftest.py`,
`scripts/ci-local/`…) no cuenta como código: se puede escribir antes.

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

### 3.6.1 Comprobar y confirmar, antes del primer código

1. **Ejecuta las pruebas una vez.** Tienen que fallar porque falta el código, no por un error de sintaxis, de datos o de
   entorno. Una que ya pasa se mira: o el criterio ya se cumplía, y se dice, o la prueba no comprueba nada.
2. **Que se puedan leer sin el código.** Una prueba que importa un módulo que aún no existe rompe el lint o la compilación
   (`dart analyze`, `tsc`). Se prueba por la interfaz (la pantalla, la API o la orden) o se importa dentro de la prueba.
3. **Confírmalas solas**, sin código en el mismo commit:

   ```bash
   git add <ficheros de prueba de la UC> .quality/evidence/{feature}/acceptance/contract.json
   git commit -m "test(UC-XXX): el contrato y las pruebas, antes del código"
   ```

4. **Desde aquí no se tocan.** Las fases hacen que pasen; el encargo de cada una lo dice (5.0). Si una prueba está mal, la
   corrige la sesión principal en otro commit, y la PR cuenta qué cambió y por qué.

### 3.6.2 Sellar el examen

> El sello guarda en el servidor la huella de cada fichero con el que se comprueba la UC: sus pruebas, los pasos
> compartidos, el contrato, el CI local, la configuración de las pruebas y las guardas. Así se ve si el examen cambia
> después. Solo salen rutas y huellas, nunca el contenido.

Con el commit de 3.6.1 hecho y antes del primer código:

```bash
node .claude/hooks/lib/examen.mjs sellar --uc {uc_id}
```

| Salida | Qué hacer |
|---|---|
| 0 | Seguir. El examen está sellado, o ya lo estaba y no ha cambiado. En un tablero que no es native no hay sello: la orden lo dice y se sigue |
| 2 | Arreglar lo que dice y repetir: ficheros del examen sin confirmar en git, la rama base (`--base`), la UC o el motivo |
| 1 | No se ha podido sellar: falta la credencial (`specbox login`), o el servidor no responde o aún no lo admite. Se sigue sin sello, se dice en el resumen y se repite la orden cuanto antes |

- Un sello que llega con código ya escrito en la rama vale, pero sale como «tardío» con esos ficheros. Por eso va antes de
  lanzar ninguna fase.
- Si una prueba estaba mal y se corrige en su commit (3.6.1), se vuelve a sellar con `--motivo "<qué estaba mal>"`. El sello
  anterior se conserva. Lo mismo si cambia un criterio: su sello sale como «caducado».
- `get_uc` enseña el sello en `exam_seals`.
- Al entregar, el examen se compara con el sello (8.5.1b.5 y `merge-guard`, UC-17303). Si cambió, lo ve una persona.
