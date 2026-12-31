/**
 * `specbox bloque`: un bloque entero de casos de uso, aprobado por una persona con un solo sí (UC-17801).
 *
 *   pagina <bloque>   compone doc/bloques/<bloque>/pagina.md con lo que hay que aprobar: lo que dice bloque.json, los criterios
 *                     del tablero y los casos límite de los planes. Si algo falta o no encaja, no la escribe y lo dice todo.
 *   aprobado <bloque> después del sí: acepta en los planes los casos límite de la página y apunta en ella quién la aprobó, cuándo
 *                     y lo que pidió. Se comprueba todo antes: si algo no encaja, no toca ningún fichero.
 *   estado <bloque>   cómo está cada caso y qué le falta: solo sale sin aprobar el que cambió, o se añadió, después del sí.
 *   siguiente <bloque> el primer caso que puede arrancar con lo que hay o, si no hay ninguno, por qué (UC-17802).
 *
 * Los ficheros son los del orquestador, también desde un satélite. Salidas: 0, hecho; 1, hay algo que arreglar en el bloque; 2,
 * falta algo para empezar (el fichero, el tablero o la credencial).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { apuntarLoDicho, comprobarAccesos, decirDeUno, losDeLaPersona, problemasDeLosAccesos } from "./bloque-accesos.mjs";
import {
  Falta, casosDe, conLasFilas, deMas, enUnaLinea, filasDeLaPagina, fueraDe, leerBloque, leerElSi, leerLimites, leerTablero, limitesDe, malasPartes,
  nombrados, pantallasDe, problemasDeLosPlanes, problemasDelTablero, trasElSi, validarBloque,
} from "./bloque-datos.mjs";
import { componerPagina, conElSi, conLosAccesos, delComentario } from "./bloque-pagina.mjs";
import { casosListos, dondePartir, pendientes } from "./bloque-siguiente.mjs";
import { callTool, inferBackend, resolveBoard } from "./drift.mjs";
import { pickLang, textosBloque } from "./messages.mjs";

const TOPE = 50; // casos en un sí: el mismo que pone el servidor
const NOMBRE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const DIA = 86_400_000;
const RECORDAR = 30; // días desde el sí sin empezar ningún caso
const ORDENES = new Map([["pagina", pagina], ["accesos", accesos], ["estado", estado], ["siguiente", siguiente], ["aprobado", aprobado]]);

/**
 * Ejecuta la orden y devuelve el código de salida. `opts`: {action, bloque, menos, cambio, json, root, mcpUrl}. `deps`: `print`,
 * `printErr`, `t` (los textos), `env`, `fetchImpl` y `headersFor`.
 */
export async function runBloque(opts, deps) {
  const orden = ORDENES.get(opts.action);
  try {
    if (!orden || !opts.bloque) throw new Falta(deps.t.uso, 1);
    if (!NOMBRE.test(opts.bloque)) throw new Falta(deps.t.malNombre(opts.bloque), 1);
    return await orden(opts, deps);
  } catch (err) {
    if (!(err instanceof Falta)) throw err;
    deps.printErr(err.message);
    return err.codigo;
  }
}

/** El tablero del proyecto y la carpeta del bloque, desde `root`: en un satélite, los del orquestador. */
function situar({ root, bloque }, t) {
  const board = resolveBoard(root);
  if (!board.boardId || (board.backendType || inferBackend(board)) !== "native") throw new Falta(t.sinTablero);
  const raiz = board.orchestratorRoot;
  return { boardId: board.boardId, raiz, ruta: (fichero) => relative(root, join(raiz, "doc", "bloques", bloque, fichero)) };
}

/** `tool(nombre, args)` del servidor, en ese tablero y con la credencial de este equipo. */
async function conectar({ mcpUrl }, { t, env, headersFor, fetchImpl }) {
  const headers = await headersFor({ env: { ...env, CLAUDE_CODE_MCP_SERVER_URL: mcpUrl } }).catch(() => ({}));
  if (!headers.Authorization) throw new Falta(t.sinCredencial);
  return async (name, args) => {
    try {
      return await callTool({ url: mcpUrl, headers, name, args, fetchImpl, board: args.board_id, clientName: "specbox-bloque" });
    } catch (err) {
      if (err.message.startsWith("Unknown tool")) return { code: "UNKNOWN_TOOL" };
      throw new Falta(t.sinRespuesta(err.message));
    }
  };
}

