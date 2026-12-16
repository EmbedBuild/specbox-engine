#!/usr/bin/env node
// /design-review verify (US-91 · UC-9101): mide una pantalla y aplica reglas deterministas.
//
// Uso:
//   node verify.mjs <fichero.html | URL> --out <dir> [--name <pantalla>] [--widths 1440,1024,768,390,320]
//                   [--previous <verify.json>] [--sources <brief.md,prd.md>] [--format png|jpeg]
//                   [--playwright <ruta>] [--axe <ruta de axe-core> | --no-axe]
//                   [--brief <brief.md>] [--tokens <design-system.tokens.json>]
//
// Marcas de «Lo que se rehúsa» (UC-14102): `marcas` cuenta las de reference/defaults.md que se ven en
// la pantalla (tells.mjs), con aviso de pantalla de plantilla a partir de 3. Las que pide el brief
// (sección «Marcas pedidas») o el sistema de diseño (sus tokens; por defecto, donde los buscan los
// ganchos del engine) van aparte como «pedida por el brief» y no cuentan. No cambian el veredicto.
//
// Sistema de diseño (UC-16802): `sistema` lleva los colores y las fuentes pintados que no están en esos
// mismos tokens (lib/sistema.mjs), en todos los anchos. Sin tokens, «sin medir». Tampoco cambia el
// veredicto. Y `dato_sin_fuente` son las cifras que no están en --sources: las nuevas si hay --previous,
// todas las de la pantalla si no.
//
// Accesibilidad (UC-13403): con axe-core en el proyecto (o --axe <ruta>), sus fallos a 1440 y
// 390 van a `accesibilidad`; los graves y críticos, además, a los hallazgos (regla `accesibilidad`, el
// punto fijo F-21 de la rúbrica). Sin él: «accesibilidad sin medir», y el resto igual.
//
// No trae dependencias: usa el Playwright que el proyecto ya tiene para sus e2e (`playwright`,
// `@playwright/test` o `playwright-core`). Prueba primero el Chrome del sistema y después el
// Chromium de Playwright. Escribe <name>-<ancho>.png (o .jpg) y <name>-verify.json en --out.
//
// Anchos por defecto (UC-13401): 1440, 1024, 768, 390 y 320; `--widths` los sustituye. Los de
// 480 px o menos se miden como un móvil táctil (pointer: coarse). Además, el zoom del navegador al
// 200 % sobre el ancho mayor (la ventana de 1440 queda en 720 px CSS con densidad 2) y el peor caso
// (UC-13402: textos al doble y listas por tres, al ancho de escritorio y al más estrecho): lo que
// solo entonces desborda o se corta va aparte, en `zoom` y `peor_caso`, y no cambia los hallazgos ni
// el veredicto.
// El pulido medible (UC-9102) va en las mismas reglas: áreas de 44 px, cifras tabulares, estados de
// los controles y movimiento con prefers-reduced-motion.
//
// Flutter: si el destino es la prueba de captura (`…_design_review_test.dart`), delega en
// verify-flutter.mjs (capturas a 390 y 820 con las pruebas de widgets y reglas del código Dart).
//
// Salida: 0 informe escrito · 2 el proyecto no tiene Playwright (o flutter), no se instala nada · 1 error.

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { MAX_INTERACTIONS, briefInteractions } from './checklist.mjs';
import { TOKENS_PATHS, collectSignals, countMarks, detectMarks, marksFromFindings, readSystem, requestedMarks } from './tells.mjs';
import { areasPulsacion, measure, stress } from './lib/medidas.mjs';
import { leerSistema, medirSistema, recogerPintado } from './lib/sistema.mjs';

export const RULES = [
  'desbordamiento', 'texto-degradado', 'borde-lateral', 'eyebrow', 'transition-all',
  'emoji-icono', 'contraste', 'area-pulsacion', 'cifras-tabulares', 'estados-controles',
  'movimiento-reducido', 'accesibilidad',
];

/** Impactos de axe-core que entran en los hallazgos (UC-13403); los demás solo van al informe. */
export const AXE_SERIOUS = ['serious', 'critical'];
export const AXE_UNMEASURED = 'accesibilidad sin medir: el proyecto no tiene axe-core (ni se pasó --axe)';

/** Anchos de la herramienta de accesibilidad: 1440 y 390 si están; si no, el mayor y el menor. */
export function axeWidths(widths) {
  if (widths.includes(1440) && widths.includes(390)) return [1440, 390];
  return [...new Set([Math.max(...widths), Math.min(...widths)])];
}

/**
 * axe-core del proyecto, como Playwright (verify no instala nada). Con una ruta dada (`--axe`,
 * fichero o carpeta del paquete) solo esa; si no, `axe-core` del proyecto (npm lo deja en la raíz de
 * node_modules) o el que trae `@axe-core/playwright` (pnpm lo anida dentro). Devuelve {path, version}
 * o null.
 */
export function loadAxe(explicit, cwd = process.cwd()) {
  const file = (p) => {
    const abs = resolve(p);
    const js = abs.endsWith('.js') ? abs : join(abs, 'axe.min.js');
    return existsSync(js) ? js : null;
  };
  const req = createRequire(join(cwd, 'package.json'));
  // @axe-core/playwright solo exporta «.»: se resuelve su entrada y desde ella su axe-core.
  const tries = explicit
    ? [() => file(explicit)]
    : [() => req.resolve('axe-core/axe.min.js'), () => createRequire(req.resolve('@axe-core/playwright')).resolve('axe-core/axe.min.js')];
  for (const t of tries) {
    try {
      const path = t();
      if (!path) continue;
      let version = '';
      try { version = JSON.parse(readFileSync(join(path, '../package.json'), 'utf8')).version; } catch { /* sin versión */ }
      return { path, version };
    } catch { /* siguiente */ }
  }
  return null;
}

/**
 * Los fallos de axe-core de una página (solo violaciones), con hasta 10 elementos por regla. axe se
 * carga evaluando su código, no con una etiqueta <script>: así no lo frena el CSP de la página y no
 * hace falta abrirla con bypassCSP (que la vería distinta de producción).
 */
