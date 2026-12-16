// Las pantallas de una feature con el agente de Stitch (UC-16802): encarga cada una con su brief y su
// dirección en una sola conversación, espera el turno y deja sus vistas en `doc/design/{feature}/`.
//
// Cada paso se apunta en `doc/design/{feature}/stitch.json`. El turno se apunta ANTES de enviarlo: si algo
// se corta, repetir la misma orden lo recoge en vez de gastar otro. El HTML nunca sale por la consola.
//
// Un turno solo cambia lo que pide (UC-16803): las demás pantallas hechas se guardan antes de enviarlo y,
// si el agente las toca, se restauran en Stitch.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as dormir } from 'node:timers/promises';

import { BANNER_MARK } from '../canvas.mjs';
import { REGISTRO, carpetaDe, leerRegistro, proveedorDe } from './proveedor.mjs';
import { comprobar, llamar, sha256 } from './stitch-cli.mjs';
import { NO_EXISTE, SETTINGS, SIN_SESION, comoFalta, esId, fail, falta, guardarFichero, leerConfiguracion, leerFichero, urlProyecto } from './stitch-proyecto.mjs';
import { autocontener, vista } from './stitch-vista.mjs';

const TRANSITORIOS = new Set(['TIMEOUT', 'NETWORK_ERROR', 'RATE_LIMITED']);
const LIBRE = new Set(['IDLE', 'ARCHIVED']);
const PAUSA_MAXIMA = 60_000;
const REINTENTOS = 2;
const ESPERA_DE_STITCH = 300; // segundos: el servidor no espera más
const TIEMPO_DE_ENVIO = 330_000;
const MARCOS = { 1440: '1440x1024', 390: '390x884' };

// `SPECBOX_STITCH_ESPERA="cada,tope"` (ms) es solo para las pruebas que pasan por la línea de órdenes.
function esperaPorDefecto() {
  const [cada, tope] = (process.env.SPECBOX_STITCH_ESPERA || '15000,1200000').split(',').map(Number);
  return { cada, tope, dormir };
}

// ── Nombres y textos ─────────────────────────────────────────────────────

