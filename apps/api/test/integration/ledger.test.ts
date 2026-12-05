import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Money, type PostingLine } from '@wassla/domain';
import { createDatabasePool } from '../../src/db/client.js';
import { seedDemoData } from '../../src/db/seed.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';
import { LedgerRepository } from '../../src/money/ledger/ledger-repository.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const SELLER = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';

function lines(debit: PostingLine, credit: PostingLine): readonly PostingLine[] {
  return [debit, credit];
}

function sellerHeld(amountMinor: number): PostingLine {
  return {
    accountCode: 'LA-201',
    ownerId: SELLER,
    direction: 'CREDIT',
    amount: Money.of(amountMinor, 'EUR'),
  };
}

function clientFunds(amountMinor: number): PostingLine {
  return {
    accountCode: 'LA-101',
    direction: 'DEBIT',
    amount: Money.of(amountMinor, 'EUR'),
  };
}

describe.skipIf(!hasDatabase)('Postgres money ledger', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let ledger: LedgerRepository;

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-ledger-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-ledger-it-app',
    });
    await seedDemoData(adminPool);
    ledger = new LedgerRepository(appPool);
  });

  beforeEach(async () => {
    await adminPool.query(
      'TRUNCATE money.ledger_lines, money.ledger_postings, money.ledger_accounts CASCADE',
    );
    await adminPool.query('ALTER SEQUENCE money.ledger_seq RESTART WITH 1');
  });

  afterAll(async () => {
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  it('posts a balanced capture and exposes the seller balance', async () => {
    const result = await ledger.post({
      kind: 'P-01',
      idempotencyRef: 'test:capture:1',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    });

    expect(result.replayed).toBe(false);
    expect(result.ledgerSeq).toBe(1);
    expect(await ledger.countPostings()).toBe(1);
    expect((await ledger.getBalance('LA-201', SELLER, 'EUR')).minor).toBe(8000);
    expect((await ledger.getBalance('LA-101', undefined, 'EUR')).minor).toBe(8000);
    expect((await ledger.integrityCheck()).ok).toBe(true);
  });

  it('replays an idempotent posting without writing a second one', async () => {
    const input = {
      kind: 'P-01' as const,
      idempotencyRef: 'test:capture:replay',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    };

    const first = await ledger.post(input);
    const second = await ledger.post(input);

    expect(second.replayed).toBe(true);
    expect(second.id).toBe(first.id);
    expect(await ledger.countPostings()).toBe(1);
  });

  it('refuses to reuse an idempotency reference for another amount', async () => {
    await ledger.post({
      kind: 'P-01',
      idempotencyRef: 'test:capture:conflict',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    });

    await expect(
      ledger.post({
        kind: 'P-01',
        idempotencyRef: 'test:capture:conflict',
        lines: lines(clientFunds(9000), sellerHeld(9000)),
        effectiveAt: new Date('2026-12-05T10:00:00Z'),
      }),
    ).rejects.toThrow(/idempotency/i);
  });

  it('keeps postings and lines append-only', async () => {
    await ledger.post({
      kind: 'P-01',
      idempotencyRef: 'test:capture:immutable',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    });

    await expect(appPool.query("UPDATE money.ledger_postings SET kind = 'P-02'")).rejects.toThrow(
      /LEDGER_IMMUTABLE/,
    );
    await expect(appPool.query('DELETE FROM money.ledger_lines')).rejects.toThrow(
      /LEDGER_IMMUTABLE/,
    );
  });

  it('refuses a seller balance below zero at the database', async () => {
    await ledger.post({
      kind: 'P-01',
      idempotencyRef: 'test:capture:floor',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    });

    await expect(
      ledger.post({
        kind: 'P-04a',
        idempotencyRef: 'test:refund:too-much',
        lines: lines(
          {
            accountCode: 'LA-201',
            ownerId: SELLER,
            direction: 'DEBIT',
            amount: Money.of(9000, 'EUR'),
          },
          {
            accountCode: 'LA-211',
            direction: 'CREDIT',
            amount: Money.of(9000, 'EUR'),
          },
        ),
        effectiveAt: new Date('2026-12-05T11:00:00Z'),
      }),
    ).rejects.toThrow(/LEDGER_INSUFFICIENT_FUNDS/);
  });

  it('reports coverage and seller statement lines', async () => {
    await ledger.post({
      kind: 'P-01',
      idempotencyRef: 'test:capture:statement',
      lines: lines(clientFunds(8000), sellerHeld(8000)),
      effectiveAt: new Date('2026-12-05T10:00:00Z'),
    });

    const statement = await ledger.statementForSeller(SELLER);
    expect(statement.lines).toHaveLength(1);
    expect(statement.balances[0]?.balance.minor).toBe(8000);

    const coverage = await ledger.coverageCheck('EUR');
    expect(coverage.ok).toBe(true);
    expect(coverage.cashMinor).toBe(8000);
    expect(coverage.liabilitiesMinor).toBe(8000);
  });
});
