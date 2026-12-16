// Lo que hay en el lienzo de Claude Design de una feature y lo que pasaría al migrarla a Stitch
// (UC-16804). Solo lee el disco: no llama a Stitch.

import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

import { MANIFEST, viewName } from '../canvas.mjs';
import { carpetaDe, leerRegistro, proveedorDe } from './proveedor.mjs';
import { enStitch } from './stitch-pantallas.mjs';
import { SETTINGS, fail } from './stitch-proyecto.mjs';
import { ETIQUETAS, rutaLocal, valor } from './stitch-vista.mjs';

// ── Lo que carga una vista ───────────────────────────────────────────────

// Los textos se toman enteros: un `/*` dentro de uno no abre un comentario.
const COMENTARIOS = /("[^"\\]*(?:\\[\s\S][^"\\]*)*"|'[^'\\]*(?:\\[\s\S][^'\\]*)*')|\/\*[\s\S]*?\*\//g;
// El espacio es opcional: el import del lienzo escribe `@import"fonts/x.css";`.
const IMPORT = /@import\s*(?:url\(\s*(["']?)(.*?)\1\s*\)|(["'])(.*?)\3)([^;]*);?/gi;
const URL_CSS = /url\(\s*(["']|&quot;|&#39;|)(.*?)\1\s*\)/gi;
const CON_SRC = new Set(['img', 'source', 'video', 'audio']);

// Lee de la carpeta de diseño y de ningún otro sitio: null si el fichero no está o un enlace lleva fuera.
export const lector = (carpeta) => (ruta) => {
  if (ruta.split('/').includes('..')) return null;
  try {
    const real = realpathSync(join(carpeta, ruta));
    return real.startsWith(realpathSync(carpeta) + sep) ? readFileSync(real) : null;
  } catch {
    return null;
  }
};

// Lo que la vista carga de verdad, también desde sus hojas. Rutas desde la carpeta de diseño; `traer(ruta)`
// da los bytes o null. `sinEnlace`: las hojas que no se pueden pasar a un <link>, porque entran con layer() o
// supports() o porque las importa otra hoja y no la página.
export function dependencias(html, vista, traer) {
  const [locales, faltan, externas, sinEnlace] = [new Set(), new Set(), new Set(), new Set()];

  const mirar = (ref, base, esHoja = false) => {
    const local = rutaLocal(ref, base);
    if (!local) {
      if (/^\s*(?:https?:)?\/\//i.test(ref ?? '')) externas.add(ref.trim());
      return null;
    }
    const { ruta } = local;
    if (locales.has(ruta) || faltan.has(ruta)) return ruta;
    const bytes = traer(ruta);
    (bytes ? locales : faltan).add(ruta);
    if (bytes && esHoja) mirarCss(bytes.toString('utf8'), ruta, true);
    return ruta;
  };
  const mirarCss = (css, base, enHoja = false) => {
    const resto = css.replace(COMENTARIOS, (_, texto) => texto ?? ' ').replace(IMPORT, (_, c1, enUrl, c2, enTexto, cola) => {
      const ruta = mirar(enUrl ?? enTexto, base, true);
      if (ruta && (enHoja || /\b(?:layer|supports)\b/i.test(cola))) sinEnlace.add(ruta);
      return ' ';
    });
    for (const [, , ref] of resto.matchAll(URL_CSS)) mirar(ref, base);
  };

  for (const [, bloque, deBloque, cuerpo, etiqueta, atributos] of html.matchAll(ETIQUETAS)) {
    if (bloque?.toLowerCase() === 'style') mirarCss(cuerpo, vista);
    else if (bloque) mirar(valor(deBloque, 'src'), vista);
    if (!etiqueta) continue;
    const nombre = etiqueta.toLowerCase();
    if (nombre === 'link' && /\bstylesheet\b/i.test(valor(atributos, 'rel') ?? '')) mirar(valor(atributos, 'href'), vista, true);
    if (CON_SRC.has(nombre)) {
      for (const atributo of ['src', 'poster']) mirar(valor(atributos, atributo), vista);
      for (const opcion of (valor(atributos, 'srcset') ?? '').split(/,\s+/)) mirar(opcion.trim().split(/\s+/)[0], vista);
    }
    mirarCss(valor(atributos, 'style') ?? '', vista);
  }
  return { locales: [...locales], faltan: [...faltan], externas: [...externas], sinEnlace: [...sinEnlace] };
}

// ── Inventario ───────────────────────────────────────────────────────────

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function leerLienzo(feature, raiz) {
  const ruta = `${carpetaDe(feature)}/${MANIFEST}`;
  let json = null;
  try {
    json = JSON.parse(readFileSync(join(raiz, ruta), 'utf8'));
  } catch { /* se cuenta abajo */ }
  if (!esObjeto(json) || !esObjeto(json.artboards ?? {}) || !esObjeto(json.pantallas ?? {})) throw fail(`${ruta} no es un registro válido. Arréglalo y repite: no se ha tocado.`, 'REGISTRO');
  return json;
}

// Por qué no puede subir una vista, o null si puede.
function motivoDe(vista, { traer, feature }) {
  if (typeof vista !== 'string' || !vista) return `no tiene vista: repite /design-review import ${feature}`;
  const html = traer(vista);
  if (!html) return `falta su vista, ${vista}`;
  const { faltan, sinEnlace } = dependencias(html.toString('utf8'), vista, traer);
  const motivos = [];
  if (faltan.length) motivos.push(`falta ${faltan.join(', ')} en ${carpetaDe(feature)}`);
  if (sinEnlace.length) motivos.push(`carga ${sinEnlace.join(', ')} con un @import que no se puede pasar a <link>, y Stitch no lo carga`);
  return motivos.join('; ') || null;
}

// Stitch no hace marcos de menos de 884 px. Los registros viejos no apuntan el alto.
const altoMarco = (ancho, alto) => Math.ceil(Math.max(884, alto ?? (ancho < 768 ? 884 : 1024)));

const destino = (feature, vista) => enStitch(feature, vista.replace(/\.html$/, ''));

const SIN_SU_ARTBOARD = 'su artboard no sube';

function artboardDe(id, a, c) {
  const ancho = a.ancho ?? (/-390\.dc\.html$/.test(id) ? 390 : 1440);
  const motivo = a.retirado ? 'está retirado del lienzo' : motivoDe(a.vista, c);
  // Aunque no suba su artboard, se dice lo que le falte al estado: así se arregla todo de una vez.
  const motivoEstado = (vista) => [motivo && SIN_SU_ARTBOARD, a.retirado ? null : motivoDe(vista, c)].filter(Boolean).join('; ') || null;
  const suerte = (porque, vista, marco = '') => ({
    sube: !porque, motivo: porque, accion: porque ? `no se sube: ${porque}` : `se sube a ${destino(c.feature, vista)}${marco}`,
  });
  return {
    id, titulo: a.titulo ?? null, ancho, alto: a.alto ?? null, vista: a.vista ?? null,
    estados: Object.entries(a.estados ?? {}).map(([estado, vista]) => ({
      estado, vista, ...suerte(motivoEstado(vista), vista),
    })),
    ...(a.retirado ? { retirado: true } : {}),
    ...suerte(motivo, a.vista, ` con un marco de ${ancho}x${altoMarco(ancho, a.alto)}`),
  };
}

// Las pantallas con artboards importados, agrupados por su brief. `pantallas` del registro incluye las
// opciones descartadas: solo da el brief, las UC y el nombre. Lo que falta sale como null o vacío.
export function inventario(feature, raiz = process.cwd()) {
  const carpeta = carpetaDe(feature);
  const { artboards, pantallas } = leerLienzo(feature, raiz);
  const c = { feature, traer: lector(join(raiz, carpeta)) };
  const siExiste = (ruta) => (existsSync(resolve(raiz, ruta)) ? ruta : null);
  const grupos = new Map();

  for (const [id, a] of Object.entries(artboards ?? {})) {
    // El de 390 puede no tener entrada propia: vale la del artboard de escritorio.
    const entradas = [pantallas?.[id], pantallas?.[id.replace(/-390\.dc\.html$/, '.dc.html')]];
    const dato = (campo) => entradas.map((e) => e?.[campo]).find((v) => v != null);
    const nombre = viewName(id).replace(/(?:-390)?\.html$/, '');
    const brief = dato('brief') ?? `${carpeta}/${nombre}.brief.md`;
    if (!grupos.has(brief)) {
      const pantalla = basename(brief).replace(/(?:\.brief)?\.md$/, '');
      grupos.set(brief, {
        pantalla, titulo: dato('titulo') ?? a?.titulo ?? pantalla, ucs: [], brief: siExiste(brief),
        direccion: siExiste(join(dirname(brief), `${pantalla}.direction.md`)), verificacion: [], artboards: [],
      });
    }
    const grupo = grupos.get(brief);
    grupo.ucs = [...new Set([...grupo.ucs, ...(dato('ucs') ?? [])])];
    grupo.artboards.push(artboardDe(id, a ?? {}, c));
  }

  // Cada verificación es de la pantalla de nombre más largo que encaje: «resumen-ventas» no es de «resumen».
  const lista = [...grupos.values()];
  const porNombre = [...lista].sort((a, b) => b.pantalla.length - a.pantalla.length);
  for (const fichero of readdirSync(join(raiz, carpeta)).filter((f) => f.endsWith('.verify.md')).sort()) {
    porNombre.find(({ pantalla: p }) => fichero.startsWith(p) && !/^\p{L}/u.test(fichero.slice(p.length)))?.verificacion.push(`${carpeta}/${fichero}`);
  }
  return lista;
}

// ── Lo que pasaría ───────────────────────────────────────────────────────

const seguir = (proveedor, porque) => ({ actual: proveedor, despues: proveedor, accion: `sigue en ${proveedor}: ${porque}` });

export function comprobacion({ feature, raiz = process.cwd(), settings = SETTINGS }) {
  const carpeta = carpetaDe(feature);
  const { proveedor } = proveedorDe({ feature, raiz, settings });
  const resultado = { feature, mensaje: null, proveedor: null, pantallas: [], acciones: [], avisos: [], totales: null };
  if (proveedor === 'stitch' && leerRegistro(feature, raiz)) {
    return { ...resultado, mensaje: 'Esta feature ya está en Stitch: no hay nada que migrar.', proveedor: seguir('stitch', 'ya está') };
  }
  if (!existsSync(join(raiz, carpeta, MANIFEST))) throw fail(`${carpeta} no tiene ningún diseño que migrar: no está su ${MANIFEST}.`, 'SIN_DISENO');

  const todas = inventario(feature, raiz);
  if (!todas.length) {
    return {
      ...resultado,
      mensaje: `Esta feature tiene lienzo pero ningún artboard importado: antes, /design-review import ${feature}`,
      proveedor: seguir(proveedor, 'no hay nada que subir'),
    };
  }

  // Lo retirado del lienzo ya no es parte del diseño: se dice qué pasa con ello, pero no cuenta.
  const pantallas = todas.filter((p) => p.artboards.some((a) => !a.retirado));
  const artboards = todas.flatMap((p) => p.artboards);
  const vivos = artboards.filter((a) => !a.retirado);
  const estados = artboards.flatMap((a) => a.estados.map((s) => ({ id: a.id, ...s })));
  const suben = vivos.filter((a) => a.sube);
  const documentos = [...new Set([
    ...todas.flatMap((p) => [p.brief, p.direccion, ...p.verificacion]).filter(Boolean),
    ...readdirSync(join(raiz, carpeta)).filter((f) => /\.(?:brief|direction|verify)\.md$/.test(f)).sort().map((f) => `${carpeta}/${f}`),
  ])];
  const deVista = (tipo) => ({ id, estado, vista, accion }) => ({ tipo, id, ...(estado ? { estado } : {}), ruta: vista && `${carpeta}/${vista}`, accion });
  const noSube = ({ id, estado, motivo }) => ({ id, ...(estado ? { estado } : {}), motivo });
  return {
    ...resultado,
    // El proveedor cambia al final y solo si suben todos los artboards que siguen en el lienzo.
    proveedor: suben.length && suben.length === vivos.length
      ? { actual: proveedor, despues: 'stitch', accion: `cambia de ${proveedor} a stitch` }
      : seguir(proveedor, suben.length ? 'no suben todos los artboards' : 'no sube ningún artboard'),
    pantallas,
    acciones: [
      ...artboards.map(deVista('artboard')),
      ...estados.map(deVista('estado')),
      ...documentos.map((ruta) => ({ tipo: /\.direction\.md$/.test(ruta) ? 'direccion' : /\.verify\.md$/.test(ruta) ? 'verificacion' : 'brief', ruta, accion: 'no cambia' })),
      { tipo: 'lienzo', ruta: leerLienzo(feature, raiz).url ?? `${carpeta}/${MANIFEST}`, accion: 'se queda como está' },
    ],
    avisos: [
      ...vivos.filter((a) => !a.sube).map((a) => `${a.id} no sube: ${a.motivo}`),
      ...estados.filter((s) => !s.sube && s.motivo !== SIN_SU_ARTBOARD).map((s) => `${s.id}, estado «${s.estado}», no sube: ${s.motivo}`),
    ],
    totales: {
      pantallas: pantallas.length,
      briefs: pantallas.filter((p) => p.brief).length,
      direcciones: pantallas.filter((p) => p.direccion).length,
      verificaciones: pantallas.flatMap((p) => p.verificacion).length,
      artboards: vivos.length,
      suben: suben.length,
      estados: estados.filter((s) => s.sube).length,
      no_suben: [...artboards, ...estados].filter((x) => !x.sube).map(noSube),
    },
  };
}
