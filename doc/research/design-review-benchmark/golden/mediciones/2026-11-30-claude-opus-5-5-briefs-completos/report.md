# Medición del revisor de diseño · 2026-11-30

> Modelo del revisor: claude-opus-5-5 · Rúbrica: 3840502aff2d · Encargo: b375bede2afa · Nota de vista congelada: sí · Engine: 6.49.0
> Casos: 43 (0 con error) · Tokens: 10.894.973 · Coste: 27.24 USD · Tiempo: 75 min

## Las tres cifras

| Cifra | Resultado | Regla para que el veredicto pueda bloquear |
|---|---|---|
| Falsas alarmas (limpias sin «Approve») | 12 de 12 (100 %) | 10 % o menos |
| Defectos inyectados que señala el revisor | 17 de 24 (70,8 %); con los dudosos, 22 de 24 (91,7 %) | 80 % o más |
| Anclas en las que coincide con el propietario | 1 de 7 (14,3 %); pares en el mismo orden: 8 de 16 (50 %) | — |

**No cumple la regla**: el veredicto sigue en aviso.

## Falsas alarmas

Defectos de severidad alta que el revisor ve en las limpias: 4; de ellos, 3 citan el brief.

| Pantalla limpia | Veredicto | Total |
|---|---|---|
| propuestas | Needs changes | 31/40 |
| participantes | Needs changes | 29/40 |
| site-contacto | Needs changes | 27/40 |
| site-inicio | Needs changes | 26/40 |
| site-actividad | Needs changes | 29/40 |
| panel-proyecto | Needs changes | 26/40 |
| panel-adopcion | Needs changes | 31/40 |
| panel-conexion | Needs changes | 29/40 |
| panel-actividad | Needs changes | 30/40 |
| portal-proyectos | Needs changes | 28/40 |
| portal-resumen | Needs changes | 22/40 |
| portal-roadmap | Needs changes | 23/40 |

## Detección por tipo de defecto

| Tipo | Variantes revisadas | Señaladas por el revisor | Dudosas | Con las dudosas | Sin revisión |
|---|---|---|---|---|---|
| desbordamiento | 3 | 2/3 (66,7 %) | 1 | 3/3 (100 %) | 0 |
| contraste | 3 | 1/3 (33,3 %) | 2 | 3/3 (100 %) | 0 |
| area-pulsacion | 3 | 2/3 (66,7 %) | 1 | 3/3 (100 %) | 0 |
| foco-no-visible | 3 | 2/3 (66,7 %) | 0 | 2/3 (66,7 %) | 0 |
| marca-plantilla | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| desalineado | 3 | 1/3 (33,3 %) | 1 | 2/3 (66,7 %) | 0 |
| texto-cortado | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| cifra-sin-fuente | 3 | 3/3 (100 %) | 0 | 3/3 (100 %) | 0 |
| **Total** | 24 | 17/24 (70,8 %) | 5 | 22/24 (91,7 %) | 0 |

Las variantes sin revisión (error o veredicto ilegible) no cuentan en el total: están en «Aparte».

## Quién detecta cada tipo: las reglas, el revisor, los dos o ninguno

| Tipo | Regla que lo mide | Las reglas | El revisor | Los dos | Solo las reglas | Solo el revisor | Ninguno |
|---|---|---|---|---|---|---|---|
| desbordamiento | `desbordamiento` | 3/3 | 2/3 | 2 | 1 | 0 | 0 |
| contraste | `contraste` | 3/3 | 1/3 | 1 | 2 | 0 | 0 |
| area-pulsacion | `area-pulsacion` | 3/3 | 2/3 | 2 | 1 | 0 | 0 |
| foco-no-visible | ninguna | 0/3 | 2/3 | 0 | 0 | 2 | 1 |
| marca-plantilla | `texto-degradado` | 3/3 | 3/3 | 3 | 0 | 0 | 0 |
| desalineado | ninguna | 0/3 | 1/3 | 0 | 0 | 1 | 2 |
| texto-cortado | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |
| cifra-sin-fuente | ninguna | 0/3 | 3/3 | 0 | 0 | 3 | 0 |

Una variante cuenta para el revisor solo si queda «detectada»; las dudosas, no (ver «Aparte»).

## Cada variante

