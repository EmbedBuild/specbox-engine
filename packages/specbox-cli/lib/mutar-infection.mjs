// `specbox mutar` con Infection (UC-15302): muta el PHP que cambia la rama con el mismo contrato que
// Stryker y mutmut. Lo que se sabe de Infection 0.35 sale de ejecuciones reales grabadas en
// test/fixtures/mutar/infection/:
//
// - `--git-diff-lines --git-diff-base=<merge-base>`: solo los nodos que tocan una línea cambiada. Lee
//   `git diff <base> --diff-filter=AM` dentro de sus `source.directories` (no admite otro filtro con
//   --git-diff-lines): no ve los ficheros sin seguimiento (dejan la mutación «sin comprobar» con su
//   `git add`), y un fichero renombrado y editado sale como «R» y tampoco lo ve. Para ese, Infection
//   corre con `diff.renames=false` en las variables GIT_CONFIG_* (git ≥ 2.31): el fichero sale como
//   nuevo y se muta entero, y cuentan sus líneas cambiadas. Si PHP va en un contenedor que no recibe
//   esas variables, el renombrado deja la mutación «sin comprobar» con las -e que faltan.
// - El informe (`--logger-json`) trae por mutante `mutator.originalSourceCode` y `mutatedSourceCode`
//   (el fichero entero, antes y después) y un `diff` con `@@ @@` sin números: las líneas de cada
//   mutante salen de comparar los dos (prefijo y sufijo comunes). Si no se pueden sacar, el mutante
//   cuenta (Infection ya filtró por líneas cambiadas): nunca un verde por no saber dónde cae.
// - Con un MSI mínimo del proyecto que no se alcanza, Infection sale con 1 pero escribe el informe: se
//   decide por el informe y se pasa `--min-msi=0`. Sin ficheros que ver, dice «Could not find any
//   modified files» y puede escribir un informe vacío: eso es «sin comprobar», no verde.
// - PHP: `SPECBOX_PHP` (una orden de shell, p. ej. `docker run --rm -v "$PWD":/app -w /app imagen php`,
//   que se lanza con `sh -c '<SPECBOX_PHP> "$@"'` para que los argumentos lleguen intactos) o `php`.
// - Laravel: sin LARAVEL_PARALLEL_TESTING=1 (o si SPECBOX_PHP lanza un contenedor y no se la pasa),
//   1 hilo; con ella, todos: Infection da a cada hilo su TEST_TOKEN y Laravel, su base de pruebas.
// - Pruebas por mutante (UC-15601): sin opciones, Infection lanza los ficheros de prueba enteros que
//   tienen alguna prueba que pasa por la línea mutada. Con `--only-covering-test-cases` lanza solo esas
//   pruebas (con PHPUnit, por --filter): SpecBox la pasa por defecto, salvo con
//   SPECBOX_INFECTION_FICHEROS_ENTEROS=1 (o true). Un mutante sin pruebas que pasen por él sigue saliendo
//   sin cubrir (vivo): la opción solo deja de lanzar las pruebas que no pasan por la línea.
// - Repaso de los que llegan al tiempo máximo (UC-15602): Infection da por muerto un mutante que llega a su
//   `timeout` aunque ninguna prueba lo detecte, y cerca del límite eso depende de la carga de la máquina. Los
//   de las líneas cambiadas se vuelven a lanzar, solo ellos (`--id`, que se puede repetir y filtra después de
//   generar: los demás no salen en el informe), con la misma orden y 3 veces el tiempo máximo
//   (SPECBOX_INFECTION_TIEMPO_REPASO lo fija). El tiempo solo se fija en la configuración y sus rutas se leen
//   desde su carpeta: el repaso usa una copia junto a ella, con nombre único, que se borra al acabar.
// - Pasadas guardadas (UC-15603): cada mutante lleva su mutador y la huella de su fichero (sha256 de
//   `originalSourceCode`), y la pasada dice si Infection llegó a lanzarse (`lanzado`) y qué informes dejó
//   (`informes`), para guardarla y compararla con la anterior (lib/mutar-pasadas.mjs).

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { huella } from "./mutar-pasadas.mjs";

