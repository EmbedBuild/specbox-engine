/**
 * lib/shell-segments.mjs — una orden de Bash partida en llamadas, respetando comillas, `$(…)` y heredocs.
 *
 * La usan los hooks que deciden por la orden que va a correr y no por su texto: impact-radius-guard
 * (`git commit`, UC-12606) y ci-local-pr-guard (`gh pr create`, UC-14803). Así un mensaje de commit que
 * menciona una orden no cuenta como esa orden.
 *
 * Lo que va dentro de `$(…)` o de comillas invertidas también corre: quien necesite mirarlo usa `calls`, que
 * lo da aparte (lib/pr-de-la-fusion.mjs, UC-17303).
 */

/** El heredoc que abre en el `<<` de `i`: `{ delim, next }`. */
function heredocAt(text, i) {
  let j = i + 2;
  if (text[j] === '-') j += 1;
  while (text[j] === ' ' || text[j] === '\t') j += 1;
  if (text[j] === "'" || text[j] === '"') {
    const k = text.indexOf(text[j], j + 1);
    return { delim: text.slice(j + 1, k < 0 ? text.length : k), next: k < 0 ? text.length : k + 1 };
  }
  let delim = '';
  while (j < text.length && /[^\s;&|<>()]/.test(text[j])) delim += text[j++];
  return { delim, next: j };
}

/** El índice tras el cuerpo de un heredoc que empieza en `i`: hasta la línea con su delimitador. */
function afterHeredoc(text, i, delim) {
  let j = i;
  while (j < text.length) {
    const e = text.indexOf('\n', j);
    const line = text.slice(j, e < 0 ? text.length : e);
    j = e < 0 ? text.length : e + 1;
    if (line.trim() === delim) break;
  }
  return j;
}

const opensSubst = (text, i) => text[i] === '`' || (text[i] === '$' && text[i + 1] === '(');

/** El índice tras la comilla doble que cierra la de `i`, o -1. */
function endOfQuote(text, i) {
  let j = i + 1;
  while (j >= 0 && j < text.length) {
    if (text[j] === '"') return j + 1;
    if (text[j] === '\\') j += 2;
    else j = opensSubst(text, j) ? endOfSubst(text, j) : j + 1;
  }
  return -1;
}

/** El índice tras el cierre del `$(` o la comilla invertida de `i`, saltando comillas y heredocs, o -1. */
function endOfSubst(text, i) {
  const ticks = text[i] === '`';
  let depth = 0;
  let heredoc = null;
  let j = i + 1;
  while (j >= 0 && j < text.length) {
    const ch = text[j];
    if (ch === '\\') j += 2;
    else if (ticks) {
      j += 1;
      if (ch === '`') return j;
    } else if (ch === "'") {
      const k = text.indexOf("'", j + 1);
      j = k < 0 ? -1 : k + 1;
    } else if (ch === '"') j = endOfQuote(text, j);
    else if (opensSubst(text, j)) j = endOfSubst(text, j);
    else if (text.startsWith('<<<', j)) j += 3;
    else if (text.startsWith('<<', j)) ({ delim: heredoc, next: j } = heredocAt(text, j));
    else {
      j += 1;
      if (ch === '\n' && heredoc !== null) {
        j = afterHeredoc(text, j, heredoc);
        heredoc = null;
      } else if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) return j;
      }
    }
  }
  return -1;
}

/**
 * La orden partida en llamadas (cada una, sus palabras con las comillas resueltas) por `&&`, `||`, `;`,
 * `|`, `&` y saltos de línea fuera de las comillas. El cuerpo de un heredoc y lo que va dentro de
 * `$(…)` no parten nada: un mensaje con «;» o «|» no es otra orden.
 */
export const segments = (text) => calls(text).map((c) => c.words);

