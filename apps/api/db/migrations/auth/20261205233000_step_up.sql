-- Up Migration
CREATE TABLE auth.step_up_requests (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL UNIQUE REFERENCES auth.otp_challenges (id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('WITHDRAWAL', 'CARD_REVEAL', 'CONSENT', 'AUTO_PAYOUT')),
  amount_minor bigint CHECK (amount_minor IS NULL OR amount_minor >= 0),
  currency text CHECK (currency IS NULL OR currency IN ('EUR', 'TND')),
  biometric_required boolean NOT NULL DEFAULT false,
  biometric_verified boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ISSUED', 'CONSUMED', 'EXPIRED')),
  proof_hash text UNIQUE,
  issued_at timestamptz,
  expires_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX step_up_requests_user_status_idx
  ON auth.step_up_requests (user_id, status, created_at DESC);

CREATE INDEX step_up_requests_proof_idx
  ON auth.step_up_requests (proof_hash)
  WHERE proof_hash IS NOT NULL;

-- Down Migration
DROP TABLE IF EXISTS auth.step_up_requests;
