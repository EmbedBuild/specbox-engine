import { expect, test } from './specbox/datos-propios.mjs';

for (const n of [1, 2, 3, 4, 5, 6]) {
  test(`crea y encuentra su pedido ${n}`, async ({ request, datos }) => {
    const nombre = datos.nombre(`pedido-${n}`);
    expect((await request.post('/api/pedidos', { data: { nombre } })).status()).toBe(201);
    const lista = await (await request.get(`/api/pedidos?nombre=${encodeURIComponent(nombre)}`)).json();
    expect(lista).toHaveLength(1);
  });
}
