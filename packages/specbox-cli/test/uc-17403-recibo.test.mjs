// UC-17403 (US-174) — `specbox recibo UC-XXX`: repite el CI entero en una copia limpia del commit, firma el resultado de
// cada criterio y lo envía. El CI de estas pruebas es el del estándar, de verdad; el servidor y el llavero, de mentira.
//
// El contrato está en .quality/evidence/UC-17403/acceptance/contract.json. Que un recibo en rojo no marca ningún
// criterio en el servidor, en tests/test_uc_17403_recibo.py; la guarda de la PR, en tests/hooks/uc-17403-recibo.test.mjs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  confirmar, CRITERIOS, cucumber, equipo, ENLACE, escenario, escribir, git, leer, lineas, proyecto, recibido, recibosGuardados, servidor, UC, vecino,
} from "./helpers/recibo-arnes.mjs";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const TODO_PASA = { "datos/informe.json": cucumber([escenario("AC-01", "suma", 10), escenario("AC-02", "resta", 20), escenario("AC-03", "vacía", 30)]) };
const porId = (recibo) => Object.fromEntries(recibo.criteria.map((c) => [c.id, c]));

// Ctrl+C se prueba en otro proceso: este mismo fichero, lanzado con la carpeta del proyecto.
if (process.env.UC17403_HIJO) {
  const e = await equipo(JSON.parse(process.env.UC17403_HIJO));
  process.exit((await e.orden(UC)).code);
}

test("AC-01: pasa el CI entero en una copia nueva del commit, sin nada de la carpeta de trabajo, y la borra", async () => {
  // contract: AC-01.pre1, AC-01.pre2, AC-01.post1, AC-01.post2, AC-01.post3, AC-01.post4
  const p = proyecto({ rama: TODO_PASA });
  escribir(p.root, { "precio.txt": "999\n", ".env": "SECRETO=1\n", "borrador.txt": "x\n", ".git/hooks/pre-commit": "#!/bin/sh\nexit 1\n" });
  git(p.root, "config", "core.autocrlf", "input");
  escribir(p.base, { "tienda/inicio.json": "{}", "tienda/fin": "ok 1" });
  const e = await equipo(p);
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 0, texto);

  const carpeta = leer(p.ciDir, "visto-carpeta");
  assert.notEqual(carpeta, p.root);
  assert.equal(existsSync(carpeta), false, "la copia se borra al terminar");
  assert.deepEqual(readdirSync(p.tmp).sort(), ["ci-local", "home", "remoto.git", "tienda-orq"], "no queda ninguna carpeta");
  const [commit, rama, ...remotas] = lineas(p.ciDir, "visto-git").map((l) => l.trim());
  assert.deepEqual([commit, rama], [p.commit, `feature/${UC}-carrito`]);
  assert.ok(remotas.includes("origin/main"), "la puerta de desviación compara con la rama base");
  assert.equal(leer(p.ciDir, "visto-precio"), "120", "el commit, no lo que hay sin confirmar");
  const ficheros = lineas(p.ciDir, "visto-ficheros");
  for (const f of [".env", "borrador.txt"]) assert.ok(!ficheros.includes(f), f);
  assert.equal(leer(p.ciDir, "visto-hooks"), "");
  assert.doesNotMatch(leer(p.ciDir, "visto-config"), /autocrlf|insteadof/i);
  assert.match(leer(p.ciDir, "visto-config"), /remote\.origin\.url=https:\/\/github\.com\/Acme\/tienda\.git/);
  assert.deepEqual([leer(p.base, "tienda/inicio.json"), leer(p.base, "tienda/fin")], ["{}", "ok 1"], "el estado del CI de la carpeta de trabajo");
  assert.equal(git(p.root, "status", "--porcelain", "precio.txt"), "M precio.txt", "lo que había sin confirmar sigue ahí");
});

test("avisa de lo que queda fuera", async () => {
  // Caso límite 7. contract: AC-01.pre2, AC-01.post2
  const p = proyecto({ rama: TODO_PASA });
  escribir(p.root, { "precio.txt": "999\n", "borrador.txt": "x\n" });
  const { code, texto } = await (await equipo(p)).orden(UC);
  assert.equal(code, 0, texto);
  assert.match(texto, /sin confirmar/i);
  for (const f of ["precio.txt", "borrador.txt"]) assert.ok(texto.includes(f), f);
});

