/**
 * lib/encargo-pruebas.mjs — ¿el encargo de un subagente le pide lanzar las pruebas del CI local? (US-157 · UC-15701)
 *
 * `pideProbar(texto)` → null, o `{ tipo: 'orden'|'variable', clase, motivo }` (clase: mutacion, ci, e2e, aceptacion).
 * Puro y sin dependencias: lo usa `subagent-launch-guard.mjs` antes de lanzar un subagente.
 *
 * El texto se normaliza (sin tildes, en minúsculas; los bloques de código y lo que va entre comillas invertidas
 * cuentan igual, sin las comillas; una línea que acaba en «:» sigue en la siguiente, para «Ejecuta:» + bloque) y se
 * parte en frases (punto seguido de espacio o fin, salto de línea, punto y coma). Una frase bloquea si:
 *
 * - incluye una variable `SPECBOX_INFECTION_…`, `SPECBOX_MUTAR_…` o `CI_LIMITE_…` (con nombre: `SPECBOX_INFECTION_*`
 *   de la documentación no cuenta);
 * - o un verbo de lanzar (lanzar, ejecutar, pasar, correr, repetir, relanzar, reejecutar; run, rerun, execute,
 *   launch), conjugado o con enclíticos (lánzala, ejecútalo, pásale, córrelas), va seguido, a 6 palabras como mucho,
 *   de un objeto del CI: mutación, mutantes, Infection, Stryker, mutmut, `specbox mutar`; CI local, `ci-local`,
 *   `ci:local`, `ci-local.sh`; e2e, Playwright; pruebas o tests de aceptación (los «criterios de aceptación» no). Con
 *   un enclítico («la mutación, lánzala») o un pronombre y segunda persona («la mutación la lanzas tú») el objeto
 *   también puede ir antes.
 *
 * Y no bloquea cuando la frase solo lo prohíbe o lo nombra como tema:
 *
 * - negación antes del verbo en su cláusula (no, sin, nunca, ni, evita, prohibido; don't, not, never, without,
 *   avoid), salvo «no olvides» o «no dejes de»; o entre el verbo y el objeto («pasa los tests, no las e2e», «salvo»);
 * - el verbo describe en vez de pedir: tercera persona del plural; tras una condición o un plazo, en cualquier forma
 *   (si, cuando, para que, hasta que, una vez: «cuando pase el CI local…»); detrás de que, quien, como, se o un
 *   pronombre («el CI local lo pasa la sesión principal»), o de un artículo («la puerta corre en…»); con el objeto
 *   como sujeto justo antes («el CI local ejecuta la mutación»); un infinitivo tras para, al, como o pide («un
 *   encargo que pide lanzar… la mutación»); o la cláusula nombra a la sesión principal o al orquestador;
 * - «pasa a revisión», «pasa al…», «pasa de…», «pasa por…»; el `run` de una orden (`npm run e2e`, `pnpm run …`);
 * - el objeto está dentro de una ruta o un nombre de fichero (`tests/hooks/ci-local-pr-guard.test.mjs`,
 *   `e2e-gate.mjs`, `playwright.config.ts`), salvo un ejecutable (`scripts/ci-local.sh`, `vendor/bin/infection`);
 * - lo citado entre comillas angulares o tipográficas («run the mutation») es una mención, no un encargo.
 *
 * Es una heurística: una orden suelta sin verbo (un bloque con solo `bash scripts/ci-local.sh`) no cuenta, y lo que se
 * le escape lo para subagent-guard (UC-15702) cuando el subagente intente lanzarla.
 */

// ── Vocabulario (texto ya normalizado: sin tildes y en minúsculas) ─────────────

const VARIABLE = /(?<![a-z0-9_])(specbox_infection|specbox_mutar|ci_limite)_[a-z0-9_]+/;

const NEGACIONES = new Set([
  'no', 'sin', 'nunca', 'jamas', 'ni', 'tampoco', 'nada', 'evita', 'evites', 'evitar', 'evitad', 'prohibido', 'prohibida',
  'prohibidos', 'prohibidas', 'prohibe', "don't", 'dont', 'not', 'never', 'without', 'avoid', 'nor',
]);
/** «no olvides lanzar», «no dejes de pasar», «don't forget to run»: piden, no prohíben. */
const ANULAN_NEGACION = /^(?:olvid|dej|forget)/;
const EXCEPCIONES = new Set(['salvo', 'excepto', 'except']);

