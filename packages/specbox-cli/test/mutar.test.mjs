// UC-14802 — Las pruebas prueban: mutación de lo cambiado.
//
// - AC-01: en una rama que cambia 2 ficheros de código, el bloque de mutación del CI local muta solo
//   esos 2, y su informe muestra cada mutante que sobrevive con su fichero y su línea.
// - AC-02: con una prueba sembrada que sigue en verde aunque se quite la comprobación que protege, el
//   bloque queda en rojo; con la prueba corregida, en verde. En TS (Stryker) y en Python (mutmut).
// - AC-03: una rama sin ficheros de código cambiados termina el bloque en menos de 5 s y muestra
//   «nada que mutar».
// (AC-04, 2 ficheros de unas 300 líneas en menos de 5 minutos, se mide en el portal, UC-14806.)
//
// UC-15301 — La mutación no da verde con código de un lenguaje sin mutador: Go, Dart y PHP (hasta que
// llegue Infection) se listan con su lenguaje y dejan la orden en 2 y el bloque en aviso; sus pruebas y
// sus generados no avisan; plantillas, estilos, shell y SQL siguen en «nada que mutar».
//
// Las pruebas de AC pasan por el bloque (templates/ci-local/bloque-mutacion.sh) sobre un repositorio
// temporal copiado de fixtures/mutar. Necesitan Stryker (npm ci en packages/specbox-cli) y mutmut
// (uv sync --extra dev en la raíz del engine, o SPECBOX_MUTMUT_PYTHON): sin ellos se saltan, y un
// recibo vale solo sin saltos.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { clasificar, configStryker, motivoDesactivada, parsearDiff, rangos, veredicto } from "../lib/mutar.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..", "..", "..");
const FIXTURE = join(HERE, "fixtures", "mutar");
const CLI = join(HERE, "..", "bin", "specbox.mjs");
const BLOQUE = join(ENGINE, "templates", "ci-local", "bloque-mutacion.sh");
const NODE_MODULES = join(HERE, "..", "node_modules");
const PY = process.env.SPECBOX_MUTMUT_PYTHON ?? join(ENGINE, ".venv", "bin", "python");

// El proyecto de prueba en TS corre con `node --test` sobre .ts: hace falta un Node que quite los tipos (≥ 22.18).
const hayStryker = existsSync(join(NODE_MODULES, "@stryker-mutator", "core")) && Boolean(process.features?.typescript);
const hayMutmut = existsSync(PY) && spawnSync(PY, ["-c", "import mutmut.stats"]).status === 0;
const conStryker = { skip: hayStryker ? false : "sin Stryker (npm ci en packages/specbox-cli) o sin un Node que quite tipos de TS" };
const conMutmut = { skip: hayMutmut ? false : "sin mutmut (uv sync --extra dev en la raíz del engine)" };
const conLasDos = { skip: conStryker.skip || conMutmut.skip };

// ── Partes puras ────────────────────────────────────────────────────────────────────────────────────

test("clasificar: muta el código y deja fuera pruebas, documentación, configuración y lo generado", () => {
  const casos = {
    "src/suma.ts": "stryker",
    "web/src/lib/fechas.tsx": "stryker",
    "scripts/release.mjs": "stryker",
    "server/tools/plan.py": "mutmut",
    "test/suma.test.ts": "prueba",
    "web/e2e/detalle.spec.ts": "prueba",
    "src/__tests__/x.js": "prueba",
    "tests/test_plan.py": "prueba",
    "server/conftest.py": "prueba",
    "packages/cli/test/fixtures/mutar/py/suma.py": "prueba",
    "README.md": "documentación",
    "doc/plans/x.md": "documentación",
    "vite.config.ts": "configuración",
    "web/stryker.config.mjs": "configuración",
    ".github/workflows/ci.yml": "configuración",
    "package.json": "configuración",
    "setup.py": "configuración",
    "src/types.d.ts": "generado",
    "dist/index.js": "generado",
    "web/node_modules/x/index.js": "generado",
    ".quality/mutacion/mutmut-raiz/suma.py": "generado",
    "mutants/suma.py": "generado",
    "assets/logo.png": "no es código",
  };
  for (const [rel, esperado] of Object.entries(casos)) {
    const c = clasificar(rel);
    assert.equal(c.herramienta ?? c.motivo, esperado, rel);
  }
});

