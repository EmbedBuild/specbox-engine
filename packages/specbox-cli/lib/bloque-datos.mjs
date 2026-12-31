/**
 * Lo que lee `specbox bloque` (UC-17801): el bloque.json que escribe la sesión, el tablero y los casos límite de los
 * planes, y lo que no encaja entre ellos. También lo que se apunta en los planes después del sí. La página la compone
 * bloque-pagina.mjs.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { circulos } from "./bloque-siguiente.mjs";

/** Lo que puede cubrir un sí y lo que no cubre nunca: las mismas listas, en el mismo orden, que server/block.py. */
export const CUBRE = ["push_branches", "open_prs", "merge_prs", "deploy_test", "reset_test_data"];
export const NUNCA = ["spend_money", "deploy_production", "delete_real_data", "personal_data_access", "contact_third_parties"];

export const UC = /^UC-\d+[a-z]?$/;
const EN_UNA_LISTA = 10; // lo primero de la página cabe siempre en 60 líneas

/** Algo que arregla quien lanza la orden; `codigo` es con el que sale. */
export class Falta extends Error {
  constructor(mensaje, codigo = 2) {
    super(mensaje);
    this.codigo = codigo;
  }
}

// ── bloque.json ────────────────────────────────────────────────────────

export const lista = (v) => (Array.isArray(v) ? v : []);
export const esTexto = (v) => typeof v === "string" && v.trim() !== "";
const esLista = (v, vale) => lista(v).length > 0 && v.every(vale);
const textos = (v) => esLista(v, esTexto) && v.length <= EN_UNA_LISTA;
export const opcional = (vale) => (v) => v === undefined || vale(v);

/** Cada parte de bloque.json y cómo tiene que ser. */
const PARTES = {
  formato: (v) => v === 1,
  titulo: esTexto,
  que: esTexto,
  para_quien: esTexto,
  no_se_hace: textos,
  hecho_cuando: textos,
  cubre: (v) => esLista(v, esTexto),
  casos: (v) => esLista(v, (c) => UC.test(c?.uc)),
  decisiones: Array.isArray,
  idioma: opcional((v) => ["es", "en"].includes(v)),
  epica: opcional(esTexto),
  limite_semana: opcional((v) => Number.isInteger(v) && v >= 1 && v <= 100),
  fuera: opcional(Array.isArray),
  pantallas: opcional(Array.isArray),
  accesos: opcional(Array.isArray), // cada uno lo mira bloque-accesos.mjs
  duracion_horas: opcional((v) => typeof v === "number" && v > 0 && v <= 720),
};
/** Lo que no puede faltar en cada elemento de esas listas. */
const CAMPOS = {
  decisiones: ["que", "recomendada", "porque", "si_se_cambia"],
  fuera: ["uc", "porque"],
  pantallas: ["nombre", "donde"],
};

/** Dónde ver una pantalla: un enlace o la ruta de un fichero del proyecto, en una línea. */
export const esEnlace = (donde) => /^https?:/i.test(donde);
const seVe = (donde) => !/[\p{Cc}\u2028\u2029]/u.test(donde) && (!esEnlace(donde) || URL.canParse(donde));

/** El bloque.json de ese bloque. `ruta`, desde `root`. */
export function leerBloque(root, ruta, id, t) {
  const fichero = join(root, ruta);
  if (!existsSync(fichero)) throw new Falta(t.sinBloque(ruta));
  let bloque;
  try {
    bloque = JSON.parse(readFileSync(fichero, "utf8"));
  } catch (err) {
    throw new Falta(t.noEsJson(ruta, err.message), 1);
  }
  if (bloque?.bloque !== id) throw new Falta(t.otroBloque(ruta, id, bloque?.bloque), 1);
  return bloque;
}

/** Los casos que se pueden leer, sin repetir y con sus dependencias en una lista. */
export function casosDe(bloque) {
  const casos = lista(bloque.casos).filter((c) => UC.test(c?.uc));
  return casos
    .filter((c, i) => casos.findIndex((otro) => otro.uc === c.uc) === i)
    .map((c) => ({ uc: c.uc, depende_de: lista(c.depende_de).filter((d) => UC.test(d?.uc)) }));
}

/** Los casos que se quedan fuera del bloque a propósito. */
export const fueraDe = (bloque) => lista(bloque.fuera).filter((c) => UC.test(c?.uc));

/** De esas partes, las que no son como tienen que ser. */
export const malasPartes = (bloque, partes, t) => partes.filter((parte) => !PARTES[parte](bloque[parte])).map((parte) => t.parte(parte));

