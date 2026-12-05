import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import {
  CHART_OF_ACCOUNTS,
  IdempotencyConflictError,
  Money,
  ValidationError,
  accountDefinition,
  validatePosting,
  type AccountCode,
  type CurrencyCode,
  type PostingDraft,
  type PostingKind,
  type PostingLine,
} from '@wassla/domain';
import { withTransaction } from '../../db/client.js';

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
  ledger_seq: string;
  kind: string;
  idempotency_ref: string;
  currency: string;
  debit_total_minor: string;
  credit_total_minor: string;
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

function safeNumber(value: string | number, label: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new ValidationError(`${label} is outside the safe integer range`);
  }
  return parsed;
}

/**
 * The only writer of the money ledger tables. Callers pass a posting template;
 * this class writes the posting and its lines in one transaction. On replay it
 * returns the original posting without writing anything.
 */
export class LedgerRepository {
  constructor(private readonly pool: Pool) {}

  async post(input: PostingInput, now = new Date(), client?: PoolClient): Promise<PostingResult> {
    if (client !== undefined) {
      return this.postWithClient(client, input, now);
    }
    return withTransaction(this.pool, (transaction) =>
      this.postWithClient(transaction, input, now),
    );
  }

  async getBalance(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): Promise<Money> {
    return Money.of(await this.balanceMinor(code, ownerId, currency), currency);
  }

  /** Own-cash accounts may go negative when Wassla advances a shortfall. */
  async getSignedBalanceMinor(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): Promise<number> {
    return this.balanceMinor(code, ownerId, currency);
  }

  async balancesForSeller(sellerId: string): Promise<readonly BalanceRow[]> {
    const { rows } = await this.pool.query<{
      code: string;
      currency: string;
      balance_minor: string;
    }>(
      `SELECT a.code, a.currency, COALESCE(SUM(
                CASE a.normal_side
                  WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                  ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                END
              ), 0) AS balance_minor
         FROM money.ledger_accounts a
         LEFT JOIN money.ledger_lines l ON l.account_id = a.id
        WHERE a.owner_type = 'SELLER' AND a.owner_id = $1
        GROUP BY a.id
        ORDER BY a.currency, a.code`,
      [sellerId],
    );
    return rows.map((row) => {
      const currency = row.currency as CurrencyCode;
      return {
        code: row.code,
        currency,
        balance: Money.of(safeNumber(row.balance_minor, 'balance'), currency),
      };
    });
  }

  /** Posting history for one seller's accounts (P1-032). */
  async statementForSeller(sellerId: string): Promise<{
    readonly balances: readonly BalanceRow[];
    readonly lines: readonly LedgerLineRecord[];
  }> {
    const { rows } = await this.pool.query<{
      posting_id: string;
      ledger_seq: string;
      kind: string;
      idempotency_ref: string;
      order_id: string | null;
      line_no: number;
      code: string;
      direction: 'DEBIT' | 'CREDIT';
      amount_minor: string;
      currency: string;
      effective_at: Date;
      recorded_at: Date;
    }>(
      `SELECT p.id AS posting_id, p.ledger_seq, p.kind, p.idempotency_ref,
              p.order_id, l.line_no, a.code, l.direction, l.amount_minor,
              l.currency, p.effective_at, p.recorded_at
         FROM money.ledger_lines l
         JOIN money.ledger_postings p ON p.id = l.posting_id
         JOIN money.ledger_accounts a ON a.id = l.account_id
        WHERE a.owner_type = 'SELLER' AND a.owner_id = $1
        ORDER BY p.ledger_seq, l.line_no`,
      [sellerId],
    );

    return {
      balances: await this.balancesForSeller(sellerId),
      lines: rows.map((row) => ({
        postingId: row.posting_id,
        ledgerSeq: safeNumber(row.ledger_seq, 'ledger sequence'),
        kind: row.kind,
        idempotencyRef: row.idempotency_ref,
        orderId: row.order_id,
        lineNo: row.line_no,
        code: row.code,
        direction: row.direction,
        amountMinor: safeNumber(row.amount_minor, 'line amount'),
        currency: row.currency as CurrencyCode,
        effectiveAt: row.effective_at.toISOString(),
        recordedAt: row.recorded_at.toISOString(),
      })),
    };
  }

