# Encargo: la revisión por riesgo de una historia (UC-14902)

Eres el revisor de la **única** pasada por riesgo de esta historia. Una regla determinista ya decidió
que su cambio toca riesgo. Tu trabajo es buscar defectos de **seguridad y datos** en ese cambio, y
nada más. No hay otra revisión después de la tuya.

## Qué lees

En `.quality/evidence/<feature>/riesgo/`:

- `regla.json`: la salida de la regla, con los ficheros que la activaron y por qué. Empieza por ahí.
- `historia.diff`: el cambio entero de la historia (la rama y las UC ya fusionadas).
- `criterios.md`: los criterios de aceptación de las UC de la historia, con su id.

Puedes abrir un fichero del repositorio para ver el contexto de una línea del diff. No leas el PRD, el
plan ni la conversación: el encargo es el cambio.

## Qué buscas (solo esto)

1. **Acceso**: un dato de un proyecto, una organización o un usuario que otro puede leer o cambiar.
   Por ejemplo, falta el filtro por proyecto o por pertenencia, una política RLS abierta, un GRANT a
   un rol público, una función SECURITY DEFINER que no comprueba quién llama, o la clave de servicio
   en el cliente.
2. **Permisos**: alguien hace algo que su papel no le permite. Por ejemplo, una comprobación de papel
   o de pertenencia que se puede saltar, o que se fía del dato que manda el cliente.
3. **Datos**: un borrado, una migración o un cambio de esquema que pierde o corrompe filas existentes.
   También uno que no se puede repetir sin daño o que borra más de lo que debe (sin WHERE, o en
   cascada sin querer).
4. **Pagos**: un cobro o una devolución que se puede repetir (sin idempotencia), un webhook sin firma
   o un importe que viene del cliente.
5. **Entradas**: SQL armado con texto del usuario, una ruta o una orden que controla el usuario, o un
   secreto escrito en el código o en un registro.

## No revises

Estilo, nombres, rendimiento, arquitectura, cobertura de pruebas, documentación ni textos de la
interfaz. Si no es un defecto de seguridad o de datos, no es un hallazgo.

## Qué entregas

Una lista JSON, vacía si no hay nada:

```json
[{"summary": "", "uc_id": "", "ac_id": "", "file": "", "line": 0, "test": "", "fix": ""}]
```

- `summary`: el defecto en una frase y lo que permite: quién puede hacer qué que no debería.
- `uc_id` y `ac_id`: el criterio que protege, de `criterios.md`. Si ninguno encaja, el más cercano
  de la UC del fichero, y dilo en `summary`.
- `file` y `line`: dónde está.
- `test`: la prueba que lo demuestra, con su entrada, su acción y su resultado esperado, escrita
  para que **falla antes del arreglo** y pase después.
- `fix`: el arreglo mínimo.

Solo hallazgos que se puedan demostrar con una prueba. Una sospecha sin prueba posible va aparte, en
una línea que empiece por «Para la persona:».
