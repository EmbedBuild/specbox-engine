/**
 * UC-17404 (US-174) — la fusión solo cuenta lo que va firmado (medida machine_receipt).
 *
 * El hook merge-guard de verdad, sobre un repositorio de git, un `gh` y un MCP falsos: qué recibo mira, cuándo detiene
 * la fusión y qué dice. Qué criterios van firmados lo decide el servidor (tests/test_uc_17404_recibo.py): aquí llega
 * ya contado en `machine_receipt`, de get_uc.
 * El contrato está en .quality/evidence/UC-17404/acceptance/contract.json. Los casos límite aceptados del plan llevan
 * su nombre tal cual.
 * Ejecutar: node --test tests/hooks/uc-17404-recibo.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEASURES } from '../../.claude/hooks/lib/enforcement-policy.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const GUARDA = join(repoRoot, '.claude/hooks/merge-guard.mjs');
const BOARD = 'Acme/tienda-tablero';
const REPO = 'Acme/tienda';
const API = 'Acme/tienda_api';
const EQUIPO = 'Mac mini del estudio';
const BLOQUEA_DESDE = '2026-12-01T10:00:00+00:00';
const ACEPTADA = { by: 'ana', at: '2026-12-26T10:00:00+00:00' };
const CONTRATO = '.quality/evidence/facturas/acceptance/contract.json';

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

function commit(dir, mensaje, cambios) {
  escribir(dir, cambios);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', mensaje);
  return git(dir, 'rev-parse', 'HEAD');
}

/** Un proyecto con main publicada y la rama de UC-701 encima; `firmado` es el commit que probó el equipo. */
function proyecto({ backend = 'native', modo = 'block', nivel = 'agresivo', empezada = '2026-12-24T09:00:00+00:00' } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'uc-17404-'));
  const dir = join(base, 'tienda');
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', 'git@github.com:Acme/tienda.git');
  const inicio = commit(dir, 'base', {
    '.gitignore': '.quality/active_uc.json\n.quality/enforcement*.json\n.claude/settings.local.json\ndoc/tracking/\n',
    '.claude/settings.json': '{}\n', 'src/total.ts': 'v1\n', 'README.md': 'v1\n',
  });
  git(dir, 'update-ref', 'refs/remotes/origin/main', inicio);
  git(dir, 'switch', '-qc', 'feature/UC-701-total');
  const firmado = commit(dir, 'feat(UC-701): el total', {
    'tests/acceptance/features/UC-701.feature': 'el total queda en 120\n', 'src/total.ts': 'v2\n',
    [CONTRATO]: { schema: 1, uc_id: 'UC-701', criteria: {} },
  });
  const medida = { mode: modo, source: 'set', ...(modo === 'block' ? { block_since: BLOQUEA_DESDE } : {}) };
  const politica = {
    schema: 1, origin: 'existing', skips: [],
    measures: { closing_evidence: { mode: 'off' }, human_acceptance: { mode: 'off' }, sealed_exam: { mode: 'off' }, machine_receipt: medida },
  };
  escribir(dir, {
    '.quality/active_uc.json': { uc_id: 'UC-701', board_id: BOARD, feature: 'facturas', started_at: empezada, reservation: { backend } },
    '.quality/enforcement_policy.json': { project_id: BOARD, fetched_at: Date.now(), policy: politica },
    '.claude/settings.local.json': { specbox: { backend_type: backend, project_id: BOARD, ...(nivel ? { autopilot: { level: nivel } } : {}) } },
    ...(backend === 'freeform' ? { 'doc/tracking/policy.json': politica, 'doc/tracking/items.json': [] } : {}),
  });
  return { base, dir, firmado };
}

