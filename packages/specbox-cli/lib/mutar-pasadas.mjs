// `specbox mutar` (US-156, UC-15603): cada pasada que lanza Infection se guarda y se compara con la anterior.
//
// - Carpeta: .quality/mutacion/pasadas/<AAAAMMDDTHHMMSS.mmmZ>-<commit corto>-<pid>/, con la hora en UTC para que el
//   nombre ordene las pasadas también con un cambio de hora. Lleva, comprimidos con gzip: informe.json.gz (el informe de
//   SpecBox), mutantes.json.gz (id, fichero, línea, mutador, estado tras el repaso y huella del fichero) y cada informe
//   de Infection de la pasada (infection-*.json.gz), tal cual llegó, también si no se puede leer. informe.json.gz va el
//   último: una pasada sin él quedó a medias.
// - Se conservan las N más recientes por nombre (SPECBOX_MUTAR_PASADAS, 5 por defecto) y la recién guardada nunca se
//   borra, aunque otra pasada a la vez escriba una más nueva.
// - La comparación empareja por id los mutantes de ficheros idénticos (misma ruta y mismo sha256 del código original):
//   Infection calcula el id con la ruta del fichero, el mutador y la posición, así que con el mismo código es el mismo
//   mutante. Con la misma base (merge-base) cuenta también los que salen en una pasada y no en la otra.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

export const PASADAS = ".quality/mutacion/pasadas";
export const POR_DEFECTO = 5;
const NOMBRE = /^\d{8}T\d{6}\.\d{3}Z-[0-9a-z-]+$/;

/** El sha256 del código de un fichero, o null si no llega. */
export const huella = (texto) => (typeof texto === "string" ? createHash("sha256").update(texto).digest("hex") : null);

/**
 * Cuántas pasadas se conservan: SPECBOX_MUTAR_PASADAS si es un entero de 1 o más; si no, 5 y el valor que no vale en
 * `aviso` (un 0 borraría la pasada recién guardada).
 */
export function cuantasPasadas(env) {
  const valor = String(env.SPECBOX_MUTAR_PASADAS ?? "").trim();
  if (!valor) return { n: POR_DEFECTO, aviso: null };
  if (/^\d+$/.test(valor) && Number(valor) >= 1) return { n: Number(valor), aviso: null };
  return { n: POR_DEFECTO, aviso: valor };
}

/** El nombre de la carpeta de una pasada: hora UTC con milisegundos, commit corto y número de proceso. */
export function nombrePasada({ ahora, commit, pid }) {
  const fecha = new Date(ahora).toISOString().replace(/[-:]/g, "");
  const c = String(commit ?? "").trim().toLowerCase().replace(/[^0-9a-z]+/g, "") || "sincommit";
  return `${fecha}-${c}-${pid}`;
}

