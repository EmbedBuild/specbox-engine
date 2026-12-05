// Medidas de pantalla (UC-14801): un solo módulo para /design-review verify y para los sensores de la
// e2e del proyecto (templates/e2e/specbox/sensores.mjs, que `specbox e2e instalar` copia junto a este
// fichero). Si las medidas vivieran en dos sitios, acabarían diciendo cosas distintas.
//
// Cada función se ejecuta DENTRO de la página con `page.evaluate(funcion, argumento)`: Playwright la
// serializa, así que tiene que ser autocontenida (sin imports, sin ayudas de fuera, un solo argumento).
// Por eso cada una lleva su propia copia de las ayudas pequeñas (selector, texto propio).

/**
 * El ancho de la pantalla a `vw` px.
 *
 * - `desborda` / `desbordePx`: lo que la página se sale por la derecha, medido sobre la página entera
 *   (UC-14801): el `scrollWidth` del documento y el borde derecho de cada elemento visible. Un
 *   elemento que corta el borde de la ventana cuenta aunque el documento no se desplace (un `html`
 *   con `overflow-x: hidden`, una barra fija más ancha que la ventana). No cuenta lo que vive dentro
 *   de un contenedor que lo recorta o lo desplaza (un carrusel), ni lo transparente, ni lo que está
 *   entero fuera de la ventana sin hacer que se desplace (un menú lateral escondido). El contenedor
 *   que hace de página (el `main`, o el que lo contiene) no es un carrusel: lo que se sale de él es
 *   la página que se sale, aunque el documento no se mueva (UC-14806).
 * - `masAncho`: el elemento que más se sale (a igual borde, el más interior), con su ancho.
 * - `sobresalen`: los 15 primeros, en orden del documento, que pasan de la ventana (como antes).
 * - `cortados`: texto propio escondido por overflow oculto, puntos suspensivos o line-clamp (UC-13401).
 */
export function measure(vw) {
  const de = document.documentElement;
  const body = document.body;
  const sel = (el) => {
    const parts = [];
    let node = el;
    for (let d = 0; node && node.nodeType === 1 && node !== document.body && d < 4; d++) {
      let p = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(`${p}#${node.id}`); break; }
      const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/)[0] : '';
      if (cls) p += `.${cls}`;
      parts.unshift(p);
      node = node.parentElement;
    }
    return parts.join(' > ');
  };
  const all = [...document.querySelectorAll('body *')];
  const sobresalen = all.filter((e) => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 0 && r.right > vw + 1 && cs.visibility !== 'hidden' && cs.display !== 'none';
  }).slice(0, 15).map((e) => ({ selector: sel(e), right: Math.round(e.getBoundingClientRect().right) }));
  // Texto cortado (UC-13401): un elemento con texto propio que esconde parte de él (overflow
  // oculto, puntos suspensivos o line-clamp) y cuyo contenido no cabe en su caja.
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const cortados = all.filter((e) => {
    const t = own(e);
    if (t.length < 2) return false;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    const hides = (v) => v === 'hidden' || v === 'clip';
    const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
    const cutX = (hides(cs.overflowX) || cs.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 1;
    const cutY = (hides(cs.overflowY) || clamp) && e.scrollHeight > e.clientHeight + 1;
    return e.clientWidth > 0 && (cutX || cutY);
  }).slice(0, 15).map((e) => ({ selector: sel(e), texto: own(e).slice(0, 40) }));

  // Desborde de la página entera (UC-14801). Una aplicación con barra lateral suele desplazar su
  // contenido en el `main` y no en el documento: ese contenedor es la página, no un carrusel (UC-14806).
  const pagina = (n) => n.matches('main, [role=main]') || n.querySelector('main, [role=main]') !== null;
  const contained = (e) => {
    for (let n = e.parentElement; n && n !== body && n !== de; n = n.parentElement) {
      if (getComputedStyle(n).overflowX !== 'visible' && n.getBoundingClientRect().right <= vw + 1 && !pagina(n)) return true;
    }
    return false;
  };
  const depth = (e) => { let d = 0; for (let n = e; n; n = n.parentElement) d++; return d; };
  const fuera = [];
  for (const e of all) {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.right <= vw + 1) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) <= 0.05) continue;
    if (contained(e)) continue;
    fuera.push({ e, r });
  }
  const cortan = fuera.filter((x) => x.r.left < vw - 1);
  const docPx = Math.max(0, de.scrollWidth - vw);
  const cortePx = cortan.length ? Math.max(...cortan.map((x) => x.r.right)) - vw : 0;
  const desbordePx = Math.round(Math.max(docPx, cortePx));
  const pool = (cortan.length && cortePx >= docPx ? cortan : fuera).map((x) => ({ ...x, d: depth(x.e) }));
  pool.sort((a, b) => b.r.right - a.r.right || b.d - a.d);
  const top = desbordePx > 0 ? pool[0] : null;
  const masAncho = top ? {
    selector: sel(top.e),
    ancho: Math.round(top.r.width),
    derecha: Math.round(top.r.right),
    texto: (own(top.e) || top.e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
  } : null;
  return {
    viewport: vw,
    scrollWidth: de.scrollWidth,
    clientWidth: de.clientWidth,
    anchoCuerpo: body ? body.scrollWidth : 0,
    alto: de.scrollHeight,
    desborda: desbordePx > 0,
    desbordePx,
    documentoLoEsconde: desbordePx > 0 && de.scrollWidth <= vw,
    masAncho,
    sobresalen,
    cortados,
  };
}

