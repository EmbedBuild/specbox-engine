/**
 * UC-17303 (US-173) — si el examen cambia, la fusión espera a una persona (medida sealed_exam).
 *
 * `node .claude/hooks/lib/examen.mjs comprobar --uc UC-XXXX` y el hook merge-guard, los dos de verdad, sobre un
 * repositorio de git, un `gh` y un MCP falsos: qué commit miran, qué mandan, cuándo se detiene la fusión y qué
 * dicen. Lo que decide el servidor se prueba en tests/test_uc_17303_examen_cambiado.py.
 * El contrato está en .quality/evidence/UC-17303/acceptance/contract.json. Los casos límite aceptados del plan
 * llevan su nombre tal cual.
 * Ejecutar: node --test tests/hooks/uc-17303-examen-cambiado.test.mjs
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
const ORDEN = join(repoRoot, '.claude/hooks/lib/examen.mjs');
const GUARDA = join(repoRoot, '.claude/hooks/merge-guard.mjs');
const BOARD = 'Acme/tienda-tablero';
const REPO = 'Acme/tienda';
const PASA = { type: 'test', label: 'total', passed: true };
const BLOQUEA_DESDE = '2026-12-01T10:00:00+00:00';

const FEATURE = 'tests/acceptance/features/UC-701.feature';
const PASOS = 'tests/acceptance/steps/common_steps.ts';
const CI = 'scripts/ci-local.sh';
const CONFIG = 'playwright.config.ts';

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

/** Confirma `cambios` ({ruta: texto, o null para borrarla}) y devuelve el commit. */
function commit(dir, mensaje, cambios) {
  escribir(dir, Object.fromEntries(Object.entries(cambios).filter(([, t]) => t !== null)));
  for (const [rel, t] of Object.entries(cambios)) if (t === null) rmSync(join(dir, rel));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', mensaje);
  return git(dir, 'rev-parse', 'HEAD');
}

/** Lo que haría un push: la rama remota apunta al commit. */
const publicar = (dir, rama, sha) => git(dir, 'update-ref', `refs/remotes/origin/${rama}`, sha);

/**
 * Un proyecto con main publicada y la rama de UC-701 encima, con el examen confirmado (`sello`) y el código de
 * la UC (`entrega`). `backend` es el tablero; `modo`, el de la medida; `nivel`, el del autopilot.
 */
function proyecto({ backend = 'native', modo = 'warn', nivel = '', empezada = '2026-12-24T09:00:00+00:00' } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'uc-17303-'));
  const dir = join(base, 'tienda');
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'remote', 'add', 'origin', 'git@github.com:Acme/tienda.git');
  const inicio = commit(dir, 'base', {
    '.gitignore': '.quality/active_uc.json\n.quality/enforcement*.json\n.claude/settings.local.json\ndoc/tracking/\n',
    '.claude/settings.json': '{}\n', [PASOS]: 'pasos 1\n', [CI]: 'ci 1\n', [CONFIG]: 'config 1\n', 'src/total.ts': 'v1\n',
  });
  publicar(dir, 'main', inicio);
  git(dir, 'switch', '-qc', 'feature/UC-701-total');
  const sello = commit(dir, 'test(UC-701): antes del código', {
    [FEATURE]: 'el total queda en 120\n',
    '.quality/evidence/facturas/acceptance/contract.json': { schema: 1, uc_id: 'UC-701', criteria: {} },
  });
  const entrega = commit(dir, 'feat(UC-701): el total', { 'src/total.ts': 'v2\n' });
  publicar(dir, 'feature/UC-701-total', entrega);
  const medida = { mode: modo, source: 'set', ...(modo === 'block' ? { block_since: BLOQUEA_DESDE } : {}) };
  const politica = { schema: 1, origin: 'existing', skips: [], measures: { closing_evidence: { mode: 'off' }, human_acceptance: { mode: 'off' }, sealed_exam: medida } };
  escribir(dir, {
    '.quality/active_uc.json': { uc_id: 'UC-701', board_id: BOARD, feature: 'facturas', started_at: empezada, reservation: { backend } },
    '.quality/enforcement_policy.json': { project_id: BOARD, fetched_at: Date.now(), policy: politica },
    '.claude/settings.local.json': { specbox: { backend_type: backend, project_id: BOARD, ...(nivel ? { autopilot: { level: nivel } } : {}) } },
    ...(backend === 'freeform' ? { 'doc/tracking/policy.json': politica, 'doc/tracking/items.json': [] } : {}),
  });
  return { base, dir, inicio, sello, entrega };
}

