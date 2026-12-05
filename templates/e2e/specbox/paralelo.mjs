// Configuración base de la e2e de SpecBox (UC-14804): en paralelo, un proceso por núcleo libre, un
// reintento y el informe de pruebas inestables.
//
// Lo instala `specbox e2e instalar` en <carpeta de la e2e>/specbox/. En el playwright.config del
// proyecto:
//
//   import { defineConfig } from '@playwright/test';
//   import { configBase } from './e2e/specbox/paralelo.mjs';
//   export default defineConfig({ ...configBase(), testDir: 'e2e', use: { baseURL: '…' } });
//
// Para que dos ejecuciones seguidas den lo mismo sin limpiar la base, cada prueba crea sus propios
// datos con el fixture `datos` de datos-propios.mjs (un prefijo único por prueba y ejecución).

import { availableParallelism, loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';

export const INFORME_INESTABLES = fileURLToPath(new URL('./informe-inestables.mjs', import.meta.url));

/**
 * Los núcleos libres: los del equipo menos la carga del último minuto, al menos 1.
 * `SPECBOX_E2E_WORKERS` lo fija (por ejemplo, para repartir el equipo entre dos baterías).
 */
export function nucleosLibres({ nucleos = availableParallelism(), carga = loadavg()[0], fijo = process.env.SPECBOX_E2E_WORKERS } = {}) {
  const pedido = Number.parseInt(fijo ?? '', 10);
  if (Number.isInteger(pedido) && pedido > 0) return pedido;
  const ocupados = Number.isFinite(carga) && carga > 0 ? Math.round(carga) : 0;
  return Math.max(1, nucleos - ocupados);
}

/**
 * Lo que se reparte en `defineConfig`: `fullyParallel`, `workers` (núcleos libres), un reintento y
 * el informe de inestables junto a los reporteros que se pasen (`list` si no se pasa ninguno).
 */
export function configBase({ reporter = [['list']], retries = 1, workers = nucleosLibres() } = {}) {
  const propios = Array.isArray(reporter) ? reporter : [[reporter]];
  return {
    fullyParallel: true,
    workers,
    retries,
    reporter: [...propios, [INFORME_INESTABLES]],
    metadata: { specbox: { nucleosLibres: workers } },
  };
}
