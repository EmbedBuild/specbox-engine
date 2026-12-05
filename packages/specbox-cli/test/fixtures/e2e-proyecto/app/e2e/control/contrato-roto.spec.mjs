import { comprobarContrato } from '../specbox/contrato.mjs';
import { test } from '../specbox/datos-propios.mjs';
import { pedidosConOtraForma } from '../simulaciones.mjs';

test('contrato con una simulación de otra forma', async ({ request, datos }) => {
  const nombre = datos.nombre('contrato-roto');
  await request.post('/api/pedidos', { data: { nombre } });
  const real = await (await request.get(`/api/pedidos?nombre=${encodeURIComponent(nombre)}`)).json();
  comprobarContrato({ nombre: 'GET /api/pedidos', real, simulada: pedidosConOtraForma });
});
