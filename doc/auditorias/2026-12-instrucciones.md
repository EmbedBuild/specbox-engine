# Auditoría de las instrucciones de SpecBox (UC-15805)

> US-158 «SpecBox cabe en su contexto» · EP-23. Hecha el 2026-12-12 con la guía `prompt-audit` de la skill
> `claude-api` de Claude Code, sobre `origin/main` en el commit `e8964d7`. Cada hallazgo lleva la recomendación de quien
> audita y una columna «Decisión». Jesús decidió todos el 2026-12-12, y el diff del final era la propuesta que se aplicó
> con esas decisiones.

## Supuestos

- **Raíz del proyecto:** la raíz de este repositorio.
- **Alcance:** las instrucciones que lee el modelo, 105 ficheros en total, empezando por /implement:
  - las 27 skills (sus 27 `SKILL.md` y los 52 ficheros de `reference/`);
  - `CLAUDE.md` y las 5 reglas de `.claude/rules/`;
  - `rules/GLOBAL_RULES.md`, que sirve la tool `get_global_rules` y cita la plantilla de CLAUDE.md de los proyectos;
  - `agents/` y `.claude/agents/`;
  - las guías de `doc/guides/engine/`;
  - `templates/CLAUDE.md.template`.

  Los hooks, la plantilla de `settings.json`, los topes y los avisos que se inyectan se auditan en UC-15806
  ([2026-12-hooks.md](2026-12-hooks.md)).
- **Modelo objetivo:** Claude Opus 5.5, el modelo de las sesiones de SpecBox. `compliance` fija `model: sonnet`, que es
  un alias del Sonnet vigente, así que se audita contra Sonnet 5.5.
