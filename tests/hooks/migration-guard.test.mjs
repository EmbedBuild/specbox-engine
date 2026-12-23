/**
 * UC-16503 (US-165): migration-guard bloquea una migración que va a producción sin ensayo.
 *
 * Un proyecto que declara su entorno local (`.claude/entorno-local.json`: las órdenes `ensayar` y `aplicar` y los
 * destinos de producción) solo aplica migraciones con su orden `aplicar`, que exige el recibo del ensayo. Cualquier
 * otra vía que lleve un fichero `.sql` a producción sin solo lectura, `supabase db push|migration up` contra el
 * remoto, `apply_migration` del MCP de Supabase o un cambio de estructura por `-c` queda bloqueada, y el mensaje dice
 * cómo ensayarla y aplicarla. Sin declaración, el hook no dice nada.
 *
 * Los destinos de estas pruebas son inventados: el engine es público y no lleva ninguno real.
 *
 * Ejecutar: node --test tests/hooks/migration-guard.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { juzgarOrden, juzgarHerramienta, leerEntornoLocal, tramos } from '../../.claude/hooks/lib/migraciones-a-produccion.mjs';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const HOOK = join(repoRoot, '.claude/hooks/migration-guard.mjs');

const DECLARACION = {
  ensayar: 'infra/local/specbox-local ensayar',
  aplicar: 'infra/local/specbox-local aplicar',
  destinos: ['vps-inventado', 'db.inventado.example', 'refinventado123'],
};

/** Un proyecto git temporal, con la declaración si se pide. */
function proyecto({ declaracion = DECLARACION, texto } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'migration-guard-')));
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const escribir = (rel, contenido) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), contenido);
  };
  if (texto !== undefined) escribir('.claude/entorno-local.json', texto);
  else if (declaracion) escribir('.claude/entorno-local.json', JSON.stringify(declaracion, null, 2));
  return { dir, escribir, fin: () => rmSync(dir, { recursive: true, force: true }) };
}

function lanzar(p, { command, tool = 'Bash', input, cwd = p.dir, sesion = 'sesion-1', env = {} } = {}) {
  const payload = {
    hook_event_name: 'PreToolUse',
    tool_name: tool,
    tool_input: input ?? { command },
    cwd,
    session_id: sesion,
  };
  const res = spawnSync(process.execPath, [HOOK], {
    cwd,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    timeout: 20000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.dir, ...env },
  });
  return { code: res.status, stdout: res.stdout || '', stderr: res.stderr || '' };
}

const MIG = 'supabase/migrations/20990101000000_prueba.sql';
const DSN = '"postgresql://u:secreto@db.inventado.example:5432/postgres"';

// ── La otra vía: cada forma bloquea (AC-01, casos 36 y 39) ─────────────────────────────────────────────────

