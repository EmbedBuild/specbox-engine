// UC-11201 — `specbox hooks status | update`: los hooks del proyecto frente a los
// publicados, sin pisar los que se cambiaron en local.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../bin/specbox.mjs";
import { REGISTRY, hooksStatus, loadPackaged, updateHooks } from "../lib/hooks.mjs";
import { runInternal } from "../lib/internal.mjs";
import { AGENTS_MANIFEST, ENGINE_ROOT, agentFiles, hookFiles, hookSource, packAgents, packHooks } from "../scripts/pack-hooks.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = (s) => createHash("sha256").update(s).digest("hex");

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** El comando de un hook con la ruta del proyecto, como lo publica la plantilla desde la 6.53.0. */
const NEW = (name, rest = "") => `node "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}.mjs"${rest}`;

const TEMPLATE = {
  hooks: {
    PreToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: NEW("a"), timeout: 5 }] }],
    PostToolUse: [{ matcher: "Read", hooks: [{ type: "command", command: NEW("c"), timeout: 3 }] }],
  },
};

/** Un engine de juguete con una etiqueta v6.20.0 (a.mjs antiguo) y su versión actual empaquetada. */
function packagedFixture() {
  const engine = mkdtempSync(join(tmpdir(), "specbox-engine-"));
  const git = (...a) => execFileSync("git", ["-C", engine, ...a], { stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "t@t");
  git("config", "user.name", "t");
  write(engine, ".claude/hooks/a.mjs", "// a v1\n");
  write(engine, ".claude/hooks/b.mjs", "// b v1\n");
  write(engine, ".claude/hooks/c.mjs", "// c\n");
  write(engine, ".claude/hooks/lib/x.mjs", "// x v1\n");
  write(engine, ".claude/hooks/lib/x.test.mjs", "// prueba: no se publica\n");
  write(engine, "templates/settings.json.template", JSON.stringify(TEMPLATE));
  git("add", "-A");
  git("commit", "-qm", "6.20.0");
  git("tag", "v6.20.0");
  write(engine, ".claude/hooks/a.mjs", "// a v2\n");
  write(engine, ".claude/hooks/b.mjs", "// b v2\n");
  write(engine, ".claude/hooks/lib/x.mjs", "// x v2\n");
  const out = join(engine, "out");
  packHooks(out, { engineRoot: engine, version: "6.29.2" });
  return { engine, packaged: loadPackaged(out) };
}

/** Un proyecto con un hook de cada clase. */
function project() {
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  write(root, ".claude/hooks/a.mjs", "// a v1\n"); // publicado en la 6.20.0, sin tocar → se actualiza
  write(root, ".claude/hooks/b.mjs", "// b v1 con mi arreglo\n"); // retocado
  write(root, ".claude/hooks/c.mjs", "// c\n"); // al día
  write(root, ".claude/hooks/z.mjs", "// z\n"); // lo instaló una versión anterior
  write(root, `.claude/hooks/${REGISTRY}`, JSON.stringify({ version: "6.20.0", files: { "z.mjs": sha("// z\n") } }));
  write(root, ".claude/settings.json", JSON.stringify({
    permissions: { allow: ["Read"] },
    hooks: { PreToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: "node mi-hook.mjs" }] }] },
  }));
  return root;
}

test("el paquete trae los hooks con su huella y el historial de las versiones publicadas", () => {
  const { engine, packaged } = packagedFixture();
  try {
    assert.equal(packaged.version, "6.29.2");
    assert.deepEqual(Object.keys(packaged.files).sort(), ["a.mjs", "b.mjs", "c.mjs", "lib/x.mjs"]);
    assert.equal(packaged.files["a.mjs"], sha("// a v2\n"));
    assert.deepEqual(packaged.history["a.mjs"], [sha("// a v1\n"), sha("// a v2\n")]);
    assert.deepEqual(packaged.settingsHooks, TEMPLATE.hooks);
  } finally {
    rmSync(engine, { recursive: true, force: true });
  }
});

