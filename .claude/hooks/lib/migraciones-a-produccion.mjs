/**
 * lib/migraciones-a-produccion.mjs — qué orden lleva una migración a producción sin ensayo (US-165 · UC-16503).
 *
 * Lo usa migration-guard.mjs. Un proyecto que declara su entorno local en `.claude/entorno-local.json`:
 *
 *   { "ensayar": "<orden que ensaya una migración>",
 *     "aplicar": "<orden que la aplica en producción con su recibo>",
 *     "destinos": ["<alias de ssh, host o ref de producción>", …] }
 *
 * solo aplica migraciones con su orden `aplicar`. Cuenta como otra vía, en un tramo de la orden que va a uno de sus
 * destinos y no es de solo lectura (`default_transaction_read_only=on`):
 *   - un fichero `.sql` enviado a `psql` (`-f`, `--file`, `<`, `\i` dentro de `-c`, o una etapa anterior de la
 *     tubería, como `cat x.sql | ssh … psql`), esté o no en `migrations/`;
 *   - un cambio de estructura por `-c` (una sentencia que empieza por CREATE, ALTER, DROP, GRANT o REVOKE, también
 *     detrás de otras, o uno dentro de un DO). Los datos por `-c` pasan.
 * Además, `supabase db push` y `supabase migration up` contra la base remota, y `apply_migration` del MCP de Supabase.
 *
 * Un tramo es lo que separan `;`, `&&`, `||`, `&` y los saltos de línea; una tubería es un solo tramo. Lo que va entre
 * comillas (la orden remota de `ssh`, la de `bash -c`) se vuelve a partir. El cuerpo de un heredoc no se mira: la
 * decisión de Jesús (2026-12-13) habla de ficheros `.sql` y de `-c`. El texto que solo escriben `echo` y `printf` no
 * es una orden, salvo que después lo ejecute otra (`echo … | bash`).
 *
 * Todo es puro salvo `leerEntornoLocal`, que lee la declaración. Nada aquí lleva un destino real: el engine es público.
 */

import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const DECLARACION = join('.claude', 'entorno-local.json');

// ── La declaración ────────────────────────────────────────────────────────────────────────────────────────

/** Por qué una declaración no vale, o '' si vale. */
function motivoDeRota(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'no es un objeto JSON';
  for (const clave of ['ensayar', 'aplicar']) {
    if (typeof d[clave] !== 'string' || !d[clave].trim()) return `falta «${clave}» (la orden, como texto)`;
  }
  if (!Array.isArray(d.destinos) || d.destinos.length === 0) return 'falta «destinos» (una lista con los de producción)';
  if (d.destinos.some((x) => typeof x !== 'string' || !x.trim() || /\s/.test(x))) return '«destinos» lleva algo que no es un nombre';
  return '';
}

/**
 * La declaración de la primera carpeta de `raices` que la tiene: { estado: 'ok', raiz, ruta, declaracion },
 * { estado: 'rota', raiz, ruta, motivo } o { estado: 'sin' }. Nunca lanza.
 */
export function leerEntornoLocal(raices) {
  for (const raiz of [...new Set(raices.filter(Boolean))]) {
    const ruta = join(raiz, DECLARACION);
    if (!existsSync(ruta)) continue;
    let declaracion;
    try {
      declaracion = JSON.parse(readFileSync(ruta, 'utf8'));
    } catch {
      return { estado: 'rota', raiz, ruta, motivo: 'no es JSON válido' };
    }
    const motivo = motivoDeRota(declaracion);
    if (motivo) return { estado: 'rota', raiz, ruta, motivo };
    return { estado: 'ok', raiz, ruta, declaracion };
  }
  return { estado: 'sin' };
}

// ── La orden partida en tramos ────────────────────────────────────────────────────────────────────────────

