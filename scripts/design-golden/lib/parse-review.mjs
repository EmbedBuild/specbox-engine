/**
 * UC-13002 (US-130) · lee una revisión hecha con la rúbrica de /design-review.
 *
 * El formato de rubric.md es una tabla de 8 criterios, una línea «Total: N/40 · Veredicto: …» y una
 * tabla de defectos. Las revisiones reales lo escriben de varias formas (el total como fila de la
 * tabla, el veredicto en su propio apartado, los defectos como lista numerada), así que el lector
 * acepta todas y dice lo que no encontró en lugar de inventarlo.
 */

export const VERDICTS = ['Approve', 'Needs changes', 'Block'];
const SEVERITIES = ['alta', 'media', 'baja'];

const VERDICT_RE = /\b(Approve|Needs[ -]changes|Block)\b/i;

function normVerdict(s) {
  const v = String(s).toLowerCase().replace('-', ' ');
  return VERDICTS.find((x) => x.toLowerCase() === v) || null;
}

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

const isSeparator = (line) => /^\|?\s*:?-{2,}/.test(line.trim());
const plain = (s) => s.replace(/\*\*|__|`/g, '').trim();

/** Las líneas de un apartado: desde su título hasta el siguiente del mismo nivel o más alto. */
function section(lines, test) {
  const start = lines.findIndex((l) => /^#{1,6}\s/.test(l) && test(l));
  if (start < 0) return null;
  const level = lines[start].match(/^#+/)[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(start + 1, end);
}

function parseVerdict(lines) {
  // 1. El veredicto pegado a su etiqueta: «Total: 32/40 · Veredicto: Needs changes», «**Veredicto: Block**».
  const LABELLED = /(?:veredicto|verdict)\s*\**\s*[:：]\s*\**\s*(Approve|Needs[ -]changes|Block)\b/i;
  for (const line of lines) {
    const m = line.match(LABELLED);
    if (m) return normVerdict(m[1]);
  }
  // 2. «## 2. Veredicto» y, debajo, «**Needs changes.** …».
  const body = section(lines, (l) => /veredicto|verdict/i.test(l));
  if (body) {
    for (const line of body) {
      const m = line.match(VERDICT_RE);
      if (m) return normVerdict(m[1]);
    }
  }
  // 3. Como último recurso, una línea que hable del veredicto y nombre uno.
  for (const line of lines) {
    if (!/veredicto|verdict/i.test(line)) continue;
    const m = line.slice(line.search(/veredicto|verdict/i)).match(VERDICT_RE);
    if (m) return normVerdict(m[1]);
  }
  return null;
}

function parseTotal(lines) {
  for (const line of lines) {
    if (!/total/i.test(line)) continue;
    const m = plain(line).match(/total[^0-9]{0,40}?(\d{1,2}(?:[.,]\d+)?)\s*\/\s*40\b/i);
    if (m) return Number(m[1].replace(',', '.'));
  }
  return null;
}

/** Las notas de los 8 criterios: las filas «| n | criterio | nota | … |» con n de 1 a 8. */
function parseScores(lines) {
  const scores = {};
  for (const line of lines) {
    if (!line.trim().startsWith('|') || isSeparator(line)) continue;
    const c = cells(line).map(plain);
    const n = Number(c[0]);
    if (!Number.isInteger(n) || n < 1 || n > 8 || c.length < 3) continue;
    const nota = Number(String(c[2]).replace(',', '.').replace(/\s*\/\s*5$/, ''));
    if (Number.isFinite(nota) && nota >= 0 && nota <= 5 && !(n in scores)) scores[n] = { criterio: c[1], nota };
  }
  return scores;
}

function severityOf(text) {
  const m = plain(text).toLowerCase().match(/\b(alta|media|baja|high|medium|low)\b/);
  if (!m) return null;
  return { high: 'alta', medium: 'media', low: 'baja' }[m[1]] || m[1];
}

/** Los defectos: la tabla de la rúbrica (Severidad | Dónde | Qué está mal | Qué hacer) o una lista. */
function parseDefects(lines) {
  const body = section(lines, (l) => /defectos|defects/i.test(l));
  if (!body) return [];
  const defects = [];
  const tableRows = body.filter((l) => l.trim().startsWith('|') && !isSeparator(l));
  if (tableRows.length > 1) {
    const header = cells(tableRows[0]).map((h) => plain(h).toLowerCase());
    const col = (re) => header.findIndex((h) => re.test(h));
    const iSev = col(/severidad|severity/);
    const iWhere = col(/dónde|donde|where|ubicaci/);
    const iWhat = col(/qué está mal|que esta mal|problema|what/);
    const iFix = col(/qué hacer|que hacer|fix|arreglo/);
    for (const row of tableRows.slice(1)) {
      const c = cells(row);
      const get = (i) => (i >= 0 && i < c.length ? plain(c[i]) : '');
      const severidad = SEVERITIES.includes(get(iSev).toLowerCase()) ? get(iSev).toLowerCase() : severityOf(get(iSev));
      const item = { severidad, donde: get(iWhere), que: get(iWhat), hacer: get(iFix) };
      item.texto = [item.donde, item.que, item.hacer].filter(Boolean).join(' · ');
      // Cabeceras que no se reconocen: la fila entera es el defecto, para no perderla.
      if (iWhere < 0 && iWhat < 0 && iFix < 0) {
        item.texto = c.map(plain).filter(Boolean).join(' · ');
        item.que = item.texto;
        item.severidad = item.severidad || severityOf(item.texto);
      }
      if (item.texto) defects.push(item);
    }
    return defects;
  }
  // Lista numerada o con viñetas. Abre un defecto la línea al nivel del primero; las viñetas
  // sangradas debajo («Qué falla», «Qué hacer») y el resto de líneas son del defecto abierto.
  let current = null;
  let top = null;
  for (const line of body) {
    const open = line.match(/^(\s*)(?:\d+[.)]|[-*])\s+(.*)$/);
    if (open && (top === null || open[1].length <= top)) {
      if (top === null) top = open[1].length;
      if (current) defects.push(current);
      current = { texto: plain(open[2]) };
    } else if (current && line.trim()) {
      current.texto += ` ${plain(line)}`;
    }
  }
  if (current) defects.push(current);
  for (const d of defects) {
    d.severidad = severityOf(d.texto.slice(0, 40));
    d.donde = '';
    d.que = d.texto;
    d.hacer = '';
  }
  return defects;
}

function parsePriorities(lines) {
  const body = section(lines, (l) => /problemas prioritarios|prioridades|priorit/i.test(l));
  if (!body) return [];
  return body.map((l) => l.match(/^\s*(?:\d+[.)]|[-*])\s+(.*)$/)).filter(Boolean).map((m) => plain(m[1]));
}

/**
 * Lee una revisión en Markdown y devuelve `{veredicto, total, notas, defectos, prioridades, avisos}`.
 * `avisos` dice lo que no se pudo leer; nada se rellena por defecto.
 */
export function parseReview(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const veredicto = parseVerdict(lines);
  const total = parseTotal(lines);
  const notas = parseScores(lines);
  const defectos = parseDefects(lines);
  const prioridades = parsePriorities(lines);
  const avisos = [];
  if (!veredicto) avisos.push('sin veredicto');
  if (total === null) avisos.push('sin total');
  if (Object.keys(notas).length < 8) avisos.push(`${Object.keys(notas).length} de 8 notas`);
  return { veredicto, total, notas, defectos, prioridades, avisos };
}
