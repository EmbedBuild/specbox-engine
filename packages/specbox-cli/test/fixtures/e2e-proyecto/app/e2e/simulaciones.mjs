// Lo que el cliente espera de GET /api/pedidos: la simulación que usan las demás pruebas.
export const pedidos = [{ id: 7, nombre: 'pedido de ejemplo', total: 12.5, lineas: [{ producto: 'lápiz', unidades: 3 }] }];

// La misma simulación con otra forma: `total` como texto y `lineas` como objeto.
export const pedidosConOtraForma = [{ id: 7, nombre: 'pedido de ejemplo', total: '12,50', lineas: { producto: 'lápiz' } }];
