// UC-14801 — `specbox e2e estado | instalar | actualizar`: los sensores de pantalla en la e2e del
// proyecto, con el mismo módulo de medida que /design-review verify y sin pisar lo retocado en local.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { run } from "../bin/specbox.mjs";
import { E2E_MANIFEST, E2E_REGISTRY, detectE2eDir, e2eStatus, loadPackagedE2e, updateE2e } from "../lib/e2e.mjs";
import { ENGINE_ROOT, e2eSources, packE2e } from "../scripts/pack-hooks.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix));

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** Un paquete de juguete con su manifiesto, como el que deja packE2e. */
function toyPackage(version, contents) {
  const dir = tmp("specbox-e2e-pkg-");
  const files = {};
  for (const [name, content] of Object.entries(contents)) {
    write(dir, name, content);
    files[name] = sha(content);
  }
  write(dir, E2E_MANIFEST, JSON.stringify({ version, files }));
  return loadPackagedE2e(dir);
}

const stateOf = (status, path) => status.files.find((f) => f.path === path)?.state;

test("el paquete lleva los sensores y el mismo módulo de medida que verify, byte a byte", () => {
  const out = join(tmp("specbox-e2e-pack-"), "e2e");
  try {
    const result = packE2e(out, { version: "9.9.9" });
    const manifest = JSON.parse(readFileSync(join(out, E2E_MANIFEST), "utf8"));
    assert.equal(manifest.version, "9.9.9");
    // UC-14804: con los sensores van la configuración en paralelo, los datos propios con el mapa de
    // cobertura, el contrato y el informe de inestables.
    const esperados = ["cobertura.mjs", "contrato.mjs", "datos-propios.mjs", "informe-inestables.mjs", "medidas.mjs", "paralelo.mjs", "sensores.mjs"];
    assert.deepEqual(Object.keys(manifest.files).sort(), esperados);
    assert.equal(result.files, esperados.length);
    const fuente = readFileSync(join(ENGINE_ROOT, ".claude/skills/design-review/scripts/lib/medidas.mjs"));
    assert.deepEqual(readFileSync(join(out, "medidas.mjs")), fuente);
    for (const [name, hash] of Object.entries(manifest.files)) assert.equal(sha(readFileSync(join(out, name))), hash, name);
    // Las fuentes salen de la plantilla y de la skill: no hay una segunda copia de la medida.
    assert.match(e2eSources()["medidas.mjs"] ?? "", /design-review\/scripts\/lib\/medidas\.mjs$/);
    const loaded = loadPackagedE2e(out);
    assert.equal(loaded.version, "9.9.9");
  } finally {
    rmSync(dirname(out), { recursive: true, force: true });
  }
});