export async function runAxe(page, axePath) {
  await page.evaluate(readFileSync(axePath, 'utf8'));
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ regla: v.id, impacto: v.impact, ayuda: v.help, elementos: v.nodes.slice(0, 10).map((n) => n.target.join(' ')) }));
  });
}

/** Une los fallos de varios anchos por regla, con los anchos donde aparecen. */
export function mergeAxe(byWidth) {
  const out = new Map();
  for (const [w, fallos] of Object.entries(byWidth)) {
    for (const f of fallos) {
      const seen = out.get(f.regla) || { regla: f.regla, impacto: f.impacto, ayuda: f.ayuda, elementos: [], anchos: [] };
      seen.elementos = [...new Set([...seen.elementos, ...f.elementos])];
      seen.anchos = [...new Set([...seen.anchos, Number(w)])];
      out.set(f.regla, seen);
    }
  }
  return [...out.values()];
}

/** Anchos de la verificación web (UC-13401): el primero es el de escritorio, el que lleva el zoom. */
export const DEFAULT_WIDTHS = [1440, 1024, 768, 390, 320];
export const ZOOM = 2;

/** Hallazgos de cada regla por ancho. Un hallazgo visto en varios anchos cuenta en cada uno. */
export function findingsByWidth(hallazgos, widths) {
  const out = Object.fromEntries(widths.map((w) => [w, Object.fromEntries(RULES.map((r) => [r, 0]))]));
  for (const f of hallazgos) {
    for (const w of f.anchos || [f.ancho]) {
      if (out[w] && f.regla in out[w]) out[w][f.regla] += 1;
    }
  }
  return out;
}

/**
 * Lo que solo aparece en una medición alterada (zoom al 200 %, textos al doble, listas por tres)
 * frente a la de la pantalla tal cual: desbordamiento del documento que antes no estaba, elementos
 * que ahora sobresalen y textos que ahora se cortan (por selector).
 */
export function newIn(base, other) {
  const cutBefore = new Set((base.cortados || []).map((c) => c.selector));
  const outBefore = new Set((base.sobresalen || []).map((s) => s.selector));
  return {
    desbordamiento: Boolean(other.desborda && !base.desborda),
    scrollWidth: other.scrollWidth,
    viewport: other.viewport,
    sobresalen: (other.sobresalen || []).filter((s) => !outBefore.has(s.selector)),
    texto_cortado: (other.cortados || []).filter((c) => !cutBefore.has(c.selector)),
  };
}

/** Lo que solo aparece con el zoom al 200 % (UC-13401). */
export const zoomOnly = newIn;

/** ¿La medición alterada trae algo que la pantalla tal cual no tenía? */
export function hasNew(diff) {
  return Boolean(diff.desbordamiento || diff.sobresalen?.length || diff.texto_cortado?.length);
}

/** Anchos del peor caso (UC-13402): el mayor (escritorio) y el más estrecho. */
export function worstCaseWidths(widths) {
  return [...new Set([Math.max(...widths), Math.min(...widths)])];
}

// ── Funciones puras (también las usan los tests) ─────────────────────────

export function relativeLuminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const NOT_EMOJI = new Set(['©', '®', '™']);

export function hasEmoji(text) {
  return [...String(text)].some((ch) => !NOT_EMOJI.has(ch) && EMOJI_RE.test(ch));
}

/**
 * Línea (1-based) del fichero fuente donde está el elemento, o null. Busca desde `<body>` (el
 * `<title>` y los estilos no son el elemento) y de lo más preciso a lo menos: id, etiqueta con clase
 * y texto, etiqueta con clase, etiqueta con texto, texto y clase. Si el elemento se repite o lo pinta
 * un script, es la primera línea que casa: una pista para el revisor, no una prueba.
 */
export function findSourceLine(lines, hint) {
  if (!lines || !hint) return null;
  const body = lines.findIndex((l) => /<body[\s>]/i.test(l));
  const start = body >= 0 ? body : 0;
  const first = hint.className ? hint.className.trim().split(/\s+/)[0] : '';
  const cls = first ? new RegExp(`class=["'][^"']*(?<![\\w-])${escapeRe(first)}(?![\\w-])`) : null;
  const tag = (l) => l.includes(`<${hint.tag}`) && new RegExp(`<${hint.tag}[\\s>/]`).test(l);
  const snippet = hint.text && hint.text.length >= 4 ? hint.text.slice(0, 16) : null;
  const tries = [];
  if (hint.id) tries.push((l) => l.includes(`id="${hint.id}"`) || l.includes(`id='${hint.id}'`));
  if (cls && snippet) tries.push((l) => tag(l) && cls.test(l) && l.includes(snippet));
  if (cls) tries.push((l) => tag(l) && cls.test(l));
  if (snippet) tries.push((l) => tag(l) && l.includes(snippet));
  if (snippet) tries.push((l) => l.includes(snippet));
  if (cls) tries.push((l) => cls.test(l));
  for (const test of tries) {
    const idx = lines.findIndex((l, i) => i >= start && test(l));
    if (idx >= 0) return idx + 1;
  }
  return null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Cifras visibles normalizadas («4.800 €», «81 %», «9 min» → «4800€», «81%», «9»). */
export function numbersIn(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/\d[\d.,]*(?:\s?[%€])?/g)) {
    const token = m[0].replace(/\s/g, '').replace(/[.,](?=\d{3}\b)/g, '').replace(/[.,]$/, '');
    if (token) out.add(token);
  }
  return [...out];
}

/** Cifras de la pantalla que no están ni antes de la corrección ni en las fuentes. */
export function numbersWithoutSource(previous, current, sourcesText) {
  const before = new Set(previous);
  // «2026-11-09» en el brief es la fuente de «9 nov» en la pantalla.
  const sources = new Set(numbersIn(sourcesText).flatMap((n) => [n, n.replace(/^0+(?=\d)/, '')]));
  return current.filter((n) => !before.has(n) && !sources.has(n) && !sources.has(n.replace(/[%€]$/, '')));
}

// ── Lo que se ejecuta dentro de la página (autocontenido) ────────────────

