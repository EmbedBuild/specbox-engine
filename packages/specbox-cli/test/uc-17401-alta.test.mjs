// UC-17401 (US-174) — `specbox recibo alta`: crea la clave con la que este equipo firma sus recibos, la guarda en
// el llavero del sistema y pide permiso. La autoriza una persona en el panel.
//
// El contrato está en .quality/evidence/UC-17401/acceptance/contract.json; lo que hace el servidor, en
// tests/test_uc_17401_verificador.py. Aquí el llavero y el servidor son de mentira: nunca se toca el de verdad.
// Las claves se crean al ejecutar.
import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../bin/specbox.mjs";

const BOARD = "Acme/tienda";
const LINK = `https://cloud.specbox.build/projects/${BOARD}?ver=verificadores`;
const huellaDe = (publica) => createHash("sha256").update(Buffer.from(publica, "base64url")).digest("hex");
const corta = (huella) => huella.slice(0, 16).match(/.{4}/g).join(" ");

/** Un proyecto con su tablero en la configuración. */
function proyecto(config = { boardId: BOARD, backend_type: "native" }) {
  const root = mkdtempSync(join(tmpdir(), "uc-17401-proyecto-"));
  mkdirSync(join(root, ".claude"));
  writeFileSync(join(root, ".claude/project-config.json"), JSON.stringify(config));
  return root;
}

/** El llavero de macOS, simulado: guarda lo que entra por stdin y apunta cada llamada. */
function llavero() {
  const entradas = new Map();
  const llamadas = [];
  const valor = (args, opcion) => args[args.indexOf(opcion) + 1];
  const ejecutar = (cmd, args, opts = {}) => {
    llamadas.push({ cmd, args, input: opts.input ?? "" });
    const nada = { status: 0, stdout: "", stderr: "", error: null };
    if (cmd !== "security") return { ...nada, status: null, error: Object.assign(new Error(cmd), { code: "ENOENT" }) };
    if (args[0] === "-i") {
      const m = opts.input.match(/^add-generic-password -U -s "([^"]+)" -a "([^"]+)" -w (\S+)\n$/);
      if (!m) return { ...nada, status: 1, stderr: "error: usage" };
      entradas.set(`${m[1]}|${m[2]}`, m[3]);
      return nada;
    }
    const clave = `${valor(args, "-s")}|${valor(args, "-a")}`;
    if (args[0] === "find-generic-password") {
      return entradas.has(clave) ? { ...nada, stdout: `${entradas.get(clave)}\n` } : { ...nada, status: 44 };
    }
    if (args[0] === "delete-generic-password") entradas.delete(clave);
    return nada;
  };
  return { entradas, llamadas, ejecutar };
}

/**
 * El MCP, simulado. Como el de verdad, no responde a register_verifier si la sesión no abrió antes el tablero.
 * `estados` es lo que guarda: huella → estado. `fallo` corta la petición.
 */
function servidor({ estados = new Map(), fallo } = {}) {
  const altas = [];
  const cuerpos = [];
  let sesiones = 0;
  const abiertos = new Map();
  const fetchImpl = async (_url, init) => {
    cuerpos.push(init.body);
    const body = JSON.parse(init.body);
    const sesion = init.headers["mcp-session-id"] ?? `s${(sesiones += 1)}`;
    const responder = (result) => ({
      status: 200,
      headers: { get: (h) => (h === "mcp-session-id" ? sesion : h === "content-type" ? "application/json" : null) },
      text: async () => JSON.stringify({ jsonrpc: "2.0", id: body.id, result }),
    });
    if (body.method === "initialize") return responder({ serverInfo: {} });
    if (body.method === "notifications/initialized") return { status: 202, headers: { get: () => null }, text: async () => "" };
    const { name, arguments: args } = body.params;
    if (name === "set_auth_token") {
      abiertos.set(sesion, args.project_id);
      return responder({ structuredContent: { success: true } });
    }
    assert.equal(name, "register_verifier");
    if (abiertos.get(sesion) !== args.board_id) return responder({ isError: true, content: [{ type: "text", text: "no board" }] });
    if (fallo?.()) return { status: 503, headers: { get: () => null }, text: async () => "" };
    altas.push(args);
    const fingerprint = huellaDe(args.public_key);
    const created = !estados.has(fingerprint);
    if (created) estados.set(fingerprint, "pending");
    const state = estados.get(fingerprint);
    return responder({
      structuredContent: {
        success: true, created, message: state === "authorized" ? "Autorizado" : "Se autoriza en el panel.",
        verifier: { name: args.name, fingerprint, state },
        ...(state === "authorized" ? {} : { authorize_url: LINK }),
      },
    });
  };
  return { fetchImpl, altas, cuerpos, estados };
}

