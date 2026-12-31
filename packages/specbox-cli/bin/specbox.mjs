#!/usr/bin/env node
/**
 * `specbox` — conectar un ordenador a SpecBox sin copiar tokens (UC-3904).
 *
 *   specbox login    código de un solo uso → token al almacén seguro →
 *                    ayudante en ~/.specbox/bin → Claude Code lo usa solo
 *   specbox status   con qué cuenta y dispositivo, caducidad, si sigue valiendo
 *   specbox logout   desconecta el dispositivo y borra la credencial local
 *   specbox hooks [status|update]   los hooks del proyecto frente a los publicados;
 *                    update no pisa los retocados (UC-11201); --global quita los registros
 *                    de SpecBox de ~/.claude/settings.json, con copia (UC-14805)
 *   specbox drift    la puerta de desviación del CI local (UC-12602): cada fichero de la
 *                    rama con su UC o «sin UC», y las dependencias que el plan no declara
 *   specbox recibo alta [--nombre <equipo>]   crea la clave con la que este equipo firma sus recibos en el
 *                    proyecto, la guarda en el llavero y pide permiso: la autoriza una persona en el panel (UC-17401)
 *   specbox recibo UC-XXXXX [--base <rama>]   repite el CI entero de la UC en una copia limpia del commit, firma el
 *                    resultado de cada criterio y lo envía (UC-17403); «specbox recibo enviar» manda los que no llegaron
 *   specbox bloque pagina|accesos|aprobado|estado|siguiente <bloque>   la página con la que una persona aprueba un bloque
 *                    de casos con un solo sí, los accesos que necesita (UC-17802), el sí apuntado en los planes y en
 *                    ella, cómo está cada caso (UC-17801) y cuál puede arrancar ya (UC-17802)
 *   specbox ritmo    el ritmo por semana, leído de los registros de esta máquina (UC-15001):
 *                    UC entregadas, llamadas y subagentes por UC y contexto medio; sin red. UC-15801:
 *                    bloqueos de cada hook, compactaciones, contexto de hooks y lecturas de código
 *                    (`specbox ritmo --help`)
 *   specbox e2e [estado|instalar|actualizar]   los sensores de pantalla en la e2e del proyecto
 *                    (UC-14801), con las reglas de los hooks: no pisa los retocados
 *   specbox e2e afectadas --uc UC-XXXXX   solo las pruebas e2e de la UC y de lo cambiado (UC-14804)
 *   specbox phpunit afectadas --uc UC-XXXXX   solo las pruebas de PHPUnit de la UC y de lo cambiado, con la
 *                    cobertura por prueba de la última batería con pcov (UC-15401)
 *   specbox actualizar [--comprobar] [--json] [--satelites|--todos] [--rama]   pone SpecBox al día y dice
 *                    de qué versión a cuál y qué ha hecho (US-160): copia del engine, skills, CLI, extensión
 *                    y el proyecto, el orquestador y sus satélites o todos los de la máquina
 *   specbox mutar [--base <rama>]   muta solo el código que cambia la rama y dice qué mutantes
 *                    sobreviven en las líneas cambiadas (UC-14802): Stryker para TS/JS, mutmut para Python,
 *                    Infection para PHP (UC-15302, PHP en SPECBOX_PHP si va en Docker); el código de un
 *                    lenguaje sin mutador queda «sin comprobar» (UC-15301)
 *
 * Todo se puede inyectar (`run`) para las pruebas.
 */
import { execFileSync, spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runBloque } from "../lib/bloque.mjs";
import { claudeUsesHelper, configureClaudeCode, helperCommand, stableNodePath } from "../lib/claude.mjs";
import { CLIENT, HOW_TO_CONNECT_URL, accountFor, resolveConfig, specboxHome } from "../lib/config.mjs";
import { deviceId, hostLabel } from "../lib/device.mjs";
import { runDrift } from "../lib/drift.mjs";
import { loadPackagedE2e, runE2e } from "../lib/e2e.mjs";
import { runAfectadas } from "../lib/e2e-afectadas.mjs";
import { runMutar } from "../lib/mutar.mjs";
import { runPhpunitAfectadas } from "../lib/phpunit-afectadas.mjs";
import { runActualizar } from "../lib/actualizar.mjs";
import { cleanGlobal, globalSettingsPath, globalStatus, hooksStatus, loadPackaged, updateHooks } from "../lib/hooks.mjs";
import { installHelper, packageVersion } from "../lib/install.mjs";
import { readStdinJson, runInternal } from "../lib/internal.mjs";
import { LoginError, deviceLogin } from "../lib/login.mjs";
import { messages, pickLang } from "../lib/messages.mjs";
import { runRecibo } from "../lib/recibo.mjs";
import { runRitmo } from "../lib/ritmo.mjs";
import { createKeyStore, createStore, runCommand } from "../lib/store.mjs";

