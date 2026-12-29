#!/usr/bin/env node
/**
 * lib/examen.mjs — sella el examen de una UC antes de programarla y comprueba después si cambió (US-173 · UC-17302
 * y UC-17303).
 *
 * El examen son los ficheros con los que se comprueba la UC: sus pruebas, los pasos compartidos, el contrato,
 * el CI local, la configuración de las pruebas y las guardas (lib/examen-patrones.mjs), más los globs de
 * `exam.globs` del proyecto. La orden toma la huella de cada uno en el último commit (su id de git) y la manda
 * al servidor, que la guarda con quién y cuándo. Al entregar, `comprobar` manda el examen de la entrega y el
 * servidor dice qué cambió y si hace falta que lo vea una persona. merge-guard hace lo mismo antes de fusionar.
 *
 *   node .claude/hooks/lib/examen.mjs sellar [--uc UC-XXXX] [--motivo "…"] [--base <rama>] [--board <tablero>] [--json]
 *   node .claude/hooks/lib/examen.mjs comprobar [--uc UC-XXXX] [--commit <commit>] [--base <rama>] [--board <tablero>] [--json]
 *
 * Solo salen rutas, huellas, identificadores y el motivo; nunca el contenido de un fichero.
 *
 * Salidas: 0, sellado o comprobado, haya cambiado o no, o tablero que no es native. 2, algo que arregla quien la
 * lanza: examen sin confirmar en git, sin rama base, sin motivo, sin UC, sin entrega o un dato que no vale. 1, no
 * se pudo: sin credencial, o el servidor no responde o aún no lo admite.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { getProjectConfig } from './config.mjs';
import {
  ACCEPTANCE_PATH, UC_ID, expectedContractPath, findContract, isCodePath, isTestPath, isUcTestPath,
} from './contract-first.mjs';
import PATRONES from './examen-patrones.mjs';
import { cabecerasDelDispositivo, URL_POR_DEFECTO } from './heartbeat-send.mjs';
import { globMatcher } from './impact-radius.mjs';
import { llamarTool } from './mcp-client.mjs';
import { gitTopOf } from './project-root.mjs';
import { readJsonFile } from './utils.mjs';

const USO = 'Uso: node .claude/hooks/lib/examen.mjs sellar --uc UC-XXXX [--motivo "…"] [--base <rama>] [--board <tablero>] [--json]\n'
  + '     node .claude/hooks/lib/examen.mjs comprobar --uc UC-XXXX [--commit <commit>] [--base <rama>] [--board <tablero>] [--json]';
/** Las seis clases del examen, con su nombre. Las del proyecto van aparte: no todos amplían el suyo. */
const CLASES = {
  pruebas_de_la_uc: 'pruebas de la UC',
  pasos_compartidos: 'pasos compartidos',
  contrato: 'contrato',
  ci_local: 'CI local',
  configuracion_de_pruebas: 'configuración de las pruebas',
  guardas: 'guardas',
};
const CON_ID_DE_UC = /(?<![a-z0-9])uc[-_]?\d/i;
const TOPE_MS = 20_000;
const MAX_EN_PANTALLA = 8;

const casaCon = (globs) => {
  const reglas = globs.map(globMatcher);
  return (ruta) => reglas.some((casa) => casa(ruta));
};

/**
 * La función que dice la clase de una ruta en el examen de `ucId`, o null si no es del examen. `pruebas`: las
 * que son de la UC aunque su ruta no lleve el id (las de un arreglo con /fix). `patrones`: otra regla del examen.
 */
