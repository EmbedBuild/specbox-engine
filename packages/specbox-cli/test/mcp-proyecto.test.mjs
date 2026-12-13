// UC-16401 (US-164) — apuntar un proyecto a otro servidor MCP, por ejemplo uno local: la entrada SpecBox-MCP con
// ámbito local del proyecto (tapa a la de usuario sin tocarla), SPECBOX_MCP_URL en su .claude/settings.local.json para
// los hooks y la CLI, y la credencial guardada con esa URL como cuenta. Nunca el ámbito de usuario.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { configureClaudeCode, configurarProyecto, esMcpDeProduccion, normalizarUrlMcp, quitarDeProyecto } from "../lib/claude.mjs";
import { DEFAULT_MCP_URL, LEGACY_MCP_URLS, accountFor } from "../lib/config.mjs";
import { runInternal } from "../lib/internal.mjs";
import { fileStore } from "../lib/store.mjs";

const LOCAL = "http://127.0.0.1:54707/mcp";
const HELPER = '"/usr/local/bin/node" "/h/.specbox/bin/mcp-headers.mjs"';

/**
 * Un `claude` de mentira que lleva el estado de ~/.claude.json en `ruta`: el ámbito de usuario y el local de cada
 * carpeta (la de `cwd`). Como el de verdad, `add-json` falla si el nombre ya existe en ese ámbito.
 */
function claudeFalso({ ruta, inicial = {}, sinClaude = false } = {}) {
  const estado = { mcpServers: {}, projects: {}, ...structuredClone(inicial) };
  const llamadas = [];
  const guardar = () => ruta && writeFileSync(ruta, JSON.stringify(estado));
  guardar();
  const run = (cmd, args, opts = {}) => {
    llamadas.push({ cmd, args, cwd: opts.cwd ?? null });
    if (sinClaude) return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("x"), { code: "ENOENT" }) };
    if (args[0] === "--version") return { status: 0, stdout: "2.1.322", stderr: "", error: null };
    const [, accion, nombre] = args;
    const scope = args[args.indexOf("--scope") + 1];
    const lugar = scope === "user" ? estado : (estado.projects[opts.cwd] ??= {});
    lugar.mcpServers ??= {};
    if (accion === "add-json") {
      if (lugar.mcpServers[nombre]) return { status: 1, stdout: "", stderr: `MCP server ${nombre} already exists in ${scope} config`, error: null };
      lugar.mcpServers[nombre] = JSON.parse(args[3]);
    } else if (accion === "remove") {
      if (!lugar.mcpServers[nombre]) return { status: 1, stdout: "", stderr: `No MCP server named ${nombre}`, error: null };
      delete lugar.mcpServers[nombre];
    }
    guardar();
    return { status: 0, stdout: "", stderr: "", error: null };
  };
  return { run, llamadas, estado };
}

function carpetas(nombre = "proyecto") {
  const base = mkdtempSync(join(tmpdir(), "specbox-mcp-proyecto-"));
  const raiz = join(base, nombre);
  mkdirSync(join(raiz, ".claude"), { recursive: true });
  return { base, raiz, claudeJson: join(base, ".claude.json"), home: join(base, "specbox-home") };
}

const ajustes = (raiz) => JSON.parse(readFileSync(join(raiz, ".claude", "settings.local.json"), "utf8"));
const conProduccion = { mcpServers: { "SpecBox-MCP": { type: "http", url: DEFAULT_MCP_URL, headersHelper: HELPER } } };
const sinUsuario = (llamadas) => !llamadas.some((c) => c.args.includes("user"));

/** `_mcp_proyecto` como lo llama la extensión o specbox-local: JSON por stdin, JSON por stdout. */
async function mcpProyecto(entrada, { home, claudeJson, run, store, helperInstalado = true }) {
  let salida = null;
  const instalaciones = [];
  const helper = join(home, "bin", "mcp-headers.mjs");
  if (helperInstalado) {
    mkdirSync(join(home, "bin"), { recursive: true });
    writeFileSync(helper, "// ayudante ya instalado\n");
  }
  const code = await runInternal("_mcp_proyecto", {
    config: { mcpUrl: DEFAULT_MCP_URL },
    store,
    account: accountFor(DEFAULT_MCP_URL),
    home,
    readInput: async () => entrada,
    out: (v) => {
      salida = v;
    },
    deps: {
      runCommand: run,
      claudeJsonPath: claudeJson,
      nodePath: "/usr/local/bin/node",
      installHelper: (h) => {
        instalaciones.push(h);
        return helper;
      },
    },
  });
  return { code, salida, instalaciones };
}

