/**
 * US-122 / UC-12212 — los hooks leen el mismo modo de cada medida que el servidor (AC-04).
 *
 * FreeForm: doc/tracking/policy.json. native: get_enforcement_policy con la identidad del
 * dispositivo y 10 minutos de caché; sin red, la última copia; sin copia, «warn». Trello y Plane,
 * «warn» como máximo. Ejecutar: node --test tests/hooks/enforcement-policy.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CACHE_FILE,
  CACHE_MS,
  CATALOG,
  EXISTING_DEFAULTS,
  MEASURES,
  leerPolitica,
  modoDe,
  modosDe,
  textoDeMedida,
} from '../../.claude/hooks/lib/enforcement-policy.mjs';
import { recordCorrectionIfBlocked, recordEnforcementEvent } from '../../.claude/hooks/lib/enforcement-events.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** US-157: las cuatro que nacen en «block» también en un tablero que ya existía. */
const NUEVAS_EN_BLOCK = ['subagent_budget', 'subagent_commands', 'subagent_launch', 'ci_rounds'];
const deUnExistente = (modos) => {
  for (const [clave, modo] of Object.entries(modos)) assert.equal(modo, NUEVAS_EN_BLOCK.includes(clave) ? 'block' : 'warn', clave);
};

function carpeta() {
  return mkdtempSync(join(tmpdir(), 'enforcement-policy-'));
}

function servidorFalso(respuestaTool) {
  const llamadas = [];
  const fetchImpl = async (_url, opts) => {
    const cuerpo = JSON.parse(opts.body);
    llamadas.push({ metodo: cuerpo.method, params: cuerpo.params });
    const cabeceras = new Map([['mcp-session-id', 'sesion-1'], ['content-type', 'application/json']]);
    const res = (status, texto) => ({ status, headers: { get: (k) => cabeceras.get(k) ?? null }, text: async () => texto });
    if (cuerpo.method === 'initialize') return res(200, JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }));
    if (cuerpo.method === 'notifications/initialized') return res(202, '');
    return res(200, JSON.stringify({ jsonrpc: '2.0', id: 2, result: { structuredContent: respuestaTool } }));
  };
  return { fetchImpl, llamadas };
}

const H = { Authorization: 'Bearer t' };
const POLITICA_TABLERO = {
  success: true,
  policy: { origin: 'existing', measures: { spec_quality: { mode: 'block' }, drift_gate: { mode: 'off' } } },
};

test('sin política, un tablero ya existía: todo en «warn» salvo las cuatro de US-157', () => {
  const p = modosDe(null, 'native');
  assert.equal(p.origin, 'existing');
  assert.deepEqual(Object.keys(p.modos), Object.keys(MEASURES));
  deUnExistente(p.modos);
  assert.equal(modoDe(p, 'no_existe'), 'warn');
});

