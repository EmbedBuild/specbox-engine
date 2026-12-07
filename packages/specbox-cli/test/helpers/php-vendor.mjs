// vendor/ del proyecto PHP de prueba (test/fixtures/mutar/php), compartido por mutar-php.test.mjs y
// phpunit-afectadas-real.test.mjs: se instala una vez por huella del composer.lock en el tmpdir.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";

const huella = (fichero) => createHash("sha256").update(readFileSync(fichero)).digest("hex").slice(0, 12);
const { uid, gid } = userInfo();
const usuario = uid >= 0 ? ["--user", `${uid}:${gid}`] : [];

/** La caché está lista cuando tiene los dos binarios que usan las pruebas. */
const lista = (cache) =>
  existsSync(join(cache, "vendor", "bin", "phpunit")) && existsSync(join(cache, "vendor", "bin", "infection"));

/**
 * Publica la carpeta `obra` como `cache` sin borrar nunca una caché lista: node --test lanza a la vez
 * las dos pruebas que la usan, y la que acaba segunda no puede quitarle la caché a la que ya la copia.
 */
function publicar(obra, cache) {
  try {
    renameSync(obra, cache);
    return;
  } catch (error) {
    if (error.code !== "ENOTEMPTY" && error.code !== "EEXIST") throw error;
  }
  // Otra batería la publicó antes: se usa la suya, sin tocarla.
  if (lista(cache)) return;
  // Una caché a medias que no es de ninguna batería en marcha (el renombrado es atómico): se sustituye.
  rmSync(cache, { recursive: true, force: true });
  renameSync(obra, cache);
}

/**
 * Devuelve `<cache>/vendor`, instalándolo con `instalar(obra)` si la caché no está lista.
 * Se instala en `<cache>.<pid>` y después se publica la carpeta entera en `cache`.
 */
export function vendorEnCache(cache, instalar) {
  if (lista(cache)) return join(cache, "vendor");
  const obra = `${cache}.${process.pid}`;
  rmSync(obra, { recursive: true, force: true });
  mkdirSync(obra, { recursive: true });
  instalar(obra);
  publicar(obra, cache);
  rmSync(obra, { recursive: true, force: true });
  return join(cache, "vendor");
}

/** vendor/ del proyecto `php`, con el composer de la imagen `img`. */
export function vendorPhp(img, php) {
  const cache = join(tmpdir(), `specbox-mutar-php-vendor-${huella(join(php, "composer.lock"))}`);
  return vendorEnCache(cache, (obra) => {
    for (const f of ["composer.json", "composer.lock"]) cpSync(join(php, f), join(obra, f));
    execFileSync(
      "docker",
      ["run", "--rm", ...usuario, "-v", `${obra}:/app`, "-w", "/app", img, "composer", "install", "--no-interaction", "--no-progress", "--prefer-dist", "--quiet"],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
  });
}