test("apunta el proyecto al MCP local con ámbito local: la entrada de usuario sigue en producción", () => {
  const { raiz, claudeJson } = carpetas();
  writeFileSync(join(raiz, ".claude", "settings.local.json"), JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, env: { OTRA: "1" } }));
  const claude = claudeFalso({ ruta: claudeJson, inicial: conProduccion });
  const r = configurarProyecto({ projectRoot: raiz, mcpUrl: LOCAL, helperCmd: HELPER, run: claude.run });
  assert.equal(r.ok, true);
  assert.deepEqual(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"], { type: "http", url: LOCAL, headersHelper: HELPER });
  assert.equal(claude.estado.mcpServers["SpecBox-MCP"].url, DEFAULT_MCP_URL);
  assert.ok(sinUsuario(claude.llamadas), "nunca --scope user");
  assert.ok(claude.llamadas.filter((c) => c.args[0] === "mcp").every((c) => c.cwd === raiz));
  assert.deepEqual(ajustes(raiz), { permissions: { allow: ["Bash(ls)"] }, env: { OTRA: "1", SPECBOX_MCP_URL: LOCAL } });
});

test("conectar dos veces deja una sola entrada, una variable y una credencial (caso 1)", async () => {
  const { raiz, claudeJson, home } = carpetas();
  const claude = claudeFalso({ ruta: claudeJson, inicial: conProduccion });
  const store = fileStore(home);
  const entrada = { project_root: raiz, mcp_url: LOCAL, credential: { token: "sbx_local_uno", cloud_api: "http://127.0.0.1:54704/api" } };
  const a = await mcpProyecto(entrada, { home, claudeJson, run: claude.run, store });
  const b = await mcpProyecto({ ...entrada, credential: { ...entrada.credential, token: "sbx_local_dos" } }, { home, claudeJson, run: claude.run, store });
  assert.equal(a.code, 0);
  assert.equal(b.code, 0);
  assert.equal(b.salida.ok, true);
  assert.deepEqual(Object.keys(claude.estado.projects[raiz].mcpServers), ["SpecBox-MCP"]);
  assert.deepEqual(ajustes(raiz).env, { SPECBOX_MCP_URL: LOCAL, SPECBOX_CLOUD_API: "http://127.0.0.1:54704/api" });
  const credencial = store.read(accountFor(LOCAL));
  assert.equal(credencial.token, "sbx_local_dos");
  assert.equal(credencial.cloud_api, "http://127.0.0.1:54704/api");
  assert.equal(credencial.expires_at, undefined, "sin caducidad: nunca se renueva");
  assert.equal(store.read(accountFor(DEFAULT_MCP_URL)), null, "la credencial de producción no se toca");
  assert.ok(!JSON.stringify([a.salida, b.salida]).includes("sbx_local"), "la salida nunca lleva el token");
  assert.ok(sinUsuario(claude.llamadas));
});

