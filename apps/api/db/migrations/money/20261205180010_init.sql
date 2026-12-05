-- Up Migration
CREATE SCHEMA IF NOT EXISTS money;

COMMENT ON SCHEMA money IS
  'P1 money path: ledger, escrow orders, wallets, payouts, cards, disputes and partner operations.';

CREATE SEQUENCE money.ledger_seq AS bigint START WITH 1 INCREMENT BY 1;

CREATE TABLE money.ledger_accounts (
  id uuid PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE')),
  normal_side text NOT NULL CHECK (normal_side IN ('DEBIT', 'CREDIT')),
  owner_type text NOT NULL CHECK (owner_type IN ('PLATFORM', 'SELLER')),
  owner_id uuid REFERENCES auth.users (id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  allow_negative boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_accounts_owner_shape CHECK (
    (owner_type = 'PLATFORM' AND owner_id IS NULL) OR
    (owner_type = 'SELLER' AND owner_id IS NOT NULL)
  ),
  CONSTRAINT ledger_accounts_code_owner_currency_key
    UNIQUE NULLS NOT DISTINCT (code, owner_id, currency)
);

CREATE TABLE money.ledger_postings (
  id uuid PRIMARY KEY,
  ledger_seq bigint NOT NULL UNIQUE DEFAULT nextval('money.ledger_seq'),
  kind text NOT NULL,
  idempotency_ref text NOT NULL UNIQUE,
  order_id uuid,
  operation_id uuid,
  reverses_posting_id uuid UNIQUE REFERENCES money.ledger_postings (id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  debit_total_minor bigint NOT NULL CHECK (debit_total_minor > 0),
  credit_total_minor bigint NOT NULL CHECK (credit_total_minor > 0),
  line_count integer NOT NULL CHECK (line_count >= 2),
  effective_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  actor_type text NOT NULL DEFAULT 'SYSTEM',
  actor_id uuid,
  trace_id text,
  CONSTRAINT ledger_postings_balanced CHECK (debit_total_minor = credit_total_minor)
);

CREATE TABLE money.ledger_lines (
  id uuid PRIMARY KEY,
  posting_id uuid NOT NULL REFERENCES money.ledger_postings (id) ON DELETE RESTRICT,
  line_no integer NOT NULL CHECK (line_no > 0),
  account_id uuid NOT NULL REFERENCES money.ledger_accounts (id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  UNIQUE (posting_id, line_no)
);

CREATE INDEX ledger_lines_account_idx ON money.ledger_lines (account_id, posting_id);
CREATE INDEX ledger_lines_posting_idx ON money.ledger_lines (posting_id);

CREATE FUNCTION money.reject_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'LEDGER_IMMUTABLE' USING ERRCODE = 'P0001';
END;
$$;

CREATE TRIGGER ledger_postings_no_update
  BEFORE UPDATE OR DELETE ON money.ledger_postings
  FOR EACH ROW EXECUTE FUNCTION money.reject_ledger_mutation();

CREATE TRIGGER ledger_lines_no_update
  BEFORE UPDATE OR DELETE ON money.ledger_lines
  FOR EACH ROW EXECUTE FUNCTION money.reject_ledger_mutation();

CREATE FUNCTION money.validate_ledger_line() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_posting money.ledger_postings;
  v_account money.ledger_accounts;
  v_line_count integer;
  v_balance bigint;
  v_delta bigint;
BEGIN
  SELECT * INTO v_posting FROM money.ledger_postings WHERE id = NEW.posting_id;
  SELECT * INTO v_account FROM money.ledger_accounts WHERE id = NEW.account_id;

  IF v_posting.id IS NULL THEN
    RAISE EXCEPTION 'LEDGER_POSTING_MISSING' USING ERRCODE = 'P0001';
  END IF;
  IF v_account.id IS NULL THEN
    RAISE EXCEPTION 'LEDGER_ACCOUNT_MISSING' USING ERRCODE = 'P0001';
  END IF;
  IF v_account.currency <> NEW.currency THEN
    RAISE EXCEPTION 'LEDGER_ACCOUNT_CURRENCY' USING ERRCODE = 'P0001';
  END IF;
  IF v_account.status <> 'OPEN' THEN
    RAISE EXCEPTION 'LEDGER_ACCOUNT_CLOSED' USING ERRCODE = 'P0001';
  END IF;
  IF v_posting.currency <> NEW.currency THEN
    RAISE EXCEPTION 'LEDGER_POSTING_CURRENCY' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_line_count
    FROM money.ledger_lines
   WHERE posting_id = NEW.posting_id;

  IF NEW.line_no > v_posting.line_count OR v_line_count >= v_posting.line_count THEN
    RAISE EXCEPTION 'LEDGER_LINE_COUNT' USING ERRCODE = 'P0001';
  END IF;

  IF NOT v_account.allow_negative THEN
    SELECT COALESCE(sum(
      CASE v_account.normal_side
        WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
        ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
      END
    ), 0)
    INTO v_balance
    FROM money.ledger_lines l
    WHERE l.account_id = NEW.account_id;

    v_delta := CASE v_account.normal_side
      WHEN 'DEBIT' THEN CASE NEW.direction WHEN 'DEBIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END
      ELSE CASE NEW.direction WHEN 'CREDIT' THEN NEW.amount_minor ELSE -NEW.amount_minor END
    END;

    IF v_balance + v_delta < 0 THEN
      RAISE EXCEPTION 'LEDGER_INSUFFICIENT_FUNDS' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_lines_validate
  BEFORE INSERT ON money.ledger_lines
  FOR EACH ROW EXECUTE FUNCTION money.validate_ledger_line();

CREATE FUNCTION money.check_ledger_posting_balance() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_posting money.ledger_postings;
  v_line_count integer;
  v_debit bigint;
  v_credit bigint;
BEGIN
  SELECT * INTO v_posting FROM money.ledger_postings WHERE id = NEW.posting_id;

  SELECT count(*),
         COALESCE(sum(CASE WHEN direction = 'DEBIT' THEN amount_minor ELSE 0 END), 0),
         COALESCE(sum(CASE WHEN direction = 'CREDIT' THEN amount_minor ELSE 0 END), 0)
    INTO v_line_count, v_debit, v_credit
    FROM money.ledger_lines
   WHERE posting_id = NEW.posting_id;

  IF v_line_count = v_posting.line_count THEN
    IF v_debit <> v_posting.debit_total_minor OR v_credit <> v_posting.credit_total_minor THEN
      RAISE EXCEPTION 'LEDGER_UNBALANCED_POSTING' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_lines_balanced
  AFTER INSERT ON money.ledger_lines
  FOR EACH ROW EXECUTE FUNCTION money.check_ledger_posting_balance();

CREATE TABLE money.orders (
  id uuid PRIMARY KEY,
  public_ref text NOT NULL UNIQUE,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  link_id uuid,
  state text NOT NULL CHECK (state IN (
    'CREATED', 'AWAITING_PAYMENT', 'PAID_HELD', 'SHIPPED', 'DELIVERED_PENDING',
    'CONFIRMED', 'RELEASED', 'DISPUTED', 'REFUNDED', 'PARTIALLY_REFUNDED',
    'EXPIRED', 'CANCELLED'
  )),
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  item_title text NOT NULL,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor > 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  shipping_minor bigint NOT NULL CHECK (shipping_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  fee_minor bigint CHECK (fee_minor IS NULL OR fee_minor >= 0),
  net_minor bigint CHECK (net_minor IS NULL OR net_minor >= 0),
  refunded_minor bigint NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
  settlement_currency text CHECK (settlement_currency IN ('EUR', 'TND')),
  fx_rate_micro bigint,
  delivery_signal_source text CHECK (delivery_signal_source IN ('CARRIER', 'BUYER', 'SELLER', 'OPS')),
  manual_review text NOT NULL DEFAULT 'NONE' CHECK (manual_review IN ('NONE', 'NO_DELIVERY_SIGNAL', 'MAX_HOLD')),
  partner_charge_ref text,
  risk_verdict text NOT NULL DEFAULT 'REVIEW' CHECK (risk_verdict IN ('ALLOW', 'REVIEW', 'BLOCK')),
  risk_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  paid_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  confirmed_at timestamptz,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_refund_cap CHECK (refunded_minor <= total_minor)
);

CREATE INDEX orders_seller_state_created_idx ON money.orders (seller_id, state, created_at DESC);
CREATE UNIQUE INDEX orders_partner_charge_idx
  ON money.orders (partner_charge_ref)
  WHERE partner_charge_ref IS NOT NULL;

CREATE TABLE money.order_events (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES money.orders (id) ON DELETE RESTRICT,
  order_seq integer NOT NULL CHECK (order_seq > 0),
  type text NOT NULL,
  from_state text,
  to_state text,
  actor_type text NOT NULL,
  actor_id uuid,
  reason_code text,
  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  order_version_after integer NOT NULL,
  occurred_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  prev_hash text,
  row_hash text NOT NULL,
  UNIQUE (order_id, order_seq)
);

CREATE INDEX order_events_order_idx ON money.order_events (order_id, order_seq);

CREATE TRIGGER order_events_no_update
  BEFORE UPDATE OR DELETE ON money.order_events
  FOR EACH ROW EXECUTE FUNCTION money.reject_ledger_mutation();

CREATE TABLE money.order_timers (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES money.orders (id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN (
    'LINK_EXPIRY', 'PAYMENT_ABANDON', 'BUYER_CANCEL', 'AUTO_CANCEL',
    'CONFIRM_WINDOW', 'DELIVERY_ASK', 'MAX_HOLD'
  )),
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'FIRED', 'CANCELLED', 'FAILED')),
  fired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX order_timers_pending_idx
  ON money.order_timers (order_id, kind)
  WHERE status = 'PENDING';
CREATE INDEX order_timers_due_idx
  ON money.order_timers (due_at)
  WHERE status = 'PENDING';

CREATE TABLE money.idempotency_keys (
  id uuid PRIMARY KEY,
  scope_type text NOT NULL,
  scope_id text NOT NULL,
  key text NOT NULL,
  request_fingerprint text NOT NULL,
  status text NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
  response_status integer,
  response_body jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (scope_type, scope_id, key)
);

CREATE INDEX idempotency_keys_expiry_idx ON money.idempotency_keys (created_at);

CREATE TABLE money.outbox (
  id bigserial PRIMARY KEY,
  event_id uuid NOT NULL UNIQUE,
  event_type text NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id text NOT NULL,
  aggregate_version integer NOT NULL,
  payload_json jsonb NOT NULL,
  occurred_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PUBLISHED', 'FAILED')),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX outbox_pending_idx ON money.outbox (status, next_attempt_at);

CREATE TABLE money.payment_operations (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('CHARGE', 'RELEASE', 'REFUND', 'PAYOUT', 'TOPUP', 'CONVERSION', 'CARD_ACTION')),
  order_id uuid REFERENCES money.orders (id) ON DELETE RESTRICT,
  operation_ref text,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  partner_reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUBMITTED', 'SUCCEEDED', 'FAILED', 'UNKNOWN')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_operations_pending_idx ON money.payment_operations (status, next_attempt_at);

CREATE TABLE money.payouts (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'PAID', 'FAILED')),
  request_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX payouts_request_key_idx
  ON money.payouts (seller_id, request_key)
  WHERE request_key IS NOT NULL;

CREATE TABLE money.disputes (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE REFERENCES money.orders (id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (reason IN ('NOT_RECEIVED', 'NOT_AS_DESCRIBED', 'BROKEN', 'CHANGED_MIND', 'OTHER')),
  status text NOT NULL DEFAULT 'OPENED' CHECK (status IN ('OPENED', 'DECIDED')),
  outcome text CHECK (outcome IN ('RELEASE', 'FULL_REFUND', 'PARTIAL_REFUND')),
  refund_amount_minor bigint CHECK (refund_amount_minor IS NULL OR refund_amount_minor >= 0),
  opened_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

CREATE INDEX disputes_status_opened_idx ON money.disputes (status, opened_at);

CREATE TABLE money.chargebacks (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES money.orders (id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  partner_case_ref text NOT NULL UNIQUE,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  frozen_minor bigint NOT NULL DEFAULT 0 CHECK (frozen_minor >= 0),
  shortfall_minor bigint NOT NULL DEFAULT 0 CHECK (shortfall_minor >= 0),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'WON', 'LOST')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT chargebacks_split_total CHECK (frozen_minor + shortfall_minor = amount_minor)
);

CREATE INDEX chargebacks_seller_status_idx ON money.chargebacks (seller_id, status);

CREATE TABLE money.seller_settings (
  seller_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  kyc_level text NOT NULL DEFAULT 'L1' CHECK (kyc_level IN ('L0', 'L1', 'L2', 'L3')),
  receive_currency text NOT NULL DEFAULT 'EUR' CHECK (receive_currency IN ('EUR', 'TND')),
  auto_payout_enabled boolean NOT NULL DEFAULT false,
  auto_payout_threshold_minor bigint NOT NULL DEFAULT 0 CHECK (auto_payout_threshold_minor >= 0),
  auto_payout_currency text NOT NULL DEFAULT 'EUR' CHECK (auto_payout_currency IN ('EUR', 'TND')),
  last_auto_payout_at timestamptz,
  last_wallet_activity_at timestamptz,
  dormant_reminded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE money.fx_quotes (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  from_currency text NOT NULL CHECK (from_currency IN ('EUR', 'TND')),
  to_currency text NOT NULL CHECK (to_currency IN ('EUR', 'TND')),
  rate_micro bigint NOT NULL CHECK (rate_micro > 0),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  converted_minor bigint NOT NULL CHECK (converted_minor > 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'USED', 'EXPIRED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  CONSTRAINT fx_quotes_distinct_currency CHECK (from_currency <> to_currency)
);

CREATE INDEX fx_quotes_seller_status_idx ON money.fx_quotes (seller_id, status);

CREATE TABLE money.topups (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR', 'TND')),
  reference text,
  status text NOT NULL DEFAULT 'CREDITED' CHECK (status IN ('CREDITED', 'SUSPENSE')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE money.step_up_challenges (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  purpose text NOT NULL CHECK (purpose IN ('PAYOUT', 'REFUND', 'CARD_REVEAL')),
  code_hash text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'USED', 'EXPIRED')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  used_at timestamptz
);

CREATE INDEX step_up_seller_status_idx ON money.step_up_challenges (seller_id, status);

CREATE TABLE money.reconciliation_runs (
  id uuid PRIMARY KEY,
  period_date date NOT NULL,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  status text NOT NULL CHECK (status IN ('MATCHED', 'MISMATCH')),
  internal_minor bigint NOT NULL,
  partner_minor bigint NOT NULL,
  difference_minor bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reconciliation_currency_created_idx ON money.reconciliation_runs (currency, created_at DESC);

CREATE TABLE money.sandbox_reconciliation_offsets (
  currency text PRIMARY KEY CHECK (currency IN ('EUR', 'TND')),
  difference_minor bigint NOT NULL DEFAULT 0
);

CREATE TABLE money.cards (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'TERMINATED')),
  partner_card_ref text NOT NULL UNIQUE,
  last4 text NOT NULL,
  brand text NOT NULL DEFAULT 'Wassla Virtual',
  limit_txn_minor bigint NOT NULL CHECK (limit_txn_minor > 0),
  limit_month_minor bigint NOT NULL CHECK (limit_month_minor > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX cards_one_open_idx
  ON money.cards (seller_id, currency)
  WHERE status IN ('ACTIVE', 'FROZEN');

CREATE TABLE money.card_authorizations (
  id uuid PRIMARY KEY,
  card_id uuid NOT NULL REFERENCES money.cards (id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  settled_minor bigint,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  merchant_category text NOT NULL,
  status text NOT NULL CHECK (status IN ('AUTHORIZED', 'SETTLED', 'EXPIRED', 'DECLINED')),
  decline_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);

CREATE INDEX card_authorizations_card_idx ON money.card_authorizations (card_id, created_at);

CREATE TABLE money.passports (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  version_no integer NOT NULL CHECK (version_no > 0),
  document_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID', 'SUPERSEDED', 'WITHDRAWN')),
  snapshot_json jsonb NOT NULL,
  includes_scores boolean NOT NULL DEFAULT false,
  content_sha256 text NOT NULL,
  signature text NOT NULL,
  signing_key_id text NOT NULL,
  verification_code text NOT NULL UNIQUE,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('ar-TN', 'fr', 'en')),
  generated_at timestamptz NOT NULL DEFAULT now(),
  superseded_at timestamptz,
  withdrawn_at timestamptz,
  UNIQUE (seller_id, version_no)
);

CREATE INDEX passports_seller_version_idx ON money.passports (seller_id, version_no DESC);

CREATE TABLE money.linked_accounts (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  bank_name text NOT NULL,
  rib_last4 text NOT NULL,
  holder_name text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  name_match text NOT NULL DEFAULT 'UNKNOWN' CHECK (name_match IN ('UNKNOWN', 'MATCH', 'MISMATCH', 'MANUAL_OK')),
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz
);

CREATE INDEX linked_accounts_seller_status_idx ON money.linked_accounts (seller_id, status);

CREATE TABLE money.qr_payments (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL CHECK (currency IN ('EUR', 'TND')),
  reference text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'CANCELLED')),
  qr_payload text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX qr_payments_seller_status_idx ON money.qr_payments (seller_id, status, created_at DESC);

-- Down Migration
DROP SCHEMA IF EXISTS money CASCADE;
