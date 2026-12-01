/**
 * UC-13004 (US-130) · las limpias sin contradicciones propias, y la segunda medición con los briefs
 * completos junto a la primera. Cita su contrato (.quality/evidence/UC-13004/acceptance/contract.json).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_SET, loadSet, visibleText } from '../../scripts/design-golden/golden.mjs';
import { screensFingerprint } from '../../scripts/design-golden/lib/reviewer.mjs';

const MEASUREMENTS = join(DEFAULT_SET, 'mediciones');

/** La huella de pantallas y briefs del conjunto en un commit (como screensFingerprint), o null sin ese commit. */
function fingerprintAt(commit) {
  const repo = join(DEFAULT_SET, '../../../..');
  const rel = 'doc/research/design-review-benchmark/golden';
  const show = (path) => spawnSync('git', ['show', `${commit}:${rel}/${path}`], { cwd: repo, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  const manifest = show('conjunto.json');
  if (manifest.status !== 0) return null; // un clon sin ese commit (superficial): no se puede comprobar
  const set = JSON.parse(manifest.stdout.toString('utf8'));
  const h = createHash('sha256');
  for (const [group, screens] of [['limpias', set.limpias], ['anclas', set.anclas]]) {
    for (const s of [...screens].sort((a, b) => a.id.localeCompare(b.id))) {
      for (const f of ['pantalla.html', 'brief.md']) {
        h.update(`${group}/${s.id}/${f}\n`);
        const r = show(`${group}/${s.id}/${f}`);
        if (r.status === 0) h.update(r.stdout);
      }
    }
  }
  return h.digest('hex');
}
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));

function measurements() {
  if (!existsSync(MEASUREMENTS)) return [];
  return readdirSync(MEASUREMENTS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(MEASUREMENTS, d.name, 'metricas.json')))
    .map((d) => ({ name: d.name, dir: join(MEASUREMENTS, d.name), meta: readJson(MEASUREMENTS, d.name, 'meta.json'), cifras: readJson(MEASUREMENTS, d.name, 'metricas.json') }))
    .sort((a, b) => a.meta.fecha.localeCompare(b.meta.fecha));
}

// contract: AC-02.pre1 AC-02.post1
test('UC-13004 AC-02 · la pantalla de actividad del panel da un único valor a cada dato, en sus dos anchos', () => {
  const text = visibleText(readFileSync(join(DEFAULT_SET, 'limpias/panel-actividad/pantalla.html'), 'utf8'));
  // Los eventos de hoy de la tarjeta son los de la lista, y la foto tiene la misma hora en los dos anchos.
  assert.equal((text.match(/\b3 Eventos hoy/g) || []).length, 2);
  assert.doesNotMatch(text, /\b2 Eventos hoy/);
  assert.equal((text.match(/Foto a las 21:36/g) || []).length, 2);
  assert.doesNotMatch(text, /21:35/);
});

// contract: AC-03.pre1 AC-03.post1 AC-03.post2
test('UC-13004 AC-03 · la segunda medición queda junto a la primera, con el mismo revisor y la huella de lo que midió', () => {
  const all = measurements();
  assert.ok(all.length >= 2, `hay ${all.length} mediciones y hacen falta dos`);
  const [first] = all;
  // La segunda, por su nombre: una tercera medición (UC-13303) no la sustituye.
  const second = all.find((m) => m.name.endsWith('-briefs-completos'));
  assert.ok(second, 'falta la medición …-briefs-completos');
  assert.deepEqual(second.meta.modelos, first.meta.modelos, 'otro modelo del revisor');
  assert.equal(second.meta.rubrica.sha256, first.meta.rubrica.sha256, 'otra rúbrica');
  assert.equal(second.meta.encargo.sha256, first.meta.encargo.sha256, 'otro encargo');
  assert.equal(second.meta.nota_vista_congelada?.sha256, first.meta.nota_vista_congelada?.sha256, 'otra nota de vista congelada');
  // Guarda la huella de las pantallas y los briefs que midió: la del conjunto en el commit con el que se
  // hizo (613d17b). Los briefs se completaron después con la disposición estrecha, sin volver a medir
  // (README, «Segunda medición»), así que ya no es la de hoy.
  assert.match(second.meta.conjunto.pantallas_y_briefs, /^[0-9a-f]{64}$/);
  assert.notEqual(second.meta.conjunto.pantallas_y_briefs, screensFingerprint(loadSet(DEFAULT_SET)));
  const atCommit = fingerprintAt('613d17b');
  if (atCommit) assert.equal(second.meta.conjunto.pantallas_y_briefs, atCommit, 'no es la huella del conjunto con el que se midió');
  assert.equal(second.meta.casos.total, first.meta.casos.total);
  assert.equal(second.meta.casos.con_error, 0);
  assert.match(readFileSync(join(second.dir, 'report.md'), 'utf8'), new RegExp(`Anterior \\(${first.meta.fecha.slice(0, 10)}\\)`));
});