function inPage({ width, states, motion }) {
  const MAX = 40;
  const out = [];
  // Lo que mide 1 px o menos (sr-only, entradas ocultas con clip) no se ve: no cuenta.
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const selector = (el) => {
    const parts = [];
    let node = el;
    for (let depth = 0; node && node.nodeType === 1 && node !== document.body && depth < 4; depth++) {
      let part = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(`${part}#${node.id}`); break; }
      const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/)[0] : '';
      if (cls) part += `.${cls}`;
      const same = node.parentElement ? [...node.parentElement.children].filter((c) => c.tagName === node.tagName) : [];
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ');
  };
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const hint = (el) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id || null,
    className: typeof el.className === 'string' ? el.className : '',
    text: (ownText(el) || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
  });
  // Tope de MAX hallazgos por regla; los que pasan se cuentan en `omitidos`. Los estados de los
  // controles se cuentan por estado, aunque señalen el mismo elemento.
  const omitidos = {};
  const push = (regla, el, detalle) => {
    const sel = selector(el);
    const same = (f) => f.regla === regla && f.selector === sel && (regla !== 'estados-controles' || f.detalle === detalle);
    if (out.some(same)) return;
    if (out.filter((f) => f.regla === regla).length >= MAX) { omitidos[regla] = (omitidos[regla] || 0) + 1; return; }
    out.push({ regla, selector: sel, detalle, ancho: width, ...hint(el) });
  };
  const ctx = document.createElement('canvas').getContext('2d');
  const rgba = (color) => {
    ctx.fillStyle = '#000';
    ctx.fillStyle = color;
    const v = ctx.fillStyle;
    if (v.startsWith('#')) {
      const n = parseInt(v.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
    }
    const m = v.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map((s) => parseFloat(s));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  // Fondo efectivo: primer fondo opaco hacia arriba, mezclando los semitransparentes.
  const backgroundOf = (el) => {
    const layers = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) {
        layers.push(c);
        if (c[3] >= 1) break;
      }
    }
    let base = [255, 255, 255];
    for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)];
    return base;
  };
  const lum = ([r, g, b]) => {
    const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  // Movimiento con prefers-reduced-motion: reduce (la página se carga ya con esa preferencia).
  if (motion) {
    for (const a of document.getAnimations()) {
      const el = a.effect && a.effect.target;
      if (!el || el.nodeType !== 1 || ['finished', 'idle'].includes(a.playState)) continue;
      const t = a.effect.getComputedTiming();
      const ms = Number(t.duration) || 0;
      if (ms <= 10 && Number.isFinite(t.iterations)) continue;
      const kind = a.animationName ? `animation ${a.animationName}` : a.transitionProperty ? `transition ${a.transitionProperty}` : 'animación';
      push('movimiento-reducido', el, `${kind} de ${Math.round(ms)} ms${t.iterations === Infinity ? ' en bucle' : ''} sigue activa con prefers-reduced-motion: reduce`);
    }
    return { hallazgos: out, omitidos, texto: '' };
  }

  const all = [...document.querySelectorAll('body *')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName) && visible(el));

  // Las áreas de pulsación se miden aparte, con `areasPulsacion` de lib/medidas.mjs (UC-14801).

  // Estados de los controles: la hoja de estilos tiene que definir :active, :focus-visible y
  // :disabled. Una hoja de otro origen no se puede leer: si hay alguna (salvo las de fuentes) y no
  // se encuentra el estado, no se afirma nada.
  if (states) {
    const controls = all.filter((el) => el.matches('button, a[href], input:not([type=hidden]), select, textarea, [role=button]'));
    if (controls.length) {
      const selectors = [];
      let unreadable = false;
      const collect = (rules) => {
        for (const r of rules) {
          if (r.selectorText) selectors.push(r.selectorText);
          if (r.cssRules) collect(r.cssRules);
        }
      };
      for (const sheet of document.styleSheets) {
        try { collect(sheet.cssRules); } catch { if (!/fonts\.(googleapis|bunny)\.|typekit/.test(sheet.href || '')) unreadable = true; }
      }
      const has = (re) => selectors.some((x) => re.test(x));
      const check = (re, msg, list) => { if (list.length && !has(re) && !unreadable) push('estados-controles', list[0], msg); };
      check(/:active\b/, 'ningún estilo :active: los controles no responden al pulsarlos', controls);
      check(/:focus-visible\b|:focus\b/, 'ningún estilo :focus-visible: el foco con teclado no se ve', controls);
      check(/:disabled\b|\[disabled\]|\[aria-disabled/, 'ningún estilo :disabled: un control desactivado parece activo',
        controls.filter((el) => el.matches('button, input, select, textarea')));
    }
  }

  // Cifras: las que se comparan (en una tabla, o repetidas con la misma forma) van tabulares.
  const FIGURE = /^[^\p{L}\d]*\d[\d\s.,:/%€$£+\-−]*(?:\s?(?:€|%|h|min|s|ms|k|K|M))?[^\p{L}\d]*$/u;
  const figures = [];

  for (const el of all) {
    const cs = getComputedStyle(el);
    const text = ownText(el);
    if (text && FIGURE.test(text) && (text.match(/\d/g) || []).length >= 2
      && !/tabular-nums/.test(cs.fontVariantNumeric) && !/mono/i.test(cs.fontFamily)) figures.push(el);
    const clip = cs.backgroundClip || cs.webkitBackgroundClip;
    if ((clip === 'text' || cs.webkitBackgroundClip === 'text') && /gradient/.test(cs.backgroundImage)) push('texto-degradado', el, cs.backgroundImage.slice(0, 80));

    for (const side of ['Left', 'Right']) {
      const wSide = parseFloat(cs[`border${side}Width`]);
      const other = side === 'Left' ? 'Right' : 'Left';
      const c = rgba(cs[`border${side}Color`]);
      if (wSide > 1 && cs[`border${side}Style`] !== 'none' && c && c[3] > 0 && el.tagName !== 'HR'
        && parseFloat(cs.borderTopWidth) <= 1 && parseFloat(cs.borderBottomWidth) <= 1 && parseFloat(cs[`border${other}Width`]) <= 1
        && el.getBoundingClientRect().width > 24) {
        push('borde-lateral', el, `border-${side.toLowerCase()}: ${cs[`border${side}Width`]} ${cs[`border${side}Color`]}`);
      }
    }

    if (text && cs.textTransform === 'uppercase' && (parseFloat(cs.letterSpacing) || 0) >= 0.5 && parseFloat(cs.fontSize) <= 15) {
      const next = el.nextElementSibling;
      const isHeading = (n) => n && (/^H[1-4]$/.test(n.tagName) || (n.firstElementChild && /^H[1-4]$/.test(n.firstElementChild.tagName)));
      if (isHeading(next) || isHeading(el.parentElement && el.parentElement.nextElementSibling)) push('eyebrow', el, `mayúsculas con letter-spacing ${cs.letterSpacing} sobre un título`);
    }

    const props = cs.transitionProperty.split(',').map((s) => s.trim());
    const durs = cs.transitionDuration.split(',').map((s) => parseFloat(s));
    if (props.some((p, i) => p === 'all' && (durs[i % durs.length] || 0) > 0)) push('transition-all', el, `transition: all ${cs.transitionDuration}`);

    const label = (text || '').trim();
    const iconLike = el.matches('button, a, [role=button], [role=img], i, .icon, [class*="icon"], [aria-hidden="true"]');
    const emojiOnly = label && [...label].length <= 3 && [...label].some((ch) => /\p{Extended_Pictographic}/u.test(ch) && !['©', '®', '™'].includes(ch));
    if (emojiOnly || (iconLike && [...label].some((ch) => /\p{Extended_Pictographic}/u.test(ch) && !['©', '®', '™'].includes(ch)))) push('emoji-icono', el, `«${label.slice(0, 12)}»`);

    if (text && text.replace(/[\s\p{P}]/gu, '').length >= 2 && !el.closest('[aria-hidden="true"]') && !el.matches(':disabled') && !el.closest('[disabled]')) {
      const fg = rgba(cs.color);
      const bg = backgroundOf(el);
      if (fg && bg) {
        const alpha = fg[3] * parseFloat(cs.opacity);
        const fgMix = [fg[0] * alpha + bg[0] * (1 - alpha), fg[1] * alpha + bg[1] * (1 - alpha), fg[2] * alpha + bg[2] * (1 - alpha)];
        const size = parseFloat(cs.fontSize);
        const large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
        const need = large ? 3 : 4.5;
        const r = ratio(fgMix, bg);
        if (r < need) push('contraste', el, `${r.toFixed(2).replace('.', ',')}:1 (necesita ${String(need).replace('.', ',')}:1, ${Math.round(size)} px)`);
      }
    }
  }
  const shape = (el) => `${el.tagName}.${(typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '')}|${el.parentElement ? el.parentElement.tagName : ''}`;
  const count = {};
  for (const el of figures) count[shape(el)] = (count[shape(el)] || 0) + 1;
  for (const el of figures) {
    if (el.closest('td, th') || count[shape(el)] >= 2) push('cifras-tabulares', el, `«${ownText(el)}» sin font-variant-numeric: tabular-nums`);
  }
  return { hallazgos: out, omitidos, texto: document.body.innerText };
}

