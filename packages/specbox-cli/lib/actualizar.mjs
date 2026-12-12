/**
 * US-160 — `specbox actualizar`: pone SpecBox al día y dice de qué versión a cuál y qué ha hecho.
 *
 * UC-16001: antes de tocar nada sabe cuál es la última versión publicada (npm y etiquetas), se relanza
 * con ella si esta CLI es anterior y hace la foto del antes de cada pieza: la copia gestionada del
 * engine, la extensión de VSCode, la CLI del sistema y los hooks del proyecto. `--comprobar` enseña el
 * plan de operaciones (skills que se enlazan, cambian o retiran; hooks que se escriben, se conservan por
 * estar retocados o ya no se publican) y no cambia ningún fichero.
 *
 * «Hay algo que hacer» en el proyecto (`pendiente`) no es `differs` de `hooksStatus`: un hook retirado
 * (se avisa y se deja) o uno retocado con su `.new` ya al día no piden nada, así que una segunda pasada
 * no reescribe el registro ni deja un cambio para una PR vacía.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  asegurarEtiqueta, cambiosDeSkills, carpetaDeSkills, copiaGestionada, hayCopia, planSkills, versionDeCopia,
} from "./copia-gestionada.mjs";
import { REGISTRY, hooksStatus, loadPackaged } from "./hooks.mjs";
import { packageVersion } from "./install.mjs";
import { DESDE, RELANZADA, compararVersiones, relanzar, ultimaPublicada } from "./version-publicada.mjs";

export const EXTENSION_ID = "embedbuild.specbox-engine";

/** Ejecuta una orden sin lanzar nunca: { code, stdout, stderr } (127 si no existe). */
export function ejecutar(cmd, args, { cwd } = {}) {
  const windows = process.platform === "win32" && ["npm", "npx", "code"].includes(cmd);
  try {
    const stdout = execFileSync(windows ? `${cmd}.cmd` : cmd, args, {
      cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell: windows, timeout: 120_000,
    });
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    const code = err?.code === "ENOENT" ? 127 : typeof err?.status === "number" ? err.status : 1;
    return { code, stdout: String(err?.stdout ?? ""), stderr: String(err?.stderr ?? "") };
  }
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

/** La versión de la extensión de SpecBox según `code`, o { version: null, sinCode } si no se puede saber. */
export function versionExtension(run) {
  const res = run("code", ["--list-extensions", "--show-versions"]);
  if (res.code !== 0) return { version: null, sinCode: true };
  const linea = res.stdout.split("\n").find((l) => l.trim().toLowerCase().startsWith(`${EXTENSION_ID}@`));
  return { version: linea ? linea.trim().split("@")[1] : null, sinCode: false };
}

/** La versión de la CLI instalada en el sistema con npm (`npm ls -g`), o null. */
export function versionCliGlobal(run) {
  const res = run("npm", ["ls", "-g", "specbox", "--json", "--depth=0"]);
  try {
    return JSON.parse(res.stdout || "{}")?.dependencies?.specbox?.version ?? null;
  } catch {
    return null;
  }
}

/** ¿Es un proyecto SpecBox? Su registro de hooks, o un settings.json con hooks en `.claude/hooks/`. */
export function esProyectoSpecbox(root) {
  if (!root) return false;
  if (existsSync(join(root, ".claude", "hooks", REGISTRY))) return true;
  try {
    return /\.claude\/hooks\//.test(JSON.stringify(JSON.parse(readFileSync(join(root, ".claude", "settings.json"), "utf8")).hooks ?? {}));
  } catch {
    return false;
  }
}

const enOverwrite = (path, overwrite) =>
  overwrite.some((w) => w === path || w === path.replace(/\.(mjs|md)$/, "") || `lib/${w}` === path || `lib/${w}.mjs` === path);

/**
 * Las operaciones del proyecto (solo lee). escribir: hooks y agentes que faltan, se pueden sustituir o
 * se piden en `overwrite`; conservar: retocados (su versión nueva va al `.new`); retirados: ya no se
 * publican (se avisan y se dejan); settings: registros por añadir, reescribir, quitar o realinear.
 */
export function operacionesDeHooks({ status, packaged, projectRoot, overwrite = [] }) {
  const ops = { escribir: [], conservar: [], conservarAlDia: [], retirados: [], settings: { anadir: 0, reescribir: 0, quitar: 0, realinear: 0 } };
  const grupos = [
    { lista: status.hooks, carpeta: join(projectRoot, ".claude", "hooks"), publicados: packaged.files, prefijo: "" },
    { lista: status.agents ?? [], carpeta: join(projectRoot, ".claude", "agents"), publicados: packaged.agents?.files ?? {}, prefijo: "agents/" },
  ];
  for (const { lista, carpeta, publicados, prefijo } of grupos) {
    for (const { path, state } of lista) {
      const nombre = `${prefijo}${path}`;
      if (state === "missing" || state === "updatable" || (state === "modified" && enOverwrite(path, overwrite))) ops.escribir.push(nombre);
      else if (state === "modified") {
        let nuevo = null;
        try {
          nuevo = sha(readFileSync(join(carpeta, `${path}.new`)));
        } catch {
          nuevo = null;
        }
        (nuevo === publicados[path] ? ops.conservarAlDia : ops.conservar).push(nombre);
      } else if (state === "retired") ops.retirados.push(nombre);
    }
  }
  ops.settings = {
    anadir: status.settings_missing.length,
    reescribir: status.settings_rewrite.length,
    quitar: status.settings_remove.length,
    realinear: status.settings_realign.length,
  };
  return ops;
}

/** ¿Hay algo que hacer en el proyecto? Los retirados y los retocados con su `.new` al día no cuentan. */
export function pendiente(ops) {
  const s = ops.settings;
  return ops.escribir.length > 0 || ops.conservar.length > 0 || s.anadir + s.reescribir + s.quitar + s.realinear > 0;
}

/** La acción de una pieza con versión: actualizar, al día, más nueva o no instalada. */
function accionDe(antes, despues) {
  if (!antes) return "no_instalada";
  const c = compararVersiones(antes, despues);
  return c < 0 ? "actualizar" : c === 0 ? "al_dia" : "mas_nueva";
}

/** La foto del antes y el plan de operaciones (solo lee; puede traer etiquetas a `.git` de la copia). */
export function planActualizar({ ultima, projectRoot, packaged, env, run, overwrite = [] }) {
  const copia = copiaGestionada(env);
  const conCopia = hayCopia(copia);
  const versionCopia = conCopia ? versionDeCopia(copia) : null;
  const ext = versionExtension(run);
  const cli = versionCliGlobal(run);
  const piezas = {
    copia: { antes: versionCopia, despues: ultima.version, accion: accionDe(versionCopia, ultima.version), ruta: copia },
    extension: { antes: ext.version, despues: ultima.version, accion: accionDe(ext.version, ultima.version), sinCode: ext.sinCode },
    cli: { antes: cli, despues: ultima.version, accion: accionDe(cli, ultima.version) },
    proyecto: { antes: null, despues: packaged?.version ?? null, accion: "no_specbox", raiz: projectRoot ?? null },
  };

  let skills = null;
  if (conCopia && piezas.copia.accion !== "mas_nueva" && asegurarEtiqueta({ copia, version: ultima.version, run })) {
    const cambios = cambiosDeSkills({ copia, desde: versionCopia, hasta: ultima.version, run });
    const ajuste = planSkills({ copia, desde: versionCopia, hasta: ultima.version, skillsDir: carpetaDeSkills(env), run });
    skills = { ...cambios, ...ajuste, carpeta: carpetaDeSkills(env) };
  }

  let hooks = null;
  if (packaged && esProyectoSpecbox(projectRoot)) {
    const status = hooksStatus({ projectRoot, packaged });
    hooks = operacionesDeHooks({ status, packaged, projectRoot, overwrite });
    hooks.pendiente = pendiente(hooks);
    piezas.proyecto.antes = status.installed_version;
    piezas.proyecto.accion = hooks.pendiente ? "actualizar" : "al_dia";
  }
  return { piezas, skills, hooks };
}

/** El texto de `--comprobar`. */
export function textoComprobar({ ultima, orden, desde, plan, t }) {
  const a = t.actualizar;
  const lineas = [a.cabecera({ version: ultima.version, npm: ultima.npm, etiqueta: ultima.etiqueta, orden, desde })];
  for (const clave of ["copia", "extension", "cli", "proyecto"]) lineas.push(a.fila(clave, a.estado(plan.piezas[clave], clave)));
  lineas.push(a.fila("skills", plan.skills ? a.skills(plan.skills, plan.skills) : a.sinCopia));
  if (plan.hooks) lineas.push(a.fila("hooks", a.hooks(plan.hooks, true)));
  lineas.push(a.pieComprobar);
  return lineas.join("\n");
}

/**
 * `specbox actualizar`. opts: { comprobar, json, projectRoot, argv, overwrite }. deps (inyectables):
 * env, print, printErr, t, fetchImpl, run, relanzar, version, packaged, engineRepoUrl.
 */
export async function runActualizar(opts, deps) {
  const env = deps.env ?? process.env;
  const t = deps.t;
  const run = deps.run ?? ejecutar;
  const orden = deps.version ?? packageVersion() ?? "0.0.0";

  const ultima = await ultimaPublicada({ fetchImpl: deps.fetchImpl, run, url: deps.engineRepoUrl });
  if (!ultima.version) {
    deps.printErr(t.actualizar.sinUltima);
    return 1;
  }
  if (compararVersiones(orden, ultima.version) < 0) {
    if (env[RELANZADA] === "1") {
      deps.printErr(t.actualizar.noSePudoUsar(ultima.version));
      return 1;
    }
    return (deps.relanzar ?? relanzar)({
      version: ultima.version,
      argv: opts.argv ?? [],
      env: { ...env, [RELANZADA]: "1", [DESDE]: orden },
      input: opts.input ?? null,
    });
  }
  const desde = env[RELANZADA] === "1" && env[DESDE] ? env[DESDE] : null;
  const packaged = deps.packaged === undefined ? loadPackaged() : deps.packaged;
  const plan = planActualizar({ ultima, projectRoot: opts.projectRoot, packaged, env, run, overwrite: opts.overwrite ?? [] });

  if (!opts.comprobar) {
    deps.printErr(t.actualizar.soloComprobar);
    return 1;
  }
  if (opts.json) deps.print(JSON.stringify({ orden_version: orden, relanzada_desde: desde, ultima, ...plan }));
  else deps.print(textoComprobar({ ultima, orden, desde, plan, t }));
  return 0;
}
