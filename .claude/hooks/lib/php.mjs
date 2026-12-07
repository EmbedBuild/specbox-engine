/**
 * php.mjs — cómo lanzan PHP los hooks en un proyecto Laravel (UC-15304).
 *
 * PHP es la orden de SPECBOX_PHP (PHP en Docker) o `php` del PATH. SPECBOX_PHP se lanza como lo hace
 * `specbox mutar`: `sh -c '<orden> "$@"'`, con los argumentos intactos detrás (rutas con espacios incluidas).
 * Los hooks heredan el entorno de Claude Code: SPECBOX_PHP se pone en «env» de .claude/settings.local.json.
 * Sin ninguno de los dos, null: el hook no dice nada.
 */

import { commandExists } from './utils.mjs';

/** { cmd, args, via } para ejecutar PHP con estos argumentos, o null si no hay PHP. */
export function phpCommand(args, env = process.env) {
  const custom = String(env.SPECBOX_PHP || '').trim();
  if (custom) return { cmd: '/bin/sh', args: ['-c', `${custom} "$@"`, 'sh', ...args], via: 'SPECBOX_PHP' };
  if (commandExists('php')) return { cmd: 'php', args, via: 'php' };
  return null;
}

/**
 * La ejecución no llegó a la herramienta: no arrancó (error de spawn o tiempo agotado), el shell no encontró
 * la orden (126, 127) o `docker run` falló antes de lanzar PHP (125). Pint y PHPStan salen con 1 cuando
 * encuentran algo; PHP, con 255 ante un error fatal.
 */
export function launchFailed(res) {
  return Boolean(res.error) || [125, 126, 127].includes(res.status);
}

// Lo que Pint deja fuera aunque se le pase la ruta (UC-15304). Con una ruta explícita, Pint no aplica el
// «exclude» de pint.json (comprobado con Pint 1.32): sin este filtro, un fichero de una carpeta excluida
// bloquearía el commit. Copia de ConfigurationFactory::isPathExcluded de Pint: sus nombres y carpetas por
// defecto, y «notName», «exclude» y «notPath» de pint.json, con fnmatch de PHP («*» cruza «/»).
const PINT_NOT_NAME = ['_ide_helper_actions.php', '_ide_helper_models.php', '_ide_helper.php', '.phpstorm.meta.php'];
const PINT_EXCLUDE = ['bootstrap/cache', 'build', 'node_modules', 'storage'];

function fnmatch(pattern, text) {
  let re = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === '*') re += '.*';
    else if (c === '?') re += '.';
    else if (c === '[') {
      const end = pattern.indexOf(']', i + 2);
      if (end === -1) re += '\\[';
      else {
        let body = pattern.slice(i + 1, end);
        if (body.startsWith('!')) body = `^${body.slice(1)}`;
        re += `[${body.replace(/\\/g, '\\\\')}]`;
        i = end;
      }
    } else re += c.replace(/[.+^${}()|\\/]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 's').test(text);
}

const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(String);
const underFolder = (path, folder) => {
  const f = folder.replace(/\\/g, '/').replace(/\/+$/, '');
  return path === f || path.startsWith(`${f}/`);
};

/** Los ficheros que Pint miraría si recorriera el proyecto (rutas relativas a la raíz, con «/»). */
export function pintFiles(files, pintJsonText = null) {
  let config = {};
  if (pintJsonText) {
    try {
      const parsed = JSON.parse(pintJsonText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) config = parsed;
    } catch {
      config = {}; // Pint falla con un pint.json roto y lo dirá él
    }
  }
  const blade = config.rules && config.rules['Pint/laravel_blade'] === true;
  const notName = [...PINT_NOT_NAME, ...(blade ? [] : ['*.blade.php']), ...list(config.notName)];
  const exclude = [...PINT_EXCLUDE, ...list(config.exclude)];
  const notPath = list(config.notPath);
  return files.filter((file) => {
    const path = file.replace(/\\/g, '/');
    const name = path.split('/').pop();
    if (notName.some((p) => fnmatch(p, name))) return false;
    if (exclude.some((f) => underFolder(path, f))) return false;
    return !notPath.some((p) => fnmatch(p, path));
  });
}