export function parseArgs(argv) {
  const opts = {
    command: null, server: null, cloud: null, browser: true, args: [], project: null, overwrite: [],
    base: null, json: false, summary: null,
    dir: null, workers: null, weeks: null, since: null, until: null, projectName: null,
    uc: null, listOnly: false, coverage: null, menos: [], cambio: [],
    comprobar: false, satelites: false, todos: false, rama: false, desdeExtension: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--server") opts.server = argv[(i += 1)];
    else if (arg === "--cloud") opts.cloud = argv[(i += 1)];
    else if (arg === "--no-browser") opts.browser = false;
    else if (arg === "--project") opts.project = argv[(i += 1)];
    else if (arg === "--base") opts.base = argv[(i += 1)];
    else if (arg === "--summary") opts.summary = argv[(i += 1)];
    else if (arg === "--json") opts.json = true;
    else if (arg === "--global") opts.global = true;
    else if (arg === "--comprobar" || arg === "--check") opts.comprobar = true;
    else if (arg === "--satelites" || arg === "--satellites") opts.satelites = true;
    else if (arg === "--todos" || arg === "--all") opts.todos = true;
    else if (arg === "--rama" || arg === "--branch") opts.rama = true;
    else if (arg === "--desde-extension" || arg === "--from-extension") opts.desdeExtension = true;
    else if (arg === "--dir") opts.dir = argv[(i += 1)];
    else if (arg === "--uc") opts.uc = String(argv[(i += 1)] ?? "").toUpperCase() || null;
    else if (arg === "--listar" || arg === "--list") opts.listOnly = true;
    else if (arg === "--cobertura" || arg === "--coverage") opts.coverage = argv[(i += 1)];
    else if (arg === "--workers" || arg === "--concurrencia" || arg === "--concurrency") opts.workers = Number(argv[(i += 1)]);
    else if (arg === "--semanas" || arg === "--weeks") opts.weeks = Number(argv[(i += 1)]);
    else if (arg === "--desde" || arg === "--since") opts.since = argv[(i += 1)];
    else if (arg === "--hasta" || arg === "--until") opts.until = argv[(i += 1)];
    else if (arg === "--nombre" || arg === "--name") opts.nombre = argv[(i += 1)];
    else if (arg === "--menos" || arg === "--except") opts.menos.push(argv[(i += 1)] ?? "");
    else if (arg === "--cambio" || arg === "--change") opts.cambio.push(argv[(i += 1)] ?? "");
    // UC-17802: sin su valor no se callan: la orden dice que ese acceso no existe.
    else if (arg === "--hecho" || arg === "--done") opts.hecho = argv[(i += 1)] ?? "";
    else if (arg === "--falta" || arg === "--missing") opts.falta = argv[(i += 1)] ?? "";
    else if (arg === "--proyecto" || arg === "--project-name") {
      // UC-15002: varios proyectos, con comas o repitiendo la opción.
      const names = String(argv[(i += 1)] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      opts.projectName = [...(opts.projectName ?? []), ...names];
    } else if (arg === "--por-proyecto" || arg === "--by-project") opts.byProject = true;
    else if (arg === "--overwrite") opts.overwrite.push(...String(argv[(i += 1)] ?? "").split(",").filter(Boolean));
    else if (arg === "--version" || arg === "-v") opts.command = "version";
    else if (arg === "--help" || arg === "-h") {
      // UC-15801: `specbox ritmo --help` da la ayuda de la orden; las demás, la general.
      if (opts.command === "ritmo") opts.help = true;
      else opts.command = "help";
    }
    else if (!opts.command) opts.command = arg;
    else opts.args.push(arg);
  }
  return opts;
}

/** La raíz del repositorio donde se ejecuta la orden (o la carpeta, si no es un repo). */
function projectRootOf(dir) {
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || dir;
  } catch {
    return dir;
  }
}

function openInBrowser(url) {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", url]]
        : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true }).on("error", () => {}).unref();
  } catch {
    // sin navegador: la persona tiene el enlace en pantalla
  }
}

