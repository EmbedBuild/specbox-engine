// Prueba de contrato de SpecBox (UC-14804): la respuesta real de la API local tiene la forma que el
// cliente espera, la de su simulación. Sin dependencias.
//
// Una UC que añade o cambia una llamada a una API lleva su prueba de contrato en la línea **Ficheros:**
// de su fase (check_plan_contract avisa si falta). La prueba pide la respuesta a la API y la base
// locales y la compara con la simulación que usan las demás pruebas:
//
//   import { comprobarContrato } from './specbox/contrato.mjs';
//   import { pedidos } from './simulaciones/pedidos.mjs';
//   test('contrato: GET /api/pedidos', async ({ request }) => {
//     const real = await (await request.get('/api/pedidos')).json();
//     comprobarContrato({ nombre: 'GET /api/pedidos', real, simulada: pedidos });
//   });
//
// Falla si la simulación tiene un campo que la API no devuelve o si un valor es de otro tipo (un objeto
// donde la API da una lista, un texto donde da un número). Un `null` en cualquiera de los dos lados no
// cuenta: con una sola muestra no se sabe el tipo. Lo que la API devuelve de más no falla, salvo con
// `estricto: true`.

/** La forma de un valor: su tipo y, en objetos y listas, la de lo que contienen. */
export function forma(valor) {
  if (valor === null || valor === undefined) return { tipo: 'null' };
  if (Array.isArray(valor)) {
    let de = null;
    for (const x of valor) de = unir(de, forma(x));
    return { tipo: 'lista', de };
  }
  if (typeof valor === 'object') {
    const campos = {};
    for (const [k, v] of Object.entries(valor)) campos[k] = forma(v);
    return { tipo: 'objeto', campos };
  }
  return { tipo: typeof valor === 'bigint' ? 'number' : typeof valor };
}

/** La forma común de dos muestras (los elementos de una lista): los campos de las dos. */
function unir(a, b) {
  if (!a || a.tipo === 'null') return b;
  if (!b || b.tipo === 'null') return a;
  if (a.tipo !== b.tipo) return { tipo: 'mixto', de: [a.tipo, b.tipo] };
  if (a.tipo === 'objeto') {
    const campos = { ...a.campos };
    for (const [k, v] of Object.entries(b.campos)) campos[k] = unir(campos[k], v);
    return { tipo: 'objeto', campos };
  }
  if (a.tipo === 'lista') return { tipo: 'lista', de: unir(a.de, b.de) };
  return a;
}

const nombreTipo = (f) => (f.tipo === 'mixto' ? f.de.join(' o ') : { lista: 'lista', objeto: 'objeto', string: 'texto', number: 'número', boolean: 'sí/no' }[f.tipo] ?? f.tipo);

/** Las diferencias entre la forma real y la esperada: `{ ruta, motivo }`. */
export function diferencias(real, esperada, { estricto = false, ruta = '$' } = {}) {
  const out = [];
  if (!real || !esperada || real.tipo === 'null' || esperada.tipo === 'null') return out;
  if (real.tipo === 'mixto' || esperada.tipo === 'mixto') {
    const r = real.tipo === 'mixto' ? real.de : [real.tipo];
    const e = esperada.tipo === 'mixto' ? esperada.de : [esperada.tipo];
    if (!e.every((t) => r.includes(t))) out.push({ ruta, motivo: `la API da ${nombreTipo(real)} y la simulación ${nombreTipo(esperada)}` });
    return out;
  }
  if (real.tipo !== esperada.tipo) {
    out.push({ ruta, motivo: `la API da ${nombreTipo(real)} y la simulación ${nombreTipo(esperada)}` });
    return out;
  }
  if (real.tipo === 'lista') return diferencias(real.de, esperada.de, { estricto, ruta: `${ruta}[]` });
  if (real.tipo !== 'objeto') return out;
  for (const [k, f] of Object.entries(esperada.campos)) {
    if (!(k in real.campos)) out.push({ ruta: `${ruta}.${k}`, motivo: 'la simulación lo tiene y la API no lo devuelve' });
    else out.push(...diferencias(real.campos[k], f, { estricto, ruta: `${ruta}.${k}` }));
  }
  if (estricto) {
    for (const k of Object.keys(real.campos)) {
      if (!(k in esperada.campos)) out.push({ ruta: `${ruta}.${k}`, motivo: 'la API lo devuelve y la simulación no lo tiene' });
    }
  }
  return out;
}

/** Compara la respuesta real con la simulada y lanza un error con cada diferencia si no casan. */
export function comprobarContrato({ nombre = 'la API', real, simulada, estricto = false }) {
  const lista = diferencias(forma(real), forma(simulada), { estricto });
  if (lista.length) {
    const lineas = lista.map((d) => `  · ${d.ruta}: ${d.motivo}`).join('\n');
    const error = new Error(`El contrato de ${nombre} no casa con su simulación (${lista.length}):\n${lineas}`);
    error.diferencias = lista;
    throw error;
  }
  return { ok: true, diferencias: [] };
}
