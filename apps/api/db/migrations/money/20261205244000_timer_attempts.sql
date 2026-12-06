-- Up Migration
ALTER TABLE money.order_timers
  ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0);

-- Down Migration
ALTER TABLE money.order_timers DROP COLUMN IF EXISTS attempts;
