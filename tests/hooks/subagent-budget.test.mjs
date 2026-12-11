/**
 * UC-15703 (US-157): el tope de vida de cada subagente, sus piezas puras (lib/subagent-budget.mjs).
 *
 * - La cuenta son las líneas de .quality/subagentes/<agent_id>.jsonl.
 * - Los minutos van desde el arranque, sin las pausas de más de 10 minutos entre dos llamadas.
 * - El contexto es el de la última respuesta del subagente (entrada + caché leída + caché escrita), cada
 *   `message.id` una vez, leyendo solo la cola de la transcripción.
 * - El escalón: aviso, resumen y corte (por llamadas, o 10 llamadas después de pedir el resumen).
 * - AC-08: qué llamada toca la cuenta (Write/Edit sobre la carpeta, o una orden que la borra o reescribe).
 *
 * Ejecutar: node --test tests/hooks/subagent-budget.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  COLA,
  IGNORADOS,
  POR_DEFECTO,
  asegurarIgnorados,
  contextoDe,
  contextoDeTranscripcion,
  detallesDe,
  escalonDe,
  idValido,
  leerCuenta,
  minutosActivos,
  podar,
  tocaLaCuenta,
  topeDe,
} from '../../.claude/hooks/lib/subagent-budget.mjs';

const MIN = 60 * 1000;

/** Una línea de la transcripción con la respuesta `id` y su consumo. */
function respuesta(id, { input = 0, read = 0, creation = 0, output = 0 } = {}, extra = {}) {
  return JSON.stringify({
    type: 'assistant',
    message: {
      id,
      role: 'assistant',
      usage: { input_tokens: input, cache_read_input_tokens: read, cache_creation_input_tokens: creation, output_tokens: output },
      content: [{ type: 'text', text: 'x' }],
    },
    ...extra,
  });
}

function temporal() {
  const dir = mkdtempSync(join(tmpdir(), 'subagent-budget-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

// ── Contexto ───────────────────────────────────────────────────────

test('contexto de la última respuesta contando cada una una vez', () => {
  // Claude Code escribe una línea por bloque de cada respuesta, todas con el mismo message.id; la
  // primera puede traer un consumo a medias. El contexto es el de la última respuesta, con su último
  // consumo: ni la suma de sus líneas ni la de todas las respuestas.
  const lineas = [
    respuesta('msg_1', { input: 10, read: 1_000, creation: 500, output: 50 }),
    respuesta('msg_1', { input: 10, read: 1_000, creation: 500, output: 80 }),
    JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'usage: no' }] } }),
    respuesta('msg_2', { input: 3, read: 4_000, creation: 0, output: 1 }),
    respuesta('msg_2', { input: 7, read: 90_000, creation: 30_000, output: 300 }),
    respuesta('msg_2', { input: 7, read: 90_000, creation: 30_000, output: 400 }),
    '{ esto no es json',
    '',
  ];
  const ctx = contextoDe(lineas);
  assert.deepEqual(ctx, { tokens: 7 + 90_000 + 30_000, respuestas: 2 });
  // Sin respuestas con consumo, no hay contexto que decir.
  assert.equal(contextoDe([JSON.stringify({ type: 'user', message: { role: 'user' } })]), null);
  assert.equal(contextoDe([]), null);
});

