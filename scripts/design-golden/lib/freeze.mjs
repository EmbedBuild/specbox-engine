// Conjunto dorado del revisor de diseño (US-130 · UC-13001): congelar una pantalla.
//
// Una pantalla del conjunto tiene que verse igual dentro de un año y sin red: se guarda como un HTML
// sin scripts (`pantalla.html`) con sus hojas de estilo dentro y sus imágenes y fuentes al lado, en
// `recursos/`. El HTML queda ligero, sin datos incrustados, porque es lo que lee el revisor.
//
// Qué hace, en orden:
//   1. Abre la página a los anchos del conjunto (para que el navegador pida las fuentes y las
//      imágenes de los dos) y la deja quieta. Solo deja pasar peticiones GET: una visita para
//      congelar no escribe nada en ningún sitio (analítica incluida).
//   2. Mete cada hoja de estilos enlazada en un <style>, quita los scripts y lo que no pinta, y fija
//      el estado de los formularios.
//   3. Quita los @font-face que el navegador no llegó a usar, guarda cada recurso con el nombre de
//      su huella y cambia las direcciones por rutas relativas.
//   4. Abre el resultado sin red y avisa de lo que falte.
//
// Usa el Playwright que se le indique, como verify. No instala nada.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { launch, loadPlaywright, settle } from '../../../.claude/skills/design-review/scripts/verify.mjs';

const TYPE_EXT = {
  'font/woff2': '.woff2', 'font/woff': '.woff', 'font/ttf': '.ttf', 'font/otf': '.otf', 'application/font-woff2': '.woff2',
  'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/avif': '.avif', 'image/gif': '.gif',
  'image/svg+xml': '.svg', 'image/x-icon': '.ico', 'image/vnd.microsoft.icon': '.ico',
};
const KNOWN_EXT = new Set(Object.values(TYPE_EXT));
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const escapeAttr = (text) => text.replace(/&/g, '&amp;');

/** Las direcciones de un CSS, absolutas: `url(x)` y `@import "x"` respecto a la hoja que las trae. */
export function absolutizeCss(css, base) {
  const abs = (raw) => {
    const value = raw.trim();
    if (!value || /^(?:data:|blob:|about:|#)/i.test(value)) return null;
    try { return new URL(value, base).href; } catch { return null; }
  };
  return css
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi, (all, a, b, c) => {
      const href = abs(a ?? b ?? c ?? '');
      return href ? `url("${href}")` : all;
    })
    .replace(/@import\s*(?:"([^"]+)"|'([^']+)')/gi, (all, a, b) => {
      const href = abs(a ?? b);
      return href ? `@import url("${href}")` : all;
    });
}

/** Quita los @font-face cuyas fuentes el navegador no cargó: son variantes que la pantalla no usa. */
export function pruneFontFaces(css, isLoaded) {
  let removed = 0;
  const out = css.replace(/@font-face\s*\{[^}]*\}/gi, (block) => {
    const urls = [...block.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:'));
    if (urls.length === 0 || urls.some(isLoaded)) return block;
    removed++;
    return '';
  });
  return { css: out, removed };
}

/** Apunta cada respuesta que carga un contexto, para reutilizar su contenido sin pedirlo otra vez. */
export function recordResponses(context, responses = new Map()) {
  context.on('response', (response) => {
    if (response.ok()) responses.set(response.url(), response);
  });
  return responses;
}

async function fetchResource(url, { responses, request }) {
  if (url.startsWith('file:')) {
    const path = fileURLToPath(url.split('#')[0].split('?')[0]);
    return existsSync(path) ? { body: readFileSync(path), type: '' } : null;
  }
  const clean = url.split('#')[0];
  const seen = responses.get(clean) || responses.get(url);
  if (seen) {
    try { return { body: await seen.body(), type: (seen.headers()['content-type'] || '').split(';')[0].trim() }; } catch { /* se pide de nuevo */ }
  }
  try {
    const fresh = await request.get(clean, { timeout: 30000 });
    if (!fresh.ok()) return null;
    return { body: await fresh.body(), type: (fresh.headers()['content-type'] || '').split(';')[0].trim() };
  } catch {
    return null;
  }
}