/** Lanza `specbox recibo alta` en un equipo de mentira. Lo que se repite entre pasadas va en `equipo`. */
function equipo({ platform = "darwin", root = proyecto(), mcp = servidor(), caja = llavero(), credencial = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), "uc-17401-home-"));
  const salida = [];
  const alta = async (...args) => {
    salida.length = 0;
    const code = await run(["recibo", "alta", ...args], {
      env: { SPECBOX_HOME: home, LANG: "es_ES.UTF-8" },
      cwd: root,
      platform,
      host: "Mac mini del estudio",
      runCommand: caja.ejecutar,
      fetchImpl: mcp.fetchImpl,
      headersFor: async () => (credencial ? { Authorization: "Bearer t" } : {}),
      print: (l) => salida.push(l),
      printErr: (l) => salida.push(l),
    });
    return { code, texto: salida.join("\n") };
  };
  return { alta, home, root, mcp, caja };
}

/** Todos los ficheros que hay bajo una carpeta, con su contenido. */
function ficheros(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const ruta = join(dir, f.name);
    return f.isDirectory() ? ficheros(ruta) : [{ ruta, contenido: readFileSync(ruta, "utf8") }];
  });
}

/** La clave privada que quedó en el llavero, en todas las formas en que se podría escapar. */
function privada(caja) {
  const [guardada] = caja.entradas.values();
  const json = Buffer.from(guardada, "base64").toString("utf8");
  const pkcs8 = JSON.parse(json).private_key;
  const der = Buffer.from(pkcs8, "base64");
  const semilla = der.subarray(-32);
  return { pkcs8, formas: [guardada, pkcs8, ...[der, semilla].flatMap((b) => ["base64", "base64url", "hex"].map((f) => b.toString(f)))] };
}

test("AC-01: crea la clave, la guarda en el llavero y registra la pública como pendiente", async () => {
  // contract: AC-01.pre1, AC-01.post1, AC-01.post2, AC-01.post3
  const e = equipo();
  const { code, texto } = await e.alta();
  assert.equal(code, 0, texto);
  assert.equal(e.caja.entradas.size, 1);
  const [nombre] = e.caja.entradas.keys();
  assert.ok(!nombre.startsWith("SpecBox MCP|"), "va aparte de la credencial: specbox logout no la borra");
  const [alta] = e.mcp.altas;
  assert.deepEqual({ board: alta.board_id, name: alta.name }, { board: BOARD, name: "Mac mini del estudio" });
  assert.equal(Buffer.from(alta.public_key, "base64url").length, 32);
  assert.match(texto, /pendiente/i);
  assert.match(texto, /Mac mini del estudio/);
  assert.ok(texto.includes(corta(huellaDe(alta.public_key))), "la huella corta, la misma que enseña el panel");
});

test("AC-01: el nombre del equipo se puede elegir", async () => {
  // contract: AC-01.pre1, AC-01.post2
  const e = equipo();
  assert.equal((await e.alta("--nombre", "Portátil de Ana")).code, 0);
  assert.equal(e.mcp.altas[0].name, "Portátil de Ana");
});

