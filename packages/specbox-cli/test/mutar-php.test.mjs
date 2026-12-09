// UC-15302 — Infection de verdad, con PHP en Docker.
//
// - AC-01: con la prueba débil sembrada (sigue en verde aunque se quite la comprobación del importe
//   negativo), el bloque de mutación queda en rojo (salida 1) con src/Suma.php y la línea del mutante que
//   sobrevive; con la prueba corregida, en verde, con todos los mutantes de las líneas cambiadas muertos.
// - AC-05: PHP corre en un contenedor (SPECBOX_PHP) y cada mutante sale con su fichero y su línea del
//   proyecto, no con las rutas del contenedor.
// - AC-06, la parte que solo enseña un Infection de verdad: con LARAVEL_PARALLEL_TESTING=1 pasado al
//   contenedor, Infection corre con varios hilos y cada uno recibe su TEST_TOKEN, el que Laravel usa para
//   darle su propia base de pruebas; sin la variable, un hilo.
//
// UC-15601, con el mismo Infection:
//
// - AC-01: en un fichero de pruebas con una prueba que pasa por la línea cambiada y otra (de 2 s) que no,
//   el registro de cada mutante muestra 1 prueba ejecutada y la de 2 s no corre en ninguno.
// - AC-05: con 1 hilo y al menos 5 mutantes, el modo por defecto tarda al menos 8 s menos que con los
//   ficheros enteros. La prueba de 2 s va primero en el fichero: Infection ordena las pruebas de cada
//   mutante por fallos anteriores (con una caché nueva por mutante, el orden del fichero) y para en el
//   primer fallo, así que con los ficheros enteros la de 2 s corre en cada mutante.
// - Caso límite: con un data provider cuyos nombres llevan comillas y acentos, el filtro de PHPUnit los
//   encuentra y el mutante muere por la aserción, no por un error del filtro.
//
// UC-15602, con el mismo Infection:
//
// - AC-07: con un tiempo máximo de 2 s, dos mutantes que alargan una espera del código hasta unos 3 s (1,5
//   veces) llegan al tiempo máximo en la pasada, y el repaso (con 6 s) los decide: muerto o vivo según la
//   prueba, nunca muerto por tiempo, y los mismos en 3 pasadas seguidas. Infection da a cada mutante
//   min(5 s + 5 × lo que tardan sus clases de prueba, timeout): aquí manda el timeout.
// - Caso límite: el repaso funciona igual en una carpeta con espacios y acentos, con PHP en Docker.
//
// El proyecto es fixtures/mutar/php: en main, src/Suma.php sin la comprobación; la rama la añade. La
// imagen (PHP 8.4 CLI con pcov, git y Composer) se construye una vez por huella del Dockerfile, y vendor/
// se instala una vez por huella del composer.lock en una caché del directorio temporal. Sin Docker se
// saltan, y un recibo vale solo sin saltos.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { vendorPhp } from "./helpers/php-vendor.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = resolve(HERE, "..", "..", "..");
const PHP = join(HERE, "fixtures", "mutar", "php");
const CLI = join(HERE, "..", "bin", "specbox.mjs");
const BLOQUE = join(ENGINE, "templates", "ci-local", "bloque-mutacion.sh");

const hayDocker = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8" }).status === 0;
const conDocker = { skip: hayDocker ? false : "sin Docker", timeout: 600_000 };

const huella = (fichero) => createHash("sha256").update(readFileSync(fichero)).digest("hex").slice(0, 12);
const { uid, gid } = userInfo();
const usuario = uid >= 0 ? ["--user", `${uid}:${gid}`] : [];

/** La imagen de pruebas, construida una vez por huella del Dockerfile. */
function imagen() {
  const etiqueta = `specbox-mutar-php:${huella(join(PHP, "Dockerfile"))}`;
  if (spawnSync("docker", ["image", "inspect", etiqueta], { stdio: "ignore" }).status !== 0) {
    execFileSync("docker", ["build", "-q", "-t", etiqueta, PHP], { stdio: ["ignore", "ignore", "pipe"] });
  }
  return etiqueta;
}

