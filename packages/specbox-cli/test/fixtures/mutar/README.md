# Proyecto de prueba de `specbox mutar` (UC-14802)

Dos proyectos pequeños, uno en TypeScript (`ts/`, Stryker con `node --test`) y otro en Python (`py/`,
mutmut con pytest). `test/mutar.test.mjs` los copia a un repositorio temporal: en `main` están sin la
comprobación del importe negativo, y la rama de la prueba la añade.

- `suma.ts` y `suma.py`: la versión de la rama, con la comprobación (las líneas cambiadas).
- `resta.ts` y `resta.py`: no cambian; no se tienen que mutar.
- `test/suma.test.ts` y `tests/test_suma.py`: la prueba débil sembrada. Sigue en verde aunque se quite
  la comprobación, así que el bloque de mutación queda en rojo. La prueba arreglada está en
  `mutar.test.mjs`.
