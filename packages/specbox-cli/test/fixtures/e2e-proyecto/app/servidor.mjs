// La API y la base locales del proyecto de prueba: pedidos en un JSON que sobrevive entre ejecuciones.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

export function crearServidor({ base = fileURLToPath(new URL('./base.json', import.meta.url)) } = {}) {
  const leer = () => (existsSync(base) ? JSON.parse(readFileSync(base, 'utf8')) : { pedidos: [] });
  const json = (res, estado, cuerpo) => {
    res.writeHead(estado, { 'content-type': 'application/json' });
    res.end(JSON.stringify(cuerpo));
  };
  return createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/salud') return json(res, 200, { ok: true });
    if (url.pathname !== '/api/pedidos') return json(res, 404, { error: 'no existe' });
    if (req.method === 'POST') {
      let cuerpo = '';
      req.on('data', (c) => (cuerpo += c));
      req.on('end', () => {
        const { nombre } = JSON.parse(cuerpo || '{}');
        const db = leer();
        const pedido = { id: db.pedidos.length + 1, nombre, total: 0, lineas: [{ producto: 'cuaderno', unidades: 1 }] };
        db.pedidos.push(pedido);
        writeFileSync(base, JSON.stringify(db));
        json(res, 201, pedido);
      });
      return undefined;
    }
    const nombre = url.searchParams.get('nombre');
    return json(res, 200, leer().pedidos.filter((p) => !nombre || p.nombre === nombre));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  crearServidor().listen(Number(process.env.PUERTO_API ?? 47811), '127.0.0.1');
}
