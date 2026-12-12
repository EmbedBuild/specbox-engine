/**
 * UC-15001 — `specbox ritmo`: el ritmo por semana, medido en la máquina.
 *
 * Lee los registros de Claude Code (`~/.claude/projects/**\/*.jsonl`, con los `subagents/` de cada
 * sesión; `CLAUDE_CONFIG_DIR` o `--dir` los cambian de sitio) y enseña, por semana ISO, las UC
 * entregadas, las llamadas por UC (sesión principal y subagentes), los subagentes por UC (y cuántos
 * de revisión) y el contexto medio por llamada de la sesión principal.
 *
 * UC-15002: cuenta también por proyecto (la carpeta de sus registros). Cada semana lleva la mediana de
 * las llamadas por UC de los proyectos que entregaron alguna UC, así que la de la semana anterior queda
 * en la fila de encima; `--proyecto a,b` (o repetido) acota la medida a esos proyectos y
 * `--por-proyecto` desglosa cada uno, con el nombre de su carpeta de trabajo.
 *
 * UC-15801: por semana (y por proyecto), los bloqueos de cada hook por su nombre, las compactaciones,
 * los bytes de contexto que añaden los hooks y qué parte de las herramientas lee o busca código.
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

/**
 * Las partes de nombre de proyecto que se piden: una o varias (`--proyecto a,b` o repetido, UC-15002).
 * Un proyecto entra si el nombre de su carpeta contiene alguna.
 */
export function projectNeedles(project) {
  const list = Array.isArray(project) ? project : project ? [project] : [];
  return list.flatMap((p) => String(p).split(",")).map((p) => p.trim().toLowerCase()).filter(Boolean);
}

/** Los `.jsonl` de la carpeta, con su proyecto (la primera carpeta) y si son de un subagente. */
export function listLogs(dir, project = null) {
  let entries;
  try {
    entries = readdirSync(dir, { recursive: true });
  } catch {
    return [];
  }
  const needles = projectNeedles(project);
  const out = [];
  for (const rel of entries) {
    const r = String(rel);
    if (!r.endsWith(".jsonl")) continue;
    const parts = r.split(sep);
    if (parts.length < 2) continue;
    if (needles.length > 0 && !needles.some((n) => parts[0].toLowerCase().includes(n))) continue;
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
const emptyRow = () => ({
  calls: 0, calls_main: 0, calls_sub: 0, ctx_main: 0, subagents: 0, review_subagents: 0, hook_not_found: 0, hook_missing_args: 0, hook_other: 0,
  hook_blocks: 0, compactions: 0, hook_context_bytes: 0, tools_total: 0, tools_read_code: 0,
});

/** Un acumulado vacío: semanas (números), UC por semana y bloqueos por nombre y semana (UC-15801). */
const emptyAcc = () => ({ weeks: {}, ucs: {}, blocksByName: {} });

/** Suma las semanas y las UC de un trozo (`src`) en el acumulado (`acc`). */
function addInto(acc, src) {
  for (const [w, row] of Object.entries(src.weeks ?? {})) {
    const into = (acc.weeks[w] ??= emptyRow());
    for (const k of Object.keys(into)) into[k] += row[k] ?? 0;
  }
  // Los bloqueos por nombre son un mapa (nombre → n): se suman aparte.
  for (const [w, names] of Object.entries(src.blocksByName ?? {})) {
    const into = (acc.blocksByName[w] ??= {});
    for (const [name, n] of Object.entries(names)) into[name] = (into[name] ?? 0) + n;
  }
  for (const [w, list] of Object.entries(src.ucs ?? {})) {
    const set = (acc.ucs[w] ??= new Set());
    for (const uc of list) set.add(uc);
  }
}

/** Suma un suceso (bloqueo, compactación o contexto de hooks, UC-15801) en un acumulado. */
function addEvent(acc, ev) {
  const row = (acc.weeks[ev.week] ??= emptyRow());
  row.hook_context_bytes += ev.bytes ?? 0;
  if (ev.kind === "compact") row.compactions += 1;
  else if (ev.kind === "block") {
    row.hook_blocks += 1;
    const names = (acc.blocksByName[ev.week] ??= {});
    names[ev.name] = (names[ev.name] ?? 0) + 1;
  }
}

/** Los bloqueos por nombre de una semana, de más a menos (y por nombre si empatan). */
function sortedNames(names = {}) {
  return Object.fromEntries(Object.entries(names).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
}

/** Las filas por semana de unas semanas y sus UC, con sus cocientes. */
function toRows({ weeks, ucs, blocksByName = {} }) {
  return Object.keys({ ...weeks, ...ucs })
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
        hook_blocks: r.hook_blocks,
        hook_blocks_by_name: sortedNames(blocksByName[week]),
        compactions: r.compactions,
        hook_context_bytes: r.hook_context_bytes,
        tools_total: r.tools_total,
        tools_read_code: r.tools_read_code,
        hook_blocks_per_uc: n ? round1(r.hook_blocks / n) : null,
        compactions_per_uc: n ? round1(r.compactions / n) : null,
        hook_context_bytes_per_uc: n ? Math.round(r.hook_context_bytes / n) : null,
        code_reads_pct: n && r.tools_total ? round1((100 * r.tools_read_code) / r.tools_total) : null,
      };
    });
}

