// UC-17801 (US-178) — el arnés de las pruebas de `specbox bloque`: un proyecto con sus planes y su bloque.json, y el MCP
// simulado. Nunca la red, ni el almacén de credenciales, ni un proyecto de verdad.
//
// Lo que responde get_block de mentira tiene la forma de fixtures/bloque/get_block.json, y tests/test_uc_17801_bloque.py
// comprueba que la del servidor de verdad es la misma.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { run } from "../../bin/specbox.mjs";

export const PROYECTO = "Acme/tienda";
const DIA = 86_400_000;

// ── El tablero ─────────────────────────────────────────────────────────

/** Un caso de uso del tablero. `criterios` son sus textos. */
export function caso(uc, { nombre = `Caso ${uc}`, us = `US-${uc.slice(3, 5)}`, satelite = "api", estado = "backlog", criterios, pantallas = [], epica = null } = {}) {
  const textos = criterios ?? [`La lista de ${uc} muestra los pedidos del día`, `Queda registrada la hora de ${uc}`];
  return {
    uc, nombre, us, satelite, estado, pantallas, epica,
    criterios: textos.map((text, i) => ({ id: `AC-${String(i + 1).padStart(2, "0")}`, text, internal: false })),
  };
}

const huellaDe = (criterios) =>
  createHash("sha256").update(criterios.map((c) => `${c.id}:${c.text}`).join("\n")).digest("hex").slice(0, 32);

/**
 * El tablero y su servidor. `admite`: «bloques»; «sin-tabla», el servidor nuevo sin su migración; «antiguo», el que no
 * conoce get_block.
 */
export class Tablero {
  constructor({ casos, epica = null, admite = "bloques" }) {
    this.casos = new Map(casos.map((c) => [c.uc, c]));
    this.epica = epica;
    this.admite = admite;
    this.aprobacion = null;
    this.llamadas = [];
  }

  /** La persona da el sí de esa página: se guarda lo que la página dice, como hace approve_criteria. */
  aprobar(pagina, { hace = 0, por = "Ana Prueba" } = {}) {
    const bloque = delComentario(pagina, "specbox:bloque");
    const copias = new Map(bloque.cases.map((c) => [c.uc_id, structuredClone(this.casos.get(c.uc_id).criterios)]));
    for (const c of bloque.cases) assert.equal(c.fingerprint, huellaDe(copias.get(c.uc_id)), `la página lleva otra huella de ${c.uc_id}`);
    this.aprobacion = { ...bloque, copias, by: "ana-prueba", by_name: por, at: new Date(Date.now() - hace * DIA).toISOString() };
    return bloque;
  }

  cambia(uc, ac, text) {
    this.casos.get(uc).criterios.find((c) => c.id === ac).text = text;
  }

  _delBloque(args) {
    const pedidos = [
      ...(this.aprobacion?.cases.map((c) => c.uc_id) ?? []),
      ...(args.uc_ids ?? []),
      ...[...this.casos.values()].filter((c) => args.epic_id && c.epica === args.epic_id).map((c) => c.uc),
    ];
    const ids = [...new Set(pedidos)];
    return {
      success: true,
      board_id: args.board_id,
      block_id: args.block_id,
      approval: this.aprobacion && {
        by: this.aprobacion.by, by_name: this.aprobacion.by_name, at: this.aprobacion.at,
        covers: this.aprobacion.covers, week_limit: this.aprobacion.week_limit, page: this.aprobacion.page, cases: this.aprobacion.cases,
      },
      epic: args.epic_id ? { id: args.epic_id, name: this.epica ?? args.epic_id } : null,
      cases: ids.filter((id) => this.casos.has(id)).map((id) => this._caso(this.casos.get(id))),
      missing: ids.filter((id) => !this.casos.has(id)),
    };
  }

