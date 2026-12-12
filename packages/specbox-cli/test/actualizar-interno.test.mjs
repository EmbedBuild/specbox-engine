// UC-16007 — las órdenes internas que usa la extensión de VSCode: `_actualizar` (la misma actualización que
// `specbox actualizar`, con su informe en JSON y un motivo cuando no se puede) y `_skills_enlazar` (los
// enlaces de skills tras mover la copia con el aviso de siempre).
import assert from "node:assert/strict";
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { entornoDeLaExtension, runInternal } from "../lib/internal.mjs";
import { harness } from "./helpers/actualizar-arnes.mjs";

/** Lanza una orden interna con la entrada dada sobre el arnés; devuelve { code, respuesta }. */
async function interna(h, command, entrada, extra = {}) {
  const respuestas = [];
  const code = await runInternal(command, {
    config: {}, store: null, account: null, home: h.repo.home, fetchImpl: h.deps.fetchImpl,
    readInput: async () => entrada, out: (v) => respuestas.push(v), deps: { ...h.deps, ...extra },
  });
  return { code, respuesta: respuestas.at(-1) };
}

test("AC-01: _actualizar --comprobar da el informe con la pieza del proyecto, sin tocar nada y sin `code`", async () => {
  const h = harness({ extension: null });
  const antes = h.huellas();
  const { code, respuesta } = await interna(h, "_actualizar", { project_root: h.root, comprobar: true, extension_version: "6.59.1" });
  assert.equal(code, 0);
  assert.equal(respuesta.ok, true);
  assert.equal(respuesta.informe.modo, "comprobar");
  assert.deepEqual([respuesta.informe.piezas.proyecto.accion, respuesta.informe.piezas.proyecto.antes], ["actualizar", "6.59.1"]);
  assert.equal(respuesta.informe.piezas.extension.antes, "6.59.1", "la versión la da la extensión");
  assert.ok(!h.calls.some((c) => c[0] === "code"), "no hace falta code");
  assert.deepEqual(h.huellas(), antes);
});

test("AC-03: _actualizar hace la misma actualización que la orden y da la ruta del informe; la extensión no se toca", async () => {
  const h = harness({ extension: "6.59.1" });
  const { code, respuesta } = await interna(h, "_actualizar", { project_root: h.root, extension_version: "6.59.1", lang: "es-ES" });
  assert.equal(code, 0, JSON.stringify(respuesta));
  assert.equal(respuesta.informe.modo, "actualizar");
  assert.equal(readFileSync(join(h.root, ".claude/hooks/a.mjs"), "utf8"), "// a v2\n");
  assert.ok(existsSync(respuesta.informe.fichero.md));
  assert.match(readFileSync(respuesta.informe.fichero.md, "utf8"), /Te queda/, "en el idioma de VSCode");
  assert.equal(respuesta.informe.piezas.extension.estado, "desde_extension");
  assert.ok(!h.calls.some((c) => c[0] === "code" && c[1] === "--install-extension"));
});

test("_actualizar sin red: ok false con motivo «sin_ultima» y nada tocado", async () => {
  const h = harness({ red: false });
  const antes = h.huellas();
  const { respuesta } = await interna(h, "_actualizar", { project_root: h.root, comprobar: true });
  assert.deepEqual([respuesta.ok, respuesta.motivo, respuesta.informe], [false, "sin_ultima", null]);
  assert.deepEqual(h.huellas(), antes);
});

test("_actualizar con el cerrojo que escribe la extensión: motivo «en_marcha» y nada tocado", async () => {
  const h = harness();
  // El mismo formato que escribe vscode-extension/src/actualizar.ts (tomarCerrojo), con un proceso vivo
  // (el de la extensión); uno muerto da el cerrojo por abandonado.
  writeFileSync(join(h.repo.home, "actualizar.lock"), JSON.stringify({ pid: process.ppid, hora: new Date().toISOString() }));
  const antes = h.huellas();
  const { respuesta } = await interna(h, "_actualizar", { project_root: h.root });
  assert.deepEqual([respuesta.ok, respuesta.motivo], [false, "en_marcha"]);
  assert.deepEqual(h.huellas(), antes);
});

test("_actualizar con una CLI anterior se relanza con la entrada y deja que responda la relanzada", async () => {
  const h = harness({ version: "6.58.1" });
  const relanzadas = [];
  const entrada = { project_root: h.root, comprobar: true, extension_version: "6.59.1" };
  const { code, respuesta } = await interna(h, "_actualizar", entrada, {
    relanzar: (args) => {
      relanzadas.push(args);
      return 0;
    },
  });
  assert.equal(code, 0);
  assert.equal(respuesta, undefined, "la respuesta la escribe la relanzada");
  assert.deepEqual(relanzadas[0].argv, ["_actualizar"]);
  assert.deepEqual(JSON.parse(relanzadas[0].input), entrada);
  assert.equal(relanzadas[0].version, "6.59.2");
});

test("AC-04: _skills_enlazar deja la carpeta de skills como la orden: las nuevas enlazadas y sin las retiradas", async () => {
  const h = harness({ copiaEn: "v6.59.2" });
  const { code, respuesta } = await interna(h, "_skills_enlazar", { desde: "6.59.1" });
  assert.equal(code, 0, JSON.stringify(respuesta));
  assert.equal(respuesta.version, "6.59.2");
  assert.ok(respuesta.enlazadas.includes("nueva"), JSON.stringify(respuesta));
  assert.ok(respuesta.quitadas.includes("vieja"), JSON.stringify(respuesta));
  assert.ok(lstatSync(join(h.skills, "nueva")).isSymbolicLink() || existsSync(join(h.skills, "nueva", "SKILL.md")));
  assert.ok(!existsSync(join(h.skills, "vieja")));
  assert.equal(readFileSync(join(h.skills, "mia/SKILL.md"), "utf8"), "mía\n", "lo propio no se toca");
});

test("_skills_enlazar sin copia gestionada: ok false y nada tocado", async () => {
  const h = harness({ sinCopia: true });
  const { code, respuesta } = await interna(h, "_skills_enlazar", {});
  assert.deepEqual([code, respuesta.ok, respuesta.reason], [1, false, "sin_copia"]);
});

test("el entorno de la extensión pone delante la carpeta de node, una vez", () => {
  const env = entornoDeLaExtension({ PATH: ["/usr/bin", "/bin"].join(delimiter) }, "/opt/node/bin");
  assert.equal(env.PATH, ["/opt/node/bin", "/usr/bin", "/bin"].join(delimiter));
  assert.equal(entornoDeLaExtension(env, "/opt/node/bin").PATH, env.PATH);
});
