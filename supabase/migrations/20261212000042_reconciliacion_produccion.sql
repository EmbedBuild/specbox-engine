-- SpecBox Engine — lo que el tablero tenía solo en la base de producción vuelve al repo
-- (US-161 · UC-16102).
--
-- Construida la base solo desde las migraciones de los repos y comparada con la de producción, el
-- tablero tenía tres diferencias, puestas fuera de las migraciones:
--   * El índice único parcial engine_release_one_current: una sola versión del engine marcada como
--     actual. engine_release solo existe en la cadena de supabase/migrations (tablas del site); en la
--     base que montan las pruebas no está y esa parte no hace nada.
--   * El nombre de la clave primaria de uc_reservations: al renombrar uc_claims (0007) la
--     restricción se quedó como uc_claims_pkey. Al renombrar la restricción se renombra su índice.
--   * public.rls_auto_enable(), la función de Supabase que activa la RLS en las tablas nuevas de
--     public, con su texto tal cual. Va sin disparador de eventos, como está: engancharla cambiaría
--     el comportamiento de cada tabla nueva. Es SECURITY DEFINER: solo la ejecuta service_role.
--
-- Solo crea lo que falta, sin DROP ni CREATE OR REPLACE: donde ya está todo, no cambia nada. Si
-- engine_release tiene más de una versión actual, se detiene con un mensaje y no toca ninguna fila.
-- Lo que nombra anon, authenticated o service_role solo corre donde existen esos roles (Supabase).
-- Como las demás, sin BEGIN ni COMMIT: el aplicador del engine envuelve cada fichero en una
-- transacción, y en Supabase se aplica con psql -1.

DO $$
DECLARE
    actuales bigint;
BEGIN
    IF to_regclass('public.engine_release') IS NOT NULL
       AND to_regclass('public.engine_release_one_current') IS NULL THEN
        SELECT count(*) INTO actuales FROM public.engine_release WHERE is_current;
        IF actuales > 1 THEN
            RAISE EXCEPTION 'engine_release tiene % versiones marcadas como actuales y solo puede haber una', actuales
                USING HINT = 'Deja is_current = true solo en la versión publicada más reciente '
                    '(UPDATE public.engine_release SET is_current = false WHERE version <> ''<esa versión>'') '
                    'y vuelve a aplicar la migración.';
        END IF;
        CREATE UNIQUE INDEX engine_release_one_current ON public.engine_release USING btree (is_current)
            WHERE is_current;
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = to_regclass('public.uc_reservations') AND conname = 'uc_claims_pkey'
    ) THEN
        ALTER TABLE public.uc_reservations RENAME CONSTRAINT uc_claims_pkey TO uc_reservations_pkey;
    END IF;
END $$;

DO $do$
BEGIN
    IF to_regprocedure('public.rls_auto_enable()') IS NULL THEN
        CREATE FUNCTION public.rls_auto_enable()
         RETURNS event_trigger
         LANGUAGE plpgsql
         SECURITY DEFINER
         SET search_path TO 'pg_catalog'
        AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;
    END IF;
END
$do$;

REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM authenticated;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;
    END IF;
END $$;
