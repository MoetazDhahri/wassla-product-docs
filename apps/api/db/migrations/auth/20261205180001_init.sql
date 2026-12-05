-- Up Migration
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  phone_e164 text NOT NULL UNIQUE CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  display_name text NOT NULL DEFAULT '',
  language text NOT NULL DEFAULT 'ar-TN' CHECK (language IN ('ar-TN', 'fr', 'en')),
  kyc_level text NOT NULL DEFAULT 'L0' CHECK (kyc_level IN ('L0', 'L1', 'L2', 'L3')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth.otp_challenges (
  id uuid PRIMARY KEY,
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX otp_challenges_phone_created_idx
  ON auth.otp_challenges (phone_e164, created_at DESC);

CREATE TABLE auth.sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  device_id text,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_idx ON auth.sessions (user_id);
CREATE INDEX sessions_expires_idx ON auth.sessions (expires_at);

COMMENT ON SCHEMA auth IS 'Identity, OTP and session state owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS auth.sessions;
DROP TABLE IF EXISTS auth.otp_challenges;
DROP TABLE IF EXISTS auth.users;
DROP SCHEMA IF EXISTS auth;
