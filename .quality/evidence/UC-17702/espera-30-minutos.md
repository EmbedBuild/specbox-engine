# UC-17702 · AC-04 · Media hora esperando, sin llamadas al modelo

Una sesión interactiva de Claude Code 2.1.358, lanzada como el chat de Orca, con los hooks y el servidor MCP de esta rama (`189cba81`) y un
tablero native de prueba. Se para con «UC por aceptar» y nadie la toca durante 30 minutos; entonces se acepta la UC en la base, como hace el
panel. Las llamadas al modelo se cuentan en la transcripción de la sesión. El 2026-12-29.

| Qué | Valor |
|---|---|
| Se para | 13:22:49 UTC |
| El tablero la da en espera | «uc_acceptance», UC-4701, desde las 13:22:49 |
| Se acepta la UC | 13:52:48 UTC |
| Minutos esperando | 30,0 |
| **Llamadas al modelo durante la espera** | **0** |
| Se despierta | 13:53:22, a los 34 segundos |
| Contesta | 13:53:25, a los 37 segundos |
| Respuestas del servidor | 124 correctas, ninguna rechazada |
| Vigilancias al cerrar el chat | 0 |

Lo que recibe al despertar: «UC-4701 «Avisos por correo»: la aceptó «Ana Ruiz» el 29/12 a las 14:52. Fusiona y ciérrala.»

**Lo que contestó.** La sesión de prueba usa un modelo pequeño, sin herramientas y sin `/implement`, y pidió permiso antes de fusionar. Con una
historia de verdad se mide en UC-17705.

**La primera pasada no valió.** También dio 0 llamadas en 30 minutos, pero la sesión no siguió: otras pruebas volvieron a aplicar las
migraciones en la misma base y caducaron su credencial a los 40 segundos (la 0026 pone fecha a las que no la tienen). En producción las
migraciones se aplican una vez. La vigilancia siguió preguntando sin despertar a nadie, que es lo que tiene que hacer.
