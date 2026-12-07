/**
 * UC-15401 — `specbox phpunit afectadas --uc UC-XXXXX`: durante una UC, solo las pruebas de PHPUnit que
 * le tocan. El equivalente PHP de `specbox e2e afectadas` (UC-14804).
 *
 * Elige las pruebas del grupo de la UC (`#[Group('UC-XXXXX')]` o `@group`, en el método o en la clase,
 * o con la UC en su nombre), las de un fichero de prueba cambiado y las que recorren los ficheros
 * cambiados desde la rama base. Qué recorre cada prueba sale de la cobertura XML de la última batería
 * con pcov (`--coverage-xml`, con sus `<covered by>`), la que deja el bloque `pruebas` del CI local de
 * Laravel en `coverage/infection/coverage-xml`. Las pruebas actuales y sus grupos, de
 * `phpunit --list-tests-xml`. Ante la duda elige de más, nunca de menos:
 *
 *   - sin cobertura, con la cobertura a medias (el CI local la está reescribiendo) o con un fichero
 *     cambiado que la cobertura no conoce, lanza la batería entera y dice por qué;
 *   - la documentación, las imágenes y las carpetas de configuración del repositorio no eligen nada.
 *
 * Las rutas de la cobertura y de la lista son las del contenedor si PHP va en Docker (SPECBOX_PHP): se
 * llevan al fichero del repositorio que es su sufijo más largo. La orden no rehace la cobertura.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { ramaBase } from "./e2e-afectadas.mjs";

export const COBERTURA_POR_DEFECTO = join("coverage", "infection", "coverage-xml");

const posix = (p) => p.split(sep).join("/");

const IGNORABLES = [
  /\.(md|mdx|markdown|txt|rst|adoc|png|jpe?g|gif|webp|svg|ico|pdf|mp4|mov|webm)$/i,
  /^(doc|docs|\.quality|\.github|\.claude|\.vscode|\.idea)\//,
  /(^|\/)(LICENSE|CHANGELOG|README)[^/]*$/i,
  // La caché que deja PHPUnit al lanzarse: si el proyecto no la ignora, no es un cambio de código.
  /(^|\/)\.phpunit\.(result\.)?cache(\/|$)/,
  // Pruebas de otros runners: no cambian lo que prueba PHPUnit.
  /\.(test|spec)\.[cm]?[jt]sx?$/,
  /(^|\/)test_[^/]+\.py$|_test\.(py|go)$/,
];

/** Un cambio que no puede cambiar el resultado de una prueba de PHPUnit (AC-04). */
export function ignorablePhp(rel) {
  return IGNORABLES.some((re) => re.test(rel));
}

// ── XML de PHPUnit ──────────────────────────────────────────────────────────────────────────────────

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTIDADES[e] ?? m;
  });