/** Lo que hay que arreglar en el bloque, todo de una vez. `titulo`: qué no se ha hecho por eso. */
function decirLosProblemas(problemas, titulo, { bloque, json }, { print, printErr }) {
  if (json) print(JSON.stringify({ problemas }, null, 2));
  else printErr([titulo(bloque, problemas.length), ...problemas.map((p) => `  - ${p}`)].join("\n"));
  return 1;
}

async function pagina(opts, deps) {
  const { t, print } = deps;
  const { boardId, raiz, ruta } = situar(opts, t);
  const bloque = leerBloque(opts.root, ruta("bloque.json"), opts.bloque, t);
  const tool = await conectar(opts, deps);
  const { problemas, avisos, ...datos } = await reunir(bloque, { tool, boardId, raiz, id: opts.bloque, t });
  if (problemas.length) return decirLosProblemas(problemas, t.sinPagina, opts, deps);
  const accesosAhora = await mirarAccesos(bloque, raiz, deps);
  const texto = componerPagina({ id: opts.bloque, idioma: bloque.idioma ?? pickLang(deps.env), bloque, accesos: accesosAhora, ...datos });
  writeFileSync(join(opts.root, ruta("pagina.md")), texto);
  avisos.push(...(accesosAhora ? accesosAhora.filter((a) => a.pasos).map((a) => t.deAccesos.falta(a.nombre, a.pasos)) : [t.deAccesos.noDice]));
  const aprobar = datos.casos.filter((c) => !c.situacion);
  const cuentas = {
    casos: aprobar.length, criterios: aprobar.flatMap((c) => c.criterios).length, casos_limite: datos.limites.flatMap((l) => l.filas).length, decisiones: bloque.decisiones.length,
  };
  const fuera_del_si = datos.casos.filter((c) => c.situacion).map(({ uc, nombre, situacion }) => ({ uc, nombre, situacion }));
  if (opts.json) print(JSON.stringify({ pagina: ruta("pagina.md"), registra: datos.registra, cuentas, fuera_del_si, avisos, accesos: enJson(accesosAhora, t) }, null, 2));
  else print([t.hecha(ruta("pagina.md"), cuentas), ...avisos.map((a) => `  - ${a}`)].join("\n"));
  return 0;
}

/** Todo lo que va en la página, y lo que no encaja: de bloque.json, del tablero y de los planes, junto. */
async function reunir(bloque, { tool, boardId, raiz, id, t }) {
  const orden = casosDe(bloque);
  const problemas = [...validarBloque(bloque, t), ...problemasDeLosAccesos(bloque, orden.map((c) => c.uc), t.deAccesos)];
  if (!orden.length) return { problemas };
  const tablero = await leerTablero(tool, { boardId, id, ucs: nombrados(bloque), epica: bloque.epica }, t);
  const casos = orden.filter((c) => tablero.casos.has(c.uc)).map((c) => ({ ...tablero.casos.get(c.uc), depende_de: c.depende_de }));
  const aprobar = casos.filter((c) => !c.situacion);
  const suyos = aprobar.map((c) => c.uc);
  const enLosPlanes = leerLimites(raiz);
  problemas.push(...problemasDelTablero(bloque, orden, tablero, t), ...problemasDeLosPlanes(suyos, enLosPlanes, t));
  if (aprobar.length > TOPE) problemas.push(demasiados(aprobar, t));
  if (!aprobar.length && !problemas.length) problemas.push(t.nadaPorAprobar);
  const pantallas = pantallasDe(bloque, aprobar);
  return {
    problemas,
    avisos: [...(tablero.registra ? [] : [t.noRegistra]), ...pantallas.filter((p) => !p.donde).map((p) => t.sinDibujo(p.nombre, p.casos))],
    registra: tablero.registra,
    casos,
    hechos: losHechos(tablero.casos),
    fuera: fueraDe(bloque).map((c) => ({ ...c, nombre: tablero.casos.get(c.uc)?.nombre })),
    pantallas,
    limites: limitesDe(suyos, enLosPlanes),
  };
}

