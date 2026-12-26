/**
 * lib/examen-patrones.mjs — los ficheros con los que se comprueba una UC, además de sus pruebas y su contrato
 * (US-173 · UC-17301 y UC-17302).
 *
 * Son datos, no código: ampliar la regla es añadir un patrón aquí y subir la versión. Lo que va
 * detrás de «export default» es JSON estricto, como en lib/riesgo-patrones.mjs, para que el servidor
 * pueda leer este mismo fichero.
 *
 * Los globs son como en .gitignore (globMatcher, lib/impact-radius.mjs), que no admite llaves: cada
 * extensión va en su patrón.
 *
 *   configuracion_de_pruebas   la configuración de las pruebas de cada stack, en cualquier carpeta.
 *   ci_local                   el CI local, en la carpeta scripts/ de la raíz.
 *   carpetas_compartidas       nombres de carpeta (no globs), dentro de una de pruebas, de los pasos y las
 *                              utilidades que comparten las pruebas de varias UC.
 *   guardas                    los hooks de SpecBox y su registro.
 *   sin_recibo                 no elige el examen, así que cambiarla no pide otra versión: lo que puede cambiar entre
 *                              el commit del recibo de máquina y el de la PR sin pedir otro recibo (UC-17404).
 *                              Documentación y evidencias, salvo lo que sea del examen. Cualquier otro .md es
 *                              producto: el contenido de una web, una skill.
 *
 * Las dos primeras no cuentan como código: se pueden escribir antes que las pruebas de los criterios
 * (lib/contract-first.mjs). Las guardas sí. Un nombre parecido no cuenta: vite.config.ts y
 * scripts/importar.mjs siguen siendo código.
 */
export default {
  "version": "2026-12-24.2",
  "configuracion_de_pruebas": [
    "**/playwright*.config.*",
    "**/vitest.config.*", "**/vitest.*.config.*", "**/vitest.workspace.*", "**/vitest.setup.*",
    "**/jest.config.*", "**/jest.setup.*",
    "**/cucumber.js", "**/cucumber.cjs", "**/cucumber.mjs", "**/cucumber.json", "**/cucumber.yml", "**/cucumber.yaml",
    "**/conftest.py", "**/pytest.ini", "**/tox.ini",
    "**/phpunit.xml", "**/phpunit.xml.dist",
    "**/dart_test.yaml"
  ],
  "ci_local": ["scripts/ci-local.*", "scripts/ci-local/**"],
  "carpetas_compartidas": ["steps", "support", "soporte", "helpers", "utils", "utilidades", "comun", "common", "fixtures"],
  "guardas": [".claude/hooks/**", ".claude/settings.json"],
  "sin_recibo": ["/*.md", "doc/**", "docs/**", "**/README.md", "**/CHANGELOG.md", ".quality/evidence/**"]
};