test("AC-02: cada criterio con la huella de su texto, sus escenarios y su resultado, y el recibo con sus campos justos", async () => {
  // contract: AC-02.pre1, AC-02.post1, AC-02.post2, AC-02.post3
  const p = proyecto({ rama: { "datos/informe.json": cucumber([escenario("AC-01", "suma", 10), escenario("AC-01", "suma con IVA", 14), escenario("AC-02", "resta", 20, "failed")]) } });
  const e = await equipo(p);
  const antes = Date.now();
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 0, texto);
  const recibo = recibido(e);
  assert.deepEqual(Object.keys(recibo).sort(), ["blocks", "board_id", "commit", "criteria", "duration_s", "exam", "format", "neighbors", "repo", "result", "started_at", "uc_id", "verifier", "version"]);
  assert.deepEqual(recibo.criteria, [
    { id: "AC-01", text_hash: CRITERIOS[0].text_hash, result: "passed", scenarios: [{ name: "suma", result: "passed" }, { name: "suma con IVA", result: "passed" }] },
    { id: "AC-02", text_hash: CRITERIOS[1].text_hash, result: "failed", scenarios: [{ name: "resta", result: "failed" }] },
    { id: "AC-03", text_hash: CRITERIOS[2].text_hash, result: "no_test", scenarios: [] },
  ]);
  const { format, board_id: tablero, uc_id: uc, repo, commit, result, version, neighbors } = recibo;
  assert.deepEqual({ format, tablero, uc, repo, commit, result, version, neighbors }, {
    format: 1, tablero: "Acme/tienda", uc: UC, repo: "Acme/tienda", commit: p.commit, result: "green", version: VERSION, neighbors: [],
  });
  assert.equal(recibo.verifier, e.mcp.recibos[0].fingerprint);
  const { board_id: b, uc_id: u, repo: r } = e.mcp.recibos[0];
  assert.deepEqual([b, u, r], ["Acme/tienda", UC, "Acme/tienda"]);
  assert.ok(Date.parse(recibo.started_at) >= antes - 1000 && Date.parse(recibo.started_at) <= Date.now());
  assert.ok(recibo.duration_s > 0 && recibo.duration_s < (Date.now() - antes) / 1000 + 1);
  assert.deepEqual(recibo.blocks.map((x) => [x.name, x.state]), [["pruebas", "ok"], ["aceptacion", "ok"]]);
  const examen = recibo.exam.files.find((f) => f.path === `tests/acceptance/features/${UC}.feature`);
  assert.equal(examen?.blob, git(p.root, "rev-parse", `HEAD:tests/acceptance/features/${UC}.feature`));
  assert.ok(recibo.exam.files.some((f) => f.path === "scripts/ci-local.sh"), "el CI local también es examen");
  assert.ok(recibo.exam.rule_version);
  assert.deepEqual([recibo.exam.from_base, recibo.exam.on_github], [[], false]);
});

test("dos navegadores y saltados", async () => {
  // Caso límite 9. contract: AC-02.pre1, AC-02.post1, AC-02.post4
  const p = proyecto({ rama: { "datos/informe.json": cucumber([
    escenario("AC-01", "falla en Safari", 10, "passed", "failed"),
    escenario("AC-02", "solo en Chrome", 20, "passed", "skipped"),
    escenario("AC-03", "pasa", 30), escenario("AC-03", "saltado en los dos", 34, "skipped"),
  ]) } });
  const e = await equipo(p);
  await e.orden(UC);
  const c = porId(recibido(e));
  assert.deepEqual([c["AC-01"].result, c["AC-01"].scenarios], ["failed", [{ name: "falla en Safari", result: "failed" }]]);
  assert.deepEqual([c["AC-02"].result, c["AC-02"].scenarios], ["passed", [{ name: "solo en Chrome", result: "passed" }]]);
  assert.notEqual(c["AC-03"].result, "passed", "uno saltado no cuenta como pasado");
  assert.deepEqual(c["AC-03"].scenarios, [{ name: "pasa", result: "passed" }, { name: "saltado en los dos", result: "skipped" }]);
});

