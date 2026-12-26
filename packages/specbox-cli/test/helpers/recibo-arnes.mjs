// El arnés de `specbox recibo` (UC-17403): un proyecto de git con el CI local de verdad (scripts/ci-local/lib.sh), un
// servidor y un llavero de mentira. Las claves se crean al ejecutar y nunca se toca el llavero del sistema.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../../bin/specbox.mjs";

export const ENGINE = resolve(fileURLToPath(import.meta.url), "../../../../..");
export const BOARD = "Acme/tienda";
export const UC = "UC-501";
export const ENLACE = `https://cloud.specbox.build/projects/${BOARD}?ver=verificadores`;
const sha256 = (dato) => createHash("sha256").update(dato).digest("hex");
export const huellaDe = (publica) => sha256(Buffer.from(publica, "base64url"));

const GIT = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
const AUTOR = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
export const git = (dir, ...args) =>
  execFileSync("git", [...AUTOR, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, ...GIT }, stdio: ["ignore", "pipe", "pipe"] }).trim();

/** Escribe ficheros en `dir`: {ruta: texto}. */
export function escribir(dir, ficheros) {
  for (const [ruta, texto] of Object.entries(ficheros)) {
    mkdirSync(dirname(join(dir, ruta)), { recursive: true });
    writeFileSync(join(dir, ruta), texto);
  }
}

export function confirmar(dir, ficheros, asunto = "cambio") {
  escribir(dir, ficheros);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", asunto);
  return git(dir, "rev-parse", "HEAD");
}

/** Un Cucumber JSON como el de playwright-bdd: un `feature` por navegador, con la UC y el criterio en las etiquetas. */
export function cucumber(escenarios, { uc = UC, uri = `tests/acceptance/features/${UC}.feature` } = {}) {
  return JSON.stringify(["chromium", "webkit"].map((navegador) => ({
    id: `${navegador}-›-el-carrito`, uri, name: "El carrito", keyword: "Característica", line: 3, tags: [{ name: `@${uc}`, line: 2 }],
    elements: escenarios.filter((e) => e[navegador] !== undefined).map((e) => ({
      id: `el-carrito;${e.nombre}`, name: e.nombre, line: e.linea, keyword: "Escenario", type: "scenario",
      tags: [{ name: `@${uc}`, line: 2 }, { name: `@${e.ac}`, line: e.linea - 1 }],
      steps: [{ keyword: "Dado ", name: "un carrito", line: e.linea + 1, result: { status: "passed", duration: 1 } },
        { keyword: "Entonces ", name: "cuadra", line: e.linea + 2, result: { status: e[navegador], duration: 1 } }],
    })),
  })));
}
export const escenario = (ac, nombre, linea, chromium = "passed", webkit = chromium) => ({ ac, nombre, linea, chromium, webkit });

const CI = (docker) => `#!/usr/bin/env bash
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
CI_NOMBRE="Tienda"
CI_BLOQUES="pruebas aceptacion"
${docker ? 'CI_DOCKER="aceptacion"\n' : ""}. "$ROOT/scripts/ci-local/lib.sh"
pruebas() {
  pwd -P >"$CI_DIR/visto-carpeta"
  ls -A >"$CI_DIR/visto-ficheros"
  ls .git/hooks >"$CI_DIR/visto-hooks" 2>/dev/null
  git config --local --list >"$CI_DIR/visto-config"
  { git rev-parse HEAD; git branch --show-current; git branch -r; } >"$CI_DIR/visto-git"
  cat precio.txt >"$CI_DIR/visto-precio"
  for v in ../api ../..; do [ -e "$v/marca.txt" ] && cat "$v/marca.txt"; done >"$CI_DIR/visto-vecinos"
  if [ -e tarda ]; then sleep 60; fi
  [ ! -e falla ]
}
aceptacion() {
  mkdir -p "$CI_DIR/aceptacion" informes
  local cual=informe
  if [ -e "$CI_LOCAL_BASE/al-reves" ]; then cual=informe-al-reves; fi
  if [ -e "datos/$cual.json" ]; then cp "datos/$cual.json" "$CI_DIR/aceptacion/cucumber.json"; fi
  if [ -e datos/junit.xml ]; then cp datos/junit.xml "informes/junit.xml"; fi
}
ci_abrir "$@"
ci_correr pruebas
ci_correr aceptacion
ci_cerrar
`;

