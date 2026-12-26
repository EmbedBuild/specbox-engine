/**
 * `specbox recibo`: el resultado del CI de una UC, firmado por un equipo y no contado por el agente (US-174).
 *
 *   alta      crea la clave con la que este equipo firma en el proyecto, la guarda en el almacén del sistema y registra
 *             la pública en el servidor (UC-17401). La autoriza una persona en el panel: desde la terminal no se puede.
 *   UC-XXX    repite el CI entero en una copia limpia del commit, firma el resultado de cada criterio y lo envía
 *             (UC-17403). Salidas: 0, en verde y enviado; 1, en rojo o cortado sin terminar; 2, falta algo y no se ha
 *             copiado nada; 3, firmado pero sin enviar; 130 y 143, parado con Ctrl+C o SIGTERM.
 *   enviar    manda los recibos guardados que no llegaron.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { setTimeout as pausa } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { accountFor } from "./config.mjs";
import { hostLabel } from "./device.mjs";
import { callTool, inferBackend, resolveBase, resolveBoard } from "./drift.mjs";
import { packageVersion } from "./install.mjs";
import { claveDelEquipo, firmar, huella, huellaCorta } from "./recibo-clave.mjs";
import { baseDelCi, ciConDocker, correrCi, crearGit, enCopiaLimpia, entornoLimpio, resultadoDelCi } from "./recibo-copia.mjs";
import { leerInformes, resultadosDeLosCriterios } from "./recibo-informes.mjs";
import { KeyStoreError } from "./store.mjs";

const RECIBOS = ".quality/recibos";
const TURNO = { topeMs: 30 * 60_000, cadaMs: 5000 };
const SENALES = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
const EN_PANTALLA = 10;

/** Algo que arregla quien lanza la orden, dicho antes de copiar nada. */
class Falta extends Error {}

/**
 * Ejecuta la orden y devuelve el código de salida. `opts`: {action, nombre, base, root, mcpUrl}. `deps`: `print`,
 * `printErr`, `t` (los textos), `env`, `home`, `fetchImpl`, `headersFor`, `host`, `almacen` (`createKeyStore`), `turno`
 * y `salidaCi` (dónde escribe el CI; por defecto, en la terminal).
 */
export async function runRecibo(opts, deps) {
  const accion = opts.action ?? "";
  try {
    if (accion === "alta") return await alta(opts, deps);
    if (accion === "enviar") return await enviarPendientes(opts, deps);
    const uc = /^UC-(\d+[a-z]?)$/i.exec(accion);
    if (uc) return await repetirCi({ ...opts, ucId: `UC-${uc[1].toLowerCase()}` }, deps);
  } catch (err) {
    if (!(err instanceof Falta)) throw err;
    deps.printErr(err.message);
    return accion === "alta" ? 1 : 2;
  }
  deps.printErr(deps.t.uso);
  return 1;
}

/** `tool(nombre, args)` del servidor, en ese tablero y con la credencial de este equipo. */
async function conectar({ mcpUrl }, { t, env, headersFor, fetchImpl }) {
  let headers = {};
  try {
    headers = await headersFor({ env: { ...env, CLAUDE_CODE_MCP_SERVER_URL: mcpUrl } });
  } catch {
    // sin credencial
  }
  if (!headers.Authorization) throw new Falta(t.sinCredencial);
  return (name, args) => callTool({ url: mcpUrl, headers, name, args, fetchImpl, board: args.board_id, clientName: "specbox-recibo" });
}

function tableroNative(root, t) {
  const board = resolveBoard(root);
  if (!board.boardId || (board.backendType || inferBackend(board)) !== "native") throw new Falta(t.sinTablero);
  return board.boardId;
}

/** Una clave por proyecto: revocarla en uno no obliga a autorizar otra vez en los demás. El tablero sale de un fichero
 * del repositorio y acaba en una orden de `security -i`: codificado, no puede cerrar sus comillas. */
const cuentaDe = (mcpUrl, boardId) => `${accountFor(mcpUrl)}#${encodeURIComponent(boardId)}`;

/** Registra la clave, que no cambia nada si ya lo estaba, y devuelve el estado del equipo en el proyecto. */
async function registrar(tool, { boardId, clave, nombre, t }) {
  const r = await tool("register_verifier", { board_id: boardId, public_key: clave.public_key, name: nombre });
  if (!r.success) throw Object.assign(new Error(r.error ?? r.code ?? "?"), { code: r.code });
  if (r.verifier?.fingerprint !== huella(clave.public_key)) throw new Error(t.otraHuella);
  return { ...r.verifier, corta: huellaCorta(r.verifier.fingerprint), enlace: r.authorize_url };
}

