import { defineConfig } from '@playwright/test';

import { configBase } from './e2e/specbox/paralelo.mjs';

const puerto = Number(process.env.PUERTO_API ?? 47811);

export default defineConfig({
  ...configBase(),
  testDir: 'e2e',
  testIgnore: process.env.SPECBOX_CONTROL ? [] : ['**/control/**'],
  use: { baseURL: `http://127.0.0.1:${puerto}` },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'node servidor.mjs',
    url: `http://127.0.0.1:${puerto}/salud`,
    reuseExistingServer: false,
    env: { PUERTO_API: String(puerto) },
  },
});
