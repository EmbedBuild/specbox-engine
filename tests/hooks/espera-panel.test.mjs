/** UC-17702: lo que uc-17702-vuelta no cubre de la espera del panel. Ejecutar: node --test tests/hooks/espera-panel.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ritmoDe, sabeEsperar, turnoDeEstaParada, versionDe } from '../../.claude/hooks/lib/espera-panel.mjs';
import { guardarTurno, huellaDe, leerVistas, sumarVistas } from '../../.claude/hooks/lib/parada-estado.mjs';

const sesion = 's1';
const en = (prueba) => async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'espera-'));
  try { await prueba(raiz); } finally { rmSync(raiz, { recursive: true, force: true }); }
};

test('mira cada 20 segundos los cinco primeros minutos y cada 45 después', () => {
  assert.deepEqual([0, 299_999, 300_000, 86_000_000].map(ritmoDe), [20_000, 20_000, 45_000, 45_000]);
});

test('el turno de esta parada vale al momento; uno anterior con la misma huella, solo si no llega otro', en(async (raiz) => {
  const parada = { prompt_id: 'p1', stop_hook_active: true, last_assistant_message: 'Te espero' };
  const huella = huellaDe(parada);
  assert.notEqual(huella, huellaDe({ ...parada, stop_hook_active: false }));
  guardarTurno(raiz, sesion, { huella, espera: null });
  const pide = (h, desde, topeMs) => turnoDeEstaParada({ raiz, sesion, huella: h, desde, topeMs });
  const antes = Date.now();
  assert.equal((await pide(huella, antes - 1000, 5000)).huella, huella);
  assert.ok(Date.now() - antes < 1000);
  assert.equal((await pide(huella, antes + 2000, 200)).huella, huella);
  assert.ok(Date.now() - antes >= 2200);
  assert.equal(await pide('otra', Date.now(), 100), null);
}));

test('recuerda las 100 últimas respuestas, y las de ahora no se olvidan', en((raiz) => {
  sumarVistas(raiz, sesion, Array.from({ length: 100 }, (_, i) => `c${i}`));
  sumarVistas(raiz, sesion, ['c0', 'nueva']);
  const vistas = leerVistas(raiz, sesion);
  assert.deepEqual([vistas.length, vistas.includes('c1'), vistas.slice(-2)], [100, false, ['c0', 'nueva']]);
}));

test('la versión es la de Claude Code, no la que dice una tool', en((raiz) => {
  const ruta = join(raiz, 's.jsonl');
  writeFileSync(ruta, '{"version":"2.1.358"}\n{"toolUseResult":{"version":"6.63.0"}}\n');
  assert.equal(versionDe(ruta), '2.1.358');
  assert.equal(versionDe(join(raiz, 'no-existe')), null);
  assert.deepEqual(['2.1.332', '2.1.333', '2.2.0', '1.9.999', null].map(sabeEsperar), [false, true, true, false, false]);
}));