/**
 * Un MCP falso: apunta cada tool a la que se llama y contesta lo que diga `respuestas` (una respuesta o una
 * función de los argumentos). Con `cuelga`, esa tool no contesta nunca.
 */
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
        const cuerpoR = typeof r === 'function' ? r(args) : r ?? { success: false, error: 'tool desconocida' };
        result = { content: [{ type: 'text', text: JSON.stringify(cuerpoR) }] };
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
  const bin = join(base, 'bin');
  escribir(base, { 'prs.json': prs, 'bin/gh': `#!/usr/bin/env node
const prs = JSON.parse(require('fs').readFileSync(${JSON.stringify(join(base, 'prs.json'))}, 'utf8'));
const a = process.argv.slice(2);
const r = a.indexOf('-R');
const sel = a[2] && !a[2].startsWith('-') ? a[2] : 'actual';
const pr = a[0] === 'pr' && a[1] === 'view' && prs[r >= 0 ? a[r + 1] + '#' + sel : sel];
if (!pr) process.exit(1);
process.stdout.write(JSON.stringify(pr));
` });
  chmodSync(join(bin, 'gh'), 0o755);
  return bin;
}

const IGUAL = { success: true, uc_id: 'UC-701', status: 'unchanged', files: [], files_total: 0, marks: [], acceptance: 'none', needs_person: false };
const CAMBIADO = {
  ...IGUAL, status: 'changed', needs_person: true, files_total: 3,
  files: [{ path: CI, change: 'modified' }, { path: CONFIG, change: 'deleted' }, { path: 'tests/utilidades/fechas.ts', change: 'added' }],
};

/** Lanza `args` en `p.dir` con el MCP y el gh falsos. `sello`: el que enseña get_uc. */
async function lanzar(p, args, { comprobado = IGUAL, sello = {}, sinSello = false, credencial = true, url, cuelga, prs, input = '' } = {}) {
  const visto = { repo: REPO, commit: p.sello, at: '2026-12-24T09:30:00+00:00', by: 'ana', files: {}, marks: [], ...sello };
  const mcp = await mcpFalso({
    get_uc: { uc_id: 'UC-701', acceptance_criteria: [{ id: 'AC-01', done: true, evidence: [PASA] }], human_acceptance: null, ...(sinSello ? {} : { exam_seals: [visto] }) },
    check_exam: comprobado,
    record_enforcement_event: { success: true },
  }, cuelga);
  const bin = ghFalso(p.base, prs ?? { 12: { headRefOid: p.entrega, baseRefName: 'main', url: 'https://github.com/Acme/tienda/pull/12' } });
  escribir(p.base, { 'casa/bin/mcp-headers.mjs': `export async function headersFor() { return ${credencial ? "{ Authorization: 'Bearer prueba' }" : '{}'}; }\n` });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, SPECBOX_HOME: join(p.base, 'casa'), SPECBOX_MCP_URL: url || mcp.url, CLAUDE_PROJECT_DIR: p.dir, GIT_SSH_COMMAND: 'false' };
  delete env.SPECBOX_ENFORCEMENT_POLICY;
  try {
    const desde = Date.now();
    const r = await new Promise((ok) => {
      const hijo = spawn(process.execPath, args, { cwd: p.dir, env });
      let stdout = '';
      let stderr = '';
      hijo.stdout.on('data', (c) => (stdout += c));
      hijo.stderr.on('data', (c) => (stderr += c));
      hijo.on('close', (code) => ok({ code, stdout, stderr }));
      hijo.stdin.end(input);
    });
    const de = (tool) => mcp.llamadas.filter((l) => l.name === tool).map((l) => l.args);
    return { ...r, salida: r.stdout + r.stderr, ms: Date.now() - desde, llamadas: mcp.llamadas, comprobado: de('check_exam')[0], veces: de('check_exam').length, eventos: de('record_enforcement_event') };
  } finally {
    await mcp.cerrar();
  }
}

