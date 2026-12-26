/**
 * UC-15702 (US-157): las órdenes que un subagente no lanza, su clasificador puro (lib/subagent-commands.mjs).
 *
 * Solo cuenta el programa (por su nombre, sin la ruta) y su subcomando, después de quitar los envoltorios
 * (`bash -c`, `docker compose exec`, `cd … &&`, `npx`, `php`, `composer exec`, `pnpm`…). El resto del texto
 * (lo que va entre comillas, un heredoc, el mensaje de un commit) no es una orden.
 *
 * - AC-01: CI local, mutación y e2e, también dentro de `docker compose exec` o tras `cd … &&`.
 * - AC-02: instalar Stryker, Infection o mutmut con npm, pnpm, yarn, composer o pip.
 * - AC-03: `sleep` dentro de `while`/`until`, o de 10 s o más (con unidades).
 * - AC-04: lint, compilación y pruebas de un fichero pasan.
 * - AC-07: `specbox.subagentes.ordenes` con `anadir` y `quitar`.
 * - AC-08: los `details` del evento, solo el tipo de subagente y la clase de orden.
 *
 * Ejecutar: node --test tests/hooks/subagent-commands.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASES,
  DE_SERIE,
  clasificar,
  detallesDe,
  ordenesDe,
  reglasDe,
  segundosDeSleep,
} from '../../.claude/hooks/lib/subagent-commands.mjs';

/** Cada orden de `ordenes` cae en `clase` (y, si se da, con ese `programa`). */
function vetadas(clase, ordenes, config = {}) {
  for (const orden of ordenes) {
    const r = clasificar(orden, config);
    assert.ok(r, `tenía que vetarse: ${orden}`);
    assert.equal(r.clase, clase, `${orden}: clase ${r.clase}`);
    assert.equal(typeof r.programa, 'string', orden);
  }
}

function pasan(ordenes, config = {}) {
  for (const orden of ordenes) assert.equal(clasificar(orden, config), null, `no tenía que vetarse: ${orden}`);
}

// ── AC-01 ──────────────────────────────────────────────────────────

test('AC-01: el CI local, la mutación y las e2e quedan vetados, también dentro de docker compose exec o tras cd … &&', () => {
  vetadas('ci', [
    'bash scripts/ci-local.sh',
    'bash scripts/ci-local.sh native hooks',
    './scripts/ci-local.sh',
    'sh scripts/ci-local.sh',
    'pnpm ci:local',
    'pnpm run ci:local',
    'npm run ci:local',
    'yarn ci:local',
    'cd repositorios/specbox-engine && bash scripts/ci-local.sh',
    'cd app; pnpm ci:local 2>&1 | tail -40',
    'CI=1 bash scripts/ci-local.sh hooks',
    'specbox recibo UC-17403',
    'npx -y specbox@6.63.0 recibo UC-17403',
    'node packages/specbox-cli/bin/specbox.mjs recibo enviar',
    'time timeout 600 bash scripts/ci-local.sh',
    'docker compose exec app bash scripts/ci-local.sh',
  ]);
  vetadas('mutacion', [
    'vendor/bin/infection --threads=4',
    'php vendor/bin/infection --only-covering-test-cases',
    'php infection.phar',
    'npx stryker run',
    'mutmut run',
    'specbox mutar',
    'npx specbox mutar --listar',
    'node packages/specbox-cli/bin/specbox.mjs mutar',
    'docker compose exec app vendor/bin/infection',
    'docker compose exec -T app php vendor/bin/infection --threads=4',
    'docker-compose exec app vendor/bin/infection',
    'docker exec -it web vendor/bin/infection',
    'cd backend && vendor/bin/infection',
  ]);
  vetadas('e2e', [
    'npx playwright test',
    'npx playwright test tests/e2e/login.spec.ts --project=chromium',
    'playwright test',
    'maestro test .maestro/',
    'patrol test -t integration_test/app_test.dart',
    'specbox e2e afectadas --uc UC-15702',
    'cd frontend && npx playwright test',
    'docker compose exec web npx playwright test',
  ]);
  // El programa que casó viene en la respuesta.
  assert.deepEqual(clasificar('npx playwright test'), { clase: 'e2e', programa: 'playwright test' });
  assert.deepEqual(clasificar('bash scripts/ci-local.sh'), { clase: 'ci', programa: 'ci-local.sh' });
  assert.deepEqual(clasificar('docker compose exec app vendor/bin/infection'), { clase: 'mutacion', programa: 'infection' });
});