/** La mediana de unos números, o null si no hay ninguno (con un número par, la media de los dos del medio). */
export function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** El nombre de un proyecto: la última carpeta de su carpeta de trabajo, o el nombre de la carpeta de registros. */
function labelOf(name, cwd) {
  const last = typeof cwd === "string" ? cwd.split(/[\\/]+/).filter(Boolean).pop() : null;
  return last || name;
}

/**
 * Junta lo contado por los hilos. Cada semana del total lleva, además, cuántos proyectos entregaron
 * alguna UC y la mediana de sus llamadas por UC (UC-15002); los que no entregaron ninguna no cuentan.
 * UC-15801: los sucesos de los hilos (bloqueos, compactaciones y contexto de hooks) se cuentan una vez
 * por clave (el uuid de su línea) en todo el recorrido, en el total y en su proyecto.
 */
function merge(parts) {
  const total = emptyAcc();
  const byProject = {};
  const newProject = () => ({ ...emptyAcc(), firstMs: null, cwd: null });
  const seenKeys = new Set();
  let bytes = 0;
  for (const p of parts) {
    bytes += p.bytes;
    addInto(total, p);
    for (const ev of p.events ?? []) {
      if (ev.key !== null && ev.key !== undefined) {
        if (seenKeys.has(ev.key)) continue;
        seenKeys.add(ev.key);
      }
      addEvent(total, ev);
      addEvent((byProject[ev.project] ??= newProject()), ev);
    }
    for (const [name, src] of Object.entries(p.projects ?? {})) {
      const acc = (byProject[name] ??= newProject());
      addInto(acc, src);
      if (src.firstMs !== null && src.firstMs !== undefined && (acc.firstMs === null || src.firstMs < acc.firstMs)) {
        acc.firstMs = src.firstMs;
        acc.cwd = src.cwd;
      }
    }
  }
  const projects = Object.entries(byProject).map(([name, acc]) => {
    const raw = {};
    for (const [w, row] of Object.entries(acc.weeks)) {
      const n = acc.ucs[w]?.size ?? 0;
      if (n > 0) raw[w] = row.calls / n;
    }
    return { project: name, label: labelOf(name, acc.cwd), weeks: toRows(acc), raw };
  });
  // Dos carpetas con el mismo nombre de trabajo se distinguen por la carpeta de registros.
  const seenLabels = new Map();
  for (const p of projects) seenLabels.set(p.label, (seenLabels.get(p.label) ?? 0) + 1);
  for (const p of projects) if (seenLabels.get(p.label) > 1) p.label = p.project;
  projects.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : a.project < b.project ? -1 : 1));
  const rows = toRows(total).map((r) => {
    const perUc = projects.map((p) => p.raw[r.week]).filter((x) => x !== undefined);
    const m = median(perUc);
    return { ...r, projects_with_ucs: perUc.length, median_calls_per_uc: m === null ? null : round1(m) };
  });
  return { rows, projects: projects.map(({ raw, ...p }) => p), bytes };
}

const toMs = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const ms = Date.parse(v);
  if (Number.isNaN(ms)) throw new Error(`fecha no válida: ${v}`);
  return ms;
};

/**
 * Mide el ritmo. Opciones: `dir`, `project` (parte del nombre de la carpeta del proyecto, o una lista:
 * entra el que contenga alguna), `since` y `until` (fechas ISO), `weeks` (las últimas N), `workers`
 * (0 = mismo proceso), `byProject` (añade `projects`, cada proyecto con sus semanas), `env`.
 */
export async function measureRitmo(opts = {}) {
  const t0 = process.hrtime.bigint();
  const dir = logsDir(opts.dir, opts.env);
  const files = listLogs(dir, opts.project);
  const options = { since: toMs(opts.since), until: toMs(opts.until) };
  const requested = opts.workers ?? availableParallelism();
  const n = Math.max(0, Math.min(Number(requested) || 0, files.length));
  const parts = n === 0 ? [scanFiles(files, options)] : await Promise.all(partition(files, n).map((b) => inWorker(b.files, options)));
  const { rows, projects, bytes } = merge(parts);
  const weeks = opts.weeks ? rows.slice(-Number(opts.weeks)) : rows;
  const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const res = { dir, files: files.length, bytes, seconds: Math.round(seconds * 10) / 10, weeks };
  if (opts.byProject) {
    const shown = new Set(weeks.map((w) => w.week));
    res.projects = projects
      .map((p) => ({ ...p, weeks: p.weeks.filter((w) => shown.has(w.week)) }))
      .filter((p) => p.weeks.length > 0);
  }
  return res;
}

