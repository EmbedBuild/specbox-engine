/**
 * La página con la que una persona aprueba un bloque entero con un solo sí (UC-17801). Pura: recibe lo leído y devuelve el
 * Markdown. Delante, lo que hace falta para decidir; los criterios y los casos límite, enteros y plegados detrás.
 */
import { createHash } from "node:crypto";
import { decirDeUno } from "./bloque-accesos.mjs";
import { CUBRE, NUNCA, esEnlace, huellaCorta } from "./bloque-datos.mjs";
import { pendientes, quienesEsperan } from "./bloque-siguiente.mjs";
import { textosBloque } from "./messages.mjs";

const LIMITE_SEMANA = 90;

/**
 * Lo que Markdown lee de una pieza, de izquierda a derecha: lo que ya va escapado, el código (una tanda de comillas invertidas
 * que cierra otra igual de larga), una tanda que no cierra y el «<».
 */
const PIEZAS = /\\[\\`<]|(`+)(?!`)[^]*?[^`]\1(?!`)|`+|</g;
/**
 * En una línea y sin etiquetas vivas: un «<!--» que se colara escondería lo que sigue a quien aprueba la página. Lo que va en
 * código ya es texto, y ahí la barra se vería.
 */
const enLinea = (texto) => texto.trim().replace(/\s*[\r\n]+\s*/g, " ").replace(PIEZAS, (pieza) => (pieza === "<" ? "\\<" : pieza));
const enCelda = (texto) => enLinea(texto).replace(/\\*\|/g, "\\|");
const enHtml = (texto) => texto.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const enlace = (titulo) => `[${titulo}](#${titulo.toLowerCase().replaceAll(" ", "-")})`;

const fila = (celdas) => `| ${celdas.join(" | ")} |`;
const tabla = (cabecera, filas) => [fila(cabecera), fila(cabecera.map(() => "---")), ...filas.map(fila), ""];
const puntos = (textos) => [...textos.map((texto) => `- ${texto}`), ""];
/** Un trozo plegado; sin nada dentro, nada. */
const plegado = (titulo, lineas) => (lineas.length ? [`<details><summary>${enHtml(titulo)}</summary>`, "", ...lineas, "</details>", ""] : []);
/** Un dato para las órdenes, que no se ve: sin «<» ni «>», un texto no puede cerrar el comentario. */
const comentario = (nombre, datos) =>
  `<!-- ${nombre} ${JSON.stringify(datos).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)} -->`;
/** Lo que dejó `comentario` en la página, o undefined. */
export function delComentario(pagina, nombre) {
  const datos = new RegExp(`^<!-- ${nombre} (\\{.*\\}) -->$`, "m").exec(pagina)?.[1];
  return datos && JSON.parse(datos);
}

/**
 * `datos`: { id, idioma, bloque, registra, casos, hechos, fuera, pantallas, limites }. `casos` son los del bloque en su orden, con
 * lo que dice el tablero y su `depende_de`; los que llevan `situacion` no entran en el sí. `hechos`: los UC terminados. `accesos`:
 * los del bloque, ya mirados; sin ellos, el bloque no dice nada de accesos.
 */
export function componerPagina(datos) {
  const t = textosBloque(datos.idioma === "es").pagina;
  const d = { ...datos, t, aprobar: datos.casos.filter((c) => !c.situacion) };
  const partes = [cabecera, loQueSeHace, loQueCubre, decisiones, losAccesos, orden, pantallas, criterios, limites, comentarios];
  return `${partes.flatMap((parte) => parte(d)).join("\n")}\n`;
}

const cabecera = ({ t, id, bloque, registra, aprobar }) => [
  `# ${t.bloque} ${id}: ${enLinea(bloque.titulo)}`, "", t.unSi(aprobar.length), "", registra ? t.comoSeDa : t.noRegistra, "",
];

const loQueSeHace = ({ t, bloque }) => [
  `## ${t.que}`, "", enLinea(bloque.que), "", `**${t.paraQuien}** ${enLinea(bloque.para_quien)}`, "",
  `**${t.queNo}**`, "", ...puntos(bloque.no_se_hace.map(enLinea)), `**${t.hechoCuando}**`, "", ...puntos(bloque.hecho_cuando.map(enLinea)),
];

const loQueCubre = ({ t, bloque, aprobar, accesos, pantallas: todas, limites: suyos }) => {
  const cubre = CUBRE.filter((permiso) => bloque.cubre.includes(permiso));
  const criteriosEnTotal = aprobar.flatMap((c) => c.criterios).length;
  return [
    `## ${t.cubre}`, "", ...tabla(t.columnasCubre, NUNCA.map((nunca, i) => [t.permisos[cubre[i]] ?? "", t.permisos[nunca]])),
    t.semana(bloque.limite_semana ?? LIMITE_SEMANA), "", `**${t.detras}**`, "",
    ...puntos([
      `${enlace(t.decisiones)}: ${t.cuantas.decisiones(bloque.decisiones.length)}`,
      `${enlace(t.accesos)}: ${accesos ? t.cuantas.accesos(accesos.length) : t.sinDecir}`, `${enlace(t.orden)}: ${t.cuantas.casos(aprobar.length)}`,
      `${enlace(t.pantallas)}: ${t.cuantas.pantallas(todas.length)}`, `${enlace(t.criterios)}: ${t.cuantas.criterios(criteriosEnTotal)}`,
      `${enlace(t.limites)}: ${t.cuantas.limites(suyos.flatMap((l) => l.filas).length)}`,
    ]),
  ];
};

const decisiones = ({ t, bloque }) => [
  `## ${t.decisiones}`, "",
  ...(bloque.decisiones.length
    ? tabla(t.columnasDecisiones, bloque.decisiones.map((d, i) => [`D${i + 1}`, ...[d.que, d.recomendada, d.porque, d.si_se_cambia].map(enCelda)]))
    : [t.sinDecisiones, ""]),
];

/** Una orden tal cual: entre más comillas invertidas que las que lleve dentro, y con la barra escapada, que partiría la celda. */
const enCodigo = (orden) => {
  const comillas = "`".repeat(Math.max(0, ...(orden.match(/`+/g) ?? []).map((seguidas) => seguidas.length)) + 1);
  const hueco = /^`|`$/.test(orden) ? " " : "";
  return `${comillas}${hueco}${orden.replaceAll("|", "\\|")}${hueco}${comillas}`;
};
const unPaso = (como) => (/^https?:\/\/[^\s<>]+$/i.test(como) ? `<${como.replaceAll("|", "%7C")}>` : enCodigo(como));

const losAccesos = ({ t, accesos }) => {
  const suyos = accesos ?? [];
  const comoSeDa = (a) => (a.dicho ? enCelda(t.deAccesos.loDijo(a.dicho)) : a.pasos?.map(unPaso).join(t.deAccesos.despues) ?? "—");
  const avisos = suyos.map((a) => [a.nombre, decirDeUno(a, t.deAccesos).aviso]).filter(([, aviso]) => aviso);
  const deUno = (a) => [enCelda(a.nombre), t.deAccesos.estados[a.estado], a.casos === "todos" ? t.todos : a.casos.join(", "), comoSeDa(a)];
  return [
    `## ${t.accesos}`, "", ...(suyos.length ? tabla(t.columnasAccesos, suyos.map(deUno)) : [accesos ? t.sinAccesos : t.deAccesos.noDice, ""]),
    ...(avisos.length ? puntos(avisos.map(([nombre, aviso]) => t.deAccesos.de(enLinea(nombre), aviso))) : []),
  ];
};

/** La página con los accesos como están ahora, y el resto tal cual. Sin esa parte (una página de antes), undefined. */
export function conLosAccesos(pagina, accesos, idioma) {
  const t = textosBloque(idioma === "es").pagina;
  const partes = pagina.split(/^(?=## )/m);
  const cual = partes.findIndex((parte, i) => parte.startsWith(`## ${t.accesos}`) && partes[i + 1]?.startsWith(`## ${t.orden}`));
  if (cual < 0) return undefined;
  return partes.map((parte, i) => (i === cual ? `${losAccesos({ t, accesos }).join("\n")}\n` : parte)).join("");
}

const orden = ({ t, casos, hechos, fuera }) => {
  const esperan = quienesEsperan(casos.filter((c) => !hechos.has(c.uc)));
  const deUno = (c, i) => [
    i + 1, enCelda([c.uc, c.nombre, c.satelite, t.situacion[c.situacion]].filter(Boolean).join(" · ")),
    pendientes(c, hechos).map((otro) => otro.uc).join(", ") || "—", esperan.get(c.uc)?.size ?? "—",
  ];
  const porques = casos.flatMap((c) => pendientes(c, hechos).map((otro) => t.espera(c.uc, otro.uc, enLinea(otro.porque))));
  return [
    `## ${t.orden}`, "", ...tabla(t.columnasOrden, casos.map(deUno)),
    ...(casos.some((c) => c.situacion) ? [t.noEntran, ""] : []),
    ...plegado(t.porQueEspera, porques.length ? puntos(porques) : []),
    ...plegado(t.fuera, fuera.length ? puntos(fuera.map((c) => `${enLinea(`${c.uc} · ${c.nombre}`)}: ${enLinea(c.porque)}`)) : []),
  ];
};

/** La página está tres carpetas por debajo de la raíz del proyecto: un enlace a un fichero suyo sube hasta ella. */
const dondeVerla = (donde) =>
  (esEnlace(donde) ? new URL(donde).href : `../../../${encodeURI(donde)}`).replaceAll("(", "%28").replaceAll(")", "%29");

const pantallas = ({ t, pantallas: todas }) => [
  `## ${t.pantallas}`, "",
  ...(todas.length
    ? plegado(t.cuantas.pantallas(todas.length), puntos(todas.map((p) =>
      [p.donde ? `[${enLinea(p.nombre)}](${dondeVerla(p.donde)})` : enLinea(p.nombre), p.casos.join(", "), !p.donde && t.sinDibujo].filter(Boolean).join(" · "))))
    : [t.sinPantallas, ""]),
];

const criterios = ({ t, aprobar }) => [
  `## ${t.criterios}`, "",
  ...aprobar.flatMap((c) => plegado(`${c.uc} · ${c.nombre} (${t.cuantas.criterios(c.criterios.length)})`, puntos(c.criterios.map((a) => `**${enLinea(a.id)}** ${enLinea(a.text)}`)))),
];

const limites = ({ t, aprobar, limites: todos }) => {
  let n = 0;
  return [
    `## ${t.limites}`, "", t.comoLeerLimites, "",
    ...todos.flatMap(({ uc, filas }) => {
      const titulo = `${uc} · ${aprobar.find((c) => c.uc === uc).nombre}`;
      // El número que traiga el plan se quita: manda el del bloque.
      const suyas = filas.map((f) => [(n += 1), enCelda(f.caso.replace(/^\d+\.\s+/, "")), enCelda(f.motivo)]);
      return suyas.length ? plegado(`${titulo} (${t.cuantas.limites(suyas.length)})`, tabla(t.columnasLimites, suyas)) : [`${enLinea(titulo)}: ${t.sinLimites}`, ""];
    }),
  ];
};

/** La huella de lo que se aprueba y el tablero no guarda: qué se hace, las decisiones, los que se quedan fuera y los casos límite. */
const huellaDeLaPagina = ({ bloque, fuera, limites: todos }) => {
  const dicho = [
    bloque.titulo, bloque.que, bloque.para_quien, bloque.no_se_hace, bloque.hecho_cuando,
    bloque.decisiones.map((d) => [d.que, d.recomendada, d.porque, d.si_se_cambia]), fuera.map((c) => [c.uc, c.porque]),
    todos.map(({ uc, filas }) => [uc, filas.map((f) => [f.caso, f.motivo])]),
  ];
  return createHash("sha256").update(JSON.stringify(dicho)).digest("hex").slice(0, 32);
};

/** Lo que hay que pasar a approve_criteria tal cual, y lo que necesita `specbox bloque aprobado`. */
const comentarios = (d) => {
  const { id, idioma, bloque, registra, aprobar, limites: todos } = d;
  const block = {
    id,
    cases: aprobar.map((c) => ({ uc_id: c.uc, fingerprint: c.huella, depends_on: [...new Set(c.depende_de.map((otro) => otro.uc))] })),
    covers: CUBRE.filter((permiso) => bloque.cubre.includes(permiso)),
    week_limit: bloque.limite_semana ?? LIMITE_SEMANA,
    page: huellaDeLaPagina(d),
  };
  const pagina = {
    idioma,
    decisiones: bloque.decisiones.length,
    criterios: Object.fromEntries(aprobar.map((c) => [c.uc, c.criterios.map((a) => a.id)])),
    limites: todos.map(({ uc, plan, filas }) => ({ uc, plan, casos: filas.map((f) => huellaCorta(f.caso)) })), // el número sale de contar
  };
  return [...(registra ? [comentario("specbox:bloque", block)] : []), comentario("specbox:pagina", pagina)];
};

/**
 * La página ya aprobada: arriba, quién y cuándo, y lo que pidió, con sus palabras. `pedidos`: [{ clave, menos, palabras }]. Lo
 * que ya estaba apuntado se queda, y no se repite.
 */
export function conElSi(pagina, { por, cuando, pedidos }, idioma) {
  const t = textosBloque(idioma === "es").pagina;
  const [titulo, vacia, ...resto] = pagina.split("\n");
  const fin = resto.findIndex((linea) => !linea.startsWith(">"));
  const puesto = resto.slice(0, fin).filter((linea) => linea.startsWith("> - "));
  const pidio = [...new Set([...puesto, ...pedidos.map((p) => `> - ${t.pedido({ ...p, palabras: enLinea(p.palabras) })}`)])];
  const nota = [`> **${t.aprobada(enLinea(por), cuando)}**${pidio.length ? ` ${t.pidio}` : ""}`, ...(pidio.length ? [">", ...pidio] : [])];
  return [titulo, vacia, ...nota, ...(fin ? [] : [""]), ...resto.slice(fin)].join("\n");
}
