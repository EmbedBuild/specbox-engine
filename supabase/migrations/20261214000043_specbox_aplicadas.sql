-- US-165 · UC-16504: el registro de las migraciones aplicadas en producción.
--
-- Una fila por migración de la cadena (engine, cloud y projects) que tiene producción: la marca
-- `specbox-local registro iniciar` (la cadena reconciliada, una sola vez, origen «reconciliada») y la apunta
-- `specbox-local aplicar` (cada migración ensayada en local, origen «aplicar», con el recibo del ensayo), en la misma
-- transacción que la aplica. `specbox-local pendientes` lo compara con la cadena de origin/main.
--
-- Solo existe en la cadena de Supabase: no es esquema del tablero (server/db/migration_twins.yaml). Va en
-- supabase_migrations porque ese esquema ya está en la copia de cada 6 horas; el nombre no choca con
-- schema_migrations, la tabla de la CLI de Supabase. Sin `IF NOT EXISTS` en la tabla: un segundo `registro iniciar`
-- tiene que fallar. Nadie más que postgres la lee ni la escribe (por ssh en el VPS).

CREATE SCHEMA IF NOT EXISTS supabase_migrations;

CREATE TABLE supabase_migrations.specbox_aplicadas (
  repo        text        NOT NULL CHECK (repo IN ('engine', 'cloud', 'projects')),
  -- Relativa a su repo (supabase/migrations/<fichero>.sql): nunca una ruta de la máquina que la aplicó.
  ruta        text        NOT NULL CHECK (ruta ~ '^[^/].*\.sql$' AND ruta !~ '(^|/)\.\.(/|$)'),
  -- sha256 de los bytes aplicados.
  huella      text        NOT NULL CHECK (huella ~ '^[0-9a-f]{64}$'),
  -- La hora de la base, no la de quien la aplica.
  aplicada_en timestamptz NOT NULL DEFAULT now(),
  origen      text        NOT NULL CHECK (origen IN ('reconciliada', 'aplicar')),
  -- El recibo del ensayo (sin rutas de la máquina): lo lleva toda migración aplicada con `aplicar`.
  recibo      jsonb       CHECK (recibo IS NULL OR jsonb_typeof(recibo) = 'object'),
  PRIMARY KEY (repo, ruta),
  CONSTRAINT specbox_aplicadas_aplicar_con_recibo CHECK (origen = 'reconciliada' OR recibo IS NOT NULL)
);

COMMENT ON TABLE supabase_migrations.specbox_aplicadas IS
  'Migraciones de engine, cloud y projects aplicadas en esta base (US-165). La escriben specbox-local registro iniciar y aplicar.';

ALTER TABLE supabase_migrations.specbox_aplicadas ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON SCHEMA supabase_migrations FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE supabase_migrations.specbox_aplicadas FROM PUBLIC, anon, authenticated, service_role;
