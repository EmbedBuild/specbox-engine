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
  ACCEPTANCE_PATH, MEASURE, acceptedEdgeCases, contractProblem, howToFollow, isCodePath, measuredUc, missingScenarios,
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
  if (code) await edgeCasesBeforeCode(code);
  process.exit(0);
}

/** UC-14901: el código espera a los escenarios de los casos límite aceptados. */
async function edgeCasesBeforeCode(codeRel) {
  process.chdir(root);
  const marker = readJsonFile('.quality/active_uc.json');
  if (!measuredUc(marker)) return;
  const cases = acceptedEdgeCases(root, marker);
  if (!cases.length) return;
  const missing = missingScenarios(root, cases);
  const config = getProjectConfig();
  if (!config.isSpecDriven) return;
  if (!missing.length) {
    await recordCorrectionIfBlocked({ root, config, measure: MEASURE, ucId: marker.uc_id, by: 'contract-first-guard' });
    return;
  }
  const politica = await leerPolitica({ root, backendType: config.backendType, boardId: config.boardId, trackingDir: config.freeformRoot });
  const mode = modoDe(politica, MEASURE);
  if (mode === 'off') return;
  const reason = `Faltan los escenarios de ${missing.length} casos límite aceptados en el plan de ${marker.uc_id}`;
  const how = [
    'Escribe esos escenarios (que fallen antes del arreglo) y sigue con el código. Vienen de la tabla «Casos límite» del plan, en edge_cases.accepted de plan_contract.json (Paso 0.4d de /implement).',
    'Si un caso ya no aplica, la persona lo pasa a «Rechazado» con su motivo en el plan y se vuelve a llamar a check_plan_contract.',
  ];
  const predates = Array.isArray(marker.predates_rule) && marker.predates_rule.includes(MEASURE);
  if (mode === 'block' && !predates) {
    await recordEnforcementEvent({ root, config, measure: MEASURE, ucId: marker.uc_id, outcome: 'blocked', by: 'contract-first-guard' });
    blockWith('CASOS LÍMITE: los escenarios aceptados van antes del código', [
      `SpecBox detuvo la escritura de ${codeRel} por la medida ${MEASURE}. ${reason}:`,
      ...missing.map((m) => `- ${m}`),
      ...how.map((h) => `Cómo seguir: ${h}`),
    ]);
  }
  // UC-15806 (K-06): the notice, once per UC, session and list of missing scenarios, in three lines.
  if (!primeraVez(payload.session_id, `casos-limite-${marker.uc_id}-${huella(missing.join('\n'))}`, root)) return;
  noteWith('PreToolUse', 'CASOS LÍMITE: los escenarios aceptados van antes del código (aviso)', [
    `${predates ? `Medida ${MEASURE} en «block», pero ${marker.uc_id} es anterior a la regla` : `Medida ${MEASURE} en «warn»`}: la escritura sigue. ${reason}; el primero: ${missing[0]}.`,
    'La lista está en edge_cases.accepted de plan_contract.json (Paso 0.4d de /implement): escríbelos antes del código, y que fallen antes del arreglo.',
    'Si un caso ya no aplica, la persona lo rechaza en el plan con su motivo.',
  ]);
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
