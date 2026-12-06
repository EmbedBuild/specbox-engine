#!/usr/bin/env node
/**
 * lib/riesgo-historia.mjs — ¿la historia que se fusiona toca riesgo? (US-149 · UC-14902)
 *
 * Una regla determinista, sin LLM, decide si el cambio entero de una historia toca seguridad o datos:
 * un contrato de API o una migración (las clases del radio de impacto, lib/impact-radius.mjs), una
 * política de acceso, un cambio de permisos, una llamada de pagos o un borrado de datos (los patrones
 * de lib/riesgo-patrones.mjs, versionados). Responde «riesgo» con los ficheros que lo activan,
 * «sin riesgo», o «sin comprobar» cuando no pudo leer el cambio de alguna UC de la historia.
 *
 * El cambio de la historia es el de la rama (`git diff <base>...HEAD`) más el de las otras UC de la
 * historia que ya están en la rama principal: los commits cuyo asunto nombra la UC. Una UC que no
 * aparece en git pero cerró con su lista de ficheros cuenta solo por rutas; sin nada, «sin comprobar».
 *
 * Lo usan merge-guard (una nota antes de `gh pr merge`) y /implement antes de fusionar la última UC
 * de una historia:
 *
 *   node .claude/hooks/lib/riesgo-historia.mjs [--uc UC-XXXX] [--board <tablero>] [--base origin/main]
 *                                             [--otras UC-A,UC-B] [--json]
 *
 * Sin --otras pregunta al tablero (story_risk_status con la identidad del dispositivo, o items.json en
 * FreeForm). Sale con 0 siempre que pueda responder; 2 si no sabe qué UC mirar.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import PATRONES from './riesgo-patrones.mjs';
import { classifyCommit, globMatcher } from './impact-radius.mjs';

export { PATRONES };

/** Las dos clases del radio de impacto que también son riesgo, con su nombre en la regla. */
const CLASES_DEL_RADIO = { api_contract: ['contrato_de_api', 'contrato de API'], data_migration: ['migracion', 'migración de datos'] };
const EN_MIGRACIONES = /(^|\/)(migrations|alembic\/versions|db\/migrate)\//;

const limpiar = (ruta) => String(ruta || '').trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^\/+/, '');

/** La regla ya compilada (los globs y las expresiones), una vez por objeto de patrones. */
const compiladas = new WeakMap();
function compilar(patrones) {
  if (compiladas.has(patrones)) return compiladas.get(patrones);
  const globs = (lista) => (Array.isArray(lista) ? lista : []).map(globMatcher);
  const out = {
    noCuentan: globs(patrones.no_cuentan),
    pantallas: globs(patrones.pantallas),
    reglas: (patrones.reglas || []).map((r) => ({
      id: r.id,
      etiqueta: r.etiqueta,
      enPantallas: !!r.en_pantallas,
      rutas: globs(r.rutas),
      contenido: (r.contenido || []).map((c) => new RegExp(c.re, c.flags || '')),
    })),
  };
  compiladas.set(patrones, out);
  return out;
}

/** ¿El fichero no se mira? Pruebas y documentación; dentro de una carpeta de migraciones, se mira. */
export function noCuenta(ruta, patrones = PATRONES) {
  const p = limpiar(ruta);
  if (EN_MIGRACIONES.test(p)) return false;
  return compilar(patrones).noCuentan.some((m) => m(p));
}

const recorte = (linea) => {
  const t = String(linea).trim().replace(/\s+/g, ' ');
  return t.length > 120 ? `${t.slice(0, 117)}...` : t;
};

/**
 * Lo que activa cada fichero. `cambios`: [{path, added, removed}] con las líneas añadidas y las
 * quitadas (quitar una comprobación también es riesgo), o `added` null si solo se conoce la ruta
 * (una UC cerrada que no aparece en git). Devuelve
 * {verdict, rule_version, files, excluded, triggers: [{path, rule, label, why}], unchecked}.
 */