test("sin manifiesto (un clon sin empaquetar) no hay sensores empaquetados", () => {
  const dir = tmp("specbox-e2e-none-");
  try {
    assert.equal(loadPackagedE2e(dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("la carpeta de los sensores es la del playwright.config: en la raíz, en web/ o ninguna", () => {
  const root = tmp("specbox-e2e-detect-");
  try {
    assert.equal(detectE2eDir(root), null);
    write(root, "node_modules/algo/playwright.config.ts", "");
    assert.equal(detectE2eDir(root), null, "node_modules no cuenta");
    write(root, "web/playwright.config.ts", "");
    assert.equal(detectE2eDir(root), join(root, "web", "e2e", "specbox"));
    write(root, "playwright.config.mjs", "");
    assert.equal(detectE2eDir(root), join(root, "e2e", "specbox"), "la raíz va primero");
    assert.equal(detectE2eDir(join(root, "no-existe")), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("instalar, retocar y actualizar: lo retocado no se pisa y la versión nueva queda al lado", () => {
  const v1 = toyPackage("1.0.0", { "sensores.mjs": "// sensores v1\n", "medidas.mjs": "// medidas v1\n" });
  const v2 = toyPackage("2.0.0", { "sensores.mjs": "// sensores v2\n", "medidas.mjs": "// medidas v2\n" });
  const dir = join(tmp("specbox-e2e-update-"), "e2e", "specbox");
  try {
    // missing → se instala
    let status = e2eStatus({ dir, packaged: v1 });
    assert.equal(stateOf(status, "sensores.mjs"), "missing");
    assert.equal(status.installed_version, null);
    let r = updateE2e({ dir, packaged: v1, now: () => "2026-12-05T00:00:00Z" });
    assert.deepEqual(r.written.sort(), ["medidas.mjs", "sensores.mjs"]);
    const registry = JSON.parse(readFileSync(join(dir, E2E_REGISTRY), "utf8"));
    assert.equal(registry.version, "1.0.0");
    assert.equal(registry.updated_at, "2026-12-05T00:00:00Z");

    // current
    status = e2eStatus({ dir, packaged: v1 });
    assert.equal(status.differs, false);
    assert.equal(status.installed_version, "1.0.0");

    // modified → no se toca; la nueva va a <fichero>.new
    writeFileSync(join(dir, "sensores.mjs"), "// sensores v1 retocado\n");
    status = e2eStatus({ dir, packaged: v2 });
    assert.equal(stateOf(status, "sensores.mjs"), "modified");
    assert.equal(stateOf(status, "medidas.mjs"), "updatable", "sin retocar: se sustituye");
    r = updateE2e({ dir, packaged: v2 });
    assert.deepEqual(r.written, ["medidas.mjs"]);
    assert.deepEqual(r.kept, [{ path: "sensores.mjs", new: "sensores.mjs.new" }]);
    assert.equal(readFileSync(join(dir, "sensores.mjs"), "utf8"), "// sensores v1 retocado\n");
    assert.equal(readFileSync(join(dir, "sensores.mjs.new"), "utf8"), "// sensores v2\n");
    assert.equal(readFileSync(join(dir, "medidas.mjs"), "utf8"), "// medidas v2\n");

    // overwrite → el retocado pasa a la versión nueva
    r = updateE2e({ dir, packaged: v2, overwrite: ["sensores"] });
    assert.deepEqual(r.written, ["sensores.mjs"]);
    assert.equal(readFileSync(join(dir, "sensores.mjs"), "utf8"), "// sensores v2\n");
    assert.equal(e2eStatus({ dir, packaged: v2 }).differs, false);
  } finally {
    rmSync(dirname(dirname(dir)), { recursive: true, force: true });
  }
});

test("specbox e2e instalar deja los sensores en la e2e de web/ y estado dice que están al día", async () => {
  const packaged = toyPackage("6.54.0", { "sensores.mjs": "// s\n", "medidas.mjs": "// m\n" });
  const root = tmp("specbox-e2e-cli-");
  const out = [];
  try {
    write(root, "web/playwright.config.ts", "export default {};\n");
    const deps = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackagedE2e: () => packaged, cwd: root };
    assert.equal(await run(["e2e", "instalar"], deps), 0);
    const text = out.join("\n");
    assert.match(text, /Sensores de SpecBox en web\/e2e\/specbox frente a 6\.54\.0 \(instalados: ninguno\)/);
    assert.match(text, /sensores\.mjs\s+falta: se instala/);
    assert.match(text, /✓ Sensores en 6\.54\.0: 2 escritos/);
    assert.ok(existsSync(join(root, "web/e2e/specbox/sensores.mjs")));
    assert.ok(existsSync(join(root, "web/e2e/specbox", E2E_REGISTRY)));

    out.length = 0;
    assert.equal(await run(["e2e"], deps), 0, "sin acción: estado");
    assert.match(out.join("\n"), /Todo al día/);

    out.length = 0;
    assert.equal(await run(["e2e", "status"], { ...deps, env: { LANG: "en_US.UTF-8" } }), 0);
    assert.match(out.join("\n"), /Everything is up to date/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("specbox e2e: un proyecto sin e2e de navegador no recibe sensores, salvo que se dé --dir", async () => {
  const packaged = toyPackage("6.54.0", { "sensores.mjs": "// s\n", "medidas.mjs": "// m\n" });
  const root = tmp("specbox-e2e-nobrowser-");
  const out = [];
  try {
    const deps = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), printErr: (l) => out.push(l), loadPackagedE2e: () => packaged, cwd: root };
    assert.equal(await run(["e2e", "instalar"], deps), 1);
    assert.match(out.join("\n"), /no tiene e2e de navegador .*no se instalan los sensores/);
    assert.equal(existsSync(join(root, "e2e")), false);

    out.length = 0;
    assert.equal(await run(["e2e", "instalar", "--dir", "pruebas/sensores"], deps), 0);
    assert.ok(existsSync(join(root, "pruebas/sensores/sensores.mjs")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("specbox e2e sin sensores empaquetados o con una acción que no existe sale con 1", async () => {
  const root = tmp("specbox-e2e-err-");
  const out = [];
  try {
    write(root, "playwright.config.ts", "");
    const base = { env: { LANG: "es_ES.UTF-8" }, print: (l) => out.push(l), printErr: (l) => out.push(l), cwd: root };
    assert.equal(await run(["e2e", "instalar"], { ...base, loadPackagedE2e: () => null }), 1);
    assert.match(out.join("\n"), /no trae los sensores empaquetados/);
    out.length = 0;
    const packaged = toyPackage("6.54.0", { "sensores.mjs": "// s\n" });
    assert.equal(await run(["e2e", "borrar"], { ...base, loadPackagedE2e: () => packaged }), 1);
    assert.match(out.join("\n"), /e2e \[estado\|instalar\|actualizar\]/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
