/**
 * UC-17302 (US-173) — la orden que sella el examen de una UC.
 *
 * `node .claude/hooks/lib/examen.mjs sellar --uc UC-XXXX`, sobre un repositorio de git de verdad y un MCP
 * falso: qué ficheros reúne, qué manda (rutas, huellas e identificadores, nunca contenido), cuándo se
 * niega y qué dice. Lo que guarda el servidor se prueba en tests/test_uc_17302_sello.py.
 * El contrato está en .quality/evidence/UC-17302/acceptance/contract.json.
 * Ejecutar: node --test tests/hooks/uc-17302-sello.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const ORDEN = join(repoRoot, '.claude/hooks/lib/examen.mjs');
const BOARD = 'Acme/tienda-tablero';
/** Un texto propio en cada fichero: si sale en una petición, es que ha salido contenido. */
const SECRETO = 'contenido-que-no-sale';

/** El examen de UC-701, con un fichero de cada clase, y su clase. */
const EXAMEN = {
  'tests/acceptance/features/UC-701.feature': 'pruebas_de_la_uc',
  'tests/unidad/uc-701-total.test.ts': 'pruebas_de_la_uc',
  'tests/acceptance/steps/common_steps.ts': 'pasos_compartidos',
  'tests/utilidades/fechas.ts': 'pasos_compartidos',
  '.quality/evidence/facturas/acceptance/contract.json': 'contrato',
  'scripts/ci-local.sh': 'ci_local',
  'scripts/ci-local/lib.sh': 'ci_local',
  'playwright.config.ts': 'configuracion_de_pruebas',
  '.claude/hooks/merge-guard.mjs': 'guardas',
  '.claude/settings.json': 'guardas',
};
/** Lo que no es el examen de UC-701, aunque se parezca. */
const FUERA = [
  'src/total.ts', 'README.md', 'doc/pruebas.md', 'vite.config.ts', 'scripts/importar.mjs',
  'tests/acceptance/features/UC-7011.feature', 'tests/acceptance/steps/UC-702_steps.ts', 'tests/unidad/otra.test.ts',
  'src/utils/fecha.test.ts',
  '.quality/evidence/otra/acceptance/contract.json',
];

function escribir(dir, ficheros) {
  for (const [rel, texto] of Object.entries(ficheros)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof texto === 'string' ? texto : JSON.stringify(texto, null, 2));
  }
}

function git(dir, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=Ana', '-c', 'user.email=ana@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

const contrato = (uc) => ({ schema: 1, uc_id: uc, nota: SECRETO, criteria: {} });

/**
 * Un proyecto con su rama base y, encima, la rama de UC-701 con el examen confirmado. `base` y `rama` añaden
 * ficheros a cada una; `backend` es el tablero.
 */
function proyecto({ base = {}, rama = {}, backend = 'native' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'uc-17302-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', 'git@github.com:Acme/tienda.git');
  const texto = (rel) => `// ${SECRETO} ${rel}\n`;
  escribir(dir, Object.fromEntries(FUERA.map((rel) => [rel, texto(rel)])));
  escribir(dir, {
    '.gitignore': '.quality/active_uc.json\n.claude/settings.local.json\n',
    '.claude/settings.json': { nota: SECRETO },
    '.quality/evidence/otra/acceptance/contract.json': contrato('UC-702'),
    ...base,
  });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'base');
  git(dir, 'switch', '-qc', 'feature/UC-701-total');
  escribir(dir, Object.fromEntries(Object.keys(EXAMEN).filter((rel) => rel !== '.claude/settings.json').map((rel) => [rel, texto(rel)])));
  escribir(dir, { '.quality/evidence/facturas/acceptance/contract.json': contrato('UC-701'), ...rama });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'test(UC-701): el contrato y las pruebas, antes del código');
  escribir(dir, {
    '.quality/active_uc.json': { uc_id: 'UC-701', board_id: BOARD, feature: 'facturas', reservation: { backend } },
    '.claude/settings.local.json': { specbox: { backend_type: backend } },
  });
  return dir;
}

