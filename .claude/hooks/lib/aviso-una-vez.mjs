/**
 * lib/aviso-una-vez.mjs — un aviso de hook, una vez por sesión (US-158 · UC-15806).
 *
 * En S50, los avisos que se repetían en cada commit o cada escritura sumaban más de la mitad del contexto que
 * añaden los hooks (checkpoint, casos límite, APP-DOCS-SYNC, mapa de propiedad). El aviso sigue saliendo la
 * primera vez; las siguientes de la misma sesión, con la misma clave, no.
 *
 * La marca es un fichero vacío en `.quality/avisos/<sesión>/<clave>` de la carpeta en la que está el hook (la
 * raíz del proyecto), creado de una vez con `wx`: dos hooks a la vez no avisan dos veces. Sin sesión (una
 * entrada sin `session_id`) o sin poder escribir, el aviso sale siempre, como antes: nunca se calla por un
 * fallo propio.
 */

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const DIR = join('.quality', 'avisos');

function limpio(texto, max) {
  return String(texto).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, max);
}

/** La huella corta de un texto, para que un aviso con otra lista vuelva a salir. */
export function huella(texto) {
  return createHash('sha256').update(String(texto)).digest('hex').slice(0, 12);
}

/** Añade `entrada` a `.quality/.gitignore` de `root` si no está: lo que apuntan los hooks no va a git. */
export function ignorarEnQuality(root, entrada) {
  const ruta = join(root, '.quality', '.gitignore');
  let actual = '';
  try {
    actual = readFileSync(ruta, 'utf8');
  } catch {
    actual = '';
  }
  if (actual.split('\n').includes(entrada)) return;
  try {
    appendFileSync(ruta, `${actual && !actual.endsWith('\n') ? '\n' : ''}${entrada}\n`);
  } catch {
    // solo lectura: no pasa nada
  }
}

/**
 * true la primera vez que se pide `clave` en la sesión `sessionId` (y deja la marca); false las siguientes.
 * true también sin sesión o si la marca no se puede escribir.
 */
export function primeraVez(sessionId, clave, root = '.') {
  const sesion = limpio(sessionId || '', 64);
  if (!sesion) return true;
  const dir = join(root, DIR, sesion);
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    return true;
  }
  ignorarEnQuality(root, 'avisos/');
  try {
    writeFileSync(join(dir, limpio(clave, 120) || 'aviso'), '', { flag: 'wx' });
    return true;
  } catch (e) {
    return e?.code !== 'EEXIST';
  }
}