/** vendor/ del proyecto de prueba: la caché que comparte con phpunit-afectadas-real.test.mjs (UC-12911). */
const vendor = (img) => vendorPhp(img, PHP);

function git(dir, ...args) {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

const SUMA = readFileSync(join(PHP, "src", "Suma.php"), "utf8");
// Las líneas 11 a 14 de src/Suma.php son la comprobación del negativo (y la línea en blanco de después).
const COMPROBACION = [11, 14];
const sinComprobacion = SUMA.split("\n").filter((_, i) => i + 1 < COMPROBACION[0] || i + 1 > COMPROBACION[1]).join("\n");

const PRUEBA_ARREGLADA = `<?php

declare(strict_types=1);

namespace Tests;

use App\\Suma;
use PHPUnit\\Framework\\TestCase;

final class SumaTest extends TestCase
{
    public function testSumaDosImportes(): void
    {
        self::assertSame(5, Suma::de(2, 3));
        self::assertSame(3, Suma::de(0, 3));
    }

    public function testUnImporteNegativoEsUnError(): void
    {
        $this->expectException(\\InvalidArgumentException::class);
        $this->expectExceptionMessage('negativo');
        Suma::de(-1, 3);
    }
}
`;

/** El proyecto PHP en un repositorio (en `sub` si se da): main sin la comprobación, y la rama que la añade. */
function repositorio(vendorDir, { composer = null, sub = "", padre = tmpdir() } = {}) {
  const dir = mkdtempSync(join(padre, "specbox-mutar-php-"));
  const proyecto = join(dir, sub);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "pruebas@specbox.invalid");
  git(dir, "config", "user.name", "Pruebas");
  mkdirSync(proyecto, { recursive: true });
  cpSync(PHP, proyecto, { recursive: true, filter: (origen) => !origen.endsWith("Dockerfile") });
  if (composer) writeFileSync(join(proyecto, "composer.json"), composer(readFileSync(join(proyecto, "composer.json"), "utf8")));
  writeFileSync(join(dir, ".gitignore"), "vendor/\n.phpunit.cache/\n.tokens\n");
  writeFileSync(join(proyecto, "src", "Suma.php"), sinComprobacion);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "feature/UC-99904-negativos");
  writeFileSync(join(proyecto, "src", "Suma.php"), SUMA);
  git(dir, "commit", "-q", "-am", "feat(UC-99904): un importe negativo es un error");
  cpSync(vendorDir, join(proyecto, "vendor"), { recursive: true });
  return dir;
}

/** La orden que lanza PHP en el contenedor, con el proyecto montado (con su .git) en /app. */
const specboxPhp = (img, extra = "") => `docker run --rm ${usuario.join(" ")} -v "$PWD":/app -w /app ${extra} ${img} php`.replace(/\s+/g, " ");
/** La de la cabecera del bloque de mutación: la raíz del repositorio en /repo y la carpeta del proyecto dentro. */
const specboxPhpRaiz = (img) =>
  `docker run --rm ${usuario.join(" ")} -v "$(git rev-parse --show-toplevel)":/repo -w "/repo/$(git rev-parse --show-prefix)" -e LARAVEL_PARALLEL_TESTING -e GIT_CONFIG_COUNT -e GIT_CONFIG_KEY_0 -e GIT_CONFIG_VALUE_0 ${img} php`;

function bloque(dir, env) {
  const ciDir = mkdtempSync(join(tmpdir(), "specbox-mutar-php-ci-"));
  const r = spawnSync("bash", [BLOQUE, "--base", "main"], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "", LC_MESSAGES: "es_ES.UTF-8", SPECBOX_CLI: CLI, SPECBOX_MUTAR_CONCURRENCIA: "4", LARAVEL_PARALLEL_TESTING: "", CI_DIR: ciDir, ...env },
  });
  const ruta = join(dir, ".quality", "mutacion", "informe.json");
  return { code: r.status, salida: `${r.stdout}${r.stderr}`, informe: existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : null };
}

