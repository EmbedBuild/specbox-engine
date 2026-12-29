-- 0047_session_waiting_reason.sql
-- SpecBox Engine — el tablero guarda qué sesión espera a la persona, por qué y desde cuándo (US-177 · UC-17703).
--
-- Hasta ahora una sesión que esperaba decía solo «decision» o «permission», y a los quince minutos sin latido se
-- daba por terminada: justo cuando la persona estaba lejos del equipo. Con un motivo, la espera dura hasta que la
-- sesión continúa, se cierra o pasan siete días, y al minuto queda un solo aviso.
--
-- Qué deja esta migración:
--   * session_heartbeats.waiting_reason: la clave del motivo, de una lista cerrada (la misma que
--     server/coordination/waiting.py y .claude/hooks/lib/parada.mjs). Vacía con los hooks anteriores, que siguen
--     como hasta ahora.
--   * session_heartbeats.waiting_detail: lo que la sesión necesita, en una línea de 200 caracteres como mucho que el
--     agente escribe para la persona. Es la única columna de texto de la tabla: el servidor descarta la que nombra
--     una credencial, solo la enseña a los miembros del proyecto y nunca va en un aviso.
--   * v_live_sessions y v_project_live_sessions: las mismas columnas. Una espera con motivo no pasa a «sin señal» ni
--     sale de la lista por llevar quince minutos sin latido.
--   * v_waiting_sessions: las sesiones que esperan con motivo, con su frase y su hora.
--   * close_stale_sessions(): sin motivo, como hasta ahora; con motivo, cierra a los siete días de empezar a esperar,
--     con ended_reason = 'expired', que no apunta un aviso de sesión parada.
--   * notification_events.reason y developer_id: por qué espera y quién lleva la sesión.
--   * notify_waiting_sessions(): apunta el aviso de cada espera con motivo que pasa de 60 segundos. pg_cron la ejecuta
--     cada diez, así que no depende de que el equipo de la persona siga encendido. El aviso inmediato de la 0033 queda
--     para los latidos sin motivo.
--
-- El motivo va en una vista nueva y no en las dos que ya había. apply_migrations vuelve a pasar todas las migraciones
-- cada vez: si aquí ganaran columnas, el CREATE OR REPLACE VIEW de la 0031 y la 0034 fallaría en la segunda pasada
-- («cannot drop columns from view»).
--
-- Solo añade: no toca filas existentes. Idempotente: ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, CREATE INDEX IF NOT
-- EXISTS y cada restricción se quita antes de ponerla.
--
-- Vuelta atrás: el servidor anterior no borra el motivo, y el CHECK rechazaría el latido de una sesión que esperaba y
-- sigue. Si se vuelve a él, basta con quitar los motivos:
--   UPDATE session_heartbeats SET waiting_reason = NULL, waiting_detail = NULL WHERE waiting_reason IS NOT NULL;

-- ── El motivo y la frase de cada espera ───────────────────────────────
ALTER TABLE session_heartbeats ADD COLUMN IF NOT EXISTS waiting_reason TEXT;
ALTER TABLE session_heartbeats ADD COLUMN IF NOT EXISTS waiting_detail TEXT;

ALTER TABLE session_heartbeats DROP CONSTRAINT IF EXISTS session_heartbeats_waiting_reason_check;
ALTER TABLE session_heartbeats ADD CONSTRAINT session_heartbeats_waiting_reason_check CHECK (
    waiting_reason IS NULL
    OR (waiting = 'permission' AND waiting_reason = 'permission')
    OR (waiting = 'decision' AND waiting_reason IN (
            'criteria_approval', 'uc_acceptance', 'product_decision', 'irreversible', 'person_only', 'blocked',
            'question', 'no_reason'))
);

ALTER TABLE session_heartbeats DROP CONSTRAINT IF EXISTS session_heartbeats_waiting_detail_check;
ALTER TABLE session_heartbeats ADD CONSTRAINT session_heartbeats_waiting_detail_check CHECK (
    waiting_detail IS NULL OR (waiting_reason IS NOT NULL AND char_length(waiting_detail) <= 200)
);

-- El nombre es el que Postgres dio al CHECK de la columna en la 0031.
ALTER TABLE session_heartbeats DROP CONSTRAINT IF EXISTS session_heartbeats_ended_reason_check;
ALTER TABLE session_heartbeats ADD CONSTRAINT session_heartbeats_ended_reason_check
    CHECK (ended_reason IS NULL OR ended_reason IN ('closed', 'timeout', 'expired'));

COMMENT ON TABLE session_heartbeats IS
    'Latido de cada sesión de Claude Code (US-99 · UC-9901): proyecto, desarrollador, UC, fase y si espera; la escribe solo report_session_heartbeat y se cierra sola a los 15 minutos sin latido o, si espera con motivo, a los 7 días (UC-17703).';
COMMENT ON COLUMN session_heartbeats.waiting_reason IS
    'Por qué espera a la persona (UC-17703): una clave de la lista. NULL si no espera o si los hooks son anteriores.';
