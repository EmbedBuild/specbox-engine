/**
 * UC-13002 (US-130) · las cifras de una medición del revisor y su informe.
 *
 * - Falsas alarmas: pantallas limpias con veredicto distinto de «Approve», sobre las que tienen veredicto.
 * - Detección por tipo: variantes cuyo defecto señala el revisor (match.mjs), con y sin los dudosos.
 * - Reglas y revisor: de cada defecto, si lo mide su regla, si lo señala el revisor, los dos o ninguno.
 * - Anclas: coincidencias del veredicto con la valoración del propietario («excelente» = Approve,
 *   «aceptable» = Needs changes, «mala» = Block) y pares de anclas que el revisor ordena igual.
 * - Comparación con la medición anterior.
 *
 * Todo con su número sobre el total: con 43 casos, un porcentaje solo engaña.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { adjudicate, matchVariant } from './match.mjs';

export const RATING_TO_VERDICT = { excelente: 'Approve', aceptable: 'Needs changes', mala: 'Block' };
const RANK = { excelente: 3, aceptable: 2, mala: 1 };
const BLOCK_RULE = { falsas_alarmas_max: 0.10, deteccion_min: 0.80 };

const ratio = (n, d) => ({ n, de: d, pct: d ? Math.round((n / d) * 1000) / 10 : null });
export const fmt = (r) => (r && r.de ? `${r.n} de ${r.de} (${String(r.pct).replace('.', ',')} %)` : 'sin datos');

/**
 * Calcula las cifras de una medición.
 * @param {object[]} results     las líneas de results.jsonl
 * @param {object} catalog       defectos.json (para la regla que mide cada tipo)
 * @param {object} [adjudication] {variante: «detectado» | «no detectado»}, para los dudosos
 */
function highDefects(screens) {
  const high = screens.flatMap((r) => (r.defectos || []).filter((d) => d.severidad === 'alta'));
  return { total: high.length, citan_brief: high.filter((d) => /\bbrief\b/i.test(d.texto || d.que || '')).length };
}