test("UC-15302 AC-01 y AC-05: con la prueba débil el bloque queda en rojo con src/Suma.php y su línea; corregida, en verde", conDocker, () => {
  const img = imagen();
  const dir = repositorio(vendor(img));
  const env = { SPECBOX_PHP: specboxPhp(img) };

  const debil = bloque(dir, env);
  assert.equal(debil.code, 1, debil.salida);
  assert.equal(debil.informe.estado, "rojo");
  assert.ok(debil.informe.sobreviven.length > 0, debil.salida);
  for (const s of debil.informe.sobreviven) {
    assert.equal(s.fichero, "src/Suma.php", JSON.stringify(s));
    assert.ok(s.linea >= COMPROBACION[0] && s.linea <= COMPROBACION[1], JSON.stringify(s));
  }
  assert.match(debil.salida, /· src\/Suma\.php:11 {2}LessThan → /);
  // AC-05: las rutas del contenedor no llegan al informe ni a la salida.
  assert.doesNotMatch(JSON.stringify(debil.informe.sobreviven), /\/app\//);
  assert.doesNotMatch(debil.salida, /\/app\/src/);

  writeFileSync(join(dir, "tests", "SumaTest.php"), PRUEBA_ARREGLADA);
  git(dir, "commit", "-q", "-am", "test(UC-99904): la prueba comprueba el negativo");
  const corregida = bloque(dir, env);
  assert.equal(corregida.code, 0, corregida.salida);
  assert.equal(corregida.informe.estado, "verde");
  const [suma] = corregida.informe.ficheros;
  assert.equal(suma.fichero, "src/Suma.php");
  assert.ok(suma.mutantes > 0 && suma.mueren === suma.mutantes, JSON.stringify(corregida.informe.ficheros));
  assert.match(corregida.salida, new RegExp(`En verde: los ${suma.mutantes} mutantes de las líneas cambiadas mueren`));
});

test("UC-15302 AC-06: en Laravel con LARAVEL_PARALLEL_TESTING=1 pasado al contenedor, cada hilo de Infection recibe su TEST_TOKEN; sin ella, un hilo", conDocker, () => {
  const img = imagen();
  // El proyecto se declara Laravel (laravel/framework en su composer.json); Infection no lo necesita.
  const dir = repositorio(vendor(img), { composer: (texto) => texto.replace('"php": "^8.4"', '"php": "^8.4",\n        "laravel/framework": "^12.0"') });
  // La prueba apunta el TEST_TOKEN de cada proceso que la ejecuta.
  const apunta = PRUEBA_ARREGLADA.replace(
    "final class SumaTest extends TestCase\n{",
    "final class SumaTest extends TestCase\n{\n    protected function setUp(): void\n    {\n        file_put_contents(__DIR__ . '/../.tokens', (getenv('TEST_TOKEN') ?: '-') . \"\\n\", FILE_APPEND);\n    }\n",
  );
  writeFileSync(join(dir, "tests", "SumaTest.php"), apunta);
  git(dir, "commit", "-q", "-am", "test(UC-99904): la prueba apunta su TEST_TOKEN");
  const tokens = () => {
    const ruta = join(dir, ".tokens");
    const vistos = existsSync(ruta) ? new Set(readFileSync(ruta, "utf8").trim().split("\n").filter((t) => t !== "-")) : new Set();
    rmSync(ruta, { force: true });
    return vistos;
  };

  const uno = bloque(dir, { SPECBOX_PHP: specboxPhp(img) });
  assert.equal(uno.code, 0, uno.salida);
  assert.deepEqual(uno.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 1, nota: "laravelUnHilo", pruebas: "cubren", repaso: null }]);
  assert.ok(tokens().size <= 1);

  const varios = bloque(dir, { SPECBOX_PHP: specboxPhp(img, "-e LARAVEL_PARALLEL_TESTING"), LARAVEL_PARALLEL_TESTING: "1" });
  assert.equal(varios.code, 0, varios.salida);
  assert.deepEqual(varios.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 4, nota: "laravelParalelo", pruebas: "cubren", repaso: null }]);
  const vistos = tokens();
  assert.ok(vistos.size >= 2, `TEST_TOKEN vistos: ${[...vistos].join(", ")}`);
});