// ── Orquestación ─────────────────────────────────────────────────────────

export function loadPlaywright(explicit) {
  const tries = [];
  if (explicit) tries.push(() => createRequire(import.meta.url)(resolve(explicit)));
  const req = createRequire(join(process.cwd(), 'package.json'));
  for (const name of ['playwright', '@playwright/test', 'playwright-core']) tries.push(() => req(name));
  for (const t of tries) {
    try {
      const mod = t();
      if (mod && mod.chromium) return mod;
    } catch { /* siguiente */ }
  }
  return null;
}

// Se mide la pantalla quieta: recorre la página para que aparezca lo que entra al hacer scroll y
// espera a las fuentes y a que acaben las animaciones finitas (como mucho 5 s). Sin esto, la captura
// sale a mitad de una animación de carga y lo que empieza oculto no se mide.
export async function settle() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (document.fonts) await document.fonts.ready;
  const step = Math.max(window.innerHeight, 300);
  for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 40; y += step, i++) {
    window.scrollTo(0, y);
    await wait(100);
  }
  window.scrollTo(0, 0);
  const finite = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
  await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), wait(5000)]);
  await wait(150);
}

export async function launch(pw) {
  const attempts = [];
  if (process.env.CHROME_PATH) attempts.push(() => pw.chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true }));
  attempts.push(() => pw.chromium.launch({ channel: 'chrome', headless: true }));
  attempts.push(() => pw.chromium.launch({ headless: true }));
  let last;
  for (const a of attempts) {
    try { return await a(); } catch (e) { last = e; }
  }
  throw last;
}

const findingKey = (f) => `${f.regla}|${f.selector}${['estados-controles', 'accesibilidad'].includes(f.regla) ? `|${f.detalle}` : ''}`;

// Las áreas de pulsación (lib/medidas.mjs, UC-14801) entran en las reglas como antes: sin repetir
// elemento y con el mismo tope de 40 hallazgos por regla; los que pasan se cuentan en `omitidos`.
export const TAP_MIN = 44;
export function mergeTap(res, list, max = 40) {
  for (const f of list) {
    if (res.hallazgos.some((g) => g.regla === f.regla && g.selector === f.selector)) continue;
    if (res.hallazgos.filter((g) => g.regla === f.regla).length >= max) {
      res.omitidos[f.regla] = (res.omitidos[f.regla] || 0) + 1;
      continue;
    }
    res.hallazgos.push(f);
  }
  return res;
}

/** Las reglas de la pantalla a `w` px: las de la página y, si es táctil (≤ 480), las áreas de pulsación. */
async function rulesAt(page, w, states) {
  const res = await page.evaluate(inPage, { width: w, states });
  if (w <= 480) mergeTap(res, await page.evaluate(areasPulsacion, { width: w, min: TAP_MIN }));
  return res;
}

