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
// El proyecto es fixtures/mutar/php: en main, src/Suma.php sin la comprobación; la rama la añade. La
// imagen (PHP 8.4 CLI con pcov, git y Composer) se construye una vez por huella del Dockerfile, y vendor/
// se instala una vez por huella del composer.lock en una caché del directorio temporal. Sin Docker se
// saltan, y un recibo vale solo sin saltos.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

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

/** vendor/ del proyecto de prueba, instalado una vez por huella del composer.lock. */
function vendor(img) {
  const cache = join(tmpdir(), `specbox-mutar-php-vendor-${huella(join(PHP, "composer.lock"))}`);
  if (existsSync(join(cache, "vendor", "bin", "infection"))) return join(cache, "vendor");
  const obra = `${cache}.${process.pid}`;
  rmSync(obra, { recursive: true, force: true });
  mkdirSync(obra, { recursive: true });
  for (const f of ["composer.json", "composer.lock"]) cpSync(join(PHP, f), join(obra, f));
  execFileSync("docker", ["run", "--rm", ...usuario, "-v", `${obra}:/app`, "-w", "/app", img, "composer", "install", "--no-interaction", "--no-progress", "--prefer-dist", "--quiet"], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  rmSync(cache, { recursive: true, force: true });
  renameSync(obra, cache);
  return join(cache, "vendor");
}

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
function repositorio(vendorDir, { composer = null, sub = "" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "specbox-mutar-php-"));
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
  assert.deepEqual(uno.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 1, nota: "laravelUnHilo" }]);
  assert.ok(tokens().size <= 1);

  const varios = bloque(dir, { SPECBOX_PHP: specboxPhp(img, "-e LARAVEL_PARALLEL_TESTING"), LARAVEL_PARALLEL_TESTING: "1" });
  assert.equal(varios.code, 0, varios.salida);
  assert.deepEqual(varios.informe.grupos, [{ herramienta: "infection", grupo: "", hilos: 4, nota: "laravelParalelo" }]);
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