COMMENT ON COLUMN session_heartbeats.waiting_detail IS
    'Lo que necesita, en una línea que el agente escribe para la persona (UC-17703). Solo la ven los miembros del proyecto.';

-- Lo que miran la tarea de cada diez segundos y el cierre a los siete días.
CREATE INDEX IF NOT EXISTS idx_session_heartbeats_waiting
    ON session_heartbeats (waiting_since)
    WHERE ended_at IS NULL AND waiting_reason IS NOT NULL;

-- ── Las sesiones vivas y las que esperan ──────────────────────────────
-- CREATE OR REPLACE VIEW borra las opciones de la vista: se repite security_invoker (0023).
CREATE OR REPLACE VIEW v_live_sessions WITH (security_invoker = on) AS
SELECT DISTINCT ON (h.project_id)
       h.project_id,
       h.session_id,
       h.developer_id,
       h.uc_id,
       h.phase,
       h.waiting,
       h.waiting_since,
       h.started_at,
       h.last_beat_at,
       (h.waiting_reason IS NULL AND h.last_beat_at < now() - interval '15 minutes') AS stale
FROM session_heartbeats h
WHERE h.ended_at IS NULL
ORDER BY h.project_id, h.last_beat_at DESC;

CREATE OR REPLACE VIEW v_project_live_sessions WITH (security_invoker = on) AS
SELECT h.project_id,
       h.session_id,
       h.developer_id,
       h.uc_id,
       h.phase,
       h.waiting,
       h.waiting_since,
       h.started_at,
       h.last_beat_at
FROM session_heartbeats h
WHERE h.ended_at IS NULL
  AND (h.waiting_reason IS NOT NULL OR h.last_beat_at >= now() - interval '15 minutes');

COMMENT ON VIEW v_project_live_sessions IS
    'Todas las sesiones vivas de cada proyecto (US-99 · UC-10609): sin terminar y con latido en los últimos 15 minutos, o en espera con motivo (UC-17703); v_live_sessions da solo la última.';

CREATE OR REPLACE VIEW v_waiting_sessions WITH (security_invoker = on) AS
SELECT h.project_id,
       h.session_id,
       h.developer_id,
       h.uc_id,
       h.phase,
       h.waiting,
       h.waiting_reason,
       h.waiting_detail,
       h.waiting_since,
       h.last_beat_at
FROM session_heartbeats h
WHERE h.ended_at IS NULL
  AND h.waiting_reason IS NOT NULL;

COMMENT ON VIEW v_waiting_sessions IS
    'Las sesiones sin terminar que esperan a la persona con un motivo (UC-17703), con su frase y desde cuándo. Quien la lee enseña waiting_detail solo a los miembros del proyecto.';

DO $$
DECLARE
    vistas CONSTANT text := 'public.v_live_sessions, public.v_project_live_sessions, public.v_waiting_sessions';
BEGIN
    EXECUTE 'REVOKE ALL ON ' || vistas || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'REVOKE ALL ON ' || vistas || ' FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE 'REVOKE ALL ON ' || vistas || ' FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        EXECUTE 'GRANT SELECT ON ' || vistas || ' TO service_role';
    END IF;
END
$$;

-- ── Cuándo se da por terminada una sesión ─────────────────────────────
-- Los siete días cuentan desde que empezó a esperar, no desde la última señal. CREATE OR REPLACE FUNCTION conserva los
-- permisos de la 0031 y borra su SET: se repite search_path (0023).
CREATE OR REPLACE FUNCTION close_stale_sessions(p_after interval DEFAULT interval '15 minutes')
RETURNS integer
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
    WITH cerradas AS (
        UPDATE session_heartbeats
           SET ended_at = now(),
               ended_reason = CASE WHEN waiting_reason IS NULL THEN 'timeout' ELSE 'expired' END,
               waiting = 'none', waiting_since = NULL, waiting_reason = NULL, waiting_detail = NULL
         WHERE ended_at IS NULL
           AND ((waiting_reason IS NULL AND last_beat_at < now() - p_after)
                OR (waiting_reason IS NOT NULL AND waiting_since < now() - interval '7 days'))
        RETURNING 1
    )
    SELECT count(*)::integer FROM cerradas;
$$;

-- ── El aviso dice por qué espera y quién lleva la sesión ──────────────
ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE notification_events ADD COLUMN IF NOT EXISTS developer_id TEXT;

ALTER TABLE notification_events DROP CONSTRAINT IF EXISTS notification_events_reason_check;
ALTER TABLE notification_events ADD CONSTRAINT notification_events_reason_check
    CHECK (reason IS NULL OR char_length(reason) <= 40);
ALTER TABLE notification_events DROP CONSTRAINT IF EXISTS notification_events_developer_id_check;
ALTER TABLE notification_events ADD CONSTRAINT notification_events_developer_id_check
    CHECK (developer_id IS NULL OR char_length(developer_id) <= 200);

COMMENT ON TABLE notification_events IS
    'Eventos de aviso del board (US-100 · UC-10001): proyecto, tipo, objetivo y hora, uno por cambio (event_key); los de una sesión, también con quién la lleva y la clave de su motivo (UC-17703). Sin texto de specs, sin la frase de la espera y sin nombres ni correos; el panel los reparte (dispatched_at).';