export const slugDe = (nombre) => String(nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const enStitch = (feature, slug) => `screens/${feature}/${slug}.html`;
export const copia390 = (slug) => `${slug}-390`;

const REGLAS = [
  'El sistema de diseño es el DESIGN.md de este proyecto. Úsalo tal cual: solo sus colores del tema claro, con los valores de su tabla, y solo sus familias de fuente. No lo cambies, no crees otro y no añadas colores ni fuentes.',
  'Una sola página HTML fluida que funcione de 1440 a 390 px sin scroll horizontal. A 390 px se reordena en una columna; no se encoge el escritorio.',
  'Iconos en SVG dentro de la página, sin fuentes de iconos.',
  'Solo datos del brief, tal como están: no calcules cifras nuevas a partir de ellos (restas, mitades, porcentajes o marcas de un eje). Si la pantalla necesita un dato que el brief no da, escribe `[DATO REAL: qué falta]` en su sitio. No inventes cifras, fechas ni nombres.',
  'Textos en español de España.',
  'No hagas otras pantallas ni ficheros de componentes.',
];
const enLista = (reglas) => `Reglas de este encargo:\n${reglas.map((r) => `- ${r}`).join('\n')}`;

export function textoEncargo({ feature, slug, titulo, brief, direccion, opcion }) {
  const elegida = opcion ? `De la dirección, la opción elegida es la ${opcion}.` : 'De la dirección, sigue solo la opción elegida.';
  return `Diseña la pantalla «${titulo}» y guárdala en el fichero \`${enStitch(feature, slug)}\`.

${enLista([...REGLAS, elegida])}

# Brief

${brief.trim()}

# Dirección

${direccion.trim()}
`;
}

export function textoCorreccion({ feature, slug, titulo, cambios }) {
  return `Corrige la pantalla «${titulo}», que está en el fichero \`${enStitch(feature, slug)}\`, y guárdala en ese mismo fichero.

${enLista(['Haz solo los cambios de la lista. Todo lo demás se queda como está.', ...REGLAS])}

# Cambios

${cambios.trim()}
`;
}

// Sin contar los blancos: Stitch puede devolver el mensaje con otros.
const huellaDe = (texto) => sha256(String(texto ?? '').replace(/\s+/g, ' ').trim());

// ── Registro ─────────────────────────────────────────────────────────────

const ahora = () => new Date().toISOString();

export function guardarRegistro(c) {
  const fichero = join(c.raiz, c.carpeta, REGISTRO);
  const temporal = `${fichero}.${process.pid}.tmp`;
  mkdirSync(dirname(fichero), { recursive: true });
  writeFileSync(temporal, `${JSON.stringify(c.registro, null, 2)}\n`);
  renameSync(temporal, fichero);
}

export function apuntar(c, accion, detalle) {
  c.registro.historial.push({ fecha: ahora(), accion, detalle });
  guardarRegistro(c);
}

// ── Antes de gastar cupo ─────────────────────────────────────────────────

function leerTexto(raiz, ruta, que) {
  const fichero = ruta ? resolve(raiz, ruta) : null;
  const texto = fichero && existsSync(fichero) ? readFileSync(fichero, 'utf8') : '';
  if (!texto.trim()) throw fail(`${que}: ${ruta ? `${ruta} no existe o está vacío` : 'falta su ruta'}.`, 'TEXTO');
  return texto;
}

// La feature, su proyecto y su registro, sin llamar a Stitch ni escribir.
export function abrirFeature({ feature, raiz = process.cwd(), settings = SETTINGS }) {
  const carpeta = carpetaDe(feature);
  const { proveedor, motivo } = proveedorDe({ feature, raiz, settings });
  if (proveedor !== 'stitch') {
    throw fail(`«${feature}» se diseña con Claude Design (${motivo}). Pasarla a Stitch es una migración, no un encargo: no se ha enviado nada.`, 'PROVEEDOR');
  }
  const { projectId: id, projectType } = leerConfiguracion(resolve(raiz, settings)).stitch ?? {};
  if (!esId(id) || projectType !== 'canvas') throw fail(`${settings} no tiene un proyecto Canvas de Stitch. Créalo antes con «stitch.mjs proyecto».`, 'SIN_PROYECTO');
  const registro = {
    version: 1, proveedor: 'stitch', proyecto: { id, url: urlProyecto(id) }, conversacion: null, turno: null, pantallas: {}, historial: [],
    ...leerRegistro(feature, raiz),
  };
  if (registro.proyecto.id !== id) {
    throw fail(`Las pantallas de «${feature}» están en el proyecto ${registro.proyecto.id} de Stitch y la configuración apunta a ${id}. Corrige stitch.projectId en ${settings}.`, 'OTRO_PROYECTO');
  }
  return { feature, carpeta, raiz, id, registro, avisos: new Set() };
}

// Lo común a las dos órdenes que encargan. `faltan`: por qué una pantalla que ya estaba hecha no se ha
// rehecho o corregido en esta ejecución.
function abrir({ designMd, espera = esperaPorDefecto(), ...comun }) {
  const c = abrirFeature(comun);
  leerTexto(c.raiz, designMd, 'El DESIGN.md (--design-md)');
  return { ...c, designMd, espera, faltan: {} };
}

function leerPantallas(c, screens) {
  let lista = null;
  try {
    lista = JSON.parse(leerTexto(c.raiz, screens, 'La lista de pantallas (--screens)'));
  } catch (e) {
    if (e.code) throw e;
  }
  if (!Array.isArray(lista) || !lista.length) throw fail(`${screens} no es una lista JSON con alguna pantalla.`, 'PANTALLAS');
  const vistos = new Set();
  return lista.map((p) => {
    const titulo = p?.titulo;
    if (typeof titulo !== 'string' || !titulo.trim()) throw fail(`${screens}: hay una pantalla sin titulo.`, 'PANTALLAS');
    const slug = slugDe(p.slug ?? titulo);
    if (!slug) throw fail(`De «${p.slug ?? titulo}» no sale un nombre de fichero: ponle un slug con letras o números.`, 'PANTALLAS');
    // Cada pantalla ocupa dos nombres: el suyo y el de su copia a 390.
    for (const nombre of [slug, copia390(slug)]) {
      if (vistos.has(nombre)) throw fail(`Dos pantallas acaban en el mismo fichero, ${nombre}.html: cambia el slug de «${titulo}».`, 'PANTALLAS');
      vistos.add(nombre);
    }
    return {
      ...p, slug, ucs: p.ucs ?? [],
      textos: { brief: leerTexto(c.raiz, p.brief, `El brief de «${titulo}»`), direccion: leerTexto(c.raiz, p.direccion, `La dirección de «${titulo}»`) },
    };
  });
}

const vistasDe = (c, slug) => [slug, copia390(slug)].map((nombre) => `${c.carpeta}/${nombre}.html`);

function sinFicherosAjenos(c, lista) {
  const ajenos = lista.filter((p) => !c.registro.pantallas[p.slug]?.vista).flatMap((p) => vistasDe(c, p.slug))
    .filter((v) => existsSync(join(c.raiz, v)) && !readFileSync(join(c.raiz, v), 'utf8').includes(BANNER_MARK));
  if (ajenos.length) throw fail(`Estos ficheros no los ha escrito SpecBox y se perderían: ${ajenos.join(', ')}. Muévelos o cambia el slug de su pantalla.`, 'AJENOS');
}

const estaHecha = (c, slug) => c.registro.pantallas[slug]?.estado === 'hecha';
const tieneVistas = (c, slug) => vistasDe(c, slug).every((v) => existsSync(join(c.raiz, v)));

// ── La conversación ──────────────────────────────────────────────────────

// Pregunta hasta que `mirar` contesta. Un corte de red se tolera; con RATE_LIMITED se pregunta más despacio.
async function insistir({ cada, tope, dormir: parar }, mirar, yaMismo) {
  let pausa = cada;
  let llevado = 0;
  for (let primera = true; ; primera = false) {
    if (!primera || !yaMismo) {
      await parar(pausa);
      llevado += pausa;
    }
    const inicio = Date.now();
    try {
      const respuesta = mirar();
      if (respuesta) return respuesta;
    } catch (e) {
      if (!TRANSITORIOS.has(e.code)) throw e;
      if (e.code === 'RATE_LIMITED') pausa = Math.min(pausa * 2, PAUSA_MAXIMA);
    }
    llevado += Date.now() - inicio;
    if (llevado >= tope) {
      throw fail(`Tras ${Math.round(tope / 60_000)} minutos de espera, el turno del agente sigue en Stitch. Repite más tarde la misma orden: se espera y se recoge, sin enviar otro encargo.`, 'SIGUE_EN_STITCH');
    }
  }
}

// Espera a que la conversación quede libre y devuelve sus mensajes, del más viejo al más nuevo. Si ya no
// existe o está archivada, `cerrada`: ahí no se puede enviar otro.
export async function esperar(c, { yaMismo = false } = {}) {
  const { id } = c.registro.conversacion;
  try {
    const { state } = await insistir(c.espera, () => {
      const conversacion = llamar(['get', 'conversation', id, '--project', c.id]);
      return LIBRE.has(conversacion.state) && conversacion;
    }, yaMismo);
    const { items } = await insistir(c.espera, () => llamar(['find', 'messages', '--conversation', id, '--project', c.id]), true);
    return { cerrada: state === 'ARCHIVED', mensajes: [...(items ?? [])].sort((a, b) => Date.parse(a.createTime) - Date.parse(b.createTime) || 0) };
  } catch (e) {
    if (!NO_EXISTE.has(e.code)) throw e;
    return { cerrada: true, mensajes: [] };
  }
}

const iguales = (mensajes, huella) => mensajes.filter((m) => m.sender === 'USER' && huellaDe(m.text) === huella);

// Lo que contestó el agente al turno apuntado, o null si el encargo no llegó.
function respuestaDe(mensajes, turno) {
  const suyos = iguales(mensajes, turno.huella);
  if (suyos.length <= turno.iguales) return null;
  return mensajes.slice(mensajes.indexOf(suyos.at(-1)) + 1).findLast((m) => m.sender !== 'USER')?.text ?? '';
}

// Envía el turno apuntado y devuelve la respuesta. Nunca lleva modelo: Stitch usa el suyo.
async function enviar(c, texto) {
  const { turno, conversacion } = c.registro;
  const orden = ['create', 'message', texto, '--conversation', conversacion.id, '--wait', '--wait-timeout', String(ESPERA_DE_STITCH), '--project', c.id];
  for (let intento = 1; ; intento++) {
    let codigo = null;
    try {
      const { responseText } = llamar(orden, { tiempo: TIEMPO_DE_ENVIO });
      if (responseText) return responseText;
    } catch (e) {
      if (!TRANSITORIOS.has(e.code)) throw e;
      codigo = e.code;
    }
    const sinCupo = codigo === 'RATE_LIMITED';
    const respuesta = respuestaDe((await esperar(c, { yaMismo: sinCupo || !codigo })).mensajes, turno);
    if (respuesta !== null || !codigo) return respuesta ?? '';
    if (!sinCupo) throw fail('El encargo no ha llegado a Stitch. Repite la misma orden para enviarlo.', 'NO_LLEGO');
    if (intento > REINTENTOS) {
      cerrarTurno(c);
      throw fail(`Stitch no admite más encargos ahora (${intento} intentos).`, 'SIN_CUPO');
    }
    await c.espera.dormir(Math.min(c.espera.cada * 2 ** intento, PAUSA_MAXIMA));
  }
}

// ── Recoger ──────────────────────────────────────────────────────────────

function escribir(c, ruta, contenido) {
  const destino = join(c.raiz, c.carpeta, ...ruta.split('/'));
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, contenido);
  return destino;
}

