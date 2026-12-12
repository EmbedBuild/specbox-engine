/**
 * US-160 — `specbox actualizar`: pone SpecBox al día y dice de qué versión a cuál y qué ha hecho.
 *
 * UC-16001: antes de tocar nada sabe cuál es la última versión publicada (npm y etiquetas), se relanza
 * con ella si esta CLI es anterior y hace la foto del antes de cada pieza: la copia gestionada del
 * engine, la extensión de VSCode, la CLI del sistema y los hooks del proyecto. `--comprobar` enseña el
 * plan de operaciones (skills que se enlazan, cambian o retiran; hooks que se escriben, se conservan por
 * estar retocados o ya no se publican) y no cambia ningún fichero.
 *
 * UC-16002: sin `--comprobar`, la máquina queda en la última versión. La copia gestionada se mueve a la
 * etiqueta (nunca baja, nunca con cambios locales, nunca si la ruta es un enlace a otro clon) y se
 * comprueba releyendo su versión; los enlaces de skills se ajustan contra lo que hay en la copia; la CLI
 * del sistema y la extensión se instalan en la última o el informe da la orden exacta. Un cerrojo
 * (`~/.specbox/actualizar.lock`) impide dos actualizaciones a la vez.
 *
 * UC-16003: el proyecto queda en la última versión (hooks, registros de settings.json, agentes y, si ya
 * los tiene, los sensores de la e2e) con el código de `specbox hooks update` y `specbox e2e actualizar`.
 * Sin commits ni ramas: el informe lista los ficheros del proyecto que cambiaron, sacados de su huella
 * antes y después. Un settings.json que no es JSON deja el proyecto sin tocar.
 *
 * «Hay algo que hacer» en el proyecto (`pendiente`) no es `differs` de `hooksStatus`: un hook retirado
 * (se avisa y se deja) o uno retocado con su `.new` ya al día no piden nada, así que una segunda pasada
 * no reescribe el registro ni deja un cambio para una PR vacía.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { specboxHome } from "./config.mjs";
import {
  aplicarSkills, asegurarEtiqueta, cambiosDeSkills, carpetaDeSkills, copiaGestionada, esEnlace, hayCopia, moverCopia,
  planSkills, versionDeCopia,
} from "./copia-gestionada.mjs";
import { E2E_REGISTRY, detectE2eDir, e2eStatus, loadPackagedE2e, updateE2e } from "./e2e.mjs";
import { REGISTRY, hooksStatus, loadPackaged, updateHooks } from "./hooks.mjs";
import { packageVersion } from "./install.mjs";
import { actualizarCliGlobal, actualizarExtension, versionCliGlobal, versionExtension } from "./piezas.mjs";
import { DESDE, RELANZADA, compararVersiones, relanzar, ultimaPublicada } from "./version-publicada.mjs";

/** Ejecuta una orden sin lanzar nunca: { code, stdout, stderr } (127 si no existe). */
export function ejecutar(cmd, args, { cwd } = {}) {
  const windows = process.platform === "win32" && ["npm", "npx", "code"].includes(cmd);
  try {
    const stdout = execFileSync(windows ? `${cmd}.cmd` : cmd, args, {
      cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell: windows, timeout: 300_000,
    });
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    const code = err?.code === "ENOENT" ? 127 : typeof err?.status === "number" ? err.status : 1;
    return { code, stdout: String(err?.stdout ?? ""), stderr: String(err?.stderr ?? "") };
  }
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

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
  const ops = {
    escribir: [], conservar: [], conservarAlDia: [], newRenovados: [], retirados: [],
    settings: { anadir: 0, reescribir: 0, quitar: 0, realinear: 0 },
  };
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
        // Un .new de una actualización anterior: se sustituye por el de esta versión.
        if (nuevo && nuevo !== publicados[path]) ops.newRenovados.push(nombre);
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

/** ¿El settings.json del proyecto existe y no es JSON? Entonces el proyecto no se toca. */
export function settingsInvalido(root) {
  const ruta = join(root, ".claude", "settings.json");
  if (!existsSync(ruta)) return false;
  try {
    JSON.parse(readFileSync(ruta, "utf8"));
    return false;
  } catch {
    return true;
  }
}

/**
 * Los sensores de la e2e (UC-14801), solo si el proyecto ya los tiene (su `.specbox-e2e.json`): la
 * actualización no instala lo que nunca se pidió. Mismas reglas que los hooks: un retocado se conserva
 * con su `.new`, y uno con el `.new` ya al día no pide nada.
 */
export function planE2e({ projectRoot, packagedE2e, overwrite = [] }) {
  if (!packagedE2e || !projectRoot) return null;
  const dir = detectE2eDir(projectRoot);
  if (!dir || !existsSync(join(dir, E2E_REGISTRY))) return null;
  const ops = { dir, escribir: [], conservar: [], conservarAlDia: [] };
  for (const { path, state } of e2eStatus({ dir, packaged: packagedE2e }).files) {
    const pedido = overwrite.some((w) => w === path || w === path.replace(/\.mjs$/, ""));
    if (state === "missing" || state === "updatable" || (state === "modified" && pedido)) ops.escribir.push(path);
    else if (state === "modified") {
      let nuevo = null;
      try {
        nuevo = sha(readFileSync(join(dir, `${path}.new`)));
      } catch {
        nuevo = null;
      }
      (nuevo === packagedE2e.files[path] ? ops.conservarAlDia : ops.conservar).push(path);
    }
  }
  ops.pendiente = ops.escribir.length + ops.conservar.length > 0;
  return ops;
}

/** Huella de lo que SpecBox escribe en el proyecto (ruta → sha), para saber qué cambió. */
function huellaProyecto(root, e2eDir) {
  const huella = new Map();
  const recorrer = (abs) => {
    let st;
    try {
      st = lstatSync(abs);
    } catch {
      return;
    }
    if (st.isDirectory()) {
      for (const nombre of readdirSync(abs)) recorrer(join(abs, nombre));
    } else if (st.isFile()) huella.set(relative(root, abs).split(sep).join("/"), sha(readFileSync(abs)));
  };
  for (const rel of [["hooks"], ["agents"], ["settings.json"], ["settings.json.bak"]]) recorrer(join(root, ".claude", ...rel));
  if (e2eDir) recorrer(e2eDir);
  return huella;
}

const cambiadosEntre = (antes, despues) =>
  [...new Set([...antes.keys(), ...despues.keys()])].filter((k) => antes.get(k) !== despues.get(k)).sort();

/** La acción de una pieza con versión: actualizar, al día, más nueva o no instalada. */
function accionDe(antes, despues) {
  if (!antes) return "no_instalada";
  const c = compararVersiones(antes, despues);
  return c < 0 ? "actualizar" : c === 0 ? "al_dia" : "mas_nueva";
}

/** La foto del antes y el plan de operaciones (solo lee; puede traer etiquetas a `.git` de la copia). */
export function planActualizar({ ultima, projectRoot, packaged, packagedE2e = null, env, run, overwrite = [] }) {
  const copia = copiaGestionada(env);
  const ajena = esEnlace(copia);
  const conCopia = !ajena && hayCopia(copia);
  const versionCopia = conCopia ? versionDeCopia(copia) : null;
  const ext = versionExtension(run);
  const cli = versionCliGlobal(run);
  const piezas = {
    copia: { antes: versionCopia, despues: ultima.version, accion: ajena ? "no_gestionada" : accionDe(versionCopia, ultima.version), ruta: copia },
    extension: { antes: ext.version, despues: ultima.version, accion: accionDe(ext.version, ultima.version), sinCode: ext.sinCode },
    cli: { antes: cli, despues: ultima.version, accion: accionDe(cli, ultima.version) },
    proyecto: { antes: null, despues: packaged?.version ?? null, accion: "no_specbox", raiz: projectRoot ?? null },
  };

  // Las skills, contra la versión en la que quedará la copia (la última, o la suya si no se mueve).
  let skills = null;
  const hasta = piezas.copia.accion === "actualizar" ? ultima.version : versionCopia;
  if (conCopia && hasta && asegurarEtiqueta({ copia, version: hasta, run })) {
    const cambios = cambiosDeSkills({ copia, desde: versionCopia, hasta, run });
    const ajuste = planSkills({ copia, desde: versionCopia, hasta, skillsDir: carpetaDeSkills(env), run });
    skills = { ...cambios, ...ajuste, carpeta: carpetaDeSkills(env) };
  }

  let hooks = null;
  let e2e = null;
  if (packaged && esProyectoSpecbox(projectRoot)) {
    if (settingsInvalido(projectRoot)) piezas.proyecto.accion = "settings_invalido";
    else {
      const status = hooksStatus({ projectRoot, packaged });
      hooks = operacionesDeHooks({ status, packaged, projectRoot, overwrite });
      hooks.pendiente = pendiente(hooks);
      e2e = planE2e({ projectRoot, packagedE2e, overwrite });
      piezas.proyecto.antes = status.installed_version;
      piezas.proyecto.accion = hooks.pendiente || e2e?.pendiente ? "actualizar" : "al_dia";
    }
  }
  return { piezas, skills, hooks, e2e };
}

// ── Cerrojo: dos actualizaciones a la vez (la extensión al abrir VSCode y la orden en un terminal) ──

const CADUCA_MS = 10 * 60 * 1000;

const vivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
};

