// UC-16005 — `specbox actualizar --satelites`, `--todos` y `--rama`: la máquina una vez y después cada
// proyecto, sin tocar los que tienen cambios sin commit y sin subir nunca nada.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MAX_LINEAS, mdDelInforme, pendientesDelInforme, textoDelInforme } from "../lib/actualizar-informe.mjs";
import { REGISTRY } from "../lib/hooks.mjs";
import { messages } from "../lib/messages.mjs";
import { actualizar, harness, proyecto } from "./helpers/actualizar-arnes.mjs";
import { huella, write } from "./helpers/engine-repo.mjs";
import { validar } from "./helpers/esquema.mjs";

const ESQUEMA = JSON.parse(readFileSync(fileURLToPath(new URL("../lib/actualizar-informe.schema.json", import.meta.url)), "utf8"));

const leer = (root, rel) => readFileSync(join(root, rel), "utf8");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
const veces = (h, ...prefijo) => h.calls.filter((c) => prefijo.every((p, i) => c[i] === p)).length;
const empuja = (h) => h.calls.some((c) => c[0] === "git" && c.includes("push"));

/** El orquestador del arnés con satélites en repositorios/<nombre> (y él mismo como «manager», «.»). */
function conSatelites(h, nombres, { git: conGit = true, completo = false, extra = {} } = {}) {
  const dir = join(h.root, "repositorios");
  mkdirSync(dir, { recursive: true });
  const satelites = { manager: { repo: "x/manager", path: "." } };
  const raices = {};
  for (const nombre of nombres) {
    raices[nombre] = proyecto(dir, { git: conGit, completo });
    satelites[nombre] = { repo: `x/${nombre}`, path: relative(h.root, raices[nombre]) };
  }
  write(h.root, ".claude/settings.local.json", JSON.stringify({ multirepo: { enabled: true, role: "orchestrator", satellites: { ...satelites, ...extra } } }));
  return raices;
}