test("AC-01: status lista cada hook que difiere del publicado y los registros que faltan", () => {
  const { engine, packaged } = packagedFixture();
  const root = project();
  try {
    const status = hooksStatus({ projectRoot: root, packaged });
    const states = Object.fromEntries(status.hooks.map((h) => [h.path, h.state]));
    assert.deepEqual(states, { "a.mjs": "updatable", "b.mjs": "modified", "c.mjs": "current", "lib/x.mjs": "missing", "z.mjs": "retired" });
    assert.deepEqual(status.settings_missing.map((s) => s.command), [NEW("a"), NEW("c")]);
    assert.equal(status.installed_version, "6.20.0");
    assert.equal(status.differs, true);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("AC-02: un hook retocado no se pisa; la versión nueva queda al lado y --overwrite lo sustituye", () => {
  const { engine, packaged } = packagedFixture();
  const root = project();
  try {
    const result = updateHooks({ projectRoot: root, packaged, now: () => "2026-10-28T00:00:00Z" });
    const read = (rel) => readFileSync(join(root, ".claude/hooks", rel), "utf8");
    assert.equal(read("b.mjs"), "// b v1 con mi arreglo\n");
    assert.equal(read("b.mjs.new"), "// b v2\n");
    assert.deepEqual(result.kept, [{ path: "b.mjs", new: ".claude/hooks/b.mjs.new" }]);
    assert.deepEqual(result.written.sort(), ["a.mjs", "lib/x.mjs"]);
    assert.equal(read("a.mjs"), "// a v2\n");
    assert.equal(read("z.mjs"), "// z\n"); // no se borra
    assert.deepEqual(result.retired, ["z.mjs"]);

    // settings.json: solo se añade, con copia; lo del usuario sigue.
    const settings = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
    assert.deepEqual(settings.permissions, { allow: ["Read"] });
    assert.deepEqual(settings.hooks.PreToolUse[0].hooks.map((h) => h.command), ["node mi-hook.mjs", NEW("a")]);
    assert.equal(settings.hooks.PostToolUse[0].matcher, "Read");
    assert.ok(existsSync(join(root, ".claude/settings.json.bak")));
    assert.equal(result.settings_added, 2);

    // Una segunda pasada solo ve el retocado; con --overwrite se sustituye.
    const again = hooksStatus({ projectRoot: root, packaged });
    assert.deepEqual(again.hooks.filter((h) => h.state !== "current").map((h) => `${h.path}:${h.state}`), ["b.mjs:modified", "z.mjs:retired"]);
    assert.equal(again.settings_missing.length, 0);
    updateHooks({ projectRoot: root, packaged, overwrite: ["b"] });
    assert.equal(read("b.mjs"), "// b v2\n");
    assert.equal(JSON.parse(read(REGISTRY)).version, "6.29.2");
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("AC-03: con una sola orden, sin clon del engine ni servidor, el proyecto queda con los hooks publicados", async () => {
  const { engine, packaged } = packagedFixture();
  const root = mkdtempSync(join(tmpdir(), "specbox-empty-"));
  const out = [];
  try {
    const deps = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackaged: () => packaged, cwd: root };
    assert.equal(await run(["hooks", "update"], deps), 0);
    assert.match(out[0], /frente a SpecBox 6\.29\.2 \(instalados: sin registro\)/);
    assert.match(out[0], /lib\/x\.mjs\s+falta: se instala/); // la lista sale antes de actualizar
    assert.match(out.at(-1), /Hooks actualizados a 6\.29\.2: 4 escritos/);
    const status = hooksStatus({ projectRoot: root, packaged });
    assert.equal(status.differs, false);

    out.length = 0;
    assert.equal(await run(["hooks", "status"], deps), 0);
    assert.match(out.join("\n"), /Todo al día/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("la CLI explica un retocado y cómo pasar a la versión nueva", async () => {
  const { engine, packaged } = packagedFixture();
  const root = project();
  const out = [];
  try {
    const deps = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), loadPackaged: () => packaged, cwd: root };
    await run(["hooks", "update"], deps);
    const text = out.join("\n");
    assert.match(text, /b\.mjs\s+retocado: no se toca/);
    assert.match(text, /b\.mjs: lo cambiaste tú; la versión nueva está en \.claude\/hooks\/b\.mjs\.new\. .*--overwrite b/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("las órdenes internas de la extensión dan el mismo estado y la misma actualización", async () => {
  const { engine, packaged } = packagedFixture();
  const root = project();
  try {
    const call = async (command, input) => {
      let value;
      await runInternal(command, { config: {}, store: {}, account: "", home: root, readInput: async () => input, out: (v) => { value = v; }, deps: { loadPackaged: () => packaged } });
      return value;
    };
    const status = await call("_hooks_status", { project_root: root });
    assert.equal(status.ok, true);
    assert.equal(status.hooks.find((h) => h.path === "b.mjs").state, "modified");
    const update = await call("_hooks_update", { project_root: root, overwrite: [] });
    assert.deepEqual(update.kept.map((k) => k.path), ["b.mjs"]);
    assert.deepEqual(await call("_hooks_status", {}), { ok: false, reason: "missing_project_root" });
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("el empaquetado real lleva todos los hooks del engine con su huella exacta", () => {
  const out = mkdtempSync(join(tmpdir(), "specbox-pack-"));
  try {
    packHooks(join(out, "hooks"));
    const packaged = loadPackaged(join(out, "hooks"));
    const expected = hookFiles(ENGINE_ROOT);
    assert.deepEqual(Object.keys(packaged.files), expected);
    assert.ok(expected.includes("freeform-fragment.mjs") && expected.includes("lib/utils.mjs"));
    // UC-15806 (K-04): el mapa de propiedad viaja con los hooks.
    assert.ok(expected.includes("file-ownership.md"));
    assert.ok(!expected.some((p) => p.endsWith(".test.mjs")));
    for (const rel of expected) {
      assert.equal(packaged.files[rel], sha(readFileSync(hookSource(rel))));
      assert.ok(packaged.history[rel].includes(packaged.files[rel]));
    }
    assert.ok(packaged.settingsHooks.PreToolUse.length > 0);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("el repositorio del engine no se toma por un paquete (no hay hooks empaquetados)", () => {
  assert.equal(loadPackaged(resolve(HERE, "no-existe")), null);
});

test("AC-04: la guía de actualización del engine da el comando y qué hacer con un hook retocado", () => {
  const engineRoot = resolve(HERE, "..", "..", "..");
  const guide = readFileSync(join(engineRoot, "docs", "getting-started.md"), "utf8").split("## Actualizacion del engine")[1].split("\n## ")[0];
  assert.match(guide, /npx specbox@latest hooks update/);
  assert.match(guide, /Update Project Hooks/);
  assert.match(guide, /\.mjs\.new/);
  assert.match(guide, /--overwrite <hook>/);
  const hooksGuide = readFileSync(join(engineRoot, "doc", "guides", "hooks.md"), "utf8");
  assert.match(hooksGuide, /## Cómo se actualizan en un proyecto/);
});

// ── UC-14805: los hooks se ejecutan desde cualquier carpeta ──────────────────────────────────────

const NAMES = ["a", "nb", "branch-guard", "on-session-end", "implement-checkpoint", "implement-healing"];

/** Un paquete cuya plantilla ya usa la ruta del proyecto (6.53.0). */
function packagedNewPaths() {
  const engine = mkdtempSync(join(tmpdir(), "specbox-engine-"));
  execFileSync("git", ["-C", engine, "init", "-q"], { stdio: "ignore" });
  for (const name of NAMES) write(engine, `.claude/hooks/${name}.mjs`, `// ${name}\n`);
  write(engine, ".claude/hooks/lib/x.mjs", "// x\n");
  write(engine, "templates/settings.json.template", JSON.stringify({
    hooks: {
      PreToolUse: [
        { matcher: "Write", hooks: [{ type: "command", command: NEW("a"), timeout: 5 }] },
        {
          matcher: "Bash",
          hooks: [
            { type: "command", if: "Bash(*--no-verify*)", command: NEW("nb"), timeout: 5 },
            { type: "command", if: "Bash(*push*--force*)", command: NEW("nb"), timeout: 5 },
          ],
        },
      ],
    },
  }));
  const out = join(engine, "out");
  packHooks(out, { engineRoot: engine, version: "6.53.0" });
  return { engine, packaged: loadPackaged(out) };
}

/** Un proyecto con los registros de la 6.52.0 y retoques locales. */
function projectWithOldPaths() {
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  for (const name of NAMES) write(root, `.claude/hooks/${name}.mjs`, `// ${name}\n`);
  write(root, ".claude/hooks/lib/x.mjs", "// x\n");
  write(root, ".claude/settings.json", JSON.stringify({
    permissions: { allow: ["Read"] },
    hooks: {
      PreToolUse: [
        // retocado: otro matcher, un argumento y otro tope
        { matcher: "Write|Edit", hooks: [{ type: "command", command: "node .claude/hooks/a.mjs --strict", timeout: 30 }] },
        {
          matcher: "Bash",
          hooks: [
            { type: "command", if: "Bash(*--no-verify*)", command: "node .claude/hooks/nb.mjs", timeout: 5 },
            { type: "command", if: "Bash(*push*--force*)", command: "node ./.claude/hooks/nb.mjs", timeout: 7 },
            { type: "command", command: "node scripts/mi-hook.mjs" },
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: "Bash",
          hooks: [
            { type: "command", if: "Bash(*git commit*)", command: "node .claude/hooks/implement-checkpoint.mjs", timeout: 10 },
            { type: "command", command: "node .claude/hooks/implement-healing.mjs" },
          ],
        },
      ],
    },
  }, null, 2));
  return root;
}

const commandsOf = (settings, event) => (settings.hooks?.[event] ?? []).flatMap((g) => (g.hooks ?? []).map((h) => ({ matcher: g.matcher, ...h })));

test("UC-14805 AC-03: la actualización pasa las rutas a la del proyecto en su sitio y conserva los retoques", () => {
  const { engine, packaged } = packagedNewPaths();
  const root = projectWithOldPaths();
  try {
    const status = hooksStatus({ projectRoot: root, packaged });
    assert.equal(status.hooks.every((h) => h.state === "current"), true);
    assert.equal(status.settings_rewrite.length, 3);
    assert.deepEqual(status.settings_remove.map((r) => r.command), ["node .claude/hooks/implement-checkpoint.mjs", "node .claude/hooks/implement-healing.mjs"]);
    assert.equal(status.settings_missing.length, 0, "una ruta antigua cuenta como registrada: no se duplica");
    assert.equal(status.differs, true, "un proyecto con los hooks al día pero rutas antiguas se actualiza");

    const result = updateHooks({ projectRoot: root, packaged });
    assert.equal(result.settings_rewritten, 3);
    assert.equal(result.settings_removed, 2);
    assert.equal(result.settings_added, 0);
    assert.equal(result.settings_backup, ".claude/settings.json.bak");

    const settings = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
    assert.deepEqual(settings.permissions, { allow: ["Read"] });
    const pre = commandsOf(settings, "PreToolUse");
    assert.deepEqual(pre.find((h) => h.command.includes("a.mjs")), { matcher: "Write|Edit", type: "command", command: NEW("a", " --strict"), timeout: 30 });
    const nb = pre.filter((h) => h.command.includes("nb.mjs"));
    assert.deepEqual(nb.map((h) => [h.command, h.if, h.timeout]), [[NEW("nb"), "Bash(*--no-verify*)", 5], [NEW("nb"), "Bash(*push*--force*)", 7]]);
    assert.ok(pre.some((h) => h.command === "node scripts/mi-hook.mjs"), "el hook propio sigue");
    assert.equal(pre.filter((h) => h.command.includes("a.mjs")).length, 1);
    assert.equal(commandsOf(settings, "PostToolUse").length, 0, "los scripts de /implement ya no se registran");
    assert.ok(!JSON.stringify(settings).includes("implement-"));

    // Una segunda pasada no cambia nada.
    const before = readFileSync(join(root, ".claude/settings.json"), "utf8");
    const again = hooksStatus({ projectRoot: root, packaged });
    assert.equal(again.differs, false);
    updateHooks({ projectRoot: root, packaged });
    assert.equal(readFileSync(join(root, ".claude/settings.json"), "utf8"), before);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("UC-14805 AC-03: la extensión (órdenes internas) recibe las rutas nuevas y lo que cambió", async () => {
  const { engine, packaged } = packagedNewPaths();
  const root = projectWithOldPaths();
  try {
    const call = async (command, input) => {
      let value;
      await runInternal(command, { config: {}, store: {}, account: "", home: root, readInput: async () => input, out: (v) => { value = v; }, deps: { loadPackaged: () => packaged } });
      return value;
    };
    const status = await call("_hooks_status", { project_root: root });
    assert.equal(status.differs, true);
    assert.equal(status.settings_rewrite.length, 3);
    const update = await call("_hooks_update", { project_root: root, overwrite: [] });
    assert.equal(update.settings_rewritten, 3);
    assert.equal(update.settings_removed, 2);
    const settings = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
    assert.ok(commandsOf(settings, "PreToolUse").every((h) => h.command === "node scripts/mi-hook.mjs" || h.command.startsWith('node "$CLAUDE_PROJECT_DIR/')));
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("UC-14805: hooks update --global quita del fichero global los registros de SpecBox, con copia", async () => {
  const { engine, packaged } = packagedNewPaths();
  const home = mkdtempSync(join(tmpdir(), "specbox-home-"));
  const out = [];
  const globalPath = join(home, ".claude", "settings.json");
  try {
    write(home, ".claude/settings.json", JSON.stringify({
      model: "opus",
      permissions: { allow: ["Bash(ls:*)"] },
      hooks: {
        PreToolUse: [
          { matcher: "Write", hooks: [{ type: "command", command: "node .claude/hooks/a.mjs", timeout: 5 }] },
          {
            matcher: "Bash",
            hooks: [
              { type: "command", command: `node ${home}/.claude/hooks/gh-account-guard.mjs`, timeout: 10 },
              { type: "command", if: "Bash(*--no-verify*)", command: NEW("nb"), timeout: 5 },
              { type: "command", if: "Bash(*git checkout*)", command: "node .claude/hooks/branch-guard.mjs", timeout: 5 },
            ],
          },
        ],
        PostToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node .claude/hooks/implement-healing.mjs" }] }],
        Stop: [{ hooks: [{ type: "command", command: "node .claude/hooks/on-session-end.mjs" }] }],
      },
    }, null, 2));
    const deps = { env: { LANG: "es_ES.UTF-8", HOME: home }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackaged: () => packaged, cwd: home };

    // status: lo lista y no toca nada
    const original = readFileSync(globalPath, "utf8");
    assert.equal(await run(["hooks", "status", "--global"], deps), 0);
    assert.match(out.join("\n"), /5 registros de hooks de SpecBox/);
    assert.equal(readFileSync(globalPath, "utf8"), original);

    out.length = 0;
    assert.equal(await run(["hooks", "update", "--global"], deps), 0);
    const settings = JSON.parse(readFileSync(globalPath, "utf8"));
    assert.equal(settings.model, "opus");
    assert.deepEqual(settings.permissions, { allow: ["Bash(ls:*)"] });
    const left = ["PreToolUse", "PostToolUse", "Stop"].flatMap((e) => commandsOf(settings, e)).map((h) => h.command);
    assert.deepEqual(left, [`node ${home}/.claude/hooks/gh-account-guard.mjs`], "solo queda el hook propio");
    const text = out.join("\n");
    assert.match(text, /5 registros quitados/);
    const backup = text.match(/copia en ([^)\s]+)\)/)?.[1];
    assert.ok(backup && existsSync(backup), "hay copia antes de cambiar");
    assert.equal(readFileSync(backup, "utf8"), original);
    assert.match(text, /specbox hooks update/);

    // Una segunda pasada no cambia nada ni hace otra copia.
    out.length = 0;
    const after = readFileSync(globalPath, "utf8");
    assert.equal(await run(["hooks", "update", "--global"], deps), 0);
    assert.equal(readFileSync(globalPath, "utf8"), after);
    assert.match(out.join("\n"), /no tiene registros de hooks de SpecBox/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});

// ── UC-15701: el agente de fase viaja con los hooks ──────────────────────────────────────────────

const AGENT_V1 = "---\nname: specbox-fase\n---\nv1\n";
const AGENT_V2 = "---\nname: specbox-fase\n---\nv2\n";
const AGENT_PATH = ".claude/agents/specbox-fase.md";

/** Un engine de juguete con el agente de fase en la v6.20.0 (v1) y en la versión actual (v2). */
function packagedWithAgent() {
  const engine = mkdtempSync(join(tmpdir(), "specbox-engine-"));
  const git = (...a) => execFileSync("git", ["-C", engine, ...a], { stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "t@t");
  git("config", "user.name", "t");
  write(engine, ".claude/hooks/a.mjs", "// a\n");
  write(engine, ".claude/hooks/lib/x.mjs", "// x\n");
  write(engine, ".claude/agents/specbox-fase.md", AGENT_V1);
  write(engine, ".claude/agents/README.txt", "no es un agente\n");
  write(engine, "templates/settings.json.template", JSON.stringify({ hooks: {} }));
  git("add", "-A");
  git("commit", "-qm", "6.20.0");
  git("tag", "v6.20.0");
  write(engine, ".claude/agents/specbox-fase.md", AGENT_V2);
  const pkg = join(engine, "pkg");
  packHooks(join(pkg, "hooks"), { engineRoot: engine, version: "6.58.0" });
  packAgents(join(pkg, "agents"), { engineRoot: engine, version: "6.58.0" });
  return { engine, pkg, packaged: loadPackaged(join(pkg, "hooks")) };
}

const readAgent = (root) => readFileSync(join(root, AGENT_PATH), "utf8");

test("AC-06: el paquete trae el agente de fase con su manifiesto (versión, huella e historial) y npm lo publica", () => {
  const { engine, pkg, packaged } = packagedWithAgent();
  const out = mkdtempSync(join(tmpdir(), "specbox-pack-"));
  try {
    const manifest = JSON.parse(readFileSync(join(pkg, "agents", AGENTS_MANIFEST), "utf8"));
    assert.equal(manifest.version, "6.58.0");
    assert.deepEqual(manifest.files, { "specbox-fase.md": sha(AGENT_V2) });
    assert.deepEqual(manifest.history["specbox-fase.md"], [sha(AGENT_V1), sha(AGENT_V2)]);
    assert.equal(readFileSync(join(pkg, "agents", "specbox-fase.md"), "utf8"), AGENT_V2);
    assert.deepEqual(packaged.agents.files, manifest.files);
    assert.equal(packaged.agents.dir, join(pkg, "agents"));

    // El empaquetado real: el agente del engine, byte a byte, también desde la orden de prepack.
    assert.ok(agentFiles(ENGINE_ROOT).includes("specbox-fase.md"));
    // GIT_DIR to nowhere: no tags, so no history to rebuild (the hooks' one takes ~20 s and has its own test).
    execFileSync(process.execPath, [join(HERE, "..", "scripts", "pack-hooks.mjs"), join(out, "hooks")], { stdio: "ignore", env: { ...process.env, GIT_DIR: join(out, "sin-git") } });
    const real = loadPackaged(join(out, "hooks"));
    assert.equal(real.agents.files["specbox-fase.md"], sha(readFileSync(join(ENGINE_ROOT, AGENT_PATH))));
    assert.ok(real.agents.history["specbox-fase.md"].includes(real.agents.files["specbox-fase.md"]));
    // El de la revisión por riesgo (Paso 8.5.1d de /implement) viaja igual, sin tocar el empaquetado.
    assert.equal(real.agents.files["specbox-riesgo.md"], sha(readFileSync(join(ENGINE_ROOT, ".claude/agents/specbox-riesgo.md"))));

    // npm publica la carpeta, git no la versiona y la extensión la lleva en su copia de la CLI.
    const cliDir = join(HERE, "..");
    assert.ok(JSON.parse(readFileSync(join(cliDir, "package.json"), "utf8")).files.includes("agents"));
    assert.match(readFileSync(join(cliDir, ".gitignore"), "utf8"), /^\/agents\/$/m);
    assert.match(readFileSync(join(ENGINE_ROOT, "vscode-extension", "copy-cli.mjs"), "utf8"), /packAgents\(join\(target, 'agents'\)\)/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("AC-06: hooks update instala el agente de fase junto a los hooks y lo registra", async () => {
  const { engine, packaged } = packagedWithAgent();
  const root = mkdtempSync(join(tmpdir(), "specbox-empty-"));
  const out = [];
  try {
    const status = hooksStatus({ projectRoot: root, packaged });
    assert.deepEqual(status.agents, [{ path: "specbox-fase.md", state: "missing" }]);
    assert.deepEqual(status.agents_missing, ["specbox-fase.md"]);
    assert.equal(status.differs, true);

    const deps = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackaged: () => packaged, cwd: root };
    assert.equal(await run(["hooks", "update"], deps), 0);
    assert.match(out.at(-1), /Hooks actualizados a 6\.58\.0: 2 escritos/);
    assert.match(out.at(-1), /\.claude\/agents: 1 agentes escritos \(specbox-fase\.md\)/);
    assert.equal(readAgent(root), AGENT_V2);
    assert.ok(existsSync(join(root, ".claude/hooks/a.mjs")), "junto a los hooks");
    const registry = JSON.parse(readFileSync(join(root, ".claude/hooks", REGISTRY), "utf8"));
    assert.deepEqual(registry.agents, { "specbox-fase.md": sha(AGENT_V2) });

    const again = hooksStatus({ projectRoot: root, packaged });
    assert.deepEqual(again.agents, [{ path: "specbox-fase.md", state: "current" }]);
    assert.deepEqual(again.agents_missing, []);
    assert.equal(again.differs, false);

    // Con los hooks al día, solo el agente que falta basta para que hooks update lo reponga.
    rmSync(join(root, AGENT_PATH));
    const onlyAgent = hooksStatus({ projectRoot: root, packaged });
    assert.ok(onlyAgent.hooks.every((h) => h.state === "current"));
    assert.equal(onlyAgent.differs, true);
    out.length = 0;
    assert.equal(await run(["hooks", "update"], deps), 0);
    assert.match(out.at(-1), /Hooks actualizados a 6\.58\.0: 0 escritos[\s\S]*1 agentes escritos/);
    assert.equal(readAgent(root), AGENT_V2);

    // Un paquete sin agentes no los toca, no avisa y conserva su registro.
    const noAgents = { ...packaged, agents: null };
    const plain = hooksStatus({ projectRoot: root, packaged: noAgents });
    assert.deepEqual(plain.agents, []);
    assert.equal(plain.differs, false);
    updateHooks({ projectRoot: root, packaged: noAgents });
    assert.deepEqual(JSON.parse(readFileSync(join(root, ".claude/hooks", REGISTRY), "utf8")).agents, { "specbox-fase.md": sha(AGENT_V2) });
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("AC-06: un agente retocado no se pisa (la versión nueva queda en .new, --overwrite lo sustituye) y uno antiguo sin retocar se actualiza", () => {
  const { engine, packaged } = packagedWithAgent();
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  const other = mkdtempSync(join(tmpdir(), "specbox-project-"));
  try {
    updateHooks({ projectRoot: root, packaged });
    write(root, AGENT_PATH, `${AGENT_V2}mi regla\n`);
    write(root, ".claude/agents/viejo.md", "retirado\n");
    const registry = JSON.parse(readFileSync(join(root, ".claude/hooks", REGISTRY), "utf8"));
    registry.agents["viejo.md"] = sha("retirado\n");
    write(root, `.claude/hooks/${REGISTRY}`, JSON.stringify(registry));

    const status = hooksStatus({ projectRoot: root, packaged });
    assert.deepEqual(status.agents, [{ path: "specbox-fase.md", state: "modified" }, { path: "viejo.md", state: "retired" }]);
    const result = updateHooks({ projectRoot: root, packaged });
    assert.equal(readAgent(root), `${AGENT_V2}mi regla\n`);
    assert.equal(readFileSync(join(root, `${AGENT_PATH}.new`), "utf8"), AGENT_V2);
    assert.deepEqual(result.agents_kept, [{ path: "specbox-fase.md", new: `${AGENT_PATH}.new` }]);
    assert.deepEqual(result.agents_retired, ["viejo.md"]);
    assert.ok(existsSync(join(root, ".claude/agents/viejo.md")), "un retirado no se borra");

    // La extensión ofrece la ruta del proyecto; la CLI acepta también el nombre sin .md.
    for (const name of [AGENT_PATH, "specbox-fase"]) {
      write(root, AGENT_PATH, "retocado\n");
      updateHooks({ projectRoot: root, packaged, overwrite: [name] });
      assert.equal(readAgent(root), AGENT_V2, `--overwrite ${name}`);
    }

    // Sin registro, la huella de una versión publicada (v1 en la 6.20.0) cuenta como sin retocar.
    write(other, AGENT_PATH, AGENT_V1);
    assert.deepEqual(hooksStatus({ projectRoot: other, packaged }).agents, [{ path: "specbox-fase.md", state: "updatable" }]);
    assert.deepEqual(updateHooks({ projectRoot: other, packaged }).agents_written, ["specbox-fase.md"]);
    assert.equal(readAgent(other), AGENT_V2);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
  }
});

test("AC-06: el diagnóstico de hooks avisa si falta el agente de fase y nombra specbox hooks update (CLI y extensión)", async () => {
  const { engine, packaged } = packagedWithAgent();
  const root = mkdtempSync(join(tmpdir(), "specbox-empty-"));
  try {
    const status = async (lang) => {
      const out = [];
      const deps = { env: { LANG: lang }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackaged: () => packaged, cwd: root };
      assert.equal(await run(["hooks", "status"], deps), 0);
      return out.join("\n");
    };
    const es = await status("es_ES.UTF-8");
    assert.match(es, /Aviso: falta el agente \.claude\/agents\/specbox-fase\.md; \/implement lanza sus fases con él\. Se instala con specbox hooks update\./);
    assert.match(await status("en_US.UTF-8"), /Warning: the agent \.claude\/agents\/specbox-fase\.md is missing.*specbox hooks update/);
    assert.ok(!existsSync(join(root, AGENT_PATH)), "status no instala nada");

    // Las órdenes internas que usa la extensión dan el aviso y lo instalan.
    const call = async (command, input) => {
      let value;
      await runInternal(command, { config: {}, store: {}, account: "", home: root, readInput: async () => input, out: (v) => { value = v; }, deps: { loadPackaged: () => packaged } });
      return value;
    };
    const st = await call("_hooks_status", { project_root: root });
    assert.deepEqual(st.agents_missing, ["specbox-fase.md"]);
    const update = await call("_hooks_update", { project_root: root, overwrite: [] });
    assert.deepEqual(update.agents_written, ["specbox-fase.md"]);
    assert.equal(readAgent(root), AGENT_V2);
    assert.doesNotMatch(await status("es_ES.UTF-8"), /falta el agente/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

// ── UC-17703: la señal de espera llega a los proyectos que ya tenían hooks

test("UC-17703: hooks update añade los tres registros de stop-reason-guard y lo que el proyecto tenía sigue igual", () => {
  const out = mkdtempSync(join(tmpdir(), "specbox-pack-"));
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  const esNuevo = (h) => h.command.includes("stop-reason-guard");
  /** Los registros sin los nuevos: los de la versión anterior. */
  const sinNuevos = (hooks) => Object.fromEntries(Object.entries(hooks).map(([evento, grupos]) => [
    evento,
    grupos.map((g) => ({ ...g, hooks: g.hooks.filter((h) => !esNuevo(h)) })).filter((g) => g.hooks.length > 0),
  ]));
  try {
    packHooks(join(out, "hooks"));
    const packaged = loadPackaged(join(out, "hooks"));
    const antes = sinNuevos(packaged.settingsHooks);
    antes.Stop.push({ hooks: [{ type: "command", command: "node scripts/mio.mjs" }] });
    write(root, ".claude/settings.json", JSON.stringify({ hooks: antes }, null, 2));

    updateHooks({ projectRoot: root, packaged });
    const { hooks } = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
    const nuevos = Object.entries(hooks).flatMap(([evento, grupos]) =>
      grupos.filter((g) => g.hooks.some(esNuevo)).map((g) => [evento, g.matcher || "todo"]));
    assert.deepEqual(nuevos, [["PreToolUse", "AskUserQuestion"], ["PostToolUse", "AskUserQuestion"], ["Stop", "todo"]]);
    assert.deepEqual(sinNuevos(hooks), antes);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("UC-17702: hooks update añade stop-wait con su asyncRewake y su timeout", () => {
  const out = mkdtempSync(join(tmpdir(), "specbox-pack-"));
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  try {
    packHooks(join(out, "hooks"));
    const packaged = loadPackaged(join(out, "hooks"));
    const antes = structuredClone(packaged.settingsHooks);
    for (const g of antes.Stop) g.hooks = g.hooks.filter((h) => !h.command.includes("stop-wait"));
    write(root, ".claude/settings.json", JSON.stringify({ hooks: antes }, null, 2));
    updateHooks({ projectRoot: root, packaged });
    const { hooks } = JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
    const nuevos = hooks.Stop.flatMap((g) => g.hooks).filter((h) => h.command.includes("stop-wait"));
    assert.deepEqual(nuevos.map((h) => [h.asyncRewake, h.timeout]), [[true, 86400]]);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

// ── UC-12917: hooks update realinea el `if` de un registro que publicó SpecBox ───────────────────

/** La plantilla con el `if` de uc-lifecycle-guard que se le pasa (el de la 6.58 o el de la 6.59). */
const lifecycleTemplate = (lifecycleIf) => ({
  hooks: {
    PostToolUse: [
      { matcher: "Bash", hooks: [{ type: "command", if: lifecycleIf, command: NEW("uc-lifecycle-guard"), timeout: 10 }] },
      { matcher: "Write", hooks: [{ type: "command", if: "Write(src/**)", command: NEW("spec-guard"), timeout: 5 }] },
    ],
  },
});

/** Un engine con la etiqueta v6.58.0 (el aviso al hacer push) y la plantilla actual (al abrir la PR). */
function packagedLifecycle() {
  const engine = mkdtempSync(join(tmpdir(), "specbox-engine-"));
  const git = (...a) => execFileSync("git", ["-C", engine, ...a], { stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "t@t");
  git("config", "user.name", "t");
  for (const name of ["uc-lifecycle-guard", "spec-guard"]) write(engine, `.claude/hooks/${name}.mjs`, `// ${name}\n`);
  write(engine, ".claude/hooks/lib/x.mjs", "// x\n");
  write(engine, "templates/settings.json.template", JSON.stringify(lifecycleTemplate("Bash(*git push*)")));
  git("add", "-A");
  git("commit", "-qm", "6.58.0");
  git("tag", "v6.58.0");
  write(engine, "templates/settings.json.template", JSON.stringify(lifecycleTemplate("Bash(*gh pr create*)")));
  const out = join(engine, "out");
  packHooks(out, { engineRoot: engine, version: "6.59.0" });
  return { engine, packaged: loadPackaged(out) };
}

test("UC-12917: hooks update cambia el if que publicó una versión anterior y conserva el que se retocó en local", () => {
  const { engine, packaged } = packagedLifecycle();
  const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
  try {
    for (const name of ["uc-lifecycle-guard", "spec-guard"]) write(root, `.claude/hooks/${name}.mjs`, `// ${name}\n`);
    write(root, ".claude/hooks/lib/x.mjs", "// x\n");
    // El proyecto tiene el registro de la 6.58.0 y un `if` de spec-guard más ancho, puesto a propósito.
    const local = lifecycleTemplate("Bash(*git push*)");
    local.hooks.PostToolUse[1].hooks[0].if = "Write(**/src/**)";
    write(root, ".claude/settings.json", JSON.stringify({ permissions: { allow: ["Read"] }, ...local }, null, 2));

    const status = hooksStatus({ projectRoot: root, packaged });
    updateHooks({ projectRoot: root, packaged });
    const post = commandsOf(JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8")), "PostToolUse");
    const lifecycle = post.find((h) => h.command.includes("uc-lifecycle-guard"));
    assert.equal(lifecycle.if, "Bash(*gh pr create*)", "el aviso de la UC salta al abrir la PR, como en la plantilla");
    assert.equal(lifecycle.timeout, 10);
    assert.equal(post.find((h) => h.command.includes("spec-guard")).if, "Write(**/src/**)", "el if retocado en local se queda");
    assert.equal(post.filter((h) => h.command.includes("uc-lifecycle-guard")).length, 1, "no se duplica el registro");

    assert.equal(status.differs, true, "con los ficheros al día, un if antiguo es una diferencia");
    assert.deepEqual(status.settings_realign?.map((r) => [r.from, r.to]), [["Bash(*git push*)", "Bash(*gh pr create*)"]]);

    // Una segunda pasada no cambia nada.
    const before = readFileSync(join(root, ".claude/settings.json"), "utf8");
    assert.equal(hooksStatus({ projectRoot: root, packaged }).differs, false);
    updateHooks({ projectRoot: root, packaged });
    assert.equal(readFileSync(join(root, ".claude/settings.json"), "utf8"), before);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("UC-12918: hooks status y hooks update dicen cuántas condiciones de hooks pasan a la actual, en español y en inglés", async () => {
  const { engine, packaged } = packagedLifecycle();
  const roots = [];
  /** Un proyecto con los ficheros al día y el registro de uc-lifecycle-guard de la 6.58.0. */
  const proyecto = () => {
    const root = mkdtempSync(join(tmpdir(), "specbox-project-"));
    roots.push(root);
    for (const name of ["uc-lifecycle-guard", "spec-guard"]) write(root, `.claude/hooks/${name}.mjs`, `// ${name}\n`);
    write(root, ".claude/hooks/lib/x.mjs", "// x\n");
    write(root, ".claude/settings.json", JSON.stringify(lifecycleTemplate("Bash(*git push*)"), null, 2));
    return root;
  };
  const cli = async (args, lang, root) => {
    const out = [];
    const deps = { env: { LANG: lang }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackaged: () => packaged, cwd: root };
    assert.equal(await run(args, deps), 0);
    return out.join("\n");
  };
  try {
    const es = proyecto();
    const statusEs = await cli(["hooks", "status"], "es_ES.UTF-8", es);
    assert.match(statusEs, /\.claude\/settings\.json: 1 condiciones de hooks de una versión anterior pasan a la actual \(las tuyas siguen\)/);
    const updateEs = await cli(["hooks", "update"], "es_ES.UTF-8", es);
    assert.match(updateEs, /\.claude\/settings\.json: 1 condiciones de hooks puestas al día; las tuyas siguen \(copia en .*settings\.json\.bak\)/);

    const en = proyecto();
    const statusEn = await cli(["hooks", "status"], "en_US.UTF-8", en);
    assert.match(statusEn, /\.claude\/settings\.json: 1 hook conditions from an older version will switch to the current one \(yours stay\)/);
    const updateEn = await cli(["hooks", "update"], "en_US.UTF-8", en);
    assert.match(updateEn, /\.claude\/settings\.json: 1 hook conditions updated to the current version; yours stay \(copy in .*settings\.json\.bak\)/);

    // Al día, no se nombran condiciones.
    assert.doesNotMatch(await cli(["hooks", "status"], "es_ES.UTF-8", es), /condiciones de hooks/);
  } finally {
    rmSync(engine, { recursive: true, force: true });
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  }
});
