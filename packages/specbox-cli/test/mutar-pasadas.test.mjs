// UC-15603 — Cada pasada guarda su informe y se compara con la anterior (lib/mutar-pasadas.mjs).
//
// Aquí, el módulo: el nombre y la poda de las carpetas, una pasada anterior rota, la comparación por id en ficheros
// idénticos y el tamaño de lo guardado (AC-06). Lo que hace `specbox mutar` con él (AC-01 a AC-05), en
// mutar.test.mjs, con el PHP falso.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  PASADAS, comparar, compararConLaAnterior, cuantasPasadas, guardarPasada, huella, leerAnterior, listarPasadas, nombrePasada, podar,
} from "../lib/mutar-pasadas.mjs";

const raiz = () => mkdtempSync(join(tmpdir(), "specbox-pasadas-"));
const T = Date.UTC(2026, 11, 9, 18, 30, 12, 0);
const leerGz = (f) => JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
const guardar = (root, ahora, pid = 4242, mutantes = [], desde = "abc") => guardarPasada({ root, informe: { estado: "verde" }, mutantes, desde, ahora, pid, commit: "a1b2c3d" });

const FUENTE = "<?php\nfunction suma($a, $b) { return $a + $b; }\n";
const H = huella(FUENTE);
const mutante = (id, estado, extra = {}) => ({ id, fichero: "app/Suma.php", linea: 2, mutador: "Plus", estado, huella: H, ...extra });

test("el nombre de la carpeta lleva la hora UTC con milisegundos, el commit corto y el proceso", () => {
  assert.equal(nombrePasada({ ahora: T + 345, commit: "A1B2C3D\n", pid: 77 }), "20261209T183012.345Z-a1b2c3d-77");
  // Una rama no entra en el nombre: nada que cree subcarpetas.
  assert.equal(nombrePasada({ ahora: T, commit: null, pid: 1 }), "20261209T183012.000Z-sincommit-1");
});

test("dos pasadas en el mismo segundo no se pisan", () => {
  const root = raiz();
  const a = guardar(root, T, 200);
  const b = guardar(root, T + 400, 100);
  // Mismo milisegundo y mismo proceso: la segunda lleva un sufijo, no escribe encima.
  const c = guardar(root, T, 200);
  assert.equal(a.nombre, "20261209T183012.000Z-a1b2c3d-200");
  assert.equal(b.nombre, "20261209T183012.400Z-a1b2c3d-100");
  assert.equal(c.nombre, `${a.nombre}-1`);
  assert.deepEqual(listarPasadas(root), [a.nombre, c.nombre, b.nombre]);
  for (const p of [a, b, c]) assert.ok(existsSync(join(root, PASADAS, p.nombre, "informe.json.gz")), p.nombre);

  // La poda no toca la recién escrita aunque otra pasada a la vez escriba una más nueva: con 1, quedan la más
  // reciente (b) y la recién escrita (a).
  const { borradas } = podar({ root, n: 1, nueva: a.nombre });
  assert.deepEqual(borradas, [c.nombre]);
  assert.deepEqual(listarPasadas(root), [a.nombre, b.nombre]);
});

test("número de pasadas inválido guarda cinco y avisa", () => {
  for (const valor of ["0", "-1", "tres", "2.5", "1e3"]) assert.deepEqual(cuantasPasadas({ SPECBOX_MUTAR_PASADAS: valor }), { n: 5, aviso: valor }, valor);
  for (const valor of [undefined, "", "  "]) assert.deepEqual(cuantasPasadas({ SPECBOX_MUTAR_PASADAS: valor }), { n: 5, aviso: null });
  assert.deepEqual(cuantasPasadas({ SPECBOX_MUTAR_PASADAS: " 3 " }), { n: 3, aviso: null });

  const root = raiz();
  const nombres = [0, 1, 2, 3, 4, 5, 6].map((i) => guardar(root, T + i * 1000).nombre);
  const { n } = cuantasPasadas({ SPECBOX_MUTAR_PASADAS: "0" });
  podar({ root, n, nueva: nombres.at(-1) });
  assert.deepEqual(listarPasadas(root), nombres.slice(-5));
});

