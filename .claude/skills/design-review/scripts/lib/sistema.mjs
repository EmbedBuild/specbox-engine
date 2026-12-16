// El sistema de diseño en la pantalla (UC-16802): qué colores y qué fuentes de los ya pintados no están
// en los tokens del proyecto. Mira lo que el navegador pinta, no el código: da igual de dónde venga el
// valor. Es una medida para quien diseña: no entra en los hallazgos ni en el veredicto.
//
//   leerSistema(readSystem(…))  → el sistema con todos sus colores (readSystem solo lee hex de 6 cifras)
//   recogerPintado              → se ejecuta DENTRO de la página con page.evaluate, una vez por ancho
//   medirSistema(medidas, sistema) → lo de fuera, con los anchos juntos

import { readFileSync } from 'node:fs';

/** Redondeo al pasar de oklch o color-mix a sRGB. Aquí se busca el mismo color, no uno parecido. */
export const MARGEN = 2;

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{3,4})(?![0-9a-z])/gi;
const FUNCION = /\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix)\([^()]*\)/gi;

function deHex(h) {
  let d = h.replace('#', '');
  if (d.length < 6) d = [...d].map((c) => c + c).join('');
  return { rgb: [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)), opaco: d.length < 8 || d.slice(6).toLowerCase() === 'ff' };
}

/**
 * Lo que devuelve readSystem, con los colores que no lee: hex de 3, 4 y 8 cifras (`colores`) y las
 * funciones de color (`funciones`), que convierte la página con el mismo código que los pintados.
 */
export function leerSistema(system) {
  if (!system) return null;
  const colores = system.colors.map((rgb) => ({ rgb, opaco: true }));
  const funciones = new Set();
  const walk = (node) => {
    if (typeof node === 'string') {
      for (const h of node.match(HEX) || []) colores.push(deHex(h));
      for (const f of node.match(FUNCION) || []) funciones.add(f);
    } else if (node && typeof node === 'object') {
      // La prosa de un token puede nombrar un color que no es suyo.
      for (const [k, v] of Object.entries(node)) if (!/^\$?(?:usage|description|comment)$/i.test(k)) walk(v);
    }
  };
  walk(JSON.parse(readFileSync(system.path, 'utf8')));
  return { ...system, colores, funciones: [...funciones] };
}

/**
 * Los colores y las fuentes que la página pinta, cada uno con un selector de ejemplo y las veces.
 * Autocontenida: Playwright la serializa, así que lleva su copia de las ayudas pequeñas.
 */
