// `specbox mutar` (UC-14802): las pruebas prueban. Muta solo el código que cambia la rama y dice qué
// mutantes sobreviven en las líneas cambiadas, con su fichero y su línea.
//
// - Ficheros: los que cambian desde el merge-base con la rama base (commits, cambios sin commit y
//   ficheros nuevos). Quedan fuera las pruebas, la documentación, la configuración y lo generado.
// - TS/JS con Stryker, resuelto desde el proyecto (su configuración si la tiene; si no, vitest o
//   `npm test`), solo en los rangos de líneas cambiados. Python con mutmut, limitado a los ficheros
//   cambiados (lib/mutar-mutmut.py); cuentan los mutantes que tocan una línea cambiada. PHP con el
//   Infection del proyecto (UC-15302, lib/mutar-infection.mjs): --git-diff-lines desde el merge-base,
//   PHP de la máquina o de SPECBOX_PHP (Docker), un hilo en Laravel sin LARAVEL_PARALLEL_TESTING=1, y
//   en cada mutante solo las pruebas que pasan por su línea (UC-15601; ficheros enteros con
//   SPECBOX_INFECTION_FICHEROS_ENTEROS=1).
// - Código de un lenguaje que aún no tiene mutador (Go, Dart, Ruby, Java…; UC-15301): se lista con su
//   lenguaje y deja la mutación «sin comprobar», nunca en verde ni en «nada que mutar».
//   Plantillas, estilos, shell y SQL no son código que mutar.
// - Concurrencia: todos los núcleos (os.availableParallelism()), o --concurrencia N.
// - Rojo si sobrevive alguno en lo cambiado, o si una línea cambiada desactiva la mutación sin su
//   motivo al lado. Sin comprobar (nunca verde) si falta la herramienta, las pruebas no pasan sin
//   mutar, el informe no llega, la herramienta salta mutantes sin ejecutarlos o hay código sin mutador.
//   Sin código cambiado: «nada que mutar», sin lanzar nada.
// - Pasadas (UC-15603): una pasada que lanza Infection se guarda comprimida en .quality/mutacion/pasadas/
//   (las 5 más recientes, o SPECBOX_MUTAR_PASADAS) y el resumen dice qué mutantes cambian de resultado
//   respecto a la anterior en los ficheros idénticos (lib/mutar-pasadas.mjs). «Nada que mutar», --list y
//   un error de antes de lanzar no guardan ni borran ninguna.
//
// Salida: 0 verde o nada que mutar, 1 rojo, 2 sin comprobar. Informe en .quality/mutacion/informe.json.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ficherosCambiados, ramaBase } from "./e2e-afectadas.mjs";
import { MARCADORES as MARCADORES_INFECTION, mutarConInfection, prepararInfection, tocaLoCambiado } from "./mutar-infection.mjs";
import { compararConLaAnterior, cuantasPasadas, guardarPasada, mutantesDeLaPasada, podar } from "./mutar-pasadas.mjs";

/**
 * El contrato de mutación de esta CLI, que el bloque del CI local pregunta con `specbox _capacidades` antes de
 * fiarse de su verde (UC-15304). 2: un fichero de un lenguaje sin mutador deja la mutación «sin comprobar»
 * (UC-15301) y el PHP se muta con Infection (UC-15302). 3: un mutante de PHP que llega al tiempo máximo se
 * repasa antes de darlo por muerto (UC-15602); la 6.56 lo contaba como muerto y podía dar verde donde esta saca
 * un vivo. La 6.55 y anteriores no tienen la orden: el bloque queda en aviso. Súbelo cuando una CLI anterior
 * pueda dar verde donde esta no.
 */
export const CONTRATO_MUTAR = 3;

export const CARPETA = ".quality/mutacion";
export const INFORME = `${CARPETA}/informe.json`;
const SHIM_MUTMUT = fileURLToPath(new URL("./mutar-mutmut.py", import.meta.url));

const posix = (p) => p.split(sep).join("/");

// ── Qué se muta ─────────────────────────────────────────────────────────────────────────────────────

