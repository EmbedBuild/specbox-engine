// UC-16002 — `specbox actualizar` deja la máquina en la última versión: la copia gestionada del engine,
// los enlaces de sus skills, la CLI del sistema y la extensión de VSCode, con un cerrojo para dos a la vez.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readlinkSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { versionDeCopia } from "../lib/copia-gestionada.mjs";
import { actualizar, harness } from "./helpers/actualizar-arnes.mjs";
import { head, huella, write } from "./helpers/engine-repo.mjs";

const tag = (repo, v) => execFileSync("git", ["-C", repo, "rev-parse", `${v}^{commit}`], { encoding: "utf8" }).trim();
const esEnlace = (p) => lstatSync(p).isSymbolicLink();
const llamo = (h, ...prefijo) => h.calls.some((c) => prefijo.every((p, i) => c[i] === p));

test("AC-01: la copia gestionada queda en la etiqueta de la última versión, comprobada releyendo su versión", async () => {
  const h = harness();
  write(h.repo.copia, "vscode-extension/package-lock.json", '{"rehecho": true}\n'); // lo reescribe la reconstrucción
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.equal(versionDeCopia(h.repo.copia), "6.59.2");
  assert.equal(head(h.repo.copia), tag(h.repo.copia, "v6.59.2"));
  assert.match(h.texto(), /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
  assert.doesNotMatch(h.texto(), /ERR|error/);
});

test("AC-01: si la versión de la copia no cambió, el informe lo da como error y no como éxito", async () => {
  // Un git que dice que movió la copia y no la movió.
  const envolver = (run) => (cmd, args, o) => (cmd === "git" && args.includes("--detach") ? { code: 0, stdout: "", stderr: "" } : run(cmd, args, o));
  const h = harness({ envolver });
  const code = await actualizar(h);
  assert.equal(code, 1, h.texto());
  assert.match(h.texto(), /Copia del engine\s+error: sigue en 6\.59\.1/);
  assert.doesNotMatch(h.texto(), /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
});

test("AC-02: con cambios locales la copia queda donde estaba, se nombra cada fichero y el proyecto sigue", async () => {
  const h = harness();
  write(h.repo.copia, ".claude/skills/prd/SKILL.md", "prd con mi arreglo\n");
  write(h.repo.copia, "ENGINE_VERSION.yaml", "version: 6.59.1\ncodename: \"Uno\"\n# nota\n");
  const antes = head(h.repo.copia);
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(head(h.repo.copia), antes);
  assert.equal(readFileSync(join(h.repo.copia, ".claude/skills/prd/SKILL.md"), "utf8"), "prd con mi arreglo\n");
  assert.match(text, /no se mueve, tiene cambios locales en: \.claude\/skills\/prd\/SKILL\.md, ENGINE_VERSION\.yaml/);
  // El resto sigue: la CLI del sistema y los hooks del proyecto.
  assert.equal(h.estado.cliGlobal, "6.59.2");
  assert.equal(readFileSync(join(h.root, ".claude/hooks/a.mjs"), "utf8"), "// a v2\n");
});

test("AC-03: una copia que no es la gestionada queda donde estaba", async () => {
  const h = harness();
  // La ruta gestionada es un enlace a un clon propio de la persona.
  const propio = join(mkdtempSync(join(tmpdir(), "clon-propio-")), "specbox-engine");
  renameSync(h.repo.copia, propio);
  symlinkSync(propio, h.repo.copia, "dir");
  const antes = [head(propio), huella(propio), huella(h.skills)];
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.deepEqual([head(propio), huella(propio), huella(h.skills)], antes);
  assert.match(h.texto(), /Copia del engine\s+es un enlace a otra carpeta: no es la copia gestionada y no se toca/);
});

test("AC-03: una versión local más nueva que la publicada queda igual: nunca baja", async () => {
  const h = harness({ copiaEn: "v6.59.2", npmLatest: "6.59.1", cliGlobal: "6.59.2", extension: "6.59.2" });
  const antes = head(h.repo.copia);
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(head(h.repo.copia), antes);
  assert.match(text, /Copia del engine\s+6\.59\.2 \(más nueva que la publicada: no se baja\)/);
  assert.match(text, /CLI instalada\s+6\.59\.2 \(más nueva/);
  assert.ok(!llamo(h, "npm", "i"), "no instala una CLI anterior");
  assert.ok(!llamo(h, "code", "--install-extension"), "no instala una extensión anterior");
});

test("AC-04: la skill nueva queda enlazada, la retirada desaparece y el informe dice «+1 −1»", async () => {
  const h = harness({ sinCambiarPlan: true });
  const fuera = mkdtempSync(join(tmpdir(), "skill-ajena-"));
  symlinkSync(fuera, join(h.skills, "otra"), "dir"); // un enlace que no apunta a la copia
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.ok(esEnlace(join(h.skills, "nueva")));
  assert.equal(readFileSync(join(h.skills, "nueva", "SKILL.md"), "utf8"), "nueva\n");
  assert.ok(!existsSync(join(h.skills, "vieja")) && !lstatOrNull(join(h.skills, "vieja")));
  assert.match(text, /Skills\s+\+1 −1/);
  assert.match(text, /enlazadas: nueva/);
  assert.match(text, /quitadas: vieja/);
  assert.equal(readlinkSync(join(h.skills, "otra")), fuera);
  assert.equal(readFileSync(join(h.skills, "mia", "SKILL.md"), "utf8"), "mía\n");
});

test("una skill que una actualización anterior nunca enlazó queda enlazada", async () => {
  const h = harness({ enlaces: ["plan", "vieja"] });
  await actualizar(h);
  assert.ok(esEnlace(join(h.skills, "prd")));
  assert.match(h.texto(), /enlazadas: nueva, prd/);
});

test("AC-05: la CLI del sistema y la extensión de VSCode anteriores quedan en la última", async () => {
  const h = harness({ cliGlobal: "6.58.1", extension: "6.59.1" });
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.ok(llamo(h, "npm", "i", "-g", "specbox@6.59.2"));
  assert.ok(llamo(h, "code", "--install-extension", "embedbuild.specbox-engine@6.59.2"));
  assert.deepEqual([h.estado.cliGlobal, h.estado.extension], ["6.59.2", "6.59.2"]);
  assert.match(text, /CLI instalada\s+6\.58\.1 → 6\.59\.2/);
  assert.match(text, /Extensión de VSCode\s+6\.59\.1 → 6\.59\.2/);
});

test("AC-05: si la extensión no se puede instalar, el informe da la orden exacta", async () => {
  const h = harness({ extension: "6.59.1", extInstala: "falla" });
  await actualizar(h);
  assert.match(h.texto(), /Extensión de VSCode\s+.*code --install-extension embedbuild\.specbox-engine@6\.59\.2/);
});

test("desde la extensión no se reinstala la extensión: la pone al día VSCode", async () => {
  const h = harness({ extension: "6.59.1" });
  await actualizar(h, ["actualizar", "--desde-extension"]);
  assert.ok(!llamo(h, "code", "--install-extension"));
  assert.match(h.texto(), /Extensión de VSCode\s+6\.59\.1 → 6\.59\.2: la pone al día VSCode/);
});

test("npm sin permisos: la CLI del sistema se queda, el informe da la orden exacta y lo demás sigue", async () => {
  const h = harness({ cliGlobal: "6.58.1", cliInstala: "eacces" });
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.equal(h.estado.cliGlobal, "6.58.1");
  assert.match(text, /CLI instalada\s+6\.58\.1: sin permisos para instalar; ejecuta npm i -g specbox@6\.59\.2/);
  assert.equal(versionDeCopia(h.repo.copia), "6.59.2");
  assert.equal(readFileSync(join(h.root, ".claude/hooks/a.mjs"), "utf8"), "// a v2\n");
});

test("dos a la vez: la segunda dice que ya hay una en marcha y no toca nada", async () => {
  const h = harness();
  const cerrojo = join(h.repo.home, "actualizar.lock");
  writeFileSync(cerrojo, JSON.stringify({ pid: process.pid, hora: new Date().toISOString() }));
  const antes = h.huellas();
  const code = await actualizar(h);
  assert.equal(code, 1);
  assert.match(h.texto(), /ya hay una actualización en marcha/);
  assert.deepEqual(h.huellas(), antes);
  assert.ok(!llamo(h, "npm", "i") && !llamo(h, "code", "--install-extension"));
  assert.ok(existsSync(cerrojo), "el cerrojo de la otra sigue");
});

test("un cerrojo caducado (más de 10 minutos) no bloquea, y al acabar no queda cerrojo", async () => {
  const h = harness();
  const cerrojo = join(h.repo.home, "actualizar.lock");
  writeFileSync(cerrojo, JSON.stringify({ pid: process.pid, hora: new Date(Date.now() - 11 * 60_000).toISOString() }));
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.equal(versionDeCopia(h.repo.copia), "6.59.2");
  assert.ok(!existsSync(cerrojo));
});

test("una skill nueva con el nombre de una carpeta propia no la pisa y el informe la nombra", async () => {
  const h = harness();
  write(h.skills, "nueva/SKILL.md", "la mía\n");
  await actualizar(h);
  assert.equal(readFileSync(join(h.skills, "nueva", "SKILL.md"), "utf8"), "la mía\n");
  assert.ok(!esEnlace(join(h.skills, "nueva")));
  assert.match(h.texto(), /nombre ocupado, no se toca: nueva/);
});

test("copias de Windows: la de la versión de antes se renueva y la retocada se deja con aviso", async () => {
  const h = harness({ enlaces: ["vieja"] });
  write(h.skills, "plan/SKILL.md", "plan v1\n"); // copia sin tocar de la 6.59.1
  write(h.skills, "prd/SKILL.md", "prd v1 retocada\n"); // copia retocada
  await actualizar(h);
  assert.equal(readFileSync(join(h.skills, "plan", "SKILL.md"), "utf8"), "plan v2\n");
  assert.equal(readFileSync(join(h.skills, "prd", "SKILL.md"), "utf8"), "prd v1 retocada\n");
  assert.match(h.texto(), /renovadas: plan/);
  assert.match(h.texto(), /nombre ocupado, no se toca: prd/);
});

test("copias de Windows con CRLF (Git para Windows): la de antes se renueva y la de una skill retirada se quita", async () => {
  const h = harness({ enlaces: ["prd"] });
  write(h.skills, "plan/SKILL.md", "plan v1\r\n");
  write(h.skills, "vieja/SKILL.md", "vieja\r\n");
  await actualizar(h);
  assert.equal(readFileSync(join(h.skills, "plan", "SKILL.md"), "utf8"), "plan v2\n");
  assert.ok(!existsSync(join(h.skills, "vieja")));
  assert.match(h.texto(), /renovadas: plan/);
  assert.match(h.texto(), /quitadas: vieja/);
});

test("sin permiso para enlazar (Windows sin modo desarrollador) la skill se copia", async () => {
  const h = harness();
  h.deps.symlink = () => {
    throw Object.assign(new Error("EPERM: operation not permitted, symlink"), { code: "EPERM" });
  };
  const code = await actualizar(h);
  assert.equal(code, 0, h.texto());
  assert.ok(!esEnlace(join(h.skills, "nueva")));
  assert.equal(readFileSync(join(h.skills, "nueva", "SKILL.md"), "utf8"), "nueva\n");
  assert.match(h.texto(), /copiadas: nueva/);
});

function lstatOrNull(p) {
  try {
    return lstatSync(p);
  } catch {
    return null;
  }
}
