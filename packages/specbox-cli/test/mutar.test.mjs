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
// UC-15301 — La mutación no da verde con código de un lenguaje sin mutador: Go, Dart y los demás sin
// mutador se listan con su lenguaje y dejan la orden en 2 y el bloque en aviso; sus pruebas y
// sus generados no avisan; plantillas, estilos, shell y SQL siguen en «nada que mutar».
//
// UC-15302 — Infection muta el PHP que cambia la rama. Aquí, con un PHP falso (SPECBOX_PHP) que apunta
// la orden y deja el informe de Infection que se le da, con la forma real de Infection 0.35
// (fixtures/mutar/infection/). AC-01 y AC-05 con un Infection de verdad en Docker: mutar-php.test.mjs.
//
// Las pruebas de AC pasan por el bloque (templates/ci-local/bloque-mutacion.sh) sobre un repositorio
// temporal copiado de fixtures/mutar. Necesitan Stryker (npm ci en packages/specbox-cli) y mutmut
// (uv sync --extra dev en la raíz del engine, o SPECBOX_MUTMUT_PYTHON): sin ellos se saltan, y un
// recibo vale solo sin saltos.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { clasificar, configStryker, motivoDesactivada, parsearDiff, rangos, runMutar, veredicto } from "../lib/mutar.mjs";
import {
  configInfection, esLaravel, ficheroDeRuta, fueraDeFuente, hilosInfection, leerInforme, leerJson5, limpiarCopiasRepaso, lineasDelMutante, modoPruebas,
  separarConfiguracion, tiempoDelRepaso,
} from "../lib/mutar-infection.mjs";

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
    "app/Models/Factura.php": "infection",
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
  assert.equal(clasificar("app/View/Components/Factura.php").herramienta, "infection");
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
      SPECBOX_MUTAR_CONCURRENCIA: "2", SPECBOX_MUTAR_PASADAS: "", CI_DIR: ciDir, ...env,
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
    env: { ...process.env, LC_ALL: "", LC_MESSAGES: "es_ES.UTF-8", SPECBOX_MUTAR_CONCURRENCIA: "2", SPECBOX_INFECTION_FICHEROS_ENTEROS: "", SPECBOX_INFECTION_OPCIONES: "", SPECBOX_INFECTION_TIEMPO_REPASO: "", SPECBOX_MUTAR_PASADAS: "", ...env },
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
function repoCon(base, rama, { sinCommit = [], padre = tmpdir() } = {}) {
  const dir = mkdtempSync(join(padre, "specbox-mutar-lenguajes-"));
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
  // Desde UC-15302 el PHP tiene mutador (Infection): lo que falta es Infection en el proyecto.
  writeFileSync(join(dir, "composer.json"), '{"require": {"php": "^8.4"}}\n');
  const r = mutar(dir, ["--list"]);
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /app\/Models\/Factura\.php \(infection, líneas [^)]+\): falta Infection/);
  assert.match(r.salida, /app\/Http\/Controllers\/FacturaController\.php \(infection, líneas [^)]+\): falta Infection/);
  assert.match(r.salida, /composer require --dev infection\/infection/);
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

// ── UC-15304: el bloque no se fía de una CLI que no conoce el contrato de mutación ───────────────────
// Con la CLI 6.55, que no sabe de PHP ni del «sin comprobar» de los lenguajes sin mutador, la plantilla
// de Laravel daba «nada que mutar» en verde con PHP cambiado (visto el 2026-12-07 sobre un Laravel 12).
// El bloque pregunta antes `specbox _capacidades`; la 6.55 responde unknown_command y sale con 1.

function cliFalsa(capacidades) {
  const dir = mkdtempSync(join(tmpdir(), "specbox cli antigua ñ-"));
  const ruta = join(dir, "specbox");
  writeFileSync(ruta, [
    "#!/bin/sh",
    "case \"$1\" in",
    `  _capacidades) ${capacidades} ;;`,
    "  _*) echo '{\"ok\":false,\"reason\":\"unknown_command\"}'; exit 1 ;;",
    "  *) echo 'Mutation: nothing to mutate (the branch changes 1 file, none of them code).'; exit 0 ;;",
    "esac",
    "",
  ].join("\n"));
  chmodSync(ruta, 0o755);
  return ruta;
}

test("UC-15304: una CLI que no conoce _capacidades (la 6.55) deja el bloque en aviso, nunca en verde", () => {
  const dir = repoCon({ "app/Models/Factura.php": FACTURA_PHP }, { "app/Models/Factura.php": FACTURA_PHP_CON_IVA });
  const antigua = cliFalsa("echo '{\"ok\":false,\"reason\":\"unknown_command\"}'; exit 1");
  const r = bloque(dir, { SPECBOX_CLI: antigua });
  assert.equal(r.code, 3, r.salida);
  assert.match(r.resumen, /^aviso: sin comprobar: la CLI de SpecBox no es la 6\.57\.0 o posterior/);
  assert.match(r.salida, /npm i -g specbox/);
  assert.doesNotMatch(r.salida, /nothing to mutate/); // no se le pide la mutación
});

test("UC-15304: una respuesta de _capacidades rota o con un contrato anterior también deja el bloque en aviso", () => {
  const dir = repoCon({ "app/Models/Factura.php": FACTURA_PHP }, { "app/Models/Factura.php": FACTURA_PHP_CON_IVA });
  // UC-15602: la 6.56 (contrato 2) contaría como muertos por tiempo mutantes que la 6.57 saca vivos.
  for (const respuesta of ["echo 'no es json'", "echo '{\"ok\":true,\"mutar\":1}'", "echo '{\"ok\":true,\"mutar\":2}'", "echo '{\"ok\":true}'", "exit 0"]) {
    const r = bloque(dir, { SPECBOX_CLI: cliFalsa(respuesta) });
    assert.equal(r.code, 3, `${respuesta}: ${r.salida}`);
    assert.match(r.resumen, /^aviso: sin comprobar: la CLI de SpecBox no es la 6\.57\.0 o posterior/, respuesta);
  }
});

// ── UC-15302: Infection ─────────────────────────────────────────────────────────────────────────────

// PHP falso: apunta su orden (argumentos, carpeta y LARAVEL_PARALLEL_TESTING), deja en --logger-json el
// informe que se le da y sale con la salida y el código pedidos. Vive en una carpeta con espacios y
// acentos, y se lanza como lo hace `specbox mutar`: `sh -c '<SPECBOX_PHP> "$@"'`.
const PHP_FALSO_DIR = mkdtempSync(join(tmpdir(), "specbox php falso ñandú-"));
const PHP_FALSO = join(PHP_FALSO_DIR, "php");
writeFileSync(
  PHP_FALSO,
  `#!${process.execPath}
const { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } = require("node:fs");
const { dirname, resolve } = require("node:path");
const args = process.argv.slice(2);
// La configuración que recibe (el repaso de UC-15602 da su copia), leída mientras corre.
const conf = args.find((a) => a.startsWith("--configuration="));
const rutaConf = conf ? resolve(conf.slice("--configuration=".length)) : null;
const config = rutaConf && existsSync(rutaConf) ? readFileSync(rutaConf, "utf8") : null;
if (process.env.FALSO_REGISTRO) appendFileSync(process.env.FALSO_REGISTRO, JSON.stringify({ args, cwd: process.cwd(), laravel: process.env.LARAVEL_PARALLEL_TESTING ?? null, git: [process.env.GIT_CONFIG_COUNT, process.env.GIT_CONFIG_KEY_0, process.env.GIT_CONFIG_VALUE_0], config }) + "\\n");
const logger = args.find((a) => a.startsWith("--logger-json="));
// Con --id es el repaso: su informe es FALSO_INFORME_REPASO («ninguno»: no deja informe).
const repaso = args.some((a) => a.startsWith("--id="));
const fuente = repaso && process.env.FALSO_INFORME_REPASO ? process.env.FALSO_INFORME_REPASO : process.env.FALSO_INFORME;
if (logger && fuente && fuente !== "ninguno") {
  const destino = resolve(logger.slice("--logger-json=".length));
  mkdirSync(dirname(destino), { recursive: true });
  copyFileSync(fuente, destino);
}
if (repaso && process.env.FALSO_CODIGO_REPASO) process.exit(Number(process.env.FALSO_CODIGO_REPASO));
if (process.env.FALSO_SALIDA) process.stdout.write(process.env.FALSO_SALIDA);
process.exit(Number(process.env.FALSO_CODIGO || 0));
`,
);
chmodSync(PHP_FALSO, 0o755);