export function recogerPintado({ funciones = [] } = {}) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  // Un valor que el canvas no entiende deja el anterior: con dos de partida distintos se nota.
  const poner = (v) => {
    ctx.fillStyle = '#fff';
    ctx.fillStyle = v;
    const a = ctx.fillStyle;
    ctx.fillStyle = '#000';
    ctx.fillStyle = v;
    return a === ctx.fillStyle ? a : null;
  };
  const leidos = new Map();
  // {valor: '#rrggbb', alfa} o null. La transparencia se quita antes de pintar el píxel: leído con
  // alfa 0,05 el color vuelve con un error mayor que el margen.
  const leer = (v) => {
    if (leidos.has(v)) return leidos.get(v);
    let c = null;
    const norma = poner(v);
    if (norma) {
      const m = norma.match(/^(.*)\s*[,/]\s*([\d.e+-]+|none)\)$/);
      if (m) poner(`${m[1]})`);
      ctx.fillRect(0, 0, 1, 1);
      const px = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      c = { valor: `#${px.map((n) => n.toString(16).padStart(2, '0')).join('')}`, alfa: m ? parseFloat(m[2]) || 0 : 1 };
    }
    leidos.set(v, c);
    return c;
  };

  const selector = (el) => {
    if (el === document.body || el === document.documentElement) return el.tagName.toLowerCase();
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

  const colores = new Map();
  const sinLeer = new Map();
  const fuentes = new Map();
  const apuntar = (mapa, clave, datos, el, propiedad) => {
    const x = mapa.get(clave) || { ...datos, propiedades: [], selector: selector(el), veces: 0 };
    if (!x.propiedades.includes(propiedad)) x.propiedades.push(propiedad);
    x.veces++;
    mapa.set(clave, x);
  };
  const color = (el, propiedad, v, opacidad) => {
    if (!v || v === 'none') return;
    const c = leer(v);
    if (!c) { apuntar(sinLeer, v, { valor: v }, el, propiedad); return; }
    if (c.alfa * opacidad <= 0) return;
    const opaco = c.alfa * opacidad >= 1;
    apuntar(colores, `${c.valor}|${opaco}`, { valor: c.valor, opaco }, el, propiedad);
  };
  // Un relleno con degradado son los colores de sus pasos; con un patrón no hay color que mirar.
  const pintura = (el, propiedad, v, opacidad) => {
    const ref = v.match(/^url\(["']?[^"')]*#([^"')]+)["']?\)/);
    if (!ref) { color(el, propiedad, v, opacidad); return; }
    for (const paso of document.getElementById(ref[1])?.querySelectorAll('stop') || []) {
      const cs = getComputedStyle(paso);
      color(el, propiedad, cs.stopColor, opacidad * parseFloat(cs.stopOpacity));
    }
  };

  const GENERICAS = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'math', 'emoji', 'system-ui', 'ui-serif',
    'ui-sans-serif', 'ui-monospace', 'ui-rounded', '-apple-system', 'blinkmacsystemfont'];
  // Sin cargar, el texto mide lo mismo que cada reserva. Con dos, una fuente igual de ancha que una de
  // ellas no se confunde. Con el peso del elemento: puede que solo exista ese.
  const cargada = (familia, cs) => {
    if (GENERICAS.includes(familia.toLowerCase())) return true;
    const ancho = (pila) => {
      ctx.font = `${cs.fontStyle === 'italic' ? 'italic' : 'normal'} ${cs.fontWeight} 72px ${pila}`;
      return ctx.measureText('mmmmiiiillll WQ@ 0123').width;
    };
    return ['serif', 'monospace'].some((reserva) => ancho(`"${familia.replace(/["\\]/g, '\\$&')}", ${reserva}`) !== ancho(reserva));
  };
  const fuente = (el, cs) => {
    const m = cs.fontFamily.match(/^\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^,]+))/);
    const familia = (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').replace(/\\(.)/g, '$1').trim();
    if (familia) apuntar(fuentes, familia.toLowerCase(), { valor: familia, cargada: fuentes.get(familia.toLowerCase())?.cargada ?? cargada(familia, cs) }, el, 'font-family');
  };

  const propio = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const SIN_TEXTO = ['checkbox', 'radio', 'range', 'color', 'hidden', 'image', 'file'];
  const valorDe = (el) => (el.tagName === 'SELECT' ? el.selectedOptions[0]?.text
    : el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !SIN_TEXTO.includes(el.type)) ? el.value : '');

  for (const el of [document.documentElement, ...document.querySelectorAll('body, body *')]) {
    const cs = getComputedStyle(el);
    const opacidad = parseFloat(cs.opacity);
    const { width: w, height: h } = el.getBoundingClientRect();
    const formaSvg = Boolean(el.ownerSVGElement);
    // Como en inPage, lo de 1×1 (sr-only) no se ve; pero un filete de 1 px o un <line> recto sí.
    const raiz = el === document.documentElement || el === document.body;
    const cabe = raiz || (formaSvg ? w > 1 || h > 1 : w > 0 && h > 0 && (w > 1 || h > 1));
    if (!cabe || cs.visibility === 'hidden' || cs.display === 'none' || opacidad <= 0.05) continue;
    // Un menú cerrado con opacity: 0 en el contenedor tampoco se pinta.
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true })) continue;

    if (formaSvg) {
      const texto = el.matches('text, tspan, textPath');
      if (texto ? !propio(el) : !el.matches('path, rect, circle, ellipse, polygon, polyline, line')) continue;
      if (texto) fuente(el, cs);
      // El relleno de un <line>, o de un trazo recto, es negro por defecto y no pinta nada.
      if (texto || (w > 0 && h > 0 && !el.matches('line'))) pintura(el, 'fill', cs.fill, opacidad * parseFloat(cs.fillOpacity));
      if (parseFloat(cs.strokeWidth) > 0) pintura(el, 'stroke', cs.stroke, opacidad * parseFloat(cs.strokeOpacity));
      continue;
    }

    const ayuda = el.matches(':placeholder-shown') && el.placeholder.trim();
    if ((propio(el) && !el.matches('textarea, select')) || valorDe(el)?.trim()) {
      color(el, 'color', cs.webkitTextFillColor || cs.color, opacidad);
      fuente(el, cs);
    } else if (ayuda) {
      const ph = getComputedStyle(el, '::placeholder');
      color(el, 'color', ph.color, opacidad * parseFloat(ph.opacity));
      fuente(el, cs);
    }
    color(el, 'background-color', cs.backgroundColor, opacidad);
    const bordes = ['Top', 'Right', 'Bottom', 'Left'].filter((l) => parseFloat(cs[`border${l}Width`]) > 0 && !['none', 'hidden'].includes(cs[`border${l}Style`]));
    for (const c of new Set(bordes.map((l) => cs[`border${l}Color`]))) color(el, 'border-color', c, opacidad);
    if (/gradient\(/.test(cs.backgroundImage)) {
      // Sin las url(): un SVG incrustado lleva colores que aquí no se miran.
      const capas = cs.backgroundImage.replace(/url\("(?:[^"\\]|\\.)*"\)/g, '');
      for (const c of new Set(capas.match(/\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\([^()]*\)/g) || [])) color(el, 'background-image', c, opacidad);
    }
  }
  return {
    colores: [...colores.values()],
    sin_leer: [...sinLeer.values()],
    fuentes: [...fuentes.values()],
    tokens: funciones.map((f) => ({ token: f, ...leer(f) })),
  };
}

