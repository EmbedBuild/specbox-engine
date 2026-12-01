#!/usr/bin/env node
// Conjunto dorado del revisor de diseño (US-130 · UC-13001): pantallas con veredicto conocido.
//
// Uso:
//   node scripts/design-golden/golden.mjs build   [--set <dir>] [--check]
//   node scripts/design-golden/golden.mjs check   [--set <dir>] [--json] [--min-limpias N] [--min-anclas N]
//   node scripts/design-golden/golden.mjs probe   [<id>…] [--set <dir>] [--playwright <ruta>]
//   node scripts/design-golden/golden.mjs capture <id> [--set <dir>] [--grupo limpias|anclas] [--playwright <ruta>]
//   node scripts/design-golden/golden.mjs freeze  <URL | fichero.html> --id <id> [--set <dir>] [--grupo limpias|anclas]
//                                                 [--replace "antes=>después"]… [--remove <selector>]…
//                                                 [--allow-write <trozo de dirección>]… [--block <trozo>]…
//                                                 [--css <correcciones.css>] [--dos-vistas [--corte <px>]]
//                                                 [--wait <ms>]
//                                                 [--playwright <ruta>]
//   node scripts/design-golden/golden.mjs measure [<id>…] [--set <dir>] [--out <dir>] [--model <modelo>]
//                                                 [--runner cli|recorded] [--recorded <dir>] [--parallel N]
//                                                 [--playwright <ruta>]
//   node scripts/design-golden/golden.mjs report  --from <dir> [--set <dir>] [--previous <dir>]
//
// build    genera una variante por cada defecto del manifiesto (conjunto.json), en variantes/<id>/,
//          y apunta en variantes.json el tipo, el elemento y la huella de cada una. Con --check no
//          escribe: dice si el registro versionado coincide con lo que se generaría.
// check    comprueba el conjunto: catálogo, pantallas limpias con su brief (y su lista de comprobación), sus capturas y su origen,
//          reglas medidas sin hallazgos sin justificar, datos personales, variantes al día y
//          sondeadas, y anclas valoradas.
// probe    sondea las variantes con un navegador y lo apunta en sondeo.json: si el defecto se ve y
//          qué reglas saltan de más respecto a la pantalla limpia. Con ids, solo esas variantes (o
//          las de esas pantallas).
// capture  captura una pantalla a los anchos del conjunto y guarda lo que dicen las reglas medidas.
// freeze   congela una página en un HTML sin scripts, con sus recursos al lado (lib/freeze.mjs). Si la
//          pantalla tiene un `correcciones.css` a su lado, lo añade al final de su hoja de estilos. Con
//          --dos-vistas guarda la disposición ancha y la estrecha en el mismo HTML, cada una visible en
//          su ancho: para las aplicaciones que cambian de disposición con código y no solo con CSS.
// measure  (UC-13002) pasa al revisor aislado por cada pantalla (limpias, variantes y anclas
//          valoradas): una carpeta con nombre opaco por caso, las reglas de verify con sus capturas y el
//          revisor con la CLI de Claude Code sin interfaz (lib/reviewer.mjs), o revisiones grabadas con
//          --runner recorded. Apunta cada caso en results.jsonl y la medición en meta.json (modelo,
//          rúbrica, encargo, fecha y tokens); es reanudable. Por defecto en mediciones/<fecha>-<modelo>.
// reparse  (UC-13303) vuelve a leer las revisiones guardadas de una medición (--from) con el lector de
//          hoy y rehace results.jsonl y el informe, sin lanzar al revisor ni medir otra vez.
// report   las cifras de una medición (lib/metrics.mjs) en report.md y metricas.json: falsas alarmas,
//          detección por tipo, reglas frente a revisor, acuerdo con las anclas y la comparación con la
//          medición anterior (la carpeta hermana más reciente, o --previous). Lee adjudicacion.json.
//
// Sin dependencias: build y check solo usan Node. probe, capture y freeze usan el Playwright que se
// les indique (--playwright o SPECBOX_PLAYWRIGHT), como verify.
//
// Salida: 0 bien · 1 el conjunto no cumple o hubo un error · 2 falta Playwright.

import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { TYPES, applyDefect, defectElement } from './lib/inject.mjs';
import { numbersIn } from '../../.claude/skills/design-review/scripts/verify.mjs';
import { checkChecklist } from '../../.claude/skills/design-review/scripts/checklist.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SET = resolve(HERE, '../../doc/research/design-review-benchmark/golden');

