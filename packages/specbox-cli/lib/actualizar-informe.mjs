/**
 * UC-16004 — el informe de `specbox actualizar`.
 *
 * Un solo objeto, sin textos de idioma (códigos y datos), del que salen tres cosas:
 * - el resumen en el terminal, de 15 líneas como mucho;
 * - `--json`, validado en las pruebas contra `actualizar-informe.schema.json`;
 * - el fichero guardado en `~/.specbox/actualizaciones/<fecha UTC>_<de>_<a>.{json,md}`, que sigue ahí
 *   aunque se recargue VSCode, y que abre la extensión (UC-16007).
 *
 * «De» es la versión más antigua de las piezas (la que se trae al día); «a» es la última publicada. Los
 * títulos del changelog entre las dos salen de la copia gestionada (`git show v<a>:CHANGELOG.md`) o,
 * sin copia, de GitHub en bruto; si no hay ninguna de las dos, «changelog no disponible».
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { specboxHome } from "./config.mjs";
import { asegurarEtiqueta, hayCopia } from "./copia-gestionada.mjs";
import { compararVersiones } from "./version-publicada.mjs";

export const ESQUEMA = 1;
export const MAX_LINEAS = 15;
export const TITULOS_EN_RESUMEN = 5;
export const FICHEROS_EN_RESUMEN = 5;
export const CHANGELOG_URL = (version) => `https://raw.githubusercontent.com/EmbedBuild/specbox-engine/v${version}/CHANGELOG.md`;

const PIEZAS = ["copia", "extension", "cli", "proyecto"];

/** La versión más antigua de las piezas instaladas, o null si no hay ninguna. */
export function versionDeAntes(piezas) {
  const versiones = PIEZAS.map((k) => piezas[k]?.antes).filter(Boolean);
  return versiones.length ? versiones.sort(compararVersiones)[0] : null;
}

/**
 * Los títulos de un CHANGELOG entre `desde` (sin ella) y `hasta` (con ella), en el orden del fichero:
 * { version, nombre, titulo }. Vale para «## [6.59.2] - fecha — "Rótulo"» y «## [6.59.2] — Rótulo».
 */
