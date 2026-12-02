// /design-review: las marcas de «Lo que se rehúsa» que se miden en una pantalla (UC-14102).
//
// verify.mjs recoge las señales de la página con collectSignals (dentro del navegador) y este
// módulo las convierte en marcas con el identificador de reference/defaults.md (R-01…). Las reglas
// que verify ya mide (eyebrow, texto con degradado…) cuentan como su marca. Una marca que pide el
// brief (sección «Marcas pedidas») o el sistema de diseño del producto (sus tokens) no cuenta y se
// lista como «pedida por el brief». Con 3 marcas o más, la pantalla lleva el aviso de plantilla.
// Las marcas no cambian el veredicto: son un aviso para quien diseña y para el revisor.
//
// Sin dependencias: solo Node.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TEMPLATE_THRESHOLD = 3;
export const REQUESTED = 'pedida por el brief';

/** Reglas de verify.mjs que son una entrada de «Lo que se rehúsa». */
export const RULE_MARKS = {
  eyebrow: 'R-09',
  'texto-degradado': 'R-17',
  'borde-lateral': 'R-19',
  'emoji-icono': 'R-22',
  'transition-all': 'R-29',
  'movimiento-reducido': 'R-32',
};

/** Entradas sin detector: las mira el revisor en la captura (criterio 3 de la rúbrica). */
export const NO_DETECTOR = ['R-05', 'R-13', 'R-15', 'R-21', 'R-31'];

/** Dónde buscan el sistema de diseño los ganchos del engine (lib/design-gaps.mjs), en el mismo orden. */
export const TOKENS_PATHS = [
  'doc/design/design-system.tokens.json',
  'src/styles/tokens/design-system.tokens.json',
  'apps/web/src/styles/tokens/design-system.tokens.json',
  'web/src/styles/tokens/design-system.tokens.json',
  'packages/tokens/dist/design-system.tokens.json',
  'design-system.tokens.json',
];

const DEFAULTS = fileURLToPath(new URL('../reference/defaults.md', import.meta.url));