/** Los atributos de una etiqueta XML (`<x a="1" b="2">`). */
function atributos(etiqueta) {
  const out = {};
  for (const m of etiqueta.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = desescapar(m[2]);
  return out;
}

/** El método de un id de PHPUnit, sin el conjunto de datos: `Clase::m#cero` o `Clase::m with data set …`. */
export function claveDe(id) {
  return String(id).replace(/ with data set .*$/s, "").replace(/#.*$/s, "");
}

/**
 * Las pruebas de `phpunit --list-tests-xml`, un método por entrada (sus conjuntos de datos juntos):
 * `[{ clave, clase, metodo, ruta, grupos }]`. `ruta` es la del fichero de la clase tal como la da PHPUnit
 * (la del contenedor si PHP va en Docker).
 */
export function leerLista(xml) {
  const porClave = new Map();
  const grupos = new Map();
  for (const g of String(xml).matchAll(/<group\b([^>]*)>([\s\S]*?)<\/group>/g)) {
    const nombre = atributos(g[1]).name;
    for (const t of g[2].matchAll(/<test\b([^>]*)\/?>/g)) {
      const clave = claveDe(atributos(t[1]).id ?? "");
      if (!grupos.has(clave)) grupos.set(clave, new Set());
      grupos.get(clave).add(nombre);
    }
  }
  for (const c of String(xml).matchAll(/<testClass\b([^>]*)>([\s\S]*?)<\/testClass>/g)) {
    const clase = atributos(c[1]);
    for (const m of c[2].matchAll(/<testMethod\b([^>]*)\/?>/g)) {
      const a = atributos(m[1]);
      const clave = claveDe(a.id ?? `${clase.name}::${a.name}`);
      if (porClave.has(clave)) continue;
      porClave.set(clave, { clave, clase: clase.name, metodo: a.name, ruta: clase.file ?? null, grupos: [...(grupos.get(clave) ?? [])].sort() });
    }
  }
  return [...porClave.values()];
}

const cerrado = (texto) => /<\/phpunit>\s*$/.test(texto);

/**
 * La cobertura por prueba de `--coverage-xml`: `{ estado, ficheros: Map(ruta → Set(clave)) }`.
 * `estado`: "ok", "sin" (no hay carpeta) o "aMedias" (falta el índice, o un XML no está entero:
 * el CI local la está reescribiendo, o se cortó). Las rutas son `source` del índice más el `href`
 * de cada fichero (las del contenedor si PHP va en Docker).
 */
export function leerCobertura(dir) {
  const ficheros = new Map();
  if (!existsSync(dir)) return { estado: "sin", ficheros };
  let indice;
  try {
    indice = readFileSync(join(dir, "index.xml"), "utf8");
  } catch {
    return { estado: "aMedias", ficheros };
  }
  if (!cerrado(indice)) return { estado: "aMedias", ficheros };
  const proyecto = indice.match(/<project\b([^>]*)>/);
  const fuente = proyecto ? atributos(proyecto[1]).source : null;
  if (!fuente) return { estado: "aMedias", ficheros };
  for (const f of indice.matchAll(/<file\b([^>]*)>/g)) {
    const href = atributos(f[1]).href;
    if (!href) continue;
    let texto;
    try {
      texto = readFileSync(join(dir, href), "utf8");
    } catch {
      return { estado: "aMedias", ficheros: new Map() };
    }
    if (!cerrado(texto)) return { estado: "aMedias", ficheros: new Map() };
    const ruta = `${fuente.replace(/\/+$/, "")}/${href.replace(/\.xml$/, "")}`;
    const pruebas = new Set();
    for (const c of texto.matchAll(/<covered\b([^>]*)\/?>/g)) {
      const by = atributos(c[1]).by;
      if (by) pruebas.add(claveDe(by));
    }
    ficheros.set(ruta, pruebas);
  }
  return { estado: "ok", ficheros };
}

/** El fichero del repositorio (relativo a su raíz) de una ruta de PHPUnit: su sufijo más largo. */
export function ficheroDelRepo(ruta, ficherosRepo) {
  const r = posix(String(ruta ?? ""));
  let mejor = null;
  for (const f of ficherosRepo) {
    if ((r === f || r.endsWith(`/${f}`)) && (!mejor || f.length > mejor.length)) mejor = f;
  }
  return mejor;
}

// ── Elegir ──────────────────────────────────────────────────────────────────────────────────────────

/**
 * Qué pruebas lanzar. `pruebas` las de la lista; `cobertura` la de `leerCobertura`; `cambiados` y
 * `ficherosRepo` rutas relativas a la raíz del repositorio; `coberturaRel` la carpeta de la cobertura
 * relativa a esa raíz (sus ficheros no cuentan como cambios).
 *
 * Devuelve `{ modo: "afectadas" | "entera", motivo, elegidas: [{...prueba, fichero, porque: [...]}],
 * total, sinEfecto, fuera }`.
 */
export function elegirPruebasPhp({ pruebas, cobertura, cambiados, uc = null, ficherosRepo, coberturaRel = null }) {
  const conFichero = pruebas.map((p) => ({ ...p, fichero: p.ruta ? ficheroDelRepo(p.ruta, ficherosRepo) : null }));
  const actuales = new Map(conFichero.map((p) => [p.clave, p]));
  const elegidas = new Map();
  const elegir = (p, porque) => {
    if (!elegidas.has(p.clave)) elegidas.set(p.clave, { ...p, porque: [] });
    const e = elegidas.get(p.clave);
    if (!e.porque.includes(porque)) e.porque.push(porque);
  };
  if (uc) {
    const enNombre = [uc, uc.replace(/-/g, "_")];
    for (const p of conFichero) {
      if (p.grupos.includes(uc)) elegir(p, `grupo ${uc}`);
      else if (enNombre.some((u) => p.clave.toUpperCase().includes(u))) elegir(p, `${uc} en su nombre`);
    }
  }
  const porFichero = new Map();
  for (const p of conFichero) {
    if (!p.fichero) continue;
    if (!porFichero.has(p.fichero)) porFichero.set(p.fichero, []);
    porFichero.get(p.fichero).push(p);
  }
  const conocidos = new Map();
  if (cobertura?.estado === "ok") {
    for (const [ruta, claves] of cobertura.ficheros) {
      const f = ficheroDelRepo(ruta, ficherosRepo);
      if (!f) continue;
      if (!conocidos.has(f)) conocidos.set(f, new Set());
      for (const k of claves) conocidos.get(f).add(k);
    }
  }
  const dentroDe = (f, carpeta) => carpeta && (f === carpeta || f.startsWith(`${carpeta.replace(/\/+$/, "")}/`));
  const sinEfecto = [];
  const fuera = [];
  for (const f of cambiados) {
    if (dentroDe(f, coberturaRel)) continue;
    if (porFichero.has(f)) {
      for (const p of porFichero.get(f)) elegir(p, "cambia su fichero de prueba");
      continue;
    }
    if (ignorablePhp(f)) {
      sinEfecto.push(f);
      continue;
    }
    const suyas = [...(conocidos.get(f) ?? [])].map((k) => actuales.get(k)).filter(Boolean);
    if (suyas.length) {
      for (const p of suyas) elegir(p, `recorre ${f}`);
      continue;
    }
    fuera.push(f);
  }
  let modo = "afectadas";
  let motivo = null;
  // Sin nada que mapear (solo documentación o pruebas cambiadas), la cobertura no hace falta.
  const hayCodigo = fuera.length > 0 || cambiados.some((f) => !dentroDe(f, coberturaRel) && !porFichero.has(f) && !ignorablePhp(f));
  if (hayCodigo && cobertura?.estado === "sin") motivo = { clave: "sinCobertura" };
  else if (hayCodigo && cobertura?.estado === "aMedias") motivo = { clave: "coberturaAMedias" };
  else if (fuera.length) motivo = { clave: "fueraDeLaCobertura", ficheros: fuera };
  if (motivo) modo = "entera";
  const orden = (a, b) => (a.fichero ?? "").localeCompare(b.fichero ?? "") || a.clave.localeCompare(b.clave);
  const lista = modo === "entera" ? conFichero.map((p) => elegidas.get(p.clave) ?? { ...p, porque: [] }) : [...elegidas.values()];
  lista.sort(orden);
  return { modo, motivo, elegidas: lista, total: conFichero.length, sinEfecto: sinEfecto.sort(), fuera };
}

const escaparRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * El `--filter` de PHPUnit para lanzar justo esos métodos, con todos sus conjuntos de datos. PHPUnit lo
 * compara con `Clase::metodo` más ` with data set …` (o `#…`); anclado, para no elegir otro método que
 * empiece igual.
 */
export function filtroPhpunit(elegidas) {
  const claves = [...new Set(elegidas.map((p) => p.clave))].map(escaparRe);
  return `^(?:${claves.join("|")})(?: with data set .*|#.*)?$`;
}

// ── La orden ────────────────────────────────────────────────────────────────────────────────────────

function gitZ(cwd, args) {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.split("\0").map((s) => s.trim()).filter(Boolean) : null;
}

function gitLinea(cwd, args) {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

/**
 * Lo cambiado desde la rama base (commits de la rama, cambios sin commit y ficheros nuevos), con `-z`:
 * una ruta con tildes o espacios llega tal cual, no entre comillas con `\303`.
 */
export function cambiadosZ(root, base) {
  const desde = base ? gitLinea(root, ["merge-base", base, "HEAD"]) : null;
  if (!desde) return null;
  const diff = gitZ(root, ["diff", "-z", "--name-only", "--diff-filter=d", desde]) ?? [];
  const nuevos = gitZ(root, ["ls-files", "-z", "--others", "--exclude-standard"]) ?? [];
  return [...new Set([...diff, ...nuevos])].sort();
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

/** Cómo lanzar PHP: SPECBOX_PHP (por `sh -c`, con los argumentos intactos) o el `php` de la máquina. */
function phpDe({ dir, env, ejecutar }) {
  if (env.SPECBOX_PHP) return { cmd: "sh", prefijo: ["-c", `${env.SPECBOX_PHP} "$@"`, "sh"] };
  if (ejecutar("php", ["-v"], { cwd: dir, env, capturar: true }).code === 0) return { cmd: "php", prefijo: [] };
  return null;
}

/** `specbox phpunit afectadas`. Devuelve el código de salida (el de PHPUnit si lanza pruebas). */
export function runPhpunitAfectadas(
  { projectRoot, dir = null, uc = null, base = null, cobertura = null, soloLista = false, env = process.env },
  { print, printErr, t, ejecutar = ejecutarPorDefecto },
) {
  const proyecto = dir ?? projectRoot;
  if (!existsSync(join(proyecto, "vendor", "bin", "phpunit"))) {
    printErr(t.phpunitSinPhpunit(posix(relative(projectRoot, proyecto)) || "."));
    return 1;
  }
  const php = phpDe({ dir: proyecto, env, ejecutar });
  if (!php) {
    printErr(t.phpunitSinPhp());
    return 1;
  }
  const lanzar = (args, capturar) => ejecutar(php.cmd, [...php.prefijo, "vendor/bin/phpunit", ...args], { cwd: proyecto, env, capturar });

  // La lista, a un fichero propio de esta ejecución: dos órdenes a la vez no se pisan.
  const listaRel = posix(join(".quality", "phpunit", `lista-${process.pid}-${randomBytes(4).toString("hex")}.xml`));
  const listaAbs = join(proyecto, listaRel);
  mkdirSync(join(proyecto, ".quality", "phpunit"), { recursive: true });
  let xml = null;
  let salidaLista = "";
  try {
    const r = lanzar(["--list-tests-xml", listaRel], true);
    salidaLista = `${r.stdout}\n${r.stderr}`;
    xml = readFileSync(listaAbs, "utf8");
  } catch {
    xml = null;
  } finally {
    rmSync(listaAbs, { force: true });
  }
  const pruebas = xml ? leerLista(xml) : [];
  if (!xml || !pruebas.length) {
    printErr(t.phpunitListaFallida(salidaLista));
    return 1;
  }

  const coberturaAbs = cobertura ? resolve(cobertura) : join(proyecto, COBERTURA_POR_DEFECTO);
  const coberturaRel = posix(relative(projectRoot, coberturaAbs));
  const ficherosRepo = gitZ(projectRoot, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]) ?? [];
  const rama = ramaBase(projectRoot, base);
  const cambiados = cambiadosZ(projectRoot, rama);
  const cob = leerCobertura(coberturaAbs);
  const sel = elegirPruebasPhp({ pruebas, cobertura: cob, cambiados: cambiados ?? [], uc, ficherosRepo, coberturaRel });
  if (cambiados === null) {
    // Sin rama base no se sabe qué cambió: la batería entera.
    sel.modo = "entera";
    sel.motivo = { clave: "sinBase", base: rama ?? base ?? "main" };
  }
  print(t.phpunitAfectadas(sel, { uc, cobertura: coberturaRel }));
  if (soloLista) return 0;
  if (sel.modo === "afectadas" && !sel.elegidas.length) return 0;
  if (sel.modo === "afectadas") return lanzar(["--filter", filtroPhpunit(sel.elegidas)], false).code;
  return lanzar([], false).code;
}
