---
name: autopilot-implement
description: >
  Autonomous implementation from a plan file. Creates feature branch,
  implements all phases, generates Stitch designs if needed, converts
  designs to code, runs QA validation, and creates GitHub PR.
  Use when the user says "implement plan", "execute plan", "autopilot",
  or references implementing a previously created plan.
disable-model-invocation: true
---

# /implement (Global)

Autopilot de implementacion: lee un plan, crea rama, ejecuta todas las fases, genera diseños si aplica, valida con QA, commitea y crea PR.

## Cómo se lee esta skill (US-158 · UC-15802)

Este fichero es el núcleo: el orden de los pasos y las reglas que no se pierden. El detalle de cada paso está en
`reference/`, en la carpeta de esta skill (la «Base directory» que da Claude Code al invocarla).

- **Al llegar a un paso, lee su referencia antes de actuar**: la sección de ese paso, no el fichero entero si es largo.
  No hace falta leerlas todas al empezar.
- **Las de diseño solo con pantallas.** Una UC sin pantallas ni VEG no lee la referencia de diseño ni el Paso 6.5.
- **Tras una compactación**, vuelve a leer este núcleo y la referencia del paso en el que estabas:
  `.quality/evidence/{feature}/checkpoint.json` y `pipeline_state.json` dicen cuál.

## Uso

```
/implement [plan]
```

**Origenes soportados:**
- `US-XX` → User Story de Trello (ejecuta todos los UCs en secuencia)
- `UC-XXX` → Use Case individual de Trello
- `nombre_del_plan` → Busca `doc/plans/{nombre}_plan.md`
- `doc/plans/mi_plan.md` → Path directo al archivo del plan
- Sin argumento → Lista planes disponibles en `doc/plans/` y pregunta cual ejecutar

---

## Orden de los pasos

<!-- orden-de-pasos -->
| Paso | Qué hace | Cuándo | Lee al llegar |
|---|---|---|---|
| Estado | Working set y checkpoint: retomar una ejecución cortada | Al empezar | `reference/preparacion.md` |
| Paso 0.0 | Política de autopilot: qué decide solo, qué pregunta y qué aplaza | Siempre | `reference/preparacion.md` |
| Paso 0 | Plan, stack, `pipeline_state.json`, `execution_context.json`, triaje previo (0.4c), contrato del plan (0.4d), pre-vuelo y guardia de main | Siempre, antes de la rama | `reference/preparacion.md` |
| Paso 0 · diseño | Puertas de identidad visual (0.5c.vs) y de diseños de Stitch (0.5d, 0.5d.1) | Con pantallas, antes de la rama | `reference/diseno.md` |
| Paso 1 | Crear la rama `feature/` | Siempre | `reference/preparacion.md` |
| Paso 3 | Generar en Stitch los diseños que faltan | Con pantallas sin HTML | `reference/diseno.md` |
| Paso 3.5 | Imágenes del VEG, con aviso de coste | Con VEG y prompts de imagen | `reference/diseno.md` |
| Paso 3.6 | Contrato y pruebas de cada criterio, en su propio commit y selladas, antes del primer código | Siempre | `reference/examen.md` |
| Paso 4 | Design-to-code desde los candidatos, con los valores del sistema | Con diseños | `reference/diseno.md` |
| Paso 2 | Orquestación: cada fase en un subagente `specbox-fase` | Antes de lanzar fases | `reference/fases.md` |
| Execution Strategy | Presupuesto de contexto y plantilla del encargo de fase | Antes de lanzar fases | `reference/fases.md` |
| Paso 5 | Ejecutar las fases: delegación, post-fase, deltas y commits | Siempre | `reference/fases.md` |
| Paso 6 | Integración: DI, rutas, build y commit | Siempre | `reference/fases.md` |
| Paso 6.5 | Verificación medida de cada pantalla | Con pantallas | `reference/pruebas.md` |
| Paso 7 | QA: pruebas, cobertura y lint | Siempre | `reference/pruebas.md` |
| Paso 7.5 | Ejecutar las pruebas de aceptación y recoger su evidencia | Siempre | `reference/aceptacion-y-ci.md` |
| Paso 7.6 | CI local en la sesión principal; con un equipo autorizado, `specbox recibo` | Siempre | `reference/aceptacion-y-ci.md` |
| Paso 7.7 | El recibo de cada criterio es su prueba | Siempre | `reference/aceptacion-y-ci.md` |
| Paso 7.8 | Puerta del sistema de diseño | Con tokens del sistema | `reference/aceptacion-y-ci.md` |
| Paso 8 | Push y PR | Siempre | `reference/cierre.md` |
| Paso 8.5 | Antes de fusionar (recibos, revisión, aceptación de la persona, riesgo de la historia), fusión, tablero y siguiente UC | Siempre | `reference/cierre.md` |
| Riesgo de la historia | Encargo del subagente `specbox-riesgo` (8.5.1d) | Al fusionar la última UC de la historia | `reference/encargo-riesgo.md` |
| Output Final | Resumen de la ejecución | Al terminar | `reference/cierre.md` |
| Self-Healing | Niveles de recuperación y presupuesto de reintentos | Si falla una fase, el lint, las pruebas o el CI | `reference/self-healing.md` |
| Checklist | Checklist de calidad y referencia rápida de tools | Antes de dar la UC por cerrada | `reference/checklist.md` |
| Correspondencia | Dónde está ahora cada paso y cada comprobación de la versión 6.58.2 | Al buscar algo de antes | `reference/correspondencia.md` |
<!-- /orden-de-pasos -->