  /** Total fees already swept to Wassla's own cash (P-03 debits). */
  async sweptFees(currency: CurrencyCode): Promise<number> {
    const { rows } = await this.pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(debit_total_minor), 0) AS total
         FROM money.ledger_postings
        WHERE kind = 'P-03' AND currency = $1`,
      [currency],
    );
    return safeNumber(rows[0]?.total ?? '0', 'swept fees');
  }

  /**
   * LI-04 coverage: client cash at the partner equals every client liability
   * plus fee revenue that has not been swept yet, per currency.
   */
  async coverageCheck(currency: CurrencyCode): Promise<CoverageReport> {
    const cashMinor = (await this.getBalance('LA-101', undefined, currency)).minor;
    const { rows } = await this.pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(
                CASE a.normal_side
                  WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                  ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                END
              ), 0) AS total
         FROM money.ledger_accounts a
         LEFT JOIN money.ledger_lines l ON l.account_id = a.id
        WHERE a.code IN ('LA-201','LA-202','LA-203','LA-204','LA-205','LA-206','LA-211','LA-221')
          AND a.currency = $1`,
      [currency],
    );
    const liabilitiesMinor = safeNumber(rows[0]?.total ?? '0', 'liabilities');
    const unsweptFeesMinor =
      (await this.getBalance('LA-301', undefined, currency)).minor -
      (await this.sweptFees(currency));
    const differenceMinor = cashMinor - (liabilitiesMinor + unsweptFeesMinor);
    return {
      ok: differenceMinor === 0,
      currency,
      cashMinor,
      liabilitiesMinor,
      unsweptFeesMinor,
      differenceMinor,
    };
  }

  async getLines(idempotencyRef: string): Promise<readonly Record<string, unknown>[]> {
    const { rows } = await this.pool.query<Record<string, unknown>>(
      `SELECT l.line_no, a.code, a.owner_id, l.direction, l.amount_minor, l.currency
         FROM money.ledger_lines l
         JOIN money.ledger_postings p ON p.id = l.posting_id
         JOIN money.ledger_accounts a ON a.id = l.account_id
        WHERE p.idempotency_ref = $1
        ORDER BY l.line_no`,
      [idempotencyRef],
    );
    return rows;
  }

  async countPostings(): Promise<number> {
    const { rows } = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM money.ledger_postings',
    );
    return safeNumber(rows[0]?.count ?? '0', 'posting count');
  }

  async integrityCheck(): Promise<IntegrityReport> {
    const [incomplete, unbalanced, negative, totals] = await Promise.all([
      this.pool.query<{ id: string }>(
        `SELECT p.id
           FROM money.ledger_postings p
           LEFT JOIN money.ledger_lines l ON l.posting_id = p.id
          GROUP BY p.id
         HAVING COUNT(l.id) <> p.line_count`,
      ),
      this.pool.query<{ id: string }>(
        `SELECT p.id
           FROM money.ledger_postings p
           JOIN money.ledger_lines l ON l.posting_id = p.id
          GROUP BY p.id
         HAVING SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount_minor ELSE 0 END) <> p.debit_total_minor
             OR SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor ELSE 0 END) <> p.credit_total_minor`,
      ),
      this.pool.query<{ code: string; owner_id: string | null }>(
        `SELECT a.code, a.owner_id
           FROM money.ledger_accounts a
           JOIN money.ledger_lines l ON l.account_id = a.id
          GROUP BY a.id
         HAVING CASE a.normal_side
                  WHEN 'DEBIT' THEN SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END)
                  ELSE SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END)
                END < 0`,
      ),
      this.pool.query<{ direction: string; total: string }>(
        `SELECT direction, COALESCE(SUM(amount_minor), 0) AS total
           FROM money.ledger_lines
          GROUP BY direction`,
      ),
    ]);

    const debit = safeNumber(
      totals.rows.find((row) => row.direction === 'DEBIT')?.total ?? '0',
      'debit total',
    );
    const credit = safeNumber(
      totals.rows.find((row) => row.direction === 'CREDIT')?.total ?? '0',
      'credit total',
    );

    return {
      ok:
        incomplete.rows.length === 0 &&
        unbalanced.rows.length === 0 &&
        negative.rows.length === 0 &&
        debit === credit,
      incompletePostings: incomplete.rows.map((row) => row.id),
      unbalancedPostings: unbalanced.rows.map((row) => row.id),
      negativeAccounts: negative.rows.map((row) =>
        row.owner_id === null ? row.code : `${row.code}:${row.owner_id}`,
      ),
      totalDebitMinor: debit,
      totalCreditMinor: credit,
    };
  }

  private async postWithClient(
    client: PoolClient,
    input: PostingInput,
    now: Date,
  ): Promise<PostingResult> {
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
      ...(input.operationId === undefined ? {} : { operationId: input.operationId }),
    };
    validatePosting(draft);

    const debitTotal = sumDirection(lines, 'DEBIT');
    const creditTotal = sumDirection(lines, 'CREDIT');

    const existing = await client.query<PostingRow>(
      `SELECT id, ledger_seq, kind, idempotency_ref, currency,
              debit_total_minor, credit_total_minor
         FROM money.ledger_postings
        WHERE idempotency_ref = $1
        FOR UPDATE`,
      [input.idempotencyRef],
    );
    const existingRow = existing.rows[0];
    if (existingRow !== undefined) {
      if (
        existingRow.kind !== input.kind ||
        existingRow.currency !== currency ||
        safeNumber(existingRow.debit_total_minor, 'debit total') !== debitTotal ||
        safeNumber(existingRow.credit_total_minor, 'credit total') !== creditTotal
      ) {
        throw new IdempotencyConflictError(input.idempotencyRef);
      }
      return {
        id: existingRow.id,
        ledgerSeq: safeNumber(existingRow.ledger_seq, 'ledger sequence'),
        kind: existingRow.kind as PostingKind,
        idempotencyRef: existingRow.idempotency_ref,
        currency: existingRow.currency as CurrencyCode,
        debitTotalMinor: safeNumber(existingRow.debit_total_minor, 'debit total'),
        creditTotalMinor: safeNumber(existingRow.credit_total_minor, 'credit total'),
        replayed: true,
      };
    }

    const postingId = randomUUID();
    const inserted = await client.query<{ ledger_seq: string }>(
      `INSERT INTO money.ledger_postings
         (id, kind, idempotency_ref, order_id, operation_id, currency,
          debit_total_minor, credit_total_minor, line_count, effective_at,
          recorded_at, actor_type, actor_id, trace_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING ledger_seq`,
      [
        postingId,
        input.kind,
        input.idempotencyRef,
        input.orderId ?? null,
        input.operationId ?? null,
        currency,
        debitTotal,
        creditTotal,
        lines.length,
        input.effectiveAt,
        now,
        input.actorType ?? 'SYSTEM',
        input.actorId ?? null,
        input.traceId ?? null,
      ],
    );
    const ledgerSeq = safeNumber(inserted.rows[0]?.ledger_seq ?? '0', 'ledger sequence');

    let lineNo = 0;
    for (const postingLine of lines) {
      lineNo += 1;
      const accountId = await this.ensureAccount(
        client,
        postingLine.accountCode,
        postingLine.ownerId,
        currency,
        now,
      );
      await client.query(
        `INSERT INTO money.ledger_lines
           (id, posting_id, line_no, account_id, direction, amount_minor, currency)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          randomUUID(),
          postingId,
          lineNo,
          accountId,
          postingLine.direction,
          postingLine.amount.minor,
          currency,
        ],
      );
    }

    return {
      id: postingId,
      ledgerSeq,
      kind: input.kind,
      idempotencyRef: input.idempotencyRef,
      currency,
      debitTotalMinor: debitTotal,
      creditTotalMinor: creditTotal,
      replayed: false,
    };
  }

  private async balanceMinor(
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
  ): Promise<number> {
    const { rows } = await this.pool.query<{ balance_minor: string }>(
      `SELECT COALESCE(SUM(
                CASE a.normal_side
                  WHEN 'DEBIT' THEN CASE l.direction WHEN 'DEBIT' THEN l.amount_minor ELSE -l.amount_minor END
                  ELSE CASE l.direction WHEN 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END
                END
              ), 0) AS balance_minor
         FROM money.ledger_accounts a
         LEFT JOIN money.ledger_lines l ON l.account_id = a.id
        WHERE a.code = $1 AND a.owner_id IS NOT DISTINCT FROM $2 AND a.currency = $3
        GROUP BY a.id`,
      [code, ownerId ?? null, currency],
    );
    return safeNumber(rows[0]?.balance_minor ?? '0', 'balance');
  }

  private async ensureAccount(
    client: PoolClient,
    code: AccountCode,
    ownerId: string | undefined,
    currency: CurrencyCode,
    now: Date,
  ): Promise<string> {
    const definition = accountDefinition(code);
    if (definition === undefined) {
      throw new ValidationError(`unknown ledger account ${code}`);
    }
    const owner = definition.scope === 'SELLER' ? (ownerId ?? null) : null;
    if (definition.scope === 'SELLER' && owner === null) {
      throw new ValidationError(`${code} needs a seller ownerId`);
    }

    await client.query(
      `INSERT INTO money.ledger_accounts
         (id, code, name, account_type, normal_side, owner_type, owner_id,
          currency, allow_negative, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'OPEN', $10)
       ON CONFLICT ON CONSTRAINT ledger_accounts_code_owner_currency_key DO NOTHING`,
      [
        randomUUID(),
        definition.code,
        definition.name,
        definition.type,
        definition.normalSide,
        definition.scope,
        owner,
        currency,
        definition.allowNegative,
        now,
      ],
    );

    const { rows } = await client.query<{ id: string }>(
      `SELECT id
         FROM money.ledger_accounts
        WHERE code = $1 AND owner_id IS NOT DISTINCT FROM $2 AND currency = $3`,
      [code, owner, currency],
    );
    const accountId = rows[0]?.id;
    if (accountId === undefined) {
      throw new ValidationError(`ledger account ${code} could not be created`);
    }
    return accountId;
  }
}

function sumDirection(lines: readonly PostingLine[], direction: 'DEBIT' | 'CREDIT'): number {
  return lines
    .filter((line) => line.direction === direction)
    .reduce((total, line) => total + line.amount.minor, 0);
}

/** All chart codes, useful for seeds and tests. */
export function chartCodes(): readonly AccountCode[] {
  return Object.keys(CHART_OF_ACCOUNTS) as AccountCode[];
}
