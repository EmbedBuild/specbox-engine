-- SpecBox Engine — la pasada por riesgo al fusionar una historia (US-149 · UC-14902).
--
-- Al fusionar la última UC de una historia, una regla determinista (sin LLM) decide si el cambio
-- entero de la historia toca riesgo: un contrato de API, una migración, una política de acceso, un
-- cambio de permisos, una llamada de pagos o un borrado de datos. Sin riesgo, el tablero lo registra
-- con la versión de la regla y los ficheros mirados; con riesgo, hay una sola revisión por historia.
--
-- Qué deja esta migración:
--   * story_risk_checks: cada «sin riesgo» registrado (vale el último) y la revisión única por riesgo
--     de la historia, con quién (developer y sesión de Claude Code), cuándo, la versión de la regla,
--     los ficheros, lo que activó la regla y, al terminar la revisión, sus hallazgos.
--   * Un índice único parcial: una sola fila «riesgo» por historia. Dos intentos a la vez reservan
--     una sola revisión (INSERT … ON CONFLICT DO NOTHING); el segundo lee la que ya había.
--   * Cerrada a los roles públicos como el resto del board (0024): la escribe y la lee el servidor.
--
-- Solo añade una tabla: no toca filas existentes. Idempotente: CREATE ... IF NOT EXISTS y
-- DROP POLICY IF EXISTS.

CREATE TABLE IF NOT EXISTS story_risk_checks (
    id            BIGSERIAL PRIMARY KEY,
    project_id    TEXT NOT NULL,
    us_id         TEXT NOT NULL,
    verdict       TEXT NOT NULL CHECK (verdict IN ('sin_riesgo', 'riesgo')),
    rule_version  TEXT NOT NULL CHECK (char_length(rule_version) BETWEEN 1 AND 64),
    files         JSONB NOT NULL DEFAULT '[]'::jsonb,
    triggers      JSONB NOT NULL DEFAULT '[]'::jsonb,
    findings      JSONB NULL,
    checked_by    TEXT NULL,
    session_id    TEXT NULL CHECK (session_id IS NULL OR session_id ~ '^[A-Za-z0-9_.:@/-]{1,128}$'),
    checked_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at   TIMESTAMPTZ NULL,
    CHECK (verdict = 'riesgo' OR (findings IS NULL AND reviewed_at IS NULL)),
    FOREIGN KEY (project_id, us_id) REFERENCES user_stories (project_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_story_risk_checks_one_review
    ON story_risk_checks (project_id, us_id) WHERE verdict = 'riesgo';

CREATE INDEX IF NOT EXISTS idx_story_risk_checks_story
    ON story_risk_checks (project_id, us_id, checked_at DESC, id DESC);

COMMENT ON TABLE story_risk_checks IS
    'La pasada por riesgo al fusionar una historia (UC-14902): los «sin riesgo» (vale el último) y la revisión única por riesgo con sus hallazgos.';

DO $$
DECLARE
    has_anon CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
    has_auth CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    ALTER TABLE public.story_risk_checks ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.story_risk_checks FROM PUBLIC;
    REVOKE ALL ON SEQUENCE public.story_risk_checks_id_seq FROM PUBLIC;
    IF has_anon THEN
        REVOKE ALL ON TABLE public.story_risk_checks FROM anon;
        REVOKE ALL ON SEQUENCE public.story_risk_checks_id_seq FROM anon;
    END IF;
    IF has_auth THEN
        REVOKE ALL ON TABLE public.story_risk_checks FROM authenticated;
        REVOKE ALL ON SEQUENCE public.story_risk_checks_id_seq FROM authenticated;
    END IF;
    IF has_anon AND has_auth THEN
        DROP POLICY IF EXISTS specbox_deny_anon_story_risk_checks ON public.story_risk_checks;
        CREATE POLICY specbox_deny_anon_story_risk_checks ON public.story_risk_checks
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
END
$$;