/** Todo lo que falta o no encaja en bloque.json, sin mirar nada más. */
export function validarBloque(bloque, t) {
  const casos = casosDe(bloque);
  const ucs = [...lista(bloque.casos), ...lista(bloque.fuera)].map((c) => c?.uc);
  return [
    ...malasPartes(bloque, Object.keys(PARTES), t),
    ...Object.entries(CAMPOS).flatMap(([parte, campos]) =>
      lista(bloque[parte]).flatMap((v, i) => campos.filter((campo) => !esTexto(v?.[campo])).map((campo) => t.sinCampo(parte, i + 1, campo)))),
    ...lista(bloque.pantallas).flatMap((p, i) => [
      esTexto(p?.donde) && !seVe(p.donde) && t.malDonde(i + 1),
      p?.casos !== undefined && !(Array.isArray(p.casos) && p.casos.every((uc) => UC.test(uc))) && t.malosCasos(i + 1),
    ].filter(Boolean)),
    ...lista(bloque.cubre).filter((permiso) => !CUBRE.includes(permiso)).map((permiso) => t.noSeCubre(permiso)),
    ...new Set(ucs.filter((uc, i) => UC.test(uc) && ucs.indexOf(uc) !== i).map((uc) => t.repetido(uc))),
    ...lista(bloque.casos).filter((c) => c?.depende_de !== undefined && !(Array.isArray(c.depende_de) && c.depende_de.every((d) => UC.test(d?.uc)))).map((c) => t.malaDependencia(c.uc)),
    ...problemasDelOrden(casos, t),
  ];
}

function problemasDelOrden(casos, t) {
  const puesto = new Map(casos.map((c, i) => [c.uc, i]));
  const grupos = circulos(casos);
  const enCirculo = (...ucs) => grupos.some((grupo) => ucs.every((uc) => grupo.includes(uc)));
  const deUna = (uc, d) => [
    !esTexto(d.porque) && t.sinPorque(uc, d.uc),
    d.uc === uc && t.deSiMismo(uc),
    puesto.get(d.uc) > puesto.get(uc) && !enCirculo(uc, d.uc) && t.vaDespues(uc, d.uc),
  ];
  return [...casos.flatMap((c) => c.depende_de.flatMap((d) => deUna(c.uc, d))).filter(Boolean), ...grupos.map((grupo) => t.circulo(grupo))];
}

// ── El tablero ─────────────────────────────────────────────────────────

const SITUACION = { done: "hecho", in_progress: "en_marcha", review: "en_marcha" };

/**
 * Un caso del tablero. `situacion`: por qué no entra en el sí; sin ella, hay que aprobarlo. `aprobacion`: «approved», «changed»,
 * con sus `cambios`, «added» o «none», como lo dice get_block.
 */
const delTablero = (c) => ({
  uc: c.uc_id,
  nombre: c.name,
  satelite: c.satellite,
  situacion: SITUACION[c.status],
  pantallas: lista(c.screens).filter((nombre) => !esNinguno(nombre)),
  criterios: c.criteria ?? c.acceptance_criteria,
  huella: c.fingerprint,
  aprobado: c.approval === "approved",
  aprobacion: c.approval,
  cambios: c.changes,
});
const porUc = (casos) => new Map(casos.map((c) => [c.uc_id, delTablero(c)]));

/** Lo que responde get_block, o undefined si el servidor todavía no registra bloques: no lo conoce, o aún no tiene su tabla. */
async function pedirBloque(tool, { boardId, id, ucs, epica }, t) {
  const r = await tool("get_block", { board_id: boardId, block_id: id, uc_ids: ucs, ...(epica && { epic_id: epica }) });
  if (r.success) return r;
  if (!["UNKNOWN_TOOL", "BLOCKS_NOT_READY"].includes(r.code)) throw new Falta(t.sinRespuesta(r.error ?? r.code));
}

/**
 * Los casos del tablero, por UC, y si el servidor registra bloques. Con uno que no, se leen uno a uno, y no se sabe qué más
 * tiene la épica.
 */
export async function leerTablero(tool, { boardId, id, ucs, epica }, t) {
  const r = await pedirBloque(tool, { boardId, id, ucs, epica }, t);
  if (r) return { registra: true, casos: porUc(r.cases) };
  const casos = new Map();
  for (const uc of ucs) {
    const c = await tool("get_uc", { board_id: boardId, uc_id: uc });
    if (c.uc_id) casos.set(uc, delTablero(c));
    else if (c.code !== "UC_NOT_FOUND") throw new Falta(t.sinRespuesta(c.error ?? c.code));
  }
  return { registra: false, casos };
}