const comprobar = (p, opciones = {}, ...extra) => lanzar(p, [ORDEN, 'comprobar', '--uc', 'UC-701', ...extra], opciones);

/** La fusión que ve el hook: { code, stderr, nota, … }. */
async function fusionar(p, { command = 'gh pr merge 12 --squash --delete-branch', ...opciones } = {}) {
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: p.dir });
  const r = await lanzar(p, [GUARDA], { ...opciones, input });
  let nota = '';
  try { nota = JSON.parse(r.stdout || '{}').hookSpecificOutput?.additionalContext || ''; } catch { /* sin nota */ }
  return { ...r, nota };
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
const huella = (dir, sha, ruta) => git(dir, 'rev-parse', `${sha}:${ruta}`);
const de = (args, ruta) => args.files.find((f) => f.path === ruta);

// ── AC-01: la medida ────────────────────────────────────────────────────────────────────────────

test('AC-01: los hooks tienen la medida en «warn»', () => {
  // contract: AC-01.pre1, AC-01.post1
  assert.equal(MEASURES.sealed_exam, 'warn');
});

test('AC-01: en «off» la guarda no pregunta por el examen ni dice nada', con({ modo: 'off' }, async (p) => {
  // contract: AC-01.pre1, AC-01.post3
  const r = await fusionar(p, { comprobado: CAMBIADO });
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.veces, 0);
  assert.doesNotMatch(r.nota, /examen/);
}));

test('AC-01: en «off» la orden dice que no se comprueba', con({}, async (p) => {
  // contract: AC-01.pre1, AC-01.post3
  const r = await comprobar(p, { comprobado: { ...IGUAL, status: 'off' } });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /«off»/);
}));

// ── AC-02: el examen cambia después del sello ───────────────────────────────────────────────────

for (const nivel of ['', 'agresivo']) {
  test(`AC-02: en «block» la fusión se detiene, nombra los ficheros y dice cómo seguir${nivel && `, también en «${nivel}»`}`, con({ modo: 'block', nivel }, async (p) => {
    // contract: AC-02.pre1, AC-02.post2
    const r = await fusionar(p, { comprobado: CAMBIADO });
    assert.equal(r.code, 2, r.salida);
    assert.match(r.stderr, /sealed_exam/);
    assert.match(r.stderr, /UC-701: el examen cambió después de sellarlo: 3 ficheros/);
    assert.match(r.stderr, /scripts\/ci-local\.sh \(cambiado\), playwright\.config\.ts \(borrado\), tests\/utilidades\/fechas\.ts \(añadido\)/);
    assert.match(r.stderr, /He visto los cambios del examen/);
    assert.deepEqual(r.eventos.map((e) => [e.measure, e.outcome]), [['sealed_exam', 'blocked']]);
  }));
}

test('AC-02: si una persona la aceptó viendo los cambios, la fusión sigue sin avisos', con({ modo: 'block' }, async (p) => {
  // contract: AC-02.pre1, AC-02.post3
  const r = await fusionar(p, { comprobado: { ...CAMBIADO, acceptance: 'seen', needs_person: false } });
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.veces, 1);
  assert.doesNotMatch(r.nota, /examen/);
}));

test('AC-02: si la aceptó sin ver los cambios, se detiene y pide aceptarla otra vez', con({ modo: 'block' }, async (p) => {
  // contract: AC-02.pre1, AC-02.post4
  const r = await fusionar(p, { comprobado: { ...CAMBIADO, acceptance: 'unseen' } });
  assert.equal(r.code, 2, r.salida);
  assert.match(r.stderr, /otra vez/);
}));

