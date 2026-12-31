// UC-17802 (US-178) — los accesos de un bloque se piden antes de empezar: `specbox bloque accesos` y `siguiente`, y lo que
// cambian en la página y en el estado.
//
// El contrato está en .quality/evidence/UC-17802/acceptance/contract.json. El tablero es de mentira (helpers/bloque-arnes.mjs) y
// el equipo también (helpers/accesos-arnes.mjs), menos en la penúltima prueba, que lanza la orden y los programas de verdad.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ACCESOS, Equipo, SECRETOS, SIN, carpeta, de, desde } from "./helpers/accesos-arnes.mjs";
import { Tablero, bloque, caso, delComentario, filas, hayPagina, laPagina, parte, proyecto } from "./helpers/bloque-arnes.mjs";

const EP = { epica: "EP-03" };
const HORA = 3_600_000;
const POR_LA_PERSONA = "solo lo puede hacer la persona";
const SEIS = [
  { uc: "UC-1401" },
  { uc: "UC-1402" },
  { uc: "UC-1403", depende_de: [{ uc: "UC-1402", porque: "Usa su lista" }] },
  { uc: "UC-1404" },
  { uc: "UC-1405", depende_de: [{ uc: "UC-1404", porque: "Usa su aviso" }] },
  { uc: "UC-1406" },
];
const rutaDeLoGuardado = (root) => join(root, ".quality/bloques/EP-03.json");
const loGuardado = (root) => JSON.parse(readFileSync(rutaDeLoGuardado(root), "utf8"));
const aLas = (ms) => new Date(ms).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
const situaciones = (r) => Object.fromEntries(r.json.casos.map((c) => [c.uc, c.situacion]));
/** El nombre de un programa, venga con su ruta o sin ella. */
const nombreDe = (programa) => programa.split(/[\\/]/).at(-1);
const haceNada = (cuando) => Math.abs(Date.now() - new Date(cuando)) < 60_000;

/** Un bloque con esos casos y accesos (con null, sin decir nada de ellos), su página hecha y, si se pide, el sí de la persona. */
async function preparado({ accesos = ACCESOS, casos = [{ uc: "UC-1401" }, { uc: "UC-1402" }], equipo = new Equipo(), si = false, ...mas } = {}) {
  const tablero = new Tablero({ epica: "El reparto", casos: casos.map((c) => caso(c.uc, EP)) });
  const root = proyecto({ datos: bloque({ casos, accesos: accesos ?? undefined, ...mas }) });
  const orden = (...args) => desde(equipo, args, { root, tablero });
  const r = await orden("pagina", "EP-03");
  assert.equal(r.code, 0, r.salida);
  if (si) tablero.aprobar(laPagina(root));
  const tabla = () => Object.fromEntries(filas(parte(laPagina(root), "Accesos")).map(([nombre, ...resto]) => [nombre, resto]));
  return { root, tablero, equipo, orden, tabla };
}

// ── AC-01: la página dice qué accesos hacen falta ──────────────────────

test("AC-01: la página muestra cada acceso, comprobado o pendiente, y los casos que lo necesitan", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const { tabla, equipo } = await preparado({ equipo: new Equipo({ docker: false, aws: {} }) });
  const accesos = tabla();
  assert.deepEqual(Object.keys(accesos), ACCESOS.map((a) => a.nombre));
  assert.deepEqual(Object.values(accesos).map(([estado]) => estado),
    ["comprobado", "comprobado", "comprobado", "pendiente", "comprobado", "pendiente", "comprobado", "comprobado", "pendiente"]);
  assert.match(accesos["Clave de la API de la tienda"][1], /todos/i);
  assert.equal(accesos["Subir ramas a tienda_api"][1], "UC-1401, UC-1402");
  assert.equal(accesos["Sesión de AWS de pruebas"][1], "UC-1402");
  // Solo se lanzan estos cinco, con lo suyo: un programa se busca, y lo que viene escrito en el bloque se enseña.
  assert.deepEqual([...new Set(equipo.lanzados.map(([programa]) => nombreDe(programa)))].sort(), ["aws", "claude", "docker", "gh", "security"]);
});

