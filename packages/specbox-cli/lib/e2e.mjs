/**
 * UC-14801 — los sensores de pantalla de SpecBox en la e2e del proyecto (`specbox e2e`).
 *
 * El paquete trae `e2e/` (lo genera scripts/pack-hooks.mjs): sensores.mjs, medidas.mjs (el mismo
 * módulo de medida que /design-review verify) y e2e-manifest.json con la versión y el sha256 de cada
 * uno. Se instalan en `<carpeta de la e2e>/specbox/` con las mismas reglas que los hooks:
 *
 *   current    igual que el publicado
 *   updatable  sin retocar (la huella de lo que se instaló): se sustituye
 *   modified   retocado en local: no se toca; la versión nueva queda al lado (<fichero>.new),
 *              salvo que se pida sobrescribirlo
 *   missing    no está: se instala
 *
 * El proyecto guarda en `<carpeta>/.specbox-e2e.json` qué instaló. La carpeta de la e2e es la de su
 * `playwright.config.*` (en la raíz o en una carpeta de primer nivel, como web/): un proyecto sin
 * e2e de navegador no recibe sensores, salvo que se dé la carpeta con --dir.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const E2E_REGISTRY = ".specbox-e2e.json";
export const E2E_MANIFEST = "e2e-manifest.json";
const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const CONFIGS = ["playwright.config.ts", "playwright.config.mts", "playwright.config.js", "playwright.config.mjs", "playwright.config.cjs"];
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"]);

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function writeAtomic(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

/** Los sensores que trae este paquete (o null si se ejecuta desde un clon sin empaquetar). */
export function loadPackagedE2e(dir = join(LIB_DIR, "..", "e2e")) {
  const manifest = readJson(join(dir, E2E_MANIFEST));
  if (!manifest?.files) return null;
  return { dir, version: manifest.version, files: manifest.files };
}

/**
 * La carpeta donde van los sensores: `<carpeta del playwright.config>/e2e/specbox`. Mira la raíz y
 * las carpetas de primer nivel. Devuelve null si el proyecto no tiene e2e de navegador.
 */
export function detectE2eDir(projectRoot) {
  const candidates = [projectRoot];
  try {
    for (const name of readdirSync(projectRoot).sort()) {
      if (name.startsWith(".") || SKIP_DIRS.has(name)) continue;
      const full = join(projectRoot, name);
      try {
        if (statSync(full).isDirectory()) candidates.push(full);
      } catch {
        // enlace roto: no cuenta
      }
    }
  } catch {
    return null;
  }
  for (const dir of candidates) {
    if (CONFIGS.some((c) => existsSync(join(dir, c)))) return join(dir, "e2e", "specbox");
  }
  return null;
}

/** El estado de cada fichero de los sensores del proyecto frente a los publicados. */
export function e2eStatus({ dir, packaged }) {
  const registry = readJson(join(dir, E2E_REGISTRY), {});
  const files = [];
  for (const [path, published] of Object.entries(packaged.files)) {
    const local = join(dir, path);
    if (!existsSync(local)) {
      files.push({ path, state: "missing" });
      continue;
    }
    const hash = sha256(readFileSync(local));
    let state = "modified";
    if (hash === published) state = "current";
    else if (hash === registry.files?.[path]) state = "updatable";
    files.push({ path, state });
  }
  return {
    dir,
    version: packaged.version,
    installed_version: registry.version ?? null,
    files,
    differs: files.some((f) => f.state !== "current"),
  };
}

const matches = (path, wanted) => wanted.some((w) => w === path || w === path.replace(/\.mjs$/, ""));

/** Instala o actualiza los sensores sin pisar lo retocado en local (`overwrite`: los que sí). */
export function updateE2e({ dir, packaged, overwrite = [], now = () => new Date().toISOString() }) {
  const status = e2eStatus({ dir, packaged });
  const result = { dir, version: packaged.version, written: [], kept: [] };
  for (const { path, state } of status.files) {
    const source = join(packaged.dir, path);
    const local = join(dir, path);
    if (state === "missing" || state === "updatable" || (state === "modified" && matches(path, overwrite))) {
      writeAtomic(local, readFileSync(source));
      result.written.push(path);
    } else if (state === "modified") {
      writeAtomic(`${local}.new`, readFileSync(source));
      result.kept.push({ path, new: `${path}.new` });
    }
  }
  writeAtomic(join(dir, E2E_REGISTRY), `${JSON.stringify({ version: packaged.version, updated_at: now(), files: packaged.files }, null, 2)}\n`);
  return result;
}

/** `specbox e2e [estado|instalar|actualizar]`. Devuelve el código de salida. */
export function runE2e({ action = "estado", projectRoot, dir, overwrite = [], packaged }, { print, printErr, t }) {
  const act = { status: "estado", install: "instalar", update: "actualizar" }[action] ?? action;
  if (!["estado", "instalar", "actualizar"].includes(act)) {
    printErr(t.usage);
    return 1;
  }
  if (!packaged) {
    printErr(t.e2eNotPackaged);
    return 1;
  }
  const target = dir ?? detectE2eDir(projectRoot);
  if (!target) {
    printErr(t.e2eNoBrowser(projectRoot));
    return 1;
  }
  const status = e2eStatus({ dir: target, packaged });
  print(t.e2eStatus(status, relative(projectRoot, target) || "."));
  if (act === "estado" || !status.differs) return 0;
  print(t.e2eUpdated(updateE2e({ dir: target, packaged, overwrite })));
  return 0;
}