test("dos ejemplos que se llaman igual son dos escenarios, y los de otra UC no cuentan", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const otra = JSON.parse(cucumber([escenario("AC-02", "de otra UC", 5)], { uc: "UC-5010", uri: "tests/acceptance/features/UC-5010.feature" }));
  const suya = JSON.parse(cucumber([escenario("AC-01", "suma", 10), escenario("AC-01", "suma", 11, "failed")]));
  const p = proyecto({ rama: { "datos/informe.json": JSON.stringify([...suya, ...otra]) } });
  const e = await equipo(p);
  await e.orden(UC);
  const c = porId(recibido(e));
  assert.deepEqual(c["AC-01"].scenarios, [{ name: "suma", result: "passed" }, { name: "suma", result: "failed" }]);
  assert.equal(c["AC-01"].result, "failed");
  assert.equal(c["AC-02"].result, "no_test");
});

test("un JUnit declarado en la rama base cuenta; uno que está en git, no", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const caso = (nombre, dentro = "") => `<testcase name="${nombre}" classname="tests/uc-501-carrito.test.ts" time="0.1">${dentro}</testcase>`;
  const xml = `<?xml version="1.0"?><testsuites><testsuite name="tests/uc-501-carrito.test.ts">${caso("AC-01: suma &gt; 0")}${caso("AC-02: resta", '<failure message="x">no</failure>')}${caso("AC-03: vacía", "<skipped/>")}${caso("sin criterio")}</testsuite><testsuite name="tests/uc-5010.test.ts"><testcase name="AC-03: de otra" classname="tests/uc-5010.test.ts"/></testsuite></testsuites>`;
  const p = proyecto({ ajustes: { reports: ["informes/*.xml"] }, rama: { "datos/junit.xml": xml } });
  const e = await equipo(p);
  await e.orden(UC);
  const c = porId(recibido(e));
  assert.deepEqual(c["AC-01"], { id: "AC-01", text_hash: CRITERIOS[0].text_hash, result: "passed", scenarios: [{ name: "AC-01: suma > 0", result: "passed" }] });
  assert.equal(c["AC-02"].result, "failed");
  assert.deepEqual([c["AC-03"].result, c["AC-03"].scenarios], ["no_test", [{ name: "AC-03: vacía", result: "skipped" }]]);

  git(p.root, "rm", "-q", "datos/junit.xml");
  escribir(p.root, { "informes/escrito.xml": xml });
  git(p.root, "add", "-f", "informes/escrito.xml");
  confirmar(p.root, {}, "test: un informe escrito a mano");
  await e.orden(UC);
  assert.deepEqual(recibido(e, 2).criteria.map((x) => x.result), ["no_test", "no_test", "no_test"]);
});

test("AC-03: dos pasadas del mismo commit dicen lo mismo, aunque los escenarios salgan en otro orden", async () => {
  // contract: AC-03.pre1, AC-03.post1
  const todos = [escenario("AC-01", "suma", 10), escenario("AC-01", "suma con IVA", 14), escenario("AC-02", "resta", 20, "failed"), escenario("AC-03", "vacía", 30)];
  const alReves = JSON.stringify(JSON.parse(cucumber([...todos].reverse())).reverse());
  const p = proyecto({ rama: { "datos/informe.json": cucumber(todos), "datos/informe-al-reves.json": alReves } });
  const e = await equipo(p);
  await e.orden(UC);
  const primero = recibido(e);
  writeFileSync(join(p.base, "al-reves"), "");
  await e.orden(UC);
  const segundo = recibido(e, 2);
  for (const campo of ["commit", "criteria", "exam", "neighbors", "result"]) assert.deepEqual(segundo[campo], primero[campo], campo);
});

