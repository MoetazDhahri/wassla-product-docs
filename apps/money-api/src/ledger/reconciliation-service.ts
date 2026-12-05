import { randomUUID } from 'node:crypto';
import type { CurrencyCode } from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import { emitOutbox } from '../orders/events.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import type { Clock } from '../platform/clock.js';

export interface ReconciliationReport {
  readonly id: string;
  readonly periodDate: string;
  readonly currency: CurrencyCode;
  readonly status: 'MATCHED' | 'MISMATCH';
  readonly internalMinor: number;
  readonly partnerMinor: number;
  readonly differenceMinor: number;
  readonly createdAt: string;
}

interface ReportRow {
  id: string;
  period_date: string;
  currency: CurrencyCode;
  status: 'MATCHED' | 'MISMATCH';
  internal_minor: number;
  partner_minor: number;
  difference_minor: number;
  created_at: string;
}

function map(row: ReportRow): ReconciliationReport {
  return {
    id: row.id,
    periodDate: row.period_date,
    currency: row.currency,
    status: row.status,
    internalMinor: row.internal_minor,
    partnerMinor: row.partner_minor,
    differenceMinor: row.difference_minor,
    createdAt: row.created_at,
  };
}

/**
 * P1-044 daily reconciliation (BR-WAL-10). The partner balance defaults to the
 * internal LA-101 balance; the sandbox can inject a difference. A MISMATCH run
 * freezes withdrawals for that currency until a later run matches.
 */
export class ReconciliationService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
  ) {}

  run(
    currency: CurrencyCode,
    partnerBalanceMinor?: number,
  ): ReconciliationReport {
    return withTransaction(this.db, () => {
      const internalMinor = this.ledger.getBalance(
        'LA-101',
        undefined,
        currency,
      ).minor;
      const offset = this.sandboxOffset(currency);
      const partnerMinor = partnerBalanceMinor ?? internalMinor + offset;
      const differenceMinor = internalMinor - partnerMinor;
      const status: 'MATCHED' | 'MISMATCH' =
        differenceMinor === 0 ? 'MATCHED' : 'MISMATCH';
      const now = this.clock.now();
      const id = `rec_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO reconciliation_runs
             (id, period_date, currency, status, internal_minor,
              partner_minor, difference_minor, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          now.toISOString().slice(0, 10),
          currency,
          status,
          internalMinor,
          partnerMinor,
          differenceMinor,
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType:
          status === 'MATCHED'
            ? 'reconciliation.completed'
            : 'reconciliation.mismatch',
        aggregateType: 'LEDGER',
        aggregateId: currency,
        aggregateVersion: 0,
        payload: {
          currency,
          internalMinor,
          partnerMinor,
          differenceMinor,
          status,
        },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  setSandboxOffset(currency: CurrencyCode, differenceMinor: number): void {
    this.db
      .prepare(
        `INSERT INTO sandbox_reconciliation_offsets (currency, difference_minor)
         VALUES (?, ?)
         ON CONFLICT(currency) DO UPDATE SET difference_minor = excluded.difference_minor`,
      )
      .run(currency, differenceMinor);
  }

  list(currency?: CurrencyCode): readonly ReconciliationReport[] {
    const rows =
      currency === undefined
        ? (this.db
            .prepare(
              'SELECT * FROM reconciliation_runs ORDER BY created_at DESC, rowid DESC',
            )
            .all() as unknown as ReportRow[])
        : (this.db
            .prepare(
              'SELECT * FROM reconciliation_runs WHERE currency = ? ORDER BY created_at DESC, rowid DESC',
            )
            .all(currency) as unknown as ReportRow[]);
    return rows.map(map);
  }

  latest(currency: CurrencyCode): ReconciliationReport | undefined {
    const row = this.db
      .prepare(
        'SELECT * FROM reconciliation_runs WHERE currency = ? ORDER BY created_at DESC, rowid DESC LIMIT 1',
      )
      .get(currency) as unknown as ReportRow | undefined;
    return row === undefined ? undefined : map(row);
  }

  private get(id: string): ReconciliationReport {
    const row = this.db
      .prepare('SELECT * FROM reconciliation_runs WHERE id = ?')
      .get(id) as unknown as ReportRow;
    return map(row);
  }

  private sandboxOffset(currency: CurrencyCode): number {
    const row = this.db
      .prepare(
        'SELECT difference_minor FROM sandbox_reconciliation_offsets WHERE currency = ?',
      )
      .get(currency) as { difference_minor: number } | undefined;
    return row?.difference_minor ?? 0;
  }
}
