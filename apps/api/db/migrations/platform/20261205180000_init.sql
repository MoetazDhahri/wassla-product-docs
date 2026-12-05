-- Up Migration
CREATE SCHEMA IF NOT EXISTS platform;

CREATE TABLE platform.app_metadata (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform.seed_runs (
  seed_name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON SCHEMA platform IS 'Cross-cutting platform metadata owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS platform.seed_runs;
DROP TABLE IF EXISTS platform.app_metadata;
DROP SCHEMA IF EXISTS platform;
