#!/usr/bin/env node
/**
 * contract-first-guard.mjs — PreToolUse de Write/Edit: el contrato antes de las pruebas (UC-12801).
 *
 * La medida `contract_first` de EP-20. Antes de escribir en una carpeta de pruebas de aceptación
 * (`tests/acceptance/`, `test/acceptance/`, `e2e/acceptance/`, `.maestro/`) con una UC activa,
 * comprueba que la UC tiene su contrato completo: `.quality/evidence/<feature>/acceptance/contract.json`
 * con pre, post y undefined para cada criterio del marcador (las mismas reglas que la tool
 * check_acceptance_contract, lib/contract-first.mjs). Si falta: en «warn» (por defecto) avisa y deja
 * escribir; en «block» detiene la escritura (exit 2) y dice qué falta y cómo seguir; el bloqueo y su
 * corrección van al tablero. Ignora las UC de /fix (marcadas sin PRD: su prueba va en la carpeta
 * normal); en «block», una UC anterior a la regla solo recibe la nota. Sin tablero, sin UC activa o
 * con la medida en «off», no hace nada. e2e-gate aplica la misma medida al hacer commit.
 *
 * UC-14901: antes de escribir código (no pruebas, documentación ni estado), los casos límite que la
 * persona aceptó en el plan tienen que tener su escenario escrito: el fichero y el nombre que trae
 * `edge_cases.accepted` del plan_contract.json de la feature (Paso 0.4d de /implement). Misma medida
 * y mismos modos. Sin casos aceptados, o con todos sus escenarios, sale sin leer la política.
 *
 * UC-17301: en ese mismo momento, cada criterio de prueba automática (`ac_verification` del marcador,
 * lo deja uc-state-marker; sin declarar cuenta como automático) tiene que tener una prueba de la UC que
 * cite una de sus postcondiciones. Lo que falte sale junto con los casos límite, en un solo aviso o un
 * solo bloqueo. Los criterios que se comprueban a mano, leyendo o midiendo no paran nada: salen como
 * «sin prueba automática», una vez por sesión. Una UC empezada con los hooks de antes sigue como estaba.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { readHookInput, readJsonFile } from './lib/utils.mjs';
import { getProjectConfig } from './lib/config.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { leerPolitica, modoDe } from './lib/enforcement-policy.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from './lib/enforcement-events.mjs';
import { huella, primeraVez } from './lib/aviso-una-vez.mjs';
import {
  ACCEPTANCE_PATH, MEASURE, acceptedEdgeCases, contractProblem, criteriaWithoutTest, expectedContractPath, howToFollow,
  isCodePath, measuredUc, missingScenarios,
} from './lib/contract-first.mjs';

const { toolInput, cwd, payload } = readHookInput();
const target = String(toolInput.file_path || '');
if (!target) process.exit(0);

const root = (() => {
  try {
    return execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000,
    }).trim() || cwd;
  } catch {
    return cwd;
  }
})();
/** La ruta real (enlaces resueltos) de algo que puede no existir aún: /var y /private/var en macOS. */
function real(path) {
  let cur = path;
  const rest = [];
  while (!existsSync(cur)) {
    rest.unshift(basename(cur));
    const up = dirname(cur);
    if (up === cur) return path;
    cur = up;
  }
  try {
    return join(realpathSync(cur), ...rest);
  } catch {
    return path;
  }
}
// La ruta dentro del repositorio, tal cual y con los enlaces resueltos: una carpeta de aceptación que
// es un enlace simbólico (tests/acceptance -> ../qa/acc) también cuenta.
const abs = isAbsolute(target) ? target : resolve(cwd, target);
const rels = [];
for (const r of new Set([root, real(root)])) {
  for (const a of new Set([abs, real(abs), `/private${abs}`])) {
    const candidate = relative(r, a).split('\\').join('/');
    if (candidate && !candidate.startsWith('..') && !isAbsolute(candidate)) rels.push(candidate);
  }
}
const rel = rels.find((candidate) => ACCEPTANCE_PATH.test(candidate));
if (!rel) {
  const code = rels.find((candidate) => isCodePath(candidate));
  if (code) await testsBeforeCode(code);
  process.exit(0);
}

