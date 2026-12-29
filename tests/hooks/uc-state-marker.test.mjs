/**
 * UC-12216 — con el MCP remoto, la UC activa queda marcada en el proyecto.
 *
 * start_uc devuelve `active_uc_marker`; el hook uc-state-marker lo escribe en .quality/active_uc.json.
 * complete_uc y release_uc lo borran si es de esa UC. Con el marcador, spec-guard deja de avisar
 * «código sin UC activa». Ejecutar: node --test tests/hooks/uc-state-marker.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearMarker, isError, markerFrom, topObject } from '../../.claude/hooks/lib/uc-state.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/uc-state-marker.mjs');
const SPEC_GUARD = join(repoRoot, '.claude/hooks/spec-guard.mjs');

const MARKER = {
  uc_id: 'UC-12216',
  board_id: 'EmbedBuild/specbox-manager',
  feature: 'UC-12216',
  us_id: 'US-122',
  started_at: '2026-11-18T10:00:00+00:00',
  reservation: { uc_id: 'UC-12216', developer_id: 'jesusperezdeveloper', reserved_at: '2026-11-18T10:00:00+00:00', backend: 'native' },
};

/** Lo que devuelve el MCP remoto, como contenido de texto de MCP. */
const remote = (body) => [{ type: 'text', text: JSON.stringify(body) }];

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'uc-state-marker-'));
  spawnSync('git', ['init', '-q', '-b', 'feature/UC-12216-x'], { cwd: dir });
  mkdirSync(join(dir, '.claude'), { recursive: true });
  writeFileSync(join(dir, '.claude/project-config.json'), JSON.stringify({ boardId: 'EmbedBuild/specbox-manager', backend_type: 'native' }));
  return {
    dir,
    marker: () => (existsSync(join(dir, '.quality/active_uc.json')) ? JSON.parse(readFileSync(join(dir, '.quality/active_uc.json'), 'utf-8')) : null),
    done: () => rmSync(dir, { recursive: true, force: true }),
  };
}

function hook(p, tool, input, response, sesion) {
  const payload = {
    hook_event_name: 'PostToolUse', session_id: sesion, tool_name: `mcp__SpecBox-MCP__${tool}`,
    tool_input: input, tool_response: response, cwd: p.dir,
  };
  const res = spawnSync(process.execPath, [HOOK], { cwd: p.dir, input: JSON.stringify(payload), encoding: 'utf8' });
  return { code: res.status, out: res.stdout, err: res.stderr };
}

test('start_uc con el MCP remoto deja el marcador con la UC, la historia y la reserva (AC-01)', () => {
  const p = project();
  try {
    const r = hook(p, 'start_uc', { board_id: 'EmbedBuild/specbox-manager', uc_id: 'UC-12216' },
      remote({ uc_id: 'UC-12216', status: 'in_progress', acceptance_criteria: [], active_uc_marker: MARKER }));
    assert.equal(r.code, 0);
    assert.equal(r.out, ''); // no escribe al agente
    assert.deepEqual(p.marker(), MARKER);
  } finally {
    p.done();
  }
});

test('complete_uc y release_uc borran el marcador de esa UC, no el de otra (AC-02)', () => {
  const p = project();
  try {
    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }));
    hook(p, 'complete_uc', { uc_id: 'UC-99999' }, remote({ uc_id: 'UC-99999', completed_at: 'x' }));
    assert.equal(p.marker()?.uc_id, 'UC-12216'); // completar otra UC no lo toca
    hook(p, 'complete_uc', { uc_id: 'UC-12216' }, remote({ uc_id: 'UC-12216', completed_at: 'x', us_all_done: false }));
    assert.equal(p.marker(), null);

    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }));
    hook(p, 'release_uc', { uc_id: 'UC-12216' }, { structuredContent: { success: true, uc_id: 'UC-12216' } });
    assert.equal(p.marker(), null);
  } finally {
    p.done();
  }
});

