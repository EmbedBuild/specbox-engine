// UC-14804 — e2e locales rápidas y fiables.
//
// - AC-01: `specbox e2e afectadas --uc UC-XXXXX` lanza solo las pruebas etiquetadas con la UC y las que
//   recorren los ficheros cambiados (mapa de cobertura de la última batería entera), y enseña la lista
//   antes de empezar; sin mapa, o con un fichero que el mapa no conoce, la batería entera y por qué.
// - AC-02: la batería va en paralelo con un proceso por núcleo libre y cada prueba crea sus propios
//   datos: dos ejecuciones seguidas sobre la misma base local dan lo mismo sin limpiarla.
// - AC-04: una prueba que falla y pasa al repetirla sale como inestable, con su nombre, y no bloquea.
// (AC-03, el contrato, en e2e-contrato.test.mjs.)
//
// Las partes puras corren siempre. Las de Playwright de verdad necesitan SPECBOX_PLAYWRIGHT=<ruta>/
// node_modules/playwright con @playwright/test al lado: sin él se saltan; con él, un recibo vale solo
// sin saltos.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { run } from "../bin/specbox.mjs";
import { MAPA, aplanarLista, cliDePlaywright, elegirPruebas, filtrosDe, ignorable, unirMapa } from "../lib/e2e-afectadas.mjs";
import { loadPackagedE2e, updateE2e } from "../lib/e2e.mjs";
import { packE2e } from "../scripts/pack-hooks.mjs";
import { archivosRecorridos } from "../../../templates/e2e/specbox/cobertura.mjs";
import InformeInestables from "../../../templates/e2e/specbox/informe-inestables.mjs";
import { configBase, nucleosLibres } from "../../../templates/e2e/specbox/paralelo.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, "fixtures", "e2e-proyecto");
const PW = process.env.SPECBOX_PLAYWRIGHT ? resolve(process.env.SPECBOX_PLAYWRIGHT) : null;
const NODE_MODULES = PW ? dirname(PW) : null;
const conPlaywright = { skip: NODE_MODULES && existsSync(join(NODE_MODULES, "@playwright", "test")) ? false : "sin Playwright (SPECBOX_PLAYWRIGHT con @playwright/test al lado)" };

// ── Partes puras ────────────────────────────────────────────────────────────────────────────────────

const PRUEBAS = [
  { fichero: "e2e/uno.spec.mjs", linea: 3, titulo: "abre uno", etiquetas: [] },
  { fichero: "e2e/dos.spec.mjs", linea: 3, titulo: "abre dos", etiquetas: [] },
  { fichero: "e2e/etiquetada.spec.mjs", linea: 3, titulo: "pantalla de la UC", etiquetas: ["@UC-99901"] },
  { fichero: "e2e/viejo.spec.mjs", linea: 5, titulo: "lista @UC-99901 en el título", etiquetas: [] },
];
const MAPA_PRUEBA = {
  version: 1,
  app: "app",
  pruebas: [
    { fichero: "e2e/uno.spec.mjs", titulo: "abre uno", archivos: ["app/src/comun.js", "app/src/uno.js"] },
    { fichero: "e2e/dos.spec.mjs", titulo: "abre dos", archivos: ["app/src/dos.js"] },
  ],
};

test("AC-01: elige las etiquetadas con la UC y las que recorren lo cambiado; lo demás no", () => {
  const sel = elegirPruebas({ pruebas: PRUEBAS, mapa: MAPA_PRUEBA, cambiados: ["app/src/dos.js", "README.md", "doc/x.md"], uc: "UC-99901", appRel: "app" });
  assert.equal(sel.modo, "afectadas");
  assert.deepEqual(
    sel.elegidas.map((p) => [p.titulo, p.porque]),
    [
      ["abre dos", ["recorre app/src/dos.js"]],
      ["pantalla de la UC", ["etiqueta @UC-99901"]],
      ["lista @UC-99901 en el título", ["etiqueta @UC-99901"]],
    ],
  );
  assert.deepEqual(sel.sinEfecto, ["README.md", "doc/x.md"]);
  assert.equal(sel.total, 4);
});

