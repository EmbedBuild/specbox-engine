---
paths:
  - "server/**"
  - "supabase/**"
  - "tests/test_*.py"
  - "tests/conftest.py"
  - "tests/_native_db.py"
---

# Servidor MCP

Qué ve y toca cada usuario del MCP alojado, el backend native y el contrato de rutas:
[doc/guides/engine/topologia.md](../../doc/guides/engine/topologia.md). Antes de tocar identidad, membresía o permisos
de la base, lee también [doc/security/threat-model.md](../../doc/security/threat-model.md).

- **En remoto ninguna tool lee ni escribe una ruta del cliente.** El cliente lee el fichero y pasa su contenido
  (parámetros `*_content`); el servidor no toca el disco de nadie.
- **Cada consulta del backend native filtra por `project_id`**, y leer un proyecto exige ser su miembro.
- **La credencial de la base solo vive en `SPECBOX_NATIVE_DSN`**: nunca en disco, en `meta.json` ni en una respuesta.
- **Una migración se escribe en `server/db/migrations/NNNN_<nombre>.sql`** y `python -m server.db.migration_twins --fix`
  crea su copia en `supabase/migrations/`, que es la que se aplica en producción. Sin `--fix` lo comprueba; las que solo
  existen en Supabase se declaran con su motivo en `server/db/migration_twins.yaml`.
- **La firma de una tool es un contrato** (`signature_globs` de `.claude/settings.json` cubre `server/tools/*.py`):
  cambiar sus parámetros pasa por el radio de impacto, y en «block» lo aprueba una persona.
- **Una tool nueva o retirada** cambia el inventario que publica el site (bloque `inventario` del CI local) y la
  plantilla de permisos ([doc/guides/permisos.md](../../doc/guides/permisos.md)).
- **Pruebas con Postgres** (marcador `native_db`, vía `tests/_native_db.py`): `docker compose -f docker-compose.dev.yml
  up -d` (puerto 55432; otro con `SPECBOX_NATIVE_PG_PORT`) y `uv run pytest -m native_db tests`. La pool se cierra en
  `tests/conftest.py` al acabar cada prueba (nunca `_pool = None`); un proyecto con organización se prepara con
  `seed_organization`; cada prueba tiene 120 s como mucho.
