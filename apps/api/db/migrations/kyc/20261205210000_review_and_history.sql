-- Up Migration
ALTER TABLE kyc.documents
  ADD COLUMN review_status text NOT NULL DEFAULT 'PENDING'
    CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  ADD COLUMN reason_code text,
  ADD COLUMN reviewed_by uuid,
  ADD COLUMN reviewed_at timestamptz;

CREATE INDEX kyc_documents_review_status_idx
  ON kyc.documents (review_status);

CREATE TABLE kyc.level_history (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  from_level text NOT NULL CHECK (from_level IN ('L0', 'L1', 'L2', 'L3')),
  to_level text NOT NULL CHECK (to_level IN ('L0', 'L1', 'L2', 'L3')),
  reviewer_id uuid,
  reason_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kyc_level_history_user_created_idx
  ON kyc.level_history (user_id, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS kyc.level_history;
DROP INDEX IF EXISTS kyc.kyc_documents_review_status_idx;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS reviewed_at;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS reviewed_by;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS reason_code;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS review_status;
