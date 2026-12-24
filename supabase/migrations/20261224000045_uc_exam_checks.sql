-- SpecBox Engine — si el examen de una UC cambió después del sello (US-173 · UC-17303).
--
-- La 0044 guarda el sello: la huella de cada fichero del examen antes de programar. Al entregar, una orden
-- manda las huellas del commit de la entrega y el servidor las compara con el sello. Aquí queda lo último
-- comprobado, para que el panel lo enseñe a quien acepta. Tampoco llega nunca el contenido de un fichero.
--
-- Qué deja esta migración:
--   * uc_exam_checks: una fila por UC y repositorio, la de su última entrega comprobada: contra qué sello se
--     comparó (el primero, para que volver a sellar no esconda lo que cambió; seal_number es el del último, 0
--     sin sello), qué ficheros y criterios cambiaron, las marcas del sello, quién lo comprobó (developer de la
--     sesión) y cuándo (reloj de la base). on_github dice si los dos commits están en GitHub.
--   * fingerprint: la huella de lo que cambió, no del commit. Mientras sea la misma, vale lo que ya se vio.
--   * El nombre de un repositorio no distingue mayúsculas: un índice único deja una sola fila.
--   * uc_acceptances.exam_seen: {repositorio: fingerprint} de lo que la persona vio al aceptar. La escribe
--     solo el panel, como el resto de esa tabla (0029).
--   * Cerrada a los roles públicos como el resto del board (0024): la escribe el servidor y la lee también
--     el panel, con su rol de servicio.
--
-- Solo añade una tabla y una columna: no toca filas existentes. Idempotente: CREATE ... IF NOT EXISTS,
-- ADD COLUMN IF NOT EXISTS (con su CHECK dentro) y DROP POLICY IF EXISTS.

CREATE TABLE IF NOT EXISTS uc_exam_checks (
    project_id    TEXT NOT NULL,
    uc_id         TEXT NOT NULL,
    repo          TEXT NOT NULL CHECK (char_length(repo) BETWEEN 1 AND 200),
    commit_sha    TEXT NOT NULL CHECK (commit_sha ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    rule_version  TEXT NOT NULL CHECK (char_length(rule_version) BETWEEN 1 AND 64),
    seal_number   INTEGER NOT NULL CHECK (seal_number >= 0),
    seal_commit   TEXT NULL CHECK (seal_commit ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    sealed_at     TIMESTAMPTZ NULL,
    changed       BOOLEAN NOT NULL,
    fingerprint   TEXT NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    files         JSONB NOT NULL,
    marks         JSONB NOT NULL,
    criteria      JSONB NOT NULL,
    on_github     BOOLEAN NOT NULL,
    checked_by    TEXT NULL,
    checked_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((seal_number = 0) = (seal_commit IS NULL) AND (seal_number = 0) = (sealed_at IS NULL)),
    PRIMARY KEY (project_id, uc_id, repo),
    FOREIGN KEY (project_id, uc_id) REFERENCES use_cases (project_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uc_exam_checks_repo_key ON uc_exam_checks (project_id, uc_id, lower(repo));

COMMENT ON TABLE uc_exam_checks IS
    'La última entrega comprobada de cada repositorio de una UC (UC-17303): qué cambió del examen desde su sello.';

ALTER TABLE uc_acceptances ADD COLUMN IF NOT EXISTS exam_seen JSONB NULL
    CONSTRAINT uc_acceptances_exam_seen_check CHECK (jsonb_typeof(exam_seen) = 'object');

COMMENT ON COLUMN uc_acceptances.exam_seen IS
    'Los cambios del examen que la persona vio al aceptar (UC-17303): {repositorio: fingerprint}. La escribe solo el panel.';

DO $$
DECLARE
    has_anon CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
    has_auth CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    ALTER TABLE public.uc_exam_checks ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.uc_exam_checks FROM PUBLIC;
    IF has_anon THEN
        REVOKE ALL ON TABLE public.uc_exam_checks FROM anon;
    END IF;
    IF has_auth THEN
        REVOKE ALL ON TABLE public.uc_exam_checks FROM authenticated;
    END IF;
    IF has_anon AND has_auth THEN
        DROP POLICY IF EXISTS specbox_deny_anon_uc_exam_checks ON public.uc_exam_checks;
        CREATE POLICY specbox_deny_anon_uc_exam_checks ON public.uc_exam_checks
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
END
$$;