const CONFIG_INFECTION = `{
    // Muta app/ con el perfil por defecto.
    "$schema": "vendor/infection/infection/resources/schema.json",
    source: {
        directories: ['app',],
        excludes: ["Legacy", "{Providers/.*Provider\\\\.php}",],
    },
    /* El MSI mínimo del proyecto */
    "minMsi": 90,
}
`;

/** Un proyecto PHP con Infection (vendor/bin/infection) y su configuración en main; la rama escribe `rama`. */
function proyectoPhp(rama, { base = { "app/Models/Factura.php": FACTURA_PHP }, sub = "", config = { "infection.json5": CONFIG_INFECTION }, composer = '{"require": {"php": "^8.4"}}', sinCommit = [], padre } = {}) {
  const pre = sub ? `${sub}/` : "";
  const prefijar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${pre}${k}`, v]));
  const dir = repoCon(
    { ".gitignore": "vendor/\n", ...prefijar({ "composer.json": composer, ...config }), ...prefijar(base) },
    prefijar(rama),
    { sinCommit: sinCommit.map((f) => `${pre}${f}`), padre },
  );
  mkdirSync(join(dir, sub, "vendor", "bin"), { recursive: true });
  writeFileSync(join(dir, sub, "vendor", "bin", "infection"), "#!/usr/bin/env php\n");
  return dir;
}

/** Un mutante de Infection: en la línea `linea` (1 = primera) de `texto`, `de` pasa a `a`. */
function mutanteInfection(fichero, texto, linea, de, a, { mutador = "LessThan", ruta = `/app/${fichero}` } = {}) {
  const lineas = texto.split("\n");
  assert.ok(lineas[linea - 1].includes(de), `${fichero}:${linea} no tiene «${de}»`);
  const nueva = lineas[linea - 1].replace(de, a);
  const mutado = [...lineas.slice(0, linea - 1), nueva, ...lineas.slice(linea)].join("\n");
  return {
    id: `${fichero}-${linea}-${mutador}`,
    mutator: { mutatorName: mutador, originalSourceCode: texto, mutatedSourceCode: mutado, originalFilePath: ruta, originalStartLine: linea },
    diff: `@@ @@\n-${lineas[linea - 1]}\n+${nueva}`,
    processOutput: "",
  };
}

/** El informe JSON de Infection 0.35 con esas listas de mutantes. */
function informeInfection({ escaped = [], killed = [], uncovered = [], errored = [], ignored = [], timeouted = [], skipped = 0 } = {}) {
  const total = escaped.length + killed.length + uncovered.length + errored.length + ignored.length + timeouted.length;
  return {
    stats: {
      totalMutantsCount: total, killedCount: killed.length, killedByStaticAnalysisCount: 0, notCoveredCount: uncovered.length,
      escapedCount: escaped.length, errorCount: errored.length, syntaxErrorCount: 0, skippedCount: skipped, ignoredCount: ignored.length,
      timeOutCount: timeouted.length, msi: 0, mutationCodeCoverage: 100, coveredCodeMsi: 0,
    },
    escaped, timeouted, killed, killedByStaticAnalysis: [], errored, syntaxErrors: [], uncovered, ignored,
  };
}

/**
 * El entorno que lanza el PHP falso con ese informe (y el del repaso, si se da; «ninguno»: sin informe);
 * `registro()` da sus órdenes.
 */
function infectionFalso(informe, { salida = "", codigo = 0, repaso = null, codigoRepaso = null } = {}) {
  const d = mkdtempSync(join(tmpdir(), "specbox-infection-falso-"));
  const env = { SPECBOX_PHP: `"${PHP_FALSO}"`, FALSO_REGISTRO: join(d, "registro.jsonl"), FALSO_SALIDA: salida, FALSO_CODIGO: String(codigo), LARAVEL_PARALLEL_TESTING: "", FALSO_INFORME_REPASO: "", FALSO_CODIGO_REPASO: "" };
  if (informe) {
    env.FALSO_INFORME = join(d, "informe.json");
    writeFileSync(env.FALSO_INFORME, JSON.stringify(informe));
  }
  if (repaso === "ninguno") env.FALSO_INFORME_REPASO = "ninguno";
  else if (repaso) {
    env.FALSO_INFORME_REPASO = join(d, "repaso.json");
    writeFileSync(env.FALSO_INFORME_REPASO, JSON.stringify(repaso));
  }
  if (codigoRepaso !== null) env.FALSO_CODIGO_REPASO = String(codigoRepaso);
  const registro = () => (existsSync(env.FALSO_REGISTRO) ? readFileSync(env.FALSO_REGISTRO, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  return { env, registro };
}

const FACTURA = "app/Models/Factura.php";
// FACTURA_PHP_CON_IVA: la rama cambia las líneas 9 a 13 (la comprobación y el IVA); la 7 no cambia.
const muereMenor = () => mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 9, "$base < 0", "$base <= 0");
const muereIva = () => mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 13, "$base * 1.21", "$base / 1.21", { mutador: "Multiplication" });
const visibilidad = () => mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 7, "public function", "protected function", { mutador: "PublicVisibility" });

test("UC-15302 AC-02: Infection se lanza solo sobre lo cambiado desde el merge-base; un superviviente fuera de lo cambiado no cuenta", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()], escaped: [visibilidad()] }));
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.informe.estado, "verde");
  assert.deepEqual(r.informe.sobreviven, []);
  assert.deepEqual(r.informe.fuera.map((f) => [f.fichero, f.linea]), [[FACTURA, 7]]);
  assert.match(r.informe.fuera[0].que, /^PublicVisibility → protected function/);
  assert.match(r.salida, /Sobreviven fuera de lo cambiado, no cuentan: 1\.\n {2}· app\/Models\/Factura\.php:7 {2}PublicVisibility/);
  assert.match(r.salida, /En verde: los 2 mutantes de las líneas cambiadas mueren/);

  const [orden] = registro();
  const mergeBase = git(dir, "merge-base", "main", "HEAD");
  assert.equal(realpathSync(orden.cwd), realpathSync(dir));
  assert.deepEqual(orden.args.slice(0, 3), ["vendor/bin/infection", "--git-diff-lines", `--git-diff-base=${mergeBase}`]);
  assert.ok(orden.args.includes("--min-msi=0") && orden.args.includes("--min-covered-msi=0"), orden.args.join(" "));
  assert.ok(orden.args.includes("--threads=2"), orden.args.join(" "));
  // git no agrupa renombrados para Infection: un PHP renombrado y editado sale como nuevo.
  assert.deepEqual(orden.git, ["1", "diff.renames", "false"]);
});

test("UC-15302: un PHP renombrado y editado se muta; con PHP en un contenedor que no recibe GIT_CONFIG_*, «sin comprobar» con las -e que faltan", () => {
  // main ya tiene la factura con IVA; la rama la renombra y cambia el tipo (líneas 5 y 13).
  const texto = FACTURA_PHP_CON_IVA.replace("class Factura", "class FacturaEmitida").replace("1.21", "1.10");
  const dir = proyectoPhp({ [FACTURA]: null, "app/Models/FacturaEmitida.php": texto }, { base: { [FACTURA]: FACTURA_PHP_CON_IVA } });
  assert.match(git(dir, "diff", "--name-status", "main"), /^R\d+\tapp\/Models\/Factura\.php\tapp\/Models\/FacturaEmitida\.php$/m);
  const ruta = "/app/app/Models/FacturaEmitida.php";
  const vive = mutanteInfection("app/Models/FacturaEmitida.php", texto, 13, "$base * 1.10", "$base / 1.10", { mutador: "Multiplication", ruta });
  const fuera = mutanteInfection("app/Models/FacturaEmitida.php", texto, 9, "$base < 0", "$base <= 0", { ruta });
  const { env, registro } = infectionFalso(informeInfection({ escaped: [vive, fuera] }));
  const r = mutar(dir, [], env);
  assert.equal(r.code, 1, r.salida);
  // Infection lo muta entero; cuentan sus líneas cambiadas.
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea]), [["app/Models/FacturaEmitida.php", 13]]);
  assert.deepEqual(r.informe.fuera.map((s) => [s.fichero, s.linea]), [["app/Models/FacturaEmitida.php", 9]]);
  assert.deepEqual(registro()[0].git, ["1", "diff.renames", "false"]);

  // En un contenedor sin las -e: no se lanza y se dice qué añadir (también en --list).
  const docker = { SPECBOX_PHP: 'docker run --rm -v "$PWD":/app -w /app imagen php' };
  for (const args of [[], ["--list"]]) {
    const r2 = mutar(dir, args, docker);
    assert.equal(r2.code, 2, r2.salida);
    assert.match(r2.salida, /Infection no ve app\/Models\/FacturaEmitida\.php \(renombrado\): .*-e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0/);
  }
});

test("UC-15302 AC-03: @infection-ignore-all sin motivo en una línea cambiada deja rojo; con su motivo, queda registrada", () => {
  const conMarca = (marca) => FACTURA_PHP_CON_IVA.replace("        if ($base < 0) {", `        ${marca}\n        if ($base < 0) {`);
  const sin = proyectoPhp({ [FACTURA]: conMarca("// @infection-ignore-all") });
  const rSin = mutar(sin, [], infectionFalso(informeInfection()).env);
  assert.equal(rSin.code, 1, rSin.salida);
  assert.equal(rSin.informe.estado, "rojo");
  assert.match(rSin.salida, /app\/Models\/Factura\.php:9 {2}sin motivo: escríbelo al lado/);
  assert.match(rSin.salida, /@infection-ignore-all motivo/);

  const con = proyectoPhp({ [FACTURA]: conMarca("/** @infection-ignore-all el negativo lo rechaza la base de datos */") });
  const rCon = mutar(con, [], infectionFalso(informeInfection()).env);
  assert.equal(rCon.code, 0, rCon.salida);
  assert.deepEqual(rCon.informe.desactivadas, [{ fichero: FACTURA, linea: 9, motivo: "el negativo lo rechaza la base de datos" }]);
});

test("UC-15302 AC-04: sin Infection, sin PHP, sin su configuración o con un PHP nuevo sin añadir a git, «sin comprobar» con cómo arreglarlo", () => {
  const casos = [];
  // Sin Infection en el proyecto.
  const sinInfection = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  rmSync(join(sinInfection, "vendor"), { recursive: true });
  casos.push(["sinInfection", sinInfection, {}, /composer require --dev infection\/infection/]);
  // Sin PHP: ni SPECBOX_PHP ni un `php` que responda (uno roto delante en el PATH).
  const roto = mkdtempSync(join(tmpdir(), "specbox-sin-php-"));
  writeFileSync(join(roto, "php"), "#!/bin/sh\nexit 127\n");
  chmodSync(join(roto, "php"), 0o755);
  casos.push(["sinPhp", proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }), { SPECBOX_PHP: "", PATH: `${roto}:${process.env.PATH}` }, /SPECBOX_PHP='docker run/]);
  // Sin la configuración de Infection.
  casos.push(["sinConfigInfection", proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { config: {} }), {}, /vendor\/bin\/infection --init/]);
  // Un PHP nuevo sin añadir a git: el git diff de Infection no lo ve.
  const nuevo = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA, "app/Models/Linea.php": "<?php\n\nnamespace App\\Models;\n\nclass Linea\n{\n}\n" }, { sinCommit: ["app/Models/Linea.php"] });
  casos.push(["infectionNoLoVe", nuevo, {}, /Infection no ve app\/Models\/Linea\.php: .*git add app\/Models\/Linea\.php/]);

  for (const [error, dir, extra, como] of casos) {
    const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor()] }));
    const r = mutar(dir, [], { ...env, ...extra });
    assert.equal(r.code, 2, `${error}: ${r.salida}`);
    assert.equal(r.informe.estado, "sin comprobar", error);
    assert.deepEqual(r.informe.errores.map((e) => e.error), [error]);
    assert.match(r.salida, como, error);
    assert.match(r.salida, /Sin comprobar: .*la mutación no está en verde/, error);
    assert.deepEqual(registro(), [], `${error}: Infection no se lanza`);
    // --list dice lo mismo sin lanzar nada.
    const l = mutar(dir, ["--list"], { ...env, ...extra });
    assert.equal(l.code, 2, `${error} --list: ${l.salida}`);
    assert.match(l.salida, como, `${error} --list`);
  }

  // Con todo en su sitio, --list sale con 0 y no lanza Infection.
  const listo = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(null);
  const l = mutar(listo, ["--list"], env);
  assert.equal(l.code, 0, l.salida);
  assert.match(l.salida, /app\/Models\/Factura\.php \(infection, líneas 9-13\)\n/);
  assert.deepEqual(registro(), []);
});

test("UC-15302 AC-05: con PHP en un contenedor, cada mutante lleva su fichero y su línea del proyecto", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const vive = mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 13, "$base * 1.21", "$base * 1", { mutador: "Multiplication", ruta: "/app/app/Models/Factura.php" });
  const r = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()], escaped: [vive] })).env);
  assert.equal(r.code, 1, r.salida);
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea, s.herramienta]), [[FACTURA, 13, "infection"]]);
  assert.match(r.salida, /· app\/Models\/Factura\.php:13 {2}Multiplication → +return \(int\) round\(\$base \* 1\);/);
  assert.doesNotMatch(JSON.stringify(r.informe.sobreviven), /\/app\/app\//);

  // Una ruta que no es del proyecto: nunca verde.
  const ajena = mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 9, "$base < 0", "$base <= 0", { ruta: "/app/otro/Cosa.php" });
  const r2 = mutar(dir, [], infectionFalso(informeInfection({ killed: [ajena] })).env);
  assert.equal(r2.code, 2, r2.salida);
  assert.match(r2.salida, /trae rutas que no son del proyecto: \/app\/otro\/Cosa\.php/);
});

test("UC-15302 AC-06: en Laravel, 1 hilo sin LARAVEL_PARALLEL_TESTING=1 y lo dice; con ella, todos y la variable llega a Infection", () => {
  const laravel = '{"require": {"php": "^8.4", "laravel/framework": "^12.0"}}';
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { composer: laravel });

  const uno = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  const r1 = mutar(dir, ["--concurrencia", "4"], uno.env);
  assert.equal(r1.code, 0, r1.salida);
  assert.ok(uno.registro()[0].args.includes("--threads=1"), uno.registro()[0].args.join(" "));
  assert.deepEqual(r1.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 1, nota: "laravelUnHilo", pruebas: "cubren", repaso: null }]);
  assert.match(r1.salida, /es Laravel sin LARAVEL_PARALLEL_TESTING=1: Infection corre con 1 hilo/);

  const todos = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  const r2 = mutar(dir, ["--concurrencia", "4"], { ...todos.env, LARAVEL_PARALLEL_TESTING: "1" });
  assert.equal(r2.code, 0, r2.salida);
  const [orden] = todos.registro();
  assert.ok(orden.args.includes("--threads=4"), orden.args.join(" "));
  assert.equal(orden.laravel, "1");
  assert.deepEqual(r2.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 4, nota: "laravelParalelo", pruebas: "cubren", repaso: null }]);
  assert.match(r2.salida, /Infection corre con 4 hilos y cada uno prueba contra su propia base/);

  // Un contenedor que no recibe la variable: 1 hilo. Fuera de Laravel, todos y sin nota.
  const docker = 'docker run --rm -v "$PWD":/app -w /app imagen php';
  assert.deepEqual(hilosInfection({ laravel: true, env: { LARAVEL_PARALLEL_TESTING: "1", SPECBOX_PHP: docker }, concurrencia: 8 }), { hilos: 1, nota: "laravelSinPasar" });
  assert.deepEqual(hilosInfection({ laravel: true, env: { LARAVEL_PARALLEL_TESTING: "1", SPECBOX_PHP: docker.replace("--rm", "--rm -e LARAVEL_PARALLEL_TESTING") }, concurrencia: 8 }), { hilos: 8, nota: "laravelParalelo" });
  assert.deepEqual(hilosInfection({ laravel: false, env: {}, concurrencia: 8 }), { hilos: 8, nota: null });
  assert.equal(esLaravel(dir), true);
});

test("UC-15302 AC-07: Infection en rojo por el MSI mínimo no es un fallo de la herramienta; los mutantes saltados dejan «sin comprobar»", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const vive = mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 9, "$base < 0", "$base <= 0");
  const msi = infectionFalso(informeInfection({ killed: [muereIva()], escaped: [vive] }), {
    salida: "The minimum required MSI percentage should be 90%, but actual is 50%. Improve the tests!\n", codigo: 1,
  });
  const r = mutar(dir, [], msi.env);
  assert.equal(r.code, 1, r.salida);
  assert.equal(r.informe.estado, "rojo");
  assert.deepEqual(r.informe.errores, []);
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea]), [[FACTURA, 9]]);
  assert.doesNotMatch(r.salida, /no terminó/);

  const saltados = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()], skipped: 2 }));
  const r2 = mutar(dir, [], saltados.env);
  assert.equal(r2.code, 2, r2.salida);
  assert.equal(r2.informe.saltados, 2);
  assert.match(r2.salida, /Sin comprobar: Infection saltó 2 mutantes sin ejecutarlos/);
});

test("UC-15302: sin informe, o con «Could not find any modified files», la mutación queda sin comprobar", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const cae = infectionFalso(null, { salida: "PHP Fatal error: Uncaught Error: Class \"Tests\\TestCase\" not found\n", codigo: 255 });
  const r = mutar(dir, [], cae.env);
  assert.equal(r.code, 2, r.salida);
  assert.match(r.salida, /Infection no terminó en la raíz .*\n.*Class "Tests\\TestCase" not found/);
  assert.match(r.salida, /Sin comprobar: una herramienta no terminó/);

  const salida = readFileSync(join(FIXTURE, "infection", "sin-ficheros.out"), "utf8");
  const nada = infectionFalso(informeInfection(), { salida });
  const r2 = mutar(dir, [], nada.env);
  assert.equal(r2.code, 2, r2.salida);
  assert.match(r2.salida, /Infection no encontró ficheros cambiados en la raíz \(app\/Models\/Factura\.php\): con PHP en un contenedor, monta la raíz del repositorio/);
});

// ── UC-15302: casos límite aceptados en el plan ─────────────────────────────────────────────────────

test("Infection sin líneas que mutar da verde", () => {
  const soloComentario = FACTURA_PHP.replace("    public function total", "    // El total sin impuestos.\n    public function total");
  const dir = proyectoPhp({ [FACTURA]: soloComentario });
  const { env, registro } = infectionFalso(informeInfection());
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.informe.estado, "verde");
  assert.match(r.salida, /En verde: las líneas cambiadas no dan mutantes/);
  assert.equal(registro().length, 1);
});

test("composer.json en una subcarpeta", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { sub: "api" });
  const ruta = "/app/app/Models/Factura.php";
  const vive = mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 13, "$base * 1.21", "$base * 1", { mutador: "Multiplication", ruta });
  const { env, registro } = infectionFalso(informeInfection({ killed: [mutanteInfection(FACTURA, FACTURA_PHP_CON_IVA, 9, "$base < 0", "$base <= 0", { ruta })], escaped: [vive] }));
  const r = mutar(dir, [], env);
  assert.equal(r.code, 1, r.salida);
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea]), [["api/app/Models/Factura.php", 13]]);
  assert.deepEqual(r.informe.grupos.map((g) => g.grupo), ["api"]);
  const [orden] = registro();
  assert.equal(realpathSync(orden.cwd), realpathSync(join(dir, "api")));
  assert.ok(orden.args.includes("--logger-json=../.quality/mutacion/infection-api.json"), orden.args.join(" "));
});

test("mutante de varias líneas toma sus líneas del diff", () => {
  // Grabado con Infection 0.35: Plus junta `return $a` y `+ $b;` (líneas 11 y 12) en una.
  const datos = JSON.parse(readFileSync(join(FIXTURE, "infection", "varias-lineas.json"), "utf8"));
  const plus = datos.killed.find((m) => m.mutator.mutatorName === "Plus");
  assert.deepEqual(lineasDelMutante(plus.mutator.originalSourceCode, plus.mutator.mutatedSourceCode), [11, 12]);
  const leido = leerInforme(datos, { root: "/r", dirGrupo: "/r", planificados: ["src/Suma.php"], conocidos: ["src/Suma.php"] });
  assert.deepEqual(leido.mutantes.map((m) => [m.que.split(" ")[0], m.desde, m.hasta, m.estado]), [["PublicVisibility", 9, 9, "muere"], ["Plus", 11, 12, "muere"]]);

  // Si la rama solo cambia la línea 12, el mutante cuenta; sin líneas que sacar, cuenta siempre.
  const plan = { mutar: [{ fichero: "src/Suma.php", herramienta: "infection", lineas: [12], desactivadas: [] }], sinMutador: [], noSeMutan: [] };
  const vivo = (m) => ({ ...m, estado: "sobrevive" });
  const [, mPlus] = leido.mutantes;
  assert.equal(veredicto({ plan, resultados: [{ mutados: ["src/Suma.php"], mutantes: [vivo(mPlus)] }] }).estado, "rojo");
  assert.equal(veredicto({ plan, resultados: [{ mutados: ["src/Suma.php"], mutantes: [vivo({ ...mPlus, desde: 3, hasta: 3 })] }] }).estado, "verde");
  assert.equal(veredicto({ plan, resultados: [{ mutados: ["src/Suma.php"], mutantes: [vivo({ ...mPlus, desde: 3, hasta: 3, siempre: true })] }] }).estado, "rojo");
  assert.equal(lineasDelMutante("a\nb", "a\nb"), null);
  assert.deepEqual(lineasDelMutante("a\nb\nc", "a\nx\nb\nc"), [1, 2]);
});

test("infection.json5 con comentarios y comas finales", () => {
  const fixture = leerJson5(readFileSync(join(FIXTURE, "php", "infection.json5"), "utf8"));
  assert.deepEqual(fixture.source.directories, ["src"]);
  assert.equal(fixture.minMsi, 90);
  const propia = leerJson5(CONFIG_INFECTION);
  assert.deepEqual(propia.source, { directories: ["app"], excludes: ["Legacy", "{Providers/.*Provider\\.php}"] });
  assert.equal(leerJson5("{'a': 'it\\'s \"x\"', b: [1, 2,], /* c */}").a, "it's \"x\"");
  assert.throws(() => leerJson5("{ a: 'sin cerrar }"));

  assert.equal(fueraDeFuente("app/Models/Factura.php", propia), null);
  assert.equal(fueraDeFuente("routes/web.php", propia), "fuera de source.directories de Infection");
  assert.equal(fueraDeFuente("app/Legacy/Vieja.php", propia), "excluido en source.excludes de Infection");
  assert.equal(fueraDeFuente("app/Providers/AppServiceProvider.php", propia), "excluido en source.excludes de Infection");

  // Un .dist con comentarios: lo que queda fuera de su configuración va a «No se mutan».
  const dir = proyectoPhp(
    { [FACTURA]: FACTURA_PHP_CON_IVA, "app/Legacy/Vieja.php": "<?php\n\nfunction vieja(): int\n{\n    return 1;\n}\n", "routes/web.php": "<?php\n\nreturn [];\n" },
    { config: { "infection.json5.dist": CONFIG_INFECTION } },
  );
  assert.equal(configInfection(dir).fichero, "infection.json5.dist");
  const r = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()] })).env);
  assert.equal(r.code, 0, r.salida);
  assert.deepEqual(r.informe.ficheros.map((f) => f.fichero), [FACTURA]);
  assert.deepEqual(
    r.informe.noSeMutan.filter((x) => x.fichero.endsWith(".php")).map((x) => [x.fichero, x.motivo]).sort(),
    [["app/Legacy/Vieja.php", "excluido en source.excludes de Infection"], ["routes/web.php", "fuera de source.directories de Infection"]],
  );

  const ilegible = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { config: { "infection.json": "{ source: " } });
  const r2 = mutar(ilegible, [], infectionFalso(informeInfection()).env);
  assert.equal(r2.code, 2, r2.salida);
  assert.match(r2.salida, /La configuración de Infection de la raíz no se puede leer: infection\.json/);

  // Sin source.directories todo el PHP quedaría fuera y la rama, en «nada que mutar»: no vale.
  const sinCarpetas = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { config: { "infection.json5": "{ mutators: { '@default': true } }" } });
  const r3 = mutar(sinCarpetas, [], infectionFalso(informeInfection()).env);
  assert.equal(r3.code, 2, r3.salida);
  assert.match(r3.salida, /infection\.json5: sin source\.directories/);
  assert.doesNotMatch(r3.salida, /nada que mutar/);
});

test("@infection-ignore-all en // y en /** */", () => {
  const casos = [
    ["        // @infection-ignore-all el negativo lo valida la base", "el negativo lo valida la base"],
    ["        /** @infection-ignore-all: equivalente, round() ya redondea */", "equivalente, round() ya redondea"],
    ["     * @infection-ignore-all motivo en un docblock", "motivo en un docblock"],
    ["        # @infection-ignore-all — con guion", "con guion"],
    ["        // @infection-ignore-all", ""],
    ["        /** @infection-ignore-all */", ""],
    ["        $total = $base; // sin anotación", null],
    ["        // @infection-ignore-allways no es la anotación", null],
  ];
  for (const [linea, motivo] of casos) assert.equal(motivoDesactivada(linea, "infection"), motivo, linea);
  // @infection-ignore <Mutadores>: el motivo va en una línea de al lado del mismo comentario.
  assert.equal(motivoDesactivada("     * @infection-ignore LessThan, GreaterThan", "infection", { anterior: "    /**", siguiente: "     * el límite es inclusivo por contrato" }), "el límite es inclusivo por contrato");
  assert.equal(motivoDesactivada("     * @infection-ignore LessThan", "infection", { anterior: "    /**", siguiente: "     */" }), "");
  assert.equal(motivoDesactivada("        // @infection-ignore Plus porque suma importes", "infection"), "porque suma importes");
  // Las marcas de las otras herramientas no valen en PHP.
  assert.equal(motivoDesactivada("        // Stryker disable next-line all: motivo", "infection"), null);
});

test("SPECBOX_PHP con espacios y acentos", () => {
  const padre = mkdtempSync(join(tmpdir(), "Proyecto ñandú con espacios "));
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { padre });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] }));
  const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_OPCIONES: "--skip-initial-tests --coverage=coverage/infection" });
  assert.equal(r.code, 0, r.salida);
  const [orden] = registro();
  assert.equal(realpathSync(orden.cwd), realpathSync(dir));
  const mergeBase = git(dir, "merge-base", "main", "HEAD");
  assert.deepEqual(orden.args, [
    "vendor/bin/infection", "--git-diff-lines", `--git-diff-base=${mergeBase}`, "--logger-json=.quality/mutacion/infection-raiz.json",
    "--log-verbosity=all", "--threads=2", "--min-msi=0", "--min-covered-msi=0", "--no-progress", "--no-interaction",
    "--only-covering-test-cases", "--skip-initial-tests", "--coverage=coverage/infection",
  ]);
  assert.equal(ficheroDeRuta(`${dir}/app/Models/Factura.php`, { root: dir, dirGrupo: dir, ficheros: [FACTURA] }), FACTURA);
});

// ── UC-15601: cada mutante lanza solo las pruebas que pasan por su línea ────────────────────────────

const SOLO_CUBREN = "--only-covering-test-cases";
const LINEA_CUBREN = /La raíz: Infection lanza solo las pruebas que pasan por cada línea mutada \(--only-covering-test-cases\)\. Para lanzar los ficheros de prueba enteros: SPECBOX_INFECTION_FICHEROS_ENTEROS=1\./;
const LINEA_FICHEROS = /La raíz: Infection lanza los ficheros de prueba enteros que tienen alguna prueba que pasa por la línea mutada/;

test("UC-15601 AC-02: por defecto Infection lanza solo las pruebas que pasan por cada línea, y el resumen y el informe lo dicen", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] }));
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  const [orden] = registro();
  assert.equal(orden.args.filter((a) => a === SOLO_CUBREN).length, 1, orden.args.join(" "));
  assert.match(r.salida, LINEA_CUBREN);
  assert.doesNotMatch(r.salida, LINEA_FICHEROS);
  assert.deepEqual(r.informe.grupos.map((g) => g.pruebas), ["cubren"]);
  // --list dice lo mismo antes de lanzar nada.
  const l = mutar(dir, ["--list"], infectionFalso(null).env);
  assert.equal(l.code, 0, l.salida);
  assert.match(l.salida, LINEA_CUBREN);
});

test("UC-15601 AC-03: con SPECBOX_INFECTION_FICHEROS_ENTEROS=1, Infection lanza los ficheros enteros y el resumen dice ese modo", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  for (const valor of ["1", "true", "TRUE"]) {
    const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] }));
    const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_FICHEROS_ENTEROS: valor });
    assert.equal(r.code, 0, `${valor}: ${r.salida}`);
    assert.ok(!registro()[0].args.includes(SOLO_CUBREN), `${valor}: ${registro()[0].args.join(" ")}`);
    assert.match(r.salida, LINEA_FICHEROS, valor);
    assert.doesNotMatch(r.salida, /solo las pruebas que pasan por cada línea mutada/, valor);
    assert.deepEqual(r.informe.grupos.map((g) => g.pruebas), ["ficheros"], valor);
  }
});

test("UC-15601 AC-04: si SPECBOX_INFECTION_OPCIONES ya trae --only-covering-test-cases, la orden la lleva 1 sola vez", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  for (const opciones of [`${SOLO_CUBREN} --skip-initial-tests`, ` --skip-initial-tests  ${SOLO_CUBREN} `]) {
    // También con SPECBOX_INFECTION_FICHEROS_ENTEROS=1: la opción que pide el proyecto manda.
    for (const enteros of ["", "1"]) {
      const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor()] }));
      const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_OPCIONES: opciones, SPECBOX_INFECTION_FICHEROS_ENTEROS: enteros });
      assert.equal(r.code, 0, r.salida);
      const args = registro()[0].args;
      assert.equal(args.filter((a) => a === SOLO_CUBREN).length, 1, args.join(" "));
      assert.ok(args.includes("--skip-initial-tests"), args.join(" "));
      assert.match(r.salida, LINEA_CUBREN);
    }
  }
});

test("ficheros enteros solo con 1 o true", () => {
  for (const valor of ["1", "true", "TRUE", "True", " 1 "]) {
    assert.deepEqual(modoPruebas({ SPECBOX_INFECTION_FICHEROS_ENTEROS: valor }), { pruebas: "ficheros", opcion: [] }, JSON.stringify(valor));
  }
  for (const valor of [undefined, "", "0", "false", "no", "yes", "2", "verdadero"]) {
    assert.deepEqual(modoPruebas({ SPECBOX_INFECTION_FICHEROS_ENTEROS: valor }), { pruebas: "cubren", opcion: [SOLO_CUBREN] }, JSON.stringify(valor));
  }
  // De punta a punta: con «0» la orden sigue llevando la opción.
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_FICHEROS_ENTEROS: "0" });
  assert.equal(r.code, 0, r.salida);
  assert.ok(registro()[0].args.includes(SOLO_CUBREN), registro()[0].args.join(" "));
  assert.match(r.salida, LINEA_CUBREN);
});

test("una línea sin pruebas sale como viva", () => {
  // Infection da «uncovered» a un mutante sin pruebas que pasen por él, con la opción o sin ella: sigue
  // contando como vivo en la línea cambiada y deja la mutación en rojo.
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor()], uncovered: [muereIva()] }));
  const r = mutar(dir, [], env);
  assert.equal(r.code, 1, r.salida);
  assert.ok(registro()[0].args.includes(SOLO_CUBREN), registro()[0].args.join(" "));
  assert.equal(r.informe.estado, "rojo");
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea]), [[FACTURA, 13]]);
  assert.match(r.salida, /En rojo: 1 mutante sobrevive en las líneas cambiadas/);
});

// ── UC-15602: un mutante que llega al tiempo máximo se repasa antes de darlo por muerto ──────────────

const COPIA_REPASO = /^infection\.specbox-repaso-\d+-\d+\.json5$/;
const copiasRepaso = (dir) => readdirSync(dir).filter((f) => COPIA_REPASO.test(f));
const ID_IVA = `${FACTURA}-13-Multiplication`;
const ID_MENOR = `${FACTURA}-9-LessThan`;
/** La orden sin lo que cambia el repaso (informe, hilos, configuración e ids), para compararlas. */
const sinLoDelRepaso = (args) => args.filter((a) => !/^--(logger-json|threads|configuration|id)=/.test(a));

test("UC-15602 AC-01: un mutante de una línea cambiada que llega al tiempo máximo se repasa por su id con el triple de tiempo; si una prueba falla, queda muerto entre los repasados", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) });
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.informe.estado, "verde");

  const [pasada, repaso, ...mas] = registro();
  assert.equal(mas.length, 0);
  // Solo ese mutante, por su id, con la misma orden que la pasada y una copia de la configuración.
  assert.deepEqual(repaso.args.filter((a) => a.startsWith("--id=")), [`--id=${ID_IVA}`]);
  assert.deepEqual(sinLoDelRepaso(repaso.args), sinLoDelRepaso(pasada.args));
  assert.ok(repaso.args.includes("--threads=1"), repaso.args.join(" "));
  assert.ok(repaso.args.includes("--logger-json=.quality/mutacion/infection-raiz-repaso.json"), repaso.args.join(" "));
  const conf = repaso.args.find((a) => a.startsWith("--configuration="));
  assert.match(conf, /^--configuration=infection\.specbox-repaso-\d+-\d+\.json5$/);
  // El proyecto no fija timeout: 3 × los 10 s de Infection; el resto de su configuración, igual y sin logs.
  const copia = JSON.parse(repaso.config);
  assert.equal(copia.timeout, 30);
  assert.deepEqual(copia.source.directories, ["app"]);
  assert.equal(copia.minMsi, 90);
  assert.equal(copia.logs, undefined);

  assert.match(r.salida, /Repaso de los que llegaron al tiempo máximo \(1 mutante, con un tiempo máximo de 30 s; [\d,]+ s en total\):\n {2}· app\/Models\/Factura\.php:13 {2}Multiplication → .*: muere\n/);
  assert.doesNotMatch(r.salida, /Mueren por tiempo/);
  const [grupo] = r.informe.grupos;
  assert.equal(grupo.repaso.tiempo, 30);
  assert.deepEqual(grupo.repaso.repasados.map((x) => [x.fichero, x.linea, x.estado]), [[FACTURA, 13, "muere"]]);
  assert.deepEqual(r.informe.porTiempo, []);
  assert.deepEqual(copiasRepaso(dir), []);
});

test("UC-15602 AC-02: si en el repaso todas sus pruebas pasan, queda vivo con su fichero, su línea y su mutador, y sale con 1", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env } = infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: informeInfection({ escaped: [muereIva()] }) });
  const r = mutar(dir, [], env);
  assert.equal(r.code, 1, r.salida);
  assert.equal(r.informe.estado, "rojo");
  assert.deepEqual(r.informe.sobreviven.map((s) => [s.fichero, s.linea]), [[FACTURA, 13]]);
  assert.match(r.salida, /Sobreviven en las líneas cambiadas \(1\):\n {2}· app\/Models\/Factura\.php:13 {2}Multiplication → /);
  assert.match(r.salida, /· app\/Models\/Factura\.php:13 {2}Multiplication → .*: sobrevive\n/);
});

test("UC-15602 AC-03: si vuelve a llegar al tiempo máximo, «muere por tiempo»: cuenta como muerto, va bajo su título y el informe guarda «tiempo»", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env } = infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: informeInfection({ timeouted: [muereIva()] }) });
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.informe.estado, "verde");
  assert.match(r.salida, /Mueren por tiempo \(1\): llegan al tiempo máximo también en el repaso y cuentan como muertos\.\n {2}· app\/Models\/Factura\.php:13 {2}Multiplication → /);
  assert.match(r.salida, /En verde: los 2 mutantes de las líneas cambiadas mueren/);
  assert.deepEqual(r.informe.porTiempo.map((s) => [s.fichero, s.linea]), [[FACTURA, 13]]);
  assert.deepEqual(r.informe.grupos[0].repaso.repasados.map((x) => x.estado), ["tiempo"]);
  assert.deepEqual(r.informe.ficheros.map((f) => [f.mutantes, f.mueren, f.sobreviven]), [[2, 2, 0]]);
});

test("UC-15602 AC-04: SPECBOX_INFECTION_TIEMPO_REPASO fija el tiempo del repaso, y el resumen dice el tiempo, cuántos y cuántos segundos", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ timeouted: [muereMenor(), muereIva()] }), { repaso: informeInfection({ killed: [muereMenor(), muereIva()] }) });
  const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_TIEMPO_REPASO: "45" });
  assert.equal(r.code, 0, r.salida);
  const repaso = registro()[1];
  assert.equal(JSON.parse(repaso.config).timeout, 45);
  assert.deepEqual(repaso.args.filter((a) => a.startsWith("--id=")).sort(), [`--id=${ID_IVA}`, `--id=${ID_MENOR}`].sort());
  // mín(hilos de la pasada, mutantes que se repasan): 2 y 2.
  assert.ok(repaso.args.includes("--threads=2"), repaso.args.join(" "));
  assert.match(r.salida, /Repaso de los que llegaron al tiempo máximo \(2 mutantes, con un tiempo máximo de 45 s; [\d,]+ s en total\):/);
  const { repaso: datos } = r.informe.grupos[0];
  assert.equal(datos.tiempo, 45);
  assert.equal(datos.n, 2);
  assert.equal(typeof datos.segundos, "number");
  assert.equal(datos.aviso, null);
  // Con un timeout en la configuración, el triple de ese.
  assert.deepEqual(tiempoDelRepaso({}, 7), { segundos: 21, base: 7, aviso: null });
  assert.deepEqual(tiempoDelRepaso({ SPECBOX_INFECTION_TIEMPO_REPASO: " 12 " }, 7), { segundos: 12, base: 7, aviso: null });
});

test("UC-15602 AC-05: si el repaso no da su informe, «sin comprobar», sale con 2 y el bloque del CI local queda en aviso", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const falso = () => infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: "ninguno", codigoRepaso: 1 });
  const r = mutar(dir, [], falso().env);
  assert.equal(r.code, 2, r.salida);
  assert.equal(r.informe.estado, "sin comprobar");
  assert.deepEqual(r.informe.errores.map((e) => e.error), ["repasoFallo"]);
  assert.match(r.salida, /El repaso de los mutantes que llegaron al tiempo máximo no dio su informe en la raíz; quedan sin resultado/);
  assert.match(r.salida, /Sin comprobar: .*1 mutantes sin resultado.*la mutación no está en verde/);
  assert.deepEqual(copiasRepaso(dir), []);

  const b = bloque(dir, falso().env);
  assert.equal(b.code, 3, b.salida);
  assert.match(b.resumen, /^aviso: sin comprobar/);

  // Un vivo de la pasada no se esconde detrás del repaso que falla: sigue en rojo.
  const conVivo = infectionFalso(informeInfection({ escaped: [muereMenor()], timeouted: [muereIva()] }), { repaso: "ninguno" });
  const r2 = mutar(dir, [], conVivo.env);
  assert.equal(r2.code, 1, r2.salida);
  assert.deepEqual(r2.informe.sobreviven.map((s) => [s.fichero, s.linea]), [[FACTURA, 9]]);
});

test("UC-15602 AC-06: sin mutantes que lleguen al tiempo máximo, Infection se lanza 1 sola vez y el resumen no tiene sección de repaso", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] }), { repaso: informeInfection({ escaped: [muereIva()] }) });
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(registro().length, 1);
  assert.doesNotMatch(r.salida, /Repaso de|Mueren por tiempo/);
  assert.equal(r.informe.grupos[0].repaso, null);
});

test("la configuración del repaso no queda en la carpeta", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  // Existe mientras corre el repaso y se borra al acabar, también cuando Infection falla.
  const falla = infectionFalso(informeInfection({ timeouted: [muereIva()] }), { repaso: "ninguno", codigoRepaso: 1 });
  const r = mutar(dir, [], falla.env);
  assert.equal(r.code, 2, r.salida);
  assert.ok(falla.registro()[1].config, "la copia existe mientras corre");
  assert.deepEqual(copiasRepaso(dir), []);

  // La que dejó una pasada cortada (de un proceso que ya no existe) se borra al empezar la siguiente; la de
  // un proceso vivo se respeta.
  const muerto = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8" }).stdout;
  const cortada = `infection.specbox-repaso-${muerto}-1.json5`;
  const viva = `infection.specbox-repaso-${process.pid}-2.json5`;
  writeFileSync(join(dir, cortada), "{}\n");
  writeFileSync(join(dir, viva), "{}\n");
  const bien = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  assert.equal(mutar(dir, [], bien.env).code, 0);
  assert.deepEqual(copiasRepaso(dir), [viva]);
  assert.deepEqual(limpiarCopiasRepaso(dir), []);
  rmSync(join(dir, viva));
});

test("tiempo del repaso inválido usa el triple y avisa", () => {
  for (const valor of ["0", "-5", "abc", "2.5", "1e3"]) {
    assert.deepEqual(tiempoDelRepaso({ SPECBOX_INFECTION_TIEMPO_REPASO: valor }, 10), { segundos: 30, base: 10, aviso: valor }, valor);
  }
  for (const valor of [undefined, "", "  "]) assert.deepEqual(tiempoDelRepaso({ SPECBOX_INFECTION_TIEMPO_REPASO: valor }, undefined), { segundos: 30, base: 10, aviso: null });
  assert.equal(tiempoDelRepaso({}, 0).segundos, 30);
  assert.equal(tiempoDelRepaso({}, 1.5).segundos, 4.5);

  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) });
  const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_TIEMPO_REPASO: "0" });
  assert.equal(r.code, 0, r.salida);
  assert.equal(JSON.parse(registro()[1].config).timeout, 30);
  assert.match(r.salida, /SPECBOX_INFECTION_TIEMPO_REPASO=«0» no es un número entero de segundos mayor que 0: el repaso usa el triple del tiempo máximo del proyecto \(30 s\)\./);
  assert.equal(r.informe.grupos[0].repaso.aviso, "0");
});

test("un mutante por tiempo fuera de lo cambiado no se repasa", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env, registro } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()], timeouted: [visibilidad()] }), { repaso: informeInfection({ escaped: [visibilidad()] }) });
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  assert.equal(registro().length, 1);
  assert.doesNotMatch(r.salida, /Repaso de|Mueren por tiempo/);
  assert.deepEqual(r.informe.porTiempo, []);
});

test("UC-15602: con --configuration en SPECBOX_INFECTION_OPCIONES, el repaso copia esa configuración y la cambia por su copia", () => {
  const otra = "{ source: { directories: ['app'] }, timeout: 4, logs: { text: 'infection.log' } }\n";
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA }, { config: { "infection.json5": CONFIG_INFECTION, "ci/infection.ci.json5": otra } });
  for (const opciones of ["--configuration=ci/infection.ci.json5 --skip-initial-tests", "-c ci/infection.ci.json5 --skip-initial-tests", "--configuration ci/infection.ci.json5 --skip-initial-tests", "-cci/infection.ci.json5 --skip-initial-tests"]) {
    const { env, registro } = infectionFalso(informeInfection({ timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) });
    const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_OPCIONES: opciones });
    assert.equal(r.code, 0, `${opciones}: ${r.salida}`);
    const [pasada, repaso] = registro();
    assert.deepEqual(pasada.args.filter((a) => /^(--configuration|-c)/.test(a)), ["--configuration=ci/infection.ci.json5"], opciones);
    const confs = repaso.args.filter((a) => /^(--configuration|-c)/.test(a));
    assert.equal(confs.length, 1, opciones);
    // Junto a la que usa la pasada: sus rutas se leen desde su carpeta.
    assert.match(confs[0], /^--configuration=ci\/infection\.specbox-repaso-\d+-\d+\.json5$/, opciones);
    assert.ok(repaso.args.includes("--skip-initial-tests"), opciones);
    const copia = JSON.parse(repaso.config);
    assert.equal(copia.timeout, 12, opciones);
    assert.equal(copia.logs, undefined, opciones);
    assert.deepEqual(copiasRepaso(join(dir, "ci")), [], opciones);
  }
  assert.deepEqual(separarConfiguracion(["--threads=2", "-c", "a.json5", "--x"]), { resto: ["--threads=2", "--x"], configuracion: "a.json5" });

  // Una configuración que no se puede leer desde aquí (una ruta del contenedor): sin comprobar, nunca la del
  // proyecto en su lugar.
  const { env, registro } = infectionFalso(informeInfection({ timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) });
  const r = mutar(dir, [], { ...env, SPECBOX_INFECTION_OPCIONES: "--configuration=/app/no-existe/infection.json5" });
  assert.equal(r.code, 2, r.salida);
  assert.equal(registro().length, 1);
  assert.match(r.salida, /No se puede leer la configuración de la pasada: \/app\/no-existe\/infection\.json5/);
});

// ── UC-15603: cada pasada guarda su informe y se compara con la anterior ────────────────────────────

const PASADAS = join(".quality", "mutacion", "pasadas");
const pasadasDe = (dir) => (existsSync(join(dir, PASADAS)) ? readdirSync(join(dir, PASADAS)).sort() : []);
const leerGz = (f) => JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
const NOMBRE_PASADA = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2}\.\d{3}Z)-([0-9a-f]+)-(\d+)$/;
/** Siembra pasadas antiguas (con un fichero dentro) para ver que nadie las borra. */
function sembrarPasadas(dir, n) {
  const nombres = Array.from({ length: n }, (_, i) => `2026120${i + 1}T080000.000Z-a1b2c3d-1`);
  for (const nombre of nombres) {
    mkdirSync(join(dir, PASADAS, nombre), { recursive: true });
    writeFileSync(join(dir, PASADAS, nombre, "informe.json.gz"), "");
  }
  return nombres;
}

test("UC-15603 AC-01: cada pasada que lanza Infection guarda, comprimidos, su informe de Infection y el de SpecBox en una carpeta con la fecha, la hora y el commit, y la siguiente no los borra", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env } = infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) });
  const antes = Date.now();
  const r = mutar(dir, [], env);
  assert.equal(r.code, 0, r.salida);
  const [primera, ...otras] = pasadasDe(dir);
  assert.deepEqual(otras, []);
  const partes = NOMBRE_PASADA.exec(primera);
  assert.ok(partes, primera);
  // La fecha y la hora (UTC, con milisegundos) son las de la pasada; luego, el commit corto.
  const hora = Date.parse(`${partes[1]}-${partes[2]}-${partes[3]}T${partes[4]}:${partes[5]}:${partes[6]}`);
  assert.ok(hora >= antes && hora <= Date.now(), primera);
  assert.equal(partes[7], git(dir, "rev-parse", "--short", "HEAD"));

  const carpeta = join(dir, PASADAS, primera);
  const ficheros = ["infection-raiz-repaso.json.gz", "infection-raiz.json.gz", "informe.json.gz", "mutantes.json.gz"];
  assert.deepEqual(readdirSync(carpeta).sort(), ficheros);
  // Los informes de Infection, tal cual llegaron; el de SpecBox, el mismo que .quality/mutacion/informe.json.
  assert.deepEqual(leerGz(join(carpeta, "infection-raiz.json.gz")), JSON.parse(readFileSync(env.FALSO_INFORME, "utf8")));
  assert.deepEqual(leerGz(join(carpeta, "infection-raiz-repaso.json.gz")), JSON.parse(readFileSync(env.FALSO_INFORME_REPASO, "utf8")));
  const informe = leerGz(join(carpeta, "informe.json.gz"));
  assert.deepEqual(informe, r.informe);
  assert.equal(informe.estado, "verde");
  assert.equal(informe.pasada, `.quality/mutacion/pasadas/${primera}`);
  // Cada mutante con su id, fichero, línea, mutador, estado tras el repaso y la huella de su fichero.
  const { mutantes, desde } = leerGz(join(carpeta, "mutantes.json.gz"));
  assert.equal(desde, git(dir, "merge-base", "main", "HEAD"));
  assert.deepEqual(mutantes.map((m) => [m.id, m.fichero, m.linea, m.mutador, m.estado]).sort(), [[ID_IVA, FACTURA, 13, "Multiplication", "muere"], [ID_MENOR, FACTURA, 9, "LessThan", "muere"]]);
  for (const m of mutantes) assert.match(m.huella, /^[0-9a-f]{64}$/);
  assert.match(r.salida, /Pasada guardada en \.quality\/mutacion\/pasadas\/\S+ \(se guardan las 5 más recientes\)\.\nEn verde/);

  // La pasada siguiente guarda la suya y no borra la anterior.
  const r2 = mutar(dir, [], env);
  assert.equal(r2.code, 0, r2.salida);
  const nombres = pasadasDe(dir);
  assert.equal(nombres.length, 2);
  assert.equal(nombres[0], primera);
  assert.deepEqual(readdirSync(carpeta).sort(), ficheros);
  assert.deepEqual(leerGz(join(carpeta, "informe.json.gz")), informe);
});

test("UC-15603 AC-02: quedan las 5 pasadas más recientes; al guardar la sexta se borra la más antigua, y SPECBOX_MUTAR_PASADAS cambia ese número", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const { env } = infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] }));
  for (let i = 0; i < 5; i += 1) assert.equal(mutar(dir, [], env).code, 0);
  const cinco = pasadasDe(dir);
  assert.equal(cinco.length, 5);
  assert.equal(mutar(dir, [], env).code, 0);
  const seis = pasadasDe(dir);
  assert.equal(seis.length, 5);
  assert.deepEqual(seis.slice(0, 4), cinco.slice(1));
  assert.ok(!seis.includes(cinco[0]));

  const r = mutar(dir, [], { ...env, SPECBOX_MUTAR_PASADAS: "2" });
  assert.equal(r.code, 0, r.salida);
  assert.deepEqual(pasadasDe(dir).slice(0, 1), seis.slice(-1));
  assert.equal(pasadasDe(dir).length, 2);
  assert.match(r.salida, /se guardan las 2 más recientes/);

  // Un valor que no vale guarda 5 y lo avisa; un 0 no borra la pasada recién guardada.
  const r3 = mutar(dir, [], { ...env, SPECBOX_MUTAR_PASADAS: "0" });
  assert.equal(r3.code, 0, r3.salida);
  assert.equal(pasadasDe(dir).length, 3);
  assert.match(r3.salida, /SPECBOX_MUTAR_PASADAS=«0» no es un número entero mayor que 0: se guardan las 5 pasadas más recientes\./);
});

test("UC-15603 AC-03: el resumen incluye cada mutante que cambia de resultado en un fichero idéntico, con su fichero, su línea, su mutador, el resultado de antes y el de ahora", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  assert.equal(mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] })).env).code, 0);
  const [anterior] = pasadasDe(dir);
  const r = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()], escaped: [muereIva()] })).env);
  assert.equal(r.code, 1, r.salida);
  assert.match(r.salida, /Cambian de resultado respecto a la pasada anterior \(1; 2 mutantes comparados en ficheros idénticos\):\n {2}· app\/Models\/Factura\.php:13 {2}Multiplication: muere → sobrevive\n/);
  assert.equal(r.informe.comparacion.estado, "cambian");
  assert.equal(r.informe.comparacion.anterior, anterior);
  assert.deepEqual(r.informe.comparacion.cambian, [{ fichero: FACTURA, linea: 13, mutador: "Multiplication", antes: "muere", ahora: "sobrevive" }]);

  // Con la misma base y el mismo código, un mutante que deja de salir también cambia: es lo que hay que poder ver.
  const r2 = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()] })).env);
  assert.equal(r2.code, 0, r2.salida);
  assert.match(r2.salida, /Cambian de resultado respecto a la pasada anterior \(1; 1 mutante comparado en ficheros idénticos\):\n {2}· app\/Models\/Factura\.php:13 {2}Multiplication: sobrevive → no sale\n/);
  // Uno que muere por tiempo en el repaso se nombra con las palabras del resumen.
  const r3 = mutar(dir, [], infectionFalso(informeInfection({ timeouted: [muereMenor()] }), { repaso: informeInfection({ timeouted: [muereMenor()] }) }).env);
  assert.match(r3.salida, /· app\/Models\/Factura\.php:9 {2}LessThan: muere → muere por tiempo\n/);
});

test("UC-15603 AC-04: sin cambios, «Mismo resultado que la pasada anterior» con los mutantes comparados; sin pasada anterior o sin ficheros idénticos, nada que comparar", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  // La primera: no hay pasada anterior.
  const r1 = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: informeInfection({ killed: [muereIva()] }) }).env);
  assert.equal(r1.code, 0, r1.salida);
  assert.match(r1.salida, /Comparación con la pasada anterior: nada que comparar \(no hay ninguna pasada guardada\)\./);
  assert.equal(r1.informe.comparacion.estado, "sinAnterior");
  // Muere en el repaso en la primera y a la primera en la segunda: el mismo resultado.
  const r2 = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor(), muereIva()] })).env);
  assert.equal(r2.code, 0, r2.salida);
  assert.match(r2.salida, /Mismo resultado que la pasada anterior \(2 mutantes comparados en ficheros idénticos\)\./);
  assert.deepEqual([r2.informe.comparacion.estado, r2.informe.comparacion.comparados], ["igual", 2]);

  // Otro código en el fichero: ningún fichero idéntico.
  const otro = `${FACTURA_PHP_CON_IVA}// otra versión\n`;
  const deOtro = [mutanteInfection(FACTURA, otro, 9, "$base < 0", "$base <= 0")];
  const r3 = mutar(dir, [], infectionFalso(informeInfection({ killed: deOtro })).env);
  assert.match(r3.salida, /Comparación con la pasada anterior: nada que comparar \(ningún fichero mutado es idéntico al de la pasada \S+\)\./);
  assert.equal(r3.informe.comparacion.estado, "sinIdenticos");
  // El mismo código con otros ids (Infection los calcula con la ruta: la máquina o un contenedor): nada que comparar.
  const otrosIds = deOtro.map((m) => ({ ...m, id: `contenedor-${m.id}` }));
  const r4 = mutar(dir, [], infectionFalso(informeInfection({ killed: otrosIds })).env);
  assert.match(r4.salida, /nada que comparar \(los ficheros son idénticos a los de la pasada \S+, pero ningún mutante tiene el mismo id/);

  // Una pasada anterior que no se puede leer: nada que comparar, y la salida es la del veredicto.
  const [ultima] = pasadasDe(dir).slice(-1);
  writeFileSync(join(dir, PASADAS, ultima, "mutantes.json.gz"), "cortado");
  const r5 = mutar(dir, [], infectionFalso(informeInfection({ killed: otrosIds })).env);
  assert.equal(r5.code, 0, r5.salida);
  assert.match(r5.salida, new RegExp(`nada que comparar \\(la pasada ${ultima.replace(/\./g, "\\.")} no se puede leer: `));
});

test("UC-15603 AC-05: «nada que mutar», --list y una mutación «sin comprobar» antes de lanzar Infection no guardan pasada ni borran ninguna", () => {
  // Nada que mutar: la rama solo cambia documentación.
  const sinCodigo = proyectoPhp({ "README.md": "# Factura\n" });
  const previas = sembrarPasadas(sinCodigo, 7);
  const nada = mutar(sinCodigo, [], infectionFalso(informeInfection({ killed: [muereMenor()] })).env);
  assert.equal(nada.code, 0, nada.salida);
  assert.match(nada.salida, /nada que mutar/);
  assert.deepEqual(pasadasDe(sinCodigo), previas);

  // --list: dice qué se mutaría sin lanzar Infection.
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  const sembradas = sembrarPasadas(dir, 7);
  const lista = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  const l = mutar(dir, ["--list"], lista.env);
  assert.equal(l.code, 0, l.salida);
  assert.deepEqual(lista.registro(), []);
  assert.deepEqual(pasadasDe(dir), sembradas);

  // Sin comprobar antes de lanzar: falta Infection en el proyecto.
  rmSync(join(dir, "vendor"), { recursive: true });
  const sin = infectionFalso(informeInfection({ killed: [muereMenor()] }));
  const r = mutar(dir, [], sin.env);
  assert.equal(r.code, 2, r.salida);
  assert.deepEqual(sin.registro(), []);
  assert.deepEqual(pasadasDe(dir), sembradas);
  assert.doesNotMatch(r.salida, /Pasada guardada|Comparación con la pasada anterior/);
  assert.equal(r.informe.pasada, null);
  assert.equal(r.informe.comparacion, null);
});

test("una pasada sin comprobar tras lanzar Infection se guarda", () => {
  const dir = proyectoPhp({ [FACTURA]: FACTURA_PHP_CON_IVA });
  // El repaso no da su informe: sin comprobar, y la pasada se guarda con el informe de Infection que sí llegó.
  const r = mutar(dir, [], infectionFalso(informeInfection({ killed: [muereMenor()], timeouted: [muereIva()] }), { repaso: "ninguno", codigoRepaso: 1 }).env);
  assert.equal(r.code, 2, r.salida);
  assert.equal(r.informe.estado, "sin comprobar");
  const [pasada] = pasadasDe(dir);
  assert.deepEqual(readdirSync(join(dir, PASADAS, pasada)).sort(), ["infection-raiz.json.gz", "informe.json.gz", "mutantes.json.gz"]);
  assert.equal(leerGz(join(dir, PASADAS, pasada, "informe.json.gz")).estado, "sin comprobar");
  assert.deepEqual(leerGz(join(dir, PASADAS, pasada, "mutantes.json.gz")).mutantes.map((m) => [m.linea, m.estado]).sort(), [[13, "sin resultado"], [9, "muere"]]);
  assert.match(r.salida, /Pasada guardada en /);

  // Infection se lanzó y no dejó informe: también se guarda, sin informes de Infection que guardar.
  const r2 = mutar(dir, [], infectionFalso(null, { salida: "PHP Fatal error", codigo: 255 }).env);
  assert.equal(r2.code, 2, r2.salida);
  assert.deepEqual(r2.informe.errores.map((e) => e.error), ["infectionFallo"]);
  const segunda = pasadasDe(dir)[1];
  assert.deepEqual(readdirSync(join(dir, PASADAS, segunda)).sort(), ["informe.json.gz", "mutantes.json.gz"]);
  assert.match(r2.salida, /Comparación con la pasada anterior: nada que comparar/);
});

