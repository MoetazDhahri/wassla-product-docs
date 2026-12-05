-- Up Migration
CREATE SCHEMA IF NOT EXISTS links;

COMMENT ON SCHEMA links IS
  'P4 payment links: the seller product offer, its stock and the creation idempotency keys.';

CREATE TABLE links.payment_links (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  image_file_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  goods_category text NOT NULL,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 100),
  shipping_minor bigint NOT NULL DEFAULT 0 CHECK (shipping_minor >= 0),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  receive_currency text NOT NULL DEFAULT 'EUR' CHECK (receive_currency IN ('EUR', 'TND')),
  allowed_countries text[] NOT NULL CHECK (cardinality(allowed_countries) >= 1),
  quantity_total integer NOT NULL CHECK (quantity_total BETWEEN 1 AND 999),
  quantity_remaining integer NOT NULL CHECK (quantity_remaining >= 0),
  refund_policy_text text,
  status text NOT NULL CHECK (
    status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'DISABLED', 'SOLD_OUT')
  ),
  expires_at timestamptz NOT NULL,
  created_via text NOT NULL DEFAULT 'APP' CHECK (
    created_via IN ('APP', 'VOICE', 'ASSISTANT', 'API')
  ),
  agent_run_id uuid,
  pricing_version text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_links_stock_within_total CHECK (quantity_remaining <= quantity_total)
);

CREATE INDEX payment_links_seller_state_idx
  ON links.payment_links (seller_id, status, created_at DESC);

CREATE INDEX payment_links_seller_created_idx
  ON links.payment_links (seller_id, created_at DESC, id DESC);

CREATE INDEX payment_links_expiry_idx
  ON links.payment_links (expires_at)
  WHERE status = 'ACTIVE';

CREATE TABLE links.idempotency_keys (
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  key text NOT NULL,
  request_fingerprint text NOT NULL,
  link_id uuid NOT NULL REFERENCES links.payment_links (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (seller_id, key)
);

COMMENT ON TABLE links.idempotency_keys IS
  'P4-007 / BR-SEC-08: the first request wins; the same key with a different body is a conflict.';

-- Down Migration
DROP TABLE IF EXISTS links.idempotency_keys;
DROP TABLE IF EXISTS links.payment_links;
DROP SCHEMA IF EXISTS links;