test("un bloque sin accesos", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const { root } = await preparado({ accesos: [] });
  assert.match(parte(laPagina(root), "Accesos"), /No hace falta ninguno/);
  assert.deepEqual(filas(parte(laPagina(root), "Accesos")), []);
  // Si nadie ha dicho nada de los accesos, no se da por hecho que no hagan falta.
  const { root: otro, orden } = await preparado({ accesos: null });
  assert.match(parte(laPagina(otro), "Accesos"), /no dice qué accesos necesita/);
  assert.match((await orden("pagina", "EP-03")).salida, /no dice qué accesos necesita/);
});

test("AC-01: un acceso mal descrito no deja hacer la página, y la orden dice qué le pasa", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const [llavero, variable, github, aws, , , programa, web, a_mano] = ACCESOS;
  const malos = [
    [[{ ...llavero, servicio: "" }], /clave.*«servicio»/i],
    [[{ ...github, repo: "sin barra" }], /github.*«repo»/i],
    [[{ ...variable, variable: "CON ESPACIOS" }], /variable.*«variable»/i],
    [[{ ...programa, programa: "ffmpeg; rm -rf /" }], /ffmpeg.*«programa»/i],
    [[{ ...web, url: "https://ana:clave@pruebas.tienda.test/" }], /web.*«url»/i],
    [[{ ...web, url: "file:///etc/passwd" }], /web.*«url»/i],
    [[{ ...web, url: "https://pruebas.tienda.test/salud?token=ana:clave" }], /web.*«url»/i],
    ...[variable, programa, a_mano].map((a) => [[{ ...a, como: undefined }], new RegExp(`${a.id}.*«como»`, "i")]),
    [[{ ...a_mano, como: "https://ana:clave@developer.apple.com/account" }], /apple.*«como»/i],
    [[{ ...a_mano, como: "curl https://avisos.test/alta?tab=1&API_Key=ana:clave" }], /apple.*«como»/i],
    [[{ ...aws, clase: "orden_libre" }], /aws.*orden_libre/i],
    [[{ ...aws, comando: "aws s3 rm" }], /aws.*«comando»/i],
    [[{ ...aws, casos: ["UC-1499"] }], /aws.*UC-1499/i],
    [[{ ...aws, casos: [] }], /aws.*«casos»/i],
    [[{ ...aws, id: "../fuera" }], /«id»/],
    [[{ ...aws, nombre: " " }], /aws.*«nombre»/i],
    [[aws, aws], /aws.*repetid/i],
    [{ aws }, /«accesos»/],
  ];
  const sinPagina = async (cambios, aviso) => {
    const tablero = new Tablero({ epica: "El reparto", casos: ["UC-1401", "UC-1402"].map((uc) => caso(uc, EP)) });
    const root = proyecto({ datos: bloque(cambios) });
    const r = await desde(new Equipo(), ["pagina", "EP-03"], { root, tablero });
    assert.equal(r.code, 1, `${aviso}: ${r.salida}`);
    assert.match(r.salida, aviso);
    assert.equal(hayPagina(root), false, String(aviso));
    assert.ok(!r.salida.includes("ana:clave"), "enseña la contraseña de la dirección");
  };
  for (const [accesos, aviso] of malos) await sinPagina({ accesos }, aviso);
  // El nombre de un apartado no es una clave.
  await preparado({ accesos: [{ ...a_mano, casos: ["UC-1401"], como: "https://avisos.test/cuenta?seccion=token&tab=keys#key" }] });
  for (const duracion_horas of [0, "26"]) await sinPagina({ accesos: [], duracion_horas }, /«duracion_horas»/);
});

test("AC-01: la suscripción de Claude vale con la sesión y con su clave de larga duración, y con otra forma de entrar, no", async () => {
  // contract: AC-01.pre1, AC-01.post1
  for (const [authMethod, estado] of [["claude.ai", "comprobado"], ["oauth_token", "comprobado"], ["api_key", "pendiente"], ["third_party", "pendiente"]]) {
    const { tabla } = await preparado({ accesos: [de("claude", "UC-1401")], equipo: new Equipo({ claude: { loggedIn: true, authMethod } }) });
    assert.equal(tabla()["Suscripción de Claude"][0], estado, authMethod);
  }
});