test("AC-01: --satelites actualiza la máquina una vez y después cada satélite, con una línea por proyecto", async () => {
  const h = harness({ git: true });
  const { uno, dos } = conSatelites(h, ["uno", "dos"], { extra: { roto: { path: "repositorios/no-existe" } } });
  symlinkSync(uno, join(h.root, "repositorios", "enlace-a-uno"), process.platform === "win32" ? "junction" : "dir");
  write(h.root, ".claude/settings.local.json", JSON.stringify({
    multirepo: { satellites: { ...JSON.parse(leer(h.root, ".claude/settings.local.json")).multirepo.satellites, enlace: { path: "repositorios/enlace-a-uno" } } },
  }));
  const code = await actualizar(h, ["actualizar", "--satelites"]);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.ok(text.split("\n").length <= MAX_LINEAS, text);
  assert.equal(veces(h, "npm", "i"), 1, "la CLI del sistema, una vez");
  assert.match(text, /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
  for (const raiz of [h.root, uno, dos]) assert.equal(leer(raiz, ".claude/hooks/a.mjs"), "// a v2\n");
  const nombre = h.root.split(/[\\/]/).pop();
  assert.match(text, new RegExp(`${nombre}\\s+6\\.59\\.1 → 6\\.59\\.2 · 3 ficheros`));
  assert.match(text, /uno\s+6\.59\.1 → 6\.59\.2 · 3 ficheros/);
  assert.match(text, /dos\s+6\.59\.1 → 6\.59\.2 · 3 ficheros/);
  assert.match(text, /roto\s+saltado: la carpeta no existe/);
  assert.match(text, /Proyectos\s+4: 3 actualizados · 1 saltado(?!s)/, "el orquestador («.») y el enlace a uno cuentan una vez");
  assert.doesNotMatch(text, /manager\s|enlace\s/);
});

test("--satelites fuera de un orquestador: lo dice, sale con 1 y no toca nada", async () => {
  const h = harness();
  const antes = h.huellas();
  const code = await actualizar(h, ["actualizar", "--satelites"]);
  assert.equal(code, 1);
  assert.match(h.texto(), /no declara satélites/);
  assert.deepEqual(h.huellas(), antes);
});

test("AC-02: --todos busca entre las carpetas de Claude Code las que tienen el registro de SpecBox", async () => {
  const h = harness();
  const otro = proyecto(undefined, {});
  const sinSpecbox = mkdtempSync(join(tmpdir(), "sin-specbox-"));
  write(sinSpecbox, "README.md", "hola\n");
  const borrada = join(tmpdir(), "carpeta-que-ya-no-esta-160");
  write(h.deps.env.CLAUDE_CONFIG_DIR, ".claude.json", JSON.stringify({ projects: { [h.root]: {}, [otro]: {}, [sinSpecbox]: {}, [borrada]: {} } }));

  const antes = [huella(join(h.root, ".claude")), huella(join(otro, ".claude")), huella(sinSpecbox)];
  await actualizar(h, ["actualizar", "--todos", "--comprobar"]);
  const comprobacion = h.texto();
  assert.match(comprobacion, /Proyectos\s+2: 2 por actualizar \(de 4 carpetas que conoce Claude Code; 1 ya no existe\)/);
  assert.match(comprobacion, new RegExp(`${otro.split(/[\\/]/).pop()}\\s+6\\.59\\.1 → 6\\.59\\.2`));
  assert.deepEqual([huella(join(h.root, ".claude")), huella(join(otro, ".claude")), huella(sinSpecbox)], antes);

  h.out.length = 0;
  const code = await actualizar(h, ["actualizar", "--todos"]);
  assert.equal(code, 0, h.texto());
  assert.equal(leer(h.root, ".claude/hooks/a.mjs"), "// a v2\n");
  assert.equal(leer(otro, ".claude/hooks/a.mjs"), "// a v2\n");
  assert.equal(huella(sinSpecbox), antes[2]);
  assert.doesNotMatch(h.texto(), /sin-specbox-/);
});

test("AC-03: un proyecto con cambios sin commit en lo que se va a escribir se salta y los demás siguen", async () => {
  const h = harness({ git: true });
  const { uno, dos } = conSatelites(h, ["uno", "dos"]);
  const registro = JSON.parse(leer(uno, `.claude/hooks/${REGISTRY}`));
  write(uno, `.claude/hooks/${REGISTRY}`, `${JSON.stringify(registro, null, 2)}\n`); // mismo dato, otro formato: cambio sin commit
  const code = await actualizar(h, ["actualizar", "--satelites"]);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(leer(uno, ".claude/hooks/a.mjs"), "// a v1\n");
  assert.equal(leer(dos, ".claude/hooks/a.mjs"), "// a v2\n");
  assert.match(text, /uno\s+saltado: cambios sin commit en \.claude\/hooks\/\.specbox-hooks\.json/);
  assert.match(text, /Se saltaron uno/);
});

test("AC-04: con --rama cada proyecto que cambia queda en chore/specbox-<versión> con un commit sin .bak ni .new, y nada se sube", async () => {
  const h = harness({ git: true, completo: true });
  const { uno } = conSatelites(h, ["uno"], { completo: true });
  const code = await actualizar(h, ["actualizar", "--satelites", "--rama"]);
  const text = h.texto();
  assert.equal(code, 0, text);
  for (const raiz of [h.root, uno]) {
    assert.equal(git(raiz, "branch", "--show-current"), "main", "la copia de trabajo vuelve a la rama principal");
    assert.equal(git(raiz, "log", "--format=%s", "-1", "chore/specbox-6.59.2"), "chore: SpecBox 6.59.2");
    assert.equal(git(raiz, "rev-list", "--count", "main..chore/specbox-6.59.2"), "1");
    const enCommit = git(raiz, "show", "--name-only", "--format=", "chore/specbox-6.59.2").split("\n");
    assert.ok(enCommit.includes(".claude/hooks/a.mjs") && enCommit.includes(".claude/settings.json"), enCommit.join(","));
    assert.ok(!enCommit.some((f) => f.endsWith(".bak") || f.endsWith(".new")), enCommit.join(","));
    assert.equal(git(raiz, "show", "chore/specbox-6.59.2:.claude/hooks/a.mjs"), "// a v2");
  }
  assert.match(text, /uno\s+6\.59\.1 → 6\.59\.2 · \d+ ficheros · rama chore\/specbox-6\.59\.2 \([0-9a-f]+, sin subir\)/);
  assert.match(text, /Sube la rama chore\/specbox-6\.59\.2 y abre su PR en: /);
  assert.ok(!empuja(h), "nunca push");
});

test("AC-04: sin --rama los cambios quedan sin commit y no se crea ninguna rama", async () => {
  const h = harness({ git: true });
  const { uno } = conSatelites(h, ["uno"]);
  const [cabeza, ramas] = [git(uno, "rev-parse", "HEAD"), git(uno, "branch", "--list")];
  await actualizar(h, ["actualizar", "--satelites"]);
  assert.deepEqual([git(uno, "rev-parse", "HEAD"), git(uno, "branch", "--list")], [cabeza, ramas]);
  assert.match(git(uno, "status", "--porcelain"), /\.claude\/hooks\/a\.mjs/);
  assert.ok(!empuja(h));
});

test("--rama con la rama ya creada: el proyecto no se toca y se dice", async () => {
  const h = harness({ git: true });
  const { uno, dos } = conSatelites(h, ["uno", "dos"]);
  git(uno, "branch", "chore/specbox-6.59.2");
  await actualizar(h, ["actualizar", "--satelites", "--rama"]);
  assert.equal(leer(uno, ".claude/hooks/a.mjs"), "// a v1\n");
  assert.equal(git(uno, "rev-list", "--count", "main..chore/specbox-6.59.2"), "0");
  assert.match(h.texto(), /uno\s+saltado: la rama chore\/specbox-6\.59\.2 ya existe \(fusiónala o bórrala antes\)/);
  assert.equal(git(dos, "rev-list", "--count", "main..chore/specbox-6.59.2"), "1");
});

test("--rama con el proyecto en otra rama: no cambia de rama ni guarda nada aparte", async () => {
  const h = harness({ git: true });
  const { uno } = conSatelites(h, ["uno"]);
  git(uno, "checkout", "-q", "-b", "feature/otra");
  await actualizar(h, ["actualizar", "--satelites", "--rama"]);
  assert.equal(git(uno, "branch", "--show-current"), "feature/otra");
  assert.equal(git(uno, "stash", "list"), "");
  assert.equal(leer(uno, ".claude/hooks/a.mjs"), "// a v1\n");
  assert.match(h.texto(), /uno\s+saltado: está en la rama feature\/otra, no en main/);
});

test("--rama en un solo proyecto: su rama con un commit", async () => {
  const h = harness({ git: true });
  const code = await actualizar(h, ["actualizar", "--rama"]);
  assert.equal(code, 0, h.texto());
  assert.equal(git(h.root, "rev-list", "--count", "main..chore/specbox-6.59.2"), "1");
  assert.equal(git(h.root, "branch", "--show-current"), "main");
});

test("--comprobar --satelites: una línea por proyecto y nada tocado", async () => {
  const h = harness({ git: true });
  const { uno } = conSatelites(h, ["uno"]);
  const antes = [huella(join(h.root, ".claude")), huella(join(uno, ".claude"))];
  await actualizar(h, ["actualizar", "--satelites", "--comprobar"]);
  assert.match(h.texto(), /uno\s+6\.59\.1 → 6\.59\.2/);
  assert.match(h.texto(), /Proyectos\s+2: 2 por actualizar/);
  assert.deepEqual([huella(join(h.root, ".claude")), huella(join(uno, ".claude"))], antes);
});

test("--comprobar dice qué proyectos se saltarían, por cambios sin commit o por la rama, sin tocar nada", async () => {
  const h = harness({ git: true });
  const { uno, dos } = conSatelites(h, ["uno", "dos"]);
  write(uno, `.claude/hooks/${REGISTRY}`, `${JSON.stringify(JSON.parse(leer(uno, `.claude/hooks/${REGISTRY}`)), null, 2)}\n`);
  git(dos, "branch", "chore/specbox-6.59.2");
  const antes = [huella(join(uno, ".claude")), huella(join(dos, ".claude")), git(dos, "branch", "--list")];
  await actualizar(h, ["actualizar", "--satelites", "--rama", "--comprobar"]);
  const text = h.texto();
  assert.match(text, /uno\s+se saltaría: cambios sin commit en \.claude\/hooks\/\.specbox-hooks\.json/);
  assert.match(text, /dos\s+se saltaría: la rama chore\/specbox-6\.59\.2 ya existe/);
  assert.match(text, /Proyectos\s+3: 1 por actualizar · 2 se saltarían/);
  assert.deepEqual([huella(join(uno, ".claude")), huella(join(dos, ".claude")), git(dos, "branch", "--list")], antes);
});

test("--json con varios proyectos valida contra el esquema, también con un proyecto saltado por la rama", async () => {
  const h = harness({ git: true });
  const { uno } = conSatelites(h, ["uno", "dos"], { extra: { roto: { path: "repositorios/no-existe" } } });
  git(uno, "branch", "chore/specbox-6.59.2");
  await actualizar(h, ["actualizar", "--satelites", "--rama", "--json"]);
  const inf = JSON.parse(h.out.at(-1));
  assert.deepEqual(validar(ESQUEMA, inf), []);
  const por = Object.fromEntries(inf.proyectos.map((p) => [p.nombre, p]));
  assert.deepEqual([por.uno.estado, por.uno.motivo, por.uno.rama], ["saltado", "rama_existe", { nombre: "chore/specbox-6.59.2", commit: null }]);
  assert.deepEqual([por.uno.antes, por.uno.despues, por.uno.objetivo], ["6.59.1", "6.59.1", "6.59.2"], "un saltado se queda en su versión");
  assert.equal(por.dos.estado, "actualizado");
  assert.equal(por.dos.rama.nombre, "chore/specbox-6.59.2");
  assert.equal(por.roto.motivo, "no_existe");
  const tipos = inf.pendientes.map((p) => p.tipo);
  assert.deepEqual(tipos.filter((t) => ["subir_rama", "proyectos_saltados"].includes(t)), ["subir_rama", "proyectos_saltados"]);
});

test("un proyecto saltado con muchos ficheros: el resumen nombra 3 y cuántos más, el .md todos", async () => {
  const h = harness({ git: true });
  const { uno } = conSatelites(h, ["uno"]);
  write(uno, `.claude/hooks/${REGISTRY}`, `${leer(uno, `.claude/hooks/${REGISTRY}`)}\n`);
  await actualizar(h, ["actualizar", "--satelites", "--json"]);
  const inf = JSON.parse(h.out.at(-1));
  const saltado = inf.proyectos.find((p) => p.nombre === "uno");
  assert.equal(saltado.motivo, "cambios_sin_commit");
  saltado.ficheros = ["f1.mjs", "f2.mjs", "f3.mjs", "f4.mjs", "f5.mjs"];
  const t = messages("es");
  const linea = textoDelInforme(inf, t).split("\n").find((l) => /^\s+uno\s/.test(l));
  assert.match(linea, /saltado: cambios sin commit en f1\.mjs, f2\.mjs, f3\.mjs y 2 más$/, linea);
  assert.match(mdDelInforme(inf, t), /f1\.mjs, f2\.mjs, f3\.mjs, f4\.mjs, f5\.mjs/);
});

test("con --rama los hooks escritos quedan en su rama: no pide /reload-skills; sin --rama, sí", () => {
  const piezas = { copia: { estado: "al_dia" }, extension: { estado: "al_dia" }, cli: { estado: "al_dia" }, proyecto: { accion: "varios" } };
  const proyecto = (rama) => ({ nombre: "uno", estado: "actualizado", cambiados: [".claude/hooks/a.mjs"], rama, hooks: { resultado: { written: ["a.mjs"], agents_written: [] } } });
  const tipos = (rama) => pendientesDelInforme({ piezas, skills: null, hooks: null, proyectos: [proyecto(rama)] }).map((p) => p.tipo);
  assert.deepEqual(tipos({ nombre: "chore/specbox-6.59.2", commit: "abc1234" }), ["subir_rama"]);
  assert.deepEqual(tipos(null), ["recargar_skills", "abrir_pr"]);
});

test("el repo del propio engine no se toca: sus hooks son la fuente (como satélite y solo)", async () => {
  const h = harness({ git: true });
  const { motor } = conSatelites(h, ["motor"]);
  write(motor, "ENGINE_VERSION.yaml", "version: 6.59.3\n");
  write(motor, "packages/specbox-cli/package.json", "{}\n");
  const antes = huella(join(motor, ".claude"));
  const code = await actualizar(h, ["actualizar", "--satelites"]);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(huella(join(motor, ".claude")), antes);
  assert.match(text, /motor\s+saltado: es el repo del engine: sus hooks son la fuente/);
  assert.doesNotMatch(text, /Se saltaron/);

  const solo = harness();
  write(solo.root, "ENGINE_VERSION.yaml", "version: 6.59.3\n");
  write(solo.root, "packages/specbox-cli/package.json", "{}\n");
  const suyo = huella(join(solo.root, ".claude"));
  await actualizar(solo, ["actualizar", "--comprobar"]);
  assert.match(solo.texto(), /Hooks del proyecto\s+es el repo del engine: sus hooks son la fuente y no se tocan/);
  solo.out.length = 0;
  await actualizar(solo);
  assert.match(solo.texto(), /Hooks del proyecto\s+es el repo del engine/);
  assert.equal(huella(join(solo.root, ".claude")), suyo);
});
