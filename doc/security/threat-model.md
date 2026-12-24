# Modelo de amenazas del MCP remoto de SpecBox

> **Referencia obligatoria para cualquier tool nueva del servidor** (US-43/UC-4303). Antes de
> registrar una tool con `@mcp.tool`, pasa la lista de la sección 8 y actualiza la tabla de la
> sección 4 en la misma PR. Vigente para el engine 6.14.1 (2026-09-29); se revisa con cada
> cambio en `server/coordination/` o en el transporte.

## 1. Qué protege

| Activo | Dónde vive | Quién debe verlo |
|---|---|---|
| El board de cada tenant (US/UC/AC, reservas, ramas, comentarios, auditoría) | Postgres gestionado (Supabase), esquema `public` | Solo los miembros del proyecto (`project_members`) |
| La identidad de cada persona (`developers`, `mcp_tokens`, `github_identities`, membresías) | Mismo Postgres | La persona y el panel cloud; el servidor solo la resuelve |
| El registro de proyectos onboarded y el estado del servidor (`STATE_PATH`) | Volumen del contenedor | Quien registró cada entrada o es miembro del tenant al que está ligada |
| El registro de accesos por tool (`tool_access_log`) | Postgres, solo inserción | El operador |
| Los ficheros del cliente (`doc/tracking`, PRDs, planes) | La máquina de la persona | El servidor **nunca** los lee: trabaja con el contenido que el cliente envía |

## 2. Quién puede llamar

| Actor | Cómo se identifica | Qué se le permite |
|---|---|---|
| **Persona identificada** (developer) | Token de dispositivo en `Authorization: Bearer` en cada petición HTTP (lo envía la extensión de VSCode o el ayudante de cabeceras de `specbox login`), o `set_auth_token(backend_type="native", token=…)` en la sesión | Sus proyectos, sus reservas, sus entradas del registro |
| **Administrador de proyecto** (`project_admin`) | Igual, con ese rol en `project_members` | Además, sembrar o mutar el tenant (`setup_board`, `import_spec`, …) |
| **Operador** | SuperAdmin del panel (`panel.profiles.role='superadmin'` enlazado por `developer_id`) o id listado en `SPECBOX_OPERATOR_DEVELOPER_IDS` | Registro de accesos y reinicios de estado |
| **Conexión sin identidad** | Sin token (o token que no resuelve) | Según `SPECBOX_TRANSPORT_AUTH`: `off` deja pasar, `grace` avisa con fecha límite, `enforce` rechaza (401). En cualquier modo, ninguna tool de datos responde sin identidad: `UNAUTHENTICATED` uniforme y sin datos |
| **Servicios internos** (API del panel con `service_role`, publicador del site) | Credenciales propias, fuera del MCP | No pasan por el servidor MCP |
| **Proxy inverso** (Traefik) | Añade `X-Forwarded-For` | Es la única fuente fiable de la IP del cliente para los límites |

En transporte `stdio` (servidor local) no hay autenticación de transporte: quien lo ejecuta es la
dueña de la máquina y del estado.

## 3. Superficie de entrada

```
cliente ──HTTPS──▶ proxy ──▶ TransportAuthMiddleware ──▶ AbuseGuardMiddleware ──▶ FastMCP
                                (token → identidad)        (2 MB, 60/min)          │
                                                                        ToolAccessLogMiddleware
                                                                                   │
                                                                                 tool
```

- `/mcp` (streamable-http) y `/sse`: todas las peticiones, la inicialización incluida, pasan por
  los tres middlewares en ese orden (`server/coordination/transport_auth.py`,
  `server/coordination/abuse_guard.py`, `server/coordination/access_log.py`).
- `/health`: sin token; devuelve solo estado y versión.
- No hay más rutas. El puerto del contenedor solo es alcanzable desde el proxy.

## 4. Con qué identidad se ejecuta cada tool

Orden de resolución (`server/coordination/scope.py::resolve_caller_scope`): el token explícito
de la tool (`dev_token`) manda sobre el de la sesión native (`set_auth_token`), y este sobre el
del transporte (`transport_identity`). El resultado es un `CallerScope` = developer + proyectos
de los que es miembro. Sin identidad, la tool devuelve el envelope `UNAUTHENTICATED` y **ningún
dato**; con identidad pero sin permiso, `FORBIDDEN` o «inexistente», nunca una pista.

