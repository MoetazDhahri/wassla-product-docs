-- Up Migration
CREATE TABLE auth.account_members (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'operator', 'viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  invited_by uuid REFERENCES auth.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seller_id, user_id)
);

CREATE INDEX account_members_user_idx ON auth.account_members (user_id, status);
CREATE INDEX account_members_seller_idx ON auth.account_members (seller_id, status);

-- Down Migration
DROP INDEX IF EXISTS auth.account_members_seller_idx;
DROP INDEX IF EXISTS auth.account_members_user_idx;
DROP TABLE IF EXISTS auth.account_members;