Los pasos de diseño (3, 3.5 y 4) y el de las pruebas (3.6) van antes de las fases, y el Paso 2 dice cómo se lanzan: por
eso la tabla los pone en el orden en que se leen, no en el de su número.

## Reglas que no se pierden tras compactar

1. **Nunca en main.** El código va en la rama `feature/` del Paso 1. En main lo detienen `spec-guard.mjs` y
   `commit-spec-guard.mjs`; antes de cada fase se comprueba la rama (guardia del Paso 0, 0.5b).
2. **Sin triaje no hay rama.** `analyze_preflight_decisions` (0.4c) va antes de `start_uc` y de la rama; si no responde,
   /implement para y lo dice. Las decisiones de la persona se resuelven entonces, no a mitad de las fases.
3. **UC activa.** `start_uc` deja `.quality/active_uc.json`, que leen los hooks. Si responde `AC_NOT_APPROVED`,
   `AC_QUALITY_BELOW_THRESHOLD` o `PENDING_DECISIONS`, para y pide a la persona lo que falta: el autopilot no aprueba
   criterios en ningún nivel.
4. **Pruebas primero** (Paso 3.6). El contrato, las pruebas de los criterios y los casos límite aceptados
   (`check_plan_contract` → `edge_cases`) se escriben, se confirman y, en native, se sellan antes que el código, y fallan
   antes de él. Después no se cambian para que pase el código.
5. **Cada fase, en un subagente `specbox-fase`**, que prueba solo lo que toca (lint, compilación y las pruebas de sus
   ficheros). El CI local, la mutación, las e2e y la aceptación son de la sesión principal. Sin revisores en cadena.
6. **CI local en verde antes de la PR**, en la sesión principal (`bash scripts/ci-local.sh` o el `ci:local` del
   proyecto). Con un equipo autorizado, en su lugar `specbox recibo UC-XXX` (7.6): el mismo CI, que además marca los
   criterios que pasan. Nunca se fusiona en rojo ni con el CI de otro commit.
7. **El recibo de cada criterio es el resultado de su prueba** (`mark_ac_batch`), con su commit, su fase y sus ficheros.
   Un criterio sin prueba que pase no se marca, y los que firmó `specbox recibo` no se marcan a mano.
8. **Fuera de «agresivo», acepta una persona en el panel antes de fusionar.** El autopilot no la da por hecha. Si el
   examen cambió desde su sello (8.5.1b.5) o hay criterios declarados por el agente (8.5.1c), hace falta en cualquier nivel.
9. **El tablero, al día en cada transición**: `start_uc`, `mark_ac_batch`, `move_uc(…, "review")`, la fusión y
   `complete_uc` con los ficheros de la PR.
10. **Inviolables del autopilot**: el coste de imágenes por encima del presupuesto, el push a main y las acciones
    destructivas nunca se confirman solas.
11. **Checkpoint tras cada fase** (`node .claude/hooks/implement-checkpoint.mjs {feature} {N} {fase}`) y
    `pipeline_state.json` al día: es lo que permite retomar.
12. **Parar solo con motivo** (medida `stop_reason`). Hasta acabar lo que lanzó la persona, el turno solo termina por uno
    de estos seis motivos: «criterios por aprobar», «UC por aceptar», «decisión de producto», «algo irreversible», «solo lo
    puede hacer la persona» o «bloqueo». Se dice en la última línea del mensaje:

    ```text
    Te espero: <motivo> · UC-XXXX · <lo que necesitas>
    ```

    Con cualquier otra duda, sigue con la opción recomendada y publícala con `publish_decision` (Paso 0.0). Cuándo vale cada
    motivo está en `rules/GLOBAL_RULES.md`, «Cuándo se para una sesión».
