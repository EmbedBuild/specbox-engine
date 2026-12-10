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
 *   specbox ritmo    el ritmo por semana, leído de los registros de esta máquina (UC-15001):
 *                    UC entregadas, llamadas y subagentes por UC y contexto medio; sin red
 *   specbox e2e [estado|instalar|actualizar]   los sensores de pantalla en la e2e del proyecto
 *                    (UC-14801), con las reglas de los hooks: no pisa los retocados
 *   specbox e2e afectadas --uc UC-XXXXX   solo las pruebas e2e de la UC y de lo cambiado (UC-14804)
 *   specbox phpunit afectadas --uc UC-XXXXX   solo las pruebas de PHPUnit de la UC y de lo cambiado, con la
 *                    cobertura por prueba de la última batería con pcov (UC-15401)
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
import { claudeUsesHelper, configureClaudeCode, helperCommand, stableNodePath } from "../lib/claude.mjs";
import { CLIENT, HOW_TO_CONNECT_URL, accountFor, resolveConfig, specboxHome } from "../lib/config.mjs";
import { deviceId, hostLabel } from "../lib/device.mjs";
import { runDrift } from "../lib/drift.mjs";
import { loadPackagedE2e, runE2e } from "../lib/e2e.mjs";
import { runAfectadas } from "../lib/e2e-afectadas.mjs";
import { runMutar } from "../lib/mutar.mjs";
import { runPhpunitAfectadas } from "../lib/phpunit-afectadas.mjs";
import { cleanGlobal, globalSettingsPath, globalStatus, hooksStatus, loadPackaged, updateHooks } from "../lib/hooks.mjs";
import { installHelper, packageVersion } from "../lib/install.mjs";
import { readStdinJson, runInternal } from "../lib/internal.mjs";
import { LoginError, deviceLogin } from "../lib/login.mjs";
import { messages, pickLang } from "../lib/messages.mjs";
import { runRitmo } from "../lib/ritmo.mjs";
import { createStore } from "../lib/store.mjs";

export function parseArgs(argv) {
  const opts = {
    command: null, server: null, cloud: null, browser: true, args: [], project: null, overwrite: [],
    base: null, json: false, summary: null,
    dir: null, workers: null, weeks: null, since: null, until: null, projectName: null,
    uc: null, listOnly: false, coverage: null,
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
    else if (arg === "--dir") opts.dir = argv[(i += 1)];
    else if (arg === "--uc") opts.uc = String(argv[(i += 1)] ?? "").toUpperCase() || null;
    else if (arg === "--listar" || arg === "--list") opts.listOnly = true;
    else if (arg === "--cobertura" || arg === "--coverage") opts.coverage = argv[(i += 1)];
    else if (arg === "--workers" || arg === "--concurrencia" || arg === "--concurrency") opts.workers = Number(argv[(i += 1)]);
    else if (arg === "--semanas" || arg === "--weeks") opts.weeks = Number(argv[(i += 1)]);
    else if (arg === "--desde" || arg === "--since") opts.since = argv[(i += 1)];
    else if (arg === "--hasta" || arg === "--until") opts.until = argv[(i += 1)];
    else if (arg === "--proyecto" || arg === "--project-name") {
      // UC-15002: varios proyectos, con comas o repitiendo la opción.
      const names = String(argv[(i += 1)] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      opts.projectName = [...(opts.projectName ?? []), ...names];
    } else if (arg === "--por-proyecto" || arg === "--by-project") opts.byProject = true;
    else if (arg === "--overwrite") opts.overwrite.push(...String(argv[(i += 1)] ?? "").split(",").filter(Boolean));
    else if (arg === "--version" || arg === "-v") opts.command = "version";
    else if (arg === "--help" || arg === "-h") opts.command = "help";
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
      const headersFor = deps.headersFor ?? (async (o) => (await import("../lib/mcp-headers.mjs")).headersFor({ ...o, store }));
      return runDrift(
        { root, base: opts.base, json: opts.json, summaryFile: opts.summary, mcpUrl: config.mcpUrl },
        { print, env, fetchImpl, headersFor },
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