// ── AC-02 ──────────────────────────────────────────────────────────

test('AC-02: instalar Stryker, Infection o mutmut con npm, pnpm, yarn, composer o pip queda vetado', () => {
  vetadas('instalacion', [
    'npm install -D @stryker-mutator/core',
    'npm i --save-dev @stryker-mutator/core@8.7.1 @stryker-mutator/typescript-checker',
    'npm install --global @stryker-mutator/core',
    'pnpm add -D @stryker-mutator/core',
    'pnpm --filter web add -D @stryker-mutator/vitest-runner',
    'yarn add --dev @stryker-mutator/jest-runner',
    'yarn global add @stryker-mutator/core',
    'bun add -d @stryker-mutator/core',
    'composer require --dev infection/infection',
    'composer require infection/infection:^0.29',
    'composer global require infection/infection',
    'pip install mutmut',
    "pip3 install 'mutmut==2.4.4'",
    'python -m pip install mutmut',
    'python3 -m pip install --user mutmut>=3',
    'uv pip install mutmut',
    'uv add --dev mutmut',
    'docker compose exec app composer require --dev infection/infection',
    "bash -c 'npm i -D @stryker-mutator/core'",
  ]);
  assert.deepEqual(clasificar('composer require --dev infection/infection'), { clase: 'instalacion', programa: 'infection/infection' });
  // Otros paquetes, o instalar sin nombrar un mutador, no cuentan.
  pasan([
    'npm install',
    'npm ci',
    'pnpm install',
    'pnpm add -D vitest',
    'composer install',
    'composer require laravel/sanctum',
    'composer require --dev infection/extension-installer',
    'pip install pytest',
    'pip install mutmut-extra',
    'pip install -r requirements.txt',
    'npm ls @stryker-mutator/core',
    'pnpm remove @stryker-mutator/core',
  ]);
});

// ── AC-03 ──────────────────────────────────────────────────────────

test('AC-03: un sleep dentro de un bucle while o until, o de 10 s o más, queda vetado', () => {
  vetadas('espera', [
    'while true; do sleep 1; done',
    'until curl -s localhost:3000 >/dev/null; do sleep 2; done',
    'until [ -f .listo ]; do sleep 0.5; done',
    'while ! docker compose exec db pg_isready\ndo\n  sleep 1\ndone',
    'while sleep 5; do ls; done',
    'for f in a b; do while true; do sleep 1; done; done',
    "bash -c 'while true; do sleep 1; done'",
    'while true; do bash -c "sleep 1"; done',
    'sleep 30',
    'sleep 10',
    'sleep 30 && cat salida.log',
    'npx playwright install && sleep 60',
  ]);
  pasan(['sleep 2', 'sleep 9', 'sleep 2 && ls', 'echo "while true; do sleep 1; done"']);
});

// ── AC-04 ──────────────────────────────────────────────────────────

test('AC-04: el lint, la compilación y las pruebas de un fichero concreto pasan', () => {
  pasan([
    'ruff check src/x.py',
    'ruff format --check .',
    'npx eslint src/x.ts',
    'pnpm exec tsc --noEmit',
    'tsc -p .',
    'pytest tests/x.py -q',
    'uv run pytest tests/test_x.py::test_y',
    'python -m pytest tests/test_x.py',
    'node --test tests/x.test.mjs',
    'node --check .claude/hooks/subagent-guard.mjs',
    'vendor/bin/phpunit --filter UserTest',
    'php artisan test --filter=UserTest',
    'docker compose exec app php artisan test --filter UserTest',
    'vendor/bin/pint --test app/Models/User.php',
    'vendor/bin/phpstan analyse app/Models/User.php',
    'dart analyze lib/',
    'flutter test test/widget_test.dart',
    'npm test -- tests/x.test.ts',
    'pnpm test',
    'go test ./pkg/...',
    'npx playwright install --with-deps chromium',
    'specbox phpunit afectadas --uc UC-15702',
    'specbox hooks update',
    'npm run lint',
    'docker compose up -d',
    'docker compose logs app',
    'docker compose exec app tail -n 50 storage/logs/laravel.log',
    'while read l; do echo "$l"; done < lista.txt',
    'timeout 5 sleep 3',
    'bash -n scripts/x.sh',
    'bash -n scripts/ci-local.sh',
    'sh -n scripts/ci-local.sh',
    "python -c 'import time; print(1)'",
    "node -e 'console.log(1)'",
  ]);
});

