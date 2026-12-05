// Sensores de pantalla de SpecBox (UC-14801) para la e2e del proyecto, con Playwright.
//
// Lo instala `specbox e2e instalar` en <carpeta de la e2e>/specbox/, junto a medidas.mjs: el mismo
// módulo de medida que usa /design-review verify. No se edita aquí: `specbox e2e actualizar` trae la
// versión nueva y, si lo cambiaste, la deja al lado (sensores.mjs.new) sin pisar el tuyo.
//
// Lo que mide, en cada ancho:
//   desborde     la página se sale por la derecha, medido sobre la página entera (documento, cuerpo y
//                el borde de cada elemento): cuenta aunque el documento esconda el desborde
//   importante   cada elemento con `data-importante` que existe a ese ancho está dentro de la ventana
//                (ancho × alto, vista desde arriba) y con su texto entero
//   tactil       en los anchos táctiles (≤ 480 px), cada control mide al menos el mínimo del proyecto
//                (`specbox.sensores.tactilMinimo` en .claude/settings.json; 44 por defecto)
// Y, con una interacción:
//   foco         al cerrar un diálogo o una hoja, el foco vuelve al control que lo abrió
//
// Uso en una prueba de Playwright:
//
//   import { comprobarFoco, informe, recorrer } from './specbox/sensores.mjs';
//   test('detalle del proyecto: sensores', async ({ page }) => {
//     await page.goto('/proyectos/demo');
//     const { fallos } = await recorrer(page);              // 320, 360, 390, 1280 y 1440
//     expect(fallos, informe(fallos)).toEqual([]);
//     const foco = await comprobarFoco(page, { abrir: page.getByRole('button', { name: 'Filtros' }) });
//     expect(foco.fallos, informe(foco.fallos)).toEqual([]);
//   });
//
// `recorrer` cambia el tamaño de la ventana en lugar de recargar. Cambiar el tamaño no emula un
// teléfono: si la pantalla agranda sus controles con `(pointer: coarse)`, mide los anchos táctiles en
// un proyecto de Playwright con `hasTouch` (o usa `medirPantalla`, que lo hace). Los dos navegadores
// van en paralelo como proyectos de Playwright (chromium y webkit) o con `medirPantalla`.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { areasPulsacion, importantes, measure } from './medidas.mjs';

export const ANCHOS = [320, 360, 390, 1280, 1440];
export const ALTO = 900;
export const TACTIL_HASTA = 480;
export const TACTIL_MINIMO = 44;
export const NAVEGADORES = ['chromium', 'webkit'];
export const DIALOGO = '[role=dialog], [role=alertdialog], dialog[open]';

/** El mínimo táctil del proyecto: `specbox.sensores.tactilMinimo` del .claude/settings.json más cercano. */
export function tactilMinimo(desde = process.cwd()) {
  for (let dir = resolve(desde); ; dir = dirname(dir)) {
    const file = join(dir, '.claude', 'settings.json');
    if (existsSync(file)) {
      try {
        const v = Number(JSON.parse(readFileSync(file, 'utf8'))?.specbox?.sensores?.tactilMinimo);
        return Number.isFinite(v) && v > 0 ? v : TACTIL_MINIMO;
      } catch {
        return TACTIL_MINIMO;
      }
    }
    if (dirname(dir) === dir) return TACTIL_MINIMO;
  }
}

function browserOf(page) {
  try {
    return page.context().browser()?.browserType().name() ?? null;
  } catch {
    return null;
  }
}

