/**
 * lib/pr-de-la-fusion.mjs — qué PR fusiona una orden de Bash (UC-17303).
 *
 * La usan los hooks de `gh pr merge` (merge-guard y prd-sync-guard). Mira la orden que va a correr, no su texto:
 * un mensaje de commit o un heredoc que nombra la fusión no cuenta (lib/shell-segments.mjs). Una fusión dentro de
 * `$(…)`, de comillas invertidas, de `bash -c` o de `eval` sí corre, y cuenta.
 *
 * Lo que no se ve en la orden no se puede mirar: una fusión dentro de un script, de un heredoc que lee otro programa o
 * hecha con `gh api`.
 */

import { basename, resolve } from 'node:path';
import { calls, sinRedirecciones } from './shell-segments.mjs';

/** Las opciones de la orden que llevan un valor detrás: ese valor no es la PR. */
const CON_VALOR = new Set(['-R', '--repo', '-t', '--subject', '-b', '--body', '-F', '--body-file', '-A', '--author-email', '--match-head-commit']);

/**
 * `[{ selector, repo, dir }]`, una por cada PR que fusiona la orden: el número, la URL o la rama ('' si es la PR de
 * la rama actual), el repositorio de -R ('' si no lo dice) y la carpeta desde la que corre, con los `cd` que lleva
 * delante. La misma PR repetida cuenta una vez.
 */
export function fusionesDeLaOrden(command, cwd = process.cwd()) {
  const vistas = new Map();
  const anotar = (...fusiones) => { for (const f of fusiones) vistas.set(JSON.stringify(f), f); };
  let dir = cwd;
  for (const { words: palabras, inside } of calls(String(command || ''))) {
    for (const orden of inside) anotar(...fusionesDeLaOrden(orden, dir));
    if (palabras[0] === 'cd' && palabras[1]) {
      dir = resolve(dir, palabras[1]);
      continue;
    }
    const shell = palabras.findIndex((p) => /^(ba|z)?sh$/.test(basename(p)));
    const guion = palabras.findIndex((p, i) => i > shell && /^-[a-z]*c$/.test(p));
    if (shell >= 0 && guion > 0) {
      anotar(...fusionesDeLaOrden(palabras[guion + 1], dir));
      continue;
    }
    const evalua = palabras.indexOf('eval');
    if (evalua >= 0) anotar(...fusionesDeLaOrden(palabras.slice(evalua + 1).join(' '), dir));
    const gh = palabras.findIndex((p, i) => basename(p) === 'gh' && palabras[i + 1] === 'pr' && palabras[i + 2] === 'merge');
    if (gh < 0) continue;
    const fusion = { selector: '', repo: '', dir };
    const args = sinRedirecciones(palabras.slice(gh + 3));
    for (let i = 0; i < args.length; i++) {
      const [opcion, pegado] = args[i].split(/=(.*)/s);
      if (opcion === '-R' || opcion === '--repo') fusion.repo = pegado ?? args[i + 1] ?? '';
      if (CON_VALOR.has(opcion)) i += pegado === undefined ? 1 : 0;
      else if (!opcion.startsWith('-') && !fusion.selector) fusion.selector = args[i];
    }
    anotar(fusion);
  }
  return [...vistas.values()];
}

/** Los argumentos con los que `gh pr view` mira esa misma PR. */
export const argumentosDeLaPr = ({ selector, repo }) => [...(selector ? [selector] : []), ...(repo ? ['-R', repo] : [])];

/** «owner/nombre» del repositorio de una PR por su url, o ''. */
export const repoDeLaPr = (url) => /([^/]+\/[^/]+)\/pull\/\d+/.exec(String(url || ''))?.[1] ?? '';