test("repetir el alta conserva la clave", async () => {
  // Caso límite 1. contract: AC-01.pre1, AC-01.post4
  const e = equipo();
  await e.alta();
  const guardada = [...e.caja.entradas.values()];
  const segunda = await e.alta();
  assert.equal(segunda.code, 0);
  assert.match(segunda.texto, /pendiente/i);
  assert.deepEqual([...e.caja.entradas.values()], guardada);
  assert.equal(e.mcp.altas[0].public_key, e.mcp.altas[1].public_key);
  e.mcp.estados.set(huellaDe(e.mcp.altas[0].public_key), "authorized");
  const autorizada = await e.alta();
  assert.equal(autorizada.code, 0);
  assert.match(autorizada.texto, /autorizado/i);
  assert.ok(!autorizada.texto.includes(LINK), "ya está autorizado: no hay que ir al panel");
  assert.deepEqual([...e.caja.entradas.values()], guardada);
});

test("un equipo revocado pide el alta con una clave nueva, solo en ese proyecto", async () => {
  // contract: AC-01.pre1, AC-01.post4
  const caja = llavero();
  const mcp = servidor();
  const e = equipo({ caja, mcp });
  const otro = equipo({ caja, mcp, root: proyecto({ boardId: "Acme/otra", backend_type: "native" }) });
  await e.alta();
  await otro.alta();
  const [vieja, deOtro] = mcp.altas.map((a) => a.public_key);
  mcp.estados.set(huellaDe(vieja), "revoked");
  const { code, texto } = await e.alta();
  assert.equal(code, 0, texto);
  const nueva = mcp.altas.at(-1).public_key;
  assert.notEqual(nueva, vieja);
  assert.match(texto, /revocad/i);
  assert.ok(texto.includes(corta(huellaDe(nueva))) && texto.includes(LINK));
  await otro.alta();
  assert.equal(mcp.altas.at(-1).public_key, deOtro, "la clave del otro proyecto sigue siendo la suya");
});

test("sin llavero no hay alta", async () => {
  // Caso límite 2. contract: AC-01.pre1, AC-01.post1, AC-03.post1
  const e = equipo({ platform: "linux" });
  const { code, texto } = await e.alta();
  assert.equal(code, 1);
  assert.match(texto, /secret-tool/);
  assert.equal(e.mcp.altas.length, 0, "no se registra una clave que no se puede guardar");
  assert.deepEqual(ficheros(e.home), []);
});

test("en Windows la clave queda en el almacén cifrado del usuario, y nunca pasa como argumento", async () => {
  // Caso límite 2. contract: AC-01.pre1, AC-01.post1, AC-03.post1
  const llamadas = [];
  let cifrada = "";
  const ejecutar = (cmd, args, opts = {}) => {
    llamadas.push({ cmd, args });
    if (cmd !== "powershell") return { status: null, stdout: "", stderr: "", error: Object.assign(new Error(cmd), { code: "ENOENT" }) };
    if (opts.input) cifrada = opts.input;
    return { status: opts.input || cifrada ? 0 : 1, stdout: opts.input ? "" : cifrada, stderr: "", error: null };
  };
  const e = equipo({ platform: "win32", caja: { ejecutar, entradas: new Map() } });
  assert.equal((await e.alta()).code, 0);
  assert.equal(e.mcp.altas.length, 1);
  assert.ok(cifrada && llamadas.every((l) => !l.args.join(" ").includes(cifrada)));
});

