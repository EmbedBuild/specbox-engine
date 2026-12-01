# Medición del revisor de diseño · 2026-12-01

> Modelo del revisor: claude-opus-5-5 · Rúbrica: 05ad474d9ea8 · Encargo: 1d3a8ea26eb9 · Nota de vista congelada: sí · Engine: 6.50.0
> Casos: 43 (0 con error) · Tokens: 10.242.709 · Coste: 22.93 USD · Tiempo: 55 min

## Las tres cifras

| Cifra | Resultado | Regla para que el veredicto pueda bloquear |
|---|---|---|
| Falsas alarmas (limpias sin «Approve») | 9 de 12 (75 %) | 10 % o menos |
| Detección de la verificación: veredicto distinto de «Approve» y un punto o una regla que nombra el defecto | 22 de 24 (91,7 %) | 80 % o más |
| Defectos inyectados que señala el revisor solo | 22 de 24 (91,7 %); con los dudosos, 24 de 24 (100 %) | — |
| Anclas en las que coincide con el propietario | 2 de 7 (28,6 %); pares en el mismo orden: 11 de 16 (68,8 %) | — |

**No cumple la regla**: el veredicto sigue en aviso.

## Falsas alarmas

Defectos de severidad alta que el revisor ve en las limpias: 2; de ellos, 1 citan el brief.

| Pantalla limpia | Veredicto | Total | Tarea | Estética | No cumplen | Sin justificar | Sin revisar |
|---|---|---|---|---|---|---|---|
| site-contacto | Needs changes | 37/40 | 19/20 | 18/20 | F-17, F-19 | ninguno | ninguno |
| propuestas | Approve | 40/40 | 20/20 | 20/20 | ninguno | ninguno | ninguno |
| participantes | Block | 39/40 | 19/20 | 20/20 | F-15 | ninguno | ninguno |
| site-inicio | Needs changes | 36/40 | 18/20 | 18/20 | F-18, F-20 | ninguno | ninguno |
| site-actividad | Approve | 38/40 | 20/20 | 18/20 | F-19 | ninguno | ninguno |
| panel-proyecto | Block | 35/40 | 19/20 | 16/20 | C-02, F-19, F-20 | ninguno | ninguno |
| panel-actividad | Needs changes | 39/40 | 19/20 | 20/20 | F-17 | ninguno | ninguno |
| panel-conexion | Approve | 40/40 | 20/20 | 20/20 | ninguno | ninguno | ninguno |
| panel-adopcion | Needs changes | 39/40 | 19/20 | 20/20 | C-04 | ninguno | ninguno |
| portal-resumen | Needs changes | 38/40 | 18/20 | 20/20 | F-18 | ninguno | ninguno |
| portal-proyectos | Needs changes | 34/40 | 16/20 | 18/20 | C-03, F-17, F-20 | ninguno | ninguno |
| portal-roadmap | Needs changes | 35/40 | 19/20 | 16/20 | F-17, F-19, F-20 | ninguno | ninguno |

## Detección por tipo de defecto

| Tipo | Variantes revisadas | Detectadas por la verificación | Señaladas por el revisor | Dudosas | Con las dudosas | Sin revisión |
|---|---|---|---|---|---|---|
| desbordamiento | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| contraste | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| area-pulsacion | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| foco-no-visible | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| marca-plantilla | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| desalineado | 3 | 1/3 (33,3 %) | 1/3 (33,3 %) | 2 | 3/3 (100 %) | 0 |
| texto-cortado | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| cifra-sin-fuente | 3 | 3/3 (100 %) | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| **Total** | 24 | 22/24 (91,7 %) | 22/24 (91,7 %) | 2 | 24/24 (100 %) | 0 |

Las variantes sin revisión (error o veredicto ilegible) no cuentan en el total: están en «Aparte».

## Quién detecta cada tipo: las reglas, el revisor, los dos o ninguno

| Tipo | Regla que lo mide | Las reglas | El revisor | Los dos | Solo las reglas | Solo el revisor | Ninguno |
|---|---|---|---|---|---|---|---|
| desbordamiento | `desbordamiento` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| contraste | `contraste` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| area-pulsacion | `area-pulsacion` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| foco-no-visible | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |
| marca-plantilla | `texto-degradado` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| desalineado | ninguna | 0/3 | 1/3 | 0 | 0 | 1 | 2 |
| texto-cortado | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |
| cifra-sin-fuente | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |

Una variante cuenta para el revisor solo si queda «detectada»; las dudosas, no (ver «Aparte»).

## Cada variante

