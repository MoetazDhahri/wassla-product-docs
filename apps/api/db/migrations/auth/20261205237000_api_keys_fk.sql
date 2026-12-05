-- Up Migration
ALTER TABLE platform.api_keys
  ADD CONSTRAINT api_keys_seller_fk
  FOREIGN KEY (seller_id) REFERENCES auth.users (id) ON DELETE CASCADE;

-- Down Migration
ALTER TABLE platform.api_keys DROP CONSTRAINT IF EXISTS api_keys_seller_fk;
