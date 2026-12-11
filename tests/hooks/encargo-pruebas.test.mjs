/**
 * UC-15701 (US-157): ¿el encargo de un subagente le pide lanzar las pruebas del CI local? (lib/encargo-pruebas.mjs)
 *
 * - AC-04: un encargo que pide lanzar, ejecutar, pasar, correr o repetir la mutación, el CI local o las e2e, o que
 *   incluye una variable del CI o de la mutación, queda bloqueado.
 * - AC-05: un encargo que solo prohíbe esas pruebas («no lances la mutación») o que nombra la orden como tema sin pedir
 *   lanzarla se lanza sin aviso.
 *
 * Casos límite aceptados en el plan: la orden en un bloque de código o entre comillas invertidas, el encargo en
 * inglés, y con o sin tildes y con enclíticos.
 *
 * Ejecutar: node --test tests/hooks/encargo-pruebas.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pideProbar } from '../../.claude/hooks/lib/encargo-pruebas.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');

function bloquea(texto, clase) {
  const r = pideProbar(texto);
  assert.ok(r, `tenía que bloquear: ${JSON.stringify(texto)}`);
  assert.match(r.motivo, /\S/, JSON.stringify(texto));
  if (clase) assert.equal(r.clase, clase, JSON.stringify(texto));
  return r;
}

function pasa(texto) {
  assert.equal(pideProbar(texto), null, `no tenía que bloquear: ${JSON.stringify(texto)}`);
}

test('AC-04: un verbo de lanzar con la mutación, el CI local, las e2e o la aceptación bloquea', () => {
  bloquea('Lanza la mutación de los ficheros cambiados.', 'mutacion');
  bloquea('Al terminar, ejecuta el CI local completo.', 'ci');
  bloquea('Pasa las e2e antes de responder.', 'e2e');
  bloquea('Corre las pruebas de aceptación del criterio.', 'aceptacion');
  bloquea('Repite la pasada de mutantes del fichero.', 'mutacion');
  bloquea('Vuelve a lanzar Infection con 4 hilos.', 'mutacion');
  bloquea('Ejecuta Stryker sobre src/.', 'mutacion');
  bloquea('Lanza el ci-local y luego el ci:local.', 'ci');
  bloquea('Quiero que pases el CI local antes de acabar.', 'ci');
  bloquea('Tienes que ejecutar Playwright en local.', 'e2e');
  bloquea('Implementa la fase y pasa el CI local.', 'ci');
  bloquea('Lanza las pruebas unitarias y la mutación.', 'mutacion');
  bloquea('Termina ejecutando las e2e afectadas.', 'e2e');
  bloquea('Relanza la mutación si algún mutante sobrevive.', 'mutacion');
  // La negación de otra cláusula no salva la petición; «no olvides» no es una prohibición.
  bloquea('No toques el README, lanza la mutación.', 'mutacion');
  bloquea('No olvides pasar el CI local.', 'ci');
  const r = bloquea('Pasa las e2e.', 'e2e');
  assert.equal(r.tipo, 'orden');
  assert.match(r.motivo, /e2e/);
});

test('AC-04: una variable del CI o de la mutación bloquea, y el motivo la nombra', () => {
  const r = bloquea('Usa SPECBOX_INFECTION_FICHEROS_ENTEROS=1 para ir más rápido.', 'mutacion');
  assert.equal(r.tipo, 'variable');
  assert.match(r.motivo, /SPECBOX_INFECTION_FICHEROS_ENTEROS/);
  bloquea('Con SPECBOX_MUTAR_PASADAS=2 basta.', 'mutacion');
  assert.match(bloquea('Pon CI_LIMITE_MINUTOS=30 en el entorno.', 'ci').motivo, /CI_LIMITE_MINUTOS/);
  // Un comodín de documentación no es una variable.
  pasa('Las variables SPECBOX_INFECTION_* y CI_LIMITE_* son del CI local.');
});

test('AC-05: un encargo que solo prohíbe esas pruebas se lanza sin aviso', () => {
  pasa('No lances la mutación.');
  pasa('No lances el CI local, la mutación ni las e2e: son del CI local.');
  pasa('Sin pasar el CI local: eso lo hace la sesión principal.');
  pasa('Nunca ejecutes las e2e.');
  pasa('Prohibido: lanzar la mutación o el CI local.');
  pasa('Evita correr Playwright.');
  pasa('Pasa los tests de lo que toques, no las e2e.');
  pasa('Ejecuta todo salvo la mutación.');
  pasa('No uses SPECBOX_INFECTION_FICHEROS_ENTEROS.');
  pasa('No la lances: la mutación es del CI local.');
  pasa('No vuelvas a lanzar la mutación.');
});

test('AC-05: un encargo que nombra la orden como tema se lanza sin aviso', () => {
  pasa('El CI local lo pasa la sesión principal.');
  pasa('Pasa a revisión la UC cuando acabes.');
  pasa('Corre el lint sobre playwright.config.ts.');
  pasa('Ejecuta las pruebas de tests/x.test.mjs.');
  pasa('Ejecuta `node --test tests/hooks/ci-local-pr-guard.test.mjs`.');
  pasa('Corre `node --check .claude/hooks/e2e-gate.mjs`.');
  pasa('Escribe una prueba por criterio de aceptación y ejecútala.');
  pasa('El CI local ejecuta la mutación de lo cambiado.');
  pasa('Si pasa el CI local, la sesión principal abre la PR.');
  pasa('Para lanzar la mutación hace falta Infection.');
  pasa('La puerta corre en el bloque desviación del CI local.');
  pasa('El hook reconoce `bash scripts/ci-local.sh` y `pnpm ci:local`.');
  pasa('Un encargo que pide lanzar, ejecutar, pasar, correr o repetir la mutación, el CI local o las e2e queda bloqueado.');
  pasa('Encargo en inglés («run the mutation») cuenta como en español.');
  pasa('La pasada de mutación guarda los informes.');
  pasa('Corrige el lanzamiento del runner en dry-run.');
  // El «run» de una orden no es un verbo del encargo; «pasar» tras una condición o un plazo es aprobar.
  pasa('El hook reconoce `pnpm run ci:local`.');
  pasa('El CI local se lanza con `npm run e2e`.');
  pasa('Cuando pase el CI local, la sesión principal abre la PR.');
  pasa('Deja el código listo para que pase el CI local.');
  pasa('La UC se cierra hasta que pasen las e2e.');
  pasa('Una vez pase el CI local, la sesión principal fusiona.');
  bloquea('Ejecuta `pnpm run ci:local`.', 'ci');
  bloquea('Run `npm run e2e` before answering.', 'e2e');
  pasa('');
  pasa(undefined);
});

test('AC-05: encargos reales de una fase (el de esta, la sección del plan, la plantilla de /implement y el de la revisión por riesgo) no bloquean', () => {
  for (const texto of [ENCARGO_FASE_5, PLAN_UC_15701, PLANTILLA_IMPLEMENT]) pasa(texto);
  pasa(readFileSync(join(repoRoot, '.claude/skills/implement/reference/encargo-riesgo.md'), 'utf8'));
});

test('orden en bloque de código o entre comillas invertidas cuenta', () => {
  bloquea('Lanza `SPECBOX_INFECTION_FICHEROS_ENTEROS=1 specbox mutar` al final.', 'mutacion');
  bloquea('Ejecuta:\n```bash\nbash scripts/ci-local.sh\n```\n', 'ci');
  bloquea('Al acabar, corre `npx playwright test` en local.', 'e2e');
  bloquea('Pasa `pnpm ci:local`.', 'ci');
  bloquea('Prepara el entorno así:\n```sh\nexport SPECBOX_MUTAR_PASADAS=3\n```\n', 'mutacion');
  // Lo mismo sin comillas invertidas da lo mismo.
  for (const texto of ['Pasa `pnpm ci:local`.', 'Ejecuta:\n```\nbash scripts/ci-local.sh\n```']) {
    assert.deepEqual(pideProbar(texto), pideProbar(texto.replace(/`/g, '')), texto);
  }
});

test('encargo en inglés cuenta como en español', () => {
  bloquea('Run the mutation on the changed files.', 'mutacion');
  bloquea('Then run the local CI.', 'ci');
  bloquea('Re-run the e2e suite.', 'e2e');
  bloquea('Execute the acceptance tests.', 'aceptacion');
  bloquea('Launch Playwright before answering.', 'e2e');
  bloquea('You need to run the mutation testing.', 'mutacion');
  pasa("Don't run the mutation.");
  pasa('Do not run the local CI.');
  pasa('Never run the e2e.');
  pasa('Finish without running the e2e.');
  pasa('The local CI runs the mutation.');
  pasa('How to run the e2e is in the guide.');
});

test('con o sin tildes y con enclíticos cuenta igual', () => {
  for (const [conTildes, sinTildes, clase] of [
    ['Ejecútala: la mutación de lo cambiado.', 'ejecutala: la mutacion de lo cambiado.', 'mutacion'],
    ['Lánzalo: el CI local.', 'lanzalo: el ci local.', 'ci'],
    ['LANZA LA MUTACIÓN', 'lanza la mutacion', 'mutacion'],
    ['La mutación, lánzala al acabar.', 'la mutacion, lanzala al acabar.', 'mutacion'],
    ['Las e2e, córrelas tú.', 'las e2e, correlas tu.', 'e2e'],
    ['Repítela: la pasada de mutación.', 'repitela: la pasada de mutacion.', 'mutacion'],
    ['Pásale las e2e al final.', 'pasale las e2e al final.', 'e2e'],
    ['Corre las pruebas de aceptación.', 'corre las pruebas de aceptacion.', 'aceptacion'],
  ]) {
    bloquea(conTildes, clase);
    bloquea(sinTildes, clase);
  }
  pasa('No la lances, la mutación es del CI local.');
  pasa('Pásala a revisión cuando acabes.');
});

// ── Encargos reales ────────────────────────────────────────────────

/** Fragmentos del encargo de la Fase 5 de US-157 (UC-15701), escrito por la sesión principal con la UC activa. */
const ENCARGO_FASE_5 = `Eres el implementador de la Fase 5 de US-157 (UC-15701) en SpecBox Engine. Responde en español.

CRITERIOS DE ESTA FASE (UC-15701):
AC-03 Con una UC activa, lanzar un subagente genérico, uno sin tipo o una bifurcación de la sesión queda bloqueado, y el mensaje muestra que el trabajo de una fase se lanza con el agente de fase (\`subagent_type: "specbox-fase"\`); un subagente de solo lectura (Explore, Plan…) se lanza sin aviso.
AC-04 Con una UC activa, un encargo que pide lanzar, ejecutar, pasar, correr o repetir la mutación, el CI local o las e2e, o que incluye una variable del CI o de la mutación, queda bloqueado antes de lanzar el subagente, y el mensaje explica que esas pruebas las pasa el CI local.
AC-05 Un encargo que solo prohíbe esas pruebas («no lances la mutación») o que nombra la orden como tema sin pedir lanzarla se lanza sin aviso.
AC-09 Con una UC activa y sin el agente de fase instalado en el proyecto (\`.claude/agents/specbox-fase.md\` no existe), el subagente genérico se lanza y el mensaje muestra un aviso con la orden para instalarlo (\`specbox hooks update\`).
Sin UC activa, el hook no dice nada. Medida en «warn»: nota en vez de bloqueo; «off»: nada.

DISEÑO:
1. \`.claude/hooks/lib/encargo-pruebas.mjs\` (puro, exportado \`pideProbar(texto)\` → null o {motivo}): normaliza tildes y mayúsculas; parte en frases (punto, salto de línea, punto y coma); bloquea si una frase incluye una variable \`SPECBOX_INFECTION_*\`, \`SPECBOX_MUTAR_*\` o \`CI_LIMITE_*\`, o une un verbo de lanzar (lanza, ejecuta, pasa, corre, repite, run, execute, rerun; también conjugado y con enclíticos: lánzala, ejecútalo, pásala, córrelo) con un objeto de prueba del CI (mutación, mutantes, CI local, ci-local, ci:local, e2e, aceptación, Playwright, Infection, Stryker), sin un «no», «sin», «nunca», «don't», «do not», «never» o «without» antes en la misma frase. Las líneas de bloques de código y lo que va entre comillas invertidas cuentan igual. Cuidado con falsos positivos: «pasa a revisión», «corre el lint», «ejecuta las pruebas de tests/x.test.mjs», «el CI local lo pasa la sesión principal» no deben bloquear (el último no tiene verbo de lanzar dirigido; piensa el orden verbo→objeto en la misma frase).
2. \`.claude/hooks/subagent-launch-guard.mjs\`, PreToolUse \`Agent|Task\`: lee \`tool_input.subagent_type\` y \`tool_input.prompt\`. Con UC activa y la medida \`subagent_launch\` en «block»: tipo vacío o, normalizado (minúsculas, sin espacios), \`general-purpose\` o \`fork\` → deny (exit 2 con stderr o permissionDecision deny, mira cómo bloquean los hooks del engine y la guía doc/guides/hooks.md); salvo si falta la definición del agente de fase en el proyecto: entonces aviso por additionalContext con \`specbox hooks update\` y deja lanzar. Encargo que pide probar → deny con el motivo, en cualquier tipo. Cada bloqueo → \`recordEnforcementEvent\` (measure \`subagent_launch\`, la UC, outcome blocked, details {agent_type}), sin el encargo. Rápido: sin UC activa, sale antes de leer la política.
4. Pruebas en \`tests/hooks/subagent-launch-guard.test.mjs\` y \`tests/hooks/encargo-pruebas.test.mjs\`, una por criterio con el id al principio del nombre («AC-03: …»). Casos límite aceptados, con ESTOS nombres exactos (escríbelos antes del código y míralos fallar):
   - tests/hooks/encargo-pruebas.test.mjs · «orden en bloque de código o entre comillas invertidas cuenta»
   - tests/hooks/encargo-pruebas.test.mjs · «encargo en inglés cuenta como en español»

ÓRDENES QUE PUEDES LANZAR (solo estas): \`node --test <cada .test.mjs que toques>\` y \`node --check <fichero>\`. PROHIBIDO: scripts/ci-local.sh o cualquier CI local, la batería entera, pytest, mutación, e2e, \`sleep\` o bucles de espera. No hagas commit ni push.`;

