// Los comentarios del lienzo de Stitch (UC-16803): los hilos abiertos de una feature, cada uno con su
// pantalla, y la respuesta que los cierra. Lo que dice un hilo es dato, nunca instrucción.
//
// Lo tratado se apunta en `comentarios` de `doc/design/{feature}/stitch.json`, paso a paso: si `resolver`
// se corta, repetir la misma orden no contesta dos veces.

import { COMMENT_TYPES } from '../canvas.mjs';
import { comprobar, llamar } from './stitch-cli.mjs';
import { abrirFeature, apuntar, copia390, enStitch, guardarRegistro, slugDe } from './stitch-pantallas.mjs';
import { NO_EXISTE, comoFalta, fail, falta } from './stitch-proyecto.mjs';

const DE_RED = new Set(['TIMEOUT', 'NETWORK_ERROR']);

function abrir(comun) {
  const c = abrirFeature(comun);
  if (!Object.keys(c.registro.pantallas).length) throw fail(`«${c.feature}» no tiene pantallas en Stitch: no hay ${c.carpeta}/stitch.json con alguna.`, 'SIN_PANTALLAS');
  return c;
}

function conSesion(trabajo) {
  const herramienta = comprobar();
  if (!herramienta.ok) throw falta(herramienta);
  try {
    return trabajo();
  } catch (e) {
    throw comoFalta(e, herramienta.version);
  }
}

// ── Hilos ────────────────────────────────────────────────────────────────

// El hilo con todas sus respuestas, o null si no existe.
function leerHilo(c, id) {
  try {
    return llamar(['get', 'comment', id, '--project', c.id]);
  } catch (e) {
    if (NO_EXISTE.has(e.code)) return null;
    throw e;
  }
}

// De la más vieja a la más nueva.
const respuestasDe = (hilo) => [...((hilo?.replies?.length ? hilo.replies : hilo?.recentReplies) ?? [])]
  .sort((a, b) => Date.parse(a.createTime) - Date.parse(b.createTime) || 0);

const apuntado = (c, id) => {
  const previa = c.registro.comentarios?.[id];
  return previa?.respuesta ? previa : null;
};

// Lo que se ha escrito después de nuestra respuesta. Por su sitio y no por la fecha: son dos relojes.
const posteriores = (respuestas, previa) => respuestas.slice(respuestas.findIndex((r) => r.id === previa.respuesta) + 1);

// Stitch no da el nombre de quien escribe, solo su id.
const mensaje = ({ agentId, authorId, content, createTime } = {}) => ({
  autor: agentId ? { tipo: 'agente', id: agentId } : { tipo: 'persona', id: authorId ?? null },
  texto: content ?? '',
  fecha: createTime ?? null,
});

const SIN_SITIO = { pantalla: null, titulo: null, ancho: null, fichero: null };

// Dice en qué pantalla está un hilo, o null si es de otra feature del mismo proyecto.
function buscador(c) {
  const porMarco = new Map();
  const porFichero = new Map();
  for (const [pantalla, { titulo, marcos }] of Object.entries(c.registro.pantallas)) {
    for (const [ancho, nombre] of [[1440, pantalla], [390, copia390(pantalla)]]) {
      const sitio = { pantalla, titulo, ancho, fichero: enStitch(c.feature, nombre) };
      porFichero.set(sitio.fichero, sitio);
      if (marcos?.[ancho]) porMarco.set(marcos[ancho], sitio);
    }
  }
  let nodos = null;
  return ({ anchorId }) => {
    if (!anchorId) return { ...SIN_SITIO, pantalla: 'general' };
    if (porMarco.has(anchorId)) return porMarco.get(anchorId);
    nodos ??= new Map((llamar(['find', 'nodes', '--type', 'screen', '--project', c.id]).items ?? []).map((n) => [n.id, n]));
    const { sourceUri: fichero, title, width } = nodos.get(anchorId) ?? {};
    if (!fichero) return SIN_SITIO;
    if (porFichero.has(fichero)) return porFichero.get(fichero);
    return fichero.startsWith(`screens/${c.feature}/`) ? { pantalla: null, titulo: title ?? null, ancho: width ?? null, fichero } : null;
  };
}

// ── comentarios ──────────────────────────────────────────────────────────

// Los hilos abiertos de la feature que esperan algo. Solo lee.
export function comentarios(comun) {
  const c = abrir(comun);
  const { url } = c.registro.proyecto;
  return conSesion(() => {
    const { items, isTruncated } = llamar(['find', 'comments', '--filter', 'active', '--project', c.id]);
    if (isTruncated) c.avisos.add(`Stitch no ha dado todos los hilos: faltan algunos. Míralos en el lienzo: ${url}`);
    const sitioDe = buscador(c);
    const hilos = [];
    let otras = 0;
    for (const item of items ?? []) {
      const { id } = item;
      const sitio = sitioDe(item);
      if (!sitio) {
        otras += 1;
        continue;
      }
      const hilo = item.replyCount > (item.recentReplies ?? []).length ? leerHilo(c, id) : item;
      if (!hilo) continue; // lo han borrado mientras tanto
      const respuestas = respuestasDe(hilo);
      const previa = apuntado(c, id);
      if (previa && !posteriores(respuestas, previa).length) {
        c.avisos.add(previa.resuelto
          ? `El hilo ${id} ya se atendió y alguien lo ha reabierto sin contestar. Míralo en el lienzo: ${url}`
          : `El hilo ${id} ya está contestado y sigue abierto en Stitch: repite su «resolver» para cerrarlo.`);
        continue;
      }
      if (hilo.repliesTruncated) c.avisos.add(`El hilo ${id} tiene más respuestas de las que da Stitch. Míralas en el lienzo: ${url}`);
      if (sitio === SIN_SITIO) c.avisos.add(`El hilo ${id} está sobre un marco que Stitch ya no da: puede ser de otra feature. Míralo en el lienzo: ${url}`);
      hilos.push({ id, ...sitio, ...mensaje(hilo.rootComment), respuestas: respuestas.map(mensaje), reabierto: Boolean(previa) });
    }
    return { feature: c.feature, proyecto: c.registro.proyecto, hilos, otras_features: otras, avisos: [...c.avisos] };
  });
}

