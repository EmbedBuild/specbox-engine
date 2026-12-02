/**
 * UC-13002 (US-130) · pasa al revisor aislado por cada pantalla del conjunto dorado.
 *
 * Por caso: una carpeta con nombre opaco donde solo está lo que recibe un revisor de verdad (brief,
 * rúbrica, pantalla, capturas y mediciones de las reglas), nunca el manifiesto ni el defecto. El
 * revisor se lanza con la CLI de Claude Code sin interfaz, solo con herramientas de lectura y sin los
 * ajustes del proyecto, con el encargo de reference/reviewer-brief.md. Las revisiones también pueden
 * venir grabadas (`recorded`): es lo que usan las pruebas, y la vía para medir con subagentes.
 */

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseReview } from './parse-review.mjs';
import { fullChecklist } from '../../../.claude/skills/design-review/scripts/checklist.mjs';

export const SKILL_DIR = resolve(fileURLToPath(import.meta.url), '../../../../.claude/skills/design-review');
const RUBRIC_FILES = ['rubric.md', 'defaults.md', 'surfaces.md'];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** El encargo del revisor: el texto entre las marcas de reviewer-brief.md, con su huella. */
export function loadBrief(skillDir = SKILL_DIR) {
  const raw = readFileSync(join(skillDir, 'reference/reviewer-brief.md'), 'utf8');
  const m = raw.match(/<!-- encargo:inicio -->\n([\s\S]*?)\n<!-- encargo:fin -->/);
  if (!m) throw new Error('reviewer-brief.md no tiene las marcas del encargo');
  return { texto: m[1], sha256: sha256(m[1]) };
}

/** Cambia cada hueco {nombre} del encargo por su ruta. Un hueco sin valor es un error, no un texto vacío. */
export function fillBrief(template, values) {
  return template.replace(/\{([a-z_]+)\}/g, (all, key) => {
    if (!(key in values)) throw new Error(`el encargo pide {${key}} y nadie lo da`);
    return values[key];
  });
}

/** La rúbrica con la que se mide: sus tres ficheros y una huella de los tres juntos. */
export function rubricVersion(skillDir = SKILL_DIR) {
  const texts = RUBRIC_FILES.map((f) => readFileSync(join(skillDir, 'reference', f), 'utf8'));
  return { ficheros: RUBRIC_FILES, sha256: sha256(texts.join('\n\u0000\n')) };
}

/**
 * La huella de lo que lee el revisor del conjunto: la pantalla y el brief de cada limpia y de cada ancla
 * (UC-13004). Dos mediciones con la misma huella midieron las mismas pantallas con los mismos briefs.
 */
export function screensFingerprint(set) {
  const h = createHash('sha256');
  for (const [group, screens] of [['limpias', set.clean], ['anclas', set.anchors]]) {
    for (const s of [...screens].sort((a, b) => a.id.localeCompare(b.id))) {
      for (const f of ['pantalla.html', 'brief.md']) {
        const file = join(set.dir, group, s.id, f);
        h.update(`${group}/${s.id}/${f}\n`);
        if (existsSync(file)) h.update(readFileSync(file));
      }
    }
  }
  return h.digest('hex');
}

/** Un nombre de carpeta que no dice qué pantalla ni qué defecto lleva, ni que es una medición. */
export const opaqueId = (id) => `pantalla-${sha256(`golden:${id}`).slice(0, 10)}`;

/**
 * La nota que se añade al brief de cada caso (decisión de Jesús, 2026-11-30): las pantallas del
 * conjunto están congeladas sin scripts, y un revisor que no lo sepa penaliza que los controles no
 * respondan, que es un efecto de congelar y no del diseño. No dice nada del defecto. Su huella va en
 * meta.json: una medición con nota no se compara a ciegas con una sin ella.
 */
export const FROZEN_NOTE = [
  '---',
  '',
  'Nota sobre esta pantalla: es una vista congelada de la página, guardada sin scripts. Los controles no',
  'responden y lo que depende de código (buscar, filtrar, abrir un menú) aquí no funciona. Juzga lo que',
  'se ve, su HTML y su CSS, no si los controles hacen algo.',
].join('\n');