/** {R-NN: texto de la entrada} de la lista «Lo que se rehúsa». */
export function readEntries(md = existsSync(DEFAULTS) ? readFileSync(DEFAULTS, 'utf8') : '') {
  const out = {};
  for (const line of String(md).split('\n')) {
    const m = line.match(/^\|\s*(R-\d{2})\s*\|\s*(.+?)\s*\|\s*\d{4}-\d{2}-\d{2}\s*\|/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

// ── Color ──────────────────────────────────────────────────────────────

export function parseHex(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** [tono 0-360, saturación 0-1, luminosidad 0-1]. */
export function hsl([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

const relLum = ([r, g, b]) => {
  const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

const CREMA = parseHex('#F4F1EA');
const TERRACOTA = parseHex('#D97757');
const ARTESANA = ['#b08947', '#b6553a', '#9a2436', '#9c6e2a', '#bc7c3a', '#7d5621'].map(parseHex);

/** Papel cálido: crema, hueso o tiza (R-01, R-03, R-06). */
export function isCream(c) {
  const [h, s, l] = hsl(c);
  return dist(c, CREMA) < 22 || (h >= 25 && h <= 55 && s >= 0.12 && l >= 0.85 && l < 0.98);
}
const isNearBlack = (c) => relLum(c) < 0.02;
const isAcid = (c) => { const [h, s, l] = hsl(c); return h >= 65 && h <= 110 && s > 0.6 && l >= 0.4 && l <= 0.75; };
const isVermilion = (c) => { const [h, s, l] = hsl(c); return (h <= 20 || h >= 350) && s > 0.7 && l >= 0.45 && l <= 0.65; };
const isBlueViolet = (c) => { const [h, s] = hsl(c); return h >= 220 && h <= 300 && s > 0.35; };
const isViolet = (c) => { const [h, s] = hsl(c); return h >= 250 && h <= 300 && s > 0.35; };

// ── Lo que se recoge dentro de la página (autocontenido) ────────────────

/**
 * Señales de la pantalla para las marcas. Se ejecuta con page.evaluate: no puede usar nada de fuera.
 */
export function collectSignals() {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
  };
  const ctx = document.createElement('canvas').getContext('2d');
  // Color en [r, g, b]; con `solid`, un color casi transparente no cuenta.
  const rgb = (color, solid = true) => {
    if (!color || color === 'transparent') return null;
    ctx.fillStyle = '#000';
    ctx.fillStyle = color;
    const v = ctx.fillStyle;
    if (v.startsWith('#')) { const n = parseInt(v.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    const m = v.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(parseFloat);
    if (solid && p.length > 3 && p[3] < 0.5) return null;
    return [p[0], p[1], p[2]];
  };
  const colorsIn = (s, solid) => (String(s).match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}\b/gi) || []).map((c) => rgb(c, solid)).filter(Boolean);
  const family = (el) => getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
  const isMono = (f) => f === 'monospace' || /mono|code|courier|consolas|menlo/.test(f);
  const inCode = (el) => !!el.closest('code, pre, kbd, samp, var, tt');
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const cls = (el) => (typeof el.className === 'string' ? el.className : '');
  const all = [...document.body.querySelectorAll('*')].filter(visible);
  const textEls = all.filter((el) => own(el).length > 0);
  const vw = innerWidth;
  const vh = innerHeight;

  // Fondo de la página: el del body o el del html; si los dos son transparentes, el de lo que la llena.
  let fondo = rgb(getComputedStyle(document.body).backgroundColor) || rgb(getComputedStyle(document.documentElement).backgroundColor);
  if (!fondo) {
    const big = all.find((el) => { const r = el.getBoundingClientRect(); return r.width >= vw * 0.9 && r.height >= vh * 0.5 && rgb(getComputedStyle(el).backgroundColor); });
    fondo = big ? rgb(getComputedStyle(big).backgroundColor) : [255, 255, 255];
  }

  // Acentos: el fondo de botones y enlaces con fondo, y el color de enlaces, títulos y botones.
  const acentos = [];
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (el.matches('button, [role="button"], input[type="submit"], input[type="button"], a')) {
      const bg = rgb(cs.backgroundColor);
      if (bg) acentos.push(bg);
    }
    if (el.matches('a, h1, h2, h3, button') && own(el)) {
      const c = rgb(cs.color);
      if (c) acentos.push(c);
    }
  }

  const degradados = [];
  for (const el of all) {
    const bi = getComputedStyle(el).backgroundImage;
    if (!bi || !/gradient\(/.test(bi)) continue;
    const stops = colorsIn(bi, false);
    if (stops.length >= 2) degradados.push(stops);
    if (degradados.length >= 40) break;
  }

  const titulos = [...new Set([...document.querySelectorAll('h1, h2, h3')].filter(visible).map(family))];
  const familias = [...new Set(textEls.filter((el) => !inCode(el) && !isMono(family(el))).map(family))];
  const monoTitulos = [...document.querySelectorAll('h1, h2, h3, h4')].filter((el) => visible(el) && isMono(family(el))).length;
  const monoOtros = textEls.filter((el) => el.matches('button, a, label, p, li') && !inCode(el)
    && !el.closest('td, th, time, data, output') && isMono(family(el))).length;

  // Una palabra del titular con otra cursiva, peso, familia o un color con tono (un contador gris no
  // es un acento).
  const chroma = (c) => (c ? Math.max(...c) - Math.min(...c) : 0);
  const acentoTitular = [];
  for (const h of document.querySelectorAll('h1, h2')) {
    if (!visible(h)) continue;
    const hs = getComputedStyle(h);
    const words = h.textContent.trim().split(/\s+/).length;
    for (const c of h.querySelectorAll('em, i, strong, b, span, mark')) {
      const t = c.textContent.trim();
      if (!t || !/\p{L}/u.test(t) || !visible(c)) continue;
      const n = t.split(/\s+/).length;
      if (n > 3 || n >= words) continue;
      const cs = getComputedStyle(c);
      if ((cs.fontStyle === 'italic' && hs.fontStyle !== 'italic') || (cs.color !== hs.color && chroma(rgb(cs.color)) > 60)
        || Number(cs.fontWeight) - Number(hs.fontWeight) >= 200 || family(c) !== family(h)) {
        acentoTitular.push(t.slice(0, 40));
        break;
      }
    }
  }

  // Rotulador amarillo detrás de palabras sueltas.
  const isYellow = ([r, g, b]) => r > 200 && g > 180 && b < 140 && r - b > 90;
  const rotulador = all.filter((el) => {
    if (!el.matches('mark, span, em, strong, b, i, u')) return false;
    const cs = getComputedStyle(el);
    const bg = rgb(cs.backgroundColor);
    return (bg && isYellow(bg)) || (/gradient\(/.test(cs.backgroundImage) && colorsIn(cs.backgroundImage, false).some(isYellow));
  }).length;

  // Tarjetas iguales: 3 o más hermanas con la misma etiqueta y clase, cada una con un icono que se ve
  // (de 64 px o menos; una cursiva con texto no es un icono), un título y un texto, y al menos dos en la
  // misma fila. Las secciones y bandas de la página no son tarjetas.
  const iconIn = (k) => [...k.querySelectorAll('svg, img, i, [class*="icon"]')].some((ic) => {
    if (!visible(ic)) return false;
    const r = ic.getBoundingClientRect();
    if (r.width > 64 || r.height > 64) return false;
    return !(ic.tagName === 'I' && ic.textContent.trim() && !/icon|fa-|material|bi-|ph-/.test(cls(ic)));
  });
  const visibleIn = (k, sel) => [...k.querySelectorAll(sel)].some(visible);
  let tarjetas = 0;
  for (const parent of all) {
    const kids = [...parent.children].filter((k) => visible(k) && !/^(SECTION|HEADER|FOOTER|MAIN|NAV|ASIDE)$/.test(k.tagName));
    if (kids.length < 3) continue;
    const groups = {};
    for (const k of kids) {
      if (!(iconIn(k) && visibleIn(k, 'h2, h3, h4, h5, strong') && visibleIn(k, 'p'))) continue;
      (groups[`${k.tagName}|${cls(k)}`] = groups[`${k.tagName}|${cls(k)}`] || []).push(k);
    }
    for (const g of Object.values(groups)) {
      if (g.length < 3) continue;
      const rows = {};
      for (const k of g) { const t = Math.round(k.getBoundingClientRect().top / 8); rows[t] = (rows[t] || 0) + 1; }
      if (Math.max(...Object.values(rows)) >= 2) tarjetas = Math.max(tarjetas, g.length);
    }
  }

  const numeracion = textEls.filter((el) => /^0[1-9][.)]?$/.test(own(el))).length;

  // Sombras: cuántos elementos la llevan, si es la misma en todos, si es gris y si alguna es dura.
  const shadowed = all.filter((el) => { const s = getComputedStyle(el).boxShadow; return s && s !== 'none'; });
  const layers = (el) => getComputedStyle(el).boxShadow.split(/,(?![^(]*\))/);
  // Sombra dura: sin desenfoque, desplazada 2 px o más y con un color que se ve (una línea de 1 px o
  // una capa casi transparente de una sombra suave no lo son).
  let sombraDura = 0;
  for (const el of shadowed) {
    for (const layer of layers(el)) {
      if (/inset/.test(layer)) continue;
      const color = (layer.match(/rgba?\([^)]*\)/) || [''])[0];
      const parts = color.match(/[\d.]+/g) || [];
      const alpha = /^rgba/.test(color) && parts.length > 3 ? Number(parts[3]) : 1;
      const nums = (layer.replace(/rgba?\([^)]*\)/, '').match(/-?\d+(\.\d+)?px/g) || []).map(parseFloat);
      if (nums.length >= 3 && nums[2] === 0 && Math.max(Math.abs(nums[0]), Math.abs(nums[1])) >= 2 && alpha >= 0.5) { sombraDura++; break; }
    }
  }
  const sombras = {
    elementos: shadowed.length,
    valores: new Set(shadowed.map((el) => getComputedStyle(el).boxShadow)).size,
    radios: new Set(shadowed.map((el) => getComputedStyle(el).borderRadius)).size,
    gris: shadowed.length > 0 && shadowed.every((el) => colorsIn(getComputedStyle(el).boxShadow, false)
      .every(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) < 20)),
  };

  const vidrio = all.filter((el) => { const cs = getComputedStyle(el); return /blur\(/.test(cs.backdropFilter || cs.webkitBackdropFilter || ''); }).length;

  const texto = document.body.innerText || '';
  const inventado = [...new Set((texto.match(/\bAcme\b|\bJohn Doe\b|\bJane Doe\b|lorem ipsum|\b99[.,]99\s?%/gi) || []).map((s) => s.toLowerCase()))];
  const flechas = all.filter((el) => el.matches('a, button, [role="button"]') && /(→|->|➜|➔)\s*$/.test(el.textContent.trim())).length;

  // Metadatos con dos o más puntos medios en una misma línea corta.
  const dots = (el) => (el.textContent.match(/\s·\s/g) || []).length;
  const conPuntos = all.filter((el) => dots(el) >= 2 && el.textContent.length < 160);
  const puntos = conPuntos.filter((el) => !conPuntos.some((o) => o !== el && el.contains(o)));
  const rayas = all.filter((el) => el.matches('h1, h2, h3, h4, h5, h6, button, a, label, [role="button"]') && el.textContent.includes('—')).length;
  const vagos = [...new Set(all.filter((el) => el.matches('button, [role="button"], input[type="submit"]'))
    .map((el) => (el.value || el.textContent || '').trim()).filter((t) => /^(enviar|continuar|submit|continue)$/i.test(t)))];

  const animaciones = {};
  for (const el of all) {
    if (!el.matches('section, article, header, footer, main > *')) continue;
    const n = getComputedStyle(el).animationName;
    if (n && n !== 'none') animaciones[n] = (animaciones[n] || 0) + 1;
  }
  let escala0 = false;
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    // También los @keyframes dentro de un @media o un @supports.
    const scan = (list) => {
      for (const r of list) {
        if (r.type === CSSRule.KEYFRAMES_RULE) { if (/scale\(\s*0\s*[,)]/.test(r.cssText)) escala0 = true; } else if (r.cssRules) scan(r.cssRules);
      }
    };
    scan(rules);
  }

  return {
    fondo, acentos, degradados, fuentes: { titulos, familias }, mono: { titulos: monoTitulos, otros: monoOtros },
    acentoTitular, rotulador, tarjetas, numeracion, sombras, sombraDura, vidrio, inventado, flechas,
    puntos: puntos.length, puntosEjemplo: puntos.slice(0, 2).map((el) => el.textContent.trim().slice(0, 60)),
    rayas, vagos, mismaEntrada: Math.max(0, ...Object.values(animaciones)), escala0,
  };
}

// ── De las señales a las marcas ─────────────────────────────────────────

/** «1 enlace», «3 enlaces». */
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const PLAIN_FONTS = ['inter', 'roboto', 'arial', 'space grotesk'];
const FAVORITE_SERIFS = ['fraunces', 'instrument serif'];

/**
 * Marcas que dejan las señales: [{id, detalle, familia?, colores?}]. `familia` y `colores` sirven
 * para ver si las pide el sistema de diseño.
 */
export function detectMarks(s) {
  if (!s) return [];
  const out = [];
  const add = (id, detalle, extra = {}) => out.push({ id, detalle, ...extra });
  const fondo = s.fondo || [255, 255, 255];
  const acentos = s.acentos || [];
  const terracota = acentos.find((c) => dist(c, TERRACOTA) < 45);
  if (isCream(fondo) && terracota) add('R-01', `fondo ${toHex(fondo)} con acento ${toHex(terracota)}`, { colores: [fondo, terracota] });
  // R-02: el acento ácido o bermellón es el único color con tono y se repite (un botón rojo de borrar
  // en modo oscuro no es la paleta).
  const conTono = acentos.filter((c) => { const [, sat, l] = hsl(c); return sat > 0.45 && l > 0.25 && l < 0.8; });
  const acido = conTono.find((c) => isAcid(c) || isVermilion(c));
  const unico = acido && conTono.every((c) => dist(c, acido) < 40) && conTono.length >= 2;
  if (isNearBlack(fondo) && unico) add('R-02', `fondo ${toHex(fondo)} con un único acento ${toHex(acido)}`, { colores: [fondo, acido] });
  const artesana = acentos.find((c) => ARTESANA.some((a) => dist(c, a) < 35));
  if (isCream(fondo) && artesana && !terracota) add('R-03', `fondo ${toHex(fondo)} con acento ${toHex(artesana)}`, { colores: [fondo, artesana] });
  const violeta = (s.degradados || []).find((st) => st.filter(isBlueViolet).length >= 2 && st.some(isViolet));
  if (violeta) add('R-04', `degradado ${violeta.map(toHex).join(' → ')}`, { colores: violeta.filter(isBlueViolet) });
  if (s.rotulador > 0 && isCream(fondo)) add('R-06', `${count(s.rotulador, 'palabra', 'palabras')} con rotulador amarillo sobre ${toHex(fondo)}`, { colores: [fondo] });
  const familias = s.fuentes?.familias || [];
  if (familias.length === 1 && PLAIN_FONTS.includes(familias[0])) add('R-07', `toda la pantalla en ${familias[0]}`, { familia: familias[0] });
  const serif = (s.fuentes?.titulos || []).find((f) => FAVORITE_SERIFS.includes(f));
  if (serif) add('R-08', `titulares en ${serif}`, { familia: serif });
  if (s.acentoTitular?.length) add('R-10', `palabra del titular como acento: «${s.acentoTitular[0]}»`);
  if (s.mono?.titulos > 0 || s.mono?.otros >= 3) add('R-11', `monoespaciada fuera de código (${count(s.mono.titulos, 'título', 'títulos')}, ${count(s.mono.otros, 'texto', 'textos')})`);
  if (s.tarjetas >= 3) add('R-12', `${s.tarjetas} tarjetas iguales con icono, título y texto`);
  if (s.numeracion >= 3) add('R-14', `${s.numeracion} números 01, 02, 03…`);
  const sh = s.sombras || {};
  if (sh.elementos >= 4 && sh.valores === 1 && sh.radios === 1 && sh.gris) add('R-16', `la misma sombra gris y el mismo radio en ${sh.elementos} elementos`);
  if (s.vidrio > 0) add('R-18', `${count(s.vidrio, 'elemento', 'elementos')} con desenfoque de fondo`);
  if (s.sombraDura > 0) add('R-20', `${count(s.sombraDura, 'elemento', 'elementos')} con sombra dura desplazada`);
  if (s.inventado?.length) add('R-23', `texto de relleno: ${s.inventado.join(', ')}`);
  if (s.flechas > 0) add('R-24', `${count(s.flechas, 'enlace o botón acaba', 'enlaces o botones acaban')} en →`);
  if (s.puntos > 0) add('R-25', `${count(s.puntos, 'línea', 'líneas')} con puntos medios${s.puntosEjemplo?.[0] ? ` («${s.puntosEjemplo[0]}»)` : ''}`);
  if (s.rayas > 0) add('R-26', `${count(s.rayas, 'título, botón o etiqueta', 'títulos, botones o etiquetas')} con raya`);
  if (s.vagos?.length) add('R-27', `botones que no dicen qué pasa: ${s.vagos.map((v) => `«${v}»`).join(', ')}`);
  if (s.mismaEntrada >= 3) add('R-28', `la misma animación de entrada en ${s.mismaEntrada} secciones`);
  if (s.escala0) add('R-30', 'una animación empieza desde scale(0)');
  return out;
}

/** Marcas de las reglas que verify ya mide, sin los hallazgos que solo salen tras una interacción. */
export function marksFromFindings(hallazgos = []) {
  const byId = {};
  for (const f of hallazgos) {
    if (f.interaccion) continue;
    const id = RULE_MARKS[f.regla];
    if (!id || (f.regla === 'movimiento-reducido' && !/en bucle/.test(f.detalle || ''))) continue;
    (byId[id] = byId[id] || { regla: f.regla, n: 0 }).n++;
  }
  return Object.entries(byId).map(([id, { regla, n }]) => ({ id, detalle: `${n} ${n === 1 ? 'hallazgo' : 'hallazgos'} de la regla ${regla}` }));
}

/** {R-NN → frase} de la sección «Marcas pedidas» del brief: cada fila con su identificador y su frase entre «». */
export function requestedMarks(md) {
  const out = new Map();
  const lines = String(md || '').split('\n');
  const start = lines.findIndex((l) => /^##\s+Marcas pedidas/i.test(l));
  if (start === -1) return out;
  for (const l of lines.slice(start + 1)) {
    if (/^##\s/.test(l)) break;
    const m = l.match(/\b(R-\d{2})\b.*?«([^»]+)»/);
    if (m) out.set(m[1], m[2].trim());
  }
  return out;
}

/** {path, fonts, colors} del sistema de diseño del proyecto, o null. */
export function readSystem(root = process.cwd(), explicit) {
  const path = explicit || TOKENS_PATHS.map((p) => join(root, p)).find((p) => existsSync(p));
  if (!path || !existsSync(path)) return null;
  let data;
  try { data = JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
  const fonts = new Set();
  const colors = [];
  const walk = (node, key = '') => {
    if (typeof node === 'string') {
      if (/famil/i.test(key)) for (const f of node.split(',')) fonts.add(f.trim().replace(/^["']|["']$/g, '').toLowerCase());
      for (const h of node.match(/#[0-9a-f]{6}\b/gi) || []) colors.push(parseHex(h));
    } else if (Array.isArray(node)) node.forEach((n) => walk(n, key));
    else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, /famil/i.test(key) ? key : k);
  };
  walk(data);
  return { path, fonts, colors };
}

/** Si el sistema de diseño pide la marca, la frase que lo dice; si no, null. */
function systemReason(mark, system) {
  if (!system) return null;
  if (mark.familia && system.fonts.has(mark.familia)) return `${mark.familia} está en el sistema de diseño`;
  if (mark.colores?.length && mark.colores.every((c) => system.colors.some((t) => dist(c, t) < 10))) {
    return `${mark.colores.map(toHex).join(' y ')} están en el sistema de diseño`;
  }
  return null;
}

/**
 * Cuenta las marcas de una pantalla. Las pedidas por el brief o por el sistema de diseño van aparte,
 * como «pedida por el brief», y no cuentan.
 */
export function countMarks({ marks = [], requested = new Map(), system = null, entries = readEntries() } = {}) {
  const merged = new Map();
  for (const m of marks) {
    const prev = merged.get(m.id);
    merged.set(m.id, prev ? { ...prev, detalle: `${prev.detalle}; ${m.detalle}` } : m);
  }
  const lista = [];
  const pedidas = [];
  for (const m of [...merged.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const base = { id: m.id, entrada: entries[m.id] || '', detalle: m.detalle };
    if (requested.has(m.id)) { pedidas.push({ ...base, motivo: REQUESTED, fuente: 'brief', frase: requested.get(m.id) }); continue; }
    const reason = systemReason(m, system);
    if (reason) { pedidas.push({ ...base, motivo: REQUESTED, fuente: 'sistema de diseño', frase: reason }); continue; }
    lista.push(base);
  }
  return {
    total: lista.length,
    aviso: lista.length >= TEMPLATE_THRESHOLD
      ? `pantalla de plantilla: ${lista.length} marcas de «Lo que se rehúsa» (aviso a partir de ${TEMPLATE_THRESHOLD})`
      : null,
    lista,
    pedidas,
    sin_detector: NO_DETECTOR,
    ...(system ? { sistema: system.path } : {}),
  };
}
