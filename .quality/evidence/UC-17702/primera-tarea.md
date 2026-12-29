# UC-17702 · Primera tarea: la espera sin gastar, probada

Claude Code 2.1.358, `claude-haiku-5-5`, hook `Stop` con `asyncRewake: true` y `timeout: 86400`. El 2026-12-29.

| Dónde | Esperó parada | De la respuesta a que la sesión sigue | Segunda parada |
|---|---|---|---|
| Chat de Orca | 69 s | 0,5 s (contestó a los 3,4 s) | `stop_hook_active: true` |
| Terminal de Orca | 67 s | 0,7 s | `stop_hook_active: true` |
| `claude -p --input-format stream-json` (el modo de VS Code) | en la réplica | sí | — |

VS Code no se ha podido probar en la aplicación: no se maneja desde fuera.
