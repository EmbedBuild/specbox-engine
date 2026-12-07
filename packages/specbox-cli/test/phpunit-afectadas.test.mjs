// UC-15401 — `specbox phpunit afectadas --uc UC-XXXXX`: durante una UC, solo las pruebas de PHPUnit que
// recorren lo cambiado.
//
// - AC-01: con la cobertura por prueba de la última batería (la de pcov), elige las pruebas que recorren
//   los ficheros PHP cambiados y enseña la lista antes de lanzarla.
// - AC-02: sin cobertura, o con un fichero cambiado que la cobertura no conoce, la batería entera y por qué.
// - AC-03: una prueba etiquetada con la UC (grupo de PHPUnit) entra siempre en la lista.
// - AC-04: un cambio solo de documentación, imágenes o carpetas de configuración del repositorio no elige
//   ni lanza nada, y la salida lo dice.
// - Casos límite aceptados en el plan: una cobertura a medias lanza la batería entera. (La ruta con
//   espacios y tildes con PHP en Docker, en phpunit-afectadas-real.test.mjs.)
//
// La cobertura (`fixtures/phpunit/cobertura`) y la lista (`fixtures/phpunit/lista.xml`) salen de una
// ejecución real de PHPUnit 11.5 con pcov en Docker, con el proyecto montado en /app. Aquí PHP es falso:
// se inyecta la orden que lo lanza y se apunta cada llamada.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../bin/specbox.mjs";
import { elegirPruebasPhp, filtroPhpunit, ignorablePhp, leerCobertura, leerLista } from "../lib/phpunit-afectadas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MUTAR = join(HERE, "fixtures", "mutar", "php");
const FIX = join(HERE, "fixtures", "phpunit");
const LISTA = readFileSync(join(FIX, "lista.xml"), "utf8");
const COBERTURA = "coverage/infection/coverage-xml";

function git(dir, ...args) {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** Un repositorio con el proyecto de prueba en main, una rama abierta y la cobertura de la última batería. */
function repo({ cobertura = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "specbox-phpunit-"));
  for (const f of ["composer.json", "composer.lock", "phpunit.xml"]) cpSync(join(MUTAR, f), join(dir, f));
  cpSync(join(MUTAR, "src"), join(dir, "src"), { recursive: true });
  cpSync(join(MUTAR, "tests"), join(dir, "tests"), { recursive: true });
  cpSync(join(FIX, "proyecto", "src"), join(dir, "src"), { recursive: true });
  cpSync(join(FIX, "proyecto", "tests"), join(dir, "tests"), { recursive: true });
  mkdirSync(join(dir, "vendor", "bin"), { recursive: true });
  writeFileSync(join(dir, "vendor", "bin", "phpunit"), "#!/usr/bin/env php\n");
  writeFileSync(join(dir, ".gitignore"), "/vendor/\n/coverage/\n/.quality/\n");
  writeFileSync(join(dir, "README.md"), "# Proyecto\n");
  git(dir, "init", "-q", "-b", "main");
  git(dir, "-c", "user.email=p@p", "-c", "user.name=p", "add", "-A");
  git(dir, "-c", "user.email=p@p", "-c", "user.name=p", "commit", "-q", "-m", "base");
  git(dir, "switch", "-q", "-c", "feature/UC-15401-prueba");
  if (cobertura) cpSync(join(FIX, "cobertura"), join(dir, COBERTURA), { recursive: true });
  return dir;
}

/** Un PHP falso: escribe la lista real donde la pida --list-tests-xml y apunta cada orden. */
function phpFalso() {
  const llamadas = [];
  const salida = [];
  const ejecutar = (cmd, args, opts) => {
    llamadas.push({ cmd, args, cwd: opts.cwd, momento: salida.length });
    const i = args.indexOf("--list-tests-xml");
    if (i >= 0) {
      const destino = join(opts.cwd, args[i + 1]);
      mkdirSync(dirname(destino), { recursive: true });
      writeFileSync(destino, LISTA);
    }
    return { code: 0, stdout: "", stderr: "" };
  };
  return { llamadas, salida, ejecutar };
}