const OTRAS_VIAS = [
  ['un .sql por la entrada de ssh', `ssh vps-inventado 'docker exec -i base psql -U postgres -f -' < ${MIG}`],
  ['un .sql con -f en la orden remota', `ssh vps-inventado "docker exec base psql -U postgres -f /tmp/${'20990101000000_prueba.sql'}"`],
  ['un .sql con --file= y un DSN de producción', `psql "postgresql://u:secreto@db.inventado.example:5432/postgres" --file=${MIG}`],
  ['un .sql por una tubería hasta ssh … psql', `cat ${MIG} | ssh vps-inventado 'docker exec -i base psql -U postgres'`],
  ['\\i dentro de -c', `ssh vps-inventado "docker exec base psql -U postgres -c '\\i /tmp/prueba.sql'"`],
  ['un .sql fuera de migrations/', `ssh vps-inventado 'docker exec -i base psql -U postgres' < scripts/arreglo.sql`],
  ['supabase db push --remote', 'supabase db push --remote'],
  ['supabase db push al proyecto enlazado (sin destino: las versiones de antes van al remoto)', 'npx supabase db push'],
  ['supabase db push con una URL de producción', 'supabase db push --db-url "postgresql://u:secreto@db.inventado.example:5432/postgres"'],
  ['supabase migration up --linked', 'supabase migration up --linked'],
  ['supabase migration up --remote=<ref>', 'pnpm supabase migration up --remote=refinventado123'],
  ['estructura por -c: ALTER TABLE', `ssh vps-inventado "docker exec base psql -U postgres -c 'ALTER TABLE t ADD COLUMN c int'"`],
  ['estructura por -c: create index', `ssh vps-inventado "docker exec base psql -U postgres -c 'create index i on t (c)'"`],
  ['estructura por -c: DROP TABLE', `ssh vps-inventado "docker exec base psql -U postgres -c 'DROP TABLE IF EXISTS t'"`],
  ['estructura por -c: grant', `ssh vps-inventado "docker exec base psql -U postgres -c 'grant select on t to anon'"`],
  ['estructura por -c: REVOKE', `ssh vps-inventado "docker exec base psql -U postgres --command='REVOKE ALL ON t FROM anon'"`],
  ['por la cadena de conexión del pooler (usuario postgres.<ref>)', `psql "postgresql://postgres.refinventado123:secreto@aws-0-x.pooler.example:6543/postgres" -f ${MIG}`],
  ['estructura dentro de un DO $$ … $$', `ssh vps-inventado "docker exec base psql -U postgres -c 'DO \\$\\$ BEGIN CREATE TABLE t (id int); END \\$\\$'"`],
  ['una tubería dentro de la orden remota', `ssh vps-inventado "cat /tmp/prueba.sql | docker exec -i base psql -U postgres"`],
  ['con 2>&1 y otra etapa detrás', `ssh vps-inventado 'docker exec -i base psql -U postgres -f -' < ${MIG} 2>&1 | tail -5`],
  ['sh -c dentro de docker exec dentro de ssh', `ssh vps-inventado "docker exec base sh -c 'psql -U postgres -f /tmp/prueba.sql'"`],
  ['bash -c con el ssh dentro', `bash -c "ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}"`],
  ['scp y después psql -f en el servidor', `scp ${MIG} vps-inventado:/tmp/ && ssh vps-inventado 'docker exec base psql -U postgres -f /tmp/prueba.sql'`],
  // Hallazgos de la revisión por riesgo de US-165 (2026-12-14).
  ['riesgo 2: dentro de $(…)', `salida=$(ssh vps-inventado 'docker exec -i base psql -U postgres -f -' < ${MIG})`],
  ['riesgo 2: $(…) como argumento de aplicar', `infra/local/specbox-local aplicar "$(ssh vps-inventado 'docker exec base psql -U postgres -f /tmp/prueba.sql')"`],
  ['riesgo 2: entre comillas invertidas', `salida=\`ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}\``],
  ['riesgo 3: detrás de if', `if ssh vps-inventado 'docker exec -i base psql -U postgres -f -' < ${MIG}; then echo ok; fi`],
  ['riesgo 3: detrás de !', `! ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}`],
  ['riesgo 3: dentro de { … }', `{ ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}; }`],
  ['riesgo 3: en el cuerpo de un while', `while true; do ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}; break; done`],
  ['riesgo 4: un for con -f "$f"', 'for f in supabase/migrations/*.sql; do psql "postgresql://u:secreto@db.inventado.example:5432/postgres" -f "$f"; done'],
  ['riesgo 4: una variable por la entrada', `ssh vps-inventado 'docker exec -i base psql -U postgres' < "$MIG"`],
  ['riesgo 4: un glob sin extensión por la tubería', "cat supabase/migrations/2099* | ssh vps-inventado 'docker exec -i base psql -U postgres'"],
  ['riesgo 5: PGOPTIONS fuera de ssh no llega al psql remoto', `PGOPTIONS='-c default_transaction_read_only=on' ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}`],
  ['riesgo 5: la marca en un comentario', `ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG} # default_transaction_read_only=on`],
  ['riesgo 5: la marca en un comentario con psql directo', `psql "postgresql://u:secreto@db.inventado.example:5432/postgres" -f ${MIG} # default_transaction_read_only=on`],
  // UC-16506 (2026-12-14): solo cuenta el host de la URL, no «localhost» o «127.0.0.1» en otra parte.
  ['UC-16506: localhost en los parámetros de la URL', 'supabase db push --db-url "postgresql://u:secreto@db.inventado.example:5432/postgres?application_name=localhost"'],
  ['UC-16506: localhost como usuario de la URL', 'supabase db push --db-url "postgresql://localhost:secreto@db.inventado.example:5432/postgres"'],
  ['UC-16506: 127.0.0.1 como contraseña de la URL', 'supabase migration up --db-url postgresql://u:127.0.0.1@db.inventado.example/postgres'],
  ['UC-16506: host local con el host de verdad en los parámetros', 'supabase db push --db-url "postgresql://u:secreto@127.0.0.1:5432/postgres?host=db.inventado.example"'],
  ['UC-16506: sin host y con el host en los parámetros', 'supabase db push --db-url "postgresql://u:secreto@/postgres?host=db.inventado.example"'],
  ['UC-16506: --remote con localhost detrás de otro valor', 'supabase migration up --remote=refinventado123:localhost'],
  // UC-12926 (2026-12-24): lo que encontraron las pruebas de Gemini y de Codex para UC-16503.
  ...['DROP', 'CREATE', 'alter', 'GRANT', 'revoke'].map((v) => [`UC-12926 AC-01: ${v} detrás de un SELECT, sea cual sea el objeto`, `psql ${DSN} -c "SELECT 1; ${v} ..."`]),
  ['UC-12926 AC-01: ALTER SYSTEM detrás de un SELECT', `psql ${DSN} -c "SELECT 1; ALTER SYSTEM SET work_mem = '1GB'"`],
  ['UC-12926 AC-01: DROP ROUTINE detrás de un comentario', `psql ${DSN} -c "SELECT 1; /* limpia */ DROP ROUTINE f"`],
  ['UC-12926 AC-01: REVOKE de dos roles detrás de un SELECT', `psql ${DSN} -c "SELECT 1; REVOKE uno, dos FROM tres"`],
  ['UC-12926 AC-02: el host pegado a -h y el .sql por la entrada, sin espacios', 'psql -hdb.inventado.example<arreglo.sql'],
  ['UC-12926 AC-02: el host pegado a -h y estructura por -c', 'psql -hdb.inventado.example -c "DROP TABLE t"'],
  ['UC-12926 AC-02: el host pegado detrás de otra opción corta', 'psql -Xhdb.inventado.example<arreglo.sql'],
  ['UC-12926 AC-03: el mismo host con su punto final', 'psql -h db.inventado.example. -f arreglo.sql'],
  ['UC-12926 AC-03: la ref dentro del host de Supabase', 'psql -h db.refinventado123.supabase.co -f arreglo.sql'],
  ['UC-12926 AC-03: el host en una lista de hosts', 'psql -h otro.example,db.inventado.example -f arreglo.sql'],
  ['UC-12926 C3: minúsculas en el DDL, tras un salto de línea', `psql ${DSN} -c "select 1;\ndrop table x"`],
  ['UC-12926 C3: mayúsculas en el host', 'psql -h DB.INVENTADO.EXAMPLE -f arreglo.sql'],
  ['UC-12926 C4: --host= con el .sql pegado', 'psql --host=db.inventado.example<arreglo.sql'],
  ['UC-12926 C4: --command= con DDL detrás de un SELECT', 'psql --host=db.inventado.example --command="SELECT 1; DROP ..."'],
  ['UC-12926 C4: -c con el SQL pegado', "psql -h db.inventado.example -c'DROP TABLE t'"],
  ['UC-12926 C4: -c detrás de otras opciones cortas (-Atc)', 'psql -h db.inventado.example -Atc "DROP TABLE t"'],
  ['UC-12926 C4: -f detrás de otra opción corta (-Xf)', 'psql -h db.inventado.example -Xf arreglo.sql'],
  ['UC-12926 C5: psql dentro de $() en un echo', 'echo $(psql -h db.inventado.example -c "DROP ...")'],
  ['UC-12926 C5: psql entre comillas invertidas en un echo', 'echo `psql -h db.inventado.example -c "DROP ..."`'],
  ['UC-12926 C5: psql dentro de $() entre comillas en un printf', `printf '%s' "$(psql -h db.inventado.example -f arreglo.sql)"`],
  ['UC-12926 C5: lo que escribe echo, ejecutado por bash', 'echo psql -h db.inventado.example -f arreglo.sql | bash'],
  ['UC-12926 C5: lo que escribe echo, ejecutado tras otra etapa', 'echo psql -h db.inventado.example -f arreglo.sql | tee nota.sh | sh'],
  ['UC-12926 C5: lo que escribe un bucle, ejecutado por bash', 'for f in a b; do echo psql -h db.inventado.example -f arreglo.sql; done | bash'],
  ['UC-12926 C5: lo que escribe un grupo, ejecutado por bash', '(echo psql -h db.inventado.example -f arreglo.sql) | bash'],
  ['UC-12926 C5: lo que escribe echo, ejecutado en la línea siguiente', 'echo psql -h db.inventado.example -f arreglo.sql |\n  bash'],
  ['UC-12926 C5: lo que escribe echo, ejecutado por un bucle', 'echo psql -h db.inventado.example -f arreglo.sql | while read l; do eval "$l"; done'],
  ['UC-12926 C5: lo que escribe echo, leído por un programa que no se conoce', 'echo psql -h db.inventado.example -f arreglo.sql | parallel'],
  ['UC-12926 C5: lo que escribe echo, ejecutado con <( )', 'bash <(echo psql -h db.inventado.example -f arreglo.sql)'],
  ['UC-12926 C5: lo que escribe echo, ejecutado con $( )', 'eval "$(echo psql -h db.inventado.example -f arreglo.sql)"'],
  ['UC-12926 C5: lo que escribe echo en el servidor, ejecutado aquí', 'ssh vps-inventado "echo psql -f arreglo.sql" | bash'],
  ['UC-12926 C5: un .sql por una tubería que sigue en la línea siguiente', 'cat arreglo.sql |\n  psql -h db.inventado.example'],
  ['UC-12926 C5: echo delante de otra orden que sí va a producción', 'echo listo && psql -h db.inventado.example -f arreglo.sql'],
  ['UC-12926 C5: el destino que escribe echo, usado por xargs', 'echo db.inventado.example | xargs -I{} psql -h {} -f arreglo.sql'],
  ['UC-12926 C5: una variable que echo pasa a psql', 'echo "$SQL" | psql -h db.inventado.example'],
  ['UC-12926 C6: un fichero con tildes y espacios', 'psql -h db.inventado.example -f "migración nueva.sql"'],
];