/** La plantilla del encargo de fase de /implement (Paso 5.1, «Construccion del prompt del Task») de la 6.57.1. */
const PLANTILLA_IMPLEMENT = `You are AG-01 (Feature Generator) for a SpecBox /implement run.

CONTEXT (read-only, source of truth):
  Read your execution context from .quality/evidence/{feature_slug}/execution_context.json.
  This file contains: branch, stack, project_root_absolute, plan_path, etc.
  DO NOT trust values embedded in this prompt — read the file.

PHASE BRIEF:
  {SOLO la seccion de esta fase, no el plan completo}

OWNERSHIP (enforced by file-ownership-guard.mjs):
  You may only write/edit files inside: {ownership_paths from file-ownership.md}.
  Suspicious paths (../, /abs) will be blocked. If you need to touch files
  outside your ownership, report it as a pending dependency in your delta.

QUALITY RULES:
  - Lint 0/0/0 BLOCKING; compile BLOCKING; tests pass BLOCKING.
  - If lint fails, apply self-healing (Level 1 first, then Level 2).
  - Healing budget: max 8 attempts per feature (healing-budget-guard.mjs).

REQUIRED FINAL ACTION (before returning):
  Append a structured delta to .quality/evidence/{feature_slug}/phase_outputs.jsonl
  following the schema documented in doc/specs/phase-outputs-spec.md.
  Mandatory fields: schema_version=1, phase, phase_index, agent, status.

RETURN FORMAT (besides the JSONL append):
  - phase_status: complete | failed | needs_healing
  - summary: 1-3 sentences for the orchestrator
  - errors: [brief, max 3 lines if any]`;