/** La ayuda de `specbox ritmo` (UC-15001, UC-15002, UC-15801). */
const RITMO_HELP = {
  es: [
    "Uso: specbox ritmo [--semanas N] [--desde <fecha>] [--hasta <fecha>] [--proyecto <nombre>[,<nombre>]] [--por-proyecto] [--json] [--dir <carpeta>] [--workers N]",
    "",
    "El ritmo por semana ISO (UTC), leído de los registros de Claude Code de esta máquina, sin red:",
    "  UC entregadas, llamadas por UC (y la mediana de los proyectos), subagentes por UC, contexto medio,",
    "  hooks perdidos, bloqueos/UC (llamadas que detuvo un hook) y compactaciones/UC; debajo, los",
    "  bloqueos por hook de cada semana, de más a menos.",
    "",
    "Con --json, por semana (y por proyecto con --por-proyecto), además de lo anterior:",
    "  hook_blocks                bloqueos de hooks (salida 2, denegación por JSON o PostToolUse/Stop)",
    "  hook_blocks_by_name        { nombre del hook: bloqueos }; sin fichero .mjs, el evento («PreToolUse:WebFetch»)",
    "  compactions                compactaciones de la conversación",
    "  hook_context_bytes         bytes UTF-8 del texto que añaden los hooks (contexto, mensajes y bloqueos)",
    "  tools_total, tools_read_code   herramientas llamadas y las que leen o buscan código",
    "  hook_blocks_per_uc, compactions_per_uc, hook_context_bytes_per_uc, code_reads_pct (null sin UC o sin herramientas)",
  ].join("\n"),
  en: [
    "Usage: specbox ritmo [--weeks N] [--since <date>] [--until <date>] [--project-name <name>[,<name>]] [--by-project] [--json] [--dir <folder>] [--workers N]",
    "",
    "Weekly pace per ISO week (UTC), read from this computer's Claude Code logs, offline:",
    "  UCs delivered, calls per UC (and the median across projects), subagents per UC, average context,",
    "  lost hooks, hook blocks/UC (calls a hook stopped) and compactions/UC; below, each week's blocks",
    "  by hook, most first.",
    "",
    "With --json, per week (and per project with --by-project), besides the above:",
    "  hook_blocks                hook blocks (exit 2, JSON deny or PostToolUse/Stop)",
    "  hook_blocks_by_name        { hook name: blocks }; without a .mjs file, the event («PreToolUse:WebFetch»)",
    "  compactions                conversation compactions",
    "  hook_context_bytes         UTF-8 bytes of the text hooks add (context, messages and blocks)",
    "  tools_total, tools_read_code   tools called and the ones that read or search code",
    "  hook_blocks_per_uc, compactions_per_uc, hook_context_bytes_per_uc, code_reads_pct (null without UCs or tools)",
  ].join("\n"),
};

