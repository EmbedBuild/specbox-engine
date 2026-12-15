#!/usr/bin/env node
// Proyectos Canvas de Stitch con la herramienta oficial de Google (US-168).
//
// Uso:
//   node stitch.mjs comprobar
//   node stitch.mjs proyecto --design-md <ruta> --title <título> [--settings .claude/settings.local.json]
//
// `comprobar` dice si la herramienta está instalada (0.14.1 o posterior) y con sesión: {ok, motivo, orden,
// version}. `orden` es lo que la persona tiene que lanzar.
//
// `proyecto` (UC-16801) deja el proyecto de Stitch del repositorio en un proyecto Canvas cuyo DESIGN.md es
// idéntico al de --design-md, y lo apunta en la configuración (`stitch.projectId` y `stitch.projectType`):
//   - sin proyecto configurado, lo crea;
//   - con uno Canvas, lo reutiliza: nunca crea otro;
//   - con uno antiguo, crea el nuevo y guarda el antiguo en `stitch.legacyProjectId`. El antiguo no se
//     toca: Google lo actualiza desde su web. Si ya lo actualizaron, lo adopta.
//
// No usa clave de API ni lee credenciales: la sesión de Google la lleva la herramienta.
//
// Salida: 0 hecho · 2 falta la herramienta o la sesión (imprime `motivo` y `orden`; no se ha creado nada ni
// ha cambiado la configuración) · 1 error.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { ORDENES, comprobar, llamar, sha256 } from './lib/stitch-cli.mjs';

export const SETTINGS = '.claude/settings.local.json';
const TIPO_CANVAS = 'DESIGN_V2';
const NO_EXISTE = new Set(['RESOURCE_NOT_FOUND', 'NOT_FOUND', 'PROJECT_NOT_FOUND']);
const SIN_SESION = new Set(['AUTH_FAILED', 'AUTH_REQUIRED', 'MISSING_CANVAS_CREDENTIALS', 'CANVAS_AUTH_REJECTED']);