export function leerTitulos(texto, desde, hasta) {
  const titulos = [];
  for (const linea of String(texto).split("\n")) {
    const m = /^##\s+\[(\d+\.\d+\.\d+)\]/.exec(linea);
    if (!m) continue;
    const version = m[1];
    if (desde && compararVersiones(version, desde) <= 0) continue;
    if (compararVersiones(version, hasta) > 0) continue;
    const citado = /["«“]([^"»”]+)["»”]/.exec(linea)?.[1];
    const tras = linea.split(" — ").slice(1).pop()?.trim();
    const nombre = citado ?? (tras && !/^\d{4}-\d{2}-\d{2}$/.test(tras) ? tras : null);
    titulos.push({ version, nombre, titulo: linea.replace(/^##\s+/, "").trim() });
  }
  return titulos;
}

/** Los títulos del changelog entre dos versiones: de la copia, de GitHub en bruto o «no disponible». */
export async function titulosDelChangelog({ copia, desde, hasta, run, fetchImpl }) {
  const base = { desde: desde ?? null, hasta, disponible: true, titulos: [] };
  if (!desde || !hasta || compararVersiones(desde, hasta) >= 0) return base;
  let texto = null;
  if (copia && hayCopia(copia) && asegurarEtiqueta({ copia, version: hasta, run })) {
    const res = run("git", ["-C", copia, "show", `v${hasta}:CHANGELOG.md`]);
    if (res.code === 0) texto = res.stdout;
  }
  if (texto === null && fetchImpl) {
    try {
      const res = await fetchImpl(CHANGELOG_URL(hasta), { signal: AbortSignal.timeout?.(8000) });
      if (res?.ok && typeof res.text === "function") texto = await res.text();
    } catch {
      texto = null;
    }
  }
  if (texto === null) return { ...base, disponible: false };
  return { ...base, titulos: leerTitulos(texto, desde, hasta) };
}

/** Las operaciones, una por cosa hecha (o que se haría con `--comprobar`), con su código. */
export function operacionesDelInforme({ modo, piezas, skills, hooks, e2e }) {
  const ops = [];
  const hecho = modo === "actualizar";
  const pc = piezas.copia;
  if (hecho) {
    if (pc.estado === "movida") ops.push({ pieza: "copia", tipo: "movida", de: pc.antes, a: pc.despues });
    else if (pc.estado === "bloqueada") ops.push({ pieza: "copia", tipo: "bloqueada", ficheros: pc.ficheros });
    else if (pc.estado === "error") ops.push({ pieza: "copia", tipo: "error", motivo: pc.motivo ?? null, detalle: pc.detalle ?? null });
  } else if (pc.accion === "actualizar") ops.push({ pieza: "copia", tipo: "mover", de: pc.antes, a: pc.despues });

  if (skills) {
    const grupos = hecho
      ? { enlazada: skills.enlazadas, copiada: skills.copiadas, renovada: skills.renovadas, quitada: skills.quitadas, ocupada: skills.ocupadas, fallida: (skills.fallos ?? []).map((f) => f.nombre) }
      : { enlazar: skills.enlazar, renovar: skills.renovar, quitar: skills.quitar, ocupada: skills.ocupadas };
    for (const [tipo, nombres] of Object.entries(grupos)) for (const nombre of nombres ?? []) ops.push({ pieza: "skills", tipo, nombre });
  }

  for (const clave of ["extension", "cli"]) {
    const p = piezas[clave];
    if (hecho) {
      if (p.estado === "actualizada") ops.push({ pieza: clave, tipo: "instalada", de: p.antes, a: p.despues });
      else if (["orden", "sin_permisos", "error"].includes(p.estado)) ops.push({ pieza: clave, tipo: p.estado, orden: p.orden ?? null });
    } else if (p.accion === "actualizar") ops.push({ pieza: clave, tipo: "instalar", de: p.antes, a: p.despues });
  }

  if (hooks) {
    const r = hooks.resultado;
    if (hecho && r) {
      for (const nombre of r.written) ops.push({ pieza: "proyecto", tipo: "hook_escrito", nombre });
      for (const k of r.kept) ops.push({ pieza: "proyecto", tipo: "hook_conservado", nombre: k.path, nuevo: k.new });
      for (const nombre of r.agents_written) ops.push({ pieza: "proyecto", tipo: "agente_escrito", nombre });
      for (const k of r.agents_kept) ops.push({ pieza: "proyecto", tipo: "agente_conservado", nombre: k.path, nuevo: k.new });
      const registros = { registros_anadidos: r.settings_added, registros_reescritos: r.settings_rewritten, registros_quitados: r.settings_removed, registros_realineados: r.settings_realigned };
      for (const [tipo, cantidad] of Object.entries(registros)) if (cantidad) ops.push({ pieza: "proyecto", tipo, cantidad });
      if (r.settings_backup) ops.push({ pieza: "proyecto", tipo: "copia_settings", fichero: r.settings_backup });
    } else if (!hecho) {
      for (const nombre of hooks.escribir) ops.push({ pieza: "proyecto", tipo: "escribir", nombre });
      for (const nombre of hooks.conservar) ops.push({ pieza: "proyecto", tipo: "conservar", nombre });
      const s = hooks.settings;
      const registros = s.anadir + s.reescribir + s.quitar + s.realinear;
      if (registros) ops.push({ pieza: "proyecto", tipo: "registros", cantidad: registros });
    }
    for (const nombre of hooks.retirados) ops.push({ pieza: "proyecto", tipo: "ya_no_se_publica", nombre });
  }
  if (e2e) {
    const r = e2e.resultado;
    if (hecho && r) {
      for (const nombre of r.written) ops.push({ pieza: "e2e", tipo: "sensor_escrito", nombre });
      for (const k of r.kept) ops.push({ pieza: "e2e", tipo: "sensor_conservado", nombre: k.path, nuevo: k.new });
    } else if (!hecho) {
      for (const nombre of e2e.escribir) ops.push({ pieza: "e2e", tipo: "escribir", nombre });
      for (const nombre of e2e.conservar) ops.push({ pieza: "e2e", tipo: "conservar", nombre });
    }
  }
  return ops;
}

/** Lo que queda en manos de la persona tras actualizar, con su código y sus datos. */
export function pendientesDelInforme({ piezas, skills, hooks }) {
  const out = [];
  const tocoSkills = skills && ["enlazadas", "copiadas", "renovadas", "quitadas"].some((k) => skills[k]?.length);
  const r = hooks?.resultado;
  const tocoHooks = r && (r.written.length || r.agents_written.length || r.settings_added || r.settings_rewritten || r.settings_removed || r.settings_realigned);
  if (tocoSkills || tocoHooks) out.push({ tipo: "recargar_skills" });
  const { copia, extension, cli, proyecto } = piezas;
  if (extension.estado === "actualizada") out.push({ tipo: "recargar_vscode" });
  if (extension.estado === "desde_extension") out.push({ tipo: "extension_en_vscode" });
  if (extension.estado === "orden") out.push({ tipo: "instalar_extension", orden: extension.orden });
  if (["sin_permisos", "error"].includes(cli.estado) && cli.orden) out.push({ tipo: "instalar_cli", orden: cli.orden });
  if (copia.estado === "bloqueada") out.push({ tipo: "copia_con_cambios", ruta: copia.ruta, ficheros: copia.ficheros });
  if (copia.estado === "error") out.push({ tipo: "copia_error", ruta: copia.ruta });
  if (proyecto.accion === "settings_invalido") out.push({ tipo: "settings_invalido", raiz: proyecto.raiz });
  if (proyecto.cambiados?.length) out.push({ tipo: "abrir_pr", proyecto: basename(proyecto.raiz ?? ""), raiz: proyecto.raiz });
  return out;
}

/**
 * El informe. modo: «comprobar» (el plan) o «actualizar» (lo hecho). `datos`: { piezas, skills, hooks, e2e }.
 */
export function construirInforme({ modo, ultima, orden, relanzadaDesde, datos, changelog, ahora = new Date() }) {
  const { piezas, skills = null, hooks = null, e2e = null } = datos;
  const operaciones = operacionesDelInforme({ modo, piezas, skills, hooks, e2e });
  const pendientes = modo === "actualizar" ? pendientesDelInforme({ piezas, skills, hooks }) : [];
  const deVersion = versionDeAntes(piezas);
  return {
    esquema: ESQUEMA,
    modo,
    fecha: ahora.toISOString(),
    orden_version: orden,
    relanzada_desde: relanzadaDesde ?? null,
    ultima,
    de: deVersion,
    a: ultima.version,
    piezas,
    skills,
    hooks,
    e2e,
    operaciones,
    // Lo que se dejó sin tocar (nombres ocupados, ficheros que ya no se publican) no es un cambio.
    hay_cambios: operaciones.some((o) => !["ocupada", "ya_no_se_publica"].includes(o.tipo)),
    changelog,
    pendientes,
    fichero: null,
  };
}

/** Pone en `inf.fichero` las rutas donde se guardará, sin pisar uno del mismo segundo. */
function rutasDelInforme(inf, env) {
  const dir = join(specboxHome(env), "actualizaciones");
  const sello = inf.fecha.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const base = `${sello}_${inf.de ?? "ninguna"}_${inf.a}`;
  let nombre = base;
  for (let n = 2; existsSync(join(dir, `${nombre}.json`)) || existsSync(join(dir, `${nombre}.md`)); n += 1) nombre = `${base}-${n}`;
  return { dir, json: join(dir, `${nombre}.json`), md: join(dir, `${nombre}.md`) };
}

/** Guarda el informe como .json y .md en `~/.specbox/actualizaciones/`. Devuelve { json, md }. */
export function guardarInforme({ inf, env, md }) {
  const { dir, json, md: rutaMd } = rutasDelInforme(inf, env);
  mkdirSync(dir, { recursive: true });
  inf.fichero = { json, md: rutaMd };
  writeFileSync(json, `${JSON.stringify(inf, null, 2)}\n`);
  writeFileSync(rutaMd, md(inf));
  return inf.fichero;
}

/** El resumen del terminal: 15 líneas como mucho (lo pendiente se junta en una si no caben). */
export function textoDelInforme(inf, t) {
  const a = t.actualizar;
  const hecho = inf.modo === "actualizar";
  const lineas = [a.cabecera({ version: inf.ultima.version, npm: inf.ultima.npm, etiqueta: inf.ultima.etiqueta, orden: inf.orden_version, desde: inf.relanzada_desde })];
  for (const clave of PIEZAS) lineas.push(a.fila(clave, hecho ? a.resultado(inf.piezas[clave], clave) : a.estado(inf.piezas[clave], clave)));
  const sk = inf.skills;
  lineas.push(a.fila("skills", sk ? (hecho ? a.skillsHechas(sk) : a.skills(sk, sk)) : a.sinSkills(inf.piezas.copia)));
  if (inf.hooks) lineas.push(a.fila("hooks", a.hooks(inf.hooks, !hecho)));
  if (inf.e2e) lineas.push(a.fila("e2e", a.e2e(inf.e2e, !hecho)));
  if (hecho && inf.piezas.proyecto.cambiados) lineas.push(a.fila("cambiados", a.cambiados(inf.piezas.proyecto.cambiados, FICHEROS_EN_RESUMEN)));
  if (inf.changelog && inf.changelog.desde && compararVersiones(inf.changelog.desde, inf.changelog.hasta) < 0) {
    lineas.push(a.fila("changelog", a.changelog(inf.changelog, TITULOS_EN_RESUMEN)));
  }
  if (!hecho) {
    lineas.push(a.pieComprobar);
    return lineas.join("\n");
  }
  if (inf.fichero?.md) lineas.push(a.fila("informe", inf.fichero.md));
  const pendientes = inf.pendientes.map((p) => a.pendiente(p));
  if (!pendientes.length) lineas.push(a.teQuedaNada);
  else if (lineas.length + 1 + pendientes.length <= MAX_LINEAS) lineas.push(a.teQueda, ...pendientes.map((p) => `  · ${p}`));
  else lineas.push(`${a.teQueda} ${pendientes.join(" · ")}`);
  return lineas.slice(0, MAX_LINEAS).join("\n");
}

/** El informe guardado, en Markdown, con todo (todos los ficheros y todos los títulos del changelog). */
export function mdDelInforme(inf, t) {
  const a = t.actualizar;
  const hecho = inf.modo === "actualizar";
  const md = [`# ${a.mdTitulo(inf)}`, "", a.mdSubtitulo(inf), "", `## ${a.mdPiezas}`, ""];
  md.push(`| ${a.mdColumnas.join(" | ")} |`, `|${a.mdColumnas.map(() => "---").join("|")}|`);
  for (const clave of PIEZAS) {
    const p = inf.piezas[clave];
    md.push(`| ${a.etiqueta[clave]} | ${p.antes ?? "—"} | ${p.despues ?? "—"} | ${(hecho ? a.resultado(p, clave) : a.estado(p, clave)).replace(/\|/g, "\\|")} |`);
  }
  md.push("", `## ${a.etiqueta.skills}`, "", inf.skills ? (hecho ? a.skillsHechas(inf.skills) : a.skills(inf.skills, inf.skills)) : a.sinSkills(inf.piezas.copia));
  if (inf.skills) {
    const nombres = a.skillsNombres(inf.skills);
    if (nombres.length) md.push("", ...nombres);
  }
  if (inf.hooks) md.push("", `## ${a.etiqueta.hooks}`, "", a.hooks(inf.hooks, !hecho));
  if (inf.e2e) md.push("", `## ${a.etiqueta.e2e}`, "", a.e2e(inf.e2e, !hecho));
  if (inf.piezas.proyecto.cambiados?.length) md.push("", `## ${a.etiqueta.cambiados}`, "", ...inf.piezas.proyecto.cambiados.map((f) => `- \`${f}\``));
  if (inf.changelog?.desde && compararVersiones(inf.changelog.desde, inf.changelog.hasta) < 0) {
    md.push("", `## ${a.etiqueta.changelog}`, "");
    if (!inf.changelog.disponible) md.push(a.changelogNoDisponible);
    else md.push(...inf.changelog.titulos.map((x) => `- ${x.titulo}`));
  }
  if (hecho) {
    md.push("", `## ${a.teQueda.replace(/:$/, "")}`, "");
    md.push(...(inf.pendientes.length ? inf.pendientes.map((p) => `- ${a.pendiente(p)}`) : [a.teQuedaNada]));
  }
  return `${md.join("\n")}\n`;
}
