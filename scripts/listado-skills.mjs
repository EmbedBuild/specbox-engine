#!/usr/bin/env node
/**
 * listado-skills.mjs — qué skills de SpecBox llegan al modelo con su descripción (UC-15803, US-158).
 *
 * Al empezar una sesión, Claude Code manda al modelo el listado de skills (nombre y descripción) y lo
 * deja en el registro como adjunto `skill_listing`. El listado tiene un presupuesto (un 1 % de la
 * ventana de contexto, según la documentación de skills de Claude Code): si no cabe, quita primero las
 * descripciones de las skills que menos se usan y deja solo su nombre. Este script lee ese adjunto y
 * cuenta las skills de SpecBox que llegan con su descripción.
 *
 *   node scripts/listado-skills.mjs --transcript <sesión.jsonl> [--skills <carpeta de skills>] [--json]
 *
 * Cada skill se empareja por su `name:` (audit se llama quality-audit): una de terceros con la misma
 * carpeta y otro nombre no cuenta. Una skill con `disable-model-invocation: true` (/implement) no está
 * en el listado a propósito y no cuenta. Las descripciones se miden en caracteres, no en bytes.
 *
 * Sale con 0 si todas las demás llegan con su descripción, 1 si falta alguna y 2 si no hay listado o
 * los argumentos no valen.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../..');

/** Caracteres de un texto (puntos de código, no bytes ni unidades UTF-16). */
const caracteres = (texto) => [...texto].length;

/** El frontmatter de un SKILL.md como pares clave-valor de primer nivel. */
function frontmatter(texto) {
  const m = texto.match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (!m) return out;
  for (const l of m[1].split('\n')) {
    const kv = l.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

/** Las skills de una carpeta: carpeta, nombre (`name:` o la carpeta) y si el modelo no las ve. */
export function skillsDe(dir) {
  return readdirSync(dir)
    .filter((c) => existsSync(join(dir, c, 'SKILL.md')))
    .sort()
    .map((carpeta) => {
      const fm = frontmatter(readFileSync(join(dir, carpeta, 'SKILL.md'), 'utf8'));
      return { carpeta, nombre: fm.name || carpeta, oculta: fm['disable-model-invocation'] === 'true' };
    });
}

/** Las entradas del texto de un listado: «- carpeta (nombre): descripción», con el nombre y la descripción opcionales. */
export function entradas(content) {
  const out = [];
  for (const linea of content.split('\n')) {
    const m = linea.match(/^- (\S+?)(?: \(([^()]+)\))?(?:: (.*))?$/);
    if (m) out.push({ clave: m[1], nombre: m[2] ?? m[1], descripcion: (m[3] ?? '').trim() });
    else if (out.length && linea.trim()) {
      const ultima = out[out.length - 1];
      ultima.descripcion = `${ultima.descripcion} ${linea.trim()}`.trim();
    }
  }
  return out;
}

/** El último listado completo del registro (el inicial de la sesión o el que vuelve tras compactar). */
function ultimoListado(registro) {
  let completo = null;
  let cualquiera = null;
  for (const linea of registro.split('\n')) {
    if (!linea.includes('"skill_listing"')) continue;
    let r;
    try { r = JSON.parse(linea); } catch { continue; }
    const a = r?.attachment;
    if (a?.type !== 'skill_listing' || typeof a.content !== 'string') continue;
    cualquiera = a;
    if (a.isInitial !== false) completo = a;
  }
  return completo ?? cualquiera;
}

/** Cuenta las skills de SpecBox del listado de una sesión. null si el registro no tiene listado. */
export function contar(registro, skills) {
  const listado = ultimoListado(registro);
  if (!listado) return null;
  const porNombre = new Map(entradas(listado.content).map((e) => [e.nombre, e]));
  const resultado = skills.map(({ carpeta, nombre, oculta }) => {
    if (oculta) return { carpeta, nombre, estado: 'oculta a propósito', caracteres: 0 };
    const e = porNombre.get(nombre);
    if (!e) return { carpeta, nombre, estado: 'no está', caracteres: 0 };
    if (!e.descripcion) return { carpeta, nombre, estado: 'sin descripción', caracteres: 0 };
    return { carpeta, nombre, estado: 'con descripción', caracteres: caracteres(e.descripcion) };
  });
  const invocables = resultado.filter((s) => s.estado !== 'oculta a propósito');
  return {
    skills_listadas: listado.skillCount ?? entradas(listado.content).length,
    caracteres_listado: caracteres(listado.content),
    invocables: invocables.length,
    con_descripcion: invocables.filter((s) => s.estado === 'con descripción').length,
    caracteres_specbox: invocables.reduce((n, s) => n + s.caracteres, 0),
    ocultas: resultado.filter((s) => s.estado === 'oculta a propósito').map((s) => s.carpeta),
    skills: resultado,
  };
}

function args(argv) {
  const o = { skills: join(repoRoot, '.claude/skills'), json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--transcript') o.transcript = argv[++i];
    else if (a === '--skills') o.skills = argv[++i];
    else if (a === '--json') o.json = true;
    else throw new Error(`argumento desconocido: ${a}`);
  }
  if (!o.transcript) throw new Error('falta --transcript');
  return o;
}

function main() {
  let o;
  try { o = args(process.argv.slice(2)); } catch (e) {
    console.error(`${e.message}\nUso: node scripts/listado-skills.mjs --transcript <sesión.jsonl> [--skills <carpeta>] [--json]`);
    return 2;
  }
  if (!existsSync(o.transcript)) { console.error('no existe el registro de la sesión'); return 2; }
  if (!existsSync(o.skills)) { console.error('no existe la carpeta de skills'); return 2; }
  const r = contar(readFileSync(o.transcript, 'utf8'), skillsDe(o.skills));
  if (!r) { console.error('el registro no tiene el listado de skills (adjunto skill_listing)'); return 2; }
  if (o.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`${r.con_descripcion} de ${r.invocables} skills de SpecBox llegan con su descripción`);
    console.log(`Listado: ${r.skills_listadas} skills, ${r.caracteres_listado} caracteres; las descripciones de SpecBox, ${r.caracteres_specbox}`);
    for (const s of r.skills) {
      if (s.estado === 'oculta a propósito') console.log(`  ${s.carpeta}: oculta a propósito (disable-model-invocation)`);
      else if (s.estado !== 'con descripción') console.log(`  ${s.carpeta} (${s.nombre}): ${s.estado}`);
    }
  }
  return r.con_descripcion === r.invocables ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main();