- **Proveedores:** no hay ningún marcador de otro proveedor en el alcance.
- **Historia de git:** git 2.54. Las comprobaciones de la guía sobre `.git` pasan: es un directorio propio, sin enlaces
  simbólicos, sin `commondir`, `alternates` ni `.mailmap`, y sin claves peligrosas en la configuración. Solo se usaron
  los tres comandos de la guía.
  - Límite: las referencias de /implement, /plan y /prd nacieron al partir cada skill en un solo commit (UC-15802, #483,
    y UC-15803, #484). La historia se lee sin seguir renombrados, así que no ordena las contradicciones dentro de una
    misma skill.
  - Donde la historia no ordena, manda lo que dice el código (un hook o una tool). Si el código tampoco lo dice, el
    hallazgo queda para decidir.
- **Desviación de la guía:** al hacer el inventario corrieron dos lecturas que la guía no permite:
  - el analizador de `scripts/listado-skills.mjs`, con node;
  - una lectura del frontmatter de las skills, con PyYAML.

  De ellas solo se usa la longitud de las descripciones (I-15). Todo lo demás sale de búsquedas y de lectura.
- **Búsquedas:** grep sobre la lista de ficheros del alcance. El grep del shell salta lo que lista `.gitignore`.
- **Hasta dónde se leyó:**
  - enteros: /implement (núcleo y referencias), `rules/GLOBAL_RULES.md`, `agents/orchestrator.md`, `CLAUDE.md`, las
    reglas de `.claude/rules/` y las descripciones de las 27 skills;
  - del resto: las búsquedas de cada grupo de la guía y la lectura de cada coincidencia con su contexto. Un hallazgo que
    no deje rastro en esas búsquedas puede no estar aquí.
- **Cifras de uso:** las de proyectos concretos no van en este repositorio público. Están en el PRD y en la línea base
  de US-158, en el repositorio del orquestador (`doc/prd/specbox-cabe-en-su-contexto/prd.md` y
  `doc/research/eficacia-y-eficiencia/linea-base-US-158.md`).
- .env files, credential files, private keys, and a coding agent's settings and MCP files are outside this audit, so a
  prompt or model ID kept in one may not have been checked.

## Resumen

**/implement da al agente de fase tres encargos distintos** (I-01): la plantilla de «Execution Strategy», la del
Paso 5.0 y la del 5.1.
- Solo el del 5.0 pide el delta en `phase_outputs.jsonl` y el `plan_phase`, que es lo que el cierre compara con las
  líneas **Ficheros:** del plan.
- Los otros dos vuelven a pegar el stack y la arquitectura, justo lo que el 5.0 prohíbe.
- Con un encargo sin delta, el cierre cae al flujo antiguo con `git diff`: más vueltas en la parte más repetida de cada UC.

**Hay cuatro contradicciones sobre puertas** (I-02, I-07, I-08, I-09):
- el presupuesto del encargo: 20.000 tokens en el texto y 16.000 en el hook;
- qué pasa sin PRD: parada fatal, aviso o motivo `no_prd_reason`;
- quién pasa la UC a hecha: «el agente NUNCA» frente a `complete_uc` como transición del tablero;
- si la sesión principal escribe código: nunca, o el contrato y las pruebas de aceptación.

Con las dos versiones cargadas, el modelo tiende a seguir la más prudente, aunque no sea la vigente. Todas tocan una
puerta, así que las cuatro quedan para que decida Jesús.

**Las reglas globales y el orquestador de agentes siguen contando a AG-08 y AG-09b como pasos de /implement** (I-03),
con veredictos GO/NO-GO y ACCEPTED/REJECTED antes de la PR. La 6.53.0 (UC-14903) los retiró, y el propio
`GLOBAL_RULES.md` ya lo dice en otras dos secciones.

**Hallazgos por grupo:**

| Grupo | Hallazgos |
|---|---|
| 1a · lenguaje de presión | 2 (I-16, I-17) |
| 1b · andamios de razonamiento | ninguno |
| 1c · exceso de especificación | 1 (I-12) |
| 1d · fósiles | 3 (I-05, I-10, I-11) |
| 2 · configuración frágil | 10 (I-01 a I-04, I-06 a I-09, I-13, I-14) |
| 3 · descripciones de herramientas y skills | 1 (I-15) |
| 4 · configuración de las peticiones | no aplica: no hay llamadas a la API en el alcance |

This audit did not run your code or prompts, so it has not measured what any change does on your project. Test each
change before you rely on it.

## Tabla de hallazgos

Las acciones siguen la guía:
- **rewrite**: reescribir el pasaje;
- **remove**: quitarlo;
- **flag**: señalarlo para que decida una persona. Se usa cuando cambiaría una prohibición, un límite o una puerta.

| ID | Hallazgo | Grupo | Confianza | Acción | Recomendación | Decisión |
|---|---|---|---|---|---|---|
| I-01 | Tres encargos distintos para el agente de fase | 2 | Alta | rewrite | Uno solo, el del 5.0, con los ficheros y funciones de `encargo-fase.mjs` | sí |
| I-02 | Presupuesto del encargo: 20.000 en el texto, 16.000 en el hook | 2 + 1d | Alta | flag | Quitar la tabla de 20.000 y remitir al hook | sí |
| I-03 | AG-08 y AG-09b siguen como pasos de /implement | 2 | Alta | flag | Reescribir: son de `/audit` y `/acceptance-check`, a demanda | sí |
| I-04 | La topología lista un fichero que ya no existe | 2 | Alta | remove | Quitar la fila | sí |
| I-05 | Modelos retirados fijados en el texto | 1d | Alta | rewrite | Sin nombre de modelo; la firma, la del harness | sí |
| I-06 | Punteros «ver abajo» que el reparto rompió | 2 | Alta | rewrite | Nombrar el fichero de referencia | sí |
| I-07 | «Sin PRD»: tres reglas distintas | 2 | Alta | flag | Los criterios salen del tablero; sin PRD no se para si hay `no_prd_reason` | sí |
| I-08 | «El agente NUNCA mueve a Done» frente a `complete_uc` | 2 | Alta | flag | Reescribir al flujo real: `complete_uc` tras fusionar | sí |
| I-09 | «El orquestador nunca escribe código» frente al Paso 7.5 | 2 | Alta | flag | Acotar la regla a las fases del plan | sí |
| I-10 | Presión y motivo fósil del aislamiento («context saturation») | 1d + 1a | Media | rewrite | Quitar la presión y el motivo de 2025; la regla se queda | sí |
| I-11 | Mandato permanente de delegar cada fase | 1d | Media | flag | No tocarlo hasta medir UC-15705 | no, hasta medir UC-15705 |
| I-12 | Repeticiones y mayúsculas sobre puertas que ya imponen los hooks | 1c + 1a | Media | rewrite | Una vez, con su motivo; ninguna puerta se quita | sí |
| I-13 | Reglas globales que dicen `fork` donde las skills son `direct` | 2 | Media | rewrite | Reescribir la tabla de presupuestos y el principio 4 | sí |
| I-14 | Historia dentro de las instrucciones (399 líneas) y 38 preámbulos «movido sin cambios» | 2 | Media | flag | Conservar los ids de UC; quitar las etiquetas de versión; ajustar los preámbulos que se editen | sí, opción a |
| I-15 | Descripciones de las skills: `CRITICAL` y el presupuesto del listado | 3 | Media | rewrite + flag | Quitar `CRITICAL`; acortar las cinco más largas | sí: sin CRITICAL y las cinco a unos 300 caracteres |
| I-16 | «IMPORTANTE: Este archivo es OBLIGATORIO» | 1a | Baja | rewrite | Decirlo sin mayúsculas; el motivo ya está | sí |
| I-17 | Mayúsculas de presión en otros 37 ficheros de skills y agentes | 1a | Media | rewrite | La restricción en una frase con su motivo; ninguna comprobación cambia | sí |

## Hallazgos

### I-01 · Tres encargos distintos para el agente de fase

- **Ubicación:** `.claude/skills/implement/reference/fases.md`, en tres sitios:
  - «Phase Task Template», líneas 135 a 163;
  - Paso 5.0, líneas 190 a 260;
  - Paso 5.1, líneas 276 a 306.
- **Evidencia:**
  - El de la línea 138 se presenta como «exactamente este encargo» y pega `Stack: {stack_name}` y
    `Architecture: {paste overview paragraph, max 500 words}`.
  - El 5.0, en la línea 218, dice «NO repetir branch/feature/stack en prosa — el Task los lee del execution_context», y
    en la 227 «DO NOT trust values embedded in this prompt — read the file».
  - Solo el 5.0 pide «REQUIRED FINAL ACTION … Append a structured delta to … phase_outputs.jsonl» y el `plan_phase`.
  - Solo los otros dos llevan «Files to modify» con la salida de `encargo-fase.mjs`.
  - El 5.1 pide además `RETURN FORMAT (OBLIGATORIO)` con otro esquema (`gate_result`).
- **Patrón:** grupo 2, instrucciones que se contradicen sobre el mismo punto.
- **Por qué ya no sirve:**
  - Las tres versiones se cargan juntas al llegar al Paso 5, y nada dice cuál vale.
  - Un encargo sin delta deja vacío `phase_outputs.jsonl`, y el cierre cae al flujo anterior a la 5.32.0 (Paso 5.1.1b).
  - La historia no ordena las tres versiones: el fichero nació entero en #483.
  - El contrato del 5.0 es el que respaldan la tool `build_execution_context` y el esquema
    `doc/specs/phase-outputs-spec.md`.
- **Confianza:** alta.
- **Acción:** rewrite (propuesta). Dejar un solo encargo, el del 5.0, añadiéndole los ficheros y funciones de
  `encargo-fase.mjs`; las otras dos secciones remiten a él.
  - Fijan las tres plantillas `tests/hooks/subagent-launch-guard.test.mjs:154` («Phase Task Template, 5.0 y 5.1») y
    `tests/hooks/agente-fase.test.mjs:129-132`, que hay que ajustar a una.
  - `subagent-launch-guard` comprueba el tipo y que el encargo no pida el CI local, y eso no cambia.
- **Recomendación:** aceptar. Es el cambio con más efecto esperado sobre las vueltas de cada fase.

### I-02 · Presupuesto del encargo: 20.000 en el texto, 16.000 en el hook

- **Ubicación:**
  - `.claude/skills/implement/reference/fases.md:68` y la tabla de las líneas 99 a 110;
  - `rules/GLOBAL_RULES.md:556`;
  - `doc/guides/engine/inventario.md:500`.
- **Evidencia:**
  - `fases.md:68` dice «PREPARAR contexto (max ~20,000 tokens — v5.24.0 expandido para Opus 4.7)».
  - La tabla suma «**~20,000 tokens** | **~2% de ventana de Opus 4.7 (1M context)**» e incluye «Relevant source files
    | ~11,000 tokens | Archivos que la fase modifica».
  - El hook `context-budget-guard.mjs` tiene `DEFAULT_BUDGET = 16000`.
  - El Paso 5.0 dice «16k tokens por defecto».
  - Las «Context Loading Rules» de la línea 114 ya piden ruta, función y línea, no el contenido de los ficheros.
- **Patrón:**
  - grupo 2, una contradicción que el código decide;
  - grupo 1d, un límite justificado por un modelo retirado.
- **Por qué ya no sirve:**
  - El texto invita a pegar 11.000 tokens de ficheros en el encargo, y el hook avisa (o, en «block», no lanza) por
    encima de 16.000.
  - La línea de `GLOBAL_RULES.md` es del 2026-04-16; el hook y el Paso 5.0 son de la 5.32.0 y de UC-12208/12210.
- **Confianza:** alta.
- **Acción:** flag, porque es un límite. Se propone:
  - quitar la tabla;
  - decir que el encargo lleva rutas y el subagente lee lo que necesita;
  - remitir el tope a `context-budget-guard` (`task_isolation.task_budget_tokens`).

  Ninguna prueba fija el 20.000; las del hook usan 16.000. También va a UC-15806.
- **Recomendación:** aceptar.

### I-03 · AG-08 y AG-09b siguen como pasos de /implement

- **Ubicación:**
  - `rules/GLOBAL_RULES.md`: líneas 618 y 636 a 642 (AG-08) y 686 (puerta sin PRD);
  - `agents/orchestrator.md`: líneas 1 a 3, 69 a 95 y las reglas 3 a 6 de «Obligatorias» (líneas 106 a 109).
- **Evidencia:**
  - `GLOBAL_RULES.md:642`, del 2026-02-24, dice «AG-08 emite veredicto GO/NO-GO antes de crear PR».
  - `agents/orchestrator.md` dice «9. **AG-08** -- Quality Audit independiente → **GO/NO-GO**» y «10. **AG-09b** --
    Acceptance Validation → **ACCEPTED/REJECTED**», y en sus reglas «SIEMPRE ejecutar AG-09b despues de AG-08
    (validacion funcional como ultimo gate antes de PR)».
  - Frente a eso, `GLOBAL_RULES.md:222` y `:674`, del 2026-12-05: «Desde la 6.53.0 (UC-14903) … no hay Acceptance
    Validator (AG-09b) en /implement».
  - El núcleo de /implement (2.1) dice también «Sin revisiones en cadena (UC-14903, 6.53.0)».
  - Además, la tabla de `agents/orchestrator.md` da `sonnet` a AG-09b y `agents/acceptance-validator.md:388` da `opus`.
- **Patrón:** grupo 2, una contradicción entre un pasaje antiguo y uno nuevo. Los dos sitios dicen ser de la v5.19.0.
- **Por qué ya no sirve:** un modelo que carga las reglas globales, o un proyecto que copió `agents/orchestrator.md` a
  `.claude/orchestrator.md` (/plan lo lee si existe), puede intentar lanzar revisores que SpecBox ya no usa.
- **Confianza:** alta.
- **Acción:** flag, porque describe puertas. Se propone reescribir los dos sitios al flujo de la 6.53.0:
  - el contrato y las pruebas de aceptación, en la misma sesión;
  - el CI local;
  - los recibos;
  - la aceptación de una persona fuera de «agresivo».

  AG-08 y AG-09b quedan como roles de `/audit` y `/acceptance-check`, a demanda. Ninguna prueba fija esas líneas.
- **Recomendación:** aceptar. La puerta que describen ya no existe, y la que la sustituye (CI local, recibos y
  aceptación) no cambia.

### I-04 · La topología lista un fichero que ya no existe

- **Ubicación:** `doc/guides/engine/topologia.md:754`.
- **Evidencia:** la tabla de ficheros incluye «`vscode-extension/bin/mcp-launcher.mjs` | Spawn shim que inyecta el token
  desde env del proceso padre». La línea 582 de la misma guía dice «El lanzador `bin/mcp-launcher.mjs` desaparece», y el
  fichero no está en el repositorio.
- **Patrón:** grupo 2, un dato que caducó.
- **Por qué ya no sirve:** quien lea la guía buscará un lanzador que no existe.
- **Confianza:** alta.
- **Acción:** remove. Ninguna prueba la fija.
- **Recomendación:** aceptar.

### I-05 · Modelos retirados fijados en el texto

- **Ubicación y evidencia:**

  | Sitio | Texto |
  |---|---|
  | `.claude/skills/release/reference/publicar.md:28` | «Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>», en el mensaje del commit de cada release |
  | `.claude/skills/manual-test/SKILL.md:105` | «**Asistido por**: Claude Code (Opus 4.7)», en la plantilla del registro |
  | `agents/acceptance-validator.md:388` | «**opus** (v5.24.0) — … Opus 4.7 con 1M context permite validar US largas…» |
  | `agents/ag-10-quality-auditor.md:97` | «`opus` (v5.24.0) — … Opus 4.7 mejora la calidad de recomendaciones…» |
  | `fases.md:68` y `:110`, `GLOBAL_RULES.md:556`, `inventario.md:500` | El presupuesto de I-02, justificado por Opus 4.7 |

- **Patrón:** grupo 1d, nombres de modelos retirados fijados en las instrucciones.
- **Por qué ya no sirve:**
  - Los commits de release y los registros de pruebas firman con un modelo que no es el de la sesión.
  - Los agentes justifican su modelo por capacidades de una generación retirada.
  - La regla del engine es no fijar ids de modelo y usar los niveles del harness.
- **Confianza:** alta.
- **Acción:** rewrite (propuesta).
  - La firma del commit no lleva modelo: «la línea de atribución que da el harness».
  - El registro dice «Claude Code».
  - Los agentes dicen por qué piden el nivel `opus`, sin generación.

  Ninguna prueba lo fija.
- **Recomendación:** aceptar, sin cambiar 4.7 por 5.5: el nombre volvería a caducar.

### I-06 · Punteros «ver abajo» que el reparto rompió

- **Ubicación y evidencia:**

  | Sitio | Texto | Dónde está ahora |
  |---|---|---|
  | `.claude/skills/prd/reference/preparacion.md:149` | «Usar **Template: PRD Spec-Driven** (ver abajo).» | `reference/plantilla-spec-driven.md` |
  | `.claude/skills/prd/reference/preparacion.md:156` | «Aplicar tambien la **Regla de redaccion cara-al-cliente** (ver abajo).» | `reference/regla-cara-al-cliente.md` |
  | `.claude/skills/plan/reference/analisis-ui-y-veg.md:14` | «Si no existe: Usar criterios embebidos (ver Anexo A)» | `reference/cierre.md`, «Anexo A» |
  | `.claude/skills/plan/reference/contrato-y-guardar.md:78` | «la plantilla de arriba las lleva» | `reference/plantilla-del-plan.md` |

- **Patrón:** grupo 2, un dato que caducó al partir las skills (UC-15803).
- **Por qué ya no sirve:** «abajo» y «arriba» ya no están en el mismo fichero, y el modelo busca en el que tiene abierto.
- **Confianza:** alta.
- **Acción:** rewrite, nombrando el fichero de referencia. Ninguna prueba lo fija.
- **Recomendación:** aceptar.

### I-07 · «Sin PRD»: tres reglas distintas

- **Ubicación:**
  - `.claude/skills/implement/reference/aceptacion-y-ci.md:10` y `:48-61`;
  - `rules/GLOBAL_RULES.md:686`;
  - `.claude/skills/implement/reference/cierre.md:227-228`.
- **Evidencia:**

  | Sitio | Fecha (git blame) | Dice |
  |---|---|---|
  | `aceptacion-y-ci.md:10` y `:60` | 2026-12-12 | «PRD es OBLIGATORIO. Sin PRD no hay AC-XX → no hay acceptance tests → pipeline PARA» · «PARAR PIPELINE — no continuar sin PRD» |
  | `GLOBAL_RULES.md:686` | 2026-02-28 | «Si no hay PRD con AC-XX disponible, el gate se salta con WARNING (no bloquea).» |
  | `cierre.md:227-228` | 2026-12-12 | «Una UC sin PRD se marca antes con `update_uc(board_id, uc_id, no_prd_reason="por qué")`» |

  El texto de `aceptacion-y-ci.md` y de `cierre.md` se movió en #483, así que la fecha de 2026-12-12 es la del movimiento.
  `/fix` crea UC sin PRD a propósito, con `no_prd_reason`, y los criterios de una UC viven en el tablero (`get_uc`).
- **Patrón:** grupo 2, una contradicción sobre una puerta.
- **Por qué ya no sirve:**
  - Las tres reglas no se pueden cumplir a la vez.
  - Con la parada fatal cargada, una UC que nació con `/fix` o con `no_prd_reason` para el pipeline, aunque sus
    criterios estén en el tablero.
- **Confianza:** alta.
- **Acción:** flag, porque es una puerta. Se propone que el Paso 7.5.1 tome los criterios de `get_uc`, que use el PRD
  cuando exista y que la UC sin PRD siga si tiene `no_prd_reason`. Lo que para es una UC sin criterios. Ninguna prueba
  fija esas líneas.
- **Recomendación:** aceptar la propuesta. La puerta que importa, sin criterios no hay pruebas de aceptación, se
  conserva.

### I-08 · «El agente NUNCA mueve a Done» frente a `complete_uc`

- **Ubicación:**
  - `.claude/skills/implement/reference/cierre.md:385-387`;
  - la regla 9 del núcleo (`.claude/skills/implement/SKILL.md`);
  - `cierre.md:392-401`.
- **Evidencia:**
  - `cierre.md:385` dice «**IMPORTANTE**: El agente NUNCA mueve a Done. Solo a Review. El humano revisa la PR, ejecuta
    flujos manuales, verifica E2E, y SOLO ENTONCES mueve a Done (manualmente o via complete_uc).»
  - La regla 9 del núcleo dice «**El tablero, al día en cada transición**: `start_uc`, `mark_ac_batch`,
    `move_uc(…, "review")`, la fusión y `complete_uc` con los ficheros de la PR.»
  - `cierre.md:392` añade «Quien llame a `complete_uc` le pasa los ficheros que cambió la PR».
  - En la práctica, la aceptación de la persona en el panel (8.5.1c) no cierra la UC: tras fusionar, la sesión llama a
    `complete_uc`.
- **Patrón:** grupo 2, una contradicción sobre una prohibición. Los dos textos son del mismo commit (#483), así que la
  historia no los ordena.
- **Por qué ya no sirve:** con las dos reglas cargadas, el modelo deja la UC en revisión tras fusionar y pregunta, o
  incumple una de las dos.
- **Confianza:** alta.
- **Acción:** flag, porque es una prohibición. Se propone esta redacción: «Tras fusionar, la sesión cierra la UC con
  `complete_uc` y los ficheros de la PR. Fuera de «agresivo» solo fusiona después de que una persona la acepte en el panel
  (8.5.1c)». La puerta humana sigue donde está, antes de fusionar. Ninguna prueba fija esas líneas.
- **Recomendación:** aceptar.

### I-09 · «El orquestador nunca escribe código» frente al Paso 7.5

- **Ubicación:**
  - `rules/GLOBAL_RULES.md:464-497` («Aislamiento Estricto del Orquestador», con la tabla «Prohibiciones del Orquestador»);
  - `.claude/skills/implement/reference/fases.md:9` y `:187`;
  - frente a `aceptacion-y-ci.md` (Paso 7.5) y la regla 4 del núcleo.
- **Evidencia:**
  - `GLOBAL_RULES.md:468`, del 2026-03-07, dice «**El Orquestador (hilo principal de Claude) NUNCA debe escribir ni
    implementar codigo directamente.**», con las filas «Leer archivos fuente del proyecto | NO» y «Escribir/editar codigo
    | NO».
  - `fases.md:9` dice «**REGLA**: El orquestador NUNCA implementa codigo. Solo planifica, delega y consolida.»
  - El Paso 7.5 dice «El contrato y las pruebas de aceptación los escribe **la misma sesión** que implementa … no se
    lanza AG-09a.» Desde la 6.53.0, la sesión principal escribe código de prueba y arregla lo que el CI local saca.
- **Patrón:** grupo 2, una contradicción sobre una prohibición.
- **Por qué ya no sirve:** la regla absoluta prohíbe lo que el Paso 7.5 exige, y el modelo tiene que elegir.
- **Confianza:** alta.
- **Acción:** flag, porque es una prohibición y la tabla la editó US-157. Fija la sección
  `tests/hooks/agente-fase.test.mjs:147-156`, que busca la fila «Lanzar el CI local … | SI | Orquestador».
  Se propone acotar la regla a lo que decidió US-157:
  - las fases del plan las implementa `specbox-fase`;
  - la sesión principal escribe el contrato, las pruebas de aceptación y los arreglos que pide el CI local.
- **Recomendación:** aceptar la acotación. Lo que se decide en I-11 es si cada fase debe ir a un subagente.

### I-10 · Presión y motivo fósil del aislamiento

- **Ubicación:**
  - `.claude/skills/implement/reference/fases.md:97`, `:101` y `:165-173`;
  - `rules/GLOBAL_RULES.md:476-488`.
- **Evidencia:**
  - `fases.md:97` dice «CRITICAL: Each phase MUST be executed in an isolated Task to prevent context saturation.»
  - `fases.md:101` dice «The main agent MUST control what goes into each task.»
  - «Context Saturation Prevention» pide retener «ONLY … max 5 lines per phase».
  - `GLOBAL_RULES.md:479`, del 2026-03-07, pide «mantenerse **por debajo del 15% de consumo de tokens**» y «Poda
    agresiva».
- **Patrón:**
  - grupo 1a, mayúsculas y «MUST»;
  - grupo 1d, el motivo («context saturation», 15 % de la ventana, cinco líneas por fase) es de cuando el contexto era
    corto y no había compactación automática.
- **Por qué ya no sirve:**
  - La guía de Opus 5 y siguientes dice que el lenguaje de presión hace que el modelo aplique la regla de más.
  - El 15 % no lo mide nada: ningún hook lo comprueba.
  - El motivo real de la regla vigente es otro: el agente de fase arranca con unos 7.000 tokens frente a 70.000 de un
    subagente genérico (`doc/research/agente-de-fase/`).
- **Confianza:** media.
- **Acción:** rewrite (propuesta). Quitar las mayúsculas, el 15 %, la poda de cinco líneas y el motivo antiguo, y dejar
  la regla con su motivo de hoy. Ninguna prueba fija esas frases.
- **Recomendación:** aceptar. No cambia qué se delega.

### I-11 · Mandato permanente de delegar cada fase

- **Ubicación:**
  - regla 5 del núcleo de /implement: «**Cada fase, en un subagente `specbox-fase`**»;
  - `fases.md`, Pasos 2 y 5;
  - `rules/GLOBAL_RULES.md:464-497`.

  `subagent-launch-guard` lo impone.
- **Evidencia:** la delegación de cada fase es una decisión de Jesús en US-157 (6.58.0, «Reparto»).
- **Patrón:** grupo 1d, un mandato de delegación permanente. Para Opus 5.5, la guía propone sustituirlo por un bloque
  que delega solo cuando compensa: trabajo independiente y grande, nunca para unas pocas lecturas o ediciones, ni para
  verificar.
- **Por qué podría ya no servir:** Opus 5 y siguientes delegan por su cuenta más que los modelos anteriores, y cada
  subagente vuelve a montar su contexto y a informar. Una fase de dos ficheros cuesta más delegada que hecha en la
  sesión principal.
- **Por qué no es evidencia contra la regla de hoy:** casi toda la subida de llamadas por UC de la línea base es anterior
  a la 6.58.0, cuando las fases iban a subagentes genéricos. El agente de fase ya bajó el coste de cada lanzamiento.
- **Confianza:** media.
- **Acción:** flag. Es una puerta que puso una persona (lista de lo que se conserva), y no se propone cambiarla ahora.
- **Recomendación:** no tocarla hasta que UC-15705 mida la 6.58.0 en el proyecto piloto. Cambiarla antes mezclaría dos efectos en
  esa medida.
  - Si la medida enseña fases de un puñado de llamadas, la propuesta es el bloque de la guía, adaptado: una fase que
    toca dos ficheros o menos va en la sesión principal, y el resto en `specbox-fase`.
  - El diff lleva el texto por si se decide.

### I-12 · Repeticiones y mayúsculas sobre puertas que ya imponen los hooks

- **Ubicación y evidencia:**
  - «No continuar bajo ninguna circunstancia» aparece cinco veces: `diseno.md:43`, `:85` y `:91`, `preparacion.md:418`
    y, como «bajo ninguna circunstancia», `cierre.md:121`.
  - «BLOQUEANTE», «INNEGOCIABLE» o «INVIOLABLE» aparecen 12 veces en `GLOBAL_RULES.md`, 10 en `preparacion.md` y 7 en
    `correspondencia.md`.
  - `subagent_type: "specbox-fase"` se repite 9 veces en `fases.md`.
  - «prueba solo lo que toca» aparece 3 veces en `fases.md` y una en el núcleo.
- **Patrón:** grupo 1c, la misma regla repetida, y grupo 1a, mayúsculas.
- **Por qué ya no sirve:**
  - Las puertas las imponen los hooks: `spec-guard`, `commit-spec-guard` y `subagent-launch-guard`.
  - El texto repetido no las hace más firmes; ocupa contexto y empuja al modelo a parar de más.
- **Confianza:** media.
- **Acción:** rewrite (propuesta), solo en `fases.md`, `diseno.md` y `preparacion.md`. Cada puerta se dice una vez,
  con «Para aquí» y su motivo. Ninguna puerta se quita, y las pruebas de `agente-fase` siguen encontrando el tipo en
  cada plantilla que quede.
- **Recomendación:** aceptar, en esos tres ficheros. `correspondencia.md` es un registro histórico y se queda.

### I-13 · Reglas globales que dicen `fork` donde las skills son `direct`

- **Ubicación:** `rules/GLOBAL_RULES.md:551` y la tabla «Presupuestos por tipo de operación» (líneas 554 a 560).
- **Evidencia:** la tabla presupuesta «/plan (fork) | ~12,000 tokens» y «/prd (fork) | ~5,000 tokens», pero
  `.claude/skills/plan/SKILL.md` y `.claude/skills/prd/SKILL.md` tienen `context: direct`. Las cifras no las comprueba
  nada.
- **Patrón:** grupo 2, un dato que caducó, y grupo 1d, límites que quizá no son reales.
- **Por qué ya no sirve:** el modelo intenta ajustarse a un presupuesto que no existe para un modo en el que la skill no
  corre.
- **Confianza:** media.
- **Acción:** rewrite (propuesta): la tabla se queda con las filas que un hook mide (la del agente de fase, que remite a
  `context-budget-guard`) y el principio 4 lista las skills que de verdad son `fork`.
- **Recomendación:** aceptar.

### I-14 · Historia dentro de las instrucciones

- **Ubicación:** 399 líneas en los ficheros de instrucciones con un id de UC o US entre paréntesis, una etiqueta de
  versión (`v5.24.0`, `v5.32.0+`) o «desde la N.M». Las que más tienen:
  - `implement/reference/preparacion.md` (21);
  - `fases.md` (20);
  - `cierre.md` (19);
  - `plan/reference/disenos.md` (17);
  - `GLOBAL_RULES.md` (16).

  Además, 38 referencias abren con «Texto de la versión 6.58.2, movido sin cambios».
- **Patrón:** grupo 2, relatos de historia con números de versión.
- **Por qué es a medias:**
  - Los ids de UC son la trazabilidad que Jesús usa: enlazan con el tablero y varias pruebas los buscan.
  - Las etiquetas de versión ya no aportan nada al modelo: el changelog y `correspondencia.md` guardan esa historia.
  - Los preámbulos «movido sin cambios» se vuelven falsos en cuanto la Fase 10 edita uno de esos ficheros.
- **Confianza:** media.
- **Acción:** flag, con una sola decisión para todo el grupo:
  - **a)** conservar los ids de UC, quitar las etiquetas de versión de las instrucciones y cambiar el preámbulo de los
    ficheros que se editen;
  - **b)** no tocar nada;
  - **c)** quitar también los ids.