/**
 * La orden en tramos: [{ etapas: [[palabras]], heredocs: [cuerpo], subst: [orden], deGrupo }]. `deGrupo` es true si le
 * llega una tubería de otro tramo (`( … ) | bash`, `… | ( bash )`). Las palabras llevan las comillas
 * resueltas (en las dobles, `\` solo escapa `$`, `` ` ``, `"`, `\` y el salto de línea, como en bash). `$(…)` y las
 * comillas invertidas quedan dentro de su palabra y, además, su orden va en `subst` para juzgarla aparte. `<` es una
 * palabra suelta (`<x.sql` da `<` y `x.sql`), `2>&1` o `&>` no separan, y un `#` al empezar una palabra abre un
 * comentario hasta el final de la línea.
 */
export function tramos(texto) {
  const salida = [];
  let palabras = [];
  let etapas = [];
  let heredocs = [];
  let subst = [];
  let pendientes = [];
  let deGrupo = false;
  let abierta = false; // tras un `|` que aún no tiene su orden
  let cur = '';
  let hay = false;
  const finPalabra = () => {
    if (hay) palabras.push(cur);
    cur = '';
    hay = false;
  };
  const finEtapa = () => {
    finPalabra();
    if (palabras.length) {
      etapas.push(palabras);
      abierta = false;
    }
    palabras = [];
  };
  const finTramo = () => {
    finEtapa();
    if (etapas.length || heredocs.length || subst.length) {
      salida.push({ etapas, heredocs, subst, deGrupo });
      deGrupo = false;
    }
    if (abierta) deGrupo = true; // `… | ( … )`: lo que sigue recibe la tubería
    abierta = false;
    etapas = [];
    heredocs = [];
    subst = [];
  };
  /** `$(…)` desde `i` (en el `$`): el índice tras su `)`. Su orden va a `subst`. */
  const saltarSubst = (i) => {
    let prof = 0;
    for (let j = i + 1; j < texto.length; j += 1) {
      if (texto[j] === '(') prof += 1;
      else if (texto[j] === ')' && --prof === 0) {
        subst.push(texto.slice(i + 2, j));
        return j + 1;
      }
    }
    subst.push(texto.slice(i + 2));
    return texto.length;
  };
  /** Comillas invertidas desde `i`: el índice tras la que cierra. Su orden va a `subst`. */
  const saltarInvertidas = (i) => {
    let j = i + 1;
    while (j < texto.length && texto[j] !== '`') j += texto[j] === '\\' ? 2 : 1;
    subst.push(texto.slice(i + 1, Math.min(j, texto.length)));
    return Math.min(j + 1, texto.length);
  };
  for (let i = 0; i < texto.length; ) {
    const c = texto[i];
    const sig = texto[i + 1];
    if (c === "'") {
      const j = texto.indexOf("'", i + 1);
      cur += texto.slice(i + 1, j < 0 ? texto.length : j);
      hay = true;
      i = j < 0 ? texto.length : j + 1;
    } else if (c === '"') {
      let j = i + 1;
      while (j < texto.length && texto[j] !== '"') {
        if (texto[j] === '\\' && j + 1 < texto.length) {
          const n = texto[j + 1];
          if ('$`"\\'.includes(n)) cur += n;
          else if (n !== '\n') cur += `\\${n}`;
          j += 2;
          continue;
        }
        if (texto[j] === '$' && texto[j + 1] === '(') {
          const k = saltarSubst(j);
          cur += texto.slice(j, k);
          j = k;
          continue;
        }
        if (texto[j] === '`') {
          const k = saltarInvertidas(j);
          cur += texto.slice(j, k);
          j = k;
          continue;
        }
        cur += texto[j];
        j += 1;
      }
      hay = true;
      i = j + 1;
    } else if (c === '`') {
      const k = saltarInvertidas(i);
      cur += texto.slice(i, k);
      hay = true;
      i = k;
    } else if (c === '#' && !hay) {
      // Un comentario: hasta el final de la línea, sin el salto.
      const e = texto.indexOf('\n', i);
      i = e < 0 ? texto.length : e;
    } else if (c === '\\' && i + 1 < texto.length) {
      if (sig !== '\n') {
        cur += sig;
        hay = true;
      }
      i += 2;
    } else if (c === '$' && sig === '(') {
      const k = saltarSubst(i);
      cur += texto.slice(i, k);
      hay = true;
      i = k;
    } else if (c === '<' && sig === '<' && texto[i + 2] !== '<') {
      finPalabra();
      let j = i + 2;
      if (texto[j] === '-') j += 1;
      while (texto[j] === ' ' || texto[j] === '\t') j += 1;
      let delim = '';
      if (texto[j] === "'" || texto[j] === '"') {
        const q = texto[j];
        const k = texto.indexOf(q, j + 1);
        delim = texto.slice(j + 1, k < 0 ? texto.length : k);
        j = k < 0 ? texto.length : k + 1;
      } else {
        while (j < texto.length && /[^\s;&|<>()]/.test(texto[j])) delim += texto[j++];
      }
      pendientes.push(delim);
      i = j;
    } else if (c === '<' && sig === '<') {
      // here-string `<<<`: su texto es la palabra siguiente.
      finPalabra();
      palabras.push('<<<');
      i += 3;
    } else if (c === '<') {
      finPalabra();
      palabras.push('<');
      i += 1;
    } else if (c === '\n') {
      if (pendientes.length) {
        let j = i + 1;
        for (const delim of pendientes) {
          let cuerpo = '';
          while (j < texto.length) {
            const e = texto.indexOf('\n', j);
            const linea = texto.slice(j, e < 0 ? texto.length : e);
            j = e < 0 ? texto.length : e + 1;
            if (linea.trim() === delim) break;
            cuerpo += `${linea}\n`;
          }
          heredocs.push(cuerpo);
        }
        pendientes = [];
        finTramo();
        i = j;
      } else {
        // Detrás de un `|`, el salto de línea no separa: la tubería sigue en la línea siguiente.
        if (!abierta || hay || palabras.length) finTramo();
        i += 1;
      }
    } else if ((c === '&' && sig === '&') || (c === '|' && sig === '|')) {
      finTramo();
      i += 2;
    } else if (c === '&' && (sig === '>' || /[<>]$/.test(cur))) {
      cur += c;
      hay = true;
      i += 1;
    } else if (c === '|') {
      finEtapa();
      if (!etapas.length) deGrupo = true;
      abierta = true;
      i += sig === '&' ? 2 : 1;
    } else if (c === ';' || c === '&' || c === '(' || c === ')') {
      finTramo();
      i += 1;
    } else if (/\s/.test(c)) {
      finPalabra();
      i += 1;
    } else {
      cur += c;
      hay = true;
      i += 1;
    }
  }
  finTramo();
  return salida;
}