test('FreeForm: el hook lee el mismo policy.json que recibe el servidor', async () => {
  const root = carpeta();
  try {
    mkdirSync(join(root, 'doc', 'tracking'), { recursive: true });
    writeFileSync(
      join(root, 'doc', 'tracking', 'policy.json'),
      JSON.stringify({ schema: 1, origin: 'new', measures: { spec_quality: { mode: 'block' } } }),
    );
    const p = await leerPolitica({ root, backendType: 'freeform', fetchImpl: () => assert.fail('sin red') });
    assert.equal(p.fuente, 'policy.json');
    assert.equal(p.origin, 'new');
    assert.equal(modoDe(p, 'spec_quality'), 'block');
    assert.equal(modoDe(p, 'drift_gate'), 'warn');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Trello y Plane: «warn» como máximo, sin preguntar a nadie', async () => {
  for (const backendType of ['trello', 'plane']) {
    const p = await leerPolitica({ backendType, fetchImpl: () => assert.fail('sin red') });
    assert.ok(Object.values(p.modos).every((m) => m === 'warn'));
    assert.equal(modosDe({ origin: 'new', measures: { spec_quality: { mode: 'block' } } }, backendType).modos.spec_quality, 'warn');
  }
});

test('native: pregunta al tablero, guarda 10 minutos y sin red usa la última copia', async () => {
  const root = carpeta();
  try {
    const { fetchImpl, llamadas } = servidorFalso(POLITICA_TABLERO);
    const ahora = Date.parse('2026-11-18T10:00:00Z');
    const p = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/web', env: {}, cabeceras: H, fetchImpl, ahora });
    assert.equal(p.fuente, 'tablero');
    assert.equal(modoDe(p, 'spec_quality'), 'block');
    assert.equal(modoDe(p, 'drift_gate'), 'off');
    const llamada = llamadas.find((l) => l.metodo === 'tools/call');
    assert.deepEqual(llamada.params, { name: 'get_enforcement_policy', arguments: { board_id: 'Acme/web' } });
    const copia = JSON.parse(readFileSync(join(root, CACHE_FILE), 'utf-8'));
    assert.equal(copia.project_id, 'Acme/web');

    const sinRed = async () => {
      throw new Error('offline');
    };
    const enCache = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/web', env: {}, cabeceras: H, fetchImpl: sinRed, ahora: ahora + CACHE_MS - 1 });
    assert.equal(enCache.fuente, 'caché');
    const vieja = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/web', env: {}, cabeceras: H, fetchImpl: sinRed, ahora: ahora + CACHE_MS + 1 });
    assert.equal(vieja.fuente, 'caché antigua');
    assert.equal(modoDe(vieja, 'spec_quality'), 'block');

    // La copia es de un proyecto: otro proyecto sin red no la usa.
    const otro = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/otro', env: {}, cabeceras: H, fetchImpl: sinRed, ahora });
    assert.equal(otro.fuente, 'por defecto');
    deUnExistente(otro.modos);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('native sin credencial o con la lectura apagada no llama a nadie y queda en «warn»', async () => {
  const root = carpeta();
  try {
    const nunca = () => assert.fail('no debía llamar');
    const sinCredencial = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/web', env: {}, cabeceras: {}, fetchImpl: nunca });
    assert.equal(sinCredencial.fuente, 'por defecto');
    const apagada = await leerPolitica({ root, backendType: 'native', boardId: 'Acme/web', env: { SPECBOX_ENFORCEMENT_POLICY: 'off' }, cabeceras: H, fetchImpl: nunca });
    assert.equal(apagada.fuente, 'por defecto');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('el texto de una medida dice la medida, el motivo y cómo seguir (AC-06)', () => {
  const texto = textoDeMedida({ medida: 'spec_in_pr', modo: 'block', motivo: 'El PRD no cambia en esta PR.', comoSeguir: 'Actualiza doc/prd en la misma rama.' });
  for (const parte of ['spec_in_pr', 'El PRD no cambia en esta PR.', 'Actualiza doc/prd en la misma rama.', 'detuvo']) {
    assert.ok(texto.includes(parte), parte);
  }
  assert.ok(textoDeMedida({ medida: 'x', modo: 'warn', motivo: 'm', comoSeguir: 'c' }).startsWith('Aviso de SpecBox'));
});

test('US-157: sin política o sin la clave, cada medida toma su modo de partida; lo puesto por una persona manda', () => {
  assert.equal(modoDe(null, 'ci_rounds'), 'block');
  assert.equal(modoDe({ modos: {} }, 'subagent_budget'), 'block'); // sin origen: un tablero que ya existía
  assert.equal(modoDe({ origin: 'new', modos: {} }, 'subagent_launch'), 'block');
  assert.equal(modoDe({ origin: 'new', modos: {} }, 'orchestrator_code'), 'warn');
  assert.equal(modoDe(null, 'spec_quality'), 'warn');
  assert.equal(modoDe({ backendType: 'trello', modos: {} }, 'ci_rounds'), 'warn');
  // La copia de un servidor 6.57 no trae las medidas nuevas: salen en su modo de partida.
  const antigua = modosDe({ origin: 'existing', measures: { spec_quality: { mode: 'warn', source: 'default' } } }, 'native');
  deUnExistente(antigua.modos);
  const puesta = modosDe({ origin: 'existing', measures: { subagent_budget: { mode: 'off' }, spec_quality: { mode: 'block' } } }, 'native');
  assert.equal(puesta.modos.subagent_budget, 'off');
  assert.equal(puesta.modos.spec_quality, 'block');
  assert.equal(puesta.modos.subagent_commands, 'block');
  assert.deepEqual(EXISTING_DEFAULTS, Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.existente])));
});

test('paridad con el servidor: claves, orden, etiquetas, new_default y existing_default', () => {
  const fuente = readFileSync(join(RAIZ, 'server', 'coordination', 'enforcement.py'), 'utf-8');
  const inicio = fuente.indexOf('MEASURES: dict[str, Measure] = {');
  const bloque = fuente.slice(inicio, fuente.indexOf('\n}\n', inicio));
  const servidor = {};
  for (const m of bloque.matchAll(/Measure\(\s*"(\w+)",\s*"([^"]*)",\s*"([^"]*)"([^)]*)\)/g)) {
    servidor[m[1]] = {
      label: m[2],
      nuevo: /new_default="(\w+)"/.exec(m[4])?.[1] ?? 'warn',
      existente: /existing_default="(\w+)"/.exec(m[4])?.[1] ?? 'warn',
    };
  }
  assert.ok(inicio > 0 && Object.keys(servidor).length >= 16);
  assert.deepEqual(Object.keys(servidor), Object.keys(CATALOG));
  assert.deepEqual(servidor, CATALOG);
  assert.deepEqual(MEASURES, Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.nuevo])));
});