test('en «warn» avisa y la fusión sigue; una UC anterior a la regla, también', async () => {
  for (const opciones of [{ modo: 'warn' }, { modo: 'block', empezada: '2026-11-30T09:00:00+00:00' }]) {
    await con(opciones, async (p) => {
      const r = await fusionar(p, { comprobado: CAMBIADO });
      assert.equal(r.code, 0, r.salida);
      assert.match(r.nota, /el examen cambió después de sellarlo: 3 ficheros/);
      assert.match(r.nota, /la fusión sigue/);
    })();
  }
});

test('muchos ficheros: enseña unos pocos y cuántos son', con({ modo: 'block' }, async (p) => {
  const files = Array.from({ length: 100 }, (_, i) => ({ path: `tests/utilidades/u${String(i).padStart(3, '0')}.ts`, change: 'modified' }));
  const r = await fusionar(p, { comprobado: { ...CAMBIADO, files, files_total: 214 } });
  assert.match(r.stderr, /214 ficheros/);
  assert.match(r.stderr, /y 206 más/);
  assert.doesNotMatch(r.stderr, /u020/);
}));

test('la llamada lleva el examen de la entrega: rutas, huellas e identificadores', con({}, async (p) => {
  const entrega = commit(p.dir, 'arregla el paso', { [PASOS]: 'pasos 2 contenido-que-no-sale\n', [CONFIG]: null });
  publicar(p.dir, 'feature/UC-701-total', entrega);
  const { comprobado: args, llamadas } = await comprobar(p);
  assert.deepEqual(Object.keys(args).sort(), ['board_id', 'commit', 'files', 'from_base', 'on_github', 'repo', 'rule_version', 'uc_id']);
  assert.deepEqual([args.board_id, args.uc_id, args.repo, args.commit], [BOARD, 'UC-701', REPO, entrega]);
  assert.equal(de(args, PASOS).blob, huella(p.dir, entrega, PASOS));
  assert.equal(de(args, CONFIG), undefined);
  assert.equal(de(args, FEATURE).kind, 'pruebas_de_la_uc');
  assert.equal(de(args, 'src/total.ts'), undefined);
  assert.doesNotMatch(JSON.stringify(llamadas), /contenido-que-no-sale/);
}));

test('la comparación en GitHub existe solo si los dos commits están publicados', con({}, async (p) => {
  assert.equal((await comprobar(p)).comprobado.on_github, true);
  commit(p.dir, 'sin publicar', { 'src/total.ts': 'v3\n' });
  assert.equal((await comprobar(p)).comprobado.on_github, false);
  git(p.dir, 'reset', '-q', '--hard', p.entrega);
  git(p.dir, 'remote', 'set-url', 'origin', 'git@git.example.com:Acme/tienda.git');
  assert.equal((await comprobar(p)).comprobado.on_github, false, 'otro servidor de git no es GitHub');
}));

// ── AC-03: el examen intacto ────────────────────────────────────────────────────────────────────

test('AC-03: con el examen intacto la guarda no dice nada y la orden lo confirma', con({ modo: 'block' }, async (p) => {
  // contract: AC-03.pre1, AC-03.post2, AC-03.post3
  const r = await fusionar(p);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.veces, 1);
  assert.doesNotMatch(r.nota, /examen/);
  const orden = await comprobar(p);
  assert.equal(orden.code, 0, orden.salida);
  assert.match(orden.salida, /UC-701: el examen es el que se selló/);
}));

// ── AC-04: el sello que no vale ─────────────────────────────────────────────────────────────────

