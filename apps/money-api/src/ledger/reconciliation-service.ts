import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PartnerStatementMissingError,
  ValidationError,
  type CurrencyCode,
} from '@wassla/domain';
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
  readonly statementRef: string | null;
  readonly createdAt: string;
}

export interface ReconciliationFreeze {
  readonly currency: CurrencyCode;
  readonly frozen: boolean;
  readonly reason: string | null;
  readonly runId: string | null;
  readonly frozenAt: string | null;
  readonly unfrozenAt: string | null;
  readonly unfrozenBy: string | null;
}

interface ReportRow {
  id: string;
  period_date: string;
  currency: CurrencyCode;
  status: 'MATCHED' | 'MISMATCH';
  internal_minor: number;
  partner_minor: number;
  difference_minor: number;
  statement_ref: string | null;
  created_at: string;
}

interface FreezeRow {
  currency: CurrencyCode;
  frozen: number;
  reason: string | null;
  run_id: string | null;
  frozen_at: string | null;
  unfrozen_at: string | null;
  unfrozen_by: string | null;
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
    statementRef: row.statement_ref,
    createdAt: row.created_at,
  };
}

function mapFreeze(row: FreezeRow): ReconciliationFreeze {
  return {
    currency: row.currency,
    frozen: row.frozen === 1,
    reason: row.reason,
    runId: row.run_id,
    frozenAt: row.frozen_at,
    unfrozenAt: row.unfrozen_at,
    unfrozenBy: row.unfrozen_by,
  };
}

/**
 * P1-044 daily reconciliation (BR-WAL-10). A mismatch freezes withdrawals for
 * that currency and writes an alert. A later matching run does NOT unfreeze:
 * an Ops action with an operator id must do it, and that action is audited.
 *
 * The sandbox statement format is [PROPOSED]:
 * { "currency": "EUR", "cutoff": "2026-12-05", "balanceMinor": 8000 }
 */
export class ReconciliationService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
    private readonly statementDir = process.env['PARTNER_STATEMENT_DIR'] ??
      'partner-statements',
  ) {}

  run(
    currency: CurrencyCode,
    partnerBalanceMinor?: number,
    statementRef?: string,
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
              partner_minor, difference_minor, statement_ref, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          now.toISOString().slice(0, 10),
          currency,
          status,
          internalMinor,
          partnerMinor,
          differenceMinor,
          statementRef ?? null,
          now.toISOString(),
        );

      if (status === 'MISMATCH') {
        this.db
          .prepare(
            `INSERT INTO reconciliation_freezes
               (currency, frozen, reason, run_id, frozen_at)
             VALUES (?, 1, 'reconciliation_mismatch', ?, ?)
             ON CONFLICT(currency) DO UPDATE SET
               frozen = 1,
               reason = excluded.reason,
               run_id = excluded.run_id,
               frozen_at = excluded.frozen_at,
               unfrozen_at = NULL,
               unfrozen_by = NULL`,
          )
          .run(currency, id, now.toISOString());
      }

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
          statementRef: statementRef ?? null,
        },
        occurredAt: now,
      });
      if (status === 'MISMATCH') {
        emitOutbox(this.db, {
          eventType: 'reconciliation.alert',
          aggregateType: 'LEDGER',
          aggregateId: currency,
          aggregateVersion: 0,
          payload: {
            currency,
            differenceMinor,
            severity: 'critical',
            reason: 'reconciliation_mismatch',
          },
          occurredAt: now,
        });
      }
      return this.get(id);
    });
  }

  /** Read the sandbox statement file and run the comparison. */
  runFromStatement(
    currency: CurrencyCode,
    filePath?: string,
  ): ReconciliationReport {
    const path = filePath ?? join(this.statementDir, `${currency}.json`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    } catch {
      throw new PartnerStatementMissingError(path);
    }
    if (typeof parsed !== 'object' || parsed === null) {
      throw new PartnerStatementMissingError(`${path} is not a JSON object`);
    }
    const statement = parsed as Record<string, unknown>;
    if (
      statement['currency'] !== currency ||
      !Number.isSafeInteger(statement['balanceMinor']) ||
      (statement['balanceMinor'] as number) < 0
    ) {
      throw new PartnerStatementMissingError(
        `${path} must contain currency ${currency} and a non-negative balanceMinor`,
      );
    }
    return this.run(currency, statement['balanceMinor'] as number, path);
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

  getFreeze(currency: CurrencyCode): ReconciliationFreeze | undefined {
    const row = this.db
      .prepare('SELECT * FROM reconciliation_freezes WHERE currency = ?')
      .get(currency) as unknown as FreezeRow | undefined;
    return row === undefined ? undefined : mapFreeze(row);
  }

  isFrozen(currency: CurrencyCode): boolean {
    return this.getFreeze(currency)?.frozen === true;
  }

  unfreeze(currency: CurrencyCode, opsId: string): ReconciliationFreeze {
    return withTransaction(this.db, () => {
      const current = this.getFreeze(currency);
      if (current === undefined || !current.frozen) {
        throw new ValidationError('there is no active reconciliation freeze');
      }
      const now = this.clock.now();
      this.db
        .prepare(
          `UPDATE reconciliation_freezes
              SET frozen = 0, unfrozen_at = ?, unfrozen_by = ?
            WHERE currency = ? AND frozen = 1`,
        )
        .run(now.toISOString(), opsId, currency);
      emitOutbox(this.db, {
        eventType: 'reconciliation.unfrozen',
        aggregateType: 'LEDGER',
        aggregateId: currency,
        aggregateVersion: 0,
        payload: { currency, opsId, reason: 'ops_unfreeze' },
        occurredAt: now,
      });
      return this.getFreeze(currency)!;
    });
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