/** Los ocho nombres que pide el criterio AC-03, por id del catálogo. */
export const REQUIRED_TYPES = {
  desbordamiento: 'Desbordamiento horizontal',
  contraste: 'Contraste insuficiente',
  'area-pulsacion': 'Área de pulsación pequeña',
  desalineado: 'Elementos desalineados',
  'texto-cortado': 'Texto cortado',
  'foco-no-visible': 'Foco no visible',
  'cifra-sin-fuente': 'Cifra que no sale del brief',
  'marca-plantilla': 'Marca de plantilla',
};
export const RATINGS = ['excelente', 'aceptable', 'mala'];
const ID_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Lee el manifiesto y el catálogo de un conjunto. */
export function loadSet(setDir = DEFAULT_SET) {
  const dir = resolve(setDir);
  const manifestPath = join(dir, 'conjunto.json');
  const catalogPath = join(dir, 'defectos.json');
  if (!existsSync(manifestPath)) throw new Error(`No existe ${manifestPath}`);
  if (!existsSync(catalogPath)) throw new Error(`No existe ${catalogPath}`);
  const manifest = readJson(manifestPath);
  const catalog = readJson(catalogPath);
  return {
    dir,
    manifest,
    catalog,
    widths: Array.isArray(manifest.anchos) && manifest.anchos.length ? manifest.anchos : [1440, 390],
    clean: Array.isArray(manifest.limpias) ? manifest.limpias : [],
    anchors: Array.isArray(manifest.anclas) ? manifest.anclas : [],
  };
}

const screenFile = (set, group, id) => join(set.dir, group, id, 'pantalla.html');

/** Los anchos de un conjunto, aunque todavía no tenga manifiesto (al congelar su primera pantalla). */
function loadWidths(setDir) {
  const manifest = join(resolve(setDir), 'conjunto.json');
  const widths = existsSync(manifest) ? readJson(manifest).anchos : null;
  return Array.isArray(widths) && widths.length ? widths : [1440, 390];
}

/**
 * Calcula las variantes del conjunto, sin escribir nada.
 * @returns {{registry: object, files: Array<{path: string, html: string}>}}
 */
export function planVariants(set) {
  const names = Object.fromEntries((set.catalog.defectos || []).map((d) => [d.id, d.nombre]));
  const variantes = [];
  const files = [];
  for (const screen of set.clean) {
    const source = screenFile(set, 'limpias', screen.id);
    if (!existsSync(source)) throw new Error(`Falta la pantalla limpia ${source}`);
    const html = readFileSync(source, 'utf8');
    const seen = new Set();
    for (const defect of screen.defectos || []) {
      if (seen.has(defect.tipo)) throw new Error(`La pantalla «${screen.id}» repite el defecto «${defect.tipo}»`);
      seen.add(defect.tipo);
      let variant;
      try {
        variant = applyDefect(html, defect);
      } catch (e) {
        throw new Error(`${screen.id} · ${defect.tipo}: ${e.message}`);
      }
      const id = `${screen.id}--${defect.tipo}`;
      const fichero = `variantes/${id}/pantalla.html`;
      files.push({ path: join(set.dir, fichero), html: variant, assets: join(set.dir, 'limpias', screen.id, 'recursos') });
      variantes.push({
        id,
        limpia: screen.id,
        tipo: defect.tipo,
        nombre: names[defect.tipo] || defect.tipo,
        elemento: defectElement(defect),
        fichero,
        sha256: sha256(variant),
        bytes: Buffer.byteLength(variant, 'utf8'),
      });
    }
  }
  return { registry: { version: 1, variantes }, files };
}

const registryText = (registry) => `${JSON.stringify(registry, null, 2)}\n`;

/**
 * Genera las variantes. Con `checkOnly` no escribe y dice si el registro versionado está al día.
 * @returns {{total: number, al_dia: boolean, registro: string}}
 */
