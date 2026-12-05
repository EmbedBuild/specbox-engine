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
