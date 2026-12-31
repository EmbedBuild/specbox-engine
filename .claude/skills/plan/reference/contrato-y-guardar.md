# /plan · Casos límite y guardar: Pasos 4.8 y 5

> Referencia de `/plan` (US-158 · UC-15803). Antes de guardar el plan. Texto movido sin cambios desde el
> `SKILL.md`; el orden de los pasos está en el núcleo.

## Paso 4.8: Pasada de casos límite (UC-14901)

Antes de guardar el plan, y en esta misma sesión (**sin subagentes**: ni `Agent` ni `Task`), haz una
pasada sobre la spec de cada UC. El objetivo es encontrar lo que la spec no decide, antes de la primera
línea de código, en vez de que lo devuelva una revisión al final. Se mide con `specbox ritmo`, que
debe dar 0 subagentes en la sesión del plan.

1. Lee `reference/casos-limite.md` (en esta skill). Tiene las siete clases, con qué buscar en cada una y
   las devoluciones reales de las que sale:
   1. Dobles clics y peticiones simultáneas
   2. Vacíos y límites
   3. Fechas y periodos
   4. Formatos reales de entrada
   5. Acentos y rutas
   6. Roles sin permiso o sin módulo
   7. Navegador
2. Para cada UC, lee su nombre, su descripción y sus criterios (`get_uc`). Recorre las siete clases y
   propone de 0 a 3 casos concretos por clase que los criterios no deciden. Si una clase no aplica,
   escribe «Ninguno» con el motivo.
3. Enséñale a la persona los casos de cada UC agrupados por clase, y pregúntale cuáles acepta
   (`decision_key` `edge_case_review`: siempre `ask`, en todos los niveles de autopilot). Usa
   `AskUserQuestion` con varias opciones por UC, o una lista numerada si son muchos. **El agente
   propone y la persona decide**: nunca rellenes la columna Decisión por tu cuenta.

   **Dentro de un bloque** (`/bloque`) no preguntes aquí: deja cada caso en «Propuesto», con su motivo y su escenario. La
   pregunta es la página del bloque, una vez para todas sus historias. Con el sí, `specbox bloque aprobado` los pasa a
   «Aceptado».

4. Escribe la tabla de cada UC en el plan, bajo `#### Casos límite · UC-XXXX`:

   | Caso | Clase | Decisión | Motivo | Escenario |
   |---|---|---|---|---|

   - Aceptado: el escenario de prueba que lo cubrirá, con el fichero entre comillas invertidas y el
     nombre (`` `e2e/acceptance/UC-XXXX.spec.ts` · dos envíos a la vez hacen uno ``). /implement lo
     escribe antes que el código, y contract-first-guard lo comprueba.
   - Rechazado: el motivo, obligatorio. Se queda en la tabla.
5. Si un caso aceptado cambia lo que la UC promete, propón a la persona un criterio nuevo (`add_ac`).
   El caso no se mete en el código sin criterio.

`check_plan_contract` (Paso 5.0) devuelve la tabla en `edge_cases`, y avisa de una UC sin tabla, de
una clase sin mirar, de una fila sin decidir, de un aceptado sin escenario y de un rechazado sin
motivo. No cambia `ok`: un plan anterior, sin tabla, sigue valiendo.

---

## Paso 5: Guardar Plan

### 5.0 Comprobar el contrato del plan (UC-12604)

Antes de guardar, llama a `check_plan_contract(plan_content=<el plan>, uc_criteria={"UC-XXX":
["AC-01", ...]}, default_uc="UC-XXX")` con los criterios de cada UC (de `get_uc`).

- `ok: true` → sigue.
- `uncovered` → añade esos criterios a la línea **Criterios:** de la fase que los implementa y repite.
- `incomplete_phases` → a esa fase le falta la línea **Criterios:** o **Ficheros:**: añádela y repite.
- `unattributed` → el plan cubre varias UC y esos criterios no dicen de cuál son: escribe la UC delante
  («UC-XXXX AC-01») y repite.
- Aviso de «Dependencias nuevas» → añade la sección (o «Ninguna»).
- `contract_tests_missing` (UC-14804) → esa fase toca un contrato de API (openapi, `.proto`, GraphQL
  o, con `impact={"api_globs": [...]}` de `specbox.impact`, el cliente de la API del proyecto) y su
  línea **Ficheros:** no lleva la prueba de contrato. Añádela: una prueba de la e2e con «contrato» en
  su nombre (`e2e/contrato-pedidos.spec.ts`) que pide la respuesta a la API y la base locales y la
  compara con la simulación del cliente con `e2e/specbox/contrato.mjs`. Es un aviso: no cambia `ok`.
- `edge_cases` (UC-14901) → la pasada del Paso 4.8. Con `edge_cases.ok: false`, completa lo que dicen
  sus avisos antes de entregar: `missing` (UC sin tabla), `classes_missing` (una clase sin mirar: sus
  casos o «Ninguno»), `incomplete` (sin decidir, aceptado sin escenario, rechazado sin motivo o clase
  desconocida) y `unattributed` (una tabla sin su UC en un plan de varias). Es un aviso: no cambia `ok`.

Una fase con pruebas e2e de navegador cuenta con los módulos que instala `npx specbox e2e instalar`
en `<carpeta del playwright.config>/e2e/specbox/`: sensores de pantalla, datos propios por prueba,
paralelo e informe de inestables. Un proyecto sin e2e de navegador no los recibe: el plan no los cita.

Las líneas que van dentro de un bloque de código son ejemplos y no cuentan. Los ficheros se escriben
separados por comas (o entre comillas invertidas, o en una lista debajo de **Ficheros:**); un rango
de criterios («AC-01 a AC-04») cubre todos los de en medio.

Un plan sin las líneas (`contract_version: 0`) no se entrega: la plantilla de `reference/plantilla-del-plan.md` las lleva.

1. Crear archivo: `doc/plans/[nombre]_plan.md`
2. Si no existe `doc/plans/`: crearlo
3. Confirmar al usuario

---
