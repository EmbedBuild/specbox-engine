/**
 * UC-16007 (US-160) — what the extension decides around `specbox actualizar`, kept free of VSCode
 * calls beyond `l10n.t` so the tests can run it: the notice when a project is behind the latest
 * published version, the hooks the person changed, and the update lock the CLI also uses
 * (`~/.specbox/actualizar.lock`, the same format as `tomarCerrojo` in the CLI).
 */
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { compareSemver } from './install';

/** The part of the CLI report (`lib/actualizar-informe.schema.json`) the extension reads. */
export interface InformeActualizar {
	modo: 'comprobar' | 'actualizar';
	a: string;
	ultima: { version: string };
	piezas: {
		proyecto: { antes: string | null; despues: string | null; accion: string; estado?: string };
		extension: { antes: string | null; accion: string; estado?: string };
	};
	operaciones: Array<{ pieza: string; tipo: string; nombre?: string; proyecto?: string }>;
	hay_cambios: boolean;
	pendientes: Array<{ tipo: string }>;
	fichero: { json: string; md: string } | null;
}

/** The answer of the CLI's internal `_actualizar` command. */
export interface RespuestaActualizar {
	ok: boolean;
	code?: number;
	motivo?: 'sin_ultima' | 'en_marcha' | 'error' | null;
	mensaje?: string | null;
	informe: InformeActualizar | null;
}

export interface Aviso {
	/** `<folder>@<latest version>`: «Later» postpones exactly this pair for the session. */
	clave: string;
	texto: string;
}

/**
 * The notice for a project, or null. Only when the project itself has something to update
 * (`piezas.proyecto.accion === 'actualizar'`) and its hooks are of an earlier version (or of none):
 * not for the machine (the engine copy has its own notice, US-14), not for a project whose files
 * already match the latest, not for one already on the latest with a hook removed by hand (the
 * command still updates it), and not for a version the person postponed in this session. With
 * several folders open, the folder name goes first.
 */
export function avisoDelProyecto(
	respuesta: RespuestaActualizar | null,
	carpeta: { raiz: string; nombre: string },
	pospuestos: ReadonlySet<string>,
	variasCarpetas: boolean,
): Aviso | null {
	const informe = respuesta?.ok ? respuesta.informe : null;
	if (!informe || informe.piezas.proyecto.accion !== 'actualizar') { return null; }
	const ultima = informe.ultima.version;
	const antes = informe.piezas.proyecto.antes;
	if (antes && compareSemver(antes, ultima) >= 0) { return null; }
	const clave = `${carpeta.raiz}@${ultima}`;
	if (pospuestos.has(clave)) { return null; }
	const texto = antes
		? vscode.l10n.t('This project has SpecBox {0} and the latest is {1}.', antes, ultima)
		: vscode.l10n.t('The SpecBox hooks of this project are not up to date with the latest version, {0}.', ultima);
	return { clave, texto: variasCarpetas ? `${carpeta.nombre}: ${texto}` : texto };
}

/** The hooks, agents and sensors the person changed: the update keeps them unless they are ticked. */
export function retocados(informe: InformeActualizar | null): string[] {
	const nombres = (informe?.operaciones ?? [])
		.filter((o) => o.tipo === 'conservar' && o.nombre)
		.map((o) => o.nombre as string);
	return [...new Set(nombres)];
}

// --- The update lock, shared with the CLI ---

/** A lock older than this is abandoned (the same 10 minutes as the CLI). */
export const CADUCA_MS = 10 * 60 * 1000;

export const rutaDelCerrojo = (specboxHome: string): string => path.join(specboxHome, 'actualizar.lock');

function vivo(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (err) {
		return (err as NodeJS.ErrnoException)?.code === 'EPERM';
	}
}

/** Is another update running (the CLI or another window)? Reads the lock without touching it. */
export function cerrojoOcupado(specboxHome: string, ahora = Date.now()): boolean {
	const ruta = rutaDelCerrojo(specboxHome);
	let otro: { pid?: unknown; hora?: unknown } | null = null;
	let hora = Number.NaN;
	try {
		otro = JSON.parse(fs.readFileSync(ruta, 'utf8'));
		hora = Date.parse(String(otro?.hora ?? ''));
	} catch (err) {
		if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') { return false; }
	}
	if (Number.isNaN(hora)) {
		try {
			hora = fs.statSync(ruta).mtimeMs;
		} catch {
			return false;
		}
	}
	return ahora - hora < CADUCA_MS && (typeof otro?.pid !== 'number' || vivo(otro.pid));
}

/**
 * Takes the lock for this process (the extension host), or returns null when another update holds
 * it. The returned function releases it, only if it is still ours.
 */
export function tomarCerrojo(specboxHome: string, ahora = Date.now()): (() => void) | null {
	const ruta = rutaDelCerrojo(specboxHome);
	fs.mkdirSync(specboxHome, { recursive: true });
	for (let intento = 0; intento < 2; intento += 1) {
		try {
			fs.writeFileSync(ruta, JSON.stringify({ pid: process.pid, hora: new Date(ahora).toISOString() }), { flag: 'wx' });
			return () => {
				try {
					if (JSON.parse(fs.readFileSync(ruta, 'utf8')).pid === process.pid) { fs.unlinkSync(ruta); }
				} catch {
					// already gone
				}
			};
		} catch (err) {
			if ((err as NodeJS.ErrnoException)?.code !== 'EEXIST') { return null; }
		}
		if (cerrojoOcupado(specboxHome, ahora)) { return null; }
		try {
			fs.unlinkSync(ruta);
		} catch {
			// someone else removed it at the same time
		}
	}
	return null;
}