async function afectadas(dir, argv, php = phpFalso()) {
  const err = [];
  const code = await run(["phpunit", "afectadas", ...argv], {
    cwd: dir,
    env: { ...process.env, LC_ALL: "es_ES.UTF-8", SPECBOX_PHP: "" },
    print: (l) => php.salida.push(l),
    printErr: (l) => err.push(l),
    ejecutarPhp: php.ejecutar,
  });
  const lanzadas = php.llamadas.filter((c) => c.args.includes("vendor/bin/phpunit") && !c.args.includes("--list-tests-xml"));
  return { code, out: php.salida.join("\n"), err: err.join("\n"), llamadas: php.llamadas, lanzadas };
}

const filtroDe = (llamada) => {
  const i = llamada.args.indexOf("--filter");
  return i >= 0 ? llamada.args[i + 1] : null;
};

// ── Partes puras ────────────────────────────────────────────────────────────────────────────────────

test("la lista de PHPUnit da cada método una vez, con su clase, su fichero y sus grupos", () => {
  const pruebas = leerLista(LISTA);
  const resta = pruebas.find((p) => p.clave === "Tests\\RestaTest::testResta");
  assert.ok(resta, "los dos conjuntos de datos de testResta son un solo método");
  assert.equal(pruebas.filter((p) => p.clave === "Tests\\RestaTest::testResta").length, 1);
  assert.equal(resta.ruta, "/app/tests/RestaTest.php");
  assert.deepEqual(pruebas.find((p) => p.clave === "Tests\\EtiquetadaTest::testNoRecorreNada").grupos, ["UC-15401"]);
  assert.deepEqual(pruebas.find((p) => p.clave === "Tests\\DocblockTest::testOtra").grupos, ["default"]);
  assert.equal(pruebas.length, 5);
});

test("la cobertura da, por fichero, las pruebas que lo recorren (sin el conjunto de datos)", () => {
  const cob = leerCobertura(join(FIX, "cobertura"));
  assert.equal(cob.estado, "ok");
  assert.deepEqual([...cob.ficheros.get("/app/src/Otra/Resta.php")], ["Tests\\RestaTest::testResta"]);
  assert.deepEqual([...cob.ficheros.get("/app/src/Suma.php")], ["Tests\\SumaTest::testSumaDosImportes"]);
});

test("el filtro de PHPUnit lanza esos métodos con todos sus conjuntos de datos y escapa el nombre", () => {
  const filtro = filtroPhpunit([{ clave: "Tests\\RestaTest::testResta" }, { clave: "Tests\\SumaTest::testSumaDosImportes" }]);
  const re = new RegExp(filtro);
  assert.ok(re.test("Tests\\RestaTest::testResta with data set \"cero\""));
  assert.ok(re.test("Tests\\RestaTest::testResta#uno"));
  assert.ok(re.test("Tests\\SumaTest::testSumaDosImportes"));
  assert.ok(!re.test("Tests\\RestaTest::testRestaOtra"), "no elige otro método que empieza igual");
  assert.ok(!re.test("TestsXRestaTest::testResta"), "la barra del espacio de nombres no es un comodín");
});

test("ignorablePhp: documentación, imágenes y carpetas de configuración sí; código y pruebas PHP no", () => {
  for (const f of ["README.md", "doc/guia.md", "docs/a.png", ".github/workflows/ci.yml", ".claude/settings.json", ".quality/x.json", ".vscode/settings.json", "CHANGELOG.md", "LICENSE", ".phpunit.result.cache", ".phpunit.cache/test-results", "api/.phpunit.result.cache"]) {
    assert.ok(ignorablePhp(f), f);
  }
  for (const f of ["src/Suma.php", "tests/SumaTest.php", "tests/TestCase.php", "routes/web.php", "config/app.php", "composer.lock", "resources/views/a.blade.php"]) {
    assert.ok(!ignorablePhp(f), f);
  }
});