const losHechos = (tablero) => new Set([...tablero.values()].filter((c) => c.situacion === "hecho").map((c) => c.uc));

function demasiados(casos, t) {
  const { corte, cruces } = dondePartir(casos, TOPE);
  return t.demasiados({ hay: casos.length, tope: TOPE, acaba: casos[corte - 1].uc, empieza: casos[corte].uc, cruces });
}

// ── accesos ────────────────────────────────────────────────────────────

/** Los accesos del bloque (UC-17802), mirados ahora en este equipo; sin ellos en bloque.json, null. */
const mirarAccesos = async (bloque, raiz, deps) =>
  bloque.accesos ? comprobarAccesos(bloque.accesos, { ...deps, guardado: loGuardado(raiz, bloque.bloque), duracion: bloque.duracion_horas }) : null;
const loGuardado = (raiz, id) => join(raiz, ".quality", "bloques", `${id}.json`);
const enJson = (accesos, t) => accesos?.map((a) => decirDeUno(a, t.deAccesos)) ?? null;

/** Lo que está mal escrito en los accesos del bloque: hasta arreglarlo no se sabe qué necesita cada caso. */
const problemasAlMirarlos = (bloque, t) =>
  [...malasPartes(bloque, ["accesos", "duracion_horas"], t), ...problemasDeLosAccesos(bloque, casosDe(bloque).map((c) => c.uc), t.deAccesos)];

async function accesos(opts, deps) {
  const { t, print } = deps;
  const { raiz, ruta } = situar(opts, t);
  const bloque = leerBloque(opts.root, ruta("bloque.json"), opts.bloque, t);
  const problemas = problemasAlMirarlos(bloque, t);
  if (problemas.length) return decirLosProblemas(problemas, t.deAccesos.sinComprobar, opts, deps);
  const suyos = losDeLaPersona(bloque.accesos ?? []);
  const ajeno = [opts.hecho, opts.falta].find((id) => id !== undefined && !suyos.includes(id));
  if (ajeno !== undefined) throw new Falta(t.deAccesos.noLoDiceLaPersona(ajeno, suyos), 1);
  if (opts.hecho || opts.falta) await apuntarLoDicho(opts, { ...deps, guardado: loGuardado(raiz, opts.bloque) });
  const vistos = await mirarAccesos(bloque, raiz, deps);
  const alDia = ponerAlDia(join(opts.root, ruta("pagina.md")), vistos) ? ruta("pagina.md") : null;
  const dichos = enJson(vistos, t);
  if (opts.json) print(JSON.stringify({ accesos: dichos, pagina: alDia }, null, 2));
  else print(t.deAccesos.salida({ id: opts.bloque, accesos: dichos?.map((a, i) => ({ ...a, dicho: vistos[i].dicho })), pagina: alDia }));
  return 0;
}

/** Cambia en la página, si la hay, solo la parte de los accesos, en su idioma. */
function ponerAlDia(fichero, vistos) {
  if (!existsSync(fichero)) return false;
  const texto = readFileSync(fichero, "utf8");
  const nuevo = conLosAccesos(texto, vistos, delComentario(texto, "specbox:pagina")?.idioma);
  if (nuevo !== undefined && nuevo !== texto) writeFileSync(fichero, nuevo);
  return nuevo !== undefined;
}

// ── estado y siguiente ─────────────────────────────────────────────────

/**
 * Cómo está el bloque entero ahora: su sí, cada caso con su situación y su motivo, los que están aparcados y los accesos que
 * faltan. De aquí salen `estado` y `siguiente`, para que nunca digan cosas distintas. Con los accesos mal escritos, solo `problemas`.
 */
