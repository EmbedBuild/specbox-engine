#!/usr/bin/env node
/**
 * medir-memoria-anidada.mjs — cuánto añade al contexto leer un fichero de un clon (UC-15804, US-158).
 *
 * Cuando una sesión de Claude Code lee un fichero de una subcarpeta con su propio CLAUDE.md (el
 * manager lee repositorios/specbox-engine), el harness añade ese CLAUDE.md, y las reglas de su
 * .claude/rules cuyo `paths:` casa, como adjuntos `nested_memory` del registro de la sesión. Este
 * script lee ese registro y suma lo que llegó del clon.
 *
 *   node scripts/medir-memoria-anidada.mjs --transcript <sesión.jsonl> --clon <carpeta del clon> [--max 10000] [--json]
 *
 * Cada fichero de memoria cuenta una vez, con su carga mayor: se carga una vez por contexto (tras
 * una compactación vuelve, y eso se ve en «veces»). Tokens estimados con el contador de los hooks.
 * La salida solo lleva rutas relativas al clon y el nombre de su carpeta, nunca la ruta entera.
 *
 * Comprobaciones:
 *   - «leer un fichero del clon desde el manager añade menos de 10.000 tokens»
 *   - «un fichero hondo del clon leído desde el manager queda por debajo de 10.000 tokens»
 *     (hondo: tres niveles o más, como packages/specbox-cli/lib/…)
 *
 * Sale con 0 si las dos se cumplen, 1 si alguna falla y 2 si no se puede juzgar (sin lecturas del
 * clon, sin lectura honda o con argumentos que no valen).
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { estimateTokens } from '../.claude/hooks/lib/token-counter.mjs';

export const COMPROBACION_LECTURA = 'leer un fichero del clon desde el manager añade menos de 10.000 tokens';
export const COMPROBACION_HONDA = 'un fichero hondo del clon leído desde el manager queda por debajo de 10.000 tokens';

/** Las formas en que puede aparecer la carpeta del clon en el registro (tal cual y sin enlaces). */
function raices(clon) {
  const r = new Set([resolve(clon)]);
  try { r.add(realpathSync(clon)); } catch { /* el clon puede no existir en esta máquina */ }
  return [...r];
}

/** La ruta relativa al clon, o null si está fuera. */
function dentro(ruta, roots) {
  if (typeof ruta !== 'string' || !isAbsolute(ruta)) return null;
  for (const root of roots) {
    const rel = relative(root, ruta);
    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel.split(sep).join('/');
  }
  return null;
}

/** Las rutas que leyó la sesión con Read. */
function lecturasDe(registro) {
  const out = [];
  const content = registro?.message?.content;
  if (registro?.type !== 'assistant' || !Array.isArray(content)) return out;
  for (const b of content) {
    if (b?.type === 'tool_use' && b.name === 'Read' && typeof b.input?.file_path === 'string') out.push(b.input.file_path);
  }
  return out;
}

export function medir(texto, clon, { max = 10000 } = {}) {
  const roots = raices(clon);
  const cargas = new Map();
  const lecturas = [];
  for (const linea of texto.split('\n')) {
    if (!linea.trim()) continue;
    let r;
    try { r = JSON.parse(linea); } catch { continue; }
    for (const ruta of lecturasDe(r)) {
      const rel = dentro(ruta, roots);
      if (rel && !lecturas.includes(rel)) lecturas.push(rel);
    }
    const a = r?.type === 'attachment' ? r.attachment : null;
    if (a?.type !== 'nested_memory') continue;
    const rel = dentro(a.path, roots);
    if (!rel) continue;
    const contenido = typeof a.content === 'string' ? a.content : (a.content?.content ?? '');
    const tokens = estimateTokens(contenido);
    const previa = cargas.get(rel);
    cargas.set(rel, {
      fichero: rel,
      tipo: a.content?.type ?? null,
      veces: (previa?.veces ?? 0) + 1,
      tokens: Math.max(previa?.tokens ?? 0, tokens),
    });
  }
  const lista = [...cargas.values()].sort((x, y) => y.tokens - x.tokens);
  const total = lista.reduce((s, c) => s + c.tokens, 0);
  const hondas = lecturas.filter((l) => l.split('/').length >= 3);
  const bajo = total < max;
  const comprobaciones = [
    {
      nombre: COMPROBACION_LECTURA,
      ok: lecturas.length ? bajo : null,
      detalle: lecturas.length ? `${total} tokens del clon con ${lecturas.length} lecturas` : 'la sesión no leyó ningún fichero del clon',
    },
    {
      nombre: COMPROBACION_HONDA,
      ok: hondas.length ? bajo : null,
      detalle: hondas.length ? `${total} tokens del clon; lectura honda: ${hondas.join(', ')}` : 'la sesión no leyó ningún fichero hondo del clon',
    },
  ];
  return { clon: basename(resolve(clon)), lecturas, cargas: lista, total_tokens: total, max_tokens: max, comprobaciones };
}

function args(argv) {
  const o = { max: 10000, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--transcript') o.transcript = argv[++i];
    else if (a === '--clon') o.clon = argv[++i];
    else if (a === '--max') o.max = Number(argv[++i]);
    else if (a === '--json') o.json = true;
    else throw new Error(`argumento desconocido: ${a}`);
  }
  if (!o.transcript || !o.clon) throw new Error('faltan --transcript y --clon');
  if (!Number.isFinite(o.max) || o.max <= 0) throw new Error('--max tiene que ser un número positivo');
  return o;
}

function main() {
  let o;
  try { o = args(process.argv.slice(2)); } catch (e) {
    console.error(`${e.message}\nUso: node scripts/medir-memoria-anidada.mjs --transcript <sesión.jsonl> --clon <carpeta> [--max 10000] [--json]`);
    return 2;
  }
  if (!existsSync(o.transcript)) { console.error('no existe el registro de la sesión'); return 2; }
  const m = medir(readFileSync(o.transcript, 'utf8'), o.clon, { max: o.max });
  if (o.json) console.log(JSON.stringify(m, null, 2));
  else {
    console.log(`Memoria anidada del clon «${m.clon}»: ${m.total_tokens} tokens (máximo ${m.max_tokens})`);
    for (const c of m.cargas) console.log(`  ${c.fichero}: ${c.tokens} tokens${c.veces > 1 ? ` (${c.veces} veces)` : ''}`);
    console.log(`Lecturas del clon: ${m.lecturas.join(', ') || 'ninguna'}`);
    for (const c of m.comprobaciones) console.log(`${c.ok === true ? '✔' : c.ok === false ? '✖' : '?'} ${c.nombre}: ${c.detalle}`);
  }
  const oks = m.comprobaciones.map((c) => c.ok);
  if (oks.includes(false)) return 1;
  return oks.includes(null) ? 2 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main();