/**
 * Los casos del conjunto: las limpias, las variantes del registro y las anclas valoradas. Cada uno con
 * lo que se sabe de él (grupo, pantalla limpia, tipo de defecto, elemento, valoración), que nunca
 * llega a la carpeta del revisor.
 */
export function listCases(set, registry) {
  const cases = [];
  for (const s of set.clean) {
    cases.push({ id: s.id, grupo: 'limpia', html: join(set.dir, 'limpias', s.id, 'pantalla.html'), dir: join(set.dir, 'limpias', s.id), brief: join(set.dir, 'limpias', s.id, 'brief.md') });
  }
  for (const v of registry.variantes) {
    const defect = (set.clean.find((s) => s.id === v.limpia)?.defectos || []).find((d) => d.tipo === v.tipo) || {};
    cases.push({
      id: v.id, grupo: 'variante', limpia: v.limpia, tipo: v.tipo, elemento: v.elemento, defecto: defect,
      html: join(set.dir, 'variantes', v.id, 'pantalla.html'), dir: join(set.dir, 'variantes', v.id), brief: join(set.dir, 'limpias', v.limpia, 'brief.md'),
    });
  }
  for (const a of set.anchors.filter((x) => x.valoracion)) {
    cases.push({ id: a.id, grupo: 'ancla', valoracion: a.valoracion, html: join(set.dir, 'anclas', a.id, 'pantalla.html'), dir: join(set.dir, 'anclas', a.id), brief: join(set.dir, 'anclas', a.id, 'brief.md') });
  }
  return cases;
}

/** Prepara la carpeta aislada de un caso: la pantalla con sus recursos, su brief (con la nota de vista congelada), la rúbrica y la lista completa. */
export function prepareCase(caso, root, skillDir = SKILL_DIR, { frozenNote = true } = {}) {
  if (!existsSync(caso.html)) throw new Error(`${caso.id}: no existe ${caso.html} (¿falta ejecutar build?)`);
  const dir = join(root, opaqueId(caso.id));
  mkdirSync(dir, { recursive: true });
  cpSync(caso.html, join(dir, 'pantalla.html'));
  if (existsSync(join(caso.dir, 'recursos'))) cpSync(join(caso.dir, 'recursos'), join(dir, 'recursos'), { recursive: true });
  const brief = readFileSync(caso.brief, 'utf8');
  writeFileSync(join(dir, 'brief.md'), frozenNote ? `${brief.trimEnd()}\n\n${FROZEN_NOTE}\n` : brief);
  for (const f of RUBRIC_FILES) cpSync(join(skillDir, 'reference', f), join(dir, f));
  // La lista completa de la pantalla (la del brief y los puntos fijos de la web), que el encargo pide (US-133).
  writeFileSync(join(dir, 'lista.json'), `${JSON.stringify(fullChecklist(brief, 'web', readFileSync(join(skillDir, 'reference/rubric.md'), 'utf8')), null, 2)}\n`);
  return dir;
}

/** Las rutas del encargo dentro de la carpeta del caso (todas relativas a ella). */
export const CASE_PATHS = {
  brief: 'brief.md', lista: 'lista.json', rubrica: 'rubric.md', defaults: 'defaults.md', superficies: 'surfaces.md',
  captura_ancha: 'pantalla-1440.jpg', captura_estrecha: 'pantalla-390.jpg', mediciones: 'pantalla-verify.json', codigo: 'pantalla.html',
  // UC-13404: las pantallas del conjunto no declaran interacciones.
  capturas_interaccion: 'sin interacciones',
};

/**
 * La capa de reglas: verify sobre la pantalla del caso (capturas y hallazgos en su carpeta) y, si se
 * da un selector, el texto de los elementos que toca, para emparejar después lo que diga el revisor.
 */