/** Un MCP falso: apunta cada llamada y contesta `respuestas[tool]`. Con `cuelga`, esa tool no contesta nunca. */
async function mcpFalso(respuestas, cuelga) {
  const llamadas = [];
  const abiertas = new Set();
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      const m = JSON.parse(cuerpo);
      const cabeceras = { 'content-type': 'application/json', 'mcp-session-id': 's1' };
      if (m.id === undefined) return res.writeHead(202, cabeceras).end();
      let result = { protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } };
      if (m.method === 'tools/call') {
        const { name, arguments: args } = m.params;
        llamadas.push({ name, args });
        if (name === cuelga) return undefined;
        const r = name === 'set_auth_token' ? { success: true, board_id: args.project_id } : respuestas[name];
        result = { content: [{ type: 'text', text: JSON.stringify(r ?? { success: false, error: 'tool desconocida' }) }] };
      }
      return res.writeHead(200, cabeceras).end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
    });
  });
  server.on('connection', (s) => { abiertas.add(s); s.on('close', () => abiertas.delete(s)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${server.address().port}/mcp`,
    llamadas,
    cerrar: () => new Promise((ok) => { for (const s of abiertas) s.destroy(); server.close(ok); }),
  };
}

/** Un `gh` falso que contesta a `gh pr view` con la PR de `prs` que se le pide («12» o «Acme/otra#12»). */
function ghFalso(base, prs) {
  escribir(base, { 'prs.json': prs, 'bin/gh': `#!/usr/bin/env node
const prs = JSON.parse(require('fs').readFileSync(${JSON.stringify(join(base, 'prs.json'))}, 'utf8'));
const a = process.argv.slice(2);
const r = a.indexOf('-R');
const sel = a[2] && !a[2].startsWith('-') ? a[2] : 'actual';
const pr = a[0] === 'pr' && a[1] === 'view' && prs[r >= 0 ? a[r + 1] + '#' + sel : sel];
if (!pr) process.exit(1);
process.stdout.write(JSON.stringify(pr));
` });
  chmodSync(join(base, 'bin/gh'), 0o755);
  return join(base, 'bin');
}

const recibo = (commitSha, cambios = {}) => ({ repo: REPO, commit: commitSha, result: 'green', machine: EQUIPO, at: '2026-12-26T09:00:00+00:00', ...cambios });
const pr = (sha, repo = REPO) => ({ headRefOid: sha, baseRefName: 'main', url: `https://github.com/${repo}/pull/12` });

/**
 * La fusión que ve el hook: { code, stderr, nota, eventos, ms }. `firma`: lo que cambia del `machine_receipt` de get_uc,
 * que de partida trae los dos criterios firmados en `p.firmado`; con null, un servidor que aún no lo manda.
 */
async function fusionar(p, { firma = {}, aceptada = null, sellos = [], entrega, prs, command = 'gh pr merge 12 --squash', credencial = true, url, cuelga } = {}) {
  const machine_receipt = { signed: 2, total: 2, missing: [], declared: [], authorized_machines: 1, receipts: [recibo(p.firmado)], ...firma };
  const mcp = await mcpFalso({
    get_uc: {
      uc_id: 'UC-701', human_acceptance: aceptada, exam_seals: sellos,
      acceptance_criteria: ['AC-01', 'AC-02'].map((id) => ({ id, done: true, evidence: [{ type: 'test', label: 'total', passed: true }] })),
      ...(firma ? { machine_receipt } : {}),
    },
    record_enforcement_event: { success: true },
  }, cuelga);
  const bin = ghFalso(p.base, prs ?? { 12: pr(entrega ?? git(p.dir, 'rev-parse', 'HEAD')) });
  escribir(p.base, { 'casa/bin/mcp-headers.mjs': `export async function headersFor() { return ${credencial ? "{ Authorization: 'Bearer prueba' }" : '{}'}; }\n` });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, SPECBOX_HOME: join(p.base, 'casa'), SPECBOX_MCP_URL: url || mcp.url, CLAUDE_PROJECT_DIR: p.dir, GIT_SSH_COMMAND: 'false' };
  delete env.SPECBOX_ENFORCEMENT_POLICY;
  try {
    const desde = Date.now();
    const r = await new Promise((ok) => {
      const hijo = spawn(process.execPath, [GUARDA], { cwd: p.dir, env });
      let stdout = '';
      let stderr = '';
      hijo.stdout.on('data', (c) => (stdout += c));
      hijo.stderr.on('data', (c) => (stderr += c));
      hijo.on('close', (code) => ok({ code, stdout, stderr }));
      hijo.stdin.end(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: p.dir }));
    });
    let nota = '';
    try { nota = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
    const eventos = mcp.llamadas.filter((l) => l.name === 'record_enforcement_event').map((l) => [l.args.measure, l.args.outcome]);
    return { ...r, nota, salida: r.stdout + r.stderr, eventos, ms: Date.now() - desde };
  } finally {
    await mcp.cerrar();
  }
}

/** `prueba(p)` sobre un proyecto que se borra al acabar. */
const con = (opciones, prueba) => async () => {
  const p = proyecto(opciones);
  try {
    await prueba(p);
  } finally {
    rmSync(p.base, { recursive: true, force: true });
  }
};
function detenida(r, ...dice) {
  assert.equal(r.code, 2, r.salida);
  assert.match(r.stderr, /machine_receipt/);
  for (const texto of dice) assert.match(r.stderr, texto);
}
function sigue(r) {
  assert.equal(r.code, 0, r.salida);
  assert.doesNotMatch(r.salida, /machine_receipt/);
}

// ── AC-01: la medida ────────────────────────────────────────────────────────────────────────────

test('AC-01: los hooks tienen la medida en «warn»', () => {
  // contract: AC-01.pre1, AC-01.post1
  assert.equal(MEASURES.machine_receipt, 'warn');
});

test('en «warn» avisa con el mismo texto y la fusión sigue; una UC anterior a la regla, también', async () => {
  for (const opciones of [{ modo: 'warn' }, { empezada: '2026-11-30T09:00:00+00:00' }]) {
    await con(opciones, async (p) => {
      const r = await fusionar(p, { firma: { signed: 1, missing: ['AC-02'] } });
      assert.equal(r.code, 0, r.salida);
      assert.match(r.nota, /machine_receipt/);
      assert.match(r.nota, /AC-02/);
      assert.match(r.nota, /la fusión sigue/);
    })();
  }
});

test('en «off» no mira el recibo ni dice nada', con({ modo: 'off' }, async (p) => {
  sigue(await fusionar(p, { firma: { signed: 0, missing: ['AC-01', 'AC-02'], receipts: [] } }));
}));

// ── AC-02: en «block» solo cuenta lo firmado ────────────────────────────────────────────────────

test('AC-02: un criterio automático sin firmar detiene la fusión, también con la UC aceptada', con({}, async (p) => {
  // contract: AC-02.pre1, AC-02.post3
  for (const aceptada of [null, ACEPTADA]) {
    const r = await fusionar(p, { firma: { signed: 1, missing: ['AC-02'] }, aceptada });
    detenida(r, /UC-701/, /1 de 2/, /AC-02/, /specbox recibo UC-701/);
    assert.deepEqual(r.eventos, [['machine_receipt', 'blocked']]);
  }
}));

test('con todo firmado en el commit de la PR no dice nada', con({}, async (p) => {
  sigue(await fusionar(p));
}));

// ── AC-04: el commit del recibo y el de la PR ───────────────────────────────────────────────────

test('AC-04: si después del recibo cambia código, la fusión se detiene y nombra los ficheros', con({}, async (p) => {
  // contract: AC-04.pre1, AC-04.post1
  const entrega = commit(p.dir, 'otro total', { 'src/total.ts': 'v3\n', 'package.json': '{}\n', 'doc/guia.md': 'guía\n' });
  const r = await fusionar(p);
  detenida(r, /src\/total\.ts/, /package\.json/, /specbox recibo UC-701/, new RegExp(p.firmado.slice(0, 7)), new RegExp(entrega.slice(0, 7)));
  assert.doesNotMatch(r.stderr, /doc\/guia\.md/);
}));

test('AC-04: si solo cambian documentación o evidencias, la fusión sigue', con({}, async (p) => {
  // contract: AC-04.pre1, AC-04.post2
  commit(p.dir, 'docs', {
    'README.md': 'v2\n', 'CHANGELOG.md': 'v2\n', 'doc/guías/señal.html': 'guía\n', 'docs/api.md': 'api\n', 'packages/web/README.md': 'web\n',
    '.quality/evidence/facturas/acceptance/results.json': '{}\n', '.quality/evidence/facturas/captura.png': 'png\n',
  });
  sigue(await fusionar(p));
}));

test('AC-04: un fichero del examen pide otro recibo aunque esté entre las evidencias', con({}, async (p) => {
  // contract: AC-04.pre1, AC-04.post3
  commit(p.dir, 'el contrato', { [CONTRATO]: { schema: 1, uc_id: 'UC-701', criteria: { 'AC-01': {} } } });
  detenida(await fusionar(p), /contract\.json/, /specbox recibo UC-701/);
}));

test('un .md que es del producto no es documentación', con({}, async (p) => {
  commit(p.dir, 'portada', { 'src/contenido/portada.md': 'Compra ya\n' });
  detenida(await fusionar(p), /src\/contenido\/portada\.md/);
}));

test('con el último recibo en rojo, o de un commit que no está en ninguna parte, se detiene', con({}, async (p) => {
  detenida(await fusionar(p, { firma: { signed: 0, missing: ['AC-01', 'AC-02'], receipts: [recibo(p.firmado, { result: 'red' })] } }), /rojo/, /specbox recibo UC-701/);
  detenida(await fusionar(p, { firma: { receipts: [recibo('f'.repeat(40))] } }), /no se ha podido comprobar/);
}));

test('con varias fusiones en una orden, pide lanzarlas una a una', con({}, async (p) => {
  detenida(await fusionar(p, { command: 'gh pr merge 12 --squash && gh pr merge 13 --squash' }), /no se ha podido comprobar/, /una a una/);
}));

test('en «block» sin servidor no se fusiona, y lo dice antes de que el hook se corte', async () => {
  const { hooks } = JSON.parse(readFileSync(join(repoRoot, '.claude/settings.json'), 'utf8'));
  const { timeout } = hooks.PreToolUse.flatMap((h) => h.hooks).find((h) => h.command.includes('merge-guard.mjs'));
  await Promise.all([{ url: 'http://127.0.0.1:1/mcp' }, { credencial: false }, { firma: null }, { cuelga: 'get_uc' }, { prs: {} }].map((opciones) => con({}, async (p) => {
    const r = await fusionar(p, opciones);
    detenida(r, /no se ha podido comprobar/);
    assert.ok(r.ms < (timeout - 3) * 1000, `${JSON.stringify(opciones)}: ${r.ms} ms de ${timeout} s`);
  })()));
});

// ── AC-05: lo que declara el agente ─────────────────────────────────────────────────────────────

const DECLARADO = { signed: 2, total: 3, declared: ['AC-03'] };
for (const nivel of ['agresivo', '']) {
  test(`AC-05: un criterio declarado espera a una persona${nivel && `, también en «${nivel}»`}`, con({ nivel }, async (p) => {
    // contract: AC-05.pre1, AC-05.post1
    detenida(await fusionar(p, { firma: DECLARADO }), /declarado por el agente/, /AC-03/, /panel/);
  }));
}

test('AC-05: con la aceptación de una persona, la fusión sigue', con({}, async (p) => {
  // contract: AC-05.pre1, AC-05.post2
  sigue(await fusionar(p, { firma: DECLARADO, aceptada: ACEPTADA }));
}));

// ── AC-08: una UC en dos repositorios ───────────────────────────────────────────────────────────

const EN_LA_API = 'gh pr merge 12 --squash -R Acme/tienda_api';
const prsDeLaApi = (sha) => ({ [`${API}#12`]: pr(sha, API) });

test('AC-08: la PR de cada repositorio necesita el recibo del suyo', con({}, async (p) => {
  // contract: AC-08.pre1, AC-08.post2
  const suyo = 'b'.repeat(40);
  const opciones = { command: EN_LA_API, prs: prsDeLaApi(suyo), sellos: [{ repo: API, commit: 'c'.repeat(40), marks: [], files: {} }] };
  detenida(await fusionar(p, opciones), /Acme\/tienda_api/, /specbox recibo UC-701/);
  sigue(await fusionar(p, { ...opciones, firma: { receipts: [recibo(p.firmado), recibo(suyo, { repo: 'acme/Tienda_API' })] } }));
}));

test('una PR de un repositorio sin sello ni recibo de la UC no es de esta medida', con({}, async (p) => {
  sigue(await fusionar(p, { command: EN_LA_API, prs: prsDeLaApi('b'.repeat(40)) }));
}));

// Revisión por riesgo de US-174: con -R, la PR de un repositorio donde nadie selló ni firmó pasaba sin decir nada.
const enRama = (headRefName, ...rutas) => ({
  [`${API}#12`]: { ...pr('b'.repeat(40), API), headRefName, changedFiles: rutas.length, files: rutas.map((path) => ({ path })) },
});

test('la PR de otro repositorio en una rama de la UC necesita su recibo, aunque allí no haya sello', con({}, async (p) => {
  const sellos = [{ repo: REPO, commit: p.firmado, marks: [], files: {} }];
  const r = await fusionar(p, { command: EN_LA_API, sellos, prs: enRama('feature/uc-701-api', 'src/api.ts', 'README.md') });
  detenida(r, /ningún recibo de máquina de Acme\/tienda_api/, /specbox recibo UC-701/, /sella/i);
  // Más ficheros de los que enseña gh: no se da por documentación.
  const prs = enRama('fix/UC-701', 'README.md');
  prs[`${API}#12`].changedFiles = 2;
  detenida(await fusionar(p, { command: EN_LA_API, sellos, prs }), /Acme\/tienda_api/);
}));

test('la de otra UC, o la de esta que solo lleva documentación, no es de esta medida', con({}, async (p) => {
  for (const prs of [enRama('feature/UC-7012-api', 'src/api.ts'), enRama('feature/total', 'src/api.ts'), enRama('docs/UC-701-prd', 'doc/prd/total.md', 'README.md')]) {
    sigue(await fusionar(p, { command: EN_LA_API, prs }));
  }
}));

// ── AC-09: sin ningún equipo autorizado ─────────────────────────────────────────────────────────

const SIN_EQUIPO = { signed: 0, missing: ['AC-01', 'AC-02'], authorized_machines: 0, receipts: [] };

test('AC-09: sin equipo autorizado, en «block» se detiene y dice cómo dar de alta uno', con({}, async (p) => {
  // contract: AC-09.pre1, AC-09.post3
  detenida(await fusionar(p, { firma: SIN_EQUIPO }), /ningún equipo autorizado/, /specbox recibo alta/, /panel/);
}));

test('AC-09: sin equipo autorizado, en «warn» lo dice y la fusión sigue', con({ modo: 'warn' }, async (p) => {
  // contract: AC-09.pre1, AC-09.post3
  const r = await fusionar(p, { firma: SIN_EQUIPO });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.nota, /specbox recibo alta/);
}));

