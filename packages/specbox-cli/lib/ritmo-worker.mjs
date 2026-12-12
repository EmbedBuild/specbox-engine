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
 * - **bloqueo de hook** (UC-15801): un `tool_result` con error cuyo texto empieza por «<Evento>:<tool>
 *   hook error:» (o con `permissionDecision` de un hook de PreToolUse), o un adjunto
 *   `hook_blocking_error`; con el nombre del hook (`hookBlockName`). Un `hook_cancelled` (se pasó de
 *   tiempo) no es un bloqueo, ni una respuesta de Bash que cita ese texto.
 * - **compactación**: una línea `system` con `subtype` «compact_boundary».
 * - **contexto de hooks**: los bytes UTF-8 de lo que añaden los hooks (contexto, mensajes y bloqueos).
 * - **lecturas de código**: de las herramientas, las que leen o buscan código (`isCodeRead`).
 * Los bloqueos, las compactaciones y el contexto de hooks salen como sucesos con el uuid de su línea
 * (`events`): quien junta los hilos los cuenta una vez por uuid en todo el recorrido (una línea
 * repetida al reanudar la sesión trae el mismo uuid, quizá en otro fichero y en otro hilo).
 */
import { closeSync, openSync, readSync } from "node:fs";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { SUBAGENT_TOOLS, isReviewSubagent } from "./subagentes.mjs";

