---
paths:
  - ".claude/skills/**"
  - ".claude/agents/**"
  - "agents/**"
---

# Skills y agentes

- **El campo `context:` decide cómo corre la skill.** Si escribe ficheros, llama a tools que escriben o crea una PR:
  `context: direct`. Si solo lee e informa: `context: fork` con `agent: Explore`. `fork` sin `agent:` no hace nada, y
  `fork` con `agent: Plan` no puede escribir en el disco. Detalle en «Skill Frontmatter Model» del
  [inventario](../../doc/guides/engine/inventario.md).
- **Una skill cabe en su contexto.** El `SKILL.md`, por debajo de 500 líneas, con lo imprescindible al principio: tras
  una compactación cada skill vuelve solo con sus primeros 5.000 tokens (25.000 entre todas). El detalle de cada paso va
  en `reference/`. Los límites y su fuente están en `.quality/claude-code-limits.json`.
- **Una skill nueva o retirada** lleva su fila en «Available Skills» y su línea en el árbol del inventario
  (`tests/docs/claude-md-inventory.test.mjs`).
- **`~/.claude/skills/` son enlaces a este repo** tras `./install.sh`: un cambio en un `SKILL.md` vale en la siguiente
  sesión, sin reinstalar. Una skill se prueba lanzándola en una sesión nueva.
- **Los criterios que escribe una skill van sin rutas de fichero ni credenciales**: los ve el cliente en el portal (la
  regla «cara al cliente» de `/prd`).
- **`.claude/agents/`** tiene los subagentes que lanza `/implement` (`specbox-fase`, `specbox-riesgo`), y
  `specbox hooks update` los instala en cada proyecto. **`agents/`** tiene los roles AG-XX, que van en el encargo, con
  su fila en la tabla «Agents».
