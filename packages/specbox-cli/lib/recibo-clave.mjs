/**
 * La clave con la que este equipo firma sus recibos (UC-17401): un par Ed25519 por equipo y proyecto.
 *
 * La privada solo está en el almacén del sistema (`createKeyStore`) y en memoria mientras se firma: nunca va en
 * un argumento, en un mensaje, en un error ni en un fichero en claro. Al servidor solo llega la pública.
 */
import { createHash, createPrivateKey, generateKeyPairSync, sign } from "node:crypto";
import { KeyStoreError } from "./store.mjs";

/** La huella de una clave pública (base64url de sus 32 bytes): su sha256 en hex, como la calcula el servidor. */
export function huella(publica) {
  return createHash("sha256").update(Buffer.from(publica, "base64url")).digest("hex");
}

/** Los 16 primeros caracteres de la huella, de cuatro en cuatro: lo que una persona compara con el panel. */
export function huellaCorta(completa) {
  return completa.slice(0, 16).match(/.{4}/g).join(" ");
}

/** La clave guardada en `cuenta` o, si no hay o se pide `nueva`, una recién creada y guardada. */
export function claveDelEquipo({ almacen, cuenta, nueva = false }) {
  const guardada = nueva ? null : almacen.read(cuenta);
  if (guardada) return guardada;
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const clave = {
    private_key: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
    public_key: publicKey.export({ format: "jwk" }).x,
    created_at: new Date().toISOString(),
  };
  almacen.write(cuenta, clave);
  // `security -i` puede salir con 0 sin haber guardado nada: se registraría una clave que nadie tiene.
  if (almacen.read(cuenta)?.private_key !== clave.private_key) throw new KeyStoreError("the key was not saved");
  return clave;
}

/** La firma Ed25519 de los bytes UTF-8 de `texto`, en base64url sin relleno. */
export function firmar(clave, texto) {
  const privada = createPrivateKey({ key: Buffer.from(clave.private_key, "base64"), format: "der", type: "pkcs8" });
  return sign(null, Buffer.from(texto, "utf8"), privada).toString("base64url");
}