/**
 * El sí del bloque, o null, y los casos del tablero, por UC. Lee también a quién esperan los aprobados, aunque bloque.json ya
 * no lo nombre: si no, no se sabría si está hecho.
 */
export async function leerElSi(tool, { boardId, id, ucs, epica }, t) {
  const pedir = async (cuales) => {
    const r = await pedirBloque(tool, { boardId, id, ucs: cuales, epica }, t);
    if (!r) throw new Falta(t.sinBloques);
    return r;
  };
  const r = await pedir(ucs);
  const leidos = [...r.cases.map((c) => c.uc_id), ...r.missing];
  const sinLeer = (r.approval?.cases ?? []).flatMap((c) => c.depends_on).filter((uc) => !leidos.includes(uc));
  const { approval, cases } = sinLeer.length ? await pedir([...new Set([...ucs, ...sinLeer])]) : r;
  return { aprobacion: approval, casos: porUc(cases) };
}

/** Los UC que nombra bloque.json, también como dependencia o fuera. */
export const nombrados = (bloque, casos = casosDe(bloque)) =>
  [...new Set([...casos.flatMap((c) => [c.uc, ...c.depende_de.map((d) => d.uc)]), ...fueraDe(bloque).map((c) => c.uc)])];

/** Los casos sin hacer de la épica que el bloque no nombra. */
export const deMas = (bloque, casos, tablero) =>
  [...tablero.values()].filter((c) => bloque.epica && c.situacion !== "hecho" && !nombrados(bloque, casos).includes(c.uc));

/** Lo que no encaja con el tablero: lo que no está, lo que no tiene criterios, lo que espera a algo de fuera y lo que la épica tiene de más. */
export function problemasDelTablero(bloque, casos, tablero, t) {
  const dichos = new Set([...casos, ...fueraDe(bloque)].map((c) => c.uc));
  const deFuera = casos.flatMap((c) => c.depende_de.filter((d) => !casos.some((otro) => otro.uc === d.uc)).map((d) => [c.uc, d.uc]));
  const situacion = (uc) => tablero.casos.get(uc)?.situacion;
  return [
    ...[...dichos].filter((uc) => !tablero.casos.has(uc)).map((uc) => t.noEsta(uc)),
    ...casos.filter((c) => !situacion(c.uc) && tablero.casos.get(c.uc)?.criterios.length === 0).map((c) => t.sinCriterios(c.uc)),
    ...deFuera.filter(([, uc]) => situacion(uc) !== "hecho").map(([uc, otro]) => (tablero.casos.has(otro) ? t.esperaFuera(uc, otro) : t.esperaANadie(uc, otro))),
    ...deMas(bloque, casos, tablero.casos).map((c) => t.deMas(c.uc)),
  ];
}

/** Las pantallas del bloque: primero las que dicen dónde verlas; después, sin `donde`, las que solo nombra el tablero. */
export function pantallasDe(bloque, casos) {
  const con = (nombre) => casos.filter((c) => c.pantallas.includes(nombre)).map((c) => c.uc);
  const dibujadas = lista(bloque.pantallas).map((p) => ({ ...p, casos: [...new Set([...lista(p.casos), ...con(p.nombre)])] }));
  const sinDibujo = new Set(casos.flatMap((c) => c.pantallas).filter((nombre) => !dibujadas.some((p) => p.nombre === nombre)));
  return [...dibujadas, ...[...sinDibujo].map((nombre) => ({ nombre, casos: con(nombre) }))];
}

// ── Los casos límite de los planes ─────────────────────────────────────
// Las mismas reglas que server/plan_contract.py (`parse_edge_case_tables`): lo que lee la puerta del plan es lo que sale.

const ANY_UC = /(?<![\p{L}\p{N}_])UC-\d+[a-z]?(?![\p{L}\p{N}_])/iu;
const FIN_DE_LINEA = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;
const BARRA = /(?<!\\)\|/; // la que separa dos celdas: «\|» es una barra del texto
const SEPARADOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const COLUMNAS = ["caso", "clase", "decision", "motivo", "escenario"];
const NINGUNO = ["ninguno", "ninguna", "none", "-", "—", "–"];

