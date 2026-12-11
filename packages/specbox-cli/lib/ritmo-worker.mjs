/**
 * UC-15001 — el recorrido de los registros de `specbox ritmo`, línea a línea. Se ejecuta en el mismo
 * proceso (`scanFiles`) o en un hilo (`worker_threads`, al final del fichero). Solo lee ficheros: no
 * importa nada de red.
 *
 * Lo que cuenta, igual que la medida del 2026-12-05 (`doc/research/revision-proporcional/` del
 * orquestador):
 * - **llamada**: una respuesta del asistente con su `usage`, una vez por `message.id` y fichero
 *   (Claude Code escribe una línea por bloque de contenido con el mismo id);
 * - **UC entregada**: un `complete_uc`, o un `move_uc` a `review`, de las tools de SpecBox, por
 *   tablero (`board_id`; sin él, la carpeta del proyecto), UC y semana ISO (UC-12916);
 * - **subagente**: una llamada a `Agent` (o `Task`); de revisión, si lo dice `isReviewSubagent`;
 * - **contexto**: input + escritura de caché + lectura de caché, de la sesión principal.
 * - **error de hook** (UC-14805): un `hook_non_blocking_error` que Claude Code apunta cuando un hook
 *   sale con error: «no encontrado» si node no encontró el fichero (una ruta relativa desde otra
 *   carpeta), «sin argumentos» si es un script de /implement registrado como hook (sale sin texto).
 */
import { closeSync, openSync, readSync } from "node:fs";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { SUBAGENT_TOOLS, isReviewSubagent } from "./subagentes.mjs";

