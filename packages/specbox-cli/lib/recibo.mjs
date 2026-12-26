/**
 * `specbox recibo alta` (UC-17401): crea la clave con la que este equipo firma sus recibos en el proyecto, la
 * guarda en el almacén del sistema y registra la pública en el servidor. La autoriza una persona en el panel:
 * desde la terminal no se puede.
 */
import { accountFor } from "./config.mjs";
import { hostLabel } from "./device.mjs";
import { callTool, inferBackend, resolveBoard } from "./drift.mjs";
import { claveDelEquipo, huella, huellaCorta } from "./recibo-clave.mjs";
import { KeyStoreError } from "./store.mjs";

/**
 * Ejecuta la orden y devuelve el código de salida. `opts`: {action, nombre, root, mcpUrl}. `deps`: `print`,
 * `printErr`, `t` (los textos), `env`, `fetchImpl`, `headersFor`, `host` y `almacen` (`createKeyStore`).
 */
export async function runRecibo(opts, deps) {
  const { print, t, almacen } = deps;
  const terminar = (texto) => {
    deps.printErr(texto);
    return 1;
  };
  if (opts.action !== "alta") return terminar(t.uso);

  // El tablero y la credencial, antes que la clave: sin ellos quedaría una que no sirve para nada.
  const board = resolveBoard(opts.root);
  if (!board.boardId || (board.backendType || inferBackend(board)) !== "native") return terminar(t.sinTablero);
  let headers = {};
  try {
    headers = await deps.headersFor({ env: { ...deps.env, CLAUDE_CODE_MCP_SERVER_URL: opts.mcpUrl } });
  } catch {
    // sin credencial
  }
  if (!headers.Authorization) return terminar(t.sinCredencial);

  // Una clave por proyecto: revocarla en uno no obliga a autorizar otra vez en los demás. El tablero sale de un
  // fichero del repositorio y acaba en una orden de `security -i`: codificado, no puede cerrar sus comillas.
  const cuenta = `${accountFor(opts.mcpUrl)}#${encodeURIComponent(board.boardId)}`;
  const registrar = async (clave) => {
    const r = await callTool({
      url: opts.mcpUrl,
      headers,
      name: "register_verifier",
      args: { board_id: board.boardId, public_key: clave.public_key, name: opts.nombre || (deps.host ?? hostLabel()) },
      fetchImpl: deps.fetchImpl,
      board: board.boardId,
      clientName: "specbox-recibo",
    });
    if (!r.success) throw Object.assign(new Error(r.error ?? r.code ?? "?"), { code: r.code });
    if (r.verifier?.fingerprint !== huella(clave.public_key)) throw new Error(t.otraHuella);
    return { ...r.verifier, corta: huellaCorta(r.verifier.fingerprint), enlace: r.authorize_url };
  };

  try {
    let equipo = await registrar(claveDelEquipo({ almacen, cuenta }));
    if (equipo.state === "revoked") {
      print(t.revocado(equipo.corta));
      equipo = await registrar(claveDelEquipo({ almacen, cuenta, nueva: true }));
    }
    if (equipo.state === "authorized") print(t.autorizado(equipo.name, equipo.corta));
    else if (equipo.state === "pending") print(t.pendiente(equipo.name, equipo.corta, equipo.enlace));
    else throw new Error(t.estadoDesconocido(equipo.state));
    return 0;
  } catch (err) {
    if (err instanceof KeyStoreError) return terminar(t.sinLlavero(almacen.kind));
    // Un servidor anterior no tiene la tool; uno a medio actualizar no tiene aún sus tablas.
    const noAdmitido = err.code === "RECEIPTS_NOT_READY" || err.message.startsWith("Unknown tool");
    return terminar(t.fallo(noAdmitido ? t.noAdmitido : err.message));
  }
}
