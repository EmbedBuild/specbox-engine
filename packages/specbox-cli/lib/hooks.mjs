/**
 * UC-11201 — actualizar los hooks de un proyecto sin pisar lo que se cambió en local.
 *
 * Cada proyecto ejecuta su copia de los hooks (`node .claude/hooks/<hook>.mjs`).
 * El paquete trae los hooks publicados con su huella (hooks-manifest.json) y las
 * huellas de las versiones anteriores (hooks-history.json); el proyecto guarda
 * en `.claude/hooks/.specbox-hooks.json` qué instaló. Con eso cada fichero queda en:
 *
 *   current    igual que el publicado
 *   updatable  sin retocar (huella de una versión publicada o de lo instalado): se sustituye
 *   modified   retocado en local: no se toca; la versión nueva queda al lado (<hook>.mjs.new)
 *              salvo que se pida sobrescribirlo
 *   missing    no está en el proyecto: se instala
 *   retired    lo instaló una versión anterior y ya no se publica: se lista, no se borra
 *
 * `.claude/settings.json` gana los registros de la plantilla que no estén. Desde la 6.53.0 (UC-14805)
 * los comandos llevan la ruta del proyecto (`node "$CLAUDE_PROJECT_DIR/.claude/hooks/<hook>.mjs"`),
 * para que un hook se encuentre aunque la sesión cambie de carpeta: un registro de SpecBox con la
 * ruta relativa antigua se reescribe en su sitio (solo la ruta: matcher, `if`, tope y argumentos se
 * quedan como estaban) y los de los scripts que /implement llama a mano se quitan.
 *
 * UC-12917: la condición (`if`) de un registro de SpecBox se pone al día como un fichero. Si es la que
 * publicó una versión anterior para ese evento, hook y matcher (settings-history.json), pasa a la de
 * la plantilla actual; si el proyecto la retocó (no está en la historia), se queda.
 *
 * `--global` (`globalStatus` / `cleanGlobal`) quita del `~/.claude/settings.json` los registros de
 * hooks de SpecBox, con copia antes: los hooks se registran en cada proyecto.
 *
 * UC-15701: los agentes de Claude Code que /implement lanza (el agente de fase,
 * `.claude/agents/specbox-fase.md`) viajan con los hooks (`<paquete>/agents`, agents-manifest.json) y se
 * instalan en `<proyecto>/.claude/agents/` con las mismas reglas; su huella queda en la clave `agents`
 * del mismo registro. El estado avisa si falta uno (`agents_missing`).
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const REGISTRY = ".specbox-hooks.json";
export const AGENTS_MANIFEST = "agents-manifest.json";
const LIB_DIR = dirname(fileURLToPath(import.meta.url));

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function writeAtomic(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

/**
 * Los hooks que trae este paquete (o null si se ejecuta desde un clon sin empaquetar), con sus
 * agentes (`agents`, null si el paquete no los trae).
 */
export function loadPackaged(dir = join(LIB_DIR, "..", "hooks"), agentsDir = join(dir, "..", "agents")) {
  const manifest = readJson(join(dir, "hooks-manifest.json"));
  if (!manifest?.files) return null;
  const agents = readJson(join(agentsDir, AGENTS_MANIFEST));
  return {
    dir,
    version: manifest.version,
    files: manifest.files,
    history: readJson(join(dir, "hooks-history.json"), {}),
    settingsHooks: readJson(join(dir, "settings-hooks.json"), {}),
    settingsHistory: readJson(join(dir, "settings-history.json"), {}),
    agents: agents?.files ? { dir: agentsDir, files: agents.files, history: agents.history ?? {} } : null,
  };
}

function registrations(hooks) {
  const out = [];
  for (const [event, groups] of Object.entries(hooks ?? {})) {
    for (const group of groups ?? []) {
      for (const hook of group.hooks ?? []) out.push({ event, matcher: group.matcher, hook });
    }
  }
  return out;
}

