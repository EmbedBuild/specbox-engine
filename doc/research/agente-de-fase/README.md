# Agente de fase: lo que pesa la primera llamada

UC-15701 · AC-01 (US-157, EP-23). Medido el 2026-12-11.

**Resultado:** en el mismo proyecto, con los hooks del engine, la primera llamada del agente de fase
(`specbox-fase`) lleva **6.900 tokens** de contexto y la del agente genérico (`general-purpose`)
**70.002**. El criterio pedía menos de 20.000 frente a más de 60.000: se cumple.

| Agente | Contexto de la 1.ª llamada | Respuestas |
|---|---:|---:|
| `specbox-fase` | 6.900 | 3 |
| `general-purpose` | 70.002 | 2 |

## Método

1. Carpeta desechable con git, `.claude/hooks` y `.claude/settings.json` de `origin/main` del engine,
   `.claude/agents/specbox-fase.md` de la rama de UC-15701 y `templates/CLAUDE.md.template` como CLAUDE.md
   (161 líneas).
2. `claude -p --model sonnet --dangerously-skip-permissions`: la sesión lanza un subagente `specbox-fase` y
   después uno `general-purpose`, con el mismo encargo (`cat app.py`).
3. De cada transcripción `<sesión>/subagents/agent-<id>.jsonl`, la primera respuesta con `usage`:
   contexto = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`. El tipo sale del
   `agent-<id>.meta.json` (`agentType`).

Los datos de cada respuesta están en [medida-primera-llamada.json](medida-primera-llamada.json). La
diferencia viene de las herramientas justas (sin MCP, sin lista diferida ni skills) y de `omitClaudeMd`;
la medida del 2026-12-11 en un proyecto sin hooks dio 6.119 frente a 66.361.
