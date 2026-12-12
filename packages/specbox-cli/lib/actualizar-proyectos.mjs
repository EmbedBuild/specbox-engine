/**
 * UC-16005 — `specbox actualizar --satelites` y `--todos`: la máquina una vez y después cada proyecto, y
 * `--rama` para dejar los cambios de cada proyecto en `chore/specbox-<versión>` con un commit.
 *
 * - `--satelites`: el orquestador y los satélites de su `.claude/settings.local.json`
 *   (`multirepo.satellites`, la misma fuente que el tablero).
 * - `--todos`: las carpetas que Claude Code ha abierto en esta máquina (las claves de `projects` de
 *   `~/.claude.json`) que tienen el registro de hooks de SpecBox.
 * - Un mismo repo que llega dos veces (el orquestador como satélite «.», un enlace) cuenta una vez.
 * - Un proyecto con cambios sin commit en los ficheros que se van a escribir se salta con su motivo.
 * - `--rama` solo trabaja sobre la rama principal y con los ficheros con versión sin cambios. Nunca guarda
 *   nada aparte (nada de stash), nunca sube nada y vuelve a la rama principal tras el commit.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { REGISTRY } from "./hooks.mjs";

export const ramaDe = (version) => `chore/specbox-${version}`;

/** El `.claude.json` de Claude Code: en `CLAUDE_CONFIG_DIR` si está puesto, si no en la carpeta del usuario. */
export const claudeJsonDe = (env = process.env) =>
  env.CLAUDE_CONFIG_DIR ? join(env.CLAUDE_CONFIG_DIR, ".claude.json") : join(env.HOME || env.USERPROFILE || homedir(), ".claude.json");

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};