export async function measureRules(dir, { playwright, selector } = {}) {
  const verifyMod = await import('../../../.claude/skills/design-review/scripts/verify.mjs');
  // Los dos anchos de las mediciones anteriores: así siguen siendo comparables (UC-13401 subió los
  // anchos por defecto a cinco; el conjunto congela sus pantallas a 1440 y 390).
  const report = await verifyMod.verify({ target: join(dir, 'pantalla.html'), out: dir, name: 'pantalla', format: 'jpeg', widths: [1440, 390], playwright });
  // La ruta absoluta del caso no le dice nada al revisor y sí dice dónde se midió: fuera.
  report.objetivo = 'pantalla.html';
  writeFileSync(join(dir, 'pantalla-verify.json'), JSON.stringify(report, null, 2));
  let textos = [];
  if (selector) {
    const pw = verifyMod.loadPlaywright(playwright);
    const browser = await verifyMod.launch(pw);
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(pathToFileURL(join(dir, 'pantalla.html')).href, { waitUntil: 'load' });
      textos = await page.evaluate((sel) => [...document.querySelectorAll(sel)].slice(0, 5)
        .map((el) => (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean), selector);
    } catch { /* un selector que no casa deja la lista vacía */ } finally {
      await browser.close();
    }
  }
  return { por_regla: report.resumen.por_regla, hallazgos: report.hallazgos.length, textos };
}

function tokenSummary(json) {
  const out = { input: 0, output: 0, cache_read: 0, cache_creation: 0 };
  let main = null;
  for (const [model, u] of Object.entries(json.modelUsage || {})) {
    out.input += u.inputTokens || 0;
    out.output += u.outputTokens || 0;
    out.cache_read += u.cacheReadInputTokens || 0;
    out.cache_creation += u.cacheCreationInputTokens || 0;
    if (!main || (u.outputTokens || 0) > main.out) main = { model, out: u.outputTokens || 0 };
  }
  out.total = out.input + out.output + out.cache_read + out.cache_creation;
  return { tokens: out, modelo: main?.model || null };
}

/**
 * El revisor por la CLI: `claude -p` en la carpeta del caso, con Read, Grep y Glob, sin ajustes ni
 * MCP del proyecto, sin guardar la sesión. Devuelve el texto de la revisión, el modelo, los tokens,
 * el coste y los segundos. `bin` y `extraArgs` se pueden cambiar (pruebas, otra instalación).
 */
export function cliRunner({ model, bin = process.env.SPECBOX_CLAUDE || 'claude', timeoutMs = 15 * 60_000, extraArgs = [] } = {}) {
  return async ({ dir, prompt }) => {
    const args = ['-p', prompt, '--output-format', 'json', '--tools', 'Read,Grep,Glob', '--setting-sources', '',
      '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--permission-mode', 'dontAsk',
      ...(model ? ['--model', model] : []), ...extraArgs];
    const started = Date.now();
    const { code, stdout, stderr } = await new Promise((done) => {
      const child = spawn(bin, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
      child.stdout.on('data', (c) => { out += c; });
      child.stderr.on('data', (c) => { err += c; });
      child.on('error', (e) => { clearTimeout(timer); done({ code: -1, stdout: out, stderr: String(e.message) }); });
      child.on('close', (c) => { clearTimeout(timer); done({ code: c, stdout: out, stderr: err }); });
    });
    const segundos = Math.round((Date.now() - started) / 100) / 10;
    let json;
    try {
      json = JSON.parse(stdout);
    } catch {
      return { texto: '', error: `la CLI no devolvió JSON (código ${code}): ${(stderr || stdout).slice(0, 300)}`, segundos };
    }
    const { tokens, modelo } = tokenSummary(json);
    return {
      texto: json.result || '', modelo: modelo || model || null, tokens, coste_usd: json.total_cost_usd ?? null,
      segundos, turnos: json.num_turns ?? null, error: json.is_error ? `la CLI terminó con error: ${String(json.result || json.subtype).slice(0, 300)}` : null,
    };
  };
}

/**
 * Revisiones grabadas: `<dir>/<id>.md` es la revisión del caso y `<dir>/<id>.json`, si está, su modelo,
 * tokens, coste y segundos. Un caso sin revisión grabada queda con error, no con una inventada.
 */
export function recordedRunner(recordedDir) {
  return async ({ caso }) => {
    const md = join(recordedDir, `${caso.id}.md`);
    if (!existsSync(md)) return { texto: '', error: `sin revisión grabada para ${caso.id}` };
    const meta = existsSync(join(recordedDir, `${caso.id}.json`)) ? JSON.parse(readFileSync(join(recordedDir, `${caso.id}.json`), 'utf8')) : {};
    return { texto: readFileSync(md, 'utf8'), modelo: meta.modelo ?? 'grabado', tokens: meta.tokens ?? null, coste_usd: meta.coste_usd ?? null, segundos: meta.segundos ?? 0 };
  };
}

/** Lo ya medido en una carpeta de medición: una línea de results.jsonl por caso, la última manda. */
export function readResults(out) {
  const file = join(out, 'results.jsonl');
  if (!existsSync(file)) return [];
  const byId = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line);
    byId.set(r.id, r);
  }
  return [...byId.values()];
}

