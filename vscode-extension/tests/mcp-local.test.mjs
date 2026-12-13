// UC-16402 (US-164) — the extension points a project at a local SpecBox MCP with a setting.
//
// AC-01 · `specbox.mcpUrl` (per folder) is production by default; with the local MCP the extension writes it in the
//         project's MCP configuration (the CLI's `_mcp_proyecto`: SpecBox-MCP with local scope).
// AC-02 · while the MCP Claude Code uses in a folder is not production, the status bar shows «SpecBox local».
// Edge cases 11-17 of the plan, and one more: only production or an address on this computer is accepted, so a
// cloned repo cannot point Claude Code at somebody else's server through its .vscode/settings.json.
//
// Pure functions over the compiled out/*.js with `vscode` stubbed, and the CLI bundled in the extension
// (specbox-cli/, copied at compile time) run in-process with a fake `claude` that keeps ~/.claude.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'out');
const require = createRequire(import.meta.url);

const avisos = [];
const ajustesPorCarpeta = new Map(); // fsPath → valor de specbox.mcpUrl
const vscodeStub = {
	l10n: { t: (s, ...args) => (args.length ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s) },
	env: { language: 'es', clipboard: { writeText: async () => {} } },
	Uri: { parse: (s) => ({ toString: () => s }) },
	StatusBarAlignment: { Left: 1 },
	MarkdownString: class { constructor(v) { this.value = v; } appendMarkdown(v) { this.value += v; } },
	ViewColumn: { One: 1 },
	window: {
		activeColorTheme: undefined,
		showInformationMessage: async (m) => { avisos.push(['info', m]); return undefined; },
		showWarningMessage: async (m) => { avisos.push(['warning', m]); return undefined; },
		createStatusBarItem: () => ({ show() {}, dispose() {} }),
	},
	workspace: {
		getConfiguration: (_section, uri) => ({
			get: (_key, def) => (ajustesPorCarpeta.has(uri?.fsPath) ? ajustesPorCarpeta.get(uri.fsPath) : def),
		}),
		workspaceFolders: [],
	},
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
	if (req === 'vscode') { return 'vscode-stub'; }
	return originalResolve.call(this, req, ...rest);
};
require.cache['vscode-stub'] = { id: 'vscode-stub', filename: 'vscode-stub', loaded: true, exports: vscodeStub };

const {
	REMOTE_MCP_URL, LEGACY_REMOTE_MCP_URLS, clasificarMcpUrl, aplicarMcpDeCarpeta, AplicadorMcp, aplicarMcpDelProyecto,
	mcpLocalDeCarpetas,
} = require(path.join(outDir, 'mcp.js'));
const { mcpDeLaCarpeta } = require(path.join(outDir, 'health.js'));
const { StatusBarManager } = require(path.join(outDir, 'statusbar.js'));
const { configureClaudeCode, helperCommand } = await import('../specbox-cli/lib/claude.mjs');
const { runInternal } = await import('../specbox-cli/lib/internal.mjs');
const { accountFor } = await import('../specbox-cli/lib/config.mjs');
const { fileStore } = await import('../specbox-cli/lib/store.mjs');