const SELLOS = {
  tardío: [{ seal: { commit: 'a'.repeat(40), code_files: ['src/total.ts'], code_files_total: 1 } }, /ya había código en la rama/],
  repetido: [{ seal: { commit: 'a'.repeat(40), reason: 'La prueba esperaba el total sin IVA' } }, /La prueba esperaba el total sin IVA/],
  caducado: [{ changed_criteria: [{ id: 'AC-02', change: 'text' }] }, /AC-02/],
  ausente: [{ seal: null }, /no se selló/],
};
for (const [marca, [extra, detalle]] of Object.entries(SELLOS)) {
  test(`AC-04: el mensaje dice que el sello es «${marca}»`, con({ modo: 'block' }, async (p) => {
    // contract: AC-04.pre1, AC-04.post2
    const respuesta = { ...IGUAL, status: 'changed', needs_person: true, marks: [marca], ...extra };
    const r = await fusionar(p, { comprobado: respuesta, sinSello: marca === 'ausente' });
    assert.equal(r.code, 2, r.salida);
    assert.match(r.stderr, new RegExp(`sello ${marca}`));
    assert.match(r.stderr, detalle);
    const orden = await comprobar(p, { comprobado: respuesta, sinSello: marca === 'ausente' });
    assert.equal(orden.code, 0, orden.salida);
    assert.match(orden.salida, new RegExp(`sello ${marca}`));
  }));
}

test('si la regla del examen cambió entre el sello y la entrega, el mensaje lo dice', con({ modo: 'block' }, async (p) => {
  const r = await fusionar(p, { comprobado: { ...CAMBIADO, rule_changed: { sealed: '2026-12-24.2', delivered: '2027-01-08.1' } } });
  assert.match(r.stderr, /2026-12-24\.2.*2027-01-08\.1/);
}));

// ── AC-05: los tableros sin sello ───────────────────────────────────────────────────────────────

for (const backend of ['freeform', 'trello', 'plane']) {
  test(`AC-05: con ${backend} la guarda avisa de que hace falta un tablero native y no detiene nada`, con({ backend, modo: 'block' }, async (p) => {
    // contract: AC-05.pre1, AC-05.post1, AC-05.post2
    const r = await fusionar(p, { comprobado: CAMBIADO });
    assert.equal(r.code, 0, r.salida);
    assert.match(r.nota, /sealed_exam/);
    assert.match(r.nota, /native/);
    assert.equal(r.veces, 0);
    const orden = await comprobar(p);
    assert.equal(orden.code, 0, orden.salida);
    assert.match(orden.salida, /native/);
    assert.equal(orden.llamadas.length, 0);
  }));
}

// ── Casos límite aceptados (Jesús, 2026-12-24) ──────────────────────────────────────────────────

/** Avanza main con `cambios`, la publica y deja el proyecto en la rama de la UC. */
function avanzaMain(p, cambios) {
  git(p.dir, 'switch', '-q', 'main');
  const sha = commit(p.dir, 'otra UC', cambios);
  publicar(p.dir, 'main', sha);
  git(p.dir, 'switch', '-q', 'feature/UC-701-total');
  return sha;
}

test('lo que llega de main no cuenta', con({}, async (p) => {
  avanzaMain(p, { [PASOS]: 'pasos de otra UC\n', [CONFIG]: null, 'tests/utilidades/fechas.ts': 'nuevo en main\n' });
  assert.deepEqual((await comprobar(p)).comprobado.from_base, [], 'main ha avanzado, pero la rama aún no lo tiene');
  git(p.dir, 'merge', '-q', '--no-edit', 'main');
  assert.deepEqual((await comprobar(p)).comprobado.from_base.sort(), [CONFIG, PASOS, 'tests/utilidades/fechas.ts'].sort());
}));

test('lo que llega de main no cuenta: tampoco si la rama se rehace encima', con({}, async (p) => {
  avanzaMain(p, { [PASOS]: 'pasos de otra UC\n' });
  git(p.dir, 'rebase', '-q', 'main');
  assert.deepEqual((await comprobar(p)).comprobado.from_base, [PASOS]);
}));

test('lo que llega de main no cuenta: lo que cambia la UC sí, aunque main también lo toque o vuelva a lo de main', con({}, async (p) => {
  // La UC sella una prueba propia de los pasos y después la deja como estaba en main: eso lo cambió ella.
  const sello = commit(p.dir, 'los pasos de la UC', { [PASOS]: 'pasos 1\npasos de la UC\n' });
  commit(p.dir, 'vuelve a lo de main', { [PASOS]: 'pasos 1\n' });
  avanzaMain(p, { [CI]: 'ci 1\nci de otra UC\n' });
  git(p.dir, 'merge', '-q', '--no-edit', 'main');
  commit(p.dir, 'y además lo cambia la UC', { [CI]: 'ci 1\nci de otra UC\nci de la UC\n' });
  assert.deepEqual((await comprobar(p, { sello: { commit: sello } })).comprobado.from_base, []);
}));

