/**
 * UC-14804 — `specbox e2e afectadas --uc UC-XXXXX`: durante una UC, solo las pruebas e2e que le tocan.
 *
 * Elige las pruebas etiquetadas con la UC (`@UC-XXXXX` en sus etiquetas o en su título) y las que
 * recorren los ficheros cambiados desde la rama base. Qué recorre cada prueba sale del mapa de la
 * última batería entera (`.quality/e2e/mapa.json`): la cobertura JS de cada prueba en Chromium, que
 * deja el fixture de `e2e/specbox/datos-propios.mjs`. Ante la duda elige de más, nunca de menos:
 *
 *   - sin mapa, o con un fichero cambiado que el mapa no conoce, lanza la batería entera, dice por
 *     qué y al terminar guarda el mapa nuevo;
 *   - un fichero de prueba cambiado elige sus pruebas (un `.feature`, las que genera);
 *   - la documentación, las imágenes, `.quality/`, `.github/`, `.claude/` y las pruebas de otros
 *     runners no eligen nada.
 *
 * Antes de empezar enseña la lista elegida (con `--listar`, solo la enseña).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { detectE2eDir } from "./e2e.mjs";

export const MAPA = join(".quality", "e2e", "mapa.json");

const posix = (p) => p.split(sep).join("/");

const IGNORABLES = [
  /\.(md|mdx|markdown|txt|rst|adoc|png|jpe?g|gif|webp|ico|pdf|mp4|mov|webm)$/i,
  /^(doc|docs|\.quality|\.github|\.claude|\.vscode|\.idea)\//,
  /(^|\/)(tests?|__tests__)\//,
  /\.(test|spec)\.[cm]?[jt]sx?$/,
  /(^|\/)test_[^/]+\.py$|_test\.(py|go)$/,
  /(^|\/)(LICENSE|CHANGELOG|README)[^/]*$/i,
];

/** Un cambio que no puede cambiar lo que ve la e2e: no elige pruebas ni lanza la batería entera. */
export function ignorable(rel) {
  return IGNORABLES.some((re) => re.test(rel));
}