/** Une los de varios anchos por valor. `veces` es el máximo de un ancho, no la suma. */
function juntar(medidas, lista, cuenta) {
  const out = new Map();
  for (const m of medidas) {
    const aqui = new Map();
    for (const x of m[lista].filter(cuenta)) {
      const y = out.get(x.valor) || { valor: x.valor, propiedades: [], selector: x.selector, anchos: [], veces: 0 };
      y.propiedades = [...new Set([...y.propiedades, ...x.propiedades])];
      y.anchos = [...new Set([...y.anchos, m.ancho])];
      aqui.set(x.valor, (aqui.get(x.valor) || 0) + x.veces);
      y.veces = Math.max(y.veces, aqui.get(x.valor));
      out.set(x.valor, y);
    }
  }
  return [...out.values()];
}

/**
 * Lo pintado que no es del sistema. `medidas`: lo de recogerPintado en cada ancho, con su `ancho`.
 * Si los tokens no traen colores (o fuentes), esa mitad es null: ni 0, ni toda la pantalla fuera.
 */
export function medirSistema(medidas, sistema) {
  const tokens = medidas[0]?.tokens || [];
  const propios = [...sistema.colores, ...tokens.filter((t) => t.alfa > 0).map((t) => ({ rgb: deHex(t.valor).rgb, opaco: t.alfa >= 1 }))];
  const faltan = [propios.length ? null : 'colores', sistema.fonts.size ? null : 'fuentes'].filter(Boolean);
  if (faltan.length === 2) return { medido: false, motivo: 'sistema sin medir: los tokens no traen colores ni fuentes' };
  // Un token translúcido (un velo negro al 60 %) no da por bueno ese color opaco: el negro del texto sin
  // estilo pasaría por ser del sistema.
  const esPropio = (x) => {
    const { rgb } = deHex(x.valor);
    return propios.some((p) => (p.opaco || !x.opaco) && p.rgb.every((n, i) => Math.abs(n - rgb[i]) <= MARGEN));
  };
  const esFuente = (x) => sistema.fonts.has(x.valor.toLowerCase());
  return {
    medido: true,
    tokens: sistema.path,
    ...(faltan.length ? { motivo: `${faltan[0]} sin medir: los tokens no traen ${faltan[0]}` } : {}),
    colores_fuera: propios.length ? juntar(medidas, 'colores', (x) => !esPropio(x)) : null,
    fuentes_fuera: sistema.fonts.size ? juntar(medidas, 'fuentes', (x) => !esFuente(x)) : null,
    fuentes_sin_cargar: juntar(medidas, 'fuentes', (x) => esFuente(x) && !x.cargada),
    colores_sin_leer: [
      ...juntar(medidas, 'sin_leer', () => true),
      ...tokens.filter((t) => !t.valor).map((t) => ({ valor: t.token, propiedades: ['token'], selector: null, anchos: [], veces: 0 })),
    ],
  };
}