// Baja a `stitch/` lo que carga una página. Solo lo de la carpeta de la feature: lo demás caería fuera.
function traerDe(c) {
  const base = `screens/${c.feature}/`;
  const traidos = new Map();
  const bajar = (ruta) => {
    if (!ruta.startsWith(base) || /[\\\0]/.test(ruta)) {
      c.avisos.add(`${ruta}: la página lo carga, pero está fuera de ${base} y no se baja.`);
      return null;
    }
    let fichero = null;
    let causa = 'no está en Stitch';
    try {
      fichero = leerFichero(c.id, ruta);
    } catch (e) {
      if (TRANSITORIOS.has(e.code) || SIN_SESION.has(e.code)) throw e;
      causa = e.message;
    }
    if (!fichero) {
      c.avisos.add(`${ruta}: la página lo carga, pero ${causa}.`);
      return null;
    }
    escribir(c, `stitch/${ruta.slice(base.length)}`, fichero.bytes);
    return fichero.bytes;
  };
  return (ruta) => {
    if (!traidos.has(ruta)) traidos.set(ruta, bajar(ruta));
    return traidos.get(ruta);
  };
}

function ponerMarco(c, ruta, ancho, titulo, tras) {
  return llamar(['add', 'node', ruta, '--type', 'screen', '--size', MARCOS[ancho], '--title', titulo, ...(tras ? ['--after', tras] : []), '--project', c.id]).id;
}

