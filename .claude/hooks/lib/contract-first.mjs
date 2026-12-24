/**
 * lib/contract-first.mjs — la medida `contract_first` (US-128 · UC-12801) en los hooks.
 *
 * La usan contract-first-guard (antes de escribir en una carpeta de aceptación) y e2e-gate (al hacer
 * commit de pruebas o de evidencia de aceptación). Lee el contrato de la UC activa y dice qué falta,
 * con las reglas de lib/acceptance-contract.mjs (las de la tool check_acceptance_contract).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { contractReport, normalizeCondition } from './acceptance-contract.mjs';
import EXAMEN from './examen-patrones.mjs';
import { globMatcher } from './impact-radius.mjs';

export const MEASURE = 'contract_first';
/** Las carpetas de las pruebas de aceptación de cada stack (la convención de CLAUDE.md). */
export const ACCEPTANCE_PATH = /(^|\/)(tests?\/acceptance|e2e\/acceptance|\.maestro)\//;

/** ¿La medida mira esta UC? No las de /fix (marcadas sin PRD: su prueba va en la carpeta normal). */
export function measuredUc(marker) {
  if (!marker?.uc_id) return false;
  return !(typeof marker.no_prd_reason === 'string' && marker.no_prd_reason.trim());
}

/** La ruta donde se espera el contrato de la UC. */
export function expectedContractPath(marker) {
  return join('.quality', 'evidence', String(marker.feature || marker.uc_id), 'acceptance', 'contract.json');
}

