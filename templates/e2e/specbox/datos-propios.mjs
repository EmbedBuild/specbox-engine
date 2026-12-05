// Datos propios y mapa de cobertura de SpecBox (UC-14804), como fixtures de Playwright.
//
// En las pruebas del proyecto, en lugar de `@playwright/test`:
//
//   import { expect, test } from './specbox/datos-propios.mjs';
//   test('crea un pedido', async ({ page, datos }) => {
//     await page.getByLabel('Nombre').fill(datos.nombre('pedido'));   // e2e-<único>-pedido
//     …
//   });
//
// `datos.prefijo` es único por prueba y por ejecución: cada prueba crea lo suyo y busca solo lo suyo,
// así que en paralelo no se pisan y dos ejecuciones seguidas sobre la misma base local dan lo mismo
// sin limpiarla a mano.
//
// El mapa: cuando `specbox e2e afectadas` lanza la batería entera pone SPECBOX_E2E_MAPA, y en Chromium
// cada prueba que usa `page` deja qué ficheros del proyecto ejecutó el navegador (cobertura.mjs). La
// orden une las partes en `.quality/e2e/mapa.json` y con él elige las pruebas que recorren los
// ficheros cambiados.

import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import { expect, test as base } from '@playwright/test';

import { archivosRecorridos } from './cobertura.mjs';

export { expect };

const posix = (p) => p.split(sep).join('/');

/** Un prefijo único para los datos de una prueba: `e2e-<tiempo><azar>-<título abreviado>`. */
export function prefijoUnico(titulo = '') {
  const slug = String(titulo)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
    .replace(/-+$/, '');
  return `e2e-${Date.now().toString(36)}${randomBytes(3).toString('hex')}${slug ? `-${slug}` : ''}`;
}

export const test = base.extend({
  // eslint-disable-next-line no-empty-pattern
  datos: async ({}, use, testInfo) => {
    const prefijo = prefijoUnico(testInfo.title);
    await use({
      prefijo,
      nombre: (que = 'dato') => `${prefijo}-${que}`,
      correo: (quien = 'persona') => `${prefijo}-${quien}@e2e.test`,
    });
  },

  page: async ({ page, browserName }, use, testInfo) => {
    const destino = process.env.SPECBOX_E2E_MAPA;
    if (!destino || browserName !== 'chromium') {
      await use(page);
      return;
    }
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await use(page);
    let entradas = [];
    try {
      entradas = await page.coverage.stopJSCoverage();
    } catch {
      // la página ya se cerró: la prueba queda sin parte en el mapa
    }
    const app = testInfo.config.configFile ? dirname(testInfo.config.configFile) : testInfo.config.rootDir;
    const pedir = async (url) => {
      const r = await page.request.get(url, { timeout: 5000 });
      return r.ok() ? r.json() : null;
    };
    const archivos = await archivosRecorridos(entradas, { app, pedir });
    const fichero = posix(relative(app, testInfo.file));
    const titulo = testInfo.titlePath.slice(1).join(' › ');
    const id = createHash('sha256').update(`${fichero}\n${titulo}`).digest('hex').slice(0, 16);
    mkdirSync(destino, { recursive: true });
    writeFileSync(join(destino, `${id}.json`), JSON.stringify({ fichero, titulo, archivos }));
  },
});