- **Recomendación:** a.

### I-15 · Descripciones de las skills: `CRITICAL` y el presupuesto del listado

- **Ubicación:**
  - `.claude/skills/handoff/SKILL.md:7`: «CRITICAL: si Claude está por proponer compactación o el usuario menciona
    "compactar"/"nueva sesión", invocar este skill ANTES.»;
  - las descripciones más largas: `stripe-standard` (806 caracteres), `stripe-connect` (694), `fix` (654),
    `stripe-switch-account` (574) y `app-init` (554).

  Las 27 suman unos 10.500 caracteres.
- **Evidencia:**
  - Claude Code reparte en el listado de skills el 1 % de la ventana de contexto. Cuando no cabe, quita primero las
    descripciones de las skills que menos se usan (`.quality/claude-code-limits.json`, bloque `listado_de_skills`).
  - UC-15803 lo midió con `scripts/listado-skills.mjs`. En una sesión con solo las skills de SpecBox llegan las 26 que
    el modelo puede invocar. En una sesión real, con todas las skills de la persona, llegan 16 de 26. Las cifras están
    en el PRD de US-158, en el repositorio del orquestador.
- **Patrón:**
  - grupo 1a, mayúsculas en una descripción, que se carga en cada sesión;
  - grupo 3, una descripción más larga de lo que el listado deja ver.