test('lo que llega de main no cuenta: con el sello repetido se mide desde el primero, y sin su commit no se descuenta nada', con({}, async (p) => {
  avanzaMain(p, { [PASOS]: 'pasos de otra UC\n' });
  git(p.dir, 'merge', '-q', '--no-edit', 'main');
  const segundo = git(p.dir, 'rev-parse', 'HEAD');
  assert.deepEqual((await comprobar(p, { sello: { commit: segundo, first_commit: p.sello } })).comprobado.from_base, [PASOS]);
  assert.deepEqual((await comprobar(p, { sello: { commit: 'f'.repeat(40) } })).comprobado.from_base, []);
}));

test('en block sin servidor no se fusiona', con({ modo: 'block' }, async (p) => {
  for (const opciones of [
    { url: 'http://127.0.0.1:1/mcp' },
    { credencial: false },
    { comprobado: { success: false, code: 'EXAM_CHECKS_NOT_READY', error: 'not ready' } },
    { comprobado: { success: false, error: 'tool desconocida' } },
  ]) {
    const r = await fusionar(p, opciones);
    assert.equal(r.code, 2, JSON.stringify(opciones) + r.salida);
    assert.match(r.stderr, /sealed_exam/);
    assert.match(r.stderr, /no se ha podido comprobar/);
  }
}));

test('en block sin servidor no se fusiona: tampoco si no contesta, y lo dice antes de que el hook se corte', async () => {
  const { hooks } = JSON.parse(readFileSync(join(repoRoot, '.claude/settings.json'), 'utf8'));
  const { timeout } = hooks.PreToolUse.flatMap((h) => h.hooks).find((h) => h.command.includes('merge-guard.mjs'));
  await Promise.all(['get_uc', 'check_exam'].map((cuelga) => con({ modo: 'block' }, async (p) => {
    const r = await fusionar(p, { cuelga });
    assert.equal(r.code, 2, r.salida);
    assert.match(r.stderr, /no se ha podido comprobar/);
    assert.ok(r.ms < (timeout - 3) * 1000, `${cuelga}: ${r.ms} ms de ${timeout} s`);
  })()));
});

test('sin servidor en «warn» lo dice y la fusión sigue', con({}, async (p) => {
  const r = await fusionar(p, { url: 'http://127.0.0.1:1/mcp' });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.nota, /no se ha podido comprobar/);
}));

test('se compara el commit de la PR', con({ modo: 'block' }, async (p) => {
  // En la carpeta hay otro commit y otra rama; la PR sigue en la entrega.
  commit(p.dir, 'aún sin subir', { [PASOS]: 'pasos 3\n' });
  git(p.dir, 'switch', '-q', 'main');
  const { comprobado: args } = await fusionar(p);
  assert.equal(args.commit, p.entrega);
  assert.equal(de(args, PASOS).blob, huella(p.dir, p.entrega, PASOS));
  assert.equal(de(args, FEATURE).kind, 'pruebas_de_la_uc');
}));

test('se compara el commit de la PR: sin número es la de la rama, aunque la salida vaya a otro sitio', con({ modo: 'block' }, async (p) => {
  const prs = { actual: { headRefOid: p.entrega, baseRefName: 'main', url: 'https://github.com/Acme/tienda/pull/12' } };
  for (const command of ['gh pr merge --squash 2>&1 | tail -3', 'gh pr merge --squash > salida.log', 'gh pr merge --squash >salida.log 2>/dev/null']) {
    const r = await fusionar(p, { command, prs });
    assert.equal(r.code, 0, `${command}\n${r.salida}`);
    assert.equal(r.comprobado?.commit, p.entrega, command);
  }
}));