/** El código espera a los escenarios de los casos límite (UC-14901) y a las pruebas de los criterios (UC-17301). */
async function testsBeforeCode(codeRel) {
  process.chdir(root);
  const marker = readJsonFile('.quality/active_uc.json');
  if (!measuredUc(marker)) return;
  const uc = marker.uc_id;
  const cases = acceptedEdgeCases(root, marker);
  if (!cases.length && !marker.ac_verification) return;
  const config = getProjectConfig();
  if (!config.isSpecDriven) return;
  const scenarios = missingScenarios(root, cases);
  const criteria = criteriaWithoutTest(root, marker); // null: git no responde y no se sabe
  const untested = criteria?.missing ?? [];
  const manual = criteria?.manual.length
    ? [`Sin prueba automática: ${criteria.manual.join(', ')}. No paran el código: su recibo dice cómo se comprobaron.`]
    : [];
  if (!scenarios.length && !untested.length) {
    if (!criteria) return;
    await recordCorrectionIfBlocked({ root, config, measure: MEASURE, ucId: uc, by: 'contract-first-guard' });
    // La marca va antes que la política: así solo se lee una vez por sesión y no en cada escritura.
    if (!manual.length || !primeraVez(payload.session_id, `sin-prueba-${uc}-${huella(manual[0])}`, root)) return;
    if ((await modeOf(config)) === 'off') return;
    noteWith('PreToolUse', `PRUEBAS PRIMERO: ${uc} tiene criterios que no llevan prueba automática (aviso)`, manual);
  }
  const mode = await modeOf(config);
  if (mode === 'off') return;
  const predates = Array.isArray(marker.predates_rule) && marker.predates_rule.includes(MEASURE);
  const { title, block, note, key } = untested.length
    ? untestedMessage({ marker, untested, scenarios, manual })
    : scenariosMessage({ marker, scenarios, manual });
  if (mode === 'block' && !predates) {
    await recordEnforcementEvent({ root, config, measure: MEASURE, ucId: uc, outcome: 'blocked', by: 'contract-first-guard' });
    blockWith(title, [`SpecBox detuvo la escritura de ${codeRel} por la medida ${MEASURE}. ${block[0]}`, ...block.slice(1)]);
  }
  // UC-15806 (K-06): the notice, once per UC, session and list of what is missing, in five lines at most.
  if (!primeraVez(payload.session_id, key, root)) return;
  const why = predates ? `Medida ${MEASURE} en «block», pero ${uc} es anterior a la regla` : `Medida ${MEASURE} en «warn»`;
  noteWith('PreToolUse', `${title} (aviso)`, [`${why}: la escritura sigue. ${note[0]}`, ...note.slice(1)]);
}

/** El modo de la medida en el tablero del proyecto. */
async function modeOf(config) {
  const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot });
  return modoDe(politica, MEASURE);
}

/** UC-14901: solo faltan escenarios de casos límite. La primera línea sigue a la frase de la medida. */
function scenariosMessage({ marker, scenarios, manual }) {
  const reason = `Faltan los escenarios de ${scenarios.length} casos límite aceptados en el plan de ${marker.uc_id}`;
  return {
    title: 'CASOS LÍMITE: los escenarios aceptados van antes del código',
    key: `casos-limite-${marker.uc_id}-${huella(scenarios.join('\n'))}`,
    block: [
      `${reason}:`,
      ...scenarios.map((m) => `- ${m}`),
      ...scenariosHow().map((h) => `Cómo seguir: ${h}`),
      ...manual,
    ],
    note: [
      `${reason}; el primero: ${scenarios[0]}.`,
      'La lista está en edge_cases.accepted de plan_contract.json (Paso 0.4d de /implement): escríbelos antes del código, y que fallen antes del arreglo.',
      'Si un caso ya no aplica, la persona lo rechaza en el plan con su motivo.',
      ...manual,
    ],
  };
}

