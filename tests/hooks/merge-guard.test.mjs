/**
 * UC-12401 — lo que se fusiona está demostrado (medida closing_evidence, hook merge-guard).
 *
 * merge-guard real sobre un proyecto FreeForm con su doc/tracking/items.json:
 * - AC-03: una UC con una prueba de aceptación que falla (su criterio marcado con passed: false) no
 *   llega a fusionarse en «block», y el mensaje dice qué criterio falla y por qué.
 * - AC-06: en «warn» avisa y deja fusionar; una UC empezada antes de que la medida bloqueara avisa.
 * - Sin UC activa, con la medida apagada o con todo demostrado, calla.
 *
 * UC-14903 (medida human_acceptance, que sustituye a independent_review de UC-12402):
 * - fuera de «agresivo», en native, hace falta que una persona acepte; en «agresivo» y en FreeForm no
 *   se pide nada más, y los veredictos de un agente (el evaluador retirado) no cuentan;
 * - AC-02: sin veredicto la fusión sigue sin aviso, también con la medida antigua guardada en «block»;
 * - una persona que devuelve la UC la detiene en «block».
 * Ejecutar: node --test tests/hooks/merge-guard.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closingEvidence, freeformCriteria, startedBeforeBlock } from '../../.claude/hooks/lib/closing-evidence.mjs';
import { humanAcceptance } from '../../.claude/hooks/lib/human-acceptance.mjs';
import { MEASURES as POLICY_MEASURES, modosDe } from '../../.claude/hooks/lib/enforcement-policy.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/merge-guard.mjs');
const BLOCK_SINCE = '2026-11-18T10:00:00+00:00';
const PASS = { type: 'test', label: 'cobra', passed: true };

const UC = { id: 'uc701', name: 'UC-701: Cobrar', state: 'review', labels: ['UC'], meta: { uc_id: 'UC-701' } };
const ac = (n, state, evidence) => ({
  id: `ac${n}`,
  name: `[AC-0${n}] Criterio ${n}`,
  state,
  labels: ['AC'],
  parent_id: 'uc701',
  meta: { ac_id: `AC-0${n}`, ...(evidence ? { evidence, verdict: { passed: state === 'done' } } : {}) },
});

function project({ mode = 'block', review = 'off', reviewKey = 'human_acceptance', level = '', items, marker = { uc_id: 'UC-701', started_at: '2026-11-19T09:00:00+00:00' } }) {
  const dir = mkdtempSync(join(tmpdir(), 'merge-guard-'));
  spawnSync('git', ['init', '-q', '-b', 'feature/UC-701-x'], { cwd: dir });
  const files = {
    '.claude/settings.local.json': { specbox: { backend_type: 'freeform', ...(level ? { autopilot: { level } } : {}) } },
    'doc/tracking/policy.json': {
      schema: 1, origin: 'existing', skips: [],
      measures: {
        closing_evidence: { mode, ...(mode === 'block' ? { block_since: BLOCK_SINCE } : {}) },
        [reviewKey]: { mode: review, ...(review === 'block' ? { block_since: BLOCK_SINCE } : {}) },
        sealed_exam: { mode: 'off' }, // UC-17303 tiene las suyas en uc-17303-examen-cambiado.test.mjs
      },
    },
    'doc/tracking/items.json': items,
    ...(marker ? { '.quality/active_uc.json': marker } : {}),
  };
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), JSON.stringify(content));
  }
  return dir;
}

function merge(dir, command = 'gh pr merge 12 --squash --delete-branch') {
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: dir,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: dir }),
    encoding: 'utf8',
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off' },
  });
  let note = '';
  try { note = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { code: r.status, stderr: r.stderr, note };
}

test('AC-03: un criterio con la prueba que falla detiene la fusión en «block» y dice cuál', () => {
  const dir = project({ items: [UC, ac(1, 'done', [PASS]), ac(2, 'backlog', [{ ...PASS, passed: false }])] });
  try {
    const r = merge(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /closing_evidence/);
    assert.match(r.stderr, /UC-701: 1 de 2 criterios sin demostrar: AC-02 \(sin marcar\)/);
    assert.match(r.stderr, /mark_ac/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un criterio hecho sin recibo que pase también detiene la fusión', () => {
  const dir = project({ items: [UC, ac(1, 'done', [{ ...PASS, passed: false }]), ac(2, 'done', [])] });
  try {
    const r = merge(dir);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /AC-01 \(con evidencia que falla\), AC-02 \(sin evidencia\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-06: en «warn» avisa y deja fusionar', () => {
  const dir = project({ mode: 'warn', items: [UC, ac(1, 'backlog')] });
  try {
    const r = merge(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /«warn»: la fusión sigue/);
    assert.match(r.note, /AC-01 \(sin marcar\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('AC-06: una UC empezada antes de que la medida bloqueara avisa y no se detiene', () => {
  const dir = project({ items: [UC, ac(1, 'backlog')], marker: { uc_id: 'UC-701', started_at: '2026-11-17T09:00:00+00:00' } });
  try {
    const r = merge(dir);
    assert.equal(r.code, 0);
    assert.match(r.note, /anterior a la regla closing_evidence/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('todo demostrado, sin UC activa o con la medida apagada: calla', () => {
  for (const opts of [
    { items: [UC, ac(1, 'done', [PASS])] },
    { items: [UC, ac(1, 'backlog')], marker: null },
    { mode: 'off', items: [UC, ac(1, 'backlog')] },
  ]) {
    const dir = project(opts);
    try {
      const r = merge(dir);
      assert.equal(r.code, 0);
      assert.equal(r.note, '');
      assert.equal(r.stderr, '');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('otros comandos no le importan', () => {
  const dir = project({ items: [UC, ac(1, 'backlog')] });
  try {
    const r = merge(dir, 'gh pr view 12');
    assert.equal(r.code, 0);
    assert.equal(r.stderr, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los criterios de FreeForm: evidencia desconocida si el criterio no la guarda', () => {
  const acs = freeformCriteria([UC, ac(1, 'done'), ac(2, 'done', [PASS])], 'UC-701');
  assert.deepEqual(acs, [
    { ac_id: 'AC-01', done: true, evidence: null },
    { ac_id: 'AC-02', done: true, evidence: [PASS] },
  ]);
  assert.equal(closingEvidence(acs).ok, true);
  assert.equal(freeformCriteria([UC], 'UC-999'), null);
  assert.equal(startedBeforeBlock('2026-11-17T00:00:00Z', BLOCK_SINCE), true);
  assert.equal(startedBeforeBlock(undefined, BLOCK_SINCE), false);
});

// ── UC-14903: human_acceptance ───────────────────────────────────────

const AGENT = (verdict, at = '2026-11-19T10:00:00Z') => ({ verdict, independent: true, at, by_kind: 'agent', ...(verdict === 'returned' ? { reason: 'falta el caso vacío' } : {}) });
const ucWith = (verdicts) => ({ ...UC, meta: { ...UC.meta, review_verdicts: verdicts } });

test('UC-14903 AC-02: sin veredicto la fusión sigue sin aviso, también con la medida antigua en «block»', () => {
  for (const reviewKey of ['human_acceptance', 'independent_review']) {
    for (const level of ['', 'equilibrado', 'agresivo']) {
      const dir = project({ mode: 'off', review: 'block', reviewKey, level, items: [UC, ac(1, 'done', [PASS])] });
      try {
        const r = merge(dir);
        assert.equal(r.code, 0, `${reviewKey} ${level}`);
        assert.equal(r.note, '', `${reviewKey} ${level}`);
        assert.equal(r.stderr, '', `${reviewKey} ${level}`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
});

test('UC-14903: el «aceptada» o el «devuelta» de un evaluador ya no cuenta', () => {
  const dir = project({ mode: 'off', review: 'block', level: 'agresivo', items: [ucWith([AGENT('accepted'), AGENT('returned', '2026-11-19T11:00:00Z')]), ac(1, 'done', [PASS])] });
  try {
    const r = merge(dir);
    assert.equal(r.code, 0);
    assert.equal(r.note, '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('UC-14903: una persona que devuelve la UC detiene la fusión en «block» y avisa en «warn»', () => {
  const back = { verdict: 'returned', by_kind: 'person', reason: 'el total no cuadra', at: '2026-11-19T11:00:00Z' };
  for (const [review, code] of [['block', 2], ['warn', 0]]) {
    const dir = project({ mode: 'off', review, level: 'agresivo', items: [ucWith([back]), ac(1, 'done', [PASS])] });
    try {
      const r = merge(dir);
      assert.equal(r.code, code, review);
      const text = review === 'block' ? r.stderr : r.note;
      assert.match(text, /human_acceptance/);
      assert.match(text, /Una persona devolvió la UC: el total no cuadra/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('UC-14903: la regla por nivel — fuera de «agresivo», en native, hace falta la persona', () => {
  for (const level of ['', 'conservador', 'equilibrado']) {
    assert.equal(humanAcceptance({ verdicts: [AGENT('accepted')], level, backendType: 'native' }).reason_code, 'no_person_acceptance', level);
    assert.equal(humanAcceptance({ humanAcceptance: { by: 'Ana' }, verdicts: [], level, backendType: 'native' }).ok, true, level);
  }
  assert.equal(humanAcceptance({ verdicts: [], level: 'agresivo', backendType: 'native' }).ok, true);
  assert.equal(humanAcceptance({ verdicts: [], level: 'equilibrado', backendType: 'freeform' }).ok, true);
});

test('UC-14903: la medida antigua guardada se lee como la nueva, y la nueva manda si tiene modo', () => {
  assert.equal('independent_review' in POLICY_MEASURES, false);
  assert.equal(POLICY_MEASURES.human_acceptance, 'warn');
  const antigua = modosDe({ origin: 'existing', measures: { independent_review: { mode: 'block', block_since: BLOCK_SINCE } } }, 'native');
  assert.equal(antigua.modos.human_acceptance, 'block');
  assert.equal(antigua.bloqueaDesde.human_acceptance, BLOCK_SINCE);
  assert.equal('independent_review' in antigua.modos, false);
  const ambas = modosDe({ origin: 'existing', measures: { independent_review: { mode: 'block' }, human_acceptance: { mode: 'off' } } }, 'native');
  assert.equal(ambas.modos.human_acceptance, 'off');
});
