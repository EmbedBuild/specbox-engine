// UC-16003 — `specbox actualizar` deja el proyecto en la última versión: hooks, registros de
// settings.json, agentes y sensores de la e2e, sin pisar lo retocado, sin commits y con la lista de
// ficheros que cambiaron.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { REGISTRY } from "../lib/hooks.mjs";
import { versionDeCopia } from "../lib/copia-gestionada.mjs";
import { actualizar, harness } from "./helpers/actualizar-arnes.mjs";
import { huella, sha, write } from "./helpers/engine-repo.mjs";

const leer = (root, rel) => readFileSync(join(root, rel), "utf8");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();

test("AC-01: hooks, registros de settings.json, agentes y sensores e2e quedan en la última; lo retocado queda con su .new", async () => {
  const h = harness({ completo: true, e2e: true });
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(leer(h.root, ".claude/hooks/a.mjs"), "// a v2\n");
  assert.equal(leer(h.root, ".claude/hooks/b.mjs"), "// b v1 con mi arreglo\n");
  assert.equal(leer(h.root, ".claude/hooks/b.mjs.new"), "// b v2\n");
  assert.equal(leer(h.root, ".claude/agents/specbox-fase.md"), "fase v2\n");
  assert.match(leer(h.root, ".claude/settings.json"), /\.claude\/hooks\/a\.mjs/);
  assert.equal(leer(h.root, "e2e/specbox/sensor.mjs"), "// sensor v2\n");
  assert.equal(JSON.parse(leer(h.root, `.claude/hooks/${REGISTRY}`)).version, "6.59.2");
  assert.match(text, /Hooks del proyecto\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /1 retocado se conserva \(\.new\)/);
  assert.match(text, /Sensores e2e\s+1 escrito/);
});

test("AC-02: un fichero que ya no se publica queda en su sitio y el informe lo dice", async () => {
  const h = harness();
  await actualizar(h);
  assert.equal(leer(h.root, ".claude/hooks/z.mjs"), "// z\n");
  assert.match(h.texto(), /1 ya no se publica: no se ha borrado \(z\.mjs\)/);
});

test("AC-03: sin commits ni ramas, y el informe lista los ficheros del proyecto que cambiaron", async () => {
  const h = harness({ completo: true, git: true });
  const [headAntes, ramasAntes] = [git(h.root, "rev-parse", "HEAD"), git(h.root, "branch", "--list")];
  const code = await actualizar(h, ["actualizar", "--json"]);
  assert.equal(code, 0, h.texto());
  assert.deepEqual([git(h.root, "rev-parse", "HEAD"), git(h.root, "branch", "--list")], [headAntes, ramasAntes]);
  const { piezas } = JSON.parse(h.out.at(-1));
  // Sin trim: la primera línea empieza por espacio (« M fichero»).
  const porcelain = execFileSync("git", ["-C", h.root, "status", "--porcelain", "--untracked-files=all"], { encoding: "utf8" });
  const segunGit = porcelain.split("\n").filter(Boolean).map((l) => l.slice(3)).sort();
  assert.deepEqual(piezas.proyecto.cambiados, segunGit);
  assert.ok(piezas.proyecto.cambiados.includes(".claude/hooks/a.mjs"));
  assert.ok(piezas.proyecto.cambiados.includes(".claude/hooks/b.mjs.new"));
  assert.ok(!piezas.proyecto.cambiados.includes(".claude/hooks/z.mjs"));
});

test("AC-03: el texto lleva la lista de ficheros cambiados", async () => {
  const h = harness();
  await actualizar(h);
  assert.match(h.texto(), /Ficheros cambiados\s+\.claude\/hooks\/\.specbox-hooks\.json, \.claude\/hooks\/a\.mjs, \.claude\/hooks\/b\.mjs\.new/);
});

test("AC-04: en una carpeta que no es un proyecto SpecBox solo se actualiza la máquina", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "no-specbox-"));
  write(carpeta, "README.md", "hola\n");
  const h = harness({ root: carpeta });
  const antes = huella(carpeta);
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.equal(versionDeCopia(h.repo.copia), "6.59.2");
  assert.equal(huella(carpeta), antes);
  assert.match(h.texto(), /Hooks del proyecto\s+no es un proyecto SpecBox: solo se ha actualizado la máquina/);
});