- **Por qué ya no sirve:** la descripción solo sirve si llega al listado. Las de las stripe-\* y `app-init` gastan
  presupuesto en sesiones que no las usan.
- **Confianza:** media.
- **Acción:** rewrite del `CRITICAL` de `handoff`. Flag del presupuesto, con tres opciones:
  - **a)** acortar las cinco más largas a unos 300 caracteres;
  - **b)** `skillOverrides` con `"name-only"` para las stripe-\* en la plantilla de los proyectos;
  - **c)** nada.

  `tests/skills/tamano-skills.test.mjs` ya limita cada descripción a 1.536 caracteres.
- **Recomendación:** quitar el `CRITICAL` y elegir la opción a.

### I-16 · «IMPORTANTE: Este archivo es OBLIGATORIO»

- **Ubicación:** `.claude/skills/implement/reference/preparacion.md:254`.
- **Evidencia:** «**IMPORTANTE**: Este archivo es OBLIGATORIO. Sin el, `pipeline-phase-guard.mjs` permite todo (modo
  permisivo).»
- **Patrón:** grupo 1a, mayúsculas. El motivo ya está en la frase.
- **Por qué ya no sirve:** el motivo basta para que el modelo lo escriba, y las mayúsculas no añaden nada.
- **Confianza:** baja.
- **Acción:** rewrite: «Escríbelo siempre: sin él, `pipeline-phase-guard` no comprueba el orden de las fases.» Los nombres
  de las fases coinciden con los del hook: se comprobó en UC-15806 (K-01 de [2026-12-hooks.md](2026-12-hooks.md)).
