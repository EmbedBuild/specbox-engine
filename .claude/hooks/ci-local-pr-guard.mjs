#!/usr/bin/env node
/**
 * ci-local-pr-guard.mjs — PreToolUse (Bash `gh pr create`) · UC-14803
 *
 * Ninguna PR sale con el CI local en rojo. Antes de abrir la PR lee el estado que deja el CI local
 * estándar de la copia donde se abre (lib/ci-local-state.mjs) y la detiene (exit 2) si la última
 * ejecución:
 *   - terminó en fallo en el commit actual (dice qué bloques fallaron),
 *   - es de otro commit (dice los dos y la orden para repetirlo),
 *   - sigue en marcha, se interrumpió o no existe,
 *   - fue parcial (solo algunos bloques).
 * En verde y completa en el commit actual pasa sin decir nada. Un bloque en «aviso» no para. Donde la detendría, un
 * recibo en verde del commit actual firmado por este equipo (`specbox recibo`, UC-17403) también la deja pasar.
 * Un repo sin CI local estándar (sin scripts/ci-local/lib.sh) pasa y el aviso queda en
 * `.quality/logs/ci-local-pr-guard.jsonl`, como cada veredicto.
 *
 * Una sola llamada a git (`rev-parse --show-toplevel HEAD`) y ninguna a la red: tarda < 1 s.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { readHookInput } from './lib/utils.mjs';
import { blockWith, noteWith } from './lib/output.mjs';
import { ciStateDir, hasStandardCi, judge, prCreateDirs, readCiState, reciboEnVerde } from './lib/ci-local-state.mjs';

const { toolInput, cwd } = readHookInput();
const dirs = prCreateDirs(toolInput.command, cwd);
if (!dirs.length) process.exit(0);

function log(root, entry) {
  try {
    mkdirSync(join(root, '.quality', 'logs'), { recursive: true });
    appendFileSync(join(root, '.quality', 'logs', 'ci-local-pr-guard.jsonl'), `${JSON.stringify({ fecha: new Date().toISOString(), ...entry })}\n`);
  } catch {
    // sin permiso de escritura: el veredicto no depende del registro
  }
}

const notes = [];
for (const dir of dirs) {
  let root;
  let head;
  try {
    [root, head] = execFileSync('git', ['rev-parse', '--show-toplevel', 'HEAD'], {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
    }).trim().split('\n');
  } catch {
    continue; // fuera de un repo, o sin commits: no hay CI que mirar
  }
  if (!root || !head) continue;
  if (!hasStandardCi(root)) {
    log(root, { resultado: 'sin_ci_estandar', commit: head, raiz: root });
    notes.push(`${root}: sin CI local estándar (scripts/ci-local/lib.sh); la PR se abre sin comprobarlo.`);
    continue;
  }
  const state = readCiState(ciStateDir(root));
  let v = judge({ root, head, state });
  if (v.verdict === 'block' && reciboEnVerde({ root, head })) v = { verdict: 'pass', resultado: 'recibo' };
  log(root, { resultado: v.resultado, commit: head, ci_commit: state.inicio?.commit || null, raiz: root });
  if (v.verdict === 'block') blockWith(v.title, v.lines);
  if (v.verdict === 'note') notes.push(v.title, ...v.lines);
}
if (notes.length) noteWith('PreToolUse', 'CI local antes de la PR', notes);
process.exit(0);
