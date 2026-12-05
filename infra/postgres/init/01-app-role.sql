-- Local and CI bootstrap only. These are disposable development credentials.
-- The application uses wassla_app; migrations and seeds use wassla_migrator.
-- Apply with: pnpm --filter @wassla/api db:bootstrap

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wassla_app') THEN
    CREATE ROLE wassla_app LOGIN PASSWORD 'wassla_app_local';
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO wassla_app', current_database());
END
$$;

-- The app role must never create objects in public or any module schema.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM wassla_app;
GRANT USAGE ON SCHEMA public TO wassla_app;