const skill = (rel) => readFileSync(join(repoRoot, '.claude/skills', rel), 'utf8');
/** La sección de un documento: del título que casa con `titulo` al siguiente de su nivel. */
function seccion(texto, titulo) {
  const lineas = texto.split('\n');
  const i = lineas.findIndex((l) => /^#+ /.test(l) && titulo.test(l));
  assert.notEqual(i, -1, String(titulo));
  const nivel = lineas[i].match(/^#+/)[0].length;
  const resto = lineas.slice(i + 1);
  const fin = resto.findIndex((l) => new RegExp(`^#{1,${nivel}} `).test(l));
  return resto.slice(0, fin < 0 ? undefined : fin).join('\n');
}

test('AC-09: el resumen de /implement dice cómo dar de alta un equipo', () => {
  // contract: AC-09.pre1, AC-09.post2
  assert.match(seccion(skill('implement/reference/cierre.md'), /Output Final/), /specbox recibo alta/);
});

test('/implement y /fix piden el recibo, y el resumen cuenta lo firmado', () => {
  assert.match(seccion(skill('implement/reference/aceptacion-y-ci.md'), /Paso 7\.6/), /specbox recibo UC-/);
  assert.match(seccion(skill('implement/reference/cierre.md'), /Output Final/), /firmados/);
  assert.match(skill('fix/SKILL.md'), /specbox recibo UC-/);
});

// ── Los tableros sin recibos ────────────────────────────────────────────────────────────────────

test('con freeform, en «block» avisa de que hace falta un tablero native y no detiene nada', con({ backend: 'freeform' }, async (p) => {
  const r = await fusionar(p);
  assert.equal(r.code, 0, r.salida);
  assert.match(r.nota, /machine_receipt/);
  assert.match(r.nota, /native/);
}));

// En Trello y Plane ninguna medida pasa de «warn».
for (const backend of ['freeform', 'trello', 'plane']) {
  test(`con ${backend}, en «warn» no dice nada`, con({ backend, modo: 'warn' }, async (p) => sigue(await fusionar(p))));
}
