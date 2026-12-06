-- Up Migration
CREATE TABLE auth.devices (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  device_key_hash text NOT NULL UNIQUE,
  name text,
  platform text,
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'REVOKED')),
  bound_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX devices_user_status_idx
  ON auth.devices (user_id, status, bound_at DESC);

-- Down Migration
DROP TABLE IF EXISTS auth.devices;