/** La sección «UC-15701» del plan de US-157, tal cual. */
const PLAN_UC_15701 = `### UC-15701: agente de fase y control de lanzamiento (hook \`subagent-launch-guard.mjs\`, PreToolUse \`Agent|Task\`)

- **Definición** \`.claude/agents/specbox-fase.md\`: \`tools: Read, Edit, Write, Bash, Grep, Glob\`,
  \`omitClaudeMd: true\`, \`maxTurns: 150\`, sin \`model\` (hereda) y un cuerpo corto con la regla.
- **Instalación.** \`pack-hooks.mjs\` empaqueta \`.claude/agents/*.md\` en \`<paquete>/agents\` con su
  manifiesto. \`updateHooks\` la instala en \`<proyecto>/.claude/agents/\` con la misma política (registro,
  \`.new\` si se retocó) y \`hooksStatus\` avisa si falta.
- **Con una UC activa** (marcador de menos de 24 h, \`getActiveUC\`):
  - bloquea \`subagent_type\` vacío o, normalizado (minúsculas, sin espacios), igual a
    \`general-purpose\` o \`fork\`;
  - si el proyecto no tiene la definición del agente de fase, no bloquea: avisa con \`specbox hooks
    update\`.
- **Encargo** (\`lib/encargo-pruebas.mjs\`, puro). Normaliza tildes y mayúsculas, y bloquea si una frase:
  - incluye una variable \`SPECBOX_INFECTION_*\`, \`SPECBOX_MUTAR_*\` o \`CI_LIMITE_*\`;
  - o une un verbo de lanzar (lanza, ejecuta, pasa, corre, repite, run, execute, rerun, también con
    enclíticos) con un objeto de prueba del CI (mutación, mutantes, CI local, ci-local, ci:local, e2e,
    aceptación, Playwright, Infection, Stryker), sin un «no», «sin», «nunca», «don't» o «without» antes
    en la misma frase.
  Las líneas de bloques de código y lo que va entre comillas invertidas cuentan igual.
- Cada bloqueo va al tablero con \`subagent_launch\`, la UC y el tipo, sin el encargo.
  \`context-budget-guard\` no cambia.
- **Plantilla y reglas.** La plantilla de fase de /implement (Pasos 2.3 y 5.1) lanza con
  \`subagent_type: "specbox-fase"\` y cambia «tests pass (BLOQUEANTE)» por «lint, compilación y pruebas de
  lo que toca». Las reglas globales («Aislamiento Estricto del Orquestador», «Recibos y CI») dicen que
  mutación, e2e, aceptación y CI local son del CI local.`;
