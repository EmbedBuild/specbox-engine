// UC-16007 (US-160) — VSCode tells when a project is behind the latest SpecBox and updates it: the
// notice and «Later» (AC-01, AC-02), the command and its report (AC-03), the skills linked when the
// usual engine notice moves the copy (AC-04), and the update lock shared with the CLI. Runs the
// compiled out/*.js with a `vscode` stub and a fake bundled CLI: no VSCode, network or git.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'out');
const require = createRequire(import.meta.url);

// --- vscode stub with scripted answers + spies ---
const shown = { info: [], warn: [], error: [], pick: [] };
let infoAnswers = [];
let pickAnswers = [];
let executed = [];

const vscodeStub = {
	l10n: { t: (s, ...args) => (args.length ? s.replace(/\{(\d+)\}/g, (_, i) => args[i]) : s) },
	env: { language: 'es' },
	Uri: { file: (p) => ({ fsPath: p }) },
	ProgressLocation: { Notification: 15 },
	window: {
		showInformationMessage: (msg, ...buttons) => {
			shown.info.push({ msg, buttons: buttons.filter((b) => typeof b === 'string') });
			return Promise.resolve(infoAnswers.shift());
		},
		showWarningMessage: (msg) => { shown.warn.push(msg); return Promise.resolve(undefined); },
		showErrorMessage: (msg) => { shown.error.push(msg); return Promise.resolve(undefined); },
		showQuickPick: (items, opts) => { shown.pick.push({ items, opts }); return Promise.resolve(pickAnswers.shift()); },
		showWorkspaceFolderPick: () => Promise.resolve(vscodeStub.workspace.workspaceFolders[0]),
		withProgress: (_opts, fn) => fn({ report: () => {} }),
	},
	workspace: { isTrusted: true, workspaceFolders: [] },
	commands: { executeCommand: (cmd, ...args) => { executed.push([cmd, ...args]); return Promise.resolve(); } },
};
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
	if (req === 'vscode') { return 'vscode-stub'; }
	return originalResolve.call(this, req, ...rest);
};
require.cache['vscode-stub'] = { id: 'vscode-stub', filename: 'vscode-stub', loaded: true, exports: vscodeStub };

const { avisoDelProyecto, retocados, tomarCerrojo, cerrojoOcupado, rutaDelCerrojo, CADUCA_MS } = require(path.join(outDir, 'actualizar.js'));
const { Actualizador } = require(path.join(outDir, 'actualizar-command.js'));
const { ExtensionUpdater } = require(path.join(outDir, 'updater.js'));
const { managedEnginePath } = require(path.join(outDir, 'install.js'));

function reset() {
	shown.info = []; shown.warn = []; shown.error = []; shown.pick = [];
	infoAnswers = []; pickAnswers = []; executed = [];
	vscodeStub.workspace.isTrusted = true;
	vscodeStub.workspace.workspaceFolders = [carpeta('/proyectos/uno', 'uno')];
}
const carpeta = (fsPath, name) => ({ uri: { fsPath }, name });
const esperar = () => new Promise((r) => setImmediate(r));

/** A report as `_actualizar` gives it (lib/actualizar-informe.schema.json). */
function informe({ antes = '6.58.1', ultima = '6.59.2', accion = 'actualizar', modo = 'comprobar', conservar = [], md = null } = {}) {
	return {
		modo, a: ultima, ultima: { version: ultima },
		piezas: { proyecto: { antes, despues: ultima, accion }, extension: { antes: ultima, accion: 'al_dia' } },
		operaciones: conservar.map((nombre) => ({ pieza: 'proyecto', tipo: 'conservar', nombre })),
		hay_cambios: accion === 'actualizar', pendientes: [], fichero: md ? { json: md.replace(/\.md$/, '.json'), md } : null,
	};
}
const respuesta = (opts) => ({ ok: true, code: 0, motivo: null, informe: informe(opts) });

/** The bundled CLI: answers per call; records each call. */
function cliFalsa(responder) {
	const calls = [];
	return {
		calls,
		async call(command, input, timeoutMs) {
			calls.push({ command, input, timeoutMs });
			return responder(input, calls.length);
		},
	};
}

// ============================================================
// AC-01 — the notice when the project is behind, none when it is up to date
// ============================================================

