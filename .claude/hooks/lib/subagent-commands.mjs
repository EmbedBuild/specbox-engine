/**
 * lib/subagent-commands.mjs — las órdenes que un subagente no lanza (US-157 · UC-15702).
 *
 * Probar es del CI local de la sesión principal. Dentro de un subagente, `subagent-guard` deniega con la medida
 * `subagent_commands` las órdenes de Bash que `clasificar` reconoce:
 *
 * - ci: `ci-local.sh`, el script `ci:local` y `specbox recibo`, que repite el CI entero en una copia limpia;
 * - mutacion: `infection`, `stryker`, `mutmut` y `specbox mutar`;
 * - e2e: `playwright test`, `maestro test`, `patrol test` y `specbox e2e`;
 * - instalacion: npm, pnpm, yarn, bun, composer, pip, uv, poetry o pipx instalando `@stryker-mutator/*`,
 *   `infection/infection` o `mutmut`;
 * - espera: un `sleep` dentro de un bucle `while`/`until`, o de 10 s o más (con unidades: 10s, 1m, 0.5h).
 *
 * Solo cuenta el programa, por su nombre sin la ruta ni la extensión (así una carpeta con espacios o tildes se
 * reconoce igual), y su subcomando, nunca el resto del texto: `grep infection`, `cat infection.json5` o
 * `git commit -m "…playwright…"` no cuentan, ni lo que va entre comillas o en un heredoc. La orden se trocea con
 * `lib/shell-segments.mjs` y se quitan los envoltorios: `cd … &&`, asignaciones `X=y`, `env`, `sudo`,
 * `timeout`, `time`, `nohup`, `nice`, `exec`, `eval`, `bash|sh|zsh -c '…'` (o un script: `bash x.sh`),
 * `docker compose exec|run <servicio> …`, `docker exec|run <contenedor> …`, `npx|bunx|pnpx [--yes] …`,
 * `npm run|exec`, `pnpm|yarn [run|exec|dlx] …`, `bun run|x`, `composer exec|run …` (y sus scripts),
 * `php [-d …] <script>`, `python -m <módulo>`, `node <script>`, `uv run`, `uvx`, `poetry run` y `pipx run`.
 *
 * `specbox.subagentes.ordenes` de .claude/settings.json y .claude/settings.local.json (se suman):
 * - `anadir`: «programa» o «programa subcomando» (`"artisan dusk"`), o `{ "patron": "make e2e", "clase": "e2e" }`
 *   con una de las cinco clases (por defecto, ci);
 * - `quitar`: el patrón de uno de serie (`"playwright test"`, `"sleep"`, `"@stryker-mutator/*"`; `"mutmut"`
 *   quita el programa y su instalación).
 *
 * Puro y sin estado; nunca lanza (una orden que no se entiende no se veta).
 *
 * Límites conocidos: lo que va dentro de `$(…)` o de comillas invertidas, un heredoc que se pasa a `bash`, un
 * runner escondido tras `make` o un script propio, un `sleep $N` (sin cifra no se sabe) y los bucles `for`.
 */

import { segments, sinRedirecciones } from './shell-segments.mjs';

export const MEDIDA = 'subagent_commands';
/** Las clases de orden que admite el tablero en `details.command_class`. */
export const CLASES = Object.freeze(['ci', 'mutacion', 'e2e', 'instalacion', 'espera']);