test("AC-01: en un bloque en inglés, los accesos van en inglés", async () => {
  // contract: AC-01.pre1, AC-01.post1
  const { root, equipo, orden } = await preparado({ idioma: "en", accesos: [de("docker", "UC-1401")], equipo: new Equipo({ docker: false }) });
  const fila = () => filas(parte(laPagina(root), "Access"))[0];
  assert.deepEqual(fila().slice(0, 3), ["Docker en marcha", "pending", "UC-1401"]);
  equipo.docker = true;
  await orden("accesos", "EP-03");
  assert.equal(fila()[1], "checked");
});

test("un acceso que caduca a mitad", async () => {
  // contract: AC-01.pre1, AC-01.post2
  const accesos = [de("claude", "UC-1401"), de("aws", "UC-1402")];
  const caduca = Date.now() + 5 * HORA;
  const claude = { loggedIn: true, authMethod: "claude.ai", loginExpiresAt: new Date(caduca).toISOString() };
  const { root, orden } = await preparado({ accesos, duracion_horas: 26, equipo: new Equipo({ claude }) });
  const texto = parte(laPagina(root), "Accesos");
  const antes = texto.split("\n").filter((l) => /antes de que acabe el bloque/.test(l)).join("\n");
  assert.ok(antes.includes("Suscripción de Claude") && antes.includes(aLas(caduca)), texto);
  // Una sesión de AWS dura 12 horas como mucho, desde la primera vez que se vio.
  assert.ok(antes.includes("Sesión de AWS de pruebas") && antes.includes("como muy tarde"), texto);
  const deAws = async (vista) => {
    writeFileSync(join(carpeta(root, ".quality/bloques"), "EP-03.json"), JSON.stringify({ formato: 1, a_mano: {}, vistos: { aws: new Date(vista).toISOString() }, perdidos: {} }));
    const { json } = await orden("accesos", "EP-03", "--json");
    assert.ok(json.accesos.every((a) => a.estado === "comprobado" && a.aviso), JSON.stringify(json));
    return new Date(json.accesos.find((a) => a.id === "aws").caduca).getTime();
  };
  const vista = Date.now() - 10 * HORA;
  assert.equal(await deAws(vista), vista + 12 * HORA);
  // Si ya han pasado las 12 horas y sigue en pie, es otra sesión.
  assert.ok(await deAws(Date.now() - 13 * HORA) > Date.now() + 11 * HORA);

  // Si el bloque acaba antes, no hay nada que avisar.
  const corto = await preparado({ accesos, duracion_horas: 2, equipo: new Equipo({ claude }) });
  assert.doesNotMatch(parte(laPagina(corto.root), "Accesos"), /antes de que acabe/);
});

// ── AC-02: cómo se da cada uno ─────────────────────────────────────────

test("AC-02: cada acceso pendiente dice cómo se da, y al darlo pasa a comprobado", async () => {
  // contract: AC-02.pre1, AC-02.post1, AC-02.post2
  for (const [id, [quitar, como]] of Object.entries(SIN)) {
    const equipo = new Equipo();
    const antes = { ...equipo };
    quitar(equipo);
    const { nombre } = ACCESOS.find((a) => a.id === id);
    const { root, orden, tabla } = await preparado({ equipo });
    const [estado, , comoSeDa] = tabla()[nombre];
    assert.equal(estado, "pendiente", id);
    assert.ok(comoSeDa.replaceAll("`", "").includes(como), `${id}: ${comoSeDa}`);
    const r = await orden("accesos", "EP-03");
    assert.equal(r.code, 0, r.salida);
    assert.ok(r.salida.includes(nombre) && r.salida.includes(como), `${id}: ${r.salida}`);

    // Lo da la persona, y la orden pone al día la tabla de la página y nada más.
    Object.assign(equipo, antes);
    const sinAccesos = (p) => p.replace(parte(p, "Accesos"), "");
    const pagina = laPagina(root);
    assert.equal((await orden("accesos", "EP-03")).code, 0);
    assert.equal(tabla()[nombre][0], "comprobado", id);
    assert.equal(sinAccesos(laPagina(root)), sinAccesos(pagina), `${id}: ha cambiado algo más que los accesos`);
    // Con otra página hecha ahora, el sí que se registra es el mismo.
    await orden("pagina", "EP-03");
    assert.deepEqual(delComentario(laPagina(root), "specbox:bloque"), delComentario(pagina, "specbox:bloque"), id);
  }
});