const posix = (p) => p.split(sep).join("/");

export const MARCADORES = ["composer.json"];
export const CONFIG_INFECTION = ["infection.json5", "infection.json", "infection.json5.dist", "infection.json.dist"];

// ── JSON5 tolerante ─────────────────────────────────────────────────────────────────────────────────

/**
 * Lee el JSON5 que escriben los proyectos: comentarios `//` y `/* *\/`, comas finales, claves sin
 * comillas y cadenas con comillas simples. Lanza si no se puede leer.
 */
export function leerJson5(texto) {
  const s = String(texto ?? "");
  let out = "";
  let i = 0;
  // Una coma se escribe solo si lo siguiente (sin espacios ni comentarios) no cierra.
  const cierraDespues = (j) => {
    for (;;) {
      while (j < s.length && /\s/.test(s[j])) j += 1;
      if (s.startsWith("//", j)) {
        while (j < s.length && s[j] !== "\n") j += 1;
      } else if (s.startsWith("/*", j)) {
        const fin = s.indexOf("*/", j + 2);
        j = fin === -1 ? s.length : fin + 2;
      } else {
        return s[j] === "}" || s[j] === "]";
      }
    }
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'") {
      // Se reescribe entre comillas dobles: con comillas simples, \' es una comilla y " se escapa.
      let valor = "";
      let j = i + 1;
      while (j < s.length && s[j] !== c) {
        if (s[j] === "\\" && j + 1 < s.length) {
          valor += c === "'" && s[j + 1] === "'" ? "'" : s[j] + s[j + 1];
          j += 2;
        } else {
          valor += s[j] === '"' ? '\\"' : s[j];
          j += 1;
        }
      }
      if (j >= s.length) throw new Error("cadena sin cerrar");
      out += `"${valor}"`;
      i = j + 1;
    } else if (s.startsWith("//", i)) {
      while (i < s.length && s[i] !== "\n") i += 1;
    } else if (s.startsWith("/*", i)) {
      const fin = s.indexOf("*/", i + 2);
      if (fin === -1) throw new Error("comentario sin cerrar");
      i = fin + 2;
    } else if (c === ",") {
      if (!cierraDespues(i + 1)) out += ",";
      i += 1;
    } else if (/[A-Za-z_$]/.test(c)) {
      let j = i;
      while (j < s.length && /[\w$]/.test(s[j])) j += 1;
      const palabra = s.slice(i, j);
      let k = j;
      while (k < s.length && /\s/.test(s[k])) k += 1;
      out += s[k] === ":" ? JSON.stringify(palabra) : palabra;
      i = j;
    } else {
      out += c;
      i += 1;
    }
  }
  return JSON.parse(out);
}

// ── Configuración y precondiciones ──────────────────────────────────────────────────────────────────

/** La configuración de Infection del proyecto: { fichero, datos } o { error, detalle }. */
export function configInfection(dirGrupo) {
  const fichero = CONFIG_INFECTION.find((f) => existsSync(join(dirGrupo, f)));
  if (!fichero) return { error: "sinConfigInfection" };
  try {
    const datos = leerJson5(readFileSync(join(dirGrupo, fichero), "utf8"));
    if (!datos || typeof datos !== "object") throw new Error("no es un objeto");
    // Sin carpetas que mutar, todo el PHP quedaría «fuera» y la rama, en «nada que mutar»: no vale.
    if (!Array.isArray(datos.source?.directories) || !datos.source.directories.length) throw new Error("sin source.directories");
    return { fichero, datos };
  } catch (e) {
    return { error: "configInfectionIlegible", detalle: `${fichero}: ${e.message}` };
  }
}

