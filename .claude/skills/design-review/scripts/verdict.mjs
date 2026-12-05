#!/usr/bin/env node
// /design-review: el veredicto se calcula con la lista de comprobación (US-133 · UC-13302).
//
// El revisor marca cada punto de la lista de la pantalla (los del brief y los fijos de su plataforma):
//
//   ## Lista de comprobación
//   | Punto | Resultado | Ancho | Zona | Por qué |
//   | C-01  | cumple    | 1440  | 40,180,880,420 | … |
//   | C-05  | no cumple | 390   | `#lista .fila` | … |
//   | F-16  | no aplica | —     | —     | la pantalla no tiene controles |
//   ## Observaciones
//   ## Tres problemas prioritarios
//
// Este guion no le pregunta nada a nadie: con la revisión, la lista, la medición de verify y el código
// da siempre el mismo veredicto. El que escriba el revisor no cuenta.
//
// Resultado de cada punto:
// - Con regla (desbordamiento, contraste…): lo decide la medición. No cumple si la regla tiene
//   hallazgos, salvo que el revisor marque «no aplica» citando entre «» una frase que esté en el brief
//   (hallazgo justificado). Sin medición, cuenta lo que marcó el revisor.
// - Sin regla: lo que marcó el revisor. Un «no cumple» sin una zona válida (su ancho y un rectángulo
//   x,y,ancho,alto dentro de la captura de ese ancho, o un selector cuyas marcas están, enteras, en el
//   código) y un «no aplica» sin motivo quedan «sin justificar» y no cuentan. Un punto que no aparece
//   queda «sin revisar», y también un punto esencial marcado «no aplica».
// - El desbordamiento (esencial) no se justifica con el brief. Sin medición, un punto con regla lo
//   decide el revisor y cuenta por su criterio, como los demás.
//
// Veredicto:
// - «sin veredicto» si un punto esencial queda sin revisar;
// - «Block» si no cumple un punto esencial;
// - «Needs changes» si no cumple un punto de tarea (criterios 1, 2, 6 y 7) o uno que decide la medición;
// - «Approve» en los demás casos.
//
// Notas: por criterio, round(5 × cumple / (cumple + no cumple)), o 5 si no tiene puntos evaluados.
// Total sobre 40; tarea (1, 2, 6, 7) y estética (3, 4, 5, 8) sobre 20 cada una. La estética no
// mueve el veredicto, y las observaciones no cambian nada.
//
// Solo con las medidas (UC-14903, desde la 6.53.0, el modo de /design-review verify y de /implement):
// sin revisor, cuentan solo los puntos con regla, que decide la medición de verify. «Block» si falla
// un punto esencial (el desbordamiento), «Needs changes» si falla otro, «Approve» si no; nunca «sin
// veredicto», porque no queda ningún punto que alguien tenga que revisar. El juicio visual de lo que
// no se mide queda en la aceptación de la persona.
//
// Uso:
//   node verdict.mjs --review <revision.md> (--checklist <lista.json> | --brief <brief.md>)
//                    [--verify <pantalla-verify.json>] [--code <fichero>] [--platform web|flutter]
//                    [--out <veredicto.json>]
//   node verdict.mjs --solo-medidas --verify <pantalla-verify.json> (--checklist <lista.json> | --brief <brief.md>)
//                    [--code <fichero>] [--platform web|flutter] [--out <veredicto.json>]
// Escribe la línea «Total: N/40 · Tarea: a/20 · Estética: b/20 · Veredicto: X» y el JSON (en --out o,
// sin él, a continuación de la línea). Sale con 0, o con 1 si falta algo para calcularlo.

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  AESTHETIC_CRITERIA,
  TASK_CRITERIA,
  briefWithoutChecklist,
  fullChecklist,
  normalizeText,
} from './checklist.mjs';

export const RESULTS = ['cumple', 'no cumple', 'no aplica'];
export const VERDICTS = ['Approve', 'Needs changes', 'Block', 'sin veredicto'];

// Clases de utilidad que salen en cualquier parte: no identifican un elemento.
const GENERIC = new Set(['flex', 'grid', 'block', 'hidden', 'inline-flex', 'items-center', 'justify-between', 'w-full', 'h-full', 'relative', 'absolute', 'container', 'row', 'col']);

const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const plain = (s) => String(s ?? '').replace(/\*\*|__/g, '').trim();

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}
const isSeparator = (line) => /^\|?\s*:?-{2,}/.test(line.trim());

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

