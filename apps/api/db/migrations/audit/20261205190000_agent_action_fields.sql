-- Up Migration
ALTER TABLE audit.entries ADD COLUMN tool text;
ALTER TABLE audit.entries ADD COLUMN model_version text;

ALTER TABLE audit.entries
  ADD CONSTRAINT audit_agent_action_fields CHECK (
    (actor_type = 'agent' AND tool IS NOT NULL AND model_version IS NOT NULL)
    OR (actor_type <> 'agent' AND tool IS NULL AND model_version IS NULL)
  );

CREATE INDEX audit_entries_action_period_idx
  ON audit.entries (action, occurred_at DESC);

-- Down Migration
DROP INDEX IF EXISTS audit.audit_entries_action_period_idx;
ALTER TABLE audit.entries DROP CONSTRAINT IF EXISTS audit_agent_action_fields;
ALTER TABLE audit.entries DROP COLUMN IF EXISTS model_version;
ALTER TABLE audit.entries DROP COLUMN IF EXISTS tool;