test("parsearDiff y rangos: las líneas añadidas o cambiadas de cada fichero", () => {
  const diff = [
    "diff --git a/src/suma.ts b/src/suma.ts",
    "--- a/src/suma.ts",
    "+++ b/src/suma.ts",
    "@@ -2,0 +3,3 @@ export function suma",
    "+  if (a < 0) {",
    "@@ -9 +12 @@",
    "-x",
    "+y",
    "@@ -20,2 +22,0 @@",
    "diff --git a/nuevo.py b/nuevo.py",
    "--- /dev/null",
    "+++ b/nuevo.py",
    "@@ -0,0 +1,2 @@",
    "diff --git a/borrado.py b/borrado.py",
    "--- a/borrado.py",
    "+++ /dev/null",
    "@@ -1,2 +0,0 @@",
  ].join("\n");
  const m = parsearDiff(diff);
  assert.deepEqual([...m.keys()], ["src/suma.ts", "nuevo.py"]);
  assert.deepEqual([...m.get("src/suma.ts")], [3, 4, 5, 12]);
  assert.deepEqual([...m.get("nuevo.py")], [1, 2]);
  assert.deepEqual(rangos(new Set([12, 3, 5, 4, 7])), [[3, 5], [7, 7], [12, 12]]);
});

test("motivoDesactivada: el comentario que desactiva una línea y su motivo", () => {
  assert.equal(motivoDesactivada("  // Stryker disable next-line all: con b = 0 da lo mismo", "stryker"), "con b = 0 da lo mismo");
  assert.equal(motivoDesactivada("  // Stryker disable next-line all", "stryker"), "");
  assert.equal(motivoDesactivada("x = 1 /* Stryker disable next-line EqualityOperator: frontera */", "stryker"), "frontera");
  assert.equal(motivoDesactivada("  return a + b;", "stryker"), null);
  assert.equal(motivoDesactivada("    return a + b  # pragma: no mutate: el orden no importa", "mutmut"), "el orden no importa");
  assert.equal(motivoDesactivada("    x = 1  # pragma: no mutate", "mutmut"), "");
  assert.equal(motivoDesactivada("    x = 1  # pragma: no mutate block — tabla fija", "mutmut"), "tabla fija");
  assert.equal(motivoDesactivada("    x = 1  # pragma: no cover", "mutmut"), null);
});

test("configStryker: sin configuración propia usa `npm test`; con ella, la importa y pisa lo cambiado", () => {
  const dir = mkdtempSync(join(tmpdir(), "specbox-mutar-config-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", scripts: { test: "node --test" } }));
  const comun = { dirGrupo: dir, mutate: ["src/a.ts:3-5", "src/a.ts:9-9"], concurrencia: 14, informe: "/tmp/i.json", temporal: "/tmp/t" };
  const sin = configStryker(comun);
  assert.equal(sin.propia, null);
  assert.match(sin.contenido, /"testRunner":"command"/);
  assert.match(sin.contenido, /"mutate":\["src\/a\.ts:3-5","src\/a\.ts:9-9"\]/);
  assert.match(sin.contenido, /"concurrency":14/);
  assert.match(sin.contenido, /break: null/);
  writeFileSync(join(dir, "stryker.config.json"), JSON.stringify({ testRunner: "vitest", thresholds: { break: 80 } }));
  const con = configStryker(comun);
  assert.equal(con.propia, join(dir, "stryker.config.json"));
  assert.match(con.contenido, /import base from "file:.*stryker\.config\.json" with \{ type: "json" \}/);
  assert.doesNotMatch(con.contenido, /"testRunner":"command"/);
});