async function pool(items, size, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(size, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

/**
 * Mide al revisor con los casos del conjunto. Reanudable: no repite los casos ya medidos sin error.
 *
 * @param {object} o
 * @param {object} o.set        el conjunto (loadSet)
 * @param {object} o.registry   variantes.json
 * @param {string} o.out        la carpeta de la medición
 * @param {Function} o.runner   cliRunner() o recordedRunner()
 * @param {Function|null} o.rules  (dir, caso) => {por_regla, textos}; por defecto, measureRules con
 *                                 Playwright; null mide sin capturas ni reglas
 * @param {string[]} [o.only]   ids de los casos que se miden
 * @param {number} [o.parallel] casos a la vez
 * @param {object} [o.meta]     lo que se apunta de la medición (modelo pedido, runner…)
 * @param {string} [o.casesRoot] dónde van las carpetas del revisor: por defecto, fuera del repositorio
 *                               (la carpeta temporal del sistema), para que ni la ruta ni git le digan
 *                               al revisor que lo están midiendo
 */
export async function measure({ set, registry, out, runner, rules, only, parallel = 2, meta = {}, log = () => {}, skillDir = SKILL_DIR, casesRoot, frozenNote = true }) {
  const casos = casesRoot || join(tmpdir(), `rev-${sha256(resolve(out)).slice(0, 12)}`);
  mkdirSync(casos, { recursive: true });
  mkdirSync(join(out, 'revisiones'), { recursive: true });
  const brief = loadBrief(skillDir);
  const rubric = rubricVersion(skillDir);
  const metaPath = join(out, 'meta.json');
  const previousMeta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : null;
  const note = frozenNote ? { sha256: sha256(FROZEN_NOTE) } : null;
  if (previousMeta && (previousMeta.encargo.sha256 !== brief.sha256 || previousMeta.rubrica.sha256 !== rubric.sha256
    || (previousMeta.nota_vista_congelada?.sha256 || null) !== (note?.sha256 || null))) {
    throw new Error('esta carpeta se empezó con otro encargo, otra rúbrica u otra nota de vista congelada: mide en una carpeta nueva');
  }
  const base = {
    version: 1,
    fecha: previousMeta?.fecha || new Date().toISOString(),
    modelo_pedido: meta.modelo ?? previousMeta?.modelo_pedido ?? null,
    runner: meta.runner ?? previousMeta?.runner ?? null,
    engine: meta.engine ?? previousMeta?.engine ?? null,
    encargo: { fichero: 'reference/reviewer-brief.md', sha256: brief.sha256 },
    rubrica: { ...rubric, version: rubric.sha256.slice(0, 12) },
    nota_vista_congelada: note,
    conjunto: {
      sha256: sha256(readFileSync(join(set.dir, 'conjunto.json'), 'utf8') + readFileSync(join(set.dir, 'variantes.json'), 'utf8')),
      pantallas_y_briefs: screensFingerprint(set),
    },
  };
  writeFileSync(metaPath, JSON.stringify(base, null, 2) + '\n');

  const done = new Set(readResults(out).filter((r) => !r.error).map((r) => r.id));
  const cases = listCases(set, registry).filter((c) => (!only || only.includes(c.id)) && !done.has(c.id));
  log(`${cases.length} casos por medir${done.size ? ` (${done.size} ya medidos)` : ''}`);
  await pool(cases, parallel, async (caso) => {
    const dir = prepareCase(caso, casos, skillDir, { frozenNote });
    let reglas = null;
    let sinCapturas = false;
    if (rules) {
      try {
        reglas = await rules(dir, caso);
      } catch (e) {
        sinCapturas = true;
        log(`  ${caso.id} · sin capturas ni reglas: ${e.message}`);
      }
    } else {
      sinCapturas = true;
    }
    const prompt = fillBrief(brief.texto, CASE_PATHS);
    // Con la lista, el veredicto se calcula con la revisión, la lista, la medición y el código del caso.
    const verifyPath = join(dir, 'pantalla-verify.json');
    const verifyJson = existsSync(verifyPath) ? JSON.parse(readFileSync(verifyPath, 'utf8')) : null;
    if (verifyJson) {
      // Lo que hace falta para recalcular sin volver a medir (reparse): anchos y hallazgos, sin capturas.
      mkdirSync(join(out, 'reglas'), { recursive: true });
      writeFileSync(join(out, 'reglas', `${caso.id}.json`), JSON.stringify({ anchos: verifyJson.anchos, hallazgos: verifyJson.hallazgos || [] }) + '\n');
    }
    const ctx = {
      lista: JSON.parse(readFileSync(join(dir, 'lista.json'), 'utf8')), verify: verifyJson,
      codigo: readFileSync(join(dir, 'pantalla.html'), 'utf8'), brief: readFileSync(join(dir, 'brief.md'), 'utf8'),
    };
    // Una revisión con la lista que queda sin veredicto (un punto esencial sin revisar) se repite una
    // vez, como en /design-review verify. Los tokens y el coste suman los dos intentos.
    let r = await runner({ caso, dir, prompt });
    let review = parseReview(r.texto, ctx);
    let intentos = 1;
    if (!r.error && !review.veredicto) {
      log(`  ${caso.id} · sin veredicto (${review.avisos.join('; ')}): se repite la revisión`);
      const again = await runner({ caso, dir, prompt });
      const add = (a, b) => (a == null && b == null ? null : (a || 0) + (b || 0));
      const tokens = r.tokens && again.tokens ? Object.fromEntries(Object.keys(r.tokens).map((k) => [k, add(r.tokens[k], again.tokens[k])])) : again.tokens ?? r.tokens;
      r = { ...again, tokens, coste_usd: add(r.coste_usd, again.coste_usd), segundos: add(r.segundos, again.segundos) };
      review = parseReview(r.texto, ctx);
      intentos = 2;
      // Sin filas de puntos ni veredicto también la segunda vez: una lista sin marcar, que cuenta.
      if (!r.error && !review.veredicto && review.formato !== 'lista') review = parseReview(r.texto, ctx, { forceList: true });
    }
    writeFileSync(join(out, 'revisiones', `${caso.id}.md`), r.texto || '');
    const listFields = review.formato === 'lista' ? {
      tarea: review.tarea, estetica: review.estetica, defectos_revisor: review.defectos_revisor, observaciones: review.observaciones,
      fallan: review.fallan, sin_justificar: review.sin_justificar, sin_revisar: review.sin_revisar, veredicto_revisor: review.revisor?.veredicto ?? null,
      reglas_que_fallan: review.reglas_que_fallan,
    } : {};
    const line = {
      id: caso.id, caso: opaqueId(caso.id), grupo: caso.grupo,
      ...(caso.grupo === 'variante' ? { limpia: caso.limpia, tipo: caso.tipo, elemento: caso.elemento, defecto: caso.defecto } : {}),
      ...(caso.grupo === 'ancla' ? { valoracion: caso.valoracion } : {}),
      formato: review.formato, intentos, veredicto: review.veredicto, total: review.total, notas: review.notas, defectos: review.defectos, prioridades: review.prioridades,
      ...listFields,
      avisos: review.avisos, reglas: reglas ? reglas.por_regla : null, textos_elemento: reglas?.textos || [], sin_capturas: sinCapturas,
      // Los hallazgos de las reglas con su selector: dicen qué elemento señala cada regla (UC-13303).
      hallazgos_reglas: verifyJson ? (verifyJson.hallazgos || []).slice(0, 80).map((h) => ({ regla: h.regla, selector: h.selector ?? null, ancho: h.ancho ?? null })) : null,
      modelo: r.modelo ?? null, tokens: r.tokens ?? null, coste_usd: r.coste_usd ?? null, segundos: r.segundos ?? null, error: r.error || null,
    };
    appendFileSync(join(out, 'results.jsonl'), JSON.stringify(line) + '\n');
    log(`  ${caso.id} · ${line.error ? `error: ${line.error}` : `${line.veredicto || 'sin veredicto'} · ${line.total ?? '?'}/40 · ${line.defectos.length} defectos`}`);
  });

  // Lo que costó, con lo que ya había: modelos usados, tokens y segundos.
  const results = readResults(out);
  const sum = (k) => results.reduce((a, r) => a + (r.tokens?.[k] || 0), 0);
  const finalMeta = {
    ...base,
    modelos: [...new Set(results.map((r) => r.modelo).filter(Boolean))],
    casos: { total: results.length, con_error: results.filter((r) => r.error).length, sin_capturas: results.filter((r) => r.sin_capturas).length },
    tokens: { input: sum('input'), output: sum('output'), cache_read: sum('cache_read'), cache_creation: sum('cache_creation'), total: sum('total') },
    coste_usd: Math.round(results.reduce((a, r) => a + (r.coste_usd || 0), 0) * 100) / 100,
    segundos: Math.round(results.reduce((a, r) => a + (r.segundos || 0), 0)),
  };
  writeFileSync(metaPath, JSON.stringify(finalMeta, null, 2) + '\n');
  return { meta: finalMeta, results, casos };
}

/**
 * Vuelve a calcular lo que sale de cada revisión de una medición ya hecha (UC-13303), sin volver a
 * lanzar al revisor ni a medir: lee revisiones/<id>.md, la medición de reglas/<id>.json, el brief y el
 * código de cada caso, y reescribe sus campos en results.jsonl. Sirve si cambia cómo se lee una revisión.
 */
export function reparse({ set, registry, out, skillDir = SKILL_DIR }) {
  const rubric = readFileSync(join(skillDir, 'reference/rubric.md'), 'utf8');
  const cases = new Map(listCases(set, registry).map((c) => [c.id, c]));
  const lines = readResults(out).map((line) => {
    const caso = cases.get(line.id);
    const md = join(out, 'revisiones', `${line.id}.md`);
    if (!caso || line.error || !existsSync(md)) return line;
    const brief = readFileSync(caso.brief, 'utf8');
    const reglasPath = join(out, 'reglas', `${line.id}.json`);
    const review = parseReview(readFileSync(md, 'utf8'), {
      lista: fullChecklist(brief, 'web', rubric),
      verify: existsSync(reglasPath) ? JSON.parse(readFileSync(reglasPath, 'utf8')) : null,
      codigo: existsSync(caso.html) ? readFileSync(caso.html, 'utf8') : null,
      brief,
    });
    const listFields = review.formato === 'lista' ? {
      tarea: review.tarea, estetica: review.estetica, defectos_revisor: review.defectos_revisor, observaciones: review.observaciones,
      fallan: review.fallan, sin_justificar: review.sin_justificar, sin_revisar: review.sin_revisar, veredicto_revisor: review.revisor?.veredicto ?? null,
      reglas_que_fallan: review.reglas_que_fallan,
    } : {};
    return { ...line, formato: review.formato, veredicto: review.veredicto, total: review.total, notas: review.notas, defectos: review.defectos, prioridades: review.prioridades, avisos: review.avisos, ...listFields };
  });
  writeFileSync(join(out, 'results.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''));
  return lines;
}
