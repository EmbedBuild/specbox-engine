#!/usr/bin/env node
/**
 * lib/examen.mjs — sella el examen de una UC antes de programarla (US-173 · UC-17302).
 *
 * El examen son los ficheros con los que se comprueba la UC: sus pruebas, los pasos compartidos, el contrato,
 * el CI local, la configuración de las pruebas y las guardas (lib/examen-patrones.mjs), más los globs de
 * `exam.globs` del proyecto. La orden toma la huella de cada uno en el último commit (su id de git) y la manda
 * al servidor, que la guarda con quién y cuándo. Así se ve si el examen cambia después.
 *
 *   node .claude/hooks/lib/examen.mjs sellar [--uc UC-XXXX] [--motivo "…"] [--base <rama>] [--board <tablero>] [--json]
 *
 * Solo salen rutas, huellas, identificadores y el motivo; nunca el contenido de un fichero.
 *
 * Salidas: 0, sellado, sin cambios o tablero que no es native. 2, algo que arregla quien la lanza: examen sin
 * confirmar en git, sin rama base, sin motivo, sin UC o un dato que no vale. 1, no se pudo sellar: sin
 * credencial, o el servidor no responde o aún no lo admite.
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

const USO = 'Uso: node .claude/hooks/lib/examen.mjs sellar --uc UC-XXXX [--motivo "…"] [--base <rama>] [--board <tablero>] [--json]';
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
const esGuarda = casaCon(PATRONES.guardas);
const esCiLocal = casaCon(PATRONES.ci_local);
const esConfiguracion = casaCon(PATRONES.configuracion_de_pruebas);
/** Una carpeta de pasos o utilidades dentro de una de pruebas: src/utils/fecha.test.ts no comparte nada. */
const EN_CARPETA_COMPARTIDA = new RegExp(
  `(^|/)(tests?|e2e|__tests__|spec|integration_test)/(.+/)?(${PATRONES.carpetas_compartidas.join('|')})/`, 'i',
);

const esPasoCompartido = (ruta) => isTestPath(ruta) && !CON_ID_DE_UC.test(ruta)
  && (ACCEPTANCE_PATH.test(ruta) || EN_CARPETA_COMPARTIDA.test(ruta));

/**
 * La función que dice la clase de una ruta en el examen de `ucId`, o null si no es del examen. `pruebas`: las
 * que son de la UC aunque su ruta no lleve el id (las de un arreglo con /fix).
 */
export function clasificador({ ucId, contrato, globs = [], pruebas = [] }) {
  const esDelProyecto = casaCon(globs);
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
const gitONada = (root, ...args) => {
  try {
    return git(root, ...args).trim();
  } catch {
    return '';
  }
};
const trozos = (texto) => texto.split('\0').filter(Boolean);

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
function commitDeLaBase(root, base) {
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

/** «owner/nombre» del remoto o, si no tiene o es una carpeta, el nombre de la raíz. Nunca una ruta del equipo. */
function nombreDelRepositorio(root) {
  const url = gitONada(root, 'remote', 'get-url', 'origin');
  const remoto = /^(?!file:)(?:[a-z][a-z0-9+.-]*:\/\/[^/]+\/|[^/\\:]{2,}:)(.+)$/i.exec(url)?.[1] ?? '';
  const partes = remoto.replace(/\/+$/, '').replace(/\.git$/, '').split('/').filter(Boolean);
  return partes.length >= 2 ? partes.slice(-2).join('/') : basename(root);
}

function enumerar(rutas, total = rutas.length) {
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

async function sellar({ root, ucId, motivo, base, board, json }) {
  const decir = (salida, texto) => {
    (salida ? process.stderr : process.stdout).write(`${texto}\n`);
    return salida;
  };
  const sinSellar = (porque) => decir(1, `${ucId} queda sin sellar: ${porque}. Repite la orden antes de escribir código.`);

  const marcador = readJsonFile(join(root, '.quality/active_uc.json')) || {};
  ucId = ucId || marcador.uc_id;
  if (!ucId) return decir(2, 'Falta la UC: pasa --uc UC-XXXX o arranca la UC con start_uc.');
  if (!UC_ID.test(ucId)) return decir(2, `«${ucId}» no es el id de una UC.`);
  const config = getProjectConfig(root);
  if ((marcador.reservation?.backend || config.backendType) !== 'native') {
    return decir(0, 'No se sella: solo los tableros native guardan el sello del examen.');
  }
  const boardId = board || marcador.board_id || config.boardId;
  if (!boardId) return decir(2, 'Falta el tablero: pasa --board <tablero>.');

  const commitBase = commitDeLaBase(root, base);
  const antecesor = commitBase && gitONada(root, 'merge-base', commitBase, 'HEAD');
  if (!antecesor) {
    return decir(2, `No se ha sellado: ${base ? `la rama base ${base} no existe o no tiene` : 'no hay una rama base con'} commits en común. Di cuál es con --base <rama>.`);
  }

  const suMarcador = String(marcador.uc_id).toUpperCase() === ucId.toUpperCase() ? marcador : { uc_id: ucId };
  const contrato = (findContract(root, suMarcador) ?? expectedContractPath(suMarcador)).split(sep).join('/');
  const commit = git(root, 'rev-parse', 'HEAD').trim();
  const cambiados = trozos(git(root, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames')).map((l) => l.slice(3));
  const deLaRama = [...new Set([...trozos(git(root, 'diff', '--name-only', '-z', '--no-renames', antecesor, commit)), ...cambiados])].sort();
  // Un arreglo con /fix deja su prueba donde toque, con el nombre que toque: es la que ha cambiado en su rama.
  const pruebas = suMarcador.no_prd_reason ? deLaRama.filter(isTestPath) : [];
  const clase = clasificador({ ucId, contrato, globs: globsDelProyecto(root, commitBase), pruebas });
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

  const url = process.env.SPECBOX_MCP_URL || URL_POR_DEFECTO;
  const cabeceras = await cabecerasDelDispositivo({ ...process.env, CLAUDE_CODE_MCP_SERVER_URL: url });
  if (!cabeceras.Authorization) return sinSellar('este equipo no tiene credencial de SpecBox (specbox login)');
  let respuesta;
  try {
    respuesta = await llamarTool({
      url, cabeceras, nombre: 'seal_exam', tablero: boardId, topeMs: TOPE_MS,
      args: {
        board_id: boardId, uc_id: ucId, repo: nombreDelRepositorio(root), commit, rule_version: PATRONES.version,
        files, code_files: codigo, ...(motivo ? { reason: motivo } : {}),
      },
    });
  } catch (e) {
    return sinSellar(`el servidor no ha respondido bien (${e.message})`);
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

async function main(argv) {
  let orden;
  let opciones;
  try {
    ({ positionals: orden, values: opciones } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        uc: { type: 'string' }, motivo: { type: 'string' }, base: { type: 'string' }, board: { type: 'string' }, json: { type: 'boolean' },
      },
    }));
  } catch {
    orden = [];
  }
  if (orden.length !== 1 || orden[0] !== 'sellar') {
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
    return await sellar({ root, ucId: uc?.trim(), ...resto });
  } catch (e) {
    process.stderr.write(`El examen queda sin sellar: ${String(e.message).split('\n')[0]}. Repite la orden antes de escribir código.\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
