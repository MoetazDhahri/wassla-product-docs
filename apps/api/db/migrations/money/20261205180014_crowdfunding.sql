-- Up Migration
CREATE TABLE money.campaigns (
  id uuid PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  reward_description text NOT NULL,
  goal_minor bigint NOT NULL CHECK (goal_minor > 0),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'TND')),
  deadline timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'DRAFT' CHECK (state IN (
    'DRAFT', 'ACTIVE', 'FUNDED', 'SETTLED', 'FAILED', 'REFUNDED', 'CANCELLED'
  )),
  pledged_minor bigint NOT NULL DEFAULT 0 CHECK (pledged_minor >= 0),
  backer_count integer NOT NULL DEFAULT 0 CHECK (backer_count >= 0),
  fee_bps integer NOT NULL DEFAULT 400 CHECK (fee_bps BETWEEN 0 AND 10000),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  closed_at timestamptz,
  settled_at timestamptz
);

CREATE INDEX campaigns_creator_state_idx
  ON money.campaigns (creator_id, state, created_at DESC);
CREATE INDEX campaigns_active_deadline_idx
  ON money.campaigns (deadline)
  WHERE state = 'ACTIVE';

CREATE TABLE money.campaign_pledges (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL REFERENCES money.campaigns (id) ON DELETE RESTRICT,
  backer_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  reward_units integer NOT NULL DEFAULT 1 CHECK (reward_units > 0),
  status text NOT NULL DEFAULT 'PLEDGED' CHECK (status IN ('PLEDGED', 'RELEASED', 'REFUNDED')),
  request_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  refunded_at timestamptz
);

CREATE UNIQUE INDEX campaign_pledges_request_key_idx
  ON money.campaign_pledges (campaign_id, backer_id, request_key)
  WHERE request_key IS NOT NULL;
CREATE INDEX campaign_pledges_campaign_status_idx
  ON money.campaign_pledges (campaign_id, status);

CREATE TABLE money.escrow_contracts (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL UNIQUE REFERENCES money.campaigns (id) ON DELETE RESTRICT,
  creator_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  platform_id text NOT NULL DEFAULT 'wassla',
  contract_version integer NOT NULL DEFAULT 1 CHECK (contract_version > 0),
  terms_hash text NOT NULL,
  state text NOT NULL DEFAULT 'DRAFT' CHECK (state IN (
    'DRAFT', 'ACTIVE', 'FUNDED', 'SETTLED', 'REFUNDED', 'CANCELLED'
  )),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'TND')),
  goal_minor bigint NOT NULL CHECK (goal_minor > 0),
  funded_minor bigint NOT NULL DEFAULT 0 CHECK (funded_minor >= 0),
  fee_minor bigint NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
  net_minor bigint NOT NULL DEFAULT 0 CHECK (net_minor >= 0),
  deadline timestamptz NOT NULL,
  fee_bps integer NOT NULL DEFAULT 400 CHECK (fee_bps BETWEEN 0 AND 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  CONSTRAINT escrow_contracts_settlement CHECK (funded_minor = fee_minor + net_minor)
);

CREATE INDEX escrow_contracts_creator_state_idx
  ON money.escrow_contracts (creator_id, state, created_at DESC);

CREATE TABLE money.contract_milestones (
  id uuid PRIMARY KEY,
  contract_id uuid NOT NULL REFERENCES money.escrow_contracts (id) ON DELETE RESTRICT,
  sequence integer NOT NULL CHECK (sequence > 0),
  title text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'RELEASED')),
  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  approved_by uuid,
  approved_at timestamptz,
  released_at timestamptz,
  UNIQUE (contract_id, sequence)
);

CREATE TABLE money.contract_events (
  id uuid PRIMARY KEY,
  contract_id uuid NOT NULL REFERENCES money.escrow_contracts (id) ON DELETE RESTRICT,
  sequence integer NOT NULL CHECK (sequence > 0),
  type text NOT NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('CREATOR', 'BACKER', 'PLATFORM', 'SYSTEM')),
  actor_id text,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL,
  prev_hash text,
  row_hash text NOT NULL,
  UNIQUE (contract_id, sequence)
);

CREATE TRIGGER contract_events_no_update
  BEFORE UPDATE OR DELETE ON money.contract_events
  FOR EACH ROW EXECUTE FUNCTION money.reject_ledger_mutation();

-- Down Migration
DROP TABLE IF EXISTS money.contract_events;
DROP TABLE IF EXISTS money.contract_milestones;
DROP TABLE IF EXISTS money.escrow_contracts;
DROP TABLE IF EXISTS money.campaign_pledges;
DROP TABLE IF EXISTS money.campaigns;