/** Un MCP falso que apunta cada petición y contesta a seal_exam con `respuesta`. */
async function mcpFalso(respuesta) {
  const peticiones = [];
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      peticiones.push(cuerpo);
      const m = JSON.parse(cuerpo);
      if (m.id === undefined) {
        res.writeHead(202, { 'mcp-session-id': 's1' });
        return res.end();
      }
      const texto = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj) }] });
      const result = m.method === 'initialize'
        ? { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } }
        : m.params.name === 'set_auth_token' ? texto({ success: true, board_id: m.params.arguments.project_id })
          : m.params.name === 'seal_exam' ? texto(respuesta) : texto({ success: false, error: 'tool desconocida' });
      res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${server.address().port}/mcp`,
    peticiones,
    selladas: () => peticiones.map((p) => JSON.parse(p)).filter((m) => m.params?.name === 'seal_exam').map((m) => m.params.arguments),
    cerrar: () => new Promise((ok) => server.close(ok)),
  };
}

const SELLADO = { success: true, uc_id: 'UC-701', status: 'sealed', seal: { repo: 'Acme/tienda', commit: 'a'.repeat(40), by: 'ana', at: '2026-12-24T15:20:00+00:00', files: { pruebas_de_la_uc: 2 }, marks: [] } };

/** Lanza la orden en `dir`. Devuelve { code, salida, args (lo que recibió seal_exam), peticiones }. */
async function sellar(dir, { extra = [], respuesta = SELLADO, credencial = true, url } = {}) {
  const mcp = await mcpFalso(respuesta);
  const casa = mkdtempSync(join(tmpdir(), 'specbox-casa-'));
  escribir(casa, { 'bin/mcp-headers.mjs': `export async function headersFor() { return ${credencial ? "{ Authorization: 'Bearer prueba' }" : '{}'}; }\n` });
  try {
    const { code, salida } = await new Promise((ok) => {
      const hijo = spawn(process.execPath, [ORDEN, 'sellar', '--uc', 'UC-701', ...extra], {
        cwd: dir, env: { ...process.env, SPECBOX_HOME: casa, SPECBOX_MCP_URL: url || mcp.url, CLAUDE_PROJECT_DIR: dir },
      });
      let out = '';
      hijo.stdout.on('data', (c) => (out += c));
      hijo.stderr.on('data', (c) => (out += c));
      hijo.on('close', (c) => ok({ code: c, salida: out }));
    });
    const selladas = mcp.selladas();
    return { code, salida, args: selladas[0], veces: selladas.length, peticiones: mcp.peticiones };
  } finally {
    await mcp.cerrar();
    rmSync(casa, { recursive: true, force: true });
  }
}

/** `prueba(dir)` sobre un proyecto que se borra al acabar. */
async function con(opciones, prueba) {
  const dir = proyecto(opciones);
  try {
    await prueba(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const clases = (args) => Object.fromEntries(args.files.map((f) => [f.path, f.kind]));

// ── AC-01: qué es el examen ─────────────────────────────────────────────────────────────────────

test('AC-01: reúne los ficheros de las seis clases y deja fuera el código, la documentación y las pruebas de otras UC', () => con({}, async (dir) => {
  // contract: AC-01.pre1, AC-01.post1
  const r = await sellar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.deepEqual(clases(r.args), EXAMEN);
  assert.match(r.salida, /UC-701/);
}));

test('AC-01: la huella de cada fichero es su id de git en el commit que se sella', () => con({}, async (dir) => {
  // contract: AC-01.pre1, AC-01.post2
  const { args } = await sellar(dir);
  assert.equal(args.commit, git(dir, 'rev-parse', 'HEAD'));
  assert.equal(args.repo, 'Acme/tienda');
  for (const f of args.files) assert.equal(f.blob, git(dir, 'rev-parse', `HEAD:${f.path}`), f.path);
}));

test('una clase sin ficheros no impide sellar, y la orden la nombra', () => con({}, async (dir) => {
  git(dir, 'rm', '-qr', 'scripts/ci-local.sh', 'scripts/ci-local');
  git(dir, 'commit', '-qm', 'sin CI local');
  const r = await sellar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /Sin ficheros de: CI local/);
}));

test('el proyecto amplía el examen con exam.globs, leído de la rama base y no de la suya', () => con({
  base: { '.claude/settings.json': { exam: { globs: ['datos/semilla.sql'] } }, 'datos/semilla.sql': 'select 1;\n' },
  rama: { '.claude/settings.json': { exam: { globs: ['src/**'] } } },
}, async (dir) => {
  const mapa = clases((await sellar(dir)).args);
  assert.equal(mapa['datos/semilla.sql'], 'proyecto');
  assert.equal(mapa['src/total.ts'], undefined);
}));

test('la prueba de un arreglo con /fix se sella con el nombre que tenga', () => con({ rama: { 'tests/unidad/redondeo.test.ts': 'falla\n' } }, async (dir) => {
  const marcador = JSON.parse(readFileSync(join(dir, '.quality/active_uc.json'), 'utf8'));
  assert.equal(clases((await sellar(dir)).args)['tests/unidad/redondeo.test.ts'], undefined, 'fuera de /fix manda el id en su ruta');
  escribir(dir, { '.quality/active_uc.json': { ...marcador, no_prd_reason: 'Arreglo con /fix: el total se redondea mal' } });
  const mapa = clases((await sellar(dir)).args);
  assert.equal(mapa['tests/unidad/redondeo.test.ts'], 'pruebas_de_la_uc');
  assert.equal(mapa['tests/unidad/otra.test.ts'], undefined, 'una prueba que la rama no toca no es del arreglo');
}));

// ── AC-02: solo rutas, huellas e identificadores ────────────────────────────────────────────────

test('AC-02: la llamada solo lleva rutas, huellas, identificadores y el motivo', () => con({}, async (dir) => {
  // contract: AC-02.pre1, AC-02.post1
  const { args, veces } = await sellar(dir, { extra: ['--motivo', 'La prueba esperaba el total sin IVA'] });
  assert.equal(veces, 1);
  assert.deepEqual(Object.keys(args).sort(), ['board_id', 'code_files', 'commit', 'files', 'reason', 'repo', 'rule_version', 'uc_id']);
  assert.equal(args.board_id, BOARD);
  assert.match(args.rule_version, /^[0-9.-]+$/);
  for (const f of args.files) {
    assert.deepEqual(Object.keys(f).sort(), ['blob', 'kind', 'path']);
    assert.match(f.blob, /^[0-9a-f]{40}$/);
  }
}));

test('AC-02: nada del contenido de los ficheros aparece en ninguna petición', () => con({ rama: { 'src/nuevo.ts': `// ${SECRETO}\n` } }, async (dir) => {
  // contract: AC-02.pre1, AC-02.post2
  assert.match(readFileSync(join(dir, 'scripts/ci-local.sh'), 'utf8'), new RegExp(SECRETO)); // el texto está en los ficheros
  const { peticiones, veces } = await sellar(dir);
  assert.equal(veces, 1);
  for (const p of peticiones) {
    assert.doesNotMatch(p, new RegExp(SECRETO));
    assert.ok(!p.includes(dir), 'tampoco la carpeta del equipo');
  }
}));