async function inlineImports(css, ctx, depth = 0) {
  const imports = [...css.matchAll(/@import\s*url\("([^"]+)"\)([^;]*);/g)];
  let out = css;
  for (const [all, href, media] of imports) {
    const res = depth < 3 ? await fetchResource(href, ctx) : null;
    if (!res) { ctx.warnings.push(`no se pudo traer la hoja importada ${href}`); out = out.replace(all, ''); continue; }
    const inner = await inlineImports(absolutizeCss(res.body.toString('utf8'), href), ctx, depth + 1);
    out = out.replace(all, () => (media.trim() ? `@media ${media.trim()} {\n${inner}\n}` : inner));
  }
  return out;
}

/**
 * Añade un bloque de CSS al final de la última hoja de la cabecera: las correcciones con las que una
 * pantalla queda limpia para las reglas medidas. El bloque se guarda junto a la pantalla
 * (`correcciones.css`), así que lo que se añadió al producto se puede leer aparte.
 */
export function appendCss(html, css) {
  const block = (css || '').trim();
  if (!block) return html;
  const head = html.search(/<\/head\s*>/i);
  if (head === -1) throw new Error('la pantalla no tiene </head>: no se pueden añadir las correcciones');
  const at = html.lastIndexOf('</style>', head);
  if (at === -1) return `${html.slice(0, head)}<style>\n${block}\n</style>\n${html.slice(head)}`;
  return `${html.slice(0, at).replace(/\s*$/, '')}\n${block}\n${html.slice(at)}`;
}

// ── En la página ─────────────────────────────────────────────────────────

function markStylesheets() {
  const sheets = [];
  document.querySelectorAll('link[rel~="stylesheet"]').forEach((link, i) => {
    if (link.disabled || !link.href) return;
    link.setAttribute('data-freeze', String(i));
    sheets.push({ i, href: link.href, media: link.media || '' });
  });
  return sheets;
}

function transform({ styles, remove }) {
  const warnings = [];
  for (const selector of remove) document.querySelectorAll(selector).forEach((el) => el.remove());

  // Hojas enlazadas → <style> en el mismo sitio (el orden decide la cascada).
  for (const s of styles) {
    const link = document.querySelector(`link[data-freeze="${s.i}"]`);
    if (!link) continue;
    if (s.css === null) { link.remove(); continue; }
    const style = document.createElement('style');
    if (s.media && s.media !== 'all') style.setAttribute('media', s.media);
    style.textContent = `\n${s.css}\n`;
    link.replaceWith(style);
  }
  // Estilos escritos por código (hojas vacías con reglas, hojas adoptadas).
  for (const style of document.querySelectorAll('style')) {
    if (!style.textContent.trim() && style.sheet && style.sheet.cssRules.length) {
      style.textContent = `\n${[...style.sheet.cssRules].map((r) => r.cssText).join('\n')}\n`;
    }
  }
  if (document.adoptedStyleSheets && document.adoptedStyleSheets.length) {
    const style = document.createElement('style');
    style.textContent = `\n${document.adoptedStyleSheets.flatMap((sheet) => [...sheet.cssRules].map((r) => r.cssText)).join('\n')}\n`;
    document.head.append(style);
  }
  if ([...document.querySelectorAll('*')].some((el) => el.shadowRoot)) warnings.push('hay componentes con shadow DOM: su interior no se congela');

  // Lo que no pinta la pantalla o pediría algo a la red.
  const drop = 'script, noscript, template, base, iframe, object, embed, meta[http-equiv="refresh" i], '
    + 'link:not([rel~="stylesheet"])';
  const frames = document.querySelectorAll('iframe, object, embed').length;
  if (frames) warnings.push(`${frames} marco(s) incrustado(s) quitado(s)`);
  document.querySelectorAll(drop).forEach((el) => el.remove());
  // Fuera también lo que deja el servidor de desarrollo: lleva rutas de la máquina que congela.
  for (const el of document.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      if (/^on/i.test(attr.name) || attr.name === 'data-freeze' || /^data-(?:vite-dev-id|astro-source-|inspector-)/.test(attr.name)) el.removeAttribute(attr.name);
    }
  }
  // Los comentarios no pintan nada y a veces llevan scripts desactivados.
  const comments = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
  const stale = [];
  while (comments.nextNode()) stale.push(comments.currentNode);
  for (const node of stale) node.remove();
  // Las islas de Astro guardan en atributos los datos con los que se hidratan: sin scripts sobran.
  for (const island of document.querySelectorAll('astro-island')) {
    for (const attr of [...island.attributes]) island.removeAttribute(attr.name);
  }
  for (const style of document.querySelectorAll('style')) {
    if (style.textContent.includes('sourceMappingURL')) style.textContent = style.textContent.replace(/\/\*#\s*sourceMappingURL=[^*]*\*\//g, '');
  }

  // Imágenes: la que el navegador eligió, con su dirección completa.
  const abs = (value) => { try { return new URL(value, document.baseURI).href; } catch { return value; } };
  for (const img of document.querySelectorAll('img')) {
    const src = img.currentSrc || img.src;
    for (const attr of ['srcset', 'sizes', 'loading', 'decoding', 'fetchpriority']) img.removeAttribute(attr);
    if (src) img.setAttribute('src', src);
  }
  document.querySelectorAll('picture > source').forEach((el) => el.remove());
  for (const canvas of document.querySelectorAll('canvas')) {
    try {
      const img = document.createElement('img');
      img.src = canvas.toDataURL('image/png');
      img.width = canvas.width;
      img.height = canvas.height;
      img.setAttribute('style', canvas.getAttribute('style') || '');
      img.className = canvas.className;
      img.alt = canvas.getAttribute('aria-label') || '';
      canvas.replaceWith(img);
    } catch { warnings.push('un lienzo (canvas) no se pudo convertir en imagen'); }
  }
  for (const media of document.querySelectorAll('video, audio')) {
    warnings.push(`un ${media.tagName.toLowerCase()} queda sin su fuente`);
    media.removeAttribute('src');
    media.removeAttribute('autoplay');
    media.querySelectorAll('source, track').forEach((el) => el.remove());
    if (media.poster) media.setAttribute('poster', abs(media.getAttribute('poster')));
  }
  for (const el of document.querySelectorAll('svg image, svg use')) {
    const href = el.getAttribute('href') || el.getAttribute('xlink:href');
    if (href && !href.startsWith('#') && !href.startsWith('data:')) {
      el.setAttribute('href', abs(href));
      el.removeAttribute('xlink:href');
      if (el.tagName.toLowerCase() === 'use') warnings.push('un icono usa un fichero SVG de fuera (<use>): puede no pintarse sin servidor');
    }
  }
  for (const el of document.querySelectorAll('input[type="image"]')) if (el.src) el.setAttribute('src', el.src);

  // El estado de los formularios, en sus atributos: sin scripts no hay otra memoria.
  for (const el of document.querySelectorAll('input, textarea, select')) {
    if (el.tagName === 'TEXTAREA') el.textContent = el.value;
    else if (el.tagName === 'SELECT') [...el.options].forEach((o) => (o.selected ? o.setAttribute('selected', '') : o.removeAttribute('selected')));
    else if (el.type === 'checkbox' || el.type === 'radio') (el.checked ? el.setAttribute('checked', '') : el.removeAttribute('checked'));
    else if (!['file', 'password', 'hidden'].includes(el.type) && el.value !== '') el.setAttribute('value', el.value);
  }

  const images = [...document.querySelectorAll('img[src], input[type="image"][src], video[poster], svg image[href], svg use[href]')]
    .map((el) => el.getAttribute('src') || el.getAttribute('poster') || el.getAttribute('href'))
    .filter((u) => u && /^(?:https?|file):/i.test(u));
  const inlineStyles = [...document.querySelectorAll('[style*="url("]')].length;
  return {
    warnings,
    images: [...new Set(images)],
    inlineStyles,
    height: document.documentElement.scrollHeight,
    html: `<!doctype html>\n${document.documentElement.outerHTML}\n`,
  };
}


// ── Orquestación ─────────────────────────────────────────────────────────

/** El documento de una página ya cargada: sin scripts, con sus hojas dentro y direcciones completas. */
async function captureDom(page, ctx, remove) {
  const base = page.url();
  const sheets = await page.evaluate(markStylesheets);
  const styles = [];
  for (const sheet of sheets) {
    const res = await fetchResource(sheet.href, ctx);
    if (!res) { ctx.warnings.push(`no se pudo traer la hoja ${sheet.href}`); styles.push({ ...sheet, css: null }); continue; }
    const css = await inlineImports(absolutizeCss(res.body.toString('utf8'), sheet.href), ctx);
    styles.push({ ...sheet, css });
  }
  const frozen = await page.evaluate(transform, { styles, remove });
  for (const warning of frozen.warnings) if (!ctx.warnings.includes(warning)) ctx.warnings.push(warning);

  // Los <style> que ya venían en la página: sus direcciones, respecto al documento.
  const isLoaded = (url) => url.startsWith('file:') || ctx.responses.has(url.split('#')[0]);
  let fontsRemoved = 0;
  let html = frozen.html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (all, open, css, close) => {
    const pruned = pruneFontFaces(absolutizeCss(css, base), isLoaded);
    fontsRemoved += pruned.removed;
    return `${open}${pruned.css.replace(/\n{3,}/g, '\n\n')}${close}`;
  });
  html = html.replace(/\bstyle="([^"]*url\([^"]*)"/gi, (all, value) => `style="${escapeAttr(absolutizeCss(value.replace(/&quot;/g, "'").replace(/&amp;/g, '&'), base)).replace(/"/g, "'")}"`);
  ctx.fontsRemoved = Math.max(ctx.fontsRemoved, fontsRemoved);
  return { html, images: frozen.images, height: frozen.height };
}

/**
 * Une dos disposiciones de la misma pantalla en un documento: la ancha y la estrecha, cada una
 * visible solo a su lado del corte. Hace falta cuando la aplicación cambia de disposición con código
 * (otro árbol de elementos en el móvil) y no solo con CSS: un único árbol congelado se vería roto en
 * el otro ancho. `display: contents` hace que el envoltorio no cuente para la maquetación.
 */
export function mergeViews(wide, narrow, cut = 768) {
  const body = /<body([^>]*)>([\s\S]*)<\/body>/i;
  const a = body.exec(wide);
  const b = body.exec(narrow);
  if (!a || !b) throw new Error('una de las dos vistas no tiene <body>');
  const stylesOf = (html) => [...html.matchAll(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi)].map((m) => m[0]);
  const known = new Set(stylesOf(wide.slice(0, a.index)).map((s) => s.trim()));
  const extra = stylesOf(narrow.slice(0, b.index)).filter((s) => !known.has(s.trim()));
  const toggle = [
    '<style>',
    '.vista-ancha, .vista-estrecha { display: contents; }',
    `@media (max-width: ${cut - 1}px) { .vista-ancha { display: none; } }`,
    `@media (min-width: ${cut}px) { .vista-estrecha { display: none; } }`,
    '</style>',
  ].join('\n');
  const head = wide.slice(0, a.index).replace(/<\/head\s*>/i, () => `${extra.map((s) => `${s}\n`).join('')}${toggle}\n</head>`);
  return `${head}<body${a[1]}>\n<div class="vista-ancha">${a[2]}</div>\n<div class="vista-estrecha">${b[2]}</div>\n</body>${wide.slice(a.index + a[0].length)}`;
}

/**
 * Congela una página ya cargada. `responses` es lo que devolvió recordResponses sobre su contexto,
 * antes de navegar. Con `narrow` (la misma pantalla cargada en estrecho), une las dos disposiciones.
 * @returns {{file: string, bytes: number, recursos: number, peso_recursos: number, avisos: string[], alto: number}}
 */
export async function freezePage(page, { out, responses = new Map(), replacements = [], remove = [], css = '', narrow = null, cut = 768 }) {
  const ctx = { responses, request: page.context().request, warnings: [], fontsRemoved: 0 };
  const wide = await captureDom(page, ctx, remove);
  let html = wide.html;
  const urls = new Set(wide.images);
  if (narrow) {
    const other = await captureDom(narrow, ctx, remove);
    for (const url of other.images) urls.add(url);
    html = mergeViews(wide.html, other.html, cut);
  }

  // Recursos: de las hojas, de los atributos style y de las imágenes.
  for (const m of html.matchAll(/url\(["']((?:https?|file):[^"')]+)["']\)/gi)) urls.add(m[1].replace(/&amp;/g, '&'));
  const assets = join(out, 'recursos');
  rmSync(assets, { recursive: true, force: true });
  let weight = 0;
  let saved = 0;
  const save = (body, hint, type) => {
    const fromUrl = extname(hint.split('#')[0].split('?')[0]).toLowerCase();
    const ext = KNOWN_EXT.has(fromUrl) ? fromUrl : (TYPE_EXT[type] || fromUrl || '.bin');
    const name = `${sha(body).slice(0, 16)}${ext === '.jpeg' ? '.jpg' : ext}`;
    mkdirSync(assets, { recursive: true });
    if (!existsSync(join(assets, name))) { writeFileSync(join(assets, name), body); weight += body.length; saved++; }
    return `recursos/${name}`;
  };
  for (const url of [...urls].sort()) {
    const res = await fetchResource(url, ctx);
    if (!res) { ctx.warnings.push(`no se pudo guardar ${url}`); continue; }
    const fragment = url.includes('#') ? `#${url.split('#')[1]}` : '';
    const local = `${save(res.body, url, res.type)}${fragment}`;
    html = html.split(url).join(local).split(escapeAttr(url)).join(local);
  }
  // Datos incrustados grandes (iconos en base64, lienzos): fuera del HTML, que es lo que se lee.
  html = html.replace(/data:((?:image|font)\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]{2000,})/gi, (all, type, data) => save(Buffer.from(data, 'base64'), '', type.toLowerCase()));

  for (const [from, to] of replacements) {
    if (!html.includes(from)) throw new Error(`--replace: «${from}» no aparece en la pantalla`);
    html = html.split(from).join(to);
  }
  if (ctx.fontsRemoved) ctx.warnings.push(`${ctx.fontsRemoved} @font-face sin usar quitados`);
  html = appendCss(html, css);

  mkdirSync(out, { recursive: true });
  const file = join(out, 'pantalla.html');
  writeFileSync(file, html);
  return { file, bytes: Buffer.byteLength(html, 'utf8'), recursos: saved, peso_recursos: weight, avisos: ctx.warnings, alto: wide.height };
}

