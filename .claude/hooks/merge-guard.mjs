#!/usr/bin/env node
/**
 * merge-guard.mjs — PreToolUse de `gh pr merge`: lo que se fusiona está demostrado y revisado.
 *
 * Dos medidas de EP-20 sobre la UC activa, con los datos del tablero:
 *
 * - `closing_evidence` (UC-12401): cada criterio está hecho y tiene al menos un recibo que pasa (la
 *   regla de complete_uc, en lib/closing-evidence.mjs). /implement marca los criterios y pasa la UC a
 *   revisión antes de fusionar, así que una prueba de aceptación que falla no llega a fusionarse.
 * - `human_acceptance` (UC-14903): fuera del autopilot «agresivo», una persona aceptó la UC en el panel
 *   (lib/human-acceptance.mjs). En «agresivo», y en FreeForm (sin panel), no se pide nada; una UC que
 *   una persona devolvió no se fusiona. Los veredictos de un agente no cuentan: el evaluador aislado
 *   (antes `independent_review`, UC-12402) se retiró en la 6.53.0.
 *
 * En «warn» (por defecto) avisa con lo que falta y deja fusionar; en «block» detiene la fusión y dice
 * cómo seguir. Una UC anterior a la regla (en el marcador, o empezada antes de que la medida
 * bloqueara) no se detiene. Sin datos (sin UC activa, sin red) no detiene nada.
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

import { execFileSync } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import { readHookInput, readJsonFile } from './lib/utils.mjs';
import { getAutopilotSettings, getProjectConfig } from './lib/config.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { leerPolitica, modoDe } from './lib/enforcement-policy.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from './lib/enforcement-events.mjs';
import { closingEvidence, closingReason, freeformCriteria, startedBeforeBlock } from './lib/closing-evidence.mjs';
import { HUMAN_HOW_TO, humanAcceptance } from './lib/human-acceptance.mjs';
import { cabecerasDelDispositivo, URL_POR_DEFECTO } from './lib/heartbeat-send.mjs';
import { llamarTool } from './lib/mcp-client.mjs';
import { describirRiesgo, evaluarHistoria, sinLeerPorLaRevision } from './lib/riesgo-historia.mjs';

const { toolInput, cwd } = readHookInput();
if (!/\bgh\s+pr\s+merge\b/m.test(String(toolInput.command || ''))) process.exit(0);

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
async function notaDeRiesgo() {
  try {
    const plazo = Date.now() + PLAZO_RIESGO_MS;
    const r = await evaluarHistoria({ root, backendType, boardId, freeformRoot: config.freeformRoot, ucId: marker.uc_id, plazo });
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
const level = getAutopilotSettings(root).level || ''; // en un satélite sin nivel propio, el del orquestador (UC-12912)

/** `{ acs, humanAcceptance, verdicts }` de la UC activa, o null si no se puede leer. */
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
  if (!MEASURES.length) return null;
  if (config.backendType !== 'native' || !config.boardId || process.env.SPECBOX_ENFORCEMENT_POLICY === 'off') return null;
  try {
    const url = process.env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
    const cabeceras = await cabecerasDelDispositivo({ ...process.env, CLAUDE_CODE_MCP_SERVER_URL: url });
    if (!cabeceras.Authorization) return null;
    const uc = await llamarTool({
      url,
      cabeceras,
      nombre: 'get_uc',
      args: { board_id: config.boardId, uc_id: marker.uc_id },
      tablero: config.boardId, // get_uc lee el tablero de la sesión (UC-14902)
      topeMs: 6000,
    });
    if (!Array.isArray(uc?.acceptance_criteria)) return null;
    return {
      acs: uc.acceptance_criteria.map((ac) => ({ ac_id: ac.id, done: !!ac.done, evidence: Array.isArray(ac.evidence) ? ac.evidence : [] })),
      humanAcceptance: uc.human_acceptance || null,
      verdicts: Array.isArray(uc.review_verdicts) ? uc.review_verdicts : [],
    };
  } catch {
    return null; // sin red o con el tablero caído: no se detiene nada
  }
}

const datos = MEASURES.length ? await datosDeLaUc() : null;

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

const bloqueos = [];
const avisos = [];
for (const measure of datos === null ? [] : MEASURES) {
  const fallo = evaluar[measure]();
  if (!fallo) {
    await recordCorrectionIfBlocked({ root, config, measure, ucId: marker.uc_id, by: 'merge-guard' });
    continue;
  }
  const predates =
    (Array.isArray(marker.predates_rule) && marker.predates_rule.includes(measure)) ||
    startedBeforeBlock(marker.started_at, politica.bloqueaDesde?.[measure]);
  const motivo = `${marker.uc_id}: ${fallo.motivo}`;
  if (modoDe(politica, measure) === 'block' && !predates) {
    await recordEnforcementEvent({ root, config, measure, ucId: marker.uc_id, outcome: 'blocked', by: 'merge-guard' });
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

// Primero lo que puede detener la fusión; la nota de riesgo, después y con su plazo.
if (bloqueos.length) blockWith('SPEC GUARD: la UC no está lista para fusionarse', [...bloqueos, ...avisos]);
const riesgo = await notaDeRiesgo();
if (avisos.length) noteWith('PreToolUse', 'SPEC GUARD: la UC no está lista para fusionarse (aviso)', [...avisos, ...riesgo]);
if (riesgo.length) noteWith('PreToolUse', 'SPEC GUARD: pasada por riesgo de la historia (aviso)', riesgo);
