#!/usr/bin/env node
// Pasar una feature del lienzo de Claude Design a Stitch (US-168).
//
// Uso:
//   node stitch-migrar.mjs --comprobar [--feature <feature>] [--settings .claude/settings.local.json] [--texto]
//   node stitch-migrar.mjs --feature <feature> [--settings S] [--design-md <ruta>] [--sin-los-que-faltan] [--texto]
//
// `--comprobar` (UC-16804) dice qué pasaría, sin cambiar ningún fichero ni llamar a Stitch. Sin --feature,
// todas las que tienen `claude-design.json`. Imprime {features, errores}; con --texto, un resumen con una
// línea por pantalla.
//
// Sin `--comprobar` migra la feature (UC-16805): sube sus artboards y sus estados con lo que cargan, pone sus
// marcos y, si ha subido todo, la deja en Stitch. Con algo sin subir sigue con Claude Design, y la misma
// orden sube solo lo que falta. No pisa lo que alguien haya cambiado en Stitch. --sin-los-que-faltan migra
// aunque a algún artboard le falte un fichero en el disco; --design-md deja al día el DESIGN.md de Stitch.
// Imprime {feature, estado, mensaje, proveedor, proyecto, subidos, ya_estaban, no_subidos, avisos}.
//
// Salida: 0 hecho, o con --comprobar aunque haya artboards que no suben · 1 error, o algo sin subir ·
// 2 falta la herramienta o la sesión (imprime `motivo` y `orden`).

import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { MANIFEST } from './canvas.mjs';
import { comprobacion, migrar } from './lib/migracion.mjs';
import { SETTINGS } from './lib/stitch-proyecto.mjs';

const USO = `Uso: node stitch-migrar.mjs --comprobar [--feature <feature>] [--settings ${SETTINGS}] [--texto]
     node stitch-migrar.mjs --feature <feature> [--settings S] [--design-md <ruta>] [--sin-los-que-faltan] [--texto]`;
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

function textoMigrar(r) {
  const linea = ({ id, estado, titulo, motivo }) => `${id}${estado === undefined ? '' : `, estado «${estado}»`}${titulo ? ` (${titulo})` : ''}${motivo ? `: ${motivo}` : ''}`;
  return [
    `${r.feature} · ${r.estado} · ${r.mensaje}`,
    ...(r.proyecto ? [`  Proyecto: ${r.proyecto.url}`] : []),
    ...r.subidos.map((x) => `  Subido: ${linea(x)}`),
    ...(r.ya_estaban.length ? [`  Ya estaban: ${r.ya_estaban.length}`] : []),
    ...r.no_subidos.map((x) => `  Sin subir: ${linea(x)}`),
    ...r.avisos.map((a) => `  Aviso: ${a}`),
    ...(r.orden ? [`  Antes de repetir, lanza: ${r.orden}`] : []),
  ].join('\n');
}

const imprimir = (r, enTexto) => console.log(enTexto ?? JSON.stringify(r, null, 2));

function lanzarMigrar({ texto: conTexto, 'design-md': designMd, 'sin-los-que-faltan': sinLosQueFaltan, feature, settings }) {
  try {
    const r = migrar({ feature, settings, designMd, sinLosQueFaltan });
    imprimir(r, conTexto ? textoMigrar(r) : undefined);
    return r.estado === 'sin terminar' ? 1 : 0;
  } catch (e) {
    if (e.comprobacion) {
      imprimir(e.comprobacion);
      return 2;
    }
    console.error(`${feature}: ${e.message}`);
    if (e.remediation) console.error(`Qué hacer, según la herramienta: ${e.remediation}`);
    return 1;
  }
}

function main() {
  let v;
  try {
    v = parseArgs({
      options: {
        comprobar: { type: 'boolean' }, texto: { type: 'boolean' }, feature: { type: 'string' }, settings: { type: 'string' },
        'design-md': { type: 'string' }, 'sin-los-que-faltan': { type: 'boolean' },
      },
    }).values;
  } catch (e) {
    console.error(`${e.message}\n${USO}`);
    return 1;
  }
  if (!v.comprobar && v.feature !== undefined) return lanzarMigrar(v);
  if (!v.comprobar) {
    console.error(USO);
    return 1;
  }
  const r = comprobar(v);
  imprimir(r, v.texto ? texto(r) : undefined);
  for (const { feature, motivo } of r.errores) console.error(`${feature}: ${motivo}`);
  return r.errores.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main();