test("AC-04: con el CI en rojo, el recibo dice qué bloque falló, se envía y la orden termina con código 1", async () => {
  // contract: AC-04.pre1, AC-04.post1
  const p = proyecto({ rama: { ...TODO_PASA, falla: "x\n" } });
  const e = await equipo(p);
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 1, texto);
  assert.match(texto, /pruebas/);
  const recibo = recibido(e);
  assert.equal(recibo.result, "red");
  assert.deepEqual(recibo.blocks.map((x) => [x.name, x.state]), [["pruebas", "fallo"], ["aceptacion", "ok"]]);
  assert.equal(existsSync(leer(p.ciDir, "visto-carpeta")), false, "también en rojo se borra la copia");
});

test("AC-05: el repositorio de al lado, en su sitio y en su commit", async () => {
  // contract: AC-05.pre1, AC-05.post1, AC-05.post2
  const p = proyecto({ ajustes: { neighbors: ["../api", "../.."] }, rama: TODO_PASA });
  const api = vecino(join(p.orquestador, "repositorios/api"), "api confirmada", { remoto: "Acme/api" });
  const orquestador = vecino(p.orquestador, "orquestador");
  escribir(p.orquestador, { "repositorios/api/marca.txt": "api sin confirmar\n" });
  const e = await equipo(p);
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 0, texto);
  assert.deepEqual(lineas(p.ciDir, "visto-vecinos"), ["api confirmada", "orquestador"]);
  assert.deepEqual(recibido(e).neighbors, [
    { name: "api", repo: "Acme/api", commit: api, branch: "main" },
    { name: "tienda-orq", repo: null, commit: orquestador, branch: "main" },
  ]);
  assert.equal(existsSync(leer(p.ciDir, "visto-carpeta")), false);
});

test("el vecino en su rama", async () => {
  // Caso límite 10. contract: AC-05.pre1, AC-05.post2
  const p = proyecto({ ajustes: { neighbors: ["../api"] }, rama: TODO_PASA });
  const commit = vecino(join(p.orquestador, "repositorios/api"), "a medias", { remoto: "Acme/api", rama: "feature/UC-502-precios" });
  const e = await equipo(p);
  const { texto } = await e.orden(UC);
  assert.deepEqual(recibido(e).neighbors, [{ name: "api", repo: "Acme/api", commit, branch: "feature/UC-502-precios" }]);
  assert.match(texto, /feature\/UC-502-precios/, "la terminal también lo dice");
});

test("espera su turno", async () => {
  // Caso límite 8. contract: AC-01.pre1, AC-01.post1
  const otro = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  try {
    const p = proyecto({ docker: true, rama: TODO_PASA });
    const enMarcha = { nombre: "API de Otra", ruta: "/otra", commit: "abc1234", pid: otro.pid, inicio: 1, bloques: ["base"], completo: true, docker: ["base"] };
    escribir(p.base, { "otra/inicio.json": JSON.stringify(enMarcha) });
    const agotado = await (await equipo(p, { deps: { turno: { topeMs: 300, cadaMs: 50 } } })).orden(UC);
    assert.equal(agotado.code, 2, agotado.texto);
    assert.match(agotado.texto, /API de Otra/);
    assert.equal(existsSync(p.ciDir), false, "no llegó a lanzar el CI");

    setTimeout(() => writeFileSync(join(p.base, "otra/fin"), "ok 9"), 1500);
    const e = await equipo(p, { deps: { turno: { topeMs: 60_000, cadaMs: 50 } } });
    const antes = Date.now();
    const { code, texto } = await e.orden(UC);
    assert.equal(code, 0, texto);
    assert.match(texto, /API de Otra/);
    assert.ok(recibido(e).duration_s < (Date.now() - antes) / 1000 - 1, "la espera no cuenta en la duración");
  } finally {
    otro.kill();
  }
});

test("quien no usa Docker no espera, y un CI que murió sin terminar no cuenta", async () => {
  const p = proyecto({ rama: TODO_PASA });
  escribir(p.base, { "otra/inicio.json": JSON.stringify({ nombre: "Otra", pid: process.pid, inicio: 1, bloques: ["base"], docker: ["base"] }) });
  assert.equal((await (await equipo(p, { deps: { turno: { topeMs: 100, cadaMs: 20 } } })).orden(UC)).code, 0);
  const q = proyecto({ docker: true, rama: TODO_PASA });
  escribir(q.base, { "otra/inicio.json": JSON.stringify({ nombre: "Otra", pid: 999_999_9, inicio: 1, bloques: ["base"], docker: ["base"] }) });
  assert.equal((await (await equipo(q, { deps: { turno: { topeMs: 100, cadaMs: 20 } } })).orden(UC)).code, 0);
});

