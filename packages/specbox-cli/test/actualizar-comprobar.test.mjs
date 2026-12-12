// UC-16001 — `specbox actualizar --comprobar` dice qué cambiaría sin tocar nada.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseArgs } from "../bin/specbox.mjs";
import { runActualizar } from "../lib/actualizar.mjs";
import { REGISTRY } from "../lib/hooks.mjs";
import { messages } from "../lib/messages.mjs";
import { ultimaPublicada } from "../lib/version-publicada.mjs";
import { engineRepo, head, huella, sha, write } from "./helpers/engine-repo.mjs";

const realRun = (cmd, args, o = {}) => {
  try {
    const stdout = execFileSync(cmd, args, { cwd: o.cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    return { code: typeof err.status === "number" ? err.status : 127, stdout: String(err.stdout ?? ""), stderr: String(err.stderr ?? "") };
  }
};

/** Un paquete de hooks de la 6.59.2: a (sustituible), b (retocado en el proyecto), c (al día). */
function packaged(dir) {
  write(dir, "a.mjs", "// a v2\n");
  write(dir, "b.mjs", "// b v2\n");
  write(dir, "c.mjs", "// c\n");
  return {
    version: "6.59.2",
    dir,
    files: { "a.mjs": sha("// a v2\n"), "b.mjs": sha("// b v2\n"), "c.mjs": sha("// c\n") },
    history: { "a.mjs": [sha("// a v1\n")], "b.mjs": [sha("// b v1\n")] },
    settingsHooks: {},
    settingsHistory: {},
    agents: null,
  };
}

/** Un proyecto con los hooks de la 6.59.1: a sin tocar, b retocado, c al día y z que ya no se publica. */
function proyecto(base = tmpdir()) {
  const root = mkdtempSync(join(base, "proyecto-"));
  write(root, ".claude/hooks/a.mjs", "// a v1\n");
  write(root, ".claude/hooks/b.mjs", "// b v1 con mi arreglo\n");
  write(root, ".claude/hooks/c.mjs", "// c\n");
  write(root, ".claude/hooks/z.mjs", "// z\n");
  write(root, `.claude/hooks/${REGISTRY}`, JSON.stringify({ version: "6.59.1", files: { "z.mjs": sha("// z\n"), "a.mjs": sha("// a v1\n") } }));
  write(root, ".claude/settings.json", JSON.stringify({ hooks: {} }));
  return root;
}

/** Arnés: npm dice `npmLatest`, la CLI del sistema está en `cliGlobal`, `code` devuelve `extension`. */
function harness({ version = "6.59.2", npmLatest = "6.59.2", cliGlobal = "6.58.1", extension = "6.59.2", sinCopia = false, env: extraEnv = {}, red = true, base } = {}) {
  const repo = engineRepo({ sinCopia });
  const claude = mkdtempSync(join(tmpdir(), "claude-config-"));
  const skills = join(claude, "skills");
  write(skills, ".keep", "");
  if (!sinCopia) {
    // La copia enlazó plan, prd y vieja en su día; «mia» es una skill propia de la persona.
    for (const s of ["plan", "prd", "vieja"]) symlinkSync(join(repo.copia, ".claude", "skills", s), join(skills, s));
  }
  write(skills, "mia/SKILL.md", "mía\n");
  const root = proyecto(base);
  const out = [];
  const calls = [];
  const deps = {
    env: { LANG: "es_ES.UTF-8", SPECBOX_HOME: repo.home, CLAUDE_CONFIG_DIR: claude, ...extraEnv },
    print: (l) => out.push(l),
    printErr: (l) => out.push(`ERR ${l}`),
    t: messages("es"),
    version,
    packaged: packaged(mkdtempSync(join(tmpdir(), "paquete-"))),
    engineRepoUrl: red ? repo.origin : join(repo.origin, "no-existe"),
    fetchImpl: async (url) => {
      calls.push(["fetch", url]);
      if (!red) throw new Error("sin red");
      return { ok: true, status: 200, json: async () => ({ version: npmLatest }) };
    },
    run: (cmd, args, o) => {
      calls.push([cmd, ...args]);
      if (cmd === "npm") return cliGlobal ? { code: 0, stdout: JSON.stringify({ dependencies: { specbox: { version: cliGlobal } } }), stderr: "" } : { code: 1, stdout: "{}", stderr: "" };
      if (cmd === "code") return extension === null ? { code: 127, stdout: "", stderr: "" } : { code: 0, stdout: `otra.extension@1.0.0\n${extension ? `embedbuild.specbox-engine@${extension}\n` : ""}`, stderr: "" };
      return realRun(cmd, args, o);
    },
    relanzar: ({ version: v, argv, env }) => {
      calls.push(["relanzar", v, ...argv, env.SPECBOX_ACTUALIZAR_RELANZADA]);
      return 0;
    },
  };
  const huellas = () => [huella(repo.copia), sinCopia ? "" : head(repo.copia), huella(skills), huella(join(root, ".claude"))];
  return { repo, root, skills, out, calls, deps, huellas };
}

const comprobar = (h, argv = ["actualizar", "--comprobar"]) =>
  runActualizar({ ...parseArgs(argv), comprobar: true, projectRoot: h.root, argv }, h.deps);

test("AC-01: --comprobar enseña la versión de cada pieza y la última publicada", async () => {
  const h = harness({ extension: "6.59.2" });
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /6\.59\.2/);
  assert.match(text, /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /CLI instalada\s+6\.58\.1 → 6\.59\.2/);
  assert.match(text, /Extensión de VSCode\s+6\.59\.2 \(al día\)/);
  assert.match(text, /Hooks del proyecto\s+6\.59\.1 → 6\.59\.2/);
});

test("AC-02: --comprobar lista skills y hooks y no cambia nada", async () => {
  const h = harness();
  const antes = h.huellas();
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /Skills\s+\+1 ~1 −1/);
  assert.match(text, /nueva/);
  assert.match(text, /plan/);
  assert.match(text, /vieja/);
  assert.match(text, /1 se escribirían/); // a.mjs
  assert.match(text, /1 retocado se conservaría/); // b.mjs
  assert.match(text, /1 ya no se publica/); // z.mjs
  assert.match(text, /no se ha tocado nada/);
  assert.deepEqual(h.huellas(), antes);
});