function listItems(body) {
  return (body || [])
    .map((l) => /^\s*(?:\d+[.)]|[-*+])\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => plain(m[1]))
    .filter(Boolean);
}

/** «cumple», «No cumple», «n/a»… → uno de RESULTS, o null si no se entiende. */
export function normResult(v) {
  // Sin adornos: comillas, código, negritas, emojis de marca y lo que vaya entre paréntesis.
  const t = fold(plain(v))
    .replace(/[«»"'`*_]/g, '')
    .replace(/[\u2700-\u27bf\u2600-\u26ff\u{1F300}-\u{1FAFF}\ufe0f]/gu, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[.:;,]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^no cumple\b/.test(t) || /^no$/.test(t) || /^cumple (en )?parte\b|^cumple parcial/.test(t)) return 'no cumple';
  if (/^no aplica\b/.test(t) || /^n\/?a$/.test(t)) return 'no aplica';
  if (/^cumple\b/.test(t) || /^si$/.test(t)) return 'cumple';
  return null;
}

/** La zona: un rectángulo «x,y,ancho,alto» o un selector entre comillas invertidas; si no, null. */
export function parseZone(v) {
  const raw = String(v ?? '').trim();
  const sel = /`([^`]+)`/.exec(raw);
  if (sel) return { tipo: 'selector', valor: sel[1].trim() };
  const nums = plain(raw).replace(/px/gi, '').split(/[,;×x\s]+/).filter(Boolean);
  if (nums.length === 4 && nums.every((n) => /^-?\d+(?:\.\d+)?$/.test(n))) {
    const [x, y, w, h] = nums.map(Number);
    return { tipo: 'rect', x, y, w, h };
  }
  return null;
}

/**
 * Lee una revisión con la lista: {puntos: {id: {resultado, ancho, zona, porque}}, observaciones,
 * prioridades, revisor: {veredicto, total}} (lo del revisor solo se guarda: no cuenta).
 */
/**
 * ¿La fila empieza por un punto de la lista (C-01, F-07, I-01…), con o sin barra y con o sin negritas?
 * I-NN son los puntos de las interacciones del brief (UC-13404).
 */
const POINT_ROW = /^\s*\|?\s*[*_`]*([CFI]-\d{1,2})\b/i;