/**
 * Toma `~/.specbox/actualizar.lock` (pid y hora). Un cerrojo de un proceso que ya no existe, o de hace
 * más de 10 minutos, se da por muerto. Devuelve { ruta, soltar } o null si hay otra en marcha.
 */
export function tomarCerrojo(env, ahora = Date.now()) {
  const ruta = join(specboxHome(env), "actualizar.lock");
  mkdirSync(specboxHome(env), { recursive: true });
  for (let intento = 0; intento < 2; intento += 1) {
    try {
      writeFileSync(ruta, JSON.stringify({ pid: process.pid, hora: new Date(ahora).toISOString() }), { flag: "wx" });
      const soltar = () => {
        try {
          if (JSON.parse(readFileSync(ruta, "utf8")).pid === process.pid) unlinkSync(ruta);
        } catch {
          // ya no está
        }
      };
      return { ruta, soltar };
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
    }
    let otro = null;
    try {
      otro = JSON.parse(readFileSync(ruta, "utf8"));
    } catch {
      otro = null; // a medio escribir: cuenta su fecha de fichero
    }
    let hora = Date.parse(otro?.hora ?? "");
    if (Number.isNaN(hora)) {
      try {
        hora = statSync(ruta).mtimeMs;
      } catch {
        hora = 0;
      }
    }
    const enMarcha = ahora - hora < CADUCA_MS && (typeof otro?.pid !== "number" || vivo(otro.pid));
    if (enMarcha) return null;
    try {
      unlinkSync(ruta);
    } catch {
      // otro lo quitó a la vez
    }
  }
  return null;
}

