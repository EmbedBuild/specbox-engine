// UC-17802 (US-178) — el equipo de mentira de las pruebas de los accesos: su llavero, sus cuentas y sus programas. Nada de aquí
// lanza un programa ni sale a la red. Lo que contesta cada programa lleva valores que no se tienen que ver nunca.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../../bin/specbox.mjs";

/** Lo que nadie tiene que ver: ni en la salida, ni en la página, ni en lo que se guarda. */
export const SECRETOS = ["valor-del-llavero-9f3a", "valor-del-entorno-77c1", "gho_valorDeGithub42", "AKIAVALORDEAWS", "ana@correo-privado.test"];
const [DEL_LLAVERO, DEL_ENTORNO, DE_GITHUB, DE_AWS, CORREO] = SECRETOS;

const bien = (stdout = "") => ({ status: 0, stdout });
const mal = (stdout = "") => ({ status: 1, stdout });
const opcion = (args, nombre) => args[args.indexOf(nombre) + 1];

export class Equipo {
  constructor(cambios = {}) {
    Object.assign(this, {
      platform: "darwin",
      llavero: ["tienda-api"],
      github: { activa: "ana-acme", sube: { "ana-acme": ["Acme/tienda_api"] } },
      aws: { pruebas: true },
      awsSso: [],
      claude: { loggedIn: true, authMethod: "claude.ai" },
      docker: true,
      webs: { "https://pruebas.tienda.test/": 200 },
      env: { TIENDA_CLAVE: DEL_ENTORNO },
      programas: ["ffmpeg"],
      colgados: [],
      lanzados: [],
      ...cambios,
    });
    // Los programas que hay que encontrar en el PATH, sin lanzarlos.
    this.bin = mkdtempSync(join(tmpdir(), "uc-17802-bin-"));
    for (const nombre of this.programas) this.instala(nombre);
  }

  instala(nombre) {
    writeFileSync(join(this.bin, nombre), "#!/bin/sh\necho no se tenia que lanzar >&2\nexit 9\n", { mode: 0o755 });
  }

  ejecutar = async (orden, args) => {
    this.lanzados.push([orden, ...args]);
    if (this.colgados.includes(orden)) return new Promise(() => {});
    if (orden === "security") {
      // Con -w o -g, el llavero de verdad enseña la clave.
      const esta = this.llavero.includes(opcion(args, "-s"));
      return esta ? bien(args.includes("-w") || args.includes("-g") ? DEL_LLAVERO : 'svce="tienda-api"') : { status: 44, stdout: "" };
    }
    if (orden === "gdbus") {
      // El llavero de Linux contesta con el sitio de la entrada, y sale con 0 también si no está.
      const esta = this.llavero.some((servicio) => args.at(-1).includes(`'${servicio}'`));
      return bien(esta ? "([objectpath '/org/freedesktop/secrets/collection/login/1'], @ao [])\n" : "(@ao [], @ao [])\n");
    }
    // Las otras dos formas de preguntarle a ese llavero contestan con la clave.
    if (orden === "secret-tool") return bien(`secret = ${DEL_LLAVERO}\n`);
    if (orden === "cmdkey") {
      const servicio = args[0].slice("/list:".length);
      return bien(`\nCurrently stored credentials for ${servicio}:\n\n${this.llavero.includes(servicio) ? `    Target: ${servicio}\n    Type: Generic\n    User: ana` : "* NONE *"}\n`);
    }
    if (orden === "gh") return this._gh(args);
    if (orden === "aws") {
      if (args[0] === "configure") return this.awsSso.includes(opcion(args, "--profile")) ? bien("la-de-la-empresa\n") : mal();
      return this.aws[opcion(args, "--profile")] ? bien(`{"Account":"123456789012","UserId":"${DE_AWS}"}`) : mal(DE_AWS);
    }
    if (orden === "claude") return this.claude ? bien(JSON.stringify({ ...this.claude, email: CORREO, orgName: CORREO })) : mal();
    if (orden === "docker") return this.docker ? bien("28.1.0\n") : mal();
    return { status: 127, stdout: "" };
  };