  _caso(c) {
    const fingerprint = huellaDe(c.criterios);
    const aprobado = this.aprobacion?.cases.find((a) => a.uc_id === c.uc);
    const approval = !this.aprobacion ? "none" : !aprobado ? "added" : aprobado.fingerprint === fingerprint ? "approved" : "changed";
    const antes = new Map((this.aprobacion?.copias.get(c.uc) ?? []).map((x) => [x.id, x.text]));
    const ahora = new Map(c.criterios.map((x) => [x.id, x.text]));
    return {
      uc_id: c.uc, name: c.nombre, us_id: c.us, us_name: `Historia ${c.us}`, satellite: c.satelite, status: c.estado,
      screens: c.pantallas, criteria: c.criterios, fingerprint, approval,
      ...(approval === "changed" && {
        changes: {
          changed: [...ahora].filter(([id, text]) => antes.has(id) && antes.get(id) !== text).map(([id]) => id),
          added: [...ahora.keys()].filter((id) => !antes.has(id)),
          retired: [...antes.keys()].filter((id) => !ahora.has(id)),
        },
      }),
    };
  }

  _uc(args) {
    const c = this.casos.get(args.uc_id);
    if (!c) return { error: `Use Case ${args.uc_id} not found`, code: "UC_NOT_FOUND" };
    return {
      uc_id: c.uc, name: c.nombre, us_id: c.us, us_name: `Historia ${c.us}`, satellite: c.satelite, status: c.estado, screens: c.pantallas,
      acceptance_criteria: c.criterios.map(({ id, text }) => ({ id, text, done: false })),
    };
  }

  fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    const cabeceras = (h) => (h === "mcp-session-id" ? "s1" : h === "content-type" ? "application/json" : null);
    const responder = (result) => ({ status: 200, headers: { get: cabeceras }, text: async () => JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
    if (body.method === "initialize") return responder({ serverInfo: {} });
    if (body.method === "notifications/initialized") return { status: 202, headers: { get: () => null }, text: async () => "" };
    const { name, arguments: args } = body.params;
    if (name === "set_auth_token") {
      this.abierto = args.project_id;
      return responder({ structuredContent: { success: true } });
    }
    assert.equal(this.abierto, args.board_id, "se pregunta por un tablero sin abrirlo antes");
    this.llamadas.push({ name, args });
    if (name === "get_block" && this.admite === "antiguo") {
      return responder({ isError: true, content: [{ type: "text", text: "Unknown tool: 'get_block'" }] });
    }
    if (name === "get_block" && this.admite === "sin-tabla") {
      return responder({ structuredContent: { success: false, code: "BLOCKS_NOT_READY", error: "This server does not have the blocks table yet." } });
    }
    const tools = { get_block: () => this._delBloque(args), get_uc: () => this._uc(args) };
    assert.ok(tools[name], `la orden no tendría que llamar a ${name}`);
    return responder({ structuredContent: tools[name]() });
  };
}

// ── El proyecto ────────────────────────────────────────────────────────

/** Una fila de la tabla de casos límite de un plan. */
export const limite = (texto, { clase = "Vacíos y límites", decision = "Propuesto", motivo = "Se ve antes de construir" } = {}) =>
  ({ texto, clase, decision, motivo });

const escapada = (texto) => texto.replaceAll("|", "\\|");
/** Un plan con una fase y una tabla de casos límite por caso de uso. `casos`: { "UC-1401": [limite(…), …] }. */
export function plan(titulo, casos) {
  const fases = Object.keys(casos).map((uc, i) => `### Fase ${i + 1}: ${uc} · Lo suyo\n\n**Criterios:** ${uc} AC-01\n**Ficheros:** \`src/${uc}.ts\`\n`);
  const tablas = Object.entries(casos).map(([uc, filas]) => [
    `#### Casos límite · ${uc}`, "",
    "| Caso | Clase | Decisión | Motivo | Escenario |", "|---|---|---|---|---|",
    ...filas.map((f, i) => `| ${escapada(f.texto)} | ${f.clase} | ${f.decision} | ${escapada(f.motivo)} | \`tests/${uc}.feature\` · escenario ${i + 1} |`),
    "| Ninguno | Navegador | — | No hay pantalla | |", "",
  ].join("\n"));
  return `# ${titulo}\n\n${fases.join("\n")}\n## Casos límite\n\n${tablas.join("\n")}\n## Dependencias nuevas\n\n- Ninguna\n`;
}

/** Un bloque.json completo, con lo que se le cambie. */
export const bloque = (cambios = {}) => ({
  formato: 1,
  bloque: "EP-03",
  titulo: "El reparto",
  idioma: "es",
  epica: "EP-03",
  que: "Los pedidos se reparten solos entre quienes están de turno.",
  para_quien: "Quien reparte y quien lleva la tienda.",
  no_se_hace: ["Cobrar al entregar", "El mapa en directo"],
  hecho_cuando: ["Un pedido llega a quien lo reparte sin que nadie llame por teléfono"],
  cubre: ["push_branches", "open_prs", "merge_prs"],
  limite_semana: 90,
  casos: [{ uc: "UC-1401" }, { uc: "UC-1402", depende_de: [{ uc: "UC-1401", porque: "Usa la lista de pedidos" }] }],
  decisiones: [],
  ...cambios,
});

/** Escribe un fichero del proyecto, con sus carpetas. */
export function escribe(root, ruta, contenido) {
  mkdirSync(dirname(join(root, ruta)), { recursive: true });
  writeFileSync(join(root, ruta), typeof contenido === "string" ? contenido : `${JSON.stringify(contenido, null, 2)}\n`);
}

/**
 * Un proyecto native con sus planes ({ fichero: texto }) y su bloque. Sin `planes`, uno con un caso límite por cada caso del
 * bloque y, con `tablero`, por cada caso del tablero.
 */
export function proyecto({ datos = bloque(), planes, tablero } = {}) {
  const root = mkdtempSync(join(tmpdir(), "uc-17801-"));
  escribe(root, ".claude/project-config.json", { boardId: PROYECTO, backend_type: "native" });
  const ucs = [...new Set([...datos.casos.map((c) => c.uc), ...(tablero ? tablero.casos.keys() : [])])];
  const porDefecto = { "us-14_plan.md": plan("US-14 · El reparto", Object.fromEntries(ucs.map((uc) => [uc, [limite(`Dos pedidos a la vez en ${uc}`)]]))) };
  for (const [nombre, texto] of Object.entries(planes ?? porDefecto)) escribe(root, `doc/plans/${nombre}`, texto);
  escribe(root, `doc/bloques/${datos.bloque}/bloque.json`, datos);
  return root;
}

/** Lanza `specbox bloque …` en ese proyecto contra ese tablero. */
export async function specbox(args, { root, tablero, credencial = true, env = {} }) {
  const lineas = [];
  const code = await run(["bloque", ...args], {
    env: { SPECBOX_HOME: join(root, ".casa"), LANG: "es_ES.UTF-8", ...env },
    cwd: root,
    fetchImpl: tablero.fetchImpl,
    headersFor: async () => (credencial ? { Authorization: "Bearer t" } : {}),
    print: (l) => lineas.push(l),
    printErr: (l) => lineas.push(l),
  });
  const salida = lineas.join("\n");
  return { code, salida, ...(args.includes("--json") && { json: JSON.parse(salida) }) };
}

// ── La página ──────────────────────────────────────────────────────────

export const rutaDeLaPagina = (root, id = "EP-03") => join(root, "doc/bloques", id, "pagina.md");
export const hayPagina = (root, id) => existsSync(rutaDeLaPagina(root, id));
export const laPagina = (root, id) => readFileSync(rutaDeLaPagina(root, id), "utf8");

/** El JSON de uno de los comentarios del final de la página, o null. */
export function delComentario(pagina, nombre) {
  const m = new RegExp(`^<!-- ${nombre} (\\{.*\\}) -->$`, "m").exec(pagina);
  return m && JSON.parse(m[1]);
}

/** Lo que hay bajo un título «## …», hasta el siguiente. */
export function parte(pagina, titulo) {
  const trozos = pagina.split(/^## /m).slice(1);
  const trozo = trozos.find((t) => t.startsWith(`${titulo}\n`));
  assert.ok(trozo, `la página no tiene «${titulo}»: ${trozos.map((t) => t.split("\n")[0]).join(" · ")}`);
  return trozo.slice(titulo.length + 1);
}

/** Las filas de las tablas de un trozo de la página, en celdas y sin cabeceras. */
export function filas(texto) {
  const lineas = texto.split("\n");
  return lineas.flatMap((l, i) => {
    if (!l.startsWith("|") || /^\|[\s:|-]+\|$/.test(l) || /^\|[\s:|-]+\|$/.test(lineas[i + 1] ?? "")) return [];
    return [l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.replaceAll("\\|", "|").trim())];
  });
}

/** Lo que va plegado, junto. */
export const plegado = (pagina) => [...pagina.matchAll(/<details>([\s\S]*?)<\/details>/g)].map((m) => m[1]).join("\n");
