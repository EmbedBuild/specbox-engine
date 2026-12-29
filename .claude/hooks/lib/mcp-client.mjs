/**
 * lib/mcp-client.mjs — cliente MCP mínimo para los hooks (US-99 · UC-9901).
 *
 * Los hooks no tenían cómo hablar con el servidor MCP. Este cliente hace lo justo por HTTP
 * («Streamable HTTP»): `initialize`, `notifications/initialized` y los `tools/call` que hagan falta, con un
 * tope de tiempo para todo. Acepta respuestas JSON o en `text/event-stream`. Sin dependencias.
 *
 * Las tools que leen el tablero de la sesión (`get_uc`, `story_risk_status`) piden antes
 * `set_auth_token` en esa misma sesión: con `tablero` (el proyecto native) el cliente lo abre con el
 * token de la conexión antes de la tool (UC-14902). Sin él, responden «Backend credentials not
 * configured» y el hook se quedaba sin datos.
 */

const PROTOCOLO = '2025-06-18';

/** El mensaje JSON-RPC con ese `id` dentro de una respuesta JSON o SSE. */
export function mensajeDe(texto, tipo, id) {
  if ((tipo || '').includes('text/event-stream')) {
    for (const linea of String(texto).split('\n')) {
      if (!linea.startsWith('data:')) continue;
      try {
        const m = JSON.parse(linea.slice(5).trim());
        if (m && m.id === id) return m;
      } catch {
        // una línea que no es JSON: se ignora
      }
    }
    return null;
  }
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

async function enviar(fetchImpl, url, cabeceras, cuerpo, sesion, signal) {
  const h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...cabeceras };
  if (sesion) h['mcp-session-id'] = sesion;
  const res = await fetchImpl(url, { method: 'POST', headers: h, body: JSON.stringify(cuerpo), signal });
  const texto = res.status === 202 || res.status === 204 ? '' : await res.text();
  return {
    estado: res.status,
    sesion: res.headers.get('mcp-session-id') || sesion,
    mensaje: cuerpo.id === undefined ? null : mensajeDe(texto, res.headers.get('content-type'), cuerpo.id),
  };
}

/** El resultado de una tool en un mensaje JSON-RPC: su JSON, o `{ text }` si no lo es. */
function resultadoDe(mensaje) {
  const resultado = mensaje.result || {};
  if (resultado.structuredContent) return resultado.structuredContent;
  const texto = resultado.content?.find?.((c) => c.type === 'text')?.text;
  try {
    return texto ? JSON.parse(texto) : {};
  } catch {
    return { text: texto };
  }
}

/** Un Error corto, sin cabeceras ni token. */
function corto(err, topeMs) {
  if (err?.name === 'AbortError') return new Error(`tope de ${topeMs} ms`);
  return err instanceof Error ? new Error(err.message.slice(0, 120)) : new Error('fallo');
}

/**
 * Abre una sesión con el servidor y devuelve `{ llamar(nombre, args), cerrar() }`: `llamar` da el resultado de una tool
 * (el JSON que devuelve), las veces que haga falta por la misma conexión; `cerrar` suelta el reloj del tope. `topeMs` es
 * uno para todo, desde que se abre.
 * Con `tablero` (un proyecto native, «Org/repo»), antes abre ese tablero en la misma sesión con `set_auth_token` y el
 * token de la conexión; si no se abre, lanza.
 * Lanza un Error corto (sin cabeceras ni token) si algo falla o pasa de `topeMs`.
 */
export async function abrirSesion({ url, cabeceras = {}, topeMs = 3000, fetchImpl = fetch, tablero }) {
  if (tablero !== undefined && !String(tablero).trim()) throw new Error('sin tablero que abrir');
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), topeMs);
  const cerrar = () => clearTimeout(reloj);
  let sesion = null;
  let ultimo = 0;
  const pedir = (method, params) => {
    ultimo += 1;
    return enviar(fetchImpl, url, cabeceras, { jsonrpc: '2.0', id: ultimo, method, params }, sesion, control.signal);
  };
  const llamar = async (name, args = {}) => {
    try {
      const r = await pedir('tools/call', { name, arguments: args });
      if (r.estado >= 400 || !r.mensaje) throw new Error(`tools/call ${r.estado}`);
      if (r.mensaje.error) throw new Error(`tools/call ${r.mensaje.error.code ?? 'error'}`);
      return resultadoDe(r.mensaje);
    } catch (err) {
      throw corto(err, topeMs);
    }
  };
  try {
    const ini = await pedir('initialize', {
      protocolVersion: PROTOCOLO, capabilities: {}, clientInfo: { name: 'specbox-heartbeat', version: '1' },
    });
    if (ini.estado >= 400 || !ini.mensaje?.result) throw new Error(`initialize ${ini.estado}`);
    sesion = ini.sesion;
    await enviar(fetchImpl, url, cabeceras, { jsonrpc: '2.0', method: 'notifications/initialized' }, sesion, control.signal);
    if (tablero !== undefined) {
      const abierto = await llamar('set_auth_token', { api_key: '', token: '', backend_type: 'native', project_id: String(tablero).trim() });
      if (abierto?.success !== true) throw new Error('no se pudo abrir el tablero');
    }
  } catch (err) {
    cerrar();
    throw corto(err, topeMs);
  }
  return { llamar, cerrar };
}

/**
 * Una sola llamada: abre la sesión como `abrirSesion`, llama a la tool `nombre` con `args` y devuelve su resultado.
 * `seguir` se evalúa con la sesión ya abierta, justo antes de la tool: si dice que no, devuelve null
 * sin llamarla (un latido que otro superó mientras se abría la conexión, UC-17703).
 */
export async function llamarTool({ nombre, args = {}, seguir, ...conexion }) {
  const sesion = await abrirSesion(conexion);
  try {
    if (seguir && !seguir()) return null;
    return await sesion.llamar(nombre, args);
  } finally {
    sesion.cerrar();
  }
}