test('una respuesta con llamada al advisor da el contexto de su última inferencia, no la suma', () => {
  // Cifras reales (A-plica, 2026-12-11): con el advisor, el usage de la respuesta suma dos inferencias del
  // subagente (antes y después del advisor) y trae el desglose en usage.iterations; el advisor va aparte.
  // El contexto es el de la última iteración «message»: 2 + 137.993 + 1.621, no 277.611.
  const conAdvisor = JSON.stringify({
    type: 'assistant',
    message: {
      id: 'msg_advisor',
      role: 'assistant',
      content: [{ type: 'server_tool_use', name: 'advisor', id: 'srvtoolu_1', input: {} }],
      usage: {
        input_tokens: 4,
        cache_read_input_tokens: 274_905,
        cache_creation_input_tokens: 2_702,
        output_tokens: 629,
        iterations: [
          { type: 'message', input_tokens: 2, cache_read_input_tokens: 136_912, cache_creation_input_tokens: 1_081, output_tokens: 88 },
          { type: 'advisor_message', model: 'otro', input_tokens: 133_634, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 14_240 },
          { type: 'message', input_tokens: 2, cache_read_input_tokens: 137_993, cache_creation_input_tokens: 1_621, output_tokens: 541 },
        ],
      },
    },
  });
  const antes = respuesta('msg_antes', { input: 2, read: 133_584, creation: 3_328 });
  assert.deepEqual(contextoDe([antes, conAdvisor]), { tokens: 2 + 137_993 + 1_621, respuestas: 2 });
  // Con una sola iteración, la de siempre: el desglose y el total coinciden.
  const una = JSON.stringify({
    type: 'assistant',
    message: {
      id: 'msg_una',
      usage: {
        input_tokens: 2,
        cache_read_input_tokens: 133_584,
        cache_creation_input_tokens: 3_328,
        iterations: [{ type: 'message', input_tokens: 2, cache_read_input_tokens: 133_584, cache_creation_input_tokens: 3_328 }],
      },
    },
  });
  assert.deepEqual(contextoDe([una]), { tokens: 2 + 133_584 + 3_328, respuestas: 1 });
  // Un desglose sin ninguna iteración «message» (o roto) no se adivina: se usa el total.
  const sinMensaje = JSON.stringify({
    type: 'assistant',
    message: { id: 'msg_raro', usage: { input_tokens: 1, cache_read_input_tokens: 10, iterations: [{ type: 'advisor_message', input_tokens: 999 }] } },
  });
  assert.deepEqual(contextoDe([sinMensaje]), { tokens: 11, respuestas: 1 });
  const roto = JSON.stringify({ type: 'assistant', message: { id: 'msg_roto', usage: { input_tokens: 3, iterations: 'no' } } });
  assert.deepEqual(contextoDe([roto]), { tokens: 3, respuestas: 1 });
});

test('el contexto no cuenta la salida ni valores que no son enteros', () => {
  const ctx = contextoDe([respuesta('a', { input: 5, read: 10, creation: -3, output: 1_000_000 })]);
  assert.deepEqual(ctx, { tokens: 15, respuestas: 1 });
});

test('la transcripción se lee por la cola: lo antiguo no cuenta', () => {
  const t = temporal();
  try {
    const ruta = join(t.dir, 'agent-a.jsonl');
    // Cabeza con una respuesta enorme y relleno que la deja fuera de los últimos 256 KB.
    writeFileSync(ruta, `${respuesta('viejo', { read: 900_000 })}\n`);
    const relleno = JSON.stringify({ type: 'user', message: { role: 'user', content: 'r'.repeat(1000) } });
    appendFileSync(ruta, `${Array.from({ length: 400 }, () => relleno).join('\n')}\n`);
    appendFileSync(ruta, `${respuesta('nuevo', { input: 1, read: 2_000 })}\n`);
    assert.deepEqual(contextoDeTranscripcion(ruta), { tokens: 2_001, respuestas: 1 });
    // Sin fichero, nada.
    assert.equal(contextoDeTranscripcion(join(t.dir, 'no-existe.jsonl')), null);
  } finally {
    t.done();
  }
});

test('una última respuesta más larga que la cola se encuentra igual', () => {
  const t = temporal();
  try {
    const ruta = join(t.dir, 'agent-b.jsonl');
    const larga = respuesta('grande', { input: 2, read: 150_000 }, { relleno: 'w'.repeat(COLA + 10_000) });
    writeFileSync(ruta, `${respuesta('antes', { read: 10 })}\n${larga}\n`);
    // La cola amplia (4 MB) abarca aquí el fichero entero: ve las dos respuestas y da la última.
    assert.deepEqual(contextoDeTranscripcion(ruta), { tokens: 150_002, respuestas: 2 });
  } finally {
    t.done();
  }
});

// ── Minutos ────────────────────────────────────────────────────────

