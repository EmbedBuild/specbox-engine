#!/usr/bin/env node
/**
 * merge-guard.mjs — PreToolUse de `gh pr merge`: lo que se fusiona está demostrado y revisado.
 *
 * Cuatro medidas sobre la UC activa, con los datos del tablero:
 *
 * - `closing_evidence` (UC-12401): cada criterio está hecho y tiene al menos un recibo que pasa (la
 *   regla de complete_uc, en lib/closing-evidence.mjs). /implement marca los criterios y pasa la UC a
 *   revisión antes de fusionar, así que una prueba de aceptación que falla no llega a fusionarse.
 * - `human_acceptance` (UC-14903): fuera del autopilot «agresivo», una persona aceptó la UC en el panel
 *   (lib/human-acceptance.mjs). En «agresivo», y en FreeForm (sin panel), no se pide nada; una UC que
 *   una persona devolvió no se fusiona. Los veredictos de un agente no cuentan: el evaluador aislado
 *   (antes `independent_review`, UC-12402) se retiró en la 6.53.0.
 * - `sealed_exam` (UC-17303): el examen del commit de la PR es el que se selló antes del código o, si
 *   cambió, una persona aceptó la UC viendo los cambios, también en «agresivo». Lo decide el servidor
 *   (`check_exam`, lib/examen.mjs). Solo native: en los demás tableros avisa y no detiene nada. Comprueba
 *   una PR por orden: con varias fusiones en la misma, pide lanzarlas una a una.
 * - `machine_receipt` (UC-17404): los criterios automáticos van firmados por una máquina (`specbox recibo`) en el
 *   repositorio de la PR, y desde el commit del recibo solo cambia documentación o evidencias. Lo que solo declara el
 *   agente lo acepta una persona, también en «agresivo». Qué va firmado lo cuenta el servidor en `get_uc`; aquí solo se
 *   comparan los commits, con git. Solo native, y una PR por orden, como la anterior.
 *
 * En «warn» (por defecto) avisa con lo que falta y deja fusionar; en «block» detiene la fusión y dice
 * cómo seguir. Una UC anterior a la regla (en el marcador, o empezada antes de que la medida
 * bloqueara) no se detiene. Sin datos (sin UC activa, sin red) no detiene nada, salvo `sealed_exam` y
 * `machine_receipt`: en «block», si no se pueden comprobar, no se fusiona (decisión de Jesús, 2026-12-24).
 *
 * Si el hook se corta por tiempo (20 s en settings.json), la fusión sigue: lo que puede detenerla se
 * decide antes, con un límite común, y la nota de riesgo usa lo que quede.
 *
 * Los datos salen de doc/tracking/items.json en FreeForm y de `get_uc` con la identidad del dispositivo
 * en native. El nivel de autopilot, de `specbox.autopilot.level` en .claude/settings.local.json; en un
 * satélite que no declara el suyo, el del orquestador (UC-12912).
 *
 * Además (UC-14902), cuando la fusión cierra la historia de la UC (las demás están hechas o en
 * revisión), mira con la regla de lib/riesgo-historia.mjs si el cambio entero de la historia toca
 * riesgo y deja una nota si falta la revisión única por riesgo, o si falta registrar «sin riesgo».
 * Solo avisa, con las medidas encendidas o apagadas.
 */

import { execFile, execFileSync } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { readHookInput, readJsonFile } from './lib/utils.mjs';
import { getAutopilotSettings, getProjectConfig } from './lib/config.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { leerPolitica, modoDe } from './lib/enforcement-policy.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from './lib/enforcement-events.mjs';
import { closingEvidence, closingReason, freeformCriteria, startedBeforeBlock } from './lib/closing-evidence.mjs';
import { aceptacionParaFusionar, HUMAN_HOW_TO, humanAcceptance } from './lib/human-acceptance.mjs';
import {
  cambiosSinRecibo, comprobarExamen, commitDeLaBase, enumerar, mismoRepositorio, motivoDelCambio, nombreDelRepositorio, preguntarAlTablero, soloDocumentacion,
} from './lib/examen.mjs';
import { argumentosDeLaPr, fusionesDeLaOrden, repoDeLaPr } from './lib/pr-de-la-fusion.mjs';
import { gitTopOf } from './lib/project-root.mjs';
import { describirRiesgo, evaluarHistoria, sinLeerPorLaRevision } from './lib/riesgo-historia.mjs';