test('se compara el commit de la PR: si no se sabe cuál es o no está en el equipo, no se da por bueno', con({ modo: 'block' }, async (p) => {
  const url = 'https://github.com/Acme/tienda/pull/12';
  for (const prs of [{}, { 12: { headRefOid: 'f'.repeat(40), baseRefName: 'main', url } }]) {
    const r = await fusionar(p, { prs });
    assert.equal(r.code, 2, r.salida);
    assert.match(r.stderr, /no se ha podido comprobar/);
    assert.equal(r.veces, 0);
  }
}));

test('el nombre del repositorio vale en mayúsculas o en minúsculas', con({ modo: 'block' }, async (p) => {
  const prs = { 12: { headRefOid: p.entrega, baseRefName: 'main', url: 'https://github.com/acme/Tienda/pull/12' } };
  const r = await fusionar(p, { prs, comprobado: CAMBIADO });
  assert.equal(r.code, 2, r.salida);
  assert.equal(r.comprobado.commit, p.entrega);
}));

test('la PR de otro repositorio en el que la UC no tiene sello no es su entrega', con({ modo: 'block' }, async (p) => {
  const prs = { 'Acme/tablero#40': { headRefOid: 'e'.repeat(40), baseRefName: 'main', url: 'https://github.com/Acme/tablero/pull/40' } };
  const r = await fusionar(p, { command: 'gh pr merge 40 --repo Acme/tablero --squash', prs, comprobado: CAMBIADO });
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.veces, 0);
  assert.doesNotMatch(r.nota, /examen/);
}));

// ── Hallazgos de la revisión por riesgo de US-173 ────────────────────────────────────────────────

test('Hallazgo de la revisión por riesgo: la guarda ve la fusión aunque vaya dentro de otra orden o con su ruta', con({ modo: 'block' }, async (p) => {
  const fusion = 'gh pr merge 12 --squash';
  const formas = [
    `OUT=$(${fusion})`,
    `OUT="$(${fusion} 2>&1)"; echo "$OUT"`,
    `if ! OUT=$(${fusion}); then exit 1; fi`,
    `echo "$(echo "$(${fusion})")"`,
    `OUT=\`${fusion}\``,
    `echo "hecho: \`${fusion}\`"`,
    `/usr/bin/${fusion}`,
    `/opt/homebrew/bin/${fusion}`,
    `eval "${fusion}"`,
    `eval ${fusion}`,
    `bash -c 'OUT=$(${fusion}); echo "$OUT"'`,
    `jq . <<< "$X"\n${fusion}`,
    `git commit -m "$(cat <<'EOF'\n1) don't\nEOF\n)" && ${fusion}`,
  ];
  const salidas = await Promise.all(formas.map((command) => fusionar(p, { command, comprobado: CAMBIADO })));
  assert.deepEqual(formas.filter((_, i) => salidas[i].code !== 2), []);
  for (const r of salidas) assert.match(r.stderr, /el examen cambió/);
}));

test('Hallazgo de la revisión por riesgo: nombrar la fusión en un texto no es fusionar', con({ modo: 'block' }, async (p) => {
  const menciones = [
    `git commit -m 'después, $(gh pr merge 12) o \`gh pr merge 12\`'`,
    `git commit -m "después, gh pr merge 12"`,
    `git commit -m "después, \\\`gh pr merge 12\\\`"`,
    `git commit -m "$(cat <<'EOF'\n1) don't\n2) después, \`gh pr merge 12\` y $(gh pr merge 12)\nEOF\n)"`,
  ];
  const salidas = await Promise.all(menciones.map((command) => fusionar(p, { command, comprobado: CAMBIADO })));
  assert.deepEqual(menciones.filter((_, i) => salidas[i].code !== 0 || salidas[i].nota), []);
}));

