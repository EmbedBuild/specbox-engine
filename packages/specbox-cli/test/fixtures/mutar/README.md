# Proyecto de prueba de `specbox mutar` (UC-14802)

Dos proyectos pequeños, uno en TypeScript (`ts/`, Stryker con `node --test`) y otro en Python (`py/`,
mutmut con pytest). `test/mutar.test.mjs` los copia a un repositorio temporal: en `main` están sin la
comprobación del importe negativo, y la rama de la prueba la añade.

- `suma.ts` y `suma.py`: la versión de la rama, con la comprobación (las líneas cambiadas).
- `resta.ts` y `resta.py`: no cambian; no se tienen que mutar.
- `test/suma.test.ts` y `tests/test_suma.py`: la prueba débil sembrada. Sigue en verde aunque se quite
  la comprobación, así que el bloque de mutación queda en rojo. La prueba arreglada está en
  `mutar.test.mjs`.

## PHP con Infection (UC-15302)

- `php/`: un proyecto PHP plano (PHP 8.4, PHPUnit 11 e Infection 0.35, `composer.lock` fijado) con
  `src/Suma.php`, la prueba débil sembrada en `tests/SumaTest.php`, `phpunit.xml` e `infection.json5`
  (con comentarios y comas finales, y un `minMsi` que `specbox mutar` pisa). `Dockerfile` es la imagen
  de pruebas: PHP 8.4 CLI con pcov, git y Composer. `test/mutar-php.test.mjs` la construye una vez por
  huella del Dockerfile, instala `vendor/` una vez por huella del `composer.lock` y lanza el bloque con
  `SPECBOX_PHP=docker run …`; en `main`, `src/Suma.php` va sin la comprobación del negativo.
- `infection/`: salidas de un Infection 0.35.15 de verdad sobre ese proyecto, con la forma real de su
  informe JSON (`--logger-json`): `escapa.json` (la prueba débil: un `LessThan` sobrevive en la línea
  11), `varias-lineas.json` (un `Plus` que junta dos líneas en una) y `sin-ficheros.out` (lo que dice
  cuando su `git diff` no ve ningún fichero). Las rutas son las del contenedor (`/app/...`).