-- Como notification_event_add (0033), que conserva su firma: un evento que no se puede apuntar deja un WARNING y nunca
-- rompe el cambio. Dice si ha apuntado algo.
CREATE OR REPLACE FUNCTION notification_session_add(
    p_project TEXT, p_kind TEXT, p_target TEXT, p_key TEXT, p_developer TEXT, p_reason TEXT DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    INSERT INTO notification_events (project_id, kind, target_id, event_key, developer_id, reason)
    VALUES (p_project, p_kind, p_target, p_kind || ':' || p_key, p_developer, p_reason)
    ON CONFLICT (project_id, event_key) DO NOTHING;
    RETURN FOUND;
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'notification_events: % % no apuntado (%)', p_kind, p_target, SQLSTATE;
    RETURN false;
END
$$;

-- El trigger de la 0033. Avisa al momento solo de un latido sin motivo: el que lo trae espera su minuto.
CREATE OR REPLACE FUNCTION notification_on_session() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF NEW.waiting = 'decision' AND NEW.waiting_reason IS NULL
       AND (TG_OP = 'INSERT' OR OLD.waiting IS DISTINCT FROM NEW.waiting) THEN
        PERFORM notification_session_add(NEW.project_id, 'session_waiting', NEW.uc_id,
            NEW.session_id || ':' || to_char(NEW.waiting_since AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS.US'),
            NEW.developer_id);
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.ended_reason = 'timeout' AND OLD.ended_at IS NULL AND NEW.uc_id IS NOT NULL THEN
        PERFORM notification_session_add(NEW.project_id, 'session_stopped', NEW.uc_id, NEW.session_id, NEW.developer_id);
    END IF;
    RETURN NULL;
END
$$;

-- ── Un aviso por espera, pasado un minuto ─────────────────────────────
-- Mira antes de escribir: el panel tiene en notification_events un trigger por sentencia que llama a su API aunque
-- entren cero filas, y esto corre cada diez segundos. Con dos pasadas a la vez, la clave única deja un solo aviso.
CREATE OR REPLACE FUNCTION notify_waiting_sessions(p_after interval DEFAULT interval '60 seconds')
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_espera  record;
    v_avisos  integer := 0;
BEGIN
    FOR v_espera IN
        SELECT e.*
          FROM (SELECT h.project_id, h.uc_id, h.developer_id, h.waiting_reason,
                       h.session_id || ':' || to_char(h.waiting_since AT TIME ZONE 'UTC', 'YYYYMMDD"T"HH24MISS.US') AS clave
                  FROM session_heartbeats h
                 WHERE h.ended_at IS NULL AND h.waiting_reason IS NOT NULL
                   AND h.waiting_since < now() - p_after
                 ORDER BY h.waiting_since) e
         WHERE NOT EXISTS (SELECT 1 FROM notification_events n
                            WHERE n.project_id = e.project_id AND n.event_key = 'session_waiting:' || e.clave)
    LOOP
        IF notification_session_add(v_espera.project_id, 'session_waiting', v_espera.uc_id, v_espera.clave,
                                    v_espera.developer_id, v_espera.waiting_reason) THEN
            v_avisos := v_avisos + 1;
        END IF;
    END LOOP;
    RETURN v_avisos;
END
$$;

-- ── Las funciones, solo para el servidor (como en 0031 y 0033) ────────
DO $$
DECLARE
    fns CONSTANT text := 'public.notification_session_add(text, text, text, text, text, text), '
        || 'public.notify_waiting_sessions(interval)';
BEGIN
    EXECUTE 'REVOKE ALL ON FUNCTION ' || fns || ' FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE 'REVOKE ALL ON FUNCTION ' || fns || ' FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE 'REVOKE ALL ON FUNCTION ' || fns || ' FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        GRANT EXECUTE ON FUNCTION public.notify_waiting_sessions(interval) TO service_role;
    END IF;
END
$$;

-- Cada diez segundos donde exista pg_cron (Supabase). Con el mismo nombre, cron.schedule sustituye el trabajo anterior:
-- reaplicar deja exactamente uno (0027). pg_cron apunta cada ejecución y no la borra nunca: son 8.640 filas al día, y
-- la segunda tarea quita cada hora las de estas dos con más de un día.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
        CREATE EXTENSION IF NOT EXISTS pg_cron;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.schedule(
            'notify-waiting-sessions',
            '10 seconds',
            'SELECT public.notify_waiting_sessions()'
        );
        PERFORM cron.schedule(
            'notify-waiting-sessions-log',
            '23 * * * *',
            $cron$DELETE FROM cron.job_run_details d USING cron.job j
                   WHERE j.jobid = d.jobid AND j.jobname IN ('notify-waiting-sessions', 'notify-waiting-sessions-log')
                     AND coalesce(d.end_time, d.start_time) < now() - interval '1 day'$cron$
        );
    END IF;
END $$;