/** Espera a que la pantalla se asiente tras cargar o cambiar de tamaño: fuentes y dos fotogramas. */
export async function quieta(page) {
  await page.evaluate(async () => {
    if (document.fonts) await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/**
 * Los sensores en el ancho actual de la página. Devuelve los fallos (vacío si todo está bien); cada
 * uno con `sensor`, `ancho`, `navegador` y un `mensaje` que se entiende solo.
 */
export async function sensoresEnAncho(page, { ancho, alto = ALTO, tactil, importantes: conImportantes = true } = {}) {
  const w = ancho ?? page.viewportSize()?.width;
  const navegador = browserOf(page);
  const min = tactil ?? tactilMinimo();
  const fallos = [];
  const m = await page.evaluate(measure, w);
  if (m.desborda) {
    const quien = m.masAncho ? `${m.masAncho.selector} (${m.masAncho.ancho} px de ancho, termina en x=${m.masAncho.derecha})` : 'el documento';
    fallos.push({
      sensor: 'desborde', navegador, ancho: w, px: m.desbordePx,
      elemento: m.masAncho?.selector ?? null, anchoElemento: m.masAncho?.ancho ?? null,
      mensaje: `A ${w} px la página se sale ${m.desbordePx} px por la derecha; el elemento más ancho es ${quien}`
        + (m.documentoLoEsconde ? '. El documento no se desplaza: el desborde queda cortado.' : '.'),
    });
  }
  if (w <= TACTIL_HASTA) {
    for (const a of await page.evaluate(areasPulsacion, { width: w, min })) {
      fallos.push({
        sensor: 'tactil', navegador, ancho: w, elemento: a.selector,
        mensaje: `A ${w} px «${a.text || a.selector}» (${a.selector}) mide ${a.detalle}`,
      });
    }
  }
  if (conImportantes) {
    for (const i of await page.evaluate(importantes, { ancho: w, alto })) {
      fallos.push({ sensor: 'importante', navegador, ancho: w, nombre: i.nombre, motivo: i.motivo, mensaje: `«${i.nombre}» a ${w} px: ${i.motivo}` });
    }
  }
  return fallos;
}

/** Los nombres de los elementos importantes que existen en el ancho actual: los que mide el sensor. */
export async function importantesMedidos(page, { alto = ALTO } = {}) {
  return page.evaluate(importantes, { ancho: page.viewportSize()?.width, alto, nombres: true });
}

/**
 * Recorre los anchos sobre la misma página (cambia el tamaño, no recarga) y pasa los sensores en
 * cada uno. Devuelve `{ navegador, anchos, fallos, ms }`.
 */
export async function recorrer(page, { anchos = ANCHOS, alto = ALTO, tactil, importantes: conImportantes = true } = {}) {
  const inicio = Date.now();
  const min = tactil ?? tactilMinimo();
  const fallos = [];
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: alto });
    await quieta(page);
    fallos.push(...await sensoresEnAncho(page, { ancho, alto, tactil: min, importantes: conImportantes }));
  }
  return { navegador: browserOf(page), anchos: [...anchos], fallos, ms: Date.now() - inicio };
}

const locatorOf = (page, x) => (typeof x === 'string' ? page.locator(x).first() : x);

/**
 * Abre un diálogo con el teclado desde `abrir` (selector o locator), lo cierra (`cerrar`: 'Escape',
 * un selector, un locator o una función) y comprueba que el foco vuelve al control que lo abrió.
 * Falla si queda en el cuerpo de la página o en otro sitio, y el mensaje nombra el diálogo.
 */