function scenariosHow() {
  return [
    'Escribe esos escenarios (que fallen antes del arreglo) y sigue con el código. Vienen de la tabla «Casos límite» del plan, en edge_cases.accepted de plan_contract.json (Paso 0.4d de /implement).',
    'Si un caso ya no aplica, la persona lo pasa a «Rechazado» con su motivo en el plan y se vuelve a llamar a check_plan_contract.',
  ];
}

/** UC-17301: hay criterios sin prueba y, quizá, también escenarios pendientes. Solo nombra los que faltan. */
function untestedMessage({ marker, untested, scenarios, manual }) {
  const uc = marker.uc_id;
  const reason = untested.length === 1
    ? `Falta la prueba de 1 criterio de ${uc}: ${untested[0]}.`
    : `Faltan las pruebas de ${untested.length} criterios de ${uc}: ${untested.join(', ')}.`;
  const n = scenarios.length;
  const also = n === 1
    ? 'Falta también el escenario de 1 caso límite aceptado en el plan'
    : `Faltan también los escenarios de ${n} casos límite aceptados en el plan`;
  const how = `Cómo seguir: escribe el contrato (${expectedContractPath(marker)}) y la prueba de cada criterio, en un fichero de pruebas con ${uc} en su nombre o en su carpeta, citando su postcondición: @post:${untested[0]}.post1, o «contract: ${untested[0]}.post1» en un comentario (Paso 3.6 de /implement).`;
  return {
    title: 'PRUEBAS PRIMERO: las pruebas de los criterios van antes del código',
    key: `pruebas-primero-${uc}-${huella([...untested, ...scenarios].join('\n'))}`,
    block: [
      reason,
      how,
      ...(n ? [`${also}:`, ...scenarios.map((m) => `- ${m}`), ...scenariosHow().map((h) => `Cómo seguir: ${h}`)] : []),
      ...manual,
    ],
    note: [reason, ...(n ? [`${also}: ${scenarios.join('; ')}.`] : []), how, ...manual],
  };
}

process.chdir(root);
const config = getProjectConfig();
if (!config.isSpecDriven) process.exit(0);
const marker = readJsonFile('.quality/active_uc.json');
if (!measuredUc(marker)) process.exit(0);

const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot });
const mode = modoDe(politica, MEASURE);
if (mode === 'off') process.exit(0);

const { reason, contractPath } = contractProblem({ root, marker });
if (!reason) {
  await recordCorrectionIfBlocked({ root, config, measure: MEASURE, ucId: marker.uc_id, by: 'contract-first-guard' });
  process.exit(0);
}

const how = howToFollow(marker, contractPath);
const predates = Array.isArray(marker.predates_rule) && marker.predates_rule.includes(MEASURE);
if (mode === 'block' && !predates) {
  await recordEnforcementEvent({ root, config, measure: MEASURE, ucId: marker.uc_id, outcome: 'blocked', by: 'contract-first-guard' });
  blockWith('CONTRACT FIRST: las pruebas de aceptación van después del contrato', [
    `SpecBox detuvo la escritura de ${rel} por la medida ${MEASURE}. Motivo: ${reason}`,
    ...how.map((h) => `Cómo seguir: ${h}`),
  ]);
}
// UC-15806 (K-06): once per UC, session and reason.
if (!primeraVez(payload.session_id, `contract-first-${marker.uc_id}-${huella(reason)}`, root)) process.exit(0);
noteWith('PreToolUse', 'CONTRACT FIRST: las pruebas de aceptación van después del contrato (aviso)', [
  predates
    ? `Medida ${MEASURE} en «block», pero ${marker.uc_id} es anterior a la regla: la escritura sigue. Motivo: ${reason}`
    : `Medida ${MEASURE} en «warn»: la escritura sigue. Motivo: ${reason}`,
  ...how,
]);