- **Recomendación:** aceptar.

### I-17 · Mayúsculas de presión en otros 37 ficheros de skills y agentes

- **Ubicación:** la búsqueda en mayúsculas, como palabra, de `CRITICAL|MUST|NEVER|ALWAYS|IMPORTANT` y de sus
  equivalentes en español (`IMPORTANTE`, `OBLIGATORIO`, `NUNCA`, `SIEMPRE`, `BLOQUEANTE`, `INNEGOCIABLE`, `INVIOLABLE`,
  `CRÍTICO`, `PROHIBIDO`, `JAMÁS`) sobre los 105 ficheros del alcance.
- **Evidencia:**
  - 201 apariciones en 42 ficheros.
  - Cinco ficheros ya tienen su hallazgo o se quedan como están:
    - `rules/GLOBAL_RULES.md` (50), con I-10 e I-12;
    - `implement/reference/fases.md` (8), con I-10;
    - `agents/orchestrator.md` (7), con I-03;
    - `implement/reference/correspondencia.md` (8), que repite los encabezados de la 6.58.2, y su prueba lo exige;
    - `doc/guides/engine/versiones.md` (6), que es historia.
  - Las otras 122 están en 37 ficheros:

    | Fichero | Veces |
    |---|---|
    | `.claude/skills/switch-backend/SKILL.md` | 13 |
    | `agents/acceptance-tester.md` | 13 |
    | `.claude/skills/implement/reference/diseno.md` | 12 |
    | `implement/reference/aceptacion-y-ci.md`, `implement/reference/preparacion.md` (dos son de I-16), `plan/reference/disenos.md`, `release/SKILL.md`, `agents/quality-auditor.md` | 6 cada uno |
    | `compliance/SKILL.md` | 5 |
    | `optimize-agents/reference/salida.md`, `agents/design-specialist.md` | 4 cada uno |
    | 26 ficheros más (uno es la descripción de `handoff`, ya en I-15) | de 1 a 3 |

