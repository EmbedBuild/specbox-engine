/**
 * UC-15701 (US-157): con una UC activa, el trabajo de una fase se lanza con el agente de fase y su encargo no pide
 * lanzar las pruebas del CI local (hook subagent-launch-guard, PreToolUse de Agent|Task, medida `subagent_launch`).
 *
 * Cada prueba lanza el hook como Claude Code: la entrada por stdin y `CLAUDE_PROJECT_DIR`, en un proyecto temporal
 * FreeForm (el modo sale de doc/tracking/policy.json y los eventos van a doc/tracking/enforcement_events.jsonl).
 *
 * - AC-03: un subagente genérico (`general-purpose` o `claude`), uno sin tipo o una bifurcación quedan bloqueados y
 *   el mensaje pide el agente de fase; uno de solo lectura o con nombre propio se lanza sin aviso.
 * - AC-07: los encargos de fase de la skill /implement, con el agente de fase, se lanzan sin aviso.
 * - AC-04: un encargo que pide lanzar la mutación, el CI local o las e2e queda bloqueado, en cualquier tipo.
 * - AC-05: un encargo que solo las prohíbe o las nombra como tema se lanza sin aviso.
 * - AC-08: cada bloqueo queda en el tablero con la medida, la UC y el tipo, sin el texto del encargo.
 * - AC-09: sin el agente de fase instalado, el genérico se lanza con el aviso de `specbox hooks update`.
 *
 * Ejecutar: node --test tests/hooks/subagent-launch-guard.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { skillText } from './lib/skill-text.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/subagent-launch-guard.mjs');
const FASE = 'Implementa la fase 2 del plan: el módulo y sus pruebas. Lanza solo el lint y las pruebas de lo que tocas.';

/** Un proyecto FreeForm temporal. `modo` = el de subagent_launch (sin él, el de partida); `viejo` = marcador de hace 25 h. */
function proyecto({ uc = true, fase = true, modo = null, viejo = false, native = false } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'launch-guard-')));
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), contenido);
  };
  escribir('README.md', 'x\n');
  if (native) {
    escribir('.claude/project-config.json', JSON.stringify({ boardId: 'EmbedBuild/demo', backend_type: 'native' }));
  } else {
    escribir('.claude/settings.local.json', JSON.stringify({ specbox: { backend_type: 'freeform' } }));
    escribir('doc/tracking/policy.json', JSON.stringify({ schema: 1, origin: 'existing', skips: [], measures: modo ? { subagent_launch: { mode: modo } } : {} }));
  }
  if (fase) escribir('.claude/agents/specbox-fase.md', '---\nname: specbox-fase\n---\nProbar es del CI local.\n');
  if (uc) {
    escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    if (viejo) {
      const hace = (Date.now() - 25 * 3600 * 1000) / 1000;
      utimesSync(join(root, '.quality/active_uc.json'), hace, hace);
    }
  }
  return {
    root,
    eventos: () => {
      const ruta = join(root, 'doc/tracking/enforcement_events.jsonl');
      return existsSync(ruta) ? readFileSync(ruta, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    },
    done: () => rmSync(root, { recursive: true, force: true }),
  };
}

/** Lanza el hook con la llamada a la herramienta `tool` (Agent por defecto). */
function lanzar(p, toolInput, { tool = 'Agent', env = {} } = {}) {
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: p.root,
    encoding: 'utf8',
    timeout: 30000,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: toolInput, cwd: p.root, session_id: 's1' }),
    // Sin preguntar al tablero: las pruebas no salen de la máquina ni usan su credencial.
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.root, SPECBOX_ENFORCEMENT_POLICY: 'off', SPECBOX_SUBAGENT_EVENTS: '', ...env },
  });
  const out = r.stdout && r.stdout.trim() ? JSON.parse(r.stdout) : null;
  return { code: r.status, out, stderr: r.stderr || '', nota: out?.hookSpecificOutput?.additionalContext ?? '' };
}