/** Programas cuyos argumentos entre comillas son otra orden: la remota de ssh, la de `bash -c`, la de `docker exec`. */
const EJECUTAN = new Set([
  'ssh', 'bash', 'sh', 'zsh', 'dash', 'eval', 'su', 'sudo', 'docker', 'podman', 'kubectl', 'env', 'nohup', 'time',
  'timeout', 'xargs', 'exec', 'command', 'nice',
]);

/** Palabras de bash que van delante de una orden sin ser su programa (`if ssh …`, `do psql …`, `! ssh …`). */
const RESERVADAS = new Set(['if', 'then', 'elif', 'else', 'do', 'while', 'until', '!', '{', '}', 'fi', 'done']);
const esVariable = (x) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(x);

/** El programa de una etapa: la primera palabra que no es una variable (`PGOPTIONS=… psql`) ni una reservada. */
function programa(palabras) {
  const p = palabras.find((x) => !esVariable(x) && !RESERVADAS.has(x)) ?? '';
  return basename(p);
}

/** Los tramos que van dentro de las comillas de una etapa que ejecuta otra orden; ninguno en las demás. */
function anidados(palabras) {
  if (!EJECUTAN.has(programa(palabras))) return [];
  return palabras.slice(1).filter((p) => /\s/.test(p)).flatMap((p) => tramos(p));
}