/** Tres criterios como los da get_uc: el texto y su huella, que calcula la base. */
export const CRITERIOS = ["El carrito suma el total", "El carrito resta un artículo", "El carrito se vacía"].map((text, i) => ({
  id: `AC-0${i + 1}`, text, text_hash: sha256(`${text} (la regla es de la base)`), done: false,
}));

/**
 * Un proyecto con su rama de la UC, en `<tmp>/tienda-orq/repositorios/tienda`. `rama` son los ficheros que confirma la
 * rama; `ajustes`, la clave `specbox.receipt` de la rama base. El tablero va en un fichero que no está en git.
 */
export function proyecto({ rama = {}, ajustes, docker = false, estandar = true } = {}) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "uc-17403-")));
  const orquestador = join(tmp, "tienda-orq");
  const root = join(orquestador, "repositorios/tienda");
  const base = join(tmp, "ci-local");
  mkdirSync(root, { recursive: true });
  mkdirSync(base);
  git(tmp, "init", "-q", "--bare", "-b", "main", "remoto.git");
  git(root, "init", "-q", "-b", "main");
  git(root, "remote", "add", "origin", "https://github.com/Acme/tienda.git");
  git(root, "config", `url.${join(tmp, "remoto.git")}.insteadOf`, "https://github.com/Acme/tienda.git");
  if (estandar) {
    mkdirSync(join(root, "scripts/ci-local"), { recursive: true });
    cpSync(join(ENGINE, "scripts/ci-local/lib.sh"), join(root, "scripts/ci-local/lib.sh"));
  }
  confirmar(root, {
    ".gitignore": ".claude/project-config.json\n.quality/active_uc.json\n.env\ninformes/\n",
    ".claude/settings.json": JSON.stringify(ajustes ? { specbox: { receipt: ajustes } } : {}),
    "scripts/ci-local.sh": CI(docker),
    "precio.txt": "100\n",
  }, "chore: base");
  git(root, "push", "-q", "origin", "main");
  git(root, "switch", "-q", "-c", `feature/${UC}-carrito`);
  const commit = confirmar(root, {
    "precio.txt": "120\n",
    [`tests/acceptance/features/${UC}.feature`]: `@${UC}\nCaracterística: El carrito\n`,
    ...rama,
  }, `feat(${UC}): el carrito`);
  escribir(root, { ".claude/project-config.json": JSON.stringify({ boardId: BOARD, backend_type: "native" }) });
  return { tmp, orquestador, root, base, commit, ciDir: join(base, "tienda-recibo") };
}

/** Otro repositorio de git en `dir`, con una marca que el CI de la copia lee. */
export function vecino(dir, marca, { rama = "main", remoto } = {}) {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  if (remoto) git(dir, "remote", "add", "origin", `https://github.com/${remoto}.git`);
  confirmar(dir, { ".gitignore": "repositorios/\n", "marca.txt": "vieja\n" });
  if (rama !== "main") git(dir, "switch", "-q", "-c", rama);
  return confirmar(dir, { "marca.txt": `${marca}\n` });
}

/** El llavero de macOS, simulado. */
function llavero() {
  const entradas = new Map();
  const valor = (args, opcion) => args[args.indexOf(opcion) + 1];
  const ejecutar = (cmd, args, opts = {}) => {
    const nada = { status: 0, stdout: "", stderr: "", error: null };
    assert.equal(cmd, "security", "runCommand solo es para el llavero");
    if (args[0] === "-i") {
      const m = opts.input.match(/^add-generic-password -U -s "([^"]+)" -a "([^"]+)" -w (\S+)\n$/);
      entradas.set(`${m[1]}|${m[2]}`, m[3]);
      return nada;
    }
    const guardada = entradas.get(`${valor(args, "-s")}|${valor(args, "-a")}`);
    return args[0] !== "find-generic-password" || guardada ? { ...nada, stdout: `${guardada}\n` } : { ...nada, status: 44 };
  };
  return { entradas, ejecutar };
}