async function comoEstaTodo(opts, deps) {
  const { t } = deps;
  const { boardId, raiz, ruta } = situar(opts, t);
  const bloque = leerBloque(opts.root, ruta("bloque.json"), opts.bloque, t);
  const problemas = problemasAlMirarlos(bloque, t);
  if (problemas.length) return { problemas };
  const { aprobacion, casos: tablero } = await leerElSi(await conectar(opts, deps), { boardId, id: opts.bloque, ucs: nombrados(bloque), epica: bloque.epica }, t);
  const casos = losDelBloque(bloque, aprobacion, tablero);
  const hechos = losHechos(tablero);
  const faltan = await losQueFaltan(bloque, casos, raiz, deps);
  const listos = casosListos(casos, hechos, faltan);
  const situacionDe = (c) => {
    if (c.situacion) return c.situacion;
    if (!c.aprobado) return "sin_aprobar";
    if (listos.includes(c)) return "listo";
    if (!faltan.has(c.uc)) return "espera";
    return aparcadoDesde(faltan.get(c.uc)) ? "aparcado" : "falta_acceso";
  };
  const vistos = casos.map((c) => {
    const situacion = situacionDe(c);
    const espera_a = c.situacion ? [] : pendientes(c, hechos).map((d) => d.uc);
    const suyos = faltan.get(c.uc) ?? [];
    const motivo = t.motivos[situacion]?.({ ...c, espera_a, accesos: suyos.map((a) => a.nombre), cuando: aparcadoDesde(suyos) }) ?? null;
    return { uc: c.uc, nombre: c.nombre ?? null, satelite: c.satelite ?? null, situacion, motivo, espera_a, cambios: c.cambios ?? null };
  });
  return {
    problemas,
    titulo: bloque.titulo ?? null,
    aprobacion,
    sinEmpezar: Boolean(aprobacion?.cases.every((c) => !tablero.get(c.uc_id)?.situacion)),
    casos: vistos,
    aparcados: vistos.filter((c) => c.situacion === "aparcado").map(({ uc }) => {
      const suyos = faltan.get(uc);
      return { uc, motivo: t.soloLaPersona, necesita: t.juntos(suyos.map((a) => a.nombre)), cuando: aparcadoDesde(suyos) };
    }),
    accesos: [...new Set([...faltan.values()].flat().map((a) => a.nombre))],
  };
}

/** Desde cuándo está aparcado un caso: desde que dejó de valer el primero de sus accesos. Si ninguno se ha visto bien nunca, undefined. */
const aparcadoDesde = (accesos) => accesos.map((a) => a.perdido).filter(Boolean).sort()[0];

/** Map(uc → sus accesos pendientes), con los casos a los que les falta alguno. Solo mira los accesos de los aprobados y sin empezar. */
async function losQueFaltan(bloque, casos, raiz, deps) {
  const porEmpezar = casos.filter((c) => c.aprobado && !c.situacion).map((c) => c.uc);
  const loNecesita = (a, uc) => a.casos === "todos" || a.casos.includes(uc);
  const suyos = (bloque.accesos ?? []).filter((a) => porEmpezar.some((uc) => loNecesita(a, uc)));
  if (!suyos.length) return new Map();
  const sinDar = (await mirarAccesos({ ...bloque, accesos: suyos }, raiz, deps)).filter((a) => a.estado === "pendiente");
  return new Map(porEmpezar.map((uc) => [uc, sinDar.filter((a) => loNecesita(a, uc))]).filter(([, faltan]) => faltan.length));
}

async function estado(opts, deps) {
  const { t, print } = deps;
  const { problemas, titulo, aprobacion, sinEmpezar, casos } = await comoEstaTodo(opts, deps);
  if (problemas.length) return decirLosProblemas(problemas, t.deAccesos.sinComprobar, opts, deps);
  const datos = {
    bloque: opts.bloque,
    titulo,
    aprobado: aprobacion && { por: aprobacion.by_name, cuando: aprobacion.at, cubre: aprobacion.covers, limite_semana: aprobacion.week_limit },
    recordatorio: sinEmpezar && Date.now() - Date.parse(aprobacion.at) >= RECORDAR * DIA,
    casos,
  };
  print(opts.json ? JSON.stringify(datos, null, 2) : t.estado(datos));
  return 0;
}

