#!/usr/bin/env node
/**
 * UC-11201 — empaqueta los hooks del engine dentro del paquete `specbox`.
 *
 * Copia `.claude/hooks/*.mjs` y `.claude/hooks/lib/*.mjs` (sin pruebas) a
 * `<destino>/` y escribe al lado:
 *   - hooks-manifest.json: la versión y el sha256 de cada fichero publicado;
 *   - hooks-history.json: las huellas de cada fichero en las etiquetas vX.Y.Z
 *     desde la 6.20.0, para reconocer un hook sin retocar de un proyecto que
 *     no tiene registro (si el clon no tiene etiquetas, solo la versión actual);
 *   - settings-hooks.json: el bloque `hooks` de templates/settings.json.template;
 *   - settings-history.json (UC-12917): la condición (`if`) de cada registro de SpecBox en la plantilla
 *     de cada etiqueta desde la 6.20.0 y en la actual, por evento, hook y matcher, para cambiar la de
 *     una versión anterior sin pisar la que un proyecto retocó.
 *
 * UC-14801: también los sensores de pantalla para la e2e del proyecto (`packE2e`, en `<paquete>/e2e`):
 * templates/e2e/specbox/*.mjs y el módulo de medida de /design-review verify
 * (.claude/skills/design-review/scripts/lib/medidas.mjs), una sola fuente, con e2e-manifest.json.
 *
 * UC-15701: también los agentes de Claude Code que /implement lanza (`packAgents`, en `<paquete>/agents`):
 * .claude/agents/*.md, con agents-manifest.json (versión, sha256 de cada uno y las huellas de las
 * etiquetas vX.Y.Z, como hooks-history.json). `specbox hooks update` los instala junto a los hooks.
 *
 * `npm pack` / `npm publish` lo ejecutan (prepack) y la extensión, al copiar la
 * CLI (copy-cli.mjs). La salida es generada: no se edita ni se versiona.
 *
 *   node scripts/pack-hooks.mjs [destino]   (por defecto <paquete>/hooks; los sensores, en <paquete>/e2e,
 *                                            y los agentes, en <paquete>/agents)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { hookConditions } from "../lib/hooks.mjs";

const PACKAGE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const ENGINE_ROOT = resolve(PACKAGE_DIR, "..", "..");
export const HISTORY_SINCE = "6.20.0";

export function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

const isHookFile = (name) => name.endsWith(".mjs") && !name.endsWith(".test.mjs") && name !== "test-hooks.mjs";

/**
 * Ficheros de apoyo que viajan con los hooks sin vivir en .claude/hooks: {ruta en el paquete: ruta en el engine}.
 * UC-15806 (K-04): el mapa de propiedad de /implement, que file-ownership-guard lee y los proyectos no tenían
 * (la skill se instala en ~/.claude, no en el proyecto).
 */
export const HOOK_EXTRAS = { "file-ownership.md": ".claude/skills/implement/file-ownership.md" };

/** La ruta en el engine de un fichero del paquete de hooks. */
export function hookSource(rel, engineRoot = ENGINE_ROOT) {
  return join(engineRoot, HOOK_EXTRAS[rel] ?? join(".claude", "hooks", rel));
}

/** Las rutas (relativas a .claude/hooks) que reciben los proyectos. */
export function hookFiles(engineRoot = ENGINE_ROOT) {
  const base = join(engineRoot, ".claude", "hooks");
  const top = readdirSync(base).filter(isHookFile).sort();
  const lib = readdirSync(join(base, "lib")).filter(isHookFile).sort().map((n) => `lib/${n}`);
  const extras = Object.keys(HOOK_EXTRAS).filter((rel) => existsSync(hookSource(rel, engineRoot)));
  return [...top, ...lib, ...extras];
}

function semver(tag) {
  const m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return m ? m.slice(1).map(Number) : null;
}

