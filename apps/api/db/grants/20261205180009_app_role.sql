-- Up Migration
-- Runtime role grants. Run after every module migration folder. Migrations and
-- seeds use wassla_migrator; the API connects as wassla_app and can only do DML.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wassla_app') THEN
    RAISE EXCEPTION 'wassla_app role is missing; run infra/postgres/init/01-app-role.sql first';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
TO wassla_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
TO wassla_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
TO wassla_app;

ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wassla_app;

ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
GRANT USAGE, SELECT ON SEQUENCES TO wassla_app;

REVOKE CREATE ON SCHEMA
  platform, auth, kyc, risk, disputes, documents, audit, ops, billing
FROM wassla_app;

-- Down Migration
DO $$
DECLARE
  schema_name text;
BEGIN
  FOREACH schema_name IN ARRAY ARRAY[
    'platform', 'auth', 'kyc', 'risk', 'disputes', 'documents', 'audit', 'ops', 'billing'
  ]
  LOOP
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA %I REVOKE ALL ON TABLES FROM wassla_app', schema_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE wassla_migrator IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM wassla_app', schema_name);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM wassla_app', schema_name);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM wassla_app', schema_name);
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM wassla_app', schema_name);
  END LOOP;
END
$$;
