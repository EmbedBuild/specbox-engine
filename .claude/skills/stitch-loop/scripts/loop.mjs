#!/usr/bin/env node
// Conecta el repo del proyecto a Loop, de Stitch, con la herramienta oficial de Google (US-169 · UC-16901).
//
// Uso:
//   node loop.mjs conectar [--settings .claude/settings.local.json]
//   node loop.mjs plantillas [--settings S]
//   node loop.mjs crear --plantilla <id> [--settings S]
//
// `conectar` deja el repo del remoto `origin` en un espacio de trabajo de Stitch y apunta su id en la
// configuración, en `stitch.loop.workspaces["dueño/repo"]`. Una mejora de Loop no dice de qué repo es, así
// que cada repo tiene su espacio: vale el apuntado, o uno de la persona que tenga solo ese repo; si no, lo
// crea. Imprime {repo, espacio, creado, configuracion, avisos}.
//
// `plantillas` da los objetivos que ofrece Stitch: {repo, espacio, plantillas: [{id, titulo, objetivo}]}.
//
// `crear` crea el loop de una plantilla, siempre solo para proponer: nunca abre ramas ni PR, pida lo que
// pida la plantilla. Si ya hay uno con ese objetivo, no crea otro. Imprime {repo, espacio, loop, creado, avisos}.
//
// Las formas de Loop salen del paquete 0.14.1: nadie las ha visto aún con datos reales.
//
// Salida: 0 hecho · 1 error · 2 falta la herramienta o la sesión (imprime `motivo` y `orden`) · 4 la cuenta
// no tiene acceso a Loop.

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { comprobar, llamar } from '../../design-review/scripts/lib/stitch-cli.mjs';
import {
  SETTINGS, SIN_SESION, comoFalta, escribirConfiguracion, esId, fail, falta, leerConfiguracion,
} from '../../design-review/scripts/lib/stitch-proyecto.mjs';

const SIN_ACCESO = 'la cuenta espera el acceso de Google a Loop';
const APP_GITHUB = 'https://github.com/apps/google-labs-stitch/installations/new';
const PROPONER = 'CREATE_SUGGESTIONS';
const TOPE = '100';

// ── El repo del proyecto ─────────────────────────────────────────────────

const REMOTO = /^(?:(?:https?|ssh|git):\/\/(?:[^@/\s]+@)?(?:www\.|ssh\.)?github\.com(?::\d+)?\/|(?:[^@/\s]+@)?github\.com:\/?)([A-Za-z0-9][\w-]*)\/([\w.-]+?)(?:\.git)?\/?$/i;

// «dueño/repo» de una dirección de GitHub, o null.
export function repoDe(url) {
  const m = REMOTO.exec(url ?? '');
  return m ? `${m[1]}/${m[2]}` : null;
}