export function clasificador({ ucId, contrato, globs = [], pruebas = [], patrones = PATRONES }) {
  const esDelProyecto = casaCon(globs);
  const esGuarda = casaCon(patrones.guardas);
  const esCiLocal = casaCon(patrones.ci_local);
  const esConfiguracion = casaCon(patrones.configuracion_de_pruebas);
  // Una carpeta de pasos o utilidades dentro de una de pruebas: src/utils/fecha.test.ts no comparte nada.
  const enCarpetaCompartida = new RegExp(
    `(^|/)(tests?|e2e|__tests__|spec|integration_test)/(.+/)?(${patrones.carpetas_compartidas.join('|')})/`, 'i',
  );
  const esPasoCompartido = (ruta) => isTestPath(ruta) && !CON_ID_DE_UC.test(ruta)
    && (ACCEPTANCE_PATH.test(ruta) || enCarpetaCompartida.test(ruta));
  return (ruta) => {
    if (ruta === contrato) return 'contrato';
    if (isUcTestPath(ruta, ucId) || pruebas.includes(ruta)) return 'pruebas_de_la_uc';
    if (esGuarda(ruta)) return 'guardas';
    if (esCiLocal(ruta)) return 'ci_local';
    if (esConfiguracion(ruta)) return 'configuracion_de_pruebas';
    if (esPasoCompartido(ruta)) return 'pasos_compartidos';
    return esDelProyecto(ruta) ? 'proyecto' : null;
  };
}

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000, maxBuffer: 256 * 1024 * 1024,
  });
}
/** Lo mismo, o '' si git falla. */
/** Lo que responde git, o '' si falla. */
export const gitONada = (root, ...args) => {
  try {
    return git(root, ...args).trim();
  } catch {
    return '';
  }
};
const trozos = (texto) => texto.split('\0').filter(Boolean);
/** Las rutas que cambian entre dos commits. */
const cambiadosEntre = (root, desde, hasta) => trozos(git(root, 'diff', '--name-only', '-z', '--no-renames', desde, hasta));

/** El examen de un commit: [{path, blob, kind}], con el id de git de cada fichero y las rutas tal cual. */
export function examenDelCommit(root, commit, clase) {
  return trozos(git(root, 'ls-tree', '-r', '-z', commit)).flatMap((linea) => {
    const [datos, path] = linea.split(/\t(.*)/s);
    const [, tipo, blob] = datos.split(' ');
    const kind = tipo === 'blob' && clase(path);
    return kind ? [{ path, blob, kind }] : [];
  });
}

/** El commit de la rama base: la que se pide o la rama principal. '' si no hay ninguna. */
export function commitDeLaBase(root, base) {
  for (const rama of base ? [base] : ['origin/HEAD', 'origin/main', 'main', 'origin/master', 'master']) {
    const commit = gitONada(root, 'rev-parse', '--verify', '--quiet', `${rama}^{commit}`);
    if (commit) return commit;
  }
  return '';
}

