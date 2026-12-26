// Lo que las pruebas de los criterios de `specbox recibo` no miran: con qué base se compara, qué se hace con un recibo
// que el servidor no admite, y lo que pasa si se para la orden o murió otra antes.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { confirmar, cucumber, equipo, escenario, git, leer, proyecto, recibido, recibosGuardados, servidor, UC } from "./helpers/recibo-arnes.mjs";

const TODO_PASA = { "datos/informe.json": cucumber([escenario("AC-01", "suma", 10), escenario("AC-02", "resta", 20), escenario("AC-03", "vacía", 30)]) };

// Las señales se prueban en otro proceso: este mismo fichero, lanzado con la carpeta del proyecto.
if (process.env.RECIBO_HIJO) {
  const e = await equipo(JSON.parse(process.env.RECIBO_HIJO));
  process.exit((await e.orden(UC)).code);
}

/** Confirma `ficheros` en una rama nueva que sale de `desde`, la publica y vuelve a la de la UC. */
function publicar(root, rama, ficheros, desde = "main") {
  const actual = git(root, "branch", "--show-current");
  git(root, "switch", "-q", "-c", rama, desde);
  if (ficheros) confirmar(root, ficheros);
  git(root, "push", "-q", "origin", rama);
  git(root, "switch", "-q", actual);
}

// Revisión por riesgo de US-174: con una rama intermedia de base, la prueba que cambia la UC parecía venir de ella.
test("--base no cambia la rama principal: con main publicada, el examen se compara siempre con ella", async () => {
  const p = proyecto();
  const prueba = `tests/acceptance/features/${UC}.feature`;
  confirmar(p.root, { [prueba]: "otra cosa\n" });
  publicar(p.root, "intermedia", null, `feature/${UC}-carrito`);
  confirmar(p.root, { "precio.txt": "130\n", ...TODO_PASA });
  const e = await equipo(p);
  for (const base of ["intermedia", "origin/intermedia", "no-existe"]) {
    const { code, texto } = await e.orden(UC, "--base", base);
    assert.equal(code, 2, texto);
    assert.match(texto, /origin\/main/);
  }
  assert.equal(existsSync(p.ciDir), false, "no se copia nada");
  const { code, texto } = await e.orden(UC, "--base", "main");
  assert.equal(code, 0, texto);
  assert.deepEqual(recibido(e).exam.from_base, []);
});

test("--base, sin main ni master en origin: una rama publicada, con sus ajustes, que no lleve ya el commit", async () => {
  const p = proyecto({ rama: { "datos/junit.xml": `<testsuite name="${UC}"><testcase name="AC-01 suma"/></testsuite>` } });
  publicar(p.root, "develop", { ".claude/settings.json": JSON.stringify({ specbox: { receipt: { reports: ["informes/*.xml"] } } }) });
  publicar(p.root, "copia", null, `feature/${UC}-carrito`);
  git(p.root, "branch", "local", "main");
  git(p.root, "update-ref", "-d", "refs/remotes/origin/main");
  const e = await equipo(p);
  const sinPrincipal = await e.orden(UC);
  assert.equal(sinPrincipal.code, 2, "una rama main que solo está en este equipo no sirve de base");
  assert.match(sinPrincipal.texto, /--base/);
  for (const [base, porque] of [["copia", /ya lleva este commit/], ["local", /no está en origin/], ["HEAD~1", /no está en origin/], ["no-existe", /no está en origin/]]) {
    const { code, texto } = await e.orden(UC, "--base", base);
    assert.equal(code, 2, texto);
    assert.match(texto, porque);
  }
  assert.equal(existsSync(p.ciDir), false);
  for (const [i, base] of ["develop", "origin/develop"].entries()) {
    const { code, texto } = await e.orden(UC, "--base", base);
    assert.equal(code, 0, texto);
    assert.equal(recibido(e, i + 1).criteria[0].result, "passed", "el informe lo declara develop");
  }
});

test("la regla del examen es la de la rama base, no la que lleve la UC", async () => {
  const REGLA = ".claude/hooks/lib/examen-patrones.mjs";
  const regla = (version, guardas) => `export default ${JSON.stringify({ version, configuracion_de_pruebas: [], ci_local: ["scripts/**"], carpetas_compartidas: ["steps"], guardas })};\n`;
  const p = proyecto({ rama: { ...TODO_PASA, "candado.txt": "x\n" } });
  git(p.root, "switch", "-q", "main");
  confirmar(p.root, { [REGLA]: regla("2020-01-01.1", ["candado.txt"]) });
  git(p.root, "push", "-q", "origin", "main");
  git(p.root, "switch", "-q", `feature/${UC}-carrito`);
  git(p.root, "merge", "-q", "--no-edit", "main");
  confirmar(p.root, { [REGLA]: regla("2099-01-01.1", []) });
  const e = await equipo(p);
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 0, texto);
  const { exam } = recibido(e);
  assert.equal(exam.rule_version, "2020-01-01.1");
  assert.equal(exam.files.find((f) => f.path === "candado.txt")?.kind, "guardas");
});

