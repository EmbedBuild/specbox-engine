// UC-16004 — el informe de `specbox actualizar`: resumen de 15 líneas como mucho, --json validado
// contra su esquema, fichero guardado en ~/.specbox/actualizaciones/ y lo que queda en manos de la persona.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { guardarInforme, leerTitulos, MAX_LINEAS } from "../lib/actualizar-informe.mjs";
import { REGISTRY } from "../lib/hooks.mjs";
import { messages } from "../lib/messages.mjs";
import { actualizar, harness } from "./helpers/actualizar-arnes.mjs";
import { VERSIONES_LARGAS, write } from "./helpers/engine-repo.mjs";
import { validar } from "./helpers/esquema.mjs";

const ESQUEMA = JSON.parse(readFileSync(fileURLToPath(new URL("../lib/actualizar-informe.schema.json", import.meta.url)), "utf8"));
const informes = (h) => {
  const dir = join(h.repo.home, "actualizaciones");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};
const lineas = (text) => text.split("\n");

test("AC-01: el resumen tiene 15 líneas como mucho con cada pieza, skills, hooks, copia de la configuración y changelog", async () => {
  const h = harness({ completo: true, extension: "6.59.1" });
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.ok(lineas(text).length <= MAX_LINEAS, `${lineas(text).length} líneas:\n${text}`);
  assert.match(text, /Copia del engine\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /Extensión de VSCode\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /CLI instalada\s+6\.58\.1 → 6\.59\.2/);
  assert.match(text, /Hooks del proyecto\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /Skills\s+\+1 ~1 −1 · enlazadas: nueva · quitadas: vieja/);
  assert.match(text, /2 escritos · 1 retocado se conserva \(\.new\) · 1 ya no se publica: no se ha borrado \(z\.mjs\)/);
  assert.match(text, /copia de la configuración en \.claude\/settings\.json\.bak/);
  assert.match(text, /Changelog\s+6\.59\.2 «Dos» · 6\.59\.1 «Uno»/);
});

test("AC-02: --json lleva la misma información, valida contra su esquema y tiene antes y después por pieza", async () => {
  const h = harness({ completo: true, extension: "6.59.1" });
  await actualizar(h, ["actualizar", "--json"]);
  const inf = JSON.parse(h.out.at(-1));
  assert.deepEqual(validar(ESQUEMA, inf), []);
  assert.equal(inf.modo, "actualizar");
  assert.deepEqual([inf.piezas.copia.antes, inf.piezas.copia.despues], ["6.59.1", "6.59.2"]);
  assert.deepEqual([inf.piezas.cli.antes, inf.piezas.cli.despues], ["6.58.1", "6.59.2"]);
  const tipos = new Set(inf.operaciones.map((o) => `${o.pieza}:${o.tipo}`));
  for (const t of ["copia:movida", "skills:enlazada", "skills:quitada", "extension:instalada", "cli:instalada", "proyecto:hook_escrito", "proyecto:hook_conservado", "proyecto:copia_settings", "proyecto:ya_no_se_publica"]) {
    assert.ok(tipos.has(t), `falta ${t} en ${[...tipos]}`);
  }
  assert.equal(inf.hay_cambios, true);
  assert.deepEqual(inf.changelog.titulos.map((x) => x.version), ["6.59.2", "6.59.1"]);
});

test("AC-02: --comprobar --json también valida contra el esquema y no guarda nada", async () => {
  const h = harness({ e2e: true });
  await actualizar(h, ["actualizar", "--comprobar", "--json"]);
  const inf = JSON.parse(h.out.at(-1));
  assert.deepEqual(validar(ESQUEMA, inf), []);
  assert.equal(inf.modo, "comprobar");
  assert.equal(inf.hay_cambios, true);
  assert.equal(inf.fichero, null);
  assert.deepEqual(informes(h), []);
});