export function computeMetrics(results, catalog, adjudication = {}) {
  const byId = new Map(results.map((r) => [r.id, r]));
  const expectedRule = Object.fromEntries((catalog.defectos || []).map((d) => [d.id, d.regla_esperada || null]));
  const withVerdict = (r) => !r.error && r.veredicto;

  // Falsas alarmas.
  const clean = results.filter((r) => r.grupo === 'limpia');
  const cleanJudged = clean.filter(withVerdict);
  const alarms = cleanJudged.filter((r) => r.veredicto !== 'Approve');

  // Detección. Una variante sin revisión (error de la CLI, o una revisión sin veredicto legible) va
  // aparte y no cuenta en el total; su tipo sigue en las tablas, con cuántas quedaron sin revisión.
  const variants = results.filter((r) => r.grupo === 'variante').map((v) => {
    const cleanReview = byId.get(v.limpia);
    const rule = expectedRule[v.tipo];
    const reglas = v.reglas ? Boolean(rule && (v.reglas[rule] || 0) > (cleanReview?.reglas?.[rule] || 0)) : null;
    const base = { id: v.id, tipo: v.tipo, elemento: v.elemento, regla: rule, reglas };
    if (!withVerdict(v)) return { ...base, revisor: 'sin revisión', motivo: v.error || 'la revisión no trae un veredicto legible', cita: null, adjudicado: false, sin_revision: true };
    const m = adjudicate(matchVariant(v, v, cleanReview, { requireClean: true }), v.id, adjudication);
    return { ...base, revisor: m.resultado, motivo: m.motivo, cita: m.cita, adjudicado: m.adjudicado, sin_revision: false };
  });
  const judged = variants.filter((v) => !v.sin_revision);
  const types = [...new Set([...(catalog.defectos || []).map((d) => d.id), ...variants.map((v) => v.tipo)])];
  const porTipo = types.filter((tipo) => variants.some((v) => v.tipo === tipo)).map((tipo) => {
    const vs = judged.filter((v) => v.tipo === tipo);
    const det = vs.filter((v) => v.revisor === 'detectado').length;
    const dud = vs.filter((v) => v.revisor === 'dudoso').length;
    const rev = (v) => v.revisor === 'detectado';
    return {
      tipo, regla: expectedRule[tipo] || null, variantes: vs.length,
      sin_revision: variants.filter((v) => v.tipo === tipo && v.sin_revision).length,
      revisor: ratio(det, vs.length), dudosos: dud, revisor_con_dudosos: ratio(det + dud, vs.length),
      reglas: vs.some((v) => v.reglas === null) ? null : vs.filter((v) => v.reglas).length,
      los_dos: vs.filter((v) => v.reglas && rev(v)).length,
      solo_reglas: vs.filter((v) => v.reglas && !rev(v)).length,
      solo_revisor: vs.filter((v) => v.reglas === false && rev(v)).length,
      ninguno: vs.filter((v) => v.reglas === false && !rev(v)).length,
      sin_reglas_medidas: vs.filter((v) => v.reglas === null).length,
    };
  });
  const detTotal = judged.filter((v) => v.revisor === 'detectado').length;
  const dudTotal = judged.filter((v) => v.revisor === 'dudoso').length;

  // Anclas.
  const anchors = results.filter((r) => r.grupo === 'ancla').map((a) => ({
    id: a.id, valoracion: a.valoracion, esperado: RATING_TO_VERDICT[a.valoracion] || null, veredicto: a.veredicto, total: a.total,
    coincide: withVerdict(a) ? a.veredicto === RATING_TO_VERDICT[a.valoracion] : null,
  }));
  const judgedAnchors = anchors.filter((a) => a.coincide !== null);
  let comparable = 0;
  let concordant = 0;
  for (let i = 0; i < anchors.length; i++) {
    for (let j = i + 1; j < anchors.length; j++) {
      const [a, b] = [anchors[i], anchors[j]];
      if (RANK[a.valoracion] === RANK[b.valoracion] || a.total == null || b.total == null) continue;
      comparable++;
      if (Math.sign(RANK[a.valoracion] - RANK[b.valoracion]) === Math.sign(a.total - b.total)) concordant++;
    }
  }

  const falsas = ratio(alarms.length, cleanJudged.length);
  const deteccion = ratio(detTotal, judged.length);
  return {
    falsas_alarmas: {
      ...falsas,
      pantallas: alarms.map((r) => ({ id: r.id, veredicto: r.veredicto, total: r.total })),
      limpias: clean.map((r) => ({ id: r.id, veredicto: r.veredicto, total: r.total })),
      // De los defectos de severidad alta que el revisor ve en las limpias, cuántos citan el brief: si son
      // muchos, la falsa alarma puede ser del conjunto (un brief que no recoge su pantalla), no del revisor.
      altas: highDefects(cleanJudged),
    },
    deteccion: { ...deteccion, con_dudosos: ratio(detTotal + dudTotal, judged.length), dudosos: dudTotal, por_tipo: porTipo, variantes: variants },
    anclas: { ...ratio(judgedAnchors.filter((a) => a.coincide).length, judgedAnchors.length), pares: ratio(concordant, comparable), detalle: anchors },
    aparte: {
      sin_veredicto: results.filter((r) => !withVerdict(r)).map((r) => ({ id: r.id, motivo: r.error || (r.avisos || []).join(', ') || 'sin veredicto' })),
      sin_capturas: results.filter((r) => r.sin_capturas).map((r) => r.id),
      dudosos: variants.filter((v) => v.revisor === 'dudoso').map((v) => ({ id: v.id, motivo: v.motivo, cita: v.cita })),
    },
    regla_bloqueo: {
      ...BLOCK_RULE,
      cumple: falsas.de > 0 && deteccion.de > 0 && falsas.n / falsas.de <= BLOCK_RULE.falsas_alarmas_max && detTotal / judged.length >= BLOCK_RULE.deteccion_min,
    },
  };
}

/** La medición anterior a una carpeta: la carpeta hermana más reciente con fecha anterior y sus cifras. */
export function findPrevious(out) {
  const parent = dirname(out);
  if (!existsSync(join(out, 'meta.json')) || !existsSync(parent)) return null;
  const mine = JSON.parse(readFileSync(join(out, 'meta.json'), 'utf8')).fecha;
  const candidates = readdirSync(parent, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== basename(out) && existsSync(join(parent, d.name, 'metricas.json')))
    .map((d) => JSON.parse(readFileSync(join(parent, d.name, 'metricas.json'), 'utf8')))
    .filter((m) => m.meta?.fecha && m.meta.fecha < mine)
    .sort((a, b) => a.meta.fecha.localeCompare(b.meta.fecha));
  return candidates.at(-1) || null;
}

