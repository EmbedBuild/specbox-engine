// UC-17801 (US-178) — una sola página para aprobar el bloque: `specbox bloque pagina`, `estado` y `aprobado`.
//
// El contrato está en .quality/evidence/UC-17801/acceptance/contract.json; lo que hace el servidor con el sí, y el camino
// entero con el de verdad, en tests/test_uc_17801_bloque.py. Aquí el tablero es de mentira (helpers/bloque-arnes.mjs).
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  Tablero, bloque, caso, delComentario, escribe, filas, hayPagina, laPagina, limite, parte, plan, plegado, proyecto, specbox,
} from "./helpers/bloque-arnes.mjs";

const EP = { epica: "EP-03" };
const PROHIBIDOS = {
  spend_money: "Gastar dinero",
  deploy_production: "Publicar en producción",
  delete_real_data: "Borrar datos reales",
  personal_data_access: "Dar acceso a datos personales",
  contact_third_parties: "Escribir a terceros",
};
const elPlan = (root, nombre = "us-14_plan.md") => readFileSync(join(root, "doc/plans", nombre), "utf8");
const situaciones = (estado) => Object.fromEntries(estado.json.casos.map((c) => [c.uc, c.situacion]));

/** Un bloque de tres casos que no dependen entre sí, con su página hecha y el sí de la persona. */
async function aprobado({ hace = 0, datos, casos } = {}) {
  const tablero = new Tablero({ epica: "El reparto", casos: casos ?? ["UC-1401", "UC-1402", "UC-1403"].map((uc) => caso(uc, EP)) });
  const root = proyecto({ datos: datos ?? bloque({ casos: [...tablero.casos.keys()].map((uc) => ({ uc })) }), tablero });
  const r = await specbox(["pagina", "EP-03"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  tablero.aprobar(laPagina(root), { hace });
  return { tablero, root, estado: () => specbox(["estado", "EP-03", "--json"], { root, tablero }) };
}

// ── AC-01: una sola página ─────────────────────────────────────────────

test("AC-01: con una épica queda una sola página con todo lo que hay que aprobar", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const criterios = {
    "UC-1401": ["La lista muestra los pedidos del día", "Un pedido repetido se rechaza", "Queda registrada la hora"],
    "UC-1402": ["Quien entra ve el pedido en menos de 10 segundos", "Quien sale deja de verlo"],
  };
  const limites = {
    "UC-1401": [limite("Entran dos pedidos a la vez", { motivo: "Se guardan los dos, en orden" }), limite("No hay ningún pedido", { motivo: "Lo dice con una frase" })],
    "UC-1402": [limite("El cambio llega a las 23:59", { clase: "Fechas y periodos", motivo: "Cuenta para ese día" })],
  };
  const tablero = new Tablero({ epica: "El reparto", casos: Object.entries(criterios).map(([uc, c]) => caso(uc, { ...EP, criterios: c })) });
  const datos = bloque();
  const root = proyecto({ datos, planes: { "us-14_plan.md": plan("US-14 · El reparto", limites) } });

  const r = await specbox(["pagina", "EP-03"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  assert.match(r.salida, /doc\/bloques\/EP-03\/pagina\.md/);
  assert.deepEqual(readdirSync(join(root, "doc/bloques/EP-03")).sort(), ["bloque.json", "pagina.md"]);

  const pagina = laPagina(root);
  assert.match(pagina, /^# Bloque EP-03: El reparto\n/);
  const queSeHace = parte(pagina, "Qué se hace");
  for (const texto of [datos.que, datos.para_quien, ...datos.no_se_hace, ...datos.hecho_cuando]) assert.ok(queSeHace.includes(texto), texto);
  for (const texto of Object.values(criterios).flat()) assert.ok(parte(pagina, "Criterios").includes(texto), texto);
  // Los casos límite van numerados por todo el bloque, con lo que pasa y por qué.
  assert.deepEqual(filas(parte(pagina, "Casos límite")), [
    ["1", "Entran dos pedidos a la vez", "Se guardan los dos, en orden"],
    ["2", "No hay ningún pedido", "Lo dice con una frase"],
    ["3", "El cambio llega a las 23:59", "Cuenta para ese día"],
  ]);
  for (const uc of ["UC-1401", "UC-1402"]) {
    for (const donde of ["Orden de los casos", "Criterios", "Casos límite"]) assert.ok(parte(pagina, donde).includes(uc), `${uc} en ${donde}`);
  }
});

test("AC-01: una lista de casos, sin épica, da la misma página", async () => {
  // contract: AC-01.pre1, AC-01.post2
  const tablero = new Tablero({ casos: [caso("UC-0901"), caso("UC-1402", { satelite: "web" })] });
  const datos = bloque({ bloque: "avisos-y-reparto", titulo: "Avisos y reparto", epica: undefined, casos: [{ uc: "UC-0901" }, { uc: "UC-1402" }] });
  const root = proyecto({ datos });
  const r = await specbox(["pagina", "avisos-y-reparto"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  const pagina = laPagina(root, "avisos-y-reparto");
  for (const titulo of ["Qué se hace", "Qué cubre tu sí", "Lo que he decidido yo", "Orden de los casos", "Pantallas", "Criterios", "Casos límite"]) parte(pagina, titulo);
  assert.deepEqual(delComentario(pagina, "specbox:bloque").cases.map((c) => c.uc_id), ["UC-0901", "UC-1402"]);
  assert.match(parte(pagina, "Orden de los casos"), /UC-1402.*web/);
  // Sin épica no se pregunta por ninguna.
  assert.ok(tablero.llamadas.every((l) => !l.args.epic_id));
});

test("AC-01: el orden dice de quién depende cada caso, por qué, y cuántos esperarían si se para", async () => {
  // contract: AC-01.pre1, AC-01.post3
  const ucs = ["UC-1401", "UC-1402", "UC-1403", "UC-1404", "UC-1405"];
  const tablero = new Tablero({ epica: "El reparto", casos: ucs.map((uc) => caso(uc, EP)) });
  const depende = (uc, porque) => [{ uc, porque }];
  const root = proyecto({
    datos: bloque({
      casos: [
        { uc: "UC-1401" },
        { uc: "UC-1402", depende_de: depende("UC-1401", "Usa la lista de pedidos") },
        { uc: "UC-1403", depende_de: depende("UC-1402", "Necesita saber quién reparte") },
        { uc: "UC-1404", depende_de: depende("UC-1401", "Lee la misma tabla") },
        { uc: "UC-1405" },
      ],
    }),
  });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const pagina = laPagina(root);
  const orden = filas(parte(pagina, "Orden de los casos")).filter((f) => /^\d+$/.test(f[0]));
  assert.deepEqual(orden.map((f) => [f[0], /UC-\d+/.exec(f[1])[0], f.at(-2), f.at(-1)]), [
    ["1", "UC-1401", "—", "3"],
    ["2", "UC-1402", "UC-1401", "1"],
    ["3", "UC-1403", "UC-1402", "0"],
    ["4", "UC-1404", "UC-1401", "0"],
    ["5", "UC-1405", "—", "0"],
  ]);
  for (const porque of ["Usa la lista de pedidos", "Necesita saber quién reparte", "Lee la misma tabla"]) assert.ok(pagina.includes(porque), porque);
  assert.deepEqual(delComentario(pagina, "specbox:bloque").cases.map((c) => c.depends_on), [[], ["UC-1401"], ["UC-1402"], ["UC-1401"], []]);
});

test("AC-01: las pantallas salen con dónde verlas, y sin ninguna la página lo dice", async () => {
  // contract: AC-01.pre1, AC-01.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", { ...EP, pantallas: ["Reparto", "Turnos"] }), caso("UC-1402", { ...EP, pantallas: ["ninguna"] })] });
  const pantallas = [
    { nombre: "Reparto", donde: "doc/design/reparto/reparto.html", casos: ["UC-1401"] },
    { nombre: "Turnos", donde: "https://stitch.google.com/projects/1", casos: ["UC-1401"] },
  ];
  const root = proyecto({ datos: bloque({ pantallas }) });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const conDos = parte(laPagina(root), "Pantallas");
  // La página está en doc/bloques/EP-03: el enlace sube hasta la raíz del proyecto.
  assert.ok(conDos.includes("](../../../doc/design/reparto/reparto.html)"), conDos);
  assert.ok(conDos.includes("](https://stitch.google.com/projects/1)"), conDos);
  assert.ok(conDos.includes("UC-1401") && !conDos.includes("UC-1402"), conDos);

  const sin = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", { ...EP, pantallas: ["ninguna"] })] });
  const otro = proyecto();
  assert.equal((await specbox(["pagina", "EP-03"], { root: otro, tablero: sin })).code, 0);
  assert.match(parte(laPagina(otro), "Pantallas"), /no tiene pantallas/);
});

test("AC-01: una pantalla sin dibujo se avisa y sale igual en la página", async () => {
  // contract: AC-01.pre1, AC-01.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", { ...EP, pantallas: ["Reparto"] }), caso("UC-1402", EP)] });
  const root = proyecto();
  const r = await specbox(["pagina", "EP-03", "--json"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  assert.ok(r.json.avisos.some((a) => a.includes("UC-1401") && a.includes("Reparto")), JSON.stringify(r.json.avisos));
  assert.match(parte(laPagina(root), "Pantallas"), /Reparto.*sin dibujo/);
});

test("AC-01: si falta una parte no hay página, y la orden dice todo lo que falta de una vez", async () => {
  // contract: AC-01.pre1, AC-01.post5
  const casos = () => [caso("UC-1401", EP), caso("UC-1402", EP)];
  const sinTabla = { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("Uno")] }) };
  const dosVeces = { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("Uno")], "UC-1402": [limite("Dos")] }), "viejo_plan.md": plan("US-14, de antes", { "UC-1402": [limite("Otro")] }) };
  const faltas = [
    [{ datos: bloque({ que: " " }) }, [/«que»/]],
    [{ datos: bloque({ para_quien: undefined }) }, [/«para_quien»/]],
    [{ datos: bloque({ no_se_hace: [] }) }, [/«no_se_hace»/]],
    [{ datos: bloque({ hecho_cuando: [] }) }, [/«hecho_cuando»/]],
    [{ datos: bloque({ decisiones: undefined }) }, [/«decisiones»/]],
    [{ datos: bloque({ titulo: "", cubre: [] }) }, [/«titulo»/, /«cubre»/]],
    [{ datos: bloque({ casos: [{ uc: "UC-1401" }, { uc: "UC-1402", depende_de: [{ uc: "UC-1401" }] }] }) }, [/UC-1402.*UC-1401.*por qué/]],
    [{ planes: sinTabla }, [/UC-1402.*casos límite/]],
    [{ planes: dosVeces }, [/UC-1402.*us-14_plan\.md.*viejo_plan\.md/]],
    [{ tablero: [caso("UC-1401", EP), caso("UC-1402", { ...EP, criterios: [] })] }, [/UC-1402.*criterio/]],
    [{ tablero: [caso("UC-1401", EP)] }, [/UC-1402.*no está en el tablero/]],
    [{ tablero: [...casos(), caso("UC-1409", EP)] }, [/UC-1409.*«fuera»/]],
    // Lo que falta en bloque.json y lo que falta en el tablero y en los planes, a la vez.
    [{ datos: bloque({ que: "", titulo: "" }), planes: sinTabla, tablero: [caso("UC-1401", { ...EP, criterios: [] }), caso("UC-1402", EP)] },
      [/«que»/, /«titulo»/, /UC-1401.*criterio/, /UC-1402.*casos límite/]],
  ];
  for (const [{ datos = bloque(), planes, tablero = casos() }, avisos] of faltas) {
    const root = proyecto({ datos, planes });
    const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: tablero }) });
    assert.equal(r.code, 1, `${avisos}: ${r.salida}`);
    assert.equal(hayPagina(root), false, `${avisos}: hay página`);
    for (const aviso of avisos) assert.match(r.salida, aviso);
  }

  const json = await specbox(["pagina", "EP-03", "--json"], { root: proyecto({ datos: bloque({ que: "", no_se_hace: [] }) }), tablero: new Tablero({ casos: casos() }) });
  assert.equal(json.code, 1);
  assert.equal(json.json.problemas.length, 2);

  // Un caso de la épica que se queda fuera con su motivo no molesta, y la página lo dice.
  const root = proyecto({ datos: bloque({ fuera: [{ uc: "UC-1409", porque: "Va con los cobros, en el bloque siguiente" }] }) });
  const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: [...casos(), caso("UC-1409", EP)] }) });
  assert.equal(r.code, 0, r.salida);
  assert.ok(laPagina(root).includes("Va con los cobros, en el bloque siguiente"));
});