/** Donde empieza otra cláusula: la negación de una no alcanza a la siguiente. */
const LIMITES_NEGACION = new Set([',', '(', ')', '|', 'y', 'e', 'pero', 'sino', 'luego', 'despues', 'entonces', 'and', 'but', 'then']);
/** Lo mismo para mirar qué va delante del verbo; aquí «:» también corta («Prohibido: lanzar…» sigue negado). */
const LIMITES = new Set([...LIMITES_NEGACION, ':']);
/** Entre el verbo y su objeto no puede haber un paréntesis ni una cita. */
const CORTES = new Set(['(', ')', '|']);
/** Los que unen verbos de una misma lista: «lanzar, ejecutar o repetir la mutación». */
const ENLACES = new Set([',', 'o', 'u', 'y', 'e', 'ni', 'or', 'and', 'nor']);

/** Delante de una forma que también es tercera persona («pasa», «corre», «run»), dicen que describe. */
const DESCRIPTIVAS = new Set([
  'que', 'quien', 'quienes', 'donde', 'cuando', 'como', 'se', 'lo', 'la', 'los', 'las', 'le', 'les',
  'how', 'that', 'which', 'who', 'it', 'i', 'we', 'they',
]);
const ARTICULOS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas',
  'su', 'sus', 'the', 'a', 'an', 'this', 'these', 'those', 'its',
]);
/** Un infinitivo detrás de estas palabras nombra la orden: «para lanzar…», «al pasar…», «pide lanzar…». */
const ANTES_DE_INFINITIVO = new Set(['para', 'al', 'como', 'pide', 'piden', 'pida', 'pidan', 'pedir', 'pidiendo', 'pidio', 'how', 'ask', 'asks', 'asking', 'asked']);
const CLITICOS = new Set(['la', 'lo', 'las', 'los', 'le', 'les']);
/** Delante del verbo, en cualquier forma, una condición o un plazo: «si pasa…», «cuando pase el CI local…». */
const CONDICION = new Set(['si', 'cuando', 'mientras', 'if', 'when', 'once', 'until']);
const CONDICION2 = new Set(['hasta que', 'para que', 'una vez', 'en cuanto', 'ya que', 'siempre que', 'mientras que']);
/** `npm run e2e`, `pnpm run ci:local`: ese «run» es parte de la orden, no un verbo del encargo. */
const PROGRAMAS = new Set(['npm', 'pnpm', 'yarn', 'bun', 'npx', 'deno', 'docker', 'compose', 'composer', 'uv', 'poetry', 'cargo', 'make', 'just', 'task']);
/** «pasa a revisión», «pasa al siguiente», «pasa de la mutación», «pasa por…»: pasar no es lanzar. */
const TRAS_PASAR = new Set(['a', 'al', 'por', 'de', 'del']);
const ACTORES = ['sesion principal', 'orquestador', 'main session', 'orchestrator'];

const DISTANCIA = 6; // palabras entre el verbo y su objeto
const SUJETO = 4; // palabras antes del verbo en las que un objeto es su sujeto

const OBJETOS = new Map([
  ['mutacion', 'mutacion'], ['mutaciones', 'mutacion'], ['mutation', 'mutacion'], ['mutations', 'mutacion'],
  ['mutante', 'mutacion'], ['mutantes', 'mutacion'], ['mutant', 'mutacion'], ['mutants', 'mutacion'],
  ['infection', 'mutacion'], ['stryker', 'mutacion'], ['mutmut', 'mutacion'],
  ['e2e', 'e2e'], ['end-to-end', 'e2e'], ['playwright', 'e2e'],
  ['ci-local', 'ci'], ['ci:local', 'ci'], ['ci_local', 'ci'],
]);
/** El último tramo de una ruta que es la orden misma. */
const EJECUTABLES = new Map([['ci-local.sh', 'ci'], ['playwright', 'e2e'], ['infection', 'mutacion'], ['stryker', 'mutacion'], ['mutmut', 'mutacion']]);
const PRUEBAS = new Set(['prueba', 'pruebas', 'test', 'tests', 'bateria', 'suite']);