test('Hallazgo de la revisión por riesgo: con varias fusiones en una orden, en «block» se piden una a una', con({ modo: 'block' }, async (p) => {
  const prs = {
    12: { headRefOid: p.entrega, baseRefName: 'main', url: 'https://github.com/Acme/tienda/pull/12' },
    'Acme/tablero#99': { headRefOid: 'e'.repeat(40), baseRefName: 'main', url: 'https://github.com/Acme/tablero/pull/99' },
  };
  for (const command of [
    'gh pr merge 99 --repo Acme/tablero --squash; gh pr merge 12 --squash',
    'gh pr merge 99 -R Acme/tablero --squash && OUT=$(gh pr merge 12 --squash)',
    'bash -c "gh pr merge 99 -R Acme/tablero; gh pr merge 12"',
  ]) {
    const r = await fusionar(p, { command, prs });
    assert.equal(r.code, 2, `${command}\n${r.salida}`);
    assert.match(r.stderr, /2 PR/);
    assert.match(r.stderr, /una a una/);
  }
  // La misma PR escrita dos veces (reintentar) es una sola fusión.
  const otra = await fusionar(p, { command: 'gh pr merge 12 --squash || gh pr merge 12 --squash', prs });
  assert.equal(otra.code, 0, otra.salida);
  assert.equal(otra.comprobado.commit, p.entrega);
}));

test('Hallazgo de la revisión por riesgo: la PR de otro repositorio en una rama de la UC es su entrega, salvo que solo lleve documentación', con({ modo: 'block' }, async (p) => {
  const enTablero = (headRefName, path) => ({
    'Acme/tablero#40': { headRefOid: 'e'.repeat(40), baseRefName: 'main', url: 'https://github.com/Acme/tablero/pull/40', headRefName, changedFiles: 1, files: [{ path }] },
  });
  const command = 'gh pr merge 40 -R Acme/tablero --squash';
  const r = await fusionar(p, { command, prs: enTablero('feature/UC-701-tablero', 'src/tablero.ts') });
  assert.equal(r.code, 2, r.salida);
  assert.match(r.stderr, /Acme\/tablero/);
  for (const prs of [enTablero('docs/UC-701-prd', 'doc/prd/total.md'), enTablero('feature/UC-702-tablero', 'src/tablero.ts')]) {
    const otra = await fusionar(p, { command, prs });
    assert.equal(otra.code, 0, otra.salida);
    assert.doesNotMatch(otra.nota, /sealed_exam/);
  }
}));

// ── La orden ────────────────────────────────────────────────────────────────────────────────────

test('la orden enseña qué cambió y que lo verá una persona, sin fallar', con({}, async (p) => {
  const r = await comprobar(p, { comprobado: CAMBIADO });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /3 ficheros/);
  assert.match(r.salida, /scripts\/ci-local\.sh \(cambiado\)/);
  assert.match(r.salida, /persona/);
}));

test('la orden falla si no se ha podido comprobar o si no hay entrega', con({}, async (p) => {
  const sinRed = await comprobar(p, { url: 'http://127.0.0.1:1/mcp' });
  assert.equal(sinRed.code, 1, sinRed.salida);
  assert.match(sinRed.salida, /no se ha podido comprobar/);
  git(p.dir, 'switch', '-q', 'main');
  const enMain = await comprobar(p);
  assert.equal(enMain.code, 2, enMain.salida);
  assert.equal(enMain.veces, 0);
}));

// ── Las skills ──────────────────────────────────────────────────────────────────────────────────

test('/implement y /fix comprueban el examen al dejar la UC en revisión, con la PR ya subida', () => {
  const orden = /examen\.mjs comprobar --uc/;
  const cierre = readFileSync(join(repoRoot, '.claude/skills/implement/reference/cierre.md'), 'utf8');
  assert.match(cierre, orden);
  assert.ok(cierre.search(orden) > cierre.indexOf('gh pr create'), 'va después de abrir la PR');
  assert.ok(cierre.search(orden) < cierre.indexOf('### 8.5.1c'), 'va antes de pedir la aceptación');
  const fix = readFileSync(join(repoRoot, '.claude/skills/fix/SKILL.md'), 'utf8');
  assert.match(fix, orden);
  assert.ok(fix.search(orden) > fix.indexOf('push y PR'), 'va después de subir la PR');
  assert.ok(fix.search(orden) < fix.indexOf('## Paso 10'), 'va antes de fusionar');
});