test("AC-01: un fichero de prueba cambiado elige sus pruebas; uno que el mapa no conoce, la batería entera", () => {
  let sel = elegirPruebas({ pruebas: PRUEBAS, mapa: MAPA_PRUEBA, cambiados: ["app/e2e/uno.spec.mjs"], appRel: "app" });
  assert.deepEqual(sel.elegidas.map((p) => [p.titulo, p.porque]), [["abre uno", ["cambia su fichero de prueba"]]]);
  sel = elegirPruebas({ pruebas: PRUEBAS, mapa: MAPA_PRUEBA, cambiados: ["app/src/dos.js", "app/src/nuevo.js", "supabase/migrations/1.sql"], appRel: "app" });
  assert.equal(sel.modo, "entera");
  assert.deepEqual(sel.motivo, { clave: "fueraDelMapa", ficheros: ["app/src/nuevo.js", "supabase/migrations/1.sql"] });
  assert.equal(sel.elegidas.length, 4, "la batería entera");
  sel = elegirPruebas({ pruebas: PRUEBAS, mapa: null, cambiados: [], appRel: "app" });
  assert.deepEqual([sel.modo, sel.motivo.clave], ["entera", "sinMapa"]);
  sel = elegirPruebas({ pruebas: PRUEBAS, mapa: { ...MAPA_PRUEBA, app: "web" }, cambiados: [], appRel: "app" });
  assert.deepEqual([sel.modo, sel.motivo.clave], ["entera", "mapaDeOtraApp"]);
  // Un .feature cambiado elige las pruebas que genera (playwright-bdd).
  const bdd = [{ fichero: ".features-gen/e2e/pedidos.feature.spec.js", linea: 6, titulo: "Pedidos › crear", etiquetas: [] }];
  sel = elegirPruebas({ pruebas: bdd, mapa: MAPA_PRUEBA, cambiados: ["app/e2e/pedidos.feature"], appRel: "app" });
  assert.deepEqual(sel.elegidas.map((p) => p.porque), [["cambia su .feature"]]);
});

test("AC-01: lo que no puede cambiar lo que ve la e2e no elige nada", () => {
  for (const f of ["README.md", "doc/prd/x.md", ".quality/e2e/mapa.json", ".github/workflows/x.yml", "tests/test_x.py", "server/x_test.go", "lib/x.test.ts", "logo.png"]) {
    assert.equal(ignorable(f), true, f);
  }
  for (const f of ["web/src/App.tsx", "supabase/migrations/1.sql", "package-lock.json", "web/e2e/specbox/sensores.mjs"]) assert.equal(ignorable(f), false, f);
});

test("la lista de Playwright se aplana con el fichero relativo a la app, el título con sus describe y las etiquetas", () => {
  const json = {
    config: { rootDir: "/p/app/e2e" },
    suites: [
      {
        title: "uno.spec.mjs",
        file: "uno.spec.mjs",
        specs: [{ title: "abre uno", file: "uno.spec.mjs", line: 3, tags: ["UC-99901"] }],
        suites: [{ title: "grupo", file: "uno.spec.mjs", specs: [{ title: "dentro", file: "uno.spec.mjs", line: 9, tags: [] }] }],
      },
    ],
  };
  assert.deepEqual(aplanarLista(json, "/p/app"), [
    { fichero: "e2e/uno.spec.mjs", linea: 3, titulo: "abre uno", etiquetas: ["@UC-99901"] },
    { fichero: "e2e/uno.spec.mjs", linea: 9, titulo: "grupo › dentro", etiquetas: [] },
  ]);
  assert.deepEqual(filtrosDe([{ fichero: "e2e/a.b(1).spec.mjs", linea: 4 }]), ["e2e/a\\.b\\(1\\)\\.spec\\.mjs:4"]);
});

