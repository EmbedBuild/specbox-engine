/**
 * UC-15001 — `specbox ritmo`: el ritmo por semana, medido en la máquina.
 *
 * Lee los registros de Claude Code (`~/.claude/projects/**\/*.jsonl`, con los `subagents/` de cada
 * sesión; `CLAUDE_CONFIG_DIR` o `--dir` los cambian de sitio) y enseña, por semana ISO, las UC
 * entregadas, las llamadas por UC (sesión principal y subagentes), los subagentes por UC (y cuántos
 * de revisión) y el contexto medio por llamada de la sesión principal.
 *
 * Los registros son conversaciones privadas: esta orden no abre ninguna conexión ni escribe nada.
 * El recorrido se reparte en hilos, tantos como núcleos (`--workers` lo cambia; 0, en el mismo
 * proceso), y cada hilo filtra por texto antes de leer JSON.
 */
import { readdirSync, statSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { join, sep } from "node:path";
import { Worker } from "node:worker_threads";
import { scanFiles, weekOf } from "./ritmo-worker.mjs";

export { weekOf };

const WORKER_URL = new URL("./ritmo-worker.mjs", import.meta.url);

/** La carpeta de registros: `--dir`, `CLAUDE_CONFIG_DIR/projects` o `~/.claude/projects`. */
export function logsDir(dir, env = process.env) {
  if (dir) return dir;
  return join(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
}

/** Los `.jsonl` de la carpeta, con su proyecto (la primera carpeta) y si son de un subagente. */
export function listLogs(dir, project = null) {
  let entries;
  try {
    entries = readdirSync(dir, { recursive: true });
  } catch {
    return [];
  }
  const needle = project ? String(project).toLowerCase() : null;
  const out = [];
  for (const rel of entries) {
    const r = String(rel);
    if (!r.endsWith(".jsonl")) continue;
    const parts = r.split(sep);
    if (parts.length < 2) continue;
    if (needle && !parts[0].toLowerCase().includes(needle)) continue;
    const path = join(dir, r);
    let size = 0;
    try {
      const st = statSync(path);
      if (!st.isFile()) continue;
      size = st.size;
    } catch {
      continue;
    }
    out.push({ path, project: parts[0], sub: parts.includes("subagents"), size });
  }
  return out;
}

/** Reparte los ficheros en `n` lotes de tamaño parecido (el más grande, al lote más ligero). */
function partition(files, n) {
  const bins = Array.from({ length: n }, () => ({ size: 0, files: [] }));
  for (const f of [...files].sort((a, b) => b.size - a.size)) {
    const bin = bins.reduce((min, b) => (b.size < min.size ? b : min), bins[0]);
    bin.files.push(f);
    bin.size += f.size;
  }
  return bins.filter((b) => b.files.length > 0);
}

function inWorker(files, options) {
  return new Promise((resolve, reject) => {
    const w = new Worker(WORKER_URL, { workerData: { ritmo: true, files, options } });
    w.once("message", resolve);
    w.once("error", reject);
    w.once("exit", (code) => {
      if (code !== 0) reject(new Error(`el hilo de lectura terminó con ${code}`));
    });
  });
}

const round1 = (x) => Math.round(x * 10) / 10;

/** Junta lo contado por los hilos y calcula los cocientes de cada semana. */
const emptyRow = () => ({ calls: 0, calls_main: 0, calls_sub: 0, ctx_main: 0, subagents: 0, review_subagents: 0, hook_not_found: 0, hook_missing_args: 0, hook_other: 0 });

function merge(parts) {
  const weeks = {};
  const ucs = {};
  let bytes = 0;
  for (const p of parts) {
    bytes += p.bytes;
    for (const [w, row] of Object.entries(p.weeks)) {
      const acc = (weeks[w] ??= emptyRow());
      for (const k of Object.keys(acc)) acc[k] += row[k] ?? 0;
    }
    for (const [w, list] of Object.entries(p.ucs)) {
      const set = (ucs[w] ??= new Set());
      for (const uc of list) set.add(uc);
    }
  }
  const rows = Object.keys({ ...weeks, ...ucs })
    .sort()
    .map((week) => {
      const r = weeks[week] ?? emptyRow();
      const n = ucs[week]?.size ?? 0;
      return {
        week,
        ucs: n,
        calls: r.calls,
        calls_main: r.calls_main,
        calls_sub: r.calls_sub,
        calls_per_uc: n ? round1(r.calls / n) : null,
        subagents: r.subagents,
        review_subagents: r.review_subagents,
        subagents_per_uc: n ? round1(r.subagents / n) : null,
        avg_context_main: r.calls_main ? Math.round(r.ctx_main / r.calls_main) : null,
        hook_not_found: r.hook_not_found,
        hook_missing_args: r.hook_missing_args,
        hook_other: r.hook_other,
      };
    });
  return { rows, bytes };
}

const toMs = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const ms = Date.parse(v);
  if (Number.isNaN(ms)) throw new Error(`fecha no válida: ${v}`);
  return ms;
};

/**
 * Mide el ritmo. Opciones: `dir`, `project` (parte del nombre de la carpeta del proyecto), `since` y
 * `until` (fechas ISO), `weeks` (las últimas N), `workers` (0 = mismo proceso), `env`.
 */
export async function measureRitmo(opts = {}) {
  const t0 = process.hrtime.bigint();
  const dir = logsDir(opts.dir, opts.env);
  const files = listLogs(dir, opts.project);
  const options = { since: toMs(opts.since), until: toMs(opts.until) };
  const requested = opts.workers ?? availableParallelism();
  const n = Math.max(0, Math.min(Number(requested) || 0, files.length));
  const parts = n === 0 ? [scanFiles(files, options)] : await Promise.all(partition(files, n).map((b) => inWorker(b.files, options)));
  const { rows, bytes } = merge(parts);
  const weeks = opts.weeks ? rows.slice(-Number(opts.weeks)) : rows;
  const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
  return { dir, files: files.length, bytes, seconds: Math.round(seconds * 10) / 10, weeks };
}

function fmt(v, lang) {
  if (v === null || v === undefined) return "—";
  return typeof v === "number" ? v.toLocaleString(lang === "es" ? "es-ES" : "en-GB") : String(v);
}

/** La tabla por semana, en el idioma del sistema. */
export function ritmoTable(res, lang = "es") {
  const es = lang === "es";
  const head = es
    ? ["semana", "UC", "llamadas", "llamadas/UC", "principal", "subagentes", "subag./UC", "de revisión", "contexto medio", "hook perdido"]
    : ["week", "UCs", "calls", "calls/UC", "main", "subagents", "subag./UC", "review", "avg context", "hook lost"];
  const body = res.weeks.map((w) => [
    w.week,
    fmt(w.ucs, lang),
    fmt(w.calls, lang),
    fmt(w.calls_per_uc, lang),
    fmt(w.calls_main, lang),
    fmt(w.calls_sub, lang),
    fmt(w.subagents_per_uc, lang),
    fmt(w.review_subagents, lang),
    w.avg_context_main === null ? "—" : `${fmt(Math.round(w.avg_context_main / 1000), lang)}k`,
    fmt((w.hook_not_found ?? 0) + (w.hook_missing_args ?? 0), lang),
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ");
  const gb = (res.bytes / 1e9).toFixed(1);
  const foot = es
    ? `${fmt(res.files, lang)} registros · ${gb.replace(".", ",")} GB · ${String(res.seconds).replace(".", ",")} s · leído en esta máquina, sin conexiones`
    : `${fmt(res.files, lang)} logs · ${gb} GB · ${res.seconds} s · read on this machine, no connections`;
  const note = es
    ? "UC: las que se cerraron o pasaron a revisión esa semana. Contexto medio: el de la sesión principal.\nHook perdido: hooks que no se encontraron (ruta relativa desde otra carpeta) o scripts de /implement registrados como hook; --json los da por separado."
    : "UCs: closed or moved to review that week. Average context: the main session's.\nHook lost: hooks not found (relative path from another folder) or /implement scripts registered as hooks; --json splits them.";
  if (body.length === 0) return [es ? `Sin registros en ${res.dir}` : `No logs in ${res.dir}`, foot].join("\n");
  return [line(head), ...body.map(line), "", note, foot].join("\n");
}

/** La orden: imprime la tabla o, con `json`, las cifras. Devuelve el código de salida. */
export async function runRitmo(opts = {}, deps = {}) {
  const print = deps.print ?? ((l) => process.stdout.write(`${l}\n`));
  const printErr = deps.printErr ?? ((l) => process.stderr.write(`${l}\n`));
  let res;
  try {
    res = await measureRitmo(opts);
  } catch (err) {
    printErr(String(err?.message ?? err));
    return 1;
  }
  print(opts.json ? JSON.stringify(res, null, 2) : ritmoTable(res, opts.lang ?? "es"));
  return 0;
}
