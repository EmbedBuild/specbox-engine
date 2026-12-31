-- SpecBox Engine — un solo sí para un bloque de casos de uso (US-178 · UC-17801).
--
-- Un bloque son los casos de uso que una persona aprueba de una vez, con una página que enseña todos sus criterios.
-- Su sí dice qué casos entran, en qué orden y de cuáles depende cada uno, qué puede hacer la sesión sin volver a
-- preguntar (covers) y hasta qué parte del límite de la semana puede gastar.
--
-- Qué deja esta migración:
--   * block_approvals: un sí por fila, con quién (developer y sesión de Claude Code) y cuándo (reloj de la base).
--     Solo se añade: el último de cada bloque es el que cuenta. Lo escribe approve_criteria en la misma transacción
--     que la aprobación de los criterios de cada caso (uc_criteria_approvals, 0040).
--   * cases: los casos en su orden, cada uno con la huella de los criterios que se aprobaron y sus dependencias. Si un
--     criterio cambia después, esa huella deja de ser la suya y el caso queda sin aprobar: se calcula al leer
--     (server/block.py). Sin clave foránea a use_cases: un caso que ya no está sigue en el sí que se dio.
--   * page: la huella de lo que se aprueba y no está en el tablero (qué se hace, las decisiones y los casos límite), tal como
--     salió en la página: un sí es de esa página, y no de la que se haga después.
--   * covers: solo los cinco permisos que un sí puede cubrir. Gastar dinero, publicar en producción, borrar datos
--     reales, dar acceso a datos personales y escribir a terceros no entran nunca, y la base tampoco los admite.
--   * Cerrada a los roles públicos como el resto del board (0024): la escribe y la lee el servidor.
--
-- Solo añade una tabla: no toca filas existentes. Idempotente: CREATE ... IF NOT EXISTS y DROP POLICY IF EXISTS.

CREATE TABLE IF NOT EXISTS block_approvals (
    id           BIGSERIAL PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects (project_id) ON DELETE CASCADE,
    block_id     TEXT NOT NULL CHECK (block_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$'),
    cases        JSONB NOT NULL CHECK (
        CASE WHEN jsonb_typeof(cases) = 'array' THEN jsonb_array_length(cases) BETWEEN 1 AND 50 ELSE false END
    ),
    covers       TEXT[] NOT NULL CHECK (
        cardinality(covers) > 0
        AND covers <@ ARRAY['push_branches', 'open_prs', 'merge_prs', 'deploy_test', 'reset_test_data']::text[]
    ),
    week_limit   INTEGER NOT NULL CHECK (week_limit BETWEEN 1 AND 100),
    page         TEXT NOT NULL CHECK (page ~ '^[0-9a-f]{32}$'),
    approved_by  TEXT NOT NULL,
    session_id   TEXT NOT NULL CHECK (session_id ~ '^[A-Za-z0-9_.:@/-]{1,128}$'),
    approved_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- El último sí de un bloque, que es el que cuenta.
CREATE INDEX IF NOT EXISTS idx_block_approvals_last ON block_approvals (project_id, block_id, id DESC);

COMMENT ON TABLE block_approvals IS
    'El sí de una persona a un bloque de casos de uso (UC-17801): sus casos con su huella, qué cubre y el límite de la semana. Vale el último.';

DO $$
DECLARE
    has_anon CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
    has_auth CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    ALTER TABLE public.block_approvals ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.block_approvals FROM PUBLIC;
    REVOKE ALL ON SEQUENCE public.block_approvals_id_seq FROM PUBLIC;
    IF has_anon THEN
        REVOKE ALL ON TABLE public.block_approvals FROM anon;
        REVOKE ALL ON SEQUENCE public.block_approvals_id_seq FROM anon;
    END IF;
    IF has_auth THEN
        REVOKE ALL ON TABLE public.block_approvals FROM authenticated;
        REVOKE ALL ON SEQUENCE public.block_approvals_id_seq FROM authenticated;
    END IF;
    IF has_anon AND has_auth THEN
        DROP POLICY IF EXISTS specbox_deny_anon_block_approvals ON public.block_approvals;
        CREATE POLICY specbox_deny_anon_block_approvals ON public.block_approvals
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
END
$$;