/** Scripts de `.claude/hooks/` que /implement llama a mano: registrados como hook, fallan sin argumentos. */
export const NOT_HOOKS = new Set(["implement-checkpoint", "implement-healing"]);

/** Un comando que ejecuta un fichero de `.claude/hooks/`: relativo (antes de la 6.53.0) o con la ruta del proyecto. */
const HOOK_COMMAND = /^node\s+("?)(\$CLAUDE_PROJECT_DIR\/|\$\{CLAUDE_PROJECT_DIR\}\/|\.\/)?\.claude\/hooks\/([A-Za-z0-9_.-]+)\.mjs\1(?=\s|$)(.*)$/s;

/** `{name, relative, rest}` de un comando de `.claude/hooks/`, o null. */
export function parseHookCommand(command) {
  const m = HOOK_COMMAND.exec(String(command ?? "").trim());
  if (!m) return null;
  return { name: m[3], relative: !m[2] || m[2] === "./", rest: m[4] };
}

/** El comando de un hook con la ruta del proyecto (UC-14805). */
export function projectCommand(name, rest = "") {
  return `node "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}.mjs"${rest}`;
}

/**
 * La forma comparable de un comando: un hook de `.claude/hooks/` es el mismo registro con la ruta
 * antigua o la nueva y con los argumentos que se le hayan añadido en local.
 */
function commandKey(command) {
  const p = parseHookCommand(command);
  return p ? `.claude/hooks/${p.name}.mjs` : String(command ?? "");
}

/** Los nombres de hook que publica SpecBox: los de este paquete y los de las versiones anteriores. */
export function knownHookNames(packaged) {
  const names = new Set(NOT_HOOKS);
  for (const path of [...Object.keys(packaged?.files ?? {}), ...Object.keys(packaged?.history ?? {})]) {
    if (!path.includes("/") && path.endsWith(".mjs")) names.add(path.slice(0, -4));
  }
  return names;
}

/** Los registros de la plantilla que faltan en el settings.json del proyecto. */
export function missingRegistrations(settings, settingsHooks) {
  const present = new Set(registrations(settings?.hooks).map((r) => `${r.event}\u0000${commandKey(r.hook.command)}`));
  return registrations(settingsHooks).filter((r) => !present.has(`${r.event}\u0000${commandKey(r.hook.command)}`));
}

/**
 * UC-12917: {evento: {hook: {matcher: [condiciones]}}} de los registros de `.claude/hooks/` de un bloque
 * `hooks`. Un registro sin `if` cuenta como "".
 */
export function hookConditions(hooks) {
  const out = {};
  for (const r of registrations(hooks)) {
    const p = parseHookCommand(r.hook?.command);
    if (!p) continue;
    const list = (((out[r.event] ??= {})[p.name] ??= {})[r.matcher ?? ""] ??= []);
    const condition = r.hook.if ?? "";
    if (!list.includes(condition)) list.push(condition);
  }
  return out;
}

const conditionsAt = (map, event, name, matcher) => map?.[event]?.[name]?.[matcher ?? ""] ?? [];

/**
 * Lo que cambia en los registros de un proyecto (UC-14805): `rewrite`, los de SpecBox con la ruta
 * relativa; `remove`, los de los scripts que no son hooks. UC-12917: `realign`, los de SpecBox cuya
 * condición es la de una versión anterior (`history`) y no la de la plantilla (`template`); pasan a
 * la de la plantilla si para ese evento, hook y matcher queda una sola que el proyecto no tenga. Con
 * `apply`, devuelve también los hooks ya cambiados (una copia: `settings` no se toca).
 */
export function settingsChanges(settings, known, { apply = false, template = {}, history = {} } = {}) {
  const rewrite = [];
  const remove = [];
  const realign = [];
  const hooks = {};
  const current = hookConditions(template);
  const present = hookConditions(settings?.hooks);
  const taken = new Set();
  for (const [event, groups] of Object.entries(settings?.hooks ?? {})) {
    const kept = [];
    for (const group of Array.isArray(groups) ? groups : []) {
      const list = [];
      for (const hook of group?.hooks ?? []) {
        const p = parseHookCommand(hook?.command);
        const where = { event, matcher: group.matcher ?? null, command: hook?.command };
        if (p && NOT_HOOKS.has(p.name)) {
          remove.push(where);
          continue;
        }
        let next = hook;
        if (p && p.relative && known.has(p.name)) {
          const to = projectCommand(p.name, p.rest);
          rewrite.push({ ...where, to });
          next = { ...next, command: to };
        }
        if (p && known.has(p.name)) {
          const target = staleConditionTarget({ event, name: p.name, matcher: group.matcher, hook, current, present, history, taken });
          if (target !== null) {
            realign.push({ ...where, from: hook.if ?? null, to: target || null });
            next = { ...next, if: target };
            if (!target) delete next.if;
          }
        }
        list.push(next);
      }
      if (list.length || !(group?.hooks ?? []).length) kept.push({ ...group, hooks: list });
    }
    if (kept.length) hooks[event] = kept;
  }
  return apply ? { rewrite, remove, realign, hooks } : { rewrite, remove, realign };
}

/**
 * La condición de la plantilla para un registro con la de una versión anterior, o null si se queda:
 * ya es la de la plantilla, la retocó el proyecto o no hay una sola que le corresponda.
 */
function staleConditionTarget({ event, name, matcher, hook, current, present, history, taken }) {
  const now = conditionsAt(current, event, name, matcher);
  const condition = hook.if ?? "";
  if (!now.length || now.includes(condition)) return null;
  if (!conditionsAt(history, event, name, matcher).includes(condition)) return null;
  const key = `${event}\u0000${name}\u0000${matcher ?? ""}`;
  const free = now.filter((c) => !conditionsAt(present, event, name, matcher).includes(c) && !taken.has(`${key}\u0000${c}`));
  if (free.length !== 1) return null;
  taken.add(`${key}\u0000${free[0]}`);
  return free[0];
}

/**
 * El estado de cada fichero de `dir` frente a los publicados (`files`): igual, sin retocar (la huella
 * de lo instalado, `installed`, o de una versión publicada, `history`), retocado, falta o retirado
 * (lo instaló una versión anterior y ya no se publica, y sigue en disco).
 */
function fileStates({ dir, files, history, installed }) {
  const out = [];
  for (const [path, published] of Object.entries(files)) {
    const local = join(dir, path);
    if (!existsSync(local)) {
      out.push({ path, state: "missing" });
      continue;
    }
    const hash = sha256(readFileSync(local));
    let state = "modified";
    if (hash === published) state = "current";
    else if (hash === installed?.[path] || (history[path] ?? []).includes(hash)) state = "updatable";
    out.push({ path, state });
  }
  for (const path of Object.keys(installed ?? {})) {
    if (!(path in files) && existsSync(join(dir, path))) out.push({ path, state: "retired" });
  }
  return out;
}

/** El estado de cada hook del proyecto frente a los publicados (AC-01), y el de cada agente (UC-15701). */
export function hooksStatus({ projectRoot, packaged }) {
  const hooksDir = join(projectRoot, ".claude", "hooks");
  const registry = readJson(join(hooksDir, REGISTRY), {});
  const hooks = fileStates({ dir: hooksDir, files: packaged.files, history: packaged.history, installed: registry.files });
  // A package without agents leaves them alone: no state, no warning, the registry keeps them.
  const agents = packaged.agents
    ? fileStates({ dir: join(projectRoot, ".claude", "agents"), files: packaged.agents.files, history: packaged.agents.history ?? {}, installed: registry.agents })
    : [];
  const settings = readJson(join(projectRoot, ".claude", "settings.json"), {});
  const settingsMissing = missingRegistrations(settings, packaged.settingsHooks).map((r) => ({
    event: r.event,
    matcher: r.matcher ?? null,
    command: r.hook.command,
  }));
  const { rewrite, remove, realign } = settingsChanges(settings, knownHookNames(packaged), settingsSources(packaged));
  return {
    version: packaged.version,
    installed_version: registry.version ?? null,
    hooks,
    agents,
    agents_missing: agents.filter((a) => a.state === "missing").map((a) => a.path),
    settings_missing: settingsMissing,
    settings_rewrite: rewrite,
    settings_remove: remove,
    settings_realign: realign,
    differs:
      hooks.some((h) => h.state !== "current") ||
      agents.some((a) => a.state !== "current") ||
      settingsMissing.length > 0 ||
      rewrite.length > 0 ||
      remove.length > 0 ||
      realign.length > 0,
  };
}

/** UC-12917: la plantilla y la historia de condiciones con las que se comparan los registros. */
const settingsSources = (packaged) => ({ template: packaged.settingsHooks ?? {}, history: packaged.settingsHistory ?? {} });

const matches = (path, wanted) => wanted.some((w) => w === path || w === path.replace(/\.mjs$/, "") || `lib/${w}` === path || `lib/${w}.mjs` === path);

/** Un agente pedido en `overwrite`: por su nombre (con o sin .md) o su ruta en el proyecto. */
const matchesAgent = (path, wanted) =>
  wanted.some((w) => w === path || w === path.replace(/\.md$/, "") || w === `.claude/agents/${path}` || w === `agents/${path}`);

/**
 * Aplica la actualización (AC-02/AC-03). `overwrite`: hooks retocados que sí se
 * sustituyen (nombre o ruta, con o sin .mjs). Devuelve qué se hizo.
 */
export function updateHooks({ projectRoot, packaged, overwrite = [], now = () => new Date().toISOString() }) {
  const status = hooksStatus({ projectRoot, packaged });
  const hooksDir = join(projectRoot, ".claude", "hooks");
  const result = {
    version: packaged.version,
    written: [],
    kept: [],
    retired: [],
    agents_written: [],
    agents_kept: [],
    agents_retired: [],
    settings_added: 0,
    settings_rewritten: 0,
    settings_removed: 0,
    settings_realigned: 0,
    settings_backup: null,
  };
  for (const { path, state } of status.hooks) {
    const source = join(packaged.dir, path);
    const local = join(hooksDir, path);
    if (state === "missing" || state === "updatable" || (state === "modified" && matches(path, overwrite))) {
      writeAtomic(local, readFileSync(source));
      result.written.push(path);
    } else if (state === "modified") {
      writeAtomic(`${local}.new`, readFileSync(source));
      result.kept.push({ path, new: `.claude/hooks/${path}.new` });
    } else if (state === "retired") {
      result.retired.push(path);
    }
  }
  // UC-15701: the agents, with the same rules, in .claude/agents/.
  const agentsDir = join(projectRoot, ".claude", "agents");
  for (const { path, state } of status.agents) {
    const local = join(agentsDir, path);
    if (state === "missing" || state === "updatable" || (state === "modified" && matchesAgent(path, overwrite))) {
      writeAtomic(local, readFileSync(join(packaged.agents.dir, path)));
      result.agents_written.push(path);
    } else if (state === "modified") {
      writeAtomic(`${local}.new`, readFileSync(join(packaged.agents.dir, path)));
      result.agents_kept.push({ path, new: `.claude/agents/${path}.new` });
    } else if (state === "retired") {
      result.agents_retired.push(path);
    }
  }
  // A retired hook (or agent) stays in the registry while it is on disk, so it keeps being listed.
  const previousRegistry = readJson(join(hooksDir, REGISTRY), {});
  const previous = previousRegistry.files ?? {};
  const files = { ...packaged.files };
  for (const path of result.retired) files[path] = previous[path];
  let agents = previousRegistry.agents;
  if (packaged.agents) {
    agents = { ...packaged.agents.files };
    for (const path of result.agents_retired) agents[path] = previousRegistry.agents?.[path];
  }
  const registry = { version: packaged.version, updated_at: now(), files };
  if (agents && Object.keys(agents).length) registry.agents = agents;
  writeAtomic(join(hooksDir, REGISTRY), `${JSON.stringify(registry, null, 2)}\n`);

  const settingsPath = join(projectRoot, ".claude", "settings.json");
  const settingsEdits = status.settings_rewrite.length || status.settings_remove.length || status.settings_realign.length;
  if (status.settings_missing.length || settingsEdits) {
    const settings = readJson(settingsPath, {});
    if (existsSync(settingsPath)) {
      result.settings_backup = ".claude/settings.json.bak";
      copyFileSync(settingsPath, `${settingsPath}.bak`);
    }
    if (settingsEdits) {
      const changed = settingsChanges(settings, knownHookNames(packaged), { apply: true, ...settingsSources(packaged) });
      settings.hooks = changed.hooks;
      result.settings_rewritten = changed.rewrite.length;
      result.settings_removed = changed.remove.length;
      result.settings_realigned = changed.realign.length;
    }
    settings.hooks ??= {};
    for (const r of missingRegistrations(settings, packaged.settingsHooks)) {
      const groups = (settings.hooks[r.event] ??= []);
      const group = groups.find((g) => (g.matcher ?? null) === (r.matcher ?? null));
      if (group) (group.hooks ??= []).push(r.hook);
      else groups.push(r.matcher === undefined ? { hooks: [r.hook] } : { matcher: r.matcher, hooks: [r.hook] });
      result.settings_added += 1;
    }
    writeAtomic(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
  }
  return result;
}

/** El settings.json de Claude Code de este usuario (`CLAUDE_CONFIG_DIR` o `~/.claude`). */
export function globalSettingsPath(env = process.env, home = env.HOME || env.USERPROFILE || homedir()) {
  return join(env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "settings.json");
}

/** Los registros de hooks de SpecBox del fichero global (rutas relativas o del proyecto). */
export function globalStatus({ settingsPath, packaged }) {
  const known = knownHookNames(packaged);
  const settings = readJson(settingsPath, null);
  const found = [];
  for (const r of registrations(settings?.hooks)) {
    const p = parseHookCommand(r.hook.command);
    if (p && known.has(p.name)) found.push({ event: r.event, matcher: r.matcher ?? null, command: r.hook.command });
  }
  return { path: settingsPath, exists: settings !== null, specbox: found };
}

/**
 * Quita del fichero global los registros de hooks de SpecBox, con una copia fechada antes. Lo demás
 * (otros hooks, permisos, modelo…) queda igual. Sin nada que quitar no escribe ni copia.
 */
export function cleanGlobal({ settingsPath, packaged, now = () => new Date() }) {
  const status = globalStatus({ settingsPath, packaged });
  if (!status.specbox.length) return { path: settingsPath, removed: [], backup: null };
  const known = knownHookNames(packaged);
  const settings = readJson(settingsPath, {});
  const stamp = now().toISOString().replace(/[-:]/g, "").replace(/\..*$/, "").replace("T", "-");
  const backup = `${settingsPath}.specbox-${stamp}.bak`;
  copyFileSync(settingsPath, backup);
  const hooks = {};
  for (const [event, groups] of Object.entries(settings.hooks ?? {})) {
    const kept = [];
    for (const group of Array.isArray(groups) ? groups : []) {
      const before = group?.hooks ?? [];
      const list = before.filter((h) => {
        const p = parseHookCommand(h?.command);
        return !(p && known.has(p.name));
      });
      if (list.length || !before.length) kept.push({ ...group, hooks: list });
    }
    if (kept.length) hooks[event] = kept;
  }
  settings.hooks = hooks;
  writeAtomic(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
  return { path: settingsPath, removed: status.specbox, backup };
}