const LOCAL = 'http://127.0.0.1:54707/mcp';
const HELPER = '"/usr/local/bin/node" "/h/.specbox/bin/mcp-headers.mjs"';
const HEALTH_OK = {
	engineInstalled: true, engineVersion: '6.60.0', enginePath: '/home/ana/.specbox/specbox-engine',
	node: { ok: true, version: 'v22.1.0' }, claudeCode: { ok: true, version: '2.1.322' },
	engram: { ok: true, version: '1.9.0' }, skills: { installed: ['prd'], missing: [] },
	hooks: { ok: true, count: 30 }, settings: { ok: true },
	mcpSpecbox: { configured: true }, mcpEngram: { configured: true }, gga: { ok: false, version: null },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A fake `claude` keeping ~/.claude.json in `ruta`: the user scope and each folder's local scope (its `cwd`). */
function claudeFalso(ruta, inicial = {}) {
	const estado = { mcpServers: {}, projects: {}, ...structuredClone(inicial) };
	const llamadas = [];
	const guardar = () => fs.writeFileSync(ruta, JSON.stringify(estado));
	guardar();
	const run = (cmd, args, opts = {}) => {
		llamadas.push({ cmd, args, cwd: opts.cwd ?? null });
		if (args[0] === '--version') { return { status: 0, stdout: '2.1.322', stderr: '', error: null }; }
		const [, accion, nombre] = args;
		const scope = args[args.indexOf('--scope') + 1];
		const lugar = scope === 'user' ? estado : (estado.projects[opts.cwd] ??= {});
		lugar.mcpServers ??= {};
		if (accion === 'add-json') {
			if (lugar.mcpServers[nombre]) { return { status: 1, stdout: '', stderr: 'already exists', error: null }; }
			lugar.mcpServers[nombre] = JSON.parse(args[3]);
		} else if (accion === 'remove') {
			if (!lugar.mcpServers[nombre]) { return { status: 1, stdout: '', stderr: 'no such server', error: null }; }
			delete lugar.mcpServers[nombre];
		}
		guardar();
		return { status: 0, stdout: '', stderr: '', error: null };
	};
	return { run, llamadas, estado };
}

/** A machine: a folder per project, ~/.claude.json with production at user scope, and the CLI store. */
function maquina(nombres = ['demo']) {
	const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-mcp-local-')));
	const carpetas = nombres.map((n) => {
		const fsPath = path.join(base, n);
		fs.mkdirSync(path.join(fsPath, '.claude'), { recursive: true });
		return { name: n, uri: { fsPath } };
	});
	const home = path.join(base, 'specbox-home');
	fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
	fs.writeFileSync(path.join(home, 'bin', 'mcp-headers.mjs'), '// ayudante\n');
	const claudeJson = path.join(base, '.claude.json');
	const claude = claudeFalso(claudeJson, {
		mcpServers: { 'SpecBox-MCP': { type: 'http', url: REMOTE_MCP_URL, headersHelper: HELPER } },
	});
	return { base, carpetas, home, claudeJson, claude, store: fileStore(home) };
}

/** The bundled CLI as the extension calls it (SpecboxCli.call), run in-process: JSON in, JSON out. */
function cliDe(m, { espera = () => 0 } = {}) {
	const llamadas = [];
	const terminadas = []; // the mcp_url of each _mcp_proyecto, in the order they finished
	return {
		llamadas,
		terminadas,
		async call(command, input) {
			llamadas.push({ command, input });
			await sleep(espera(llamadas.length));
			let salida = null;
			await runInternal(command, {
				config: { mcpUrl: REMOTE_MCP_URL, cloudApi: 'https://api-cloud.specbox.build/api' },
				store: m.store,
				account: accountFor(REMOTE_MCP_URL),
				home: m.home,
				fetchImpl: async () => ({ status: 200, json: async () => ({}) }),
				readInput: async () => input,
				out: (o) => { salida = o; },
				deps: { runCommand: m.claude.run, claudeJsonPath: m.claudeJson, nodePath: '/usr/local/bin/node' },
			});
			if (command === '_mcp_proyecto') { terminadas.push(input.mcp_url); }
			return salida;
		},
	};
}

const entradaLocal = (m, carpeta) => m.claude.estado.projects[carpeta.uri.fsPath]?.mcpServers?.['SpecBox-MCP'] ?? null;
const ajustesDe = (carpeta) => {
	const f = path.join(carpeta.uri.fsPath, '.claude', 'settings.local.json');
	return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
};
const leerClaude = (m) => JSON.parse(fs.readFileSync(m.claudeJson, 'utf8'));

test('AC-01 · specbox.mcpUrl: production by default, per folder, and ignored in Restricted Mode', () => {
	const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
	const ajuste = pkg.contributes.configuration.properties['specbox.mcpUrl'];
	assert.equal(ajuste.default, REMOTE_MCP_URL);
	assert.equal(ajuste.scope, 'resource');
	assert.ok(pkg.capabilities.untrustedWorkspaces.restrictedConfigurations.includes('specbox.mcpUrl'));
	for (const nls of ['package.nls.json', 'package.nls.es.json']) {
		const textos = JSON.parse(fs.readFileSync(path.join(root, nls), 'utf8'));
		assert.ok(textos['configuration.mcpUrl.markdownDescription']?.includes('127.0.0.1:54707'), nls);
	}
	assert.deepEqual(clasificarMcpUrl(REMOTE_MCP_URL), { modo: 'produccion' });
});

test('AC-01 · with the default value the extension never calls _mcp_proyecto', async () => {
	const m = maquina();
	const cli = cliDe(m);
	assert.deepEqual(await aplicarMcpDeCarpeta(cli, m.carpetas[0].uri.fsPath, REMOTE_MCP_URL, false), { accion: 'nada' });
	assert.deepEqual(await aplicarMcpDeCarpeta(cli, m.carpetas[0].uri.fsPath, undefined, false), { accion: 'nada' });
	assert.equal(cli.llamadas.length, 0);
});

test('AC-01 · with the local MCP it calls _mcp_proyecto with the root of each folder, and the project gets it', async () => {
	const m = maquina(['uno', 'dos']);
	const cli = cliDe(m);
	for (const c of m.carpetas) { ajustesPorCarpeta.set(c.uri.fsPath, 'http://localhost:54707/'); }
	avisos.length = 0;
	await aplicarMcpDelProyecto(new AplicadorMcp(cli), m.carpetas, false);
	assert.deepEqual(cli.llamadas.map((l) => [l.command, l.input.project_root, l.input.mcp_url]),
		m.carpetas.map((c) => ['_mcp_proyecto', c.uri.fsPath, LOCAL]));
	for (const c of m.carpetas) {
		assert.equal(entradaLocal(m, c)?.url, LOCAL, `${c.name}: SpecBox-MCP with local scope`);
		assert.equal(ajustesDe(c).env.SPECBOX_MCP_URL, LOCAL);
	}
	assert.equal(m.claude.estado.mcpServers['SpecBox-MCP'].url, REMOTE_MCP_URL, 'the user scope stays in production');
	assert.deepEqual(avisos, [], 'on activation it says nothing');
});

test('AC-01 · back to production (the person changed the setting): the local entry and its variable go', async () => {
	const m = maquina();
	const cli = cliDe(m);
	const [c] = m.carpetas;
	await aplicarMcpDeCarpeta(cli, c.uri.fsPath, LOCAL, true);
	assert.equal(entradaLocal(m, c)?.url, LOCAL);
	const r = await aplicarMcpDeCarpeta(cli, c.uri.fsPath, REMOTE_MCP_URL, true);
	assert.equal(r.accion, 'aplicada');
	assert.equal(entradaLocal(m, c), null);
	assert.equal(ajustesDe(c).env?.SPECBOX_MCP_URL, undefined);
	assert.equal(m.claude.estado.mcpServers['SpecBox-MCP'].url, REMOTE_MCP_URL);
});

test('case 12 · local → production → local in a row: the last value wins', async () => {
	// The production call (the second) is the slow one: run all at once, it would finish last and leave production.
	const espera = (n) => (n === 2 ? 60 : 0);
	const valores = [LOCAL, REMOTE_MCP_URL, LOCAL];

	const control = maquina();
	const sinCola = cliDe(control, { espera });
	const [cc] = control.carpetas;
	await Promise.all(valores.map((v) => aplicarMcpDeCarpeta(sinCola, cc.uri.fsPath, v, true)));
	assert.deepEqual(sinCola.terminadas, [LOCAL, LOCAL, REMOTE_MCP_URL], 'control: without the queue production stays');
	assert.equal(entradaLocal(control, cc), null);

	const m = maquina();
	const cli = cliDe(m, { espera });
	const [c] = m.carpetas;
	const aplicador = new AplicadorMcp(cli);
	await Promise.all(valores.map((v) => aplicador.aplicar(c.uri.fsPath, v, true)));
	assert.deepEqual(cli.terminadas, valores);
	assert.equal(entradaLocal(m, c)?.url, LOCAL);
});

test('case 13 · an empty setting is production and never writes an empty URL', async () => {
	const m = maquina();
	const cli = cliDe(m);
	assert.deepEqual(clasificarMcpUrl(''), { modo: 'produccion' });
	assert.deepEqual(clasificarMcpUrl('   '), { modo: 'produccion' });
	await aplicarMcpDeCarpeta(cli, m.carpetas[0].uri.fsPath, '', true);
	assert.equal(cli.llamadas.length, 1);
	assert.equal(cli.llamadas[0].input.mcp_url, REMOTE_MCP_URL);
});

test('case 15 · a URL without a scheme or with another one is rejected with a message and nothing is written', async () => {
	const m = maquina();
	const cli = cliDe(m);
	for (const valor of ['127.0.0.1:54707', 'localhost:54707', 'ftp://127.0.0.1:54707/mcp', 'http://']) {
		assert.equal(clasificarMcpUrl(valor).modo, 'invalida', valor);
		ajustesPorCarpeta.set(m.carpetas[0].uri.fsPath, valor);
		avisos.length = 0;
		await aplicarMcpDelProyecto(new AplicadorMcp(cli), m.carpetas, true);
		assert.equal(avisos.length, 1, valor);
		assert.equal(avisos[0][0], 'warning');
		assert.ok(avisos[0][1].includes('demo') && avisos[0][1].includes(valor), avisos[0][1]);
	}
	assert.equal(cli.llamadas.length, 0);
	assert.equal(entradaLocal(m, m.carpetas[0]), null);
});

test('only production or this computer: a cloned repo cannot point Claude Code at another server', async () => {
	const m = maquina();
	const cli = cliDe(m);
	for (const valor of ['https://mcp.ejemplo.com/mcp', 'http://10.0.0.5:54707/mcp', 'http://127.0.0.1.ejemplo.com/mcp']) {
		assert.equal(clasificarMcpUrl(valor).modo, 'invalida', valor);
		assert.equal((await aplicarMcpDeCarpeta(cli, m.carpetas[0].uri.fsPath, valor, true)).accion, 'invalida', valor);
	}
	for (const valor of ['http://127.0.0.1:54707/mcp', 'http://localhost:54707', 'http://[::1]:54707/mcp']) {
		assert.equal(clasificarMcpUrl(valor).modo, 'local', valor);
	}
	assert.equal(cli.llamadas.length, 0);
});

test('case 16 · the earlier production name counts as production: no local entry and no «SpecBox local»', async () => {
	const m = maquina();
	const cli = cliDe(m);
	const [antiguo] = LEGACY_REMOTE_MCP_URLS;
	assert.deepEqual(clasificarMcpUrl(antiguo), { modo: 'produccion' });
	assert.deepEqual(await aplicarMcpDeCarpeta(cli, m.carpetas[0].uri.fsPath, antiguo, false), { accion: 'nada' });
	const claudeJson = { mcpServers: { 'SpecBox-MCP': { type: 'http', url: antiguo } } };
	assert.deepEqual(await mcpLocalDeCarpetas(m.carpetas, claudeJson, async () => true), []);
});

test('AC-02 · mcpDeLaCarpeta: the local entry of the folder first (also by its real path), else the user one', () => {
	const m = maquina();
	const [c] = m.carpetas;
	const enlace = path.join(m.base, 'enlace-demo');
	fs.symlinkSync(c.uri.fsPath, enlace);
	const usuario = { mcpServers: { 'SpecBox-MCP': { url: REMOTE_MCP_URL } } };
	assert.equal(mcpDeLaCarpeta(usuario, c.uri.fsPath), REMOTE_MCP_URL);
	const conLocal = { ...usuario, projects: { [c.uri.fsPath]: { mcpServers: { 'SpecBox-MCP': { url: LOCAL } } } } };
	assert.equal(mcpDeLaCarpeta(conLocal, c.uri.fsPath), LOCAL);
	assert.equal(mcpDeLaCarpeta(conLocal, enlace), LOCAL, 'VSCode may open the folder through a link');
	assert.equal(mcpDeLaCarpeta({}, c.uri.fsPath), null);
	assert.equal(mcpDeLaCarpeta(null, c.uri.fsPath), null);
});

test('AC-02 · the status bar says «SpecBox local» while a folder uses another MCP, and not without it', () => {
	const bar = new StatusBarManager();
	bar.update(HEALTH_OK);
	assert.ok(!bar.item.text.includes('SpecBox local'), bar.item.text);
	bar.setMcpLocal([{ carpeta: 'demo', ruta: '/p/demo', url: LOCAL, credencial: true }]);
	assert.ok(bar.item.text.includes('SpecBox local'), bar.item.text);
	assert.ok(bar.item.text.includes('ready'), bar.item.text);
	assert.ok(bar.item.tooltip.value.includes(LOCAL) && bar.item.tooltip.value.includes('demo'), bar.item.tooltip.value);
	bar.setMcpLocal([]);
	assert.ok(!bar.item.text.includes('SpecBox local'), bar.item.text);
});

test('case 14 · two folders, one local: «SpecBox local» and the tooltip names that folder', async () => {
	const m = maquina(['local', 'produccion']);
	const [local, prod] = m.carpetas;
	m.claude.run('claude', ['mcp', 'add-json', 'SpecBox-MCP', JSON.stringify({ type: 'http', url: LOCAL }), '--scope', 'local'], { cwd: local.uri.fsPath });
	const conCredencial = [];
	const lista = await mcpLocalDeCarpetas(m.carpetas, leerClaude(m), async (url) => { conCredencial.push(url); return true; });
	assert.deepEqual(lista, [{ carpeta: 'local', ruta: local.uri.fsPath, url: LOCAL, credencial: true }]);
	assert.deepEqual(conCredencial, [LOCAL]);
	const bar = new StatusBarManager();
	bar.update(HEALTH_OK);
	bar.setMcpLocal(lista);
	assert.ok(bar.item.text.includes('SpecBox local'));
	assert.ok(bar.item.tooltip.value.includes('local') && !bar.item.tooltip.value.includes(prod.uri.fsPath));
});

test('without a credential for that URL, the bar counts one more pending item with specbox-local conectar', async () => {
	const m = maquina();
	const [c] = m.carpetas;
	m.claude.run('claude', ['mcp', 'add-json', 'SpecBox-MCP', JSON.stringify({ type: 'http', url: LOCAL }), '--scope', 'local'], { cwd: c.uri.fsPath });
	const lista = await mcpLocalDeCarpetas(m.carpetas, leerClaude(m), async () => false);
	const bar = new StatusBarManager();
	bar.update(HEALTH_OK);
	bar.setMcpLocal(lista);
	assert.ok(bar.item.text.includes('1 pending') && bar.item.text.includes('SpecBox local'), bar.item.text);
	assert.ok(bar.item.tooltip.value.includes(`specbox-local conectar ${c.uri.fsPath}`), bar.item.tooltip.value);
});

test('case 11 · activation (configureClaudeCode at user scope and the setting by default) leaves the local entry', async () => {
	const m = maquina();
	const [c] = m.carpetas;
	await aplicarMcpDeCarpeta(cliDe(m), c.uri.fsPath, LOCAL, true);
	const antes = m.claude.llamadas.length;
	// What activation runs: _configure (configureClaudeCode, user scope) and the setting with its default value.
	configureClaudeCode({ mcpUrl: REMOTE_MCP_URL, helperCmd: helperCommand('/h/.specbox/bin/mcp-headers.mjs', '/usr/local/bin/node'), run: m.claude.run, claudeJsonPath: m.claudeJson });
	const cli = cliDe(m);
	assert.deepEqual(await aplicarMcpDeCarpeta(cli, c.uri.fsPath, REMOTE_MCP_URL, false), { accion: 'nada' });
	assert.equal(cli.llamadas.length, 0);
	const nuevas = m.claude.llamadas.slice(antes);
	assert.ok(nuevas.every((l) => !l.args.includes('local')), JSON.stringify(nuevas));
	assert.equal(entradaLocal(m, c)?.url, LOCAL);
	assert.equal(ajustesDe(c).env.SPECBOX_MCP_URL, LOCAL);
});

test('case 17 · signing out of the production account keeps the local entry and its credential', async () => {
	const m = maquina();
	const [c] = m.carpetas;
	m.store.write(accountFor(REMOTE_MCP_URL), { token: 'spbx_produccion', cloud_api: 'https://api-cloud.specbox.build/api' });
	const cli = cliDe(m);
	await cli.call('_mcp_proyecto', { project_root: c.uri.fsPath, mcp_url: LOCAL, credential: { token: 'spbx_local', cloud_api: 'http://127.0.0.1:54704/api' } });
	const antes = m.claude.llamadas.length;
	const salida = await cli.call('_disconnect'); // what «Sign out» runs (runSignOut)
	assert.equal(salida.had_credential, true);
	assert.equal(m.store.read(accountFor(REMOTE_MCP_URL)), null);
	assert.equal(m.store.read(accountFor(LOCAL))?.token, 'spbx_local');
	assert.equal(m.claude.llamadas.length, antes, 'signing out does not touch Claude Code');
	assert.equal(entradaLocal(m, c)?.url, LOCAL);
});
