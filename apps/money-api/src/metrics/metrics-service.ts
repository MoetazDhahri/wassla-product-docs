import type { ReconciliationService } from '../ledger/reconciliation-service.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { DURATION, type Clock } from '../platform/clock.js';
import type { Db } from '../db/database.js';

export interface MoneyMetrics {
  readonly generatedAt: string;
  readonly orders: {
    readonly total: number;
    readonly byState: Readonly<Record<string, number>>;
    readonly stuckConfirmed: number;
    readonly awaitingPaymentOver30m: number;
    readonly maxHoldFlagged: number;
  };
  readonly timers: {
    readonly pending: number;
    readonly due: number;
    readonly oldestDueAt: string | null;
  };
  readonly outbox: {
    readonly pending: number;
    readonly failed: number;
    readonly oldestPendingAt: string | null;
  };
  readonly reconciliation: {
    readonly EUR: string | null;
    readonly TND: string | null;
    readonly EURDifferenceMinor: number | null;
    readonly TNDDifferenceMinor: number | null;
  };
  readonly webhooks: { readonly rejected: number };
  readonly chargebacks: { readonly open: number };
  readonly payouts: { readonly requested: number };
  readonly ledger: {
    readonly ok: boolean;
    readonly totalDebitMinor: number;
    readonly totalCreditMinor: number;
  };
}

/**
 * P1-059 money metrics. Counts only: no seller, buyer or amount data that could
 * identify a person. P2's dashboard and alert rules consume this endpoint.
 */
export class MetricsService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly reconciliation: ReconciliationService,
    private readonly clock: Clock,
  ) {}

  snapshot(): MoneyMetrics {
    const now = this.clock.now();
    const nowIso = now.toISOString();
    const confirmedCutoff = new Date(
      now.getTime() - DURATION.minutes(15),
    ).toISOString();
    const paymentCutoff = new Date(
      now.getTime() - DURATION.minutes(30),
    ).toISOString();

    const stateRows = this.db
      .prepare('SELECT state, COUNT(*) AS count FROM orders GROUP BY state')
      .all() as Array<{ state: string; count: number }>;
    const byState: Record<string, number> = {};
    let totalOrders = 0;
    for (const row of stateRows) {
      byState[row.state] = row.count;
      totalOrders += row.count;
    }

    const stuckConfirmed = this.count(
      "SELECT COUNT(*) AS count FROM orders WHERE state = 'CONFIRMED' AND confirmed_at <= ?",
      confirmedCutoff,
    );
    const awaitingPaymentOver30m = this.count(
      "SELECT COUNT(*) AS count FROM orders WHERE state = 'AWAITING_PAYMENT' AND updated_at <= ?",
      paymentCutoff,
    );
    const maxHoldFlagged = this.count(
      "SELECT COUNT(*) AS count FROM orders WHERE manual_review = 'MAX_HOLD'",
    );

    const timers = this.db
      .prepare(
        `SELECT COUNT(*) AS pending,
                COALESCE(SUM(CASE WHEN due_at <= ? THEN 1 ELSE 0 END), 0) AS due,
                MIN(due_at) AS oldest
           FROM order_timers WHERE status = 'PENDING'`,
      )
      .get(nowIso) as {
      pending: number;
      due: number;
      oldest: string | null;
    };

    const outbox = this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pending,
                COALESCE(SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END), 0) AS failed,
                MIN(CASE WHEN status = 'PENDING' THEN created_at END) AS oldest
           FROM outbox`,
      )
      .get() as { pending: number; failed: number; oldest: string | null };

    const eur = this.reconciliation.latest('EUR');
    const tnd = this.reconciliation.latest('TND');
    const integrity = this.ledger.integrityCheck();

    return {
      generatedAt: nowIso,
      orders: {
        total: totalOrders,
        byState,
        stuckConfirmed,
        awaitingPaymentOver30m,
        maxHoldFlagged,
      },
      timers: {
        pending: timers.pending,
        due: timers.due,
        oldestDueAt: timers.oldest,
      },
      outbox: {
        pending: outbox.pending,
        failed: outbox.failed,
        oldestPendingAt: outbox.oldest,
      },
      reconciliation: {
        EUR: eur?.status ?? null,
        TND: tnd?.status ?? null,
        EURDifferenceMinor: eur?.differenceMinor ?? null,
        TNDDifferenceMinor: tnd?.differenceMinor ?? null,
      },
      webhooks: {
        rejected: this.count(
          "SELECT COUNT(*) AS count FROM outbox WHERE event_type = 'partner.webhook.rejected'",
        ),
      },
      chargebacks: {
        open: this.count(
          "SELECT COUNT(*) AS count FROM chargebacks WHERE status = 'OPEN'",
        ),
      },
      payouts: {
        requested: this.count(
          "SELECT COUNT(*) AS count FROM payouts WHERE status = 'REQUESTED'",
        ),
      },
      ledger: {
        ok: integrity.ok,
        totalDebitMinor: integrity.totalDebitMinor,
        totalCreditMinor: integrity.totalCreditMinor,
      },
    };
  }

  private count(sql: string, ...params: string[]): number {
    const row = this.db.prepare(sql).get(...params) as { count: number };
    return row.count;
  }
}