/** El primer caso que puede arrancar. Si no hay ninguno, `motivo` dice por qué. Sin el sí no arranca nada, y sale con 1. */
async function siguiente(opts, deps) {
  const { t, print, printErr } = deps;
  const { problemas, aprobacion, casos, aparcados, accesos: sinDar } = await comoEstaTodo(opts, deps);
  if (problemas.length) return decirLosProblemas(problemas, t.deAccesos.sinComprobar, opts, deps);
  const los = (situacion) => casos.filter((c) => c.situacion === situacion);
  const [primero] = los("listo");
  const en_marcha = los("en_marcha").map((c) => c.uc);
  const porQueNinguno = () => {
    if (!aprobacion) return t.sinElSi(opts.bloque);
    // Quien espera a otro del bloque no hace falta decirlo: ya sale por qué no está hecho ese otro.
    const delBloque = new Set(casos.filter((c) => c.situacion !== "retirado").map((c) => c.uc));
    const esperan = los("espera").filter((c) => c.espera_a.some((uc) => !delBloque.has(uc)));
    return t.ningunoListo({ id: opts.bloque, accesos: sinDar, en_marcha, sin_aprobar: los("sin_aprobar").map((c) => c.uc), esperan });
  };
  const datos = {
    siguiente: primero ? { uc: primero.uc, nombre: primero.nombre, satelite: primero.satelite } : null,
    en_marcha,
    aparcados,
    motivo: primero ? null : porQueNinguno(),
  };
  if (opts.json) print(JSON.stringify(datos, null, 2));
  else (aprobacion ? print : printErr)(t.siguiente(datos));
  return aprobacion ? 0 : 1;
}

/**
 * Los casos del bloque: los de bloque.json en su orden, los que cubre el sí y los que ha ganado la épica, sin los que se quedan
 * fuera. Un caso aprobado espera a quien dice su sí; los demás, a quien dice bloque.json.
 */
function losDelBloque(bloque, aprobacion, tablero) {
  const delSi = (aprobacion?.cases ?? []).map((c) => ({ uc: c.uc_id, depende_de: c.depends_on.map((uc) => ({ uc })) }));
  const escritos = casosDe(bloque);
  const dichos = [...escritos, ...delSi.filter((c) => !escritos.some((otro) => otro.uc === c.uc))];
  const nuevos = deMas(bloque, [...dichos, ...delSi], tablero).map((c) => ({ uc: c.uc, depende_de: [] }));
  const fuera = fueraDe(bloque).map((c) => c.uc);
  return [...dichos, ...nuevos].filter((c) => !fuera.includes(c.uc)).map((c) => {
    const suyo = tablero.get(c.uc) ?? { uc: c.uc, situacion: "retirado" };
    return { ...suyo, depende_de: (suyo.aprobado ? delSi.find((otro) => otro.uc === c.uc) : c).depende_de };
  });
}

// ── aprobado ───────────────────────────────────────────────────────────