| Variante | Tipo | Elemento | Veredicto | Reglas | Revisor | Verificación | Motivo |
|---|---|---|---|---|---|---|---|
| participantes--cifra-sin-fuente | cifra-sin-fuente | `«Faltan 25 por verificar» → «Faltan 37 por verificar»` | Block | no | detectado | detectada | nombra la cifra inyectada |
| propuestas--marca-plantilla | marca-plantilla | `#t-hero` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| participantes--area-pulsacion | area-pulsacion | `button.btn-pri` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| propuestas--foco-no-visible | foco-no-visible | `#enviar` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| site-contacto--contraste | contraste | `#channels-title` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| site-contacto--texto-cortado | texto-cortado | `#page-title` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| site-actividad--cifra-sin-fuente | cifra-sin-fuente | `«16.886» → «19.204»` | Block | no | detectado | detectada | nombra la cifra inyectada |
| site-inicio--marca-plantilla | marca-plantilla | `#hero-title` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| site-actividad--desalineado | desalineado | `#pace-title` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| site-inicio--desbordamiento | desbordamiento | `#story-title` | Block | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-proyecto--area-pulsacion | area-pulsacion | `button.size-6` | Block | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-adopcion--texto-cortado | texto-cortado | `h1.text-display-xl` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-proyecto--contraste | contraste | `h1.text-display-xl` | Block | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-adopcion--desalineado | desalineado | `#_r_3_-q` | Needs changes | no | dudoso | no | un defecto nombra el tipo o el elemento, no los dos |
| panel-actividad--desbordamiento | desbordamiento | `h2.text-label` | Block | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-conexion--area-pulsacion | area-pulsacion | `a.text-accent` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-actividad--foco-no-visible | foco-no-visible | `button.h-row` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| panel-conexion--desbordamiento | desbordamiento | `#ways` | Block | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| portal-proyectos--cifra-sin-fuente | cifra-sin-fuente | `«0 preguntas» → «4 preguntas»` | Block | no | detectado | detectada | nombra la cifra inyectada |
| portal-proyectos--contraste | contraste | `h1.text-display-lg` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| portal-resumen--texto-cortado | texto-cortado | `h1.text-display-xl` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |
| portal-resumen--marca-plantilla | marca-plantilla | `h1.text-display-xl` | Needs changes | sí | detectado | detectada | un defecto nombra el tipo y el elemento |
| portal-roadmap--desalineado | desalineado | `h1.text-display-xl` | Needs changes | no | dudoso | no | un defecto nombra el tipo o el elemento, no los dos |
| portal-roadmap--foco-no-visible | foco-no-visible | `a.inline-flex.items-center` | Needs changes | no | detectado | detectada | un defecto nombra el tipo y el elemento |

## Anclas

| Ancla | Valoración del propietario | Veredicto esperado | Veredicto del revisor | Total | ¿Coincide? |
|---|---|---|---|---|---|
| participantes-stitch | mala | Block | Block | 13/40 | sí |
| participantes-sin-brief | aceptable | Needs changes | Block | 27/40 | no |
| participantes-con-direccion | mala | Block | Block | 34/40 | sí |
| propuestas-sin-brief | excelente | Approve | Block | 32/40 | no |
| panel-reservas | excelente | Approve | Block | 27/40 | no |
| propuestas-con-pulido | excelente | Approve | Block | 36/40 | no |
| portal-actividad | aceptable | Needs changes | Block | 25/40 | no |

## Comparación con la medición anterior

| | Anterior (2026-12-01) | Esta (2026-12-01) |
|---|---|---|
| Modelo del revisor | claude-opus-5-5 | claude-opus-5-5 |
| Rúbrica | 05ad474d9ea8 | 05ad474d9ea8 |
| Encargo | 1d3a8ea26eb9 | 1d3a8ea26eb9 |
| Nota de vista congelada | sí | sí |
| Falsas alarmas | 9/12 (75 %) | 9/12 (75 %) |
| Detección de la verificación | 22/24 (91,7 %) | 22/24 (91,7 %) |
| Detección del revisor solo | 22/24 (91,7 %) | 22/24 (91,7 %) |
| Anclas | 2/7 (28,6 %) | 2/7 (28,6 %) |
| Pantallas y briefs (huella) | 17228a80150f | 93daa56672f1 |
| Defectos altos en limpias que citan el brief | 2 de 5 | 1 de 2 |
| Tokens | 10.242.709 | 10.242.709 |

## Aparte

- Casos sin veredicto: ninguno.
- Casos sin capturas ni reglas: ninguno.
- Variantes dudosas por adjudicar en `adjudicacion.json`: panel-adopcion--desalineado, portal-roadmap--desalineado.
