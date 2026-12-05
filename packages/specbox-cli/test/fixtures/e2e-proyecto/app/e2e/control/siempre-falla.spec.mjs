import { expect, test } from '../specbox/datos-propios.mjs';

test('falla también al repetir', async () => {
  expect(1, 'falla siempre').toBe(2);
});