function fail(message, code, extra = {}) {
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
const esId = (v) => typeof v === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(v);

// Lo que deja la plantilla de settings sin rellenar (`TBD`, `{STITCH_PROJECT_ID}`) no es un proyecto.
const sinRellenar = (v) => v == null || (typeof v === 'string' && /^\s*(TBD|\{.*\})?\s*$/.test(v));

export const urlProyecto = (id) => `https://stitch.google.com/projects/${id}`;

const esCanvas = (p) => p?.projectType === TIPO_CANVAS;

// El proyecto, o null si no existe.
export function leerProyecto(id) {
  try {
    return llamar(['get', 'project', id]);
  } catch (e) {
    if (NO_EXISTE.has(e.code)) return null;
    throw fail(`No se puede leer el proyecto ${id} de Stitch: ${e.message}`, e.code, { remediation: e.remediation });
  }
}

function crearCanvas(title, settings) {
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

// ── proyecto ─────────────────────────────────────────────────────────────

const falta = (comprobacion) => fail(comprobacion.motivo, 'FALTA', { comprobacion });

export function proyecto({ designMd, title, settings = SETTINGS }) {
  if (!designMd || !title?.trim()) throw fail('Faltan --design-md o --title', 'USO');
  if (!existsSync(designMd) || !readFileSync(designMd, 'utf8').trim()) throw fail(`${designMd} no existe o está vacío: genera antes el DESIGN.md.`, 'DESIGN_MD');
  const herramienta = comprobar();
  if (!herramienta.ok) throw falta(herramienta);

  const { projectId, projectType, legacyProjectId } = leerConfiguracion(settings).stitch ?? {};
  const previo = sinRellenar(projectId) ? null : projectId;
  if (previo !== null && !esId(previo)) throw fail(`stitch.projectId de ${settings} no es un id de proyecto de Stitch.`, 'CONFIGURACION');

  let id = previo;
  let datos = null;
  let creado = false;
  let antiguoBorrado = false;
  try {
    if (previo) datos = leerProyecto(previo);
    if (!esCanvas(datos)) {
      if (previo && projectType === 'canvas') {
        throw fail(`El proyecto Canvas de la configuración (${previo}) ${datos ? 'no es de tipo Canvas' : 'no existe o no es de esta cuenta'}. No se ha creado otro: corrige stitch.projectId en ${settings}, o quítalo para crear uno nuevo.`, 'CANVAS_NO_VALE');
      }
      antiguoBorrado = previo !== null && datos === null;
      ({ id, datos } = crearCanvas(title, settings));
      creado = true;
    }
  } catch (e) {
    // `status` no verifica la sesión: una caducada se descubre aquí, aún sin nada creado.
    if (SIN_SESION.has(e.code)) throw falta({ ok: false, motivo: 'Stitch ha rechazado la sesión de Google: ha caducado o ya no vale.', orden: ORDENES.entrar, version: herramienta.version });
    throw e;
  }

  const avisos = [];
  const cambios = {};
  if (creado) cambios.projectId = id;
  if (projectType !== 'canvas') cambios.projectType = 'canvas';
  let antiguo = esId(legacyProjectId) && !sinRellenar(legacyProjectId) ? legacyProjectId : null;
  if (creado && previo) {
    antiguo = previo;
    if (sinRellenar(legacyProjectId)) cambios.legacyProjectId = previo;
    else if (legacyProjectId !== previo) avisos.push(`stitch.legacyProjectId ya guardaba otro proyecto (${legacyProjectId}) y se conserva. El que se acaba de sustituir es ${previo}: apúntalo si lo necesitas.`);
    if (antiguoBorrado) avisos.push(`El proyecto antiguo ${previo} ya no existe en Stitch o no es de esta cuenta.`);
  }
  // Antes que el DESIGN.md: si algo se corta después, el reintento reutiliza este proyecto.
  if (Object.keys(cambios).length) {
    try {
      escribirConfiguracion(settings, cambios);
    } catch (e) {
      throw fail(`El proyecto es ${urlProyecto(id)}, pero no se ha podido apuntar en ${settings} (${e.code}). Pon «${id}» en stitch.projectId y repite.`, 'CONFIGURACION');
    }
  }

  const { huella, guardado } = guardarFichero({ id, ruta: 'DESIGN.md', local: designMd });
  return {
    proyecto: { id, titulo: datos.title ?? title, tipo: 'canvas', url: llamar(['url', 'project', id]).url },
    creado,
    design_md: { ruta: designMd, huella, guardado, identico: true },
    configuracion: { fichero: settings, cambios },
    antiguo: antiguo ? { id: antiguo, url: urlProyecto(antiguo) } : null,
    avisos,
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────

const USO = `Uso: node stitch.mjs comprobar
     node stitch.mjs proyecto --design-md <ruta> --title <título> [--settings ${SETTINGS}]`;

const imprimir = (objeto) => console.log(JSON.stringify(objeto, null, 2));

const SUBCOMANDOS = {
  comprobar: {
    options: {},
    hacer: () => {
      const r = comprobar();
      imprimir(r);
      return r.ok ? 0 : 2;
    },
  },
  proyecto: {
    options: { 'design-md': { type: 'string' }, title: { type: 'string' }, settings: { type: 'string' } },
    hacer: (v) => {
      imprimir(proyecto({ designMd: v['design-md'], title: v.title, settings: v.settings }));
      return 0;
    },
  },
};

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const sub = Object.hasOwn(SUBCOMANDOS, cmd ?? '') ? SUBCOMANDOS[cmd] : null;
  if (!sub) {
    console.error(USO);
    return 1;
  }
  try {
    return sub.hacer(parseArgs({ args, options: sub.options }).values);
  } catch (e) {
    if (e.comprobacion) {
      imprimir(e.comprobacion);
      return 2;
    }
    console.error(`${cmd}: ${e.message}`);
    if (e.remediation) console.error(`Qué hacer, según la herramienta: ${e.remediation}`);
    if (e.code === 'USO' || e.code?.startsWith?.('ERR_PARSE_ARGS')) console.error(USO);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main();
