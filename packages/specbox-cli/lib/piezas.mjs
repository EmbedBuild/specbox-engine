/**
 * US-160 — las dos piezas de la máquina que no son la copia del engine: la CLI `specbox` instalada en el
 * sistema con npm y la extensión de VSCode.
 *
 * UC-16001 lee su versión. UC-16002 las pone en la última: `npm i -g specbox@X` y
 * `code --install-extension embedbuild.specbox-engine@X --force`, comprobando después la versión
 * instalada. Si no se puede (npm sin permisos, `code` que falla), la pieza queda como estaba y el
 * informe lleva la orden exacta para lanzarla a mano. Nunca se instala una pieza que no estaba ni se
 * baja una más nueva: eso lo decide quien llama, con la acción del plan.
 */

export const EXTENSION_ID = "embedbuild.specbox-engine";

/** Las órdenes que se dan a la persona cuando la instalación no se puede hacer desde aquí. */
export const ordenCli = (version) => `npm i -g specbox@${version}`;
export const ordenExtension = (version) => `code --install-extension ${EXTENSION_ID}@${version} --force`;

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

const ultimaLinea = (res) => (res.stderr || res.stdout || "").trim().split("\n").filter(Boolean).pop() ?? `exit ${res.code}`;

/**
 * Pone la CLI del sistema en `version`. Devuelve { estado, despues, orden?, detalle? } con estado
 * «actualizada», «sin_permisos» (EACCES/EPERM: la orden va al informe) o «error».
 */
export function actualizarCliGlobal({ version, run }) {
  const orden = ordenCli(version);
  const res = run("npm", ["i", "-g", `specbox@${version}`]);
  if (res.code !== 0) {
    const sinPermisos = /\bE(ACCES|PERM)\b/.test(`${res.stderr}\n${res.stdout}`);
    return { estado: sinPermisos ? "sin_permisos" : "error", despues: versionCliGlobal(run), orden, detalle: ultimaLinea(res) };
  }
  const despues = versionCliGlobal(run);
  if (despues !== version) return { estado: "error", despues, orden, detalle: `npm ls: ${despues ?? "—"}` };
  return { estado: "actualizada", despues };
}

/**
 * Pone la extensión en `version` con `code`. Devuelve { estado, despues, orden?, detalle? } con estado
 * «actualizada» u «orden» (no se pudo: el informe da la orden exacta).
 */
export function actualizarExtension({ version, run }) {
  const orden = ordenExtension(version);
  const res = run("code", ["--install-extension", `${EXTENSION_ID}@${version}`, "--force"]);
  const despues = versionExtension(run).version;
  if (res.code !== 0) return { estado: "orden", despues, orden, detalle: ultimaLinea(res) };
  if (despues !== version) return { estado: "orden", despues, orden, detalle: `code: ${despues ?? "—"}` };
  return { estado: "actualizada", despues };
}
