/**
 * Configurar Claude Code para que envíe el token en cada conexión (UC-3901
 * AC-03): la entrada `SpecBox-MCP` (ámbito de usuario) pasa a ser
 * `{type: "http", url, headersHelper}`, y las demás entradas que apuntan al
 * mismo servidor (ámbito local de cada proyecto) reciben el mismo ayudante,
 * de modo que los proyectos ya configurados siguen funcionando sin pasos
 * manuales.
 *
 * Se usa la orden oficial `claude mcp` (remove + add-json), nunca se edita
 * `~/.claude.json` a mano: Claude Code lo reescribe mientras está abierto. Si
 * `claude` no está en el PATH, se devuelve la orden para ejecutarla a mano.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, posix, win32 } from "node:path";
import {
  DEFAULT_CLOUD_API,
  DEFAULT_MCP_URL,
  SERVER_NAME,
  isLegacyMcpUrl,
  migrateMcpUrl,
  serverOrigins,
  specboxHome,
} from "./config.mjs";
import { claudeJsonDe } from "./actualizar-proyectos.mjs";
import { runCommand } from "./store.mjs";

export function quoteArg(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

/**
 * La ruta de Node que se graba en el ayudante. `process.execPath` es la ruta
 * real del binario, que en Homebrew lleva la versión
 * (`/opt/homebrew/Cellar/node/26.7.0/bin/node`) y desaparece con
 * `brew upgrade`; se prefiere la primera entrada del PATH que apunta a ese
 * mismo binario (`/opt/homebrew/bin/node`), que el gestor de paquetes mantiene
 * al actualizar. Si ninguna apunta a él, se usa `process.execPath`.
 */
export function stableNodePath({
  execPath = process.execPath,
  pathEnv = process.env.PATH ?? "",
  platform = process.platform,
  realpath = realpathSync,
  exists = existsSync,
} = {}) {
  const path = platform === "win32" ? win32 : posix;
  const binary = platform === "win32" ? "node.exe" : "node";
  let target;
  try {
    target = realpath(execPath);
  } catch {
    return execPath;
  }
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binary);
    try {
      if (exists(candidate) && realpath(candidate) === target) return candidate;
    } catch {
      // entrada del PATH rota o sin permisos: se ignora
    }
  }
  return execPath;
}

/** La orden que Claude Code ejecuta: node absoluto + ayudante absoluto. */
export function helperCommand(helperPath, nodePath = stableNodePath()) {
  return `${quoteArg(nodePath)} ${quoteArg(helperPath)}`;
}

/** Las dos rutas de una orden de `helperCommand`, o null si no tiene esa forma. */
export function helperPaths(cmd) {
  const m = /^"([^"]+)" "([^"]+)"$/.exec(String(cmd ?? ""));
  return m ? { node: m[1], helper: m[2] } : null;
}

function origin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Entradas de `~/.claude.json` (usuario y locales) que apuntan al servidor de SpecBox, por
 * cualquiera de sus nombres (UC-5102: también el anterior, para mudarlas al de ahora).
 */
export function findSpecboxEntries(claudeJson, mcpUrl) {
  const targets = new Set(serverOrigins(mcpUrl));
  const matches = (entry) => entry && typeof entry.url === "string" && targets.has(origin(entry.url));
  const found = [];
  for (const [name, entry] of Object.entries(claudeJson?.mcpServers ?? {})) {
    if (matches(entry)) found.push({ scope: "user", name, entry, cwd: null });
  }
  for (const [project, config] of Object.entries(claudeJson?.projects ?? {})) {
    for (const [name, entry] of Object.entries(config?.mcpServers ?? {})) {
      if (matches(entry)) found.push({ scope: "local", name, entry, cwd: project });
    }
  }
  return found;
}

/**
 * La entrada con el ayudante, sin ninguna cabecera Authorization fija que lo contradiga, y
 * con el nombre de ahora del servidor si apuntaba a uno anterior (UC-5102).
 */
export function withHelper(entry, helperCmd) {
  const { headers, headersHelper: _old, ...rest } = entry ?? {};
  void _old;
  const kept = Object.fromEntries(Object.entries(headers ?? {}).filter(([k]) => k.toLowerCase() !== "authorization"));
  return {
    ...rest,
    ...(typeof rest.url === "string" ? { url: migrateMcpUrl(rest.url) } : {}),
    type: rest.type ?? "http",
    ...(Object.keys(kept).length ? { headers: kept } : {}),
    headersHelper: helperCmd,
  };
}

/** Una entrada para la copia de seguridad: igual, pero sin el valor de ninguna cabecera Authorization. */
export function redactEntry(entry) {
  const headers = entry?.headers;
  if (!headers) return entry;
  return {
    ...entry,
    headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, k.toLowerCase() === "authorization" ? "***" : v])),
  };
}

