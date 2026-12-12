/**
 * UC-16007 (US-160) — VSCode tells when a project is behind the latest SpecBox and updates it.
 *
 * - On startup (and when a folder becomes trusted), one notice per trusted folder whose project
 *   has something to update: «This project has SpecBox X and the latest is Y» with «Update» and
 *   «Later». «Later» (or closing it) postpones that version for the session.
 * - «SpecBox: Update to the Latest Version» and the «Update» button run the same update as
 *   `specbox actualizar` (the bundled CLI's `_actualizar`) and open its report.
 *
 * The CLI does the work and writes the report; the extension only asks and shows.
 */
import * as vscode from 'vscode';
import type { CliLike } from './device-connection';
import { avisoDelProyecto, retocados, type RespuestaActualizar } from './actualizar';

const t = vscode.l10n.t;

/** The check reads npm and the tags: a couple of minutes at most. */
export const TIEMPO_COMPROBAR_MS = 2 * 60 * 1000;
/** The real update can move the engine copy and install the CLI: long, so it is never cut half-way. */
export const TIEMPO_ACTUALIZAR_MS = 15 * 60 * 1000;

export class Actualizador {
	/** One update at a time from this window (the CLI lock covers the rest). */
	private enMarcha = false;
	/** `<folder>@<version>` already shown in this session: «Later» or closed. */
	private readonly vistos = new Set<string>();

	constructor(private readonly cli: CliLike, private readonly extensionVersion: string) {}

	private entrada(raiz: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
		return { project_root: raiz, extension_version: this.extensionVersion, lang: vscode.env.language, ...extra };
	}

	/**
	 * The startup notice. Nothing in Restricted Mode, nothing without network (the check fails and
	 * says nothing), and one folder after another: the check may fetch tags into the engine copy.
	 */
	async avisarAlAbrir(): Promise<void> {
		if (!vscode.workspace.isTrusted) { return; }
		const carpetas = vscode.workspace.workspaceFolders ?? [];
		for (const carpeta of carpetas) {
			if (this.enMarcha) { return; }
			const raiz = carpeta.uri.fsPath;
			const respuesta = await this.cli.call<RespuestaActualizar>('_actualizar', this.entrada(raiz, { comprobar: true }), TIEMPO_COMPROBAR_MS);
			const aviso = avisoDelProyecto(respuesta, { raiz, nombre: carpeta.name }, this.vistos, carpetas.length > 1);
			if (!aviso) { continue; }
			this.vistos.add(aviso.clave);
			const actualizar = t('Update');
			const luego = t('Later');
			void vscode.window.showInformationMessage(aviso.texto, actualizar, luego).then((eleccion) => {
				if (eleccion === actualizar) { void this.actualizar(carpeta); }
			});
		}
	}

	/** The command and the notice's «Update»: the same update as the CLI, then its report. */
	async actualizar(carpeta?: vscode.WorkspaceFolder): Promise<void> {
		if (!vscode.workspace.isTrusted) {
			void vscode.window.showWarningMessage(t('SpecBox: trust this folder to update SpecBox in it.'));
			return;
		}
		if (this.enMarcha) {
			void vscode.window.showInformationMessage(t('SpecBox is already being updated: wait until it finishes.'));
			return;
		}
		this.enMarcha = true;
		try {
			const elegida = carpeta ?? (await this.elegirCarpeta());
			if (!elegida) { return; }
			const raiz = elegida.uri.fsPath;

			const plan = await this.cli.call<RespuestaActualizar>('_actualizar', this.entrada(raiz, { comprobar: true }), TIEMPO_COMPROBAR_MS);
			if (!plan?.ok || !plan.informe) {
				this.fallo(plan);
				return;
			}
			if (!plan.informe.hay_cambios) {
				void vscode.window.showInformationMessage(t('SpecBox is already up to date ({0}).', plan.informe.ultima.version));
				return;
			}

			let overwrite: string[] = [];
			const suyos = retocados(plan.informe);
			if (suyos.length) {
				const marcados = await vscode.window.showQuickPick(
					suyos.map((label) => ({ label, picked: false })),
					{
						canPickMany: true,
						title: t('You changed these hooks: tick the ones to replace with the new version'),
						placeHolder: t('The others stay as they are; their new version is saved next to them as .new'),
					},
				);
				if (marcados === undefined) { return; }
				overwrite = marcados.map((m) => m.label);
			}

			const respuesta = await vscode.window.withProgress(
				{ location: vscode.ProgressLocation.Notification, title: t('SpecBox: updating to {0}…', plan.informe.ultima.version), cancellable: false },
				() => this.cli.call<RespuestaActualizar>('_actualizar', this.entrada(raiz, { overwrite }), TIEMPO_ACTUALIZAR_MS),
			);
			if (!respuesta?.informe) {
				this.fallo(respuesta);
				return;
			}
			const md = respuesta.informe.fichero?.md;
			if (md) { await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(md)); }
			if (respuesta.ok) {
				void vscode.window.showInformationMessage(t('SpecBox is up to date with {0}: the report is open.', respuesta.informe.a));
			} else {
				void vscode.window.showWarningMessage(t('SpecBox was updated with problems: the report says what failed and what to do.'));
			}
		} finally {
			this.enMarcha = false;
		}
	}

	private async elegirCarpeta(): Promise<vscode.WorkspaceFolder | undefined> {
		const carpetas = vscode.workspace.workspaceFolders ?? [];
		if (carpetas.length === 0) {
			void vscode.window.showWarningMessage(t('Open the project folder first.'));
			return undefined;
		}
		if (carpetas.length === 1) { return carpetas[0]; }
		return vscode.window.showWorkspaceFolderPick({ placeHolder: t('Which project do you want to update?') });
	}

	private fallo(respuesta: RespuestaActualizar | null): void {
		if (!respuesta) {
			void vscode.window.showErrorMessage(t('SpecBox could not be updated: Node.js was not found or the update did not answer.'));
		} else if (respuesta.motivo === 'en_marcha') {
			void vscode.window.showInformationMessage(t('SpecBox is already being updated: wait until it finishes.'));
		} else if (respuesta.motivo === 'sin_ultima') {
			void vscode.window.showWarningMessage(t('SpecBox could not find out the latest version (no connection?). Try again later.'));
		} else {
			void vscode.window.showErrorMessage(t('SpecBox could not be updated ({0}).', respuesta.mensaje ?? respuesta.motivo ?? 'error'));
		}
	}
}