const NEEDLE = Buffer.from('"type":"assistant"');
const HOOK_NEEDLE = Buffer.from('"hook_non_blocking_error"');
const NOT_HOOKS = /(^|[\/"\s])implement-(checkpoint|healing)\.mjs/;

/** La clase de un error de hook apuntado en el registro: «not_found», «missing_args» u «other». */
export function hookErrorKind(attachment) {
  const stderr = String(attachment?.stderr ?? "");
  if (/Cannot find module|MODULE_NOT_FOUND/.test(stderr)) return "not_found";
  if (NOT_HOOKS.test(String(attachment?.command ?? ""))) return "missing_args";
  return "other";
}
/** Líneas más largas se saltan, como en la medida de referencia (son volcados, no respuestas). */
const MAX_LINE = 3_000_000;
const CHUNK = 8 * 1024 * 1024;
const UC_TOOL = /^mcp__.*specbox.*__(complete_uc|move_uc)$/i;

/** La semana ISO (lunes a domingo) de una hora, en UTC: «2026-S46». */
export function weekOf(ts) {
  const ms = Date.parse(ts);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - dow); // el jueves de esa semana decide el año
  const year = day.getUTCFullYear();
  const week = Math.ceil(((day - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-S${String(week).padStart(2, "0")}`;
}

function emptyWeek() {
  return { calls: 0, calls_main: 0, calls_sub: 0, ctx_main: 0, subagents: 0, review_subagents: 0, hook_not_found: 0, hook_missing_args: 0, hook_other: 0 };
}

/** Recorre un fichero por trozos y llama a `onLine` solo con las respuestas del asistente y los errores de hook. */
function forEachAssistantLine(path, onLine) {
  let fd;
  try {
    fd = openSync(path, "r");
  } catch {
    return 0;
  }
  const buf = Buffer.allocUnsafe(CHUNK);
  let carry = [];
  let carryLen = 0;
  let bytes = 0;
  const handle = (line) => {
    if (line.length === 0 || (line.indexOf(NEEDLE) === -1 && line.indexOf(HOOK_NEEDLE) === -1)) return;
    if (line.length > MAX_LINE * 4) return;
    const text = line.toString("utf8");
    if (text.length > MAX_LINE) return;
    onLine(text);
  };
  try {
    for (;;) {
      const n = readSync(fd, buf, 0, CHUNK, null);
      if (n <= 0) break;
      bytes += n;
      let start = 0;
      for (;;) {
        const nl = buf.indexOf(10, start);
        if (nl === -1 || nl >= n) break;
        const piece = buf.subarray(start, nl);
        if (carryLen > 0) {
          carry.push(piece);
          handle(Buffer.concat(carry, carryLen + piece.length));
          carry = [];
          carryLen = 0;
        } else {
          handle(piece);
        }
        start = nl + 1;
      }
      if (start < n) {
        const rest = Buffer.from(buf.subarray(start, n));
        carry.push(rest);
        carryLen += rest.length;
      }
    }
    if (carryLen > 0) handle(Buffer.concat(carry, carryLen));
  } finally {
    closeSync(fd);
  }
  return bytes;
}

/**
 * Recorre los ficheros (`{path, project, sub}`) y devuelve lo contado por semana, en total y por
 * proyecto (UC-15002: la carpeta de los registros; `projects[carpeta]` lleva sus semanas, sus UC y la
 * carpeta de trabajo de su primera respuesta de la sesión principal, para nombrarlo).
 * `since`/`until` (ms) dejan fuera lo de antes y lo de después.
 */
export function scanFiles(files, { since = null, until = null } = {}) {
  const weeks = {};
  const ucs = {};
  const projects = {};
  let bytes = 0;
  const inRange = (ts) => {
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) return false;
    if (since !== null && ms < since) return false;
    if (until !== null && ms > until) return false;
    return true;
  };
  for (const f of files) {
    const seen = new Set();
    const proj = (projects[f.project] ??= { weeks: {}, ucs: {}, firstMs: null, cwd: null });
    bytes += forEachAssistantLine(f.path, (text) => {
      let d;
      try {
        d = JSON.parse(text);
      } catch {
        return;
      }
      const hookError = d?.type === "attachment" && d.attachment?.type === "hook_non_blocking_error";
      if (d?.type !== "assistant" && !hookError) return;
      const ts = d.timestamp;
      const ms = typeof ts === "string" ? Date.parse(ts) : Number.NaN;
      if (!f.sub && !hookError && typeof d.cwd === "string" && d.cwd && !Number.isNaN(ms) && (proj.firstMs === null || ms < proj.firstMs)) {
        proj.firstMs = ms;
        proj.cwd = d.cwd;
      }
      if (typeof ts !== "string" || !inRange(ts)) return;
      const w = weekOf(ts);
      if (!w) return;
      // Lo mismo se suma al total y al proyecto.
      const rows = [(weeks[w] ??= emptyWeek()), (proj.weeks[w] ??= emptyWeek())];
      const add = (k, n = 1) => {
        for (const r of rows) r[k] += n;
      };
      if (hookError) {
        add(`hook_${hookErrorKind(d.attachment)}`);
        return;
      }
      const m = d.message ?? {};
      const u = m.usage;
      if (m.id && !seen.has(m.id) && u && typeof u === "object" && Object.keys(u).length > 0) {
        seen.add(m.id);
        add("calls");
        if (f.sub) add("calls_sub");
        else {
          add("calls_main");
          add("ctx_main", (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0));
        }
      }
      if (!Array.isArray(m.content)) return;
      for (const c of m.content) {
        if (!c || c.type !== "tool_use" || typeof c.name !== "string") continue;
        const input = c.input ?? {};
        if (SUBAGENT_TOOLS.has(c.name)) {
          add("subagents");
          if (isReviewSubagent(input)) add("review_subagents");
          continue;
        }
        const tool = UC_TOOL.exec(c.name);
        if (!tool || typeof input.uc_id !== "string" || !input.uc_id) continue;
        if (tool[1] === "complete_uc" || input.target === "review") {
          // Una UC es de su tablero: dos UC-101 de tableros distintos son dos (UC-12916). Sin
          // tablero en la llamada, hace de tablero la carpeta del proyecto.
          const board = typeof input.board_id === "string" && input.board_id ? input.board_id : `carpeta:${f.project}`;
          const key = `${board}\u0000${input.uc_id}`;
          (ucs[w] ??= new Set()).add(key);
          (proj.ucs[w] ??= new Set()).add(key);
        }
      }
    });
  }
  const lists = (byWeek) => Object.fromEntries(Object.entries(byWeek).map(([w, set]) => [w, [...set]]));
  const projectLists = Object.fromEntries(
    Object.entries(projects).map(([name, p]) => [name, { weeks: p.weeks, ucs: lists(p.ucs), firstMs: p.firstMs, cwd: p.cwd }]),
  );
  return { weeks, ucs: lists(ucs), projects: projectLists, bytes };
}

if (!isMainThread && workerData?.ritmo) {
  parentPort.postMessage(scanFiles(workerData.files, workerData.options));
}
