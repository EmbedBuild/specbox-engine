// US-160 — el arnés de las pruebas de `specbox actualizar`: un engine de juguete con su copia gestionada,
// una carpeta de skills de Claude Code, un proyecto con los hooks de la versión de antes y `npm` y `code`
// simulados (git va de verdad, en carpetas temporales). Nunca la red ni la máquina de quien prueba.
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../../bin/specbox.mjs";
import { runActualizar } from "../../lib/actualizar.mjs";
import { REGISTRY, projectCommand } from "../../lib/hooks.mjs";
import { messages } from "../../lib/messages.mjs";
import { engineRepo, head, huella, sha, write } from "./engine-repo.mjs";

export const realRun = (cmd, args, o = {}) => {
  try {
    const stdout = execFileSync(cmd, args, { cwd: o.cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    return { code: typeof err.status === "number" ? err.status : 127, stdout: String(err.stdout ?? ""), stderr: String(err.stderr ?? "") };
  }
};

/**
 * Un paquete de hooks de la 6.59.2: a (sustituible), b (retocado en el proyecto), c (al día). Con
 * `completo`, también el agente specbox-fase y el registro de a.mjs en el settings.json de la plantilla.
 */
export function packaged(dir, { completo = false } = {}) {
  write(dir, "a.mjs", "// a v2\n");
  write(dir, "b.mjs", "// b v2\n");
  write(dir, "c.mjs", "// c\n");
  let agents = null;
  if (completo) {
    write(dir, "../agents/specbox-fase.md", "fase v2\n");
    agents = { dir: join(dir, "..", "agents"), files: { "specbox-fase.md": sha("fase v2\n") }, history: { "specbox-fase.md": [sha("fase v1\n")] } };
  }
  return {
    version: "6.59.2",
    dir,
    files: { "a.mjs": sha("// a v2\n"), "b.mjs": sha("// b v2\n"), "c.mjs": sha("// c\n") },
    history: { "a.mjs": [sha("// a v1\n")], "b.mjs": [sha("// b v1\n")] },
    settingsHooks: completo ? { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: projectCommand("a") }] }] } : {},
    settingsHistory: {},
    agents,
  };
}

/** Los sensores de pantalla de la 6.59.2 (UC-14801): uno solo, sensor.mjs. */
export function packagedE2e(dir) {
  write(dir, "sensor.mjs", "// sensor v2\n");
  return { dir, version: "6.59.2", files: { "sensor.mjs": sha("// sensor v2\n") } };
}

/**
 * Un proyecto con los hooks de la 6.59.1: a sin tocar, b retocado, c al día y z que ya no se publica.
 * Con `completo`, el agente specbox-fase de la 6.59.1; con `e2e`, una e2e de Playwright con los sensores
 * de la 6.59.1; con `git`, un repo con todo en un commit.
 */
export function proyecto(base = tmpdir(), { completo = false, e2e = false, git = false } = {}) {
  const root = mkdtempSync(join(base, "proyecto-"));
  write(root, ".claude/hooks/a.mjs", "// a v1\n");
  write(root, ".claude/hooks/b.mjs", "// b v1 con mi arreglo\n");
  write(root, ".claude/hooks/c.mjs", "// c\n");
  write(root, ".claude/hooks/z.mjs", "// z\n");
  const registro = { version: "6.59.1", files: { "z.mjs": sha("// z\n"), "a.mjs": sha("// a v1\n") } };
  if (completo) {
    write(root, ".claude/agents/specbox-fase.md", "fase v1\n");
    registro.agents = { "specbox-fase.md": sha("fase v1\n") };
  }
  write(root, `.claude/hooks/${REGISTRY}`, JSON.stringify(registro));
  write(root, ".claude/settings.json", JSON.stringify({ hooks: {} }));
  if (e2e) {
    write(root, "playwright.config.ts", "export default {};\n");
    write(root, "e2e/specbox/sensor.mjs", "// sensor v1\n");
    write(root, "e2e/specbox/.specbox-e2e.json", JSON.stringify({ version: "6.59.1", files: { "sensor.mjs": sha("// sensor v1\n") } }));
  }
  if (git) {
    const g = (...args) => execFileSync("git", ["-C", root, ...args], { stdio: "ignore" });
    g("init", "-q", "-b", "main");
    g("config", "user.email", "t@t");
    g("config", "user.name", "t");
    g("add", "-A");
    g("commit", "-qm", "inicio");
  }
  return root;
}

/**
 * Arnés. npm dice `npmLatest` y tiene la CLI del sistema en `cliGlobal`; `code` tiene la extensión en
 * `extension` (null: no hay `code`). `cliInstala` y `extInstala` dicen cómo acaba instalar
 * («ok», «eacces», «falla»). `enlaces` son las skills que la copia enlazó en su día. `envolver` recibe
 * el `run` de verdad y devuelve otro (para simular un git que no hace lo que dice).
 */
