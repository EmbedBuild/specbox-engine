# Topología: backends, multirepo y el MCP remoto

> Hasta la 6.58.2 esto estaba en el CLAUDE.md del engine. UC-15804 (US-158) lo pasó aquí, tal cual, para que el CLAUDE.md cargue en menos de 200 líneas: ver [CLAUDE.md](../../../CLAUDE.md).

Dónde vive el tablero de cada proyecto (gestores y backend native), cómo se reparten orquestador y satélites, y qué ve y toca cada usuario del MCP alojado.

## Índice

- [Gestores de proyecto (Spec-Driven)](#gestores-de-proyecto-spec-driven)
- [Native Backend (v5.34.0)](#native-backend-v5340)
- [Cross-project state (v6.1.0 Cloud Cutover)](#cross-project-state-v610-cloud-cutover)
- [Multi-Repo Mode (v5.20.1)](#multi-repo-mode-v5201)
- [El MCP remoto solo enseña a cada usuario lo suyo (US-38)](#el-mcp-remoto-solo-enseña-a-cada-usuario-lo-suyo-us-38)
- [Leer un proyecto exige ser su miembro (US-83 · UC-8301)](#leer-un-proyecto-exige-ser-su-miembro-us-83--uc-8301)
- [Abrir sesión no hace miembro a nadie (US-83 · UC-8302)](#abrir-sesión-no-hace-miembro-a-nadie-us-83--uc-8302)
- [Un nombre del cliente no sale de su carpeta (US-107 · UC-10701)](#un-nombre-del-cliente-no-sale-de-su-carpeta-us-107--uc-10701)
- [Cada tool lee del board solo lo que necesita (US-89 · UC-8901)](#cada-tool-lee-del-board-solo-lo-que-necesita-us-89--uc-8901)
- [Nadie llama al MCP alojado más que una persona trabajando (US-114)](#nadie-llama-al-mcp-alojado-más-que-una-persona-trabajando-us-114)
- [El esquema del board solo es legible por quien tiene permiso (US-40)](#el-esquema-del-board-solo-es-legible-por-quien-tiene-permiso-us-40)
- [Nadie habla con el MCP remoto sin identificarse (US-39)](#nadie-habla-con-el-mcp-remoto-sin-identificarse-us-39)
- [El estado de un proyecto solo lo toca quien lo ve (US-86 · UC-8603)](#el-estado-de-un-proyecto-solo-lo-toca-quien-lo-ve-us-86--uc-8603)
- [En remoto ninguna tool toca una ruta del cliente (US-86 · UC-8604)](#en-remoto-ninguna-tool-toca-una-ruta-del-cliente-us-86--uc-8604)
- [Los tokens sin uso caducan solos y cinco dispositivos por persona (v6.14.2)](#los-tokens-sin-uso-caducan-solos-y-cinco-dispositivos-por-persona-v6142)
- [Proyectos sin organización (US-60 · UC-6001, v6.17.1)](#proyectos-sin-organización-us-60--uc-6001-v6171)
- [El servidor alojado vive en mcp.specbox.build (US-51 · UC-5101/5102)](#el-servidor-alojado-vive-en-mcpspecboxbuild-us-51--uc-51015102)
- [Native Default OAuth (v6.3.0)](#native-default-oauth-v630)
- [MCP Path Contract (v6.0.1)](#mcp-path-contract-v601)

## Gestores de proyecto (Spec-Driven)

| Gestor | Auth | Almacenamiento | Estado |
|--------|------|----------------|--------|
| Trello | API key + token | Cloud (Trello API) | Completo |
| Plane | API key + base_url + workspace_slug | Cloud/Self-hosted (Plane API) | Completo |
| FreeForm | Ninguna | Local filesystem (`doc/tracking/`) | Completo |

Los 3 gestores se usan de forma identica gracias a la abstraccion `SpecBackend`.
Los 21 tools de spec-driven funcionan con cualquier backend configurado por proyecto.
Plane funciona tanto self-hosted (CE) como cloud — solo cambia el `base_url`.
FreeForm almacena todo como JSON + Markdowns de progreso auto-generados en `doc/tracking/`.
Migracion bidireccional disponible via `migrate_preview` / `migrate_project` (Trello ↔ Plane).

### FreeForm Backend (v5.8.0)

Backend sin API externa para proyectos personales o donde Trello/Plane es overkill.

```
set_auth_token(api_key="freeform", token="", backend_type="freeform", root_path="doc/tracking")
```

Genera automaticamente Markdowns de progreso legibles:
- `doc/tracking/progress/README.md` — Vista general con tablas US/UC
- `doc/tracking/progress/UC-XXX.md` — Detalle por UC con ACs y estado

Los hooks de Pipeline Integrity (spec-guard.mjs) funcionan igual con FreeForm.

## Native Backend (v5.34.0)

Cuarto backend del `SpecBackend` ABC (junto a Trello / Plane / FreeForm), respaldado
por una instancia gestionada de Supabase Postgres. Pensado para **colaboración
multi-developer**: un único board source-of-truth compartido entre varios developers,
con concurrencia optimista para que dos personas no pisen el mismo trabajo.

Es **opt-in por proyecto** y **aditivo** — no reemplaza a ningún backend. Los tres
backends existentes siguen siendo el default; `auth_gateway.py` despacha a
`NativeBackend` solo cuando `backend_type='native'`.

```
set_auth_token(api_key="", token="<dev-token>", backend_type="native", project_id="<proj>")
```

| Componente | Archivo | Rol |
|------------|---------|-----|
| NativeBackend | `server/backends/native_backend.py` | 26 métodos del ABC sobre pool asyncpg |
| Schema multi-tenant | `server/db/migrations/0001_native_schema.sql` + `0008_audit_log_metadata.sql` + `0009_tenant_scoped_pks.sql` | Tablas US/UC/AC + concurrencia optimista (`expected_version`). **0009 (v6.9.5, UC-707)**: PK compuesta `(project_id, id)` en US/UC/AC + FKs hijas compuestas same-tenant — dos proyectos pueden compartir `US-01` en el mismo Postgres. |
| Identity | `0002_developers.sql` + `0004_github_identities.sql` + `0005_mcp_tokens.sql` + `server/coordination/identity.py` | Resolución token→developer vía `mcp_tokens` JOIN `developers` (filtrando `revoked_at IS NULL`). N:1 GitHub identity ↔ developer cubre el caso freelance. Frontier 1 authz (UNAUTHENTICATED / FORBIDDEN). v5.34.1. |
| Reservations + branches | `0003_claims.sql` + `0007_rename_claims_to_reservations.sql` + `server/coordination/{reservations,branches}.py` | Reserva exclusiva de UC por developer + registro de rama feature. v5.35.0 renombró tabla, módulo, tools y vocabulario (US-CLAIM-RENAME). |
| Mutation gate + audit | `server/coordination/identity.py` (`authenticate_and_authorize_cached`, TTL 30s hardcoded) + `server/coordination/audit.py` + `server/db/migrations/0006_audit_log.sql` | Cada uno de los 9 mutadores del NativeBackend re-valida identidad + membresía con cache (hit ~1µs / miss ~10-25ms). Tras un revoke, exposición ≤ 30s. `delete_acceptance_criterion` y `archive_item` escriben fila en `audit_log` tras SQL exitoso. v5.34.1. |
| Tools MCP nativas | `server/tools/coordination.py` | `whoami`, `reserve_uc`, `release_uc`, `register_native_branch`. **CRUD de developers / mcp_tokens / github_identities NO se expone como tool MCP** desde v5.34.1 — vive en el SpecBox Control Panel (panel web externo). v5.35.0 también registra el alias deprecado `claim_uc` (con `DeprecationWarning` + payload dual) que se elimina en v5.37.0. |
| Un solo sí para un bloque (UC-17801) | `server/block.py`, `server/tools/block.py` | Solo native guarda el sí de una persona a varios casos de uso a la vez: `block_approvals` (migración 0048) tiene quién, cuándo, qué cubre, el límite de la semana y, de cada caso, la huella de sus criterios y de cuáles depende. Se da con `approve_criteria` y su `block`; `get_block` dice qué sigue aprobado y qué ha cambiado desde entonces. |

**Nota de vocabulario (v5.35.0 — US-CLAIM-RENAME)**: desde v5.35.0 el concepto antes
llamado **"claim"** se llama **"reservation"** end-to-end: tabla `uc_reservations`,
módulo `coordination/reservations.py`, tool MCP `reserve_uc`, payload `reserved_at`,
códigos `ALREADY_RESERVED` / `NOT_RESERVATION_OWNER`. Las tools MCP `claim_uc` y el
código `ALREADY_CLAIMED` están **deprecados** desde v5.35.0 (emiten
`DeprecationWarning` + devuelven payload dual con ambos vocabularios) y se eliminan
en **v5.37.0** (UC-612). Rationale: "claim" es jerga (claim check pattern, JWT
claims) — "reservation" es transparente para no técnicos.

**Frontier 2 — seguridad de credenciales**: el DSN de la base vive exclusivamente en la
variable de entorno `SPECBOX_NATIVE_DSN`. Nunca se persiste en disco ni en `meta.json`,
de modo que una fuga de board export o config no expone acceso a la base.

Postgres dev local para verificar migraciones y tests:
```bash
docker compose -f docker-compose.dev.yml up -d   # postgres:16, puerto 55432, db specbox_native
```

Si el puerto 55432 ya está ocupado, elige otro con `SPECBOX_NATIVE_PG_PORT`. El contenedor
lo publica en ese puerto y las pruebas construyen su DSN de desarrollo con él cuando
`SPECBOX_NATIVE_DSN` no está definido (UC-5903):
```bash
export SPECBOX_NATIVE_PG_PORT=55434
docker compose -f docker-compose.dev.yml up -d
python -m pytest tests/test_native_*.py
```

Las pruebas que usan Postgres (UC-5901) son las de los módulos que pasan por
`tests/_native_db.py`; `tests/conftest.py` les pone el marcador `native_db`, así que
`python -m pytest -m native_db tests` las corre todas (719 el 2026-12-13, ~65 s) y un módulo nuevo
entra solo con usar el helper. Antes de cada PR se pasan en local con el bloque `native` de
`bash scripts/ci-local.sh`, contra un Postgres desechable con puerto propio y la misma imagen que
la base de producción (`supabase/postgres` 17.6, desde UC-16205): el usuario `postgres`, que ahí
no es superusuario, en la base `postgres` y con pg_cron sin lanzar sus tareas
(`cron.launch_active_jobs=off`). La primera vez el CI baja la imagen, unos 1,75 GB, antes de
lanzar los bloques. Dos trampas de esa imagen: un rol creado en una prueba necesita
`GRANT <rol> TO postgres` antes de `SET ROLE`, y `GRANT <rol> TO CURRENT_USER` tumba el proceso
del servidor (fallo de segmento). El Postgres de desarrollo de arriba sigue en la 16.
`.github/workflows/native-tests.yml` hace lo mismo en GitHub, pero solo a mano:
desde US-121 ya no es un check obligatorio para fusionar. Tres reglas que las sostienen:

- **La pool no sobrevive a la prueba que la abrió.** `server/db/pool.py` es un singleton por
  proceso y pytest-asyncio da un loop por prueba; `tests/conftest.py` la cierra al terminar
  cada prueba, en su propio loop. No la sueltes con `_pool = None`: sus conexiones siguen
  abiertas en el servidor con sus bloqueos, y el siguiente `apply_migrations` espera para
  siempre (era el cuelgue de la suite completa).
- **Organización, como en el panel.** `provision_native_project` (y con él `setup_board`)
  coloca un proyecto nuevo en la organización de su creador; en producción la da el registro
  del panel (UC-1303). Las fixtures que quieren ese comportamiento la crean con
  `tests._native_db.seed_organization(conn, developer_id)`; sin ella el proyecto se crea sin
  organización, como en un engine sin panel (ver «Proyectos sin organización»).
- **Una prueba bloqueada falla por tiempo**: `pytest-timeout`, 120 s por prueba
  (`pyproject.toml`); la más lenta tarda ~4 s.

**Una versión por migración (UC-6202).** `server/db/migrations/NNNN_<nombre>.sql` es la fuente
del esquema del board (la aplican el runner, las pruebas y la CI) y
`supabase/migrations/<versión de 14 cifras>_<nombre>.sql` es su copia byte a byte, la que se
aplica en producción con `apply_migration`. Las migraciones que solo existen en Supabase (tablas
del site, historia que la cadena local sustituyó) se declaran con su motivo en
`server/db/migration_twins.yaml`. Una migración nueva se escribe en `server/db/migrations` y
`python -m server.db.migration_twins --fix` crea su copia (versión = fecha UTC + `00NNNN`);
sin `--fix` comprueba, y el workflow `db-surface-check.yml` falla si falta una copia o difiere
en un solo byte. Tests: `tests/test_migration_twins.py`.

Cada operador del MCP es responsable de provisionar su propia instancia Supabase.

## Cross-project state (v6.1.0 Cloud Cutover)

El dashboard "Sala de Máquinas" (frontend React + REST `/api/*` + hooks de
heartbeat + skill `/remote` + GitHub sync) **fue eliminado en v6.1.0**. La
visión multi-proyecto vive ahora en **specbox_cloud** (panel web externo),
que se alimenta leyendo directamente la instancia Supabase del Native
Backend y llamando al MCP cuando necesita escribir reservations.

Consecuencias prácticas:

- Ya no existen los hooks `heartbeat-sender.mjs`, `mcp-report.mjs`,
  `e2e-report.mjs`, ni el archivo `specbox-state.json` en la raíz del repo.
- Ya no se exponen tools `get_project_live_state`, `get_all_projects_overview`,
  `get_active_sessions`, `refresh_project_state`, `get_heartbeat_stats`.
- El env var `SPECBOX_SYNC_TOKEN` deja de tener sentido y debe quitarse del
  shell profile si lo tenías.
- El MCP server local sigue exponiendo un endpoint `/health` mínimo para el
  HEALTHCHECK del Dockerfile, sin telemetría.

Proyectos onboarded en v5.x con los hooks viejos no se rompen: los `spawn`
de heartbeat-sender fallan silenciosamente con `ENOENT`. Para limpiar a
fondo, re-ejecutar `./install.sh` desde v6.1.0 o borrar manualmente los
3 archivos `.mjs` mencionados arriba.

## Multi-Repo Mode (v5.20.1)

Opt-in support for projects with multiple repositories sharing a single spec board (orchestrator/satellite topology).

### Topology

- **Orchestrator**: Main repo with PRDs, designs, and spec board. Onboarded normally.
- **Satellite**: Secondary repo (e.g., backend, mobile). Inherits board from orchestrator.
- **Default**: Standard mono-repo behavior when multi-repo is not configured.

### Configuration

Satellite repos declare multi-repo in `.claude/settings.local.json` (never touched by `upgrade_project`):

```json
{
  "multirepo": {
    "enabled": true,
    "role": "satellite",
    "orchestrator": "../orchestrator-project"
  },
  "boardId": "inherited-from-orchestrator"
}
```

### Affected Components

| Component | Change |
|-----------|--------|
| `lib/config.mjs` | `getProjectConfig()` returns `orchestratorRoot` (defaults to `'.'`) |
| `design-gate.mjs` | Resolves Stitch designs from orchestrator repo |
| `e2e-gate.mjs` | Fallback validator script resolution from orchestrator |
| `onboard_project()` | New params `multirepo_role`, `orchestrator_project` |
| `find_next_uc()` | New `uc_scope` param to filter UCs by satellite |
| Registry/meta.json | Store `multirepo_role` and `multirepo_group` fields |

### Safety

- 100% backwards-compatible: all defaults reproduce mono-repo behavior
- Upgrade-safe: config lives in `settings.local.json`
- Install-safe: hook changes use additive patterns with fallbacks

## El MCP remoto solo enseña a cada usuario lo suyo (US-38)

US-38 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) responde al
reporte de un tester externo (2026-09-24): con el MCP hospedado, una sesión FreeForm leía el
backlog del propio engine desde `/app/doc/tracking` con cualquier `board_id`, y
`list_onboarded_projects` devolvía el registro compartido entero (~100 proyectos con
descripciones de clientes, importes, NDA, URLs de repos y rutas locales) a cualquier sesión.

### UC-3801 — el backend FreeForm remoto no toca el disco del servidor (PR #138)

- `server/transport.py`: `is_remote_transport()` decide por el **transporte del servidor**
  (`MCP_TRANSPORT` = http / streamable-http / sse), no por `SPECBOX_ENGINE_MCP_URL` (un
  ajuste de cliente que nadie pone en el VPS — esa era la causa raíz).
- En remoto, `set_auth_token(backend_type='freeform', root_path=…)` se rechaza con
  `FREEFORM_REMOTE_DISK_MODE_REJECTED` + `how_to`; sin `root_path` abre una sesión
  `content_only`. Cada lectura/mutación recibe `items_content` del cliente y las mutaciones
  devuelven el contenido actualizado (`server/tools/_content_passing.py`); sin contenido, el
  chokepoint `get_session_backend` responde `FREEFORM_CONTENT_REQUIRED` — también para
  sesiones legacy con `root_path`.
- `.dockerignore` excluye `doc/tracking/`; el hook `freeform-path-guard` elimina `root_path`
  cuando el MCP es remoto; la extensión escribe `env.SPECBOX_ENGINE_MCP_URL` al elegir FreeForm.

### UC-3802 — el registro de proyectos solo muestra los proyectos del usuario identificado

- **Chokepoint** `server/coordination/scope.py`: `resolve_caller_scope(ctx, token=…)` convierte
  el token de la sesión native (o el parámetro `dev_token`) en un `CallerScope` = developer +
  proyectos native de los que es miembro (`project_members`). Sin token, token inválido o
  servidor sin `SPECBOX_NATIVE_DSN` → `UnauthenticatedError` → payload uniforme
  `UNAUTHENTICATED` (UC-648) y **ningún dato**.
- **Regla de visibilidad** `CallerScope.can_see`: una entrada es tuya si la registraste
  (`registered_by`) o si está ligada a un proyecto native del que eres miembro
  (`native_project_id`, `board_id` native, tenant del `mirror`, o el propio nombre canónico).
  Lo que no es tuyo se responde **igual que lo inexistente** (`PROJECT_NOT_VISIBLE`, con
  `available` = solo tus nombres): no hay enumeración.
- **Tools con la regla** (todas aceptan `dev_token` opcional para sesiones no native):
  `list_onboarded_projects` (devuelve `{developer_id, total, projects}` con campos
  whitelisted — `public_entry`), `get_onboarding_status`, `onboard_project`, `upgrade_project`,
  `upgrade_all_projects`, `get_version_matrix`, `archive_project`, `register_project`,
  `update_project_meta`, y sobre el registro de switch (`projects.json`): `switch_backend`,
  `switch_project_backend`, `enable_mirror` (la entrada auto-sembrada queda atribuida),
  `disable_mirror`. Un nombre ya registrado por otra identidad → `PROJECT_NAME_TAKEN`.
- **Sin descripción ni rutas** (AC-04): los escritores dejan de guardar `description` y rutas
  locales (`SENSITIVE_REGISTRY_FIELDS`); `description` se acepta por compatibilidad y se
  reporta como `ignored`. El auto-registro de la telemetría crea entradas sin dueño, invisibles
  hasta que se reclaman.
- **Purga del registro existente**: `python -m server.registry_hygiene --state-path /data/state
  [--dry-run] --backup-to <fichero.enc> [--claim <developer_id> --all|nombres]` — copia cifrada
  primero (PBKDF2-SHA256 → Fernet, passphrase en `SPECBOX_REGISTRY_BACKUP_PASSPHRASE`), luego
  limpia `registry.json`, `projects.json` y cada `meta.json`. Runbook:
  [doc/runbooks/registry-hygiene.md](../../../doc/runbooks/registry-hygiene.md).
- Tests: `tests/test_registry_scope.py` (una prueba por tool + unidad del scope) y
  `tests/test_registry_hygiene.py`.

### UC-3803 — cada llamada a una tool queda registrada con quién, qué y cuándo

- **Middleware** `server/coordination/access_log.py::ToolAccessLogMiddleware` (registrado en
  `server.py` con `mcp.add_middleware`): por cada `tools/call`, en cualquier transporte, un
  `AccessRecord` con fecha/hora, tool, identidad (`developer_id` o el motivo de no tenerla:
  `anonymous` / `invalid_token` / `unresolved` → etiqueta "anónimo"), resultado
  (`ok` / `error` / `exception`) con `error_code` corto, duración, transporte, cliente MCP, IP,
  `session_id` y **solo los nombres** de los argumentos (`arg_keys`). Nunca el token, ni valores
  de argumentos, ni el payload devuelto, ni mensajes (AC-03). La identidad se resuelve una vez
  por token cada 30 s (caché en memoria por hash, que tampoco se persiste). La escritura es
  fire-and-forget: el log jamás rompe ni retrasa una tool.
- **Almacén append-only** (AC-01): migración `0022_tool_access_log.sql` (+ espejo Supabase
  `20260928000022`): tabla `tool_access_log` con trigger de sentencia que rechaza UPDATE /
  DELETE / TRUNCATE para cualquier rol (42501), privilegios revocados a PUBLIC / anon /
  authenticated y RLS activo sin políticas (PostgREST no la ve; el engine conecta como dueño).
  `PostgresStore` inserta y, si la BD no responde, encola en `STATE_PATH/tool_access_log.spool.jsonl`
  y reproduce en la siguiente escritura correcta. Sin `SPECBOX_NATIVE_DSN` → `JsonlStore`
  (`STATE_PATH/tool_access_log.jsonl`).
- **Consulta reservada al operador** (AC-02): tool `get_tool_access_log(developer_id, date_from,
  date_to, tool, limit, dev_token)` en `server/tools/access_log.py`. Operador = SuperAdmin del
  panel (`panel.profiles.role='superadmin'` enlazado por `developer_id`) o un id listado en
  `SPECBOX_OPERATOR_DEVELOPER_IDS` (override explícito de bootstrap/dev). Cualquier otra
  identidad → `FORBIDDEN` y `entries: []`; sin identidad → `UNAUTHENTICATED`. Filtro
  `developer_id="anónimo"` selecciona las llamadas sin identidad. Runbook:
  [doc/runbooks/tool-access-log.md](../../../doc/runbooks/tool-access-log.md).
- Tests: `tests/test_tool_access_log.py` (middleware, almacenes, tool; los casos Postgres
  —trigger, store, spool/replay, rol de operador— corren cuando `SPECBOX_NATIVE_DSN` apunta a
  una BD de pruebas).

### UC-3804 — las operaciones de borrado de estado exigen identidad de operador

- `reset_all_state(confirm, dev_token)` y `reset_project(project, confirm, dev_token)`
  (`server/tools/state.py`) pasan por `_operator_gate`: identidad resuelta con
  `resolve_caller_scope` + `is_operator` (SuperAdmin del panel o `SPECBOX_OPERATOR_DEVELOPER_IDS`).
  Sin identidad → `UNAUTHENTICATED`; cualquier otra identidad → `FORBIDDEN`; en ambos casos no se
  borra nada. La palabra `confirm='yes'` sigue siendo obligatoria además de la identidad.
- AC-02: cada reinicio ejecutado escribe en el registro de accesos un evento `state_reset` con el
  `developer_id` del operador y el proyecto afectado en `project_id` (`*` en el reinicio global),
  además de la entrada de la llamada que ya anota el middleware (intentos denegados incluidos). El
  spool del registro de accesos no es "estado" y sobrevive al reinicio global.
- Tests: `tests/test_state_reset_operator.py`.

## Leer un proyecto exige ser su miembro (US-83 · UC-8301)

Hasta UC-8301 solo las escrituras native pasaban por el gate de membresía (US-34): una lectura
llevaba a SQL el `board_id` que mandaba el cliente, así que una sesión del proyecto A leía las
historias, criterios, comentarios y épicas de B con solo nombrarlo. Hallado y reproducido el
2026-10-05 al preparar las tools de épicas.

- `NativeBackend._require_read_access(board_id)` = `_require_membership_cached(board_id)`: mismo
  punto de cruce, misma caché de 30 s y misma fila `cross_tenant_denied` en la auditoría del
  proyecto pedido. Lo llaman `get_board_name`, `list_items`, `get_item`, `find_item_by_field`,
  `get_item_children`, `get_uc_acceptance`, `get_acceptance_criteria`, `list_epics`,
  `get_comments`, `get_attachments` y `get_labels` (y los atajos `find_us_items`/`find_uc_items`).
  `get_state_id` y `get_states` devuelven constantes y no consultan la base.
- Cambia UC-502 AC-06: un token revocado ya no lee el board (el transporte ya lo rechazaba
  antes de cualquier tool desde UC-3901).
- Tests: `tests/test_tenant_isolation.py` — `TestReaderInventory` prueba cada lectura desde
  otro proyecto y `test_catalog_covers_every_reader` falla si aparece una lectura nueva sin
  clasificar (como el inventario de mutadores).

## Abrir sesión no hace miembro a nadie (US-83 · UC-8302)

`provision_native_project` (lo que ejecutan `setup_board` y, con él, cada `set_auth_token`
native) solo da rol al crear un proyecto nuevo o al adoptar uno sin miembros. En un proyecto con
miembros exige que quien abre la sesión ya lo sea: si no, `ForbiddenError` (`FORBIDDEN` en
`set_auth_token`) sin escribir nada; si lo es, conserva su rol (un `developer` no sube a
`project_admin`). Los roles de proyecto son `project_admin` y `developer`, los dos que admite
producción desde la migración UC-601 del panel; `member` se rechaza (UC-16505). Es la regla D2 (`native_provision_authority`), que hasta ahora solo aplicaba la
ruta de migración. Tests: `tests/test_native_provision.py::TestSessionNeverJoinsAProject`.

## Un nombre del cliente no sale de su carpeta (US-107 · UC-10701)

Las tools de solo lectura del engine (`read_plan`, `list_designs`, `get_hook_source`, `read_skill`,
`read_agent_prompt`, `get_architecture_doc`, `get_infra_doc`, `get_quality_baseline`,
`get_feature_evidence`, `get_healing_log`, `get_quality_logs`, `get_session_events`) unían el nombre que
manda el cliente a su carpeta con `Path /`. Con un nombre absoluto o con `..` leían cualquier fichero del
contenedor, también sin token en el MCP alojado (auditoría del 2026-10-27, ENG-S-01).

- `server/tools/_safe_paths.py::child_within(base, name)` es la única forma de convertir ese nombre en
  ruta: un solo segmento (sin `/`, `\`, NUL, `.` ni `..`) que, resuelto con sus enlaces, siga dentro de
  la carpeta. Si no, `None`, y la tool responde como a un nombre que no existe.
- `file_within(base, relative)` hace lo mismo con una ruta relativa con `/`, segmento a segmento por
  `child_within`: la usa `read_skill(file="reference/fases.md")` para devolver entera una referencia de la
  skill (US-158 · UC-15808).
- `tests/test_remote_surface_inventory.py::test_every_tool_that_joins_a_parameter_to_a_path_uses_child_within`
  falla si una tool une uno de sus parámetros a una ruta (`base / name` o `base / f"…{name}…"`) sin
  pasar por `child_within`. Las excepciones van en `APPROVED_JOINS` con su motivo.
- Tests: `tests/test_safe_paths.py` (cada tool contra un engine falso con un secreto al lado: rutas
  absolutas, `..`, barra invertida, NUL y un enlace dentro de la carpeta que apunta fuera).

## Cada tool lee del board solo lo que necesita (US-89 · UC-8901)

En el MCP alojado cada fila que lee el backend native cruza el pooler de la base, y eso agotó la
cuota de egress de Supabase (el 92,5 % era el pooler): `get_uc`, `start_uc`, `move_uc` y
`complete_uc` leían el board entero (`list_items`, `SELECT *` de US, UC y AC) para encontrar una
UC, y `list_us`, `list_uc`, `get_sprint_status` y `get_delivery_report` leían además los criterios
de cada UC solo para contarlos.

- Tres métodos de `SpecBackend` con la implementación de siempre por defecto (Trello, Plane y
  FreeForm no cambian), que `NativeBackend` lee acotados y con la misma membresía (UC-8301):
  `list_story_items(board_id, us_id=|uc_id=)` (una historia y sus UC, enteras),
  `list_board_summary(board_id, with_acs=)` (todas las US y UC sin `description` ni las claves
  `comments`/`context`/`attachments` de `meta`; los criterios, solo para contar, sin texto ni
  recibos) y `count_acceptance_criteria(board_id, uc_ids)` (un `GROUP BY`, internos incluidos).
- Las tools de una UC o una historia usan `list_story_items`; las del board entero (`get_board_status`,
  `list_us`, `list_uc`, `find_next_uc`, `get_sprint_status`, `get_delivery_report` y las de épicas),
  `list_board_summary`; los recuentos, `count_acceptance_criteria`. `list_items` sigue igual.
- Sobre el board del manager: `get_uc` pasa de 1.866 KB a 19 KB y las del board entero, de
  1,9–3,7 MB a 137–175 KB. `scripts/measure-board-reads.sql` lo mide en la base, sin sacar filas.
- Tests: `tests/test_board_reads_scoped.py` (PG-gated) registra cada sentencia SQL y falla si una
  tool de una UC lee el board o algo de otra historia, y compara cada respuesta con la de leer el
  board entero; las tres lecturas entran en el inventario de `tests/test_tenant_isolation.py`.

### La extensión pregunta quién eres cada 30 minutos, no cada minuto (UC-8903)

- `vscode-extension/src/identity-schedule.ts` (`IdentityRefresher`, puro, reloj inyectable):
  consulta `/api/whoami` al activarse, al iniciar o cerrar sesión y al renovar el token
  (`refreshNow`), al recuperar el foco si han pasado 5 minutos (`onFocus`) y, en segundo plano,
  30 minutos después de la última consulta. Antes era un `setInterval` de 60 s por ventana: con
  ocho ventanas abiertas, unas 480 consultas por hora también de madrugada, y cada una costaba
  cuatro peticiones a Supabase (el cloud las bajó a una en UC-8902).
- Un token revocado o caducado se ve en la barra como mucho 30 minutos después, o al recuperar el foco.
- Tests: `vscode-extension/tests/identity-schedule.test.mjs` (16 consultas en 8 horas sin foco).

## Nadie llama al MCP alojado más que una persona trabajando (US-114)

El 2026-11-07 Supabase restringió la organización por egress (13,6 de 5 GB, el 99 % del Shared
Pooler). Un cliente MCP de otro tenant había consultado el MCP alojado cada ~3 minutos durante
5 días: ~54.500 llamadas, 36.582 de `get_uc`. En los 30 días anteriores ninguna otra identidad pasó
de 34 llamadas por minuto, 218 por hora ni 1.100 al día (ventanas deslizantes sobre `tool_access_log`).

- **UC-11401 — límite por identidad.** `server/coordination/rate_limit.py`: `RateLimitMiddleware`,
  registrado justo después de `ToolAccessLogMiddleware`, cuenta ventanas deslizantes por
  `developer_id` (el que resuelve el registro de accesos; sin identidad, por sesión MCP o dirección).
  Por defecto 1.200 por hora y 5.000 al día. Pasarse de una responde `RATE_LIMITED` con
  `retry_after_s` y la tool no se ejecuta; las llamadas rechazadas no cuentan. El minuto no está
  aquí: lo pone ya el `AbuseGuardMiddleware` de UC-3903 (429 por encima de 60 llamadas a tools por
  minuto, `SPECBOX_RATE_LIMIT_PER_MINUTE`), y el sondeo, a ~12 por minuto, nunca lo tocó.
  Solo con transporte remoto. `SPECBOX_RATE_LIMITS` (en Coolify, aplicación `mcp-specbox-engine`) cambia los límites sin publicar,
  p. ej. `"600/h,3000/d"`, y `"off"` los quita; un valor mal escrito deja los de por defecto.
  El rechazo queda en `tool_access_log` con `error_code = RATE_LIMITED` también en las tools que
  devuelven una lista: el código viaja en el `meta` del resultado (`RESULT_CODE_META_KEY`), que
  `classify_result` lee sin mirar el texto. Tests: `tests/test_rate_limit.py`.
- **UC-17702 — los hooks, con su propio cupo.** Lo que llaman los hooks es automático: los latidos, la regla de parada y una
  sesión que espera a la persona, que mira el tablero cada 20 a 45 segundos (hasta 1.920 veces al día). En diciembre de 2026
  eran el 68 % de las llamadas de la identidad con más uso, y un día agotaron el cupo de las sesiones que trabajaban. Desde la
  6.64.0 cuentan aparte: 3.000 por hora y 40.000 al día, que se cambian con `SPECBOX_HOOK_RATE_LIMITS` (el mismo formato). Se
  reconocen por el nombre de cliente que manda `lib/mcp-client.mjs` (`specbox-heartbeat`) y por la tool: ese segundo cupo solo
  cuenta las que llaman los hooks (`HOOK_TOOLS`), así que copiar el nombre no da más llamadas a ninguna otra. Un hook que
  empieza a llamar a una tool la añade a la lista; lo comprueba `tests/test_us_177_riesgo.py`. El minuto de UC-3903 sigue siendo
  uno para todo.
- **UC-11402 — `get_uc` sin las UC hermanas.** `list_story_items(..., with_siblings=False)` lee la
  UC entera y su historia sin descripción ni meta larga; los demás backends lo ignoran. En el board
  del manager, `get_uc` de una UC de la US-89 pasa de 19–20 KB a 3–4 KB. Tests:
  `test_uc11402_ac01_get_uc_reads_one_uc_and_its_story` en `tests/test_board_reads_scoped.py`.

## El esquema del board solo es legible por quien tiene permiso (US-40)

US-40 (board del orquestador `EmbedBuild/specbox-manager`, satélite engine) versiona y completa
el hotfix aplicado en producción el 2026-09-28 (`hotfix_p0_*`): hasta entonces las seis vistas del
board se evaluaban con los privilegios de su dueño y conservaban el SELECT que Supabase regala a
`anon`/`authenticated`, así que la clave pública del proyecto podía leer el board de todos los
tenants por PostgREST.

### UC-4001 — las vistas y funciones del board respetan la seguridad por filas

- Migración `0023_board_views_security_invoker.sql` (+ espejo Supabase `20260928000023`):
  `security_invoker = on` en `project_kpis`, `v_uc_lifecycle`, `v_lifecycle_kpis`,
  `v_us_progress`, `v_weekly_throughput` y `v_active_time_estimate`; `REVOKE ALL` a PUBLIC /
  `anon` / `authenticated`; `service_role` conserva SELECT (la API cloud lee `project_kpis`).
- Funciones de indicadores y ciclo de vida (`fn_lifecycle_kpis`, `fn_backfill_lifecycle`,
  `fn_recompute_lifecycle_columns`) y los triggers `uc_lifecycle_columns`, `uc_record_transition`
  y `tool_access_log_append_only`: `search_path = public, pg_temp` fijado y EXECUTE retirado a
  PUBLIC / `anon` / `authenticated`; las tres `fn_*` quedan para `service_role` (y
  `fn_lifecycle_kpis` para `specbox_analytics_ro`, como en 0014). Un trigger se ejecuta aunque
  quien escribe no tenga EXECUTE sobre su función (Postgres lo comprueba solo al crearlo).
- `specbox_analytics_ro` conserva sus grants sobre las vistas, pero con `security_invoker` ya no
  hereda los privilegios del dueño: un usuario LOGIN colgado de ese rol no lee nada hasta que se le
  concedan las tablas base y la RLS lo permita. Hoy no existe ninguno.
- **Regla para migraciones futuras**: `CREATE OR REPLACE VIEW` borra las opciones de la vista y
  `CREATE OR REPLACE FUNCTION` borra sus `SET` (verificado en Postgres 16). Quien redefina una de
  estas vistas o funciones debe repetir `WITH (security_invoker = on)` / `SET search_path`.
- Tests: `tests/test_db_surface_views.py` (PG-gated): recrea los privilegios por defecto de
  Supabase sobre estos objetos, reaplica las migraciones y comprueba que toda vista de `public`
  corre con los derechos de quien consulta, que leerla o llamar a las funciones como `anon` o
  `authenticated` es un error de permisos, que los roles del servidor conservan su acceso y que
  los triggers de lifecycle siguen registrando transiciones sin EXECUTE.

### UC-4002 — los roles públicos pierden los permisos de escritura por defecto

- Migración `0024_public_roles_without_writes.sql` (+ espejo `20260928000024`). Los privilegios por
  defecto de Supabase dan a `anon`/`authenticated` todo (`arwdDxtm`) en cada tabla nueva de
  `public`; solo la RLS los frenaba, y en cinco tablas sensibles (`audit_log`, `github_identities`,
  `mcp_tokens`, `organizations`, `organization_members`) la denegación era **permisiva**.
- Las 15 tablas del board: ningún privilegio para PUBLIC/`anon`/`authenticated`, RLS activa y una
  política `specbox_deny_anon_<tabla>` **RESTRICTIVE** `FOR ALL TO anon, authenticated USING (false)
  WITH CHECK (false)` (el nombre que ya usa producción; se reemplaza la permisiva). Nada legítimo
  lee el board con la clave pública: el engine es el dueño, la API cloud usa `service_role` y el
  portal su puerta de lectura `SECURITY DEFINER`.
- El resto de tablas de `public` (inventario y eventos del site): conservan SELECT (lo gobierna su
  RLS) y pierden toda escritura; el site escribe por la RPC `ingest_site_event` (`SECURITY
  DEFINER`) y el publicador con `service_role`. Secuencias de `public`: nada para los roles públicos.
- Privilegios por defecto del rol que ejecuta las migraciones (`postgres` en Supabase): las tablas
  nuevas nacen con solo SELECT para `anon`/`authenticated` y las secuencias sin nada.
- Tests: `tests/test_db_surface_tables.py` (PG-gated): recrea los privilegios por defecto de
  Supabase, reaplica las migraciones y comprueba que ningún rol público puede escribir en ninguna
  tabla de `public`, que las del board no les conceden nada, que escribir como ellos es `42501`,
  que una tabla nueva nace de solo lectura, que toda tabla del board tiene RLS y denegación
  restrictiva, y que una política permisiva `USING (true)` más SELECT devuelto no abre ninguna
  tabla sensible.
- Efecto conocido en el panel: su suscripción Realtime a `mcp_tokens` (aviso de token revocado)
  ya no recibía filas antes de este cambio, porque la denegación cubría también a `authenticated`.
  Ese aviso necesita un canal broadcast (como el de proyecto), no `postgres_changes`.

### UC-4003 — la superficie expuesta de la base de datos se vigila en integración continua

- `server/db/surface_check.py` (`python -m server.db.surface_check [--dsn] [--schemas] [--allowlist]`):
  falla con `view_bypasses_rls`, `table_without_rls`, `function_executable_by_anon` (sin triggers
  ni funciones de extensiones) o `table_writable_by_public_role` (solo en `public`) salvo que
  `server/db/surface_allowlist.yaml` lo apruebe con un motivo; una entrada sin motivo hace fallar
  la comprobación. Salida 0/1/2; el DSN nunca se imprime.
- Lista aprobada (5): `public.ingest_site_event` (ingesta del site y de la extensión), vistas
  `public.site_activity`, `public.site_showcase` y `public.site_stats` (solo recuentos y lo que
  el site enseña) y `business.project_specs`
  (puerta de lectura del portal, filtra por `business.is_project_member`). Las entradas que no
  encuentran nada se informan como `unused` sin fallar.
- CI: `.github/workflows/db-surface-check.yml` (y el bloque `migraciones` del CI local) monta
  la imagen de la base de producción, que trae los roles y los privilegios por defecto de Supabase, aplica las migraciones y ejecuta la comprobación y
  `tests/test_db_surface_*.py`. Con las migraciones hasta la 0022 falla con 36 hallazgos (las 6
  vistas, 13 tablas sin RLS, 3 funciones, 14 tablas escribibles); con la 0023 y la 0024, limpia.
- Producción se comprueba desde dentro del contenedor del MCP (el DSN no sale del servidor) con
  `--schemas public,panel,business`. Runbook: [doc/runbooks/db-surface.md](../../../doc/runbooks/db-surface.md).
- Tests: `tests/test_db_surface_check.py` (lista, reparto hallazgo/aprobado/sin uso, CLI y los
  cuatro tipos de hallazgo contra Postgres).

## Nadie habla con el MCP remoto sin identificarse (US-39)

### UC-3901 — el servidor remoto exige un token válido en cada conexión

- `server/coordination/transport_auth.py::TransportAuthMiddleware` (ASGI puro, montado por
  `server.main()` en `streamable-http` y `sse`, no en stdio) lee `Authorization: Bearer` en **cada**
  petición HTTP salvo `/health`, antes de que el MCP la vea (inicialización incluida):
  token presente e inválido / caducado / revocado → `401 invalid_token` en cualquier modo; identidad
  caída → `503 auth_unavailable`; token válido → `TransportIdentity` en `scope["state"]`.
  Resolución token→developer cacheada 30 s por SHA-256 (el token nunca se registra).
- Conexión **sin** token según `SPECBOX_TRANSPORT_AUTH`: `off` (por defecto — desplegar no cambia
  nada), `grace` (hasta `SPECBOX_TRANSPORT_AUTH_GRACE_UNTIL`, con aviso en cada respuesta de tool
  vía `TransportNoticeMiddleware`; desde esa fecha, `401 token_required` con el mismo mensaje) y
  `enforce`. Configuración mala → falla cerrada (`enforce`). Mensajes ES/EN por `Accept-Language`.
  Activar la gracia es decisión del operador: runbook [doc/runbooks/transport-auth.md](../../../doc/runbooks/transport-auth.md).
- Identidad de la conexión en las tools (AC-02), siempre detrás del token explícito y del de la
  sesión native: `transport_token(ctx)` / `transport_identity(ctx)` alimentan
  `identity_for_log` (el registro de accesos atribuye la llamada), `resolve_caller_scope` (UC-3802)
  y `set_auth_token(backend_type="native", token="")`. La especificación MCP exige el token en cada
  petición HTTP; lo que no se repite es pasarlo a las tools.
- AC-04: `FastMCP(version=_ENGINE_VERSION)` — el handshake anuncia `ENGINE_VERSION.yaml`, y
  `tests/test_engine_version_contract.py` falla si difiere de la última entrada de `CHANGELOG.md`.
- Tests: `tests/test_transport_auth.py` (política, parseo, middleware y un servidor FastMCP real por
  HTTP: `initialize` rechazado sin token o con token falso, identidad y atribución durante la sesión,
  aviso de gracia en la respuesta) y `tests/test_engine_version_contract.py`.

### UC-3903 — el servidor no corre con privilegios y limita el abuso

- **Sin root** (AC-01): la imagen crea el usuario `specbox` (uid 10001, home `/home/specbox`);
  `docker-entrypoint.sh` arranca como root solo para hacer `chown -R` del volumen de estado (lo
  escribieron contenedores anteriores como root), exporta `HOME` y cede privilegios con `setpriv`
  antes de ejecutar el servidor: PID 1 es `python -m server` como `specbox`. `/app` sigue siendo de
  root y de solo lectura. `docker exec` sigue entrando como root (operaciones de mantenimiento).
  Prueba del despliegue: `scripts/verify-nonroot.sh <contenedor>` (falla si PID 1 es root o no puede
  escribir su estado) y el workflow `.github/workflows/container-nonroot.yml`, que construye la
  imagen y la arranca sobre un volumen de estado propiedad de root, como el de producción.
- **Límites** (AC-02): `server/coordination/abuse_guard.py::AbuseGuardMiddleware`, justo detrás de
  la autenticación de transporte. Cuerpo > `SPECBOX_MAX_REQUEST_BYTES` (2 MB) → `413
  request_too_large` (por `Content-Length` o contando los bytes); más de
  `SPECBOX_RATE_LIMIT_PER_MINUTE` (60) `tools/call` en un minuto deslizante desde la misma identidad
  → `429 rate_limited` + `Retry-After`. Identidad = developer del transporte o, sin token, la IP del
  cliente que añade el proxy (el último elemento de `X-Forwarded-For`, que el cliente no puede
  falsificar). Cada identidad tiene su cupo; los mensajes del protocolo no gastan cupo; `/health`,
  GET y preflights no se limitan. Cupos en memoria (un proceso).
- Tests: `tests/test_abuse_guard.py`.

### UC-3904 (base de datos e identidad) — un token por dispositivo, con caducidad

- Migración `0025_device_tokens.sql` (+ espejo `20260929000025`), aditiva: `mcp_tokens` gana
  `expires_at`, `device_id` (SHA-256 que calcula el cliente con el id de máquina y el cliente; el
  servidor nunca ve el id de máquina), `device_name`, `client`, `issued_via`
  (`vscode|cli|manual|panel`) y `revoked_reason` (lista cerrada: `replaced`, `renewed`, `user`,
  `org_admin`, `superadmin`, `banned`, `idle`, `logout`); versiona también `name`, que solo existía
  en producción. Índice único parcial: como mucho un token activo por (developer, dispositivo),
  escriba quien escriba.
- `public.issue_device_token(...)`: emite un token de dispositivo en una transacción. Revoca el token
  activo del dispositivo (`replaced`) o el que se renueva (`renewed`, que debe seguir válido:
  `TOKEN_NOT_RENEWABLE`/28000 si no) e inserta el nuevo con caducidad (90 días por defecto, 1–365).
  Adopta un token antiguo sin dispositivo cuando se renueva con los datos del dispositivo.
  `SECURITY INVOKER` con `search_path` fijado; `EXECUTE` solo para `service_role` (la API del panel).
- `identity.resolve_developer`: un token caducado no autentica (UC-3902 AC-01), y la misma sentencia
  anota el uso real en `last_used_at` como mucho una vez por hora. Hasta ahora solo lo escribía
  `/api/whoami` del panel, así que las fechas anteriores no reflejan el uso del MCP.
- Orden de despliegue: la migración se aplica en producción **antes** de fusionar (el resolver
  consulta `expires_at`).
- Tests: `tests/test_device_tokens.py` (PG-gated). Plan completo de clientes (panel, CLI `specbox`,
  extensión): `doc/plans/US-39-conexion-dispositivos_plan.md` del orquestador.

### UC-3904 / UC-3901 AC-03 (clientes) — `specbox login` y la extensión envían el token solos

- **`packages/specbox-cli`** (npm `specbox`, Node ≥ 18.17, sin dependencias):
  - `specbox login`: código de un solo uso del panel (`/api/device/code` → la persona confirma en
    `/device` con GitHub → `/api/device/token`). El token va al almacén seguro (`lib/store.mjs`:
    Llavero por stdin con `security -i`, Secret Service, DPAPI; fichero 0600 como último recurso)
    y nunca se imprime.
  - `lib/install.mjs` copia el ayudante `lib/mcp-headers.mjs` (y los módulos que importa) a
    `~/.specbox/bin`. `lib/claude.mjs` configura Claude Code con
    `claude mcp add-json SpecBox-MCP {type:http,url,headersHelper} --scope user` (nunca edita
    `~/.claude.json` a mano) y añade el ayudante a las entradas locales que apuntan al mismo servidor.
  - El ayudante imprime `{"Authorization": "Bearer …"}` para la URL de
    `CLAUDE_CODE_MCP_SERVER_URL`; desde 14 días antes de caducar renueva (`/api/devices/renew`) con
    cerrojo en `~/.specbox/renew.lock` y relee tras 409; sin credencial imprime `{}`.
  - `device_id` = sha256(id de máquina : cliente), el mismo para la extensión y la CLI: un ordenador,
    un dispositivo, un token.
  - Órdenes internas para la extensión (`lib/internal.mjs`, JSON por stdin/stdout): `_device`,
    `_status`, `_connect`, `_configure`, `_adopt` (`/api/devices/adopt`, NO revoca el token anterior),
    `_renew`, `_disconnect`.
  - Tests: `packages/specbox-cli/test/*.test.mjs`; workflow `specbox-cli.yml` (macOS, Linux, Windows ×
    Node 18/22). Publicación en npm: automática con cada etiqueta `vX.Y.Z`
    (`publish-specbox-cli.yml`, trusted publishing sin token). `scripts/npm-publish-and-wait.sh`
    espera hasta 45 min a que npm sirva la versión (un `E409 previously staged` cuenta como
    aceptada) y, pasado el plazo, dice cómo relanzar (UC-5902). Runbook:
    `doc/runbooks/npm-trusted-publishing.md`.
- **Extensión de VSCode**: `copy-cli.mjs` empaqueta `packages/specbox-cli` en `specbox-cli/` al
  compilar (generado, en `.gitignore`); `src/specbox-cli.ts` lo ejecuta con el Node del sistema.
  - Iniciar sesión añade el dispositivo a `/vscode/issue-token` y llama a `_connect`.
  - Al arrancar, `device-connection.ts` adopta el token de versiones anteriores, renueva y restaura
    el ayudante; `mcp.ts` retira la entrada muerta `SpecBox-MCP` de `~/.claude/settings.local.json`
    (con copia `.bak-uc3904-*`). El lanzador `bin/mcp-launcher.mjs` desaparece.
  - La barra de estado enseña cuenta, dispositivo y caducidad; un 401 de `/api/whoami` (tras mirar
    si el ayudante ya renovó) avisa de que la conexión terminó y de las dos formas de reconectar.
  - Tests: `vscode-extension/tests/device-connection.test.mjs` y `mcp.test.mjs`.
- `transport_auth`: los rechazos enlazan `https://cloud.specbox.build/como-se-conecta` (ES) o
  `/how-to-connect` (EN) según `Accept-Language`.

## El estado de un proyecto solo lo toca quien lo ve (US-86 · UC-8603)

Las tools que convierten `project` en `STATE_PATH/projects/<project>` (telemetría `report_*` y
`report_heartbeat`, `get_project_activity`, `get_project_timeline`, `attach_audit_evidence`,
`get_last_audit`, `upload_design_md_to_stitch`) no preguntaban quién llamaba ni validaban el nombre.

- `server/coordination/project_state_scope.py::project_state_dir(state_path, project)` es la única
  forma de construir la carpeta de un proyecto: acepta un nombre (con espacios) o un `owner/repo` y
  rechaza vacío, absoluto, `\`, segmentos `.`/`..` o más de una `/` (`InvalidProjectNameError`,
  `INVALID_PROJECT_NAME`). La usan `state.py`, `onboarding.py`, la persistencia de auditoría y el
  registro de uso de Stitch.
- `ProjectStateScopeMiddleware` (registrado en `server.py`): para `PROJECT_NAME_TOOLS` responde
  `INVALID_PROJECT_NAME` sin llamar a la tool; en transporte remoto, para `STATE_PROJECT_TOOLS`,
  resuelve a quien llama y solo deja pasar si el proyecto está registrado y lo ve (`can_see`). Si
  no, `UNAUTHENTICATED` o `PROJECT_NOT_VISIBLE` con `available` = solo lo propio, y en remoto ya no
  se registra un proyecto solo por mandarle telemetría. En `stdio`, igual que antes.
- `stitch_usage.jsonl` solo se escribe con servidor local.
- Tests: `tests/test_project_state_scope.py`.

## En remoto ninguna tool toca una ruta del cliente (US-86 · UC-8604)

Unas treinta tools reciben una ruta que vive en la máquina del cliente (`project_path`,
`project_root`, `target_path`, `design_md_path`, `orchestrator_path`) y la resolvían en el disco
del servidor: con el MCP remoto leían o escribían el `/app` del engine (valor por defecto `"."`)
o cualquier carpeta escribible.

- `server/coordination/client_paths.py::ClientPathGuardMiddleware` (en `server.py`): en transporte
  remoto, las tools de `CLIENT_PATH_TOOLS` responden antes de resolver la ruta.
  `APP_DOCS_CONTENT_REQUIRED` para documentos canónicos, cola, decisiones canónicas, autopilot,
  deriva, descubrimiento del backend, migración v5.29 y estado de implementación;
  `CLIENT_CONTENT_REQUIRED` para la paleta de `validate_stitch_prompt` (`project_root`) y
  `sync_multirepo_state`;
  `REMOTE_PATH_REJECTED` para el registro de DESIGN.md (`upload_design_md_to_stitch`) y
  `migrate_to_freeform_tool`. Si la llamada trae su parámetro de contenido (`content_params` de la
  regla), pasa. Una regla `optional` solo rechaza si la ruta llega. En `stdio`, igual que antes.
- `server/coordination/tool_envelope.py::envelope_result`: el sobre respeta el esquema de salida
  de la tool (lo envuelve en `result` o lo manda como resultado de error si la tool devuelve una
  lista). Lo usan este middleware y el de UC-8603.
- `server/migration/transactional_switch.py`: en remoto, `apply_switch_transactional` y
  `apply_mirror_transactional` escriben solo el registro (ni leen ni escriben `app_spec.md` ni
  `settings.local.json`) y devuelven `client_writes` (`settings` con `set`/`unset` y el cuerpo
  renderizado de la zona `tracking_backend`); `switch_backend`, `enable_mirror`,
  `disable_mirror` y `switch_project_backend` (`switch_result`) lo pasan al cliente. La skill
  `/switch-backend` lo aplica en el repo.
- **Modo contenido** (`server/app_docs/workspace.py`): las 18 tools de `app_docs` y de estado de
  implementación aceptan `files_content` (`{ruta relativa: texto}`) y ejecutan su código de siempre
  sobre un `MemoryWorkspace` (un árbol en memoria con la parte de `pathlib` que usan; `as_path`
  en los puntos de entrada). La respuesta añade `files_changed` (contenido completo),
  `files_deleted`, `files_appended` (líneas de los `.jsonl`, para añadirlas sin pisar el historial)
  y `files_requested` (lo que la tool buscó y no llegó). `VirtualPath` no tiene `__fspath__`: lo que
  intentara llegar al disco falla. `validate_stitch_prompt` acepta `design_md_content` y
  `sync_multirepo_state` `settings_content`.
- **`get_board_diff`** (UC-8905) no recibía ninguna ruta y aun así abría
  `.quality/board_snapshots/{board_id}/{snapshot}.json` relativo al directorio del servidor. Ahora
  compara las dos instantáneas que manda el cliente (`from_content`, `to_content`); sin ellas, en
  remoto responde `CLIENT_CONTENT_REQUIRED`, y con el MCP local rechaza (`VALIDATION_FAILED`) un
  `board_id` o un nombre de instantánea que salga de esa carpeta. Ya no compara milestones. El
  inventario de UC-8606 falla también si una tool lee relativo al directorio de trabajo del
  servidor (un `Path("…")` relativo, `Path.cwd()`, `os.getcwd()` o una constante `Path` relativa de
  su módulo) sin estar en la guarda.
- Tests: `tests/test_client_path_guard.py` (inventario sobre las tools registradas, rechazo sin
  tocar disco con `write_text`/`mkdir`/`read_text`/`open`/`exists` instrumentados, `"."` por
  defecto, ruta opcional, cambio de backend y espejo en remoto, `stdio` sin cambios) y
  `tests/test_content_mode.py` (cada tool en modo contenido, en remoto y con la trampa de disco
  armada, da la misma respuesta y los mismos ficheros que con ruta en local).

## Los tokens sin uso caducan solos y cinco dispositivos por persona (v6.14.2)

- **UC-3902 AC-03 (US-39) — revocación por inactividad.** Migración `0027_token_policy.sql`:
  `public.revoke_idle_mcp_tokens(p_idle_days = 60, p_floor = 2026-09-29)` revoca con
  `revoked_reason = 'idle'` los tokens activos y no caducados sin uso real en 60 días, con una
  fila de `audit_log` por token. El reloj nunca empieza antes del 2026-09-29 (cuando el engine
  empezó a anotar `last_used_at`): el primer token puede caer el 2026-11-28. En Supabase el job
  de pg_cron `revoke-idle-mcp-tokens` la ejecuta a las 03:17 UTC; sin pg_cron solo existe la
  función. Runbook: [doc/runbooks/transport-auth.md](../../../doc/runbooks/transport-auth.md).
- **UC-3902 AC-04 (US-39) — cinco dispositivos.** `public.issue_device_token` rechaza el sexto
  dispositivo nuevo con `DEVICE_LIMIT` (SQLSTATE 53400) y deshace lo revocado; entrar de nuevo,
  renovar o reemplazar en uno conocido nunca tropieza; los tokens sin dispositivo y los caducados
  no ocupan plaza. El panel (specbox_cloud v0.6.4) responde `409 device_limit` con la lista;
  `specbox login` y la extensión («Gestionar dispositivos») explican el caso.
  Tests: `tests/test_token_policy.py` (PG-gated).
- **UC-3901 AC-03 — la conexión del ordenador va primero.** `runStartupTasks` ejecuta
  `ensureDeviceConnection` (adopción, renovación, limpieza de la entrada legacy) antes del health
  check, el updater y las puertas de arranque que pueden esperar un clic.

## Proyectos sin organización (US-60 · UC-6001, v6.17.1)

«Organización» es un concepto del panel, no del engine (migración 0020): los proyectos del
engine son multi-tenant solo por `project_id`. `provision_native_project` (y `setup_board`)
coloca un proyecto en una organización cuando hay alguna que asignar — la que se pasa en
`organization_id`, la que ya tiene el proyecto o una del developer — y, si no hay ninguna
(un engine sin panel, cuyos developers no pertenecen a ninguna), lo crea con
`organization_id` NULL y deja el aviso `native_project_without_organization` en el log.

- Todas las tools del engine funcionan igual sobre un proyecto sin organización.
- En el panel, un proyecto sin organización no lo ve ningún tenant (los filtros de UC-1304
  van por organización) hasta que el SuperAdmin se la asigna.
- Re-aprovisionar un proyecto nunca le cambia ni le quita la organización: el `ON CONFLICT`
  no toca `organization_id`.
- Tests: `tests/test_native_provision.py` y `tests/test_native_orphan_provision.py`.

## El servidor alojado vive en mcp.specbox.build (US-51 · UC-5101/5102)

El MCP alojado responde en **`https://mcp.specbox.build/mcp`** y en su nombre anterior,
`mcp-specbox-engine.jpsdeveloper.com`: los dos son la misma aplicación de Coolify
(`mcp-specbox-engine` en `https://coolify.embed.build`, desde el 2026-11-08; antes EasyPanel) y el
antiguo no tiene fecha de retirada. Se despliega sola al fusionar en `main` (GitHub App de Coolify). `scripts/check-mcp-hosts.mjs` compara los dos (versión, token
inválido, sin token y, con `--with-device-token`, sesión con token); corre cada lunes sin
token (`mcp-hosts.yml`) y con token en el Paso 6.7 de `/release`.

Los clientes se mudan solos:

- La CLI (`packages/specbox-cli/lib/config.mjs`) y la extensión (`vscode-extension/src/mcp.ts`)
  usan el nombre nuevo por defecto; el anterior está en `LEGACY_MCP_URLS` /
  `LEGACY_REMOTE_MCP_URLS`.
- **Una sola credencial para los dos nombres:** `accountFor()` traduce el nombre anterior al
  nuevo, y el almacén (`withLegacyAccounts`) copia a la clave nueva la credencial que una
  versión anterior guardó con la antigua la primera vez que la lee. `specbox logout` borra las
  dos.
- **Entradas de Claude Code:** `claudeUsesHelper()` devuelve `false` si `SpecBox-MCP` apunta al
  nombre anterior, así que la extensión actualizada llama a `_configure`. Este reescribe al
  nombre nuevo la entrada de usuario y las locales de cada proyecto, y antes guarda las entradas
  tal como estaban en `~/.specbox/backups/claude-mcp-<fecha>.json` (sin el valor de ningún
  `Authorization`).
- Una instalación sin actualizar sigue funcionando con el nombre anterior.
- Tests: `packages/specbox-cli/test/mudanza.test.mjs` y `vscode-extension/tests/mcp.test.mjs`.

## Native Default OAuth (v6.3.0)

US-VSCODE-GITHUB-OAUTH añade onboarding first-class para el Native backend
desde la extensión VSCode (publicada en v6.2.0) **y promueve `native` a
backend por defecto en `onboard_project()`** (antes era `freeform` desde
v5.29.0). FreeForm sigue first-class para uso solo / air-gapped y los
proyectos legacy no se migran — `detect_backend()` runtime conserva
`freeform` como fallback final.

El flow es:

1. Extensión arranca un servidor HTTP one-shot en `127.0.0.1` (puerto
   random). Abre el browser contra `https://cloud.specbox.build/vscode/issue-token`
   con `?return_to=<loopback>&state=<csrf>`.
2. La nube (US-09 de `EmbedBuild/specbox_cloud`) hace el OAuth de GitHub,
   provisiona un `mcp_token` en Supabase, y redirige al loopback con
   `?mcp_token=<64-hex>&state=<csrf>`.
3. La extensión valida (origin allow-list + state + regex), guarda el
   token en VSCode SecretStorage (Keychain/Credential Manager/libsecret),
   actualiza el config del MCP server local, y dispara `claude.mcpRestart`.

**FreeForm sigue first-class** — el onboarding muestra dos opciones de
igual peso ("Sign in with GitHub" / "Continue in local mode (FreeForm)"). La
decisión persiste en `workspaceState`. Cerrar la X no es una decisión.

**Server-side UNAUTHENTICATED graceful** (UC-648): las 4 tools nativas
(`whoami`, `reserve_uc`, `release_uc`, `register_native_branch`) retornan
payload uniforme `{status, code, message, docs_url, locale}` con
`Accept-Language` respetado (EN default, ES fallback). Revoke visible en
≤30s (cache TTL del server) + 60s (sidebar polling) = ≤90s total.

Componentes nuevos:

| Archivo | Rol |
|---|---|
| `vscode-extension/src/oauth.ts` | Loopback HTTP server + cloud URL builder |
| `vscode-extension/src/secret-storage.ts` | SecretStorage wrapper |
| `vscode-extension/src/auth.ts` | signIn / signOut / onboarding gate |
| `server/coordination/i18n_messages.py` | Dict EN/ES + `Accept-Language` parser |
| `tests/test_native_unauthenticated.py` | 26 casos verde para AC-01..AC-05 de UC-648 |
| `vscode-extension/tests/oauth.test.mjs` | 10 unit tests del loopback (zero-deps `node:test`) |
| `vscode-extension/tests/oauth-integration.test.mjs` | 3 integration tests del round-trip mock-cloud ↔ loopback |
| `.github/workflows/oauth-e2e.yml` | CI gate que corre compile + lint i18n + suite OAuth en PRs |
| `doc/decisions/native_default_oauth.md` | ADR del cambio + rollback plan |
| `doc/runbooks/freeform-only-mode.md` | Runbook para usuarios que prefieren FreeForm |
| `doc/runbooks/github-oauth-troubleshooting.md` | Errores comunes y recovery |

Cross-repo: la mitad del cloud es `EmbedBuild/specbox_cloud` US-09 (mergeada
en PR #47, 2026-05-27). El contrato (URL + shape del callback +
`clear_token` con prefijo `spbx_`) está documentado en
`doc/decisions/native_default_oauth.md` sección "Contract surface".

**Default canónico del onboarding**:

| Período | `onboard_project()` sin `backend_type` | Justificación |
|---|---|---|
| pre-v5.29.0 | "trello" si `trello_board_name`, error si no | Solo Trello era first-class |
| v5.29.0..v6.2.x | "trello" si `trello_board_name`, else **"freeform"** | FreeForm pasa a first-class — discovery prioritizado |
| **v6.3.0+** | "trello" si `trello_board_name`, else **"native"** | Native OAuth disponible — multi-developer y compartido por defecto |

El cambio se materializa en `server/tools/onboarding.py::DEFAULT_BACKEND_TYPE`
(constante module-level) + `resolve_default_backend_type()` (helper puro,
testeable). El `detect_backend()` runtime conserva su fallback en
`freeform` para no romper proyectos legacy.

## MCP Path Contract (v6.0.1)

v6.0.1 es un hotfix arquitectural que migra **17 tools cat A** en `server/tools/` a un patrón de **content-passing universal**: ninguna tool registrada con `@mcp.tool` resuelve `Path(project_path).resolve()` para acceder al filesystem del cliente. El cliente lee los archivos localmente con `Read`, pasa el contenido como string, y escribe lo que la tool devuelva.

### Motivación

En MCP remoto (`SPECBOX_ENGINE_MCP_URL=...`), `Path(project_path).resolve()` resolvía contra el filesystem del VPS, no del cliente. Las 17 tools cat A devolvían datos falsos sin error visible.

### Tools migradas

| Módulo | Tools |
|--------|-------|
| `discovery.py` | `start_discovery`, `validate_discovery_completeness`, `detect_v60_migration_case` |
| `app_docs.py` | `read_app_docs_tool`, `get_inheritable_values_tool` |
| `onboarding.py` | `detect_project_stack`, `get_onboarding_status`, `get_visual_gap_report` |
| `acceptance.py` | `run_acceptance_check`, `get_acceptance_report`, `get_e2e_gap_report` |
| `audit.py` | `check_audit_tools_status`, `submit_quality_audit` (nueva), `run_quality_audit` (deprecada) |
| `hints.py` | `get_skill_hint`, `record_skill_hint` |
| `skill_registry.py` | `list_skills_v2`, `discover_skills`, `validate_skill_manifest` |
| `telemetry.py` | `get_context_budget` |
| `benchmark.py` | `generate_benchmark_snapshot` (devuelve content + suggested_relpath) |
| `evidence_regen.py` | `regenerate_evidence` (devuelve plan + report_content) |

### Helper cliente

`.claude/hooks/lib/mcp-client-io.mjs` expone tres helpers para skills/hooks Node.js:

- `resolveProjectRoot()` — absolute path al git toplevel del CWD.
- `readContentBundle(paths)` — `{relpath: string | null}` map.
- `writeContentBundle(bundle)` — escribe todo no-null, devuelve `{written, skipped}`.

Path-traversal guard + rechazo de paths absolutos built-in. 15 casos en `mcp-client-io.test.mjs` con `node:test` (zero-deps).

### Skills actualizadas

`/discovery`, `/prd`, `/plan`, `/visual-setup`, `/app-sync`, `/audit`, `/acceptance-check` actualizadas para reflejar el nuevo contrato.

### Helpers Path-based preservados

`read_app_docs(project_path)`, `get_inheritable_values(project_path)`, `run_acceptance_check_impl`, `get_acceptance_report_impl`, `_detect_v60_case(project_path)`, `_app_market_is_pristine_or_missing(project_path)` siguen disponibles para callers in-process (otros módulos Python del propio MCP, no consumibles desde la API `@mcp.tool`).

### Excepción: audit analyzers

Los 8 analizadores SQuaRE de `server/audit/analyzers/` necesitan escanear el código real (lint, complexity, dup, security). Serializar un repo entero como bundle es inviable. Solución: los analizadores se moverán a `.quality/scripts/audit/` (porting completo en v6.0.2) y el cliente envía el `QualityReport` construido localmente vía `submit_quality_audit(project, report)`. En v6.0.1 el directorio está provisionado con un README; `run_quality_audit` queda como shim deprecado que retorna error si se invoca sin `report`.

### Defensas v5.29 de FreeForm (decisión permanente — revisada en v6.2)

El hook `freeform-path-guard.mjs` y `FreeformPathError` permanecen como defensa en profundidad **permanente**, no como deuda transitoria. Una nota anterior decía "eliminación formal planeada para v6.1"; tras revisión en v6.2 esa intención queda revocada porque:

1. El hook tiene **uso real verificable** en producción (entries en `.quality/logs/freeform-path-rewrites.jsonl`).
2. `FreeformPathError` tiene tests vivos en `tests/test_freeform_path_guard.py` — cubre el server-side guard de path absoluto.
3. `onboard_project` todavía expone `freeform_root_absolute: str = ""` como argumento opcional; sin las defensas, un cliente que omite el argumento y pasa por el default implícito `doc/tracking` rompería en MCP remoto exactamente como el bug original de v5.29.
4. `/app-init` SKILL.md explícitamente referencia el hook como red de seguridad para clientes que no pasan por la skill (claude.ai mobile, integraciones externas).

La arquitectura de 3 capas (skill explícita / hook auto-rewrite / server-side validation) es deliberada y se mantiene.

### Referencias

- Plan técnico: `doc/plans/v6.0.1_mcp_path_contract_plan.md`
- Decisión arquitectural: `doc/decisions/mcp_path_contract.md`
- Tracking: `doc/tracking/items.json` US-MCP-PATH-CONTRACT (UC-614..UC-624)