const limpiarDir = (d) => posix(String(d)).replace(/^\.\//, "").replace(/\/+$/, "");

/**
 * Si un fichero (relativo a la carpeta del proyecto PHP) entra en lo que muta Infection:
 * `null` si entra, o el motivo por el que no.
 */
export function fueraDeFuente(relGrupo, datos) {
  const directorios = (Array.isArray(datos?.source?.directories) ? datos.source.directories : []).map(limpiarDir);
  const excludes = Array.isArray(datos?.source?.excludes) ? datos.source.excludes.map(String) : [];
  const dentro = directorios.find((d) => d === "" || d === "." || relGrupo.startsWith(`${d}/`));
  if (dentro === undefined) return "fuera de source.directories de Infection";
  const enFuente = dentro === "" || dentro === "." ? relGrupo : relGrupo.slice(dentro.length + 1);
  for (const ex of excludes) {
    // Un patrón entre llaves o barras es una expresión regular (como en Infection); si no, una carpeta o fichero.
    const regex = /^\{(.*)\}$/.exec(ex) ?? /^\/(.*)\/[a-z]*$/.exec(ex);
    if (regex) {
      try {
        if (new RegExp(regex[1]).test(enFuente)) return "excluido en source.excludes de Infection";
      } catch {
        continue;
      }
    } else {
      const e = limpiarDir(ex);
      if (enFuente === e || enFuente.startsWith(`${e}/`)) return "excluido en source.excludes de Infection";
    }
  }
  return null;
}

/** Si el proyecto PHP es un Laravel (laravel/framework en su composer.json). */
export function esLaravel(dirGrupo) {
  try {
    const c = JSON.parse(readFileSync(join(dirGrupo, "composer.json"), "utf8"));
    return Boolean(c?.require?.["laravel/framework"] ?? c?.["require-dev"]?.["laravel/framework"]);
  } catch {
    return false;
  }
}

/**
 * Cuántos hilos y por qué. Laravel necesita una base de pruebas por hilo: solo con
 * LARAVEL_PARALLEL_TESTING=1, y si PHP va en un contenedor, pasada a él.
 */
/** Si SPECBOX_PHP lanza PHP en un contenedor: entonces una variable de entorno solo llega con su -e. */
const enContenedor = (env) => /\b(docker|podman|nerdctl)\b/.test(env.SPECBOX_PHP ?? "");

export function hilosInfection({ laravel, env, concurrencia }) {
  if (!laravel) return { hilos: concurrencia, nota: null };
  const paralelo = /^(1|true)$/i.test(String(env.LARAVEL_PARALLEL_TESTING ?? ""));
  if (!paralelo) return { hilos: 1, nota: "laravelUnHilo" };
  if (enContenedor(env) && !/LARAVEL_PARALLEL_TESTING/.test(env.SPECBOX_PHP)) return { hilos: 1, nota: "laravelSinPasar" };
  return { hilos: concurrencia, nota: "laravelParalelo" };
}

/** Las opciones de Infection que añade el proyecto en SPECBOX_INFECTION_OPCIONES, separadas por espacios. */
export const opcionesExtra = (env) => String(env.SPECBOX_INFECTION_OPCIONES ?? "").split(/\s+/).filter(Boolean);

/**
 * SPECBOX_INFECTION_OPCIONES sin la configuración (`--configuration=X`, `--configuration X`, `-c X` o `-cX`)
 * y la configuración que traía: { resto, configuracion }.
 */
export function separarConfiguracion(opciones) {
  const resto = [];
  let configuracion = null;
  for (let i = 0; i < opciones.length; i += 1) {
    const o = opciones[i];
    if (o.startsWith("--configuration=")) configuracion = o.slice("--configuration=".length);
    else if (o === "--configuration" || o === "-c") {
      if (i + 1 < opciones.length) configuracion = opciones[i + 1];
      i += 1;
    } else if (/^-c[^-]/.test(o)) configuracion = o.slice(2).replace(/^=/, "");
    else resto.push(o);
  }
  return { resto, configuracion };
}

const SOLO_LAS_QUE_CUBREN = "--only-covering-test-cases";

/**
 * Qué pruebas lanza Infection en cada mutante (UC-15601): { pruebas, opcion }. «cubren»: solo las que
 * pasan por su línea, con la opción que lo pide (ninguna si SPECBOX_INFECTION_OPCIONES ya la trae, para
 * no repetirla). «ficheros»: los ficheros de prueba enteros, solo con SPECBOX_INFECTION_FICHEROS_ENTEROS
 * a 1 o true; con 0, false o vacía sigue el modo por defecto, que no devuelva la lentitud sin querer.
 */
export function modoPruebas(env) {
  if (opcionesExtra(env).includes(SOLO_LAS_QUE_CUBREN)) return { pruebas: "cubren", opcion: [] };
  if (/^(1|true)$/i.test(String(env.SPECBOX_INFECTION_FICHEROS_ENTEROS ?? "").trim())) return { pruebas: "ficheros", opcion: [] };
  return { pruebas: "cubren", opcion: [SOLO_LAS_QUE_CUBREN] };
}

/**
 * La orden de Infection, la misma para la pasada y el repaso (UC-15602) para que no se aparten: lo cambiado
 * desde la base, el informe, los hilos, el modo de pruebas y las opciones del proyecto; el repaso cambia la
 * configuración por su copia y añade un `--id` por mutante.
 */
export function ordenInfection({ prefijo, desde, informe, dirGrupo, hilos, env, configuracion = null, ids = [] }) {
  const { resto, configuracion: delProyecto } = separarConfiguracion(opcionesExtra(env));
  const conf = configuracion ?? delProyecto;
  return [
    ...prefijo, "vendor/bin/infection",
    "--git-diff-lines", `--git-diff-base=${desde}`, `--logger-json=${posix(relative(dirGrupo, informe))}`, "--log-verbosity=all",
    `--threads=${hilos}`, "--min-msi=0", "--min-covered-msi=0", "--no-progress", "--no-interaction", ...modoPruebas(env).opcion,
    ...resto, ...(conf ? [`--configuration=${conf}`] : []), ...ids.map((id) => `--id=${id}`),
  ];
}

/** El entorno de Infection: el de la orden, con `diff.renames=false` para git (renombrados = nuevos). */
export function entornoInfection(env) {
  const n = Number(env.GIT_CONFIG_COUNT) || 0;
  return { ...env, GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: "diff.renames", [`GIT_CONFIG_VALUE_${n}`]: "false" };
}

/**
 * Lo que hace falta para lanzar Infection en un proyecto PHP, sin lanzarlo (también para --list):
 * { php: { cmd, prefijo }, config } o { error, ... } con lo que falta.
 */
export function precondiciones({ dirGrupo, env, ejecutar }) {
  if (!existsSync(join(dirGrupo, "vendor", "bin", "infection"))) return { error: "sinInfection" };
  const config = configInfection(dirGrupo);
  if (config.error) return config;
  let php;
  if (env.SPECBOX_PHP) php = { cmd: "sh", prefijo: ["-c", `${env.SPECBOX_PHP} "$@"`, "sh"] };
  else if (ejecutar("php", ["-v"], { cwd: dirGrupo, env }).code === 0) php = { cmd: "php", prefijo: [] };
  else return { error: "sinPhp" };
  return { php, config };
}

// ── El informe ──────────────────────────────────────────────────────────────────────────────────────

/** Las líneas del original que cambia un mutante (1 = primera), comparando el fichero antes y después. */
export function lineasDelMutante(original, mutado) {
  if (typeof original !== "string" || typeof mutado !== "string") return null;
  const a = original.split("\n");
  const b = mutado.split("\n");
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p += 1;
  if (p === a.length && p === b.length) return null;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s += 1;
  const desde = p + 1;
  const hasta = a.length - s;
  // Solo añade líneas: las de alrededor del punto donde las añade.
  if (hasta < desde) return [Math.max(1, p), Math.min(a.length, p + 1)];
  return [desde, hasta];
}

const ESTADO_INFECTION = {
  // Llegar al tiempo máximo no es que una prueba lo detecte: «tiempo» hasta que lo aclare el repaso (UC-15602).
  killed: "muere", killedByStaticAnalysis: "muere", timeouted: "tiempo",
  escaped: "sobrevive", uncovered: "sobrevive",
  errored: "no cuenta", syntaxErrors: "no cuenta",
  ignored: "desactivado",
};

/** El fichero del plan (relativo a la raíz) de una ruta del informe, también si es del contenedor. */
export function ficheroDeRuta(ruta, { root, dirGrupo, ficheros }) {
  const r = posix(String(ruta ?? ""));
  let mejor = null;
  for (const f of ficheros) {
    for (const forma of [posix(relative(dirGrupo, join(root, f))), f]) {
      if ((r === forma || r.endsWith(`/${forma}`)) && (!mejor || forma.length > mejor.largo)) mejor = { fichero: f, largo: forma.length };
    }
  }
  return mejor?.fichero ?? null;
}

/**
 * Los mutantes del informe de Infection con su fichero (relativo a la raíz), sus líneas y su estado.
 * `conocidos`: los ficheros cambiados del proyecto PHP; un mutante de uno que no se muta (fuera de
 * --dir, o que no es código) se deja aparte, y uno de una ruta desconocida es un error.
 */
export function leerInforme(datos, { root, dirGrupo, planificados, conocidos }) {
  const mutantes = [];
  const desconocidas = new Set();
  let ajenos = 0;
  for (const [clave, lista] of Object.entries(datos ?? {})) {
    if (clave === "stats" || !Array.isArray(lista)) continue;
    for (const m of lista) {
      const mut = m?.mutator ?? {};
      const fichero = ficheroDeRuta(mut.originalFilePath, { root, dirGrupo, ficheros: planificados });
      if (!fichero) {
        if (ficheroDeRuta(mut.originalFilePath, { root, dirGrupo, ficheros: conocidos })) ajenos += 1;
        else desconocidas.add(String(mut.originalFilePath ?? "?"));
        continue;
      }
      const lineas = lineasDelMutante(mut.originalSourceCode, mut.mutatedSourceCode);
      const inicio = Number(mut.originalStartLine) || 0;
      const nuevo = String(m?.diff ?? "").split("\n").find((l) => l.startsWith("+") && !l.startsWith("+++"));
      mutantes.push({
        id: m?.id ? String(m.id) : null, fichero, herramienta: "infection",
        desde: lineas ? lineas[0] : inicio, hasta: lineas ? lineas[1] : inicio,
        // Sin sus líneas, el mutante cuenta: Infection ya lo eligió por tocar una línea cambiada.
        siempre: !lineas,
        estado: ESTADO_INFECTION[clave] ?? "sin resultado",
        que: `${mut.mutatorName ?? "?"}${nuevo ? ` → ${nuevo.slice(1).trim()}` : ""}`,
        // Para comparar pasadas (UC-15603): solo se empareja el mismo mutante del mismo código.
        mutador: mut.mutatorName ?? "?",
        huella: huella(mut.originalSourceCode),
      });
    }
  }
  return { mutantes, saltados: Number(datos?.stats?.skippedCount) || 0, ajenos, desconocidas: [...desconocidas] };
}

const cola = (texto, n = 30) => String(texto ?? "").trim().split("\n").slice(-n).join("\n");

const lista = (texto) => new Set(String(texto ?? "").split("\n").map((s) => s.trim()).filter(Boolean));

/**
 * Todo lo que se comprueba antes de lanzar Infection, sin lanzarlo (también para --list):
 * { pre, dentro, noSeMutan, hilos, nota } o { error, grupo, ficheros, noSeMutan }.
 */
export function prepararInfection({ root, grupo, ficheros, concurrencia, env, ejecutar, desde, git }) {
  const dirGrupo = join(root, grupo);
  const pre = precondiciones({ dirGrupo, env, ejecutar });
  if (pre.error) return { ...pre, grupo, ficheros: ficheros.map((f) => f.fichero), noSeMutan: [] };

  // Lo que queda fuera de lo que muta el proyecto no se muta (ni cuenta).
  const noSeMutan = [];
  const dentro = [];
  for (const f of ficheros) {
    const motivo = fueraDeFuente(posix(relative(dirGrupo, join(root, f.fichero))), pre.config.datos);
    if (motivo) noSeMutan.push({ fichero: f.fichero, motivo });
    else dentro.push(f);
  }

  // Infection no ve lo que su `git diff --diff-filter=AM` no da: los nuevos sin añadir a git. Los
  // renombrados los ve como nuevos con diff.renames=false (entornoInfection), si le llega.
  const vistos = lista(git(root, ["diff", "--name-only", "--no-renames", "--diff-filter=AM", desde]));
  const noLosVe = dentro.filter((f) => !vistos.has(f.fichero));
  if (noLosVe.length) return { error: "infectionNoLoVe", grupo, ficheros: noLosVe.map((f) => f.fichero), nuevos: noLosVe.map((f) => f.fichero), noSeMutan };
  const renombrados = lista(git(root, ["diff", "--name-only", "--diff-filter=R", desde]));
  const sinVer = dentro.filter((f) => renombrados.has(f.fichero));
  if (sinVer.length && enContenedor(env) && !/GIT_CONFIG_COUNT/.test(env.SPECBOX_PHP)) {
    return { error: "infectionRenombrados", grupo, ficheros: sinVer.map((f) => f.fichero), noSeMutan };
  }
  const { hilos, nota } = hilosInfection({ laravel: esLaravel(dirGrupo), env, concurrencia });
  return { pre, dentro, noSeMutan, hilos, nota, pruebas: modoPruebas(env).pruebas };
}

// ── El repaso de los que llegan al tiempo máximo (UC-15602) ─────────────────────────────────────────

/**
 * Si un mutante toca una línea cambiada (`lineas`: las del fichero). La regla del veredicto, también para
 * elegir qué se repasa: un mutante de Infection cuyas líneas no se pueden sacar cuenta (UC-15302).
 */
export function tocaLoCambiado(m, lineas) {
  if (!lineas) return false;
  if (m.siempre) return true;
  for (let l = m.desde; l <= Math.max(m.desde, m.hasta); l += 1) if (lineas.has(l)) return true;
  return false;
}

/**
 * El tiempo máximo del repaso: SPECBOX_INFECTION_TIEMPO_REPASO si es un entero de 1 o más; si no, 3 veces el
 * `timeout` de la configuración (10 s, el de Infection, si no lo fija). Un valor que no vale usa el triple y
 * lo devuelve en `aviso`: un 0 haría que todo llegara al tiempo máximo.
 */
export function tiempoDelRepaso(env, timeout) {
  const base = Number(timeout) > 0 ? Number(timeout) : 10;
  const triple = Math.round(base * 3 * 1000) / 1000;
  const valor = String(env.SPECBOX_INFECTION_TIEMPO_REPASO ?? "").trim();
  if (!valor) return { segundos: triple, base, aviso: null };
  if (/^\d+$/.test(valor) && Number(valor) >= 1) return { segundos: Number(valor), base, aviso: null };
  return { segundos: triple, base, aviso: valor };
}

/**
 * La configuración que usa la pasada: la de `--configuration` si SPECBOX_INFECTION_OPCIONES la trae (leída
 * desde la carpeta del proyecto; si no se puede leer, error, nunca la del proyecto en su lugar), o la del
 * proyecto. { ruta, datos } o { error }.
 */
export function configDeLaPasada({ dirGrupo, pre, env }) {
  const { configuracion } = separarConfiguracion(opcionesExtra(env));
  if (!configuracion) return { ruta: join(dirGrupo, pre.config.fichero), datos: pre.config.datos };
  const ruta = resolve(dirGrupo, configuracion);
  try {
    const datos = leerJson5(readFileSync(ruta, "utf8"));
    if (!datos || typeof datos !== "object") throw new Error("no es un objeto");
    return { ruta, datos };
  } catch (e) {
    return { error: `${configuracion}: ${e.message}` };
  }
}

const COPIA_REPASO = /^infection\.specbox-repaso-(\d+)-\d+\.json5$/;

const procesoVivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

/** Borra las copias de configuración que dejó un repaso cortado (las de un proceso que ya no existe). */
export function limpiarCopiasRepaso(dir) {
  let nombres = [];
  try {
    nombres = readdirSync(dir);
  } catch {
    return [];
  }
  const borradas = [];
  for (const n of nombres) {
    const m = COPIA_REPASO.exec(n);
    if (m && !procesoVivo(Number(m[1]))) {
      rmSync(join(dir, n), { force: true });
      borradas.push(n);
    }
  }
  return borradas;
}

/**
 * Repasa los mutantes de las líneas cambiadas que llegaron al tiempo máximo: los vuelve a lanzar por su id,
 * con la misma orden y una copia de la configuración con más tiempo. Cambia su estado en `mutantes`
 * (muere, sobrevive, «tiempo» si vuelve a llegar al límite, «no cuenta» si da error, «sin resultado» si no
 * vuelve) y devuelve { repaso } o { repaso, error: "repasoFallo", detalle }; null si no hay nada que repasar.
 */
function repasar({ mutantes, dentro, conf, pre, root, dirGrupo, carpeta, slug, desde, hilos, env, ejecutar, ahora }) {
  const lineas = new Map(dentro.map((f) => [f.fichero, new Set(f.lineas)]));
  const dudosos = mutantes.filter((m) => m.estado === "tiempo" && m.id && tocaLoCambiado(m, lineas.get(m.fichero)));
  if (!dudosos.length) return null;
  const fallo = (detalle, repaso) => {
    for (const m of dudosos) m.estado = "sin resultado";
    repaso.repasados = dudosos.map((m) => ({ fichero: m.fichero, linea: m.desde, que: m.que, estado: m.estado }));
    return { repaso, error: "repasoFallo", detalle };
  };
  const tiempo = tiempoDelRepaso(env, conf.datos?.timeout);
  const repaso = { n: dudosos.length, tiempo: tiempo.segundos, base: tiempo.base, aviso: tiempo.aviso, segundos: 0, repasados: [] };
  if (conf.error) return fallo(`No se puede leer la configuración de la pasada: ${conf.error}`, repaso);

  // La copia va junto a la configuración: Infection lee sus rutas desde su carpeta. Sin `logs`, para que el
  // repaso no pise los informes del proyecto con solo los mutantes repasados.
  const { logs: _logs, ...datos } = conf.datos;
  const copia = join(dirname(conf.ruta), `infection.specbox-repaso-${process.pid}-${Date.now()}.json5`);
  const informe = join(root, carpeta, `infection-${slug}-repaso.json`);
  rmSync(informe, { force: true });
  const args = ordenInfection({
    prefijo: pre.php.prefijo, desde, informe, dirGrupo, hilos: Math.max(1, Math.min(hilos, dudosos.length)), env,
    configuracion: posix(relative(dirGrupo, copia)), ids: dudosos.map((m) => m.id),
  });
  const t0 = ahora();
  let r;
  try {
    writeFileSync(copia, `${JSON.stringify({ ...datos, timeout: tiempo.segundos }, null, 4)}\n`);
    r = ejecutar(pre.php.cmd, args, { cwd: dirGrupo, env: entornoInfection(env) });
  } finally {
    rmSync(copia, { force: true });
  }
  repaso.segundos = (ahora() - t0) / 1000;
  const salida = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  if (!existsSync(informe)) return fallo(cola(`${salida}${r.error ? `\n${r.error.message}` : ""}`), repaso);
  let datosRepaso;
  try {
    datosRepaso = JSON.parse(readFileSync(informe, "utf8"));
  } catch (e) {
    return fallo(`informe del repaso ilegible: ${e.message}`, repaso);
  }
  // Del informe del repaso solo cuenta el estado de cada id: sus totales no deciden nada.
  const porId = new Map();
  for (const [clave, listaRepaso] of Object.entries(datosRepaso ?? {})) {
    if (clave === "stats" || !Array.isArray(listaRepaso)) continue;
    for (const m of listaRepaso) if (m?.id) porId.set(String(m.id), ESTADO_INFECTION[clave] ?? "sin resultado");
  }
  for (const m of dudosos) {
    m.estado = porId.get(m.id) ?? "sin resultado";
    m.repasado = true;
    repaso.repasados.push({ fichero: m.fichero, linea: m.desde, que: m.que, estado: m.estado });
  }
  return { repaso };
}

/**
 * Infection en un proyecto PHP: { mutantes, mutados, saltados, hilos, nota, noSeMutan } o { error }.
 * `ficheros`: los del plan de este proyecto; `conocidos`: todos sus ficheros cambiados; `prep`: lo que
 * ya devolvió prepararInfection (si no, se prepara aquí).
 */
export function mutarConInfection({ root, grupo, ficheros, conocidos, concurrencia, env, ejecutar, desde, git, carpeta, prep: preparado = null, ahora = () => Date.now() }) {
  const dirGrupo = join(root, grupo);
  const prep = preparado ?? prepararInfection({ root, grupo, ficheros, concurrencia, env, ejecutar, desde, git });
  if (prep.error) return prep;
  const { pre, dentro, noSeMutan, hilos, nota } = prep;
  if (!dentro.length) return { mutantes: [], mutados: [], saltados: 0, noSeMutan, grupo, hilos, nota };
  const slug = grupo ? grupo.replace(/[^a-zA-Z0-9]+/g, "-") : "raiz";
  // Relativo a la carpeta del proyecto PHP: con PHP en un contenedor que monta la raíz del repositorio,
  // la ruta sigue valiendo dentro.
  const informe = join(root, carpeta, `infection-${slug}.json`);
  const informeRepaso = join(root, carpeta, `infection-${slug}-repaso.json`);
  mkdirSync(join(root, carpeta), { recursive: true });
  // El informe del repaso de una pasada anterior tampoco vale para esta (UC-15602), ni las copias de su
  // configuración que dejó un repaso cortado.
  rmSync(informe, { force: true });
  rmSync(informeRepaso, { force: true });
  const conf = configDeLaPasada({ dirGrupo, pre, env });
  limpiarCopiasRepaso(conf.ruta ? dirname(conf.ruta) : dirGrupo);
  const args = ordenInfection({ prefijo: pre.php.prefijo, desde, informe, dirGrupo, hilos, env });
  const r = ejecutar(pre.php.cmd, args, { cwd: dirGrupo, env: entornoInfection(env) });
  const salida = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  // Desde aquí Infection se ha lanzado: la pasada se guarda aunque acabe sin comprobar (UC-15603).
  const base = { grupo, hilos, nota, noSeMutan, pruebas: modoPruebas(env).pruebas, lanzado: true, informes: [informe, informeRepaso] };
  // Sin ficheros que ver Infection termina bien y puede dejar un informe vacío: no es un verde.
  if (/Could not find any modified files/i.test(salida)) return { ...base, error: "infectionSinFicheros", ficheros: dentro.map((f) => f.fichero) };
  // El informe decide, no el código de salida: con un MSI mínimo que no llega, sale con 1 y lo escribe.
  if (!existsSync(informe)) return { ...base, error: "infectionFallo", detalle: cola(`${salida}${r.error ? `\n${r.error.message}` : ""}`) };
  let datos;
  try {
    datos = JSON.parse(readFileSync(informe, "utf8"));
  } catch (e) {
    return { ...base, error: "informeIlegible", detalle: e.message };
  }
  const leido = leerInforme(datos, {
    root, dirGrupo, planificados: dentro.map((f) => f.fichero), conocidos: conocidos.filter((c) => c === grupo || !grupo || c.startsWith(`${grupo}/`)),
  });
  if (leido.desconocidas.length) return { ...base, error: "infectionRutas", detalle: leido.desconocidas.slice(0, 10).join(", ") };
  const hecho = { ...base, mutantes: leido.mutantes, mutados: dentro.map((f) => f.fichero), saltados: leido.saltados, ajenos: leido.ajenos };
  // Si el repaso falla, los mutantes de la pasada se quedan: un vivo de verdad sigue dejando rojo.
  const repaso = repasar({ mutantes: leido.mutantes, dentro, conf, pre, root, dirGrupo, carpeta, slug, desde, hilos, env, ejecutar, ahora });
  return repaso ? { ...hecho, ...repaso } : hecho;
}