const INICIO = Date.now();
/** Lo que puede detener la fusión se decide antes de esto; queda sitio para apuntar el bloqueo. */
const LIMITE_MS = 13_000;
const TOPE_MS = 6000;
const quedan = () => Math.min(TOPE_MS, Math.max(500, INICIO + LIMITE_MS - Date.now()));

const { toolInput, cwd } = readHookInput();
const fusiones = fusionesDeLaOrden(toolInput.command, cwd);
const [fusion] = fusiones;
if (!fusion) process.exit(0);

let root = cwd;
try {
  root = execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 5000,
  }).trim() || cwd;
} catch {
  // fuera de un repositorio: se usa la carpeta actual
}
process.chdir(root);
const config = getProjectConfig();
if (!config.isSpecDriven) process.exit(0);
const marker = readJsonFile('.quality/active_uc.json');
if (!marker?.uc_id) process.exit(0);

const boardId = marker.board_id || config.boardId;
const backendType = marker.reservation?.backend || config.backendType;

/**
 * La nota de la pasada por riesgo de la historia (UC-14902), o [] si no toca nada. Nunca detiene. Va
 * después de las medidas que pueden detener la fusión, con su propio plazo: si el hook se cortara por
 * tiempo, que no sea antes de decidir un «block».
 */
const PLAZO_RIESGO_MS = 8000;
const LIMITE_DEL_HOOK_MS = 18_500;
async function notaDeRiesgo() {
  try {
    const plazo = Math.min(Date.now() + PLAZO_RIESGO_MS, INICIO + LIMITE_DEL_HOOK_MS);
    const r = await Promise.race([
      evaluarHistoria({ root, backendType, boardId, freeformRoot: config.freeformRoot, ucId: marker.uc_id, plazo }),
      new Promise((ok) => { setTimeout(ok, plazo - Date.now(), null).unref(); }),
    ]);
    if (!r || !r.closes_story) return [];
    const historia = r.us_id || `La historia de ${marker.uc_id}`;
    if (r.review && !r.review.reviewed_at) {
      return [`La revisión única de ${historia} está reservada desde ${r.review.at} por ${r.review.by || 'alguien'} y no tiene sus hallazgos registrados: termínala (record_story_risk con findings) o díselo a la persona antes de fusionar.`];
    }
    if (r.verdict === 'riesgo') {
      if (r.review) {
        const sinLeer = sinLeerPorLaRevision(r);
        if (!sinLeer.length) return [];
        return [
          `${historia}: la revisión única de ${historia} no leyó estos ficheros con riesgo, que entraron después:`,
          ...describirRiesgo({ triggers: r.triggers.filter((t) => sinLeer.includes(t.path)) }).map((l) => `- ${l}`),
          'Solo hay una revisión por historia: decide la persona.',
        ];
      }
      return [
        `${historia} se cierra con esta fusión y toca riesgo (regla ${r.rule_version}):`,
        ...describirRiesgo(r).map((l) => `- ${l}`),
        'Falta la revisión única por riesgo: reserva con record_story_risk(verdict="riesgo") y lánzala con el encargo .claude/skills/implement/reference/encargo-riesgo.md (Paso 8.5.1d de /implement).',
      ];
    }
    if (r.verdict === 'sin_comprobar') {
      return [`${historia} se cierra con esta fusión, pero no se pudo comprobar su riesgo: ${r.unchecked.join(', ')} sin cambio legible (ni commits en la rama principal ni ficheros de cierre, o sin tiempo). Revísalo con node .claude/hooks/lib/riesgo-historia.mjs --uc ${marker.uc_id}.`];
    }
    if (r.review || r.latest) return [];
    return [`${historia} se cierra con esta fusión y no toca riesgo (regla ${r.rule_version}, ${r.files.length} ficheros): regístralo con record_story_risk(verdict="sin_riesgo") antes de fusionar.`];
  } catch {
    return []; // sin git o sin tablero: no se dice nada
  }
}

const politica = await leerPolitica({
  root,
  backendType: config.backendType,
  boardId: config.boardId,
  trackingDir: config.freeformRoot,
});
const MEASURES = ['closing_evidence', 'human_acceptance'].filter((m) => modoDe(politica, m) !== 'off');
const conPolitica = process.env.SPECBOX_ENFORCEMENT_POLICY !== 'off';
const esNative = config.backendType === 'native';
const mide = (measure) => modoDe(politica, measure) !== 'off' && (conPolitica || !esNative);
const mideExamen = mide('sealed_exam');
const mideRecibo = mide('machine_receipt');
const level = getAutopilotSettings(root).level || ''; // en un satélite sin nivel propio, el del orquestador (UC-12912)