| Categoría | Ejemplos | Identidad exigida | Alcance de los datos |
|---|---|---|---|
| Información del engine | `get_engine_version`, `get_supported_stacks`, `list_skills`, `get_global_rules` | Ninguna | Datos públicos del propio engine (los mismos que el repositorio) |
| Adopción vista desde fuera (US-119) | `get_marketplace_stats` | Ninguna propia (en remoto, la del transporte) | Global y de solo lectura: instalaciones y actualizaciones del Marketplace, descargas de npm y estrellas y forks de GitHub de `external_signal_daily`, las mismas cifras públicas que publican esas fuentes. Ningún dato de un tenant ni de una persona; el tráfico del repositorio (clonaciones y visitas), que GitHub solo enseña a quien lo administra, no sale por la tool; un fallo de la base responde `no_data_yet` sin detalle (UC-11903) |
| Board native | `list_us`, `get_uc`, `start_uc`, `mark_ac`, `complete_uc`, `import_spec`, `delete_uc`, las de épicas (`add_epic`, `update_epic`, `delete_epic`, `set_us_epic`, `list_epics`, `get_epic`), `declare_satellites`, … | Developer miembro del proyecto que se lee o se escribe (el `board_id` de la llamada, US-34 y US-83) | Solo ese tenant: toda consulta lleva `project_id`; las PK son `(project_id, id)`. `delete_uc` con `purge=true` borra de verdad solo una UC sin trabajo y deja la copia en `audit_log` |
| Coordinación | `whoami`, `reserve_uc`, `release_uc`, `register_native_branch`, `get_uc_reservation` | Developer | Su tenant; las reservas ajenas se ven, no se sueltan. `get_uc_reservation` (solo lectura, la usa spec-guard) acepta la identidad del transporte o `dev_token` y responde `PROJECT_NOT_VISIBLE` para un proyecto ajeno (UC-12217) |
| Registro de proyectos y onboarding | `list_onboarded_projects`, `get_onboarding_status`, `onboard_project`, `upgrade_project`, `get_version_matrix`, `register_project`, `update_project_meta`, `archive_project`, `switch_backend`, `enable_mirror`, `disable_mirror` | Developer | Solo las entradas que registró o ligadas a un tenant del que es miembro (`CallerScope.can_see`). Lo ajeno se responde como inexistente (`PROJECT_NOT_VISIBLE`, `available` = solo lo propio) |
| FreeForm remoto | Cualquier tool de board con `items_content` | Ninguna (el contenido es del cliente) | Únicamente el contenido enviado en esa llamada; el servidor no lo persiste ni lee su disco (`FREEFORM_REMOTE_DISK_MODE_REJECTED`, `FREEFORM_CONTENT_REQUIRED`) |
| Diseño (Stitch) | `stitch_*` | Credencial del proyecto en la sesión | Solo la cuenta de diseño configurada en esa sesión. La clave de Stitch vive solo en la sesión: el servidor no la escribe en disco ni la lee de él, y otra sesión que nombre el mismo proyecto no puede usarla (UC-8601). El registro de uso (`stitch_usage.jsonl`) solo se escribe con servidor local: en remoto ya está el registro de accesos (UC-8603). El lienzo de Claude Design no pasa por el MCP: lo crean las skills con la herramienta `Artifact` en la sesión de quien diseña (US-142) |
| Telemetría y estado de un proyecto | `report_*` (sesión, checkpoint, healing, aceptación, merge, feedback, e2e), `report_heartbeat`, `get_project_activity`, `get_project_timeline`, `attach_audit_evidence`, `get_last_audit`, `upload_design_md_to_stitch` | En remoto, developer que ve el proyecto; en `stdio`, ninguna | Solo `STATE_PATH/projects/<project>` de un proyecto registrado y visible (`CallerScope.can_see`); lo ajeno o lo no registrado se responde como inexistente (`PROJECT_NOT_VISIBLE`, `available` = solo lo propio) y no se registra solo. El nombre se valida en todo transporte (`INVALID_PROJECT_NAME`): un nombre o un `owner/repo`, nunca fuera de `projects/` (`ProjectStateScopeMiddleware`, `project_state_dir`, UC-8603) |
| Documentos canónicos, cola y decisiones (`app_docs`) | `verify_app_docs`, `apply_app_docs_sync`, `record_app_docs_signature`, las de decisiones canónicas y de la cola, `evaluate_autopilot_decision`, `detect_app_docs_drift`, `detect_project_backend`, las de la migración v5.29, `get_implementation_status`, `write_implementation_status` | Ninguna (el contenido es del cliente) | En remoto no leen ni escriben el disco. Con `files_content` trabajan sobre ese contenido en memoria (`MemoryWorkspace`; `VirtualPath` no tiene `__fspath__`, así que no puede llegar al disco) y devuelven `files_changed`, `files_deleted`, `files_appended` y `files_requested`; sin contenido responden `APP_DOCS_CONTENT_REQUIRED` antes de resolver la ruta, también con el valor por defecto `"."`. Una ruta de `files_content` absoluta o con `..` se rechaza (`INVALID_FILES_CONTENT`) (`ClientPathGuardMiddleware`, UC-8604) |
| Otras tools con una ruta del cliente | `validate_stitch_prompt` (`project_root`), `sync_multirepo_state`, `get_board_diff` (instantáneas de `.quality/board_snapshots`), `upload_design_md_to_stitch`, `migrate_to_freeform_tool` | Las de su categoría | En remoto no tocan el disco: la paleta de Stitch trabaja sobre `design_md_content`, la sincronización multirepo sobre `settings_content` y `get_board_diff` sobre `from_content` y `to_content` (UC-8905); sin contenido responden `CLIENT_CONTENT_REQUIRED`. Con el MCP local, `get_board_diff` rechaza un `board_id` o un nombre de instantánea que salga de su carpeta. `upload_design_md_to_stitch` y `migrate_to_freeform_tool` responden `REMOTE_PATH_REJECTED` (en remoto no tienen nada que hacer con una ruta). `switch_backend`, `switch_project_backend`, `enable_mirror` y `disable_mirror` escriben solo el registro y devuelven `client_writes` (settings y zona `tracking_backend`) para que el cliente los aplique (UC-8604) |
| Documento de diseño | `generate_design_md_tool`, `get_visual_gap_report` (`code_files`) | Ninguna (el contenido es del cliente) | Únicamente los ficheros enviados en esa llamada (`*_content`); en remoto no lee ni escribe el disco ni guarda nada del proyecto (`DESIGN_MD_CONTENT_REQUIRED`) |
| Formato del PRD (US-123) | `check_prd_format` (`prd_content`) | Ninguna (el contenido es del cliente) | Solo el texto del PRD enviado en esa llamada; no lee el tablero ni el disco ni guarda nada (UC-12304) |
| Contrato de aceptación (US-128) | `check_acceptance_contract` (`contract_content`, `results_content`) | Ninguna (el contenido es del cliente) | Solo el contrato y los resultados enviados en esa llamada; no lee el tablero ni el disco ni guarda nada. Topes antes de leer: 512 KB el contrato y 5 MB los resultados (`INVALID_CONTRACT`, `INVALID_RESULTS`), 200 criterios, 50 condiciones por clase y 2000 caracteres por texto; los valores del cliente vuelven en los mensajes recortados (UC-12801) |
| Veredictos de revisión (US-124; sin peso en la fusión desde UC-14903) | `record_review_verdict` | Developer miembro del proyecto (native); FreeForm por contenido, ninguna propia | Solo la UC pedida del tenant, y solo en revisión. Se sigue aceptando para los clientes anteriores a la 6.53.0: guarda el veredicto con el developer de la sesión y el contexto de Claude Code (sesión y agente, que pone un hook y no el modelo), pero ya no decide la fusión; el motivo de una devolución no admite credenciales (`SENSITIVE_DATA`). Native: tabla `uc_review_verdicts` cerrada a los roles públicos (migración 0036) (UC-12402, UC-14903) |
| Sello del examen (US-173) | `seal_exam` (la llama la orden `lib/examen.mjs` con la identidad del dispositivo) | Developer miembro del proyecto; solo native (`EXAM_SEAL_NOT_SUPPORTED` en los demás) | Solo la UC pedida del tenant. Guarda rutas, huellas de git, identificadores y un motivo de hasta 500 caracteres: un fichero con otro campo, con una huella que no lo es o con una ruta que sale del repositorio se rechaza (`INVALID_INPUT`) sin repetir en el mensaje lo que mandó el cliente. Cada sello es una fila nueva y ninguna tool los cambia ni los borra; quién y cuándo los ponen la sesión y la base. La huella la calcula el equipo de quien implementa: el sello enseña un examen que cambia, no a quien mienta a propósito (eso es de US-174). Tabla `uc_exam_seals` cerrada a los roles públicos (migración 0044) (UC-17302) |
| Examen de la entrega (US-173) | `check_exam` (la llaman `lib/examen.mjs comprobar` y el hook merge-guard con la identidad del dispositivo) | Developer miembro del proyecto; solo native (`EXAM_CHECK_NOT_SUPPORTED` en los demás) | Solo la UC pedida del tenant, con la validación de `seal_exam`: rutas, huellas de git e identificadores, sin contenido. Escribe una fila por repositorio en `uc_exam_checks` (migración 0045, cerrada a los roles públicos): quién y cuándo los ponen la sesión y la base. Lo que vio la persona al aceptar (`uc_acceptances.exam_seen`) lo escribe solo el panel, con su rol de servicio: ninguna tool puede dar por visto un cambio. Qué ficheros llegan de la rama principal (`from_base`) y si los commits están en GitHub los dice el equipo del agente, igual que las huellas: un agente que mienta a propósito puede esconder un cambio, y de eso se ocupa US-174. En «block», sin respuesta no se fusiona, así que cortar la red no salta la medida (UC-17303) |
| Sesión viva (US-99) | `report_session_heartbeat`, `get_live_session` | Developer miembro del proyecto; `get_live_session` también el SuperAdmin | Solo el tenant pedido (el `project_id` o el de la sesión native): lo ajeno o inexistente responde `PROJECT_NOT_VISIBLE`; una sesión de otro desarrollador no se sobrescribe. El latido solo lleva campos enumerados o de forma fija y pesa menos de 1 KB (`INVALID_HEARTBEAT`); la tabla `session_heartbeats` está cerrada a los roles públicos (UC-9901) |
| Decisiones aplazadas (US-99) | `publish_decision`, `list_pending_decisions`, `resolve_decision`, `take_resolved_decisions` | Developer miembro del proyecto | Solo el tenant pedido (el `project_id` o el de la sesión native): lo ajeno o inexistente responde `PROJECT_NOT_VISIBLE`. Una decisión con una credencial en la pregunta o en las opciones se rechaza (`SENSITIVE_DATA`) y las que no se aplazan nunca (irreversibles o que definen la feature) también (`QUEUE_NOT_ALLOWED`); resolverla deja quién, cuándo y desde dónde y no cambia una vez resuelta; cada resolución se entrega una sola vez a la sesión siguiente; la tabla `autopilot_decisions` está cerrada a los roles públicos (UC-9902) |
| Política de medidas (US-122) | `get_enforcement_policy`, `set_enforcement_mode`, `skip_enforcement`, `get_enforcement_impact`, `record_enforcement_event`, `use_enforcement_skip` (gasta el salto de `impact_radius` que comprueba el hook, UC-12606); `enforcement_readiness` es de operador (lee los bloqueos de los tableros `EmbedBuild/*`, solo recuentos) | Native: developer miembro del proyecto; cambiar un modo, solo `project_admin`. FreeForm por contenido, Trello y Plane: ninguna propia (no tocan nada del servidor) | Native: solo el tenant pedido (`board_id` o el de la sesión), lo ajeno o inexistente responde `PROJECT_NOT_VISIBLE`; cada cambio de modo y cada salto dejan fila en `audit_log` (`enforcement_mode`, `enforcement_skip`) con quién y, en el salto, el motivo, que no admite credenciales (`SENSITIVE_DATA`). FreeForm remoto: solo el `policy_content` de la llamada, devuelto mutado; con el MCP remoto nunca lee el disco (`POLICY_CONTENT_REQUIRED`). Sin tabla nueva: vive en `projects.meta` (UC-12212) |
| Eventos de aviso (US-100) | Ninguna tool: los escriben triggers del board en la misma transacción del cambio (`notification_events`, migración 0033) | — (los lee el panel con `service_role`) | Solo proyecto, tipo, identificador de UC/US y hora; ningún texto de specs ni dato personal; uno por cambio (`event_key` único); funciones `SECURITY DEFINER` con `search_path` fijo y sin `EXECUTE` para los roles públicos; tabla cerrada a `anon` y `authenticated` (UC-10001) |
| Operación | `get_tool_access_log`, `reset_all_state`, `reset_project` | Operador | Global; cada reinicio queda en el registro de accesos como `state_reset` |