for (const [nombre, orden] of OTRAS_VIAS) {
  test(`AC-01 bloquea la otra vía: ${nombre}`, () => {
    const p = proyecto();
    try {
      const r = lanzar(p, { command: orden });
      assert.equal(r.code, 2, `${nombre}: tenía que bloquear (${r.stderr})`);
      assert.match(r.stderr, /infra\/local\/specbox-local ensayar/, 'el mensaje dice cómo ensayarla');
      assert.match(r.stderr, /infra\/local\/specbox-local aplicar/, 'el mensaje dice cómo aplicarla');
      assert.doesNotMatch(r.stderr, /secreto/, 'el mensaje no repite la orden: podría llevar una contraseña');
      assert.equal(r.stdout.trim(), '');
    } finally {
      p.fin();
    }
  });
}

test('AC-01 el mensaje lleva la ruta de la migración en las dos órdenes', () => {
  const p = proyecto();
  try {
    const r = lanzar(p, { command: `ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}` });
    assert.equal(r.code, 2);
    assert.ok(r.stderr.includes(`infra/local/specbox-local ensayar ${MIG}`), r.stderr);
    assert.ok(r.stderr.includes(`infra/local/specbox-local aplicar ${MIG}`), r.stderr);
    assert.match(r.stderr, /vps-inventado/, 'dice a qué destino de producción iba');
  } finally {
    p.fin();
  }
});