/** Por qué no hay datos de la UC, si se han pedido al tablero y no han llegado. */
let sinDatos = 'el tablero no ha dado los datos de la UC';

/** `{ acs, humanAcceptance, verdicts, sellos, firma }` de la UC activa, o null si no se puede leer. */
async function datosDeLaUc() {
  if (config.backendType === 'freeform') {
    const dir = config.freeformRoot
      ? (isAbsolute(config.freeformRoot) ? config.freeformRoot : join(root, config.freeformRoot))
      : join(root, 'doc', 'tracking');
    const items = readJsonFile(join(dir, 'items.json'));
    const acs = freeformCriteria(items, marker.uc_id);
    if (acs === null) return null;
    const uc = items.find((i) => Array.isArray(i?.labels) && i.labels.includes('UC') && i?.meta?.uc_id === marker.uc_id);
    const verdicts = Array.isArray(uc?.meta?.review_verdicts) ? uc.meta.review_verdicts : [];
    return { acs, humanAcceptance: null, verdicts };
  }
  if (config.backendType !== 'native' || !config.boardId || !conPolitica) return null;
  try {
    const uc = await preguntarAlTablero({
      boardId: config.boardId, nombre: 'get_uc', args: { board_id: config.boardId, uc_id: marker.uc_id }, topeMs: TOPE_MS,
    });
    if (!Array.isArray(uc?.acceptance_criteria)) return null;
    return {
      acs: uc.acceptance_criteria.map((ac) => ({ ac_id: ac.id, done: !!ac.done, evidence: Array.isArray(ac.evidence) ? ac.evidence : [] })),
      humanAcceptance: uc.human_acceptance || null,
      verdicts: Array.isArray(uc.review_verdicts) ? uc.review_verdicts : [],
      sellos: Array.isArray(uc.exam_seals) ? uc.exam_seals : [],
      // null: un servidor que aún no cuenta los recibos.
      firma: ['missing', 'declared', 'receipts'].every((k) => Array.isArray(uc.machine_receipt?.[k])) ? uc.machine_receipt : null,
    };
  } catch (e) {
    sinDatos = e.message;
    return null; // sin red o con el tablero caído: solo sealed_exam y machine_receipt pueden detener la fusión
  }
}

/** Lanza una orden con el tope de lo que puede detener la fusión. '' si falla o no acaba a tiempo. */
async function correr(orden, args, dir) {
  try {
    const { stdout } = await promisify(execFile)(orden, args, { cwd: dir, encoding: 'utf-8', timeout: quedan(), killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024 });
    return stdout.trim();
  } catch {
    return '';
  }
}

const esCommit = (sha) => /^[0-9a-f]{40,64}$/.test(sha);

/** `{ headRefOid, baseRefName, url, headRefName, files, changedFiles }` de la PR que se fusiona, o null si `gh` no lo dice. */
async function prDeLaFusion() {
  try {
    const pr = JSON.parse(await correr('gh', ['pr', 'view', ...argumentosDeLaPr(fusion), '--json', 'headRefOid,baseRefName,url,headRefName,files,changedFiles'], fusion.dir));
    return esCommit(pr.headRefOid) ? pr : null;
  } catch {
    return null;
  }
}

/** Por qué no se puede mirar la PR, `[porqué, cómo seguir]`, o null si se puede. */
function sinPoderMirar(datos, pr) {
  if (fusiones.length > 1) return [`la orden fusiona ${fusiones.length} PR y se comprueban una a una`, 'Lanza cada fusión en su propia orden.'];
  if (!pr) return ['gh no ha dicho qué PR se fusiona (prueba con su número)'];
  return datos ? null : [sinDatos];
}

/**
 * De dónde es la PR: su repositorio, si es el de esta carpeta (`deAqui`) y la carpeta en la que están sus commits
 * (`raiz`, o '' si no hay ninguna).
 */
