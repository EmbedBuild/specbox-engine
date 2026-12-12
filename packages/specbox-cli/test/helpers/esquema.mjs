// UC-16004 — un validador de JSON Schema pequeño, sin dependencias, con lo que usa
// lib/actualizar-informe.schema.json: type (uno o varios, con integer), enum, required, properties,
// items y $ref a #/$defs. Un $ref se junta con las demás claves del mismo nodo. Devuelve los errores.
const tipoDe = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);

const encaja = (tipo, v) => tipoDe(v) === tipo || (tipo === "number" && typeof v === "number");

export function validar(esquema, valor, raiz = esquema, ruta = "$") {
  let nodo = esquema;
  if (nodo.$ref) {
    const ref = nodo.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o?.[k], raiz);
    if (!ref) return [`${ruta}: $ref ${nodo.$ref} no existe`];
    const { $ref: _, ...resto } = nodo;
    nodo = { ...ref, ...resto, properties: { ...(ref.properties ?? {}), ...(resto.properties ?? {}) } };
  }
  const errores = [];
  if (nodo.type) {
    const tipos = [].concat(nodo.type);
    if (!tipos.some((t) => encaja(t, valor))) return [`${ruta}: se esperaba ${tipos.join("|")} y llega ${tipoDe(valor)}`];
  }
  if (nodo.enum && !nodo.enum.some((e) => e === valor)) errores.push(`${ruta}: ${JSON.stringify(valor)} no está en ${JSON.stringify(nodo.enum)}`);
  if (tipoDe(valor) === "object") {
    for (const clave of nodo.required ?? []) if (!(clave in valor)) errores.push(`${ruta}: falta «${clave}»`);
    for (const [clave, sub] of Object.entries(nodo.properties ?? {})) {
      if (clave in valor) errores.push(...validar(sub, valor[clave], raiz, `${ruta}.${clave}`));
    }
  }
  if (tipoDe(valor) === "array" && nodo.items) valor.forEach((v, i) => errores.push(...validar(nodo.items, v, raiz, `${ruta}[${i}]`)));
  return errores;
}
