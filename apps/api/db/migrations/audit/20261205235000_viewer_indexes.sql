-- Up Migration
CREATE INDEX IF NOT EXISTS audit_entries_occurred_idx
  ON audit.entries (occurred_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS audit_entries_action_occurred_idx
  ON audit.entries (action, occurred_at DESC);

-- Down Migration
DROP INDEX IF EXISTS audit.audit_entries_occurred_idx;
DROP INDEX IF EXISTS audit.audit_entries_action_occurred_idx;