/** Las pasadas guardadas, de la más antigua a la más reciente (por nombre). Lo que no es una pasada no cuenta. */
export function listarPasadas(root) {
  try {
    return readdirSync(join(root, PASADAS), { withFileTypes: true })
      .filter((d) => d.isDirectory() && NOMBRE.test(d.name))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

/** Los mutantes de Infection de una pasada, con el estado que les deja el repaso. */
export function mutantesDeLaPasada(resultados) {
  return resultados
    .filter((r) => r.herramienta === "infection")
    .flatMap((r) => r.mutantes ?? [])
    .map((m) => ({ id: m.id ?? null, fichero: m.fichero, linea: m.desde, mutador: m.mutador ?? null, estado: m.estado, huella: m.huella ?? null }));
}

/**
 * Guarda una pasada: { nombre, ruta, informe } (el informe con `pasada`) o { error }. Nunca lanza: guardar no puede
 * cambiar el veredicto de la mutación.
 */
export function guardarPasada({ root, informe, mutantes, desde = null, informesInfection = [], ahora = Date.now(), pid = process.pid, commit = null }) {
  try {
    const dir = join(root, PASADAS);
    mkdirSync(dir, { recursive: true });
    const base = nombrePasada({ ahora, commit, pid });
    let nombre = base;
    // Crear la carpeta sin `recursive` falla si ya existe: dos pasadas en el mismo milisegundo no se pisan.
    for (let i = 1; ; i += 1) {
      try {
        mkdirSync(join(dir, nombre));
        break;
      } catch (e) {
        if (e.code !== "EEXIST" || i > 99) throw e;
        nombre = `${base}-${i}`;
      }
    }
    const carpeta = join(dir, nombre);
    const ruta = `${PASADAS}/${nombre}`;
    const completo = { ...informe, pasada: ruta };
    const gz = (fichero, contenido) => writeFileSync(join(carpeta, fichero), gzipSync(contenido));
    gz("mutantes.json.gz", JSON.stringify({ version: 1, desde, mutantes }));
    for (const f of informesInfection) if (existsSync(f)) gz(`${basename(f)}.gz`, readFileSync(f));
    gz("informe.json.gz", `${JSON.stringify(completo, null, 2)}\n`);
    return { nombre, ruta, informe: completo };
  } catch (e) {
    return { error: e.message };
  }
}

/** Borra las pasadas que pasan de las `n` más recientes, nunca la recién guardada (`nueva`). { borradas }. */
export function podar({ root, n, nueva = null }) {
  const nombres = listarPasadas(root);
  const quedan = new Set(nombres.slice(-n));
  if (nueva) quedan.add(nueva);
  const borradas = [];
  for (const nombre of nombres) {
    if (quedan.has(nombre)) continue;
    try {
      rmSync(join(root, PASADAS, nombre), { recursive: true, force: true });
      borradas.push(nombre);
    } catch {
      // La que no se puede borrar se queda: la siguiente poda lo vuelve a intentar.
    }
  }
  return { borradas };
}

/** La pasada más reciente: { nombre, desde, mutantes } o { nada, motivo, nombre?, detalle? } si no hay o no se lee. */
export function leerAnterior({ root }) {
  const nombre = listarPasadas(root).at(-1);
  if (!nombre) return { nada: true, motivo: "sinAnterior" };
  const carpeta = join(root, PASADAS, nombre);
  try {
    if (!existsSync(join(carpeta, "informe.json.gz"))) throw new Error("quedó a medias (falta informe.json.gz)");
    const datos = JSON.parse(gunzipSync(readFileSync(join(carpeta, "mutantes.json.gz"))).toString("utf8"));
    if (!datos || !Array.isArray(datos.mutantes)) throw new Error("mutantes.json.gz no trae la lista de mutantes");
    return { nombre, desde: datos.desde ?? null, mutantes: datos.mutantes };
  } catch (e) {
    return { nada: true, motivo: "ilegible", nombre, detalle: e.code === "ENOENT" ? "falta mutantes.json.gz" : e.message };
  }
}

/**
 * Compara dos listas de mutantes. Solo cuentan los de ficheros idénticos (misma ruta y misma huella), emparejados por
 * id: { comparados, cambian, ficherosIdenticos }. Con `mismaBase`, y si algún id empareja, los de un fichero idéntico
 * que salen en una sola pasada también cambian («ausente» en la otra).
 */
export function comparar(antes, ahora, { mismaBase = false } = {}) {
  const fichero = (m) => `${m.fichero}\u0000${m.huella}`;
  const enAntes = new Set(antes.filter((m) => m.huella).map(fichero));
  const identicos = new Set(ahora.filter((m) => m.huella && enAntes.has(fichero(m))).map(fichero));
  const cuenta = (m) => m.id && m.huella && identicos.has(fichero(m));
  const porId = new Map(antes.filter(cuenta).map((m) => [m.id, m]));
  const vistos = new Set();
  const cambian = [];
  const aparecen = [];
  let comparados = 0;
  for (const m of ahora.filter(cuenta)) {
    const previo = porId.get(m.id);
    if (!previo) {
      aparecen.push({ fichero: m.fichero, linea: m.linea, mutador: m.mutador, antes: "ausente", ahora: m.estado });
      continue;
    }
    vistos.add(m.id);
    comparados += 1;
    if (previo.estado !== m.estado) cambian.push({ fichero: m.fichero, linea: m.linea, mutador: m.mutador, antes: previo.estado, ahora: m.estado });
  }
  // Sin ningún id en común, los ficheros idénticos no dicen nada: la ruta cambió (la máquina o un contenedor).
  if (mismaBase && comparados) {
    cambian.push(...aparecen);
    for (const m of porId.values()) {
      if (!vistos.has(m.id)) cambian.push({ fichero: m.fichero, linea: m.linea, mutador: m.mutador, antes: m.estado, ahora: "ausente" });
    }
  }
  cambian.sort((a, b) => a.fichero.localeCompare(b.fichero) || a.linea - b.linea || String(a.mutador).localeCompare(String(b.mutador)));
  return { comparados, cambian, ficherosIdenticos: identicos.size };
}

/**
 * La comparación de esta pasada con la anterior, para el resumen y el informe. `estado`: sinAnterior, ilegible,
 * sinIdenticos (ningún fichero idéntico), sinIds (ficheros idénticos sin ningún id en común), igual o cambian.
 */
export function compararConLaAnterior({ root, mutantes, desde = null }) {
  const anterior = leerAnterior({ root });
  if (anterior.nada) {
    return { estado: anterior.motivo, anterior: anterior.nombre ?? null, detalle: anterior.detalle ?? null, comparados: 0, cambian: [], ficherosIdenticos: 0 };
  }
  const c = comparar(anterior.mutantes, mutantes, { mismaBase: Boolean(desde) && anterior.desde === desde });
  const estado = !c.ficherosIdenticos ? "sinIdenticos" : !c.comparados ? "sinIds" : c.cambian.length ? "cambian" : "igual";
  return { estado, anterior: anterior.nombre, detalle: null, ...c };
}
