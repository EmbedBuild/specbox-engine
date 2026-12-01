# Medir al revisor de diseño con el conjunto dorado (US-130)

El revisor aislado de `/design-review verify` da un veredicto («Approve», «Needs changes» o «Block»)
sobre cada pantalla. Hasta US-130 nadie sabía cuánto acertaba, y por eso su veredicto solo avisa. Este
directorio tiene las órdenes que lo miden con pantallas de las que ya se sabe el veredicto.

## La regla, fijada antes de medir

El veredicto puede pasar a bloqueo en un proyecto solo con una medición que cumpla:

- **falsas alarmas del 10 % o menos**: pantallas limpias con un veredicto distinto de «Approve»;
- **detección del 80 % o más**: defectos inyectados que la verificación entera señala. Una variante
  cuenta como detectada cuando su veredicto calculado no es «Approve» y un punto que no cumple, o un
  hallazgo de la regla de su tipo, nombra el tipo y el elemento. Lo decidió Jesús el 2026-11-30 (US-133).
  El informe da aparte la detección del revisor solo.

Se repite la medición al cambiar el modelo del revisor, la rúbrica o el encargo. La guía que lo dice a
quien usa la skill es `.claude/skills/design-review/reference/verify.md` (§5).

## Las órdenes

Todas son de `golden.mjs` (la cabecera del fichero las detalla):

| Orden | Para qué |
|---|---|
| `build`, `check`, `probe`, `capture`, `freeze` | Construir y comprobar el conjunto (UC-13001) |
| `measure [--model <modelo>] [--parallel N]` | Pasar al revisor por los 43 casos y escribir la medición (UC-13002) |
| `report --from <carpeta>` | Volver a calcular el informe, por ejemplo tras adjudicar los dudosos |
| `reparse --from <carpeta>` | Volver a leer las revisiones guardadas con el lector de hoy y rehacer `results.jsonl` y el informe, sin revisor ni navegador (UC-13303) |

```bash
export SPECBOX_PLAYWRIGHT=<ruta>/node_modules/playwright   # el de un proyecto con e2e
node scripts/design-golden/golden.mjs measure --model claude-opus-5-5 --parallel 3
# → doc/research/design-review-benchmark/golden/mediciones/<fecha>-<modelo>/report.md
```

## Qué se controla para que la medición sea justa

- **El revisor no sabe qué se mide.** Cada caso va en una carpeta con nombre opaco, fuera del
  repositorio, con lo mismo que recibe un revisor de verdad: la pantalla, su brief y la rúbrica. Ni el
  manifiesto, ni el tipo de defecto, ni el nombre de la pantalla.
- **El mismo encargo que en el uso real**: `reference/reviewer-brief.md`, el texto que usan
  `/design-review` y `/implement`. La medición guarda su huella y la de la rúbrica.
- **Un revisor sin contexto del proyecto**: `claude -p` solo con `Read`, `Grep` y `Glob`, sin ajustes ni
  MCP y sin guardar la sesión. Fuera del repositorio no carga ningún `CLAUDE.md` ni memoria.
- **La pantalla está congelada, y se le dice.** Las pantallas no llevan scripts. Sin avisarlo, el
  revisor penaliza que un buscador o un filtro no respondan, que es un efecto de congelar. Cada brief
  lleva una nota neutra que no dice nada del defecto (decisión del 2026-11-30), y su huella va en la
  medición.
- **Ningún modelo juzga al revisor.** Lo que señala se empareja con el defecto inyectado por palabras
  del tipo y por el elemento. Lo que no queda claro sale «dudoso», y lo adjudica una persona en
  `adjudicacion.json`. La detección se da con y sin los dudosos.
- **El veredicto no lo escribe el revisor** (US-133). El revisor marca la lista de comprobación de cada
  caso: la de su brief y los puntos fijos de la web, en `lista.json` de su carpeta. `verdict.mjs`
  calcula el veredicto con esas marcas, el JSON de `verify` y el código del caso, y `results.jsonl`
  guarda por caso:
  - el veredicto calculado y el que escribió el revisor, si lo hizo;
  - los puntos que no cumplen, los «sin justificar» y los «sin revisar»;
  - las notas de tarea y de estética;
  - los hallazgos de las reglas con su selector.

  Las revisiones de las mediciones anteriores, sin lista, se siguen leyendo con su veredicto escrito.
- **Una revisión sin veredicto se repite una vez**, como en `/design-review verify`: es la que deja sin
  revisar un punto esencial. Si sigue sin veredicto, cuenta contra el revisor: una limpia sin veredicto
  es una falsa alarma y una variante sin veredicto no está detectada. No sale de la cuenta.
- **Se puede recalcular sin volver a pagar.** La medición guarda en `reglas/<caso>.json` los anchos y
  los hallazgos de las reglas de cada caso. Con eso y con `revisiones/`, `reparse` vuelve a calcular
  todo si cambia cómo se lee una revisión.
- **La regla detecta solo si nombra el defecto.** Su punto tiene que no cumplir, porque un hallazgo
  justificado por el brief no cuenta, y el hallazgo tiene que ser nuevo: la limpia no lo tenía. Como la
  variante solo cambia el elemento inyectado, un hallazgo nuevo de su regla sale de ese elemento. No se
  casa por el selector, porque `verify` da el desbordamiento en `html` y arma el selector con la primera
  clase del elemento, que suele ser otra.
- **Una respuesta sin puntos ni veredicto** (en prosa o vacía) también se repite. Si sigue igual, cuenta
  como una lista sin marcar.

## Coste

Cada caso lee la pantalla congelada entera (decenas o cientos de KB de HTML y CSS) y sus dos capturas.
La primera medición con `claude-opus-5-5` gastó unos 200.000 tokens y 1,6 minutos de revisor por caso,
casi todo caché: 8,6 millones de tokens (25,49 USD a precio de lista) para los 43 casos. Con un modelo
pequeño, en la prueba de humo, fueron unos 123.000 por caso. `meta.json` guarda el consumo real.

## Límites

- 12 limpias y 24 variantes: cada cifra va con su número sobre el total, y una diferencia de una o dos
  pantallas entre mediciones no significa nada.
- El defecto de estilo va al final de la última hoja, con `!important`. Un revisor que lee el código
  lo encuentra ahí con más facilidad que un error real repartido por la hoja.
- El revisor es un modelo: la misma medición repetida puede variar.
