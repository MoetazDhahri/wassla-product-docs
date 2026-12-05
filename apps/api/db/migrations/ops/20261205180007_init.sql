-- Up Migration
CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE ops.staff (
  id uuid PRIMARY KEY,
  phone_e164 text NOT NULL UNIQUE CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  role text NOT NULL CHECK (role IN ('ops_agent', 'ops_reviewer', 'compliance', 'admin', 'sandbox_operator')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ops.notes (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL,
  author_id uuid NOT NULL REFERENCES ops.staff (id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ops_notes_seller_idx ON ops.notes (seller_id, created_at DESC);

COMMENT ON SCHEMA ops IS 'Internal staff, notes and ops state owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS ops.notes;
DROP TABLE IF EXISTS ops.staff;
DROP SCHEMA IF EXISTS ops;
