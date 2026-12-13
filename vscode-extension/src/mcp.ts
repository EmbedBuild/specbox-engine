import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { CLAUDE_DIR, CLAUDE_SETTINGS_LOCAL } from './constants';
import { readJson, writeJson, commandExists } from './util';
import type { ClaudeConfigResult, SpecboxCli } from './specbox-cli';

import { markDone } from './design';
import { mcpDeLaCarpeta } from './health';
// US-VSCODE-ZERO-PY (zero-runtime onboarding): the SpecBox MCP server is consumed
// exclusively through the free hosted endpoint. The legacy local mode was removed
// to keep the client onboarding path free of any extra language runtime.
// UC-5102: the hosted endpoint is mcp.specbox.build; the bundled CLI moves entries
// that still point at an earlier name (and keeps one credential for both).
export const REMOTE_MCP_URL = 'https://mcp.specbox.build/mcp';

/** Earlier names of the same hosted server; it still answers on them (UC-5101). */
export const LEGACY_REMOTE_MCP_URLS = ['https://mcp-specbox-engine.jpsdeveloper.com/mcp'];

/** Does this text (an entry, its args) reference the hosted server under any of its names? */
export function mentionsHostedMcp(text: string): boolean {
	return [REMOTE_MCP_URL, ...LEGACY_REMOTE_MCP_URLS].some((url) => text.includes(url));
}

// ---------------------------------------------------------------------------
// UC-16402 (US-164): the SpecBox MCP of each folder, setting `specbox.mcpUrl`. Production by default; any other value
// must be an address on this computer (the local MCP of `specbox-local up --servicios`), so a repository cannot point
// Claude Code at somebody else's server through its .vscode/settings.json. The bundled CLI writes it
// (`_mcp_proyecto`): the SpecBox-MCP entry with local scope in that project only, never the user one.
// ---------------------------------------------------------------------------