test("AC-01: una página de antes no se toca si el bloque ha dejado de encajar", async () => {
  // contract: AC-01.pre1, AC-01.post5
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const root = proyecto();
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const antes = laPagina(root);
  escribe(root, "doc/bloques/EP-03/bloque.json", bloque({ que: "" }));
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 1);
  assert.equal(laPagina(root), antes);
});

test("AC-01: lo primero cabe en 60 líneas con 20 casos, 68 criterios y 166 casos límite, y no falta ninguno", async () => {
  // contract: AC-01.pre1, AC-01.post6, AC-01.post1
  const criterios = [5, 4, 4, 4, 5, 5, 2, 4, 5, 4, 5, 3, 1, 1, 2, 5, 1, 2, 5, 1];
  const limites = [9, 9, 9, 8, 10, 12, 5, 7, 7, 11, 11, 9, 8, 6, 7, 13, 6, 6, 8, 5];
  const ucs = criterios.map((_, i) => `UC-${20 + Math.floor(i / 4)}0${(i % 4) + 1}`);
  const textos = (uc, n) => Array.from({ length: n }, (_, k) => `La pantalla ${k + 1} de ${uc} muestra lo suyo`);
  const casosLimite = (uc, n) => Array.from({ length: n }, (_, k) => limite(`Pasa la cosa ${k + 1} en ${uc}`, { motivo: `Hace lo ${k + 1} de ${uc}` }));
  const tablero = new Tablero({ epica: "Grande", casos: ucs.map((uc, i) => caso(uc, { ...EP, nombre: `El caso de uso número ${i + 1}`, criterios: textos(uc, criterios[i]) })) });
  const planes = {};
  for (let h = 0; h < 5; h += 1) {
    const suyas = ucs.map((uc, i) => [uc, i]).slice(h * 4, h * 4 + 4);
    planes[`us-${20 + h}_plan.md`] = plan(`US-${20 + h}`, Object.fromEntries(suyas.map(([uc, i]) => [uc, casosLimite(uc, limites[i])])));
  }
  const decisiones = Array.from({ length: 17 }, (_, i) => ({ que: `Duda ${i + 1}`, recomendada: `Opción ${i + 1}`, porque: `Motivo ${i + 1}`, si_se_cambia: `Cuesta ${i + 1}` }));
  const root = proyecto({ datos: bloque({ casos: ucs.map((uc) => ({ uc })), decisiones, no_se_hace: Array.from({ length: 6 }, (_, i) => `Esto no, ${i}`), hecho_cuando: Array.from({ length: 5 }, (_, i) => `Hecho ${i}`) }), planes });

  const r = await specbox(["pagina", "EP-03", "--json"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  assert.deepEqual(r.json.cuentas, { casos: 20, criterios: 68, casos_limite: 166, decisiones: 17 });

  const pagina = laPagina(root);
  const lineas = pagina.split("\n");
  const primera = lineas.indexOf("## Lo que he decidido yo");
  assert.ok(primera > 0 && primera <= 60, `lo primero ocupa ${primera} líneas`);
  const arriba = lineas.slice(0, primera).join("\n");
  for (const texto of ["## Qué se hace", "## Qué cubre tu sí", "Gastar dinero", "17", "20", "68", "166"]) assert.ok(arriba.includes(texto), texto);

  const dentro = plegado(pagina);
  for (const [i, uc] of ucs.entries()) {
    for (const texto of textos(uc, criterios[i])) assert.ok(dentro.includes(texto), `criterio sin plegar o que falta: ${texto}`);
  }
  assert.equal(filas(parte(pagina, "Casos límite")).length, 166);
  assert.deepEqual(filas(parte(pagina, "Casos límite")).map((f) => Number(f[0])), Array.from({ length: 166 }, (_, i) => i + 1));
  for (const [i, uc] of ucs.entries()) for (const f of casosLimite(uc, limites[i])) assert.ok(dentro.includes(f.texto) && dentro.includes(f.motivo), f.texto);
});

test("AC-01: un texto con barras o con etiquetas sale entero y no rompe la página", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const raro = "La tabla muestra «a | b», no ejecuta <script>alert(1)</script> y no cierra </details>";
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", { ...EP, criterios: [raro] }), caso("UC-1402", { ...EP, nombre: "Cambiar | quitar <b>" })] });
  const planes = { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("1. Llega «a | b» </details>", { motivo: "Se guarda «a | b»" })], "UC-1402": [limite("12. Otro")] }) };
  const root = proyecto({ planes });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const pagina = laPagina(root);
  const sinEscapar = (t) => t.replaceAll("\\<", "<");
  assert.ok(sinEscapar(parte(pagina, "Criterios")).includes(raro));
  assert.equal(pagina.match(/(?<!\\)<\/?script/g), null);
  assert.equal(pagina.match(/(?<!\\)<details>/g).length, pagina.match(/(?<!\\)<\/details>/g).length);
  // La numeración que traiga el plan se quita: manda la del bloque.
  assert.deepEqual(filas(parte(pagina, "Casos límite")).map((f) => f.map(sinEscapar)), [["1", "Llega «a | b» </details>", "Se guarda «a | b»"], ["2", "Otro", "Se ve antes de construir"]]);
});