// ── AC-03: el código que ya estaba ──────────────────────────────────────────────────────────────

test('AC-03: manda el código que ya estaba en la rama, con commit o sin él', () => con({ rama: { 'src/nuevo.ts': 'export {};\n' } }, async (dir) => {
  // contract: AC-03.pre1, AC-03.post1
  escribir(dir, { 'src/total.ts': 'export const total = 1;\n', 'src/sin seguir ñ.ts': 'export {};\n' });
  const { args } = await sellar(dir, { respuesta: { ...SELLADO, seal: { ...SELLADO.seal, marks: ['tardío'], code_files: ['src/nuevo.ts'], code_files_total: 3 } } });
  // La guarda es la que el montaje confirma en la rama (ver la prueba de la guarda cambiada).
  assert.deepEqual(args.code_files, ['.claude/hooks/merge-guard.mjs', 'src/nuevo.ts', 'src/sin seguir ñ.ts', 'src/total.ts']);
}));

test('AC-03: si el sello es tardío, la orden lo dice con sus ficheros', () => con({ rama: { 'src/nuevo.ts': 'export {};\n' } }, async (dir) => {
  // contract: AC-03.pre1, AC-03.post2
  const r = await sellar(dir, { respuesta: { ...SELLADO, seal: { ...SELLADO.seal, marks: ['tardío'], code_files: ['src/nuevo.ts'], code_files_total: 1 } } });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /tardío/);
  assert.match(r.salida, /src\/nuevo\.ts/);
}));

test('AC-03: las pruebas, el contrato y la configuración de las pruebas no cuentan como código', () => con({}, async (dir) => {
  // contract: AC-03.pre1, AC-03.post3
  git(dir, 'rm', '-q', '.claude/hooks/merge-guard.mjs'); // la guarda sí es código: se quita de la rama
  git(dir, 'commit', '-q', '--amend', '--no-edit');
  assert.deepEqual((await sellar(dir)).args.code_files, []);
}));

