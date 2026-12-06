/**
 * Forward-only migrations. The ledger tables are insert-only: triggers reject
 * UPDATE and DELETE, and line inserts are checked for currency, account state,
 * line count, balance and non-negative balances. These constraints are the
 * database half of P1-006; application code repeats them for good errors.
 */
export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'ledger_core',
    sql: `
      CREATE TABLE ledger_accounts (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL CHECK (account_type IN ('ASSET','LIABILITY','REVENUE','EXPENSE')),
        normal_side TEXT NOT NULL CHECK (normal_side IN ('DEBIT','CREDIT')),
        owner_type TEXT NOT NULL CHECK (owner_type IN ('PLATFORM','SELLER')),
        owner_id TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        allow_negative INTEGER NOT NULL DEFAULT 0 CHECK (allow_negative IN (0,1)),
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
        created_at TEXT NOT NULL,
        UNIQUE (code, owner_id, currency)
      );

      CREATE TABLE ledger_postings (
        id TEXT PRIMARY KEY,
        ledger_seq INTEGER NOT NULL UNIQUE,
        kind TEXT NOT NULL,
        idempotency_ref TEXT NOT NULL UNIQUE,
        order_id TEXT,
        operation_id TEXT,
        reverses_posting_id TEXT UNIQUE,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        debit_total_minor INTEGER NOT NULL CHECK (debit_total_minor > 0),
        credit_total_minor INTEGER NOT NULL CHECK (credit_total_minor > 0),
        line_count INTEGER NOT NULL CHECK (line_count >= 2),
        effective_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        actor_type TEXT NOT NULL,
        actor_id TEXT,
        trace_id TEXT,
        CHECK (debit_total_minor = credit_total_minor)
      );

      CREATE TABLE ledger_lines (
        id TEXT PRIMARY KEY,
        posting_id TEXT NOT NULL REFERENCES ledger_postings(id) ON DELETE RESTRICT,
        line_no INTEGER NOT NULL CHECK (line_no > 0),
        account_id TEXT NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
        direction TEXT NOT NULL CHECK (direction IN ('DEBIT','CREDIT')),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        UNIQUE (posting_id, line_no)
      );

      CREATE INDEX idx_ledger_lines_account
        ON ledger_lines (account_id, posting_id);

      CREATE INDEX idx_ledger_lines_posting
        ON ledger_lines (posting_id);

      CREATE TRIGGER trg_ledger_postings_no_update
        BEFORE UPDATE ON ledger_postings
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE');
      END;

      CREATE TRIGGER trg_ledger_postings_no_delete
        BEFORE DELETE ON ledger_postings
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE');
      END;

      CREATE TRIGGER trg_ledger_lines_no_update
        BEFORE UPDATE ON ledger_lines
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE');
      END;

      CREATE TRIGGER trg_ledger_lines_no_delete
        BEFORE DELETE ON ledger_lines
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE');
      END;

      CREATE TRIGGER trg_ledger_lines_validate
        BEFORE INSERT ON ledger_lines
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_ACCOUNT_CURRENCY')
        WHERE (SELECT currency FROM ledger_accounts WHERE id = NEW.account_id) <> NEW.currency;

        SELECT RAISE(ABORT, 'LEDGER_ACCOUNT_CLOSED')
        WHERE (SELECT status FROM ledger_accounts WHERE id = NEW.account_id) <> 'OPEN';

        SELECT RAISE(ABORT, 'LEDGER_POSTING_CURRENCY')
        WHERE NEW.currency <> (SELECT currency FROM ledger_postings WHERE id = NEW.posting_id);

        SELECT RAISE(ABORT, 'LEDGER_LINE_COUNT')
        WHERE NEW.line_no > (SELECT line_count FROM ledger_postings WHERE id = NEW.posting_id)
           OR (SELECT COUNT(*) FROM ledger_lines WHERE posting_id = NEW.posting_id)
              >= (SELECT line_count FROM ledger_postings WHERE id = NEW.posting_id);
      END;

      CREATE TRIGGER trg_ledger_lines_balanced
        AFTER INSERT ON ledger_lines
        WHEN (SELECT COUNT(*) FROM ledger_lines WHERE posting_id = NEW.posting_id)
             = (SELECT line_count FROM ledger_postings WHERE id = NEW.posting_id)
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_UNBALANCED_POSTING')
        WHERE (SELECT SUM(CASE WHEN direction = 'DEBIT' THEN amount_minor ELSE 0 END)
                 FROM ledger_lines WHERE posting_id = NEW.posting_id)
              <> (SELECT debit_total_minor FROM ledger_postings WHERE id = NEW.posting_id)
           OR (SELECT SUM(CASE WHEN direction = 'CREDIT' THEN amount_minor ELSE 0 END)
                 FROM ledger_lines WHERE posting_id = NEW.posting_id)
              <> (SELECT credit_total_minor FROM ledger_postings WHERE id = NEW.posting_id);
      END;

      CREATE TRIGGER trg_ledger_lines_no_negative
        AFTER INSERT ON ledger_lines
        WHEN (SELECT allow_negative FROM ledger_accounts WHERE id = NEW.account_id) = 0
      BEGIN
        SELECT RAISE(ABORT, 'LEDGER_INSUFFICIENT_FUNDS')
        WHERE (
          SELECT CASE a.normal_side
                   WHEN 'DEBIT' THEN SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END)
                   ELSE SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END)
                 END
          FROM ledger_lines l
          JOIN ledger_accounts a ON a.id = l.account_id
          WHERE l.account_id = NEW.account_id
        ) < 0;
      END;
    `,
  },
  {
    version: 2,
    name: 'orders_and_escrow',
    sql: `
      CREATE TABLE orders (
        id TEXT PRIMARY KEY,
        public_ref TEXT NOT NULL UNIQUE,
        seller_id TEXT NOT NULL,
        link_id TEXT,
        state TEXT NOT NULL CHECK (state IN (
          'CREATED','AWAITING_PAYMENT','PAID_HELD','SHIPPED','DELIVERED_PENDING',
          'CONFIRMED','RELEASED','DISPUTED','REFUNDED','PARTIALLY_REFUNDED',
          'EXPIRED','CANCELLED'
        )),
        version INTEGER NOT NULL DEFAULT 0,
        item_title TEXT NOT NULL,
        unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor > 0),
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        shipping_minor INTEGER NOT NULL CHECK (shipping_minor >= 0),
        total_minor INTEGER NOT NULL CHECK (total_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        fee_minor INTEGER,
        net_minor INTEGER,
        refunded_minor INTEGER NOT NULL DEFAULT 0 CHECK (refunded_minor >= 0),
        settlement_currency TEXT CHECK (settlement_currency IN ('EUR','TND')),
        fx_rate_micro INTEGER,
        delivery_signal_source TEXT CHECK (delivery_signal_source IN ('CARRIER','BUYER','SELLER','OPS')),
        manual_review TEXT NOT NULL DEFAULT 'NONE' CHECK (manual_review IN ('NONE','NO_DELIVERY_SIGNAL','MAX_HOLD')),
        partner_charge_ref TEXT,
        risk_verdict TEXT NOT NULL DEFAULT 'ALLOW' CHECK (risk_verdict IN ('ALLOW','REVIEW','BLOCK')),
        paid_at TEXT,
        shipped_at TEXT,
        delivered_at TEXT,
        confirmed_at TEXT,
        released_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (refunded_minor <= total_minor)
      );

      CREATE INDEX idx_orders_seller_state ON orders (seller_id, state, created_at DESC);
      CREATE UNIQUE INDEX idx_orders_partner_charge ON orders (partner_charge_ref)
        WHERE partner_charge_ref IS NOT NULL;

      CREATE TABLE order_events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
        order_seq INTEGER NOT NULL CHECK (order_seq > 0),
        type TEXT NOT NULL,
        from_state TEXT,
        to_state TEXT,
        actor_type TEXT NOT NULL,
        actor_id TEXT,
        reason_code TEXT,
        evidence_json TEXT NOT NULL DEFAULT '{}',
        order_version_after INTEGER NOT NULL,
        occurred_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        prev_hash TEXT,
        row_hash TEXT NOT NULL,
        UNIQUE (order_id, order_seq)
      );

      CREATE INDEX idx_order_events_order ON order_events (order_id, order_seq);

      CREATE TRIGGER trg_order_events_no_update
        BEFORE UPDATE ON order_events
      BEGIN
        SELECT RAISE(ABORT, 'ORDER_EVENTS_IMMUTABLE');
      END;

      CREATE TRIGGER trg_order_events_no_delete
        BEFORE DELETE ON order_events
      BEGIN
        SELECT RAISE(ABORT, 'ORDER_EVENTS_IMMUTABLE');
      END;

      CREATE TABLE order_timers (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
        kind TEXT NOT NULL CHECK (kind IN (
          'LINK_EXPIRY','PAYMENT_ABANDON','BUYER_CANCEL','AUTO_CANCEL',
          'CONFIRM_WINDOW','DELIVERY_ASK','MAX_HOLD'
        )),
        due_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','FIRED','CANCELLED','FAILED')),
        fired_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX idx_order_timers_pending
        ON order_timers (order_id, kind) WHERE status = 'PENDING';
      CREATE INDEX idx_order_timers_due
        ON order_timers (due_at) WHERE status = 'PENDING';

      CREATE TABLE idempotency_keys (
        id TEXT PRIMARY KEY,
        scope_type TEXT NOT NULL,
        scope_id TEXT NOT NULL,
        key TEXT NOT NULL,
        request_fingerprint TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('IN_PROGRESS','COMPLETED')),
        response_status INTEGER,
        response_body TEXT,
        created_at TEXT NOT NULL,
        completed_at TEXT,
        UNIQUE (scope_type, scope_id, key)
      );

      CREATE TABLE outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        event_type TEXT NOT NULL,
        aggregate_type TEXT NOT NULL,
        aggregate_id TEXT NOT NULL,
        aggregate_version INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PUBLISHED','FAILED')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_outbox_pending ON outbox (status) WHERE status = 'PENDING';

      CREATE TABLE payouts (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','PAID','FAILED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 3,
    name: 'disputes',
    sql: `
      CREATE TABLE disputes (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
        reason TEXT NOT NULL CHECK (reason IN (
          'NOT_RECEIVED','NOT_AS_DESCRIBED','BROKEN','CHANGED_MIND','OTHER'
        )),
        status TEXT NOT NULL DEFAULT 'OPENED' CHECK (status IN ('OPENED','DECIDED')),
        outcome TEXT CHECK (outcome IN ('RELEASE','FULL_REFUND','PARTIAL_REFUND')),
        refund_amount_minor INTEGER CHECK (refund_amount_minor >= 0),
        opened_at TEXT NOT NULL,
        decided_at TEXT
      );

      CREATE INDEX idx_disputes_status ON disputes (status, opened_at);
    `,
  },
  {
    version: 4,
    name: 'chargebacks',
    sql: `
      ALTER TABLE orders
        ADD COLUMN chargeback_status TEXT NOT NULL DEFAULT 'NONE';

      CREATE TABLE chargebacks (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
        seller_id TEXT NOT NULL,
        partner_case_ref TEXT NOT NULL UNIQUE,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        frozen_minor INTEGER NOT NULL DEFAULT 0 CHECK (frozen_minor >= 0),
        shortfall_minor INTEGER NOT NULL DEFAULT 0 CHECK (shortfall_minor >= 0),
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','WON','LOST')),
        opened_at TEXT NOT NULL,
        resolved_at TEXT,
        CHECK (frozen_minor + shortfall_minor = amount_minor)
      );

      CREATE INDEX idx_chargebacks_seller_status
        ON chargebacks (seller_id, status);
    `,
  },
  {
    version: 5,
    name: 'wallet_should',
    sql: `
      CREATE TABLE seller_settings (
        seller_id TEXT PRIMARY KEY,
        kyc_level TEXT NOT NULL DEFAULT 'L1' CHECK (kyc_level IN ('L0','L1','L2','L3')),
        receive_currency TEXT NOT NULL DEFAULT 'EUR' CHECK (receive_currency IN ('EUR','TND')),
        auto_payout_enabled INTEGER NOT NULL DEFAULT 0 CHECK (auto_payout_enabled IN (0,1)),
        auto_payout_threshold_minor INTEGER NOT NULL DEFAULT 0 CHECK (auto_payout_threshold_minor >= 0),
        auto_payout_currency TEXT NOT NULL DEFAULT 'EUR' CHECK (auto_payout_currency IN ('EUR','TND')),
        last_auto_payout_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE fx_quotes (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        from_currency TEXT NOT NULL CHECK (from_currency IN ('EUR','TND')),
        to_currency TEXT NOT NULL CHECK (to_currency IN ('EUR','TND')),
        rate_micro INTEGER NOT NULL CHECK (rate_micro > 0),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        converted_minor INTEGER NOT NULL CHECK (converted_minor > 0),
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','USED','EXPIRED')),
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );

      CREATE INDEX idx_fx_quotes_seller ON fx_quotes (seller_id, status);

      CREATE TABLE topups (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency IN ('EUR','TND')),
        reference TEXT,
        status TEXT NOT NULL DEFAULT 'CREDITED' CHECK (status IN ('CREDITED','SUSPENSE')),
        created_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 6,
    name: 'step_up_challenges',
    sql: `
      CREATE TABLE step_up_challenges (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        purpose TEXT NOT NULL CHECK (purpose IN ('PAYOUT','REFUND','CARD_REVEAL')),
        code_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','VERIFIED','USED','EXPIRED')),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        verified_at TEXT,
        used_at TEXT
      );

      CREATE INDEX idx_step_up_seller ON step_up_challenges (seller_id, status);
    `,
  },
  {
    version: 7,
    name: 'reconciliation',
    sql: `
      CREATE TABLE reconciliation_runs (
        id TEXT PRIMARY KEY,
        period_date TEXT NOT NULL,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        status TEXT NOT NULL CHECK (status IN ('MATCHED','MISMATCH')),
        internal_minor INTEGER NOT NULL,
        partner_minor INTEGER NOT NULL,
        difference_minor INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_reconciliation_currency
        ON reconciliation_runs (currency, created_at DESC);

      CREATE TABLE sandbox_reconciliation_offsets (
        currency TEXT PRIMARY KEY CHECK (currency IN ('EUR','TND')),
        difference_minor INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    version: 8,
    name: 'cards',
    sql: `
      CREATE TABLE cards (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FROZEN','TERMINATED')),
        partner_card_ref TEXT NOT NULL UNIQUE,
        last4 TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT 'Wassla Virtual',
        limit_txn_minor INTEGER NOT NULL CHECK (limit_txn_minor > 0),
        limit_month_minor INTEGER NOT NULL CHECK (limit_month_minor > 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX idx_cards_one_open
        ON cards (seller_id, currency)
        WHERE status IN ('ACTIVE','FROZEN');

      CREATE TABLE card_authorizations (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
        seller_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        settled_minor INTEGER,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        merchant_category TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('AUTHORIZED','SETTLED','EXPIRED','DECLINED')),
        decline_reason TEXT,
        created_at TEXT NOT NULL,
        settled_at TEXT
      );

      CREATE INDEX idx_card_auth_card
        ON card_authorizations (card_id, created_at);
    `,
  },
  {
    version: 9,
    name: 'dormant_wallet',
    sql: `
      ALTER TABLE seller_settings ADD COLUMN last_wallet_activity_at TEXT;
      ALTER TABLE seller_settings ADD COLUMN dormant_reminded_at TEXT;
    `,
  },
  {
    version: 10,
    name: 'passports',
    sql: `
      CREATE TABLE passports (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        version_no INTEGER NOT NULL CHECK (version_no > 0),
        document_number TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID','SUPERSEDED','WITHDRAWN')),
        snapshot_json TEXT NOT NULL,
        includes_scores INTEGER NOT NULL DEFAULT 0 CHECK (includes_scores IN (0,1)),
        content_sha256 TEXT NOT NULL,
        signature TEXT NOT NULL,
        signing_key_id TEXT NOT NULL,
        verification_code TEXT NOT NULL UNIQUE,
        language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('ar-TN','fr','en')),
        generated_at TEXT NOT NULL,
        superseded_at TEXT,
        withdrawn_at TEXT,
        UNIQUE (seller_id, version_no)
      );

      CREATE INDEX idx_passports_seller
        ON passports (seller_id, version_no DESC);
    `,
  },
  {
    version: 11,
    name: 'linked_accounts',
    sql: `
      CREATE TABLE linked_accounts (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        bank_name TEXT NOT NULL,
        rib_last4 TEXT NOT NULL,
        holder_name TEXT NOT NULL,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','VERIFIED','REJECTED')),
        name_match TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (name_match IN ('UNKNOWN','MATCH','MISMATCH','MANUAL_OK')),
        created_at TEXT NOT NULL,
        verified_at TEXT
      );

      CREATE INDEX idx_linked_accounts_seller
        ON linked_accounts (seller_id, status);
    `,
  },
  {
    version: 12,
    name: 'qr_payments',
    sql: `
      CREATE TABLE qr_payments (
        id TEXT PRIMARY KEY,
        seller_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        reference TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','CANCELLED')),
        qr_payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        paid_at TEXT
      );

      CREATE INDEX idx_qr_payments_seller
        ON qr_payments (seller_id, status, created_at DESC);
    `,
  },
  {
    version: 13,
    name: 'topup_suspense_resolution',
    sql: `
      ALTER TABLE topups ADD COLUMN resolution TEXT CHECK (resolution IN ('CREDIT','RETURN'));
      ALTER TABLE topups ADD COLUMN resolved_at TEXT;
    `,
  },
  {
    version: 14,
    name: 'reserve_bps',
    sql: `
      ALTER TABLE seller_settings
        ADD COLUMN reserve_bps INTEGER NOT NULL DEFAULT 0 CHECK (reserve_bps BETWEEN 0 AND 10000);
    `,
  },
  {
    version: 15,
    name: 'reconciliation_freeze',
    sql: `
      ALTER TABLE reconciliation_runs ADD COLUMN statement_ref TEXT;

      CREATE TABLE reconciliation_freezes (
        currency TEXT PRIMARY KEY CHECK (currency IN ('EUR','TND')),
        frozen INTEGER NOT NULL DEFAULT 0 CHECK (frozen IN (0,1)),
        reason TEXT,
        run_id TEXT,
        frozen_at TEXT,
        unfrozen_at TEXT,
        unfrozen_by TEXT
      );
    `,
  },
  {
    version: 16,
    name: 'card_3ds_challenges',
    sql: `
      CREATE TABLE card_3ds_challenges (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE RESTRICT,
        seller_id TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        fee_minor INTEGER NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
        total_minor INTEGER NOT NULL CHECK (total_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        foreign_currency TEXT CHECK (foreign_currency IN ('EUR','TND')),
        rate_micro INTEGER,
        fee_bps INTEGER NOT NULL DEFAULT 0,
        merchant_category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','DECLINED','EXPIRED')),
        authorization_id TEXT,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        decided_at TEXT
      );

      CREATE INDEX idx_card_3ds_status
        ON card_3ds_challenges (status, expires_at);
    `,
  },
  {
    version: 17,
    name: 'partner_charge_timestamp',
    sql: `
      ALTER TABLE orders ADD COLUMN partner_charge_timestamp TEXT;
    `,
  },
  {
    version: 18,
    name: 'reserve_holds',
    sql: `
      CREATE TABLE reserve_holds (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        seller_id TEXT NOT NULL,
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        created_at TEXT NOT NULL,
        released_at TEXT
      );

      CREATE INDEX idx_reserve_holds_due
        ON reserve_holds (released_at, created_at);
    `,
  },
  {
    version: 19,
    name: 'delivery_review_timer',
    sql: `
      DROP INDEX IF EXISTS idx_order_timers_pending;
      DROP INDEX IF EXISTS idx_order_timers_due;
      ALTER TABLE order_timers RENAME TO order_timers_old;
      CREATE TABLE order_timers (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
        kind TEXT NOT NULL CHECK (kind IN (
          'LINK_EXPIRY','PAYMENT_ABANDON','BUYER_CANCEL','AUTO_CANCEL',
          'CONFIRM_WINDOW','DELIVERY_ASK','DELIVERY_REVIEW','MAX_HOLD'
        )),
        due_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','FIRED','CANCELLED','FAILED')),
        fired_at TEXT,
        created_at TEXT NOT NULL
      );
      INSERT INTO order_timers (id, order_id, kind, due_at, status, fired_at, created_at)
        SELECT id, order_id, kind, due_at, status, fired_at, created_at
          FROM order_timers_old;
      DROP TABLE order_timers_old;
      CREATE UNIQUE INDEX idx_order_timers_pending
        ON order_timers (order_id, kind) WHERE status = 'PENDING';
      CREATE INDEX idx_order_timers_due
        ON order_timers (due_at) WHERE status = 'PENDING';
    `,
  },
  {
    version: 20,
    name: 'one_active_card',
    sql: `
      DROP INDEX IF EXISTS idx_cards_one_open;
      CREATE UNIQUE INDEX idx_cards_one_active
        ON cards (seller_id, currency)
        WHERE status = 'ACTIVE';
    `,
  },
  {
    version: 21,
    name: 'card_refunds',
    sql: `
      ALTER TABLE card_authorizations ADD COLUMN refunded_minor INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE card_authorizations ADD COLUMN refunded_at TEXT;

      CREATE TABLE card_refunds (
        id TEXT PRIMARY KEY,
        authorization_id TEXT NOT NULL REFERENCES card_authorizations(id) ON DELETE RESTRICT,
        refund_ref TEXT NOT NULL UNIQUE,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        currency TEXT NOT NULL CHECK (currency IN ('EUR','TND')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_card_refunds_auth
        ON card_refunds (authorization_id, created_at);
    `,
  },
];

