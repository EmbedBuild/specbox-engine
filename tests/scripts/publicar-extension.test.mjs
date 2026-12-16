/**
 * UC-12921 AC-03: el workflow que publica la extensión usa la vsce fijada en su package-lock.json, que
 * es la que vigila Dependabot, con el Node que esa versión pide. Antes instalaba en global la última
 * que hubiera ese día, y la ejecutaba con el token del Marketplace.
 *
 * Ejecutar: node --test tests/scripts/publicar-extension.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const leer = (ruta) => readFileSync(join(repoRoot, ruta), 'utf8');

const lineas = leer('.github/workflows/publish-vscode-extension.yml')
  .split(/\r?\n/)
  .filter((linea) => !linea.trim().startsWith('#'));
const vsce = JSON.parse(leer('vscode-extension/package-lock.json')).packages['node_modules/@vscode/vsce'];

test('la publicación no instala vsce en global: npm ci deja la del package-lock.json', () => {
  assert.deepEqual(lineas.filter((l) => /npm (install|i) .*(-g|--global)\b/.test(l)), []);
  assert.ok(lineas.some((l) => /run: npm ci\b/.test(l)), 'las dependencias se instalan con npm ci');
});

// El `--` es para que npx no se quede con las opciones de vsce: sin él, `npx --no vsce --version` da la de npm.
test('cada orden de vsce va con npx --no --, que falla si falta en lugar de bajar otra', () => {
  const ordenes = lineas.filter((l) => /\bvsce (package|publish)\b/.test(l));
  assert.equal(ordenes.length, 4, 'empaquetar y publicar, en estable y en preliminar');
  assert.deepEqual(ordenes.filter((l) => !/^\s*npx --no -- vsce (package|publish)\b/.test(l)), []);
});

test('el Node del workflow es el 22, y la vsce fijada lo admite', () => {
  const [version, ...otras] = lineas.map((l) => l.match(/node-version: *'?"?(\d+)/)?.[1]).filter(Boolean);
  assert.deepEqual([version, otras], ['22', []]);
  const minimo = Number(vsce.engines.node.match(/^>= *(\d+)/)[1]);
  assert.ok(minimo <= Number(version), `vsce ${vsce.version} pide Node ${vsce.engines.node}`);
});