test("AC-03: sin red, «no se pudo saber la última versión», código 1 y nada tocado", async () => {
  const h = harness({ red: false });
  const antes = h.huellas();
  const code = await comprobar(h);
  assert.equal(code, 1);
  assert.match(h.out.join("\n"), /no se pudo saber la última versión/);
  assert.deepEqual(h.huellas(), antes);
  assert.ok(!h.calls.some((c) => c[0] === "npm" || c[0] === "code"), "no mira las piezas");
});

test("AC-04: una CLI anterior se relanza con la última antes de mirar nada", async () => {
  const h = harness({ version: "6.58.1" });
  const antes = h.huellas();
  const code = await comprobar(h);
  assert.equal(code, 0);
  const relanzada = h.calls.find((c) => c[0] === "relanzar");
  assert.deepEqual(relanzada, ["relanzar", "6.59.2", "actualizar", "--comprobar", "1"]);
  assert.ok(!h.calls.some((c) => c[0] === "npm" || c[0] === "code"), "no mira las piezas antes de relanzar");
  assert.deepEqual(h.huellas(), antes);
});

test("AC-04: el informe dice qué versión de la orden hizo el trabajo y desde cuál se relanzó", async () => {
  const h = harness({ env: { SPECBOX_ACTUALIZAR_RELANZADA: "1", SPECBOX_ACTUALIZAR_DESDE: "6.58.1" } });
  await comprobar(h);
  assert.match(h.out.join("\n"), /orden 6\.59\.2 \(relanzada desde 6\.58\.1\)/);
});

test("la relanzada no entra en bucle: si sigue siendo anterior, para con «no se pudo usar la X»", async () => {
  const h = harness({ version: "6.58.1", env: { SPECBOX_ACTUALIZAR_RELANZADA: "1" } });
  const code = await comprobar(h);
  assert.equal(code, 1);
  assert.match(h.out.join("\n"), /no se pudo usar la 6\.59\.2/);
  assert.ok(!h.calls.some((c) => c[0] === "relanzar"));
});

test("sin piezas instaladas: cada pieza sale «no instalada», sin error", async () => {
  const h = harness({ sinCopia: true, cliGlobal: null, extension: null });
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /Copia del engine\s+no instalada/);
  assert.match(text, /CLI instalada\s+no instalada/);
  assert.match(text, /Extensión de VSCode\s+no instalada/);
  assert.doesNotMatch(text, /ERR/);
});

test("prerelease y fuentes distintas: se ignoran las prereleases y se usa la menor, con las dos en el informe", async () => {
  const repo = engineRepo({ sinCopia: true });
  const run = (cmd, args) => realRun(cmd, args);
  const beta = await ultimaPublicada({ fetchImpl: async () => ({ ok: true, json: async () => ({ version: "6.60.0-beta.1" }) }), run, url: repo.origin });
  assert.equal(beta.version, "6.59.2");
  assert.equal(beta.npm, null);
  const distintas = await ultimaPublicada({ fetchImpl: async () => ({ ok: true, json: async () => ({ version: "6.59.1" }) }), run, url: repo.origin });
  assert.deepEqual([distintas.version, distintas.npm, distintas.etiqueta], ["6.59.1", "6.59.1", "6.59.2"]);
  const h = harness({ npmLatest: "6.59.1" });
  await comprobar(h);
  assert.match(h.out.join("\n"), /npm 6\.59\.1 · etiqueta v6\.59\.2/);
});

test("ruta con espacios y acentos: la relanzada recibe la ruta intacta", async () => {
  const base = mkdtempSync(join(tmpdir(), "Potencia Digital Extremadura ñ "));
  const h = harness({ version: "6.58.1", base });
  const argv = ["actualizar", "--comprobar", "--project", h.root];
  await runActualizar({ ...parseArgs(argv), comprobar: true, projectRoot: h.root, argv }, h.deps);
  const relanzada = h.calls.find((c) => c[0] === "relanzar");
  assert.ok(relanzada.includes(h.root), `la ruta llega entera: ${relanzada}`);
  assert.match(h.root, /Potencia Digital Extremadura ñ/);
});

test("parseArgs entiende actualizar y sus opciones en español y en inglés", () => {
  const es = parseArgs(["actualizar", "--comprobar", "--satelites", "--todos", "--rama"]);
  assert.deepEqual([es.command, es.comprobar, es.satelites, es.todos, es.rama], ["actualizar", true, true, true, true]);
  const en = parseArgs(["update", "--check", "--satellites", "--all", "--branch"]);
  assert.deepEqual([en.command, en.comprobar, en.satelites, en.todos, en.rama], ["update", true, true, true, true]);
});
