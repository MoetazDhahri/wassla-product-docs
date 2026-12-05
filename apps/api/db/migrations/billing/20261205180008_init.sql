-- Up Migration
CREATE SCHEMA IF NOT EXISTS billing;

COMMENT ON SCHEMA billing IS
  'Reserved for P2 billing and partner statement data; tables arrive with the billing ticket.';

-- Down Migration
DROP SCHEMA IF EXISTS billing;
