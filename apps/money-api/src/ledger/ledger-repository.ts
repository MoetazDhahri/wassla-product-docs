import { randomUUID } from 'node:crypto';
import {
  CHART_OF_ACCOUNTS,
  IdempotencyConflictError,
  Money,
  ValidationError,
  accountDefinition,
  validatePosting,
  type AccountCode,
  type PostingDraft,
  type PostingKind,
  type PostingLine,
  type CurrencyCode,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';

function parseCursor(
  cursor: string | undefined,
): { seq: number; lineNo: number } | null {
  if (cursor === undefined || cursor === '') return null;
  const [seqText, lineText, ...rest] = cursor.split(':');
  const seq = Number(seqText);
  const lineNo = Number(lineText);
  if (
    rest.length > 0 ||
    !Number.isSafeInteger(seq) ||
    seq < 0 ||
    !Number.isSafeInteger(lineNo) ||
    lineNo < 1
  ) {
    throw new ValidationError('cursor is invalid');
  }
  return { seq, lineNo };
}

export interface PostingInput {
  readonly kind: PostingKind;
  readonly idempotencyRef: string;
  readonly orderId?: string;
  readonly operationId?: string;
  readonly lines: readonly PostingLine[];
  readonly effectiveAt: Date;
  readonly actorType?: string;
  readonly actorId?: string;
  readonly traceId?: string;
}

export interface PostingResult {
  readonly id: string;
  readonly ledgerSeq: number;
  readonly kind: PostingKind;
  readonly idempotencyRef: string;
  readonly currency: CurrencyCode;
  readonly debitTotalMinor: number;
  readonly creditTotalMinor: number;
  readonly replayed: boolean;
}

interface PostingRow {
  id: string;
  ledger_seq: number;
  kind: string;
  idempotency_ref: string;
  currency: string;
  debit_total_minor: number;
  credit_total_minor: number;
}

export interface BalanceRow {
  readonly code: string;
  readonly currency: CurrencyCode;
  readonly balance: Money;
}

export interface LedgerLineRecord {
  readonly postingId: string;
  readonly ledgerSeq: number;
  readonly kind: string;
  readonly idempotencyRef: string;
  readonly orderId: string | null;
  readonly lineNo: number;
  readonly code: string;
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
  readonly effectiveAt: string;
  readonly recordedAt: string;
}

export interface IntegrityReport {
  readonly ok: boolean;
  readonly incompletePostings: readonly string[];
  readonly unbalancedPostings: readonly string[];
  readonly negativeAccounts: readonly string[];
  readonly totalDebitMinor: number;
  readonly totalCreditMinor: number;
}

export interface CoverageReport {
  readonly ok: boolean;
  readonly currency: CurrencyCode;
  readonly cashMinor: number;
  readonly liabilitiesMinor: number;
  readonly unsweptFeesMinor: number;
  readonly differenceMinor: number;
}

/**
 * The only writer of ledger tables. Callers pass a posting template; this
 * class writes the posting and its lines inside one transaction. On replay it
 * returns the original posting without writing anything.
 */
export class LedgerRepository {
  constructor(private readonly db: Db) {}

  post(input: PostingInput, now = new Date()): PostingResult {
    const lines = input.lines;
    const currency = lines[0]?.amount.currency;
    if (currency === undefined) {
      throw new ValidationError('a posting needs at least one line');
    }

    const draft: PostingDraft = {
      kind: input.kind,
      idempotencyRef: input.idempotencyRef,
      currency,
      effectiveAt: input.effectiveAt,
      lines,
      ...(input.orderId === undefined ? {} : { orderId: input.orderId }),
      ...(input.operationId === undefined
        ? {}
        : { operationId: input.operationId }),
    };
    validatePosting(draft);

    const debitTotal = sumDirection(lines, 'DEBIT');
    const creditTotal = sumDirection(lines, 'CREDIT');

    return withTransaction(this.db, () => {
      const existing = this.db
        .prepare(
          `SELECT id, ledger_seq, kind, idempotency_ref, currency,
                  debit_total_minor, credit_total_minor
             FROM ledger_postings
            WHERE idempotency_ref = ?`,
        )
        .get(input.idempotencyRef) as PostingRow | undefined;

      if (existing !== undefined) {
        if (
          existing.kind !== input.kind ||
          existing.currency !== currency ||
          existing.debit_total_minor !== debitTotal ||
          existing.credit_total_minor !== creditTotal
        ) {
          throw new IdempotencyConflictError(input.idempotencyRef);
        }
        return {
          id: existing.id,
          ledgerSeq: existing.ledger_seq,
          kind: existing.kind as PostingKind,
          idempotencyRef: existing.idempotency_ref,
          currency: existing.currency as CurrencyCode,
          debitTotalMinor: existing.debit_total_minor,
          creditTotalMinor: existing.credit_total_minor,
          replayed: true,
        };
      }

      const postingId = `pst_${randomUUID()}`;
      const nextSeq = this.nextLedgerSeq();
      this.insertPosting(input, draft, postingId, nextSeq, now, debitTotal, creditTotal);
      this.insertLines(input, postingId, currency, now);

      return {
        id: postingId,
        ledgerSeq: nextSeq,
        kind: input.kind,
        idempotencyRef: input.idempotencyRef,
        currency,
        debitTotalMinor: debitTotal,
        creditTotalMinor: creditTotal,
        replayed: false,
      };
    });
  }

  getBalance(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): Money {
    return Money.of(this.balanceMinor(code, ownerId, currency), currency);
  }

  /** Own-cash accounts may go negative when Wassla advances a shortfall. */
  getSignedBalanceMinor(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): number {
    return this.balanceMinor(code, ownerId, currency);
  }

  private balanceMinor(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(
                  CASE a.normal_side
                    WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                    ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                  END
                ), 0) AS balance_minor
           FROM ledger_accounts a
           LEFT JOIN ledger_lines l ON l.account_id = a.id
          WHERE a.code = ? AND a.owner_id = ? AND a.currency = ?
          GROUP BY a.id`,
      )
      .get(code, ownerId ?? '', currency) as
      | { balance_minor: number }
      | undefined;
    return row?.balance_minor ?? 0;
  }

  balancesForSeller(sellerId: string): readonly BalanceRow[] {
    return this.balancesForSellerAt(sellerId);
  }

  /** P1-045: point-in-time balances for opening/closing statement figures. */
  balancesForSellerAt(
    sellerId: string,
    beforeExclusive?: string,
  ): readonly BalanceRow[] {
    const rows = this.db
      .prepare(
        `SELECT a.code, a.currency, COALESCE(SUM(
                  CASE a.normal_side
                    WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                    ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                  END
                ), 0) AS balance_minor
           FROM ledger_accounts a
           LEFT JOIN ledger_lines l ON l.account_id = a.id
           LEFT JOIN ledger_postings p ON p.id = l.posting_id
          WHERE a.owner_type = 'SELLER' AND a.owner_id = ?
            ${beforeExclusive === undefined ? '' : 'AND p.effective_at < ?'}
          GROUP BY a.id
          ORDER BY a.currency, a.code`,
      )
      .all(
        ...(beforeExclusive === undefined
          ? [sellerId]
          : [sellerId, beforeExclusive]),
      ) as Array<{
      code: string;
      currency: string;
      balance_minor: number;
    }>;
    return rows.map((row) => ({
      code: row.code,
      currency: row.currency as CurrencyCode,
      balance: Money.of(row.balance_minor, row.currency as CurrencyCode),
    }));
  }

  /** Posting history for one seller's accounts (P1-032). */
  statementForSeller(
    sellerId: string,
    page: { readonly limit?: number; readonly cursor?: string } = {},
  ): {
    readonly balances: readonly BalanceRow[];
    readonly lines: readonly LedgerLineRecord[];
    readonly nextCursor: string | null;
  } {
    const limit =
      page.limit === undefined
        ? undefined
        : Math.min(Math.max(page.limit, 1), 200);
    const after = parseCursor(page.cursor);
    const rows = this.db
      .prepare(
        `SELECT p.id AS posting_id, p.ledger_seq, p.kind, p.idempotency_ref,
                p.order_id, l.line_no, a.code, l.direction, l.amount_minor,
                l.currency, p.effective_at, p.recorded_at
           FROM ledger_lines l
           JOIN ledger_postings p ON p.id = l.posting_id
           JOIN ledger_accounts a ON a.id = l.account_id
          WHERE a.owner_type = 'SELLER' AND a.owner_id = ?
            ${after === null ? '' : 'AND (p.ledger_seq > ? OR (p.ledger_seq = ? AND l.line_no > ?))'}
          ORDER BY p.ledger_seq, l.line_no
          ${limit === undefined ? '' : 'LIMIT ?'}`,
      )
      .all(
        ...(after === null
          ? [sellerId]
          : [sellerId, after.seq, after.seq, after.lineNo]),
        ...(limit === undefined ? [] : [limit + 1]),
      ) as Array<{
      posting_id: string;
      ledger_seq: number;
      kind: string;
      idempotency_ref: string;
      order_id: string | null;
      line_no: number;
      code: string;
      direction: 'DEBIT' | 'CREDIT';
      amount_minor: number;
      currency: string;
      effective_at: string;
      recorded_at: string;
    }>;

    const hasMore = limit !== undefined && rows.length > limit;
    const visible = hasMore ? rows.slice(0, limit) : rows;
    const last = visible.at(-1);
    return {
      balances: this.balancesForSeller(sellerId),
      lines: visible.map((row) => ({
        postingId: row.posting_id,
        ledgerSeq: row.ledger_seq,
        kind: row.kind,
        idempotencyRef: row.idempotency_ref,
        orderId: row.order_id,
        lineNo: row.line_no,
        code: row.code,
        direction: row.direction,
        amountMinor: row.amount_minor,
        currency: row.currency as CurrencyCode,
        effectiveAt: row.effective_at,
        recordedAt: row.recorded_at,
      })),
      nextCursor:
        hasMore && last !== undefined
          ? `${last.ledger_seq}:${last.line_no}`
          : null,
    };
  }

  /** Total fees already swept to Wassla's own cash (P-03 debits). */
  sweptFees(currency: CurrencyCode): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(debit_total_minor), 0) AS total
           FROM ledger_postings
          WHERE kind = 'P-03' AND currency = ?`,
      )
      .get(currency) as { total: number };
    return row.total;
  }

  /**
   * LI-04 coverage: client cash at the partner equals every client liability
   * plus fee revenue that has not been swept yet, per currency.
   */
  coverageCheck(currency: CurrencyCode): CoverageReport {
    const cashMinor = this.getBalance('LA-101', undefined, currency).minor;
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(
                  CASE a.normal_side
                    WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                    ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                  END
                ), 0) AS total
           FROM ledger_accounts a
           LEFT JOIN ledger_lines l ON l.account_id = a.id
          WHERE a.code IN ('LA-201','LA-202','LA-203','LA-204','LA-205','LA-206','LA-211','LA-221')
            AND a.currency = ?`,
      )
      .get(currency) as { total: number };
    const liabilitiesMinor = row.total;
    const unsweptFeesMinor =
      this.getBalance('LA-301', undefined, currency).minor -
      this.sweptFees(currency);
    const differenceMinor =
      cashMinor - (liabilitiesMinor + unsweptFeesMinor);
    return {
      ok: differenceMinor === 0,
      currency,
      cashMinor,
      liabilitiesMinor,
      unsweptFeesMinor,
      differenceMinor,
    };
  }

  getLines(idempotencyRef: string): readonly Record<string, unknown>[] {
    return this.db
      .prepare(
        `SELECT l.line_no, a.code, a.owner_id, l.direction, l.amount_minor, l.currency
           FROM ledger_lines l
           JOIN ledger_postings p ON p.id = l.posting_id
           JOIN ledger_accounts a ON a.id = l.account_id
          WHERE p.idempotency_ref = ?
          ORDER BY l.line_no`,
      )
      .all(idempotencyRef) as Array<Record<string, unknown>>;
  }

  countPostings(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM ledger_postings')
      .get() as { count: number };
    return row.count;
  }

  integrityCheck(): IntegrityReport {    const incomplete = this.db
      .prepare(
        `SELECT p.id
           FROM ledger_postings p
           LEFT JOIN ledger_lines l ON l.posting_id = p.id
          GROUP BY p.id
         HAVING COUNT(l.id) <> p.line_count`,
      )
      .all() as Array<{ id: string }>;

    const unbalanced = this.db
      .prepare(
        `SELECT p.id
           FROM ledger_postings p
           JOIN ledger_lines l ON l.posting_id = p.id
          GROUP BY p.id
         HAVING SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount_minor ELSE 0 END) <> p.debit_total_minor
             OR SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor ELSE 0 END) <> p.credit_total_minor`,
      )
      .all() as Array<{ id: string }>;

    const negative = this.db
      .prepare(
        `SELECT a.code, a.owner_id
           FROM ledger_accounts a
           JOIN ledger_lines l ON l.account_id = a.id
          GROUP BY a.id
         HAVING CASE a.normal_side
                  WHEN 'DEBIT' THEN SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END)
                  ELSE SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END)
                END < 0`,
      )
      .all() as Array<{ code: string; owner_id: string }>;

    const totals = this.db
      .prepare(
        `SELECT direction, COALESCE(SUM(amount_minor), 0) AS total
           FROM ledger_lines
          GROUP BY direction`,
      )
      .all() as Array<{ direction: string; total: number }>;
    const debit = totals.find((row) => row.direction === 'DEBIT')?.total ?? 0;
    const credit = totals.find((row) => row.direction === 'CREDIT')?.total ?? 0;

    return {
      ok:
        incomplete.length === 0 &&
        unbalanced.length === 0 &&
        negative.length === 0 &&
        debit === credit,
      incompletePostings: incomplete.map((row) => row.id),
      unbalancedPostings: unbalanced.map((row) => row.id),
      negativeAccounts: negative.map((row) =>
        row.owner_id === '' ? row.code : `${row.code}:${row.owner_id}`,
      ),
      totalDebitMinor: debit,
      totalCreditMinor: credit,
    };
  }

  private nextLedgerSeq(): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(ledger_seq), 0) + 1 AS next FROM ledger_postings')
      .get() as { next: number };
    return row.next;
  }

  private insertPosting(
    input: PostingInput,
    draft: PostingDraft,
    postingId: string,
    ledgerSeq: number,
    now: Date,
    debitTotal: number,
    creditTotal: number,
  ): void {
    this.db
      .prepare(
        `INSERT INTO ledger_postings
           (id, ledger_seq, kind, idempotency_ref, order_id, operation_id,
            currency, debit_total_minor, credit_total_minor, line_count,
            effective_at, recorded_at, actor_type, actor_id, trace_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        postingId,
        ledgerSeq,
        input.kind,
        input.idempotencyRef,
        input.orderId ?? null,
        input.operationId ?? null,
        draft.currency,
        debitTotal,
        creditTotal,
        input.lines.length,
        input.effectiveAt.toISOString(),
        now.toISOString(),
        input.actorType ?? 'SYSTEM',
        input.actorId ?? null,
        input.traceId ?? null,
      );
  }

  private insertLines(
    input: PostingInput,
    postingId: string,
    currency: CurrencyCode,
    now: Date,
  ): void {
    input.lines.forEach((postingLine, index) => {
      const accountId = this.ensureAccount(
        postingLine.accountCode,
        postingLine.ownerId,
        currency,
        now,
      );
      this.db
        .prepare(
          `INSERT INTO ledger_lines
             (id, posting_id, line_no, account_id, direction, amount_minor, currency)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          `lin_${randomUUID()}`,
          postingId,
          index + 1,
          accountId,
          postingLine.direction,
          postingLine.amount.minor,
          currency,
        );
    });
  }

  private ensureAccount(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
    now: Date,
  ): string {
    const definition = accountDefinition(code);
    if (definition === undefined) {
      throw new ValidationError(`unknown ledger account ${code}`);
    }
    const owner = definition.scope === 'SELLER' ? (ownerId ?? '') : '';
    if (definition.scope === 'SELLER' && owner === '') {
      throw new ValidationError(`${code} needs a seller ownerId`);
    }
    const accountId = `acct:${code}:${owner}:${currency}`;
    this.db
      .prepare(
        `INSERT OR IGNORE INTO ledger_accounts
           (id, code, name, account_type, normal_side, owner_type, owner_id,
            currency, allow_negative, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
      )
      .run(
        accountId,
        definition.code,
        definition.name,
        definition.type,
        definition.normalSide,
        definition.scope,
        owner,
        currency,
        definition.allowNegative ? 1 : 0,
        now.toISOString(),
      );
    return accountId;
  }
}

function sumDirection(
  lines: readonly PostingLine[],
  direction: 'DEBIT' | 'CREDIT',
): number {
  return lines
    .filter((line) => line.direction === direction)
    .reduce((total, line) => total + line.amount.minor, 0);
}

/** All chart codes, useful for seeds and tests. */
export function chartCodes(): readonly AccountCode[] {
  return Object.keys(CHART_OF_ACCOUNTS) as AccountCode[];
}
