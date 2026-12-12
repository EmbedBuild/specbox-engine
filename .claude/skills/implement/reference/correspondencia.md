# /implement · Correspondencia con la versión 6.58.2

> Referencia de `/implement` (US-158 · UC-15802). Dónde está ahora cada paso de la versión 6.58.2 y las
> comprobaciones que nombra: las tools del MCP, los hooks y los scripts. Una fila por encabezado de la
> 6.58.2 (los de segundo y tercer nivel, fuera de los bloques de código). El texto se movió sin cambios,
> así que el encabezado de ahora es el mismo. `tests/skills/tamano-skills.test.mjs` comprueba que cada
> fila está en su fichero y que su sección nombra sus comprobaciones.
>
> **Retiradas:** ninguna. Una comprobación solo se retira con la decisión de Jesús en la auditoría de
> UC-15805, y entonces su fila lo dice.

| Paso en 6.58.2 | Ahora en | Puerta | Tools | Hooks y scripts |
|---|---|---|---|---|
| Working set (v5.32.0) | `reference/preparacion.md` | — | — | `file-ownership-guard.mjs` · `pipeline-phase-guard.mjs` |
| Checkpoint System | `reference/preparacion.md` | — | — | — |
| Uso | `SKILL.md` | — | — | — |
| Paso 0.0 — Política de Autopilot v5.29.0 | `reference/preparacion.md` | — | `enqueue_decision_tool` · `get_inheritable_values_tool` · `list_pending_decisions` · `publish_decision` · `resolve_decision` · `resolve_queue_entry` | `autopilot.mjs` · `commit-spec-guard.mjs` · `no-bypass-guard` · `spec-guard.mjs` |
| Paso 0: Cargar y Validar Plan | `reference/preparacion.md` | — | — | — |
| 0.1 Localizar el plan | `reference/preparacion.md` | — | — | — |
| 0.1a Si es US-XX o UC-XXX (Trello spec-driven): | `reference/preparacion.md` | — | `find_next_uc` · `get_evidence` · `get_uc` · `get_us` · `list_uc` · `move_uc` · `start_uc` | — |
| 0.1a-bis Si es EP-NN (épica, D20 · US-78) | `reference/preparacion.md` | — | `approve_criteria` · `find_next_uc` · `get_epic` · `get_uc` · `start_uc` | — |
| 0.1b Si es plan local: | `reference/preparacion.md` | — | — | — |
| 0.2 Parsear el plan | `reference/preparacion.md` | — | — | — |
| 0.3 Detectar si requiere diseño y VEG | `reference/preparacion.md` | — | — | — |
| 0.4 Detectar stack tecnologico | `reference/preparacion.md` | — | — | — |
| 0.4a Inicializar Pipeline State (v5.19.0) | `reference/preparacion.md` | — | — | `pipeline-phase-guard.mjs` |
| 0.4b Inicializar Execution Context (v5.32.0) | `reference/preparacion.md` | — | — | — |
| 0.4c Pre-flight Autonomy Triage (US-06 — BLOQUEANTE) | `reference/preparacion.md` | Sí | `analyze_preflight_decisions` · `get_enforcement_policy` · `skip_enforcement` · `start_uc` | `impact-radius-guard` |
| 0.4d Contrato del plan (UC-12604) | `reference/preparacion.md` | — | `check_plan_contract` | `contract-first-guard` |
| 0.5 Validacion pre-vuelo (HARD BLOCKS) | `reference/preparacion.md` | Sí | — | — |
| 0.5b Guardia anti-implementacion-en-main (BLOQUEANTE) | `reference/preparacion.md` | Sí | — | — |
| 0.5c.vs Visual Identity Gate (si UC tiene pantallas) (BLOQUEANTE) | `reference/diseno.md` | Sí | — | — |
| 0.5d Stitch Design Gate (si UC tiene pantallas) (BLOQUEANTE) | `reference/diseno.md` | Sí | — | — |
| 0.5d.1 Retrofit: Enforcement progresivo para proyectos legacy | `reference/diseno.md` | — | — | `.quality/scripts/design-baseline.sh` |
| 0.5c Validacion de Trello state (si spec-driven) (BLOQUEANTE) | `reference/preparacion.md` | Sí | `get_uc` · `start_uc` | — |
| Paso 1: Crear Rama de Feature | `reference/preparacion.md` | — | — | — |
| 1.1 Derivar nombre de rama | `reference/preparacion.md` | — | — | — |
| 1.2 Crear y cambiar a la rama | `reference/preparacion.md` | — | — | — |
| Paso 2: Orquestacion por Sub-Agentes (Aislamiento Estricto) | `reference/fases.md` | — | — | — |
| 2.1 Mapeo de fases a sub-agentes | `reference/fases.md` | — | — | `scripts/ci-local.sh` · `subagent-launch-guard` |
| 2.2 Orden de ejecucion (secuencial) | `reference/fases.md` | — | — | — |
| 2.3 Protocolo de delegacion por fase | `reference/fases.md` | — | — | — |
| Paso 3: Generar Diseños en Stitch (si faltan) | `reference/diseno.md` | — | — | — |
| 3.1 Verificar HTMLs existentes | `reference/diseno.md` | — | — | — |
| 3.2 Detectar configuracion Stitch | `reference/diseno.md` | — | `stitch_set_api_key` | — |
| 3.3 Generar pantallas faltantes (misma cadena que `/plan`, US-91 · UC-9103) | `reference/diseno.md` | — | `stitch_fetch_screen_code` · `stitch_generate_screen_v2` · `validate_stitch_prompt` | `verdict.mjs` |
| Paso 3.5: Generar Imagenes con MCP (si hay VEG activo) | `reference/diseno.md` | — | — | — |
| 3.5.0 Advertencia de costes | `reference/diseno.md` | — | — | — |
| 3.5.1 Verificar MCP de imagenes (Health Check) | `reference/diseno.md` | — | — | — |
| 3.5.2 Generar imagenes | `reference/diseno.md` | — | — | — |
| 3.5.3 Reglas | `reference/diseno.md` | — | — | — |
| 3.5.4 Registrar imagenes pendientes (fallback manual) | `reference/diseno.md` | — | — | — |
| 3.5.5 Prohibicion de placeholders CSS como sustituto de imagenes VEG | `reference/diseno.md` | — | — | — |
| Paso 4: Design-to-Code (si hay disenos) | `reference/diseno.md` | — | — | — |
| 4.0 Instalar dependencias VEG Motion (si hay VEG activo) | `reference/diseno.md` | — | — | — |
| 4.1 Listar HTMLs disponibles | `reference/diseno.md` | — | — | — |
| 4.2 Conversion por stack | `reference/diseno.md` | — | — | — |
| 4.3 Traceability comment (OBLIGATORIO) | `reference/diseno.md` | — | — | — |
| 4.4 Commit parcial de diseños | `reference/diseno.md` | — | — | — |
| Execution Strategy: Task Isolation with Context Budget | `reference/fases.md` | — | — | — |
| Context Budget per Phase | `reference/fases.md` | — | — | — |
| Context Loading Rules | `reference/fases.md` | — | — | — |
| Phase Task Template | `reference/fases.md` | — | — | `implement-checkpoint.mjs` |
| Context Saturation Prevention | `reference/fases.md` | — | — | — |
| Budget Verification (optional, pre-flight) | `reference/fases.md` | — | — | `.quality/scripts/context-budget.sh` |
| Paso 5: Ejecutar Fases de Implementacion (Delegacion a Sub-Agentes) | `reference/fases.md` | — | — | — |
| 5.0 Protocolo de delegacion (v5.32.0 — bloque reusable) | `reference/fases.md` | — | — | `context-budget-guard.mjs` · `file-ownership-guard.mjs` · `healing-budget-guard.mjs` · `subagent-guard` · `subagent-launch-guard` |
| 5.1 Para cada fase del plan | `reference/fases.md` | — | — | `implement-checkpoint.mjs` |
| 5.1.1 Post-Task (orquestador) | `reference/fases.md` | — | — | — |
| 5.1.1a Pipeline State Update (Post-Phase) — v5.19.0 Mechanical Enforcement | `reference/fases.md` | — | — | `pipeline-phase-guard.mjs` |
| 5.1.1b Implementation Delta (Post-Phase) — v5.0 Spec-Code Sync (v5.32.0 update) | `reference/fases.md` | — | `aggregate_phase_outputs` · `write_implementation_status` | — |
| 5.2 Reglas por stack durante implementacion | `reference/fases.md` | — | — | — |
| 5.3 Commits parciales por fase | `reference/fases.md` | — | — | — |
| Paso 6: Integracion | `reference/fases.md` | — | — | — |
| 6.1 Registrar en DI / Routing / Config | `reference/fases.md` | — | — | — |
| 6.1b Registrar assets VEG (si hay imagenes generadas) | `reference/fases.md` | — | — | — |
| 6.2 Build final | `reference/fases.md` | — | — | — |
| 6.3 Commit de integracion | `reference/fases.md` | — | — | — |
| Paso 6.5: Verificación de pantallas (US-91 · UC-9102) | `reference/pruebas.md` | — | — | — |
| 6.5.0 Modo | `reference/pruebas.md` | — | — | `design-review-gate.mjs` |
| 6.5.1 Servir la pantalla | `reference/pruebas.md` | — | — | — |
| 6.5.2 Medir | `reference/pruebas.md` | — | — | `scripts/verify.mjs` · `verify-flutter.mjs` · `verify.mjs` |
| 6.5.3 El veredicto, solo con lo medido (UC-14903) | `reference/pruebas.md` | — | — | `checklist.mjs` · `scripts/checklist.mjs` · `scripts/verdict.mjs` · `verdict.mjs` |
| 6.5.4 Corregir lo medido (si el veredicto no es «Approve») | `reference/pruebas.md` | — | — | `scripts/verify.mjs` · `verify.mjs` |
| 6.5.5 Evidencia | `reference/pruebas.md` | — | `attach_evidence` · `mark_ac` | — |
| 6.5.6 Commit | `reference/pruebas.md` | — | — | — |
| Paso 7: QA y Validacion | `reference/pruebas.md` | — | — | `subagent-guard` |
| 7.1 Ejecutar tests | `reference/pruebas.md` | — | — | — |
| 7.2 Verificar coverage minimo | `reference/pruebas.md` | — | — | — |
| 7.3 Lint final | `reference/pruebas.md` | — | — | — |
| 7.4 Commit de tests | `reference/pruebas.md` | — | — | — |
| Paso 7.5: Acceptance Tests con Gherkin BDD (en esta misma sesión) | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.0 El contrato de cada criterio, antes de las pruebas (UC-12801) | `reference/aceptacion-y-ci.md` | — | `check_acceptance_contract` · `get_enforcement_policy` · `get_uc` | — |
| 7.5.1 Localizar PRD | `reference/aceptacion-y-ci.md` | — | `get_evidence` | — |
| 7.5.2 Generar archivos .feature | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.3 Generar step definitions | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.4 Instalar dependencias BDD (si no están) | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.5 Ejecutar tests | `reference/aceptacion-y-ci.md` | — | — | `contrato.mjs` · `datos-propios.mjs` · `paralelo.mjs` |
| 7.5.6 Recopilar evidencia | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.7 Generar HTML Evidence Report (Flutter y React OBLIGATORIO) | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.8 Generar PDF de evidencia | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.9 Adjuntar evidencia (si spec-driven) | `reference/aceptacion-y-ci.md` | — | `attach_evidence` | — |
| 7.5.10 Commit | `reference/aceptacion-y-ci.md` | — | — | — |
| 7.5.11 Commit comprobado (UC-11702) | `reference/aceptacion-y-ci.md` | — | — | — |
| Paso 7.6: Calidad en el CI local (sin AG-08) | `reference/aceptacion-y-ci.md` | — | — | `scripts/ci-local.sh` |
| Paso 7.7: El recibo de cada criterio es su prueba (sin AG-09b) | `reference/aceptacion-y-ci.md` | — | `check_acceptance_contract` | `implement-healing.mjs` |
| 7.7a Implementation Status — modo freeform (v5.0 Spec-Code Sync) | `reference/aceptacion-y-ci.md` | — | `aggregate_phase_outputs` · `write_implementation_status` | — |
| Paso 7.8: Design System Gate (US-49 · UC-4902 — BLOQUEANTE si hay tokens) | `reference/aceptacion-y-ci.md` | Sí | `complete_uc` · `get_visual_gap_report` · `move_uc` | `design-system-gate.mjs` |
| Paso 8: Crear Pull Request | `reference/cierre.md` | — | — | — |
| 8.1 Push de la rama | `reference/cierre.md` | — | — | — |
| 8.2 Generar resumen de PR | `reference/cierre.md` | — | — | — |
| 8.3 Crear PR | `reference/cierre.md` | — | — | `ci-local-pr-guard` · `scripts/ci-local.sh` |
| 8.4 Vincular con work item (si aplica) | `reference/cierre.md` | — | — | — |
| Paso 8.5: Merge Secuencial (Post-PR) | `reference/cierre.md` | — | — | — |
| 8.5.0 Validacion pre-merge (BLOQUEANTES) | `reference/cierre.md` | Sí | `get_uc` · `start_uc` | — |
| 8.5.1 Verificar condiciones de auto-merge | `reference/cierre.md` | — | — | `merge-guard` |
| 8.5.1a Verificar feedback abierto | `reference/cierre.md` | — | — | — |
| 8.5.1a Escribir Implementation Status en PRD (v5.0 Spec-Code Sync — v5.32.0 update) | `reference/cierre.md` | — | `aggregate_phase_outputs` · `get_implementation_status` · `update_uc` · `write_implementation_status` | `prd-locate.mjs` · `prd-sync-guard` |
| 8.5.1b Marcar criterios y pasar a revisión (antes de fusionar) | `reference/cierre.md` | — | `attach_evidence` · `check_plan_contract` · `get_uc` · `mark_ac` · `mark_ac_batch` · `move_uc` | `merge-guard` |
| 8.5.1c Aceptación de la persona antes de fusionar (UC-14903) | `reference/cierre.md` | — | `record_review_verdict` | `merge-guard` |
| 8.5.1d Pasada por riesgo al fusionar la historia (UC-14902) | `reference/cierre.md` | — | `get_uc` · `mark_ac` · `record_story_risk` · `story_risk_status` | `merge-guard` · `riesgo-historia.mjs` · `riesgo-patrones.mjs` · `subagent-launch-guard` |
| 8.5.2 Merge | `reference/cierre.md` | — | — | — |
| 8.5.3 Actualizar main | `reference/cierre.md` | — | — | — |
| 8.5.4 Actualizar work item (después de fusionar) | `reference/cierre.md` | — | `add_uc` · `complete_uc` · `get_uc` · `import_spec` · `move_uc` · `move_us` · `run_acceptance_check` · `start_uc` | — |
| 8.5.5 Siguiente UC/card | `reference/cierre.md` | — | `find_next_uc` · `get_epic` · `move_us` · `start_uc` | — |
| Output Final | `reference/cierre.md` | — | — | — |
| Self-Healing Protocol | `reference/self-healing.md` | — | — | — |
| Nivel 1: Auto-Fix (automático, sin preguntar) | `reference/self-healing.md` | — | — | — |
| Nivel 2: Diagnóstico + Fix (automático, 1 intento) | `reference/self-healing.md` | — | — | — |
| Nivel 3: Rollback parcial (automático, último recurso) | `reference/self-healing.md` | — | — | — |
| Nivel 4: Intervención humana (reportar y pausar) | `reference/self-healing.md` | — | — | — |
| Retry Budget | `reference/self-healing.md` | — | — | — |
| Logging | `reference/self-healing.md` | — | — | — |
| Error en generacion Stitch | `reference/self-healing.md` | — | — | — |
| Tests no alcanzan 85% coverage | `reference/self-healing.md` | — | — | — |
| Conflictos de merge | `reference/self-healing.md` | — | — | — |
| Checklist de Calidad | `reference/checklist.md` | — | — | — |
| Referencia Rapida | `reference/checklist.md` | — | — | — |
| Referencia MCP Trello (dev-engine-trello) | `reference/checklist.md` | — | `attach_evidence` · `complete_uc` · `find_next_uc` · `get_evidence` · `get_uc` · `get_us` · `list_uc` · `mark_ac_batch` · `move_uc` · `move_us` · `start_uc` | — |