/** Las de serie. `tipo`: programa («programa» o «programa subcomando»), paquete (instalación) o espera. */
export const DE_SERIE = Object.freeze(
  [
    { tipo: 'programa', patron: 'ci-local.sh', clase: 'ci' },
    { tipo: 'programa', patron: 'ci:local', clase: 'ci' },
    { tipo: 'programa', patron: 'specbox recibo', clase: 'ci' },
    { tipo: 'programa', patron: 'infection', clase: 'mutacion' },
    { tipo: 'programa', patron: 'stryker', clase: 'mutacion' },
    { tipo: 'programa', patron: 'mutmut', clase: 'mutacion' },
    { tipo: 'programa', patron: 'specbox mutar', clase: 'mutacion' },
    { tipo: 'programa', patron: 'playwright test', clase: 'e2e' },
    { tipo: 'programa', patron: 'maestro test', clase: 'e2e' },
    { tipo: 'programa', patron: 'patrol test', clase: 'e2e' },
    { tipo: 'programa', patron: 'specbox e2e', clase: 'e2e' },
    { tipo: 'paquete', patron: '@stryker-mutator/*', clase: 'instalacion' },
    { tipo: 'paquete', patron: 'infection/infection', clase: 'instalacion' },
    { tipo: 'paquete', patron: 'mutmut', clase: 'instalacion' },
    { tipo: 'espera', patron: 'sleep', clase: 'espera' },
  ].map(Object.freeze),
);

const TIPO = /^[A-Za-z0-9_.:-]{1,64}$/;
const ASIGNACION = /^[A-Za-z_][A-Za-z0-9_]*=/;
/** Palabras del shell que abren o cierran un bloque: la orden de verdad va detrás. */
const BLOQUE = new Set(['while', 'until', 'for', 'select', 'do', 'done', 'if', 'then', 'else', 'elif', 'fi', 'case', 'esac', '!', '{', '}']);
const PROFUNDIDAD = 6;
const UMBRAL_SLEEP = 10;

// ── Configuración ──────────────────────────────────────────────────

const lista = (v) => (Array.isArray(v) ? v : []);
const normalizar = (p) => (typeof p === 'string' ? p.trim().toLowerCase().replace(/\s+/g, ' ') : '');
/** «vendor/bin/paratest -p» → «paratest -p»: el programa, por su nombre. */
const patronDePrograma = (p) => {
  const [prog, ...resto] = p.split(' ');
  return [base(prog), ...resto].join(' ');
};

/** `specbox.subagentes.ordenes` de cada settings, sumados: `{ anadir, quitar }`. */
export function ordenesDe(...settings) {
  const anadir = [];
  const quitar = [];
  for (const s of settings) {
    const o = s && typeof s === 'object' ? s.specbox?.subagentes?.ordenes : null;
    if (!o || typeof o !== 'object') continue;
    anadir.push(...lista(o.anadir), ...lista(o['añadir']));
    quitar.push(...lista(o.quitar));
  }
  return { anadir, quitar };
}

/** Las reglas: las de serie menos las de `quitar`, más las de `anadir`. */
export function reglasDe(config = {}) {
  const quitar = new Set(lista(config?.quitar).map((q) => normalizar(typeof q === 'string' ? q : q?.patron)).filter(Boolean));
  const reglas = DE_SERIE.filter((r) => !quitar.has(r.patron));
  for (const a of lista(config?.anadir)) {
    const patron = normalizar(typeof a === 'string' ? a : a?.patron);
    if (!patron) continue;
    const clase = CLASES.includes(a?.clase) ? a.clase : 'ci';
    reglas.push({ tipo: 'programa', patron: patronDePrograma(patron), clase });
  }
  return reglas;
}

/** Los `details` del evento del tablero: claves cerradas, sin texto de la orden. */
export function detallesDe({ agentType, clase } = {}) {
  const d = {};
  if (typeof agentType === 'string' && TIPO.test(agentType)) d.agent_type = agentType;
  if (CLASES.includes(clase)) d.command_class = clase;
  return d;
}

// ── Espera ─────────────────────────────────────────────────────────

const UNIDADES = { '': 1, s: 1, m: 60, h: 3600, d: 86_400 };

/** Los segundos de `sleep <args>`: suma cada argumento (10, 10s, 1m, 0.5h, 1d); `infinity` es infinito. */
export function segundosDeSleep(args = []) {
  let total = 0;
  for (const a of args) {
    const s = String(a).trim().toLowerCase();
    if (!s || s.startsWith('-')) continue;
    if (s === 'inf' || s === 'infinity') return Infinity;
    const m = /^(\d+(?:\.\d*)?|\.\d+)([smhd]?)$/.exec(s);
    if (m) total += Number(m[1]) * UNIDADES[m[2]];
  }
  return total;
}