/** Sin tildes, en minúsculas y sin negritas ni cursivas. */
const plano = (texto) => texto.normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("*", "").replaceAll("_", " ").trim().toLowerCase();
const esNinguno = (texto) => NINGUNO.includes(plano(texto));

/** «aceptado», «rechazado» o «sin_decidir», con las palabras que admite el servidor. */
export function decisionDe(texto) {
  const dicho = plano(texto).replace(/^[¿?¡!. ]+|[¿?¡!. ]+$/g, "");
  if (dicho.startsWith("acept") || ["si", "yes", "accepted"].includes(dicho)) return "aceptado";
  if (dicho.startsWith("rechaz") || ["no", "rejected"].includes(dicho)) return "rechazado";
  return "sin_decidir";
}

/** Las celdas de una fila de Markdown. */
export function celdas(linea) {
  const fila = linea.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return fila.split(BARRA).map((celda) => celda.replaceAll("\\|", "|").trim());
}

/** La valla de código que sigue abierta tras esa línea, o undefined. */
function vallaTras(linea, valla) {
  const marca = /^\s*(`{3,}|~{3,})/.exec(linea)?.[1];
  if (!valla) return marca;
  return marca?.[0] === valla[0] && marca.length >= valla.length && linea.trim() === marca ? undefined : valla;
}

/**
 * Las tablas bajo un encabezado «Casos límite»: { uc, filas }. La UC es la de su encabezado, la de la sección donde está o la
 * única que nombra el plan. Cada fila lleva sus celdas por columna y dónde está: su `linea`, desde 1, y las `columnas`.
 */
export function tablasDeLimites(texto) {
  const tablas = [];
  let abiertos = []; // los encabezados en los que está la línea: { nivel, uc }
  let tabla;
  let valla;
  for (const [i, linea] of texto.split(FIN_DE_LINEA).entries()) {
    const enCodigo = valla;
    valla = vallaTras(linea, valla);
    const titulo = /^(#{1,6})\s+(.+?)\s*$/.exec(linea);
    if (enCodigo || valla) {
      if (tabla?.columnas) tabla = { uc: tabla.uc, filas: tabla.filas }; // tras el código, otra cabecera
    } else if (titulo) {
      const nivel = titulo[1].length;
      abiertos = [...abiertos.filter((a) => a.nivel < nivel), { nivel, uc: ANY_UC.exec(titulo[2])?.[0].toUpperCase() }];
      tabla = /casos?\s+l[ií]mites?|edge\s+cases?/i.test(titulo[2]) ? { uc: abiertos.findLast((a) => a.uc)?.uc, filas: [] } : undefined;
      if (tabla) tablas.push(tabla);
    } else if (tabla && !linea.trim().startsWith("|")) {
      if (tabla.columnas) tabla = undefined; // la tabla acabó: lo que sigue ya no es suyo
    } else if (tabla && !tabla.columnas) {
      tabla.columnas = celdas(linea).map((nombre) => COLUMNAS.find((c) => plano(nombre).startsWith(c)));
    } else if (tabla && !SEPARADOR.test(linea)) {
      const valores = celdas(linea);
      const fila = Object.fromEntries(tabla.columnas.map((c, j) => [c, valores[j] ?? ""]).filter(([c]) => c));
      if (Object.values(fila).some(Boolean)) tabla.filas.push({ ...fila, linea: i + 1, columnas: tabla.columnas });
    }
  }
  const enElPlan = new Set(Array.from(texto.matchAll(new RegExp(ANY_UC, "giu")), ([uc]) => uc.toUpperCase()));
  const [unica] = enElPlan.size === 1 ? enElPlan : [];
  return tablas.map(({ uc = unica, filas }) => ({ uc, filas }));
}

/** Las filas de cada UC en los planes del proyecto, por plan: Map(uc → Map(plan → filas)). Lee los planes enteros. */
export function leerLimites(raiz) {
  const carpeta = join(raiz, "doc", "plans");
  const planes = existsSync(carpeta) ? readdirSync(carpeta).filter((nombre) => nombre.endsWith(".md")).sort() : [];
  const porUc = new Map();
  for (const plan of planes) {
    for (const { uc, filas } of tablasDeLimites(readFileSync(join(carpeta, plan), "utf8"))) {
      const enteras = filas.filter((f) => uc && ["caso", "decision", "motivo"].every((columna) => columna in f));
      if (!enteras.length) continue;
      const suyas = porUc.get(uc) ?? porUc.set(uc, new Map()).get(uc);
      suyas.set(plan, [...(suyas.get(plan) ?? []), ...enteras]);
    }
  }
  return porUc;
}

const planesDe = (uc, limites) => [...(limites.get(uc.toUpperCase()) ?? new Map())];

/** Los casos sin tabla en ningún plan, o con ella en más de uno. */
export const problemasDeLosPlanes = (ucs, limites, t) =>
  ucs.filter((uc) => planesDe(uc, limites).length !== 1).map((uc) => t.susPlanes(uc, planesDe(uc, limites).map(([plan]) => plan)));

/** Los casos límite que entran en el sí, por UC y en orden: { uc, plan, filas }. Ni los «Ninguno» ni los ya rechazados. */
export const limitesDe = (ucs, limites) =>
  ucs.flatMap((uc) => planesDe(uc, limites).map(([plan, filas]) => ({ uc, plan, filas: filas.filter((f) => !esNinguno(f.caso) && decisionDe(f.decision) !== "rechazado") })));

// ── Después del sí ─────────────────────────────────────────────────────

/** Con lo que la página reconoce un caso límite en su plan, aunque cambie de línea o de fichero. */
export const huellaCorta = (caso) => createHash("sha256").update(caso).digest("hex").slice(0, 10);

/** En una línea, sin tocar nada más: un salto partiría la fila. */
export const enUnaLinea = (texto) => texto.split(FIN_DE_LINEA).map((linea) => linea.trim()).filter(Boolean).join(" ");

/** La fila de cada caso límite de la página, con su número y su plan, y lo que ha cambiado en los planes desde que se hizo. */
export function filasDeLaPagina(deLaPagina, limites, t) {
  const problemas = problemasDeLosPlanes(deLaPagina.map((l) => l.uc), limites, t);
  const filas = [];
  let n = 0;
  for (const { uc, casos } of deLaPagina) {
    const [plan, suyas = []] = planesDe(uc, limites)[0] ?? [];
    const quedan = [...suyas];
    for (const huella of casos) {
      n += 1;
      const i = quedan.findIndex((f) => huellaCorta(f.caso) === huella);
      if (i >= 0) filas.push({ n, plan, ...quedan.splice(i, 1)[0] });
      else if (plan) problemas.push(t.yaNoEsta(uc, n, plan));
    }
    problemas.push(...quedan.filter((f) => !esNinguno(f.caso) && decisionDe(f.decision) === "sin_decidir").map((f) => t.noEstaba(uc, f.caso, plan)));
  }
  return { filas, problemas };
}

/** Lo que cambia en una fila con el sí, o undefined: `pedido` es lo que la persona dijo de ella, y `nota`, sus palabras. */
export function trasElSi(fila, pedido, nota) {
  const estaba = decisionDe(fila.decision);
  const queda = pedido?.menos ? "rechazado" : pedido || estaba === "sin_decidir" ? "aceptado" : estaba;
  const decision = queda === estaba ? fila.decision : { aceptado: "Aceptado", rechazado: "Rechazado" }[queda];
  const conLaNota = fila.motivo.includes(nota) ? fila.motivo : [fila.motivo, nota].filter(Boolean).join(" · ");
  const motivo = !pedido ? fila.motivo : pedido.menos ? nota : conLaNota;
  return decision === fila.decision && motivo === fila.motivo ? undefined : { ...fila, decision, motivo };
}

/** Un plan con esas filas cambiadas. Solo toca sus celdas «Decisión» y «Motivo»: el resto queda byte a byte. */
export function conLasFilas(texto, filas) {
  const trozos = texto.split(new RegExp(`(${FIN_DE_LINEA.source})`)); // las líneas y, entre cada dos, su salto
  for (const { linea, columnas, ...fila } of filas) {
    const celda = trozos[2 * (linea - 1)].split(BARRA); // la primera es lo que va antes de la barra que abre la fila
    for (const columna of ["decision", "motivo"]) {
      const i = columnas.lastIndexOf(columna) + 1;
      if ((celdas(trozos[2 * (linea - 1)])[i - 1] ?? "") === fila[columna]) continue; // sin esa celda, vacía
      while (!celda[i]?.trim() && celda.length < i + 2) celda.push(""); // una fila más corta que su cabecera
      const [, antes, despues] = celda[i].trim() ? /^(\s*).*?(\s*)$/.exec(celda[i]) : ["", " ", " "];
      celda[i] = `${antes}${fila[columna].replaceAll("|", "\\|")}${despues}`;
    }
    trozos[2 * (linea - 1)] = celda.join("|");
  }
  return trozos.join("");
}
