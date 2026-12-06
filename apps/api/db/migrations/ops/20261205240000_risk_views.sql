-- Up Migration
CREATE TABLE ops.risk_views (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES money.orders (id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ops_risk_views_order_idx ON ops.risk_views (order_id, opened_at DESC);
CREATE INDEX ops_risk_views_opened_idx ON ops.risk_views (opened_at DESC);

-- Down Migration
DROP INDEX IF EXISTS ops.ops_risk_views_opened_idx;
DROP INDEX IF EXISTS ops.ops_risk_views_order_idx;
DROP TABLE IF EXISTS ops.risk_views;
