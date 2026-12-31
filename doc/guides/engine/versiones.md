# Funcionalidades por versión

> Hasta la 6.58.2 esto estaba en el CLAUDE.md del engine. UC-15804 (US-158) lo pasó aquí, tal cual, para que el CLAUDE.md cargue en menos de 200 líneas: ver [CLAUDE.md](../../../CLAUDE.md).

Lo que añadió cada versión del engine, con su contrato y sus límites. El historial de cambios completo está en [CHANGELOG.md](../../../CHANGELOG.md).

## Índice

- [SpecBox se actualiza con una orden (v6.60.0)](#specbox-se-actualiza-con-una-orden-v6600)
- [SpecBox cabe en su contexto (v6.59.0)](#specbox-cabe-en-su-contexto-v6590)
- [Sensores, e2e locales y mutación (v6.54.0)](#sensores-e2e-locales-y-mutación-v6540)
- [Laravel como stack (v6.56.0, v6.56.1, v6.57.0)](#laravel-como-stack-v6560-v6561-v6570)
- [Proveedor visual: Stitch y el lienzo de Claude Design (v6.55.0)](#proveedor-visual-stitch-y-el-lienzo-de-claude-design-v6550)
- [Stitch con su agente y Loop (v6.61.0)](#stitch-con-su-agente-y-loop-v6610)
- [Acceptance Engine (v3.8)](#acceptance-engine-v38)
- [Maestro Flutter E2E (v5.28.0)](#maestro-flutter-e2e-v5280)
- [Visual Experience Generation — VEG (v3.9)](#visual-experience-generation--veg-v39)
- [Stitch MCP Proxy (v6.4.0 — Native Material 3 Chain)](#stitch-mcp-proxy-v640--native-material-3-chain)
- [Stitch Autopilot (v5.31.0 + /plan migration v5.31.1, refactored v6.4.0)](#stitch-autopilot-v5310--plan-migration-v5311-refactored-v640)
- [SpecBox-Stripe MCP (v0.1 alpha — independent package)](#specbox-stripe-mcp-v01-alpha--independent-package)
- [SpecBox-Supabase MCP (v0.1 alpha — independent package)](#specbox-supabase-mcp-v01-alpha--independent-package)
- [Spec-Code Sync (v5.0)](#spec-code-sync-v50)
- [External Skill Registry (v5.0)](#external-skill-registry-v50)
- [Standalone Acceptance Check (v5.0)](#standalone-acceptance-check-v50)
- [E2E Gap Detection (v5.12.0)](#e2e-gap-detection-v5120)
- [Contextual Hints (v5.0)](#contextual-hints-v50)
- [Public Benchmarking (v5.0)](#public-benchmarking-v50)
- [Quality Audit — ISO/IEC 25010 (v5.22)](#quality-audit--isoiec-25010-v522)
- [Cognitive Load Reduction (v5.29.0)](#cognitive-load-reduction-v5290)
- [Implement Task Isolation (v5.32.0)](#implement-task-isolation-v5320)
- [VSCode Discoverability (v6.6.0)](#vscode-discoverability-v660)
- [Loopback Resilience (v6.6.1)](#loopback-resilience-v661)
- [Fast Activate (v6.6.2)](#fast-activate-v662)
- [Zero-Friction Onboarding (v6.7.0)](#zero-friction-onboarding-v670)
- [Engine Auto-Clone (v6.9.0)](#engine-auto-clone-v690)
- [Atomic Backend Switch (v6.9.1)](#atomic-backend-switch-v691)
- [Batch Ingest a Native (v6.9.2)](#batch-ingest-a-native-v692)
- [Provisión + contrato de project_id (v6.9.3)](#provisión--contrato-de-project_id-v693)
- [Tenant huérfano + auto-provisión robusta (v6.9.4)](#tenant-huérfano--auto-provisión-robusta-v694)
- [Tenant-Scoped Keys + FreeForm exploded migration (v6.9.5)](#tenant-scoped-keys--freeform-exploded-migration-v695)
- [Dual-Backend — espejo Native best-effort (v6.10.0)](#dual-backend--espejo-native-best-effort-v6100)
- [UC Lifecycle Metrics (v6.10.0)](#uc-lifecycle-metrics-v6100)
- [reserve_uc reentrante en transacción (v6.10.1)](#reserve_uc-reentrante-en-transacción-v6101)
- [enable_mirror: auto-init del registry en cloud (v6.10.2)](#enable_mirror-auto-init-del-registry-en-cloud-v6102)
- [Living Funnel — site publish-on-release + activation event (v6.11.1)](#living-funnel--site-publish-on-release--activation-event-v6111)
- [VSCode Self-Update — remote version check + guaranteed upgrade (v6.11.0)](#vscode-self-update--remote-version-check--guaranteed-upgrade-v6110)
- [La historia sigue a sus UC (UC-4305)](#la-historia-sigue-a-sus-uc-uc-4305)
- [La extensión solo avanza y cada versión cuenta qué evita (v6.14.1)](#la-extensión-solo-avanza-y-cada-versión-cuenta-qué-evita-v6141)
- [Las herramientas de diseño leen el sistema, no un brand kit aparte (US-49 · UC-4901)](#las-herramientas-de-diseño-leen-el-sistema-no-un-brand-kit-aparte-us-49--uc-4901)
- [Borrar de verdad una UC que nunca tuvo trabajo (US-55 · UC-5501)](#borrar-de-verdad-una-uc-que-nunca-tuvo-trabajo-us-55--uc-5501)
- [Cada criterio aceptado enseña su recibo (US-56 · UC-5601, v6.17.0)](#cada-criterio-aceptado-enseña-su-recibo-us-56--uc-5601-v6170)
- [Verificado no es aceptado: la aceptación la da una persona (US-76 · UC-7601)](#verificado-no-es-aceptado-la-aceptación-la-da-una-persona-us-76--uc-7601)
- [La épica agrupa las historias (US-78 · UC-7801, decisión D20)](#la-épica-agrupa-las-historias-us-78--uc-7801-decisión-d20)
- [La extensión en Windows conserva las skills y el diagnóstico dice qué falta (US-96)](#la-extensión-en-windows-conserva-las-skills-y-el-diagnóstico-dice-qué-falta-us-96)
- [Un justificante dice qué demuestra y caduca cuando cambia lo aceptado (US-117, v6.32.0)](#un-justificante-dice-qué-demuestra-y-caduca-cuando-cambia-lo-aceptado-us-117-v6320)
- [Saber cuánta gente usa SpecBox (US-118, v6.33.0)](#saber-cuánta-gente-usa-specbox-us-118-v6330)
- [Cada medida de EP-20 tiene un modo por proyecto (US-122, UC-12212)](#cada-medida-de-ep-20-tiene-un-modo-por-proyecto-us-122-uc-12212)
- [Smoke Test Followups (v6.0.2)](#smoke-test-followups-v602)
- [Discovery Module (v6.0.0)](#discovery-module-v600)

## SpecBox se actualiza con una orden (v6.60.0)

US-160 (EP-03). `specbox actualizar` (`update`) deja en la última versión la máquina y los proyectos, y dice de qué
versión a cuál y qué hizo. La lógica vive en la CLI; la skill y la extensión la llaman.

- **Última versión**: la menor entre npm y la última etiqueta `vX.Y.Z`, sin prereleases
  (`packages/specbox-cli/lib/version-publicada.mjs`). Una CLI anterior se relanza una vez con
  `npx -y specbox@<última>`.
- **Máquina** (`lib/copia-gestionada.mjs`, `lib/piezas.mjs`): la copia gestionada pasa a la etiqueta (nunca baja, no
  se mueve con cambios locales), los enlaces de skills se ajustan contra la copia, y la CLI de npm y la extensión se
  instalan en la última o el informe da la orden.
- **Proyecto** (`lib/actualizar.mjs`): `updateHooks` y `updateE2e` solo con algo pendiente; lo retocado queda con su
  `.new`; lo que ya no se publica se nombra y se deja; sin commits.
- **Informe** (`lib/actualizar-informe.mjs`, con su esquema): 15 líneas como mucho, `--json`, y `.json` y `.md` en
  `~/.specbox/actualizaciones/`.
- **Varios proyectos** (`lib/actualizar-proyectos.mjs`): `--satelites`, `--todos` y `--rama`
  (`chore/specbox-<versión>`, sin push).
- **Cerrojo**: `~/.specbox/actualizar.lock` (pid y hora), el mismo para la CLI y la extensión.
- **Skill `/actualizar`**: comprueba, pregunta solo por los hooks retocados o retirados y lanza la orden.
- **Extensión** (`src/actualizar.ts`, `src/actualizar-command.ts`): aviso al abrir un proyecto atrasado y el comando
  «SpecBox: Actualizar a la última versión», con las órdenes internas `_actualizar` y `_skills_enlazar` de la CLI
  empaquetada. El aviso de siempre de la copia enlaza ya las skills.

Lo que se comprueba tras publicar: el aviso en un VSCode real, la relanzada de `_actualizar` con npx y `/actualizar`
de punta a punta.

## SpecBox cabe en su contexto (v6.59.0)

US-158 (EP-23). Lo que SpecBox carga en cada sesión, y los avisos que obligaban a repetir, recortados con una medida
antes y otra después:

- **Medida**: `specbox ritmo` cuenta, por UC, los bloqueos de cada hook, las compactaciones y los bytes que añaden
  los hooks (UC-15801). La línea base está en `doc/research/eficacia-y-eficiencia/`.
- **Lo que se carga**: el `CLAUDE.md` del engine, por debajo de 200 líneas (`tests/docs/claude-md-tamano.test.mjs`),
  con las reglas por tema en `.claude/rules/` (UC-15804). Las skills están en núcleo y `reference/`, con menos de 500
  líneas cada una, el orden de los pasos antes de 4.500 tokens y su descripción
  (`tests/skills/tamano-skills.test.mjs`, UC-15802 y UC-15803).
- **Instrucciones** reescritas para los modelos de hoy (UC-15805, `doc/auditorias/2026-12-instrucciones.md`).
- **Hooks** (UC-15806, `doc/auditorias/2026-12-hooks.md`, sección «Aplicado»):
  - avisos una vez por sesión (`lib/aviso-una-vez.mjs`);
  - pruebas antes de cualquier fase;
  - lecturas por sesión (`lib/lecturas.mjs`);
  - el aviso de la UC al abrir la PR.
- **`read_skill`** sirve las referencias por el MCP alojado (UC-15808).

Lo que falta medir: el contexto de los hooks por UC (UC-15806 AC-02) la semana después de publicar, y una tanda de UC
equivalentes con la 6.59.0 (UC-15807).

## Sensores, e2e locales y mutación (v6.54.0)

Lo que antes cazaba una revisión con un LLM lo cazan sensores y pruebas en local (US-148, EP-23):

- **Sensores de pantalla** (UC-14801): `templates/e2e/specbox/sensores.mjs` mide desborde de la página,
  foco al cerrar un diálogo, elementos `data-importante` y tamaño táctil a 320, 360, 390, 1280 y 1440 px,
  en Chromium y WebKit, con el mismo módulo de medidas que `/design-review verify`
  (`.claude/skills/design-review/scripts/lib/medidas.mjs`). `specbox e2e estado|instalar|actualizar` los
  instala en `<carpeta del playwright.config>/e2e/specbox/` sin pisar lo retocado (`.new`, salvo
  `--overwrite`); el paquete de la CLI y la extensión los llevan (`scripts/pack-hooks.mjs`, `packE2e`).
- **E2e afectadas y fiables** (UC-14804): `specbox e2e afectadas --uc UC-XXXX` lanza las pruebas
  `@UC-XXXX` y las que recorren los ficheros cambiados según `.quality/e2e/mapa.json`; sin mapa, la
  batería entera. Módulos `paralelo.mjs`, `datos-propios.mjs`, `cobertura.mjs`, `contrato.mjs` e
  `informe-inestables.mjs`. `check_plan_contract` avisa con `contract_tests_missing`.
- **Mutación de lo cambiado** (UC-14802): `specbox mutar` (Stryker en TS/JS, mutmut en Python, Infection en
  PHP desde UC-15302) y el bloque `templates/ci-local/bloque-mutacion.sh`; rojo con un mutante vivo en una línea
  cambiada, aviso («sin comprobar») sin herramienta, si todos los mutantes dan error o con código de un lenguaje sin
  mutador (lo nombra, UC-15301), nunca verde sin comprobar.

## Laravel como stack (v6.56.0, v6.56.1, v6.57.0)

EP-24, US-153: `laravel` es un stack oficial. Guía en `architecture/laravel/` (controladores finos, Form Requests,
Resources, Eloquent, migraciones reversibles, Policies y Gates, Sanctum, colas, Scramble y pruebas de Feature contra
PostgreSQL). La detección (`_detect_stack` y `detect_project_stack`) reconoce `composer.json` con
`laravel/framework` y `artisan` antes que los demás marcadores, aunque haya `package.json`; la de contenido necesita el
texto de `composer.json` en `dep_files`. El onboarding y el upgrade escriben en el CLAUDE.md los hooks de cada stack
(`_STACK_TOOLING`, también para los demás) y la línea base con sus órdenes. `pre-commit-lint` pasa Pint y
`post-implement-validate` cuenta los errores de PHPStan (`.claude/hooks/lib/php.mjs`: `php` o `SPECBOX_PHP`, que se
pone en el `env` de `.claude/settings.local.json`). La plantilla de CI local `templates/ci-local/laravel/`
(secretos, calidad, pruebas, mutación e imagen de producción con FrankenPHP; todo en Docker, PostgreSQL de usar y
tirar, nombres por copia) se probó sobre un Laravel 12 recién creado. Un proyecto ya registrado con otro stack pasa a
`laravel` con `update_project_meta(stack="laravel")` y `upgrade_project`. Pruebas: `tests/test_stack_laravel.py`,
`tests/test_ci_local_laravel.py`, `tests/hooks/pre-commit-lint-php.test.mjs`.

El bloque de mutación (`templates/ci-local/bloque-mutacion.sh`) pregunta a la CLI su contrato antes de mutar:
`specbox _capacidades` responde `{"ok":true,"mutar":3}` (`CONTRATO_MUTAR` en `packages/specbox-cli/lib/mutar.mjs`; 3 desde
UC-15602, y el bloque pide 3 o más).
Con la CLI 6.55, que no tiene la orden, la plantilla daba «nada que mutar» en verde con PHP cambiado; ahora una CLI
sin la orden, con un contrato anterior o con una respuesta rota deja el bloque en aviso, nunca en verde. Sube
`CONTRATO_MUTAR` cuando una CLI anterior pueda dar verde donde la nueva no. La imagen de producción necesita BuildKit
y no lleva `.env`, `auth.json`, `.npmrc` ni la base SQLite local (hallazgo 4 de la revisión por riesgo de US-153).

Durante una UC, `specbox phpunit afectadas --uc UC-XXXXX` (US-154, UC-15401;
`packages/specbox-cli/lib/phpunit-afectadas.mjs`) lanza solo las pruebas de PHPUnit que recorren lo cambiado, según
la cobertura XML de la última batería con pcov (`<covered by>`, la que deja el bloque `pruebas` en
`coverage/infection/coverage-xml`), y las del grupo de la UC (`phpunit --list-tests-xml`). Sin cobertura, a medias
o con un fichero que no conoce, la batería entera y por qué; un cambio solo de documentación no lanza nada. Las
rutas del contenedor se llevan a las del repositorio por sufijo y lo cambiado se lee con `git -z` (tildes intactas).
Pruebas: `test/phpunit-afectadas.test.mjs` y `test/phpunit-afectadas-real.test.mjs` (PHPUnit y pcov en Docker).

En `specbox mutar`, cada mutante de PHP lanza solo las pruebas que pasan por su línea (US-156, UC-15601:
`--only-covering-test-cases`, con PHPUnit por `--filter`), no los ficheros de prueba enteros que tienen alguna, que
es lo que hace Infection sin opciones; el resumen dice el modo y el informe lo guarda por grupo (`pruebas`).
`SPECBOX_INFECTION_FICHEROS_ENTEROS=1` (o `true`; `0`, `false` o vacía no cuentan) vuelve a los ficheros enteros, y
si `SPECBOX_INFECTION_OPCIONES` ya trae la opción no se repite. Una línea sin pruebas que pasen por ella sigue viva
(sin cubrir). Medido en el proyecto de prueba con 1 hilo y 7 mutantes: 3,7 s frente a 17,8 s con una prueba de 2 s
en el mismo fichero (`test/mutar-php.test.mjs`).

Un mutante de PHP de una línea cambiada que llega al tiempo máximo no se da por muerto (UC-15602): `specbox mutar` lo
vuelve a lanzar solo, por su id (`--id`, que filtra después de generar), con la misma orden (`ordenInfection`, una para
la pasada y el repaso) y una copia de la configuración con el `timeout` triplicado
(`SPECBOX_INFECTION_TIEMPO_REPASO` lo fija), junto a la original y con nombre único
(`infection.specbox-repaso-<pid>-<ms>.json5`, sin `logs`, borrada al acabar; las de un proceso muerto se borran al
empezar). Muere, sobrevive o, si vuelve a llegar, «muere por tiempo» (estado «tiempo»: cuenta como muerto, sale aparte
y en `porTiempo` del informe); sin informe del repaso, `repasoFallo` y «sin comprobar». Infection 0.35 da a cada
mutante min(5 s + 5 × lo que tardan sus clases de prueba, `timeout`), y salta (sin id en el informe) el que tiene
todas sus clases más lentas que el `timeout` o llega a un límite que sus pruebas ya pasaban.

Cada pasada que lanza Infection, también la que acaba «sin comprobar», se guarda (UC-15603,
`packages/specbox-cli/lib/mutar-pasadas.mjs`) en `.quality/mutacion/pasadas/<AAAAMMDDTHHMMSS.mmmZ>-<commit corto>-<pid>/`
con gzip: `informe.json.gz` (el de SpecBox, el último en escribirse), `mutantes.json.gz` (id, fichero, línea, mutador,
estado tras el repaso y huella sha256 del `originalSourceCode`, que `leerInforme` pone en cada mutante) y los informes de
Infection tal cual (`infection-*.json.gz`; `mutarConInfection` devuelve `lanzado` e `informes`). La carpeta se crea sin
`recursive` y con sufijo si ya existe, así que dos pasadas a la vez no se pisan. Se conservan las N más recientes por
nombre (`SPECBOX_MUTAR_PASADAS`, 5; un valor que no vale guarda 5 y avisa) y la poda nunca borra la recién guardada.
Antes de guardar, el resumen compara con la más reciente: por id, solo en ficheros con la misma ruta y huella, y con
la misma base también los que salen en una sola pasada («no sale»); sin anterior, ilegible, sin ficheros idénticos
o sin ids en común (Infection los calcula con la ruta), «nada que comparar». «Nada que mutar», `--listar` y un error de
antes de lanzar no guardan ni podan. Guardar nunca cambia la salida. Un informe sintético de 41,6 MB con PHP de la
variedad del real y ficheros de 1 a 30 KB queda en 1,7 MB (`test/mutar-pasadas.test.mjs`; el real del proyecto que lo
motivó, 42 MB en 2,2 MB). Límite: gzip solo ve 32 KB hacia atrás, así que con ficheros mutados de más de 32 KB no
aprovecha la copia del mutante anterior (ficheros de 30 a 60 KB: 44,4 MB en 11,2 MB; de 16 a 32 KB: 45,7 MB en 0,8 MB).

## Proveedor visual: Stitch y el lienzo de Claude Design (v6.55.0)

claude.ai/design cierra el 14 de diciembre de 2026; Claude Design sigue dentro de Claude como lienzo
(US-142). `veg.providers` admite `stitch` (por defecto) y `claude_design`:

- **`/visual-setup` 2.9** lee el proyecto: busca `design-system.tokens.json` (en un satélite, en el
  orquestador) y recomienda Claude Design con tokens y Stitch sin ellos; 2.9.3 publica el sistema como
  Artifact del tipo Design System y guarda su dirección en `veg.claude_design.designSystem`. Si
  `settings.local.json` aún tiene `veg.claude_design.projectId` o `syncRepo`, avisa con la guía de
  Anthropic y solo las borra con un sí.
- **`/plan` 6.0b** crea un lienzo por feature con ese sistema instalado y **`/design-review import`**
  trae los artboards aprobados; los dos proveedores dan candidatos (D18).
- **Retirado en 6.55.0**: las cinco tools del MCP que hablaban con claude.ai/design y sus cuatro
  módulos. `tests/test_claude_design_retired.py` falla si vuelven al servidor, a la plantilla de
  permisos, al inventario remoto o a la documentación vigente (con fichero y línea).
- ADR: `doc/decisions/veg_visual_provider.md` · guía: `doc/runbooks/claude-design-veg.md`.

## Stitch con su agente y Loop (v6.61.0)

Stitch pasa a ser un proveedor con lienzo y agente propios. Trabaja con la herramienta oficial de Google
(`stitch`, 0.14.1 o posterior) y su sesión, sin clave de API, y gasta el cupo de la cuenta de Stitch:

- **`/visual-setup` 2.9 y 3.0**: con tokens valen los dos proveedores y sin ellos se recomienda Stitch. Con los
  dos en `veg.providers`, una feature nueva usa el primero; una con registro sigue con el suyo. 3.0 deja un
  proyecto Canvas con el DESIGN.md del sistema y escribe `stitch.projectType: "canvas"`.
- **`/plan` 6.0c** encarga cada pantalla al agente, con su brief y su dirección, y deja sus vistas a 1440 y 390 en
  `doc/design/{feature}/`. **`/design-review comments`** lleva los comentarios del lienzo a correcciones o a
  feedback.
- **`/design-review migrar`** pasa una feature de Claude Design a Stitch, y con `--volver` la devuelve.
- **Un proyecto antiguo** (sin `stitch.projectType`) sigue por la API de antes hasta que se migra.
- **`/stitch-loop`** (US-169) conecta un repo a Loop: un espacio de Stitch por repo, en `stitch.loop.workspaces`, y
  loops que solo proponen. `traer` crea una UC en pendiente por mejora en la historia «Mejoras de Loop», y `get_us` la
  reconoce por `stitch_insight`. `descartar` la quita de Stitch y del tablero. Sin ver aún con datos reales: depende de
  que Google dé acceso a la cuenta.
- **Límites**: Stitch no da el nombre de quien comenta, y el cupo lo pone Google: si se acaba, la misma orden
  sigue por donde iba.
- ADR: `doc/decisions/veg_visual_provider.md` · guía: `doc/runbooks/stitch-canvas.md`.

## Acceptance Engine (v3.8)

Pipeline completo de validacion funcional con jerarquia US → UC → AC:

1. **Definition Quality Gate** (`/prd` Paso 2.5 y `start_uc`) — /prd reescribe los acceptance criteria vagos o no verificables antes de crear work items. La medida es `validate_ac_quality` y la impone `start_uc` con la medida `spec_quality` del tablero (UC-12301): en «block», una UC sin criterios o cuyos criterios no llegan al umbral del proyecto (1,0 por defecto) no arranca (`AC_QUALITY_BELOW_THRESHOLD`) y queda sin reservar; en «warn», el valor de partida, arranca y la respuesta lista los criterios que fallan. `import_spec` y `add_ac` devuelven el resultado en `spec_gate`. La medida `pending_decisions` hace lo mismo con las marcas `[POR DECIDIR: …]` que queden en el nombre, la descripción o los criterios de la UC (`PENDING_DECISIONS`, UC-12305; lo citado entre comillas no cuenta). Desde UC-12302 un criterio creado o reescrito se juzga además con `weak_modal`, `no_threshold` y el aviso `threshold_without_condition`; el backend lo sella en `meta.spec_rules` y los anteriores salen en `predates_rule` sin contar para el umbral. Evalua especificidad, medibilidad y testabilidad (0-2 cada una).
2. **Acceptance Tests** (`/implement` Pasos 3.6 y 7.5) — La misma sesión que implementa genera E2E/integration tests desde AC-XX del PRD con evidencia visual (screenshots, traces, response logs), con la guía de AG-09a. Desde US-173 (UC-17301) el contrato y las pruebas se escriben y se confirman antes del primer código (Paso 3.6, `reference/examen.md`) y el Paso 7.5 solo las ejecuta; `contract-first-guard` mira, antes de cada escritura de código, que cada criterio automático tiene una prueba de la UC que cita su postcondición. Tras confirmarlas se sella el examen (UC-17302, Paso 3.6.2): `lib/examen.mjs` manda al servidor la huella de git de cada fichero con el que se comprueba la UC (las clases están en `lib/examen-patrones.mjs`, ampliables con `exam.globs` del `.claude/settings.json` de la rama base), `seal_exam` la guarda en `uc_exam_seals` (native, migración 0044) y `get_uc` la enseña en `exam_seals`, con las marcas «tardío», «repetido» y «caducado». Al dejar la UC en revisión se compara con la entrega (punto 8). Desde 6.53.0 (UC-14903) no se delega en un subagente.
3. **El recibo de cada criterio es su prueba** (`/implement` Paso 7.7) — Desde 6.53.0 (UC-14903) no hay Acceptance Gate (AG-09b) en un subagente: el veredicto de cada AC-XX es el resultado de su prueba de aceptación. `/acceptance-check` sigue usando `agents/acceptance-validator.md`.
4. **AG-10 Developer Feedback** (`/feedback`) — Captura feedback de testing manual. Crea evidencia local (FB-NNN.json) + GitHub issue. Puede INVALIDAR verdict de AG-09b. Severity critical/major bloquea merge.
5. **Merge Secuencial** (`/implement` Paso 8.5) — Auto-merge solo con el CI local en verde, cada criterio con un recibo que pasa y sin feedback bloqueante (y, fuera de «agresivo», la aceptación de una persona). Los criterios se marcan con sus recibos y la UC pasa a revisión **antes** de fusionar (8.5.1b) → `gh pr merge` → pull main → `find_next_uc` para siguiente UC.
6. **Cerrar con evidencia** (`complete_uc` y el hook `merge-guard`, UC-12401) — la medida `closing_evidence` pide cada criterio hecho con al menos un recibo que pase (`closing_evidence_result`; el hook usa la misma regla en `lib/closing-evidence.mjs`). En «block», `complete_uc` devuelve `AC_WITHOUT_PASSING_EVIDENCE` con cada criterio y su motivo (`not_done`, `no_evidence`, `failing_evidence`) y la UC queda en su estado y con su reserva, y `merge-guard` detiene `gh pr merge`; en «warn», el valor de partida, cierra o fusiona y lo avisa. Una UC empezada antes de que la medida pasara a «block» cierra con aviso. FreeForm guarda el veredicto y los recibos de cada criterio en `items.json`, con quién lo marcó (`marked_by`, el nombre de git que pone `freeform-fragment`).
7. **Aceptación de una persona** (hook `merge-guard`, UC-14903; antes revisión independiente, UC-12402) — la medida `human_acceptance` (desde 6.53.0) pide, antes de fusionar y fuera del autopilot «agresivo», que una persona acepte la UC en el panel (UC-12404); en «agresivo» y en FreeForm no se pide nada más, y los veredictos de un agente no cuentan. Sustituye a `independent_review`, que pedía en «agresivo» un evaluador aislado (AG-09b): se retiró porque elevó las llamadas por UC de 110 a 356 (medido el 2026-12-05) y lo que cazaba lo cazaban el CI local y las pruebas. Un modo guardado de `independent_review` se lee como `human_acceptance` sin reescribir filas, y `set_enforcement_mode` con la clave antigua responde `RETIRED_MEASURE`. `record_review_verdict` se sigue aceptando para los clientes anteriores (guarda quién lo dio y rechaza el del mismo contexto, `SAME_AGENT_VERDICT`), pero ya no decide la fusión. Native guarda los veredictos en `uc_review_verdicts` (migración 0036, que además deja valer la aceptación humana desde la revisión); FreeForm, en el `meta` de la UC. Un veredicto caduca (`voided_at`, migración 0037) cuando la UC vuelve a trabajo desde revisión o hecha, igual que la aceptación humana. `get_uc` devuelve `implementer` y `review_verdicts`.
8. **El examen que cambia lo ve una persona** (`examen.mjs comprobar`, `check_exam` y el hook `merge-guard`, UC-17303) — la medida `sealed_exam` («warn» de partida, desde 6.62.0) compara el examen de la entrega con el que se selló antes del código. Cuenta como cambiado un fichero distinto, borrado o añadido, y un sello «tardío», «repetido», «caducado» o «ausente». En «block», `merge-guard` no fusiona hasta que una persona acepta la UC en el panel habiendo visto esos cambios, en cualquier nivel de autopilot, y tampoco si no puede comprobarlo. Mira el commit de la PR (`headRefOid`), no el de la carpeta. Lo que llega de la rama principal no cuenta: lo calcula la orden, que tiene git, y va en `from_base`. Con un sello repetido, los ficheros se comparan con el primero. Lo comprobado queda en `uc_exam_checks` (migración 0045), una fila por repositorio, con la huella de lo que cambió; el panel guarda en `uc_acceptances.exam_seen` la que vio quien aceptó. Esa huella no lleva el commit: un cambio de código o traer main a la rama no obligan a aceptar otra vez, y otro cambio del examen sí. Límite: el modo se lee del tablero y se guarda en el equipo (`.quality/enforcement_policy.json`); sin respuesta vale la última copia, y un equipo que nunca lo ha leído usa el modo de partida, «warn». Solo native; en los demás tableros avisa y no detiene.
9. **El recibo lo firma un equipo** (`register_verifier` y `submit_receipt`, UC-17401, desde 6.63.0): un equipo pide permiso para firmar los recibos del CI de un proyecto. `register_verifier` guarda su clave pública Ed25519 como pendiente (tabla `verifiers`, native, migración 0046) y responde con el enlace al panel (`authorize_url`; la dirección se cambia con `SPECBOX_PANEL_URL`): la autoriza o la revoca allí quien administra el proyecto, y ninguna tool puede hacerlo. `submit_receipt` recibe el texto del recibo, su firma y la huella de la clave, y lo guarda en `uc_receipts` si la clave está autorizada en ese proyecto, la firma es de ese texto y el recibo nombra el tablero, la UC y el repositorio de la llamada. Las reglas de la forma están en `server/recibo.py`: campos exactos, sin código ni salida de las pruebas, 2 MB como mucho (en el MCP alojado, 2 MB para la petición entera). El mismo texto otra vez responde «unchanged», y uno que no es posterior al último de su repositorio, `RECEIPT_SUPERSEDED`. Qué criterios quedan firmados lo dice una sola regla, la vista `v_ac_machine_receipt`: mira el último recibo de cada repositorio, y un criterio está firmado si pasa en alguno que esté en verde, con el texto que tiene hoy (`ac_text_hash`), y ninguno lo da por fallido. Revocar una clave no toca lo que ya firmó. Un recibo en verde marca los criterios que pasan, con su prueba, su commit y su repositorio, y uno en rojo no marca ninguno (`marked`); también deja comprobado el examen (`exam`), y lo que da por cambiado no lo deshace un `check_exam`, que no va firmado: hace falta otro recibo (UC-17404). `get_uc` da en cada criterio `proof` («signed», «declared» o null) y en la UC `machine_receipt` (`signed`, `total`, `missing`, `declared`, `authorized_machines` y `receipts`). La medida `machine_receipt` empieza en «warn». En «block», `complete_uc` responde `AC_WITHOUT_MACHINE_RECEIPT` si falta la firma de un criterio automático, y `merge-guard` no fusiona en ese caso, con el último recibo del repositorio de la PR en rojo o sin él, si después cambió algo que no es documentación ni evidencias (`sin_recibo` en `lib/examen-patrones.mjs`; un fichero del examen siempre cuenta) o sin respuesta del servidor. Un criterio que no comprueba una máquina espera a que una persona acepte la UC, también en «agresivo». Solo native; en los demás tableros `submit_receipt` responde `RECEIPTS_NOT_SUPPORTED` y la medida no detiene nada.
10. **Criterios con id para siempre** (`delete_ac`, `add_ac` e `import_spec`, UC-12501) — un criterio conserva su id: `delete_ac` lo **retira** con un motivo obligatorio (10 a 500 caracteres) y no renumera los demás; el retirado queda con su texto, el motivo, la fecha, quién y sus recibos, y `get_uc` lo devuelve en `retired_criteria`. Su id no se vuelve a usar en esa UC: `add_ac` toma el siguiente contando los retirados y, en native, el trigger de la migración 0039 rechaza reutilizarlo, lo escriba quien lo escriba. Native lo guarda en `acceptance_criteria_retired` (una tabla aparte, para que los totales que leen el panel, el portal y la app no cambien); FreeForm, en `meta.retired_criteria` de la UC (con `retired_by`, el nombre de git que pone `freeform-fragment`); Trello y Plane lo borran (`retired_not_stored`). `mark_ac` y `update_ac` sobre un retirado responden `AC_RETIRED`. `import_spec` no toca una UC que ya existe: la devuelve en `warnings` con `uc_exists` y la diferencia, y solo la cambia con `on_existing_uc="apply"`, que añade los criterios nuevos emparejando por texto y nunca reescribe ni retira uno. Las migraciones de backend llevan los retirados.
11. **Criterios aprobados por una persona** (`approve_criteria`, `start_uc` y `find_next_uc`, UC-12502) — la medida `ac_approval` («warn» por defecto, desde 6.44.0) pide que una persona apruebe los criterios de una UC antes de implementarla. `approve_criteria(uc_ids | us_id)` guarda la huella de los criterios vigentes (id y texto, `server/approval.py`) con quién y cuándo; la llama la sesión que habla con la persona (/prd lo pregunta al sembrar, `decision_key` `criteria_approval`, «ask» en todos los niveles de autopilot) y un subagente no puede (`SUBAGENT_CANNOT_APPROVE`, identidad del hook `agent-identity`). Reescribir, añadir o retirar un criterio cambia la huella y la UC queda «stale» hasta otra aprobación. En «block», `start_uc` responde `AC_NOT_APPROVED` sin reservar y `find_next_uc` no propone UC sin aprobar (`NO_APPROVED_UC`, salvo `include_unapproved=True`); en «warn», `start_uc` arranca con aviso y `find_next_uc` propone primero las aprobadas. Una UC anterior a la regla cuenta como «aprobada por migración». Native la guarda en `uc_criteria_approvals` (migración 0040); FreeForm, en `meta.criteria_approval` de la UC (`approved_by` lo pone `freeform-fragment`). `get_uc` devuelve `criteria_approval` (`approved`, `stale` o `none`).
12. **Criterio, fase, ficheros y prueba** (`check_plan_contract`, recibos y `get_uc`, UC-12604) — cada fase de un plan de /plan lleva `**Criterios:**` (los AC que cubre) y `**Ficheros:**` (los que espera tocar), y el plan una sección `## Dependencias nuevas`. `server/plan_contract.py` lo lee sin contar lo que va en bloques de código (`contract_version` 1 si alguna línea **Criterios:** nombra un criterio; 0 en un plan anterior, que no se adivina) y `check_plan_contract` dice qué criterios no cubre ninguna fase (`uncovered`), qué fases no traen sus dos líneas (`incomplete_phases`) y qué criterios no dicen su UC en un plan de varias (`unattributed`); `ok` solo si las tres listas están vacías. /plan la llama antes de entregar y /implement al empezar (Paso 0.4d). El recibo de un criterio admite `files` (hasta 50 rutas relativas de hasta 200 caracteres), `test` y `phase`; native y FreeForm los guardan con el recibo, y Trello y Plane en el comentario del criterio, en un bloque ` · recibo {…}` en JSON que se valida al leerlo (el comentario de un lote se reparte en varios si pasa de 15 000 caracteres). `get_uc` los devuelve en cada criterio: la fase, si no viene en el recibo, del plan que pase el cliente en `plan_content`, y los ficheros que el plan espera para esa fase aparte, en `plan_files`. Con un plan anterior todo sigue igual y el informe dice que falta la relación.
13. **Los ficheros de una UC cerrada** (`complete_uc(files, repo)` y `get_closed_uc_files`, UC-12603) — al cerrar una UC, /implement pasa a `complete_uc` los ficheros que cambió su PR y su repositorio (`gh api repos/<owner>/<repo>/pulls/<n>/files --paginate`: `gh pr view` se queda en 100); el tablero los guarda en `meta.closed_files` de la UC y, con `repo`, también en su lista de ese repositorio (`meta.closed_files_by_repo`: una UC con PR en dos repositorios guarda dos listas); si se vuelve a cerrar, suma los nuevos, y por encima de 1000 rutas (también en una PR enorme, que cierra igual) se quedan las más recientes y lo dice `closed_files_truncated` y `get_uc` los devuelve en `closed_files`. Las lecturas de tablero entero no la llevan (`_LIGHT_META`; el hook `freeform-fragment` tampoco la manda en el contexto): se lee con `list_done_ucs`. `get_closed_uc_files(board_id, paths, exclude_uc_ids, repo, satellite)` dice, para unas rutas cambiadas, qué UC cerradas del mismo repositorio las cambiaron (las que más ficheros comparten primero, hasta 20, y `touches_total`), con la propuesta de revisar sus criterios; solo lee: la spec no cambia hasta que una persona lo decide. Una UC cerrada sin la lista no avisa y se cuenta en `closed_without_files`; `complete_uc` sin `files` y `move_uc` a «done» lo avisan (`closed_files_missing`). Native y FreeForm la guardan; Trello y Plane responden `closed_files_not_stored` y la tool, `supported: false`. La usa la puerta de desviación (UC-12602).
14. **El radio de impacto del cambio** (`impact-radius-guard`, `use_enforcement_skip` y el triaje de /implement, UC-12606) — la medida `impact_radius` (desde 6.47.0, «warn» por defecto) clasifica cada commit por lo que tocan sus ficheros: contrato de API, migración de datos, dependencias o código interno, y lo dice en el mensaje del hook y en `.quality/logs/impact-radius.jsonl` con los ficheros de cada clase. En «block», un commit de contrato o de migración se detiene hasta que una persona lo aprueba, en cualquier nivel de autopilot: la aprobación es un `skip_enforcement(measure="impact_radius", uc_id, reason)` de la sesión principal, con su contexto de Claude Code (un subagente recibe `SUBAGENT_CANNOT_APPROVE` y una llamada sin contexto `PERSON_REQUIRED`; la plantilla de permisos la pone en `ask`), con quién, cuándo, por qué y desde qué sesión en el tablero. El hook la gasta en un intento concreto: `use_enforcement_skip(measure, uc_id, head, fingerprint)` con el commit y la huella sha256 del contenido que decide la clase; el tablero guarda en qué intento se gastó (`used_skips`, hasta 20), así que repetir el mismo commit reutiliza la aprobación y otro contenido u otro commit piden otra. El triaje de /implement la pide por adelantado: las fases del plan cuyos `**Ficheros:**` son contrato o migración (`server/impact_radius.py`, las mismas reglas por defecto que el hook, y los globs del proyecto si /implement los pasa en `impact`) dan una decisión `impact_radius_approval`, inviolable y «ask» en los cuatro niveles; con `impact_radius_mode` distinto de «block» no pregunta. Un cambio interno o de dependencias no pide aprobación. Lo que no cubre: un cambio en el valor por defecto de texto de un parámetro no cuenta como firma; una llamada HTTP directa con la credencial del equipo puede imitar el contexto de una sesión (queda la sesión en el registro); `git -C dir commit`, `cherry-pick` y `revert` no pasan por el hook (su `if` es `Bash(*git commit*)`), y un commit dentro de otro shell (`sh -c "git commit …"`) no se mira; en las firmas de Python, un `def` de módulo dentro de un `if` justo después de otra función se toma por anidado; en FreeForm, quien edita `policy.json` a mano cambia la medida y sus aprobaciones; una aprobación dada en el triaje no va ligada a ficheros ni a clase: la gasta el primer commit de contrato o de migración de la UC.
15. **Una spec viva por funcionalidad** (`complete_uc`, `move_uc` y `add_uc` con `with_behavior_doc`, y el hook `app-docs-fragment`, UC-12605) — los PRD cuentan cada cambio; `doc/spec/<funcionalidad>.md` dice lo que el sistema hace hoy: una sección por historia con sus UC cerradas y sus criterios, entre marcas `<!-- @specbox:spec us="US-XX" … -->` (un `<!--` o `-->` dentro de un criterio se escribe como texto). En esas tres tools el hook pide `with_behavior_doc` solo con el repositorio del canon en su rama principal (como el roadmap) y a un servidor 6.47.0 o posterior (lee `/health`, 2 s de tope, guardado 10 minutos en `.quality/logs/mcp_server_version.json`), y en `behavior_doc_us_ids` las historias que define el PRD de la UC (por el marcador de UC activa o por el único PRD que nombra la UC; hasta 20). El servidor devuelve `behavior_doc` con la sección de cada historia (`sections`) y `complete_stories`, las historias sin nada pendiente: archivadas, o con UC y todas las no archivadas cerradas (`server/behavior_doc.py`); con FreeForm lo calcula el hook con items.json y el servidor usa las mismas reglas con el items.json entero (`lib/behavior-doc.mjs`, prueba de paridad). El hook escribe las secciones junto al PRD de la historia, en el orquestador si es multirepo; la funcionalidad es la carpeta del PRD; nada si el PRD no define la historia (un encabezado, o una línea «>» de su cabecera, que la nombre; una «>» del cuerpo es una cita); un documento nuevo solo nace al cerrar una UC; nunca escribe fuera del repositorio del canon ni a través de un enlace simbólico. Cuando todas las historias del PRD están sin nada pendiente y el documento tiene la sección de cada una recién escrita, le pone `<!-- @specbox:prd status="superseded" date="…" by="doc/spec/<f>.md" -->` debajo de la de formato; si una vuelve a tener trabajo (`start_uc`, `import_spec` con una UC nueva o criterios añadidos, `add_uc`, `move_uc` fuera de «done»), le quita la marca que puso con ese documento en cualquier rama, sin preguntar al servidor (una puesta a mano se queda). La marca solo cuenta como línea propia de la cabecera del PRD (antes del primer subtítulo y fuera de bloques de código). `run_acceptance_check`, `get_e2e_gap_report` y `regenerate_evidence` dejan fuera los PRD superados (`superseded_prds` dice cuántos) y leen el documento: /acceptance-check une cada fichero con `<!-- @specbox:file path="…" -->` y añade `doc/spec/*.md`; sin esas marcas, un documento empieza en un título `# ` fuera de código, con las marcas que lleve justo encima, y un PRD superado que lleva una línea `# ` dentro de un bloque de código no se deja fuera (una valla sin cerrar podría esconder otro PRD). Una UC pedida (o de la historia pedida) sin criterios en lo vigente los toma de un PRD superado y su resultado lo dice (`from_superseded_prd`): una historia reabierta antes de que el hook quitara la marca no se queda sin criterios. Un PRD superado sigue siendo el PRD de sus historias para `find_prd_path` y `lib/prd-locate.mjs`. Sin ningún PRD superado, todo lee exactamente lo de antes.
16. **El contrato antes de las pruebas** (`check_acceptance_contract`, Paso 3.6 de /implement (7.5.0), los hooks `contract-first-guard` y `e2e-gate`, UC-12801) — antes de generar ninguna prueba de aceptación, AG-09a escribe `.quality/evidence/<feature>/acceptance/contract.json`: por cada criterio vigente sus precondiciones (`pre`, `AC-01.pre1`…), sus postcondiciones (`post`) y lo que el criterio no define (`undefined`, lista que puede ir vacía pero se escribe); formato en `doc/specs/results-json-spec.md`. `check_acceptance_contract(contract_content, uc_criteria, uc_id, results_content)` (pura; `server/acceptance_contract.py`, espejo `lib/acceptance-contract.mjs` con prueba de paridad) dice qué criterios no tienen contrato, cuáles lo tienen incompleto, qué entradas no valen y, con `results.json`, qué pruebas no citan una `pre` y una `post` de su criterio o citan una que no existe. Cada prueba cita lo que comprueba: etiquetas Gherkin `@pre:AC-01.pre1 @post:AC-01.post1`, o un comentario `# contract:` en el flujo de Maestro y `// contract:` encima del test de Patrol; los tres generadores de evidencia lo llevan a `results[].contract` y el HTML Evidence Report enseña el contrato en la tarjeta de cada criterio; `validate-results-json.js --check-contract` lo comprueba. `run_acceptance_check(contract_content)` pone el contrato junto al veredicto de cada criterio (respuesta, `report.json`, `report.md`) o «Sin contrato». La medida `contract_first` (desde 6.49.0, «warn» por defecto): en «block», el hook detiene la escritura en las carpetas de aceptación y `e2e-gate` el commit mientras el contrato no esté completo; las UC de /fix no se miden. El contrato es lo de siempre (`acceptance.contract: true` en la plantilla) porque lo midió AC-04 con fallos sembrados (`scripts/contract-eval/`): en 5 UC, 50 mutantes y dos pasadas por brazo, las pruebas desde el contrato detectaron 94 de 100 frente a 91 sin él, sin falsos positivos en ninguno, con ~9 % más tokens y ~80 % más tiempo por UC (`.quality/evidence/UC-12801/contract-eval/report.md`). La evidencia se adjunta con el tipo `ag09` (`acceptance` respondía `INVALID_EVIDENCE_TYPE`).
17. **Una pasada por riesgo al fusionar la historia** (`story_risk_status`, `record_story_risk`, Paso 8.5.1d de /implement y `merge-guard`, UC-14902) — cuando una fusión cierra la historia, una regla determinista y versionada (`.claude/hooks/lib/riesgo-patrones.mjs`, datos en JSON estricto tras `export default`; el servidor lee el mismo fichero en `server/riesgo_historia.py`, con prueba de paridad) decide si el cambio entero de la historia (la rama y los commits de sus otras UC en la rama principal, o sus `closed_files`) toca riesgo: política de acceso, clave de servicio (también en una pantalla), permisos, pagos, borrado de datos, y las clases contrato de API y migración del radio de impacto. Mira las líneas añadidas y las quitadas, sin renombrados; pruebas y documentación no cuentan, salvo dentro de una carpeta de migraciones. Desde la versión 2026-12-07.1 (UC-15303) ve Laravel: los borrados de Eloquent, del constructor de consultas y de esquema (`->delete(`, `->forceDelete(`, `::destroy(`, `->truncate(`, `Route::delete(`, `Schema::drop…(`, `$table->drop…(`), las carpetas `Policies/`, `Gate::…(`, `->can(`, `->cannot(` y `->authorize(`; los `*Test.php` y los sembradores y factorías de `database/` no cuentan. La versión 2026-12-07.2 (hallazgos de la revisión por riesgo de US-153) suma los borrados estáticos (`::truncate(`, `Storage::delete(`, `DB::delete(`, `::forceDestroy(`, `->deleteOrFail(`) y los `@can`, `@cannot` y `@canany` de Blade, que ya no cuenta como pantalla: se pinta en el servidor y decide qué datos recibe quien la ve. CLI: `node .claude/hooks/lib/riesgo-historia.mjs --uc UC-XXXX [--json]`. Sin riesgo no hay revisión: `record_story_risk(verdict="sin_riesgo")` lo registra con la versión de la regla, y el servidor lo rechaza (`STORY_HAS_RISK`) si un fichero de la historia, también uno ya cerrado, es riesgo por su ruta. Con riesgo, `record_story_risk(verdict="riesgo")` reserva la **única** revisión de la historia (`reserved`; otra sesión recibe `review_pending`, la misma `resumed`, y con los hallazgos registrados `already_reviewed`, con `uncovered` si entró riesgo después); /implement lanza un subagente con el encargo `.claude/skills/implement/reference/encargo-riesgo.md` (acceso, permisos, datos, pagos y entradas, nada más) sobre `historia.diff`, convierte cada hallazgo en una prueba que falla antes del arreglo, la registra en el recibo del criterio que protege («Hallazgo de la revisión por riesgo») y guarda los hallazgos con `record_story_risk(findings=…)`. Native lo guarda en `story_risk_checks` (migración 0041: una revisión por historia por índice único parcial, RLS y cerrada a `anon` y `authenticated`); FreeForm, en el `meta` de la historia (`story_risk_latest`, `story_risk_review`); Trello y Plane responden `STORY_RISK_NOT_STORED`.
18. **Parar solo con motivo** (`stop-reason-guard`, `find_next_uc(us=…)` y la cola de decisiones, UC-17701) — la medida `stop_reason` («warn» de partida, desde 6.64.0) mira cada final de turno de una sesión con trabajo que lanzó la persona, en un tablero native y con el autopilot en «equilibrado» o «agresivo». Solo hay seis motivos para pararse (criterios por aprobar, UC por aceptar, decisión de producto, algo irreversible, solo lo puede hacer la persona y bloqueo) y se dicen en la última línea del mensaje: `Te espero: <motivo> · UC-XXXX · <lo que necesitas>`. Sin motivo, en «block» la sesión sigue con la UC a medias o con la siguiente de lo que se lanzó (una UC, una historia o una épica), y en «warn» termina y se apunta. «UC por aceptar» y «criterios por aprobar» se comprueban en el tablero: si la persona ya lo resolvió, la sesión sigue y sabe quién y cuándo. El orden y los topes están en `doc/guides/hooks.md`, «La regla de parada».
19. **La respuesta del panel llega a la sesión** (`stop-wait`, `list_panel_answers` y `take_resolved_decisions(uc_ids, session_id)`, UC-17702, desde 6.64.0) — una sesión parada con un motivo mira el tablero en segundo plano, sin llamadas al modelo, y sigue sola cuando la persona acepta su UC, la devuelve con un comentario, aprueba sus criterios o cambia una decisión que aplazó. Sin respuesta, deja de mirar a las 24 horas. Si la sesión se cerró, la siguiente que arranca en el proyecto dice qué UC está aceptada o devuelta y sin cerrar. Con `claude -p` no espera. El detalle está en `doc/guides/hooks.md`, «La vuelta desde el panel».
20. **Un bloque entero con un solo sí** (`/bloque`, `specbox bloque pagina|accesos|aprobado|estado|siguiente`, `approve_criteria(block=…)` y `get_block`, UC-17801 y UC-17802, desde la 6.65.0) — `/bloque EP-03` junta los casos por hacer de una épica, o los de una lista (50 como mucho), en una sola página: qué se hace, qué cubre el sí, lo decidido con la opción recomendada, el orden con sus dependencias, las pantallas, los criterios y los casos límite. Con el sí de la persona en el chat, una sola llamada aprueba los criterios de todos los casos y el bloque, o nada. No pueden darlo un subagente (`SUBAGENT_CANNOT_APPROVE`) ni una sesión sin nadie en el chat (`PERSON_REQUIRED`). Si un criterio ha cambiado desde que se hizo la página, no se registra (`CRITERIA_CHANGED_SINCE_PAGE`) y se enseña solo ese cambio. Después del sí, un caso que cambia o que se añade queda sin aprobar, y los demás siguen aprobados: `specbox bloque estado` dice cuál y por qué. Los accesos se piden antes de empezar (UC-17802): `bloque.json` dice en `accesos` qué cuentas, claves, permisos y programas necesita cada caso, de nueve clases, y en `duracion_horas`, cuánto se calcula que va a tardar el bloque. La página los enseña como «comprobado» o «pendiente», con el enlace o la orden con que se da cada uno, y se puede dar el sí aunque falte alguno. `specbox bloque accesos` los comprueba otra vez sin pedir el valor de ninguna clave del llavero ni guardar lo que contestan los programas; los que ningún programa puede comprobar se apuntan con `--hecho` y `--falta`. Un caso no arranca si le falta un acceso (`falta_acceso`), y queda `aparcado` si uno que se veía bien deja de valer, con cuál y desde cuándo. `specbox bloque siguiente` dice qué caso puede empezar. El sí no cubre nunca gastar dinero, publicar en producción, borrar datos reales, dar acceso a datos personales ni escribir a terceros (`SCOPE_NOT_ALLOWED`). Hace falta un tablero native (`BLOCKS_NOT_SUPPORTED` en los demás) con la migración 0048 (`BLOCKS_NOT_READY` sin ella) y los hooks al día. El detalle está en `doc/guides/bloques.md`.
21. **Evidence Pipeline** — PRD→US card, Plan→US card, AG-09→UC card, Delivery→US card (Markdown→PDF→Trello attachment).

Frameworks de acceptance testing por stack:

| Stack | Framework | Evidencia | Tests en | E2E Report |
|-------|-----------|-----------|----------|------------|
| Flutter Web | **Playwright E2E** (CanvasKit web build) | Screenshots + traces + HTML report | `e2e/acceptance/` | **OBLIGATORIO** |
| Flutter Mobile | **Patrol v4** (native automation) | Screenshots + `patrol-evidence-generator.js` | `test/acceptance/` | **OBLIGATORIO** |
| React | **Playwright E2E** (app web) | Screenshots + traces + HTML report | `tests/acceptance/` | **OBLIGATORIO** |
| Go | `testing` + `httptest` + `testcontainers-go` | Response logs + `api-evidence-generator.js` | `tests/acceptance/` | **OBLIGATORIO** |
| Python | pytest-bdd + httpx | Response logs + `api-evidence-generator.js` | `tests/acceptance/` | **OBLIGATORIO** |
| Google Apps Script | jest-cucumber | JSON only | `tests/acceptance/` | Legacy (sin soporte) |

Todos los stacks activos generan un **HTML Evidence Report** self-contained que el humano
puede abrir en cualquier browser. UI stacks embeben screenshots base64; Python embebe
response logs JSON formateados. El report tiene la misma estructura visual en todos los stacks.
Contrato formal: `doc/specs/results-json-spec.md`. Template: `doc/templates/e2e-evidence-report-template.md`.
Decisión arquitectónica: `doc/decisions/e2e-flutter-strategy.md`.

## Maestro Flutter E2E (v5.28.0)

Maestro (mobile-dev-inc) es el runner **recomendado por defecto** para Flutter Mobile desde v5.28. Patrol v4 sigue soportado como ruta legacy y se mantiene para casos que requieran acceso a estado interno Dart o aserciones que YAML no expresa bien.

### Por qué Maestro

- **Anti-flakiness por diseño**: auto-retry y wait-for-stability built-in. Resuelve la mayor parte del dolor histórico con Patrol en CI.
- **YAML, no Dart**: QA y PMs pueden escribir flows. Misma semántica BDD que el resto del engine.
- **Black-box cross-platform**: el mismo flow YAML corre en iOS y Android.
- **Production builds testables**: opera sobre APK/IPA reales, no requiere debug/profile.

### Cuándo elegir Patrol en lugar de Maestro

- El test necesita leer estado Dart-side (Provider, BLoC, GetIt singleton)
- Necesitas mockear servicios desde el lado app desde el test
- Ya tienes una suite Patrol estable y migrar no aporta ROI

### Integración en SpecBox

- **Adapter de stack**: `architecture/flutter/maestro-setup.md` (instalación, semantics, YAML, troubleshooting)
- **Generator de evidencia**: `.quality/scripts/maestro-evidence-generator.js` produce el mismo HTML Evidence Report y `results.json` que Patrol — AG-09b no distingue el origen
- **Template CI**: `templates/github-actions/maestro-e2e.yml` (Android emulator + iOS simulator; solo a mano, `workflow_dispatch`, con iOS opcional)
- **Source en results.json**: `maestro-junit-xml` (registrado en `doc/specs/results-json-spec.md`)
- **Hook compatibility**: `e2e-gate.mjs` y `validate-results-json.js` aceptan Maestro sin cambios — el contrato es source-agnostic

### Limitaciones conocidas (heredadas)

- **Flutter Web sobre CanvasKit es frágil** (mismo techo que Playwright) — SpecBox sigue usando Playwright para Web
- **Flutter Desktop NO soportado** por Maestro
- **iOS solo en inglés** para diálogos del sistema (mismo issue que Patrol)
- **Maestro Cloud (paralelización)** es paid — la CLI local gratis ejecuta serial

## Visual Experience Generation — VEG (v3.9)

Sistema que genera decisiones visuales intencionales (imagenes, animaciones, directivas de diseno) adaptadas a la audiencia del producto. Rompe el patron de UI generica al derivar automaticamente estilos desde el target/ICP del PRD.

### 3 Modos de Operacion

| Modo | Cuando | Resultado |
|------|--------|-----------|
| **Modo 1: Uniform** | 1 audiencia homogenea | 1 VEG aplicado a todas las pantallas |
| **Modo 2: Per Profile** | Multiples perfiles de usuario | N VEGs, uno por target profile |
| **Modo 3: Per ICP+JTBD** | Landings por segmento | N VEGs con JTBD racional + emocional por ICP |

### 3 Pilares

| Pilar | Que genera | Herramienta |
|-------|-----------|-------------|
| **Pilar 1: Imagenes** | Prompts + generacion via MCP | Canva MCP (primary, €0) + lansespirit (fallback) |
| **Pilar 2: Motion** | Catalogo de animaciones por nivel | `flutter_animate` (Flutter) / `motion` (React) |
| **Pilar 3: Diseno** | Directivas para Stitch | Density, whitespace, hierarchy, CTA, typography |

### Arquetipos

6 arquetipos base derivados del target (Corporate, Startup, Creative, Consumer, Gen-Z, Gobierno). El JTBD emocional puede sobreescribir max 2 pilares. Definidos en `doc/templates/veg-archetypes.md`.

### Integracion en el Pipeline

- `/prd` → Captura seccion Audiencia (targets, JTBD, ICPs) + detecta modo VEG
- `/plan` → Genera artefactos VEG por target + **preview y confirmacion con usuario** (Paso 2.5b.3) + enriquece prompts Stitch
- `/implement` → Health check MCP (3.5.1) + advertencia costes (3.5.0) + genera imagenes (3.5.2) + auto-instala motion deps (4.0) + inyecta Motion Catalog a AG-02 (4.2)
- AG-06 recibe Pilar 3 para enriquecer prompts Stitch
- AG-02 recibe Pilar 2 (Motion Catalog) para design-to-code con hover→tap enforcement en mobile
- Resumen compacto (~400 tokens) inyectado en contexto de sub-agentes

### Safety Gates

- **Costes**: Advertencia obligatoria antes de generar imagenes con estimacion por provider
- **MCP Health Check**: Verifica que el MCP responde antes de entrar al loop de generacion
- **VEG Preview**: El usuario confirma el VEG derivado antes de que afecte al pipeline
- **Pending Images**: Si MCP falla → `PENDING_IMAGES.md` con prompts + instrucciones de retoma manual
- **Motion auto-install**: Verifica e instala `flutter_animate`/`motion` antes de design-to-code

### Degradacion Graceful

- Sin targets en PRD → pipeline legacy, sin cambios
- Sin MCP de imagenes → health check detecta, genera `PENDING_IMAGES.md` con prompts para uso manual
- Sin VEG config → usa defaults de `templates/settings.json.template`
- MCP config template incluido en `templates/settings.json.template` seccion `veg.mcpServers`

### Costes de Image Generation

| Provider | Coste/imagen | Auth |
|----------|-------------|------|
| **Canva (primary)** | **€0** con Pro/Premium | OAuth (browser) |
| Freepik (alternativo) | Segun plan contratado | `FREEPIK_API_KEY` |
| OpenAI GPT-Image-1 (fallback) | $0.02-0.19 | `OPENAI_API_KEY` |
| Gemini Imagen 4 (fallback) | $0.02-0.06 | `GOOGLE_API_KEY` |

Canva como primary cubre el 90%+ de las imagenes sin coste adicional. Fallback de pago solo para fotorrealismo hiperrealista.
Configuracion MCP de providers en `templates/settings.json.template` → seccion `veg.mcpServers`.

### Archivos VEG

- Templates: `doc/templates/veg-template.md`, `doc/templates/veg-archetypes.md`
- Research: `doc/research/veg-image-providers.md`, `doc/research/veg-motion-strategy.md`
- Decisiones: `doc/research/veg-tooling-decisions.md`
- Por feature: `doc/veg/{feature}/` (generado por /plan)

## Stitch MCP Proxy (v6.4.0 — Native Material 3 Chain)

Proxy completo de Google Stitch a través del SpecBox Engine MCP server. Permite que usuarios de claude.ai usen Stitch sin configurar un conector OAuth adicional — la API Key se configura por proyecto. Cubre las **14 tools nativas** del MCP de Stitch (verificadas vía `tools/list` el 2026-05-26, ver `.quality/evidence/stitch_smoke/mcp_tools_schema.json`) + 1 tool de configuración.

### Tools (15)

| Tool | Descripción | Timeout |
|------|-------------|---------|
| `stitch_set_api_key` | Configurar/actualizar API Key de Stitch para un proyecto | normal |
| `stitch_create_project` | Crear nuevo proyecto/workspace en Stitch | normal |
| `stitch_list_projects` | Listar proyectos del usuario en Stitch: por defecto un resumen por proyecto (id, título, fechas, dispositivo, tipo, visibilidad y nº de pantallas; 38 proyectos ≈ 11 KB en vez de 430 KB); `full=true` devuelve la respuesta de Stitch entera (UC-11303) | normal |
| `stitch_get_project` | Obtener detalles de un proyecto Stitch | normal |
| `stitch_list_screens` | Listar pantallas de un proyecto | normal |
| `stitch_get_screen` | Obtener metadata de una pantalla | normal |
| `stitch_fetch_screen_code` | Descargar HTML raw de una pantalla | normal |
| `stitch_fetch_screen_image` | Descargar screenshot hi-res (base64) | normal |
| `stitch_generate_screen` | Generar pantalla desde prompt | 6 min |
| `stitch_edit_screen` | Editar pantalla existente con prompt | 6 min |
| `stitch_generate_variants` | Generar variantes de una pantalla | 6 min |
| `stitch_upload_design_md` | Subir DESIGN.md (Material 3 YAML) a Stitch (MCP <5KB / REST batchCreate ≥5KB) | 3 min |
| `stitch_create_design_system` | Crear un Design System vacío para luego poblarlo con update | 3 min |
| `stitch_create_design_system_from_design_md` | Parsear DESIGN.md previo y materializar DS server-side | 3 min |
| `stitch_update_design_system` | Mutar tokens del theme in-place (M3) | 3 min |
| `stitch_list_design_systems` | Listar DS aplicados al proyecto | normal |
| `stitch_apply_design_system` | Aplicar DS a un batch de screen instances | 3 min |

**Removed in v6.4.0** (ghost tools — no existían en el MCP real, sólo en el cliente local): `stitch_extract_design_context` y `stitch_build_site`. Para el primero, usa `stitch_get_screen` (devuelve `designTheme`) o `stitch_list_design_systems`. Para el segundo, usa múltiples `stitch_generate_screen` con `designSystem: "assets/{id}"` compartido, o `stitch_build_site_batched_v2` (capa autopilot).

### Enums (verificados contra el servidor real)

Los enums se mantienen en `server/stitch_enums.py` y se pinnean en CI contra `mcp_tools_schema.json` para detectar drift cuando Google actualice el servidor.

- **DeviceType**: `DESKTOP`, `MOBILE`, `TABLET`, `AGNOSTIC` (sin dispositivo concreto; la API lo acepta, comprobado el 2026-10-05, UC-8407).
- **ModelId** (UC-8405): `GEMINI_3_8_FLASH` (calidad, default) / `GEMINI_3_5_FLASH_LITE` (pantallas simples y cadena de respaldo). Desde 2026-10 la API solo acepta estos dos; `resolve_model` traduce un `modelId` antiguo de la configuración (`GEMINI_3_PRO`, `GEMINI_3_1_PRO` → `GEMINI_3_8_FLASH`; `GEMINI_3_FLASH` → `GEMINI_3_5_FLASH_LITE`) y lo avisa en `model_notice`; cualquier otro se rechaza antes de llamar a Stitch.
- **ColorMode**: `LIGHT`, `DARK`.
- **ColorVariant** (10): `FIDELITY`, `TONAL_SPOT` (no `TONAL` como dicen las docs), `VIBRANT`, `EXPRESSIVE`, `CONTENT`, `MONOCHROME`, `NEUTRAL`, `RAINBOW`, `FRUIT_SALAD` (+ UNSPECIFIED).
- **Roundness**: `ROUND_FOUR`, `ROUND_EIGHT`, `ROUND_TWELVE`, `ROUND_FULL` (+ UNSPECIFIED). `ROUND_TWO` sigue en el enum pero la API lo marca «Unused»: el engine no lo produce (`2px` → `ROUND_FOUR`).
- **StitchFont**: 68 fuentes (esquema del 2026-10-05) — incluye `GEIST`, `DM_SANS`, `GOOGLE_SANS_*`, `JETBRAINS_MONO`, `SOURCE_SANS_3`, `SOURCE_SERIF_4`, `METROPHOBIC`… `SOURCE_SANS_THREE`, `SOURCE_SERIF_FOUR` y `METROPOLIS` están obsoletas: `current_theme` envía las dos primeras con su nombre nuevo y el engine no ofrece ninguna (UC-8407).
- **CreativeRange** (variantes): `REFINE` (sutil), `EXPLORE` (moderado), `REIMAGINE` (radical).
- **VariantAspect**: `LAYOUT`, `COLOR_SCHEME`, `IMAGES`, `TEXT_FONT`, `TEXT_CONTENT`.
- **ScreenType** (REST batchCreate): `DOCUMENT` (HTML / Markdown), `IMAGE` (PNG / JPEG / WebP).

### Flujo (chain canónica de 7 pasos — verificada en `.quality/evidence/stitch_smoke/smoke_test_mcp_v2.py`, verdict `pass`)

1. `stitch_list_projects()` → identificar proyecto, o `stitch_create_project(title)`.
2. `stitch_upload_design_md(stitch_project_id, design_md_content)` — sube DESIGN.md (Material 3 YAML frontmatter). El wrapper auto-elige MCP (<5KB) o REST `batchCreate` (≥5KB). Devuelve `{id, sourceScreen}` del screen DOCUMENT.
3. `stitch_create_design_system_from_design_md(stitch_project_id, screen_instance_id, source_screen, device_type)` — parsea el YAML frontmatter y materialise el DS server-side. Latencia observada ~43s. Devuelve `{assetId}`.
4. `stitch_list_design_systems(stitch_project_id)` — resuelve `assets/{id}` para uso posterior.
5. (opcional) `stitch_update_design_system(asset_name, project_id, theme)` — mutar tokens M3 sin regenerar.
6. `stitch_apply_design_system(stitch_project_id, asset_id, [{id, sourceScreen}, ...])` — aplica DS a screens existentes (~19s por screen). **Importante**: el array debe contener solo `id` y `sourceScreen`; `x/y/width/height` son rechazados por el servidor.
7. `stitch_generate_screen(project, stitch_project_id, prompt, ...)` con el DS ya aplicado → los prompts **NO** deben incluir colors / fonts / roundness, Stitch los aplica server-side.

### Mapper VEG ↔ Material 3

`server/veg/material3_mapper.py` traduce los 6 arquetipos VEG (`corporate`, `startup`, `creative`, `consumer`, `gen_z`, `gobierno`) a `Material3Theme` server-validatable. Resolution order: archetype defaults → JTBD overrides (whitelist de 3 campos) → BrandKit overrides. La función inversa `material3_to_veg_hints` propone candidatos VEG dado un theme existente — útil para migration case E (DESIGN.md custom).

### Almacenamiento de API Key

- **Cabecera (UC-11301, US-113)**: el ayudante de cabeceras (`packages/specbox-cli/lib/mcp-headers.mjs`) envía la clave en `X-Stitch-Api-Key` con cada petición al MCP, como el token del board; la lee de `STITCH_API_KEY` o de `stitch.apiKey` del `.claude/settings.local.json` más cercano. La clave no pasa por la conversación. `_status` de la CLI dice si el ayudante instalado es el de su versión (`helper_current`) y la extensión lo reinstala si no.
- **Resolución** (`auth_gateway.get_stitch_client`): primero la sesión, luego la cabecera y, solo con un servidor local, `STITCH_API_KEY` de su entorno (el del MCP alojado no es la clave de nadie). El servidor nunca escribe la clave en `meta.json` ni la lee de disco (UC-8601, US-86).
- **`stitch_set_api_key` está obsoleta**: guarda la clave en la sesión y responde con un campo `deprecation` que explica el camino de la cabecera; queda para clientes sin ayudante (el conector de claude.ai). Tests: `tests/test_stitch_key_session_only.py`.
- **Telemetría**: Uso registrado en `stitch_usage.jsonl` por proyecto.

### Cuota — sin cuota

Stitch MCP es **free of charge** (verificado por la extensión oficial Gemini CLI + smoke v2 contra el endpoint real). La cuota documentada de 350 Standard + 200 Experimental por mes **corresponde a la UI web**, no al MCP. v6.4.0 elimina el subsistema entero de tracking (`get_stitch_quota_status`, hook `stitch-quota-guard.mjs`, settings `quota`/`flash_safety_net`) — resolvía un problema que no existe.

### Arquitectura

- `server/stitch_client.py` — Cliente async MCP JSON-RPC (Streamable HTTP + SSE) + helper REST `batchCreate` para uploads grandes.
- `server/stitch_enums.py` — 8 enums pinneados contra `mcp_tools_schema.json`.
- `server/tools/stitch.py` — 12 tools v1 + 6 tools de design-system v6.4.0 registradas en FastMCP.
- `server/veg/material3_mapper.py` — Mapper determinista VEG ↔ M3.
- `server/auth_gateway.py` — `store_stitch_credentials()` / `get_stitch_client()` per-project.
- Timeouts: 30s default, 6 min para `generate_*`, 3 min para tools de DS (`create_design_system_from_design_md` mide ~43s).
- Retry con backoff exponencial para errores transitorios.

## Stitch Autopilot (v5.31.0 + /plan migration v5.31.1, refactored v6.4.0)

Capa que se asienta encima del Stitch MCP Proxy v1 para resolver los bloqueos
recurrentes de autopilot causados por (a) drift visual entre pantallas, (b)
fallos terminales de generación sin recuperación, (c) prompts mal estructurados
que producen primeras generaciones peores de lo necesario.

**Histórico**: la v5.31 original también mitigaba (d) cuota mensual y (e) la
ausencia de endpoint nativo de attach para DESIGN.md. Tras la auditoría
post-Google-I/O y los smoke tests reales contra el servidor (ver
`.quality/evidence/stitch_smoke/`), ambos motivos resultaron obsoletos:
**Stitch MCP es free of charge** y **`upload_design_md` +
`create_design_system_from_design_md` SÍ existen nativamente** desde mediados
de 2026. v6.4.0 retira las defensas correspondientes (quota subsystem, Flash
safety net) y prepara la transición del `inline-prefix` al native chain.

**v5.31.1 update**: `/plan` ya está migrado al pipeline v2. Cada generación
pasa por `validate_stitch_prompt` → `stitch_generate_screen_v2` (con fallback
chain) y los planes con >5 pantallas usan `stitch_build_site_batched_v2`. La
adaptación de `/plan` y `stitch_generate_screen_v2` para usar la chain nativa
y omitir tokens del prompt cuando DS está aplicado se entrega en una **PR-2
posterior** (UC-705 del PRD `stitch_native_migration_prd.md`).

**Decisión de calidad**: el modelo default es `GEMINI_3_8_FLASH`, el mejor que
acepta Stitch desde 2026-10 (ya no hay modelo Pro). La cadena de respaldo
reintenta con `GEMINI_3_5_FLASH_LITE` y lo marca `degraded` con
`degraded_reason: fallback_model` (UC-8405). El safety-net de Flash por cuota
**fue eliminado en v6.4.0** — degradar por una cuota inexistente no tenía sentido.

### 5 capas (todas aditivas, v1 sigue funcionando)

1. **DESIGN.md canónico** — formato oficial Google
   ([google-labs-code/design.md](https://github.com/google-labs-code/design.md)).
   `/visual-setup` Paso 3.7 invoca `generate_design_md_tool` que sintetiza
   `doc/design/DESIGN.md` (YAML front-matter + Markdown body) desde Brand Kit
   + VEG + canónicos `app_prd.md` / `app_spec.md`. Cuando faltan inputs,
   completa desde 6 arquetipos VEG (corporate / startup / creative / consumer
   / gen_z / gov). `upload_design_md_to_stitch` v5.31 lo registra contra el
   proyecto Stitch en modo `inline-prefix` legacy (prepende DESIGN.md al
   prompt). La chain nativa v6.4.0 (`stitch_upload_design_md` +
   `stitch_create_design_system_from_design_md` + `stitch_apply_design_system`)
   ya está disponible y será el contrato default desde **v7.0** (cutover
   duro previsto; ver `doc/migrations/v7_stitch_native_chain.md`).

2. **Prompt template 4-capas + validador** — Context (≤80 palabras) /
   Components (lista) / Style (hex codes) / Platform.
   `validate_stitch_prompt` corre por defecto en modo `warn` (errores
   reportados pero no bloqueantes durante 2 semanas para medir falsos
   positivos antes de promover a `strict`). Detecta E1 colores nombrados
   (auto-resuelve contra DESIGN.md), E2 prompts que mezclan layout +
   componentes (propone split layout-first / components-second), W1
   longitud >500 chars (excluye prefijo DESIGN.md), W2 Layer 1 verbosa,
   W3 Layer 2 escrita como prosa.

3. **Fallback chain** — `stitch_generate_screen_v2` aplica el ladder
   `edit_baseline → variants_refine → regenerate` cuando la llamada
   natural falla. Clasifica el error (`transient | content | unknown`)
   para decidir si reintentar. El Flash safety-net fue eliminado en
   v6.4.0 (cuota inexistente). El parámetro `max_total_attempts: 3` se
   mantiene como hard ceiling para evitar loops de healing.

4. **Batched build_site** — `stitch_build_site_batched_v2` particiona
   pantallas en grupos de ≤4 (priorizando tag `group` explícito, luego
   prefijo de `route`, luego chunks ordenados) y aplica una pasada final
   de `edit_screens` con un prompt de unificación de tema cuando hay >1
   batch. Resuelve el límite duro de ~5 pantallas conectadas por
   `build_site` que Google reporta en foros.

5. **Quota tracking + safety net** — **ELIMINADO en v6.4.0**. Stitch MCP es
   free of charge — la tool `get_stitch_quota_status`, el hook
   `stitch-quota-guard.mjs`, el cache `.quality/stitch_quota.json` y las
   settings `quota` + `flash_safety_net` fueron retirados. Cualquier referencia
   en la documentación de versiones previas es obsoleta.

### Settings (`templates/settings.json.template` → `stitch`, v6.4.0)

```json
{
  "stitch": {
    "modelId": "GEMINI_3_8_FLASH",
    "contract": "native_v2",
    "fallback": {
      "enabled": true,
      "strategy": ["edit_baseline", "variants_refine", "regenerate"],
      "max_total_attempts": 3
    },
    "prompt": { "validator_mode": "warn" }
  }
}
```

### Compatibilidad

- 100% backwards-compatible para callers v5.31: las 13 tools v1 siguen
  registradas. Las tools v2 v5.31 (`generate_design_md_tool`,
  `upload_design_md_to_stitch`, `validate_stitch_prompt`,
  `stitch_generate_screen_v2`, `stitch_build_site_batched_v2`) siguen
  funcionando en modo `stitch.contract=inline_prefix_v1`.
- 6 tools nuevas en v6.4.0 (chain nativa): `stitch_upload_design_md`,
  `stitch_create_design_system`, `stitch_create_design_system_from_design_md`,
  `stitch_update_design_system`, `stitch_list_design_systems`,
  `stitch_apply_design_system`. Default `stitch.contract=native_v2` para
  proyectos nuevos.
- `/plan` Paso 6 fue migrado al pipeline v2 en v5.31.1. La transición a la
  chain nativa (omitir tokens del prompt cuando DS aplicado) se entrega en
  la PR-2 del PRD `stitch_native_migration_prd.md`.
- Cutover duro previsto en **v7.0**: `inline_prefix_v1` se elimina,
  migración obligatoria al upgrade. Documentado en
  `doc/migrations/v7_stitch_native_chain.md`.

### Migration tools (v6.5.0)

3 tools nuevos en `server/tools/stitch_migration.py` orquestan el paso de
`inline_prefix_v1` a `native_v2`, todos siguiendo el MCP Path Contract
v6.0.1 (content-passing):

- **`detect_stitch_migration_case`** — clasifica el proyecto en uno de
  los 6 casos canónicos (A: ya en native_v2; B: Stitch unused; C:
  DESIGN.md sin Stitch project; D: Stitch project con screens sin DS;
  E: DESIGN.md custom; F: multirepo). Devuelve `recommended_action` +
  `evidence`.
- **`migrate_project_to_native_v2`** — planning-only. Dada una case,
  devuelve `actions[]` + `files_to_write` + `stitch_calls[]` +
  `settings_patch` + `confirmation_required` (caso D pide literal
  `MIGRATE-RETROACTIVE`, caso E pide `APPLY-PROPOSAL`). La skill
  `/visual-setup --migrate-stitch` orquesta la ejecución.
- **`get_stitch_migration_stats`** — agrega
  `.quality/logs/stitch-migration.jsonl` y devuelve un verdict
  `{no_data | in_progress | completed | failed}` para dashboards de
  readiness de cara al cutover v7.0.

`upgrade_project` emite el hint `stitch_migration_alignment` y la
columna `stitch_contract` en `get_version_matrix` cuenta cuántos
proyectos siguen en legacy. El playbook completo de la skill vive en
[.claude/skills/visual-setup/SKILL.md](../../../.claude/skills/visual-setup/SKILL.md)
sección "Modo `--migrate-stitch` (v6.5.0)".

### Plan completo

[doc/plans/v5.31.0_stitch_autopilot_plan.md](../../../doc/plans/v5.31.0_stitch_autopilot_plan.md)
documenta los 5 cambios, fases de implementación, riesgos, métricas de
éxito y rollback plan.

## SpecBox-Stripe MCP (v0.1 alpha — independent package)

Setup-as-code para Stripe, complementando al Stripe MCP oficial (que cubre runtime de negocio pero no setup). Empaquetado como `packages/specbox-stripe-mcp/` con stack Python + FastMCP + stripe SDK — mismo runtime que el engine pero versionado y desplegado de forma independiente.

### Tools (H1 MVP)

| Tool | Uso |
|------|-----|
| `verify_connect_enabled` | Gate de entrada: ¿puede esta platform crear cuentas Connect Express? Canary create+delete. |
| `setup_webhook_endpoints` | Crea o reutiliza los 2 webhook endpoints (platform + connect) con eventos correctos. Idempotente por metadata + url + connect. Recupera secret con `expand=['secret']` en reuse. |
| `setup_products_and_prices` | Reconcilia catálogo por `tier_key`. Products mutables, prices inmutables (shape drift → new price + archive old). |
| `get_setup_status` | Health check read-only. Verdict ∈ {ready, partial, not_setup} + remediation_steps. |

### Principios

- Idempotencia por `metadata.specbox_managed="true"` + lookup key natural (url, tier_key, seller_idx).
- Test-mode por defecto; `sk_live_*` rechazado salvo `allow_live_mode=true` + token literal.
- Evidencia fire-and-forget: cada call escribe observación Engram + heartbeat `stripe_mcp_call` al engine, pero ningún fallo en esas integraciones rompe la tool.
- Secrets nunca a disco — se devuelven al caller, que los inyecta vía `specbox-supabase.set_edge_secret` (PRD hermano, pendiente).

### Roadmap

- **H1 (v0.1 alpha)** — T1-T4 + telemetría + tests ✅ (88% coverage, 98 unit + integration suite gated por `STRIPE_CI_SECRET_KEY`)
- **H2 (v1.0 GA)** — integración con `/stripe-connect` Paso 9.5 (bloqueado por set_edge_secret), docs públicas, benchmarks
- **H3 (v1.1)** — `setup_test_sellers`, `teardown_test_mode`, alias store, OAuth v2

### Referencias

- PRD: [doc/prd/specbox_stripe_mcp_prd.md](../../../doc/prd/specbox_stripe_mcp_prd.md)
- README: [packages/specbox-stripe-mcp/README.md](../../../packages/specbox-stripe-mcp/README.md)
- Tracking: FreeForm backend `ff-2051992d4368`, US-SPECBOX-STRIPE

## SpecBox-Supabase MCP (v0.1 alpha — independent package)

Setup-as-code para Supabase Edge Function secrets, complementando al MCP oficial de Supabase (que no cubre secrets management — gap en [supabase-community/supabase-mcp#120](https://github.com/supabase-community/supabase-mcp/issues/120)). Cierra la última acción manual del flujo `/stripe-connect`: inyectar los 4 secrets de Stripe en las Edge Functions del proyecto. Empaquetado como `packages/specbox-supabase-mcp/` con stack Python + FastMCP + httpx + Supabase Management API.

### Tools (H1 MVP)

| Tool | Uso |
|------|-----|
| `set_edge_secret` | Bulk POST /v1/projects/{ref}/secrets. Idempotente (GET previo para computar previously_present/absent). Valores NUNCA en logs ni Engram. |
| `list_edge_secrets` | GET read-only. Devuelve nombres + updated_at (nunca valores). Si expected_names, computa missing_names/extra_names. |
| `unset_edge_secret` | Bulk DELETE con confirm_token literal. Pre-action Engram audit observation antes del DELETE. |

### Principios

- Idempotencia por existence-by-name (la API de Supabase sobrescribe bulk POST).
- Test-mode not applicable (Supabase no tiene modos); seguridad destructiva vía `confirm_token` literal en unset.
- PAT redactado en logs (`sbp_****<last6>`); valores de secrets nunca persisten.
- Reuso de `lib/response.py`, `lib/engram_writer.py`, `lib/heartbeat.py` vía copy-from-stripe (Opción A del PRD §6).

### Integración con /stripe-connect

Paso 9.5 de la skill invoca `set_edge_secret` con los 4 secrets obtenidos de los pasos 9.5.2 previos. Graceful degradation si el MCP no está registrado (fallback a copy-paste manual en dashboard).

### Roadmap

- **H1 (v0.1 alpha)** — T1 (set), T2 (list), T3 (unset) + telemetría + tests + docs + integración con `/stripe-connect` ✅ (91% coverage)
- **H2 (v1.1)** — `base_url` self-hosted support (parcialmente implementado), alias store para PATs multi-proyecto

### Referencias

- PRD: [doc/prd/specbox_supabase_mcp_prd.md](../../../doc/prd/specbox_supabase_mcp_prd.md)
- README: [packages/specbox-supabase-mcp/README.md](../../../packages/specbox-supabase-mcp/README.md)
- Tracking: FreeForm backend `ff-2051992d4368`, US-SPECBOX-SUPABASE (7 UCs, 36 ACs)

## Spec-Code Sync (v5.0)

Automatic PRD update with what each /implement phase touched:

- **Delta capture** (Paso 5.1.1a): After each phase, generates structured Markdown with the files created, modified and deleted, decisions and healing events, compared with the plan (UC-12601): `aggregate_phase_outputs(..., plan_content)` gives each line of `phase_outputs.jsonl` with `plan_phase` N the files of the plan's «Fase N» (its `**Ficheros:**` line, `server/plan_contract.py`; by number, not by position; `phase_index` stays the skill's order), and each block lists the files that are extra or missing (up to 50 of each, with the total; deleted ones count as touched; a planned path ending in «/» is a folder; a retried phase does not report the other attempt's files as missing). `plan_comparison` has the run against the plan phases that were executed (not the other UCs' phases), with the full lists. Without `plan_phase`, or with a plan that does not declare files per phase (contract 0), the block says «Comparación no disponible: el plan no declara ficheros por fase», and `get_implementation_status` does not count that as a deviation.
- **Acceptance by tests** (`run_acceptance_check` and `regenerate_evidence`, UC-12601): with `results_content` (the acceptance tests' `results.json`, one run or a list where the latest wins) each criterion passes only when its tagged tests (`results[].id`, ids normalized) pass; FAIL fails, any other status (SKIP) is no result, and without a test it is «sin prueba»; `method: "results"`. A `results_content` that cannot be read is an error (`INVALID_RESULTS`), never a silent fallback. Without it, the old search for the criterion's id in the code, marked `method: "heuristic"` with a note. It reads the criteria lines /prd writes (`- [ ] **AC-01**:`), skips «Implementation Status» sections, opens a UC's section only by its whole id, and a story's UCs are the ones a heading, a list item or a table row opens with.
- **Drift gate** (`specbox drift` and `get_drift_report`, UC-12602): the local CI's `desviacion` block compares the files the branch changes (against `origin/main`, deleted ones left out) with what its UCs claim. The branch's UCs come from the commit subjects and the branch name, or else from the active UC marker. A UC claims a file by its plan (the `**Ficheros:**` line of a phase whose criteria are its own; a path ending in «/» is a folder) or by the receipts of its criteria (`files`). The report shows each file with its UC or «sin UC», the dependencies the branch adds to `package.json`, `pyproject.toml`, `pubspec.yaml` or `go.mod` that the plan's «Dependencias nuevas» does not declare, the excluded files with the project's list, and the closed UCs of the same repository the change touches with the proposal to review their criteria (UC-12603). Only the project's exclusions leave a file out (`drift.exclude` in `.claude/settings.json`, up to 200 globs as in .gitignore: `docs` covers the folder, `/CHANGELOG.md` only the root); branches that carry no UC by design are skipped by prefix (`drift.skip_branch_prefixes`; by default `dependabot/`, `deps/`, `docs/`, `ci/`, `release/`). Both are read from the base branch, not from the branch under check, so a branch cannot loosen its own gate. The shared server matches the exclusions with a work cap per call (`EXCLUDE_TOO_COSTLY`, which fails in «block»), globs of up to 20 wildcards and paths up to 1024 characters. In a satellite the board and the plans come from the orchestrator. The command sends every plan that names one of the branch's UCs; the server decides whose each phase is: the UC its criteria name, else the only UC the plan names, else the plan's owner (the only UC in its title, its file name or its text). A plan of another UC that only mentions the branch's claims nothing for it. The gate does not judge only when no UC of the branch claims a file and one of them exists on the board, is still open and has a plan that declares no files per phase (older than the contract): it says so, counts none as «sin UC» (`not_judged`) and the command reports «sin comprobar», never green. A UC the board does not have, a closed one, or one without a plan, does not switch the gate off: its files are «sin UC». With the board unreadable the result is at most a warning; with Trello or Plane the measure only warns. The measure `drift_gate` (since 6.46.0, «warn» by default) decides: in «block» the command exits with 1 when a file has no UC or a dependency is undeclared; in «warn» it shows the report and exits with 0; in «off» it checks nothing. A branch over 20 000 files, or with a path over 1024 characters, is not compared file by file and fails in «block» (node_modules or vendor pushed by mistake). Without a board it does not run; without `specbox login`, without an answer from the MCP or without the tool it reports «sin comprobar», which the local CI shows as a warning, never as green. `get_drift_report` only reads; without a board session it opens a native board with the connection's identity only when the project declares it native (the command deduces the type for an old config: an «owner/repo» id is native).
- **PRD write** (Paso 8.5.1a / 7.7a): Appends `## Implementation Status` section to PRD (append-only)
- **MCP tools**: `get_implementation_status(project_path, item_id)`, `write_implementation_status(...)`
- **Parser**: Reads Implementation Status from PRDs into structured JSON with `overall_status` and `delta_count`

## External Skill Registry (v5.0)

External skills with `manifest.yaml` can be installed, versioned, and auto-discovered:

- **Manifest**: `name`, `version` (semver), `author`, `description`, `compatibility` (stacks), `triggers`, `depends_on`
- **Install**: `install.sh --skill <path|git-url>` (global) or `--local` (project)
- **Auto-discovery**: During /prd, skills matching stack + keywords are activated automatically
- **MCP tools**: `discover_skills(...)`, `validate_skill_manifest(...)`
- **Template**: `templates/skill-manifest.yaml.template`

## Standalone Acceptance Check (v5.0)

BDD acceptance testing without full /implement pipeline:

- **Skill**: `/acceptance-check` — validates AC from PRD against code
- **MCP tools**: `run_acceptance_check(project_path, item_id, branch)`, `get_acceptance_report(project_path, uc_id)`, `get_e2e_gap_report(project_path, project)`
- **GitHub Action**: `templates/github-actions/acceptance-gate.yml` (solo a mano, `workflow_dispatch`; comenta en la PR que se le indique)
- **Output**: PR-comment-ready Markdown with per-AC verdict

## E2E Gap Detection (v5.12.0)

Deteccion automatica de UCs sin evidencia E2E durante el upgrade de proyectos:

- **MCP tool**: `get_e2e_gap_report(project_path, project)` — escanea PRDs, detecta UCs sin HTML Evidence Report, propone plan de testing
- **Integrado en upgrade**: `upgrade_project` incluye `e2e_alignment` hint que recomienda ejecutar el gap report
- **Integrado en matrix**: `get_version_matrix` incluye `e2e_gap_hint` para post-upgrade
- **Output**: Coverage % por UC, lista de ACs sin evidencia, plan propuesto con framework y directorio por stack
- **Flujo**: upgrade_project → copiar files → get_e2e_gap_report → plan E2E → ejecutar tests → evidencia completa

## Contextual Hints (v5.0)

- Hints shown first 3 times a skill is used in a project (then disappear)
- Counter stored in `.quality/hint_counters.json`
- Not shown if project has > 5 completed UCs
- MCP tools: `get_skill_hint(project_path, skill_name)`, `record_skill_hint(...)`

## Public Benchmarking (v5.0)

- **MCP tool**: `generate_benchmark_snapshot(output_path)` — aggregated, anonymized metrics
- **REST endpoint**: `GET /api/benchmark/public` — JSON metrics (no auth required)
- **Output**: `docs/benchmarks/snapshot_{date}.md` with Metodología section

## Quality Audit — ISO/IEC 25010 (v5.22)

On-demand auditoría de calidad de software bajo estándar SQuaRE. Invocación
manual via `/audit [project]`, nunca automática. Produce PDF con brand
embed.build + JSON schema v1.0 persistidos como evidencia del proyecto.

### Características auditadas (8 bloques)

1. **Functional Suitability** — completeness via AC status + AG-09 verdicts
2. **Performance Efficiency** — large files, hot-path heuristics, perf config presence
3. **Compatibility** — lockfile presence, declared engine versions, infra
4. **Usability** — README, CLAUDE.md, docs, Stitch designs
5. **Reliability** — healing ratio + test pass rate
6. **Security** — semgrep (OWASP Top 10) + gitleaks (secrets) + pip-audit/npm audit (deps) + checkov (IaC)
7. **Maintainability** — **mix 60/40 documentado**: 60% clásico (lizard, jscpd, file size, test ratio) + 40% SpecBox (AC, evidencia, healing, board, PRD divergence)
8. **Portability** — Dockerfile/compose, .env.example, hardcoded paths scan

Cada bloque emite: `score` 0-100, `traffic_light`, `raw_metrics`,
`findings[]` con severidad, `recommendations[]` priorizadas por AG-11.

### Herramientas externas (instalación perezosa)

Todas son **opcionales**. Al lanzar `/audit`, el skill:
1. Llama `check_audit_tools_status(project_path)` — detecta qué falta.
2. Si faltan, pregunta al usuario: instalar / continuar sin ellas / cancelar.
3. Si instala → ejecuta `.quality/scripts/install-audit-tools.sh --yes`.
4. Si continúa sin ellas → el audit reporta gaps en `tools_used` sin abortar.

Nada se instala durante `install.sh` o `upgrade_project`. Install completamente
on-demand y consentido.

| Tool | Para | Installer | Stack hint |
|------|------|-----------|------------|
| semgrep | SAST OWASP Top 10 | `uv pip install semgrep` | multi |
| gitleaks | Secret scanning | `brew install gitleaks` (macOS) / `go install ...` | multi |
| pip-audit | Python deps | `uv pip install pip-audit` | python |
| npm | Node/JS deps | Node.js install | react/node |
| checkov | IaC | `uv pip install checkov` | si hay Dockerfile/TF |
| lizard | Cyclomatic complexity | `uv pip install lizard` | multi |
| jscpd | Duplication | `npm install -g jscpd` | multi |

### MCP tools (4)

| Tool | Uso |
|------|-----|
| `run_quality_audit(project, scope, project_path)` | Ejecuta los 8 analizadores y devuelve `QualityReport` bruto + `audit_tools_status` |
| `attach_audit_evidence(project, report)` | Persiste PDF + JSON bajo `evidence/audits/` y actualiza `project_meta.last_audit` |
| `get_last_audit(project)` | Devuelve el resumen del último audit registrado en `meta.json` |
| `check_audit_tools_status(project_path)` | Reporta qué tools externas están instaladas / faltan + comandos de instalación |

### Agente AG-11 Quality Auditor

Distinto de **AG-08** (gate interno por fase en `/implement`). AG-11 es
externo, on-demand, no bloqueante, y su responsabilidad es **sintetizar**
justificaciones y recomendaciones sobre el `QualityReport` bruto que
produce el tool — nunca modifica código ni ejecuta tests.

Definición: `agents/ag-10-quality-auditor.md`.

### Evidencia persistida

```
STATE_PATH/projects/<project>/evidence/audits/
  audit_YYYYMMDDTHHMMSSZ.json    ← schema v1.0
  audit_YYYYMMDDTHHMMSSZ.pdf     ← brand embed.build, NumberedCanvas
```

El `project_meta.last_audit` se actualiza tras `attach_audit_evidence` para
que cualquier consumidor (incluido specbox_cloud) muestre el último audit
sin escanear el filesystem.

### Fuera de alcance v1 (reservado para v2)

- Hooks automáticos post-`/implement`
- Gates bloqueantes por score mínimo
- Histórico / tendencias / diffs entre auditorías
- Dashboard web dedicado
- Integración con CI/CD externo

## Cognitive Load Reduction (v5.29.0)

Sistema de documentos canónicos `doc/app/app_prd.md` y `doc/app/app_spec.md` que `/prd`, `/plan` y `/visual-setup` consultan en su Paso 0.0 para evitar repreguntar al usuario lo que ya está decidido a nivel de proyecto. Se complementa con un motor de autopilot de 4 niveles (low / conservador / equilibrado / agresivo) que reduce las interrupciones por feature de ≥17 (baseline v5.28) a ≤8 en el preset por defecto `equilibrado`.

### Documentos canónicos (`doc/app/`)

| Archivo | Contenido | Mantenedor |
|---------|-----------|------------|
| `app_prd.md` | Visión, audiencia + JTBD, perímetro v1/v2/never, métricas, roadmap de US, stakeholders | usuario (5 zonas manual) + engine (1 zona auto: roadmap) |
| `app_spec.md` | Stack, tracking backend, brand & visual, convenciones, autopilot, decisiones canónicas | engine (3 zonas auto: stack, tracking_backend, autopilot) + usuario (2 manual) + ambos (1 hybrid: canonical_decisions) |

Cada documento se divide en **zonas con políticas distintas**: `manual` (solo usuario), `auto` (engine reescribe tras eventos), `hybrid` (append-only, ambos contribuyen). Las zonas se delimitan con marcadores HTML `<!-- @specbox:zone start kind="..." id="..." -->` invisibles en renderizado.

### Skills v5.29.0

| Skill | Trigger | Modo | Propósito |
|-------|---------|------|-----------|
| `/app-init` | "app init", "init app docs", "create canonical docs" | direct | Crea o refresca `doc/app/app_prd.md` y `doc/app/app_spec.md`. 3 modos: init (5 preguntas mínimas), refresh (solo zonas auto), upgrade-zones (insertar marcadores en docs manuales). |
| `/app-sync` | "app sync", "check app drift", "reparar app docs" | direct | Verifica/repara/revisa drift entre canónicos y realidad. 4 subcomandos: --check, --repair, --review, --rebuild-from-tracking. |
| `/queue review` | "queue review", "revisar cola", "resolver pendientes" | direct | Procesa decisiones diferidas en `doc/app/decisions_queue.md`. Off por default (`autopilot.queue_enabled=false`). |

### Autopilot

Configuración en `.claude/settings.local.json`:

```json
{
  "specbox": {
    "backend_type": "freeform",
    "freeform_root_absolute": "/Users/.../doc/tracking",
    "autopilot": {
      "level": "equilibrado",
      "image_budget_eur_per_feature": 5,
      "auto_confirm_overrides": [],
      "always_ask_overrides": [],
      "queue_enabled": false
    },
    "app_docs_sync": {
      "block_on_drift": false
    }
  }
}
```

Niveles:

- `low` (v5.28 default implícito): pregunta todo. Sin sección autopilot, este es el comportamiento.
- `conservador`: solo auto-confirma cosmético (tokens, stitch_design_per_screen, design_system_update_check).
- `equilibrado` (recomendado, v5.29 default): cosmético + visual derivado si confianza alta (veg_preview score≥0.8, image_cost dentro de budget) + heredables desde `app_spec.md`.
- `agresivo`: añade definition_quality_gate auto si AC score≥0.7. Recomendable solo después de validar `equilibrado` durante 1-2 semanas.

**Inviolables** (nunca auto-confirman): `image_cost_over_budget`, `destructive_action`, `branch_to_main_push`. Las acciones destructivas siempre se preguntan/bloquean independientemente del nivel y de los overrides del usuario.

Tabla canónica de los 19 `decision_keys` documentada en `doc/plans/v5.29.0_cognitive_load_reduction_plan.md` sección 3.

### Sync enforcement (Capa 5, warning-only en v5.29.0)

5 piezas que mantienen los canónicos alineados con la realidad:

| Pieza | Archivo | Rol |
|-------|---------|-----|
| Orquestador sync | `server/app_docs/sync.py` | `verify_app_docs`, `apply_app_docs_sync(event)`, `record_signature` |
| Decorador transactional | `server/app_docs/decorators.py` | `@requires_app_docs_sync` para tools mutadoras |
| Hook pre-commit | `.claude/hooks/app-docs-sync-guard.mjs` | Detecta drift por signature; warning en v5.29.0, bloqueante en v5.29.1 |
| Skill `/app-sync` | `.claude/skills/app-sync/` | Resolución manual de drift |
| Drift detector multi-fuente | `server/app_docs/drift_detector.py` | S1 stack lockfiles, S2 brand-kit dangling refs, S3 roadmap-vs-tracking, S4 canonical undocumented |

Telemetría unificada en `.quality/app_docs_drift.jsonl`. La tool MCP `app_docs_drift_for_heartbeat` devuelve un payload compacto utilizable por consumidores externos (specbox_cloud, scripts ad-hoc).

Para promover el hook a bloqueante (v5.29.1+):
```json
{ "specbox": { "app_docs_sync": { "block_on_drift": true } } }
```

### FreeForm first-class

`onboard_project` ahora defaults a `backend_type="freeform"` cuando no se pide Trello/Plane explícitamente. Trello/Plane sigue disponible para proyectos con reporting externo a clientes, pero ya no es el default.

Auto-discovery vía `detect_project_backend(project_path)` con prioridad de 5 niveles:

1. `.claude/settings.local.json` → `specbox.backend_type` explícito
2. `doc/tracking/items.json` presente (signal de filesystem)
3. Legacy: `settings.local.json` → `trello.boardId` / `plane.projectId`
4. `doc/app/app_spec.md` zona "tracking_backend"
5. Default: `freeform`

Migración Trello/Plane → FreeForm: nueva tool `migrate_to_freeform_tool(project, target_path, dry_run=True)` que descarga items + comments + attachment URLs al filesystem local. Validación de path absoluto (FreeForm requiere absoluto desde v5.29 por el BLOCKER fix).

### BLOCKER fix: FreeForm + remote MCP

Pre-v5.29 había un bug crítico silencioso: `set_auth_token(backend_type='freeform', root_path='doc/tracking')` con MCP en VPS escribía en el filesystem del VPS, no del cliente. v5.29 ahora:

- Rechaza paths relativos en `FreeformBackend.__init__` con `FreeformPathError`.
- En `set_auth_token`, resuelve paths relativos contra el server CWD solo cuando MCP es local (sin `SPECBOX_ENGINE_MCP_URL`). Con MCP remoto, exige path absoluto del cliente.
- Helper cliente `.claude/hooks/lib/freeform-path.mjs` calcula el absoluto desde `git rev-parse --show-toplevel`.

**v5.33.0 — Defense in depth**: la rama 1 (`/app-init` resuelve el absoluto explícitamente) ya estaba en v5.29. v5.33 añade dos capas más para clientes que no pasan por `/app-init`:

- **Hook universal `.claude/hooks/freeform-path-guard.mjs`** (PreToolUse) intercepta `mcp__SpecBox-MCP__set_auth_token` y `mcp__SpecBox-MCP__onboard_project`. Si el path es relativo (o si la default `"doc/tracking"` queda implícita), el hook lo reescribe al absoluto del repo cliente via `hookSpecificOutput.updatedInput` antes de que la llamada salga al MCP. Auto-rewrite silencioso, no bloquea. Bloquea exit 2 solo cuando el CWD no es git y la resolución es ambigua. Audit trail en `.quality/logs/freeform-path-rewrites.jsonl`.
- **Tool MCP `detect_local_root_path()`** declara el contrato (requires_absolute_path, default_relative_path, client_resolution_recipe). Read-only, sirve a `/app-init`, claude.ai mobile y integraciones externas como documentación ejecutable.

Las 3 capas son aditivas e independientes. Removerla cualquiera no desbloquea el bug mientras las otras estén en pie.

Migration tooling para 10 casos hipotéticos (`detect_v529_migration_case`):

| Case | Estado del proyecto | Acción |
|------|---------------------|--------|
| 1 | Empty | `/app-init` |
| 2 | v5.28 FreeForm + local MCP | Warn, recomendar path absoluto |
| 3 | v5.28 FreeForm + remote MCP | **BACKUP REQUIRED**, descargar VPS data, reconciliar |
| 4 | v5.28 Trello | Sin cambios; `/app-init` opcional |
| 5 | v5.28 Plane | Idem 4 |
| 6 | Multirepo | Solo el orchestrator corre `/app-init`; satellites heredan |
| 7 | Active UC | Diferir migración hasta cierre del UC |
| 8 | Pending feedback | No-destructivo; cae a la rama de backend |
| 9 | Manual app_*.md sin marcadores | `/app-init --upgrade-zones` con backup obligatorio |
| 10 | Fresh clone | `./install.sh` primero |

## Implement Task Isolation (v5.32.0)

Cierra el out-of-scope explícito de v5.30.0 (PR #20): forzar mecánicamente
la delegación a Tasks aisladas que el SKILL.md de `/implement` ya documentaba
pero no enforcer. v5.32 añade los 5 guardrails que faltaban — sin rediseñar
la arquitectura — y los cablea de forma observable.

### Working set por feature

`.quality/evidence/{feature}/` mantiene 4 archivos:

| Archivo | Vida | Quien escribe | Quien lee |
|---------|------|---------------|-----------|
| `pipeline_state.json` | toda la run | orquestador (Paso 0.4a + tras cada fase) | `pipeline-phase-guard.mjs` |
| `execution_context.json` | toda la run, immutable | orquestador (Paso 0.4b) | cada Task delegado, hooks |
| `phase_outputs.jsonl` | append-only durante la run | cada Task al cierre | Spec-Code Sync (Paso 5.1.1b, 8.5.1a) |
| `checkpoint.json` | toda la run, sobrescrito | orquestador post-fase | resume al iniciar nueva sesion |

`.quality/active_agent.json` — **transient** (escrito antes de cada
`Task(AG-XX)`, borrado tras retorno) — leido por
`file-ownership-guard.mjs` para validar Write/Edit del agente activo.

`.quality/task_isolation.json` — telemetría local (counters bumped por hooks +
SKILL post-Task block).

### Tools / módulos (Python)

- `server/implement_context/execution_context.py` — Pydantic model + atomic write.
- `server/implement_context/phase_outputs.py` — append/read/aggregate.
- `aggregate_for_spec_sync(feature)` → `SpecSyncAggregate` con `overall_status`, `delta_count`, `files_*` deduped, `phases[]`, `total_duration_s`, `total_healing_attempts`.
- **Sin el Python del engine (UC-11202, US-112)**: `/implement` usa las tools `build_execution_context` (devuelve `{path, content, changed}` del `execution_context.json`, que el cliente escribe) y `aggregate_phase_outputs` (el agregado a partir del contenido de `phase_outputs.jsonl`, más `phase_deltas` en Markdown para `write_implementation_status`). Las dos pasan por las mismas funciones (`execution_context_content`, `aggregate_phase_entries`) que la ruta local, así que el contenido es el mismo. El skill ya no tiene bloques Python. Tests: `tests/test_implement_context_tools.py`.

### Hooks nuevos

- `context-budget-guard.mjs` — PreToolUse(Agent|Task). Estima tokens del prompt (chars/4) y avisa o bloquea según la medida `context_budget` (UC-12210): `task_isolation.task_budget_mode` de `settings.local.json` (gana), luego el de `settings.json` salvo el «warn» de la plantilla, y si no, la política del tablero («warn» por defecto, budget `16000`). Valores `off`, `warn` y `block` (`strict` = `block`). Registra cada lanzamiento en `.quality/logs/context-budget.jsonl`. Claude Code lanza los subagentes con «Agent»; hasta UC-12208 el hook solo escuchaba «Task» y no se ejecutaba.
- `file-ownership-guard.mjs` — PreToolUse(Write/Edit). Valida la ruta contra el ownership del agente declarado en `active_agent.json`. Modes warn|strict|off. Suspicious paths (`..`, `/abs`) siempre BLOCKED.

### Settings

```json
{
  "specbox": {
    "implement": {
      "task_isolation": {
        "enabled": true,
        "task_budget_tokens": 16000,
        "ownership_mode": "warn"
      }
    }
  }
}
```

### Compatibilidad

100% backwards-compatible. Cualquier proyecto sin `execution_context.json`
ni `phase_outputs.jsonl` ve los guards como no-ops, y Spec-Code Sync cae al
fallback de `git diff`.

### Plan completo

[doc/plans/v5.32.0_implement_task_isolation_plan.md](../../../doc/plans/v5.32.0_implement_task_isolation_plan.md)
documenta los 5 gaps cerrados, fases, riesgos, métricas y rollback.

## VSCode Discoverability (v6.6.0)

US-VSCODE-DISCOVERABILITY cierra el funnel post-install que abrieron
v6.2.0 (Marketplace) y v6.3.0 (Native Default OAuth). El sidebar
`specbox.skills` ya no muestra una lista hardcoded de 15 skills (con
un fantasma `remote` eliminado en v6.1.0 y 11 skills reales ausentes):
ahora **auto-detecta** los skills instalados leyendo
`~/.claude/skills/*/SKILL.md` (global) y
`${workspace}/.claude/skills/*/SKILL.md` (local), los agrupa en
**7 categorías canónicas** (Pipeline / Quality / Visual / Tracking /
Stripe / Lifecycle / Other), y al hacer click sobre cualquier skill
abre una **ficha de ayuda** con 4 bloques (qué hace, cuándo usarlo,
comando exacto a teclear, ejemplo) + botón "Copiar al portapapeles".

**El click NO ejecuta el skill** — sólo despliega la ficha. La
invocación queda manual en el chat de Claude Code. Decisión cerrada
en `/discovery vscode_discoverability_sidebar`: la API de Claude Code
no expone hoy invocación pública de slash commands desde extensiones.

Componentes nuevos en `vscode-extension/`:

| Archivo | Rol |
|---|---|
| `src/views/skill-loader.ts` | Loader puro del filesystem + parser de frontmatter YAML mínimo |
| `src/views/skill-categories.ts` | Mapping skill→categoría tipado, 7 categorías en orden fijo, iconos consistentes |
| `src/views/skill-card.ts` | `buildSkillCardContent` + `buildSkillCardItems` + `showSkillCard` (QuickPick + botón copy) |
| `src/views/skill-defaults.ts` | Diccionario estático con las 4 secciones de cada uno de los 25 skills canónicos |
| `media/walkthrough/step-discover-skills.md` | 5º paso del walkthrough "Explore your skills" con command link al sidebar |
| `tests/skill-{loader,categories,card}.test.mjs` | 20 nuevos casos `node:test` zero-deps |

Cambios cross-impact en código existente:

- `src/constants.ts` — `CORE_SKILLS` renombrado a **`KNOWN_SKILLS`**:
  ahora es la lista canónica de categorización (drift detector source
  of truth), no la fuente de verdad runtime. El runtime lee del
  filesystem siempre.
- `src/install.ts::getInstalledSkills()` — lee directamente con
  `readdirSync`, no filtra contra `KNOWN_SKILLS`.
- `src/health.ts::checkSkills()` — `installed` es lo que hay en disco
  (conteo honesto en el sidebar); `missing` es `KNOWN_SKILLS` menos
  disco (mantiene el checklist del onboarding).
- `media/walkthrough/step-install.md` y su descripción en
  `package.json` — eliminada la afirmación "Install 15 skills"; ahora
  "Install all SpecBox skills and hooks".
- `src/views/skills-tree.ts` — refactor mayor: del flat list al árbol
  jerárquico (7 categorías root colapsables → skills hijos) +
  `command` en cada `SkillItem` + tooltip rico desde
  `SKILL_DEFAULTS.whatItDoes`.

Tests: 34/34 verdes (`npm test` en `vscode-extension/`), sin
regresión sobre los 14 OAuth previos. El smoke test manual del
reviewer humano (AC-25 del PRD) queda como gate antes del merge —
auto-merge OFF para esta US.

- Plan: [doc/plans/US-VSCODE-DISCOVERABILITY_plan.md](../../../doc/plans/US-VSCODE-DISCOVERABILITY_plan.md)
- PRD: [doc/prd/US-VSCODE-DISCOVERABILITY_prd.md](../../../doc/prd/US-VSCODE-DISCOVERABILITY_prd.md)
- Discovery: [doc/discovery/vscode_discoverability_sidebar/icp_jtbd.md](../../../doc/discovery/vscode_discoverability_sidebar/icp_jtbd.md)

## Loopback Resilience (v6.6.1)

UC-652 (bajo US-VSCODE-GITHUB-OAUTH) cierra dos defectos del flujo OAuth de la
extensión descubiertos en el smoke test post-deploy de v6.3.0 (cross-repo con
`specbox_cloud#49` / UC-905):

1. **Timeout del loopback prematuro.** `startLoopbackServer` armaba el timeout
   de 5 min al crear el server, antes de que el usuario navegara. Leer la
   pantalla "Confirm your account" del cloud, cambiar de cuenta GitHub o
   despejar el diálogo "open external website" de VS Code agotaba el reloj y el
   callback caía en un puerto muerto (`ERR_CONNECTION_REFUSED`). Ahora el
   timeout es de **10 min** y se arma vía `armTimeout()` idempotente **sólo tras
   un `openExternal` exitoso**, de modo que el tiempo de setup no cuenta contra
   la ventana de sign-in.

2. **Token persistido sin verificar identidad.** `runSignIn` guardaba el
   `mcp_token` sin comprobar a qué developer resuelve. Ahora llama
   `fetchWhoami()` antes de persistir, rechaza con `identity_unverified` si el
   cloud no confirma identidad, y muestra el handle real ("Signed in as
   @handle"). Cierra **UC-645 AC-05**, que estaba especificado pero sin
   implementar.

Helper `describeSignInError()` centraliza copys accionables (`timeout` /
`browser_blocked` / `identity_unverified`) para el onboarding y el comando
directo `specbox.signIn`. Strings nuevas en los bundles l10n EN + ES.

Sólo toca `vscode-extension/` (`oauth.ts`, `auth.ts`, `extension.ts`, l10n) +
tests (47/47 verde, +4 del timeout diferido).

- PR: [#80](https://github.com/EmbedBuild/specbox-engine/pull/80)

## Fast Activate (v6.6.2)

UC-653 (bajo US-VSCODE-GITHUB-OAUTH) es un hotfix crítico descubierto tras
publicar v6.6.1 al Marketplace: la extensión se quedaba indefinidamente en
**"Activating…"** para prácticamente todos los usuarios.

**Causa raíz** (confirmada vía Extension Host log: `specbox-engine` inicia
activación y nunca reporta finalización): `activate()` hacía `await` en serie
de `health.run()`, el prompt del `ExtensionUpdater` y el onboarding gate. El
`showInformationMessage("SpecBox Engine updated to vX. Update extension?")` del
updater **bloquea hasta que el usuario pulsa**. Como cada release bumpa la
versión, tras publicar v6.6.1 todos tenían engine local 6.6.0 ≠ extensión
6.6.1 → el prompt saltaba en cada primer `activate` y, al estar `await`eado,
VS Code se quedaba en "Activating…" hasta que el usuario respondiera.

**Fix** (sólo `vscode-extension/src/extension.ts`): `activate()` ahora registra
comandos/vistas y arma el polling de identidad de forma **síncrona**, y retorna
de inmediato. Todo el trabajo lento o interactivo (health check, prompt de
update, onboarding gate, refresh inicial de identidad) se mueve a
`runStartupTasks()`, disparado con `void` (fire-and-forget) y con guards en cada
fase para que nada pueda volver a colgar la activación.

Trade-off aceptado: las welcome views del sidebar pueden mostrar estado vacío
~1-15s al arrancar (hasta que `health.run()` resuelve y dispara `setContext`) —
un parpadeo breve a cambio de eliminar el cuelgue.

- PR: [#81](https://github.com/EmbedBuild/specbox-engine/pull/81)

## Zero-Friction Onboarding (v6.7.0)

Dos features encadenadas del onboarding de la extensión VSCode, mergeadas en
PR [#82](https://github.com/EmbedBuild/specbox-engine/pull/82).

**US-VSCODE-ZERO-PYTHON** elimina Python del path del cliente. El beta-tester
ICP-2 se bloqueó por la dependencia de Python; como el MCP server se sirve
gratis en remoto, el modo Local no aportaba valor suficiente para justificar
la fricción. Cambios en `vscode-extension/`:

- `src/mcp.ts` — eliminado el modo Local del MCP (la QuickPick local/remote, la
  rama `uv run` / `python -m server.server` y el `findEnginePath` huérfano).
  `configureSpecbox()` ahora escribe directamente el endpoint hospedado
  (`npx mcp-remote https://mcp-specbox-engine.jpsdeveloper.com/mcp`). Engram
  migra de `pip/pipx install engram` a `brew install
  gentleman-programming/tap/engram` (binario nativo sin dependencias) con
  fallback a instalación manual del binario cuando no hay Homebrew. Engram
  sigue **Required**. Helpers puros testeables: `buildRemoteServerConfig`,
  `buildEngramInstallPlan`.
- `src/health.ts` + `constants.ts` + `statusbar.ts` + `onboard.ts` +
  `views/status-tree.ts` — eliminado `checkPython`, el campo `python` de
  `HealthResult`, `REQUIRED_PYTHON_VERSION` y toda referencia derivada. El panel
  Status ya no muestra fila Python.
- `media/walkthrough/step-prerequisites.md`, `package.json`, `README.md`,
  `README.es.md` — purgada toda mención a Python; Engram documentado vía brew.

**US-VSCODE-PREREQ-GATE** añade un gate de prerequisitos no bloqueante. Cierra
el drift entre "lo que la UI sugiere" y "la realidad" (JE-G.3): un usuario podía
creer que SpecBox estaba operativo cuando le faltaba una pieza crítica.

- `src/prerequisites.ts` (nuevo) — `evaluatePrerequisites(health)` puro:
  clasifica el entorno en `ready | degraded` sobre el set crítico (Claude Code,
  Engram, Node, MCP SpecBox, MCP Engram; GGA es opcional y no dispara).
  `buildPrereqWarning` produce el texto accionable. `showPrereqGate` es la capa
  vscode.
- `src/extension.ts` — en `runStartupTasks`, tras el health check, dispara el
  gate con su propio try/catch (patrón fire-and-forget de v6.6.2): si
  `degraded`, `showWarningMessage` no bloqueante con botones (Run Setup Wizard /
  Configure MCP / Open Guide) avisando que SpecBox puede no funcionar
  correctamente; silencio si `ready`. Nuevo comando `specbox.checkPrerequisites`
  ("SpecBox: Check Prerequisites") para re-evaluar a demanda.
- Documentado en walkthrough + README EN/ES; comando en `package.json` +
  `package.nls.json` / `package.nls.es.json`.

Tests: +9 (`tests/mcp.test.mjs` + `tests/prerequisites.test.mjs`), 56/56 verde.
Decisiones de producto: sin fallback air-gapped (MCP remoto gratuito); severidad
warning no bloqueante; alcance del gate incluye MCP configurado.

## Engine Auto-Clone (v6.9.0)

US-VSCODE-AUTOCLONE cierra el funnel de onboarding en máquina limpia: hasta
v6.8.0 la extensión VSCode, cuando no encontraba el engine en disco
(`resolveEnginePath()` fallaba en config/workspace/rutas comunes), solo ofrecía
un `showOpenDialog` que apuntaba a una carpeta inexistente — el usuario no sabía
qué repo clonar. Como el repo es **público**, la extensión ahora lo clona ella
misma, **automáticamente y sin preguntar** (solo notifica).

- **UC-109/UC-110** (`vscode-extension/src/install.ts`): helpers puros
  `ENGINE_REPO_URL`, `managedEnginePath()` (`~/.specbox/specbox-engine`),
  `isManagedPath()`; y `cloneManagedEngine(deps)` con git runner inyectable que
  **nunca lanza** y limpia el dir parcial si el clone aborta. `resolveEnginePath`
  inserta el auto-clone como paso 3.5 (entre rutas comunes y `showOpenDialog`),
  idempotente: un clon gestionado ya presente se reutiliza sin re-clonar.
- **UC-111** (`vscode-extension/src/updater.ts`): `pullManagedEngine()` hace
  `git pull --ff-only` como Phase 0 de `runUpdateFlow`, **solo** si el engine
  resuelto ES el gestionado (`isManagedPath===true`). Un clon propio del usuario
  en otra ruta nunca se toca (protección ICP-1). Un pull fallido es un warning no
  bloqueante (patrón fire-and-forget v6.6.2).
- **UC-112**: walkthrough + README (ES+EN) describen el auto-clone; el `git clone`
  manual deja de ser prerequisito de la extensión (la instalación CLI se conserva).

Tests: +14 (`vscode-extension/tests/autoclone.test.mjs`), 94/94 verde, `tsc` limpio.
Auto-merge OFF: el smoke real del clone contra GitHub en máquina limpia fue el
gate humano (PR #86, mergeado).

- Plan: [doc/plans/US-VSCODE-AUTOCLONE_plan.md](../../../doc/plans/US-VSCODE-AUTOCLONE_plan.md)
- PRD: [doc/prd/US-VSCODE-AUTOCLONE_prd.md](../../../doc/prd/US-VSCODE-AUTOCLONE_prd.md)

## Atomic Backend Switch (v6.9.1)

US-BACKEND-SWITCH-NATIVE rediseña "cambiar de backend" como **una sola
operación atómica** y cierra el path-bug de MCP remoto que dejaba el cambio
hacia/desde `native` (Cloud) roto en producción (reproducido en dogfooding:
un `migrate_backend(freeform→native, dry_run=True)` leía el filesystem del
**servidor MCP remoto** —22 US/112 UC del propio engine en el VPS, o 0/0— en
vez de las 11/88 del cliente).

- **Tool atómica `switch_project_backend`** (`server/tools/migration.py`):
  orquesta migrate → seed identity → switch de los 3 lugares de config →
  exit-report como **todo-o-nada**. `migrate_backend`/`switch_backend` siguen
  funcionando pero recomiendan la tool atómica.
- **Orquestador testeable** (`server/migration/orchestrator.py`): `run_switch`
  compone los pasos como callables inyectables; `rollback.py` deshace la
  migración de datos (DELETE del proyecto native nuevo) si un paso posterior
  falla; `count_guard.py` bloquea el execute si el dry-run leyó 0 items o el
  conteo confirmado no coincide.
- **Content-passing** (`resolve_source_backend`): el source `freeform` se lee
  del `source_content` del cliente vía memory-mode `FreeformBackend`, nunca del
  FS del servidor. trello/plane de la API; native del `NativeBackend` DTO.
- **Native**: `require_dev_token` fail-fast antes de cualquier I/O;
  `write_target` preserva estados (no degrada a backlog como `import_spec`);
  colisión `on_collision`; `native_exit_report` (reservas/membresías/audit)
  mostrado antes de confirmar; `onboard_project --backend native` documenta
  `native_db_state=empty`.
- **Skill `/switch-backend` online-first**: elimina la precondición bloqueante
  "MCP local" (contradecía la decisión canónica "Transporte único MCP remoto +
  content-passing", UC-668), lee el source del cliente y escribe los 3 lugares
  de config de vuelta en el cliente (write-back).

Tests: `tests/test_backend_switch_native.py` — 24 passed (0 skipped con
`docker compose -f docker-compose.dev.yml up`). AC-18 reproduce el bug original;
AC-19 migra freeform→native contra Postgres real preservando estados.

- PRD: [doc/prd/US-BACKEND-SWITCH-NATIVE_prd.md](../../../doc/prd/US-BACKEND-SWITCH-NATIVE_prd.md)
- Plan: [doc/plans/US-BACKEND-SWITCH-NATIVE_plan.md](../../../doc/plans/US-BACKEND-SWITCH-NATIVE_plan.md)
- Discovery: [doc/discovery/backend_switch_native/icp_jtbd.md](../../../doc/discovery/backend_switch_native/icp_jtbd.md)

## Batch Ingest a Native (v6.9.2)

US-NATIVE-BATCH-INGEST cierra el gap de **transporte** de v6.9.1 descubierto en
dogfooding migrando `specbox_cloud` (133 KB / 568 ítems) freeform→native: la
**lógica** del switch funcionaba, pero `switch_project_backend` con
`source_type='freeform'` exigía el `items.json` completo como **un único string**
(`source_content`), y un board real no cabe fiablemente en un parámetro de tool sin
riesgo de truncado/corrupción silenciosa. El MCP es siempre remoto desde v6.7.0 (no
ve el filesystem del cliente).

La solución es **ingesta por lotes server-side**: una sesión de migración
multi-llamada `start → append × N → commit` donde el cliente envía el `items.json` en
chunks pequeños y verificables (SHA-256 por chunk), el servidor los acumula en una
zona de staging efímera, y al commit verifica integridad global (hash reensamblado +
conteo declarado) **antes** de ingestar en **una transacción atómica**. El chunking es
solo del transporte; la escritura sigue siendo todo-o-nada (rollback total ante fallo
a mitad). No relaja el blindaje de seguridad (dev_token validado server-side al start,
escritura solo en el tenant, sin exponer `service_role`).

| Componente | Archivo | Rol |
|------------|---------|-----|
| Sesión + staging | `server/migration/batch_session.py` | `MigrationSession` + `SessionStore` (dict en memoria + TTL, time_fn/id_fn inyectables). Staging efímero: una sesión sin commit expira y el cliente reinicia limpio (no hay resume). |
| Integridad | `server/migration/integrity.py` | `sha256_hex` puro — único punto de hashing para chunk-check y pre-flight global. |
| Escritura atómica | `server/backends/native_backend.py::ingest_atomic` | 3 fases (US, UC+AC, comments) en **una** `conn.transaction()` → rollback total real (vs el per-item `continue` de `write_target`). Estados preservados verbatim. Re-valida membresía al commit (cubre TTL de identidad expirado en migración lenta). |
| Plan I/O-free | `server/migration/writer.py::build_write_plan` | Clasificación + resolución de parent + orden como datos puros, compartido por `write_target` (intacto) e `ingest_atomic`. |
| Tools MCP | `server/tools/migration.py` | `start_migration_session` (valida dev_token 1 vez, cache reusado), `append_migration_chunk` (hash por chunk), `commit_migration_session` (pre-flight global + ingesta atómica). `switch_project_backend` acepta `batch_session_id` y rutea su paso de escritura por la ingesta cuando el source freeform excede `BATCH_TRANSPORT_THRESHOLD_BYTES` (64 KB). |
| Skill | `.claude/skills/switch-backend/SKILL.md` | Paso 3b: plan de transporte por lotes (nº chunks, tamaño, hash) + resumen post-commit, **sin pegar el blob**. |

Envelopes de las tools: `accepted` / `CHUNK_HASH_MISMATCH` / `SESSION_NOT_FOUND` /
`DUPLICATE_CHUNK_INDEX` / `UNAUTHENTICATED` / `FORBIDDEN_SESSION` / `committed` /
`PREFLIGHT_FAILED` / `COMMIT_FAILED`.

Tests: `tests/test_native_batch_ingestion.py` — 19 passed (10 unit + 9 Postgres-gated
con `docker compose -f docker-compose.dev.yml up`). El E2E (UC-684) cruza un
`items.json` **≥100 KB / 120 UC** de estados mixtos por el transporte por lotes real
verificando Postgres == source y estados done/backlog 1:1 — el test que faltaba y por
el que el gap pasó (los previos usaban fixtures pequeñas en memoria). Suite native sin
regresión (78 passed).

- PRD: [doc/prd/US-NATIVE-BATCH-INGEST_prd.md](../../../doc/prd/US-NATIVE-BATCH-INGEST_prd.md)
- Plan: [doc/plans/US-NATIVE-BATCH-INGEST_plan.md](../../../doc/plans/US-NATIVE-BATCH-INGEST_plan.md)
- Discovery: [doc/discovery/native_batch_ingestion/icp_jtbd.md](../../../doc/discovery/native_batch_ingestion/icp_jtbd.md)
- Hallazgo origen: [HALLAZGO-v6.9.2-transporte-source-grande.md](../../../HALLAZGO-v6.9.2-transporte-source-grande.md)

## Provisión + contrato de project_id (v6.9.3)

US-NATIVE-PROVISION cierra los 2 gaps que bloquearon el caso de uso central
("subir mi proyecto a SpecBox Cloud") descubiertos validando v6.9.2 al migrar
`specbox_cloud` freeform→native de cero: el **transporte por lotes funcionó**
pero la migración se bloqueó en `start_migration_session` con
`Developer X is not a member of project EmbedBuild/specbox_cloud`. Dos gaps de
diseño combinados:

- **GAP 1 — provisión**: el path batch (`start → append → commit`) no
  provisionaba `public.projects` + `public.project_members` cuando el proyecto
  nace de cero. Huevo-gallina **enforced por FK**
  (`project_members.project_id REFERENCES projects(project_id)`): para ser
  miembro el tenant debe existir, pero lo crearía la propia migración. El path
  **no-batch** (`migrate_backend`) sí provisionaba; el batch no.
- **GAP 2 — contrato project_id**: engine/native usa `owner/repo` (TEXT libre);
  el panel slugifica a `embedbuild-specbox-cloud`. Los dos lados nunca acordaron
  el formato.

Decisiones canónicas (discovery `provision_native_project_id_contract`,
registradas en `app_spec.md` §6 + `doc/decisions/native_project_id_contract.md`):

- **D1 `native_project_id_contract`** = `owner/repo` canónico almacenado +
  display slug derivado URL-safe. Punto único de normalización
  `server/coordination/project_id.py` (`canonical_project_id` / `display_slug` /
  `validate_project_id`); el panel consume el mismo contrato. Cero migración de
  ids existentes, sin colisión cross-owner, trazabilidad GitHub directa.
- **D2 `native_provision_authority`** = el engine auto-provisiona **al creador**
  como `project_admin` server-side en migración de cero (excepción de bootstrap).
  El §6 del panel (*"panel = único editor de project_members"*) se acota: el
  panel sigue siendo editor de **otros** miembros; un proyecto pre-existente del
  que el caller no es miembro NO se auto-une (`FORBIDDEN`).

| Componente | Archivo | Rol |
|------------|---------|-----|
| Helper canónico | `server/coordination/project_id.py` | `canonical_project_id` / `display_slug` / `validate_project_id` — punto único de verdad (UC-818) |
| Role en seed | `server/migration/native_handling.py::seed_native_identity(role=...)` + `identity.py::add_project_member` (valida `VALID_PROJECT_ROLES`) | creador como `project_admin` (UC-819) |
| Provisión atómica | `server/migration/native_handling.py::provision_native_project` | UPSERT `projects` + `seed_native_identity(project_admin)` + fila `audit_log` (`OP_PROVISION_PROJECT`), una transacción, idempotente, no degrada admin (UC-820) |
| Integración batch | `server/tools/migration.py::start_migration_session` (`_maybe_auto_provision`) | auto-provisión antes del gate cuando el target nace de cero; `ForbiddenError` → envelope `FORBIDDEN` (UC-821) |

Seguridad (Frontier 2): la provisión valida el dev_token (fail-fast), escribe
solo en el tenant del caller, queda en `audit_log`, no relaja `deny_anon` ni
expone `service_role`; el DSN nunca se serializa.

Tests: `tests/test_native_provision.py` — 15 passed (4 puros UC-818 + 11
Postgres-gated). El E2E `test_e2e_provision_then_migrate_from_scratch` (UC-822)
cruza BD vacía → auto-provisión → ingesta por lotes → verificación (project_id
canónico, creador `project_admin`, 1 US / 40 UC / 120 AC con estados
done/backlog preservados, display_slug correcto) — el camino sin cobertura por
el que el gap de v6.9.2 pasó. Suite native sin regresión (402 passed).

**Cambio coordinado en el panel** (`EmbedBuild/specbox_cloud`, su propio repo):
relajar la validación INSERT de `apps/api/src/routes/projects.ts:140,173` para
aceptar `owner/repo` cuando el backend es native + derivar el display slug con
el contrato compartido. Documentado en `doc/decisions/native_project_id_contract.md`.

- PRD: [doc/prd/US-NATIVE-PROVISION_prd.md](../../../doc/prd/US-NATIVE-PROVISION_prd.md)
- Plan: [doc/plans/US-NATIVE-PROVISION_plan.md](../../../doc/plans/US-NATIVE-PROVISION_plan.md)
- Discovery: [doc/discovery/provision_native_project_id_contract/icp_jtbd.md](../../../doc/discovery/provision_native_project_id_contract/icp_jtbd.md)
- Decisión: [doc/decisions/native_project_id_contract.md](../../../doc/decisions/native_project_id_contract.md)
- Hallazgo origen: [HALLAZGO-v6.9.3-provision-y-project-id.md](../../../HALLAZGO-v6.9.3-provision-y-project-id.md)

## Tenant huérfano + auto-provisión robusta (v6.9.4)

US-ORPHAN-PROVISION cierra el cuarto eslabón de la cadena de hallazgos del
dogfooding: v6.9.3 implementó la lógica de auto-provisión correctamente, pero
**otra ruta la desactivaba en el camino real**. Validando v6.9.3 migrando
`specbox_cloud` freeform→native de cero, `start_migration_session` seguía
bloqueándose con `FORBIDDEN` sobre una BD verificada vacía.

**El bug, en una frase**: `setup_board`
([`server/backends/native_backend.py`](../../../server/backends/native_backend.py)) hacía
`INSERT INTO projects` **sin crear membresía**, fuera de `provision_native_project`.
Se dispara en cada `set_auth_token` native (`spec_driven.py:276`), en `import_spec`
y en migraciones legacy. Cualquiera deja un **tenant huérfano** (fila en
`public.projects` con CERO miembros). Entonces `_maybe_auto_provision`
(`migration.py`) veía `exists=True` → `return False` (creía que era un tenant
legítimo) → el gate de membresía → **FORBIDDEN**. El ecosistema se saboteaba a sí
mismo. El test de v6.9.3 (UC-822) no lo veía porque ejercía el camino **limpio**
(BD vacía → provisión), nunca un `setup_board` previo creando la fila huérfana.

**Decisión (discovery `orphan_tenant_provision`): Enfoque Combinado — defensa en
profundidad**, dos capas aditivas:

- **FIX A (UC-824)** — `setup_board` para native delega en `provision_native_project`
  (tenant + membresía en una transacción), resolviendo la identidad del session
  `dev_token`. Nunca deja un proyecto con cero miembros. Idempotente: no degrada un
  admin existente. `setup_board` ahora **requiere** un token válido (no puede crear
  un tenant sin dueño). El id no se valida contra el contrato canónico aquí
  (`validate_id=False`) — preserva la permisividad histórica de `setup_board` sobre
  el id; el camino de migración from-scratch sí valida (`validate_id=True`).
- **FIX B (UC-825)** — `_maybe_auto_provision` distingue **tenant huérfano**
  (0 miembros → adopta, crea la membresía del creador) de **tenant real**
  (≥1 miembro → `FORBIDDEN`, AC-13 intacto). La condición pasa de "no existe" a
  "no existe O sin miembros".

**Invariante**: *un tenant native nunca debe existir sin al menos un miembro; si por
estado sucio legacy lo está, la auto-provisión lo adopta*. El flujo es convergente:
cualquier estado sucio (0 miembros) se recupera a limpio (1 miembro = creador admin)
en el primer `start_migration_session`, sin `FORBIDDEN`.

**Seguridad**: un tenant con 0 miembros no tiene a quién robar — adoptarlo es seguro.
**No contradice la decisión canónica D2** (`native_provision_authority`): la refina,
precisando que "proyecto pre-existente protegido por AC-13" = fila con ≥1 miembro.

| Componente | Archivo | Cambio |
|------------|---------|--------|
| FIX A | `server/backends/native_backend.py::setup_board` | Delega en `provision_native_project` (UC-824) |
| FIX A helper | `server/migration/native_handling.py::provision_native_project` | Params opcionales `name` + `validate_id` |
| FIX B | `server/tools/migration.py::_maybe_auto_provision` | Cuenta `project_members`; adopta huérfano (UC-825) |

**Estándar transversal adoptado (UC-827)**: los E2E de migración deben partir de
**estados sucios realistas**, no solo de BD/fixtures vírgenes. El patrón recurrente
de los 4 hallazgos del dogfooding fue *"el test pasa con el camino ideal; el
dogfooding encuentra el camino real"*. El E2E `test_e2e_orphan_then_migrate_recovers`
([`tests/test_native_orphan_provision.py`](../../../tests/test_native_orphan_provision.py))
crea la fila huérfana **primero** y verifica la recuperación end-to-end por el
transporte por lotes (≥64 KB), preservando estados done/backlog 1:1. Tests:
`tests/test_native_orphan_provision.py` 7 passed; suite native completa sin regresión
(396 passed).

- PRD: [doc/prd/US-ORPHAN-PROVISION_prd.md](../../../doc/prd/US-ORPHAN-PROVISION_prd.md)
- Plan: [doc/plans/US-ORPHAN-PROVISION_plan.md](../../../doc/plans/US-ORPHAN-PROVISION_plan.md)
- Discovery: [doc/discovery/orphan_tenant_provision/icp_jtbd.md](../../../doc/discovery/orphan_tenant_provision/icp_jtbd.md)
- Hallazgo origen: [HALLAZGO-v6.9.4-setup-board-tenant-huerfano.md](../../../HALLAZGO-v6.9.4-setup-board-tenant-huerfano.md)

## Tenant-Scoped Keys + FreeForm exploded migration (v6.9.5)

Tres cierres descubiertos en el dogfooding de migrar `Dental-Data/DDBoss-Web-Saas`
freeform→native (PRs #100/#101/#102):

**UC-707 — Tenant-scoping de PKs (el bloqueante).** El ingest atómico
FreeForm→Native colisionaba en `user_stories_pkey` porque la PK era el `us_id`
lógico (`US-01`) **sin** namespacing por proyecto: en un Postgres multi-tenant
compartido dos proyectos no podían tener ambos un `US-01`. Causa raíz **solo de
schema** — `native_backend.py` ya estaba tenant-scoped (toda query filtra
`project_id AND id`, todo INSERT pasa `project_id`); solo faltaba la constraint.
`0009_tenant_scoped_pks.sql` (+ mirror supabase) mueve la PK de
US/UC/AC a compuesta `(project_id, id)` y recablea las 2 FKs hijas a compuestas
same-tenant (idempotente vía guards `pg_constraint`, sin backfill). Bundle:
envelope accionable `SOURCE_TOO_LARGE_USE_BATCH` (>64 KB freeform→native sin
sesión de lotes), target native autosuficiente desde `dev_token` en
`_ensure_target` (antes el imposible "Target backend not configured"), y
`parse_item_id` aceptando sufijo alfabético (`[UC-004b]` → `UC-004b`).

**UC-708 — Tests stale.** 7 en `test_spec_mutations.py` (el mock
`_fake_get_session_backend` no aceptaba el kwarg `items_content` de UC-660) + 2 en
`test_audit_log_destructive.py` (UC-706 hizo que `create_us/uc/ac` auditen; los
tests esperaban el contrato previo). Conteos/orden ajustados contra Postgres dev.

**UC-709 — Dialecto FreeForm exploded en `/switch-backend`.** Algunos repos
guardan FreeForm como `index.json` anidado (`{user_stories:[...]}`) +
`us/*.md`/`uc/*.md` con AC en checkboxes `- [x]`, en vez del array `items.json`
plano que la migración consume — fallaba en el preview con `got dict`. Nuevo
`server/migration/freeform_normalize.py` (transform puro anidado→flat; modo
*faithful* con `ac_texts`, modo *degradado* sintetizando placeholders desde
`ac_total` con conteos exactos + flag `ac_degraded`). Error accionable en
`freeform_backend.py` que nombra el dialecto + la receta. `SKILL.md` añade
pre-flight de formato (Paso 3/3a, el fallo sale en el paso 0) + gate de
prerequisitos native (Paso 2: tenant + whoami + DSN-en-server) antes de leer el
source. Validado contra escala DDBoss (15 US / 82 UC / 501 AC).

- PRs: [#100](https://github.com/EmbedBuild/specbox-engine/pull/100),
  [#101](https://github.com/EmbedBuild/specbox-engine/pull/101),
  [#102](https://github.com/EmbedBuild/specbox-engine/pull/102)

## Dual-Backend — espejo Native best-effort (v6.10.0)

US-11 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) permite que un
proyecto **reporte a dos backends a la vez**: un primario (`trello`/`plane`/`freeform`,
fuente de verdad, escritura síncrona) y un **espejo Native** best-effort (escritura tras el
primario, fallos logueados y nunca propagados; las lecturas solo consultan el primario).
Caso disparador: cliente con Trello intocable (alimenta herramienta de cliente-final) que
quiere el panel Native a la vez. Regla dura: primario `native` → dual prohibido
(`MIRROR_ON_NATIVE_FORBIDDEN`).

| Componente | Archivo | Rol |
|---|---|---|
| Wrapper | `server/backends/dual_backend.py` | `DualBackendWrapper(SpecBackend)`: duplica los 12 métodos de escritura, resuelve el item espejo por id lógico (`UC-XXX`/`US-XX`), traga y loguea todo fallo del espejo |
| Dispatch | `server/auth_gateway.py::get_session_backend` | Único chokepoint: con bloque `mirror` en config envuelve el primario; sin él, path idéntico al baseline |
| Config | bloque `mirror` en los 3 lugares de verdad (registry / app_spec / settings) | Persistencia transaccional con rollback (`apply_switch_transactional`); solo `project_id`+`dev_token`, nunca DSN (Frontier 2) |
| Tools | `enable_mirror` / `disable_mirror` | Validan auth del espejo + backfill inicial idempotente |
| Tests | `tests/test_dual_backend.py` | Garantía crítica vía fallo inyectado: el primario nunca se degrada por el espejo |

- PRs: [#106](https://github.com/EmbedBuild/specbox-engine/pull/106)–[#110](https://github.com/EmbedBuild/specbox-engine/pull/110)

## UC Lifecycle Metrics (v6.10.0)

US-12 (board del orquestador, satélite engine) hace medible el lead time real de
implementación por UC en el backend Native, corrigiendo tres defectos estructurales: el
inicio nunca se registraba (`start_uc_atomic` hace un UPDATE crudo sin auditar), el evento
de fin era best-effort y podía perderse (`_release_uc_native` traga fallos por diseño), y
no existían `started_at`/`completed_at`. **El cómputo vive en la BD; el engine queda fino.**

### Captura (migración 0012)

- **Triggers sobre `use_cases`**: cualquier escritor de `state` — presente o futuro,
  incluido SQL manual — queda capturado transaccionalmente. `AFTER UPDATE OF state … WHEN
  (OLD.state IS DISTINCT FROM NEW.state)` inserta en **`uc_state_transitions`**
  (append-only: from/to, `us_id` snapshoteado, developer, source, occurred_at; sin FKs,
  como `audit_log`). Un BEFORE trigger mantiene `use_cases.started_at` (primer inicio gana,
  re-ciclos no lo pisan) y `completed_at` (último cierre gana).
- **Contexto vía session GUCs** (`SET LOCAL`, mueren con la transacción — cero fuga de
  pool): `server/coordination/lifecycle.py::set_lifecycle_context` inyecta
  `app.developer_id` / `app.change_source` en los 3 escritores (`start_uc_atomic`,
  `update_item` con cambio de state — side-fix: UPDATE+audit ahora atómicos —,
  `ingest_atomic` con `source='import'`). Degradación honesta: sin GUC → developer NULL +
  `interactive`, nunca un error.
- **Imports excluidos por construcción**: la ingesta hace INSERT (no dispara el trigger de
  UPDATE) → UCs importados ya `done` quedan sin transiciones ni timestamps y no contaminan
  la métrica.

### Analítica (0013, 0014, 0016) — contrato de honestidad

Vistas planas (no matviews; <3ms con 1000 UCs): **`v_uc_lifecycle`** (lead_time,
`measurable`, `cycles`, `last_source`), **`v_lifecycle_kpis`** (p50/p90 SOLO sobre medibles
interactivos; **`coverage_pct`** dice qué fracción del done representa la métrica;
`done_by_import`/`done_unmeasured` siempre visibles, jamás promediados), `v_us_progress`,
`v_weekly_throughput`, y **`v_active_time_estimate`** (clustering de sesiones por huecos
>30min — estimación etiquetada como tal, NULL antes que un 0 falso). Consumo: rol
**`specbox_analytics_ro`** (0014, GRANT solo vistas — el panel lee directo) y tool MCP
read-only **`get_project_kpis`** (tenant = el de la sesión). NO confundir con la vista
`project_kpis` (0011, US-08): dominio progreso/reservas, intacta.

**Coste y revisión (UC-12403).** `get_project_kpis` añade el tiempo de revisión (`review_time_p50`,
`review_time_p90` en segundos, `review_episodes`): de la entrada en revisión a la aceptación o la
devolución de una persona, o a la vuelta a trabajo; los episodios abiertos no cuentan. Y `tokens`: p50 y
p90 por UC y por criterio de las UC con dato real (tabla `uc_usage`, migración 0038, que llena el hook
`uc-usage` con `report_uc_usage`), y `by_uc` con las 20 más recientes; una UC en revisión o hecha sin dato
real lleva `estimated: true` y, si se puede, la mediana por criterio × sus criterios. Solo cifras: la
tabla no tiene columnas de texto.

### Backfill histórico (0015) — preparado, NO ejecutado

`fn_backfill_lifecycle(project_id, dry_run DEFAULT true)` estima el histórico pre-0012
(started_at ← primer `reserve_uc` del audit o `branch_registry.created_at`; completed_at ←
`complete_uc`, con flag `burst` para ráfagas <10s) marcando todo `source='backfill_estimate'`
y rellenando solo NULLs. **Transiciones = verdad, columnas = caché**: el rollback es
`DELETE … WHERE source='backfill_estimate'` + `fn_recompute_lifecycle_columns(project_id)`,
restauración exacta. La ejecución por proyecto queda gated por la calibración de
estimadores contra datos reales de triggers en periodo solapado.

### Despliegue

Producción aplica los espejos del ledger (`supabase/migrations/20260611000012..16`) vía
`apply_migration` en orden — **pendiente de aplicar**; hasta entonces `get_project_kpis`
fallará en prod por vistas inexistentes. El runner local (`server/db/migrate.py`) las
re-aplica solo en dev/tests.

- PRs: [#111](https://github.com/EmbedBuild/specbox-engine/pull/111)–[#117](https://github.com/EmbedBuild/specbox-engine/pull/117)
- PRD/Plan: `doc/prd/uc-lifecycle-metrics/prd.md` + `doc/plans/uc-lifecycle-metrics_plan.md` en `EmbedBuild/specbox-manager`
- Tests: `tests/test_uc_lifecycle_capture.py` + `TestCompleteTransitionResilience` en `tests/test_audit_uc_lifecycle.py`

## reserve_uc reentrante en transacción (v6.10.1)

UC-1208 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) es un hotfix
descubierto en dogfooding cerrando MGR-US-01 UC-06: tras `reserve_uc(UC)`, llamar `start_uc(UC)`
con el mismo developer fallaba con `current transaction is aborted, commands ignored until end
of transaction block`. Las lecturas, `reserve_uc` directo y `move_uc` funcionaban; solo `start_uc`
rompía.

**Causa raíz**: `reserve_uc` ([server/coordination/reservations.py](../../../server/coordination/reservations.py))
implementaba el re-reserve idempotente capturando `asyncpg.UniqueViolationError` y ejecutando un
`SELECT` de recuperación. En Postgres, **un statement que falla aborta toda la transacción**, y un
`try/except` de Python NO abre un savepoint que la rescate. `start_uc_atomic` envuelve `reserve_uc`
+ `UPDATE use_cases` en una sola transacción; cuando la UC ya estaba reservada por el mismo dev, el
INSERT duplicado violaba la PK `uc_reservations_pkey(project_id, uc_id)`, abortaba la tx, y el SELECT
de recuperación y el UPDATE posterior devolvían el error. **No** era el trigger de lifecycle de la
US-12 (verificado: el `UPDATE use_cases` con sus triggers funciona aislado). El test unitario no lo
detectaba porque usaba un `FakeConn` mock sin la semántica de "transacción abortada" de Postgres
real — patrón UC-827.

**Fix**: `INSERT ... ON CONFLICT (project_id, uc_id) DO NOTHING RETURNING *`. Nunca lanza → la
transacción externa nunca se aborta → el SELECT de recuperación es seguro. Idempotencia (mismo dev)
y `AlreadyReservedError` (otro dev) preservados; el `audit_log` solo se escribe en la primera reserva
genuina. Test PG-gated nuevo `test_start_uc_atomic_after_reserve_same_dev_does_not_abort_tx` reproduce
el bug (sin el fix falla con `InFailedSQLTransactionError`; con el fix pasa). Suite
native/reservas/coordinación/lifecycle: 347 passed.

- PR: [#118](https://github.com/EmbedBuild/specbox-engine/pull/118)

## enable_mirror: auto-init del registry en cloud (v6.10.2)

UC-1104 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) es un hotfix de
producción descubierto en dogfooding al activar el espejo Native sobre el cliente
`potencial_digital_2026` (primario Trello). El backfill Trello→Native se ejecutó y verificó
(11 US / 36 UC / 111 AC), pero persistir el bloque `mirror` falló con `CONFIG_FAILED` /
`failing_place: "registry"` / `Project registry not found at /data/state/projects.json`, así que
el dual-write nunca se activó. El primario (Trello) quedó read-only todo el flujo — la garantía
dura se respetó.

**Causa raíz**: `_write_registry_mirror`
([server/migration/transactional_switch.py](../../../server/migration/transactional_switch.py)) lanzaba
`FileNotFoundError` cuando `$STATE_PATH/projects.json` no existía y `KeyError` cuando el slug no
estaba. En el host MCP **cloud** ese registry nunca se materializó para el proyecto, por lo que la
**primera** escritura de config (el bloque mirror) abortaba la transacción de 3 lugares en el
primer escritor.

**Fix**: el espejo es opt-in best-effort sobre un primario ya vivo, así que ahora auto-bootstrapea
lo que necesita: un `projects.json` ausente se crea, y una entrada de proyecto ausente se
**auto-siembra desde el PRIMARIO** (`spec_backend`/`board_id` tomados de `spec_backend_config` de la
sesión + el arg `primary_board_id`) **antes** de fijar el bloque `mirror`. Una entrada existente
**nunca** se sobrescribe — el primario en disco gana; el bloque mirror es puramente aditivo.
`disable_mirror` sobre fichero/entrada ausente es un no-op seguro. La rollback transaccional borra
el `projects.json` recién creado si un lugar posterior falla (`_read_registry_snapshot` registra
`file_present`; `_restore_registry` lo borra) → el dir de estado queda byte-idéntico.
`primary_backend`/`primary_board_id` se propagan `enable_mirror → apply_mirror_transactional →
_write_registry_mirror` como kwargs opcionales (default vacío → 100% backwards-compatible).

5 tests nuevos en [tests/test_dual_backend.py](../../../tests/test_dual_backend.py) ejercen el estado sucio
real que la suite previa no tocaba (la fixture `trello_project` siempre pre-sembraba la entrada —
patrón UC-827): auto-init con fichero ausente, auto-seed con slug ausente, primario existente no
sobrescrito, rollback que borra el fichero creado, y un e2e de `enable_mirror` que siembra el
registry desde la sesión. Suites dual-backend + transactional-switch: 63 passed, 1 skipped.

- Spec: [doc/feature-requests/FIX_enable_mirror_registry_autoinit.md](../../../doc/feature-requests/FIX_enable_mirror_registry_autoinit.md)

## Living Funnel — site publish-on-release + activation event (v6.11.1)

Tres US del board del orquestador `EmbedBuild/specbox-manager` (satélite engine) cierran el
**funnel site↔engine de punta a punta**: el engine publica su estado vivo y su inventario de
capacidades al site `specbox.build` en cada `/release`, y la extensión VSCode emite el
evento de activación que cierra el funnel anónimo. La única vía de liberar (`/release`) es también
la única vía de publicar → el changelog y el inventario del site nunca divergen del engine.

| US | Qué | Componentes |
|----|-----|-------------|
| **US-16** | **Publish-on-release del estado del engine.** Parser puro de `ENGINE_VERSION.yaml` + `CHANGELOG.md` con derivación determinista de `public_highlights`; publicador UPSERT idempotente a Supabase vía PostgREST con service-role (cliente HTTP inyectable, secreto redactado en logs); CLI re-ejecutable `python -m server.site_publish`. El site lee las tablas y refleja la versión recién liberada sin editar `.astro` a mano. | `server/site_publish/parser.py`, `server/site_publish/publisher.py`, `server/site_publish/__main__.py` (UC-1601..1603, PR #126) |
| **US-20** | **Publish del inventario de capacidades.** Parser puro `build_capability_inventory` extrae del propio código: agentes (`agents/*.md`), decoradores `@*.tool` **reales** (no comentados), skills (`.claude/skills/*/SKILL.md`) y la versión de la extensión VSCode — verificado vs el repo real: **13 agentes, 120 tools, 25 skills, ext v6.11.x**. UPSERT idempotente `merge-duplicates` a 4 tablas `public.engine_{agent,tool,skill,vscode_ext}`; migración SQL versionada `20260618000020` (RLS read-only anon) que cierra la deuda de US-15 (tablas creadas por MCP sin `.sql` en repo). | `server/site_publish/inventory.py`, `supabase/migrations/20260618000020_engine_capability_inventory.sql` (UC-2001..2003, PR #127) |
| **US-26** | **Activation event que cierra el funnel.** `registerActivationUriHandler` persiste el `anon_id` del deep-link de activación en `globalState`; `maybeEmitActivation` emite **UN** evento `activation` idempotente a la RPC `ingest_site_event` sobre `node:https` (cero deps), **sin PII** (solo `ext_version`/`platform`/`vscode_version`), respetando `isTelemetryEnabled`. Verificado e2e: `page_view→cta_click→install_intent→activation` = conversión completa correlacionada en `site_event`. | `vscode-extension/src/activation.ts`, `vscode-extension/src/constants.ts`, `vscode-extension/src/extension.ts` (UC-2601/2602) |

`/release` Paso 6.5 publica estado + inventario en una invocación (`python -m server.site_publish`)
como paso post-commit **no bloqueante**: si la publicación falla, se reporta como WARNING accionable
y el release NO se revierte. El publicador es UPSERT idempotente — re-ejecutarlo es seguro.

**Las tools salen del registro del servidor (UC-6201, US-62).** Leer decoradores `@*.tool` con regex
se perdía las tools registradas como `mcp_instance.tool(...)(fn)`: el site decía 126 cuando el MCP
exponía 192. `registered_tools(engine_root)` pregunta a `server.server.mcp` (lo mismo que devuelve
`tools/list`, con el nombre público y el fichero que la define) y se niega a describir otro checkout
que el importado. `tests/test_site_publish_inventory_parser.py` compara el inventario con lo que un
cliente MCP real recibe en `tools/list`; lo ejecuta el workflow `site-inventory.yml` en cada PR que
toca `server/`.

Tests: +56 verdes — 44 Python (`tests/test_site_publish_*.py`: parser, publisher, inventory
parser/publisher, main) + 6 VSCode `node:test` (`activation.test.mjs`); 94% cobertura del código
nuevo de `site_publish`, ruff limpio, service-role nunca logueada.

- PRD/Plan: `doc/prd/site-self-maintaining-showcase/` + `doc/prd/specbox-site-living-showcase/` en `EmbedBuild/specbox-manager`
- PRs: [#126](https://github.com/EmbedBuild/specbox-engine/pull/126), [#127](https://github.com/EmbedBuild/specbox-engine/pull/127), US-26 mergeada a main

## VSCode Self-Update — remote version check + guaranteed upgrade (v6.11.0)

US-14 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) cierra el funnel que
abrió el auto-clone de v6.9.0: la extensión clonaba y hacía `git pull --ff-only` al arrancar, pero
**solo comparaba la versión de la extensión instalada (`package.json`) contra el `ENGINE_VERSION.yaml`
en disco** ([updater.ts](../../../vscode-extension/src/updater.ts)) — **nunca consultaba el remoto**. Un clon
managed en versión vieja (o una rama divergida del developer) se quedaba atrás en silencio: el
`--ff-only` fallaba sobre historia divergida y solo emitía un warning no bloqueante. Reproducido en
dogfooding el 2026-06-14: el clon en 6.9.4 mientras `origin/main` ya estaba en 6.10.2.

La extensión ahora, al arrancar (fase −1 de `runUpdateFlow`, antes del pull, fire-and-forget):

| UC | Qué | Dónde |
|----|-----|-------|
| UC-1401 | `git fetch origin --tags` + leer `git show origin/main:ENGINE_VERSION.yaml`; sin red / sin git (code 127) → se omite en silencio, activación normal | `vscode-extension/src/install.ts` (`fetchRemote`, `remoteEngineVersion`) |
| UC-1402 | Comparación **semver numérica** (`6.10.2 > 6.9.4`, no lexicográfica); si remota > local → modal accionable **X→Y** con `Update now` / `View changes` / `Later`; "Later" silencia esa versión durante la sesión | `install.ts` (`compareSemver`) + `updater.ts` (`checkRemoteAndOffer`) |
| UC-1403 | `pull --ff-only` en progress bar + **verificación post-upgrade**: relee `ENGINE_VERSION.yaml` y, si la versión no se movió, `showErrorMessage` accionable en vez de declarar éxito | `updater.ts` (`applyUpgrade`, `verifyAndFinish`) |
| UC-1404 | Divergencia (caso developer): `reset --hard origin/main` **con backup `git branch` previo + confirmación modal**; un clon de usuario (no managed) **nunca** se resetea, solo se avisa (`isManagedPath` gate, ICP-1) | `updater.ts` (`handleDivergence`) + `install.ts` (`isDivergedFromRemote`) |

Decisiones (confirmadas con el usuario): fuente de verdad = `origin/main:ENGINE_VERSION.yaml` (no
GitHub Releases API ni tags); detección de divergencia robusta vía
`git rev-list --left-right --count origin/main...HEAD` (ahead>0) además del stderr. `extension.ts`
sin cambios (sigue llamando `runUpdateFlow` fire-and-forget). Helpers puros (sin `vscode`, git
inyectable) siguiendo el split de `install.ts`/`prerequisites.ts`.

Tests: `vscode-extension/tests/updater-remote.test.mjs` — 16 casos `node:test` con `GitRunner` mock
(AC-01..AC-15). Suite 109/109 verde, ningún test toca git ni red.

- PR: [#125](https://github.com/EmbedBuild/specbox-engine/pull/125)
- PRD/Plan: `doc/prd/vscode-engine-autoupdate/` + `doc/plans/vscode-engine-autoupdate_plan.md` en `EmbedBuild/specbox-manager`

### Versiones publicadas y carpetas de confianza (US-108 · UC-10807)

La auditoría de seguridad del 2026-10-27 (ENG-D-01, ENG-D-02) cambió tres cosas de lo anterior:

- **El clon gestionado sigue las etiquetas, no `main`.** `latestReleaseTag` toma la última
  `vX.Y.Z`; el clon nuevo nace en ella y «Update now» hace `checkout --detach` de la etiqueta (ya no
  hay `pull`, ni divergencia, ni `reset --hard`). Un commit en `main` no llega a nadie sin etiqueta.
- **Sin `pull` automático.** `pullManagedEngine` ya no existe: el clon solo se mueve cuando la
  persona acepta una versión, así que «Later» espera de verdad. Solo se ofrece en el clon gestionado;
  un clon propio no se toca.
- **Nada de la carpeta abierta se ejecuta.** `rebuildExtension` solo corre `install-ext.mjs` del clon
  gestionado y con la carpeta de confianza; si no, avisa de actualizar desde el Marketplace. Una
  carpeta con `ENGINE_VERSION.yaml` solo cuenta como engine (estado e instalación) si es de
  confianza, y `install`, `onboard`, `configureMcp` y `signIn` llevan `isWorkspaceTrusted` en su
  `enablement`, como ya decía la descripción del Modo Restringido.

Tests: `updater-remote.test.mjs` (un `install-ext.mjs` trampa que deja una marca si se ejecuta) y
`autoclone.test.mjs`; contra `main` fallan 16.

## La historia sigue a sus UC (UC-4305)

UC-4305 (US-02 del board del orquestador, satélite engine) hace que el board diga en todo momento
qué está en progreso, en revisión y hecho sin mover la historia a mano. Origen (2026-09-28):
`start_uc` dejaba la historia en su columna inicial y `complete_uc` solo comentaba en ella, así que
dos historias seguían abiertas con todas sus UC hechas.

- `derive_us_state(uc_states)` (`server/tools/spec_driven.py`, puro): todas hechas → `done`; alguna
  en progreso → `in_progress`; todas en revisión o hechas → `review`; avance parcial con UC
  pendientes → `in_progress`; nada empezado → `None` (la historia nunca vuelve sola a las columnas
  pendientes). Las UC archivadas (estados fuera del workflow) no cuentan.
- `_sync_parent_us_state` se ejecuta en `start_uc` (native y el resto de backends), `move_uc` y
  `complete_uc` justo después de mover la UC: cambia **solo la historia** (a diferencia de
  `move_us`, que arrastra a las UC) y es best-effort — si mover la historia falla, la operación de
  la UC no falla y la respuesta lo dice. Cuando la historia cambia, la respuesta incluye
  `us_state_change = {us_id, from, to}`.
- `move_us` queda para correcciones manuales; `/implement` y `GLOBAL_RULES.md` lo reflejan.
- Tests: `tests/test_us_follows_ucs.py` — tabla del derivador, FreeForm por contenido (inicio,
  reapertura, revisión, cierre de la última UC, UC archivada, fallo al mover la historia) y un ciclo
  native PG-gated completo (inicio → revisión → cierre → reapertura).

## La extensión solo avanza y cada versión cuenta qué evita (v6.14.1)

- **UC-4307 (US-14) — la extensión nunca se degrada al actualizarse.**
  `vscode-extension/install-ext.mjs` solo instala el `.vsix` cuya versión es la esperada;
  `updater.ts` no reconstruye la extensión cuando el engine local está por detrás de la versión
  en ejecución, y el aviso muestra la versión que quedó instalada (error si no coincide con la
  esperada). Origen: un `.vsix` antiguo olvidado en la carpeta de la extensión la devolvía a una
  versión anterior en cada arranque. Tests: `vscode-extension/tests/extension-no-downgrade.test.mjs`.
- **UC-4302 (US-43) — comprobación de seguridad del release.**
  `.quality/scripts/changelog-security-check.mjs` lista los commits desde la etiqueta de la
  versión anterior, los clasifica como de seguridad por su mensaje (ES/EN) o por los ficheros
  sensibles que tocan, y exige que la entrada superior de `CHANGELOG.md` tenga `### Security`
  con contenido que cuente qué evita la versión, sin severidades, incidentes, reportes ni
  identificadores de vulnerabilidad. `/release` la ejecuta en el paso 7;
  `tests/test_changelog_security_check.py` la cubre, con un caso vivo sobre el propio repositorio.
- **UC-3902 (US-39)** — migración `0026_legacy_tokens_expire.sql`: los tokens sin `expires_at`
  caducan el 2026-12-28.
- **UC-4301 (US-43)** — `SECURITY.md` (ES/EN): cómo avisar de un problema de seguridad, canal
  privado y plazos de respuesta.
- **UC-4302 AC-02 (US-43) — la sección Security llega al site.** El parser del changelog une
  los ítems envueltos en varias líneas (antes solo viajaba la primera) y el publicador envía la
  sección `### Security` de cada versión en `engine_changelog_entry.security_notes` (migración
  `supabase/migrations/20260929000027`, que además versiona `engine_release`, `engine_feature` y
  `engine_changelog_entry`, creadas en su día sin `.sql`). El site la pinta como «Seguridad —
  qué evita esta versión».
- **UC-4303 AC-02 (US-43) — modelo de amenazas del MCP remoto.**
  [doc/security/threat-model.md](../../../doc/security/threat-model.md): quién puede llamar a qué, con
  qué identidad y qué datos se comparten entre clientes. **Referencia obligatoria para toda tool
  nueva**: su sección 8 es la lista que hay que pasar antes de registrar una tool, y la tabla de
  la sección 4 se actualiza en la misma PR.

## Las herramientas de diseño leen el sistema, no un brand kit aparte (US-49 · UC-4901)

Cuando un proyecto tiene **tokens del sistema** (`design-system.tokens.json`, el formato que
`@specbox/tokens` deja en cada app con `npm run build:sync`), son la única fuente de diseño.
Guía pública: [doc/guides/design-system-tokens.md](../../../doc/guides/design-system-tokens.md).

| Pieza | Archivo | Qué hace |
|---|---|---|
| Lector | `server/design_system/tokens.py` | `parse_system_tokens(content, source=)`: resuelve alias por tema y mapea papeles (principal, fondo, texto, estados; h1/h2/body…). Falta un papel obligatorio o el JSON es malo → `SystemTokensError` que dice qué falta |
| Comprobador | `server/design_system/conformance.py` | `find_values_outside(documento, tokens)`: colores, longitudes y duraciones, pesos, interlineados sin unidad, familias y enums de Stitch (`ROUND_*`, `*_FONT`) que ningún token define, con su ubicación. Lo reutilizará UC-4902 |
| Procedencia | `server/design_system/provenance.py` | `candidate_marker(provider)` (`design_role: candidate`, `production_source: system_tokens`, nota y `html_banner`) y `system_tokens_notice()` (aviso `SYSTEM_TOKENS_MISSING` con enlace a la guía); ES/EN por `Accept-Language` |
| Vista del sistema | `server/design_md/system_view.py` | DESIGN.md hecho solo de tokens (front-matter, cuerpo y vista Material 3 para Stitch); el Brand Kit y el arquetipo no se leen |

- **`generate_design_md_tool`** tiene modo **contenido** (`system_tokens_content`,
  `system_tokens_path`, `brand_kit_content`, `veg_content`, `app_prd_content`,
  `app_spec_content` → devuelve `design_md_content` + `suggested_relpath`, sin tocar el disco del
  servidor) y conserva el modo **disco** solo con servidor local (busca los tokens en
  `SYSTEM_TOKENS_CANDIDATE_PATHS`). En remoto, `project_root` sin contenido →
  `DESIGN_MD_CONTENT_REQUIRED`. Con tokens la respuesta trae `values_outside_system` (vacío =
  conforme) y `warnings` (p. ej. una fuente que Stitch no ofrece); sin tokens, `notice`; tokens
  rotos → `SYSTEM_TOKENS_INVALID`, nunca un DESIGN.md del Brand Kit en silencio.
- **Salida candidata**: `stitch_generate_screen[_v2]`, `stitch_edit_screen`,
  `stitch_generate_variants`, `stitch_fetch_screen_code` y `stitch_build_site_batched_v2` llevan
  `candidate_marker`. El de Claude Design llega con `/design-review import`: la vista congelada de
  cada artboard dice en su primera línea que es un candidato.
- **Skills**: `/plan` busca los tokens, genera el DESIGN.md en modo contenido, se lo da a Stitch
  (`stitch_upload_design_md` + `stitch_create_design_system_from_design_md`), guarda cada HTML
  con `html_banner` y escribe la sección **«Fuente de diseño»** en cada plan; sus prompts ya no
  inventan colores ni fuentes. `/visual-setup` 3.7 sigue el mismo contrato.
- El esquema de DESIGN.md admite `None` en pesos, interlineados, radios y espaciado para que un
  documento del sistema no arrastre defaults de arquetipo (`bold: 700`, `lineHeight 1.2`).
- Tests: `tests/test_design_system_tokens.py`, `tests/test_design_md_system_tokens.py`,
  `tests/test_design_candidate_output.py` (fixture: los tokens reales de Tinta en
  `tests/fixtures/design_system/`).

### El gate de diseño bloquea lo que se sale del sistema (UC-4902)

- **Escáner** con las mismas reglas en dos sitios: `server/design_system/code_gaps.py` (para el
  informe) y `.claude/hooks/lib/design-gaps.mjs` (para el hook). Detecta `direct_color` (hex,
  `rgb()`/`hsl()`/`oklch()`…, clases de paleta de Tailwind como `bg-blue-500` o `text-white`,
  `Color(0x…)`/`Colors.x` de Flutter), `font_outside` (familias de `font-family`, `fontFamily`,
  `font-[…]`, Google Fonts, `GoogleFonts.x`), `weight_above` (peso mayor que el máximo de los
  tokens: 600 en Tinta) y `gradient` (gradientes CSS, `bg-gradient-*`/`bg-linear-*`,
  `LinearGradient`). Solo ficheros de UI (css/scss/ts/tsx/js/jsx/astro/vue/svelte/html/dart),
  fuera de `node_modules`, `dist`, `public`, pruebas, `doc/` y las carpetas de tokens vendorizados.
  Vía de escape documentada: `design-gate:ignore` (línea) y `design-gate:disable-file`.
  `tests/fixtures/design_system/code_gap_cases.json` es el contrato que cumplen las dos.
- **Informe**: `get_visual_gap_report(code_files=…, system_tokens_content=…)` añade `design_gaps`
  (hallazgos con `fichero:línea` y `fix`, `by_kind`, `how_to_fix`) y `design_gate` = `pass` |
  `block`. Con tokens, los artefactos del Brand Kit cuentan como presentes (el sistema lo sustituye).
- **Hook** `design-system-gate.mjs` (PreToolUse sobre `move_uc` a review/done, `complete_uc` y
  `gh pr create`): escanea los ficheros de UI cambiados en la rama (commits desde la base +
  sin commit + nuevos) y, en autopilot (`specbox.autopilot.level` ≠ `low`), bloquea con exit 2
  listando qué se detectó y qué hacer; fuera de autopilot avisa. `specbox.design_gate.mode`
  (`block`|`warn`|`off`) lo fija. Sin tokens del sistema no hay nada que comparar: pasa.
- `/implement` Paso 7.8 llama al informe antes de la PR y no sigue con `design_gate: block`.
- Tests: `tests/test_design_code_gaps.py` (casos compartidos en Python y en Node, informe y hook
  contra un repositorio git temporal).

### La extensión habla el mismo idioma visual (UC-4903)

- **Tokens en la extensión**: `npm run sync -- specbox-engine` en `packages/tokens` del
  orquestador vendoriza los tokens en `vscode-extension/media/tokens/` y el símbolo en
  `vscode-extension/media/brand/` (no se editan aquí). El paquete `.vsix` solo lleva
  `foundation.css`, `semantic-light.css`, `semantic-dark.css` y los dos SVG del símbolo
  (`.vscodeignore`).
- **`vscode-extension/src/design.ts`**: `pageTheme()` (el tema de VSCode; oscuro por defecto,
  claro con Light/HighContrastLight), `tokensCss()`, `brandMark()`/`brandBlock()` (la caja
  marcada, decorativa), `lucideIcon(name, {label})` (Lucide al grosor del sistema, con nombre o
  `aria-hidden`) y `renderPage()` (IBM Plex + variables del sistema + clases de estilo de texto de
  `foundation.css`). Ningún color escrito.
- **Página de retorno OAuth** (`oauth.ts`: `renderSuccessPage`/`renderErrorPage`) y **diagnóstico**
  (`health.ts`: `renderHealthReport`, que se repinta al cambiar el tema de VSCode) usan esa
  plantilla. El diagnóstico dice el estado con palabra: `[x] Listo`, `[ ] Pendiente`,
  `[ ] Opcional`.
- **Barra de estado** (`statusbar.ts`): icono nativo de VSCode (la única opción de la plataforma) y
  siempre la palabra — `comprobando`, `sin instalar`, `N pendientes`; con todo bien,
  `[x] SpecBox vX · listo` (la forma de terminal del símbolo). Los avisos de acciones terminadas
  empiezan por `[x]` con `markDone(texto)` de `design.ts` (el lint de cadenas no acepta plantillas
  literales como primer argumento de `show*Message`).
- Tests: `vscode-extension/tests/design-system.test.mjs`.

## Borrar de verdad una UC que nunca tuvo trabajo (US-55 · UC-5501)

`delete_uc` sigue archivando por defecto. Con `purge=true` borra de verdad una UC creada por
error (el origen fue UC-4304, duplicada de UC-3904 y borrada a mano por SQL el 2026-09-30).

- **Quién se puede borrar**: `server/spec_backend.py::purge_refusal` — solo una UC en `backlog` o
  `archived`, sin ningún AC hecho, sin evidencia (adjunto en la UC o en un AC, o el sufijo
  `[META: …]` de `set_ac_metadata`) y sin reserva. Si no, `PurgeRefused` con su código
  (`PURGE_UC_STATE`, `PURGE_UC_HAS_DONE_AC`, `PURGE_UC_HAS_EVIDENCE`, `PURGE_UC_RESERVED`) y la
  tool archiva como sin `purge`, devolviendo `purge_refused = {code, message}`.
- **Native** (`NativeBackend.purge_use_case`): una transacción con la UC bloqueada (`FOR UPDATE`)
  borra `acceptance_criteria`, `uc_state_transitions`, `uc_reservations`, `branch_registry` y la
  fila de `use_cases`, y escribe en `audit_log` la operación `purge_uc` con el motivo, las filas
  borradas por tabla y la copia de la UC y de sus AC (`metadata.snapshot`). `audit_log` no se
  toca. Membresía contra el `board_id` que se escribe (US-34).
- **FreeForm** (`FreeformBackend.purge_use_case`): quita la UC y sus AC de `items.json` (o la UC
  de `archive.json` si estaba archivada; la tool la busca por su id lógico), sus comentarios y
  sus carpetas de adjuntos vacías, y añade la copia a `purged.jsonl`. En memoria (MCP remoto)
  devuelve el board sin la UC y la copia en la respuesta.
- **Trello y Plane** heredan el método por defecto: `PURGE_NOT_SUPPORTED` y la UC se archiva.
  El backend dual borra en el principal y replica en el espejo sin propagar sus fallos.
- Modelo de amenazas: T14 en `doc/security/threat-model.md`. Tests: `tests/test_uc_purge.py`
  (las native, contra Postgres).

## Cada criterio aceptado enseña su recibo (US-56 · UC-5601, v6.17.0)

`mark_ac` y `mark_ac_batch` guardan, además del estado, el **recibo** de cada AC: qué lo respalda,
dónde está, quién lo marcó y cuándo. El panel (árbol de especificaciones) y el portal (roadmap)
lo enseñan con la `EvidenceCard` del registro `@specbox/ui`.

- **Entrada** (`server/ac_evidence.py::normalize_evidence`): `evidence` es texto libre, que se
  guarda como `{type: "url", label: <texto completo>, link: null, detail: null}` y deja el
  comentario de la UC igual que siempre, o un objeto `{type: test|screenshot|diff|url|pr, label,
  link?, detail?}` (`link` solo http/https). Un recibo inválido devuelve `INVALID_EVIDENCE` y no
  marca nada; en `mark_ac_batch` se validan todos antes de tocar el board.
- **Native**: el mismo `UPDATE` que mueve `done` escribe `acceptance_criteria.meta.verdict =
  {passed, by, at}` y añade el recibo a `meta.evidence` con `by` (developer de la sesión) y `at`
  (`now()` del servidor). Quién y cuándo nunca los pone el llamante. Sin tabla nueva: no cambian
  la superficie de la BD, los permisos ni las RLS.
- **Salida**: `get_uc` devuelve por AC `evidence` (`{type, label, link, detail, by, at, passed}`) y
  `accepted` (`{by, at}`, solo si el AC está hecho y su último veredicto lo aceptó; si se hizo por
  otra vía, `null`: no se atribuye una aceptación que no consta).
- **Trello, Plane y FreeForm** no tienen almacén por AC: aceptan el parámetro y lo ignoran, y
  `get_uc` reconstruye recibos y veredictos de los comentarios de la UC con `by: null`
  (`evidence_from_comments`, `verdicts_from_comments`).
- **Migración 0028** (`server/db/migrations/0028_ac_evidence_backfill.sql`, gemela en
  `supabase/migrations/20261001000028_…`, sin DDL): convierte los comentarios «AC-XX:
  PASSED|FAILED — …» en recibos `source: "migrated"` con su fecha y `by: null`, y el último
  veredicto (incluidas las líneas de «Validacion AG-09b») en `verdict` solo si coincide con `done`.
  Idempotente y segura en cualquier orden con el despliegue. Mismas expresiones regulares que
  `server/ac_evidence.py`.
- `SpecBackend.mark_acceptance_criterion(..., evidence=None)`: los cinco backends y los dobles de
  pruebas aceptan el parámetro; el dual lo reenvía al espejo native.
- Tests: `tests/test_ac_evidence.py` (las native, contra Postgres).

## Verificado no es aceptado: la aceptación la da una persona (US-76 · UC-7601)

El veredicto de `mark_ac` lo firma el dueño del token de la sesión, así que en autopilot dice
«aceptado por» una persona aunque marque el agente. Desde US-76 ese veredicto es una
**verificación**, y la **aceptación** la da el owner o un admin del proyecto desde el panel, una
vez por UC.

- **Migración 0029** (`server/db/migrations/0029_uc_acceptances.sql`, gemela en
  `supabase/migrations/20261004100029_…`): tabla `uc_acceptances (project_id, uc_id,
  accepted_by_developer_id, accepted_at)`, una fila por UC aceptada y borrada en cascada con la
  UC. Sin privilegios para PUBLIC, `anon` ni `authenticated`, con RLS y denegación restrictiva
  (como 0024). `accepted_by_developer_id` no lleva clave foránea, como `audit_log`.
- **Se anula sola**: dos triggers borran la aceptación si la UC sale de `done` o si un criterio no
  interno queda sin hacer (se desmarca, se añade uno sin hacer o uno interno sin hacer pasa a
  visible). Sus funciones tienen `search_path` fijo y no se pueden ejecutar desde los roles públicos.
- **Solo escribe el API del panel**, con su rol de servicio y tras comprobar la sesión y el rol.
  Ninguna tool ni backend del engine escribe en la tabla, y una prueba lo comprueba.
- **Lectura**: `SpecBackend.get_uc_acceptance` (native; el resto devuelve `None`). `get_uc`
  devuelve `human_acceptance {by, by_id, at}` por UC y, por AC, `verified` (el veredicto de la
  sesión). `accepted` por AC queda como alias de `verified` para quien ya lo lee.
- Tests: `tests/test_uc_acceptances.py` (las de la tabla, contra Postgres).

## La épica agrupa las historias (US-78 · UC-7801, decisión D20)

Por encima de la historia hay una sola agrupación: la **épica**, con ficha propia, y cada historia
pertenece a una épica o a ninguna. Su estado y su avance no se guardan: se deducen de sus historias.

- **Native** (migración `0030_epics.sql`, gemela `supabase/migrations/20261005000030_epics.sql`):
  tabla `epics (project_id, id EP-NN, name, objective, link, position, target_date, version, …)`
  y columna `user_stories.epic_id` con clave ajena compuesta y `ON DELETE SET NULL (epic_id)`
  (Postgres 15+): borrar una épica deja sus historias sin épica. Cerrada a los roles públicos con
  RLS y denegación restrictiva (0024). Cada escritura comprueba la membresía del proyecto escrito
  (US-34) y deja su fila en `audit_log` (`create_epic`, `update_epic`, `delete_epic`,
  `set_us_epic`). Dos creaciones a la vez no se pisan el número: bloqueo consultivo por proyecto.
- **FreeForm**: la épica es un elemento más de `items.json` (`labels: ["EP"]`, `id: EP-NN`, campos
  en `meta`), así viaja con el contenido del board; la historia lleva `meta.epic_id`. Las tools
  solo cuentan elementos US/UC/AC, así que un `EP` no entra en los totales.
- **`SpecBackend`**: `list_epics`, `create_epic` (sin `epic_id` toma el siguiente EP-NN),
  `update_epic` (`target_date=""` la borra), `delete_epic` y `set_us_epic` no son abstractos.
  Trello y Plane listan cero épicas y rechazan escribir con `EpicError(EPICS_NOT_SUPPORTED)`; el
  backend dual escribe en el principal y replica en el espejo con el mismo EP-NN. Errores con
  código estable: `EPIC_EXISTS`, `EPIC_NOT_FOUND`, `EPIC_INVALID`.
- **`server/epics.py`** (puro): `summarize_epic` aplica la regla de `derive_us_state` (UC-4305) a
  los estados de las historias (sin nada empezado, `backlog`), cuenta criterios hechos sobre total
  de sus UC no archivadas (sin criterios, `pct = None`, nunca un 0 % inventado) y junta los
  satélites; `summarize_board` añade el grupo `sin_epica` para que los grupos sumen el board.
- **Tools (UC-7802, `server/tools/epics.py`)**: `add_epic`, `update_epic`, `delete_epic`,
  `set_us_epic` (por `us_id`; `epic_id=None` la saca), `list_epics` (épicas en orden con estado,
  avance y satélites, más `sin_epica`) y `get_epic` (lo mismo de una épica y cada una de sus
  historias con sus recuentos). Native y FreeForm con `items_content`; los rechazos vuelven como
  sobre `{code, error}` (`EPIC_*`, `US_NOT_FOUND`, `FORBIDDEN`, `UNAUTHENTICATED`), nunca con datos.
- **El identificador, una sola vez** (UC-7802 AC-03): `with_item_id(id, nombre)` de
  `server/spec_backend.py` quita las copias del id al principio del nombre y lo pone una vez;
  lo usan `import_spec`, `add_uc`, `update_uc`, `update_uc_batch` y `update_us`. Antes
  `import_spec` anteponía el id aunque el nombre ya lo trajera («US-76: US-76: …»).
- **Lecturas con épica y satélite (UC-7803)**: `list_us`/`get_us` devuelven `epic_id` y
  `satellites` (los de sus UC, sin repetir); `list_uc`/`get_uc` y cada UC de `get_us`, `satellite`
  y la épica de su historia; `get_board_status` añade `epic_id` a `us_summary` y `by_epic`
  (`summarize_board`: grupos que suman el board, con `sin_epica` al final).
- **Satélites declarados en el board (UC-7803)**: `declare_satellites(board_id, satellites)`
  guarda la lista en `projects.meta.satellites` (Native, con membresía y fila
  `declare_satellites` en `audit_log`). `mh.check_satellite` valida `set_uc_satellite`,
  `update_uc`, `update_uc_batch` y `add_uc` contra esa lista; sin ella, y solo con el MCP local,
  contra el `settings.local.json` del orquestador; sin nada declarado acepta cualquier clave. Un
  rechazo lista los satélites válidos. Antes solo se leía el disco del servidor, así que en remoto
  se aceptaba cualquier texto. FreeForm en remoto no guarda declaración.
- **Dependencias entre satélites (UC-7803)**: `get_cross_repo_dependencies` reconoce
  identificadores de cualquier longitud (`\bUC-\d+[a-zA-Z]?\b`); con `UC-\d{3}` leía UC-5101
  como «UC-510» y daba dependencias falsas.
- **La siembra declara épicas (UC-7805)**: `import_spec` acepta `epics: [{epic_id?, name,
  objective, link, target_date}]`, `epic` en cada historia (EP-NN o el nombre) y `satellite` en
  cada caso de uso (validado con `check_satellite`). Crea las épicas que no existen, reutiliza
  las que sí (por id o nombre), asigna cada historia y lo cuenta en `epics.created/reused/
  assigned`; en Trello/Plane siembra el resto y lo explica en `epics.skipped`. Quita del título
  de la historia las marcas `[satélite]` de los satélites conocidos y, al re-sembrar una historia
  que ya existe, **ya no le cambia el estado** (antes volvía a `user_stories`). La skill `/prd`
  (Paso 2.7) pregunta a qué épica va la feature salvo que el PRD lo declare
  (`decision_key` `feature_epic_assignment`, siempre `ask`).
- **El autopilot por épica o satélite (UC-7804)**: `find_next_uc(board_id, epic=?, satellite=?)`
  (combinables con `uc_scope`; sin ellos, el mismo resultado de siempre). Con `epic`, las UC van
  en el orden de sus historias (orden natural: US-9 antes que US-10), la historia con trabajo en
  curso primero, y sin pendientes devuelve `None`; una épica que no existe, `EPIC_NOT_FOUND`.
  `/implement EP-NN` (§0.1a-bis y §8.5.5 de la skill) encadena las UC de la épica y para al
  recibir `None`.
- **Los milestones se retiraron en la 6.23.0 (UC-7806 → UC-7807)**: avisaron en la 6.21 y la
  6.22 y ya no existen. `set_uc_milestone`, `set_uc_milestone_batch`, `get_milestone_status`,
  `rebalance_milestones` y `milestone_acceptance_check` no están en el servidor; `update_uc`,
  `update_us`, `add_uc` y `get_satellite_queue` no aceptan `milestone` (una llamada con él es un
  error de validación), `update_us` ya no propaga milestones y `update_uc_batch` rechaza la entrada
  que lo trae (`MILESTONES_REMOVED`). `get_cross_repo_dependencies` deja de devolver
  `blocks_milestone`. Las épicas agrupan el trabajo. Las plantillas FreeForm llevan `epic` (US) y
  `satellite` (UC).
- `/switch-backend` todavía no migra las épicas entre backends.
- Tests: `tests/test_epics.py`, `tests/test_epics_tools.py` y
  `tests/test_board_reads_epic_satellite.py`, `tests/test_import_spec_epics.py` y
  `tests/test_find_next_uc_epic.py` y `tests/test_milestones_removed.py` (las native, contra
  Postgres) y `epics` en las tablas del board de `tests/test_db_surface_tables.py`.

## La extensión en Windows conserva las skills y el diagnóstico dice qué falta (US-96)

Un usuario en Windows (2026-10-22) instaló e inicializó un proyecto y la copia gestionada del
engine (`~/.specbox/specbox-engine`) se quedó sin los ficheros de sus 26 skills: la segunda
instalación borró en recursivo, a través del junction de `~/.claude/skills/<skill>`, lo que había
detrás. El diagnóstico decía «Engine: Not installed» y «Skills 28/54».

- **Accesos sin borrado recursivo** (UC-9601, `util.ts::symlinkOrCopy`): un acceso que ya apunta
  a su carpeta se deja; uno que apunta a otra se quita solo (`unlink` o `rmdir`, sin recursión);
  el borrado recursivo queda para carpetas reales. El sistema de ficheros es inyectable
  (`LinkFs`).
- **La copia gestionada se repara sola** (UC-9602, `install.ts::restoreManagedEngine`): al
  activarse y antes de enlazar las skills, `git ls-files --deleted` + `git checkout-index -u`
  reponen lo borrado, solo en `~/.specbox/specbox-engine`. `checkout-index` no pisa ficheros
  modificados, y `-u` evita que con `core.autocrlf` (lo normal en Windows) lo repuesto quede como
  modificado y el `git pull --ff-only` del actualizador se niegue.
- **El aviso final de la instalación comprueba las skills** (UC-9603): cuenta las cuyo `SKILL.md`
  se abre (`health.ts::specboxSkillsState`) y, si falta alguna de las 26, las nombra y ofrece el
  Health Check.
- **Diagnóstico** (UC-9604): la fila Engine depende de que el engine se encuentre; el contador
  Skills son solo las 26 de SpecBox (`specboxSkillsCount`); informe y panel nombran las que faltan
  y la acción («SpecBox: Install Engine»), y el Health Check pasa su resultado al panel lateral.
  `engineInstalled` sigue significando engine + skills (habilita comandos).
- **Aviso tras actualizar** (UC-9605, `migration.ts`): usa la misma comprobación de MCP que la
  fila «MCP SpecBox» (`HealthChecker.checkMcpConfigured`, que lee `~/.claude.json`; caso nuevo
  `hosted_mcp_ok`), dice que comprueba la configuración global y nombra «SpecBox: Onboard
  Project» / «SpecBox: Inicializar Proyecto» con un botón que lo ejecuta.
- Tests: `vscode-extension/tests/skills-{junction,restore,install-summary,diagnosis}.test.mjs`
  (también en `windows-latest` con junctions reales, Node 20/22/24: `.github/workflows/extension-windows.yml`)
  y `update-notice.test.mjs`. En esos runners `rmSync` quita el junction limpio, así que no
  reproducen el borrado original: lo cubre el sistema de ficheros simulado.

## Un justificante dice qué demuestra y caduca cuando cambia lo aceptado (US-117, v6.32.0)

Pregunta de un desarrollador externo (2026-11-09): qué invalida el justificante de un criterio y qué
evidencia se vuelve a ejecutar en vez de arrastrarse. Decisión de Jesús (2026-11-10): se invalida por
eventos (desmarcar, `/feedback`, la UC sale de hecho y reescribir el criterio), no por versión ni por
ficheros tocados.

- **Reescribir un criterio hecho lo deja pendiente** (UC-11701): migración `0035` — `BEFORE UPDATE OF
  text` pone `done=false` y el veredicto en `{passed:false, reason:"text_changed", previous_text, by}`
  (firma con `app.developer_id`, que `update_acceptance_criterion` pone en su transacción), y
  `trg_uc_acceptance_void_on_criterion` corre también con `UPDATE OF text` (Postgres elige por las
  columnas del `SET`). Vale para cualquier escritor. `update_ac`/`update_ac_batch` hacen lo mismo en
  Trello, Plane y FreeForm (comentario `FAILED` con el motivo) y responden `reset_to_pending` + `warning`.
- **El commit en el justificante** (UC-11702): `commit` (7–40 hex) y `repo` (`owner/nombre`) en el recibo
  de `mark_ac`/`mark_ac_batch` (`server/ac_evidence.py`); `get_uc` los enseña y un recibo anterior sale con
  `commit: null`. En los backends de comentarios va como ` · commit owner/repo@sha` y
  `evidence_from_comments` recupera tipo, enlace, detalle y commit. `/implement` 7.5.11 apunta el `HEAD`
  comprobado en `tested_commit.json` y los recibos enlazan a `blob/<sha>`.
- **Sin prueba que se repita** (UC-11703): `get_uc` da `repeatable_test` en cada criterio hecho y la marca
  `sin_prueba_que_se_repita` en `flags` si ningún recibo `test` pasa (`ac_evidence.repeatable_test`, al
  leer). `/implement` 8.5.1b deja un recibo `test` por prueba de aceptación, antes de fusionar.
- Tests: `tests/test_ac_text_change_resets.py`, `test_ac_receipt_commit.py`, `test_get_uc_repeatable.py`.

## Saber cuánta gente usa SpecBox (US-118, v6.33.0)

Pregunta de Jesús (2026-11-11): cuánta gente usa SpecBox. No se podía saber: la activación de la extensión
mandaba `p_anon_id: null` cuando la instalación no venía del enlace de la web, `ingest_site_event` lo rechazaba
y no se registró ninguna desde junio; y no había señal de uso.

- **Identificador por instalación** (UC-11801, `vscode-extension/src/activation.ts`): `resolveInstallIdentity`
  elige el de la visita (`origin: site`) o un UUID v4 (`origin: marketplace`); `emitActivation` lo guarda en
  `globalState` (`specbox.funnel.installId`, `specbox.funnel.origin`) antes del POST, espera 5 s la primera vez
  por si llega el enlace y tiene un guardia en memoria; el manejador del enlace también la dispara.
- **Latido diario** (UC-11802, `vscode-extension/src/heartbeat.ts`): `emitHeartbeat` manda como mucho un
  `heartbeat` por día UTC (`specbox.funnel.heartbeatDay`) con versión, plataforma, versión de VS Code y
  `readWorkspaceBackend` de la primera carpeta; `startHeartbeat` lo lanza tras la activación y cada 6 h.
- **Lo primero del arranque** (v6.33.1): `runStartupTasks` lanza activación y latido antes de cualquier `await`
  y sin esperarlos. En la 6.33.0 iban al final, detrás de avisos que esperan un clic («Run the setup
  wizard?» sale en toda instalación limpia), y una instalación nueva del Marketplace no se contaba
  (`vscode-extension/tests/startup-order.test.mjs`).
- La base (`specbox_cloud`, UC-11803) guarda una activación por instalación y un latido por instalación y día
  y expone `adoption_active`, `adoption_mcp_people` y `adoption_summary` solo para `service_role`.
- Tests: `vscode-extension/tests/activation.test.mjs` y `tests/heartbeat.test.mjs`.

## Cada medida de EP-20 tiene un modo por proyecto (US-122, UC-12212)

EP-20 añade medidas que pueden detener el trabajo (calidad de la spec al empezar, evidencia al cerrar,
revisión independiente…). Un proyecto que ya existía no amanece bloqueado por una regla que no conocía.

- **Catálogo** (`server/coordination/enforcement.py`): clave, modo de proyecto nuevo (hoy todas «warn»; pasa a
  «block» solo con la prueba de UC-12213 y en una versión con codename) y `since` (versión en la que la medida
  empieza a comprobar algo; `None` = declarada). Copia en `.claude/hooks/lib/enforcement-policy.mjs`; una prueba
  compara las dos. `commit_on_main` (UC-12215, `since` 6.37.0) es la primera activa: la aplican commit-spec-guard
  y spec-guard; `leerPolitica()` devuelve en `explicitas` las medidas cuyo modo puso una persona.
- **Modos:** `off` (la respuesta queda como antes), `warn` (aviso en `enforcement_warnings`, la operación
  sigue), `block` (error `ENFORCEMENT_BLOCKED` cuyo texto lleva medida, motivo y cómo seguir). `check()` y
  `attach_warnings()` son lo que usará cada medida.
- **Dónde vive:** native en `projects.meta.enforcement` (el alta de `provision_native_project` la escribe con
  `origin: "new"`; una migración a native, con `"existing"`; un proyecto sin ella cuenta como «existing», todo
  en «warn»). FreeForm en `doc/tracking/policy.json` (lo escriben `setup_board` en disco, `onboard_project` y,
  con el MCP remoto, el hook freeform-fragment con lo que devuelve `setup_board` de un tablero vacío). Trello y
  Plane: «warn» como máximo, y la respuesta lo dice.
- **Tools:** `get_enforcement_policy`, `set_enforcement_mode` (native: solo `project_admin`, fila
  `enforcement_mode` en `audit_log`) y `skip_enforcement` (motivo de 10 a 500 caracteres sin credenciales;
  solo con la medida en «block»; queda quién, cuándo y por qué en la política y en `audit_log` como
  `enforcement_skip`; `take_skip` lo gasta una vez). Con el MCP remoto en FreeForm reciben y devuelven
  `policy_content`, que el hook freeform-fragment pone y guarda. La plantilla de permisos pone las dos que
  cambian algo en `ask`.
- **Hooks:** `leerPolitica()` lee `policy.json` en FreeForm y, en native, `get_enforcement_policy` con la
  identidad del dispositivo y 10 minutos de caché en `.quality/enforcement_policy.json`; sin red, la última
  copia; sin copia, «warn». `SPECBOX_ENFORCEMENT_POLICY=off` no pregunta.
- **Changelog:** la versión que activa una medida lleva `### Para los proyectos que ya existían` con la clave
  y cómo pasarla a «block» (`/release` Paso 5.5.4; prueba `measures_missing_from_changelog`).
- **Antes de endurecer (UC-12213):** `get_enforcement_impact` dice, sin cambiar nada, cuántas UC abiertas
  detendría cada medida y por qué (`IMPACT_EVALUATORS`: `spec_quality` con `validate_ac_text`,
  `pending_decisions` con `[POR DECIDIR`, `closing_evidence` en las UC en revisión; las demás dicen por qué no
  se miden desde el tablero) y los bloqueos de 14 días (`event_stats`: corregido = pasa en 24 h; saltado = salto
  con motivo; porcentaje de saltos). `set_enforcement_mode` a «block» devuelve primero `CONFIRMATION_REQUIRED`
  con el informe y un código `confirm` que cambia si cambia el impacto; con él, guarda en `grandfathered` la
  huella (`uc_fingerprint`: nombre, descripción y criterios; no el estado ni la evidencia) de las UC abiertas,
  que quedan «anteriores a la regla» (`predates_rule`, outcome `predates_rule` de `check`) hasta que cambian.
  `record_enforcement_event` (blocked/passed) va a `audit_log` (`enforcement_block`, `enforcement_pass`) o a
  `doc/tracking/enforcement_events.jsonl` en FreeForm. `enforcement_readiness` (operador) lee los tableros
  `EmbedBuild/*`: candidata con 14 días bloqueando, ≥20 bloqueos y ≤10 % de saltos; una medida con
  `new_default="block"` exige su prueba en `doc/enforcement/readiness/<clave>.json`.
- Tests: `tests/test_enforcement.py`, `tests/test_enforcement_native.py`,
  `tests/hooks/enforcement-policy.test.mjs` y los casos de la política en `tests/hooks/freeform-fragment.test.mjs`.

## Smoke Test Followups (v6.0.2)

Patch release que cierra los 3 issues abiertos descubiertos en el smoke test de v6.0.1 (#60, #61, #62) y elimina el último hardcodeo de versión runtime que sobrevivía desde antes de v6.0.

### Cambios

| Issue | Módulo | Resumen |
|-------|--------|---------|
| #60 | `server/tools/audit.py` | `run_quality_audit` deprecation shim ahora `raise RuntimeError` → MCP envelope con `isError=true`. Clientes que solo inspeccionan el envelope detectan la deprecación. |
| #61 | `server/tools/audit.py` | `submit_quality_audit` autogenera `audit_id` server-side (formato `audit_YYYYMMDDTHHMMSSZ`) si el cliente no lo pasa. Clientes que necesiten idempotencia pueden seguir pasando su propio `audit_id`. |
| #62 | `server/tools/discovery.py` | `validate_discovery_completeness` parser acepta las 4 resoluciones canónicas (`feature_creep_rejected`, `app_market_updated`, `documented_exception`, `no_drift`). Alias legacy `no drift detected` normalizado a `no_drift`. Nuevo campo `drift.kind` habilita futuros gates estrictos sin requerir otro release. |

### Bug latente eliminado de paso

`submit_quality_audit.fn(...)` se llamaba desde el closure local de `register_audit_tools()`, lo cual siempre lanzaba `AttributeError`. No estallaba porque el único test que lo cubría estaba `pytest.skip`-eado por una dependencia de `QualityReport.empty()` que nunca existió. Refactor a llamada directa + fixture reescrito → 3 tests previos unskippeados y verdes.

### Cleanup adicional (sin issue)

`server/server.py` leía `"v5.29.0"` hardcoded en `FastMCP(instructions=...)` desde v5.29 — drifteaba en cada release y los clientes MCP veían una versión incorrecta. Ahora se lee de `ENGINE_VERSION.yaml` al cargar el módulo vía nuevo helper `_load_engine_version()`.

### Dependencias

`fastmcp >=3.0.0 → >=3.3.1,<4.0.0` (latest stable 2026-05-15, security hardening). Pin con upper bound para evitar saltos major silenciosos.

### Tests

`1243 passed / 71 skipped / 0 failed` (vs `1232/73/0` post-bump fastmcp). +11 nuevos / -2 skipped.

### Compatibilidad

100% backwards-compatible. Clientes calling `submit_quality_audit` sin `audit_id` ahora succeed (antes erraban). Clientes solo inspeccionando MCP `isError` en `run_quality_audit` deprecation ahora ven el valor correcto (antes veían `false`). No hay schema changes.

### Referencias

- PRs: [#63](https://github.com/EmbedBuild/specbox-engine/pull/63) (fastmcp bump), [#64](https://github.com/EmbedBuild/specbox-engine/pull/64) (3 issues + cleanup)

## Discovery Module (v6.0.0)

v6.0 introduce un módulo de **Product Discovery** permanente integrado en el pipeline canónico + la **fundación arquitectural multi-doc** que sostiene la extensión a N documentos canónicos.

### Pipeline modificado

```
/discovery → /prd → /plan → /implement → (auto-merge si gate verde)
```

`/discovery <feature_name>` produce `doc/discovery/<feature>/icp_jtbd.md` (ICPs + JTBDs racionales y emocionales). Estos JTBDs viajan con la feature hasta los AC del PRD, las UC del plan y los tests E2E.

### Tercer doc canónico

`doc/app/app_market.md` se añade al set existente (`app_prd.md`, `app_spec.md`). Contiene ICPs primarios + no-ICPs + JTBDs globales + NSM + posicionamiento. Creado en modo bootstrap (primer `/discovery` del proyecto) o vía `upgrade_project` como plantilla `template-pristine`.

### Multi-doc Foundation (US-D04)

Sistema `app_docs` refactorizado a registro extensible (`server/app_docs/registry.py`). Añadir un doc canónico nuevo en v6.x+ es trivial: 1 plantilla + 1 entry. Sin tocar `sync.py`, hooks ni skills.

Ver `doc/decisions/multi_doc_registry.md` para rationale completo.

### Tools MCP nuevas (3)

| Tool | Uso |
|------|-----|
| `start_discovery` | Inicia/resume sesión Discovery (idempotente, auto-detecta bootstrap vs standard) |
| `validate_discovery_completeness` | Verifica que `icp_jtbd.md` está READY_FOR_PRD |
| `detect_v60_migration_case` | Clasifica proyecto en 8 casos de migración v5.x → v6.0 |

### Configuración

```json
{
  "specbox": {
    "discovery": {
      "gate_mode": "off | warn | block",
      "engine_version_at_onboard": "6.0.0"
    }
  }
}
```

Defaults:
- Proyecto upgrade desde v5.x: `gate_mode=off` (sin cambio perceptible).
- Proyecto fresh post-v6.0: `gate_mode=warn` (pedagógico).
- Power users: `gate_mode=block` opt-in.

### Backwards compatibility

Proyectos v5.x reciben `app_market.md` plantilla pristine vía `upgrade_project` SIN modificar archivos existentes (`app_prd.md`, `app_spec.md` byte-by-byte intactos). El hook `app-docs-sync-guard` respeta `template-pristine` y `engine_version_at_onboard` — no warnea sobre docs no introducidos aún.
