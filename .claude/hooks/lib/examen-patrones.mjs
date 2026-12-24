/**
 * lib/examen-patrones.mjs — los ficheros que preparan las pruebas y el CI de un proyecto (US-173 · UC-17301).
 *
 * Son datos, no código: ampliar la regla es añadir un patrón aquí y subir la versión. Lo que va
 * detrás de «export default» es JSON estricto, como en lib/riesgo-patrones.mjs, para que el servidor
 * pueda leer este mismo fichero.
 *
 * Ninguno cuenta como código: se pueden escribir antes que las pruebas de los criterios
 * (lib/contract-first.mjs). Los globs son como en .gitignore (globMatcher, lib/impact-radius.mjs), que
 * no admite llaves: cada extensión va en su patrón.
 *
 *   configuracion_de_pruebas   la configuración de las pruebas de cada stack, en cualquier carpeta.
 *   ci_local                   el CI local, en la carpeta scripts/ de la raíz.
 *
 * Un nombre parecido no cuenta: vite.config.ts y scripts/importar.mjs siguen siendo código.
 */
export default {
  "version": "2026-12-24.1",
  "configuracion_de_pruebas": [
    "**/playwright*.config.*",
    "**/vitest.config.*", "**/vitest.*.config.*", "**/vitest.workspace.*", "**/vitest.setup.*",
    "**/jest.config.*", "**/jest.setup.*",
    "**/cucumber.js", "**/cucumber.cjs", "**/cucumber.mjs", "**/cucumber.json", "**/cucumber.yml", "**/cucumber.yaml",
    "**/conftest.py", "**/pytest.ini", "**/tox.ini",
    "**/phpunit.xml", "**/phpunit.xml.dist",
    "**/dart_test.yaml"
  ],
  "ci_local": ["scripts/ci-local.*", "scripts/ci-local/**"]
};