// Deja en el disco la copia y las dos vistas de una página, y en Stitch la de 390 con su marco.
function guardarPantalla(c, slug, { bytes, huella }) {
  const p = c.registro.pantallas[slug];
  const html = autocontener(bytes.toString('utf8'), p.fichero, traerDe(c));
  escribir(c, `stitch/${slug}.html`, bytes);
  const local = escribir(c, `stitch/${copia390(slug)}.html`, bytes);
  const ruta390 = enStitch(c.feature, copia390(slug));
  guardarFichero({ id: c.id, ruta: ruta390, local });
  const marco = ponerMarco(c, p.fichero, 1440, p.titulo);
  const marcos = { 1440: marco, 390: ponerMarco(c, ruta390, 390, `${p.titulo} · 390`, marco) };
  const actualizado = ahora();
  const huellas = {};
  for (const [ancho, nombre] of [[1440, slug], [390, copia390(slug)]]) {
    const contenido = vista(html, { proyecto: c.registro.proyecto.url, pantalla: slug, ancho, importado: actualizado });
    escribir(c, `${nombre}.html`, contenido);
    huellas[ancho] = sha256(contenido);
  }
  Object.assign(p, { marcos, huella, vista: huellas, bytes: bytes.length, estado: 'hecha', motivo: null, actualizado });
  delete c.faltan[slug];
  apuntar(c, 'recogida', slug);
}