// UC-15704 (caso límite aceptado en el plan): una UC reabierta empieza su cuenta de CI completos de cero.
test('al cerrar la UC su cuenta de CI se borra', () => {
  const p = project();
  try {
    const cuenta = (uc) => join(p.dir, '.quality/ci_rondas', `${uc}.jsonl`);
    mkdirSync(join(p.dir, '.quality/ci_rondas'), { recursive: true });
    for (const uc of ['UC-12216', 'UC-99999']) writeFileSync(cuenta(uc), '{"tipo":"ronda","resultado":"rojo"}\n');
    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }));
    hook(p, 'complete_uc', { uc_id: 'UC-12216' }, remote({ error: 'Backend credentials not configured' }));
    assert.ok(existsSync(cuenta('UC-12216')), 'un error de complete_uc no la borra');
    hook(p, 'release_uc', { uc_id: 'UC-12216' }, { structuredContent: { success: true, uc_id: 'UC-12216' } });
    assert.ok(existsSync(cuenta('UC-12216')), 'soltar la reserva no cierra la UC: la cuenta sigue');
    hook(p, 'complete_uc', { uc_id: 'UC-12216' }, remote({ uc_id: 'UC-12216', completed_at: 'x' }));
    assert.equal(existsSync(cuenta('UC-12216')), false, 'cerrar la UC borra su cuenta');
    assert.ok(existsSync(cuenta('UC-99999')), 'la de otra UC se queda');
    hook(p, 'complete_uc', { uc_id: '../UC-99999' }, remote({ uc_id: '../UC-99999', completed_at: 'x' }));
    assert.ok(existsSync(cuenta('UC-99999')), 'un id que no es de una UC no borra nada');
  } finally {
    p.done();
  }
});

test('un error de la tool no escribe ni borra nada', () => {
  const p = project();
  try {
    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ error: 'UC-12216 ya está reservada', code: 'ALREADY_RESERVED' }));
    assert.equal(p.marker(), null);
    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }));
    hook(p, 'complete_uc', { uc_id: 'UC-12216' }, remote({ error: 'Backend credentials not configured' }));
    assert.equal(p.marker()?.uc_id, 'UC-12216');
    hook(p, 'release_uc', { uc_id: 'UC-12216' }, { structuredContent: { success: false, code: 'NOT_OWNER' } });
    assert.equal(p.marker()?.uc_id, 'UC-12216');
  } finally {
    p.done();
  }
});

// UC-17703: solo la sesión que lleva la UC dice que se ha parado sin motivo.
test('el marcador guarda la sesión que lleva la UC: la que la empezó o la última que la cambió', () => {
  const p = project();
  const ruta = join(p.dir, '.quality/active_uc.json');
  const FECHA = new Date('2026-11-18T10:00:00Z');
  const lleva = () => p.marker().session_id;
  try {
    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }), 'sesion-1');
    assert.deepEqual(p.marker(), { ...MARKER, session_id: 'sesion-1' });
    utimesSync(ruta, FECHA, FECHA);

    hook(p, 'get_uc', { uc_id: 'UC-12216' }, remote({ uc_id: 'UC-12216' }), 'sesion-2');
    assert.equal(lleva(), 'sesion-1', 'leerla no la hace suya');
    hook(p, 'mark_ac_batch', { uc_id: 'UC-99999' }, remote({ uc_id: 'UC-99999', details: [] }), 'sesion-2');
    assert.equal(lleva(), 'sesion-1', 'cambiar otra UC, tampoco');
    hook(p, 'mark_ac_batch', { uc_id: 'UC-12216' }, remote({ error: 'sin permiso' }), 'sesion-2');
    assert.equal(lleva(), 'sesion-1', 'ni un cambio que no entró');

    hook(p, 'mark_ac_batch', { uc_id: 'UC-12216' }, remote({ uc_id: 'UC-12216', details: [] }), 'sesion-2');
    assert.equal(lleva(), 'sesion-2');
    hook(p, 'attach_evidence', { target_id: 'UC-12216', target_type: 'uc' }, remote({ success: true }), 'sesion-3');
    assert.deepEqual(p.marker(), { ...MARKER, session_id: 'sesion-3' }, 'lo demás del marcador sigue igual');
    assert.equal(statSync(ruta).mtimeMs, FECHA.getTime(), 'la fecha dice desde cuándo está activa: se conserva');
  } finally {
    p.done();
  }
});

