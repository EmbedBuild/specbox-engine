/**
 * UC-14801 (EP-23 · US-148): sensores comunes de pantalla para la e2e del proyecto.
 *
 * - AC-01: una pantalla que desborda 4 px a 390 hace fallar el sensor de desborde, con el ancho, el
 *   elemento más ancho y los píxeles, medidos sobre la página entera (el documento no se desplaza).
 * - AC-02: al cerrar un diálogo que deja el foco en el cuerpo, el sensor de foco falla y nombra el
 *   diálogo; si el foco vuelve al control que lo abrió, queda en verde.
 * - AC-03: un elemento importante fuera de la ventana de 1440×900 o con el texto cortado hace fallar
 *   el sensor, con su nombre, el ancho y el motivo; solo se mide en los anchos donde existe.
 * - AC-04: un control táctil de 40 px con un mínimo de 44 falla; con 44 px, verde. El mínimo sale del
 *   proyecto (`specbox.sensores.tactilMinimo` en .claude/settings.json).
 * - AC-05: el recorrido 320, 360, 390, 1280 y 1440 en Chromium y en WebKit tarda menos de 15 s por
 *   pantalla (mediana de 3, con el arranque de los navegadores).
 *
 * Se prueba la carpeta que recibe el proyecto: los sensores se empaquetan como en `npm pack` y se
 * instalan con `specbox e2e instalar` en un proyecto temporal, y se importan de ahí.
 *
 * Necesita Playwright con Chromium y WebKit: SPECBOX_PLAYWRIGHT=<ruta>/node_modules/playwright. Sin él
 * se salta; con él, un navegador que no arranca es un fallo (un recibo vale solo sin saltos).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { loadPlaywright } from '../../.claude/skills/design-review/scripts/verify.mjs';
import { packE2e } from '../../packages/specbox-cli/scripts/pack-hooks.mjs';
import { loadPackagedE2e, updateE2e } from '../../packages/specbox-cli/lib/e2e.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(here, '..', '..');
const fixtures = join(here, 'fixtures', 'sensores');
const url = (name, hash = '') => `${pathToFileURL(join(fixtures, name)).href}${hash}`;

const pw = loadPlaywright(process.env.SPECBOX_PLAYWRIGHT);
const needsPlaywright = { skip: pw ? false : 'sin Playwright (SPECBOX_PLAYWRIGHT)' };
const BROWSERS = ['chromium', 'webkit'];

// La carpeta que recibe el proyecto, montada como lo hace la CLI.
const work = mkdtempSync(join(tmpdir(), 'sensores-'));
const packed = join(work, 'paquete', 'e2e');
packE2e(packed, { engineRoot: ROOT, version: '0.0.0-prueba' });
const project = join(work, 'proyecto');
const installed = join(project, 'e2e', 'specbox');
updateE2e({ dir: installed, packaged: loadPackagedE2e(packed) });
const sensores = await import(pathToFileURL(join(installed, 'sensores.mjs')).href);

process.on('exit', () => rmSync(work, { recursive: true, force: true }));

async function withPage(browserName, run, { viewport = { width: 390, height: 900 }, touch = false } = {}) {
  const browser = await pw[browserName].launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
    return await run(page);
  } finally {
    await browser.close();
  }
}

test('los sensores instalados usan el mismo módulo de medida que verify (una sola fuente)', () => {
  const source = readFileSync(join(ROOT, '.claude/skills/design-review/scripts/lib/medidas.mjs'));
  assert.deepEqual(readFileSync(join(installed, 'medidas.mjs')), source);
  const verifySource = readFileSync(join(ROOT, '.claude/skills/design-review/scripts/verify.mjs'), 'utf8');
  assert.match(verifySource, /from '\.\/lib\/medidas\.mjs'/);
  assert.doesNotMatch(verifySource, /^function measure\(/m, 'verify no guarda su propia copia de measure');
  assert.doesNotMatch(verifySource, /^function stress\(/m, 'ni de stress');
});

for (const browserName of BROWSERS) {
  test(`AC-01 (${browserName}): el desborde de 4 px a 390 se ve aunque el documento no se desplace`, needsPlaywright, async () => {
    await withPage(browserName, async (page) => {
      await page.goto(url('desborde-4px.html'));
      // Una medida de solo scrollWidth no lo ve: ni el documento ni el cuerpo se desplazan.
      const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth]);
      assert.deepEqual(widths, [390, 390]);
      const fallos = await sensores.sensoresEnAncho(page, { ancho: 390, tactil: 44 });
      const desborde = fallos.filter((f) => f.sensor === 'desborde');
      assert.equal(desborde.length, 1, sensores.informe(fallos));
      const [f] = desborde;
      assert.equal(f.ancho, 390);
      assert.equal(f.px, 4);
      assert.match(f.elemento, /barra/);
      assert.equal(f.anchoElemento, 394);
      assert.match(f.mensaje, /390 px/);
      assert.match(f.mensaje, /4 px/);
      assert.match(f.mensaje, /barra/);
      // A otro ancho la barra cabe: el sensor queda en verde.
      await page.setViewportSize({ width: 1280, height: 900 });
      assert.deepEqual((await sensores.sensoresEnAncho(page, { ancho: 1280, tactil: 44 })).filter((x) => x.sensor === 'desborde'), []);
    });
  });

  test(`AC-01 (${browserName}): el main que se desplaza en horizontal es la página que se sale; una galería dentro, no`, needsPlaywright, async () => {
    // UC-14806: el selector de columnas de UC-14501 desplazaba el `main` del portal a 320 y el sensor no
    // lo veía, porque contaba el `main` como un contenedor que se desplaza a propósito.
    await withPage(browserName, async (page) => {
      await page.goto(url('desborde-main.html'));
      const anchos = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        cuerpo: document.body.scrollWidth,
        main: document.querySelector('main').scrollWidth,
        derecha: Math.round(document.querySelector('.selector').getBoundingClientRect().right),
      }));
      assert.deepEqual([anchos.doc, anchos.cuerpo], [320, 320]);
      assert.ok(anchos.main > 320, `el main se desplaza (${anchos.main})`);
      const fallos = await sensores.sensoresEnAncho(page, { ancho: 320, tactil: 44 });
      const desborde = fallos.filter((f) => f.sensor === 'desborde');
      assert.equal(desborde.length, 1, sensores.informe(fallos));
      assert.match(desborde[0].elemento, /selector/);
      assert.equal(desborde[0].px, anchos.derecha - 320);
      // La galería se desplaza a propósito dentro del main y no cuenta; a 1280 el selector cabe: verde.
      await page.setViewportSize({ width: 1280, height: 900 });
      assert.deepEqual((await sensores.sensoresEnAncho(page, { ancho: 1280, tactil: 44 })).filter((x) => x.sensor === 'desborde'), []);
    }, { viewport: { width: 320, height: 900 } });
  });

  test(`AC-02 (${browserName}): el foco que queda en el cuerpo al cerrar falla y nombra el diálogo`, needsPlaywright, async () => {
    await withPage(browserName, async (page) => {
      await page.goto(url('dialogo-foco.html'));
      const mal = await sensores.comprobarFoco(page, { abrir: '#abrir-mal' });
      assert.equal(mal.ok, false);
      assert.equal(mal.dialogo, 'Filtros de la lista');
      assert.match(mal.fallos[0].mensaje, /Filtros de la lista/);
      assert.match(mal.fallos[0].mensaje, /cuerpo de la página/);
      const bien = await sensores.comprobarFoco(page, { abrir: '#abrir-bien', cerrar: '#preferencias .cerrar' });
      assert.equal(bien.ok, true, sensores.informe(bien.fallos));
      assert.equal(bien.dialogo, 'Preferencias de aviso');
      assert.deepEqual(bien.fallos, []);
    });
  });

  test(`AC-03 (${browserName}): un importante fuera de la ventana de 1440×900 o cortado falla con nombre, ancho y motivo`, needsPlaywright, async () => {
    await withPage(browserName, async (page) => {
      await page.goto(url('importante-fuera.html'));
      const { fallos } = await sensores.recorrer(page, { anchos: [1440, 390], tactil: 44 });
      const at1440 = fallos.filter((f) => f.sensor === 'importante' && f.ancho === 1440);
      const guardar = at1440.find((f) => f.nombre === 'Guardar');
      assert.ok(guardar, sensores.informe(fallos));
      assert.match(guardar.motivo, /fuera de la ventana/);
      assert.match(guardar.motivo, /900/);
      const total = at1440.find((f) => f.nombre === 'Total del pedido');
      assert.ok(total, sensores.informe(fallos));
      assert.match(total.motivo, /texto cortado/);
      assert.match(total.mensaje, /Total del pedido/);
      assert.match(total.mensaje, /1440/);
      // Lo que se ve entero no falla, y el menú del móvil solo se mide donde existe.
      assert.equal(fallos.some((f) => f.nombre === 'Menú'), false);
      assert.equal(fallos.some((f) => f.nombre === 'Menú del móvil'), false);
      await page.setViewportSize({ width: 1440, height: 900 });
      assert.deepEqual((await sensores.importantesMedidos(page)).sort(), ['Guardar', 'Menú', 'Total del pedido']);
      await page.setViewportSize({ width: 390, height: 900 });
      assert.deepEqual((await sensores.importantesMedidos(page)).sort(), ['Guardar', 'Menú del móvil', 'Total del pedido']);
    }, { viewport: { width: 1440, height: 900 } });
  });

  test(`AC-04 (${browserName}): un control táctil de 40 px falla con un mínimo de 44; con 44 px, verde`, needsPlaywright, async () => {
    await withPage(browserName, async (page) => {
      await page.goto(url('tactil-40.html'));
      const pequeno = (await sensores.sensoresEnAncho(page, { ancho: 390, tactil: 44 })).filter((f) => f.sensor === 'tactil');
      assert.equal(pequeno.length, 1);
      assert.match(pequeno[0].mensaje, /40×40/);
      assert.match(pequeno[0].mensaje, /44/);
      await page.goto(url('tactil-40.html', '#44'));
      await page.reload();
      assert.deepEqual((await sensores.sensoresEnAncho(page, { ancho: 390, tactil: 44 })).filter((f) => f.sensor === 'tactil'), []);
      // Fuera de los anchos táctiles no se mide.
      await page.goto(url('tactil-40.html'));
      await page.reload();
      await page.setViewportSize({ width: 1280, height: 900 });
      assert.deepEqual((await sensores.sensoresEnAncho(page, { ancho: 1280, tactil: 44 })).filter((f) => f.sensor === 'tactil'), []);
    }, { touch: true });
  });
}

test('AC-04: el mínimo táctil sale del proyecto (specbox.sensores.tactilMinimo), 44 por defecto', () => {
  const dir = join(work, 'ajustes');
  mkdirSync(join(dir, '.claude'), { recursive: true });
  mkdirSync(join(dir, 'web', 'e2e'), { recursive: true });
  assert.equal(sensores.tactilMinimo(join(dir, 'web', 'e2e')), 44);
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ specbox: { sensores: { tactilMinimo: 48 } } }));
  assert.equal(sensores.tactilMinimo(join(dir, 'web', 'e2e')), 48);
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ specbox: { sensores: { tactilMinimo: 'grande' } } }));
  assert.equal(sensores.tactilMinimo(join(dir, 'web', 'e2e')), 44);
});

test('AC-05: el recorrido va por 320, 360, 390, 1280 y 1440 en Chromium y en WebKit en menos de 15 s', needsPlaywright, async (t) => {
  assert.deepEqual(sensores.ANCHOS, [320, 360, 390, 1280, 1440]);
  assert.deepEqual(sensores.NAVEGADORES, ['chromium', 'webkit']);
  const tiempos = [];
  let ultimo;
  for (let i = 0; i < 3; i += 1) {
    ultimo = await sensores.medirPantalla(url('importante-fuera.html'), { playwright: pw, tactil: 44 });
    tiempos.push(ultimo.ms);
  }
  const mediana = [...tiempos].sort((a, b) => a - b)[1];
  t.diagnostic(`recorrido completo (arranque incluido): ${tiempos.join(', ')} ms; mediana ${mediana} ms`);
  for (const r of ultimo.navegadores) assert.deepEqual(r.anchos, [320, 360, 390, 1280, 1440], r.navegador);
  assert.deepEqual(ultimo.navegadores.map((r) => r.navegador), ['chromium', 'webkit']);
  // Los fallos llevan su navegador y su ancho.
  assert.ok(ultimo.fallos.some((f) => f.navegador === 'webkit' && f.ancho === 1440 && f.nombre === 'Guardar'));
  assert.ok(mediana < 15000, `mediana ${mediana} ms`);
});