// Peor caso (UC-13402), dentro de la página: «textos» repite cada texto visible una vez (queda el
// doble de largo); «listas» añade dos copias de los elementos de cada lista, fila de tabla o lista de
// definición (quedan tres veces). Devuelve cuántos textos o listas tocó.
export function stress(kind) {
  if (kind === 'textos') {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let n = 0;
    for (const t of nodes) {
      const p = t.parentElement;
      if (!p || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA'].includes(p.tagName)) continue;
      const s = t.textContent;
      if (s.replace(/\s/g, '').length < 2) continue;
      t.textContent = `${s.replace(/\s+$/, '')} ${s.trim()}${/\s$/.test(s) ? ' ' : ''}`;
      n++;
    }
    return n;
  }
  let n = 0;
  for (const list of document.querySelectorAll('ul, ol, tbody, dl, [role=list]')) {
    // Los menús no son datos: no crecen con el uso.
    if (list.closest('nav, [role=navigation], [role=menu], [role=menubar], [role=tablist]')) continue;
    const items = [...list.children].filter((c) => ['LI', 'TR', 'DT', 'DD'].includes(c.tagName) || c.getAttribute('role') === 'listitem');
    if (!items.length) continue;
    for (let k = 0; k < 2; k++) for (const it of items) list.appendChild(it.cloneNode(true));
    n++;
  }
  return n;
}

/**
 * Áreas de pulsación (regla `area-pulsacion`): cada control con el que se interactúa mide al menos
 * `min` px de ancho y de alto (44 por defecto, WCAG 2.5.5). Cuenta el área que añade un ::before o
 * ::after absoluto. Excepciones de WCAG 2.5.8: un enlace dentro de un texto y una casilla cuya etiqueta
 * ya llega al mínimo. Devuelve los hallazgos con la forma de los de verify (regla, selector, detalle,
 * ancho y pistas del elemento); como mucho 200.
 */
export function areasPulsacion({ width, min = 44 } = {}) {
  const TAP = Number(min) > 0 ? Number(min) : 44;
  const out = [];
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
  const interactive = [...document.querySelectorAll('body a[href], body button, body input:not([type=hidden]), body select, body textarea, body summary, body [role=button], body [role=link], body [role=tab], body [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName) && visible(el));
  for (const el of interactive) {
    if (el.disabled) continue;
    if (el.tagName === 'A' && el.parentElement && ['P', 'LI', 'SPAN', 'TD', 'DD', 'SMALL', 'EM', 'STRONG'].includes(el.parentElement.tagName) && ownText(el.parentElement).length > 0) continue;
    if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label') && el.closest('label').getBoundingClientRect().height >= TAP) continue;
    const r = el.getBoundingClientRect();
    let w = r.width;
    let h = r.height;
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === 'none' || ps.position !== 'absolute') continue;
      const [t, rr, b, l] = [ps.top, ps.right, ps.bottom, ps.left].map(parseFloat);
      if ([t, rr, b, l].every(Number.isFinite)) { w = Math.max(w, r.width - l - rr); h = Math.max(h, r.height - t - b); }
      else { const pw = parseFloat(ps.width); const ph = parseFloat(ps.height); if (Number.isFinite(pw)) w = Math.max(w, pw); if (Number.isFinite(ph)) h = Math.max(h, ph); }
    }
    if (w < TAP || h < TAP) {
      out.push({
        regla: 'area-pulsacion',
        selector: selector(el),
        detalle: `${Math.round(w)}×${Math.round(h)} px (mínimo ${TAP} en táctil)`,
        ancho: width,
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        className: typeof el.className === 'string' ? el.className : '',
        text: (el.getAttribute('aria-label') || ownText(el) || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      });
      if (out.length >= 200) break;
    }
  }
  return out;
}

/**
 * Los elementos marcados con `data-importante` (UC-14801): a este ancho, dentro de la ventana de
 * `ancho`×`alto` vista desde arriba y con su texto entero. Solo se miden los que existen a este ancho
 * (un menú del móvil no está a 1440). Devuelve uno por elemento que falla, con su nombre (el valor de
 * `data-importante`, o su etiqueta accesible o su texto) y el motivo.
 */
export function importantes({ ancho, alto = 900, nombres = false } = {}) {
  const vw = ancho || window.innerWidth;
  const vh = alto || window.innerHeight;
  window.scrollTo(0, 0);
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const cut = (e) => {
    if (own(e).length < 2) return false;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    const hides = (v) => v === 'hidden' || v === 'clip';
    const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
    const cutX = (hides(cs.overflowX) || cs.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 1;
    const cutY = (hides(cs.overflowY) || clamp) && e.scrollHeight > e.clientHeight + 1;
    return e.clientWidth > 0 && (cutX || cutY);
  };
  const medidos = [];
  const out = [];
  for (const el of document.querySelectorAll('[data-importante]')) {
    if (!shown(el)) continue;
    const nombre = (el.getAttribute('data-importante') || el.getAttribute('aria-label') || el.textContent || el.tagName.toLowerCase())
      .replace(/\s+/g, ' ').trim().slice(0, 60);
    medidos.push(nombre);
    const r = el.getBoundingClientRect();
    const fuera = [];
    if (r.left < -1) fuera.push(`empieza ${Math.round(-r.left)} px a la izquierda`);
    if (r.right > vw + 1) fuera.push(`termina en x=${Math.round(r.right)} de ${vw}`);
    if (r.top < -1) fuera.push(`empieza ${Math.round(-r.top)} px por encima`);
    if (r.bottom > vh + 1) fuera.push(`termina en y=${Math.round(r.bottom)}, por debajo de los ${vh} px de alto`);
    if (fuera.length) out.push({ nombre, ancho: vw, motivo: `fuera de la ventana de ${vw}×${vh}: ${fuera.join(', ')}` });
    const cortado = [el, ...el.querySelectorAll('*')].find(cut);
    if (cortado) out.push({ nombre, ancho: vw, motivo: `texto cortado: «${own(cortado).slice(0, 40)}» no cabe en ${Math.round(cortado.clientWidth)} px` });
  }
  return nombres ? medidos : out;
}
