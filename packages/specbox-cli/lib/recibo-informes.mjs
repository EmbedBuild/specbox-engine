/**
 * Los resultados de cada criterio en los informes que deja el CI (UC-17403): Cucumber JSON, con @UC-XXX y @AC-NN en
 * las etiquetas, y JUnit XML, con la UC en el fichero y AC-NN en el nombre de la prueba.
 */
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";

/** Los topes del servidor (server/recibo.py). */
const MAX_ESCENARIOS = 500;
const MAX_NOMBRE = 500;

/**
 * Los informes de una pasada: los de la carpeta de estado del CI y los que casan con `globs` en la copia. Uno que
 * está en git (`enGit`) no cuenta: lo pudo escribir el agente. Devuelve [{ruta, texto}], con texto null si no se lee.
 */
export async function leerInformes({ estado, carpeta, globs, enGit, git }) {
  const delCi = readdirSync(estado, { recursive: true }).map(String)
    .filter((r) => /^cucumber.*\.json$/.test(basename(r)) || /junit.*\.xml$/.test(basename(r)))
    .map((r) => join(estado, r));
  const declarados = globs.length
    ? (await git(carpeta, "ls-files", "--others", "-z", "--", ...globs.map((g) => `:(top,glob)${g}`))).split("\0")
      .filter((r) => r && !enGit.has(r)).map((r) => join(carpeta, r))
    : [];
  return [...new Set([...delCi, ...declarados])].sort().map((ruta) => {
    try {
      return { ruta, texto: readFileSync(ruta, "utf8") };
    } catch {
      return { ruta, texto: null };
    }
  });
}

/** Si `texto` nombra ese id entero, con «-» o «_»: ni UC-501 está en UC-5010 ni AC-01 en AC-012. */
const nombra = (id) => {
  const re = new RegExp(`(?<![a-z0-9])${id.replace(/[^a-z0-9]/gi, "[-_]")}(?![a-z0-9])`, "i");
  return (texto) => re.test(texto ?? "");
};

/** Cada escenario de un Cucumber JSON: {clave, fichero, linea, nombre, resultado, acs}. */
function deCucumber(features, ucId) {
  const casos = [];
  for (const f of features) {
    let fondo = [];
    for (const el of f.elements ?? []) {
      if (el.type === "background") {
        fondo = el.steps ?? [];
        continue;
      }
      const pasos = [...fondo, ...(el.steps ?? [])].map((p) => p.result?.status);
      fondo = [];
      const etiquetas = [...(f.tags ?? []), ...(el.tags ?? [])].map((e) => e.name);
      if (!etiquetas.includes(`@${ucId}`)) continue;
      const fichero = f.uri ?? f.name ?? "";
      let resultado = "passed";
      if (pasos.some((s) => s !== "passed" && s !== "skipped")) resultado = "failed";
      else if (!pasos.length || pasos.includes("skipped")) resultado = "skipped";
      casos.push({
        clave: JSON.stringify([fichero, el.line ?? el.id]), fichero, linea: el.line ?? 0, nombre: el.name, resultado,
        cita: (ac) => etiquetas.includes(`@${ac}`),
      });
    }
  }
  return casos;
}

const ENTIDADES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
const sinEntidades = (texto) => texto.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(lt|gt|amp|quot|apos));/gi, (todo, dec, hex, nombre) => {
  if (nombre) return ENTIDADES[nombre.toLowerCase()];
  const punto = dec ? Number(dec) : parseInt(hex, 16);
  return punto <= 0x10ffff ? String.fromCodePoint(punto) : todo;
});
// Los comentarios y CDATA van delante: lo que parezca una etiqueta dentro de la salida de una prueba no lo es.
const ETIQUETA = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const atributos = (texto) => Object.fromEntries(
  [...texto.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, nombre, a, b]) => [nombre, sinEntidades(a ?? b)]),
);

