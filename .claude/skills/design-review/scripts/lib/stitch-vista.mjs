// La vista de una pantalla de Stitch: su página con los ficheros locales dentro y el aviso de candidata en
// la primera línea, para que se abra y se mida sola (UC-16802). Funciones puras: los ficheros los da
// `traer(ruta)`, con la ruta dentro del proyecto de Stitch; null si no se puede.

import { extname, posix } from 'node:path';

import { BANNER_MARK } from '../canvas.mjs';

const TIPOS = {
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
};
const NOTA = 'Diseño candidato de Stitch: sirve para decidir disposición, jerarquía y flujo. Nunca es fuente de '
  + 'producción: colores, tipografía, radios y estados salen de los tokens del sistema del proyecto.';

// ── Rutas ────────────────────────────────────────────────────────────────

// La ruta en el proyecto de lo que carga `base`, o null si es externo (http, data:) o un ancla. Puede
// empezar por `..`: quien lee decide hasta dónde deja llegar.
export function rutaLocal(ref, base) {
  const limpia = (ref ?? '').trim();
  if (!limpia || /^(?:[a-z][a-z0-9+.-]*:|\/\/|[#?])/i.test(limpia)) return null;
  const [, camino, ancla] = /^([^?#]*)(?:\?[^#]*)?(#.*)?$/s.exec(limpia);
  let ruta = camino;
  try {
    ruta = decodeURIComponent(camino);
  } catch { /* un % suelto: se queda como está */ }
  return { ruta: posix.normalize(ruta.startsWith('/') ? ruta.slice(1) : posix.join(posix.dirname(base), ruta)), ancla: ancla ?? '' };
}

// ── Hojas de estilo ──────────────────────────────────────────────────────

// El espacio es opcional: `@import"x.css"` vale.
const EN_CSS = /@import\s*(["'])(.*?)\1|url\(\s*(["']|&quot;|&#39;|)(.*?)\3\s*\)/gi;

function enDatos(ref, base, traer, abiertas) {
  const local = rutaLocal(ref, base);
  if (!local || abiertas.includes(local.ruta)) return null;
  let bytes = traer(local.ruta);
  if (!bytes) return null;
  const extension = extname(local.ruta).toLowerCase();
  if (extension === '.css') bytes = Buffer.from(hoja(bytes.toString('utf8'), local.ruta, traer, [...abiertas, local.ruta]));
  return `data:${TIPOS[extension] ?? 'application/octet-stream'};base64,${bytes.toString('base64')}${local.ancla}`;
}

// El CSS con lo que carga dentro. `abiertas`: las hojas que lo contienen, por si se importan en círculo.
function hoja(css, base, traer, abiertas = []) {
  return css.replace(EN_CSS, (todo, _, importada, comilla, direccion) => {
    const datos = enDatos(importada ?? direccion, base, traer, abiertas);
    if (!datos) return todo;
    return importada === undefined ? `url(${comilla}${datos}${comilla})` : `@import url(${datos})`;
  });
}

// ── Página ───────────────────────────────────────────────────────────────

// Comentarios, guiones y estilos se toman enteros: lo que llevan dentro no son etiquetas.
const ATRIBUTOS = `(?:[^>"']|"[^"]*"|'[^']*')*`;
export const ETIQUETAS = new RegExp(`<!--[\\s\\S]*?-->|<(script|style)\\b(${ATRIBUTOS})>([\\s\\S]*?)</\\1\\s*>|<([a-z][\\w:-]*)(${ATRIBUTOS})>`, 'gi');
const CON_SRC = new Set(['img', 'source', 'video', 'audio']);

const buscar = (nombre) => new RegExp(`(\\s${nombre}\\s*=\\s*)(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');

export function valor(atributos, nombre) {
  const m = buscar(nombre).exec(atributos);
  return m ? (m[2] ?? m[3] ?? m[4]).replaceAll('&amp;', '&') : null;
}

export function autocontener(html, base, traer) {
  const meter = (atributos, nombre) => {
    const datos = enDatos(valor(atributos, nombre), base, traer, []);
    return datos ? atributos.replace(buscar(nombre), (_, inicio) => `${inicio}"${datos}"`) : atributos;
  };
  const texto = (ref) => {
    const local = rutaLocal(ref, base);
    const bytes = local && traer(local.ruta);
    return bytes ? { ruta: local.ruta, texto: bytes.toString('utf8').replace(/^﻿/, '') } : null;
  };

  const guion = (todo, atributos) => {
    // Con defer o async tiene que seguir siendo un guion con src: dentro de la página se ejecutaría antes.
    if (/\s(?:defer|async)\b/i.test(atributos)) return `<script${meter(atributos, 'src')}></script>`;
    const js = texto(valor(atributos, 'src'));
    if (!js) return todo;
    return `<script${atributos.replace(buscar('src'), '')}>${js.texto.replace(/<(?=\/script|!--)/gi, '<\\')}</script>`;
  };
  const enlace = (todo, atributos) => {
    if (!/\bstylesheet\b/i.test(valor(atributos, 'rel') ?? '')) return `<link${meter(atributos, 'href')}>`;
    const css = texto(valor(atributos, 'href'));
    if (!css) return todo;
    const media = valor(atributos, 'media');
    return `<style${media ? ` media="${media}"` : ''}>${hoja(css.texto, css.ruta, traer, [css.ruta]).replace(/<(?=\/style)/gi, '<\\')}</style>`;
  };

  return html.replace(ETIQUETAS, (todo, bloque, deBloque, cuerpo, etiqueta, atributos) => {
    if (bloque?.toLowerCase() === 'style') return `<${bloque}${deBloque}>${hoja(cuerpo, base, traer)}</${bloque}>`;
    if (bloque) return valor(deBloque, 'src') === null ? todo : guion(todo, deBloque);
    if (!etiqueta) return todo;
    const nombre = etiqueta.toLowerCase();
    if (nombre === 'link') return enlace(todo, atributos);
    let nuevos = atributos.replace(/(\sstyle\s*=\s*)("[^"]*"|'[^']*')/i, (_, inicio, css) => inicio + hoja(css, base, traer));
    if (CON_SRC.has(nombre)) nuevos = meter(meter(nuevos, 'src'), 'poster');
    return `<${etiqueta}${nuevos}>`;
  });
}

// La página ya autocontenida, con el aviso delante.
export function vista(html, { proyecto, pantalla, ancho, importado }) {
  const cabecera = `<!-- ${BANNER_MARK} · ${NOTA} · proveedor=stitch · proyecto=${proyecto} · pantalla=${pantalla} · ancho=${ancho} · importado=${importado} -->\n`;
  const pagina = html.replace(/^﻿/, '');
  // El navegador solo busca el charset en el primer KB, y el aviso ocupa la mitad: sin él, adiós tildes.
  if (/<meta[^>]+charset/i.test(Buffer.from(cabecera + pagina).subarray(0, 1024).toString('utf8'))) return cabecera + pagina;
  const meta = '<meta charset="utf-8">';
  return cabecera + (/<head[^>]*>/i.test(pagina) ? pagina.replace(/<head[^>]*>/i, (head) => head + meta) : pagina.replace(/^\s*(?:<!doctype[^>]*>)?/i, (inicio) => inicio + meta));
}