## 5. Qué se comparte entre clientes y qué no

- **Compartido por diseño**: dentro de un tenant, todos sus miembros ven el mismo board y las
  mismas reservas. Esa es la razón de ser del backend native.
- **Nunca sale del servidor**: los tokens (no se registran ni se devuelven; el registro de
  accesos guarda un hash en memoria durante 30 s), el DSN de la base (`SPECBOX_NATIVE_DSN`, solo
  en el entorno), los valores de los argumentos de las llamadas (el registro guarda solo sus
  nombres), el contenido FreeForm de un cliente (no se persiste), y las rutas locales o
  descripciones de los proyectos (ya no se almacenan; `SENSITIVE_REGISTRY_FIELDS`).
- **Nunca se revela a otro tenant**: la existencia de un proyecto, de una persona o de un token.
- **Solo el operador**: el registro de accesos completo, incluidas las llamadas sin identidad.

## 6. Amenazas consideradas

| # | Amenaza | Mitigación | Dónde se prueba |
|---|---|---|---|
| T1 | Una sesión lee o escribe el board de otro tenant | Toda lectura y toda escritura native valida la membresía del proyecto que toca, no el de la sesión (escrituras desde US-34, lecturas desde US-83/UC-8301), y el intento deja `cross_tenant_denied` en la auditoría de ese proyecto; PK compuestas `(project_id, id)`; RLS y denegaciones restrictivas para los roles públicos en la base | `tests/test_tenant_isolation.py` (inventarios de mutadores y de lecturas), `tests/test_native_mutation_authz.py`, `tests/test_native_tenant_pk.py`, `tests/test_db_surface_tables.py` |
| T2 | Enumerar proyectos o personas que no son propios | `CallerScope.can_see`; lo ajeno = inexistente; `available` solo con lo propio, también en las lecturas de actividad (UC-8603); `PROJECT_NAME_TAKEN` sin más detalle | `tests/test_registry_scope.py`, `tests/test_project_state_scope.py` |
| T3 | Leer o escribir el disco del servidor a través de cualquier tool que reciba una ruta del cliente (FreeForm, DESIGN.md, documentos canónicos, decisiones, migraciones, cambio de backend…) | `is_remote_transport()` decide por el transporte del servidor; modo `content_only`; `.dockerignore` excluye `doc/tracking/`; `generate_design_md_tool` solo acepta contenido en remoto; `ClientPathGuardMiddleware` responde antes de resolver la ruta (`APP_DOCS_CONTENT_REQUIRED`, `CLIENT_CONTENT_REQUIRED`, `REMOTE_PATH_REJECTED`) salvo que la llamada traiga el contenido, que se procesa en memoria; el cambio de backend en remoto escribe solo el registro y devuelve `client_writes` (US-86/UC-8604); un inventario sobre las tools registradas falla si aparece una con ruta sin guarda ni motivo, o que lea relativo al directorio de trabajo del servidor (UC-8905) | `tests/test_freeform_remote*.py`, `tests/test_design_md_system_tokens.py`, `tests/test_client_path_guard.py`, `tests/test_content_mode.py`, `tests/test_remote_surface_inventory.py` |
| T4 | Usar un token caducado, revocado o de otro dispositivo | Caducidad (90 días), revocación con motivo, un token activo por dispositivo, rechazo `401` antes de la sesión; caché de identidad de 30 s | `tests/test_device_tokens.py`, `tests/test_transport_auth.py` |
| T5 | Conectar sin identidad y usar tools de datos | `SPECBOX_TRANSPORT_AUTH` (`grace` con fecha límite, `enforce`); las tools de datos exigen identidad en cualquier modo. Las que trabajan sobre ficheros del cliente no exigen identidad porque en remoto no tocan nada del servidor (T3); las de estado por proyecto la exigen desde UC-8603 (T17) | `tests/test_transport_auth.py`, `tests/test_native_unauthenticated.py`, `tests/test_client_path_guard.py`, `tests/test_project_state_scope.py` |
| T6 | Abuso por volumen (cuerpos enormes, ráfagas de llamadas) | 2 MB por petición; 60 `tools/call` por minuto por identidad, o por IP del proxy sin token; `413`/`429` con `Retry-After` | `tests/test_abuse_guard.py` |
| T7 | Escalada dentro del contenedor | Proceso como `specbox` (uid 10001); `/app` de solo lectura; `setpriv` en el arranque | `scripts/verify-nonroot.sh`, workflow `container-nonroot.yml` |
| T8 | Borrar el estado del servidor o de un proyecto sin ser operador | Palabra de confirmación **y** identidad de operador; evento `state_reset` en el registro de accesos | `tests/test_state_reset_operator.py` |
| T9 | Fuga de credenciales en logs, exports o configuración | DSN solo en el entorno; tokens redactados; nada de secretos en `meta.json` ni en los exports del board (la clave de Stitch tampoco, desde UC-8601); el publicador del site redacta el `service_role` | `tests/test_tool_access_log.py`, `tests/test_site_publish_publisher.py`, `tests/test_stitch_key_session_only.py` |
| T10 | Superficie de la base expuesta por PostgREST (vistas, funciones o tablas con roles públicos) | Migraciones 0023/0024; `python -m server.db.surface_check` en CI con lista aprobada con motivo | `tests/test_db_surface_*.py`, workflow `db-surface-check.yml` |
| T11 | Un paquete antiguo devuelve la extensión a una versión anterior | `install-ext.mjs` solo instala la versión esperada; el updater no retrocede | `vscode-extension/tests/extension-no-downgrade.test.mjs` |
| T12 | Falsear la IP para repartir los límites entre varias identidades | Se toma el último `X-Forwarded-For`, el que escribe el proxy; el cliente no puede añadirlo detrás | `tests/test_abuse_guard.py` |
| T13 | Versión anunciada distinta de la publicada (cliente que cree estar al día) | El handshake anuncia `ENGINE_VERSION.yaml`; una prueba lo compara con el changelog | `tests/test_engine_version_contract.py` |
| T14 | Borrar sin rastro trabajo hecho, o una UC de otro tenant, con el borrado real (`delete_uc` + `purge=true`) | Solo UC en backlog o archivada, sin AC hechos, sin evidencia y sin reserva, comprobado dentro de la transacción con la UC bloqueada; membresía del tenant que se escribe; lo rechazado se archiva, nunca se pierde; copia de la UC y de sus AC en `audit_log` (`purge_uc`), que no se borra | `tests/test_uc_purge.py` |
| T15 | Hacerse miembro de un proyecto ajeno abriendo sesión en él | `setup_board` (lo que ejecuta `set_auth_token` native) solo da rol al crear un proyecto o adoptar uno sin miembros; en uno con miembros exige serlo ya (`FORBIDDEN` si no) y nunca cambia el rol (D2, US-83/UC-8302) | `tests/test_native_provision.py` |
| T16 | Usar la credencial de diseño de otro proyecto nombrándolo, o que la clave quede en la transcripción | La clave llega en la cabecera `X-Stitch-Api-Key` de cada petición, que pone el ayudante de cabeceras del propio equipo (UC-11301), o en la sesión con `stitch_set_api_key` (obsoleta, estado de FastMCP con el identificador de la sesión como prefijo); ninguna tool `stitch_*` la busca en disco ni, en el MCP alojado, en el entorno del servidor, así que sin clave responde que falta configurarla (US-86/UC-8601) | `tests/test_stitch_key_session_only.py`, `packages/specbox-cli/test/helper-login.test.mjs` |
| T17 | Leer o escribir el estado de otro proyecto nombrándolo (telemetría, actividad, evidencia de auditoría) o salir de `projects/` con el nombre | `ProjectStateScopeMiddleware`: nombre válido en todo transporte y, en remoto, identidad y proyecto visible antes de llamar a la tool; `project_state_dir` es la única forma de construir la carpeta de un proyecto; sin registro automático en remoto (US-86/UC-8603) | `tests/test_project_state_scope.py` |
| T18 | El latido de sesión saca del equipo texto de la conversación, de las specs o de un aviso de permiso | El hook solo calcula campos enumerados (fase, espera) o de forma fija (id de sesión, UC); el servidor los valida y la tabla los limita con `CHECK`; ninguna columna admite texto libre | `tests/hooks/session-heartbeat.test.mjs`, `tests/test_session_heartbeats.py` |
| T19 | Un hook del engine ralentiza o bloquea la sesión de quien lo usa | `session-heartbeat.mjs` lanza el envío en otro proceso sin esperarlo (tope de 3 s), nunca escribe al agente ni sale con error, envía como mucho cada dos minutos sin cambios y se apaga con `SPECBOX_HEARTBEAT=off`; un fallo se anota en local una vez por minuto como mucho | `tests/hooks/session-heartbeat.test.mjs` |
| T20 | Una persona con acceso al board mete instrucciones en la pregunta o en las opciones de una decisión para que la sesión siguiente las ejecute | Solo miembros del proyecto publican o resuelven, la resolución es una de las opciones publicadas; `session-start` escribe cada decisión en una sola línea (sin saltos ni secciones nuevas), recortada, y la presenta como datos, no como instrucciones; la sesión solo cambia la opción por defecto por la elegida | `tests/hooks/decisiones.test.mjs`, `tests/test_autopilot_decisions.py` |
| T21 | Un aviso en la pantalla bloqueada enseña texto de las specs, nombres de cliente o credenciales | El evento del board solo guarda tipo e identificador; el panel arma el aviso con el tipo, el nombre del proyecto y el identificador (UC-10002 AC-04), nunca con títulos ni criterios | `tests/test_notification_events.py` |
| T22 | Un miembro (o el agente por su cuenta) apaga una medida que bloquea o se salta el bloqueo sin dejar rastro | En native solo `project_admin` cambia un modo; un salto exige motivo, vale para una medida en una UC una sola vez y queda en la política y en `audit_log` con quién y cuándo; la plantilla de permisos pone `set_enforcement_mode` y `skip_enforcement` en `ask`, así que una persona lo confirma en Claude Code (UC-12212); la aprobación de `impact_radius` desde un subagente o sin el contexto de Claude Code se rechaza (`SUBAGENT_CANNOT_APPROVE`, `PERSON_REQUIRED`, UC-12606), y se gasta en el tablero ligada al commit y a la huella del contenido (`use_enforcement_skip`): un fichero local no inventa una aprobación | `tests/test_enforcement_native.py`, `tests/test_enforcement.py` |
| T23 | Pasar una medida a «block» de golpe detiene el trabajo de todo un tablero que ya existía | `set_enforcement_mode` a «block» devuelve primero el informe de impacto y un código de confirmación que cambia si cambia el impacto; al confirmar, las UC abiertas quedan «anteriores a la regla» hasta que cambie su texto o sus criterios; una medida solo nace en «block» con su prueba de 14 días en el repositorio (UC-12213) | `tests/test_enforcement.py`, `tests/test_enforcement_native.py` |
| T24 | Una UC se fusiona o se cierra con criterios sin demostrar: un recibo que falla o que no existe pasa por hecho | `complete_uc` comprueba la medida `closing_evidence` antes de mover nada y el hook `merge-guard` hace lo mismo antes de `gh pr merge` (solo lee: `get_uc` con la identidad del dispositivo o `items.json`); en «block» detienen el paso con cada criterio y su motivo, y el bloqueo queda en `audit_log` o en `enforcement_events.jsonl`; FreeForm guarda veredicto y recibos con quién los marcó (UC-12401) | `tests/test_closing_evidence.py`, `tests/hooks/merge-guard.test.mjs` |
| T25 | Quien implementa una UC se da a sí mismo el visto bueno para fusionarla | Desde la 6.53.0 (UC-14903) ningún agente da el visto bueno: fuera del autopilot «agresivo», `merge-guard` (medida `human_acceptance`) pide la aceptación de una persona, que solo da el panel, y los veredictos de un agente no cuentan. En «agresivo» el riesgo se acepta: lo que se fusiona lo comprueban el CI local y la prueba de cada criterio, con su recibo. `start_uc` sigue guardando el implementador (hook `agent-identity`) y `record_review_verdict` sigue rechazando un veredicto del mismo contexto (`SAME_AGENT_VERDICT`) | `tests/test_independent_review.py`, `tests/test_retirada_revision.py`, `tests/hooks/agent-identity.test.mjs`, `tests/hooks/merge-guard.test.mjs` |
| T26 | Un texto del tablero (un criterio, un título) o una ruta del repositorio hace que el hook del documento de comportamiento escriba fuera del proyecto, rompa sus marcas o deje fuera de la comprobación de aceptación un PRD vigente | El hook `app-docs-fragment` solo escribe rutas relativas del repositorio del canon, sin `..`, comprobadas con `realpath` y sin pasar por enlaces simbólicos; `<!--` y `-->` de un texto del tablero se escriben como texto, y los valores de la marca van sin comillas ni ángulos; la marca de superado solo cuenta como línea propia de la cabecera del PRD, fuera de bloques de código, y solo la pone el hook cuando todas las historias del PRD están cerradas y sus secciones son de ahora; la quita en cualquier rama en cuanto una historia vuelve a tener trabajo, y una UC pedida sin criterios en lo vigente los toma del PRD superado; sin marcas de fichero, en la duda un PRD superado se lee (UC-12605) | `tests/test_behavior_doc.py`, `tests/hooks/behavior-doc.test.mjs` |

