import { comprobarContrato } from './specbox/contrato.mjs';
import { test } from './specbox/datos-propios.mjs';
import { pedidos } from './simulaciones.mjs';

test('contrato: GET /api/pedidos', async ({ request, datos }) => {
  const nombre = datos.nombre('contrato');
  await request.post('/api/pedidos', { data: { nombre } });
  const real = await (await request.get(`/api/pedidos?nombre=${encodeURIComponent(nombre)}`)).json();
  comprobarContrato({ nombre: 'GET /api/pedidos', real, simulada: pedidos });
});