test("UC-15302: con composer.json en una subcarpeta, Infection de verdad muta lo cambiado y da api/src/Suma.php y su línea", conDocker, () => {
  const img = imagen();
  const dir = repositorio(vendor(img), { sub: "api" });
  const r = bloque(dir, { SPECBOX_PHP: specboxPhpRaiz(img) });
  assert.equal(r.code, 1, r.salida);
  assert.equal(r.informe.estado, "rojo");
  assert.deepEqual(r.informe.grupos.map((g) => g.grupo), ["api"]);
  assert.ok(r.informe.sobreviven.every((s) => s.fichero === "api/src/Suma.php"), JSON.stringify(r.informe.sobreviven));
  assert.match(r.salida, /· api\/src\/Suma\.php:11 {2}LessThan → /);
  assert.ok(r.informe.ficheros[0].mutantes > 0, JSON.stringify(r.informe.ficheros));
});

test("UC-15302: un PHP renombrado y editado lo muta Infection de verdad (diff.renames=false llega al contenedor)", conDocker, () => {
  const img = imagen();
  const dir = repositorio(vendor(img));
  git(dir, "mv", "src/Suma.php", "src/Sumador.php");
  writeFileSync(join(dir, "src", "Sumador.php"), SUMA.replace("final class Suma\n", "final class Sumador\n"));
  writeFileSync(join(dir, "tests", "SumaTest.php"), readFileSync(join(dir, "tests", "SumaTest.php"), "utf8").replace("use App\\Suma;", "use App\\Sumador as Suma;"));
  git(dir, "commit", "-q", "-am", "refactor(UC-99904): Suma pasa a Sumador");
  assert.match(git(dir, "diff", "--name-status", "main"), /^R\d+\tsrc\/Suma\.php\tsrc\/Sumador\.php$/m);

  const r = bloque(dir, { SPECBOX_PHP: specboxPhpRaiz(img) });
  assert.equal(r.code, 1, r.salida);
  assert.ok(r.informe.sobreviven.length && r.informe.sobreviven.every((s) => s.fichero === "src/Sumador.php"), JSON.stringify(r.informe.sobreviven));
  assert.match(r.salida, /· src\/Sumador\.php:11 {2}LessThan → /);
});

// ── UC-15601: cada mutante lanza solo las pruebas que pasan por su línea ────────────────────────────

/** `specbox mutar` con 1 hilo (o los que se den): { code, salida, ms, informe, infection, repaso }. */
function mutarUnHilo(dir, env, hilos = 1) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [CLI, "mutar", "--base", "main"], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env, LC_ALL: "", LC_MESSAGES: "es_ES.UTF-8", SPECBOX_MUTAR_CONCURRENCIA: String(hilos), LARAVEL_PARALLEL_TESTING: "",
      SPECBOX_INFECTION_FICHEROS_ENTEROS: "", SPECBOX_INFECTION_OPCIONES: "", SPECBOX_INFECTION_TIEMPO_REPASO: "", ...env,
    },
  });
  const ms = Date.now() - t0;
  const leer = (f) => (existsSync(join(dir, ".quality", "mutacion", f)) ? JSON.parse(readFileSync(join(dir, ".quality", "mutacion", f), "utf8")) : null);
  return { code: r.status, salida: `${r.stdout}${r.stderr}`, ms, informe: leer("informe.json"), infection: leer("infection-raiz.json"), repaso: leer("infection-raiz-repaso.json") };
}

/** Los mutantes del informe de Infection, con su lista (killed, escaped…). */
const mutantesDe = (informe) =>
  Object.entries(informe ?? {}).flatMap(([lista, ms]) => (lista !== "stats" && Array.isArray(ms) ? ms.map((m) => ({ lista, ...m })) : []));

/** Escribe las pruebas de la rama (y el código, si se da; que git no vea el rastro .lenta) y las confirma. */
function conPruebas(dir, pruebas, codigo = null) {
  writeFileSync(join(dir, ".gitignore"), "vendor/\n.phpunit.cache/\n.tokens\n.lenta\n");
  writeFileSync(join(dir, "tests", "SumaTest.php"), pruebas);
  if (codigo) writeFileSync(join(dir, "src", "Suma.php"), codigo);
  git(dir, "commit", "-q", "-am", "test(UC-99904): pruebas del modo de Infection");
}