const MOTIVOS = {
  mutacion: 'pide lanzar la mutación',
  ci: 'pide lanzar el CI local',
  e2e: 'pide lanzar las pruebas e2e',
  aceptacion: 'pide lanzar las pruebas de aceptación',
};

// Formas de lanzar, ejecutar, pasar, correr y repetir (con relanzar y reejecutar), y run, execute y launch.
const RE = '(?:re-?)?';
const FORMAS = [
  ['imp2', new RegExp(`^(?:${RE}(?:lanz|ejecut)a|pasa|corre|repite)$`)],
  ['ind2', new RegExp(`^(?:${RE}(?:lanz|ejecut)(?:as|aras)|pas(?:as|aras)|corr(?:es|eras)|repit(?:es)|repetiras)$`)],
  ['plural3', new RegExp(`^(?:${RE}(?:lanz|ejecut)an|pasan|corren|repiten)$`)],
  ['subj', new RegExp(`^(?:${RE}lanc(?:e|es|en)|${RE}ejecut(?:e|es|en)|pas(?:e|es|en)|corr(?:a|as|an)|repit(?:a|as|an))$`)],
  ['vos', new RegExp(`^(?:${RE}(?:lanz|ejecut)ad|pasad|corred|repetid)$`)],
  ['inf', new RegExp(`^(?:${RE}(?:lanz|ejecut)ar|pasar|correr|repetir)$`)],
  ['ger', new RegExp(`^(?:${RE}(?:lanz|ejecut)ando|pasando|corriendo|repitiendo)$`)],
  ['enc', new RegExp(
    `^(?:${RE}(?:lanz|ejecut)(?:a|ad|ar|ando)|pas(?:a|ad|ar|ando)|corr(?:e|ed|er|iendo)|repit(?:e|iendo)|repet(?:id|ir)` +
    `|${RE}lanc(?:e|en)|${RE}ejecut(?:e|en)|pas(?:e|en)|corr(?:a|an)|repit(?:a|an))` +
    '(?:(?:se|me|te|nos)(?:la|lo|las|los)|la|lo|las|los|le|les)$',
  )],
  ['base', /^(?:re-?)?(?:run|execute|launch)$/],
  ['ger', /^(?:re-?)?(?:running|executing|launching)$/],
];

// ── Texto ──────────────────────────────────────────────────────────

/** Sin tildes, en minúsculas, sin comillas invertidas ni vallas de código, y sin lo citado entre «» o “”. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘´]/g, "'")
    .replace(/\r\n?/g, '\n')
    // Una línea que acaba en «:» sigue en la siguiente con texto, también si antes se abre un bloque de código.
    .replace(/:[ \t]*\n(?:[ \t]*(?:```[^\n]*)?\n)*/g, ': ')
    .replace(/```[^\n]*/g, ' ')
    .replace(/`/g, ' ')
    .replace(/«[^»\n]*»|“[^”\n]*”/g, ' | ');
}

/** Las frases del texto normalizado: punto seguido de espacio o fin (no el de `ci-local.sh`), salto de línea o «;». */
export function frases(normalizado) {
  return normalizado.split(/\.(?=\s|$)|[;\n!?¡¿]+/).filter((f) => f.trim());
}