/** Programas que escriben, guardan o filtran texto sin ejecutarlo (UC-12926). Cualquier otro cuenta como que lo ejecuta. */
const SOLO_TEXTO = new Set([
  'echo', 'printf', 'tee', 'cat', 'grep', 'sed', 'awk', 'head', 'tail', 'sort', 'uniq', 'wc', 'tr', 'cut', 'nl', 'fold',
  'column', 'less', 'more', 'jq', 'pbcopy',
]);
/** Lo que cierra un bloque: la tubería que va detrás recibe lo que escribe el bloque entero. */
const CIERRAN = new Set(['done', '}', 'fi', 'esac']);

/**
 * Si otra orden puede ejecutar lo que escribe la etapa `k` del tramo `i`: una etapa posterior de su tubería, la tubería
 * que sale de su bucle o de su grupo (`for …; do echo …; done | bash`), un `bash <(echo …)` o un `echo … > >(bash)`.
 * Ante la duda, sí: la orden se juzga como si se fuera a ejecutar.
 */
function seEjecuta(lista, i, k) {
  const recibe = (t, desde) => t.etapas.some((e, n) => n >= desde && !SOLO_TEXTO.has(programa(e)));
  return recibe(lista[i], k + 1)
    || lista.slice(i + 1).some((t) => (t.deGrupo ? recibe(t, 0) : CIERRAN.has(t.etapas[0]?.[0]) && recibe(t, 1)))
    || lista.some((t) => ['<', '>'].includes(t.etapas.at(-1)?.at(-1)));
}

/**
 * Las palabras de cada etapa del tramo `i`, con las de dentro de sus comillas detrás si la etapa ejecuta otra orden. El
 * texto de `git commit -m "… psql -f x.sql"` no se parte: no es una orden. De una etapa que solo escribe texto (`echo`,
 * `grep`) y que nadie ejecuta quedan sus palabras menos `psql` y `supabase`: no llama a ninguno, pero puede dar el
 * destino a otra (`echo <host> | xargs … psql`). `ejecutada`: si lo que escribe el tramo lo ejecuta una orden de fuera.
 */
function expandir(lista, i, ejecutada, prof = 0) {
  return lista[i].etapas.map((palabras, k) => {
    const fuera = ejecutada || seEjecuta(lista, i, k);
    if (SOLO_TEXTO.has(programa(palabras)) && !fuera) return palabras.filter((p) => !['psql', 'supabase'].includes(basename(p)));
    if (prof >= 4) return palabras;
    const dentro = anidados(palabras);
    return [...palabras, ...dentro.flatMap((_, n) => expandir(dentro, n, fuera, prof + 1).flat())];
  });
}

/** Las opciones cortas de psql sin valor, y las que se quedan con lo que llevan pegado o con la palabra siguiente. */
const CORTAS_SIN_VALOR = 'aAbeEHlnNqsStVwWxXz01?';
const CORTAS_CON_VALOR = 'cdfFhLopPRTUv';

/** Las palabras, con las opciones cortas de psql separadas: `-hHOST` es `-h HOST`; `-Atc SQL`, `-A -t -c SQL`. */
function separarCortas(palabras) {
  const desde = palabras.findIndex(esPsql);
  if (desde < 0) return palabras;
  const out = palabras.slice(0, desde + 1);
  for (let i = desde + 1; i < palabras.length; i += 1) {
    const p = palabras[i];
    const corta = /^-[^-]/.test(p);
    let k = 1;
    while (corta && k < p.length && CORTAS_SIN_VALOR.includes(p[k])) k += 1;
    if (!corta || k >= p.length || !CORTAS_CON_VALOR.includes(p[k])) {
      out.push(p);
      continue;
    }
    for (const o of p.slice(1, k + 1)) out.push(`-${o}`);
    // Su valor entra tal cual: el SQL de un `-c` puede empezar por un guion.
    if (k + 1 < p.length) out.push(p.slice(k + 1));
    else if (i + 1 < palabras.length) out.push(palabras[(i += 1)]);
  }
  return out;
}