test("veredicto: cuentan los mutantes de lo cambiado; fuera, no; sin resultado o con error, nunca verde", () => {
  const plan = { mutar: [{ fichero: "src/a.ts", herramienta: "stryker", lineas: [3, 4, 5], desactivadas: [] }], noSeMutan: [] };
  const base = { herramienta: "stryker", grupo: "", mutados: ["src/a.ts"] };
  const m = (desde, estado, hasta = desde) => ({ fichero: "src/a.ts", herramienta: "stryker", desde, hasta, estado, que: "x" });

  const verde = veredicto({ plan, resultados: [{ ...base, mutantes: [m(3, "muere"), m(9, "sobrevive"), m(4, "no cuenta")] }] });
  assert.equal(verde.estado, "verde");
  assert.equal(verde.ficheros[0].mutantes, 1);
  assert.deepEqual(verde.fuera.map((x) => x.linea), [9]);

  const rojo = veredicto({ plan, resultados: [{ ...base, mutantes: [m(3, "muere"), m(1, "sobrevive", 7)] }] });
  assert.equal(rojo.estado, "rojo");
  assert.deepEqual(rojo.sobreviven.map((x) => `${x.fichero}:${x.linea}`), ["src/a.ts:1"]);

  assert.equal(veredicto({ plan, resultados: [{ ...base, mutantes: [m(3, "sin resultado")] }] }).estado, "sin comprobar");
  assert.equal(veredicto({ plan, resultados: [{ herramienta: "stryker", grupo: "", error: "sinStryker" }] }).estado, "sin comprobar");

  // Todos los mutantes de lo cambiado dan error (compilación o ejecución): no se ha probado nada, y
  // eso no es «las líneas cambiadas no dan mutantes» (UC-14802; pasó en el portal con un mock roto).
  const enError = veredicto({ plan, resultados: [{ ...base, mutantes: [m(3, "no cuenta"), m(4, "no cuenta"), m(9, "muere")] }] });
  assert.equal(enError.estado, "sin comprobar");
  assert.equal(enError.enError, 2);
  // Con alguno que sí cuenta, los que dan error se descartan como siempre.
  assert.equal(veredicto({ plan, resultados: [{ ...base, mutantes: [m(3, "no cuenta"), m(4, "muere")] }] }).estado, "verde");

  const sinMotivo = { mutar: [{ ...plan.mutar[0], desactivadas: [{ fichero: "src/a.ts", linea: 4, motivo: "" }] }], noSeMutan: [] };
  assert.equal(veredicto({ plan: sinMotivo, resultados: [{ ...base, mutantes: [m(3, "muere")] }] }).estado, "rojo");
});

// ── UC-15301: un lenguaje sin mutador nunca da verde ────────────────────────────────────────────────

test("UC-15301 AC-03: las pruebas y los generados de Go, Dart y PHP son «prueba» o «generado»; su código, «sin mutador»", () => {
  const casos = {
    "cmd/api/main.go": "Go",
    "lib/src/factura.dart": "Dart",
    "app/Models/Factura.php": "PHP",
    "internal/factura_test.go": "prueba",
    "integration_test/app_test.dart": "prueba",
    "modules/facturas/FacturaTest.php": "prueba",
    "tests/Feature/FacturaTest.php": "prueba",
    "lib/modelos/factura.g.dart": "generado",
    "lib/modelos/factura.freezed.dart": "generado",
    "api/v1/factura.pb.go": "generado",
    "vendor/laravel/framework/src/Foundation/Application.php": "generado",
    // Manifiestos y configuración con extensión de código: un cambio de dependencias no avisa.
    "android/app/build.gradle.kts": "configuración",
    "settings.gradle.kts": "configuración",
    "Package.swift": "configuración",
    "mix.exs": "configuración",
    "config/app.php": "configuración",
    "api/config/database.php": "configuración",
    "config/runtime.exs": "configuración",
    "config/environments/production.rb": "configuración",
  };
  for (const [rel, esperado] of Object.entries(casos)) {
    const c = clasificar(rel);
    assert.equal(c.herramienta ?? c.sinMutador ?? c.motivo, esperado, rel);
  }
});

test("un .blade.php es plantilla", () => {
  assert.deepEqual(clasificar("resources/views/facturas/index.blade.php"), { motivo: "plantilla" });
  assert.equal(clasificar("app/View/Components/Factura.php").sinMutador, "PHP");
});

test("UC-15301: con código sin mutador el veredicto nunca es verde; un superviviente sigue en rojo", () => {
  const plan = {
    mutar: [{ fichero: "src/a.ts", herramienta: "stryker", lineas: [3], desactivadas: [] }],
    sinMutador: [{ fichero: "cmd/main.go", lenguaje: "Go", lineas: [4, 5] }],
    noSeMutan: [],
  };
  const base = { herramienta: "stryker", grupo: "", mutados: ["src/a.ts"] };
  const m = (estado) => ({ fichero: "src/a.ts", herramienta: "stryker", desde: 3, hasta: 3, estado, que: "x" });
  const todosMueren = veredicto({ plan, resultados: [{ ...base, mutantes: [m("muere")] }] });
  assert.equal(todosMueren.estado, "sin comprobar");
  assert.deepEqual(todosMueren.sinMutador.map((s) => [s.fichero, s.lenguaje]), [["cmd/main.go", "Go"]]);
  assert.equal(veredicto({ plan, resultados: [{ ...base, mutantes: [m("sobrevive")] }] }).estado, "rojo");
  assert.equal(veredicto({ plan: { ...plan, sinMutador: [] }, resultados: [{ ...base, mutantes: [m("muere")] }] }).estado, "verde");
});