// La rama, además de la comprobación del negativo, pone un tope al importe: 8 o 9 mutantes en lo cambiado
// (el AC-05 pide al menos 5).
const SUMA_CON_TOPE = SUMA.replace(
  "        return $a + $b;",
  "        if ($b > 1_000_000) {\n            throw new \\InvalidArgumentException('demasiado');\n        }\n\n        return $a + $b;",
);

const PRUEBA_CON_LENTA = `<?php

declare(strict_types=1);

namespace Tests;

use App\\Suma;
use PHPUnit\\Framework\\TestCase;

final class SumaTest extends TestCase
{
    public function testLaQueNoPasaPorLaComprobacionTardaDosSegundos(): void
    {
        file_put_contents(__DIR__ . '/../.lenta', "lenta\\n", FILE_APPEND);
        usleep(2_000_000);
        self::assertSame('App\\\\Suma', Suma::class);
    }

    public function testLosImportesFueraDeRangoSonUnError(): void
    {
        self::assertSame(3, Suma::de(0, 3));
        self::assertSame(1_000_000, Suma::de(0, 1_000_000));
        try {
            Suma::de(0, 1_000_001);
            self::fail('un importe por encima del tope no da error');
        } catch (\\InvalidArgumentException $e) {
            self::assertSame('demasiado', $e->getMessage());
        }
        $this->expectException(\\InvalidArgumentException::class);
        $this->expectExceptionMessage('negativo');
        Suma::de(-1, 3);
    }
}
`;

test("UC-15601 AC-01 y AC-05: cada mutante lanza 1 prueba, la de 2 s no corre en ninguno, y con 1 hilo se ahorran al menos 8 s", conDocker, (t) => {
  const img = imagen();
  const dir = repositorio(vendor(img));
  conPruebas(dir, PRUEBA_CON_LENTA, SUMA_CON_TOPE);
  const env = { SPECBOX_PHP: specboxPhp(img) };
  const lentas = () => {
    const ruta = join(dir, ".lenta");
    const n = existsSync(ruta) ? readFileSync(ruta, "utf8").trim().split("\n").length : 0;
    rmSync(ruta, { force: true });
    return n;
  };

  const cubren = mutarUnHilo(dir, env);
  assert.equal(cubren.code, 0, cubren.salida);
  assert.match(cubren.salida, /Infection lanza solo las pruebas que pasan por cada línea mutada/);
  const mutantes = mutantesDe(cubren.infection);
  assert.ok(mutantes.length >= 5, `${mutantes.length} mutantes`);
  for (const m of mutantes) {
    // AC-01: el registro de cada mutante dice 1 prueba de 1, y la de 2 s no aparece.
    assert.match(m.processOutput, /\b1 \/ 1 \(100%\)/, `${m.mutator.mutatorName}: ${m.processOutput}`);
    assert.doesNotMatch(m.processOutput, /TardaDosSegundos/, m.mutator.mutatorName);
  }
  // La de 2 s solo corre en la batería inicial de Infection (la de la cobertura).
  assert.equal(lentas(), 1);

  const ficheros = mutarUnHilo(dir, { ...env, SPECBOX_INFECTION_FICHEROS_ENTEROS: "1" });
  assert.equal(ficheros.code, 0, ficheros.salida);
  assert.match(ficheros.salida, /Infection lanza los ficheros de prueba enteros/);
  assert.equal(mutantesDe(ficheros.infection).length, mutantes.length);
  // Con los ficheros enteros, la de 2 s corre también en cada mutante.
  assert.equal(lentas(), 1 + mutantes.length);

  // AC-05: con 1 hilo y al menos 5 mutantes, al menos 8 s menos.
  const ahorro = ficheros.ms - cubren.ms;
  t.diagnostic(`UC-15601 AC-05: ${mutantes.length} mutantes con 1 hilo; solo las que cubren ${(cubren.ms / 1000).toFixed(1)} s, ficheros enteros ${(ficheros.ms / 1000).toFixed(1)} s, ${(ahorro / 1000).toFixed(1)} s menos`);
  assert.ok(ahorro >= 8000, `solo las que cubren ${cubren.ms} ms, ficheros enteros ${ficheros.ms} ms`);
});