## 7. Supuestos y fuera de alcance

- El proveedor de la base (Supabase), el VPS y el proxy no están comprometidos.
- La máquina de la persona y el almacén seguro de su sistema (Llavero, Secret Service, DPAPI)
  son de confianza; el cliente MCP se ejecuta ahí.
- El panel cloud y su API tienen su propio modelo (repositorio `specbox_cloud`) y son los únicos
  que usan `service_role`.
- Un miembro legítimo de un tenant puede exportar su board: eso es uso, no amenaza.

## 8. Lista obligatoria para una tool nueva

1. **¿Toca datos de alguien?** Resuelve la identidad con `resolve_caller_scope(ctx, token=…)` (o
   `transport_identity`) y responde `UNAUTHENTICATED`/`FORBIDDEN` uniformes, sin datos, cuando
   falte o no alcance.
2. **Filtra siempre por el tenant de la sesión** (`project_id`) en SQL. Un `board_id` o
   `project_id` que llega del cliente no vale nada hasta comprobar la membresía.
3. **Nada del disco del servidor en transporte remoto**: recibe el contenido (`items_content`) y
   devuélvelo mutado; no escribas marcadores locales (`_marker_is_local`).
4. **No devuelvas ni registres** tokens, DSN ni valores de argumentos. El registro de accesos ya
   anota la llamada; no dupliques con `print`/logs propios.
5. **Lo ajeno se responde como inexistente**, sin listas ni sugerencias.
6. **Si escribe en la base**: migración con RLS activa y denegación restrictiva para `anon` y
   `authenticated`; pasa `surface_check`; añade la excepción a `surface_allowlist.yaml` solo con
   motivo.
7. **Pruebas mínimas**: un caso sin identidad, un caso de otro developer (no ve, no escribe) y,
   si hay límites o confirmaciones, un caso que los dispara.
8. **Actualiza este documento** (categoría en la sección 4 y, si aplica, una fila en la sección
   6) en la misma PR.

## Referencias

- `server/coordination/transport_auth.py`, `abuse_guard.py`, `identity.py`, `scope.py`,
  `access_log.py`; `server/transport.py`; `server/db/surface_check.py`.
- Runbooks: `doc/runbooks/transport-auth.md`, `doc/runbooks/tool-access-log.md`,
  `doc/runbooks/db-surface.md`, `doc/runbooks/registry-hygiene.md`.
- Política de divulgación: `SECURITY.md`.