test("dos pasadas seguidas con un hook retocado y uno retirado: la segunda no cambia ningún fichero", async () => {
  const h = harness({ completo: true, e2e: true });
  await actualizar(h);
  const antes = [huella(join(h.root, ".claude")), huella(join(h.root, "e2e"))];
  h.out.length = 0;
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.deepEqual([huella(join(h.root, ".claude")), huella(join(h.root, "e2e"))], antes);
  assert.match(h.texto(), /Hooks del proyecto\s+6\.59\.2 \(al día\)/);
  assert.match(h.texto(), /Ficheros cambiados\s+ninguno/);
});

test("registro atrasado y ficheros ya iguales a la última: no se escribe nada, ni el registro", async () => {
  const root = mkdtempSync(join(tmpdir(), "proyecto-al-dia-"));
  write(root, ".claude/hooks/a.mjs", "// a v2\n");
  write(root, ".claude/hooks/b.mjs", "// b v2\n");
  write(root, ".claude/hooks/c.mjs", "// c\n");
  write(root, `.claude/hooks/${REGISTRY}`, JSON.stringify({ version: "6.59.1", files: { "a.mjs": sha("// a v1\n") } }));
  write(root, ".claude/settings.json", JSON.stringify({ hooks: {} }));
  const h = harness({ root });
  const antes = huella(join(root, ".claude"));
  await actualizar(h);
  assert.equal(huella(join(root, ".claude")), antes);
  assert.match(h.texto(), /Hooks del proyecto\s+6\.59\.1 \(al día con 6\.59\.2\)/);
});

test("settings.json con JSON inválido: el proyecto no se toca y el informe lo dice", async () => {
  const h = harness();
  write(h.root, ".claude/settings.json", "{ esto no es json");
  const antes = huella(join(h.root, ".claude"));
  const code = await actualizar(h);
  assert.equal(huella(join(h.root, ".claude")), antes);
  assert.equal(code, 0, h.texto());
  assert.match(h.texto(), /Hooks del proyecto\s+\.claude\/settings\.json no es un JSON válido: el proyecto no se toca/);
});

test("un .new de una actualización anterior se sustituye por el de la versión nueva y el informe lo dice", async () => {
  const h = harness();
  write(h.root, ".claude/hooks/b.mjs.new", "// b v1.5\n");
  await actualizar(h);
  assert.equal(leer(h.root, ".claude/hooks/b.mjs.new"), "// b v2\n");
  assert.match(h.texto(), /\.new renovado: b\.mjs/);
});

test("--overwrite sustituye el hook retocado que se pide, sin .new", async () => {
  const h = harness();
  await actualizar(h, ["actualizar", "--overwrite", "b"]);
  assert.equal(leer(h.root, ".claude/hooks/b.mjs"), "// b v2\n");
  assert.ok(!existsSync(join(h.root, ".claude/hooks/b.mjs.new")));
});

test("UC-16006: --overwrite acepta el nombre tal como lo da el JSON (b.mjs, agents/specbox-fase.md), en el plan y al escribir", async () => {
  const h = harness({ completo: true });
  write(h.root, ".claude/agents/specbox-fase.md", "fase mía\n");
  await actualizar(h, ["actualizar", "--comprobar", "--json"]);
  const conservar = JSON.parse(h.out.at(-1)).operaciones.filter((o) => o.tipo === "conservar").map((o) => o.nombre).sort();
  assert.deepEqual(conservar, ["agents/specbox-fase.md", "b.mjs"]);
  h.out.length = 0;
  await actualizar(h, ["actualizar", "--comprobar", "--json", "--overwrite", conservar.join(",")]);
  const plan = JSON.parse(h.out.at(-1)).operaciones;
  assert.deepEqual(plan.filter((o) => o.tipo === "conservar"), []);
  assert.ok(plan.some((o) => o.tipo === "escribir" && o.nombre === "agents/specbox-fase.md"), JSON.stringify(plan));
  h.out.length = 0;
  await actualizar(h, ["actualizar", "--overwrite", conservar.join(",")]);
  assert.equal(leer(h.root, ".claude/agents/specbox-fase.md"), "fase v2\n");
  assert.equal(leer(h.root, ".claude/hooks/b.mjs"), "// b v2\n");
});

test("--comprobar enseña también los sensores de la e2e y no toca nada", async () => {
  const h = harness({ e2e: true });
  const antes = huella(join(h.root, "e2e"));
  await actualizar(h, ["actualizar", "--comprobar"]);
  assert.match(h.texto(), /Sensores e2e\s+1 se escribiría/);
  assert.equal(huella(join(h.root, "e2e")), antes);
});
