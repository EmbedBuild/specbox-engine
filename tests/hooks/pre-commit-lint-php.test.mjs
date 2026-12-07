// UC-15304 AC-04: pre-commit-lint bloquea un commit con un PHP que no pasa Pint, con `php` en la máquina o
// con SPECBOX_PHP (PHP en Docker); sin ninguno de los dos no dice nada. Y post-implement-validate cuenta los
// errores de PHPStan. Sin PHP de verdad: un `php` falso (un script de node) hace de Pint y de PHPStan, y el
// PATH se construye a mano (git y which, nada más), porque las máquinas de GitHub traen PHP en /usr/bin.
//   node --test tests/hooks/pre-commit-lint-php.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hooks = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.claude', 'hooks');

// Pint: sale con 1 si un fichero lleva «mal». PHPStan: su informe JSON con 3 errores en ficheros y 1 general.
const FAKE_PHP = `#!${process.execPath}
const fs = require('fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.PHP_FALSO_REGISTRO, JSON.stringify(args) + '\\n');
if (args[0] === 'vendor/bin/phpstan') {
  console.log(JSON.stringify({ totals: { errors: 1, file_errors: 3 }, files: {}, errors: ['x'] }));
  process.exit(1);
}
const files = args.slice(1).filter((a) => !a.startsWith('-'));
const bad = files.filter((f) => fs.readFileSync(f, 'utf8').includes('mal'));
if (bad.length) {
  for (const f of bad) console.log('  ⨯ ' + f + '  no_unused_imports');
  console.log('  FAIL  ' + bad.length + ' style issue');
  process.exit(1);
}
console.log('  PASS  ' + files.length + ' files');
`;

/** Una carpeta con git y which (y php falso si se pide): el PATH entero del hook. */
function binDir({ php }) {
  const dir = mkdtempSync(join(tmpdir(), 'pcl php bin '));
  for (const tool of ['git', 'which']) {
    symlinkSync(execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim(), join(dir, tool));
  }
  if (php) {
    writeFileSync(join(dir, 'php'), FAKE_PHP);
    chmodSync(join(dir, 'php'), 0o755);
  }
  return dir;
}