function repoDelProyecto() {
  const repo = repoDe(spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', windowsHide: true }).stdout?.trim());
  // Sin citar el remoto: puede llevar una clave.
  if (!repo) throw fail('Este proyecto no tiene un remoto `origin` de GitHub, y Loop solo trabaja con repos de GitHub. No se ha llamado a Stitch.', 'SIN_REPO');
  return repo;
}

// ── Stitch y la configuración ────────────────────────────────────────────

function conSesion(hacer) {
  const comprobacion = comprobar();
  if (!comprobacion.ok) throw falta(comprobacion);
  try {
    return hacer();
  } catch (e) {
    throw comoFalta(e, comprobacion.version);
  }
}

// La herramienta guarda lecturas en disco: con una lista vieja se crearía dos veces lo mismo.
const leer = (args) => llamar([...args, '--no-cache']);

const idDe = (recurso) => recurso?.id ?? recurso?.name?.split('/').pop();

// El repo va en la dirección; si no llega, en el dueño y el nombre.
const repoEnStitch = (r) => repoDe(r.url) ?? repoDe(`https://github.com/${r.displayName?.includes('/') ? r.displayName : `${r.owner}/${r.displayName}`}`);

const leerEspacio = (w) => ({
  id: idDe(w), nombre: w.displayName, porDefecto: w.isDefault === true, repos: (w.repositories ?? []).map(repoEnStitch),
});

const tiene = (espacio, repo) => espacio.repos.some((r) => r?.toLowerCase() === repo.toLowerCase());
const soloTiene = (espacio, repo) => espacio.repos.length === 1 && tiene(espacio, repo);

const espacioApuntado = (settings, repo) => leerConfiguracion(settings).stitch?.loop?.workspaces?.[repo];

// `escribirConfiguracion` solo mezcla el primer nivel de `stitch`: los otros repos se conservan aquí.
function apuntar(settings, repo, id) {
  const loop = leerConfiguracion(settings).stitch?.loop;
  escribirConfiguracion(settings, { loop: { ...loop, workspaces: { ...loop?.workspaces, [repo]: id } } });
}

function espacioConectado(settings, repo) {
  const id = espacioApuntado(settings, repo);
  if (!esId(id)) throw fail(`El repo ${repo} no está conectado a Loop. Conéctalo antes con \`loop.mjs conectar\`.`, 'SIN_CONECTAR');
  return id;
}

// ── conectar ─────────────────────────────────────────────────────────────

// El alta va en dos pasos, crear el espacio y añadirle el repo, porque el permiso del repo da el mismo
// código que la falta de acceso a Loop: así se sabe cuál de los dos ha fallado.
function crearEspacio(repo, espacios) {
  const nombre = `SpecBox · ${repo}`;
  // Uno nuestro y vacío es un alta que se quedó a medias: se sigue con él.
  let id = espacios.find((e) => e.nombre === nombre && e.repos.length === 0)?.id;
  if (!id) {
    try {
      id = idDe(llamar(['create', 'workspace', '--name', nombre]));
    } catch (e) {
      throw e.code === 'PERMISSION_DENIED' ? fail(SIN_ACCESO, 'SIN_ACCESO') : e;
    }
  }
  if (!esId(id)) throw fail(`Stitch no ha dado el id del espacio «${nombre}». Repite la orden: si lo ha creado, lo aprovecha.`, 'SIN_ID');
  const sinRepo = (motivo = '') => fail(
    `El espacio «${nombre}» está en Stitch, pero sin el repo. ${motivo}\nDa acceso al repo a la app de GitHub de Stitch en ${APP_GITHUB} y repite la orden: aprovecha ese espacio.`, 'ESPACIO_SIN_REPO');
  try {
    llamar(['edit', 'workspace', id, '--add-repo', repo]);
  } catch (e) {
    throw SIN_SESION.has(e.code) ? e : sinRepo(e.message);
  }
  const espacio = leerEspacio(leer(['get', 'workspace', id]));
  if (!soloTiene(espacio, repo)) throw sinRepo();
  return espacio;
}

export function conectar({ settings = SETTINGS }) {
  const repo = repoDelProyecto();
  const apuntado = espacioApuntado(settings, repo);
  return conSesion(() => {
    // La descripción de un espacio puede pesar megas: se piden solo estos campos.
    const { items, isTruncated } = leer(['find', 'workspaces', '--fields', 'id,name,displayName,repositories,isDefault', '--limit', TOPE]);
    const espacios = items.map(leerEspacio).filter((e) => esId(e.id));
    const suyo = espacios.find((e) => e.id === apuntado && tiene(e, repo)) ?? espacios.find((e) => !e.porDefecto && soloTiene(e, repo));
    if (!suyo && isTruncated) {
      throw fail(`Tienes más espacios de los que da Stitch de una vez (${TOPE}) y ninguno de los que se ven es el de ${repo}. No se crea otro a ciegas: borra en Stitch los que no uses y repite.`, 'LISTA_CORTADA');
    }
    const espacio = suyo ?? crearEspacio(repo, espacios);
    if (espacio.id !== apuntado) apuntar(settings, repo, espacio.id);
    return {
      repo,
      espacio: { id: espacio.id, nombre: espacio.nombre },
      creado: !suyo,
      configuracion: { fichero: settings, apuntado: espacio.id !== apuntado },
      avisos: espacio.repos.length > 1 ? [`El espacio «${espacio.nombre}» tiene más repos: no se sabrá de cuál es cada mejora.`] : [],
    };
  });
}

// ── plantillas y crear ───────────────────────────────────────────────────

function leerPlantillas(espacio) {
  const data = llamar(['create', 'loop', '--templates', '--workspace', espacio]);
  const lista = [data?.templates, data?.items, data].find(Array.isArray);
  if (!lista) throw fail('Stitch ha dado las plantillas de una forma que no se entiende.', 'RESPUESTA_ILEGIBLE');
  return lista.map((p) => ({ id: p.templateId, titulo: p.title, objetivo: p.objective }));
}

export function plantillas({ settings = SETTINGS }) {
  const repo = repoDelProyecto();
  const espacio = espacioConectado(settings, repo);
  return conSesion(() => ({ repo, espacio, plantillas: leerPlantillas(espacio) }));
}

const leerLoop = (l) => ({ id: idDe(l), objetivo: l.objective, autonomia: l.autonomyLevel });

export function crear({ settings = SETTINGS, plantilla }) {
  if (!plantilla) throw fail('Falta --plantilla.', 'USO');
  const repo = repoDelProyecto();
  const espacio = espacioConectado(settings, repo);
  return conSesion(() => {
    const todas = leerPlantillas(espacio);
    const elegida = todas.find((p) => p.id === plantilla);
    if (!elegida) throw fail(`Stitch no tiene la plantilla «${plantilla}». Las que hay: ${todas.map((p) => p.id).join(', ')}.`, 'SIN_PLANTILLA');
    const { items, isTruncated } = leer(['find', 'loops', '--workspace', espacio, '--fields', 'id,name,objective,autonomyLevel', '--limit', TOPE]);
    const habia = items.map(leerLoop).find((l) => l.objetivo?.trim() === elegida.objetivo?.trim());
    if (!habia && isTruncated) throw fail(`El espacio tiene más loops de los que da Stitch de una vez (${TOPE}). No se crea otro a ciegas.`, 'LISTA_CORTADA');
    const loop = habia ?? leerLoop(llamar(['create', 'loop', '--workspace', espacio, '--template', elegida.id, '--autonomy-level', PROPONER]));
    const exceso = loop.autonomia && loop.autonomia !== PROPONER
      ? `El loop «${loop.objetivo}» puede hacer más que proponer (${loop.autonomia}): cámbialo en Stitch.`
      : null;
    if (exceso && !habia) throw fail(exceso, 'AUTONOMIA');
    return { repo, espacio, loop, creado: !habia, avisos: exceso ? [exceso] : [] };
  });
}

// ── Entrada ──────────────────────────────────────────────────────────────

const USO = `Uso: node loop.mjs conectar [--settings ${SETTINGS}]
     node loop.mjs plantillas [--settings S]
     node loop.mjs crear --plantilla <id> [--settings S]`;

const TEXTO = { type: 'string' };
const SUBCOMANDOS = {
  conectar: { options: { settings: TEXTO }, hacer: conectar },
  plantillas: { options: { settings: TEXTO }, hacer: plantillas },
  crear: { options: { settings: TEXTO, plantilla: TEXTO }, hacer: crear },
};

const imprimir = (objeto) => console.log(JSON.stringify(objeto, null, 2));

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const sub = Object.hasOwn(SUBCOMANDOS, cmd ?? '') ? SUBCOMANDOS[cmd] : null;
  if (!sub) {
    console.error(USO);
    return 1;
  }
  try {
    imprimir(sub.hacer(parseArgs({ args, options: sub.options }).values));
    return 0;
  } catch (e) {
    if (e.comprobacion) {
      imprimir(e.comprobacion);
      return 2;
    }
    if (e.code === 'SIN_ACCESO') {
      console.error(e.message);
      return 4;
    }
    console.error(`${cmd}: ${e.message}`);
    if (e.remediation) console.error(`Qué hacer, según la herramienta: ${e.remediation}`);
    if (e.code === 'USO' || e.code?.startsWith?.('ERR_PARSE_ARGS')) console.error(USO);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main();