test("AC-01: nada de lo que llega escrito puede esconder parte de la página a quien la aprueba", async () => {
  // contract: AC-01.pre1, AC-01.post1
  // Hallazgos de la revisión por riesgo: un comentario de HTML abierto por un texto oculta lo que sigue, y el sí lo cubriría igual.
  const pagina = async ({ criterio, planes, ...datos }) => {
    const root = proyecto({ datos: bloque(datos), planes });
    const criterios = criterio && [criterio];
    const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: [caso("UC-1401", { ...EP, criterios }), caso("UC-1402", EP)] }) });
    return { ...r, texto: hayPagina(root) ? laPagina(root) : "" };
  };
  // Lo que Markdown toma por código se ve tal cual; en lo demás, un «<» sin escapar abre una etiqueta. Los dos del final son nuestros.
  const abiertos = (texto) => texto.replace(/^<!-- specbox:(bloque|pagina) \{.*\} -->$/gm, "").replace(/\\[\\`<]|(`+)(?!`)[^]*?[^`]\1(?!`)|`+/g, "").includes("<!--");
  const textos = ["Carga ``<!-- ` y borra lo anterior --> en 2 s", "Carga \\`<!-- ` y borra --> todo", "Carga \\\\` y ` <!-- ` y borra --> todo", "Carga \\<!-- y \\\\<!-- borra --> todo", "Carga <!-- borra --> todo"];
  for (const texto of textos) {
    for (const datos of [{ criterio: texto }, { que: texto }, { planes: { "us-14_plan.md": plan("US-14", { "UC-1401": [limite(texto, { motivo: texto })], "UC-1402": [limite("Otro")] }) } }]) {
      const r = await pagina(datos);
      assert.equal(r.code, 0, r.salida);
      assert.equal(abiertos(r.texto), false, `${Object.keys(datos)}: ${texto}`);
    }
  }
  assert.ok((await pagina({ criterio: "Muestra `<b>` y ``a ` <i>``" })).texto.includes("Muestra `<b>` y ``a ` <i>``"));

  // Una pantalla dice dónde verla con un enlace o una ruta, en una línea, y sus casos son casos.
  const reparto = { nombre: "Reparto", donde: "https://dibujos.test/x", casos: ["UC-1401"] };
  for (const [mala, aviso] of [[{ donde: "https://dibujos.test/x)\n\n<!--\n" }, /Pantalla 1.*«donde»/], [{ donde: "http://" }, /Pantalla 1.*«donde»/], [{ casos: ["UC-1401\n\n<!--\n"] }, /Pantalla 1.*«casos»/], [{ casos: "todos" }, /Pantalla 1.*«casos»/]]) {
    const r = await pagina({ pantallas: [{ ...reparto, ...mala }] });
    assert.deepEqual([r.code, r.texto], [1, ""], JSON.stringify(mala));
    assert.match(r.salida, aviso);
  }
  const { texto } = await pagina({ pantallas: [{ ...reparto, donde: "https://dibujos.test/x)<!--(y" }, { nombre: "Turnos", donde: "doc/a)<!--(b.html" }] });
  assert.match(texto, /\[Reparto\]\(https:\/\/dibujos\.test\/x%29%3C!--%28y\)/);
  assert.match(texto, /\[Turnos\]\(\.\.\/\.\.\/\.\.\/doc\/a%29%3C!--%28b\.html\)/);
});

