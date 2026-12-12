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
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { specboxHome } from "./config.mjs";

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

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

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

const dentroDe = (ruta, formas) => {
  const limpia = ruta.replace(/^\\\\\?\\/, "");
  return formas.some((f) => limpia === f || limpia.startsWith(f + sep));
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
      if (d && dentroDe(d, formas) && d.replace(/^\\\\\?\\/, "").endsWith(sep + nombre)) plan.bien.push(nombre);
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