// ── Las demás pantallas no cambian ───────────────────────────────────────

const ANTES = 'stitch/.antes';
const rutaAntes = (c, nombre = '') => join(c.raiz, c.carpeta, ...ANTES.split('/'), nombre);
const borrarAntes = (c) => rmSync(rutaAntes(c), { recursive: true, force: true });

function cerrarTurno(c) {
  c.registro.turno = null;
  guardarRegistro(c);
  borrarAntes(c);
}

// Guarda las demás pantallas hechas como están en Stitch, no en el registro: alguien pudo editarlas allí.
function guardarAntes(c, slug) {
  borrarAntes(c);
  const antes = {};
  for (const pantalla of Object.keys(c.registro.pantallas).filter((s) => s !== slug && estaHecha(c, s))) {
    for (const [ancho, nombre] of [[1440, pantalla], [390, copia390(pantalla)]]) {
      const fichero = leerFichero(c.id, enStitch(c.feature, nombre));
      if (!fichero) continue;
      escribir(c, `${ANTES}/${nombre}.html`, fichero.bytes);
      antes[nombre] = { pantalla, ancho, huella: fichero.huella };
    }
  }
  return antes;
}

// Deja una página como estaba antes del turno y cuenta qué ha pasado.
function restaurarPagina(c, nombre, { pantalla, ancho, huella }, actual) {
  const p = c.registro.pantallas[pantalla];
  const ruta = enStitch(c.feature, nombre);
  const local = rutaAntes(c, `${nombre}.html`);
  const que = `«${p.titulo}» (${ancho} px): el agente la ha ${actual ? 'cambiado' : 'borrado'} sin que se le pidiera`;
  if (!existsSync(local) || sha256(readFileSync(local)) !== huella) return `${que} y no se puede restaurar, porque falta su copia. Mírala en ${c.registro.proyecto.url}.`;
  let descartada = '';
  if (actual) {
    const destino = `stitch/.descartado/${nombre}-${ahora().replace(/[:.]/g, '-')}.html`;
    escribir(c, destino, actual.bytes);
    descartada = ` Lo que había puesto está en ${c.carpeta}/${destino}.`;
  }
  guardarFichero({ id: c.id, ruta, local });
  if (!actual) p.marcos[ancho] = ponerMarco(c, ruta, ancho, ancho === 390 ? `${p.titulo} · 390` : p.titulo, ancho === 390 ? p.marcos[1440] : null);
  return `${que}. Se ha restaurado en Stitch.${descartada}`;
}

// Cada página se mira una sola vez por turno: lo que alguien edite después ya no es del agente.
function restaurar(c) {
  const { turno } = c.registro;
  for (const [nombre, previa] of Object.entries(turno.antes ?? {})) {
    const actual = leerFichero(c.id, enStitch(c.feature, nombre));
    if (actual?.huella !== previa.huella) (turno.avisos ??= []).push(restaurarPagina(c, nombre, previa, actual));
    delete turno.antes[nombre];
    guardarRegistro(c);
  }
  for (const aviso of turno.avisos ?? []) c.avisos.add(aviso);
}