test('AC-01 apply_migration del MCP de Supabase queda bloqueado', () => {
  const p = proyecto();
  try {
    for (const tool of ['mcp__supabase__apply_migration', 'mcp__claude_ai_Supabase__apply_migration']) {
      const r = lanzar(p, { tool, input: { project_id: 'refinventado123', name: 'prueba', query: 'create table t (id int)' } });
      assert.equal(r.code, 2, tool);
      assert.match(r.stderr, /apply_migration/);
      assert.match(r.stderr, /specbox-local ensayar/);
    }
  } finally {
    p.fin();
  }
});

// ── Lo que pasa (AC-02, casos 37 y 39) ────────────────────────────────────────────────────────────────────

const PASAN = [
  ['la orden aplicar', `infra/local/specbox-local aplicar repositorios/specbox-engine/${MIG}`],
  ['la orden aplicar desde un satélite', `../../infra/local/specbox-local aplicar ${MIG}`],
  ['la orden aplicar con bash y una variable delante', `SPECBOX_LOCAL_VPS=vps-inventado bash infra/local/specbox-local aplicar ${MIG}`],
  ['una lectura en solo lectura con un .sql', `ssh vps-inventado "docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' base psql -U postgres -At" < ensayo/leer-registro.sql`],
  ['un cambio de datos por -c (renombrar un proyecto)', `ssh vps-inventado "docker exec base psql -U postgres -c \\"UPDATE public.projects SET name = 'Nuevo' WHERE project_id = 'x/y'\\""`],
  ['una consulta con «drop» dentro de un texto', `ssh vps-inventado "docker exec base psql -U postgres -c \\"select * from t where nombre = 'drop table'\\""`],
  ['un .sql a la base local', `psql postgresql://postgres@127.0.0.1:54701/postgres -f ${MIG}`],
  ['un .sql a otro servidor que no es de producción', `ssh vps-inventado-pruebas 'docker exec -i base psql -U postgres' < ${MIG}`],
  ['supabase migration up (local por defecto)', 'supabase migration up'],
  ['supabase db push --local', 'supabase db push --local'],
  ['supabase db push a una URL local', 'supabase db push --db-url postgresql://postgres:postgres@127.0.0.1:54322/postgres'],
  ['UC-16506: supabase db push a localhost, entre comillas y con parámetros', 'supabase db push --db-url "postgresql://postgres:postgres@localhost:54322/postgres?sslmode=disable"'],
  ['UC-16506: supabase migration up a [::1]', 'supabase migration up --db-url=postgresql://postgres@[::1]:54322/postgres'],
  ['UC-16506: supabase db push con la base local en los parámetros', 'supabase db push --db-url "postgresql://postgres@localhost/postgres?host=127.0.0.1&port=54322"'],
  ['una orden que no aplica nada', 'git log --oneline -3'],
  ['un mensaje de commit que habla de la otra vía', `git commit -m "migration-guard: bloquea ssh vps-inventado psql -f ${MIG}"`],
  ['el cuerpo de una PR que habla de la otra vía', `gh pr create --title x --body "ssh vps-inventado 'psql' < ${MIG}"`],
  ['una lectura en solo lectura con la tubería dentro de ssh', `ssh vps-inventado "cat /tmp/leer.sql | PGOPTIONS='-c default_transaction_read_only=on' psql -U postgres"`],
  ['una lectura con PGOPTIONS en la orden remota, delante de psql', `ssh vps-inventado "PGOPTIONS='-c default_transaction_read_only=on' psql -U postgres" < ${MIG}`],
  ['una lectura con env PGOPTIONS delante de psql', `env PGOPTIONS='-c default_transaction_read_only=on' psql "postgresql://u@db.inventado.example/postgres" -f "$LECTURA"`],
  ['una lectura con -e PGOPTIONS de docker exec y una variable', `ssh vps-inventado "docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on' base psql -U postgres -At" < "$LECTURA"`],
  // UC-12926 (2026-12-24)
  ['UC-12926 AC-03: un host que solo empieza igual', 'psql -h db.inventado.example.test -f arreglo.sql'],
  ['UC-12926 AC-03: un host que solo empieza igual, pegado a -h', 'psql -hdb.inventado.example.test<arreglo.sql'],
  ['UC-12926 AC-03: un host que solo empieza igual, en la URL', 'psql "postgresql://u:secreto@db.inventado.example.test:5432/postgres" -f arreglo.sql'],
  ['UC-12926 AC-03: un host que solo empieza como el alias de ssh', 'ssh vps-inventado.test psql < arreglo.sql'],
  ['UC-12926 C2: un host que termina igual', 'psql -h xdb.inventado.example -f arreglo.sql'],
  ['UC-12926 C2: un subdominio del destino', 'psql -h otro.db.inventado.example -f arreglo.sql'],
  ['UC-12926 AC-04: echo escribe la llamada a psql', 'echo psql -h db.inventado.example -f arreglo.sql'],
  ['UC-12926 AC-04: printf escribe la llamada a psql', `printf '%s ' psql -h db.inventado.example -f arreglo.sql`],
  ['UC-12926 AC-04: echo la escribe en un fichero', 'echo psql -h db.inventado.example -f arreglo.sql > nota.txt'],
  ['UC-12926 AC-04: echo la enseña filtrada', 'echo psql -h db.inventado.example -f arreglo.sql | grep psql | tee nota.txt'],
  ['UC-12926 AC-04: echo la escribe, y después va otra orden', 'echo psql -h db.inventado.example -f arreglo.sql; ls | wc -l'],
  ['UC-12926 AC-04: echo la escribe en el servidor', 'ssh vps-inventado "echo psql -f arreglo.sql"'],
  ['UC-12926 AC-04: echo escribe un supabase db push', 'echo supabase db push'],
  ['UC-12926 C1: un SELECT con punto y coma final', `psql ${DSN} -c "SELECT 1;"`],
  ['UC-12926 AC-01: «drop table» dentro de un texto, detrás de un SELECT', `psql ${DSN} -c "SELECT 1; UPDATE t SET a = 'x; DROP TABLE y'"`],
  ['UC-12926 AC-01: columnas que se llaman created y dropped', `psql ${DSN} -c "SELECT 1; SELECT created, dropped FROM t"`],
];