/**
 * UC-5102 AC-02: guarda lo que se va a cambiar (las entradas tal como estaban) en
 * ~/.specbox/backups/claude-mcp-<fecha>.json. Devuelve la ruta, o null si no pudo.
 */
export function saveEntriesBackup(entries, { dir = join(specboxHome(), "backups"), now = new Date() } = {}) {
  if (!entries.length) return null;
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    const file = join(dir, `claude-mcp-${stamp}.json`);
    const body = { saved_at: now.toISOString(), reason: "specbox: entradas de SpecBox-MCP antes de reconfigurarlas", entries };
    writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`, { mode: 0o600 });
    return file;
  } catch {
    return null;
  }
}

export function configureClaudeCode({
  mcpUrl,
  helperCmd,
  run = runCommand,
  claudeJsonPath = join(homedir(), ".claude.json"),
  readFile = readFileSync,
  projectExists = existsSync,
  backup = saveEntriesBackup,
}) {
  const userEntry = JSON.stringify({ type: "http", url: mcpUrl, headersHelper: helperCmd });
  const manual = `claude mcp add-json ${SERVER_NAME} '${userEntry}' --scope user`;
  const probe = run("claude", ["--version"]);
  if (probe.error || probe.status === null) return { ok: false, reason: "claude_missing", manual };

  // Se lee antes de tocar nada: así la copia de seguridad guarda las entradas como estaban.
  let claudeJson = {};
  try {
    claudeJson = JSON.parse(readFile(claudeJsonPath, "utf8"));
  } catch {
    // sin ~/.claude.json no hay más entradas que migrar
  }
  const pending = findSpecboxEntries(claudeJson, mcpUrl).filter((found) => {
    if (found.scope === "user" && found.name === SERVER_NAME) return false;
    if (found.entry.headersHelper === helperCmd && !isLegacyMcpUrl(found.entry.url)) return false;
    return !(found.cwd && !projectExists(found.cwd)); // proyecto que ya no existe
  });
  const previousUser = claudeJson?.mcpServers?.[SERVER_NAME];
  const userChanges = previousUser && JSON.stringify(previousUser) !== userEntry;
  const backupFile = backup([
    ...(userChanges ? [{ scope: "user", name: SERVER_NAME, cwd: null, entry: redactEntry(previousUser) }] : []),
    ...pending.map((f) => ({ scope: f.scope, name: f.name, cwd: f.cwd, entry: redactEntry(f.entry) })),
  ]);

  run("claude", ["mcp", "remove", SERVER_NAME, "--scope", "user"]); // puede no existir
  const added = run("claude", ["mcp", "add-json", SERVER_NAME, userEntry, "--scope", "user"]);
  if (added.status !== 0) {
    return { ok: false, reason: "add_failed", detail: `${added.stderr}${added.stdout}`.trim(), manual };
  }

  const updated = [{ scope: "user", name: SERVER_NAME, cwd: null }];
  const failed = [];
  for (const found of pending) {
    const opts = found.cwd ? { cwd: found.cwd } : {};
    run("claude", ["mcp", "remove", found.name, "--scope", found.scope], opts);
    const res = run(
      "claude",
      ["mcp", "add-json", found.name, JSON.stringify(withHelper(found.entry, helperCmd)), "--scope", found.scope],
      opts,
    );
    (res.status === 0 ? updated : failed).push({ scope: found.scope, name: found.name, cwd: found.cwd });
  }
  return { ok: true, updated, failed, ...(backupFile ? { backup: backupFile } : {}) };
}

/**
 * ¿La entrada de usuario usa nuestro ayudante y este puede ejecutarse? (para
 * `specbox status` y la extensión). Si el Node grabado ya no existe (p. ej.
 * una versión que borró el gestor de paquetes), es `false`: la extensión
 * vuelve a configurar Claude Code en el siguiente arranque. También si la
 * entrada apunta a un nombre anterior del servidor (UC-5102): así la extensión
 * actualizada muda las entradas al nombre de ahora sin pasos manuales.
 */
export function claudeUsesHelper({
  claudeJsonPath = join(homedir(), ".claude.json"),
  readFile = readFileSync,
  exists = existsSync,
} = {}) {
  try {
    const entry = JSON.parse(readFile(claudeJsonPath, "utf8"))?.mcpServers?.[SERVER_NAME];
    if (isLegacyMcpUrl(entry?.url)) return false;
    const paths = helperPaths(entry?.headersHelper);
    return Boolean(paths && paths.helper.endsWith("mcp-headers.mjs") && exists(paths.node) && exists(paths.helper));
  } catch {
    return false;
  }
}

// ── UC-16401 (US-164): un proyecto apuntado a otro servidor MCP ─────────────────────────────────────────────────
//
// Para probar contra un MCP local sin tocar el tablero real: en ESE proyecto, la entrada `SpecBox-MCP` con ámbito
// local (Claude Code la usa en lugar de la de usuario, que no se toca) y `SPECBOX_MCP_URL` en su
// `.claude/settings.local.json`, que Claude Code pasa a los hooks y a la CLI. Con el mismo nombre, los hooks que van
// por `mcp__SpecBox-MCP__*` saltan igual que con producción. Nunca se usa el ámbito de usuario.

/**
 * La URL de un servidor MCP tal como la guardan la entrada, la variable y el almacén: http o https, `localhost` como
 * 127.0.0.1, sin barra final y con `/mcp` si no lleva ruta. null si no es una URL http(s).
 */
export function normalizarUrlMcp(valor) {
  const texto = String(valor ?? "").trim();
  if (!/^https?:\/\//i.test(texto)) return null;
  let url;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }
  if (!url.hostname) return null;
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  const ruta = url.pathname.replace(/\/+$/, "");
  return `${url.protocol}//${url.host}${ruta || "/mcp"}`;
}

