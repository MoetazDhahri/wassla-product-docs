-- Up Migration
ALTER TABLE auth.otp_challenges
  ADD COLUMN device_id text,
  ADD COLUMN purpose text NOT NULL DEFAULT 'login',
  ADD COLUMN locked_until timestamptz;

ALTER TABLE auth.otp_challenges
  ADD CONSTRAINT otp_challenges_purpose_check CHECK (
    purpose IN ('login', 'step_up', 'consent', 'payout', 'card_secret')
  );

CREATE INDEX otp_challenges_phone_purpose_created_idx
  ON auth.otp_challenges (phone_e164, purpose, created_at DESC);

CREATE INDEX otp_challenges_device_created_idx
  ON auth.otp_challenges (device_id, created_at DESC)
  WHERE device_id IS NOT NULL;

-- Down Migration
DROP INDEX IF EXISTS auth.otp_challenges_device_created_idx;
DROP INDEX IF EXISTS auth.otp_challenges_phone_purpose_created_idx;
ALTER TABLE auth.otp_challenges DROP CONSTRAINT IF EXISTS otp_challenges_purpose_check;
ALTER TABLE auth.otp_challenges DROP COLUMN IF EXISTS locked_until;
ALTER TABLE auth.otp_challenges DROP COLUMN IF EXISTS purpose;
ALTER TABLE auth.otp_challenges DROP COLUMN IF EXISTS device_id;