export function buildVariants(setDir = DEFAULT_SET, { checkOnly = false } = {}) {
  const set = loadSet(setDir);
  const { registry, files } = planVariants(set);
  const registryPath = join(set.dir, 'variantes.json');
  const text = registryText(registry);
  const current = existsSync(registryPath) ? readFileSync(registryPath, 'utf8') : null;
  if (!checkOnly) {
    const out = join(set.dir, 'variantes');
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    for (const f of files) {
      // Cada variante es una carpeta que se puede copiar sola: su HTML y los recursos de su limpia.
      mkdirSync(dirname(f.path), { recursive: true });
      writeFileSync(f.path, f.html);
      if (existsSync(f.assets)) cpSync(f.assets, join(dirname(f.path), 'recursos'), { recursive: true });
    }
    writeFileSync(registryPath, text);
  }
  return { total: registry.variantes.length, al_dia: current === text, registro: registryPath };
}

// ── Comprobación del conjunto ────────────────────────────────────────────

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// Un teléfono español de nueve cifras; no un importe ni un identificador más largo.
const PHONE_RE = /(?<!\d)(?<!\d[.,])(?:\+34[ .-]?|0034[ .-]?)?[6789]\d{2}(?:[ .-]?\d{3}){2}(?!\d)(?![.,]\d)/g;

