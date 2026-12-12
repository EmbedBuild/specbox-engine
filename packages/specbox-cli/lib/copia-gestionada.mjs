/**
 * UC-16001 / UC-16002 — la copia del engine que gestiona SpecBox (`~/.specbox/specbox-engine`) y los
 * enlaces de sus skills en la carpeta de skills de Claude Code.
 *
 * Mismas reglas que el actualizador de la extensión (`vscode-extension/src/install.ts`, UC-10807, UC-1403,
 * UC-1405): solo se toca la copia gestionada, solo se mueve a etiquetas `vX.Y.Z`, nunca baja de versión y
 * una copia con cambios locales no se mueve.
 *
 * Los enlaces de skills se ajustan contra lo que hay, no contra la diferencia entre etiquetas: cada skill
 * de la copia queda enlazada (si el nombre está libre o ya apunta a la copia) y se quita el enlace que
 * apunta dentro de la copia a una skill que ya no existe. Así se arreglan también las skills que una
 * actualización anterior nunca enlazó. La diferencia entre etiquetas solo da el «+N ~N −N» del informe.
 * En Windows la extensión copia en vez de enlazar: una copia se renueva solo si su SKILL.md es el de la
 * versión de antes; una copia retocada, o una carpeta propia con el mismo nombre, no se toca.
 */
import { createHash } from "node:crypto";
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmdirSync, rmSync,
  symlinkSync, unlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { specboxHome } from "./config.mjs";
import { compararVersiones } from "./version-publicada.mjs";

const SKILLS = join(".claude", "skills");

export const copiaGestionada = (env = process.env) => join(specboxHome(env), "specbox-engine");

export const carpetaDeSkills = (env = process.env) =>
  join(env.CLAUDE_CONFIG_DIR || join(env.HOME || env.USERPROFILE || homedir(), ".claude"), "skills");