export function evaluarCambios(cambios, { patrones = PATRONES, sinComprobar = [] } = {}) {
  const regla = compilar(patrones);
  const porRuta = new Map();
  for (const c of cambios || []) {
    const path = limpiar(c?.path);
    if (!path) continue;
    const previo = porRuta.get(path) ?? { path, added: [], removed: [], soloRuta: true };
    for (const campo of ['added', 'removed']) {
      if (!Array.isArray(c[campo])) continue;
      previo[campo].push(...c[campo]);
      previo.soloRuta = false;
    }
    porRuta.set(path, previo);
  }
  const files = [];
  const excluded = [];
  const triggers = [];
  for (const { path, added, removed, soloRuta } of [...porRuta.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    if (noCuenta(path, patrones)) {
      excluded.push(path);
      continue;
    }
    files.push(path);
    const radio = classifyCommit([path]).class;
    if (CLASES_DEL_RADIO[radio]) {
      const [rule, label] = CLASES_DEL_RADIO[radio];
      triggers.push({ path, rule, label, why: radio === 'api_contract' ? 'fichero de contrato' : 'migración' });
    }
    const pantalla = regla.pantallas.some((m) => m(path));
    for (const r of regla.reglas) {
      if (r.rutas.some((m) => m(path))) {
        triggers.push({ path, rule: r.id, label: r.etiqueta, why: 'ruta' });
        continue;
      }
      if (soloRuta || (pantalla && !r.enPantallas)) continue;
      const casa = (l) => r.contenido.some((re) => re.test(l));
      const linea = added.find(casa);
      const quitada = linea === undefined ? removed.find(casa) : undefined;
      if (linea !== undefined) triggers.push({ path, rule: r.id, label: r.etiqueta, why: `línea «${recorte(linea)}»` });
      else if (quitada !== undefined) triggers.push({ path, rule: r.id, label: r.etiqueta, why: `línea quitada «${recorte(quitada)}»` });
    }
  }
  const unchecked = [...new Set(sinComprobar)].sort();
  const verdict = triggers.length ? 'riesgo' : unchecked.length ? 'sin_comprobar' : 'sin_riesgo';
  return { verdict, rule_version: patrones.version, files, excluded, triggers, unchecked };
}

/**
 * Un diff unificado de git → [{path, added, removed}] (la ruta nueva; la vieja si el fichero se
 * borró). Las cabeceras `--- `/`+++ ` solo cuentan antes del primer `@@` de cada fichero: dentro de
 * un hunk son líneas quitadas o añadidas que empiezan por «--» o «++».
 */
export function leerDiff(texto) {
  const out = [];
  let actual = null;
  let viejo = null;
  let enHunk = false;
  for (const linea of String(texto || '').split('\n')) {
    if (linea.startsWith('diff --git ')) {
      actual = null;
      enHunk = false;
      viejo = /^diff --git a\/(.+?) b\/(.+)$/.exec(linea)?.[1] ?? null;
      continue;
    }
    if (!enHunk && linea.startsWith('--- ')) {
      if (linea !== '--- /dev/null') viejo = linea.slice(4).replace(/^a\//, '');
      continue;
    }
    if (!enHunk && linea.startsWith('+++ ')) {
      const nuevo = linea === '+++ /dev/null' ? viejo : linea.slice(4).replace(/^b\//, '');
      actual = nuevo ? { path: nuevo, added: [], removed: [] } : null;
      if (actual) out.push(actual);
      continue;
    }
    if (linea.startsWith('@@')) {
      enHunk = true;
      continue;
    }
    if (!actual || !enHunk) continue;
    if (linea.startsWith('+')) actual.added.push(linea.slice(1));
    else if (linea.startsWith('-')) actual.removed.push(linea.slice(1));
  }
  return out;
}

function git(root, args, plazo = Infinity) {
  const queda = plazo - Date.now();
  if (queda <= 0) throw new Error('sin tiempo');
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: Math.max(1, Math.min(15000, queda)),
    maxBuffer: 256 * 1024 * 1024,
  });
}

const escaparRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * El cambio entero de la historia en este repositorio. `otras`: [{uc_id, closed_files}] (las demás
 * UC de la historia). `plazo`: la hora (ms) a partir de la cual no se llama más a git; lo que queda
 * sin leer sale en `sinComprobar`. Devuelve {cambios, sinComprobar, fuentes: [{uc_id, commits | rutas}]}.
 * Sin detectar renombrados: un fichero movido llega con todo su contenido.
 */
export function cambiosDeLaHistoria({ root, base = 'origin/main', otras = [], plazo = Infinity }) {
  const cambios = [];
  const sinComprobar = [];
  const fuentes = [];
  try {
    cambios.push(...leerDiff(git(root, ['diff', '--no-color', '--no-ext-diff', '--no-renames', '--unified=0', `${base}...HEAD`], plazo)));
    fuentes.push({ uc_id: 'rama', base });
  } catch {
    sinComprobar.push('rama');
  }
  const vistos = new Set();
  for (const otra of otras) {
    const id = String(otra?.uc_id || '').trim();
    if (!id) continue;
    let shas = [];
    try {
      const asunto = new RegExp(`${escaparRe(id)}([^0-9]|$)`);
      shas = git(root, ['log', base, '-E', `--grep=${escaparRe(id)}([^0-9]|$)`, '--format=%H%x09%s'], plazo)
        .split('\n')
        .map((l) => l.split('\t'))
        .filter(([sha, subject]) => sha && asunto.test(subject || ''))
        .map(([sha]) => sha);
    } catch {
      if (!otra.propia) sinComprobar.push(id);
      continue;
    }
    const nuevos = shas.filter((s) => !vistos.has(s));
    nuevos.forEach((s) => vistos.add(s));
    if (shas.length) {
      for (const sha of nuevos) {
        try {
          cambios.push(...leerDiff(git(root, ['show', '--no-color', '--no-ext-diff', '--no-renames', '--unified=0', '--format=', sha], plazo)));
        } catch {
          sinComprobar.push(id);
        }
      }
      fuentes.push({ uc_id: id, commits: shas.map((s) => s.slice(0, 12)) });
    } else if (otra.propia) {
      // la UC que se fusiona: sus PR anteriores, si las hubo; si no, su cambio es el de la rama
    } else if (Array.isArray(otra.closed_files) && otra.closed_files.length) {
      cambios.push(...otra.closed_files.filter((f) => typeof f === 'string').map((f) => ({ path: f, added: null })));
      fuentes.push({ uc_id: id, rutas: otra.closed_files.length });
    } else {
      sinComprobar.push(id);
    }
  }
  return { cambios, sinComprobar, fuentes };
}

const UC_ID = (item) => item?.meta?.uc_id || /^\[?(UC-[0-9A-Za-z-]+)/.exec(String(item?.name || ''))?.[1] || '';

/** Lo que el tablero sabe de la historia en FreeForm (doc/tracking/items.json). */
export function historiaFreeform(items, ucId) {
  const lista = Array.isArray(items) ? items : [];
  const es = (i, l) => Array.isArray(i?.labels) && i.labels.includes(l);
  const uc = lista.find((i) => es(i, 'UC') && UC_ID(i) === ucId);
  if (!uc) return null;
  const us = lista.find((i) => es(i, 'US') && (i.id === uc.parent_id || (uc.meta?.us_id && i.meta?.us_id === uc.meta.us_id)));
  if (!us) return null;
  const ucs = lista
    .filter((i) => es(i, 'UC') && (i.parent_id === us.id || (us.meta?.us_id && i.meta?.us_id === us.meta.us_id)))
    .map((i) => ({ uc_id: UC_ID(i), status: i.state || '', closed_files: Array.isArray(i.meta?.closed_files) ? i.meta.closed_files : null }));
  return cerrarHistoria({
    us_id: us.meta?.us_id || '',
    uc_id: ucId,
    ucs,
    review: us.meta?.story_risk_review || null,
    latest: us.meta?.story_risk_latest || null,
  });
}

/** `closes_story`: las demás UC de la historia (sin las archivadas) están hechas o en revisión. */
export function cerrarHistoria(datos) {
  const otras = datos.ucs.filter((u) => u.uc_id !== datos.uc_id && u.status !== 'archived');
  return { ...datos, others: otras, closes_story: otras.every((u) => u.status === 'done' || u.status === 'review') };
}

/** Los datos de la historia de `ucId` en el tablero, o null si no se pueden leer. */
export async function datosDeLaHistoria({ root, backendType, boardId, freeformRoot, ucId, env = process.env }) {
  if (backendType === 'freeform') {
    const dir = freeformRoot ? (isAbsolute(freeformRoot) ? freeformRoot : join(root, freeformRoot)) : join(root, 'doc', 'tracking');
    const fichero = join(dir, 'items.json');
    if (!existsSync(fichero)) return null;
    try {
      return historiaFreeform(JSON.parse(readFileSync(fichero, 'utf-8')), ucId);
    } catch {
      return null;
    }
  }
  if (backendType !== 'native' || !boardId || env.SPECBOX_ENFORCEMENT_POLICY === 'off') return null;
  try {
    const { cabecerasDelDispositivo, URL_POR_DEFECTO } = await import('./heartbeat-send.mjs');
    const { llamarTool } = await import('./mcp-client.mjs');
    const url = env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
    const cabeceras = await cabecerasDelDispositivo({ ...env, CLAUDE_CODE_MCP_SERVER_URL: url });
    if (!cabeceras.Authorization) return null;
    const r = await llamarTool({ url, cabeceras, nombre: 'story_risk_status', args: { board_id: boardId, uc_id: ucId }, tablero: boardId, topeMs: 5000 });
    if (!r?.success || !Array.isArray(r.ucs)) return null;
    return cerrarHistoria({ us_id: r.us_id, uc_id: ucId, ucs: r.ucs, review: r.review || null, latest: r.latest || null });
  } catch {
    return null;
  }
}

/** Todo junto: los datos de la historia, su cambio y la regla. null si no hay historia que mirar. */
export async function evaluarHistoria({ root, backendType, boardId, freeformRoot, ucId, base = 'origin/main', otras = null, env, plazo = Infinity }) {
  const datos = otras
    ? cerrarHistoria({ us_id: '', uc_id: ucId, ucs: [{ uc_id: ucId, status: 'in_progress' }, ...otras.map((o) => ({ status: 'done', ...o }))], review: null, latest: null })
    : await datosDeLaHistoria({ root, backendType, boardId, freeformRoot, ucId, env });
  if (!datos) return null;
  const { cambios, sinComprobar, fuentes } = cambiosDeLaHistoria({ root, base, plazo, otras: [...datos.others, { uc_id: ucId, propia: true }] });
  const r = evaluarCambios(cambios, { sinComprobar });
  return { us_id: datos.us_id, uc_id: ucId, closes_story: datos.closes_story, ...r, sources: fuentes, review: datos.review, latest: datos.latest };
}

/** Los ficheros que activan la regla y que la revisión única de la historia no leyó. */
export function sinLeerPorLaRevision(r) {
  const leidos = new Set(Array.isArray(r?.review?.files) ? r.review.files : []);
  return [...new Set((r?.triggers || []).map((t) => t.path))].filter((p) => !leidos.has(p)).sort();
}

/** Una línea por fichero que activa la regla (para la nota del hook y la salida de la orden). */
export function describirRiesgo(r, max = 8) {
  const lineas = r.triggers.slice(0, max).map((t) => `${t.path}: ${t.label} (${t.why})`);
  if (r.triggers.length > max) lineas.push(`y ${r.triggers.length - max} más`);
  return lineas;
}

async function main(argv) {
  const arg = (nombre) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  let root = process.cwd();
  try {
    root = git(root, ['rev-parse', '--show-toplevel']).trim() || root;
  } catch {
    // fuera de un repositorio: la carpeta actual
  }
  const leer = (rel) => {
    try {
      return JSON.parse(readFileSync(join(root, rel), 'utf-8'));
    } catch {
      return null;
    }
  };
  const marcador = leer('.quality/active_uc.json') || {};
  const ucId = arg('--uc') || marcador.uc_id;
  if (!ucId) {
    process.stderr.write('Falta la UC: pasa --uc UC-XXXX o arranca la UC (start_uc escribe .quality/active_uc.json).\n');
    return 2;
  }
  const { getProjectConfig } = await import('./config.mjs');
  const previa = process.cwd();
  process.chdir(root);
  const config = getProjectConfig();
  process.chdir(previa);
  const boardId = arg('--board') || marcador.board_id || config.boardId;
  const backendType = arg('--backend') || marcador.reservation?.backend || config.backendType;
  const otras = arg('--otras') ? arg('--otras').split(',').map((u) => ({ uc_id: u.trim() })).filter((u) => u.uc_id) : null;
  const r = await evaluarHistoria({ root, backendType, boardId, freeformRoot: config.freeformRoot, ucId, base: arg('--base') || 'origin/main', otras });
  if (!r) {
    const sin = { uc_id: ucId, verdict: 'sin_comprobar', reason: 'No se pudo leer la historia en el tablero: pasa --otras con las demás UC de la historia.' };
    process.stdout.write(argv.includes('--json') ? `${JSON.stringify(sin, null, 2)}\n` : `${sin.reason}\n`);
    return 0;
  }
  if (argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
    return 0;
  }
  const titulo = { riesgo: 'riesgo', sin_riesgo: 'sin riesgo', sin_comprobar: 'sin comprobar' }[r.verdict];
  const lineas = [
    `${r.us_id || ucId}: ${titulo} (regla ${r.rule_version}; ${r.files.length} ficheros mirados, ${r.excluded.length} de pruebas o documentación).`,
    r.closes_story ? 'Esta fusión cierra la historia.' : 'La historia sigue abierta: la pasada toca al fusionar su última UC.',
    ...describirRiesgo(r),
    ...(r.unchecked.length ? [`Sin comprobar: ${r.unchecked.join(', ')}.`] : []),
  ];
  process.stdout.write(`${lineas.join('\n')}\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
