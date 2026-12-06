-- Up Migration
ALTER TABLE money.disputes
  ADD COLUMN response_due_at timestamptz,
  ADD COLUMN seller_responded_at timestamptz,
  ADD COLUMN seller_no_response_at timestamptz;

CREATE TABLE money.dispute_evidence (
  id uuid PRIMARY KEY,
  dispute_id uuid NOT NULL REFERENCES money.disputes (id) ON DELETE CASCADE,
  author_type text NOT NULL CHECK (author_type IN ('BUYER', 'SELLER', 'OPS')),
  author_id uuid,
  note text,
  file_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dispute_evidence_has_content CHECK (
    (note IS NOT NULL AND char_length(note) BETWEEN 1 AND 2000)
    OR jsonb_array_length(file_ids) > 0
  )
);

CREATE INDEX dispute_evidence_dispute_idx
  ON money.dispute_evidence (dispute_id, created_at);

-- Down Migration
DROP INDEX IF EXISTS money.dispute_evidence_dispute_idx;
DROP TABLE IF EXISTS money.dispute_evidence;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS seller_no_response_at;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS seller_responded_at;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS response_due_at;