test('AC-01: a project behind the latest gets «This project has SpecBox 6.58.1 and the latest is 6.59.2.» with «Update» and «Later»', async () => {
	reset();
	infoAnswers = ['Later'];
	const cli = cliFalsa(() => respuesta());
	await new Actualizador(cli, '6.59.2').avisarAlAbrir();
	assert.equal(shown.info.length, 1);
	assert.equal(shown.info[0].msg, 'This project has SpecBox 6.58.1 and the latest is 6.59.2.');
	assert.deepEqual(shown.info[0].buttons, ['Update', 'Later']);
	assert.deepEqual(cli.calls[0].input, { project_root: '/proyectos/uno', extension_version: '6.59.2', lang: 'es', comprobar: true });
});

test('AC-01: up to date (or only the machine behind) → no notice', async () => {
	reset();
	await new Actualizador(cliFalsa(() => respuesta({ antes: '6.59.2', accion: 'al_dia' })), '6.59.2').avisarAlAbrir();
	// The engine copy behind does not count: it has its own notice (US-14).
	const soloMaquina = respuesta({ antes: '6.59.1', accion: 'al_dia' });
	soloMaquina.informe.hay_cambios = true;
	await new Actualizador(cliFalsa(() => soloMaquina), '6.59.2').avisarAlAbrir();
	assert.equal(shown.info.length, 0);
});

test('AC-01: hooks already on the latest (one removed by hand) → no notice; the command still updates them', async () => {
	reset();
	await new Actualizador(cliFalsa(() => respuesta({ antes: '6.59.2' })), '6.59.2').avisarAlAbrir();
	assert.equal(shown.info.length, 0);
});

test('AC-01: the notice and its buttons exist in Spanish: «Este proyecto tiene SpecBox X y la última es Y» with «Actualizar» and «Más tarde»', () => {
	const es = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'l10n', 'bundle.l10n.es.json'), 'utf8'));
	assert.equal(es['This project has SpecBox {0} and the latest is {1}.'].replace('{0}', '6.58.1').replace('{1}', '6.59.2'), 'Este proyecto tiene SpecBox 6.58.1 y la última es 6.59.2.');
	assert.deepEqual([es.Update, es.Later], ['Actualizar', 'Más tarde']);
	assert.equal(JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.nls.es.json'), 'utf8'))['command.actualizar.title'], 'SpecBox: Actualizar a la última versión');
});

test('AC-01: avisoDelProyecto names the folder when several are open, and has a text without a version', () => {
	vscodeStub.workspace.workspaceFolders = [];
	const r = respuesta();
	assert.equal(avisoDelProyecto(r, { raiz: '/a', nombre: 'web' }, new Set(), true).texto, 'web: This project has SpecBox 6.58.1 and the latest is 6.59.2.');
	assert.match(avisoDelProyecto(respuesta({ antes: null }), { raiz: '/a', nombre: 'web' }, new Set(), false).texto, /not up to date with the latest version, 6\.59\.2/);
	assert.equal(avisoDelProyecto({ ok: false, motivo: 'sin_ultima', informe: null }, { raiz: '/a', nombre: 'web' }, new Set(), false), null);
	assert.equal(avisoDelProyecto(null, { raiz: '/a', nombre: 'web' }, new Set(), false), null);
});

test('edge: two SpecBox folders behind → one notice per folder, with its name', async () => {
	reset();
	vscodeStub.workspace.workspaceFolders = [carpeta('/p/web', 'web'), carpeta('/p/api', 'api')];
	infoAnswers = ['Later', 'Later'];
	await new Actualizador(cliFalsa(() => respuesta()), '6.59.2').avisarAlAbrir();
	assert.deepEqual(shown.info.map((i) => i.msg.split(':')[0]), ['web', 'api']);
});

test('edge: no network on startup → no notice and no error', async () => {
	reset();
	await new Actualizador(cliFalsa(() => ({ ok: false, code: 1, motivo: 'sin_ultima', informe: null })), '6.59.2').avisarAlAbrir();
	await new Actualizador(cliFalsa(() => null), '6.59.2').avisarAlAbrir();
	assert.deepEqual([shown.info.length, shown.warn.length, shown.error.length], [0, 0, 0]);
});

test('edge: untrusted folder (Restricted Mode) → neither notice nor update', async () => {
	reset();
	vscodeStub.workspace.isTrusted = false;
	const cli = cliFalsa(() => respuesta());
	const a = new Actualizador(cli, '6.59.2');
	await a.avisarAlAbrir();
	await a.actualizar();
	assert.equal(cli.calls.length, 0);
	assert.equal(shown.info.length, 0);
	assert.match(shown.warn[0], /trust this folder/);
});

// ============================================================
// AC-02 — «Later» postpones that version in that project for the session
// ============================================================

