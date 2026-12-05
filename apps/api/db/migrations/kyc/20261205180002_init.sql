-- Up Migration
CREATE SCHEMA IF NOT EXISTS kyc;

CREATE TABLE kyc.cases (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('L1', 'L2', 'L3')),
  status text NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewer_id uuid,
  reason_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kyc_cases_status_submitted_idx ON kyc.cases (status, submitted_at);
CREATE INDEX kyc_cases_user_idx ON kyc.cases (user_id);

CREATE TABLE kyc.documents (
  id uuid PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES kyc.cases (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('ID_FRONT', 'ID_BACK', 'SELFIE', 'RIB', 'COMPANY_DOCUMENT', 'ACTIVITY_PROOF')),
  storage_key text NOT NULL UNIQUE,
  content_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  scan_status text NOT NULL DEFAULT 'QUARANTINED' CHECK (scan_status IN ('QUARANTINED', 'CLEAN', 'REJECTED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kyc_documents_case_idx ON kyc.documents (case_id);

CREATE TABLE kyc.payout_accounts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  rib_ciphertext text NOT NULL,
  holder_name text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);

CREATE INDEX kyc_payout_accounts_user_idx ON kyc.payout_accounts (user_id);

COMMENT ON SCHEMA kyc IS 'KYC cases, document references and payout accounts owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS kyc.payout_accounts;
DROP TABLE IF EXISTS kyc.documents;
DROP TABLE IF EXISTS kyc.cases;
DROP SCHEMA IF EXISTS kyc;