test("AC-02: la orden es la del equipo de cada uno, y la de su clase de cuenta", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const como = async (id, cambios) => {
    const { orden } = await preparado({ accesos: [de(id, "UC-1401")], equipo: new Equipo(cambios) });
    const [acceso] = (await orden("accesos", "EP-03", "--json")).json.accesos;
    assert.equal(acceso.estado, "pendiente", id);
    return acceso.como;
  };
  assert.match(await como("clave", { llavero: [], platform: "linux" }), /secret-tool store .*'tienda-api'/);
  assert.match(await como("clave", { llavero: [], platform: "win32" }), /cmdkey .*tienda-api/);
  assert.match(await como("docker", { docker: false, platform: "linux" }), /systemctl start docker/);
  assert.match(await como("aws", { aws: {}, awsSso: ["pruebas"] }), /aws sso login --profile pruebas/);
  // La cuenta es la buena, pero no puede subir ramas ahí: el permiso se da en GitHub.
  assert.match(await como("github", { github: { activa: "ana-acme", sube: {} } }), /https:\/\/github\.com\/Acme\/tienda_api\/settings\/access/);
  // Con una clave de API en el entorno, Claude gastaría fuera de la suscripción.
  for (const variable of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) {
    assert.match(await como("claude", { env: { [variable]: SECRETOS[1] } }), new RegExp(variable));
  }
});

test("AC-02: lo que ningún programa puede comprobar pasa a comprobado cuando la persona lo dice", async () => {
  // contract: AC-02.pre1, AC-02.post2
  const { root, orden, tabla } = await preparado();
  assert.equal(tabla()["Cuenta de Apple Developer"][0], "pendiente");
  const r = await orden("accesos", "EP-03", "--hecho", "apple");
  assert.equal(r.code, 0, r.salida);
  const { quien, cuando } = loGuardado(root).a_mano.apple;
  assert.ok(quien && haceNada(cuando), JSON.stringify({ quien, cuando }));
  const [estado, , comoSeDa] = tabla()["Cuenta de Apple Developer"];
  assert.equal(estado, "comprobado");
  assert.ok(comoSeDa.includes(quien) && comoSeDa.includes(aLas(new Date(cuando))), comoSeDa);
  // Se guarda en este equipo: no se sube con el proyecto.
  assert.equal(readFileSync(join(root, ".quality/bloques/.gitignore"), "utf8").trim(), "*");

  for (const id of ["aws", "no-existe"]) {
    const mal = await orden("accesos", "EP-03", "--hecho", id);
    assert.equal(mal.code, 1, id);
    assert.ok(mal.salida.includes(id), mal.salida);
  }
});

test("AC-02: lo que la persona da mientras se comprueba lo demás no se pierde", async () => {
  // contract: AC-02.pre1, AC-02.post2
  const { root, tablero, equipo, tabla } = await preparado();
  equipo.colgados = ["docker"];
  const con = (topeMs, ...args) => desde(equipo, ["accesos", "EP-03", ...args], { root, tablero, topeMs });
  const lenta = con(600);
  await con(20, "--hecho", "apple");
  await lenta;
  assert.ok(loGuardado(root).a_mano.apple);
  assert.equal(tabla()["Cuenta de Apple Developer"][0], "comprobado");
});

test("AC-02: sin página todavía, comprueba los accesos y no hace ninguna", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const root = proyecto({ datos: bloque({ accesos: [de("apple", "UC-1401")] }) });
  const r = await desde(new Equipo(), ["accesos", "EP-03"], { root, tablero: new Tablero({ casos: [] }) });
  assert.equal(r.code, 0, r.salida);
  assert.ok(r.salida.includes("Cuenta de Apple Developer") && r.salida.includes("https://developer.apple.com/account"), r.salida);
  assert.equal(hayPagina(root), false);
});

