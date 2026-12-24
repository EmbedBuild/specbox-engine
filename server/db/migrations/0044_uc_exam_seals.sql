-- SpecBox Engine — el sello del examen de una UC (US-173 · UC-17302).
--
-- El examen de una UC son los ficheros que dicen si está bien: sus pruebas, los pasos compartidos, el
-- contrato, el CI local, la configuración de las pruebas y las guardas. Antes de programar, una orden
-- manda al servidor la huella (id de blob de git) de cada uno. Aquí se guarda ese sello, para poder decir
-- después si el examen cambió mientras se programaba. Nunca llega el contenido de un fichero.
--
-- Qué deja esta migración:
--   * uc_exam_seals: un sello por fila, con el repositorio, el commit, la versión de la regla que eligió
--     los ficheros, las huellas, los criterios vigentes al sellar, quién (developer de la sesión) y cuándo
--     (reloj de la base). Solo se añade: volver a sellar deja la fila anterior como estaba.
--   * number: 1 el primer sello de esa UC en ese repositorio, 2 el siguiente… Vale el último, y desde el
--     segundo hace falta un motivo.
--   * code_files: las rutas del código que ya estaba en la rama al sellar. Si hay alguna, el sello es tardío.
--   * Que un sello haya caducado (los criterios cambiaron después) se calcula al leer (server/examen.py).
--   * Cerrada a los roles públicos como el resto del board (0024): la escribe y la lee el servidor.
--
-- Solo añade una tabla: no toca filas existentes. Idempotente: CREATE ... IF NOT EXISTS y
-- DROP POLICY IF EXISTS.

CREATE TABLE IF NOT EXISTS uc_exam_seals (
    id            BIGSERIAL PRIMARY KEY,
    project_id    TEXT NOT NULL,
    uc_id         TEXT NOT NULL,
    repo          TEXT NOT NULL CHECK (char_length(repo) BETWEEN 1 AND 200),
    number        INTEGER NOT NULL CHECK (number >= 1),
    commit_sha    TEXT NOT NULL CHECK (commit_sha ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    rule_version  TEXT NOT NULL CHECK (char_length(rule_version) BETWEEN 1 AND 64),
    fingerprint   TEXT NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    files         JSONB NOT NULL,
    code_files    JSONB NOT NULL DEFAULT '[]'::jsonb,
    criteria      JSONB NOT NULL,
    reason        TEXT NULL CHECK (reason IS NULL OR char_length(reason) BETWEEN 10 AND 500),
    sealed_by     TEXT NULL,
    sealed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (number = 1 OR reason IS NOT NULL),
    UNIQUE (project_id, uc_id, repo, number),
    FOREIGN KEY (project_id, uc_id) REFERENCES use_cases (project_id, id) ON DELETE CASCADE
);

COMMENT ON TABLE uc_exam_seals IS
    'Sellos del examen de una UC (UC-17302): las huellas de git de sus ficheros. Vale el último por repositorio.';

DO $$
DECLARE
    has_anon CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
    has_auth CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    ALTER TABLE public.uc_exam_seals ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.uc_exam_seals FROM PUBLIC;
    REVOKE ALL ON SEQUENCE public.uc_exam_seals_id_seq FROM PUBLIC;
    IF has_anon THEN
        REVOKE ALL ON TABLE public.uc_exam_seals FROM anon;
        REVOKE ALL ON SEQUENCE public.uc_exam_seals_id_seq FROM anon;
    END IF;
    IF has_auth THEN
        REVOKE ALL ON TABLE public.uc_exam_seals FROM authenticated;
        REVOKE ALL ON SEQUENCE public.uc_exam_seals_id_seq FROM authenticated;
    END IF;
    IF has_anon AND has_auth THEN
        DROP POLICY IF EXISTS specbox_deny_anon_uc_exam_seals ON public.uc_exam_seals;
        CREATE POLICY specbox_deny_anon_uc_exam_seals ON public.uc_exam_seals
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
END
$$;