/** El servidor contesta a submit_receipt que no, con ese código. */
function rechaza(mcp, code) {
  const { fetchImpl } = mcp;
  mcp.fetchImpl = async (url, init) => {
    const { id, params } = JSON.parse(init.body);
    if (params?.name !== "submit_receipt") return fetchImpl(url, init);
    mcp.recibos.push(params.arguments);
    const result = { structuredContent: { success: false, error: "no vale", code } };
    const cabeceras = { get: (h) => ({ "mcp-session-id": "s1", "content-type": "application/json" })[h] ?? null };
    return { status: 200, headers: cabeceras, text: async () => JSON.stringify({ jsonrpc: "2.0", id, result }) };
  };
  return () => { mcp.fetchImpl = fetchImpl; };
}

test("un recibo que no vale no se manda dos veces; si lo que falla es el servidor o la clave, sí", async () => {
  const p = proyecto({ rama: TODO_PASA });
  const mcp = servidor();
  const e = await equipo(p, { mcp });
  const admite = rechaza(mcp, "RECEIPTS_NOT_READY");
  const primero = await e.orden(UC);
  assert.equal(primero.code, 3, primero.texto);
  assert.match(primero.texto, /RECEIPTS_NOT_READY/);
  admite();
  rechaza(mcp, "RECEIPT_SUPERSEDED");
  const segundo = await e.orden("enviar");
  assert.equal(segundo.code, 3, segundo.texto);
  assert.match(segundo.texto, /RECEIPT_SUPERSEDED/);
  const tercero = await e.orden("enviar");
  assert.equal(tercero.code, 0, tercero.texto);
  assert.equal(mcp.recibos.length, 2);
  const [guardado] = recibosGuardados(p.root).map((f) => JSON.parse(readFileSync(join(p.root, ".quality/recibos", f), "utf8")));
  assert.deepEqual([guardado.rejected, guardado.sent_at], ["RECEIPT_SUPERSEDED", null]);
});

test("lanzada desde un hook o desde otro CI, el de la copia no hereda nada que apunte a la carpeta de trabajo", async () => {
  const p = proyecto({ rama: { "scripts/ci-local.sh": "env >\"$SPECBOX_RECIBO_ORIGEN/../entorno\"\nexit 1\n" } });
  const heredadas = { CLAUDE_PROJECT_DIR: p.root, GIT_DIR: join(p.root, ".git"), GIT_WORK_TREE: p.root, GIT_INDEX_FILE: join(p.root, ".git/index") };
  const e = await equipo(p);
  Object.assign(e.env, heredadas);
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 1, texto);
  const entorno = leer(join(p.root, ".."), "entorno").split("\n");
  assert.deepEqual(entorno.filter((l) => Object.keys(heredadas).some((v) => l.startsWith(`${v}=`))), []);
});

test("con SIGTERM sale con 143 y mata el CI aunque no quiera parar", async () => {
  const terco = "trap '' TERM\npwd -P >\"$SPECBOX_RECIBO_ORIGEN/../carpeta\"\necho $$ >\"$SPECBOX_RECIBO_ORIGEN/../pid\"\nwhile :; do sleep 0.2; done\n";
  const p = proyecto({ rama: { "scripts/ci-local.sh": terco } });
  const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NODE_TEST_CONTEXT: "", RECIBO_HIJO: JSON.stringify(p) }, stdio: "ignore" });
  const fin = new Promise((listo) => hijo.on("exit", (code, senal) => listo(code ?? senal)));
  const apunte = join(p.root, "..", "pid");
  for (const tope = Date.now() + 20_000; !existsSync(apunte) || !leer(apunte, ""); await new Promise((r) => setTimeout(r, 50))) assert.ok(Date.now() < tope, "no llega");
  const pid = Number(leer(apunte, ""));
  hijo.kill("SIGTERM");
  assert.equal(await fin, 143);
  assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  assert.equal(existsSync(leer(join(p.root, ".."), "carpeta")), false);
  assert.deepEqual(recibosGuardados(p.root), []);
});

test("borra las copias que dejó una orden que murió, y no la de una que sigue", async () => {
  const p = proyecto({ rama: TODO_PASA });
  const muerta = join(p.tmp, "specbox-recibo-99999999-abcdef");
  const viva = join(p.tmp, `specbox-recibo-${process.pid}-abcdef`);
  for (const carpeta of [muerta, viva]) mkdirSync(join(carpeta, "tienda"), { recursive: true });
  const { code, texto } = await (await equipo(p)).orden(UC);
  assert.equal(code, 0, texto);
  assert.deepEqual([existsSync(muerta), existsSync(viva)], [false, true]);
});

test("el id de una UC con letra va en minúscula, como en el tablero, y sin remoto la carpeta tiene que servir de nombre", async () => {
  const p = proyecto();
  assert.match((await (await equipo(p)).orden("uc-501A")).texto, /UC-501a /);
  git(p.root, "remote", "remove", "origin");
  renameSync(p.root, `${p.root} nueva`);
  const e = await equipo({ ...p, root: `${p.root} nueva` });
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 2, texto);
  assert.match(texto, /«tienda nueva»/);
});