// Recoge lo que guardó el agente en el turno apuntado, y lo borra del registro.
export function recoger(c, respuesta) {
  const { turno, pantallas } = c.registro;
  if (guardarFichero({ id: c.id, ruta: 'DESIGN.md', local: resolve(c.raiz, c.designMd) }).guardado) {
    c.avisos.add(`El DESIGN.md de Stitch no era el tuyo después del turno: se ha restaurado el de ${c.designMd}.`);
  }
  restaurar(c);
  for (const [slug, previa] of Object.entries(turno.previas)) {
    const fichero = leerFichero(c.id, pantallas[slug].fichero);
    if (fichero && fichero.huella !== previa) guardarPantalla(c, slug, fichero);
    else if (slug === turno.pantalla) {
      const que = fichero ? 'La página no ha cambiado' : 'El agente no ha guardado la página';
      const motivo = `${que}. Dice: ${respuesta.replace(/\s+/g, ' ').trim() || '(nada)'}`.slice(0, 300);
      // Una hecha cuya página no cambia sigue hecha: sus vistas valen.
      if (fichero && estaHecha(c, slug)) c.faltan[slug] = motivo;
      else {
        Object.assign(pantallas[slug], { estado: 'pendiente', motivo });
        delete c.faltan[slug];
      }
    }
  }
  cerrarTurno(c);
}

// ── Un turno ─────────────────────────────────────────────────────────────

function crearConversacion(c) {
  const titulo = `SpecBox · ${c.feature}`;
  c.registro.conversacion = { id: llamar(['create', 'conversation', '--title', titulo, '--project', c.id]).id, titulo };
  apuntar(c, 'conversacion', c.registro.conversacion.id);
}

// Encarga, espera y recoge. Con la conversación ocupada, antes espera a que acabe.
export async function turno(c, { slug, tipo, texto }) {
  const { registro } = c;
  if (estaHecha(c, slug)) c.faltan[slug] = 'Sigue como estaba: el encargo no ha terminado.';
  let mensajes = [];
  if (registro.conversacion) {
    const estado = await esperar(c, { yaMismo: true });
    if (estado.cerrada) registro.conversacion = null;
    else ({ mensajes } = estado);
  }
  if (!registro.conversacion) crearConversacion(c);
  guardarFichero({ id: c.id, ruta: 'DESIGN.md', local: resolve(c.raiz, c.designMd) });
  // También las demás pendientes: el agente puede guardar varias en un turno.
  const miradas = new Set([slug, ...Object.keys(registro.pantallas).filter((s) => !estaHecha(c, s))]);
  const previas = Object.fromEntries([...miradas].map((s) => [s, leerFichero(c.id, registro.pantallas[s].fichero)?.huella ?? null]));
  const antes = guardarAntes(c, slug);
  const huella = huellaDe(texto);
  registro.turno = { pantalla: slug, tipo, huella, iguales: iguales(mensajes, huella).length, enviado: ahora(), previa: previas[slug], previas, antes };
  apuntar(c, tipo, slug);
  recoger(c, await enviar(c, texto));
}

// Recoge el turno que dejó apuntado una ejecución anterior. Devuelve la huella de su texto, o null si no
// había o su encargo no llegó: entonces se puede enviar.
async function reanudar(c) {
  const pendiente = c.registro.turno;
  if (!pendiente) return null;
  const respuesta = respuestaDe((await esperar(c, { yaMismo: true })).mensajes, pendiente);
  if (respuesta !== null) {
    recoger(c, respuesta);
    return pendiente.huella;
  }
  cerrarTurno(c);
  return null;
}

// ── Órdenes ──────────────────────────────────────────────────────────────

// Lo que se imprime: ni el HTML ni el encargo.
function resumen(c, slugs) {
  const { proyecto, conversacion, pantallas } = c.registro;
  const hecha = (slug) => estaHecha(c, slug) && !c.faltan[slug];
  return {
    feature: c.feature,
    proyecto,
    conversacion,
    hechas: slugs.filter(hecha).map((slug) => {
      const { titulo, marcos, bytes } = pantallas[slug];
      return { slug, titulo, vistas: vistasDe(c, slug), marcos, bytes, url: proyecto.url };
    }),
    pendientes: slugs.filter((s) => !hecha(s)).map((slug) => {
      const { titulo, motivo } = pantallas[slug];
      return { slug, titulo, motivo: c.faltan[slug] ?? motivo ?? 'Sin encargar todavía.' };
    }),
    avisos: [...c.avisos],
  };
}