export function parseChecklistReview(md) {
  const lines = String(md ?? '').split('\n');
  const puntos = {};
  // La tabla de la sección «Lista de comprobación»; si el revisor la tituló de otra forma, cualquier
  // tabla con filas de puntos.
  const sectionBody = section(lines, (l) => /lista de comprobaci[oó]n/i.test(l));
  const body = sectionBody && sectionBody.some((l) => POINT_ROW.test(l)) ? sectionBody : lines;
  const firstPoint = body.findIndex((l) => POINT_ROW.test(l) && l.includes('|'));
  if (firstPoint >= 0) {
    // La cabecera: la última fila con barras antes de la primera fila de puntos que no sea separador.
    let headerLine = null;
    for (let i = firstPoint - 1; i >= 0 && i >= firstPoint - 3; i--) {
      if (body[i].includes('|') && !isSeparator(body[i])) { headerLine = body[i]; break; }
    }
    const header = headerLine ? cells(headerLine).map((h) => fold(plain(h)).replace(/[*_`]/g, '')) : [];
    const col = (re, fallback) => {
      const i = header.findIndex((h) => re.test(h));
      return i >= 0 ? i : fallback;
    };
    const iId = col(/^punto|^id/, 0);
    const iRes = col(/resultado|estado|veredicto/, 1);
    const iW = col(/ancho/, 2);
    const iZone = col(/zona|donde|elemento/, 3);
    const iWhy = col(/por que|motivo|justificacion/, 4);
    for (const row of body.slice(firstPoint)) {
      if (!row.includes('|') || isSeparator(row)) continue;
      const c = cells(row);
      // «C-1» es C-01.
      const id = plain(c[iId] ?? '').replace(/[*_`]/g, '').toUpperCase().replace(/^([CFI])-(\d)$/, '$1-0$2');
      if (!/^[CFI]-\d{2}$/.test(id) || id in puntos) continue;
      const w = plain(c[iW] ?? '').replace(/[*_`]/g, '').replace(/\s*px$/i, '');
      puntos[id] = {
        resultado: normResult(c[iRes]),
        resultado_escrito: plain(c[iRes] ?? ''),
        ancho: /^\d+$/.test(w) ? Number(w) : null,
        zona: parseZone(c[iZone]),
        porque: plain(c[iWhy] ?? ''),
      };
    }
  }
  const observaciones = listItems(section(lines, (l) => /observaciones/i.test(l)));
  const prioridades = listItems(section(lines, (l) => /problemas prioritarios|prioridades/i.test(l)));
  const verdictLine = lines.find((l) => /veredicto\s*\**\s*:/i.test(l)) ?? '';
  const totalLine = lines.find((l) => /total[^0-9]{0,20}\d{1,2}\s*\/\s*40/i.test(l)) ?? '';
  return {
    puntos,
    observaciones,
    prioridades,
    revisor: {
      veredicto: /\b(Approve|Needs[ -]changes|Block)\b/i.exec(verdictLine.slice(verdictLine.search(/veredicto/i)))?.[1] ?? null,
      total: Number(/(\d{1,2})\s*\/\s*40/.exec(totalLine)?.[1] ?? NaN) || null,
    },
  };
}

/** ¿El rectángulo cae dentro de la captura de ese ancho? Sin medición, basta con que sea positivo. */
function rectInside(zone, ancho, verify) {
  if (!(zone.w > 0 && zone.h > 0 && zone.x >= 0 && zone.y >= 0)) return false;
  if (!verify?.anchos) return true;
  const m = verify.anchos[String(ancho)];
  if (!m) return false;
  const width = Number(m.viewport ?? ancho);
  const height = Number(m.alto);
  return zone.x + zone.w <= width && (!Number.isFinite(height) || zone.y + zone.h <= height);
}

/**
 * ¿Las marcas del selector están en el código? Sus #id y .clases poco comunes, enteros (un trozo de
 * clase no vale); sin ellas, sus etiquetas (`<ol`) o sus nombres de widget de Flutter (`ListTile`).
 */
function selectorInCode(selector, code) {
  if (!selector) return false;
  if (code == null) return true;
  const src = String(code);
  const whole = (token, text) => new RegExp(`(^|[^\\w-])${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w-])`, 'i').test(text);
  // Para validar basta con que el #id y las .clases estén, enteros, en el código (también las cortas,
  // como .btn); solo las de utilidad (flex, grid…) no identifican nada por sí solas.
  const tokens = [...selector.matchAll(/#([\w-]+)|\.([\w-]+)/g)].map((m) => (m[1] || m[2]).toLowerCase());
  const marks = tokens.filter((t) => t.length >= 2 && !GENERIC.has(t));
  if (marks.length) return marks.every((t) => whole(t, src));
  if (tokens.length) return tokens.every((t) => whole(t, src)) && /[\s>+~]?[a-z][\w-]*[.#]/i.test(selector);
  const names = (selector.match(/(?:^|[\s>+~])([A-Za-z][\w-]*)/g) ?? []).map((t) => t.trim().replace(/^[>+~]/, ''));
  if (!names.length) return false;
  return names.every((n) => (/^[A-Z]/.test(n) ? new RegExp(`\\b${n}\\b`).test(src) : src.toLowerCase().includes(`<${n.toLowerCase()}`)));
}

/** Una frase entre «» del motivo que esté, literal, en el brief (sin la propia lista). */
function briefPhrase(porque, briefMd) {
  if (!briefMd) return null;
  const haystack = normalizeText(briefWithoutChecklist(briefMd));
  for (const m of String(porque).matchAll(/«([^»]{6,})»/g)) {
    const phrase = normalizeText(m[1]);
    if (haystack.includes(phrase)) return m[1];
  }
  return null;
}

/**
 * El veredicto de una pantalla.
 * @param {{lista: {puntos: object[]}, revision: string|object, verify?: object, codigo?: string, brief?: string}} input
 */
export function computeVerdict({ lista, revision, verify = null, codigo = null, brief = null }) {
  const review = typeof revision === 'string' ? parseChecklistReview(revision) : revision;
  const findings = verify?.hallazgos ?? null;
  const puntos = (lista?.puntos ?? []).map((p) => {
    const mark = review.puntos[p.id] ?? null;
    const out = {
      id: p.id,
      criterio: p.criterio,
      esencial: !!p.esencial,
      regla: p.regla ?? null,
      texto: p.texto,
      marcado: mark?.resultado ?? null,
      ancho: mark?.ancho ?? null,
      zona: mark?.zona ?? null,
      porque: mark?.porque ?? '',
    };
    // UC-13403: la accesibilidad solo la decide la herramienta; si no se midió (sin axe-core, o un
    // informe anterior), el punto no aplica y no mueve la nota.
    if (p.regla === 'accesibilidad' && !verify?.accesibilidad?.medida) {
      return { ...out, decide: 'medicion', estado: 'no aplica', motivo: 'accesibilidad sin medir' };
    }
    if (p.regla && findings) {
      const own = findings.filter((f) => f.regla === p.regla);
      out.hallazgos = own.length;
      out.decide = 'medicion';
      if (!own.length) return { ...out, estado: 'cumple' };
      // Un punto esencial con regla (el desbordamiento) no se justifica con el brief.
      const phrase = mark?.resultado === 'no aplica' && !p.esencial ? briefPhrase(mark.porque, brief) : null;
      if (phrase) return { ...out, estado: 'cumple', justificado: phrase };
      const first = own[0];
      // La zona es la del hallazgo; la que escribió el revisor se guarda aparte (para la detección del revisor solo).
      return { ...out, estado: 'no cumple', ancho: first.ancho ?? out.ancho, zona: { tipo: 'selector', valor: first.selector ?? '' }, zona_revisor: mark?.zona ?? null, porque_revisor: mark?.porque ?? '' };
    }
    out.decide = 'revisor';
    if (!mark || !mark.resultado) return { ...out, estado: 'sin revisar' };
    if (mark.resultado === 'no aplica') {
      // Un punto esencial siempre aplica: marcarlo «no aplica» es no revisarlo.
      if (p.esencial) return { ...out, estado: 'sin revisar', motivo: 'un punto esencial no puede no aplicar' };
      return mark.porque ? { ...out, estado: 'no aplica' } : { ...out, estado: 'sin justificar', motivo: 'no aplica sin motivo' };
    }
    const zone = mark.zona;
    const widthOk = mark.ancho != null && (!verify?.anchos || String(mark.ancho) in verify.anchos);
    const valid = !!zone && widthOk && (zone.tipo === 'rect' ? rectInside(zone, mark.ancho, verify) : selectorInCode(zone.valor, codigo));
    // Un «cumple» sin zona válida cuenta igual, pero el informe lo dice: el formato pide la zona.
    if (mark.resultado === 'cumple') return { ...out, estado: 'cumple', zona_valida: valid };
    return valid ? { ...out, estado: 'no cumple', zona_valida: true } : { ...out, estado: 'sin justificar', zona_valida: false, motivo: !zone ? 'sin zona' : !widthOk ? 'sin ancho medido' : 'la zona no está en la captura ni en el código' };
  });

  const ids = (pred) => puntos.filter(pred).map((p) => p.id);
  const fallan = ids((p) => p.estado === 'no cumple');
  const sinJustificar = ids((p) => p.estado === 'sin justificar');
  const sinRevisar = ids((p) => p.estado === 'sin revisar');
  const cumpleSinZona = ids((p) => p.estado === 'cumple' && p.zona_valida === false);

  let veredicto;
  // Un «no cumple» sin justificar no cuenta, tampoco en un punto esencial (UC-13302 AC-02).
  if (puntos.some((p) => p.esencial && p.estado === 'sin revisar')) veredicto = 'sin veredicto';
  else if (puntos.some((p) => p.esencial && p.estado === 'no cumple')) veredicto = 'Block';
  else if (puntos.some((p) => p.estado === 'no cumple' && (TASK_CRITERIA.includes(p.criterio) || p.decide === 'medicion'))) veredicto = 'Needs changes';
  else veredicto = 'Approve';

  const notas = {};
  for (let c = 1; c <= 8; c++) {
    const ok = puntos.filter((p) => p.criterio === c && p.estado === 'cumple').length;
    const ko = puntos.filter((p) => p.criterio === c && p.estado === 'no cumple').length;
    notas[c] = ok + ko ? Math.round((5 * ok) / (ok + ko)) : 5;
  }
  const sum = (list) => list.reduce((a, c) => a + notas[c], 0);
  const total = sum([1, 2, 3, 4, 5, 6, 7, 8]);
  const tarea = sum(TASK_CRITERIA);
  const estetica = sum(AESTHETIC_CRITERIA);
  return {
    linea: `Total: ${total}/40 · Tarea: ${tarea}/20 · Estética: ${estetica}/20 · Veredicto: ${veredicto}`,
    veredicto,
    total,
    tarea,
    estetica,
    notas,
    fallan,
    sin_justificar: sinJustificar,
    sin_revisar: sinRevisar,
    cumple_sin_zona: cumpleSinZona,
    puntos,
    observaciones: review.observaciones,
    prioridades: review.prioridades,
    // Lo que escribió el revisor como veredicto o total: se guarda para comparar, no cuenta.
    ignorado: review.revisor,
  };
}

/**
 * El veredicto de una pantalla solo con lo medido (UC-14903): los puntos con regla de la lista, con la
 * medición de verify y sin revisión. Los tres problemas prioritarios salen de los puntos que fallan,
 * primero los esenciales.
 * @param {{lista: {puntos: object[]}, verify: object, codigo?: string, brief?: string}} input
 */
export function computeMeasuredVerdict({ lista, verify, codigo = null, brief = null }) {
  if (!verify || !Array.isArray(verify.hallazgos)) {
    throw new Error('el veredicto solo con medidas necesita la medición de verify (--verify)');
  }
  const todos = lista?.puntos ?? [];
  const medidos = { ...lista, puntos: todos.filter((p) => p.regla) };
  const sinRevision = { puntos: {}, observaciones: [], prioridades: [], revisor: { veredicto: null, total: null } };
  const r = computeVerdict({ lista: medidos, revision: sinRevision, verify, codigo, brief });
  const detalle = (p) => verify.hallazgos.find((f) => f.regla === p.regla)?.detalle ?? p.texto;
  const prioridades = r.puntos
    .filter((p) => p.estado === 'no cumple')
    .sort((a, b) => Number(b.esencial) - Number(a.esencial))
    .slice(0, 3)
    .map((p) => `**${p.id} (${p.ancho ?? '—'}, \`${p.zona?.valor ?? ''}\`):** ${detalle(p)}`);
  return {
    ...r,
    modo: 'solo-medidas',
    sin_medir: todos.length - medidos.puntos.length,
    prioridades,
    ignorado: null,
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

function main(argv) {
  const reviewPath = arg(argv, '--review');
  const checklistPath = arg(argv, '--checklist');
  const briefPath = arg(argv, '--brief');
  const platform = arg(argv, '--platform') ?? 'web';
  const verifyPath = arg(argv, '--verify');
  const soloMedidas = argv.includes('--solo-medidas');
  const missing = soloMedidas ? !verifyPath || (!checklistPath && !briefPath) : !reviewPath || (!checklistPath && !briefPath);
  if (missing) {
    process.stderr.write(
      'Uso: node verdict.mjs --solo-medidas --verify <json> (--checklist <lista.json> | --brief <brief.md>) [--code <fichero>] [--platform web|flutter] [--out <json>]\n' +
        '     node verdict.mjs --review <revision.md> (--checklist <lista.json> | --brief <brief.md>) [--verify <json>] [--code <fichero>] [--platform web|flutter] [--out <json>]\n',
    );
    return 1;
  }
  const read = (p) => readFileSync(resolve(p), 'utf8');
  try {
    const brief = briefPath ? read(briefPath) : null;
    const lista = checklistPath ? JSON.parse(read(checklistPath)) : fullChecklist(brief, platform);
    const codePath = arg(argv, '--code');
    const verify = verifyPath ? JSON.parse(read(verifyPath)) : null;
    const codigo = codePath ? read(codePath) : null;
    const result = soloMedidas
      ? computeMeasuredVerdict({ lista, verify, codigo, brief })
      : computeVerdict({ lista, revision: read(reviewPath), verify, codigo, brief });
    const out = arg(argv, '--out');
    const json = `${JSON.stringify(result, null, 2)}\n`;
    if (out) writeFileSync(resolve(out), json);
    process.stdout.write(`${result.linea}\n${out ? '' : json}`);
    return 0;
  } catch (e) {
    process.stderr.write(`No se puede calcular el veredicto: ${e.message}\n`);
    return 1;
  }
}

const invokedDirectly = (() => {
  try {
    return process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
})();
if (invokedDirectly) process.exitCode = main(process.argv.slice(2));
