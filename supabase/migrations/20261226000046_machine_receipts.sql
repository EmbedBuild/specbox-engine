-- SpecBox Engine: las claves de los equipos y los recibos que firman (US-174 · UC-17401).
--
-- Un recibo dice qué pasó al ejecutar el CI de una UC en una copia limpia: qué commit, qué bloques y qué
-- criterios pasaron. Lo firma la clave Ed25519 de un equipo, y solo vale si una persona autorizó esa clave en
-- ese proyecto. Aquí se guardan las claves públicas y los recibos. La clave privada no sale nunca del equipo, y
-- tampoco llegan código ni salida de las pruebas: el servidor rechaza cualquier campo que no conoce.
--
-- Qué deja esta migración:
--   * verifiers: una clave pública por equipo y proyecto, con su huella, quién la pidió y su estado. El servidor
--     solo añade pendientes. Autorizar y revocar es del panel, con su rol de servicio y tras comprobar que la
--     persona administra el proyecto; ninguna tool lo hace (tests/test_uc_17401_verificador.py lo comprueba).
--   * uc_receipts: un recibo por fila, con el texto firmado tal cual (body) y su firma, para poder comprobarla
--     otra vez. El mismo texto dos veces es una sola fila (digest). Solo se añade: la escribe el servidor.
--   * ac_text_hash(): la huella del texto de un criterio, sin espacios repetidos ni en los extremos.
--   * v_ac_machine_receipt: qué criterios están firmados y por qué recibo. La regla vive solo aquí, y la leen
--     el servidor y el panel. Cuenta el último recibo de cada repositorio de la UC: un criterio está firmado si
--     pasa en alguno de ellos que esté en verde, con el texto que tiene hoy, y ninguno lo da por fallido.
--     Revocar una clave no toca lo que ya firmó: la validez se decidió al recibirlo.
--   * Todo cerrado a los roles públicos, como el resto del board (0024).
--
-- Solo añade: no toca filas existentes. Idempotente: CREATE ... IF NOT EXISTS, CREATE OR REPLACE y
-- DROP POLICY IF EXISTS.

CREATE TABLE IF NOT EXISTS verifiers (
    project_id     TEXT NOT NULL REFERENCES projects (project_id) ON DELETE CASCADE,
    fingerprint    TEXT NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
    public_key     TEXT NOT NULL CHECK (public_key ~ '^[A-Za-z0-9_-]{43}$'),
    name           TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    state          TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'authorized', 'revoked')),
    requested_by   TEXT NULL,
    requested_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    authorized_by  TEXT NULL,
    authorized_at  TIMESTAMPTZ NULL,
    revoked_by     TEXT NULL,
    revoked_at     TIMESTAMPTZ NULL,
    CHECK (state <> 'pending' OR (authorized_at IS NULL AND revoked_at IS NULL)),
    CHECK (state <> 'authorized' OR (authorized_at IS NOT NULL AND revoked_at IS NULL)),
    CHECK (state <> 'revoked' OR revoked_at IS NOT NULL),
    PRIMARY KEY (project_id, fingerprint)
);

COMMENT ON TABLE verifiers IS
    'Las claves públicas de los equipos que firman recibos (UC-17401). El servidor solo añade pendientes; autoriza y revoca el panel.';

-- project_id lleva su propia clave foránea para que borrar un proyecto se lleve los recibos antes de que se
-- compruebe la del verificador, sea cual sea el orden de los triggers.
CREATE TABLE IF NOT EXISTS uc_receipts (
    id           BIGSERIAL PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects (project_id) ON DELETE CASCADE,
    uc_id        TEXT NOT NULL,
    repo         TEXT NOT NULL CHECK (char_length(repo) BETWEEN 1 AND 200),
    commit_sha   TEXT NOT NULL CHECK (commit_sha ~ '^([0-9a-f]{40}|[0-9a-f]{64})$'),
    digest       TEXT NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
    body         TEXT NOT NULL,
    signature    TEXT NOT NULL,
    verifier     TEXT NOT NULL,
    green        BOOLEAN NOT NULL,
    started_at   TIMESTAMPTZ NOT NULL,
    duration_s   DOUBLE PRECISION NOT NULL CHECK (duration_s BETWEEN 0 AND 86400),
    version      TEXT NOT NULL CHECK (char_length(version) BETWEEN 1 AND 64),
    blocks       JSONB NOT NULL,
    criteria     JSONB NOT NULL,
    neighbors    JSONB NOT NULL,
    sent_by      TEXT NULL,
    received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, digest),
    FOREIGN KEY (project_id, uc_id) REFERENCES use_cases (project_id, id) ON DELETE CASCADE,
    FOREIGN KEY (project_id, verifier) REFERENCES verifiers (project_id, fingerprint)
);