const PRODUCTION_ORIGINS = [REMOTE_MCP_URL, ...LEGACY_REMOTE_MCP_URLS].map((url) => new URL(url).origin);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** The CLI's normalisation (normalizarUrlMcp): http(s) only, localhost → 127.0.0.1, no trailing slash, /mcp by default. */
export function normalizarUrlMcp(valor: unknown): string | null {
	const texto = String(valor ?? '').trim();
	if (!/^https?:\/\//i.test(texto)) { return null; }
	let url: URL;
	try {
		url = new URL(texto);
	} catch {
		return null;
	}
	if (!url.hostname) { return null; }
	if (url.hostname === 'localhost') { url.hostname = '127.0.0.1'; }
	const ruta = url.pathname.replace(/\/+$/, '');
	return `${url.protocol}//${url.host}${ruta || '/mcp'}`;
}

export type McpDeAjuste =
	| { modo: 'produccion' }
	| { modo: 'local'; url: string }
	| { modo: 'invalida'; valor: string };

/** Empty or the production server (under any of its names) is production; an address on this computer, local. */
export function clasificarMcpUrl(valor: unknown): McpDeAjuste {
	const texto = String(valor ?? '').trim();
	if (!texto) { return { modo: 'produccion' }; }
	const url = normalizarUrlMcp(texto);
	if (!url) { return { modo: 'invalida', valor: texto }; }
	const { origin, hostname } = new URL(url);
	if (PRODUCTION_ORIGINS.includes(origin)) { return { modo: 'produccion' }; }
	return LOOPBACK_HOSTS.has(hostname) ? { modo: 'local', url } : { modo: 'invalida', valor: texto };
}

/** What the extension needs of the bundled CLI (SpecboxCli.call). */
export interface McpCliLike {
	call<T>(command: string, input?: unknown, timeoutMs?: number): Promise<T | null>;
}

interface McpProyectoRespuesta {
	ok: boolean;
	modo?: 'local' | 'produccion';
	reason?: string;
	manual?: string;
}

export type ResultadoMcpCarpeta =
	| { accion: 'nada' }
	| { accion: 'invalida'; valor: string }
	| { accion: 'aplicada'; modo: 'local' | 'produccion'; url: string }
	| { accion: 'fallo'; motivo: string; manual?: string };

/**
 * One folder's setting, through the CLI. `alCambiar` false is activation: there production does nothing, so a project
 * pointed at the local MCP with `specbox-local conectar` keeps it (edge case 11). true is the person changing the
 * setting: production takes the local entry away. An empty value is never sent (edge case 13).
 */
export async function aplicarMcpDeCarpeta(
	cli: McpCliLike,
	carpeta: string,
	valor: unknown,
	alCambiar: boolean,
): Promise<ResultadoMcpCarpeta> {
	const ajuste = clasificarMcpUrl(valor);
	if (ajuste.modo === 'invalida') { return { accion: 'invalida', valor: ajuste.valor }; }
	if (ajuste.modo === 'produccion' && !alCambiar) { return { accion: 'nada' }; }
	const url = ajuste.modo === 'local' ? ajuste.url : REMOTE_MCP_URL;
	const r = await cli.call<McpProyectoRespuesta>('_mcp_proyecto', { project_root: carpeta, mcp_url: url });
	if (!r) { return { accion: 'fallo', motivo: 'node_missing' }; }
	if (!r.ok) { return { accion: 'fallo', motivo: r.reason ?? 'error', manual: r.manual }; }
	return { accion: 'aplicada', modo: ajuste.modo, url };
}

/** One queue per folder: changes run in order, so the last value of the setting is the one that stays (edge case 12). */
export class AplicadorMcp {
	private readonly colas = new Map<string, Promise<unknown>>();

	constructor(private readonly cli: McpCliLike) {}

	aplicar(carpeta: string, valor: unknown, alCambiar: boolean): Promise<ResultadoMcpCarpeta> {
		const previa = this.colas.get(carpeta) ?? Promise.resolve();
		const esta = previa.then(() => aplicarMcpDeCarpeta(this.cli, carpeta, valor, alCambiar));
		this.colas.set(carpeta, esta.catch(() => undefined));
		return esta;
	}
}

/** Each folder's setting, applied. It says what it did when the person changed it, and always when it could not. */
export async function aplicarMcpDelProyecto(
	aplicador: AplicadorMcp,
	carpetas: readonly vscode.WorkspaceFolder[],
	alCambiar: boolean,
): Promise<void> {
	for (const carpeta of carpetas) {
		const valor = vscode.workspace.getConfiguration('specbox', carpeta.uri).get<string>('mcpUrl', REMOTE_MCP_URL);
		const r = await aplicador.aplicar(carpeta.uri.fsPath, valor, alCambiar);
		if (r.accion === 'invalida') {
			void vscode.window.showWarningMessage(
				vscode.l10n.t('The MCP URL of {0} is not valid ({1}). Use the production one or an address on this computer, such as http://127.0.0.1:54707/mcp. Nothing was changed.', carpeta.name, r.valor),
			);
		} else if (r.accion === 'fallo') {
			if (r.manual) {
				void showManualClaudeCommand(r.manual);
			} else {
				void vscode.window.showWarningMessage(vscode.l10n.t('The MCP of {0} could not be changed ({1}).', carpeta.name, r.motivo));
			}
		} else if (r.accion === 'aplicada' && alCambiar) {
			void vscode.window.showInformationMessage(markDone(r.modo === 'local'
				? vscode.l10n.t('New Claude Code sessions in {0} use the MCP at {1}.', carpeta.name, r.url)
				: vscode.l10n.t('{0} is back on the MCP in production.', carpeta.name)));
		}
	}
}

/** A folder whose Claude Code uses another MCP than production, and whether there is a credential for it. */
export interface McpLocalCarpeta {
	carpeta: string;
	ruta: string;
	url: string;
	credencial: boolean;
}

/**
 * The folders whose Claude Code uses another MCP than production: the folder's local entry in ~/.claude.json, else
 * the user one (what Claude Code really uses, not the setting). What the status bar shows (AC-02).
 */
export async function mcpLocalDeCarpetas(
	carpetas: readonly Pick<vscode.WorkspaceFolder, 'name' | 'uri'>[],
	claudeJson: unknown,
	credencialPara: (url: string) => Promise<boolean>,
): Promise<McpLocalCarpeta[]> {
	const lista: McpLocalCarpeta[] = [];
	for (const carpeta of carpetas) {
		const configurada = mcpDeLaCarpeta(claudeJson, carpeta.uri.fsPath);
		if (!configurada) { continue; }
		const ajuste = clasificarMcpUrl(configurada);
		if (ajuste.modo === 'produccion') { continue; }
		const url = ajuste.modo === 'local' ? ajuste.url : configurada;
		lista.push({ carpeta: carpeta.name, ruta: carpeta.uri.fsPath, url, credencial: await credencialPara(url) });
	}
	return lista;
}

interface McpServerConfig {
	command: string;
	args?: string[];
	env?: Record<string, string>;
}

// --- Pure, vscode-free helpers (testable with node:test) ---

/**
 * UC-3901 AC-03 — what the old extension wrote for SpecBox-MCP in
 * ~/.claude/settings.local.json and never worked: Claude Code does not read MCP
 * servers from settings files, and the launcher expected a
 * `${secretStorage:…}` value nobody resolves (plus a path inside the installed
 * extension, which changes with every version). Removes only those shapes —
 * the launcher, the `npx mcp-remote <SpecBox URL>` bridge or the placeholder —
 * and leaves any other SpecBox-MCP entry (and every other key) untouched.
 */
export function stripLegacySpecboxEntry(settings: Record<string, unknown>): {
	changed: boolean;
	settings: Record<string, unknown>;
} {
	const servers = (settings?.mcpServers ?? {}) as Record<string, McpServerConfig>;
	const entry = servers['SpecBox-MCP'];
	if (!entry) { return { changed: false, settings }; }
	const args = Array.isArray(entry.args) ? entry.args.map(String) : [];
	const launcher = entry.command === 'node' && args.some((a) => a.endsWith('mcp-launcher.mjs'));
	const bridge = entry.command === 'npx' && args.includes('mcp-remote') && args.some(mentionsHostedMcp);
	const placeholder = JSON.stringify(entry.env ?? {}).includes('${secretStorage:');
	if (!launcher && !bridge && !placeholder) { return { changed: false, settings }; }
	const remaining = { ...servers };
	delete remaining['SpecBox-MCP'];
	const next: Record<string, unknown> = { ...settings };
	if (Object.keys(remaining).length > 0) {
		next.mcpServers = remaining;
	} else {
		delete next.mcpServers;
	}
	return { changed: true, settings: next };
}

/**
 * Remove that dead entry from ~/.claude/settings.local.json, keeping a backup
 * next to it. Called only after Claude Code has the working entry (http +
 * headers helper) in ~/.claude.json.
 */
export function removeLegacyLauncherEntry(settingsPath: string = CLAUDE_SETTINGS_LOCAL, now: Date = new Date()): boolean {
	const settings = readJson<Record<string, unknown>>(settingsPath);
	if (!settings) { return false; }
	const { changed, settings: next } = stripLegacySpecboxEntry(settings);
	if (!changed) { return false; }
	try {
		const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
		fs.copyFileSync(settingsPath, `${settingsPath}.bak-uc3904-${stamp}`);
		writeJson(settingsPath, next);
		return true;
	} catch (err) {
		console.warn('[specbox] could not clean the legacy SpecBox-MCP entry:', err);
		return false;
	}
}

/** Offer the exact command when Claude Code could not be configured automatically. */
export async function showManualClaudeCommand(manual: string | undefined): Promise<void> {
	if (!manual) { return; }
	const copy = vscode.l10n.t('Copy command');
	const choice = await vscode.window.showWarningMessage(
		vscode.l10n.t('Claude Code could not be configured automatically. Run this command in a terminal: {0}', manual),
		copy,
	);
	if (choice === copy) {
		await vscode.env.clipboard.writeText(manual);
	}
}

export interface EngramInstallPlan {
	method: 'brew' | 'manual';
	command: string | null;
	manualUrl: string;
}

// UC-662 — FreeForm first-class onboarding (no Python).
//
// Choosing FreeForm in the onboarding gate must produce a fully operational
// project: tracking lives locally in doc/tracking/, but the MCP server is the
// SAME free hosted endpoint as every other backend (content-passing via the
// bridge, UC-660/661). No local MCP, no Python/uv — that was the v6.7.0 (#82)
// regression this UC reverts.

/** Default relative location of the FreeForm tracking dir, mirrored from the engine. */
export const FREEFORM_ROOT_RELATIVE = 'doc/tracking';

// UC-3801 AC-05: the client-side signal that the MCP server is remote. SpecBox
// hooks (freeform-path-guard) and skills read it to pass the local items.json
// as `items_content` instead of naming a directory the server cannot reach.
export const REMOTE_MCP_URL_ENV = 'SPECBOX_ENGINE_MCP_URL';

export interface FreeformProjectSettings {
	specbox: {
		backend_type: 'freeform';
		freeform_root_absolute: string;
	};
	env: {
		[REMOTE_MCP_URL_ENV]: string;
	};
}

/**
 * Build the project-level settings.local.json fragment that marks a project as
 * FreeForm. `freeform_root_absolute` MUST be absolute (the v5.29 BLOCKER: a
 * relative path would resolve against the remote server CWD). The caller passes
 * the workspace root; we join the canonical doc/tracking under it.
 *
 * The `env` block activates content-passing (UC-3801 AC-05): with the hosted
 * MCP the server never touches a directory, so the tracking file stays on this
 * machine and travels inside each tool call. Claude Code applies `env` from
 * settings.local.json to the session, so hooks and skills see the variable.
 *
 * Deliberately contains NO python/uv/local-mode keys — AC-06 asserts the output
 * is clean of any runtime reference.
 */
export function buildFreeformProjectSettings(workspaceRootAbsolute: string): FreeformProjectSettings {
	if (!path.isAbsolute(workspaceRootAbsolute)) {
		throw new Error(
			`buildFreeformProjectSettings: workspace root must be absolute, got ${workspaceRootAbsolute}`,
		);
	}
	return {
		specbox: {
			backend_type: 'freeform',
			freeform_root_absolute: path.join(workspaceRootAbsolute, FREEFORM_ROOT_RELATIVE),
		},
		env: {
			[REMOTE_MCP_URL_ENV]: REMOTE_MCP_URL,
		},
	};
}

/** UC-12207: discovery gate a new project starts with (discovery/SKILL.md promises «warn»). */
export const NEW_PROJECT_DISCOVERY_GATE_MODE = 'warn';

/**
 * Merge the FreeForm fragment into the project's settings.local.json content.
 *
 * `existing` is null when the file did not exist: only then the project counts as new and gets
 * `specbox.discovery.gate_mode = "warn"` (UC-12207). A file that already existed keeps whatever
 * discovery mode it had — none means «off», as for any project that predates this setting. Other
 * keys and env vars the user keeps survive.
 */
export function mergeFreeformProjectSettings(
	existing: Record<string, unknown> | null,
	workspaceRootAbsolute: string,
): Record<string, unknown> {
	const fragment = buildFreeformProjectSettings(workspaceRootAbsolute);
	const settings: Record<string, unknown> = { ...(existing ?? {}) };
	const specbox: Record<string, unknown> = {
		...((settings.specbox as Record<string, unknown>) ?? {}),
		...fragment.specbox,
	};
	if (existing === null) {
		const discovery = (specbox.discovery as Record<string, unknown>) ?? {};
		specbox.discovery = { gate_mode: NEW_PROJECT_DISCOVERY_GATE_MODE, ...discovery };
	}
	settings.specbox = specbox;
	settings.env = { ...((settings.env as Record<string, unknown>) ?? {}), ...fragment.env };
	return settings;
}

/**
 * How to install Engram. Engram is a native single-file binary with zero
 * dependencies — no extra language runtime needed. Preferred install is
 * Homebrew; when brew is absent we point the user at the manual binary install.
 */
export function buildEngramInstallPlan(hasBrew: boolean): EngramInstallPlan {
	const manualUrl = 'https://github.com/Gentleman-Programming/engram';
	if (hasBrew) {
		return { method: 'brew', command: 'brew install gentleman-programming/tap/engram', manualUrl };
	}
	return { method: 'manual', command: null, manualUrl };
}

interface ClaudeSettings {
	mcpServers?: Record<string, McpServerConfig>;
	[key: string]: unknown;
}

export class McpConfigurator {

	/** The bundled `specbox` CLI (UC-3904); without it SpecBox-MCP cannot be configured. */
	constructor(private readonly cli?: SpecboxCli) {}

	async configureAll(): Promise<void> {
		const actions: string[] = [];

		// 1. Engram
		const engramOk = await this.configureEngram();
		if (engramOk) { actions.push('Engram MCP'); }

		// 2. SpecBox MCP server
		const specboxOk = await this.configureSpecbox();
		if (specboxOk) { actions.push('SpecBox MCP'); }

		if (actions.length > 0) {
			vscode.window.showInformationMessage(markDone(vscode.l10n.t('MCP configured: {0}', actions.join(', '))));
		} else {
			vscode.window.showWarningMessage(vscode.l10n.t('No MCP servers were configured. Check prerequisites.'));
		}
	}

	async configureEngram(): Promise<boolean> {
		const hasEngram = await commandExists('engram');
		if (!hasEngram) {
			const hasBrew = await commandExists('brew');
			const plan = buildEngramInstallPlan(hasBrew);

			if (plan.method === 'brew' && plan.command) {
				const installWithBrew = vscode.l10n.t('Install with Homebrew');
				const action = await vscode.window.showWarningMessage(
					vscode.l10n.t('Engram is not installed. It provides persistent memory for Claude Code (mandatory for token efficiency). Install it now?'),
					installWithBrew, vscode.l10n.t('Skip')
				);
				if (action === installWithBrew) {
					const result = await this.runInstallCommand(plan.command);
					if (!result) { return false; }
				} else {
					return false;
				}
			} else {
				// No Homebrew available — point the user at the native binary install.
				// Engram ships as a single self-contained binary with zero deps.
				const openGuide = vscode.l10n.t('Open install guide');
				await vscode.window.showWarningMessage(
					vscode.l10n.t('Engram is not installed and Homebrew was not found. Install the Engram binary manually from {0} (single binary, no extra runtime needed), then re-run "Configure MCP Servers".', plan.manualUrl),
					openGuide
				).then((choice) => {
					if (choice === openGuide) {
						vscode.env.openExternal(vscode.Uri.parse(plan.manualUrl));
					}
				});
				return false;
			}
		}

		// Add to Claude settings
		this.addMcpServer('engram', {
			command: 'engram',
			args: ['mcp', '--tools=agent'],
		});

		// Also add to workspace .vscode/mcp.json if workspace is open
		this.addWorkspaceMcp('engram', {
			command: 'engram',
			args: ['mcp', '--tools=agent'],
		});

		return true;
	}

	/**
	 * UC-3901 AC-03 — SpecBox-MCP in Claude Code (~/.claude.json, user scope) as
	 * `{type: "http", url, headersHelper}`: the helper sends the token of this
	 * device on every connection (or nothing, before signing in). Written by the
	 * bundled CLI through `claude mcp add-json`, the same way `specbox login` does.
	 */
	async configureSpecbox(): Promise<boolean> {
		if (!this.cli) { return false; }
		const res = await this.cli.call<{ ok: boolean; claude?: ClaudeConfigResult }>('_configure');
		if (!res) {
			vscode.window.showWarningMessage(
				vscode.l10n.t('Node.js is needed to configure the SpecBox MCP server in Claude Code. Install Node.js 18 or newer and try again.')
			);
			return false;
		}
		if (!res.claude?.ok) {
			await showManualClaudeCommand(res.claude?.manual);
			return false;
		}
		removeLegacyLauncherEntry();
		return true;
	}

	// --- Private ---

	private addMcpServer(name: string, config: McpServerConfig): void {
		try {
			const settingsPath = path.join(CLAUDE_DIR, 'settings.local.json');
			const settings: ClaudeSettings = readJson<ClaudeSettings>(settingsPath) ?? {};

			if (!settings.mcpServers) { settings.mcpServers = {}; }
			settings.mcpServers[name] = config;

			writeJson(settingsPath, settings);
		} catch (err) {
			vscode.window.showErrorMessage(
				vscode.l10n.t('Failed to write MCP config for {0}: {1}', name, err instanceof Error ? err.message : String(err)),
			);
		}
	}

	private addWorkspaceMcp(name: string, config: McpServerConfig): void {
		const folders = vscode.workspace.workspaceFolders;
		if (!folders?.[0]) { return; }

		try {
			const mcpPath = path.join(folders[0].uri.fsPath, '.vscode', 'mcp.json');
			const data = readJson<{ servers?: Record<string, McpServerConfig> }>(mcpPath) ?? {};

			if (!data.servers) { data.servers = {}; }
			data.servers[name] = { ...config };

			writeJson(mcpPath, data);
		} catch (err) {
			vscode.window.showWarningMessage(
				vscode.l10n.t('Failed to write workspace MCP config: {0}', err instanceof Error ? err.message : String(err)),
			);
		}
	}

	private async runInstallCommand(cmd: string): Promise<boolean> {
		const terminal = vscode.window.createTerminal(vscode.l10n.t('SpecBox Setup'));
		terminal.sendText(cmd);
		terminal.show();

		const done = vscode.l10n.t('OK');
		const ok = await vscode.window.showInformationMessage(
			vscode.l10n.t('Running: {0}. Click OK when the installation finishes.', cmd),
			done, vscode.l10n.t('Failed')
		);
		return ok === done;
	}
}

// ---------------------------------------------------------------------------
// UC-646 → UC-3904: the SecretStorage launcher (bin/mcp-launcher.mjs) is gone.
// Claude Code gets the token from the headers helper the bundled `specbox` CLI
// installs; see configureSpecbox() and stripLegacySpecboxEntry().
// ---------------------------------------------------------------------------

/**
 * Restart the MCP server so the new handshake takes effect. The Claude Code
 * extension exposes a restart command; we try it and fall back to a notification
 * asking the user to reload the window if the command is unavailable.
 */
export async function respawnMcpServer(): Promise<void> {
	try {
		await vscode.commands.executeCommand('claude.mcpRestart', 'SpecBox-MCP');
	} catch {
		const reload = vscode.l10n.t('Reload Window');
		const action = await vscode.window.showInformationMessage(
			vscode.l10n.t('MCP server config updated. Reload the window to apply.'),
			reload
		);
		if (action === reload) {
			await vscode.commands.executeCommand('workbench.action.reloadWindow');
		}
	}
}
