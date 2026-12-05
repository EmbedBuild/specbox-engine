import { expect, test } from './specbox/datos-propios.mjs';

// eslint-disable-next-line no-empty-pattern
test('se recupera al repetir', async ({}, testInfo) => {
  expect(testInfo.retry, 'falla a propósito en el primer intento').toBeGreaterThan(0);
});