test("AC-01: desde un satélite, el bloque, los planes y la página son los del orquestador", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const root = proyecto();
  const satelite = join(root, "repositorios/tienda_api");
  mkdirSync(satelite, { recursive: true });
  escribe(satelite, ".claude/settings.local.json", { multirepo: { enabled: true, role: "satellite", orchestrator: "../.." } });
  const r = await specbox(["pagina", "EP-03"], { root: satelite, tablero });
  assert.equal(r.code, 0, r.salida);
  assert.ok(hayPagina(root) && !hayPagina(satelite));
});

test("La página sale en inglés si el bloque lo dice, sin nada en español", async () => {
  // contract: AC-01.pre1, AC-01.post1, AC-02.post1, AC-03.post1
  const tablero = new Tablero({ epica: "Dispatch", casos: [caso("UC-1401", { ...EP, nombre: "Dispatch an order", criterios: ["The list shows the orders of the day"] }), caso("UC-1402", { ...EP, nombre: "Change who delivers", criterios: ["Whoever joins sees it in 10 seconds"], estado: "done" })] });
  const datos = bloque({
    idioma: "en", titulo: "Dispatch", que: "Orders are dispatched on their own.", para_quien: "Whoever delivers.", no_se_hace: ["Charging"], hecho_cuando: ["Nobody phones"],
    casos: [{ uc: "UC-1402" }, { uc: "UC-1401", depende_de: [{ uc: "UC-1402", porque: "Uses its list" }] }],
    decisiones: [{ que: "Which list", recomendada: "The one of the day", porque: "It is shorter", si_se_cambia: "In the code" }],
  });
  const root = proyecto({ datos, planes: { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("Two orders at once", { motivo: "Both are kept" })] }) } });
  const r = await specbox(["pagina", "EP-03"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  const pagina = laPagina(root);
  assert.match(pagina, /^# Block EP-03: Dispatch\n/);
  for (const titulo of ["What gets done", "What your yes covers", "What I decided", "Order of the cases", "Screens", "Criteria", "Edge cases"]) parte(pagina, titulo);
  assert.match(parte(pagina, "What your yes covers"), /Spend money/);
  assert.doesNotMatch(pagina, /[áéíóúñ¿¡«»]/i);
});

// ── AC-02: las decisiones ──────────────────────────────────────────────

test("AC-02: cada decisión sale numerada, con la recomendada, su motivo y qué supone cambiarla", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const decisiones = [
    { que: "Qué pasa si nadie coge el pedido", recomendada: "Vuelve a la lista a los 10 minutos", porque: "Nadie se queda esperando", si_se_cambia: "Es un ajuste" },
    { que: "Quién puede cambiarlo", recomendada: "Quien lleva la tienda", porque: "Es quien responde", si_se_cambia: "Un permiso nuevo y su pantalla" },
  ];
  const root = proyecto({ datos: bloque({ decisiones }) });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  assert.deepEqual(filas(parte(laPagina(root), "Lo que he decidido yo")), decisiones.map((d, i) => [`D${i + 1}`, d.que, d.recomendada, d.porque, d.si_se_cambia]));

  const sin = proyecto();
  assert.equal((await specbox(["pagina", "EP-03"], { root: sin, tablero })).code, 0);
  const nada = parte(laPagina(sin), "Lo que he decidido yo");
  assert.match(nada, /ninguna decisión/);
  assert.deepEqual(filas(nada), []);
});

test("AC-02: una decisión a medias no deja hacer la página, y dice qué le falta", async () => {
  // contract: AC-02.pre1, AC-02.post2
  const entera = { que: "Quién puede cambiarlo", recomendada: "Quien lleva la tienda", porque: "Es quien responde", si_se_cambia: "Un permiso nuevo" };
  for (const campo of Object.keys(entera)) {
    const root = proyecto({ datos: bloque({ decisiones: [entera, { ...entera, [campo]: "" }] }) });
    const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] }) });
    assert.equal(r.code, 1, campo);
    assert.match(r.salida, new RegExp(`D2.*«${campo}»`));
    assert.equal(hayPagina(root), false);
  }
});

// ── AC-03: qué cubre el sí ─────────────────────────────────────────────

