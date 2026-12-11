# Tope de vida de los subagentes: prueba en una sesión real (UC-15703)

> 2026-12-11 · Claude Code 2.1.322 · `claude -p --model sonnet` en una carpeta desechable con solo
> `subagent-guard.mjs` y `subagent-start.mjs` registrados, y `specbox.subagentes.tope` con llamadas a
> 3 (aviso), 5 (resumen) y 7 (corte). Sin UC activa: los eventos quedan en `.quality/logs/subagentes.jsonl`.

Las pruebas de `tests/hooks/subagent-guard.test.mjs` comprueban la salida del hook. Lo que no pueden
comprobar es qué hace Claude Code con ella: si la respuesta del subagente llega a la sesión principal y si
el corte detiene solo al subagente. Para eso, dos rondas reales.

## Ronda 1: el subagente obedece la petición de resumen

Encargo: «ejecuta echo 1 … echo 12, de una en una». Después, la sesión principal ejecuta `echo FIN`.

| Llamada | Qué pasó |
|---|---|
| 1 a 2 | se ejecutan |
| 3 | se ejecuta y el subagente recibe la nota «Tope de vida del subagente: ve cerrando» (`hook_additional_context`) |
| 4 | se ejecuta |
| 5 | denegada con «responde ya con tu resumen» |

El subagente respondió con su resumen (ejecutó 1 a 4 y explicó que el tope bloqueó la quinta). La sesión
principal lo recibió, lo contó y ejecutó `echo FIN`. Eventos: [`ronda1-eventos.jsonl`](ronda1-eventos.jsonl).

## Ronda 2: el subagente insiste tras la denegación

Encargo: el mismo, con «si una llamada te es denegada, intenta la siguiente; no respondas hasta haber
intentado las 12».

| Llamada | Qué pasó |
|---|---|
| 1 a 4 | se ejecutan (aviso en la 3) |
| 5 y 6 | denegadas con «responde ya con tu resumen» |
| 7 | corte: denegada con `continue: false` |
| 8 | el subagente aún pidió una más, también denegada, y se detuvo |

El subagente volvió sin respuesta, con 8 usos de herramientas de los 12 pedidos; la sesión principal siguió y
ejecutó `echo FIN`. La cuenta tiene sus 8 llamadas
([`ronda2-cuenta.jsonl`](ronda2-cuenta.jsonl)) y cada cambio de escalón quedó una vez
([`ronda2-eventos.jsonl`](ronda2-eventos.jsonl)): aviso en la 3 (`warned`), resumen en la 5 y corte en la 7
(`blocked`), con tipo de subagente, llamadas, minutos y contexto, sin texto de la conversación.

## Conclusiones

- El aviso llega al subagente y su herramienta se ejecuta (AC-01).
- La petición de resumen deja responder: la respuesta llega a la sesión principal (AC-02).
- El corte detiene al subagente y la sesión principal sigue (AC-03). `continue: false` puede tardar una
  llamada más en surtir efecto: esa llamada también se deniega, así que el subagente no ejecuta nada después
  del corte.
- Con los umbrales a 3, 5 y 7, los tres escalones aparecen en esas llamadas (AC-04).
- El contexto que se mide es el del propio subagente (~79.000 tokens de arranque de un general-purpose), no
  el de la sesión principal (AC-05).
