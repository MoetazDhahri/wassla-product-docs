-- Up Migration
CREATE SCHEMA IF NOT EXISTS documents;

CREATE TABLE documents.objects (
  id uuid PRIMARY KEY,
  owner_type text NOT NULL CHECK (owner_type IN ('kyc', 'dispute', 'shipment', 'books', 'other')),
  owner_id uuid NOT NULL,
  storage_key text NOT NULL UNIQUE,
  content_type text NOT NULL,
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  scan_status text NOT NULL DEFAULT 'QUARANTINED' CHECK (scan_status IN ('QUARANTINED', 'CLEAN', 'REJECTED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX documents_objects_owner_idx ON documents.objects (owner_type, owner_id);

COMMENT ON SCHEMA documents IS 'Private object-storage metadata owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS documents.objects;
DROP SCHEMA IF EXISTS documents;