test('un aviso con detalles no corrige ni deshace el bloqueo pendiente (FreeForm)', async () => {
  const root = carpeta();
  try {
    const config = { backendType: 'freeform', freeformRoot: join(root, 'doc', 'tracking') };
    const base = { root, config, measure: 'subagent_budget', ucId: 'UC-15703', by: 'subagent-guard' };
    const detalles = { agent_type: 'specbox-fase', step: 'aviso', calls: 80, minutes: 30.5, context_tokens: 120000 };
    assert.equal(await recordEnforcementEvent({ ...base, outcome: 'blocked', details: { ...detalles, step: 'corte' } }), true);
    assert.equal(await recordEnforcementEvent({ ...base, outcome: 'warned', details: { ...detalles, outcome: 'passed' } }), true);
    assert.equal(await recordCorrectionIfBlocked(base), true); // el bloqueo seguía pendiente
    const lineas = readFileSync(join(root, 'doc', 'tracking', 'enforcement_events.jsonl'), 'utf-8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.deepEqual(lineas.map((l) => l.outcome), ['blocked', 'warned', 'passed']); // los detalles no pisan outcome
    assert.equal(lineas[1].calls, 80);
    assert.equal(lineas[1].agent_type, 'specbox-fase');
    assert.deepEqual(Object.keys(lineas[2]).sort(), ['at', 'by', 'measure', 'outcome', 'uc_id']);
    assert.equal(await recordCorrectionIfBlocked(base), false); // ya corregido
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('native: details va tal cual a record_enforcement_event y, sin él, la llamada es la de siempre', async () => {
  const root = carpeta();
  try {
    const config = { backendType: 'native', boardId: 'Acme/web' };
    const detalles = { agent_type: 'specbox-fase', step: 'resumen', calls: 120, minutes: 45, context_tokens: 180000 };
    const con = servidorFalso({ success: true });
    const ok = await recordEnforcementEvent({
      root, config, measure: 'subagent_budget', ucId: 'UC-15703', outcome: 'warned', details: detalles,
      env: {}, cabeceras: H, fetchImpl: con.fetchImpl,
    });
    assert.equal(ok, true);
    assert.deepEqual(con.llamadas.find((l) => l.metodo === 'tools/call').params, {
      name: 'record_enforcement_event',
      arguments: { measure: 'subagent_budget', uc_id: 'UC-15703', outcome: 'warned', board_id: 'Acme/web', details: detalles },
    });
    const sin = servidorFalso({ success: true });
    await recordEnforcementEvent({
      root, config, measure: 'spec_in_pr', ucId: 'UC-7', outcome: 'blocked', env: {}, cabeceras: H, fetchImpl: sin.fetchImpl,
    });
    assert.deepEqual(sin.llamadas.find((l) => l.metodo === 'tools/call').params.arguments, {
      measure: 'spec_in_pr', uc_id: 'UC-7', outcome: 'blocked', board_id: 'Acme/web',
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('UC-17701: pararse con motivo es la última medida y nace en «warn», también en un tablero nuevo', () => {
  assert.equal(Object.keys(CATALOG).at(-1), 'stop_reason');
  for (const origin of ['new', 'existing']) assert.equal(modoDe({ origin, modos: {} }, 'stop_reason'), 'warn');
});