// ── UC-16002: la máquina en la última versión ──

/**
 * Aplica el plan en la máquina y en el proyecto. Cada pieza sale con su `estado`: «movida» o
 * «actualizada», «al_dia», «mas_nueva», «no_instalada», «no_gestionada», «bloqueada» (cambios locales),
 * «sin_permisos» u «orden» (la orden exacta va al informe), «desde_extension» o «error».
 */
export function aplicarActualizacion({
  ultima, plan, projectRoot, packaged, packagedE2e = null, env, run, overwrite = [], desdeExtension = false, symlink,
}) {
  const copia = copiaGestionada(env);
  const piezas = Object.fromEntries(Object.entries(plan.piezas).map(([k, p]) => [k, { ...p, objetivo: p.despues, estado: p.accion }]));

  // La copia del engine.
  const pc = piezas.copia;
  if (pc.accion === "actualizar") Object.assign(pc, moverCopia({ copia, version: ultima.version, run }));
  else pc.despues = pc.antes;

  // Las skills, contra lo que hay ahora en la copia (se haya movido o no).
  let skills = null;
  if (pc.accion !== "no_gestionada" && hayCopia(copia)) {
    const actual = versionDeCopia(copia);
    if (actual && asegurarEtiqueta({ copia, version: actual, run })) {
      const skillsDir = carpetaDeSkills(env);
      const cambios = cambiosDeSkills({ copia, desde: pc.antes ?? actual, hasta: actual, run });
      const ajuste = planSkills({ copia, desde: pc.antes, hasta: actual, skillsDir, run });
      skills = { ...cambios, ...aplicarSkills({ copia, plan: ajuste, skillsDir, symlink }), carpeta: skillsDir };
    }
  }

  // La extensión de VSCode: desde la extensión la pone al día VSCode, no esta orden.
  const pe = piezas.extension;
  if (pe.accion !== "actualizar") pe.despues = pe.antes;
  else if (desdeExtension) Object.assign(pe, { estado: "desde_extension", despues: pe.antes });
  else Object.assign(pe, actualizarExtension({ version: ultima.version, run }));

  // La CLI instalada con npm.
  const pl = piezas.cli;
  if (pl.accion !== "actualizar") pl.despues = pl.antes;
  else Object.assign(pl, actualizarCliGlobal({ version: ultima.version, run }));

  // El proyecto (UC-16003): solo con algo pendiente, sin commits, con la lista de lo que cambió.
  const pp = piezas.proyecto;
  let { hooks, e2e } = plan;
  if (pp.accion === "actualizar") {
    const antes = huellaProyecto(projectRoot, e2e?.dir);
    if (hooks?.pendiente) hooks = { ...hooks, resultado: updateHooks({ projectRoot, packaged, overwrite }) };
    if (e2e?.pendiente) e2e = { ...e2e, resultado: updateE2e({ dir: e2e.dir, packaged: packagedE2e, overwrite }) };
    Object.assign(pp, { estado: "actualizada", despues: packaged.version, cambiados: cambiadosEntre(antes, huellaProyecto(projectRoot, e2e?.dir)) });
  } else {
    pp.despues = pp.antes;
    if (hooks) pp.cambiados = [];
  }

  return { piezas, skills, hooks, e2e };
}