// ── Clasificación ──────────────────────────────────────────────────

/**
 * La clase de la orden y el patrón que casó (`{ clase, programa }`), o null si se puede lanzar dentro de un
 * subagente. `config`: `{ anadir, quitar }` (ver `ordenesDe`).
 */
export function clasificar(orden, config = {}) {
  if (typeof orden !== 'string' || !orden.trim()) return null;
  try {
    return deTexto(orden, reglasDe(config), { bucle: false, nivel: 0 });
  } catch {
    return null;
  }
}

/** Una orden entera: cada llamada, con la pila de bucles abiertos (`while`/`until` cuentan para el sleep). */
function deTexto(texto, reglas, { bucle, nivel }) {
  if (nivel > PROFUNDIDAD || typeof texto !== 'string') return null;
  const pila = [];
  for (const palabras of segments(texto)) {
    let i = 0;
    while (i < palabras.length && BLOQUE.has(palabras[i])) {
      const w = palabras[i];
      if (w === 'while' || w === 'until') pila.push('espera');
      else if (w === 'for' || w === 'select') pila.push('bucle');
      else if (w === 'done') pila.pop();
      i += 1;
    }
    const r = dePalabras(palabras.slice(i), reglas, { bucle: bucle || pila.includes('espera'), nivel });
    if (r) return r;
  }
  return null;
}

/** Una llamada: se mira, y si es un envoltorio se mira lo que lleva dentro. */
function dePalabras(entrada, reglas, ctx) {
  let w = sinRedirecciones(entrada);
  for (let vuelta = 0; vuelta < 24; vuelta += 1) {
    while (w.length && (ASIGNACION.test(w[0]) || BLOQUE.has(w[0]))) w = w.slice(1);
    if (!w.length) return null;
    const r = instalacion(w, reglas) || porPatron(w, reglas) || espera(w, reglas, ctx);
    if (r) return r;
    const d = desenvolver(w);
    if (!d || d.fin) return null;
    if (d.texto !== undefined) return deTexto(d.texto, reglas, { bucle: ctx.bucle, nivel: ctx.nivel + 1 });
    w = d.palabras;
  }
  return null;
}

/** El nombre del programa: sin la ruta. */
function base(palabra) {
  return String(palabra || '').split('/').pop().toLowerCase();
}

/** El nombre y, si lo tiene, el nombre sin extensión (`specbox.mjs` → `specbox`, `infection.phar` → `infection`). */
function nombres(palabra) {
  const b = base(palabra);
  const sin = b.replace(/\.(m?js|cjs|ts|py|phar|php|sh)$/, '');
  return sin && sin !== b ? [b, sin] : [b];
}

/**
 * Los candidatos a subcomando: la primera palabra que no es una opción y, si va justo detrás de una opción
 * sin `=` (puede ser su valor: `maestro --device X test`), también la siguiente.
 */
function subcomandos(w) {
  const vistos = [];
  for (let i = 1; i < w.length && vistos.length < 2; i += 1) {
    const a = w[i];
    if (a === '--' || a.startsWith('-')) continue;
    vistos.push({ valor: a.toLowerCase(), trasOpcion: i > 1 && w[i - 1].startsWith('-') && !w[i - 1].includes('=') && w[i - 1] !== '--' });
  }
  if (!vistos.length) return [];
  return vistos[0].trasOpcion && vistos[1] ? [vistos[0].valor, vistos[1].valor] : [vistos[0].valor];
}

function porPatron(w, reglas) {
  const progs = nombres(w[0]);
  let subs = null;
  for (const r of reglas) {
    if (r.tipo !== 'programa') continue;
    const [prog, sub] = r.patron.split(' ');
    if (!progs.includes(prog)) continue;
    if (sub) {
      subs ??= subcomandos(w);
      if (!subs.includes(sub)) continue;
    }
    return { clase: r.clase, programa: r.patron };
  }
  return null;
}