// ── AC-07 ──────────────────────────────────────────────────────────

test('AC-07: specbox.subagentes.ordenes admite anadir y quitar, desde settings.json o settings.local.json', () => {
  // anadir: un programa o programa + subcomando; la clase, de las cinco del tablero (por defecto, ci).
  const anadir = { anadir: ['artisan dusk', { patron: 'make e2e', clase: 'e2e' }, { patron: 'vendor/bin/paratest', clase: 'inventada' }] };
  assert.deepEqual(clasificar('php artisan dusk', anadir), { clase: 'ci', programa: 'artisan dusk' });
  assert.deepEqual(clasificar('make e2e', anadir), { clase: 'e2e', programa: 'make e2e' });
  assert.deepEqual(clasificar('./vendor/bin/paratest -p8', anadir), { clase: 'ci', programa: 'paratest' }, 'una clase que no existe cae en ci');
  pasan(['php artisan test', 'make build'], anadir);

  // quitar: de los de serie, por su patrón.
  pasan(['npx playwright test'], { quitar: ['playwright test'] });
  pasan(['bash scripts/ci-local.sh'], { quitar: ['ci-local.sh'] });
  vetadas('ci', ['pnpm ci:local'], { quitar: ['ci-local.sh'] });
  pasan(['pnpm ci:local'], { quitar: ['ci:local'] });
  vetadas('e2e', ['maestro test .maestro/'], { quitar: ['playwright test'] });
  pasan(['sleep 30', 'while true; do sleep 1; done'], { quitar: ['sleep'] });
  pasan(['mutmut run', 'pip install mutmut'], { quitar: ['mutmut'] });
  pasan(['npm i -D @stryker-mutator/core'], { quitar: ['@stryker-mutator/*'] });
  vetadas('mutacion', ['npx stryker run'], { quitar: ['@stryker-mutator/*'] });

  // Las dos configuraciones se suman.
  const config = ordenesDe(
    { specbox: { subagentes: { ordenes: { anadir: ['artisan dusk'] } } } },
    { specbox: { subagentes: { ordenes: { quitar: ['sleep'], anadir: [{ patron: 'make e2e', clase: 'e2e' }] } } } },
    null,
    { otra: 'cosa' },
  );
  assert.equal(clasificar('php artisan dusk', config).clase, 'ci');
  assert.equal(clasificar('make e2e', config).clase, 'e2e');
  assert.equal(clasificar('sleep 30', config), null);
  assert.equal(clasificar('pnpm ci:local', config).clase, 'ci');
  assert.deepEqual(ordenesDe(), { anadir: [], quitar: [] });

  // Las de serie, sin configuración.
  assert.equal(reglasDe({}).length, DE_SERIE.length);
  for (const r of DE_SERIE) assert.ok(CLASES.includes(r.clase), r.patron);
});

// ── AC-08 ──────────────────────────────────────────────────────────

test('AC-08: los details del evento llevan solo el tipo de subagente y la clase de orden', () => {
  assert.deepEqual(detallesDe({ agentType: 'specbox-fase', clase: 'e2e' }), { agent_type: 'specbox-fase', command_class: 'e2e' });
  assert.deepEqual(detallesDe({ agentType: 'tipo con espacios y texto libre', clase: 'ci' }), { command_class: 'ci' });
  assert.deepEqual(detallesDe({ clase: 'espera' }), { command_class: 'espera' });
});

// ── Casos límite ───────────────────────────────────────────────────