function bloqueado(r, label) {
  assert.equal(r.code, 2, `${label}: tenía que bloquear (${r.stderr || r.nota})`);
  assert.match(r.stderr, /subagent_launch/, `${label}: el motivo nombra la medida`);
}

function silencio(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.out, null, `${label}: no tenía que decir nada (${r.nota})`);
  assert.equal(r.stderr.trim(), '', label);
}

function avisa(r, label) {
  assert.equal(r.code, 0, `${label}: ${r.stderr}`);
  assert.equal(r.stderr.trim(), '', label);
  assert.equal(r.out?.hookSpecificOutput?.hookEventName, 'PreToolUse', label);
  assert.match(r.nota, /\S/, `${label}: tenía que dejar una nota`);
}

/** Todo el texto que el hook deja en el proyecto (para comprobar que el encargo no se guarda en ninguna parte). */
function textoDe(dir) {
  let todo = '';
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    todo += statSync(ruta).isDirectory() ? textoDe(ruta) : readFileSync(ruta, 'utf8');
  }
  return todo;
}

test('AC-03: con una UC activa, un subagente genérico, uno sin tipo o una bifurcación quedan bloqueados y el mensaje pide el agente de fase', () => {
  const p = proyecto();
  try {
    for (const [label, input, tool] of [
      ['general-purpose', { subagent_type: 'general-purpose', prompt: FASE }],
      ['sin tipo', { prompt: FASE }],
      ['tipo vacío', { subagent_type: '', prompt: FASE }],
      ['bifurcación (fork)', { subagent_type: 'fork', prompt: FASE }],
      ['con la herramienta «Task»', { subagent_type: 'general-purpose', prompt: FASE }, 'Task'],
    ]) {
      const r = lanzar(p, input, { tool });
      bloqueado(r, label);
      assert.match(r.stderr, /subagent_type: "specbox-fase"/, `${label}: el mensaje dice con qué se lanza una fase`);
      assert.match(r.stderr, /UC-1/, label);
    }
  } finally {
    p.done();
  }
});

test('AC-03: un subagente de solo lectura o el agente de fase se lanzan sin aviso', () => {
  const p = proyecto();
  try {
    for (const tipo of ['Explore', 'Plan', 'specbox-fase']) silencio(lanzar(p, { subagent_type: tipo, prompt: FASE }), tipo);
    assert.deepEqual(p.eventos(), []);
  } finally {
    p.done();
  }
});

test('AC-03: el tipo «claude» (el comodín con todas las herramientas) cuenta como genérico; el de la revisión por riesgo y los demás con nombre se lanzan', () => {
  const p = proyecto();
  try {
    for (const tipo of ['claude', 'Claude', ' CLAUDE ']) {
      const r = lanzar(p, { subagent_type: tipo, prompt: FASE });
      bloqueado(r, tipo);
      assert.match(r.stderr, /subagent_type: "specbox-fase"/, `${tipo}: el mensaje dice con qué se lanza una fase`);
    }
    assert.deepEqual(p.eventos().map((e) => [e.measure, e.outcome, e.agent_type]), Array(3).fill(['subagent_launch', 'blocked', 'claude']));
    for (const tipo of ['specbox-riesgo', 'claude-code-guide']) silencio(lanzar(p, { subagent_type: tipo, prompt: FASE }), tipo);
  } finally {
    p.done();
  }
});

test('AC-07: los encargos de fase de la skill /implement, lanzados con el agente de fase, pasan sin aviso', () => {
  const skill = skillText('implement');
  const plantillas = [...skill.matchAll(/^```\n((?:Execute Phase|You are AG-01)[\s\S]*?)^```/gm)].map((m) => m[1]);
  assert.equal(plantillas.length, 1, 'un solo encargo de fase, el del 5.0 (UC-15805, I-01)');
  const p = proyecto();
  try {
    for (const prompt of plantillas) silencio(lanzar(p, { subagent_type: 'specbox-fase', prompt }), prompt.split('\n')[0]);
    assert.deepEqual(p.eventos(), []);
  } finally {
    p.done();
  }
});