/** El contrato de la UC: el de su feature o, si no, el que diga ser de esa UC. Rutas relativas a `root`. */
export function findContract(root, marker) {
  const base = join('.quality', 'evidence');
  const own = expectedContractPath(marker);
  if (marker.feature && existsSync(join(root, own))) return own;
  let dirs = [];
  try {
    dirs = readdirSync(join(root, base), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return null;
  }
  for (const dir of dirs) {
    const candidate = join(base, dir, 'acceptance', 'contract.json');
    try {
      const data = JSON.parse(readFileSync(join(root, candidate), 'utf-8'));
      if (String(data?.uc_id || '').trim().toUpperCase() === String(marker.uc_id).toUpperCase()) return candidate;
    } catch { /* sin contrato aquí */ }
  }
  return null;
}

/**
 * Qué le falta al contrato de la UC activa, en una frase, o '' si está completo.
 * Con `resultsPaths`, también las pruebas que no citan su pre y su post (AC-02).
 */
export function contractProblem({ root, marker, resultsPaths = [] }) {
  const contractPath = findContract(root, marker);
  if (!contractPath) return { reason: `${marker.uc_id} no tiene contrato (${expectedContractPath(marker)}).`, contractPath: null };
  let contractContent;
  try {
    contractContent = readFileSync(join(root, contractPath), 'utf-8');
  } catch (e) {
    return { reason: `el contrato de ${marker.uc_id} (${contractPath}) no se puede leer (${e.code || e.message}).`, contractPath };
  }
  const criteria = Array.isArray(marker.ac_ids) ? marker.ac_ids : [];
  const report = contractReport({ contractContent, criteriaIds: criteria, ucId: marker.uc_id });
  if (!report.success) return { reason: `el contrato de ${marker.uc_id} no se puede leer: ${report.error}`, contractPath };
  const parts = [];
  if (!criteria.length) {
    // Sin los criterios del marcador, un contrato vacío no vale: al menos uno.
    let count = 0;
    try {
      const data = JSON.parse(contractContent);
      count = data && typeof data.criteria === 'object' && data.criteria ? Object.keys(data.criteria).length : 0;
    } catch { /* contractReport ya lo habría dicho */ }
    if (!count) parts.push('no tiene ningún criterio');
  }
  if (report.missing.length) parts.push(`criterios sin contrato: ${report.missing.join(', ')}`);
  if (report.incomplete.length) {
    parts.push(`incompletos: ${report.incomplete.map((i) => `${i.ac_id} (sin ${i.missing.join(' ni ')})`).join('; ')}`);
  }
  if (report.invalid.length) parts.push(`${report.invalid.length} entradas que no valen`);
  if (report.uc_mismatch) parts.push(`es de ${report.uc_mismatch.found}, no de ${report.uc_mismatch.expected}`);
  if (parts.length) return { reason: `el contrato de ${marker.uc_id} (${contractPath}) no está completo: ${parts.join('; ')}.`, contractPath };
  for (const resultsPath of resultsPaths) {
    let resultsContent;
    try {
      resultsContent = readFileSync(join(root, resultsPath), 'utf-8');
    } catch {
      continue;
    }
    const withResults = contractReport({ contractContent, criteriaIds: criteria, ucId: marker.uc_id, resultsContent });
    const c = withResults.citations;
    if (!withResults.success || !c) continue;
    const bad = [
      ...c.uncited.map((u) => `«${u.test}» (${u.ac_id}) no cita su ${u.missing.join(' ni su ')}`),
      ...c.unknown.map((u) => `«${u.test}» cita ${u.condition}: ${u.problem}`),
    ];
    if (bad.length) {
      return { reason: `las pruebas de ${resultsPath} no citan el contrato: ${bad.slice(0, 5).join('; ')}${bad.length > 5 ? '…' : ''}.`, contractPath };
    }
  }
  return { reason: '', contractPath };
}

/** Cómo seguir, para el aviso o el bloqueo. */
export function howToFollow(marker, contractPath) {
  return [
    `Escribe ${contractPath || expectedContractPath(marker)} con pre, post y undefined para cada criterio (doc/specs/results-json-spec.md, «Contrato de cada criterio»).`,
    `Compruébalo con check_acceptance_contract(contract_content, uc_criteria, uc_id="${marker.uc_id}") hasta ok: true y genera las pruebas desde él, citando @pre:AC-NN.preN @post:AC-NN.postN (Paso 7.5.0 de /implement).`,
  ];
}

// ── Casos límite aceptados en el plan (US-149 · UC-14901) ─────────────────────────────────────
//
// /plan deja en el plan los casos límite que la persona aceptó, cada uno con su escenario (fichero y
// nombre); check_plan_contract los devuelve en `edge_cases.accepted` y /implement guarda esa respuesta
// en `.quality/evidence/<feature>/plan_contract.json` (Paso 0.4d). Antes de la primera línea de
// código, contract-first-guard comprueba que cada uno tiene su escenario escrito.

/** Lo que es código: un fichero de un lenguaje que no es una prueba, documentación ni estado. */
const CODE_EXT = /\.(py|ts|tsx|js|jsx|mjs|cjs|dart|go|rs|rb|java|kt|swift|php|cs|sql|gs|vue|svelte|astro|html|css|scss)$/i;
const TEST_PATH = /\.(test|spec)\.[^/]+$|(^|\/)(tests?|e2e|__tests__|spec|integration_test)\/|(^|\/)test_[^/]+$|_test\.[^/]+$|\.feature$/i;
const NOT_CODE = /(^|\/)(\.quality|doc|docs|node_modules)\//;
/** UC-17301: la configuración de las pruebas y del CI local tampoco es código: se escribe antes que las pruebas. */
const TEST_SETUP = [...EXAMEN.configuracion_de_pruebas, ...EXAMEN.ci_local].map(globMatcher);

export function isCodePath(rel) {
  return CODE_EXT.test(rel) && !TEST_PATH.test(rel) && !NOT_CODE.test(rel) && !ACCEPTANCE_PATH.test(rel)
    && !TEST_SETUP.some((matches) => matches(rel));
}

/** Los casos límite aceptados de la UC activa, con su escenario, del plan_contract.json de la feature. */
export function acceptedEdgeCases(root, marker) {
  const uc = String(marker?.uc_id || '').toUpperCase();
  const pick = (data) => (Array.isArray(data?.edge_cases?.accepted) ? data.edge_cases.accepted : [])
    .filter((c) => String(c?.uc_id || '').toUpperCase() === uc && c.file && c.name);
  const read = (rel) => {
    try {
      return JSON.parse(readFileSync(join(root, rel), 'utf-8'));
    } catch {
      return null;
    }
  };
  const own = join('.quality', 'evidence', String(marker.feature || marker.uc_id), 'plan_contract.json');
  if (existsSync(join(root, own))) return pick(read(own));
  let dirs = [];
  try {
    dirs = readdirSync(join(root, '.quality', 'evidence'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
  for (const dir of dirs) {
    const found = pick(read(join('.quality', 'evidence', dir, 'plan_contract.json')));
    if (found.length) return found;
  }
  return [];
}

/** Para comparar un nombre de escenario: sin comillas, en minúsculas y con los espacios juntos. */
const foldText = (text) => String(text || '').normalize('NFC').toLowerCase().replace(/[«»"'“”]/g, '').replace(/\s+/g, ' ').trim();

/** Los casos aceptados cuyo escenario no está escrito, con el motivo. */
export function missingScenarios(root, cases) {
  const texts = new Map();
  const out = [];
  for (const c of cases) {
    const file = String(c.file).replace(/^\.\//, '');
    const label = `«${c.case}» (${c.class || 'sin clase'})`;
    if (isAbsolute(file) || file.split('/').includes('..')) {
      out.push(`${label}: ${file} está fuera del repositorio`);
      continue;
    }
    if (!texts.has(file)) {
      let text = null;
      try {
        text = foldText(readFileSync(join(root, file), 'utf-8'));
      } catch { /* no existe o no se lee */ }
      texts.set(file, text);
    }
    const text = texts.get(file);
    if (text === null) out.push(`${label}: no existe ${file} (escenario «${c.name}»)`);
    else if (!text.includes(foldText(c.name))) out.push(`${label}: ${file} no tiene el escenario «${c.name}»`);
  }
  return out;
}

// ── Las pruebas de los criterios, antes del código (US-173 · UC-17301) ────────────────────────
//
// El marcador de la UC activa dice cómo se comprueba cada criterio (`ac_verification`, de la respuesta de
// start_uc). Los de prueba automática necesitan, antes del código, una prueba de la UC que cite una de sus
// postcondiciones. Los que se comprueban a mano, leyendo o midiendo solo se enseñan.

export const UC_ID = /^UC-(\d{1,6}[a-z]?)$/i;
/** Ni la evidencia ni la documentación son pruebas, aunque una de sus carpetas se llame `e2e` o `spec`. */
const NOT_A_TEST = /^docs?\/|(^|\/)(\.quality|node_modules)\//;
const MAX_TEST_BYTES = 1_000_000;
const POST_CITATION = /(?<![a-z0-9])AC-\d{1,4}\.post\d{1,4}(?!\d)/gi;
/** Lo único que no lleva prueba automática. Un criterio sin declarar, o con otro valor, sí la lleva. */
const NOT_AUTOMATED = new Map([['manual_test', 'a mano'], ['review', 'leyendo'], ['measurement', 'midiendo']]);

/** ¿Esta ruta relativa es de pruebas, de la UC que sea? */
export const isTestPath = (rel) => !NOT_A_TEST.test(rel) && (TEST_PATH.test(rel) || ACCEPTANCE_PATH.test(rel));

/**
 * ¿Esta ruta relativa es una prueba de la UC? Una ruta de pruebas con el id de la UC en su nombre o en una
 * carpeta: UC-701, UC_701, uc701, uc-701 o UC701AvisosTest.php (las clases de PHPUnit no admiten guiones). Los
 * ids pueden acabar en una letra, así que ni UC-7011 ni UC-701a valen para UC-701: detrás del id no va un número
 * ni una letra, salvo la mayúscula que empieza otra palabra («Avisos», «Test»).
 */
export function isUcTestPath(rel, ucId) {
  const id = UC_ID.exec(String(ucId || ''))?.[1];
  if (!id || !isTestPath(rel)) return false;
  const any = id.replace(/[a-z]$/i, (letter) => `[${letter.toLowerCase()}${letter.toUpperCase()}]`);
  return new RegExp(`(?<![A-Za-z0-9])[Uu][Cc][-_]?${any}(?![0-9a-z]|[A-Z](?![a-z]))`).test(rel);
}

/** Las pruebas de la UC, según git: seguidas y nuevas sin ignorar. null si git falla o el id no vale. */
function ucTestFiles(root, ucId) {
  const id = UC_ID.exec(String(ucId || ''))?.[1];
  if (!id) return null;
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z', '--', `:(icase)*uc*${id}*`], {
      encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000, maxBuffer: 32 * 1024 * 1024,
    });
    return [...new Set(out.split('\0'))].filter((rel) => isUcTestPath(rel, ucId));
  } catch {
    return null;
  }
}

/** Los criterios de los que un fichero cita una postcondición. Uno borrado, ilegible o enorme no cita nada. */
function citedCriteria(path) {
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > MAX_TEST_BYTES) return [];
    return [...readFileSync(path, 'utf-8').matchAll(POST_CITATION)].map(([citation]) => normalizeCondition(citation)[1]);
  } catch {
    return [];
  }
}

/**
 * Los criterios de la UC activa que esperan su prueba (`missing`: ['AC-01']) y los que no llevan prueba
 * automática (`manual`: ['AC-02 (leyendo)']). Sin `ac_verification` en el marcador (una UC empezada con los
 * hooks de antes) no hay nada que comprobar. null si git falla: no se puede saber, y nadie se detiene por eso.
 */
export function criteriaWithoutTest(root, marker) {
  const declared = marker?.ac_verification;
  const pending = new Set();
  const manual = [];
  if (!declared || typeof declared !== 'object' || Array.isArray(declared)) return { missing: [], manual };
  for (const [id, verification] of Object.entries(declared)) {
    const ac = normalizeCondition(`${id}.post1`)?.[1]; // AC-1 es AC-01
    if (NOT_AUTOMATED.has(verification)) manual.push(`${ac || id} (${NOT_AUTOMATED.get(verification)})`);
    else if (ac) pending.add(ac); // un id que no es AC-NN no se puede citar: no se pide
  }
  if (!pending.size) return { missing: [], manual };
  const files = ucTestFiles(root, marker.uc_id);
  if (!files) return null;
  for (const rel of files) {
    for (const ac of citedCriteria(join(root, rel))) pending.delete(ac);
    if (!pending.size) break;
  }
  return { missing: [...pending], manual };
}
