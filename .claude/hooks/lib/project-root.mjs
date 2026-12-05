/**
 * lib/project-root.mjs — la carpeta del proyecto de un hook, se ejecute desde donde se ejecute (UC-14805).
 *
 * Claude Code lanza cada hook con la carpeta actual de la sesión, que cambia con cada `cd`. Desde
 * la 6.53.0 los comandos llevan la ruta del proyecto (`node "$CLAUDE_PROJECT_DIR/.claude/hooks/…"`),
 * así que el hook se encuentra siempre; este módulo dice dónde está el estado que lee y escribe
 * (`.quality/`, `.claude/settings*.json`):
 *
 * - La raíz git de la carpeta de la sesión, si está dentro de `CLAUDE_PROJECT_DIR` (una subcarpeta
 *   del proyecto, o un repositorio anidado en él, como un satélite bajo `repositorios/`: el satélite
 *   conserva su configuración, como hasta ahora).
 * - `CLAUDE_PROJECT_DIR`, si la sesión está fuera del proyecto (otra carpeta, otro repositorio) o el
 *   proyecto no es la raíz de su repositorio.
 * - Sin `CLAUDE_PROJECT_DIR` (pruebas, ejecución a mano), la raíz git de la carpeta, o la carpeta.
 *
 * Los hooks que juzgan una orden de git o un fichero siguen mirando el repositorio sobre el que
 * actúan (`gitDirForCommand`, `git -C <carpeta del fichero>`): eso no cambia.
 */

import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

/** La ruta real (enlaces resueltos; en macOS /var es /private/var), aunque el final aún no exista. */
function real(path) {
  const abs = resolve(path);
  try {
    return realpathSync(abs);
  } catch {
    const parent = dirname(abs);
    return parent === abs ? abs : join(real(parent), basename(abs));
  }
}

/** La raíz del repositorio git que contiene `dir`, o '' si no está en ninguno. */
export function gitTopOf(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
  } catch {
    return '';
  }
}

/**
 * La carpeta del proyecto para `cwd` (la de la sesión). Las comparaciones se hacen con rutas reales;
 * lo que devuelve conserva la grafía de donde sale (la de git, la de la variable o la de la sesión).
 * Nunca lanza.
 */
export function projectRoot({ cwd = process.cwd(), env = process.env, gitTop = gitTopOf } = {}) {
  const here = resolve(cwd || process.cwd());
  const top = gitTop(here);
  if (!env.CLAUDE_PROJECT_DIR) return top || here;
  const project = resolve(env.CLAUDE_PROJECT_DIR);
  const projectReal = real(project);
  const topReal = top ? real(top) : '';
  if (topReal === projectReal) return project;
  if (topReal && topReal.startsWith(projectReal + sep)) return top;
  return project;
}

/**
 * Una ruta de la entrada (relativa a la carpeta de la sesión, o absoluta) relativa a `root`, con «/»;
 * null si queda fuera. Prueba con la grafía recibida y con las rutas reales.
 */
export function relativeToRoot(root, path, sessionCwd = root) {
  if (!path) return null;
  const abs = resolve(sessionCwd || root, path);
  for (const [r, a] of [[resolve(root), abs], [real(root), real(abs)]]) {
    const rel = relative(r, a);
    if (rel && rel.split(sep)[0] !== '..' && !isAbsolute(rel)) return rel.split(sep).join('/');
  }
  return null;
}

/**
 * Se cambia a la carpeta del proyecto y la devuelve. Los hooks que leen `.quality/` con rutas
 * relativas lo llaman nada más leer la entrada; las rutas que vienen en la entrada (un fichero
 * relativo) se resuelven contra la carpeta de la sesión, no contra esta.
 */
export function enterProjectRoot(cwd, env = process.env) {
  const root = projectRoot({ cwd, env });
  try {
    process.chdir(root);
  } catch {
    // sin permiso o borrada: el hook sigue en la carpeta de la sesión
  }
  return root;
}