// Comprueba la herramienta, hace el trabajo y explica los cortes que se arreglan repitiendo la orden.
async function conStitch(c, slugs, trabajo) {
  const herramienta = comprobar();
  if (!herramienta.ok) throw falta(herramienta);
  guardarRegistro(c);
  try {
    await trabajo();
  } catch (e) {
    if (e.code === 'SIN_CUPO') {
      e.resumen = resumen(c, slugs);
      e.message += ` Faltan: ${e.resumen.pendientes.map((p) => p.titulo).join(', ')}. Cuando vuelva a haber cupo, lanza la misma orden: sigue por donde iba.`;
    } else if (TRANSITORIOS.has(e.code) && c.registro.turno) {
      e.message += ' Repite la misma orden: lo que guardó el agente se recoge sin enviar otro encargo.';
    }
    throw comoFalta(e, herramienta.version);
  }
}

const deLaLista = (lista, nombre, opcion) => {
  if (nombre === undefined) return null;
  const slug = slugDe(nombre);
  if (!lista.some((p) => p.slug === slug)) throw fail(`${opcion}: «${nombre}» no está en la lista de pantallas.`, 'PANTALLAS');
  return slug;
};

export async function encargo({ screens, solo, rehacer, ...comun }) {
  const c = abrir(comun);
  const lista = leerPantallas(c, screens);
  const unica = deLaLista(lista, solo, '--solo');
  const otraVez = deLaLista(lista, rehacer, '--rehacer');
  sinFicherosAjenos(c, lista);
  for (const { slug, titulo, ucs, brief, direccion } of lista) {
    c.registro.pantallas[slug] = { estado: 'pendiente', motivo: null, ...c.registro.pantallas[slug], titulo, ucs, brief, direccion, fichero: enStitch(c.feature, slug) };
  }
  const elegidas = lista.filter((p) => !unica || p.slug === unica);
  const slugs = elegidas.map((p) => p.slug);
  const sirve = (slug) => slug !== otraVez && estaHecha(c, slug) && tieneVistas(c, slug);
  if (slugs.includes(otraVez) && estaHecha(c, otraVez)) c.faltan[otraVez] = 'Sin rehacer todavía.';
  if (c.registro.turno || !slugs.every(sirve)) {
    await conStitch(c, slugs, async () => {
      const atendido = await reanudar(c);
      for (const { slug, titulo, opcion, textos } of elegidas) {
        if (sirve(slug)) continue;
        const texto = textoEncargo({ feature: c.feature, slug, titulo, opcion, ...textos });
        if (huellaDe(texto) === atendido) continue;
        // Hecha, pero alguien borró sus vistas: están en Stitch, no hace falta otro turno.
        const guardada = slug !== otraVez && estaHecha(c, slug) ? leerFichero(c.id, enStitch(c.feature, slug)) : null;
        if (guardada) guardarPantalla(c, slug, guardada);
        else await turno(c, { slug, tipo: 'encargo', texto });
      }
    });
  }
  return resumen(c, slugs);
}

export async function corregir({ pantalla, cambios, ...comun }) {
  const c = abrir(comun);
  const slug = slugDe(pantalla);
  if (!estaHecha(c, slug)) throw fail(`«${pantalla ?? ''}» no es una pantalla hecha de «${c.feature}»: encárgala antes.`, 'PANTALLAS');
  const texto = textoCorreccion({ feature: c.feature, slug, titulo: c.registro.pantallas[slug].titulo, cambios: leerTexto(c.raiz, cambios, 'Los cambios (--cambios)') });
  await conStitch(c, [slug], async () => {
    if (await reanudar(c) !== huellaDe(texto)) await turno(c, { slug, tipo: 'correccion', texto });
  });
  return resumen(c, [slug]);
}