const PRUEBA_CON_DATA_PROVIDER = `<?php

declare(strict_types=1);

namespace Tests;

use App\\Suma;
use PHPUnit\\Framework\\Attributes\\DataProvider;
use PHPUnit\\Framework\\TestCase;

final class SumaTest extends TestCase
{
    /** @return array<string, array{int}> */
    public static function negativos(): array
    {
        return [
            'importe "negativo" con tilde: ñandú' => [-1],
            "otro 'negativo' en camión" => [-5],
        ];
    }

    #[DataProvider('negativos')]
    public function testUnImporteNegativoEsUnError(int $importe): void
    {
        $this->expectException(\\InvalidArgumentException::class);
        Suma::de($importe, 3);
    }
}
`;

test("nombres con comillas y acentos: el mutante muere por la aserción", conDocker, () => {
  const img = imagen();
  const dir = repositorio(vendor(img));
  conPruebas(dir, PRUEBA_CON_DATA_PROVIDER);
  const r = mutarUnHilo(dir, { SPECBOX_PHP: specboxPhp(img) });
  // Los dos negativos no ven los mutantes que dejan fuera el cero: la mutación queda en rojo, y lo que se
  // mira es cómo muere cada mutante.
  assert.equal(r.code, 1, r.salida);
  const mutantes = mutantesDe(r.infection);
  const muertos = mutantes.filter((m) => m.lista === "killed");
  const vivos = mutantes.filter((m) => m.lista === "escaped");
  assert.ok(muertos.length >= 2 && vivos.length >= 1, JSON.stringify(mutantes.map((m) => [m.lista, m.mutator.mutatorName])));
  for (const m of mutantes) assert.doesNotMatch(m.processOutput, /No tests executed/i, m.mutator.mutatorName);
  for (const m of muertos) {
    // Muere porque la prueba ve que falta la excepción, con el nombre del dato tal cual.
    assert.match(m.processOutput, /Failed asserting that exception of type "\w+" (is thrown|matches expected exception "InvalidArgumentException")/, m.processOutput);
    assert.match(m.processOutput, /ñandú|camión/, m.processOutput);
  }
  // El filtro encuentra los dos datos: los vivos pasan con las 2 pruebas.
  for (const m of vivos) assert.match(m.processOutput, /OK \(2 tests/, m.processOutput);
});

// ── UC-15602: el repaso de los que llegan al tiempo máximo, con Infection de verdad ──────────────────

// Infection 0.35 no lanza un mutante cuyas clases de prueba tardan todas más que el `timeout`, y no cuenta
// como muerto el que llega al límite cuando sus pruebas ya tardaban más: los dos salen como saltados. Un
// mutante llega de verdad al tiempo máximo cuando el cambio vuelve lento el código: aquí, dos esperas de
// 1 ms que el mutante de la resta (`-` → `+`) alarga a unos 3 s (1,5 veces los 2 s del proyecto). La
// segunda espera cambia también lo que devuelve la suma, y la prueba lo ve; la primera, no.
const SUMA_CON_ESPERAS = SUMA.replace(
  "        return $a + $b;",
  [
    "        $espera = 1_500_000 - 1_499_000;",
    "        usleep($espera);",
    "",
    "        $pausa = 1_500_000 - 1_499_000;",
    "        usleep($pausa);",
    "",
    "        return $a + $b + intdiv($pausa, 1_000_000);",
  ].join("\n"),
);

/** El proyecto de prueba con un tiempo máximo de 2 s y las dos esperas que alarga un mutante. */
function conEsperas(dir) {
  const config = readFileSync(join(dir, "infection.json5"), "utf8").replace('"minMsi": 90,', '"minMsi": 90,\n    "timeout": 2,');
  assert.match(config, /"timeout": 2/);
  writeFileSync(join(dir, "infection.json5"), config);
  conPruebas(dir, readFileSync(join(dir, "tests", "SumaTest.php"), "utf8"), SUMA_CON_ESPERAS);
}

/** El estado de cada mutante por su id, tras el repaso: { id: lista del informe de Infection }. */
function estadosPorId(r) {
  const estados = Object.fromEntries(mutantesDe(r.infection).map((m) => [m.id, m.lista]));
  for (const m of mutantesDe(r.repaso)) estados[m.id] = `repaso:${m.lista}`;
  return estados;
}

/** Lo que se repasa en una pasada: los que llegaron al tiempo máximo, por su id. */
const porTiempoEnLaPasada = (r) => mutantesDe(r.infection).filter((m) => m.lista === "timeouted");

test("UC-15602 AC-07: un mutante cuyas pruebas tardan 1,5 veces el tiempo máximo queda vivo o muerto según sus pruebas, nunca muerto por tiempo, en 3 pasadas", conDocker, (t) => {
  const img = imagen();
  const dir = repositorio(vendor(img));
  conEsperas(dir);
  const env = { SPECBOX_PHP: specboxPhp(img) };

  const pasadas = [1, 2, 3].map(() => mutarUnHilo(dir, env, 4));
  for (const [i, r] of pasadas.entries()) {
    const n = `pasada ${i + 1}`;
    // La espera que no cambia el resultado deja un vivo de verdad: rojo, con salida 1.
    assert.equal(r.code, 1, `${n}: ${r.salida}`);
    const lentos = porTiempoEnLaPasada(r);
    assert.deepEqual(lentos.map((m) => m.mutator.mutatorName), ["Minus", "Minus"], `${n}: ${JSON.stringify(lentos.map((m) => m.mutator.mutatorName))}`);
    // El repaso lanza justo esos ids, e Infection devuelve esos mismos.
    assert.deepEqual(mutantesDe(r.repaso).map((m) => m.id).sort(), lentos.map((m) => m.id).sort(), n);
    const { repaso } = r.informe.grupos[0];
    assert.equal(repaso.tiempo, 6, n);
    // Vivo (la primera espera) y muerto (la segunda), según la prueba; ninguno por tiempo.
    assert.deepEqual(repaso.repasados.map((x) => x.estado).sort(), ["muere", "sobrevive"], `${n}: ${JSON.stringify(repaso.repasados)}`);
    assert.deepEqual(r.informe.porTiempo, [], n);
    assert.doesNotMatch(r.salida, /Mueren por tiempo/, n);
    assert.match(r.salida, /Repaso de los que llegaron al tiempo máximo \(2 mutantes, con un tiempo máximo de 6 s; [\d,]+ s en total\):/, n);
    assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith("infection.specbox-repaso-")), [], n);
    t.diagnostic(`UC-15602 AC-07 ${n}: ${lentos.length} por tiempo en la pasada; repaso con 6 s en ${repaso.segundos.toFixed(1)} s: ${repaso.repasados.map((x) => `línea ${x.linea} ${x.estado}`).join(", ")}`);
  }
  // Mismo commit, mismo resultado.
  assert.deepEqual(estadosPorId(pasadas[1]), estadosPorId(pasadas[0]));
  assert.deepEqual(estadosPorId(pasadas[2]), estadosPorId(pasadas[0]));
});

test("repaso en una carpeta con espacios y acentos", conDocker, () => {
  const img = imagen();
  const padre = mkdtempSync(join(tmpdir(), "Proyecto ñandú con espacios "));
  const dir = repositorio(vendor(img), { padre });
  conEsperas(dir);
  const r = mutarUnHilo(dir, { SPECBOX_PHP: specboxPhp(img) }, 4);
  assert.equal(r.code, 1, r.salida);
  const { repaso } = r.informe.grupos[0];
  assert.deepEqual(repaso.repasados.map((x) => x.estado).sort(), ["muere", "sobrevive"], JSON.stringify(repaso));
  assert.deepEqual(r.informe.errores, []);
  assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith("infection.specbox-repaso-")), []);
});