/** Como `segments`, con las órdenes que corren dentro de cada llamada: `[{ words, inside }]`. */
export function calls(text) {
  const out = [];
  let words = [];
  let inside = [];
  let cur = '';
  let has = false;
  let heredoc = null;
  const pushWord = () => {
    if (has) words.push(cur);
    cur = '';
    has = false;
  };
  const pushSeg = () => {
    pushWord();
    if (words.length) out.push({ words, inside });
    words = [];
    inside = [];
  };
  /** El índice tras el `$(…)` o las comillas invertidas de `i`; lo de dentro se apunta en `inside`. */
  const skipSubst = (i) => {
    const k = endOfSubst(text, i);
    if (text[i] === '`') {
      if (k < 0) return i + 1; // sin cerrar: un carácter más
      inside.push(text.slice(i + 1, k - 1).replace(/\\([`\\$"])/g, '$1'));
      return k;
    }
    const fin = k < 0 ? endByParens(i) : k;
    inside.push(text.slice(i + 2, text[fin - 1] === ')' ? fin - 1 : fin));
    return fin;
  };
  /** Si las comillas de dentro no cuadran: solo con los paréntesis contados. */
  const endByParens = (i) => {
    let depth = 0;
    let j = i + 1;
    for (; j < text.length; j += 1) {
      if (text[j] === '(') depth += 1;
      else if (text[j] === ')') {
        depth -= 1;
        if (depth === 0) return j + 1;
      }
    }
    return text.length;
  };
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === "'") {
      const j = text.indexOf("'", i + 1);
      cur += text.slice(i + 1, j < 0 ? text.length : j);
      has = true;
      i = j < 0 ? text.length : j + 1;
    } else if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') {
        if (text[j] === '\\' && j + 1 < text.length) { cur += text[j + 1]; j += 2; continue; }
        if (opensSubst(text, j)) { const k = skipSubst(j); cur += text.slice(j, k); j = k; continue; }
        cur += text[j];
        j += 1;
      }
      has = true;
      i = j + 1;
    } else if (ch === '\\' && i + 1 < text.length) {
      cur += text[i + 1];
      has = true;
      i += 2;
    } else if (opensSubst(text, i)) {
      const k = skipSubst(i);
      cur += text.slice(i, k);
      has = true;
      i = k;
    } else if (text.startsWith('<<<', i)) {
      pushWord(); // un texto como entrada, no un heredoc: lo que sigue es una palabra más
      i += 3;
    } else if (text.startsWith('<<', i)) {
      pushWord();
      ({ delim: heredoc, next: i } = heredocAt(text, i));
    } else if (ch === '\n') {
      if (heredoc !== null) {
        // El cuerpo del heredoc no es parte de la orden.
        i = afterHeredoc(text, i + 1, heredoc);
        heredoc = null;
        pushSeg();
      } else {
        pushSeg();
        i += 1;
      }
    } else if ((ch === '&' && text[i + 1] === '&') || (ch === '|' && text[i + 1] === '|')) {
      pushSeg();
      i += 2;
    } else if (ch === ';' || ch === '|' || ch === '&' || ch === '(' || ch === ')') {
      pushSeg();
      i += 1;
    } else if (/\s/.test(ch)) {
      pushWord();
      i += 1;
    } else {
      cur += ch;
      has = true;
      i += 1;
    }
  }
  pushSeg();
  return out;
}

/**
 * Las palabras de una llamada sin sus redirecciones (`> f`, `2>`, `>/tmp/x`, `&>f`, `< entrada`). `2>&1` llega
 * partido: `2>` y un segmento `1`.
 */
export function sinRedirecciones(w) {
  const out = [];
  for (let i = 0; i < w.length; i += 1) {
    const a = w[i];
    if (/^(\d*|&)(>>?|<)[|&]?$/.test(a)) {
      i += 1; // el operador solo: su destino es la palabra siguiente
      continue;
    }
    if (/^(\d*|&)[<>]/.test(a)) continue;
    out.push(a);
  }
  return out;
}