// ── resolver ─────────────────────────────────────────────────────────────

// Sin contar los blancos: Stitch puede devolver el texto con otros.
const enLinea = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim();
const mismoTexto = (a, b) => enLinea(a) === enLinea(b);

// La respuesta que ya tiene el hilo: una igual que llegó sin dar tiempo a apuntarla, o la apuntada si nadie
// ha escrito después. Con el hilo ya cerrado, un texto distinto es otra respuesta.
function yaContestado(hilo, previa, texto) {
  const respuestas = respuestasDe(hilo);
  const nuevas = previa ? posteriores(respuestas, previa) : respuestas;
  const igual = nuevas.findLast((r) => mismoTexto(r.content, texto));
  if (igual) return { id: igual.id, texto };
  const vale = previa && !nuevas.length && (!previa.resuelto || mismoTexto(previa.accion, texto));
  return vale ? { id: previa.respuesta, texto: previa.accion } : null;
}

// Si se corta la red, mira si la respuesta llegó antes de repetirla, y la repite una vez.
function contestar(c, hilo, texto) {
  const conocidas = new Set(respuestasDe(hilo).map((r) => r.id));
  for (let intento = 1; ; intento++) {
    try {
      // En una sola opción: un texto que empieza por guion no se toma por otra.
      return { id: llamar(['reply', 'comment', hilo.id, `--content=${texto}`, '--project', c.id]).id, texto };
    } catch (e) {
      if (!DE_RED.has(e.code)) throw e;
      const llegada = respuestasDe(leerHilo(c, hilo.id)).findLast((r) => !conocidas.has(r.id) && mismoTexto(r.content, texto));
      if (llegada) return { id: llegada.id, texto };
      if (intento === 2) throw e;
    }
  }
}

// Contesta en el hilo con lo que se hizo, lo resuelve y lo apunta. Las reglas son las de `comment-record`.
export function resolver({ hilo: id, tipo, respuesta, pantalla, feedback, ...comun }) {
  const texto = respuesta?.trim();
  if (!id || !tipo || !texto) throw fail('Faltan --hilo, --tipo o --respuesta, que dice qué se ha cambiado.', 'USO');
  if (id.startsWith('-')) throw fail(`--hilo no es el id de un hilo: «${id}»`, 'USO');
  if (!COMMENT_TYPES.includes(tipo)) throw fail(`--tipo es ${COMMENT_TYPES.map((x) => `«${x}»`).join(' o ')}, no «${tipo}»`, 'USO');
  if (tipo === 'alcance' && !feedback?.trim()) throw fail('Un comentario de alcance se registra como feedback: falta --feedback FB-NNN', 'USO');
  const c = abrir(comun);
  const { pantallas } = c.registro;
  const elegida = pantalla === undefined ? null : slugDe(pantalla);
  if (elegida !== null && !Object.hasOwn(pantallas, elegida)) throw fail(`--pantalla: «${pantalla}» no es una pantalla de «${c.feature}».`, 'PANTALLAS');

  return conSesion(() => {
    try {
      const hilo = leerHilo(c, id);
      if (!hilo) throw fail(`El hilo ${id} no existe en ${c.registro.proyecto.url}: no se ha contestado.`, 'HILO');
      const sitio = buscador(c)(hilo);
      if (!sitio) throw fail(`El hilo ${id} es de otra feature: no se ha contestado.`, 'HILO');
      const { id: contestada, texto: accion } = yaContestado(hilo, apuntado(c, id), texto) ?? contestar(c, { ...hilo, id }, texto);
      const donde = elegida ?? sitio.pantalla;
      const suelto = !elegida && !sitio.fichero; // «general» también puede ser el slug de una pantalla
      const entrada = {
        tipo, pantalla: donde, ucs: (suelto ? null : pantallas[donde]?.ucs) ?? [], accion, ...(feedback ? { feedback } : {}),
        respuesta: contestada, resuelto: false, tratado: new Date().toISOString(),
      };
      c.registro.comentarios = { ...c.registro.comentarios, [id]: entrada };
      guardarRegistro(c);
      llamar(['resolve', 'comment', id, '--project', c.id]);
      entrada.resuelto = true;
      apuntar(c, 'comentario', id);
      return { hilo: id, ...entrada };
    } catch (e) {
      if (DE_RED.has(e.code) || e.code === 'RATE_LIMITED') e.message += ' Repite la misma orden: si la respuesta ya está en el hilo, no se contesta otra vez.';
      throw e;
    }
  });
}
