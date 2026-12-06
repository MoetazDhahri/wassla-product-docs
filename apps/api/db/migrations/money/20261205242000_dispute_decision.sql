-- Up Migration
ALTER TABLE money.disputes
  ADD COLUMN decision_reason_code text,
  ADD COLUMN decision_evidence_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN reviewer_id uuid,
  ADD COLUMN decision_note text,
  ADD COLUMN overdue_alerted_at timestamptz;

-- Down Migration
ALTER TABLE money.disputes DROP COLUMN IF EXISTS overdue_alerted_at;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS decision_note;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS reviewer_id;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS decision_evidence_ids;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS decision_reason_code;
