-- Up Migration
ALTER TABLE kyc.payout_accounts
  ADD COLUMN name_match_score numeric(4, 3)
    CHECK (name_match_score IS NULL OR (name_match_score >= 0 AND name_match_score <= 1)),
  ADD COLUMN ownership_decision text
    CHECK (ownership_decision IS NULL OR ownership_decision IN ('MATCH', 'REVIEW', 'REJECT')),
  ADD COLUMN checked_at timestamptz;

CREATE INDEX kyc_payout_accounts_user_status_idx
  ON kyc.payout_accounts (user_id, status);

-- Down Migration
DROP INDEX IF EXISTS kyc.kyc_payout_accounts_user_status_idx;
ALTER TABLE kyc.payout_accounts DROP COLUMN IF EXISTS checked_at;
ALTER TABLE kyc.payout_accounts DROP COLUMN IF EXISTS ownership_decision;
ALTER TABLE kyc.payout_accounts DROP COLUMN IF EXISTS name_match_score;
