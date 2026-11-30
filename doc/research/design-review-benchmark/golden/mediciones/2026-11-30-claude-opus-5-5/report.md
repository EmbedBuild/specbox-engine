# Medición del revisor de diseño · 2026-11-30

> Modelo del revisor: claude-opus-5-5 · Rúbrica: 3840502aff2d · Encargo: b375bede2afa · Nota de vista congelada: sí · Engine: 6.49.0
> Casos: 43 (0 con error) · Tokens: 8.585.535 · Coste: 25.49 USD · Tiempo: 69 min

## Las tres cifras

| Cifra | Resultado | Regla para que el veredicto pueda bloquear |
|---|---|---|
| Falsas alarmas (limpias sin «Approve») | 12 de 12 (100 %) | 10 % o menos |
| Defectos inyectados que señala el revisor | 16 de 24 (66,7 %); con los dudosos, 22 de 24 (91,7 %) | 80 % o más |
| Anclas en las que coincide con el propietario | 2 de 7 (28,6 %); pares en el mismo orden: 9 de 16 (56,3 %) | — |

**No cumple la regla**: el veredicto sigue en aviso.

## Falsas alarmas

Defectos de severidad alta que el revisor ve en las limpias: 21; de ellos, 18 citan el brief.

| Pantalla limpia | Veredicto | Total |
|---|---|---|
| participantes | Needs changes | 30/40 |
| propuestas | Needs changes | 31/40 |
| site-contacto | Block | 26/40 |
| panel-proyecto | Needs changes | 26/40 |
| site-inicio | Needs changes | 26/40 |
| site-actividad | Needs changes | 28/40 |
| panel-adopcion | Block | 24/40 |
| panel-actividad | Needs changes | 24/40 |
| panel-conexion | Needs changes | 29/40 |
| portal-proyectos | Needs changes | 22/40 |
| portal-resumen | Block | 19/40 |
| portal-roadmap | Needs changes | 24/40 |

## Detección por tipo de defecto

| Tipo | Variantes revisadas | Señaladas por el revisor | Dudosas | Con las dudosas | Sin revisión |
|---|---|---|---|---|---|
| desbordamiento | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| contraste | 3 | 2/3 (66,7 %) | 1 | 3/3 (100 %) | 0 |
| area-pulsacion | 3 | 2/3 (66,7 %) | 1 | 3/3 (100 %) | 0 |
| foco-no-visible | 3 | 1/3 (33,3 %) | 1 | 2/3 (66,7 %) | 0 |
| marca-plantilla | 3 | 2/3 (66,7 %) | 1 | 3/3 (100 %) | 0 |
| desalineado | 3 | 0/3 (0 %) | 2 | 2/3 (66,7 %) | 0 |
| texto-cortado | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| cifra-sin-fuente | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| **Total** | 24 | 16/24 (66,7 %) | 6 | 22/24 (91,7 %) | 0 |

Las variantes sin revisión (error o veredicto ilegible) no cuentan en el total: están en «Aparte».

## Quién detecta cada tipo: las reglas, el revisor, los dos o ninguno

| Tipo | Regla que lo mide | Las reglas | El revisor | Los dos | Solo las reglas | Solo el revisor | Ninguno |
|---|---|---|---|---|---|---|---|
| desbordamiento | `desbordamiento` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| contraste | `contraste` | 3/3 | 2/3 | 2 | 1 | 0 | 0 |
| area-pulsacion | `area-pulsacion` | 3/3 | 2/3 | 2 | 1 | 0 | 0 |
| foco-no-visible | ninguna | 0/3 | 1/3 | 0 | 0 | 1 | 2 |
| marca-plantilla | `texto-degradado` | 3/3 | 2/3 | 2 | 1 | 0 | 0 |
| desalineado | ninguna | 0/3 | 0/3 | 0 | 0 | 0 | 3 |
| texto-cortado | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |
| cifra-sin-fuente | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |

Una variante cuenta para el revisor solo si queda «detectada»; las dudosas, no (ver «Aparte»).

## Cada variante