/** Cada prueba de un JUnit XML, como `deCucumber`. Lanza si está a medias: le faltarían justo las que fallan. */
function deJUnit(xml, ucId) {
  const esDeLaUc = nombra(ucId);
  const casos = [];
  const suites = [];
  let caso = null;
  let hay = false;
  for (const [, cierra, etiqueta, resto, sola] of xml.matchAll(ETIQUETA)) {
    if (etiqueta === "testsuites" || etiqueta === "testsuite") {
      hay = true;
      if (cierra) suites.pop();
      else if (!sola) suites.push(atributos(resto));
    } else if (etiqueta === "testcase") {
      if (!cierra) {
        const a = atributos(resto);
        const suite = suites.at(-1) ?? {};
        const suya = [a.name, a.classname, a.file, ...suites.flatMap((s) => [s.name, s.file])].some(esDeLaUc);
        caso = {
          suya, clave: JSON.stringify([suite.name, a.classname, a.name]), fichero: a.file ?? suite.file ?? a.classname ?? suite.name ?? "",
          linea: 0, nombre: a.name, resultado: "passed", cita: (ac) => nombra(ac)(a.name),
        };
        if (suya) casos.push(caso);
      }
      if (cierra || sola) caso = null;
    } else if (caso && !cierra) {
      if (etiqueta === "failure" || etiqueta === "error") caso.resultado = "failed";
      else if (etiqueta === "skipped" && caso.resultado === "passed") caso.resultado = "skipped";
    }
  }
  if (!hay || suites.length || caso) throw new Error("JUnit a medias");
  return casos;
}

/** Los escenarios de la UC en un informe, sea del formato que sea; null si no se entiende. */
function casosDe(texto, ucId) {
  try {
    return texto.trimStart().startsWith("<") ? deJUnit(texto, ucId) : deCucumber(JSON.parse(texto), ucId);
  } catch {
    return null;
  }
}

/** El mismo escenario en varios navegadores: falla si falla en alguno; pasa si pasa en alguno; si no, saltado. */
const unir = (a, b) => ["failed", "passed", "skipped"].find((r) => r === a || r === b);
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const enOrden = (a, b) => comparar(a.fichero, b.fichero) || a.linea - b.linea || comparar(a.nombre, b.nombre) || comparar(a.clave, b.clave);

/** El nombre como lo admite el servidor: sin caracteres de control y con su largo. */
const imprimible = ({ nombre, fichero, linea }) => {
  const limpio = String(nombre ?? "").replace(/[\p{Cc}\p{Cs}]+/gu, " ").trim() || `${basename(fichero)}:${linea}`;
  return [...limpio].slice(0, MAX_NOMBRE).join("");
};

/**
 * El resultado de cada criterio, en el orden de `criterios` (los de get_uc): `failed` si falla algún escenario suyo;
 * `passed` si tiene alguno y pasan todos; si no, `no_test`. Siempre el mismo texto para los mismos resultados.
 * Devuelve {criteria, ilegibles}: `ilegibles`, las rutas de los informes que no se entienden, que no cuentan.
 */
export function resultadosDeLosCriterios({ ucId, criterios, informes }) {
  const casos = new Map();
  const ilegibles = [];
  for (const { ruta, texto } of informes) {
    const leidos = casosDe(texto, ucId);
    if (!leidos) ilegibles.push(ruta);
    for (const c of leidos ?? []) {
      const previo = casos.get(c.clave);
      casos.set(c.clave, previo ? { ...previo, resultado: unir(previo.resultado, c.resultado) } : { ...c, nombre: imprimible(c) });
    }
  }
  const todos = [...casos.values()].sort(enOrden);
  const criteria = criterios.map(({ id, text_hash }) => {
    let suyos = todos.filter((c) => c.cita(id));
    const fallan = suyos.filter((c) => c.resultado === "failed");
    const result = fallan.length ? "failed" : suyos.length && suyos.every((c) => c.resultado === "passed") ? "passed" : "no_test";
    if (suyos.length > MAX_ESCENARIOS) {
      const caben = new Set([...fallan, ...suyos.filter((c) => c.resultado !== "failed")].slice(0, MAX_ESCENARIOS));
      suyos = suyos.filter((c) => caben.has(c));
    }
    return { id, text_hash, result, scenarios: suyos.map((c) => ({ name: c.nombre, result: c.resultado })) };
  });
  return { criteria, ilegibles };
}
