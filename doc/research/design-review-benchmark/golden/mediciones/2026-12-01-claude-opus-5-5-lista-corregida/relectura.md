# Relectura de la tercera medición

Esta carpeta no es una medición nueva. Vuelve a leer, con `golden.mjs reparse`, las revisiones y las
reglas de `2026-12-01-claude-opus-5-5-lista/`. Usa las listas de los cuatro portales ya corregidas, sin
el punto «Ningún texto usa vocabulario técnico». Las revisiones no se copian aquí porque son las mismas:
solo se guardan los resultados, las cifras y el informe. El revisor no se
volvió a lanzar, así que los tokens, el coste y el tiempo de `meta.json` son los de la medición de
origen.

`meta.json` lleva la huella de los briefs de hoy en `conjunto.pantallas_y_briefs`. La de los briefs que
vio el revisor está en `relectura.pantallas_y_briefs_revisadas`.

Hay un límite. El revisor vio el punto en su lista; sin él quizá habría marcado otra cosa. Solo una
medición nueva lo confirmaría.

Para repetirla, copia `revisiones/`, `reglas/`, `results.jsonl` y `meta.json` de la medición de origen
en esta carpeta, pon en `meta.json` el campo `relectura` y la huella de los briefs de hoy, y ejecuta:

```bash
node scripts/design-golden/golden.mjs reparse \
  --from doc/research/design-review-benchmark/golden/mediciones/2026-12-01-claude-opus-5-5-lista-corregida \
  --previous doc/research/design-review-benchmark/golden/mediciones/2026-12-01-claude-opus-5-5-lista
```

Cifras, motivo y lectura: `../../README.md`, «Relectura con la lista de los portales corregida».
