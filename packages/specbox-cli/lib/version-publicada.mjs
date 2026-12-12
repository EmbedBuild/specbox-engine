/**
 * UC-16001 — la última versión publicada de SpecBox y la relanzada de `specbox actualizar`.
 *
 * La última es la menor entre la de npm (`specbox@latest`) y la última etiqueta `vX.Y.Z` del repo del
 * engine: una etiqueta recién puesta tarda unos minutos en llegar a npm, y la orden no debe pedir algo
 * que npm aún no sirve. Las prereleases no cuentan. Si solo responde una fuente, vale esa; si ninguna,
 * no se sabe (null) y la orden no toca nada.
 *
 * Una CLI anterior a la última no trae los hooks nuevos ni sabe lo que hay que migrar: se relanza una
 * vez con `npx -y specbox@<última>`, con los mismos argumentos (como lista: una ruta con espacios o
 * acentos llega entera) y la marca SPECBOX_ACTUALIZAR_RELANZADA para no entrar en bucle.
 */
import { spawnSync } from "node:child_process";

export const ENGINE_REPO_URL = "https://github.com/EmbedBuild/specbox-engine.git";
export const NPM_LATEST_URL = "https://registry.npmjs.org/specbox/latest";
export const RELANZADA = "SPECBOX_ACTUALIZAR_RELANZADA";
export const DESDE = "SPECBOX_ACTUALIZAR_DESDE";

const ESTABLE = /^\d+\.\d+\.\d+$/;

export const esEstable = (v) => typeof v === "string" && ESTABLE.test(v.trim().replace(/^v/, ""));

/** -1, 0 o 1, por número (6.9.4 < 6.10.2), como `compareSemver` de la extensión. */
export function compararVersiones(a, b) {
  const parse = (v) => String(v).trim().replace(/^v/, "").split(".").slice(0, 3).map((s) => {
    const n = parseInt(s, 10);
    return Number.isNaN(n) ? 0 : n;
  });
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return -1;
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return 1;
  }
  return 0;
}

/** La versión `latest` de npm, o null (sin red, respuesta rara o prerelease). */
export async function ultimaNpm({ fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl(NPM_LATEST_URL, { headers: { accept: "application/json" } });
    if (res.ok === false) return null;
    const body = await res.json();
    return esEstable(body?.version) ? body.version.trim() : null;
  } catch {
    return null;
  }
}

/** La última etiqueta `vX.Y.Z` del repo del engine (`git ls-remote`), sin la «v», o null. */
export function ultimaEtiqueta({ run, url = ENGINE_REPO_URL } = {}) {
  const res = run("git", ["ls-remote", "--tags", "--refs", url]);
  if (res.code !== 0) return null;
  const versiones = res.stdout
    .split("\n")
    .map((l) => l.split("\t")[1]?.trim().replace(/^refs\/tags\//, ""))
    .filter((t) => t && /^v\d+\.\d+\.\d+$/.test(t))
    .map((t) => t.slice(1));
  if (!versiones.length) return null;
  return versiones.sort(compararVersiones).at(-1);
}

/** { version, npm, etiqueta }: la menor de las que respondan; version null si ninguna. */
export async function ultimaPublicada({ fetchImpl, run, url } = {}) {
  const [npm, etiqueta] = [await ultimaNpm({ fetchImpl }), ultimaEtiqueta({ run, url })];
  const fuentes = [npm, etiqueta].filter(Boolean);
  const version = fuentes.length ? fuentes.sort(compararVersiones)[0] : null;
  return { version, npm, etiqueta };
}

/** Cita un argumento para cmd.exe (npx es npx.cmd en Windows y necesita la consola). */
const citaWindows = (a) => (/^[\w.@:/\\=-]+$/.test(a) ? a : `"${String(a).replace(/"/g, '""')}"`);

/** Lanza `npx -y specbox@<version> <argv>` (el entorno ya lleva la marca) y devuelve su código de salida. */
export function relanzar({ version, argv, env, input = null }) {
  const windows = process.platform === "win32";
  const args = ["-y", `specbox@${version}`, ...argv];
  const res = spawnSync(windows ? "npx.cmd" : "npx", windows ? args.map(citaWindows) : args, {
    stdio: [input === null ? "inherit" : "pipe", "inherit", "inherit"],
    input: input ?? undefined,
    env,
    shell: windows,
    windowsHide: true,
  });
  if (res.error) return 1;
  return typeof res.status === "number" ? res.status : 1;
}
