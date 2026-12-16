// Con qué se diseña una feature: Stitch o el lienzo de Claude Design (UC-16802). Solo lee el disco.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { SETTINGS, fail, leerConfiguracion } from './stitch-proyecto.mjs';

export const REGISTRO = 'stitch.json';
const LIENZO = 'claude-design.json';
const PROVEEDORES = new Set(['stitch', 'claude_design']);

// La carpeta de diseño de la feature, relativa a la raíz. El nombre acaba en rutas del disco y de Stitch.
export function carpetaDe(feature) {
  if (typeof feature !== 'string' || !/^[A-Za-z0-9][\w.-]*$/.test(feature)) {
    throw fail(`--feature no vale como nombre de carpeta: «${feature ?? ''}». Usa letras sin tildes, números, guiones y puntos.`, 'USO');
  }
  return `doc/design/${feature}`;
}

// El registro de las pantallas de Stitch de la feature, o null si no hay.
export function leerRegistro(feature, raiz) {
  const ruta = `${carpetaDe(feature)}/${REGISTRO}`;
  if (!existsSync(join(raiz, ruta))) return null;
  let json = null;
  try {
    json = JSON.parse(readFileSync(join(raiz, ruta), 'utf8'));
  } catch { /* se cuenta abajo */ }
  if (json === null || typeof json !== 'object' || Array.isArray(json)) throw fail(`${ruta} no es un registro válido. Arréglalo y repite: no se ha tocado.`, 'REGISTRO');
  return json;
}

function elegir(feature, raiz, config) {
  const carpeta = carpetaDe(feature);
  const apuntado = leerRegistro(feature, raiz)?.proveedor;
  if (apuntado) return [apuntado, `lo dice ${carpeta}/${REGISTRO}`];
  if (existsSync(join(raiz, carpeta, LIENZO))) return ['claude_design', `la feature ya tiene su lienzo: ${carpeta}/${LIENZO}`];
  const [primero] = [config.veg?.providers ?? []].flat();
  if (primero) return [primero, 'es el primero de veg.providers en la configuración'];
  return ['stitch', 'la configuración no tiene veg.providers: se usa el de siempre'];
}

export function proveedorDe({ feature, raiz = process.cwd(), settings = SETTINGS }) {
  const config = leerConfiguracion(resolve(raiz, settings));
  const [proveedor, motivo] = elegir(feature, raiz, config);
  if (!PROVEEDORES.has(proveedor)) throw fail(`No se conoce el proveedor de diseño «${proveedor}» (${motivo}). Vale ${[...PROVEEDORES].join(' o ')}.`, 'PROVEEDOR');
  return { proveedor, motivo, canvas: config.stitch?.projectType === 'canvas' };
}