/** ¿Es el servidor de producción, por su nombre de ahora o uno anterior? Vacía también: es la de por defecto. */
export function esMcpDeProduccion(valor) {
  if (!String(valor ?? "").trim()) return true;
  const url = normalizarUrlMcp(valor);
  return Boolean(url) && serverOrigins(DEFAULT_MCP_URL).includes(new URL(url).origin);
}

const rutaAjustes = (raiz) => join(raiz, ".claude", "settings.local.json");

/** El `.claude/settings.local.json` del proyecto ({} si no existe). Lanza si no es JSON: no se pisa a ciegas. */
function leerAjustes(raiz) {
  const ruta = rutaAjustes(raiz);
  return existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : {};
}

function escribirAjustes(raiz, ajustes) {
  mkdirSync(join(raiz, ".claude"), { recursive: true });
  writeFileSync(rutaAjustes(raiz), `${JSON.stringify(ajustes, null, 2)}\n`);
}

/** Las claves con las que Claude Code puede guardar la carpeta del proyecto en ~/.claude.json. */
function clavesDeCarpeta(raiz) {
  const claves = new Set([raiz]);
  try {
    claves.add(realpathSync(raiz));
  } catch {
    // la carpeta ya no existe: queda la ruta tal cual
  }
  return [...claves];
}

/**
 * Apunta el proyecto a `mcpUrl`: la entrada `SpecBox-MCP` con ámbito local (remove + add-json desde la carpeta del
 * proyecto, como `configureClaudeCode`) y `SPECBOX_MCP_URL` (y `SPECBOX_CLOUD_API`, si viene) en sus ajustes locales,
 * sin tocar el resto de claves.
 */
