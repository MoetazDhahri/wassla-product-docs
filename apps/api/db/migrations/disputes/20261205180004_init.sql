-- Up Migration
CREATE SCHEMA IF NOT EXISTS disputes;

CREATE TABLE disputes.disputes (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL,
  buyer_contact text NOT NULL,
  reason text NOT NULL CHECK (reason IN ('NOT_RECEIVED', 'NOT_AS_DESCRIBED', 'DAMAGED', 'OTHER')),
  text text NOT NULL,
  state text NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'SELLER_RESPONDED', 'UNDER_REVIEW', 'DECIDED', 'APPEALED', 'CLOSED')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  response_due_at timestamptz NOT NULL,
  decision_deadline timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX disputes_disputes_state_opened_idx ON disputes.disputes (state, opened_at);
CREATE INDEX disputes_disputes_order_idx ON disputes.disputes (order_id);

CREATE TABLE disputes.events (
  id bigserial PRIMARY KEY,
  dispute_id uuid NOT NULL REFERENCES disputes.disputes (id) ON DELETE CASCADE,
  actor_type text NOT NULL CHECK (actor_type IN ('buyer', 'seller', 'staff', 'system', 'agent')),
  action text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX disputes_events_dispute_idx ON disputes.events (dispute_id, id);

COMMENT ON SCHEMA disputes IS 'Dispute cases and timeline owned by P2.';

-- Down Migration
DROP TABLE IF EXISTS disputes.events;
DROP TABLE IF EXISTS disputes.disputes;
DROP SCHEMA IF EXISTS disputes;
