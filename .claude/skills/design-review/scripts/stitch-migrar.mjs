#!/usr/bin/env node
// Pasar una feature del lienzo de Claude Design a Stitch (US-168).
//
// Uso:
//   node stitch-migrar.mjs --comprobar [--feature <feature>] [--settings .claude/settings.local.json] [--texto]
//
// `--comprobar` (UC-16804) dice qué pasaría, sin cambiar ningún fichero ni llamar a Stitch. Sin --feature,
// todas las que tienen `claude-design.json`. Imprime {features, errores}; con --texto, un resumen con una
// línea por pantalla.
//
// Salida: 0 aunque haya artboards que no suben; 1 con un error de uso, de configuración o de registro.

import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { MANIFEST } from './canvas.mjs';
import { comprobacion } from './lib/migracion.mjs';
import { SETTINGS } from './lib/stitch-proyecto.mjs';

const USO = `Uso: node stitch-migrar.mjs --comprobar [--feature <feature>] [--settings ${SETTINGS}] [--texto]`;
const DISENOS = 'doc/design';

const conLienzo = (raiz) => (existsSync(join(raiz, DISENOS)) ? readdirSync(join(raiz, DISENOS)) : [])
  .filter((f) => existsSync(join(raiz, DISENOS, f, MANIFEST))).sort();

function comprobar({ feature, settings }) {
  const raiz = process.cwd();
  const r = { features: [], errores: [] };
  for (const f of feature === undefined ? conLienzo(raiz) : [feature]) {
    try {
      r.features.push(comprobacion({ feature: f, raiz, settings }));
    } catch (e) {
      r.errores.push({ feature: f, motivo: e.message });
    }
  }
  return r;
}

const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function lineaPantalla(p) {
  const vivos = p.artboards.filter((a) => !a.retirado);
  const estados = vivos.flatMap((a) => a.estados);
  const suben = (lista) => `${lista.filter((x) => x.sube).length} de ${lista.length}`;
  return [
    `  ${p.pantalla}`, p.titulo, p.brief ? 'con brief' : 'sin brief', p.direccion ? 'con dirección' : 'sin dirección',
    cuantos(p.verificacion.length, 'verificación', 'verificaciones'),
    `suben ${suben(vivos)} artboards${estados.length ? ` y ${suben(estados)} estados` : ''}`,
  ].join(' · ');
}

function texto({ features, errores }) {
  if (!features.length && !errores.length) return `Ninguna feature de ${DISENOS} tiene ${MANIFEST}.`;
  return features.flatMap((f) => [
    `${f.feature} · ${f.mensaje ?? f.proveedor.accion}`,
    ...f.pantallas.map(lineaPantalla),
    ...f.avisos.map((a) => `  Aviso: ${a}`),
    ...(f.totales ? [`  Total: ${cuantos(f.totales.pantallas, 'pantalla', 'pantallas')}, ${cuantos(f.totales.briefs, 'brief', 'briefs')}, ${cuantos(f.totales.direcciones, 'dirección', 'direcciones')}; suben ${f.totales.suben} de ${f.totales.artboards} artboards y ${cuantos(f.totales.estados, 'estado', 'estados')}. Los documentos y el lienzo de Claude no cambian.`] : []),
  ]).join('\n');
}

function main() {
  let v;
  try {
    v = parseArgs({ options: { comprobar: { type: 'boolean' }, texto: { type: 'boolean' }, feature: { type: 'string' }, settings: { type: 'string' } } }).values;
  } catch (e) {
    console.error(`${e.message}\n${USO}`);
    return 1;
  }
  if (!v.comprobar) {
    console.error(USO);
    return 1;
  }
  const r = comprobar(v);
  console.log(v.texto ? texto(r) : JSON.stringify(r, null, 2));
  for (const { feature, motivo } of r.errores) console.error(`${feature}: ${motivo}`);
  return r.errores.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main();
