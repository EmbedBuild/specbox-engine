/**
 * Avisos de hook que se repetían (US-158 · UC-15806): el ayudante lib/aviso-una-vez.mjs y los hooks que lo usan.
 * Un aviso sale la primera vez de la sesión y no las siguientes; otra sesión, o una entrada sin sesión, lo vuelve
 * a ver.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { primeraVez, huella } from '../../.claude/hooks/lib/aviso-una-vez.mjs';

const HOOKS = resolve(fileURLToPath(import.meta.url), '../../../.claude/hooks');

function carpeta(prefijo = 'aviso-una-vez-') {
  const dir = mkdtempSync(join(tmpdir(), prefijo));
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), contenido);
  };
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'feature/UC-1');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  return { dir, escribir, git, fin: () => rmSync(dir, { recursive: true, force: true }) };
}

function hook(nombre, dir, entrada, env = {}) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${nombre}.mjs`)], {
    cwd: dir,
    input: JSON.stringify({ cwd: dir, ...entrada }),
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off', SPECBOX_RESERVATION_CHECK: 'off', ...env },
  });
  const salida = (r.stdout || '').trim();
  return { code: r.status, aviso: salida ? JSON.parse(salida).hookSpecificOutput?.additionalContext || '' : '', stderr: r.stderr || '' };
}

test('primeraVez: la primera vez sí, la segunda no, otra clave u otra sesión sí, y sin sesión siempre', () => {
  const c = carpeta();
  try {
    assert.equal(primeraVez('s1', 'checkpoint-demo', c.dir), true);
    assert.equal(primeraVez('s1', 'checkpoint-demo', c.dir), false);
    assert.equal(primeraVez('s1', 'otra', c.dir), true);
    assert.equal(primeraVez('s2', 'checkpoint-demo', c.dir), true);
    assert.equal(primeraVez('', 'checkpoint-demo', c.dir), true);
    assert.equal(primeraVez(undefined, 'checkpoint-demo', c.dir), true);
    assert.match(readFileSync(join(c.dir, '.quality/.gitignore'), 'utf8'), /^avisos\/$/m, 'las marcas no van a git');
  } finally {
    c.fin();
  }
});

test('primeraVez: una sesión o una clave con barras no sale de .quality/avisos', () => {
  const c = carpeta();
  try {
    assert.equal(primeraVez('../../fuera', '../x/y', c.dir), true);
    assert.equal(primeraVez('../../fuera', '../x/y', c.dir), false);
  } finally {
    c.fin();
  }
});

test('huella: la misma lista da la misma huella y otra lista, otra', () => {
  assert.equal(huella('a\nb'), huella('a\nb'));
  assert.notEqual(huella('a\nb'), huella('a\nc'));
});

// --- checkpoint-freshness-guard (K-03) ---

const commit = (dir, sesion, command = 'git commit -m x') => hook('checkpoint-freshness-guard', dir, {
  hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, session_id: sesion,
});

test('checkpoint: avisa en el primer commit de la sesión y calla en los siguientes', () => {
  const c = carpeta();
  try {
    c.escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    assert.match(commit(c.dir, 's1').aviso, /no tiene checkpoint/);
    assert.equal(commit(c.dir, 's1').aviso, '');
    assert.match(commit(c.dir, 's2').aviso, /no tiene checkpoint/, 'otra sesión lo vuelve a ver');
  } finally {
    c.fin();
  }
});

test('checkpoint: una orden que no es un commit no avisa, aunque el registro no la filtre', () => {
  const c = carpeta();
  try {
    c.escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    assert.equal(commit(c.dir, 's1', 'git push origin feature/UC-1').aviso, '');
    assert.equal(commit(c.dir, 's1', 'ls -la').aviso, '');
  } finally {
    c.fin();
  }
});

test('checkpoint: el de la UC de un satélite cuenta si está en el orquestador', () => {
  const orq = carpeta('aviso-orq-');
  const sat = carpeta('aviso-sat-');
  try {
    orq.escribir('.quality/evidence/demo/checkpoint.json', JSON.stringify({ phase: 1, phase_name: 'x' }));
    sat.escribir('.claude/project-config.json', JSON.stringify({ multirepo: { enabled: true, role: 'satellite', orchestrator: orq.dir } }));
    sat.escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    assert.equal(commit(sat.dir, 's1').aviso, '', 'el checkpoint del orquestador es reciente');
  } finally {
    orq.fin();
    sat.fin();
  }
});

// --- file-ownership-guard (K-04): el mapa viaja con los hooks ---

function proyectoConHooks({ conMapa }) {
  const c = carpeta('propiedad-');
  cpSync(HOOKS, join(c.dir, '.claude/hooks'), { recursive: true, filter: (src) => !src.endsWith('.test.mjs') });
  if (conMapa) copyFileSync(join(HOOKS, '../skills/implement/file-ownership.md'), join(c.dir, '.claude/hooks/file-ownership.md'));
  c.escribir('.quality/active_agent.json', JSON.stringify({ agent: 'AG-01', feature_slug: 'demo', phase: 'feature', started_at: 'now' }));
  return c;
}

const escribeComo = (c, sesion, ruta = 'test/foo.dart') => {
  const r = spawnSync(process.execPath, [join(c.dir, '.claude/hooks/file-ownership-guard.mjs')], {
    cwd: c.dir,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: ruta }, cwd: c.dir, session_id: sesion }),
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, SPECBOX_ENFORCEMENT_POLICY: 'off', SPECBOX_RESERVATION_CHECK: 'off' },
  });
  const salida = (r.stdout || '').trim();
  return salida ? JSON.parse(salida).hookSpecificOutput?.additionalContext || '' : '';
};

test('propiedad: un proyecto sin la skill en su carpeta usa el mapa que instalan los hooks', () => {
  const c = proyectoConHooks({ conMapa: true });
  try {
    assert.match(escribeComo(c, 's1'), /fuera de lo que le toca/);
  } finally {
    c.fin();
  }
});

test('propiedad: sin ningún mapa, «sin mapa de propiedad» sale una vez por sesión', () => {
  const c = proyectoConHooks({ conMapa: false });
  try {
    assert.match(escribeComo(c, 's1'), /sin mapa de propiedad/);
    assert.equal(escribeComo(c, 's1', 'lib/otra.dart'), '');
    assert.match(escribeComo(c, 's2'), /sin mapa de propiedad/);
  } finally {
    c.fin();
  }
});

// --- «No hay UC activa» en un satélite (K-05, opción a) ---

function satelite() {
  const orq = carpeta('k05-orq-');
  const sat = carpeta('k05-sat-');
  sat.escribir('.claude/project-config.json', JSON.stringify({
    boardId: 'EmbedBuild/demo', backend_type: 'native', multirepo: { enabled: true, role: 'satellite', orchestrator: orq.dir },
  }));
  sat.escribir('README.md', 'x\n');
  sat.git('add', '-A');
  sat.git('commit', '-qm', 'base');
  return { orq, sat, fin: () => { orq.fin(); sat.fin(); } };
}

test('commit en un satélite sin UC en su carpeta: dice dónde falta y dónde arrancarla', () => {
  const s = satelite();
  try {
    const r = hook('commit-spec-guard', s.sat.dir, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, session_id: 's1' });
    assert.match(r.aviso, /No hay UC activa en esta carpeta/);
    assert.match(r.aviso, /start_uc desde aquí/);
  } finally {
    s.fin();
  }
});

test('código en un satélite sin UC en su carpeta: spec-guard dice lo mismo', () => {
  const s = satelite();
  try {
    s.sat.escribir('src/a.ts', 'export {};\n');
    const r = hook('spec-guard', s.sat.dir, { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: join(s.sat.dir, 'src/a.ts') }, session_id: 's1' });
    assert.match(r.aviso, /sin UC activa en esta carpeta/);
    assert.match(r.aviso, /start_uc desde aquí/);
  } finally {
    s.fin();
  }
});

test('commit fuera de un satélite sin UC: el aviso de siempre', () => {
  const c = carpeta();
  try {
    c.escribir('.claude/project-config.json', JSON.stringify({ boardId: 'EmbedBuild/demo', backend_type: 'native' }));
    const r = hook('commit-spec-guard', c.dir, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, session_id: 's1' });
    assert.match(r.aviso, /No hay UC activa \(board/);
  } finally {
    c.fin();
  }
});

test('checkpoint: commit-spec-guard y checkpoint-freshness-guard avisan una sola vez entre los dos', () => {
  const c = carpeta();
  try {
    c.escribir('.claude/project-config.json', JSON.stringify({ boardId: 'EmbedBuild/demo', backend_type: 'native' }));
    c.escribir('.quality/active_uc.json', JSON.stringify({ uc_id: 'UC-1', feature: 'demo' }));
    const antes = hook('commit-spec-guard', c.dir, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, session_id: 's1' });
    assert.match(antes.aviso, /no tiene checkpoint/);
    assert.equal(commit(c.dir, 's1').aviso, '');
    const otra = hook('commit-spec-guard', c.dir, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m y' }, session_id: 's1' });
    assert.doesNotMatch(otra.aviso, /no tiene checkpoint/);
  } finally {
    c.fin();
  }
});

// --- Registro de lecturas por sesión (K-08): la puerta no cambia ---

const lee = (dir, cwd, sesion, ruta) => spawnSync(process.execPath, [join(HOOKS, 'read-tracker.mjs')], {
  cwd, input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: ruta }, cwd, session_id: sesion }), encoding: 'utf8',
});
const edita = (cwd, sesion, ruta) => spawnSync(process.execPath, [join(HOOKS, 'quality-first-guard.mjs')], {
  cwd, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: ruta }, cwd, session_id: sesion }), encoding: 'utf8',
});

test('lecturas: lo leído desde el satélite cuenta al escribir desde el orquestador, en la misma sesión', () => {
  const orq = carpeta('k08-orq-');
  const sat = carpeta('k08-sat-');
  try {
    sat.escribir('.claude/project-config.json', JSON.stringify({ multirepo: { enabled: true, role: 'satellite', orchestrator: orq.dir } }));
    sat.escribir('src/a.ts', 'export const a = 1;\n');
    const fichero = join(sat.dir, 'src/a.ts');
    lee(sat.dir, sat.dir, 's1', fichero);
    assert.ok(readFileSync(join(orq.dir, '.quality/read_tracker/s1.jsonl'), 'utf8').includes(fichero), 'el registro, en el orquestador');
    assert.match(readFileSync(join(orq.dir, '.quality/.gitignore'), 'utf8'), /^read_tracker\/$/m);
    assert.equal(edita(sat.dir, 's1', fichero).status, 0, 'desde el satélite');
    assert.equal(edita(orq.dir, 's1', fichero).status, 0, 'desde el orquestador');
  } finally {
    orq.fin();
    sat.fin();
  }
});

test('lecturas: lo leído en otra sesión no cuenta, y un fichero sin leer sigue detenido', () => {
  const c = carpeta('k08-');
  try {
    c.escribir('src/a.ts', 'x\n');
    c.escribir('src/b.ts', 'y\n');
    lee(c.dir, c.dir, 's1', join(c.dir, 'src/a.ts'));
    assert.equal(edita(c.dir, 's1', join(c.dir, 'src/a.ts')).status, 0);
    assert.equal(edita(c.dir, 's2', join(c.dir, 'src/a.ts')).status, 2, 'otra sesión no la leyó');
    assert.equal(edita(c.dir, 's1', join(c.dir, 'src/b.ts')).status, 2, 'sin leer');
  } finally {
    c.fin();
  }
});

test('lecturas: el registro compartido de antes sigue contando (la puerta no se vuelve más estricta)', () => {
  const c = carpeta('k08-antiguo-');
  try {
    c.escribir('src/a.ts', 'x\n');
    c.escribir('.quality/read_tracker.jsonl', `${JSON.stringify({ file: join(c.dir, 'src/a.ts') })}\n`);
    assert.equal(edita(c.dir, 's9', join(c.dir, 'src/a.ts')).status, 0);
  } finally {
    c.fin();
  }
});

// --- app-docs-sync-guard (K-12) ---

test('APP-DOCS-SYNC: avisa una vez por sesión y desfase; otro desfase vuelve a avisar y block_on_drift bloquea siempre', () => {
  const c = carpeta();
  const prd = (texto) => c.escribir('doc/app/app_prd.md', `<!-- @specbox:zone start kind="manual" id="vision" -->\n${texto}\n<!-- @specbox:zone end -->\n`);
  const docs = (sesion) => hook('app-docs-sync-guard', c.dir, {
    hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m x' }, session_id: sesion,
  });
  try {
    prd('Visión');
    c.escribir('.quality/app_docs_sync.lock', JSON.stringify({ signatures: { app_prd: 'abcd'.repeat(16) } }));
    assert.match(docs('s1').aviso, /APP-DOCS-SYNC/);
    assert.equal(docs('s1').aviso, '', 'el mismo desfase, en la misma sesión, no se repite');
    assert.match(docs('s2').aviso, /APP-DOCS-SYNC/, 'otra sesión lo ve');
    prd('Visión nueva');
    assert.match(docs('s1').aviso, /APP-DOCS-SYNC/, 'otro desfase vuelve a avisar');
    c.escribir('.claude/settings.local.json', JSON.stringify({ specbox: { app_docs_sync: { block_on_drift: true } } }));
    for (let i = 0; i < 2; i += 1) assert.equal(docs('s1').code, 2, 'en block, cada commit se detiene');
  } finally {
    c.fin();
  }
});