// ── La orden ────────────────────────────────────────────────────────────────────────────────────────

test("AC-01: elige las pruebas que recorren el PHP cambiado y enseña la lista antes de lanzarla", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "src", "Otra", "Resta.php"), readFileSync(join(dir, "src", "Otra", "Resta.php"), "utf8").replace("$a - $b", "$a - $b - 0"));
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Pruebas afectadas: 1 de 5/);
  assert.match(r.out, /Tests\\RestaTest::testResta\s+← recorre src\/Otra\/Resta\.php/);
  assert.doesNotMatch(r.out, /SumaTest/);
  assert.equal(r.lanzadas.length, 1);
  assert.ok(r.lanzadas[0].momento > 0, "la lista sale antes de lanzar PHPUnit");
  const re = new RegExp(filtroDe(r.lanzadas[0]));
  assert.ok(re.test("Tests\\RestaTest::testResta with data set \"cero\""));
  assert.ok(!re.test("Tests\\SumaTest::testSumaDosImportes"));
});

test("AC-01: --list enseña la lista y no lanza nada", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "src", "Suma.php"), `${readFileSync(join(dir, "src", "Suma.php"), "utf8")}\n`);
  const r = await afectadas(dir, ["--list"]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Tests\\SumaTest::testSumaDosImportes\s+← recorre src\/Suma\.php/);
  assert.equal(r.lanzadas.length, 0);
});

test("AC-01: un fichero de prueba cambiado elige sus pruebas", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "tests", "DocblockTest.php"), `${readFileSync(join(dir, "tests", "DocblockTest.php"), "utf8")}\n`);
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Pruebas afectadas: 2 de 5/);
  assert.match(r.out, /Tests\\DocblockTest::testOtra\s+← cambia su fichero de prueba/);
});

test("AC-02: sin cobertura lanza la batería entera y dice por qué", async (t) => {
  const dir = repo({ cobertura: false });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "src", "Suma.php"), `${readFileSync(join(dir, "src", "Suma.php"), "utf8")}\n`);
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Batería entera \(5 pruebas\): no hay cobertura por prueba de la última batería \(coverage\/infection\/coverage-xml\)/);
  assert.equal(r.lanzadas.length, 1);
  assert.equal(filtroDe(r.lanzadas[0]), null, "sin filtro: todas las pruebas");
});

test("AC-02: un fichero cambiado que la cobertura no conoce lanza la batería entera y lo nombra", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "routes"));
  writeFileSync(join(dir, "routes", "web.php"), "<?php\n");
  writeFileSync(join(dir, "src", "Otra", "Resta.php"), `${readFileSync(join(dir, "src", "Otra", "Resta.php"), "utf8")}\n`);
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Batería entera \(5 pruebas\): la cobertura no conoce routes\/web\.php/);
  assert.equal(r.lanzadas.length, 1);
  assert.equal(filtroDe(r.lanzadas[0]), null);
});

test("AC-03: las pruebas del grupo de la UC entran aunque no recorran nada cambiado", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "src", "Suma.php"), `${readFileSync(join(dir, "src", "Suma.php"), "utf8")}\n`);
  const r = await afectadas(dir, ["--uc", "uc-15401"]);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Pruebas afectadas por UC-15401: 3 de 5/);
  assert.match(r.out, /Tests\\EtiquetadaTest::testNoRecorreNada\s+← grupo UC-15401/);
  assert.match(r.out, /Tests\\DocblockTest::testDeLaUc\s+← grupo UC-15401/);
  assert.match(r.out, /Tests\\SumaTest::testSumaDosImportes\s+← recorre src\/Suma\.php/);
  assert.doesNotMatch(r.out, /testOtra/);
  const re = new RegExp(filtroDe(r.lanzadas[0]));
  assert.ok(re.test("Tests\\EtiquetadaTest::testNoRecorreNada"));
  assert.ok(!re.test("Tests\\DocblockTest::testOtra"));
});