test('AC-03: una guarda cambiada en la rama antes de sellar cuenta como código que ya estaba', () => con({}, async (dir) => {
  // contract: AC-03.pre1, AC-03.post1
  assert.deepEqual((await sellar(dir)).args.code_files, ['.claude/hooks/merge-guard.mjs']);
}));

test('sin rama base con la que comparar no se sella, y la orden pide cuál es', () => con({}, async (dir) => {
  git(dir, 'branch', '-m', 'main', 'principal');
  const r = await sellar(dir);
  assert.equal(r.code, 2, r.salida);
  assert.equal(r.veces, 0);
  assert.match(r.salida, /--base/);
  assert.equal((await sellar(dir, { extra: ['--base', 'principal'] })).code, 0);
}));

// ── AC-04: volver a sellar ──────────────────────────────────────────────────────────────────────

test('AC-04: sin motivo, dice cómo volver a sellar; con --motivo, lo manda', () => con({}, async (dir) => {
  // contract: AC-04.pre1, AC-04.post3
  const pide = await sellar(dir, { respuesta: { success: false, code: 'REASON_REQUIRED', error: 'reason required', seal: SELLADO.seal } });
  assert.equal(pide.code, 2, pide.salida);
  assert.equal('reason' in pide.args, false);
  assert.match(pide.salida, /--motivo/);
  const { args } = await sellar(dir, { extra: ['--motivo', 'La prueba esperaba el total sin IVA'] });
  assert.equal(args.reason, 'La prueba esperaba el total sin IVA');
}));

// ── Caso límite aceptado (Jesús, 2026-12-24) ────────────────────────────────────────────────────

test('examen sin confirmar en git: no se sella y dice cuáles son', () => con({}, async (dir) => {
  escribir(dir, {
    'tests/acceptance/features/UC-701.feature': 'cambiado\n',
    'tests/acceptance/steps/UC-701_steps.ts': 'nuevo\n',
    'README.md': 'esto no es del examen\n',
  });
  const r = await sellar(dir);
  assert.equal(r.code, 2, r.salida);
  assert.equal(r.veces, 0, 'no se llama al servidor');
  assert.match(r.salida, /tests\/acceptance\/features\/UC-701\.feature/);
  assert.match(r.salida, /tests\/acceptance\/steps\/UC-701_steps\.ts/);
  assert.doesNotMatch(r.salida, /README/);
}));

test('un contrato que git ignora también es examen sin confirmar', () => con({ base: { '.gitignore': '.quality/\n.claude/settings.local.json\n' } }, async (dir) => {
  const r = await sellar(dir);
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /\.quality\/evidence\/facturas\/acceptance\/contract\.json/);
}));

// ── Cuando no se puede ──────────────────────────────────────────────────────────────────────────

test('con un tablero FreeForm no hay sello: lo dice, no llama y no falla', () => con({ backend: 'freeform' }, async (dir) => {
  const r = await sellar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.peticiones.length, 0);
  assert.match(r.salida, /native/);
}));

test('sin credencial, sin servidor o con un servidor anterior, falla y dice que el examen queda sin sellar', () => con({}, async (dir) => {
  for (const opciones of [
    { credencial: false },
    { url: 'http://127.0.0.1:1/mcp' },
    { respuesta: { success: false, code: 'EXAM_SEALS_NOT_READY', error: 'not ready' } },
  ]) {
    const r = await sellar(dir, opciones);
    assert.equal(r.code, 1, r.salida);
    assert.match(r.salida, /sin sellar/);
  }
}));

// ── Las skills ──────────────────────────────────────────────────────────────────────────────────

test('/implement sella tras confirmar las pruebas y antes del código, y /fix antes del arreglo', () => {
  const orden = /examen\.mjs sellar --uc/;
  const examen = readFileSync(join(repoRoot, '.claude/skills/implement/reference/examen.md'), 'utf8');
  assert.match(examen, orden);
  assert.ok(examen.search(orden) > examen.indexOf('git commit -m "test(UC-XXX)'), 'el sello va después del commit de las pruebas');
  const fix = readFileSync(join(repoRoot, '.claude/skills/fix/SKILL.md'), 'utf8');
  assert.match(fix, orden);
  assert.ok(fix.search(orden) < fix.indexOf('## Paso 6'), 'el sello va antes del arreglo');
});
