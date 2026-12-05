-- Up Migration
CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE audit.entries (
  id bigserial PRIMARY KEY,
  actor_type text NOT NULL CHECK (actor_type IN ('seller', 'buyer', 'staff', 'agent', 'system', 'partner')),
  actor_id text,
  action text NOT NULL,
  subject_type text,
  subject_id text,
  outcome text NOT NULL CHECK (outcome IN ('success', 'failure', 'denied')),
  summary text NOT NULL DEFAULT '',
  trace_id text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_entries_subject_period_idx
  ON audit.entries (subject_type, subject_id, occurred_at DESC);
CREATE INDEX audit_entries_actor_period_idx
  ON audit.entries (actor_type, actor_id, occurred_at DESC);

CREATE FUNCTION audit.reject_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit.entries is append-only';
END;
$$;

CREATE TRIGGER audit_entries_append_only
BEFORE UPDATE OR DELETE ON audit.entries
FOR EACH ROW
EXECUTE FUNCTION audit.reject_mutation();

COMMENT ON SCHEMA audit IS 'Append-only audit trail owned by P2.';

-- Down Migration
DROP TRIGGER IF EXISTS audit_entries_append_only ON audit.entries;
DROP FUNCTION IF EXISTS audit.reject_mutation();
DROP TABLE IF EXISTS audit.entries;
DROP SCHEMA IF EXISTS audit;