function sitioDeLaPr(pr) {
  const repo = repoDeLaPr(pr.url);
  const carpeta = gitTopOf(fusion.dir) || root;
  const esDe = (dir) => mismoRepositorio(repo, nombreDelRepositorio(dir));
  // Sin -R, sin url y sin cambiar de carpeta, la PR es de este repositorio aunque en GitHub se llame de otra forma.
  const deAqui = esDe(root) || (!fusion.repo && !/^https?:/.test(fusion.selector) && carpeta === root);
  return { repo, deAqui, raiz: deAqui ? root : esDe(carpeta) ? carpeta : '' };
}

/** Si el commit está en `raiz`; si falta, lo trae, con la rama que se pida. */
async function traer(raiz, commit, rama = '') {
  const estaAqui = async () => (await correr('git', ['cat-file', '-t', commit], raiz)) === 'commit';
  if (await estaAqui()) return true;
  await correr('git', ['fetch', '--quiet', 'origin', commit, rama].filter(Boolean), raiz);
  return estaAqui();
}

/** Lo mismo con el commit de la PR y su rama base, una vez para las dos medidas: dos `git fetch` a la vez se estorban. */
let prTraida;
const traerLaPr = (raiz, pr) => (prTraida ??= traer(raiz, pr.headRefOid, String(pr.baseRefName || '')));
const baseDeLaPr = (raiz, pr) => commitDeLaBase(raiz, `origin/${pr.baseRefName}`) || commitDeLaBase(raiz);

/**
 * Si la PR de otro repositorio entrega algo de la UC: su rama la nombra y no lleva solo documentación. Sin sello ni
 * recibo allí, es lo único que la distingue de una PR ajena (revisión por riesgo de US-174).
 */
function entregaLaUc({ headRefName, files, changedFiles }) {
  const ucs = String(headRefName || '').toUpperCase().match(/UC-\d+[A-Z]?(?![0-9A-Z])/g) || [];
  if (!ucs.includes(String(marker.uc_id).toUpperCase())) return false;
  // gh enseña como mucho 100 ficheros: si faltan, no se da por documentación.
  return !(Array.isArray(files) && files.length && files.length === changedFiles && soloDocumentacion(files.map((f) => String(f.path))));
}

/**
 * Qué pasa con el examen de la PR: null si no es de esta medida, `{ ok: true }` si está intacto o ya lo vio una
 * persona, o `{ motivo, como }`; con `nuncaDetiene`, el aviso de un tablero sin sellos.
 */
async function examenDeLaPr(datos, pr, sitio) {
  if (!esNative) {
    return { nuncaDetiene: true, motivo: 'el sello del examen necesita un tablero native, y este no lo es: no se comprueba si el examen cambió.', como: [] };
  }
  const sinComprobar = (porque, como = 'Arregla eso y repite la fusión: sin comprobarlo, el examen no se da por bueno.') => ({
    motivo: `no se ha podido comprobar si el examen cambió desde el sello: ${porque}.`,
    como: [como],
  });
  if (!sitio) return sinComprobar(...sinPoderMirar(datos, pr));
  const { repo, deAqui, raiz } = sitio;
  if (!deAqui && !datos.sellos.some((s) => mismoRepositorio(s.repo, repo)) && !entregaLaUc(pr)) return null; // otra PR
  if (!raiz) return sinComprobar(`la PR es de ${repo} y esta carpeta no`);
  if (!(await traerLaPr(raiz, pr))) return sinComprobar('el commit de la PR no está en este equipo');
  let r;
  try {
    const commitBase = baseDeLaPr(raiz, pr);
    if (!commitBase) return sinComprobar(`falta la rama ${pr.baseRefName} con la que comparar`);
    r = await comprobarExamen({
      root: raiz, marcador: marker, boardId: config.boardId, commit: pr.headRefOid, commitBase, sellos: datos.sellos, enPr: true, topeMs: quedan(),
    });
  } catch (e) {
    return sinComprobar(e.message.split('\n')[0]);
  }
  if (!r.needs_person) return { ok: true };
  return {
    motivo: motivoDelCambio(r),
    como: [
      r.acceptance === 'unseen'
        ? 'La UC se aceptó sin ver estos cambios: una persona tiene que aceptarla otra vez en el panel, marcando «He visto los cambios del examen».'
        : 'Una persona mira los cambios en el acta de la UC, en el panel, y la acepta marcando «He visto los cambios del examen».',
    ],
  };
}