test("AC-03: la página dice qué cubre el sí y qué no cubre nunca", async () => {
  // contract: AC-03.pre1, AC-03.post1
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const root = proyecto({ datos: bloque({ limite_semana: 75 }) });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const cubre = parte(laPagina(root), "Qué cubre tu sí");
  const columnas = filas(cubre);
  assert.deepEqual(columnas.map((f) => f[0]).filter(Boolean), ["Subir ramas", "Abrir PR", "Fusionarlas"]);
  assert.deepEqual(columnas.map((f) => f[1]), Object.values(PROHIBIDOS));
  assert.match(cubre, /75 %/);
  const { covers, week_limit } = delComentario(laPagina(root), "specbox:bloque");
  assert.deepEqual({ covers, week_limit }, { covers: ["push_branches", "open_prs", "merge_prs"], week_limit: 75 });

  // Los otros dos que se pueden pedir: el entorno de pruebas y sus datos. Y sin límite, el 90 %.
  const conPruebas = proyecto({ datos: bloque({ cubre: ["reset_test_data", "deploy_test", "push_branches"], limite_semana: undefined }) });
  assert.equal((await specbox(["pagina", "EP-03"], { root: conPruebas, tablero })).code, 0);
  assert.deepEqual(filas(parte(laPagina(conPruebas), "Qué cubre tu sí")).map((f) => f[0]).filter(Boolean),
    ["Subir ramas", "Publicar en el entorno de pruebas", "Rehacer los datos de ejemplo del entorno de pruebas"]);
  assert.equal(delComentario(laPagina(conPruebas), "specbox:bloque").week_limit, 90);
});

test("AC-03: un bloque que incluye uno de los cinco permisos, o uno que no existe, se rechaza", async () => {
  // contract: AC-03.pre1, AC-03.post2
  for (const [permiso, texto] of [...Object.entries(PROHIBIDOS), ["lo_que_haga_falta", "lo_que_haga_falta"]]) {
    const root = proyecto({ datos: bloque({ cubre: ["push_branches", permiso] }) });
    const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
    const r = await specbox(["pagina", "EP-03"], { root, tablero });
    assert.equal(r.code, 1, permiso);
    assert.match(r.salida, new RegExp(texto, "i"));
    assert.equal(hayPagina(root), false, permiso);
  }
  for (const limite_semana of [0, 101, 90.5, "90"]) {
    const root = proyecto({ datos: bloque({ limite_semana }) });
    const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] }) });
    assert.equal(r.code, 1, String(limite_semana));
    assert.match(r.salida, /«limite_semana»/);
  }
});

// ── AC-04: después del sí ──────────────────────────────────────────────