// contract: AC-04.pre1 AC-04.post1 AC-04.post2
test('UC-13004 AC-04 · el README da las tres cifras de las dos mediciones y los defectos altos que citan el brief', () => {
  const all = measurements();
  assert.ok(all.length >= 2, `hay ${all.length} mediciones y hacen falta dos`);
  const [first] = all;
  // La segunda, por su nombre: una tercera medición (UC-13303) no la sustituye.
  const second = all.find((m) => m.name.endsWith('-briefs-completos'));
  assert.ok(second, 'falta la medición …-briefs-completos');
  const readme = readFileSync(join(DEFAULT_SET, 'README.md'), 'utf8');
  const start = readme.indexOf('## Segunda medición');
  assert.ok(start >= 0, 'el README no tiene la sección de la segunda medición');
  const end = readme.indexOf('\n## ', start + 5);
  const part = readme.slice(start, end > 0 ? end : undefined);
  assert.ok(part.includes(second.name), 'la sección no dice qué medición es');
  for (const m of [first, second]) {
    const { falsas_alarmas: fa, deteccion: de, anclas: an, altas_limpias: al } = m.cifras.cifras;
    for (const [what, r] of [['falsas alarmas', fa], ['detección', de], ['anclas', an]]) {
      assert.ok(part.includes(`${r.n} de ${r.de}`), `${m.name} · ${what}: falta «${r.n} de ${r.de}»`);
    }
    assert.ok(al && part.includes(`${al.citan_brief} de ${al.total}`), `${m.name}: faltan los defectos altos que citan el brief`);
  }
});

// UC-13303 (US-133): la tercera medición, con la lista de comprobación.
// contract: AC-03.pre1 AC-03.post1 AC-03.post2
test('UC-13303 AC-03 · la tercera medición queda junto a las anteriores, con el mismo modelo y la misma nota, y se compara con la segunda', () => {
  const all = measurements();
  const second = all.find((m) => m.name.endsWith('-briefs-completos'));
  const third = all.find((m) => m.name.endsWith('-lista'));
  assert.ok(second && third, 'faltan la segunda o la tercera medición');
  assert.deepEqual(third.meta.modelos, second.meta.modelos, 'otro modelo del revisor');
  assert.equal(third.meta.nota_vista_congelada?.sha256, second.meta.nota_vista_congelada?.sha256, 'otra nota de vista congelada');
  // Cambian, a propósito, la rúbrica y el encargo (la lista de comprobación).
  assert.notEqual(third.meta.encargo.sha256, second.meta.encargo.sha256);
  assert.equal(third.meta.casos.total, second.meta.casos.total);
  assert.equal(third.meta.casos.con_error, 0);
  assert.ok(third.meta.fecha > second.meta.fecha);
  const report = readFileSync(join(third.dir, 'report.md'), 'utf8');
  assert.match(report, new RegExp(`Anterior \\(${second.meta.fecha.slice(0, 10)}\\)`));
  assert.match(report, /\| Detección de la verificación \|/);
  assert.ok(third.cifras.cifras.deteccion_verificacion, 'la tercera guarda la detección de la verificación');
});

// contract: AC-04.pre1 AC-04.post1 AC-04.post2
test('UC-13303 AC-04 · el README y la guía dan las cifras de la tercera, la definición de detección y si cumple la regla; el modo sigue en aviso', () => {
  const third = measurements().find((m) => m.name.endsWith('-lista'));
  const { falsas_alarmas: fa, deteccion_verificacion: dv, anclas: an } = third.cifras.cifras;
  const readme = readFileSync(join(DEFAULT_SET, 'README.md'), 'utf8');
  const start = readme.indexOf('## Tercera medición');
  assert.ok(start >= 0, 'el README no tiene la sección de la tercera medición');
  const part = readme.slice(start, readme.indexOf('\n## ', start + 5));
  assert.ok(part.includes(third.name), 'la sección no dice qué medición es');
  for (const [what, r] of [['falsas alarmas', fa], ['detección de la verificación', dv], ['anclas', an]]) {
    assert.ok(part.includes(`${r.n} de ${r.de}`), `README · ${what}: falta «${r.n} de ${r.de}»`);
  }
  assert.match(part, third.cifras.regla_bloqueo.cumple ? /Cumple la regla/ : /No cumple la regla/);
  // La definición de detección, en el README igual que en la guía.
  assert.match(part, /Qué es detectar\.\*\* Cuenta la detección de la verificación entera/);
  assert.match(part, /su veredicto calculado no es «Approve»/);
  assert.match(part, /sigue en aviso/);
  const guide = readFileSync(join(DEFAULT_SET, '../../../../.claude/skills/design-review/reference/verify.md'), 'utf8');
  const sec5 = guide.slice(guide.indexOf('## 5. Cuándo puede bloquear el veredicto'));
  assert.match(sec5, /\*\*La medición vigente\*\* es la tercera/);
  assert.ok(sec5.includes(third.name), 'la guía no enlaza la medición vigente');
  assert.ok(sec5.includes(`${fa.n} de ${fa.de}`) && sec5.includes(`${dv.n} de ${dv.de}`), 'la guía no da las cifras');
  assert.match(sec5, /Qué es detectar\.\*\* Cuenta la detección de la \*\*verificación entera\*\*/);
  assert.match(sec5, /sigue en aviso/);
});