test("AC-04: un cambio solo de documentación no elige ni lanza nada", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "README.md"), "# Proyecto\n\nMás texto.\n");
  mkdirSync(join(dir, ".github", "workflows"), { recursive: true });
  writeFileSync(join(dir, ".github", "workflows", "ci.yml"), "on: workflow_dispatch\n");
  mkdirSync(join(dir, "doc"));
  writeFileSync(join(dir, "doc", "esquema.png"), "png");
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Ninguna prueba afectada \(de 5\): no se lanza nada\./);
  assert.match(r.out, /Cambios que no eligen pruebas: \.github\/workflows\/ci\.yml, README\.md, doc\/esquema\.png/);
  assert.equal(r.lanzadas.length, 0);
});

test("AC-04: también sin cobertura, un cambio solo de documentación no lanza la batería entera", async (t) => {
  const dir = repo({ cobertura: false });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "README.md"), "# Proyecto\n\nOtro texto.\n");
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Ninguna prueba afectada \(de 5\): no se lanza nada\./);
  assert.equal(r.lanzadas.length, 0);
});

test("una cobertura a medias lanza la batería entera", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // El CI local está reescribiendo la cobertura: el XML de un fichero se ha quedado cortado.
  const resta = join(dir, COBERTURA, "Otra", "Resta.php.xml");
  const texto = readFileSync(resta, "utf8");
  writeFileSync(resta, texto.slice(0, Math.floor(texto.length / 2)));
  writeFileSync(join(dir, "src", "Suma.php"), `${readFileSync(join(dir, "src", "Suma.php"), "utf8")}\n`);
  const r = await afectadas(dir, []);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Batería entera \(5 pruebas\): la cobertura de la última batería está a medias \(coverage\/infection\/coverage-xml\)/);
  assert.equal(filtroDe(r.lanzadas[0]), null);
  // Y si falta el índice mientras quedan los XML de los ficheros, también.
  rmSync(join(dir, COBERTURA, "index.xml"));
  const r2 = await afectadas(dir, []);
  assert.match(r2.out, /está a medias/);
  assert.equal(leerCobertura(join(dir, COBERTURA)).estado, "aMedias");
});

test("dos órdenes a la vez no se pisan la lista de PHPUnit: cada una pide la suya", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "src", "Suma.php"), `${readFileSync(join(dir, "src", "Suma.php"), "utf8")}\n`);
  const a = await afectadas(dir, ["--list"]);
  const b = await afectadas(dir, ["--list"]);
  const ruta = (r) => r.llamadas.find((c) => c.args.includes("--list-tests-xml")).args.at(-1);
  assert.notEqual(ruta(a), ruta(b));
});

test("sin PHPUnit en el proyecto lo dice y sale con 1", async (t) => {
  const dir = repo();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  rmSync(join(dir, "vendor"), { recursive: true });
  const r = await afectadas(dir, []);
  assert.equal(r.code, 1);
  assert.match(r.err, /No encuentro vendor\/bin\/phpunit/);
});

test("elegirPruebasPhp, sin la orden: un fichero con pruebas de la cobertura que ya no existen es desconocido", () => {
  const pruebas = leerLista(LISTA);
  const cob = leerCobertura(join(FIX, "cobertura"));
  cob.ficheros.set("/app/src/Vieja.php", new Set(["Tests\\ViejaTest::testYaNoEsta"]));
  const sel = elegirPruebasPhp({
    pruebas,
    cobertura: cob,
    cambiados: ["src/Vieja.php"],
    ficherosRepo: ["src/Vieja.php", "src/Suma.php", "src/Otra/Resta.php", "tests/RestaTest.php", "tests/SumaTest.php", "tests/DocblockTest.php", "tests/EtiquetadaTest.php"],
    uc: null,
  });
  assert.equal(sel.modo, "entera");
  assert.deepEqual(sel.motivo, { clave: "fueraDeLaCobertura", ficheros: ["src/Vieja.php"] });
});