// En estrecho, un móvil táctil, como lo mide verify.
const deviceFor = (width) => ({
  viewport: { width, height: 900 }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'es-ES',
  ...(width <= 480 ? { isMobile: true, hasTouch: true } : {}),
});

/** Abre una vista congelada sin red y dice qué intentó pedir y qué fuentes no cargaron. */
export async function checkFrozen(browser, file, width = 1440) {
  const context = await browser.newContext(deviceFor(width));
  const asked = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:')) return route.continue();
    asked.push(url);
    return route.abort();
  });
  try {
    const page = await context.newPage();
    const missing = [];
    page.on('requestfailed', (r) => { if (r.url().startsWith('file:')) missing.push(r.url()); });
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(settle);
    const state = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => `${f.family} ${f.weight}`),
    }));
    return { pedidos: [...new Set(asked)], faltan: [...new Set(missing)], fuentes_con_error: [...new Set(state.fonts)], alto: state.height };
  } finally {
    await context.close();
  }
}

/** Compara la vista congelada, sin red y a cada ancho, con lo que medía la página viva. */
export async function compareFrozen(browser, file, heights, { views = 1 } = {}) {
  const warnings = new Set();
  for (const [width, live] of Object.entries(heights)) {
    const offline = await checkFrozen(browser, file, Number(width));
    if (offline.pedidos.length) warnings.add(`la vista congelada pide a la red: ${offline.pedidos.slice(0, 3).join(', ')}`);
    if (offline.faltan.length) warnings.add(`faltan recursos: ${offline.faltan.slice(0, 3).join(', ')}`);
    if (offline.fuentes_con_error.length) warnings.add(`fuentes que no cargan: ${offline.fuentes_con_error.join(', ')}`);
    if (Math.abs(offline.alto - live) > Math.max(24, live * 0.02)) {
      warnings.add(`a ${width} px la página medía ${live} px de alto y la vista congelada mide ${offline.alto}`
        + (views === 2 ? '' : ': si cambia de disposición con código, hay que congelar las dos vistas (--dos-vistas)'));
    }
  }
  return [...warnings];
}