const num = (n) => (n == null ? '—' : Number(n).toLocaleString('es-ES'));
const pctCell = (r) => (r && r.de ? `${r.n}/${r.de} (${String(r.pct).replace('.', ',')} %)` : '—');
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** El informe en Markdown. */
export function renderReport({ meta, metrics, previous }) {
  const m = metrics;
  const L = [];
  const modelos = (meta.modelos?.length ? meta.modelos : [meta.modelo_pedido || '—']).join(', ');
  L.push(`# Medición del revisor de diseño · ${meta.fecha.slice(0, 10)}`, '');
  L.push(`> Modelo del revisor: ${modelos} · Rúbrica: ${meta.rubrica.version} · Encargo: ${meta.encargo.sha256.slice(0, 12)} · Nota de vista congelada: ${meta.nota_vista_congelada ? 'sí' : 'no'} · Engine: ${meta.engine || '—'}`);
  L.push(`> Casos: ${num(meta.casos?.total)} (${num(meta.casos?.con_error)} con error) · Tokens: ${num(meta.tokens?.total)} · Coste: ${meta.coste_usd ?? '—'} USD · Tiempo: ${num(Math.round((meta.segundos || 0) / 60))} min`, '');

  L.push('## Las tres cifras', '');
  L.push('| Cifra | Resultado | Regla para que el veredicto pueda bloquear |', '|---|---|---|');
  L.push(`| Falsas alarmas (limpias sin «Approve») | ${fmt(m.falsas_alarmas)} | 10 % o menos |`);
  L.push(`| Defectos inyectados que señala el revisor | ${fmt(m.deteccion)}; con los dudosos, ${fmt(m.deteccion.con_dudosos)} | 80 % o más |`);
  L.push(`| Anclas en las que coincide con el propietario | ${fmt(m.anclas)}; pares en el mismo orden: ${fmt(m.anclas.pares)} | — |`, '');
  L.push(m.regla_bloqueo.cumple ? '**Cumple la regla**: el veredicto podría pasar a bloqueo.' : '**No cumple la regla**: el veredicto sigue en aviso.', '');

  const altas = m.falsas_alarmas.altas;
  L.push('## Falsas alarmas', '', `Defectos de severidad alta que el revisor ve en las limpias: ${altas.total}; de ellos, ${altas.citan_brief} citan el brief.`, '');
  L.push('| Pantalla limpia | Veredicto | Total |', '|---|---|---|');
  for (const r of m.falsas_alarmas.limpias) L.push(`| ${r.id} | ${r.veredicto || 'sin veredicto'} | ${r.total ?? '—'}/40 |`);
  L.push('');

  L.push('## Detección por tipo de defecto', '', '| Tipo | Variantes revisadas | Señaladas por el revisor | Dudosas | Con las dudosas | Sin revisión |', '|---|---|---|---|---|---|');
  for (const t of m.deteccion.por_tipo) L.push(`| ${t.tipo} | ${t.variantes} | ${pctCell(t.revisor)} | ${t.dudosos} | ${pctCell(t.revisor_con_dudosos)} | ${t.sin_revision} |`);
  const sinRevision = m.deteccion.variantes.filter((v) => v.sin_revision).length;
  L.push(`| **Total** | ${m.deteccion.de} | ${pctCell(m.deteccion)} | ${m.deteccion.dudosos} | ${pctCell(m.deteccion.con_dudosos)} | ${sinRevision} |`, '');
  L.push('Las variantes sin revisión (error o veredicto ilegible) no cuentan en el total: están en «Aparte».', '');

  L.push('## Quién detecta cada tipo: las reglas, el revisor, los dos o ninguno', '');
  L.push('| Tipo | Regla que lo mide | Las reglas | El revisor | Los dos | Solo las reglas | Solo el revisor | Ninguno |', '|---|---|---|---|---|---|---|---|');
  for (const t of m.deteccion.por_tipo) {
    const reglas = t.reglas === null ? `sin medir (${t.sin_reglas_medidas})` : `${t.reglas}/${t.variantes}`;
    L.push(`| ${t.tipo} | ${t.regla ? `\`${t.regla}\`` : 'ninguna'} | ${reglas} | ${t.revisor.n}/${t.variantes} | ${t.los_dos} | ${t.solo_reglas} | ${t.solo_revisor} | ${t.ninguno} |`);
  }
  L.push('', 'Una variante cuenta para el revisor solo si queda «detectada»; las dudosas, no (ver «Aparte»).', '');

  L.push('## Cada variante', '', '| Variante | Tipo | Elemento | Reglas | Revisor | Motivo |', '|---|---|---|---|---|---|');
  for (const v of m.deteccion.variantes) {
    const reglas = v.reglas === null ? 'sin medir' : v.reglas ? 'sí' : 'no';
    L.push(`| ${v.id} | ${v.tipo} | \`${esc(v.elemento)}\` | ${reglas} | ${v.revisor}${v.adjudicado ? ' (adjudicado)' : ''} | ${esc(v.motivo)} |`);
  }
  L.push('');

  L.push('## Anclas', '', '| Ancla | Valoración del propietario | Veredicto esperado | Veredicto del revisor | Total | ¿Coincide? |', '|---|---|---|---|---|---|');
  for (const a of m.anclas.detalle) L.push(`| ${a.id} | ${a.valoracion} | ${a.esperado} | ${a.veredicto || 'sin veredicto'} | ${a.total ?? '—'}/40 | ${a.coincide === null ? '—' : a.coincide ? 'sí' : 'no'} |`);
  L.push('');

  L.push('## Comparación con la medición anterior', '');
  const p = previous;
  L.push(`| | ${p ? `Anterior (${p.meta.fecha.slice(0, 10)})` : 'Anterior'} | Esta (${meta.fecha.slice(0, 10)}) |`, '|---|---|---|');
  const prevModels = p ? (p.meta.modelos?.length ? p.meta.modelos : [p.meta.modelo_pedido || '—']).join(', ') : '—';
  L.push(`| Modelo del revisor | ${prevModels} | ${modelos} |`);
  L.push(`| Rúbrica | ${p ? p.meta.rubrica.version : '—'} | ${meta.rubrica.version} |`);
  L.push(`| Encargo | ${p ? p.meta.encargo.sha256.slice(0, 12) : '—'} | ${meta.encargo.sha256.slice(0, 12)} |`);
  L.push(`| Nota de vista congelada | ${p ? (p.meta.nota_vista_congelada ? 'sí' : 'no') : '—'} | ${meta.nota_vista_congelada ? 'sí' : 'no'} |`);
  L.push(`| Falsas alarmas | ${p ? pctCell(p.cifras.falsas_alarmas) : '—'} | ${pctCell(m.falsas_alarmas)} |`);
  L.push(`| Detección | ${p ? pctCell(p.cifras.deteccion) : '—'} | ${pctCell(m.deteccion)} |`);
  L.push(`| Anclas | ${p ? pctCell(p.cifras.anclas) : '—'} | ${pctCell(m.anclas)} |`);
  const screens = (x) => (x?.conjunto?.pantallas_y_briefs ? x.conjunto.pantallas_y_briefs.slice(0, 12) : '—');
  L.push(`| Pantallas y briefs (huella) | ${p ? screens(p.meta) : '—'} | ${screens(meta)} |`);
  const altasCell = (a) => (a ? `${a.citan_brief} de ${a.total}` : '—');
  L.push(`| Defectos altos en limpias que citan el brief | ${p ? altasCell(p.cifras.altas_limpias) : '—'} | ${altasCell(m.falsas_alarmas.altas)} |`);
  L.push(`| Tokens | ${p ? num(p.meta.tokens?.total) : '—'} | ${num(meta.tokens?.total)} |`);
  if (!p) L.push('', 'Es la primera medición: no hay otra con la que comparar.');
  L.push('');

  L.push('## Aparte', '');
  L.push(`- Casos sin veredicto: ${m.aparte.sin_veredicto.length ? m.aparte.sin_veredicto.map((c) => `${c.id} (${c.motivo})`).join('; ') : 'ninguno'}.`);
  L.push(`- Casos sin capturas ni reglas: ${m.aparte.sin_capturas.length ? m.aparte.sin_capturas.join(', ') : 'ninguno'}.`);
  L.push(`- Variantes dudosas por adjudicar en \`adjudicacion.json\`: ${m.aparte.dudosos.length ? m.aparte.dudosos.map((d) => d.id).join(', ') : 'ninguna'}.`);
  return L.join('\n') + '\n';
}

/** Lo que se guarda para la medición siguiente: el resumen de meta y las tres cifras. */
export function summary(meta, metrics) {
  const strip = ({ n, de, pct }) => ({ n, de, pct });
  return {
    meta: { fecha: meta.fecha, modelos: meta.modelos, modelo_pedido: meta.modelo_pedido, rubrica: meta.rubrica, encargo: meta.encargo, nota_vista_congelada: meta.nota_vista_congelada ?? null, conjunto: meta.conjunto ?? null, engine: meta.engine, tokens: meta.tokens, coste_usd: meta.coste_usd },
    cifras: { falsas_alarmas: strip(metrics.falsas_alarmas), deteccion: strip(metrics.deteccion), deteccion_con_dudosos: strip(metrics.deteccion.con_dudosos), anclas: strip(metrics.anclas), pares: strip(metrics.anclas.pares), altas_limpias: metrics.falsas_alarmas.altas },
    por_tipo: metrics.deteccion.por_tipo,
    regla_bloqueo: metrics.regla_bloqueo,
  };
}
