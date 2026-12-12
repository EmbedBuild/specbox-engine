/**
 * UC-15802 (US-158): /implement cabe en lo que sobrevive a una compactación.
 *
 * Tras compactar, Claude Code vuelve a cargar solo los primeros 5.000 tokens de cada skill que se
 * usó (.quality/claude-code-limits.json). Por eso una skill grande es un núcleo (SKILL.md, menos de
 * 500 líneas) con el orden de los pasos arriba, cada uno con la referencia que se lee al llegar a él,
 * y el detalle en reference/. La correspondencia (reference/correspondencia.md) dice dónde está ahora
 * cada paso de la versión 6.58.2 y las comprobaciones que nombra.
 *
 * UC-15803: lo mismo vale para cada skill de .claude/skills (menos de 500 líneas, con su description:
 * y, si tiene orden de pasos, su referencia en cada paso), y description con when_to_use no pasa del
 * tope del listado de skills (1.536 caracteres), donde el modelo la vería cortada.
 *
 * Ejecutar: node --test tests/skills/tamano-skills.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateTokens } from '../../.claude/hooks/lib/token-counter.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const limites = JSON.parse(readFileSync(join(repoRoot, '.quality/claude-code-limits.json'), 'utf8'));
const MAX_LINEAS = limites.skill.max_lineas;
/** El orden de pasos termina con margen antes de los tokens que vuelven tras compactar. */
const TOKENS_ORDEN = limites.skill.tokens_tras_compactar - 500;
/** description y when_to_use juntos, en caracteres: más allá, el listado del modelo los corta. */
const MAX_DESCRIPCION = limites.listado_de_skills.max_caracteres_descripcion;
const INICIO = '<!-- orden-de-pasos -->';
const FIN = '<!-- /orden-de-pasos -->';

/** Líneas de un texto, sin contar el salto final. */
export function lineas(texto) {
  if (!texto) return 0;
  return texto.replace(/\n$/, '').split('\n').length;
}

/** Celdas de una fila de tabla markdown, sin los bordes. */
function celdas(fila) {
  return fila.trim().replace(/^\|/, '').replace(/\|$/, '').split(' | ').map((c) => c.trim());
}

/** Filas de las tablas de un texto, sin la cabecera ni la línea de guiones. */
function filasDeTabla(texto) {
  return texto
    .split('\n')
    .filter((l) => /^\|/.test(l.trim()) && !/^\|\s*:?-/.test(l.trim()))
    .slice(1)
    .map(celdas);
}

