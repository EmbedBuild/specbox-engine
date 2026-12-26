#!/usr/bin/env node
/**
 * encargo-fase.mjs — los ficheros de una fase del plan y las funciones que toca, con su línea
 * (UC-15802, US-158).
 *
 *   node <carpeta de la skill implement>/scripts/encargo-fase.mjs <plan> <fase> [--raiz <proyecto>]
 *
 * Lee la línea **Ficheros:** de la fase («Fase 5» o «5») con las reglas de check_plan_contract:
 * separados por comas o punto y coma, entre comillas invertidas o en una lista justo debajo, sin la
 * anotación final entre paréntesis («src/x.ts (nuevo)»). Para cada fichero que existe busca dónde
 * se definen las funciones que la sección de la fase nombra entre comillas invertidas (`contextoDe`,
 * `pideProbar()`): def, function, const/let/var … =, class y func. Escribe una línea por función,
 * «ruta — función (línea N)», en el orden de los ficheros y de las líneas; un fichero sin ninguna, solo
 * su ruta; uno que no existe, «ruta (nuevo)». Una función nombrada que no está en ningún fichero sale
 * al final como «nombre — no encontrada».
 *
 * Cuenta como función un nombre entre comillas invertidas con paréntesis detrás, o con forma de
 * código: camelCase, snake_case o con mayúscula inicial. Una palabra suelta en minúsculas (`def`,
 * `true`) o en mayúsculas (`TODO`) no cuenta.
 *
 * Salida: 0 con la lista; 1 si la fase no está o no tiene **Ficheros:**; 2 si faltan argumentos.
 */

import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEADING = /^(#{2,4})\s+(.+?)\s*$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const FILES_LINE = /^\s*[-*]?\s*\*\*Ficheros:?\*\*:?\s*(.*)$/i;
const LIST_ITEM = /^\s*[-*]\s+(.+?)\s*$/;
const CHECKBOX = /^\s*[-*]\s+\[[ xX]\]/;
const ANNOTATION = /\s+\([^)]*\)\s*$/;
const NONE_WORDS = new Set(['ninguna', 'ninguno', 'none', '-', '—']);
const IDENT = /^([\p{L}_$][\p{L}\p{N}_$]*)(\(.*\))?$/u;