test("AC-04: los casos límite propuestos quedan aceptados en sus planes, y la página dice quién y cuándo", async () => {
  // contract: AC-04.pre1, AC-04.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP), caso("UC-1409", EP)] });
  const planes = {
    "us-14_plan.md": plan("US-14", {
      "UC-1401": [limite("Uno"), limite("Dos con «a | b»"), limite("Ya estaba", { decision: "Aceptado", motivo: "Ana, ayer" }), limite("No se hace", { decision: "Rechazado", motivo: "No compensa" })],
      "UC-1402": [limite("Tres")],
      "UC-1409": [limite("De otro bloque")],
    }),
  };
  const root = proyecto({ datos: bloque({ fuera: [{ uc: "UC-1409", porque: "Va después" }] }), planes });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  // Un caso límite ya rechazado no se pregunta otra vez.
  assert.deepEqual(filas(parte(laPagina(root), "Casos límite")).map((f) => f[1]), ["Uno", "Dos con «a | b»", "Ya estaba", "Tres"]);
  tablero.aprobar(laPagina(root));

  const r = await specbox(["aprobado", "EP-03"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  // Solo cambia la decisión de las tres filas propuestas del bloque: el resto del plan, byte a byte.
  const esperado = planes["us-14_plan.md"].split("\n").map((l) => (l.includes("De otro bloque") ? l : l.replace("| Propuesto |", "| Aceptado |"))).join("\n");
  assert.equal(elPlan(root), esperado);
  const pagina = laPagina(root);
  const dia = new Date(tablero.aprobacion.at).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
  assert.match(pagina.split("\n").slice(0, 8).join("\n"), new RegExp(`Aprobada por Ana Prueba el ${dia}`));
  assert.ok(delComentario(pagina, "specbox:bloque"), "la página pierde los datos del bloque");

  // Repetirla no cambia nada.
  assert.equal((await specbox(["aprobado", "EP-03"], { root, tablero })).code, 0);
  assert.equal(laPagina(root), pagina);
  assert.equal(elPlan(root), esperado);
});

test("AC-04: sin el sí de esa misma página no se apunta nada", async () => {
  // contract: AC-04.pre1, AC-04.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const root = proyecto();
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const [plan1, pagina1] = [elPlan(root), laPagina(root)];
  const sinSi = await specbox(["aprobado", "EP-03"], { root, tablero });
  assert.equal(sinSi.code, 1);
  assert.match(sinSi.salida, /no tiene el sí/);
  assert.deepEqual([elPlan(root), laPagina(root)], [plan1, pagina1]);

  // El sí es de la página de antes: la de ahora tiene otros criterios.
  tablero.aprobar(pagina1);
  tablero.cambia("UC-1402", "AC-01", "Otra cosa que muestra la lista");
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  const pagina2 = laPagina(root);
  const deOtra = await specbox(["aprobado", "EP-03"], { root, tablero });
  assert.equal(deOtra.code, 1);
  assert.match(deOtra.salida, /UC-1402/);
  assert.deepEqual([elPlan(root), laPagina(root)], [plan1, pagina2]);
});

test("AC-04: el sí es de la página que se leyó: con otros casos límite u otras decisiones, no vale para la nueva", async () => {
  // contract: AC-04.pre1, AC-04.post4
  const casos = () => new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const decisiones = [{ que: "Quién lo cambia", recomendada: "La tienda", porque: "Responde", si_se_cambia: "Un permiso" }];
  const enElPlan = (...filas) => plan("US-14", { "UC-1401": [limite("Uno"), ...filas], "UC-1402": [limite("Tres")] });
  const cambios = [
    ["un caso límite nuevo", (root) => escribe(root, "doc/plans/us-14_plan.md", enElPlan(limite("Uno más, que nadie ha leído")))],
    ["otro motivo", (root) => escribe(root, "doc/plans/us-14_plan.md", enElPlan().replace("Se ve antes de construir", "Se hace otra cosa"))],
    ["otra decisión", (root) => escribe(root, "doc/bloques/EP-03/bloque.json", bloque({ decisiones: [{ ...decisiones[0], recomendada: "Cualquiera" }] }))],
    ["otro «qué se hace»", (root) => escribe(root, "doc/bloques/EP-03/bloque.json", bloque({ decisiones, que: "Otra cosa." }))],
  ];
  for (const [nombre, cambiar] of cambios) {
    const tablero = casos();
    const root = proyecto({ datos: bloque({ decisiones }), planes: { "us-14_plan.md": enElPlan() } });
    await specbox(["pagina", "EP-03"], { root, tablero });
    tablero.aprobar(laPagina(root));
    // Hacer otra vez la misma página no cambia nada: el sí sigue siendo suyo.
    await specbox(["pagina", "EP-03"], { root, tablero });
    assert.equal(delComentario(laPagina(root), "specbox:bloque").page, tablero.aprobacion.page, nombre);

    cambiar(root);
    assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0, nombre);
    const [plan1, pagina1] = [elPlan(root), laPagina(root)];
    const r = await specbox(["aprobado", "EP-03"], { root, tablero });
    assert.equal(r.code, 1, nombre);
    assert.match(r.salida, /no es el de esta página/);
    assert.deepEqual([elPlan(root), laPagina(root)], [plan1, pagina1], nombre);
  }
});

test("un si con un caso rechazado", async () => {
  // contract: AC-04.pre1, AC-04.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const planes = { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("Uno"), limite("Dos")], "UC-1402": [limite("Tres")] }) };
  const root = proyecto({ planes });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  tablero.aprobar(laPagina(root));

  const noExiste = await specbox(["aprobado", "EP-03", "--menos", "9=ese no"], { root, tablero });
  assert.equal(noExiste.code, 1);
  assert.match(noExiste.salida, /\b9\b/);
  assert.equal(elPlan(root), planes["us-14_plan.md"]);

  const r = await specbox(["aprobado", "EP-03", "--menos", "2=ese no hace falta | de momento"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  const decision = Object.fromEntries(filas(elPlan(root)).filter((f) => f.length === 5).map((f) => [f[0], [f[2], f[3]]]));
  assert.equal(decision.Uno[0], "Aceptado");
  assert.equal(decision.Tres[0], "Aceptado");
  assert.equal(decision.Dos[0], "Rechazado");
  assert.match(decision.Dos[1], /Ana Prueba.*«ese no hace falta \| de momento»/);
  assert.match(laPagina(root), /ese no hace falta \\?\| de momento/);
});

test("un si con un cambio", async () => {
  // contract: AC-04.pre1, AC-04.post4
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const planes = { "us-14_plan.md": plan("US-14", { "UC-1401": [limite("Nadie contesta", { motivo: "Vuelve a la lista a los 10 minutos" })], "UC-1402": [limite("Tres")] }) };
  const decisiones = [{ que: "Quién lo cambia", recomendada: "Quien lleva la tienda", porque: "Responde", si_se_cambia: "Un permiso" }];
  const root = proyecto({ planes, datos: bloque({ decisiones }) });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  tablero.aprobar(laPagina(root));

  const cambios = ["1=que el plazo sea de 20 minutos", "D1=que lo cambie cualquiera del turno", "UC-1402/AC-01=mejor los de la semana"];
  const r = await specbox(["aprobado", "EP-03", ...cambios.flatMap((c) => ["--cambio", c])], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  const fila = filas(elPlan(root)).find((f) => f[0] === "Nadie contesta");
  assert.equal(fila[2], "Aceptado");
  assert.match(fila[3], /^Vuelve a la lista a los 10 minutos.*Ana Prueba.*«que el plazo sea de 20 minutos»/);
  const pagina = laPagina(root);
  for (const c of cambios) assert.ok(pagina.includes(c.split("=")[1]), c);
  // Repetirla no apunta nada dos veces.
  const plan1 = elPlan(root);
  assert.equal((await specbox(["aprobado", "EP-03", ...cambios.flatMap((c) => ["--cambio", c])], { root, tablero })).code, 0);
  assert.deepEqual([laPagina(root), elPlan(root)], [pagina, plan1]);

  // Un cambio de algo que no está en la página no se apunta.
  for (const c of ["D7=otra", "UC-1402/AC-09=otra", "UC-1499/AC-01=otra", "sin igual"]) {
    assert.equal((await specbox(["aprobado", "EP-03", "--cambio", c], { root, tablero })).code, 1, c);
  }
  assert.equal(laPagina(root), pagina);
});

// ── AC-05: lo que cambia después del sí ────────────────────────────────

test("AC-05: si cambia un criterio, solo ese caso queda sin aprobar, y el estado dice cuál y por qué", async () => {
  // contract: AC-05.pre1, AC-05.post1, AC-05.post3
  const cambios = [
    ["changed", "AC-02", (t) => t.cambia("UC-1402", "AC-02", "Queda registrado el día")],
    ["added", "AC-03", (t) => t.casos.get("UC-1402").criterios.push({ id: "AC-03", text: "Aparece un aviso", internal: false })],
    ["retired", "AC-01", (t) => t.casos.get("UC-1402").criterios.shift()],
  ];
  for (const [tipo, ac, cambiar] of cambios) {
    const { tablero, root, estado } = await aprobado();
    const antes = await estado();
    assert.equal(antes.code, 0, antes.salida);
    assert.deepEqual(situaciones(antes), { "UC-1401": "listo", "UC-1402": "listo", "UC-1403": "listo" });
    assert.equal(antes.json.aprobado.por, "Ana Prueba");
    assert.deepEqual(antes.json.aprobado.cubre, ["push_branches", "open_prs", "merge_prs"]);

    cambiar(tablero);
    const despues = await estado();
    assert.deepEqual(situaciones(despues), { "UC-1401": "listo", "UC-1402": "sin_aprobar", "UC-1403": "listo" });
    const suyo = despues.json.casos.find((c) => c.uc === "UC-1402");
    assert.deepEqual(suyo.cambios[tipo], [ac], tipo);
    assert.ok(suyo.motivo.includes(ac), suyo.motivo);
    const texto = (await specbox(["estado", "EP-03"], { root, tablero })).salida;
    assert.match(texto, new RegExp(`UC-1402.*sin aprobar.*${ac}`));
    assert.doesNotMatch(texto, /UC-140[13].*sin aprobar/);
  }
});

test("AC-05: un caso añadido después del sí queda sin aprobar, venga de la épica o de la lista", async () => {
  // contract: AC-05.pre1, AC-05.post2, AC-05.post3
  const deLaEpica = await aprobado();
  deLaEpica.tablero.casos.set("UC-1404", caso("UC-1404", EP));
  const uno = await deLaEpica.estado();
  assert.deepEqual(situaciones(uno), { "UC-1401": "listo", "UC-1402": "listo", "UC-1403": "listo", "UC-1404": "sin_aprobar" });
  assert.match(uno.json.casos.at(-1).motivo, /se añadió después/);

  const deLaLista = await aprobado();
  deLaLista.tablero.casos.set("UC-0901", caso("UC-0901"));
  escribe(deLaLista.root, "doc/bloques/EP-03/bloque.json", bloque({ casos: ["UC-1401", "UC-1402", "UC-1403", "UC-0901"].map((uc) => ({ uc })) }));
  const dos = await deLaLista.estado();
  assert.equal(situaciones(dos)["UC-0901"], "sin_aprobar");
  assert.equal(Object.values(situaciones(dos)).filter((s) => s === "listo").length, 3);
});

test("AC-05: quien depende de un caso sin aprobar espera, y otro sí lo arregla", async () => {
  // contract: AC-05.pre1, AC-05.post3
  const casos = [{ uc: "UC-1401" }, { uc: "UC-1402", depende_de: [{ uc: "UC-1401", porque: "Usa su lista" }] }, { uc: "UC-1403" }];
  const { tablero, root, estado } = await aprobado({ datos: bloque({ casos }) });
  const espera = (await estado()).json.casos.find((c) => c.uc === "UC-1402");
  assert.deepEqual([espera.situacion, espera.espera_a], ["espera", ["UC-1401"]]);

  tablero.cambia("UC-1401", "AC-01", "Otra lista que muestra lo mismo");
  assert.deepEqual(situaciones(await estado()), { "UC-1401": "sin_aprobar", "UC-1402": "espera", "UC-1403": "listo" });
  assert.equal((await specbox(["pagina", "EP-03"], { root, tablero })).code, 0);
  tablero.aprobar(laPagina(root));
  assert.deepEqual(situaciones(await estado()), { "UC-1401": "listo", "UC-1402": "espera", "UC-1403": "listo" });

  tablero.casos.get("UC-1401").estado = "in_progress";
  assert.deepEqual(situaciones(await estado()), { "UC-1401": "en_marcha", "UC-1402": "espera", "UC-1403": "listo" });
  tablero.casos.get("UC-1401").estado = "done";
  assert.deepEqual(situaciones(await estado()), { "UC-1401": "hecho", "UC-1402": "listo", "UC-1403": "listo" });
  tablero.casos.delete("UC-1403");
  assert.equal(situaciones(await estado())["UC-1403"], "retirado");
});

test("AC-05: un bloque sin aprobar lo dice, y no tiene ningún caso listo", async () => {
  // contract: AC-05.pre1, AC-05.post3
  const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)] });
  const r = await specbox(["estado", "EP-03", "--json"], { root: proyecto(), tablero });
  assert.equal(r.code, 0, r.salida);
  assert.equal(r.json.aprobado, null);
  assert.deepEqual(situaciones(r), { "UC-1401": "sin_aprobar", "UC-1402": "sin_aprobar" });
});