test("AC-01: con Ctrl+C para el CI, borra la copia y no deja recibo", async () => {
  // contract: AC-01.pre1, AC-01.post3
  const p = proyecto({ rama: { ...TODO_PASA, tarda: "x\n" } });
  const hijo = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, NODE_TEST_CONTEXT: "", UC17403_HIJO: JSON.stringify(p) }, stdio: "ignore" });
  const fin = new Promise((listo) => hijo.on("exit", (code, senal) => listo(code ?? senal)));
  const espera = async (que, ms = 20_000) => {
    for (const tope = Date.now() + ms; !que(); await new Promise((r) => setTimeout(r, 50))) assert.ok(Date.now() < tope, "no llega");
  };
  await espera(() => existsSync(join(p.ciDir, "visto-vecinos")));
  const carpeta = leer(p.ciDir, "visto-carpeta");
  const { pid } = JSON.parse(leer(p.ciDir, "inicio.json"));
  hijo.kill("SIGINT");
  assert.equal(await fin, 130);
  assert.equal(existsSync(carpeta), false);
  await espera(() => { try { process.kill(pid, 0); return false; } catch { return true; } }, 5000);
  assert.deepEqual(recibosGuardados(p.root), []);
});

test("antes de copiar nada dice qué falta, con código 2", async () => {
  const falta = async (p, opciones, uc = UC) => {
    const e = await equipo(p, opciones);
    const { code, texto } = await e.orden(uc);
    assert.equal(code, 2, texto);
    assert.equal(existsSync(p.ciDir), false, texto);
    assert.equal(e.mcp.recibos.length, 0);
    return texto;
  };
  assert.match(await falta(proyecto(), { alta: false }), /specbox recibo alta/);
  const pendiente = await falta(proyecto(), { autorizado: false });
  assert.ok(pendiente.includes(ENLACE), pendiente);
  assert.match(await falta(proyecto({ estandar: false })), /ci-local/);
  assert.match(await falta(proyecto(), {}, "UC-999"), /UC-999/);
  assert.match(await falta(proyecto({ ajustes: { neighbors: ["../api"] } })), /\.\.\/api/);
  const sinTablero = proyecto();
  rmSync(join(sinTablero.root, ".claude/project-config.json"));
  assert.match(await falta(sinTablero, { alta: false }), /tablero/);
  const revocado = proyecto();
  const e = await equipo(revocado);
  for (const huella of e.mcp.estados.keys()) e.mcp.estados.set(huella, "revoked");
  const { code, texto } = await e.orden(UC);
  assert.deepEqual([code, e.mcp.estados.size], [2, 1], "no crea otra clave por su cuenta");
  assert.match(texto, /specbox recibo alta/);
});

test("si el servidor no responde al enviarlo, el recibo queda guardado y «enviar» lo manda igual", async () => {
  // contract: AC-02.pre1, AC-02.post3
  const p = proyecto({ rama: TODO_PASA });
  const mcp = servidor();
  const e = await equipo(p, { mcp });
  mcp.caido = true;
  const { code, texto } = await e.orden(UC);
  assert.equal(code, 3, texto);
  assert.match(texto, /specbox recibo enviar/);
  assert.equal(recibosGuardados(p.root).length, 1);
  assert.equal(git(p.root, "status", "--porcelain", ".quality/recibos"), "", "no se ofrece para confirmar");
  mcp.caido = false;
  const envio = await e.orden("enviar");
  assert.equal(envio.code, 0, envio.texto);
  assert.equal(recibido(e).commit, p.commit);
  await e.orden("enviar");
  assert.equal(mcp.recibos.length, 1, "lo que ya llegó no se manda otra vez");
});