/** La versión de `ENGINE_VERSION.yaml` de una copia, o null si no hay copia. */
export function versionDeCopia(copia) {
  try {
    return readFileSync(join(copia, "ENGINE_VERSION.yaml"), "utf8").match(/^version:\s*["']?([^"'\s]+)/m)?.[1] ?? null;
  } catch {
    return null;
  }
}

const git = (run, copia, ...args) => run("git", ["-C", copia, ...args]);

/** Trae las etiquetas si falta la de `version` (solo toca `.git`, nunca los ficheros de la copia). */
export function asegurarEtiqueta({ copia, version, run }) {
  if (git(run, copia, "rev-parse", "-q", "--verify", `refs/tags/v${version}`).code === 0) return true;
  git(run, copia, "fetch", "-q", "origin", "--tags");
  return git(run, copia, "rev-parse", "-q", "--verify", `refs/tags/v${version}`).code === 0;
}

/** Las skills (carpetas de `.claude/skills/`) de la etiqueta `v<version>`. */
export function skillsEn({ copia, version, run }) {
  const res = git(run, copia, "ls-tree", "--name-only", `v${version}`, `${SKILLS.split(sep).join("/")}/`);
  if (res.code !== 0) return [];
  return res.stdout.split("\n").map((l) => l.trim().split("/").pop()).filter(Boolean).sort();
}

/** Qué skills añade, cambia y retira la versión `hasta` frente a `desde` (para el «+N ~N −N»). */
export function cambiosDeSkills({ copia, desde, hasta, run }) {
  const antes = new Set(desde ? skillsEn({ copia, version: desde, run }) : []);
  const despues = new Set(skillsEn({ copia, version: hasta, run }));
  const anadidas = [...despues].filter((s) => !antes.has(s));
  const retiradas = [...antes].filter((s) => !despues.has(s));
  let cambiadas = [];
  if (desde && desde !== hasta) {
    const res = git(run, copia, "diff", "--name-only", `v${desde}`, `v${hasta}`, "--", ".claude/skills");
    const tocadas = new Set(res.code === 0 ? res.stdout.split("\n").map((l) => l.split("/")[2]).filter(Boolean) : []);
    cambiadas = [...tocadas].filter((s) => antes.has(s) && despues.has(s)).sort();
  }
  return { anadidas, cambiadas, retiradas };
}

/**
 * El sha de un SKILL.md con los finales de línea en LF: Git para Windows saca la copia con CRLF
 * (`core.autocrlf`) y el contenido de la etiqueta va en LF; sin esto una copia sin tocar nunca se renovaría.
 */
const sha = (buf) => createHash("sha256").update(String(buf).replace(/\r\n/g, "\n")).digest("hex");

/** El sha del SKILL.md de una skill en una etiqueta, o null. */
function shaEnEtiqueta({ copia, version, nombre, run }) {
  if (!version) return null;
  const res = git(run, copia, "show", `v${version}:.claude/skills/${nombre}/SKILL.md`);
  return res.code === 0 ? sha(res.stdout) : null;
}

/** El destino de un enlace como ruta absoluta (aunque esté roto), o null si no es un enlace. */
function destino(entrada) {
  try {
    return resolve(dirname(entrada), readlinkSync(entrada));
  } catch {
    return null;
  }
}

/** Las formas de la raíz de skills de la copia (tal cual y real: /var y /private/var en macOS). */
function raices(copia) {
  const raiz = join(copia, SKILLS);
  const formas = [resolve(raiz)];
  try {
    formas.push(realpathSync(raiz));
  } catch {
    // sin copia
  }
  return [...new Set(formas)];
}

/** En Windows las rutas no distinguen mayúsculas (como `linkPointsTo` de la extensión). */
const igualable = (ruta) => {
  const limpia = ruta.replace(/^\\\\\?\\/, "");
  return process.platform === "win32" ? limpia.toLowerCase() : limpia;
};

const dentroDe = (ruta, formas) => {
  const limpia = igualable(ruta);
  return formas.some((f) => limpia === igualable(f) || limpia.startsWith(igualable(f) + sep));
};

/**
 * El ajuste de la carpeta de skills contra la copia en `hasta` (solo lee). Devuelve:
 *   enlazar   skills de la versión sin entrada en la carpeta
 *   renovar   copias (Windows) con el SKILL.md de la versión de antes
 *   quitar    enlaces que apuntan dentro de la copia a skills que `hasta` ya no tiene (o copias sin tocar de ellas)
 *   ocupadas  nombres de la versión con una carpeta o un enlace ajenos, o una copia retocada: no se tocan
 *   bien      ya enlazadas a la copia (o copias al día)
 */
export function planSkills({ copia, desde, hasta, skillsDir, run }) {
  const nombres = skillsEn({ copia, version: hasta, run });
  const formas = raices(copia);
  const plan = { enlazar: [], renovar: [], quitar: [], ocupadas: [], bien: [] };
  // Sin la lista de la versión (etiqueta que no está) no se sabe qué sobra: no se quita nada.
  if (nombres.length === 0) return plan;
  for (const nombre of nombres) {
    const entrada = join(skillsDir, nombre);
    let st = null;
    try {
      st = lstatSync(entrada);
    } catch {
      plan.enlazar.push(nombre);
      continue;
    }
    if (st.isSymbolicLink()) {
      const d = destino(entrada);
      if (d && dentroDe(d, formas) && igualable(d).endsWith(igualable(sep + nombre))) plan.bien.push(nombre);
      else plan.ocupadas.push(nombre);
      continue;
    }
    // Una carpeta de verdad: copia de Windows o carpeta propia.
    let propio = null;
    try {
      propio = sha(readFileSync(join(entrada, "SKILL.md")));
    } catch {
      plan.ocupadas.push(nombre);
      continue;
    }
    if (propio === shaEnEtiqueta({ copia, version: hasta, nombre, run })) plan.bien.push(nombre);
    else if (propio === shaEnEtiqueta({ copia, version: desde, nombre, run })) plan.renovar.push(nombre);
    else plan.ocupadas.push(nombre);
  }
  const vigentes = new Set(nombres);
  let entradas = [];
  try {
    entradas = readdirSync(skillsDir);
  } catch {
    entradas = [];
  }
  for (const nombre of entradas.sort()) {
    if (vigentes.has(nombre)) continue;
    const entrada = join(skillsDir, nombre);
    const d = destino(entrada);
    if (d) {
      if (dentroDe(d, formas)) plan.quitar.push(nombre);
      continue;
    }
    // Copia de Windows de una skill retirada: solo si es la de la versión de antes, sin tocar.
    const previo = shaEnEtiqueta({ copia, version: desde, nombre, run });
    if (!previo) continue;
    try {
      if (sha(readFileSync(join(entrada, "SKILL.md"))) === previo) plan.quitar.push(nombre);
    } catch {
      // no es una skill
    }
  }
  return plan;
}

/** ¿Hay copia gestionada con su `ENGINE_VERSION.yaml`? */
export const hayCopia = (copia) => existsSync(join(copia, "ENGINE_VERSION.yaml")) && existsSync(join(copia, ".git"));

/**
 * ¿La ruta gestionada es un enlace a otra carpeta? Entonces es un clon de la persona (o de otro sitio)
 * puesto ahí a mano: no es la copia gestionada y no se mueve (como `isManagedPath` de la extensión).
 */
export function esEnlace(copia) {
  try {
    return lstatSync(copia).isSymbolicLink();
  } catch {
    return false;
  }
}

/** Lo que la propia reconstrucción de la extensión reescribe en la copia: devolverlo no pierde nada (UC-1405). */
export const GENERADOS = ["vscode-extension/package-lock.json"];

/** Cambios locales de ficheros con versión en la copia: { generados, otros }, o null si git no responde. */
export function cambiosLocales({ copia, run }) {
  const res = git(run, copia, "status", "--porcelain", "--untracked-files=no");
  if (res.code !== 0) return null;
  const cambios = { generados: [], otros: [] };
  for (const linea of res.stdout.split("\n")) {
    if (linea.trim().length < 4) continue;
    const fichero = linea.slice(3).split(" -> ").pop().trim().replace(/^"|"$/g, "");
    (GENERADOS.includes(fichero) ? cambios.generados : cambios.otros).push(fichero);
  }
  return cambios;
}

/**
 * Mueve la copia a la etiqueta `v<version>` y lo comprueba releyendo `ENGINE_VERSION.yaml` (UC-1403):
 * una versión que no cambió es un error, no un éxito. Con cambios locales que no son de la
 * reconstrucción, la copia no se mueve y se nombran. Nunca lanza. Devuelve
 * { estado: "movida" | "bloqueada" | "error", antes, despues, ficheros?, motivo?, detalle? }.
 */
export function moverCopia({ copia, version, run }) {
  const antes = versionDeCopia(copia);
  const fallo = (motivo, detalle = "") => ({ estado: "error", antes, despues: versionDeCopia(copia), motivo, detalle });
  const cambios = cambiosLocales({ copia, run });
  if (!cambios) return fallo("git");
  if (cambios.otros.length) return { estado: "bloqueada", antes, despues: antes, ficheros: cambios.otros };
  if (cambios.generados.length) git(run, copia, "checkout", "--", ...cambios.generados);
  if (!asegurarEtiqueta({ copia, version, run })) return fallo("sin_etiqueta", `v${version}`);
  const res = git(run, copia, "checkout", "--quiet", "--detach", `v${version}`);
  if (res.code !== 0) return fallo("checkout", res.stderr.trim().split("\n").pop() || `git ${res.code}`);
  const despues = versionDeCopia(copia);
  if (!despues || compararVersiones(despues, version) !== 0) return fallo("no_cambio");
  return { estado: "movida", antes, despues };
}

/** Enlaza `src` en `dest`; si el sistema no deja (Windows sin modo desarrollador), copia. */
function enlazarUna(src, dest, symlink) {
  try {
    symlink(src, dest, process.platform === "win32" ? "junction" : "dir");
    return "enlazada";
  } catch {
    cpSync(src, dest, { recursive: true });
    return "copiada";
  }
}

/** Quita un enlace sin seguirlo (y en Windows una unión), o una copia de Windows ya comprobada. */
function quitarEntrada(entrada) {
  if (lstatSync(entrada).isSymbolicLink()) {
    try {
      unlinkSync(entrada);
    } catch {
      rmdirSync(entrada);
    }
  } else rmSync(entrada, { recursive: true, force: true });
}

/**
 * Aplica el ajuste de `planSkills` en la carpeta de skills. Lo ocupado no se toca. Devuelve
 * { enlazadas, copiadas, renovadas, quitadas, ocupadas, fallos: [{ nombre, detalle }] }.
 */
export function aplicarSkills({ copia, plan, skillsDir, symlink = symlinkSync }) {
  const hecho = { enlazadas: [], copiadas: [], renovadas: [], quitadas: [], ocupadas: [...plan.ocupadas], fallos: [] };
  const origen = (nombre) => join(copia, SKILLS, nombre);
  const paso = (nombre, fn) => {
    try {
      fn();
    } catch (err) {
      hecho.fallos.push({ nombre, detalle: String(err?.message ?? err) });
    }
  };
  if (plan.enlazar.length || plan.renovar.length) mkdirSync(skillsDir, { recursive: true });
  for (const nombre of plan.enlazar) {
    paso(nombre, () => {
      const como = enlazarUna(origen(nombre), join(skillsDir, nombre), symlink);
      (como === "copiada" ? hecho.copiadas : hecho.enlazadas).push(nombre);
    });
  }
  for (const nombre of plan.renovar) {
    paso(nombre, () => {
      rmSync(join(skillsDir, nombre), { recursive: true, force: true });
      enlazarUna(origen(nombre), join(skillsDir, nombre), symlink);
      hecho.renovadas.push(nombre);
    });
  }
  for (const nombre of plan.quitar) {
    paso(nombre, () => {
      quitarEntrada(join(skillsDir, nombre));
      hecho.quitadas.push(nombre);
    });
  }
  return hecho;
}