const GENERADO = [
  /(^|\/)(node_modules|dist|build|out|coverage|\.next|\.nuxt|\.svelte-kit|\.turbo|mutants|\.stryker-tmp|__pycache__|\.venv|venv|vendor|\.quality|reports|\.dart_tool)\//,
  /\.d\.[cm]?ts$/,
  /\.min\.[cm]?js$/,
  /\.(generated|gen)\.[^/]+$/,
  /_pb2(_grpc)?\.py$/,
  // Dart (build_runner, freezed, mockito, auto_route, protobuf), Go (protobuf, deepcopy) y PHP (ide-helper).
  /\.(g|freezed|mocks|gr)\.dart$/,
  /\.pb(enum|json|grpc|server)?\.dart$/,
  /\.pb\.go$/,
  /(^|\/)zz_generated[^/]*\.go$/,
  /(^|\/)_ide_helper[^/]*\.php$/,
];
const DOCUMENTACION = [/\.(md|mdx|markdown|rst|txt|adoc)$/i, /(^|\/)(doc|docs)\//, /(^|\/)(LICENSE|CHANGELOG|README|NOTICE)(\.[^/]*)?$/i];
const PRUEBA = [
  /(^|\/)(tests?|Tests|__tests__|e2e|specs?|fixtures|__fixtures__|__mocks__|testdata|test-utils)\//,
  /\.(test|spec|e2e)\.[cm]?[jt]sx?$/,
  /(^|\/)test_[^/]*\.py$/,
  /_test\.py$/,
  /(^|\/)conftest\.py$/,
  /_test\.(go|dart|exs)$/,
  /(^|\/)[^/]+Test\.php$/,
  /_spec\.rb$/,
];
const CONFIGURACION = [
  /(^|\/)\.(github|claude|vscode|husky|devcontainer)\//,
  /(^|\/)[^/]+\.config\.[cm]?[jt]s$/,
  /(^|\/)\.[^/]+rc\.[cm]?[jt]s$/,
  /(^|\/)(setup|noxfile|fabfile)\.py$/,
  // Manifiestos con extensión de código (Gradle, SwiftPM, Mix) y la carpeta config/ de Laravel,
  // Phoenix y Rails: un cambio de dependencias o de ajustes no es código sin mutador.
  /\.gradle\.kts$/,
  /(^|\/)(Package\.swift|mix\.exs)$/,
  /(^|\/)config\/.+\.(php|exs|rb)$/,
];
const PLANTILLA = /\.blade\.php$/;
const CODIGO_JS = /\.[cm]?[jt]sx?$/;
const CODIGO_PY = /\.py$/;
const CODIGO_PHP = /\.php$/;

/**
 * Código de lenguajes que `specbox mutar` todavía no sabe mutar (UC-15301). No es «no es código»: un
 * cambio suyo deja la mutación «sin comprobar», nunca en verde. Plantillas, estilos, shell y SQL no
 * están aquí: siguen siendo «no es código».
 */
const SIN_MUTADOR = [
  [/\.go$/, "Go"],
  [/\.dart$/, "Dart"],
  [/\.(rb|rake)$/, "Ruby"],
  [/\.java$/, "Java"],
  [/\.kts?$/, "Kotlin"],
  [/\.swift$/, "Swift"],
  [/\.rs$/, "Rust"],
  [/\.cs$/, "C#"],
  [/\.scala$/, "Scala"],
  [/\.exs?$/, "Elixir"],
  [/\.gs$/, "Apps Script"],
  [/\.(c|cc|cpp|cxx|h|hh|hpp)$/, "C/C++"],
];

/**
 * Si un fichero (ruta relativa a la raíz) se muta y con qué (`herramienta`), si es código de un
 * lenguaje sin mutador (`sinMutador`, con su lenguaje) o por qué no se muta (`motivo`).
 */
export function clasificar(rel) {
  const p = posix(rel);
  if (GENERADO.some((r) => r.test(p))) return { motivo: "generado" };
  if (DOCUMENTACION.some((r) => r.test(p))) return { motivo: "documentación" };
  if (PRUEBA.some((r) => r.test(p))) return { motivo: "prueba" };
  if (CONFIGURACION.some((r) => r.test(p))) return { motivo: "configuración" };
  if (PLANTILLA.test(p)) return { motivo: "plantilla" };
  if (CODIGO_JS.test(p)) return { herramienta: "stryker" };
  if (CODIGO_PY.test(p)) return { herramienta: "mutmut" };
  if (CODIGO_PHP.test(p)) return { herramienta: "infection" };
  const sin = SIN_MUTADOR.find(([r]) => r.test(p));
  if (sin) return { sinMutador: sin[1] };
  return { motivo: /\.(json|ya?ml|toml|ini|cfg|lock|env)$/i.test(p) || /(^|\/)\.[^/]+$/.test(p) ? "configuración" : "no es código" };
}

/** Las líneas añadidas o cambiadas de cada fichero, del `git diff -U0`: Map<ruta, Set<línea>>. */
export function parsearDiff(texto) {
  const out = new Map();
  let actual = null;
  for (const linea of String(texto ?? "").split("\n")) {
    if (linea.startsWith("+++ ")) {
      const destino = linea.slice(4).trim();
      actual = destino === "/dev/null" ? null : destino.replace(/^b\//, "");
      if (actual && !out.has(actual)) out.set(actual, new Set());
      continue;
    }
    const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(linea);
    if (m && actual) {
      const desde = Number(m[1]);
      const cuantas = m[2] === undefined ? 1 : Number(m[2]);
      for (let i = 0; i < cuantas; i += 1) out.get(actual).add(desde + i);
    }
  }
  return out;
}

/** Líneas sueltas → rangos [desde, hasta] ordenados y unidos. */
export function rangos(lineas) {
  const orden = [...lineas].sort((a, b) => a - b);
  const out = [];
  for (const l of orden) {
    const ultimo = out[out.length - 1];
    if (ultimo && l <= ultimo[1] + 1) ultimo[1] = Math.max(ultimo[1], l);
    else out.push([l, l]);
  }
  return out;
}

const STRYKER_DESACTIVA = /\/[/*]\s*Stryker\s+disable\b(.*)$/;
const MUTMUT_DESACTIVA = /#\s*pragma:\s*no\s+mutate\b(.*)$/;
const INFECTION_TODO = /(?:\/\/|#|\/\*+|^\s*\*)\s*@infection-ignore-all\b(.*)$/;
const INFECTION_ALGUNOS = /(?:\/\/|#|\/\*+|^\s*\*)\s*@infection-ignore\s+[\w\\]+(?:\s*,\s*[\w\\]+)*(.*)$/;
const COMENTARIO = /^\s*(?:\/\/+|#|\/\*+|\*)\s?(.*?)\s*(?:\*\/)?\s*$/;

/** El motivo escrito tras una marca: sin el cierre del comentario ni los signos del principio. */
const motivoTras = (resto) => resto.replace(/\*\/\s*$/, "").replace(/^[\s:—–-]*/, "").trim();

/**
 * El motivo de un comentario que desactiva la mutación en una línea, o null si no lo es. `""` = sin
 * motivo. Infection (UC-15302): `@infection-ignore-all <motivo>` en `//`, `#` o `/** … *\/`; tras
 * `@infection-ignore <Mutadores>` van nombres, y el motivo, en una línea de al lado del mismo comentario
 * (`vecinas.anterior` o `vecinas.siguiente`).
 */
export function motivoDesactivada(linea, herramienta, vecinas = {}) {
  if (herramienta === "infection") {
    const todo = INFECTION_TODO.exec(linea);
    if (todo) return motivoTras(todo[1]);
    const algunos = INFECTION_ALGUNOS.exec(linea);
    if (!algunos) return null;
    const enLinea = motivoTras(algunos[1]);
    if (enLinea) return enLinea;
    for (const otra of [vecinas.siguiente, vecinas.anterior]) {
      const m = COMENTARIO.exec(otra ?? "");
      const texto = m ? m[1].trim() : "";
      // Una línea que solo abre o cierra el comentario (`/**`, `*/`) no es un motivo.
      if (texto && !texto.startsWith("@") && !/^[/*\s]*$/.test(texto)) return texto;
    }
    return "";
  }
  if (herramienta === "stryker") {
    const m = STRYKER_DESACTIVA.exec(linea);
    if (!m) return null;
    const resto = m[1].replace(/\*\/\s*$/, "");
    const dos = resto.indexOf(":");
    return dos === -1 ? "" : resto.slice(dos + 1).trim();
  }
  const m = MUTMUT_DESACTIVA.exec(linea);
  if (!m) return null;
  return m[1]
    .replace(/^[\s:—–-]*/, "")
    .replace(/^(block|start|end|function|class)\b/, "")
    .replace(/^[\s:—–-]*/, "")
    .trim();
}

/** La carpeta del proyecto de un fichero: la más cercana con uno de los marcadores, dentro de la raíz. */
export function grupoDe(root, rel, marcadores) {
  let dir = dirname(posix(rel));
  for (;;) {
    const actual = dir === "." ? "" : dir;
    if (marcadores.some((m) => existsSync(join(root, actual, m)))) return actual;
    if (!actual) return "";
    dir = dirname(actual);
  }
}

// ── Herramientas ────────────────────────────────────────────────────────────────────────────────────

function git(root, args) {
  const r = spawnSync("git", ["-C", root, "-c", "core.quotePath=false", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

/** El script de Stryker que resuelve el proyecto (`@stryker-mutator/core`), o null. */
export function resolverStryker(dir) {
  try {
    const paquete = createRequire(join(dir, "package.json")).resolve("@stryker-mutator/core/package.json");
    const pkg = JSON.parse(readFileSync(paquete, "utf8"));
    const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.stryker;
    return bin ? join(dirname(paquete), bin) : null;
  } catch {
    return null;
  }
}

function resuelve(dir, modulo) {
  try {
    createRequire(join(dir, "package.json")).resolve(`${modulo}/package.json`);
    return true;
  } catch {
    return false;
  }
}

const CONFIG_STRYKER = [
  "stryker.config.mjs", "stryker.config.js", "stryker.config.cjs", "stryker.config.json",
  "stryker.conf.mjs", "stryker.conf.js", "stryker.conf.cjs", "stryker.conf.json", ".stryker.conf.json",
];

/** El fichero de configuración de Stryker que se genera: el del proyecto con lo cambiado encima. */
export function configStryker({ dirGrupo, mutate, concurrencia, informe, temporal }) {
  const propia = CONFIG_STRYKER.map((f) => join(dirGrupo, f)).find((f) => existsSync(f)) ?? null;
  const encima = { mutate, concurrency: concurrencia, reporters: ["json"], jsonReporter: { fileName: informe }, tempDirName: temporal, cleanTempDir: true, incremental: false };
  let porDefecto = {};
  if (!propia) {
    let pkg = {};
    try {
      pkg = JSON.parse(readFileSync(join(dirGrupo, "package.json"), "utf8"));
    } catch {
      pkg = {};
    }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    if (deps.vitest && resuelve(dirGrupo, "@stryker-mutator/vitest-runner")) porDefecto = { testRunner: "vitest" };
    else if (deps.jest && resuelve(dirGrupo, "@stryker-mutator/jest-runner")) porDefecto = { testRunner: "jest" };
    else porDefecto = { testRunner: "command", commandRunner: { command: "npm test" } };
  }
  const lineas = ["// Generado por `specbox mutar` (UC-14802): la configuración del proyecto con lo cambiado. No se edita."];
  if (propia) {
    lineas.push(`import base from ${JSON.stringify(pathToFileURL(propia).href)}${propia.endsWith(".json") ? ' with { type: "json" }' : ""};`);
    lineas.push("const propia = typeof base === 'function' ? await base() : (base ?? {});");
  } else {
    lineas.push("const propia = {};");
  }
  lineas.push(
    `export default { ...${JSON.stringify(porDefecto)}, ...propia, logLevel: propia.logLevel ?? "warn", thresholds: { ...(propia.thresholds ?? {}), break: null }, ...${JSON.stringify(encima)} };`,
  );
  return { contenido: `${lineas.join("\n")}\n`, propia };
}

const ESTADO_STRYKER = { Killed: "muere", Timeout: "muere", Survived: "sobrevive", NoCoverage: "sobrevive", Ignored: "desactivado", CompileError: "no cuenta", RuntimeError: "no cuenta" };
const ESTADO_MUTMUT = {
  killed: "muere", timeout: "muere", "caught by type check": "muere", segfault: "muere",
  survived: "sobrevive", "no tests": "sobrevive", skipped: "desactivado",
};

function ejecutarPorDefecto(cmd, args, { cwd, env }) {
  // Sin NODE_TEST_CONTEXT: dentro de un `node --test`, el `node --test` del proyecto informaría a ese
  // proceso en vez de salir con error, y todos los mutantes parecerían sobrevivir.
  const { NODE_TEST_CONTEXT: _contexto, ...limpio } = env ?? process.env;
  const r = spawnSync(cmd, args, { cwd, env: limpio, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error ?? null };
}

const cola = (texto, n = 30) => String(texto ?? "").trim().split("\n").slice(-n).join("\n");

/** Stryker en un proyecto JS/TS: mutantes con su fichero (relativo a la raíz), línea y estado. */
function mutarConStryker({ root, grupo, ficheros, concurrencia, env, ejecutar, node }) {
  const dirGrupo = join(root, grupo);
  const bin = resolverStryker(dirGrupo);
  if (!bin) return { error: "sinStryker", grupo };
  const slug = grupo ? grupo.replace(/[^a-zA-Z0-9]+/g, "-") : "raiz";
  const carpeta = join(root, CARPETA);
  const informe = join(carpeta, `stryker-${slug}.json`);
  const configFichero = join(carpeta, `stryker-${slug}.config.mjs`);
  // Stryker trata `mutate` como globs: se escapan los metacaracteres de la ruta.
  const escapar = (p) => p.replace(/[*?[\]{}()!]/g, "\\$&");
  const mutate = ficheros.flatMap((f) => rangos(f.lineas).map(([a, b]) => `${escapar(posix(relative(dirGrupo, join(root, f.fichero))))}:${a}-${b}`));
  const { contenido } = configStryker({ dirGrupo, mutate, concurrencia, informe, temporal: join(carpeta, `stryker-tmp-${slug}`) });
  writeFileSync(configFichero, contenido);
  rmSync(informe, { force: true });
  const r = ejecutar(node, [bin, "run", configFichero], { cwd: dirGrupo, env });
  if (r.code !== 0 || !existsSync(informe)) return { error: "strykerFallo", grupo, detalle: cola(`${r.stdout}\n${r.stderr}${r.error ? `\n${r.error.message}` : ""}`) };
  let datos;
  try {
    datos = JSON.parse(readFileSync(informe, "utf8"));
  } catch (e) {
    return { error: "informeIlegible", grupo, detalle: e.message };
  }
  const mutantes = [];
  const mutados = [];
  for (const [ruta, info] of Object.entries(datos.files ?? {})) {
    const fichero = posix(relative(root, join(dirGrupo, ruta)));
    mutados.push(fichero);
    for (const m of info.mutants ?? []) {
      const desde = m.location?.start?.line ?? 0;
      mutantes.push({
        fichero, herramienta: "stryker", desde, hasta: m.location?.end?.line ?? desde,
        estado: ESTADO_STRYKER[m.status] ?? "sin resultado", que: `${m.mutatorName}${m.replacement !== undefined ? ` → ${String(m.replacement).split("\n")[0]}` : ""}`,
        motivo: m.status === "Ignored" ? (m.statusReason ?? "") : undefined,
      });
    }
  }
  return { mutantes, mutados };
}

/** El Python del proyecto con mutmut, o null. */
export function pythonConMutmut({ root, dirGrupo, env, ejecutar }) {
  const win = process.platform === "win32";
  const venv = (d) => join(d, ".venv", win ? "Scripts" : "bin", win ? "python.exe" : "python");
  const candidatos = [env.SPECBOX_MUTMUT_PYTHON, venv(dirGrupo), venv(root), "python3", "python"].filter(Boolean);
  for (const py of [...new Set(candidatos)]) {
    if (py.includes(sep) && !existsSync(py)) continue;
    if (ejecutar(py, ["-c", "import mutmut.stats"], { cwd: dirGrupo, env }).code === 0) return py;
  }
  return null;
}

/** mutmut en un proyecto Python: mutantes con su fichero (relativo a la raíz), líneas y estado. */
function mutarConMutmut({ root, grupo, ficheros, concurrencia, env, ejecutar }) {
  const dirGrupo = join(root, grupo);
  const py = pythonConMutmut({ root, dirGrupo, env, ejecutar });
  if (!py) return { error: "sinMutmut", grupo };
  const slug = grupo ? grupo.replace(/[^a-zA-Z0-9]+/g, "-") : "raiz";
  const carpeta = join(root, CARPETA);
  const informe = join(carpeta, `mutmut-${slug}.json`);
  rmSync(informe, { force: true });
  const opciones = {
    only_mutate: ficheros.map((f) => posix(relative(dirGrupo, join(root, f.fichero)))),
    mutants_dir: join(carpeta, `mutmut-${slug}`),
    max_children: concurrencia,
    informe,
  };
  const r = ejecutar(py, [SHIM_MUTMUT, JSON.stringify(opciones)], { cwd: dirGrupo, env });
  if (r.code !== 0 || !existsSync(informe)) {
    let motivo = null;
    try {
      motivo = JSON.parse(r.stderr.trim().split("\n").pop()).motivo;
    } catch {
      motivo = null;
    }
    return { error: "mutmutFallo", grupo, motivo, detalle: cola(`${r.stdout}\n${r.stderr}`) };
  }
  let datos;
  try {
    datos = JSON.parse(readFileSync(informe, "utf8"));
  } catch (e) {
    return { error: "informeIlegible", grupo, detalle: e.message };
  }
  const mutantes = (datos.mutantes ?? []).map((m) => ({
    fichero: posix(relative(root, join(dirGrupo, m.fichero))), herramienta: "mutmut", desde: m.desde, hasta: m.hasta,
    estado: ESTADO_MUTMUT[m.estado] ?? "sin resultado", que: m.que ?? "",
  }));
  const sinGenerar = new Set((datos.sin_generar ?? []).map((f) => posix(relative(root, join(dirGrupo, f)))));
  const mutados = ficheros.map((f) => f.fichero).filter((f) => !sinGenerar.has(f));
  return { mutantes, mutados, sinGenerar: [...sinGenerar] };
}

// ── La orden ────────────────────────────────────────────────────────────────────────────────────────

/**
 * Qué se muta: ficheros de código cambiados con sus líneas; el código de lenguajes sin mutador, con sus
 * líneas (UC-15301); y lo que no se muta, con su motivo.
 */
export function planDeMutacion({ root, desde, cambiados, soloDir = null }) {
  const nuevos = new Set((git(root, ["ls-files", "--others", "--exclude-standard"]) ?? "").split("\n").map((s) => s.trim()).filter(Boolean));
  const lineasPorFichero = desde ? parsearDiff(git(root, ["diff", "-U0", "--no-color", "--no-ext-diff", "--diff-filter=d", desde]) ?? "") : new Map();
  const mutar = [];
  const sinMutador = [];
  const noSeMutan = [];
  for (const rel of cambiados) {
    if (soloDir && !(rel === soloDir || rel.startsWith(`${soloDir}/`))) continue;
    const c = clasificar(rel);
    if (c.motivo) {
      noSeMutan.push({ fichero: rel, motivo: c.motivo });
      continue;
    }
    let lineas = lineasPorFichero.get(rel) ?? new Set();
    let texto = "";
    try {
      texto = readFileSync(join(root, rel), "utf8");
    } catch {
      noSeMutan.push({ fichero: rel, motivo: "no es código" });
      continue;
    }
    const todas = texto.split("\n");
    if (nuevos.has(rel)) lineas = new Set(todas.map((_, i) => i + 1));
    if (!lineas.size) {
      noSeMutan.push({ fichero: rel, motivo: "solo borra líneas" });
      continue;
    }
    if (c.sinMutador) {
      sinMutador.push({ fichero: rel, lenguaje: c.sinMutador, lineas: [...lineas].sort((a, b) => a - b) });
      continue;
    }
    const desactivadas = [];
    for (const l of [...lineas].sort((a, b) => a - b)) {
      const motivo = motivoDesactivada(todas[l - 1] ?? "", c.herramienta, { anterior: todas[l - 2], siguiente: todas[l] });
      if (motivo !== null) desactivadas.push({ fichero: rel, linea: l, motivo });
    }
    mutar.push({ fichero: rel, herramienta: c.herramienta, lineas: [...lineas].sort((a, b) => a - b), desactivadas });
  }
  return { mutar, sinMutador, noSeMutan };
}

/** Lo que el informe y la salida dicen de un fichero sin mutador: fichero, lenguaje, motivo y rangos. */
const sinMutadorInforme = (s) => ({ fichero: s.fichero, lenguaje: s.lenguaje, motivo: "sin mutador", lineas: rangos(s.lineas) });
/** Los lenguajes sin mutador de una lista, sin repetir y en orden de aparición. */
const lenguajesDe = (lista) => [...new Set(lista.map((s) => s.lenguaje))];

/** El veredicto sobre los mutantes: los de lo cambiado cuentan; fuera de lo cambiado, no. */
export function veredicto({ plan, resultados }) {
  const lineas = new Map(plan.mutar.map((f) => [f.fichero, new Set(f.lineas)]));
  // Un mutante de Infection cuyas líneas no se pueden sacar cuenta: Infection ya lo eligió por tocar una
  // línea cambiada (UC-15302), y no saber dónde cae nunca puede dar verde. La misma regla elige qué se
  // repasa (UC-15602).
  const enLoCambiado = (m) => tocaLoCambiado(m, lineas.get(m.fichero));
  const mutantes = resultados.flatMap((r) => r.mutantes ?? []);
  const cuentan = mutantes.filter((m) => m.estado !== "no cuenta" && enLoCambiado(m));
  const sobreviven = cuentan.filter((m) => m.estado === "sobrevive").map((m) => ({ fichero: m.fichero, linea: m.desde, que: m.que, herramienta: m.herramienta }));
  const fuera = mutantes.filter((m) => m.estado === "sobrevive" && !enLoCambiado(m)).map((m) => ({ fichero: m.fichero, linea: m.desde, que: m.que }));
  // Llegan al tiempo máximo también en el repaso (UC-15602): cuentan como muertos y se listan aparte.
  const porTiempo = cuentan.filter((m) => m.estado === "tiempo").map((m) => ({ fichero: m.fichero, linea: m.desde, que: m.que, herramienta: m.herramienta }));
  const sinResultado = cuentan.filter((m) => m.estado === "sin resultado").length;
  // Mutantes de lo cambiado que no se pudieron probar (error al compilar o al ejecutar las pruebas).
  // Si son todos, no se ha probado nada: «sin comprobar», nunca «no dan mutantes» (UC-14802).
  const enError = mutantes.filter((m) => m.estado === "no cuenta" && enLoCambiado(m)).length;
  const desactivadas = plan.mutar.flatMap((f) => f.desactivadas);
  const sinMotivo = desactivadas.filter((d) => !d.motivo);
  const errores = resultados.filter((r) => r.error);
  const porFichero = plan.mutar.map((f) => {
    const suyos = cuentan.filter((m) => m.fichero === f.fichero);
    return {
      fichero: f.fichero, herramienta: f.herramienta, lineas: rangos(f.lineas),
      mutado: resultados.some((r) => (r.mutados ?? []).includes(f.fichero)),
      mutantes: suyos.length, mueren: suyos.filter((m) => m.estado === "muere" || m.estado === "tiempo").length, sobreviven: suyos.filter((m) => m.estado === "sobrevive").length,
    };
  });
  // Código de un lenguaje sin mutador (UC-15301): no se ha probado, así que el total no es verde.
  const sinMutador = (plan.sinMutador ?? []).map(sinMutadorInforme);
  // Mutantes que la herramienta saltó sin ejecutar (Infection, `stats.skippedCount`): no se han probado.
  const saltados = resultados.reduce((s, r) => s + (Number(r.saltados) || 0), 0);
  let estado = "verde";
  if (errores.length || sinResultado || (enError && !cuentan.length) || sinMutador.length || saltados) estado = "sin comprobar";
  if (sobreviven.length || sinMotivo.length) estado = "rojo";
  return { estado, ficheros: porFichero, sobreviven, fuera, porTiempo, desactivadas, sinMotivo, sinResultado, enError, contados: cuentan.length, errores, sinMutador, saltados };
}

/** Por qué la mutación queda sin comprobar: todas las razones, no solo la primera. */
// Errores de antes de lanzar: falta la herramienta o lo que necesita; los demás, la herramienta no terminó.
const FALTA = new Set(["sinStryker", "sinMutmut", "sinInfection", "sinPhp", "sinConfigInfection", "configInfectionIlegible", "infectionNoLoVe", "infectionRenombrados"]);

function razonesSinComprobar(v, t) {
  const faltan = (v.errores ?? []).filter((e) => FALTA.has(e.error));
  return [
    faltan.length ? t.razon.falta(faltan.map((e) => t.falta[e.error] ?? e.error)) : null,
    faltan.length < (v.errores ?? []).length ? t.razon.herramienta : null,
    v.sinResultado ? t.razon.sinResultado(v.sinResultado) : null,
    v.enError && !v.contados ? t.razon.enError(v.enError) : null,
    v.sinMutador?.length ? t.razon.sinMutador(lenguajesDe(v.sinMutador), v.sinMutador.length) : null,
    v.saltados ? t.razon.saltados(v.saltados) : null,
  ].filter(Boolean);
}

/** Segundos con coma decimal: 30, 4,2. */
const segundosEs = (s) => (Number.isInteger(s) ? String(s) : s.toFixed(1).replace(".", ","));

const fmtLineas = (lineas) => lineas.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(", ");

const TEXTOS = {
  es: {
    nada: (n) => `Mutación: nada que mutar${n ? ` (la rama cambia ${n} fichero${n === 1 ? "" : "s"}, ninguno de código)` : " (la rama no cambia ficheros)"}.`,
    sinBase: (b) => `Mutación sin comprobar: no se encuentra la rama base «${b}» (usa --base <rama>).`,
    cabecera: (n, base, c) => `Mutación de lo cambiado desde ${base}: ${n} fichero${n === 1 ? "" : "s"} de código, ${c} en paralelo.`,
    soloSinMutador: (n, base) => `Mutación de lo cambiado desde ${base}: ${n} fichero${n === 1 ? "" : "s"} de código, ninguno con mutador.`,
    sinMutadorFichero: (s) => `  · ${s.fichero} (${s.lenguaje}: sin mutador, líneas ${fmtLineas(s.lineas)})`,
    fichero: (f) => `  · ${f.fichero} (${f.herramienta}, líneas ${fmtLineas(f.lineas)})${f.mutantes === undefined ? "" : `: ${f.mutantes} mutante${f.mutantes === 1 ? "" : "s"}, ${f.sobreviven} sobrevive${f.sobreviven === 1 ? "" : "n"}`}`,
    sobreviven: (n) => `Sobreviven en las líneas cambiadas (${n}):`,
    fuera: (n) => `Sobreviven fuera de lo cambiado, no cuentan: ${n}.`,
    desactivadas: (n) => `Mutación desactivada en lo cambiado (${n}):`,
    sinMotivoLinea: "sin motivo: escríbelo al lado",
    noSeMutan: (l) => `No se mutan: ${l.map((x) => `${x.fichero} (${x.motivo})`).join(", ")}.`,
    errores: {
      sinStryker: (e) => `Falta Stryker en ${e.grupo || "la raíz"}: npm i -D @stryker-mutator/core (y @stryker-mutator/vitest-runner si usa vitest).`,
      strykerFallo: (e) => `Stryker no terminó en ${e.grupo || "la raíz"} (¿pasan las pruebas sin mutar?):\n${e.detalle ?? ""}`,
      sinMutmut: (e) => `Falta mutmut en el Python de ${e.grupo || "la raíz"}: uv add --dev "mutmut>=3.10" (o SPECBOX_MUTMUT_PYTHON=<python con mutmut>).`,
      mutmutFallo: (e) => `mutmut no terminó en ${e.grupo || "la raíz"}${e.motivo ? ` (${e.motivo})` : ""} (¿pasan las pruebas sin mutar? ¿dice [tool.mutmut] source_paths dónde está el código?):\n${e.detalle ?? ""}`,
      informeIlegible: (e) => `El informe de ${e.grupo || "la raíz"} no se puede leer: ${e.detalle ?? ""}`,
      sinInfection: (e) => `Falta Infection en ${e.grupo || "la raíz"}: composer require --dev infection/infection (con pcov o Xdebug para la cobertura; con PHP en Docker, composer install dentro del contenedor, para que vendor/ quede en la carpeta del proyecto).`,
      sinPhp: (e) => `Falta PHP para ${e.grupo || "la raíz"}: instala PHP o da la orden que lo lanza en SPECBOX_PHP (p. ej. SPECBOX_PHP='docker run --rm -v "$(git rev-parse --show-toplevel)":/repo -w "/repo/$(git rev-parse --show-prefix)" <imagen> php').`,
      sinConfigInfection: (e) => `Falta la configuración de Infection en ${e.grupo || "la raíz"}: vendor/bin/infection --init, o un infection.json5 con source.directories.`,
      configInfectionIlegible: (e) => `La configuración de Infection de ${e.grupo || "la raíz"} no se puede leer: ${e.detalle ?? ""}`,
      infectionNoLoVe: (e) => `Infection no ve ${e.ficheros.join(", ")}: solo muta lo que da git diff; añádelo a git: git add ${e.ficheros.join(" ")}.`,
      infectionRenombrados: (e) => `Infection no ve ${e.ficheros.join(", ")} (renombrado): el contenedor de SPECBOX_PHP no recibe el diff.renames=false que le da SpecBox; añade -e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0.`,
      infectionSinFicheros: (e) => `Infection no encontró ficheros cambiados en ${e.grupo || "la raíz"} (${e.ficheros.join(", ")}): con PHP en un contenedor, monta la raíz del repositorio (git la necesita).`,
      infectionFallo: (e) => `Infection no terminó en ${e.grupo || "la raíz"} (¿pasan las pruebas sin mutar? ¿hay pcov o Xdebug?):\n${e.detalle ?? ""}`,
      infectionRutas: (e) => `El informe de Infection de ${e.grupo || "la raíz"} trae rutas que no son del proyecto: ${e.detalle ?? ""}`,
      repasoFallo: (e) => `El repaso de los mutantes que llegaron al tiempo máximo no dio su informe en ${e.grupo || "la raíz"}; quedan sin resultado:\n${e.detalle ?? ""}`,
    },
    // El repaso de los que llegan al tiempo máximo (UC-15602).
    repaso: (r) => `Repaso de los que llegaron al tiempo máximo${r.grupo ? ` en ${r.grupo}` : ""} (${r.n} mutante${r.n === 1 ? "" : "s"}, con un tiempo máximo de ${segundosEs(r.tiempo)} s; ${segundosEs(r.segundos)} s en total):`,
    estadoRepaso: {
      muere: "muere", sobrevive: "sobrevive", tiempo: "vuelve a llegar al tiempo máximo: muere por tiempo",
      "no cuenta": "da error al ejecutar las pruebas: no cuenta", "sin resultado": "no vuelve en el informe: sin resultado",
    },
    avisoTiempo: (r) => `SPECBOX_INFECTION_TIEMPO_REPASO=«${r.aviso}» no es un número entero de segundos mayor que 0: el repaso usa el triple del tiempo máximo del proyecto (${segundosEs(r.tiempo)} s).`,
    porTiempo: (n) => `Mueren por tiempo (${n}): llegan al tiempo máximo también en el repaso y cuentan como muertos.`,
    // La comparación con la pasada anterior y la pasada guardada (UC-15603).
    comparacion: {
      sinAnterior: () => "Comparación con la pasada anterior: nada que comparar (no hay ninguna pasada guardada).",
      ilegible: (c) => `Comparación con la pasada anterior: nada que comparar (la pasada ${c.anterior} no se puede leer: ${c.detalle}).`,
      sinIdenticos: (c) => `Comparación con la pasada anterior: nada que comparar (ningún fichero mutado es idéntico al de la pasada ${c.anterior}).`,
      sinIds: (c) => `Comparación con la pasada anterior: nada que comparar (los ficheros son idénticos a los de la pasada ${c.anterior}, pero ningún mutante tiene el mismo id: Infection lo calcula con la ruta del fichero, que cambia entre la máquina y un contenedor).`,
      igual: (c) => `Mismo resultado que la pasada anterior (${c.comparados} mutante${c.comparados === 1 ? "" : "s"} comparado${c.comparados === 1 ? "" : "s"} en ficheros idénticos).`,
      cambian: (c) => `Cambian de resultado respecto a la pasada anterior (${c.cambian.length}; ${c.comparados} mutante${c.comparados === 1 ? "" : "s"} comparado${c.comparados === 1 ? "" : "s"} en ficheros idénticos):`,
    },
    estadoPasada: { muere: "muere", sobrevive: "sobrevive", tiempo: "muere por tiempo", "no cuenta": "da error", "sin resultado": "sin resultado", desactivado: "desactivado", ausente: "no sale" },
    pasadaGuardada: (p) => `Pasada guardada en ${p.ruta} (se guardan las ${p.n} más recientes).`,
    pasadaError: (e) => `No se pudo guardar la pasada: ${e}.`,
    avisoPasadas: (a) => `SPECBOX_MUTAR_PASADAS=«${a.aviso}» no es un número entero mayor que 0: se guardan las ${a.n} pasadas más recientes.`,
    // Lo que le falta a un fichero PHP para mutarse, en `--list`.
    falta: {
      sinStryker: "falta Stryker", sinMutmut: "falta mutmut", sinInfection: "falta Infection", sinPhp: "falta PHP", sinConfigInfection: "falta la configuración de Infection",
      configInfectionIlegible: "configuración de Infection ilegible", infectionNoLoVe: "Infection no lo ve", infectionRenombrados: "Infection no lo ve (renombrado)",
    },
    // Qué pruebas lanza Infection en cada mutante (UC-15601).
    pruebas: {
      cubren: (g) => `${g.grupo || "La raíz"}: Infection lanza solo las pruebas que pasan por cada línea mutada (--only-covering-test-cases). Para lanzar los ficheros de prueba enteros: SPECBOX_INFECTION_FICHEROS_ENTEROS=1.`,
      ficheros: (g) => `${g.grupo || "La raíz"}: Infection lanza los ficheros de prueba enteros que tienen alguna prueba que pasa por la línea mutada (SPECBOX_INFECTION_FICHEROS_ENTEROS=1; sin ella, solo las que pasan por la línea).`,
    },
    notas: {
      laravelUnHilo: (g) => `${g.grupo || "La raíz"} es Laravel sin LARAVEL_PARALLEL_TESTING=1: Infection corre con 1 hilo, con la base de pruebas del proyecto. Con LARAVEL_PARALLEL_TESTING=1, un hilo por núcleo y cada uno con su base.`,
      laravelSinPasar: (g) => `${g.grupo || "La raíz"} es Laravel y LARAVEL_PARALLEL_TESTING=1 no llega al contenedor de SPECBOX_PHP (añade -e LARAVEL_PARALLEL_TESTING): Infection corre con 1 hilo.`,
      laravelParalelo: (g) => `${g.grupo || "La raíz"} es Laravel con LARAVEL_PARALLEL_TESTING=1: Infection corre con ${g.hilos} hilos y cada uno prueba contra su propia base.`,
    },
    rojo: (v) => `En rojo: ${v.sobreviven.length ? `${v.sobreviven.length} mutante${v.sobreviven.length === 1 ? "" : "s"} sobrevive${v.sobreviven.length === 1 ? "" : "n"} en las líneas cambiadas` : ""}${v.sobreviven.length && v.sinMotivo.length ? " y " : ""}${v.sinMotivo.length ? `${v.sinMotivo.length} línea${v.sinMotivo.length === 1 ? "" : "s"} desactivada${v.sinMotivo.length === 1 ? "" : "s"} sin motivo` : ""}. Refuerza las pruebas o, si un mutante es equivalente, desactiva esa línea con su motivo al lado (// Stryker disable next-line all: motivo · # pragma: no mutate: motivo · /** @infection-ignore-all motivo */).`,
    sinComprobar: (razones) => `Sin comprobar: ${razones.join("; ")}; la mutación no está en verde.`,
    razon: {
      herramienta: "una herramienta no terminó",
      falta: (l) => [...new Set(l)].join(", "),
      sinResultado: (n) => `${n} mutantes sin resultado`,
      enError: (n) => `los ${n} mutantes de las líneas cambiadas dan error al compilar o al ejecutar las pruebas, así que no se ha probado ninguno`,
      sinMutador: (ls, n) => `sin mutador para ${ls.join(", ")} (${n} fichero${n === 1 ? "" : "s"} de código sin probar con mutación)`,
      saltados: (n) => `Infection saltó ${n} mutante${n === 1 ? "" : "s"} sin ejecutar${n === 1 ? "lo" : "los"}`,
    },
    verde: (n) => (n ? `En verde: los ${n} mutantes de las líneas cambiadas mueren.` : "En verde: las líneas cambiadas no dan mutantes."),
    resumen: { verde: "ok", rojo: "fallo", "sin comprobar": "aviso: sin comprobar", nada: "ok" },
    // La línea de resumen ya lleva el estado delante: no se repite.
    prefijo: /^(En verde|En rojo|Sin comprobar):\s*/,
  },
  en: {
    nada: (n) => `Mutation: nothing to mutate${n ? ` (the branch changes ${n} file${n === 1 ? "" : "s"}, none of them code)` : " (the branch changes no files)"}.`,
    sinBase: (b) => `Mutation not checked: base branch «${b}» not found (use --base <branch>).`,
    cabecera: (n, base, c) => `Mutation of what changed since ${base}: ${n} code file${n === 1 ? "" : "s"}, ${c} in parallel.`,
    soloSinMutador: (n, base) => `Mutation of what changed since ${base}: ${n} code file${n === 1 ? "" : "s"}, none with a mutator.`,
    sinMutadorFichero: (s) => `  · ${s.fichero} (${s.lenguaje}: no mutator, lines ${fmtLineas(s.lineas)})`,
    fichero: (f) => `  · ${f.fichero} (${f.herramienta}, lines ${fmtLineas(f.lineas)})${f.mutantes === undefined ? "" : `: ${f.mutantes} mutant${f.mutantes === 1 ? "" : "s"}, ${f.sobreviven} survive${f.sobreviven === 1 ? "s" : ""}`}`,
    sobreviven: (n) => `Surviving on the changed lines (${n}):`,
    fuera: (n) => `Surviving outside what changed, not counted: ${n}.`,
    desactivadas: (n) => `Mutation disabled on what changed (${n}):`,
    sinMotivoLinea: "no reason: write it next to it",
    noSeMutan: (l) => `Not mutated: ${l.map((x) => `${x.fichero} (${x.motivo})`).join(", ")}.`,
    errores: {
      sinStryker: (e) => `Stryker missing in ${e.grupo || "the root"}: npm i -D @stryker-mutator/core (and @stryker-mutator/vitest-runner with vitest).`,
      strykerFallo: (e) => `Stryker did not finish in ${e.grupo || "the root"} (do the tests pass unmutated?):\n${e.detalle ?? ""}`,
      sinMutmut: (e) => `mutmut missing in the Python of ${e.grupo || "the root"}: uv add --dev "mutmut>=3.10" (or SPECBOX_MUTMUT_PYTHON=<python with mutmut>).`,
      mutmutFallo: (e) => `mutmut did not finish in ${e.grupo || "the root"}${e.motivo ? ` (${e.motivo})` : ""} (do the tests pass unmutated? does [tool.mutmut] source_paths say where the code is?):\n${e.detalle ?? ""}`,
      informeIlegible: (e) => `The report of ${e.grupo || "the root"} cannot be read: ${e.detalle ?? ""}`,
      sinInfection: (e) => `Infection missing in ${e.grupo || "the root"}: composer require --dev infection/infection (with pcov or Xdebug for coverage; with PHP in Docker, composer install inside the container, so vendor/ ends up in the project folder).`,
      sinPhp: (e) => `PHP missing for ${e.grupo || "the root"}: install PHP or give the command that runs it in SPECBOX_PHP (e.g. SPECBOX_PHP='docker run --rm -v "$(git rev-parse --show-toplevel)":/repo -w "/repo/$(git rev-parse --show-prefix)" <image> php').`,
      sinConfigInfection: (e) => `Infection configuration missing in ${e.grupo || "the root"}: vendor/bin/infection --init, or an infection.json5 with source.directories.`,
      configInfectionIlegible: (e) => `The Infection configuration of ${e.grupo || "the root"} cannot be read: ${e.detalle ?? ""}`,
      infectionNoLoVe: (e) => `Infection does not see ${e.ficheros.join(", ")}: it only mutates what git diff gives; add it to git: git add ${e.ficheros.join(" ")}.`,
      infectionRenombrados: (e) => `Infection does not see ${e.ficheros.join(", ")} (renamed): the SPECBOX_PHP container does not get the diff.renames=false SpecBox gives it; add -e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0.`,
      infectionSinFicheros: (e) => `Infection found no changed files in ${e.grupo || "the root"} (${e.ficheros.join(", ")}): with PHP in a container, mount the repository root (git needs it).`,
      infectionFallo: (e) => `Infection did not finish in ${e.grupo || "the root"} (do the tests pass unmutated? is pcov or Xdebug there?):\n${e.detalle ?? ""}`,
      infectionRutas: (e) => `The Infection report of ${e.grupo || "the root"} has paths outside the project: ${e.detalle ?? ""}`,
      repasoFallo: (e) => `The rerun of the mutants that reached the timeout gave no report in ${e.grupo || "the root"}; they are left without a result:\n${e.detalle ?? ""}`,
    },
    repaso: (r) => `Rerun of the mutants that reached the timeout${r.grupo ? ` in ${r.grupo}` : ""} (${r.n} mutant${r.n === 1 ? "" : "s"}, with a timeout of ${r.tiempo} s; ${r.segundos.toFixed(1)} s in total):`,
    estadoRepaso: {
      muere: "dies", sobrevive: "survives", tiempo: "reaches the timeout again: dies by timeout",
      "no cuenta": "errors when running the tests: not counted", "sin resultado": "missing from the report: no result",
    },
    avisoTiempo: (r) => `SPECBOX_INFECTION_TIEMPO_REPASO=«${r.aviso}» is not a whole number of seconds above 0: the rerun uses three times the project's timeout (${r.tiempo} s).`,
    porTiempo: (n) => `Die by timeout (${n}): they reach the timeout in the rerun too and count as killed.`,
    comparacion: {
      sinAnterior: () => "Comparison with the previous run: nothing to compare (no run has been saved).",
      ilegible: (c) => `Comparison with the previous run: nothing to compare (run ${c.anterior} cannot be read: ${c.detalle}).`,
      sinIdenticos: (c) => `Comparison with the previous run: nothing to compare (no mutated file is identical to the one in run ${c.anterior}).`,
      sinIds: (c) => `Comparison with the previous run: nothing to compare (the files are identical to those in run ${c.anterior}, but no mutant has the same id: Infection computes it from the file path, which changes between the machine and a container).`,
      igual: (c) => `Same result as the previous run (${c.comparados} mutant${c.comparados === 1 ? "" : "s"} compared in identical files).`,
      cambian: (c) => `Results that change since the previous run (${c.cambian.length}; ${c.comparados} mutant${c.comparados === 1 ? "" : "s"} compared in identical files):`,
    },
    estadoPasada: { muere: "dies", sobrevive: "survives", tiempo: "dies by timeout", "no cuenta": "errors", "sin resultado": "no result", desactivado: "disabled", ausente: "not in the run" },
    pasadaGuardada: (p) => `Run saved in ${p.ruta} (the ${p.n} most recent are kept).`,
    pasadaError: (e) => `The run could not be saved: ${e}.`,
    avisoPasadas: (a) => `SPECBOX_MUTAR_PASADAS=«${a.aviso}» is not a whole number above 0: the ${a.n} most recent runs are kept.`,
    falta: {
      sinStryker: "Stryker missing", sinMutmut: "mutmut missing", sinInfection: "Infection missing", sinPhp: "PHP missing", sinConfigInfection: "Infection configuration missing",
      configInfectionIlegible: "unreadable Infection configuration", infectionNoLoVe: "Infection does not see it", infectionRenombrados: "Infection does not see it (renamed)",
    },
    pruebas: {
      cubren: (g) => `${g.grupo || "The root"}: Infection runs only the tests that go through each mutated line (--only-covering-test-cases). To run the whole test files: SPECBOX_INFECTION_FICHEROS_ENTEROS=1.`,
      ficheros: (g) => `${g.grupo || "The root"}: Infection runs the whole test files that have a test going through the mutated line (SPECBOX_INFECTION_FICHEROS_ENTEROS=1; without it, only the tests that go through the line).`,
    },
    notas: {
      laravelUnHilo: (g) => `${g.grupo || "The root"} is Laravel without LARAVEL_PARALLEL_TESTING=1: Infection runs with 1 thread, on the project's test database. With LARAVEL_PARALLEL_TESTING=1, one thread per core, each with its own database.`,
      laravelSinPasar: (g) => `${g.grupo || "The root"} is Laravel and LARAVEL_PARALLEL_TESTING=1 does not reach the SPECBOX_PHP container (add -e LARAVEL_PARALLEL_TESTING): Infection runs with 1 thread.`,
      laravelParalelo: (g) => `${g.grupo || "The root"} is Laravel with LARAVEL_PARALLEL_TESTING=1: Infection runs with ${g.hilos} threads, each testing against its own database.`,
    },
    rojo: (v) => `Red: ${v.sobreviven.length} mutant(s) survive on the changed lines${v.sinMotivo.length ? ` and ${v.sinMotivo.length} line(s) disabled without a reason` : ""}. Strengthen the tests or, if a mutant is equivalent, disable that line with its reason next to it.`,
    sinComprobar: (razones) => `Not checked: ${razones.join("; ")}; mutation is not green.`,
    razon: {
      herramienta: "a tool did not finish",
      falta: (l) => [...new Set(l)].join(", "),
      sinResultado: (n) => `${n} mutants without a result`,
      enError: (n) => `the ${n} mutants of the changed lines fail to compile or to run the tests, so none was tested`,
      sinMutador: (ls, n) => `no mutator for ${ls.join(", ")} (${n} code file${n === 1 ? "" : "s"} not tested with mutation)`,
      saltados: (n) => `Infection skipped ${n} mutant${n === 1 ? "" : "s"} without running ${n === 1 ? "it" : "them"}`,
    },
    verde: (n) => (n ? `Green: the ${n} mutants of the changed lines die.` : "Green: the changed lines give no mutants."),
    resumen: { verde: "ok", rojo: "fallo", "sin comprobar": "aviso: sin comprobar", nada: "ok" },
    prefijo: /^(Green|Red|Not checked):\s*/,
  },
};

function guardar(root, informe) {
  const carpeta = join(root, CARPETA);
  mkdirSync(carpeta, { recursive: true });
  if (!existsSync(join(carpeta, ".gitignore"))) writeFileSync(join(carpeta, ".gitignore"), "*\n");
  writeFileSync(join(root, INFORME), `${JSON.stringify(informe, null, 2)}\n`);
}

/** `specbox mutar`. Devuelve 0 (verde o nada que mutar), 1 (rojo) o 2 (sin comprobar). */
export function runMutar(
  { projectRoot, base = null, dir = null, concurrencia = null, soloLista = false, summaryFile = null, env = process.env, lang = "es" },
  { print, ejecutar = ejecutarPorDefecto, node = process.execPath, ahora = () => Date.now(), pid = process.pid } = {},
) {
  const t = TEXTOS[lang === "en" ? "en" : "es"];
  const t0 = ahora();
  const resumir = (estado, linea) => {
    if (summaryFile) writeFileSync(summaryFile, `${t.resumen[estado]}: ${linea.replace(t.prefijo, "")}\n`);
  };
  const rama = ramaBase(projectRoot, base);
  const desde = rama ? (git(projectRoot, ["merge-base", rama, "HEAD"]) ?? "").trim() : "";
  if (!desde) {
    const linea = t.sinBase(rama ?? base ?? "main");
    print(linea);
    resumir("sin comprobar", linea);
    return 2;
  }
  const cambiados = ficherosCambiados(projectRoot, rama) ?? [];
  const soloDir = dir ? posix(relative(projectRoot, dir)) || null : null;
  const plan = planDeMutacion({ root: projectRoot, desde, cambiados, soloDir });
  const n = Number(concurrencia ?? env.SPECBOX_MUTAR_CONCURRENCIA) || availableParallelism();

  // Un grupo por proyecto: package.json (Stryker), pyproject.toml o setup.cfg (mutmut), composer.json
  // (Infection). Los de Infection se preparan antes de lanzar nada, también con --list (UC-15302): lo
  // que su configuración deja fuera no se muta, y lo que falta se dice con cómo arreglarlo.
  const grupos = new Map();
  for (const f of plan.mutar) {
    const marcadores = f.herramienta === "stryker" ? ["package.json"] : f.herramienta === "infection" ? MARCADORES_INFECTION : ["pyproject.toml", "setup.cfg"];
    const g = grupoDe(projectRoot, f.fichero, marcadores);
    const clave = `${f.herramienta}\u0000${g}`;
    if (!grupos.has(clave)) grupos.set(clave, { herramienta: f.herramienta, grupo: g, ficheros: [] });
    grupos.get(clave).ficheros.push(f);
  }
  const fuera = new Set();
  for (const g of grupos.values()) {
    if (g.herramienta !== "infection") continue;
    g.prep = prepararInfection({ root: projectRoot, grupo: g.grupo, ficheros: g.ficheros, concurrencia: n, env, ejecutar, desde, git });
    for (const x of g.prep.noSeMutan ?? []) {
      fuera.add(x.fichero);
      plan.noSeMutan.push(x);
    }
    g.ficheros = g.ficheros.filter((f) => !fuera.has(f.fichero));
  }
  if (fuera.size) plan.mutar = plan.mutar.filter((f) => !fuera.has(f.fichero));
  for (const [clave, g] of grupos) if (!g.ficheros.length) grupos.delete(clave);

  const sinMutador = plan.sinMutador.map(sinMutadorInforme);
  if (!plan.mutar.length && !sinMutador.length) {
    const linea = t.nada(plan.noSeMutan.length);
    print(linea);
    if (plan.noSeMutan.length) print(t.noSeMutan(plan.noSeMutan));
    resumir("nada", linea);
    if (!soloLista) guardar(projectRoot, { version: 1, generado: new Date().toISOString(), base: rama, desde, estado: "nada", ficheros: [], noSeMutan: plan.noSeMutan, segundos: (ahora() - t0) / 1000 });
    return 0;
  }

  if (!plan.mutar.length) {
    // Solo código de lenguajes sin mutador (UC-15301): no se lanza nada y nunca es «nada que mutar».
    print(t.soloSinMutador(sinMutador.length, rama));
    for (const s of sinMutador) print(t.sinMutadorFichero(s));
    if (plan.noSeMutan.length) print(t.noSeMutan(plan.noSeMutan));
    const linea = t.sinComprobar(razonesSinComprobar({ sinMutador }, t));
    print(linea);
    resumir("sin comprobar", linea);
    if (!soloLista) {
      guardar(projectRoot, {
        version: 1, generado: new Date().toISOString(), base: rama, desde, estado: "sin comprobar", ficheros: [],
        sinMutador, noSeMutan: plan.noSeMutan, segundos: (ahora() - t0) / 1000,
      });
    }
    return 2;
  }

  const notas = (lista) => {
    for (const g of lista) {
      if (g.pruebas) print(t.pruebas[g.pruebas](g));
      if (g.nota) print(t.notas[g.nota](g));
    }
  };
  print(t.cabecera(plan.mutar.length, rama, n));
  if (soloLista) {
    const prepDe = new Map([...grupos.values()].flatMap((g) => g.ficheros.map((f) => [f.fichero, g.prep])));
    const errores = [...grupos.values()].filter((g) => g.prep?.error).map((g) => g.prep);
    for (const f of plan.mutar) {
      const prep = prepDe.get(f.fichero);
      const falta = prep?.error && (!prep.ficheros || prep.ficheros.includes(f.fichero)) ? t.falta[prep.error] : null;
      print(`${t.fichero({ ...f, lineas: rangos(f.lineas) })}${falta ? `: ${falta}` : ""}`);
    }
    for (const s of sinMutador) print(t.sinMutadorFichero(s));
    if (plan.noSeMutan.length) print(t.noSeMutan(plan.noSeMutan));
    notas([...grupos.values()].filter((g) => g.prep && !g.prep.error).map((g) => ({ grupo: g.grupo, ...g.prep })));
    for (const e of errores) print(t.errores[e.error](e));
    if (!sinMutador.length && !errores.length) return 0;
    print(t.sinComprobar(razonesSinComprobar({ sinMutador, errores }, t)));
    return 2;
  }

  mkdirSync(join(projectRoot, CARPETA), { recursive: true });
  guardar(projectRoot, { version: 1, generado: new Date().toISOString(), base: rama, desde, estado: "en curso" });
  const resultados = [];
  for (const g of grupos.values()) {
    const args = { root: projectRoot, grupo: g.grupo, ficheros: g.ficheros, concurrencia: n, env, ejecutar, node };
    let r;
    if (g.herramienta === "stryker") r = mutarConStryker(args);
    else if (g.herramienta === "infection") r = mutarConInfection({ ...args, conocidos: cambiados, desde, git, carpeta: CARPETA, prep: g.prep, ahora });
    else r = mutarConMutmut(args);
    resultados.push({ herramienta: g.herramienta, grupo: g.grupo, ...r });
  }
  const v = veredicto({ plan, resultados });
  for (const f of v.ficheros) print(t.fichero(f));
  for (const s of v.sinMutador) print(t.sinMutadorFichero(s));
  if (v.sobreviven.length) {
    print(t.sobreviven(v.sobreviven.length));
    for (const s of v.sobreviven) print(`  · ${s.fichero}:${s.linea}  ${s.que}`);
  }
  if (v.fuera.length) {
    print(t.fuera(v.fuera.length));
    for (const s of v.fuera) print(`  · ${s.fichero}:${s.linea}  ${s.que}`);
  }
  for (const r of resultados) {
    if (!r.repaso) continue;
    print(t.repaso({ ...r.repaso, grupo: r.grupo }));
    for (const x of r.repaso.repasados) print(`  · ${x.fichero}:${x.linea}  ${x.que}: ${t.estadoRepaso[x.estado] ?? x.estado}`);
    if (r.repaso.aviso) print(t.avisoTiempo(r.repaso));
  }
  if (v.porTiempo.length) {
    print(t.porTiempo(v.porTiempo.length));
    for (const s of v.porTiempo) print(`  · ${s.fichero}:${s.linea}  ${s.que}`);
  }
  if (v.desactivadas.length) {
    print(t.desactivadas(v.desactivadas.length));
    for (const d of v.desactivadas) print(`  · ${d.fichero}:${d.linea}  ${d.motivo || t.sinMotivoLinea}`);
  }
  if (plan.noSeMutan.length) print(t.noSeMutan(plan.noSeMutan));
  const gruposInforme = resultados.filter((r) => r.herramienta === "infection").map((r) => ({ herramienta: r.herramienta, grupo: r.grupo, hilos: r.hilos ?? null, nota: r.nota ?? null, pruebas: r.pruebas ?? null, repaso: r.repaso ?? null }));
  notas(gruposInforme);
  for (const e of v.errores) print(t.errores[e.error](e));

  // Una pasada que llegó a lanzar Infection se compara con la anterior y se guarda, también si acaba sin
  // comprobar (UC-15603). Guardarla no cambia el veredicto: si falla, se dice y la salida es la misma.
  const infection = resultados.filter((r) => r.herramienta === "infection" && r.lanzado);
  const mutantes = infection.length ? mutantesDeLaPasada(infection) : [];
  const comparacion = infection.length ? compararConLaAnterior({ root: projectRoot, mutantes, desde }) : null;
  if (comparacion) {
    print(t.comparacion[comparacion.estado](comparacion));
    const est = (e) => t.estadoPasada[e] ?? e;
    for (const x of comparacion.cambian) print(`  · ${x.fichero}:${x.linea}  ${x.mutador}: ${est(x.antes)} → ${est(x.ahora)}`);
  }

  const total = v.ficheros.reduce((s, f) => s + f.mutantes, 0);
  const linea = v.estado === "rojo" ? t.rojo(v) : v.estado === "sin comprobar" ? t.sinComprobar(razonesSinComprobar(v, t)) : t.verde(total);
  let informe = {
    version: 1, generado: new Date().toISOString(), base: rama, desde, estado: v.estado, concurrencia: n,
    ficheros: v.ficheros, sobreviven: v.sobreviven, fuera: v.fuera, porTiempo: v.porTiempo, desactivadas: v.desactivadas, enError: v.enError,
    sinMutador: v.sinMutador, noSeMutan: plan.noSeMutan, saltados: v.saltados, grupos: gruposInforme,
    errores: v.errores.map(({ error, grupo, motivo, detalle, ficheros }) => ({ error, grupo, motivo, detalle, ficheros })),
    comparacion, pasada: null,
    segundos: (ahora() - t0) / 1000,
  };
  if (infection.length) {
    const cuantas = cuantasPasadas(env);
    const g = guardarPasada({
      root: projectRoot, informe, mutantes, desde, informesInfection: infection.flatMap((r) => r.informes ?? []),
      ahora: ahora(), pid, commit: git(projectRoot, ["rev-parse", "--short", "HEAD"]),
    });
    if (g.error) print(t.pasadaError(g.error));
    else {
      informe = g.informe;
      podar({ root: projectRoot, n: cuantas.n, nueva: g.nombre });
      print(t.pasadaGuardada({ ruta: g.ruta, n: cuantas.n }));
    }
    if (cuantas.aviso) print(t.avisoPasadas(cuantas));
  }
  print(linea);
  resumir(v.estado, linea.split("\n")[0]);
  guardar(projectRoot, informe);
  return v.estado === "rojo" ? 1 : v.estado === "sin comprobar" ? 2 : 0;
}