/** Los argumentos de `programa` en una llamada, tras quitar los envoltorios (`npx -y x@1`, `pnpm dlx x`…), o null. */
export function argumentosDe(programa, palabras) {
  let w = palabras;
  for (let vuelta = 0; w?.length && vuelta < 24; vuelta += 1) {
    if (nombres(w[0]).includes(programa)) return w.slice(1);
    w = desenvolver(w)?.palabras;
  }
  return null;
}

function espera(w, reglas, ctx) {
  if (base(w[0]) !== 'sleep' || !reglas.some((r) => r.tipo === 'espera')) return null;
  return ctx.bucle || segundosDeSleep(w.slice(1)) >= UMBRAL_SLEEP ? { clase: 'espera', programa: 'sleep' } : null;
}

// ── Instalación de mutadores ───────────────────────────────────────

const INSTALAR = {
  npm: ['install', 'i', 'in', 'add', 'isntall'],
  pnpm: ['add', 'install', 'i'],
  yarn: ['add', 'install'],
  bun: ['add', 'a', 'install', 'i'],
  composer: ['require', 'req'],
  pip: ['install'],
  uv: ['add'],
  poetry: ['add'],
  pipx: ['install'],
};

/** El nombre de un paquete sin versión ni extras (`@x/y@1` → `@x/y`, `a/b:^1` → `a/b`, `m==2[x]` → `m`). */
function nombreDePaquete(a) {
  const s = String(a).trim().toLowerCase();
  const scoped = s.startsWith('@');
  const corte = s.slice(scoped ? 1 : 0).search(/[@=<>!~[;:\s,]/);
  return corte < 0 ? s : s.slice(0, corte + (scoped ? 1 : 0));
}

function casaPaquete(patron, nombre) {
  if (patron.endsWith('/*')) return nombre.startsWith(patron.slice(0, -1)) && nombre.length > patron.length - 1;
  return nombre === patron;
}

function instalacion(w, reglas) {
  const paquetes = reglas.filter((r) => r.tipo === 'paquete');
  if (!paquetes.length) return null;
  let gestor = base(w[0]);
  if (/^pip\d*(\.\d+)?$/.test(gestor)) gestor = 'pip';
  let verbos = INSTALAR[gestor];
  if (!verbos) return null;
  let i = primerArgumento(w, 1, VALOR[gestor]);
  let verbo = (w[i] || '').toLowerCase();
  if ((gestor === 'yarn' || gestor === 'composer') && verbo === 'global') {
    i = primerArgumento(w, i + 1, VALOR[gestor]);
    verbo = (w[i] || '').toLowerCase();
  }
  if (gestor === 'uv' && verbo === 'tool') {
    i = primerArgumento(w, i + 1, VALOR.uv);
    verbo = (w[i] || '').toLowerCase();
    verbos = ['install'];
  }
  if (!verbos.includes(verbo)) return null;
  for (const a of w.slice(i + 1)) {
    if (a.startsWith('-')) continue;
    const nombre = nombreDePaquete(a);
    for (const r of paquetes) if (casaPaquete(r.patron, nombre)) return { clase: 'instalacion', programa: r.patron };
  }
  return null;
}

// ── Envoltorios ────────────────────────────────────────────────────

/** Opciones que llevan su valor en la palabra siguiente, por programa. */
const VALOR = {
  npm: new Set(['--prefix', '-w', '--workspace', '-C']),
  pnpm: new Set(['-C', '--dir', '--filter', '-F', '--workspace-dir', '--reporter']),
  yarn: new Set(['--cwd']),
  bun: new Set(['--cwd', '-c', '--config']),
  composer: new Set(['-d', '--working-dir']),
  pip: new Set(['-r', '--requirement', '-c', '--constraint', '-i', '--index-url', '--extra-index-url', '-t', '--target']),
  uv: new Set(['--directory', '--project', '-p', '--python', '--with', '--from', '--package', '--extra', '--group', '--env-file', '--index', '--cache-dir']),
  poetry: new Set(['-C', '--directory', '-P', '--project']),
  pipx: new Set(['--spec', '--python']),
};
const SUDO_VALOR = new Set(['-u', '-g', '-C', '-D', '-h', '-p', '-r', '-t', '-T', '-U']);
const ENV_VALOR = new Set(['-u', '--unset', '-C', '--chdir', '-P']);
const TIMEOUT_VALOR = new Set(['-s', '--signal', '-k', '--kill-after']);
const DOCKER_GLOBAL_VALOR = new Set(['-c', '--context', '-H', '--host', '--config', '-l', '--log-level']);
const COMPOSE_GLOBAL_VALOR = new Set(['-f', '--file', '-p', '--project-name', '--project-directory', '--profile', '--env-file', '--ansi', '--parallel', '--progress']);
const DOCKER_VALOR = new Set([
  '-e', '--env', '--env-file', '-u', '--user', '-w', '--workdir', '--index', '-v', '--volume', '-p', '--publish', '--name',
  '--entrypoint', '-l', '--label', '--network', '--net', '--mount', '--platform', '-m', '--memory', '--cpus', '--add-host',
  '-h', '--hostname', '--pull', '--device', '--dns', '--expose', '--gpus', '--ipc', '--link', '--log-driver', '--log-opt',
  '--restart', '--shm-size', '--stop-signal', '--tmpfs', '--ulimit', '--cap-add', '--cap-drop', '--security-opt', '--detach-keys',
]);
const NODE_VALOR = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '--conditions', '-C', '--env-file', '--input-type']);
const NODE_FIN = new Set(['-e', '--eval', '-p', '--print', '-i', '--interactive', '-c', '--check', '--test', '-v', '--version', '-h', '--help']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish']);

/** El índice del primer argumento tras las opciones (las de `conValor` se saltan con su valor; `--` cierra). */
function primerArgumento(w, desde, conValor = new Set()) {
  let i = desde;
  while (i < w.length) {
    const a = w[i];
    if (a === '--') return i + 1;
    if (!a.startsWith('-') || a === '-') return i;
    i += conValor.has(a) ? 2 : 1;
  }
  return i;
}

const desde = (w, i) => (i < w.length ? { palabras: w.slice(i) } : { fin: true });

/**
 * Lo que lleva dentro un envoltorio: `{ palabras }` (la orden de dentro), `{ texto }` (una orden entera que se
 * vuelve a trocear), `{ fin: true }` (no lleva orden: código de otro lenguaje, un servidor…) o null (no es un
 * envoltorio: la llamada ya se miró tal cual).
 */
function desenvolver(w) {
  const prog = base(w[0]);
  if (SHELLS.has(prog)) return shell(w);
  if (/^python(\d+(\.\d+)?)?$/.test(prog) || prog === 'py' || prog === 'pypy3') return python(w);
  switch (prog) {
    case 'sudo':
      return desde(w, primerArgumento(w, 1, SUDO_VALOR));
    case 'env':
      return env(w);
    case 'timeout':
    case 'gtimeout':
      return desde(w, primerArgumento(w, 1, TIMEOUT_VALOR) + 1); // tras la duración
    case 'nohup':
    case 'builtin':
      return desde(w, 1);
    case 'time':
      return desde(w, primerArgumento(w, 1));
    case 'nice':
      return desde(w, primerArgumento(w, 1, new Set(['-n', '--adjustment'])));
    case 'exec':
      return desde(w, primerArgumento(w, 1, new Set(['-a'])));
    case 'command':
      return w.some((a) => a === '-v' || a === '-V') ? { fin: true } : desde(w, primerArgumento(w, 1));
    case 'eval':
      return { texto: w.slice(1).join(' ') };
    case 'docker':
    case 'podman':
    case 'docker-compose':
    case 'podman-compose':
      return docker(w);
    case 'npx':
    case 'bunx':
    case 'pnpx':
      return npx(w, 1);
    case 'npm':
      return npm(w);
    case 'pnpm':
    case 'yarn':
      return pnpm(w);
    case 'bun':
      return bun(w);
    case 'composer':
      return composer(w);
    case 'php':
      return php(w);
    case 'node':
      return node(w);
    case 'uv':
      return uv(w);
    case 'uvx':
      return npx(w, 1, VALOR.uv);
    case 'poetry':
    case 'pipx': {
      const i = primerArgumento(w, 1, VALOR[prog]);
      return w[i] === 'run' ? desde(w, primerArgumento(w, i + 1, VALOR[prog])) : null;
    }
    default:
      return null;
  }
}

/**
 * `bash -c '<orden>'` (la orden se trocea) o `bash <script> …` (el script es el programa). `bash -n <script>`
 * solo comprueba la sintaxis (es lint) y `bash -s` lee la orden de la entrada: ninguno lanza el script.
 */
function shell(w) {
  let i = 1;
  let conC = false;
  let conS = false;
  let conN = false;
  while (i < w.length) {
    const a = w[i];
    if (['-o', '+o', '-O', '+O', '--rcfile', '--init-file'].includes(a)) {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (/^-[A-Za-z]+$/.test(a)) {
      if (a.includes('c')) conC = true;
      if (a.includes('s')) conS = true;
      if (a.includes('n')) conN = true;
      i += 1;
      continue;
    }
    if (a.startsWith('--') || /^\+[A-Za-z]+$/.test(a)) {
      i += 1;
      continue;
    }
    break;
  }
  if (i >= w.length || ((conS || conN) && !conC)) return { fin: true };
  return conC ? { texto: w[i] } : { palabras: w.slice(i) };
}

function env(w) {
  let i = 1;
  while (i < w.length) {
    const a = w[i];
    if (a === '-S' || a === '--split-string') return { texto: w.slice(i + 1).join(' ') };
    if (a.startsWith('--split-string=')) return { texto: [a.slice('--split-string='.length), ...w.slice(i + 1)].join(' ') };
    if (ENV_VALOR.has(a)) {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (a.startsWith('-') || ASIGNACION.test(a)) {
      i += 1;
      continue;
    }
    break;
  }
  while (i < w.length && ASIGNACION.test(w[i])) i += 1;
  return desde(w, i);
}

/** `docker compose exec|run [opciones] <servicio> …`, `docker exec|run [opciones] <contenedor|imagen> …`. */
function docker(w) {
  let i = 1;
  let compose = base(w[0]).endsWith('-compose');
  if (!compose) {
    i = primerArgumento(w, 1, DOCKER_GLOBAL_VALOR);
    if (w[i] === 'compose') {
      compose = true;
      i += 1;
    } else if (w[i] === 'container') {
      i += 1;
    }
  }
  if (compose) i = primerArgumento(w, i, COMPOSE_GLOBAL_VALOR);
  if (w[i] !== 'exec' && w[i] !== 'run') return null;
  i = primerArgumento(w, i + 1, DOCKER_VALOR);
  return desde(w, i + 1); // tras el servicio, el contenedor o la imagen
}

/** El binario de un paquete de npx (`@stryker-mutator/core` → stryker, `playwright@1.48` → playwright). */
function binDePaquete(p) {
  let n = String(p);
  const scoped = n.startsWith('@');
  const at = n.indexOf('@', scoped ? 1 : 0);
  if (at > 0) n = n.slice(0, at);
  const bajo = n.toLowerCase();
  if (bajo.startsWith('@stryker-mutator/')) return 'stryker';
  if (bajo === '@playwright/test') return 'playwright';
  return scoped && n.includes('/') ? n.slice(n.indexOf('/') + 1) : n;
}

/** `npx [--yes] [-p paquete] <bin> …` (y `npm exec`, `pnpm dlx`, `bunx`, `uvx`); `-c '<orden>'` se trocea. */
function npx(w, desdeI, conValor = new Set(['-p', '--package'])) {
  let i = desdeI;
  while (i < w.length) {
    const a = w[i];
    if (a === '-c' || a === '--call') return { texto: w[i + 1] ?? '' };
    if (conValor.has(a)) {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (a.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }
  if (i >= w.length) return { fin: true };
  return { palabras: [binDePaquete(w[i]), ...w.slice(i + 1)] };
}

function npm(w) {
  const i = primerArgumento(w, 1, VALOR.npm);
  const sub = (w[i] || '').toLowerCase();
  if (['run', 'run-script', 'rum', 'urn', 'rr'].includes(sub)) return desde(w, primerArgumento(w, i + 1, VALOR.npm));
  if (sub === 'exec' || sub === 'x') return npx(w, i + 1);
  return null;
}

/** `pnpm|yarn [run] <script>`, `pnpm|yarn exec <bin>`, `pnpm|yarn dlx <paquete>` o `pnpm|yarn <bin>`. */
function pnpm(w) {
  const valor = VALOR[base(w[0])];
  const i = primerArgumento(w, 1, valor);
  const sub = (w[i] || '').toLowerCase();
  if (!sub) return { fin: true };
  if (sub === 'run' || sub === 'run-script' || sub === 'exec') return desde(w, primerArgumento(w, i + 1, valor));
  if (sub === 'dlx') return npx(w, i + 1);
  // Un script o un binario del proyecto (`pnpm ci:local`, `pnpm playwright test`); la instalación ya se miró.
  return desde(w, i);
}

function bun(w) {
  const i = primerArgumento(w, 1, VALOR.bun);
  const sub = (w[i] || '').toLowerCase();
  if (sub === 'run') return desde(w, primerArgumento(w, i + 1, VALOR.bun));
  if (sub === 'x') return npx(w, i + 1);
  return null;
}

/** `composer exec <bin>`, `composer run[-script] <script>` o `composer <script>`. */
function composer(w) {
  const i = primerArgumento(w, 1, VALOR.composer);
  const sub = (w[i] || '').toLowerCase();
  if (!sub) return { fin: true };
  if (sub === 'exec' || sub === 'run' || sub === 'run-script') return desde(w, primerArgumento(w, i + 1, VALOR.composer));
  return desde(w, i);
}

/** `php [-d x=y] <script> …` (`vendor/bin/infection`, `infection.phar`, `artisan`); `-r '<código>'` no es una orden. */
function php(w) {
  let i = 1;
  while (i < w.length) {
    const a = w[i];
    if (['-r', '-a', '-l', '-i', '-v', '-m', '-h', '-S', '-B', '-R', '-F', '-E'].includes(a)) return { fin: true };
    if (a === '-f') return desde(w, i + 1);
    if (['-d', '-c', '-z', '-t'].includes(a)) {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (a.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }
  return desde(w, i);
}

/** `python -m <módulo> …` o `python <script> …`; `-c '<código>'` no es una orden. */
function python(w) {
  let i = 1;
  while (i < w.length) {
    const a = w[i];
    if (a === '-c') return { fin: true };
    if (a === '-m') return desde(w, i + 1);
    if (/^-m[\w.]+$/.test(a)) return { palabras: [a.slice(2), ...w.slice(i + 1)] };
    if (a === '-W' || a === '-X') {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (a.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }
  return desde(w, i);
}

/** `node <script> …` (`node node_modules/.bin/playwright test`); `-e`, `--check` o `--test` no lanzan un script. */
function node(w) {
  let i = 1;
  while (i < w.length) {
    const a = w[i];
    if (NODE_FIN.has(a)) return { fin: true };
    if (NODE_VALOR.has(a)) {
      i += 2;
      continue;
    }
    if (a === '--') {
      i += 1;
      break;
    }
    if (a.startsWith('-')) {
      i += 1;
      continue;
    }
    break;
  }
  return desde(w, i);
}

/** `uv run <orden>`, `uv tool run <herramienta>` o `uv pip <…>` (que se mira como pip). */
function uv(w) {
  const i = primerArgumento(w, 1, VALOR.uv);
  const sub = w[i];
  if (sub === 'run') return desde(w, primerArgumento(w, i + 1, VALOR.uv));
  if (sub === 'tool' && w[i + 1] === 'run') return npx(w, i + 2, VALOR.uv);
  if (sub === 'pip') return { palabras: ['pip', ...w.slice(i + 1)] };
  return null;
}
