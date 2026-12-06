-- Up Migration
ALTER TABLE kyc.documents
  ADD COLUMN checksum_sha256 text,
  ADD COLUMN scanned_at timestamptz,
  ADD COLUMN scan_engine text;

CREATE INDEX kyc_documents_scan_status_idx
  ON kyc.documents (scan_status);

-- Down Migration
DROP INDEX IF EXISTS kyc.kyc_documents_scan_status_idx;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS scan_engine;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS scanned_at;
ALTER TABLE kyc.documents DROP COLUMN IF EXISTS checksum_sha256;
