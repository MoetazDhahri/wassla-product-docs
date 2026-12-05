-- Up Migration
CREATE SCHEMA IF NOT EXISTS risk;

CREATE TABLE risk.rules (
  id text PRIMARY KEY,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  threshold jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE risk.cases (
  id uuid PRIMARY KEY,
  subject_type text NOT NULL CHECK (subject_type IN ('order', 'user', 'payout', 'device')),
  subject_id text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLEARED', 'HELD', 'BLOCKED')),
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX risk_cases_status_created_idx ON risk.cases (status, created_at);
CREATE INDEX risk_cases_subject_idx ON risk.cases (subject_type, subject_id);

COMMENT ON SCHEMA risk IS 'Risk rules and review cases owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS risk.cases;
DROP TABLE IF EXISTS risk.rules;
DROP SCHEMA IF EXISTS risk;