/** Los globs con los que el proyecto amplía el examen, de su rama base: una rama no cambia su propio examen. */
function globsDelProyecto(root, base) {
  try {
    const ajustes = JSON.parse(git(root, 'show', `${base}:.claude/settings.json`));
    const globs = ajustes?.exam?.globs ?? ajustes?.specbox?.exam?.globs;
    return Array.isArray(globs) ? globs.filter((g) => typeof g === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * «owner/nombre» del remoto o, si no tiene o es una carpeta, el nombre de la raíz. Nunca una ruta del equipo. Se mira
 * la dirección a la que va git y, si no lo dice, la que está escrita: un `insteadOf` puede llevar a una carpeta.
 */
export function nombreDelRepositorio(root) {
  for (const orden of [['remote', 'get-url', 'origin'], ['config', '--get', 'remote.origin.url']]) {
    const remoto = /^(?!file:)(?:[a-z][a-z0-9+.-]*:\/\/[^/]+\/|[^/\\:]{2,}:)(.+)$/i.exec(gitONada(root, ...orden))?.[1] ?? '';
    const partes = remoto.replace(/\/+$/, '').replace(/\.git$/, '').split('/').filter(Boolean);
    if (partes.length >= 2) return partes.slice(-2).join('/');
  }
  return basename(root);
}

/** Las primeras rutas, separadas por comas, y cuántas más hay. */
export function enumerar(rutas, total = rutas.length) {
  const visibles = rutas.slice(0, MAX_EN_PANTALLA);
  return visibles.join(', ') + (total > visibles.length ? ` y ${total - visibles.length} más` : '');
}

/** Lo que dice la orden cuando hay sello, nuevo o el de antes. */
function describirSello(ucId, respuesta, { commit, files, codigo }) {
  const sello = respuesta.seal ?? {};
  const cuantos = (clase) => files.filter((f) => f.kind === clase).length;
  const presentes = Object.entries({ ...CLASES, proyecto: 'ampliación del proyecto' }).filter(([clase]) => cuantos(clase));
  const vacias = Object.keys(CLASES).filter((clase) => !cuantos(clase)).map((clase) => CLASES[clase]);
  const lineas = [respuesta.status === 'unchanged'
    ? `${ucId}: el examen no ha cambiado. Sigue valiendo el sello que había, del commit ${String(sello.commit ?? commit).slice(0, 7)}.`
    : `${ucId}: examen sellado en el commit ${commit.slice(0, 7)}.`];
  lineas.push(`${files.length} ficheros: ${presentes.map(([clase, nombre]) => `${cuantos(clase)} de ${nombre}`).join(', ')}.`);
  if (vacias.length) lineas.push(`Sin ficheros de: ${vacias.join(', ')}.`);
  if (sello.marks?.includes('tardío')) {
    const ya = sello.code_files ?? codigo;
    lineas.push(`Sello tardío: ya había código en la rama (${enumerar(ya, sello.code_files_total)}).`);
  }
  return lineas.join('\n');
}

const decir = (salida, texto) => {
  (salida ? process.stderr : process.stdout).write(`${texto}\n`);
  return salida;
};

/**
 * De qué UC y de qué tablero habla la orden: `{ ucId, marcador, boardId, commitBase }`, o `{ salida, texto }` si
 * no se puede seguir. `marcador` es el de la UC activa si es esa UC.
 */
function datosDeLaOrden({ root, ucId, base, board, commit }) {
  const activo = readJsonFile(join(root, '.quality/active_uc.json')) || {};
  ucId = ucId || activo.uc_id;
  if (!ucId) return { salida: 2, texto: 'Falta la UC: pasa --uc UC-XXXX o arranca la UC con start_uc.' };
  if (!UC_ID.test(ucId)) return { salida: 2, texto: `«${ucId}» no es el id de una UC.` };
  const config = getProjectConfig(root);
  if ((activo.reservation?.backend || config.backendType) !== 'native') {
    return { salida: 0, texto: 'El examen no se sella ni se comprueba: solo los tableros native guardan su sello.' };
  }
  const boardId = board || activo.board_id || config.boardId;
  if (!boardId) return { salida: 2, texto: 'Falta el tablero: pasa --board <tablero>.' };
  const commitBase = commitDeLaBase(root, base);
  if (!commitBase || !gitONada(root, 'merge-base', commitBase, commit)) {
    return { salida: 2, texto: `${base ? `La rama base ${base} no existe o no tiene` : 'No hay una rama base con'} commits en común. Di cuál es con --base <rama>.` };
  }
  return { ucId, marcador: String(activo.uc_id).toUpperCase() === ucId.toUpperCase() ? activo : { uc_id: ucId }, boardId, commitBase };
}

/** Las pruebas de un arreglo con /fix son las que cambian en su rama, con el nombre que tengan. */
const pruebasDelArreglo = (marcador, deLaRama) => (marcador.no_prd_reason ? deLaRama.filter(isTestPath) : []);

/** Llama a una tool del tablero con la credencial de este equipo. Lanza un Error que dice por qué no se ha podido. */
export async function preguntarAlTablero({ boardId, nombre, args, topeMs = TOPE_MS }) {
  const url = process.env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
  const cabeceras = await cabecerasDelDispositivo({ ...process.env, CLAUDE_CODE_MCP_SERVER_URL: url });
  if (!cabeceras.Authorization) throw new Error('este equipo no tiene credencial de SpecBox (specbox login)');
  try {
    return await llamarTool({ url, cabeceras, nombre, tablero: boardId, topeMs, args });
  } catch (e) {
    throw new Error(`el servidor no ha respondido bien (${e.message})`);
  }
}

async function sellar({ root, motivo, json, ...opciones }) {
  const commit = git(root, 'rev-parse', 'HEAD').trim();
  const datos = datosDeLaOrden({ root, commit, ...opciones });
  if (datos.texto) return decir(datos.salida, datos.salida ? `No se ha sellado. ${datos.texto}` : datos.texto);
  const { ucId, marcador, boardId, commitBase } = datos;
  const sinSellar = (porque) => decir(1, `${ucId} queda sin sellar: ${porque}. Repite la orden antes de escribir código.`);

  const contrato = (findContract(root, marcador) ?? expectedContractPath(marcador)).split(sep).join('/');
  const cambiados = trozos(git(root, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames')).map((l) => l.slice(3));
  const antecesor = git(root, 'merge-base', commitBase, commit).trim();
  const deLaRama = [...new Set([...cambiadosEntre(root, antecesor, commit), ...cambiados])].sort();
  const clase = clasificador({ ucId, contrato, globs: globsDelProyecto(root, commitBase), pruebas: pruebasDelArreglo(marcador, deLaRama) });
  const files = examenDelCommit(root, commit, clase);
  const sinConfirmar = cambiados.filter(clase);
  const ignorado = existsSync(join(root, contrato)) && !sinConfirmar.includes(contrato) && !files.some((f) => f.path === contrato);
  if (ignorado) sinConfirmar.push(contrato);
  if (sinConfirmar.length) {
    return decir(2, [
      'No se ha sellado: hay ficheros del examen sin confirmar en git.',
      ...sinConfirmar.map((ruta) => `  - ${ruta}`),
      ...(ignorado ? [`Git ignora el contrato: añádelo con git add -f ${contrato}`] : []),
      'Confírmalos en un commit y repite la orden.',
    ].join('\n'));
  }
  const codigo = deLaRama.filter((ruta) => isCodePath(ruta) && clase(ruta) !== 'proyecto');

  let respuesta;
  try {
    respuesta = await preguntarAlTablero({
      boardId, nombre: 'seal_exam',
      args: {
        board_id: boardId, uc_id: ucId, repo: nombreDelRepositorio(root), commit, rule_version: PATRONES.version,
        files, code_files: codigo, ...(motivo ? { reason: motivo } : {}),
      },
    });
  } catch (e) {
    return sinSellar(e.message);
  }
  const { salida, texto } = leerRespuesta(ucId, respuesta, { commit, files, codigo });
  if (!json) return salida === 1 ? sinSellar(texto) : decir(salida, texto);
  process.stdout.write(`${JSON.stringify(respuesta, null, 2)}\n`);
  return salida;
}

/** La salida y el mensaje que corresponden a la respuesta de seal_exam. */
function leerRespuesta(ucId, respuesta, enviado) {
  if (respuesta?.success === true) return { salida: 0, texto: describirSello(ucId, respuesta, enviado) };
  const porque = respuesta?.error || respuesta?.code;
  switch (respuesta?.code) {
    case 'REASON_REQUIRED':
      return {
        salida: 2,
        texto: `El examen o los criterios de ${ucId} han cambiado desde su sello (commit ${String(respuesta.seal?.commit ?? '').slice(0, 7)}).\n`
          + 'Para volver a sellar, di por qué, con entre 10 y 500 caracteres: repite la orden con --motivo "…".',
      };
    case 'EXAM_SEAL_NOT_SUPPORTED':
      return { salida: 0, texto: 'No se sella: solo los tableros native guardan el sello del examen.' };
    case 'INVALID_INPUT':
    case 'UC_NOT_FOUND':
      return { salida: 2, texto: `No se ha sellado ${ucId}: ${porque}` };
    case 'EXAM_SEALS_NOT_READY':
      return { salida: 1, texto: 'el servidor todavía no guarda sellos' };
    default:
      return { salida: 1, texto: respuesta?.success === false && porque ? `el servidor responde «${porque}»` : 'el servidor todavía no admite el sello' };
  }
}

// ── Comprobar la entrega (UC-17303) ─────────────────────────────────────────────────────────────────────

/** El contrato de la UC en un commit, que puede no ser el de la carpeta: el de su feature o el que diga ser suyo. */
function contratoEnElCommit(root, commit, marcador) {
  const suyo = expectedContractPath(marcador).split(sep).join('/');
  const todos = trozos(git(root, 'ls-tree', '-r', '-z', '--name-only', commit, '--', '.quality/evidence'))
    .filter((ruta) => /^\.quality\/evidence\/[^/]+\/acceptance\/contract\.json$/.test(ruta));
  if (marcador.feature && todos.includes(suyo)) return suyo;
  return todos.find((ruta) => {
    try {
      return String(JSON.parse(git(root, 'show', `${commit}:${ruta}`)).uc_id).trim().toUpperCase() === marcador.uc_id.toUpperCase();
    } catch {
      return false;
    }
  }) ?? suyo;
}

/** Si dos nombres son el mismo repositorio. GitHub no distingue mayúsculas; sin remoto solo se sabe el nombre. */
export function mismoRepositorio(a, b) {
  const [x, y] = [a, b].map((n) => String(n).toLowerCase());
  return x === y || ((!x.includes('/') || !y.includes('/')) && basename(x) === basename(y));
}

/** Si el remoto es GitHub, también con un alias de SSH («git@github-trabajo:…»). */
function remotoEnGitHub(root) {
  const [, protocolo, host] = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(?:[^@/]+@)?([a-z0-9][a-z0-9.-]*)[:/]/i.exec(gitONada(root, 'remote', 'get-url', 'origin')) ?? [];
  if (!host || /^github\.com$/i.test(host)) return !!host;
  if (protocolo && !/ssh/i.test(protocolo)) return false;
  try {
    const opciones = { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 };
    return /^hostname (ssh\.)?github\.com$/im.test(execFileSync('ssh', ['-G', host], opciones));
  } catch {
    return false;
  }
}

const publicado = (root, commit) => gitONada(root, 'branch', '-r', '--contains', commit) !== '';

/**
 * Lo que hace falta para mirar un commit de la rama de la UC: `base`, de dónde sale la rama; `deLaRama`, las rutas que
 * cambia, y `clase`, la función que dice la clase de una ruta en su examen.
 */
function ramaDeLaUc({ root, ucId, marcador, commit, commitBase, patrones = PATRONES }) {
  const base = git(root, 'merge-base', commitBase, commit).trim();
  const deLaRama = cambiadosEntre(root, base, commit);
  const clase = clasificador({
    ucId, contrato: contratoEnElCommit(root, commit, marcador), globs: globsDelProyecto(root, commitBase), pruebas: pruebasDelArreglo(marcador, deLaRama), patrones,
  });
  return { base, deLaRama, clase };
}

const noPideRecibo = casaCon(PATRONES.sin_recibo);

/** Si todas las rutas son documentación o evidencias. */
export const soloDocumentacion = (rutas) => rutas.every(noPideRecibo);

/**
 * Las rutas que cambian entre el commit del recibo (`desde`) y el de la PR (`hasta`) y piden otro recibo (UC-17404):
 * las que no son documentación ni evidencias, y las del examen de la UC en cualquiera de los dos commits, estén donde
 * estén. Lanza si git no puede compararlos.
 */
export function cambiosSinRecibo({ root, ucId, marcador, desde, hasta, commitBase }) {
  const clases = [desde, hasta].map((commit) => ramaDeLaUc({ root, ucId, marcador, commit, commitBase }).clase);
  return cambiadosEntre(root, desde, hasta).filter((ruta) => !noPideRecibo(ruta) || clases.some((clase) => clase(ruta)));
}

/**
 * El examen de `commit`, la entrega de la UC, como lo quieren check_exam y el recibo de máquina (UC-17403). Sale de
 * los objetos de git, no del árbol. `sellos`: los que enseña get_uc. `enPr`: el commit es el de una PR, así que está
 * publicado. `patrones`: la regla del examen, si no es la de este fichero.
 */
export function entregaDelExamen({ root, ucId, marcador, commit, commitBase, sellos = [], enPr = false, patrones = PATRONES }) {
  const repo = nombreDelRepositorio(root);
  const { base, deLaRama, clase } = ramaDeLaUc({ root, ucId, marcador, commit, commitBase, patrones });
  // Con el sello repetido se compara con el primero: volver a sellar no esconde lo que cambió.
  const sello = sellos.find((s) => mismoRepositorio(s.repo, repo));
  const sellado = sello?.first_commit ?? sello?.commit ?? '';
  // Lo que trae main no es de la UC: cambió en la rama base desde el sello y la entrega lo tiene igual que ella.
  const baseDelSello = sellado && gitONada(root, 'merge-base', commitBase, sellado);
  const suyos = new Set(deLaRama);
  const deLaBase = baseDelSello ? cambiadosEntre(root, baseDelSello, base).filter((ruta) => clase(ruta) && !suyos.has(ruta)) : [];
  return {
    files: examenDelCommit(root, commit, clase),
    from_base: deLaBase,
    on_github: !!sellado && (enPr || publicado(root, commit)) && publicado(root, sellado) && remotoEnGitHub(root),
    rule_version: patrones.version,
  };
}

/**
 * Compara en el servidor el examen de `commit` con el sello de la UC y devuelve lo que responde check_exam. `sellos`
 * y `enPr`, como en `entregaDelExamen`. `pregunta(tool, args)`: por una conexión ya abierta; sin ella, abre la suya.
 * Lanza un Error con el porqué si no se ha podido comprobar.
 */
export async function comprobarExamen({
  root, marcador, boardId, commit, commitBase, sellos, enPr, topeMs,
  pregunta = (nombre, args) => preguntarAlTablero({ boardId, nombre, args, topeMs }),
}) {
  const ucId = marcador.uc_id;
  const respuesta = await pregunta('check_exam', {
    board_id: boardId, uc_id: ucId, repo: nombreDelRepositorio(root), commit,
    ...entregaDelExamen({ root, ucId, marcador, commit, commitBase, sellos, enPr }),
  });
  if (respuesta?.success === true) return respuesta;
  if (respuesta?.code === 'EXAM_CHECKS_NOT_READY') throw new Error('el servidor todavía no compara exámenes');
  const porque = respuesta?.success === false && (respuesta.error || respuesta.code);
  throw new Error(porque ? `el servidor responde «${porque}»` : 'el servidor todavía no admite la comprobación');
}

const CAMBIOS = { modified: 'cambiado', deleted: 'borrado', added: 'añadido' };
const MARCAS = {
  tardío: ({ seal }) => `ya había código en la rama al sellar${seal?.code_files?.length ? ` (${enumerar(seal.code_files, seal.code_files_total)})` : ''}`,
  repetido: ({ seal }) => `se volvió a sellar${seal?.reason ? ` («${seal.reason}»)` : ''}`,
  caducado: ({ changed_criteria: criterios = [] }) => `los criterios cambiaron después${criterios.length ? ` (${criterios.map((c) => c.id).join(', ')})` : ''}`,
  ausente: () => 'el examen no se selló',
};

/** En qué cambió el examen, en una frase: los ficheros y lo que le pasa al sello. */
export function motivoDelCambio(respuesta) {
  const { files = [], marks = [], files_total: total = files.length, rule_changed: regla } = respuesta;
  const partes = marks.map((marca) => `sello ${marca}: ${MARCAS[marca]?.(respuesta) ?? ''}`);
  if (total) {
    partes.unshift(`el examen cambió después de sellarlo: ${total} ${total === 1 ? 'fichero' : 'ficheros'}: ${enumerar(files.map((f) => `${f.path} (${CAMBIOS[f.change] ?? f.change})`), total)}`);
  }
  const aviso = regla ? ` SpecBox cambió la regla del examen entre el sello y la entrega (${regla.sealed} → ${regla.delivered}): parte de la lista puede venir de ahí.` : '';
  return `${partes.join('; ')}.${aviso}`;
}

async function comprobar({ root, commit: pedido = 'HEAD', json, ...opciones }) {
  const commit = gitONada(root, 'rev-parse', '--verify', '--quiet', `${pedido}^{commit}`);
  if (!commit) return decir(2, `«${pedido}» no es un commit de este repositorio.`);
  const datos = datosDeLaOrden({ root, commit, ...opciones });
  if (datos.texto) return decir(datos.salida, datos.texto);
  const { ucId, marcador, boardId, commitBase } = datos;
  if (git(root, 'merge-base', commitBase, commit).trim() === commit) {
    return decir(2, `${ucId}: no hay entrega que comprobar, el commit ${commit.slice(0, 7)} ya está en la rama base.`);
  }
  let r;
  try {
    const uc = await preguntarAlTablero({ boardId, nombre: 'get_uc', args: { board_id: boardId, uc_id: ucId } });
    if (!Array.isArray(uc?.acceptance_criteria)) throw new Error(`el servidor responde «${uc?.error || uc?.code || 'sin datos de la UC'}»`);
    r = await comprobarExamen({ root, marcador, boardId, commit, commitBase, sellos: uc.exam_seals });
  } catch (e) {
    return decir(1, `${ucId}: no se ha podido comprobar si el examen cambió: ${e.message}. Repite la orden antes de pedir la aceptación.`);
  }
  if (json) {
    process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
    return 0;
  }
  if (r.status === 'off') return decir(0, `${ucId}: el examen no se comprueba, la medida sealed_exam está en «off».`);
  if (r.status === 'unchanged') return decir(0, `${ucId}: el examen es el que se selló.`);
  const sigue = {
    seen: 'Una persona ya aceptó la UC viendo estos cambios.',
    unseen: 'La UC se aceptó sin ver estos cambios: una persona tiene que aceptarla otra vez en el panel.',
  }[r.acceptance] ?? 'Una persona lo verá en el acta de la UC, en el panel, antes de aceptarla.';
  return decir(0, `${ucId}: ${motivoDelCambio(r)}\n${sigue}`);
}

const ORDENES = { sellar, comprobar };

async function main(argv) {
  let orden;
  let opciones;
  try {
    ({ positionals: orden, values: opciones } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        uc: { type: 'string' }, motivo: { type: 'string' }, commit: { type: 'string' }, base: { type: 'string' }, board: { type: 'string' }, json: { type: 'boolean' },
      },
    }));
  } catch {
    orden = [];
  }
  const [nombre] = orden;
  if (orden.length !== 1 || !Object.hasOwn(ORDENES, nombre)) {
    process.stderr.write(`${USO}\n`);
    return 2;
  }
  const root = gitTopOf(process.cwd());
  if (!root) {
    process.stderr.write('Aquí no hay un repositorio de git: lanza la orden dentro del proyecto.\n');
    return 2;
  }
  const { uc, ...resto } = opciones;
  try {
    return await ORDENES[nombre]({ root, ucId: uc?.trim(), ...resto });
  } catch (e) {
    const que = nombre === 'sellar' ? 'El examen queda sin sellar' : 'No se ha podido comprobar el examen';
    return decir(1, `${que}: ${String(e.message).split('\n')[0]}. Repite la orden.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