- **Patrón:** grupo 1a. La guía pide decir la restricción real una vez, en voz normal y con su motivo.
- **Por qué ya no sirve:** con los modelos actuales, el énfasis inflado hace que una regla se aplique de más: más
  llamadas y más texto de lo que pide la tarea.
- **Confianza:** media. Muchas apariciones nombran una restricción real (no subir a main, no borrar datos de
  producción, no publicar sin el visto bueno). Lo que cambia es el volumen, no la regla.
- **Acción:** rewrite, fichero a fichero:
  - cada restricción real se queda en una frase, con su motivo y sin mayúsculas;
  - se quitan las que no nombran ninguna acción concreta;
  - ninguna comprobación cambia, y las puertas siguen donde están.

  Es un cambio de comportamiento: se mide con el resto en la semana siguiente.
- **Recomendación:** aceptar para las skills y los agentes, y dejar `correspondencia.md` y `versiones.md` como están.
- **Aplicado (UC-15805):** 79 cambios en 30 ficheros; de las 122 quedan 24, todas a propósito:
  - los encabezados de `/implement` (8), porque la prueba de correspondencia exige los nombres de la 6.58.2;
  - `CRITICAL` y `CRÍTICO` como nivel de gravedad de un hallazgo (14), que no es énfasis;
  - el aviso que `stripe-switch-account` enseña al usuario y la plantilla de escenarios de `stripe-connect` (2).

### Sin hallazgos

- **Grupo 1b:** no hay andamios de razonamiento («think step by step», etiquetas `<scratchpad>`, rellenos del turno del
  asistente).
- **Plantilla de CLAUDE.md** (`templates/CLAUDE.md.template`): ya no tiene lenguaje de presión.
  - Los CLAUDE.md que se generaron antes, como el del orquestador, todavía tienen «PARA INMEDIATAMENTE» y «REGLA
    INNEGOCIABLE».
  - Se regeneran desde la plantilla, fuera de este repositorio.
- **`.claude/agents/`:** `specbox-fase` y `specbox-riesgo` son cortos, dicen su motivo y no tienen presión.
- **`compliance`:** `model: sonnet` es un alias del nivel, no un modelo retirado.

## Diff propuesto (sin aplicar)

Los hunks siguen el número del hallazgo. Ninguno se aplica sin su decisión. Los de I-02, I-03 y I-07 a I-11 cambian una
puerta o un límite: solo con la decisión explícita de Jesús.

### H-01 · Un solo encargo de fase (I-01)

`.claude/skills/implement/reference/fases.md`:

```diff
 ### Phase Task Template
 
-Para cada fase, el main agent lanza un subagente con la herramienta `Agent`,
-`subagent_type: "specbox-fase"` (el agente de fase, US-157) y exactamente este encargo:
-
-```
-Execute Phase {N}: {phase_name}
-…(el bloque entero, hasta «phase_status: complete|failed|needs_healing»)
-```
+El encargo de cada fase es uno solo: el del Paso 5.0. Lleva el contexto por fichero (`execution_context.json`), los
+ficheros y las funciones de la fase (`encargo-fase.mjs`) y el delta en `phase_outputs.jsonl`, que es lo que el cierre
+compara con la línea **Ficheros:** del plan.
```

```diff
 PHASE BRIEF:
   {SOLO la seccion de esta fase, no el plan completo}
 
+FILES (scripts/encargo-fase.mjs):
+  {salida de `node <carpeta de esta skill>/scripts/encargo-fase.mjs <plan> {N}`: «ruta — función (línea N)»,
+   «ruta (nuevo)» y las funciones «no encontrada»}
+
 OWNERSHIP (enforced by file-ownership-guard.mjs):
```

```diff
 ### 5.1 Para cada fase del plan
 
-El orquestador lanza un subagente por fase con la herramienta `Agent`, `subagent_type: "specbox-fase"`
-y el Phase Task Template:
-
-```
-Execute Phase {N}: {phase_name}
-…(el bloque entero, hasta «phase_status: complete|failed|needs_healing»)
-```
+El orquestador lanza un subagente por fase con la herramienta `Agent`, `subagent_type: "specbox-fase"` y el encargo
+del Paso 5.0.
```

Las pruebas `tests/hooks/subagent-launch-guard.test.mjs:154` y `tests/hooks/agente-fase.test.mjs:129-132` pasan a
buscar una plantilla, la del 5.0.

### H-02 · El presupuesto del encargo es el del hook (I-02 y I-05)

`.claude/skills/implement/reference/fases.md`:

```diff
-1. PREPARAR contexto (max ~20,000 tokens — v5.24.0 expandido para Opus 4.7):
+1. PREPARAR el encargo (por debajo del tope de `context-budget-guard`: 16.000 tokens por defecto,
+   `task_isolation.task_budget_tokens`):
```

```diff
-### Context Budget per Phase
-
-Each spawned Task has a context budget. The main agent MUST control what goes into each task.
-
-| Concepto | Budget máximo | Notas |
-…(la tabla entera)
+### Tamaño del encargo
+
+El encargo lleva rutas, funciones y líneas, no el contenido de los ficheros: el agente de fase lee lo que necesita.
+`context-budget-guard` mide cada encargo y avisa, o en «block» no lo lanza, por encima de su tope.
```

En `rules/GLOBAL_RULES.md:556` y `doc/guides/engine/inventario.md:500`, la cifra y la mención a Opus 4.7 se sustituyen
por la remisión al tope de `context-budget-guard`.

### H-03 · AG-08 y AG-09b, a demanda (I-03)

`rules/GLOBAL_RULES.md`:

```diff
-### AG-08 Quality Auditor (independiente de AG-04)
+### AG-08 Quality Auditor (a demanda, con /audit)
 
-AG-04 genera tests. AG-08 verifica que:
+/implement no lo lanza desde la 6.53.0: la calidad de cada UC la mide el CI local. `/audit` lo usa para verificar que:
 …
-AG-08 emite veredicto GO/NO-GO antes de crear PR.
```

```diff
-Si no hay PRD con AC-XX disponible, el gate se salta con WARNING (no bloquea).
+Los criterios salen del tablero (`get_uc`); el PRD, cuando existe, da el contexto (ver I-07).
```

`agents/orchestrator.md`: en los tres órdenes de ejecución, los pasos «AG-09a», «AG-08» y «AG-09b» se sustituyen por
«Contrato y pruebas de aceptación (la sesión principal) → CI local → recibo de cada criterio → aceptación de una
persona fuera de «agresivo»». Las reglas 3 a 6 de «Obligatorias» se quitan. La tabla de roles marca AG-08 y AG-09b
como «a demanda (`/audit`, `/acceptance-check`)».

### H-04 · Fichero que ya no existe (I-04)

`doc/guides/engine/topologia.md`:

```diff
-| `vscode-extension/bin/mcp-launcher.mjs` | Spawn shim que inyecta el token desde env del proceso padre |
```

### H-05 · Sin modelos fijados (I-05)

`.claude/skills/release/reference/publicar.md`:

```diff
-Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>"
+{la línea de atribución que da el harness de esta sesión}"
```

`.claude/skills/manual-test/SKILL.md`:

```diff
-**Asistido por**: Claude Code (Opus 4.7)
+**Asistido por**: Claude Code
```

`agents/acceptance-validator.md:388` y `agents/ag-10-quality-auditor.md:97`: el motivo del nivel `opus` se reescribe
sin generación ni versión. Por ejemplo, para el auditor: «`opus`: la síntesis cruza los hallazgos de los ocho bloques
en un informe largo».

### H-06 · Punteros con su fichero (I-06)

```diff
-Usar **Template: PRD Spec-Driven** (ver abajo).
+Usar la plantilla de `reference/plantilla-spec-driven.md`.
```

```diff
-Aplicar tambien la **Regla de redaccion cara-al-cliente** (ver abajo). El gate
+Aplicar tambien la **Regla de redaccion cara-al-cliente** (`reference/regla-cara-al-cliente.md`). El gate
```

```diff
-Si no existe: Usar criterios embebidos (ver Anexo A)
+Si no existe: Usar los criterios embebidos (`reference/cierre.md`, «Anexo A»)
```

```diff
-Un plan sin las líneas (`contract_version: 0`) no se entrega: la plantilla de arriba las lleva.
+Un plan sin las líneas (`contract_version: 0`) no se entrega: la plantilla de `reference/plantilla-del-plan.md` las lleva.
```

### H-07 · Sin PRD (I-07)

`.claude/skills/implement/reference/aceptacion-y-ci.md`:

```diff
-> PRD es OBLIGATORIO. Sin PRD no hay AC-XX → no hay acceptance tests → pipeline PARA.
+> Los criterios salen del tablero (`get_uc`). Sin criterios no hay pruebas de aceptación: la UC para y se piden.
```

```diff
-└── No se encuentra PRD en NINGUNA ubicacion
-    └── ERROR FATAL: "No PRD found. Cannot validate acceptance criteria."
-    └── PARAR PIPELINE — no continuar sin PRD
-    └── Reportar al usuario: "PRD requerido. Ejecutar /prd primero."
+└── No hay PRD
+    ├── La UC tiene `no_prd_reason` (por ejemplo, nació con /fix) → seguir con los criterios de `get_uc`
+    └── Sin motivo → parar y decir: «Esta UC no tiene PRD ni motivo. Ejecuta /prd, o apunta el motivo con
+        update_uc(no_prd_reason=…).»
```