/**
 * Qué pasa con el recibo de máquina de la PR (UC-17404), con la misma forma que `examenDeLaPr`. Da el primer motivo que
 * encuentra: sin recibo en verde del repositorio de la PR no hay nada más que mirar.
 */
async function reciboDeLaPr(datos, pr, sitio) {
  if (!esNative) {
    return modoDe(politica, 'machine_receipt') === 'block'
      ? { nuncaDetiene: true, motivo: 'los recibos de máquina necesitan un tablero native, y este no lo es: no se comprueba qué criterios van firmados.', como: [] }
      : null;
  }
  const sinComprobar = (porque, como = 'Arregla eso y repite la fusión: sin comprobarlo, ningún criterio se da por firmado.') => ({
    motivo: `no se ha podido comprobar qué criterios van firmados: ${porque}.`,
    como: [como],
  });
  if (!sitio) return sinComprobar(...sinPoderMirar(datos, pr));
  const { firma } = datos;
  if (!firma) return sinComprobar('el servidor todavía no cuenta los recibos');

  const { repo, deAqui, raiz } = sitio;
  // El recibo lleva el nombre del remoto, que puede no ser el de GitHub si el repositorio cambió de nombre.
  const nombres = [repo, ...(deAqui ? [nombreDelRepositorio(root)] : [])];
  const delRepo = ({ repo: suyo }) => nombres.some((nombre) => mismoRepositorio(suyo, nombre));
  const [recibo] = firma.receipts.filter(delRepo).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const selladoAqui = datos.sellos.some(delRepo);
  if (!deAqui && !recibo && !selladoAqui && !entregaLaUc(pr)) return null; // otra PR

  const orden = `«specbox recibo ${marker.uc_id}»`;
  const pideRecibo = (motivo) => ({
    motivo,
    como: [`Lanza ${orden} en ${repo || 'el repositorio de la PR'}, con el commit de la PR: repite el CI en una copia limpia y firma el resultado.`],
  });
  if (!recibo) {
    if (firma.authorized_machines !== 0) {
      const pide = pideRecibo(`no hay ningún recibo de máquina de ${repo || 'este repositorio'}.`);
      // El servidor no guarda el recibo de un repositorio sin sello si la UC se selló en otro.
      if (datos.sellos.length && !selladoAqui) pide.como.unshift('Sella antes allí el examen de la UC («node .claude/hooks/lib/examen.mjs sellar»): sin sello, ese recibo no se guarda.');
      return pide;
    }
    return {
      motivo: 'no hay ningún equipo autorizado para firmar en este proyecto.',
      como: [`Da de alta este equipo con «specbox recibo alta», pide a quien administra el proyecto que lo autorice en el panel y lanza ${orden}.`],
    };
  }
  const corto = (sha) => String(sha).slice(0, 7);
  if (recibo.result !== 'green') return pideRecibo(`el último recibo de ${recibo.repo}, del commit ${corto(recibo.commit)}, está en rojo.`);
  const firmados = `${firma.signed} de ${firma.total} criterios firmados.`;
  if (firma.missing.length) return pideRecibo(`${firmados} Sin firmar: ${firma.missing.join(', ')}.`);

  if (recibo.commit !== pr.headRefOid) {
    if (!raiz) return sinComprobar(`la PR es de ${repo} y esta carpeta no`);
    if (!(await traerLaPr(raiz, pr))) return sinComprobar('el commit de la PR no está en este equipo');
    if (!esCommit(recibo.commit) || !(await traer(raiz, recibo.commit))) return { ...pideRecibo(''), motivo: sinComprobar(`el commit del recibo, ${corto(recibo.commit)}, no está en este equipo`).motivo };
    let cambios;
    try {
      cambios = cambiosSinRecibo({ root: raiz, ucId: marker.uc_id, marcador: marker, desde: recibo.commit, hasta: pr.headRefOid, commitBase: baseDeLaPr(raiz, pr) });
    } catch {
      return sinComprobar(`git no puede comparar el commit del recibo, ${corto(recibo.commit)}, con el de la PR, ${corto(pr.headRefOid)}`);
    }
    if (cambios.length) {
      return pideRecibo(`el recibo es del commit ${corto(recibo.commit)} y la PR va por el ${corto(pr.headRefOid)}. Entre los dos cambia lo que se probó: ${enumerar(cambios)}.`);
    }
  }

  if (!firma.declared.length) return { ok: true };
  const persona = aceptacionParaFusionar({
    humanAcceptance: datos.humanAcceptance, verdicts: datos.verdicts, declared: firma.declared, level, backendType: config.backendType,
  });
  if (persona.ok) return { ok: true };
  return {
    motivo: `${firmados} Solo declarado por el agente: ${firma.declared.join(', ')}. ${persona.reason_code === 'returned' ? persona.reason : 'Falta que una persona acepte la UC.'}`,
    como: ['Una persona comprueba esos criterios y acepta la UC en el panel. Hace falta también en autopilot «agresivo».'],
  };
}