test('AC-04: un encargo que pide lanzar la mutación, el CI local o las e2e queda bloqueado en cualquier tipo, y el mensaje dice que las pasa el CI local', () => {
  const p = proyecto();
  try {
    for (const [tipo, prompt] of [
      ['specbox-fase', 'Implementa la fase 2 y lanza la mutación de lo cambiado.'],
      ['Explore', 'Pasa el CI local y dime qué falla.'],
      ['specbox-fase', 'Al terminar, ejecuta `npx playwright test`.'],
      ['specbox-fase', 'Usa `SPECBOX_INFECTION_FICHEROS_ENTEROS=1` para ir más rápido.'],
    ]) {
      const r = lanzar(p, { subagent_type: tipo, prompt });
      bloqueado(r, `${tipo}: ${prompt}`);
      assert.match(r.stderr, /las pasa el CI local/, `${prompt}: el mensaje dice de quién son esas pruebas`);
    }
  } finally {
    p.done();
  }
});

test('AC-05: un encargo que solo prohíbe esas pruebas o las nombra como tema se lanza sin aviso', () => {
  const p = proyecto();
  try {
    for (const prompt of [
      'Implementa la fase 2. No lances la mutación ni el CI local: son de la sesión principal.',
      'El CI local lo pasa la sesión principal; tú pasa a revisión lo que toques.',
      'El hook reconoce `bash scripts/ci-local.sh` y `pnpm ci:local`; añade sus pruebas.',
    ]) {
      silencio(lanzar(p, { subagent_type: 'specbox-fase', prompt }), prompt);
    }
  } finally {
    p.done();
  }
});

test('AC-08: cada bloqueo queda en el tablero con la medida, la UC y el tipo, sin el texto del encargo', () => {
  const p = proyecto();
  const marca = 'ZQX-ENCARGO-7781';
  try {
    bloqueado(lanzar(p, { subagent_type: 'general-purpose', prompt: `${FASE} ${marca}` }), 'tipo genérico');
    bloqueado(lanzar(p, { subagent_type: 'specbox-fase', prompt: `Lanza la mutación. ${marca}` }), 'encargo');
    bloqueado(lanzar(p, { prompt: `${FASE} ${marca}` }), 'sin tipo');
    const eventos = p.eventos();
    assert.equal(eventos.length, 3, JSON.stringify(eventos));
    assert.deepEqual(eventos.map((e) => e.agent_type), ['general-purpose', 'specbox-fase', 'general-purpose']);
    for (const e of eventos) {
      assert.equal(e.measure, 'subagent_launch');
      assert.equal(e.uc_id, 'UC-1');
      assert.equal(e.outcome, 'blocked');
      assert.deepEqual(Object.keys(e).sort(), ['agent_type', 'at', 'by', 'measure', 'outcome', 'uc_id']);
    }
    assert.ok(!textoDe(p.root).includes(marca), 'el texto del encargo no queda en ningún fichero del proyecto');
  } finally {
    p.done();
  }
});