/** El MCP, simulado: `recibos` es lo que le llega a submit_receipt; con `caido()`, no responde a esa tool. */
export function servidor({ criterios = CRITERIOS } = {}) {
  const estados = new Map();
  const recibos = [];
  const s = { estados, recibos, caido: false, llamadas: [] };
  const tools = {
    set_auth_token: () => ({ success: true }),
    get_uc: ({ uc_id: uc }) => (uc === UC ? { uc_id: UC, acceptance_criteria: criterios, exam_seals: [] } : { error: `UC ${uc} not found`, code: "UC_NOT_FOUND" }),
    register_verifier: ({ public_key: publica, name }) => {
      const fingerprint = huellaDe(publica);
      if (!estados.has(fingerprint)) estados.set(fingerprint, "pending");
      const state = estados.get(fingerprint);
      return { success: true, verifier: { name, fingerprint, state }, ...(state === "authorized" ? {} : { authorize_url: ENLACE }) };
    },
    submit_receipt: (args) => {
      recibos.push(args);
      return { success: true, receipt: { id: recibos.length } };
    },
  };
  s.fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    const cabeceras = { get: (h) => ({ "mcp-session-id": "s1", "content-type": "application/json" })[h] ?? null };
    const responder = (result) => ({ status: 200, headers: cabeceras, text: async () => JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
    if (body.method === "initialize") return responder({ serverInfo: {} });
    if (body.method !== "tools/call") return { status: 202, headers: cabeceras, text: async () => "" };
    const { name, arguments: args } = body.params;
    s.llamadas.push(name);
    if (s.caido && name === "submit_receipt") return { status: 503, headers: cabeceras, text: async () => "" };
    assert.ok(tools[name], `tool que la orden no necesita: ${name}`);
    return responder({ structuredContent: tools[name](args) });
  };
  return s;
}

/** Un equipo autorizado en el proyecto. `orden(...args)` lanza `specbox recibo …` y devuelve {code, texto}. */
export async function equipo(p, { mcp = servidor(), autorizado = true, alta = true, deps = {} } = {}) {
  const home = join(p.tmp, "home");
  mkdirSync(home, { recursive: true });
  const caja = llavero();
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: p.tmp, SPECBOX_HOME: join(home, ".specbox"), CI_LOCAL_BASE: p.base, LANG: "es_ES.UTF-8", ...GIT,
  };
  const orden = async (...args) => {
    const salida = [];
    const code = await run(["recibo", ...args], {
      env, cwd: p.root, platform: "darwin", host: "Mac mini del estudio", runCommand: caja.ejecutar, fetchImpl: mcp.fetchImpl,
      headersFor: async () => ({ Authorization: "Bearer t" }), print: (l) => salida.push(l), printErr: (l) => salida.push(l), ...deps,
    });
    return { code, texto: salida.join("\n") };
  };
  if (alta) await orden("alta");
  if (autorizado) for (const huella of mcp.estados.keys()) mcp.estados.set(huella, "authorized");
  return { orden, mcp, env, caja };
}

/** El único recibo que llegó, leído, tras comprobar su firma con la clave que registró el equipo. */
export function recibido({ mcp, caja }, n = 1) {
  assert.equal(mcp.recibos.length, n);
  const { receipt, signature, fingerprint } = mcp.recibos.at(-1);
  const guardada = JSON.parse(Buffer.from([...caja.entradas.values()][0], "base64").toString("utf8"));
  assert.equal(fingerprint, huellaDe(guardada.public_key));
  const publica = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: guardada.public_key }, format: "jwk" });
  assert.ok(verify(null, Buffer.from(receipt, "utf8"), publica, Buffer.from(signature, "base64url")), "la firma es del texto exacto que llega");
  return JSON.parse(receipt);
}

export const leer = (dir, fichero) => readFileSync(join(dir, fichero), "utf8").trim();
export const lineas = (dir, fichero) => leer(dir, fichero).split("\n").filter(Boolean);
export const recibosGuardados = (root) => (existsSync(join(root, ".quality/recibos")) ? readdirSync(join(root, ".quality/recibos")).filter((f) => f.endsWith(".json")) : []);