test("el mapa une las partes de cada prueba", () => {
  const mapa = unirMapa(
    [
      { fichero: "e2e/uno.spec.mjs", titulo: "abre uno", archivos: ["app/src/uno.js"] },
      { fichero: "e2e/uno.spec.mjs", titulo: "abre uno", archivos: ["app/src/comun.js"] },
      null,
    ],
    { app: "app", commit: "abc", ahora: () => "2026-12-05T00:00:00Z" },
  );
  assert.deepEqual(mapa, {
    version: 1,
    generado: "2026-12-05T00:00:00Z",
    commit: "abc",
    app: "app",
    pruebas: [{ fichero: "e2e/uno.spec.mjs", titulo: "abre uno", archivos: ["app/src/comun.js", "app/src/uno.js"] }],
  });
});

test("la cobertura se lee por URL (file:, ruta de la app, public/, /@fs/) y por source map; nada de node_modules", async () => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-cobertura-"));
  try {
    mkdirSync(join(raiz, ".git"));
    for (const f of ["web/src/App.tsx", "web/src/main.tsx", "web/public/tema.js", "web/src/empaquetado.ts", "web/node_modules/x/index.js", "web/src/sin-ejecutar.ts"]) {
      mkdirSync(dirname(join(raiz, f)), { recursive: true });
      writeFileSync(join(raiz, f), "//\n");
    }
    const app = join(raiz, "web");
    const usada = [{ functionName: "", ranges: [{ startOffset: 0, endOffset: 1, count: 1 }] }];
    const sinUsar = [{ functionName: "", ranges: [{ startOffset: 0, endOffset: 1, count: 0 }] }];
    const mapaEnLinea = Buffer.from(JSON.stringify({ sources: ["../src/empaquetado.ts", "../node_modules/x/index.js"] })).toString("base64");
    const archivos = await archivosRecorridos(
      [
        { url: "http://localhost:5173/src/App.tsx?t=1", functions: usada },
        { url: `http://localhost:5173/@fs${join(app, "src", "main.tsx")}`, functions: usada },
        { url: "http://localhost:5173/tema.js", functions: usada },
        { url: pathToFileURL(join(app, "src", "sin-ejecutar.ts")).href, functions: sinUsar },
        { url: "http://localhost:5173/node_modules/.vite/deps/react.js?v=1", functions: usada },
        { url: "http://localhost:5173/assets/index-abc.js", functions: usada, source: `x();\n//# sourceMappingURL=data:application/json;base64,${mapaEnLinea}\n` },
      ],
      { app },
    );
    assert.deepEqual(archivos, ["web/public/tema.js", "web/src/App.tsx", "web/src/empaquetado.ts", "web/src/main.tsx"]);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("AC-02: un proceso por núcleo libre, en paralelo y con un reintento", () => {
  assert.equal(nucleosLibres({ nucleos: 14, carga: 3.4, fijo: undefined }), 11);
  assert.equal(nucleosLibres({ nucleos: 14, carga: 30, fijo: undefined }), 1, "al menos uno");
  assert.equal(nucleosLibres({ nucleos: 8, carga: 0, fijo: undefined }), 8);
  assert.equal(nucleosLibres({ nucleos: 14, carga: 3, fijo: "4" }), 4, "SPECBOX_E2E_WORKERS lo fija");
  const config = configBase({ workers: 6 });
  assert.equal(config.fullyParallel, true);
  assert.equal(config.workers, 6);
  assert.equal(config.retries, 1);
  assert.deepEqual(config.metadata, { specbox: { nucleosLibres: 6 } });
  assert.equal(config.reporter.length, 2);
  assert.match(config.reporter[1][0], /informe-inestables\.mjs$/);
  assert.deepEqual(configBase({ reporter: [["html"], ["json"]], workers: 2 }).reporter.slice(0, 2), [["html"], ["json"]]);
});

test("AC-04: el informe lista por nombre las que pasan al repetirlas, no las que fallan siempre", () => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-inestables-"));
  const salida = join(raiz, ".quality", "e2e", "inestables.json");
  const escrito = [];
  const original = process.stdout.write.bind(process.stdout);
  try {
    const prueba = (id, titulo, outcome, linea) => ({
      id,
      title: titulo,
      location: { file: join(raiz, "e2e", "a.spec.mjs"), line: linea },
      titlePath: () => ["", "chromium", "a.spec.mjs", titulo],
      outcome: () => outcome,
      parent: { project: () => ({ name: "chromium" }) },
    });
    const r = new InformeInestables({ salida });
    assert.equal(r.printsToStdio(), false);
    r.onBegin({ configFile: join(raiz, "playwright.config.mjs"), rootDir: join(raiz, "e2e") });
    r.onTestEnd(prueba("1", "se recupera al repetir", "flaky", 4), { retry: 1 });
    r.onTestEnd(prueba("2", "falla también al repetir", "unexpected", 9), { retry: 1 });
    r.onTestEnd(prueba("3", "pasa a la primera", "expected", 12), { retry: 0 });
    process.stdout.write = (s) => {
      escrito.push(String(s));
      return true;
    };
    r.onEnd({ status: "failed" });
    process.stdout.write = original;
    const informe = JSON.parse(readFileSync(salida, "utf8"));
    assert.equal(informe.total, 1);
    assert.deepEqual(informe.inestables, [{ titulo: "se recupera al repetir", fichero: "e2e/a.spec.mjs", linea: 4, proyecto: "chromium", intentos: 2 }]);
    assert.match(escrito.join(""), /Inestables \(fallan y pasan al repetirlas; no bloquean\): 1/);
    assert.match(escrito.join(""), /se recupera al repetir/);
  } finally {
    process.stdout.write = original;
    rmSync(raiz, { recursive: true, force: true });
  }
});

// ── Con Playwright de verdad ────────────────────────────────────────────────────────────────────────

function puertoLibre() {
  return new Promise((ok) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

/** El proyecto de prueba en una carpeta temporal: repo git en main, sensores instalados como la CLI. */
function proyecto() {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-e2e-proyecto-"));
  cpSync(FIXTURE, raiz, { recursive: true });
  const app = join(raiz, "app");
  const paquete = join(raiz, ".paquete");
  packE2e(paquete, { version: "0.0.0-prueba" });
  updateE2e({ dir: join(app, "e2e", "specbox"), packaged: loadPackagedE2e(paquete) });
  rmSync(paquete, { recursive: true, force: true });
  symlinkSync(NODE_MODULES, join(app, "node_modules"), "dir");
  writeFileSync(join(raiz, ".gitignore"), "node_modules\ntest-results\nbase.json\n.quality/\n");
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@t");
  git("config", "user.name", "t");
  git("add", "-A");
  git("commit", "-qm", "inicio");
  return { raiz, app, git };
}

function lanzar(app, args, env) {
  const cli = cliDePlaywright(app);
  const r = spawnSync(process.execPath, [cli, "test", ...args], { cwd: app, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test("AC-01 (Playwright): sin mapa va la batería entera y guarda el mapa; luego solo la UC y lo cambiado, con la lista antes", conPlaywright, async (t) => {
  const { raiz, app, git } = proyecto();
  const env = { ...process.env, PUERTO_API: String(await puertoLibre()), SPECBOX_E2E_WORKERS: "4" };
  const pasos = [];
  const salidas = [];
  const deps = {
    env: { ...env, LANG: "es_ES.UTF-8" },
    cwd: raiz,
    print: (l) => {
      pasos.push("lista");
      salidas.push(l);
    },
    printErr: (l) => salidas.push(l),
    ejecutarPlaywright: (cmd, args, opts) => {
      pasos.push(args.includes("--list") ? "listar" : "lanzar");
      const r = spawnSync(cmd, args, { cwd: opts.cwd, env: opts.env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      salidas.push(r.stdout);
      return { code: r.status, stdout: r.stdout, stderr: r.stderr, args };
    },
  };
  try {
    // 1. Sin mapa: la batería entera, diciendo por qué, y el mapa con la cobertura real de Chromium.
    assert.equal(await run(["e2e", "afectadas", "--uc", "UC-99901"], deps), 0, salidas.join("\n"));
    assert.deepEqual(pasos.slice(0, 3), ["listar", "lista", "lanzar"], "la lista sale antes de lanzar");
    assert.match(salidas.join("\n"), /Batería entera \(\d+ pruebas\): no hay mapa de la última batería entera \(\.quality\/e2e\/mapa\.json\)/);
    const mapa = JSON.parse(readFileSync(join(raiz, MAPA), "utf8"));
    const de = (t) => mapa.pruebas.find((p) => p.titulo === t)?.archivos;
    assert.deepEqual(de("abre uno"), ["app/src/comun.js", "app/src/uno.js"]);
    assert.deepEqual(de("abre dos"), ["app/src/dos.js"]);
    assert.equal(mapa.app, "app");

    // 2. Una rama de la UC que cambia dos.js y el README: solo la etiquetada y la que recorre dos.js.
    git("checkout", "-q", "-b", "feature/UC-99901-prueba");
    writeFileSync(join(app, "src", "dos.js"), "document.getElementById('texto').textContent = 'Hola, ' + 'dos';\n");
    writeFileSync(join(raiz, "README.md"), "Otro texto.\n");
    git("commit", "-qam", "cambia dos");
    pasos.length = 0;
    salidas.length = 0;
    const lanzadas = [];
    const ejecutar = deps.ejecutarPlaywright;
    deps.ejecutarPlaywright = (cmd, args, opts) => {
      const r = ejecutar(cmd, args, opts);
      if (!args.includes("--list")) lanzadas.push(args.slice(2));
      return r;
    };
    assert.equal(await run(["e2e", "afectadas", "--uc", "UC-99901", "--base", "main"], deps), 0, salidas.join("\n"));
    assert.deepEqual(pasos, ["listar", "lista", "lanzar"]);
    const lista = salidas[1];
    t.diagnostic(lista.replace(/\n/g, " | "));
    assert.match(lista, /Pruebas afectadas por UC-99901: 2 de \d+\./);
    assert.match(lista, /e2e\/dos\.spec\.mjs:\d+ {2}abre dos {2}← recorre app\/src\/dos\.js/);
    assert.match(lista, /e2e\/etiquetada\.spec\.mjs:\d+ {2}pantalla de la UC {2}← etiqueta @UC-99901/);
    assert.match(lista, /Cambios que no eligen pruebas: README\.md/);
    assert.doesNotMatch(lista, /abre uno/);
    assert.deepEqual(lanzadas.flat().map((a) => a.replace(/:\d+$/, "")).sort(), ["e2e/dos\\.spec\\.mjs", "e2e/etiquetada\\.spec\\.mjs"]);
    const corrida = salidas[2];
    assert.match(corrida, /2 passed/);
    assert.doesNotMatch(corrida, /abre uno/);

    // 3. Un fichero nuevo que el mapa no conoce: la batería entera, nombrándolo (--listar no lanza).
    writeFileSync(join(app, "src", "nuevo.js"), "export {};\n");
    pasos.length = 0;
    salidas.length = 0;
    assert.equal(await run(["e2e", "afectadas", "--uc", "UC-99901", "--base", "main", "--listar"], deps), 0);
    assert.deepEqual(pasos, ["listar", "lista"]);
    assert.match(salidas[1], /Batería entera \(\d+ pruebas\): el mapa no conoce app\/src\/nuevo\.js; se rehace al terminar\./);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("AC-02 (Playwright): en paralelo con un proceso por núcleo libre; dos ejecuciones seguidas sobre la misma base dan lo mismo", conPlaywright, async (t) => {
  const { raiz, app } = proyecto();
  const env = { PUERTO_API: String(await puertoLibre()) };
  try {
    const resultados = [];
    for (let i = 0; i < 2; i += 1) {
      const r = lanzar(app, ["--reporter=json"], env);
      const json = JSON.parse(r.stdout);
      const porPrueba = {};
      const visitar = (s) => {
        for (const spec of s.specs ?? []) porPrueba[spec.title] = spec.tests.map((t) => t.status).join(",");
        for (const h of s.suites ?? []) visitar(h);
      };
      for (const s of json.suites) visitar(s);
      const paralelos = new Set();
      const recoger = (s) => {
        for (const spec of s.specs ?? []) for (const t of spec.tests) for (const res of t.results) paralelos.add(res.parallelIndex);
        for (const h of s.suites ?? []) recoger(h);
      };
      for (const s of json.suites) recoger(s);
      resultados.push({ code: r.code, porPrueba, stats: json.stats, workers: json.config.workers, metadata: json.config.metadata, paralelos: paralelos.size, fullyParallel: json.config.fullyParallel });
    }
    const [a, b] = resultados;
    t.diagnostic(`procesos: ${a.workers} (núcleos libres según la configuración: ${a.metadata.specbox.nucleosLibres}); en paralelo: ${a.paralelos}; resultado 1: ${JSON.stringify(a.stats)}; resultado 2: ${JSON.stringify(b.stats)}`);
    assert.equal(a.code, 0, JSON.stringify(a.stats));
    assert.equal(b.code, 0, JSON.stringify(b.stats));
    assert.deepEqual(b.porPrueba, a.porPrueba, "las dos ejecuciones dan lo mismo");
    assert.equal(a.stats.unexpected, 0);
    assert.equal(a.workers, a.metadata.specbox.nucleosLibres, "un proceso por núcleo libre");
    if (a.workers > 1) assert.ok(a.paralelos > 1, `en paralelo (${a.paralelos} procesos)`);
    const base = JSON.parse(readFileSync(join(app, "base.json"), "utf8"));
    assert.ok(base.pedidos.length >= 12, "la base guarda lo de las dos ejecuciones: no se limpió");

    // Control: sin el fixture, el mismo nombre choca con lo que dejó la ejecución anterior.
    const control = ["e2e/control/sin-datos-propios.spec.mjs"];
    assert.equal(lanzar(app, [...control, "--retries=0"], { ...env, SPECBOX_CONTROL: "1" }).code, 0);
    assert.equal(lanzar(app, [...control, "--retries=0"], { ...env, SPECBOX_CONTROL: "1" }).code, 1, "sin datos propios la segunda ejecución falla");
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("AC-03 (Playwright): la prueba de contrato contra la API y la base locales; una simulación con otra forma falla", conPlaywright, async () => {
  const { raiz, app } = proyecto();
  const env = { PUERTO_API: String(await puertoLibre()) };
  try {
    assert.equal(lanzar(app, ["e2e/contrato.spec.mjs"], env).code, 0);
    const roto = lanzar(app, ["e2e/control/contrato-roto.spec.mjs", "--retries=0"], { ...env, SPECBOX_CONTROL: "1" });
    assert.equal(roto.code, 1);
    assert.match(roto.stdout, /El contrato de GET \/api\/pedidos no casa con su simulación \(2\)/);
    assert.match(roto.stdout, /\$\[\]\.total: la API da número y la simulación texto/);
    assert.match(roto.stdout, /\$\[\]\.lineas: la API da lista y la simulación objeto/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test("AC-04 (Playwright): la que falla y pasa al repetirla sale como inestable por su nombre y no bloquea; la que falla siempre, en rojo", conPlaywright, async () => {
  const { raiz, app } = proyecto();
  const env = { PUERTO_API: String(await puertoLibre()) };
  const informe = join(raiz, ".quality", "e2e", "inestables.json");
  try {
    const r = lanzar(app, ["e2e/inestable.spec.mjs"], env);
    assert.equal(r.code, 0, r.stdout);
    assert.match(r.stdout, /1 flaky/);
    assert.match(r.stdout, /Inestables \(fallan y pasan al repetirlas; no bloquean\): 1\n {2}· se recupera al repetir \(e2e\/inestable\.spec\.mjs:\d+, chromium\)/);
    const json = JSON.parse(readFileSync(informe, "utf8"));
    assert.deepEqual(json.inestables.map((p) => [p.titulo, p.intentos]), [["se recupera al repetir", 2]]);

    const siempre = lanzar(app, ["e2e/control/siempre-falla.spec.mjs"], { ...env, SPECBOX_CONTROL: "1" });
    assert.equal(siempre.code, 1, "la que falla también al repetir sigue en rojo");
    assert.equal(JSON.parse(readFileSync(informe, "utf8")).total, 0, "y no sale como inestable");
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});