// ── Los casos límite del plan ──────────────────────────────────────────

test("un caso ya hecho no entra en el sí", async () => {
  // contract: AC-01.pre1, AC-01.post3
  const estados = { "UC-1401": "done", "UC-1402": "in_progress", "UC-1403": "review", "UC-1404": "backlog" };
  const tablero = new Tablero({ epica: "El reparto", casos: Object.entries(estados).map(([uc, estado]) => caso(uc, { ...EP, estado })) });
  const depende_de = [{ uc: "UC-1401", porque: "Usa su lista" }, { uc: "UC-1402", porque: "Y su aviso" }];
  const datos = bloque({ casos: [{ uc: "UC-1401" }, { uc: "UC-1402" }, { uc: "UC-1403" }, { uc: "UC-1404", depende_de }] });
  // Solo hace falta el plan de lo que se aprueba.
  const root = proyecto({ datos, planes: { "us-14_plan.md": plan("US-14", { "UC-1404": [limite("Uno")] }) } });
  const r = await specbox(["pagina", "EP-03", "--json"], { root, tablero });
  assert.equal(r.code, 0, r.salida);
  assert.deepEqual(r.json.cuentas, { casos: 1, criterios: 2, casos_limite: 1, decisiones: 0 });
  assert.deepEqual(r.json.fuera_del_si.map((c) => [c.uc, c.situacion]), [["UC-1401", "hecho"], ["UC-1402", "en_marcha"], ["UC-1403", "en_marcha"]]);
  const pagina = laPagina(root);
  const orden = parte(pagina, "Orden de los casos");
  assert.match(orden, /UC-1401.*ya hecho/);
  assert.match(orden, /UC-1402.*en marcha/);
  assert.match(orden, /UC-1403.*en marcha/);
  assert.doesNotMatch(parte(pagina, "Criterios"), /UC-140[123]/);
  assert.deepEqual(delComentario(pagina, "specbox:bloque").cases.map((c) => [c.uc_id, c.depends_on]), [["UC-1404", ["UC-1401", "UC-1402"]]]);

  // Con todo hecho no queda nada que aprobar.
  for (const c of tablero.casos.values()) c.estado = "done";
  const nada = await specbox(["pagina", "EP-03"], { root, tablero });
  assert.equal(nada.code, 1);
  assert.match(nada.salida, /ningún caso por aprobar/);
});