/** Palabras (con «-», «:», «/», «.» o «'» por dentro) y los signos que separan cláusulas. */
function tokenizar(frase) {
  const toks = [];
  let w = 0;
  for (const m of frase.matchAll(/[a-z0-9_]+(?:['/:.-][a-z0-9_]+)*|[,:()|]/g)) {
    const p = m[0].length === 1 && ',:()|'.includes(m[0]);
    toks.push({ t: m[0], p, w: p ? -1 : w++ });
  }
  return toks;
}

function formaDe(t) {
  for (const [forma, re] of FORMAS) if (re.test(t)) return forma;
  return null;
}

// ── Una frase ──────────────────────────────────────────────────────

function analizarFrase(frase) {
  const toks = tokenizar(frase);
  const palabra = (i, paso) => {
    for (let j = i + paso; j >= 0 && j < toks.length; j += paso) if (!toks[j].p) return toks[j].t;
    return null;
  };

  // La forma de cada verbo de lanzar; «pasa a revisión» no lo es.
  const formas = toks.map((x, i) => {
    if (x.p) return null;
    const f = formaDe(x.t);
    if (f && x.t.startsWith('pas') && TRAS_PASAR.has(palabra(i, 1))) return null;
    if (f && /^(?:re-?)?(?:run|exec|launch)/.test(x.t) && PROGRAMAS.has(palabra(i, -1))) return null;
    return f;
  });

  // Variables: cuentan salvo que una negación de su cláusula las prohíba.
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i].p ? null : VARIABLE.exec(toks[i].t);
    if (m && !negada(toks, i)) {
      const nombre = m[0].toUpperCase();
      const clase = m[1] === 'ci_limite' ? 'ci' : 'mutacion';
      return { tipo: 'variable', clase, motivo: `incluye la variable ${nombre}, ${clase === 'ci' ? 'del CI local' : 'de la mutación'}` };
    }
  }

  const objetos = new Map();
  for (let i = 0; i < toks.length; i++) {
    const c = toks[i].p ? null : objetoEn(toks, i, palabra);
    if (c) objetos.set(i, c);
  }
  if (!objetos.size) return null;

  for (let i = 0; i < toks.length; i++) {
    if (!formas[i]) continue;
    const objeto = buscarAdelante(toks, formas, objetos, i) ?? (atrasPermitido(toks, formas, i, palabra) ? buscarAtras(toks, formas, objetos, i) : null);
    if (!objeto) continue;
    const h = cabeza(toks, formas, i);
    if (negada(toks, h)) continue;
    if (describe(toks, formas, objetos, h, i, palabra)) continue;
    if (conActor(toks, Math.min(h, objeto.j), Math.max(i, objeto.j))) continue;
    return { tipo: 'orden', clase: objeto.clase, motivo: MOTIVOS[objeto.clase] };
  }
  return null;
}

/** La clase del objeto que empieza en `i`, o null. */
function objetoEn(toks, i, palabra) {
  const t = toks[i].t;
  if (t.includes('/')) return EJECUTABLES.get(t.slice(t.lastIndexOf('/') + 1)) ?? null;
  if (t.includes('.')) return EJECUTABLES.get(t) ?? null;
  if (OBJETOS.has(t)) return OBJETOS.get(t);
  const siguiente = palabra(i, 1);
  if ((t === 'ci' && siguiente === 'local') || (t === 'local' && siguiente === 'ci')) return 'ci';
  if (t === 'acceptance' && ['test', 'tests', 'testing', 'suite'].includes(siguiente)) return 'aceptacion';
  if (t === 'aceptacion') {
    const a1 = palabra(i, -1);
    const a2 = a1 === null ? null : palabra(toks.findLastIndex((x, j) => j < i && !x.p), -1);
    if (PRUEBAS.has(a1) || (a1 === 'de' && PRUEBAS.has(a2))) return 'aceptacion';
  }
  if (t === 'mutar' && palabra(i, -1) === 'specbox') return 'mutacion';
  return null;
}

/** El primer objeto tras el verbo `i`, si no lo corta un paréntesis, una negación, «salvo» u otro verbo de lanzar. */
function buscarAdelante(toks, formas, objetos, i) {
  for (let j = i + 1; j < toks.length; j++) {
    const x = toks[j];
    if (x.p) {
      if (CORTES.has(x.t)) return null;
      continue;
    }
    if (x.w - toks[i].w > DISTANCIA || NEGACIONES.has(x.t) || EXCEPCIONES.has(x.t) || formas[j]) return null;
    if (objetos.has(j)) return { j, clase: objetos.get(j) };
  }
  return null;
}

/** Con un enclítico («lánzala») o pronombre + segunda persona («la lanzas»), el objeto puede ir antes. */
function atrasPermitido(toks, formas, i, palabra) {
  if (formas[i] === 'enc') return true;
  return ['ind2', 'subj'].includes(formas[i]) && CLITICOS.has(palabra(i, -1));
}

function buscarAtras(toks, formas, objetos, i) {
  for (let j = i - 1; j >= 0; j--) {
    const x = toks[j];
    if (x.p) {
      if (CORTES.has(x.t)) return null;
      continue;
    }
    if (toks[i].w - x.w > DISTANCIA || formas[j]) return null;
    if (objetos.has(j)) return { j, clase: objetos.get(j) };
  }
  return null;
}

/** El primer verbo de la lista a la que pertenece `i` («lanzar, ejecutar o repetir»). */
function cabeza(toks, formas, i) {
  let h = i;
  for (let j = i - 1; j >= 0; j--) {
    if (formas[j]) h = j;
    else if (!ENLACES.has(toks[j].t)) break;
  }
  return h;
}

/** ¿Una negación de la cláusula va antes de `h`? «no olvides» y «no dejes de» no cuentan. */
function negada(toks, h) {
  let anulada = false;
  for (let j = h - 1; j >= 0; j--) {
    const t = toks[j].t;
    if (LIMITES_NEGACION.has(t)) return false;
    if (ANULAN_NEGACION.test(t)) anulada = true;
    if (NEGACIONES.has(t)) return !anulada;
  }
  return false;
}

/** Las tres palabras antes de `h` en su cláusula (null donde empieza). */
function previas(toks, h) {
  const out = [];
  for (let j = h - 1; j >= 0 && out.length < 3; j--) {
    if (LIMITES.has(toks[j].t)) break;
    if (!toks[j].p) out.push(toks[j].t);
  }
  return [out[0] ?? null, out[1] ?? null, out[2] ?? null];
}

/** ¿Hay un objeto en las SUJETO palabras antes de `h`, en su cláusula? Entonces es el sujeto del verbo. */
function objetoAntes(toks, objetos, h) {
  for (let j = h - 1; j >= 0; j--) {
    if (LIMITES.has(toks[j].t)) return false;
    if (toks[j].p) continue;
    if (toks[h].w - toks[j].w > SUJETO) return false;
    if (objetos.has(j)) return true;
  }
  return false;
}

/** ¿El verbo describe en vez de pedir? */
function describe(toks, formas, objetos, h, i) {
  for (let k = h; k <= i; k++) if (formas[k] === 'plural3') return true;
  const [p1, p2, p3] = previas(toks, h);
  // «si pasa…», «cuando lo pases…», «para que pase el CI local», «una vez pase…»: condición o plazo, no petición.
  const [q1, q2] = CLITICOS.has(p1) ? [p2, p3] : [p1, p2];
  if (CONDICION.has(q1) || CONDICION2.has(`${q2} ${q1}`)) return true;
  let forma = formas[h];
  if (forma === 'base') forma = p1 === 'to' ? 'inf' : 'imp2';
  if (forma === 'imp2') {
    return DESCRIPTIVAS.has(p1) || ARTICULOS.has(p1) || ARTICULOS.has(p2) || objetoAntes(toks, objetos, h);
  }
  if (forma === 'inf' || forma === 'ger') {
    return ANTES_DE_INFINITIVO.has(p1 === 'to' ? p2 : p1) || objetoAntes(toks, objetos, h);
  }
  return false;
}

/** ¿La cláusula de [desde, hasta] dice que lo hace la sesión principal o el orquestador? */
function conActor(toks, desde, hasta) {
  let a = desde;
  while (a > 0 && !LIMITES.has(toks[a - 1].t)) a--;
  let b = hasta;
  while (b < toks.length - 1 && !LIMITES.has(toks[b + 1].t)) b++;
  const texto = toks.slice(a, b + 1).filter((x) => !x.p).map((x) => x.t).join(' ');
  return ACTORES.some((actor) => ` ${texto} `.includes(` ${actor} `));
}

// ── Entrada ────────────────────────────────────────────────────────

/** null si el encargo no pide lanzar las pruebas del CI local; si las pide, `{ tipo, clase, motivo }`. Nunca lanza. */
export function pideProbar(texto) {
  if (typeof texto !== 'string' || !texto.trim()) return null;
  try {
    for (const frase of frases(normalizar(texto))) {
      const r = analizarFrase(frase);
      if (r) return r;
    }
  } catch {
    // un texto que no se puede analizar no bloquea
  }
  return null;
}