/** El porqué de un fallo. Un servidor anterior no tiene la tool; uno a medio actualizar no tiene aún sus tablas. */
const porque = (err, t) => (err.code === "RECEIPTS_NOT_READY" || err.message.startsWith("Unknown tool") ? t.noAdmitido : err.message);

async function alta(opts, deps) {
  const { print, t, almacen } = deps;
  const nombre = opts.nombre || (deps.host ?? hostLabel());
  let boardId;
  let tool;
  // El tablero y la credencial, antes que la clave: sin ellos quedaría una que no sirve para nada.
  try {
    boardId = tableroNative(opts.root, t);
    tool = await conectar(opts, deps);
  } catch (err) {
    throw err instanceof Falta ? new Falta(`${err.message} ${t.sinCrearClave}`) : err;
  }
  const cuenta = cuentaDe(opts.mcpUrl, boardId);
  try {
    let equipo = await registrar(tool, { boardId, clave: claveDelEquipo({ almacen, cuenta }), nombre, t });
    if (equipo.state === "revoked") {
      print(t.revocado(equipo.corta));
      equipo = await registrar(tool, { boardId, clave: claveDelEquipo({ almacen, cuenta, nueva: true }), nombre, t });
    }
    if (equipo.state === "authorized") print(t.autorizado(equipo.name, equipo.corta));
    else if (equipo.state === "pending") print(t.pendiente(equipo.name, equipo.corta, equipo.enlace));
    else throw new Error(t.estadoDesconocido(equipo.state));
    return 0;
  } catch (err) {
    throw new Falta(err instanceof KeyStoreError ? t.sinLlavero(almacen.kind) : t.fallo(porque(err, t)));
  }
}

// ── El recibo de una UC (UC-17403) ─────────────────────────────────────────────────────────────────────

/** Los hooks que lleva la CLI o, en el repositorio del engine, los suyos: los del paquete solo se generan al publicar. */
function moduloDeLosHooks(nombre) {
  const cli = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const delEngine = existsSync(join(cli, "../../ENGINE_VERSION.yaml"));
  return import(pathToFileURL(join(cli, delEngine ? "../../.claude/hooks/lib" : "hooks/lib", nombre)).href);
}

/** La regla del examen de la rama base, leída como dato: nunca se ejecuta código del proyecto. undefined si no vale. */
function reglaDelExamen(texto) {
  const listas = ["configuracion_de_pruebas", "ci_local", "carpetas_compartidas", "guardas"];
  try {
    const regla = JSON.parse(/^export (?:default|const \w+ =)\s*(\{[\s\S]*\})/m.exec(texto)[1]);
    const vale = /^[\w.-]{1,64}$/.test(regla.version) && listas.every((l) => Array.isArray(regla[l]) && regla[l].every((x) => typeof x === "string"));
    return vale ? regla : undefined;
  } catch {
    return undefined;
  }
}

const leerJson = (ruta) => {
  try {
    return JSON.parse(readFileSync(ruta, "utf8"));
  } catch {
    return null;
  }
};
const textos = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : []);