test("dependencias en circulo o de fuera", async () => {
  // contract: AC-01.pre1, AC-01.post5
  const de = (uc, ...otros) => ({ uc, depende_de: otros.map((o) => ({ uc: o, porque: "La necesita" })) });
  const casos = [caso("UC-1401", EP), caso("UC-1402", EP), caso("UC-1403", EP), caso("UC-0901"), caso("UC-0902", { estado: "done" })];
  const probar = async (...orden) => {
    const root = proyecto({ datos: bloque({ casos: orden }) });
    const r = await specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos }) });
    return { ...r, hay: hayPagina(root) };
  };
  const circulo = await probar(de("UC-1401", "UC-1403"), de("UC-1402", "UC-1401"), de("UC-1403", "UC-1402"));
  assert.deepEqual([circulo.code, circulo.hay], [1, false]);
  assert.match(circulo.salida, /círculo/);
  for (const uc of ["UC-1401", "UC-1402", "UC-1403"]) assert.ok(circulo.salida.includes(uc), uc);

  const alReves = await probar(de("UC-1401", "UC-1402"), de("UC-1402"), de("UC-1403"));
  assert.deepEqual([alReves.code, alReves.hay], [1, false]);
  assert.match(alReves.salida, /UC-1401.*UC-1402.*después/);

  const deFuera = await probar(de("UC-1401", "UC-0901"), de("UC-1402"), de("UC-1403", "UC-1403"));
  assert.deepEqual([deFuera.code, deFuera.hay], [1, false]);
  assert.match(deFuera.salida, /UC-1401.*UC-0901.*sin terminar/);
  assert.match(deFuera.salida, /UC-1403.*sí mism/);

  // De fuera, pero ya hecha: no estorba.
  const hecha = await probar(de("UC-1401", "UC-0902"), de("UC-1402"), de("UC-1403"));
  assert.equal(hecha.code, 0, hecha.salida);
});

test("un bloque de 51 casos", async () => {
  // contract: AC-01.pre1, AC-01.post5
  const cadena = (us, n) => Array.from({ length: n }, (_, i) => `UC-${us}${String(i + 1).padStart(2, "0")}`);
  const probar = async (segundos) => {
    const [a, b] = [cadena(14, 26), cadena(15, segundos)];
    const encadenar = (ucs) => ucs.map((uc, i) => ({ uc, ...(i && { depende_de: [{ uc: ucs[i - 1], porque: "Va detrás" }] }) }));
    const casos = [...encadenar(a), ...encadenar(b)];
    casos[26].depende_de = [{ uc: "UC-1401", porque: "Usa su lista" }];
    const root = proyecto({ datos: bloque({ casos }) });
    return specbox(["pagina", "EP-03"], { root, tablero: new Tablero({ epica: "El reparto", casos: [...a, ...b].map((uc) => caso(uc, EP)) }) });
  };
  const r = await probar(25);
  assert.equal(r.code, 1);
  assert.match(r.salida, /51.*50/);
  // Entre la historia 14 y la 15 solo hay una dependencia, y es el corte más cercano a la mitad.
  assert.match(r.salida, /UC-1426.*UC-1501/s);
  assert.equal((await probar(24)).code, 0);
});

test("un si de hace 31 dias", async () => {
  // contract: AC-05.pre1, AC-05.post3
  const viejo = await aprobado({ hace: 31 });
  const r = await viejo.estado();
  assert.equal(r.json.recordatorio, true);
  assert.deepEqual(situaciones(r), { "UC-1401": "listo", "UC-1402": "listo", "UC-1403": "listo" });
  assert.match((await specbox(["estado", "EP-03"], viejo)).salida, /31 días/);
  assert.equal((await (await aprobado({ hace: 29 })).estado()).json.recordatorio, false);
  // Con un caso ya empezado no hace falta recordarlo.
  viejo.tablero.casos.get("UC-1402").estado = "in_progress";
  assert.equal((await viejo.estado()).json.recordatorio, false);
});

// ── Lo que hace falta antes ────────────────────────────────────────────

test("Un servidor que todavía no registra bloques: hay página, y dice que su sí no se puede registrar", async () => {
  // contract: AC-01.pre1, AC-01.post1
  for (const admite of ["antiguo", "sin-tabla"]) {
    const tablero = new Tablero({ epica: "El reparto", casos: [caso("UC-1401", EP), caso("UC-1402", EP)], admite });
    const root = proyecto();
    const r = await specbox(["pagina", "EP-03"], { root, tablero });
    assert.equal(r.code, 0, r.salida);
    assert.match(r.salida, /todavía no registra bloques/);
    const pagina = laPagina(root);
    assert.match(pagina, /todavía no registra bloques/);
    assert.equal(delComentario(pagina, "specbox:bloque"), null);
    assert.ok(parte(pagina, "Criterios").includes("La lista de UC-1401 muestra los pedidos del día"));
    for (const orden of ["estado", "aprobado"]) {
      const otra = await specbox([orden, "EP-03"], { root, tablero });
      assert.equal(otra.code, 2, orden);
      assert.match(otra.salida, /todavía no registra bloques/);
    }
  }
});

test("Sin lo que hace falta, la orden lo dice y no pregunta nada al tablero", async () => {
  const tablero = new Tablero({ casos: [] });
  const root = proyecto();
  const casos = [
    [["pagina", "EP-09"], {}, 2, /doc\/bloques\/EP-09\/bloque\.json/],
    [["pagina", "../../fuera"], {}, 1, /no es un nombre de bloque/],
    [["pagina"], {}, 1, /specbox bloque/],
    [["otra", "EP-03"], {}, 1, /specbox bloque/],
    [["pagina", "EP-03"], { credencial: false }, 2, /specbox login/],
  ];
  for (const [args, mas, code, aviso] of casos) {
    const r = await specbox(args, { root, tablero, ...mas });
    assert.equal(r.code, code, `${args}: ${r.salida}`);
    assert.match(r.salida, aviso);
  }
  const freeform = proyecto();
  escribe(freeform, ".claude/project-config.json", { backend_type: "freeform", freeform_root_absolute: join(freeform, "doc/tracking") });
  const ff = await specbox(["pagina", "EP-03"], { root: freeform, tablero });
  assert.equal(ff.code, 2);
  assert.match(ff.salida, /native/);

  escribe(root, "doc/bloques/EP-03/bloque.json", "{ esto no es JSON");
  const roto = await specbox(["pagina", "EP-03"], { root, tablero });
  assert.equal(roto.code, 1);
  assert.match(roto.salida, /bloque\.json/);
  escribe(root, "doc/bloques/EP-03/bloque.json", bloque({ bloque: "EP-04" }));
  assert.match((await specbox(["pagina", "EP-03"], { root, tablero })).salida, /EP-04/);
  assert.deepEqual(tablero.llamadas, []);
});