test('con el marcador escrito, spec-guard deja de avisar «código sin UC activa» (AC-03)', () => {
  const p = project();
  try {
    const write = (file) => spawnSync(process.execPath, [SPEC_GUARD], {
      cwd: p.dir,
      input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(p.dir, file) } }),
      encoding: 'utf8',
      // Sin preguntar al tablero (UC-12217): la prueba no sale de la máquina ni usa su credencial.
      env: { ...process.env, SPECBOX_ENGINE_MCP_URL: '', DEV_ENGINE_MCP_URL: '', SPECBOX_RESERVATION_CHECK: 'off', SPECBOX_HOME: p.dir },
    });
    const sin = write('src/app.ts');
    assert.match(`${sin.stdout}${sin.stderr}`, /código sin UC activa/);

    hook(p, 'start_uc', { uc_id: 'UC-12216' }, remote({ active_uc_marker: MARKER }));
    const con = write('src/app.ts');
    assert.equal(con.status, 0);
    assert.doesNotMatch(`${con.stdout}${con.stderr}`, /sin UC activa/);
  } finally {
    p.done();
  }
});

test('las piezas puras leen cualquier forma de respuesta del MCP (AC-04)', () => {
  assert.deepEqual(topObject({ structuredContent: { a: 1 } }), { a: 1 });
  assert.deepEqual(topObject(remote({ a: 2 })), { a: 2 });
  assert.deepEqual(topObject({ content: [{ type: 'text', text: '{"a":3}' }] }), { a: 3 });
  assert.equal(isError({ isError: true, content: [{ type: 'text', text: 'boom' }] }), true);
  assert.equal(isError(remote({ uc_id: 'UC-1', acceptance_criteria: [{ verdict: { error: 'anidado' } }] })), false);
  assert.equal(markerFrom(remote({ active_uc_marker: { uc_id: 'no-es-una-uc' } })), null);
  assert.equal(markerFrom(remote({ active_uc_marker: null })), null);
  const dir = mkdtempSync(join(tmpdir(), 'uc-state-'));
  try {
    assert.equal(clearMarker(dir, 'UC-1'), false); // no había nada
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('UC-17701: start_uc, complete_uc y release_uc cambian las UC que lleva la sesión; un error, no', () => {
  const p = project();
  const sesion = '3f2c9a1e-7b44-4d2a-9c11-0a5b6e7d8f90';
  const ucs = () => JSON.parse(readFileSync(join(p.dir, '.quality/parada', `${sesion}.json`), 'utf-8')).ucs;
  const lleva = () => ucs().map((u) => u.id);
  const usa = (tool, uc, respuesta) => {
    const r = hook(p, tool, { uc_id: uc }, remote(respuesta), sesion);
    assert.deepEqual([r.code, r.out, r.err], [0, '', '']);
  };
  const arrancada = (uc) => ({ uc_id: uc, epic_id: 'EP-12', active_uc_marker: { ...MARKER, uc_id: uc } });
  try {
    usa('start_uc', 'UC-12216', arrancada('UC-12216'));
    assert.deepEqual([ucs()[0].id, ucs()[0].us, ucs()[0].ep], ['UC-12216', 'US-122', 'EP-12']); // la historia, del marcador
    usa('start_uc', 'UC-12217', arrancada('UC-12217'));
    usa('start_uc', 'UC-12218', { error: 'la lleva otra persona' });
    usa('complete_uc', 'UC-12216', { error: 'faltan criterios' });
    assert.deepEqual(lleva(), ['UC-12216', 'UC-12217']);
    usa('complete_uc', 'UC-12216', { success: true });
    assert.deepEqual(lleva(), ['UC-12217']);
    usa('release_uc', 'UC-12217', { success: true });
    assert.deepEqual(lleva(), []);
  } finally {
    p.done();
  }
});
