// La configuración de Stitch, sus proyectos y sus ficheros (US-168): lo que comparten las órdenes de
// `stitch.mjs`, el encargo de las pantallas y la elección de proveedor.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { ORDENES, llamar, sha256 } from './stitch-cli.mjs';

export const SETTINGS = '.claude/settings.local.json';
const TIPO_CANVAS = 'DESIGN_V2';
export const NO_EXISTE = new Set(['RESOURCE_NOT_FOUND', 'NOT_FOUND', 'PROJECT_NOT_FOUND']);
export const SIN_SESION = new Set(['AUTH_FAILED', 'AUTH_REQUIRED', 'MISSING_CANVAS_CREDENTIALS', 'CANVAS_AUTH_REJECTED']);

export function fail(message, code, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}

// ── Configuración ────────────────────────────────────────────────────────

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// El JSON entero de la configuración; {} si el fichero no existe.
export function leerConfiguracion(fichero) {
  if (!existsSync(fichero)) return {};
  let json;
  try {
    json = JSON.parse(readFileSync(fichero, 'utf8'));
  } catch {
    // Sin el mensaje de JSON.parse: cita un trozo del fichero, y ahí puede haber claves.
    throw fail(`${fichero} no es un JSON válido. Arréglalo y repite: no se ha tocado.`, 'CONFIGURACION');
  }
  if (!esObjeto(json) || !esObjeto(json.stitch ?? {})) throw fail(`${fichero} no tiene la forma esperada: el fichero y su bloque «stitch» son objetos.`, 'CONFIGURACION');
  return json;
}

// Mezcla `cambios` en el bloque `stitch`. Lee otra vez el fichero: puede haber cambiado mientras tanto.
export function escribirConfiguracion(fichero, cambios) {
  const json = leerConfiguracion(fichero);
  json.stitch = { ...json.stitch, ...cambios };
  mkdirSync(dirname(resolve(fichero)), { recursive: true });
  writeFileSync(fichero, `${JSON.stringify(json, null, 2)}\n`);
}

// ── Proyectos ────────────────────────────────────────────────────────────

// Sin guion inicial: la herramienta lo tomaría por una opción.
export const esId = (v) => typeof v === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(v);

// Lo que deja la plantilla de settings sin rellenar (`TBD`, `{STITCH_PROJECT_ID}`) no es un proyecto.
export const sinRellenar = (v) => v == null || (typeof v === 'string' && /^\s*(TBD|\{.*\})?\s*$/.test(v));

export const urlProyecto = (id) => `https://stitch.google.com/projects/${id}`;

export const esCanvas = (p) => p?.projectType === TIPO_CANVAS;

// El proyecto, o null si no existe.
export function leerProyecto(id) {
  try {
    return llamar(['get', 'project', id]);
  } catch (e) {
    if (NO_EXISTE.has(e.code)) return null;
    throw fail(`No se puede leer el proyecto ${id} de Stitch: ${e.message}`, e.code, { remediation: e.remediation });
  }
}

export function crearCanvas(title, settings) {
  let nuevo;
  try {
    nuevo = llamar(['create', 'project', '--title', title]);
  } catch (e) {
    if (e.code !== 'TIMEOUT' && e.code !== 'NETWORK_ERROR') throw e;
    throw fail(`${e.message} El proyecto puede haberse creado: míralo en https://stitch.google.com antes de repetir.`, e.code);
  }
  const id = /^projects\/(.+)$/.exec(nuevo?.name ?? '')?.[1];
  if (!esId(id)) throw fail('Stitch no ha devuelto el id del proyecto que ha creado: míralo en https://stitch.google.com antes de repetir.', 'SIN_ID');
  let datos;
  try {
    datos = leerProyecto(id);
  } catch (e) {
    throw fail(`Se ha creado ${urlProyecto(id)}, pero no se ha podido comprobar (${e.message}). Para seguir con él, pon «${id}» en stitch.projectId de ${settings} y repite.`, 'SIN_COMPROBAR');
  }
  if (!esCanvas(datos)) throw fail(`Stitch ha creado un proyecto que no es de tipo Canvas: ${urlProyecto(id)}. La configuración no se ha tocado.`, 'NO_ES_CANVAS');
  return { id, datos };
}

// ── Ficheros del proyecto ────────────────────────────────────────────────

// Los bytes de un fichero del proyecto, su huella y su etag; null si no existe.
export function leerFichero(id, ruta) {
  const carpeta = mkdtempSync(join(tmpdir(), 'specbox-stitch-'));
  try {
    const local = join(carpeta, 'fichero');
    const { etag } = llamar(['get', 'file', ruta, '--out', local, '--project', id]);
    const bytes = readFileSync(local);
    return { bytes, huella: sha256(bytes), etag };
  } catch (e) {
    if (NO_EXISTE.has(e.code)) return null;
    throw e;
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
}

// Deja en el proyecto un fichero idéntico al local y lo comprueba leyéndolo de vuelta. Si ya lo era, no
// lo guarda. Si otro lo cambia entre la lectura y el guardado, repite una vez con el etag nuevo.
export function guardarFichero({ id, ruta, local }) {
  const huella = sha256(readFileSync(local));
  const guardar = () => {
    const actual = leerFichero(id, ruta);
    if (actual?.huella === huella) return false;
    llamar(['save', 'file', ruta, '--file', resolve(local), ...(actual?.etag ? ['--etag', actual.etag] : []), '--project', id]);
    return true;
  };
  let guardado;
  try {
    guardado = guardar();
  } catch (e) {
    if (e.code !== 'ETAG_CONFLICT') throw e;
    guardado = guardar();
  }
  if (guardado && leerFichero(id, ruta)?.huella !== huella) throw fail(`El ${ruta} que devuelve Stitch no es idéntico al que se ha guardado.`, 'HUELLA');
  return { huella, guardado };
}

// ── Sesión ───────────────────────────────────────────────────────────────

export const falta = (comprobacion) => fail(comprobacion.motivo, 'FALTA', { comprobacion });

// `status` no verifica la sesión: una caducada se descubre en la primera llamada de verdad.
export function comoFalta(e, version) {
  if (!SIN_SESION.has(e.code)) return e;
  return falta({ ok: false, motivo: 'Stitch ha rechazado la sesión de Google: ha caducado o ya no vale.', orden: ORDENES.entrar, version });
}