for (const [nombre, orden] of PASAN) {
  test(`AC-02 pasa: ${nombre}`, () => {
    const p = proyecto();
    try {
      const r = lanzar(p, { command: orden });
      assert.equal(r.code, 0, `${nombre}: no tenía que bloquear (${r.stderr})`);
      assert.equal(`${r.stdout}${r.stderr}`.trim(), '', `${nombre}: no tenía que decir nada`);
    } finally {
      p.fin();
    }
  });
}

test('AC-02 con las dos vías, un bloqueo para la otra y ninguno para aplicar', () => {
  const p = proyecto();
  try {
    const vias = {
      otra: `ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}`,
      aplicar: `infra/local/specbox-local aplicar ${MIG}`,
    };
    const bloqueos = Object.fromEntries(Object.entries(vias).map(([via, command]) => [via, lanzar(p, { command }).code === 2 ? 1 : 0]));
    assert.deepEqual(bloqueos, { otra: 1, aplicar: 0 });
  } finally {
    p.fin();
  }
});

test('caso 32: aplicar seguida de otra vía no se cuela', () => {
  const p = proyecto();
  try {
    const r = lanzar(p, { command: `infra/local/specbox-local aplicar ${MIG} && ssh vps-inventado 'docker exec -i base psql -U postgres' < scripts/otra.sql` });
    assert.equal(r.code, 2, r.stderr);
    assert.ok(r.stderr.includes('scripts/otra.sql'), 'el mensaje habla del tramo que bloquea');
  } finally {
    p.fin();
  }
});

