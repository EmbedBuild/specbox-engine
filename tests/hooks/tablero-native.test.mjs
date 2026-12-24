/**
 * UC-14902 — los hooks leen el tablero native con su sesión abierta.
 *
 * `get_uc` y `story_risk_status` leen el tablero de la sesión MCP: sin `set_auth_token` responden
 * «Backend credentials not configured». El cliente de los hooks abría una sesión nueva por llamada y
 * no lo hacía, así que en native merge-guard nunca tuvo los datos de la UC (closing_evidence y
 * human_acceptance no podían detener nada desde UC-12401) ni los de la historia (la nota de riesgo).
 *
 * Un MCP falso hace lo mismo que el de producción (comprobado contra él el 2026-12-06): sin abrir el
 * tablero en la sesión, esas dos tools dan el error de credenciales. Con el arreglo:
 * - `llamarTool({ tablero })` abre el tablero en la misma sesión antes de llamar a la tool;
 * - `datosDeLaHistoria` devuelve la historia de la UC;
 * - merge-guard detiene en «block» una UC sin recibos, con los datos del tablero native.
 * Ejecutar: node --test tests/hooks/tablero-native.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { llamarTool } from '../../.claude/hooks/lib/mcp-client.mjs';
import { datosDeLaHistoria } from '../../.claude/hooks/lib/riesgo-historia.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/merge-guard.mjs');
const BOARD = 'EmbedBuild/demo';
const SIN_CREDENCIALES =
  "Error calling tool 'get_uc': Backend credentials not configured for this session. Call set_auth_token(...) first.";

/** Un MCP falso: sesiones por cabecera, y las tools del tablero solo con la sesión abierta. */
async function mcpFalso({ uc, historia, politica }) {
  const abiertas = new Map(); // sesión → proyecto abierto con set_auth_token
  const llamadas = [];
  let n = 0;
  const server = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      const m = JSON.parse(cuerpo);
      let sesion = req.headers['mcp-session-id'];
      if (m.method === 'initialize') sesion = `s${++n}`;
      if (m.id === undefined) {
        res.writeHead(202, { 'mcp-session-id': sesion });
        return res.end();
      }
      const responder = (result) => {
        res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': sesion });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
      };
      if (m.method === 'initialize') return responder({ protocolVersion: '2025-06-18', capabilities: {}, serverInfo: { name: 'falso', version: '1' } });
      const { name, arguments: args } = m.params;
      llamadas.push({ sesion, name, args });
      const texto = (obj) => responder({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] });
      if (name === 'set_auth_token') {
        if (args.backend_type !== 'native' || !args.project_id) return texto({ success: false, error: 'mal' });
        abiertas.set(sesion, args.project_id);
        return texto({ success: true, backend: 'native', board_id: args.project_id });
      }
      if (name === 'get_enforcement_policy') return texto({ success: true, backend_type: 'native', policy: politica });
      if (name === 'record_enforcement_event') return texto({ success: true });
      const abierta = abiertas.get(sesion) === args.board_id;
      if (name === 'get_uc') return texto(abierta ? uc : SIN_CREDENCIALES);
      if (name === 'story_risk_status') return texto(abierta ? historia : SIN_CREDENCIALES.replace('get_uc', 'story_risk_status'));
      return texto({ success: false, error: `tool ${name} desconocida` });
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, llamadas, cerrar: () => new Promise((ok) => server.close(ok)) };
}

/** SPECBOX_HOME con un ayudante de cabeceras que da una credencial de prueba. */
function casaConCredencial() {
  const casa = mkdtempSync(join(tmpdir(), 'specbox-casa-'));
  mkdirSync(join(casa, 'bin'), { recursive: true });
  writeFileSync(join(casa, 'bin', 'mcp-headers.mjs'), "export async function headersFor() { return { Authorization: 'Bearer prueba' }; }\n");
  return casa;
}

const UC_SIN_RECIBOS = {
  uc_id: 'UC-701',
  us_id: 'US-70',
  status: 'review',
  acceptance_criteria: [{ id: 'AC-01', text: 'Cobra', done: false, evidence: [] }],
  human_acceptance: null,
  review_verdicts: [],
};
const HISTORIA = {
  success: true,
  uc_id: 'UC-701',
  us_id: 'US-70',
  closes_story: true,
  ucs: [{ uc_id: 'UC-700', status: 'done', closed_files: ['web/app.tsx'] }, { uc_id: 'UC-701', status: 'review', closed_files: [] }],
  latest: null,
  review: null,
  rule_version: 'x',
  supported: true,
};
const POLITICA = {
  origin: 'new',
  measures: {
    closing_evidence: { mode: 'block', source: 'person', block_since: '2026-11-18T10:00:00+00:00' },
    human_acceptance: { mode: 'off', source: 'person' },
    sealed_exam: { mode: 'off', source: 'person' },
  },
};

