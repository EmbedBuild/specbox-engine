/**
 * lib/shell-segments.mjs — una orden de Bash partida en llamadas, respetando comillas, `$(…)` y heredocs.
 *
 * La usan los hooks que deciden por la orden que va a correr y no por su texto: impact-radius-guard
 * (`git commit`, UC-12606) y ci-local-pr-guard (`gh pr create`, UC-14803). Así un mensaje de commit que
 * menciona una orden no cuenta como esa orden.
 */

/**
 * La orden partida en llamadas (cada una, sus palabras con las comillas resueltas) por `&&`, `||`, `;`,
 * `|`, `&` y saltos de línea fuera de las comillas. El cuerpo de un heredoc y lo que va dentro de
 * `$(…)` no parten nada: un mensaje con «;» o «|» no es otra orden.
 */
export function segments(text) {
  const out = [];
  let words = [];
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
    if (words.length) out.push(words);
    words = [];
  };
  /** `$(…)` desde `i` (en el `$`): el índice tras su `)`, con los paréntesis contados. */
  const skipSubst = (i) => {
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
        if (text[j] === '$' && text[j + 1] === '(') { const k = skipSubst(j); cur += text.slice(j, k); j = k; continue; }
        cur += text[j];
        j += 1;
      }
      has = true;
      i = j + 1;
    } else if (ch === '\\' && i + 1 < text.length) {
      cur += text[i + 1];
      has = true;
      i += 2;
    } else if (ch === '$' && text[i + 1] === '(') {
      const k = skipSubst(i);
      cur += text.slice(i, k);
      has = true;
      i = k;
    } else if (ch === '<' && text[i + 1] === '<' && text[i + 2] !== '<') {
      pushWord();
      let j = i + 2;
      if (text[j] === '-') j += 1;
      while (text[j] === ' ' || text[j] === '\t') j += 1;
      let delim = '';
      if (text[j] === "'" || text[j] === '"') {
        const q = text[j];
        const k = text.indexOf(q, j + 1);
        delim = text.slice(j + 1, k < 0 ? text.length : k);
        j = k < 0 ? text.length : k + 1;
      } else {
        while (j < text.length && /[^\s;&|<>()]/.test(text[j])) delim += text[j++];
      }
      heredoc = delim;
      i = j;
    } else if (ch === '\n') {
      if (heredoc !== null) {
        // El cuerpo del heredoc no es parte de la orden: hasta la línea con su delimitador.
        let j = i + 1;
        while (j < text.length) {
          const e = text.indexOf('\n', j);
          const line = text.slice(j, e < 0 ? text.length : e);
          j = e < 0 ? text.length : e + 1;
          if (line.trim() === heredoc) break;
        }
        heredoc = null;
        pushSeg();
        i = j;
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