test("la otra cuenta de github", async () => {
  // contract: AC-02.pre1, AC-02.post1
  const equipo = new Equipo({ github: { activa: "ana-personal", sube: { "ana-acme": ["Acme/tienda_api"] } } });
  const { orden } = await preparado({ accesos: [de("github", "UC-1401")], equipo });
  const [acceso] = (await orden("accesos", "EP-03", "--json")).json.accesos;
  assert.equal(acceso.estado, "pendiente");
  assert.match(acceso.aviso, /ana-personal.*ana-acme/);
  assert.match(acceso.como, /gh auth switch --user ana-acme/);
  assert.match((await orden("accesos", "EP-03")).salida, /ana-personal.*ana-acme/);
});

// ── AC-03: ningún valor se enseña ni se guarda ─────────────────────────

test("AC-03: el valor de una clave no sale en la salida, ni en la página, ni en lo que se guarda, ni en lo que se lanza", async () => {
  // contract: AC-03.pre1, AC-03.post1
  for (const equipo of [new Equipo(), new Equipo({ github: { activa: null, sube: {} }, aws: {}, claude: null, docker: false, llavero: [] })]) {
    const { root, orden, tablero } = await preparado({ equipo, si: true });
    tablero.casos.get("UC-1401").estado = "done";
    const dicho = [];
    for (const args of [["pagina"], ["accesos"], ["accesos", "--json"], ["estado"], ["estado", "--json"], ["siguiente"], ["siguiente", "--json"]]) {
      dicho.push((await orden(args[0], "EP-03", ...args.slice(1))).salida);
    }
    dicho.push(laPagina(root), existsSync(rutaDeLoGuardado(root)) ? readFileSync(rutaDeLoGuardado(root), "utf8") : "", JSON.stringify(equipo.lanzados), JSON.stringify(tablero.llamadas));
    for (const secreto of SECRETOS) assert.ok(!dicho.join("\n").includes(secreto), `sale «${secreto}»`);
    // Al llavero solo se le pregunta si está: con -w o -g contestaría con la clave.
    const alLlavero = equipo.lanzados.filter(([programa]) => nombreDe(programa) === "security");
    assert.ok(alLlavero.length && alLlavero.every((args) => !args.includes("-w") && !args.includes("-g")));
  }
});

test("AC-03: en Linux y en Windows se mira si la clave está sin pedir su valor", async () => {
  // contract: AC-03.pre1, AC-03.post1
  for (const platform of ["linux", "win32"]) {
    const equipo = new Equipo({ platform });
    const { orden } = await preparado({ accesos: [de("clave", "UC-1401")], equipo });
    const estado = async () => (await orden("accesos", "EP-03", "--json")).json.accesos[0].estado;
    assert.equal(await estado(), "comprobado", platform);
    equipo.llavero = [];
    assert.equal(await estado(), "pendiente", platform);
    assert.ok(equipo.lanzados.length && equipo.lanzados.every(([programa]) => nombreDe(programa) !== "secret-tool"), JSON.stringify(equipo.lanzados));
  }
});

test("AC-03: un programa que no contesta no deja la orden esperando", async () => {
  // contract: AC-03.pre1, AC-03.post1
  const { root, tablero, equipo } = await preparado();
  equipo.colgados = ["docker", "aws"];
  const antes = Date.now();
  const r = await desde(equipo, ["accesos", "EP-03", "--json"], { root, tablero, topeMs: 200 });
  assert.ok(Date.now() - antes < 5000);
  const estado = Object.fromEntries(r.json.accesos.map((a) => [a.id, a.estado]));
  assert.deepEqual([estado.docker, estado.aws, estado.github], ["pendiente", "pendiente", "comprobado"]);
});

// ── AC-04: lo que puede arrancar ───────────────────────────────────────