// ── El bloque sobre un repositorio de verdad ──────────────────────────────────────────────────────────

function git(dir, ...args) {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

/** El fichero sin sus líneas [desde, hasta] (1 = primera): la versión de main, sin la comprobación. */
function sinLineas(texto, desde, hasta) {
  return texto
    .split("\n")
    .filter((_, i) => i + 1 < desde || i + 1 > hasta)
    .join("\n");
}

const SUMA_TS = readFileSync(join(FIXTURE, "ts", "suma.ts"), "utf8");
const SUMA_PY = readFileSync(join(FIXTURE, "py", "suma.py"), "utf8");
const COMPROBACION_TS = [3, 5];
const COMPROBACION_PY = [3, 4];

/** Un repositorio con los proyectos de prueba en main (sin la comprobación) y una rama encima. */
function repositorio(proyectos, { conNodeModules = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "specbox-mutar-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "pruebas@specbox.invalid");
  git(dir, "config", "user.name", "Pruebas");
  writeFileSync(join(dir, ".gitignore"), "node_modules\n");
  writeFileSync(join(dir, "README.md"), "# Proyecto de prueba\n");
  for (const [destino, origen] of Object.entries(proyectos)) {
    const d = join(dir, destino);
    mkdirSync(d, { recursive: true });
    cpSync(join(FIXTURE, origen), d, { recursive: true });
    if (origen === "ts") {
      writeFileSync(join(d, "suma.ts"), sinLineas(SUMA_TS, ...COMPROBACION_TS));
      if (conNodeModules) symlinkSync(NODE_MODULES, join(d, "node_modules"), "dir");
    } else {
      writeFileSync(join(d, "suma.py"), sinLineas(SUMA_PY, ...COMPROBACION_PY));
    }
  }
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "feature/UC-99902-negativos");
  return dir;
}

/** La rama añade la comprobación del negativo en los proyectos dados. */
function anadirComprobacion(dir, proyectos) {
  for (const [destino, origen] of Object.entries(proyectos)) {
    if (origen === "ts") writeFileSync(join(dir, destino, "suma.ts"), SUMA_TS);
    else writeFileSync(join(dir, destino, "suma.py"), SUMA_PY);
  }
}

function bloque(dir, env = {}) {
  const t0 = Date.now();
  const ciDir = env.CI_DIR ?? mkdtempSync(join(tmpdir(), "specbox-mutar-ci-"));
  const r = spawnSync("bash", [BLOQUE, "--base", "main"], {
    cwd: dir,
    encoding: "utf8",
    // Textos en español (pickLang lee LC_ALL, LC_MESSAGES y LANG): los AC citan «nada que mutar».
    env: {
      ...process.env, LC_ALL: "", LC_MESSAGES: "es_ES.UTF-8", SPECBOX_CLI: CLI, SPECBOX_MUTMUT_PYTHON: PY,
      SPECBOX_MUTAR_CONCURRENCIA: "2", CI_DIR: ciDir, ...env,
    },
  });
  const ruta = join(dir, ".quality", "mutacion", "informe.json");
  const resumen = join(ciDir, "mutacion.resumen");
  return {
    code: r.status,
    salida: `${r.stdout}${r.stderr}`,
    ms: Date.now() - t0,
    informe: existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : null,
    resumen: existsSync(resumen) ? readFileSync(resumen, "utf8").trim() : null,
  };
}

/** `specbox mutar` sobre un repositorio, con los textos en español. */
function mutar(dir, args = [], env = {}) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [CLI, "mutar", "--base", "main", ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "", LC_MESSAGES: "es_ES.UTF-8", SPECBOX_MUTAR_CONCURRENCIA: "2", ...env },
  });
  const ruta = join(dir, ".quality", "mutacion", "informe.json");
  return {
    code: r.status,
    salida: `${r.stdout}${r.stderr}`,
    ms: Date.now() - t0,
    informe: existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : null,
  };
}