/** Por qué no hay sistema de diseño contra el que medir (readSystem devuelve null en los tres casos). */
function sinSistema(tokens) {
  if (tokens && !existsSync(tokens)) return `sistema sin medir: no existe ${tokens}`;
  if (tokens || TOKENS_PATHS.some((p) => existsSync(join(process.cwd(), p)))) return 'sistema sin medir: los tokens no se pueden leer como JSON';
  return 'sistema sin medir: el proyecto no tiene tokens (design-system.tokens.json) ni se pasó --tokens';
}

/** La línea de la salida de texto: cuántos valores de fuera y dónde está cada uno (los 5 primeros). */
export function systemLine(s) {
  if (!s.medido) return s.motivo;
  const parte = (lista, uno, varios) => {
    if (!lista) return `${varios} sin medir (los tokens no traen ${varios})`;
    const donde = lista.slice(0, 5).map((x) => `${x.valor} en ${x.selector}`).join('; ') + (lista.length > 5 ? `; y ${lista.length - 5} más` : '');
    return `${lista.length} ${lista.length === 1 ? uno : varios} fuera${lista.length ? ` (${donde})` : ''}`;
  };
  return ['sistema de diseño: ' + parte(s.colores_fuera, 'color', 'colores'), parte(s.fuentes_fuera, 'fuente', 'fuentes'),
    s.fuentes_sin_cargar.length ? `aviso, sin cargar: ${s.fuentes_sin_cargar.map((f) => f.valor).join(', ')}` : null,
    s.colores_sin_leer.length ? `aviso, colores sin leer: ${s.colores_sin_leer.map((c) => c.valor).join(', ')}` : null].filter(Boolean).join(' · ');
}

/** El detalle del desbordamiento: el documento que se desplaza o, si lo esconde, lo que se sale. */
export function overflowDetail(m, w, prefix = '') {
  if (m.scrollWidth > w) return `${prefix}el documento mide ${m.scrollWidth} px en una ventana de ${w}`;
  const quien = m.masAncho ? `${m.masAncho.selector} (${m.masAncho.ancho} px)` : 'un elemento';
  return `${prefix}${quien} se sale ${m.desbordePx} px de una ventana de ${w} y el documento lo esconde`;
}