test("AC-04: con un acceso pendiente no arranca el caso que lo necesita ni los que dependen de él, y los demás sí", async () => {
  // contract: AC-04.pre1, AC-04.post1
  const { orden } = await preparado({ casos: SEIS, accesos: [de("docker", "UC-1402")], equipo: new Equipo({ docker: false }), si: true });
  const estado = await orden("estado", "EP-03", "--json");
  assert.deepEqual(situaciones(estado), {
    "UC-1401": "listo", "UC-1402": "falta_acceso", "UC-1403": "espera", "UC-1404": "listo", "UC-1405": "espera", "UC-1406": "listo",
  });
  assert.ok(estado.json.casos.find((c) => c.uc === "UC-1402").motivo.includes("Docker en marcha"));
  const texto = (await orden("estado", "EP-03")).salida;
  assert.match(texto, /UC-1402.*Docker en marcha/);
  assert.match(texto, /UC-1403.*UC-1402/);
  assert.equal((await orden("siguiente", "EP-03", "--json")).json.siguiente.uc, "UC-1401");
  assert.match((await orden("siguiente", "EP-03")).salida, /UC-1401/);
});

test("AC-04: sin el sí del bloque no arranca ninguno, y con un caso en marcha lo dice", async () => {
  // contract: AC-04.pre1, AC-04.post1
  const sin = await preparado({ casos: SEIS, accesos: [] });
  const r = await sin.orden("siguiente", "EP-03", "--json");
  assert.deepEqual([r.code, r.json.siguiente], [1, null]);
  assert.match(r.json.motivo, /EP-03.*sí/);
  const con = await preparado({ casos: SEIS, accesos: [], si: true });
  con.tablero.casos.get("UC-1401").estado = "in_progress";
  con.tablero.cambia("UC-1402", "AC-01", "Otra lista que muestra lo mismo");
  const { siguiente, en_marcha } = (await con.orden("siguiente", "EP-03", "--json")).json;
  assert.deepEqual([siguiente.uc, siguiente.satelite, en_marcha], ["UC-1404", "api", ["UC-1401"]]);
});

// ── AC-05: un acceso que deja de valer ─────────────────────────────────

test("AC-05: si un acceso deja de valer a mitad, su caso queda aparcado con el motivo y el acceso, y sigue otro", async () => {
  // contract: AC-05.pre1, AC-05.post1, AC-05.post2
  // El lanzador, simulado: pide el siguiente, lo da por hecho y vuelve a pedir. Docker no está desde el principio y la sesión de
  // AWS caduca al acabar el primer caso.
  const equipo = new Equipo({ docker: false });
  const { root, tablero, orden } = await preparado({ casos: SEIS, accesos: [de("docker", "UC-1406"), de("aws", "UC-1402", "UC-1404")], equipo, si: true });
  const construidos = [];
  const construir = async () => {
    for (let vueltas = 0; vueltas < 10; vueltas += 1) {
      const r = await orden("siguiente", "EP-03", "--json");
      assert.equal(r.code, 0, r.salida);
      if (!r.json.siguiente) return r.json;
      construidos.push(r.json.siguiente.uc);
      tablero.casos.get(r.json.siguiente.uc).estado = "done";
      if (construidos.length === 1) equipo.aws = {};
    }
    return assert.fail("el lanzador no acaba");
  };

  const parado = await construir();
  assert.deepEqual(construidos, ["UC-1401"]);
  assert.deepEqual(parado.aparcados.map((a) => [a.uc, a.motivo, a.necesita]), [
    ["UC-1402", POR_LA_PERSONA, "Sesión de AWS de pruebas"],
    ["UC-1404", POR_LA_PERSONA, "Sesión de AWS de pruebas"],
  ]);
  assert.ok(parado.aparcados.every((a) => haceNada(a.cuando)));
  assert.match(parado.motivo, /Sesión de AWS de pruebas/);
  assert.match(parado.motivo, /Docker en marcha/);
  const estado = await orden("estado", "EP-03", "--json");
  assert.deepEqual(situaciones(estado), {
    "UC-1401": "hecho", "UC-1402": "aparcado", "UC-1403": "espera", "UC-1404": "aparcado", "UC-1405": "espera", "UC-1406": "falta_acceso",
  });
  assert.match((await orden("estado", "EP-03")).salida, /UC-1402.*aparcado.*solo lo puede hacer la persona.*Sesión de AWS de pruebas/);

  // La persona vuelve a entrar en AWS: los aparcados siguen, sin decírselo a nadie. Docker, después.
  equipo.aws = { pruebas: true };
  await construir();
  assert.deepEqual(construidos, ["UC-1401", "UC-1402", "UC-1403", "UC-1404", "UC-1405"]);
  equipo.docker = true;
  const acabado = await construir();
  assert.equal(construidos.at(-1), "UC-1406");
  assert.deepEqual([acabado.aparcados, acabado.en_marcha], [[], []]);
  assert.match(acabado.motivo, /hecho/);
  assert.deepEqual(loGuardado(root).perdidos, {});
});

