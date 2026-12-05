-- Up Migration
CREATE TABLE platform.api_keys (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  key_prefix text NOT NULL,
  scopes text[] NOT NULL CHECK (cardinality(scopes) > 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

CREATE INDEX api_keys_seller_created_idx
  ON platform.api_keys (seller_id, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS platform.api_keys;
