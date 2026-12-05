import { expect, test } from './specbox/datos-propios.mjs';

test('pantalla de la UC', { tag: '@UC-99901' }, async ({ datos }) => {
  expect(datos.prefijo).toMatch(/^e2e-/);
});