test("un acceso a mano que no estaba", async () => {
  // contract: AC-05.pre1, AC-05.post1, AC-05.post2
  const { orden, tabla } = await preparado({ casos: SEIS, accesos: [de("apple", "UC-1401")], si: true });
  const siguiente = async () => (await orden("siguiente", "EP-03", "--json")).json;
  await orden("accesos", "EP-03", "--hecho", "apple");
  assert.equal((await siguiente()).siguiente.uc, "UC-1401");
  // La sesión de ese caso ve que no estaba: lo dice una vez, y ese caso no vuelve a salir.
  const r = await orden("accesos", "EP-03", "--falta", "apple");
  assert.equal(r.code, 0, r.salida);
  const sinApple = await siguiente();
  assert.equal(sinApple.siguiente.uc, "UC-1402");
  assert.deepEqual(sinApple.aparcados.map((a) => [a.uc, a.motivo, a.necesita]), [["UC-1401", POR_LA_PERSONA, "Cuenta de Apple Developer"]]);
  assert.equal(tabla()["Cuenta de Apple Developer"][0], "pendiente");
  // Cuando la persona lo arregla y lo dice, vuelve.
  await orden("accesos", "EP-03", "--hecho", "apple");
  assert.equal((await siguiente()).siguiente.uc, "UC-1401");
  assert.equal((await orden("accesos", "EP-03", "--falta", "aws")).code, 1);
});

// ── Con la orden y los programas de verdad, y la skill ─────────────────

test("AC-02, AC-03: la orden de verdad lanza los programas del equipo y no enseña lo que contestan", async () => {
  // contract: AC-02.pre1, AC-02.post1, AC-03.pre1, AC-03.post1
  const root = proyecto({ datos: bloque({ accesos: [de("github", "UC-1401"), de("docker", "UC-1402")] }) });
  const bin = carpeta(root, "bin");
  writeFileSync(join(bin, "gh"), `#!/bin/sh\ncase "$*" in *user*) echo ana-personal ;; *) echo false; echo ${SECRETOS[2]} >&2 ;; esac\n`, { mode: 0o755 });
  writeFileSync(join(bin, "docker"), `#!/bin/sh\necho 28.1.0; echo ${SECRETOS[0]} >&2\n`, { mode: 0o755 });
  const cli = fileURLToPath(new URL("../bin/specbox.mjs", import.meta.url));
  const env = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, SPECBOX_HOME: join(root, ".casa"), LANG: "es_ES.UTF-8" };
  const { stdout, stderr } = await promisify(execFile)(process.execPath, [cli, "bloque", "accesos", "EP-03", "--json"], { cwd: root, env, timeout: 30_000 });
  const accesos = Object.fromEntries(JSON.parse(stdout).accesos.map((a) => [a.id, a]));
  assert.deepEqual([accesos.github.estado, accesos.docker.estado], ["pendiente", "comprobado"]);
  assert.match(accesos.github.como, /gh auth switch --user ana-acme/);
  for (const secreto of SECRETOS) assert.ok(!(stdout + stderr).includes(secreto), secreto);
});

test("la skill explica las nueve clases de acceso, con los nombres que entiende la orden", async () => {
  const { CLASES } = await import("../lib/bloque-accesos.mjs");
  const preparar = readFileSync(new URL("../../../.claude/skills/bloque/reference/preparar.md", import.meta.url), "utf8");
  const explicadas = filas(parte(preparar, "Los accesos")).map(([clase]) => clase.replaceAll("`", ""));
  assert.equal(explicadas.length, 9);
  assert.deepEqual(explicadas.sort(), Object.keys(CLASES).sort());
});
