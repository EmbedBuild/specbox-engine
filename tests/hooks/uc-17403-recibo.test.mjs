/**
 * UC-17403 (US-174) — la guarda que exige el CI local antes de abrir la PR da por pasado el commit que tiene un recibo en
 * verde firmado por este equipo. El recibo lo hace `specbox recibo` de verdad, con el servidor y el llavero de mentira.
 *
 * El contrato está en .quality/evidence/UC-17403/acceptance/contract.json; la orden, en
 * packages/specbox-cli/test/uc-17403-recibo.test.mjs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  confirmar, cucumber, ENGINE, equipo, escenario, proyecto, recibosGuardados, UC,
} from '../../packages/specbox-cli/test/helpers/recibo-arnes.mjs';

const VERDE = { 'datos/informe.json': cucumber([escenario('AC-01', 'suma', 10)]) };

/** Lanza la guarda como Claude Code antes de `gh pr create`. */
function abrirPr(p, env) {
  const r = spawnSync(process.execPath, [join(ENGINE, '.claude/hooks/ci-local-pr-guard.mjs')], {
    cwd: p.root, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: p.root, tool_input: { command: 'gh pr create --fill' } }),
  });
  const registro = join(p.root, '.quality/logs/ci-local-pr-guard.jsonl');
  const veredictos = existsSync(registro) ? readFileSync(registro, 'utf8').trim().split('\n').map((l) => JSON.parse(l).resultado) : [];
  return { status: r.status, texto: `${r.stdout}${r.stderr}`, veredictos };
}

async function conRecibo(rama = VERDE) {
  const p = proyecto({ rama });
  const e = await equipo(p);
  await e.orden(UC);
  const [fichero] = recibosGuardados(p.root);
  return { p, e, ruta: join(p.root, '.quality/recibos', fichero ?? 'no-hay') };
}

test('AC-06: con un recibo en verde del commit actual la PR se abre sin repetir el CI', async () => {
  // contract: AC-06.pre1, AC-06.post1
  const { p, e } = await conRecibo();
  const { status, texto, veredictos } = abrirPr(p, e.env);
  assert.equal(status, 0, texto);
  assert.deepEqual(veredictos, ['recibo'], 'pasa por el recibo, con 0 bloqueos');
});

test('AC-06: sin recibo, en rojo o de otro commit, la guarda decide como antes', async () => {
  // contract: AC-06.pre1, AC-06.post2
  const sin = proyecto({ rama: VERDE });
  const { env } = await equipo(sin);
  assert.deepEqual([abrirPr(sin, env).status, abrirPr(sin, env).veredictos[0]], [2, 'sin_ejecucion']);

  const rojo = await conRecibo({ ...VERDE, falla: 'x\n' });
  assert.equal(abrirPr(rojo.p, rojo.e.env).status, 2);

  const viejo = await conRecibo();
  confirmar(viejo.p.root, { 'precio.txt': '130\n' });
  assert.equal(abrirPr(viejo.p, viejo.e.env).status, 2);
});

test('AC-06: un recibo cambiado después de firmarlo, o firmado con otra clave, no vale', async () => {
  // contract: AC-06.pre1, AC-06.post2
  const cambiado = await conRecibo({ ...VERDE, falla: 'x\n' });
  const guardado = readFileSync(cambiado.ruta, 'utf8');
  assert.match(guardado, /red/);
  writeFileSync(cambiado.ruta, guardado.replaceAll('red', 'green').replaceAll('fallo', 'ok'));
  assert.equal(abrirPr(cambiado.p, cambiado.e.env).status, 2);

  // Otro equipo firma un recibo del mismo commit: su fichero, copiado aquí, no lo da por bueno este.
  const { p, e, ruta } = await conRecibo();
  const deOtro = readFileSync(ruta, 'utf8');
  const otro = await equipo({ ...p, tmp: join(p.tmp, 'otro-equipo') });
  await otro.orden(UC);
  assert.equal(abrirPr(p, otro.env).status, 0, 'con el recibo de ese equipo sí');
  writeFileSync(ruta, deOtro);
  assert.equal(abrirPr(p, otro.env).status, 2);
  assert.equal(abrirPr(p, e.env).status, 0);
});