test("una pasada anterior rota no se compara ni falla", () => {
  const root = raiz();
  guardar(root, T, 1, [mutante("m1", "muere")]);
  // La más reciente con mutantes.json.gz cortado a la mitad: no se salta a la de antes, se dice que no se lee.
  const rota = guardar(root, T + 1000, 1, [mutante("m1", "muere")]);
  const f = join(root, PASADAS, rota.nombre, "mutantes.json.gz");
  const bytes = readFileSync(f);
  writeFileSync(f, bytes.subarray(0, Math.floor(bytes.length / 2)));
  const leida = leerAnterior({ root });
  assert.equal(leida.nada, true);
  assert.equal(leida.motivo, "ilegible");
  assert.equal(leida.nombre, rota.nombre);
  assert.match(leida.detalle, /unexpected end of file/);
  const c = compararConLaAnterior({ root, mutantes: [mutante("m1", "sobrevive")], desde: "abc" });
  assert.deepEqual({ estado: c.estado, comparados: c.comparados, cambian: c.cambian }, { estado: "ilegible", comparados: 0, cambian: [] });

  // Sin informe.json.gz (quedó a medias), sin la lista de mutantes o con JSON roto: tampoco se compara.
  const casos = [
    ["quedó a medias", (d) => rmSync(join(d, "informe.json.gz"))],
    ["no trae la lista de mutantes", (d) => writeFileSync(join(d, "mutantes.json.gz"), gzipSync('{"version":1}'))],
    ["JSON", (d) => writeFileSync(join(d, "mutantes.json.gz"), gzipSync("{no es json"))],
  ];
  for (const [i, [motivo, romper]] of casos.entries()) {
    const p = guardar(root, T + (i + 2) * 1000, 1, [mutante("m1", "muere")]);
    romper(join(root, PASADAS, p.nombre));
    const r = leerAnterior({ root });
    assert.equal(r.motivo, "ilegible", motivo);
    assert.match(r.detalle, new RegExp(motivo), motivo);
  }
  // Ninguna pasada: nada que comparar, sin error.
  assert.deepEqual(leerAnterior({ root: raiz() }), { nada: true, motivo: "sinAnterior" });
});

test("comparar: solo en ficheros idénticos, por id; con la misma base, también los que salen en una sola pasada", () => {
  const antes = [mutante("m1", "muere"), mutante("m2", "sobrevive"), mutante("m3", "tiempo")];
  // Mismo resultado.
  assert.deepEqual(comparar(antes, antes), { comparados: 3, cambian: [], ficherosIdenticos: 1 });
  // m2 pasa de vivo a muerto; m3 ya no sale y aparece m4: solo cuentan con la misma base.
  const ahora = [mutante("m1", "muere"), mutante("m2", "muere"), mutante("m4", "sobrevive", { linea: 1 })];
  assert.deepEqual(comparar(antes, ahora).cambian, [{ fichero: "app/Suma.php", linea: 2, mutador: "Plus", antes: "sobrevive", ahora: "muere" }]);
  assert.deepEqual(comparar(antes, ahora, { mismaBase: true }).cambian.map((c) => [c.linea, c.antes, c.ahora]), [[1, "ausente", "sobrevive"], [2, "sobrevive", "muere"], [2, "tiempo", "ausente"]]);
  // Otro código en el fichero: ningún fichero idéntico, nada que comparar.
  const otro = ahora.map((m) => ({ ...m, huella: huella(`${FUENTE}// otro\n`) }));
  assert.deepEqual(comparar(antes, otro, { mismaBase: true }), { comparados: 0, cambian: [], ficherosIdenticos: 0 });
  // Mismo código y ningún id en común (la ruta cambió): ni comparados ni «ausentes».
  const otrosIds = antes.map((m) => ({ ...m, id: `x${m.id}` }));
  assert.deepEqual(comparar(antes, otrosIds, { mismaBase: true }), { comparados: 0, cambian: [], ficherosIdenticos: 1 });
  // Sin huella o sin id no se compara.
  assert.equal(comparar([mutante("m1", "muere", { huella: null })], [mutante("m1", "sobrevive", { huella: null })]).comparados, 0);
  assert.equal(comparar([mutante(null, "muere")], [mutante(null, "sobrevive")]).comparados, 0);

  const root = raiz();
  assert.equal(compararConLaAnterior({ root, mutantes: antes }).estado, "sinAnterior");
  guardar(root, T, 1, antes);
  assert.equal(compararConLaAnterior({ root, mutantes: antes, desde: "abc" }).estado, "igual");
  assert.equal(compararConLaAnterior({ root, mutantes: ahora, desde: "abc" }).estado, "cambian");
  assert.equal(compararConLaAnterior({ root, mutantes: otro, desde: "abc" }).estado, "sinIdenticos");
  assert.equal(compararConLaAnterior({ root, mutantes: otrosIds, desde: "abc" }).estado, "sinIds");
  // Con otra base, los que salen en una sola pasada no cuentan (cambian las líneas que se mutan).
  assert.deepEqual(compararConLaAnterior({ root, mutantes: ahora, desde: "otra" }).cambian.map((c) => c.ahora), ["muere"]);
});