test("localhost, la barra final y la URL sin /mcp quedan igual en la entrada, la variable y la cuenta (caso 6)", async () => {
  for (const escrita of ["http://localhost:54707/", "http://127.0.0.1:54707", "http://127.0.0.1:54707/mcp/", " http://LOCALHOST:54707/mcp "]) {
    assert.equal(normalizarUrlMcp(escrita), LOCAL, escrita);
    const { raiz, claudeJson, home } = carpetas();
    const claude = claudeFalso({ ruta: claudeJson });
    const store = fileStore(home);
    const { salida } = await mcpProyecto({ project_root: raiz, mcp_url: escrita, credential: { token: "sbx_x" } }, { home, claudeJson, run: claude.run, store });
    assert.equal(salida.url, LOCAL, escrita);
    assert.equal(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"].url, LOCAL, escrita);
    assert.equal(ajustes(raiz).env.SPECBOX_MCP_URL, LOCAL, escrita);
    assert.equal(store.read(accountFor(LOCAL)).token, "sbx_x", escrita);
  }
});

test("una carpeta con espacios y eñes recibe la entrada en su ruta exacta (caso 8)", () => {
  const { raiz, claudeJson } = carpetas("Mi proyecto ñandú");
  const claude = claudeFalso({ ruta: claudeJson });
  assert.equal(configurarProyecto({ projectRoot: raiz, mcpUrl: LOCAL, helperCmd: HELPER, run: claude.run }).ok, true);
  assert.equal(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"].url, LOCAL);
  assert.equal(ajustes(raiz).env.SPECBOX_MCP_URL, LOCAL);
});

test("volver a producción quita la entrada local y las variables, y deja el resto (también la entrada de usuario)", async () => {
  const { raiz, claudeJson, home } = carpetas();
  const claude = claudeFalso({ ruta: claudeJson, inicial: conProduccion });
  const store = fileStore(home);
  await mcpProyecto({ project_root: raiz, mcp_url: LOCAL, cloud_api: "http://127.0.0.1:54704/api" }, { home, claudeJson, run: claude.run, store });
  const ajustesAntes = ajustes(raiz);
  writeFileSync(join(raiz, ".claude", "settings.local.json"), JSON.stringify({ ...ajustesAntes, env: { ...ajustesAntes.env, OTRA: "1" } }));
  for (const vuelta of [DEFAULT_MCP_URL, "", LEGACY_MCP_URLS[0]]) {
    const { salida } = await mcpProyecto({ project_root: raiz, mcp_url: vuelta }, { home, claudeJson, run: claude.run, store });
    assert.equal(salida.ok, true, vuelta);
    assert.equal(salida.modo, "produccion", vuelta);
    assert.equal(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"], undefined, vuelta);
    assert.deepEqual(ajustes(raiz).env, { OTRA: "1" }, vuelta);
  }
  assert.equal(claude.estado.mcpServers["SpecBox-MCP"].url, DEFAULT_MCP_URL);
  assert.ok(sinUsuario(claude.llamadas));
});

test("quitar nunca borra una entrada local que ya apuntaba a producción", () => {
  const { raiz, claudeJson } = carpetas();
  const claude = claudeFalso({
    ruta: claudeJson,
    inicial: { projects: { [raiz]: { mcpServers: { "SpecBox-MCP": { type: "http", url: DEFAULT_MCP_URL, headersHelper: HELPER } } } } },
  });
  const r = quitarDeProyecto({ projectRoot: raiz, run: claude.run, claudeJsonPath: claudeJson });
  assert.equal(r.ok, true);
  assert.equal(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"].url, DEFAULT_MCP_URL);
  assert.ok(!claude.llamadas.some((c) => c.args[1] === "remove"));
});

test("quitar lee el .claude.json de CLAUDE_CONFIG_DIR si está puesto, como Claude Code", () => {
  // Hallazgo de la prueba real: con CLAUDE_CONFIG_DIR, Claude Code guarda la entrada local en esa carpeta; quitar la
  // buscaba en ~/.claude.json, no la veía y dejaba el proyecto apuntado al MCP local.
  const { base, raiz } = carpetas();
  const dir = join(base, "config de claude");
  mkdirSync(dir, { recursive: true });
  const claude = claudeFalso({
    ruta: join(dir, ".claude.json"),
    inicial: { projects: { [raiz]: { mcpServers: { "SpecBox-MCP": { type: "http", url: LOCAL, headersHelper: HELPER } } } } },
  });
  const r = quitarDeProyecto({ projectRoot: raiz, run: claude.run, entorno: { CLAUDE_CONFIG_DIR: dir, HOME: join(base, "casa") } });
  assert.equal(r.ok, true);
  assert.equal(r.quitada, true);
  assert.equal(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"], undefined);
});

test("una URL sin esquema o con otro esquema se rechaza y no se escribe nada (caso 15)", async () => {
  for (const mala of ["127.0.0.1:54707", "ftp://127.0.0.1:54707/mcp", "no es una url"]) {
    assert.equal(normalizarUrlMcp(mala), null, mala);
    const { raiz, claudeJson, home } = carpetas();
    const claude = claudeFalso({ ruta: claudeJson });
    const { code, salida } = await mcpProyecto({ project_root: raiz, mcp_url: mala }, { home, claudeJson, run: claude.run, store: fileStore(home) });
    assert.equal(code, 1, mala);
    assert.deepEqual(salida, { ok: false, reason: "url_invalida" }, mala);
    assert.equal(existsSync(join(raiz, ".claude", "settings.local.json")), false, mala);
    assert.ok(!claude.llamadas.some((c) => c.args[1] === "add-json"), mala);
  }
});

test("producción, por su nombre de ahora o el anterior, es producción; cualquier otra URL no", () => {
  assert.equal(esMcpDeProduccion(DEFAULT_MCP_URL), true);
  assert.equal(esMcpDeProduccion(`${DEFAULT_MCP_URL}/`), true);
  assert.equal(esMcpDeProduccion(LEGACY_MCP_URLS[0]), true);
  assert.equal(esMcpDeProduccion(""), true, "vacía: la de por defecto");
  assert.equal(esMcpDeProduccion(LOCAL), false);
  assert.equal(esMcpDeProduccion("https://mcp.otra-empresa.example/mcp"), false);
});

test("sin carpeta de proyecto no hace nada", async () => {
  const { base, claudeJson, home } = carpetas();
  const claude = claudeFalso({ ruta: claudeJson });
  const { code, salida } = await mcpProyecto({ project_root: join(base, "no-existe"), mcp_url: LOCAL }, { home, claudeJson, run: claude.run, store: fileStore(home) });
  assert.equal(code, 1);
  assert.deepEqual(salida, { ok: false, reason: "sin_proyecto" });
  assert.ok(!claude.llamadas.some((c) => c.args[0] === "mcp"));
});

test("sin la orden claude devuelve la orden exacta, con ámbito local, para ejecutarla a mano", () => {
  const { raiz, claudeJson } = carpetas();
  const claude = claudeFalso({ ruta: claudeJson, sinClaude: true });
  const r = configurarProyecto({ projectRoot: raiz, mcpUrl: LOCAL, helperCmd: "h", run: claude.run });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "claude_missing");
  assert.match(r.manual, /claude mcp add-json SpecBox-MCP '\{"type":"http","url":"http:\/\/127\.0\.0\.1:54707\/mcp","headersHelper":"h"\}' --scope local$/);
});

test("no reinstala el ayudante si ya está, y lo instala si falta", async () => {
  const { raiz, claudeJson, home } = carpetas();
  const claude = claudeFalso({ ruta: claudeJson });
  const con = await mcpProyecto({ project_root: raiz, mcp_url: LOCAL }, { home, claudeJson, run: claude.run, store: fileStore(home) });
  assert.deepEqual(con.instalaciones, []);
  const otro = carpetas();
  const sin = await mcpProyecto({ project_root: otro.raiz, mcp_url: LOCAL }, { home: otro.home, claudeJson: otro.claudeJson, run: claudeFalso({ ruta: otro.claudeJson }).run, store: fileStore(otro.home), helperInstalado: false });
  assert.deepEqual(sin.instalaciones, [otro.home]);
});

test("configurar Claude Code para producción (login, activación) no toca la entrada local de un proyecto (caso 11)", () => {
  const { raiz, claudeJson } = carpetas();
  const local = { type: "http", url: LOCAL, headersHelper: HELPER };
  const claude = claudeFalso({ ruta: claudeJson, inicial: { ...conProduccion, projects: { [raiz]: { mcpServers: { "SpecBox-MCP": local } } } } });
  const r = configureClaudeCode({ mcpUrl: DEFAULT_MCP_URL, helperCmd: HELPER, run: claude.run, claudeJsonPath: claudeJson, backup: () => null });
  assert.equal(r.ok, true);
  assert.deepEqual(claude.estado.projects[raiz].mcpServers["SpecBox-MCP"], local);
  assert.ok(!claude.llamadas.some((c) => c.cwd === raiz));
});
