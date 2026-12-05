-- Up Migration
ALTER TABLE money.disputes
  ADD COLUMN description text,
  ADD COLUMN buyer_contact text;

CREATE INDEX disputes_order_opened_idx
  ON money.disputes (order_id, opened_at);

-- Down Migration
DROP INDEX IF EXISTS money.disputes_order_opened_idx;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS buyer_contact;
ALTER TABLE money.disputes DROP COLUMN IF EXISTS description;
