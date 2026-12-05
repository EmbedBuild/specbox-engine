// Cobertura de SpecBox (UC-14804): qué ficheros del proyecto ejecutó el navegador en una prueba.
//
// La usa el fixture de datos-propios.mjs para el mapa de `specbox e2e afectadas`. Un fichero cuenta
// si una de sus funciones se ejecutó: por su URL (`file:`, la ruta en la app o en public/, o
// `/@fs/<ruta>` de Vite) o, con un build empaquetado, por las fuentes de su source map (todas las
// del trozo: ante la duda, de más). Nada de node_modules ni de fuera del repositorio.

import { existsSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const posix = (p) => p.split(sep).join('/');

/** La raíz del repositorio (la carpeta con .git) desde `dir`; si no hay, `dir`. */
export function raizDelRepo(dir) {
  let actual = dir;
  for (;;) {
    if (existsSync(join(actual, '.git'))) return actual;
    const padre = dirname(actual);
    if (padre === actual) return dir;
    actual = padre;
  }
}

function esFichero(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/** La ruta del proyecto (relativa a la raíz del repo) de un fichero absoluto, o null si no cuenta. */
function delProyecto(abs, raiz) {
  const rel = posix(relative(raiz, normalize(abs)));
  if (!rel || rel.startsWith('../') || isAbsolute(rel) || /(^|\/)node_modules\//.test(rel)) return null;
  return esFichero(abs) ? rel : null;
}

/** Los ficheros que sirve una URL: `file:`, `/@fs/<ruta>` (Vite), la ruta en la app o en public/. */
function candidatosDeUrl(url, app) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return [];
  }
  if (u.protocol === 'file:') return [fileURLToPath(u)];
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return [];
  const ruta = decodeURIComponent(u.pathname);
  if (ruta.startsWith('/@fs/')) return [ruta.slice(4)];
  if (ruta === '/' || ruta.startsWith('/@') || ruta.includes('/node_modules/')) return [];
  return [join(app, ruta), join(app, 'public', ruta)];
}

/** Las fuentes de un source map, resueltas contra la app. */
function fuentesDelMapa(mapa, urlDelMapa, app) {
  const out = [];
  const raizFuentes = mapa.sourceRoot ?? '';
  for (const fuente of mapa.sources ?? []) {
    const limpia = `${raizFuentes}${fuente}`.replace(/^(webpack|vite|rollup):\/\/[^/]*\//, '');
    if (isAbsolute(limpia) && existsSync(limpia)) {
      out.push(limpia);
      continue;
    }
    try {
      out.push(...candidatosDeUrl(new URL(limpia, urlDelMapa).href, app));
    } catch {
      // una fuente que no es una ruta
    }
    out.push(join(app, limpia.replace(/^(\.\.\/)+|^\.\//, '')));
  }
  return out;
}

function leerMapaEnLinea(ref) {
  const coma = ref.indexOf(',');
  const cuerpo = ref.slice(coma + 1);
  return JSON.parse(ref.slice(0, coma).endsWith(';base64') ? Buffer.from(cuerpo, 'base64').toString('utf8') : decodeURIComponent(cuerpo));
}

/**
 * Los ficheros del proyecto que el navegador ejecutó, a partir de la cobertura JS de Playwright
 * (`page.coverage.stopJSCoverage()`). `app` es la carpeta del playwright.config; `pedir(url)` trae un
 * source map que no va en línea (como mucho 50 por prueba). Rutas relativas a la raíz del repo.
 */
export async function archivosRecorridos(entradas, { app, raiz = raizDelRepo(app), pedir } = {}) {
  const archivos = new Set();
  let mapasPedidos = 0;
  for (const entrada of entradas ?? []) {
    if (!entrada.functions?.some((f) => f.ranges?.some((r) => r.count > 0))) continue;
    const directo = candidatosDeUrl(entrada.url, app).map((c) => delProyecto(c, raiz)).find(Boolean);
    if (directo) {
      archivos.add(directo);
      continue;
    }
    const ref = /\/\/[#@] sourceMappingURL=(\S+)\s*$/.exec(entrada.source ?? '')?.[1];
    if (!ref) continue;
    let mapa = null;
    let urlDelMapa = entrada.url;
    try {
      if (ref.startsWith('data:')) mapa = leerMapaEnLinea(ref);
      else if (pedir && mapasPedidos < 50) {
        mapasPedidos += 1;
        urlDelMapa = new URL(ref, entrada.url).href;
        mapa = await pedir(urlDelMapa);
      }
    } catch {
      mapa = null;
    }
    if (!mapa) continue;
    for (const c of fuentesDelMapa(mapa, urlDelMapa, app)) {
      const rel = delProyecto(c, raiz);
      if (rel) archivos.add(rel);
    }
  }
  return [...archivos].sort();
}
