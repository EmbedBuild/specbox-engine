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

// Una captura de página completa en JPEG pesa el doble que en WebP, y el conjunto se clona con el
// engine. Una imagen WebP no pasa de 16 383 px de lado.
const CAPTURE_QUALITY = 70;
const WEBP_MAX = 16383;

const VIEWPORT_HEIGHT = 900;

/**
 * La captura de una página, en PNG. Si cabe en la ventana se captura la ventana: una captura de
 * página completa deja de emular el táctil (pointer: coarse) mientras se hace. No se usa la captura
 * directa de Chrome «más allá de la ventana», que además pinta con el ancho real de la ventana y no
 * con el emulado.
 */
const screenshot = (page, height) => page.screenshot({ fullPage: height > VIEWPORT_HEIGHT });

/** Pasa un PNG a WebP con el propio navegador (Playwright solo guarda PNG o JPEG). */
async function toWebp(page, png, quality = CAPTURE_QUALITY / 100) {
  const base64 = await page.evaluate(async ({ data, q }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }, { data: png.toString('base64'), q: quality });
  return Buffer.from(base64, 'base64');
}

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
export async function captureScreen(set, id, { group = 'limpias', playwright, images = group === 'limpias' } = {}) {
  requirePlaywright(playwright);
  const folder = join(set.dir, group, id);
  const file = join(folder, 'pantalla.html');
  if (!existsSync(file)) throw new Error(`No existe ${file}`);
  const pw = requirePlaywright(playwright);
  // Las reglas las mide verify, en una carpeta aparte: sus capturas JPEG pesan el doble.
  const tmp = mkdtempSync(join(tmpdir(), 'golden-captura-'));
  let report;
  try {
    report = await verify({ target: file, out: tmp, name: 'pantalla', widths: set.widths, playwright });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const summary = {
    anchos: Object.fromEntries(Object.entries(report.anchos).map(([w, m]) => [w, { scrollWidth: m.scrollWidth, alto: m.alto, desborda: m.desborda }])),
    por_regla: report.resumen.por_regla,
    hallazgos: compact(report),
  };
  writeFileSync(join(folder, 'reglas.json'), `${JSON.stringify(summary, null, 2)}\n`);

  // Las capturas del conjunto, en WebP, una por ancho. Las anclas no las guardan: se valoran
  // abriendo su HTML y el revisor las captura al medir.
  if (!images) return summary;
  const browser = await launch(pw);
  try {
    const converter = await browser.newPage();
    for (const width of set.widths) {
      const touch = width <= 480 ? { isMobile: true, hasTouch: true } : {};
      const page = await browser.newPage({ viewport: { width, height: VIEWPORT_HEIGHT }, deviceScaleFactor: 1, ...touch });
      try {
        await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 60000 });
        await page.evaluate(settle);
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        if (height > WEBP_MAX) throw new Error(`${group}/${id} mide ${height} px de alto a ${width} px: una captura WebP no pasa de ${WEBP_MAX}`);
        writeFileSync(join(folder, `pantalla-${width}.webp`), await toWebp(converter, await screenshot(page, height)));
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  return summary;
}

async function shoot(browser, file, width, focus) {
  const touch = width <= 480 ? { isMobile: true, hasTouch: true } : {};
  const page = await browser.newPage({ viewport: { width, height: VIEWPORT_HEIGHT }, deviceScaleFactor: 1, ...touch });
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
    return { image: await screenshot(page, await page.evaluate(() => document.documentElement.scrollHeight)), matched };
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