test('AC-08: el proceso aparte del tablero native (--evento) registra la medida, la UC y el tipo', () => {
  // En native la red va en un proceso aparte que no se espera; aquí se lanza a mano sobre el tablero FreeForm.
  const p = proyecto();
  try {
    const args = { measure: 'subagent_launch', ucId: 'UC-1', outcome: 'blocked', details: { agent_type: 'general-purpose' } };
    const r = spawnSync(process.execPath, [HOOK, '--evento', p.root, JSON.stringify(args)], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(p.eventos().map((e) => [e.measure, e.uc_id, e.outcome, e.agent_type, e.by]), [
      ['subagent_launch', 'UC-1', 'blocked', 'general-purpose', 'subagent-launch-guard'],
    ]);
  } finally {
    p.done();
  }
});

test('AC-09: sin el agente de fase instalado, el genérico se lanza con el aviso de «specbox hooks update»; un encargo que pide probar sigue bloqueado', () => {
  const p = proyecto({ fase: false });
  try {
    const r = lanzar(p, { subagent_type: 'general-purpose', prompt: FASE });
    avisa(r, 'genérico sin el agente de fase');
    assert.match(r.nota, /specbox hooks update/);
    assert.deepEqual(p.eventos(), [], 'un aviso de instalación no es un bloqueo');
    const b = lanzar(p, { subagent_type: 'general-purpose', prompt: 'Lanza la mutación.' });
    bloqueado(b, 'encargo que pide la mutación, sin el agente de fase');
    assert.match(b.stderr, /las pasa el CI local/);
    assert.match(b.stderr, /specbox hooks update/);
  } finally {
    p.done();
  }
});

test('sin el agente de fase instalado no bloquea y avisa', () => {
  const p = proyecto({ fase: false });
  try {
    for (const input of [{ prompt: FASE }, { subagent_type: 'fork', prompt: FASE }, { subagent_type: 'general-purpose', prompt: FASE }]) {
      const r = lanzar(p, input);
      avisa(r, JSON.stringify(input.subagent_type));
      assert.match(r.nota, /specbox hooks update/);
      assert.match(r.nota, /specbox-fase/);
    }
  } finally {
    p.done();
  }
});

test('tipo con mayúsculas o espacios cuenta como genérico', () => {
  const p = proyecto();
  try {
    for (const tipo of ['General-Purpose ', ' FORK', 'general purpose', 'GENERAL_PURPOSE', ' \t']) {
      bloqueado(lanzar(p, { subagent_type: tipo, prompt: FASE }), JSON.stringify(tipo));
    }
    // El tipo va al tablero normalizado: el servidor solo admite letras, números, «_», «.», «:» o «-».
    assert.ok(p.eventos().every((e) => /^[a-z0-9_.:-]{1,64}$/.test(e.agent_type)), JSON.stringify(p.eventos()));
  } finally {
    p.done();
  }
});

test('marcador de más de 24 h no cuenta como UC activa', () => {
  const p = proyecto({ viejo: true });
  try {
    silencio(lanzar(p, { subagent_type: 'general-purpose', prompt: 'Lanza la mutación.' }), 'marcador viejo');
    assert.deepEqual(p.eventos(), []);
  } finally {
    p.done();
  }
});

test('sin UC activa no dice nada', () => {
  const p = proyecto({ uc: false });
  try {
    silencio(lanzar(p, { subagent_type: 'general-purpose', prompt: 'Lanza la mutación.' }), 'sin UC');
    silencio(lanzar(p, { prompt: 'Pasa el CI local.' }), 'sin UC ni tipo');
    assert.deepEqual(p.eventos(), []);
  } finally {
    p.done();
  }
});

test('medida en «warn»: nota en vez de bloqueo; en «off», nada', () => {
  const w = proyecto({ modo: 'warn' });
  try {
    const r = lanzar(w, { subagent_type: 'general-purpose', prompt: 'Lanza la mutación.' });
    avisa(r, 'warn');
    assert.match(r.nota, /subagent_launch/);
    assert.match(r.nota, /«warn»/);
    assert.deepEqual(w.eventos().map((e) => [e.measure, e.outcome, e.agent_type]), [['subagent_launch', 'warned', 'general-purpose']]);
  } finally {
    w.done();
  }
  const o = proyecto({ modo: 'off' });
  try {
    silencio(lanzar(o, { subagent_type: 'general-purpose', prompt: 'Lanza la mutación.' }), 'off');
    assert.deepEqual(o.eventos(), []);
  } finally {
    o.done();
  }
});

test('tablero native sin política guardada: bloquea por defecto, sin salir a la red', () => {
  const p = proyecto({ native: true });
  try {
    bloqueado(lanzar(p, { subagent_type: 'general-purpose', prompt: FASE }), 'native');
  } finally {
    p.done();
  }
});

test('otra herramienta no se mira', () => {
  const p = proyecto();
  try {
    silencio(lanzar(p, { command: 'echo lanza la mutación' }, { tool: 'Bash' }), 'Bash');
  } finally {
    p.done();
  }
});