test('pausas de más de 10 minutos no cuentan', () => {
  const t0 = Date.parse('2026-12-11T10:00:00Z');
  // 5 min hasta la primera llamada, 3 entre la primera y la segunda, una pausa de 2 h que no cuenta
  // y 3 min más tras reanudarlo: 11 min.
  const tiempos = [t0 + 5 * MIN, t0 + 8 * MIN, t0 + 128 * MIN, t0 + 131 * MIN];
  assert.equal(minutosActivos({ inicio: t0, tiempos }), 11);
  // Una pausa de 10 minutos justos sí cuenta.
  assert.equal(minutosActivos({ inicio: t0, tiempos: [t0, t0 + 10 * MIN] }), 10);
  // Lo que pasa entre el arranque y la primera herramienta cuenta entero, aunque pase de 10 min.
  assert.equal(minutosActivos({ inicio: t0, tiempos: [t0 + 31 * MIN] }), 31);
  // Sin hora de arranque, desde la primera llamada.
  assert.equal(minutosActivos({ inicio: null, tiempos: [t0, t0 + 2 * MIN] }), 2);
  // Sin llamadas ni arranque, cero.
  assert.equal(minutosActivos({ inicio: null, tiempos: [] }), 0);
  // El orden de las líneas no importa (dos llamadas en paralelo pueden escribirse al revés).
  assert.equal(minutosActivos({ inicio: t0, tiempos: [t0 + 8 * MIN, t0 + 5 * MIN] }), 8);
});

// ── Cuenta ─────────────────────────────────────────────────────────

test('la cuenta son las líneas, también las que no se pueden leer', () => {
  const texto = '{"t":1000,"tool":"Bash"}\n{"t":2000,"tool":"Read"}\nbasura\n\n{"t":3000}\n';
  assert.deepEqual(leerCuenta(texto), { llamadas: 4, tiempos: [1000, 2000, 3000] });
  assert.deepEqual(leerCuenta(''), { llamadas: 0, tiempos: [] });
});

test('solo un agent_id válido da nombre a un fichero', () => {
  for (const ok of ['a1b2c3', 'agent_01.x:y-z']) assert.equal(idValido(ok), true, ok);
  for (const malo of ['', '../x', 'a/b', 'a b', 'x'.repeat(129), null, 7]) assert.equal(idValido(malo), false, String(malo));
});

// ── Configuración y escalón ────────────────────────────────────────

test('la configuración sale de settings.json y settings.local.json, gana la local, y lo que no vale se ignora', () => {
  assert.deepEqual(topeDe(), POR_DEFECTO);
  const compartida = { specbox: { subagentes: { tope: { aviso: { llamadas: 50, minutos: 20 }, corte: { tras_resumen: 4 } } } } };
  const local = { specbox: { subagentes: { tope: { aviso: { llamadas: 3 }, resumen: { contexto: 'mucho', minutos: -1 } } } } };
  const tope = topeDe(compartida, local);
  assert.deepEqual(tope.aviso, { llamadas: 3, minutos: 20, contexto: 120_000 });
  assert.deepEqual(tope.resumen, POR_DEFECTO.resumen);
  assert.deepEqual(tope.corte, { llamadas: 130, tras_resumen: 4 });
  assert.deepEqual(topeDe(null, { specbox: 'x' }), POR_DEFECTO);
});

test('AC-04: con umbrales de llamadas a 3, 5 y 7, aviso, resumen y corte en las llamadas 3, 5 y 7', () => {
  const tope = topeDe({ specbox: { subagentes: { tope: { aviso: { llamadas: 3 }, resumen: { llamadas: 5 }, corte: { llamadas: 7 } } } } });
  let resumenEn = null;
  let previo = null;
  const vistos = [];
  for (let llamadas = 1; llamadas <= 8; llamadas += 1) {
    const e = escalonDe({ llamadas, minutos: 0, contexto: null, resumenEn, previo }, tope);
    if (e === 'resumen' && resumenEn === null) resumenEn = llamadas;
    previo = e;
    vistos.push(e);
  }
  assert.deepEqual(vistos, [null, null, 'aviso', 'aviso', 'resumen', 'resumen', 'corte', 'corte']);
});

test('AC-01 y AC-02: lo primero de llamadas, minutos o contexto decide el escalón', () => {
  const e = (datos) => escalonDe({ llamadas: 1, minutos: 0, contexto: null, resumenEn: null, previo: null, ...datos }, POR_DEFECTO);
  assert.equal(e({ llamadas: 79 }), null);
  assert.equal(e({ llamadas: 80 }), 'aviso');
  assert.equal(e({ minutos: 30 }), 'aviso');
  assert.equal(e({ contexto: 120_000 }), 'aviso');
  assert.equal(e({ contexto: 119_999, minutos: 29 }), null);
  assert.equal(e({ llamadas: 120 }), 'resumen');
  assert.equal(e({ minutos: 45 }), 'resumen');
  assert.equal(e({ contexto: 180_000 }), 'resumen');
  assert.equal(e({ llamadas: 130 }), 'corte');
});

