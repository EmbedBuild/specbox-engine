// La caché del vendor/ de PHP que comparten mutar-php.test.mjs y phpunit-afectadas-real.test.mjs.
// node --test lanza los dos ficheros a la vez: en una máquina limpia los dos instalan, y el que acaba
// segundo no puede borrar la caché que el primero ya publicó, porque el primero la está copiando.
// Pasó en GitHub al publicar la CLI 6.56.2: ENOENT dentro de vendor/infection (UC-12911).
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { vendorEnCache } from "./helpers/php-vendor.mjs";

/** Un vendor/ como el que deja composer install: los dos binarios y un fichero propio. */
function vendorFalso(raiz, quien) {
  mkdirSync(join(raiz, "vendor", "bin"), { recursive: true });
  writeFileSync(join(raiz, "vendor", "bin", "phpunit"), "");
  writeFileSync(join(raiz, "vendor", "bin", "infection"), "");
  writeFileSync(join(raiz, "vendor", "de-quien"), quien);
}

test("la caché que otra batería ya publicó no se borra al acabar de instalar", (t) => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-vendor-carrera-"));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const cache = join(raiz, "cache");
  // Mientras esta batería instala, la otra termina antes y publica la caché, y la está copiando.
  const vendor = vendorEnCache(cache, (obra) => {
    vendorFalso(cache, "la otra");
    vendorFalso(obra, "esta");
  });
  assert.equal(vendor, join(cache, "vendor"));
  // Borrarla para poner la propia en su sitio deja a la otra copiando de una carpeta que ya no existe.
  assert.equal(
    readFileSync(join(cache, "vendor", "de-quien"), "utf8"),
    "la otra",
    "la caché que la otra estaba copiando se borró y se sustituyó",
  );
  assert.ok(existsSync(join(cache, "vendor", "bin", "infection")));
});

test("la instalación que llega segunda no deja su carpeta de obra", (t) => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-vendor-carrera-"));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const cache = join(raiz, "cache");
  vendorEnCache(cache, (obra) => {
    vendorFalso(cache, "la otra");
    vendorFalso(obra, "esta");
  });
  assert.deepEqual(readdirSync(raiz), ["cache"]);
});

test("sin caché, instala y la publica", (t) => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-vendor-carrera-"));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const cache = join(raiz, "cache");
  let instalaciones = 0;
  const instalar = (obra) => {
    instalaciones += 1;
    vendorFalso(obra, "esta");
  };
  assert.equal(vendorEnCache(cache, instalar), join(cache, "vendor"));
  assert.equal(vendorEnCache(cache, instalar), join(cache, "vendor"));
  assert.equal(instalaciones, 1);
  assert.deepEqual(readdirSync(raiz), ["cache"]);
});

test("una caché a medias de antes se sustituye", (t) => {
  const raiz = mkdtempSync(join(tmpdir(), "specbox-vendor-carrera-"));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const cache = join(raiz, "cache");
  mkdirSync(join(cache, "vendor", "bin"), { recursive: true });
  writeFileSync(join(cache, "vendor", "bin", "phpunit"), "");
  vendorEnCache(cache, (obra) => vendorFalso(obra, "esta"));
  assert.ok(existsSync(join(cache, "vendor", "bin", "infection")));
});