/** ¿Algo salió mal? Una pieza en error o una skill que no se pudo enlazar ni quitar. */
export const hayErrores = (hecho) =>
  Object.values(hecho.piezas).some((p) => p.estado === "error") || (hecho.skills?.fallos?.length ?? 0) > 0;

/** El texto de `--comprobar`. */
export function textoComprobar({ ultima, orden, desde, plan, t }) {
  const a = t.actualizar;
  const lineas = [a.cabecera({ version: ultima.version, npm: ultima.npm, etiqueta: ultima.etiqueta, orden, desde })];
  for (const clave of ["copia", "extension", "cli", "proyecto"]) lineas.push(a.fila(clave, a.estado(plan.piezas[clave], clave)));
  lineas.push(a.fila("skills", plan.skills ? a.skills(plan.skills, plan.skills) : a.sinSkills(plan.piezas.copia)));
  if (plan.hooks) lineas.push(a.fila("hooks", a.hooks(plan.hooks, true)));
  if (plan.e2e) lineas.push(a.fila("e2e", a.e2e(plan.e2e, true)));
  lineas.push(a.pieComprobar);
  return lineas.join("\n");
}

/** El texto de lo que se ha hecho (UC-16004 le añade el changelog, lo pendiente y el fichero). */
export function textoActualizado({ ultima, orden, desde, hecho, t }) {
  const a = t.actualizar;
  const lineas = [a.cabecera({ version: ultima.version, npm: ultima.npm, etiqueta: ultima.etiqueta, orden, desde })];
  for (const clave of ["copia", "extension", "cli", "proyecto"]) lineas.push(a.fila(clave, a.resultado(hecho.piezas[clave], clave)));
  lineas.push(a.fila("skills", hecho.skills ? a.skillsHechas(hecho.skills) : a.sinSkills(hecho.piezas.copia)));
  if (hecho.hooks) lineas.push(a.fila("hooks", a.hooks(hecho.hooks, false)));
  if (hecho.e2e) lineas.push(a.fila("e2e", a.e2e(hecho.e2e, false)));
  if (hecho.piezas.proyecto.cambiados) lineas.push(a.fila("cambiados", a.cambiados(hecho.piezas.proyecto.cambiados)));
  return lineas.join("\n");
}

/**
 * `specbox actualizar`. opts: { comprobar, json, projectRoot, argv, overwrite, desdeExtension, input }.
 * deps (inyectables): env, print, printErr, t, fetchImpl, run, relanzar, version, packaged,
 * engineRepoUrl, symlink.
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
  const packagedE2e = deps.packagedE2e === undefined ? loadPackagedE2e() : deps.packagedE2e;

  if (opts.comprobar) {
    const plan = planActualizar({ ultima, projectRoot: opts.projectRoot, packaged, packagedE2e, env, run, overwrite: opts.overwrite ?? [] });
    if (opts.json) deps.print(JSON.stringify({ orden_version: orden, relanzada_desde: desde, ultima, ...plan }));
    else deps.print(textoComprobar({ ultima, orden, desde, plan, t }));
    return 0;
  }

  const cerrojo = tomarCerrojo(env);
  if (!cerrojo) {
    deps.printErr(t.actualizar.enMarcha);
    return 1;
  }
  try {
    const overwrite = opts.overwrite ?? [];
    const plan = planActualizar({ ultima, projectRoot: opts.projectRoot, packaged, packagedE2e, env, run, overwrite });
    const hecho = aplicarActualizacion({
      ultima, plan, projectRoot: opts.projectRoot, packaged, packagedE2e, env, run, overwrite,
      desdeExtension: Boolean(opts.desdeExtension), symlink: deps.symlink,
    });
    if (opts.json) deps.print(JSON.stringify({ orden_version: orden, relanzada_desde: desde, ultima, ...hecho }));
    else deps.print(textoActualizado({ ultima, orden, desde, hecho, t }));
    return hayErrores(hecho) ? 1 : 0;
  } finally {
    cerrojo.soltar();
  }
}