test('UC-14902: llamarTool con «tablero» abre el tablero native en la misma sesión antes de la tool', async () => {
  const mcp = await mcpFalso({ uc: UC_SIN_RECIBOS, historia: HISTORIA, politica: POLITICA });
  try {
    const sin = await llamarTool({ url: mcp.url, nombre: 'get_uc', args: { board_id: BOARD, uc_id: 'UC-701' } });
    assert.match(String(sin.text), /Backend credentials not configured/, 'sin abrir el tablero, el servidor no tiene backend');
    const con = await llamarTool({ url: mcp.url, nombre: 'get_uc', args: { board_id: BOARD, uc_id: 'UC-701' }, tablero: BOARD });
    assert.equal(con.uc_id, 'UC-701');
    const ultimas = mcp.llamadas.slice(-2);
    assert.deepEqual(ultimas.map((l) => l.name), ['set_auth_token', 'get_uc']);
    assert.equal(ultimas[0].sesion, ultimas[1].sesion, 'la misma sesión MCP');
    assert.deepEqual(ultimas[0].args, { api_key: '', token: '', backend_type: 'native', project_id: BOARD }, 'con el token de la conexión, nunca uno escrito');
  } finally {
    await mcp.cerrar();
  }
});

test('UC-14902: llamarTool falla si el tablero no se abre, sin llamar a la tool', async () => {
  const mcp = await mcpFalso({ uc: UC_SIN_RECIBOS, historia: HISTORIA, politica: POLITICA });
  try {
    await assert.rejects(llamarTool({ url: mcp.url, nombre: 'get_uc', args: { board_id: '', uc_id: 'UC-701' }, tablero: ' ' }), /tablero/);
    assert.equal(mcp.llamadas.filter((l) => l.name === 'get_uc').length, 0);
  } finally {
    await mcp.cerrar();
  }
});

test('UC-14902: datosDeLaHistoria lee la historia del tablero native (antes daba null)', async () => {
  const mcp = await mcpFalso({ uc: UC_SIN_RECIBOS, historia: HISTORIA, politica: POLITICA });
  const casa = casaConCredencial();
  try {
    const datos = await datosDeLaHistoria({
      root: repoRoot,
      backendType: 'native',
      boardId: BOARD,
      ucId: 'UC-701',
      env: { SPECBOX_HOME: casa, SPECBOX_MCP_URL: mcp.url },
    });
    assert.ok(datos, 'la historia llega');
    assert.equal(datos.us_id, 'US-70');
    assert.equal(datos.closes_story, true);
    assert.deepEqual(datos.others.map((o) => o.uc_id), ['UC-700']);
  } finally {
    await mcp.cerrar();
    rmSync(casa, { recursive: true, force: true });
  }
});

/** merge-guard de verdad, en un repo native con su marcador; asíncrono para que el MCP falso responda. */
function mergeGuard({ url, casa }) {
  const dir = mkdtempSync(join(tmpdir(), 'merge-guard-native-'));
  spawnSync('git', ['init', '-q', '-b', 'feature/UC-701-x'], { cwd: dir });
  mkdirSync(join(dir, '.claude'), { recursive: true });
  mkdirSync(join(dir, '.quality'), { recursive: true });
  writeFileSync(join(dir, '.claude', 'settings.local.json'), JSON.stringify({ boardId: BOARD, backend_type: 'native' }));
  writeFileSync(
    join(dir, '.quality', 'active_uc.json'),
    JSON.stringify({ uc_id: 'UC-701', board_id: BOARD, started_at: '2026-12-01T10:00:00+00:00', reservation: { backend: 'native' } }),
  );
  const env = { ...process.env, SPECBOX_HOME: casa, SPECBOX_MCP_URL: url, CLAUDE_PROJECT_DIR: dir };
  delete env.SPECBOX_ENFORCEMENT_POLICY;
  return new Promise((ok) => {
    const hijo = spawn(process.execPath, [HOOK], { cwd: dir, env });
    let stdout = '';
    let stderr = '';
    hijo.stdout.on('data', (c) => (stdout += c));
    hijo.stderr.on('data', (c) => (stderr += c));
    hijo.on('close', (code) => {
      rmSync(dir, { recursive: true, force: true });
      ok({ code, stdout, stderr });
    });
    hijo.stdin.end(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'gh pr merge 12 --squash' }, cwd: dir }));
  });
}

test('UC-14902: merge-guard detiene en «block» una UC native sin recibos (antes no tenía datos y la dejaba pasar)', async () => {
  const mcp = await mcpFalso({ uc: UC_SIN_RECIBOS, historia: HISTORIA, politica: POLITICA });
  const casa = casaConCredencial();
  try {
    const r = await mergeGuard({ url: mcp.url, casa });
    assert.equal(r.code, 2, `merge-guard tiene que detener la fusión: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr + r.stdout, /closing_evidence/);
    assert.match(r.stderr + r.stdout, /AC-01/);
    const getUc = mcp.llamadas.find((l) => l.name === 'get_uc');
    const auth = mcp.llamadas.find((l) => l.name === 'set_auth_token' && l.sesion === getUc?.sesion);
    assert.ok(auth, 'get_uc va con el tablero abierto en su sesión');
  } finally {
    await mcp.cerrar();
    rmSync(casa, { recursive: true, force: true });
  }
});
