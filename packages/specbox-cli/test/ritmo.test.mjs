// UC-15001 — `specbox ritmo`: la medida del ritmo por semana, en local. Lee los registros de Claude Code
// de la máquina (~/.claude/projects/**/*.jsonl y los subagentes de cada sesión) y da, por semana ISO,
// las UC entregadas, las llamadas por UC (sesión principal y subagentes), los subagentes por UC y el
// contexto medio por llamada. No abre ninguna conexión: los registros son conversaciones privadas.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../bin/specbox.mjs";
import { measureRitmo, runRitmo, weekOf } from "../lib/ritmo.mjs";
import { isReviewSubagent } from "../lib/subagentes.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Una línea de respuesta del asistente con su uso y, si se pide, una herramienta. */
function assistant(ts, id, { input = 1000, write = 0, read = 0, out = 10, tool = null } = {}) {
  const content = tool ? [{ type: "tool_use", id: `tu-${id}-${tool.name}`, name: tool.name, input: tool.input ?? {} }] : [{ type: "text", text: "ok" }];
  return JSON.stringify({
    type: "assistant",
    timestamp: ts,
    message: {
      id,
      model: "claude-opus-5-5",
      content,
      usage: { input_tokens: input, cache_creation_input_tokens: write, cache_read_input_tokens: read, output_tokens: out },
    },
  });
}