/** Todo lo que hace falta saber antes de copiar nada, de lo barato a lo caro. Lanza `Falta` con lo que hay que arreglar. */
async function preparar({ root, ucId, base: pedida, nombre, mcpUrl }, deps) {
  const { t, almacen } = deps;
  const git = crearGit(entornoLimpio(deps.env));
  const oNada = (...args) => git(...args).catch(() => "");
  const boardId = tableroNative(root, t);
  const tool = await conectar({ mcpUrl }, deps);

  const commit = await oNada(root, "rev-parse", "--verify", "--quiet", "HEAD^{commit}");
  if (!commit) throw new Falta(t.sinCommit);
  const ciLocal = await oNada(root, "show", `${commit}:scripts/ci-local.sh`);
  if (!ciLocal || !(await oNada(root, "show", `${commit}:scripts/ci-local/lib.sh`))) throw new Falta(t.sinCi);
  // La base es la rama principal publicada: con otra, un examen cambiado parecería venir de ella. --base es para el
  // repositorio que no tiene main ni master en origin, y tampoco vale una que ya lleve este commit.
  const enOrigin = (rama) => `refs/remotes/origin/${rama}`;
  let principal;
  for (const rama of ["main", "master"]) {
    if (!principal && (await oNada(root, "rev-parse", "--verify", "--quiet", `${enOrigin(rama)}^{commit}`))) principal = rama;
  }
  const otra = pedida?.replace(/^origin\//, "");
  if (principal && otra && otra !== principal) throw new Falta(t.baseNoPrincipal(principal));
  const sinRemoto = !(await oNada(root, "remote")).split("\n").includes("origin");
  const base = principal || otra ? enOrigin(principal ?? otra) : sinRemoto ? resolveBase(root) : "";
  const comun = base && (await oNada(root, "merge-base", base, commit));
  if (!comun) throw new Falta(t.sinBase(pedida));
  if (pedida && comun === commit) throw new Falta(t.baseConElCommit(pedida));

  // Los ajustes, de la rama base: una rama no cambia su propio recibo.
  let ajustes = {};
  try {
    ajustes = JSON.parse(await oNada(root, "show", `${base}:.claude/settings.json`)).specbox?.receipt ?? {};
  } catch {
    // sin ajustes
  }
  const globs = textos(ajustes.reports);
  const fuera = globs.find((g) => isAbsolute(g) || g.split("/").includes(".."));
  if (fuera) throw new Falta(t.informeFuera(fuera));
  // El nombre, con la misma función que el sello del examen: el servidor compara los dos.
  const { entregaDelExamen, nombreDelRepositorio } = await moduloDeLosHooks("examen.mjs");
  const repositorio = async (raiz) => ({
    raiz, repo: nombreDelRepositorio(raiz), url: await oNada(raiz, "config", "--get", "remote.origin.url"),
    rama: await oNada(raiz, "symbolic-ref", "--short", "-q", "HEAD"), commit: await oNada(raiz, "rev-parse", "--verify", "--quiet", "HEAD^{commit}"),
  });
  const proyecto = await repositorio(root);
  if (!/^[\w.-]+(\/[\w.-]+)?$/.test(proyecto.repo)) throw new Falta(t.sinNombre(proyecto.repo));
  const vecinos = [];
  for (const ruta of textos(ajustes.neighbors)) {
    const raiz = resolve(root, ruta);
    if (raiz === root || vecinos.some((v) => v.raiz === raiz)) continue;
    const cima = await oNada(raiz, "rev-parse", "--show-toplevel");
    const vecino = cima && realpathSync(cima) === realpathSync(raiz) && (await repositorio(raiz));
    if (!vecino?.commit) throw new Falta(t.sinVecino(ruta));
    vecinos.push(vecino);
  }

  let clave;
  try {
    clave = almacen.read(cuentaDe(mcpUrl, boardId));
  } catch (err) {
    throw err instanceof KeyStoreError ? new Falta(t.llaveroCerrado(almacen.kind)) : err;
  }
  if (!clave) throw new Falta(t.sinClave);
  const preguntar = (pregunta) => pregunta.catch((err) => {
    throw new Falta(t.sinServidor(porque(err, t)));
  });
  const equipo = await preguntar(registrar(tool, { boardId, clave, nombre: nombre || (deps.host ?? hostLabel()), t }));
  if (equipo.state === "pending") throw new Falta(t.pendiente(equipo.name, equipo.corta, equipo.enlace));
  if (equipo.state !== "authorized") throw new Falta(t.sinAutorizar(equipo.corta));
  const uc = await preguntar(tool("get_uc", { board_id: boardId, uc_id: ucId }));
  if (!Array.isArray(uc.acceptance_criteria)) throw new Falta(t.sinUc(ucId, uc.error ?? uc.code ?? "?"));
  if (!uc.acceptance_criteria.every((c) => /^[0-9a-f]{64}$/.test(c.text_hash))) throw new Falta(t.servidorAnterior);

  const activa = leerJson(join(root, ".quality/active_uc.json"));
  const exam = entregaDelExamen({
    root, ucId, marcador: String(activa?.uc_id).toLowerCase() === ucId.toLowerCase() ? activa : { uc_id: ucId }, commit, commitBase: base, sellos: uc.exam_seals ?? [],
    patrones: reglaDelExamen(await oNada(root, "show", `${base}:.claude/hooks/lib/examen-patrones.mjs`)),
  });
  const sinConfirmar = (await git(root, "status", "--porcelain", "-z", "--no-renames")).split("\0").filter(Boolean).map((l) => l.slice(3));
  const enGit = new Set((await git(root, "ls-tree", "-r", "-z", "--name-only", commit)).split("\0"));
  const conDocker = /^[^#\n]*\bCI_DOCKER=["']?[ \t]*[^\s"';#]/m.test(ciLocal);
  return {
    boardId, tool, clave, commit, exam, globs, enGit, sinConfirmar, conDocker, vecinos, proyecto, criterios: uc.acceptance_criteria,
  };
}

/** Espera a que ningún otro CI de este equipo use Docker: dos a la vez se quitan memoria y dan rojos falsos. */
async function esperarTurno({ print, t, env, turno: { topeMs, cadaMs } = TURNO }) {
  const tope = Date.now() + topeMs;
  let dicho;
  for (let otro = ciConDocker(baseDelCi(env)); otro; otro = ciConDocker(baseDelCi(env))) {
    if (Date.now() >= tope) throw new Falta(t.turnoAgotado(otro.nombre, Math.round(topeMs / 60_000)));
    if (dicho !== otro.nombre) print(t.esperando(otro.nombre));
    dicho = otro.nombre;
    await pausa(cadaMs);
  }
}

/** Llama a `hacer(signal)` con Ctrl+C y SIGTERM atendidos. Devuelve {codigo} si se paró, o {pasada}. */
async function parandoConSenales(hacer) {
  const control = new AbortController();
  let codigo = 0;
  const manejadores = Object.entries(SENALES).map(([senal, salida]) => [senal, () => {
    codigo ||= salida;
    control.abort();
  }]);
  for (const [senal, manejador] of manejadores) process.on(senal, manejador);
  try {
    const pasada = await hacer(control.signal);
    return codigo ? { codigo } : { pasada };
  } catch (err) {
    if (codigo) return { codigo };
    throw err;
  } finally {
    for (const [senal, manejador] of manejadores) process.off(senal, manejador);
  }
}

async function repetirCi(opts, deps) {
  const { root, ucId } = opts;
  const { print, printErr, t } = deps;
  const plan = await preparar(opts, deps);
  const { commit, vecinos, proyecto } = plan;
  if (plan.sinConfirmar.length) print(t.sinConfirmar(plan.sinConfirmar.slice(0, EN_PANTALLA), Math.max(0, plan.sinConfirmar.length - EN_PANTALLA)));
  if (plan.conDocker) await esperarTurno(deps);

  const empezo = Date.now();
  const estado = join(baseDelCi(deps.env), `${basename(root)}-recibo`);
  const limpio = entornoLimpio(deps.env);
  print(t.copiando(ucId, commit.slice(0, 7)));
  for (const v of vecinos) print(t.vecino(basename(v.raiz), v.rama, v.commit.slice(0, 7)));
  let fin;
  try {
    fin = await parandoConSenales((signal) => {
      const git = crearGit(limpio, signal);
      const sinBorrar = (carpeta) => printErr(t.sinBorrar(carpeta));
      return enCopiaLimpia({ proyecto, vecinos, env: deps.env, git, sinBorrar }, async (carpeta) => {
        const env = { ...limpio, CI_LOCAL_LOGS: estado, SPECBOX_RECIBO_ORIGEN: root };
        const codigo = await correrCi(carpeta, { env, signal, salida: deps.salidaCi ?? "inherit" });
        const ci = resultadoDelCi(estado, { carpeta, commit, codigo });
        // Después del CI: la librería borra su carpeta de estado al arrancar.
        if (ci.suyo) writeFileSync(join(estado, "origen"), `${root}\n`);
        const segundos = Math.round((Date.now() - empezo) / 100) / 10;
        return { ...ci, segundos, informes: ci.result ? await leerInformes({ estado, carpeta, globs: plan.globs, enGit: plan.enGit, git }) : [] };
      });
    });
  } catch (err) {
    printErr(t.sinPasada(String(err.stderr || err.message).trim().split("\n").at(-1)));
    return 1;
  }
  if (fin.codigo) {
    printErr(t.parado);
    return fin.codigo;
  }
  const { result, blocks, segundos, informes } = fin.pasada;
  if (!result) {
    printErr(t.ciCortado(estado));
    return 1;
  }

  const { criteria, ilegibles } = resultadosDeLosCriterios({ ucId, criterios: plan.criterios, informes });
  for (const ruta of ilegibles) printErr(t.informeIlegible(basename(ruta)));
  const fingerprint = huella(plan.clave.public_key);
  const receipt = JSON.stringify({
    format: 1, board_id: plan.boardId, uc_id: ucId, repo: proyecto.repo, commit, verifier: fingerprint,
    started_at: new Date(empezo).toISOString(), duration_s: segundos, version: packageVersion(), result, blocks, criteria, exam: plan.exam,
    neighbors: vecinos.map((v) => ({
      name: basename(v.raiz), repo: v.repo.includes("/") ? v.repo : null, commit: v.commit, branch: v.rama || null,
    })),
  });
  const fichero = guardar({ root, home: deps.home, boardId: plan.boardId, nombre: `${ucId}-${commit.slice(0, 12)}.json` }, {
    receipt, signature: firmar(plan.clave, receipt), fingerprint, public_key: plan.clave.public_key, sent_at: null,
  });

  for (const c of criteria) print(t.criterio(c));
  const fallos = blocks.filter((b) => b.state === "fallo").map((b) => b.name);
  if (result === "red") printErr(t.enRojo(fallos, estado));
  print(t.resumen(ucId, result, commit.slice(0, 7), segundos));
  let enviado = false;
  try {
    enviado = await enviar(plan.tool, fichero, deps);
  } catch (err) {
    printErr(t.sinEnviar(porque(err, t)));
  }
  if (result === "red") return 1;
  return enviado ? 0 : 3;
}

const escribirJson = (ruta, dato) => writeFileSync(ruta, `${JSON.stringify(dato, null, 2)}\n`);

/** Guarda el recibo antes de enviarlo, y la clave pública de este equipo: ci-local-pr-guard comprueba uno con la otra. */
function guardar({ root, home, boardId, nombre }, recibo) {
  const carpeta = join(root, RECIBOS);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, ".gitignore"), "*\n");
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const publicas = join(home, "verificadores.json");
  escribirJson(publicas, { ...leerJson(publicas), [boardId]: recibo.public_key });
  escribirJson(join(carpeta, nombre), recibo);
  return join(carpeta, nombre);
}