const [datos, pr] = await Promise.all([
  MEASURES.length || mideExamen || mideRecibo ? datosDeLaUc() : null,
  (mideExamen || mideRecibo) && esNative && fusiones.length === 1 ? prDeLaFusion() : null,
]);

const evaluar = {
  closing_evidence: () => {
    const r = closingEvidence(datos.acs);
    return r.ok
      ? null
      : {
          motivo: closingReason(r),
          como: [
            'Marca cada criterio con mark_ac (o mark_ac_batch) y un recibo que pase: una prueba, una captura, un enlace o una nota escrita si se comprobó a mano.',
            'Si una prueba de aceptación falla, corrige el código, vuelve a pasarla y márcala antes de fusionar.',
          ],
        };
  },
  human_acceptance: () => {
    const r = humanAcceptance({
      humanAcceptance: datos.humanAcceptance,
      verdicts: datos.verdicts,
      level,
      backendType: config.backendType,
    });
    return r.ok ? null : { motivo: r.reason, como: [HUMAN_HOW_TO] };
  },
};

const sitio = sinPoderMirar(datos, pr) ? null : sitioDeLaPr(pr);
const [examen, recibo] = await Promise.all([
  mideExamen ? examenDeLaPr(datos, pr, sitio) : null,
  mideRecibo ? reciboDeLaPr(datos, pr, sitio) : null,
]);

const bloqueos = [];
const avisos = [];
const apuntes = []; // al tablero, todos a la vez: cuentan en el tiempo del hook
const medidas = [
  ...(datos === null ? [] : MEASURES.map((measure) => [measure, evaluar[measure]()])),
  ...(examen ? [['sealed_exam', examen.ok ? null : examen]] : []),
  ...(recibo ? [['machine_receipt', recibo.ok ? null : recibo]] : []),
];
for (const [measure, fallo] of medidas) {
  if (!fallo) {
    apuntes.push(recordCorrectionIfBlocked({ root, config, measure, ucId: marker.uc_id, by: 'merge-guard' }));
    continue;
  }
  if (fallo.nuncaDetiene) {
    avisos.push(`Medida ${measure}: la fusión sigue. Motivo: ${fallo.motivo}`);
    continue;
  }
  const predates =
    (Array.isArray(marker.predates_rule) && marker.predates_rule.includes(measure)) ||
    startedBeforeBlock(marker.started_at, politica.bloqueaDesde?.[measure]);
  const motivo = `${marker.uc_id}: ${fallo.motivo}`;
  if (modoDe(politica, measure) === 'block' && !predates) {
    apuntes.push(recordEnforcementEvent({ root, config, measure, ucId: marker.uc_id, outcome: 'blocked', by: 'merge-guard' }));
    bloqueos.push(`SpecBox detuvo la fusión por la medida ${measure}. Motivo: ${motivo}`, ...fallo.como.map((c) => `Cómo seguir: ${c}`));
  } else {
    avisos.push(
      predates
        ? `La UC es anterior a la regla ${measure}: la fusión sigue. Motivo: ${motivo}`
        : `Medida ${measure} en «warn»: la fusión sigue. Motivo: ${motivo}`,
      ...fallo.como,
    );
  }
}

await Promise.all(apuntes);

// Primero lo que puede detener la fusión; la nota de riesgo, después y con su plazo.
if (bloqueos.length) blockWith('SPEC GUARD: la UC no está lista para fusionarse', [...bloqueos, ...avisos]);
const riesgo = await notaDeRiesgo();
if (avisos.length) noteWith('PreToolUse', 'SPEC GUARD: la UC no está lista para fusionarse (aviso)', [...avisos, ...riesgo]);
if (riesgo.length) noteWith('PreToolUse', 'SPEC GUARD: pasada por riesgo de la historia (aviso)', riesgo);