/** Quita los que son la misma carpeta (ruta real); se queda con el primero. */
export function sinRepetir(lista) {
  const vistos = new Set();
  return lista.filter((p) => {
    const clave = real(p.raiz);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/**
 * El orquestador y sus satélites: [{ nombre, raiz }], el orquestador primero. null si la carpeta no
 * declara satélites (no es un orquestador).
 */
export function satelitesDe(root) {
  let satelites = null;
  try {
    satelites = JSON.parse(readFileSync(join(root, ".claude", "settings.local.json"), "utf8"))?.multirepo?.satellites ?? null;
  } catch {
    satelites = null;
  }
  if (!satelites || typeof satelites !== "object") return null;
  const entradas = Array.isArray(satelites)
    ? satelites.map((s) => [s?.name ?? s?.nombre ?? s?.path, s])
    : Object.entries(satelites);
  const lista = [{ nombre: basename(root), raiz: root }];
  for (const [nombre, s] of entradas) {
    const ruta = typeof s === "string" ? s : s?.path;
    if (ruta) lista.push({ nombre: String(nombre), raiz: resolve(root, ruta) });
  }
  return sinRepetir(lista);
}

/**
 * Los proyectos SpecBox que Claude Code conoce en esta máquina. Devuelve { proyectos, conocidas,
 * no_existen }: las carpetas borradas no se listan (no se sabe si eran de SpecBox), solo se cuentan.
 */
export function proyectosDeLaMaquina({ claudeJsonPath }) {
  let claves = [];
  try {
    claves = Object.keys(JSON.parse(readFileSync(claudeJsonPath, "utf8"))?.projects ?? {});
  } catch {
    claves = [];
  }
  const lista = [];
  let noExisten = 0;
  for (const raiz of claves.sort()) {
    if (!existsSync(raiz)) {
      noExisten += 1;
      continue;
    }
    if (existsSync(join(raiz, ".claude", "hooks", REGISTRY))) lista.push({ nombre: basename(raiz), raiz });
  }
  return { proyectos: sinRepetir(lista), conocidas: claves.length, no_existen: noExisten };
}

const git = (run, root, ...args) => run("git", ["-C", root, ...args]);
const aRuta = (p) => p.split(sep).join("/");

/** Los ficheros con versión que la actualización escribiría en el proyecto (los `.new` son nuevos). */
export function ficherosQueTocaria({ root, hooks, e2e }) {
  const ficheros = new Set();
  if (hooks?.pendiente) {
    ficheros.add(`.claude/hooks/${REGISTRY}`);
    for (const nombre of hooks.escribir) ficheros.add(nombre.startsWith("agents/") ? `.claude/${nombre}` : `.claude/hooks/${nombre}`);
    const s = hooks.settings;
    if (s.anadir + s.reescribir + s.quitar + s.realinear > 0) ficheros.add(".claude/settings.json");
  }
  if (e2e?.pendiente) {
    const dir = aRuta(relative(root, e2e.dir));
    ficheros.add(`${dir}/.specbox-e2e.json`);
    for (const nombre of e2e.escribir) ficheros.add(`${dir}/${nombre}`);
  }
  return [...ficheros].sort();
}

/** Las líneas de `git status` de ficheros con versión, o null si no es un repo git. */
function estadoGit({ root, run, ficheros = [] }) {
  const res = git(run, root, "status", "--porcelain", "--untracked-files=no", ...(ficheros.length ? ["--", ...ficheros] : []));
  if (res.code !== 0) return null;
  return res.stdout.split("\n").filter((l) => l.trim().length > 3).map((l) => l.slice(3).trim());
}

/** Cuáles de esos ficheros tienen cambios sin commit ([] si ninguno o si no es un repo git). */
export function cambiosSinCommit({ root, ficheros, run }) {
  if (!ficheros.length) return [];
  return estadoGit({ root, run, ficheros }) ?? [];
}

/** La rama principal: la de origin/HEAD, o main, o master. */
export function ramaPrincipal({ root, run }) {
  const res = git(run, root, "symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD");
  if (res.code === 0 && res.stdout.trim()) return res.stdout.trim().replace(/^origin\//, "");
  for (const rama of ["main", "master"]) {
    if (git(run, root, "rev-parse", "--verify", "--quiet", `refs/heads/${rama}`).code === 0) return rama;
  }
  return null;
}

/**
 * Antes de escribir con `--rama`: el proyecto en su rama principal, sin cambios en ficheros con versión
 * y sin la rama ya creada. Solo mira: no toca nada. Devuelve { ok, rama, vuelta } o { ok: false, motivo, … }.
 */
export function comprobarRama({ root, version, run }) {
  const estado = estadoGit({ root, run });
  if (estado === null) return { ok: false, motivo: "sin_git" };
  const actual = git(run, root, "branch", "--show-current").stdout.trim();
  const principal = ramaPrincipal({ root, run });
  if (!principal || actual !== principal) return { ok: false, motivo: "otra_rama", actual: actual || null, principal };
  if (estado.length) return { ok: false, motivo: "cambios_ajenos", ficheros: estado };
  const rama = ramaDe(version);
  if (git(run, root, "rev-parse", "--verify", "--quiet", `refs/heads/${rama}`).code === 0) return { ok: false, motivo: "rama_existe", rama };
  return { ok: true, rama, vuelta: principal };
}

/** Lo mismo que `comprobarRama` y, si se puede, crea la rama y se pasa a ella. */
export function prepararRama({ root, version, run }) {
  const puede = comprobarRama({ root, version, run });
  if (!puede.ok) return puede;
  const { rama, vuelta } = puede;
  const res = git(run, root, "checkout", "-q", "-b", rama);
  if (res.code !== 0) return { ok: false, motivo: "git", detalle: res.stderr.trim() };
  return { ok: true, rama, vuelta };
}

/**
 * El commit «chore: SpecBox <versión>» con lo que escribió SpecBox (nunca `.bak` ni `.new`), y la vuelta a
 * la rama principal. Si el commit falla (un hook de git del proyecto), la rama se queda con los cambios
 * sin commit y se dice. Nunca sube nada.
 */
export function commitDeSpecbox({ root, rama, vuelta, ficheros, version, run }) {
  const propios = ficheros.filter((f) => !f.endsWith(".bak") && !f.endsWith(".new"));
  if (!propios.length) {
    git(run, root, "checkout", "-q", vuelta);
    git(run, root, "branch", "-q", "-D", rama);
    return { ok: true, rama: null, commit: null };
  }
  const add = git(run, root, "add", "--", ...propios);
  const commit = add.code === 0 ? git(run, root, "commit", "-q", "-m", `chore: SpecBox ${version}`) : add;
  if (commit.code !== 0) return { ok: false, rama, motivo: "commit", detalle: (commit.stderr || commit.stdout).trim().split("\n").pop() ?? "" };
  const sha = git(run, root, "rev-parse", "--short", "HEAD").stdout.trim();
  git(run, root, "checkout", "-q", vuelta);
  return { ok: true, rama, commit: sha, ficheros: propios };
}