test('caso 38: rutas con espacios entre comillas y relativas desde un satélite', () => {
  const p = proyecto();
  try {
    const ruta = '../../repositorios/mi carpeta/supabase/migrations/20990101000000_prueba.sql';
    const r = lanzar(p, { command: `ssh vps-inventado 'docker exec -i base psql -U postgres' < "${ruta}"` });
    assert.equal(r.code, 2, r.stderr);
    assert.ok(r.stderr.includes(ruta), 'la ruta sale entera en el mensaje');
  } finally {
    p.fin();
  }
});

test('desde un satélite anidado sin declaración, vale la del proyecto (CLAUDE_PROJECT_DIR)', () => {
  const p = proyecto();
  try {
    const sat = join(p.dir, 'repositorios', 'satelite');
    mkdirSync(sat, { recursive: true });
    spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: sat });
    const r = lanzar(p, { command: `ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}`, cwd: sat });
    assert.equal(r.code, 2, r.stderr);
  } finally {
    p.fin();
  }
});

test('límite conocido: el SQL de un heredoc no se mira (la decisión 9 habla de ficheros y de -c)', () => {
  const p = proyecto();
  try {
    const r = lanzar(p, { command: "ssh vps-inventado 'docker exec -i base psql -U postgres' <<'SQL'\nCREATE TABLE t (id int);\nSQL" });
    assert.equal(r.code, 0, r.stderr);
  } finally {
    p.fin();
  }
});

// ── Sin declaración y con la declaración rota (AC-03, casos 33 y 34) ────────────────────────────────────

test('AC-03 sin entorno local declarado, ninguna vía bloquea ni dice nada', () => {
  const p = proyecto({ declaracion: null });
  try {
    for (const [nombre, orden] of OTRAS_VIAS) {
      const r = lanzar(p, { command: orden });
      assert.equal(r.code, 0, nombre);
      assert.equal(`${r.stdout}${r.stderr}`.trim(), '', `${nombre}: sin declaración no hay texto`);
    }
    const mcp = lanzar(p, { tool: 'mcp__supabase__apply_migration', input: { name: 'x', query: 'create table t (id int)' } });
    assert.equal(mcp.code, 0);
    assert.equal(`${mcp.stdout}${mcp.stderr}`.trim(), '');
  } finally {
    p.fin();
  }
});