test("guardar no lanza: con la carpeta ocupada por un fichero devuelve el error", () => {
  const root = raiz();
  mkdirSync(join(root, ".quality"), { recursive: true });
  writeFileSync(join(root, ".quality", "mutacion"), "no es una carpeta");
  const g = guardar(root, T);
  assert.ok(g.error, JSON.stringify(g));
  assert.deepEqual(podar({ root, n: 5 }), { borradas: [] });
  // Lo que hay en la carpeta de pasadas y no es una pasada no se toca.
  const otra = raiz();
  mkdirSync(join(otra, PASADAS, "notas"), { recursive: true });
  guardar(otra, T);
  guardar(otra, T + 1000);
  podar({ root: otra, n: 1 });
  assert.deepEqual(readdirSync(join(otra, PASADAS)).sort(), ["20261209T183013.000Z-a1b2c3d-4242", "notas"]);
});

// ── AC-06: el tamaño de lo guardado ────────────────────────────────────────────────────────────────

/**
 * Un informe de Infection de `mb` MB con la forma real: por mutante, el fichero entero antes y después
 * (`originalSourceCode`, `mutatedSourceCode`), agrupados por fichero en cada lista de resultados. El PHP se genera con
 * la variedad del real (un fichero solo comprime 2,8 veces con gzip; el código de Infection, 2,5, y el de PHPUnit, 3,5)
 * y con tamaños de un proyecto Laravel: la mayoría de 1 a 8 KB y algunos de hasta 30 KB.
 */
