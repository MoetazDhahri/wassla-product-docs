-- Up Migration
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wassla_app') THEN
    RAISE EXCEPTION 'wassla_app role is missing; run infra/postgres/init/01-app-role.sql first';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA links TO wassla_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA links TO wassla_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA links TO wassla_app;

ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA links
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wassla_app;

ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA links
GRANT USAGE, SELECT ON SEQUENCES TO wassla_app;

REVOKE CREATE ON SCHEMA links FROM wassla_app;

-- Down Migration
ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA links
REVOKE ALL ON TABLES FROM wassla_app;
ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA links
REVOKE ALL ON SEQUENCES FROM wassla_app;
REVOKE ALL ON ALL TABLES IN SCHEMA links FROM wassla_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA links FROM wassla_app;
REVOKE ALL ON SCHEMA links FROM wassla_app;