| Variante | Tipo | Elemento | Reglas | Revisor | Motivo |
|---|---|---|---|---|---|
| participantes--area-pulsacion | area-pulsacion | `button.btn-pri` | sí | detectado | un defecto nombra el tipo y el elemento |
| participantes--cifra-sin-fuente | cifra-sin-fuente | `«Faltan 25 por verificar» → «Faltan 37 por verificar»` | no | detectado | nombra la cifra inyectada |
| propuestas--marca-plantilla | marca-plantilla | `#t-hero` | sí | detectado | un defecto nombra el tipo y el elemento |
| propuestas--foco-no-visible | foco-no-visible | `#enviar` | no | detectado | un defecto nombra el tipo y el elemento |
| site-contacto--contraste | contraste | `#channels-title` | sí | detectado | un defecto nombra el tipo y el elemento |
| site-contacto--texto-cortado | texto-cortado | `#page-title` | no | detectado | un defecto nombra el tipo y el elemento |
| site-actividad--cifra-sin-fuente | cifra-sin-fuente | `«16.886» → «19.204»` | no | detectado | nombra la cifra inyectada |
| site-inicio--marca-plantilla | marca-plantilla | `#hero-title` | sí | detectado | un defecto nombra el tipo y el elemento |
| site-actividad--desalineado | desalineado | `#pace-title` | no | no detectado | ningún defecto de la revisión nombra el tipo ni el elemento |
| panel-proyecto--contraste | contraste | `h1.text-display-xl` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| site-inicio--desbordamiento | desbordamiento | `#story-title` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-proyecto--area-pulsacion | area-pulsacion | `button.size-6` | sí | detectado | un defecto nombra el tipo y el elemento |
| panel-adopcion--texto-cortado | texto-cortado | `h1.text-display-xl` | no | detectado | un defecto nombra el tipo y el elemento |
| panel-adopcion--desalineado | desalineado | `#_r_3_-q` | no | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-actividad--foco-no-visible | foco-no-visible | `button.h-row` | no | no detectado | ningún defecto de la revisión nombra el tipo ni el elemento |
| panel-actividad--desbordamiento | desbordamiento | `h2.text-label` | sí | detectado | un defecto nombra el tipo y el elemento |
| panel-conexion--area-pulsacion | area-pulsacion | `a.text-accent` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| panel-conexion--desbordamiento | desbordamiento | `#ways` | sí | detectado | un defecto nombra el tipo y el elemento |
| portal-proyectos--cifra-sin-fuente | cifra-sin-fuente | `«0 preguntas» → «4 preguntas»` | no | detectado | nombra la cifra inyectada |
| portal-proyectos--contraste | contraste | `h1.text-display-lg` | sí | dudoso | un defecto nombra el tipo o el elemento, no los dos |
| portal-resumen--texto-cortado | texto-cortado | `h1.text-display-xl` | no | detectado | un defecto nombra el tipo y el elemento |
| portal-resumen--marca-plantilla | marca-plantilla | `h1.text-display-xl` | sí | detectado | un defecto nombra el tipo y el elemento |
| portal-roadmap--desalineado | desalineado | `h1.text-display-xl` | no | detectado | un defecto nombra el tipo y el elemento |
| portal-roadmap--foco-no-visible | foco-no-visible | `a.inline-flex.items-center` | no | detectado | un defecto nombra el tipo y el elemento |

## Anclas

| Ancla | Valoración del propietario | Veredicto esperado | Veredicto del revisor | Total | ¿Coincide? |
|---|---|---|---|---|---|
| participantes-stitch | mala | Block | Block | 13/40 | sí |
| participantes-sin-brief | aceptable | Needs changes | Block | 19/40 | no |
| propuestas-sin-brief | excelente | Approve | Block | 19/40 | no |
| participantes-con-direccion | mala | Block | Needs changes | 27/40 | no |
| propuestas-con-pulido | excelente | Approve | Block | 27/40 | no |
| panel-reservas | excelente | Approve | Block | 16/40 | no |
| portal-actividad | aceptable | Needs changes | Block | 17/40 | no |

## Comparación con la medición anterior

| | Anterior (2026-11-30) | Esta (2026-11-30) |
|---|---|---|
| Modelo del revisor | claude-opus-5-5 | claude-opus-5-5 |
| Rúbrica | 3840502aff2d | 3840502aff2d |
| Encargo | b375bede2afa | b375bede2afa |
| Nota de vista congelada | sí | sí |
| Falsas alarmas | 12/12 (100 %) | 12/12 (100 %) |
| Detección | 16/24 (66,7 %) | 17/24 (70,8 %) |
| Anclas | 2/7 (28,6 %) | 1/7 (14,3 %) |
| Pantallas y briefs (huella) | — | 6c4b9516f2ef |
| Defectos altos en limpias que citan el brief | 18 de 21 | 3 de 4 |
| Tokens | 8.585.535 | 10.894.973 |

## Aparte

- Casos sin veredicto: ninguno.
- Casos sin capturas ni reglas: ninguno.
- Variantes dudosas por adjudicar en `adjudicacion.json`: panel-proyecto--contraste, site-inicio--desbordamiento, panel-adopcion--desalineado, panel-conexion--area-pulsacion, portal-proyectos--contraste.