/** Las pruebas de `playwright test --list --reporter=json`, con su fichero relativo a la app. */
export function aplanarLista(json, app) {
  const raiz = json?.config?.rootDir ?? app;
  const out = [];
  const visitar = (suite, titulos) => {
    for (const spec of suite.specs ?? []) {
      const fichero = posix(relative(app, resolve(raiz, spec.file ?? suite.file ?? "")));
      const etiquetas = (spec.tags ?? []).map((t) => (String(t).startsWith("@") ? String(t) : `@${t}`));
      out.push({ fichero, linea: spec.line, titulo: [...titulos, spec.title].join(" › "), etiquetas });
    }
    for (const hija of suite.suites ?? []) visitar(hija, [...titulos, hija.title]);
  };
  for (const suite of json?.suites ?? []) visitar(suite, []);
  const vistas = new Set();
  return out.filter((p) => {
    const k = `${p.fichero}\n${p.linea}\n${p.titulo}`;
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

const clave = (p) => `${p.fichero}\n${p.titulo}`;

/**
 * Qué pruebas lanzar. `pruebas` las de la lista; `mapa` el de la última batería entera (o null);
 * `cambiados` las rutas cambiadas relativas a la raíz del repo; `appRel` la carpeta de la app
 * (la del playwright.config) relativa a esa raíz.
 *
 * Devuelve `{ modo: "afectadas" | "entera", motivo, elegidas: [{...prueba, porque: [...]}],
 * sinEfecto, fuera }`.
 */
export function elegirPruebas({ pruebas, mapa, cambiados, uc, appRel = "" }) {
  const enRepo = (f) => (appRel ? `${appRel}/${f}` : f);
  const elegidas = new Map();
  const elegir = (p, porque) => {
    const k = clave(p);
    if (!elegidas.has(k)) elegidas.set(k, { ...p, porque: [] });
    const e = elegidas.get(k);
    if (!e.porque.includes(porque)) e.porque.push(porque);
  };
  if (uc) {
    const marca = `@${uc}`;
    for (const p of pruebas) if (p.etiquetas?.includes(marca) || p.titulo.includes(marca)) elegir(p, `etiqueta ${marca}`);
  }
  const porFichero = new Map();
  for (const p of pruebas) {
    const f = enRepo(p.fichero);
    if (!porFichero.has(f)) porFichero.set(f, []);
    porFichero.get(f).push(p);
  }
  const actuales = new Map(pruebas.map((p) => [clave(p), p]));
  const conocidos = new Map();
  const mapaValido = mapa && Array.isArray(mapa.pruebas) && (mapa.app ?? "") === appRel;
  if (mapaValido) {
    for (const m of mapa.pruebas) {
      for (const a of m.archivos ?? []) {
        if (!conocidos.has(a)) conocidos.set(a, []);
        conocidos.get(a).push(clave(m));
      }
    }
  }
  const sinEfecto = [];
  const fuera = [];
  for (const f of cambiados) {
    if (porFichero.has(f)) {
      for (const p of porFichero.get(f)) elegir(p, "cambia su fichero de prueba");
      continue;
    }
    if (f.endsWith(".feature")) {
      const generadas = pruebas.filter((p) => basename(p.fichero).startsWith(`${basename(f)}.`));
      for (const p of generadas) elegir(p, "cambia su .feature");
      if (generadas.length) continue;
    }
    if (ignorable(f)) {
      sinEfecto.push(f);
      continue;
    }
    if (mapaValido && conocidos.has(f)) {
      const suyas = conocidos.get(f).map((k) => actuales.get(k)).filter(Boolean);
      if (suyas.length) {
        for (const p of suyas) elegir(p, `recorre ${f}`);
        continue;
      }
    }
    fuera.push(f);
  }
  let modo = "afectadas";
  let motivo = null;
  if (!mapa) {
    modo = "entera";
    motivo = { clave: "sinMapa" };
  } else if (!mapaValido) {
    modo = "entera";
    motivo = { clave: "mapaDeOtraApp", app: mapa.app ?? "" };
  } else if (fuera.length) {
    modo = "entera";
    motivo = { clave: "fueraDelMapa", ficheros: fuera };
  }
  const lista = modo === "entera" ? pruebas.map((p) => elegidas.get(clave(p)) ?? { ...p, porque: [] }) : [...elegidas.values()];
  lista.sort((a, b) => a.fichero.localeCompare(b.fichero) || a.linea - b.linea);
  return { modo, motivo, elegidas: lista, total: pruebas.length, sinEfecto, fuera };
}

const escaparRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Los filtros de `playwright test` para lanzar justo esas pruebas (fichero:línea). */
export function filtrosDe(elegidas) {
  return [...new Set(elegidas.map((p) => `${escaparRe(p.fichero)}:${p.linea}`))];
}

/** Une las partes que deja el fixture en un mapa. */
export function unirMapa(partes, { app = "", commit = null, ahora = () => new Date().toISOString() } = {}) {
  const porClave = new Map();
  for (const p of partes) {
    if (!p?.fichero || !p?.titulo) continue;
    const k = clave(p);
    const previo = porClave.get(k);
    const archivos = new Set([...(previo?.archivos ?? []), ...(p.archivos ?? [])]);
    porClave.set(k, { fichero: p.fichero, titulo: p.titulo, archivos: [...archivos].sort() });
  }
  const pruebas = [...porClave.values()].sort((a, b) => a.fichero.localeCompare(b.fichero) || a.titulo.localeCompare(b.titulo));
  return { version: 1, generado: ahora(), commit, app, pruebas };
}

function git(cwd, args) {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** La rama base: la dada, o origin/main, o main, o master. */
export function ramaBase(root, dada) {
  if (dada) return dada;
  for (const b of ["origin/main", "main", "origin/master", "master"]) if (git(root, ["rev-parse", "--verify", "-q", b])) return b;
  return null;
}

/** Lo cambiado desde la rama base: commits de la rama, cambios sin commit y ficheros nuevos. */
export function ficherosCambiados(root, base) {
  const desde = base ? git(root, ["merge-base", base, "HEAD"]) : null;
  if (!desde) return null;
  const lineas = [git(root, ["diff", "--name-only", "--diff-filter=d", desde]), git(root, ["ls-files", "--others", "--exclude-standard"])];
  return [...new Set(lineas.filter(Boolean).flatMap((s) => s.split("\n")).map((s) => s.trim()).filter(Boolean))].sort();
}

function ejecutarPorDefecto(cmd, args, { cwd, env, capturar }) {
  const r = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: capturar ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** El CLI de Playwright del proyecto (el de @playwright/test que resuelve su app). */
export function cliDePlaywright(app) {
  try {
    return createRequire(join(app, "specbox-e2e.cjs")).resolve("@playwright/test/cli");
  } catch {
    return null;
  }
}

/** `specbox e2e afectadas`. Devuelve el código de salida (el de Playwright si lanza pruebas). */
export function runAfectadas({ projectRoot, app = null, uc = null, base = null, soloLista = false, env = process.env }, { print, printErr, t, ejecutar = ejecutarPorDefecto, node = process.execPath }) {
  const sensores = app ? null : detectE2eDir(projectRoot);
  const appDir = app ?? (sensores ? dirname(dirname(sensores)) : null);
  if (!appDir) {
    printErr(t.e2eNoBrowser(projectRoot));
    return 1;
  }
  const cli = cliDePlaywright(appDir);
  if (!cli) {
    printErr(t.e2eSinPlaywright(appDir));
    return 1;
  }
  const appRel = posix(relative(projectRoot, appDir));
  const lista = ejecutar(node, [cli, "test", "--list", "--reporter=json"], { cwd: appDir, env, capturar: true });
  let json = null;
  try {
    json = JSON.parse(lista.stdout.slice(lista.stdout.indexOf("{")));
  } catch {
    json = null;
  }
  if (!json) {
    printErr(t.e2eListaFallida(lista.stderr || lista.stdout));
    return 1;
  }
  const pruebas = aplanarLista(json, appDir);
  const rutaMapa = join(projectRoot, MAPA);
  let mapa = null;
  try {
    mapa = JSON.parse(readFileSync(rutaMapa, "utf8"));
  } catch {
    mapa = null;
  }
  const rama = ramaBase(projectRoot, base);
  const cambiados = ficherosCambiados(projectRoot, rama);
  let sel;
  if (cambiados === null) {
    sel = elegirPruebas({ pruebas, mapa: null, cambiados: [], uc, appRel });
    sel.motivo = { clave: "sinBase", base: rama ?? base ?? "main" };
  } else {
    sel = elegirPruebas({ pruebas, mapa, cambiados, uc, appRel });
  }
  print(t.e2eAfectadas(sel, { uc, mapa: posix(MAPA) }));
  if (soloLista) return 0;
  if (sel.modo === "afectadas" && !sel.elegidas.length) return 0;
  if (sel.modo === "afectadas") {
    return ejecutar(node, [cli, "test", ...filtrosDe(sel.elegidas)], { cwd: appDir, env, capturar: false }).code;
  }
  const partes = mkdtempSync(join(tmpdir(), "specbox-mapa-"));
  try {
    const r = ejecutar(node, [cli, "test"], { cwd: appDir, env: { ...env, SPECBOX_E2E_MAPA: partes }, capturar: false });
    const leidas = readdirSync(partes)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        try {
          return JSON.parse(readFileSync(join(partes, f), "utf8"));
        } catch {
          return null;
        }
      });
    const nuevo = unirMapa(leidas, { app: appRel, commit: git(projectRoot, ["rev-parse", "HEAD"]) });
    mkdirSync(dirname(rutaMapa), { recursive: true });
    writeFileSync(rutaMapa, `${JSON.stringify(nuevo, null, 2)}\n`);
    print(t.e2eMapaGuardado(nuevo, posix(MAPA)));
    return r.code;
  } finally {
    rmSync(partes, { recursive: true, force: true });
  }
}
