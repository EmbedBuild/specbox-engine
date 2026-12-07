// UC-15401 — `specbox phpunit afectadas` con PHPUnit 11.5 y pcov de verdad, con PHP en Docker.
//
// - AC-01: con la cobertura por prueba que deja la batería entera con pcov, la orden elige las pruebas que
//   recorren el PHP cambiado, enseña la lista y PHPUnit lanza justo esas.
// - AC-03: las del grupo de la UC (`#[Group]` en la clase y `@group` en el método) entran también.
// - Caso límite aceptado en el plan, «ruta con espacios y tildes y PHP en Docker»: el proyecto vive en una
//   carpeta con espacios y tildes, el fichero cambiado lleva tilde, las rutas de la cobertura y de la
//   lista son las del contenedor (/app) y el filtro llega entero a PHPUnit por SPECBOX_PHP.
//
// El proyecto es fixtures/mutar/php con fixtures/phpunit/proyecto encima y una clase con tilde. La imagen
// (PHP 8.4 CLI con pcov) y vendor/ son los de mutar-php.test.mjs, en caché por huella. Sin Docker se
// salta, y un recibo vale solo sin saltos.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PHP = join(HERE, "fixtures", "mutar", "php");
const PROYECTO = join(HERE, "fixtures", "phpunit", "proyecto");
const CLI = join(HERE, "..", "bin", "specbox.mjs");

const hayDocker = spawnSync("docker", ["info", "--format", "{{.ServerVersion}}"], { encoding: "utf8" }).status === 0;
const conDocker = { skip: hayDocker ? false : "sin Docker", timeout: 600_000 };

const huella = (f) => createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 12);
const { uid, gid } = userInfo();
const usuario = uid >= 0 ? ["--user", `${uid}:${gid}`] : [];

/** La imagen de pruebas de mutar-php.test.mjs, construida una vez por huella del Dockerfile. */
function imagen() {
  const etiqueta = `specbox-mutar-php:${huella(join(PHP, "Dockerfile"))}`;
  if (spawnSync("docker", ["image", "inspect", etiqueta], { stdio: "ignore" }).status !== 0) {
    execFileSync("docker", ["build", "-q", "-t", etiqueta, PHP], { stdio: ["ignore", "ignore", "pipe"] });
  }
  return etiqueta;
}

/** vendor/ del proyecto de prueba, instalado una vez por huella del composer.lock (la caché de mutar-php). */
function vendor(img) {
  const cache = join(tmpdir(), `specbox-mutar-php-vendor-${huella(join(PHP, "composer.lock"))}`);
  if (existsSync(join(cache, "vendor", "bin", "phpunit"))) return join(cache, "vendor");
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

const CALCULO = `<?php

declare(strict_types=1);

namespace App;

final class Cálculo
{
    public static function doble(int $n): int
    {
        return $n * 2;
    }
}
`;

const CALCULO_TEST = `<?php

declare(strict_types=1);

namespace Tests;

use App\\Cálculo;
use PHPUnit\\Framework\\TestCase;

final class CalculoTest extends TestCase
{
    public function testDoble(): void
    {
        $this->assertSame(4, Cálculo::doble(2));
    }
}
`;

test("ruta con espacios y tildes y PHP en Docker", conDocker, (t) => {
  const img = imagen();
  const vendorDir = vendor(img);
  const raiz = mkdtempSync(join(tmpdir(), "specbox phpunit ñandú "));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const dir = join(raiz, "mi proyecto con año");
  mkdirSync(dir);
  cpSync(PHP, dir, { recursive: true, filter: (origen) => !origen.endsWith("Dockerfile") });
  cpSync(join(PROYECTO, "src"), join(dir, "src"), { recursive: true });
  cpSync(join(PROYECTO, "tests"), join(dir, "tests"), { recursive: true });
  writeFileSync(join(dir, "src", "Cálculo.php"), CALCULO);
  writeFileSync(join(dir, "tests", "CalculoTest.php"), CALCULO_TEST);
  writeFileSync(join(dir, ".gitignore"), "/vendor/\n/coverage/\n/.quality/\n/.phpunit.cache/\n");
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "pruebas@specbox.invalid");
  git(dir, "config", "user.name", "Pruebas");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  git(dir, "checkout", "-q", "-b", "feature/UC-15401-prueba");
  cpSync(vendorDir, join(dir, "vendor"), { recursive: true });

  // La batería entera con pcov, como la del CI local: deja la cobertura por prueba.
  const bateria = spawnSync(
    "docker",
    ["run", "--rm", ...usuario, "-v", `${dir}:/app`, "-w", "/app", img, "php", "vendor/bin/phpunit", "--coverage-xml", "coverage/infection/coverage-xml"],
    { encoding: "utf8" },
  );
  assert.equal(bateria.status, 0, `${bateria.stdout}${bateria.stderr}`);
  assert.match(readFileSync(join(dir, "coverage", "infection", "coverage-xml", "index.xml"), "utf8"), /source="\/app\/src"/);

  // La rama cambia la clase con tilde.
  writeFileSync(join(dir, "src", "Cálculo.php"), CALCULO.replace("$n * 2", "$n + $n"));

  const SPECBOX_PHP = `docker run --rm ${usuario.join(" ")} -v "$PWD":/app -w /app ${img} php`.replace(/\s+/g, " ");
  const r = spawnSync(process.execPath, [CLI, "phpunit", "afectadas", "--uc", "UC-15401"], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "es_ES.UTF-8", SPECBOX_PHP },
  });
  const salida = `${r.stdout}${r.stderr}`;
  assert.equal(r.status, 0, salida);
  assert.match(salida, /Pruebas afectadas por UC-15401: 3 de 6\./);
  assert.match(salida, /tests\/CalculoTest\.php {2}Tests\\CalculoTest::testDoble {2}← recorre src\/Cálculo\.php/);
  assert.match(salida, /Tests\\EtiquetadaTest::testNoRecorreNada {2}← grupo UC-15401/);
  assert.match(salida, /Tests\\DocblockTest::testDeLaUc {2}← grupo UC-15401/);
  // PHPUnit lanza justo esas tres, después de la lista.
  assert.match(salida, /OK.*\n.*Tests: 3,|OK \(3 tests?, 3 assertions?\)/);
  assert.ok(salida.indexOf("Pruebas afectadas") < salida.indexOf("PHPUnit 11"), "la lista sale antes de lanzar");
  assert.doesNotMatch(salida, /\\303/, "la ruta con tilde no llega escapada");
});