-- El último de cada repositorio, que es lo que mira la vista.
CREATE INDEX IF NOT EXISTS idx_uc_receipts_last ON uc_receipts (project_id, uc_id, lower(repo), id DESC);
-- La fecha del último recibo de cada equipo, para el panel.
CREATE INDEX IF NOT EXISTS idx_uc_receipts_verifier ON uc_receipts (project_id, verifier, received_at DESC);

COMMENT ON TABLE uc_receipts IS
    'Los recibos firmados por un equipo autorizado (UC-17401): el texto firmado, su firma y lo que dice. Solo se añade.';

CREATE OR REPLACE FUNCTION ac_text_hash(text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
    SELECT encode(sha256(convert_to(btrim(regexp_replace($1, '\s+', ' ', 'g')), 'UTF8')), 'hex')
$$;

COMMENT ON FUNCTION ac_text_hash(text) IS
    'La huella del texto de un criterio (UC-17401): sha256 sin espacios repetidos ni en los extremos.';

-- CREATE OR REPLACE VIEW borra las opciones de la vista: se repite security_invoker (0023).
CREATE OR REPLACE VIEW v_ac_machine_receipt WITH (security_invoker = on) AS
SELECT ac.project_id,
       ac.uc_id,
       ac.ac_id,
       r.id IS NOT NULL AS signed,
       r.id AS receipt_id,
       r.verifier,
       v.name AS machine,
       r.repo,
       r.commit_sha,
       r.started_at AS signed_at
FROM acceptance_criteria ac
LEFT JOIN LATERAL (
    SELECT said.*
    FROM (
        SELECT last.id, last.verifier, last.repo, last.commit_sha, last.started_at, last.green,
               c.value ->> 'result' AS result,
               c.value ->> 'text_hash' AS text_hash,
               bool_or(c.value ->> 'result' = 'failed') OVER () AS failed_somewhere
        FROM (
            SELECT DISTINCT ON (lower(u.repo))
                   u.id, u.verifier, u.repo, u.commit_sha, u.started_at, u.green, u.criteria
            FROM uc_receipts u
            WHERE u.project_id = ac.project_id AND u.uc_id = ac.uc_id
            ORDER BY lower(u.repo), u.id DESC
        ) last
        CROSS JOIN LATERAL jsonb_array_elements(last.criteria) c
        WHERE c.value ->> 'id' = ac.ac_id
    ) said
    WHERE said.green
      AND said.result = 'passed'
      AND said.text_hash = ac_text_hash(ac.text)
      AND NOT said.failed_somewhere
    ORDER BY said.id DESC
    LIMIT 1
) r ON true
LEFT JOIN verifiers v ON v.project_id = ac.project_id AND v.fingerprint = r.verifier;

COMMENT ON VIEW v_ac_machine_receipt IS
    'Qué criterios firmó un equipo y con qué recibo (UC-17401): la única regla de «firmado», con el último recibo de cada repositorio.';

DO $$
DECLARE
    has_anon CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon');
    has_auth CONSTANT boolean := EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated');
BEGIN
    ALTER TABLE public.verifiers ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.uc_receipts ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.verifiers, public.uc_receipts, public.v_ac_machine_receipt FROM PUBLIC;
    REVOKE ALL ON SEQUENCE public.uc_receipts_id_seq FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.ac_text_hash(text) FROM PUBLIC;
    IF has_anon THEN
        REVOKE ALL ON TABLE public.verifiers, public.uc_receipts, public.v_ac_machine_receipt FROM anon;
        REVOKE ALL ON SEQUENCE public.uc_receipts_id_seq FROM anon;
        REVOKE ALL ON FUNCTION public.ac_text_hash(text) FROM anon;
    END IF;
    IF has_auth THEN
        REVOKE ALL ON TABLE public.verifiers, public.uc_receipts, public.v_ac_machine_receipt FROM authenticated;
        REVOKE ALL ON SEQUENCE public.uc_receipts_id_seq FROM authenticated;
        REVOKE ALL ON FUNCTION public.ac_text_hash(text) FROM authenticated;
    END IF;
    IF has_anon AND has_auth THEN
        DROP POLICY IF EXISTS specbox_deny_anon_verifiers ON public.verifiers;
        CREATE POLICY specbox_deny_anon_verifiers ON public.verifiers
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
        DROP POLICY IF EXISTS specbox_deny_anon_uc_receipts ON public.uc_receipts;
        CREATE POLICY specbox_deny_anon_uc_receipts ON public.uc_receipts
            AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        GRANT SELECT ON public.v_ac_machine_receipt TO service_role;
        GRANT EXECUTE ON FUNCTION public.ac_text_hash(text) TO service_role;
    END IF;
END
$$;