/**
 * Envía un recibo guardado y apunta la hora. false, con su motivo dicho, si el servidor lo rechaza; lanza si no
 * responde. Si lo que no vale es el propio recibo, queda apuntado y no se vuelve a mandar: la respuesta sería la misma.
 */
async function enviar(tool, fichero, { print, printErr, t }) {
  const guardado = leerJson(fichero);
  const { board_id, uc_id, repo, commit } = JSON.parse(guardado.receipt);
  const { receipt, signature, fingerprint } = guardado;
  const r = await tool("submit_receipt", { board_id, uc_id, repo, receipt, signature, fingerprint });
  if (!r.success) {
    printErr(t.rechazado(uc_id, commit.slice(0, 7), r.error ?? "?", r.code ?? "?"));
    if (/^(RECEIPT|SIGNATURE)_/.test(r.code)) escribirJson(fichero, { ...guardado, rejected: r.code });
    return false;
  }
  escribirJson(fichero, { ...guardado, sent_at: new Date().toISOString() });
  print(t.enviado(uc_id, commit.slice(0, 7)));
  return true;
}

async function enviarPendientes(opts, deps) {
  const { print, printErr, t } = deps;
  const carpeta = join(opts.root, RECIBOS);
  const empezo = (fichero) => {
    const guardado = leerJson(fichero);
    return guardado && !guardado.sent_at && !guardado.rejected ? JSON.parse(guardado.receipt).started_at : null;
  };
  // Del más antiguo al más nuevo: el servidor no guarda uno anterior al último que tiene.
  const pendientes = (existsSync(carpeta) ? readdirSync(carpeta) : []).filter((f) => f.endsWith(".json")).map((f) => join(carpeta, f))
    .map((f) => [empezo(f), f]).filter(([cuando]) => cuando).sort().map(([, f]) => f);
  if (!pendientes.length) {
    print(t.nadaPendiente);
    return 0;
  }
  const tool = await conectar(opts, deps);
  let todos = true;
  try {
    for (const f of pendientes) todos = (await enviar(tool, f, deps)) && todos;
  } catch (err) {
    printErr(t.sinEnviar(porque(err, t)));
    return 3;
  }
  return todos ? 0 : 3;
}