// ── El juicio ─────────────────────────────────────────────────────────────────────────────────────────────

const SOLO_LECTURA = /default_transaction_read_only\s*=\s*['"]?(on|true|yes|1)\b/i;
const HOST_LOCAL = /^(127\.0\.0\.1|localhost|::1|0\.0\.0\.0)$/i;

/**
 * Si el valor de `--db-url` o `--remote` lleva a esta máquina (UC-16506). Solo cuentan los hosts: el de la URL y los
 * `host`/`hostaddr` de sus parámetros, que libpq usa también; «localhost» en el usuario, la contraseña u otro parámetro
 * no cuenta. Sin esquema vale un host suelto, con su puerto y su base. Lo que no se entiende, o una URL sin host (iría
 * a PGHOST), cuenta como remoto: el lado seguro.
 */
function apuntaALocal(valor) {
  const v = String(valor ?? '').trim().replace(/^(['"])(.*)\1$/, '$2');
  const local = (h) => HOST_LOCAL.test(h.trim().replace(/^\[(.*)\]$/, '$1'));
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) {
    const suelto = /^(\[[^\]]*\]|[^:/?#@[\]]+)(:\d+)?(\/[^?#]*)?$/.exec(v);
    return Boolean(suelto) && local(suelto[1]);
  }
  let url;
  try {
    url = new URL(v);
  } catch {
    return false;
  }
  const hosts = [url.hostname, ...url.searchParams.getAll('host'), ...url.searchParams.getAll('hostaddr')]
    .flatMap((h) => h.split(','))
    .map((h) => h.trim())
    .filter(Boolean);
  return hosts.length > 0 && hosts.every(local);
}
const OBJETOS = [
  'table', 'schema', 'index', 'unique', 'function', 'procedure', 'view', 'materialized', 'policy', 'trigger', 'type',
  'extension', 'role', 'sequence', 'publication', 'subscription', 'event', 'domain', 'rule', 'aggregate', 'operator',
  'database', 'user', 'collation', 'server', 'foreign', 'cast', 'statistics', 'tablespace', 'language', 'default',
  'owned', 'temp', 'temporary', 'unlogged', 'or',
].join('|');
const ESTRUCTURA = [
  new RegExp(`\\b(create|alter|drop)\\s+(${OBJETOS})\\b`, 'i'),
  /\b(grant|revoke)\s+(all|select|insert|update|delete|truncate|references|trigger|usage|execute|create|connect|temporary|temp|maintain|set)\b/i,
  /\bgrant\s+[\w"]+\s+to\b/i,
  /\brevoke\s+[\w"]+\s+from\b/i,
];
/** Una sentencia que empieza así cambia la estructura o los permisos, sea cual sea el objeto (UC-12926). */
const SENTENCIA_DE_ESTRUCTURA = /^\s*(create|alter|drop|grant|revoke)\b(\s+\w+)?/i;

const esPsql = (p) => !/\s/.test(p) && basename(p) === 'psql';
const esSql = (p) => /\.sql$/i.test(p) && p.length > 4;
/** Un fichero que no se ve en la orden: una variable (`"$f"`, `$MIG`) o un glob (`2099*`). Con psql, cuenta. */
const esFicheroOculto = (p) => p !== '-' && /[$*?[]/.test(p) && !/\s/.test(p);
const esMigracion = (p) => esSql(p) || esFicheroOculto(p);

/**
 * La solo lectura de una etapa que lleva psql: `default_transaction_read_only=on` en un `PGOPTIONS=` delante de psql,
 * o en el `-e`/`--env` de su `docker exec`. Una marca fuera de esa etapa (antes de `ssh`, que no la reenvía, o en un
 * comentario) no cuenta.
 */
function soloLecturaEn(palabras) {
  const i = palabras.findIndex(esPsql);
  const antes = palabras.slice(0, i < 0 ? palabras.length : i);
  return antes.some((p, k) => SOLO_LECTURA.test(p) && (/^PGOPTIONS=/.test(p) || /^--env=PGOPTIONS=/.test(p) || (['-e', '--env'].includes(antes[k - 1]) && /^PGOPTIONS=/.test(p))));
}

/** Las etapas que llevan psql directamente: la propia, o las de dentro de sus comillas (ssh, bash -c, docker exec). */
function etapasDePsql(palabras, prof = 0) {
  if (palabras.some(esPsql)) return [palabras];
  if (prof >= 4) return [];
  return anidados(palabras).flatMap((t) => t.etapas.flatMap((e) => etapasDePsql(e, prof + 1)));
}

/**
 * El SQL sin textos entre comillas simples ni comentarios: «drop table» dentro de un texto no es estructura. Los
 * bloques `$$ … $$` se quedan: un `DO $$ … CREATE TABLE … $$` cambia la estructura.
 */
function sinLiterales(sql) {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''");
}

/**
 * El primer destino declarado que aparece en el tramo, como nombre o host completo y sin mirar mayúsculas: ni otro host
 * que empieza igual (`<destino>.test`) ni un subdominio suyo. Un destino sin puntos puede ser la ref de un proyecto de
 * Supabase, que va dentro de su host (`db.<ref>.supabase.co`) y de su usuario (`postgres.<ref>`): ahí sí cuenta.
 */
function destinoDe(palabras, destinos) {
  for (const d of destinos) {
    const conPuntos = d.includes('.');
    const antes = conPuntos ? '(^|[^a-z0-9_.-])' : '(^|[^a-z0-9_-])';
    const sigue = conPuntos ? '\\.[a-z0-9_-]' : '\\.(?!([a-z0-9-]+\\.)*supabase\\.)[a-z0-9_-]';
    const re = new RegExp(`${antes}${d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9_-]|${sigue})`, 'i');
    if (palabras.some((p) => re.test(p))) return d;
  }
  return '';
}

/** Los argumentos de `-c` / `--command` de unas palabras. */
function argumentosC(palabras) {
  const out = [];
  palabras.forEach((p, i) => {
    if ((p === '-c' || p === '--command') && i + 1 < palabras.length) out.push(palabras[i + 1]);
    else if (p.startsWith('--command=')) out.push(p.slice('--command='.length));
  });
  return out;
}

/** El fichero .sql que la etapa de psql recibe por -f, --file, < o \i, o ''. */
function sqlDeLaEtapa(palabras) {
  for (let i = 0; i < palabras.length; i += 1) {
    const p = palabras[i];
    const sigue = palabras[i + 1] ?? '';
    if ((p === '-f' || p === '--file' || p === '<') && esMigracion(sigue)) return sigue;
    if (p.startsWith('--file=') && esMigracion(p.slice(7))) return p.slice(7);
    if (/^\d?<./.test(p) && p.indexOf('<') >= 0 && !p.startsWith('<<') && esMigracion(p.slice(p.indexOf('<') + 1))) return p.slice(p.indexOf('<') + 1);
  }
  for (const c of argumentosC(palabras)) {
    const m = c.match(/\\(?:ir?|include(?:_relative)?)\s+['"]?([^\s'"]+\.sql)\b/i);
    if (m) return m[1];
  }
  return '';
}

/** La palabra clave del primer cambio de estructura de los -c de la etapa, o ''. */
function estructuraPorC(palabras) {
  for (const c of argumentosC(palabras)) {
    const limpio = sinLiterales(c);
    for (const re of ESTRUCTURA) {
      const m = limpio.match(re);
      if (m) return m[0].replace(/\s+/g, ' ').toUpperCase();
    }
    for (const sentencia of limpio.split(';')) {
      const m = sentencia.match(SENTENCIA_DE_ESTRUCTURA);
      if (m) return m[0].trim().replace(/\s+/g, ' ').toUpperCase();
    }
  }
  return '';
}

/** El programa y los argumentos de una orden declarada («infra/local/specbox-local aplicar»). */
function ordenDeclarada(texto) {
  return tramos(texto)[0]?.etapas[0] ?? [];
}

const norm = (p) => p.replace(/^(\.{1,2}\/)+/, '');
const ENVOLTORIOS = new Set(['bash', 'sh', 'zsh', 'env', 'time', 'nohup', 'exec', 'command']);

/** Si el tramo es la orden `aplicar` declarada (con variables, bash o env delante, y desde cualquier carpeta). */
function esAplicar(tramo, declaracion) {
  // Con una sustitución dentro (`aplicar "$(…)"`), lo de dentro corre antes: no es la orden aplicar sola.
  if (tramo.etapas.length !== 1 || tramo.subst.length) return false;
  const [programa, ...args] = ordenDeclarada(declaracion.aplicar);
  if (!programa) return false;
  const palabras = tramo.etapas[0];
  let i = 0;
  while (i < palabras.length && (esVariable(palabras[i]) || RESERVADAS.has(palabras[i]) || ENVOLTORIOS.has(palabras[i]) || (i > 0 && ENVOLTORIOS.has(palabras[i - 1]) && palabras[i].startsWith('-')))) i += 1;
  const p = palabras[i] ?? '';
  if (!(norm(p) === norm(programa) || p.endsWith(`/${norm(programa)}`))) return false;
  return args.every((a, k) => palabras[i + 1 + k] === a);
}

/** `supabase db push` / `migration up` contra la base remota en esas palabras: el subcomando, o ''. */
function supabaseRemoto(palabras, destinos) {
  const i = palabras.findIndex((p) => basename(p) === 'supabase');
  if (i < 0) return '';
  const resto = palabras.slice(i + 1);
  let sub = '';
  for (let k = 0; k + 1 < resto.length; k += 1) {
    if (resto[k] === 'db' && resto[k + 1] === 'push') sub = 'db push';
    else if (resto[k] === 'migration' && resto[k + 1] === 'up') sub = 'migration up';
    if (sub) break;
  }
  if (!sub) return '';
  const valor = (flag) => {
    const k = resto.findIndex((p) => p === flag || p.startsWith(`${flag}=`));
    if (k < 0) return null;
    return resto[k].includes('=') ? resto[k].slice(flag.length + 1) : (resto[k + 1] && !resto[k + 1].startsWith('-') ? resto[k + 1] : '');
  };
  if (resto.includes('--local')) return '';
  const url = valor('--db-url');
  const remote = valor('--remote');
  if (url !== null) return apuntaALocal(url) ? '' : sub;
  if (remote !== null) return apuntaALocal(remote) ? '' : sub;
  if (resto.includes('--linked') || destinoDe(resto, destinos)) return sub;
  // Sin destino: la CLI de antes de la 3 llevaba `db push` al proyecto enlazado; `migration up` va a la local.
  return sub === 'db push' ? sub : '';
}

/**
 * Si la orden de Bash lleva una migración a producción por otra vía que `aplicar`: { via, motivo, migracion, destino }
 * del primer tramo que lo hace, o null.
 */
export function juzgarOrden(orden, declaracion) {
  return juzgarLista(tramos(String(orden || '')), declaracion, '', false, 0);
}

/** El primer juicio de una lista de tramos, o null. `ejecutada`: si otra orden ejecuta lo que escriben. */
function juzgarLista(lista, declaracion, destinoDeFuera, ejecutada, prof) {
  for (let i = 0; i < lista.length; i += 1) {
    const juicio = juzgarTramo(lista, i, declaracion, destinoDeFuera, ejecutada, prof);
    if (juicio) return juicio;
  }
  return null;
}

/**
 * Un tramo, y después los que lleva dentro de sus comillas (`ssh h "cat x.sql | psql"`), que heredan su destino:
 * la tubería de dentro también es una tubería.
 */
function juzgarTramo(lista, i, declaracion, destinoDeFuera, ejecutada, prof) {
  const tramo = lista[i];
  if (esAplicar(tramo, declaracion)) return null;
  const destinos = declaracion.destinos;
  const etapas = expandir(lista, i, ejecutada).map(separarCortas);
  const todas = etapas.flat();
  const sub = supabaseRemoto(todas, destinos);
  if (sub) {
    return { via: 'supabase', migracion: '', destino: '', motivo: `\`supabase ${sub}\` va a la base remota sin pasar por la orden aplicar.` };
  }
  const destino = destinoDe(todas, destinos) || destinoDeFuera;
  if (destino && todas.some(esPsql)) {
    for (let k = 0; k < etapas.length; k += 1) {
      const e = etapas[k];
      if (!e.some(esPsql)) continue;
      const conPsql = etapasDePsql(tramo.etapas[k]);
      if (conPsql.length && conPsql.every(soloLecturaEn)) continue;
      // Lo que entra por la tubería: un .sql, una variable o un glob de una etapa anterior (no su programa).
      const deAntes = tramo.etapas.slice(0, k).flatMap((x) => x.slice(1)).find(esMigracion);
      const migracion = sqlDeLaEtapa(e) || deAntes || '';
      if (migracion) {
        return { via: 'sql', migracion, destino, motivo: `esta orden lleva ${migracion} a producción (${destino}) sin solo lectura y sin pasar por la orden aplicar.` };
      }
      const cambio = estructuraPorC(e);
      if (cambio) {
        return { via: 'estructura', migracion: '', destino, motivo: `esta orden cambia la estructura de producción (${destino}) por -c (${cambio}) sin pasar por una migración ensayada.` };
      }
    }
  }
  if (prof < 4) {
    for (let k = 0; k < tramo.etapas.length; k += 1) {
      const juicio = juzgarLista(anidados(tramo.etapas[k]), declaracion, destino, ejecutada || seEjecuta(lista, i, k), prof + 1);
      if (juicio) return juicio;
    }
    // Lo que va en `$(…)` o entre comillas invertidas corre antes que su orden, sea cual sea el programa, y lo que
    // escribe puede ser otra orden (`$(echo psql …)`, `eval "$(…)"`).
    for (const orden of tramo.subst) {
      const juicio = juzgarLista(tramos(orden), declaracion, destino, true, prof + 1);
      if (juicio) return juicio;
    }
  }
  return null;
}

/** Si la herramienta es `apply_migration` de un MCP de Supabase: { via, motivo, migracion }, o null. */
export function juzgarHerramienta(nombre, entrada = {}) {
  if (!/^mcp__.*supabase.*__apply_migration$/i.test(String(nombre || ''))) return null;
  const migracion = typeof entrada.name === 'string' ? entrada.name : '';
  return { via: 'mcp', migracion: '', destino: '', motivo: `apply_migration del MCP de Supabase${migracion ? ` (${migracion})` : ''} escribe en la base sin ensayo ni recibo.` };
}

/** Las líneas del bloqueo: por qué, y cómo ensayarla y aplicarla. Nunca repite la orden (puede llevar una clave). */
export function lineasDeBloqueo(juicio, entorno) {
  const { declaracion, raiz, ruta } = entorno;
  const mig = juicio.migracion || '<fichero de la migración>';
  return [
    `Por qué: ${juicio.motivo}`,
    `Este proyecto declara su entorno local (${ruta}): a producción solo llega una migración ensayada, con su orden aplicar.`,
    `Ensáyala:  ${declaracion.ensayar} ${mig}`,
    `Aplícala:  ${declaracion.aplicar} ${mig}`,
    `Las dos, desde ${raiz}.`,
    "Para leer producción sin tocarla, en solo lectura: PGOPTIONS='-c default_transaction_read_only=on' delante del psql, dentro de la orden remota (o con docker exec -e).",
  ];
}