/** El texto que ve una persona: sin hojas de estilo, sin scripts, sin etiquetas y sin URI de datos. */
export function visibleText(html) {
  return html
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9=-]+)*,[^\s"')]+/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

// Lo que un enlace lleva aunque no se vea: el revisor lee el HTML entero. Un perfil personal en una
// red social y el correo de un `mailto:`; no las páginas de compartir de esas redes.
const PROFILE_RE = /https?:\/\/(?:[a-z]+\.)?(?:linkedin\.com\/(?:in|pub)\/|(?:twitter|x|instagram|facebook|threads)\.(?:com|net)\/(?!(?:share|sharer|intent|home)\b)|tiktok\.com\/@)[^\s"'<>)]+/gi;
const MAILTO_RE = /mailto:([^"'?\s>]+)/gi;

/** Las cifras visibles de una pantalla que no aparecen en su brief (como las cuenta verify: «4.800 €» → «4800€»). */
export function figuresWithoutSource(html, brief) {
  const inBrief = new Set(numbersIn(brief));
  return numbersIn(visibleText(html)).filter((n) => !inBrief.has(n) && !inBrief.has(n.replace(/[%€]$/, '')));
}

/** Correos y teléfonos del texto visible, y perfiles personales y correos de los enlaces de una pantalla. */
export function personalData(html) {
  const text = visibleText(html);
  const markup = html.replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const links = [...(markup.match(PROFILE_RE) || []), ...[...markup.matchAll(MAILTO_RE)].map((m) => m[1])];
  return [...new Set([...(text.match(EMAIL_RE) || []), ...(text.match(PHONE_RE) || []), ...links].map((s) => s.trim()))];
}

/**
 * Lo que una vista congelada pediría a la red al pintarse: hojas de estilo, imágenes, fuentes o
 * marcos de fuera. Un enlace que se pulsa (<a href>) no carga nada y no cuenta.
 */
export function externalLoads(html) {
  const found = new Set();
  const noComments = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of noComments.match(/<(?:link|img|source|video|audio|iframe|embed|object|use|image)\b[^>]*>/gi) || []) {
    if (/^<link\b/i.test(tag) && !/\brel\s*=\s*["']?[^"'>]*(?:stylesheet|preload|icon|modulepreload)/i.test(tag)) continue;
    for (const m of tag.matchAll(/\b(?:src|href|srcset|data|poster|xlink:href)\s*=\s*["']\s*((?:https?:)?\/\/[^"'\s]+)/gi)) found.add(m[1]);
  }
  for (const m of noComments.matchAll(/url\(\s*["']?\s*((?:https?:)?\/\/[^"')\s]+)/gi)) found.add(m[1]);
  for (const m of noComments.matchAll(/@import\s+["']\s*((?:https?:)?\/\/[^"'\s]+)/gi)) found.add(m[1]);
  return [...found];
}

function unjustified(findings, justified) {
  return (findings || []).filter((f) => !(justified || []).some((j) => j.regla === f.regla
    && (!j.selector || j.selector === f.selector) && typeof j.motivo === 'string' && j.motivo.trim().length >= 10));
}

/** Lo que el sondeo (sondeo.json) dice de cada variante del registro. */
function probeErrors(set, registry, catalog) {
  const errors = [];
  const path = join(set.dir, 'sondeo.json');
  if (!existsSync(path)) return ['variantes: falta sondeo.json (ejecuta probe)'];
  const probed = readJson(path).variantes || {};
  for (const variant of registry.variantes) {
    const p = probed[variant.id];
    if (!p || p.sha256 !== variant.sha256) {
      errors.push(`variantes/${variant.id}: sin sondear desde su último cambio (ejecuta probe)`);
      continue;
    }
    const expected = catalog.get(variant.tipo)?.regla_esperada || null;
    const fired = Object.keys(p.reglas_nuevas || {});
    // Un defecto que no se ve (un área de pulsación pequeña en un botón sin borde) vale si lo mide su regla.
    const seen = Array.isArray(p.visible) && p.visible.length > 0;
    if (!seen && !(expected && fired.includes(expected))) errors.push(`variantes/${variant.id}: el defecto no cambia la pantalla a ningún ancho ni lo mide ninguna regla`);
    if (expected && !fired.includes(expected)) errors.push(`variantes/${variant.id}: no salta la regla «${expected}» que su tipo espera`);
    const extra = fired.filter((r) => r !== expected);
    if (extra.length) errors.push(`variantes/${variant.id}: el defecto dispara además ${extra.map((r) => `«${r}»`).join(', ')}: no es un único defecto`);
  }
  return errors;
}

function checkScreen(set, group, screen, errors) {
  const where = `${group}/${screen.id}`;
  if (!ID_RE.test(String(screen.id || ''))) {
    errors.push(`${where}: el id solo lleva minúsculas, cifras y guiones`);
    return null;
  }
  const file = screenFile(set, group, screen.id);
  if (!existsSync(file)) {
    errors.push(`${where}: falta pantalla.html`);
    return null;
  }
  const html = readFileSync(file, 'utf8');
  if (/<script\b/i.test(html.replace(/<!--[\s\S]*?-->/g, ''))) errors.push(`${where}: la vista congelada lleva scripts`);
  const loads = externalLoads(html);
  if (loads.length) errors.push(`${where}: la vista congelada carga recursos de fuera: ${loads.slice(0, 3).join(', ')}${loads.length > 3 ? '…' : ''}`);
  const brief = join(set.dir, group, screen.id, 'brief.md');
  if (!existsSync(brief) || readFileSync(brief, 'utf8').trim().length < 200) {
    errors.push(`${where}: falta su brief (brief.md)`);
  } else {
    // Cada brief lleva su lista de comprobación, escrita a partir del brief (US-133 · UC-13301).
    const problems = checkChecklist(readFileSync(brief, 'utf8'));
    if (problems.length) {
      errors.push(`${where}: la lista de comprobación del brief no pasa · ${problems.slice(0, 3).map((e) => e.message).join(' · ')}${problems.length > 3 ? ` (y ${problems.length - 3} más)` : ''}`);
    }
  }
  // Las capturas se guardan con las pantallas limpias; una ancla se valora abriendo su HTML.
  for (const w of group === 'limpias' ? set.widths : []) {
    if (!existsSync(join(set.dir, group, screen.id, `pantalla-${w}.webp`))) errors.push(`${where}: falta la captura a ${w} px`);
  }
  if (!screen.origen || !String(screen.origen.producto || '').trim() || !String(screen.origen.version || '').trim()) {
    errors.push(`${where}: falta de qué producto y de qué versión sale (origen)`);
  }
  const allowed = new Set((screen.datos_publicos || []).filter((d) => String(d.motivo || '').trim().length >= 10).map((d) => d.valor));
  const personal = personalData(html).filter((v) => !allowed.has(v));
  if (personal.length) errors.push(`${where}: posibles datos personales sin declarar: ${personal.join(', ')}`);
  return html;
}

/**
 * Comprueba el conjunto. No mide con navegador: lee lo que dejó `capture` en reglas.json.
 * @returns {{ok: boolean, errores: string[], avisos: string[], resumen: object}}
 */
export function checkSet(setDir = DEFAULT_SET, { minClean = 12, minAnchors = 6, minDefects = 2, requireProbe = true } = {}) {
  const errores = [];
  const avisos = [];
  const set = loadSet(setDir);

  // Catálogo: los ocho tipos del criterio, con su nombre y su cambio.
  const catalog = new Map((set.catalog.defectos || []).map((d) => [d.id, d]));
  for (const [id, nombre] of Object.entries(REQUIRED_TYPES)) {
    const entry = catalog.get(id);
    if (!entry) errores.push(`catálogo: falta el tipo «${nombre}» (${id})`);
    else if (!String(entry.nombre || '').trim() || !String(entry.cambio || '').trim()) errores.push(`catálogo: «${id}» no dice su nombre o su cambio`);
  }
  for (const id of catalog.keys()) if (!TYPES.includes(id)) errores.push(`catálogo: «${id}» no tiene inyector`);

  // Pantallas limpias.
  if (set.clean.length < minClean) errores.push(`limpias: hay ${set.clean.length} y hacen falta al menos ${minClean}`);
  const ids = new Set();
  for (const screen of set.clean) {
    if (ids.has(screen.id)) errores.push(`limpias/${screen.id}: id repetido`);
    ids.add(screen.id);
    if (checkScreen(set, 'limpias', screen, errores) === null) continue;
    const defects = screen.defectos || [];
    const kinds = new Set(defects.map((d) => d.tipo));
    if (kinds.size < minDefects) errores.push(`limpias/${screen.id}: lleva ${kinds.size} defectos y hacen falta al menos ${minDefects}`);
    const rules = join(set.dir, 'limpias', screen.id, 'reglas.json');
    if (!existsSync(rules)) {
      errores.push(`limpias/${screen.id}: falta reglas.json (lo que dicen las reglas medidas; lo escribe capture)`);
    } else {
      for (const f of unjustified(readJson(rules).hallazgos, screen.justificados)) {
        errores.push(`limpias/${screen.id}: hallazgo sin justificar · ${f.regla} en ${f.selector}`);
      }
    }
    // Una cifra inyectada que ya está en el brief o en la pantalla sí tendría fuente: no sería el defecto.
    const briefPath = join(set.dir, 'limpias', screen.id, 'brief.md');
    const htmlPath = join(set.dir, 'limpias', screen.id, 'pantalla.html');
    for (const d of defects.filter((x) => x.tipo === 'cifra-sin-fuente' && existsSync(briefPath) && existsSync(htmlPath))) {
      const known = new Set([...numbersIn(readFileSync(briefPath, 'utf8')), ...numbersIn(visibleText(readFileSync(htmlPath, 'utf8')))]);
      const injected = numbersIn(d.hasta || '').filter((n) => !numbersIn(d.desde || '').includes(n));
      for (const n of injected.filter((x) => known.has(x))) {
        errores.push(`limpias/${screen.id}: la cifra inyectada ${n} ya está en el brief o en la pantalla, así que tendría fuente`);
      }
    }
    // Una pantalla limpia no enseña ninguna cifra que su brief no recoja (UC-13004): si no, el revisor
    // la castiga con razón (criterio 1 de la rúbrica) y la falsa alarma sería del conjunto.
    if (existsSync(briefPath) && existsSync(htmlPath)) {
      const missing = figuresWithoutSource(readFileSync(htmlPath, 'utf8'), readFileSync(briefPath, 'utf8'));
      if (missing.length) errores.push(`limpias/${screen.id}: su brief no recoge ${missing.length} cifra${missing.length === 1 ? '' : 's'} que la pantalla enseña: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? '…' : ''}`);
    }
  }

  // Variantes: el registro versionado coincide con lo que se generaría hoy, y cada una está
  // sondeada: su defecto se ve y solo salta de más la regla que el catálogo espera.
  let variants = 0;
  try {
    const { registry } = planVariants(set);
    variants = registry.variantes.length;
    const registryPath = join(set.dir, 'variantes.json');
    if (!existsSync(registryPath)) errores.push('variantes: falta variantes.json (ejecuta build)');
    else if (readFileSync(registryPath, 'utf8') !== registryText(registry)) errores.push('variantes: variantes.json no está al día (ejecuta build)');
    if (requireProbe) errores.push(...probeErrors(set, registry, catalog));
  } catch (e) {
    errores.push(`variantes: ${e.message}`);
  }

  // Anclas valoradas por el propietario del producto.
  let rated = 0;
  for (const anchor of set.anchors) {
    if (ids.has(anchor.id)) errores.push(`anclas/${anchor.id}: id repetido`);
    ids.add(anchor.id);
    checkScreen(set, 'anclas', anchor, errores);
    if (anchor.valoracion === null || anchor.valoracion === undefined) continue;
    if (!RATINGS.includes(anchor.valoracion)) errores.push(`anclas/${anchor.id}: valoración «${anchor.valoracion}» no es ${RATINGS.join(', ')}`);
    else if (String(anchor.motivo || '').trim().length < 10) errores.push(`anclas/${anchor.id}: la valoración no lleva su línea de motivo`);
    else rated++;
  }
  if (rated < minAnchors) errores.push(`anclas: hay ${rated} valoradas por el propietario y hacen falta al menos ${minAnchors}`);
  const pending = set.anchors.length - rated;
  if (pending > 0) avisos.push(`anclas: ${pending} candidatas sin valorar`);

  return {
    ok: errores.length === 0,
    errores,
    avisos,
    resumen: { limpias: set.clean.length, variantes: variants, anclas: set.anchors.length, anclas_valoradas: rated, tipos: catalog.size },
  };
}

// ── CLI ──────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = { replace: [], remove: [], allowWrites: [], block: [] };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--set') args.set = next();
    else if (a === '--check') args.check = true;
    else if (a === '--json') args.json = true;
    else if (a === '--all') args.all = true;
    else if (a === '--id') args.id = next();
    else if (a === '--grupo') args.group = next();
    else if (a === '--playwright') args.playwright = next();
    else if (a === '--replace') args.replace.push(next());
    else if (a === '--remove') args.remove.push(next());
    else if (a === '--allow-write') args.allowWrites.push(next());
    else if (a === '--block') args.block.push(next());
    else if (a === '--css') args.css = next();
    else if (a === '--dos-vistas') args.views = 2;
    else if (a === '--corte') args.cut = Number(next());
    else if (a === '--wait') args.wait = Number(next());
    else if (a === '--min-limpias') args.minClean = Number(next());
    else if (a === '--min-anclas') args.minAnchors = Number(next());
    else if (a === '--out') args.out = next();
    else if (a === '--from') args.from = next();
    else if (a === '--previous') args.previous = next();
    else if (a === '--model') args.model = next();
    else if (a === '--runner') args.runner = next();
    else if (a === '--recorded') args.recorded = next();
    else if (a === '--parallel') args.parallel = Number(next());
    else rest.push(a);
  }
  [args.command, args.target] = rest;
  args.ids = rest.slice(1);
  return args;
}

const USAGE = 'Uso: node scripts/design-golden/golden.mjs build|check|probe|capture|freeze|measure|report|reparse … (ver la cabecera del fichero)';

function engineVersion() {
  const file = resolve(fileURLToPath(import.meta.url), '../../../ENGINE_VERSION.yaml');
  return existsSync(file) ? (readFileSync(file, 'utf8').match(/^version:\s*"?([\w.-]+)"?/m) || [])[1] || null : null;
}

/** Calcula las cifras de una carpeta de medición y escribe report.md y metricas.json a su lado. */
export async function writeReport(from, { set = DEFAULT_SET, previous } = {}) {
  const { readResults } = await import('./lib/reviewer.mjs');
  const { computeMetrics, findPrevious, renderReport, summary } = await import('./lib/metrics.mjs');
  const meta = readJson(join(from, 'meta.json'));
  const adjudicationPath = join(from, 'adjudicacion.json');
  const adjudication = existsSync(adjudicationPath) ? readJson(adjudicationPath) : {};
  const metrics = computeMetrics(readResults(from), loadSet(set).catalog, adjudication);
  const prev = previous ? readJson(join(previous, 'metricas.json')) : findPrevious(from);
  writeFileSync(join(from, 'report.md'), renderReport({ meta, metrics, previous: prev }));
  writeFileSync(join(from, 'metricas.json'), JSON.stringify(summary(meta, metrics), null, 2) + '\n');
  return { meta, metrics, previous: prev };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const set = args.set || DEFAULT_SET;
  const playwright = args.playwright || process.env.SPECBOX_PLAYWRIGHT;
  const group = args.group || 'limpias';
  if (!['limpias', 'anclas'].includes(group)) throw new Error(`--grupo es limpias o anclas, no «${group}»`);

  if (args.command === 'build') {
    const r = buildVariants(set, { checkOnly: Boolean(args.check) });
    if (args.check) {
      console.log(r.al_dia ? `variantes al día: ${r.total}` : `variantes.json no coincide con lo que se generaría (${r.total} variantes): ejecuta build`);
      process.exit(r.al_dia ? 0 : 1);
    }
    console.log(`${r.total} variantes generadas · registro: ${r.registro}`);
    return;
  }
  if (args.command === 'check') {
    const opts = {};
    if (Number.isFinite(args.minClean)) opts.minClean = args.minClean;
    if (Number.isFinite(args.minAnchors)) opts.minAnchors = args.minAnchors;
    const r = checkSet(set, opts);
    if (args.json) console.log(JSON.stringify(r, null, 2));
    else {
      const s = r.resumen;
      console.log(`conjunto dorado · ${s.limpias} limpias · ${s.variantes} variantes · ${s.anclas_valoradas} de ${s.anclas} anclas valoradas · ${s.tipos} tipos de defecto`);
      for (const e of r.errores) console.log(`  ✘ ${e}`);
      for (const a of r.avisos) console.log(`  · ${a}`);
      console.log(r.ok ? '  ✓ el conjunto cumple' : `  ${r.errores.length} cosas por resolver`);
    }
    process.exit(r.ok ? 0 : 1);
  }
  if (args.command === 'probe') {
    const { probeSet } = await import('./lib/probe.mjs');
    const r = await probeSet(loadSet(set), { playwright, only: args.ids.length ? args.ids : undefined, log: (line) => console.log(`  ${line}`) });
    console.log(`${r.sondeadas} variantes sondeadas · registro: ${r.path}`);
    return;
  }
  if (args.command === 'capture') {
    if (!args.target) throw new Error(USAGE);
    const { captureScreen } = await import('./lib/probe.mjs');
    const r = await captureScreen(loadSet(set), args.target, { group, playwright });
    const total = r.hallazgos.length;
    console.log(`${group}/${args.target} · medida a ${Object.keys(r.anchos).join(' y ')} px · ${total} hallazgo${total === 1 ? '' : 's'} de las reglas`);
    // Por regla, con los tres primeros sitios: una pantalla real puede dar decenas del mismo tipo.
    for (const [regla, n] of Object.entries(r.por_regla).filter(([, count]) => count)) {
      console.log(`  ${regla}: ${n}`);
      for (const f of r.hallazgos.filter((x) => x.regla === regla).slice(0, args.all ? Infinity : 3)) console.log(`    ${f.selector} · ${f.detalle || ''}`);
    }
    return;
  }
  if (args.command === 'freeze') {
    if (!args.target || !args.id) throw new Error(USAGE);
    const { freeze } = await import('./lib/freeze.mjs');
    const replacements = args.replace.map((r) => {
      const at = r.indexOf('=>');
      if (at < 1) throw new Error(`--replace espera "antes=>después", no «${r}»`);
      return [r.slice(0, at), r.slice(at + 2)];
    });
    const folder = join(resolve(set), group, args.id);
    // Las correcciones de la pantalla: las que se indiquen o las que ya tenga guardadas a su lado.
    const fixes = args.css ? resolve(args.css) : join(folder, 'correcciones.css');
    const css = existsSync(fixes) ? readFileSync(fixes, 'utf8') : '';
    if (args.css && !css) throw new Error(`No existe ${args.css}`);
    const r = await freeze({
      target: args.target, out: folder, playwright, replacements, remove: args.remove, allowWrites: args.allowWrites, block: args.block, css,
      views: args.views || 1, ...(Number.isFinite(args.cut) ? { cut: args.cut } : {}),
      wait: Number.isFinite(args.wait) ? args.wait : 0, widths: [...loadWidths(set)].reverse(),
    });
    console.log(`${group}/${args.id} · congelada en ${r.file} · ${r.bytes} bytes de HTML · ${r.recursos} recursos (${Math.round(r.peso_recursos / 1024)} KB)`);
    for (const aviso of r.avisos) console.log(`  · ${aviso}`);
    return;
  }
  if (args.command === 'measure') {
    const { cliRunner, measure, measureRules, recordedRunner } = await import('./lib/reviewer.mjs');
    const kind = args.runner || 'cli';
    if (!['cli', 'recorded'].includes(kind)) throw new Error(`--runner es cli o recorded, no «${kind}»`);
    if (kind === 'recorded' && !args.recorded) throw new Error('--runner recorded necesita --recorded <carpeta con <id>.md>');
    const loaded = loadSet(set);
    buildVariants(set); // las variantes no se versionan: se generan antes de medir
    const registry = readJson(join(loaded.dir, 'variantes.json'));
    const label = kind === 'recorded' ? 'grabado' : (args.model || 'modelo-por-defecto');
    const out = resolve(args.out || join(loaded.dir, 'mediciones', `${new Date().toISOString().slice(0, 10)}-${label.replace(/[^\w.-]+/g, '-')}`));
    const pw = (await import('../../.claude/skills/design-review/scripts/verify.mjs')).loadPlaywright(playwright);
    if (!pw) console.log('  · sin Playwright: el revisor trabaja sin capturas y no se miden las reglas (el informe lo dice)');
    const r = await measure({
      set: loaded, registry, out,
      runner: kind === 'recorded' ? recordedRunner(resolve(args.recorded)) : cliRunner({ model: args.model }),
      rules: pw ? (dir, caso) => measureRules(dir, { playwright, selector: caso.grupo === 'variante' ? caso.elemento : null }) : null,
      only: args.ids.length ? args.ids : undefined,
      parallel: Number.isFinite(args.parallel) ? args.parallel : 2,
      meta: { modelo: args.model || null, runner: kind, engine: engineVersion() },
      log: (line) => console.log(line),
    });
    const { metrics } = await writeReport(out, { set });
    console.log(`medición en ${out} · ${r.meta.casos.total} casos · ${r.meta.tokens.total.toLocaleString('es-ES')} tokens · carpetas del revisor en ${r.casos}`);
    console.log(`  falsas alarmas ${metrics.falsas_alarmas.n}/${metrics.falsas_alarmas.de} · detección de la verificación ${metrics.deteccion_verificacion.n}/${metrics.deteccion_verificacion.de} · del revisor solo ${metrics.deteccion.n}/${metrics.deteccion.de} (dudosas ${metrics.deteccion.dudosos}) · anclas ${metrics.anclas.n}/${metrics.anclas.de}`);
    return;
  }
  if (args.command === 'report') {
    if (!args.from) throw new Error('report necesita --from <carpeta de la medición>');
    const from = resolve(args.from);
    const { metrics, previous } = await writeReport(from, { set, previous: args.previous ? resolve(args.previous) : undefined });
    console.log(`informe en ${join(from, 'report.md')}${previous ? ` · comparado con la medición del ${previous.meta.fecha.slice(0, 10)}` : ' · primera medición'}`);
    console.log(`  falsas alarmas ${metrics.falsas_alarmas.n}/${metrics.falsas_alarmas.de} · detección de la verificación ${metrics.deteccion_verificacion.n}/${metrics.deteccion_verificacion.de} · del revisor solo ${metrics.deteccion.n}/${metrics.deteccion.de} (dudosas ${metrics.deteccion.dudosos}) · anclas ${metrics.anclas.n}/${metrics.anclas.de}`);
    return;
  }
  if (args.command === 'reparse') {
    // UC-13303: vuelve a leer las revisiones guardadas y rehace results.jsonl y el informe, sin revisor ni navegador.
    if (!args.from) throw new Error('reparse necesita --from <carpeta de la medición>');
    const from = resolve(args.from);
    const { reparse } = await import('./lib/reviewer.mjs');
    const loaded = loadSet(set);
    const lines = reparse({ set: loaded, registry: readJson(join(loaded.dir, 'variantes.json')), out: from });
    const { metrics } = await writeReport(from, { set, previous: args.previous ? resolve(args.previous) : undefined });
    console.log(`releídas ${lines.length} revisiones en ${from}`);
    console.log(`  falsas alarmas ${metrics.falsas_alarmas.n}/${metrics.falsas_alarmas.de} · detección de la verificación ${metrics.deteccion_verificacion.n}/${metrics.deteccion_verificacion.de} · del revisor solo ${metrics.deteccion.n}/${metrics.deteccion.de} · anclas ${metrics.anclas.n}/${metrics.anclas.de}`);
    return;
  }
  throw new Error(USAGE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((e) => {
    console.error(`golden: ${e.message}`);
    process.exit(e.code === 'NO_PLAYWRIGHT' ? 2 : 1);
  });
}