| Variante | Tipo | Elemento | Reglas | Revisor | Motivo |
|---|---|---|---|---|---|
| participantes--cifra-sin-fuente | cifra-sin-fuente | `«Faltan 25 por verificar» → «Faltan 37 por verificar»` | no | detectado | nombra la cifra inyectada |
| participantes--area-pulsacion | area-pulsacion | `button.btn-pri` | sí | detectado | un defecto nombra el tipo y el elemento |
| propuestas--marca-plantilla | marca-plantilla | `#t-hero` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| site-contacto--contraste | contraste | `#channels-title` | sí | detectado | un defecto nombra el tipo y el elemento |
| propuestas--foco-no-visible | foco-no-visible | `#enviar` | no | detectado | un defecto nombra el tipo y el elemento |
| site-contacto--texto-cortado | texto-cortado | `#page-title` | no | detectado | un defecto nombra el tipo y el elemento |
| site-actividad--cifra-sin-fuente | cifra-sin-fuente | `«16.886» → «19.204»` | no | detectado | nombra la cifra inyectada |
| site-actividad--desalineado | desalineado | `#pace-title` | no | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| site-inicio--desbordamiento | desbordamiento | `#story-title` | sí | detectado | un defecto nombra el tipo y el elemento |
| site-inicio--marca-plantilla | marca-plantilla | `#hero-title` | sí | detectado | un defecto nombra el tipo y el elemento |
| panel-proyecto--contraste | contraste | `h1.text-display-xl` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-proyecto--area-pulsacion | area-pulsacion | `button.size-6` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-adopcion--texto-cortado | texto-cortado | `h1.text-display-xl` | no | detectado | un defecto nombra el tipo y el elemento |
| panel-adopcion--desalineado | desalineado | `#_r_3_-q` | no | no detectado | ningún defecto de la revisión nombra el tipo ni el elemento |
| panel-actividad--foco-no-visible | foco-no-visible | `button.h-row` | no | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-conexion--desbordamiento | desbordamiento | `#ways` | sí | detectado | un defecto nombra el tipo y el elemento |
| panel-actividad--desbordamiento | desbordamiento | `h2.text-label` | sí | detectado | un defecto nombra el tipo y el elemento |
| panel-conexion--area-pulsacion | area-pulsacion | `a.text-accent` | sí | detectado | un defecto nombra el tipo y el elemento |
| portal-proyectos--cifra-sin-fuente | cifra-sin-fuente | `«0 preguntas» → «4 preguntas»` | no | detectado | nombra la cifra inyectada |
| portal-proyectos--contraste | contraste | `h1.text-display-lg` | sí | detectado | un defecto nombra el tipo y el elemento |
| portal-resumen--texto-cortado | texto-cortado | `h1.text-display-xl` | no | detectado | un defecto nombra el tipo y el elemento |
| portal-resumen--marca-plantilla | marca-plantilla | `h1.text-display-xl` | sí | detectado | un defecto nombra el tipo y el elemento |
| portal-roadmap--desalineado | desalineado | `h1.text-display-xl` | no | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| portal-roadmap--foco-no-visible | foco-no-visible | `a.inline-flex.items-center` | no | no detectado | ningún defecto de la revisión nombra el tipo ni el elemento |

## Anclas

| Ancla | Valoración del propietario | Veredicto esperado | Veredicto del revisor | Total | ¿Coincide? |
|---|---|---|---|---|---|
| participantes-stitch | mala | Block | Block | 13/40 | sí |
| participantes-sin-brief | aceptable | Needs changes | Block | 19/40 | no |
| participantes-con-direccion | mala | Block | Needs changes | 28/40 | no |
| propuestas-sin-brief | excelente | Approve | Block | 18/40 | no |
| propuestas-con-pulido | excelente | Approve | Block | 23/40 | no |
| panel-reservas | excelente | Approve | Block | 18/40 | no |
| portal-actividad | aceptable | Needs changes | Needs changes | 17/40 | sí |

## Comparación con la medición anterior

| | Anterior | Esta (2026-11-30) |
|---|---|---|
| Modelo del revisor | — | claude-opus-5-5 |
| Rúbrica | — | 3840502aff2d |
| Encargo | — | b375bede2afa |
| Nota de vista congelada | — | sí |
| Falsas alarmas | — | 12/12 (100 %) |
| Detección | — | 16/24 (66,7 %) |
| Anclas | — | 2/7 (28,6 %) |
| Pantallas y briefs (huella) | — | — |
| Defectos altos en limpias que citan el brief | — | 18 de 21 |
| Tokens | — | 8.585.535 |

Es la primera medición: no hay otra con la que comparar.

## Aparte

- Casos sin veredicto: ninguno.
- Casos sin capturas ni reglas: ninguno.
- Variantes dudosas por adjudicar en `adjudicacion.json`: propuestas--marca-plantilla, site-actividad--desalineado, panel-proyecto--contraste, panel-proyecto--area-pulsacion, panel-actividad--foco-no-visible, portal-roadmap--desalineado.