const NEEDLE = Buffer.from('"type":"assistant"');
const HOOK_NEEDLE = Buffer.from('"hook_non_blocking_error"');
const NOT_HOOKS = /(^|[\/"\s])implement-(checkpoint|healing)\.mjs/;
/**
 * UC-15801: las líneas de bloqueos, compactaciones y contexto de hooks llevan alguna de estas
 * subcadenas, y al principio (el tipo del adjunto, el `subtype`, o el texto del `tool_result`, que
 * empieza por el evento); solo se buscan en los primeros `HEAD` bytes, para no recorrer entera cada
 * línea «user». Un bloqueo por `permissionDecision` también lleva «hook error: » en su texto.
 */
const EXTRA_NEEDLES = ["hook error: ", '"hook_blocking_error"', '"hook_additional_context"', '"hook_system_message"'].map((s) => Buffer.from(s));
const HOOK_WORD = Buffer.from("hook");
const COMPACT_NEEDLE = Buffer.from('"compact_boundary"');
/** Una compactación empieza la cadena de la conversación: su línea abre con `{"parentUuid":null`. */
const NULL_PARENT = Buffer.from('{"parentUuid":null');
const HEAD = 1024;
/** El texto de un bloqueo empieza por el evento: «PreToolUse:Edit hook error: …». */
const BLOCK_TEXT = /^(PreToolUse|PostToolUse|Stop|SubagentStop|UserPromptSubmit):\S* hook error:/;
const EVENT_PREFIX = /^((?:PreToolUse|PostToolUse|Stop|SubagentStop|UserPromptSubmit)(?::\S*?)?) hook error:/;
const READ_TOOLS = new Set(["Read", "Grep", "Glob"]);
const READ_PROGRAMS = new Set(["grep", "rg", "cat", "head", "tail", "find"]);

/** El nombre del fichero `.mjs` de una orden («node "/a b/ñ/x.mjs"» → «x»), o null si no lleva ninguno. */
function mjsName(command) {
  const cmd = String(command ?? "");
  const end = cmd.search(/\.mjs(?=["'\s\]]|$)/);
  if (end === -1) return null;
  const head = cmd.slice(0, end);
  const slash = Math.max(head.lastIndexOf("/"), head.lastIndexOf("\\"));
  const name = slash >= 0 ? head.slice(slash + 1) : head.slice(Math.max(head.lastIndexOf(" "), head.lastIndexOf('"'), head.lastIndexOf("'")) + 1);
  return name || null;
}

/**
 * Los avisos con que empiezan los bloqueos de los hooks del engine que llegan como «[command hook N]»
 * (sin la orden): el principio del título y el hook. Una prueba comprueba que cada aviso sigue en su
 * fichero.
 */
export const HOOK_WARNINGS = [
  ["QUALITY FIRST", "quality-first-guard"],
  ["CI LOCAL DE OTRO COMMIT", "ci-local-pr-guard"],
  ["CI LOCAL SIN PASAR", "ci-local-pr-guard"],
  ["COMMIT BLOQUEADO", "commit-spec-guard"],
  ["PIPELINE PHASE GUARD", "pipeline-phase-guard"],
  ["LINT: el commit", "pre-commit-lint"],
  ["[file-ownership-guard]", "file-ownership-guard"],
  ["GUARDIA DE CALIDAD", "no-bypass-guard"],
  ["PUERTA DE DISEÑO", "design-gate"],
  ["DESIGN GATE", "design-system-gate"],
  ["SPEC GUARD: código escrito en", "spec-guard"],
  ["SPEC GUARD: la reserva de la UC", "spec-guard"],
  ["SPEC GUARD: el PRD no cambia", "prd-sync-guard"],
  ["SPEC GUARD: la UC no está lista", "merge-guard"],
];

/**
 * El nombre de un bloqueo, en este orden: (1) el fichero `.mjs` de la orden entre corchetes
 * («[node "…/a.mjs"]» → «a»); (2) sin ella, se quita «[command hook N]: » y el título es la primera
 * línea no vacía ni solo de «=»; (3) «por la medida <clave>» (bloqueos por JSON de SpecBox) →
 * «medida <clave>»; (4) un título que empieza por un aviso de `HOOK_WARNINGS` → ese hook; (5) si no,
 * «<evento> · <título hasta 60 caracteres>»; (6) sin título, el evento del principio del texto
 * («PreToolUse:WebFetch») o `fallback` (el `hookName` del adjunto).
 */
export function hookBlockName(text, fallback = null) {
  const t = String(text ?? "");
  const ev = EVENT_PREFIX.exec(t);
  const event = ev ? ev[1] : fallback || "desconocido";
  let rest = ev ? t.slice(ev[0].length).replace(/^\s+/, "") : t;
  const bracket = /^\[([^\]]*)\]/.exec(rest);
  const fromCmd = bracket ? mjsName(bracket[1]) : null;
  if (fromCmd) return fromCmd;
  rest = rest.replace(/^\[command hook \d+\]:?\s*/, "");
  const medida = /por la medida ([\w.-]+)/.exec(rest);
  if (medida) return `medida ${medida[1].replace(/\.$/, "")}`;
  const title = rest.split("\n").map((l) => l.trim()).find((l) => l && !/^=+$/.test(l)) ?? "";
  if (!title) return event;
  const known = HOOK_WARNINGS.find(([prefix]) => title.startsWith(prefix));
  if (known) return known[1];
  return `${event} · ${title.slice(0, 60)}`;
}

/**
 * Si una llamada lee o busca código: Read, Grep, Glob, o Bash cuyo programa es grep, rg, cat, head,
 * tail, find o «sed -n» (también tras «cd … &&»).
 */
export function isCodeRead(name, input) {
  if (READ_TOOLS.has(name)) return true;
  if (name !== "Bash") return false;
  let cmd = String(input?.command ?? "").trim();
  const cd = /^cd\s+(?:"[^"]*"|'[^']*'|\S+)\s*&&\s*/;
  while (cd.test(cmd)) cmd = cmd.replace(cd, "");
  const [prog, arg] = cmd.split(/\s+/);
  const base = String(prog ?? "").split("/").pop();
  if (READ_PROGRAMS.has(base)) return true;
  return base === "sed" && arg === "-n";
}

/** El texto de un `tool_result` (una cadena o una lista de bloques de texto). */
function resultText(c) {
  if (typeof c?.content === "string") return c.content;
  if (Array.isArray(c?.content)) return c.content.map((x) => (typeof x?.text === "string" ? x.text : "")).join("");
  return "";
}

/**
 * Los bloqueos de una línea «user»: cada `tool_result` con error cuyo texto empieza por el evento, o
 * todos los de una línea con `permissionDecision` de un hook de PreToolUse (en los registros de S47 a
 * S50 los dos detectores coinciden siempre). Los rechazos de plugins (`reasonCode` «hook:tool.check»,
 * «Permission to use … denied by plugins») no cuentan: no son hooks del proyecto.
 */
function userBlocks(d) {
  const content = d.message?.content;
  if (!Array.isArray(content)) return [];
  const pd = d.permissionDecision;
  const byDecision = pd?.source === "hook" && String(pd?.reasonCode ?? "").startsWith("hook:PreToolUse");
  const out = [];
  content.forEach((c, i) => {
    if (!c || c.type !== "tool_result") return;
    const text = resultText(c);
    if ((c.is_error === true && BLOCK_TEXT.test(text)) || byDecision) out.push({ i, text, name: hookBlockName(text) });
  });
  return out;
}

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
  return {
    calls: 0, calls_main: 0, calls_sub: 0, ctx_main: 0, subagents: 0, review_subagents: 0, hook_not_found: 0, hook_missing_args: 0, hook_other: 0,
    // UC-15801: los tres primeros se suman al juntar los hilos, desde `events`.
    hook_blocks: 0, compactions: 0, hook_context_bytes: 0, tools_total: 0, tools_read_code: 0,
  };
}

/** Recorre un fichero por trozos y llama a `onLine` solo con las respuestas del asistente y las líneas de hooks. */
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
    if (line.length === 0) return;
    if (line.indexOf(NEEDLE) === -1 && line.indexOf(HOOK_NEEDLE) === -1) {
      const head = line.length > HEAD ? line.subarray(0, HEAD) : line;
      // Primero una búsqueda barata («hook»); las agujas concretas, solo si aparece.
      const hooky = head.indexOf(HOOK_WORD) !== -1 && EXTRA_NEEDLES.some((n) => head.indexOf(n) !== -1);
      if (!hooky && !(line.subarray(0, NULL_PARENT.length).equals(NULL_PARENT) && head.indexOf(COMPACT_NEEDLE) !== -1)) return;
    }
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
 * UC-15801: `events` lleva los bloqueos, las compactaciones y el contexto de hooks, cada uno con su
 * clave (el uuid de la línea), semana, proyecto, clase, nombre y bytes; se cuentan al juntar.
 */
export function scanFiles(files, { since = null, until = null } = {}) {
  const weeks = {};
  const ucs = {};
  const projects = {};
  const events = [];
  const seenKeys = new Set();
  let bytes = 0;
  const inRange = (ts) => {
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) return false;
    if (since !== null && ms < since) return false;
    if (until !== null && ms > until) return false;
    return true;
  };
  /** Los sucesos de una línea que no es del asistente: bloqueos, compactaciones y contexto de hooks. */
  const hookEvents = (d, project) => {
    const ts = d?.timestamp;
    if (typeof ts !== "string" || !inRange(ts)) return;
    const week = weekOf(ts);
    if (!week) return;
    const uuid = typeof d.uuid === "string" && d.uuid ? d.uuid : null;
    const push = (key, kind, name, text) => {
      // Una vez por clave dentro del hilo; quien junta los hilos vuelve a mirarlo.
      if (key !== null) {
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
      }
      events.push({ key, week, project, kind, name, bytes: text ? Buffer.byteLength(text, "utf8") : 0 });
    };
    if (d.type === "system") {
      if (d.subtype === "compact_boundary") push(uuid, "compact", null, "");
      return;
    }
    if (d.type === "user") {
      for (const b of userBlocks(d)) push(uuid === null ? null : `${uuid}#${b.i}`, "block", b.name, b.text);
      return;
    }
    if (d.type !== "attachment") return;
    const a = d.attachment ?? {};
    if (a.type === "hook_blocking_error") {
      const text = String(a.blockingError?.blockingError ?? "");
      push(uuid, "block", mjsName(a.blockingError?.command) ?? hookBlockName(text, a.hookName), text);
    } else if (a.type === "hook_additional_context" || a.type === "hook_system_message") {
      const text = Array.isArray(a.content) ? a.content.map((x) => String(x ?? "")).join("") : String(a.content ?? "");
      push(uuid, "context", null, text);
    }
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
      if (d?.type !== "assistant" && !hookError) {
        hookEvents(d, f.project);
        return;
      }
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
        add("tools_total");
        if (isCodeRead(c.name, input)) add("tools_read_code");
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
  return { weeks, ucs: lists(ucs), projects: projectLists, events, bytes };
}

if (!isMainThread && workerData?.ritmo) {
  parentPort.postMessage(scanFiles(workerData.files, workerData.options));
}