/**
 * Congela una dirección o un fichero HTML.
 * @param {{target: string, out: string, playwright?: string, widths?: number[], replacements?: string[][],
 *          remove?: string[], allowWrites?: string[], block?: string[], css?: string, views?: number,
 *          cut?: number, wait?: number, prepare?: Function}} options
 *   `allowWrites`: trozos de dirección a los que sí se deja enviar algo que no sea GET (una lectura
 *   que el servidor atiende por POST). `block`: trozos de dirección que no se piden nunca (datos en
 *   vivo que cambiarían la pantalla). `views: 2`: congela las dos disposiciones, la ancha y la
 *   estrecha, con el corte en `cut` px. `prepare(page)`: lo que haya que hacer tras cargar (abrir un
 *   panel, cerrar un aviso) antes de congelar.
 */
export async function freeze({ target, out, playwright, widths = [390, 1440], replacements = [], remove = [], allowWrites = [], block = [], css = '', views = 1, cut = 768, wait = 0, prepare }) {
  const pw = loadPlaywright(playwright);
  if (!pw) {
    const err = new Error('Hace falta Playwright (--playwright <ruta> o SPECBOX_PLAYWRIGHT): esta orden no instala nada.');
    err.code = 'NO_PLAYWRIGHT';
    throw err;
  }
  const isUrl = /^https?:\/\//.test(target);
  if (!isUrl && !existsSync(resolve(target))) throw new Error(`No existe ${target}`);
  const url = isUrl ? target : pathToFileURL(resolve(target)).href;
  const browser = await launch(pw);
  try {
    const responses = new Map();
    const blocked = [];
    const contexts = [];
    const pages = [];
    const heights = {};
    // Cada ancho en su contexto (el estrecho, táctil). Todos apuntan lo que cargan en el mismo sitio:
    // así se guardan las fuentes y las imágenes de los dos.
    for (const width of [...widths].sort((a, b) => a - b)) {
      const context = await browser.newContext(deviceFor(width));
      contexts.push(context);
      context.on('response', (response) => { if (response.ok()) responses.set(response.url(), response); });
      await context.route('**/*', (route) => {
        const request = route.request();
        if (block.some((part) => request.url().includes(part))) return route.abort();
        if (request.method() === 'GET' || allowWrites.some((part) => request.url().includes(part))) return route.continue();
        blocked.push(`${request.method()} ${request.url().split('?')[0]}`);
        return route.abort();
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      if (prepare) await prepare(page);
      await page.evaluate(settle);
      if (wait) await page.waitForTimeout(wait);
      heights[width] = await page.evaluate(() => document.documentElement.scrollHeight);
      pages.push(page);
    }
    // Se congela el más ancho; con dos vistas, también el más estrecho.
    const result = await freezePage(pages[pages.length - 1], {
      out, responses, replacements, remove, css, narrow: views === 2 ? pages[0] : null, cut,
    });
    for (const context of contexts) await context.close();
    result.avisos.push(...await compareFrozen(browser, result.file, heights, { views }));
    if (blocked.length) result.avisos.push(`${blocked.length} envíos bloqueados (${[...new Set(blocked)].slice(0, 2).join(', ')})`);
    return result;
  } finally {
    await browser.close();
  }
}