### H-08 · Cerrar la UC (I-08)

`.claude/skills/implement/reference/cierre.md`:

```diff
-> **IMPORTANTE**: El agente NUNCA mueve a Done. Solo a Review.
-> El humano revisa la PR, ejecuta flujos manuales, verifica E2E,
-> y SOLO ENTONCES mueve a Done (manualmente o via complete_uc).
+> Tras fusionar, la sesión cierra la UC con `complete_uc` y los ficheros de la PR. Fuera de «agresivo» solo fusiona
+> después de que una persona la acepte en el panel (8.5.1c): esa es la puerta humana.
```

### H-09 · La regla del orquestador, acotada (I-09)

`rules/GLOBAL_RULES.md`:

```diff
-**El Orquestador (hilo principal de Claude) NUNCA debe escribir ni implementar codigo directamente.**
+**Las fases del plan las implementa el agente de fase (`specbox-fase`), no la sesión principal.** La sesión principal
+escribe el contrato y las pruebas de aceptación (Paso 7.5) y los arreglos que pide el CI local.
```

`.claude/skills/implement/reference/fases.md`:

```diff
-> **REGLA**: El orquestador NUNCA implementa codigo. Solo planifica, delega y consolida.
+> Las fases del plan las implementa el agente de fase; la sesión principal planifica, delega y consolida, y escribe
+> las pruebas de aceptación (Paso 7.5).
```

En la tabla «Prohibiciones del Orquestador», las filas «Leer archivos fuente del proyecto» y «Escribir/editar codigo»
pasan a decir «Las fases: NO (agente de fase) · contrato, aceptación y arreglos del CI: SI».

### H-10 · El aislamiento, sin presión ni motivo antiguo (I-10)

`.claude/skills/implement/reference/fases.md`:

```diff
-CRITICAL: Each phase MUST be executed in an isolated Task to prevent context saturation.
+Cada fase va en el agente de fase (`specbox-fase`): arranca con su propio contexto, de unos 7.000 tokens frente a los
+70.000 de un subagente genérico (`doc/research/agente-de-fase/`).
```

```diff
-### Context Saturation Prevention
-
-The main agent monitors its own context growth:
-…(la lista entera)
+### Lo que se guarda de cada fase
+
+Del agente de fase se guarda su delta (`phase_outputs.jsonl`) y el checkpoint; su informe no hace falta repetirlo.
```

En `rules/GLOBAL_RULES.md:476-488` se quitan «por debajo del 15% de consumo de tokens», «Resumenes compactos … max 5
lineas» y «Poda agresiva».

### H-11 · Delegar cuando compensa (I-11, solo si se decide tras UC-15705)

Núcleo de /implement, regla 5:

```diff
-5. **Cada fase, en un subagente `specbox-fase`**, que prueba solo lo que toca (lint, compilación y las pruebas de sus
-   ficheros). El CI local, la mutación, las e2e y la aceptación son de la sesión principal. Sin revisores en cadena.
+5. **Una fase que toca más de dos ficheros va en un subagente `specbox-fase`**, que prueba solo lo que toca. Una fase
+   más pequeña se hace en la sesión principal: delegarla cuesta más que hacerla. Nunca se delega para revisar o
+   verificar. El CI local, la mutación, las e2e y la aceptación son de la sesión principal.
```

`subagent-launch-guard` no cambia, porque comprueba el tipo, no cuántas fases se delegan. Este cambio es de US-157 y
lo decide Jesús.

### H-12 · Cada puerta, una vez (I-12)

`.claude/skills/implement/reference/diseno.md:43`, `:85` y `:91` y `preparacion.md:418`:

```diff
-                → PARAR. No continuar bajo ninguna circunstancia.
+                → Para aquí.
```

`preparacion.md:404`:

```diff
-> **REGLA INNEGOCIABLE**: Nunca se puede implementar directamente en main/master.
+> El código nunca va en main o master: spec-guard y commit-spec-guard lo detienen.
```

En `fases.md`, el tipo `subagent_type: "specbox-fase"` se dice en el Paso 2.1 y en el encargo del 5.0. Las demás
menciones remiten al 2.1.

### H-13 · Presupuestos que se miden (I-13)

`rules/GLOBAL_RULES.md`:

```diff
-4. **Fork por defecto**: Skills de lectura (explore, optimize-agents, adapt-ui) siempre corren en fork aislado.
+4. **Las skills que solo leen corren en fork** (`context: fork` con `agent: Explore`): explore, optimize-agents y
+   adapt-ui.
```

La tabla «Presupuestos por tipo de operación» se queda con la fila del agente de fase, que remite a `context-budget-guard`.
Las filas de /explore, /plan, /prd y /quality-gate se quitan: nada las mide.

### H-14 · Historia (I-14, opción a)

En los ficheros que edite la Fase 10:
- se quitan las etiquetas de versión del texto de instrucciones («(v5.24.0)», «v5.32.0+», «— v5.19.0 Mechanical
  Enforcement»);
- el preámbulo pasa de «Texto de la versión 6.58.2, movido sin cambios» a «Movido del núcleo en la 6.58.2;
  `correspondencia.md` dice dónde estaba cada paso».

Los ids de UC se quedan.

### H-15 · Descripciones (I-15)

`.claude/skills/handoff/SKILL.md`:

```diff
-  `/clear`. CRITICAL: si Claude está por proponer compactación o el usuario
-  menciona "compactar"/"nueva sesión", invocar este skill ANTES.
+  `/clear`, y antes de proponer una compactación o una sesión nueva.
```

Con la opción a, las descripciones de `stripe-standard`, `stripe-connect`, `fix`, `stripe-switch-account` y `app-init`
se acortan a unos 300 caracteres cada una: qué hacen y cuándo se usan.

### H-16 · Sin mayúsculas (I-16)

`.claude/skills/implement/reference/preparacion.md`:

```diff
-**IMPORTANTE**: Este archivo es OBLIGATORIO. Sin el, `pipeline-phase-guard.mjs` permite todo
-(modo permisivo). Con el, enforce mecánico del orden de fases.
+Escríbelo siempre: sin él, `pipeline-phase-guard` no comprueba el orden de las fases.
```

### H-17 · La restricción, una vez y en voz normal (I-17)

Un ejemplo del cambio, en `.claude/skills/switch-backend/SKILL.md`; el resto de los 37 ficheros sigue el mismo criterio:

```diff
-- **NUNCA** ejecutes `switch_project_backend(dry_run=False)` sin preview + confirmación del conteo.
+- Ejecuta `switch_project_backend(dry_run=False)` solo tras el preview y la confirmación del conteo: la migración real
+  no se deshace.
```