test('sleep con unidades cuenta sus segundos', () => {
  assert.equal(segundosDeSleep(['10s']), 10);
  assert.equal(segundosDeSleep(['1m']), 60);
  assert.equal(segundosDeSleep(['0.5h']), 1800);
  assert.equal(segundosDeSleep(['1d']), 86_400);
  assert.equal(segundosDeSleep(['1m', '30s']), 90);
  assert.equal(segundosDeSleep(['9']), 9);
  assert.equal(segundosDeSleep(['9.5']), 9.5);
  assert.equal(segundosDeSleep(['infinity']), Infinity);
  vetadas('espera', ['sleep 10s', 'sleep 1m', 'sleep 0.5h', 'sleep 5s 5s', 'sleep infinity', 'sleep 1m >/dev/null']);
  pasan(['sleep 9s', 'sleep 9.5', 'sleep 0.1m']);
});

test('grep, cat, git log o git commit que solo nombran la herramienta no se bloquean', () => {
  pasan([
    'grep -rn infection src',
    'cat infection.json5',
    'cat scripts/ci-local.sh',
    'chmod +x scripts/ci-local.sh',
    'git add scripts/ci-local.sh',
    'bash scripts/ci-local/lib.sh estado',
    'git log --grep stryker',
    'git commit -m "UC-15702: veto de playwright test, pnpm ci:local y sleep 30"',
    'git commit -m "$(cat <<\'EOF\'\nsleep 60 && npx playwright test\nEOF\n)"',
    "cat > notas.md <<'EOF'\npnpm ci:local\nnpx stryker run\nEOF",
    'echo "npx stryker run"',
    "rg 'sleep 30' .",
    'ls vendor/bin/infection',
    'which playwright',
    'docker compose exec app grep -r infection src',
    'composer show infection/infection',
  ]);
});

test('envoltorios con la orden vetada dentro se bloquean', () => {
  vetadas('ci', ["bash -c 'pnpm ci:local'", 'bash -lc "cd app && bash scripts/ci-local.sh"', 'env CI=1 pnpm ci:local', 'eval "pnpm ci:local"']);
  vetadas('mutacion', [
    "sh -c 'cd app && vendor/bin/infection'",
    'npx --yes stryker run',
    'npx -y @stryker-mutator/core run',
    'php -d memory_limit=-1 vendor/bin/infection',
    'composer exec infection',
    'composer exec -- infection --threads=4',
    'docker compose -f docker-compose.ci.yml exec -T -e APP_ENV=testing -u www-data app php vendor/bin/infection',
    'docker compose run --rm app vendor/bin/infection',
    'docker compose exec app composer exec infection',
    'python -m mutmut run',
    'uv run mutmut run',
    'poetry run mutmut run',
    'nohup mutmut run &',
  ]);
  vetadas('e2e', [
    'npx playwright@1.48 test',
    'npx -p @playwright/test playwright test',
    'pnpm exec playwright test',
    'pnpm playwright test',
    'pnpm --filter web playwright test',
    'yarn playwright test',
    'npm exec -- playwright test',
    'pnpm dlx playwright test',
    'bunx playwright test',
    'node node_modules/.bin/playwright test',
    'maestro --device emulator-5554 test .maestro/',
    'docker exec -it web sh -c "npx playwright test"',
    'timeout 300 npx playwright test',
  ]);
  vetadas('mutacion', ['sudo -u www-data vendor/bin/infection']);
});

test('ruta con espacios o tildes se detecta igual', () => {
  vetadas('ci', [
    'bash "/Users/Jesús Pérez/mis proyectos/ñandú/scripts/ci-local.sh"',
    'cd "/Users/Jesús Pérez/Proyectos/app con espacios" && ./scripts/ci-local.sh native',
    "'/Users/José/código fuente/scripts/ci-local.sh'",
  ]);
  vetadas('mutacion', [
    '"/Users/Jesús Pérez/app/vendor/bin/infection" --threads=2',
    "php '/Users/José/código/vendor/bin/infection'",
  ]);
  vetadas('e2e', ["'/tmp/carpeta con tildes áéí/node_modules/.bin/playwright' test"]);
  pasan(['cat "/Users/Jesús Pérez/app/scripts/ci-local.sh"']);
});