/** Las rutas de un trozo de la línea de ficheros, como `_files_of` de server/plan_contract.py. */
export function rutasDe(texto) {
  const out = [];
  for (const parte of texto.split(/[,;]/)) {
    const entre = [...parte.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    for (const crudo of entre.length ? entre : [parte]) {
      const ruta = crudo.trim().replace(/^`+|`+$/g, '').trim().replace(ANNOTATION, '').trim();
      if (ruta && !NONE_WORDS.has(ruta.toLowerCase()) && !out.includes(ruta)) out.push(ruta);
    }
  }
  return out;
}

/** El número de una fase en su título («Fase 5: …», «5. Fase 5 …»), o null. */
function numeroDeFase(titulo) {
  const m = titulo.match(/^(?:\W+\s*)?(?:fase|phase)\s+(\d+)\s*(?:[:·—–(\[-]|\.(?!\d)|$)/i);
  return m ? Number(m[1]) : null;
}

/** ¿Este nombre entre comillas invertidas es una función que la fase toca? */
export function esFuncion(span) {
  const m = span.match(IDENT);
  if (!m) return null;
  const [, nombre, parentesis] = m;
  if (parentesis !== undefined) return nombre;
  const camel = /\p{Ll}\p{Lu}/u.test(nombre);
  const snake = /_/.test(nombre) && /\p{Ll}/u.test(nombre);
  const mayuscula = /^\p{Lu}\p{Ll}/u.test(nombre);
  return camel || snake || mayuscula ? nombre : null;
}

/** La sección de la fase N: sus líneas fuera de los bloques de código, su línea de ficheros y sus funciones. */
export function faseDelPlan(plan, numero) {
  const lineas = plan.split('\n');
  let fence = null;
  let dentro = false;
  let nivel = 0;
  const texto = [];
  for (const linea of lineas) {
    const abre = linea.match(FENCE);
    if (fence !== null) {
      if (abre && abre[1][0] === fence[0] && abre[1].length >= fence.length && !linea.trim().slice(abre[1].length).trim()) fence = null;
      continue;
    }
    if (abre) {
      fence = abre[1];
      continue;
    }
    const h = linea.match(HEADING);
    if (h) {
      if (dentro && h[1].length <= nivel) break;
      if (!dentro && numeroDeFase(h[2]) === numero) {
        dentro = true;
        nivel = h[1].length;
        continue;
      }
    }
    if (dentro) texto.push(linea);
  }
  if (!dentro) return null;

  let ficheros = null;
  for (let i = 0; i < texto.length; i++) {
    const f = texto[i].match(FILES_LINE);
    if (!f) continue;
    ficheros = rutasDe(f[1]);
    if (!f[1].trim()) {
      let recogidos = 0;
      for (const sigue of texto.slice(i + 1)) {
        const item = sigue.match(LIST_ITEM);
        if (item && !CHECKBOX.test(sigue)) {
          recogidos += 1;
          for (const r of rutasDe(item[1])) if (!ficheros.includes(r)) ficheros.push(r);
          continue;
        }
        if (!sigue.trim() && !recogidos) continue;
        break;
      }
    }
    break;
  }

  const funciones = [];
  for (const linea of texto) {
    if (FILES_LINE.test(linea)) continue;
    for (const m of linea.matchAll(/`([^`]+)`/g)) {
      const nombre = esFuncion(m[1].trim());
      if (nombre && !funciones.includes(nombre)) funciones.push(nombre);
    }
  }
  return { ficheros, funciones };
}

const escapa = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** La primera línea (1, 2…) donde un fichero define esa función, o null. */
export function lineaDe(codigo, nombre) {
  const n = escapa(nombre);
  const fin = '(?![\\p{L}\\p{N}_$])';
  const definiciones = [
    new RegExp(`\\b(?:async\\s+)?def\\s+${n}\\s*\\(`, 'u'),
    new RegExp(`\\bfunction\\s*\\*?\\s*${n}\\s*\\(`, 'u'),
    new RegExp(`\\b(?:const|let|var)\\s+${n}${fin}\\s*=`, 'u'),
    new RegExp(`\\bclass\\s+${n}${fin}`, 'u'),
    new RegExp(`\\bfunc\\s+(?:\\([^)]*\\)\\s*)?${n}\\s*\\(`, 'u'),
  ];
  const lineas = codigo.split('\n');
  for (let i = 0; i < lineas.length; i++) {
    if (definiciones.some((re) => re.test(lineas[i]))) return i + 1;
  }
  return null;
}

/** Las líneas del encargo de la fase, o null si la fase no está o no tiene **Ficheros:**. */
export function encargoDeFase(plan, numero, raiz = process.cwd()) {
  const fase = faseDelPlan(plan, numero);
  if (!fase || fase.ficheros === null) return null;
  const salida = [];
  const encontradas = new Set();
  for (const ruta of fase.ficheros) {
    const abs = join(raiz, ruta);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      salida.push(`${ruta} (nuevo)`);
      continue;
    }
    const codigo = readFileSync(abs, 'utf8');
    const aqui = fase.funciones
      .map((nombre) => ({ nombre, linea: lineaDe(codigo, nombre) }))
      .filter((f) => f.linea !== null)
      .sort((a, b) => a.linea - b.linea);
    if (!aqui.length) salida.push(ruta);
    for (const f of aqui) {
      salida.push(`${ruta} — ${f.nombre} (línea ${f.linea})`);
      encontradas.add(f.nombre);
    }
  }
  for (const nombre of fase.funciones) if (!encontradas.has(nombre)) salida.push(`${nombre} — no encontrada`);
  return salida;
}

function main(argv) {
  const args = [...argv];
  let raiz = process.cwd();
  const r = args.indexOf('--raiz');
  if (r >= 0) {
    raiz = resolve(args[r + 1] ?? '.');
    args.splice(r, 2);
  }
  const [planRuta, faseArg] = args;
  const numero = Number(String(faseArg ?? '').replace(/^fase\s*/i, ''));
  if (!planRuta || !Number.isInteger(numero) || numero < 1) {
    process.stderr.write('Uso: encargo-fase.mjs <plan> <fase> [--raiz <proyecto>]\n');
    return 2;
  }
  const plan = readFileSync(resolve(raiz, planRuta), 'utf8');
  const lineas = encargoDeFase(plan, numero, raiz);
  if (lineas === null) {
    process.stderr.write(`La Fase ${numero} no está en ${planRuta} o no tiene su línea **Ficheros:**.\n`);
    return 1;
  }
  process.stdout.write(lineas.join('\n') + (lineas.length ? '\n' : ''));
  return 0;
}

// Con los enlaces resueltos: ~/.claude/skills es un enlace a las skills del engine.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