function informeSintetico(mb) {
  let s = 20261209;
  const r = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const ent = (n) => Math.floor(r() * n);
  const de = (a) => a[ent(a.length)];
  const SILABAS = ["fa", "ctu", "ra", "li", "ne", "clien", "te", "im", "por", "to", "ba", "se", "pe", "di", "do", "us", "ua", "rio", "cuen", "ta", "fe", "cha", "es", "pa", "go", "en", "vi", "o", "pre", "cio", "can", "ti", "dad", "des", "tar", "ifa", "pro", "vee", "dor", "al", "ma", "cen"];
  const ident = () => Array.from({ length: 2 + ent(3) }, () => de(SILABAS)).join("") + (r() < 0.25 ? String(ent(1000)) : "");
  const Clase = () => { const x = ident(); return x[0].toUpperCase() + x.slice(1); };
  const frase = () => Array.from({ length: 3 + ent(6) }, ident).join(" ");
  const fichero = (bytes, n) => {
    const ls = ["<?php", "", "declare(strict_types=1);", "", `namespace App\\${Clase()}\\${Clase()};`, ""];
    for (let k = 0; k < 3 + ent(6); k += 1) ls.push(`use App\\${Clase()}\\${Clase()};`);
    ls.push("", `final class ${Clase()}${n}`, "{");
    let largo = ls.join("\n").length;
    while (largo < bytes) {
      const [a, b, c, d] = [ident(), ident(), ident(), Clase()];
      const metodo = [
        `    public function ${a}(${d} $${b}, ?string $${c} = null): ${de(["int", "array", "bool", "?string", Clase()])}`, "    {",
        `        if ($${b}->${ident()}() < ${ent(5000)} && $${c} !== '${ident()}') {`,
        `            throw new \\DomainException(sprintf('${frase()} %s', $${c}));`, "        }",
        `        $${ident()} = $this->${ident()}->where('${ident()}', '>=', ${ent(100)})->get(['${ident()}', '${ident()}']);`,
        `        return ${de([`(int) round($${b}->${ident()} * ${(r() * 3).toFixed(ent(4))})`, `[$${c}, '${frase()}']`, `$${b}->${ident()} === ${ent(9)}`, `$this->${ident()}($${b})`])};`,
        "    }", "",
      ];
      ls.push(...metodo);
      largo += metodo.join("\n").length + 1;
    }
    ls.push("}", "");
    return ls.join("\n");
  };
  const listas = { escaped: [], timeouted: [], killed: [], killedByStaticAnalysis: [], errored: [], syntaxErrors: [], uncovered: [], ignored: [] };
  let total = 0;
  for (let nf = 0; total < mb * 1048576; nf += 1) {
    const fuente = fichero(r() < 0.85 ? 1000 + ent(7000) : 8000 + ent(22000), nf);
    const ls = fuente.split("\n");
    for (let k = 0; k < Math.max(1, Math.floor(ls.length / 8)); k += 1) {
      const l = ent(ls.length);
      const nueva = `${ls[l]} /* ${ident()} */`;
      const mutado = [...ls.slice(0, l), nueva, ...ls.slice(l + 1)].join("\n");
      const m = {
        id: `${nf.toString(16).padStart(8, "0")}${k.toString(16).padStart(24, "0")}`,
        mutator: { mutatorName: de(["Plus", "LessThan", "Throw_", "PublicVisibility"]), originalSourceCode: fuente, mutatedSourceCode: mutado, originalFilePath: `/repo/app/F${nf}.php`, originalStartLine: l + 1 },
        diff: `--- Original\n+++ New\n@@ @@\n-${ls[l]}\n+${nueva}`,
        processOutput: "PHPUnit 11.5.0 by Sebastian Bergmann and contributors.\n\n.F\n\nFAILURES!\nTests: 2, Assertions: 4, Failures: 1.",
      };
      listas[r() < 0.8 ? "killed" : de(["escaped", "uncovered", "timeouted", "errored"])].push(m);
      total += fuente.length * 2 + 300;
    }
  }
  return JSON.stringify({ stats: { totalMutantsCount: Object.values(listas).reduce((a, b) => a + b.length, 0) }, ...listas });
}

test("UC-15603 AC-06: un informe de Infection de 40 MB, con el código de cada mutante, ocupa menos de 5 MB al guardarse", (t) => {
  const root = raiz();
  const informe = join(root, "infection-raiz.json");
  writeFileSync(informe, informeSintetico(40));
  const original = statSync(informe).size;
  assert.ok(original >= 40 * 1048576, `${original} bytes`);
  const t0 = Date.now();
  const g = guardarPasada({ root, informe: { estado: "verde" }, mutantes: [], informesInfection: [informe], ahora: T, pid: 1, commit: "a1b2c3d" });
  const ms = Date.now() - t0;
  const guardado = statSync(join(root, PASADAS, g.nombre, "infection-raiz.json.gz")).size;
  t.diagnostic(`${(original / 1048576).toFixed(1)} MB → ${(guardado / 1048576).toFixed(2)} MB (×${(original / guardado).toFixed(1)}) en ${ms} ms`);
  assert.ok(guardado < 5 * 1048576, `${guardado} bytes`);
  // Es el mismo informe, byte a byte.
  assert.equal(gunzipSync(readFileSync(join(root, PASADAS, g.nombre, "infection-raiz.json.gz"))).equals(readFileSync(informe)), true);
  assert.equal(leerGz(join(root, PASADAS, g.nombre, "informe.json.gz")).pasada, `${PASADAS}/${g.nombre}`);
});