export async function comprobarFoco(page, { abrir, cerrar = 'Escape', dialogo = DIALOGO, espera = 3000 } = {}) {
  const navegador = browserOf(page);
  const opener = locatorOf(page, abrir);
  // Con el teclado: WebKit no da el foco a un botón al hacer clic con el ratón.
  await opener.focus();
  const handle = await opener.elementHandle();
  await page.keyboard.press('Enter');
  // `:visible` en cada parte del selector: vale también con un Playwright anterior a filter({ visible }).
  const dlg = page.locator(dialogo.split(',').map((x) => `${x.trim()}:visible`).join(', ')).first();
  await dlg.waitFor({ state: 'visible', timeout: espera });
  const nombre = await dlg.evaluate((el) => {
    const byIds = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent || '').join(' ');
    const heading = el.querySelector('h1, h2, h3, h4, [role=heading]')?.textContent || '';
    return (el.getAttribute('aria-label') || byIds || heading || 'diálogo sin nombre').replace(/\s+/g, ' ').trim();
  });
  if (typeof cerrar === 'function') await cerrar(page, dlg);
  else if (cerrar === 'Escape') await page.keyboard.press('Escape');
  else await locatorOf(page, cerrar).click();
  await dlg.waitFor({ state: 'hidden', timeout: espera });
  // El navegador corrige el foco de un elemento que deja de verse en el siguiente fotograma: se
  // espera a dos, y un foco que sigue en un elemento oculto cuenta como perdido (en el cuerpo).
  const foco = await page.evaluate(async (el) => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement || !a.getClientRects().length) return { donde: 'cuerpo' };
    if (a === el) return { donde: 'abridor' };
    return { donde: 'otro', elemento: `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ''} «${(a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}»` };
  }, handle);
  const fallos = [];
  if (foco.donde === 'cuerpo') {
    fallos.push({ sensor: 'foco', navegador, dialogo: nombre, mensaje: `Al cerrar «${nombre}» el foco queda en el cuerpo de la página, no en el control que lo abrió.` });
  } else if (foco.donde === 'otro') {
    fallos.push({ sensor: 'foco', navegador, dialogo: nombre, mensaje: `Al cerrar «${nombre}» el foco va a ${foco.elemento}, no al control que lo abrió.` });
  }
  return { ok: fallos.length === 0, dialogo: nombre, foco: foco.donde, fallos };
}

/**
 * Mide una pantalla de principio a fin: arranca los navegadores en paralelo, carga la página una vez
 * por contexto (táctil para los anchos de 480 px o menos, de escritorio para el resto) y la recorre.
 * `playwright` es el módulo del proyecto (`playwright` o `@playwright/test`). `antes(page)` deja la
 * pantalla en el estado que se quiere medir (iniciar sesión, abrir una pestaña…).
 */
export async function medirPantalla(url, { playwright, navegadores = NAVEGADORES, anchos = ANCHOS, alto = ALTO, tactil, importantes: conImportantes = true, antes } = {}) {
  if (!playwright) throw new Error('medirPantalla necesita el módulo de Playwright del proyecto (opción playwright).');
  const inicio = Date.now();
  const min = tactil ?? tactilMinimo();
  const grupos = [
    { touch: true, anchos: anchos.filter((w) => w <= TACTIL_HASTA) },
    { touch: false, anchos: anchos.filter((w) => w > TACTIL_HASTA) },
  ].filter((g) => g.anchos.length);
  const porNavegador = await Promise.all(navegadores.map(async (nombre) => {
    const browser = await playwright[nombre].launch({ headless: true });
    try {
      const partes = await Promise.all(grupos.map(async (g) => {
        const context = await browser.newContext({ viewport: { width: g.anchos[0], height: alto }, ...(g.touch ? { hasTouch: true, isMobile: true } : {}) });
        try {
          const page = await context.newPage();
          await page.goto(url, { waitUntil: 'load' });
          if (antes) await antes(page);
          return await recorrer(page, { anchos: g.anchos, alto, tactil: min, importantes: conImportantes });
        } finally {
          await context.close();
        }
      }));
      const fallos = partes.flatMap((p) => p.fallos).map((f) => ({ ...f, navegador: nombre }));
      const vistos = new Set(partes.flatMap((p) => p.anchos));
      return { navegador: nombre, anchos: anchos.filter((w) => vistos.has(w)), fallos };
    } finally {
      await browser.close();
    }
  }));
  return { ms: Date.now() - inicio, navegadores: porNavegador, fallos: porNavegador.flatMap((r) => r.fallos) };
}

/** Los fallos en texto, uno por línea, para el mensaje de `expect`. */
export function informe(fallos = []) {
  if (!fallos.length) return 'Sensores de SpecBox: sin fallos.';
  return ['Sensores de SpecBox:', ...fallos.map((f) => `  [${f.sensor}${f.navegador ? ` · ${f.navegador}` : ''}] ${f.mensaje}`)].join('\n');
}