  _gh(args) {
    const { activa, sube } = this.github;
    if (!activa) return mal(`error: ${DE_GITHUB}`);
    if (args.includes("user")) return bien(`${activa}\n`);
    const repo = args.find((a) => a.startsWith("repos/"))?.slice("repos/".length);
    return repo ? bien(`${Boolean(sube[activa]?.includes(repo))}\n`) : mal(DE_GITHUB);
  }

  fetchImpl = async (url) => {
    const status = this.webs[String(url)];
    if (!status) throw new TypeError("fetch failed");
    return { status, headers: { get: () => null }, text: async () => SECRETOS.join(" ") };
  };
}

/** Lanza `specbox bloque …` en ese proyecto, desde ese equipo y contra ese tablero. */
export async function desde(equipo, args, { root, tablero, topeMs }) {
  const lineas = [];
  const code = await run(["bloque", ...args], {
    env: { SPECBOX_HOME: join(root, ".casa"), LANG: "es_ES.UTF-8", PATH: equipo.bin, ...equipo.env },
    cwd: root,
    platform: equipo.platform,
    ejecutar: equipo.ejecutar,
    topeMs,
    // Las dos cosas que hablan por la red: el tablero y las direcciones de los accesos.
    fetchImpl: (url, init) => (init?.method === "POST" ? tablero.fetchImpl(url, init) : equipo.fetchImpl(url, init)),
    headersFor: async () => ({ Authorization: "Bearer t" }),
    print: (l) => lineas.push(l),
    printErr: (l) => lineas.push(l),
  });
  const salida = lineas.join("\n");
  return { code, salida, ...(args.includes("--json") && { json: JSON.parse(salida) }) };
}

/** Uno de cada clase, con todo lo que necesita. */
export const ACCESOS = [
  { id: "clave", nombre: "Clave de la API de la tienda", clase: "llavero", servicio: "tienda-api", cuenta: "ana", casos: "todos" },
  { id: "variable", nombre: "Clave de los avisos", clase: "variable", variable: "TIENDA_CLAVE", como: "https://avisos.test/claves", casos: ["UC-1401"] },
  { id: "github", nombre: "Subir ramas a tienda_api", clase: "github", repo: "Acme/tienda_api", cuenta: "ana-acme", casos: ["UC-1401", "UC-1402"] },
  { id: "aws", nombre: "Sesión de AWS de pruebas", clase: "aws", perfil: "pruebas", casos: ["UC-1402"] },
  { id: "claude", nombre: "Suscripción de Claude", clase: "claude", casos: "todos" },
  { id: "docker", nombre: "Docker en marcha", clase: "docker", casos: ["UC-1401"] },
  { id: "ffmpeg", nombre: "ffmpeg", clase: "programa", programa: "ffmpeg", como: "brew install ffmpeg", casos: ["UC-1402"] },
  { id: "web", nombre: "El entorno de pruebas", clase: "web", url: "https://pruebas.tienda.test/", casos: ["UC-1401"] },
  { id: "apple", nombre: "Cuenta de Apple Developer", clase: "a_mano", como: "https://developer.apple.com/account", casos: ["UC-1402"] },
];
/** Uno de ellos, para esos casos. */
export const de = (id, ...casos) => ({ ...ACCESOS.find((a) => a.id === id), casos });

/** Lo que cada clase deja de tener, y cómo se da entonces. */
export const SIN = {
  clave: [(e) => (e.llavero = []), "security add-generic-password -U -s 'tienda-api' -a 'ana' -w"],
  variable: [(e) => (e.env = {}), "https://avisos.test/claves"],
  github: [(e) => (e.github = { activa: null, sube: {} }), "gh auth login"],
  aws: [(e) => (e.aws = {}), "aws login --profile pruebas"],
  claude: [(e) => (e.claude = { loggedIn: false }), "claude auth login"],
  docker: [(e) => (e.docker = false), "open -a Docker"],
  ffmpeg: [(e) => (e.bin = mkdtempSync(join(tmpdir(), "uc-17802-vacio-"))), "brew install ffmpeg"],
  web: [(e) => (e.webs = {}), "https://pruebas.tienda.test/"],
};

export function carpeta(root, ruta) {
  mkdirSync(join(root, ruta), { recursive: true });
  return join(root, ruta);
}