export function configurarProyecto({ projectRoot, mcpUrl, helperCmd, cloudApi = null, run = runCommand }) {
  const url = normalizarUrlMcp(mcpUrl);
  if (!url) return { ok: false, reason: "url_invalida" };
  const entrada = JSON.stringify({ type: "http", url, headersHelper: helperCmd });
  const manual = `cd ${quoteArg(projectRoot)} && claude mcp add-json ${SERVER_NAME} '${entrada}' --scope local`;
  let ajustes;
  try {
    ajustes = leerAjustes(projectRoot);
  } catch {
    return { ok: false, reason: "ajustes_ilegibles", ruta: rutaAjustes(projectRoot) };
  }
  const probe = run("claude", ["--version"]);
  if (probe.error || probe.status === null) return { ok: false, reason: "claude_missing", manual };

  const opts = { cwd: projectRoot };
  run("claude", ["mcp", "remove", SERVER_NAME, "--scope", "local"], opts); // puede no existir
  const added = run("claude", ["mcp", "add-json", SERVER_NAME, entrada, "--scope", "local"], opts);
  if (added.status !== 0) {
    return { ok: false, reason: "add_failed", detail: `${added.stderr ?? ""}${added.stdout ?? ""}`.trim(), manual };
  }
  const env = { ...(ajustes.env ?? {}), SPECBOX_MCP_URL: url };
  if (cloudApi) env.SPECBOX_CLOUD_API = String(cloudApi).trim().replace(/\/+$/, "");
  escribirAjustes(projectRoot, { ...ajustes, env });
  return { ok: true, url };
}

/**
 * Devuelve el proyecto a producción: quita su entrada `SpecBox-MCP` con ámbito local si apunta a otro servidor (una
 * que ya apuntaba a producción se deja) y las variables que puso `configurarProyecto`. El resto, igual. La entrada se
 * busca donde la guarda Claude Code: en `CLAUDE_CONFIG_DIR` si está puesto, si no en `~/.claude.json`.
 */
export function quitarDeProyecto({
  projectRoot,
  run = runCommand,
  entorno = process.env,
  claudeJsonPath = claudeJsonDe(entorno),
  readFile = readFileSync,
}) {
  let claudeJson = {};
  try {
    claudeJson = JSON.parse(readFile(claudeJsonPath, "utf8"));
  } catch {
    // sin ~/.claude.json no hay entrada local que quitar
  }
  const local = clavesDeCarpeta(projectRoot)
    .map((clave) => claudeJson?.projects?.[clave]?.mcpServers?.[SERVER_NAME])
    .find(Boolean);
  let quitada = false;
  if (local && typeof local.url === "string" && !esMcpDeProduccion(local.url)) {
    const res = run("claude", ["mcp", "remove", SERVER_NAME, "--scope", "local"], { cwd: projectRoot });
    if (res.error || res.status === null) {
      return { ok: false, reason: "claude_missing", manual: `cd ${quoteArg(projectRoot)} && claude mcp remove ${SERVER_NAME} --scope local` };
    }
    if (res.status !== 0) return { ok: false, reason: "remove_failed", detail: `${res.stderr ?? ""}${res.stdout ?? ""}`.trim() };
    quitada = true;
  }

  let ajustes;
  try {
    ajustes = leerAjustes(projectRoot);
  } catch {
    return { ok: false, reason: "ajustes_ilegibles", ruta: rutaAjustes(projectRoot) };
  }
  const env = { ...(ajustes.env ?? {}) };
  let cambia = false;
  if (env.SPECBOX_MCP_URL !== undefined && !esMcpDeProduccion(env.SPECBOX_MCP_URL)) {
    delete env.SPECBOX_MCP_URL;
    // La API del panel que vino con ese servidor (la local), no la de producción.
    const cloud = String(env.SPECBOX_CLOUD_API ?? "").trim();
    if (cloud && cloud.replace(/\/+$/, "") !== DEFAULT_CLOUD_API) delete env.SPECBOX_CLOUD_API;
    cambia = true;
  }
  if (cambia) {
    const { env: _antes, ...resto } = ajustes;
    void _antes;
    escribirAjustes(projectRoot, Object.keys(env).length ? { ...resto, env } : resto);
  }
  return { ok: true, quitada, variables: cambia };
}