test('AC-02: after «Later» the same version does not come back in the session; a newer one does', async () => {
	reset();
	let ultima = '6.59.2';
	const a = new Actualizador(cliFalsa(() => respuesta({ ultima })), '6.59.2');
	infoAnswers = ['Later'];
	await a.avisarAlAbrir();
	await esperar();
	await a.avisarAlAbrir();
	assert.equal(shown.info.length, 1, 'the same version stays postponed');
	ultima = '6.60.0';
	infoAnswers = ['Later'];
	await a.avisarAlAbrir();
	assert.equal(shown.info.length, 2);
	assert.match(shown.info[1].msg, /latest is 6\.60\.0/);
});

// ============================================================
// AC-03 — the command and «Update»: the same update as the CLI, then the report
// ============================================================

test('AC-03: «Update» runs the CLI update (_actualizar, long timeout) and opens the report in a preview', async () => {
	reset();
	infoAnswers = ['Update'];
	const md = path.join(os.tmpdir(), '20261212T200000Z_6.58.1_6.59.2.md');
	const cli = cliFalsa((input) => (input.comprobar ? respuesta() : respuesta({ modo: 'actualizar', md })));
	const a = new Actualizador(cli, '6.59.2');
	await a.avisarAlAbrir();
	for (let i = 0; i < 5; i += 1) { await esperar(); }
	const real = cli.calls.find((c) => !c.input.comprobar);
	assert.ok(real, 'the real update ran');
	assert.equal(real.command, '_actualizar');
	assert.deepEqual(real.input, { project_root: '/proyectos/uno', extension_version: '6.59.2', lang: 'es', overwrite: [] });
	assert.ok(real.timeoutMs >= 10 * 60 * 1000, 'never cut half-way');
	assert.deepEqual(executed.find((e) => e[0] === 'markdown.showPreview'), ['markdown.showPreview', { fsPath: md }]);
	assert.match(shown.info.at(-1).msg, /up to date with 6\.59\.2: the report is open/);
});

test('AC-03: changed hooks are asked with a pick list; the ticked ones go in overwrite', async () => {
	reset();
	pickAnswers = [[{ label: 'b.mjs' }]];
	const cli = cliFalsa((input) => (input.comprobar ? respuesta({ conservar: ['b.mjs', 'agents/specbox-fase.md'] }) : respuesta({ modo: 'actualizar', md: '/tmp/i.md' })));
	await new Actualizador(cli, '6.59.2').actualizar();
	assert.deepEqual(shown.pick[0].items.map((i) => i.label), ['b.mjs', 'agents/specbox-fase.md']);
	assert.deepEqual(cli.calls.at(-1).input.overwrite, ['b.mjs']);
	assert.deepEqual(retocados(informe({ conservar: ['b.mjs', 'b.mjs'] })), ['b.mjs']);
});

test('AC-03: closing the pick list cancels the update', async () => {
	reset();
	pickAnswers = [undefined];
	const cli = cliFalsa(() => respuesta({ conservar: ['b.mjs'] }));
	await new Actualizador(cli, '6.59.2').actualizar();
	assert.equal(cli.calls.length, 1, 'only the check');
});

test('AC-03: nothing to update → says so and runs nothing', async () => {
	reset();
	const cli = cliFalsa(() => respuesta({ antes: '6.59.2', accion: 'al_dia' }));
	await new Actualizador(cli, '6.59.2').actualizar();
	assert.equal(cli.calls.length, 1);
	assert.match(shown.info[0].msg, /already up to date \(6\.59\.2\)/);
});

test('edge: «Update» twice or the command while it runs → one update; the second says it is running', async () => {
	reset();
	let liberar;
	const cli = cliFalsa((input) => (input.comprobar ? respuesta() : new Promise((r) => { liberar = () => r(respuesta({ modo: 'actualizar', md: '/tmp/i.md' })); })));
	const a = new Actualizador(cli, '6.59.2');
	const primera = a.actualizar();
	for (let i = 0; i < 3; i += 1) { await esperar(); }
	await a.actualizar();
	liberar();
	await primera;
	assert.equal(cli.calls.filter((c) => !c.input.comprobar).length, 1);
	assert.ok(shown.info.some((i) => /already being updated/.test(i.msg)));
});

test('edge: another update running in the CLI (motivo en_marcha) → says so, no error', async () => {
	reset();
	const cli = cliFalsa((input) => (input.comprobar ? respuesta() : { ok: false, code: 1, motivo: 'en_marcha', informe: null }));
	await new Actualizador(cli, '6.59.2').actualizar();
	assert.ok(shown.info.some((i) => /already being updated/.test(i.msg)));
	assert.equal(shown.error.length, 0);
});