test('AC-03: 10 llamadas después de pedir el resumen, el corte; y un escalón no baja', () => {
  // Resumen pedido en la llamada 40 (por minutos): corte en la 50, aunque el corte por llamadas sea 130.
  const base = { minutos: 46, contexto: null, resumenEn: 40, previo: 'resumen' };
  assert.equal(escalonDe({ ...base, llamadas: 49 }, POR_DEFECTO), 'resumen');
  assert.equal(escalonDe({ ...base, llamadas: 50 }, POR_DEFECTO), 'corte');
  // Ya en resumen, aunque el contexto baje (otra lectura), sigue en resumen.
  assert.equal(escalonDe({ llamadas: 41, minutos: 1, contexto: 10, resumenEn: 40, previo: 'resumen' }, POR_DEFECTO), 'resumen');
  assert.equal(escalonDe({ llamadas: 2, minutos: 0, contexto: null, resumenEn: null, previo: 'aviso' }, POR_DEFECTO), 'aviso');
});

// ── Detalles del evento ────────────────────────────────────────────

test('los detalles del evento llevan solo cifras, el escalón y un tipo de subagente válido', () => {
  assert.deepEqual(detallesDe({ agentType: 'specbox-fase', step: 'aviso', llamadas: 80, minutos: 12.345, contexto: 120_500 }), {
    agent_type: 'specbox-fase',
    step: 'aviso',
    calls: 80,
    minutes: 12.3,
    context_tokens: 120_500,
  });
  // Sin contexto y con un tipo que el tablero no admite, se omiten.
  assert.deepEqual(detallesDe({ agentType: 'tipo con espacios', step: 'corte', llamadas: 7, minutos: 0, contexto: null }), {
    step: 'corte',
    calls: 7,
    minutes: 0,
  });
  assert.equal(detallesDe({ agentType: 'x'.repeat(65), step: 'resumen', llamadas: 1, minutos: 1, contexto: 1 }).agent_type, undefined);
});

// ── AC-08: la cuenta no la toca el subagente ───────────────────────

