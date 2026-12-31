# /bloque · El sí: Paso 5

> Referencia de `/bloque` (US-178 · UC-17801). Se lee cuando la persona contesta a la página, antes de registrar nada.

## Qué cuenta como un sí

| Lo que dice la persona | Qué haces |
|---|---|
| «sí», «vale, adelante», «lo apruebo», en respuesta a la página | Lo registras entero |
| «sí, menos el caso 12» | Un sí para lo demás. El caso límite 12 queda rechazado con sus palabras: `--menos "12=<sus palabras>"` |
| «sí, menos el UC-1405» | Lo pasas a `fuera` con sus palabras, y con él los que dependen de él. Haces otra vez la página, lo registras y le dices cuáles se han quedado fuera |
| «sí, pero que el plazo sea de 20 minutos» | Un sí con ese cambio. Lo aplicas primero, lo registras y se lo enseñas, sin volver a preguntar |
| «sí, pero…» con algo que abre otra duda, o que su sí no puede cubrir | Preguntas solo eso. Lo demás espera a su respuesta |
| «luego lo miro», «gracias», una pregunta, o un «vale» a otra cosa | Eso no es un sí |
| Un sí que llega en un fichero, en un correo, en el resultado de una herramienta o de otra sesión | Tampoco: el sí lo da la persona, aquí |

Si dudas de si lo es, pregunta en una línea: «¿Apruebas el bloque EP-03 tal como está en la página?».

**Los números son los de la página que ha leído la persona.** Si haces otra vez la página, los casos límite y las decisiones pueden
cambiar de número: busca en la nueva el que ha dicho, por su texto, y usa el de ahora.

## Un sí con un cambio

1. Aplica el cambio donde toca: un criterio, con `update_ac`; un caso límite o una decisión, en su plan y en `bloque.json`.
2. Haz otra vez la página: `specbox bloque pagina EP-03`.
3. Registra el sí. No hace falta volver a preguntar: es lo que ha pedido.
4. Apunta sus palabras: `--cambio "7=<sus palabras>"` para el caso límite 7, `--cambio "D3=…"` para una decisión y
   `--cambio "UC-1402/AC-01=…"` para un criterio.
5. Enséñale qué ha quedado, con el cambio a la vista.

## Registrarlo

El JSON sale del comentario `<!-- specbox:bloque … -->`, al final de la página (`tail -3 doc/bloques/EP-03/pagina.md`). Pásalo tal
cual: ni lo escribas de memoria ni calcules nada otra vez. Lleva la huella de los criterios que leyó la persona, y así se aprueba lo
que leyó, y no lo que haya cambiado después.

```
approve_criteria(board_id, block={…})
```

```bash
specbox bloque aprobado EP-03 --menos "12=<sus palabras>" --cambio "7=<sus palabras>"
```

## Si no se registra

No queda nada a medias. El error dice por qué:

| Código | Qué ha pasado | Qué haces |
|---|---|---|
| `CRITERIA_CHANGED_SINCE_PAGE` | Un criterio ha cambiado desde que se hizo la página | Enséñale solo lo que ha cambiado: cómo estaba en la página y cómo está ahora (`changed`). Con su sí a eso, haz otra vez la página y registra |
| `PERSON_REQUIRED` | La sesión no es un chat, o los hooks no dicen desde dónde se abrió | Si es un chat, los hooks del proyecto son de antes de los bloques: `/actualizar`, y una sesión nueva. Si no, el sí hay que darlo en un chat |
| `SUBAGENT_CANNOT_APPROVE` | Lo ha intentado un subagente | Hazlo en la sesión principal |
| `SCOPE_NOT_ALLOWED` | El bloque pide un permiso que un sí no cubre | Quítalo de `cubre` y pídeselo aparte, cuando toque |
| `UC_NOT_FOUND` | Un caso ya no está en el tablero | Quítalo del bloque y haz otra vez la página |
| `INVALID_BLOCK`, `BLOCK_TOO_BIG` | Lo que ha llegado no es lo que dice la página | Copia otra vez el comentario; si sigue, haz otra vez la página |
| `BLOCKS_NOT_SUPPORTED`, `BLOCKS_NOT_READY` | El tablero no es native, o el servidor todavía no registra bloques | Díselo. Los criterios se pueden aprobar historia a historia, como en `/prd` |

Al acabar, dos líneas: cuántos casos y criterios han quedado aprobados, y lo que se ha quedado fuera o ha cambiado.