/** Encabezados de un texto, fuera de los bloques de código. */
export function encabezados(texto) {
  let dentro = false;
  const lista = [];
  texto.split('\n').forEach((linea, i) => {
    if (/^\s*(```|~~~)/.test(linea)) {
      dentro = !dentro;
      return;
    }
    const m = !dentro && linea.match(/^(#{1,6}) (.+?)\s*$/);
    if (m) lista.push({ i, nivel: m[1].length, texto: m[2] });
  });
  return lista;
}

/** La sección de un encabezado: hasta el siguiente de su nivel o de uno mayor. */
export function seccionDe(texto, encabezado) {
  const lista = encabezados(texto);
  const k = lista.findIndex((h) => h.texto === encabezado);
  if (k < 0) return null;
  const fin = lista.slice(k + 1).find((h) => h.nivel <= lista[k].nivel);
  return texto.split('\n').slice(lista[k].i, fin ? fin.i : undefined).join('\n');
}

/**
 * El orden de pasos del núcleo: sus filas (paso, referencias) y los tokens hasta su final.
 * Una fila con «—» en la última columna es un paso sin referencia: se hace con lo que dice el núcleo.
 */
export function ordenDePasos(nucleo) {
  const a = nucleo.indexOf(INICIO);
  const b = nucleo.indexOf(FIN);
  if (a < 0 || b < a) return null;
  const bloque = nucleo.slice(a + INICIO.length, b);
  const filas = filasDeTabla(bloque).map((c) => {
    const lee = c[c.length - 1] ?? '';
    return {
      paso: c[0] ?? '',
      sinReferencia: lee === '—',
      referencias: [...lee.matchAll(/reference\/([A-Za-z0-9._-]+\.md)/g)].map((m) => m[1]),
    };
  });
  return { bloque, filas, tokens: estimateTokens(nucleo.slice(0, b + FIN.length)) };
}

/** Lo que no cumple el núcleo de una skill. Vacío si todo está bien. */
export function revisarNucleo(dir) {
  const problemas = [];
  const nucleo = readFileSync(join(dir, 'SKILL.md'), 'utf8');
  const orden = ordenDePasos(nucleo);
  if (!orden) return [`el núcleo no tiene el orden de pasos entre ${INICIO} y ${FIN}`];
  if (orden.tokens >= TOKENS_ORDEN) problemas.push(`el orden de pasos termina a los ${orden.tokens} tokens; el máximo es ${TOKENS_ORDEN - 1}`);
  if (orden.filas.length === 0) problemas.push('el orden de pasos no tiene filas');
  for (const f of orden.filas) {
    if (!f.paso) problemas.push('una fila del orden de pasos no nombra su paso');
    else if (!f.sinReferencia && f.referencias.length === 0) problemas.push(`${f.paso}: no dice qué referencia leer (o «—» si no tiene)`);
  }
  for (const m of new Set([...nucleo.matchAll(/reference\/([A-Za-z0-9._-]+\.md)/g)].map((x) => x[1]))) {
    if (!existsSync(join(dir, 'reference', m))) problemas.push(`falta reference/${m}`);
  }
  for (const h of encabezados(nucleo)) {
    if (/^Paso \d/.test(h.texto) || (h.nivel >= 3 && /^\d/.test(h.texto))) {
      problemas.push(`el núcleo repite el encabezado de un paso («${h.texto}»): va en su referencia`);
    }
  }
  const refs = existsSync(join(dir, 'reference')) ? readdirSync(join(dir, 'reference')).filter((r) => r.endsWith('.md')).sort() : [];
  for (const r of refs) {
    if (!orden.bloque.includes(`reference/${r}`)) problemas.push(`el orden de pasos no nombra reference/${r}`);
    for (const h of encabezados(readFileSync(join(dir, 'reference', r), 'utf8'))) {
      const m = h.nivel === 2 && h.texto.match(/^Paso (\d+(?:\.\d+)*[a-z]?)\b/);
      if (!m) continue;
      if (!orden.filas.some((f) => f.paso === `Paso ${m[1]}` && f.referencias.includes(r))) {
        problemas.push(`el orden de pasos no lleva a reference/${r} para el Paso ${m[1]}`);
      }
    }
  }
  return problemas;
}

/** Las filas de la correspondencia: paso de la 6.58.2, fichero de ahora y las comprobaciones que nombra. */
export function correspondencia(dir) {
  const ruta = join(dir, 'reference', 'correspondencia.md');
  if (!existsSync(ruta)) return null;
  return filasDeTabla(readFileSync(ruta, 'utf8')).map(([paso, donde = '', , tools = '', hooks = '']) => ({
    paso,
    fichero: donde.match(/`([^`]+)`/)?.[1] ?? null,
    comprobaciones: [...`${tools} ${hooks}`.matchAll(/`([^`]+)`/g)].map((m) => m[1]),
  }));
}

/** Lo que no cumple la correspondencia: cada fila, en el fichero y el encabezado que dice, con sus comprobaciones. */
export function revisarCorrespondencia(dir) {
  const filas = correspondencia(dir);
  if (!filas) return ['falta reference/correspondencia.md'];
  const problemas = [];
  const textos = new Map();
  for (const f of filas) {
    if (!f.fichero || !existsSync(join(dir, f.fichero))) {
      problemas.push(`«${f.paso}»: no está el fichero ${f.fichero ?? '(sin fichero)'}`);
      continue;
    }
    if (!textos.has(f.fichero)) textos.set(f.fichero, readFileSync(join(dir, f.fichero), 'utf8'));
    const seccion = seccionDe(textos.get(f.fichero), f.paso);
    if (seccion === null) {
      problemas.push(`«${f.paso}»: no está en ${f.fichero}`);
      continue;
    }
    for (const c of f.comprobaciones) {
      if (!seccion.includes(c)) problemas.push(`«${f.paso}»: ${c} no está en su sección de ${f.fichero}`);
    }
  }
  return problemas;
}

/** La descripción del frontmatter de un SKILL.md (también la de varias líneas, «description: >»), o «». */
export function descripcion(skillMd, clave = 'description') {
  const fm = skillMd.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return '';
  const lineasFm = fm[1].split('\n');
  const k = lineasFm.findIndex((l) => l.startsWith(`${clave}:`));
  if (k < 0) return '';
  const resto = lineasFm[k].slice(clave.length + 1).trim();
  if (!/^[>|][+-]?\s*$/.test(resto)) return resto.replace(/^["']|["']$/g, '').trim();
  const sigue = [];
  for (const l of lineasFm.slice(k + 1)) {
    if (!/^\s+\S/.test(l)) break;
    sigue.push(l.trim());
  }
  return sigue.join(' ').trim();
}

/** Lo que no cumple cada skill de una carpeta de skills: menos de 500 líneas y su descripción. */
export function revisarSkills(skillsDir) {
  const problemas = [];
  for (const nombre of readdirSync(skillsDir).sort()) {
    const ruta = join(skillsDir, nombre, 'SKILL.md');
    if (!existsSync(ruta)) continue;
    const texto = readFileSync(ruta, 'utf8');
    const n = lineas(texto);
    if (n >= MAX_LINEAS) problemas.push(`${nombre}: ${n} líneas; el máximo es ${MAX_LINEAS - 1}`);
    const desc = descripcion(texto);
    if (!desc) problemas.push(`${nombre}: sin description: en el frontmatter`);
    const largo = [...desc].length + [...descripcion(texto, 'when_to_use')].length;
    if (largo > MAX_DESCRIPCION) problemas.push(`${nombre}: la descripción tiene ${largo} caracteres; el listado la corta en ${MAX_DESCRIPCION}`);
  }
  return problemas;
}

const SKILLS = join(repoRoot, '.claude/skills');
const IMPLEMENT = join(SKILLS, 'implement');

/** Una skill de prueba en un directorio temporal. */
function skillDePrueba(nucleo, referencias = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tamano-skills-'));
  mkdirSync(join(dir, 'reference'));
  writeFileSync(join(dir, 'SKILL.md'), nucleo);
  for (const [nombre, texto] of Object.entries(referencias)) writeFileSync(join(dir, 'reference', nombre), texto);
  return dir;
}

function conSkill(nucleo, referencias, prueba) {
  const dir = skillDePrueba(nucleo, referencias);
  try {
    prueba(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const tabla = (...filas) => ['# Núcleo', '', INICIO, '| Paso | Qué hace | Cuándo | Lee al llegar |', '|---|---|---|---|', ...filas, FIN, ''].join('\n');

test('un paso marcado sin referencia pasa', () => {
  conSkill(
    tabla('| Paso 1 | Crea la rama | Siempre | — |', '| Paso 2 | Ejecuta las fases | Siempre | `reference/fases.md` |'),
    { 'fases.md': '# Fases\n\n## Paso 2: Fases\n\nTexto.\n' },
    (dir) => assert.deepEqual(revisarNucleo(dir), []),
  );
});

test('una referencia que no existe falla con su nombre, y un paso sin referencia ni «—» también', () => {
  conSkill(tabla('| Paso 1 | Crea la rama | Siempre | `reference/no-existe.md` |', '| Paso 2 | Fases | Siempre | |'), {}, (dir) => {
    const problemas = revisarNucleo(dir);
    assert.ok(problemas.includes('falta reference/no-existe.md'), problemas.join('\n'));
    assert.ok(problemas.some((p) => p.startsWith('Paso 2: no dice qué referencia leer')), problemas.join('\n'));
  });
});

test('un paso de una referencia que el orden no lleva, o una referencia fuera del orden, falla', () => {
  conSkill(
    `${tabla('| Paso 1 | Crea la rama | Siempre | `reference/fases.md` |')}\nVer también reference/anexo.md.\n`,
    { 'fases.md': '# Fases\n\n## Paso 1: Rama\n\n## Paso 2: Fases\n', 'anexo.md': '# Anexo\n' },
    (dir) =>
      assert.deepEqual(revisarNucleo(dir), [
        'el orden de pasos no nombra reference/anexo.md',
        'el orden de pasos no lleva a reference/fases.md para el Paso 2',
      ]),
  );
});

test('el núcleo no repite el encabezado de un paso', () => {
  conSkill(`${tabla('| Paso 1 | Crea la rama | Siempre | — |')}\n## Paso 1: Rama\n\n### 1.1 Nombre\n`, {}, (dir) =>
    assert.equal(revisarNucleo(dir).filter((p) => p.startsWith('el núcleo repite')).length, 2),
  );
});

test('una fila de la correspondencia fuera de su fichero o sin su comprobación falla', () => {
  conSkill(
    '# Núcleo\n',
    {
      'fases.md': '# Fases\n\n## Paso 2: Fases\n\nLlama a `start_uc`.\n\n### 2.1 Mapa\n\n`mark_ac_batch`\n',
      'correspondencia.md': [
        '| Paso en 6.58.2 | Ahora en | Puerta | Tools | Hooks y scripts |',
        '|---|---|---|---|---|',
        '| Paso 2: Fases | `reference/fases.md` | — | `start_uc` · `mark_ac_batch` | — |',
        '| 2.1 Mapa | `reference/fases.md` | — | `start_uc` | — |',
        '| 9.9 Otro | `reference/fases.md` | — | — | — |',
      ].join('\n'),
    },
    (dir) =>
      assert.deepEqual(revisarCorrespondencia(dir), [
        '«2.1 Mapa»: start_uc no está en su sección de reference/fases.md',
        '«9.9 Otro»: no está en reference/fases.md',
      ]),
  );
});

test('una skill sin descripción falla con su nombre, y una larga con el suyo y sus líneas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tamano-skills-'));
  try {
    const skill = (nombre, fm, n = 3) => {
      mkdirSync(join(dir, nombre));
      writeFileSync(join(dir, nombre, 'SKILL.md'), `---\n${fm}\n---\n` + 'línea\n'.repeat(n));
    };
    skill('con-descripcion', 'name: a\ndescription: Hace algo concreto.');
    skill('en-varias-lineas', 'name: b\ndescription: >\n  Hace algo\n  en varias líneas.');
    skill('sin-descripcion', 'name: c\nuser-invocable: true');
    skill('descripcion-vacia', 'name: d\ndescription: >\nuser-invocable: true');
    skill('larga', 'name: e\ndescription: Larga.', MAX_LINEAS);
    // UC-15803: el listado corta description + when_to_use en 1.536 caracteres (no bytes).
    skill('justa', `name: f\ndescription: ${'é'.repeat(MAX_DESCRIPCION - 10)}\nwhen_to_use: ${'ñ'.repeat(10)}`);
    skill('cortada', `name: g\ndescription: ${'á'.repeat(MAX_DESCRIPCION - 10)}\nwhen_to_use: ${'ó'.repeat(11)}`);
    assert.deepEqual(revisarSkills(dir), [
      `cortada: la descripción tiene ${MAX_DESCRIPCION + 1} caracteres; el listado la corta en ${MAX_DESCRIPCION}`,
      'descripcion-vacia: sin description: en el frontmatter',
      `larga: ${MAX_LINEAS + 4} líneas; el máximo es ${MAX_LINEAS - 1}`,
      'sin-descripcion: sin description: en el frontmatter',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test(`cada skill de SpecBox tiene menos de ${MAX_LINEAS} líneas y su descripción`, () => {
  assert.deepEqual(revisarSkills(SKILLS), []);
});

test('cada skill con orden de pasos lo tiene antes de 4.500 tokens, con su referencia en cada paso', () => {
  const conOrden = readdirSync(SKILLS).filter((s) => existsSync(join(SKILLS, s, 'SKILL.md')) && readFileSync(join(SKILLS, s, 'SKILL.md'), 'utf8').includes(INICIO));
  assert.ok(conOrden.includes('implement'), conOrden.join(', '));
  const problemas = conOrden.flatMap((s) => revisarNucleo(join(SKILLS, s)).map((p) => `${s}: ${p}`));
  assert.deepEqual(problemas, []);
});

test(`el núcleo de /implement tiene menos de ${MAX_LINEAS} líneas`, () => {
  assert.equal(MAX_LINEAS, 500);
  const n = lineas(readFileSync(join(IMPLEMENT, 'SKILL.md'), 'utf8'));
  assert.ok(n < MAX_LINEAS, `.claude/skills/implement/SKILL.md tiene ${n} líneas; el máximo es ${MAX_LINEAS - 1}. Lleva el detalle de cada paso a reference/.`);
});

test(`el orden de pasos de /implement termina antes de ${TOKENS_ORDEN} tokens y nombra cada paso con su referencia`, () => {
  assert.deepEqual(revisarNucleo(IMPLEMENT), []);
});

test('cada fila de la correspondencia de /implement está en el fichero que dice, con sus comprobaciones', () => {
  assert.deepEqual(revisarCorrespondencia(IMPLEMENT), []);
});

/** El SKILL.md de /implement en la 6.58.2, o null si el clon no tiene la etiqueta. */
function implementDe6582() {
  try {
    return execFileSync('git', ['show', 'v6.58.2:.claude/skills/implement/SKILL.md'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

test('la correspondencia tiene una fila por cada paso de la 6.58.2 de /implement', (t) => {
  const antes = implementDe6582();
  if (antes === null) return t.skip('el clon no tiene la etiqueta v6.58.2');
  const filas = new Set((correspondencia(IMPLEMENT) ?? []).map((f) => f.paso));
  const faltan = encabezados(antes)
    .filter((h) => h.nivel === 2 || h.nivel === 3)
    .map((h) => h.texto)
    .filter((h) => !filas.has(h));
  assert.deepEqual(faltan, []);
});