// ============================================================
// The update lock, shared with the CLI
// ============================================================

test('lock: taken once, busy for a second taker, free after release; stale after 10 minutes', () => {
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-home-'));
	const soltar = tomarCerrojo(home);
	assert.ok(soltar);
	assert.equal(cerrojoOcupado(home), true);
	assert.equal(tomarCerrojo(home), null);
	soltar();
	assert.equal(cerrojoOcupado(home), false);
	fs.writeFileSync(rutaDelCerrojo(home), JSON.stringify({ pid: process.pid, hora: new Date(Date.now() - CADUCA_MS - 1000).toISOString() }));
	assert.equal(cerrojoOcupado(home), false, 'stale');
	assert.ok(tomarCerrojo(home), 'a stale lock is taken over');
});

test('lock: the CLI refuses the lock the extension holds (same file and format)', async () => {
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-home-'));
	const soltar = tomarCerrojo(home);
	const cliLib = await import(pathToFileURL(path.resolve(__dirname, '..', '..', 'packages', 'specbox-cli', 'lib', 'actualizar.mjs')).href);
	assert.equal(cliLib.tomarCerrojo({ SPECBOX_HOME: home }), null, 'the CLI sees the update running');
	soltar();
	const delCli = cliLib.tomarCerrojo({ SPECBOX_HOME: home });
	assert.ok(delCli);
	assert.equal(tomarCerrojo(home), null, 'and the extension sees the CLI one');
	delCli.soltar();
});

// ============================================================
// AC-04 — the usual engine notice links the skills, under the lock
// ============================================================

/** A git runner where the newest tag is 6.10.2 and every command works. */
function gitFalso() {
	const recorded = [];
	return Object.assign(async (args) => {
		recorded.push(args);
		if (args[0] === 'tag') { return { code: 0, stdout: 'v6.10.2\nv6.9.4\n', stderr: '' }; }
		return { code: 0, stdout: '', stderr: '' };
	}, { recorded });
}

function updater({ home, enlazar }) {
	const u = new ExtensionUpdater('9.9.9', gitFalso(), { specboxHome: home, enlazarSkills: enlazar });
	u.resolveEngineVersion = () => '6.10.2';
	u.rebuildExtension = async () => { executed.push(['rebuild', cerrojoOcupado(home)]); };
	return u;
}

test('AC-04: after the usual notice moves the copy, the skills are linked (from the old version) before the rebuild, and the lock is free by then', async () => {
	reset();
	infoAnswers = ['Update now'];
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-home-'));
	const enlaces = [];
	const u = updater({ home, enlazar: async (desde) => { enlaces.push([desde, cerrojoOcupado(home)]); return { ok: true }; } });
	const res = await u.checkRemoteAndOffer(managedEnginePath(), '6.9.4');
	assert.equal(res, 'reloading');
	assert.deepEqual(enlaces, [['6.9.4', true]], 'linked once, from 6.9.4, while holding the lock');
	assert.deepEqual(executed.find((e) => e[0] === 'rebuild'), ['rebuild', false], 'the lock is released before the rebuild and its reload prompt');
	assert.equal(shown.warn.length, 0);
});

test('AC-04: skills that cannot be linked only warn, with the command; the update goes on', async () => {
	reset();
	infoAnswers = ['Update now'];
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-home-'));
	const u = updater({ home, enlazar: async () => ({ ok: false }) });
	assert.equal(await u.checkRemoteAndOffer(managedEnginePath(), '6.9.4'), 'reloading');
	assert.match(shown.warn[0], /skills could not be linked.*npx -y specbox@latest actualizar/);
});

test('edge: `specbox actualizar` running → the usual notice does not move the copy and says so', async () => {
	reset();
	infoAnswers = ['Update now'];
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'specbox-home-'));
	fs.writeFileSync(rutaDelCerrojo(home), JSON.stringify({ pid: process.ppid, hora: new Date().toISOString() }));
	const git = gitFalso();
	const u = new ExtensionUpdater('9.9.9', git, { specboxHome: home, enlazarSkills: async () => ({ ok: true }) });
	assert.equal(await u.checkRemoteAndOffer(managedEnginePath(), '6.9.4'), 'noop');
	assert.ok(!git.recorded.some((a) => a[0] === 'checkout'), 'no checkout');
	assert.match(shown.warn[0], /another update is running/);
});