function project(files, { pint = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pcl php proyecto '));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  if (pint) {
    mkdirSync(join(dir, 'vendor/bin'), { recursive: true });
    writeFileSync(join(dir, 'vendor/bin/pint'), '<?php\n');
  }
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, dirname(path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  execFileSync('git', ['add', '-f', ...Object.keys(files)], { cwd: dir });
  return dir;
}

function run(hook, dir, { php = false, specboxPhp } = {}) {
  const registro = join(mkdtempSync(join(tmpdir(), 'pcl php reg ')), 'args.jsonl');
  const env = { PATH: binDir({ php }), HOME: process.env.HOME, PHP_FALSO_REGISTRO: registro };
  if (specboxPhp !== undefined) env.SPECBOX_PHP = specboxPhp;
  const res = spawnSync(process.execPath, [join(hooks, hook)], {
    cwd: dir,
    env,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m prueba' }, cwd: dir }),
    encoding: 'utf8',
  });
  const calls = existsSync(registro) ? readFileSync(registro, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  return { code: res.status, stdout: res.stdout, stderr: res.stderr, calls };
}

const commit = (dir, opts) => run('pre-commit-lint.mjs', dir, opts);

test('UC-15304 AC-04: con php en la máquina, un PHP que no pasa Pint bloquea el commit', () => {
  const r = commit(project({ 'app/Mal.php': '<?php // mal\n', 'app/Bien.php': '<?php\n' }), { php: true });
  assert.equal(r.code, 2, r.stderr);
  assert.match(r.stderr, /LINT: el commit no pasa el linter del proyecto/);
  assert.match(r.stderr, /pint:\n.*app\/Mal\.php/);
  assert.deepEqual(r.calls, [['vendor/bin/pint', '--test', 'app/Bien.php', 'app/Mal.php']]);

  const ok = commit(project({ 'app/Bien.php': '<?php\n' }), { php: true });
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(ok.calls.length, 1);
});

test('UC-15304 AC-04: con SPECBOX_PHP (y sin php), la orden se lanza con los argumentos intactos', () => {
  const tools = binDir({ php: true }); // solo para tener el php falso en una ruta con espacios
  const specboxPhp = `'${join(tools, 'php')}'`;
  const r = commit(project({ 'app/Con Espacio.php': '<?php // mal\n' }), { specboxPhp });
  assert.equal(r.code, 2, r.stderr);
  assert.match(r.stderr, /app\/Con Espacio\.php/);
  assert.deepEqual(r.calls, [['vendor/bin/pint', '--test', 'app/Con Espacio.php']]);

  const ok = commit(project({ 'app/Bien.php': '<?php\n' }), { specboxPhp });
  assert.equal(ok.code, 0, ok.stderr);
});

test('UC-15304 AC-04: sin php ni SPECBOX_PHP no dice nada', () => {
  const r = commit(project({ 'app/Mal.php': '<?php // mal\n' }));
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  assert.equal(r.calls.length, 0);
});

test('sin vendor/bin/pint, o con solo plantillas Blade, Pint no se lanza', () => {
  assert.equal(commit(project({ 'app/Mal.php': '<?php // mal\n' }, { pint: false }), { php: true }).calls.length, 0);
  const blade = commit(project({ 'resources/views/mal.blade.php': '{{ $mal }}\n' }), { php: true });
  assert.equal(blade.code, 0, blade.stderr);
  assert.equal(blade.calls.length, 0);
});

test('un SPECBOX_PHP que no arranca se dice distinto de un fallo de Pint', () => {
  const r = commit(project({ 'app/Bien.php': '<?php\n' }), { specboxPhp: '/no/existe/php' });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /no se pudo lanzar PHP con SPECBOX_PHP \(salida 127\)/);
  assert.match(r.stderr, /Arranca Docker o corrige SPECBOX_PHP/);
});

test('post-implement-validate cuenta los errores de PHPStan de un proyecto Laravel, también con package.json', () => {
  const dir = project({
    'composer.json': '{"require": {"laravel/framework": "^12.0"}}\n',
    'package.json': '{"name": "demo"}\n',
    'phpstan.neon': 'parameters:\n  level: 6\n',
    'vendor/bin/phpstan': '<?php\n',
  });
  const name = dir.split('/').pop().replace(/_/g, '-');
  mkdirSync(join(dir, '.quality/baselines'), { recursive: true });
  writeFileSync(join(dir, `.quality/baselines/${name}.json`), JSON.stringify({ metrics: { lint_errors: 0 } }));
  const r = run('post-implement-validate.mjs', dir, { php: true });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Lint errors increased: 0 -> 4/);
  assert.equal(r.calls[0][0], 'vendor/bin/phpstan');

  const without = run('post-implement-validate.mjs', dir);
  assert.match(without.stdout, /PHPStan: sin `php` ni SPECBOX_PHP, no se cuenta/);
});

test('lo que pint.json excluye no se le pasa a Pint (con una ruta, Pint no aplica su «exclude»)', () => {
  const dir = project({
    'pint.json': JSON.stringify({ exclude: ['database/legado'], notName: ['*Generado.php'], notPath: ['app/Viejo/*.php'] }),
    'database/legado/Mal.php': '<?php // mal\n',
    'app/ModeloGenerado.php': '<?php // mal\n',
    'app/Viejo/Mal.php': '<?php // mal\n',
    'storage/framework/Mal.php': '<?php // mal\n',
    '_ide_helper.php': '<?php // mal\n',
    'app/Bien.php': '<?php\n',
  });
  const r = commit(dir, { php: true });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.calls, [['vendor/bin/pint', '--test', 'app/Bien.php']]);
});

test('con la regla de Blade activa en pint.json, las plantillas también pasan por Pint', () => {
  const dir = project({
    'pint.json': JSON.stringify({ rules: { 'Pint/laravel_blade': true } }),
    'resources/views/mal.blade.php': '{{ $mal }}\n',
  });
  const r = commit(dir, { php: true });
  assert.equal(r.code, 2);
  assert.deepEqual(r.calls, [['vendor/bin/pint', '--test', 'resources/views/mal.blade.php']]);
});