function writeLines(path, lines) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${lines.join("\n")}\n`);
}

/**
 * Dos proyectos. En la semana 2026-S46 el proyecto «-Users-x-alfa» entrega UC-1 (complete_uc) y UC-2
 * (move_uc a review), lanza un evaluador y un explorador, y su evaluador hace 2 llamadas. En 2026-S49
 * «-Users-x-beta» entrega UC-3 con 4 llamadas. Una respuesta repetida (mismo id) cuenta una vez.
 */
function sampleDir() {
  const root = mkdtempSync(join(tmpdir(), "ritmo-"));
  const alfa = join(root, "-Users-x-alfa");
  writeLines(join(alfa, "s1.jsonl"), [
    JSON.stringify({ type: "user", timestamp: "2026-11-10T09:00:00Z", message: { content: "hola" } }),
    assistant("2026-11-10T09:00:01Z", "m1", { input: 100, write: 900, read: 0 }),
    assistant("2026-11-10T09:00:01Z", "m1", { input: 100, write: 900, read: 0 }),
    assistant("2026-11-10T09:01:00Z", "m2", { input: 100, read: 1900, tool: { name: "mcp__SpecBox-MCP__complete_uc", input: { board_id: "b", uc_id: "UC-1" } } }),
    assistant("2026-11-10T09:02:00Z", "m3", { input: 100, read: 2900, tool: { name: "mcp__SpecBox-MCP__move_uc", input: { board_id: "b", uc_id: "UC-2", target: "review" } } }),
    assistant("2026-11-10T09:03:00Z", "m4", { input: 100, read: 3900, tool: { name: "Agent", input: { description: "Evaluador aislado UC-2", prompt: "Revisa la UC y llama a record_review_verdict" } } }),
    assistant("2026-11-10T09:04:00Z", "m5", { input: 100, read: 4900, tool: { name: "Agent", input: { description: "Explorar el portal", prompt: "Busca dónde vive el selector" } } }),
    assistant("2026-11-10T09:05:00Z", "m6", { input: 100, read: 5900, tool: { name: "mcp__SpecBox-MCP__move_uc", input: { board_id: "b", uc_id: "UC-1", target: "in_progress" } } }),
  ]);
  writeLines(join(alfa, "s1", "subagents", "agent-a1.jsonl"), [
    assistant("2026-11-10T09:03:10Z", "sa1", { input: 50_000 }),
    assistant("2026-11-10T09:03:20Z", "sa2", { input: 60_000 }),
  ]);
  const beta = join(root, "-Users-x-beta");
  writeLines(join(beta, "s2.jsonl"), [
    assistant("2026-12-01T10:00:00Z", "b1", { input: 1000 }),
    assistant("2026-12-01T10:01:00Z", "b2", { input: 1000 }),
    assistant("2026-12-01T10:02:00Z", "b3", { input: 1000 }),
    assistant("2026-12-05T18:30:00Z", "b4", { input: 1000, tool: { name: "mcp__SpecBox-MCP__complete_uc", input: { uc_id: "UC-3" } } }),
  ]);
  return root;
}

/**
 * Un proyecto con una sesión que, a partir de `ts0`, hace `calls` llamadas; las `ucs` últimas cierran
 * cada una una UC. La primera línea lleva la carpeta de trabajo `cwd`.
 */
function projectWith(root, folder, { cwd, ts0, calls, ucs = [] }) {
  const t = Date.parse(ts0);
  const lines = [];
  for (let i = 0; i < calls; i += 1) {
    const ucIdx = i - (calls - ucs.length);
    const tool = ucIdx >= 0 ? { name: "mcp__SpecBox-MCP__complete_uc", input: { uc_id: ucs[ucIdx] } } : null;
    const line = JSON.parse(assistant(new Date(t + i * 1000).toISOString(), `${folder}-${ts0}-${i}`, { tool }));
    if (i === 0 && cwd) line.cwd = cwd;
    lines.push(JSON.stringify(line));
  }
  writeLines(join(root, folder, `s-${t}.jsonl`), lines);
}

/**
 * UC-15002 AC-03. Semana 2026-S49: alfa 4 llamadas/UC y beta 6 (mediana 5, número par). Semana 2026-S50:
 * alfa 4, beta 10, gamma 100 y delta con llamadas pero sin UC (no cuenta): mediana 10. Semana
 * 2026-S51: solo llamadas, ninguna UC (mediana «—»).
 */
function medianDir() {
  const root = mkdtempSync(join(tmpdir(), "ritmo-mediana-"));
  projectWith(root, "-Users-x-alfa", { cwd: "/Users/x/alfa", ts0: "2026-12-02T10:00:00Z", calls: 8, ucs: ["UC-1", "UC-2"] });
  projectWith(root, "-Users-x-beta", { cwd: "/Users/x/beta", ts0: "2026-12-02T11:00:00Z", calls: 6, ucs: ["UC-3"] });
  projectWith(root, "-Users-x-alfa", { cwd: "/Users/x/alfa", ts0: "2026-12-08T10:00:00Z", calls: 4, ucs: ["UC-4"] });
  projectWith(root, "-Users-x-beta", { cwd: "/Users/x/beta", ts0: "2026-12-08T11:00:00Z", calls: 10, ucs: ["UC-5"] });
  projectWith(root, "-Users-x-gamma", { cwd: "/Users/x/gamma", ts0: "2026-12-08T12:00:00Z", calls: 100, ucs: ["UC-6"] });
  projectWith(root, "-Users-x-delta", { cwd: "/Users/x/delta", ts0: "2026-12-08T13:00:00Z", calls: 50 });
  projectWith(root, "-Users-x-alfa", { cwd: "/Users/x/alfa", ts0: "2026-12-15T10:00:00Z", calls: 3 });
  return root;
}

test("UC-15002 AC-03: cada semana lleva la mediana de llamadas por UC de los proyectos que entregaron UC", async () => {
  const res = await measureRitmo({ dir: medianDir(), workers: 0 });
  const by = Object.fromEntries(res.weeks.map((w) => [w.week, w]));
  assert.equal(by["2026-S49"].projects_with_ucs, 2);
  assert.equal(by["2026-S49"].median_calls_per_uc, 5); // 4 y 6: número par, la media de los dos del medio
  assert.equal(by["2026-S50"].projects_with_ucs, 3); // delta tiene llamadas pero ninguna UC: no cuenta
  assert.equal(by["2026-S50"].median_calls_per_uc, 10); // 4, 10 y 100
  assert.equal(by["2026-S50"].calls_per_uc, 54.7); // la media del total sigue igual: 164 llamadas / 3 UC
  assert.equal(by["2026-S51"].projects_with_ucs, 0);
  assert.equal(by["2026-S51"].median_calls_per_uc, null);
  assert.equal(res.projects, undefined); // el desglose solo con --por-proyecto
});

test("UC-15002 AC-03: --proyecto acepta una lista y la mediana sale solo de esos proyectos", async () => {
  const dir = medianDir();
  const res = await measureRitmo({ dir, workers: 0, project: ["alfa", "gamma"] });
  const s50 = res.weeks.find((w) => w.week === "2026-S50");
  assert.equal(s50.projects_with_ucs, 2);
  assert.equal(s50.median_calls_per_uc, 52); // 4 y 100
  const comma = await measureRitmo({ dir, workers: 0, project: "alfa,gamma" });
  assert.deepEqual(comma.weeks, res.weeks);
});

test("UC-15002 AC-03: --por-proyecto desglosa cada proyecto con el nombre de su carpeta de trabajo", async () => {
  const res = await measureRitmo({ dir: medianDir(), workers: 0, byProject: true, weeks: 2 });
  assert.deepEqual(res.weeks.map((w) => w.week), ["2026-S50", "2026-S51"]);
  assert.deepEqual(res.projects.map((p) => p.label), ["alfa", "beta", "delta", "gamma"]);
  const gamma = res.projects.find((p) => p.label === "gamma");
  assert.equal(gamma.project, "-Users-x-gamma");
  assert.deepEqual(gamma.weeks.map((w) => [w.week, w.ucs, w.calls, w.calls_per_uc]), [["2026-S50", 1, 100, 100]]);
  const alfa = res.projects.find((p) => p.label === "alfa");
  assert.deepEqual(alfa.weeks.map((w) => w.week), ["2026-S50", "2026-S51"]); // la S49 queda fuera de --semanas 2
  const threads = await measureRitmo({ dir: medianDir(), workers: 3, byProject: true, weeks: 2 });
  assert.deepEqual(threads.projects, res.projects);
  assert.deepEqual(threads.weeks, res.weeks);
});

test("UC-15002 AC-03: la orden enseña la mediana junto a la de la semana anterior, y el desglose con --por-proyecto", async () => {
  const lines = [];
  const code = await run(["ritmo", "--dir", medianDir(), "--workers", "0", "--proyecto", "alfa", "--proyecto", "beta,gamma", "--por-proyecto"], {
    print: (l) => lines.push(l),
    env: { LANG: "es_ES.UTF-8" },
  });
  assert.equal(code, 0);
  const rows = lines.join("\n").split("\n");
  assert.match(rows[0], /llamadas\/UC\s+mediana\/UC/);
  const cells = (week) => rows.find((l) => l.startsWith(week)).trim().split(/\s+/);
  assert.equal(cells("2026-S49")[4], "5"); // la mediana de la semana anterior, en la fila de encima
  assert.equal(cells("2026-S50")[4], "10");
  const text = rows.join("\n");
  assert.doesNotMatch(text, /delta/); // fuera de la lista de --proyecto
  assert.match(text, /^2026-S50\s+gamma\s+1\s+100\s+100\b/m);
  assert.match(text, /Mediana\/UC/);
});

/**
 * Semana 2026-S50. Dos tableros con su UC-101 cada uno (alfa y beta) y una UC-201 del tablero «orq»
 * que una carpeta pasa a revisión y otra (un satélite del mismo tablero) cierra.
 */
function sameIdDir() {
  const root = mkdtempSync(join(tmpdir(), "ritmo-tableros-"));
  const uc = (folder, id, board, ucId) =>
    writeLines(join(root, folder, `${id}.jsonl`), [
      assistant("2026-12-08T10:00:00Z", `${id}-1`),
      assistant("2026-12-08T10:01:00Z", `${id}-2`, { tool: { name: "mcp__SpecBox-MCP__complete_uc", input: { board_id: board, uc_id: ucId } } }),
    ]);
  uc("-Users-x-alfa", "a", "EmbedBuild/alfa", "UC-101");
  uc("-Users-x-beta", "b", "EmbedBuild/beta", "UC-101");
  writeLines(join(root, "-Users-x-orq", "o.jsonl"), [
    assistant("2026-12-09T10:00:00Z", "o-1", { tool: { name: "mcp__SpecBox-MCP__move_uc", input: { board_id: "EmbedBuild/orq", uc_id: "UC-201", target: "review" } } }),
  ]);
  uc("-Users-x-sat", "s", "EmbedBuild/orq", "UC-201");
  return root;
}

test("las UC se cuentan por tablero: dos UC-101 de tableros distintos son dos, y la misma UC de un tablero es una", async () => {
  const dir = sameIdDir();
  for (const workers of [0, 2]) {
    const res = await measureRitmo({ dir, workers, byProject: true });
    const s50 = res.weeks.find((w) => w.week === "2026-S50");
    assert.equal(s50.ucs, 3, `con ${workers} hilos`); // UC-101 de alfa, UC-101 de beta y UC-201 de orq
    assert.equal(s50.calls_per_uc, 2.3); // 7 llamadas / 3 UC
    const perProject = Object.fromEntries(res.projects.map((p) => [p.label, p.weeks.find((w) => w.week === "2026-S50").ucs]));
    assert.deepEqual(perProject, { "-Users-x-alfa": 1, "-Users-x-beta": 1, "-Users-x-orq": 1, "-Users-x-sat": 1 });
  }
});

test("la semana ISO sale de la hora UTC: lunes a domingo", () => {
  assert.equal(weekOf("2026-11-09T00:00:00Z"), "2026-S46");
  assert.equal(weekOf("2026-11-15T23:59:59Z"), "2026-S46");
  assert.equal(weekOf("2026-11-16T00:00:00Z"), "2026-S47");
  assert.equal(weekOf("2026-12-05T18:00:00.123Z"), "2026-S49");
  assert.equal(weekOf("2027-01-01T10:00:00Z"), "2026-S53");
  assert.equal(weekOf("no es fecha"), null);
});

test("un subagente de revisión se reconoce por su encargo, no por su tipo", () => {
  assert.equal(isReviewSubagent({ description: "Evaluador aislado UC-14303" }), true);
  assert.equal(isReviewSubagent({ description: "Revisor de diseño de Actividad" }), true);
  assert.equal(isReviewSubagent({ description: "Lanzar tarea", prompt: "… al final llama a record_review_verdict(board_id, uc_id) …" }), true);
  assert.equal(isReviewSubagent({ description: "Pasada por riesgo", prompt: "Sigue el encargo-riesgo.md: solo seguridad y datos" }), true);
  assert.equal(isReviewSubagent({ description: "AG-09b Acceptance Validator" }), true);
  assert.equal(isReviewSubagent({ description: "Explorar el portal", prompt: "Busca dónde vive el selector" }), false);
  assert.equal(isReviewSubagent({}), false);
});

test("AC-01: por semana, UC entregadas, llamadas por UC (principal y subagentes), subagentes y contexto medio", async () => {
  const dir = sampleDir();
  const res = await measureRitmo({ dir, workers: 0 });
  const s46 = res.weeks.find((w) => w.week === "2026-S46");
  assert.ok(s46, "falta la semana 2026-S46");
  assert.equal(s46.ucs, 2); // UC-1 cerrada y UC-2 a revisión; pasar UC-1 a in_progress no cuenta
  assert.equal(s46.calls_main, 6); // m1 repetida cuenta una vez
  assert.equal(s46.calls_sub, 2);
  assert.equal(s46.calls, 8);
  assert.equal(s46.calls_per_uc, 4);
  assert.equal(s46.subagents, 2);
  assert.equal(s46.review_subagents, 1);
  assert.equal(s46.subagents_per_uc, 1);
  // contexto de la sesión principal: (1000 + 2000 + 3000 + 4000 + 5000 + 6000) / 6
  assert.equal(s46.avg_context_main, 3500);
  const s49 = res.weeks.find((w) => w.week === "2026-S49");
  assert.equal(s49.ucs, 1);
  assert.equal(s49.calls_per_uc, 4);
  assert.equal(res.files, 3);
});

test("--hasta deja fuera lo posterior, y --proyecto filtra por la carpeta del proyecto", async () => {
  const dir = sampleDir();
  const cut = await measureRitmo({ dir, workers: 0, until: "2026-12-05T18:00:00Z" });
  const s49 = cut.weeks.find((w) => w.week === "2026-S49");
  assert.equal(s49.ucs, 0);
  assert.equal(s49.calls, 3);
  assert.equal(s49.calls_per_uc, null); // sin UC entregadas no hay cociente
  const beta = await measureRitmo({ dir, workers: 0, project: "beta" });
  assert.deepEqual(beta.weeks.map((w) => w.week), ["2026-S49"]);
});

test("con hilos da lo mismo que en el mismo proceso", async () => {
  const dir = sampleDir();
  const inline = await measureRitmo({ dir, workers: 0 });
  const threads = await measureRitmo({ dir, workers: 2 });
  assert.deepEqual(threads.weeks, inline.weeks);
});

test("AC-03: sin red, las cifras salen igual y no se abre ninguna conexión", async () => {
  const dir = sampleDir();
  let attempts = 0;
  const saved = {
    connect: net.Socket.prototype.connect,
    lookup: dns.lookup,
    httpRequest: http.request,
    httpsRequest: https.request,
    fetch: globalThis.fetch,
  };
  const deny = () => {
    attempts += 1;
    throw new Error("sin red");
  };
  net.Socket.prototype.connect = deny;
  dns.lookup = deny;
  http.request = deny;
  https.request = deny;
  globalThis.fetch = deny;
  let out = [];
  try {
    const code = await runRitmo({ dir, json: true, workers: 0 }, { print: (l) => out.push(l) });
    assert.equal(code, 0);
  } finally {
    net.Socket.prototype.connect = saved.connect;
    dns.lookup = saved.lookup;
    http.request = saved.httpRequest;
    https.request = saved.httpsRequest;
    globalThis.fetch = saved.fetch;
  }
  assert.equal(attempts, 0);
  const parsed = JSON.parse(out.join("\n"));
  assert.equal(parsed.weeks.find((w) => w.week === "2026-S46").calls_per_uc, 4);
  // Y el código no importa nada de red: los hilos tampoco pueden abrir conexiones.
  for (const f of ["ritmo.mjs", "ritmo-worker.mjs", "subagentes.mjs"]) {
    const src = readFileSync(join(HERE, "..", "lib", f), "utf8");
    assert.doesNotMatch(src, /from\s+["'](node:)?(net|http|https|dns|tls|http2|dgram)["']/, f);
    assert.doesNotMatch(src, /\bfetch\s*\(/, f);
  }
});

test("la orden `specbox ritmo` enseña la tabla por semana, y --json las cifras", async () => {
  const dir = sampleDir();
  const lines = [];
  const code = await run(["ritmo", "--dir", dir, "--workers", "0"], { print: (l) => lines.push(l), env: { LANG: "es_ES.UTF-8" } });
  assert.equal(code, 0);
  const text = lines.join("\n");
  assert.match(text, /2026-S46/);
  assert.match(text, /llamadas\/UC/);
  assert.match(text, /\b4\b/);
  const jl = [];
  assert.equal(await run(["ritmo", "--dir", dir, "--workers", "0", "--json"], { print: (l) => jl.push(l), env: {} }), 0);
  assert.equal(JSON.parse(jl.join("\n")).weeks.length, 2);
});