/** Un repositorio con `base` en main y una rama que escribe (o borra, con null) los ficheros de `rama`. */
function repoCon(base, rama, { sinCommit = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "specbox-mutar-lenguajes-"));
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "pruebas@specbox.invalid");
  git(dir, "config", "user.name", "Pruebas");
  const escribir = (ficheros) => {
    for (const [ruta, contenido] of Object.entries(ficheros)) {
      if (contenido === null) {
        rmSync(join(dir, ruta), { force: true });
        continue;
      }
      mkdirSync(dirname(join(dir, ruta)), { recursive: true });
      writeFileSync(join(dir, ruta), contenido);
    }
  };
  escribir({ "README.md": "# Proyecto de prueba\n", ...base });
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "feature/UC-99903-lenguajes");
  const despues = Object.fromEntries(Object.entries(rama).filter(([ruta]) => !sinCommit.includes(ruta)));
  escribir(despues);
  git(dir, "add", "-A");
  if (git(dir, "status", "--porcelain")) git(dir, "commit", "-q", "-m", "feat(UC-99903): cambios");
  escribir(Object.fromEntries(Object.entries(rama).filter(([ruta]) => sinCommit.includes(ruta))));
  return dir;
}

const PRUEBA_TS_ARREGLADA = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suma } from '../suma.ts';

test('suma dos importes', () => {
  assert.equal(suma(2, 3), 5);
  assert.equal(suma(0, 3), 3);
});

test('un importe negativo es un error', () => {
  assert.throws(() => suma(-1, 3), { message: 'negativo' });
});
`;

const PRUEBA_PY_ARREGLADA = `import pytest
from suma import suma


def test_suma():
    assert suma(2, 3) == 5
    assert suma(0, 3) == 3


def test_negativo():
    with pytest.raises(ValueError, match="^negativo$"):
        suma(-1, 3)
