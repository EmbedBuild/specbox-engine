/**
 * UC-15001 — el recorrido de los registros de `specbox ritmo`, línea a línea. Se ejecuta en el mismo
 * proceso (`scanFiles`) o en un hilo (`worker_threads`, al final del fichero). Solo lee ficheros: no
 * importa nada de red.
 *
 * Lo que cuenta, igual que la medida del 2026-12-05 (`doc/research/revision-proporcional/` del
 * orquestador):
 * - **llamada**: una respuesta del asistente con su `usage`, una vez por `message.id` y fichero
 *   (Claude Code escribe una línea por bloque de contenido con el mismo id);
 * - **UC entregada**: un `complete_uc`, o un `move_uc` a `review`, de las tools de SpecBox, por UC y
 *   semana ISO;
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
 * Recorre los ficheros (`{path, project, sub}`) y devuelve lo contado por semana.
 * `since`/`until` (ms) dejan fuera lo de antes y lo de después.
 */
export function scanFiles(files, { since = null, until = null } = {}) {
  const weeks = {};
  const ucs = {};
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
      if (typeof ts !== "string" || !inRange(ts)) return;
      const w = weekOf(ts);
      if (!w) return;
      if (hookError) {
        (weeks[w] ??= emptyWeek())[`hook_${hookErrorKind(d.attachment)}`] += 1;
        return;
      }
      const m = d.message ?? {};
      const row = (weeks[w] ??= emptyWeek());
      const u = m.usage;
      if (m.id && !seen.has(m.id) && u && typeof u === "object" && Object.keys(u).length > 0) {
        seen.add(m.id);
        row.calls += 1;
        if (f.sub) row.calls_sub += 1;
        else {
          row.calls_main += 1;
          row.ctx_main += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
        }
      }
      if (!Array.isArray(m.content)) return;
      for (const c of m.content) {
        if (!c || c.type !== "tool_use" || typeof c.name !== "string") continue;
        const input = c.input ?? {};
        if (SUBAGENT_TOOLS.has(c.name)) {
          row.subagents += 1;
          if (isReviewSubagent(input)) row.review_subagents += 1;
          continue;
        }
        const tool = UC_TOOL.exec(c.name);
        if (!tool || typeof input.uc_id !== "string" || !input.uc_id) continue;
        if (tool[1] === "complete_uc" || input.target === "review") (ucs[w] ??= new Set()).add(input.uc_id);
      }
    });
  }
  const ucLists = Object.fromEntries(Object.entries(ucs).map(([w, set]) => [w, [...set]]));
  return { weeks, ucs: ucLists, bytes };
}

if (!isMainThread && workerData?.ritmo) {
  parentPort.postMessage(scanFiles(workerData.files, workerData.options));
}
