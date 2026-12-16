// Migrar una feature del lienzo de Claude Design a Stitch: lo que hay y lo que pasaría, leyendo solo el
// disco (UC-16804), la subida (UC-16805) y la vuelta (UC-16806), que en la carpeta de la feature solo
// escriben `stitch.json`.

import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

import { MANIFEST, viewName } from '../canvas.mjs';
import { carpetaDe, leerRegistro, proveedorDe } from './proveedor.mjs';
import { ORDENES, comprobar, llamar, sha256 } from './stitch-cli.mjs';
import { enStitch, guardarRegistro, nombresDe } from './stitch-pantallas.mjs';
import {
  SETTINGS, SIN_SESION, comoFalta, esCanvas, esId, fail, falta, guardarFichero, leerConfiguracion, leerFichero, leerProyecto, urlProyecto,
} from './stitch-proyecto.mjs';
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

// ── La copia que sube ────────────────────────────────────────────────────

// Lo que puede ir delante de un @import sin anularlo.
const DELANTE = /(?:\s|\/\*[\s\S]*?\*\/|@(?:charset|layer)\b[^;{]*;)*/iy;
const UN_IMPORT = /@import\s*(?:url\(\s*(["']?)(.*?)\1\s*\)|(["'])(.*?)\3)([^;{]*)(?:;|$)/iy;

const enAtributo = (texto) => texto.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

// La página con cada @import local del principio de un <style> en un <link> justo delante: el lienzo de
// Stitch no carga los @import relativos. No cambia nada más.
export function copiaParaStitch(html) {
  return html.replace(ETIQUETAS, (todo, bloque, atributos, css) => {
    if (bloque?.toLowerCase() !== 'style') return todo;
    const apertura = `<${bloque}${atributos}>`;
    let [enlaces, quedan, i] = ['', '', 0];
    const tomar = (patron) => {
      patron.lastIndex = i;
      const m = patron.exec(css);
      i += m?.[0].length ?? 0;
      return m;
    };
    for (;;) {
      quedan += tomar(DELANTE)[0];
      const m = tomar(UN_IMPORT);
      if (!m) break;
      const [, , enUrl, , enTexto, cola] = m;
      if (!rutaLocal(enUrl ?? enTexto, '') || /\b(?:layer|supports)\b/i.test(cola)) {
        quedan += m[0];
        continue;
      }
      const media = [valor(atributos, 'media'), cola.trim()].filter(Boolean).join(' and ');
      enlaces += `<link rel="stylesheet" href="${enAtributo(enUrl ?? enTexto)}"${media ? ` media="${enAtributo(media)}"` : ''}>`;
    }
    return enlaces + apertura + quedan + css.slice(i) + todo.slice(apertura.length + css.length);
  });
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

const YA_ESTA = 'Esta feature ya está en Stitch: no hay nada que migrar.';
const sinDiseno = (carpeta) => fail(`${carpeta} no tiene ningún diseño que migrar: no está su ${MANIFEST}.`, 'SIN_DISENO');
const sinImportar = (feature) => `Esta feature tiene lienzo pero ningún artboard importado: antes, /design-review import ${feature}`;

const seguir = (proveedor, porque) => ({ actual: proveedor, despues: proveedor, accion: `sigue en ${proveedor}: ${porque}` });

export function comprobacion({ feature, raiz = process.cwd(), settings = SETTINGS }) {
  const carpeta = carpetaDe(feature);
  const { proveedor } = proveedorDe({ feature, raiz, settings });
  const resultado = { feature, mensaje: null, proveedor: null, pantallas: [], acciones: [], avisos: [], totales: null };
  if (proveedor === 'stitch' && leerRegistro(feature, raiz)) {
    return { ...resultado, mensaje: YA_ESTA, proveedor: seguir('stitch', 'ya está') };
  }
  if (!existsSync(join(raiz, carpeta, MANIFEST))) throw sinDiseno(carpeta);

  const todas = inventario(feature, raiz);
  if (!todas.length) {
    return {
      ...resultado,
      mensaje: sinImportar(feature),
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

// ── Migrar (UC-16805) ────────────────────────────────────────────────────

const HUECO = 100; // px entre marcos y entre filas
const BAJO_LO_QUE_HAY = 400;
const CORTAN = new Set([...SIN_SESION, 'RATE_LIMITED']); // con esto fallarían también los demás

// Un artboard y sus estados: cada uno es un fichero y un marco.
function piezasDe(a, feature, deLaPantalla) {
  const titulo = a.titulo ?? deLaPantalla;
  const pieza = ({ vista, sube, motivo }) => ({
    id: a.id, titulo, ancho: a.ancho, alto: altoMarco(a.ancho, a.alto), vista, sube, motivo, fichero: vista ? destino(feature, vista) : null,
  });
  return [pieza(a), ...a.estados.map((s) => ({ ...pieza(s), estado: s.estado, titulo: `${titulo} · ${s.estado}` }))];
}

// Una fila del lienzo por artboard de escritorio, con el suyo de 390 y los estados de los dos.
function filasDe(pantallas, feature) {
  return pantallas.flatMap((p) => {
    const vivos = p.artboards.filter((a) => !a.retirado);
    const moviles = new Set(vivos.filter((a) => a.ancho === 390));
    const escritorios = vivos.filter((a) => !moviles.has(a));
    const parejas = escritorios.map((a) => {
      // El de 390 de la primera pantalla de un lienzo no lleva el nombre del suyo, que es Main.dc.html.
      const suyo = [...moviles].find((m) => escritorios.length === 1 || m.id === a.id.replace(/\.dc\.html$/, '-390.dc.html'));
      moviles.delete(suyo);
      return [a, suyo];
    });
    return [...parejas, ...[...moviles].map((m) => [undefined, m])].map((pareja) => {
      const [deEscritorio, deMovil] = pareja.map((a) => (a ? piezasDe(a, feature, p.titulo) : []));
      const [[escritorio, ...estados], [movil, ...estadosMovil]] = [deEscritorio, deMovil];
      const { ucs, brief, direccion } = p;
      return {
        escritorio, movil, piezas: [escritorio, movil, ...estados, ...estadosMovil].filter(Boolean),
        datos: { titulo: escritorios.length > 1 ? escritorio?.titulo : p.titulo, ucs, brief, direccion },
      };
    });
  });
}

const apuntado = (registro, { id, estado }) => (estado === undefined ? registro?.artboards?.[id] : registro?.artboards?.[id]?.estados?.[estado]);

// La posición se apunta antes de subir nada: en un reintento, los marcos ya puestos no mueven a los demás.
function colocar(c, filas) {
  const sinSitio = filas.map((f) => f.piezas.filter((p) => !apuntado(c.registro, p))).filter((piezas) => piezas.length);
  if (!sinSitio.length) return;
  const { items } = llamar(['find', 'nodes', '--type', 'screen', '--project', c.id]);
  const puestos = Object.values(c.registro.artboards).flatMap((a) => [a, ...Object.values(a.estados)]);
  const fondos = [...(items ?? []).map((n) => Number(n.y ?? 0) + Number(n.height ?? 0)), ...puestos.map((a) => a.y + a.alto)];
  let y = fondos.length ? Math.ceil(Math.max(...fondos)) + BAJO_LO_QUE_HAY : 0;
  for (const piezas of sinSitio) {
    let x = 0;
    for (const { id, estado, titulo, ancho, alto, fichero } of piezas) {
      const nuevo = { fichero, titulo, ancho, alto, huella_disco: null, huella: null, marco: null, x, y, subido: null };
      if (estado === undefined) c.registro.artboards[id] = { ...nuevo, estados: {} };
      else c.registro.artboards[id].estados[estado] = nuevo;
      x += ancho + HUECO;
    }
    y += Math.max(...piezas.map((p) => p.alto)) + HUECO;
  }
  guardarRegistro(c);
}

// Deja un fichero en Stitch si falta o si el que hay es el que subió la migración. Uno que alguien haya
// cambiado allí no se pisa. `discoIgual`: en el disco no hay nada nuevo que subir.
function subirFichero(c, ruta, bytes, apuntada, discoIgual = sha256(bytes) === apuntada) {
  const huella = sha256(bytes);
  const hay = leerFichero(c.id, ruta);
  if (hay?.huella === huella) return { huella, bytes: bytes.length };
  if (hay && !apuntada) throw fail(`en Stitch ya hay otro ${ruta} que no ha puesto esta migración, y no se pisa: bórralo allí y repite`, 'OCUPADO');
  if (hay && (discoIgual || hay.huella !== apuntada)) {
    if (hay.huella !== apuntada) {
      const otro = discoIgual ? '' : ' El del disco también ha cambiado: para poner ese, bórralo en Stitch, vuelve con --volver y migra otra vez.';
      c.avisos.push(`${ruta} ha cambiado en Stitch desde que se subió: se queda el de Stitch.${otro}`);
    }
    return { huella: hay.huella, bytes: hay.bytes.length, seQueda: true };
  }
  const carpeta = mkdtempSync(join(tmpdir(), 'specbox-migrar-'));
  try {
    const local = join(carpeta, 'fichero');
    writeFileSync(local, bytes);
    guardarFichero({ id: c.id, ruta, local });
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
  return { huella, bytes: bytes.length, guardado: true, faltaba: !hay };
}

// Lo que carga una vista, una vez cada fichero por feature.
function subirLoQueCarga(c, html, vista) {
  for (const local of dependencias(html, vista, c.traer).locales) {
    if (c.cargados.has(local)) continue;
    const ruta = `screens/${c.feature}/${local}`;
    const r = subirFichero(c, ruta, c.traer(local), c.registro.ficheros[local]);
    if (!r.seQueda) c.registro.ficheros[local] = r.huella;
    c.cargados.add(local);
  }
}

// La huella de la vista que dejó en el disco la última migración o corrección: `corregir` reescribe las dos
// de la pantalla con lo que hay en Stitch, y eso no se sube.
function vistaDejada({ feature, registro }, fichero) {
  for (const [slug, p] of Object.entries(registro.pantallas)) {
    const pagina = nombresDe({ registro }, slug).find(([, nombre]) => enStitch(feature, nombre) === fichero);
    if (pagina) return p.vista?.[pagina[0]];
  }
  return undefined;
}

// Sube una pieza y pone su marco. Devuelve false si ya estaba todo.
function subirPieza(c, p) {
  const a = apuntado(c.registro, p);
  const disco = c.traer(p.vista);
  const html = disco.toString('utf8');
  subirLoQueCarga(c, html, p.vista);
  const huella = sha256(disco);
  const r = subirFichero(c, p.fichero, Buffer.from(copiaParaStitch(html)), a.huella, [a.huella_disco, vistaDejada(c, p.fichero)].includes(huella));
  if (!r.seQueda) Object.assign(a, { huella_disco: huella, huella: r.huella });
  Object.assign(a, { fichero: p.fichero, titulo: p.titulo, ancho: p.ancho, alto: p.alto });
  c.hechas.set(p.fichero, { ...r, vista: huella });
  if (a.subido && a.marco && !r.guardado) return false;
  if (!a.marco || r.faltaba) {
    const nodo = llamar(['add', 'node', p.fichero, '--type', 'screen', '--size', `${p.ancho}x${p.alto}`, '--title', p.titulo, '--at', `${a.x},${a.y}`, '--project', c.id]);
    a.marco = nodo.id;
    // Stitch da el marco que ya tuviera el fichero, sin cambiarlo.
    if (Number(nodo.width) !== p.ancho) c.avisos.push(`El marco de ${p.fichero} ya existía y mide ${nodo.width} px de ancho, no ${p.ancho}: cámbialo en el lienzo.`);
  }
  a.subido = new Date().toISOString();
  return true;
}

// Sube las piezas en orden y apunta cada una. Un fallo no para las demás, salvo que sea de sesión o de cupo.
function subirTodas(c, piezas, designMd) {
  const r = { subidos: [], ya_estaban: [], no_subidos: [], corte: null };
  const intentar = (que, hacer) => {
    const artboardFallido = que.estado !== undefined && r.no_subidos.some((n) => n.id === que.id && n.estado === undefined);
    let motivo = r.corte ? `no se ha intentado: ${r.corte.message}` : artboardFallido ? SIN_SU_ARTBOARD : null;
    try {
      if (!motivo) hacer();
    } catch (e) {
      if (!e.code) throw e;
      if (CORTAN.has(e.code)) r.corte = e;
      motivo = e.message;
    }
    if (motivo) r.no_subidos.push({ ...que, motivo });
  };
  if (designMd) intentar({ id: 'DESIGN.md', titulo: null }, () => guardarFichero({ id: c.id, ruta: 'DESIGN.md', local: designMd }));
  for (const p of piezas) {
    const que = quien(p);
    intentar(que, () => {
      const nueva = subirPieza(c, p);
      r[nueva ? 'subidos' : 'ya_estaban'].push({ ...que, fichero: p.fichero, marco: apuntado(c.registro, p).marco });
    });
    guardarRegistro(c);
  }
  return r;
}

const quien = ({ id, estado, titulo }) => ({ id, ...(estado === undefined ? {} : { estado }), titulo });

// Cada artboard de escritorio subido es una pantalla hecha: así la encuentran `corregir` y `comentarios`.
function apuntarPantallas(c, filas) {
  for (const { escritorio, movil, datos } of filas) {
    const anchos = [[1440, escritorio], [390, movil]].filter(([, p]) => p && c.hechas.has(p.fichero));
    if (!anchos.length) continue;
    if (!escritorio || !apuntado(c.registro, escritorio)?.subido) {
      c.avisos.push(`${movil.fichero} no tiene su artboard de 1440 en Stitch: está en el lienzo, pero \`corregir\` no lo encuentra.`);
      continue;
    }
    const slug = basename(escritorio.vista, '.html');
    const pagina = c.hechas.get(escritorio.fichero);
    const p = c.registro.pantallas[slug] ??= {};
    if (pagina) {
      Object.assign(p, {
        ...datos, estado: 'hecha', motivo: null, origen: 'claude_design', fichero: escritorio.fichero, huella: pagina.huella, bytes: pagina.bytes,
        actualizado: new Date().toISOString(),
      });
    }
    for (const [ancho, pieza] of anchos) {
      p.marcos = { ...p.marcos, [ancho]: apuntado(c.registro, pieza).marco };
      p.vista = { ...p.vista, [ancho]: c.hechas.get(pieza.fichero).vista };
    }
    // Con su propio diseño de móvil: al corregirla, no se pisa con una copia de la de escritorio.
    if (movil && c.hechas.has(movil.fichero)) p.movil = movil.fichero;
  }
}

function proyectoCanvas(previo, { feature, raiz, settings }) {
  const { projectId: id, projectType } = leerConfiguracion(resolve(raiz, settings)).stitch ?? {};
  if (!esId(id) || projectType !== 'canvas') throw fail(`${settings} no tiene un proyecto Canvas de Stitch. Créalo antes con «stitch.mjs proyecto».`, 'SIN_PROYECTO');
  const suyo = previo?.proyecto?.id ?? id;
  if (suyo !== id) throw fail(`La migración de «${feature}» está en el proyecto ${suyo} de Stitch y la configuración apunta a ${id}. Corrige stitch.projectId en ${settings}.`, 'OTRO_PROYECTO');
  return id;
}

// Sube la feature a Stitch y, si ha subido todo, la deja allí. Con algo sin subir sigue donde estaba, y la
// misma orden sube lo que falta. Devuelve el informe, sin HTML.
export function migrar({ feature, raiz = process.cwd(), settings = SETTINGS, designMd, sinLosQueFaltan = false }) {
  const carpeta = carpetaDe(feature);
  const { proveedor: de } = proveedorDe({ feature, raiz, settings });
  const previo = leerRegistro(feature, raiz);
  const enSuSitio = previo?.proveedor === 'stitch';
  const conLienzo = existsSync(join(raiz, carpeta, MANIFEST));
  if (!conLienzo && !enSuSitio) throw sinDiseno(carpeta);

  const filas = conLienzo && (!enSuSitio || previo.artboards) ? filasDe(inventario(feature, raiz), feature) : [];
  if (!filas.length && !enSuSitio) throw fail(sinImportar(feature), 'SIN_ARTBOARDS');
  // Una vez migrada manda Stitch: solo queda por subir lo que se dejó fuera.
  const piezas = filas.flatMap((f) => f.piezas).filter((p) => !enSuSitio || !apuntado(previo, p)?.subido);
  const suben = piezas.filter((p) => p.sube);
  const faltan = piezas.filter((p) => !p.sube).map((p) => ({ ...quien(p), motivo: p.motivo }));
  if (enSuSitio && !suben.length) {
    return {
      feature, estado: 'ya migrada', mensaje: YA_ESTA, proveedor: 'stitch', proyecto: previo.proyecto ?? null,
      subidos: [], ya_estaban: [], no_subidos: faltan, avisos: [],
    };
  }
  if (!suben.length) throw fail(`No sube ningún artboard de «${feature}»: ${faltan.map((f) => `${f.id}, ${f.motivo}`).join('; ')}.`, 'NINGUNO');
  const local = designMd === undefined ? null : resolve(raiz, designMd);
  if (local && !(existsSync(local) && readFileSync(local, 'utf8').trim())) throw fail(`${designMd} no existe o está vacío.`, 'DESIGN_MD');

  const id = proyectoCanvas(previo, { feature, raiz, settings });
  const herramienta = comprobar();
  if (!herramienta.ok) throw falta(herramienta);
  const proyecto = { id, url: urlProyecto(id) };
  const c = {
    feature, carpeta, raiz, id, traer: lector(join(raiz, carpeta)), avisos: [], cargados: new Set(), hechas: new Map(),
    registro: { version: 1, proyecto, conversacion: null, turno: null, pantallas: {}, historial: [], ficheros: {}, artboards: {}, ...previo },
  };
  try {
    if (!esCanvas(leerProyecto(id))) throw fail(`El proyecto ${id} de ${settings} no existe, no es de esta cuenta o no es de tipo Canvas. No se ha subido nada.`, 'CANVAS_NO_VALE');
    colocar(c, filas);
  } catch (e) {
    throw comoFalta(e, herramienta.version);
  }

  const { corte, no_subidos: fallos, ...hecho } = subirTodas(c, suben, local);
  // Un estado sin su fichero se avisa, pero no impide el cambio: es lo que dice --comprobar.
  const completa = !fallos.length && (enSuSitio || sinLosQueFaltan || faltan.every((f) => f.estado !== undefined));
  if (completa) {
    apuntarPantallas(c, filas);
    const estados = suben.filter((p) => p.estado !== undefined).length;
    Object.assign(c.registro, { proveedor: 'stitch', proyecto, sin_subir: faltan });
    c.registro.historial.push({ fecha: new Date().toISOString(), accion: 'migrada', detalle: `${suben.length - estados} artboards y ${estados} estados`, de, a: 'stitch', proveedor: 'stitch' });
    guardarRegistro(c);
  }
  return {
    feature,
    estado: completa ? 'migrada' : 'sin terminar',
    mensaje: completa
      ? 'La feature está en Stitch. Su lienzo de Claude no ha cambiado.'
      : `La feature sigue en ${enSuSitio ? 'Stitch, con algo sin subir' : 'Claude Design'}. Arregla lo que falta y repite la orden: sube solo eso.`,
    proveedor: completa || enSuSitio ? 'stitch' : de,
    proyecto,
    ...hecho,
    no_subidos: [...fallos, ...faltan],
    avisos: c.avisos,
    ...(SIN_SESION.has(corte?.code) ? { orden: ORDENES.entrar } : {}),
  };
}

// ── Volver a Claude Design (UC-16806) ────────────────────────────────────

// Lo que el lienzo de Claude no tiene: las pantallas hechas en Stitch y las vistas que se corrigieron allí.
function soloDeStitch({ feature, raiz, carpeta, lienzo, registro }) {
  const { artboards = {}, pantallas = {} } = registro ?? {};
  const vivos = Object.entries(lienzo.artboards ?? {}).filter(([, a]) => a && !a.retirado);
  const suyas = new Set(vivos.map(([id]) => basename(viewName(id), '.html')));
  const traer = lector(join(raiz, carpeta));
  return {
    solo_en_stitch: Object.entries(pantallas).filter(([slug, p]) => p.estado === 'hecha' && !suyas.has(slug)).map(([slug, p]) => ({
      pantalla: slug, titulo: p.titulo, fichero: p.fichero,
      vistas: nombresDe({ registro }, slug).map(([, nombre]) => `${carpeta}/${nombre}.html`).filter((v) => existsSync(join(raiz, v))),
    })),
    // El import no reescribe una vista que ya está, aunque sea otra: hay que borrarla antes.
    cambiadas_en_stitch: vivos.filter(([id, a]) => {
      const disco = artboards[id]?.subido && a.vista && traer(a.vista);
      return disco && sha256(disco) !== (a.huella_vista ?? artboards[id].huella_disco);
    }).map(([id, a]) => ({ id, titulo: a.titulo ?? null, antes: `borra ${carpeta}/${a.vista}`, orden: `/design-review import ${feature} ${id}` })),
  };
}

// Deja la feature en su lienzo de Claude Design. No llama a Stitch ni borra nada allí.
export function volver({ feature, raiz = process.cwd(), settings = SETTINGS }) {
  const carpeta = carpetaDe(feature);
  if (!existsSync(join(raiz, carpeta, MANIFEST))) throw fail(`«${feature}» no tiene adónde volver: no está ${carpeta}/${MANIFEST}, el registro de su lienzo de Claude Design.`, 'SIN_LIENZO');
  const lienzo = leerLienzo(feature, raiz);
  const { proveedor: de } = proveedorDe({ feature, raiz, settings });
  const registro = leerRegistro(feature, raiz);
  const informe = { feature, proveedor: 'claude_design', lienzo: lienzo.url ?? null, ...soloDeStitch({ feature, raiz, carpeta, lienzo, registro }) };
  if (de === 'claude_design') return { ...informe, estado: 'ya estaba', mensaje: 'Esta feature ya está en Claude Design: no ha cambiado nada.' };

  const { turno } = registro;
  if (turno) {
    const orden = turno.tipo === 'correccion' ? 'corregir' : 'encargo';
    throw fail(`Hay un encargo del agente de Stitch sin recoger, el de «${registro.pantallas?.[turno.pantalla]?.titulo ?? turno.pantalla}». Repite antes la misma orden, «stitch.mjs ${orden}», para recogerlo, y después vuelve.`, 'TURNO');
  }
  registro.proveedor = 'claude_design';
  (registro.historial ??= []).push({
    fecha: new Date().toISOString(), accion: 'vuelta', de, a: 'claude_design', proveedor: 'claude_design',
    detalle: `${informe.solo_en_stitch.length} pantallas solo en Stitch y ${informe.cambiadas_en_stitch.length} vistas cambiadas`,
  });
  guardarRegistro({ raiz, carpeta, registro });
  return { ...informe, estado: 'devuelta', mensaje: 'La feature vuelve a su lienzo de Claude Design. En Stitch no se ha borrado nada.' };
}
