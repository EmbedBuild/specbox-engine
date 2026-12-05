import { expect, test } from '@playwright/test';

// Sin el fixture de datos propios: el mismo nombre en cada ejecución choca con lo que dejó la anterior.
test('crea y encuentra su pedido con un nombre fijo', async ({ request }) => {
  const nombre = 'pedido-fijo';
  await request.post('/api/pedidos', { data: { nombre } });
  const lista = await (await request.get(`/api/pedidos?nombre=${nombre}`)).json();
  expect(lista).toHaveLength(1);
});