test("AC-03: la clave privada no sale en la salida, en otra orden, en ningún fichero ni hacia el servidor", async () => {
  // contract: AC-03.pre1, AC-03.post1
  const e = equipo();
  const textos = [(await e.alta()).texto, (await e.alta()).texto];
  const { pkcs8, formas } = privada(e.caja);
  assert.equal(formas.length, 8);
  const lugares = [
    ...textos,
    ...e.caja.llamadas.map((l) => [l.cmd, ...l.args].join(" ")),
    ...[...ficheros(e.home), ...ficheros(e.root)].map((f) => f.contenido),
    ...e.mcp.cuerpos,
  ];
  assert.ok(lugares.length > 6);
  for (const lugar of lugares) for (const forma of formas) assert.ok(!lugar.includes(forma), "la clave privada se escapa");
  // Es de verdad la pareja de la pública que se registró: con otra, la búsqueda de arriba no probaría nada.
  const { createPrivateKey, sign } = await import("node:crypto");
  const firma = sign(null, Buffer.from("hola"), createPrivateKey({ key: Buffer.from(pkcs8, "base64"), format: "der", type: "pkcs8" }));
  const jwk = { kty: "OKP", crv: "Ed25519", x: e.mcp.altas[0].public_key };
  assert.ok(verify(null, Buffer.from("hola"), createPublicKey({ key: jwk, format: "jwk" }), firma));
});

test("AC-04: la terminal dice que se autoriza en el panel y da su enlace", async () => {
  // contract: AC-04.pre1, AC-04.post1
  const { code, texto } = await equipo().alta();
  assert.equal(code, 0);
  assert.ok(texto.includes(LINK));
  assert.match(texto, /panel/i);
});

test("si el servidor falla, la siguiente alta usa la misma clave", async () => {
  // contract: AC-01.pre1, AC-01.post4
  let caido = true;
  const e = equipo({ mcp: servidor({ fallo: () => caido }) });
  const primera = await e.alta();
  assert.equal(primera.code, 1);
  assert.equal(e.caja.entradas.size, 1);
  const guardada = [...e.caja.entradas.values()];
  caido = false;
  assert.equal((await e.alta()).code, 0);
  assert.deepEqual([...e.caja.entradas.values()], guardada);
});

test("sin tablero native, o sin credencial, lo dice y no crea nada", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const casos = [
    [equipo({ root: proyecto({ boardId: "abc", backend_type: "trello" }) }), /native/],
    [equipo({ root: proyecto({}) }), /tablero/],
    [equipo({ credencial: false }), /specbox login/],
  ];
  for (const [e, motivo] of casos) {
    const { code, texto } = await e.alta();
    assert.equal(code, 1, texto);
    assert.match(texto, motivo);
    assert.equal(e.caja.entradas.size, 0);
    assert.equal(e.mcp.altas.length, 0);
  }
});

test("la huella y la firma son las que comprueba el servidor", async () => {
  // contract: AC-01.pre1, AC-01.post3 — el mismo vector que tests/test_uc_17401_verificador.py
  const { firmar, huella } = await import("../lib/recibo-clave.mjs");
  const vector = JSON.parse(readFileSync(new URL("./fixtures/uc-17401-vector.json", import.meta.url), "utf8"));
  assert.equal(huella(vector.public_key), vector.fingerprint);
  const { generateKeyPairSync } = await import("node:crypto");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const clave = { private_key: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), public_key: publicKey.export({ format: "jwk" }).x };
  const firma = firmar(clave, vector.text);
  assert.match(firma, /^[A-Za-z0-9_-]{86}$/, "base64url sin relleno, como el vector");
  assert.equal(firma.length, vector.signature.length);
  assert.ok(verify(null, Buffer.from(vector.text, "utf8"), publicKey, Buffer.from(firma, "base64url")));
});

test("`specbox recibo` sin orden, o con una que no existe, enseña cómo se usa", async () => {
  for (const args of [["recibo"], ["recibo", "autorizar"]]) {
    const salida = [];
    const code = await run(args, { env: { SPECBOX_HOME: mkdtempSync(join(tmpdir(), "uc-17401-")), LANG: "es_ES.UTF-8" }, print: (l) => salida.push(l), printErr: (l) => salida.push(l) });
    assert.equal(code, 1);
    assert.match(salida.join("\n"), /specbox recibo alta/);
  }
});