function atLeast(a, b) {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

function git(engineRoot, args) {
  return execFileSync("git", ["-C", engineRoot, ...args], { encoding: "buffer", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
}

/**
 * {ruta relativa: [sha256 publicados]} de los ficheros de `folder` en las etiquetas desde `since`;
 * {} si no hay etiquetas. `relOf(path)` da la ruta relativa de un fichero que cuenta, o null.
 */
function publishedHistory(engineRoot, folder, relOf, since) {
  const floor = semver(`v${since}`);
  let tags = [];
  try {
    tags = git(engineRoot, ["tag", "-l", "v*"]).toString().split("\n").filter((t) => semver(t) && atLeast(semver(t), floor));
  } catch {
    return {};
  }
  const history = {};
  for (const tag of tags) {
    let paths = [];
    try {
      paths = git(engineRoot, ["ls-tree", "-r", "--name-only", tag, folder]).toString().split("\n");
    } catch {
      continue;
    }
    for (const path of paths) {
      const rel = relOf(path);
      if (!rel) continue;
      const hash = sha256(git(engineRoot, ["show", `${tag}:${path}`]));
      history[rel] ??= [];
      if (!history[rel].includes(hash)) history[rel].push(hash);
    }
  }
  return history;
}

/** {ruta: [sha256 publicados]} desde HISTORY_SINCE; {} si no hay etiquetas. */
export function hookHistory(engineRoot = ENGINE_ROOT, since = HISTORY_SINCE) {
  return publishedHistory(engineRoot, ".claude/hooks", (path) => {
    const rel = path.replace(/^\.claude\/hooks\//, "");
    const name = rel.split("/").pop();
    if (!path.startsWith(".claude/hooks/") || !isHookFile(name) || (rel.includes("/") && !rel.startsWith("lib/"))) return null;
    return rel;
  }, since);
}

/**
 * UC-12917: {evento: {hook: {matcher: [condiciones]}}} de los registros de SpecBox en la plantilla de
 * cada etiqueta desde `since` y en la actual (`current`, el bloque `hooks`). Sin `if` cuenta como "".
 */
export function settingsHistory(engineRoot = ENGINE_ROOT, since = HISTORY_SINCE, current = null) {
  const history = {};
  const add = (hooks) => mergeConditions(history, hookConditions(hooks));
  const floor = semver(`v${since}`);
  let tags = [];
  try {
    tags = git(engineRoot, ["tag", "-l", "v*"]).toString().split("\n").filter((t) => semver(t) && atLeast(semver(t), floor));
  } catch {
    tags = [];
  }
  for (const tag of tags) {
    try {
      add(JSON.parse(git(engineRoot, ["show", `${tag}:templates/settings.json.template`]).toString()).hooks);
    } catch {
      // A tag without the template (or with one that does not parse) adds nothing.
    }
  }
  if (current) add(current);
  return history;
}

function mergeConditions(into, from) {
  for (const [event, byHook] of Object.entries(from)) {
    for (const [name, byMatcher] of Object.entries(byHook)) {
      for (const [matcher, conditions] of Object.entries(byMatcher)) {
        const list = (((into[event] ??= {})[name] ??= {})[matcher] ??= []);
        for (const c of conditions) if (!list.includes(c)) list.push(c);
      }
    }
  }
}

export function packHooks(target = join(PACKAGE_DIR, "hooks"), { engineRoot = ENGINE_ROOT, version } = {}) {
  const pkgVersion = version ?? JSON.parse(readFileSync(join(PACKAGE_DIR, "package.json"), "utf8")).version;
  const files = {};
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, "lib"), { recursive: true });
  for (const rel of hookFiles(engineRoot)) {
    const content = readFileSync(hookSource(rel, engineRoot));
    writeFileSync(join(target, rel), content);
    files[rel] = sha256(content);
  }
  const history = hookHistory(engineRoot);
  for (const [rel, hash] of Object.entries(files)) {
    history[rel] ??= [];
    if (!history[rel].includes(hash)) history[rel].push(hash);
  }
  const template = JSON.parse(readFileSync(join(engineRoot, "templates", "settings.json.template"), "utf8"));
  writeFileSync(join(target, "hooks-manifest.json"), `${JSON.stringify({ version: pkgVersion, files }, null, 2)}\n`);
  writeFileSync(join(target, "hooks-history.json"), `${JSON.stringify(history, null, 2)}\n`);
  writeFileSync(join(target, "settings-hooks.json"), `${JSON.stringify(template.hooks ?? {}, null, 2)}\n`);
  const conditions = settingsHistory(engineRoot, HISTORY_SINCE, template.hooks ?? {});
  writeFileSync(join(target, "settings-history.json"), `${JSON.stringify(conditions, null, 2)}\n`);
  return { target, files: Object.keys(files).length, history: Object.keys(history).length };
}

/** Los ficheros de los sensores: {ruta en el proyecto: ruta en el engine}. */
export function e2eSources(engineRoot = ENGINE_ROOT) {
  const base = join(engineRoot, "templates", "e2e", "specbox");
  const files = {};
  for (const name of readdirSync(base).sort()) {
    if (name.endsWith(".mjs") && !name.endsWith(".test.mjs")) files[name] = join(base, name);
  }
  files["medidas.mjs"] = join(engineRoot, ".claude", "skills", "design-review", "scripts", "lib", "medidas.mjs");
  return files;
}

export function packE2e(target = join(PACKAGE_DIR, "e2e"), { engineRoot = ENGINE_ROOT, version } = {}) {
  const pkgVersion = version ?? JSON.parse(readFileSync(join(PACKAGE_DIR, "package.json"), "utf8")).version;
  const files = {};
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const [rel, source] of Object.entries(e2eSources(engineRoot))) {
    const content = readFileSync(source);
    writeFileSync(join(target, rel), content);
    files[rel] = sha256(content);
  }
  writeFileSync(join(target, "e2e-manifest.json"), `${JSON.stringify({ version: pkgVersion, files }, null, 2)}\n`);
  return { target, files: Object.keys(files).length };
}

// ── UC-15701: los agentes de Claude Code que reciben los proyectos ────────────────────────────────

export const AGENTS_MANIFEST = "agents-manifest.json";
const isAgentFile = (name) => name.endsWith(".md");

/** Los agentes (nombres de .claude/agents/*.md) que reciben los proyectos; [] si no hay carpeta. */
export function agentFiles(engineRoot = ENGINE_ROOT) {
  const base = join(engineRoot, ".claude", "agents");
  if (!existsSync(base)) return [];
  return readdirSync(base).filter(isAgentFile).sort();
}

/** {nombre: [sha256 publicados]} de los agentes desde HISTORY_SINCE; {} si no hay etiquetas. */
export function agentHistory(engineRoot = ENGINE_ROOT, since = HISTORY_SINCE) {
  return publishedHistory(engineRoot, ".claude/agents", (path) => {
    const rel = path.replace(/^\.claude\/agents\//, "");
    return path.startsWith(".claude/agents/") && !rel.includes("/") && isAgentFile(rel) ? rel : null;
  }, since);
}

export function packAgents(target = join(PACKAGE_DIR, "agents"), { engineRoot = ENGINE_ROOT, version } = {}) {
  const pkgVersion = version ?? JSON.parse(readFileSync(join(PACKAGE_DIR, "package.json"), "utf8")).version;
  const files = {};
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const name of agentFiles(engineRoot)) {
    const content = readFileSync(join(engineRoot, ".claude", "agents", name));
    writeFileSync(join(target, name), content);
    files[name] = sha256(content);
  }
  const history = agentHistory(engineRoot);
  for (const [name, hash] of Object.entries(files)) {
    history[name] ??= [];
    if (!history[name].includes(hash)) history[name].push(hash);
  }
  writeFileSync(join(target, AGENTS_MANIFEST), `${JSON.stringify({ version: pkgVersion, files, history }, null, 2)}\n`);
  return { target, files: Object.keys(files).length };
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const result = packHooks(process.argv[2] ? resolve(process.argv[2]) : undefined);
  const sensors = packE2e(process.argv[2] ? join(dirname(resolve(process.argv[2])), "e2e") : undefined);
  const agents = packAgents(process.argv[2] ? join(dirname(resolve(process.argv[2])), "agents") : undefined);
  // stderr: as prepack, stdout belongs to `npm pack --json` (the publish workflow parses it).
  process.stderr.write(`pack-hooks: ${result.files} hooks → ${result.target}; ${sensors.files} sensores → ${sensors.target}; ${agents.files} agentes → ${agents.target}\n`);
}