test('caso 34: con la declaración mal escrita avisa una vez por sesión y no bloquea', () => {
  for (const texto of ['{ "ensayar": ', JSON.stringify({ ensayar: 'x ensayar', aplicar: 'x aplicar' }), JSON.stringify({ ...DECLARACION, destinos: [] })]) {
    const p = proyecto({ texto });
    try {
      const orden = `ssh vps-inventado 'docker exec -i base psql -U postgres' < ${MIG}`;
      const primera = lanzar(p, { command: orden });
      assert.equal(primera.code, 0, primera.stderr);
      assert.equal(primera.stderr.trim(), '');
      const nota = JSON.parse(primera.stdout).hookSpecificOutput;
      assert.equal(nota.hookEventName, 'PreToolUse');
      assert.match(nota.additionalContext, /entorno-local\.json/);
      const segunda = lanzar(p, { command: orden });
      assert.equal(segunda.code, 0);
      assert.equal(`${segunda.stdout}${segunda.stderr}`.trim(), '', 'la segunda vez de la sesión, nada');
    } finally {
      p.fin();
    }
  }
});

// ── Las piezas puras ──────────────────────────────────────────────────────────────────────────────────────

test('tramos: una tubería es un tramo; ; && || & y los saltos de línea separan; el heredoc va con el suyo', () => {
  const t = tramos("cat a.sql | ssh h 'psql -f -' && echo 'x; y' ; ls\npsql <<'SQL'\nselect 1;\nSQL\necho fin");
  assert.equal(t.length, 5);
  assert.equal(t[0].etapas.length, 2);
  assert.deepEqual(t[0].etapas[1], ['ssh', 'h', 'psql -f -']);
  assert.deepEqual(t[1].etapas[0], ['echo', 'x; y']);
  assert.deepEqual(t[3].heredocs, ['select 1;\n']);
  assert.deepEqual(t[4].etapas[0], ['echo', 'fin']);
});

test('juzgarOrden no juzga una orden sin destino de producción ni el tramo de aplicar', () => {
  assert.equal(juzgarOrden(`psql -h 127.0.0.1 -f ${MIG}`, DECLARACION), null);
  assert.equal(juzgarOrden(`infra/local/specbox-local aplicar ${MIG}`, DECLARACION), null);
  const j = juzgarOrden(`ssh vps-inventado psql < ${MIG}`, DECLARACION);
  assert.equal(j.destino, 'vps-inventado');
  assert.equal(j.migracion, MIG);
});

test('juzgarHerramienta solo mira apply_migration del MCP de Supabase', () => {
  assert.ok(juzgarHerramienta('mcp__supabase__apply_migration', { name: 'x' }));
  assert.equal(juzgarHerramienta('mcp__supabase__execute_sql', { query: 'select 1' }), null);
  assert.equal(juzgarHerramienta('mcp__SpecBox-MCP__start_uc', {}), null);
});

test('leerEntornoLocal: sin fichero, roto o válido', () => {
  const sin = proyecto({ declaracion: null });
  const roto = proyecto({ texto: '[]' });
  const bien = proyecto();
  try {
    assert.equal(leerEntornoLocal([sin.dir]).estado, 'sin');
    assert.equal(leerEntornoLocal([roto.dir]).estado, 'rota');
    const ok = leerEntornoLocal([sin.dir, bien.dir]);
    assert.equal(ok.estado, 'ok');
    assert.equal(ok.raiz, bien.dir);
    assert.deepEqual(ok.declaracion.destinos, DECLARACION.destinos);
  } finally {
    sin.fin();
    roto.fin();
    bien.fin();
  }
});

test('el coste: una orden que no aplica nada sale enseguida y en silencio', () => {
  const p = proyecto();
  try {
    const t0 = Date.now();
    const r = lanzar(p, { command: 'psql --version' });
    const ms = Date.now() - t0;
    assert.equal(r.code, 0);
    assert.equal(`${r.stdout}${r.stderr}`.trim(), '');
    assert.ok(ms < 3000, `tardó ${ms} ms`);
  } finally {
    p.fin();
  }
});