export async function verify({ target, out, name = 'pantalla', widths = DEFAULT_WIDTHS, previous, sources = [], format = 'png', playwright, axe, brief, interactions, tokens }) {
  // UC-13404: las interacciones vienen dadas o del brief (sección «Interacciones»).
  const briefText = brief && existsSync(brief) ? readFileSync(brief, 'utf8') : '';
  interactions = interactions ?? briefInteractions(briefText);
  let signals = null;
  const started = Date.now();
  const pw = loadPlaywright(playwright);
  if (!pw) {
    const err = new Error('El proyecto no tiene Playwright (playwright o @playwright/test). verify no instala nada: '
      + 'sin capturas ni reglas, el revisor trabaja solo sobre el código.');
    err.code = 'NO_PLAYWRIGHT';
    throw err;
  }
  const isUrl = /^https?:\/\//.test(target);
  const file = isUrl ? null : resolve(target);
  if (file && !existsSync(file)) throw new Error(`No existe ${target}`);
  const url = isUrl ? target : pathToFileURL(file).href;
  const sourceLines = file ? readFileSync(file, 'utf8').split('\n') : null;
  mkdirSync(out, { recursive: true });

  const browser = await launch(pw);
  const report = { version: 1, objetivo: target, fecha: new Date().toISOString(), anchos_usados: [...widths], anchos: {}, capturas: {}, hallazgos: [] };
  const jpeg = format === 'jpeg' || format === 'jpg';
  const add = (list, w) => {
    // Una regla en el mismo elemento se cuenta una vez, aunque aparezca en varios anchos.
    for (const f of list) {
      const seen = report.hallazgos.find((g) => findingKey(g) === findingKey(f));
      if (seen) seen.anchos = [...new Set([...(seen.anchos || [seen.ancho]), w])];
      else report.hallazgos.push(f);
    }
  };
  // Accesibilidad (UC-13403): axe-core del proyecto a 1440 y 390; sin él, «accesibilidad sin medir».
  const axeTool = axe === false ? null : loadAxe(axe || undefined);
  const axeAt = axeTool ? axeWidths(widths) : [];
  const axeByWidth = {};
  let axeError = null;
  const sistema = leerSistema(readSystem(process.cwd(), tokens));
  const pintado = [];
  let sistemaError = null;
  try {
    for (const [i, w] of widths.entries()) {
      // Por debajo de 480 px, un móvil táctil: pointer coarse y la etiqueta viewport de la página.
      const touch = w <= 480 ? { isMobile: true, hasTouch: true } : {};
      const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, ...touch });
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.evaluate(settle);
      const medidas = await page.evaluate(measure, w);
      report.anchos[w] = medidas;
      if (medidas.desborda) {
        report.hallazgos.push({ regla: 'desbordamiento', selector: 'html', ancho: w, detalle: overflowDetail(medidas, w), sobresalen: medidas.sobresalen });
      }
      // Las reglas, antes de la captura: tras una captura de página completa el navegador deja de
      // emular el táctil (pointer: coarse) y un botón que crece en táctil se mediría pequeño.
      const res = await rulesAt(page, w, i === 0);
      // Las marcas de «Lo que se rehúsa» (UC-14102), una vez por pantalla, en el primer ancho.
      if (i === 0) signals = await page.evaluate(collectSignals).catch(() => null);
      // Lo pintado frente al sistema de diseño (UC-16802), en todos los anchos.
      if (sistema && !sistemaError) {
        try { pintado.push({ ancho: w, ...await page.evaluate(recogerPintado, { funciones: sistema.funciones }) }); } catch (e) {
          sistemaError = `sistema sin medir: falló a ${w} px (${String(e.message || e).split('\n')[0].slice(0, 160)})`;
        }
      }
      // La accesibilidad, también antes de la captura (táctil aún emulado). axe no cambia lo que se ve.
      let axeFindings = [];
      if (axeAt.includes(w) && !axeError) {
        try {
          const fallos = await runAxe(page, axeTool.path);
          axeByWidth[w] = fallos;
          axeFindings = fallos.filter((f) => AXE_SERIOUS.includes(f.impacto)).flatMap((f) => f.elementos.map((selector) => ({
            regla: 'accesibilidad', selector, detalle: `${f.regla} (${f.impacto}): ${f.ayuda}`, ancho: w,
          })));
        } catch (e) {
          axeError = `accesibilidad sin medir: axe-core falló a ${w} px (${String(e.message || e).split('\n')[0].slice(0, 160)})`;
        }
      }
      const shot = `${name}-${w}.${jpeg ? 'jpg' : 'png'}`;
      await page.screenshot({ path: join(out, shot), fullPage: true, ...(jpeg ? { type: 'jpeg', quality: 75 } : {}) });
      report.capturas[w] = shot;
      add(res.hallazgos, w);
      add(axeFindings, w);
      report.numeros = [...new Set([...(report.numeros || []), ...numbersIn(res.texto)])];
      for (const [regla, n] of Object.entries(res.omitidos)) report.omitidos = { ...report.omitidos, [regla]: Math.max(n, report.omitidos?.[regla] || 0) };
      await page.close();
    }
    if (axeError) {
      // Si axe falla en un ancho, no se queda medio medido: fuera sus hallazgos y «sin medir».
      report.hallazgos = report.hallazgos.filter((f) => f.regla !== 'accesibilidad');
      report.accesibilidad = { medida: false, motivo: axeError };
    } else if (axeTool) {
      report.accesibilidad = { medida: true, herramienta: `axe-core ${axeTool.version}`.trim(), anchos: axeAt, fallos: mergeAxe(axeByWidth) };
    } else {
      report.accesibilidad = {
        medida: false,
        motivo: axe === false ? 'accesibilidad sin medir: se pidió --no-axe'
          : typeof axe === 'string' && axe ? `accesibilidad sin medir: no está axe-core en ${axe}` : AXE_UNMEASURED,
      };
    }
    // Movimiento: la misma página cargada con prefers-reduced-motion: reduce, recién cargada.
    const still = await browser.newPage({ viewport: { width: widths[0], height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await still.goto(url, { waitUntil: 'load', timeout: 60000 });
    add((await still.evaluate(inPage, { width: widths[0], motion: true })).hallazgos, widths[0]);
    await still.close();
    // Zoom al 200 % (UC-13401): como el navegador, la ventana del ancho mayor queda en la mitad de
    // píxeles CSS con el doble de densidad. Solo desde 768 px: por debajo ya lo cubre el ancho estrecho,
    // y el informe dice que se omitió.
    const zoomBase = Math.max(...widths);
    if (zoomBase >= 768) {
      const zw = Math.round(zoomBase / ZOOM);
      const zoomed = await browser.newPage({ viewport: { width: zw, height: Math.round(900 / ZOOM) }, deviceScaleFactor: ZOOM });
      await zoomed.goto(url, { waitUntil: 'load', timeout: 60000 });
      await zoomed.evaluate(settle);
      const zm = await zoomed.evaluate(measure, zw);
      const zshot = `${name}-${zoomBase}-zoom200.${jpeg ? 'jpg' : 'png'}`;
      await zoomed.screenshot({ path: join(out, zshot), fullPage: true, ...(jpeg ? { type: 'jpeg', quality: 75 } : {}) });
      await zoomed.close();
      report.zoom = { porcentaje: ZOOM * 100, ancho: zoomBase, captura: zshot, ...zoomOnly(report.anchos[zoomBase], zm) };
    } else {
      report.zoom = { porcentaje: ZOOM * 100, omitido: `ningún ancho de 768 px o más (el mayor es ${zoomBase})` };
    }
    // Peor caso (UC-13402): textos al doble y listas por tres, al ancho de escritorio y al más
    // estrecho. Lo que solo entonces desborda, sobresale o se corta va aparte, en `peor_caso`: es un
    // aviso y no entra en los hallazgos ni en el veredicto.
    report.peor_caso = { anchos: worstCaseWidths(widths), textos: {}, listas: {} };
    for (const w of report.peor_caso.anchos) {
      for (const kind of ['textos', 'listas']) {
        const touch = w <= 480 ? { isMobile: true, hasTouch: true } : {};
        const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, ...touch });
        await page.goto(url, { waitUntil: 'load', timeout: 60000 });
        await page.evaluate(settle);
        const tocados = await page.evaluate(stress, kind);
        const m = await page.evaluate(measure, w);
        await page.close();
        report.peor_caso[kind][w] = { tocados, ...newIn(report.anchos[w], m) };
      }
    }
    // Interacciones del brief (UC-13404): a los anchos del revisor (1440 y 390), la pantalla después
    // de cada interacción, con sus reglas. Lo que solo aparece entonces es un hallazgo de la pantalla,
    // marcado con la interacción. El elemento se busca en cada ancho (un menú de móvil no está a
    // 1440): se mide donde se ve, y la interacción es «no encontrada», sin captura, solo si no se ve
    // en ninguno. Si la interacción lleva a otra página, ese ancho no se mide.
    if (interactions.length) {
      const baseKeys = new Set(report.hallazgos.map(findingKey));
      const seen = new Map();
      const docOf = (u) => { try { const x = new URL(u); x.hash = ''; return x.href; } catch { return u; } };
      report.interacciones = [];
      for (const x of interactions.slice(0, MAX_INTERACTIONS)) {
        const item = { id: x.id, nombre: x.nombre, accion: x.accion, selector: x.selector, encontrada: true, capturas: {}, hallazgos_nuevos: 0 };
        const sinMedir = {};
        for (const w of axeWidths(widths)) {
          const touch = w <= 480 ? { isMobile: true, hasTouch: true } : {};
          const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, ...touch });
          await page.goto(url, { waitUntil: 'load', timeout: 60000 });
          await page.evaluate(settle);
          const handle = x.selector ? await page.$(x.selector).catch(() => null) : null;
          // Un elemento oculto a este ancho cuenta como no encontrado aquí.
          const visible = handle ? await handle.isVisible().catch(() => false) : false;
          let done = false;
          if (visible) {
            try {
              if (x.accion === 'clic') await handle.click({ timeout: 3000 });
              else if (x.accion === 'encima') await handle.hover({ timeout: 3000 });
              else await handle.focus();
              done = true;
            } catch { /* no se pudo: se trata como no encontrada a este ancho */ }
          }
          if (!done) {
            await page.close();
            sinMedir[w] = 'interacción no encontrada';
            continue;
          }
          // Sin recorrer la página (cerraría un menú abierto): solo se espera a las animaciones finitas.
          await page.waitForLoadState('load').catch(() => {});
          await page.evaluate(async () => {
            const fin = document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
            await Promise.race([Promise.all(fin.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))]);
            await new Promise((r) => setTimeout(r, 150));
          }).catch(() => {});
          if (docOf(page.url()) !== docOf(url)) {
            await page.close();
            sinMedir[w] = 'la interacción lleva a otra página';
            continue;
          }
          const m = await page.evaluate(measure, w);
          const res = await rulesAt(page, w, false);
          const shot = `${name}-${w}-${x.id.toLowerCase().replace('-', '')}.${jpeg ? 'jpg' : 'png'}`;
          await page.screenshot({ path: join(out, shot), fullPage: true, ...(jpeg ? { type: 'jpeg', quality: 75 } : {}) });
          await page.close();
          item.capturas[w] = shot;
          const found = [
            ...(m.desborda && !report.anchos[w]?.desborda
              ? [{ regla: 'desbordamiento', selector: 'html', ancho: w, detalle: overflowDetail(m, w, `tras «${x.nombre}» `), sobresalen: m.sobresalen }]
              : []),
            ...res.hallazgos.filter((f) => !baseKeys.has(findingKey(f))),
          ];
          for (const f of found) {
            const key = `${findingKey(f)}|${x.id}`;
            if (seen.has(key)) { const g = seen.get(key); g.anchos = [...new Set([...(g.anchos || [g.ancho]), w])]; continue; }
            const g = { ...f, interaccion: x.id };
            seen.set(key, g);
            report.hallazgos.push(g);
            item.hallazgos_nuevos++;
          }
        }
        if (!Object.keys(item.capturas).length) {
          // Sin ningún ancho medido no hay captura ni hallazgos de esta interacción.
          const motivos = Object.values(sinMedir);
          Object.assign(item, { encontrada: false, motivo: motivos.find((mo) => mo !== 'interacción no encontrada') || 'interacción no encontrada' });
        } else if (Object.keys(sinMedir).length) {
          item.sin_medir = Object.fromEntries(Object.entries(sinMedir).map(([w, mo]) => [Number(w), mo]));
        }
        report.interacciones.push(item);
      }
    }
  } finally {
    await browser.close();
  }
  for (const f of report.hallazgos) {
    if (sourceLines && f.regla !== 'desbordamiento') f.linea = findSourceLine(sourceLines, f);
  }
  // Marcas de «Lo que se rehúsa» (UC-14102): las de las señales y las de las reglas que ya se miden.
  // Las que pide el brief o el sistema de diseño van aparte y no cuentan; con 3 o más, aviso.
  report.marcas = countMarks({
    marks: [...detectMarks(signals), ...marksFromFindings(report.hallazgos)],
    requested: requestedMarks(briefText),
    system: sistema,
  });
  if (!signals) report.marcas.sin_senales = 'no se pudieron leer las señales de la página: solo cuentan las reglas medidas';
  if (tokens && !existsSync(tokens)) report.marcas.tokens_no_encontrados = `no existe ${tokens}: no se miró el sistema de diseño`;
  // Si un ancho falla no se queda medio medido, como con axe.
  const motivo = sistemaError || (sistema ? null : sinSistema(tokens));
  report.sistema = motivo ? { medido: false, motivo } : medirSistema(pintado, sistema);
  // La ruta, desde la raíz del proyecto: el informe se versiona con la pantalla.
  if (report.sistema.tokens) {
    const desdeRaiz = relative(process.cwd(), resolve(report.sistema.tokens));
    report.sistema.tokens = desdeRaiz.startsWith('..') ? report.sistema.tokens : desdeRaiz;
  }
  if (previous) {
    const prev = JSON.parse(readFileSync(previous, 'utf8'));
    const sourcesText = sources.filter((s) => existsSync(s)).map((s) => readFileSync(s, 'utf8')).join('\n');
    report.dato_sin_fuente = numbersWithoutSource(prev.numeros || [], report.numeros || [], sourcesText);
  } else if (sources.length) {
    // Primera pasada (UC-16802): no hay «antes», así que se mira toda la pantalla. Sin ninguna fuente que
    // leer, todas las cifras saldrían sin fuente y no sería verdad.
    const hay = sources.filter((s) => existsSync(s));
    if (hay.length) report.dato_sin_fuente = numbersWithoutSource([], report.numeros || [], hay.map((s) => readFileSync(s, 'utf8')).join('\n'));
    else report.dato_sin_fuente_motivo = `dato-sin-fuente sin medir: no existe ninguna de las fuentes (${sources.join(', ')})`;
  }
  report.resumen = {
    desborda: Object.fromEntries(Object.entries(report.anchos).map(([w, m]) => [w, m.desborda])),
    por_regla: Object.fromEntries(RULES.map((r) => [r, report.hallazgos.filter((f) => f.regla === r).length])),
    por_ancho: findingsByWidth(report.hallazgos, widths),
    accesibilidad: report.accesibilidad?.medida
      ? Object.fromEntries(['critical', 'serious', 'moderate', 'minor'].map((imp) => [imp, report.accesibilidad.fallos.filter((f) => f.impacto === imp).length]))
      : 'sin medir',
    peor_caso: Object.fromEntries(['textos', 'listas'].map((k) => [k,
      Object.entries(report.peor_caso?.[k] || {}).filter(([, d]) => hasNew(d)).map(([w]) => Number(w))])),
    omitidos: report.omitidos,
    dato_sin_fuente: report.dato_sin_fuente ? report.dato_sin_fuente.length : undefined,
    marcas: report.marcas.total,
    sistema: report.sistema.medido
      ? { colores_fuera: report.sistema.colores_fuera?.length ?? 'sin medir', fuentes_fuera: report.sistema.fuentes_fuera?.length ?? 'sin medir' }
      : 'sin medir',
  };
  report.duracion_ms = Date.now() - started;
  writeFileSync(join(out, `${name}-verify.json`), JSON.stringify(report, null, 2));
  return report;
}

