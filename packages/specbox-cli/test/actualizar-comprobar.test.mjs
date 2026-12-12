// UC-16001 — `specbox actualizar --comprobar` dice qué cambiaría sin tocar nada.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseArgs } from "../bin/specbox.mjs";
import { runActualizar } from "../lib/actualizar.mjs";
import { ultimaPublicada } from "../lib/version-publicada.mjs";
import { harness, realRun } from "./helpers/actualizar-arnes.mjs";
import { engineRepo } from "./helpers/engine-repo.mjs";

const comprobar = (h, argv = ["actualizar", "--comprobar"]) =>
  runActualizar({ ...parseArgs(argv), comprobar: true, projectRoot: h.root, argv }, h.deps);

test("AC-01: --comprobar enseña la versión de cada pieza y la última publicada", async () => {
  const h = harness({ extension: "6.59.2" });
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /6\.59\.2/);
  assert.match(text, /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /CLI instalada\s+6\.58\.1 → 6\.59\.2/);
  assert.match(text, /Extensión de VSCode\s+6\.59\.2 \(al día\)/);
  assert.match(text, /Hooks del proyecto\s+6\.59\.1 → 6\.59\.2/);
});

test("AC-02: --comprobar lista skills y hooks y no cambia nada", async () => {
  const h = harness();
  const antes = h.huellas();
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /Skills\s+\+1 ~1 −1/);
  assert.match(text, /nueva/);
  assert.match(text, /plan/);
  assert.match(text, /vieja/);
  assert.match(text, /1 se escribirían/); // a.mjs
  assert.match(text, /1 retocado se conservaría/); // b.mjs
  assert.match(text, /1 ya no se publica/); // z.mjs
  assert.match(text, /no se ha tocado nada/);
  assert.deepEqual(h.huellas(), antes);
});

test("AC-03: sin red, «no se pudo saber la última versión», código 1 y nada tocado", async () => {
  const h = harness({ red: false });
  const antes = h.huellas();
  const code = await comprobar(h);
  assert.equal(code, 1);
  assert.match(h.out.join("\n"), /no se pudo saber la última versión/);
  assert.deepEqual(h.huellas(), antes);
  assert.ok(!h.calls.some((c) => c[0] === "npm" || c[0] === "code"), "no mira las piezas");
});

test("AC-04: una CLI anterior se relanza con la última antes de mirar nada", async () => {
  const h = harness({ version: "6.58.1" });
  const antes = h.huellas();
  const code = await comprobar(h);
  assert.equal(code, 0);
  const relanzada = h.calls.find((c) => c[0] === "relanzar");
  assert.deepEqual(relanzada, ["relanzar", "6.59.2", "actualizar", "--comprobar", "1"]);
  assert.ok(!h.calls.some((c) => c[0] === "npm" || c[0] === "code"), "no mira las piezas antes de relanzar");
  assert.deepEqual(h.huellas(), antes);
});

test("AC-04: el informe dice qué versión de la orden hizo el trabajo y desde cuál se relanzó", async () => {
  const h = harness({ env: { SPECBOX_ACTUALIZAR_RELANZADA: "1", SPECBOX_ACTUALIZAR_DESDE: "6.58.1" } });
  await comprobar(h);
  assert.match(h.out.join("\n"), /orden 6\.59\.2 \(relanzada desde 6\.58\.1\)/);
});

test("la relanzada no entra en bucle: si sigue siendo anterior, para con «no se pudo usar la X»", async () => {
  const h = harness({ version: "6.58.1", env: { SPECBOX_ACTUALIZAR_RELANZADA: "1" } });
  const code = await comprobar(h);
  assert.equal(code, 1);
  assert.match(h.out.join("\n"), /no se pudo usar la 6\.59\.2/);
  assert.ok(!h.calls.some((c) => c[0] === "relanzar"));
});

test("sin piezas instaladas: cada pieza sale «no instalada», sin error", async () => {
  const h = harness({ sinCopia: true, cliGlobal: null, extension: null });
  const code = await comprobar(h);
  const text = h.out.join("\n");
  assert.equal(code, 0, text);
  assert.match(text, /Copia del engine\s+no instalada/);
  assert.match(text, /CLI instalada\s+no instalada/);
  assert.match(text, /Extensión de VSCode\s+no instalada, o falta la orden code en el PATH/, "UC-16007: sin code no se sabe; dice cómo ponerla");
  assert.doesNotMatch(text, /ERR/);
});

test("prerelease y fuentes distintas: se ignoran las prereleases y se usa la menor, con las dos en el informe", async () => {
  const repo = engineRepo({ sinCopia: true });
  const run = (cmd, args) => realRun(cmd, args);
  const beta = await ultimaPublicada({ fetchImpl: async () => ({ ok: true, json: async () => ({ version: "6.60.0-beta.1" }) }), run, url: repo.origin });
  assert.equal(beta.version, "6.59.2");
  assert.equal(beta.npm, null);
  const distintas = await ultimaPublicada({ fetchImpl: async () => ({ ok: true, json: async () => ({ version: "6.59.1" }) }), run, url: repo.origin });
  assert.deepEqual([distintas.version, distintas.npm, distintas.etiqueta], ["6.59.1", "6.59.1", "6.59.2"]);
  const h = harness({ npmLatest: "6.59.1" });
  await comprobar(h);
  assert.match(h.out.join("\n"), /npm 6\.59\.1 · etiqueta v6\.59\.2/);
});

test("ruta con espacios y acentos: la relanzada recibe la ruta intacta", async () => {
  const base = mkdtempSync(join(tmpdir(), "Mi Proyecto Señalado ñ "));
  const h = harness({ version: "6.58.1", base });
  const argv = ["actualizar", "--comprobar", "--project", h.root];
  await runActualizar({ ...parseArgs(argv), comprobar: true, projectRoot: h.root, argv }, h.deps);
  const relanzada = h.calls.find((c) => c[0] === "relanzar");
  assert.ok(relanzada.includes(h.root), `la ruta llega entera: ${relanzada}`);
  assert.match(h.root, /Mi Proyecto Señalado ñ/);
});

test("parseArgs entiende actualizar y sus opciones en español y en inglés", () => {
  const es = parseArgs(["actualizar", "--comprobar", "--satelites", "--todos", "--rama"]);
  assert.deepEqual([es.command, es.comprobar, es.satelites, es.todos, es.rama], ["actualizar", true, true, true, true]);
  const en = parseArgs(["update", "--check", "--satellites", "--all", "--branch"]);
  assert.deepEqual([en.command, en.comprobar, en.satelites, en.todos, en.rama], ["update", true, true, true, true]);
});