export function harness({
  version = "6.59.2", npmLatest = "6.59.2", cliGlobal = "6.58.1", extension = "6.59.2", sinCopia = false,
  copiaEn = "v6.59.1", sinCambiarPlan = false, env: extraEnv = {}, red = true, base,
  cliInstala = "ok", extInstala = "ok", enlaces = ["plan", "prd", "vieja"], envolver = (r) => r,
  completo = false, e2e = false, git = false, root: rootDado = null,
  changelogLargo = false, changelogRemoto = null, ahora = null, lang = "es",
} = {}) {
  const repo = engineRepo({ sinCopia, copiaEn, sinCambiarPlan, changelogLargo });
  const claude = mkdtempSync(join(tmpdir(), "claude-config-"));
  const skills = join(claude, "skills");
  write(skills, ".keep", "");
  if (!sinCopia) for (const s of enlaces) symlinkSync(join(repo.copia, ".claude", "skills", s), join(skills, s));
  write(skills, "mia/SKILL.md", "mía\n");
  const root = rootDado ?? proyecto(base, { completo, e2e, git });
  const out = [];
  const calls = [];
  const estado = { cliGlobal, extension };
  const simulado = (cmd, args, o) => {
    calls.push([cmd, ...args]);
    if (cmd === "npm" && args[0] === "ls") {
      return estado.cliGlobal
        ? { code: 0, stdout: JSON.stringify({ dependencies: { specbox: { version: estado.cliGlobal } } }), stderr: "" }
        : { code: 1, stdout: "{}", stderr: "" };
    }
    if (cmd === "npm" && args[0] === "i") {
      if (cliInstala === "eacces") return { code: 243, stdout: "", stderr: "npm ERR! code EACCES\nnpm ERR! Error: EACCES: permission denied\n" };
      if (cliInstala === "falla") return { code: 1, stdout: "", stderr: "npm ERR! network\n" };
      estado.cliGlobal = args[2].split("@")[1];
      return { code: 0, stdout: "", stderr: "" };
    }
    if (cmd === "code" && estado.extension === null) return { code: 127, stdout: "", stderr: "" };
    if (cmd === "code" && args[0] === "--install-extension") {
      if (extInstala !== "ok") return { code: 1, stdout: "", stderr: "Failed Installing Extensions\n" };
      estado.extension = args[1].split("@")[1];
      return { code: 0, stdout: "", stderr: "" };
    }
    if (cmd === "code") {
      return { code: 0, stdout: `otra.extension@1.0.0\n${estado.extension ? `embedbuild.specbox-engine@${estado.extension}\n` : ""}`, stderr: "" };
    }
    return realRun(cmd, args, o);
  };
  const deps = {
    env: { LANG: lang === "es" ? "es_ES.UTF-8" : "en_US.UTF-8", SPECBOX_HOME: repo.home, CLAUDE_CONFIG_DIR: claude, ...extraEnv },
    print: (l) => out.push(l),
    printErr: (l) => out.push(`ERR ${l}`),
    t: messages(lang),
    ahora: ahora ? () => new Date(ahora) : undefined,
    version,
    packaged: packaged(join(mkdtempSync(join(tmpdir(), "paquete-")), "hooks"), { completo }),
    packagedE2e: e2e ? packagedE2e(mkdtempSync(join(tmpdir(), "paquete-e2e-"))) : null,
    engineRepoUrl: red ? repo.origin : join(repo.origin, "no-existe"),
    fetchImpl: async (url) => {
      calls.push(["fetch", url]);
      if (!red) throw new Error("sin red");
      if (url.includes("raw.githubusercontent.com")) {
        return changelogRemoto ? { ok: true, status: 200, text: async () => changelogRemoto } : { ok: false, status: 404 };
      }
      return { ok: true, status: 200, json: async () => ({ version: npmLatest }) };
    },
    run: envolver(simulado),
    relanzar: ({ version: v, argv, env }) => {
      calls.push(["relanzar", v, ...argv, env.SPECBOX_ACTUALIZAR_RELANZADA]);
      return 0;
    },
  };
  const huellas = () => [huella(repo.copia), sinCopia ? "" : head(repo.copia), huella(skills), huella(join(root, ".claude"))];
  return { repo, root, skills, out, calls, deps, estado, huellas, texto: () => out.join("\n") };
}

/** `specbox actualizar` con las opciones de `argv` sobre el proyecto del arnés. */
export const actualizar = (h, argv = ["actualizar"]) =>
  runActualizar({ ...parseArgs(argv), projectRoot: h.root, argv }, h.deps);