export async function run(argv, deps = {}) {
  const env = deps.env ?? process.env;
  const print = deps.print ?? ((line) => process.stdout.write(`${line}\n`));
  const printErr = deps.printErr ?? ((line) => process.stderr.write(`${line}\n`));
  const fetchImpl = deps.fetchImpl ?? fetch;
  const t = messages(pickLang(env));
  const opts = parseArgs(argv);
  const config = resolveConfig({ server: opts.server, cloud: opts.cloud }, env);
  const home = specboxHome(env);
  const store = deps.store ?? createStore({ home });
  const account = accountFor(config.mcpUrl);
  // La identidad de este equipo para el MCP: la usan drift y recibo.
  const headersFor = deps.headersFor ?? (async (o) => (await import("../lib/mcp-headers.mjs")).headersFor({ ...o, store }));

  // Órdenes internas de la extensión de VSCode (JSON por stdin/stdout).
  if (typeof opts.command === "string" && opts.command.startsWith("_")) {
    return runInternal(opts.command, {
      config,
      store,
      account,
      home,
      fetchImpl,
      readInput: deps.readInput ?? readStdinJson,
      out: (value) => print(JSON.stringify(value)),
      deps,
    });
  }

  switch (opts.command) {
    case "version":
      print(packageVersion() ?? "unknown");
      return 0;
    case "login": {
      print(t.loginTitle);
      const device = {
        device_id: deps.deviceId ?? deviceId(CLIENT, { home }),
        host: deps.host ?? hostLabel(),
        client: CLIENT,
      };
      let credential;
      try {
        credential = await deviceLogin({
          cloudApi: config.cloudApi,
          account,
          store,
          device,
          fetchImpl,
          sleep: deps.sleep,
          onCode: (code) => {
            print(t.openUrl(code.verification_uri_complete));
            print(t.confirmCode(code.user_code));
            print(t.waiting(Math.round((code.expires_in ?? 600) / 60)));
            if (opts.browser) (deps.openUrl ?? openInBrowser)(code.verification_uri_complete);
          },
        });
      } catch (err) {
        printErr(err instanceof LoginError ? t.loginError(err.code) : t.loginError(err?.message ?? "error"));
        return 1;
      }
      print(t.connected(credential, store.kind));
      if (store.kind === "file") print(t.fileStoreWarning);

      const helperPath = (deps.installHelper ?? installHelper)(home);
      const result = configureClaudeCode({
        mcpUrl: config.mcpUrl,
        helperCmd: helperCommand(helperPath, deps.nodePath ?? stableNodePath()),
        run: deps.runCommand,
        claudeJsonPath: deps.claudeJsonPath,
      });
      if (result.ok) {
        print(t.claudeConfigured(result.updated));
        if (result.failed.length) print(t.claudeFailed(result.failed));
      } else {
        print(t.claudeManual(result.manual));
      }
      print(t.howItWorks(HOW_TO_CONNECT_URL));
      return 0;
    }
    case "status": {
      const credential = store.read(account);
      if (!credential?.token) {
        print(t.notConnected);
        return 1;
      }
      let valid = null;
      try {
        const res = await fetchImpl(`${credential.cloud_api ?? config.cloudApi}/whoami`, {
          headers: { authorization: `Bearer ${credential.token}`, accept: "application/json" },
        });
        valid = res.status === 200 ? true : res.status === 401 ? false : null;
      } catch {
        valid = null;
      }
      print(t.statusTitle);
      print(
        t.statusLines(
          credential,
          store.kind,
          config.mcpUrl,
          valid,
          claudeUsesHelper(deps.claudeJsonPath ? { claudeJsonPath: deps.claudeJsonPath } : {}),
        ),
      );
      return valid === false ? 1 : 0;
    }
    case "logout": {
      const credential = store.read(account);
      if (!credential?.token) {
        print(t.notConnected);
        return 0;
      }
      let remote = false;
      try {
        const res = await fetchImpl(`${credential.cloud_api ?? config.cloudApi}/devices/logout`, {
          method: "POST",
          headers: { authorization: `Bearer ${credential.token}` },
        });
        remote = res.status === 200 || res.status === 401; // 401: ya no valía
      } catch {
        remote = false;
      }
      store.remove(account);
      print(t.loggedOut(credential.device_name ?? "?", remote));
      return 0;
    }
    case "hooks": {
      // UC-11201: los hooks del proyecto frente a los que trae este paquete.
      const action = opts.args[0] ?? "status";
      if (!["status", "update"].includes(action)) {
        printErr(t.usage);
        return 1;
      }
      const packaged = (deps.loadPackaged ?? loadPackaged)();
      if (!packaged) {
        printErr(t.hooksNotPackaged);
        return 1;
      }
      if (opts.global) {
        // UC-14805: los hooks se registran en cada proyecto; el fichero global no debe llevarlos.
        const settingsPath = globalSettingsPath(env);
        const found = globalStatus({ settingsPath, packaged });
        print(t.hooksGlobalStatus(found));
        if (action === "status" || !found.specbox.length) return 0;
        print(t.hooksGlobalCleaned(cleanGlobal({ settingsPath, packaged })));
        return 0;
      }
      const projectRoot = projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd()));
      const status = hooksStatus({ projectRoot, packaged });
      print(t.hooksStatus(status, projectRoot));
      if (action === "status") return 0;
      if (!status.differs) return 0;
      print(t.hooksUpdated(updateHooks({ projectRoot, packaged, overwrite: opts.overwrite })));
      return 0;
    }
    case "actualizar":
    case "update": {
      // US-160: la máquina y el proyecto al día, con el informe de versión a versión.
      return runActualizar(
        {
          comprobar: opts.comprobar,
          json: opts.json,
          overwrite: opts.overwrite,
          desdeExtension: opts.desdeExtension,
          satelites: opts.satelites,
          todos: opts.todos,
          rama: opts.rama,
          projectRoot: projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd())),
          argv,
        },
        { ...deps, env, print, printErr, t, fetchImpl },
      );
    }
    case "e2e": {
      // UC-14801: los sensores de pantalla en <carpeta de la e2e>/specbox/, sin pisar lo retocado.
      const projectRoot = projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd()));
      if (opts.args[0] === "afectadas" || opts.args[0] === "affected") {
        // UC-14804: solo las pruebas de la UC y de lo cambiado; no necesita los sensores empaquetados.
        return runAfectadas(
          {
            projectRoot,
            app: opts.dir ? resolve(deps.cwd ?? process.cwd(), opts.dir) : null,
            uc: opts.uc,
            base: opts.base,
            soloLista: opts.listOnly,
            env,
          },
          { print, printErr, t, ...(deps.ejecutarPlaywright ? { ejecutar: deps.ejecutarPlaywright } : {}) },
        );
      }
      return runE2e(
        {
          action: opts.args[0] ?? "estado",
          projectRoot,
          dir: opts.dir ? resolve(deps.cwd ?? process.cwd(), opts.dir) : null,
          overwrite: opts.overwrite,
          packaged: (deps.loadPackagedE2e ?? loadPackagedE2e)(),
        },
        { print, printErr, t },
      );
    }
    case "phpunit": {
      // UC-15401: solo las pruebas de PHPUnit de la UC y de lo cambiado, con la cobertura de la última batería.
      if (opts.args[0] !== "afectadas" && opts.args[0] !== "affected") {
        printErr(t.usage);
        return 1;
      }
      const base = deps.cwd ?? process.cwd();
      return runPhpunitAfectadas(
        {
          projectRoot: projectRootOf(resolve(opts.project ?? base)),
          dir: opts.dir ? resolve(base, opts.dir) : null,
          uc: opts.uc,
          base: opts.base,
          cobertura: opts.coverage ? resolve(base, opts.coverage) : null,
          soloLista: opts.listOnly,
          env,
        },
        { print, printErr, t, ...(deps.ejecutarPhp ? { ejecutar: deps.ejecutarPhp } : {}) },
      );
    }
    case "drift": {
      // UC-12602: la puerta de desviación. El tablero se lee con la identidad de este equipo.
      const root = projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd()));
      return runDrift(
        { root, base: opts.base, json: opts.json, summaryFile: opts.summary, mcpUrl: config.mcpUrl },
        { print, env, fetchImpl, headersFor },
      );
    }
    case "recibo":
    case "receipt": {
      // UC-17401: la clave de este equipo para firmar recibos. UC-17403: el recibo del CI de una UC.
      const almacen = createKeyStore({ platform: deps.platform ?? process.platform, run: deps.runCommand ?? runCommand, home });
      return runRecibo(
        {
          action: opts.args[0],
          nombre: opts.nombre,
          base: opts.base,
          root: projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd())),
          mcpUrl: config.mcpUrl,
        },
        { print, printErr, t: t.recibo, env, home, fetchImpl, headersFor, host: deps.host, almacen, turno: deps.turno, salidaCi: deps.salidaCi },
      );
    }
    case "bloque":
    case "block": {
      // UC-17801: un bloque entero de casos, aprobado con un solo sí.
      const root = projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd()));
      return runBloque(
        {
          action: opts.args[0], bloque: opts.args[1], menos: opts.menos, cambio: opts.cambio, hecho: opts.hecho, falta: opts.falta,
          json: opts.json, root, mcpUrl: config.mcpUrl,
        },
        { print, printErr, t: t.bloque, env, fetchImpl, headersFor, ejecutar: deps.ejecutar, platform: deps.platform, topeMs: deps.topeMs },
      );
    }
    case "mutar":
    case "mutate": {
      // UC-14802: muta solo lo cambiado; sin código cambiado no lanza nada.
      const projectRoot = projectRootOf(resolve(opts.project ?? deps.cwd ?? process.cwd()));
      return runMutar(
        {
          projectRoot,
          base: opts.base,
          dir: opts.dir ? resolve(deps.cwd ?? process.cwd(), opts.dir) : null,
          concurrencia: opts.workers,
          soloLista: opts.listOnly,
          summaryFile: opts.summary,
          env,
          lang: pickLang(env),
        },
        { print, ...(deps.ejecutarMutacion ? { ejecutar: deps.ejecutarMutacion } : {}) },
      );
    }
    case "ritmo": {
      // UC-15001: solo lee los registros de esta máquina; no abre conexiones.
      if (opts.help) {
        print(RITMO_HELP[pickLang(env)]);
        return 0;
      }
      return runRitmo(
        {
          dir: opts.dir, workers: opts.workers ?? undefined, weeks: opts.weeks, since: opts.since,
          until: opts.until, project: opts.projectName, byProject: Boolean(opts.byProject), json: opts.json, env,
          lang: pickLang(env),
        },
        { print, printErr },
      );
    }
    case "help":
    case null:
      print(t.usage);
      return opts.command === "help" ? 0 : 1;
    default:
      printErr(t.usage);
      return 1;
  }
}

// Por `npx`/npm el script se ejecuta a través de un enlace simbólico: se
// compara con la ruta real.
const invokedDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (invokedDirectly) {
  run(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`${err?.stack ?? err}\n`);
      process.exit(1);
    },
  );
}