async function aprobado(opts, deps) {
  const { t, print, printErr } = deps;
  const { boardId, raiz, ruta } = situar(opts, t);
  const rutaDe = { pagina: ruta("pagina.md"), plan: (plan) => relative(opts.root, join(raiz, "doc", "plans", plan)) };
  const leer = (fichero) => readFileSync(join(opts.root, fichero), "utf8");
  if (!existsSync(join(opts.root, rutaDe.pagina))) throw new Falta(t.noHayPagina(rutaDe.pagina, opts.bloque));
  const { aprobacion } = await leerElSi(await conectar(opts, deps), { boardId, id: opts.bloque, ucs: [] }, t);
  const texto = leer(rutaDe.pagina);
  const datos = delComentario(texto, "specbox:pagina");
  comprobarElSi(opts.bloque, delComentario(texto, "specbox:bloque"), datos, aprobacion, rutaDe.pagina, t);

  const pedidos = leerPedidos(opts);
  const { filas, problemas } = filasDeLaPagina(datos.limites, leerLimites(raiz), t);
  problemas.unshift(...problemasDeLosPedidos(pedidos, datos, t));
  if (problemas.length) {
    printErr([t.sinApuntar(opts.bloque, problemas.length), ...problemas.map((p) => `  - ${p}`)].join("\n"));
    return 1;
  }
  const quien = { por: aprobacion.by_name, cuando: aprobacion.at };
  const enSuIdioma = textosBloque(datos.idioma === "es");
  const cambiadas = filas.map((f) => {
    const pedido = pedidos.find((p) => p.clave === String(f.n));
    return trasElSi(f, pedido, pedido && enSuIdioma.nota(quien, pedido.palabras));
  }).filter(Boolean);
  const nuevos = new Map([...new Set(cambiadas.map((f) => f.plan))].map((plan) => [rutaDe.plan(plan), conLasFilas(leer(rutaDe.plan(plan)), cambiadas.filter((f) => f.plan === plan))]));
  const conSuSi = conElSi(texto, { ...quien, pedidos }, datos.idioma);
  if (conSuSi !== texto) nuevos.set(rutaDe.pagina, conSuSi); // la última: si dice «Aprobada», los planes ya están
  for (const [fichero, nuevo] of nuevos) writeFileSync(join(opts.root, fichero), nuevo);
  print(t.apuntado(quien, [...nuevos.keys()]));
  return 0;
}

/** El sí del tablero tiene que ser el de esa página: los mismos casos, en su orden, lo mismo que cubre y lo mismo que se leyó. */
function comprobarElSi(id, bloque, datos, aprobacion, ruta, t) {
  if (!bloque || !datos) throw new Falta(t.sinDatos(ruta, id), 1);
  if (!aprobacion) throw new Falta(t.sinSi(id), 1);
  const caso = (c) => JSON.stringify([c.uc_id, c.fingerprint, c.depends_on]);
  const entero = (b) => JSON.stringify([b.cases.map(caso), b.covers, b.week_limit, b.page]);
  if (entero(bloque) === entero(aprobacion)) return;
  const distintos = (unos, otros) => unos.filter((c) => !otros.some((otro) => caso(otro) === caso(c))).map((c) => c.uc_id);
  throw new Falta(t.otroSi(id, [...new Set([...distintos(bloque.cases, aprobacion.cases), ...distintos(aprobacion.cases, bloque.cases)])]), 1);
}

/** Lo que pidió la persona, de «12=palabras»: { texto, clave, palabras, menos }. */
const leerPedidos = ({ menos, cambio }) =>
  [...menos.map((texto) => [texto, true]), ...cambio.map((texto) => [texto, false])].map(([texto, deMenos]) => {
    const [clave, ...palabras] = texto.split("=");
    return { texto, clave: clave.trim(), palabras: enUnaLinea(palabras.join("=")), menos: deMenos };
  });

/** Lo que se pide con --menos o --cambio tiene que estar en la página, llevar sus palabras y salir una vez. */
function problemasDeLosPedidos(pedidos, datos, t) {
  const numeros = datos.limites.flatMap((l) => l.casos).map((_, i) => String(i + 1));
  const claves = [
    ...numeros, ...Array.from({ length: datos.decisiones }, (_, i) => `D${i + 1}`),
    ...Object.entries(datos.criterios).flatMap(([uc, acs]) => acs.map((ac) => `${uc}/${ac}`)),
  ];
  return pedidos.flatMap((p, i) => {
    if (!p.palabras) return [t.sinPalabras(p.texto)];
    if (!(p.menos ? numeros : claves).includes(p.clave)) return [t.noEsDeLaPagina(p, numeros.length)];
    return pedidos.findIndex((otro) => otro.clave === p.clave) === i ? [] : [t.dosVeces(p.clave)];
  });
}
