-- Up Migration
ALTER TABLE auth.users
  ADD COLUMN activity_type text,
  ADD COLUMN governorate text,
  ADD COLUMN currency text NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'TND')),
  ADD COLUMN notification_preferences jsonb NOT NULL
    DEFAULT '{"push": true, "sms": true, "email": false}'::jsonb,
  ADD COLUMN kyc_verified_name text;

UPDATE auth.users
SET kyc_verified_name = display_name
WHERE kyc_level <> 'L0' AND kyc_verified_name IS NULL;

-- Down Migration
ALTER TABLE auth.users DROP COLUMN IF EXISTS kyc_verified_name;
ALTER TABLE auth.users DROP COLUMN IF EXISTS notification_preferences;
ALTER TABLE auth.users DROP COLUMN IF EXISTS currency;
ALTER TABLE auth.users DROP COLUMN IF EXISTS governorate;
ALTER TABLE auth.users DROP COLUMN IF EXISTS activity_type;