function fmt(v, lang) {
  if (v === null || v === undefined) return "—";
  return typeof v === "number" ? v.toLocaleString(lang === "es" ? "es-ES" : "en-GB") : String(v);
}

/** Las filas de una tabla alineadas: la primera columna (y las `left` siguientes) a la izquierda. */
function align(head, body, left = 1) {
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const line = (r) => r.map((c, i) => (i < left ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join("  ").trimEnd();
  return [line(head), ...body.map(line)];
}

/** La tabla por semana, en el idioma del sistema; con `projects`, también la de cada proyecto. */
export function ritmoTable(res, lang = "es") {
  const es = lang === "es";
  const head = es
    ? ["semana", "UC", "llamadas", "llamadas/UC", "mediana/UC", "principal", "subagentes", "subag./UC", "de revisión", "contexto medio", "hook perdido", "bloqueos/UC", "compactaciones/UC"]
    : ["week", "UCs", "calls", "calls/UC", "median/UC", "main", "subagents", "subag./UC", "review", "avg context", "hook lost", "hook blocks/UC", "compactions/UC"];
  const body = res.weeks.map((w) => [
    w.week,
    fmt(w.ucs, lang),
    fmt(w.calls, lang),
    fmt(w.calls_per_uc, lang),
    fmt(w.median_calls_per_uc, lang),
    fmt(w.calls_main, lang),
    fmt(w.calls_sub, lang),
    fmt(w.subagents_per_uc, lang),
    fmt(w.review_subagents, lang),
    w.avg_context_main === null ? "—" : `${fmt(Math.round(w.avg_context_main / 1000), lang)}k`,
    fmt((w.hook_not_found ?? 0) + (w.hook_missing_args ?? 0), lang),
    fmt(w.hook_blocks_per_uc, lang),
    fmt(w.compactions_per_uc, lang),
  ]);
  const gb = (res.bytes / 1e9).toFixed(1);
  const foot = es
    ? `${fmt(res.files, lang)} registros · ${gb.replace(".", ",")} GB · ${String(res.seconds).replace(".", ",")} s · leído en esta máquina, sin conexiones`
    : `${fmt(res.files, lang)} logs · ${gb} GB · ${res.seconds} s · read on this machine, no connections`;
  const note = es
    ? "UC: las que se cerraron o pasaron a revisión esa semana. Contexto medio: el de la sesión principal.\nMediana/UC: la mediana de las llamadas por UC de los proyectos que entregaron alguna UC esa semana (--por-proyecto da cada uno; --proyecto a,b la acota a esos).\nHook perdido: hooks que no se encontraron (ruta relativa desde otra carpeta) o scripts de /implement registrados como hook; --json los da por separado.\nBloqueos/UC: llamadas que detuvo un hook, por UC; compactaciones/UC, las compactaciones de la conversación. --json da también hook_blocks_by_name, hook_context_bytes y code_reads_pct."
    : "UCs: closed or moved to review that week. Average context: the main session's.\nMedian/UC: the median of calls per UC of the projects that delivered a UC that week (--by-project shows each one; --project-name a,b limits it to those).\nHook lost: hooks not found (relative path from another folder) or /implement scripts registered as hooks; --json splits them.\nHook blocks/UC: calls a hook stopped, per UC; compactions/UC, the conversation's compactions. --json also gives hook_blocks_by_name, hook_context_bytes and code_reads_pct.";
  if (body.length === 0) return [es ? `Sin registros en ${res.dir}` : `No logs in ${res.dir}`, foot].join("\n");
  const out = [...align(head, body)];
  // UC-15801: por semana, cada hook con sus bloqueos, de más a menos.
  const bbody = [];
  for (const w of res.weeks) for (const [name, n] of Object.entries(w.hook_blocks_by_name ?? {})) bbody.push([w.week, name, fmt(n, lang)]);
  if (bbody.length > 0) out.push("", es ? "Bloqueos por hook" : "Blocks by hook", ...align(es ? ["semana", "hook", "bloqueos"] : ["week", "hook", "blocks"], bbody, 2));
  if (Array.isArray(res.projects)) {
    const phead = es
      ? ["semana", "proyecto", "UC", "llamadas", "llamadas/UC", "subagentes", "de revisión"]
      : ["week", "project", "UCs", "calls", "calls/UC", "subagents", "review"];
    const pbody = [];
    for (const w of res.weeks) {
      for (const p of res.projects) {
        const r = p.weeks.find((x) => x.week === w.week);
        if (!r || (r.calls === 0 && r.ucs === 0)) continue;
        pbody.push([w.week, p.label, fmt(r.ucs, lang), fmt(r.calls, lang), fmt(r.calls_per_uc, lang), fmt(r.subagents, lang), fmt(r.review_subagents, lang)]);
      }
    }
    if (pbody.length > 0) out.push("", ...align(phead, pbody, 2));
  }
  return [...out, "", note, foot].join("\n");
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