function parseArgs(argv) {
  const args = { widths: DEFAULT_WIDTHS, sources: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--out') args.out = next();
    else if (a === '--name') args.name = next();
    else if (a === '--widths') args.widths = next().split(',').map(Number);
    else if (a === '--previous') args.previous = next();
    else if (a === '--sources') args.sources = next().split(',').filter(Boolean);
    else if (a === '--format') args.format = next();
    else if (a === '--playwright') args.playwright = next();
    else if (a === '--axe') args.axe = next();
    else if (a === '--no-axe') args.axe = false;
    else if (a === '--brief') args.brief = next();
    else if (a === '--tokens') args.tokens = next();
    else rest.push(a);
  }
  args.target = rest[0];
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.target || !args.out) {
    console.error('Uso: node verify.mjs <fichero.html | URL> --out <dir> [--name pantalla] [--widths 1440,1024,768,390,320] [--previous verify.json] [--sources brief.md,prd.md] [--format png|jpeg] [--brief brief.md] [--tokens design-system.tokens.json]');
    process.exit(1);
  }
  if (!isAbsolute(args.out)) args.out = resolve(args.out);
  // Flutter (UC-9104): el destino es la prueba de captura de la pantalla.
  if (args.target.endsWith('.dart')) {
    const { verifyFlutter, printReport } = await import('./verify-flutter.mjs');
    try {
      const r = await verifyFlutter(args);
      printReport(r, args.target, args.out, args.name || Object.values(r.capturas)[0]?.replace(/-\d+\.png$/, '') || 'pantalla');
    } catch (e) {
      console.error(`verify: ${e.message}`);
      process.exit(e.code === 'NO_FLUTTER' ? 2 : 1);
    }
    return;
  }
  try {
    const r = await verify(args);
    const lines = [`verify · ${args.target} · ${(r.duracion_ms / 1000).toFixed(1)} s`];
    for (const [w, m] of Object.entries(r.anchos)) lines.push(`  ${w} px: scrollWidth ${m.scrollWidth}${m.desborda ? ` DESBORDA (${m.sobresalen.length} elementos sobresalen)` : ''}`);
    for (const [regla, n] of Object.entries(r.resumen.por_regla)) if (n) lines.push(`  ${regla}: ${n}${r.omitidos?.[regla] ? ` (y ${r.omitidos[regla]} más sin listar)` : ''}`);
    const describe = (d) => [d.desbordamiento ? `desborda (${d.scrollWidth} px en ${d.viewport})` : null,
      d.sobresalen?.length ? `${d.sobresalen.length} elementos sobresalen` : null,
      d.texto_cortado?.length ? `${d.texto_cortado.length} textos cortados` : null].filter(Boolean).join(' · ') || 'nada nuevo';
    if (r.zoom?.omitido) lines.push(`  zoom 200 %: omitido, ${r.zoom.omitido}`);
    else if (r.zoom) lines.push(`  zoom 200 % a ${r.zoom.ancho} px (solo con zoom): ${describe(r.zoom)}`);
    let worst = 0;
    for (const kind of ['textos', 'listas']) {
      for (const [w, d] of Object.entries(r.peor_caso?.[kind] || {})) {
        if (hasNew(d)) { worst++; lines.push(`  peor caso, ${kind === 'textos' ? 'textos al doble' : 'listas por tres'} a ${w} px (aviso): ${describe(d)}`); }
      }
    }
    if (r.peor_caso && !worst) lines.push(`  peor caso a ${r.peor_caso.anchos.join(' y ')} px: nada nuevo`);
    for (const x of r.interacciones || []) {
      const fuera = Object.entries(x.sin_medir || {}).map(([w, mo]) => ` (a ${w} px: ${mo})`).join('');
      lines.push(`  interacción ${x.id} «${x.nombre}» (${x.accion} en ${x.selector}): ${x.encontrada ? `${x.hallazgos_nuevos} hallazgos nuevos · ${Object.values(x.capturas).join(', ')}${fuera}` : x.motivo}`);
    }
    if (r.accesibilidad?.medida) {
      const graves = r.accesibilidad.fallos.filter((f) => AXE_SERIOUS.includes(f.impacto));
      lines.push(`  accesibilidad (${r.accesibilidad.herramienta} a ${r.accesibilidad.anchos.join(' y ')} px): ${r.accesibilidad.fallos.length} reglas con fallos, ${graves.length} graves o críticas${graves.length ? ` (${graves.map((f) => f.regla).join(', ')})` : ''}`);
    } else if (r.accesibilidad) lines.push(`  ${r.accesibilidad.motivo}`);
    // El recuento va delante: con solo las cifras, «0» podría ser una cifra sin fuente.
    if (r.dato_sin_fuente) lines.push(`  dato-sin-fuente: ${r.dato_sin_fuente.length}${r.dato_sin_fuente.length ? ` (${r.dato_sin_fuente.join(', ')})` : ''}`);
    else if (r.dato_sin_fuente_motivo) lines.push(`  ${r.dato_sin_fuente_motivo}`);
    lines.push(`  ${systemLine(r.sistema)}`);
    const mk = r.marcas;
    lines.push(`  marcas de «Lo que se rehúsa»: ${mk.total}${mk.lista.length ? ` (${mk.lista.map((m) => `${m.id}: ${m.detalle}`).join('; ')})` : ''}`);
    if (mk.aviso) lines.push(`  aviso: ${mk.aviso}`);
    for (const nota of [mk.sin_senales, mk.tokens_no_encontrados].filter(Boolean)) lines.push(`  marcas: ${nota}`);
    for (const p of mk.pedidas) lines.push(`  ${p.id} ${p.motivo} (${p.fuente}: «${p.frase}»), no cuenta`);
    lines.push(`  informe: ${join(args.out, `${args.name || 'pantalla'}-verify.json`)}`);
    console.log(lines.join('\n'));
  } catch (e) {
    console.error(`verify: ${e.message}`);
    process.exit(e.code === 'NO_PLAYWRIGHT' ? 2 : 1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
