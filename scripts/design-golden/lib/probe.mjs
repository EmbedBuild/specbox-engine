// Conjunto dorado del revisor de diseño (US-130 · UC-13001): lo que necesita un navegador.
//
// captureScreen  captura una pantalla a los anchos del conjunto y guarda lo que dicen las reglas
//                medidas (reglas.json).
// probeVariants  comprueba, variante a variante, que el defecto inyectado existe de verdad: que la
//                pantalla se ve distinta de su limpia y qué reglas saltan de más. Un defecto que no
//                cambia nada contaría como un fallo del revisor que no lo es.
//
// Usa el Playwright que se le indique, como verify. No instala nada.

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { launch, loadPlaywright, settle, verify } from '../../../.claude/skills/design-review/scripts/verify.mjs';

// La pantalla se compara quieta: una animación a medias daría dos capturas distintas sin defecto.
const STILL = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }';

function requirePlaywright(explicit) {
  const pw = loadPlaywright(explicit);
  if (!pw) {
    const err = new Error('Hace falta Playwright (--playwright <ruta> o SPECBOX_PLAYWRIGHT): esta orden no instala nada.');
    err.code = 'NO_PLAYWRIGHT';
    throw err;
  }
  return pw;
}

const compact = (report) => report.hallazgos.map((f) => ({
  regla: f.regla, selector: f.selector, anchos: f.anchos || [f.ancho], detalle: f.detalle, ...(f.linea ? { linea: f.linea } : {}),
}));

/** Captura una pantalla del conjunto y guarda lo que dicen las reglas medidas en reglas.json. */
export async function captureScreen(set, id, { group = 'limpias', playwright } = {}) {
  requirePlaywright(playwright);
  const folder = join(set.dir, group, id);
  const file = join(folder, 'pantalla.html');
  if (!existsSync(file)) throw new Error(`No existe ${file}`);
  const report = await verify({ target: file, out: folder, name: 'pantalla', widths: set.widths, format: 'jpeg', playwright });
  const summary = {
    anchos: Object.fromEntries(Object.entries(report.anchos).map(([w, m]) => [w, { scrollWidth: m.scrollWidth, desborda: m.desborda }])),
    por_regla: report.resumen.por_regla,
    hallazgos: compact(report),
  };
  writeFileSync(join(folder, 'reglas.json'), `${JSON.stringify(summary, null, 2)}\n`);
  rmSync(join(folder, 'pantalla-verify.json'), { force: true });
  return summary;
}

async function shoot(browser, file, width, focus) {
  const touch = width <= 480 ? { isMobile: true, hasTouch: true } : {};
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, ...touch });
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 60000 });
    await page.addStyleTag({ content: STILL });
    await page.evaluate(settle);
    let matched = null;
    if (focus) {
      matched = await page.locator(focus).count();
      if (matched) {
        // El foco se mira como llega con el teclado: primero una tecla, luego el elemento.
        await page.keyboard.press('Tab');
        await page.locator(focus).first().focus();
      }
    }
    return { image: await page.screenshot({ fullPage: true }), matched };
  } finally {
    await page.close();
  }
}

const findingKey = (f) => `${f.regla}|${f.selector}`;

async function rulesOf(file, widths, playwright) {
  const out = mkdtempSync(join(tmpdir(), 'golden-reglas-'));
  try {
    return compact(await verify({ target: file, out, name: 'v', widths, playwright }));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/**
 * Sondea las variantes ya generadas (build) y devuelve el registro del sondeo.
 * @param {object} set       el conjunto (loadSet).
 * @param {object} registry  el registro de variantes (variantes.json).
 * @param {{playwright?: string, only?: string[], log?: Function}} [options]
 */
export async function probeVariants(set, registry, { playwright, only, log = () => {} } = {}) {
  const pw = requirePlaywright(playwright);
  const defects = new Map(set.clean.flatMap((s) => (s.defectos || []).map((d) => [`${s.id}--${d.tipo}`, d])));
  const wanted = registry.variantes.filter((v) => !only || only.includes(v.id) || only.includes(v.limpia));
  const result = {};
  const cleanRules = new Map();
  const cleanShots = new Map();
  const browser = await launch(pw);
  try {
    for (const variant of wanted) {
      const cleanFile = join(set.dir, 'limpias', variant.limpia, 'pantalla.html');
      const variantFile = join(set.dir, variant.fichero);
      if (!existsSync(variantFile)) throw new Error(`Falta ${variant.fichero}: ejecuta build antes del sondeo`);
      const defect = defects.get(variant.id) || {};
      const focus = variant.tipo === 'foco-no-visible' ? defect.selector : null;
      const visible = [];
      let matched = null;
      for (const width of set.widths) {
        const cacheKey = `${variant.limpia}|${width}|${focus || ''}`;
        if (!cleanShots.has(cacheKey)) cleanShots.set(cacheKey, (await shoot(browser, cleanFile, width, focus)).image);
        const shot = await shoot(browser, variantFile, width, focus);
        if (shot.matched !== null) matched = shot.matched;
        if (!cleanShots.get(cacheKey).equals(shot.image)) visible.push(width);
      }
      if (!cleanRules.has(variant.limpia)) cleanRules.set(variant.limpia, await rulesOf(cleanFile, set.widths, playwright));
      const before = new Set(cleanRules.get(variant.limpia).map(findingKey));
      const extra = (await rulesOf(variantFile, set.widths, playwright)).filter((f) => !before.has(findingKey(f)));
      const reglas = {};
      for (const f of extra) reglas[f.regla] = (reglas[f.regla] || 0) + 1;
      result[variant.id] = {
        sha256: variant.sha256,
        visible,
        reglas_nuevas: Object.fromEntries(Object.entries(reglas).sort(([a], [b]) => a.localeCompare(b))),
        ...(matched === null ? {} : { elementos_con_foco: matched }),
      };
      log(`${variant.id} · ${visible.length ? `se ve a ${visible.join(' y ')} px` : 'NO se ve'} · reglas: ${Object.keys(reglas).join(', ') || 'ninguna'}`);
    }
  } finally {
    await browser.close();
  }
  return result;
}

const probeText = (variantes) => `${JSON.stringify({ version: 1, variantes: Object.fromEntries(Object.entries(variantes).sort(([a], [b]) => a.localeCompare(b))) }, null, 2)}\n`;

/** Sondea y guarda el resultado en sondeo.json; con `only`, conserva lo ya sondeado de las demás. */
export async function probeSet(set, { playwright, only, log } = {}) {
  const registryPath = join(set.dir, 'variantes.json');
  if (!existsSync(registryPath)) throw new Error('Falta variantes.json: ejecuta build antes del sondeo');
  const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
  const path = join(set.dir, 'sondeo.json');
  const previous = only && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).variantes || {} : {};
  const fresh = await probeVariants(set, registry, { playwright, only, log });
  const ids = new Set(registry.variantes.map((v) => v.id));
  const merged = Object.fromEntries(Object.entries({ ...previous, ...fresh }).filter(([id]) => ids.has(id)));
  writeFileSync(path, probeText(merged));
  return { path, variantes: merged, sondeadas: Object.keys(fresh).length };
}
