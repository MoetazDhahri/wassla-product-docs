-- Up Migration
CREATE TABLE money.dispute_appeals (
  id uuid PRIMARY KEY,
  dispute_id uuid NOT NULL REFERENCES money.disputes (id) ON DELETE CASCADE,
  side text NOT NULL CHECK (side IN ('BUYER', 'SELLER')),
  requested_by uuid,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewer_id uuid,
  assigned_at timestamptz,
  decided_at timestamptz,
  outcome text,
  UNIQUE (dispute_id, side)
);

CREATE INDEX dispute_appeals_dispute_idx ON money.dispute_appeals (dispute_id, created_at);
CREATE INDEX dispute_appeals_reviewer_idx ON money.dispute_appeals (reviewer_id);

-- Down Migration
DROP INDEX IF EXISTS money.dispute_appeals_reviewer_idx;
DROP INDEX IF EXISTS money.dispute_appeals_dispute_idx;
DROP TABLE IF EXISTS money.dispute_appeals;
