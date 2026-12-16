/**
 * UC-12922: el repo, que es público, no lleva configuración ni carpetas de una máquina.
 *
 * - AC-01: sin `.mcp.json` propio. Al abrir Claude Code en esta carpeta, choca con el SpecBox-MCP que
 *   tiene configurado la persona: el que había apuntaba a un programa que ya no existe.
 * - AC-02: ningún script lleva una carpeta personal. El que había listaba proyectos con la de cada uno.
 *
 * UC-12923: ningún fichero, tampoco un registro antiguo o el tablero congelado, lleva la carpeta personal
 * de quien pasa el CI.
 *
 * Ejecutar: node --test tests/scripts/repo-sin-datos-de-una-maquina.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const git = (...args) => spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' });

const SCRIPTS = ['sh', 'ps1', 'py', 'js', 'cjs', 'mjs', 'ts'].map((ext) => `*.${ext}`);
const PRUEBAS = ['tests', 'test'].map((dir) => `:(exclude,glob)**/${dir}/**`).concat(':(exclude)*.test.mjs');

/** `fichero:línea` de cada coincidencia de git grep, sin el texto: puede ser un dato personal. */
function dondeSale(...args) {
  const { status, stdout, stderr } = git('grep', '-nI', ...args);
  assert.ok(status === 0 || status === 1, stderr); // 1: sin coincidencias
  return stdout.split('\n').filter(Boolean).map((linea) => linea.split(':').slice(0, 2).join(':'));
}

test('AC-01: ningún .mcp.json está versionado', () => {
  const { status, stdout, stderr } = git('ls-files', '--', '.mcp.json', ':(glob)**/.mcp.json');
  assert.equal(status, 0, stderr);
  assert.equal(stdout.trim(), '');
});

test('AC-01: un .mcp.json de pruebas en la raíz queda fuera de los commits', () => {
  // --no-index: mira la regla aunque el fichero esté versionado.
  assert.equal(git('check-ignore', '--no-index', '-q', '.mcp.json').status, 0);
});

test('AC-02: ningún script lleva una carpeta personal', () => {
  // Valen /Users/me, el ejemplo de los mensajes, y /home/specbox, el usuario del contenedor del servidor.
  // Las pruebas quedan fuera: usan nombres inventados, y la siguiente las mira.
  const patron = String.raw`/(Users/(?!me/)[^/\s|"'()\[\]]+|home/(?!specbox/)[a-z][\w.-]*)/`;
  assert.deepEqual(dondeSale('-P', patron, '--', ...SCRIPTS, ...PRUEBAS), []);
});

// --cached: lo que va al commit, sin los ficheros que los hooks reescriben en local y nadie añade.
test('UC-12923: ningún fichero, tampoco una prueba, lleva la carpeta personal de quien pasa el CI', { skip: !homedir().startsWith('/Users/') && 'solo en un Mac' }, () => {
  assert.deepEqual(dondeSale('--cached', '-F', `${homedir()}/`), []);
});
