/**
 * La copia limpia en la que `specbox recibo` repite el CI (UC-17403): un repositorio nuevo con el commit y las ramas
 * remotas, los de al lado en su sitio y nada de la carpeta de trabajo. Sin llamadas a la red.
 */
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { setTimeout as pausa } from "node:timers/promises";
import { promisify } from "node:util";

const ejecutar = promisify(execFile);
const PREFIJO = "specbox-recibo-";

/**
 * El entorno sin lo que apuntaría a otro repositorio u otro CI: lo hereda quien lanza la orden desde uno de ellos. Con
 * `CLAUDE_PROJECT_DIR`, los hooks que prueba el CI de la copia escribirían en la carpeta de trabajo.
 */
export function entornoLimpio(env) {
  const limpio = { ...env };
  for (const v of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "CI_LOCAL_LOGS", "CLAUDE_PROJECT_DIR"]) delete limpio[v];
  return limpio;
}

/** `git(carpeta, ...args)` en ese entorno: devuelve la salida sin el salto final, o lanza. `signal` lo para. */
export const crearGit = (env, signal) => async (carpeta, ...args) =>
  (await ejecutar("git", ["--no-optional-locks", "-C", carpeta, ...args], { env, signal, maxBuffer: 256 * 1024 * 1024 })).stdout.replace(/\n$/, "");

export const temporal = (env) => env.TMPDIR || tmpdir();
/** La carpeta común de los CI locales, como `_ci_base` en scripts/ci-local/lib.sh. */
export const baseDelCi = (env) => env.CI_LOCAL_BASE || join(temporal(env), "ci-local");

export function vivo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

function leerInicio(estado) {
  try {
    return JSON.parse(readFileSync(join(estado, "inicio.json"), "utf8")) ?? {};
  } catch {
    return {};
  }
}

/** Otro CI de este equipo que usa Docker y sigue en marcha, o undefined. */
export function ciConDocker(base) {
  if (!existsSync(base)) return undefined;
  return readdirSync(base).map((d) => join(base, d)).filter((d) => !existsSync(join(d, "fin"))).map(leerInicio)
    .find((i) => i.docker?.length && vivo(i.pid));
}

/** Copia un repositorio en su commit y su rama. La URL va tal cual está escrita: un `insteadOf` es de esta máquina. */
async function copiar(git, { raiz, commit, rama, url }, destino) {
  mkdirSync(destino, { recursive: true });
  await git(destino, "init", "-q", "--template=");
  await git(destino, "fetch", "-q", "--no-tags", raiz, commit, "+refs/remotes/origin/*:refs/remotes/origin/*");
  if (url) await git(destino, "remote", "add", "origin", url);
  await git(destino, "checkout", "-q", "-B", rama || "recibo", commit);
}

const ancestroComun = (rutas) => rutas.reduce((a, b) => {
  while (b !== a && !b.startsWith(a.endsWith(sep) ? a : a + sep)) a = dirname(a);
  return a;
});

/**
 * Hace la copia, llama a `usar(carpeta del proyecto en la copia)` y la borra, acabe como acabe. `proyecto` y cada
 * vecino: {raiz, commit, rama, url}. Los vecinos quedan en la misma posición respecto al proyecto.
 */
export async function enCopiaLimpia({ proyecto, vecinos, env, git, sinBorrar }, usar) {
  const tmp = temporal(env);
  // Lo que dejó una orden que murió sin poder borrarlo. En una carpeta común puede haber alguna de otra persona.
  for (const d of readdirSync(tmp)) {
    const pid = d.startsWith(PREFIJO) && Number(d.slice(PREFIJO.length).split("-")[0]);
    if (pid && !vivo(pid)) borrar(join(tmp, d), () => {});
  }
  const copia = realpathSync(mkdtempSync(join(tmp, `${PREFIJO}${process.pid}-`)));
  try {
    // De fuera adentro: un vecino puede contener al proyecto.
    const repos = [proyecto, ...vecinos].sort((a, b) => a.raiz.length - b.raiz.length);
    const fuera = dirname(ancestroComun(repos.map((r) => r.raiz)));
    const sitio = (r) => join(copia, relative(fuera, r.raiz));
    for (const r of repos) await copiar(git, r, sitio(r));
    return await usar(sitio(proyecto));
  } finally {
    borrar(copia, sinBorrar);
  }
}

function borrar(carpeta, sinBorrar) {
  try {
    rmSync(carpeta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    sinBorrar(carpeta);
  }
}

/**
 * Pasa el CI entero en `carpeta` y devuelve su código de salida. Va en su propio grupo de procesos: con `signal` se
 * para todo lo que lanzó, y lo que siga vivo a los 5 s se mata.
 */
export async function correrCi(carpeta, { env, signal, salida }) {
  signal.throwIfAborted();
  const ci = spawn("bash", ["scripts/ci-local.sh"], { cwd: carpeta, env, stdio: ["ignore", salida, salida], detached: true });
  const alGrupo = (senal) => {
    try {
      return process.kill(-ci.pid, senal);
    } catch {
      return false;
    }
  };
  let parada;
  signal.addEventListener("abort", () => {
    parada = (async () => {
      alGrupo("SIGTERM");
      for (let i = 0; i < 50 && alGrupo(0); i += 1) await pausa(100);
      alGrupo("SIGKILL");
    })();
  }, { once: true });
  const codigo = await new Promise((listo, fallo) => ci.on("error", fallo).on("exit", listo));
  await parada;
  signal.throwIfAborted();
  return codigo;
}

/**
 * Lo que dejó el CI en `estado`: {suyo, result, blocks}. `suyo`: la pasada es de esta copia y no de otra anterior o a
 * la vez. Sin `result`, no acabó o no fue entera, y no se sabe qué pasó.
 */
export function resultadoDelCi(estado, { carpeta, commit, codigo }) {
  const inicio = leerInicio(estado);
  let suyo = false;
  try {
    suyo = realpathSync(inicio.ruta) === realpathSync(carpeta) && !!inicio.commit && commit.startsWith(inicio.commit);
  } catch {
    // sin inicio.json, o de una copia que ya no está
  }
  const palabras = (fichero) => (existsSync(join(estado, fichero)) ? readFileSync(join(estado, fichero), "utf8").trim().split(/\s+/) : null);
  const fin = palabras("fin");
  if (!suyo || !fin || inicio.completo !== true) return { suyo };
  const blocks = inicio.bloques.map((name) => {
    const [state, segundos] = palabras(`${name}.estado`) ?? ["saltado"];
    return { name, state: ["ok", "aviso", "saltado"].includes(state) ? state : "fallo", seconds: Number(segundos) || 0 };
  });
  return { suyo, result: fin[0] === "ok" && codigo === 0 ? "green" : "red", blocks };
}