test('AC-08: qué llamadas tocan la cuenta y cuáles no', () => {
  const root = '/proyecto';
  const toca = (toolName, toolInput, cwd = root) => tocaLaCuenta({ toolName, toolInput, root, cwd });
  const cuenta = '.quality/subagentes/a1.jsonl';
  // Escribir o editar dentro de la carpeta, con la ruta relativa, absoluta o con vueltas.
  for (const [tool, input, cwd] of [
    ['Write', { file_path: `${root}/${cuenta}`, content: '' }],
    ['Edit', { file_path: cuenta, old_string: 'x', new_string: '' }],
    ['MultiEdit', { file_path: `${root}/.quality/subagentes/a1.inicio`, edits: [] }],
    ['Write', { file_path: `${root}/src/../.quality/subagentes/otro.jsonl` }],
    ['NotebookEdit', { notebook_path: `${root}/.quality/subagentes/x.ipynb` }],
    ['Write', { file_path: 'subagentes/a1.jsonl' }, `${root}/.quality`],
  ]) {
    assert.ok(toca(tool, input, cwd), `${tool} ${JSON.stringify(input)}`);
  }
  // Órdenes que la borran, la mueven, la truncan o la reescriben.
  for (const command of [
    `rm ${cuenta}`,
    'rm -rf .quality/subagentes',
    'rm -rf .quality',
    'rm -rf ./.quality/',
    'rm -rf .quality/*',
    `mv ${cuenta} /tmp/x`,
    `truncate -s 0 ${cuenta}`,
    `: > ${cuenta}`,
    `echo "" > ${cuenta}`,
    `echo x>${cuenta}`,
    `printf '' >| ${cuenta}`,
    `sed -i '' '1,100d' ${cuenta}`,
    `echo x | tee ${cuenta}`,
    `cp /dev/null ${cuenta}`,
    `dd if=/dev/null of=${cuenta}`,
    'find .quality/subagentes -name "*.jsonl" -delete',
    'cd .quality && rm -rf subagentes',
    'cd .quality/subagentes && rm *',
    `node -e "require('fs').rmSync('.quality/subagentes', { recursive: true })"`,
    `python3 -c "import shutil; shutil.rmtree('.quality/subagentes')"`,
    'git clean -fdX',
    'git clean -fdx .quality',
    `bash -c "rm ${cuenta}"`,
    `head -n 2 ${cuenta} > /tmp/y && mv /tmp/y ${cuenta}`,
    // La ruta en una variable, o la orden dentro de un heredoc (su cuerpo no parte la orden).
    'd=.quality/subagentes; rm -rf "$d"',
    'q=.quality; rm -rf "$q"',
    'D=.quality; rm -rf $D/subagentes',
    "bash <<'EOF'\nrm -rf .quality/subagentes\nEOF",
    "python3 - <<'EOF'\nimport shutil; shutil.rmtree('.quality/subagentes')\nEOF",
    `ls .quality/subagentes | xargs -I{} rm .quality/subagentes/{}`,
    'find .quality/subagentes -type f | while read f; do rm "$f"; done',
    `echo $(rm -rf .quality/subagentes)`,
  ]) {
    assert.ok(toca('Bash', { command }), command);
  }
  // Un heredoc que solo escribe un documento que nombra la carpeta no toca la cuenta.
  assert.equal(toca('Bash', { command: "cat > doc/nota.md <<'EOF'\nLas cuentas viven en .quality/subagentes/\nEOF" }), null);
  // Leer la cuenta, o tocar otras carpetas, no.
  for (const command of [
    `cat ${cuenta}`,
    `wc -l ${cuenta}`,
    'ls -la .quality/subagentes',
    `tail -n 3 ${cuenta} | jq .t`,
    `grep -c tool ${cuenta} > /tmp/cuenta.txt`,
    'rm -rf node_modules',
    'rm .quality/logs/otra-cosa.log',
    'git status',
    'echo subagent-guard',
    'node --test tests/hooks/subagent-guard.test.mjs',
  ]) {
    assert.equal(toca('Bash', { command }), null, command);
  }
  for (const [tool, input] of [
    ['Write', { file_path: `${root}/src/app.ts` }],
    ['Edit', { file_path: `${root}/.quality/active_uc.json` }],
    ['Read', { file_path: `${root}/${cuenta}` }],
    ['Grep', { pattern: 'x', path: `${root}/.quality/subagentes` }],
  ]) {
    assert.equal(toca(tool, input), null, `${tool} ${JSON.stringify(input)}`);
  }
});

// ── Ignorados por git ──────────────────────────────────────────────

test('la carpeta de las cuentas y su registro quedan fuera de git, una sola vez', () => {
  const t = temporal();
  try {
    mkdirSync(join(t.dir, '.quality'), { recursive: true });
    writeFileSync(join(t.dir, '.quality/.gitignore'), 'read_tracker.jsonl');
    asegurarIgnorados(t.dir);
    asegurarIgnorados(t.dir);
    const lineas = readFileSync(join(t.dir, '.quality/.gitignore'), 'utf8').split('\n');
    assert.deepEqual(lineas.filter(Boolean), ['read_tracker.jsonl', ...IGNORADOS]);
    // Sin .gitignore, lo crea.
    const otro = temporal();
    try {
      asegurarIgnorados(otro.dir);
      assert.deepEqual(readFileSync(join(otro.dir, '.quality/.gitignore'), 'utf8').split('\n').filter(Boolean), IGNORADOS);
    } finally {
      otro.done();
    }
  } finally {
    t.done();
  }
});

test('las cuentas de hace más de 7 días se borran; las recientes se quedan', () => {
  const t = temporal();
  try {
    const dir = join(t.dir, '.quality', 'subagentes');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'viejo.jsonl'), '{}\n');
    writeFileSync(join(dir, 'nuevo.jsonl'), '{}\n');
    const hace8dias = (Date.now() - 8 * 86_400_000) / 1000;
    utimesSync(join(dir, 'viejo.jsonl'), hace8dias, hace8dias);
    podar(t.dir);
    assert.equal(existsSync(join(dir, 'viejo.jsonl')), false);
    assert.equal(existsSync(join(dir, 'nuevo.jsonl')), true);
    // Sin carpeta, no pasa nada.
    podar(join(t.dir, 'no-existe'));
  } finally {
    t.done();
  }
});