`;

test("AC-01: una rama que cambia 2 ficheros de código muta solo esos 2 y da cada superviviente con fichero y línea", conLasDos, () => {
  const proyectos = { web: "ts", api: "py" };
  const dir = repositorio(proyectos);
  anadirComprobacion(dir, proyectos);
  writeFileSync(join(dir, "README.md"), "# Proyecto de prueba\n\nLos importes negativos son un error.\n");
  writeFileSync(join(dir, "web", "test", "resta.test.ts"), `${readFileSync(join(FIXTURE, "ts", "test", "resta.test.ts"), "utf8")}\ntest('resta cero', () => { assert.equal(resta(3, 0), 3); });\n`);
  git(dir, "commit", "-q", "-am", "feat(UC-99902): los importes negativos son un error");

  const r = bloque(dir);
  assert.equal(r.code, 1, r.salida);
  assert.equal(r.informe.estado, "rojo");

  // Solo esos 2: lo dicen los informes de las propias herramientas, no solo el texto de la orden.
  const stryker = JSON.parse(readFileSync(join(dir, ".quality", "mutacion", "stryker-web.json"), "utf8"));
  assert.deepEqual(Object.keys(stryker.files), ["suma.ts"]);
  assert.ok(existsSync(join(dir, ".quality", "mutacion", "mutmut-api", "suma.py.meta")));
  assert.ok(!existsSync(join(dir, ".quality", "mutacion", "mutmut-api", "resta.py.meta")));
  assert.deepEqual(r.informe.ficheros.map((f) => [f.fichero, f.mutado]), [["api/suma.py", true], ["web/suma.ts", true]].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  assert.deepEqual(
    r.informe.noSeMutan.map((x) => `${x.fichero} (${x.motivo})`),
    ["README.md (documentación)", "web/test/resta.test.ts (prueba)"],
  );

  // Cada superviviente con su fichero y su línea, dentro de las líneas cambiadas.
  assert.ok(r.informe.sobreviven.length > 0);
  const dentro = { "web/suma.ts": COMPROBACION_TS, "api/suma.py": COMPROBACION_PY };
  for (const s of r.informe.sobreviven) {
    const [a, b] = dentro[s.fichero];
    assert.ok(Number.isInteger(s.linea) && s.linea >= a && s.linea <= b, `${s.fichero}:${s.linea}`);
    assert.match(r.salida, new RegExp(`· ${s.fichero.replace(/[./]/g, "\\$&")}:${s.linea}  `));
  }
  assert.deepEqual([...new Set(r.informe.sobreviven.map((s) => s.fichero))].sort(), ["api/suma.py", "web/suma.ts"]);
  assert.ok(r.informe.ficheros.find((f) => f.fichero === "web/suma.ts").mueren > 0, "las pruebas corren de verdad");
});

test("AC-02 (TS, Stryker): la prueba débil deja el bloque en rojo; corregida, en verde", conStryker, () => {
  const dir = repositorio({ ".": "ts" });
  anadirComprobacion(dir, { ".": "ts" });
  git(dir, "commit", "-q", "-am", "feat(UC-99902): los importes negativos son un error");

  const rojo = bloque(dir);
  assert.equal(rojo.code, 1, rojo.salida);
  assert.equal(rojo.informe.estado, "rojo");
  // Sobrevive el mutante que quita la comprobación (la condición `a < 0` cambiada), en su línea.
  assert.ok(rojo.informe.sobreviven.some((s) => s.fichero === "suma.ts" && s.linea === 3), JSON.stringify(rojo.informe.sobreviven));
  // La prueba débil sí mata algún mutante (`a < 0` → `true` hace fallar suma(2, 3)): las pruebas corren de verdad.
  assert.ok(rojo.informe.ficheros[0].mueren > 0, JSON.stringify(rojo.informe.ficheros));
  assert.match(rojo.salida, /En rojo: \d+ mutantes? sobreviven? en las líneas cambiadas/);

  writeFileSync(join(dir, "test", "suma.test.ts"), PRUEBA_TS_ARREGLADA);
  const verde = bloque(dir);
  assert.equal(verde.code, 0, verde.salida);
  assert.equal(verde.informe.estado, "verde");
  const [suma] = verde.informe.ficheros;
  assert.equal(suma.fichero, "suma.ts");
  assert.ok(suma.mutantes > 0, "un verde sin mutantes no vale");
  assert.equal(suma.mueren, suma.mutantes);
  assert.deepEqual(verde.informe.sobreviven, []);
});

test("AC-02 (Python, mutmut): la prueba débil deja el bloque en rojo; corregida, en verde", conMutmut, () => {
  const dir = repositorio({ ".": "py" });
  anadirComprobacion(dir, { ".": "py" });
  git(dir, "commit", "-q", "-am", "feat(UC-99902): los importes negativos son un error");

  const rojo = bloque(dir);
  assert.equal(rojo.code, 1, rojo.salida);
  assert.equal(rojo.informe.estado, "rojo");
  assert.ok(rojo.informe.sobreviven.some((s) => s.fichero === "suma.py" && s.linea === 3), JSON.stringify(rojo.informe.sobreviven));

  writeFileSync(join(dir, "tests", "test_suma.py"), PRUEBA_PY_ARREGLADA);
  const verde = bloque(dir);
  assert.equal(verde.code, 0, verde.salida);
  assert.equal(verde.informe.estado, "verde");
  const [suma] = verde.informe.ficheros;
  assert.equal(suma.fichero, "suma.py");
  assert.ok(suma.mutantes > 0, "un verde sin mutantes no vale");
  assert.equal(suma.mueren, suma.mutantes);
  assert.deepEqual(verde.informe.sobreviven, []);
});

test("AC-03: sin código cambiado, «nada que mutar» en menos de 5 s y sin buscar las herramientas", () => {
  // Sin Stryker ni mutmut a mano: si el bloque los buscara, no daría «nada que mutar».
  const sinHerramientas = { SPECBOX_MUTMUT_PYTHON: "/no/existe/python" };

  const vacia = repositorio({ ".": "ts" }, { conNodeModules: false });
  const r1 = bloque(vacia, sinHerramientas);
  assert.equal(r1.code, 0, r1.salida);
  assert.match(r1.salida, /nada que mutar/);
  assert.ok(r1.ms < 5000, `${r1.ms} ms`);

  const soloDocs = repositorio({ ".": "ts", api: "py" }, { conNodeModules: false });
  writeFileSync(join(soloDocs, "README.md"), "# Proyecto de prueba\n\nMás documentación.\n");
  writeFileSync(join(soloDocs, "test", "suma.test.ts"), PRUEBA_TS_ARREGLADA);
  writeFileSync(join(soloDocs, "api", "tests", "test_suma.py"), PRUEBA_PY_ARREGLADA);
  writeFileSync(join(soloDocs, "package.json"), `${readFileSync(join(soloDocs, "package.json"), "utf8").trim()}\n`.replace('"private": true', '"private": true,\n  "description": "prueba"'));
  git(soloDocs, "commit", "-q", "-am", "docs: más documentación y pruebas");
  const r2 = bloque(soloDocs, sinHerramientas);
  assert.equal(r2.code, 0, r2.salida);
  assert.match(r2.salida, /nada que mutar/);
  assert.ok(r2.ms < 5000, `${r2.ms} ms`);
  assert.equal(r2.informe.estado, "nada");
  assert.deepEqual(r2.informe.noSeMutan.map((x) => x.motivo).sort(), ["configuración", "documentación", "prueba", "prueba"]);
});

test("sin la herramienta el bloque queda en aviso (sin comprobar), nunca en verde", () => {
  const dir = repositorio({ ".": "ts" }, { conNodeModules: false });
  anadirComprobacion(dir, { ".": "ts" });
  const r = bloque(dir);
  assert.equal(r.code, 3, r.salida);
  assert.match(r.salida, /Falta Stryker/);
  assert.equal(r.informe.estado, "sin comprobar");
});

// ── UC-15301: código de un lenguaje sin mutador ─────────────────────────────────────────────────────

const SUMA_GO = "package suma\n\nfunc Suma(a, b int) int {\n\treturn a + b\n}\n";
const SUMA_GO_CON_COMPROBACION = "package suma\n\nfunc Suma(a, b int) int {\n\tif a < 0 {\n\t\tpanic(\"negativo\")\n\t}\n\treturn a + b\n}\n";
const SUMA_DART = "int suma(int a, int b) {\n  if (a < 0) throw ArgumentError('negativo');\n  return a + b;\n}\n";
const FACTURA_PHP = "<?php\n\nnamespace App\\Models;\n\nclass Factura\n{\n    public function total(int $base): int\n    {\n        return $base;\n    }\n}\n";
const FACTURA_PHP_CON_IVA = FACTURA_PHP.replace("return $base;", "if ($base < 0) {\n            throw new \\InvalidArgumentException('negativo');\n        }\n\n        return (int) round($base * 1.21);");

test("UC-15301 AC-01: una rama que solo cambia Go y Dart sale con 2, «sin comprobar», con cada fichero, su lenguaje y «sin mutador»", () => {
  const dir = repoCon(
    { "cmd/suma/main.go": SUMA_GO },
    { "cmd/suma/main.go": SUMA_GO_CON_COMPROBACION, "lib/suma.dart": SUMA_DART },
    { sinCommit: ["lib/suma.dart"] },
  );
  const r = mutar(dir);
  assert.equal(r.code, 2, r.salida);
  assert.doesNotMatch(r.salida, /nada que mutar/);
  assert.match(r.salida, /cmd\/suma\/main\.go \(Go: sin mutador/);
  assert.match(r.salida, /lib\/suma\.dart \(Dart: sin mutador/);
  assert.match(r.salida, /Sin comprobar: sin mutador para Go, Dart/);
  assert.equal(r.informe.estado, "sin comprobar");
  assert.deepEqual(
    r.informe.sinMutador.map((s) => [s.fichero, s.lenguaje, s.motivo]).sort(),
    [["cmd/suma/main.go", "Go", "sin mutador"], ["lib/suma.dart", "Dart", "sin mutador"]],
  );
  assert.deepEqual(r.informe.sinMutador.find((s) => s.lenguaje === "Go").lineas, [[4, 6]]);
});

test("UC-15301 AC-02: con PHP cambiado, `specbox mutar --list` enseña cada fichero PHP con lo que falta y sale con 2", () => {
  const dir = repoCon(
    { "app/Models/Factura.php": FACTURA_PHP },
    {
      "app/Models/Factura.php": FACTURA_PHP_CON_IVA,
      "app/Http/Controllers/FacturaController.php": "<?php\n\nnamespace App\\Http\\Controllers;\n\nclass FacturaController\n{\n}\n",
    },
  );
  const r = mutar(dir, ["--list"]);
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /app\/Models\/Factura\.php \(PHP: sin mutador/);
  assert.match(r.salida, /app\/Http\/Controllers\/FacturaController\.php \(PHP: sin mutador/);
  assert.doesNotMatch(r.salida, /nada que mutar/);
});

test("UC-15301 AC-03: una rama que solo añade pruebas y generados de Go, Dart y PHP no avisa", () => {
  const dir = repoCon(
    {},
    {
      "internal/suma_test.go": "package suma\n",
      "integration_test/app_test.dart": "void main() {}\n",
      "modules/facturas/FacturaTest.php": "<?php\n",
      "lib/modelos/factura.g.dart": "// GENERATED CODE\n",
      "lib/modelos/factura.freezed.dart": "// GENERATED CODE\n",
      "api/v1/factura.pb.go": "package v1\n",
    },
  );
  const r = mutar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /nada que mutar/);
  assert.deepEqual(r.informe.noSeMutan.map((x) => x.motivo).sort(), ["generado", "generado", "generado", "prueba", "prueba", "prueba"]);
  assert.deepEqual(r.informe.sinMutador ?? [], []);
});

test("los generados reales de Dart, Go y PHP no avisan", () => {
  const dir = repoCon(
    {},
    {
      "lib/servicios/api.mocks.dart": "// Mocks generated by Mockito\n",
      "lib/rutas/app_router.gr.dart": "// GENERATED CODE\n",
      "lib/api/factura.pb.dart": "// Generated code\n",
      ".dart_tool/flutter_build/dart_plugin_registrant.dart": "// generado\n",
      "pkg/apis/v1/zz_generated.deepcopy.go": "package v1\n",
      "_ide_helper.php": "<?php\n",
      "_ide_helper_models.php": "<?php\n",
    },
  );
  const r = mutar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /nada que mutar/);
  assert.deepEqual([...new Set(r.informe.noSeMutan.map((x) => x.motivo))], ["generado"]);
  assert.equal(r.informe.noSeMutan.length, 7);
});

test("UC-15301 AC-05: plantillas, estilos, shell y SQL siguen en «nada que mutar», salida 0, en menos de 5 s", () => {
  const dir = repoCon(
    {},
    {
      "resources/views/facturas/index.blade.php": "<h1>{{ $factura->numero }}</h1>\n",
      "templates/correo.html.twig": "<p>{{ total }}</p>\n",
      "public/index.html": "<!doctype html>\n",
      "resources/css/app.css": "body { margin: 0; }\n",
      "estilos/tema.scss": "$color: #000;\n",
      "scripts/despliegue.sh": "#!/usr/bin/env bash\necho hola\n",
      "database/esquema.sql": "create table factura (id int);\n",
    },
  );
  const r = bloque(dir, { SPECBOX_MUTMUT_PYTHON: "/no/existe/python" });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /nada que mutar/);
  assert.ok(r.ms < 5000, `${r.ms} ms`);
  assert.equal(r.informe.estado, "nada");
  assert.equal(r.informe.noSeMutan.find((x) => x.fichero.endsWith(".blade.php")).motivo, "plantilla");
});

test("un .go que solo borra líneas no avisa", () => {
  const dir = repoCon({ "suma/suma.go": SUMA_GO_CON_COMPROBACION }, { "suma/suma.go": SUMA_GO });
  const r = mutar(dir);
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /nada que mutar/);
  assert.deepEqual(r.informe.noSeMutan, [{ fichero: "suma/suma.go", motivo: "solo borra líneas" }]);
});

test("UC-15301 AC-04: con una rama de Go o Dart el bloque queda en aviso (3) y su resumen nombra el lenguaje", () => {
  const dir = repoCon({ "cmd/suma/main.go": SUMA_GO }, { "cmd/suma/main.go": SUMA_GO_CON_COMPROBACION, "lib/suma.dart": SUMA_DART });
  const r = bloque(dir);
  assert.equal(r.code, 3, r.salida);
  assert.match(r.resumen, /^aviso: sin comprobar: sin mutador para Go, Dart/);
  assert.equal(r.informe.estado, "sin comprobar");
});

test("TS en verde con un .go queda sin comprobar", conStryker, () => {
  const dir = repositorio({ ".": "ts" });
  anadirComprobacion(dir, { ".": "ts" });
  writeFileSync(join(dir, "test", "suma.test.ts"), PRUEBA_TS_ARREGLADA);
  mkdirSync(join(dir, "herramientas"), { recursive: true });
  writeFileSync(join(dir, "herramientas", "suma.go"), SUMA_GO);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "feat(UC-99903): TS probado y una herramienta en Go");

  const r = bloque(dir);
  assert.equal(r.code, 3, r.salida);
  assert.equal(r.informe.estado, "sin comprobar");
  const [suma] = r.informe.ficheros;
  assert.equal(suma.fichero, "suma.ts");
  assert.ok(suma.mutantes > 0 && suma.mueren === suma.mutantes, JSON.stringify(r.informe.ficheros));
  assert.deepEqual(r.informe.sinMutador.map((s) => [s.fichero, s.lenguaje]), [["herramientas/suma.go", "Go"]]);
  assert.match(r.resumen, /sin mutador para Go/);
});