test("AC-03: cada actualización deja su informe con la fecha y las dos versiones, y sigue ahí en la siguiente", async () => {
  const h = harness({ ahora: "2026-12-12T20:30:05.123Z" });
  await actualizar(h);
  const nombres = informes(h);
  assert.deepEqual(nombres, ["20261212T203005Z_6.58.1_6.59.2.json", "20261212T203005Z_6.58.1_6.59.2.md"]);
  const md = readFileSync(join(h.repo.home, "actualizaciones", nombres[1]), "utf8");
  assert.match(md, /^# SpecBox 6\.58\.1 → 6\.59\.2/);
  assert.match(h.texto(), new RegExp(`Informe\\s+${join(h.repo.home, "actualizaciones", nombres[1]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  // Otra orden después (otra ventana de VSCode, otro proceso): el informe anterior sigue y se suma el nuevo.
  h.deps.ahora = () => new Date("2026-12-12T21:00:00.000Z");
  await actualizar(h);
  assert.equal(informes(h).length, 4);
  assert.ok(informes(h).includes(nombres[1]));
});

test("AC-04: el informe termina con lo que queda en manos de la persona", async () => {
  const h = harness({ extension: "6.59.1" });
  await actualizar(h);
  const ls = lineas(h.texto());
  const desde = ls.indexOf("Te queda:");
  assert.ok(desde > 0, h.texto());
  const resto = ls.slice(desde + 1).join("\n");
  assert.match(resto, /\/reload-skills en las sesiones abiertas de Claude Code, o abre una sesión nueva si una skill o un hook no aparece/);
  assert.match(resto, /Recarga VSCode/);
  assert.match(resto, new RegExp(`Abre una PR en ${h.root.split(/[\\/]/).pop()}`));
  assert.equal(ls.length - 1, desde + 3, "los pendientes son lo último");
});

test("AC-04: sin nada pendiente, «Te queda: nada»", async () => {
  const h = harness({ copiaEn: "v6.59.2", cliGlobal: "6.59.2", enlaces: ["plan", "prd", "nueva"] });
  write(h.root, `.claude/hooks/${REGISTRY}`, JSON.stringify({ version: "6.59.2", files: {} }));
  write(h.root, ".claude/hooks/a.mjs", "// a v2\n");
  write(h.root, ".claude/hooks/b.mjs", "// b v2\n");
  write(h.root, ".claude/hooks/z.mjs", "");
  await actualizar(h);
  assert.match(h.texto(), /Te queda: nada, todo al día\./);
});

test("salto largo: el resumen enseña los 5 últimos títulos y «y N más»; el .md los lleva todos", async () => {
  const h = harness({ changelogLargo: true });
  write(h.root, `.claude/hooks/${REGISTRY}`, JSON.stringify({ version: "6.49.0", files: {} }));
  await actualizar(h);
  const text = h.texto();
  assert.ok(lineas(text).length <= MAX_LINEAS, text);
  assert.match(text, /Changelog\s+6\.59\.2 «Nombre0» · 6\.59\.1 «Nombre1» · 6\.59\.0 «Nombre2» · 6\.58\.0 «Nombre3» · 6\.57\.0 «Nombre4» y 7 más/);
  const md = readFileSync(join(h.repo.home, "actualizaciones", informes(h).find((n) => n.endsWith(".md"))), "utf8");
  for (const v of VERSIONES_LARGAS.slice(0, 12)) assert.ok(md.includes(`[${v}]`), `falta ${v} en el .md`);
  assert.ok(!md.includes("[6.49.0]"), "la versión de partida no cuenta");
});

test("dos informes en el mismo segundo con las mismas versiones: ninguno se pisa", () => {
  const h = harness();
  const inf = { fecha: "2026-12-12T20:30:05.000Z", de: "6.59.1", a: "6.59.2" };
  const md = () => "# informe\n";
  const uno = guardarInforme({ inf: { ...inf }, env: h.deps.env, md });
  const dos = guardarInforme({ inf: { ...inf }, env: h.deps.env, md });
  assert.notEqual(uno.md, dos.md);
  assert.match(dos.md, /20261212T203005Z_6\.59\.1_6\.59\.2-2\.md$/);
  assert.ok(existsSync(uno.md) && existsSync(dos.md));
});

test("sin changelog (sin copia y sin GitHub): «changelog no disponible» y el resto del informe", async () => {
  const h = harness({ sinCopia: true });
  const code = await actualizar(h);
  const text = h.texto();
  assert.equal(code, 0, text);
  assert.match(text, /Changelog\s+changelog no disponible/);
  assert.match(text, /Hooks del proyecto\s+6\.59\.1 → 6\.59\.2/);
});

test("sin copia pero con GitHub: los títulos salen del CHANGELOG en bruto de la etiqueta", async () => {
  const h = harness({ sinCopia: true, changelogRemoto: "## [6.59.2] - 2026-12-12 — \"Rótulo\"\n\n## [6.59.1] - 2026-12-12 — \"Condición\"\n\n## [6.58.1] — Desglose\n" });
  await actualizar(h);
  assert.match(h.texto(), /Changelog\s+6\.59\.2 «Rótulo» · 6\.59\.1 «Condición»/);
  assert.ok(h.calls.some((c) => c[0] === "fetch" && c[1] === "https://raw.githubusercontent.com/EmbedBuild/specbox-engine/v6.59.2/CHANGELOG.md"));
});

test("en inglés: el texto sale en inglés y el JSON no cambia", async () => {
  const ahora = "2026-12-12T20:30:05.000Z";
  const h = harness({ ahora });
  await actualizar(h, ["actualizar", "--comprobar", "--json"]);
  const es = h.out.at(-1);
  h.deps.t = messages("en");
  await actualizar(h, ["actualizar", "--comprobar", "--json"]);
  assert.equal(h.out.at(-1), es);
  h.out.length = 0;
  await actualizar(h);
  const text = h.texto();
  assert.match(text, /Engine copy\s+6\.59\.1 → 6\.59\.2/);
  assert.match(text, /Installed CLI\s+6\.58\.1 → 6\.59\.2/);
  assert.match(text, /Left to you:/);
  assert.doesNotMatch(text, /Copia del engine|Te queda/);
});

test("leerTitulos entiende los dos formatos y deja fuera la versión de partida", () => {
  const texto = "## [6.59.2] - 2026-12-12 — \"Rótulo\"\n## [6.59.1] — Uno\n## [6.59.0] - 2026-12-12\n## [6.58.0] — Antes\n";
  assert.deepEqual(leerTitulos(texto, "6.58.0", "6.59.2").map((x) => [x.version, x.nombre]), [["6.59.2", "Rótulo"], ["6.59.1", "Uno"], ["6.59.0", null]]);
});
